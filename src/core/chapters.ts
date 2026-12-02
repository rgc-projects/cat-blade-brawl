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
    subtitle: '霓虹竹影 · 竹林鬼武者',
    accentColor: '#34d399',
    unlockLabel: '初始解锁',
    hpMult: 1.05,
    dmgMult: 1.15,
    bossKind: 'boss_samurai',
    bossName: '竹林鬼武者',
    waves: [
      { wave: 1, title: '夜竹初试', durationSec: 26, spawnIntervalSec: 0.34, maxAlive: 44, pool: ['slime', 'bat'] },
      { wave: 2, title: '骨兵巡林', durationSec: 28, spawnIntervalSec: 0.3, maxAlive: 52, pool: ['slime', 'bat', 'samurai'] },
      { wave: 3, title: '金冠先锋', durationSec: 30, spawnIntervalSec: 0.28, maxAlive: 58, pool: ['bat', 'samurai', 'wolf'], hasElite: true },
      { wave: 4, title: '啸月狼群', durationSec: 32, spawnIntervalSec: 0.26, maxAlive: 64, pool: ['slime', 'samurai', 'wolf'] },
      { wave: 5, title: '紫晶法阵', durationSec: 34, spawnIntervalSec: 0.24, maxAlive: 68, pool: ['bat', 'samurai', 'wolf', 'mage'] },
      { wave: 6, title: '精英突袭', durationSec: 36, spawnIntervalSec: 0.23, maxAlive: 72, pool: ['samurai', 'wolf', 'mage', 'golem'], hasElite: true },
      { wave: 7, title: '巨傀压境', durationSec: 36, spawnIntervalSec: 0.21, maxAlive: 76, pool: ['bat', 'samurai', 'wolf', 'mage', 'golem'] },
      { wave: 8, title: '幽林围猎', durationSec: 38, spawnIntervalSec: 0.2, maxAlive: 80, pool: ['slime', 'samurai', 'wolf', 'mage', 'golem'], hasElite: true },
      { wave: 9, title: '百妖狂潮', durationSec: 40, spawnIntervalSec: 0.18, maxAlive: 86, pool: ['bat', 'samurai', 'wolf', 'mage', 'golem'] },
      { wave: 10, title: '竹林鬼武者', durationSec: 46, spawnIntervalSec: 0.28, maxAlive: 64, pool: ['samurai', 'wolf', 'mage'], bossKind: 'boss_samurai' },
    ],
  },
  shrine: {
    id: 'shrine',
    index: 2,
    name: '霓虹神殿',
    code: 'CH.02',
    subtitle: '绯红鸟居 · 九尾炎魔狐',
    accentColor: '#fb7185',
    unlockRequirement: 'bamboo',
    unlockLabel: '通关第 1 章解锁',
    hpMult: 1.38,
    dmgMult: 1.32,
    bossKind: 'boss_fox',
    bossName: '九尾炎魔狐',
    waves: [
      { wave: 1, title: '鸟居试炼', durationSec: 26, spawnIntervalSec: 0.32, maxAlive: 48, pool: ['bat', 'parasol'] },
      { wave: 2, title: '鬼火游灯', durationSec: 28, spawnIntervalSec: 0.29, maxAlive: 54, pool: ['parasol', 'lantern', 'samurai'] },
      { wave: 3, title: '神殿金冠', durationSec: 30, spawnIntervalSec: 0.27, maxAlive: 60, pool: ['parasol', 'lantern', 'wolf'], hasElite: true },
      { wave: 4, title: '绯伞阵线', durationSec: 32, spawnIntervalSec: 0.25, maxAlive: 66, pool: ['parasol', 'samurai', 'mage'] },
      { wave: 5, title: '爆燃灯潮', durationSec: 34, spawnIntervalSec: 0.23, maxAlive: 70, pool: ['lantern', 'wolf', 'mage'] },
      { wave: 6, title: '炎妖精英', durationSec: 36, spawnIntervalSec: 0.22, maxAlive: 74, pool: ['parasol', 'lantern', 'mage', 'golem'], hasElite: true },
      { wave: 7, title: '妖狐仪仗', durationSec: 36, spawnIntervalSec: 0.2, maxAlive: 78, pool: ['parasol', 'lantern', 'wolf', 'mage'] },
      { wave: 8, title: '业火围城', durationSec: 38, spawnIntervalSec: 0.19, maxAlive: 82, pool: ['parasol', 'lantern', 'samurai', 'golem'], hasElite: true },
      { wave: 9, title: '神殿狂澜', durationSec: 40, spawnIntervalSec: 0.17, maxAlive: 88, pool: ['parasol', 'lantern', 'wolf', 'mage', 'golem'] },
      { wave: 10, title: '九尾炎魔狐', durationSec: 48, spawnIntervalSec: 0.28, maxAlive: 66, pool: ['parasol', 'lantern', 'mage'], bossKind: 'boss_fox' },
    ],
  },
  void: {
    id: 'void',
    index: 3,
    name: '赛博虚空',
    code: 'CH.03',
    subtitle: '深空矩阵 · 零号机械猫神',
    accentColor: '#c084fc',
    unlockRequirement: 'shrine',
    unlockLabel: '通关第 2 章解锁',
    hpMult: 1.75,
    dmgMult: 1.5,
    bossKind: 'boss_catgod',
    bossName: '零号机械猫神',
    waves: [
      { wave: 1, title: '数据侵入', durationSec: 26, spawnIntervalSec: 0.3, maxAlive: 50, pool: ['splitter', 'bat'] },
      { wave: 2, title: '脉冲阵列', durationSec: 28, spawnIntervalSec: 0.28, maxAlive: 56, pool: ['splitter', 'turret', 'wolf'] },
      { wave: 3, title: '矩阵精英', durationSec: 30, spawnIntervalSec: 0.26, maxAlive: 62, pool: ['splitter', 'turret', 'parasol'], hasElite: true },
      { wave: 4, title: '激光封锁', durationSec: 32, spawnIntervalSec: 0.24, maxAlive: 68, pool: ['turret', 'mage', 'lantern'] },
      { wave: 5, title: '分裂风暴', durationSec: 34, spawnIntervalSec: 0.22, maxAlive: 72, pool: ['splitter', 'wolf', 'turret'] },
      { wave: 6, title: '虚空金冠', durationSec: 36, spawnIntervalSec: 0.21, maxAlive: 76, pool: ['splitter', 'turret', 'golem', 'lantern'], hasElite: true },
      { wave: 7, title: '全息重压', durationSec: 36, spawnIntervalSec: 0.19, maxAlive: 80, pool: ['splitter', 'turret', 'parasol', 'mage'] },
      { wave: 8, title: '奇点失控', durationSec: 38, spawnIntervalSec: 0.18, maxAlive: 84, pool: ['splitter', 'turret', 'lantern', 'golem'], hasElite: true },
      { wave: 9, title: '终极防火墙', durationSec: 40, spawnIntervalSec: 0.16, maxAlive: 90, pool: ['splitter', 'turret', 'parasol', 'lantern', 'golem'] },
      { wave: 10, title: '零号机械猫神', durationSec: 50, spawnIntervalSec: 0.26, maxAlive: 68, pool: ['splitter', 'turret', 'mage'], bossKind: 'boss_catgod' },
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
];

/**
 * 动态生成无尽模式第 N 波（第 11 波起持续递增，每 3 波出精英宝箱怪，每 5 波轮换出 Boss）
 */
export function getWaveSpecForRun(
  chapterId: ChapterId,
  waveIndex: number,
  endless: boolean,
): ChapterWaveSpec {
  const ch = CHAPTERS[chapterId];
  if (waveIndex < ch.waves.length) {
    return ch.waves[waveIndex];
  }
  if (!endless) {
    return ch.waves[ch.waves.length - 1];
  }
  const waveNum = waveIndex + 1;
  const over = waveNum - ch.waves.length;
  const isBossWave = waveNum % 5 === 0;
  return {
    wave: waveNum,
    title: isBossWave ? `无尽首领 · 第 ${waveNum} 层` : `无尽狂潮 · 第 ${waveNum} 层`,
    durationSec: isBossWave ? 48 : 36,
    spawnIntervalSec: Math.max(0.14, 0.22 - over * 0.008),
    maxAlive: Math.min(96, 74 + over * 3),
    pool: ENDLESS_POOL,
    hasElite: !isBossWave && waveNum % 3 === 0,
    bossKind: isBossWave ? ENDLESS_BOSSES[(Math.floor(waveNum / 5) - 1) % ENDLESS_BOSSES.length] : undefined,
  };
}

/**
 * 9 种精英宝箱「金色祝福」（三选一高爽感构筑节点，支持看广告三选二全拿）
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
    description: '暴击汲灵 +3，生命上限 +25',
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
