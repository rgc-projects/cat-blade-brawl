/**
 * 📊 《猫刃突围》数值分析与无尽模拟内核（DEV ONLY · 零 DOM 依赖）
 *
 * 工程隔离：
 * - 位于 src/dev/，仅由 DevVfxLab（import.meta.env.DEV）或单元测试引用，vite build 正式包 0 字节。
 * - 100% 复用正式 GameEngine 核心战斗逻辑与固定 60Hz 步进，不维护第二套公式。
 */

import { ENEMIES, ITEMS, WEAPONS } from '@core/catalog';
import { BLESSINGS, CHAPTERS, ENDLESS_APEX_BLESSINGS, getEndlessScaling, getWaveSpecForRun } from '@core/chapters';
import { ARENA_H, ARENA_W, CombatTelemetryEvent, GameEngine, InputState } from '@core/GameEngine';
import { HEROES } from '@core/heroes';
import { TALENTS, TalentLevels } from '@core/meta';
import { ChapterId, GamePhase, HeroId, WeaponTier } from '@core/types';

export type SimScenario = 'wave' | 'dummy_boss' | 'dummy_horde' | 'dummy_line';
export type SimControlMode = 'manual' | 'auto_kite' | 'stationary';
export type TalentPresetId = 'new' | 'mid' | 'max';

export interface SimWeaponSlot {
  defId: string;
  tier: WeaponTier;
  overclock: number;
}

export interface SimBuildConfig {
  name: string;
  heroId: HeroId;
  chapterId: ChapterId;
  endless: boolean;
  waveNumber: number; // 1-indexed (1 ~ 120)
  scenario: SimScenario;
  controlMode: SimControlMode;
  godMode: boolean;
  talentPreset: TalentPresetId;
  masteryLevel: 1 | 2 | 3 | 4 | 5;
  heldGold: number;
  weapons: SimWeaponSlot[];
  items: Record<string, number>;
  blessings: Record<string, number>;
  seed: number;
}

export interface SourceDamageStat {
  key: string;
  label: string;
  color: string;
  effectiveDamage: number;
  rawDamage: number;
  overkill: number;
  hitCapLoss: number;
  hits: number;
  crits: number;
  kills: number;
  dps: number;
  sharePct: number;
  critRatePct: number;
}

export interface BalanceAlert {
  level: 'danger' | 'warn' | 'good';
  text: string;
}

export interface TelemetrySnapshot {
  elapsedSec: number;
  /** 开测以来全波平均有效 DPS（含场上全部敌人） */
  effectiveDps: number;
  /** 近 5 秒滑动窗口有效 DPS（含场上全部敌人） */
  rolling5sDps: number;
  /** 仅统计对 Boss 单体造成的平均有效 DPS（Boss 在场期间） */
  bossEffectiveDps: number;
  /** 仅统计对 Boss 单体造成的近 5 秒滑动有效 DPS */
  bossRolling5sDps: number;
  grossDps: number;
  totalEffectiveDamage: number;
  totalBossEffectiveDamage: number;
  totalRawDamage: number;
  totalOverkill: number;
  totalHitCapLoss: number;
  totalPhaseGateLoss: number;
  overkillPct: number;
  hitCapLossPct: number;
  totalHits: number;
  critRatePct: number;
  killsTotal: number;
  killsNormal: number;
  killsElite: number;
  killsBoss: number;
  hitsTaken: number;
  hitsDodged: number;
  hitsShielded: number;
  totalDamageTaken: number;
  incomingDps: number;
  totalHealAttempted: number;
  totalHealEffective: number;
  totalOverheal: number;
  healPerSec: number;
  healBySource: Record<'crit' | 'skill' | 'gold' | 'pickup' | 'encounter', number>;
  maxHp: number;
  currentHp: number;
  minHp: number;
  minHpPct: number;
  /** 估算有效血量（含护甲、闪避与承伤倍率 damageTakenMult；不含相位护盾与回血） */
  ehp: number;
  armorPct: number;
  dodgePct: number;
  damageTakenMult: number;
  /** 估算无回血/护盾可承受参考小怪碰撞次数 */
  expectedMobHitsToDeath: number;
  /** 估算无回血/护盾可承受本波/本章参考首领碰撞次数 */
  expectedBossHitsToDeath: number;
  refMobLabel: string;
  refMobRawDmg: number;
  refBossLabel: string;
  refBossRawDmg: number;
  bossMaxHp: number;
  bossRemainingHp: number;
  bossRemainingHpPct: number;
  bossTtkSec: number | null;
  lastHitRaw: number;
  lastHitTaken: number;
  died: boolean;
  deathTimeSec: number | null;
  sources: SourceDamageStat[];
  alerts: BalanceAlert[];
}

export interface BuildValidationResult {
  isLegal: boolean;
  violations: string[];
}

export type ContinuousStrategyId = 'balanced' | 'no_star_core' | 'afk_after_w30';

export interface ContinuousMilestoneRow {
  wave: number;
  hp: number;
  maxHp: number;
  armor: number;
  armorPct: number;
  t4Count: number;
  avgOverclock: number;
  itemCount: number;
  blessingCount: number;
  bossName: string | null;
  bossHp: number;
  bossDmg: number;
  bossTtkSec: number | null;
  recent10AvgGrossGold: number;
  hpTakenThisWave: number;
}

export interface BossFightDetail {
  wave: number;
  bossKind: string;
  bossName: string;
  bossHp: number;
  bossDmg: number;
  ttkSec: number;
  pylonActiveSec: number;
  invulnSec: number;
  phase2Sec: number;
  phase3Sec: number;
  playerMaxHp: number;
  playerArmorPct: number;
  playerMoveSpeed: number;
  damageTakenMult: number;
  pactStacks: number;
}

export interface MistakeProbeResult {
  wave: number;
  preHitHp: number;
  maxHp: number;
  armorPct: number;
  damageTakenMult: number;
  pactStacks: number;
  rawDmg: number;
  actualHitDmg: number;
  survivedHit: boolean;
  hpAfterHit: number;
  hpAfter15Sec: number;
  recoveredTo80Pct: boolean;
  clearedWaveAfterMistake: boolean;
}

export interface ContinuousRunResult {
  strategy: ContinuousStrategyId;
  strategyLabel: string;
  maxPactStacks: number;
  heroId: HeroId;
  heroName: string;
  chapterId: ChapterId;
  endless: boolean;
  talentPreset: TalentPresetId;
  masteryLevel: 1 | 2 | 3 | 4 | 5;
  seed: number;
  targetWave: number;
  highestClearedWave: number;
  diedAtWave: number | null;
  timedOutAtWave: number | null;
  deathReason: string | null;
  totalCombatSec: number;
  zeroDamageWavesAfter30: number;
  totalWavesAfter30: number;
  maxBossTtkSec: number | null;
  maxBossTtkWave: number | null;
  avgBossTtkSec: number | null;
  bossSlowOver90Count: number;
  totalBossFights: number;
  finalMaxHp: number;
  finalArmor: number;
  finalMoveSpeed: number;
  finalDamageTakenMult: number;
  finalPactStacks: number;
  finalT4Count: number;
  finalAvgOverclock: number;
  finalItemCount: number;
  finalBlessingCount: number;
  milestones: ContinuousMilestoneRow[];
  bossFights: BossFightDetail[];
  mistakeProbes: MistakeProbeResult[];
  elapsedComputeMs: number;
}

export interface MultiSeedSummary {
  seeds: number[];
  runs: ContinuousRunResult[];
  reachRateW60: number;
  reachRateW80: number;
  reachRateW100: number;
  reachRateW125: number;
  highestWaveMin: number;
  highestWaveMedian: number;
  highestWaveMax: number;
  bossTtkP50: number | null;
  bossTtkP90: number | null;
  bossTtkMax: number | null;
  slowestBoss: (BossFightDetail & { seed: number }) | null;
  mistakeProbeCount: number;
  mistakeSurvivedCount: number;
  mistakeRecoveredCount: number;
  deathReasons: string[];
}

export interface WaveSimResult {
  waveNumber: number;
  waveTitle: string;
  waveType: string;
  bossName: string | null;
  cleared: boolean;
  timedOut: boolean;
  durationSec: number;
  goldEarned: number;
  snapshot: TelemetrySnapshot;
}

export interface EndlessSweepResult {
  buildName: string;
  modeLabel: string;
  heroId: HeroId;
  controlMode: SimControlMode;
  godMode: boolean;
  rows: WaveSimResult[];
  highestClearedWave: number;
  firstFailedWave: number | null;
  avgEffectiveDps: number;
  maxBossTtkSec: number | null;
  elapsedComputeMs: number;
}

export interface BuildDiffSummary {
  effectiveDpsDeltaPct: number;
  rollingDpsDeltaPct: number;
  ehpDeltaPct: number;
  bossTtkDeltaSec: number | null;
  minHpPctDelta: number;
  hitCapLossPctDelta: number;
}

/** Mulberry32 确定性伪随机数流，确保固定种子下两套 Build 同条件可复现对比 */
/**
 * 共享固定步长累加器（实机实验室与单测共用同一实现）：
 * - 仅在启动 / 重开 / 退出事件显式 reset()，绝不在帧循环内按 elapsedSec=0 清零，彻底杜绝 90/120Hz 高刷卡死在 t=0；
 * - 支持任意刷新率（60/90/120/144Hz）与慢速播放（dt = realDt * timeScale）的确定性复现。
 */
export class FixedStepAccumulator {
  private accum = 0;

  constructor(
    public readonly fixedDt = 1 / 60,
    public readonly maxAccumSec = 0.25,
  ) {}

  public reset(): void {
    this.accum = 0;
  }

  public getPendingSec(): number {
    return this.accum;
  }

  public advance(frameDt: number, onStep: (fixedDt: number) => boolean | void): number {
    if (!Number.isFinite(frameDt) || frameDt <= 0) return 0;
    this.accum = Math.min(this.accum + frameDt, this.maxAccumSec);
    let steps = 0;
    while (this.accum >= this.fixedDt - 1e-9) {
      this.accum -= this.fixedDt;
      steps += 1;
      const keepGoing = onStep(this.fixedDt);
      if (keepGoing === false) {
        this.accum = 0;
        break;
      }
    }
    return steps;
  }
}

