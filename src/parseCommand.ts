/**
 * parseCommand.ts —— 本地规则解析自然语言指令（不依赖任何外部 API）。
 *
 * parseCommand(text, current?) 返回 Partial<BodyParams>：
 * - 只包含指令中明确提到的字段；
 * - 相对变化（“提高8%”）基于 current 计算成绝对值；
 * - 未识别的字段不会出现在结果里，保证可复现、可解释。
 *
 * callLLM(text) 为预留接口，后续可替换为真实大模型调用。
 */

import { BodyParams, LayerFlags, Pose, defaultParams } from './params';
import type { BgPreset } from './scene';

/** 指令解析结果：身体参数补丁 + 视图（背景/网格）补丁 + v5.0 剖切补丁 */
export interface CommandPatch extends Partial<BodyParams> {
  bg?: BgPreset;
  grid?: boolean;
  clip?: { on: boolean; axis?: 'x' | 'y' | 'z'; t?: number; flip?: boolean };
  measure?: 'off' | 'distance' | 'angle' | 'clear';
}

const NUM = '(\\d+(?:\\.\\d+)?)';
const UP = '提高|增加|上升|提升|增大|加宽|变宽|加长|变长|增长|变大|加|升|涨|宽|长';
const DOWN = '降低|减少|下降|减小|收窄|变窄|缩短|变短|变小|减|降|窄|短';

type Reading = { kind: 'set' | 'delta'; value: number } | null;

/** 通用数值读取：支持 “设为X / 提高X / 降低X / +X / 不变” */
function readNumeric(t: string, noun: string, defaultDelta: number): Reading {
  if (new RegExp(`${noun}[^，。,;；]{0,4}(?:不变|保持|维持)`).test(t)) return null;

  const setM = t.match(new RegExp(`${noun}(?:调整?为|设为|设定为|调到|调为|变成|变为|改为|到|为|是)${NUM}`));
  if (setM) return { kind: 'set', value: parseFloat(setM[1]) };

  const upM = t.match(new RegExp(`${noun}(?:${UP})${NUM}?`));
  if (upM) return { kind: 'delta', value: upM[1] ? parseFloat(upM[1]) : defaultDelta };

  const downM = t.match(new RegExp(`${noun}(?:${DOWN})${NUM}?`));
  if (downM) return { kind: 'delta', value: -(downM[1] ? parseFloat(downM[1]) : defaultDelta) };

  const plusM = t.match(new RegExp(`${noun}\\+${NUM}`));
  if (plusM) return { kind: 'delta', value: parseFloat(plusM[1]) };

  const minusM = t.match(new RegExp(`${noun}-${NUM}`));
  if (minusM) return { kind: 'delta', value: -parseFloat(minusM[1]) };

  const plainM = t.match(new RegExp(`${noun}${NUM}`));
  if (plainM) return { kind: 'set', value: parseFloat(plainM[1]) };

  return null;
}

function applyReading(r: Reading, base: number): number {
  if (!r) return base;
  return r.kind === 'set' ? r.value : base + r.value;
}

/** 全角数字 / 符号归一化，去掉空白 */
function normalize(text: string): string {
  return text
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/％/g, '%')
    .replace(/．/g, '.')
    .replace(/＋/g, '+')
    .replace(/－/g, '-')
    .replace(/百分之(?=\d)/g, '')
    .replace(/\s+/g, '');
}

const LAYER_ALIAS: Record<string, keyof LayerFlags> = {
  骨架: 'skeleton',
  骨骼: 'skeleton',
  肌肉: 'muscle',
  脂肪: 'fat',
  皮肤: 'skin',
  神经: 'nerves',
  血管: 'vessels',
  器官: 'organs',
  淋巴: 'lymph',
  标注: 'labels',
};

/**
 * 本地规则解析。current 用于把相对变化换算成绝对值，
 * 缺省用默认参数（保持 parseCommand(text) 的单参调用兼容）。
 */
