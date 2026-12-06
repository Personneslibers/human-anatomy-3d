/**
 * main.ts —— v3 入口：真实解剖网格 + 参数近似变形 + 点击识别 + 对比 + 指令 + 导出。
 *
 * 这是教学展示级示意模型，不是医学诊断模型。
 */

import * as THREE from 'three';
import { SceneManager, BG_LABELS } from './scene';
import type { BgPreset } from './scene';
import { AnatomyModel } from './anatomyModel';
import { CompareManager } from './compare';
import { UI } from './ui';
import { parseCommand } from './parseCommand';
import { exportScreenshot } from './export';
import { MeasureManager } from './measure';
import {
  BodyParams,
  cloneParams,
  clampParams,
  defaultParams,
  describeChanges,
  SEX_PRESETS,
} from './params';

function applyPatch(target: BodyParams, patch: Partial<BodyParams>): void {
  const { layers, ...rest } = patch;
  Object.assign(target, rest);
  if (layers) Object.assign(target.layers, layers);
  clampParams(target);
}

async function init(): Promise<void> {
  const params = defaultParams();
  const viewport = document.getElementById('viewport')!;

  const scene = new SceneManager(viewport);
  const template = await AnatomyModel.load();
  const model = new AnatomyModel(template, params);
  scene.scene.add(model.group);
  // v4.8 只读测试钩子：仅挂主模型（CompareManager 的对比实例不挂），供真机回归数值断言
  (globalThis as unknown as { __body?: AnatomyModel }).__body = model;
  // v4.9 只读测试钩子：渲染器/环境反射断言用
  (globalThis as unknown as { __scene?: SceneManager }).__scene = scene;
  // v6.0 测量工具（距离 mm / 角度 °）
  const measure = new MeasureManager(scene.scene);
  (globalThis as unknown as { __measure?: MeasureManager }).__measure = measure;

  const compare = new CompareManager(model, scene, template);

  let lastCommitted = cloneParams(params);

  // ---------- 视图状态（背景预设 / 地面网格，v4.2） ----------
  const view = { bg: 'studio' as BgPreset, grid: false };
  const applyView = (bg?: BgPreset, grid?: boolean): void => {
    if (bg) {
      view.bg = bg;
      scene.setBgPreset(bg);
    }
    if (grid !== undefined) {
      view.grid = grid;
      scene.setGridVisible(grid);
    }
    document.body.dataset.bg = view.bg;
    ui.setView(view.bg, view.grid);
  };

  const handlePoseCamera = (before: BodyParams, after: BodyParams): void => {
    if (after.pose === 'side' && before.pose !== 'side') scene.flyTo('side');
    else if (before.pose === 'side' && after.pose !== 'side') scene.flyTo('front');
  };

  const commitExplain = (before: BodyParams, source: string, extra: string[] = []): void => {
    const lines = [...extra, ...describeChanges(before, params)];
    ui.showExplanation(
      lines.length > 0 ? lines : ['参数未发生变化'],
      source,
      compare.summary(params)
    );
    lastCommitted = cloneParams(params);
  };

  const ui = new UI(params, {
    onParamEvent(kind) {
      if (kind === 'live') {
        model.setParams(params);
        return;
      }
      if (kind === 'instant') {
        const before = lastCommitted;
        if (params.sex !== before.sex) Object.assign(params, SEX_PRESETS[params.sex]);
        handlePoseCamera(before, params);
        model.setParams(params);
        commitExplain(before, '面板调整');
        return;
      }
      model.setParams(params);
      commitExplain(lastCommitted, '滑块调整');
    },

    onCommand(text) {
      const patch = parseCommand(text, params);
      if (Object.keys(patch).length === 0) {
        ui.showExplanation(
          ['未识别到可执行的指令。试试：「把体脂率提高8%，肌肉量不变，脂肪优先堆腹部，看侧面」'],
          `自然语言：「${text}」`
        );
        return;
      }
      const { bg, grid, clip, measure: measureCmd, ...bodyPatch } = patch;
      const before = cloneParams(params);
      applyPatch(params, bodyPatch);
      if (params.sex !== before.sex) Object.assign(params, SEX_PRESETS[params.sex]);
      handlePoseCamera(before, params);
      const extra: string[] = [];
      if (bg) extra.push(`背景风格切换为「${BG_LABELS[bg]}」。`);
      if (grid !== undefined) extra.push(grid ? '已显示地面网格。' : '已隐藏地面网格（影棚式无限背景）。');
      if (clip) {
        const cfg = ui.applyClipPatch(clip);
        extra.push(model.setClip(cfg.on, cfg.axis, cfg.t, cfg.flip));
      }
      if (measureCmd) {
        if (measureCmd === 'clear') {
          measure.clear();
          extra.push('已清除全部测量标记。');
        } else {
          ui.applyMeasurePatch(measureCmd);
          extra.push(
            measureCmd === 'off'
              ? '测量模式已关闭。'
              : `测量模式：${measureCmd === 'distance' ? '两点距离 mm' : '三点角度 °'}，点击模型表面放点。`
          );
        }
      }
      applyView(bg, grid);
      model.setParams(params);
      ui.sync();
      commitExplain(before, `自然语言：「${text}」`, extra);
    },

    onBgChange(preset) {
      applyView(preset);
      ui.showExplanation([`背景风格切换为「${BG_LABELS[preset]}」。`], '视图');
    },

    onGridChange(visible) {
      applyView(undefined, visible);
    },

    onSsaoChange(on) {
      scene.setSsao(on);
    },

    onClipChange(on, axis, t, flip) {
      const line = model.setClip(on, axis, t, flip);
      ui.showExplanation([line], '剖切平面');
    },

    onMeasureMode(mode) {
      measure.setMode(mode);
      ui.showExplanation(
        [
          mode === 'off'
            ? '测量模式关闭。'
            : mode === 'distance'
              ? '两点距离模式：依次点击模型表面两个点，读数为毫米直线距离（示意级）。'
              : '三点角度模式：依次点击三个点，第二点为顶点，读数为夹角角度（示意级）。',
        ],
        '测量工具'
      );
    },

    onMeasureClear() {
      measure.clear();
      ui.showExplanation(['已清除全部测量标记。'], '测量工具');
    },

    onSearchQuery(q) {
      return model.findRecs(q).slice(0, 8).map((r) => ({ zh: r.zh, kind: r.kind }));
    },

    onSearchPick(zh) {
      const hits = model.findRecs(zh);
      const rec = hits.find((r) => r.zh === zh) ?? hits[0];
      if (!rec) {
        ui.showExplanation([`未找到「${zh}」，换个关键词试试（支持中文名/英文名模糊匹配）。`], '结构搜索');
        return;
      }
      model.select(rec);
      ui.showStructure({ zh: rec.zh, en: rec.en, kind: rec.kind });
      ui.setSelectionActive(true);
      // v5.0：命中结构所在图层若隐藏则自动打开，保证"直达"可见
      const lk = rec.layerKey as keyof typeof params.layers;
      if (!params.layers[lk]) {
        params.layers[lk] = true;
        model.setParams(params);
        ui.sync();
      }
      scene.flyToBox(model.worldBoxOf(rec));
      ui.showExplanation(
        [`搜索命中「${rec.zh}」（共 ${hits.length} 个匹配），已选中并聚焦；可再点「单独查看」隔离。`],
        '结构搜索'
      );
    },

    onSaveBaseline() {
      compare.save(params);
      ui.setBaselineActive(true);
      ui.showExplanation(
        ['已保存当前参数为基准：左侧为当前模型，右侧为基准模型。继续调整参数即可实时对比。'],
        '前后对比',
        compare.summary(params)
      );
    },

    onClearBaseline() {
      compare.clear();
      ui.setBaselineActive(false);
      ui.showExplanation(['已清除基准，回到单模型视图。'], '前后对比');
    },

    onExport() {
      exportScreenshot(scene, params, compare.active);
    },

    onReset() {
      const before = cloneParams(params);
      applyPatch(params, defaultParams());
      handlePoseCamera(before, params);
      model.setParams(params);
      ui.sync();
      commitExplain(before, '重置参数');
    },

    onIsolate() {
      const rec = model.selectedRec;
      if (!rec) return;
      model.setIsolate(true);
      ui.setIsolateState(true);
      scene.flyToBox(model.worldBoxOf(rec));
      ui.showExplanation([`已隔离「${rec.zh}」：其余结构隐藏，相机聚焦该结构。点「返回全身」恢复。`], '单结构隔离');
    },

    onRestore() {
      model.setIsolate(false);
      ui.setIsolateState(false);
      ui.showExplanation(['已返回全身视图。'], '单结构隔离');
    },

    onExportPart() {
      model
        .exportSelected()
        .then((name) => {
          ui.showExplanation(
            [`已导出独立网格 ${name}（米制、Y-up、几何居中），可直接导入 Blender / Unity / Unreal / three.js 复用。`],
            '单结构导出'
          );
        })
        .catch((err) => {
          ui.showExplanation([`导出失败：${err instanceof Error ? err.message : String(err)}`], '单结构导出');
        });
    },

    onZoom(factor) {
      scene.zoomBy(factor);
    },

    onFocusSelected() {
      const rec = model.selectedRec;
      if (rec) scene.flyToBox(model.worldBoxOf(rec));
      else ui.showExplanation(['先单击选中一块肌肉 / 骨骼 / 神经 / 血管，再聚焦。'], '视图');
    },

    onResetView() {
      scene.resetView();
    },

    onGroupChange(flags) {
      model.setGroupFlags(flags);
    },
  });

  ui.sync();
  // v4.9：SSAO 自适应——真机 GPU 默认开（缝隙体积感），软件渲染自动关避条带伪影
  ui.initSsao(!scene.isSoftwareRenderer);
  applyView();

  // ---------- 点击识别结构 ----------
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let downX = 0;
  let downY = 0;
  scene.canvas.addEventListener('pointerdown', (e) => {
    downX = e.clientX;
    downY = e.clientY;
  });
  scene.canvas.addEventListener('pointerup', (e) => {
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 5) return; // 拖拽旋转不触发识别
    const rect = scene.canvas.getBoundingClientRect();
    ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(ndc, scene.camera);
    if (measure.mode !== 'off') {
      const hit = model.pickPoint(ray);
      if (hit) {
        ui.showExplanation([measure.addPoint(hit.point), `拾取结构：${hit.zh}`], '测量工具');
      } else {
        ui.showExplanation(['未命中模型表面，请点击身体网格放点。'], '测量工具');
      }
      return;
    }
    const rec = model.pickRec(ray);
    model.select(rec);
    ui.showStructure(rec ? { zh: rec.zh, en: rec.en, kind: rec.kind } : null);
    ui.setSelectionActive(!!rec);
  });
  scene.canvas.addEventListener('dblclick', (e) => {
    const rect = scene.canvas.getBoundingClientRect();
    ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(ndc, scene.camera);
    const rec = model.pickRec(ray);
    if (rec) {
      model.select(rec);
      ui.showStructure({ zh: rec.zh, en: rec.en, kind: rec.kind });
      ui.setSelectionActive(true);
      scene.flyToBox(model.worldBoxOf(rec));
    }
  });

  // ---------- 主循环 ----------
  let last = performance.now();
  scene.renderer.setAnimationLoop((t: number) => {
    // v4.4 修复：dt 上限 0.05 在低帧率（软件渲染 ~1fps）下使平滑收敛极慢，
    // 截图/指令后参数长期停在中间值；上限放宽到 0.5（指数平滑仍稳定）
    const dt = Math.min((t - last) / 1000, 0.5);
    last = t;
    model.update(dt);
    compare.update(dt);
    scene.update(dt);
    scene.render();
  });

  document.getElementById('loading')?.remove();
}

init().catch((err) => {
  document.getElementById('loading')?.remove();
  const fatal = document.getElementById('fatal');
  const msg = document.getElementById('fatal-msg');
  if (fatal && msg) {
    fatal.hidden = false;
    msg.textContent = err instanceof Error ? err.message : String(err);
  }
  console.error(err);
});