export function createSeededRng(seed: number): () => number {
  let a = (Math.floor(seed) >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function resolveTalentPreset(preset: TalentPresetId): TalentLevels {
  if (preset === 'new') return {};
  const out: TalentLevels = {};
  for (const [id, def] of Object.entries(TALENTS)) {
    out[id as keyof TalentLevels] = preset === 'max' ? def.maxLevel : Math.min(4, def.maxLevel);
  }
  return out;
}

export function cloneBuildConfig(cfg: SimBuildConfig): SimBuildConfig {
  return {
    ...cfg,
    weapons: cfg.weapons.map((w) => ({ ...w })),
    items: { ...cfg.items },
    blessings: { ...cfg.blessings },
  };
}

const VALID_ITEM_IDS = new Set(ITEMS.map((it) => it.id));
const BLESSING_BY_ID = new Map(BLESSINGS.map((b) => [b.id, b]));
const APEX_BLESSING_BY_ID = new Map(ENDLESS_APEX_BLESSINGS.map((r) => [r.id, r]));

function isFiniteNonNegInt(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && Number.isInteger(v) && v >= 0;
}

/** 校验模拟构筑是否符合正式游戏规则（覆盖 ID 合法性、T1~T4 阶数、有限非负整数与所有玩法约束，避免非法输入误导结论或运行时报错） */
export function validateSimBuild(cfg: SimBuildConfig): BuildValidationResult {
  const violations: string[] = [];
  if (!cfg || typeof cfg !== 'object') {
    return { isLegal: false, violations: ['构筑对象缺失或格式无效'] };
  }

  if (typeof cfg.heroId !== 'string' || !(cfg.heroId in HEROES)) {
    violations.push(`无效英雄 ID（${String(cfg.heroId)}）`);
  }
  const hasValidChapter = typeof cfg.chapterId === 'string' && cfg.chapterId in CHAPTERS;
  if (!hasValidChapter) {
    violations.push(`无效章节 ID（${String(cfg.chapterId)}）`);
  }
  if (!isFiniteNonNegInt(cfg.waveNumber) || cfg.waveNumber < 1) {
    violations.push(`波次必须为 ≥1 的有限整数（当前：${String(cfg.waveNumber)}）`);
  } else if (!cfg.endless && hasValidChapter) {
    const maxW = CHAPTERS[cfg.chapterId].waves.length;
    if (cfg.waveNumber > maxW) {
      violations.push(`普通章节波次越界 (${cfg.waveNumber}/${maxW})`);
    }
  }
  if (!isFiniteNonNegInt(cfg.masteryLevel) || cfg.masteryLevel < 1 || cfg.masteryLevel > 5) {
    violations.push(`武器熟练度必须为 1~5 的整数（当前：${String(cfg.masteryLevel)}）`);
  }
  if (typeof cfg.heldGold !== 'number' || !Number.isFinite(cfg.heldGold) || cfg.heldGold < 0 || !Number.isInteger(cfg.heldGold)) {
    violations.push(`持有金币必须为非负有限整数（当前：${String(cfg.heldGold)}）`);
  }
  if (cfg.seed !== undefined && (typeof cfg.seed !== 'number' || !Number.isFinite(cfg.seed) || !Number.isInteger(cfg.seed))) {
    violations.push(`随机种子必须为有限整数（当前：${String(cfg.seed)}）`);
  }

  if (!Array.isArray(cfg.weapons)) {
    violations.push('武器列表格式无效');
  } else {
    if (cfg.weapons.length > 6) {
      violations.push(`武器槽位超限 (${cfg.weapons.length}/6)`);
    }
    let lowTierOc = 0;
    let normalOc = 0;
    for (let i = 0; i < cfg.weapons.length; i++) {
      const w = cfg.weapons[i];
      if (!w || typeof w !== 'object') {
        violations.push(`武器槽 #${i + 1} 格式无效`);
        continue;
      }
      if (typeof w.defId !== 'string' || !(w.defId in WEAPONS)) {
        violations.push(`武器槽 #${i + 1} 存在无效武器 ID（${String(w.defId)}）`);
      }
      if (!isFiniteNonNegInt(w.tier) || w.tier < 1 || w.tier > 4) {
        violations.push(`武器槽 #${i + 1} 阶数越界（需为 T1~T4 整数，当前：${String(w.tier)}）`);
      }
      if (!isFiniteNonNegInt(w.overclock)) {
        violations.push(`武器槽 #${i + 1} 超限等级必须为非负整数（当前：${String(w.overclock)}）`);
      } else if (w.overclock > 0) {
        if (isFiniteNonNegInt(w.tier) && w.tier < 4) lowTierOc += 1;
        if (!cfg.endless) normalOc += 1;
      }
    }
    if (lowTierOc > 0) {
      violations.push(`${lowTierOc} 把非 T4 武器带有超限等级（仅 T4 允许超限）`);
    }
    if (normalOc > 0) {
      violations.push(`普通章节不允许武器超限（检测到 ${normalOc} 把）`);
    }
  }

  if (!cfg.items || typeof cfg.items !== 'object' || Array.isArray(cfg.items)) {
    violations.push('道具映射格式无效');
  } else {
    for (const [id, cnt] of Object.entries(cfg.items)) {
      if (!VALID_ITEM_IDS.has(id)) {
        violations.push(`无效道具 ID（${id}）`);
        continue;
      }
      if (!isFiniteNonNegInt(cnt)) {
        violations.push(`道具「${ITEMS.find((it) => it.id === id)?.name ?? id}」数量必须为非负有限整数（当前：${String(cnt)}）`);
      }
    }
  }

  if (!cfg.blessings || typeof cfg.blessings !== 'object' || Array.isArray(cfg.blessings)) {
    violations.push('祝福映射格式无效');
  } else {
    const normalRelics: string[] = [];
    for (const [id, cnt] of Object.entries(cfg.blessings)) {
      const apex = APEX_BLESSING_BY_ID.get(id);
      const reg = BLESSING_BY_ID.get(id);
      if (!apex && !reg) {
        violations.push(`无效祝福 ID（${id}）`);
        continue;
      }
      if (!isFiniteNonNegInt(cnt)) {
        const label = apex?.name ?? reg?.name ?? id;
        violations.push(`祝福「${label}」层数必须为非负有限整数（当前：${String(cnt)}）`);
        continue;
      }
      if (cnt === 0) continue;
      if (apex) {
        if (!cfg.endless) {
          normalRelics.push(apex.name);
        }
        const cap = apex.maxStacks ?? 99;
        if (cnt > cap) {
          violations.push(`圣遗物「${apex.name}」超过叠加上限 (${cnt}/${cap})`);
        }
      } else if (reg) {
        if ((reg.effects.burnOnCrit || reg.effects.healOnGold) && cnt > 1) {
          violations.push(`唯一祝福「${reg.name}」重复叠加 (${cnt}/1)`);
        }
      }
    }
    if (normalRelics.length > 0) {
      violations.push(`普通章节带有无尽圣遗物（${normalRelics.join('、')}）`);
    }
  }

  return { isLegal: violations.length === 0, violations };
}

/** 一键将模拟构筑修正为 100% 合法的正式构筑（清洗无效 ID、截断 T1~T4、剔除负数/小数并强制满足所有正式规则） */
export function sanitizeSimBuild(cfg: SimBuildConfig): SimBuildConfig {
  const next = cloneBuildConfig(cfg);
  next.heroId = typeof next.heroId === 'string' && next.heroId in HEROES ? next.heroId : 'star_cat';
  next.chapterId = typeof next.chapterId === 'string' && next.chapterId in CHAPTERS ? next.chapterId : 'bamboo';
  next.endless = Boolean(next.endless);

  const rawWave = typeof next.waveNumber === 'number' && Number.isFinite(next.waveNumber) ? Math.floor(next.waveNumber) : 1;
  const maxChapterWave = CHAPTERS[next.chapterId].waves.length;
  next.waveNumber = next.endless ? Math.max(1, rawWave) : Math.max(1, Math.min(maxChapterWave, rawWave));

  const rawMastery = typeof next.masteryLevel === 'number' && Number.isFinite(next.masteryLevel) ? Math.floor(next.masteryLevel) : 1;
  next.masteryLevel = Math.max(1, Math.min(5, rawMastery)) as 1 | 2 | 3 | 4 | 5;

  const rawGold = typeof next.heldGold === 'number' && Number.isFinite(next.heldGold) ? Math.floor(next.heldGold) : 0;
  next.heldGold = Math.max(0, rawGold);

  if (next.seed !== undefined) {
    next.seed = typeof next.seed === 'number' && Number.isFinite(next.seed) ? Math.floor(next.seed) : 17;
  }

  const rawWeapons = Array.isArray(next.weapons) ? next.weapons : [];
  next.weapons = rawWeapons
    .filter((w) => w && typeof w === 'object' && typeof w.defId === 'string' && w.defId in WEAPONS)
    .slice(0, 6)
    .map((w) => {
      const rawTier = typeof w.tier === 'number' && Number.isFinite(w.tier) ? Math.floor(w.tier) : 1;
      const tier = Math.max(1, Math.min(4, rawTier)) as WeaponTier;
      const rawOc = typeof w.overclock === 'number' && Number.isFinite(w.overclock) ? Math.floor(w.overclock) : 0;
      const overclock = next.endless && tier >= 4 ? Math.max(0, rawOc) : 0;
      return { defId: w.defId, tier, overclock };
    });

  const cleanItems: Record<string, number> = {};
  if (next.items && typeof next.items === 'object' && !Array.isArray(next.items)) {
    for (const [id, rawCnt] of Object.entries(next.items)) {
      if (!VALID_ITEM_IDS.has(id)) continue;
      if (typeof rawCnt !== 'number' || !Number.isFinite(rawCnt)) continue;
      const cnt = Math.floor(rawCnt);
      if (cnt > 0) cleanItems[id] = cnt;
    }
  }
  next.items = cleanItems;

  const cleanBlessings: Record<string, number> = {};
  if (next.blessings && typeof next.blessings === 'object' && !Array.isArray(next.blessings)) {
    for (const [id, rawCnt] of Object.entries(next.blessings)) {
      if (typeof rawCnt !== 'number' || !Number.isFinite(rawCnt)) continue;
      const cnt = Math.floor(rawCnt);
      if (cnt <= 0) continue;
      const apex = APEX_BLESSING_BY_ID.get(id);
      if (apex) {
        if (!next.endless) continue;
        cleanBlessings[id] = Math.min(cnt, apex.maxStacks ?? 99);
        continue;
      }
      const reg = BLESSING_BY_ID.get(id);
      if (reg) {
        cleanBlessings[id] = reg.effects.burnOnCrit || reg.effects.healOnGold ? 1 : cnt;
      }
    }
  }
  next.blessings = cleanBlessings;
  return next;
}

/** 安全解析外部构筑 JSON：返回校验结果（不抛运行时异常） */
export function parseSimBuildJson(
  rawJson: string,
): { ok: true; config: SimBuildConfig; validation: BuildValidationResult } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(rawJson) as SimBuildConfig;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'JSON 根节点必须是构筑对象' };
    }
    return { ok: true, config: parsed, validation: validateSimBuild(parsed) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'JSON 解析失败' };
  }
}

/** 6 套一键预设构筑（覆盖新号前期、中期均衡、暴击近战、雷霜控场、终局生命转伤与无星核对照组） */
export const SIM_BUILD_PRESETS: Record<string, SimBuildConfig> = {
  newbie_ch1: {
    name: 'CH.01 夜竹 · W12',
    heroId: 'star_cat',
    chapterId: 'bamboo',
    endless: false,
    waveNumber: 12,
    scenario: 'wave',
    controlMode: 'auto_kite',
    godMode: false,
    talentPreset: 'new',
    masteryLevel: 1,
    heldGold: 60,
    weapons: [
      { defId: 'katana', tier: 2, overclock: 0 },
      { defId: 'crossbow', tier: 2, overclock: 0 },
      { defId: 'dagger', tier: 2, overclock: 0 },
      { defId: 'wand', tier: 2, overclock: 0 },
      { defId: 'arc_coil', tier: 2, overclock: 0 },
    ],
    items: { whetstone: 2, catnip: 2, heart: 2, plate: 1 },
    blessings: { blessing_overdrive: 1, blessing_titan: 1 },
    seed: 202601,
  },
  ch3_void_w15: {
    name: 'CH.03 虚空猫神 · W15',
    heroId: 'mecha_cat',
    chapterId: 'void',
    endless: false,
    waveNumber: 15,
    scenario: 'wave',
    controlMode: 'auto_kite',
    godMode: false,
    talentPreset: 'max',
    masteryLevel: 5,
    heldGold: 220,
    weapons: [
      { defId: 'katana', tier: 4, overclock: 0 },
      { defId: 'scythe', tier: 4, overclock: 0 },
      { defId: 'arc_coil', tier: 3, overclock: 0 },
      { defId: 'crossbow', tier: 3, overclock: 0 },
      { defId: 'shotgun', tier: 3, overclock: 0 },
      { defId: 'laser_prism', tier: 4, overclock: 0 },
    ],
    items: { whetstone: 3, catnip: 3, heart: 3, lucky_bell: 2, plate: 2, fang: 1 },
    blessings: { blessing_titan: 1, blessing_overdrive: 1, blessing_vamp: 1 },
    seed: 202603,
  },
  mid_w15: {
    name: '中期成型 · 无尽 W15',
    heroId: 'star_cat',
    chapterId: 'bamboo',
    endless: true,
    waveNumber: 15,
    scenario: 'wave',
    controlMode: 'auto_kite',
    godMode: false,
    talentPreset: 'mid',
    masteryLevel: 3,
    heldGold: 180,
    weapons: [
      { defId: 'katana', tier: 3, overclock: 0 },
      { defId: 'scythe', tier: 3, overclock: 0 },
      { defId: 'arc_coil', tier: 3, overclock: 0 },
      { defId: 'crossbow', tier: 3, overclock: 0 },
      { defId: 'shotgun', tier: 3, overclock: 0 },
      { defId: 'laser_prism', tier: 3, overclock: 0 },
    ],
    items: { whetstone: 3, catnip: 3, heart: 3, lucky_bell: 2, plate: 2, fang: 1 },
    blessings: { blessing_titan: 1, blessing_overdrive: 1, blessing_vamp: 1, endless_phase_shield: 1 },
    seed: 202615,
  },
  crit_katana_w30: {
    name: '暴击太刀炎爆流 · 无尽 W30',
    heroId: 'star_cat',
    chapterId: 'bamboo',
    endless: true,
    waveNumber: 30,
    scenario: 'wave',
    controlMode: 'auto_kite',
    godMode: false,
    talentPreset: 'max',
    masteryLevel: 5,
    heldGold: 800,
    weapons: [
      { defId: 'katana', tier: 4, overclock: 4 },
      { defId: 'katana', tier: 4, overclock: 4 },
      { defId: 'dagger', tier: 4, overclock: 4 },
      { defId: 'dagger', tier: 4, overclock: 4 },
      { defId: 'scythe', tier: 4, overclock: 4 },
      { defId: 'scythe', tier: 4, overclock: 4 },
    ],
    items: { whetstone: 6, catnip: 5, lucky_bell: 5, heart: 6, plate: 5, fang: 3, boots: 2 },
    blessings: {
      blessing_burn: 1,
      blessing_titan: 2,
      blessing_overdrive: 2,
      blessing_vamp: 2,
      blessing_aegis: 2,
      endless_phase_shield: 2,
      endless_armor_pierce: 2,
      endless_blood_core: 1,
    },
    seed: 202630,
  },
  frost_thunder_w30: {
    name: '雷霜控场射流 · 无尽 W30',
    heroId: 'mecha_cat',
    chapterId: 'void',
    endless: true,
    waveNumber: 30,
    scenario: 'wave',
    controlMode: 'auto_kite',
    godMode: false,
    talentPreset: 'max',
    masteryLevel: 5,
    heldGold: 900,
    weapons: [
      { defId: 'laser_prism', tier: 4, overclock: 4 },
      { defId: 'laser_prism', tier: 4, overclock: 4 },
      { defId: 'arc_coil', tier: 4, overclock: 4 },
      { defId: 'crossbow', tier: 4, overclock: 4 },
      { defId: 'wand', tier: 4, overclock: 4 },
      { defId: 'smg', tier: 4, overclock: 4 },
    ],
    items: { whetstone: 6, catnip: 6, lucky_bell: 4, heart: 6, plate: 5, fang: 2, magnet_core: 2 },
    blessings: {
      blessing_pierce: 2,
      blessing_titan: 2,
      blessing_overdrive: 2,
      blessing_echo: 2,
      blessing_vamp: 1,
      endless_phase_shield: 2,
      endless_armor_pierce: 2,
      endless_blood_core: 1,
    },
    seed: 202631,
  },
  endgame_hp_scale_w50: {
    name: '终局生命转伤 · 无尽 W50',
    heroId: 'shadow_king',
    chapterId: 'void',
    endless: true,
    waveNumber: 50,
    scenario: 'wave',
    controlMode: 'auto_kite',
    godMode: false,
    talentPreset: 'max',
    masteryLevel: 5,
    heldGold: 4800,
    weapons: [
      { defId: 'laser_prism', tier: 4, overclock: 10 },
      { defId: 'arc_coil', tier: 4, overclock: 10 },
      { defId: 'katana', tier: 4, overclock: 10 },
      { defId: 'scythe', tier: 4, overclock: 10 },
      { defId: 'shotgun', tier: 4, overclock: 10 },
      { defId: 'thunder_bomb', tier: 4, overclock: 10 },
    ],
    items: { whetstone: 10, catnip: 8, lucky_bell: 6, heart: 14, plate: 10, fang: 4, boots: 3 },
    blessings: {
      blessing_burn: 1,
      blessing_titan: 3,
      blessing_overdrive: 3,
      blessing_vamp: 2,
      blessing_aegis: 3,
      blessing_echo: 2,
      endless_phase_shield: 3,
      endless_gold_bastion: 2,
      endless_blood_core: 2,
      endless_armor_pierce: 3,
      endless_blood_oath: 2,
    },
    seed: 202650,
  },
  endgame_no_relic_w50: {
    name: '无星核纯武器对照 · 无尽 W50',
    heroId: 'shadow_king',
    chapterId: 'void',
    endless: true,
    waveNumber: 50,
    scenario: 'wave',
    controlMode: 'auto_kite',
    godMode: false,
    talentPreset: 'max',
    masteryLevel: 5,
    heldGold: 1200,
    weapons: [
      { defId: 'laser_prism', tier: 4, overclock: 10 },
      { defId: 'arc_coil', tier: 4, overclock: 10 },
      { defId: 'katana', tier: 4, overclock: 10 },
      { defId: 'scythe', tier: 4, overclock: 10 },
      { defId: 'shotgun', tier: 4, overclock: 10 },
      { defId: 'thunder_bomb', tier: 4, overclock: 10 },
    ],
    items: { whetstone: 10, catnip: 8, lucky_bell: 6, heart: 14, plate: 10, fang: 4, boots: 3 },
    blessings: {
      blessing_burn: 1,
      blessing_titan: 3,
      blessing_overdrive: 3,
      blessing_vamp: 2,
      blessing_aegis: 3,
      blessing_echo: 2,
      endless_phase_shield: 3,
      endless_armor_pierce: 3,
    },
    seed: 202650,
  },
  endgame_duo_w100: {
    name: '双王毕业 · 无尽 W100',
    heroId: 'shadow_king',
    chapterId: 'void',
    endless: true,
    waveNumber: 100,
    scenario: 'wave',
    controlMode: 'auto_kite',
    godMode: false,
    talentPreset: 'max',
    masteryLevel: 5,
    heldGold: 6800,
    weapons: [
      { defId: 'laser_prism', tier: 4, overclock: 12 },
      { defId: 'arc_coil', tier: 4, overclock: 12 },
      { defId: 'katana', tier: 4, overclock: 12 },
      { defId: 'scythe', tier: 4, overclock: 12 },
      { defId: 'shotgun', tier: 4, overclock: 12 },
      { defId: 'thunder_bomb', tier: 4, overclock: 12 },
    ],
    items: { whetstone: 14, catnip: 11, lucky_bell: 7, heart: 18, plate: 13, fang: 5, boots: 4 },
    blessings: {
      blessing_burn: 1,
      blessing_titan: 5,
      blessing_overdrive: 5,
      blessing_vamp: 3,
      blessing_aegis: 5,
      blessing_echo: 3,
      endless_phase_shield: 3,
      endless_gold_bastion: 2,
      endless_blood_core: 2,
      endless_armor_pierce: 3,
      endless_blood_oath: 3,
    },
    seed: 202700,
  },
  endgame_apex_w150: {
    name: '百五极境 · 无尽 W150',
    heroId: 'shadow_king',
    chapterId: 'void',
    endless: true,
    waveNumber: 150,
    scenario: 'wave',
    controlMode: 'auto_kite',
    godMode: false,
    talentPreset: 'max',
    masteryLevel: 5,
    heldGold: 10200,
    weapons: [
      { defId: 'laser_prism', tier: 4, overclock: 17 },
      { defId: 'arc_coil', tier: 4, overclock: 17 },
      { defId: 'katana', tier: 4, overclock: 17 },
      { defId: 'scythe', tier: 4, overclock: 17 },
      { defId: 'shotgun', tier: 4, overclock: 17 },
      { defId: 'thunder_bomb', tier: 4, overclock: 17 },
    ],
    items: { whetstone: 18, catnip: 14, lucky_bell: 9, heart: 24, plate: 17, fang: 6, boots: 5 },
    blessings: {
      blessing_burn: 1,
      blessing_titan: 7,
      blessing_overdrive: 7,
      blessing_vamp: 4,
      blessing_aegis: 7,
      blessing_echo: 4,
      endless_phase_shield: 3,
      endless_gold_bastion: 2,
      endless_blood_core: 2,
      endless_armor_pierce: 3,
      endless_blood_oath: 3,
    },
    seed: 202750,
  },
};

