// 从选定的图标方案 (icon-option-02) 生成 Web / Electron / Android 所需的全尺寸图标。
// 用法: node scripts/make-icons.mjs [--bg=#rrggbb]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const gameDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = path.join(
  gameDir,
  'design',
  'icon-options',
  'icon-option-02-chibi-landlord_1798446987764_f4c63eb4.png',
);

const BROWSER_CANDIDATES = [
  process.env.BROWSER_PATH,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
].filter(Boolean);
const executablePath = BROWSER_CANDIDATES.find((p) => fs.existsSync(p));
if (!executablePath) throw new Error('未找到可用的 Chromium/Edge 浏览器');
if (!fs.existsSync(SOURCE)) throw new Error(`源图标不存在: ${SOURCE}`);

const DENSITIES = [
  { dir: 'mdpi', legacy: 48, fg: 108 },
  { dir: 'hdpi', legacy: 72, fg: 162 },
  { dir: 'xhdpi', legacy: 96, fg: 216 },
  { dir: 'xxhdpi', legacy: 144, fg: 324 },
  { dir: 'xxxhdpi', legacy: 192, fg: 432 },
];

const bgArg = process.argv.find((a) => a.startsWith('--bg='));
const bgColor = bgArg ? bgArg.slice(5) : null;

const srcUrl = `data:image/png;base64,${fs.readFileSync(SOURCE).toString('base64')}`;

// size 目标边长；mode: square(正方形满幅) / round(圆形裁切) / adaptive(108dp 透明前景)
const jobs = [];
const addJob = (name, size, mode, outPath) => jobs.push({ name, size, mode, outPath });

addJob('build/icon.png', 512, 'square', path.join(gameDir, 'build', 'icon.png'));
for (const s of [16, 24, 32, 48, 64, 128, 256]) addJob(`ico-${s}`, s, 'square', null);
for (const s of [16, 32, 48]) addJob(`fav-${s}`, s, 'square', null);
addJob('public/favicon-32.png', 32, 'square', path.join(gameDir, 'public', 'favicon-32.png'));
addJob(
  'public/apple-touch-icon.png',
  180,
  'square',
  path.join(gameDir, 'public', 'apple-touch-icon.png'),
);
addJob('public/icon-192.png', 192, 'square', path.join(gameDir, 'public', 'icon-192.png'));
addJob('public/icon-512.png', 512, 'square', path.join(gameDir, 'public', 'icon-512.png'));
for (const d of DENSITIES) {
  const resDir = path.join(gameDir, 'android', 'app', 'src', 'main', 'res', `mipmap-${d.dir}`);
  addJob(`mipmap-${d.dir}-legacy`, d.legacy, 'square', path.join(resDir, 'ic_launcher.png'));
  addJob(`mipmap-${d.dir}-round`, d.legacy, 'round', path.join(resDir, 'ic_launcher_round.png'));
  addJob(
    `mipmap-${d.dir}-fg`,
    d.fg,
    'adaptive',
    path.join(resDir, 'ic_launcher_foreground.png'),
  );
}

function buildIco(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(entries.length, 4);
  const dir = [];
  let offset = 6 + entries.length * 16;
  for (const { size, data } of entries) {
    const e = Buffer.alloc(16);
    e.writeUInt8(size >= 256 ? 0 : size, 0);
    e.writeUInt8(size >= 256 ? 0 : size, 1);
    e.writeUInt8(0, 2);
    e.writeUInt8(0, 3);
    e.writeUInt16LE(1, 4);
    e.writeUInt16LE(32, 6);
    e.writeUInt32LE(data.length, 8);
    e.writeUInt32LE(offset, 12);
    dir.push(e);
    offset += data.length;
  }
  return Buffer.concat([header, ...dir, ...entries.map((e) => e.data)]);
}

const browser = await chromium.launch({ executablePath, headless: true, args: ['--mute-audio'] });
const page = await browser.newPage();
await page.setContent('<!doctype html><html><body></body></html>');

