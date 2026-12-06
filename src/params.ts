/**
 * params.ts —— 参数数据结构、取值范围、归一化与中文变化解释。
 * 注意：本项目是示意模型，不是医学诊断模型。
 */

export type Pose = 'stand' | 'raiseArm' | 'side';

export type Sex = 'male' | 'female';

export interface LayerFlags {
  skeleton: boolean;
  muscle: boolean;
  fat: boolean;
  skin: boolean;
  nerves: boolean;
  vessels: boolean;
  organs: boolean;
  lymph: boolean;
  labels: boolean;
}

export interface BodyParams {
  height: number;        // 身高 cm
  weight: number;        // 体重 kg
  age: number;           // 年龄 岁（v4.3：通过文献修饰函数作用于几何，不改面板值）
  bodyFat: number;       // 体脂率 %
  muscle: number;        // 肌肉量指数 10~100
  shoulderWidth: number; // 肩宽 cm
  pelvisWidth: number;   // 骨盆宽 cm
  abdomenFat: number;    // 腹部脂肪分布权重 0~1
  limbFat: number;       // 四肢脂肪分布权重 0~1
  armLength: number;     // 手臂长度系数
  legLength: number;     // 腿长系数
  pose: Pose;
  sex: Sex;
  layers: LayerFlags;
  /** v4.4：淋巴结示意夸张 ×2.2（真实尺寸仅 7–27mm，全身视图不可读）；导出 GLB 仍为真实尺寸 */
  lymphBoost: boolean;
  /** v4.5：血流方向粒子（动脉离心脏/静脉回心脏，肺循环例外配色）；血管壁随之半透明 */
  flowBlood: boolean;
  /** v4.5：淋巴回流示意粒子（胸导管/右淋巴导管→静脉角，源模型无导管网格，路径为文献走行合成） */
  flowLymph: boolean;
  /** v4.5：流速示意倍率 0.2–3（粒子速度=真实平均流速×0.45×倍率，仅教学示意） */
  flowSpeed: number;
  /** v4.6：心动周期（心腔容积搏动 + 动脉粒子脉冲流速）；心腔网格属血管层资产 */
  cardiacCycle: boolean;
  /** v4.6：心率 bpm 40–180（默认 72）；心输出量=心率×每搏输出量70mL */
  heartRate: number;
  /** v4.7：呼吸运动（肺潮气量容积摆动） */
  breathing: boolean;
  /** v4.7：呼吸频率 次/分 8–30（默认 12） */
  breathRate: number;
  /** v4.8：瓣膜开闭示意（9 片真实瓣叶网格：房室瓣舒张期开/收缩期闭，半月瓣射血期开）；开启时心腔壁半透明 */
  valves: boolean;
  /** v4.8：胸廓/膈肌联动（肋骨+胸骨随吸气扩张、膈肌下降约 17mm 并变平） */
  thorax: boolean;
}

/** 数值参数的范围与中文标签（GUI 与解释区共用） */
export const PARAM_LIMITS = {
  height: { min: 140, max: 210, step: 1, label: '身高', unit: 'cm' },
  weight: { min: 35, max: 150, step: 0.5, label: '体重', unit: 'kg' },
  age: { min: 6, max: 90, step: 1, label: '年龄', unit: '岁' },
  bodyFat: { min: 4, max: 45, step: 0.5, label: '体脂率', unit: '%' },
  muscle: { min: 10, max: 100, step: 1, label: '肌肉量', unit: '' },
  shoulderWidth: { min: 30, max: 60, step: 0.5, label: '肩宽', unit: 'cm' },
  pelvisWidth: { min: 22, max: 46, step: 0.5, label: '骨盆宽', unit: 'cm' },
  abdomenFat: { min: 0, max: 1, step: 0.01, label: '腹部脂肪分布', unit: '' },
  limbFat: { min: 0, max: 1, step: 0.01, label: '四肢脂肪分布', unit: '' },
  armLength: { min: 0.8, max: 1.2, step: 0.01, label: '手臂长度', unit: '×' },
  legLength: { min: 0.85, max: 1.15, step: 0.01, label: '腿长', unit: '×' },
} as const;

export type NumericParamKey = keyof typeof PARAM_LIMITS;

export const NUMERIC_KEYS = Object.keys(PARAM_LIMITS) as NumericParamKey[];

export const POSE_LABELS: Record<Pose, string> = {
  stand: '站立',
  raiseArm: '抬手',
  side: '侧面视角',
};

