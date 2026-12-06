import { BlessingDef, ChapterId, CrisisLevel, EnemyKind, WaveType } from './types';

export interface CrisisDef {
  level: CrisisLevel;
  code: string;
  name: string;
  shortLabel: string;
  badgeText: string;
  hpMult: number;
  dmgMult: number;
  enemySpeedMult: number;
  enemyProjSpeedMult: number;
  stardustBonusPct: number;
  rerollExtraCost: number;
  invulnSec: number;
  color: string;
  summary: string;
}

/** V1.34「星穹危机」主线难度阶梯（危机 Lv.0 ~ Lv.5，参考 Brotato Danger 0-5 + Hades 热度词条） */
export const CRISIS_LEVELS: Record<CrisisLevel, CrisisDef> = {
  0: {
    level: 0,
    code: 'D0',
    name: '标准突围',
    shortLabel: 'Lv.0 标准',
    badgeText: '标准通关',
    hpMult: 1.0,
    dmgMult: 1.0,
    enemySpeedMult: 1.0,
    enemyProjSpeedMult: 1.0,
    stardustBonusPct: 0,
    rerollExtraCost: 0,
    invulnSec: 0.72,
    color: '#34d399',
    summary: '基准难度 · 标准波次与首领节奏',
  },
  1: {
    level: 1,
    code: 'D1',
    name: '危机 I · 警报',
    shortLabel: 'Lv.1 警报',
    badgeText: '危机I',
    hpMult: 1.12,
    dmgMult: 1.1,
    enemySpeedMult: 1.03,
    enemyProjSpeedMult: 1.0,
    stardustBonusPct: 0.2,
    rerollExtraCost: 0,
    invulnSec: 0.72,
    color: '#38bdf8',
    summary: '敌血+12% 敌伤+10% · 第4/8波增派金冠精英 · 星尘 +20%',
  },
  2: {
    level: 2,
    code: 'D2',
    name: '危机 II · 压境',
    shortLabel: 'Lv.2 压境',
    badgeText: '危机II',
    hpMult: 1.26,
    dmgMult: 1.22,
    enemySpeedMult: 1.06,
    enemyProjSpeedMult: 1.12,
    stardustBonusPct: 0.4,
    rerollExtraCost: 0,
    invulnSec: 0.72,
    color: '#a78bfa',
    summary: '敌血+26% 敌伤+22% · 弹速+12% 与更密集精英压制 · 星尘 +40%',
  },
  3: {
    level: 3,
    code: 'D3',
    name: '危机 III · 狂潮',
    shortLabel: 'Lv.3 狂潮',
    badgeText: '危机III',
    hpMult: 1.42,
    dmgMult: 1.35,
    enemySpeedMult: 1.09,
    enemyProjSpeedMult: 1.14,
    stardustBonusPct: 0.6,
    rerollExtraCost: 2,
    invulnSec: 0.72,
    color: '#f59e0b',
    summary: '敌血+42% 敌伤+35% · 狂潮密度+22%、商店首刷+2金 · 星尘 +60%',
  },
  4: {
    level: 4,
    code: 'D4',
    name: '危机 IV · 过载',
    shortLabel: 'Lv.4 过载',
    badgeText: '危机IV',
    hpMult: 1.6,
    dmgMult: 1.5,
    enemySpeedMult: 1.12,
    enemyProjSpeedMult: 1.16,
    stardustBonusPct: 0.8,
    rerollExtraCost: 2,
    invulnSec: 0.68,
    color: '#fb7185',
    summary: '敌血+60% 敌伤+50% · 第10波升级双子精英同台 · 星尘 +80%',
  },
  5: {
    level: 5,
    code: 'D5',
    name: '危机 V · 极境',
    shortLabel: 'Lv.5 极境',
    badgeText: '👑危机V',
    hpMult: 1.8,
    dmgMult: 1.65,
    enemySpeedMult: 1.15,
    enemyProjSpeedMult: 1.2,
    stardustBonusPct: 1.0,
    rerollExtraCost: 3,
    invulnSec: 0.61,
    color: '#fde047',
    summary: '敌血+80% 敌伤+65% · 关底Boss伴随支援精英、无敌帧缩至0.61s · 星尘 +100%',
  },
};

