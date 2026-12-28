import Phaser from 'phaser';
import { sfx } from './audio';
import type {
  ActorSnapshot,
  BuildingSnapshot,
  CloudSnapshot,
  EnemySnapshot,
  GameApi,
  GameSnapshot,
  FishingSnapshot,
} from './bridge';
import {
  BUILDINGS,
  CLOUDS,
  CORE,
  DAY_DURATION,
  ISLAND,
  ISLAND_BOUNDS,
  ITEMS,
  NIGHT_START,
  QUALITIES,
} from './data';
import { getGameApi } from './bridge';
import {
  addItem,
  buildingRectPx,
  buildCostFor,
  canAfford,
  canMoveBuilding,
  canPlaceBuilding,
  clampToIsland,
  consumeItems,
  consumeOneForEat,
  coreRectPx,
  countItem,
  equipHpBonus,
  getPhase,
  islandCellAt,
  moveBuilding,
  placeBuilding,
  startNextDay,
  type Rect,
} from './logic';
import {
  biteDelayRange,
  effectiveCastCloudType,
  rollCatchReward,
  rollCloudType,
  tensionConfig,
  zoneCenterAt,
} from './fishing';
import { mulberry32, rngFrom, type Rng } from './rng';
import { preloadClay, useClayTheme } from './clay';
import { activeTheme } from './style-theme';
import { createAllTextures, createPlayerOutfitTexture } from './textures';
import type {
  BuildingInstance,
  BuildingType,
  CloudType,
  ItemId,
  RunState,
} from './types';

const FONT =
  '"Microsoft YaHei", "PingFang SC", "Noto Sans SC", "Heiti SC", "SimHei", sans-serif';

type FishingPhase = 'idle' | 'charging' | 'waiting' | 'bite' | 'tension';

interface Actor {
  kind: 'player' | 'lvbu';
  name: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  speed: number;
  dmg: [number, number, number];
  range: number;
  arc: number;
  atkInterval: number;
  skillDmg: number;
  skillRange: number;
  skillCd: number;
  skillCdMax: number;
  ultDmg: number;
  ultRange: number;
  ultCd: number;
  ultCdMax: number;
  facing: number;
  attackCd: number;
  comboIndex: number;
  comboTimer: number;
  recovery: number;
  attackAnim: number;
  dodgeCd: number;
  dodgeTime: number;
  dodgeVx: number;
  dodgeVy: number;
  invuln: number;
  parryTime: number;
  blocking: boolean;
  dead: boolean;
  respawnTimer: number;
  hitFlash: number;
  buffTimer: number;
  walkTimer: number;
  moving: boolean;
  isLeader: boolean;
  aiAttackCd: number;
  texPrefix: string;
  height: number;
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Ellipse;
  respawnPoint: { x: number; y: number };
}

type EnemyState = 'move' | 'windup' | 'recover' | 'stunned' | 'dead';

interface Enemy {
  id: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  dmg: number;
  speed: number;
  state: EnemyState;
  stateTime: number;
  windupTime: number;
  stunTime: number;
  attackCd: number;
  retarget: number;
  target: string;
  facing: number;
  hitFlash: number;
  walkTimer: number;
  moving: boolean;
  remove: boolean;
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Ellipse;
}

interface CloudEntity {
  id: number;
  type: CloudType;
  x: number;
  baseY: number;
  speed: number;
  bobPhase: number;
  sprite: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
}

interface BuildingView {
  img: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Ellipse;
}

interface FishingState {
  phase: FishingPhase;
  targetCloudId: number | null;
  aimType: CloudType | null;
  waitLeft: number;
  biteLeft: number;
  charge: number;
  marker: number;
  zoneCenter: number;
  zoneHalf: number;
  coreHalf: number;
  progress: number;
  inZoneTime: number;
  totalTime: number;
  ratio: number;
  tensionElapsed: number;
  phaseOffset: number;
}

interface GhostInfo {
  col: number;
  row: number;
  rect: Rect;
  valid: boolean;
}

function pointRectDistance(x: number, y: number, r: Rect): number {
  const dx = Math.max(r.x - x, 0, x - (r.x + r.w));
  const dy = Math.max(r.y - y, 0, y - (r.y + r.h));
  return Math.hypot(dx, dy);
}

function circleRectHit(x: number, y: number, radius: number, r: Rect): boolean {
  const cx = Math.max(r.x, Math.min(x, r.x + r.w));
  const cy = Math.max(r.y, Math.min(y, r.y + r.h));
  return Math.hypot(x - cx, y - cy) < radius;
}

