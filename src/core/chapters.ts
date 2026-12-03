import { BlessingDef, ChapterId, EnemyKind } from './types';

export interface ChapterWaveSpec {
  wave: number;
  title: string;
  durationSec: number;
  spawnIntervalSec: number;
  maxAlive: number;
  pool: EnemyKind[];
  hasElite?: boolean;
  bossKind?: EnemyKind;
}

export interface ChapterDef {
  id: ChapterId;
  index: number;
  name: string;
  code: string;
  difficultyLabel: string;
  difficultyStars: string;
  subtitle: string;
  accentColor: string;
  unlockRequirement?: ChapterId;
  unlockLabel: string;
  hpMult: number;
  dmgMult: number;
  bossKind: EnemyKind;
  bossName: string;
  waves: ChapterWaveSpec[];
}

export const CHAPTERS: Record<ChapterId, ChapterDef> = {
  bamboo: {
    id: 'bamboo',
    index: 1,
    name: '夜竹幽林',
    code: 'CH.01',
    difficultyLabel: '普通',
    difficultyStars: '★',
    subtitle: '霓虹竹影 · 竹林鬼武者',
    accentColor: '#34d399',
    unlockLabel: '初始解锁',
    hpMult: 1.0,
    dmgMult: 1.15,
    bossKind: 'boss_samurai',
    bossName: '竹林鬼武者',
    waves: [
      { wave: 1, title: '夜竹初试', durationSec: 22, spawnIntervalSec: 0.6, maxAlive: 24, pool: ['slime', 'bat'] },
      { wave: 2, title: '骨兵巡林', durationSec: 25, spawnIntervalSec: 0.46, maxAlive: 34, pool: ['slime', 'bat', 'samurai'] },
      { wave: 3, title: '金冠先锋', durationSec: 30, spawnIntervalSec: 0.28, maxAlive: 58, pool: ['bat', 'samurai', 'wolf'], hasElite: true },
      { wave: 4, title: '啸月霜影', durationSec: 32, spawnIntervalSec: 0.26, maxAlive: 64, pool: ['slime', 'samurai', 'wolf', 'frost_archer'] },
      { wave: 5, title: '暗影突袭', durationSec: 34, spawnIntervalSec: 0.24, maxAlive: 68, pool: ['bat', 'samurai', 'wolf', 'mage', 'assassin'] },
      { wave: 6, title: '精英围猎', durationSec: 36, spawnIntervalSec: 0.23, maxAlive: 72, pool: ['samurai', 'wolf', 'frost_archer', 'golem'], hasElite: true },
      { wave: 7, title: '巨傀压境', durationSec: 36, spawnIntervalSec: 0.21, maxAlive: 76, pool: ['assassin', 'samurai', 'wolf', 'mage', 'golem'] },
      { wave: 8, title: '幽林绝杀', durationSec: 38, spawnIntervalSec: 0.2, maxAlive: 80, pool: ['frost_archer', 'assassin', 'wolf', 'mage', 'golem'], hasElite: true },
      { wave: 9, title: '百妖狂潮', durationSec: 40, spawnIntervalSec: 0.18, maxAlive: 86, pool: ['bat', 'assassin', 'frost_archer', 'wolf', 'mage', 'golem'] },
      { wave: 10, title: '竹林鬼武者', durationSec: 75, spawnIntervalSec: 0.28, maxAlive: 64, pool: ['samurai', 'assassin', 'frost_archer'], bossKind: 'boss_samurai' },
    ],
  },
  shrine: {
    id: 'shrine',
    index: 2,
    name: '霓虹神殿',
    code: 'CH.02',
    difficultyLabel: '困难',
    difficultyStars: '★★',
    subtitle: '绯红鸟居 · 九尾炎魔狐（推荐星魂强化）',
    accentColor: '#fb7185',
    unlockRequirement: 'bamboo',
    unlockLabel: '通关第 1 章解锁',
    hpMult: 1.65,
    dmgMult: 1.48,
    bossKind: 'boss_fox',
    bossName: '九尾炎魔狐',
    waves: [
      { wave: 1, title: '鸟居试炼', durationSec: 22, spawnIntervalSec: 0.56, maxAlive: 26, pool: ['bat', 'parasol'] },
      { wave: 2, title: '鬼火游灯', durationSec: 25, spawnIntervalSec: 0.44, maxAlive: 36, pool: ['parasol', 'lantern', 'samurai'] },
      { wave: 3, title: '神殿金冠', durationSec: 30, spawnIntervalSec: 0.27, maxAlive: 60, pool: ['parasol', 'lantern', 'wolf'], hasElite: true },
      { wave: 4, title: '绯伞霜阵', durationSec: 32, spawnIntervalSec: 0.25, maxAlive: 66, pool: ['parasol', 'samurai', 'frost_archer'] },
      { wave: 5, title: '爆燃暗影', durationSec: 34, spawnIntervalSec: 0.23, maxAlive: 70, pool: ['lantern', 'assassin', 'mage'] },
      { wave: 6, title: '炎妖精英', durationSec: 36, spawnIntervalSec: 0.22, maxAlive: 74, pool: ['parasol', 'lantern', 'frost_archer', 'golem'], hasElite: true },
      { wave: 7, title: '妖狐仪仗', durationSec: 36, spawnIntervalSec: 0.2, maxAlive: 78, pool: ['parasol', 'lantern', 'assassin', 'mage'] },
      { wave: 8, title: '业火围城', durationSec: 38, spawnIntervalSec: 0.19, maxAlive: 82, pool: ['parasol', 'lantern', 'assassin', 'frost_archer', 'golem'], hasElite: true },
      { wave: 9, title: '神殿狂澜', durationSec: 40, spawnIntervalSec: 0.17, maxAlive: 88, pool: ['parasol', 'lantern', 'assassin', 'mage', 'golem'] },
      { wave: 10, title: '九尾炎魔狐', durationSec: 80, spawnIntervalSec: 0.28, maxAlive: 66, pool: ['parasol', 'lantern', 'assassin'], bossKind: 'boss_fox' },
    ],
  },
  void: {
    id: 'void',
    index: 3,
    name: '赛博虚空',
    code: 'CH.03',
    difficultyLabel: '噩梦',
    difficultyStars: '★★★',
    subtitle: '深空矩阵 · 零号机械猫神（终极试炼）',
    accentColor: '#c084fc',
    unlockRequirement: 'shrine',
    unlockLabel: '通关第 2 章解锁',
    hpMult: 2.35,
    dmgMult: 1.85,
    bossKind: 'boss_catgod',
    bossName: '零号机械猫神',
    waves: [
      { wave: 1, title: '数据侵入', durationSec: 22, spawnIntervalSec: 0.52, maxAlive: 28, pool: ['splitter', 'bat'] },
      { wave: 2, title: '脉冲阵列', durationSec: 25, spawnIntervalSec: 0.42, maxAlive: 38, pool: ['splitter', 'turret', 'wolf'] },
      { wave: 3, title: '矩阵精英', durationSec: 30, spawnIntervalSec: 0.26, maxAlive: 62, pool: ['splitter', 'turret', 'parasol'], hasElite: true },
      { wave: 4, title: '激光霜封', durationSec: 32, spawnIntervalSec: 0.24, maxAlive: 68, pool: ['turret', 'frost_archer', 'lantern'] },
      { wave: 5, title: '分裂暗影', durationSec: 34, spawnIntervalSec: 0.22, maxAlive: 72, pool: ['splitter', 'assassin', 'turret'] },
      { wave: 6, title: '虚空金冠', durationSec: 36, spawnIntervalSec: 0.21, maxAlive: 76, pool: ['splitter', 'turret', 'golem', 'lantern'], hasElite: true },
      { wave: 7, title: '全息重压', durationSec: 36, spawnIntervalSec: 0.19, maxAlive: 80, pool: ['splitter', 'turret', 'assassin', 'frost_archer'] },
      { wave: 8, title: '奇点失控', durationSec: 38, spawnIntervalSec: 0.18, maxAlive: 84, pool: ['splitter', 'turret', 'assassin', 'golem'], hasElite: true },
      { wave: 9, title: '终极防火墙', durationSec: 40, spawnIntervalSec: 0.16, maxAlive: 90, pool: ['splitter', 'turret', 'assassin', 'frost_archer', 'golem'] },
      { wave: 10, title: '零号机械猫神', durationSec: 85, spawnIntervalSec: 0.26, maxAlive: 68, pool: ['splitter', 'turret', 'assassin'], bossKind: 'boss_catgod' },
    ],
  },
};