const DEFAULT_FALLBACK_WEAPONS = ['laser_prism', 'arc_coil', 'katana', 'scythe', 'shotgun', 'thunder_bomb'];

/**
 * V1.47 按目标波次自动缩放玩家合法发育进度（武器数量/阶数/超限、持有金币、军械库模组、祝福与无尽圣遗物）
 * - 保留玩家当前选择的英雄、武器流派种类、操作模式与种子；
 * - 往上切波自动按无尽经济模型成长（如 W50 +10 → W100 +30 → W150 +52），往回切波自动同步降级；
 * - 全程经过 `sanitizeSimBuild` 清洗，100% 满足正式游戏合法构筑约束。
 */
export function scaleSimBuildToWave(
  cfg: SimBuildConfig,
  targetWave: number,
  targetEndless: boolean = cfg.endless,
): SimBuildConfig {
  const next = cloneBuildConfig(cfg);
  next.endless = targetEndless;
  const maxChapterWave = CHAPTERS[next.chapterId]?.waves.length ?? 15;
  const w = targetEndless
    ? Math.max(1, Math.floor(targetWave))
    : Math.max(1, Math.min(maxChapterWave, Math.floor(targetWave)));
  next.waveNumber = w;

  // 1. 武器槽位、阶数与超限等级（保留现有武器种类顺序，不足时按默认核心池补齐）
  const targetSlots = w <= 2 ? 2 : w <= 4 ? 3 : w <= 6 ? 4 : w <= 9 ? 5 : 6;
  const existingIds = next.weapons.map((wp) => wp.defId).filter((id) => id in WEAPONS);
  const heroStarterIds = (HEROES[next.heroId]?.starterWeapons ?? []).map((sw) => sw.defId);
  const poolIds = [...existingIds, ...heroStarterIds, ...DEFAULT_FALLBACK_WEAPONS];
  const finalIds: string[] = [];
  for (const id of poolIds) {
    if (finalIds.length >= targetSlots) break;
    if (id in WEAPONS) finalIds.push(id);
  }
  while (finalIds.length < targetSlots) finalIds.push('katana');

  let baseTier: WeaponTier = 1;
  let highTierCount = 0;
  let targetOc = 0;
  if (w <= 3) {
    baseTier = 1;
  } else if (w <= 7) {
    baseTier = 2;
  } else if (w <= 11) {
    baseTier = 2;
    highTierCount = Math.min(targetSlots, w - 7); // 逐步升 T3
  } else if (w <= 14) {
    baseTier = 3;
    highTierCount = Math.max(0, w - 12); // W13~W14 出现 1~2 把 T4
  } else if (w === 15) {
    baseTier = 3;
    highTierCount = 3; // 3×T4 + 3×T3
  } else {
    baseTier = 4;
    if (targetEndless) {
      // 对齐真实无尽商店通胀经济曲线：W30 ≈ +4，W50 ≈ +6，W100 ≈ +12，W150 ≈ +17，W200 ≈ +22（杜绝虚高超限秒杀深渊）
      if (w <= 30) {
        targetOc = Math.max(1, Math.round((w - 15) * 0.25));
      } else if (w <= 50) {
        targetOc = 4 + Math.round((w - 30) * 0.12);
      } else if (w <= 100) {
        targetOc = 6 + Math.round((w - 50) * 0.12);
      } else {
        targetOc = 12 + Math.round((w - 100) * 0.1);
      }
    }
  }

  next.weapons = finalIds.map((defId, idx) => {
    const tier = (idx < highTierCount && baseTier < 4 ? baseTier + 1 : baseTier) as WeaponTier;
    return {
      defId,
      tier,
      overclock: targetEndless && tier >= 4 ? targetOc : 0,
    };
  });

  // 2. 持有金币（贴合真实通胀后结余，供黄金壁垒满额生效但不过度虚膨）
  if (w <= 15) {
    next.heldGold = Math.round((w - 1) * 24);
  } else if (w <= 50) {
    next.heldGold = Math.round(340 + (w - 15) * 94);
  } else {
    next.heldGold = Math.round(3600 + (w - 50) * 66);
  }

  // 3. 军械库核心模组随波次平滑成长（受真实物价通胀约束，W50+ 采购速度自然放缓）
  const items: Record<string, number> = {};
  if (w >= 2) {
    const k =
      w <= 15
        ? (w - 1) / 14 // 0..1
        : w <= 50
          ? 1 + ((w - 15) / 35) * 2.0 // 1..3.0
          : 3.0 + ((w - 50) / 50) * 1.4; // W100 ≈ 4.4, W150 ≈ 5.8, W200 ≈ 7.2
    const setItem = (id: string, val: number) => {
      const n = Math.max(0, Math.round(val));
      if (n > 0) items[id] = n;
    };
    setItem('whetstone', k * 3.1);
    setItem('catnip', k * 2.4);
    setItem('heart', k * 4.1);
    setItem('plate', k * 2.9);
    setItem('lucky_bell', k * 1.6);
    if (w >= 10) setItem('fang', Math.min(7, k * 1.1));
    if (w >= 20) setItem('boots', Math.min(5, (k - 0.7) * 1.0));
  }
  next.items = items;

  // 4. 金色祝福与无尽圣遗物（严格遵循唯一祝福=1、普通章节禁用圣遗物、无尽按 Boss 层数解锁圣遗物上限）
  const blessings: Record<string, number> = {};
  if (w >= 4) {
    const regStacks =
      w <= 15
        ? Math.max(1, Math.floor(w / 5))
        : w <= 50
          ? 1 + Math.floor((w - 10) / 15)
          : 3 + Math.floor((w - 50) / 25);
    blessings.blessing_titan = regStacks;
    if (w >= 6) blessings.blessing_overdrive = regStacks;
    if (w >= 12) blessings.blessing_vamp = Math.max(1, Math.floor(regStacks * 0.6));
    if (w >= 20) {
      blessings.blessing_burn = 1;
      blessings.blessing_aegis = regStacks;
      blessings.blessing_echo = Math.max(1, Math.floor(regStacks * 0.65));
    }
  }
  if (targetEndless && w >= 10) {
    const bossClears = Math.floor((w - 1) / 5); // 已击败无尽首领数
    if (bossClears >= 2) blessings.endless_phase_shield = Math.min(3, Math.floor(bossClears / 2));
    if (bossClears >= 4) blessings.endless_armor_pierce = Math.min(3, Math.floor((bossClears - 1) / 2));
    if (bossClears >= 5) blessings.endless_blood_core = Math.min(2, Math.floor((bossClears - 3) / 3));
    if (bossClears >= 6) blessings.endless_gold_bastion = Math.min(2, Math.floor((bossClears - 4) / 3));
    if (bossClears >= 7) blessings.endless_blood_oath = Math.min(3, Math.floor((bossClears - 5) / 2));
  }
  next.blessings = blessings;

  return sanitizeSimBuild(next);
}

interface MutableSourceStat {
  key: string;
  label: string;
  color: string;
  effectiveDamage: number;
  rawDamage: number;
  overkill: number;
  hitCapLoss: number;
  hits: number;
  crits: number;
  kills: number;
}

const ROLLING_BUCKETS = 20; // 20 × 0.25s = 5.0s 滑动窗口，零 GC
const ROLLING_BUCKET_SEC = 0.25;

/**
 * 实时战斗数值账本（同时服务于实机画面内监控 HUD 与无头极速模拟）
 */
export class CombatLedger {
  public elapsedSec = 0;
  private totalEffectiveDamage = 0;
  private totalRawDamage = 0;
  private totalOverkill = 0;
  private totalHitCapLoss = 0;
  private totalPhaseGateLoss = 0;
  private totalHits = 0;
  private totalCrits = 0;
  private killsNormal = 0;
  private killsElite = 0;
  private killsBoss = 0;
  private hitsTaken = 0;
  private hitsDodged = 0;
  private hitsShielded = 0;
  private totalDamageTaken = 0;
  private totalHealAttempted = 0;
  private totalHealEffective = 0;
  private totalOverheal = 0;
  private healBySource: Record<'crit' | 'skill' | 'gold' | 'pickup' | 'encounter', number> = {
    crit: 0,
    skill: 0,
    gold: 0,
    pickup: 0,
    encounter: 0,
  };
  private minHp = Infinity;
  private minHpPct = 1;
  private died = false;
  private deathTimeSec: number | null = null;
  private bossMaxHp = 0;
  private bossRemainingHp = 0;
  private bossStartTimeSec: number | null = null;
  private bossKillTimeSec: number | null = null;
  private totalBossEffectiveDamage = 0;
  private bossActiveSec = 0;
  private lastHitRaw = 0;
  private lastHitTaken = 0;
  private sources = new Map<string, MutableSourceStat>();

