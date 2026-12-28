import { CLOUDS, CLOUD_TYPES, QUALITIES } from './data';
import { clampQuality } from './logic';
import { pickWeighted } from './rng';
import type { CatchResult, CloudType, RewardItem, RunState, TalentId, TraitId } from './types';
import type { Rng } from './rng';

export function cloudWeights(talent: TalentId, trait: TraitId): Record<CloudType, number> {
  const weights: Record<CloudType, number> = {
    white: CLOUDS.white.weight,
    rain: CLOUDS.rain.weight,
    color: CLOUDS.color.weight,
    gold: CLOUDS.gold.weight,
    black: CLOUDS.black.weight,
  };
  if (talent === 'angler') {
    weights.rain *= 1.8;
    weights.color *= 1.8;
    weights.gold *= 1.8;
  }
  if (trait === 'rainbow') {
    weights.color *= 1.3;
    weights.gold *= 1.3;
  }
  return weights;
}

export function rollCloudType(
  talent: TalentId,
  trait: TraitId,
  rng: Rng,
  allowGold = true,
): CloudType {
  const weights = cloudWeights(talent, trait);
  const entries = CLOUD_TYPES.filter((id) => id !== 'gold' || allowGold).map((id) => ({
    item: id,
    weight: weights[id],
  }));
  return pickWeighted(entries, rng);
}

export function goldGuaranteeNeed(talent: TalentId): number {
  return talent === 'angler' ? 2 : 3;
}

/** 在“下一次抛竿”前调用：第 N 竿是否触发金云保底。 */
export function shouldGuaranteeGold(state: Pick<RunState, 'casts' | 'lvbuOwned' | 'talent'>): boolean {
  return !state.lvbuOwned && state.casts + 1 >= goldGuaranteeNeed(state.talent);
}

export function effectiveCastCloudType(
  base: CloudType,
  state: Pick<RunState, 'casts' | 'lvbuOwned' | 'talent'>,
): CloudType {
  return shouldGuaranteeGold(state) ? 'gold' : base;
}

export interface BiteRange {
  min: number;
  max: number;
}

export function biteDelayRange(cloud: CloudType): BiteRange {
  switch (cloud) {
    case 'gold':
      return { min: 1.4, max: 2.3 };
    case 'black':
      return { min: 1.7, max: 2.7 };
    case 'color':
      return { min: 1.3, max: 2.2 };
    case 'rain':
      return { min: 1.2, max: 2.0 };
    default:
      return { min: 1.0, max: 1.8 };
  }
}

export interface TensionConfig {
  zoneHalf: number;
  coreHalf: number;
  progressGain: number;
  progressLoss: number;
  reelSpeed: number;
  fallSpeed: number;
  startProgress: number;
  amplitude: number;
  perfectRatio: number;
  startMarker: number;
}

export const BASE_TENSION_CONFIG: TensionConfig = {
  zoneHalf: 0.165,
  coreHalf: 0.065,
  progressGain: 0.25,
  progressLoss: 0.1,
  reelSpeed: 0.95,
  fallSpeed: 0.82,
  startProgress: 0.2,
  amplitude: 0.3,
  perfectRatio: 0.8,
  startMarker: 0.5,
};

export function tensionConfig(talent: TalentId): TensionConfig {
  if (talent === 'angler') {
    return { ...BASE_TENSION_CONFIG, zoneHalf: 0.2, coreHalf: 0.08 };
  }
  return { ...BASE_TENSION_CONFIG };
}

/** 绿区中心轨迹：平滑的鱼挣扎摆动，0.18–0.82 之间。 */
export function zoneCenterAt(elapsed: number, phaseOffset = 0): number {
  const raw =
    0.5 +
    0.24 * Math.sin(elapsed * 1.35 + phaseOffset) +
    0.08 * Math.sin(elapsed * 2.6 + phaseOffset * 1.7);
  return Math.max(0.18, Math.min(0.82, raw));
}

function applyPerfect(rewards: RewardItem[], perfect: boolean, talent: TalentId): RewardItem[] {
  if (!perfect) return rewards;
  const qualityBonus = talent === 'angler' ? 2 : 1;
  return rewards.map((reward, index) => ({
    ...reward,
    qty: reward.qty + (index === 0 ? 1 : 0),
    quality: clampQuality(reward.quality + qualityBonus),
  }));
}

export interface CatchParams {
  cloud: CloudType;
  perfect: boolean;
  talent: TalentId;
  lvbuOwned: boolean;
  rng: Rng;
}

export function rollCatchReward(params: CatchParams): CatchResult {
  const { cloud, perfect, talent, lvbuOwned, rng } = params;
  if (cloud === 'gold' && !lvbuOwned) {
    const rewards: RewardItem[] = perfect ? [{ id: 'crystal', qty: 1, quality: 3 }] : [];
    return { rewards, lvbuGain: true, hpCostRatio: 0, golden: true, cloud };
  }

  let rewards: RewardItem[];
  switch (cloud) {
    case 'white': {
      const roll = rng();
      if (roll < 0.42) rewards = [{ id: 'fish', qty: 1, quality: 1 }];
      else if (roll < 0.62) rewards = [{ id: 'wood', qty: 2, quality: 1 }];
      else if (roll < 0.82) rewards = [{ id: 'stone', qty: 2, quality: 1 }];
      else rewards = [{ id: 'clay', qty: 2, quality: 1 }];
      break;
    }
    case 'rain': {
      rewards = [
        { id: 'water', qty: 2, quality: 1 },
        { id: 'fish', qty: 1, quality: 1 },
      ];
      break;
    }
    case 'color': {
      const roll = rng();
      if (roll < 0.55) rewards = [{ id: 'shell', qty: 1, quality: 2 }];
      else if (roll < 0.72) rewards = [{ id: 'candy', qty: 1, quality: 2 }];
      else rewards = [{ id: 'fish', qty: 2, quality: 2 }];
      break;
    }
    case 'gold': {
      const bonus = rng() < 0.5 ? 'shell' : 'candy';
      rewards = [
        { id: 'crystal', qty: 1, quality: 3 },
        { id: bonus, qty: 1, quality: 2 },
      ];
      break;
    }
    case 'black':
    default: {
      rewards = [
        { id: 'crystal', qty: 1, quality: 4 },
        { id: 'shell', qty: 1, quality: 3 },
      ];
      break;
    }
  }

  rewards = applyPerfect(rewards, perfect, talent);
  return {
    rewards,
    lvbuGain: false,
    hpCostRatio: cloud === 'black' ? 0.12 : 0,
    golden: cloud === 'gold',
    cloud,
  };
}

export function cloudLabel(cloud: CloudType): string {
  return CLOUDS[cloud].name;
}

export function describeReward(reward: RewardItem): string {
  const quality = QUALITIES[clampQuality(reward.quality)];
  return `${quality.name}${cloudRewardName(reward.id)}×${reward.qty}`;
}

function cloudRewardName(id: RewardItem['id']): string {
  const names: Record<string, string> = {
    fish: '云海鱼',
    wood: '木料',
    stone: '石料',
    clay: '黏土',
    water: '清水',
    shell: '彩贝',
    candy: '云华糖',
    crystal: '空晶',
    soup: '云海鱼汤',
    brick: '砖块',
    rod: '云纹钓竿',
    rod_copy: '复印钓竿',
  };
  return names[id] ?? id;
}
