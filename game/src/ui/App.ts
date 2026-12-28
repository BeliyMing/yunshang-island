import Phaser from 'phaser';
import { sfx } from '../game/audio';
import { setGameApi, type GameApi } from '../game/bridge';
import {
  makeEventMessage,
  makePoolMessage,
  type ChannelContext,
  type ChannelMessage,
  type ChannelEvent,
} from '../game/channel';
import {
  BUILDINGS,
  BUILDING_ORDER,
  CLOUDS,
  CLOUD_TYPES,
  DAY_DURATION,
  EQUIPMENT,
  EQUIP_SLOTS,
  ITEMS,
  M1_VERSION,
  QUALITIES,
  SHOP_BUY_LIST,
  TALENTS,
  TRAITS,
  isEquipId,
  isEquipSlot,
} from '../game/data';
import { goldGuaranteeNeed, shouldGuaranteeGold } from '../game/fishing';
import { useClayTheme } from '../game/clay';
import { GameScene } from '../game/GameScene';
import {
  addItem,
  buildCostFor,
  canAfford,
  copyCooldownLeft,
  copyItemStack,
  countBuildings,
  countItem,
  createDraft,
  createRunState,
  equipHpBonus,
  equipItem,
  equippedInSlot,
  formatClock,
  getPhase,
  getPhaseLabel,
  getWaveSpec,
  hasBuilding,
  listStacks,
  parseStackKey,
  rerollDraft,
  sellPrice,
  unequipSlot,
} from '../game/logic';
import { drawEquipmentIcon, drawPlayerPixels } from '../game/outfits';
import { rngFrom } from '../game/rng';
import {
  clearDraft,
  loadDraft,
  loadRun,
  saveDraft,
  saveRun,
} from '../game/save';
import type {
  BuildingType,
  Draft,
  EquipId,
  EquipSlot,
  ItemId,
  RunState,
  TalentDef,
  TraitDef,
} from '../game/types';

type AppScreen = 'title' | 'draw' | 'game';
type ModalKind =
  | 'tutorial'
  | 'equip'
  | 'copy'
  | 'trade'
  | 'bag'
  | 'fate'
  | 'core'
  | 'day-summary'
  | 'menu';

const NAME_KEY = 'yunshang_m1_name_v1';
const MUTED_KEY = 'yunshang_m1_muted_v1';

function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`[app] missing element #${id}`);
  return el as T;
}

