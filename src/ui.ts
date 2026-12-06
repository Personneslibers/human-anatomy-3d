/**
 * ui.ts —— lil-gui 参数面板 + 页面 DOM（按钮 / 指令栏 / 解释区 / 统计信息）。
 * 所有界面文字均为中文。
 */

import GUI from 'lil-gui';
import {
  BodyParams,
  PARAM_LIMITS,
  NumericParamKey,
  LAYER_LABELS,
  LayerFlags,
  clampParams,
  computeBMI,
  bmiCategory,
  fatMassKg,
} from './params';
import type { PickInfo, MuscleGroup } from './anatomyModel';
import { MUSCLE_GROUPS } from './anatomyModel';
import type { BgPreset } from './scene';

export type ChangeKind = 'live' | 'finish' | 'instant';

export interface UIEvents {
  /** live=拖动中实时变形；finish=一次拖动结束（生成解释）；instant=姿态/图层立即提交 */
  onParamEvent(kind: ChangeKind): void;
  onCommand(text: string): void;
  onSaveBaseline(): void;
  onClearBaseline(): void;
  onExport(): void;
  onReset(): void;
  onIsolate(): void;
  onRestore(): void;
  onExportPart(): void;
  onZoom(factor: number): void;
  onFocusSelected(): void;
  onResetView(): void;
  onGroupChange(flags: Record<MuscleGroup, boolean>): void;
  onBgChange(preset: BgPreset): void;
  onGridChange(visible: boolean): void;
  onSsaoChange(on: boolean): void;
  /** v5.0 剖切平面 */
  onClipChange(on: boolean, axis: 'x' | 'y' | 'z', t: number, flip: boolean): void;
  /** v5.0 结构搜索：输入联想（最多 8 条）与点选聚焦 */
  onSearchQuery(q: string): Array<{ zh: string; kind: string }>;
  onSearchPick(zh: string): void;
  /** v6.0 测量工具 */
  onMeasureMode(mode: 'off' | 'distance' | 'angle'): void;
  onMeasureClear(): void;
}

interface Displayable {
  updateDisplay(): void;
}

export class UI {
  private gui: GUI;
  private params: BodyParams;
  private events: UIEvents;
  private controllers: Displayable[] = [];
  private bmiProxy = { bmi: '' };
  private bmiController!: Displayable;

  private statsEl = document.getElementById('stats')!;
  private explainEl = document.getElementById('explain')!;
  private explainListEl = document.getElementById('explain-list') as HTMLUListElement;
  private sourceEl: HTMLDivElement;
  private btnBaseline = document.getElementById('btn-baseline') as HTMLButtonElement;
  private btnClear = document.getElementById('btn-clear') as HTMLButtonElement;
  private btnExport = document.getElementById('btn-export') as HTMLButtonElement;
  private btnReset = document.getElementById('btn-reset') as HTMLButtonElement;
  private cmdInput = document.getElementById('cmd-input') as HTMLInputElement;
  private cmdApply = document.getElementById('cmd-apply') as HTMLButtonElement;
  private structActions = document.getElementById('struct-actions') as HTMLDivElement;
  private btnIsolate = document.getElementById('btn-isolate') as HTMLButtonElement;
  private btnExportPart = document.getElementById('btn-export-part') as HTMLButtonElement;
  private btnRestore = document.getElementById('btn-restore') as HTMLButtonElement;
  private groupProxy = Object.fromEntries(MUSCLE_GROUPS.map((g) => [g, true])) as Record<MuscleGroup, boolean>;
  private viewProxy = { bg: 'studio' as BgPreset, grid: false, ssao: false };
  private bgCtrl!: Displayable;
  private gridCtrl!: Displayable;
  private ssaoCtrl!: Displayable;
  private clipProxy = { on: false, axis: 'x' as 'x' | 'y' | 'z', t: 0.5, flip: false };
  private clipCtrls: Displayable[] = [];
  private searchInput = document.getElementById('search-input') as HTMLInputElement;
  private searchList = document.getElementById('search-list') as HTMLDivElement;
  private measureProxy = { mode: 'off' as 'off' | 'distance' | 'angle' };
  private measureCtrl!: Displayable;