export const LAYER_LABELS: Record<keyof LayerFlags, string> = {
  skeleton: '骨架层',
  muscle: '肌肉层',
  fat: '脂肪层',
  skin: '皮肤层',
  nerves: '神经层',
  vessels: '血管层',
  organs: '器官层',
  lymph: '淋巴层',
  labels: '标注',
};

export function defaultParams(): BodyParams {
  return {
    height: 172,
    weight: 65,
    age: 25,
    bodyFat: 18,
    muscle: 50,
    shoulderWidth: 42,
    pelvisWidth: 30,
    abdomenFat: 0.5,
    limbFat: 0.3,
    armLength: 1.0,
    legLength: 1.0,
    pose: 'stand',
    sex: 'male',
    layers: { skeleton: true, muscle: true, fat: true, skin: true, nerves: false, vessels: false, organs: true, lymph: false, labels: false },
    lymphBoost: true,
    flowBlood: false,
    flowLymph: false,
    flowSpeed: 1,
    cardiacCycle: false,
    heartRate: 72,
    breathing: false,
    breathRate: 12,
    valves: false,
    thorax: false,
  };
}

/**
 * 性别预设（文献均值参考，非个体测量）：
 * - 肩宽（biacromial）：男 41.6 cm / 女 36.5 cm —— U.S. Army ANSUR II（Gordon et al. 2014）
 * - 髋宽：女略宽于男（ANSUR II 中位 35.3 vs 34.4 cm），本模型骨盆宽参数取 男 30 / 女 33 的相对差
 * - 体脂生理范围：男 18–24% / 女 25–31%（PMC12485104）；女性脂肪倾向臀腿（gynoid），男性倾向腹部（android）
 * 女性模式另加乳房/臀部脂肪壳与腰部收窄形态修正；骨骼与肌肉网格为同一套真实解剖资产（两性共享主要结构）。
 */
export const SEX_PRESETS: Record<Sex, Partial<BodyParams>> = {
  male: {
    height: 172, weight: 65, bodyFat: 18, muscle: 50,
    shoulderWidth: 42, pelvisWidth: 30, abdomenFat: 0.5, limbFat: 0.3,
  },
  female: {
    height: 160, weight: 55, bodyFat: 26, muscle: 38,
    shoulderWidth: 36.5, pelvisWidth: 33, abdomenFat: 0.35, limbFat: 0.45,
  },
};

export const SEX_LABELS: Record<Sex, string> = { male: '男', female: '女' };

/**
 * v4.3 年龄修饰（文献驱动的示意映射，非个体测量）：
 * - 儿童身高/体重：CDC 2000 stature/weight-for-age 第50百分位近似中位曲线（分段线性）；
 * - 肌肉衰减：30岁后每十年−3~8%（取中值5.5%），60岁后加速至约−1%/年（PMC9235827 / PMC3276215）；
 * - 身高压缩：40岁后每十年约−1cm、70岁后加速，累计上限7.5cm（MedlinePlus 003998）；
 * - 体脂：25~70岁上升（约+0.15个百分点/年，上限+7），70岁后回落（PMC6970947 / AJCN 2005）；
 * - 脂肪向腹部（内脏）重分布：30岁后权重渐增（PMC6970947 / PMC5909719）；
 * - 头身比：6岁约1:6、12岁约1:7、成人1:8（PMC2872302 / Scientific American），儿童段头部额外放大。
 * 局限：儿童/老年为成人真实网格 + 上述比例修饰的示意模型，不是对应年龄的扫描数据。
 */
export interface AgeFactors {
  heightF: number;
  weightF: number;
  muscleF: number;
  fatAdd: number;
  abdomenAdd: number;
  headF: number;
}

const GROWTH_H_M: Array<[number, number]> = [[6, 116], [8, 128], [10, 138], [12, 149], [14, 164], [16, 173], [18, 176], [20, 177]];
const GROWTH_H_F: Array<[number, number]> = [[6, 115], [8, 127], [10, 138], [12, 151], [14, 160], [16, 162], [18, 163], [20, 163]];
const GROWTH_W_M: Array<[number, number]> = [[6, 21], [8, 26], [10, 32], [12, 40], [14, 51], [16, 61], [18, 68], [20, 70]];
const GROWTH_W_F: Array<[number, number]> = [[6, 20], [8, 26], [10, 33], [12, 42], [14, 50], [16, 55], [18, 57], [20, 58]];
const HEAD_RATIO: Array<[number, number]> = [[6, 8 / 6], [12, 8 / 7], [18, 1]];