  private rollingRing = new Float64Array(ROLLING_BUCKETS);
  private bossRollingRing = new Float64Array(ROLLING_BUCKETS);
  private rollingIndex = 0;
  private rollingAccumSec = 0;

  public reset(initialMaxHp = 100): void {
    this.elapsedSec = 0;
    this.totalEffectiveDamage = 0;
    this.totalRawDamage = 0;
    this.totalOverkill = 0;
    this.totalHitCapLoss = 0;
    this.totalPhaseGateLoss = 0;
    this.totalHits = 0;
    this.totalCrits = 0;
    this.killsNormal = 0;
    this.killsElite = 0;
    this.killsBoss = 0;
    this.hitsTaken = 0;
    this.hitsDodged = 0;
    this.hitsShielded = 0;
    this.totalDamageTaken = 0;
    this.totalHealAttempted = 0;
    this.totalHealEffective = 0;
    this.totalOverheal = 0;
    this.healBySource = { crit: 0, skill: 0, gold: 0, pickup: 0, encounter: 0 };
    this.minHp = initialMaxHp;
    this.minHpPct = 1;
    this.died = false;
    this.deathTimeSec = null;
    this.bossMaxHp = 0;
    this.bossRemainingHp = 0;
    this.bossStartTimeSec = null;
    this.bossKillTimeSec = null;
    this.totalBossEffectiveDamage = 0;
    this.bossActiveSec = 0;
    this.lastHitRaw = 0;
    this.lastHitTaken = 0;
    this.sources.clear();
    this.rollingRing.fill(0);
    this.bossRollingRing.fill(0);
    this.rollingIndex = 0;
    this.rollingAccumSec = 0;
  }

  public advanceTime(dt: number, engine: GameEngine): void {
    if (dt <= 0) return;
    this.elapsedSec += dt;
    this.rollingAccumSec += dt;
    while (this.rollingAccumSec >= ROLLING_BUCKET_SEC) {
      this.rollingAccumSec -= ROLLING_BUCKET_SEC;
      this.rollingIndex = (this.rollingIndex + 1) % ROLLING_BUCKETS;
      this.rollingRing[this.rollingIndex] = 0;
      this.bossRollingRing[this.rollingIndex] = 0;
    }
    const maxHp = Math.max(1, engine.stats.maxHp);
    if (engine.playerHp < this.minHp) this.minHp = engine.playerHp;
    const pct = Math.max(0, Math.min(1, engine.playerHp / maxHp));
    if (pct < this.minHpPct) this.minHpPct = pct;
    if (!this.died && (engine.phase === 'defeat' || engine.playerHp <= 0)) {
      this.died = true;
      this.deathTimeSec = this.elapsedSec;
    }
    const activeBoss = engine.getActiveBoss();
    if (activeBoss) {
      this.bossActiveSec += dt;
      if (this.bossStartTimeSec === null) {
        this.bossStartTimeSec = this.elapsedSec;
        this.bossMaxHp = activeBoss.maxHp;
      } else if (activeBoss.maxHp > this.bossMaxHp) {
        this.bossMaxHp = activeBoss.maxHp;
      }
      this.bossRemainingHp = Math.max(0, Math.round(activeBoss.hp));
    } else if (this.killsBoss > 0) {
      this.bossRemainingHp = 0;
    }
  }

  private getOrCreateSource(key: string, label: string, color: string): MutableSourceStat {
    let s = this.sources.get(key);
    if (!s) {
      s = {
        key,
        label,
        color,
        effectiveDamage: 0,
        rawDamage: 0,
        overkill: 0,
        hitCapLoss: 0,
        hits: 0,
        crits: 0,
        kills: 0,
      };
      this.sources.set(key, s);
    }
    return s;
  }

  public record(ev: CombatTelemetryEvent): void {
    if (ev.kind === 'damage') {
      this.totalEffectiveDamage += ev.effectiveDamage;
      this.totalRawDamage += ev.rawAfterMult;
      this.totalOverkill += ev.overkill;
      this.totalHitCapLoss += ev.hitCapLoss;
      this.totalPhaseGateLoss += ev.phaseGateLoss;
      this.totalHits += 1;
      if (ev.crit) this.totalCrits += 1;
      this.rollingRing[this.rollingIndex] += ev.effectiveDamage;
      if (ev.targetRole === 'boss') {
        this.totalBossEffectiveDamage += ev.effectiveDamage;
        this.bossRollingRing[this.rollingIndex] += ev.effectiveDamage;
      }

      let key = 'other';
      let label = '其他派生';
      let color = '#94a3b8';
      if (ev.source === 'skill') {
        key = 'skill';
        label = '英雄奥义';
        color = '#fbbf24';
      } else if (ev.source === 'dot') {
        key = 'dot';
        label = '灼烧 DoT';
        color = '#fb923c';
      } else if (ev.weaponDefId && WEAPONS[ev.weaponDefId]) {
        const wd = WEAPONS[ev.weaponDefId];
        key = `w:${wd.id}`;
        label = wd.name;
        color = wd.color;
      }
      const st = this.getOrCreateSource(key, label, color);
      st.effectiveDamage += ev.effectiveDamage;
      st.rawDamage += ev.rawAfterMult;
      st.overkill += ev.overkill;
      st.hitCapLoss += ev.hitCapLoss;
      st.hits += 1;
      if (ev.crit) st.crits += 1;
      return;
    }

    if (ev.kind === 'heal') {
      this.totalHealAttempted += ev.attempted;
      this.totalHealEffective += ev.effective;
      this.totalOverheal += ev.overheal;
      this.healBySource[ev.source] += ev.effective;
      return;
    }

    if (ev.kind === 'player_hit') {
      if (ev.dodged) {
        this.hitsDodged += 1;
      } else if (ev.shielded) {
        this.hitsShielded += 1;
      } else {
        this.hitsTaken += 1;
        this.totalDamageTaken += ev.taken;
        this.lastHitRaw = ev.raw;
        this.lastHitTaken = ev.taken;
        if (ev.hpAfter < this.minHp) this.minHp = ev.hpAfter;
      }
      return;
    }

    if (ev.kind === 'kill') {
      if (ev.targetRole === 'boss') {
        this.killsBoss += 1;
        if (this.bossKillTimeSec === null) {
          this.bossKillTimeSec = this.elapsedSec;
        }
      } else if (ev.targetRole === 'elite') {
        this.killsElite += 1;
      } else if (ev.targetRole === 'normal') {
        this.killsNormal += 1;
      }
      if (ev.killedBySkill) {
        this.getOrCreateSource('skill', '英雄奥义', '#fbbf24').kills += 1;
      } else if (ev.weaponDefId && WEAPONS[ev.weaponDefId]) {
        const wd = WEAPONS[ev.weaponDefId];
        this.getOrCreateSource(`w:${wd.id}`, wd.name, wd.color).kills += 1;
      }
    }
  }

  public getSnapshot(engine: GameEngine, cfg?: SimBuildConfig): TelemetrySnapshot {
    const dt = Math.max(0.05, this.elapsedSec);
    const effectiveDps = this.totalEffectiveDamage / dt;
    const grossDps = this.totalRawDamage / dt;
    const rollingWindowSec = Math.min(5, Math.max(0.25, this.elapsedSec));
    let rollingSum = 0;
    let bossRollingSum = 0;
    for (let i = 0; i < ROLLING_BUCKETS; i++) {
      rollingSum += this.rollingRing[i];
      bossRollingSum += this.bossRollingRing[i];
    }
    const rolling5sDps = rollingSum / rollingWindowSec;
    const bossEffectiveDps = this.bossActiveSec > 0.05 ? this.totalBossEffectiveDamage / this.bossActiveSec : 0;
    const bossRollingWindowSec = Math.min(5, Math.max(0.25, this.bossActiveSec));
    const bossRolling5sDps = this.bossActiveSec > 0.05 ? bossRollingSum / bossRollingWindowSec : 0;

    const maxHp = Math.max(1, engine.stats.maxHp);
    const armorPct = engine.getEffectiveArmorReductionPct();
    const dodgePct = engine.getEffectiveDodgeChance();
    const dmgTakenMult = Math.max(0.25, engine.stats.damageTakenMult);
    // 校准 EHP：纳入护甲减伤、闪避期望与承伤倍率 damageTakenMult（不含相位护盾与回血）
    const ehp = Math.round(maxHp / Math.max(0.05, (1 - armorPct) * (1 - dodgePct) * dmgTakenMult));

    // 与 GameEngine.spawnEnemyAt 1:1 严格一致的参考承伤估算（同时兼容普通章节与无尽模式）
    const waveIdx = engine.waveIndex;
    const ch = CHAPTERS[engine.chapterId];
    const spec = getWaveSpecForRun(engine.chapterId, waveIdx, engine.endlessMode);
    const useEarlyRamp = !engine.endlessMode && engine.chapterId === 'bamboo';
    const earlyDmgFactor = useEarlyRamp && waveIdx === 0 ? 0.8 : 1;
    const baseWaveDmgRamp = engine.endlessMode ? 1 + Math.min(waveIdx, 9) * 0.06 : 1 + waveIdx * 0.11;
    const baseChapterDmgMult = engine.endlessMode ? 1.15 : ch.dmgMult;
    const endlessMobDmg = engine.endlessMode ? getEndlessScaling(waveIdx, engine.endlessBossKills, 'normal').dmgMult : 1;
    const endlessBossDmg = engine.endlessMode ? getEndlessScaling(waveIdx, engine.endlessBossKills, 'boss').dmgMult : 1;

    const refMobKind = spec.pool.includes('samurai') ? 'samurai' : (spec.pool[0] ?? 'samurai');
    const refMobDef = ENEMIES[refMobKind] ?? ENEMIES.samurai;
    const activeBoss = engine.getActiveBoss();
    const refBossKind = activeBoss?.kind ?? spec.bossKind ?? ch.bossKind;
    const refBossDef = ENEMIES[refBossKind] ?? ENEMIES.boss_catgod;

    const mobBaseDmg = Math.max(1, Math.round(refMobDef.damage * baseWaveDmgRamp * baseChapterDmgMult * endlessMobDmg * earlyDmgFactor));
    const bossBaseDmg = activeBoss
      ? activeBoss.damage
      : Math.max(1, Math.round(refBossDef.damage * baseWaveDmgRamp * baseChapterDmgMult * endlessBossDmg * earlyDmgFactor));
    const mobRaw = Math.max(1, Math.round(mobBaseDmg * dmgTakenMult));
    const bossRaw = Math.max(1, Math.round(bossBaseDmg * dmgTakenMult));
    const effAfterArmor = (raw: number) => Math.max(1, Math.round(raw * (1 - armorPct)));
    const expectedMobHitsToDeath = +(maxHp / effAfterArmor(mobRaw)).toFixed(1);
    const expectedBossHitsToDeath = +(maxHp / effAfterArmor(bossRaw)).toFixed(1);

    const bossTtkSec =
      this.bossKillTimeSec !== null
        ? +(this.bossKillTimeSec - (this.bossStartTimeSec ?? 0)).toFixed(1)
        : null;

    const totalEffSafe = Math.max(1, this.totalEffectiveDamage);
    const sources: SourceDamageStat[] = Array.from(this.sources.values())
      .map((s) => ({
        ...s,
        dps: s.effectiveDamage / dt,
        sharePct: (s.effectiveDamage / totalEffSafe) * 100,
        critRatePct: s.hits > 0 ? (s.crits / s.hits) * 100 : 0,
      }))
      .sort((a, b) => b.effectiveDamage - a.effectiveDamage);

    const overkillPct = this.totalRawDamage > 0 ? (this.totalOverkill / this.totalRawDamage) * 100 : 0;
    const hitCapLossPct = this.totalRawDamage > 0 ? (this.totalHitCapLoss / this.totalRawDamage) * 100 : 0;
    const minHpVal = Number.isFinite(this.minHp) ? Math.max(0, Math.round(this.minHp)) : Math.round(engine.playerHp);
    const minHpPctVal = Math.round(this.minHpPct * 100);

    // 自动平衡红黄灯诊断
    const alerts: BalanceAlert[] = [];
    if (this.died) {
      alerts.push({ level: 'danger', text: `阵亡于 ${this.deathTimeSec?.toFixed(1) ?? '?'}s · 生存不足` });
    } else if (minHpPctVal < 25 && this.elapsedSec > 3) {
      alerts.push({ level: 'warn', text: `濒死警报 · 最低血线 ${minHpPctVal}%` });
    }
    if (expectedBossHitsToDeath < 2.5) {
      alerts.push({ level: 'danger', text: `Boss 承伤过脆 (${expectedBossHitsToDeath} 下致死)` });
    }
    if (bossTtkSec !== null) {
      if (bossTtkSec > 90) {
        alerts.push({ level: 'danger', text: `Boss 刮痧预警 (${bossTtkSec}s > 90s)` });
      } else if (bossTtkSec < 18) {
        alerts.push({ level: 'warn', text: `Boss 偏脆/过快击杀 (${bossTtkSec}s < 18s)` });
      } else {
        alerts.push({ level: 'good', text: `Boss 击杀耗时健康 (${bossTtkSec}s)` });
      }
    }
    if (hitCapLossPct > 22 && this.totalRawDamage > 500) {
      alerts.push({ level: 'warn', text: `单次限伤截断 ${hitCapLossPct.toFixed(0)}% · 偏向多段高频更优` });
    }
    if (sources.length >= 3 && sources[0].sharePct > 55 && this.totalEffectiveDamage > 1000) {
      alerts.push({ level: 'warn', text: `单源霸榜: ${sources[0].label} 占 ${sources[0].sharePct.toFixed(0)}%` });
    }
    if (cfg?.controlMode === 'stationary' && !this.died && this.elapsedSec >= 18 && !cfg.godMode) {
      alerts.push({ level: 'warn', text: '站桩负向对照仍存活 · 存在挂机永动倾向' });
    }
    if (alerts.length === 0 && this.elapsedSec >= 3) {
      alerts.push({ level: 'good', text: '当前输出/生存曲线处于健康区间' });
    }

    return {
      elapsedSec: this.elapsedSec,
      effectiveDps,
      rolling5sDps,
      bossEffectiveDps,
      bossRolling5sDps,
      grossDps,
      totalEffectiveDamage: Math.round(this.totalEffectiveDamage),
      totalBossEffectiveDamage: Math.round(this.totalBossEffectiveDamage),
      totalRawDamage: Math.round(this.totalRawDamage),
      totalOverkill: Math.round(this.totalOverkill),
      totalHitCapLoss: Math.round(this.totalHitCapLoss),
      totalPhaseGateLoss: Math.round(this.totalPhaseGateLoss),
      overkillPct,
      hitCapLossPct,
      totalHits: this.totalHits,
      critRatePct: this.totalHits > 0 ? (this.totalCrits / this.totalHits) * 100 : 0,
      killsTotal: this.killsNormal + this.killsElite + this.killsBoss,
      killsNormal: this.killsNormal,
      killsElite: this.killsElite,
      killsBoss: this.killsBoss,
      hitsTaken: this.hitsTaken,
      hitsDodged: this.hitsDodged,
      hitsShielded: this.hitsShielded,
      totalDamageTaken: Math.round(this.totalDamageTaken),
      incomingDps: this.totalDamageTaken / dt,
      totalHealAttempted: Math.round(this.totalHealAttempted),
      totalHealEffective: Math.round(this.totalHealEffective),
      totalOverheal: Math.round(this.totalOverheal),
      healPerSec: this.totalHealEffective / dt,
      healBySource: { ...this.healBySource },
      maxHp: Math.round(maxHp),
      currentHp: Math.round(engine.playerHp),
      minHp: minHpVal,
      minHpPct: minHpPctVal,
      ehp,
      armorPct: armorPct * 100,
      dodgePct: dodgePct * 100,
      damageTakenMult: dmgTakenMult,
      expectedMobHitsToDeath,
      expectedBossHitsToDeath,
      refMobLabel: refMobDef.name,
      refMobRawDmg: mobRaw,
      refBossLabel: refBossDef.name,
      refBossRawDmg: bossRaw,
      bossMaxHp: this.bossMaxHp,
      bossRemainingHp: this.bossRemainingHp,
      bossRemainingHpPct: this.bossMaxHp > 0 ? Math.round((this.bossRemainingHp / this.bossMaxHp) * 100) : 0,
      bossTtkSec,
      lastHitRaw: this.lastHitRaw,
      lastHitTaken: this.lastHitTaken,
      died: this.died,
      deathTimeSec: this.deathTimeSec,
      sources,
      alerts,
    };
  }
}

