/**
 * V1.48「每日异变特训」（零后端确定性 Daily Run · 10首领混编 + 双王池 + S/A/B评级）
 * 借鉴《杀戮尖塔》Daily Climb 与《弹壳特攻队》阶段进度：基于自然日 YYYY-MM-DD 生成全服一致的英雄、章节、中段/关底首领、固定随机种子与正负异变词条对。
 */
import { WEAPON_LIST } from './catalog';
import { CHAPTER_LIST, DUO_BOSS_PAIRS } from './chapters';
import { HERO_LIST } from './heroes';
import { ChapterId, EnemyKind, HeroId } from './types';

export type DailyMutatorId =
  | 'double_overclock'
  | 'full_rack_start'
  | 'mono_armory'
  | 'elemental_storm'
  | 'forge_frenzy'
  | 'starlight_favor'
  | 'greed_feast'
  | 'glass_cannon'
  | 'melee_only'
  | 'swift_hunt'
  | 'swarm_rush'
  | 'fate_shelf'
  | 'elite_siege'
  | 'no_revive_bounty'
  | 'duo_boss';

/** V1.48 全图鉴 10 位实装首领池（供每日特训第 6 波中段首领 & 第 12 波关底首领按日随机抽取） */
export const DAILY_BOSS_POOL: EnemyKind[] = [
  'boss_samurai',
  'boss_fox',
  'boss_catgod',
  'boss',
  'boss_taotie',
  'boss_zhulong',
  'boss_spider',
  'boss_astrolabe',
  'boss_twins',
  'boss_xuanwu',
];

export interface DailyChallengeGrade {
  grade: 'S' | 'A' | 'B' | 'C';
  label: string;
  color: string;
}

export function getDailyChallengeGrade(score: number, cleared: boolean): DailyChallengeGrade {
  if (cleared && score >= 4600) return { grade: 'S', label: '星穹宗师', color: '#fde047' };
  if (cleared) return { grade: 'A', label: '特训精英', color: '#38bdf8' };
  if (score >= 1800) return { grade: 'B', label: '突围新锐', color: '#34d399' };
  return { grade: 'C', label: '初探试炼', color: '#94a3b8' };
}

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
  mono_armory: {
    id: 'mono_armory',
    kind: 'boon',
    name: '专精军械',
    icon: '🎯',
    color: '#22d3ee',
    desc: '开局即持同款专精武器（三阶+二阶），商店高频刷新该武器，极速合成神阶',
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
  swarm_rush: {
    id: 'swarm_rush',
    kind: 'risk',
    name: '狂潮加速',
    icon: '⏱️',
    color: '#f97316',
    desc: '非首领波时长缩短 25%、刷怪提速 40%，通关额外获得高额积分',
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
    desc: '第 3/9/11 波升级为双精英围猎，掉落双倍星辰宝箱',
  },
  no_revive_bounty: {
    id: 'no_revive_bounty',
    kind: 'risk',
    name: '孤注一掷',
    icon: '🔥',
    color: '#f43f5e',
    desc: '本局禁止看广告复活，但通关额外获得高额积分加成',
  },
  duo_boss: {
    id: 'duo_boss',
    kind: 'risk',
    name: '双王降临',
    icon: '⚔️',
    color: '#fb7185',
    desc: '关底首领升级为生态双王协战（错峰大招），通关额外获得高额积分',
  },
};

const BOON_IDS: DailyMutatorId[] = [
  'double_overclock',
  'full_rack_start',
  'mono_armory',
  'elemental_storm',
  'forge_frenzy',
  'starlight_favor',
  'greed_feast',
];

const RISK_IDS: DailyMutatorId[] = [
  'glass_cannon',
  'melee_only',
  'swift_hunt',
  'swarm_rush',
  'fate_shelf',
  'elite_siege',
  'no_revive_bounty',
  'duo_boss',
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
  /** V1.48 第 6 波每日随机中段首领（全图鉴 10 位首领抽取，与关底不重复） */
  midBossKind: EnemyKind;
  /** V1.48 第 12 波每日随机关底首领（全图鉴 10 位首领 / 双王异变时取 5 对精选生态双王主王） */
  finalBossKind: EnemyKind;
  /** 双王异变时的第 12 波副王 */
  finalBossKind2?: EnemyKind;
  /** 双王异变时的组合称号 */
  duoTitle?: string;
  /** 专精军械赐福时的今日指定武器 ID */
  monoWeaponId?: string;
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

  // V1.48 跨章节全图鉴首领混编：第 12 波关底（双王词条则抽 5 对生态双王之一）+ 第 6 波不重复中段首领
  let finalBossKind: EnemyKind;
  let finalBossKind2: EnemyKind | undefined;
  let duoTitle: string | undefined;
  if (riskId === 'duo_boss') {
    const pair = DUO_BOSS_PAIRS[Math.floor(rng() * DUO_BOSS_PAIRS.length)] ?? DUO_BOSS_PAIRS[0];
    finalBossKind = pair.primary;
    finalBossKind2 = pair.secondary;
    duoTitle = pair.title;
  } else {
    finalBossKind = DAILY_BOSS_POOL[Math.floor(rng() * DAILY_BOSS_POOL.length)] ?? chapter.bossKind;
  }
  const midPool = DAILY_BOSS_POOL.filter((b) => b !== finalBossKind && b !== finalBossKind2);
  const midBossKind = midPool[Math.floor(rng() * midPool.length)] ?? DAILY_BOSS_POOL[0];

  let monoWeaponId: string | undefined;
  if (boonId === 'mono_armory') {
    const wPool = riskId === 'melee_only' ? WEAPON_LIST.filter((w) => w.style !== 'ranged') : WEAPON_LIST;
    monoWeaponId = (wPool[Math.floor(rng() * wPool.length)] ?? wPool[0])?.id;
  }

  return {
    dateKey,
    seed,
    heroId: hero.id,
    chapterId: chapter.id,
    totalWaves: 12,
    boon: DAILY_MUTATORS[boonId],
    risk: DAILY_MUTATORS[riskId],
    mutatorIds: [boonId, riskId],
    midBossKind,
    finalBossKind,
    finalBossKind2,
    duoTitle,
    monoWeaponId,
  };
}

export function calculateDailyChallengeScore(
  waveReached: number,
  kills: number,
  hpRatio: number,
  durationSec: number,
  cleared: boolean,
  noReviveBounty = false,
  duoBossBounty = false,
  swarmRushBounty = false,
): number {
  const wavePts = Math.max(1, waveReached) * 180;
  const killPts = Math.max(0, Math.floor(kills)) * 3;
  const hpPts = cleared ? Math.round(Math.max(0, Math.min(1, hpRatio)) * 600) : 0;
  const speedPts = cleared ? Math.max(0, Math.round(900 - Math.min(900, durationSec * 1.4))) : 0;
  const clearPts = cleared
    ? 1000 + (noReviveBounty ? 600 : 0) + (duoBossBounty ? 550 : 0) + (swarmRushBounty ? 450 : 0)
    : 0;
  return wavePts + killPts + hpPts + speedPts + clearPts;
}
