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

/** 计算单次退回 1 级星魂天赋可全额返还的星尘（严格等于升至该级时的精确消耗） */
export function getTalentRefundValue(id: TalentId, currentLevel: number): number {
  const def = TALENTS[id];
  const clamped = Math.max(0, Math.min(def.maxLevel, Math.floor(currentLevel)));
  if (clamped <= 0) return 0;
  return getTalentUpgradeCost(id, clamped - 1);
}

/** 计算单项星魂天赋从 0 级升至当前等级累计投入的精确星尘总额 */
export function getTalentTotalSpent(id: TalentId, currentLevel: number): number {
  const def = TALENTS[id];
  const clamped = Math.max(0, Math.min(def.maxLevel, Math.floor(currentLevel)));
  let total = 0;
  for (let lv = 0; lv < clamped; lv++) {
    total += getTalentUpgradeCost(id, lv);
  }
  return total;
}

/** 计算当前天赋树全部 6 项累计投入的总星尘（用于 100% 免费无损全洗预览与结算） */
export function getAllTalentsTotalSpent(levels: TalentLevels): number {
  let total = 0;
  for (const def of TALENT_LIST) {
    total += getTalentTotalSpent(def.id, levels[def.id] ?? 0);
  }
  return total;
}

/** 汇总当前天赋树已点总等级与满级总上限 */
export function getAllTalentsLevelSummary(levels: TalentLevels): { investedLevels: number; maxLevels: number } {
  let investedLevels = 0;
  let maxLevels = 0;
  for (const def of TALENT_LIST) {
    maxLevels += def.maxLevel;
    investedLevels += Math.max(0, Math.min(def.maxLevel, Math.floor(levels[def.id] ?? 0)));
  }
  return { investedLevels, maxLevels };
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

// ===== V1.51 每日循环签到（7 日一轮不断签清零 · 每日支持看 1 次激励视频双倍领取/当日补领） =====

export interface DailyCheckInRewardDef {
  day: number;
  label: string;
  baseStardust: number;
  highlight?: boolean;
  tag?: string;
}

export const DAILY_CHECKIN_REWARDS: DailyCheckInRewardDef[] = [
  { day: 1, label: '第 1 天', baseStardust: 120, tag: '启程礼' },
  { day: 2, label: '第 2 天', baseStardust: 160 },
  { day: 3, label: '第 3 天', baseStardust: 220, tag: '小高潮' },
  { day: 4, label: '第 4 天', baseStardust: 200 },
  { day: 5, label: '第 5 天', baseStardust: 260 },
  { day: 6, label: '第 6 天', baseStardust: 300 },
  { day: 7, label: '第 7 天', baseStardust: 600, highlight: true, tag: '周大奖' },
];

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

// ===== 永久成就里程碑（V1.33「108 项星穹功勋」六大分类 × 五阶品级 × 链式折叠 × 神秘隐藏 × 8 阶段位称号） =====

export type MilestoneCategory = 'heroes' | 'arsenal' | 'combat' | 'challenge' | 'builds' | 'endless';
export type MilestoneTier = 'bronze' | 'silver' | 'gold' | 'legend' | 'mythic';

export const MILESTONE_CATEGORY_ORDER: MilestoneCategory[] = [
  'heroes',
  'arsenal',
  'combat',
  'challenge',
  'builds',
  'endless',
];

export const MILESTONE_CATEGORY_META: Record<MilestoneCategory, { label: string; shortLabel: string; icon: string }> = {
  heroes: { label: '英雄制霸', shortLabel: '英雄', icon: '🎭' },
  arsenal: { label: '军械专精', shortLabel: '军械', icon: '🗡️' },
  combat: { label: '征战破敌', shortLabel: '破敌', icon: '⚔️' },
  challenge: { label: '技巧攻坚', shortLabel: '攻坚', icon: '👑' },
  builds: { label: '流派奇技', shortLabel: '流派', icon: '🧪' },
  endless: { label: '无尽收藏', shortLabel: '无尽', icon: '∞' },
};

export const MILESTONE_TIER_META: Record<MilestoneTier, { label: string; color: string; points: number }> = {
  bronze: { label: '青铜', color: '#f59e0b', points: 10 },
  silver: { label: '白银', color: '#94a3b8', points: 20 },
  gold: { label: '黄金', color: '#fde047', points: 35 },
  legend: { label: '传说', color: '#c084fc', points: 60 },
  mythic: { label: '神话', color: '#fb7185', points: 100 },
};

export interface AchievementRankDef {
  rank: number;
  titleId: string;
  titleName: string;
  minPoints: number;
  color: string;
  bg: string;
  icon: string;
}

export const ACHIEVEMENT_RANKS: AchievementRankDef[] = [
  { rank: 1, titleId: 'title_rookie', titleName: '星穹见习生', minPoints: 0, color: '#94a3b8', bg: 'rgba(148,163,184,0.16)', icon: '✦' },
  { rank: 2, titleId: 'title_hunter', titleName: '霓虹猎手', minPoints: 150, color: '#34d399', bg: 'rgba(52,211,153,0.16)', icon: '◈' },
  { rank: 3, titleId: 'title_ranger', titleName: '刃影游侠', minPoints: 400, color: '#38bdf8', bg: 'rgba(56,189,248,0.16)', icon: '❖' },
  { rank: 4, titleId: 'title_warden', titleName: '破界统领', minPoints: 750, color: '#a78bfa', bg: 'rgba(167,139,250,0.18)', icon: '✧' },
  { rank: 5, titleId: 'title_master', titleName: '星域宗师', minPoints: 1200, color: '#fbbf24', bg: 'rgba(251,191,36,0.18)', icon: '★' },
  { rank: 6, titleId: 'title_slayer', titleName: '虚空弑神者', minPoints: 1800, color: '#fb7185', bg: 'rgba(251,113,133,0.18)', icon: '⚔' },
  { rank: 7, titleId: 'title_sovereign', titleName: '深渊主宰', minPoints: 2550, color: '#e879f9', bg: 'rgba(232,121,249,0.2)', icon: '♛' },
  { rank: 8, titleId: 'title_emperor', titleName: '百八星皇', minPoints: 3300, color: '#fde047', bg: 'linear-gradient(135deg,rgba(245,158,11,0.34),rgba(236,72,153,0.28))', icon: '👑' },
];

export function resolveAchievementRank(points: number): {
  current: AchievementRankDef;
  next: AchievementRankDef | null;
  unlockedTitles: AchievementRankDef[];
} {
  let current = ACHIEVEMENT_RANKS[0];
  for (const r of ACHIEVEMENT_RANKS) {
    if (points >= r.minPoints) current = r;
  }
  const idx = ACHIEVEMENT_RANKS.findIndex((r) => r.rank === current.rank);
  const next = idx >= 0 && idx + 1 < ACHIEVEMENT_RANKS.length ? ACHIEVEMENT_RANKS[idx + 1] : null;
  const unlockedTitles = ACHIEVEMENT_RANKS.filter((r) => points >= r.minPoints);
  return { current, next, unlockedTitles };
}

export type MilestoneMetric =
  | 'total_kills'
  | 'total_elites_killed'
  | 'total_bosses_killed'
  | 'best_combo_ever'
  | 'clear_bamboo'
  | 'clear_shrine'
  | 'clear_void'
  | 'total_clears'
  | 'no_revive_bamboo_clear'
  | 'no_revive_high_clear'
  | 'no_revive_void_clear'
  | 'hero_clear_main'
  | 'hero_clear_void'
  | 'hero_endless_wave'
  | 'all_heroes_clear_main'
  | 'all_heroes_clear_void'
  | 'weapon_heirloom_id'
  | 'synergy_six_tag'
  | 'achieved_six_synergy'
  | 'achieved_six_t4'
  | 'only_melee_clear'
  | 'only_ranged_clear'
  | 'six_same_weapon_clear'
  | 'best_single_weapon_dmg'
  | 'boss_nodmg_kind'
  | 'speed_main_boss'
  | 'speed_endless_boss'
  | 'low_hp_clutch'
  | 'best_resonance_plasma'
  | 'best_resonance_shatter'
  | 'best_resonance_lock'
  | 'achieved_all_three_resonances'
  | 'achieved_max_armor_75'
  | 'achieved_crit_overflow_120'
  | 'achieved_high_speed_480'
  | 'achieved_high_hp_1000'
  | 'achieved_max_dodge_60'
  | 'best_run_gold_earned'
  | 'secret_three_pacts_boss'
  | 'secret_no_starcore_50'
  | 'secret_zero_reroll_clear'
  | 'secret_all_five_relics'
  | 'best_run_ult_casts'
  | 'secret_pylon_breaker'
  | 'endless_wave'
  | 'best_overclock_ever'
  | 'codex_weapons'
  | 'codex_enemies'
  | 'codex_blessings'
  | 'unlocked_heroes'
  | 'unlocked_skins'
  | 'heirloom_weapons'
  | 'maxed_talents';

export interface MilestoneDef {
  id: string;
  category: MilestoneCategory;
  tier: MilestoneTier;
  title: string;
  desc: string;
  metric: MilestoneMetric;
  /** 可选参数（如 heroId / weaponId / synergyTag / bossKind） */
  param?: string;
  target: number;
  rewardStardust: number;
  /** 链式成就组 ID（同一链默认折叠展示当前激活阶，并附带阶段点阵） */
  chainId?: string;
  chainStep?: number;
  chainTotal?: number;
  /** 是否为神秘隐藏功勋（未达成前隐藏真实描述，展示模糊线索） */
  secret?: boolean;
  secretHint?: string;
}

const HERO_MASTERY_SPECS: Array<{ id: string; name: string; title1: string; title2: string; title3: string }> = [
  { id: 'star_cat', name: '星刃猫侠', title1: '星刃初成', title2: '星刃斩虚空', title3: '星刃破深渊' },
  { id: 'flame_fox', name: '赤焰狐忍', title1: '绯焰启程', title2: '炎狐焚虚空', title3: '烈焰铸深渊' },
  { id: 'mecha_cat', name: '雷霆机甲猫', title1: '雷霆出击', title2: '机甲镇虚空', title3: '雷穹御深渊' },
  { id: 'frost_blade', name: '霜月剑猫', title1: '霜华初绽', title2: '寒月断虚空', title3: '极寒封深渊' },
  { id: 'cyber_rabbit', name: '星穹双枪兔', title1: '双枪突袭', title2: '疾弹穿虚空', title3: '星穹啸深渊' },
  { id: 'shadow_king', name: '影皇灵猫', title1: '影界降临', title2: '影皇御虚空', title3: '暗域凌深渊' },
];

const HERO_MILESTONES: MilestoneDef[] = HERO_MASTERY_SPECS.flatMap((h) => [
  {
    id: `ms_hero_${h.id}_clear`,
    category: 'heroes',
    tier: 'bronze',
    title: h.title1,
    desc: `使用「${h.name}」通关任意主线章节`,
    metric: 'hero_clear_main',
    param: h.id,
    target: 1,
    rewardStardust: 75,
    chainId: `chain_hero_${h.id}`,
    chainStep: 1,
    chainTotal: 3,
  },
  {
    id: `ms_hero_${h.id}_void`,
    category: 'heroes',
    tier: 'gold',
    title: h.title2,
    desc: `使用「${h.name}」通关第 3 章「赛博虚空」`,
    metric: 'hero_clear_void',
    param: h.id,
    target: 1,
    rewardStardust: 220,
    chainId: `chain_hero_${h.id}`,
    chainStep: 2,
    chainTotal: 3,
  },
  {
    id: `ms_hero_${h.id}_endless30`,
    category: 'heroes',
    tier: 'legend',
    title: h.title3,
    desc: `使用「${h.name}」在无尽突围抵达第 30 层`,
    metric: 'hero_endless_wave',
    param: h.id,
    target: 30,
    rewardStardust: 380,
    chainId: `chain_hero_${h.id}`,
    chainStep: 3,
    chainTotal: 3,
  },
]);

const WEAPON_HEIRLOOM_SPECS: Array<{ id: string; name: string; title: string }> = [
  { id: 'katana', name: '星钢太刀', title: '太刀宗师' },
  { id: 'crossbow', name: '青光灵弩', title: '灵弩神射' },
  { id: 'dagger', name: '影刃匕首', title: '影匕刺客' },
  { id: 'wand', name: '紫晶法杖', title: '紫晶秘导' },
  { id: 'arc_coil', name: '磁暴电弧圈', title: '磁暴主宰' },
  { id: 'shotgun', name: '烈焰散射铳', title: '炎铳破阵' },
  { id: 'scythe', name: '绯月镰刀', title: '绯月收割' },
  { id: 'smg', name: '赛博微冲', title: '霓虹弹幕' },
  { id: 'thunder_lance', name: '雷霆长枪', title: '雷枪贯虹' },
  { id: 'laser_prism', name: '聚能激光柱', title: '天基聚光' },
  { id: 'grenade', name: '雷鸣手雷', title: '爆破奇才' },
  { id: 'frost_shuriken', name: '冰晶飞刃', title: '冰轮旋舞' },
];

const WEAPON_HEIRLOOM_MILESTONES: MilestoneDef[] = WEAPON_HEIRLOOM_SPECS.map((w) => ({
  id: `ms_heirloom_w_${w.id}`,
  category: 'arsenal',
  tier: 'gold',
  title: w.title,
  desc: `将「${w.name}」熟练度强化至 Lv.5 传家宝`,
  metric: 'weapon_heirloom_id',
  param: w.id,
  target: 5,
  rewardStardust: 180,
}));

const SYNERGY_SIX_SPECS: Array<{ tag: string; name: string; title: string }> = [
  { tag: 'blade', name: '剑刃', title: '六剑归宗' },
  { tag: 'gun', name: '枪械', title: '六枪齐鸣' },
  { tag: 'thunder', name: '雷霆', title: '六雷天罚' },
  { tag: 'arcane', name: '灵能', title: '六灵奥义' },
  { tag: 'swift', name: '迅捷', title: '六影疾风' },
];

const SYNERGY_SIX_MILESTONES: MilestoneDef[] = SYNERGY_SIX_SPECS.map((s) => ({
  id: `ms_syn6_${s.tag}`,
  category: 'arsenal',
  tier: 'gold',
  title: s.title,
  desc: `单局激活 6 级「${s.name}」武器羁绊`,
  metric: 'synergy_six_tag',
  param: s.tag,
  target: 1,
  rewardStardust: 200,
}));

export const MILESTONES: MilestoneDef[] = [
  // ---- 1. 🎭 英雄制霸（18 项：6 英雄 × 3 阶链） ----
  ...HERO_MILESTONES,

  // ---- 2. 🗡️ 军械专精（24 项：12 武器传家宝 + 5 满级羁绊 + 7 构筑挑战） ----
  ...WEAPON_HEIRLOOM_MILESTONES,
  ...SYNERGY_SIX_MILESTONES,
  { id: 'ms_six_synergy', category: 'arsenal', tier: 'silver', title: '极致羁绊', desc: '单局结算时激活任意 6 级武器羁绊', metric: 'achieved_six_synergy', target: 1, rewardStardust: 160 },
  { id: 'ms_six_t4', category: 'arsenal', tier: 'legend', title: '六神兵主', desc: '单局结算时同时装备 6 把神阶 T4 武器', metric: 'achieved_six_t4', target: 1, rewardStardust: 420 },
  { id: 'ms_only_melee_clear', category: 'arsenal', tier: 'gold', title: '纯粹剑豪', desc: '仅装备近战武器通关任意主线章节', metric: 'only_melee_clear', target: 1, rewardStardust: 230 },
  { id: 'ms_only_ranged_clear', category: 'arsenal', tier: 'gold', title: '火力覆盖', desc: '仅装备远程武器通关任意主线章节', metric: 'only_ranged_clear', target: 1, rewardStardust: 230 },
  { id: 'ms_six_same_weapon', category: 'arsenal', tier: 'legend', title: '极客纯一流', desc: '同时装备 6 把相同武器通关主线或抵达无尽第 20 层', metric: 'six_same_weapon_clear', target: 1, rewardStardust: 400 },
  { id: 'ms_weapon_dmg_1m', category: 'arsenal', tier: 'gold', title: '百万兵锋', desc: '单局内任意单把武器累计输出突破 1,000,000', metric: 'best_single_weapon_dmg', target: 1_000_000, rewardStardust: 210, chainId: 'chain_weapon_dmg', chainStep: 1, chainTotal: 2 },
  { id: 'ms_weapon_dmg_20m', category: 'arsenal', tier: 'mythic', title: '千万弑神刃', desc: '单局内任意单把武器累计输出突破 20,000,000', metric: 'best_single_weapon_dmg', target: 20_000_000, rewardStardust: 580, chainId: 'chain_weapon_dmg', chainStep: 2, chainTotal: 2 },

  // ---- 3. ⚔️ 征战杀敌（14 项：4 条核心战绩链） ----
  { id: 'ms_kills_300', category: 'combat', tier: 'bronze', title: '初露锋芒', desc: '累计击败 300 只妖灵', metric: 'total_kills', target: 300, rewardStardust: 70, chainId: 'chain_kills', chainStep: 1, chainTotal: 6 },
  { id: 'ms_kills_1500', category: 'combat', tier: 'silver', title: '千妖斩', desc: '累计击败 1,500 只妖灵', metric: 'total_kills', target: 1500, rewardStardust: 140, chainId: 'chain_kills', chainStep: 2, chainTotal: 6 },
  { id: 'ms_kills_5000', category: 'combat', tier: 'gold', title: '万兽平定者', desc: '累计击败 5,000 只妖灵', metric: 'total_kills', target: 5000, rewardStardust: 260, chainId: 'chain_kills', chainStep: 3, chainTotal: 6 },
  { id: 'ms_kills_20000', category: 'combat', tier: 'legend', title: '万妖破灭', desc: '累计击败 20,000 只妖灵', metric: 'total_kills', target: 20000, rewardStardust: 420, chainId: 'chain_kills', chainStep: 4, chainTotal: 6 },
  { id: 'ms_kills_50000', category: 'combat', tier: 'legend', title: '妖潮收割者', desc: '累计击败 50,000 只妖灵', metric: 'total_kills', target: 50000, rewardStardust: 520, chainId: 'chain_kills', chainStep: 5, chainTotal: 6 },
  { id: 'ms_kills_120000', category: 'combat', tier: 'mythic', title: '星穹灭世录', desc: '累计击败 120,000 只妖灵', metric: 'total_kills', target: 120000, rewardStardust: 720, chainId: 'chain_kills', chainStep: 6, chainTotal: 6 },

  { id: 'ms_elites_25', category: 'combat', tier: 'bronze', title: '战将克星', desc: '累计击败 25 位精英战将', metric: 'total_elites_killed', target: 25, rewardStardust: 90, chainId: 'chain_elites', chainStep: 1, chainTotal: 2 },
  { id: 'ms_elites_150', category: 'combat', tier: 'gold', title: '百煞终结者', desc: '累计击败 150 位精英战将', metric: 'total_elites_killed', target: 150, rewardStardust: 260, chainId: 'chain_elites', chainStep: 2, chainTotal: 2 },

  { id: 'ms_bosses_5', category: 'combat', tier: 'bronze', title: '首领猎人', desc: '累计击败 5 位关底或无尽首领', metric: 'total_bosses_killed', target: 5, rewardStardust: 100, chainId: 'chain_bosses', chainStep: 1, chainTotal: 2 },
  { id: 'ms_bosses_40', category: 'combat', tier: 'gold', title: '弑神常客', desc: '累计击败 40 位关底或无尽首领', metric: 'total_bosses_killed', target: 40, rewardStardust: 320, chainId: 'chain_bosses', chainStep: 2, chainTotal: 2 },

  { id: 'ms_combo_100', category: 'combat', tier: 'silver', title: '连斩风暴', desc: '单局最高连击数达到 100', metric: 'best_combo_ever', target: 100, rewardStardust: 140, chainId: 'chain_combo', chainStep: 1, chainTotal: 4 },
  { id: 'ms_combo_250', category: 'combat', tier: 'gold', title: '无双剑圣', desc: '单局最高连击数达到 250', metric: 'best_combo_ever', target: 250, rewardStardust: 240, chainId: 'chain_combo', chainStep: 2, chainTotal: 4 },
  { id: 'ms_combo_500', category: 'combat', tier: 'legend', title: '千军破阵', desc: '单局最高连击数达到 500', metric: 'best_combo_ever', target: 500, rewardStardust: 400, chainId: 'chain_combo', chainStep: 3, chainTotal: 4 },
  { id: 'ms_combo_1000', category: 'combat', tier: 'mythic', title: '永动刃神', desc: '单局最高连击数达到 1,000', metric: 'best_combo_ever', target: 1000, rewardStardust: 680, chainId: 'chain_combo', chainStep: 4, chainTotal: 4 },

  // ---- 4. 👑 技巧攻坚（16 项：三章征服 + 零复活 + 无伤/速杀 Boss + 全英雄制霸） ----
  { id: 'ms_clear_bamboo', category: 'challenge', tier: 'bronze', title: '夜竹破局', desc: '通关第 1 章「夜竹幽林」', metric: 'clear_bamboo', target: 1, rewardStardust: 110, chainId: 'chain_chapters', chainStep: 1, chainTotal: 3 },
  { id: 'ms_clear_shrine', category: 'challenge', tier: 'silver', title: '神殿降魔', desc: '通关第 2 章「霓虹神殿」', metric: 'clear_shrine', target: 1, rewardStardust: 190, chainId: 'chain_chapters', chainStep: 2, chainTotal: 3 },
  { id: 'ms_clear_void', category: 'challenge', tier: 'gold', title: '虚空弑神', desc: '通关第 3 章「赛博虚空」', metric: 'clear_void', target: 1, rewardStardust: 320, chainId: 'chain_chapters', chainStep: 3, chainTotal: 3 },

  { id: 'ms_no_revive_bamboo', category: 'challenge', tier: 'silver', title: '一命闯竹林', desc: '不使用复活通关第 1 章「夜竹幽林」', metric: 'no_revive_bamboo_clear', target: 1, rewardStardust: 160, chainId: 'chain_no_revive', chainStep: 1, chainTotal: 3 },
  { id: 'ms_no_revive_high', category: 'challenge', tier: 'legend', title: '一命通神', desc: '不使用复活通关第 2 章或第 3 章', metric: 'no_revive_high_clear', target: 1, rewardStardust: 400, chainId: 'chain_no_revive', chainStep: 2, chainTotal: 3 },
  { id: 'ms_no_revive_void', category: 'challenge', tier: 'mythic', title: '虚空不朽身', desc: '不使用复活通关第 3 章「赛博虚空」', metric: 'no_revive_void_clear', target: 1, rewardStardust: 660, chainId: 'chain_no_revive', chainStep: 3, chainTotal: 3 },

  { id: 'ms_nodmg_samurai', category: 'challenge', tier: 'legend', title: '影刃无伤', desc: '单场战斗零扣血击败「竹林影武者」', metric: 'boss_nodmg_kind', param: 'boss_samurai', target: 1, rewardStardust: 380 },
  { id: 'ms_nodmg_fox', category: 'challenge', tier: 'legend', title: '红莲不染', desc: '单场战斗零扣血击败「九尾炎灵狐」', metric: 'boss_nodmg_kind', param: 'boss_fox', target: 1, rewardStardust: 440 },
  { id: 'ms_nodmg_catgod', category: 'challenge', tier: 'mythic', title: '弑神无瑕', desc: '单场战斗零扣血击败「零号机械猫神」', metric: 'boss_nodmg_kind', param: 'boss_catgod', target: 1, rewardStardust: 680 },

  { id: 'ms_speed_main_boss', category: 'challenge', tier: 'legend', title: '电光火石', desc: '在 25 秒内击败任意主线章节关底首领', metric: 'speed_main_boss', target: 1, rewardStardust: 400 },
  { id: 'ms_speed_endless_boss', category: 'challenge', tier: 'mythic', title: '瞬秒深渊', desc: '在 20 秒内击败无尽 30 层及以上首领', metric: 'speed_endless_boss', target: 1, rewardStardust: 620 },
  { id: 'ms_low_hp_clutch', category: 'challenge', tier: 'silver', title: '绝境求生', desc: '生命值低于 15% 时存活过波或击败首领', metric: 'low_hp_clutch', target: 1, rewardStardust: 160 },

  { id: 'ms_total_clears_5', category: 'challenge', tier: 'gold', title: '百战老兵', desc: '累计通关任意主线章节 5 次', metric: 'total_clears', target: 5, rewardStardust: 260, chainId: 'chain_clears', chainStep: 1, chainTotal: 2 },
  { id: 'ms_total_clears_20', category: 'challenge', tier: 'legend', title: '星穹常胜将', desc: '累计通关任意主线章节 20 次', metric: 'total_clears', target: 20, rewardStardust: 460, chainId: 'chain_clears', chainStep: 2, chainTotal: 2 },

  { id: 'ms_all_heroes_clear', category: 'challenge', tier: 'legend', title: '六侠齐鸣', desc: '全部 6 位英雄均至少通关 1 次主线章节', metric: 'all_heroes_clear_main', target: 6, rewardStardust: 500, chainId: 'chain_all_heroes_clear', chainStep: 1, chainTotal: 2 },
  { id: 'ms_all_heroes_void', category: 'challenge', tier: 'mythic', title: '虚空全制霸', desc: '全部 6 位英雄均通关第 3 章「赛博虚空」', metric: 'all_heroes_clear_void', target: 6, rewardStardust: 820, chainId: 'chain_all_heroes_clear', chainStep: 2, chainTotal: 2 },

  // ---- 5. 🧪 流派奇技（16 项：元素共鸣 + 极端面板 + 6 项神秘隐藏功勋） ----
  { id: 'ms_res_plasma_30', category: 'builds', tier: 'silver', title: '电浆爆裂手', desc: '单局触发 30 次「电浆爆」（火+雷）元素共鸣', metric: 'best_resonance_plasma', target: 30, rewardStardust: 150 },
  { id: 'ms_res_shatter_30', category: 'builds', tier: 'silver', title: '霜火淬裂师', desc: '单局触发 30 次「淬裂」（火+冰）元素共鸣', metric: 'best_resonance_shatter', target: 30, rewardStardust: 150 },
  { id: 'ms_res_lock_30', category: 'builds', tier: 'silver', title: '磁锁压制者', desc: '单局触发 30 次「磁锁」（冰+雷）元素共鸣', metric: 'best_resonance_lock', target: 30, rewardStardust: 150 },
  { id: 'ms_res_all_three', category: 'builds', tier: 'gold', title: '三系共鸣大师', desc: '单局同时触发电浆爆、淬裂、磁锁全部 3 种共鸣', metric: 'achieved_all_three_resonances', target: 1, rewardStardust: 240 },

  { id: 'ms_max_armor_75', category: 'builds', tier: 'gold', title: '铜墙铁壁', desc: '单局护甲达到 75% 满减伤上限（护甲 ≥ 54）', metric: 'achieved_max_armor_75', target: 1, rewardStardust: 240 },
  { id: 'ms_crit_overflow_120', category: 'builds', tier: 'gold', title: '暴击超频', desc: '单局暴击率突破 120% 并触发暴伤溢出转化', metric: 'achieved_crit_overflow_120', target: 1, rewardStardust: 240 },
  { id: 'ms_high_speed_480', category: 'builds', tier: 'silver', title: '风驰电掣', desc: '单局常态有效移速达到 480 以上', metric: 'achieved_high_speed_480', target: 1, rewardStardust: 160 },
  { id: 'ms_high_hp_1000', category: 'builds', tier: 'gold', title: '星海巨兽', desc: '单局最大生命上限突破 1,000', metric: 'achieved_high_hp_1000', target: 1, rewardStardust: 260 },
  { id: 'ms_max_dodge_60', category: 'builds', tier: 'silver', title: '幽影身法', desc: '单局闪避率叠满 60% 上限', metric: 'achieved_max_dodge_60', target: 1, rewardStardust: 160 },
  { id: 'ms_rich_run_2500', category: 'builds', tier: 'gold', title: '星穹首富', desc: '单局累计获得 2,500 枚军械库金币', metric: 'best_run_gold_earned', target: 2500, rewardStardust: 240 },

  // 6 项神秘隐藏功勋（未达成前隐藏真实条件，仅给趣味线索）
  {
    id: 'ms_secret_three_pacts',
    category: 'builds',
    tier: 'legend',
    title: '赌命狂徒',
    desc: '携带满 3 层「无尽狂契」击败任意无尽首领',
    metric: 'secret_three_pacts_boss',
    target: 1,
    rewardStardust: 480,
    secret: true,
    secretHint: '线索：在三倍契约的高压下，直面并击败深渊首领。',
  },
  {
    id: 'ms_secret_no_starcore_50',
    category: 'builds',
    tier: 'mythic',
    title: '纯粹兵魂',
    desc: '未携带「星核铸体」抵达无尽突围第 50 层',
    metric: 'secret_no_starcore_50',
    target: 1,
    rewardStardust: 680,
    secret: true,
    secretHint: '线索：拒绝星核铸体的诱惑，仅凭兵器与身法踏入深渊五十层。',
  },
  {
    id: 'ms_secret_zero_reroll',
    category: 'builds',
    tier: 'legend',
    title: '零刷宗师',
    desc: '全程 0 次刷新军械库通关任意主线章节',
    metric: 'secret_zero_reroll_clear',
    target: 1,
    rewardStardust: 380,
    secret: true,
    secretHint: '线索：接受命运发来的每一张货架，从不按下刷新键并凯旋。',
  },
  {
    id: 'ms_secret_all_five_relics',
    category: 'builds',
    tier: 'mythic',
    title: '圣遗物大满贯',
    desc: '单局无尽同时集齐全部 5 种无尽首领圣遗物',
    metric: 'secret_all_five_relics',
    target: 1,
    rewardStardust: 620,
    secret: true,
    secretHint: '线索：在一场漫长的深渊征途中，集齐全部五件传说圣遗物。',
  },
  {
    id: 'ms_secret_ult_25',
    category: 'builds',
    tier: 'silver',
    title: '奥义倾泻',
    desc: '单局释放英雄主动大招累计达到 25 次',
    metric: 'best_run_ult_casts',
    target: 25,
    rewardStardust: 160,
    secret: true,
    secretHint: '线索：把冷却压到极致，让招牌奥义在同一场战斗中频频绽放。',
  },
  {
    id: 'ms_secret_pylon_breaker',
    category: 'builds',
    tier: 'gold',
    title: '拆塔专家',
    desc: '单场「零号机械猫神」战斗中摧毁至少 4 座护盾塔并获胜',
    metric: 'secret_pylon_breaker',
    target: 1,
    rewardStardust: 260,
    secret: true,
    secretHint: '线索：面对零号神域的护盾晶塔，将它们反复粉碎直至神明陨落。',
  },

  // ---- 6. ∞ 无尽收藏（20 项：无尽百层阶梯 + 超限 + 图鉴/皮肤/传家宝/满天赋） ----
  { id: 'ms_endless_15', category: 'endless', tier: 'silver', title: '无尽先驱', desc: '无尽突围抵达第 15 层', metric: 'endless_wave', target: 15, rewardStardust: 180, chainId: 'chain_endless', chainStep: 1, chainTotal: 6 },
  { id: 'ms_endless_30', category: 'endless', tier: 'gold', title: '超限破壁', desc: '无尽突围抵达第 30 层', metric: 'endless_wave', target: 30, rewardStardust: 300, chainId: 'chain_endless', chainStep: 2, chainTotal: 6 },
  { id: 'ms_endless_50', category: 'endless', tier: 'legend', title: '深渊行者', desc: '无尽突围抵达第 50 层', metric: 'endless_wave', target: 50, rewardStardust: 460, chainId: 'chain_endless', chainStep: 3, chainTotal: 6 },
  { id: 'ms_endless_80', category: 'endless', tier: 'legend', title: '星穹主宰', desc: '无尽突围抵达第 80 层', metric: 'endless_wave', target: 80, rewardStardust: 560, chainId: 'chain_endless', chainStep: 4, chainTotal: 6 },
  { id: 'ms_endless_100', category: 'endless', tier: 'mythic', title: '百层破晓', desc: '无尽突围抵达第 100 层', metric: 'endless_wave', target: 100, rewardStardust: 780, chainId: 'chain_endless', chainStep: 5, chainTotal: 6 },
  { id: 'ms_endless_125', category: 'endless', tier: 'mythic', title: '深渊极境', desc: '无尽突围抵达第 125 层', metric: 'endless_wave', target: 125, rewardStardust: 900, chainId: 'chain_endless', chainStep: 6, chainTotal: 6 },

  { id: 'ms_overclock_5', category: 'endless', tier: 'gold', title: '核心超限', desc: '无尽模式将任意武器超限锻造至 +5', metric: 'best_overclock_ever', target: 5, rewardStardust: 240, chainId: 'chain_overclock', chainStep: 1, chainTotal: 3 },
  { id: 'ms_overclock_10', category: 'endless', tier: 'legend', title: '超维铸造', desc: '无尽模式将任意武器超限锻造至 +10', metric: 'best_overclock_ever', target: 10, rewardStardust: 440, chainId: 'chain_overclock', chainStep: 2, chainTotal: 3 },
  { id: 'ms_overclock_15', category: 'endless', tier: 'mythic', title: '神铸极限', desc: '无尽模式将任意武器超限锻造至 +15', metric: 'best_overclock_ever', target: 15, rewardStardust: 720, chainId: 'chain_overclock', chainStep: 3, chainTotal: 3 },

  { id: 'ms_codex_weapons', category: 'endless', tier: 'silver', title: '军械收藏家', desc: '武器图鉴收录全部 12 把武器', metric: 'codex_weapons', target: 12, rewardStardust: 160 },
  { id: 'ms_codex_enemies', category: 'endless', tier: 'gold', title: '万妖图录', desc: '妖灵图鉴收录 15 种妖灵与首领', metric: 'codex_enemies', target: 15, rewardStardust: 240 },
  { id: 'ms_codex_blessings', category: 'endless', tier: 'silver', title: '祝福大师', desc: '祝福图鉴收录全部 9 种常规祝福', metric: 'codex_blessings', target: 9, rewardStardust: 160 },
  { id: 'ms_all_heroes', category: 'endless', tier: 'gold', title: '猫侠集结', desc: '解锁全部 6 位出战英雄', metric: 'unlocked_heroes', target: 6, rewardStardust: 280 },

  { id: 'ms_heirloom_1', category: 'endless', tier: 'gold', title: '传家宝宗师', desc: '任意 1 把武器熟练度达到 Lv.5 传家宝', metric: 'heirloom_weapons', target: 1, rewardStardust: 220, chainId: 'chain_heirloom', chainStep: 1, chainTotal: 3 },
  { id: 'ms_heirloom_4', category: 'endless', tier: 'legend', title: '神兵殿堂', desc: '累计 4 把武器熟练度达到 Lv.5 传家宝', metric: 'heirloom_weapons', target: 4, rewardStardust: 460, chainId: 'chain_heirloom', chainStep: 2, chainTotal: 3 },
  { id: 'ms_heirloom_12', category: 'endless', tier: 'mythic', title: '十二神兵阁', desc: '全部 12 把武器熟练度均达到 Lv.5 传家宝', metric: 'heirloom_weapons', target: 12, rewardStardust: 880, chainId: 'chain_heirloom', chainStep: 3, chainTotal: 3 },

  { id: 'ms_skins_6', category: 'endless', tier: 'silver', title: '赛博衣橱', desc: '累计解锁 6 套英雄皮肤涂装', metric: 'unlocked_skins', target: 6, rewardStardust: 150, chainId: 'chain_skins', chainStep: 1, chainTotal: 3 },
  { id: 'ms_skins_12', category: 'endless', tier: 'gold', title: '霓虹典藏', desc: '累计解锁 12 套英雄皮肤涂装', metric: 'unlocked_skins', target: 12, rewardStardust: 300, chainId: 'chain_skins', chainStep: 2, chainTotal: 3 },
  { id: 'ms_skins_18', category: 'endless', tier: 'mythic', title: '全彩星衣', desc: '解锁全部 18 套英雄皮肤涂装', metric: 'unlocked_skins', target: 18, rewardStardust: 680, chainId: 'chain_skins', chainStep: 3, chainTotal: 3 },

  { id: 'ms_max_all_talents', category: 'endless', tier: 'mythic', title: '星魂大圆满', desc: '全部 6 项星魂天赋均强化至满级', metric: 'maxed_talents', target: 6, rewardStardust: 750 },
];