/**
 * 智能风筝托管 AI（用于无头自动跑波 & 实机托管观摩）
 * - 自动规避近身怪、敌方弹幕、地面预警圈与场地角落
 * - 在安全距离内围绕首领/最近怪优雅走位，有低血包/金币顺路拾取
 * - 大招冷却完毕自动向敌群密集方向释放
 */
export function computeAutoKiteInput(engine: GameEngine, autoCastSkill = true): InputState {
  const px = engine.playerX;
  const py = engine.playerY;
  let fx = 0;
  let fy = 0;

  // 1. 场地边界软排斥（避免卡墙角被包饺子）
  const margin = 170;
  if (px < margin) fx += ((margin - px) / margin) * 2.4;
  if (px > ARENA_W - margin) fx -= ((px - (ARENA_W - margin)) / margin) * 2.4;
  if (py < margin) fy += ((margin - py) / margin) * 2.4;
  if (py > ARENA_H - margin) fy -= ((py - (ARENA_H - margin)) / margin) * 2.4;

  // 2. 敌方危险排斥 + 适中交战环绕切向力 + 机械猫神护盾塔优先拆塔寻路
  let nearestEnemyDist = Infinity;
  let nearestDx = 1;
  let nearestDy = 0;
  let nearestPylonDist = Infinity;
  let nearestPylonDx = 0;
  let nearestPylonDy = 0;
  let avgRange = 0;
  for (const w of engine.weapons) {
    avgRange += WEAPONS[w.defId]?.range ?? 160;
  }
  const desiredRange = engine.weapons.length > 0 ? Math.max(95, Math.min(260, (avgRange / engine.weapons.length) * 0.72)) : 160;

  for (let i = 0; i < engine.enemies.length; i++) {
    const e = engine.enemies[i];
    if (e.hp <= 0) continue;
    const dx = px - e.x;
    const dy = py - e.y;
    const d = Math.hypot(dx, dy) || 1;
    if (e.bossPylon && d < nearestPylonDist) {
      nearestPylonDist = d;
      nearestPylonDx = -dx / d;
      nearestPylonDy = -dy / d;
    }
    if (d < nearestEnemyDist) {
      nearestEnemyDist = d;
      nearestDx = -dx / d;
      nearestDy = -dy / d;
    }
    const dangerR = e.bossPylon ? 72 : e.isBoss ? 250 : e.isElite ? 195 : 145;
    if (d < dangerR) {
      const weight = ((dangerR - d) / dangerR) * (e.bossPylon ? 0.8 : e.isBoss ? 2.6 : e.isElite ? 2.0 : 1.3);
      fx += (dx / d) * weight;
      fy += (dy / d) * weight;
      // 加入切向绕圈向量，形成流畅风筝轨迹
      fx += (-dy / d) * weight * 0.45;
      fy += (dx / d) * weight * 0.45;
    }
  }

  // 3. 敌方弹幕闪避
  for (let i = 0; i < engine.projectiles.length; i++) {
    const p = engine.projectiles[i];
    if (!p.fromEnemy) continue;
    const dx = px - p.x;
    const dy = py - p.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d < 130) {
      const w = ((130 - d) / 130) * 2.8;
      // 垂直于弹道方向侧闪更聪明
      const pSpd = Math.hypot(p.vx, p.vy) || 1;
      const side = dx * (p.vy / pSpd) - dy * (p.vx / pSpd) >= 0 ? 1 : -1;
      fx += ((dx / d) * 0.65 + (p.vy / pSpd) * side * 0.85) * w;
      fy += ((dy / d) * 0.65 - (p.vx / pSpd) * side * 0.85) * w;
    }
  }

  // 4. 地面预警危险区、Boss 线性斩击带与旋转激光规避（模拟真实玩家看预警走位）
  for (let i = 0; i < engine.hazards.length; i++) {
    const h = engine.hazards[i];
    const dx = px - h.x;
    const dy = py - h.y;
    const d = Math.hypot(dx, dy) || 1;
    const safeR = h.radius + 36;
    if (d < safeR) {
      const w = ((safeR - d) / safeR) * 3.8;
      fx += (dx / d) * w;
      fy += (dy / d) * w;
    }
  }
  for (let i = 0; i < engine.bossLines.length; i++) {
    const l = engine.bossLines[i];
    const ldx = l.x2 - l.x1;
    const ldy = l.y2 - l.y1;
    const lLen2 = ldx * ldx + ldy * ldy;
    if (lLen2 < 16) continue;
    const tProj = Math.max(0, Math.min(1, ((px - l.x1) * ldx + (py - l.y1) * ldy) / lLen2));
    const cx = l.x1 + ldx * tProj;
    const cy = l.y1 + ldy * tProj;
    const dx = px - cx;
    const dy = py - cy;
    const d = Math.hypot(dx, dy);
    const safeR = l.halfWidth + 46;
    if (d < safeR) {
      const nx = d > 1 ? dx / d : -ldy / Math.sqrt(lLen2);
      const ny = d > 1 ? dy / d : ldx / Math.sqrt(lLen2);
      const w = ((safeR - d) / safeR) * 4.5;
      fx += nx * w;
      fy += ny * w;
    }
  }
  for (let i = 0; i < engine.rotatingLasers.length; i++) {
    const lz = engine.rotatingLasers[i];
    for (let k = 0; k < lz.count; k++) {
      const a = lz.angle + (k / lz.count) * Math.PI * 2;
      const rx = Math.cos(a);
      const ry = Math.sin(a);
      const relX = px - lz.x;
      const relY = py - lz.y;
      const along = relX * rx + relY * ry;
      if (along < 0 || along > lz.length) continue;
      const perp = relX * -ry + relY * rx;
      const safeR = 64;
      if (Math.abs(perp) < safeR) {
        const sign = perp >= 0 ? 1 : -1;
        const w = ((safeR - Math.abs(perp)) / safeR) * 4.2;
        fx += -ry * sign * w;
        fy += rx * sign * w;
      }
    }
  }

  // 5. 若存在 Boss 护盾塔则优先向最近护盾塔逼近至武器射程内拆塔；否则常规贴近目标并保持游走
  if (nearestPylonDist < Infinity && nearestPylonDist > Math.min(desiredRange, 135)) {
    fx += nearestPylonDx * 1.65;
    fy += nearestPylonDy * 1.65;
  } else if (nearestEnemyDist > desiredRange + 60 && nearestEnemyDist < 1200) {
    fx += nearestDx * 0.85;
    fy += nearestDy * 0.85;
  } else if (nearestEnemyDist < Infinity) {
    // 温和顺时针游走防触发防挂机惩罚
    const cx = ARENA_W / 2 - px;
    const cy = ARENA_H / 2 - py;
    const cd = Math.hypot(cx, cy) || 1;
    fx += (-cy / cd) * 0.55 + (cx / cd) * 0.15;
    fy += (cx / cd) * 0.55 + (cy / cd) * 0.15;
  }

  for (let i = 0; i < engine.pickups.length; i++) {
    const pk = engine.pickups[i];
    if (pk.kind !== 'heal' && pk.kind !== 'gold') continue;
    if (pk.kind === 'heal' && engine.playerHp >= engine.stats.maxHp * 0.92) continue;
    const dx = pk.x - px;
    const dy = pk.y - py;
    const d = Math.hypot(dx, dy) || 1;
    if (d < 220) {
      const w = pk.kind === 'heal' ? 1.2 : 0.3;
      fx += (dx / d) * w;
      fy += (dy / d) * w;
    }
  }

  const len = Math.hypot(fx, fy);
  const moveInput: InputState =
    len < 0.08
      ? { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false }
      : { moveX: fx / len, moveY: fy / len, aimWorldX: null, aimWorldY: null, manualAim: false };

  // 6. 自动放大招
  if (autoCastSkill && engine.dashCooldown <= 0 && nearestEnemyDist < 420) {
    engine.triggerActiveSkill({
      moveX: nearestDx,
      moveY: nearestDy,
      aimWorldX: null,
      aimWorldY: null,
      manualAim: false,
    });
  }

  return moveInput;
}

/**
 * 将完整 SimBuildConfig 精准注入真实 GameEngine（含英雄、天赋、熟练度、6把武器与超限、道具、祝福/圣遗物、持有金币、任意跳波或木桩）
 */
