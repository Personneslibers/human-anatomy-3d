/**
 * measure.ts —— v6.0 测量工具：两点距离（mm）/ 三点角度（°）。
 * 世界坐标米制 → 毫米读数；标记/连线/标签均 depthTest=false 保证可见。
 * 示意级工具：读数基于当前参数化网格表面拾取点，非临床测量。
 */
import * as THREE from 'three';

export type MeasureMode = 'off' | 'distance' | 'angle';

function labelSprite(text: string): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = 'rgba(10,16,28,0.82)';
  ctx.beginPath();
  ctx.roundRect(4, 4, 248, 88, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(53,208,255,0.9)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#7ee7ff';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 50);
  const tex = new THREE.CanvasTexture(c);
  const mat = new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(0.16, 0.06, 1);
  sp.renderOrder = 999;
  return sp;
}

export class MeasureManager {
  mode: MeasureMode = 'off';
  private pts: THREE.Vector3[] = [];
  private objs: THREE.Object3D[] = [];

  constructor(private scene: THREE.Scene) {}

  setMode(m: MeasureMode): void {
    this.mode = m;
    this.clear();
  }

  clear(): void {
    this.pts = [];
    for (const o of this.objs) {
      this.scene.remove(o);
      const any = o as THREE.Mesh;
      any.geometry?.dispose?.();
      const m = any.material as THREE.Material & { map?: THREE.Texture };
      m?.map?.dispose?.();
      m?.dispose?.();
    }
    this.objs = [];
  }

  get objectCount(): number {
    return this.objs.length;
  }

  private marker(p: THREE.Vector3): void {
    const sp = new THREE.Mesh(
      new THREE.SphereGeometry(0.006, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0x35d0ff, depthTest: false })
    );
    sp.position.copy(p);
    sp.renderOrder = 998;
    this.scene.add(sp);
    this.objs.push(sp);
  }

  private line(a: THREE.Vector3, b: THREE.Vector3): void {
    const g = new THREE.BufferGeometry().setFromPoints([a, b]);
    const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0x35d0ff, depthTest: false }));
    l.renderOrder = 997;
    this.scene.add(l);
    this.objs.push(l);
  }

  private label(at: THREE.Vector3, text: string): void {
    const sp = labelSprite(text);
    sp.position.copy(at).add(new THREE.Vector3(0, 0.035, 0));
    this.scene.add(sp);
    this.objs.push(sp);
  }

  /** 返回解释行；未凑齐点数时返回进度提示 */
  addPoint(p: THREE.Vector3): string {
    const need = this.mode === 'distance' ? 2 : 3;
    this.pts.push(p.clone());
    this.marker(p);
    if (this.pts.length === 2 && this.mode === 'angle') this.line(this.pts[0], this.pts[1]);
    if (this.pts.length < need) {
      return `测量点 ${this.pts.length}/${need} 已放置（${this.mode === 'distance' ? '两点距离' : '三点角度，第二点为顶点'}），继续点击模型。`;
    }
    let out: string;
    if (this.mode === 'distance') {
      const [a, b] = this.pts;
      const mm = a.distanceTo(b) * 1000;
      this.line(a, b);
      this.label(a.clone().add(b).multiplyScalar(0.5), `${mm.toFixed(1)} mm`);
      out = `两点距离 ${mm.toFixed(1)} mm（表面拾取点直线距离，示意级）。`;
    } else {
      const [a, v, c] = this.pts;
      this.line(v, c);
      const va = a.clone().sub(v).normalize();
      const vc = c.clone().sub(v).normalize();
      const deg = (Math.acos(THREE.MathUtils.clamp(va.dot(vc), -1, 1)) * 180) / Math.PI;
      this.label(v, `${deg.toFixed(1)}°`);
      out = `三点夹角 ${deg.toFixed(1)}°（顶点为第二点，示意级）。`;
    }
    this.pts = [];
    return out;
  }

  dispose(): void {
    this.clear();
  }
}
