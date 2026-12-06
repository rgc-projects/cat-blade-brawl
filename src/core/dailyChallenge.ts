/**
 * V1.35「每日异变特训」（零后端确定性 Daily Run）
 * 借鉴《杀戮尖塔》Daily Climb：基于自然日 YYYY-MM-DD 生成全服一致的英雄、章节、固定随机种子与正负异变词条对。
 */
import { CHAPTER_LIST } from './chapters';
import { HERO_LIST } from './heroes';
import { ChapterId, HeroId } from './types';

export type DailyMutatorId =
  | 'double_overclock'
  | 'full_rack_start'
  | 'elemental_storm'
  | 'forge_frenzy'
  | 'starlight_favor'
  | 'greed_feast'
  | 'glass_cannon'
  | 'melee_only'
  | 'swift_hunt'
  | 'fate_shelf'
  | 'elite_siege'
  | 'no_revive_bounty';

export interface DailyMutatorDef {
  id: DailyMutatorId;
  kind: 'boon' | 'risk';
  name: string;
  icon: string;
  color: string;
  desc: string;
}

export const DAILY_MUTATORS: Record<DailyMutatorId, DailyMutatorDef> = {
  double_overclock: {
    id: 'double_overclock',
    kind: 'boon',
    name: '双倍超频',
    icon: '⚡',
    color: '#38bdf8',
    desc: '全武器攻速 +45%，英雄主动技冷却 -30%',
  },
  full_rack_start: {
    id: 'full_rack_start',
    kind: 'boon',
    name: '满仓开局',
    icon: '🎒',
    color: '#fbbf24',
    desc: '开局直接获得 4 把随机 T2 武器与 +80 启动金币',
  },
  elemental_storm: {
    id: 'elemental_storm',
    kind: 'boon',
    name: '元素风暴',
    icon: '🌩️',
    color: '#c084fc',
    desc: '元素共鸣伤害 +80%，全武器基础伤害 +15%',
  },
  forge_frenzy: {
    id: 'forge_frenzy',
    kind: 'boon',
    name: '神铸狂潮',
    icon: '⚒️',
    color: '#34d399',
    desc: '军械库高阶武器出现率翻倍，每次合成返还 +15 金币',
  },
  starlight_favor: {
    id: 'starlight_favor',
    kind: 'boon',
    name: '星穹赐福',
    icon: '✦',
    color: '#fde047',
    desc: '每通过 3 波额外触发 1 次金色祝福三选一',
  },
  greed_feast: {
    id: 'greed_feast',
    kind: 'boon',
    name: '贪婪盛宴',
    icon: '💰',
    color: '#f59e0b',
    desc: '击败金币收益 +80%，每波额外刷新霓虹补给晶箱',
  },
  glass_cannon: {
    id: 'glass_cannon',
    kind: 'risk',
    name: '玻璃大炮',
    icon: '💥',
    color: '#fb7185',
    desc: '最大生命上限 -35%，但全武器基础伤害 +40%',
  },
  melee_only: {
    id: 'melee_only',
    kind: 'risk',
    name: '纯粹近战',
    icon: '⚔️',
    color: '#f97316',
    desc: '军械库仅刷新近战武器，且全伤害 +25%',
  },
  swift_hunt: {
    id: 'swift_hunt',
    kind: 'risk',
    name: '极速追猎',
    icon: '💨',
    color: '#ec4899',
    desc: '全部敌人移速 +25%，但击败掉落回血包概率翻倍',
  },
  fate_shelf: {
    id: 'fate_shelf',
    kind: 'risk',
    name: '命运货架',
    icon: '🎲',
    color: '#a855f7',
    desc: '军械库禁止手动刷新，但所有商品全场 7 折',
  },
  elite_siege: {
    id: 'elite_siege',
    kind: 'risk',
    name: '精英围城',
    icon: '👑',
    color: '#ef4444',
    desc: '第 3/6/9 波升级为双精英围猎，掉落双倍星辰宝箱',
  },
  no_revive_bounty: {
    id: 'no_revive_bounty',
    kind: 'risk',
    name: '孤注一掷',
    icon: '🔥',
    color: '#f43f5e',
    desc: '本局禁止看广告复活，但通关额外获得高额积分加成',
  },
};

const BOON_IDS: DailyMutatorId[] = [
  'double_overclock',
  'full_rack_start',
  'elemental_storm',
  'forge_frenzy',
  'starlight_favor',
  'greed_feast',
];

const RISK_IDS: DailyMutatorId[] = [
  'glass_cannon',
  'melee_only',
  'swift_hunt',
  'fate_shelf',
  'elite_siege',
  'no_revive_bounty',
];

export interface DailyChallengeSpec {
  dateKey: string;
  seed: number;
  heroId: HeroId;
  chapterId: ChapterId;
  totalWaves: number;
  boon: DailyMutatorDef;
  risk: DailyMutatorDef;
  mutatorIds: [DailyMutatorId, DailyMutatorId];
}

export function hashDateKeyToSeed(dateKey: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < dateKey.length; i++) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) || 1337;
}

/** 轻量确定性 Mulberry32 PRNG，确保同一天全服商店货架与事件 100% 一致 */
export function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getDailyChallengeSpec(dateKey: string): DailyChallengeSpec {
  const seed = hashDateKeyToSeed(`cat-blade-daily:${dateKey}`);
  const rng = createSeededRng(seed);
  const hero = HERO_LIST[Math.floor(rng() * HERO_LIST.length)] ?? HERO_LIST[0];
  const chapter = CHAPTER_LIST[Math.floor(rng() * CHAPTER_LIST.length)] ?? CHAPTER_LIST[0];
  const boonId = BOON_IDS[Math.floor(rng() * BOON_IDS.length)] ?? BOON_IDS[0];
  const riskId = RISK_IDS[Math.floor(rng() * RISK_IDS.length)] ?? RISK_IDS[0];
  return {
    dateKey,
    seed,
    heroId: hero.id,
    chapterId: chapter.id,
    totalWaves: 12,
    boon: DAILY_MUTATORS[boonId],
    risk: DAILY_MUTATORS[riskId],
    mutatorIds: [boonId, riskId],
  };
}

export function calculateDailyChallengeScore(
  waveReached: number,
  kills: number,
  hpRatio: number,
  durationSec: number,
  cleared: boolean,
  noReviveBounty = false,
): number {
  const wavePts = Math.max(1, waveReached) * 180;
  const killPts = Math.max(0, Math.floor(kills)) * 3;
  const hpPts = cleared ? Math.round(Math.max(0, Math.min(1, hpRatio)) * 600) : 0;
  const speedPts = cleared ? Math.max(0, Math.round(900 - Math.min(900, durationSec * 1.4))) : 0;
  const clearPts = cleared ? (noReviveBounty ? 1600 : 1000) : 0;
  return wavePts + killPts + hpPts + speedPts + clearPts;
}
