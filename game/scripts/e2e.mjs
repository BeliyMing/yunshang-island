import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SHOTS = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });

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
const URL = `${BASE}?mute=1`;

const errors = [];
const dialogs = [];
const steps = [];
let stepIndex = 0;

function pass(msg) {
  stepIndex += 1;
  steps.push(msg);
  console.log(`  [${String(stepIndex).padStart(2, '0')}] PASS  ${msg}`);
}

function assert(cond, msg) {
  if (!cond) throw new Error(`断言失败：${msg}`);
}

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

async function retry(fn, { timeout = 5000, interval = 60, label = 'condition' } = {}) {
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

async function main() {
  console.log(`浏览器：${exe}`);
  console.log(`地址：${URL}`);
  const browser = await chromium.launch({
    executablePath: exe,
    headless: true,
    args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required', '--no-sandbox', '--disable-gpu'],
  });
  let desktop;
  try {
    // ============================================================ 桌面端
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 820 } });
    const page = await ctx.newPage();
    attachMonitors(page, 'desktop');
    desktop = page;

    const state = () => page.evaluate(() => window.__yunshang?.getState() ?? null);
    const snap = () => page.evaluate(() => window.__yunshang?.getSnapshot() ?? null);
    const ui = () => page.evaluate(() => window.__yunshang?.getUi() ?? null);
    const modal = () => page.evaluate(() => document.querySelector('[data-modal]')?.getAttribute('data-modal') ?? null);
    const canvasBox = async () => {
      const box = await page.locator('#game-canvas canvas').boundingBox();
      assert(box && box.width > 100, '游戏画布可见');
      return box;
    };
    const clickWorld = async (wx, wy) => {
      const box = await canvasBox();
      await page.mouse.click(box.x + (wx / 640) * box.width, box.y + (wy / 360) * box.height);
    };
    const key = async (k) => {
      await page.keyboard.press(k);
      await page.waitForTimeout(90);
    };
    const waitModal = (kind) => retry(async () => (await modal()) === kind, { label: `模态 ${kind}` });
    const waitIdle = () => retry(async () => (await snap())?.fishing.phase === 'idle', { timeout: 6000, label: 'fishing idle' });

    async function castOnce({ netAt07 = false, holdMs = 0 } = {}) {
      await waitIdle();
      await key('f');
      await retry(async () => (await snap())?.fishing.phase === 'waiting', { label: 'waiting' });
      await page.evaluate(() => window.__yunshang.debug.forceBiteNow());
      await retry(async () => (await snap())?.fishing.phase === 'bite', { label: 'bite' });
      await key(' ');
      await retry(async () => (await snap())?.fishing.phase === 'tension', { label: 'tension' });
      if (netAt07) {
        // 进度 70% 时按 Space 抄网（教程里 ≥65% 抄网路径）
        await page.evaluate(() => window.__yunshang.debug.setTensionProgress(0.7));
        await page.waitForTimeout(60);
        await page.keyboard.press('Space');
      } else {
        if (holdMs > 0) {
          const box = await canvasBox();
          await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
          await page.mouse.down();
          await page.waitForTimeout(holdMs);
          await page.mouse.up();
          await page.waitForTimeout(120);
        }
        await page.evaluate(() => window.__yunshang.debug.setTensionProgress(1));
      }
      await waitIdle();
    }

    // ---------- 1. 标题屏与抽签（江天彩蛋）
    await page.goto(URL, { waitUntil: 'load' });
    await retry(() => page.locator('#title-screen').isVisible(), { label: 'title visible' });
    assert((await page.locator('#title-screen h1').textContent()).includes('云上岛主'), '标题包含云上岛主');
    pass('标题屏渲染，无系统弹窗');

    await page.fill('#name-input', '江天');
    await key('Enter');
    await retry(() => page.locator('#draw-screen').isVisible(), { label: 'draw visible' });
    const drawTalent = await page.locator('#draw-talent-card h3').textContent();
    assert(drawTalent.includes('无限复制'), `江天必抽无限复制（实际：${drawTalent}）`);
    assert(await page.locator('#btn-reroll').isDisabled(), '江天不可重抽');
    const identity = await page.locator('#draw-identity').textContent();
    assert(identity.includes('命运已定'), '抽签屏显示命运已定');
    pass('输入“江天”：必出无限复制、重抽锁定、显示命运已定');

    await page.click('[data-act="back-title"]');
    await retry(() => page.locator('#title-screen').isVisible(), { label: 'back to title' });
    assert(await page.locator('[data-act="resume-draft"]').isVisible(), '标题屏出现继续抽签草稿按钮');
    await page.click('[data-act="resume-draft"]');
    await retry(() => page.locator('#draw-screen').isVisible(), { label: 'resume draft' });
    pass('抽签草稿可返回标题并恢复');

    await page.screenshot({ path: path.join(SHOTS, '01-draw.png') });
    await page.click('[data-act="confirm-draw"]');
    await waitModal('tutorial');
    await retry(async () => (await snap())?.ready === true, { timeout: 15000, label: 'scene ready' });
    await page.waitForTimeout(260);
    await page.screenshot({ path: path.join(SHOTS, '02-tutorial.png') });
    assert((await page.locator('[data-modal="tutorial"]').textContent()).includes('衣装间'), '操作说明包含衣装间');
    await page.locator('[data-modal="tutorial"] .modal-foot [data-act="close-modal"]').click();
    await retry(async () => (await modal()) === null, { label: 'tutorial closed' });
    assert((await ui()).sceneReady === true, '场景就绪');
    assert((await snap()).timePaused === false, '关闭教学后游戏恢复');
    const s0 = await state();
    assert(s0.talent === 'copy' && s0.easterEgg === true, '开局状态：无限复制 + 彩蛋标记');
    pass('确认抽签 → 进入游戏 → 教学弹窗 → 关闭后游戏恢复运行');

    // ---------- 2. 衣装间：换装即换形
    await key('k');
    await waitModal('equip');
    await page.waitForTimeout(200);
    const equipInfo = () =>
      page.evaluate(() => {
        const root = document.querySelector('[data-equip-root]');
        const paper = document.querySelector('canvas[data-paperdoll]');
        const topIcon = document.querySelector('canvas[data-slot-icon="top"]');
        const hudChip = document.querySelector('#hud-chips [data-equipped-top]');
        return {
          top: root?.getAttribute('data-equipped-top'),
          bottom: root?.getAttribute('data-equipped-bottom'),
          hat: root?.getAttribute('data-equipped-hat'),
          trinket: root?.getAttribute('data-equipped-trinket'),
          paper: paper?.toDataURL() ?? '',
          topIcon: topIcon?.toDataURL() ?? '',
          topName: document.querySelector('[data-slot-name="top"]')?.textContent,
          bottomName: document.querySelector('[data-slot-name="bottom"]')?.textContent,
          hatName: document.querySelector('[data-slot-name="hat"]')?.textContent,
          trinketName: document.querySelector('[data-slot-name="trinket"]')?.textContent,
          paperRowTop: document.querySelector('[data-equipped-name="top"]')?.textContent,
          hudTop: hudChip?.getAttribute('data-equipped-top'),
          hudText: hudChip?.textContent ?? '',
          paperHp: document.querySelector('.paper-hp')?.textContent ?? '',
        };
      });
    const playerMaxHp = async () => {
      const s = await snap();
      return s.actors.find((a) => a.kind === 'player')?.maxHp ?? -1;
    };

    const e0 = await equipInfo();
    assert(e0.top === 'eq_tunic' && e0.bottom === 'eq_shorts' && e0.hat === '' && e0.trinket === '', '默认衣装：背带装 + 短裤，帽饰/饰品为空');
    assert(e0.topName === '蓝布背带装' && e0.bottomName === '粗布短裤', '槽位名称与默认衣装一致');
    assert(e0.topName.length > 0 && e0.paper.startsWith('data:image/png'), '纸娃娃立绘画布已绘制');
    assert(e0.topIcon.startsWith('data:image/png') && e0.topIcon.length > 200, '上装槽位图标已绘制');
    assert(e0.hudTop === 'eq_tunic', 'HUD 衣装条显示默认上装');
    assert((await playerMaxHp()) === 120, '默认岛主生命上限 120');
    await page.screenshot({ path: path.join(SHOTS, '03-equip-default.png') });
    pass('衣装间打开：纸娃娃、四部位槽位与默认上装/下装渲染正确');

    // 换上云棉外套
    await page.click('[data-act="equip-item"][data-item="eq_coat"]');
    await page.waitForTimeout(250);
    const e1 = await equipInfo();
    assert(e1.top === 'eq_coat', '[data-equip-root] 上装已变为 eq_coat');
    assert(e1.topName === '云棉外套', '上装槽位名称变为 云棉外套');
    assert(e1.paperRowTop.includes('云棉外套'), '纸娃娃摘要显示 云棉外套');
    assert(e1.hudTop === 'eq_coat' && e1.hudText.includes('云棉外套'), 'HUD 衣装条同步为上装：云棉外套');
    assert(e1.paper !== e0.paper, '换装后纸娃娃立绘像素已刷新');
    assert(e1.topIcon !== e0.topIcon, '换装后上装槽位图标像素已刷新');
    assert((await playerMaxHp()) === 140, '换上云棉外套后岛主生命上限 120 → 140');
    const s1 = await state();
    assert((s1.inventory['eq_tunic|1|n'] ?? 0) === 1 && (s1.inventory['eq_coat|1|n'] ?? 0) === 0, '旧上装回到背包、新上装离开背包');
    assert(e1.paperHp.includes('140'), '立绘卡生命上限同步显示 140');
    await page.screenshot({ path: path.join(SHOTS, '04-equip-coat.png') });
    pass('换上云棉外套：立绘/上装图标/HUD/名称/maxHp(140) 全部同步');

    // 下装：云纹工装裤
    await page.click('[data-act="equip-slot"][data-slot="bottom"]');
    await page.waitForTimeout(150);
    assert((await page.locator('[data-act="equip-slot"][data-slot="bottom"]').getAttribute('class')).includes('selected'), '下装槽位被选中');
    const e1b = await equipInfo();
    await page.click('[data-act="equip-item"][data-item="eq_pants"]');
    await page.waitForTimeout(250);
    const e2 = await equipInfo();
    assert(e2.bottom === 'eq_pants' && e2.bottomName === '云纹工装裤', '下装变为云纹工装裤');
    assert(e2.paper !== e1.paper, '换下装后纸娃娃立绘再次刷新');
    assert(e2.paper !== e1b.paper, '下装变化影响立绘');
    assert((await playerMaxHp()) === 150, '外套 +20 与长裤 +10 → 生命上限 150');
    const bottomIcon = await page.evaluate(() => document.querySelector('canvas[data-slot-icon="bottom"]')?.toDataURL() ?? '');
    assert(bottomIcon.length > 200, '下装槽位图标已绘制');
    pass('下装换成云纹工装裤：立绘刷新、生命上限 150');

    // 帽饰 + 饰品
    await page.click('[data-act="equip-slot"][data-slot="hat"]');
    await page.waitForTimeout(120);
    await page.click('[data-act="equip-item"][data-item="eq_hat"]');
    await page.waitForTimeout(220);
    await page.click('[data-act="equip-slot"][data-slot="trinket"]');
    await page.waitForTimeout(120);
    await page.click('[data-act="equip-item"][data-item="eq_pendant"]');
    await page.waitForTimeout(220);
    const e3 = await equipInfo();
    assert(e3.hat === 'eq_hat' && e3.hatName === '云纹斗笠', '帽饰变为云纹斗笠');
    assert(e3.trinket === 'eq_pendant' && e3.trinketName === '彩贝吊坠', '饰品变为彩贝吊坠');
    assert((await playerMaxHp()) === 172, '四件齐全：120 + 20 + 10 + 10 + 12 = 172');
    assert(e3.hudText.includes('云棉外套') && e3.hudText.includes('云纹斗笠'), 'HUD 衣装条同时展示上装与帽饰');
    assert(e3.paper !== e2.paper, '全套换装后立绘刷新');
    await page.screenshot({ path: path.join(SHOTS, '05-equip-full.png') });
    pass('帽饰与饰品换装：四部位生效，生命上限 172，HUD 衣装条同步');

    // 卸下饰品，再从背包穿回
    await page.click('[data-act="unequip-slot"][data-slot="trinket"]');
    await page.waitForTimeout(220);
    const e4 = await equipInfo();
    assert(e4.trinket === '' && e4.trinketName === '未穿戴', '卸下饰品后槽位显示未穿戴');
    assert((await playerMaxHp()) === 160, '卸下饰品后生命上限 172 → 160');
    await page.locator('[data-modal="equip"] .modal-foot [data-act="close-modal"]').click();
    await retry(async () => (await modal()) === null, { label: 'equip closed' });
    await page.waitForTimeout(150);
    const hudChipAttr = await page.evaluate(() => {
      const el = document.querySelector('#hud-chips [data-equipped-top]');
      return { top: el?.getAttribute('data-equipped-top'), text: el?.textContent ?? '' };
    });
    assert(hudChipAttr.top === 'eq_coat' && hudChipAttr.text.includes('云棉外套'), '关闭衣装间后 HUD 衣装条保持同步');
    pass('卸下饰品回背包，生命上限回落 160，HUD 衣装条保持同步');

    // ---------- 3. 云团垂钓 ×3 拿到吕布
    await castOnce({ netAt07: true });
    const afterFirst = await state();
    assert(afterFirst.casts === 1 && afterFirst.catches === 1, '第 1 竿：抛竿并成功收获');
    assert(afterFirst.lvbuOwned === false, '第 1 竿尚未获得吕布');
    pass('真实抛竿 → 咬钩 → 进度 70% 按 Space 抄网收获（第 1 竿）');

    await castOnce({ holdMs: 700 });
    const afterSecond = await state();
    assert(afterSecond.casts === 2 && afterSecond.catches === 2 && afterSecond.lvbuOwned === false, '第 2 竿按住收线收获，仍未出吕布（普通保底为第 3 竿）');
    pass('按住鼠标收线收获（第 2 竿，无吕布）');
    await castOnce();
    const afterThird = await state();
    assert(afterThird.casts === 3 && afterThird.lvbuOwned === true, '第 3 竿金云保底：英灵吕布加入');
    const s3 = await snap();
    assert(s3.actors.length === 2 && s3.actors.some((a) => a.kind === 'lvbu'), '吕布作为第二名角色出现在场景');
    assert(s3.fishing.phase === 'idle', '收获后回到待机');
    const chText = await page.locator('#channel-list').textContent();
    assert(chText.includes('吕布'), '云海频道播报吕布加入');
    await page.screenshot({ path: path.join(SHOTS, '06-lvbu-joined.png') });
    pass('金云保底第 3 竿获得吕布，场景双角色与频道播报正常');

    // ---------- 4. 建造：厨房 / 钓台 / 箭塔
    await page.evaluate(() => window.__yunshang.debug.grant({ wood: 60, stone: 60 }, 1));
    await key('b');
    await retry(async () => (await ui()).buildActive === true, { label: 'build active' });
    assert(await page.locator('#build-palette').isVisible(), '建造栏显示');
    await key('2');
    await retry(async () => (await snap()).buildMode.selected === 'kitchen', { label: 'kitchen selected' });
    assert((await page.locator('.bp-card[data-type="kitchen"]').getAttribute('class')).includes('selected'), '厨房卡高亮');
    await clickWorld(200, 76); // col0,row0 → 2×2 厨房
    await retry(async () => (await state()).buildings.some((b) => b.type === 'kitchen'), { label: 'kitchen placed' });
    await key('1');
    await retry(async () => (await snap()).buildMode.selected === 'dock', { label: 'dock selected' });
    await clickWorld(208, 148); // col0,row2 钓台
    await retry(async () => (await state()).buildings.some((b) => b.type === 'dock'), { label: 'dock placed' });
    await key('4');
    await retry(async () => (await snap()).buildMode.selected === 'tower', { label: 'tower selected' });
    await clickWorld(368, 84); // col5,row0 箭塔
    await retry(async () => (await state()).buildings.some((b) => b.type === 'tower'), { label: 'tower placed' });
    await page.screenshot({ path: path.join(SHOTS, '07-build-mode.png') });
    await key('b');
    await retry(async () => (await ui()).buildActive === false, { label: 'build closed' });
    assert((await ui()).buildActive === false && !(await page.locator('#build-palette').isVisible()), 'B 键退出建造模式');
    const sBuild = await state();
    assert(sBuild.buildCount === 3 && sBuild.buildings.length === 3, '三座建筑全部落成');
    pass('建造模式：1–4 切换 + 点击空地放置厨房/钓台/箭塔，B 退出');

    // ---------- 4b. 移动建筑（M 移动模式）
    const invTotals = async () =>
      page.evaluate(() => {
        const inv = window.__yunshang.getState().inventory;
        const sum = (prefix) =>
          Object.entries(inv).filter(([k]) => k.startsWith(prefix)).reduce((a, [, v]) => a + v, 0);
        return { wood: sum('wood|'), stone: sum('stone|') };
      });
    const invBeforeMove = await invTotals();
    await key('m');
    await retry(async () => (await ui()).moveActive === true, { label: 'move mode on' });
    assert((await page.locator('[data-act="toggle-move"]').getAttribute('class')).includes('active'), '移动按钮高亮');
    assert((await page.locator('#canvas-hint').textContent()).includes('移动模式'), '移动模式提示文案');
    const dockBefore = (await state()).buildings.find((b) => b.type === 'dock');
    await clickWorld(208, 148); // 选中 col0,row2 的钓台
    await retry(async () => (await snap()).buildMode.movingId === dockBefore.id, { label: 'dock picked' });
    {
      const box = await canvasBox();
      await page.mouse.move(box.x + (240 / 640) * box.width, box.y + (276 / 360) * box.height);
      await page.waitForTimeout(180);
      await page.screenshot({ path: path.join(SHOTS, '07b-move-mode.png') });
    }
    await clickWorld(240, 276); // col1,row6 空地
    await retry(async () => {
      const d = (await state()).buildings.find((b) => b.type === 'dock');
      return !!d && d.col === 1 && d.row === 6;
    }, { label: 'dock moved' });
    await retry(async () => (await ui()).moveActive === false, { label: 'move mode auto off' });
    const invAfterMove = await invTotals();
    assert(invAfterMove.wood === invBeforeMove.wood && invAfterMove.stone === invBeforeMove.stone, '移动不消耗材料');
    const snapAfterMove = await snap();
    const dockSnap = snapAfterMove.buildings.find((b) => b.type === 'dock');
    assert(!!dockSnap && dockSnap.x === 224 && dockSnap.y === 260, '钓台像素坐标同步更新');
    assert((await state()).buildings.length === 3, '建筑数量不变');
    await key('m');
    await retry(async () => (await ui()).moveActive === true, { label: 'move mode on again' });
    const kitchenBefore = (await state()).buildings.find((b) => b.type === 'kitchen');
    await clickWorld(224, 100); // 选中 col0,row0 的厨房
    await retry(async () => (await snap()).buildMode.movingId === kitchenBefore.id, { label: 'kitchen picked' });
    await clickWorld(304, 180); // 岛心：不可放置
    await page.waitForTimeout(160);
    const snapReject = await snap();
    assert(
      snapReject.buildMode.moveActive === true && snapReject.buildMode.movingId === kitchenBefore.id,
      '压岛心被拒绝且保持选中',
    );
    const kAfter = (await state()).buildings.find((b) => b.type === 'kitchen');
    assert(kAfter.col === 0 && kAfter.row === 0, '厨房原地未动');
    await key('Escape');
    await retry(async () => (await ui()).moveActive === false, { label: 'esc exits move mode' });
    assert((await modal()) === null, 'Esc 只取消移动模式，不弹菜单');
    pass('移动建筑：M 进入、点建筑再点空地搬家，压岛心拒绝、Esc 取消，不耗材料');

    // ---------- 5. 复印台（无限复制）
    await key('c');
    await waitModal('copy');
    await page.waitForTimeout(150);
    const copyBtnSel = '[data-modal="copy"] [data-act="do-copy"][data-key="wood|1|n"]';
    assert(await page.locator(copyBtnSel).isVisible(), '复印台列出木料');
    const woodBefore = await page.evaluate(() => {
      const inv = window.__yunshang.getState().inventory;
      const total = Object.entries(inv).filter(([k]) => k.startsWith('wood|')).reduce((a, [, v]) => a + v, 0);
      return { total, stack: inv['wood|1|n'] ?? 0 };
    });
    await page.click(copyBtnSel);
    await page.waitForTimeout(250);
    const sCopy = await state();
    const woodAfter = await page.evaluate(() => {
      const inv = window.__yunshang.getState().inventory;
      return Object.entries(inv).filter(([k]) => k.startsWith('wood|')).reduce((a, [, v]) => a + v, 0);
    });
    assert(sCopy.copiesUsed === 1, '复印次数 +1');
    // 云海垂钓可能钓到别的品质木料，按所复制的那一堆校验（wood|1|n 翻倍）
    assert(woodBefore.stack > 0, `存在待复制的普通木料堆（${woodBefore.stack}）`);
    assert(
      woodAfter === woodBefore.total + woodBefore.stack,
      `木料按堆翻倍（${woodBefore.total} + ${woodBefore.stack} → ${woodAfter}）`,
    );
    assert(Object.keys(sCopy.inventory).some((k) => k.startsWith('wood|') && k.endsWith('|c')), '生成带复印标记的堆叠');
    const copyText = await page.locator('[data-modal="copy"] [data-copy-cd-text]').textContent();
    assert(/冷却/.test(copyText), '复印后显示冷却倒计时');
    assert(await page.locator('[data-modal="copy"] [data-copy-btn]').first().isDisabled(), '冷却中按钮禁用');
    await page.screenshot({ path: path.join(SHOTS, '08-copy.png') });
    await page.locator('[data-modal="copy"] .modal-foot [data-act="close-modal"]').click();
    await retry(async () => (await modal()) === null, { label: 'copy closed' });
    pass('复印台：木料翻倍、生成复印堆叠、冷却倒计时生效');

    // ---------- 6. 交易与背包
    await key('t');
    await waitModal('trade');
    await page.waitForTimeout(150);
    const coinsBefore = (await state()).coins;
    const sellFish = page.locator('[data-modal="trade"] [data-act="sell-stack"]').first();
    assert(await sellFish.isVisible(), '交易行有可出售物资');
    const sellLabel = await sellFish.textContent();
    await sellFish.click();
    await page.waitForTimeout(200);
    const coinsAfterSell = (await state()).coins;
    assert(coinsAfterSell > coinsBefore, `出售获得云币（${coinsBefore} → ${coinsAfterSell}，${sellLabel.trim()}）`);
    const buyWater = page.locator('[data-modal="trade"] [data-act="buy-item"][data-id="water"]');
    assert(await buyWater.isVisible(), '交易行有码头商店购买项');
    if (!(await buyWater.isDisabled())) {
      const c0 = (await state()).coins;
      await buyWater.click();
      await page.waitForTimeout(200);
      const c1 = (await state()).coins;
      assert(c1 === c0 - 18, '购买清水扣 18 云币');
    }
    await page.screenshot({ path: path.join(SHOTS, '09-trade.png') });
    await page.locator('[data-modal="trade"] .modal-foot [data-act="close-modal"]').click();
    await retry(async () => (await modal()) === null, { label: 'trade closed' });
    pass('码头交易：卖出得云币、购买清水扣费');

    await key('i');
    await waitModal('bag');
    await page.waitForTimeout(150);
    const bagText = await page.locator('[data-modal="bag"]').textContent();
    assert(bagText.includes('备用衣装') && bagText.includes('彩贝吊坠'), '背包显示备用衣装（卸下的彩贝吊坠）');
    // 从背包重新穿上彩贝吊坠
    await page.click('[data-modal="bag"] [data-act="equip-item"][data-item="eq_pendant"]');
    await page.waitForTimeout(250);
    assert((await state()).equipment.trinket === 'eq_pendant', '背包内直接穿回彩贝吊坠');
    assert((await playerMaxHp()) === 172, '重新穿上吊坠后生命上限恢复 172');
    await page.locator('[data-modal="bag"] .modal-foot [data-act="close-modal"]').click();
    await retry(async () => (await modal()) === null, { label: 'bag closed' });
    pass('背包：展示补给与备用衣装，可直接穿回饰品（生命上限 172）');

    // ---------- 7. 命盘 / 菜单 / 存档 / 频道
    await key('n');
    await waitModal('fate');
    await page.waitForTimeout(120);
    const fateText = await page.locator('[data-modal="fate"]').textContent();
    assert(fateText.includes('无限复制') && fateText.includes('本局统计'), '命盘展示天赋与统计');
    await key('Escape');
    await retry(async () => (await modal()) === null, { label: 'fate closed' });

    await key('Escape');
    await waitModal('menu');
    await page.waitForTimeout(100);
    await page.locator('[data-modal="menu"] [data-act="save-now"]').click();
    await page.waitForTimeout(150);
    assert((await modal()) === 'menu', '菜单内立即存档后仍停留在菜单');
    await page.locator('[data-modal="menu"] .menu-list [data-act="close-modal"]').click();
    await retry(async () => (await modal()) === null, { label: 'menu closed' });
    pass('命盘、菜单与立即存档正常');

    const channelCount = await page.locator('#channel-list .channel-msg').count();
    assert(channelCount >= 6, `云海频道已有 ≥6 条消息（${channelCount}）`);
    await page.click('#hud [data-act="toggle-channel"]');
    await page.waitForTimeout(120);
    assert(await page.locator('#sidebar').evaluate((el) => el.classList.contains('closed')), '桌面端点击频道按钮可收起侧栏');
    await page.click('#hud [data-act="toggle-channel"]');
    await page.waitForTimeout(120);
    assert(!(await page.locator('#sidebar').evaluate((el) => el.classList.contains('closed'))), '再次点击恢复侧栏');
    pass('云海频道消息滚动，侧栏可收起/展开');

    // ---------- 8. 夜晚守岛 → 睡觉 → 首日总结
    await page.evaluate(() => window.__yunshang.debug.startNight());
    await retry(async () => (await snap()).waveActive === true, { timeout: 6000, label: 'wave active' });
    await retry(async () => (await snap()).enemies.length >= 2, { timeout: 6000, label: 'enemies spawned' });
    const nightSnap = await snap();
    assert(nightSnap.phase === 'night', '时间已到夜晚');
    assert(nightSnap.enemies.length === 3, `有吕布时第 1 日夜袭 3 只猪人（实际 ${nightSnap.enemies.length}）`);
    const objText = await page.locator('#hud-objective').textContent();
    assert(objText.includes('守住岛心'), 'HUD 目标切换为守岛提示');
    await page.screenshot({ path: path.join(SHOTS, '10-night.png') });
    // 操作一轮：锁定、大招、技能、弹反、闪避、普攻
    await key('q');
    await key('r');
    const box = await canvasBox();
    await page.mouse.click(box.x + box.width * 0.55, box.y + box.height * 0.55);
    await page.mouse.click(box.x + box.width * 0.55, box.y + box.height * 0.55, { button: 'right' });
    await page.keyboard.down('Shift');
    await page.waitForTimeout(350);
    await page.keyboard.up('Shift');
    await key('Tab');
    await key('Tab');
    await page.waitForTimeout(500);
    const pAfter = await snap();
    assert(pAfter.actors.every((a) => a.maxHp > 0), '战斗后角色状态正常');
    pass('夜晚猪人夜袭：锁定/大招/普攻/技能/弹反/切换领队操作无异常');

    // 击退猪人（可能因箭塔/吕布输出已提前清场）
    for (let i = 0; i < 6; i += 1) {
      const s = await snap();
      if (s.waveCleared && !s.waveActive) break;
      await page.evaluate(() => window.__yunshang.debug.killWave());
      await page.waitForTimeout(350);
    }
    await retry(async () => (await snap()).waveCleared === true && (await snap()).waveActive === false, { timeout: 6000, label: 'wave cleared' });
    const sWin = await state();
    assert(sWin.dayWaveCleared === true && sWin.wavesCleared === 1 && sWin.lastDefense === 'win', '守岛成功状态写入');
    assert(sWin.coreHp > 0, '岛心未被摧毁');
    pass('击退猪人：守岛成功，岛心保住');

    // 点击岛心打开核心菜单 → 睡觉
    await page.keyboard.press('Escape'); // 确保无模态
    await page.waitForTimeout(120);
    if ((await modal()) === 'menu') {
      await page.locator('[data-modal="menu"] .menu-list [data-act="close-modal"]').click();
      await page.waitForTimeout(120);
    }
    await clickWorld(256 + 48, 132 + 40); // 岛心小屋中心世界坐标
    await waitModal('core');
    const coreText = await page.locator('[data-modal="core"]').textContent();
    assert(coreText.includes('睡觉'), '夜晚已清波时核心菜单提供睡觉按钮');
    await page.screenshot({ path: path.join(SHOTS, '11-core-sleep.png') });
    await page.click('[data-modal="core"] [data-act="sleep-next-day"]');
    await waitModal('day-summary');
    await page.waitForTimeout(300);
    const sumText = await page.locator('[data-modal="day-summary"]').textContent();
    assert(sumText.includes('首日通关'), '首日总结弹窗出现');
    assert(sumText.includes('云棉外套'), '总结中展示当前上装');
    await page.screenshot({ path: path.join(SHOTS, '12-day-summary.png') });
    const sDay2 = await state();
    assert(sDay2.day === 2 && sDay2.day1Cleared === true, '进入第 2 日且标记首日通关');
    assert(sDay2.coreHp === sDay2.coreMaxHp, '清晨岛心回满');
    assert((await snap()).timePaused === true, '总结弹窗期间游戏暂停');
    await page.click('[data-modal="day-summary"] .modal-foot [data-act="close-modal"]');
    await retry(async () => (await modal()) === null, { label: 'summary closed' });
    assert((await snap()).timePaused === false, '关闭总结后恢复运行');
    const chText2 = await page.locator('#channel-list').textContent();
    assert(chText2.includes('晨报') || chText2.includes('第 2 日'), '频道播报第 2 日晨报');
    pass('岛心睡觉 → 首日通关总结 → 第 2 日清晨（岛心回满、继续经营）');

    // 第 2 日继续钓鱼一次，确认循环不阻塞
    await castOnce({ holdMs: 500 });
    const sDay2b = await state();
    assert(sDay2b.casts === 4 && sDay2b.day === 2, '第 2 日可继续垂钓');
    pass('第 2 日垂钓循环正常');

    await page.locator('[data-act="save-now"]').click();
    await page.waitForTimeout(250);
    const savedAt = await page.evaluate(() => JSON.parse(localStorage.getItem('yunshang_m1_save_v1') || '{}').lastSavedAt ?? 0);
    assert(savedAt > 0, '存档已写入 localStorage');

    // ---------- 9. 刷新恢复存档（含装备持久化）
    await page.reload({ waitUntil: 'load' });
    await retry(() => page.locator('#title-screen').isVisible(), { label: 'title after reload' });
    const saveBtn = page.locator('[data-act="resume-save"]');
    assert(await saveBtn.isVisible(), '刷新后标题屏显示继续存档');
    const saveBtnText = await saveBtn.textContent();
    assert(saveBtnText.includes('江天') && saveBtnText.includes('第 2 日') && saveBtnText.includes('首日已通关'), '存档按钮展示岛主/天数/通关信息');
    await saveBtn.click();
    await retry(async () => (await snap())?.ready === true, { timeout: 15000, label: 'scene ready after reload' });
    await page.waitForTimeout(300);
    assert((await modal()) === null, '读档不弹出教学');
    const sLoad = await state();
    assert(sLoad.day === 2 && sLoad.day1Cleared === true && sLoad.lvbuOwned === true, '读档恢复天数/通关/吕布');
    assert(sLoad.equipment.top === 'eq_coat' && sLoad.equipment.bottom === 'eq_pants' && sLoad.equipment.hat === 'eq_hat' && sLoad.equipment.trinket === 'eq_pendant', '读档恢复全身装备');
    assert(sLoad.buildings.length === 3, '读档恢复三座建筑');
    assert((await playerMaxHp()) === 172, '读档后岛主生命上限仍为 172');
    const hudTopAfterLoad = await page.evaluate(() => document.querySelector('#hud-chips [data-equipped-top]')?.getAttribute('data-equipped-top'));
    assert(hudTopAfterLoad === 'eq_coat', '读档后 HUD 衣装条仍为云棉外套');
    await key('k');
    await waitModal('equip');
    await page.waitForTimeout(200);
    const eLoaded = await equipInfo();
    assert(eLoaded.top === 'eq_coat' && eLoaded.paper !== e0.paper, '读档后纸娃娃按已穿戴衣装重绘');
    await page.keyboard.press('Escape');
    await retry(async () => (await modal()) === null, { label: 'equip closed after load' });
    pass('刷新页面 → 继续存档：天数/吕布/建筑/全身装备/立绘/HUD 全部恢复');

    const savedState = await ctx.storageState();

    await ctx.close();

    // ============================================================ 移动端（触屏）
    const mctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 2,
      storageState: savedState,
      userAgent:
        'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
    });
    const mpage = await mctx.newPage();
    attachMonitors(mpage, 'mobile');
    await mpage.goto(`${URL}&touch=1`, { waitUntil: 'load' });
    await retry(() => mpage.locator('#title-screen').isVisible(), { label: 'mobile title' });
    assert(await mpage.locator('[data-act="resume-save"]').isVisible(), '移动端标题屏有继续存档（共享存档）');
    await mpage.locator('[data-act="resume-save"]').click();
    await retry(async () => (await mpage.evaluate(() => window.__yunshang?.getSnapshot()?.ready === true)), { timeout: 15000, label: 'mobile scene ready' });
    await mpage.waitForTimeout(400);
    assert(await mpage.locator('#game-screen').evaluate((el) => el.classList.contains('touch-device')), '触屏模式添加 touch-device 类');
    assert(await mpage.locator('#touch-layer').isVisible(), '触屏控件层显示');
    assert(await mpage.locator('#touch-stick').isVisible(), '虚拟摇杆可见');
    for (const t of ['attack', 'skill', 'ult', 'dodge', 'lock', 'switch', 'interact', 'parry']) {
      assert(await mpage.locator(`[data-touch="${t}"]`).isVisible(), `触屏按钮 ${t} 可见`);
    }
    await mpage.screenshot({ path: path.join(SHOTS, '13-mobile.png') });
    // 摇杆模拟：手指向右拖动应使岛主右移
    const before = await mpage.evaluate(() => {
      const s = window.__yunshang.getSnapshot();
      return s.actors.find((a) => a.kind === 'player').x;
    });
    await mpage.evaluate(() => {
      const stick = document.querySelector('#touch-stick');
      const r = stick.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const mk = (type, x, y) => new PointerEvent(type, { pointerId: 21, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true });
      stick.dispatchEvent(mk('pointerdown', cx, cy));
      stick.dispatchEvent(mk('pointermove', cx + 48, cy));
      window.__testStick = { stick, mk, cx, cy };
    });
    await mpage.waitForTimeout(650);
    await mpage.evaluate(() => {
      const { stick, mk, cx, cy } = window.__testStick;
      stick.dispatchEvent(mk('pointerup', cx + 48, cy));
      delete window.__testStick;
    });
    const after = await mpage.evaluate(() => {
      const s = window.__yunshang.getSnapshot();
      return s.actors.find((a) => a.kind === 'player').x;
    });
    assert(Math.abs(after - before) > 4, `虚拟摇杆驱动岛主移动（x ${before.toFixed(1)} → ${after.toFixed(1)}）`);
    pass('移动端：触屏控件显示，虚拟摇杆可驱动角色移动');

    // 触屏按钮触发普攻 / 技能 / 大招 / 闪避 / 切换 / 锁定 / 弹反
    for (const t of ['attack', 'skill', 'ult', 'dodge', 'lock', 'switch', 'lock', 'parry']) {
      await mpage.locator(`[data-touch="${t}"]`).dispatchEvent('pointerdown', { pointerId: 31, pointerType: 'touch' });
      await mpage.waitForTimeout(80);
      await mpage.locator(`[data-touch="${t}"]`).dispatchEvent('pointerup', { pointerId: 31, pointerType: 'touch' });
      await mpage.waitForTimeout(80);
    }
    const mSnap = await mpage.evaluate(() => window.__yunshang.getSnapshot());
    assert(mSnap.ready === true && mSnap.actors.length >= 2, '触屏操作后场景正常');
    pass('移动端：攻击/技能/大招/闪避/锁定/切换/弹反按钮均可触发');

    // 移动端衣装间：单列布局仍能换装
    await mpage.locator('#actionbar [data-act="open-equip"]').click();
    await retry(async () => (await mpage.evaluate(() => window.__yunshang.getUi().modal)) === 'equip', { label: 'mobile equip modal' });
    await mpage.waitForTimeout(200);
    await mpage.screenshot({ path: path.join(SHOTS, '14-mobile-equip.png') });
    assert(await mpage.locator('canvas[data-paperdoll]').isVisible(), '移动端衣装间立绘可见');
    await mpage.evaluate(() => {
      const doc = document.querySelector('#modal-root .modal');
      const rect = doc.getBoundingClientRect();
      if (rect.width > window.innerWidth + 1) throw new Error('equip modal overflows viewport');
    });
    const mChip = await mpage.evaluate(() => document.querySelector('#hud-chips [data-equipped-top]')?.getAttribute('data-equipped-top'));
    assert(mChip === 'eq_coat', '移动端 HUD 衣装条与存档一致');
    pass('移动端衣装间：布局不溢出，立绘与衣装条正常');

    // 移动端钓鱼大面板：抛竿 → 咬钩 → 提竿 → 按住收线 → 抄网 → 控件恢复
    await mpage.keyboard.press('Escape');
    await retry(async () => (await mpage.evaluate(() => window.__yunshang.getUi().modal)) === null, { label: 'mobile equip closed' });
    const waitFishPhase = async (phase, label) => {
      let last = '';
      for (let i = 0; i < 120; i += 1) {
        last = await mpage.evaluate(() => window.__yunshang.getSnapshot()?.fishing?.phase ?? '');
        if (last === phase) return;
        await mpage.waitForTimeout(50);
      }
      throw new Error(`等待钓鱼阶段 ${phase} 超时（当前 ${last}，${label}）`);
    };
    const castsBefore = (await mpage.evaluate(() => window.__yunshang.getState())).casts;
    assert(!(await mpage.locator('#fish-panel').isVisible()), '未抛竿时钓鱼面板隐藏');
    await mpage.locator('#actionbar [data-act="cast"]').click();
    await waitFishPhase('waiting', '抛竿后');
    await retry(async () => mpage.locator('#fish-panel').isVisible(), { label: 'fish panel visible' });
    const fpPhase = () => mpage.locator('#fish-panel').getAttribute('data-phase');
    const fpBtn = mpage.locator('#fish-panel [data-fp="btn"]');
    const fpNet = mpage.locator('#fish-panel [data-fp="net"]');
    assert((await fpPhase()) === 'waiting', '等待咬钩：面板 data-phase=waiting');
    assert((await fpBtn.textContent()).includes('等待咬钩') && (await fpBtn.isDisabled()), '等待咬钩：大按钮禁用并提示等待');
    assert(await mpage.locator('#game-screen').evaluate((el) => el.classList.contains('fishing-mode')), '钓鱼中进入 fishing-mode');
    assert(!(await mpage.locator('#touch-stick').isVisible()), '钓鱼中隐藏虚拟摇杆');
    assert(!(await mpage.locator('.touch-buttons').isVisible()), '钓鱼中隐藏战斗按钮');

    await mpage.evaluate(() => window.__yunshang.debug.forceBiteNow());
    await waitFishPhase('bite', '咬钩');
    await retry(async () => (await fpBtn.textContent())?.includes('提竿'), { label: 'bite button text' });
    assert((await fpPhase()) === 'bite' && !(await fpBtn.isDisabled()), '咬钩：面板切换提竿按钮且可点');
    const fpBox = await fpBtn.boundingBox();
    assert(!!fpBox && fpBox.height >= 50 && fpBox.width >= 140, `提竿按钮为大热区（${fpBox ? `${Math.round(fpBox.width)}×${Math.round(fpBox.height)}` : '不可见'}）`);

    await fpBtn.dispatchEvent('pointerdown', { pointerId: 51, pointerType: 'touch', bubbles: true, cancelable: true });
    await waitFishPhase('tension', '提竿后');
    await retry(async () => (await fpPhase()) === 'tension', { label: 'panel tension' });
    assert(await mpage.locator('#fish-panel [data-fp="track"]').isVisible(), '收线阶段显示张力轨道');
    assert(!(await fpNet.isVisible()), '进度不足 65% 时抄网按钮隐藏');
    await mpage.waitForTimeout(140);
    await mpage.screenshot({ path: path.join(SHOTS, '15-mobile-fishing.png') });

    const holdBox = await fpBtn.boundingBox();
    const hcx = holdBox.x + holdBox.width / 2;
    const hcy = holdBox.y + holdBox.height / 2;
    const beforeHold = await mpage.evaluate(() => {
      const f = window.__yunshang.getSnapshot().fishing;
      return { marker: f.marker, hold: f.hold, phase: f.phase };
    });
    await mpage.mouse.move(hcx, hcy);
    await mpage.mouse.down();
    await mpage.waitForTimeout(280);
    const duringHold = await mpage.evaluate(() => {
      const f = window.__yunshang.getSnapshot().fishing;
      return { marker: f.marker, hold: f.hold, phase: f.phase, btnHold: document.querySelector('#fish-panel [data-fp="btn"]').classList.contains('holding') };
    });
    await mpage.mouse.up();
    await mpage.waitForTimeout(140);
    const afterHold = await mpage.evaluate(() => {
      const f = window.__yunshang.getSnapshot().fishing;
      return { hold: f.hold, btnHold: document.querySelector('#fish-panel [data-fp="btn"]').classList.contains('holding') };
    });
    assert(duringHold.phase === 'tension' && duringHold.hold === true && duringHold.btnHold === true, '按住收线按钮：进入收线状态且按钮高亮');
    assert(duringHold.marker > beforeHold.marker + 0.05, `按住收线时指针上升（${beforeHold.marker.toFixed(2)} → ${duringHold.marker.toFixed(2)}）`);
    assert(afterHold.hold === false && afterHold.btnHold === false, '松开收线按钮后退出收线状态');
    pass('移动端钓鱼：抛竿→等待→咬钩→提竿→按住收线（大按钮热区可操作）');

    await mpage.evaluate(() => window.__yunshang.debug.setTensionProgress(0.7));
    await retry(async () => fpNet.isVisible(), { label: 'net button visible' });
    await mpage.waitForTimeout(100);
    await mpage.screenshot({ path: path.join(SHOTS, '16-mobile-fishing-net.png') });
    await fpNet.dispatchEvent('pointerdown', { pointerId: 52, pointerType: 'touch', bubbles: true, cancelable: true });
    await waitFishPhase('idle', '抄网后');
    await retry(async () => !(await mpage.locator('#fish-panel').isVisible()), { label: 'fish panel hidden' });
    await mpage.waitForTimeout(160);
    assert(!(await mpage.locator('#game-screen').evaluate((el) => el.classList.contains('fishing-mode'))), '钓获后退出 fishing-mode');
    assert(await mpage.locator('#touch-stick').isVisible(), '钓获后虚拟摇杆恢复显示');
    for (const t of ['attack', 'skill', 'ult', 'dodge']) {
      assert(await mpage.locator(`[data-touch="${t}"]`).isVisible(), `钓获后触屏按钮 ${t} 恢复显示`);
    }
    const castsAfter = (await mpage.evaluate(() => window.__yunshang.getState())).casts;
    assert(castsAfter === castsBefore + 1, `抄网收鱼计入垂钓次数（${castsBefore} → ${castsAfter}）`);
    pass('移动端钓鱼：进度 ≥65% 出现「抄网！」按钮，一键收鱼后触屏控件恢复');

    await mctx.close();

    // ============================================================ 总结
    assert(dialogs.length === 0, `全程零系统弹窗（收到：${dialogs.join(' | ')}）`);
    assert(errors.length === 0, `全程零页面/控制台错误（收到：${errors.join(' | ')}）`);
    console.log(`\n无头静音 E2E 全部通过：${steps.length} 步，系统弹窗 0，页面错误 0`);
  } catch (err) {
    console.error('\nE2E 失败：', err?.message || err);
    if (desktop) {
      try {
        await desktop.screenshot({ path: path.join(SHOTS, '99-failure.png') });
      } catch {
        // ignore
      }
    }
    if (errors.length) console.error('页面错误：\n' + errors.join('\n'));
    if (dialogs.length) console.error('系统弹窗：\n' + dialogs.join('\n'));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