function piecewise(pts: Array<[number, number]>, x: number): number {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 0; i < pts.length - 1; i++) {
    if (x <= pts[i + 1][0]) {
      const t = (x - pts[i][0]) / (pts[i + 1][0] - pts[i][0]);
      return pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t;
    }
  }
  return pts[pts.length - 1][1];
}

export function ageFactors(age: number, sex: Sex): AgeFactors {
  const hCurve = sex === 'female' ? GROWTH_H_F : GROWTH_H_M;
  const wCurve = sex === 'female' ? GROWTH_W_F : GROWTH_W_M;
  const adultH = hCurve[hCurve.length - 1][1];
  const adultW = wCurve[wCurve.length - 1][1];
  let heightF = age < 20 ? piecewise(hCurve, age) / adultH : 1;
  const shrink = age > 40 ? Math.min(7.5, (age - 40) * 0.1 + Math.max(0, age - 70) * 0.1) : 0;
  heightF *= (adultH - shrink) / adultH;
  const weightF = age < 20 ? piecewise(wCurve, age) / adultW : 1;
  let muscleF = 1;
  if (age > 30) muscleF = age <= 60 ? 1 - 0.055 * (age - 30) / 10 : 0.835 - 0.01 * (age - 60);
  muscleF = clamp(muscleF, 0.5, 1);
  const fatAdd = age <= 25 ? 0 : age <= 70 ? Math.min(7, 0.15 * (age - 25)) : Math.max(4, 7 - 0.08 * (age - 70));
  const abdomenAdd = age > 30 ? Math.min(0.25, (age - 30) * 0.005) : 0;
  const headF = age >= 18 ? 1 : piecewise(HEAD_RATIO, age);
  return { heightF, weightF, muscleF, fatAdd, abdomenAdd, headF };
}

/** 把年龄修饰套到参数副本上（面板原值不变，仅几何生效） */
export function ageAdjusted(p: BodyParams): BodyParams {
  const f = ageFactors(p.age, p.sex);
  const q = cloneParams(p);
  q.height = p.height * f.heightF;
  q.weight = p.weight * f.weightF;
  q.muscle = clamp(p.muscle * f.muscleF, 10, 100);
  q.bodyFat = clamp(p.bodyFat + f.fatAdd, 4, 45);
  q.abdomenFat = clamp(p.abdomenFat + f.abdomenAdd, 0, 1);
  return q;
}

/**
 * v4.4 器官体积随年龄的示意系数（体积比，线性缩放取其立方根）：
 * - 肝：40 岁前 1；40–65 岁 −1%/年（65 岁 −25%）；65–90 岁 −0.4%/年（90 岁 −35%）。
 *   依据：65 岁以上肝体积较 40 岁以下减少 25%–35%（Aging Biomarker Consortium 共识, Life Medicine 2024）；
 *   尸检系列 50 岁后显著下降（Boyd 1933 / Gut 1971）。
 * - 肾：40 岁前 1；>40 岁 −1%/年（每十年 −10%），下限 0.70（−30%）。
 *   依据：360 例 CT 肾实质厚度每十年 −10%（AJR 1980）；终生肾 mass −25%–30%（Holland-Frei Cancer Medicine）。
 * 其余器官不做萎缩修饰（无足够文献支持个体化速率）。
 */
export function organAgeVolume(age: number, organ: 'liver' | 'kidney'): number {
  if (organ === 'liver') {
    if (age <= 40) return 1;
    const loss = age <= 65 ? (age - 40) * 0.01 : 0.25 + (age - 65) * 0.004;
    return clamp(1 - loss, 0.65, 1);
  }
  if (age <= 40) return 1;
  return clamp(1 - (age - 40) * 0.01, 0.7, 1);
}

/**
 * v4.4 骨密度丢失百分比（示意指数，非 DXA 测量）：
 * - 男：>40 岁 0.3%/年；
 * - 女：40–50 岁 0.4%/年；50–56 岁（绝经过渡）2.5%/年；>56 岁 0.5%/年；80 岁累计约 31%。
 * 依据：女性 40 岁起 0.3–0.5%/年、绝经期加速（StatPearls Menopause）；绝经前后约 2.5%/年（PMC10751372）；
 * 80 岁约丢失峰值骨量 30%（StatPearls Osteoporosis in Females）。
 */
