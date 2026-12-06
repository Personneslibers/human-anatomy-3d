/**
 * scene.ts —— 3D 场景：渲染器、相机、灯光、地面网格、OrbitControls、视角飞行。
 * v2：影棚级 IBL 环境光（RoomEnvironment，无外部资源）+ ACES 色调映射 + 渐变背景。
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { SSAOPass } from 'three/examples/jsm/postprocessing/SSAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

interface FlyTarget {
  azimuth: number;
  polar: number;
  radius: number;
  target?: THREE.Vector3;
}

function clampLen(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

export type BgPreset = 'studio' | 'dark' | 'paper';

export const BG_LABELS: Record<BgPreset, string> = {
  studio: '影棚灰',
  dark: '深空黑',
  paper: '纸白',
};

interface BgSpec {
  center: string;
  mid: string;
  edge: string;
  fog: number;
  shadow: number;
  gridOpacity: number;
}

/**
 * v4.2 影棚化背景（参考同类产品的真实界面）：
 * - studio：Sketchfab 默认影棚——径向渐变（中心亮、四周暗）+ 柔和接触阴影，无硬地面；
 * - dark：Complete Anatomy 深色模式——近黑微渐变；
 * - paper：Complete Anatomy 浅色模式——纸白微渐变，导出 / 分享友好。
 */
const BG_SPECS: Record<BgPreset, BgSpec> = {
  studio: { center: '#9aa0a8', mid: '#6a7078', edge: '#2b2e33', fog: 0x2b2e33, shadow: 0.35, gridOpacity: 0.28 },
  dark: { center: '#262a31', mid: '#171a1f', edge: '#0b0d10', fog: 0x0b0d10, shadow: 0.5, gridOpacity: 0.35 },
  paper: { center: '#f7f7f5', mid: '#ececea', edge: '#d6d6d2', fog: 0xd6d6d2, shadow: 0.25, gridOpacity: 0.4 },
};

