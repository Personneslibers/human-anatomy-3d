/**
 * anatomyModel.ts —— v3 真实解剖网格模型。
 *
 * 数据：BodyParts3D（DBCLS，CC BY-SA 2.1 JP）/ Z-Anatomy（CC BY-SA 4.0）
 * 经 BodyExplorer 项目转换的 glTF：467 块肌肉/腱/筋膜 + 201 块骨骼。
 *
 * 参数化机制：每个结构节点记录静止矩阵，运行时按参数合成变换矩阵
 * （肌肉体积缩放 / 肩宽骨盆宽 / 腿长臂长 / 抬手刚性旋转 / 身高体重整体缩放），
 * 脂肪与皮肤为贴合真实网格测量尺寸的平滑包络壳。
 *
 * 这是教学展示级示意模型，不是医学诊断模型。
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import {
  BodyParams,
  LayerFlags,
  NUMERIC_KEYS,
  clamp,
  clampParams,
  cloneParams,
  fatMassKg,
  fatShares,
  DEFAULT_SHARES,
  ageAdjusted,
  ageFactors,
  organAgeVolume,
  boneLossPct,
} from './params';
import { translateAnatomy } from './anatomyNames';
import { NV_ORIG } from './nvSystems';
import { ORG_ORIG } from './organSystems';
import { LYMPH_ORIG } from './lymphSystems';
import { makeTextSprite } from './textSprite';
import { FlowOverlay } from './flowSystems';

type LayerKey = keyof LayerFlags;

export const MUSCLE_GROUPS = ['头颈', '肩带', '胸', '背', '腹', '盆', '上肢', '下肢'] as const;
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

export interface AnatomyTemplate {
  muscle: THREE.Group;
  skeleton: THREE.Group;
  nerve: THREE.Group;
  vascular: THREE.Group;
  organ: THREE.Group;
  lymph: THREE.Group;
}

export interface PickInfo {
  zh: string;
  en: string;
  kind: 'muscle' | 'bone' | 'nerve' | 'vessel' | 'organ' | 'lymph';
}

interface NodeRec {
  node: THREE.Mesh;
  base: THREE.Matrix4;
  center: THREE.Vector3;
  half: THREE.Vector3;
  kind: 'muscle' | 'bone' | 'nerve' | 'vessel' | 'organ' | 'lymph';
  isArm: boolean;
  isLeg: boolean;
  side: number;
  zh: string;
  en: string;
  group: MuscleGroup;
  layerKey: LayerKey;
  /** 每 25mm 高度 bin 的真实截面半径（|x| / |z| 最大值），供包络壳贴合 */
  bands?: Map<number, [number, number]>;
}

const UP = new THREE.Vector3(0, 1, 0);
function meanVec(vs: THREE.Vector3[]): THREE.Vector3 {
  const m = new THREE.Vector3();
  for (const v of vs) m.add(v);
  return m.multiplyScalar(1 / Math.max(1, vs.length));
}
const _m1 = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();
const _m3 = new THREE.Matrix4();
const _q1 = new THREE.Quaternion();
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _s1 = new THREE.Vector3();

function poseAngle(pose: BodyParams['pose']): number {
  return pose === 'raiseArm' ? 2.2 : 0;
}

/** v4.6 心室收缩波形：收缩期占周期 0.05–0.40（含等容收缩+射血），sin^1.2 平滑 */
function ventPulse(x: number): number {
  return x > 0.05 && x < 0.4 ? Math.pow(Math.sin((Math.PI * (x - 0.05)) / 0.35), 1.2) : 0;
}
/** v4.6 心房收缩（心房踢）：周期末 0.93 附近高斯 bump（环形距离） */
function atrialPulse(x: number): number {
  const d = Math.abs(((x - 0.93 + 0.5) % 1) - 0.5);
  return Math.exp(-(d * d) / (2 * 0.045 * 0.045));
}
/** v4.8 平滑门 0→1（瓣膜相位开关过渡） */
function smooth01(x: number): number {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
}

function flipWinding(geo: THREE.BufferGeometry): void {
  const idx = geo.index;
  if (!idx) return;
  const arr = idx.array as Uint16Array | Uint32Array;
  for (let i = 0; i < arr.length; i += 3) {
    const t = arr[i + 1];
    arr[i + 1] = arr[i + 2];
    arr[i + 2] = t;
  }
  idx.needsUpdate = true;
}

/** 神经/血管按名称着色：神经淡黄、动脉红、静脉蓝、心结构红棕 */
function nvMaterial(name: string, isNerve: boolean): THREE.MeshPhysicalMaterial {
  const n = name.toLowerCase();
  // v4.9 低饱和组织色（去玩具感）：动脉绛红/静脉灰蓝/神经奶油黄
  let color = 0xd3bd85;
  if (!isNerve) {
    if (/vein|venous|saphenous|jugular|vena /.test(n)) color = 0x4a6791;
    else color = 0x9c4136;
  }
  return new THREE.MeshPhysicalMaterial({ color, roughness: 0.5, metalness: 0, clearcoat: 0.22, clearcoatRoughness: 0.45 });
}

/** v4.9 程序化微表面 bump（多倍频值噪声）：组织/骨/血管共用，去"刷漆塑料"感 */
let microTex: THREE.CanvasTexture | null = null;
function microBump(): THREE.CanvasTexture {
  if (microTex) return microTex;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(256, 256);
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const layers = [
    { n: 8, w: 0.5 },
    { n: 32, w: 0.3 },
    { n: 128, w: 0.2 },
  ].map((l) => {
    const a = new Float32Array(l.n * l.n);
    for (let i = 0; i < a.length; i++) a[i] = rnd();
    return { ...l, a };
  });
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      let v = 0;
      for (const L of layers) {
        const fx = (x / 256) * L.n;
        const fy = (y / 256) * L.n;
        const x0 = Math.floor(fx) % L.n;
        const y0 = Math.floor(fy) % L.n;
        const x1 = (x0 + 1) % L.n;
        const y1 = (y0 + 1) % L.n;
        const tx = fx - Math.floor(fx);
        const ty = fy - Math.floor(fy);
        const sx = tx * tx * (3 - 2 * tx);
        const sy = ty * ty * (3 - 2 * ty);
        const a = L.a;
        v += L.w * ((a[y0 * L.n + x0] * (1 - sx) + a[y0 * L.n + x1] * sx) * (1 - sy) + (a[y1 * L.n + x0] * (1 - sx) + a[y1 * L.n + x1] * sx) * sy);
      }
      const b = Math.max(0, Math.min(255, Math.round(128 + (v - 0.5) * 160)));
      const i = (y * 256 + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = b;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  microTex = new THREE.CanvasTexture(c);
  microTex.wrapS = microTex.wrapT = THREE.RepeatWrapping;
  microTex.repeat.set(6, 6);
  return microTex;
}

/** v4.9 名称哈希→[0,1)，用于逐结构色相/明度微差异（真实组织不均匀） */
function nameHash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 1000) / 1000;
}

/** 器官按名称着色（v4.3）：肝红棕、肺粉、胃肠粉褐、肾棕红、膀胱淡黄等 */
function organMaterial(name: string): THREE.MeshPhysicalMaterial {
  const n = name.toLowerCase();
  let color = 0xc07860;
  let membrane = false;
  if (/liver|hepatic/.test(n)) color = 0x8a3324;
  else if (/lung|bronch|trachea|larynx/.test(n)) color = 0xd98c8c;
  else if (/stomach|duodenum|jejunum|ileum|intestine|colon|appendix|rectum|oesophagus|esophagus/.test(n)) color = 0xd9a08c;
  else if (/kidney|renal|suprarenal|adrenal/.test(n)) color = 0x9c4a3a;
  else if (/bladder|ureter/.test(n)) color = 0xe8d8b0;
  else if (/spleen/.test(n)) color = 0x7a2e2e;
  else if (/pancreas|pancreatic/.test(n)) color = 0xe0c080;
  else if (/gallbladder|bile/.test(n)) color = 0x6f8f4a;
  else if (/thyroid|parathyroid|hypophysis|pineal|thymus|endocrine/.test(n)) color = 0xc46a6a;
  else if (/tongue|mouth|palate|gingiva|uvula|pharynx|fauces|salivary|parotid|submandibular|sublingual/.test(n)) color = 0xc4685a;
  else if (/peritoneum|peritoneal|omentum|mesocol|taenia|fascia/.test(n)) { color = 0xe6d8c8; membrane = true; }
  const mat = new THREE.MeshPhysicalMaterial({ color, roughness: 0.38, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.4 });
  if (membrane) {
    // 腹膜/网膜为膜性结构：半透明，透出其后的胃肠
    mat.transparent = true;
    mat.opacity = 0.38;
    mat.depthWrite = false;
    mat.side = THREE.DoubleSide;
  }
  return mat;
}

/** 淋巴（v4.4）：淋巴结/扁桃体统一浅绿（淋巴系统惯例色），湿润感 */
function lymphMaterial(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({ color: 0x79b08a, roughness: 0.42, metalness: 0, clearcoat: 0.3, clearcoatRoughness: 0.5 });
}

const BONE_POROUS = new THREE.Color(0x8f8468);