function angleDiff(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export class GameScene extends Phaser.Scene {
  private state!: RunState;
  private api!: GameApi;

  private elapsed = 0;
  private uiPaused = false;
  private visualSnap = false;
  private transitioning = false;
  private waveInProgress = false;
  private lockTargetId: number | null = null;

  private bgDay!: Phaser.GameObjects.Image;
  private bgDusk!: Phaser.GameObjects.Image;
  private bgNight!: Phaser.GameObjects.Image;
  private duskAlpha = 0;
  private nightAlpha = 0;
  private nightTint!: Phaser.GameObjects.Rectangle;
  private moon!: Phaser.GameObjects.Image;
  private moonGlow!: Phaser.GameObjects.Image;
  private coreGlows: Phaser.GameObjects.Image[] = [];
  private coreImage!: Phaser.GameObjects.Image;
  private coreShadow!: Phaser.GameObjects.Ellipse;

  private player!: Actor;
  private lvbu: Actor | null = null;
  private activeLeader: 'player' | 'lvbu' = 'player';
  private actorsGroup: Actor[] = [];

  private enemies: Enemy[] = [];
  private nextEnemyId = 1;

  private clouds: CloudEntity[] = [];
  private nextCloudId = 1;
  private cloudRng!: Rng;

  private buildingViews = new Map<number, BuildingView>();

  private barsGfx!: Phaser.GameObjects.Graphics;
  private fxGfx!: Phaser.GameObjects.Graphics;
  private ghostGfx!: Phaser.GameObjects.Graphics;
  private fishingGfx!: Phaser.GameObjects.Graphics;
  private fishingTitle!: Phaser.GameObjects.Text;
  private fishingSub!: Phaser.GameObjects.Text;
  private fishingFootL!: Phaser.GameObjects.Text;
  private fishingFootR!: Phaser.GameObjects.Text;
  private ghostSprite!: Phaser.GameObjects.Image;

  private keys!: {
    up: Phaser.Input.Keyboard.Key;
    down: Phaser.Input.Keyboard.Key;
    left: Phaser.Input.Keyboard.Key;
    right: Phaser.Input.Keyboard.Key;
    up2: Phaser.Input.Keyboard.Key;
    down2: Phaser.Input.Keyboard.Key;
    left2: Phaser.Input.Keyboard.Key;
    right2: Phaser.Input.Keyboard.Key;
    shift: Phaser.Input.Keyboard.Key;
  };

  private pointerX = 320;
  private pointerY = 180;
  private pointerInWorld = false;
  private pointerHold = false;
  private touchReelHold = false;
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchParryHeld = false;
  private touchParryJustPressed = false;
  private towerTimers = new Map<number, number>();
  private lastCursor = '';
  private touchUi = false;

  private buildSelection: BuildingType | null = null;
  private moveMode = false;
  private moveBuildingId: number | null = null;

  private fishing: FishingState = {
    phase: 'idle',
    targetCloudId: null,
    aimType: null,
    waitLeft: 0,
    biteLeft: 0,
    charge: 0,
    marker: 0.5,
    zoneCenter: 0.5,
    zoneHalf: 0.165,
    coreHalf: 0.065,
    progress: 0,
    inZoneTime: 0,
    totalTime: 0,
    ratio: 0,
    tensionElapsed: 0,
    phaseOffset: 0,
  };

  constructor() {
    super('GameScene');
  }

  init(data?: { state?: RunState; api?: GameApi }): void {
    const api = data?.api ?? getGameApi();
    if (!api) throw new Error('GameScene requires a GameApi');
    this.api = api;
    this.state = data?.state ?? api.getState();
  }

  preload(): void {
    if (useClayTheme()) preloadClay(this);
  }

  create(): void {
    createAllTextures(this);
    createPlayerOutfitTexture(this, this.state.equipment);
    this.cameras.main.setZoom(2);
    this.cameras.main.centerOn(320, 180);
    this.cameras.main.setRoundPixels(true);
    this.input.mouse?.disableContextMenu();
    this.touchUi = false;

    this.cloudRng = rngFrom(this.state.seed, 'clouds');
    this.elapsed = 0;
    this.uiPaused = false;
    this.waveInProgress = false;
    this.lockTargetId = null;
    this.buildSelection = null;
    this.activeLeader = 'player';
    this.enemies = [];
    this.nextEnemyId = 1;
    this.clouds = [];
    this.nextCloudId = 1;
    this.buildingViews.clear();
    this.actorsGroup = [];
    this.coreGlows = [];
    this.pointerX = 320;
    this.pointerY = 180;
    this.pointerHold = false;
    this.touchReelHold = false;
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.touchParryHeld = false;
    this.touchParryJustPressed = false;
    this.towerTimers.clear();
    this.pointerInWorld = false;
    this.transitioning = false;
    this.clearFishingState();

    this.createBackground();
    this.createIsland();
    this.createCore();
    this.createActors();
    this.createClouds();
    this.createOverlayObjects();
    this.setupInput();
    this.syncBuildingViews();
    this.updateVisualPhase(0.016, true);
    this.drawFx();

    if (this.state.time >= DAY_DURATION) this.state.time = DAY_DURATION - 1;
    this.api.onSceneReady();
    this.api.notifyState();
  }

  // ---------------------------------------------------------------- setup

  private createBackground(): void {
    this.bgDay = this.add.image(320, 180, 'bg-day').setScale(0.5).setDepth(-100);
    this.bgDusk = this.add.image(320, 180, 'bg-dusk').setScale(0.5).setDepth(-99).setAlpha(0);
    this.bgNight = this.add.image(320, 180, 'bg-night').setScale(0.5).setDepth(-98).setAlpha(0);

    const bigClouds: [number, number, string, number, number][] = [
      [48, 304, '#ffffff', 4.2, -74],
      [602, 300, '#ffffff', 4.4, -73],
      [118, 348, '#e2f3ff', 3.2, -72],
      [534, 350, '#e2f3ff', 3.4, -72],
      [8, 168, '#d4ecfb', 2.8, -71],
      [632, 190, '#d4ecfb', 2.8, -71],
      [282, 356, '#edf7ff', 3, -70],
    ];
    bigClouds.forEach(([x, y, tint, scale, depth], i) => {
      const img = this.add
        .image(x, y, 'cloud-white')
        .setTint(Phaser.Display.Color.HexStringToColor(tint).color)
        .setScale(scale * 0.5)
        .setAlpha(0.86)
        .setDepth(depth);
      this.tweens.add({
        targets: img,
        y: y + 4,
        duration: 2400 + i * 260,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    });
  }

  private createIsland(): void {
    this.add.image(320, 318, 'island-under').setOrigin(0.5, 0).setScale(0.5).setDepth(-40);

    if (useClayTheme()) {
      this.add
        .image(ISLAND.x + (ISLAND.cols * ISLAND.tile) / 2, ISLAND.y + (ISLAND.rows * ISLAND.tile) / 2, 'ground')
        .setScale(0.5)
        .setDepth(0);
    } else {
      for (let row = 0; row < ISLAND.rows; row += 1) {
        for (let col = 0; col < ISLAND.cols; col += 1) {
          const variant = (col * 5 + row * 3 + ((col * row) % 4)) % 4;
          this.add
            .image(ISLAND.x + col * ISLAND.tile + 16, ISLAND.y + row * ISLAND.tile + 16, `grass-${variant}`)
            .setScale(0.5)
            .setDepth(0);
        }
      }
    }

    const rim = this.add.graphics().setDepth(5);
    this.drawIslandRim(rim);
  }

  private drawIslandRim(rim: Phaser.GameObjects.Graphics): void {
    const L = ISLAND_BOUNDS.left;
    const R = ISLAND_BOUNDS.right;
    const T = ISLAND_BOUNDS.top;
    const B = ISLAND_BOUNDS.bottom;
    const W = R - L;
    const H = B - T;
    if (useClayTheme()) {
      // 黏土画风：圆润草唇 + 扇贝边
      rim.fillStyle(0xb8ef86, 0.9);
      rim.fillRect(L + 3, T, W - 6, 2);
      rim.fillStyle(0x7fd25a, 0.95);
      rim.fillRect(L, T + 2, W, 2);
      rim.fillStyle(0x63b649, 0.9);
      rim.fillRect(L, T + 2, 3, H - 8);
      rim.fillRect(R - 3, T + 2, 3, H - 8);
      rim.fillStyle(0x57a842, 1);
      rim.fillRoundedRect(L - 3, B - 9, W + 6, 13, 6);
      rim.fillStyle(0x7ccf58, 1);
      rim.fillRoundedRect(L - 2, B - 9, W + 4, 6, 3);
      rim.fillStyle(0xa5e67c, 0.85);
      rim.fillRect(L + 10, B - 9, W - 20, 2);
      for (let x = L + 10; x <= R - 10; x += 22) {
        rim.fillStyle(0x57a842, 1);
        rim.fillCircle(x, B + 2, 4);
        rim.fillStyle(0x79cd57, 1);
        rim.fillCircle(x - 1, B + 1, 2);
      }
      return;
    }
    const th = activeTheme();
    if (!th) {
      // 默认外观：草皮边缘与浮岛土沿
      rim.fillStyle(0x9adb69, 0.9);
      rim.fillRect(L, T, W, 3);
      rim.fillStyle(0x4f7d3c, 0.95);
      rim.fillRect(L, B - 4, W, 6);
      rim.fillStyle(0x6b4a3b, 0.95);
      rim.fillRect(L + 4, B + 2, W - 8, 5);
      rim.fillStyle(0x3f2f2c, 0.75);
      rim.fillRect(L, T, 3, 256);
      rim.fillRect(R - 3, T, 3, 256);
      for (let x = L + 10; x < R - 6; x += 22) {
        rim.fillStyle(0x5c9446, 0.9);
        rim.fillRect(x, B - 2, 9, 3);
        rim.fillStyle(0x3f6f36, 0.9);
        rim.fillRect(x + 5, B + 1, 2, 4);
      }
      return;
    }
    const c = th.rim;
    const col = (hex: string) => Phaser.Display.Color.HexStringToColor(hex).color;
    if (c.outline) {
      rim.fillStyle(col(c.outline), 0.92);
      rim.fillRect(L - 2, T - 2, W + 4, 2);
      rim.fillRect(L - 2, T, 2, H + 3);
      rim.fillRect(R, T, 2, H + 3);
      rim.fillRect(L - 2, B + 5, W + 4, 2);
    }
    // 顶部草沿高光
    rim.fillStyle(col(c.topHi), 1);
    rim.fillRect(L, T, W, 1);
    rim.fillStyle(col(c.topLip), 1);
    rim.fillRect(L, T + 1, W, 2);
    // 底部：草垂沿 + 土壤分层
    rim.fillStyle(col(c.grassHang), 1);
    rim.fillRect(L, B - 4, W, 4);
    rim.fillStyle(col(c.sideDark), 0.55);
    rim.fillRect(L, B - 1, W, 1);
    rim.fillStyle(col(c.soilHi), 1);
    rim.fillRect(L + 2, B, W - 4, 1);
    rim.fillStyle(col(c.soil), 1);
    rim.fillRect(L + 2, B + 1, W - 4, 3);
    rim.fillStyle(col(c.soilLo), 1);
    rim.fillRect(L + 2, B + 4, W - 4, 1);
    rim.fillStyle(col(c.rock), 1);
    rim.fillRect(L + 4, B + 5, W - 8, 1);
    // 左右侧面
    rim.fillStyle(col(c.sideLight), 0.95);
    rim.fillRect(L, T + 3, 2, H - 7);
    rim.fillStyle(col(c.sideDark), 0.95);
    rim.fillRect(R - 2, T + 3, 2, H - 7);
    // 草垂丝与土壤小石
    for (let x = L + 12; x < R - 8; x += 26) {
      rim.fillStyle(col(c.grassHang), 1);
      rim.fillRect(x, B, 10, 2);
      rim.fillStyle(col(c.sideDark), 0.85);
      rim.fillRect(x + 6, B + 2, 2, 3);
    }
    for (let x = L + 22; x < R - 14; x += 44) {
      rim.fillStyle(col(c.rock), 0.9);
      rim.fillRect(x, B + 2, 4, 2);
    }
  }

  private createCore(): void {
    const rect = coreRectPx();
    this.coreShadow = this.add.ellipse(rect.cx, rect.y + rect.h - 2, rect.w * 0.9, 22, 0x1f2540, 0.25).setDepth(90);
    this.coreImage = this.add
      .image(rect.cx, rect.y + rect.h + 8, 'core')
      .setOrigin(0.5, 1)
      .setScale(0.5)
      .setDepth(100 + rect.y + rect.h);
  }

  private createOverlayObjects(): void {
    this.nightTint = this.add
      .rectangle(320, 180, 640, 360, 0x0d1438, 0)
      .setDepth(850)
      .setOrigin(0.5);
    this.moonGlow = this.add
      .image(584, 42, 'moon-glow')
      .setDepth(856)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0)
      .setScale(0.8);
    this.moon = this.add.image(584, 42, 'moon').setScale(0.5).setDepth(857).setAlpha(0);

    const coreRect = coreRectPx();
    // 岛心两扇窗的暖光（位于夜色遮罩之上）
    const leftGlow = this.add
      .image(coreRect.x + 25, coreRect.y + 62, 'glow')
      .setScale(0.5)
      .setDepth(855)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0);
    const rightGlow = this.add
      .image(coreRect.x + 71, coreRect.y + 62, 'glow')
      .setScale(0.5)
      .setDepth(855)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0);
    this.coreGlows = [leftGlow, rightGlow];

    this.fishingTitle = this.add
      .text(320, 330, '', {
        fontFamily: FONT,
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#fff7dc',
        stroke: '#1b2444',
        strokeThickness: 4,
        resolution: 2,
      })
      .setOrigin(0.5)
      .setDepth(1110)
      .setVisible(false);
    this.fishingSub = this.add
      .text(320, 346, '', {
        fontFamily: FONT,
        fontSize: '10px',
        color: '#d7e6ff',
        stroke: '#1b2444',
        strokeThickness: 3,
        resolution: 2,
      })
      .setOrigin(0.5)
      .setDepth(1110)
      .setVisible(false);
    this.fishingFootL = this.add
      .text(142, 336, '', {
        fontFamily: FONT,
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#e6f4ff',
        resolution: 2,
      })
      .setOrigin(0, 0)
      .setDepth(1110)
      .setVisible(false);
    this.fishingFootR = this.add
      .text(498, 336, '', {
        fontFamily: FONT,
        fontSize: '10px',
        color: '#bfe8ff',
        resolution: 2,
      })
      .setOrigin(1, 0)
      .setDepth(1110)
      .setVisible(false);

    this.fishingGfx = this.add.graphics().setDepth(1100);
    this.barsGfx = this.add.graphics().setDepth(1000);
    this.fxGfx = this.add.graphics().setDepth(700);
    this.ghostGfx = this.add.graphics().setDepth(810);
    this.ghostSprite = this.add
      .image(0, 0, 'bld-dock')
      .setOrigin(0.5, 1)
      .setScale(0.39)
      .setDepth(820)
      .setVisible(false)
      .setAlpha(0.78);
  }

  private createClouds(): void {
    const xs = [58, 204, 352, 508];
    for (let i = 0; i < xs.length; i += 1) {
      const x = xs[i] + (i === xs.length - 1 ? 30 : 0);
      const baseY = 26 + (i % 2) * 5;
      const type = rollCloudType(this.state.talent, this.state.trait, this.cloudRng, this.state.lvbuOwned);
      const cloud: CloudEntity = {
        id: this.nextCloudId++,
        type,
        x,
        baseY,
        speed: 7 + this.cloudRng() * 8,
        bobPhase: this.cloudRng() * Math.PI * 2,
        sprite: this.add.image(x, baseY, `cloud-${type}`).setScale(0.5).setDepth(500),
        label: this.add
          .text(x, baseY + 16, CLOUDS[type].name, {
            fontFamily: FONT,
            fontSize: '9px',
            fontStyle: 'bold',
            color: '#ffe9a8',
            backgroundColor: 'rgba(22,32,63,0.88)',
            padding: { x: 4, y: 2 },
            resolution: 2,
          })
          .setOrigin(0.5, 0)
          .setDepth(501),
      };
      this.applyCloudVisual(cloud);
      this.clouds.push(cloud);
    }
  }

  private setupInput(): void {
    const kb = this.input.keyboard;
    if (kb) {
      this.keys = kb.addKeys({
        up: 'W',
        down: 'S',
        left: 'A',
        right: 'D',
        up2: 'UP',
        down2: 'DOWN',
        left2: 'LEFT',
        right2: 'RIGHT',
        shift: 'SHIFT',
      }) as unknown as GameScene['keys'];

      kb.on('keydown-Q', (event: KeyboardEvent) => {
        if (event.repeat) return;
        this.onLockKey();
      });
      kb.on('keydown-R', (event: KeyboardEvent) => {
        if (event.repeat) return;
        this.onUltKey();
      });
      kb.on('keydown-E', (event: KeyboardEvent) => {
        if (event.repeat) return;
        this.onInteractKey();
      });
      kb.on('keydown-F', (event: KeyboardEvent) => {
        if (event.repeat) return;
        this.castNearestCloud();
      });
      kb.on('keydown-SPACE', (event: KeyboardEvent) => {
        if (event.repeat) return;
        this.onSpaceKey();
      });
    }

    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => this.onPointerDown(pointer));
    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      this.pointerX = pointer.worldX;
      this.pointerY = pointer.worldY;
      this.pointerInWorld = true;
    });
    this.input.on('gameout', () => {
      this.pointerInWorld = false;
    });
    this.input.on('gameover', () => {
      this.pointerInWorld = true;
    });

    const onWindowUp = (event: PointerEvent) => {
      this.handlePointerRelease(event);
    };
    const onWindowBlur = () => {
      this.pointerHold = false;
      this.touchReelHold = false;
      if (this.fishing.phase === 'charging') this.cancelCharge();
    };
    window.addEventListener('pointerup', onWindowUp);
    window.addEventListener('pointercancel', onWindowUp);
    window.addEventListener('blur', onWindowBlur);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      window.removeEventListener('pointerup', onWindowUp);
      window.removeEventListener('pointercancel', onWindowUp);
      window.removeEventListener('blur', onWindowBlur);
    });
  }

  // ---------------------------------------------------------------- actors

  private createActors(): void {
    this.actorsGroup = [];
    this.lvbu = null;
    this.activeLeader = 'player';
    const spawn = this.findFreeSpotNear(ISLAND.x + 6.5 * ISLAND.tile, ISLAND.y + 6.5 * ISLAND.tile);
    const p = this.createActor('player', spawn.x, spawn.y);
    p.respawnPoint = { x: spawn.x, y: spawn.y };
    this.player = p;
    this.actorsGroup.push(p);
    if (this.state.lvbuOwned) this.spawnLvBu(true);
  }

  private createActor(kind: 'player' | 'lvbu', x: number, y: number): Actor {
    const isLvbu = kind === 'lvbu';
    const texPrefix = isLvbu ? 'lvbu' : 'player-fit';
    const baseHp = isLvbu ? 200 : 120 + equipHpBonus(this.state.equipment);
    const shadow = this.add.ellipse(x, y + 1, isLvbu ? 24 : 20, 7, 0x1f2540, 0.28).setDepth(90);
    const sprite = this.add.sprite(x, y + 2, `${texPrefix}-0`).setOrigin(0.5, 1).setScale(0.5);
    sprite.setDepth(100 + y);
    const actor: Actor = {
      kind,
      name: isLvbu ? '吕布' : '岛主',
      x,
      y,
      hp: baseHp,
      maxHp: baseHp,
      speed: isLvbu ? 118 : 128,
      dmg: isLvbu ? [24, 28, 40] : [16, 17, 26],
      range: isLvbu ? 62 : 52,
      arc: isLvbu ? 2.35 : 2.15,
      atkInterval: isLvbu ? 0.48 : 0.36,
      skillDmg: isLvbu ? 36 : 30,
      skillRange: isLvbu ? 78 : 68,
      skillCd: 0,
      skillCdMax: isLvbu ? 5 : 4,
      ultDmg: isLvbu ? 60 : 46,
      ultRange: isLvbu ? 96 : 84,
      ultCd: 0,
      ultCdMax: isLvbu ? 20 : 18,
      facing: 0,
      attackCd: 0,
      comboIndex: 0,
      comboTimer: 0,
      recovery: 0,
      attackAnim: 0,
      dodgeCd: 0,
      dodgeTime: 0,
      dodgeVx: 0,
      dodgeVy: 0,
      invuln: 0,
      parryTime: 0,
      blocking: false,
      dead: false,
      respawnTimer: 0,
      hitFlash: 0,
      buffTimer: 0,
      walkTimer: 0,
      moving: false,
      isLeader: kind === 'player',
      aiAttackCd: 0,
      texPrefix,
      height: isLvbu ? 48 : 38,
      sprite,
      shadow,
      respawnPoint: { x, y },
    };
    return actor;
  }

  private spawnLvBu(silent = false): void {
    if (this.lvbu) return;
    const core = coreRectPx();
    const spot = this.findFreeSpotNear(core.cx + 54, core.y + core.h + 24);
    const lvbu = this.createActor('lvbu', spot.x, spot.y);
    lvbu.respawnPoint = { x: spot.x, y: spot.y };
    this.lvbu = lvbu;
    this.actorsGroup.push(lvbu);
    if (!silent) {
      this.burst(lvbu.x, lvbu.y - 20, 0xffd166, 18, 150);
      this.floatText(lvbu.x, lvbu.y - 62, '吕布 参上！', '#ffd166', 15);
    }
  }

  private findFreeSpotNear(x: number, y: number): { x: number; y: number } {
    const offsets: [number, number][] = [
      [0, 0],
      [0, -18],
      [18, 0],
      [-18, 0],
      [0, 18],
      [20, 20],
      [-20, 20],
      [20, -20],
      [-20, -20],
      [36, 0],
      [-36, 0],
      [0, 36],
      [0, -36],
    ];
    for (const [ox, oy] of offsets) {
      const cand = clampToIsland(x + ox, y + oy, 14);
      if (this.canStand(cand.x, cand.y)) return cand;
    }
    for (let row = ISLAND.rows - 1; row >= 0; row -= 1) {
      for (let col = ISLAND.cols - 1; col >= 0; col -= 1) {
        const cx = ISLAND.x + col * ISLAND.tile + 16;
        const cy = ISLAND.y + row * ISLAND.tile + 22;
        if (this.canStand(cx, cy)) return { x: cx, y: cy };
      }
    }
    return { x: ISLAND.x + 6.5 * ISLAND.tile, y: ISLAND.y + 6.5 * ISLAND.tile };
  }

  private canStand(x: number, y: number): boolean {
    if (
      x < ISLAND_BOUNDS.left + 9 ||
      x > ISLAND_BOUNDS.right - 9 ||
      y < ISLAND_BOUNDS.top + 14 ||
      y > ISLAND_BOUNDS.bottom - 5
    ) {
      return false;
    }
    const r = 7;
    if (circleRectHit(x, y - 2, r, coreRectPx())) return false;
    for (const b of this.state.buildings) {
      if (b.hp <= 0) continue;
      if (circleRectHit(x, y - 2, r, buildingRectPx(b))) return false;
    }
    return true;
  }

  private tryMove(actor: Actor, dx: number, dy: number): boolean {
    let moved = false;
    const nx = actor.x + dx;
    if (this.canStand(nx, actor.y)) {
      actor.x = nx;
      moved = true;
    }
    const ny = actor.y + dy;
    if (this.canStand(actor.x, ny)) {
      actor.y = ny;
      moved = true;
    }
    return moved;
  }

  private moveToward(actor: Actor, tx: number, ty: number, speed: number, dt: number, stopDist = 0): boolean {
    const dx = tx - actor.x;
    const dy = ty - actor.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= stopDist || dist < 0.01) return false;
    const ux = dx / dist;
    const uy = dy / dist;
    const ox = actor.x;
    const oy = actor.y;
    let moved = this.tryMove(actor, ux * speed * dt, uy * speed * dt);
    const progressed = Math.hypot(actor.x - ox, actor.y - oy);
    if (!moved || progressed < speed * dt * 0.35) {
      // 被建筑或岛心挡住时，尝试沿垂直方向绕行
      const side = (this.elapsed + actor.x * 0.01) % 2 < 1 ? 1 : -1;
      this.tryMove(actor, (-uy * side) * speed * dt, (ux * side) * speed * dt);
      this.tryMove(actor, ux * speed * dt * 0.5, uy * speed * dt * 0.5);
      moved = true;
    }
    return moved;
  }

  private getActors(): Actor[] {
    return this.actorsGroup.filter((a) => a.kind === 'player' || this.lvbu !== null);
  }

  private activeActor(): Actor {
    if (this.activeLeader === 'lvbu' && this.lvbu) return this.lvbu;
    return this.player;
  }

  // ---------------------------------------------------------------- clouds

  private applyCloudVisual(cloud: CloudEntity): void {
    cloud.sprite.setTexture(`cloud-${cloud.type}`).setScale(0.5);
    const labelColors: Record<CloudType, string> = {
      white: '#fff7dc',
      rain: '#bfe6ff',
      color: '#ffd0f0',
      gold: '#ffe27a',
      black: '#ffb0b0',
    };
    cloud.label
      .setText(CLOUDS[cloud.type].name)
      .setColor(labelColors[cloud.type])
      .setBackgroundColor(cloud.type === 'black' ? 'rgba(58,20,32,0.9)' : 'rgba(22,32,63,0.88)');
  }

  private setCloudType(cloud: CloudEntity, type: CloudType): void {
    cloud.type = type;
    this.applyCloudVisual(cloud);
  }

  private rerollCloud(cloud: CloudEntity): void {
    const type = rollCloudType(
      this.state.talent,
      this.state.trait,
      this.cloudRng,
      this.state.lvbuOwned,
    );
    this.setCloudType(cloud, type);
    cloud.baseY = 25 + (cloud.id % 2) * 5;
    cloud.speed = 7 + this.cloudRng() * 8;
    cloud.bobPhase = this.cloudRng() * Math.PI * 2;
  }

  private updateClouds(dt: number): void {
    const targeted = this.fishing.phase !== 'idle' ? this.fishing.targetCloudId : null;
    for (const cloud of this.clouds) {
      const frozen = targeted === cloud.id && this.fishing.phase !== 'charging';
      if (!frozen) {
        cloud.x += cloud.speed * dt;
        if (cloud.x > 704) {
          if (targeted === cloud.id) {
            cloud.x = 704;
          } else {
            cloud.x = -54;
            this.rerollCloud(cloud);
          }
        }
      }
      const bob = Math.sin(this.elapsed * 1.3 + cloud.bobPhase) * 1.6;
      cloud.sprite.setPosition(Math.round(cloud.x), Math.round(cloud.baseY + bob));
      cloud.label.setPosition(Math.round(cloud.x), Math.round(cloud.baseY + bob + 16));
    }
  }

  private findCloudAt(x: number, y: number): CloudEntity | null {
    for (let i = this.clouds.length - 1; i >= 0; i -= 1) {
      const cloud = this.clouds[i];
      if (Math.abs(x - cloud.x) <= 38 && y >= cloud.baseY - 26 && y <= cloud.baseY + 36) {
        return cloud;
      }
    }
    return null;
  }

  private getCloudById(id: number | null): CloudEntity | null {
    if (id === null) return null;
    return this.clouds.find((c) => c.id === id) ?? null;
  }

  // ---------------------------------------------------------------- fishing

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.uiPaused) return;
    this.pointerX = pointer.worldX;
    this.pointerY = pointer.worldY;
    this.pointerInWorld = true;
    const right = pointer.rightButtonDown();

    if (right) {
      if (this.moveMode) {
        if (this.moveBuildingId !== null) {
          this.moveBuildingId = null;
          sfx.play('click');
          this.api.onMoveModeChanged?.(true, null);
        } else {
          this.cancelMoveMode();
        }
        return;
      }
      if (this.buildSelection) {
        this.cancelBuildMode();
        return;
      }
      if (this.waveInProgress || this.enemies.some((e) => e.state !== 'dead')) {
        this.onSkillInput();
      }
      return;
    }

    if (this.moveMode) {
      this.onMoveClick(pointer.worldX, pointer.worldY);
      return;
    }

    if (this.buildSelection) {
      this.tryPlaceAtPointer(pointer.worldX, pointer.worldY);
      return;
    }

    if (this.fishing.phase === 'bite') {
      this.hookNow();
      return;
    }
    if (this.fishing.phase === 'tension') {
      this.pointerHold = true;
      return;
    }
    if (this.fishing.phase === 'charging' || this.fishing.phase === 'waiting') {
      return;
    }

    const core = coreRectPx();
    const px = pointer.worldX;
    const py = pointer.worldY;
    if (core.x <= px && px <= core.x + core.w && core.y <= py && py <= core.y + core.h + 10) {
      this.api.openCoreMenu();
      return;
    }

    const phase = getPhase(this.state.time);
    if (phase !== 'night') {
      const cloud = this.findCloudAt(px, py);
      if (cloud) this.beginCharge(cloud);
      return;
    }

    this.onAttackInput();
  }

  private handlePointerRelease(_event: PointerEvent): void {
    if (this.fishing.phase === 'charging') {
      this.finishCharge();
    }
    this.pointerHold = false;
    this.touchReelHold = false;
  }

  setTouchReelHold(hold: boolean): void {
    if (this.fishing.phase === 'tension') this.touchReelHold = hold;
    else this.touchReelHold = false;
  }

  setTouchUi(enabled: boolean): void {
    this.touchUi = enabled;
  }

  /** 触屏大面板的“提竿”入口 */
  touchHook(): void {
    if (this.fishing.phase === 'bite') this.hookNow();
  }

  /** 触屏大面板的“抄网”入口 */
  touchNet(): void {
    this.tryNet();
  }

  private beginCharge(cloud: CloudEntity): void {
    if (this.uiPaused || this.fishing.phase !== 'idle') return;
    this.fishing.phase = 'charging';
    this.fishing.targetCloudId = cloud.id;
    this.fishing.charge = 0;
    sfx.play('click');
  }

  private cancelCharge(): void {
    if (this.fishing.phase !== 'charging') return;
    this.fishing.phase = 'idle';
    this.fishing.targetCloudId = null;
    this.fishing.charge = 0;
  }

  private finishCharge(): void {
    if (this.fishing.phase !== 'charging') return;
    const cloud = this.getCloudById(this.fishing.targetCloudId);
    if (!cloud) {
      this.cancelCharge();
      return;
    }
    this.performCast(cloud);
  }

  castNearestCloud(): void {
    if (this.uiPaused || this.buildSelection) return;
    if (this.fishing.phase !== 'idle') {
      if (this.fishing.phase === 'waiting' || this.fishing.phase === 'charging') {
        this.api.toast('已经抛竿了，耐心等鱼咬钩', 'info');
      }
      return;
    }
    if (getPhase(this.state.time) === 'night') {
      this.api.toast('入夜了，云团都躲起来了。先专心守岛吧', 'info');
      return;
    }
    let best: CloudEntity | null = null;
    let bestD = Infinity;
    for (const cloud of this.clouds) {
      const d = Math.abs(cloud.x - 320);
      if (d < bestD) {
        bestD = d;
        best = cloud;
      }
    }
    if (best) this.performCast(best);
  }

  private performCast(cloud: CloudEntity): void {
    const effective = effectiveCastCloudType(cloud.type, this.state);
    if (effective !== cloud.type) {
      this.setCloudType(cloud, effective);
      this.burst(cloud.x, cloud.baseY, 0xffd45c, 16, 130);
      this.floatText(cloud.x, cloud.baseY - 28, '金云保底降临！', '#ffe36e', 12);
      this.api.toast('金云保底降临！这一竿必有英灵回应', 'good');
    }
    const type = cloud.type;
    this.fishing.phase = 'waiting';
    this.fishing.targetCloudId = cloud.id;
    this.fishing.aimType = type;
    const range = biteDelayRange(type);
    this.fishing.waitLeft = Phaser.Math.FloatBetween(range.min, range.max);
    this.fishing.phaseOffset = Math.random() * Math.PI * 2;
    this.fishing.charge = 0;
    this.state.casts += 1;
    sfx.play('cast');
    this.burst(cloud.x, cloud.baseY + 10, 0xffffff, 5, 45);
    this.api.notifyState();
  }

  private onSpaceKey(): void {
    if (this.uiPaused) return;
    if (this.fishing.phase === 'bite') {
      this.hookNow();
      return;
    }
    if (this.fishing.phase === 'tension') {
      this.tryNet();
      return;
    }
    if (this.fishing.phase === 'waiting' || this.fishing.phase === 'charging') return;
    this.dodgeActive();
  }

  private updateFishing(dt: number): void {
    const f = this.fishing;
    if (f.phase === 'charging') {
      f.charge = Math.min(1, f.charge + dt / 0.45);
      return;
    }
    if (f.phase === 'waiting') {
      f.waitLeft -= dt;
      if (f.waitLeft <= 0) {
        f.phase = 'bite';
        f.biteLeft = 2.2;
        sfx.play('bite');
      }
      return;
    }
    if (f.phase === 'bite') {
      f.biteLeft -= dt;
      if (f.biteLeft <= 0) this.failBeforeHook();
      return;
    }
    if (f.phase === 'tension') {
      this.updateTension(dt);
    }
  }

  private hookNow(): void {
    if (this.fishing.phase !== 'bite') return;
    const cfg = tensionConfig(this.state.talent);
    const f = this.fishing;
    f.phase = 'tension';
    f.marker = cfg.startMarker;
    f.zoneCenter = 0.5;
    f.zoneHalf = cfg.zoneHalf;
    f.coreHalf = cfg.coreHalf;
    f.progress = cfg.startProgress;
    f.tensionElapsed = 0;
    f.inZoneTime = 0;
    f.totalTime = 0;
    f.ratio = 0;
    f.waitLeft = 0;
    f.biteLeft = 0;
    this.pointerHold = false;
    this.touchReelHold = false;
    sfx.play('click');
  }

  private updateTension(dt: number): void {
    const f = this.fishing;
    const cfg = tensionConfig(this.state.talent);
    const hold = this.pointerHold || this.touchReelHold;
    f.marker = Phaser.Math.Clamp(f.marker + (hold ? cfg.reelSpeed : -cfg.fallSpeed) * dt, 0, 1);
    f.tensionElapsed += dt;
    const speedMul = f.aimType === 'black' ? 1.22 : f.aimType === 'gold' ? 1.12 : 1;
    f.zoneCenter = zoneCenterAt(f.tensionElapsed * speedMul, f.phaseOffset);
    const diff = Math.abs(f.marker - f.zoneCenter);
    const inZone = diff <= f.zoneHalf;
    f.progress = Phaser.Math.Clamp(f.progress + (inZone ? cfg.progressGain : -cfg.progressLoss) * dt, 0, 1);
    f.totalTime += dt;
    if (inZone) f.inZoneTime += dt;
    f.ratio = f.totalTime > 0 ? f.inZoneTime / f.totalTime : 0;
    if (f.progress >= 1) {
      this.resolveCatch(true);
    } else if (f.progress <= 0) {
      this.resolveCatch(false);
    }
  }

  private tryNet(): void {
    if (this.fishing.phase !== 'tension') return;
    if (this.fishing.progress >= 0.65) {
      sfx.play('skill');
      this.resolveCatch(true);
    } else {
      this.api.toast('鱼还没拉近，继续收线（进度 ≥ 65% 才能抄网）', 'info');
    }
  }

  private clearFishingState(): void {
    const f = this.fishing;
    f.phase = 'idle';
    f.targetCloudId = null;
    f.aimType = null;
    f.waitLeft = 0;
    f.biteLeft = 0;
    f.charge = 0;
    f.marker = 0.5;
    f.zoneCenter = 0.5;
    f.progress = 0;
    f.inZoneTime = 0;
    f.totalTime = 0;
    f.ratio = 0;
    f.tensionElapsed = 0;
    this.pointerHold = false;
    this.touchReelHold = false;
  }

  private failBeforeHook(): void {
    this.clearFishingState();
    sfx.play('miss');
    const a = this.activeActor();
    this.floatText(a.x, a.y - a.height - 14, '慢了半拍…', '#c9d3f0', 11);
    this.api.toast('提竿慢了，鱼跑了…看到“叮！”要马上点击或按空格', 'warn');
    this.api.notifyState();
  }

  private resolveCatch(success: boolean): void {
    const f = this.fishing;
    const cfg = tensionConfig(this.state.talent);
    const type = f.aimType ?? 'white';
    const ratio = f.totalTime > 0 ? f.inZoneTime / f.totalTime : 0;
    const perfect = success && ratio >= cfg.perfectRatio;
    const cloud = this.getCloudById(f.targetCloudId);
    const anchor = cloud
      ? { x: cloud.x, y: cloud.baseY + 4 }
      : { x: this.activeActor().x, y: this.activeActor().y - 42 };
    this.clearFishingState();

    if (!success) {
      sfx.play('fail');
      const a = this.activeActor();
      this.floatText(a.x, a.y - a.height - 14, '脱钩…', '#ffb0b0', 12);
      this.api.toast('脱钩了！指针离开绿区太久，鱼带着钩子跑了', 'warn');
      this.api.notifyState();
      return;
    }

    const rng = mulberry32(
      (this.state.seed + this.state.casts * 7919 + this.state.catches * 104729 + 17) >>> 0,
    );
    const result = rollCatchReward({
      cloud: type,
      perfect,
      talent: this.state.talent,
      lvbuOwned: this.state.lvbuOwned,
      rng,
    });
    this.state.catches += 1;
    if (perfect) this.state.perfectCatches += 1;
    for (const reward of result.rewards) {
      addItem(this.state.inventory, reward.id, reward.qty, reward.quality, false);
    }

    const cloudColors: Record<CloudType, string> = {
      white: '#ffffff',
      rain: '#8fd8ff',
      color: '#ffb3e6',
      gold: '#ffd45c',
      black: '#c9a8ff',
    };

    if (result.lvbuGain) {
      this.state.lvbuOwned = true;
      this.spawnLvBu();
      const extra = result.rewards.map((r) => describeRewardShort(r)).join('、');
      const summary = `英灵匣开启：吕布加入！${extra ? ` 额外获得 ${extra}` : ''}`;
      sfx.play('join');
      this.showBanner('英灵吕布 加入！', '按 Tab 切换领队 · Q 锁定 · Shift 弹反 · Space 闪避', '#ffc94a', 3300, 3800);
      this.floatText(anchor.x, anchor.y - 12, '吕布加入！', '#ffd45c', 14);
      this.burst(anchor.x, anchor.y, 0xffd45c, 22, 170);
      this.api.toast(summary, 'good');
      this.api.pushChannel('lvbu');
      this.api.onLvBuJoined();
    } else {
      const summary = result.rewards.map((r) => describeRewardShort(r)).join('、');
      if (perfect) {
        sfx.play('perfect');
        this.showBanner('完美收线！', `绿区停留 ${Math.round(ratio * 100)}% · 品质提升`, '#8fe8ff', 1700, 2600);
        this.api.pushChannel('perfect');
      } else {
        sfx.play(result.golden ? 'join' : 'catch');
      }
      if (result.golden) this.api.pushChannel('gold');
      this.floatText(
        anchor.x,
        anchor.y - 8,
        `${perfect ? '完美！' : ''}${summary}`,
        cloudColors[type],
        12,
      );
      this.burst(
        anchor.x,
        anchor.y,
        type === 'gold' ? 0xffd45c : type === 'black' ? 0xb98cff : 0xffffff,
        14,
        115,
      );
      this.api.toast(`${perfect ? '完美收线！' : '收获'}：${summary}`, 'good');
    }

    if (result.hpCostRatio > 0) {
      const a = this.activeActor();
      const before = a.hp;
      a.hp = Math.max(1, Math.floor(a.hp * (1 - result.hpCostRatio)));
      const lost = before - a.hp;
      if (lost > 0) {
        a.hitFlash = 0.16;
        this.floatText(a.x, a.y - a.height - 12, `黑云咬伤 -${lost}`, '#ff7b8a', 12);
        this.burst(a.x, a.y - 20, 0xff7b8a, 6, 70);
        this.cameras.main.shake(120, 0.004);
        sfx.play('hurt');
        this.api.toast(`黑云反咬一口：${a.name}失去 ${lost} 点生命（剩余 ${a.hp}）`, 'warn');
      }
    }

    this.api.notifyState();
    this.api.requestSave(true);
  }

  // ---------------------------------------------------------------- build mode

  setBuildType(type: BuildingType | null): void {
    if (type && this.moveMode) this.setMoveMode(false);
    this.buildSelection = type;
    if (!type) {
      this.ghostSprite.setVisible(false);
      this.ghostGfx.clear();
    }
    this.api.onBuildModeChanged(type !== null, type);
  }

  cancelBuildMode(): void {
    this.setBuildType(null);
  }

  setMoveMode(enabled: boolean): void {
    if (enabled) {
      if (!this.state.buildings.some((b) => b.hp > 0)) {
        this.api.toast('岛上还没有可移动的建筑，先建造一座吧', 'info');
        return;
      }
      if (this.buildSelection !== null) this.setBuildType(null);
      this.moveMode = true;
      this.moveBuildingId = null;
      sfx.play('click');
    } else {
      if (!this.moveMode && this.moveBuildingId === null) return;
      this.moveMode = false;
      this.moveBuildingId = null;
      this.ghostSprite.setVisible(false);
      this.ghostGfx.clear();
    }
    this.api.onMoveModeChanged?.(this.moveMode, this.moveBuildingId);
  }

  cancelMoveMode(): void {
    this.setMoveMode(false);
  }

  private findBuildingAt(x: number, y: number): BuildingInstance | null {
    let best: BuildingInstance | null = null;
    let bestBottom = -Infinity;
    for (const b of this.state.buildings) {
      if (b.hp <= 0) continue;
      const rect = buildingRectPx(b);
      // 建筑贴图向上超出格子，命中区扩展 20px
      if (x >= rect.x - 2 && x <= rect.x + rect.w + 2 && y >= rect.y - 20 && y <= rect.y + rect.h) {
        const bottom = rect.y + rect.h;
        if (bottom > bestBottom) {
          bestBottom = bottom;
          best = b;
        }
      }
    }
    return best;
  }

  private getMoveGhostInfo(): (GhostInfo & { type: BuildingType }) | null {
    if (!this.moveMode || this.moveBuildingId === null) return null;
    if (!this.pointerInWorld) return null;
    const b = this.state.buildings.find((x) => x.id === this.moveBuildingId && x.hp > 0);
    if (!b) return null;
    if (
      this.pointerX < ISLAND_BOUNDS.left ||
      this.pointerX >= ISLAND_BOUNDS.right ||
      this.pointerY < ISLAND_BOUNDS.top ||
      this.pointerY >= ISLAND_BOUNDS.bottom
    ) {
      return null;
    }
    const cell = islandCellAt(this.pointerX, this.pointerY);
    if (!cell) return null;
    const size = BUILDINGS[b.type].size;
    const col = Math.max(0, Math.min(ISLAND.cols - size, cell.col));
    const row = Math.max(0, Math.min(ISLAND.rows - size, cell.row));
    const rect: Rect = {
      x: ISLAND.x + col * ISLAND.tile,
      y: ISLAND.y + row * ISLAND.tile,
      w: size * ISLAND.tile,
      h: size * ISLAND.tile,
      cx: ISLAND.x + col * ISLAND.tile + (size * ISLAND.tile) / 2,
      cy: ISLAND.y + row * ISLAND.tile + (size * ISLAND.tile) / 2,
    };
    return { col, row, rect, valid: canMoveBuilding(this.state, b.id, col, row), type: b.type };
  }

  private onMoveClick(x: number, y: number): void {
    if (this.moveBuildingId === null) {
      const target = this.findBuildingAt(x, y);
      if (!target) {
        this.api.toast('点击要移动的建筑', 'info');
        return;
      }
      this.moveBuildingId = target.id;
      sfx.play('click');
      this.api.onMoveModeChanged?.(true, this.moveBuildingId);
      return;
    }
    const b = this.state.buildings.find((v) => v.id === this.moveBuildingId && v.hp > 0);
    if (!b) {
      this.cancelMoveMode();
      return;
    }
    const rect = buildingRectPx(b);
    if (x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h) {
      this.moveBuildingId = null;
      sfx.play('click');
      this.api.onMoveModeChanged?.(true, null);
      return;
    }
    if (
      x < ISLAND_BOUNDS.left ||
      x >= ISLAND_BOUNDS.right ||
      y < ISLAND_BOUNDS.top ||
      y >= ISLAND_BOUNDS.bottom
    ) {
      sfx.play('miss');
      this.api.toast('请把建筑放在岛上的空地里', 'warn');
      return;
    }
    const cell = islandCellAt(x, y);
    if (!cell) {
      sfx.play('miss');
      this.api.toast('请把建筑放在岛上的空地里', 'warn');
      return;
    }
    const size = BUILDINGS[b.type].size;
    const col = Math.max(0, Math.min(ISLAND.cols - size, cell.col));
    const row = Math.max(0, Math.min(ISLAND.rows - size, cell.row));
    const result = moveBuilding(this.state, b.id, col, row);
    if (!result.ok) {
      sfx.play('miss');
      this.api.toast(result.reason, 'warn');
      return;
    }
    const def = BUILDINGS[b.type];
    if (result.unchanged) {
      this.api.toast('位置没有变化', 'info');
    } else {
      const nr = buildingRectPx(result.building);
      this.syncBuildingViews();
      this.burst(nr.cx, nr.cy, 0xffe6a8, 12, 100);
      this.floatText(nr.cx, nr.y + 6, `${def.name} 已搬家`, '#ffe6a8', 13);
      sfx.play('build');
      this.api.toast(`${def.name}已移动到新位置`, 'good');
      this.api.requestSave(true);
    }
    this.moveMode = false;
    this.moveBuildingId = null;
    this.ghostSprite.setVisible(false);
    this.ghostGfx.clear();
    this.api.onMoveModeChanged?.(false, null);
    this.api.notifyState();
  }

  private getGhostInfo(): GhostInfo | null {
    if (!this.buildSelection) return null;
    if (!this.pointerInWorld) return null;
    const size = BUILDINGS[this.buildSelection].size;
    if (
      this.pointerX < ISLAND_BOUNDS.left ||
      this.pointerX >= ISLAND_BOUNDS.right ||
      this.pointerY < ISLAND_BOUNDS.top ||
      this.pointerY >= ISLAND_BOUNDS.bottom
    ) {
      return null;
    }
    const cell = islandCellAt(this.pointerX, this.pointerY);
    if (!cell) return null;
    const col = Math.max(0, Math.min(ISLAND.cols - size, cell.col));
    const row = Math.max(0, Math.min(ISLAND.rows - size, cell.row));
    const rect: Rect = {
      x: ISLAND.x + col * ISLAND.tile,
      y: ISLAND.y + row * ISLAND.tile,
      w: size * ISLAND.tile,
      h: size * ISLAND.tile,
      cx: ISLAND.x + col * ISLAND.tile + (size * ISLAND.tile) / 2,
      cy: ISLAND.y + row * ISLAND.tile + (size * ISLAND.tile) / 2,
    };
    const valid =
      canPlaceBuilding(this.state, this.buildSelection, col, row) &&
      canAfford(this.state.inventory, buildCostFor(this.state, this.buildSelection));
    return { col, row, rect, valid };
  }

  private tryPlaceAtPointer(_x: number, _y: number): void {
    if (!this.buildSelection) return;
    const ghost = this.getGhostInfo();
    if (!ghost) {
      this.api.toast('请把建筑放在岛上的空地里', 'warn');
      return;
    }
    const type = this.buildSelection;
    const result = placeBuilding(this.state, type, ghost.col, ghost.row);
    if (!result.ok) {
      sfx.play('miss');
      this.api.toast(result.reason, 'warn');
      return;
    }
    const def = BUILDINGS[type];
    const b = result.building;
    this.syncBuildingViews();
    this.burst(ghost.rect.cx, ghost.rect.cy, 0xffe6a8, 16, 120);
    this.floatText(ghost.rect.cx, ghost.rect.y + 6, `${def.name} 落成！`, '#ffe6a8', 13);
    sfx.play('build');
    this.api.pushChannel('build');
    this.api.toast(`${def.name}建好了：${def.desc}`, 'good');
    this.api.requestSave(true);
    this.api.notifyState();
    if (this.state.talent === 'craft' && this.state.firstFreeBuildUsed && b.id === result.building.id) {
      // 首座免费已消耗，刷新建造栏费用显示
      this.api.onBuildModeChanged(true, type);
    }
  }

  // ---------------------------------------------------------------- input actions

  private onInteractKey(): void {
    if (this.uiPaused) return;
    const a = this.activeActor();
    if (!a || a.dead) return;
    const dist = pointRectDistance(a.x, a.y, coreRectPx());
    if (dist <= 50) {
      this.api.openCoreMenu();
    } else {
      this.api.toast('靠近岛心小屋再按 E 互动（也可以直接点击小屋）', 'info');
    }
  }

  private onLockKey(): void {
    if (this.uiPaused) return;
    const alive = this.enemies.filter((e) => e.state !== 'dead' && !e.remove);
    if (alive.length === 0) {
      this.api.toast('附近没有可锁定的目标。入夜后按 Q 锁定猪人', 'info');
      return;
    }
    const idx = alive.findIndex((e) => e.id === this.lockTargetId);
    const next = alive[(idx + 1) % alive.length];
    this.lockTargetId = next.id;
    sfx.play('click');
    this.floatText(next.x, next.y - 40, '已锁定', '#ffe36e', 10);
  }

  private onUltKey(): void {
    if (this.uiPaused) return;
    this.useUlt(this.activeActor());
  }

  private onAttackInput(): void {
    if (this.uiPaused) return;
    const a = this.activeActor();
    if (!a || a.dead) return;
    this.performBasicAttack(a, this.getAimAngle(a), true);
  }

  private onSkillInput(): void {
    if (this.uiPaused) return;
    const a = this.activeActor();
    if (!a || a.dead) return;
    if (a.skillCd > 0) {
      this.api.toast(`技能冷却中（${Math.ceil(a.skillCd * 10) / 10} 秒）`, 'info');
      return;
    }
    this.performSkill(a, true);
  }

  private getLockTarget(): Enemy | null {
    if (this.lockTargetId === null) return null;
    const target = this.enemies.find(
      (e) => e.id === this.lockTargetId && e.state !== 'dead' && !e.remove,
    );
    if (!target) {
      this.lockTargetId = null;
      return null;
    }
    return target;
  }

  private getAimAngle(actor: Actor): number {
    const lock = this.getLockTarget();
    if (lock) {
      return Math.atan2(lock.y - 12 - (actor.y - 16), lock.x - actor.x);
    }
    let nearest: Enemy | null = null;
    let best = 92;
    for (const e of this.enemies) {
      if (e.state === 'dead' || e.remove) continue;
      const d = Math.hypot(e.x - actor.x, e.y - actor.y);
      if (d < best) {
        best = d;
        nearest = e;
      }
    }
    if (nearest) {
      return Math.atan2(nearest.y - 12 - (actor.y - 16), nearest.x - actor.x);
    }
    return Math.atan2(this.pointerY - (actor.y - 14), this.pointerX - actor.x);
  }

  private onPointerMoveGhost(): void {
    this.ghostGfx.clear();
    if (this.moveMode) {
      for (const [id, view] of this.buildingViews.entries()) {
        view.img.setAlpha(id === this.moveBuildingId ? 0.35 : 1);
      }
      const moveGhost = this.getMoveGhostInfo();
      if (!moveGhost) {
        this.ghostSprite.setVisible(false);
        if (this.moveBuildingId === null && this.pointerInWorld) {
          const hover = this.findBuildingAt(this.pointerX, this.pointerY);
          if (hover) {
            const hr = buildingRectPx(hover);
            this.ghostGfx.lineStyle(2, 0xffe36e, 0.95);
            this.ghostGfx.strokeRect(hr.x, hr.y, hr.w, hr.h);
          }
        }
        return;
      }
      const def = BUILDINGS[moveGhost.type];
      const color = moveGhost.valid ? 0x6fe08a : 0xff6b6b;
      this.ghostGfx.fillStyle(color, 0.24);
      this.ghostGfx.fillRect(moveGhost.rect.x, moveGhost.rect.y, moveGhost.rect.w, moveGhost.rect.h);
      this.ghostGfx.lineStyle(2, color, 0.95);
      this.ghostGfx.strokeRect(moveGhost.rect.x + 1, moveGhost.rect.y + 1, moveGhost.rect.w - 2, moveGhost.rect.h - 2);
      this.ghostSprite
        .setVisible(true)
        .setTexture(`bld-${def.id}`)
        .setPosition(moveGhost.rect.cx, moveGhost.rect.y + moveGhost.rect.h + (def.size === 1 ? 4 : 6))
        .setTint(moveGhost.valid ? 0xa8ffb0 : 0xff8f8f)
        .setAlpha(0.8);
      return;
    }
    for (const view of this.buildingViews.values()) {
      if (view.img.alpha !== 1) view.img.setAlpha(1);
    }
    const ghost = this.getGhostInfo();
    if (!this.buildSelection || !ghost) {
      this.ghostSprite.setVisible(false);
      return;
    }
    const def = BUILDINGS[this.buildSelection];
    const color = ghost.valid ? 0x6fe08a : 0xff6b6b;
    this.ghostGfx.fillStyle(color, 0.24);
    this.ghostGfx.fillRect(ghost.rect.x, ghost.rect.y, ghost.rect.w, ghost.rect.h);
    this.ghostGfx.lineStyle(2, color, 0.95);
    this.ghostGfx.strokeRect(ghost.rect.x + 1, ghost.rect.y + 1, ghost.rect.w - 2, ghost.rect.h - 2);
    this.ghostSprite
      .setVisible(true)
      .setTexture(`bld-${def.id}`)
      .setPosition(ghost.rect.cx, ghost.rect.y + ghost.rect.h + (def.size === 1 ? 4 : 6))
      .setTint(ghost.valid ? 0xa8ffb0 : 0xff8f8f)
      .setAlpha(0.8);
  }

  // ---------------------------------------------------------------- update loop

  update(_time: number, delta: number): void {
    const dt = Math.min(Math.max(delta, 0) / 1000, 0.05);
    this.updateVisualPhase(dt);
    if (this.uiPaused) {
      this.pointerHold = false;
      this.touchReelHold = false;
      this.onPointerMoveGhost();
      this.drawFx();
      return;
    }
    this.elapsed += dt;
    this.updateClouds(dt);
    this.updateFishing(dt);
    this.updateActors(dt);
    this.updateTime(dt);
    this.updateEnemies(dt);
    this.updateTowers(dt);
    this.updateProduction(dt);
    this.syncBuildingViews();
    this.onPointerMoveGhost();
    this.drawFx();
  }

  private updateTowers(dt: number): void {
    const towers = this.state.buildings.filter((b) => b.type === 'tower' && b.hp > 0);
    if (towers.length === 0) {
      if (this.towerTimers.size > 0) this.towerTimers.clear();
      return;
    }
    const alive = new Set(towers.map((b) => b.id));
    for (const id of [...this.towerTimers.keys()]) {
      if (!alive.has(id)) this.towerTimers.delete(id);
    }
    for (const b of towers) {
      const cd = (this.towerTimers.get(b.id) ?? 0) - dt;
      if (cd > 0) {
        this.towerTimers.set(b.id, cd);
        continue;
      }
      const rect = buildingRectPx(b);
      const ox = rect.cx;
      const oy = rect.y + rect.h * 0.34;
      let target: Enemy | null = null;
      let best = 120;
      for (const e of this.enemies) {
        if (e.state === 'dead' || e.remove) continue;
        const d = Math.hypot(e.x - ox, e.y - 12 - oy);
        if (d <= best) {
          best = d;
          target = e;
        }
      }
      if (!target) {
        this.towerTimers.set(b.id, 0);
        continue;
      }
      this.towerTimers.set(b.id, 0.8);
      const line = this.add.graphics().setDepth(620);
      line.lineStyle(2, 0xfff0a8, 0.95);
      line.beginPath();
      line.moveTo(ox, oy);
      line.lineTo(target.x, target.y - 16);
      line.strokePath();
      this.tweens.add({
        targets: line,
        alpha: 0,
        duration: 160,
        onComplete: () => line.destroy(),
      });
      this.burst(target.x, target.y - 16, 0xffd166, 5, 50);
      this.floatText(target.x, target.y - 34, '-14', '#ffd166', 10);
      sfx.play('hit');
      this.damageEnemy(target, 14, 0, 0, '#ffd166', '箭塔', false);
      this.api.notifyState();
    }
  }

  private updateVisualPhase(dt: number, instant = false): void {
    const phase = getPhase(this.state.time);
    const targetDusk = phase === 'dusk' ? 1 : 0;
    const targetNight = phase === 'night' ? 1 : 0;
    const lerp = instant || this.visualSnap ? 1 : Math.min(1, dt * 2.6);
    this.visualSnap = false;
    this.duskAlpha = Phaser.Math.Linear(this.duskAlpha, targetDusk, lerp);
    this.nightAlpha = Phaser.Math.Linear(this.nightAlpha, targetNight, lerp);
    this.bgDusk.setAlpha(this.duskAlpha);
    this.bgNight.setAlpha(this.nightAlpha);
    this.nightTint.setAlpha(this.nightAlpha * 0.32 + this.duskAlpha * 0.07);
    const moonA = Math.max(this.nightAlpha * 0.95, this.duskAlpha * 0.32);
    this.moon.setAlpha(moonA);
    this.moonGlow.setAlpha(moonA * 0.65);
    const glowA = this.nightAlpha * 0.85 + this.duskAlpha * 0.22;
    for (const glow of this.coreGlows) glow.setAlpha(glowA);
    for (const cloud of this.clouds) {
      cloud.sprite.setAlpha(1 - this.nightAlpha * 0.22);
      cloud.label.setAlpha(1 - this.nightAlpha * 0.2);
    }
  }

  private updateTime(dt: number): void {
    if (this.transitioning) return;
    const prevPhase = getPhase(this.state.time);
    if (this.state.time < DAY_DURATION) {
      this.state.time = Math.min(DAY_DURATION, this.state.time + dt);
    }
    const phase = getPhase(this.state.time);
    if (prevPhase !== phase) {
      if (phase === 'dusk') {
        this.api.toast('黄昏了，天色渐暗。入夜后猪人会来，备好鱼汤、箭塔和技能', 'info');
      }
    }
    if (phase === 'night' && !this.state.dayWaveSpawned) {
      this.startWave();
    }
    if (this.state.time >= DAY_DURATION) {
      if (this.waveInProgress) {
        this.state.time = DAY_DURATION - 0.05;
      } else if (!this.transitioning) {
        this.advanceDay();
      }
    }
  }

  private updateActors(dt: number): void {
    for (const actor of this.actorsGroup) {
      if (actor.dead) {
        this.updateRespawning(actor, dt);
        continue;
      }
      actor.attackCd = Math.max(0, actor.attackCd - dt);
      actor.comboTimer = Math.max(0, actor.comboTimer - dt);
      if (actor.comboTimer <= 0) actor.comboIndex = 0;
      actor.recovery = Math.max(0, actor.recovery - dt);
      actor.attackAnim = Math.max(0, actor.attackAnim - dt);
      actor.skillCd = Math.max(0, actor.skillCd - dt);
      actor.ultCd = Math.max(0, actor.ultCd - dt);
      actor.dodgeCd = Math.max(0, actor.dodgeCd - dt);
      actor.invuln = Math.max(0, actor.invuln - dt);
      actor.hitFlash = Math.max(0, actor.hitFlash - dt);
      actor.buffTimer = Math.max(0, actor.buffTimer - dt);
      actor.aiAttackCd = Math.max(0, actor.aiAttackCd - dt);
      actor.parryTime = Math.max(0, actor.parryTime - dt);
      actor.moving = false;
      actor.isLeader = actor.kind === this.activeLeader;

      if (actor.isLeader) {
        const shift = this.keys.shift;
        const parryPressed =
          (shift && Phaser.Input.Keyboard.JustDown(shift)) || this.touchParryJustPressed;
        this.touchParryJustPressed = false;
        if (parryPressed) {
          actor.parryTime = 0.24;
          this.floatText(actor.x, actor.y - actor.height - 14, '弹反架势', '#ffe36e', 10);
        }
        actor.blocking =
          (!!shift?.isDown || this.touchParryHeld) && this.fishing.phase === 'idle';
        if (actor.dodgeTime > 0) {
          this.tryMove(actor, actor.dodgeVx * dt, actor.dodgeVy * dt);
          actor.dodgeTime = Math.max(0, actor.dodgeTime - dt);
          actor.moving = true;
        } else {
          let dx = (this.keys.right.isDown || this.keys.right2.isDown ? 1 : 0) -
            (this.keys.left.isDown || this.keys.left2.isDown ? 1 : 0);
          let dy = (this.keys.down.isDown || this.keys.down2.isDown ? 1 : 0) -
            (this.keys.up.isDown || this.keys.up2.isDown ? 1 : 0);
          if (dx === 0 && dy === 0) {
            dx = this.touchMoveX;
            dy = this.touchMoveY;
          }
          if (dx !== 0 || dy !== 0) {
            const len = Math.hypot(dx, dy) || 1;
            dx /= len;
            dy /= len;
            const speed = actor.speed * (actor.recovery > 0 ? 0.5 : 1) * (actor.blocking ? 0.55 : 1);
            this.tryMove(actor, dx * speed * dt, dy * speed * dt);
            actor.moving = true;
          }
        }
        actor.facing = this.getAimAngle(actor);
      } else {
        actor.blocking = false;
        this.updateActorAI(actor, dt);
      }

      actor.walkTimer += actor.moving ? dt : 0;
      const frame = actor.moving ? Math.floor(actor.walkTimer / 0.15) % 2 : 0;
      actor.sprite.setTexture(`${actor.texPrefix}-${frame}`);
      const bob = actor.moving ? -Math.abs(Math.sin(actor.walkTimer * 14)) * 1.5 : 0;
      actor.sprite.setPosition(Math.round(actor.x), Math.round(actor.y) + 2 + bob);
      actor.sprite.setFlipX(Math.cos(actor.facing) < -0.05);
      actor.sprite.setDepth(100 + actor.y);
      actor.sprite.setAlpha(actor.invuln > 0 && actor.dodgeTime <= 0 ? 0.55 : 1);
      actor.shadow.setPosition(actor.x, actor.y + 1).setDepth(99 + actor.y);
      if (actor.hitFlash > 0) actor.sprite.setTintFill(0xffffff);
      else {
        actor.sprite.clearTint();
        if (actor.buffTimer > 0) actor.sprite.setTint(0xfff0b0);
      }
    }
  }

  private updateActorAI(actor: Actor, dt: number): void {
    let target: Enemy | null = null;
    let best = Infinity;
    for (const e of this.enemies) {
      if (e.state === 'dead' || e.remove) continue;
      const d = Math.hypot(e.x - actor.x, e.y - actor.y);
      if (d < best) {
        best = d;
        target = e;
      }
    }
    if (target) {
      const angle = Math.atan2(target.y - 12 - (actor.y - 16), target.x - actor.x);
      actor.facing = angle;
      const desired = Math.max(20, actor.range - 12);
      if (best > desired) {
        this.moveToward(actor, target.x, target.y, actor.speed, dt, desired);
        actor.moving = true;
      }
      if (best <= actor.range + 14) {
        if (actor.skillCd <= 0 && best <= actor.skillRange * 0.85) {
          this.performSkill(actor, false);
        } else if (actor.aiAttackCd <= 0) {
          this.performBasicAttack(actor, angle, false);
          actor.aiAttackCd = actor.atkInterval + 0.1;
        }
      }
      if (actor.ultCd <= 0) {
        const near = this.enemies.filter(
          (e) => e.state !== 'dead' && !e.remove && Math.hypot(e.x - actor.x, e.y - actor.y) <= actor.ultRange * 0.8,
        ).length;
        if (near >= 2) this.performUlt(actor, false);
      }
      return;
    }

    const lead = this.activeActor();
    if (!lead || lead === actor || lead.dead) return;
    const dist = Math.hypot(lead.x - actor.x, lead.y - actor.y);
    if (dist > 58) {
      this.moveToward(actor, lead.x, lead.y, actor.speed * 0.96, dt, 44);
      actor.facing = Math.atan2(lead.y - actor.y - 4, lead.x - actor.x);
      actor.moving = true;
    } else {
      actor.facing = Math.cos(actor.facing) >= 0 ? 0 : Math.PI;
    }
  }

  private updateRespawning(actor: Actor, dt: number): void {
    actor.respawnTimer -= dt;
    actor.sprite.setPosition(Math.round(actor.x), Math.round(actor.y) + 2);
    if (actor.respawnTimer > 0) return;
    const spot = this.findFreeSpotNear(actor.respawnPoint.x, actor.respawnPoint.y);
    actor.x = spot.x;
    actor.y = spot.y;
    actor.dead = false;
    actor.hp = Math.ceil(actor.maxHp * 0.6);
    actor.invuln = 1.3;
    actor.hitFlash = 0;
    actor.attackCd = 0.3;
    actor.comboIndex = 0;
    actor.dodgeCd = 0;
    actor.dodgeTime = 0;
    actor.parryTime = 0;
    actor.blocking = false;
    actor.sprite.setAlpha(1);
    this.floatText(actor.x, actor.y - actor.height - 12, '归来！', '#9be88a', 12);
    this.burst(actor.x, actor.y - 18, 0x9be88a, 10, 80);
    sfx.play('catch');
    const lead = this.activeActor();
    if (!lead || lead.dead) {
      this.activeLeader = actor.kind;
      this.activeActor().blocking = false;
    }
    this.api.toast(`${actor.name}回来了！`, 'good');
    this.api.notifyState();
  }

  private dodgeActive(): void {
    const a = this.activeActor();
    if (!a || a.dead || a.dodgeCd > 0 || a.dodgeTime > 0) return;
    let dx = (this.keys.right.isDown || this.keys.right2.isDown ? 1 : 0) -
      (this.keys.left.isDown || this.keys.left2.isDown ? 1 : 0);
    let dy = (this.keys.down.isDown || this.keys.down2.isDown ? 1 : 0) -
      (this.keys.up.isDown || this.keys.up2.isDown ? 1 : 0);
    if (dx === 0 && dy === 0) {
      dx = this.touchMoveX;
      dy = this.touchMoveY;
    }
    if (dx === 0 && dy === 0) {
      dx = Math.cos(a.facing);
      dy = Math.sin(a.facing);
    }
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    a.dodgeTime = 0.3;
    a.invuln = Math.max(a.invuln, 0.32);
    a.dodgeCd = 1.1;
    a.dodgeVx = dx * 300;
    a.dodgeVy = dy * 300;
    a.recovery = 0;
    a.attackAnim = 0;
    sfx.play('dodge');
    const ghost = this.add
      .image(a.x, a.y + 2, a.sprite.texture.key)
      .setOrigin(0.5, 1)
      .setFlipX(a.sprite.flipX)
      .setDepth(99 + a.y)
      .setAlpha(0.45)
      .setTint(0x8fe8ff);
    this.tweens.add({
      targets: ghost,
      alpha: 0,
      duration: 220,
      onComplete: () => ghost.destroy(),
    });
    this.floatText(a.x, a.y - a.height - 12, '闪避', '#9fe8ff', 10);
  }

  switchLeader(): void {
    if (this.uiPaused) return;
    if (!this.lvbu) {
      this.api.toast('还没有英灵助阵：先完成金云保底，把吕布钓上来吧', 'info');
      return;
    }
    if (this.lvbu.dead) {
      this.api.toast('吕布正在休整，暂时无法接任领队', 'warn');
      return;
    }
    const previous = this.activeActor();
    this.activeLeader = this.activeLeader === 'player' ? 'lvbu' : 'player';
    previous.blocking = false;
    previous.parryTime = 0;
    const next = this.activeActor();
    next.blocking = false;
    sfx.play('click');
    this.floatText(next.x, next.y - next.height - 14, '领队切换', '#fff2a8', 11);
    this.burst(next.x, next.y - 18, 0xfff2a8, 8, 70);
    this.api.toast(`当前领队：${next.name}（Tab 切换）`, 'info');
    this.api.notifyState();
  }

  eatSoup(): void {
    if (this.uiPaused) return;
    const a = this.activeActor();
    if (!a || a.dead) return;
    if (a.hp >= a.maxHp) {
      this.api.toast('生命已满，不用喝汤', 'info');
      return;
    }
    if (countItem(this.state.inventory, 'soup') < 1) {
      this.api.toast('没有鱼汤了：建一口厨房，用 2 条鱼 + 1 份清水做一碗吧', 'warn');
      return;
    }
    if (!consumeOneForEat(this.state, 'soup')) return;
    const healed = Math.min(45, a.maxHp - a.hp);
    a.hp += healed;
    this.floatText(a.x, a.y - a.height - 12, `+${healed} 生命`, '#9be88a', 12);
    this.burst(a.x, a.y - 18, 0x9be88a, 8, 60);
    sfx.play('eat');
    this.api.pushChannel('eat');
    this.api.toast(`喝下云海鱼汤，恢复 ${healed} 点生命`, 'good');
    this.api.notifyState();
    this.api.requestSave(true);
  }

  // ---------------------------------------------------------------- combat

  private performBasicAttack(actor: Actor, angle: number, manual: boolean): void {
    if (actor.dead || actor.attackCd > 0) return;
    const idx = actor.comboIndex;
    const buff = actor.buffTimer > 0 ? 1.15 : 1;
    const dmg = (actor.dmg[idx] ?? actor.dmg[0]) * buff;
    const range = actor.range + (idx === 2 ? 6 : 0) + (actor.buffTimer > 0 ? 3 : 0);
    const arc = actor.arc + (idx === 2 ? 0.35 : 0);
    actor.facing = angle;
    actor.comboIndex = (idx + 1) % 3;
    actor.comboTimer = 0.95;
    actor.attackCd = actor.atkInterval;
    actor.recovery = 0.14;
    actor.attackAnim = 0.16;
    this.spawnSlash(
      actor.x,
      actor.y - 16,
      angle,
      range,
      arc,
      actor.kind === 'lvbu' ? 0xffd166 : 0x8fe8ff,
      idx === 2,
    );
    let hits = 0;
    const ax = actor.x;
    const ay = actor.y - 16;
    for (const enemy of [...this.enemies]) {
      if (enemy.state === 'dead' || enemy.remove) continue;
      const ex = enemy.x;
      const ey = enemy.y - 12;
      const d = Math.hypot(ex - ax, ey - ay);
      if (d > range + 16) continue;
      const ang = Math.atan2(ey - ay, ex - ax);
      if (d > 26 && Math.abs(angleDiff(angle, ang)) > arc / 2 + 0.16) continue;
      this.damageEnemy(enemy, dmg, idx === 2 ? 90 : 36, angle, actor.kind === 'lvbu' ? '#ffd166' : '#ffe36e');
      hits += 1;
    }
    if (hits > 0) {
      if (manual) this.cameras.main.shake(45, 0.0022);
      this.api.notifyState();
    } else if (manual) {
      sfx.play('click');
    }
  }

  private performSkill(actor: Actor, manual: boolean): boolean {
    if (actor.dead || actor.skillCd > 0) return false;
    let angle = actor.facing;
    if (manual) angle = this.getAimAngle(actor);
    actor.facing = angle;
    actor.skillCd = actor.skillCdMax;
    actor.recovery = 0.2;
    actor.attackAnim = 0.24;
    const buff = actor.buffTimer > 0 ? 1.15 : 1;
    const dmg = actor.skillDmg * buff;
    const radius = actor.skillRange;
    const arc = 2.7;
    this.spawnSlash(
      actor.x,
      actor.y - 16,
      angle,
      radius,
      arc,
      actor.kind === 'lvbu' ? 0xff9a5c : 0x7fe8ff,
      true,
    );
    this.spawnSlash(
      actor.x,
      actor.y - 16,
      angle,
      radius * 0.7,
      arc,
      0xffffff,
      false,
    );
    this.burst(actor.x + Math.cos(angle) * 26, actor.y - 16 + Math.sin(angle) * 26, 0xfff2b0, 8, 90);
    sfx.play('skill');
    if (manual) this.cameras.main.shake(90, 0.004);
    this.floatText(
      actor.x,
      actor.y - actor.height - 14,
      actor.kind === 'lvbu' ? '无双斩！' : '云刃斩！',
      actor.kind === 'lvbu' ? '#ffb86b' : '#9fe8ff',
      12,
    );
    let hits = 0;
    const ax = actor.x;
    const ay = actor.y - 16;
    for (const enemy of [...this.enemies]) {
      if (enemy.state === 'dead' || enemy.remove) continue;
      const ex = enemy.x;
      const ey = enemy.y - 12;
      const d = Math.hypot(ex - ax, ey - ay);
      if (d > radius + 16) continue;
      const ang = Math.atan2(ey - ay, ex - ax);
      if (d > 28 && Math.abs(angleDiff(angle, ang)) > arc / 2 + 0.2) continue;
      this.damageEnemy(enemy, dmg, 140, angle, '#9fe8ff');
      hits += 1;
    }
    if (hits > 0) this.api.notifyState();
    return true;
  }

  private useUlt(actor: Actor): void {
    if (actor.dead) return;
    if (actor.ultCd > 0) {
      this.api.toast(`终极技冷却中（${Math.ceil(actor.ultCd)} 秒）`, 'info');
      return;
    }
    this.performUlt(actor, true);
  }

  private performUlt(actor: Actor, manual: boolean): void {
    if (actor.dead || actor.ultCd > 0) return;
    actor.ultCd = actor.ultCdMax;
    actor.recovery = 0.26;
    actor.attackAnim = 0.3;
    const buff = actor.buffTimer > 0 ? 1.15 : 1;
    const dmg = actor.ultDmg * buff;
    const radius = actor.ultRange;
    const color = actor.kind === 'lvbu' ? 0xff9a5c : 0x7fe8ff;
    const glowColor = actor.kind === 'lvbu' ? 0xff5d4a : 0x5cc8ff;
    const cx = actor.x;
    const cy = actor.y - 12;

    const ring = this.add.graphics().setDepth(790).setBlendMode(Phaser.BlendModes.ADD);
    ring.setPosition(cx, cy);
    ring.lineStyle(6, color, 0.95);
    ring.strokeCircle(0, 0, 22);
    ring.lineStyle(2, 0xffffff, 0.9);
    ring.strokeCircle(0, 0, 14);
    this.tweens.add({
      targets: ring,
      scaleX: radius / 22,
      scaleY: radius / 22,
      alpha: 0,
      duration: 360,
      ease: 'Cubic.easeOut',
      onComplete: () => ring.destroy(),
    });
    this.burst(cx, cy, color, 18, 180);
    this.cameras.main.shake(180, 0.0065);
    sfx.play('ult');
    this.floatText(
      actor.x,
      actor.y - actor.height - 18,
      actor.kind === 'lvbu' ? '吕布 · 无双乱舞！' : '岛主 · 云海怒涛！',
      actor.kind === 'lvbu' ? '#ffb86b' : '#9fe8ff',
      15,
    );
    void glowColor;
    for (const enemy of [...this.enemies]) {
      if (enemy.state === 'dead' || enemy.remove) continue;
      const d = Math.hypot(enemy.x - cx, enemy.y - 12 - cy);
      if (d <= radius + 12) {
        const ang = Math.atan2(enemy.y - 12 - cy, enemy.x - cx);
        this.damageEnemy(enemy, dmg, 170, ang, '#ffffff');
      }
    }
    this.api.notifyState();
    void manual;
  }

  private spawnSlash(
    x: number,
    y: number,
    angle: number,
    range: number,
    arc: number,
    color: number,
    heavy: boolean,
  ): void {
    const g = this.add.graphics().setDepth(780).setBlendMode(Phaser.BlendModes.ADD);
    g.setPosition(x, y);
    g.fillStyle(color, heavy ? 0.3 : 0.22);
    g.slice(0, 0, range, angle - arc / 2, angle + arc / 2, false);
    g.fillPath();
    g.lineStyle(heavy ? 6 : 4, color, 0.95);
    g.beginPath();
    g.arc(0, 0, range * 0.84, angle - arc / 2, angle + arc / 2, false);
    g.strokePath();
    g.lineStyle(2, 0xffffff, 0.85);
    g.beginPath();
    g.arc(0, 0, range * 0.64, angle - arc * 0.32, angle + arc * 0.32, false);
    g.strokePath();
    this.tweens.add({
      targets: g,
      alpha: 0,
      scaleX: 1.08,
      scaleY: 1.08,
      duration: 175,
      ease: 'Cubic.easeOut',
      onComplete: () => g.destroy(),
    });
  }

  private damageEnemy(
    enemy: Enemy,
    amount: number,
    knockback = 0,
    fromAngle = 0,
    color = '#ffe36e',
    label?: string,
    silent = false,
  ): void {
    if (enemy.state === 'dead' || enemy.remove) return;
    enemy.hp -= amount;
    enemy.hitFlash = 0.11;
    if (knockback > 0) {
      enemy.x = Phaser.Math.Clamp(
        enemy.x + Math.cos(fromAngle) * knockback,
        ISLAND_BOUNDS.left + 16,
        ISLAND_BOUNDS.right - 16,
      );
      enemy.y = Phaser.Math.Clamp(
        enemy.y + Math.sin(fromAngle) * knockback,
        ISLAND_BOUNDS.top + 14,
        ISLAND_BOUNDS.bottom - 8,
      );
    }
    this.floatText(
      enemy.x + Phaser.Math.Between(-6, 6),
      enemy.y - 34,
      label ?? `${Math.round(amount)}`,
      color,
      label ? 13 : 12,
    );
    this.burst(enemy.x, enemy.y - 16, 0xfff2b0, 5, 70);
    if (!silent) sfx.play('hit');
    if (enemy.hp <= 0) this.killEnemy(enemy);
  }

  private killEnemy(enemy: Enemy): void {
    if (enemy.state === 'dead') return;
    enemy.state = 'dead';
    enemy.remove = true;
    enemy.moving = false;
    if (this.lockTargetId === enemy.id) this.lockTargetId = null;
    this.state.coins += 20;
    this.state.totalKills += 1;
    this.burst(enemy.x, enemy.y - 14, 0xffc2d2, 14, 120);
    this.floatText(enemy.x, enemy.y - 34, '+20 云币', '#ffe36e', 11);
    sfx.play('coin');
    this.api.notifyState();
  }

  private updateEnemies(dt: number): void {
    if (this.enemies.length === 0) return;
    for (const enemy of [...this.enemies]) {
      if (enemy.remove || enemy.state === 'dead') continue;
      enemy.stateTime += dt;
      enemy.hitFlash = Math.max(0, enemy.hitFlash - dt);
      enemy.attackCd = Math.max(0, enemy.attackCd - dt);
      enemy.moving = false;

      if (enemy.state === 'stunned') {
        if (enemy.stateTime >= enemy.stunTime) {
          enemy.state = 'move';
          enemy.stateTime = 0;
          enemy.retarget = 0;
          enemy.attackCd = 0.45;
        }
      } else if (enemy.state === 'windup') {
        if (enemy.stateTime >= enemy.windupTime) {
          this.performEnemyStrike(enemy);
        }
      } else if (enemy.state === 'recover') {
        if (enemy.stateTime >= 0.55) {
          enemy.state = 'move';
          enemy.stateTime = 0;
          enemy.retarget = 0.15;
        }
      } else {
        enemy.retarget -= dt;
        let info = this.resolveEnemyTarget(enemy);
        if (!info || enemy.retarget <= 0) {
          this.pickEnemyTarget(enemy);
          enemy.retarget = 0.32 + Math.random() * 0.16;
          info = this.resolveEnemyTarget(enemy);
        }
        if (!info) {
          this.pickEnemyTarget(enemy);
          info = this.resolveEnemyTarget(enemy);
        }
        if (info) {
          let tx: number;
          let ty: number;
          let attackDist: number;
          let aimYOffset: number;
          if (info.kind === 'actor') {
            tx = info.actor.x;
            ty = info.actor.y;
            attackDist = 30;
            aimYOffset = 14;
          } else if (info.kind === 'building') {
            const r = buildingRectPx(info.building);
            tx = Phaser.Math.Clamp(enemy.x, r.x, r.x + r.w);
            ty = Phaser.Math.Clamp(enemy.y, r.y, r.y + r.h);
            attackDist = 26;
            aimYOffset = 0;
          } else {
            const r = info.rect;
            tx = Phaser.Math.Clamp(enemy.x, r.x, r.x + r.w);
            ty = Phaser.Math.Clamp(enemy.y, r.y, r.y + r.h);
            attackDist = 26;
            aimYOffset = 0;
          }
          const dx = tx - enemy.x;
          const dy = ty - enemy.y;
          const dist = Math.hypot(dx, dy);
          if (dist <= attackDist) {
            enemy.facing = Math.atan2(ty - enemy.y - aimYOffset, dx || 0.001);
            if (enemy.attackCd <= 0) {
              enemy.state = 'windup';
              enemy.stateTime = 0;
              enemy.windupTime = this.state.day > 2 ? 0.42 : 0.5;
              sfx.play('charge');
            }
          } else {
            const step = enemy.speed * dt;
            enemy.x += (dx / dist) * step;
            enemy.y += (dy / dist) * step;
            enemy.x = Phaser.Math.Clamp(enemy.x, ISLAND_BOUNDS.left + 16, ISLAND_BOUNDS.right - 16);
            enemy.y = Phaser.Math.Clamp(enemy.y, ISLAND_BOUNDS.top + 12, ISLAND_BOUNDS.bottom - 8);
            enemy.facing = Math.atan2(dy, dx);
            enemy.moving = true;
          }
        }
      }

      enemy.walkTimer += enemy.moving ? dt : 0;
      const frame = enemy.moving ? Math.floor(enemy.walkTimer / 0.16) % 2 : 0;
      const bob =
        enemy.state === 'windup'
          ? -Math.sin(Math.min(1, enemy.stateTime / enemy.windupTime) * Math.PI) * 2.5
          : 0;
      enemy.sprite
        .setTexture(`pig-${frame}`)
        .setPosition(Math.round(enemy.x), Math.round(enemy.y) + 2 + bob)
        .setFlipX(Math.cos(enemy.facing) < -0.05)
        .setDepth(100 + enemy.y);
      enemy.shadow.setPosition(enemy.x, enemy.y + 1).setDepth(99 + enemy.y);
      if (enemy.hitFlash > 0) enemy.sprite.setTintFill(0xffffff);
      else if (enemy.state === 'windup') enemy.sprite.setTint(0xffb0b0);
      else if (enemy.state === 'stunned') enemy.sprite.setTint(0xc9a8ff);
      else enemy.sprite.clearTint();
    }

    this.enemies = this.enemies.filter((e) => {
      if (e.remove) {
        e.sprite.destroy();
        e.shadow.destroy();
        return false;
      }
      return true;
    });

    if (this.waveInProgress && this.enemies.length === 0) {
      this.finishWaveVictory();
    }
  }

  private pickEnemyTarget(enemy: Enemy): void {
    let bestScore = Infinity;
    let best = 'core';
    const consider = (target: string, dist: number, mult: number) => {
      const score = dist * mult;
      if (score < bestScore) {
        bestScore = score;
        best = target;
      }
    };
    for (const actor of this.actorsGroup) {
      if (actor.dead) continue;
      consider(actor.kind, Math.hypot(actor.x - enemy.x, actor.y - enemy.y), 0.85);
    }
    for (const b of this.state.buildings) {
      if (b.hp <= 0) continue;
      consider(`b:${b.id}`, pointRectDistance(enemy.x, enemy.y, buildingRectPx(b)), 0.95);
    }
    consider('core', pointRectDistance(enemy.x, enemy.y, coreRectPx()), 1);
    enemy.target = best;
  }

  private resolveEnemyTarget(
    enemy: Enemy,
  ): { kind: 'actor'; actor: Actor } | { kind: 'building'; building: BuildingInstance } | { kind: 'core'; rect: Rect } | null {
    if (enemy.target === 'player') {
      return this.player.dead ? null : { kind: 'actor', actor: this.player };
    }
    if (enemy.target === 'lvbu') {
      return this.lvbu && !this.lvbu.dead ? { kind: 'actor', actor: this.lvbu } : null;
    }
    if (enemy.target === 'core') {
      return { kind: 'core', rect: coreRectPx() };
    }
    if (enemy.target.startsWith('b:')) {
      const id = Number(enemy.target.slice(2));
      const building = this.state.buildings.find((b) => b.id === id && b.hp > 0);
      return building ? { kind: 'building', building } : null;
    }
    return null;
  }

  private performEnemyStrike(enemy: Enemy): void {
    enemy.state = 'recover';
    enemy.stateTime = 0;
    enemy.attackCd = 1.15;
    const info = this.resolveEnemyTarget(enemy);
    if (!info) {
      this.pickEnemyTarget(enemy);
      return;
    }
    if (info.kind === 'actor') {
      const actor = info.actor;
      if (actor.dead) return;
      const d = Math.hypot(actor.x - enemy.x, actor.y - enemy.y);
      if (d <= 46) {
        this.damageActor(actor, enemy.dmg, enemy);
      } else {
        this.floatText(enemy.x, enemy.y - 34, '落空', '#c9d3f0', 10);
      }
      return;
    }
    if (info.kind === 'building') {
      const b = info.building;
      if (b.hp <= 0) return;
      const rect = buildingRectPx(b);
      if (pointRectDistance(enemy.x, enemy.y, rect) > 46) return;
      b.hp -= enemy.dmg;
      const def = BUILDINGS[b.type];
      this.floatText(rect.cx, rect.y - 8, `-${enemy.dmg}`, '#ff9a8a', 11);
      this.burst(rect.cx, rect.cy - 6, 0xffb06a, 6, 70);
      this.cameras.main.shake(60, 0.0025);
      sfx.play('hit');
      if (b.hp <= 0) this.destroyBuilding(b, def.name);
      this.api.notifyState();
      return;
    }
    const rect = info.rect;
    if (pointRectDistance(enemy.x, enemy.y, rect) > 50) return;
    this.state.coreHp = Math.max(0, this.state.coreHp - enemy.dmg);
    this.floatText(rect.cx + Phaser.Math.Between(-16, 16), rect.y - 10, `-${enemy.dmg}`, '#ff7b8a', 12);
    this.burst(rect.cx, rect.y + 16, 0xffb06a, 6, 70);
    this.coreImage.setTintFill(0xffffff);
    this.time.delayedCall(90, () => {
      if (this.coreImage && this.coreImage.active) this.coreImage.clearTint();
    });
    this.cameras.main.shake(90, 0.004);
    sfx.play('hurt');
    this.api.notifyState();
    if (this.state.coreHp <= 0) this.handleCoreDestroyed();
  }

  private damageActor(actor: Actor, amount: number, enemy: Enemy): void {
    if (actor.dead) return;
    const isLeader = actor.kind === this.activeLeader;
    if (actor.invuln > 0) {
      this.floatText(actor.x, actor.y - actor.height - 12, '闪避', '#9fe8ff', 11);
      return;
    }
    if (isLeader && actor.parryTime > 0) {
      this.performParry(actor, enemy);
      return;
    }
    let dmg = amount;
    if (isLeader && actor.blocking) dmg = Math.max(1, Math.round(amount * 0.5));
    dmg = Math.max(1, Math.round(dmg));
    actor.hp -= dmg;
    actor.hitFlash = 0.14;
    this.floatText(actor.x, actor.y - actor.height - 12, `-${dmg}`, '#ff7b8a', 12);
    this.burst(actor.x, actor.y - 20, 0xff7b8a, 5, 60);
    this.cameras.main.shake(70, 0.003);
    sfx.play('hurt');
    if (actor.hp <= 0) {
      actor.hp = 0;
      this.downActor(actor);
    }
    this.api.notifyState();
  }

  private performParry(actor: Actor, enemy: Enemy): void {
    actor.parryTime = 0;
    actor.buffTimer = 4;
    enemy.state = 'stunned';
    enemy.stateTime = 0;
    enemy.stunTime = 1.8;
    enemy.attackCd = 1.2;
    this.floatText(actor.x, actor.y - actor.height - 18, '完美弹反！', '#ffe36e', 15);
    this.floatText(actor.x, actor.y - actor.height - 2, '反击 +15%（4秒）', '#fff7d0', 10);
    this.burst(actor.x, actor.y - 22, 0xffe36e, 14, 140);
    this.cameras.main.shake(110, 0.005);
    sfx.play('parry');
    this.damageEnemy(enemy, actor.kind === 'lvbu' ? 14 : 10, 0, 0, '#fff2a8', '弹反', true);
    this.api.notifyState();
  }

  private downActor(actor: Actor): void {
    actor.dead = true;
    actor.blocking = false;
    actor.parryTime = 0;
    actor.dodgeTime = 0;
    actor.respawnTimer = actor.kind === 'player' ? 4 : 7;
    actor.sprite.setAlpha(0.25);
    actor.sprite.clearTint();
    this.floatText(actor.x, actor.y - actor.height - 12, '重伤！', '#ff7b8a', 14);
    this.burst(actor.x, actor.y - 18, 0xff7b8a, 12, 110);
    sfx.play('fail');
    this.api.toast(`${actor.name}重伤倒下，${actor.respawnTimer} 秒后归队`, 'bad');
    if (actor.kind === 'player' && this.lvbu && !this.lvbu.dead && this.activeLeader === 'player') {
      this.activeLeader = 'lvbu';
      this.api.toast('自动切换领队：吕布', 'info');
    } else if (actor.kind === 'lvbu' && !this.player.dead && this.activeLeader === 'lvbu') {
      this.activeLeader = 'player';
      this.api.toast('自动切换领队：岛主', 'info');
    }
    this.api.notifyState();
  }

  private destroyBuilding(b: BuildingInstance, name: string): void {
    const rect = buildingRectPx(b);
    this.state.buildings = this.state.buildings.filter((x) => x.id !== b.id);
    this.burst(rect.cx, rect.cy, 0xffb06a, 18, 140);
    this.floatText(rect.cx, rect.y + 8, `${name}被毁！`, '#ff7b8a', 13);
    this.cameras.main.shake(140, 0.005);
    sfx.play('fail');
    this.api.toast(`${name}被猪人拆掉了！`, 'bad');
    this.api.notifyState();
    this.api.requestSave(true);
  }

  // ---------------------------------------------------------------- waves & day

  private findEnemySpawnPoints(count: number): { x: number; y: number }[] {
    const spots: { x: number; y: number }[] = [];
    const candidates: { x: number; y: number }[] = [];
    for (const row of [0, 1]) {
      for (let col = 0; col < ISLAND.cols; col += 1) {
        const cx = ISLAND.x + col * ISLAND.tile + 16;
        const cy = ISLAND.y + row * ISLAND.tile + 22;
        const blockedCore =
          col >= CORE.col && col < CORE.col + CORE.w && row >= CORE.row && row < CORE.row + CORE.h;
        const blockedBuilding = this.state.buildings.some((b) => {
          const size = BUILDINGS[b.type].size;
          return b.hp > 0 && col >= b.col && col < b.col + size && row >= b.row && row < b.row + size;
        });
        if (!blockedCore && !blockedBuilding) candidates.push({ x: cx, y: cy });
      }
    }
    if (candidates.length < count) {
      for (let i = 0; i < count; i += 1) {
        const x = ISLAND_BOUNDS.left + 36 + ((i + 0.5) / count) * (ISLAND_BOUNDS.right - ISLAND_BOUNDS.left - 72);
        spots.push({ x, y: ISLAND_BOUNDS.top + 14 });
      }
      return spots;
    }
    const step = candidates.length / count;
    for (let i = 0; i < count; i += 1) {
      const pick = candidates[Math.min(candidates.length - 1, Math.floor(i * step + step * 0.5))];
      spots.push({ x: pick.x, y: pick.y });
    }
    return spots;
  }

  private createEnemy(x: number, y: number, hp: number, dmg: number, speed: number): Enemy {
    const shadow = this.add.ellipse(x, y + 1, 18, 6, 0x1f2540, 0.28).setDepth(90);
    const sprite = this.add.sprite(x, y + 2, 'pig-0').setOrigin(0.5, 1).setScale(0.5).setDepth(100 + y);
    const enemy: Enemy = {
      id: this.nextEnemyId++,
      x,
      y,
      hp,
      maxHp: hp,
      dmg,
      speed,
      state: 'move',
      stateTime: 0,
      windupTime: 0.5,
      stunTime: 1.8,
      attackCd: 0.7 + Math.random() * 0.4,
      retarget: 0,
      target: 'core',
      facing: Math.PI / 2,
      hitFlash: 0,
      walkTimer: Math.random() * 0.4,
      moving: true,
      remove: false,
      sprite,
      shadow,
    };
    this.enemies.push(enemy);
    return enemy;
  }

  private startWave(): void {
    if (this.waveInProgress) return;
    this.state.dayWaveSpawned = true;
    this.state.dayWaveCleared = false;
    this.state.lastDefense = null;
    this.waveInProgress = true;
    this.lockTargetId = null;

    const dayIndex = Math.max(0, this.state.day - 1);
    const count = this.state.lvbuOwned ? 3 + dayIndex : 2;
    const hp = this.state.lvbuOwned ? 60 + dayIndex * 14 : 44;
    const dmg = this.state.lvbuOwned ? 10 + dayIndex * 2 : 8;
    const speed = this.state.lvbuOwned ? 42 + dayIndex * 1.5 : 38;
    const points = this.findEnemySpawnPoints(count);
    points.forEach((pt) => this.createEnemy(pt.x, pt.y, hp, dmg, speed));

    if (this.player.dead) this.player.respawnTimer = Math.min(this.player.respawnTimer, 2);
    if (this.lvbu && this.lvbu.dead) this.lvbu.respawnTimer = Math.min(this.lvbu.respawnTimer, 2.5);

    sfx.play('night');
    this.showBanner(
      `夜晚降临 · 第 ${this.state.day} 日`,
      `猪人夜袭 ×${count} —— Q 锁定 · Shift 弹反 · Space 闪避 · RMB 技能`,
      '#ff9a9a',
      3000,
      3600,
    );
    this.api.pushChannel('waveStart');
    this.api.toast(`猪人夜袭！共 ${count} 只，守住岛心！`, 'bad');
    this.api.notifyState();
    this.api.requestSave(true);
  }

  private finishWaveVictory(): void {
    if (!this.waveInProgress) return;
    this.waveInProgress = false;
    this.state.dayWaveCleared = true;
    this.state.wavesCleared += 1;
    this.state.lastDefense = 'win';
    this.lockTargetId = null;
    const bonus = 80 + this.state.day * 20;
    this.state.coins += bonus;
    this.state.coreHp = Math.min(this.state.coreMaxHp, this.state.coreHp + 60);
    this.showBanner(
      '守岛成功！',
      `云币 +${bonus} · 回岛心小屋按 E 睡觉，进入次日`,
      '#9be88a',
      3000,
      3200,
    );
    this.floatText(coreRectPx().cx, coreRectPx().y - 6, `守岛成功 +${bonus} 云币`, '#ffe36e', 13);
    this.burst(coreRectPx().cx, coreRectPx().y + 30, 0xffe36e, 22, 160);
    sfx.play('catch');
    this.api.pushChannel('waveClear');
    this.api.onDefenseResult('win');
    this.api.toast(`守岛成功！云币 +${bonus}。回岛心小屋睡觉进入次日`, 'good');
    this.api.notifyState();
    this.api.requestSave(true);
  }

  private handleCoreDestroyed(): void {
    if (!this.waveInProgress) return;
    this.waveInProgress = false;
    this.lockTargetId = null;
    const lostParts: string[] = [];
    const materialIds: ItemId[] = ['wood', 'stone', 'clay', 'water', 'fish'];
    for (const id of materialIds) {
      const total = countItem(this.state.inventory, id);
      const take = Math.floor(total * 0.3);
      if (take > 0 && consumeItems(this.state.inventory, { [id]: take })) {
        lostParts.push(`${ITEMS[id].name}×${take}`);
      }
    }
    this.clearEnemies(true);
    this.state.lastDefense = 'lose';
    this.state.dayWaveSpawned = true;
    this.state.dayWaveCleared = true;
    this.state.coreHp = 0;
    this.cameras.main.shake(360, 0.011);
    sfx.play('fail');
    this.showBanner(
      '岛心受损！',
      `损失 30% 基础物资${lostParts.length ? `（${lostParts.join('、')}）` : ''} · 回屋睡一觉，明天再建箭塔`,
      '#ff8f8f',
      3400,
      3800,
    );
    this.api.pushChannel('defenseLose');
    this.api.onDefenseResult('lose');
    this.api.toast('守岛失败：岛心被猪人啃坏，损失 30% 基础物资。回岛心按 E 睡觉，明日再战', 'bad');
    this.api.notifyState();
    this.api.requestSave(true);
  }

  private clearEnemies(silent = false): void {
    for (const e of this.enemies) {
      if (!silent && e.state !== 'dead') {
        this.burst(e.x, e.y - 14, 0x9fb0e8, 8, 80);
      }
      e.sprite.destroy();
      e.shadow.destroy();
    }
    this.enemies = [];
    this.lockTargetId = null;
  }

  restToNight(): void {
    if (this.uiPaused) return;
    const phase = getPhase(this.state.time);
    if (phase === 'night') {
      if (!this.state.dayWaveSpawned) this.startWave();
      return;
    }
    this.state.time = NIGHT_START;
    this.clearFishingState();
    this.visualSnap = false;
    this.api.toast('你回屋打了个盹。再出门时，天已经黑透了…', 'info');
    if (!this.state.dayWaveSpawned) this.startWave();
    this.api.notifyState();
  }

  sleepToNextDay(): boolean {
    if (this.waveInProgress) {
      this.api.toast('猪人还在岛上！先击退它们再睡觉', 'warn');
      return false;
    }
    if (getPhase(this.state.time) !== 'night') {
      this.api.toast('天还没黑呢，先用“休息到夜晚”吧', 'info');
      return false;
    }
    if (this.transitioning) return false;
    this.advanceDay();
    return true;
  }

  private advanceDay(): void {
    if (this.transitioning) return;
    this.transitioning = true;
    const wasDay1 = this.state.day === 1 && this.state.dayWaveCleared && !this.state.day1Cleared;
    this.waveInProgress = false;
    this.clearFishingState();
    this.clearEnemies(true);

    const report = startNextDay(this.state);
    if (wasDay1) this.state.day1Cleared = true;
    this.pointerHold = false;
    this.touchReelHold = false;

    // 清晨复苏
    for (const actor of this.actorsGroup) {
      actor.dead = false;
      actor.hp = actor.maxHp;
      actor.invuln = 0;
      actor.hitFlash = 0;
      actor.blocking = false;
      actor.parryTime = 0;
      actor.dodgeTime = 0;
      actor.attackCd = 0;
      actor.skillCd = 0;
      actor.ultCd = 0;
      actor.comboIndex = 0;
      actor.comboTimer = 0;
      actor.recovery = 0;
      actor.attackAnim = 0;
      actor.aiAttackCd = 0;
      actor.sprite.setAlpha(1).clearTint();
      if (!this.canStand(actor.x, actor.y)) {
        const spot = this.findFreeSpotNear(actor.respawnPoint.x, actor.respawnPoint.y);
        actor.x = spot.x;
        actor.y = spot.y;
      }
    }
    if (!this.lvbu && this.state.lvbuOwned) this.spawnLvBu(true);
    this.activeLeader = 'player';
    this.lockTargetId = null;
    this.visualSnap = true;
    this.elapsed += 0.001;
    this.cameras.main.flash(320, 255, 240, 210);
    sfx.play('sleep');
    this.api.pushChannel('day');
    this.api.notifyState();
    this.api.requestSave(true);

    if (wasDay1) {
      this.api.openDaySummary();
    } else {
      const parts = report.gains.map((g) => `${ITEMS[g.id].name}×${g.qty}（${g.reason}）`);
      this.api.toast(
        `第 ${this.state.day} 日清晨。${parts.length ? `收获：${parts.join('、')}` : '云海风平浪静，新的一天开始了。'}`,
        'good',
      );
      this.showBanner(`第 ${this.state.day} 日 · 清晨`, '云团又排着队飘过岛边，新的一天开始了', '#fff2c4', 2200, 2600);
    }
    this.transitioning = false;
  }

  // ---------------------------------------------------------------- production & buildings

  private updateProduction(dt: number): void {
    let changed = false;
    for (const b of this.state.buildings) {
      if (b.hp <= 0) continue;
      if (b.type === 'dock') {
        const interval = this.state.talent === 'angler' ? 26 / 1.2 : 26;
        b.timer += dt;
        if (b.timer >= interval) {
          b.timer -= interval;
          addItem(this.state.inventory, 'fish', 1, 1, false);
          const rect = buildingRectPx(b);
          this.floatText(rect.cx, rect.y - 4, '+1 云海鱼', '#ffd166', 10);
          changed = true;
        }
      } else if (b.type === 'kitchen') {
        b.timer += dt;
        if (b.timer >= 18) {
          if (countItem(this.state.inventory, 'fish') >= 2 && countItem(this.state.inventory, 'water') >= 1) {
            b.timer -= 18;
            consumeItems(this.state.inventory, { fish: 2, water: 1 });
            const double = this.state.trait === 'spring' && Math.random() < 0.25;
            const qty = double ? 2 : 1;
            addItem(this.state.inventory, 'soup', qty, 1, false);
            const rect = buildingRectPx(b);
            this.floatText(rect.cx, rect.y - 6, `+${qty} 云海鱼汤${double ? '（灵泉双份）' : ''}`, '#ffe08a', 10);
            this.burst(rect.cx, rect.y - 12, 0xffe08a, 8, 60);
            sfx.play('eat');
            changed = true;
          } else {
            b.timer = Math.min(b.timer, 18);
          }
        }
      }
    }
    const rods = countItem(this.state.inventory, 'rod_copy');
    if (rods > 0) {
      this.state.rodCopyTimer += dt * rods;
      const interval = 45 / (this.state.talent === 'angler' ? 1.2 : 1);
      while (this.state.rodCopyTimer >= interval) {
        this.state.rodCopyTimer -= interval;
        addItem(this.state.inventory, 'fish', 1, 1, false);
        const a = this.player;
        this.floatText(
          a.x + Phaser.Math.Between(-10, 10),
          a.y - a.height - 6,
          '+1 云海鱼（复印钓竿）',
          '#7fe3d4',
          10,
        );
        changed = true;
        this.api.onLvBuAutoFish?.();
      }
    }
    if (changed) this.api.notifyState();
  }

  private addBuildingView(b: BuildingInstance): void {
    const rect = buildingRectPx(b);
    const shadow = this.add
      .ellipse(rect.cx, rect.y + rect.h - 2, rect.w * 0.78, Math.max(8, rect.h * 0.18), 0x1f2540, 0.24)
      .setDepth(90);
    const extra = BUILDINGS[b.type].size === 1 ? 4 : 6;
    const img = this.add
      .image(rect.cx, rect.y + rect.h + extra, `bld-${b.type}`)
      .setOrigin(0.5, 1)
      .setScale(0.5)
      .setDepth(100 + rect.y + rect.h);
    this.buildingViews.set(b.id, { img, shadow });
  }

  private syncBuildingViews(): void {
    const alive = new Set<number>();
    for (const b of this.state.buildings) {
      if (b.hp > 0) alive.add(b.id);
    }
    for (const [id, view] of [...this.buildingViews.entries()]) {
      if (!alive.has(id)) {
        view.img.destroy();
        view.shadow.destroy();
        this.buildingViews.delete(id);
      }
    }
    for (const b of this.state.buildings) {
      if (b.hp <= 0) continue;
      if (!this.buildingViews.has(b.id)) this.addBuildingView(b);
      const view = this.buildingViews.get(b.id);
      if (!view) continue;
      const rect = buildingRectPx(b);
      const extra = BUILDINGS[b.type].size === 1 ? 4 : 6;
      view.img.setPosition(rect.cx, rect.y + rect.h + extra).setDepth(100 + rect.y + rect.h);
      view.shadow.setPosition(rect.cx, rect.y + rect.h - 2);
    }
  }

  // ---------------------------------------------------------------- drawing overlays

  private floatText(x: number, y: number, text: string, color = '#ffffff', size = 12): void {
    const txt = this.add
      .text(Phaser.Math.Clamp(x, 40, 600), Phaser.Math.Clamp(y, 20, 344), text, {
        fontFamily: FONT,
        fontSize: `${size}px`,
        fontStyle: 'bold',
        color,
        stroke: '#1a2142',
        strokeThickness: 4,
        resolution: 2,
      })
      .setOrigin(0.5)
      .setDepth(1200);
    this.tweens.add({
      targets: txt,
      y: txt.y - 24,
      alpha: 0,
      duration: 950,
      ease: 'Cubic.easeOut',
      onComplete: () => txt.destroy(),
    });
  }

  private burst(x: number, y: number, color: number, count = 8, speed = 110): void {
    try {
      const emitter = this.add.particles(x, y, 'px', {
        speed: { min: 28, max: speed },
        angle: { min: 0, max: 360 },
        lifespan: { min: 200, max: 460 },
        scale: { start: 1.3, end: 0 },
        alpha: { start: 1, end: 0 },
        gravityY: 90,
        tint: color,
        quantity: count,
        emitting: false,
      });
      emitter.setDepth(795);
      emitter.explode(count);
      this.time.delayedCall(700, () => {
        if (emitter.active) emitter.destroy();
      });
    } catch {
      // particle rendering is cosmetic; never block gameplay
    }
  }

  private showBanner(
    title: string,
    sub: string,
    color: string,
    holdMs = 2400,
    totalMs = 3200,
  ): void {
    const container = this.add.container(320, 108).setDepth(1160).setAlpha(0);
    const bg = this.add.graphics();
    const titleText = this.add
      .text(0, -12, title, {
        fontFamily: FONT,
        fontSize: '20px',
        fontStyle: 'bold',
        color,
        stroke: '#1b2244',
        strokeThickness: 5,
        resolution: 2,
      })
      .setOrigin(0.5);
    const subText = this.add
      .text(0, 14, sub, {
        fontFamily: FONT,
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#f2f6ff',
        stroke: '#1b2244',
        strokeThickness: 3,
        resolution: 2,
      })
      .setOrigin(0.5);
    const width = Math.max(titleText.width + 56, subText.width + 40, 220);
    bg.fillStyle(0x131b3c, 0.86);
    bg.fillRoundedRect(-width / 2, -34, width, 70, 12);
    bg.lineStyle(2, Phaser.Display.Color.HexStringToColor(color).color, 0.95);
    bg.strokeRoundedRect(-width / 2, -34, width, 70, 12);
    bg.fillStyle(0xffffff, 0.08);
    bg.fillRoundedRect(-width / 2 + 4, -31, width - 8, 12, 6);
    container.add([bg, titleText, subText]);
    container.setScale(0.86);
    this.tweens.add({
      targets: container,
      alpha: 1,
      scaleX: 1,
      scaleY: 1,
      duration: 220,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.tweens.add({
          targets: container,
          alpha: 0,
          y: container.y - 10,
          delay: holdMs,
          duration: Math.max(200, totalMs - holdMs - 220),
          onComplete: () => container.destroy(),
        });
      },
    });
  }

  private drawFx(): void {
    const bars = this.barsGfx;
    bars.clear();
    const fx = this.fxGfx;
    fx.clear();

    // 角色血条
    for (const actor of this.actorsGroup) {
      if (actor.dead) continue;
      const w = 30;
      const h = 4;
      const bx = Math.round(actor.x - w / 2);
      const by = Math.round(actor.y - actor.height - 8);
      bars.fillStyle(0x17203f, 0.85);
      bars.fillRect(bx - 1, by - 1, w + 2, h + 2);
      bars.fillStyle(actor.kind === 'player' ? 0x6fe08a : 0xffb84d, 1);
      bars.fillRect(bx, by, Math.round(w * Phaser.Math.Clamp(actor.hp / actor.maxHp, 0, 1)), h);
      if (actor.isLeader) {
        bars.fillStyle(0xfff2a8, 0.95);
        bars.fillTriangle(actor.x - 4, by - 7, actor.x + 4, by - 7, actor.x, by - 2);
      }
      if (actor.buffTimer > 0) {
        bars.fillStyle(0xffe36e, 0.95);
        bars.fillRect(bx + w + 3, by, 3, h);
      }
    }

    // 猪人血条与蓄力预警
    for (const enemy of this.enemies) {
      if (enemy.state === 'dead' || enemy.remove) continue;
      const w = 26;
      const h = 4;
      const bx = Math.round(enemy.x - w / 2);
      const by = Math.round(enemy.y - 36);
      bars.fillStyle(0x17203f, 0.85);
      bars.fillRect(bx - 1, by - 1, w + 2, h + 2);
      bars.fillStyle(0xff6b7d, 1);
      bars.fillRect(bx, by, Math.round(w * Phaser.Math.Clamp(enemy.hp / enemy.maxHp, 0, 1)), h);
      if (enemy.state === 'stunned') {
        bars.fillStyle(0xc9a8ff, 0.95);
        bars.fillRect(bx + w / 2 - 1, by - 7, 2, 2);
        bars.fillRect(bx + w / 2 - 6, by - 5, 2, 2);
        bars.fillRect(bx + w / 2 + 4, by - 5, 2, 2);
      }
      if (enemy.state === 'windup') {
        const prog = Phaser.Math.Clamp(enemy.stateTime / enemy.windupTime, 0, 1);
        const blink = 0.55 + 0.4 * Math.abs(Math.sin(this.elapsed * 22));
        fx.fillStyle(0xff5d6c, blink);
        fx.fillRect(enemy.x - 2, enemy.y - 56, 4, 9);
        fx.fillRect(enemy.x - 2, enemy.y - 45, 4, 3);
        fx.lineStyle(2, 0xff5d6c, 0.45 + prog * 0.35);
        fx.slice(enemy.x, enemy.y - 10, 40, enemy.facing - 0.6, enemy.facing + 0.6, false);
        fx.strokePath();
      }
    }

    // 岛心血条（受损或夜晚显示）
    const core = coreRectPx();
    if (this.state.coreHp < this.state.coreMaxHp || getPhase(this.state.time) === 'night') {
      const w = 72;
      const h = 5;
      const bx = Math.round(core.cx - w / 2);
      const by = 122;
      bars.fillStyle(0x17203f, 0.85);
      bars.fillRect(bx - 1, by - 1, w + 2, h + 2);
      const ratio = Phaser.Math.Clamp(this.state.coreHp / this.state.coreMaxHp, 0, 1);
      bars.fillStyle(ratio > 0.5 ? 0x8fe08a : ratio > 0.25 ? 0xffc94a : 0xff6b7d, 1);
      bars.fillRect(bx, by, Math.round(w * ratio), h);
    }

    // 建筑血条（受损时显示）
    for (const b of this.state.buildings) {
      if (b.hp >= b.maxHp || b.hp <= 0) continue;
      const rect = buildingRectPx(b);
      const w = Math.round(rect.w * 0.72);
      const h = 4;
      const bx = Math.round(rect.cx - w / 2);
      const by = Math.round(rect.y - 18);
      bars.fillStyle(0x17203f, 0.85);
      bars.fillRect(bx - 1, by - 1, w + 2, h + 2);
      bars.fillStyle(0xffb84d, 1);
      bars.fillRect(bx, by, Math.round(w * Phaser.Math.Clamp(b.hp / b.maxHp, 0, 1)), h);
    }

    // 锁定准星
    const lock = this.getLockTarget();
    if (lock) {
      const x = lock.x;
      const y = lock.y - 15;
      const r = 19 + Math.sin(this.elapsed * 6) * 1.5;
      const c = 0xfff2a8;
      bars.lineStyle(2, c, 0.95);
      bars.beginPath();
      bars.moveTo(x - r, y - r + 7);
      bars.lineTo(x - r, y - r);
      bars.lineTo(x - r + 7, y - r);
      bars.moveTo(x + r - 7, y - r);
      bars.lineTo(x + r, y - r);
      bars.lineTo(x + r, y - r + 7);
      bars.moveTo(x + r, y + r - 7);
      bars.lineTo(x + r, y + r);
      bars.lineTo(x + r - 7, y + r);
      bars.moveTo(x - r + 7, y + r);
      bars.lineTo(x - r, y + r);
      bars.lineTo(x - r, y + r - 7);
      bars.strokePath();
    }

    // 鱼线与浮标
    if (this.fishing.phase !== 'idle' && this.fishing.targetCloudId !== null) {
      const cloud = this.getCloudById(this.fishing.targetCloudId);
      if (cloud) {
        const actor = this.activeActor();
        const rodX = actor.x + Math.cos(actor.facing) * 9;
        const rodY = actor.y - actor.height + 9;
        const bob = Math.sin(this.elapsed * 7) * 1.6;
        const bobX = cloud.x;
        const bobY = cloud.baseY + 11 + bob;
        const midX = (rodX + bobX) / 2;
        const midY = (rodY + bobY) / 2 + 6;
        fx.lineStyle(1.5, 0xf4fbff, 0.92);
        fx.beginPath();
        fx.moveTo(rodX, rodY);
        fx.lineTo(midX, midY);
        fx.lineTo(bobX, bobY);
        fx.strokePath();
        fx.fillStyle(0xe2574c, 1);
        fx.fillCircle(bobX, bobY, 4.5);
        fx.fillStyle(0xfff3dd, 1);
        fx.fillCircle(bobX, bobY - 1, 2);
        if (this.fishing.phase === 'charging') {
          const r = 20;
          fx.lineStyle(3, 0xffffff, 0.85);
          fx.beginPath();
          fx.arc(cloud.x, cloud.baseY, r, -Math.PI / 2, -Math.PI / 2 + this.fishing.charge * Math.PI * 2, false);
          fx.strokePath();
        }
      }
    }

    this.drawFishingUi();
    this.updateCursor();
  }

  private drawFishingUi(): void {
    const g = this.fishingGfx;
    g.clear();
    this.fishingTitle.setVisible(false);
    this.fishingSub.setVisible(false);
    this.fishingFootL.setVisible(false);
    this.fishingFootR.setVisible(false);
    if (this.uiPaused) return;
    const f = this.fishing;

    if (f.phase === 'charging') {
      this.pillBg(g, 320, 326, 170, 24);
      this.fishingTitle
        .setVisible(true)
        .setPosition(320, 326)
        .setFontSize(12)
        .setColor('#fff7dc')
        .setText('蓄力中… 松开抛竿');
      return;
    }
    if (this.touchUi && (f.phase === 'waiting' || f.phase === 'bite' || f.phase === 'tension')) {
      // 触屏端由 DOM 大面板接管钓鱼交互
      return;
    }
    if (f.phase === 'waiting') {
      this.pillBg(g, 320, 326, 188, 24);
      this.fishingTitle
        .setVisible(true)
        .setPosition(320, 326)
        .setFontSize(12)
        .setColor('#eaf4ff')
        .setText('浮标轻晃… 等待咬钩');
      return;
    }
    if (f.phase === 'bite') {
      this.pillBg(g, 320, 320, 250, 46, 0x3a1f1f, 0xffd166);
      const pulse = 1 + Math.sin(this.elapsed * 18) * 0.04;
      this.fishingTitle
        .setVisible(true)
        .setPosition(320, 314)
        .setFontSize(Math.round(20 * pulse))
        .setColor('#ffe36e')
        .setText('叮！提竿！');
      this.fishingSub
        .setVisible(true)
        .setPosition(320, 333)
        .setText('点击画面 / 按空格（2.2 秒内）');
      return;
    }
    if (f.phase !== 'tension') return;

    // 收线小游戏面板
    const cfg = tensionConfig(this.state.talent);
    g.fillStyle(0x101833, 0.9);
    g.fillRoundedRect(104, 268, 432, 86, 12);
    g.lineStyle(2, 0x7fe3ff, 0.95);
    g.strokeRoundedRect(104, 268, 432, 86, 12);
    g.fillStyle(0xffffff, 0.06);
    g.fillRoundedRect(108, 271, 424, 12, 6);

    this.fishingTitle
      .setVisible(true)
      .setPosition(320, 281)
      .setFontSize(12)
      .setColor('#eaf6ff')
      .setText('收线！按住左键 / 触屏按住，松开回落，把指针保持在绿区');

    const barX = 140;
    const barY = 300;
    const barW = 360;
    const barH = 16;
    g.fillStyle(0x0a1024, 1);
    g.fillRoundedRect(barX - 2, barY - 2, barW + 4, barH + 4, 7);
    const zx = barX + (f.zoneCenter - f.zoneHalf) * barW;
    const zw = f.zoneHalf * 2 * barW;
    g.fillStyle(0x4fd67a, 0.82);
    g.fillRoundedRect(zx, barY, zw, barH, 5);
    const cx = barX + (f.zoneCenter - f.coreHalf) * barW;
    const cw = f.coreHalf * 2 * barW;
    g.fillStyle(0xc8ffd6, 0.92);
    g.fillRoundedRect(cx, barY + 2, cw, barH - 4, 4);
    // 指针
    const mx = barX + f.marker * barW;
    const hold = this.pointerHold || this.touchReelHold;
    g.fillStyle(0x17203f, 0.95);
    g.fillRect(mx - 4, barY - 6, 8, barH + 12);
    g.fillStyle(hold ? 0xffe36e : 0xffffff, 1);
    g.fillRect(mx - 2, barY - 5, 4, barH + 10);
    g.fillStyle(hold ? 0x8fe8ff : 0xfff2a8, 1);
    g.fillTriangle(mx - 5, barY - 6, mx + 5, barY - 6, mx, barY - 11);

    // 收线进度
    g.fillStyle(0x0a1024, 1);
    g.fillRoundedRect(barX - 1, 324, barW + 2, 7, 3);
    g.fillStyle(0x7fe3ff, 1);
    g.fillRoundedRect(barX, 325, Math.max(2, barW * f.progress), 5, 2);
    // 65% 抄网刻度
    g.fillStyle(0xffe36e, 0.95);
    g.fillRect(barX + barW * 0.65 - 1, 322, 2, 11);
    g.fillStyle(0xfff2a8, 0.9);
    g.fillRect(barX + barW * cfg.perfectRatio - 1, 322, 2, 11);

    this.fishingFootL
      .setVisible(true)
      .setPosition(140, 334)
      .setColor(f.ratio >= cfg.perfectRatio ? '#8fe8ff' : '#dfeaff')
      .setText(`进度 ${Math.round(f.progress * 100)}% · 绿区停留 ${Math.round(f.ratio * 100)}%（≥80% 完美）`);
    this.fishingFootR
      .setVisible(true)
      .setPosition(500, 334)
      .setColor(f.progress >= 0.65 ? '#ffe36e' : '#93a4cc')
      .setText('Space 抄网 ≥65%');
  }

  private pillBg(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    w: number,
    h: number,
    fill = 0x101833,
    stroke = 0x7fe3ff,
  ): void {
    g.fillStyle(fill, 0.86);
    g.fillRoundedRect(cx - w / 2, cy - h / 2, w, h, h / 2);
    g.lineStyle(2, stroke, 0.8);
    g.strokeRoundedRect(cx - w / 2, cy - h / 2, w, h, h / 2);
  }

  private updateCursor(): void {
    let cursor = 'default';
    if (!this.uiPaused) {
      if (this.buildSelection) cursor = 'crosshair';
      else if (this.fishing.phase === 'tension') cursor = 'ew-resize';
      else if (getPhase(this.state.time) === 'night') cursor = 'crosshair';
      else if (this.fishing.phase === 'idle') {
        if (this.findCloudAt(this.pointerX, this.pointerY)) cursor = 'pointer';
        else {
          const c = coreRectPx();
          if (
            this.pointerInWorld &&
            this.pointerX >= c.x &&
            this.pointerX <= c.x + c.w &&
            this.pointerY >= c.y &&
            this.pointerY <= c.y + c.h + 10
          ) {
            cursor = 'pointer';
          }
        }
      }
    }
    if (cursor !== this.lastCursor) {
      this.lastCursor = cursor;
      this.input.setDefaultCursor(cursor);
    }
  }

  // ---------------------------------------------------------------- API for App / tests

  /** 衣装/装备变更后：重绘岛主外观纹理并同步生命上限，槽位 UI 由 App 刷新。 */
  applyEquipmentChange(): void {
    if (!this.state.equipment) return;
    createPlayerOutfitTexture(this, this.state.equipment);
    const bonus = equipHpBonus(this.state.equipment);
    const p = this.player;
    if (p) {
      const oldMax = p.maxHp;
      p.maxHp = 120 + bonus;
      if (!p.dead) {
        if (p.maxHp > oldMax) p.hp += p.maxHp - oldMax;
        p.hp = Math.min(p.hp, p.maxHp);
      }
      const frame = p.moving ? Math.floor(p.walkTimer / 0.15) % 2 : 0;
      p.sprite.setTexture(`player-fit-${frame}`);
      this.floatText(p.x, p.y - p.height - 14, `换装完成 · 生命上限 ${p.maxHp}`, '#ffe1f0', 11);
      this.burst(p.x, p.y - 20, 0xffd9ec, 8, 70);
    }
    sfx.play('click');
    this.api.notifyState();
  }

  setUiPaused(paused: boolean): void {
    this.uiPaused = paused;
    if (paused) {
      this.pointerHold = false;
      this.touchReelHold = false;
      this.touchMoveX = 0;
      this.touchMoveY = 0;
      this.touchParryHeld = false;
      this.touchParryJustPressed = false;
      if (this.fishing.phase === 'charging') this.cancelCharge();
      for (const a of this.actorsGroup) {
        a.blocking = false;
        a.parryTime = 0;
      }
    }
  }

  // ---------------------------------------------------------------- touch controls

  setTouchMove(x: number, y: number): void {
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    if (Math.abs(x) < 0.12) x = 0;
    if (Math.abs(y) < 0.12) y = 0;
    this.touchMoveX = x;
    this.touchMoveY = y;
  }

  setTouchParry(hold: boolean): void {
    if (hold) {
      if (this.fishing.phase !== 'idle') return;
      this.touchParryHeld = true;
      this.touchParryJustPressed = true;
    } else {
      this.touchParryHeld = false;
    }
  }

  touchAttack(): void {
    if (this.uiPaused) return;
    if (this.fishing.phase === 'bite') {
      this.hookNow();
      return;
    }
    if (this.fishing.phase === 'tension') {
      this.touchReelHold = true;
      return;
    }
    if (this.fishing.phase !== 'idle' || this.buildSelection) return;
    this.onAttackInput();
  }

  touchSkill(): void {
    if (this.fishing.phase !== 'idle') return;
    this.onSkillInput();
  }

  touchUlt(): void {
    this.onUltKey();
  }

  touchDodge(): void {
    if (this.uiPaused || this.fishing.phase !== 'idle') return;
    this.dodgeActive();
  }

  touchLock(): void {
    this.onLockKey();
  }

  touchInteract(): void {
    this.onInteractKey();
  }

  touchSwitch(): void {
    this.switchLeader();
  }

  rebuildActorsForLoadedState(): void {
    // 读档/重开时由 App 重建整个 Phaser 实例，这里保留接口占位
  }

  getFishingHoldButtonVisible(): boolean {
    return this.fishing.phase === 'tension';
  }

  getSnapshot(): GameSnapshot {
    const fishing: FishingSnapshot = {
      phase: this.fishing.phase,
      marker: this.fishing.marker,
      zoneCenter: this.fishing.zoneCenter,
      zoneHalf: this.fishing.zoneHalf,
      coreHalf: this.fishing.coreHalf,
      progress: this.fishing.progress,
      inZoneRatio: this.fishing.ratio,
      targetCloudId: this.fishing.targetCloudId,
      targetCloudType: this.fishing.aimType,
      hold: this.pointerHold || this.touchReelHold,
      biteLeft: this.fishing.biteLeft,
    };
    const actors: ActorSnapshot[] = this.actorsGroup.map((a) => ({
      kind: a.kind,
      x: a.x,
      y: a.y,
      hp: Math.max(0, Math.round(a.hp)),
      maxHp: a.maxHp,
      alive: !a.dead,
      isLeader: a.kind === this.activeLeader,
      skillCd: a.skillCd,
      skillMaxCd: a.skillCdMax,
      ultCd: a.ultCd,
      ultMaxCd: a.ultCdMax,
      dodgeCd: a.dodgeCd,
      parryActive: a.parryTime > 0,
    }));
    const enemies: EnemySnapshot[] = this.enemies
      .filter((e) => e.state !== 'dead' && !e.remove)
      .map((e) => ({
        id: e.id,
        x: e.x,
        y: e.y,
        hp: Math.max(0, Math.round(e.hp)),
        maxHp: e.maxHp,
        state: e.state,
        target: e.target,
        windupProgress: e.state === 'windup' ? Phaser.Math.Clamp(e.stateTime / e.windupTime, 0, 1) : 0,
      }));
    const buildings: BuildingSnapshot[] = this.state.buildings
      .filter((b) => b.hp > 0)
      .map((b) => {
        const rect = buildingRectPx(b);
        return {
          id: b.id,
          type: b.type,
          col: b.col,
          row: b.row,
          x: rect.x,
          y: rect.y,
          w: rect.w,
          h: rect.h,
          cx: rect.cx,
          cy: rect.cy,
          size: BUILDINGS[b.type].size,
          hp: Math.round(b.hp),
          maxHp: b.maxHp,
          timer: b.timer,
        };
      });
    const clouds: CloudSnapshot[] = this.clouds.map((c) => ({
      id: c.id,
      type: c.type,
      x: c.x,
      y: c.baseY,
    }));
    const core = coreRectPx();
    const ghost = this.getGhostInfo();
    const moveGhost = this.getMoveGhostInfo();
    return {
      ready: true,
      phase: getPhase(this.state.time),
      time: this.state.time,
      timePaused: this.uiPaused,
      activeLeader: this.activeLeader,
      lvbuOwned: this.state.lvbuOwned,
      fishing,
      actors,
      enemies,
      buildings,
      clouds,
      core: { x: core.x, y: core.y, w: core.w, h: core.h, cx: core.cx, cy: core.cy, hp: this.state.coreHp, maxHp: this.state.coreMaxHp },
      buildMode: {
        active: this.buildSelection !== null,
        selected: this.buildSelection,
        ghostCol: moveGhost?.col ?? ghost?.col ?? -1,
        ghostRow: moveGhost?.row ?? ghost?.row ?? -1,
        valid: moveGhost?.valid ?? ghost?.valid ?? false,
        moveActive: this.moveMode,
        movingId: this.moveBuildingId,
      },
      waveActive: this.waveInProgress,
      waveCleared: this.state.dayWaveCleared,
      rodCopyTimer: this.state.rodCopyTimer,
      canvas: { width: 640, height: 360 },
    };
  }

  debugGrant(items: Partial<Record<ItemId, number>>, quality = 1): void {
    for (const [id, qty] of Object.entries(items) as [ItemId, number][]) {
      addItem(this.state.inventory, id, qty, quality, false);
    }
    this.api.notifyState();
  }

  debugKillWave(): void {
    for (const e of [...this.enemies]) {
      if (e.state !== 'dead' && !e.remove) this.damageEnemy(e, 99999, 0, 0, '#ffe36e', '测试', true);
    }
    this.updateEnemies(0.016);
  }

  debugForceBiteNow(): void {
    if (this.fishing.phase === 'waiting') this.fishing.waitLeft = 0;
  }

  debugSetTensionProgress(value: number): void {
    if (this.fishing.phase !== 'tension') return;
    this.fishing.progress = Phaser.Math.Clamp(value, 0, 1);
    if (value >= 1) this.resolveCatch(true);
  }

  debugSetTime(seconds: number): void {
    this.state.time = Phaser.Math.Clamp(seconds, 0, DAY_DURATION - 0.1);
    this.api.notifyState();
  }
}

function describeRewardShort(reward: { id: ItemId; qty: number; quality: number }): string {
  const quality = QUALITIES[Math.max(0, Math.min(QUALITIES.length - 1, Math.round(reward.quality)))];
  return `${quality.name}${ITEMS[reward.id].name}×${reward.qty}`;
}