export const CRISIS_LEVEL_LIST: CrisisDef[] = [
  CRISIS_LEVELS[0],
  CRISIS_LEVELS[1],
  CRISIS_LEVELS[2],
  CRISIS_LEVELS[3],
  CRISIS_LEVELS[4],
  CRISIS_LEVELS[5],
];

export function clampCrisisLevel(raw: unknown): CrisisLevel {
  const n = Math.floor(Number(raw) || 0);
  if (n <= 0) return 0;
  if (n >= 5) return 5;
  return n as CrisisLevel;
}

export interface ChapterWaveSpec {
  wave: number;
  title: string;
  waveType?: WaveType;
  durationSec: number;
  spawnIntervalSec: number;
  maxAlive: number;
  pool: EnemyKind[];
  hasElite?: boolean;
  /** 精英数量（默认 hasElite ? 1 : 0；双精英波为 2） */
  eliteCount?: number;
  /** 双精英是否错峰登场（true=剩82%与46%错峰；false=间隔3.5秒双子同台） */
  eliteStagger?: boolean;
  /** 独立狂潮波（低血量高密度怪海 + 更高金币爆率） */
  isHorde?: boolean;
  bossKind?: EnemyKind;
}

export interface WavePreviewInfo {
  waveType: WaveType;
  badgeText: string;
  detailText: string;
  accentColor: string;
  eliteCount: number;
  isDualElite: boolean;
}

export function getWaveType(spec: ChapterWaveSpec): WaveType {
  if (spec.waveType) return spec.waveType;
  if (spec.bossKind) return 'boss';
  if (spec.isHorde) return 'horde';
  if (spec.hasElite || (spec.eliteCount ?? 0) > 0) return 'elite';
  return 'normal';
}

export function getWaveEliteCount(spec: ChapterWaveSpec): number {
  if (typeof spec.eliteCount === 'number') return Math.max(0, spec.eliteCount);
  return spec.hasElite ? 1 : 0;
}

