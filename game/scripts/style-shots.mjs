import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(__dirname, '..', 'design', 'style-options-v2');
fs.mkdirSync(OUT, { recursive: true });

const CANDIDATES = [
  process.env.BROWSER_PATH,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
].filter(Boolean);
const exe = CANDIDATES.find((p) => fs.existsSync(p));
if (!exe) {
  console.error('未找到 Edge / Chrome，可用 BROWSER_PATH 指定浏览器路径');
  process.exit(1);
}
const BASE = process.env.E2E_URL || 'http://127.0.0.1:4173/';

const STYLES = [
  { id: 'clay', file: 'clay-candy-garden.png' },
  { id: 's1', file: 'style-1-sky-block-2.5d.png' },
  { id: 's2', file: 'style-2-warm-storybook.png' },
  { id: 's3', file: 'style-3-dusk-ink.png' },
];

const errors = [];
const dialogs = [];

function attachMonitors(page, tag) {
  page.on('dialog', async (d) => {
    dialogs.push(`[${tag}] ${d.message()}`);
    try {
      await d.dismiss();
    } catch {
      // ignore
    }
  });
  page.on('pageerror', (e) => errors.push(`[${tag}] pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`[${tag}] console: ${m.text()}`);
  });
  page.on('requestfailed', (r) => {
    const u = r.url();
    if (!u.startsWith('data:')) errors.push(`[${tag}] requestfailed: ${u}`);
  });
}

async function retry(fn, { timeout = 8000, interval = 60, label = 'condition' } = {}) {
  const start = Date.now();
  let lastErr = null;
  while (Date.now() - start < timeout) {
    try {
      const v = await fn();
      if (v) return v;
    } catch (e) {
      lastErr = e;
    }
    await new Promise((r) => setTimeout(r, interval));
  }
  throw new Error(`等待超时（${label}）${lastErr ? `：${lastErr.message}` : ''}`);
}

async function shoot(browser, style) {
  const tag = style.id;
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 820 } });
  const page = await ctx.newPage();
  attachMonitors(page, tag);
  const url = `${BASE}?mute=1&style=${style.id}`;
  await page.goto(url, { waitUntil: 'load' });
  await retry(() => page.locator('#title-screen').isVisible(), { label: `${tag} title` });
  await page.fill('#name-input', '江天');
  await page.keyboard.press('Enter');
  await retry(() => page.locator('#draw-screen').isVisible(), { label: `${tag} draw` });
  await page.click('[data-act="confirm-draw"]');
  await retry(
    () => page.evaluate(() => document.querySelector('[data-modal]')?.getAttribute('data-modal') === 'tutorial'),
    { label: `${tag} tutorial` },
  );
  await retry(async () => (await page.evaluate(() => window.__yunshang?.getSnapshot()?.ready ?? false)) === true, {
    timeout: 15000,
    label: `${tag} ready`,
  });
  await page.locator('[data-modal="tutorial"] .modal-foot [data-act="close-modal"]').click();
  await retry(
    () => page.evaluate(() => document.querySelector('[data-modal]') === null),
    { label: `${tag} modal closed` },
  );
  await page.waitForTimeout(300);
  // 注入演示建筑与角色，展示完整空岛画面（厨房 / 仓库 / 钓台 / 箭塔 + 吕布）
  await page.evaluate(() => {
    const sc = window.__yunshang.getScene();
    const st = window.__yunshang.getState();
    st.buildings = [
      { id: 1, type: 'kitchen', col: 0, row: 0, hp: 120, maxHp: 120, timer: 0 },
      { id: 2, type: 'warehouse', col: 5, row: 0, hp: 120, maxHp: 120, timer: 0 },
      { id: 3, type: 'dock', col: 0, row: 5, hp: 80, maxHp: 80, timer: 0 },
      { id: 4, type: 'tower', col: 5, row: 5, hp: 100, maxHp: 100, timer: 0 },
      { id: 5, type: 'dock', col: 1, row: 6, hp: 80, maxHp: 80, timer: 0 },
    ];
    st.nextBuildingId = 6;
    st.lvbuOwned = true;
    st.coreHp = st.coreMaxHp;
    st.buildCount = 5;
    sc.syncBuildingViews();
    sc.spawnLvBu?.(true);
  });
  await page.waitForTimeout(800);
  const outPath = path.join(OUT, style.file);
  await page.screenshot({ path: outPath });
  await ctx.close();
  console.log(`  [${style.id}] -> ${outPath}`);
}

async function main() {
  console.log(`浏览器：${exe}`);
  console.log(`地址：${BASE}`);
  const browser = await chromium.launch({
    executablePath: exe,
    headless: true,
    args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required', '--no-sandbox', '--disable-gpu'],
  });
  try {
    for (const s of STYLES) await shoot(browser, s);
  } finally {
    await browser.close();
  }
  if (errors.length || dialogs.length) {
    console.error('错误：', errors, dialogs);
    process.exit(1);
  }
  console.log('全部截图完成，pageerror/dialog 均为 0');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
