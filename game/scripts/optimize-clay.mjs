// 一次性工具：把 public/clay/*.png 原图缩到 2 倍贴图尺寸并转 WebP，减小首屏体积。
// 用法：node scripts/optimize-clay.mjs（无头、无声）
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIR = path.resolve(__dirname, '..', 'public', 'clay');

const CANDIDATES = [
  process.env.BROWSER_PATH,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
].filter(Boolean);
const exe = CANDIDATES.find((p) => fs.existsSync(p));
if (!exe) {
  console.error('未找到 Edge / Chrome');
  process.exit(1);
}

// 目标：黏土贴图最终尺寸的 2 倍（sky 为 1280x720 背景，ground 为 512x512，cliff 贴图宽 560）
const TARGETS = {
  sky: { mode: 'cover', w: 1280, h: 720 },
  ground: { mode: 'fixed', w: 512, h: 512 },
  cliff: { mode: 'byWidth', w: 560 },
  core: { mode: 'contain', w: 400, h: 432 },
  kitchen: { mode: 'contain', w: 272, h: 312 },
  warehouse: { mode: 'contain', w: 272, h: 312 },
  dock: { mode: 'contain', w: 128, h: 192 },
  tower: { mode: 'contain', w: 128, h: 224 },
  lvbu: { mode: 'contain', w: 160, h: 192 },
  pig: { mode: 'contain', w: 112, h: 112 },
  player: { mode: 'contain', w: 128, h: 152 },
  cloud: { mode: 'contain', w: 240, h: 152 },
};

const browser = await chromium.launch({
  executablePath: exe,
  headless: true,
  args: ['--mute-audio', '--no-sandbox', '--disable-gpu'],
});
const page = await browser.newPage();
await page.setContent('<html><body></body></html>');

let total = 0;
for (const [key, t] of Object.entries(TARGETS)) {
  const src = path.join(DIR, `${key}.png`);
  if (!fs.existsSync(src)) {
    console.log(`skip ${key}（缺少 ${key}.png）`);
    continue;
  }
  const b64 = fs.readFileSync(src).toString('base64');
  const out = await page.evaluate(
    async ({ dataUrl, t: target }) => {
      const img = new Image();
      img.src = dataUrl;
      await img.decode();
      const w = img.naturalWidth;
      const h = img.naturalHeight;
      let cw;
      let ch;
      let dx = 0;
      let dy = 0;
      let dw;
      let dh;
      if (target.mode === 'cover') {
        cw = target.w;
        ch = target.h;
        const s = Math.max(cw / w, ch / h);
        dw = w * s;
        dh = h * s;
        dx = (cw - dw) / 2;
        dy = (ch - dh) / 2;
      } else if (target.mode === 'fixed') {
        cw = target.w;
        ch = target.h;
        dw = cw;
        dh = ch;
      } else if (target.mode === 'byWidth') {
        cw = target.w;
        ch = Math.round((h / w) * target.w);
        dw = cw;
        dh = ch;
      } else {
        const s = Math.min(target.w / w, target.h / h);
        dw = w * s;
        dh = h * s;
        cw = Math.round(dw);
        ch = Math.round(dh);
      }
      const canvas = document.createElement('canvas');
      canvas.width = cw;
      canvas.height = ch;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, dx, dy, dw, dh);
      return { url: canvas.toDataURL('image/webp', 0.9), w: cw, h: ch };
    },
    { dataUrl: `data:image/png;base64,${b64}`, t },
  );
  const buf = Buffer.from(out.url.split(',')[1], 'base64');
  const dst = path.join(DIR, `${key}.webp`);
  fs.writeFileSync(dst, buf);
  const before = fs.statSync(src).size;
  total += buf.length;
  console.log(
    `${key}: ${out.w}x${out.h}  ${(before / 1024).toFixed(0)}KB -> ${(buf.length / 1024).toFixed(0)}KB`,
  );
}
await browser.close();
console.log(`合计 webp：${(total / 1024).toFixed(0)}KB`);
