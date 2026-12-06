/**
 * textSprite.ts —— 中文标签精灵（v6.0 从 humanModel 抽出，供对比标题复用）。
 */
import * as THREE from 'three';

export function makeTextSprite(
  text: string,
  opts: { bg?: string; border?: string; worldWidth?: number } = {}
): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const r = 26;
  const x = 6;
  const y = 6;
  const w = 500;
  const h = 116;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
  ctx.fillStyle = opts.bg ?? 'rgba(10,14,22,0.72)';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = opts.border ?? 'rgba(255,255,255,0.28)';
  ctx.stroke();
  ctx.font = 'bold 54px "PingFang SC","Microsoft YaHei","Noto Sans SC",sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, 256, 66);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  const ww = opts.worldWidth ?? 0.28;
  sprite.scale.set(ww, ww * 0.25, 1);
  sprite.renderOrder = 999;
  return sprite;
}