function makeBackgroundTexture(preset: BgPreset): THREE.CanvasTexture {
  const spec = BG_SPECS[preset];
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(256, 236, 30, 256, 256, 430);
  grad.addColorStop(0, spec.center);
  grad.addColorStop(0.55, spec.mid);
  grad.addColorStop(1, spec.edge);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class SceneManager {
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  readonly controls: OrbitControls;

  private flyTarget: FlyTarget | null = null;
  private spherical = new THREE.Spherical();
  private offset = new THREE.Vector3();
  private container: HTMLElement;
  private onResize = () => this.resize();
  private composer!: EffectComposer;
  private ssaoPass!: SSAOPass;
  // SSAO 在软件渲染（SwiftShader 等）下深度通道有条带伪影，默认关闭、GUI 可开
  private ssaoOn = false;

  constructor(container: HTMLElement) {
    this.container = container;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      preserveDrawingBuffer: true, // 截图导出需要
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    // v5.0：允许材质级 clippingPlanes（剖切平面）
    this.renderer.localClippingEnabled = true;
    container.appendChild(this.renderer.domElement);

    this.scene.background = makeBackgroundTexture('studio');
    this.scene.fog = new THREE.Fog(BG_SPECS.studio.fog, 9, 20);

    // 影棚 IBL：让肌肉 / 骨骼材质有真实的环境反射
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(45, 1, 0.05, 60);
    this.camera.position.set(2.1, 1.7, 3.2);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(0, 0.95, 0);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 0.12;
    this.controls.maxDistance = 30;
    this.controls.zoomSpeed = 1.1;
    this.controls.maxPolarAngle = Math.PI * 0.55;
    this.controls.addEventListener('start', () => {
      this.flyTarget = null;
    });

    this.buildLights();
    this.buildGround();
    this.buildPost();

    window.addEventListener('resize', this.onResize);
    this.resize();
  }

  get canvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  /** v4.9：软件渲染（SwiftShader/llvmpipe 等）识别——SSAO 自适应默认开关用 */
  get isSoftwareRenderer(): boolean {
    const gl = this.renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const rn = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    return /swiftshader|software|llvmpipe|basic render/i.test(rn);
  }

  private buildLights(): void {
    const hemi = new THREE.HemisphereLight(0xbfd4ff, 0x30281e, 0.45);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff2e0, 1.5);
    key.position.set(3, 6, 4);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -3;
    key.shadow.camera.right = 3;
    key.shadow.camera.top = 4;
    key.shadow.camera.bottom = -1;
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 15;
    key.shadow.bias = -0.0005;
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0x88aaff, 0.7);
    rim.position.set(-4, 3, -3);
    this.scene.add(rim);

    // v4.3 顶光软阴影：与主光阴影叠加出居中的柔和接触阴影（影棚落地感）
    const top = new THREE.DirectionalLight(0xffffff, 0.35);
    top.position.set(0.5, 8, 0.5);
    top.castShadow = true;
    top.shadow.mapSize.set(1024, 1024);
    top.shadow.camera.left = -2;
    top.shadow.camera.right = 2;
    top.shadow.camera.top = 2;
    top.shadow.camera.bottom = -2;
    top.shadow.camera.near = 1;
    top.shadow.camera.far = 15;
    top.shadow.bias = -0.0005;
    this.scene.add(top);
  }

  private groundShadow!: THREE.Mesh;
  private grid!: THREE.GridHelper;

  private buildGround(): void {
    // 只接收阴影的"隐形地面"：去掉硬地面圆盘与地平线，主体像站在无限影棚里
    this.groundShadow = new THREE.Mesh(
      new THREE.CircleGeometry(6, 64),
      new THREE.ShadowMaterial({ opacity: BG_SPECS.studio.shadow })
    );
    this.groundShadow.rotation.x = -Math.PI / 2;
    this.groundShadow.receiveShadow = true;
    this.scene.add(this.groundShadow);

    // 网格改为可选项：影棚式默认隐藏，GUI「地面网格」可开
    this.grid = new THREE.GridHelper(10, 40, 0x7d838b, 0x7d838b);
    const gm = this.grid.material as THREE.Material;
    gm.transparent = true;
    gm.opacity = BG_SPECS.studio.gridOpacity;
    this.grid.position.y = 0.002;
    this.grid.visible = false;
    this.scene.add(this.grid);
  }

  /** 切换影棚背景预设（v4.2） */
  setBgPreset(preset: BgPreset): void {
    const spec = BG_SPECS[preset];
    const old = this.scene.background as THREE.Texture | null;
    this.scene.background = makeBackgroundTexture(preset);
    old?.dispose();
    (this.scene.fog as THREE.Fog).color.setHex(spec.fog);
    (this.groundShadow.material as THREE.ShadowMaterial).opacity = spec.shadow;
    (this.grid.material as THREE.Material).opacity = spec.gridOpacity;
  }

  setGridVisible(visible: boolean): void {
    this.grid.visible = visible;
  }

  /** v4.3 后处理：SSAO 环境光遮蔽（肌肉缝隙/器官接触处的接触阴影），可开关 */
  private buildPost(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.ssaoPass = new SSAOPass(this.scene, this.camera, w, h);
    this.ssaoPass.kernelRadius = 0.05;
    this.ssaoPass.minDistance = 0.002;
    this.ssaoPass.maxDistance = 0.08;
    this.composer.addPass(this.ssaoPass);
    this.composer.addPass(new OutputPass());
  }

  setSsao(on: boolean): void {
    this.ssaoOn = on;
  }

  flyTo(view: 'front' | 'side'): void {
    this.offset.copy(this.camera.position).sub(this.controls.target);
    this.spherical.setFromVector3(this.offset);
    this.flyTarget = {
      azimuth: view === 'side' ? Math.PI / 2 : 0.55,
      polar: 1.32,
      radius: Math.max(this.spherical.radius, 3.2),
    };
  }

  /** 滚轮之外的显式缩放（GUI 按钮 / 触控不便时） */
  zoomBy(factor: number): void {
    this.flyTarget = null;
    this.offset.copy(this.camera.position).sub(this.controls.target);
    const len = clampLen(this.offset.length() * factor, this.controls.minDistance, this.controls.maxDistance);
    this.camera.position.copy(this.controls.target).add(this.offset.normalize().multiplyScalar(len));
  }

  /** 聚焦到某个世界包围盒（单结构隔离 / 双击聚焦） */
  flyToBox(box: THREE.Box3): void {
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const radius = clampLen(Math.max(size.x, size.y, size.z) * 2.4, 0.3, 10);
    this.offset.copy(this.camera.position).sub(this.controls.target);
    this.spherical.setFromVector3(this.offset);
    this.flyTarget = {
      azimuth: this.spherical.theta,
      polar: this.spherical.phi,
      radius,
      target: center,
    };
  }

  resetView(): void {
    this.flyTarget = { azimuth: 0.55, polar: 1.32, radius: 3.9, target: new THREE.Vector3(0, 0.95, 0) };
  }

  update(dt: number): void {
    if (this.flyTarget) {
      this.offset.copy(this.camera.position).sub(this.controls.target);
      this.spherical.setFromVector3(this.offset);
      const k = 1 - Math.exp(-dt * 4);

      let dAz = this.flyTarget.azimuth - this.spherical.theta;
      dAz = Math.atan2(Math.sin(dAz), Math.cos(dAz));
      const dPolar = this.flyTarget.polar - this.spherical.phi;
      const dRadius = this.flyTarget.radius - this.spherical.radius;

      this.spherical.theta += dAz * k;
      this.spherical.phi += dPolar * k;
      this.spherical.radius += dRadius * k;

      if (this.flyTarget.target) {
        this.controls.target.lerp(this.flyTarget.target, k);
      }

      this.offset.setFromSpherical(this.spherical);
      this.camera.position.copy(this.controls.target).add(this.offset);

      if (Math.abs(dAz) < 0.005 && Math.abs(dPolar) < 0.005 && Math.abs(dRadius) < 0.01) {
        this.flyTarget = null;
      }
    }
    this.controls.update();
  }

  render(): void {
    if (this.ssaoOn) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  resize(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.composer?.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  dispose(): void {
    window.removeEventListener('resize', this.onResize);
    this.controls.dispose();
    this.renderer.dispose();
  }
}
