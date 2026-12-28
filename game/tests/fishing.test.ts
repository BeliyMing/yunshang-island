import { describe, expect, it } from 'vitest';
import {
  CHANNEL_TEMPLATES,
  EVENT_TEMPLATES,
  makeEventMessage,
  makePoolMessage,
  renderChannelText,
  type ChannelEvent,
} from '../src/game/channel';
import { CLOUDS, QUALITIES } from '../src/game/data';
import {
  BASE_TENSION_CONFIG,
  biteDelayRange,
  cloudLabel,
  cloudWeights,
  describeReward,
  effectiveCastCloudType,
  goldGuaranteeNeed,
  rollCatchReward,
  shouldGuaranteeGold,
  tensionConfig,
  zoneCenterAt,
} from '../src/game/fishing';
import { rngFrom } from '../src/game/rng';

describe('云团权重与保底', () => {
  it('先天钓圣让雨云 / 彩云 / 金云权重 ×1.8，彩云环绕让彩云 / 金云 ×1.3', () => {
    const base = cloudWeights('copy', 'spring');
    expect(base.white).toBe(CLOUDS.white.weight);
    expect(base.black).toBe(CLOUDS.black.weight);

    const angler = cloudWeights('angler', 'spring');
    expect(angler.white).toBeCloseTo(base.white);
    expect(angler.rain).toBeCloseTo(base.rain * 1.8);
    expect(angler.color).toBeCloseTo(base.color * 1.8);
    expect(angler.gold).toBeCloseTo(base.gold * 1.8);
    expect(angler.black).toBeCloseTo(base.black);

    const rainbow = cloudWeights('copy', 'rainbow');
    expect(rainbow.color).toBeCloseTo(base.color * 1.3);
    expect(rainbow.gold).toBeCloseTo(base.gold * 1.3);
    expect(rainbow.white).toBeCloseTo(base.white);

    const both = cloudWeights('angler', 'rainbow');
    expect(both.gold).toBeCloseTo(base.gold * 1.8 * 1.3);
  });

  it('金云保底：普通第 3 竿、先天钓圣第 2 竿，吕布到手后不再保底', () => {
    expect(goldGuaranteeNeed('copy')).toBe(3);
    expect(goldGuaranteeNeed('craft')).toBe(3);
    expect(goldGuaranteeNeed('angler')).toBe(2);

    expect(shouldGuaranteeGold({ casts: 0, lvbuOwned: false, talent: 'copy' })).toBe(false);
    expect(shouldGuaranteeGold({ casts: 1, lvbuOwned: false, talent: 'copy' })).toBe(false);
    expect(shouldGuaranteeGold({ casts: 2, lvbuOwned: false, talent: 'copy' })).toBe(true);
    expect(shouldGuaranteeGold({ casts: 2, lvbuOwned: true, talent: 'copy' })).toBe(false);
    expect(shouldGuaranteeGold({ casts: 0, lvbuOwned: false, talent: 'angler' })).toBe(false);
    expect(shouldGuaranteeGold({ casts: 1, lvbuOwned: false, talent: 'angler' })).toBe(true);
    expect(shouldGuaranteeGold({ casts: 1, lvbuOwned: true, talent: 'angler' })).toBe(false);

    const state = { casts: 2, lvbuOwned: false, talent: 'copy' as const };
    expect(effectiveCastCloudType('white', state)).toBe('gold');
    expect(effectiveCastCloudType('black', { ...state, lvbuOwned: true })).toBe('black');
  });

  it('各云团咬钩延迟区间合法', () => {
    for (const cloud of ['white', 'rain', 'color', 'gold', 'black'] as const) {
      const range = biteDelayRange(cloud);
      expect(range.min).toBeGreaterThan(0);
      expect(range.max).toBeGreaterThan(range.min);
      expect(cloudLabel(cloud)).toBe(CLOUDS[cloud].name);
    }
  });
});

describe('张力 QTE 配置', () => {
  it('先天钓圣绿区与核心区更宽，其余一致', () => {
    expect(tensionConfig('copy')).toEqual(BASE_TENSION_CONFIG);
    expect(tensionConfig('craft')).toEqual(BASE_TENSION_CONFIG);
    const angler = tensionConfig('angler');
    expect(angler.zoneHalf).toBeGreaterThan(BASE_TENSION_CONFIG.zoneHalf);
    expect(angler.coreHalf).toBeGreaterThan(BASE_TENSION_CONFIG.coreHalf);
    expect(angler.progressGain).toBe(BASE_TENSION_CONFIG.progressGain);
  });

  it('绿区中心轨迹始终在 0.18–0.82 之间且平滑摆动', () => {
    for (let t = 0; t < 40; t += 0.05) {
      const c = zoneCenterAt(t, 0.7);
      expect(c).toBeGreaterThanOrEqual(0.18);
      expect(c).toBeLessThanOrEqual(0.82);
    }
    const samples = new Set<number>();
    for (let t = 0; t < 6; t += 0.2) samples.add(Number(zoneCenterAt(t).toFixed(2)));
    expect(samples.size).toBeGreaterThan(5);
  });
});