const results = await page.evaluate(
  async ({ srcUrl, jobs }) => {
    const img = new Image();
    img.src = srcUrl;
    await img.decode();
    const srcSize = Math.max(img.naturalWidth, img.naturalHeight);

    // 先采样边缘像素，帮助选择 Android 背景色
    const probe = document.createElement('canvas');
    probe.width = 64;
    probe.height = 64;
    const pctx = probe.getContext('2d');
    pctx.drawImage(img, 0, 0, 64, 64);
    const px = (x, y) => Array.from(pctx.getImageData(x, y, 1, 1).data);
    const samples = {
      corner: px(0, 0),
      top: px(32, 2),
      right: px(61, 32),
      bottom: px(32, 61),
      left: px(2, 32),
      innerTL: px(6, 6),
      innerBR: px(57, 57),
    };

    function render(size, mode) {
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      if (mode === 'square') {
        // 源图自带白色圆角(半径约 19.5%)：用天空蓝底 + 圆角裁切，保留完整构图
        ctx.fillStyle = '#46aedf';
        ctx.fillRect(0, 0, size, size);
        const r = size * 0.19;
        ctx.beginPath();
        ctx.moveTo(r, 0);
        ctx.arcTo(size, 0, size, size, r);
        ctx.arcTo(size, size, 0, size, r);
        ctx.arcTo(0, size, 0, 0, r);
        ctx.arcTo(0, 0, size, 0, r);
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(img, 0, 0, size, size);
      } else if (mode === 'round') {
        ctx.beginPath();
        ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
        ctx.clip();
        const zoom = 1.1;
        const draw = size * zoom;
        ctx.drawImage(img, (size - draw) / 2, (size - draw) / 2, draw, draw);
      } else {
        // adaptive foreground: 108dp 画布中居中绘制 ~74% 的满幅图，蒙版可见区完全被画面覆盖
        const draw = size * 0.74;
        ctx.drawImage(img, (size - draw) / 2, (size - draw) / 2, draw, draw);
      }
      return canvas.toDataURL('image/png');
    }

    const out = {};
    for (const job of jobs) out[job.name] = render(job.size, job.mode);
    return { samples, out };
  },
  { srcUrl, jobs },
);

await browser.close();

const decode = (dataUrl) => Buffer.from(dataUrl.split(',')[1], 'base64');
const icoEntries = (prefix) =>
  jobs
    .filter((j) => j.name.startsWith(prefix))
    .map((j) => ({ size: j.size, data: decode(results.out[j.name]) }))
    .sort((a, b) => a.size - b.size);

for (const job of jobs) {
  if (!job.outPath) continue;
  fs.mkdirSync(path.dirname(job.outPath), { recursive: true });
  fs.writeFileSync(job.outPath, decode(results.out[job.name]));
}

const publicDir = path.join(gameDir, 'public');
const buildDir = path.join(gameDir, 'build');
fs.writeFileSync(path.join(publicDir, 'favicon.ico'), buildIco(icoEntries('fav-')));
fs.writeFileSync(path.join(buildDir, 'icon.ico'), buildIco(icoEntries('ico-')));

if (bgColor) {
  const xmlPath = path.join(
    gameDir,
    'android',
    'app',
    'src',
    'main',
    'res',
    'values',
    'ic_launcher_background.xml',
  );
  fs.writeFileSync(
    xmlPath,
    `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${bgColor}</color>\n</resources>\n`,
  );
  console.log(`ic_launcher_background -> ${bgColor}`);
}

const hex = (arr) => `#${arr.slice(0, 3).map((v) => v.toString(16).padStart(2, '0')).join('')}`;
console.log(
  'samples:',
  Object.entries(results.samples)
    .map(([k, v]) => `${k}=${hex(v)}/a${v[3]}`)
    .join(' '),
);
console.log(
  `icons written: ${jobs.filter((j) => j.outPath).length} png + favicon.ico + build/icon.ico`,
);