export const CHAPTER_LIST: ChapterDef[] = [CHAPTERS.bamboo, CHAPTERS.shrine, CHAPTERS.void];

const ENDLESS_BOSSES: EnemyKind[] = ['boss_samurai', 'boss_fox', 'boss_catgod'];
const ENDLESS_POOL: EnemyKind[] = [
  'slime',
  'bat',
  'samurai',
  'wolf',
  'mage',
  'golem',
  'parasol',
  'lantern',
  'turret',
  'splitter',
  'assassin',
  'frost_archer',
];

/**
 * 动态生成无尽模式第 N 层（全程无尽无缝循环：每 5 层轮换降临多阶段强力 Boss，第 3 层起高频刷出多词缀精英）
 */
export function getWaveSpecForRun(
  chapterId: ChapterId,
  waveIndex: number,
  endless: boolean,
): ChapterWaveSpec {
  const ch = CHAPTERS[chapterId];
  if (!endless) {
    return ch.waves[Math.min(waveIndex, ch.waves.length - 1)];
  }
  const waveNum = waveIndex + 1;
  const isBossWave = waveNum % 5 === 0;
  const earlyPool: EnemyKind[] =
    waveNum === 1
      ? ['slime', 'bat', 'samurai']
      : waveNum === 2
        ? ['slime', 'bat', 'samurai', 'wolf', 'frost_archer']
        : waveNum <= 4
          ? ['samurai', 'wolf', 'mage', 'parasol', 'assassin', 'frost_archer']
          : ENDLESS_POOL;
  return {
    wave: waveNum,
    title: isBossWave ? `无尽首领 · 第 ${waveNum} 层` : `无尽狂潮 · 第 ${waveNum} 层`,
    durationSec: isBossWave ? 80 : Math.min(44, 26 + Math.floor(waveNum * 0.9)),
    spawnIntervalSec: Math.max(0.13, 0.44 - waveIndex * 0.018),
    maxAlive: Math.min(98, 30 + waveIndex * 4),
    pool: earlyPool,
    hasElite: !isBossWave && waveNum >= 3 && waveNum % 2 === 1,
    bossKind: isBossWave ? ENDLESS_BOSSES[(Math.floor(waveNum / 5) - 1) % ENDLESS_BOSSES.length] : undefined,
  };
}