export function parseCommand(text: string, current: BodyParams = defaultParams()): CommandPatch {
  const t = normalize(text).replace(
    /(显示|打开|开启|加上|隐藏|关闭|去掉|去除|不要)(骨架|骨骼|肌肉|脂肪|皮肤|神经|血管|器官|淋巴|标注)(和|与|跟)(骨架|骨骼|肌肉|脂肪|皮肤|神经|血管|器官|淋巴|标注)/g,
    '$1$2，$1$4'
  );
  const out: CommandPatch = {};

  if (/重置|恢复默认|还原/.test(t) && !/背景|网格/.test(t)) {
    return defaultParams();
  }

  // ---- 身高（支持 1.78米 / 178cm / 长高5） ----
  const heightR = readNumeric(t, '身高', 3);
  if (heightR) {
    let v = applyReading(heightR, current.height);
    if (heightR.kind === 'set' && v < 3) v *= 100; // 1.78 → 178cm
    out.height = v;
  } else {
    const growM = t.match(new RegExp(`长高${NUM}?`));
    if (growM) out.height = current.height + (growM[1] ? parseFloat(growM[1]) : 3);
  }

  // ---- 体重（支持 公斤/kg/斤） ----
  const weightR = readNumeric(t, '体重', 3);
  if (weightR) {
    let v = applyReading(weightR, current.weight);
    if (/斤/.test(t) && !/公斤/.test(t)) {
      v = weightR.kind === 'set' ? v / 2 : current.weight + (v - current.weight) / 2;
    }
    out.weight = v;
  }

  // ---- 体脂率 / 肌肉量 ----
  const fatR = readNumeric(t, '体脂(?:率|百分比)?', 3);
  if (fatR) out.bodyFat = applyReading(fatR, current.bodyFat);

  const muscleR = readNumeric(t, '肌肉(?:量)?', 5);
  if (muscleR) out.muscle = applyReading(muscleR, current.muscle);

  // ---- 肩宽 / 骨盆宽 ----
  const shoulderR = readNumeric(t, '(?:肩宽|肩膀)(?:度)?', 3);
  if (shoulderR) out.shoulderWidth = applyReading(shoulderR, current.shoulderWidth);

  const pelvisR = readNumeric(t, '(?:骨盆|髋部?)(?:宽度?|度)?', 2);
  if (pelvisR) out.pelvisWidth = applyReading(pelvisR, current.pelvisWidth);

  // ---- 脂肪分布 ----
  if (/腹部脂肪(?:减少|降低)|(?:减|瘦)(?:肚子|腹部|腰)/.test(t)) {
    out.abdomenFat = current.abdomenFat - 0.3;
  } else if (/(?:脂肪)?(?:优先|集中|主要)?(?:堆|长|囤|分布)(?:在|到|向)?(?:腹部|肚子|腰腹)|腹部脂肪(?:增加|提高|多)|(?:腹部|肚子)(?:脂肪)?(?:变多|增多|囤积)/.test(t)) {
    out.abdomenFat = /优先|集中|主要/.test(t) ? 0.85 : current.abdomenFat + 0.3;
  }

  if (/四肢脂肪(?:减少|降低)/.test(t)) {
    out.limbFat = current.limbFat - 0.3;
  } else if (/(?:脂肪)?(?:优先|集中|主要)?(?:堆|长|囤|分布)(?:在|到|向)?(?:四肢|大腿|手臂|腿上|胳膊|腿部)|四肢脂肪(?:增加|提高)/.test(t)) {
    out.limbFat = /优先|集中|主要/.test(t) ? 0.8 : current.limbFat + 0.3;
  }

  // ---- 手臂 / 腿长度（系数，数字>0.5 视为百分比） ----
  const armR = readNumeric(t, '(?:手臂|胳膊)(?:长度)?', 0.08);
  if (armR) {
    if (armR.kind === 'delta' && Math.abs(armR.value) > 0.5) armR.value /= 100;
    out.armLength = applyReading(armR, current.armLength);
  }

  const legR = readNumeric(t, '(?:腿长|腿部|腿)(?:长度)?', 0.06);
  if (legR) {
    if (legR.kind === 'delta' && Math.abs(legR.value) > 0.5) legR.value /= 100;
    out.legLength = applyReading(legR, current.legLength);
  }

  // ---- 姿态（side 最后判断，可覆盖抬手） ----
  let pose: Pose | null = null;
  if (/抬手|举手|抬起手臂|抬起双臂|抬起手/.test(t)) pose = 'raiseArm';
  if (/站立|站直|放下手|放下手臂|正面/.test(t)) pose = 'stand';
  if (/侧面|侧视|侧身|看侧/.test(t)) pose = 'side';
  if (pose) out.pose = pose;

  // ---- 图层 ----
  if (/淋巴结夸张|夸张淋巴|放大淋巴/.test(t)) out.lymphBoost = true;
  if (/淋巴真实尺寸|真实尺寸淋巴|取消淋巴夸张/.test(t)) out.lymphBoost = false;
  // ---- v4.5 循环动态 ----
  if (/(?:停止|隐藏|关闭|去掉|不要)血流/.test(t)) out.flowBlood = false;
  else if (/血流|血流粒子|血液流动/.test(t)) out.flowBlood = true;
  if (/(?:停止|隐藏|关闭|去掉|不要)淋巴回流/.test(t)) out.flowLymph = false;
  else if (/淋巴回流|回流粒子/.test(t)) out.flowLymph = true;
  const fs = t.match(/流速\s*([0-9]+(?:\.[0-9]+)?)/);
  if (fs) out.flowSpeed = Math.min(3, Math.max(0.2, parseFloat(fs[1])));
  // ---- v4.6 心动周期 / v4.7 呼吸运动 ----
  if (/(?:停止|隐藏|关闭|去掉|不要)心动周期/.test(t)) out.cardiacCycle = false;
  else if (/心动周期|心脏搏动|心跳动画/.test(t)) out.cardiacCycle = true;
  const hr = t.match(/心率\s*(?:设为|设置为)?\s*([0-9]+)/);
  if (hr) out.heartRate = Math.min(180, Math.max(40, parseInt(hr[1], 10)));
  if (/(?:停止|隐藏|关闭|去掉|不要)呼吸/.test(t)) out.breathing = false;
  else if (/呼吸/.test(t)) out.breathing = true;
  const br = t.match(/呼吸频率\s*(?:设为|设置为)?\s*([0-9]+)/);
  if (br) out.breathRate = Math.min(30, Math.max(8, parseInt(br[1], 10)));
  // ---- v4.8 瓣膜开闭 / 胸廓膈肌联动 ----
  if (/(?:停止|隐藏|关闭|去掉|不要)瓣膜/.test(t)) out.valves = false;
  else if (/瓣膜/.test(t)) { out.valves = true; out.cardiacCycle = true; }
  if (/(?:停止|隐藏|关闭|去掉|不要)胸廓/.test(t)) out.thorax = false;
  else if (/胸廓|膈肌联动/.test(t)) { out.thorax = true; out.breathing = true; }
  const onlyM = t.match(/只(?:看|显示|保留|留)(骨架|骨骼|肌肉|脂肪|皮肤|神经|血管|器官|淋巴)/);
  if (onlyM) {
    const keep = LAYER_ALIAS[onlyM[1]];
    out.layers = {
      skeleton: keep === 'skeleton',
      muscle: keep === 'muscle',
      fat: keep === 'fat',
      skin: keep === 'skin',
      nerves: keep === 'nerves',
      vessels: keep === 'vessels',
      organs: keep === 'organs',
      lymph: keep === 'lymph',
      labels: current.layers.labels,
    };
  } else {
    const layerPatch: Partial<LayerFlags> = {};
    for (const m of t.matchAll(/(隐藏|关闭|去掉|去除|不要)(骨架|骨骼|肌肉|脂肪|皮肤|神经|血管|器官|淋巴|标注)/g)) {
      layerPatch[LAYER_ALIAS[m[2]]] = false;
    }
    for (const m of t.matchAll(/(显示|打开|开启|加上)(骨架|骨骼|肌肉|脂肪|皮肤|神经|血管|器官|淋巴|标注)/g)) {
      layerPatch[LAYER_ALIAS[m[2]]] = true;
    }
    if (Object.keys(layerPatch).length > 0) {
      out.layers = { ...current.layers, ...layerPatch };
    }
  }

  // 性别切换
  if (/女性|女模|切换女|变成女|女生/.test(t)) out.sex = 'female';
  else if (/男性|男模|切换男|变成男|男生/.test(t)) out.sex = 'male';

  // ---- 年龄（v4.3：6–90 岁，文献修饰作用于几何） ----
  const ageR = readNumeric(t, '年龄', 5);
  if (ageR) out.age = applyReading(ageR, current.age);
  else if (/变老|老了/.test(t)) out.age = current.age + 5;
  else if (/年轻|变小/.test(t)) out.age = current.age - 5;

  // ---- v6.0 测量工具 ----
  if (/(?:清除|清空)(?:测量|标记)/.test(t)) out.measure = 'clear';
  else if (/(?:关闭|取消|停止)(?:测量)/.test(t)) out.measure = 'off';
  else if (/量距离|测距离|测量距离|两点距离/.test(t)) out.measure = 'distance';
  else if (/量角度|测角度|测量角度|三点角度/.test(t)) out.measure = 'angle';

  // ---- v5.0 剖切平面 ----
  if (/(?:关闭|取消|停止|去掉|不要)(?:剖切|切面|剖面)/.test(t)) {
    out.clip = { on: false };
  } else if (/剖切|切面|剖面/.test(t)) {
    const axis: 'x' | 'y' | 'z' = /横断|水平|横切/.test(t) ? 'y' : /冠状|额状/.test(t) ? 'z' : 'x';
    const pm = t.match(new RegExp(`${NUM}\\s*%`));
    out.clip = {
      on: true,
      axis,
      t: pm ? Math.min(1, Math.max(0, parseFloat(pm[1]) / 100)) : 0.5,
      flip: /反向|反侧|保留负/.test(t),
    };
  }

  // ---- 背景风格 / 地面网格（v4.2 影棚化视图） ----
  if (/纸白|白底|白色背景|浅色背景|亮色背景/.test(t)) out.bg = 'paper';
  else if (/深空|黑底|黑色背景|纯黑背景|暗色背景/.test(t)) out.bg = 'dark';
  else if (/影棚|灰底|灰色背景|工作室背景/.test(t)) out.bg = 'studio';
  else if (/背景(?:恢复|重置|默认)|恢复默认背景/.test(t)) out.bg = 'studio';
  if (/(?:显示|打开|开启)(?:地面)?网格/.test(t)) out.grid = true;
  else if (/(?:隐藏|关闭|去掉|去除)(?:地面)?网格/.test(t)) out.grid = false;

  return out;
}

/**
 * 预留的大模型接口：后续把这里替换成真实 LLM 调用即可，例如：
 *
 *   const res = await fetch('/api/parse-body-command', {
 *     method: 'POST',
 *     headers: { 'Content-Type': 'application/json' },
 *     body: JSON.stringify({ text, current }),
 *   });
 *   return (await res.json()) as Partial<BodyParams>;
 *
 * 当前版本不接任何外部 API，回退到本地规则解析，保证离线可复现。
 */
export async function callLLM(text: string, current?: BodyParams): Promise<CommandPatch> {
  return parseCommand(text, current);
}
