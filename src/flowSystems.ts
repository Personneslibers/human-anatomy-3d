/**
 * flowSystems.ts —— v4.5 循环动态：血流方向粒子 + 淋巴回流示意路径。
 *
 * 血流粒子沿真实血管网格的中心线运动（bin 切片 + 截面聚类 + 图最长路径提取），
 * 方向按「动脉离心脏 / 静脉回心脏」判定；肺循环例外：肺动脉流静脉血（蓝粒子）、
 * 肺静脉流动脉血（红粒子）。粒子速度为真实平均流速的示意比例（OpenStax A&P 表 20.2：
 * 主动脉峰值 120 cm/s、平均 40 cm/s；毛细血管 0.4 mm/s；下腔静脉 8 cm/s）。
 *
 * 淋巴源模型（Z-Anatomy lymphatic GLB）只含淋巴结/淋巴器官、无导管网格，
 * 故回流路径为按文献走行合成的示意曲线（StatPearls NBK513227 / NBK557833）：
 * 乳糜池（L2）→ 胸导管跨 T5 向左 → 左静脉角；右淋巴导管 → 右静脉角；
 * 腰干/肠干/颈干/锁骨下干汇入相应导管。锚点取自真实血管网格中心，随参数变形同步。
 * 示意导管/粒子为 overlay 层（depthTest=false），不被骨骼遮挡，保证任意视角可读。
 *
 * 注意：本项目是示意模型，不是医学诊断模型；粒子速度/路径均为教学示意。
 */
import * as THREE from 'three';

export interface FlowRec {
  node: THREE.Mesh;
  center: THREE.Vector3;
  half: THREE.Vector3;
  kind: string;
  en: string;
}

/** 真实平均流速 mm/s（示意比例基准；主动脉另注峰值 1200） */
interface FlowSpec { wall: 'art' | 'ven'; oxy: 'art' | 'ven'; speed: number }
const FLOW_SPEC: Record<string, FlowSpec> = {
  Ascending_aorta: { wall: 'art', oxy: 'art', speed: 400 },
  Thoracic_aorta: { wall: 'art', oxy: 'art', speed: 300 },
  Abdominal_aorta: { wall: 'art', oxy: 'art', speed: 250 },
  Brachiocephalic_trunk: { wall: 'art', oxy: 'art', speed: 300 },
  Left_common_carotid_artery: { wall: 'art', oxy: 'art', speed: 150 },
  Right_common_carotid_artery: { wall: 'art', oxy: 'art', speed: 150 },
  Left_subclavian_artery: { wall: 'art', oxy: 'art', speed: 150 },
  Right_subclavian_artery: { wall: 'art', oxy: 'art', speed: 150 },
  Common_iliac_arteryl: { wall: 'art', oxy: 'art', speed: 150 },
  Common_iliac_arteryr: { wall: 'art', oxy: 'art', speed: 150 },
  External_iliac_arteryl: { wall: 'art', oxy: 'art', speed: 120 },
  External_iliac_arteryr: { wall: 'art', oxy: 'art', speed: 120 },
  Internal_carotid_arteryl: { wall: 'art', oxy: 'art', speed: 120 },
  Internal_carotid_arteryr: { wall: 'art', oxy: 'art', speed: 120 },
  External_carotid_arteryl: { wall: 'art', oxy: 'art', speed: 120 },
  External_carotid_arteryr: { wall: 'art', oxy: 'art', speed: 120 },
  Femoral_arteryl: { wall: 'art', oxy: 'art', speed: 100 },
  Femoral_arteryr: { wall: 'art', oxy: 'art', speed: 100 },
  Pulmonary_trunk: { wall: 'art', oxy: 'ven', speed: 250 },
  Left_pulmonary_artery: { wall: 'art', oxy: 'ven', speed: 200 },
  Right_pulmonary_artery: { wall: 'art', oxy: 'ven', speed: 200 },
  Left_superior_pulmonary_vein: { wall: 'ven', oxy: 'art', speed: 200 },
  Left_inferior_pulmonary_vein: { wall: 'ven', oxy: 'art', speed: 200 },
  Right_superior_pulmonary_vein: { wall: 'ven', oxy: 'art', speed: 200 },
  Right_inferior_pulmonary_vein: { wall: 'ven', oxy: 'art', speed: 200 },
  Superior_vena_cava: { wall: 'ven', oxy: 'ven', speed: 150 },
  Inferior_vena_cava_thoracic_part: { wall: 'ven', oxy: 'ven', speed: 100 },
  Inferior_vena_cava_abdominal_part: { wall: 'ven', oxy: 'ven', speed: 80 },
  Left_subclavian_vein: { wall: 'ven', oxy: 'ven', speed: 100 },
  Right_subclavian_vein: { wall: 'ven', oxy: 'ven', speed: 100 },
  Internal_jugular_veinl: { wall: 'ven', oxy: 'ven', speed: 80 },
  Internal_jugular_veinr: { wall: 'ven', oxy: 'ven', speed: 80 },
  External_jugular_veinl: { wall: 'ven', oxy: 'ven', speed: 60 },
  External_jugular_veinr: { wall: 'ven', oxy: 'ven', speed: 60 },
  Common_iliac_veinl: { wall: 'ven', oxy: 'ven', speed: 80 },
  Common_iliac_veinr: { wall: 'ven', oxy: 'ven', speed: 80 },
  External_iliac_veinl: { wall: 'ven', oxy: 'ven', speed: 70 },
  External_iliac_veinr: { wall: 'ven', oxy: 'ven', speed: 70 },
  Femoral_veinl: { wall: 'ven', oxy: 'ven', speed: 60 },
  Femoral_veinr: { wall: 'ven', oxy: 'ven', speed: 60 },
};