function esc(value: unknown): string {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function shortItemName(id: ItemId): string {
  const map: Partial<Record<ItemId, string>> = {
    wood: '木料',
    stone: '石料',
    clay: '黏土',
    water: '清水',
    fish: '云海鱼',
    brick: '砖块',
    soup: '鱼汤',
    shell: '彩贝',
    candy: '云华糖',
    crystal: '空晶',
  };
  return map[id] ?? ITEMS[id].name;
}

function formatSeconds(ms: number): string {
  return `${Math.max(0, Math.ceil(ms / 1000))}`;
}

const HELP_ITEMS: { keys: string[]; title: string; text: string }[] = [
  { keys: ['W', 'A', 'S', 'D'], title: '移动', text: '方向键同样可用；当前领队自动避开建筑与岛心。' },
  { keys: ['F'], title: '抛竿', text: '白天按 F 向最近的云团抛竿，也可以直接点击天空中的云团。' },
  { keys: ['按住左键', 'Space'], title: '收线', text: '咬钩时点击 / 按 Space 提竿；张力阶段按住收线，把指针稳在绿区，进度 ≥65% 按 Space 抄网。完美收线品质更高。手机端：底部大面板一键提竿，按住「收线」按钮即可。' },
  { keys: ['左键'], title: '普攻', text: '三段连击，自动瞄准锁定目标或附近猪人。' },
  { keys: ['右键'], title: '技能', text: '范围技能，冷却好了就放；建造模式下右键是取消建造。' },
  { keys: ['R'], title: '大招', text: '终极技能（冷却 18–20 秒）；吕布 AI 在敌人 ≥2 时也会释放。' },
  { keys: ['Q'], title: '锁定', text: '轮流锁定猪人，普攻与技能自动转向锁定目标。' },
  { keys: ['Shift'], title: '弹反', text: '按住减伤 50%；在猪人命中瞬间按下触发完美弹反：眩晕 1.8 秒并获得 4 秒 +15% 增伤。钓鱼中不能格挡。' },
  { keys: ['Space'], title: '闪避', text: '白天非钓鱼状态冲刺并短暂无敌（0.32 秒），可以取消后摇。' },
  { keys: ['Tab'], title: '切换领队', text: '岛主与吕布互换领队；一人重伤时自动切换，另一人继续作战。' },
  { keys: ['E'], title: '岛心互动', text: '靠近岛心小屋或直接点击小屋：休息到夜晚、睡觉进入次日。' },
  { keys: ['B', '1–4'], title: '建造', text: '打开建造栏，1–4 选择钓台 / 厨房 / 仓库 / 箭塔，点击岛上绿色空地放置；右键或 Esc 取消。' },
  { keys: ['M'], title: '移动建筑', text: '进入布局模式后点击已建好的建筑，再点岛上空地即可搬家；不消耗材料。右键回退 / Esc 取消。' },
  { keys: ['K'], title: '衣装间', text: '更换上装 / 下装 / 帽饰 / 饰品：纸娃娃立绘、部位槽位图标、HUD 衣装条与岛上外观同步更新，并改变生命上限。' },
  { keys: ['C'], title: '复印台', text: '仅【无限复制】天赋可用：复制资源/食物/钓竿，数量翻倍、品质降 1 档；M1 冷却 90 秒。' },
  { keys: ['T', 'I', 'N'], title: '交易 / 背包 / 命盘', text: 'T 码头交易，I 查看背包与装备，N 查看天赋、特质与统计。' },
  { keys: ['1', 'Esc'], title: '鱼汤与菜单', text: '1 喝鱼汤恢复 45 点生命；Esc 关闭弹窗 / 取消建造 / 打开菜单。触屏：左侧摇杆移动，右侧按钮战斗；钓鱼时底部弹出大面板，依次点「提竿」、按住「收线」、≥65% 点「抄网」。' },
];

export class App {
  private screen: AppScreen = 'title';
  private draft: Draft | null = null;
  private state: RunState | null = null;
  private scene: GameScene | null = null;
  private game: Phaser.Game | null = null;
  private sceneReady = false;
  private canvasObserver: ResizeObserver | null = null;
  private pendingTutorial = false;

  private modalKind: ModalKind | null = null;
  private selectedEquipSlot: EquipSlot = 'top';

  private buildActive = false;
  private buildSelected: BuildingType | null = null;
  private moveActive = false;

  private touchMode = false;

  private channelMessages: ChannelMessage[] = [];
  private channelNextId = 1;
  private channelPoolTimer = 18;
  private channelLastPoolText = '';

  private hudCache = new Map<string, string>();
  private tickTimer: number | null = null;
  private hintTimer: number | null = null;
  private fishRaf: number | null = null;
  private audioUnlocked = false;

  constructor() {
    this.touchMode = this.detectTouchMode();
    this.initAudioPreference();
    this.bindGlobalEvents();
    this.bindFishPanel();
    this.layoutTouchOverlays();
    window.addEventListener('resize', () => this.layoutTouchOverlays());
    window.addEventListener('orientationchange', () => this.layoutTouchOverlays());
    this.initTitle();
    this.installDebugApi();
    this.tickTimer = window.setInterval(() => this.onTick(), 250);
  }

  // ================================================================ boot / misc

  private detectTouchMode(): boolean {
    const params = new URLSearchParams(window.location.search);
    const touchParam = params.get('touch');
    if (touchParam === '1') return true;
    if (touchParam === '0') return false;
    try {
      return window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
    } catch {
      return false;
    }
  }

  private initAudioPreference(): void {
    let muted = false;
    try {
      if (window.location.search.includes('mute=1')) muted = true;
      else muted = window.localStorage.getItem(MUTED_KEY) === '1';
    } catch {
      muted = false;
    }
    sfx.setMuted(muted);
  }

  private installDebugApi(): void {
    const w = window as unknown as { __yunshang?: unknown };
    w.__yunshang = {
      getState: () => this.state,
      getSnapshot: () => (this.sceneReady && this.scene ? this.scene.getSnapshot() : null),
      getScene: () => this.scene,
      getUi: () => ({
        screen: this.screen,
        modal: this.modalKind,
        buildActive: this.buildActive,
        buildSelected: this.buildSelected,
        moveActive: this.moveActive,
        selectedEquipSlot: this.selectedEquipSlot,
        sceneReady: this.sceneReady,
        touchMode: this.touchMode,
      }),
      debug: {
        grant: (items: Partial<Record<ItemId, number>>, quality = 1) => {
          this.scene?.debugGrant(items, quality);
          this.updateHud();
          this.updateBuildPaletteAffordability();
          if (this.modalKind) this.renderModal();
        },
        killWave: () => this.scene?.debugKillWave(),
        forceBiteNow: () => this.scene?.debugForceBiteNow(),
        setTensionProgress: (v: number) => this.scene?.debugSetTensionProgress(v),
        setTime: (seconds: number) => this.scene?.debugSetTime(seconds),
        startNight: () => {
          if (this.modalKind) this.closeModal();
          this.scene?.restToNight();
        },
        sleep: () => {
          if (this.modalKind) this.closeModal();
          const ok = this.scene?.sleepToNextDay() ?? false;
          this.updateHud();
          return ok;
        },
        equip: (id: EquipId) => this.debugEquip(id),
        setCoreHp: (hp: number) => {
          if (!this.state) return;
          this.state.coreHp = clamp(hp, 0, this.state.coreMaxHp);
          this.updateHud();
        },
        openModal: (kind: ModalKind) => this.openModal(kind),
        closeModal: () => this.closeModal(),
      },
    };
  }

  private debugEquip(id: EquipId) {
    if (!this.state) return null;
    const res = equipItem(this.state, id);
    if (res.ok) {
      this.scene?.applyEquipmentChange();
      saveRun(this.state);
      this.updateHud();
      if (this.modalKind) this.renderModal();
    }
    return res;
  }

  private onTick(): void {
    if (this.screen !== 'game' || !this.state) return;
    this.updateHud();
    if (this.modalKind === 'copy') this.refreshModalTimers();
    if (!this.modalKind) {
      this.channelPoolTimer -= 0.25;
      if (this.channelPoolTimer <= 0) {
        this.pushPoolMessage(false);
        this.channelPoolTimer = 15 + Math.random() * 25;
      }
    }
  }

  private onFirstGesture = (): void => {
    if (this.audioUnlocked) return;
    this.audioUnlocked = true;
    sfx.unlock();
  };

  // Phaser 只在 window resize 时刷新 canvasBounds；HUD 文本换行、建造栏显隐等
  // 布局位移会让缓存坐标过期，导致玩家点击位置整体偏移。指针事件前主动同步。
  private syncCanvasBounds = (): void => {
    if (!this.scene || !this.sceneReady) return;
    try {
      this.scene.scale.updateBounds();
    } catch {
      // ignore
    }
  };

  // ================================================================ title

  private initTitle(): void {
    const input = byId<HTMLInputElement>('name-input');
    try {
      const saved = window.localStorage.getItem(NAME_KEY);
      if (saved) input.value = saved;
    } catch {
      // ignore storage failures
    }
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        this.startNewGame();
      }
    });
    this.refreshTitleContinues();
  }

  private refreshTitleContinues(): void {
    const wrap = byId('title-continues');
    wrap.innerHTML = '';
    const draft = loadDraft();
    if (draft) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-cyan';
      btn.dataset.act = 'resume-draft';
      btn.innerHTML = `继续抽签 · ${esc(draft.name)}<small>天赋【${esc(TALENTS[draft.talent].name)}】 · 岛心【${esc(TRAITS[draft.trait].name)}】</small>`;
      wrap.appendChild(btn);
    }
    const run = loadRun();
    if (run) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-primary';
      btn.dataset.act = 'resume-save';
      const phase = getPhaseLabel(getPhase(run.time));
      btn.innerHTML = `继续存档 · ${esc(run.name)} · 第 ${run.day} 日<small>天赋【${esc(TALENTS[run.talent].name)}】 · ${phase}${run.day1Cleared ? ' · 首日已通关' : ''}</small>`;
      wrap.appendChild(btn);
    }
    const versionEl = document.querySelector<HTMLElement>('.title-notes span:last-child');
    if (versionEl) versionEl.textContent = `M1 验收版 ${M1_VERSION.replace('M1 灰盒原型 ', '')}`;
  }

  private showScreen(name: AppScreen): void {
    this.screen = name;
    byId('title-screen').classList.toggle('hidden', name !== 'title');
    byId('draw-screen').classList.toggle('hidden', name !== 'draw');
    byId('game-screen').classList.toggle('hidden', name !== 'game');
    if (name !== 'game') {
      this.closeModal(true);
      byId('sidebar').classList.remove('open');
    }
  }

  private startNewGame(): void {
    const input = byId<HTMLInputElement>('name-input');
    const raw = input.value.trim().slice(0, 12);
    try {
      if (raw) window.localStorage.setItem(NAME_KEY, raw);
    } catch {
      // ignore
    }
    this.draft = createDraft(raw);
    saveDraft(this.draft);
    this.showDraw(false);
    sfx.play('click');
  }

  private resumeDraft(): void {
    const draft = loadDraft();
    if (!draft) {
      this.toast('没有找到未完成的抽签草稿', 'info');
      this.refreshTitleContinues();
      return;
    }
    this.draft = draft;
    this.showDraw(false);
  }

  private resumeSave(): void {
    const run = loadRun();
    if (!run) {
      this.toast('没有找到存档', 'info');
      this.refreshTitleContinues();
      return;
    }
    this.startGame(run, false);
  }

  private showDraw(animate: boolean): void {
    this.showScreen('draw');
    this.renderDraft(animate);
  }

  private renderDraft(animate: boolean): void {
    const draft = this.draft;
    if (!draft) return;
    const talentDef = TALENTS[draft.talent];
    const traitDef = TRAITS[draft.trait];
    const talentCard = byId('draw-talent-card');
    talentCard.style.setProperty('--rc', talentDef.color);
    talentCard.innerHTML = this.drawCardHtml(talentDef, '本命天赋');
    const traitCard = byId('draw-trait-card');
    traitCard.style.setProperty('--rc', traitDef.color);
    traitCard.innerHTML = this.drawCardHtml(traitDef, '岛心特质');
    if (animate) {
      for (const card of [talentCard, traitCard]) {
        card.classList.remove('pop');
        void card.offsetWidth;
        card.classList.add('pop');
      }
    }
    byId('draw-title').textContent = draft.easterEgg
      ? `云海认出了「${draft.name}」…`
      : `「${draft.name}」，云海正在回应你的名字…`;
    const sub = byId('draw-sub');
    sub.textContent =
      '每位岛主随机获得 1 个本命天赋与 1 个岛心特质。正式版共有 36 种天赋、8 种岛心特质；M1 灰盒开放 3 天赋 × 2 特质。';

    const pills: string[] = [
      `<span class="id-pill">岛主「${esc(draft.name)}」</span>`,
      `<span class="id-pill">编号 #${esc(draft.playerId)}</span>`,
    ];
    if (draft.easterEgg) pills.push('<span class="id-pill fate">命运已定 · 不可重抽</span>');
    else if (draft.rerollCount > 0) pills.push('<span class="id-pill">免费重抽已使用</span>');
    else pills.push('<span class="id-pill">还有 1 次免费重抽</span>');
    byId('draw-identity').innerHTML = pills.join('');

    const rerollBtn = byId<HTMLButtonElement>('btn-reroll');
    const blocked = draft.easterEgg || draft.rerollCount >= 1;
    rerollBtn.disabled = blocked;
    rerollBtn.textContent = draft.easterEgg
      ? '命运已定（不可重抽）'
      : draft.rerollCount >= 1
        ? '重抽已用（本局 1 次）'
        : '免费重抽（1 次）';
  }

  private drawCardHtml(def: TalentDef | TraitDef, kind: string): string {
    const rarity = 'rarity' in def ? `<span class="card-rarity">${esc(def.rarity)}</span>` : '';
    const note =
      'prototypeNote' in def && def.prototypeNote
        ? `<p class="card-note">${esc(def.prototypeNote)}</p>`
        : '';
    return `
      ${rarity}
      <span class="card-kind">${esc(kind)}</span>
      <div class="card-head">
        <div class="card-glyph">${esc(def.glyph)}</div>
        <div>
          <h3>${esc(def.name)}</h3>
        </div>
      </div>
      <p class="card-tagline">「${esc(def.tagline)}」</p>
      <p class="card-desc">${esc(def.desc)}</p>
      <div class="card-highlights">${def.highlights.map((h) => `<span>${esc(h)}</span>`).join('')}</div>
      ${note}
    `;
  }

  private rerollAction(): void {
    if (!this.draft) return;
    if (this.draft.easterEgg) {
      this.toast('命运已定，无法重抽', 'info');
      return;
    }
    if (this.draft.rerollCount >= 1) {
      this.toast('免费重抽已经用过了', 'info');
      return;
    }
    this.draft = rerollDraft(this.draft);
    saveDraft(this.draft);
    this.renderDraft(true);
    sfx.play('click');
  }

  private confirmDraft(): void {
    if (!this.draft) return;
    const run = createRunState(this.draft);
    saveRun(run);
    clearDraft();
    this.draft = null;
    sfx.play('join');
    this.startGame(run, true);
  }

  private backToTitleFromDraw(): void {
    this.showScreen('title');
    this.refreshTitleContinues();
  }

  // ================================================================ game boot

  private startGame(state: RunState, showTutorial: boolean): void {
    this.state = state;
    this.scene = null;
    this.sceneReady = false;
    this.pendingTutorial = showTutorial;
    this.modalKind = null;
    this.selectedEquipSlot = 'top';
    this.buildActive = false;
    this.buildSelected = null;
    this.moveActive = false;
    this.hudCache.clear();
    const root = byId('modal-root');
    root.classList.add('hidden');
    root.setAttribute('aria-hidden', 'true');
    root.innerHTML = '';

    this.showScreen('game');
    const screenEl = byId('game-screen');
    screenEl.classList.toggle('touch-device', this.touchMode);
    screenEl.classList.remove('fishing-mode');
    const fishPanel = document.getElementById('fish-panel');
    if (fishPanel) {
      fishPanel.classList.add('hidden');
      fishPanel.dataset.phase = 'idle';
    }
    const touchLayer = byId('touch-layer');
    touchLayer.classList.toggle('hidden', !this.touchMode);
    if (this.touchMode) this.setupTouchControls();
    byId('sidebar').classList.remove('open', 'closed');
    byId('build-palette').classList.add('hidden');
    byId('canvas-hint').classList.add('hidden');
    this.startFishingPanelLoop();

    this.initChannels();
    this.renderActionBar();
    this.refreshBuildPalette();
    this.updateHud();

    const api = this.createApi();
    setGameApi(api);
    const parent = byId('game-canvas');
    parent.innerHTML = '';
    this.canvasObserver?.disconnect();
    if (typeof ResizeObserver !== 'undefined') {
      this.canvasObserver = new ResizeObserver(() => {
        if (!this.scene || !this.sceneReady) return;
        try {
          this.scene.scale.refresh();
        } catch {
          // ignore
        }
      });
      this.canvasObserver.observe(parent);
    }
    const clay = useClayTheme();
    this.game = new Phaser.Game({
      type: Phaser.AUTO,
      parent,
      width: 1280,
      height: 720,
      backgroundColor: clay ? '#5ab6ef' : '#2a7fd4',
      pixelArt: !clay,
      roundPixels: !clay,
      scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH,
        width: 1280,
        height: 720,
      },
      render: { antialias: clay, pixelArt: !clay, roundPixels: !clay },
      audio: { noAudio: true },
      scene: [GameScene],
    });
  }

  private handleSceneReady(): void {
    const tryGet = (attempt: number) => {
      if (this.screen !== 'game') return;
      const g = this.game;
      if (!g) {
        if (attempt < 60) window.setTimeout(() => tryGet(attempt + 1), 25);
        return;
      }
      let s: GameScene | null = null;
      try {
        s = g.scene.getScene('GameScene') as GameScene | null;
      } catch {
        s = null;
      }
      if (!s || !s.sys || !s.sys.settings.active) {
        if (attempt < 600) window.setTimeout(() => tryGet(attempt + 1), 50);
        return;
      }
      this.scene = s;
      this.sceneReady = true;
      s.setTouchUi(this.touchMode);
      if (this.buildActive && this.buildSelected) s.setBuildType(this.buildSelected);
      this.updateHud();
      if (this.pendingTutorial) {
        this.pendingTutorial = false;
        this.openModal('tutorial');
      }
    };
    tryGet(0);
  }

  private returnToTitle(): void {
    if (this.state && this.screen === 'game') saveRun(this.state);
    this.closeModal(true);
    this.stopFishingPanelLoop();
    const screenEl = document.getElementById('game-screen');
    if (screenEl) screenEl.classList.remove('fishing-mode');
    const fishPanel = document.getElementById('fish-panel');
    if (fishPanel) fishPanel.classList.add('hidden');
    this.canvasObserver?.disconnect();
    this.canvasObserver = null;
    if (this.game) {
      try {
        this.game.destroy(true);
      } catch {
        // ignore destroy errors
      }
      this.game = null;
    }
    this.scene = null;
    this.sceneReady = false;
    this.state = null;
    this.pendingTutorial = false;
    this.buildActive = false;
    this.buildSelected = null;
    this.moveActive = false;
    this.channelMessages = [];
    setGameApi(null);
    byId('game-canvas').innerHTML = '';
    byId('channel-list').innerHTML = '';
    byId('build-palette').classList.add('hidden');
    byId('canvas-hint').classList.add('hidden');
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    this.showScreen('title');
    this.refreshTitleContinues();
  }

  // ================================================================ GameApi

  private createApi(): GameApi {
    return {
      getState: () => {
        if (!this.state) throw new Error('[app] game state not ready');
        return this.state;
      },
      notifyState: () => this.updateHud(),
      toast: (text, tone) => this.toast(text, tone),
      pushChannel: (event: ChannelEvent) => this.pushChannel(event),
      pushPoolChannel: () => this.pushPoolMessage(false),
      openCoreMenu: () => this.openModal('core'),
      openDaySummary: () => this.openModal('day-summary'),
      onLvBuJoined: () => {
        this.updateHud();
        if (this.modalKind) this.renderModal();
      },
      onDefenseResult: () => this.updateHud(),
      onBuildModeChanged: (active, selected) => {
        this.buildActive = active;
        this.buildSelected = selected ?? (active ? 'dock' : null);
        this.refreshBuildPalette();
        this.refreshActionbarDynamic();
        this.updateBuildPaletteAffordability();
      },
      onMoveModeChanged: (active, movingId) => {
        this.moveActive = active;
        this.refreshActionbarDynamic();
        const hint = byId('canvas-hint');
        if (active) {
          hint.textContent =
            movingId === null
              ? '移动模式：点击要移动的建筑 · 右键 / Esc 取消'
              : '点击岛上空地放下建筑 · 再次点击建筑 / 右键重新选择 · Esc 取消';
          hint.classList.remove('hidden');
        } else if (!this.buildActive) {
          hint.classList.add('hidden');
        }
      },
      onLvBuAutoFish: () => {
        if (this.state) saveRun(this.state);
        this.updateHud();
      },
      requestSave: (silent) => this.requestSave(silent),
      isUiPaused: () => this.modalKind !== null,
      unlockAudio: () => this.onFirstGesture(),
      onSceneReady: () => this.handleSceneReady(),
      onFloatingHint: (text) => this.showCanvasHint(text, 2200),
    };
  }

  private requestSave(silent?: boolean): void {
    if (this.screen !== 'game' || !this.state) return;
    saveRun(this.state);
    if (!silent) this.toast('进度已保存到本机', 'good');
  }

  // ================================================================ toast / hint

  private toast(text: string, tone: 'info' | 'good' | 'warn' | 'bad' = 'info'): void {
    if (!text) return;
    const layer = byId('toast-layer');
    const last = layer.lastElementChild as HTMLElement | null;
    if (last && last.dataset.text === text) return;
    while (layer.children.length >= 4) layer.firstElementChild?.remove();
    const el = document.createElement('div');
    el.className = `toast tone-${tone}`;
    el.dataset.text = text;
    el.textContent = text;
    layer.appendChild(el);
    window.setTimeout(() => {
      el.classList.add('out');
      window.setTimeout(() => el.remove(), 320);
    }, 3000);
  }

  private showCanvasHint(text: string, ms: number): void {
    const hint = byId('canvas-hint');
    hint.textContent = text;
    hint.classList.remove('hidden');
    if (this.hintTimer !== null) window.clearTimeout(this.hintTimer);
    this.hintTimer = window.setTimeout(() => {
      this.hintTimer = null;
      if (!this.buildActive && !this.moveActive) hint.classList.add('hidden');
    }, ms);
  }

  // ================================================================ HUD

  private setHtml(id: string, html: string): void {
    if (this.hudCache.get(id) === html) return;
    this.hudCache.set(id, html);
    byId(id).innerHTML = html;
  }

  private setText(id: string, text: string): void {
    if (this.hudCache.get(id) === text) return;
    this.hudCache.set(id, text);
    byId(id).textContent = text;
  }

  private updateHud(): void {
    const state = this.state;
    if (this.screen !== 'game' || !state) return;
    const snap = this.sceneReady && this.scene ? this.scene.getSnapshot() : null;
    const time = snap?.time ?? state.time;
    const phase = snap?.phase ?? getPhase(time);

    this.setText('hud-day', `第 ${state.day} 日`);
    this.setText('hud-clock', formatClock(time));
    const phaseChip = byId('hud-phase');
    const phaseLabel = getPhaseLabel(phase);
    if (phaseChip.textContent !== phaseLabel) phaseChip.textContent = phaseLabel;
    const phaseClass = `phase-chip phase-${phase}`;
    if (phaseChip.className !== phaseClass) phaseChip.className = phaseClass;
    const fill = byId('phase-fill');
    fill.style.width = `${clamp((time / DAY_DURATION) * 100, 0, 100)}%`;

    this.setText('hud-coins', String(state.coins));

    const coreHp = Math.max(0, Math.round(snap?.core.hp ?? state.coreHp));
    const coreMax = Math.max(1, snap?.core.maxHp ?? state.coreMaxHp);
    const coreRatio = coreHp / coreMax;
    const coreFill = byId('hud-core-fill');
    coreFill.style.width = `${clamp(coreRatio * 100, 0, 100)}%`;
    const coreClass = coreRatio < 0.3 ? 'low' : coreRatio < 0.6 ? 'warn' : '';
    if (coreFill.className !== coreClass) coreFill.className = coreClass;
    this.setText('hud-core-text', `${coreHp}/${coreMax}`);

    // objective
    const enemies = snap?.enemies.length ?? 0;
    const waveActive = snap?.waveActive ?? false;
    let objective = '';
    let danger = false;
    if (phase === 'night' && state.dayWaveCleared) {
      objective = '猪人已被击退！回岛心小屋按 E（或点击小屋）睡觉，进入次日';
    } else if (waveActive || (phase === 'night' && !state.dayWaveCleared)) {
      if (waveActive) {
        objective = `守住岛心！击败猪人（剩余 ${enemies} 只）· Q 锁定 · Shift 弹反 · RMB 技能 · R 大招`;
        danger = true;
      } else {
        objective = '夜幕降临，猪人即将来袭…';
        danger = true;
      }
    } else if (!state.lvbuOwned) {
      const need = goldGuaranteeNeed(state.talent);
      if (shouldGuaranteeGold(state)) {
        objective = `下一竿触发金云保底（第 ${need} 竿）！点击云团抛竿，或按 F`;
      } else {
        objective = `点击云团抛竿（或按 F）· 金云保底第 ${need} 竿 · 目标：钓上英灵吕布`;
      }
    } else if (!state.day1Cleared) {
      objective = '建钓台 / 厨房 / 箭塔（B 建造），回岛心按 E 休息到夜晚，守住猪人夜袭即可通关首日';
    } else {
      objective = `首日已通关 · 自由经营：钓鱼、扩建、换装（K 衣装间）· 第 ${state.day} 日`;
    }
    const objEl = byId('hud-objective');
    if (objEl.textContent !== objective) objEl.textContent = objective;
    const objClass = danger ? 'hud-objective danger' : 'hud-objective';
    if (objEl.className !== objClass) objEl.className = objClass;

    // chips
    const talent = TALENTS[state.talent];
    const trait = TRAITS[state.trait];
    const topId = equippedInSlot(state, 'top');
    const hatId = equippedInSlot(state, 'hat');
    const topName = topId ? EQUIPMENT[topId].name : '未穿戴';
    const chipParts: string[] = [
      `<span class="chip chip-talent" title="${esc(talent.desc)}">${esc(talent.glyph)} ${esc(talent.name)}</span>`,
      `<span class="chip chip-trait" title="${esc(trait.desc)}">${esc(trait.glyph)} ${esc(trait.name)}</span>`,
      `<button type="button" class="chip chip-equip" data-act="open-equip" data-equipped-top="${topId ?? ''}" title="打开衣装间（K）">衣装 · 上装：${esc(topName)}${hatId ? ` · ${esc(EQUIPMENT[hatId].name)}` : ''}</button>`,
    ];
    if (state.lvbuOwned) chipParts.push('<span class="chip chip-gold">英灵 吕布在阵</span>');
    if (waveActive) chipParts.push(`<span class="chip chip-danger">猪人 ×${enemies}</span>`);
    this.setHtml('hud-chips', chipParts.join(''));

    // actors hp
    if (snap) {
      const actorHtml = snap.actors
        .map((a) => {
          const pct = a.maxHp > 0 ? clamp((a.hp / a.maxHp) * 100, 0, 100) : 0;
          const cls = [
            'hp-pill',
            a.kind,
            a.isLeader ? 'active' : '',
            a.alive ? '' : 'dead',
          ]
            .filter(Boolean)
            .join(' ');
          return `<span class="${cls}" title="${a.kind === 'lvbu' ? '吕布' : '岛主'}${a.isLeader ? '（当前领队）' : ''}">${a.kind === 'lvbu' ? '吕布' : '岛主'} ${a.hp}/${a.maxHp}<span class="mini-bar"><span class="mini-fill" style="width:${pct.toFixed(1)}%"></span></span></span>`;
        })
        .join('');
      this.setHtml('hud-hp', actorHtml);
    } else {
      const pBonus = equipHpBonus(state.equipment);
      this.setHtml(
        'hud-hp',
        `<span class="hp-pill active">岛主 ${120 + pBonus}/${120 + pBonus}</span>`,
      );
    }

    // resources
    const resIds: ItemId[] = ['wood', 'stone', 'clay', 'water', 'fish'];
    if (countItem(state.inventory, 'brick') > 0) resIds.push('brick');
    resIds.push('soup', 'shell', 'candy', 'crystal');
    const resHtml = resIds
      .map((id) => {
        const def = ITEMS[id];
        const count = countItem(state.inventory, id);
        return `<span class="res-chip ${count === 0 ? 'empty' : ''}" title="${esc(def.name)}：${esc(def.desc)}"><span class="res-glyph" style="--res-color:${def.color}">${esc(def.glyph)}</span><span class="res-num">${count}</span>${esc(shortItemName(id))}</span>`;
      })
      .join('');
    this.setHtml('hud-resources', resHtml);

    this.refreshActionbarDynamic();
    this.updateBuildPaletteAffordability();
  }

  // ================================================================ action bar / build palette

  private renderActionBar(): void {
    const state = this.state;
    if (!state) return;
    const bar = byId('actionbar');
    const copyBtn =
      state.talent === 'copy'
        ? `<button type="button" class="abtn" data-act="open-copy"><span class="ab-glyph" style="--ab-color:#ffc94a">印</span>复印台<span class="kbd">C</span></button>`
        : '';
    bar.innerHTML = `
      <button type="button" class="abtn" data-act="cast"><span class="ab-glyph" style="--ab-color:#5cd6ff">钓</span>抛竿<span class="kbd">F</span></button>
      <button type="button" class="abtn" data-act="toggle-build"><span class="ab-glyph" style="--ab-color:#ffb15c">建</span>建造<span class="kbd">B</span></button>
      <button type="button" class="abtn" data-act="toggle-move"><span class="ab-glyph" style="--ab-color:#7bd88f">移</span>移动<span class="kbd">M</span></button>
      <button type="button" class="abtn" data-act="open-equip"><span class="ab-glyph" style="--ab-color:#ff8fd0">衣</span>衣装<span class="kbd">K</span></button>
      ${copyBtn}
      <button type="button" class="abtn" data-act="open-trade"><span class="ab-glyph" style="--ab-color:#ffcf5c">商</span>交易<span class="kbd">T</span></button>
      <button type="button" class="abtn" data-act="open-bag"><span class="ab-glyph" style="--ab-color:#c98e4f">包</span>背包<span class="kbd">I</span></button>
      <button type="button" class="abtn" data-act="open-fate"><span class="ab-glyph" style="--ab-color:#b18cff">命</span>命盘<span class="kbd">N</span></button>
      <button type="button" class="abtn" data-act="eat-soup"><span class="ab-glyph" style="--ab-color:#ffd166">汤</span>鱼汤<span class="ab-count" data-soup-count>×0</span><span class="kbd">1</span></button>
      <button type="button" class="abtn abtn-save" data-act="save-now"><span class="ab-glyph" style="--ab-color:#6fdd74">存</span>存档</button>
      <button type="button" class="abtn abtn-key" data-act="open-tutorial"><span class="ab-glyph" style="--ab-color:#7c8aa5">?</span>操作</button>
      <button type="button" class="abtn" data-act="open-menu"><span class="ab-glyph" style="--ab-color:#22304d">菜</span>菜单<span class="kbd">Esc</span></button>
    `;
  }

  private refreshActionbarDynamic(): void {
    if (!this.state) return;
    const soupCount = byId('actionbar').querySelector<HTMLElement>('[data-soup-count]');
    if (soupCount) soupCount.textContent = `×${countItem(this.state.inventory, 'soup')}`;
    const buildBtn = byId('actionbar').querySelector<HTMLElement>('[data-act="toggle-build"]');
    if (buildBtn) buildBtn.classList.toggle('active', this.buildActive);
    const moveBtn = byId('actionbar').querySelector<HTMLElement>('[data-act="toggle-move"]');
    if (moveBtn) moveBtn.classList.toggle('active', this.moveActive);
  }

  private refreshBuildPalette(): void {
    const palette = byId('build-palette');
    const hint = byId('canvas-hint');
    const state = this.state;
    if (!this.buildActive || !state) {
      palette.classList.add('hidden');
      palette.innerHTML = '';
      if (this.hintTimer === null) hint.classList.add('hidden');
      return;
    }
    palette.classList.remove('hidden');
    const cards = BUILDING_ORDER.map((type) => {
      const def = BUILDINGS[type];
      const cost = buildCostFor(state, type);
      const owned = countBuildings(state, type);
      const entries = Object.entries(cost) as [ItemId, number][];
      const costHtml =
        entries.length === 0
          ? '<span class="cost-free">免费（首座）</span>'
          : entries
              .map(
                ([id, qty]) =>
                  `<span class="cost-chip ${countItem(state.inventory, id) < qty ? 'lack' : ''}">${esc(shortItemName(id))} ${qty}</span>`,
              )
              .join('');
      const full = owned >= def.maxCount;
      const affordable = canAfford(state.inventory, cost) && !full;
      return `<button type="button" class="bp-card ${type === this.buildSelected ? 'selected' : ''} ${affordable ? '' : 'poor'}" data-act="build-select" data-type="${type}" title="${esc(def.desc)}">
        <span class="bp-glyph" style="--bp-color:${def.color}">${esc(def.glyph)}</span>
        <span class="bp-info">
          <span class="bp-name"><span class="kbd">${def.hotkey}</span>${esc(def.name)}<span class="bp-owned">${owned}/${def.maxCount}${full ? ' 已满' : ''}</span></span>
          <span class="bp-cost">${costHtml}</span>
        </span>
      </button>`;
    }).join('');
    palette.innerHTML = `${cards}<button type="button" class="bp-cancel" data-act="cancel-build">取消 Esc/右键</button>`;
    const selected = this.buildSelected ?? 'dock';
    hint.textContent = `建造模式：点击岛上绿色空地放置【${BUILDINGS[selected].name}】· 数字 1–4 切换 · 右键 / Esc 取消`;
    hint.classList.remove('hidden');
    this.updateBuildPaletteAffordability();
  }

  private updateBuildPaletteAffordability(): void {
    if (!this.buildActive || !this.state) return;
    const state = this.state;
    const palette = byId('build-palette');
    palette.querySelectorAll<HTMLElement>('.bp-card').forEach((card) => {
      const type = card.dataset.type as BuildingType | undefined;
      if (!type || !(type in BUILDINGS)) return;
      const def = BUILDINGS[type];
      const cost = buildCostFor(state, type);
      const owned = countBuildings(state, type);
      const full = owned >= def.maxCount;
      const affordable = canAfford(state.inventory, cost) && !full;
      card.classList.toggle('poor', !affordable);
      card.classList.toggle('selected', type === this.buildSelected);
      const ownedEl = card.querySelector<HTMLElement>('.bp-owned');
      if (ownedEl) ownedEl.textContent = `${owned}/${def.maxCount}${full ? ' 已满' : ''}`;
      const chips = card.querySelectorAll<HTMLElement>('.cost-chip');
      const entries = Object.entries(cost) as [ItemId, number][];
      chips.forEach((chip, idx) => {
        const entry = entries[idx];
        if (!entry) return;
        const [id, qty] = entry;
        chip.classList.toggle('lack', countItem(state.inventory, id) < qty);
      });
    });
  }

  private toggleBuild(): void {
    if (!this.scene || !this.state) return;
    if (this.modalKind) return;
    if (this.buildActive) {
      this.scene.cancelBuildMode();
      sfx.play('click');
      return;
    }
    if (getPhase(this.state.time) === 'night') {
      this.toast('入夜了，先专心守岛；天亮后再安心建造', 'info');
    }
    this.scene.setBuildType('dock');
    sfx.play('click');
  }

  private selectBuild(type: BuildingType): void {
    if (!this.scene) return;
    this.scene.setBuildType(type);
    sfx.play('click');
  }

  private toggleMove(): void {
    if (!this.scene || !this.state) return;
    if (this.modalKind) return;
    if (this.moveActive) {
      this.scene.cancelMoveMode();
      sfx.play('click');
      return;
    }
    if (!this.state.buildings.some((b) => b.hp > 0)) {
      this.toast('岛上还没有可移动的建筑，先建造一座吧', 'info');
      return;
    }
    this.scene.setMoveMode(true);
  }

  // ================================================================ channels

  private channelCtx(): ChannelContext {
    const s = this.state!;
    return {
      name: s.name,
      id: s.playerId,
      talent: TALENTS[s.talent].name,
      trait: TRAITS[s.trait].name,
      day: s.day,
      cloud: '白云',
    };
  }

  private initChannels(): void {
    const list = byId('channel-list');
    list.innerHTML = '';
    this.channelMessages = [];
    this.channelNextId = 1;
    this.channelLastPoolText = '';
    this.channelPoolTimer = 12 + Math.random() * 10;
    for (let i = 0; i < 5; i += 1) this.pushPoolMessage(true);
  }

  private pushPoolMessage(_initial = false): void {
    if (!this.state) return;
    const id = this.channelNextId;
    this.channelNextId += 1;
    const cloudType = CLOUD_TYPES[Math.floor(Math.random() * CLOUD_TYPES.length)];
    const ctx = this.channelCtx();
    ctx.cloud = CLOUDS[cloudType].name;
    const rng = rngFrom(this.state.seed, 'channel', String(id));
    const msg = makePoolMessage(rng, ctx, id, this.channelLastPoolText);
    this.channelLastPoolText = msg.text;
    this.appendChannelMessage(msg);
  }

  private pushChannel(event: ChannelEvent): void {
    if (!this.state) return;
    const msg = makeEventMessage(event, this.channelCtx(), this.channelNextId);
    this.channelNextId += 1;
    this.appendChannelMessage(msg);
  }

  private appendChannelMessage(msg: ChannelMessage): void {
    this.channelMessages.push(msg);
    const list = byId('channel-list');
    const node = document.createElement('div');
    node.className = `channel-msg kind-${msg.kind}`;
    node.dataset.msgId = String(msg.id);
    const top = document.createElement('div');
    top.className = 'ch-top';
    const tag = document.createElement('span');
    tag.className = 'ch-tag';
    tag.dataset.tag = msg.tag;
    tag.textContent = msg.tag;
    const time = document.createElement('span');
    time.className = 'ch-time';
    time.textContent = msg.timeLabel;
    top.append(tag, time);
    const text = document.createElement('div');
    text.className = 'ch-text';
    text.textContent = msg.text;
    node.append(top, text);
    list.appendChild(node);
    while (this.channelMessages.length > 60) {
      this.channelMessages.shift();
      list.firstElementChild?.remove();
    }
    list.scrollTop = list.scrollHeight;
  }

  private toggleChannel(): void {
    const sb = byId('sidebar');
    if (window.innerWidth <= 1120) {
      sb.classList.toggle('open');
      if (sb.classList.contains('open')) {
        const list = byId('channel-list');
        list.scrollTop = list.scrollHeight;
      }
    } else {
      sb.classList.toggle('closed');
    }
  }

  // ================================================================ modal core

  private openModal(kind: ModalKind): void {
    if (!this.state || !this.scene) return;
    if (this.buildActive && this.scene) this.scene.setBuildType(null);
    if (this.modalKind === kind) return;
    this.modalKind = kind;
    this.scene.setUiPaused(true);
    this.renderModal();
    const root = byId('modal-root');
    root.classList.remove('hidden');
    root.setAttribute('aria-hidden', 'false');
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }

  private closeModal(silent = false): void {
    const root = byId('modal-root');
    const wasOpen = this.modalKind !== null;
    this.modalKind = null;
    root.classList.add('hidden');
    root.setAttribute('aria-hidden', 'true');
    root.innerHTML = '';
    if (!silent && wasOpen && this.scene && this.screen === 'game') {
      this.scene.setUiPaused(false);
      this.updateHud();
    }
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }

  private modalShell(
    kind: ModalKind,
    title: string,
    sub: string,
    bodyHtml: string,
    footHtml = '',
    size = '',
  ): string {
    return `<div class="modal ${size}" data-modal="${kind}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="modal-head">
        <h2>${esc(title)}${sub ? `<span class="modal-sub">${esc(sub)}</span>` : ''}</h2>
        <button type="button" class="modal-close" data-act="close-modal" aria-label="关闭">×</button>
      </div>
      <div class="modal-body">${bodyHtml}</div>
      ${footHtml ? `<div class="modal-foot">${footHtml}</div>` : ''}
    </div>`;
  }

  private renderModal(): void {
    const root = byId('modal-root');
    const kind = this.modalKind;
    if (!kind || !this.state) {
      root.classList.add('hidden');
      return;
    }
    let html = '';
    switch (kind) {
      case 'tutorial':
        html = this.tutorialModalHtml();
        break;
      case 'equip':
        html = this.equipModalHtml();
        break;
      case 'copy':
        html = this.copyModalHtml();
        break;
      case 'trade':
        html = this.tradeModalHtml();
        break;
      case 'bag':
        html = this.bagModalHtml();
        break;
      case 'fate':
        html = this.fateModalHtml();
        break;
      case 'core':
        html = this.coreModalHtml();
        break;
      case 'day-summary':
        html = this.daySummaryModalHtml();
        break;
      case 'menu':
        html = this.menuModalHtml();
        break;
      default:
        html = '';
    }
    root.innerHTML = html;
    this.afterModalRender();
  }

  private afterModalRender(): void {
    if (this.modalKind === 'equip' && this.state) {
      const root = byId('modal-root');
      const state = this.state;
      const pd = root.querySelector<HTMLCanvasElement>('canvas[data-paperdoll]');
      if (pd) {
        const ctx = pd.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, pd.width, pd.height);
          ctx.imageSmoothingEnabled = false;
          drawPlayerPixels(ctx, 0, state.equipment);
        }
      }
      root.querySelectorAll<HTMLCanvasElement>('canvas[data-slot-icon]').forEach((c) => {
        const slot = c.dataset.slotIcon as EquipSlot | undefined;
        if (!slot || !isEquipSlot(slot)) return;
        const ctx = c.getContext('2d');
        if (!ctx) return;
        ctx.clearRect(0, 0, c.width, c.height);
        ctx.imageSmoothingEnabled = false;
        drawEquipmentIcon(ctx, equippedInSlot(state, slot), slot);
      });
      root.querySelectorAll<HTMLCanvasElement>('canvas[data-choice-icon]').forEach((c) => {
        const id = c.dataset.choiceIcon;
        if (!id || !isEquipId(id)) return;
        const ctx = c.getContext('2d');
        if (!ctx) return;
        ctx.clearRect(0, 0, c.width, c.height);
        ctx.imageSmoothingEnabled = false;
        drawEquipmentIcon(ctx, id, EQUIPMENT[id].slot);
      });
    }
  }

  // ================================================================ modal: tutorial

  private tutorialModalHtml(): string {
    const items = HELP_ITEMS.map(
      (it) => `<div class="help-item">
        <div class="keys">${it.keys.map((k) => `<span class="kbd-cap">${esc(k)}</span>`).join('')}</div>
        <div class="help-text"><b>${esc(it.title)}：</b>${esc(it.text)}</div>
      </div>`,
    ).join('');
    const body = `
      <div class="note-box gold-box" style="margin-bottom:10px;">
        <b>第一天目标：</b>钓鱼 → 拿到金云保底召唤英灵吕布 → 建造钓台 / 厨房 / 箭塔 → 回岛心休息到夜晚 → 守住猪人夜袭 → 回屋睡觉，完成首日通关。
        中途离开也没关系：进度会自动存在本机，未打完的夜战会在读档后重新迎战。
      </div>
      <div class="help-grid">${items}</div>
    `;
    return this.modalShell(
      'tutorial',
      '操作说明',
      '上岛第一课',
      body,
      `<span class="foot-note">${esc(M1_VERSION)} · 本地离线 · 进度自动保存</span><button type="button" class="btn btn-primary" data-act="close-modal">知道了，开始第一天</button>`,
      'modal-lg',
    );
  }

  // ================================================================ modal: equip

  private equipModalHtml(): string {
    const state = this.state!;
    const slot = this.selectedEquipSlot;
    const slotDef = EQUIP_SLOTS.find((s) => s.id === slot) ?? EQUIP_SLOTS[0];
    const topId = equippedInSlot(state, 'top');
    const bottomId = equippedInSlot(state, 'bottom');
    const hatId = equippedInSlot(state, 'hat');
    const trinketId = equippedInSlot(state, 'trinket');
    const bonus = equipHpBonus(state.equipment);
    const topName = topId ? EQUIPMENT[topId].name : '未穿戴';
    const bottomName = bottomId ? EQUIPMENT[bottomId].name : '未穿戴';

    const paperRows = EQUIP_SLOTS.map((s) => {
      const id = equippedInSlot(state, s.id);
      const name = id ? EQUIPMENT[id].name : '未穿戴';
      const hp = id ? EQUIPMENT[id].hpBonus : 0;
      return `<div class="paper-row" data-paper-row="${s.id}"><span class="pr-slot">${esc(s.label)}</span><span class="pr-val ${id ? '' : 'empty'}" data-equipped-name="${s.id}">${esc(name)}${hp > 0 ? ` (+${hp})` : ''}</span></div>`;
    }).join('');

    const slotCards = EQUIP_SLOTS.map((s) => {
      const id = equippedInSlot(state, s.id);
      const def = id ? EQUIPMENT[id] : null;
      const name = def ? def.name : '未穿戴';
      const hp = def && def.hpBonus > 0 ? `生命上限 +${def.hpBonus}` : '&nbsp;';
      return `<button type="button" class="slot-card ${s.id === slot ? 'selected' : ''}" data-act="equip-slot" data-slot="${s.id}" data-equipped-id="${id ?? ''}" data-equipped-${s.id}="${id ?? ''}" title="${esc(s.hint)}">
        <canvas width="64" height="64" data-slot-icon="${s.id}"></canvas>
        <span class="slot-meta">
          <span class="slot-kind">${esc(s.label)}</span>
          <span class="slot-item ${def ? '' : 'empty'}" data-slot-name="${s.id}">${esc(name)}</span>
          <span class="slot-hp">${hp}</span>
        </span>
      </button>`;
    }).join('');

    const avail = new Map<EquipId, number>();
    for (const st of listStacks(state.inventory)) {
      if (isEquipId(st.id) && EQUIPMENT[st.id].slot === slot) {
        avail.set(st.id, (avail.get(st.id) ?? 0) + st.qty);
      }
    }
    const choices = [...avail.entries()]
      .map(([id, qty]) => {
        const def = EQUIPMENT[id];
        const hpText = def.hpBonus > 0 ? `生命上限 +${def.hpBonus}` : '外观变化（无生命加成）';
        return `<div class="choice-card" data-choice-item="${id}">
          <canvas width="64" height="64" data-choice-icon="${id}"></canvas>
          <div class="choice-info">
            <div class="choice-name">${esc(def.name)}${qty > 1 ? ` <span class="tag tag-gold">×${qty}</span>` : ''}</div>
            <div class="choice-hp">${esc(hpText)}</div>
            <div class="choice-desc" title="${esc(def.desc)}">${esc(def.desc)}</div>
          </div>
          <button type="button" class="btn btn-small btn-primary" data-act="equip-item" data-item="${id}">穿上</button>
        </div>`;
      })
      .join('');
    const currentId = equippedInSlot(state, slot);
    const body = `
      <div class="equip-layout" data-equip-root data-equipped-top="${topId ?? ''}" data-equipped-bottom="${bottomId ?? ''}" data-equipped-hat="${hatId ?? ''}" data-equipped-trinket="${trinketId ?? ''}">
        <div class="paper-card">
          <div class="paper-label">岛主 · 纸娃娃</div>
          <div class="paper-stage"><canvas width="64" height="76" data-paperdoll></canvas></div>
          <div class="paper-name">${esc(state.name)} <span class="muted">#${esc(state.playerId)}</span></div>
          <div class="paper-summary">${paperRows}</div>
          <div class="paper-hp">生命上限加成 <strong>+${bonus}</strong><br/>岛主生命上限 = 120 + ${bonus} = <strong>${120 + bonus}</strong></div>
        </div>
        <div class="equip-main">
          <div class="modal-section-title">部位槽位（点击选择要更换的部位）</div>
          <div class="equip-slots">${slotCards}</div>
          <div class="equip-actions">
            <span class="muted">当前选中：<b>${esc(slotDef.label)}</b> · ${esc(slotDef.hint)}</span>
            <button type="button" class="btn btn-small" data-act="unequip-slot" data-slot="${slot}" ${currentId ? '' : 'disabled'}>卸下当前${esc(slotDef.label)}</button>
          </div>
          <div class="modal-section-title">可更换的${esc(slotDef.label)}（背包 ${avail.size} 种）</div>
          ${
            choices
              ? `<div class="choice-grid">${choices}</div>`
              : `<div class="empty-note">背包里没有其他可换的${esc(slotDef.label)}了。卸下旧装备后会自动回到背包。</div>`
          }
          <div class="note-box" style="margin-top:10px;">
            换装后：左侧立绘、上方部位槽位图标、顶部 HUD 衣装条与岛上岛主外观会同步更新，生命上限立即生效。
            M1 装备仅对岛主生效，不可出售 / 复印 / 丢弃；英雄装备将在后续版本开放。
          </div>
        </div>
      </div>
    `;
    const foot = `<span class="foot-note">当前上装：${esc(topName)} · 下装：${esc(bottomName)} · 生命上限 ${120 + bonus}</span><button type="button" class="btn btn-primary" data-act="close-modal">完成</button>`;
    return this.modalShell('equip', '衣装间', '换装即换形 · 岛主外观同步', body, foot, 'modal-lg');
  }

  private openEquipModal(): void {
    if (!this.state || !this.scene) return;
    if (this.modalKind === 'equip') return;
    this.openModal('equip');
  }

  private handleEquipSlot(el: HTMLElement): void {
    const slot = el.dataset.slot;
    if (slot && isEquipSlot(slot)) {
      this.selectedEquipSlot = slot;
      sfx.play('click');
      this.renderModal();
    }
  }

  private handleEquipItem(el: HTMLElement): void {
    const state = this.state;
    const id = el.dataset.item;
    if (!state || !id || !isEquipId(id)) return;
    const res = equipItem(state, id);
    if (!res.ok) {
      sfx.play('miss');
      this.toast(res.reason ?? '换装失败', 'warn');
      return;
    }
    this.scene?.applyEquipmentChange();
    saveRun(state);
    this.toast(res.message ?? '换装成功', 'good');
    this.updateHud();
    if (this.modalKind) this.renderModal();
  }

  private handleUnequipSlot(el: HTMLElement): void {
    const state = this.state;
    const slot = el.dataset.slot;
    if (!state || !slot || !isEquipSlot(slot)) return;
    const res = unequipSlot(state, slot);
    if (!res.ok) {
      sfx.play('miss');
      this.toast(res.reason ?? '没有可卸下的装备', 'info');
      return;
    }
    this.scene?.applyEquipmentChange();
    saveRun(state);
    this.toast(res.message ?? '已卸下', 'good');
    this.updateHud();
    if (this.modalKind) this.renderModal();
  }

  // ================================================================ modal: copy

  private openCopyModal(): void {
    if (!this.state || !this.scene) return;
    if (this.state.talent !== 'copy') {
      this.toast(
        `本局没有抽到【无限复制】天赋（当前天赋：${TALENTS[this.state.talent].name}），仍可正常游玩全部内容`,
        'info',
      );
      return;
    }
    this.openModal('copy');
  }

  private copyModalHtml(): string {
    const state = this.state!;
    const left = copyCooldownLeft(state, Date.now());
    const onCd = left > 0;
    const stacks = listStacks(state.inventory).filter(
      (st) => ITEMS[st.id].copyable && !isEquipId(st.id),
    );
    const cards = stacks
      .map((st) => {
        const def = ITEMS[st.id];
        const q = QUALITIES[clamp(st.quality, 0, QUALITIES.length - 1)];
        const newQ =
          st.id === 'rod'
            ? '获得 1 根自动垂钓的复印钓竿'
            : `${QUALITIES[Math.max(0, st.quality - 1)].name}·复印 ×${st.qty}`;
        const disabled = onCd ? 'disabled' : '';
        return `<div class="list-card" data-copy-card="${esc(st.key)}">
          <span class="item-glyph" style="--ig-color:${def.color}">${esc(def.glyph)}</span>
          <div class="list-info">
            <div class="list-name">${esc(def.name)} ×${st.qty}<span class="tag tag-q${st.quality}">${esc(q.name)}</span>${st.copied ? '<span class="tag tag-copy">复印</span>' : ''}</div>
            <div class="list-meta">复制后：${esc(newQ)}</div>
          </div>
          <div class="list-actions">
            <button type="button" class="btn btn-small btn-primary copy-do" data-act="do-copy" data-key="${esc(st.key)}" data-copy-btn ${disabled}>${onCd ? `冷却 ${formatSeconds(left)}s` : '复印'}</button>
          </div>
        </div>`;
      })
      .join('');
    const body = `
      <div class="copy-cd-bar ${onCd ? 'on-cd' : ''}" data-copy-cd>
        <span>复印台状态：<strong data-copy-cd-text>${onCd ? `冷却中 ${formatSeconds(left)} 秒` : '就绪'}</strong></span>
        <span class="muted">复制后数量翻倍、品质降 1 档并带【复印】标签（售价 ×0.7）；复印钓竿每 45 秒自动钓 1 条云海鱼。</span>
      </div>
      ${cards ? `<div class="list-grid">${cards}</div>` : '<div class="empty-note">背包里暂时没有可复制的物品。</div>'}
      <div class="note-box" style="margin-top:10px;">M1 原型冷却 90 秒；正式版为 10 分钟（离线最多累计 8 小时）。空晶与装备不可复印。</div>
    `;
    const foot = `<span class="foot-note">已复印 ${state.copiesUsed} 次</span><button type="button" class="btn btn-primary" data-act="close-modal">关闭</button>`;
    return this.modalShell('copy', '复印台', '一印成双 · 云海万物皆可复印', body, foot);
  }

  private refreshModalTimers(): void {
    if (this.modalKind !== 'copy' || !this.state) return;
    const left = copyCooldownLeft(this.state, Date.now());
    const onCd = left > 0;
    const root = byId('modal-root');
    const bar = root.querySelector<HTMLElement>('[data-copy-cd]');
    const txt = root.querySelector<HTMLElement>('[data-copy-cd-text]');
    if (bar) bar.classList.toggle('on-cd', onCd);
    if (txt) txt.textContent = onCd ? `冷却中 ${formatSeconds(left)} 秒` : '就绪';
    root.querySelectorAll<HTMLButtonElement>('[data-copy-btn]').forEach((btn) => {
      btn.disabled = onCd;
      btn.textContent = onCd ? `冷却 ${formatSeconds(left)}s` : '复印';
    });
  }

  private handleDoCopy(el: HTMLElement): void {
    const state = this.state;
    const key = el.dataset.key;
    if (!state || !key) return;
    const parsed = parseStackKey(key);
    const res = copyItemStack(state, key, Date.now());
    if (!res.ok) {
      sfx.play('miss');
      this.toast(res.reason ?? '无法复印', 'warn');
      return;
    }
    sfx.play('build');
    saveRun(state);
    this.toast(res.message ?? '复印成功', 'good');
    this.pushChannel(parsed?.id === 'rod' ? 'copyRod' : 'copy');
    this.updateHud();
    this.renderModal();
  }

  // ================================================================ modal: trade

  private tradeModalHtml(): string {
    const state = this.state!;
    const hasWarehouse = hasBuilding(state, 'warehouse');
    const sellable = listStacks(state.inventory).filter(
      (st) => ITEMS[st.id].sellable && !isEquipId(st.id),
    );
    const sellCards = sellable
      .map((st) => {
        const def = ITEMS[st.id];
        const q = QUALITIES[clamp(st.quality, 0, QUALITIES.length - 1)];
        const unit = sellPrice(state, st);
        const total = unit * st.qty;
        return `<div class="list-card">
          <span class="item-glyph" style="--ig-color:${def.color}">${esc(def.glyph)}</span>
          <div class="list-info">
            <div class="list-name">${esc(def.name)} ×${st.qty}<span class="tag tag-q${st.quality}">${esc(q.name)}</span>${st.copied ? '<span class="tag tag-copy">复印 ×0.7</span>' : ''}</div>
            <div class="list-meta">单价 ${unit} 云币${hasWarehouse ? '（含仓库 +15%）' : ''}</div>
          </div>
          <div class="list-actions">
            <button type="button" class="btn btn-small btn-primary" data-act="sell-stack" data-key="${esc(st.key)}" ${total > 0 ? '' : 'disabled'}>全卖 +${total}</button>
          </div>
        </div>`;
      })
      .join('');
    const buyCards = SHOP_BUY_LIST.map((entry) => {
      const def = ITEMS[entry.id];
      const canBuy = state.coins >= entry.price;
      return `<div class="list-card">
        <span class="item-glyph" style="--ig-color:${def.color}">${esc(def.glyph)}</span>
        <div class="list-info">
          <div class="list-name">${esc(def.name)} ×${entry.qty}</div>
          <div class="list-meta">${esc(def.desc)}</div>
        </div>
        <div class="list-actions">
          <button type="button" class="btn btn-small" data-act="buy-item" data-id="${entry.id}" ${canBuy ? '' : 'disabled'}>${esc(String(entry.price))} 云币</button>
        </div>
      </div>`;
    }).join('');
    const body = `
      <div class="note-box ${hasWarehouse ? 'gold-box' : ''}" style="margin-bottom:10px;">
        码头商贩：当前云币 <b>${state.coins}</b>。${hasWarehouse ? '仓库加成生效中：所有出售价格 +15%。' : '建造仓库后，所有出售价格 +15%。'} 复印品售价 ×0.7；装备不可出售。
      </div>
      <div class="modal-section-title">出售物资</div>
      ${sellCards ? `<div class="list-grid">${sellCards}</div>` : '<div class="empty-note">背包里暂时没有可出售的物资。</div>'}
      <div class="modal-section-title">码头商店（购买）</div>
      <div class="list-grid">${buyCards}</div>
    `;
    const foot = `<span class="foot-note">交易后自动存档</span><button type="button" class="btn btn-primary" data-act="close-modal">完成</button>`;
    return this.modalShell('trade', '码头交易行', '低买高卖 · 仓库加成 +15%', body, foot);
  }

  private handleSellStack(el: HTMLElement): void {
    const state = this.state;
    const key = el.dataset.key;
    if (!state || !key) return;
    const stack = listStacks(state.inventory).find((st) => st.key === key);
    if (!stack) {
      this.toast('这组物资已经卖完了', 'info');
      this.renderModal();
      return;
    }
    const unit = sellPrice(state, stack);
    const total = unit * stack.qty;
    if (total <= 0) {
      this.toast('这件物品无法出售', 'warn');
      return;
    }
    delete state.inventory[key];
    state.coins += total;
    sfx.play('coin');
    saveRun(state);
    this.toast(`卖出 ${ITEMS[stack.id].name}×${stack.qty}，获得 ${total} 云币`, 'good');
    this.updateHud();
    this.renderModal();
  }

  private handleBuyItem(el: HTMLElement): void {
    const state = this.state;
    const id = el.dataset.id;
    if (!state || !id) return;
    const entry = SHOP_BUY_LIST.find((e) => e.id === id);
    if (!entry) return;
    if (state.coins < entry.price) {
      sfx.play('miss');
      this.toast('云币不够，先去卖点物资吧', 'warn');
      return;
    }
    state.coins -= entry.price;
    addItem(state.inventory, entry.id, entry.qty, 1, false);
    sfx.play('coin');
    saveRun(state);
    this.toast(`购入 ${ITEMS[entry.id].name}×${entry.qty}（-${entry.price} 云币）`, 'good');
    this.updateHud();
    this.renderModal();
  }

  // ================================================================ modal: bag

  private bagModalHtml(): string {
    const state = this.state!;
    const stacks = listStacks(state.inventory).filter((st) => !isEquipId(st.id));
    const itemCards = stacks
      .map((st) => {
        const def = ITEMS[st.id];
        const q = QUALITIES[clamp(st.quality, 0, QUALITIES.length - 1)];
        return `<div class="list-card">
          <span class="item-glyph" style="--ig-color:${def.color}">${esc(def.glyph)}</span>
          <div class="list-info">
            <div class="list-name">${esc(def.name)} ×${st.qty}<span class="tag tag-q${st.quality}">${esc(q.name)}</span>${st.copied ? '<span class="tag tag-copy">复印</span>' : ''}</div>
            <div class="list-meta">${esc(def.desc)}</div>
          </div>
          ${
            st.id === 'soup'
              ? `<div class="list-actions"><button type="button" class="btn btn-small btn-primary" data-act="eat-soup">食用</button></div>`
              : ''
          }
        </div>`;
      })
      .join('');
    const equipStacks = listStacks(state.inventory).filter((st) => isEquipId(st.id));
    const equipCards = equipStacks
      .map((st) => {
        const def = EQUIPMENT[st.id as EquipId];
        const iconHtml = `<span class="item-glyph" style="--ig-color:${def.color}">${esc(def.glyph)}</span>`;
        return `<div class="list-card">
          ${iconHtml}
          <div class="list-info">
            <div class="list-name">${esc(def.name)}<span class="tag tag-slot">${esc(def.slotLabel)}</span>${def.hpBonus > 0 ? `<span class="tag tag-gold">生命 +${def.hpBonus}</span>` : ''}</div>
            <div class="list-meta">${esc(def.desc)}</div>
          </div>
          <div class="list-actions"><button type="button" class="btn btn-small btn-primary" data-act="equip-item" data-item="${def.id}">穿上</button></div>
        </div>`;
      })
      .join('');
    const eq = state.equipment;
    const currentText = EQUIP_SLOTS.map((s) => {
      const id = eq[s.id];
      return `${s.label}：${id ? EQUIPMENT[id].name : '未穿戴'}`;
    }).join(' · ');
    const body = `
      <div class="note-box" style="margin-bottom:10px;">
        当前衣装：${esc(currentText)}（生命上限 +${equipHpBonus(eq)}）。衣装间（K）可查看纸娃娃立绘与部位图标；装备不可出售 / 复印 / 丢弃。
        <button type="button" class="btn btn-small btn-cyan" style="margin-left:6px;" data-act="open-equip">打开衣装间（K）</button>
      </div>
      <div class="modal-section-title">背包物资</div>
      ${itemCards ? `<div class="list-grid">${itemCards}</div>` : '<div class="empty-note">背包空空如也。</div>'}
      <div class="modal-section-title">备用衣装</div>
      ${equipCards ? `<div class="list-grid">${equipCards}</div>` : '<div class="empty-note">背包里没有备用衣装；从衣装间卸下的装备会自动回到这里。</div>'}
    `;
    const foot = `<span class="foot-note">鱼汤：恢复 45 点生命 · 也可按 1 快速食用</span><button type="button" class="btn btn-primary" data-act="close-modal">关闭</button>`;
    return this.modalShell('bag', '背包', '物资与备用衣装', body, foot);
  }

  // ================================================================ modal: fate

  private fateCard(def: TalentDef | TraitDef, kind: 'talent' | 'trait'): string {
    const cls = kind === 'trait' ? 'fate-card trait' : 'fate-card';
    const rarity =
      'rarity' in def ? `<div class="fc-rarity">${esc(def.rarity)} · M1 开放天赋</div>` : '<div class="fc-rarity">岛心特质</div>';
    const note =
      'prototypeNote' in def && def.prototypeNote
        ? `<div class="card-note">${esc(def.prototypeNote)}</div>`
        : '';
    return `<div class="${cls}" style="--rc:${def.color}">
      <div class="fc-head">
        <span class="fc-glyph">${esc(def.glyph)}</span>
        <div><h3>${esc(def.name)}</h3>${rarity}</div>
      </div>
      <p>「${esc(def.tagline)}」</p>
      <p>${esc(def.desc)}</p>
      <div class="card-highlights">${def.highlights.map((h) => `<span>${esc(h)}</span>`).join('')}</div>
      ${note}
    </div>`;
  }

  private fateModalHtml(): string {
    const state = this.state!;
    const stats: [string, string | number][] = [
      ['已钓鱼', state.casts],
      ['成功收获', state.catches],
      ['完美收线', state.perfectCatches],
      ['复印次数', state.copiesUsed],
      ['建造次数', state.buildCount],
      ['击杀猪人', state.totalKills],
      ['守住夜袭', state.wavesCleared],
      ['云币', state.coins],
    ];
    const statCells = stats
      .map(
        ([label, value]) =>
          `<div class="stat-cell"><div class="stat-num">${esc(value)}</div><div class="stat-label">${esc(label)}</div></div>`,
      )
      .join('');
    const tip =
      state.talent === 'copy'
        ? '天赋提示：按 C 打开复印台。优先复印钓竿（自动垂钓）或高价值资源；复制会降 1 档品质并带【复印】标签。'
        : state.talent === 'angler'
          ? '天赋提示：第 2 竿必出金云英灵匣；完美收线额外 +2 档品质；张力绿区更宽；雨云 / 彩云 / 金云出现率 +80%。'
          : '天赋提示：首座建筑完全免费，之后建造材料 -20%（向上取整）。建议第一座直接造厨房或箭塔。';
    const body = `
      <div class="fate-layout">
        ${this.fateCard(TALENTS[state.talent], 'talent')}
        ${this.fateCard(TRAITS[state.trait], 'trait')}
      </div>
      <div class="modal-section-title" style="margin-top:12px;">本局统计</div>
      <div class="stat-grid">${statCells}</div>
      <div class="note-box" style="margin-top:10px;">${esc(tip)}</div>
    `;
    const foot = `<span class="foot-note">岛主「${esc(state.name)}」#${esc(state.playerId)} · 第 ${state.day} 日</span><button type="button" class="btn btn-primary" data-act="close-modal">关闭</button>`;
    return this.modalShell('fate', '命盘', '天赋 · 岛心特质 · 本局统计', body, foot);
  }

  // ================================================================ modal: core

  private coreModalHtml(): string {
    const state = this.state!;
    const snap = this.sceneReady && this.scene ? this.scene.getSnapshot() : null;
    const phase = snap?.phase ?? getPhase(state.time);
    const waveActive = snap?.waveActive ?? false;
    const cleared = state.dayWaveCleared;
    const spec = getWaveSpec(state);
    const enemiesLeft = snap?.enemies.length ?? 0;
    const coreHp = Math.max(0, Math.round(snap?.core.hp ?? state.coreHp));
    const stats = `
      <div class="stat-grid">
        <div class="stat-cell"><div class="stat-num">第 ${state.day} 日</div><div class="stat-label">${getPhaseLabel(phase)} · ${formatClock(snap?.time ?? state.time)}</div></div>
        <div class="stat-cell"><div class="stat-num">${coreHp}/${state.coreMaxHp}</div><div class="stat-label">岛心耐久</div></div>
        <div class="stat-cell"><div class="stat-num">${spec.count} 只</div><div class="stat-label">下一波猪人</div></div>
        <div class="stat-cell"><div class="stat-num">${spec.hp} / ${spec.dmg}</div><div class="stat-label">猪人生命 / 伤害</div></div>
      </div>
    `;
    let extra = '';
    let foot = '';
    if (waveActive) {
      extra = `<div class="note-box" style="margin-top:10px;">猪人正在岛上捣乱！剩余 <b>${enemiesLeft}</b> 只。先击退它们，岛心才安全。</div>`;
      foot = '<button type="button" class="btn btn-primary" data-act="close-modal">继续守岛</button>';
    } else if (phase === 'night' && !cleared) {
      extra = '<div class="note-box" style="margin-top:10px;">夜幕降临，猪人即将来袭——关掉窗口迎战吧！</div>';
      foot = '<button type="button" class="btn btn-primary" data-act="close-modal">迎战</button>';
    } else if (phase === 'night') {
      const next = [
        '岛心恢复满耐久',
        '建筑修复 30% 最大生命',
        state.trait === 'spring' ? '灵泉 +2 清水' : '',
        hasBuilding(state, 'warehouse') ? '仓库 +2 木料 +2 石料' : '',
      ].filter(Boolean);
      extra = `<div class="note-box gold-box" style="margin-top:10px;">
        夜深了，猪人已被击退。回屋睡觉进入第 <b>${state.day + 1}</b> 日：${esc(next.join('、'))}。
        ${state.day === 1 && !state.day1Cleared ? '<br/><b>第 1 日守岛成功：睡觉后将结算首日通关！</b>' : ''}
      </div>`;
      foot = `<button type="button" class="btn btn-primary btn-lg" data-act="sleep-next-day">睡觉 · 进入第 ${state.day + 1} 日</button><button type="button" class="btn" data-act="close-modal">再等等</button>`;
    } else {
      extra = `<div class="note-box" style="margin-top:10px;">
        现在还是${getPhaseLabel(phase)}。休息到夜晚后，<b>${spec.count}</b> 只猪人会来夜袭岛心（每只 ${spec.hp} 生命 / ${spec.dmg} 伤害）。
        备好鱼汤、箭塔和技能再出发；白天也可以继续钓鱼、建造、换装。
      </div>`;
      foot = '<button type="button" class="btn btn-primary" data-act="rest-to-night">休息到夜晚</button><button type="button" class="btn" data-act="close-modal">继续经营</button>';
    }
    const body = `${stats}${extra}`;
    return this.modalShell('core', '岛心小屋', '休息 · 守夜 · 睡觉进入次日', body, foot, 'modal-md');
  }

  // ================================================================ modal: day summary

  private daySummaryModalHtml(): string {
    const state = this.state!;
    const talent = TALENTS[state.talent];
    const trait = TRAITS[state.trait];
    const topId = equippedInSlot(state, 'top');
    const stats: [string, string | number][] = [
      ['钓鱼次数', state.casts],
      ['成功收获', state.catches],
      ['完美收线', state.perfectCatches],
      ['复印次数', state.copiesUsed],
      ['建造建筑', countBuildingsAll(state)],
      ['击杀猪人', state.totalKills],
      ['守住夜袭', state.wavesCleared],
      ['云币', state.coins],
    ];
    const cells = stats
      .map(
        ([label, value]) =>
          `<div class="stat-cell"><div class="stat-num">${esc(value)}</div><div class="stat-label">${esc(label)}</div></div>`,
      )
      .join('');
    const body = `
      <div class="summary-banner">
        <div>
          <div class="sb-title">首日通关！云上岛主正式登岛</div>
          <div class="sb-sub">「${esc(state.name)}」#${esc(state.playerId)} · 天赋【${esc(talent.name)}】 · 岛心【${esc(trait.name)}】${state.lvbuOwned ? ' · 英灵吕布已加入' : ''}</div>
        </div>
        <div class="sb-seal">首日<br/>通关</div>
      </div>
      <div class="stat-grid">${cells}</div>
      <div class="note-box gold-box" style="margin-top:12px;">
        <b>M1 首日验收达成：</b>云团垂钓、金云保底吕布、建筑生产、猪人夜袭、技能弹反闪避，以及衣装间换装同步展示。
        当前上装：<b>${esc(topId ? EQUIPMENT[topId].name : '未穿戴')}</b> · 岛主生命上限 <b>${120 + equipHpBonus(state.equipment)}</b>。
        <br/>新的一天已经开始（第 ${state.day} 日 08:00），可以继续钓鱼、扩建、交易与挑战更高波次。
      </div>
    `;
    const foot = `<button type="button" class="btn" data-act="open-tutorial">操作说明</button><button type="button" class="btn" data-act="quit-to-title">回到标题</button><button type="button" class="btn btn-primary btn-lg" data-act="close-modal">继续经营 · 第 ${state.day} 日</button>`;
    return this.modalShell('day-summary', '首日通关总结', '第 1 日 · 验收达成', body, foot, 'modal-lg');
  }

  // ================================================================ modal: menu

  private menuModalHtml(): string {
    const state = this.state!;
    const muted = sfx.isMuted();
    const body = `
      <div class="menu-list">
        <button type="button" class="btn btn-primary" data-act="close-modal">继续游戏 <small>Esc</small></button>
        <button type="button" class="btn" data-act="save-now">立即存档 <small>进度也自动保存</small></button>
        <button type="button" class="btn" data-act="open-tutorial">操作说明 <small>键鼠 / 触屏</small></button>
        <button type="button" class="btn" data-act="open-fate">命盘 <small>天赋 · 特质 · 统计</small></button>
        <button type="button" class="btn" data-act="toggle-mute">音效：${muted ? '关' : '开'} <small>点击切换合成音效</small></button>
        <button type="button" class="btn btn-danger" data-act="quit-to-title">回到标题 <small>自动存档</small></button>
      </div>
      <div class="menu-meta">
        ${esc(M1_VERSION)} · 本地离线灰盒原型<br/>
        岛主「${esc(state.name)}」#${esc(state.playerId)} · 第 ${state.day} 日 · ${getPhaseLabel(getPhase(state.time))} ${formatClock(state.time)}<br/>
        游戏不会使用任何系统弹窗；你的进度保存在本机浏览器中。
      </div>
    `;
    return this.modalShell('menu', '菜单', '暂停 · 进度已自动保存', body, '', 'modal-sm');
  }

  // ================================================================ actions

  private handleAction(act: string, el: HTMLElement): void {
    switch (act) {
      case 'new-game':
        this.startNewGame();
        break;
      case 'resume-draft':
        this.resumeDraft();
        break;
      case 'resume-save':
        this.resumeSave();
        break;
      case 'reroll':
        this.rerollAction();
        break;
      case 'back-title':
        this.backToTitleFromDraw();
        break;
      case 'confirm-draw':
        this.confirmDraft();
        break;
      case 'toggle-channel':
        this.toggleChannel();
        break;
      case 'cast':
        if (!this.modalKind) this.scene?.castNearestCloud();
        break;
      case 'toggle-build':
        this.toggleBuild();
        break;
      case 'toggle-move':
        this.toggleMove();
        break;
      case 'build-select': {
        const type = el.dataset.type as BuildingType | undefined;
        if (type && type in BUILDINGS) this.selectBuild(type);
        break;
      }
      case 'cancel-build':
        this.scene?.cancelBuildMode();
        sfx.play('click');
        break;
      case 'open-equip':
        this.openEquipModal();
        break;
      case 'equip-slot':
        this.handleEquipSlot(el);
        break;
      case 'equip-item':
        this.handleEquipItem(el);
        break;
      case 'unequip-slot':
        this.handleUnequipSlot(el);
        break;
      case 'open-copy':
        this.openCopyModal();
        break;
      case 'do-copy':
        this.handleDoCopy(el);
        break;
      case 'open-trade':
        this.openModal('trade');
        break;
      case 'sell-stack':
        this.handleSellStack(el);
        break;
      case 'buy-item':
        this.handleBuyItem(el);
        break;
      case 'open-bag':
        this.openModal('bag');
        break;
      case 'open-fate':
        this.openModal('fate');
        break;
      case 'open-tutorial':
        this.openModal('tutorial');
        break;
      case 'open-menu':
        this.openModal('menu');
        break;
      case 'close-modal':
        this.closeModal();
        break;
      case 'eat-soup':
        this.eatSoupAction();
        break;
      case 'save-now':
        this.requestSave(false);
        sfx.play('click');
        break;
      case 'rest-to-night':
        this.closeModal();
        this.scene?.restToNight();
        this.updateHud();
        break;
      case 'sleep-next-day': {
        this.closeModal();
        const ok = this.scene?.sleepToNextDay() ?? false;
        this.updateHud();
        if (!ok) {
          // scene toast already explains why
        }
        break;
      }
      case 'toggle-mute': {
        const muted = sfx.toggleMuted();
        try {
          window.localStorage.setItem(MUTED_KEY, muted ? '1' : '0');
        } catch {
          // ignore
        }
        sfx.play('click');
        this.toast(muted ? '音效已关闭' : '音效已开启', 'info');
        this.renderModal();
        break;
      }
      case 'quit-to-title':
        this.returnToTitle();
        break;
      default:
        break;
    }
  }

  private eatSoupAction(): void {
    if (!this.scene || !this.state) return;
    if (this.modalKind) this.closeModal();
    this.scene.eatSoup();
    this.updateHud();
  }

  // ================================================================ keyboard

  private onKeyDown(e: KeyboardEvent): void {
    const target = e.target as HTMLElement | null;
    const typing =
      !!target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable);
    if (this.screen === 'title') return;
    if (this.screen === 'draw') {
      if (typing) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        this.backToTitleFromDraw();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        this.confirmDraft();
      }
      return;
    }
    if (this.screen !== 'game') return;
    if (this.modalKind) {
      if (e.key === 'Escape') {
        e.preventDefault();
        this.closeModal();
      }
      return;
    }
    if (typing) return;
    if (this.buildActive) {
      if (e.key === 'Escape') {
        e.preventDefault();
        this.scene?.cancelBuildMode();
        return;
      }
      if (e.key === 'b' || e.key === 'B') {
        e.preventDefault();
        this.toggleBuild();
        return;
      }
      const num = Number(e.key);
      if (num >= 1 && num <= 4) {
        e.preventDefault();
        const type = BUILDING_ORDER[num - 1];
        if (type) this.selectBuild(type);
        return;
      }
      return;
    }
    if (this.moveActive) {
      if (e.key === 'Escape') {
        e.preventDefault();
        this.scene?.cancelMoveMode();
        return;
      }
      if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        this.toggleMove();
        return;
      }
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      const sb = byId('sidebar');
      if (sb.classList.contains('open')) {
        sb.classList.remove('open');
        return;
      }
      this.openModal('menu');
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      this.scene?.switchLeader();
      return;
    }
    // Space / 方向键交给 GameScene（Phaser 会忽略已被 preventDefault 的按键事件），这里不拦截
    switch (e.key.toLowerCase()) {
      case 'b':
        this.toggleBuild();
        break;
      case 'm':
        this.toggleMove();
        break;
      case 'k':
        this.openEquipModal();
        break;
      case 'c':
        this.openCopyModal();
        break;
      case 't':
        this.openModal('trade');
        break;
      case 'i':
        this.openModal('bag');
        break;
      case 'n':
      case 'x':
        this.openModal('fate');
        break;
      case '1':
        this.eatSoupAction();
        break;
      case 'h':
        this.openModal('tutorial');
        break;
      default:
        break;
    }
  }

  // ================================================================ global events

  private bindGlobalEvents(): void {
    document.addEventListener('click', (e) => {
      const target = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-act]') : null;
      if (!target) return;
      if (target.hasAttribute('disabled')) return;
      const act = target.dataset.act;
      if (!act) return;
      this.handleAction(act, target);
      if (target.tagName === 'BUTTON' && document.activeElement === target) target.blur();
    });

    const modalRoot = byId('modal-root');
    modalRoot.addEventListener('click', (e) => {
      if (e.target === modalRoot) this.closeModal();
    });

    window.addEventListener('keydown', (e) => this.onKeyDown(e));
    window.addEventListener('pointerdown', this.onFirstGesture, { capture: true });
    window.addEventListener('keydown', this.onFirstGesture, { capture: true });
    window.addEventListener('pointerdown', this.syncCanvasBounds, { capture: true });
    window.addEventListener('pointermove', this.syncCanvasBounds, { capture: true });
    window.addEventListener('touchstart', this.syncCanvasBounds, { capture: true });
    window.addEventListener('touchmove', this.syncCanvasBounds, { capture: true });
  }

  // ================================================================ mobile fishing panel

  /** 竖屏手机：触屏控件与钓鱼大面板移到画布下方的拇指区；其余情况叠在画布内 */
  private layoutTouchOverlays(): void {
    const layer = document.getElementById('touch-layer');
    const panel = document.getElementById('fish-panel');
    const stage = document.getElementById('stage-wrap');
    const canvasWrap = document.getElementById('canvas-wrap');
    if (!layer || !panel || !stage || !canvasWrap) return;
    const portraitPhone =
      this.touchMode && window.innerWidth <= 820 && window.innerHeight > window.innerWidth;
    const host = portraitPhone ? stage : canvasWrap;
    stage.classList.toggle('portrait-zone', portraitPhone);
    if (layer.parentElement !== host) host.appendChild(layer);
    if (panel.parentElement !== host) host.appendChild(panel);
  }

  private bindFishPanel(): void {
    const panel = document.getElementById('fish-panel');
    if (!panel) return;
    const btn = panel.querySelector<HTMLButtonElement>('[data-fp="btn"]');
    const net = panel.querySelector<HTMLButtonElement>('[data-fp="net"]');
    const stop = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
    };
    const currentScene = (): GameScene | null =>
      this.screen === 'game' && !this.modalKind ? this.scene : null;
    if (btn) {
      btn.addEventListener(
        'pointerdown',
        (e) => {
          stop(e);
          const s = currentScene();
          if (!s) return;
          if (btn.dataset.action === 'hook') {
            s.touchHook();
          } else if (btn.dataset.action === 'reel') {
            try {
              btn.setPointerCapture(e.pointerId);
            } catch {
              // ignore
            }
            btn.classList.add('holding');
            s.setTouchReelHold(true);
          }
        },
        { passive: false },
      );
      const release = (e: Event) => {
        stop(e);
        btn.classList.remove('holding');
        this.scene?.setTouchReelHold(false);
      };
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('lostpointercapture', () => {
        btn.classList.remove('holding');
        this.scene?.setTouchReelHold(false);
      });
    }
    if (net) {
      net.addEventListener(
        'pointerdown',
        (e) => {
          stop(e);
          currentScene()?.touchNet();
        },
        { passive: false },
      );
    }
  }

  private startFishingPanelLoop(): void {
    this.stopFishingPanelLoop();
    const loop = () => {
      if (this.screen !== 'game' || !this.game) {
        this.fishRaf = null;
        return;
      }
      this.updateFishingPanel();
      this.fishRaf = window.requestAnimationFrame(loop);
    };
    this.fishRaf = window.requestAnimationFrame(loop);
  }

  private stopFishingPanelLoop(): void {
    if (this.fishRaf !== null) {
      window.cancelAnimationFrame(this.fishRaf);
      this.fishRaf = null;
    }
  }

  private updateFishingPanel(): void {
    const panel = document.getElementById('fish-panel');
    const screenEl = document.getElementById('game-screen');
    if (!panel || !screenEl) return;
    const active =
      this.touchMode && this.screen === 'game' && this.sceneReady && !!this.scene && !this.modalKind;
    const snap = active && this.scene ? this.scene.getSnapshot() : null;
    const f = snap?.fishing ?? null;
    const phase = active && f ? f.phase : 'idle';
    const show = phase === 'waiting' || phase === 'bite' || phase === 'tension';
    panel.classList.toggle('hidden', !show);
    screenEl.classList.toggle('fishing-mode', show);
    if (!show || !f) {
      if (panel.dataset.phase !== 'idle') {
        panel.dataset.phase = 'idle';
        const idleBtn = panel.querySelector<HTMLButtonElement>('[data-fp="btn"]');
        if (idleBtn) {
          idleBtn.classList.remove('holding', 'pulse');
          idleBtn.dataset.action = 'wait';
          idleBtn.disabled = false;
        }
        this.scene?.setTouchReelHold(false);
      }
      return;
    }
    if (panel.dataset.phase !== phase) panel.dataset.phase = phase;
    const titleEl = panel.querySelector<HTMLElement>('[data-fp="title"]');
    const btn = panel.querySelector<HTMLButtonElement>('[data-fp="btn"]');
    const net = panel.querySelector<HTMLButtonElement>('[data-fp="net"]');
    const statEl = panel.querySelector<HTMLElement>('[data-fp="stat"]');

    if (phase === 'waiting') {
      setPanelText(titleEl, '浮标轻晃… 等待咬钩');
      if (btn) {
        btn.disabled = true;
        if (btn.dataset.action !== 'wait') {
          btn.dataset.action = 'wait';
          btn.classList.remove('pulse', 'holding');
        }
        setPanelText(btn, '等待咬钩…');
      }
      net?.classList.add('hidden');
      return;
    }
    if (phase === 'bite') {
      setPanelText(titleEl, '叮！鱼咬钩了，快点提竿！');
      if (btn) {
        btn.disabled = false;
        if (btn.dataset.action !== 'hook') {
          btn.dataset.action = 'hook';
          btn.classList.add('pulse');
          btn.classList.remove('holding');
        }
        setPanelText(btn, '叮！提竿！');
      }
      net?.classList.add('hidden');
      return;
    }

    // tension
    setPanelText(titleEl, '收线！按住按钮，把指针稳在绿区');
    if (btn) {
      btn.disabled = false;
      if (btn.dataset.action !== 'reel') {
        btn.dataset.action = 'reel';
        btn.classList.remove('pulse');
      }
      btn.classList.toggle('holding', f.hold);
      setPanelText(btn, f.hold ? '收线中… 稳住' : '按住收线');
    }
    net?.classList.toggle('hidden', f.progress < 0.65);
    const zone = panel.querySelector<HTMLElement>('[data-fp="zone"]');
    const core = panel.querySelector<HTMLElement>('[data-fp="core"]');
    const marker = panel.querySelector<HTMLElement>('[data-fp="marker"]');
    const prog = panel.querySelector<HTMLElement>('[data-fp="prog"]');
    if (zone) {
      zone.style.left = `${((f.zoneCenter - f.zoneHalf) * 100).toFixed(1)}%`;
      zone.style.width = `${(f.zoneHalf * 200).toFixed(1)}%`;
    }
    if (core) {
      core.style.left = `${((f.zoneCenter - f.coreHalf) * 100).toFixed(1)}%`;
      core.style.width = `${(f.coreHalf * 200).toFixed(1)}%`;
    }
    if (marker) marker.style.left = `${(f.marker * 100).toFixed(1)}%`;
    if (prog) prog.style.width = `${(f.progress * 100).toFixed(1)}%`;
    setPanelText(
      statEl,
      `收线进度 ${Math.round(f.progress * 100)}% · 绿区停留 ${Math.round(f.inZoneRatio * 100)}%（≥80% 完美）`,
    );
  }

  // ================================================================ touch controls

  private setupTouchControls(): void {
    const layer = byId('touch-layer');
    if (layer.dataset.ready === '1') return;
    layer.dataset.ready = '1';
    layer.innerHTML = `
      <div class="touch-stick" id="touch-stick" aria-label="移动摇杆">
        <div class="touch-stick-knob" id="touch-stick-knob"></div>
        <span class="touch-stick-label">移动</span>
      </div>
      <div class="touch-buttons">
        <button type="button" class="tbtn tbtn-sm" tabindex="-1" data-touch="lock">锁定</button>
        <button type="button" class="tbtn tbtn-sm" tabindex="-1" data-touch="switch">切换</button>
        <button type="button" class="tbtn tbtn-sm" tabindex="-1" data-touch="interact">互动</button>
        <button type="button" class="tbtn tbtn-sm tbtn-parry" tabindex="-1" data-touch="parry">弹反</button>
        <button type="button" class="tbtn tbtn-dodge" tabindex="-1" data-touch="dodge">闪避</button>
        <button type="button" class="tbtn tbtn-attack" tabindex="-1" data-touch="attack">攻击</button>
        <button type="button" class="tbtn tbtn-skill" tabindex="-1" data-touch="skill">技能</button>
        <button type="button" class="tbtn tbtn-ult" tabindex="-1" data-touch="ult">大招</button>
      </div>
    `;
    const stick = layer.querySelector<HTMLElement>('#touch-stick');
    const knob = layer.querySelector<HTMLElement>('#touch-stick-knob');
    if (stick && knob) {
      let activeId: number | null = null;
      const resetStick = () => {
        activeId = null;
        knob.style.transform = 'translate(0px, 0px)';
        this.scene?.setTouchMove(0, 0);
      };
      const updateStick = (clientX: number, clientY: number) => {
        const rect = stick.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const maxR = rect.width * 0.34;
        let dx = clientX - cx;
        let dy = clientY - cy;
        const len = Math.hypot(dx, dy);
        if (len > maxR) {
          dx = (dx / len) * maxR;
          dy = (dy / len) * maxR;
        }
        knob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
        this.scene?.setTouchMove(dx / maxR, dy / maxR);
      };
      stick.addEventListener(
        'pointerdown',
        (e) => {
          e.preventDefault();
          e.stopPropagation();
          activeId = e.pointerId;
          try {
            stick.setPointerCapture(e.pointerId);
          } catch {
            // ignore
          }
          updateStick(e.clientX, e.clientY);
        },
        { passive: false },
      );
      stick.addEventListener(
        'pointermove',
        (e) => {
          if (activeId !== e.pointerId) return;
          e.preventDefault();
          updateStick(e.clientX, e.clientY);
        },
        { passive: false },
      );
      const endStick = (e: PointerEvent) => {
        if (activeId !== e.pointerId) return;
        endStickReset();
      };
      const endStickReset = () => resetStick();
      stick.addEventListener('pointerup', endStick);
      stick.addEventListener('pointercancel', endStick);
      stick.addEventListener('lostpointercapture', () => {
        if (activeId !== null) resetStick();
      });
      window.addEventListener('blur', () => resetStick());
    }

    layer.querySelectorAll<HTMLElement>('[data-touch]').forEach((btn) => {
      const action = btn.dataset.touch;
      if (!action) return;
      if (action === 'parry') {
        btn.addEventListener(
          'pointerdown',
          (e) => {
            e.preventDefault();
            e.stopPropagation();
            btn.classList.add('pressed');
            this.scene?.setTouchParry(true);
          },
          { passive: false },
        );
        const release = () => {
          btn.classList.remove('pressed');
          this.scene?.setTouchParry(false);
        };
        btn.addEventListener('pointerup', release);
        btn.addEventListener('pointercancel', release);
        btn.addEventListener('pointerleave', release);
        return;
      }
      btn.addEventListener(
        'pointerdown',
        (e) => {
          e.preventDefault();
          e.stopPropagation();
          btn.classList.add('pressed');
          this.handleTouchAction(action);
        },
        { passive: false },
      );
      const release = () => {
        btn.classList.remove('pressed');
        if (action === 'attack') this.scene?.setTouchReelHold(false);
      };
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('pointerleave', release);
    });
  }

  private handleTouchAction(action: string): void {
    const scene = this.scene;
    if (!scene || this.modalKind) return;
    switch (action) {
      case 'attack': {
        const snap = scene.getSnapshot();
        if (snap.fishing.phase === 'tension') {
          scene.setTouchReelHold(true);
        } else {
          scene.touchAttack();
        }
        break;
      }
      case 'skill':
        scene.touchSkill();
        break;
      case 'ult':
        scene.touchUlt();
        break;
      case 'dodge':
        scene.touchDodge();
        break;
      case 'lock':
        scene.touchLock();
        break;
      case 'switch':
        scene.touchSwitch();
        break;
      case 'interact':
        scene.touchInteract();
        break;
      default:
        break;
    }
  }
}

function countBuildingsAll(state: RunState): number {
  return state.buildings.filter((b) => b.hp > 0).length;
}

function setPanelText(el: HTMLElement | null, text: string): void {
  if (el && el.textContent !== text) el.textContent = text;
}