/**
 * 9 种精英宝箱「金色祝福」（三选一高爽感构筑节点，支持看广告多选 1 张）
 */
export const BLESSINGS: BlessingDef[] = [
  {
    id: 'blessing_burn',
    name: '烈焰爆裂',
    tag: '暴击质变',
    color: '#fb923c',
    description: '暴击命中引爆 76px 范围炎爆，额外造成 45% 火焰溅射伤害',
    effects: { burnOnCrit: true, critPct: 0.06 },
  },
  {
    id: 'blessing_echo',
    name: '星刃回响',
    tag: '技能循环',
    color: '#38bdf8',
    description: '每次释放主动技回复 12 生命，且主动技冷却 -18%',
    effects: { healOnSkill: 12, skillCdPct: 0.18 },
  },
  {
    id: 'blessing_greed',
    name: '黄金律动',
    tag: '续航经济',
    color: '#fbbf24',
    description: '拾取金币回复 1 点生命，击败金币收益 +25%',
    effects: { healOnGold: true, goldBonusPct: 0.25 },
  },
  {
    id: 'blessing_overdrive',
    name: '极限超频',
    tag: '攻速暴击',
    color: '#34d399',
    description: '全武器攻速 +24%，暴击率 +10%',
    effects: { attackSpeedPct: 0.24, critPct: 0.1 },
  },
  {
    id: 'blessing_aegis',
    name: '量子圣盾',
    tag: '重装防御',
    color: '#67e8f9',
    description: '生命上限 +40 并立即回复，护甲 +3，闪避 +8%',
    effects: { maxHp: 40, armor: 3, dodgePct: 0.08 },
  },
  {
    id: 'blessing_titan',
    name: '泰坦破军',
    tag: '暴力增伤',
    color: '#f43f5e',
    description: '全武器与技能伤害 +30%',
    effects: { damagePct: 0.3 },
  },
  {
    id: 'blessing_magnet',
    name: '星海虹吸',
    tag: '机动拾取',
    color: '#a78bfa',
    description: '拾取吸附范围 +80%，移动速度 +15%',
    effects: { pickupRangePct: 0.8, moveSpeedPct: 0.15 },
  },
  {
    id: 'blessing_vamp',
    name: '绯红契约',
    tag: '续航站场',
    color: '#fb7185',
    description: '暴击回血 +3（暴击命中回复 3 点生命），生命上限 +25',
    effects: { lifesteal: 3, maxHp: 25 },
  },
  {
    id: 'blessing_pierce',
    name: '破甲穿云',
    tag: '弹幕清屏',
    color: '#c084fc',
    description: '全远程穿透 +2，全武器伤害 +18%',
    effects: { bonusPierce: 2, damagePct: 0.18 },
  },
];