export function boneLossPct(age: number, sex: Sex): number {
  if (age <= 40) return 0;
  if (sex === 'male') return Math.min(25, (age - 40) * 0.3);
  const a = Math.min(age, 50) - 40;
  const b = clamp(age - 50, 0, 6);
  const c = Math.max(0, age - 56);
  return Math.min(45, a * 0.4 + b * 2.5 + c * 0.5);
}

export function cloneParams(p: BodyParams): BodyParams {
  return { ...p, layers: { ...p.layers } };
}

export function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

/** 就地裁剪到合法范围，保证任何来源（GUI / 指令）的参数都可控 */
export function clampParams(p: BodyParams): BodyParams {
  for (const key of NUMERIC_KEYS) {
    const lim = PARAM_LIMITS[key];
    p[key] = clamp(p[key], lim.min, lim.max);
  }
  return p;
}

export function computeBMI(p: BodyParams): number {
  const h = p.height / 100;
  return p.weight / (h * h);
}

export function bmiCategory(bmi: number): string {
  if (bmi < 18.5) return '偏瘦';
  if (bmi < 24) return '正常';
  if (bmi < 28) return '超重';
  return '肥胖';
}

/** 脂肪总质量 kg（体脂率 × 体重） */
export function fatMassKg(p: BodyParams): number {
  return (p.weight * p.bodyFat) / 100;
}

/**
 * 脂肪分布权重归一化：腹部 / 四肢 / 其余身体 三部分权重之和恒为 1。
 * 这样调整分布只是“搬运”脂肪，不会让总体积无限膨胀。
 */
export function fatShares(p: BodyParams): { abdomen: number; limb: number; base: number } {
  const wBase = 0.55; // 其余身体（胸背、臀、小腿等）的固定基础权重
  const sum = wBase + p.abdomenFat + p.limbFat;
  return { abdomen: p.abdomenFat / sum, limb: p.limbFat / sum, base: wBase / sum };
}

/** 默认参数下的归一化份额，用于把视觉缩放校准到 1.0 */
export const DEFAULT_SHARES = { abdomen: 0.5 / 1.35, limb: 0.3 / 1.35, base: 0.55 / 1.35 };

function fmtDelta(key: NumericParamKey, delta: number): string {
  const lim = PARAM_LIMITS[key];
  const digits = lim.step < 1 ? (lim.step < 0.1 ? 2 : 1) : 0;
  const sign = delta > 0 ? '+' : '';
  return `${sign}${delta.toFixed(digits)}${lim.unit}`;
}

function effectText(key: NumericParamKey, up: boolean): string {
  switch (key) {
    case 'height':
      return up ? '整体骨架纵向拉伸，各节段等比变长' : '整体骨架纵向压缩，各节段等比变短';
    case 'weight':
      return up ? '整体围度增大，皮肤外壳与各层体积同步变厚' : '整体围度减小，轮廓收紧';
    case 'bodyFat':
      return up ? '脂肪总量增加，脂肪层整体增厚，轮廓更圆润' : '脂肪总量减少，脂肪层变薄，线条更清晰';
    case 'muscle':
      return up ? '肌肉层体积增大，胸肩与四肢更饱满' : '肌肉层体积减小，胸肩与四肢变纤细';
    case 'shoulderWidth':
      return up ? '肩部横向拉宽，上半身呈倒三角趋势' : '肩部横向收窄';
    case 'pelvisWidth':
      return up ? '骨盆与髋部横向拉宽，下半身更宽' : '骨盆与髋部横向收窄';
    case 'abdomenFat':
      return up ? '腹部脂肪权重提高（归一化后从其他部位转移），腰围视觉增大' : '腹部脂肪权重降低，腰腹收紧';
    case 'limbFat':
      return up ? '脂肪向四肢转移，上臂与大腿皮下脂肪增厚' : '四肢皮下脂肪减少，手臂与腿部变细';
    case 'armLength':
      return up ? '手臂各节段等比伸长' : '手臂各节段等比缩短';
    case 'legLength':
      return up ? '腿部节段伸长，躯干占身高比例相应减小' : '腿部节段缩短，躯干占身高比例相应增大';
    case 'age':
      return up
        ? '年龄增长：30岁后肌肉量按文献每十年−3~8%衰减（60岁后加速）、40岁后身高每十年约−1cm、体脂上升并向腹部重分布；肝/肾体积按文献萎缩、骨密度示意指数下降'
        : '年龄减小：肌肉衰减与身高压缩逆转、体脂回落；进入儿童段后按生长曲线整体缩小、头身比增大';
  }
}