const OXY_COLOR = { art: new THREE.Color(0xff5040), ven: new THREE.Color(0x4090ff) };
const LYMPH_COLOR = new THREE.Color(0x8ff0b0);

interface BloodPath {
  rec: FlowRec;
  pts: THREE.Vector3[];
  cum: number[];
  total: number;
  speed: number;
  radius: number;
  start: number;
  count: number;
  offset: number;
}
interface LymphPath {
  pts: THREE.Vector3[];
  cum: number[];
  total: number;
  start: number;
  count: number;
  offset: number;
}

function meanOf(vs: THREE.Vector3[]): THREE.Vector3 {
  const m = new THREE.Vector3();
  for (const v of vs) m.add(v);
  return m.multiplyScalar(1 / Math.max(1, vs.length));
}

/**
 * 管状网格中心线：主轴 bin 切片 → 截面网格聚类（分离并行管腔，如主动脉弓升/降段）
 * → 相邻 bin 簇连边 → 自起点 DFS 最长简单路径 → Catmull-Rom 平滑。
 */
function centerline(geo: THREE.BufferGeometry, heart: THREE.Vector3, fromHeart: boolean): { pts: THREE.Vector3[]; radius: number } | null {
  const pa = geo.attributes.position as THREE.BufferAttribute;
  if (!pa || pa.count < 24) return null;
  const stride = Math.max(1, Math.floor(pa.count / 3500));
  const P: THREE.Vector3[] = [];
  for (let i = 0; i < pa.count; i += stride) P.push(new THREE.Vector3().fromBufferAttribute(pa, i));
  const cen = meanOf(P);
  // 协方差主轴（幂迭代）
  let cxx = 0, cyy = 0, czz = 0, cxy = 0, cxz = 0, cyz = 0;
  for (const p of P) {
    const x = p.x - cen.x, y = p.y - cen.y, z = p.z - cen.z;
    cxx += x * x; cyy += y * y; czz += z * z; cxy += x * y; cxz += x * z; cyz += y * z;
  }
  let ax = 0, ay = 1, az = 0;
  for (let it = 0; it < 40; it++) {
    const nx = cxx * ax + cxy * ay + cxz * az;
    const ny = cxy * ax + cyy * ay + cyz * az;
    const nz = cxz * ax + cyz * ay + czz * az;
    const l = Math.hypot(nx, ny, nz) || 1;
    ax = nx / l; ay = ny / l; az = nz / l;
  }
  const axis = new THREE.Vector3(ax, ay, az);
  const e2 = new THREE.Vector3(0, 1, 0).cross(axis);
  if (e2.lengthSq() < 1e-6) e2.set(1, 0, 0).cross(axis);
  e2.normalize();
  const e3 = new THREE.Vector3().crossVectors(axis, e2).normalize();
  const rel = P.map((p) => p.clone().sub(cen));
  const ts = rel.map((p) => p.dot(axis));
  const tmin = Math.min(...ts), tmax = Math.max(...ts);
  const len = tmax - tmin;
  if (len < 12) return null;
  const N = Math.max(6, Math.min(44, Math.round(len / 16)));
  const bins: Array<Array<{ p: THREE.Vector3; u: number; v: number }>> = Array.from({ length: N }, () => []);
  rel.forEach((p, i) => {
    const b = Math.min(N - 1, Math.floor(((ts[i] - tmin) / len) * N));
    bins[b].push({ p: P[i], u: p.dot(e2), v: p.dot(e3) });
  });
  // 管半径估计：各 bin 截面平均离心距的中位数
  const rs: number[] = [];
  for (const bin of bins) {
    if (bin.length < 4) continue;
    const mu = bin.reduce((s, q) => s + q.u, 0) / bin.length;
    const mv = bin.reduce((s, q) => s + q.v, 0) / bin.length;
    rs.push(bin.reduce((s, q) => s + Math.hypot(q.u - mu, q.v - mv), 0) / bin.length);
  }
  rs.sort((a, b) => a - b);
  const radius = rs.length ? Math.max(2, rs[Math.floor(rs.length / 2)]) : 6;
  const cell = Math.max(3, radius * 1.15);
  interface CNode { c: THREE.Vector3; r: number; bin: number; adj: number[] }
  const nodes: CNode[] = [];
  const binNodes: number[][] = [];
  for (let b = 0; b < N; b++) {
    const bin = bins[b];
    binNodes.push([]);
    if (bin.length < 3) continue;
    // 截面网格 flood-fill 聚类
    const grid = new Map<string, number[]>();
    bin.forEach((q, i) => {
      const k = `${Math.floor(q.u / cell)},${Math.floor(q.v / cell)}`;
      const arr = grid.get(k);
      if (arr) arr.push(i); else grid.set(k, [i]);
    });
    const seen = new Set<string>();
    for (const key of grid.keys()) {
      if (seen.has(key)) continue;
      const stack = [key];
      const members: number[] = [];
      seen.add(key);
      while (stack.length) {
        const k = stack.pop()!;
        members.push(...(grid.get(k) ?? []));
        const [ku, kv] = k.split(',').map(Number);
        for (let du = -1; du <= 1; du++) for (let dv = -1; dv <= 1; dv++) {
          const nk = `${ku + du},${kv + dv}`;
          if (grid.has(nk) && !seen.has(nk)) { seen.add(nk); stack.push(nk); }
        }
      }
      if (members.length < 3) continue;
      const pts = members.map((i) => bin[i].p);
      const c = meanOf(pts);
      const r = pts.reduce((s, p) => s + p.distanceTo(c), 0) / pts.length;
      binNodes[b].push(nodes.length);
      nodes.push({ c, r, bin: b, adj: [] });
    }
  }
  for (let b = 0; b < N - 1; b++) {
    for (const ia of binNodes[b]) for (const ib of binNodes[b + 1]) {
      const a = nodes[ia], bb = nodes[ib];
      if (a.c.distanceTo(bb.c) < Math.max(3.2 * radius, 2.2 * (a.r + bb.r))) {
        a.adj.push(ib); bb.adj.push(ia);
      }
    }
  }
  const first = binNodes.find((x) => x.length > 0);
  const last = [...binNodes].reverse().find((x) => x.length > 0);
  if (!first || !last) return null;
  const ends = [...first, ...last];
  let start = ends[0];
  let bestD = fromHeart ? Infinity : -Infinity;
  for (const e of ends) {
    const d = nodes[e].c.distanceTo(heart);
    if (fromHeart ? d < bestD : d > bestD) { bestD = d; start = e; }
  }
  // DFS 最长简单路径（图近似链状，设扩展上限防爆）
  let best: number[] = [start];
  let bestLen = 0;
  let budget = 20000;
  const visited = new Set<number>([start]);
  const path: number[] = [start];
  const dfs = (u: number, acc: number): void => {
    if (budget-- <= 0) return;
    if (acc > bestLen) { bestLen = acc; best = [...path]; }
    for (const v of nodes[u].adj) {
      if (visited.has(v)) continue;
      visited.add(v); path.push(v);
      dfs(v, acc + nodes[u].c.distanceTo(nodes[v].c));
      path.pop(); visited.delete(v);
    }
  };
  dfs(start, 0);
  if (best.length < 3) return null;
  const raw = best.map((i) => nodes[i].c);
  const curve = new THREE.CatmullRomCurve3(raw, false, 'catmullrom', 0.5);
  return { pts: curve.getSpacedPoints(48), radius };
}

