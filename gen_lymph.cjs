const fs = require('fs');
const j = JSON.parse(fs.readFileSync('lymph_names.json', 'utf8'));
const san = (s) => s.replace(/\s/g, '_').replace(/[^\w-]/g, '');
const lines = j.names.map(n => `  ${JSON.stringify(san(n))}: ${JSON.stringify(n)},`);
const out = `/**\n * lymphSystems.ts —— 淋巴 GLB 节点名 sanitize 反查表（v4.4）。\n * 源：PLNESYMO 加工的 Z-Anatomy lymphatic GLB（CC BY-SA 4.0）。\n * 脾/胸腺网格与器官层重复，加载时跳过（见 anatomyModel）。\n */\nexport const LYMPH_ORIG: Record<string, string> = {\n${lines.join('\n')}\n};\n`;
fs.writeFileSync('src/lymphSystems.ts', out);
console.log('written', j.names.length);