/**
 * 根据前后参数差值生成中文解释。
 * 只描述真实发生的变化，保证可解释、可复现。
 */
export function describeChanges(before: BodyParams, after: BodyParams): string[] {
  const lines: string[] = [];

  for (const key of NUMERIC_KEYS) {
    const delta = after[key] - before[key];
    const eps = PARAM_LIMITS[key].step / 2;
    if (Math.abs(delta) >= eps) {
      lines.push(
        `${PARAM_LIMITS[key].label} ${fmtDelta(key, delta)}：${effectText(key, delta > 0)}`
      );
    }
  }

  if (before.pose !== after.pose) {
    lines.push(`姿态切换为「${POSE_LABELS[after.pose]}」${after.pose === 'side' ? '（相机转到侧面，便于观察腹部前凸）' : ''}`);
  }

  if (before.sex !== after.sex) {
    lines.push(
      after.sex === 'female'
        ? '切换为女性模型：肩宽/骨盆宽/体脂分布按文献均值预设（ANSUR II、NHANES/PMC），并启用乳房与臀部脂肪壳、腰部收窄'
        : '切换为男性模型：恢复男性文献均值预设与 android 脂肪分布'
    );
  }

  for (const key of Object.keys(LAYER_LABELS) as (keyof LayerFlags)[]) {
    if (before.layers[key] !== after.layers[key]) {
      lines.push(`${after.layers[key] ? '显示' : '隐藏'}${LAYER_LABELS[key]}`);
    }
  }

  // v4.4：>40 岁常驻状态行（骨密度示意指数 + 肝肾体积系数）
  if (after.age > 40) {
    const bl = boneLossPct(after.age, after.sex);
    const lv = organAgeVolume(after.age, 'liver') * 100;
    const kv = organAgeVolume(after.age, 'kidney') * 100;
    lines.push(
      `当前年龄 ${after.age} 岁：骨密度示意指数 −${bl.toFixed(1)}%（${after.sex === 'female' ? '女性绝经过渡期加速' : '男性缓慢丢失'}）、肝体积系数 ${lv.toFixed(0)}%、肾 ${kv.toFixed(0)}%（文献示意，非个体测量）`
    );
  }

  if (before.lymphBoost !== after.lymphBoost) {
    lines.push(after.lymphBoost ? '淋巴结显示为示意夸张 ×2.2（便于观察；导出 GLB 为真实尺寸）' : '淋巴结恢复真实尺寸（7–27mm，全身视图呈点状）');
  }

  // v4.5：循环动态开关与常驻流速/回流说明（文献示意，非实时测量）
  if (before.flowBlood !== after.flowBlood) {
    lines.push(after.flowBlood ? '开启血流方向粒子：血管壁半透明，粒子沿血管中心线流动' : '关闭血流粒子：血管壁恢复不透明');
  }
  if (after.flowBlood) {
    lines.push(
      '血流速度（OpenStax A&P 表20.2）：主动脉峰值约120 cm/s、平均约40 cm/s，毛细血管约0.4 mm/s，下腔静脉约8 cm/s；本图粒子为示意比例。肺动脉流静脉血（蓝粒子）、肺静脉流动脉血（红粒子）'
    );
  }
  if (before.flowLymph !== after.flowLymph) {
    lines.push(after.flowLymph ? '开启淋巴回流示意粒子：源模型无导管网格，路径按文献走行合成' : '关闭淋巴回流粒子');
  }
  if (after.flowLymph) {
    lines.push(
      '淋巴回流（StatPearls）：胸导管→左静脉角、右淋巴导管→右静脉角；静息胸导管流量约1.38 mL/kg/h（70kg≈97 mL/h）；动力=淋巴管 intrinsic 泵+骨骼肌挤压；绿色路径为示意曲线'
    );
  }
  if (Math.abs(before.flowSpeed - after.flowSpeed) >= 0.05) {
    lines.push(`流速示意倍率 ×${after.flowSpeed.toFixed(1)}（仅改变粒子演示速度，不改变文献流速数值）`);
  }

  // v4.6：心动周期（EDV/ESV/SV 文献示意；心输出量实时计算）
  if (before.cardiacCycle !== after.cardiacCycle) {
    lines.push(after.cardiacCycle ? '开启心动周期：心腔按收缩/舒张容积曲线搏动，动脉粒子流速脉冲式加快' : '关闭心动周期：心腔与血流恢复静态/匀速');
  }
  if (after.cardiacCycle) {
    const co = (after.heartRate * 0.07).toFixed(2);
    lines.push(
      `心动周期（OpenStax 19.4）：心率 ${after.heartRate.toFixed(0)} bpm，EDV≈120 mL→ESV≈50 mL、每搏输出量≈70 mL，心输出量≈${co} L/min（CO=HR×SV，文献示意非测量）`
    );
  }
  if (Math.abs(before.heartRate - after.heartRate) >= 0.5 && after.cardiacCycle) {
    lines.push(`心率调整为 ${after.heartRate.toFixed(0)} bpm（心输出量随之变为 ${(after.heartRate * 0.07).toFixed(2)} L/min）`);
  }
  // v4.7：呼吸运动（潮气量/功能残气量文献示意）
  if (before.breathing !== after.breathing) {
    lines.push(after.breathing ? '开启呼吸运动：肺按潮气量容积曲线胀缩（吸气胀/呼气缩）' : '关闭呼吸运动：肺恢复静态容积');
  }
  if (after.breathing) {
    lines.push(
      `呼吸运动（OpenStax 22.3）：频率 ${after.breathRate.toFixed(0)} 次/分，潮气量≈500 mL、功能残气量≈2.4 L → 肺容积在 2.4–2.9 L 间摆动（线性尺度约±3%，示意非测量）`
    );
  }
  if (Math.abs(before.breathRate - after.breathRate) >= 0.5 && after.breathing) {
    lines.push(`呼吸频率调整为 ${after.breathRate.toFixed(0)} 次/分`);
  }
  // v4.8：瓣膜开闭 + 胸廓/膈肌联动
  if (before.valves !== after.valves) {
    lines.push(after.valves ? '开启瓣膜开闭：房室瓣舒张期开/收缩期闭、半月瓣射血期开（心腔壁半透明以显示瓣叶）' : '关闭瓣膜开闭：瓣叶恢复静态解剖位');
  }
  if (after.valves) {
    lines.push(
      '瓣膜相位（OpenStax 19.4）：房室瓣在心室舒张期开放、收缩期初关闭；主动脉瓣/肺动脉瓣于射血期（周期约 0.08–0.38）开放、舒张期关闭（示意相位非测量）'
    );
  }
  if (before.thorax !== after.thorax) {
    lines.push(after.thorax ? '开启胸廓/膈肌联动：肋笼+胸骨随吸气扩张、膈肌下降变平' : '关闭胸廓/膈肌联动：胸廓与膈肌恢复静态');
  }
  if (after.thorax && after.breathing) {
    lines.push(
      '胸廓/膈肌（超声参考值 PMC10896853、PMC8779362）：平静呼吸膈肌下降≈1.7 cm（动画取 17 mm）；肋笼横径 +2.5% 为示意幅度'
    );
  }

  const bmiA = computeBMI(before);
  const bmiB = computeBMI(after);
  if (Math.abs(bmiA - bmiB) >= 0.05) {
    lines.push(`BMI ${bmiA.toFixed(1)} → ${bmiB.toFixed(1)}（${bmiCategory(bmiB)}）`);
  }

  return lines;
}

/** 与基准模型的简短对比摘要 */
export function baselineSummary(baseline: BodyParams, current: BodyParams): string {
  const parts: string[] = [];
  const keys: NumericParamKey[] = ['weight', 'bodyFat', 'muscle', 'abdomenFat', 'limbFat'];
  for (const key of keys) {
    const delta = current[key] - baseline[key];
    if (Math.abs(delta) >= PARAM_LIMITS[key].step / 2) {
      parts.push(`${PARAM_LIMITS[key].label} ${fmtDelta(key, delta)}`);
    }
  }
  const bmiA = computeBMI(baseline);
  const bmiB = computeBMI(current);
  const bmiText = `BMI ${bmiA.toFixed(1)} → ${bmiB.toFixed(1)}`;
  return parts.length > 0 ? `与基准对比：${parts.join('，')}；${bmiText}` : `与基准对比：暂无差异；${bmiText}`;
}