function torsoGeo(ctrl: Array<[number, number]>, bulge?: { y: number; amp: number; sigma: number; back?: boolean }, depths?: Array<[number, number]>): THREE.BufferGeometry {
  // 手动椭圆环放样：Catmull-Rom 半径/深度插值，y 单调，避免样条过冲丢面
  const SEG = 36;
  const SUB = 5;
  const ds = depths ?? ctrl.map(([y, r]) => [y, r] as [number, number]);
  const cr = (p0: number, p1: number, p2: number, p3: number, t: number): number => {
    const t2 = t * t; const t3 = t2 * t;
    return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
  };
  const rings: Array<{ y: number; r: number; d: number }> = [];
  const n = ctrl.length;
  for (let i = 0; i < n - 1; i++) {
    for (let k = 0; k < SUB; k++) {
      const t = k / SUB;
      const i0 = Math.max(i - 1, 0); const i3 = Math.min(i + 2, n - 1);
      const r = Math.max(cr(ctrl[i0][1], ctrl[i][1], ctrl[i + 1][1], ctrl[i3][1], t), 0.002);
      const d = Math.max(cr(ds[i0][1], ds[i][1], ds[i + 1][1], ds[i3][1], t), 0.002);
      const y = ctrl[i][0] + (ctrl[i + 1][0] - ctrl[i][0]) * t;
      rings.push({ y, r, d });
    }
  }
  rings.push({ y: ctrl[n - 1][0], r: Math.max(ctrl[n - 1][1], 0.002), d: Math.max(ds[n - 1][1], 0.002) });
  const pos: number[] = [];
  for (const ring of rings) {
    for (let j = 0; j < SEG; j++) {
      const th = (j / SEG) * Math.PI * 2;
      pos.push(ring.r * Math.sin(th), ring.y, ring.d * Math.cos(th));
    }
  }
  const idx: number[] = [];
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < SEG; j++) {
      const j2 = (j + 1) % SEG;
      const a = i * SEG + j; const b = i * SEG + j2;
      const c = (i + 1) * SEG + j; const d2 = (i + 1) * SEG + j2;
      idx.push(a, c, b, b, c, d2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  // 保证法线朝外（θ=0 处应指向 +z）
  const nrm = geo.attributes.normal as THREE.BufferAttribute;
  if (nrm.getZ(0) < 0) {
    const ia = geo.index!.array as Uint32Array;
    for (let i = 0; i < ia.length; i += 3) { const t = ia[i + 1]; ia[i + 1] = ia[i + 2]; ia[i + 2] = t; }
    geo.computeVertexNormals();
  }
  if (bulge && Math.abs(bulge.amp) > 1e-4) {
    const p = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i); const y = p.getY(i); const z = p.getZ(i);
      const radial = Math.hypot(x, z) || 1;
      const g = Math.exp(-((y - bulge.y) ** 2) / (2 * bulge.sigma * bulge.sigma));
      const f = bulge.back ? Math.max(0, -z) / radial : Math.max(0, z) / radial;
      p.setZ(i, z + (bulge.back ? -1 : 1) * bulge.amp * g * f);
    }
    geo.computeVertexNormals();
  }
  return geo;
}

function tubeGeo(len: number, r0: number, r1: number, bulge: number, shift = 1): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  for (let j = 0; j <= 14; j++) {
    const t = j / 14;
    const r = (r0 + (r1 - r0) * t) * (1 + bulge * Math.sin(Math.PI * Math.pow(t, shift)));
    pts.push(new THREE.Vector2(Math.max(r, 0.002), t * len));
  }
  return new THREE.LatheGeometry(pts, 16);
}

export class AnatomyModel {
  readonly group = new THREE.Group();
  readonly layers: Record<LayerKey, THREE.Group>;

  private target: BodyParams;
  private current: BodyParams;
  private armAngle = 0;
  private targetX = 0;

  private recs: NodeRec[] = [];
  private pickMeshes: THREE.Mesh[] = [];
  private shellMeshes = new Map<string, THREE.Mesh>();
  private boneMatMap = new Map<THREE.Material, THREE.Material>();
  private shellGeos = new Set<THREE.BufferGeometry>();
  private labelSprites = new Map<string, THREE.Sprite>();

  private groupFlags: Record<MuscleGroup, boolean> = Object.fromEntries(
    MUSCLE_GROUPS.map((g) => [g, true])
  ) as Record<MuscleGroup, boolean>;
  private selected: NodeRec | null = null;
  private highlightMat: THREE.MeshStandardMaterial | null = null;
  private isolate = false;

  // 静止 landmarks
  private H0 = 1.7;
  private shoulderY = 1.4;
  private shoulderX = 0.18;
  private elbowY = 1.1;
  private wristY = 0.85;
  private hipY = 0.9;
  private kneeY = 0.5;
  private ankleY = 0.08;
  private chestY = 1.2;
  private waistY = 1.05;
  private skullCenter = new THREE.Vector3(0, 1.6, 0);
  private skullHalf = new THREE.Vector3(0.08, 0.1, 0.09);

  private matFat = new THREE.MeshStandardMaterial({ color: 0xf2c14e, roughness: 0.4, transparent: true, opacity: 0.26, depthWrite: false });
  private matSkin = new THREE.MeshStandardMaterial({ color: 0xe8b98d, roughness: 0.3, transparent: true, opacity: 0.1, depthWrite: false });
  /** v4.5 循环动态 overlay（血流粒子 + 淋巴回流示意） */
  private flow: FlowOverlay | null = null;
  /** v4.6/v4.7 生理节律时钟（秒）与心/肺缩放集合 */
  private clock = 0;
  private heartRecs: NodeRec[] = [];
  private heartC = new THREE.Vector3();
  private lungSides: Array<{ recs: NodeRec[]; c: THREE.Vector3 }> = [];
  /** v4.8 瓣膜四组（房室左/右 + 主动脉/肺动脉半月瓣）与胸廓/膈肌集合 */
  private valveGroups: Array<{ recs: NodeRec[]; c: THREE.Vector3; axis: THREE.Vector3; av: boolean }> = [];
  private thoraxRecs: NodeRec[] = [];
  private thoraxC = new THREE.Vector3();
  private diaphragmRec: NodeRec | null = null;
  private chamberMats: THREE.MeshPhysicalMaterial[] = [];
  /** v5.0 剖切平面（世界空间，米）；off 时常数推到无穷远不影响渲染 */
  private clipPlane = new THREE.Plane(new THREE.Vector3(1, 0, 0), 1e6);
  private clipOn = false;