/**
 * V1.22 无尽模式「无尽因子」三段式曲线（对标《土豆兄弟》先线性爬坡、中后期加速、深渊自然终结）
 * - Phase 1（1~15 层 · 构筑检验期）：纯线性无尽因子，第 15 层猫神 ~18 万血，六神装爽快决战
 * - Phase 2（16~30 层 · 超限突破期）：温和中速加速，考验武器超限与「经济→血量→伤害」循环及相位护盾
 * - Phase 3（31+ 层 · 深渊冲榜期）：开启二次指数加速，拉开排行榜差距
 */
export function getEndlessScaling(
  waveIndex: number,
  bossKills: number,
): { hpMult: number; dmgMult: number; phase: 1 | 2 | 3; phaseLabel: string } {
  const w = Math.max(0, waveIndex);
  const b = Math.max(0, bossKills);

  const linearHp = 1 + w * 0.08 + b * 0.18;
  const midAccel = w > 14 ? Math.pow(1.065, Math.min(w, 29) - 14) : 1;
  const abyssAccel = w > 29 ? Math.pow(1.13, w - 29) * Math.pow(1.16, Math.max(0, b - 5)) : 1;
  const hpMult = linearHp * midAccel * abyssAccel;

  const linearDmg = 1 + w * 0.045 + b * 0.1;
  const midDmgAccel = w > 14 ? Math.pow(1.04, Math.min(w, 29) - 14) : 1;
  const abyssDmgAccel = w > 29 ? Math.pow(1.07, w - 29) : 1;
  const dmgMult = linearDmg * midDmgAccel * abyssDmgAccel;

  const phase: 1 | 2 | 3 = w < 15 ? 1 : w < 30 ? 2 : 3;
  const phaseLabel = phase === 1 ? '构筑检验期' : phase === 2 ? '超限突破期' : '深渊冲榜期';
  return { hpMult, dmgMult, phase, phaseLabel };
}

/**
 * V1.23 无尽专属 5 大经典「首领圣遗物」（全部设硬堆叠上限，防无限叠加导致平方爆炸；主要经由无尽 Boss 掉落）
 */
export const ENDLESS_APEX_BLESSINGS: BlessingDef[] = [
  {
    id: 'endless_phase_shield',
    name: '相位护盾',
    tag: '无尽·免伤盾',
    color: '#38bdf8',
    maxStacks: 3,
    description: '每波开局获得 1 层相位护盾，完全抵挡 1 次受击伤害（每波自动充能，最多叠加 3 层）',
    effects: { phaseShieldStacks: 1 },
  },
  {
    id: 'endless_gold_bastion',
    name: '黄金壁垒',
    tag: '无尽·经济转血',
    color: '#fbbf24',
    maxStacks: 2,
    description: '生命上限 +12；每持有 40 枚未花费金币动态提供 +1 最大生命（单层上限 +60，最多叠加 2 层）',
    effects: { maxHp: 12, goldToHpRate: 1 },
  },
  {
    id: 'endless_blood_core',
    name: '血铸星核',
    tag: '无尽·生命转伤',
    color: '#fb7185',
    maxStacks: 2,
    description: '生命上限 +15；将自身最大生命的 3.5% 转化为全武器基础伤害（最多叠加 2 层，与黄金壁垒联动）',
    effects: { maxHp: 15, hpToDamageRatio: 0.035 },
  },
  {
    id: 'endless_armor_pierce',
    name: '穿甲重击',
    tag: '无尽·首领特攻',
    color: '#c084fc',
    maxStacks: 3,
    description: '对首领与精英造成伤害 +15%（基于自身面板），全武器暴击率 +5%（最多叠加 3 层）',
    effects: { bossDamagePct: 0.15, critPct: 0.05 },
  },
  {
    id: 'endless_blood_oath',
    name: '无尽狂契',
    tag: '无尽·高危爆发',
    color: '#f43f5e',
    maxStacks: 3,
    description: '全武器伤害 +20%，全武器攻速 +10%，但受到伤害 +15%（最多叠加 3 层）',
    effects: { damagePct: 0.2, attackSpeedPct: 0.1, damageTakenPct: 0.15 },
  },
];
