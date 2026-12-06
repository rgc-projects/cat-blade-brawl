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
    maxLevel: 12,
    baseCost: 35,
    costStep: 18,
    perLevelValue: 8,
    unitLabel: '生命',
    description: '永久提升开局最大生命上限',
  },
  might: {
    id: 'might',
    name: '星钢锻造',
    icon: '⚔️',
    maxLevel: 12,
    baseCost: 40,
    costStep: 20,
    perLevelValue: 0.04,
    unitLabel: '%伤害',
    description: '永久提升全武器与主动技基础伤害',
  },
  agility: {
    id: 'agility',
    name: '灵猫疾步',
    icon: '💨',
    maxLevel: 10,
    baseCost: 35,
    costStep: 18,
    perLevelValue: 0.025,
    unitLabel: '%移速',
    description: '永久提升悬浮移动速度与走位手感',
  },
  fortune: {
    id: 'fortune',
    name: '招财嗅觉',
    icon: '🪙',
    maxLevel: 10,
    baseCost: 32,
    costStep: 16,
    perLevelValue: 3,
    unitLabel: '初始金币',
    description: '永久提升开局军械库启动金币（每级 +3 金）',
  },
  focus: {
    id: 'focus',
    name: '暴击直觉',
    icon: '🎯',
    maxLevel: 10,
    baseCost: 42,
    costStep: 22,
    perLevelValue: 0.02,
    unitLabel: '%暴击',
    description: '永久提升全武器基础暴击率',
  },
  haste: {
    id: 'haste',
    name: '瞬步充能',
    icon: '⚡',
    maxLevel: 10,
    baseCost: 45,
    costStep: 24,
    perLevelValue: 0.03,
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

/**
 * 借鉴《弹壳特攻队 / 吸血鬼幸存者》指数递进天赋消耗曲线：
 * 前 1~3 级亲民给正反馈，中后期逐级拉升（满级需数十局长期养成，杜绝几局满级）
 */
export function getTalentUpgradeCost(id: TalentId, currentLevel: number): number {
  const def = TALENTS[id];
  const raw = def.baseCost * Math.pow(1.42, currentLevel) + currentLevel * def.costStep;
  return Math.round(raw / 5) * 5;
}

export function formatTalentBonus(def: TalentDef, level: number): string {
  if (def.unitLabel.startsWith('%')) {
    return `+${Math.round(def.perLevelValue * level * 100)}${def.unitLabel}`;
  }
  return `+${def.perLevelValue * level} ${def.unitLabel}`;
}

/**
 * 计算单局获得的星尘数量（适配高怪密度，软上限防星尘通胀，战败也有保底正反馈）
 */
export function calculateRunStardust(kills: number, waveReached: number, cleared: boolean): number {
  const base = 10;
  const waveBonus = Math.max(1, waveReached) * 7;
  const clampedKills = Math.max(0, kills);
  const killBonus = Math.floor(Math.min(clampedKills, 240) * 0.24 + Math.max(0, clampedKills - 240) * 0.08);
  const clearBonus = cleared ? 45 : 0;
  return base + waveBonus + killBonus + clearBonus;
}

// ===== 每日 5 项悬赏任务 + 每日全勤宝箱 =====

export type DailyQuestMetric = 'kills' | 'best_combo' | 'best_wave' | 'runs_played';

export interface DailyQuestDef {
  id: string;
  title: string;
  metric: DailyQuestMetric;
  target: number;
  rewardStardust: number;
}

export const DAILY_BONUS_CHEST_TARGET = 3;
export const DAILY_BONUS_CHEST_REWARD = 180;

const DAILY_QUEST_GROUPS: DailyQuestDef[][] = [
  [
    { id: 'dq_kills_120', title: '今日累计击败 120 只妖灵', metric: 'kills', target: 120, rewardStardust: 55 },
    { id: 'dq_kills_260', title: '今日累计击败 260 只妖灵', metric: 'kills', target: 260, rewardStardust: 90 },
  ],
  [
    { id: 'dq_combo_25', title: '单局达成 25 连击', metric: 'best_combo', target: 25, rewardStardust: 60 },
    { id: 'dq_combo_55', title: '单局达成 55 连击', metric: 'best_combo', target: 55, rewardStardust: 95 },
  ],
  [
    { id: 'dq_wave_4', title: '单局突围抵达第 4 波', metric: 'best_wave', target: 4, rewardStardust: 65 },
    { id: 'dq_wave_8', title: '单局突围抵达第 8 波', metric: 'best_wave', target: 8, rewardStardust: 110 },
  ],
  [
    { id: 'dq_runs_2', title: '今日完成 2 场突围对局', metric: 'runs_played', target: 2, rewardStardust: 60 },
    { id: 'dq_runs_3', title: '今日完成 3 场突围对局', metric: 'runs_played', target: 3, rewardStardust: 95 },
  ],
  [
    { id: 'dq_kills_450', title: '割草达人：今日累计击败 450 只妖灵', metric: 'kills', target: 450, rewardStardust: 130 },
    { id: 'dq_wave_10', title: '深入腹地：单局抵达第 10 波', metric: 'best_wave', target: 10, rewardStardust: 140 },
  ],
];

export function getTodayDateKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** 根据日期确定性地生成 5 项阶梯难度每日悬赏 */
export function getDailyQuestsForDate(dateKey: string): DailyQuestDef[] {
  let hash = 0;
  for (let i = 0; i < dateKey.length; i++) {
    hash = (hash * 31 + dateKey.charCodeAt(i)) >>> 0;
  }
  return DAILY_QUEST_GROUPS.map((group, idx) => group[(hash >> idx) % group.length]);
}

// ===== 永久成就里程碑（长线目标灯塔） =====

export type MilestoneMetric =
  | 'total_kills'
  | 'clear_bamboo'
  | 'clear_shrine'
  | 'clear_void'
  | 'endless_wave'
  | 'codex_weapons'
  | 'unlocked_heroes'
  | 'heirloom_weapons';

export interface MilestoneDef {
  id: string;
  title: string;
  desc: string;
  metric: MilestoneMetric;
  target: number;
  rewardStardust: number;
}

export const MILESTONES: MilestoneDef[] = [
  { id: 'ms_kills_300', title: '初露锋芒', desc: '累计击败 300 只妖灵', metric: 'total_kills', target: 300, rewardStardust: 110 },
  { id: 'ms_kills_1500', title: '千妖斩', desc: '累计击败 1,500 只妖灵', metric: 'total_kills', target: 1500, rewardStardust: 280 },
  { id: 'ms_kills_5000', title: '万兽屠戮者', desc: '累计击败 5,000 只妖灵', metric: 'total_kills', target: 5000, rewardStardust: 650 },
  { id: 'ms_clear_bamboo', title: '夜竹破局', desc: '通关第 1 章「夜竹幽林」', metric: 'clear_bamboo', target: 1, rewardStardust: 180 },
  { id: 'ms_clear_shrine', title: '神殿降魔', desc: '通关第 2 章「霓虹神殿」', metric: 'clear_shrine', target: 1, rewardStardust: 340 },
  { id: 'ms_clear_void', title: '虚空弑神', desc: '通关第 3 章「赛博虚空」', metric: 'clear_void', target: 1, rewardStardust: 580 },
  { id: 'ms_endless_15', title: '无尽先驱', desc: '无尽突围抵达第 15 波', metric: 'endless_wave', target: 15, rewardStardust: 420 },
  { id: 'ms_codex_weapons', title: '军械收藏家', desc: '武器图鉴收录全部 12 把武器', metric: 'codex_weapons', target: 12, rewardStardust: 300 },
  { id: 'ms_all_heroes', title: '猫侠集结', desc: '解锁全部 6 位出战英雄', metric: 'unlocked_heroes', target: 6, rewardStardust: 450 },
  { id: 'ms_heirloom_1', title: '传家宝宗师', desc: '任意武器熟练度达到 Lv.5 传家宝', metric: 'heirloom_weapons', target: 1, rewardStardust: 320 },
];
