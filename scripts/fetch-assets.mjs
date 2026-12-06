/**
 * fetch-assets.mjs —— 构建期拉取解剖资产（v6.0 公网发布链路）。
 * 六个 GLB 全部来自永久公开源（哈希与本地开发资产逐一比对一致）：
 *  - anatomy/skeleton：BodyExplorer（Johan Bellander，GitHub raw，CC BY-SA 2.1 JP / 4.0 链）
 *  - nerve/vascular/organ/lymphatic：PLNESYMO 公开 Supabase 存储（CC BY-SA 4.0）
 * draco 解码器从 three 包内复制。仓库本体只存文本，Pages 构建时自取资产。
 * 本地已存在同名文件时跳过（开发机不重复下载）。
 */
import fs from 'node:fs';
import path from 'node:path';

const SUPA = 'https://mygroanhychotipukfzt.supabase.co/storage/v1/object/public/anatomy/';
const BE = 'https://raw.githubusercontent.com/JohanBellander/BodyExplorer/main/public/';
const MODELS = [
  ['anatomy.glb', BE + 'anatomy.glb'],
  ['skeleton.glb', BE + 'skeleton.glb'],
  ['nerve.glb', SUPA + 'z-anatomy-nerve.glb'],
  ['vascular.glb', SUPA + 'z-anatomy-vascular.glb'],
  ['organ.glb', SUPA + 'z-anatomy-organ.glb'],
  ['lymphatic.glb', SUPA + 'z-anatomy-lymphatic.glb'],
];

const root = process.cwd();
const modelsDir = path.join(root, 'public', 'models');
fs.mkdirSync(modelsDir, { recursive: true });
for (const [name, url] of MODELS) {
  const dst = path.join(modelsDir, name);
  if (fs.existsSync(dst) && fs.statSync(dst).size > 1000) {
    console.log('skip', name);
    continue;
  }
  console.log('fetch', name, url);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`fetch ${name} -> ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(dst, buf);
  console.log('saved', name, buf.length);
}

const dracoSrc = path.join(root, 'node_modules', 'three', 'examples', 'jsm', 'libs', 'draco', 'gltf');
const dracoDst = path.join(root, 'public', 'draco');
fs.mkdirSync(dracoDst, { recursive: true });
for (const f of ['draco_decoder.js', 'draco_decoder.wasm', 'draco_wasm_wrapper.js']) {
  const dst = path.join(dracoDst, f);
  if (!fs.existsSync(dst)) fs.copyFileSync(path.join(dracoSrc, f), dst);
}
console.log('assets ready');
