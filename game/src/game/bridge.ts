import type { ChannelEvent } from './channel';
import type { BuildingType, CloudType, Phase, RunState } from './types';

export interface FishingSnapshot {
  phase: 'idle' | 'charging' | 'waiting' | 'bite' | 'tension';
  marker: number;
  zoneCenter: number;
  zoneHalf: number;
  coreHalf: number;
  progress: number;
  inZoneRatio: number;
  targetCloudId: number | null;
  targetCloudType: CloudType | null;
  hold: boolean;
  biteLeft: number;
}

export interface ActorSnapshot {
  kind: 'player' | 'lvbu';
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  isLeader: boolean;
  skillCd: number;
  skillMaxCd: number;
  ultCd: number;
  ultMaxCd: number;
  dodgeCd: number;
  parryActive: boolean;
}

export interface EnemySnapshot {
  id: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  state: string;
  target: string;
  windupProgress: number;
}

export interface BuildingSnapshot {
  id: number;
  type: BuildingType;
  col: number;
  row: number;
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
  size: number;
  hp: number;
  maxHp: number;
  timer: number;
}

export interface CloudSnapshot {
  id: number;
  type: CloudType;
  x: number;
  y: number;
}

export interface GameSnapshot {
  ready: boolean;
  phase: Phase;
  time: number;
  timePaused: boolean;
  activeLeader: 'player' | 'lvbu';
  lvbuOwned: boolean;
  fishing: FishingSnapshot;
  actors: ActorSnapshot[];
  enemies: EnemySnapshot[];
  buildings: BuildingSnapshot[];
  clouds: CloudSnapshot[];
  core: { x: number; y: number; w: number; h: number; cx: number; cy: number; hp: number; maxHp: number };
  buildMode: {
    active: boolean;
    selected: BuildingType | null;
    ghostCol: number;
    ghostRow: number;
    valid: boolean;
    moveActive: boolean;
    movingId: number | null;
  };
  waveActive: boolean;
  waveCleared: boolean;
  rodCopyTimer: number;
  canvas?: { width: number; height: number };
}

export interface GameApi {
  getState(): RunState;
  notifyState(): void;
  toast(text: string, tone?: 'info' | 'good' | 'warn' | 'bad'): void;
  pushChannel(event: ChannelEvent): void;
  pushPoolChannel(): void;
  openCoreMenu(): void;
  openDaySummary(): void;
  onLvBuJoined(): void;
  onDefenseResult(result: 'win' | 'lose'): void;
  onBuildModeChanged(active: boolean, selected: BuildingType | null): void;
  onMoveModeChanged?(active: boolean, movingId: number | null): void;
  onLvBuAutoFish?: () => void;
  requestSave(silent?: boolean): void;
  isUiPaused(): boolean;
  unlockAudio(): void;
  onSceneReady(): void;
  onFloatingHint(text: string): void;
}

let currentApi: GameApi | null = null;

export function setGameApi(api: GameApi | null): void {
  currentApi = api;
}

export function getGameApi(): GameApi | null {
  return currentApi;
}