describe('收获奖励', () => {
  it('未拥有吕布时金云必得吕布，完美收线额外给空晶', () => {
    const plain = rollCatchReward({
      cloud: 'gold',
      perfect: false,
      talent: 'copy',
      lvbuOwned: false,
      rng: () => 0.1,
    });
    expect(plain.lvbuGain).toBe(true);
    expect(plain.golden).toBe(true);
    expect(plain.rewards).toEqual([]);
    expect(plain.hpCostRatio).toBe(0);

    const perfect = rollCatchReward({
      cloud: 'gold',
      perfect: true,
      talent: 'copy',
      lvbuOwned: false,
      rng: () => 0.1,
    });
    expect(perfect.lvbuGain).toBe(true);
    expect(perfect.rewards).toEqual([{ id: 'crystal', qty: 1, quality: 3 }]);
  });

  it('已拥有吕布后金云给空晶 + 彩贝/云华糖', () => {
    const res = rollCatchReward({
      cloud: 'gold',
      perfect: false,
      talent: 'copy',
      lvbuOwned: true,
      rng: () => 0.2,
    });
    expect(res.lvbuGain).toBe(false);
    expect(res.golden).toBe(true);
    expect(res.rewards[0]).toMatchObject({ id: 'crystal', qty: 1, quality: 3 });
    expect(['shell', 'candy']).toContain(res.rewards[1].id);
  });

  it('完美收线：数量 +1、品质 +1；先天钓圣再 +1 档并封顶', () => {
    const plain = rollCatchReward({
      cloud: 'color',
      perfect: false,
      talent: 'copy',
      lvbuOwned: true,
      rng: () => 0,
    });
    expect(plain.rewards).toEqual([{ id: 'shell', qty: 1, quality: 2 }]);

    const perfect = rollCatchReward({
      cloud: 'color',
      perfect: true,
      talent: 'copy',
      lvbuOwned: true,
      rng: () => 0,
    });
    expect(perfect.rewards[0]).toMatchObject({ id: 'shell', qty: 2, quality: 3 });

    const angler = rollCatchReward({
      cloud: 'black',
      perfect: true,
      talent: 'angler',
      lvbuOwned: true,
      rng: () => 0,
    });
    expect(angler.hpCostRatio).toBe(0.12);
    expect(angler.rewards[0].id).toBe('crystal');
    expect(angler.rewards[0].qty).toBe(2);
    const maxQuality = QUALITIES.length - 1;
    expect(angler.rewards[0].quality).toBe(maxQuality);
  });

  it('黑云有生命代价，白云 / 雨云 / 彩云无代价', () => {
    for (const cloud of ['white', 'rain', 'color'] as const) {
      const res = rollCatchReward({
        cloud,
        perfect: false,
        talent: 'copy',
        lvbuOwned: true,
        rng: () => 0.3,
      });
      expect(res.hpCostRatio).toBe(0);
      expect(res.rewards.length).toBeGreaterThan(0);
      expect(res.lvbuGain).toBe(false);
    }
    const black = rollCatchReward({
      cloud: 'black',
      perfect: false,
      talent: 'copy',
      lvbuOwned: true,
      rng: () => 0.3,
    });
    expect(black.hpCostRatio).toBeCloseTo(0.12);
    expect(black.rewards.map((r) => r.id)).toEqual(['crystal', 'shell']);
  });

  it('describeReward 拼接品质与数量', () => {
    expect(describeReward({ id: 'fish', qty: 2, quality: 3 })).toBe('稀有云海鱼×2');
  });
});

describe('云海频道', () => {
  it('公共池模板不少于 20 条，12 类事件模板齐全', () => {
    expect(CHANNEL_TEMPLATES.length).toBeGreaterThanOrEqual(20);
    const events: ChannelEvent[] = [
      'talent',
      'lvbu',
      'gold',
      'perfect',
      'copy',
      'copyRod',
      'build',
      'waveStart',
      'waveClear',
      'defenseLose',
      'day',
      'eat',
    ];
    for (const ev of events) {
      expect(EVENT_TEMPLATES[ev].length).toBeGreaterThan(0);
      for (const tpl of EVENT_TEMPLATES[ev]) {
        expect(tpl.tag).toBeTruthy();
        expect(tpl.text.length).toBeGreaterThan(4);
      }
    }
  });

  it('模板占位符全部被替换，且不会连续重复同一条', () => {
    const ctx = {
      name: '云上阿青',
      id: '4321',
      talent: '无限复制',
      trait: '灵泉',
      day: 3,
      cloud: '彩云',
    };
    for (const tpl of CHANNEL_TEMPLATES) {
      const text = renderChannelText(tpl.text, ctx);
      expect(text).not.toMatch(/\{[a-z]+\}/);
      expect(text).not.toContain('undefined');
    }
    let last = '';
    let id = 1;
    for (let i = 0; i < 30; i += 1) {
      const msg = makePoolMessage(rngFrom(99, 'channel', String(id)), ctx, id, last);
      expect(msg.kind).toBe('pool');
      expect(msg.id).toBe(id);
      expect(msg.text).not.toBe(last);
      expect(msg.timeLabel).toMatch(/^\d{2}:\d{2}$/);
      last = msg.text;
      id += 1;
    }
    const ev = makeEventMessage('lvbu', ctx, 50);
    expect(ev.kind).toBe('event');
    expect(ev.text).toContain('云上阿青');
    expect(ev.text).toContain('吕布');
    expect(ev.timeLabel).toMatch(/^\d{2}:\d{2}$/);
  });
});