export function getWavePreviewInfo(spec: ChapterWaveSpec): WavePreviewInfo {
  const waveType = getWaveType(spec);
  const eliteCount = getWaveEliteCount(spec);
  if (waveType === 'boss') {
    return {
      waveType,
      badgeText: '首领决战',
      detailText: '三阶段首领降临 · 进场自动补给生命',
      accentColor: '#fb7185',
      eliteCount: 0,
      isDualElite: false,
    };
  }
  if (waveType === 'horde') {
    return {
      waveType,
      badgeText: '妖灵狂潮',
      detailText: '海量低血怪海 · 金币爆率提升',
      accentColor: '#34d399',
      eliteCount: 0,
      isDualElite: false,
    };
  }
  if (waveType === 'elite') {
    const isTriple = eliteCount >= 3;
    const isDual = eliteCount >= 2;
    return {
      waveType,
      badgeText: isTriple
        ? '三精英围剿'
        : isDual
          ? spec.eliteStagger === false
            ? '双精英同台'
            : '双精英围猎'
          : '金冠精英',
      detailText: isTriple
        ? '双精英先发 + 第三精英增援 · 双宝箱+高额赏金'
        : isDual
          ? spec.eliteStagger === false
            ? '双子精英短间隔降临 · 双祝福宝箱'
            : '双精英错峰登场 · 双祝福宝箱'
          : '金冠多词缀精英 · 掉落金色祝福宝箱',
      accentColor: isTriple ? '#f43f5e' : isDual ? '#f59e0b' : '#fbbf24',
      eliteCount,
      isDualElite: isDual,
    };
  }
  return {
    waveType: 'normal',
    badgeText: '常规交战',
    detailText: '常规推进波次 · 积累经济强化配装',
    accentColor: '#67e8f9',
    eliteCount: 0,
    isDualElite: false,
  };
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
    subtitle: '12波 · 霓虹竹影 · 竹林影武者',
    accentColor: '#34d399',
    unlockLabel: '初始解锁',
    hpMult: 1.0,
    dmgMult: 1.15,
    bossKind: 'boss_samurai',
    bossName: '竹林影武者',
    waves: [
      { wave: 1, title: '夜竹初试', waveType: 'normal', durationSec: 22, spawnIntervalSec: 0.58, maxAlive: 24, pool: ['slime', 'bat'] },
      { wave: 2, title: '机甲巡林', waveType: 'normal', durationSec: 24, spawnIntervalSec: 0.45, maxAlive: 34, pool: ['slime', 'bat', 'samurai'] },
      { wave: 3, title: '金冠先锋', waveType: 'elite', durationSec: 28, spawnIntervalSec: 0.29, maxAlive: 56, pool: ['bat', 'samurai', 'wolf'], hasElite: true, eliteCount: 1 },
      { wave: 4, title: '啸月霜影', waveType: 'normal', durationSec: 30, spawnIntervalSec: 0.27, maxAlive: 62, pool: ['slime', 'samurai', 'wolf', 'frost_archer'] },
      { wave: 5, title: '妖林狂潮', waveType: 'horde', durationSec: 32, spawnIntervalSec: 0.17, maxAlive: 82, pool: ['slime', 'bat', 'wolf', 'samurai'], isHorde: true },
      { wave: 6, title: '精英围猎', waveType: 'elite', durationSec: 34, spawnIntervalSec: 0.24, maxAlive: 70, pool: ['samurai', 'wolf', 'frost_archer', 'golem'], hasElite: true, eliteCount: 1 },
      { wave: 7, title: '巨傀压境', waveType: 'normal', durationSec: 34, spawnIntervalSec: 0.22, maxAlive: 74, pool: ['assassin', 'samurai', 'wolf', 'mage', 'golem'] },
      { wave: 8, title: '暗影突袭', waveType: 'normal', durationSec: 35, spawnIntervalSec: 0.21, maxAlive: 78, pool: ['bat', 'assassin', 'wolf', 'mage', 'frost_archer'] },
      { wave: 9, title: '幽林双煞', waveType: 'elite', durationSec: 38, spawnIntervalSec: 0.21, maxAlive: 76, pool: ['frost_archer', 'assassin', 'wolf', 'mage', 'golem'], hasElite: true, eliteCount: 2, eliteStagger: true },
      { wave: 10, title: '铁甲合围', waveType: 'normal', durationSec: 38, spawnIntervalSec: 0.19, maxAlive: 82, pool: ['samurai', 'assassin', 'frost_archer', 'mage', 'golem'] },
      { wave: 11, title: '百妖狂潮', waveType: 'horde', durationSec: 40, spawnIntervalSec: 0.15, maxAlive: 92, pool: ['bat', 'wolf', 'samurai', 'assassin', 'frost_archer'], isHorde: true },
      { wave: 12, title: '竹林影武者', waveType: 'boss', durationSec: 80, spawnIntervalSec: 0.3, maxAlive: 58, pool: ['samurai', 'assassin', 'frost_archer'], bossKind: 'boss_samurai' },
    ],
  },
  shrine: {
    id: 'shrine',
    index: 2,
    name: '霓虹神殿',
    code: 'CH.02',
    difficultyLabel: '困难',
    difficultyStars: '★★',
    subtitle: '15波 · 绯红鸟居 · 九尾炎灵狐（推荐星魂强化）',
    accentColor: '#fb7185',
    unlockRequirement: 'bamboo',
    unlockLabel: '通关第 1 章解锁',
    hpMult: 1.85,
    dmgMult: 1.62,
    bossKind: 'boss_fox',
    bossName: '九尾炎灵狐',
    waves: [
      { wave: 1, title: '鸟居试炼', waveType: 'normal', durationSec: 22, spawnIntervalSec: 0.56, maxAlive: 26, pool: ['bat', 'parasol'] },
      { wave: 2, title: '幽火游灯', waveType: 'normal', durationSec: 24, spawnIntervalSec: 0.44, maxAlive: 36, pool: ['parasol', 'lantern', 'samurai'] },
      { wave: 3, title: '神殿金冠', waveType: 'elite', durationSec: 28, spawnIntervalSec: 0.28, maxAlive: 58, pool: ['parasol', 'lantern', 'wolf'], hasElite: true, eliteCount: 1 },
      { wave: 4, title: '绯伞霜阵', waveType: 'normal', durationSec: 30, spawnIntervalSec: 0.26, maxAlive: 64, pool: ['parasol', 'samurai', 'frost_archer'] },
      { wave: 5, title: '妖灯狂潮', waveType: 'horde', durationSec: 32, spawnIntervalSec: 0.16, maxAlive: 84, pool: ['bat', 'parasol', 'lantern', 'wolf'], isHorde: true },
      { wave: 6, title: '炎妖精英', waveType: 'elite', durationSec: 34, spawnIntervalSec: 0.23, maxAlive: 72, pool: ['parasol', 'lantern', 'frost_archer', 'golem'], hasElite: true, eliteCount: 1 },
      { wave: 7, title: '爆燃暗影', waveType: 'normal', durationSec: 34, spawnIntervalSec: 0.22, maxAlive: 74, pool: ['lantern', 'assassin', 'mage', 'parasol'] },
      { wave: 8, title: '妖狐仪仗', waveType: 'normal', durationSec: 35, spawnIntervalSec: 0.21, maxAlive: 78, pool: ['parasol', 'lantern', 'assassin', 'frost_archer'] },
      { wave: 9, title: '绯夜双煞', waveType: 'elite', durationSec: 38, spawnIntervalSec: 0.2, maxAlive: 78, pool: ['parasol', 'lantern', 'assassin', 'frost_archer', 'golem'], hasElite: true, eliteCount: 2, eliteStagger: true },
      { wave: 10, title: '业火围城', waveType: 'normal', durationSec: 36, spawnIntervalSec: 0.19, maxAlive: 82, pool: ['parasol', 'lantern', 'mage', 'golem'] },
      { wave: 11, title: '炽魂突袭', waveType: 'normal', durationSec: 38, spawnIntervalSec: 0.18, maxAlive: 84, pool: ['lantern', 'assassin', 'frost_archer', 'mage', 'golem'] },
      { wave: 12, title: '神殿狂潮', waveType: 'horde', durationSec: 40, spawnIntervalSec: 0.14, maxAlive: 94, pool: ['bat', 'parasol', 'lantern', 'wolf', 'assassin'], isHorde: true },
      { wave: 13, title: '双冠围猎', waveType: 'elite', durationSec: 40, spawnIntervalSec: 0.18, maxAlive: 82, pool: ['parasol', 'lantern', 'assassin', 'mage', 'golem'], hasElite: true, eliteCount: 2, eliteStagger: false },
      { wave: 14, title: '终焉仪阵', waveType: 'normal', durationSec: 40, spawnIntervalSec: 0.17, maxAlive: 88, pool: ['parasol', 'lantern', 'assassin', 'frost_archer', 'mage', 'golem'] },
      { wave: 15, title: '九尾炎灵狐', waveType: 'boss', durationSec: 85, spawnIntervalSec: 0.29, maxAlive: 60, pool: ['parasol', 'lantern', 'assassin'], bossKind: 'boss_fox' },
    ],
  },
  void: {
    id: 'void',
    index: 3,
    name: '赛博虚空',
    code: 'CH.03',
    difficultyLabel: '噩梦',
    difficultyStars: '★★★',
    subtitle: '15波 · 深空矩阵 · 零号机械猫神（终极试炼）',
    accentColor: '#c084fc',
    unlockRequirement: 'shrine',
    unlockLabel: '通关第 2 章解锁',
    hpMult: 2.9,
    dmgMult: 2.1,
    bossKind: 'boss_catgod',
    bossName: '零号机械猫神',
    waves: [
      { wave: 1, title: '数据侵入', waveType: 'normal', durationSec: 22, spawnIntervalSec: 0.52, maxAlive: 28, pool: ['splitter', 'bat'] },
      { wave: 2, title: '脉冲阵列', waveType: 'normal', durationSec: 24, spawnIntervalSec: 0.42, maxAlive: 38, pool: ['splitter', 'turret', 'wolf'] },
      { wave: 3, title: '矩阵精英', waveType: 'elite', durationSec: 28, spawnIntervalSec: 0.27, maxAlive: 60, pool: ['splitter', 'turret', 'parasol'], hasElite: true, eliteCount: 1 },
      { wave: 4, title: '激光霜封', waveType: 'normal', durationSec: 30, spawnIntervalSec: 0.25, maxAlive: 66, pool: ['turret', 'frost_archer', 'lantern'] },
      { wave: 5, title: '脉冲狂潮', waveType: 'horde', durationSec: 32, spawnIntervalSec: 0.15, maxAlive: 86, pool: ['bat', 'splitter', 'wolf', 'parasol'], isHorde: true },
      { wave: 6, title: '虚空金冠', waveType: 'elite', durationSec: 34, spawnIntervalSec: 0.22, maxAlive: 74, pool: ['splitter', 'turret', 'golem', 'lantern'], hasElite: true, eliteCount: 1 },
      { wave: 7, title: '分裂暗影', waveType: 'normal', durationSec: 34, spawnIntervalSec: 0.21, maxAlive: 76, pool: ['splitter', 'assassin', 'turret', 'frost_archer'] },
      { wave: 8, title: '全息重压', waveType: 'normal', durationSec: 35, spawnIntervalSec: 0.2, maxAlive: 80, pool: ['splitter', 'turret', 'assassin', 'lantern', 'mage'] },
      { wave: 9, title: '双核奇点', waveType: 'elite', durationSec: 38, spawnIntervalSec: 0.19, maxAlive: 80, pool: ['splitter', 'turret', 'assassin', 'golem'], hasElite: true, eliteCount: 2, eliteStagger: true },
      { wave: 10, title: '防火墙阵', waveType: 'normal', durationSec: 36, spawnIntervalSec: 0.18, maxAlive: 84, pool: ['turret', 'frost_archer', 'parasol', 'golem'] },
      { wave: 11, title: '过载突围', waveType: 'normal', durationSec: 38, spawnIntervalSec: 0.17, maxAlive: 86, pool: ['splitter', 'turret', 'assassin', 'lantern', 'golem'] },
      { wave: 12, title: '矩阵狂潮', waveType: 'horde', durationSec: 40, spawnIntervalSec: 0.14, maxAlive: 94, pool: ['bat', 'splitter', 'wolf', 'assassin', 'lantern'], isHorde: true },
      { wave: 13, title: '虚空双子', waveType: 'elite', durationSec: 40, spawnIntervalSec: 0.17, maxAlive: 84, pool: ['splitter', 'turret', 'assassin', 'frost_archer', 'golem'], hasElite: true, eliteCount: 2, eliteStagger: false },
      { wave: 14, title: '终极协议', waveType: 'normal', durationSec: 40, spawnIntervalSec: 0.16, maxAlive: 90, pool: ['splitter', 'turret', 'assassin', 'frost_archer', 'lantern', 'golem'] },
      { wave: 15, title: '零号机械猫神', waveType: 'boss', durationSec: 88, spawnIntervalSec: 0.28, maxAlive: 62, pool: ['splitter', 'turret', 'assassin'], bossKind: 'boss_catgod' },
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
  crisisLevel: CrisisLevel = 0,
): ChapterWaveSpec {
  const ch = CHAPTERS[chapterId];
  if (!endless) {
    const base = ch.waves[Math.min(waveIndex, ch.waves.length - 1)];
    if (crisisLevel <= 0) return base;
    const spec: ChapterWaveSpec = { ...base, pool: [...base.pool] };
    const waveNum = spec.wave;
    // Lv.1+：第 4 / 8 波增派额外金冠精英突袭
    if (crisisLevel >= 1 && (waveNum === 4 || waveNum === 8) && !spec.bossKind) {
      spec.hasElite = true;
      spec.eliteCount = Math.max(1, spec.eliteCount ?? 0);
      spec.waveType = 'elite';
    }
    // Lv.3+：狂潮波刷怪密度 +22%
    if (crisisLevel >= 3 && spec.isHorde) {
      spec.spawnIntervalSec = Math.max(0.11, Number((spec.spawnIntervalSec * 0.82).toFixed(3)));
      spec.maxAlive = Math.min(108, Math.round(spec.maxAlive * 1.22));
    }
    // Lv.4+：第 10 波升级为双子精英同台围猎
    if (crisisLevel >= 4 && waveNum === 10 && !spec.bossKind) {
      spec.hasElite = true;
      spec.eliteCount = 2;
      spec.eliteStagger = false;
      spec.waveType = 'elite';
    }
    return spec;
  }
  const waveNum = waveIndex + 1;
  const isBossWave = waveNum % 5 === 0;
  const isEliteWave = !isBossWave && waveNum >= 3 && waveNum % 2 === 1;
  const isHordeWave = !isBossWave && !isEliteWave && waveNum >= 4 && waveNum % 4 === 0;
  const eliteCount = isEliteWave ? (waveNum >= 21 ? 3 : waveNum >= 11 ? 2 : 1) : 0;
  const eliteStagger = waveNum < 17;
  const waveType: WaveType = isBossWave ? 'boss' : isEliteWave ? 'elite' : isHordeWave ? 'horde' : 'normal';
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
    title: isBossWave
      ? `无尽首领 · 第 ${waveNum} 层`
      : isHordeWave
        ? `无尽狂潮 · 第 ${waveNum} 层`
        : isEliteWave && eliteCount >= 3
          ? `无尽三煞 · 第 ${waveNum} 层`
          : isEliteWave && eliteCount >= 2
            ? `无尽双煞 · 第 ${waveNum} 层`
            : `无尽突围 · 第 ${waveNum} 层`,
    waveType,
    durationSec: isBossWave ? (waveNum >= 20 ? 95 : 90) : Math.min(44, 26 + Math.floor(waveNum * 0.9)),
    spawnIntervalSec: Math.max(0.12, (isHordeWave ? 0.34 : 0.44) - waveIndex * 0.018),
    maxAlive: Math.min(98, (isHordeWave ? 42 : 30) + waveIndex * 4),
    pool: earlyPool,
    hasElite: isEliteWave,
    eliteCount,
    eliteStagger,
    isHorde: isHordeWave,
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
 * V1.29 无尽模式「锚定 W30 按角色分轨」平滑曲线：
 * - Phase 1（1~15 层 · 构筑检验期）：纯线性无尽因子，六神装爽快决战
 * - Phase 2（16~30 层 · 超限突破期）：温和中速加速，考验武器超限与构筑联动
 * - Phase 3（31+ 层 · 深渊冲榜期）：精确锚定第 30 层（w=29, b=5），按角色分轨平滑幂函数成长
 *   （普通 r^1.75 / 精英 r^1.90 / Boss r^2.05 / 伤害 r^1.45），彻底消除旧版双重指数死墙，
 *   让普通成型流派爽冲 45~60 层、顶配流派冲击 80~120+ 层！
 */
export function getEndlessScaling(
  waveIndex: number,
  bossKills: number,
  role: 'normal' | 'elite' | 'boss' = 'normal',
): { hpMult: number; dmgMult: number; phase: 1 | 2 | 3; phaseLabel: string } {
  const w = Math.max(0, waveIndex);
  const b = Math.max(0, bossKills);

  if (w <= 29) {
    const linearHp = 1 + w * 0.08 + b * 0.18;
    const midAccel = w > 14 ? Math.pow(1.065, w - 14) : 1;
    const hpMult = linearHp * midAccel;

    const linearDmg = 1 + w * 0.04 + b * 0.08;
    const midDmgAccel = w > 14 ? Math.pow(1.032, w - 14) : 1;
    const dmgMult = linearDmg * midDmgAccel;

    const phase: 1 | 2 | 3 = w < 15 ? 1 : 2;
    const phaseLabel = phase === 1 ? '构筑检验期' : '超限突破期';
    return { hpMult, dmgMult, phase, phaseLabel };
  }

  // W31+：锚定 W30（w=29, b=5）连续衔接，按角色分轨幂函数平滑扩展
  // V1.32 校准：W1~30 保持原规则，W31~50 无尽 Boss 血量平滑过渡至 85%（消除后期非星核超长刮痧战），普怪/精英曲线维持压力
  const anchorW = 29;
  const anchorB = 5;
  const anchorHp = (1 + anchorW * 0.08 + anchorB * 0.18) * Math.pow(1.065, anchorW - 14);
  const anchorDmg = (1 + anchorW * 0.04 + anchorB * 0.08) * Math.pow(1.032, anchorW - 14);
  const ratio = (w + 1) / 30;
  const hpExp = role === 'boss' ? 1.85 : role === 'elite' ? 1.94 : 1.85;
  const bossLateFactor = role === 'boss' ? 1 - 0.15 * Math.min(1, (w - 29) / 20) : 1;
  const hpMult = anchorHp * Math.pow(ratio, hpExp) * bossLateFactor;
  const dmgMult = anchorDmg * Math.pow(ratio, 1.5);
  return { hpMult, dmgMult, phase: 3, phaseLabel: '深渊冲榜期' };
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
    description: '每波额外恢复 1 层相位护盾（上限 3 层，可完全抵挡 1 次受击伤害；善用走位可常驻满层）',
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
    name: '星核铸体',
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
    description: '全武器伤害 +20%，全武器攻速 +10%，但受到伤害 +10%（每层加算，最多叠加 3 层）',
    effects: { damagePct: 0.2, attackSpeedPct: 0.1, damageTakenPct: 0.1 },
  },
];