export function applySimBuildToEngine(engine: GameEngine, cfg: SimBuildConfig): void {
  const safeChapterId: ChapterId = cfg.chapterId in CHAPTERS ? cfg.chapterId : 'bamboo';
  const safeSeed = Number.isFinite(cfg.seed) ? Math.floor(cfg.seed) : 17;
  const safeWaveNum = Number.isFinite(cfg.waveNumber) ? Math.max(1, Math.floor(cfg.waveNumber)) : 1;
  // 实机与无头统一接入固定种子 RNG，确保同配置+同种子+同操作可确定性复现
  engine.setRng(createSeededRng(safeSeed + safeWaveNum * 97));
  const hero = HEROES[cfg.heroId] ?? HEROES.star_cat;
  const talents = resolveTalentPreset(cfg.talentPreset);
  const safeMastery = Number.isFinite(cfg.masteryLevel) ? Math.max(1, Math.min(5, Math.floor(cfg.masteryLevel))) : 1;
  const masteryMap: Record<string, number> = {};
  for (const id of Object.keys(WEAPONS)) {
    masteryMap[id] = safeMastery;
  }

  engine.startNewRun(hero.id, hero.defaultSkinId, talents, {
    chapterId: safeChapterId,
    endless: Boolean(cfg.endless),
    weaponMastery: masteryMap,
  });

  // 替换为玩家自由搭配的武器列表（保留每把武器精确阶数与超限等级；越界自由实验仅做提示，运行时防 T5/非法 ID 崩溃）
  engine.weapons = [];
  const slots = Array.isArray(cfg.weapons) ? cfg.weapons.slice(0, 6) : [];
  for (const slot of slots) {
    if (!slot || !WEAPONS[slot.defId]) continue;
    const safeTier = Math.max(1, Math.min(4, Math.floor(Number.isFinite(slot.tier) ? slot.tier : 1))) as WeaponTier;
    const safeOc = Number.isFinite(slot.overclock) ? Math.max(0, Math.floor(slot.overclock)) : 0;
    engine.addOrMergeWeapon(slot.defId, safeTier, false, false);
    const added = engine.weapons[engine.weapons.length - 1];
    if (added) {
      added.overclockLevel = cfg.endless && added.tier >= 4 ? safeOc : 0;
    }
  }

  // 注入自由搭配的商店模组
  if (cfg.items && typeof cfg.items === 'object') {
    for (const [itemId, rawCount] of Object.entries(cfg.items)) {
      if (!VALID_ITEM_IDS.has(itemId) || !Number.isFinite(rawCount)) continue;
      const count = Math.max(0, Math.floor(rawCount));
      for (let i = 0; i < count; i++) {
        engine.grantItemForSim(itemId);
      }
    }
  }

  // 注入自由搭配的祝福与无尽圣遗物
  if (cfg.blessings && typeof cfg.blessings === 'object') {
    for (const [bId, rawCount] of Object.entries(cfg.blessings)) {
      if (!Number.isFinite(rawCount)) continue;
      const count = Math.max(0, Math.floor(rawCount));
      for (let i = 0; i < count; i++) {
        engine.grantBlessingForSim(bId);
      }
    }
  }

  // 设置持有金币并同步黄金壁垒
  engine.setGoldForSim(Number.isFinite(cfg.heldGold) ? Math.max(0, Math.floor(cfg.heldGold)) : 0);

  const clampedWave = cfg.endless
    ? safeWaveNum
    : Math.max(1, Math.min(CHAPTERS[safeChapterId].waves.length, safeWaveNum));

  // 精确还原进入第 N 层时的历史击杀 Boss 次数（每 5 层 1 只 Boss）
  engine.endlessBossKills = cfg.endless ? Math.floor((clampedWave - 1) / 5) : 0;
  engine.sandboxMode = cfg.scenario !== 'wave';
  engine.startWave(clampedWave - 1);
  engine.playerHp = engine.stats.maxHp;
  engine.playerShieldCharges = engine.stats.phaseShieldMax;
  engine.elapsedSec = 0;

  // 若为受控木桩场景，清场并布放标准木桩（单体 Boss / 10 群怪环 / 5 直线穿透桩）
  if (cfg.scenario !== 'wave') {
    engine.enemies = [];
    engine.projectiles = [];
    engine.pickups = [];
    engine.hazards = [];
    engine.bossLines = [];
    const cx = ARENA_W / 2;
    const cy = ARENA_H / 2;
    engine.playerX = cx;
    engine.playerY = cy;
    if (cfg.scenario === 'dummy_boss') {
      const dummy = engine.spawnEnemyAt('boss_catgod', cx + 145, cy, false);
      dummy.isBoss = true;
      dummy.maxHp = 10_000_000;
      dummy.hp = 10_000_000;
      dummy.bossPhase = 3; // 跳过锁血门槛，纯测单体 DPS
      dummy.speed = 0;
      dummy.damage = 0;
      dummy.aiTimer = 99999;
    } else if (cfg.scenario === 'dummy_horde') {
      const n = 10;
      for (let i = 0; i < n; i++) {
        const ang = (i / n) * Math.PI * 2;
        const rad = 115 + (i % 2) * 32;
        const d = engine.spawnEnemyAt('samurai', cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad, false);
        d.maxHp = 2_000_000;
        d.hp = 2_000_000;
        d.speed = 0;
        d.damage = 0;
        d.aiTimer = 99999;
      }
    } else if (cfg.scenario === 'dummy_line') {
      for (let i = 0; i < 5; i++) {
        const d = engine.spawnEnemyAt('golem', cx + 95 + i * 54, cy, false);
        d.maxHp = 2_000_000;
        d.hp = 2_000_000;
        d.speed = 0;
        d.damage = 0;
        d.aiTimer = 99999;
      }
    }
  }
}

/**
 * 无头极速模拟单波（或 20s 木桩基准），固定 60Hz 步进，返回完整战斗账本
 */
export function runHeadlessWaveSim(cfg: SimBuildConfig, maxSec = 160): WaveSimResult {
  const rng = createSeededRng(cfg.seed + cfg.waveNumber * 97);
  const engine = new GameEngine(rng);
  const ledger = new CombatLedger();

  applySimBuildToEngine(engine, cfg);
  const startGold = engine.gold;
  const spec = getWaveSpecForRun(cfg.chapterId, engine.waveIndex, cfg.endless);
  const spawnedBoss = engine.enemies.find((e) => e.isBoss);
  const resolvedBossKind = spawnedBoss?.kind ?? spec.bossKind ?? spec.bossPool?.[0];
  const bossName = resolvedBossKind ? ENEMIES[resolvedBossKind]?.name ?? resolvedBossKind : null;
  const waveType = resolvedBossKind ? (spec.isMidBoss ? '中段Boss' : 'Boss') : spec.isHorde ? '狂潮' : spec.hasElite ? '精英' : '常规';

  ledger.reset(engine.stats.maxHp);
  engine.onCombatTelemetry = (ev) => ledger.record(ev);

  const dt = 1 / 60;
  const simLimit = cfg.scenario === 'wave' ? maxSec : Math.min(maxSec, 20);
  const maxSteps = Math.ceil(simLimit * 60);
  let cleared = false;
  let timedOut = false;

  for (let stepIdx = 0; stepIdx < maxSteps; stepIdx++) {
    // 模拟过程中若捡到精英宝箱弹出三选一，自动关闭不卡死模拟器
    if (engine.phase === 'blessing') {
      if (engine.pendingBlessings.length > 0) {
        engine.chooseBlessing(engine.pendingBlessings[0].id);
      } else {
        engine.phase = 'combat';
      }
    }
    if (engine.phase !== 'combat') {
      cleared = engine.phase === 'shop' || engine.phase === 'victory';
      break;
    }

    const input: InputState =
      cfg.controlMode === 'stationary'
        ? { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false }
        : computeAutoKiteInput(engine, true);

    engine.step(dt, input);

    // 真实波次 + 无敌观摩模式：保持不死但照常记录受击
    if (cfg.godMode && cfg.scenario === 'wave' && engine.playerHp <= 0) {
      engine.playerHp = Math.max(1, engine.stats.maxHp);
      engine.phase = 'combat';
    }

    ledger.advanceTime(dt, engine);

    const postPhase = engine.phase as GamePhase;
    if (postPhase === 'defeat') {
      cleared = false;
      break;
    }
    if (postPhase === 'shop' || postPhase === 'victory') {
      cleared = true;
      break;
    }
    if (stepIdx === maxSteps - 1) {
      if (cfg.scenario !== 'wave') {
        cleared = true;
      } else {
        timedOut = true;
      }
    }
  }

  return {
    waveNumber: engine.waveIndex + 1,
    waveTitle: spec.title,
    waveType: cfg.scenario === 'wave' ? waveType : '木桩',
    bossName: cfg.scenario === 'wave' ? bossName : cfg.scenario === 'dummy_boss' ? 'Boss 木桩' : '群怪木桩',
    cleared,
    timedOut,
    durationSec: +ledger.elapsedSec.toFixed(1),
    goldEarned: Math.max(0, engine.gold - startGold),
    snapshot: ledger.getSnapshot(engine, cfg),
  };
}

/**
 * 无头多波段无尽压力扫描（例如一口气扫 W15 → W60 每 5 波），快速绘制强度曲线与卡关层数
 */
export function runEndlessSweepSim(
  baseCfg: SimBuildConfig,
  waveNumbers: number[],
  maxSecPerWave = 140,
): EndlessSweepResult {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const rows: WaveSimResult[] = [];
  let highestClearedWave = 0;
  let firstFailedWave: number | null = null;
  let dpsSum = 0;
  let maxBossTtkSec: number | null = null;

  for (const w of waveNumbers) {
    const waveCfg: SimBuildConfig = {
      ...cloneBuildConfig(baseCfg),
      scenario: 'wave',
      endless: true,
      waveNumber: w,
    };
    const res = runHeadlessWaveSim(waveCfg, maxSecPerWave);
    rows.push(res);
    dpsSum += res.snapshot.effectiveDps;
    if (res.cleared && !res.snapshot.died) {
      if (w > highestClearedWave) highestClearedWave = w;
    } else if (firstFailedWave === null) {
      firstFailedWave = w;
    }
    if (res.snapshot.bossTtkSec !== null) {
      maxBossTtkSec = maxBossTtkSec === null ? res.snapshot.bossTtkSec : Math.max(maxBossTtkSec, res.snapshot.bossTtkSec);
    }
  }

  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return {
    buildName: baseCfg.name,
    modeLabel: '无尽模式',
    heroId: baseCfg.heroId,
    controlMode: baseCfg.controlMode,
    godMode: baseCfg.godMode,
    rows,
    highestClearedWave,
    firstFailedWave,
    avgEffectiveDps: rows.length > 0 ? dpsSum / rows.length : 0,
    maxBossTtkSec,
    elapsedComputeMs: +(t1 - t0).toFixed(1),
  };
}

/**
 * 普通章节全波段扫描（自动适配 CHAPTERS 中所有已配置与未来新增章节的全部波次）
 */
export function runChapterSweepSim(baseCfg: SimBuildConfig, maxSecPerWave = 140): EndlessSweepResult {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const ch = CHAPTERS[baseCfg.chapterId] ?? CHAPTERS.bamboo;
  const rows: WaveSimResult[] = [];
  let highestClearedWave = 0;
  let firstFailedWave: number | null = null;
  let dpsSum = 0;
  let maxBossTtkSec: number | null = null;

  for (let w = 1; w <= ch.waves.length; w++) {
    const waveCfg: SimBuildConfig = {
      ...cloneBuildConfig(baseCfg),
      scenario: 'wave',
      endless: false,
      waveNumber: w,
    };
    const res = runHeadlessWaveSim(waveCfg, maxSecPerWave);
    rows.push(res);
    dpsSum += res.snapshot.effectiveDps;
    if (res.cleared && !res.snapshot.died) {
      if (w > highestClearedWave) highestClearedWave = w;
    } else if (firstFailedWave === null) {
      firstFailedWave = w;
    }
    if (res.snapshot.bossTtkSec !== null) {
      maxBossTtkSec = maxBossTtkSec === null ? res.snapshot.bossTtkSec : Math.max(maxBossTtkSec, res.snapshot.bossTtkSec);
    }
  }

  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return {
    buildName: baseCfg.name,
    modeLabel: `${ch.code} ${ch.name}`,
    heroId: baseCfg.heroId,
    controlMode: baseCfg.controlMode,
    godMode: baseCfg.godMode,
    rows,
    highestClearedWave,
    firstFailedWave,
    avgEffectiveDps: rows.length > 0 ? dpsSum / rows.length : 0,
    maxBossTtkSec,
    elapsedComputeMs: +(t1 - t0).toFixed(1),
  };
}

export function diffSnapshots(base: TelemetrySnapshot, curr: TelemetrySnapshot): BuildDiffSummary {
  const pct = (a: number, b: number) => (a > 0.01 ? ((b - a) / a) * 100 : 0);
  return {
    effectiveDpsDeltaPct: pct(base.effectiveDps, curr.effectiveDps),
    rollingDpsDeltaPct: pct(base.rolling5sDps, curr.rolling5sDps),
    ehpDeltaPct: pct(base.ehp, curr.ehp),
    bossTtkDeltaSec:
      base.bossTtkSec !== null && curr.bossTtkSec !== null ? +(curr.bossTtkSec - base.bossTtkSec).toFixed(1) : null,
    minHpPctDelta: curr.minHpPct - base.minHpPct,
    hitCapLossPctDelta: curr.hitCapLossPct - base.hitCapLossPct,
  };
}

/** 导出便于贴入文档/群聊的 Markdown 数值测试报告 */
export function formatSweepReportMarkdown(sweep: EndlessSweepResult, cfg: SimBuildConfig): string {
  const heroName = HEROES[cfg.heroId]?.name ?? cfg.heroId;
  const wList = cfg.weapons
    .map((w) => `${WEAPONS[w.defId]?.name ?? w.defId} T${w.tier}${w.overclock > 0 ? `+${w.overclock}` : ''}`)
    .join(' / ');
  const lines: string[] = [
    `### 《猫刃突围》数值模拟报告 · ${sweep.buildName}`,
    `- **英雄**: ${heroName} | **培养**: ${cfg.talentPreset} / 熟练度 Lv.${cfg.masteryLevel} | **控制**: ${cfg.controlMode} | **无敌**: ${cfg.godMode ? '开' : '关'} | **种子**: ${cfg.seed}`,
    `- **武器**: ${wList || '无'}`,
    `- **汇总**: 最高通关 **W${sweep.highestClearedWave}** · 首次失败 **${sweep.firstFailedWave ? `W${sweep.firstFailedWave}` : '无'}** · 平均有效 DPS **${Math.round(sweep.avgEffectiveDps).toLocaleString()}** · 模拟耗时 ${sweep.elapsedComputeMs}ms`,
    '',
    '| 波次 | 类型 | 结果 | 耗时 | 有效 DPS | Boss TTK | 最低血线 | 限伤损失 | 诊断 |',
    '| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |',
  ];
  for (const r of sweep.rows) {
    const s = r.snapshot;
    const status = r.cleared ? '✅ 过关' : r.timedOut ? '⏱ 超时' : '💀 阵亡';
    const alertText = s.alerts.map((a) => a.text).join('；');
    lines.push(
      `| W${r.waveNumber} | ${r.waveType} | ${status} | ${r.durationSec}s | ${Math.round(s.effectiveDps).toLocaleString()} | ${s.bossTtkSec !== null ? `${s.bossTtkSec}s` : '—'} | ${s.minHpPct}% | ${s.hitCapLossPct.toFixed(0)}% | ${alertText} |`,
    );
  }
  return lines.join('\n');
}