function cumOf(pts: THREE.Vector3[]): { cum: number[]; total: number } {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + pts[i].distanceTo(pts[i - 1]));
  return { cum, total: cum[cum.length - 1] };
}

function sample(path: { pts: THREE.Vector3[]; cum: number[] }, s: number, out: THREE.Vector3): void {
  const { pts, cum } = path;
  let lo = 0, hi = cum.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] <= s) lo = mid; else hi = mid;
  }
  const t = (s - cum[lo]) / Math.max(1e-6, cum[hi] - cum[lo]);
  out.copy(pts[lo]).lerp(pts[hi], Math.min(1, Math.max(0, t)));
}

export class FlowOverlay {
  readonly overlay = new THREE.Group();
  private blood: BloodPath[] = [];
  private lymph: LymphPath[] = [];
  private bloodMesh: THREE.InstancedMesh;
  private lymphMesh: THREE.InstancedMesh;
  private lymphTubes = new THREE.Group();
  private anchor: FlowRec | null = null;
  private wallMats: Array<{ mat: THREE.MeshPhysicalMaterial; base: { transparent: boolean; opacity: number; depthWrite: boolean } }> = [];
  private _m = new THREE.Matrix4();
  private _p = new THREE.Vector3();
  private _q = new THREE.Quaternion();
  private _s = new THREE.Vector3();