  static async load(): Promise<AnatomyTemplate> {
    const base = import.meta.env.BASE_URL ?? '/';
    // v6.0：加载进度上报（作品级加载体验）
    const manager = new THREE.LoadingManager();
    manager.onProgress = (_url, loaded, total) => {
      const el = document.getElementById('loading-text');
      if (el) el.textContent = `正在加载真实解剖网格 ${loaded}/${total}（约 46 MB，首次稍慢）…`;
    };
    const draco = new DRACOLoader(manager);
    draco.setDecoderPath(`${base}draco/`);
    const loader = new GLTFLoader(manager);
    loader.setDRACOLoader(draco);
    const [a, s, n, v, o, l] = await Promise.all([
      loader.loadAsync(`${base}models/anatomy.glb`),
      loader.loadAsync(`${base}models/skeleton.glb`),
      loader.loadAsync(`${base}models/nerve.glb`),
      loader.loadAsync(`${base}models/vascular.glb`),
      loader.loadAsync(`${base}models/organ.glb`),
      loader.loadAsync(`${base}models/lymphatic.glb`),
    ]);
    draco.dispose();
    // 源资产为 Z-up、毫米坐标：旋转到 Y-up 并平移使脚底贴地、左右居中
    const rot = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
    const scenes = [a.scene, s.scene];
    for (const sc of scenes) {
      sc.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) m.geometry.applyMatrix4(rot);
      });
    }
    const box = new THREE.Box3();
    for (const sc of scenes) box.expandByObject(sc);
    const c = box.getCenter(new THREE.Vector3());
    const shift = new THREE.Matrix4().makeTranslation(-c.x, -box.min.y, -c.z);
    for (const sc of scenes) {
      sc.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) m.geometry.applyMatrix4(shift);
      });
    }
    // 神经 / 血管源为 Y-up 米制（Z-Anatomy 导出）：世界矩阵 ×1000 烘焙进几何，
    // 再套用与肌肉/骨骼相同的平移，保证毫米空间对齐；镜像节点翻转绕序。
    // 校准平移 (0,-69,+74)mm：PLNESYMO 导出原点与 BodyExplorer 肌肉源原点不一致，
    // 由颅顶/额极/枕极/椎管四个地标离线标定（脑顶 1704、额极 +55、枕极 -119、脊髓 z -77）。
    const mm = new THREE.Matrix4().makeScale(1000, 1000, 1000);
    const calib = new THREE.Matrix4().makeTranslation(0, -69, 74);
    for (const [sc, tag] of [[n.scene, 'nerve'], [v.scene, 'vessel'], [o.scene, 'organ'], [l.scene, 'lymph']] as [THREE.Group, string][]) {
      sc.updateMatrixWorld(true);
      const strays: THREE.Mesh[] = [];
      sc.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        // v4.4：淋巴文件内含脾/胸腺网格，与器官层重复 → 跳过
        if (tag === 'lymph' && /spleen|thymus/i.test(m.name)) {
          strays.push(m);
          return;
        }
        const geo = m.geometry.clone();
        const W = mm.clone().multiply(m.matrixWorld);
        if (W.determinant() < 0) flipWinding(geo);
        geo.applyMatrix4(W);
        geo.applyMatrix4(shift);
        geo.applyMatrix4(calib);
        geo.computeBoundingBox();
        const cc = geo.boundingBox!.getCenter(new THREE.Vector3());
        // v4.4：淋巴文件混有 Blender 文本对象（扁片状标题字mesh），按几何特征剔除
        if (tag === 'lymph') {
          const sz = geo.boundingBox!.getSize(new THREE.Vector3());
          if (sz.z < 2 && sz.x > 100 && sz.y < 60) {
            strays.push(m);
            geo.dispose();
            return;
          }
        }
        if (cc.y < -500 || cc.y > 2500 || Math.abs(cc.x) > 1000 || Math.abs(cc.z) > 1000) {
          strays.push(m);
          geo.dispose();
          return;
        }
        m.geometry = geo;
        m.position.set(0, 0, 0);
        m.quaternion.identity();
        m.scale.set(1, 1, 1);
        m.matrix.identity();
        m.matrixAutoUpdate = false;
        m.material = tag === 'organ' ? organMaterial(m.name) : tag === 'lymph' ? lymphMaterial() : nvMaterial(m.name, tag === 'nerve');
      });
      for (const m of strays) m.parent?.remove(m);
      // 烘焙已含全部祖先变换：整链归零，避免渲染时父节点 TRS 二次叠加（organ.glb 的 .j 组节点带变换）
      sc.traverse((o) => {
        o.position.set(0, 0, 0);
        o.quaternion.identity();
        o.scale.set(1, 1, 1);
        o.matrix.identity();
        o.matrixAutoUpdate = false;
      });
      sc.updateMatrixWorld(true);
    }
    return { muscle: a.scene, skeleton: s.scene, nerve: n.scene, vascular: v.scene, organ: o.scene, lymph: l.scene };
  }

  constructor(template: AnatomyTemplate, initial: BodyParams) {
    this.target = clampParams(cloneParams(initial));
    this.current = cloneParams(this.target);

    this.layers = {
      skeleton: new THREE.Group(),
      muscle: new THREE.Group(),
      fat: new THREE.Group(),
      skin: new THREE.Group(),
      nerves: new THREE.Group(),
      vessels: new THREE.Group(),
      organs: new THREE.Group(),
      lymph: new THREE.Group(),
      labels: new THREE.Group(),
    };
    const order: Record<LayerKey, number> = { skeleton: 0, muscle: 1, nerves: 1, vessels: 1, organs: 1, lymph: 1, fat: 2, skin: 3, labels: 999 };
    for (const key of Object.keys(this.layers) as LayerKey[]) {
      this.layers[key].renderOrder = order[key];
      this.group.add(this.layers[key]);
    }

    this.layers.muscle.add(template.muscle.clone(true));
    this.layers.skeleton.add(template.skeleton.clone(true));
    this.layers.nerves.add(template.nerve.clone(true));
    this.layers.vessels.add(template.vascular.clone(true));
    this.layers.organs.add(template.organ.clone(true));
    this.layers.lymph.add(template.lymph.clone(true));
    this.group.updateMatrixWorld(true);

    this.collect(template);
    this.measure();
    this.flow = new FlowOverlay(this.recs);
    this.group.add(this.flow.overlay);
    // v4.6：心腔/乳头肌/冠脉随心动周期缩放（心腔网格在血管资产内）；绕心中心
    const chambers = this.recs.filter((r) => r.kind === 'vessel' && /^(Left|Right) (atrium|ventricle)$/.test(r.en));
    this.heartRecs = this.recs.filter(
      (r) => r.kind === 'vessel' && (/^(Left|Right) (atrium|ventricle)$/.test(r.en) || /papillary muscle|of heart|cardiac vein|coronary/i.test(r.en))
    );
    const hc = chambers.length ? chambers : this.recs.filter((r) => r.node.name === 'Pulmonary_trunk');
    this.heartC = meanVec(hc.map((r) => r.center));
    // v4.7：肺叶/肺段/肺表面结构随呼吸缩放（排除支气管树）；绕各侧肺中心
    const lungAll = this.recs.filter((r) => r.kind === 'organ' && /lung/i.test(r.en) && !/bronchus/i.test(r.en));
    for (const sgn of [1, -1]) {
      const rs = lungAll.filter((r) => (r.center.x >= 0 ? 1 : -1) === sgn);
      if (rs.length) this.lungSides.push({ recs: rs, c: meanVec(rs.map((r) => r.center)) });
    }
    this.enhanceMaterials();
    // v4.8：瓣叶按四组瓣膜聚类；轴=血流方向（房室瓣 atrium→ventricle，半月瓣 ventricle→出口）
    const leaflets = this.recs.filter((r) => r.kind === 'vessel' && /leaflet/i.test(r.en));
    const valveDefs: Array<{ re: RegExp; av: boolean; from: RegExp; to: RegExp }> = [
      { re: /right atrioventricular valve/, av: true, from: /^Right atrium$/, to: /^Right ventricle$/ },
      { re: /left atrioventricular valve/, av: true, from: /^Left atrium$/, to: /^Left ventricle$/ },
      { re: /^(Left coronary|Non-coronary|Right coronary) leaflet$/, av: false, from: /^Left ventricle$/, to: /aorta/i },
      { re: /semilunar leaflet of pulmonary valve/, av: false, from: /^Right ventricle$/, to: /pulmonary trunk|pulmonary artery/i },
    ];
    for (const vd of valveDefs) {
      const rs = leaflets.filter((r) => vd.re.test(r.en));
      if (!rs.length) continue;
      const c = meanVec(rs.map((r) => r.center));
      const cf = this.recs.find((r) => vd.from.test(r.en));
      const ct = this.recs.find((r) => vd.to.test(r.en));
      const axis = cf && ct ? ct.center.clone().sub(cf.center).normalize() : new THREE.Vector3(0, 1, 0);
      this.valveGroups.push({ recs: rs, c, axis, av: vd.av });
    }
    // v4.8：胸廓=24 肋+胸骨三段；膈肌为独立肌肉网格；心腔材质克隆独立实例（避免基准对比写回染色）
    this.thoraxRecs = this.recs.filter(
      (r) => r.kind === 'bone' && (/rib$/.test(r.en) || /^(body of sternum|manubrium|xiphoid process)$/.test(r.en))
    );
    if (this.thoraxRecs.length) this.thoraxC = meanVec(this.thoraxRecs.map((r) => r.center));
    this.diaphragmRec = this.recs.find((r) => r.kind === 'muscle' && r.en === 'diaphragm') ?? null;
    for (const r of this.recs.filter((x) => /^(Left|Right) (atrium|ventricle)$/.test(x.en))) {
      const m = r.node as THREE.Mesh;
      m.material = (m.material as THREE.Material).clone();
      this.chamberMats.push(m.material as THREE.MeshPhysicalMaterial);
    }
    this.buildLabels();
    this.applyVisibility();
    this.applyTransforms();
    this.rebuildShells();
  }

  get params(): BodyParams {
    return cloneParams(this.target);
  }

  setParams(p: BodyParams, immediate = false): void {
    this.target = clampParams(cloneParams(p));
    this.applyVisibility();
    if (immediate) {
      this.current = cloneParams(this.target);
      this.armAngle = poseAngle(this.target.pose);
      this.applyTransforms();
      this.rebuildShells();
    }
  }

  setX(x: number, immediate = false): void {
    this.targetX = x;
    if (immediate) this.group.position.x = x;
  }

  update(dt: number): void {
    // v4.4 修复：低帧率（软件渲染 ~2fps）下速率 7 收敛过慢，提高到 10
    const k = 1 - Math.exp(-dt * 10);
    let changed = false;
    this.clock += dt;
    // v4.4 修复：离散字段（性别/淋巴夸张/图层/姿态）此前只进 target 不进 current，
    // 导致女性包络壳与骨密度性别差异在非 immediate 路径失效 → 每帧立即同步
    if (this.current.sex !== this.target.sex) { this.current.sex = this.target.sex; changed = true; }
    if (this.current.lymphBoost !== this.target.lymphBoost) { this.current.lymphBoost = this.target.lymphBoost; changed = true; }
    // v4.5：循环动态离散字段每帧同步；血管壁半透明随血流开关切换
    if (this.current.flowBlood !== this.target.flowBlood) {
      this.current.flowBlood = this.target.flowBlood;
      this.flow?.setBloodWalls(this.current.flowBlood);
      changed = true;
    }
    if (this.current.flowLymph !== this.target.flowLymph) { this.current.flowLymph = this.target.flowLymph; changed = true; }
    if (this.current.flowSpeed !== this.target.flowSpeed) { this.current.flowSpeed = this.target.flowSpeed; changed = true; }
    // v4.6/v4.7：生理节律离散字段每帧同步
    if (this.current.cardiacCycle !== this.target.cardiacCycle) { this.current.cardiacCycle = this.target.cardiacCycle; changed = true; }
    if (this.current.heartRate !== this.target.heartRate) { this.current.heartRate = this.target.heartRate; changed = true; }
    if (this.current.breathing !== this.target.breathing) { this.current.breathing = this.target.breathing; changed = true; }
    if (this.current.breathRate !== this.target.breathRate) { this.current.breathRate = this.target.breathRate; changed = true; }
    // v4.8：瓣膜/胸廓离散字段每帧同步；瓣膜开启时心腔壁半透明以显示腔内瓣叶
    if (this.current.valves !== this.target.valves) {
      this.current.valves = this.target.valves;
      for (const m of this.chamberMats) {
        m.transparent = this.current.valves;
        m.opacity = this.current.valves ? 0.3 : 1;
        m.depthWrite = !this.current.valves;
        m.needsUpdate = true;
      }
      changed = true;
    }
    if (this.current.thorax !== this.target.thorax) { this.current.thorax = this.target.thorax; changed = true; }
    if (this.current.pose !== this.target.pose) { this.current.pose = this.target.pose; changed = true; }
    for (const lk of Object.keys(this.target.layers) as (keyof LayerFlags)[]) {
      if (this.current.layers[lk] !== this.target.layers[lk]) { this.current.layers[lk] = this.target.layers[lk]; changed = true; }
    }
    for (const key of NUMERIC_KEYS) {
      const diff = this.target[key] - this.current[key];
      if (Math.abs(diff) > 1e-4) { this.current[key] += diff * k; changed = true; }
      else if (this.current[key] !== this.target[key]) { this.current[key] = this.target[key]; changed = true; }
    }
    const ta = poseAngle(this.target.pose);
    const dA = ta - this.armAngle;
    if (Math.abs(dA) > 1e-4) { this.armAngle += dA * k; changed = true; }
    else if (this.armAngle !== ta) { this.armAngle = ta; changed = true; }
    const dx = this.targetX - this.group.position.x;
    if (Math.abs(dx) > 1e-4) { this.group.position.x += dx * k; changed = true; }
    else if (this.group.position.x !== this.targetX) { this.group.position.x = this.targetX; changed = true; }
    // v4.6/v4.7：节律动画每帧驱动变换（心腔/肺容积随相位变化）
    if (this.current.cardiacCycle || this.current.breathing) changed = true;
    // v4.8：瓣膜相位/胸廓联动每帧驱动
    if (this.current.valves || (this.current.thorax && this.current.breathing)) changed = true;
    if (changed) {
      this.applyTransforms();
      this.rebuildShells();
    }
    // v4.5：粒子每帧推进（与参数收敛无关）；隔离查看时隐藏循环 overlay
    // v4.6：动脉粒子流速随收缩期脉冲式加快（峰值×1.9，示意阻尼）
    const artPulse = this.current.cardiacCycle ? ventPulse((this.clock * this.current.heartRate / 60) % 1) : 0;
    this.flow?.update(
      dt,
      this.current.flowSpeed,
      this.current.flowBlood && this.current.layers.vessels && !this.isolate,
      this.current.flowLymph && this.current.layers.lymph && !this.isolate,
      artPulse
    );
  }

  /** 点击识别：返回命中的结构记录 */
  pickRec(raycaster: THREE.Raycaster): NodeRec | null {
    const targets = this.pickMeshes.filter((m) => {
      const rec = m.userData.rec as NodeRec;
      return m.visible && this.layers[rec.layerKey].visible;
    });
    const hits = raycaster.intersectObjects(targets, false);
    if (hits.length === 0) return null;
    return hits[0].object.userData.rec as NodeRec;
  }

  /** 点击识别：返回命中的结构中文名 / 英文名 */
  pick(raycaster: THREE.Raycaster): PickInfo | null {
    const rec = this.pickRec(raycaster);
    return rec ? { zh: rec.zh, en: rec.en, kind: rec.kind } : null;
  }

  /** v6.0 测量拾取：命中点世界坐标（米）＋结构名 */
  pickPoint(raycaster: THREE.Raycaster): { point: THREE.Vector3; zh: string } | null {
    const targets = this.pickMeshes.filter((m) => {
      const rec = m.userData.rec as NodeRec;
      return m.visible && this.layers[rec.layerKey].visible;
    });
    const hits = raycaster.intersectObjects(targets, false);
    if (hits.length === 0) return null;
    return { point: hits[0].point.clone(), zh: (hits[0].object.userData.rec as NodeRec).zh };
  }

  dispose(): void {
    this.flow?.dispose();
    this.shellGeos.forEach((g) => g.dispose());
    this.matFat.dispose();
    this.matSkin.dispose();
    this.highlightMat?.dispose();
    this.labelSprites.forEach((s) => { s.material.map?.dispose(); s.material.dispose(); });
  }

  // ---------------------------------------------------------------- 初始化

  private collect(template: AnatomyTemplate): void {
    const scan = (root: THREE.Group, kind: NodeRec['kind']) => {
      root.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.geometry.computeBoundingBox();
        const bb = mesh.geometry.boundingBox!.clone();
        bb.applyMatrix4(mesh.matrixWorld);
        const center = bb.getCenter(new THREE.Vector3());
        const half = bb.getSize(new THREE.Vector3()).multiplyScalar(0.5);
        const rawName = kind === 'nerve' || kind === 'vessel'
          ? (NV_ORIG[mesh.name] ?? mesh.name.replace(/_/g, ' '))
          : kind === 'organ'
            ? (ORG_ORIG[mesh.name] ?? mesh.name.replace(/_/g, ' '))
            : kind === 'lymph'
              ? (LYMPH_ORIG[mesh.name] ?? mesh.name.replace(/_/g, ' '))
              : (mesh.name || 'unnamed').replace(/_/g, ' ');
        const tr = translateAnatomy(rawName, kind);
        const layerKey: LayerKey =
          kind === 'bone' ? 'skeleton' : kind === 'muscle' ? 'muscle' : kind === 'nerve' ? 'nerves' : kind === 'organ' ? 'organs' : kind === 'lymph' ? 'lymph' : 'vessels';
        const rec: NodeRec = {
          node: mesh,
          base: mesh.matrix.clone(),
          center,
          half,
          kind,
          isArm: false,
          isLeg: false,
          side: center.x >= 0 ? 1 : -1,
          zh: tr.zh,
          en: tr.en,
          group: '胸',
          layerKey,
        };
        mesh.userData.rec = rec;
        mesh.userData.kind = kind;
        mesh.matrixAutoUpdate = false;
        // v4.4：骨材质独立克隆——基准对比模型 clone(true) 共享材质，
        // 若直接改共享材质会被基准模型（默认年龄）每帧写回，骨密度示意失效
        if (kind === 'bone') {
          const src = mesh.material as THREE.Material;
          let own = this.boneMatMap.get(src);
          if (!own) {
            own = src.clone();
            this.boneMatMap.set(src, own);
          }
          mesh.material = own;
        }
        if (kind === 'muscle') mesh.castShadow = true;
        if (kind === 'muscle' || kind === 'bone') {
          const bands = new Map<number, [number, number]>();
          const pa = mesh.geometry.attributes.position as THREE.BufferAttribute;
          const vv = new THREE.Vector3();
          for (let i = 0; i < pa.count; i++) {
            vv.fromBufferAttribute(pa, i).applyMatrix4(mesh.matrix);
            const key = Math.round(vv.y / 25);
            const cur = bands.get(key);
            const ax = Math.abs(vv.x); const az = Math.abs(vv.z);
            if (!cur) bands.set(key, [ax, az]);
            else { cur[0] = Math.max(cur[0], ax); cur[1] = Math.max(cur[1], az); }
          }
          rec.bands = bands;
        }
        this.recs.push(rec);
        this.pickMeshes.push(mesh);
      });
    };
    scan(this.layers.muscle, 'muscle');
    scan(this.layers.skeleton, 'bone');
    scan(this.layers.nerves, 'nerve');
    scan(this.layers.vessels, 'vessel');
    scan(this.layers.organs, 'organ');
    scan(this.layers.lymph, 'lymph');
    void template;
  }

  /** 肌群分组：空间优先 + 名称关键词 */
  private classifyGroup(r: NodeRec): MuscleGroup {
    const n = r.en.toLowerCase();
    const c = r.center;
    if (r.isArm) return '上肢';
    if (r.isLeg) return '下肢';
    if (c.y > this.shoulderY + 0.01 * this.H0) return '头颈';
    if (/deltoid|trapezius|rhomboid|levator scapulae|supraspinatus|infraspinatus|teres|subscapularis|subclavius/.test(n)) return '肩带';
    if (/pectoralis|serratus anterior|intercostal|transversus thoracis|diaphragm/.test(n)) return '胸';
    if (/latissimus|spinalis|longissimus|iliocostalis|multifidus|rotatores|intertransvers|interspinales|semispinalis|splenius|erector/.test(n)) return '背';
    if (/gluteus|piriformis|obturator|gemellus|quadratus femoris|psoas|iliacus|coccygeus|pubo|iliococcygeus|levator ani|sphincter/.test(n)) return '盆';
    if (/abdominis|oblique|transversus abdominis|quadratus lumborum/.test(n)) return '腹';
    return c.y > this.waistY ? '胸' : '腹';
  }

  private boneBox(name: string): THREE.Box3 | null {
    const rec = this.recs.find((r) => r.kind === 'bone' && r.en === name);
    if (!rec) return null;
    return new THREE.Box3(rec.center.clone().sub(rec.half), rec.center.clone().add(rec.half));
  }

  private measure(): void {
    const all = new THREE.Box3();
    for (const r of this.recs) {
      if (r.kind === 'nerve' || r.kind === 'vessel' || r.kind === 'organ' || r.kind === 'lymph') continue; // 神经血管器官淋巴不参与身高/地标测量
      all.expandByPoint(_v1.copy(r.center).sub(r.half));
      all.expandByPoint(_v1.copy(r.center).add(r.half));
    }
    this.H0 = Math.max(all.max.y - all.min.y, 0.5);

    const hum = this.boneBox('left humerus') ?? this.boneBox('right humerus');
    const fem = this.boneBox('left femur') ?? this.boneBox('right femur');
    const tib = this.boneBox('left tibia') ?? this.boneBox('right tibia');
    const rad = this.boneBox('left radius') ?? this.boneBox('right radius');
    if (hum) {
      this.shoulderY = hum.max.y;
      this.elbowY = hum.min.y;
      this.shoulderX = Math.abs((hum.max.x + hum.min.x) / 2) + 0.02;
    }
    if (rad) this.wristY = rad.min.y;
    if (fem) { this.hipY = fem.max.y; this.kneeY = fem.min.y; }
    if (tib) this.ankleY = tib.min.y;
    const torsoLen = this.shoulderY - this.hipY;
    this.chestY = this.hipY + torsoLen * 0.68;
    this.waistY = this.hipY + torsoLen * 0.3;

    // 颅骨范围
    const skull = new THREE.Box3();
    let has = false;
    for (const r of this.recs) {
      if (r.kind === 'bone' && r.center.y > this.shoulderY + 0.05 * this.H0) {
        skull.expandByPoint(_v1.copy(r.center).sub(r.half));
        skull.expandByPoint(_v1.copy(r.center).add(r.half));
        has = true;
      }
    }
    if (has) {
      skull.getCenter(this.skullCenter);
      skull.getSize(this.skullHalf).multiplyScalar(0.5);
    }

    // 空间分类：手臂 / 腿
    for (const r of this.recs) {
      const c = r.center;
      r.isLeg = c.y < this.hipY - 0.015 * this.H0;
      r.isArm = !r.isLeg && c.y < this.shoulderY + 0.01 * this.H0 && Math.abs(c.x) > this.shoulderX * 0.62 && c.y > this.wristY - 0.1 * this.H0;
    }
    // 肌群分组（依赖空间分类）
    for (const r of this.recs) {
      if (r.kind === 'muscle') r.group = this.classifyGroup(r);
    }
  }

  private enhanceMaterials(): void {
    const seen = new Set<THREE.Material>();
    for (const r of this.recs) {
      const mats = Array.isArray(r.node.material) ? r.node.material : [r.node.material];
      for (const m of mats) {
        if (seen.has(m)) continue;
        seen.add(m);
        const std = m as THREE.MeshStandardMaterial;
        if ((std as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial) {
          std.envMapIntensity = 0.8;
          // v4.9：微表面 bump + 轻度去饱和（血管/器官/淋巴共用物理材质分支）
          std.bumpMap = microBump();
          std.bumpScale = 0.006;
          std.color.offsetHSL(0, -0.05, 0);
          continue;
        }
        if (std.isMeshStandardMaterial) {
          std.roughness = Math.min(std.roughness ?? 0.6, 0.55);
          std.envMapIntensity = 0.7;
          if (std.name === 'muscle') {
            // v4.3 湿润组织质感：clearcoat 物理材质替代标准材质
            // v4.9：clearcoat 更宽更柔（湿组织而非清漆）+ sheen 近似次表面 rim + 微表面 bump
            const phys = new THREE.MeshPhysicalMaterial({
              color: new THREE.Color(0.42, 0.09, 0.08),
              roughness: 0.55,
              metalness: 0,
              clearcoat: 0.35,
              clearcoatRoughness: 0.42,
              sheen: 0.3,
              sheenColor: new THREE.Color(0x6a2020),
              sheenRoughness: 0.6,
              envMapIntensity: 0.8,
              bumpMap: microBump(),
              bumpScale: 0.02,
            });
            phys.name = 'muscle';
            for (const r2 of this.recs) {
              if (r2.node.material === std) {
                // v4.9 逐肌群微差异：明度/饱和 ± 少量抖动，避免整片同色塑料感
                const pm = phys.clone();
                const h = nameHash(r2.en);
                pm.color = phys.color.clone().offsetHSL(0, (h - 0.5) * 0.06, (nameHash(r2.en + 'L') - 0.5) * 0.07);
                r2.node.material = pm;
              }
            }
            std.dispose();
          } else if (std.name === 'tendon') std.color.setRGB(0.85, 0.8, 0.7);
          // v4.9：骨/其余标准材质——死白改暖象牙 + 微表面 bump
          std.bumpMap = microBump();
          std.bumpScale = 0.01;
          if (std.color.r > 0.8 && std.color.g > 0.8 && std.color.b > 0.8) std.color.setRGB(0.88, 0.84, 0.74);
        }
      }
    }
  }

  private buildLabels(): void {
    // 模型内部为毫米空间，标注尺寸按 H0 比例换算，保证最终世界尺寸约 0.26m
    const H = this.H0;
    const hf = (this.target.height / 100) / H;
    const ww = 0.22 / hf;
    const wanted = ['三角肌', '胸大肌', '斜方肌', '背阔肌', '肱二头肌长头', '腹直肌', '臀大肌', '股直肌', '腓肠肌内侧头'];
    // 锚定结构高度 + 最小间距防重叠
    const anchors = wanted
      .map((zh) => ({ zh, rec: this.recs.find((r) => r.zh.includes(zh) && r.side === 1) ?? this.recs.find((r) => r.zh.includes(zh)) }))
      .filter((x): x is { zh: string; rec: NodeRec } => !!x.rec)
      .sort((a, b) => b.rec.center.y - a.rec.center.y);
    let prevY = Infinity;
    for (const { zh, rec } of anchors) {
      const y = Math.min(rec.center.y, prevY - 0.075 * H);
      prevY = y;
      const sprite = makeTextSprite(zh, { worldWidth: ww });
      sprite.position.set(0.21 * H, y, 0);
      sprite.userData.rest = sprite.position.clone();
      this.layers.labels.add(sprite);
      this.labelSprites.set(zh, sprite);
    }
    const skullSprite = makeTextSprite('颅骨', { worldWidth: ww });
    skullSprite.position.set(-0.24 * H, this.skullCenter.y + 0.02 * H, 0);
    this.layers.labels.add(skullSprite);
    const skinSprite = makeTextSprite('皮肤外壳', { worldWidth: ww });
    skinSprite.position.set(0.21 * H, this.shoulderY + 0.09 * H, 0);
    this.layers.labels.add(skinSprite);
  }

  private applyVisibility(): void {
    for (const key of Object.keys(this.layers) as LayerKey[]) {
      this.layers[key].visible = this.target.layers[key];
    }
    if (this.isolate) {
      this.layers.fat.visible = false;
      this.layers.skin.visible = false;
      this.layers.labels.visible = false;
    }
    for (const r of this.recs) {
      let v = this.target.layers[r.layerKey];
      if (r.kind === 'muscle') v = v && this.groupFlags[r.group];
      if (this.isolate) v = r === this.selected;
      r.node.visible = v;
    }
  }

  /** 肌群过滤开关 */
  setGroupFlags(flags: Record<MuscleGroup, boolean>): void {
    this.groupFlags = { ...flags };
    this.applyVisibility();
  }

  get groups(): Record<MuscleGroup, boolean> {
    return { ...this.groupFlags };
  }

  /** 选中高亮（材质克隆 + 自发光） */
  select(rec: NodeRec | null): void {
    if (this.selected && this.highlightMat) {
      this.selected.node.material = this.selected.node.userData.baseMat as THREE.Material;
      this.highlightMat.dispose();
      this.highlightMat = null;
    }
    this.selected = rec;
    if (rec) {
      const base = rec.node.material as THREE.MeshStandardMaterial;
      rec.node.userData.baseMat = base;
      const hl = base.clone();
      hl.emissive = new THREE.Color(0x2f7fff);
      hl.emissiveIntensity = 0.55;
      // v5.0：剖切开启时高亮材质同样参与裁剪
      if (this.clipOn) {
        hl.clippingPlanes = [this.clipPlane];
        hl.clipShadows = true;
        hl.side = THREE.DoubleSide;
      }
      this.highlightMat = hl;
      rec.node.material = hl;
    }
    if (this.isolate) this.applyVisibility();
  }

  /** v5.0：剖切开关/轴/位置/反向。返回解释行（轴名＋距体中心毫米＋保留侧） */
  setClip(on: boolean, axis: 'x' | 'y' | 'z', t: number, flip: boolean): string {
    this.clipOn = on;
    const ai = axis === 'x' ? 0 : axis === 'y' ? 1 : 2;
    const min = new THREE.Vector3(Infinity, Infinity, Infinity);
    const max = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
    for (const r of this.recs) {
      // v5.0 修复：rec.center/half 存的是毫米（局部几何单位），不能直接当米用；
      // 统一走 worldBoxOf（真实世界米制盒），并剔除 NaN/离群盒防污染
      const bb = this.worldBoxOf(r);
      const s = bb.min.x + bb.min.y + bb.min.z + bb.max.x + bb.max.y + bb.max.z;
      if (!Number.isFinite(s)) continue;
      if (Math.abs(bb.min.x) > 20 || Math.abs(bb.max.x) > 20 || Math.abs(bb.min.y) > 20 || Math.abs(bb.max.y) > 20 || Math.abs(bb.min.z) > 20 || Math.abs(bb.max.z) > 20) continue;
      min.min(bb.min);
      max.max(bb.max);
    }
    const tc = Math.min(1, Math.max(0, t));
    const coord = min.getComponent(ai) + tc * (max.getComponent(ai) - min.getComponent(ai));
    const center = (min.getComponent(ai) + max.getComponent(ai)) / 2;
    const s = flip ? -1 : 1;
    this.clipPlane.normal.set(0, 0, 0).setComponent(ai, s);
    this.clipPlane.constant = on ? -s * coord : 1e6;
    // 逐材质挂/卸裁剪面；开启时 DoubleSide 让断面内壁可见（空心剖切示意）
    const seen = new Set<THREE.Material>();
    this.group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (!m || seen.has(m)) continue;
        seen.add(m);
        if (on) {
          if (m.userData.__side === undefined) m.userData.__side = m.side;
          m.clippingPlanes = [this.clipPlane];
          m.clipShadows = true;
          m.side = THREE.DoubleSide;
        } else {
          m.clippingPlanes = null;
          if (m.userData.__side !== undefined) m.side = m.userData.__side as THREE.Side;
        }
        m.needsUpdate = true;
      }
    });
    const axisLabel = axis === 'x' ? '矢状（X）' : axis === 'y' ? '横断（Y）' : '冠状（Z）';
    const mm = Math.round((coord - center) * 1000);
    const keep = flip ? '负侧' : '正侧';
    return on
      ? `剖切面：${axisLabel} · 距体中心 ${mm >= 0 ? '+' : ''}${mm} mm · 保留${keep}半（断面为空心示意，无 cap 填充）。`
      : '已关闭剖切，恢复完整模型。';
  }

  get clipActive(): boolean {
    return this.clipOn;
  }

  /** v5.0：结构搜索——中文名/英文名模糊匹配，精确＞前缀＞包含排序 */
  findRecs(q: string): NodeRec[] {
    const s = q.trim().toLowerCase();
    if (!s) return [];
    const hit = this.recs.filter((r) => r.zh.includes(q.trim()) || r.en.toLowerCase().includes(s));
    const rank = (r: NodeRec) => (r.zh === q.trim() ? 0 : r.zh.startsWith(q.trim()) ? 1 : r.zh.includes(q.trim()) ? 2 : 3);
    return hit.sort((a, b) => rank(a) - rank(b));
  }

  get selectedRec(): NodeRec | null {
    return this.selected;
  }

  /** 隔离查看：仅显示选中结构 */
  setIsolate(on: boolean): void {
    this.isolate = on && !!this.selected;
    this.applyVisibility();
  }

  get isolated(): boolean {
    return this.isolate;
  }

  /** 选中结构的世界包围盒（米） */
  worldBoxOf(rec: NodeRec): THREE.Box3 {
    rec.node.updateWorldMatrix(true, false);
    const bb = rec.node.geometry.boundingBox!.clone();
    bb.applyMatrix4(rec.node.matrixWorld);
    return bb;
  }

  /** 导出选中结构为独立 GLB（米制、Y-up、居中），可拿去其他 DCC / 引擎使用 */
  exportSelected(): Promise<string> {
    return new Promise((resolve, reject) => {
      const rec = this.selected;
      if (!rec) { reject(new Error('未选中结构')); return; }
      rec.node.updateWorldMatrix(true, false);
      const geo = rec.node.geometry.clone();
      geo.applyMatrix4(rec.node.matrixWorld);
      geo.computeBoundingBox();
      const c = geo.boundingBox!.getCenter(new THREE.Vector3());
      geo.translate(-c.x, -c.y, -c.z);
      const mat = (rec.node.userData.baseMat as THREE.Material ?? rec.node.material).clone();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = rec.en || rec.zh;
      const scene = new THREE.Scene();
      scene.add(mesh);
      const exporter = new GLTFExporter();
      exporter.parse(
        scene,
        (buf) => {
          const blob = new Blob([buf as ArrayBuffer], { type: 'model/gltf-binary' });
          const a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = `${rec.zh || rec.en}.glb`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 4000);
          geo.dispose();
          mat.dispose();
          resolve(a.download);
        },
        (err) => reject(err),
        { binary: true }
      );
    });
  }

  // ---------------------------------------------------------------- 参数变换

  private applyTransforms(): void {
    const p = ageAdjusted(this.current);
    const headF = ageFactors(this.current.age, this.current.sex).headF;
    const H = this.H0;
    const heightF = (p.height / 100) / H;
    const Hm = p.height / 100;
    const refW = 22 * Hm * Hm;
    const girth = clamp(Math.sqrt(p.weight / refW), 0.85, 1.22);
    const mF = 0.82 + 0.0056 * p.muscle;
    const fSh = p.shoulderWidth / 42;
    const fPel = p.pelvisWidth / 30;
    const fLeg = p.legLength;
    const fArm = p.armLength;

    // 内部为毫米空间：heightF 完成 mm→m，girth 仅作用于横向围度
    this.group.scale.set(girth * heightF, heightF, girth * heightF);

    const theta = this.armAngle;
    const pivotR = _v1.set(this.shoulderX, this.shoulderY, 0);
    const armDir = _v2.set(Math.sin(0.14), -Math.cos(0.14), 0).normalize();
    const qAlign = _q1.setFromUnitVectors(UP, armDir);

    for (const r of this.recs) {
      _m1.copy(r.base);

      // 肌肉体积：绕自身中心缩放
      if (r.kind === 'muscle' && Math.abs(mF - 1) > 1e-3) {
        _m2.makeTranslation(r.center.x, r.center.y, r.center.z);
        _m3.makeScale(mF, mF, mF);
        _m2.multiply(_m3);
        _m3.makeTranslation(-r.center.x, -r.center.y, -r.center.z);
        _m2.multiply(_m3);
        _m1.premultiply(_m2);
      }

      // v4.4 器官年龄萎缩：肝/肾体积系数开立方根 → 绕自身中心线性缩放
      if (r.kind === 'organ') {
        const ok = /liver|hepatic/i.test(r.en) ? 'liver' : /kidney|renal/i.test(r.en) ? 'kidney' : null;
        if (ok) {
          const s = Math.cbrt(organAgeVolume(this.current.age, ok));
          if (Math.abs(s - 1) > 1e-3) {
            _m2.makeTranslation(r.center.x, r.center.y, r.center.z);
            _m3.makeScale(s, s, s);
            _m2.multiply(_m3);
            _m3.makeTranslation(-r.center.x, -r.center.y, -r.center.z);
            _m2.multiply(_m3);
            _m1.premultiply(_m2);
          }
        }
      }

      // v4.6 心动周期：心室 EDV120→ESV50（SV70mL）容积比开立方根；心房踢另相位；绕心中心
      if (this.current.cardiacCycle && this.heartRecs.includes(r)) {
        const ph = (this.clock * this.current.heartRate / 60) % 1;
        const isA = /atrium$/.test(r.en);
        const vol = isA ? 1 - 0.18 * atrialPulse(ph) : 1 - (70 / 120) * ventPulse(ph);
        const s = Math.cbrt(vol);
        _m2.makeTranslation(this.heartC.x, this.heartC.y, this.heartC.z);
        _m3.makeScale(s, s, s);
        _m2.multiply(_m3);
        _m3.makeTranslation(-this.heartC.x, -this.heartC.y, -this.heartC.z);
        _m2.multiply(_m3);
        _m1.premultiply(_m2);
      }

      // v4.7 呼吸运动：肺容积 FRC2.4L→+TV0.5L 摆动，线性尺度约±3%；绕各侧肺中心
      if (this.current.breathing && r.kind === 'organ') {
        const side = this.lungSides.find((sd) => sd.recs.includes(r));
        if (side) {
          const ph = (this.clock * this.current.breathRate / 60) % 1;
          const V = 2.4 + 0.5 * (0.5 - 0.5 * Math.cos(2 * Math.PI * ph));
          const s = Math.cbrt(V / 2.65);
          _m2.makeTranslation(side.c.x, side.c.y, side.c.z);
          _m3.makeScale(s, s, s);
          _m2.multiply(_m3);
          _m3.makeTranslation(-side.c.x, -side.c.y, -side.c.z);
          _m2.multiply(_m3);
          _m1.premultiply(_m2);
        }
      }

      // v4.8 瓣膜开闭：房室瓣舒张期开/收缩期闭，半月瓣射血期开；闭=瓣叶向瓣轴收拢，开=外撤贴壁并变平
      if (this.current.valves) {
        const vg = this.valveGroups.find((g) => g.recs.includes(r));
        if (vg) {
          const ph = (this.clock * this.current.heartRate / 60) % 1;
          const gate = (a: number, b: number, c2: number, d: number) =>
            smooth01((ph - a) / (b - a)) * (1 - smooth01((ph - c2) / (d - c2)));
          const open = vg.av ? 1 - gate(0.03, 0.07, 0.38, 0.42) : gate(0.08, 0.12, 0.36, 0.4);
          const rad = r.center.clone().sub(vg.c);
          rad.addScaledVector(vg.axis, -rad.dot(vg.axis));
          rad.multiplyScalar(-0.55 + 1.0 * open);
          const s = 1 - 0.28 * open;
          _m2.makeTranslation(r.center.x + rad.x, r.center.y + rad.y, r.center.z + rad.z);
          _m3.makeScale(s, s, s);
          _m2.multiply(_m3);
          _m3.makeTranslation(-r.center.x, -r.center.y, -r.center.z);
          _m2.multiply(_m3);
          _m1.premultiply(_m2);
        }
      }

      // v4.8 胸廓/膈肌联动：肋笼+胸骨绕胸中心横径 +2.5%（胸骨另前移 4mm）；膈肌下降 17mm 并变平
      if (this.current.thorax && this.current.breathing) {
        const insp = 0.5 - 0.5 * Math.cos(2 * Math.PI * ((this.clock * this.current.breathRate / 60) % 1));
        if (this.thoraxRecs.includes(r)) {
          const s = 1 + 0.025 * insp;
          _m2.makeTranslation(this.thoraxC.x, this.thoraxC.y, this.thoraxC.z);
          _m3.makeScale(s, 1 + 0.008 * insp, s);
          _m2.multiply(_m3);
          _m3.makeTranslation(-this.thoraxC.x, -this.thoraxC.y, -this.thoraxC.z);
          _m2.multiply(_m3);
          _m1.premultiply(_m2);
          if (/sternum|manubrium|xiphoid/.test(r.en)) {
            _m2.makeTranslation(0, 0, 4 * insp);
            _m1.premultiply(_m2);
          }
        } else if (this.diaphragmRec === r) {
          const sy = 1 - 0.3 * insp;
          _m2.makeTranslation(r.center.x, r.center.y - 17 * insp, r.center.z);
          _m3.makeScale(1 + 0.06 * insp, sy, 1 + 0.06 * insp);
          _m2.multiply(_m3);
          _m3.makeTranslation(-r.center.x, -r.center.y, -r.center.z);
          _m2.multiply(_m3);
          _m1.premultiply(_m2);
        }
      }

      // v4.4 淋巴结节：示意夸张 ×2.2 绕自身中心（真实尺寸 7–27mm 全身不可读）；导出 GLB 不受影响
      if (r.kind === 'lymph' && this.current.lymphBoost) {
        const s = 2.2;
        _m2.makeTranslation(r.center.x, r.center.y, r.center.z);
        _m3.makeScale(s, s, s);
        _m2.multiply(_m3);
        _m3.makeTranslation(-r.center.x, -r.center.y, -r.center.z);
        _m2.multiply(_m3);
        _m1.premultiply(_m2);
      }

      // 肢体长度拉伸
      if (r.isLeg && Math.abs(fLeg - 1) > 1e-3) {
        _m2.makeTranslation(0, this.hipY, 0);
        _m3.makeScale(1, fLeg, 1);
        _m2.multiply(_m3);
        _m3.makeTranslation(0, -this.hipY, 0);
        _m2.multiply(_m3);
        _m1.premultiply(_m2);
      } else if (r.isArm && Math.abs(fArm - 1) > 1e-3) {
        const pv = r.side > 0 ? pivotR : _v2.set(-this.shoulderX, this.shoulderY, 0);
        _m2.makeTranslation(pv.x, pv.y, pv.z);
        _m3.makeRotationFromQuaternion(qAlign);
        _m2.multiply(_m3);
        _m3.makeScale(1, fArm, 1);
        _m2.multiply(_m3);
        _m3.makeRotationFromQuaternion(qAlign.clone().invert());
        _m2.multiply(_m3);
        _m3.makeTranslation(-pv.x, -pv.y, -pv.z);
        _m2.multiply(_m3);
        _m1.premultiply(_m2);
      }

      // 肩宽 / 骨盆宽（绕身体中线横向缩放）
      const c = r.center;
      if (!r.isLeg && c.y > this.chestY && Math.abs(fSh - 1) > 1e-3) {
        _m2.makeScale(fSh, 1, 1);
        _m1.premultiply(_m2);
      } else if (c.y < this.hipY + 0.06 * H && Math.abs(fPel - 1) > 1e-3) {
        _m2.makeScale(fPel, 1, 1);
        _m1.premultiply(_m2);
      }

      // 抬手：绕肩关节刚性旋转
      if (r.isArm && Math.abs(theta) > 1e-3) {
        const px = r.side * this.shoulderX;
        _m2.makeTranslation(px, this.shoulderY, 0);
        _m3.makeRotationZ(r.side * theta);
        _m2.multiply(_m3);
        _m3.makeTranslation(-px, -this.shoulderY, 0);
        _m2.multiply(_m3);
        _m1.premultiply(_m2);
      }

      // v4.3 头身比：儿童段头部区域绕颈 pivot 额外放大（颅骨/脑/面肌同步）
      if (Math.abs(headF - 1) > 1e-3 && c.y > this.shoulderY + 0.05 * H) {
        const py = this.shoulderY + 0.02 * H;
        _m2.makeTranslation(0, py, 0);
        _m3.makeScale(headF, headF, headF);
        _m2.multiply(_m3);
        _m3.makeTranslation(0, -py, 0);
        _m2.multiply(_m3);
        _m1.premultiply(_m2);
      }

      r.node.matrix.copy(_m1);
      r.node.matrixWorldNeedsUpdate = true;
    }
    // v4.4 骨密度示意：丢失比例 → 骨色向多孔灰黄偏移 + 粗糙度上升（非 DXA，仅示意）
    const boneLoss = Math.min(1, boneLossPct(this.current.age, this.current.sex) / 30);
    this.layers.skeleton.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const mat = m.material as THREE.MeshStandardMaterial;
      if (!mat.userData.boneBase) mat.userData.boneBase = mat.color.clone();
      mat.color.copy(mat.userData.boneBase as THREE.Color).lerp(BONE_POROUS, boneLoss);
      mat.roughness = 0.55 + 0.25 * boneLoss;
    });
    this.group.updateMatrixWorld(true);
  }

  // ---------------------------------------------------------------- 包络壳

  private setShell(name: string, layer: 'fat' | 'skin', geo: THREE.BufferGeometry, place: (m: THREE.Mesh) => void, mod?: THREE.Matrix4): void {
    let mesh = this.shellMeshes.get(name);
    if (!mesh) {
      mesh = new THREE.Mesh(geo, layer === 'fat' ? this.matFat : this.matSkin);
      mesh.renderOrder = layer === 'fat' ? 2 : 3;
      this.layers[layer].add(mesh);
      this.shellMeshes.set(name, mesh);
    } else {
      const old = mesh.geometry;
      this.shellGeos.delete(old);
      old.dispose();
      mesh.geometry = geo;
    }
    this.shellGeos.add(geo);
    place(mesh);
    if (mod) {
      mesh.updateMatrix();
      mesh.matrix.premultiply(mod);
      mesh.matrixAutoUpdate = false;
      mesh.matrixWorldNeedsUpdate = true;
    } else {
      mesh.matrixAutoUpdate = true;
    }
  }

  private removeShell(name: string): void {
    const mesh = this.shellMeshes.get(name);
    if (!mesh) return;
    mesh.parent?.remove(mesh);
    this.shellGeos.delete(mesh.geometry);
    mesh.geometry.dispose();
    this.shellMeshes.delete(name);
  }

  private rebuildShells(): void {
    const p = ageAdjusted(this.current);
    const H = this.H0;
    const fatKg = fatMassKg(p);
    const fatBase = clamp(Math.cbrt(fatKg / 11.5), 0.35, 2.1);
    const shares = fatShares(p);
    const abd = clamp((fatBase * shares.abdomen) / DEFAULT_SHARES.abdomen, 0, 2.4);
    const limb = clamp((fatBase * shares.limb) / DEFAULT_SHARES.limb, 0, 2.4);
    const bellyAmp = 0.022 * H * (0.3 + abd);
    const armAdd = 0.008 * H * limb;
    const legAdd = 0.01 * H * limb;
    const margin = 0.007 * H;

    // 包络壳跟随变形：与肌肉节点相同的刚性变换
    const theta = this.armAngle;
    const fTorso = Math.sqrt((p.shoulderWidth / 42) * (p.pelvisWidth / 30));
    const mTorso = new THREE.Matrix4().makeScale(fTorso, 1, 1);
    const mLeg = new THREE.Matrix4()
      .makeTranslation(0, this.hipY, 0)
      .multiply(new THREE.Matrix4().makeScale(1, p.legLength, 1))
      .multiply(new THREE.Matrix4().makeTranslation(0, -this.hipY, 0))
      .premultiply(new THREE.Matrix4().makeScale(p.pelvisWidth / 30, 1, 1));
    const armMod = (side: number): THREE.Matrix4 => {
      const px = side * this.shoulderX;
      const dir = new THREE.Vector3(side * Math.sin(0.14), -Math.cos(0.14), 0).normalize();
      const qa = new THREE.Quaternion().setFromUnitVectors(UP, dir);
      const stretch = new THREE.Matrix4().makeTranslation(px, this.shoulderY, 0);
      stretch.multiply(new THREE.Matrix4().makeRotationFromQuaternion(qa));
      stretch.multiply(new THREE.Matrix4().makeScale(1, p.armLength, 1));
      stretch.multiply(new THREE.Matrix4().makeRotationFromQuaternion(qa.clone().invert()));
      stretch.multiply(new THREE.Matrix4().makeTranslation(-px, -this.shoulderY, 0));
      const rot = new THREE.Matrix4().makeTranslation(px, this.shoulderY, 0);
      rot.multiply(new THREE.Matrix4().makeRotationZ(side * theta));
      rot.multiply(new THREE.Matrix4().makeTranslation(-px, -this.shoulderY, 0));
      return rot.multiply(stretch);
    };
    const mArmR = armMod(1);
    const mArmL = armMod(-1);

    // 躯干轮廓：按高度带测量真实肌肉宽度（含当前参数变形，保证壳始终包在肌肉外）
    const mF = 0.82 + 0.0056 * p.muscle;
    const fSh = p.shoulderWidth / 42;
    const fPel = p.pelvisWidth / 30;
    const torso = this.recs.filter((r) => !r.isArm && !r.isLeg && (r.kind === 'muscle' || r.kind === 'bone'));
    const band = (y: number): [number, number] => {
      let w = 0.05 * H;
      let d = 0.04 * H;
      const key = Math.round(y / 25);
      for (const r of torso) {
        if (!r.bands) continue;
        const bf = r.center.y > this.chestY ? fSh : r.center.y < this.hipY + 0.06 * H ? fPel : 1;
        for (let k = key - 1; k <= key + 1; k++) {
          const b = r.bands.get(k);
          if (!b) continue;
          w = Math.max(w, b[0] * bf * mF);
          d = Math.max(d, b[1] * mF);
        }
      }
      return [w * 1.015, d * 1.015];
    };
    const ys = [
      this.hipY - 0.04 * H, this.hipY + 0.02 * H,
      this.waistY - 0.06 * H, this.waistY, this.waistY + 0.06 * H,
      this.chestY - 0.05 * H, this.chestY,
      this.shoulderY - 0.02 * H, this.shoulderY + 0.05 * H,
    ];
    const widths = ys.map((y) => band(y));
    const ctrl: Array<[number, number]> = ys.map((y, i) => [y, widths[i][0]]);
    const depths: Array<[number, number]> = ys.map((y, i) => [y, widths[i][1]]);
    ctrl.push([this.shoulderY + 0.09 * H, 0.045 * H]);
    depths.push([this.shoulderY + 0.09 * H, 0.045 * H]);

    const fatCtrl = ctrl.map(([y, r], i) => [y, r * (i < ys.length ? 1.0 : 0.98)] as [number, number]);
    const fatDepths = depths.map(([y, d], i) => [y, d * (i < ys.length ? 1.0 : 0.98)] as [number, number]);
    this.setShell('torsoFat', 'fat', torsoGeo(fatCtrl, { y: this.waistY, amp: bellyAmp * 1.05, sigma: 0.14 * H }, fatDepths), (m) => {
      m.position.set(0, 0, 0);
      m.quaternion.identity();
      m.scale.set(1, 1, 1);
    });
    const skinCtrl = ctrl.map(([y, r]) => [y, r * 1.03 + margin] as [number, number]);
    const skinDepths = depths.map(([y, d]) => [y, d * 1.03 + margin] as [number, number]);
    this.setShell('torsoSkin', 'skin', torsoGeo(skinCtrl, { y: this.waistY, amp: bellyAmp * 1.15, sigma: 0.15 * H }, skinDepths), (m) => {
      m.position.set(0, 0, 0);
      m.quaternion.identity();
      m.scale.set(1, 1, 1);
    });

    // 女性形态修正：乳房 / 臀部脂肪壳（示意包络，随体脂参数缩放）
    if (p.sex === 'female') {
      const br = 0.038 * H * (0.55 + 0.45 * fatBase);
      const gr = 0.055 * H * (0.6 + 0.4 * limb);
      for (const s of [-1, 1]) {
        const tag = s > 0 ? 'R' : 'L';
        this.setShell(`breastFat${tag}`, 'fat', new THREE.SphereGeometry(1, 20, 14), (m) => {
          m.position.set(s * 0.062 * H, this.chestY - 0.05 * H, 0.085 * H);
          m.quaternion.identity();
          m.scale.set(br, br * 0.92, br * 0.8);
        }, mTorso);
        this.setShell(`breastSkin${tag}`, 'skin', new THREE.SphereGeometry(1, 20, 14), (m) => {
          m.position.set(s * 0.062 * H, this.chestY - 0.05 * H, 0.085 * H);
          m.quaternion.identity();
          m.scale.set(br * 1.06, br * 0.98, br * 0.86);
        }, mTorso);
        this.setShell(`gluteFat${tag}`, 'fat', new THREE.SphereGeometry(1, 20, 14), (m) => {
          m.position.set(s * 0.055 * H, this.hipY - 0.02 * H, -0.075 * H);
          m.quaternion.identity();
          m.scale.set(gr, gr * 0.95, gr * 0.8);
        }, mTorso);
      }
    } else {
      for (const tag of ['R', 'L']) {
        this.removeShell(`breastFat${tag}`);
        this.removeShell(`breastSkin${tag}`);
        this.removeShell(`gluteFat${tag}`);
      }
    }

    // 四肢包络管
    const limbTube = (name: string, a: THREE.Vector3, b: THREE.Vector3, nodes: NodeRec[], add: number, layer: 'fat' | 'skin', shift = 1, topCut = 0, mod?: THREE.Matrix4) => {
      const axis = _v1.subVectors(b, a);
      const len = axis.length();
      axis.normalize();
      let r0 = 0.02 * H;
      let r1 = 0.015 * H;
      for (const r of nodes) {
        if (topCut > 0 && r.center.y > topCut) continue;
        const t = _v2.subVectors(r.center, a).dot(axis) / len;
        const radial = _v2.subVectors(r.center, a).addScaledVector(axis, -t * len).length() + Math.max(r.half.x, r.half.z) * 0.5;
        if (t < 0.4) r0 = Math.max(r0, radial);
        if (t > 0.6) r1 = Math.max(r1, radial);
      }
      const geo = tubeGeo(len, (r0 + add) * 0.82, (r1 + add) * 0.82, 0.08, shift);
      this.setShell(name, layer, geo, (m) => {
        m.position.copy(a);
        m.quaternion.setFromUnitVectors(UP, axis);
        m.scale.set(1, 1, 1);
      }, mod);
    };

    const armNodes = this.recs.filter((r) => r.isArm && r.kind === 'muscle');
    const legNodes = this.recs.filter((r) => r.isLeg && r.kind === 'muscle');
    for (const s of [-1, 1]) {
      const tag = s > 0 ? 'R' : 'L';
      const sh = new THREE.Vector3(s * this.shoulderX, this.shoulderY, 0);
      const el = new THREE.Vector3(s * this.shoulderX * 0.98, this.elbowY, 0);
      const wr = new THREE.Vector3(s * this.shoulderX * 0.95, this.wristY, 0);
      const hip = new THREE.Vector3(s * this.shoulderX * 0.55, this.hipY, 0);
      const knee = new THREE.Vector3(s * this.shoulderX * 0.5, this.kneeY, 0);
      const ankle = new THREE.Vector3(s * this.shoulderX * 0.48, this.ankleY, 0);
      const sideArm = armNodes.filter((r) => r.side === s);
      const sideLeg = legNodes.filter((r) => r.side === s);
      const upper = sideArm.filter((r) => r.center.y > this.elbowY);
      const fore = sideArm.filter((r) => r.center.y <= this.elbowY);
      const thigh = sideLeg.filter((r) => r.center.y > this.kneeY);
      const calf = sideLeg.filter((r) => r.center.y <= this.kneeY);
      const mArm = s > 0 ? mArmR : mArmL;
      limbTube(`armFat${tag}`, sh, el, upper, armAdd, 'fat', 0.5, this.shoulderY - 0.07 * H, mArm);
      limbTube(`armSkin${tag}`, sh, el, upper, armAdd + margin, 'skin', 0.5, this.shoulderY - 0.07 * H, mArm);
      limbTube(`foreSkin${tag}`, el, wr, fore, armAdd * 0.5 + margin, 'skin', 0.5, 0, mArm);
      limbTube(`thighFat${tag}`, hip, knee, thigh, legAdd, 'fat', 0.45, this.hipY - 0.05 * H, mLeg);
      limbTube(`thighSkin${tag}`, hip, knee, thigh, legAdd + margin, 'skin', 0.45, this.hipY - 0.05 * H, mLeg);
      limbTube(`calfSkin${tag}`, knee, ankle, calf, legAdd * 0.4 + margin, 'skin', 0.35, 0, mLeg);
    }

    // 头部 / 手足皮肤（头壳随儿童头身比放大）
    const headF = ageFactors(this.current.age, this.current.sex).headF;
    const neckY = this.shoulderY + 0.02 * H;
    this.setShell('headSkin', 'skin', new THREE.SphereGeometry(1, 24, 16), (m) => {
      m.position.set(
        this.skullCenter.x * headF,
        neckY + (this.skullCenter.y - neckY) * headF,
        this.skullCenter.z * headF
      );
      m.quaternion.identity();
      m.scale.copy(this.skullHalf).multiplyScalar(1.08 * headF);
    });

    // 手臂标注跟随抬手
    for (const zh of ['三角肌', '肱二头肌长头']) {
      const s = this.labelSprites.get(zh);
      if (s && s.userData.rest) s.position.copy(s.userData.rest as THREE.Vector3).applyMatrix4(mArmR);
    }
  }
}