export function getAllSimCatalogMeta() {
  return {
    items: ITEMS,
    blessings: BLESSINGS,
    relics: ENDLESS_APEX_BLESSINGS,
  };
}

/** 连续成长模拟中的启发式选祝福策略（支持「禁星核对照」与「无狂契/1层/3层狂契分组」） */
function pickBestBlessingForContinuousSim(
  engine: GameEngine,
  strategy: ContinuousStrategyId,
  maxPactStacks = 3,
): string | null {
  if (engine.pendingBlessings.length === 0) return null;
  const forbidStarCore = strategy === 'no_star_core';
  const currentPactStacks = engine.getBlessingStackCount('endless_blood_oath');
  const armorPct = engine.getEffectiveArmorReductionPct();
  const dodgePct = engine.getEffectiveDodgeChance();

  const scoreBlessing = (id: string): number => {
    if (forbidStarCore && id === 'endless_blood_core') return -10_000;
    if (id === 'endless_blood_oath' && currentPactStacks >= maxPactStacks) return -10_000;
    if (id === 'endless_blood_core') return 120;
    if (id === 'endless_phase_shield') return 110;
    if (id === 'endless_armor_pierce') return 105;
    if (id === 'endless_gold_bastion') return 95;
    if (id === 'endless_blood_oath') return engine.stats.maxHp >= 500 ? 82 : 45;
    if (id === 'blessing_overdrive') return 74;
    if (id === 'blessing_pierce') return 72;
    if (id === 'blessing_burn') return 70;
    if (id === 'blessing_echo') return 64;
    if (id === 'blessing_vamp') return engine.stats.lifesteal < 10 ? 68 : 42;
    if (id === 'blessing_titan') return armorPct < 0.72 ? 66 : 56;
    if (id === 'blessing_aegis') return dodgePct < 0.52 ? 62 : armorPct < 0.72 ? 48 : 28;
    if (id === 'blessing_greed') return 50;
    return 40;
  };

  let best = engine.pendingBlessings[0];
  let bestScore = scoreBlessing(best.id);
  for (let i = 1; i < engine.pendingBlessings.length; i++) {
    const cand = engine.pendingBlessings[i];
    const sc = scoreBlessing(cand.id);
    if (sc > bestScore) {
      best = cand;
      bestScore = sc;
    }
  }
  return best.id;
}

/** 连续成长模拟中的启发式商店购买策略（严格走正式 buyShopOffer / rerollShopWithGold / 合并 / 超限规则） */
function runHeuristicShopPhase(engine: GameEngine): void {
  if (engine.phase !== 'shop') return;
  const maxPasses = 5;
  for (let pass = 0; pass < maxPasses; pass++) {
    let boughtAny = false;
    while (true) {
      const candidates = engine.shopOffers.filter((o) => !o.sold && engine.canBuyOffer(o));
      if (candidates.length === 0) break;

      const armorPct = engine.getEffectiveArmorReductionPct();
      const dodgePct = engine.getEffectiveDodgeChance();
      const scoreOffer = (o: (typeof candidates)[number]): number => {
        if (o.kind === 'weapon') {
          if (o.isOverclock) {
            return 135 - o.price * 0.015;
          }
          const tier = o.tier ?? 1;
          const canMerge = tier < 4 && engine.weapons.some((w) => w.defId === o.defId && w.tier === tier);
          if (canMerge) return 150 + tier * 20;
          if (engine.weapons.length < 6) return 140 + tier * 15;
          return -100;
        }
        const item = ITEMS.find((it) => it.id === o.defId);
        if (!item) return 0;
        const e = item.effects;
        let sc = 0;
        if (e.damagePct) sc += e.damagePct * 320;
        if (e.attackSpeedPct) sc += e.attackSpeedPct * 290;
        if (e.maxHp) sc += e.maxHp * (engine.stats.hpToDamageRatio > 0 ? 1.4 : 0.85);
        if (e.critPct) sc += e.critPct * 260;
        if (e.lifesteal) sc += e.lifesteal * (engine.stats.lifesteal < 10 ? 16 : 5);
        if (e.armor) sc += e.armor * (armorPct < 0.72 ? 12 : 3);
        if (e.dodgePct) sc += e.dodgePct * (dodgePct < 0.52 ? 220 : 10);
        if (e.skillCdPct) sc += e.skillCdPct * 180;
        if (e.goldBonusPct) sc += e.goldBonusPct * (engine.waveIndex < 25 ? 200 : 70);
        if (e.waveBonusGold) sc += e.waveBonusGold * (engine.waveIndex < 30 ? 2.4 : 0.6);
        if (e.bonusPierce) sc += e.bonusPierce * 28;
        if (e.moveSpeedPct) sc += e.moveSpeedPct * (engine.stats.moveSpeed < 340 ? 90 : 15);
        return sc - o.price * 0.012;
      };

      candidates.sort((a, b) => scoreOffer(b) - scoreOffer(a));
      const best = candidates[0];
      if (!best || scoreOffer(best) <= 8) break;
      const res = engine.buyShopOffer(best.offerId);
      if (res === 'failed') break;
      boughtAny = true;
    }

    // 资金充裕且还能免费/金币刷新时，继续寻找合并/超限/高价值模组
    if (engine.canGoldRerollShop() && engine.gold >= engine.shopRerollCost + engine.getInflatedShopPrice(16)) {
      if (!engine.rerollShop(false)) break;
    } else if (!boughtAny) {
      break;
    } else {
      break;
    }
  }
}

/**
 * 🚀 真实连续成长模拟（从第 1 波合法初始武器与金币出发，完整串联真实战斗、掉落、祝福、黑市购物/合成/超限，无无敌、无复活、无外挂送装）
 * - 支持三种对照策略：
 *   - balanced：标准自动风筝 + 全池构筑
 *   - no_star_core：标准自动风筝 + 禁拿「星核铸体」对照路线
 *   - afk_after_w30：W1~W30 正常风筝发育，W31 起停止移动与主动技能（保留购物与选祝福），校验后期操作压力！
 */
