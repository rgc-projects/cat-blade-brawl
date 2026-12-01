/**
 * 局外成长体系数据定义（纯 TypeScript，零 DOM 依赖）
 * - 星魂天赋树（6 项永久强化）
 * - 每日 3 项轻量悬赏任务（按自然日 YYYY-MM-DD 自动轮换）
 * - 对局星尘收益计算公式
 */

export type TalentId = 'vitality' | 'might' | 'agility' | 'fortune' | 'focus' | 'haste';

export interface TalentDef {
  id: TalentId;
  name: string;
  icon: string;
  maxLevel: number;
  baseCost: number;
  costStep: number;
  perLevelValue: number;
  unitLabel: string;
  description: string;
}

export const TALENTS: Record<TalentId, TalentDef> = {
  vitality: {
    id: 'vitality',
    name: '强韧心核',
    icon: '❤️',
    maxLevel: 8,
    baseCost: 20,
    costStep: 15,
    perLevelValue: 8,
    unitLabel: '生命',
    description: '永久提升开局最大生命上限',
  },
  might: {
    id: 'might',
    name: '星钢锻造',
    icon: '⚔️',
    maxLevel: 8,
    baseCost: 24,
    costStep: 18,
    perLevelValue: 0.04,
    unitLabel: '%伤害',
    description: '永久提升全武器与主动技基础伤害',
  },
  agility: {
    id: 'agility',
    name: '灵猫疾步',
    icon: '💨',
    maxLevel: 6,
    baseCost: 20,
    costStep: 16,
    perLevelValue: 0.03,
    unitLabel: '%移速',
    description: '永久提升悬浮移动速度与走位手感',
  },
  fortune: {
    id: 'fortune',
    name: '招财嗅觉',
    icon: '🪙',
    maxLevel: 6,
    baseCost: 18,
    costStep: 15,
    perLevelValue: 5,
    unitLabel: '初始金币',
    description: '开局自带更多黑市金币，更快凑出羁绊',
  },
  focus: {
    id: 'focus',
    name: '暴击直觉',
    icon: '🎯',
    maxLevel: 6,
    baseCost: 24,
    costStep: 18,
    perLevelValue: 0.02,
    unitLabel: '%暴击',
    description: '永久提升全武器基础暴击率',
  },
  haste: {
    id: 'haste',
    name: '瞬步充能',
    icon: '⚡',
    maxLevel: 6,
    baseCost: 25,
    costStep: 20,
    perLevelValue: 0.04,
    unitLabel: '%冷却缩减',
    description: '永久缩短所有英雄专属主动技冷却时间',
  },
};

export const TALENT_LIST: TalentDef[] = [
  TALENTS.vitality,
  TALENTS.might,
  TALENTS.agility,
  TALENTS.fortune,
  TALENTS.focus,
  TALENTS.haste,
];

export type TalentLevels = Partial<Record<TalentId, number>>;

export function getTalentUpgradeCost(id: TalentId, currentLevel: number): number {
  const def = TALENTS[id];
  return def.baseCost + currentLevel * def.costStep;
}

export function formatTalentBonus(def: TalentDef, level: number): string {
  if (def.unitLabel.startsWith('%')) {
    return `+${Math.round(def.perLevelValue * level * 100)}${def.unitLabel}`;
  }
  return `+${def.perLevelValue * level} ${def.unitLabel}`;
}

/**
 * 计算单局获得的星尘数量（即便前期战败也有保底正反馈）
 */
export function calculateRunStardust(kills: number, waveReached: number, cleared: boolean): number {
  const base = 8;
  const waveBonus = Math.max(1, waveReached) * 6;
  const killBonus = Math.floor(Math.max(0, kills) * 0.45);
  const clearBonus = cleared ? 40 : 0;
  return base + waveBonus + killBonus + clearBonus;
}

// ===== 每日悬赏任务 =====

export type DailyQuestMetric = 'kills' | 'best_combo' | 'best_wave' | 'runs_played';

export interface DailyQuestDef {
  id: string;
  title: string;
  metric: DailyQuestMetric;
  target: number;
  rewardStardust: number;
}

const DAILY_QUEST_POOL: DailyQuestDef[] = [
  { id: 'dq_kills_40', title: '今日累计击败 40 只妖灵', metric: 'kills', target: 40, rewardStardust: 45 },
  { id: 'dq_kills_85', title: '今日累计击败 85 只妖灵', metric: 'kills', target: 85, rewardStardust: 75 },
  { id: 'dq_combo_15', title: '单局达成 15 连击', metric: 'best_combo', target: 15, rewardStardust: 50 },
  { id: 'dq_combo_30', title: '单局达成 30 连击', metric: 'best_combo', target: 30, rewardStardust: 70 },
  { id: 'dq_wave_3', title: '单局突围抵达第 3 波', metric: 'best_wave', target: 3, rewardStardust: 55 },
  { id: 'dq_runs_2', title: '今日完成 2 场突围对局', metric: 'runs_played', target: 2, rewardStardust: 50 },
];

export function getTodayDateKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** 根据日期确定性地挑选 3 个不同指标的每日悬赏 */
export function getDailyQuestsForDate(dateKey: string): DailyQuestDef[] {
  let hash = 0;
  for (let i = 0; i < dateKey.length; i++) {
    hash = (hash * 31 + dateKey.charCodeAt(i)) >>> 0;
  }
  const killQ = hash % 2 === 0 ? DAILY_QUEST_POOL[0] : DAILY_QUEST_POOL[1];
  const comboQ = ((hash >> 1) % 2 === 0) ? DAILY_QUEST_POOL[2] : DAILY_QUEST_POOL[3];
  const waveOrRunQ = ((hash >> 2) % 2 === 0) ? DAILY_QUEST_POOL[4] : DAILY_QUEST_POOL[5];
  return [killQ, comboQ, waveOrRunQ];
}