  constructor(params: BodyParams, events: UIEvents) {
    this.params = params;
    this.events = events;

    // ---------- lil-gui 参数面板（v6.1 产品级换肤，DOM 契约不变） ----------
    this.gui = new GUI({ title: '参数控制台' });

    const fBasic = this.gui.addFolder('基础');
    this.addNumeric(fBasic, 'height');
    this.addNumeric(fBasic, 'weight');
    this.bmiController = fBasic.add(this.bmiProxy, 'bmi').name('BMI（自动计算）').disable();
    this.controllers.push(this.bmiController);
    const sexCtrl = fBasic
      .add(this.params, 'sex', { 男: 'male', 女: 'female' })
      .name('性别')
      .onChange(() => this.events.onParamEvent('instant'));
    this.controllers.push(sexCtrl);
    this.addNumeric(fBasic, 'age');

    const fComp = this.gui.addFolder('身体成分');
    this.addNumeric(fComp, 'bodyFat');
    this.addNumeric(fComp, 'muscle');

    const fProp = this.gui.addFolder('身体比例');
    this.addNumeric(fProp, 'shoulderWidth');
    this.addNumeric(fProp, 'pelvisWidth');
    this.addNumeric(fProp, 'armLength');
    this.addNumeric(fProp, 'legLength');

    const fFat = this.gui.addFolder('脂肪分布（权重归一化）');
    this.addNumeric(fFat, 'abdomenFat');
    this.addNumeric(fFat, 'limbFat');

    const poseCtrl = this.gui
      .add(this.params, 'pose', { 站立: 'stand', 抬手: 'raiseArm', 侧面视角: 'side' })
      .name('姿态')
      .onChange(() => this.events.onParamEvent('instant'));
    this.controllers.push(poseCtrl);

    const fLayers = this.gui.addFolder('图层开关');
    for (const key of Object.keys(LAYER_LABELS) as (keyof LayerFlags)[]) {
      const c = fLayers
        .add(this.params.layers, key)
        .name(LAYER_LABELS[key])
        .onChange(() => {
          this.events.onParamEvent('instant');
          this.refreshHud();
        });
      this.controllers.push(c);
    }

    const fGroups = this.gui.addFolder('肌群过滤');
    for (const g of MUSCLE_GROUPS) {
      const c = fGroups
        .add(this.groupProxy, g)
        .name(g)
        .onChange(() => this.events.onGroupChange({ ...this.groupProxy }));
      this.controllers.push(c);
    }

    const viewActions = {
      zoomIn: () => this.events.onZoom(0.78),
      zoomOut: () => this.events.onZoom(1.28),
      focus: () => this.events.onFocusSelected(),
      resetView: () => this.events.onResetView(),
    };
    const fView = this.gui.addFolder('视图');
    fView.add(viewActions, 'zoomIn').name('放大（滚轮亦可）');
    fView.add(viewActions, 'zoomOut').name('缩小');
    fView.add(viewActions, 'focus').name('聚焦选中结构');
    fView.add(viewActions, 'resetView').name('复位视角');
    this.bgCtrl = fView
      .add(this.viewProxy, 'bg', { 影棚灰: 'studio', 深空黑: 'dark', 纸白: 'paper' })
      .name('背景风格')
      .onChange((v: BgPreset) => this.events.onBgChange(v));
    this.gridCtrl = fView
      .add(this.viewProxy, 'grid')
      .name('地面网格')
      .onChange((v: boolean) => this.events.onGridChange(v));
    this.controllers.push(this.bgCtrl, this.gridCtrl);
    this.ssaoCtrl = fView
      .add(this.viewProxy, 'ssao')
      .name('环境光遮蔽（画质）')
      .onChange((v: boolean) => this.events.onSsaoChange(v));
    this.controllers.push(this.ssaoCtrl);
    const boostCtrl = fView
      .add(this.params, 'lymphBoost')
      .name('淋巴结夸张（示意×2.2）')
      .onChange(() => this.events.onParamEvent('instant'));
    this.controllers.push(boostCtrl);

    // ---------- v4.5 循环动态 ----------
    const fFlow = this.gui.addFolder('循环动态（v4.5）');
    const flowBloodCtrl = fFlow
      .add(this.params, 'flowBlood')
      .name('血流粒子')
      .onChange(() => this.events.onParamEvent('instant'));
    this.controllers.push(flowBloodCtrl);
    const flowLymphCtrl = fFlow
      .add(this.params, 'flowLymph')
      .name('淋巴回流粒子')
      .onChange(() => this.events.onParamEvent('instant'));
    this.controllers.push(flowLymphCtrl);
    const flowSpeedCtrl = fFlow
      .add(this.params, 'flowSpeed', 0.2, 3, 0.1)
      .name('流速（示意×）')
      .onChange(() => this.events.onParamEvent('instant'));
    this.controllers.push(flowSpeedCtrl);
    const cardiacCtrl = fFlow
      .add(this.params, 'cardiacCycle')
      .name('心动周期')
      .onChange(() => this.events.onParamEvent('instant'));
    this.controllers.push(cardiacCtrl);
    const hrCtrl = fFlow
      .add(this.params, 'heartRate', 40, 180, 1)
      .name('心率（bpm）')
      .onChange(() => this.events.onParamEvent('instant'));
    this.controllers.push(hrCtrl);
    const valvesCtrl = fFlow
      .add(this.params, 'valves')
      .name('瓣膜开闭（示意）')
      .onChange(() => this.events.onParamEvent('instant'));
    this.controllers.push(valvesCtrl);

    // ---------- v4.7 呼吸运动 ----------
    const fBreath = this.gui.addFolder('呼吸运动（v4.7）');
    const breathCtrl = fBreath
      .add(this.params, 'breathing')
      .name('呼吸运动')
      .onChange(() => this.events.onParamEvent('instant'));
    this.controllers.push(breathCtrl);
    const brCtrl = fBreath
      .add(this.params, 'breathRate', 8, 30, 1)
      .name('呼吸频率（次/分）')
      .onChange(() => this.events.onParamEvent('instant'));
    this.controllers.push(brCtrl);
    const thoraxCtrl = fBreath
      .add(this.params, 'thorax')
      .name('胸廓/膈肌联动')
      .onChange(() => this.events.onParamEvent('instant'));
    this.controllers.push(thoraxCtrl);

    // ---------- v5.0 剖切平面 ----------
    const fClip = this.gui.addFolder('剖切平面（v5.0）');
    const clipFire = () =>
      this.events.onClipChange(this.clipProxy.on, this.clipProxy.axis, this.clipProxy.t, this.clipProxy.flip);
    const clipOnCtrl = fClip.add(this.clipProxy, 'on').name('启用剖切').onChange(clipFire);
    const clipAxisCtrl = fClip
      .add(this.clipProxy, 'axis', { '矢状 X': 'x', '冠状 Z': 'z', '横断 Y': 'y' })
      .name('剖切轴')
      .onChange(clipFire);
    const clipTCtrl = fClip.add(this.clipProxy, 't', 0, 1, 0.01).name('剖切位置').onChange(clipFire);
    const clipFlipCtrl = fClip.add(this.clipProxy, 'flip').name('反向保留').onChange(clipFire);
    this.clipCtrls = [clipOnCtrl, clipAxisCtrl, clipTCtrl, clipFlipCtrl];
    this.controllers.push(...this.clipCtrls);

    // ---------- v6.0 测量工具 ----------
    const fMeas = this.gui.addFolder('测量工具（v6.0）');
    this.measureCtrl = fMeas
      .add(this.measureProxy, 'mode', { '关闭': 'off', '两点距离 mm': 'distance', '三点角度 °': 'angle' })
      .name('测量模式')
      .onChange((v: 'off' | 'distance' | 'angle') => {
        this.events.onMeasureMode(v);
        this.refreshHud();
      });
    fMeas.add({ clear: () => this.events.onMeasureClear() }, 'clear').name('清除全部测量');
    const measNote = document.createElement('div');
    measNote.className = 'gui-note';
    measNote.textContent = '开模式后点击模型放点：距离 2 点、角度 3 点（第二点为顶点）；毫米/度，示意级';
    (fMeas as unknown as { $children: HTMLElement }).$children.appendChild(measNote);

    // ---------- v5.0 结构搜索框 ----------
    const kindLabel = (k: string) =>
      k === 'bone' ? '骨' : k === 'muscle' ? '肌' : k === 'nerve' ? '神经' : k === 'organ' ? '器官' : k === 'lymph' ? '淋巴' : '血管';
    const renderHits = (q: string) => {
      this.searchList.innerHTML = '';
      if (!q) return;
      const hits = this.events.onSearchQuery(q).slice(0, 8);
      for (const h of hits) {
        const b = document.createElement('button');
        b.className = 'search-hit';
        b.textContent = `${h.zh}（${kindLabel(h.kind)}）`;
        b.addEventListener('click', () => {
          this.searchInput.value = h.zh;
          this.searchList.innerHTML = '';
          this.events.onSearchPick(h.zh);
        });
        this.searchList.appendChild(b);
      }
      if (hits.length === 0) {
        const d = document.createElement('div');
        d.className = 'search-empty';
        d.textContent = '无匹配结构';
        this.searchList.appendChild(d);
      }
    };
    this.searchInput.addEventListener('input', () => renderHits(this.searchInput.value.trim()));
    this.searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const first = this.searchList.querySelector('button');
        if (first) (first as HTMLButtonElement).click();
      }
    });

    // ---------- 解释区来源标签 ----------
    this.sourceEl = document.createElement('div');
    this.sourceEl.className = 'explain-source';
    this.explainEl.insertBefore(this.sourceEl, this.explainListEl);

    // ---------- 按钮与指令栏 ----------
    this.btnBaseline.addEventListener('click', () => this.events.onSaveBaseline());
    this.btnClear.addEventListener('click', () => this.events.onClearBaseline());
    this.btnExport.addEventListener('click', () => this.events.onExport());
    this.btnReset.addEventListener('click', () => this.events.onReset());
    this.cmdApply.addEventListener('click', () => this.submitCommand());
    this.cmdInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') this.submitCommand();
    });
    this.btnIsolate.addEventListener('click', () => this.events.onIsolate());
    this.btnRestore.addEventListener('click', () => this.events.onRestore());
    this.btnExportPart.addEventListener('click', () => this.events.onExportPart());

    this.refreshInfo();
    this.initHud();
  }

  /** v6.1：顶栏实时 HUD（FPS / 三角面 / 激活层 / 测量模式） */
  private hudFrames = 0;
  private hudLast = performance.now();

  private initHud(): void {
    const tick = () => {
      this.hudFrames++;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    setInterval(() => this.refreshHud(), 500);
    this.refreshHud();
  }

  private refreshHud(): void {
    const fpsEl = document.getElementById('hud-fps');
    const trisEl = document.getElementById('hud-tris');
    const layersEl = document.getElementById('hud-layers');
    const measEl = document.getElementById('hud-meas');
    if (!fpsEl || !trisEl || !layersEl || !measEl) return;
    const now = performance.now();
    const dt = now - this.hudLast;
    if (dt > 0) {
      const fps = (this.hudFrames * 1000) / dt;
      fpsEl.textContent = fps < 10 ? fps.toFixed(1) : String(Math.round(fps));
      this.hudFrames = 0;
      this.hudLast = now;
    }
    const sc = (window as unknown as { __scene?: { renderer?: { info?: { render?: { triangles?: number } } } } })
      .__scene;
    const tris = sc?.renderer?.info?.render?.triangles ?? 0;
    trisEl.textContent = tris > 999999 ? `${(tris / 1000000).toFixed(2)}M` : `${Math.round(tris / 1000)}k`;
    const flags = Object.values(this.params.layers);
    layersEl.textContent = `${flags.filter(Boolean).length}/${flags.length}`;
    measEl.textContent =
      this.measureProxy.mode === 'off' ? 'OFF' : this.measureProxy.mode === 'distance' ? 'DIST' : 'ANG';
  }

  private addNumeric(folder: GUI, key: NumericParamKey): void {
    const lim = PARAM_LIMITS[key];
    const name = lim.unit ? `${lim.label}（${lim.unit}）` : lim.label;
    const c = folder.add(this.params, key, lim.min, lim.max, lim.step).name(name);
    c.onChange(() => {
      clampParams(this.params);
      this.refreshInfo();
      this.events.onParamEvent('live');
    });
    c.onFinishChange(() => this.events.onParamEvent('finish'));
    this.controllers.push(c);
  }

  private submitCommand(): void {
    const text = this.cmdInput.value.trim();
    if (!text) return;
    this.events.onCommand(text);
  }

  /** 参数被外部（指令 / 重置）修改后，同步所有控件显示 */
  sync(): void {
    clampParams(this.params);
    for (const c of this.controllers) c.updateDisplay();
    this.refreshInfo();
  }

  /** v6.0：指令/外部设置测量模式并同步控件 */
  applyMeasurePatch(mode: 'off' | 'distance' | 'angle'): void {
    this.measureProxy.mode = mode;
    this.measureCtrl.updateDisplay();
    this.events.onMeasureMode(mode);
    this.refreshHud();
  }

  refreshInfo(): void {
    const p = this.params;
    const bmi = computeBMI(p);
    const cat = bmiCategory(bmi);
    this.bmiProxy.bmi = `${bmi.toFixed(1)}（${cat}）`;
    this.bmiController.updateDisplay();
    this.statsEl.textContent = `BMI ${bmi.toFixed(1)}（${cat}）· 脂肪 ${fatMassKg(p).toFixed(1)} kg · 身高 ${p.height.toFixed(0)} cm · 体重 ${p.weight.toFixed(1)} kg`;
  }

  /** 外部（指令）修改背景/网格后同步控件显示 */
  setView(bg: BgPreset, grid: boolean): void {
    this.viewProxy.bg = bg;
    this.viewProxy.grid = grid;
    this.bgCtrl.updateDisplay();
    this.gridCtrl.updateDisplay();
  }

  /** 选中状态：显示/隐藏单结构操作按钮 */
  setSelectionActive(active: boolean): void {
    this.structActions.hidden = !active;
    if (!active) this.setIsolateState(false);
  }

  setIsolateState(on: boolean): void {
    this.btnIsolate.hidden = on;
    this.btnRestore.hidden = !on;
  }

  /** 点击识别结果面板 */
  showStructure(info: PickInfo | null): void {
    const zhEl = document.getElementById('struct-zh')!;
    const enEl = document.getElementById('struct-en')!;
    const kindEl = document.getElementById('struct-kind')!;
    if (!info) {
      zhEl.textContent = '未命中结构';
      enEl.textContent = '点击肌肉或骨骼试试';
      kindEl.textContent = '';
      return;
    }
    zhEl.textContent = info.zh;
    enEl.textContent = info.en;
    kindEl.textContent =
      info.kind === 'bone' ? '骨骼' : info.kind === 'muscle' ? '肌肉 / 腱 / 筋膜' : info.kind === 'nerve' ? '神经' : info.kind === 'organ' ? '器官' : info.kind === 'lymph' ? '淋巴' : '血管 / 心';
  }

  /** 更新变化解释区 */
  showExplanation(lines: string[], source: string, baselineLine?: string | null): void {
    this.sourceEl.textContent = source;
    this.explainListEl.innerHTML = '';
    for (const line of lines) {
      const li = document.createElement('li');
      li.textContent = line;
      this.explainListEl.appendChild(li);
    }
    if (baselineLine) {
      const li = document.createElement('li');
      li.className = 'baseline-line';
      li.textContent = baselineLine;
      this.explainListEl.appendChild(li);
    }
  }

  setBaselineActive(active: boolean): void {
    this.btnClear.disabled = !active;
    this.btnBaseline.textContent = active ? '更新基准为当前' : '保存当前为基准';
  }

  /** v4.9：SSAO 自适应默认值（真机 GPU 开 / 软件渲染关），同步 GUI 与渲染器 */
  initSsao(on: boolean): void {
    this.viewProxy.ssao = on;
    this.ssaoCtrl.updateDisplay();
    this.events.onSsaoChange(on);
  }

  /** v5.0：指令修改剖切后同步 GUI（不重复触发事件），返回合并后的配置 */
  applyClipPatch(p: { on: boolean; axis?: 'x' | 'y' | 'z'; t?: number; flip?: boolean }): {
    on: boolean;
    axis: 'x' | 'y' | 'z';
    t: number;
    flip: boolean;
  } {
    this.clipProxy.on = p.on;
    if (p.axis) this.clipProxy.axis = p.axis;
    if (p.t !== undefined) this.clipProxy.t = p.t;
    if (p.flip !== undefined) this.clipProxy.flip = p.flip;
    for (const c of this.clipCtrls) c.updateDisplay();
    return { ...this.clipProxy };
  }
}