  constructor(recs: FlowRec[]) {
    this.overlay.name = 'flowOverlay';
    this.overlay.renderOrder = 6;
    const byName = new Map(recs.map((r) => [r.node.name, r]));
    const heartRec = byName.get('Pulmonary_trunk');
    const heart = heartRec ? heartRec.center.clone() : new THREE.Vector3(0, 1250, 0);
    // ---- 血流中心线 ----
    for (const [name, spec] of Object.entries(FLOW_SPEC)) {
      const rec = byName.get(name);
      if (!rec) continue;
      const cl = centerline(rec.node.geometry, heart, spec.wall === 'art');
      if (!cl) continue;
      const { cum, total } = cumOf(cl.pts);
      if (total < 20) continue;
      const count = Math.max(3, Math.min(22, Math.round(total / 26)));
      this.blood.push({
        rec, pts: cl.pts, cum, total,
        speed: spec.speed, radius: Math.max(2.2, Math.min(7, cl.radius * 0.5)),
        start: 0, count, offset: Math.random() * total,
      });
      // 血管壁材质独立克隆（基准对比模型共享原材质，避免半透明写回）
      const src = rec.node.material as THREE.MeshPhysicalMaterial;
      const own = src.clone();
      rec.node.material = own;
      this.wallMats.push({ mat: own, base: { transparent: src.transparent, opacity: src.opacity, depthWrite: src.depthWrite } });
      void spec;
    }
    let bi = 0;
    for (const p of this.blood) { p.start = bi; bi += p.count; }
    const bloodGeo = new THREE.SphereGeometry(1, 6, 5);
    const bloodMat = new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, opacity: 0.95, depthWrite: false });
    this.bloodMesh = new THREE.InstancedMesh(bloodGeo, bloodMat, Math.max(1, bi));
    this.bloodMesh.frustumCulled = false;
    this.bloodMesh.renderOrder = 7;
    const col = new THREE.Color();
    bi = 0;
    for (const p of this.blood) {
      const spec = FLOW_SPEC[p.rec.node.name];
      col.copy(OXY_COLOR[spec.oxy]);
      for (let i = 0; i < p.count; i++) this.bloodMesh.setColorAt(bi++, col);
    }
    if (this.bloodMesh.instanceColor) this.bloodMesh.instanceColor.needsUpdate = true;
    this.bloodMesh.visible = false;
    this.overlay.add(this.bloodMesh);
    // ---- 淋巴回流示意路径（锚点取自真实血管网格） ----
    const L = (byName.get('Left_subclavian_vein')?.center.x ?? 1) >= 0 ? 1 : -1;
    const va = (side: 'l' | 'r'): THREE.Vector3 | null => {
      const sv = byName.get(side === 'l' ? 'Left_subclavian_vein' : 'Right_subclavian_vein');
      const jv = byName.get(side === 'l' ? 'Internal_jugular_veinl' : 'Internal_jugular_veinr');
      if (!sv || !jv) return null;
      return new THREE.Vector3(
        (sv.center.x + jv.center.x) / 2,
        (sv.center.y + (jv.center.y - jv.half.y)) / 2,
        (sv.center.z + jv.center.z) / 2
      );
    };
    const vaL = va('l'), vaR = va('r');
    const aa = byName.get('Abdominal_aorta'), ta = byName.get('Thoracic_aorta'), pt = byName.get('Pulmonary_trunk');
    const eivL = byName.get('External_iliac_veinl'), eivR = byName.get('External_iliac_veinr');
    const jvL = byName.get('Internal_jugular_veinl'), jvR = byName.get('Internal_jugular_veinr');
    const svL = byName.get('Left_subclavian_vein'), svR = byName.get('Right_subclavian_vein');
    const paths: THREE.Vector3[][] = [];
    if (aa && ta && pt && vaL) {
      const cist = new THREE.Vector3(aa.center.x - L * 18, aa.center.y - 0.2 * aa.half.y, aa.center.z + 6);
      const t12 = new THREE.Vector3(aa.center.x - L * 10, aa.center.y + aa.half.y, aa.center.z - 18);
      const t5 = new THREE.Vector3(L * 8, pt.center.y + 10, ta.center.z - 20);
      const supra = new THREE.Vector3(L * 22, vaL.y + 35, vaL.z - 12);
      paths.push([cist, t12, t5, supra, vaL]); // 胸导管
      if (eivL) paths.push([new THREE.Vector3(eivL.center.x + L * 10, eivL.center.y - 70, eivL.center.z), cist]); // 左腰干
      if (eivR) paths.push([new THREE.Vector3(eivR.center.x - L * 10, eivR.center.y - 70, eivR.center.z), cist]); // 右腰干
      paths.push([new THREE.Vector3(aa.center.x + L * 5, aa.center.y - 20, aa.center.z + 45), cist]); // 肠干
      this.anchor = ta;
      void cist;
    }
    if (vaR) paths.push([new THREE.Vector3(vaR.x + L * 6, vaR.y + 28, vaR.z - 8), vaR]); // 右淋巴导管
    if (jvL && vaL) paths.push([new THREE.Vector3(jvL.center.x, jvL.center.y + 20, jvL.center.z), vaL]); // 左颈干
    if (jvR && vaR) paths.push([new THREE.Vector3(jvR.center.x, jvR.center.y + 20, jvR.center.z), vaR]); // 右颈干
    if (svL && vaL) paths.push([new THREE.Vector3(svL.center.x + L * 55, svL.center.y - 65, svL.center.z + 10), vaL]); // 左锁骨下干
    if (svR && vaR) paths.push([new THREE.Vector3(svR.center.x - L * 55, svR.center.y - 65, svR.center.z + 10), vaR]); // 右锁骨下干
    let li = 0;
    for (const raw of paths) {
      if (raw.length < 2) continue;
      const pts = new THREE.CatmullRomCurve3(raw, false, 'catmullrom', 0.5).getSpacedPoints(32);
      const { cum, total } = cumOf(pts);
      const count = Math.max(3, Math.min(14, Math.round(total / 30)));
      this.lymph.push({ pts, cum, total, start: li, count, offset: Math.random() * total });
      li += count;
      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, 4.0, 6, false),
        new THREE.MeshBasicMaterial({ color: 0x69c08a, transparent: true, opacity: 0.5, depthWrite: false, depthTest: false, toneMapped: false })
      );
      tube.matrixAutoUpdate = false;
      tube.renderOrder = 6;
      this.lymphTubes.add(tube);
    }
    this.lymphMesh = new THREE.InstancedMesh(bloodGeo, new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, opacity: 0.95, depthWrite: false, depthTest: false }), Math.max(1, li));
    this.lymphMesh.frustumCulled = false;
    this.lymphMesh.renderOrder = 7;
    for (let i = 0; i < li; i++) this.lymphMesh.setColorAt(i, LYMPH_COLOR);
    if (this.lymphMesh.instanceColor) this.lymphMesh.instanceColor.needsUpdate = true;
    this.lymphMesh.visible = false;
    this.lymphTubes.visible = false;
    this.overlay.add(this.lymphMesh);
    this.overlay.add(this.lymphTubes);
  }

  /** 血流开启时血管壁半透明，粒子在管腔内可读；关闭恢复原不透明 */
  setBloodWalls(on: boolean): void {
    for (const w of this.wallMats) {
      w.mat.transparent = on ? true : w.base.transparent;
      w.mat.opacity = on ? 0.34 : w.base.opacity;
      w.mat.depthWrite = on ? false : w.base.depthWrite;
      w.mat.needsUpdate = true;
    }
  }

  update(dt: number, speedMul: number, bloodOn: boolean, lymphOn: boolean, artPulse = 0): void {
    this.bloodMesh.visible = bloodOn;
    this.lymphMesh.visible = lymphOn;
    this.lymphTubes.visible = lymphOn;
    if (bloodOn) {
      for (const p of this.blood) {
        // v4.6：动脉流速随收缩期脉冲（峰值×1.9 示意阻尼）；静脉匀速
        const spec = FLOW_SPEC[p.rec.node.name];
        const pulseF = spec.wall === 'art' ? 1 + 0.9 * artPulse : 1;
        p.offset = (p.offset + p.speed * 0.45 * speedMul * pulseF * dt) % p.total;
        for (let i = 0; i < p.count; i++) {
          const s = (p.offset + (i * p.total) / p.count) % p.total;
          sample(p, s, this._p);
          this._s.setScalar(p.radius);
          this._m.compose(this._p, this._q, this._s);
          this._m.premultiply(p.rec.node.matrix);
          this.bloodMesh.setMatrixAt(p.start + i, this._m);
        }
      }
      this.bloodMesh.instanceMatrix.needsUpdate = true;
    }
    if (lymphOn && this.anchor) {
      for (const p of this.lymph) {
        p.offset = (p.offset + 14 * speedMul * dt) % p.total;
        for (let i = 0; i < p.count; i++) {
          const s = (p.offset + (i * p.total) / p.count) % p.total;
          sample(p, s, this._p);
          this._s.setScalar(3.4);
          this._m.compose(this._p, this._q, this._s);
          this._m.premultiply(this.anchor.node.matrix);
          this.lymphMesh.setMatrixAt(p.start + i, this._m);
        }
      }
      this.lymphMesh.instanceMatrix.needsUpdate = true;
      for (const tube of this.lymphTubes.children) tube.matrix.copy(this.anchor.node.matrix);
    }
  }

  get bloodPathCount(): number { return this.blood.length; }
  get lymphPathCount(): number { return this.lymph.length; }

  dispose(): void {
    this.bloodMesh.geometry.dispose();
    (this.bloodMesh.material as THREE.Material).dispose();
    this.lymphMesh.geometry.dispose();
    (this.lymphMesh.material as THREE.Material).dispose();
    for (const t of this.lymphTubes.children) {
      const m = t as THREE.Mesh;
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    for (const w of this.wallMats) w.mat.dispose();
  }
}
