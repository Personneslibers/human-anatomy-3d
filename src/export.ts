/**
 * export.ts —— 截图导出：渲染当前帧 + 底部信息栏（参数摘要 / 免责声明 / 时间）。
 */

import { SceneManager } from './scene';
import { BodyParams, computeBMI, bmiCategory, fatMassKg } from './params';

function pad(n: number): string {
  return n.toString().padStart(2, '0');
}

export function exportScreenshot(scene: SceneManager, params: BodyParams, baselineActive: boolean): void {
  scene.render();
  const src = scene.canvas;
  const dpr = Math.min(window.devicePixelRatio, 2);
  const footerH = Math.round(96 * dpr);

  const canvas = document.createElement('canvas');
  canvas.width = src.width;
  canvas.height = src.height + footerH;
  const ctx = canvas.getContext('2d')!;

  ctx.drawImage(src, 0, 0);
  ctx.fillStyle = '#0f1420';
  ctx.fillRect(0, src.height, canvas.width, footerH);

  const font = '"PingFang SC","Microsoft YaHei","Noto Sans SC",sans-serif';
  const bmi = computeBMI(params);
  const x = 16 * dpr;

  ctx.fillStyle = '#e8edf5';
  ctx.font = `bold ${14 * dpr}px ${font}`;
  ctx.fillText(
    `3D 参数化人体结构演示器 · ${baselineActive ? '对比模式（左：当前 / 右：基准）' : '单模型模式'}`,
    x,
    src.height + 24 * dpr
  );

  ctx.font = `${12 * dpr}px ${font}`;
  ctx.fillStyle = '#b9c4d6';
  ctx.fillText(
    `身高 ${params.height.toFixed(0)}cm · 体重 ${params.weight.toFixed(1)}kg · 体脂率 ${params.bodyFat.toFixed(1)}% · 肌肉量 ${params.muscle.toFixed(0)} · BMI ${bmi.toFixed(1)}（${bmiCategory(bmi)}）· 脂肪 ${fatMassKg(params).toFixed(1)}kg`,
    x,
    src.height + 45 * dpr
  );

  ctx.font = `${11 * dpr}px ${font}`;
  ctx.fillStyle = '#8a94a6';
  const now = new Date();
  ctx.fillText(
    `这是教学展示级示意模型，不是医学诊断模型 · 导出时间 ${now.toLocaleString('zh-CN')}`,
    x,
    src.height + 65 * dpr
  );

  ctx.font = `${10 * dpr}px ${font}`;
  ctx.fillStyle = '#6b7484';
  ctx.fillText(
    '解剖数据：BodyParts3D © DBCLS（CC BY-SA 2.1 JP）· Z-Anatomy（CC BY-SA 4.0）· 转换：BodyExplorer / PLNESYMO（含 AnatomyTOOL）',
    x,
    src.height + 84 * dpr
  );

  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const a = document.createElement('a');
  a.download = `人体结构演示_${stamp}.png`;
  a.href = canvas.toDataURL('image/png');
  a.click();
}