export function runContinuousProgressionSim(opts: {
  heroId: HeroId;
  chapterId?: ChapterId;
  endless?: boolean;
  talentPreset?: TalentPresetId;
  masteryLevel?: 1 | 2 | 3 | 4 | 5;
  seed?: number;
  targetWave?: number;
  strategy?: ContinuousStrategyId;
  maxPactStacks?: 0 | 1 | 2 | 3;
  mistakeProbeWaves?: number[];
  maxSecPerWave?: number;
}): ContinuousRunResult {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const heroId = opts.heroId;
  const hero = HEROES[heroId] ?? HEROES.star_cat;
  const chapterId = opts.chapterId ?? 'bamboo';
  const endless = opts.endless ?? true;
  const talentPreset = opts.talentPreset ?? 'max';
  const masteryLevel = opts.masteryLevel ?? 5;
  const seed = opts.seed ?? 17;
  const targetWave = endless ? Math.max(1, opts.targetWave ?? 100) : CHAPTERS[chapterId].waves.length;
  const strategy = opts.strategy ?? 'balanced';
  const maxPactStacks = opts.maxPactStacks ?? 3;
  const mistakeProbeSet = new Set(opts.mistakeProbeWaves ?? []);
  const maxSecPerWave = opts.maxSecPerWave ?? 240;

  const baseLabel =
    strategy === 'no_star_core'
      ? '禁星核路线对照'
      : strategy === 'afk_after_w30'
        ? 'W31+ 站桩负向对照（不移动/不大招）'
        : '标准连续成长（风筝+大招）';
  const strategyLabel = maxPactStacks < 3 ? `${baseLabel} · 狂契上限 ${maxPactStacks}` : baseLabel;

  const engine = new GameEngine(createSeededRng(seed));
  const talents = resolveTalentPreset(talentPreset);
  const masteryMap: Record<string, number> = {};
  for (const id of Object.keys(WEAPONS)) {
    masteryMap[id] = masteryLevel;
  }

  engine.startNewRun(heroId, hero.defaultSkinId, talents, {
    chapterId,
    endless,
    weaponMastery: masteryMap,
  });

  const dt = 1 / 60;
  const milestoneWaves = new Set([15, 20, 30, 50, 75, 100, 125, targetWave]);
  const milestones: ContinuousMilestoneRow[] = [];
  const bossFights: BossFightDetail[] = [];
  const mistakeProbes: MistakeProbeResult[] = [];
  const grossGoldHistory: number[] = [];

  let highestClearedWave = 0;
  let diedAtWave: number | null = null;
  let timedOutAtWave: number | null = null;
  let deathReason: string | null = null;
  let totalCombatSec = 0;
  let zeroDamageWavesAfter30 = 0;
  let totalWavesAfter30 = 0;
  let maxBossTtkSec: number | null = null;
  let maxBossTtkWave: number | null = null;
  let bossTtkSum = 0;
  let totalBossFights = 0;
  let bossSlowOver90Count = 0;

  for (let waveNum = 1; waveNum <= targetWave; waveNum++) {
    const spec = getWaveSpecForRun(chapterId, engine.waveIndex, endless);
    const goldBeforeWave = engine.gold;
    const entryHp = Math.round(engine.playerHp);
    const entryMaxHp = Math.round(engine.stats.maxHp);
    const entryArmor = Math.round(engine.stats.armor);
    const entryArmorPct = +(engine.getEffectiveArmorReductionPct() * 100).toFixed(1);
    const entryT4Count = engine.weapons.filter((w) => w.tier >= 4).length;
    const entryAvgOc =
      engine.weapons.length > 0
        ? +(engine.weapons.reduce((s, w) => s + w.overclockLevel, 0) / engine.weapons.length).toFixed(2)
        : 0;
    const entryItemCount = engine.ownedItems.length;
    const entryBlessingCount = engine.ownedBlessings.length;

    let hpTakenThisWave = 0;
    let lastHitRaw = 0;
    let lastHitTaken = 0;
    let bossKillSec: number | null = null;
    let bossStartSec: number | null = null;
    let pylonActiveSec = 0;
    let bossInvulnSec = 0;
    let bossPhase2Sec = 0;
    let bossPhase3Sec = 0;
    let waveElapsed = 0;
    let activeMistakeProbe: MistakeProbeResult | null = null;
    let mistakeInjectedAt: number | null = null;

    const activeBossInit = engine.getActiveBoss();
    const bossKindInit = activeBossInit?.kind ?? spec.bossKind ?? null;
    const bossName = activeBossInit
      ? ENEMIES[activeBossInit.kind]?.name ?? activeBossInit.kind
      : spec.bossKind
        ? ENEMIES[spec.bossKind]?.name ?? spec.bossKind
        : null;
    const bossHpInit = activeBossInit ? activeBossInit.maxHp : 0;
    const bossDmgInit = activeBossInit ? activeBossInit.damage : 0;

    engine.onCombatTelemetry = (ev) => {
      if (ev.kind === 'player_hit' && !ev.dodged && !ev.shielded) {
        hpTakenThisWave += ev.taken;
        lastHitRaw = ev.raw;
        lastHitTaken = ev.taken;
      } else if (ev.kind === 'kill' && ev.targetRole === 'boss' && bossKillSec === null) {
        bossKillSec = waveElapsed;
      }
    };

    const isAfkWave = strategy === 'afk_after_w30' && waveNum >= 31;
    const maxSteps = Math.ceil(maxSecPerWave * 60);
    let waveCleared = false;
    let waveTimedOut = false;

    for (let stepIdx = 0; stepIdx < maxSteps; stepIdx++) {
      if (engine.phase === 'blessing') {
        const pickId = pickBestBlessingForContinuousSim(engine, strategy, maxPactStacks);
        if (pickId) engine.chooseBlessing(pickId);
        else engine.phase = 'combat';
      }
      if (engine.phase === 'shop' || engine.phase === 'victory') {
        waveCleared = true;
        break;
      }
      if (engine.phase === 'defeat') {
        waveCleared = false;
        break;
      }

      const curBoss = engine.getActiveBoss();
      if (bossStartSec === null && curBoss) {
        bossStartSec = waveElapsed;
      }
      if (curBoss) {
        if (engine.hasActiveBossPylon()) pylonActiveSec += dt;
        if ((curBoss.phaseTransitionTimer && curBoss.phaseTransitionTimer > 0) || (curBoss.bossIntroTimer && curBoss.bossIntroTimer > 0)) {
          bossInvulnSec += dt;
        }
        if (curBoss.bossPhase === 2) bossPhase2Sec += dt;
        else if (curBoss.bossPhase === 3) bossPhase3Sec += dt;
      }

      // 单次失误受击与恢复探针：复用正式受击链 applyControlledPlayerHitForSim（显式剥除护盾+强制未闪避，保留完整取整、0.72s 受击无敌帧、遥测与阵亡判定）
      if (mistakeProbeSet.has(waveNum) && activeMistakeProbe === null && waveElapsed >= 4.0) {
        const probeTarget = curBoss ?? engine.enemies.reduce((best, e) => (!best || e.damage > best.damage ? e : best), null as (typeof engine.enemies)[number] | null);
        if (probeTarget) {
          const armorPctRaw = engine.getEffectiveArmorReductionPct();
          const dmgMult = engine.stats.damageTakenMult;
          const rawDmg = Math.round(probeTarget.damage);
          const preHitHp = Math.round(engine.playerHp);
          const hitRes = engine.applyControlledPlayerHitForSim(rawDmg, {
            bypassShield: true,
            bypassDodge: true,
            bypassInvuln: true,
          });
          const survivedHit = !hitRes.died && engine.playerHp > 0;
          activeMistakeProbe = {
            wave: waveNum,
            preHitHp,
            maxHp: Math.round(engine.stats.maxHp),
            armorPct: +(armorPctRaw * 100).toFixed(1),
            damageTakenMult: +dmgMult.toFixed(3),
            pactStacks: engine.getBlessingStackCount('endless_blood_oath'),
            rawDmg,
            actualHitDmg: hitRes.taken,
            survivedHit,
            hpAfterHit: Math.round(engine.playerHp),
            hpAfter15Sec: Math.round(engine.playerHp),
            recoveredTo80Pct: false,
            clearedWaveAfterMistake: false,
          };
          mistakeInjectedAt = waveElapsed;
          if (!survivedHit) {
            waveCleared = false;
            break;
          }
        }
      }

      const input: InputState = isAfkWave
        ? { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false }
        : computeAutoKiteInput(engine, true);

      engine.step(dt, input);
      waveElapsed += dt;

      if (activeMistakeProbe && mistakeInjectedAt !== null && waveElapsed - mistakeInjectedAt <= 15.05) {
        activeMistakeProbe.hpAfter15Sec = Math.round(engine.playerHp);
        if (engine.playerHp >= engine.stats.maxHp * 0.8) {
          activeMistakeProbe.recoveredTo80Pct = true;
        }
      }

      if (engine.phase === 'blessing' && engine.blessingReturnPhase === 'combat') {
        const pickId = pickBestBlessingForContinuousSim(engine, strategy, maxPactStacks);
        if (pickId) engine.chooseBlessing(pickId);
      }

      const postPhase = engine.phase as GamePhase;
      if (postPhase === 'defeat') {
        waveCleared = false;
        break;
      }
      if (postPhase === 'shop' || postPhase === 'victory' || (postPhase === 'blessing' && engine.blessingReturnPhase === 'shop')) {
        // 波末宝箱/Boss 祝福选择
        while (engine.phase === 'blessing') {
          const pickId = pickBestBlessingForContinuousSim(engine, strategy, maxPactStacks);
          if (pickId) engine.chooseBlessing(pickId);
          else break;
        }
        waveCleared = true;
        break;
      }
      if (stepIdx === maxSteps - 1) {
        waveTimedOut = true;
      }
    }

    if (activeMistakeProbe) {
      activeMistakeProbe.clearedWaveAfterMistake = waveCleared;
      mistakeProbes.push(activeMistakeProbe);
    }

    totalCombatSec += waveElapsed;
    const waveGrossGold = Math.max(0, engine.gold - goldBeforeWave);
    grossGoldHistory.push(waveGrossGold);
    const recent10 = grossGoldHistory.slice(-10);
    const recent10AvgGrossGold = Math.round(recent10.reduce((s, v) => s + v, 0) / Math.max(1, recent10.length));

    const bossTtkSec = bossKillSec !== null ? +(bossKillSec - (bossStartSec ?? 0)).toFixed(2) : null;
    if (bossTtkSec !== null) {
      totalBossFights += 1;
      bossTtkSum += bossTtkSec;
      if (bossTtkSec > 90) bossSlowOver90Count += 1;
      if (maxBossTtkSec === null || bossTtkSec > maxBossTtkSec) {
        maxBossTtkSec = bossTtkSec;
        maxBossTtkWave = waveNum;
      }
      bossFights.push({
        wave: waveNum,
        bossKind: bossKindInit ?? 'unknown',
        bossName: bossName ?? 'Boss',
        bossHp: Math.round(bossHpInit),
        bossDmg: Math.round(bossDmgInit),
        ttkSec: bossTtkSec,
        pylonActiveSec: +pylonActiveSec.toFixed(1),
        invulnSec: +bossInvulnSec.toFixed(1),
        phase2Sec: +bossPhase2Sec.toFixed(1),
        phase3Sec: +bossPhase3Sec.toFixed(1),
        playerMaxHp: Math.round(engine.stats.maxHp),
        playerArmorPct: +(engine.getEffectiveArmorReductionPct() * 100).toFixed(1),
        playerMoveSpeed: Math.round(engine.getEffectiveMoveSpeed()),
        damageTakenMult: +engine.stats.damageTakenMult.toFixed(3),
        pactStacks: engine.getBlessingStackCount('endless_blood_oath'),
      });
    }

    if (waveNum >= 31 && waveCleared) {
      totalWavesAfter30 += 1;
      if (hpTakenThisWave === 0) zeroDamageWavesAfter30 += 1;
    }

    if (milestoneWaves.has(waveNum) || !waveCleared) {
      milestones.push({
        wave: waveNum,
        hp: entryHp,
        maxHp: entryMaxHp,
        armor: entryArmor,
        armorPct: entryArmorPct,
        t4Count: entryT4Count,
        avgOverclock: entryAvgOc,
        itemCount: entryItemCount,
        blessingCount: entryBlessingCount,
        bossName,
        bossHp: bossHpInit,
        bossDmg: bossDmgInit,
        bossTtkSec,
        recent10AvgGrossGold,
        hpTakenThisWave: Math.round(hpTakenThisWave),
      });
    }

    if (!waveCleared) {
      if (waveTimedOut) {
        timedOutAtWave = waveNum;
        deathReason = `W${waveNum} 超时（>${maxSecPerWave}s 未击杀）`;
      } else {
        diedAtWave = waveNum;
        deathReason = `W${waveNum} 阵亡于 ${waveElapsed.toFixed(1)}s（致命一击 -${lastHitTaken}，税前 ${lastHitRaw}）`;
      }
      break;
    }

    highestClearedWave = waveNum;
    if (waveNum >= targetWave || engine.phase === 'victory') break;

    // 正式黑市购物 -> 进入下一波
    runHeuristicShopPhase(engine);
    engine.enterNextWaveFromShop();
  }

  engine.onCombatTelemetry = undefined;
  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const finalT4Count = engine.weapons.filter((w) => w.tier >= 4).length;
  const finalAvgOverclock =
    engine.weapons.length > 0
      ? +(engine.weapons.reduce((s, w) => s + w.overclockLevel, 0) / engine.weapons.length).toFixed(2)
      : 0;

  return {
    strategy,
    strategyLabel,
    maxPactStacks,
    heroId,
    heroName: hero.name,
    chapterId,
    endless,
    talentPreset,
    masteryLevel,
    seed,
    targetWave,
    highestClearedWave,
    diedAtWave,
    timedOutAtWave,
    deathReason,
    totalCombatSec: +totalCombatSec.toFixed(1),
    zeroDamageWavesAfter30,
    totalWavesAfter30,
    maxBossTtkSec,
    maxBossTtkWave,
    avgBossTtkSec: totalBossFights > 0 ? +(bossTtkSum / totalBossFights).toFixed(1) : null,
    bossSlowOver90Count,
    totalBossFights,
    finalMaxHp: Math.round(engine.stats.maxHp),
    finalArmor: Math.round(engine.stats.armor),
    finalMoveSpeed: Math.round(engine.getEffectiveMoveSpeed()),
    finalDamageTakenMult: +engine.stats.damageTakenMult.toFixed(3),
    finalPactStacks: engine.getBlessingStackCount('endless_blood_oath'),
    finalT4Count,
    finalAvgOverclock,
    finalItemCount: engine.ownedItems.length,
    finalBlessingCount: engine.ownedBlessings.length,
    milestones,
    bossFights,
    mistakeProbes,
    elapsedComputeMs: +(t1 - t0).toFixed(1),
  };
}

/** 多种子连续成长分布统计器（输出到达率、Boss 耗时 P50/P90/Max、最慢 Boss 明细与失误容错率） */
export function runMultiSeedContinuousSim(opts: {
  heroId: HeroId;
  seeds: number[];
  chapterId?: ChapterId;
  endless?: boolean;
  talentPreset?: TalentPresetId;
  masteryLevel?: 1 | 2 | 3 | 4 | 5;
  targetWave?: number;
  strategy?: ContinuousStrategyId;
  maxPactStacks?: 0 | 1 | 2 | 3;
  mistakeProbeWaves?: number[];
  maxSecPerWave?: number;
}): MultiSeedSummary {
  const runs = opts.seeds.map((seed) =>
    runContinuousProgressionSim({
      ...opts,
      seed,
    }),
  );
  const n = Math.max(1, runs.length);
  const wavesSorted = runs.map((r) => r.highestClearedWave).sort((a, b) => a - b);
  const allBosses: Array<BossFightDetail & { seed: number }> = [];
  let mistakeProbeCount = 0;
  let mistakeSurvivedCount = 0;
  let mistakeRecoveredCount = 0;
  const deathReasons: string[] = [];

  for (const r of runs) {
    if (r.deathReason) deathReasons.push(`seed${r.seed}: ${r.deathReason}`);
    for (const bf of r.bossFights) {
      allBosses.push({ ...bf, seed: r.seed });
    }
    for (const mp of r.mistakeProbes) {
      mistakeProbeCount += 1;
      if (mp.survivedHit) mistakeSurvivedCount += 1;
      if (mp.survivedHit && mp.recoveredTo80Pct && mp.clearedWaveAfterMistake) mistakeRecoveredCount += 1;
    }
  }

  const ttks = allBosses.map((b) => b.ttkSec).sort((a, b) => a - b);
  const pctAt = (arr: number[], p: number): number | null =>
    arr.length === 0 ? null : arr[Math.min(arr.length - 1, Math.floor((arr.length - 1) * p))];
  const slowestBoss =
    allBosses.length > 0 ? allBosses.reduce((best, b) => (b.ttkSec > best.ttkSec ? b : best), allBosses[0]) : null;

  return {
    seeds: [...opts.seeds],
    runs,
    reachRateW60: +(runs.filter((r) => r.highestClearedWave >= 60).length / n).toFixed(2),
    reachRateW80: +(runs.filter((r) => r.highestClearedWave >= 80).length / n).toFixed(2),
    reachRateW100: +(runs.filter((r) => r.highestClearedWave >= 100).length / n).toFixed(2),
    reachRateW125: +(runs.filter((r) => r.highestClearedWave >= 125).length / n).toFixed(2),
    highestWaveMin: wavesSorted[0] ?? 0,
    highestWaveMedian: wavesSorted[Math.floor(wavesSorted.length / 2)] ?? 0,
    highestWaveMax: wavesSorted[wavesSorted.length - 1] ?? 0,
    bossTtkP50: pctAt(ttks, 0.5),
    bossTtkP90: pctAt(ttks, 0.9),
    bossTtkMax: ttks.length > 0 ? ttks[ttks.length - 1] : null,
    slowestBoss,
    mistakeProbeCount,
    mistakeSurvivedCount,
    mistakeRecoveredCount,
    deathReasons,
  };
}

/** 导出连续成长模拟报告（Markdown） */
export function formatContinuousRunMarkdown(res: ContinuousRunResult): string {
  const statusStr = res.diedAtWave
    ? `💀 止步 W${res.diedAtWave}（最高通过 W${res.highestClearedWave}）`
    : res.timedOutAtWave
      ? `⏱ W${res.timedOutAtWave} 超时`
      : `✅ 全程通过 W${res.highestClearedWave}`;
  const lines: string[] = [
    `### 🚀 《猫刃突围》连续成长模拟报告 · ${res.heroName}（${res.strategyLabel}）`,
    `- **结果**：${statusStr}${res.deathReason ? ` · ${res.deathReason}` : ''}`,
    `- **参数**：${res.endless ? '无尽模式' : CHAPTERS[res.chapterId].code} · 目标 W${res.targetWave} · 培养 ${res.talentPreset} / 熟练度 Lv.${res.masteryLevel} · 种子 ${res.seed} · 仿真时长 ${(res.totalCombatSec / 60).toFixed(1)}min（计算 ${res.elapsedComputeMs}ms）`,
    `- **操作压力与 Boss 节奏**：W31+ 零扣血波次 **${res.zeroDamageWavesAfter30}/${res.totalWavesAfter30}** · Boss 均耗时 **${res.avgBossTtkSec ?? '—'}s** · 最长 Boss **${res.maxBossTtkSec ?? '—'}s**${res.maxBossTtkWave ? ` (W${res.maxBossTtkWave})` : ''} · 超 90s 拖沓场次 **${res.bossSlowOver90Count}/${res.totalBossFights}**`,
    `- **终局构筑**：HP ${res.finalMaxHp} · 护甲 ${res.finalArmor} · T4 ${res.finalT4Count}/6（均超限 +${res.finalAvgOverclock}）· 模组 ${res.finalItemCount} · 祝福/圣遗物 ${res.finalBlessingCount}`,
    '',
    '| 层数 | 生命上限 | 护甲(减伤) | T4 / 均超限 | 模组 | 祝福 | 近10波均毛收入 | 本波扣血 | Boss 耗时 |',
    '| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |',
  ];
  for (const m of res.milestones) {
    lines.push(
      `| W${m.wave} | ${m.maxHp} | ${m.armor} (${m.armorPct}%) | ${m.t4Count} / +${m.avgOverclock} | ${m.itemCount} | ${m.blessingCount} | ${m.recent10AvgGrossGold} | ${m.hpTakenThisWave} | ${m.bossTtkSec !== null ? `${m.bossTtkSec}s` : '—'} |`,
    );
  }
  return lines.join('\n');
}
