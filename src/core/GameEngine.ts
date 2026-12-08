import {
  ELITE_AFFIX_LIST,
  ELITE_AFFIX_META,
  ENEMIES,
  getWeaponSellPrice,
  ITEM_BY_ID,
  ITEMS,
  SYNERGY_LIST,
  TIER_META,
  WEAPON_LIST,
  WEAPONS,
} from './catalog';
import {
  BLESSINGS,
  CHAPTER_DUO_BOSS_PARTNER,
  CHAPTERS,
  ChapterWaveSpec,
  clampCrisisLevel,
  CRISIS_LEVELS,
  DUO_BOSS_PAIRS,
  ENDLESS_APEX_BLESSINGS,
  getEndlessScaling,
  getWaveEliteCount,
  getWaveSpecForRun,
} from './chapters';
import { createSeededRng, DailyChallengeSpec, DailyMutatorId, getDailyChallengeSpec } from './dailyChallenge';
import { HEROES, resolveHeroSkin } from './heroes';
import { lerpAngle, PhysicsChain } from './ik';
import { TalentLevels, TALENTS } from './meta';
import {
  ActiveSynergyState,
  AfterimageEntity,
  ArenaBannerEvent,
  ArenaCrateEntity,
  ArenaCrateReward,
  ArenaRewardOrbEntity,
  AstrolabeZoneEntity,
  BeamEffectEntity,
  BlessingDef,
  BossDeathEffect,
  BossTelegraphLine,
  ChapterId,
  CrisisLevel,
  ElementType,
  EliteAffix,
  EnemyEntity,
  EnemyKind,
  EquippedWeapon,
  FloatingTextEntity,
  GamePhase,
  HazardZoneEntity,
  HeroDef,
  HeroId,
  HeroSkinDef,
  LightningBoltEntity,
  ParticleEntity,
  PickupEntity,
  PlayerStats,
  ProjectileEntity,
  RiskAltarEntity,
  RunCheckpoint,
  RunResumePhase,
  RotatingLaserEntity,
  ShockwaveRingEntity,
  ShopOffer,
  SlashBurstEntity,
  UltimateZoneEntity,
  Vec2,
  WeaponTag,
  WeaponTier,
} from './types';

export const ARENA_W = 2200;
export const ARENA_H = 1720;
export const ARENA_MIN_W = 1400;
export const ARENA_MAX_W = 3600;
export const ARENA_MIN_H = 1080;
export const ARENA_MAX_H = 2800;
export const MAX_WEAPONS = 6;
/** 影皇灵猫场上可同时存在的虚空影阵上限（2 轮起终点双阵 = 4 座，超限按 FIFO 引爆最旧影阵终结斩） */
export const MAX_SHADOW_SINGULARITIES = 4;

/** 精确射线-竞技场矩形边界求交：激光贴墙时笔直截断在护栏处，绝不弯折也绝不伸出地图外 */
export function clipRayToArena(
  x0: number,
  y0: number,
  angle: number,
  maxLen: number,
  arenaW: number = ARENA_W,
  arenaH: number = ARENA_H,
): Vec2 {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const minX = 16;
  const maxX = arenaW - 16;
  const minY = 16;
  const maxY = arenaH - 16;
  let tMax = maxLen;
  if (dx > 1e-6) tMax = Math.min(tMax, (maxX - x0) / dx);
  else if (dx < -1e-6) tMax = Math.min(tMax, (minX - x0) / dx);
  if (dy > 1e-6) tMax = Math.min(tMax, (maxY - y0) / dy);
  else if (dy < -1e-6) tMax = Math.min(tMax, (minY - y0) / dy);
  const t = Math.max(0, tMax);
  return { x: x0 + dx * t, y: y0 + dy * t };
}

export interface BlessingNextPreview {
  ownedStacks: number;
  nextStack: number;
  scale: number;
  isDiminished: boolean;
  effectiveEffects: BlessingDef['effects'];
}

/** V1.33 单局星穹功勋实时与结算统计快照（供局内即时弹窗与局外永久统计复用） */
export interface RunAchievementMetrics {
  heroId: HeroId;
  chapterId: ChapterId;
  endless: boolean;
  waveReached: number;
  elitesKilled: number;
  bossesKilled: number;
  resonancePlasma: number;
  resonanceShatter: number;
  resonanceLock: number;
  allThreeResonances: boolean;
  ultCasts: number;
  goldEarned: number;
  shopRerollsUsed: number;
  maxSingleWeaponDamage: number;
  sixSynergyTags: WeaponTag[];
  sixT4Weapons: boolean;
  maxOverclockLevel: number;
  onlyMeleeWeapons: boolean;
  onlyRangedWeapons: boolean;
  sixSameWeapon: boolean;
  noDamageBossKinds: string[];
  speedMainBoss: boolean;
  speedEndlessBoss: boolean;
  lowHpClutch: boolean;
  maxArmor75: boolean;
  critOverflow120: boolean;
  highSpeed480: boolean;
  highHp1000: boolean;
  maxDodge60: boolean;
  killedBossWithThreePacts: boolean;
  noStarCoreEndless50: boolean;
  allFiveRelics: boolean;
  pylonBreaker: boolean;
  revivedThisRun: boolean;
}

export type SoundEvent =
  | 'slash'
  | 'slash_heavy'
  | 'dagger'
  | 'thrust'
  | 'shoot'
  | 'crossbow'
  | 'shotgun'
  | 'bomb_launch'
  | 'bomb_explode'
  | 'laser'
  | 'arc_zap'
  | 'magic_cast'
  | 'chakram'
  | 'hit'
  | 'crit'
  | 'kill'
  | 'elite_kill'
  | 'res_plasma'
  | 'res_shatter'
  | 'res_maglock'
  | 'enemy_charge'
  | 'enemy_cast'
  | 'enemy_explode'
  | 'boss_atk'
  | 'boss_telegraph'
  | 'boss_phase'
  | 'boss_burst'
  | 'boss_death'
  | 'boss_supernova'
  | 'gold'
  | 'dash'
  | 'ult'
  | 'hurt'
  | 'low_hp'
  | 'player_dodge'
  | 'shield_block'
  | 'heal'
  | 'crate_break'
  | 'overdrive_activate'
  | 'magnet_pulse'
  | 'altar_tick'
  | 'altar_pact'
  | 'buy'
  | 'merge'
  | 'wave_clear';

/** 武器伤害材质分类（供分材质打击音效路由：刃器切斩 / 弹丸穿甲 / 能量电浆 / 重击爆破） */
export type HitMaterialKind = 'blade' | 'bullet' | 'energy' | 'heavy';

export function getWeaponHitMaterial(defId?: string): HitMaterialKind {
  if (!defId) return 'heavy';
  if (defId === 'katana' || defId === 'scythe' || defId === 'dagger' || defId === 'spear' || defId === 'chakram') {
    return 'blade';
  }
  if (defId === 'smg' || defId === 'shotgun' || defId === 'crossbow') {
    return 'bullet';
  }
  if (defId === 'arc_coil' || defId === 'laser_prism' || defId === 'wand') {
    return 'energy';
  }
  return 'heavy';
}

export interface InputState {
  moveX: number;
  moveY: number;
  aimWorldX: number | null;
  aimWorldY: number | null;
  manualAim: boolean;
}

export type TelemetryTargetRole = 'normal' | 'elite' | 'boss' | 'pylon';

export type CombatTelemetryEvent =
  | {
      kind: 'damage';
      timeSec: number;
      source: 'weapon' | 'skill' | 'dot';
      weaponUid?: number;
      weaponDefId?: string;
      targetRole: TelemetryTargetRole;
      targetKind: EnemyKind;
      rawAfterMult: number;
      hitCapLoss: number;
      phaseGateLoss: number;
      effectiveDamage: number;
      overkill: number;
      crit: boolean;
      element?: ElementType;
    }
  | {
      kind: 'heal';
      timeSec: number;
      source: 'crit' | 'skill' | 'gold' | 'pickup' | 'encounter';
      attempted: number;
      effective: number;
      overheal: number;
    }
  | {
      kind: 'player_hit';
      timeSec: number;
      raw: number;
      taken: number;
      dodged: boolean;
      shielded: boolean;
      hpAfter: number;
    }
  | {
      kind: 'kill';
      timeSec: number;
      targetRole: TelemetryTargetRole;
      targetKind: EnemyKind;
      weaponDefId?: string;
      killedBySkill: boolean;
    };

/**
 * 纯 TypeScript 动作肉鸽核心引擎（零 DOM 依赖，可直接在 Node 单元测试或迁入 Cocos Creator）
 */
export class GameEngine {
  public phase: GamePhase = 'menu';
  public paused = false;
  public chapterId: ChapterId = 'bamboo';
  public endlessMode = false;
  public crisisLevel: CrisisLevel = 0;
  public dailyChallenge: DailyChallengeSpec | null = null;
  public waveIndex = 0;
  public waveTimeLeft = 0;
  public totalKills = 0;
  public gold = 0;
  public revivedThisRun = false;
  public comboCount = 0;
  public comboTimer = 0;
  public maxCombo = 0;
  public skillDamageDealt = 0;
  public ownedBlessings: string[] = [];
  public pendingBlessings: BlessingDef[] = [];
  public blessingPicksRemaining = 0;
  public blessingExtraAdsUsed = 0;
  public blessingReturnPhase: 'combat' | 'shop' = 'combat';
  public blessingSource: 'elite' | 'boss' = 'elite';
  public endlessBossKills = 0;
  public lastClearedBossName = '';
  public bossEnraged = false;
  public eliteEscapedLastWave = false;

  // V1.33 108 项星穹功勋单局轻量统计字段
  public elitesKilledThisRun = 0;
  public bossesKilledThisRun = 0;
  public resonancePlasmaCount = 0;
  public resonanceShatterCount = 0;
  public resonanceLockCount = 0;
  public ultCastsThisRun = 0;
  public goldEarnedThisRun = 0;
  public shopRerollsUsedThisRun = 0;
  public waveElapsedSec = 0;
  public hpLostThisWave = 0;
  public pylonsDestroyedThisWave = 0;
  public noDamageBossKindsThisRun: string[] = [];
  public speedMainBossAchieved = false;
  public speedEndlessBossAchieved = false;
  public lowHpClutchAchieved = false;
  public killedBossWithThreePactsThisRun = false;
  public pylonBreakerAchieved = false;
  public achievedMaxArmor75 = false;
  public achievedCritOverflow120 = false;
  public achievedHighSpeed480 = false;
  public achievedHighHp1000 = false;
  public achievedMaxDodge60 = false;
  public sixSynergyTagsThisRun: WeaponTag[] = [];
  public achievedSixSameWeapon = false;
  public achievedAllFiveRelics = false;
  public achievedNoStarCoreEndless50 = false;

  public activeHeroId: HeroId = 'star_cat';
  public activeSkinId: string = HEROES.star_cat.defaultSkinId;

  /** V1.47 运行时可变竞技场尺寸（默认 2200×1720 黄金甜点；支持 F9 实机实验室动态无重启缩放） */
  public arenaW = ARENA_W;
  public arenaH = ARENA_H;

  // 玩家状态
  public playerX = ARENA_W / 2;
  public playerY = ARENA_H / 2;
  public playerVx = 0;
  public playerVy = 0;
  public playerHp = 100;
  public playerFacingX: 1 | -1 = 1;
  public playerLookAngle = 0;
  public playerWalkPhase = 0;
  public playerMoving = false;
  public playerInvincibleTimer = 0;
  public playerHurtFlash = 0;
  /** V1.22 相位护盾当前剩余层数（每波自动充能至 stats.phaseShieldMax） */
  public playerShieldCharges = 0;
  public playerBodyLean = 0;
  public playerDashTimer = 0;
  public playerSpeedBoostTimer = 0;
  public playerSlowTimer = 0;
  public playerOverdriveTimer = 0;
  public playerOverdriveMax = 6.5;
  public playerHealFlashTimer = 0;
  public playerMagnetPulseTimer = 0;
  public playerAltarFlashTimer = 0;
  public playerTempShieldTimer = 0;
  public lastArenaBanner: ArenaBannerEvent | null = null;
  private nextBannerId = 1;
  private altarTickAccum = 0;
  public ecoMode = false;
  public showDamageNumbers = true;
  /** 仅用于本地开发实机特效测试场：跳过刷怪/波次结算并防止主角死亡，正式玩法恒为 false */
  public sandboxMode = false;
  public shopFreeRerollsUsed = 0;
  public readonly maxFreeRerollsPerWave = 1;
  public readonly maxAdRerollsPerWave = 1;
  public shopFreeRerollsTotalUsed = 0;
  public readonly maxFreeRerollsPerRun = 5;
  public readonly baseMaxAdRerollsPerRun = 5;
  public shopGoldRerollsUsed = 0;
  public readonly maxGoldRerollsPerWave = 2;
  /** 主角与武器挥砍/射击的全身联动状态（蓄力压缩 / 挥劈前冲 / 护目镜闪光） */
  public playerAttackPhase: 'none' | 'windup' | 'strike' = 'none';
  public playerAttackAnim = 0;
  public playerAttackAngle = 0;
  public dashCooldown = 0;
  public dashMaxCooldown = 2.2;
  public readonly scarf = new PhysicsChain(5, 8.5, ARENA_W / 2, ARENA_H / 2);

  public stats: PlayerStats = this.createDefaultStats();
  public ownedItems: string[] = [];
  public weapons: EquippedWeapon[] = [];

  // V1.34 通用机制道具运行时状态（统一走 passiveTag 钩子，零散硬编码归零）
  public stationaryTimeSec = 0;
  public bunkerActiveTimer = 0;
  private thornsIcdTimer = 0;
  private novaBatteryTriggeredThisWave = false;
  private chainDetonatorIcdTimer = 0;
  private autoDroneCooldown = 2.2;
  public ultEchoTimer = 0;
  private momentumDistAccum = 0;
  public momentumCharged = false;

  // 世界实体
  public enemies: EnemyEntity[] = [];
  public projectiles: ProjectileEntity[] = [];
  public pickups: PickupEntity[] = [];
  public particles: ParticleEntity[] = [];
  public floatingTexts: FloatingTextEntity[] = [];
  public afterimages: AfterimageEntity[] = [];
  public slashBursts: SlashBurstEntity[] = [];
  public lightningBolts: LightningBoltEntity[] = [];
  public beams: BeamEffectEntity[] = [];
  public shockwaves: ShockwaveRingEntity[] = [];
  public rotatingLasers: RotatingLaserEntity[] = [];
  public hazards: HazardZoneEntity[] = [];
  public ultZones: UltimateZoneEntity[] = [];
  public bossDeathEffects: BossDeathEffect[] = [];
  public bossLines: BossTelegraphLine[] = [];
  public astrolabeZones: AstrolabeZoneEntity[] = [];
  /** V1.35 局内微交互事件实体：霓虹补给晶箱 & 风险契约祭坛 */
  public supplyCrates: ArenaCrateEntity[] = [];
  public arenaRewardOrbs: ArenaRewardOrbEntity[] = [];
  public riskAltar: RiskAltarEntity | null = null;
  private cratesSpawnedThisWave = 0;
  private altarRolledThisWave = false;
  public goblinsSpawnedThisRun = 0;
  private goblinSpawnedThisWave = false;

  // 商店
  public shopOffers: ShopOffer[] = [];
  public shopRerollCost = 10;

  // 镜头震动双轨体系：定向弹簧微后坐力（camKickX/Y）+ GDC Trauma² 分级冲击震屏
  public screenShakeEnabled = true;
  public shakeTrauma = 0;
  public shakeTime = 0;
  public shakeMagnitude = 0;
  public camKickX = 0;
  public camKickY = 0;
  private shakeGateTimer = 0;
  public hitstopTimer = 0;
  public ultCutInTimer = 0;
  /** V1.30 首领阵亡演出停留计时（1.65s）：让玩家完整欣赏首领多段崩解与超新星大爆炸后再弹出结算/祝福 */
  public bossDeathLingerTimer = 0;
  /** V1.47 双王协战 AI 导演大招令牌（Attack Token）：同一时间仅允许 1 位首领进入 4 拍终极大招，防双全屏弹幕叠死 */
  public bossUltTokenOwnerId: number | null = null;
  /** V1.47 双王大招全局错峰冷却（4.5s）：主王大招收束后给足喘息与反击窗口，副王才能接棒持令 */
  public bossUltGlobalCooldown = 0;
  public swarmRushTriggered = false;
  public swarmRushBannerTimer = 0;
  public elapsedSec = 0;

  // 局内武器击杀/最高阶数与局外熟练度加成
  public weaponKillsThisRun: Record<string, number> = {};
  public weaponMaxTierThisRun: Record<string, WeaponTier> = {};
  public weaponMasteryLevels: Record<string, number> = {};

  // 音效 & 图鉴发现 & 数值实验室观测回调（由表现层或开发沙盒注入，内核无 DOM/音频依赖；正式局未挂载时零分配）
  public onSound?: (event: SoundEvent) => void;
  public lastHitMaterial: HitMaterialKind = 'blade';
  public onDiscover?: (kind: 'weapon' | 'enemy' | 'blessing', id: string) => void;
  public onCombatTelemetry?: (event: CombatTelemetryEvent) => void;

  private prevWalkSin = 0;
  private spawnTimer = 0;
  private nextId = 1;
  private dashTrailAccum = 0;
  private eliteSpawnedThisWave = false;
  private secondEliteSpawnedThisWave = false;
  private thirdEliteSpawnedThisWave = false;
  private firstEliteAffixThisWave: EliteAffix | null = null;
  private elitesAffixesThisWave: EliteAffix[] = [];
  private eliteChestsDroppedThisWave = 0;
  private firstEliteSpawnAngle = 0;
  private secondEliteDelayTimer = 0;
  private hordeIntroBannerTriggered = false;
  private antiCampAnchorX = ARENA_W / 2;
  private antiCampAnchorY = ARENA_H / 2;
  private antiCampTimer = 0;
  private frameVfxBolts = 0;
  private frameVfxWaves = 0;
  private goldBastionHpApplied = 0;
  // V1.29 数值健康节流：暴击吸血共享 ICD/1s 预算、技能重施下限与 1s 减 CD 预算、无尽单波合格毛收入
  private lastCritHealTime = -999;
  private critHealWindowStart = 0;
  private critHealWindowUsed = 0;
  private lastSkillCastTime = -999;
  private cdrWindowStart = 0;
  private cdrWindowUsed = 0;
  private waveEligibleGrossGold = 0;

  private readonly baseRng: () => number;

  constructor(private rng: () => number = Math.random) {
    this.baseRng = rng;
  }

  public hasDailyMutator(id: DailyMutatorId): boolean {
    return Boolean(this.dailyChallenge && this.dailyChallenge.mutatorIds.includes(id));
  }

  /** 注入确定性随机数源（供实机数值实验室固定种子复现使用） */
  public setRng(rng: () => number): void {
    this.rng = rng;
  }

  /** V1.47 运行时热切竞技场尺寸（支持实机实验室实时调图：围绕中心对称扩缩并平滑平移/夹紧所有场上实体） */
  public setArenaSize(width: number, height: number): void {
    const nextW = Math.max(ARENA_MIN_W, Math.min(ARENA_MAX_W, Math.round(width)));
    const nextH = Math.max(ARENA_MIN_H, Math.min(ARENA_MAX_H, Math.round(height)));
    if (nextW === this.arenaW && nextH === this.arenaH) return;
    const dx = (nextW - this.arenaW) * 0.5;
    const dy = (nextH - this.arenaH) * 0.5;
    this.arenaW = nextW;
    this.arenaH = nextH;
    const clampX = (x: number, pad = 44) => Math.max(pad, Math.min(nextW - pad, x + dx));
    const clampY = (y: number, pad = 44) => Math.max(pad, Math.min(nextH - pad, y + dy));
    this.playerX = clampX(this.playerX, 36);
    this.playerY = clampY(this.playerY, 36);
    this.scarf.reset(this.playerX, this.playerY - 4, this.playerFacingX);
    this.antiCampAnchorX = clampX(this.antiCampAnchorX, 36);
    this.antiCampAnchorY = clampY(this.antiCampAnchorY, 36);
    for (const e of this.enemies) {
      e.x = clampX(e.x, Math.max(40, e.radius + 8));
      e.y = clampY(e.y, Math.max(40, e.radius + 8));
      if (e.bossSegments) {
        for (const seg of e.bossSegments) {
          seg.x = clampX(seg.x, 32);
          seg.y = clampY(seg.y, 32);
        }
      }
    }
    for (const p of this.projectiles) {
      p.x += dx;
      p.y += dy;
    }
    for (const pk of this.pickups) {
      pk.x = clampX(pk.x, 28);
      pk.y = clampY(pk.y, 28);
    }
    for (const c of this.supplyCrates) {
      c.x = clampX(c.x, 60);
      c.y = clampY(c.y, 60);
    }
    if (this.riskAltar) {
      this.riskAltar.x = clampX(this.riskAltar.x, 80);
      this.riskAltar.y = clampY(this.riskAltar.y, 80);
    }
    for (const h of this.hazards) {
      h.x = clampX(h.x, 32);
      h.y = clampY(h.y, 32);
    }
    for (const z of this.astrolabeZones) {
      z.x = clampX(z.x, 60);
      z.y = clampY(z.y, 60);
    }
    for (const l of this.bossLines) {
      l.x1 = clampX(l.x1, 16);
      l.y1 = clampY(l.y1, 16);
      l.x2 = clampX(l.x2, 16);
      l.y2 = clampY(l.y2, 16);
    }
    for (const uz of this.ultZones) {
      uz.x = clampX(uz.x, 40);
      uz.y = clampY(uz.y, 40);
    }
  }

  private createDefaultStats(): PlayerStats {
    return {
      maxHp: 100,
      damageMult: 1,
      attackSpeedMult: 1,
      moveSpeed: 235,
      critBonus: 0,
      lifesteal: 0,
      armor: 0,
      pickupRange: 105,
      dodgeChance: 0,
      skillCdMult: 1,
      goldBonusPct: 0,
      bonusPierce: 0,
      waveBonusGold: 0,
      burnOnCrit: false,
      healOnSkill: 0,
      healOnGold: false,
      phaseShieldMax: 0,
      goldToHpRate: 0,
      hpToDamageRatio: 0,
      bossDamagePct: 0,
      damageTakenMult: 1,
    };
  }

  /** V1.31 满 4 阶武器超限锻造（每级线性 +15% 基伤，抬升非星核纯武器流派上限；间隔至多提速 25%、暴击封顶 +20%） */
  public getWeaponOverclockBonuses(w: { overclockLevel?: number }): {
    dmgMult: number;
    cdMult: number;
    critBonus: number;
  } {
    const lv = Math.max(0, w.overclockLevel ?? 0);
    return {
      dmgMult: 1 + 0.15 * lv,
      cdMult: 1 / (1 + 0.025 * Math.min(10, lv)),
      critBonus: Math.min(0.2, lv * 0.015),
    };
  }

  /** V1.32 「星核铸体」：600 HP 以上软递减（0.40×），单武器额外基伤上限 1.5× 原基伤（最终基伤至多 2.5×），收窄有/无星核 Boss 耗时差 */
  public getHpToBaseDamageBonus(baseDamage: number): number {
    if (this.stats.hpToDamageRatio <= 0) return 0;
    const effHp = this.stats.maxHp <= 600 ? this.stats.maxHp : 600 + (this.stats.maxHp - 600) * 0.4;
    const rawBonus = effHp * this.stats.hpToDamageRatio * Math.min(1.2, baseDamage / 24);
    return Math.min(baseDamage * 1.5, rawBonus);
  }

  /** V1.22 武器有效基础伤害（原基伤 + 血铸星核生命转化） */
  public getWeaponEffectiveBaseDamage(def: { baseDamage: number }): number {
    return def.baseDamage + this.getHpToBaseDamageBonus(def.baseDamage);
  }

  /** V1.22 干净两桶模型：统一走 stats.damageMult 加法桶 + V1.34 黄金算力核动态加算，杜绝多独立乘区乱叠爆炸 */
  public getEffectiveTotalDamageMult(): number {
    const goldOverdriveStacks = this.getItemStackCount('gold_overdrive');
    const goldOverdriveBonus =
      goldOverdriveStacks > 0
        ? Math.min(0.4 * goldOverdriveStacks, Math.floor(Math.max(0, this.gold) / 100) * 0.05 * goldOverdriveStacks)
        : 0;
    return Math.max(0.45, this.stats.damageMult + goldOverdriveBonus);
  }

  /** V1.31 标准 2.0× 暴击倍率；暴击率溢出 100% 部分按 65% 转化为暴击伤害（最高 3.0×），消除后期暴击溢出死属性 */
  public getEffectiveCritDamageMult(rawCritChance = 0): number {
    const overflow = Math.max(0, rawCritChance - 1);
    return 2 + Math.min(1.0, overflow * 0.65);
  }

  /** 当前无尽模式所处阶段信息 */
  public getEndlessPhaseInfo(): { hpMult: number; dmgMult: number; phase: 1 | 2 | 3; phaseLabel: string } {
    return getEndlessScaling(this.waveIndex, this.endlessBossKills);
  }

  /** V1.23 「黄金壁垒」：每持有 40 枚未花费金币动态提供 +1 最大生命（单层上限 +60，防千血滚雪球） */
  public syncGoldBastionHp(): void {
    const perStackBonus = Math.min(60, Math.floor(Math.max(0, this.gold) / 40));
    const targetBonus = this.stats.goldToHpRate > 0 ? perStackBonus * this.stats.goldToHpRate : 0;
    if (targetBonus === this.goldBastionHpApplied) return;
    const delta = targetBonus - this.goldBastionHpApplied;
    this.goldBastionHpApplied = targetBonus;
    this.stats.maxHp = Math.max(40, this.stats.maxHp + delta);
    this.playerHp = Math.max(1, Math.min(this.stats.maxHp, this.playerHp + Math.max(0, delta)));
  }

  /** 查询指定祝福/圣遗物本局已叠加层数 */
  public getBlessingStackCount(blessingId: string): number {
    let count = 0;
    for (let i = 0; i < this.ownedBlessings.length; i++) {
      if (this.ownedBlessings[i] === blessingId) count += 1;
    }
    return count;
  }

  /** V1.34 查询指定商店道具本局已购买层数 */
  public getItemStackCount(itemId: string): number {
    let count = 0;
    for (let i = 0; i < this.ownedItems.length; i++) {
      if (this.ownedItems[i] === itemId) count += 1;
    }
    return count;
  }

  /** V1.34 聚合导出当前已购道具明细（供暂停/商店构筑总览面板使用） */
  public getOwnedItemSummary(): Array<{ def: (typeof ITEMS)[number]; count: number }> {
    const map = new Map<string, number>();
    for (const id of this.ownedItems) {
      map.set(id, (map.get(id) ?? 0) + 1);
    }
    const out: Array<{ def: (typeof ITEMS)[number]; count: number }> = [];
    for (const [id, count] of map.entries()) {
      const def = ITEM_BY_ID[id];
      if (def) out.push({ def, count });
    }
    return out;
  }

  /** V1.33 同步本局面板峰值、羁绊、纯武器流与圣遗物齐聚等星穹功勋状态 */
  public syncRunAchievementPeaks(): void {
    if (this.stats.armor >= 54) this.achievedMaxArmor75 = true;
    if (this.stats.maxHp >= 1000) this.achievedHighHp1000 = true;
    if (this.getEffectiveMoveSpeed() >= 480) this.achievedHighSpeed480 = true;
    if (this.getEffectiveDodgeChance() >= 0.599) this.achievedMaxDodge60 = true;

    const critBonus = this.getEffectiveCritBonus();
    for (let i = 0; i < this.weapons.length; i++) {
      const w = this.weapons[i];
      const def = WEAPONS[w.defId];
      if (!def) continue;
      const ocCrit = this.getWeaponOverclockBonuses(w).critBonus;
      if (def.critChance + critBonus + ocCrit >= 1.2 - 1e-6) {
        this.achievedCritOverflow120 = true;
        break;
      }
    }

    for (const s of this.getSynergyStates()) {
      if (s.activeLevel >= 6 && !this.sixSynergyTagsThisRun.includes(s.def.tag)) {
        this.sixSynergyTagsThisRun.push(s.def.tag);
      }
    }

    if (
      this.weapons.length >= MAX_WEAPONS &&
      this.weapons.every((w) => w.defId === this.weapons[0].defId)
    ) {
      this.achievedSixSameWeapon = true;
    }

    if (
      this.endlessMode &&
      ENDLESS_APEX_BLESSINGS.every((r) => this.getBlessingStackCount(r.id) > 0)
    ) {
      this.achievedAllFiveRelics = true;
    }

    if (
      this.endlessMode &&
      this.waveIndex + 1 >= 50 &&
      this.getBlessingStackCount('endless_blood_core') === 0
    ) {
      this.achievedNoStarCoreEndless50 = true;
    }
  }

  /** V1.33 导出本局 108 项星穹功勋完整统计快照 */
  public getRunAchievementMetrics(): RunAchievementMetrics {
    this.syncRunAchievementPeaks();
    let maxSingleWeaponDamage = 0;
    let maxOverclockLevel = 0;
    let t4Count = 0;
    let allMelee = this.weapons.length > 0;
    let allRanged = this.weapons.length > 0;
    for (let i = 0; i < this.weapons.length; i++) {
      const w = this.weapons[i];
      if (w.damageDealt > maxSingleWeaponDamage) maxSingleWeaponDamage = Math.round(w.damageDealt);
      if (w.overclockLevel > maxOverclockLevel) maxOverclockLevel = w.overclockLevel;
      if (w.tier >= 4) t4Count += 1;
      const def = WEAPONS[w.defId];
      if (def?.style === 'ranged') allMelee = false;
      else if (def?.style === 'slash' || def?.style === 'thrust') allRanged = false;
    }
    return {
      heroId: this.activeHeroId,
      chapterId: this.chapterId,
      endless: this.endlessMode,
      waveReached: this.waveIndex + 1,
      elitesKilled: this.elitesKilledThisRun,
      bossesKilled: this.bossesKilledThisRun,
      resonancePlasma: this.resonancePlasmaCount,
      resonanceShatter: this.resonanceShatterCount,
      resonanceLock: this.resonanceLockCount,
      allThreeResonances:
        this.resonancePlasmaCount > 0 &&
        this.resonanceShatterCount > 0 &&
        this.resonanceLockCount > 0,
      ultCasts: this.ultCastsThisRun,
      goldEarned: this.goldEarnedThisRun,
      shopRerollsUsed: this.shopRerollsUsedThisRun,
      maxSingleWeaponDamage,
      sixSynergyTags: [...this.sixSynergyTagsThisRun],
      sixT4Weapons: t4Count >= MAX_WEAPONS,
      maxOverclockLevel,
      onlyMeleeWeapons: allMelee,
      onlyRangedWeapons: allRanged,
      sixSameWeapon: this.achievedSixSameWeapon,
      noDamageBossKinds: [...this.noDamageBossKindsThisRun],
      speedMainBoss: this.speedMainBossAchieved,
      speedEndlessBoss: this.speedEndlessBossAchieved,
      lowHpClutch: this.lowHpClutchAchieved,
      maxArmor75: this.achievedMaxArmor75,
      critOverflow120: this.achievedCritOverflow120,
      highSpeed480: this.achievedHighSpeed480,
      highHp1000: this.achievedHighHp1000,
      maxDodge60: this.achievedMaxDodge60,
      killedBossWithThreePacts: this.killedBossWithThreePactsThisRun,
      noStarCoreEndless50: this.achievedNoStarCoreEndless50,
      allFiveRelics: this.achievedAllFiveRelics,
      pylonBreaker: this.pylonBreakerAchieved,
      revivedThisRun: this.revivedThisRun,
    };
  }

  public getSynergyStates(): ActiveSynergyState[] {
    const counts: Record<WeaponTag, number> = {
      blade: 0,
      gun: 0,
      thunder: 0,
      arcane: 0,
      swift: 0,
    };
    for (const w of this.weapons) {
      const def = WEAPONS[w.defId];
      if (!def) continue;
      for (const tag of def.tags) {
        counts[tag] += 1;
      }
    }
    return SYNERGY_LIST.map((def) => {
      const count = counts[def.tag];
      const activeLevel: 0 | 2 | 4 | 6 = count >= 6 ? 6 : count >= 4 ? 4 : count >= 2 ? 2 : 0;
      return { def, count, activeLevel };
    });
  }

  public getSynergyLevel(tag: WeaponTag): 0 | 2 | 4 | 6 {
    let count = 0;
    for (const w of this.weapons) {
      const def = WEAPONS[w.defId];
      if (def?.tags.includes(tag)) count += 1;
    }
    return count >= 6 ? 6 : count >= 4 ? 4 : count >= 2 ? 2 : 0;
  }

  public getActiveLaserBeamState(): { active: boolean; beamCount: number; intensity: number } {
    let activeCount = 0;
    let totalBeams = 0;
    for (let i = 0; i < this.weapons.length; i++) {
      const w = this.weapons[i];
      if (w.defId === 'laser_prism' && (w.laserActiveTimer ?? 0) > 0) {
        activeCount += 1;
        totalBeams += w.laserBeamCount ?? 1;
      }
    }
    return {
      active: activeCount > 0,
      beamCount: totalBeams,
      intensity: activeCount > 0 ? Math.min(1.5, 0.85 + Math.min(totalBeams, 6) * 0.1) : 0,
    };
  }

  /** V1.32 常态移速收敛：450 以下 100% 满额，450 以上保留 25% 收益并封顶 550 px/s（短时技能加速 playerSpeedBoostTimer 单独乘算保留） */
  public getEffectiveMoveSpeed(): number {
    const swiftLv = this.getSynergyLevel('swift');
    const raw = this.stats.moveSpeed * (swiftLv >= 2 ? 1.1 : 1);
    if (raw <= 450) return raw;
    return Math.min(550, 450 + (raw - 450) * 0.25);
  }

  public getEffectiveDodgeChance(): number {
    const swiftLv = this.getSynergyLevel('swift');
    return Math.min(0.6, this.stats.dodgeChance + (swiftLv >= 2 ? 0.06 : 0));
  }

  /**
   * V1.25 百分比护甲减伤率（借鉴《土豆兄弟》非线性护甲公式，上限 75%）：
   * 解决后期高伤 Boss（如无尽 25+ 层）下旧减法公式“护甲沦为废属性、一碰即秒”的问题！
   */
  public getEffectiveArmorReductionPct(): number {
    const bunkerStacks = this.bunkerActiveTimer > 0 ? this.getItemStackCount('bunker_gyro') : 0;
    const armor = Math.max(0, this.stats.armor + bunkerStacks * 4);
    if (armor <= 0) return 0;
    return Math.min(0.75, armor / (armor + 18));
  }

  public getEffectiveCritBonus(): number {
    const swiftLv = this.getSynergyLevel('swift');
    const ultEchoStacks = this.ultEchoTimer > 0 ? this.getItemStackCount('ult_echo_core') : 0;
    return this.stats.critBonus + (swiftLv >= 4 ? 0.15 : 0) + ultEchoStacks * 0.15;
  }

  public getEffectiveAttackSpeedMult(isRanged: boolean): number {
    const gunLv = this.getSynergyLevel('gun');
    const swiftLv = this.getSynergyLevel('swift');
    const gunBonus = isRanged && gunLv >= 4 ? 0.2 : 0;
    const swiftBonus = swiftLv >= 6 ? (this.getEffectiveMoveSpeed() * 0.25) / 235 : 0;
    const bunkerStacks = this.bunkerActiveTimer > 0 ? this.getItemStackCount('bunker_gyro') : 0;
    const ultEchoStacks = this.ultEchoTimer > 0 ? this.getItemStackCount('ult_echo_core') : 0;
    const base = Math.max(
      0.35,
      this.stats.attackSpeedMult + gunBonus + swiftBonus + bunkerStacks * 0.18 + ultEchoStacks * 0.25,
    );
    // 过载晶核升级为独立真乘区（最终攻速 ×1.50，前期同样保底 +0.65），杜绝中后期攻速堆高后被稀释无感！
    return this.playerOverdriveTimer > 0 ? Math.max(base * 1.5, base + 0.65) : base;
  }

  public getEffectiveSkillCooldown(): number {
    const hero = this.getActiveHero();
    const arcaneLv = this.getSynergyLevel('arcane');
    const cdMult = Math.max(0.45, this.stats.skillCdMult * (arcaneLv >= 2 ? 0.85 : 1));
    return Math.max(3.0, hero.skill.cooldownSec * cdMult);
  }

  public getComboGoldBonusPct(): number {
    if (this.comboCount >= 50) return 0.15;
    if (this.comboCount >= 25) return 0.1;
    if (this.comboCount >= 10) return 0.05;
    return 0;
  }

  public getDamageBreakdown(): Array<{ label: string; color: string; damage: number; share: number }> {
    const entries: Array<{ label: string; color: string; damage: number }> = [];
    for (const w of this.weapons) {
      const def = WEAPONS[w.defId];
      const tm = TIER_META[w.tier];
      const ocTag = w.overclockLevel > 0 ? `+${w.overclockLevel}` : '';
      entries.push({
        label: `${def.name}(${tm.label}${ocTag})`,
        color: def.color,
        damage: Math.round(w.damageDealt),
      });
    }
    const hero = this.getActiveHero();
    entries.push({
      label: `${hero.skill.icon} ${hero.skill.name}`,
      color: this.getActiveSkin().palette.skillPrimary,
      damage: Math.round(this.skillDamageDealt),
    });
    const total = entries.reduce((acc, e) => acc + e.damage, 0);
    return entries
      .sort((a, b) => b.damage - a.damage)
      .map((e) => ({
        ...e,
        share: total > 0 ? e.damage / total : 0,
      }));
  }

  public togglePause(force?: boolean): boolean {
    if (this.phase !== 'combat') {
      this.paused = false;
      return false;
    }
    this.paused = force !== undefined ? force : !this.paused;
    return this.paused;
  }

  public getActiveHero(): HeroDef {
    return HEROES[this.activeHeroId];
  }

  public getActiveSkin(): HeroSkinDef {
    return resolveHeroSkin(this.activeHeroId, this.activeSkinId);
  }

  public getWeaponMasteryBonuses(defId: string): { dmgMult: number; critBonus: number; startTier: WeaponTier } {
    const lv = Math.max(1, Math.min(5, this.weaponMasteryLevels[defId] ?? 1));
    return {
      dmgMult: 1 + (lv - 1) * 0.06,
      critBonus: (lv - 1) * 0.02,
      startTier: lv >= 5 ? 2 : 1,
    };
  }

  /**
   * 切换大厅舞台预览角色与皮肤（同步切换手中展示的初始武器）
   */
  public setPreviewHero(
    heroId: HeroId,
    skinId?: string,
    customStarterWeaponIds?: [string, string],
    weaponMastery?: Record<string, number>,
  ): void {
    const hero = HEROES[heroId];
    const skin = resolveHeroSkin(heroId, skinId);
    this.activeHeroId = hero.id;
    this.activeSkinId = skin.id;
    this.dashMaxCooldown = hero.skill.cooldownSec;
    if (weaponMastery) this.weaponMasteryLevels = { ...weaponMastery };
    if (this.phase === 'menu') {
      this.weapons = [];
      if (customStarterWeaponIds) {
        for (const defId of customStarterWeaponIds) {
          if (WEAPONS[defId]) {
            const tier = this.getWeaponMasteryBonuses(defId).startTier;
            this.addOrMergeWeapon(defId, tier, false);
          }
        }
      } else {
        for (const sw of hero.starterWeapons) {
          const tier = Math.max(sw.tier, this.getWeaponMasteryBonuses(sw.defId).startTier) as WeaponTier;
          this.addOrMergeWeapon(sw.defId, tier, false);
        }
      }
      this.positionWeaponsForPreview();
    }
  }

  private positionWeaponsForPreview(): void {
    const count = this.weapons.length;
    for (let i = 0; i < count; i++) {
      const w = this.weapons[i];
      const slot = this.getWeaponSlotOffset(i, count);
      w.mountX = this.playerX + slot.x;
      w.mountY = this.playerY + slot.y;
      w.aimAngle = slot.x >= 0 ? -0.15 : Math.PI + 0.15;
      w.renderAngle = w.aimAngle;
    }
  }

  public startNewRun(
    heroId: HeroId = this.activeHeroId,
    skinId: string = this.activeSkinId,
    talents: TalentLevels = {},
    opts: {
      chapterId?: ChapterId;
      endless?: boolean;
      crisisLevel?: CrisisLevel;
      dailyChallenge?: DailyChallengeSpec | null;
      customStarterWeaponIds?: [string, string];
      weaponMastery?: Record<string, number>;
    } = {},
  ): void {
    this.dailyChallenge = opts.dailyChallenge ?? null;
    this.rng = this.dailyChallenge ? createSeededRng(this.dailyChallenge.seed) : this.baseRng;
    const effectiveHeroId = this.dailyChallenge ? this.dailyChallenge.heroId : heroId;
    const hero = HEROES[effectiveHeroId];
    const skin = resolveHeroSkin(effectiveHeroId, skinId);
    this.activeHeroId = hero.id;
    this.activeSkinId = skin.id;
    this.chapterId = this.dailyChallenge ? this.dailyChallenge.chapterId : (opts.chapterId ?? 'bamboo');
    this.endlessMode = this.dailyChallenge ? false : Boolean(opts.endless);
    this.crisisLevel = this.endlessMode || this.dailyChallenge ? 0 : clampCrisisLevel(opts.crisisLevel ?? 0);
    this.dashMaxCooldown = hero.skill.cooldownSec;

    this.stats = this.createDefaultStats();
    this.applyItemEffects(hero.statBonuses);
    this.applyTalentBonuses(talents);

    this.ownedItems = [];
    this.ownedBlessings = [];
    this.pendingBlessings = [];
    this.blessingPicksRemaining = 0;
    this.blessingExtraAdsUsed = 0;
    this.blessingReturnPhase = 'combat';
    this.blessingSource = 'elite';
    this.endlessBossKills = 0;
    this.goblinsSpawnedThisRun = 0;
    this.goldBastionHpApplied = 0;
    this.playerShieldCharges = 0;
    this.lastClearedBossName = '';
    this.bossEnraged = false;
    this.eliteEscapedLastWave = false;
    this.elitesKilledThisRun = 0;
    this.bossesKilledThisRun = 0;
    this.resonancePlasmaCount = 0;
    this.resonanceShatterCount = 0;
    this.resonanceLockCount = 0;
    this.ultCastsThisRun = 0;
    this.goldEarnedThisRun = 0;
    this.shopRerollsUsedThisRun = 0;
    this.waveElapsedSec = 0;
    this.hpLostThisWave = 0;
    this.pylonsDestroyedThisWave = 0;
    this.noDamageBossKindsThisRun = [];
    this.speedMainBossAchieved = false;
    this.speedEndlessBossAchieved = false;
    this.lowHpClutchAchieved = false;
    this.killedBossWithThreePactsThisRun = false;
    this.pylonBreakerAchieved = false;
    this.achievedMaxArmor75 = false;
    this.achievedCritOverflow120 = false;
    this.achievedHighSpeed480 = false;
    this.achievedHighHp1000 = false;
    this.achievedMaxDodge60 = false;
    this.sixSynergyTagsThisRun = [];
    this.achievedSixSameWeapon = false;
    this.achievedAllFiveRelics = false;
    this.achievedNoStarCoreEndless50 = false;
    this.syncGoldBastionHp();
    this.playerShieldCharges = this.stats.phaseShieldMax;
    this.weapons = [];
    this.shopOffers = [];
    this.weaponKillsThisRun = {};
    this.weaponMaxTierThisRun = {};
    this.weaponMasteryLevels = { ...(opts.weaponMastery ?? {}) };
    this.gold = 12 + (talents.fortune ?? 0) * TALENTS.fortune.perLevelValue;
    this.totalKills = 0;
    this.waveIndex = 0;
    this.revivedThisRun = false;
    this.paused = false;
    this.comboCount = 0;
    this.comboTimer = 0;
    this.maxCombo = 0;
    this.skillDamageDealt = 0;
    this.playerSpeedBoostTimer = 0;
    this.playerSlowTimer = 0;
    this.playerOverdriveTimer = 0;
    this.playerOverdriveMax = 6.5;
    this.playerHealFlashTimer = 0;
    this.playerMagnetPulseTimer = 0;
    this.playerAltarFlashTimer = 0;
    this.playerTempShieldTimer = 0;
    this.lastArenaBanner = null;
    this.altarTickAccum = 0;
    this.ultCutInTimer = 0;
    this.swarmRushTriggered = false;
    this.swarmRushBannerTimer = 0;
    this.shopFreeRerollsUsed = 0;
    this.shopFreeRerollsTotalUsed = 0;
    this.syncGoldBastionHp();
    this.shopGoldRerollsUsed = 0;
    this.playerHp = this.stats.maxHp;

    // V1.35 每日异变特训词条初始化（零后端确定性种子规则）
    if (this.dailyChallenge) {
      if (this.hasDailyMutator('double_overclock')) {
        this.applyItemEffects({ attackSpeedPct: 0.45, skillCdPct: 0.3 });
      }
      if (this.hasDailyMutator('elemental_storm')) {
        this.applyItemEffects({ damagePct: 0.15 });
      }
      if (this.hasDailyMutator('greed_feast')) {
        this.applyItemEffects({ goldBonusPct: 0.8 });
      }
      if (this.hasDailyMutator('glass_cannon')) {
        this.stats.maxHp = Math.max(45, Math.round(this.stats.maxHp * 0.65));
        this.applyItemEffects({ damagePct: 0.4 });
      }
      if (this.hasDailyMutator('melee_only')) {
        this.applyItemEffects({ damagePct: 0.25 });
      }
      if (this.hasDailyMutator('full_rack_start')) {
        this.gold += 80;
      }
      this.playerHp = this.stats.maxHp;
    }

    // 按当前出战英雄或玩家自定义配装装配双初始武器（同时保留英雄自带阶位如影皇灵猫开局双二阶，以及 Lv.5 传家宝二阶！）
    if (this.hasDailyMutator('full_rack_start')) {
      const pool = this.hasDailyMutator('melee_only')
        ? WEAPON_LIST.filter((w) => w.style !== 'ranged')
        : WEAPON_LIST;
      for (let i = 0; i < 4; i++) {
        const picked = pool[Math.floor(this.rng() * pool.length)] ?? WEAPON_LIST[0];
        this.addOrMergeWeapon(picked.id, 2, false);
      }
    } else if (this.hasDailyMutator('mono_armory')) {
      const pool = this.hasDailyMutator('melee_only')
        ? WEAPON_LIST.filter((w) => w.style !== 'ranged')
        : WEAPON_LIST;
      const featuredId =
        this.dailyChallenge?.monoWeaponId && pool.some((w) => w.id === this.dailyChallenge?.monoWeaponId)
          ? this.dailyChallenge.monoWeaponId
          : (pool[Math.floor(this.rng() * pool.length)] ?? WEAPON_LIST[0]).id;
      // 3 把同款二阶自动合成 1 把三阶 + 1 把二阶，开局即可体验极速升阶
      this.addOrMergeWeapon(featuredId, 2, false);
      this.addOrMergeWeapon(featuredId, 2, true);
      this.addOrMergeWeapon(featuredId, 2, false);
    } else if (this.hasDailyMutator('melee_only')) {
      const meleePool = WEAPON_LIST.filter((w) => w.style !== 'ranged');
      this.addOrMergeWeapon(meleePool[0]?.id ?? 'katana', 1, false);
      this.addOrMergeWeapon(meleePool[1]?.id ?? 'dagger', 1, false);
    } else if (opts.customStarterWeaponIds && opts.customStarterWeaponIds.length > 0) {
      opts.customStarterWeaponIds.forEach((defId, idx) => {
        if (WEAPONS[defId]) {
          const heroBaseTier = hero.starterWeapons[idx]?.tier ?? 1;
          const tier = Math.max(heroBaseTier, this.getWeaponMasteryBonuses(defId).startTier) as WeaponTier;
          this.addOrMergeWeapon(defId, tier, false);
        }
      });
    } else {
      for (const sw of hero.starterWeapons) {
        const tier = Math.max(sw.tier, this.getWeaponMasteryBonuses(sw.defId).startTier) as WeaponTier;
        this.addOrMergeWeapon(sw.defId, tier, false);
      }
    }

    this.startWave(0);
  }

  private applyTalentBonuses(talents: TalentLevels): void {
    const vit = talents.vitality ?? 0;
    const might = talents.might ?? 0;
    const agi = talents.agility ?? 0;
    const focus = talents.focus ?? 0;
    const haste = talents.haste ?? 0;

    if (vit > 0) this.stats.maxHp += vit * TALENTS.vitality.perLevelValue;
    if (might > 0) this.stats.damageMult += might * TALENTS.might.perLevelValue;
    if (agi > 0) this.stats.moveSpeed *= 1 + agi * TALENTS.agility.perLevelValue;
    if (focus > 0) this.stats.critBonus += focus * TALENTS.focus.perLevelValue;
    if (haste > 0) {
      this.stats.skillCdMult = Math.max(
        0.4,
        this.stats.skillCdMult * (1 - haste * TALENTS.haste.perLevelValue),
      );
    }
  }

  public startWave(index: number): void {
    const ch = CHAPTERS[this.chapterId];
    this.waveIndex = this.endlessMode ? index : Math.min(index, ch.waves.length - 1);
    const spec = this.getCurrentWaveSpec();
    this.phase = 'combat';
    this.waveTimeLeft = spec.durationSec;
    this.waveElapsedSec = 0;
    this.hpLostThisWave = 0;
    this.pylonsDestroyedThisWave = 0;
    this.spawnTimer = 0.25;
    this.hitstopTimer = 0;
    this.shakeTrauma = 0;
    this.shakeTime = 0;
    this.shakeMagnitude = 0;
    this.camKickX = 0;
    this.camKickY = 0;
    this.shakeGateTimer = 0;
    this.dashCooldown = 0;
    this.eliteSpawnedThisWave = false;
    this.secondEliteSpawnedThisWave = false;
    this.thirdEliteSpawnedThisWave = false;
    this.firstEliteAffixThisWave = null;
    this.elitesAffixesThisWave = [];
    this.eliteChestsDroppedThisWave = 0;
    this.firstEliteSpawnAngle = 0;
    this.secondEliteDelayTimer = 0;
    this.hordeIntroBannerTriggered = false;
    this.antiCampAnchorX = this.arenaW / 2;
    this.antiCampAnchorY = this.arenaH / 2;
    this.antiCampTimer = 0;
    this.lastCritHealTime = -999;
    this.critHealWindowStart = 0;
    this.critHealWindowUsed = 0;
    this.lastSkillCastTime = -999;
    this.cdrWindowStart = 0;
    this.cdrWindowUsed = 0;
    this.waveEligibleGrossGold = 0;
    this.bossEnraged = false;
    this.eliteEscapedLastWave = false;
    this.stationaryTimeSec = 0;
    this.bunkerActiveTimer = 0;
    this.thornsIcdTimer = 0;
    this.novaBatteryTriggeredThisWave = false;
    this.chainDetonatorIcdTimer = 0;
    this.autoDroneCooldown = 1.4;
    this.ultEchoTimer = 0;
    this.momentumDistAccum = 0;
    this.momentumCharged = false;
    this.syncGoldBastionHp();
    // V1.48 相位护盾每波开场直接回满全部层数 + 「量子应急盾」开场临时护盾叠加（确保高层三层圣遗物体验名副其实）
    const guardianShieldBonus = Math.min(2, this.getItemStackCount('guardian_aegis'));
    this.playerShieldCharges = this.stats.phaseShieldMax + guardianShieldBonus;

    this.playerX = this.arenaW / 2;
    this.playerY = this.arenaH / 2;
    this.playerVx = 0;
    this.playerVy = 0;
    const isWaveBoss = Boolean(spec.bossKind || (spec.bossPool && spec.bossPool.length > 0));
    // 过波补给：普通章与无尽前 30 层维持 35% / 65% 友好节奏；无尽 W31+ 收紧至 22% / 58%，保持血线管理压力
    const isDeepEndless = this.endlessMode && index >= 30;
    if (isWaveBoss) {
      const bossPrepFloor = isDeepEndless ? 0.58 : 0.65;
      const bossPrepAdd = isDeepEndless ? 0.36 : 0.5;
      const bossPrepHp = Math.max(
        this.playerHp + Math.round(this.stats.maxHp * bossPrepAdd),
        Math.round(this.stats.maxHp * bossPrepFloor),
      );
      this.playerHp = Math.min(this.stats.maxHp, bossPrepHp);
    } else {
      const waveHealPct = isDeepEndless ? 0.22 : 0.35;
      this.playerHp = Math.min(this.stats.maxHp, this.playerHp + Math.round(this.stats.maxHp * waveHealPct));
    }
    this.playerInvincibleTimer = 0.8;
    this.scarf.reset(this.playerX, this.playerY - 4, this.playerFacingX);

    this.enemies = [];
    this.projectiles = [];
    this.pickups = [];
    this.particles = [];
    this.floatingTexts = [];
    this.afterimages = [];
    this.slashBursts = [];
    this.lightningBolts = [];
    this.beams = [];
    this.shockwaves = [];
    this.rotatingLasers = [];
    this.hazards = [];
    this.ultZones = [];
    this.bossDeathEffects = [];
    this.supplyCrates = [];
    this.arenaRewardOrbs = [];
    this.riskAltar = null;
    this.altarTickAccum = 0;
    this.cratesSpawnedThisWave = 0;
    this.altarRolledThisWave = false;
    this.goblinSpawnedThisWave = false;
    this.bossLines = [];
    this.astrolabeZones = [];
    this.bossDeathLingerTimer = 0;
    this.bossUltTokenOwnerId = null;
    this.bossUltGlobalCooldown = 0;
    this.ultCutInTimer = 0;
    this.swarmRushTriggered = false;
    this.swarmRushBannerTimer = 0;
    this.paused = false;

    for (const w of this.weapons) {
      w.animState = 'idle';
      w.animTimer = 0;
      w.cooldownTimer = 0.15;
      w.offsetAlongAim = 0;
      w.recoilVel = 0;
      w.angleHistory = [];
      w.laserActiveTimer = 0;
      w.laserTickTimer = 0;
      w.arcActive = false;
      w.arcTickTimer = 0;
      w.arcChainPoints = undefined;
    }

    // 第 1 波预刷 4 只温和起步，后续波次预刷 6~8 只确保开局交战节奏；双王协战波净空场地让主角专注双王对决
    const initCount = spec.bossKind2 ? 0 : this.waveIndex === 0 ? 4 : this.ecoMode ? 6 : 8;
    for (let i = 0; i < initCount; i++) {
      const kind = spec.pool[i % spec.pool.length];
      const ang = (i / initCount) * Math.PI * 2 + 0.35;
      this.spawnEnemyAt(kind, this.playerX + Math.cos(ang) * 295, this.playerY + Math.sin(ang) * 245);
    }
    const resolvedBossKind: EnemyKind | undefined =
      spec.bossKind ??
      (spec.bossPool && spec.bossPool.length > 0
        ? spec.bossPool[Math.floor(this.rng() * spec.bossPool.length) % spec.bossPool.length]
        : undefined);
    if (resolvedBossKind) {
      if (spec.bossKind2) {
        // V1.47 双王协战同台：左右错位登场、各 0.72× 血量（抵消后期 AOE/连锁双杀红利）与 0.88× 伤害、副王技能错峰防同帧叠弹
        const leftX = Math.max(150, Math.min(this.arenaW - 150, this.playerX - 235));
        const rightX = Math.max(150, Math.min(this.arenaW - 150, this.playerX + 235));
        const bossY = Math.max(140, Math.min(this.arenaH - 140, this.playerY - 260));
        const b1 = this.spawnEnemyAt(resolvedBossKind, leftX, bossY, false, { hpMultOverride: 0.72 });
        b1.isDuoBoss = true;
        b1.duoBossSlot = 0;
        b1.damage = Math.max(12, Math.round(b1.damage * 0.88));
        b1.goldDrop = Math.max(40, Math.round(b1.goldDrop * 0.72));

        const b2 = this.spawnEnemyAt(spec.bossKind2, rightX, bossY, false, { hpMultOverride: 0.72 });
        b2.isDuoBoss = true;
        b2.duoBossSlot = 1;
        b2.damage = Math.max(12, Math.round(b2.damage * 0.88));
        b2.goldDrop = Math.max(40, Math.round(b2.goldDrop * 0.72));
        // 副王技能节拍 +2.2s 错峰，且跳过同帧首拍技能循环，确保弹幕与位移自然交错
        b2.aiTimer = Math.max(b2.aiTimer, 2.2) + 2.2;
        b2.bossSkillIdx = 1;
      } else {
        const spawnedBoss = this.spawnEnemyAt(resolvedBossKind, this.playerX, this.playerY - 310, false, {
          hpMultOverride: spec.isMidBoss ? 0.25 : undefined,
        });
        if (spec.isMidBoss) {
          spawnedBoss.isMidBoss = true;
          spawnedBoss.damage = Math.max(12, Math.round(spawnedBoss.damage * 0.62));
          spawnedBoss.goldDrop = Math.max(35, Math.round(spawnedBoss.goldDrop * 0.65));
        }
        // V1.34 危机 V（Lv.5）非双王兜底护卫（主线关底已升级为双王协战）
        if (!this.endlessMode && !spec.isMidBoss && this.crisisLevel >= 5) {
          const escortKind = spec.pool[0] ?? 'samurai';
          this.spawnEnemyAt(escortKind, this.playerX + 260, this.playerY - 220, true, {
            hpMultOverride: 0.65,
            isBossLieutenant: true,
          });
        }
      }
    }
  }

  private resolveWaveSpec(waveIdx: number): ChapterWaveSpec {
    if (this.dailyChallenge) {
      const ch = CHAPTERS[this.chapterId];
      const total = this.dailyChallenge.totalWaves;
      const clamped = Math.min(waveIdx, total - 1);
      const base =
        clamped >= total - 1
          ? ch.waves[ch.waves.length - 1]
          : ch.waves[Math.min(clamped, ch.waves.length - 2)];
      const spec: ChapterWaveSpec = { ...base, wave: clamped + 1, pool: [...base.pool] };
      // 清除非第 6/12 波沿用自章节模板的旧中段首领标记，确保每日特训精准在 W6 中段首领 + W12 关底首领发力
      if (spec.wave !== 6 && clamped < total - 1) {
        delete spec.bossKind;
        delete spec.bossKind2;
        delete spec.isMidBoss;
        delete spec.duoTitle;
        if (spec.waveType === 'boss') spec.waveType = 'normal';
      }
      if (this.hasDailyMutator('elite_siege') && (spec.wave === 3 || spec.wave === 9 || spec.wave === 11)) {
        spec.hasElite = true;
        spec.eliteCount = 2;
        spec.eliteStagger = true;
        spec.waveType = 'elite';
      }
      // V1.48 第 6 波：全图鉴 10 位首领中按日随机抽取 1 位中段首领（0.25× 血量 / 0.62× 伤害，打通即可领取 +100 星尘阶段箱）
      if (spec.wave === 6) {
        spec.bossKind = this.dailyChallenge.midBossKind;
        spec.isMidBoss = true;
        spec.waveType = 'boss';
        spec.hasElite = false;
        spec.eliteCount = 0;
        spec.title = '每日中段首领';
        spec.durationSec = Math.max(spec.durationSec, 48);
        spec.maxAlive = Math.min(spec.maxAlive, 28);
      }
      // V1.48 第 12 波：全图鉴 10 位首领按日随机抽取关底（若抽到「双王降临」异变，则升级为 5 对精选生态双王协战）
      if (clamped >= total - 1) {
        spec.bossKind = this.dailyChallenge.finalBossKind;
        spec.isMidBoss = false;
        spec.waveType = 'boss';
        spec.title = '每日关底首领';
        if (this.hasDailyMutator('duo_boss')) {
          const fallbackPartner = CHAPTER_DUO_BOSS_PARTNER[this.chapterId];
          spec.bossKind2 = this.dailyChallenge.finalBossKind2 ?? fallbackPartner.secondary;
          spec.duoTitle = this.dailyChallenge.duoTitle ?? fallbackPartner.duoTitle;
          spec.title = `每日双王 · ${spec.duoTitle}`;
          spec.maxAlive = Math.min(spec.maxAlive, 12);
          spec.durationSec = Math.max(spec.durationSec, 96);
        }
      }
      // V1.48 「狂潮加速」异变：非首领波时长缩短 25%、刷怪速度提升 ~40%，极致快节奏割草
      if (this.hasDailyMutator('swarm_rush') && !spec.bossKind) {
        spec.durationSec = Math.max(16, Math.round(spec.durationSec * 0.75));
        spec.spawnIntervalSec = Math.max(0.18, Number((spec.spawnIntervalSec * 0.72).toFixed(2)));
        spec.maxAlive = Math.min(72, Math.round(spec.maxAlive * 1.3));
      }
      return spec;
    }
    return getWaveSpecForRun(this.chapterId, waveIdx, this.endlessMode, this.crisisLevel);
  }

  public getCurrentWaveSpec(): ChapterWaveSpec {
    return this.resolveWaveSpec(this.waveIndex);
  }

  public getNextWaveSpec(): ChapterWaveSpec {
    return this.resolveWaveSpec(this.waveIndex + 1);
  }

  public getTotalWavesInChapter(): number {
    if (this.dailyChallenge) return this.dailyChallenge.totalWaves;
    return CHAPTERS[this.chapterId].waves.length;
  }

  /** V1.47 获取场上所有存活首领（按双王左右站位 slot 排序；单王时返回长度 1 数组） */
  public getActiveBosses(): EnemyEntity[] {
    const bosses = this.enemies.filter((e) => e.isBoss && e.hp > 0);
    if (bosses.length > 1) {
      bosses.sort((a, b) => (a.duoBossSlot ?? 0) - (b.duoBossSlot ?? 0) || a.id - b.id);
    }
    return bosses;
  }

  public getActiveBoss(): EnemyEntity | null {
    return this.getActiveBosses()[0] ?? null;
  }

  /** V1.47 供实机特效库一键召唤精选「黄金双王 CP」进行实机试打与错峰大招演播 */
  public spawnDuoBossPair(pairId: string): EnemyEntity[] {
    const pair = DUO_BOSS_PAIRS.find((p) => p.id === pairId) ?? DUO_BOSS_PAIRS[0];
    this.bossUltTokenOwnerId = null;
    this.bossUltGlobalCooldown = 0;
    const leftX = Math.max(150, Math.min(this.arenaW - 150, this.playerX - 210));
    const rightX = Math.max(150, Math.min(this.arenaW - 150, this.playerX + 210));
    const bossY = Math.max(140, Math.min(this.arenaH - 140, this.playerY - 190));
    const b1 = this.spawnEnemyAt(pair.primary, leftX, bossY, false, { hpMultOverride: 0.72 });
    b1.isDuoBoss = true;
    b1.duoBossSlot = 0;
    const b2 = this.spawnEnemyAt(pair.secondary, rightX, bossY, false, { hpMultOverride: 0.72 });
    b2.isDuoBoss = true;
    b2.duoBossSlot = 1;
    b2.aiTimer = Math.max(b2.aiTimer, 2.2) + 2.2;
    b2.bossSkillIdx = 1;
    return [b1, b2];
  }

  /** V1.46 获取当前在场的最高血量独立精英战将（用于顶部战将血条展示，放大每局小 Boss 体感！） */
  public getActiveEliteChampion(): EnemyEntity | null {
    let best: EnemyEntity | null = null;
    for (const e of this.enemies) {
      if (e.isElite && !e.isBoss && !e.isBossLieutenant && !e.bossNodeKind && e.hp > 0) {
        if (!best || e.hp > best.hp) best = e;
      }
    }
    return best;
  }

  public hasActiveBossLieutenant(): boolean {
    return this.enemies.some((e) => e.isBossLieutenant && e.hp > 0);
  }

  /**
   * V1.23 精英宝箱与无尽首领三选一祝福抽池：
   * - 无尽首领击杀：优先从未满堆叠上限的无尽圣遗物中抽取（满上限后自动从常规可叠加祝福补齐）
   * - 精英宝箱：始终以常规 9 种金色祝福为主（拿满后继续出可叠加的常规属性祝福，绝不再整盘被无尽圣遗物淹没！）；
   *   在无尽模式下仅保留 15% 小概率在 3 槽中混入 1 张未满上限的无尽圣遗物作为稀有惊喜
   */
  public openBlessingSelection(
    source: 'elite' | 'boss' = 'elite',
    returnPhase: 'combat' | 'shop' = 'combat',
  ): void {
    const underCapEndless = ENDLESS_APEX_BLESSINGS.filter(
      (b) => this.getBlessingStackCount(b.id) < (b.maxStacks ?? 99),
    );
    const repeatableNormal = BLESSINGS.filter(
      (b) => !(b.effects.burnOnCrit && this.stats.burnOnCrit) && !(b.effects.healOnGold && this.stats.healOnGold),
    );
    const picks: BlessingDef[] = [];
    const drawFrom = (src: BlessingDef[], count: number): void => {
      const pool = src.filter((b) => !picks.some((p) => p.id === b.id));
      for (let i = 0; i < count && pool.length > 0; i++) {
        const idx = Math.floor(this.rng() * pool.length);
        picks.push(pool.splice(idx, 1)[0]);
      }
    };

    if (this.endlessMode && source === 'boss') {
      drawFrom(underCapEndless, 3);
      if (picks.length < 3) drawFrom(repeatableNormal, 3 - picks.length);
    } else {
      const unownedNormal = BLESSINGS.filter((b) => !this.ownedBlessings.includes(b.id));
      const luckyEndlessSlot =
        this.endlessMode && underCapEndless.length > 0 && this.rng() < 0.15 ? 1 : 0;
      if (luckyEndlessSlot > 0) drawFrom(underCapEndless, 1);

      const needNormal = 3 - picks.length;
      if (unownedNormal.length >= needNormal) {
        drawFrom(unownedNormal, needNormal);
      } else {
        drawFrom(unownedNormal, unownedNormal.length);
        drawFrom(repeatableNormal, 3 - picks.length);
      }
    }

    this.blessingSource = source;
    this.blessingReturnPhase = returnPhase;
    this.pendingBlessings = picks;
    this.blessingPicksRemaining = 1;
    this.phase = 'blessing';
    this.onSound?.('merge');
  }

  public chooseBlessing(blessingId: string): boolean {
    if (this.phase !== 'blessing') return false;
    const idx = this.pendingBlessings.findIndex((b) => b.id === blessingId);
    if (idx < 0) return false;
    const chosen = this.pendingBlessings.splice(idx, 1)[0];
    this.ownedBlessings.push(chosen.id);
    this.onDiscover?.('blessing', chosen.id);
    this.applyBlessingEffects(chosen);
    this.blessingPicksRemaining -= 1;
    this.onSound?.('buy');

    if (this.blessingPicksRemaining <= 0 || this.pendingBlessings.length === 0) {
      this.pendingBlessings = [];
      this.blessingPicksRemaining = 0;
      const targetPhase = this.blessingReturnPhase;
      this.blessingReturnPhase = 'combat';
      this.blessingSource = 'elite';
      this.phase = targetPhase;
      if (targetPhase === 'combat') {
        this.playerInvincibleTimer = Math.max(this.playerInvincibleTimer, 0.9);
      }
    }
    return true;
  }

  /**
   * 章节通关后「携带当前全部武器/道具/祝福」无缝转入 ∞ 无尽突围（不清零装备！）
   */
  public continueIntoEndless(): boolean {
    if (this.phase !== 'victory') return false;
    this.endlessMode = true;
    this.endlessBossKills += 1;
    this.revivedThisRun = false; // 携装续战进入无尽新旅程，重置 1 次无尽独立广告复活额度
    this.lastClearedBossName = CHAPTERS[this.chapterId].bossName;
    this.gold += Math.round((5 + Math.min(8, this.waveIndex)) * 0.55) + Math.round(this.stats.waveBonusGold * 0.65);
    this.syncGoldBastionHp();
    this.shopGoldRerollsUsed = 0;
    this.shopRerollCost = this.getNextGoldRerollCost();
    this.shopFreeRerollsUsed = 0;
    this.generateShopOffers(true);
    this.openBlessingSelection('boss', 'shop');
    return true;
  }

  /** 看广告「多选 1 张（三选二）」（每局最多 2 次） */
  public grantExtraBlessingPickWithAd(): boolean {
    if (this.phase !== 'blessing' || this.blessingExtraAdsUsed >= 2) return false;
    if (this.pendingBlessings.length <= this.blessingPicksRemaining) return false;
    this.blessingExtraAdsUsed += 1;
    this.blessingPicksRemaining += 1;
    this.onSound?.('merge');
    return true;
  }

  /** 开发期数值模拟辅助：按 ID 赋予指定商店模组（严格走正式 applyItemEffects 逻辑） */
  public grantItemForSim(itemId: string): boolean {
    const item = ITEMS.find((it) => it.id === itemId);
    if (!item) return false;
    this.ownedItems.push(item.id);
    this.applyItemEffects(item.effects);
    this.syncGoldBastionHp();
    return true;
  }

  /** 开发期数值模拟辅助：按 ID 赋予指定常规祝福或无尽圣遗物（严格走正式 applyBlessingEffects 逻辑） */
  public grantBlessingForSim(blessingId: string): boolean {
    const b =
      BLESSINGS.find((it) => it.id === blessingId) ??
      ENDLESS_APEX_BLESSINGS.find((it) => it.id === blessingId);
    if (!b) return false;
    this.ownedBlessings.push(b.id);
    this.applyBlessingEffects(b);
    this.syncGoldBastionHp();
    return true;
  }

  /** 开发期数值模拟辅助：设置当前持有金币并同步黄金壁垒生命加成 */
  public setGoldForSim(amount: number): void {
    this.gold = Math.max(0, Math.round(amount));
    this.syncGoldBastionHp();
    this.playerHp = Math.min(this.stats.maxHp, Math.max(this.playerHp, this.stats.maxHp));
  }

  /** V1.48 常规重复祝福超限突破倍率（第 1~2 层 100% 满阶，第 3 层 80%、第 4 层 65%、第 5 层起平滑保底 50%，稳稳优于单件商店模组；无尽圣遗物不递减） */
  public getBlessingDiminishScale(b: BlessingDef, ownedBeforePick: number): number {
    if (typeof b.maxStacks === 'number') return 1;
    const prevStacks = Math.max(0, Math.floor(ownedBeforePick));
    if (prevStacks <= 1) return 1;
    if (prevStacks === 2) return 0.8;
    if (prevStacks === 3) return 0.65;
    return Math.max(0.5, 1 / (1 + 0.22 * (prevStacks - 1)));
  }

  /** 按递减倍率精确计算单次拾取祝福的实际生效数值（引擎应用与 UI 卡面共用，确保 0 偏差） */
  private computeScaledBlessingEffects(b: BlessingDef, prevStacks: number): { scale: number; effects: BlessingDef['effects'] } {
    const eff = b.effects;
    const scale = this.getBlessingDiminishScale(b, prevStacks);
    if (scale >= 0.999) {
      return { scale: 1, effects: { ...eff } };
    }
    return {
      scale,
      effects: {
        ...eff,
        maxHp: eff.maxHp ? Math.max(4, Math.round(eff.maxHp * scale)) : undefined,
        damagePct: eff.damagePct ? +(eff.damagePct * scale).toFixed(4) : undefined,
        attackSpeedPct: eff.attackSpeedPct ? +(eff.attackSpeedPct * scale).toFixed(4) : undefined,
        moveSpeedPct: eff.moveSpeedPct ? +(eff.moveSpeedPct * scale).toFixed(4) : undefined,
        critPct: eff.critPct ? +(eff.critPct * scale).toFixed(4) : undefined,
        lifesteal: eff.lifesteal ? Math.max(1, Math.round(eff.lifesteal * scale)) : undefined,
        armor: eff.armor ? Math.max(1, Math.round(eff.armor * scale)) : undefined,
        pickupRangePct: eff.pickupRangePct ? +(eff.pickupRangePct * scale).toFixed(4) : undefined,
        dodgePct: eff.dodgePct ? +(eff.dodgePct * scale).toFixed(4) : undefined,
        skillCdPct: eff.skillCdPct ? +(eff.skillCdPct * scale).toFixed(4) : undefined,
        goldBonusPct: eff.goldBonusPct ? +(eff.goldBonusPct * scale).toFixed(4) : undefined,
        bonusPierce: eff.bonusPierce ? Math.max(1, Math.round(eff.bonusPierce * scale)) : undefined,
        healOnSkill: eff.healOnSkill ? Math.max(1, Math.round(eff.healOnSkill * scale)) : undefined,
      },
    };
  }

  /** 查询下一次选取指定祝福时的实际收益与递减状态，供祝福卡面动态展示 */
  public getNextBlessingPreview(blessingId: string): BlessingNextPreview | null {
    const b =
      BLESSINGS.find((it) => it.id === blessingId) ??
      ENDLESS_APEX_BLESSINGS.find((it) => it.id === blessingId);
    if (!b) return null;
    const ownedStacks = this.getBlessingStackCount(b.id);
    const { scale, effects } = this.computeScaledBlessingEffects(b, ownedStacks);
    return {
      ownedStacks,
      nextStack: ownedStacks + 1,
      scale,
      isDiminished: scale < 0.999,
      effectiveEffects: effects,
    };
  }

  private applyBlessingEffects(b: BlessingDef): void {
    const totalOwned = this.ownedBlessings.filter((id) => id === b.id).length;
    const prevStacks = Math.max(0, totalOwned - 1);
    const { effects: eff } = this.computeScaledBlessingEffects(b, prevStacks);

    this.applyItemEffects({
      maxHp: eff.maxHp,
      damagePct: eff.damagePct,
      attackSpeedPct: eff.attackSpeedPct,
      moveSpeedPct: eff.moveSpeedPct,
      critPct: eff.critPct,
      lifesteal: eff.lifesteal,
      armor: eff.armor,
      pickupRangePct: eff.pickupRangePct,
      dodgePct: eff.dodgePct,
      skillCdPct: eff.skillCdPct,
      goldBonusPct: eff.goldBonusPct,
      bonusPierce: eff.bonusPierce,
    });

    if (eff.burnOnCrit) this.stats.burnOnCrit = true;
    if (eff.healOnSkill) this.stats.healOnSkill += eff.healOnSkill;
    if (eff.healOnGold) this.stats.healOnGold = true;
    if (eff.phaseShieldStacks) {
      this.stats.phaseShieldMax += eff.phaseShieldStacks;
      this.playerShieldCharges += eff.phaseShieldStacks;
    }
    if (eff.goldToHpRate) {
      this.stats.goldToHpRate += eff.goldToHpRate;
      this.syncGoldBastionHp();
    }
    if (eff.hpToDamageRatio) this.stats.hpToDamageRatio += eff.hpToDamageRatio;
    if (eff.bossDamagePct) this.stats.bossDamagePct += eff.bossDamagePct;
    // V1.32 无尽狂契承伤改为每层加算（+10%/层，三层合计 +30%，消除旧版三层 ×1.521 碰一下即秒杀断层）
    if (eff.damageTakenPct) this.stats.damageTakenMult += eff.damageTakenPct;
  }

  /**
   * 装备新武器、与同名同阶武器合成为更高阶，或通过「超限核心」对满 4 阶武器执行超限锻造 (+1)
   * V1.25 彻底解耦「超限核心」与「常规换装武器」：仅 isOverclockPurchase=true 且无尽模式才触发超限，
   * 常规 T1~T4 武器卡在有空槽位时必定作为独立新武器装入，方便凑多把同款神装与 6 羁绊！
   */
  public addOrMergeWeapon(
    defId: string,
    tier: WeaponTier = 1,
    allowMerge = true,
    isOverclockPurchase = false,
  ): 'equipped' | 'merged' | 'overclocked' | 'full' {
    // 1. 无尽专属「超限核心」购买：对最低超限级的同名 4 阶武器执行 +1 超限
    if (isOverclockPurchase) {
      if (!this.endlessMode) return 'full';
      const t4Matches = this.weapons
        .filter((w) => w.defId === defId && w.tier === 4)
        .sort((a, b) => a.overclockLevel - b.overclockLevel);
      if (t4Matches.length > 0) {
        t4Matches[0].overclockLevel += 1;
        this.onSound?.('merge');
        return 'overclocked';
      }
      return 'full';
    }

    // 2. 常规武器优先检查能否与已有同名同阶武器直接合成（最高 4 阶）
    if (allowMerge && tier < 4) {
      const match = this.weapons.find((w) => w.defId === defId && w.tier === tier);
      if (match) {
        match.tier = (match.tier + 1) as WeaponTier;
        this.onSound?.('merge');
        // 连锁合成（如果升级后又凑齐一对）
        if (match.tier < 4) {
          const second = this.weapons.find(
            (w) => w.uid !== match.uid && w.defId === defId && w.tier === match.tier,
          );
          if (second) {
            match.tier = (match.tier + 1) as WeaponTier;
            match.damageDealt += second.damageDealt;
            match.overclockLevel += second.overclockLevel;
            this.weapons = this.weapons.filter((w) => w.uid !== second.uid);
          }
        }
        const prevMax = this.weaponMaxTierThisRun[defId] ?? 0;
        if (match.tier > prevMax) this.weaponMaxTierThisRun[defId] = match.tier;
        if (this.hasDailyMutator('forge_frenzy')) {
          this.gold += 15;
          this.goldEarnedThisRun += 15;
          this.syncGoldBastionHp();
        }
        return 'merged';
      }
    }

    if (this.weapons.length >= MAX_WEAPONS) return 'full';

    this.weapons.push({
      uid: this.nextId++,
      defId,
      tier,
      overclockLevel: 0,
      cooldownTimer: 0.2,
      mountX: this.playerX,
      mountY: this.playerY,
      aimAngle: 0,
      renderAngle: 0,
      offsetAlongAim: 0,
      recoilVel: 0,
      muzzleFlashTimer: 0,
      animState: 'idle',
      animTimer: 0,
      swingDir: this.weapons.length % 2 === 0 ? 1 : -1,
      attackTargetAngle: 0,
      hitIdsThisSwing: new Set(),
      angleHistory: [],
      damageDealt: 0,
      shotsFired: 0,
    });
    const prevMax = this.weaponMaxTierThisRun[defId] ?? 0;
    if (tier > prevMax) this.weaponMaxTierThisRun[defId] = tier;
    this.onDiscover?.('weapon', defId);
    return 'equipped';
  }

  /**
   * V1.48 武器实际回收价（单一事实来源，供商店卡面与 sellWeapon 共用）：
   * - 普通章节：保持 60% 基础阶数回收价不变；
   * - 无尽模式：同步当波商店通胀（阶数 32% + 每级超限 8.5% 残值，10 级后平滑软上限），
   *   既让高层神阶超限武器卖旧换新有合理残值，又严格低于当波买入价（零买卖套利漏洞）！
   */
  public getWeaponSellValue(w: { defId: string; tier: WeaponTier; overclockLevel: number }): number {
    const def = WEAPONS[w.defId];
    if (!def) return 8;
    const ocLv = w.tier >= 4 ? Math.max(0, Math.floor(w.overclockLevel)) : 0;
    const baseRefund = getWeaponSellPrice(w.defId, w.tier, ocLv);
    if (!this.endlessMode) return baseRefund;

    const tierPriceNow = this.getInflatedShopPrice(Math.round(def.price * TIER_META[w.tier].priceMult));
    const tierSell = Math.round(tierPriceNow * 0.32);
    const effOc = ocLv <= 10 ? ocLv : 10 + (ocLv - 10) * 0.5;
    const ocUnitNow = this.getInflatedShopPrice(Math.round(def.price * 2.15));
    const ocSell = ocLv > 0 ? Math.round(ocUnitNow * 0.085 * effOc) : 0;
    return Math.max(baseRefund, tierSell + ocSell);
  }

  /** 出售多余武器腾出槽位凑羁绊（至少保留 1 把武器，返还当波合理残值） */
  public sellWeapon(uid: number): number {
    if (this.phase !== 'shop' || this.weapons.length <= 1) return 0;
    const idx = this.weapons.findIndex((w) => w.uid === uid);
    if (idx < 0) return 0;
    const w = this.weapons[idx];
    const refund = this.getWeaponSellValue(w);
    this.weapons.splice(idx, 1);
    this.gold += refund;
    this.syncGoldBastionHp();
    this.onSound?.('gold');
    return refund;
  }

  /** 锁定/解锁黑市商品（锁定的商品刷新与跨波次都会保留） */
  public toggleLockOffer(offerId: number): boolean {
    if (this.phase !== 'shop') return false;
    const offer = this.shopOffers.find((o) => o.offerId === offerId);
    if (!offer || offer.sold) return false;
    offer.locked = !offer.locked;
    return offer.locked;
  }

  public canBuyOffer(offer: ShopOffer): boolean {
    if (offer.sold || this.gold < offer.price) return false;
    if (offer.kind === 'item') {
      const def = ITEM_BY_ID[offer.defId];
      if (def?.maxStacks && this.getItemStackCount(def.id) >= def.maxStacks) return false;
      return true;
    }
    // 无尽专属超限核心卡：需要已拥有同名 4 阶武器
    if (offer.isOverclock) {
      return this.endlessMode && this.weapons.some((w) => w.defId === offer.defId && w.tier === 4);
    }
    const tier = offer.tier ?? 1;
    if (this.weapons.length < MAX_WEAPONS) return true;
    return tier < 4 && this.weapons.some((w) => w.defId === offer.defId && w.tier === tier);
  }

  public buyShopOffer(offerId: number): 'bought' | 'merged' | 'overclocked' | 'failed' {
    if (this.phase !== 'shop') return 'failed';
    const offer = this.shopOffers.find((o) => o.offerId === offerId);
    if (!offer || !this.canBuyOffer(offer)) return 'failed';

    this.gold -= offer.price;
    this.syncGoldBastionHp();
    offer.sold = true;

    if (offer.kind === 'weapon') {
      const res = this.addOrMergeWeapon(offer.defId, offer.tier ?? 1, true, Boolean(offer.isOverclock));
      if (res === 'equipped') this.onSound?.('buy');
      if (res === 'merged') return 'merged';
      if (res === 'overclocked') return 'overclocked';
      return 'bought';
    }

    const item = ITEMS.find((it) => it.id === offer.defId);
    if (item) {
      this.ownedItems.push(item.id);
      this.applyItemEffects(item.effects);
      this.onSound?.('buy');
    }
    return 'bought';
  }

  private applyItemEffects(eff: (typeof ITEMS)[number]['effects']): void {
    if (eff.maxHp) {
      this.stats.maxHp = Math.max(40, this.stats.maxHp + eff.maxHp);
      this.playerHp = Math.max(1, Math.min(this.stats.maxHp, this.playerHp + Math.max(0, eff.maxHp)));
    }
    if (eff.damagePct) this.stats.damageMult = Math.max(0.45, this.stats.damageMult + eff.damagePct);
    if (eff.attackSpeedPct) this.stats.attackSpeedMult = Math.max(0.45, this.stats.attackSpeedMult + eff.attackSpeedPct);
    if (eff.moveSpeedPct) this.stats.moveSpeed = Math.max(125, this.stats.moveSpeed * (1 + eff.moveSpeedPct));
    if (eff.critPct) this.stats.critBonus = Math.max(0, this.stats.critBonus + eff.critPct);
    if (eff.lifesteal) this.stats.lifesteal = Math.max(0, this.stats.lifesteal + eff.lifesteal);
    if (eff.armor) this.stats.armor = Math.max(0, this.stats.armor + eff.armor);
    if (eff.pickupRangePct) this.stats.pickupRange = Math.max(55, this.stats.pickupRange * (1 + eff.pickupRangePct));
    if (eff.dodgePct) this.stats.dodgeChance = Math.max(0, Math.min(0.55, this.stats.dodgeChance + eff.dodgePct));
    if (eff.skillCdPct) this.stats.skillCdMult = Math.max(0.4, this.stats.skillCdMult * (1 - eff.skillCdPct));
    if (eff.goldBonusPct) this.stats.goldBonusPct = Math.max(-0.3, this.stats.goldBonusPct + eff.goldBonusPct);
    if (eff.bonusPierce) this.stats.bonusPierce = Math.max(0, this.stats.bonusPierce + eff.bonusPierce);
    if (eff.waveBonusGold) this.stats.waveBonusGold = Math.max(0, this.stats.waveBonusGold + eff.waveBonusGold);
  }

  /**
   * V1.25 常规与无尽统一经济收敛：
   * - 常规模式：34% 起步随波次温和收紧至最低 20%，杜绝前中期过度印钱“两波齐装、五波挂机”
   * - 无尽模式：34% 起步每层 -1% 最低 20%，与常规模式自然衔接
   */
  public getEndlessGoldDropChance(): number {
    if (!this.endlessMode) return Math.max(0.2, 0.34 - this.waveIndex * 0.012);
    return Math.max(0.2, 0.34 - this.waveIndex * 0.01);
  }

  /** 无尽模式单枚金币收益系数（92% 起步，随层数衰减至最低 72%，保障高层超限购买力闭环） */
  public getEndlessGoldValueMult(): number {
    if (!this.endlessMode) return 1;
    return Math.max(0.72, 0.92 - Math.max(0, this.waveIndex - 2) * 0.012);
  }

  /**
   * V1.29 波次通胀公式：
   * - 常规模式：+13%/波 + 2*(w-1)，对齐 12/15 波毕业节奏
   * - 无尽模式 W1~W30：保留原有温和指数增长（+13%/波 叠加 1.046^(w-8)）
   * - 无尽模式 W31+：锚定 W30 物价改线性 +2.5%/波，彻底消除高层物价飙到数万买不起的死循环
   */
  public getInflatedShopPrice(basePrice: number): number {
    const wave = this.waveIndex + 1;
    if (this.endlessMode) {
      if (wave <= 30) {
        const baseInflated = basePrice * (1 + (wave - 1) * 0.13) + (wave - 1) * 2;
        const endlessFactor = Math.pow(1.046, Math.max(0, wave - 8));
        return Math.max(basePrice, Math.round(baseInflated * endlessFactor));
      }
      const w30Price = Math.max(
        basePrice,
        Math.round((basePrice * (1 + 29 * 0.13) + 29 * 2) * Math.pow(1.046, 22)),
      );
      return Math.max(basePrice, Math.round(w30Price * (1 + 0.025 * (wave - 30))));
    }
    const totalWaves = this.getTotalWavesInChapter();
    const lateStart = Math.max(10, totalWaves - 2);
    const baseInflated = basePrice * (1 + (wave - 1) * 0.13) + (wave - 1) * 2;
    const lateMult = wave > lateStart ? 1 + (wave - lateStart) * 0.08 : 1;
    const discountMult = this.hasDailyMutator('fate_shelf') ? 0.7 : 1;
    return Math.max(4, Math.round(Math.max(basePrice, Math.round(baseInflated * lateMult)) * discountMult));
  }

  public getNextGoldRerollCost(): number {
    const crisisExtra = !this.endlessMode ? CRISIS_LEVELS[this.crisisLevel].rerollExtraCost : 0;
    const baseCosts = [14 + this.waveIndex * 4 + crisisExtra, 32 + this.waveIndex * 7 + crisisExtra];
    return baseCosts[Math.min(this.shopGoldRerollsUsed, baseCosts.length - 1)];
  }

  public canGoldRerollShop(): boolean {
    if (this.hasDailyMutator('fate_shelf')) return false;
    return (
      this.phase === 'shop' &&
      this.shopGoldRerollsUsed < this.maxGoldRerollsPerWave &&
      this.gold >= this.shopRerollCost
    );
  }

  /** 本局广告刷新总上限：普通模式限 5 次；无尽模式起步 5 次，每击败 1 位无尽首领补充 +1 次 */
  public getMaxAdRerollsForRun(): number {
    return this.baseMaxAdRerollsPerRun + (this.endlessMode ? this.endlessBossKills : 0);
  }

  public getRemainingAdRerollsForRun(): number {
    return Math.max(0, this.getMaxAdRerollsForRun() - this.shopFreeRerollsTotalUsed);
  }

  public canAdRerollShop(): boolean {
    return (
      this.phase === 'shop' &&
      this.shopFreeRerollsUsed < this.maxAdRerollsPerWave &&
      this.shopFreeRerollsTotalUsed < this.getMaxAdRerollsForRun()
    );
  }

  public rerollShop(freeViaAd = false): boolean {
    if (this.phase !== 'shop') return false;
    if (freeViaAd) {
      if (!this.canAdRerollShop()) return false;
      this.shopFreeRerollsUsed += 1;
      this.shopFreeRerollsTotalUsed += 1;
    } else {
      if (!this.canGoldRerollShop()) return false;
      this.gold -= this.shopRerollCost;
      this.syncGoldBastionHp();
      this.shopGoldRerollsUsed += 1;
      this.shopRerollCost = this.getNextGoldRerollCost();
    }
    this.shopRerollsUsedThisRun += 1;
    this.generateShopOffers(true);
    this.onSound?.('buy');
    return true;
  }

  /**
   * V1.25 动态黑市槽位编排器（借鉴《土豆兄弟》前期保武器 → 中后期倾斜词条 + 三层武器亲和池 + 未锁定卡随机洗牌）：
   * - W1~W2（未满6槽）：保底 2 武器 + 1 模组，余槽 65% 武器 / 35% 模组（实际 2~3 武器 + 1~2 模组）
   * - W3~W5（未满6槽）：保底 1 武器 + 1 模组，余槽 48% 武器 / 52% 模组
   * - W6+（未满6槽）：保底 1 武器 + 1 模组，余槽 35% 武器 / 65% 模组
   * - 满 6 槽未全神：保底 1 可合成武器 + 1 模组，余槽 32% 换装武器 / 68% 去重模组
   * - 满 6 神装（普通）：保底 1 高阶换装武器 + 2 模组，余槽 20% 换装武器 / 80% 去重模组
   * - 满 6 神装（无尽）：保底 1 公平 6 槽超限核心 + 2 模组，余槽 55% 高阶换装武器 / 45% 去重模组
   * - 锁定商品保持原位不动，其余新生成卡片按 Fisher-Yates 洗牌随机排布，同轮模组互不重复
   */
  private generateShopOffers(preserveLocked = true): void {
    const lockedBySlot = new Map<number, ShopOffer>();
    if (preserveLocked) {
      for (let idx = 0; idx < Math.min(4, this.shopOffers.length); idx++) {
        const o = this.shopOffers[idx];
        if (!o.sold && o.locked) {
          lockedBySlot.set(idx, o);
        }
      }
    }
    const kept: ShopOffer[] = Array.from(lockedBySlot.values());
    const usedItemIds = new Set<string>(kept.filter((o) => o.kind === 'item').map((o) => o.defId));
    const wave = this.waveIndex + 1;
    const tierChance = this.endlessMode
      ? Math.min(0.32, this.waveIndex * 0.045)
      : Math.min(0.46, this.waveIndex * 0.062);
    const needed = Math.max(0, 4 - kept.length);
    const slotsFull = this.weapons.length >= MAX_WEAPONS;
    const mergeableOwned = this.weapons
      .filter((w) => w.tier < 4)
      .sort((a, b) => b.tier - a.tier);
    const allTier4Full = slotsFull && mergeableOwned.length === 0;

    // 三层武器抽池（借鉴《土豆兄弟》Same Weapon / Same Tag / All Weapons，W1~W4 前期额外提升亲和）
    const synCounts = new Map<string, number>();
    const ownedDefIds = new Set<string>();
    for (const w of this.weapons) {
      ownedDefIds.add(w.defId);
      for (const tag of WEAPONS[w.defId]?.tags ?? []) {
        synCounts.set(tag, (synCounts.get(tag) ?? 0) + 1);
      }
    }
    const desiredTags = new Set<string>();
    for (const [tag, cnt] of synCounts.entries()) {
      if (cnt > 0 && cnt < 6) desiredTags.add(tag);
    }
    const activeWeaponPool = this.hasDailyMutator('melee_only')
      ? WEAPON_LIST.filter((w) => w.style !== 'ranged')
      : WEAPON_LIST;
    const sameWeaponPool = activeWeaponPool.filter((def) => ownedDefIds.has(def.id));
    const sameTagPool = activeWeaponPool.filter(
      (def) => !ownedDefIds.has(def.id) && def.tags.some((t) => desiredTags.has(t)),
    );

    const pickWeightedWeapon = () => {
      // V1.48 每日特训「专精军械」：商店 45% 概率直出今日专精武器，极速冲击神阶
      if (this.hasDailyMutator('mono_armory') && this.dailyChallenge?.monoWeaponId) {
        const featured = activeWeaponPool.find((def) => def.id === this.dailyChallenge?.monoWeaponId);
        if (featured && this.rng() < 0.45) {
          return featured;
        }
      }
      const earlyBonus = wave <= 4 ? 0.1 : 0;
      const sameWeaponChance = 0.25 + earlyBonus;
      const sameTagChance = 0.25 + earlyBonus;
      const r = this.rng();
      if (r < sameWeaponChance && sameWeaponPool.length > 0) {
        return sameWeaponPool[Math.floor(this.rng() * sameWeaponPool.length)];
      }
      if (r < sameWeaponChance + sameTagChance) {
        if (sameTagPool.length > 0) {
          return sameTagPool[Math.floor(this.rng() * sameTagPool.length)];
        }
        if (sameWeaponPool.length > 0) {
          return sameWeaponPool[Math.floor(this.rng() * sameWeaponPool.length)];
        }
      }
      return activeWeaponPool[Math.floor(this.rng() * activeWeaponPool.length)] ?? WEAPON_LIST[0];
    };

    const rollSwapWeaponTier = (): WeaponTier => {
      const r = this.rng();
      const boost = this.hasDailyMutator('forge_frenzy') ? 0.25 : 0;
      if (this.endlessMode && wave >= 15) {
        return r < 0.3 + boost ? 4 : r < 0.85 ? 3 : 2;
      }
      if (wave >= 10) {
        return r < 0.55 + boost ? 3 : 2;
      }
      if (wave >= 6) {
        return r < 0.2 + boost ? 3 : r < 0.85 ? 2 : 1;
      }
      return r < tierChance + boost ? 2 : 1;
    };

    const pickUniqueItem = () => {
      const eligible = ITEMS.filter(
        (it) => !usedItemIds.has(it.id) && (!it.maxStacks || this.getItemStackCount(it.id) < it.maxStacks),
      );
      const pool = eligible.length > 0 ? eligible : ITEMS.filter((it) => !it.maxStacks || this.getItemStackCount(it.id) < it.maxStacks);
      const safePool = pool.length > 0 ? pool : ITEMS;
      // V1.34 构筑连贯性权重：40 件大池下对已持有且未满上限的道具小幅提权 +18%，保证成型流畅
      let totalW = 0;
      const weights = safePool.map((it) => {
        const w = this.getItemStackCount(it.id) > 0 ? 1.18 : 1.0;
        totalW += w;
        return w;
      });
      let roll = this.rng() * totalW;
      let chosen = safePool[0];
      for (let idx = 0; idx < safePool.length; idx++) {
        roll -= weights[idx];
        if (roll <= 0) {
          chosen = safePool[idx];
          break;
        }
      }
      usedItemIds.add(chosen.id);
      return chosen;
    };

    type SlotRole = 'overclock' | 'merge' | 'swap_weapon' | 'weapon' | 'item';
    const hasKeptOverclock = kept.some((o) => o.kind === 'weapon' && o.isOverclock);
    const hasKeptMerge = kept.some(
      (o) =>
        o.kind === 'weapon' &&
        !o.isOverclock &&
        mergeableOwned.some((w) => w.defId === o.defId && w.tier === (o.tier ?? 1)),
    );
    const keptRegularWeapons = kept.filter((o) => o.kind === 'weapon' && !o.isOverclock).length;
    const keptItems = kept.filter((o) => o.kind === 'item').length;

    const slotPlan: SlotRole[] = [];
    const pushUpTo = (role: SlotRole, count: number) => {
      for (let k = 0; k < count && slotPlan.length < needed; k++) {
        slotPlan.push(role);
      }
    };

    if (allTier4Full) {
      if (this.endlessMode) {
        if (!hasKeptOverclock) pushUpTo('overclock', 1);
        pushUpTo('item', Math.max(0, 2 - keptItems));
        while (slotPlan.length < needed) {
          slotPlan.push(this.rng() < 0.55 ? 'swap_weapon' : 'item');
        }
      } else {
        if (keptRegularWeapons < 1) pushUpTo('swap_weapon', 1);
        pushUpTo('item', Math.max(0, 2 - keptItems));
        while (slotPlan.length < needed) {
          slotPlan.push(this.rng() < 0.2 ? 'swap_weapon' : 'item');
        }
      }
    } else if (slotsFull && mergeableOwned.length > 0) {
      if (!hasKeptMerge) pushUpTo('merge', 1);
      pushUpTo('item', Math.max(0, 1 - keptItems));
      while (slotPlan.length < needed) {
        slotPlan.push(this.rng() < 0.32 ? 'swap_weapon' : 'item');
      }
    } else {
      const guaranteedWeapons = wave <= 2 ? 2 : 1;
      const freeWeaponChance = wave <= 2 ? 0.65 : wave <= 5 ? 0.48 : 0.35;
      pushUpTo('weapon', Math.max(0, guaranteedWeapons - keptRegularWeapons));
      pushUpTo('item', Math.max(0, 1 - keptItems));
      while (slotPlan.length < needed) {
        slotPlan.push(this.rng() < freeWeaponChance ? 'weapon' : 'item');
      }
    }

    const generated: ShopOffer[] = [];
    for (let i = 0; i < needed; i++) {
      const role = slotPlan[i] ?? 'item';
      if (role === 'overclock') {
        // V1.24 消除稳定排序偏向左侧前 3 槽的偏差：按最低超限等级全 6 槽完全等概率公平抽取！
        let minOc = Infinity;
        for (const w of this.weapons) {
          if (w.overclockLevel < minOc) minOc = w.overclockLevel;
        }
        const lowestPool = this.weapons.filter((w) => w.overclockLevel === minOc);
        const pickPool = lowestPool.length >= 2 || this.rng() < 0.7 ? lowestPool : this.weapons;
        const targetW = pickPool[Math.floor(this.rng() * pickPool.length)] ?? this.weapons[0];
        const def = WEAPONS[targetW.defId] ?? WEAPON_LIST[0];
        const ocPriceBase = Math.round(def.price * 2.15 * (1 + targetW.overclockLevel * 0.04));
        generated.push({
          offerId: this.nextId++,
          kind: 'weapon',
          defId: def.id,
          tier: 4,
          isOverclock: true,
          price: this.getInflatedShopPrice(ocPriceBase),
          sold: false,
          locked: false,
        });
      } else if (role === 'merge') {
        const highest = mergeableOwned[0];
        const def = WEAPONS[highest.defId] ?? WEAPON_LIST[0];
        const tier = highest.tier;
        generated.push({
          offerId: this.nextId++,
          kind: 'weapon',
          defId: def.id,
          tier,
          price: this.getInflatedShopPrice(Math.round(def.price * TIER_META[tier].priceMult)),
          sold: false,
          locked: false,
        });
      } else if (role === 'swap_weapon') {
        const def = pickWeightedWeapon();
        const tier = rollSwapWeaponTier();
        generated.push({
          offerId: this.nextId++,
          kind: 'weapon',
          defId: def.id,
          tier,
          price: this.getInflatedShopPrice(Math.round(def.price * TIER_META[tier].priceMult)),
          sold: false,
          locked: false,
        });
      } else if (role === 'weapon') {
        const def = pickWeightedWeapon();
        const tier: WeaponTier = this.rng() < tierChance ? 2 : 1;
        generated.push({
          offerId: this.nextId++,
          kind: 'weapon',
          defId: def.id,
          tier,
          price: this.getInflatedShopPrice(Math.round(def.price * TIER_META[tier].priceMult)),
          sold: false,
          locked: false,
        });
      } else {
        const item = pickUniqueItem();
        generated.push({
          offerId: this.nextId++,
          kind: 'item',
          defId: item.id,
          price: this.getInflatedShopPrice(item.price),
          sold: false,
          locked: false,
        });
      }
    }

    // Fisher-Yates 洗牌未锁定的新卡片，打破“永远左武器右模组”的刻板排布
    for (let i = generated.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      const tmp = generated[i];
      generated[i] = generated[j];
      generated[j] = tmp;
    }

    // 锁定商品稳稳留在原槽位，新洗牌卡片依次填入其余空槽位
    const finalOffers: ShopOffer[] = [];
    let genIdx = 0;
    for (let slot = 0; slot < 4; slot++) {
      const lockedOffer = lockedBySlot.get(slot);
      if (lockedOffer) {
        finalOffers.push(lockedOffer);
      } else if (genIdx < generated.length) {
        finalOffers.push(generated[genIdx++]);
      }
    }
    this.shopOffers = finalOffers;
  }

  public enterNextWaveFromShop(): void {
    if (this.phase !== 'shop') return;
    this.startWave(this.waveIndex + 1);
  }

  public reviveWithAd(): boolean {
    if (this.phase !== 'defeat' || this.revivedThisRun) return false;
    this.revivedThisRun = true;
    this.playerHp = this.stats.maxHp;
    this.playerInvincibleTimer = 2.6;
    this.phase = 'combat';

    // 震飞/清除周围 260px 常规妖灵（保留 Boss、猫神护盾充能塔与阴阳双子望舒不被白嫖误删），并清空敌弹/红圈/旋转激光/预警线/星盘
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      const d = Math.hypot(e.x - this.playerX, e.y - this.playerY);
      if (d < 260) {
        if (e.isBoss || e.bossNodeKind === 'moon_twin') {
          const ang = Math.atan2(e.y - this.playerY, e.x - this.playerX);
          e.knockVx = Math.cos(ang) * 420;
          e.knockVy = Math.sin(ang) * 420;
        } else if (!e.bossPylon) {
          this.spawnBurstParticles(e.x, e.y, '#22d3ee', 8);
          this.enemies.splice(i, 1);
        }
      }
    }
    this.projectiles = this.projectiles.filter((p) => !p.fromEnemy);
    this.hazards = [];
    this.rotatingLasers = [];
    this.bossLines = [];
    this.astrolabeZones = [];
    this.emitRing(this.playerX, this.playerY, '#22d3ee', 140);
    this.triggerShake(0.3, 8);
    this.onSound?.('merge');
    return true;
  }

  public triggerActiveSkill(input: InputState): boolean {
    return this.triggerDashSlash(input);
  }

  /**
   * 英雄专属主动技能分发（Space 空格 / 鼠标左键触发）
   * - 星刃猫侠：⚡ 瞬步斩（高速闪现 + 前方大弧星刃斩）
   * - 赤焰狐忍：🔥 烈焰旋风斩（360° 双环火刃旋风 + 1.6s 疾风加速）
   * - 雷霆机甲猫：🌩️ 电磁震荡（250px 超大电磁震荡击退 + 清除周围敌弹 + 短暂护盾）
   * - 影皇灵猫：🌌 影阵双斩（虚空瞬步 + 起点与终点双点引爆紫金影阵）
   */
  /** 是否存在阻塞冷却与再次施法的引导/附体持续型大招（影皇脱手影阵 blocksCooldown=false，释放即转 CD） */
  public hasBlockingActiveUlt(): boolean {
    for (let i = 0; i < this.ultZones.length; i++) {
      const z = this.ultZones[i];
      if (z.life > 0 && z.blocksCooldown !== false) return true;
    }
    return false;
  }

  /** 返回当前阻塞型持续大招剩余生效时间（用于技能键外圈金色进度条；影皇脱手影阵不计入） */
  public getActiveUltRemaining(): { life: number; maxLife: number } | null {
    let best: { life: number; maxLife: number } | null = null;
    for (let i = 0; i < this.ultZones.length; i++) {
      const z = this.ultZones[i];
      if (z.life > 0 && z.blocksCooldown !== false && (!best || z.life > best.life)) {
        best = { life: z.life, maxLife: z.maxLife };
      }
    }
    return best;
  }

  public triggerDashSlash(input: InputState): boolean {
    if (this.phase !== 'combat' || this.dashCooldown > 0 || this.hasBlockingActiveUlt()) return false;
    // V1.29 技能绝对重施间隔 1.5s（防副官减CD/高频减CD叠加出无限无敌循环；沙盒观摩不限）
    if (!this.sandboxMode && this.elapsedSec - this.lastSkillCastTime < 1.5 - 1e-6) return false;
    this.lastSkillCastTime = this.elapsedSec;
    this.ultCastsThisRun += 1;
    if (this.getItemStackCount('ult_echo_core') > 0) {
      this.ultEchoTimer = 4.0;
    }

    const hero = this.getActiveHero();
    const skin = this.getActiveSkin();
    const primaryCol = skin.palette.skillPrimary;
    const secondaryCol = skin.palette.skillSecondary;
    const arcaneLv = this.getSynergyLevel('arcane');
    const skillScale = arcaneLv >= 4 ? 1.25 : 1;

    let dx = input.moveX;
    let dy = input.moveY;
    if (Math.hypot(dx, dy) < 0.1) {
      if (input.aimWorldX !== null && input.aimWorldY !== null) {
        dx = input.aimWorldX - this.playerX;
        dy = input.aimWorldY - this.playerY;
      } else {
        dx = this.playerFacingX;
        dy = 0;
      }
    }
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    if (Math.abs(dx) > 0.05) this.playerFacingX = dx > 0 ? 1 : -1;

    this.dashCooldown = this.getEffectiveSkillCooldown();
    if (this.stats.healOnSkill > 0) {
      const hpBefore = this.playerHp;
      this.playerHp = Math.min(this.stats.maxHp, this.playerHp + this.stats.healOnSkill);
      if (this.onCombatTelemetry) {
        const eff = Math.max(0, this.playerHp - hpBefore);
        this.onCombatTelemetry({
          kind: 'heal',
          timeSec: this.elapsedSec,
          source: 'skill',
          attempted: this.stats.healOnSkill,
          effective: eff,
          overheal: Math.max(0, this.stats.healOnSkill - eff),
        });
      }
      this.pushFloatingText({
        x: this.playerX,
        y: this.playerY - 30,
        vy: -42,
        text: `+${this.stats.healOnSkill} HP`,
        color: '#34d399',
        crit: false,
        life: 0.65,
        maxLife: 0.65,
      });
    }
    // 6 灵能羁绊质变：释放主动技瞬间重置全部灵能武器冷却！
    if (arcaneLv >= 6) {
      for (const w of this.weapons) {
        if (WEAPONS[w.defId]?.tags.includes('arcane')) {
          w.cooldownTimer = 0;
        }
      }
    }

    // 史诗大招通用战略激励：微暗聚光灯 + 短暂霸体无敌 + 清除周围 260px 常规敌弹（Boss 核心红弹不可清空）+ 全场金币磁吸！
    this.ultCutInTimer = 0.28;
    this.hitstopTimer = Math.max(this.hitstopTimer, 0.062);
    this.playerInvincibleTimer = Math.max(this.playerInvincibleTimer, 0.42);
    this.projectiles = this.projectiles.filter(
      (p) => !p.fromEnemy || p.isBossCore || Math.hypot(p.x - this.playerX, p.y - this.playerY) > 260 * skillScale,
    );
    for (const pk of this.pickups) {
      if (pk.kind === 'gold') pk.magnetized = true;
    }
    this.onSound?.('ult');

    const skillKind = hero.skill.kind;

    if (skillKind === 'frost_nova') {
      // ❄️ 极寒冰域（霜月剑猫）：原地展开 4.5 秒 260px 暴风雪持续领域（70% 冰缓 + 持续霜刃切割），结束时引爆巨额碎冰核爆！
      const cx = this.playerX;
      const cy = this.playerY;
      const radius = 260 * skillScale;
      this.playerDashTimer = 0.26;
      this.playerInvincibleTimer = Math.max(this.playerInvincibleTimer, 0.55);

      this.pushShockwave({
        x: cx,
        y: cy,
        maxRadius: radius,
        color: primaryCol,
        accentColor: secondaryCol,
        kind: 'frost_star',
        life: 0.45,
        maxLife: 0.45,
        rotation: this.elapsedSec,
      });
      this.spawnBurstParticles(cx, cy, secondaryCol, 22);

      const pulseDmg = Math.round((24 + this.waveIndex * 6) * this.getEffectiveTotalDamageMult() * skillScale);
      for (const e of this.enemies) {
        if (e.hp <= 0) continue;
        if (Math.hypot(e.x - cx, e.y - cy) <= radius + e.radius) {
          e.slowTimer = Math.max(e.slowTimer ?? 0, 2.4);
        }
      }
      this.ultZones.push({
        id: this.nextId++,
        kind: 'frost_domain',
        x: cx,
        y: cy,
        radius,
        color: primaryCol,
        accentColor: secondaryCol,
        life: 4.5,
        maxLife: 4.5,
        tickTimer: 0.05,
        tickInterval: 0.42,
        damage: pulseDmg,
        followPlayer: false,
        rotation: 0,
        pulsesDone: 0,
      });
      this.triggerShake(0.24, 6.5);
      return true;
    }

    if (skillKind === 'bullet_barrage') {
      // 🔫 星穹狂潮（星穹双枪兔）：3.6 秒攻速超频 +65% + 浮游炮每 0.24s 螺旋倾泻 6 向穿透星弹雨！
      const cx = this.playerX;
      const cy = this.playerY;
      this.playerDashTimer = 0.22;
      this.playerOverdriveTimer = 3.6;

      const boltDmg = Math.round((22 + this.waveIndex * 5.8) * this.getEffectiveTotalDamageMult() * skillScale);
      this.ultZones.push({
        id: this.nextId++,
        kind: 'bullet_storm',
        x: cx,
        y: cy,
        radius: 115 * skillScale,
        color: primaryCol,
        accentColor: secondaryCol,
        life: 3.6,
        maxLife: 3.6,
        tickTimer: 0.01,
        tickInterval: 0.24,
        damage: boltDmg,
        followPlayer: true,
        rotation: this.elapsedSec,
        pulsesDone: 0,
      });
      this.pushShockwave({
        x: cx,
        y: cy,
        maxRadius: 155 * skillScale,
        color: primaryCol,
        accentColor: secondaryCol,
        kind: 'plasma',
        life: 0.32,
        maxLife: 0.32,
        rotation: 0,
      });
      this.spawnBurstParticles(cx, cy, secondaryCol, 18);
      this.triggerShake(0.22, 6);
      return true;
    }

    if (skillKind === 'flame_whirlwind') {
      // 🔥 焚天炎轮（赤焰狐忍）：开启 4.0 秒护体炎轮（跟随主角）+ 疾风加速 +35% + 持续绞杀周身并沿途爆燃火痕！
      const cx = this.playerX;
      const cy = this.playerY;
      this.playerDashTimer = 0.26;
      this.playerSpeedBoostTimer = 4.0;

      const tickDmg = Math.round((28 + this.waveIndex * 7.2) * this.getEffectiveTotalDamageMult() * skillScale);
      this.ultZones.push({
        id: this.nextId++,
        kind: 'flame_vortex',
        x: cx,
        y: cy,
        radius: 158 * skillScale,
        color: primaryCol,
        accentColor: '#fef08a',
        life: 4.0,
        maxLife: 4.0,
        tickTimer: 0.02,
        tickInterval: 0.28,
        damage: tickDmg,
        followPlayer: true,
        rotation: this.elapsedSec * 2,
        pulsesDone: 0,
      });
      this.pushShockwave({
        x: cx,
        y: cy,
        maxRadius: 175 * skillScale,
        color: primaryCol,
        accentColor: '#fef08a',
        kind: 'flame_vortex',
        life: 0.4,
        maxLife: 0.4,
        rotation: this.elapsedSec,
      });
      this.spawnBurstParticles(cx, cy, secondaryCol, 20);
      this.triggerShake(0.24, 7);
      return true;
    }

    if (skillKind === 'emp_shockwave') {
      // 🌩️ 天雷劫域（雷霆机甲猫）：召唤 5.2 秒 320px 超大雷暴领域，持续不断从天劈下密集落雷轰炸！（CD 最长）
      const cx = this.playerX;
      const cy = this.playerY;
      const radius = 320 * skillScale;
      this.playerDashTimer = 0.26;
      this.playerInvincibleTimer = Math.max(this.playerInvincibleTimer, 0.72);

      this.pushShockwave({
        x: cx,
        y: cy,
        maxRadius: radius,
        color: primaryCol,
        accentColor: '#fef08a',
        kind: 'emp_blast',
        life: 0.45,
        maxLife: 0.45,
        rotation: 0,
      });
      this.spawnBurstParticles(cx, cy, '#fef08a', 24);

      const boltDmg = Math.round((34 + this.waveIndex * 8.5) * this.getEffectiveTotalDamageMult() * skillScale);
      this.ultZones.push({
        id: this.nextId++,
        kind: 'thunder_storm',
        x: cx,
        y: cy,
        radius,
        color: primaryCol,
        accentColor: '#fef08a',
        life: 5.2,
        maxLife: 5.2,
        tickTimer: 0.02,
        tickInterval: 0.22,
        damage: boltDmg,
        followPlayer: true,
        rotation: 0,
        pulsesDone: 0,
      });
      this.pushFloatingText({
        x: cx,
        y: cy - 38,
        vy: -32,
        text: '⚡ 天雷劫域降临!',
        color: '#fef08a',
        crit: true,
        life: 1.2,
        maxLife: 1.2,
      });
      this.triggerShake(0.32, 9);
      return true;
    }

    // ⚡ 瞬步斩（star_cat：经典保留原手感）或 🌌 影界绝狱（shadow_king：瞬步 + 3.2 秒虚空引力奇点聚怪 + 4 次双点次元交叉斩）
    const isShadowTwin = skillKind === 'shadow_twin_slash';
    const startX = this.playerX;
    const startY = this.playerY;
    const dashDist = isShadowTwin ? 215 : 195;
    const endX = Math.max(36, Math.min(this.arenaW - 36, startX + dx * dashDist));
    const endY = Math.max(36, Math.min(this.arenaH - 36, startY + dy * dashDist));
    const angle = Math.atan2(endY - startY, endX - startX);

    for (let i = 0; i < (isShadowTwin ? 7 : 6); i++) {
      const frac = i / (isShadowTwin ? 7 : 6);
      this.pushAfterimage({
        x: startX + (endX - startX) * frac,
        y: startY + (endY - startY) * frac,
        facingX: this.playerFacingX,
        color: i % 2 === 0 ? primaryCol : secondaryCol,
        life: 0.3 - frac * 0.03,
        maxLife: 0.3,
      });
    }

    this.playerX = endX;
    this.playerY = endY;
    this.playerDashTimer = 0.24;

    // 贯穿空间的巨型次元裂隙激光斩！
    this.pushBeam({
      x1: startX - dx * 24,
      y1: startY - dy * 24,
      x2: endX + dx * 48,
      y2: endY + dy * 48,
      color: primaryCol,
      coreColor: '#ffffff',
      width: isShadowTwin ? 30 : 36,
      life: 0.32,
      maxLife: 0.32,
    });

    if (isShadowTwin) {
      // V1.25 影皇灵猫：起点与终点同时部署 3.5s 虚空引力影阵（半径 155px，中段形成 95px 双阵交叠绝杀区，至多共存 4 座）
      this.spawnShadowSingularity(startX, startY, angle, skillScale, primaryCol, secondaryCol);
      this.spawnShadowSingularity(endX, endY, -angle, skillScale, secondaryCol, primaryCol);
      this.pushSlashBurst({
        x: startX,
        y: startY,
        angle: angle + Math.PI,
        radius: 118 * skillScale,
        spread: Math.PI * 1.9,
        color: secondaryCol,
        life: 0.28,
        maxLife: 0.28,
      });
      this.pushShockwave({
        x: startX,
        y: startY,
        maxRadius: 155 * skillScale,
        color: primaryCol,
        accentColor: secondaryCol,
        kind: 'void_rift',
        life: 0.38,
        maxLife: 0.38,
        rotation: angle,
      });
      this.pushShockwave({
        x: endX,
        y: endY,
        maxRadius: 155 * skillScale,
        color: primaryCol,
        accentColor: secondaryCol,
        kind: 'void_rift',
        life: 0.38,
        maxLife: 0.38,
        rotation: angle + 1.1,
      });
      this.spawnBurstParticles(startX, startY, primaryCol, 14);
    } else {
      this.pushShockwave({
        x: endX,
        y: endY,
        maxRadius: 130 * skillScale,
        color: primaryCol,
        accentColor: secondaryCol,
        kind: 'plasma',
        life: 0.34,
        maxLife: 0.34,
        rotation: angle,
      });
    }

    this.pushSlashBurst({
      x: endX + dx * 18,
      y: endY + dy * 18,
      angle,
      radius: (isShadowTwin ? 142 : 132) * skillScale,
      spread: isShadowTwin ? Math.PI * 1.2 : Math.PI * 1.05,
      color: primaryCol,
      life: 0.28,
      maxLife: 0.28,
    });
    this.spawnBurstParticles(endX, endY, secondaryCol, 16);

    const dmg = Math.round(((isShadowTwin ? 44 : 38) + this.waveIndex * 9) * this.getEffectiveTotalDamageMult() * skillScale);
    let hitAny = false;
    const hitSet = new Set<number>();
    const sampleFracs = isShadowTwin ? [0, 0.33, 0.66, 1.0] : [0.25, 0.62, 1.0];
    for (const frac of sampleFracs) {
      const cx = startX + (endX - startX) * frac;
      const cy = startY + (endY - startY) * frac;
      const hitRadius = (isShadowTwin ? 120 : 108) * skillScale;
      for (const e of this.enemies) {
        if (hitSet.has(e.id) || e.hp <= 0) continue;
        if (Math.hypot(e.x - cx, e.y - cy) < hitRadius + e.radius) {
          hitSet.add(e.id);
          hitAny = true;
          this.damageEnemy(e, dmg, true, cx, cy, 340, 'skill', true, isShadowTwin ? 'ice' : 'thunder');
        }
      }
    }

    this.triggerShake(0.22, hitAny ? 8.5 : 4);
    return true;
  }

  /** 部署一座影皇虚空影阵（blocksCooldown=false 脱手即进 CD；超过 4 座上限时按 FIFO 引爆最旧影阵终结斩） */
  private spawnShadowSingularity(
    x: number,
    y: number,
    rotation: number,
    skillScale: number,
    color: string,
    accentColor: string,
  ): void {
    const existingShadowIndices: number[] = [];
    for (let i = 0; i < this.ultZones.length; i++) {
      if (this.ultZones[i].kind === 'shadow_singularity') existingShadowIndices.push(i);
    }
    while (existingShadowIndices.length >= MAX_SHADOW_SINGULARITIES) {
      const oldestIdx = existingShadowIndices.shift()!;
      const oldest = this.ultZones[oldestIdx];
      this.detonateShadowSingularityFinisher(oldest);
      this.ultZones.splice(oldestIdx, 1);
      for (let j = 0; j < existingShadowIndices.length; j++) {
        if (existingShadowIndices[j] > oldestIdx) existingShadowIndices[j] -= 1;
      }
    }

    this.ultZones.push({
      id: this.nextId++,
      kind: 'shadow_singularity',
      x,
      y,
      radius: 155 * skillScale,
      color,
      accentColor,
      life: 3.5,
      maxLife: 3.5,
      tickTimer: 0.35,
      tickInterval: 0.58,
      damage: Math.round((30 + this.waveIndex * 7.0) * this.getEffectiveTotalDamageMult() * skillScale),
      followPlayer: false,
      rotation,
      pulsesDone: 0,
      blocksCooldown: false,
    });
  }

  /** 被 FIFO 替换的旧影阵提前引爆 1.25× 残影终结斩，保证高频连闪零浪费 */
  private detonateShadowSingularityFinisher(z: UltimateZoneEntity): void {
    const finDmg = Math.round(z.damage * 1.25);
    for (let k = 0; k < 3; k++) {
      this.pushSlashBurst({
        x: z.x,
        y: z.y,
        angle: z.rotation + (k * Math.PI * 2) / 3,
        radius: z.radius * 1.12,
        spread: Math.PI * 0.95,
        color: k === 0 ? z.accentColor : z.color,
        life: 0.28,
        maxLife: 0.28,
      });
    }
    this.pushShockwave({
      x: z.x,
      y: z.y,
      maxRadius: z.radius * 1.18,
      color: z.color,
      accentColor: '#fde047',
      kind: 'void_rift',
      life: 0.4,
      maxLife: 0.4,
      rotation: z.rotation + 0.55,
    });
    this.spawnBurstParticles(z.x, z.y, z.color, 18);
    for (const e of this.enemies) {
      if (e.hp <= 0) continue;
      if (Math.hypot(e.x - z.x, e.y - z.y) <= z.radius * 1.08 + e.radius) {
        this.damageEnemy(e, finDmg, true, z.x, z.y, 140, 'skill', true, 'thunder');
      }
    }
  }

  public step(rawDt: number, input: InputState): void {
    const dt = Math.min(0.05, Math.max(0, rawDt));
    if (dt <= 0) return;

    if (this.phase === 'combat' && this.paused) {
      return;
    }

    this.elapsedSec += dt;
    this.frameVfxBolts = 0;
    this.frameVfxWaves = 0;
    if (this.shakeGateTimer > 0) this.shakeGateTimer = Math.max(0, this.shakeGateTimer - dt);
    if (this.shakeTrauma > 0) {
      this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.8);
      this.shakeTime = this.shakeTrauma > 0.01 ? this.shakeTrauma / 2.8 : 0;
      this.shakeMagnitude = this.shakeTrauma * this.shakeTrauma * 11;
    } else {
      this.shakeTime = 0;
      this.shakeMagnitude = 0;
    }
    if (Math.abs(this.camKickX) > 0.05 || Math.abs(this.camKickY) > 0.05) {
      const kickDecay = Math.exp(-16 * dt);
      this.camKickX *= kickDecay;
      this.camKickY *= kickDecay;
    } else {
      this.camKickX = 0;
      this.camKickY = 0;
    }

    if (this.phase !== 'combat') {
      this.updateVisualLists(dt);
      return;
    }

    // 微顿帧（Hitstop）：实体物理短暂定格，但特效缓慢推进强化打击感
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this.updateVisualLists(dt * 0.35);
      return;
    }

    // 持续型大招生效期间锁定 CD（结束后才开始倒计时），彻底避免高冷却缩减堆出无缝永动机
    // 引导/附体持续大招（blocksCooldown !== false）生效期间暂停冷却，脱手影阵释放后立即进入冷却
    if (this.dashCooldown > 0 && !this.hasBlockingActiveUlt()) {
      this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    }
    if (this.playerInvincibleTimer > 0) this.playerInvincibleTimer = Math.max(0, this.playerInvincibleTimer - dt);
    if (this.playerHurtFlash > 0) this.playerHurtFlash = Math.max(0, this.playerHurtFlash - dt);
    if (this.playerDashTimer > 0) this.playerDashTimer = Math.max(0, this.playerDashTimer - dt);
    if (this.playerSpeedBoostTimer > 0) this.playerSpeedBoostTimer = Math.max(0, this.playerSpeedBoostTimer - dt);
    if (this.playerSlowTimer > 0) this.playerSlowTimer = Math.max(0, this.playerSlowTimer - dt);
    if (this.playerOverdriveTimer > 0) this.playerOverdriveTimer = Math.max(0, this.playerOverdriveTimer - dt);
    if (this.playerHealFlashTimer > 0) this.playerHealFlashTimer = Math.max(0, this.playerHealFlashTimer - dt);
    if (this.playerMagnetPulseTimer > 0) this.playerMagnetPulseTimer = Math.max(0, this.playerMagnetPulseTimer - dt);
    if (this.playerAltarFlashTimer > 0) this.playerAltarFlashTimer = Math.max(0, this.playerAltarFlashTimer - dt);
    if (this.playerTempShieldTimer > 0) this.playerTempShieldTimer = Math.max(0, this.playerTempShieldTimer - dt);
    if (this.ultCutInTimer > 0) this.ultCutInTimer = Math.max(0, this.ultCutInTimer - dt);
    if (this.swarmRushBannerTimer > 0) this.swarmRushBannerTimer = Math.max(0, this.swarmRushBannerTimer - dt);
    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer <= 0) this.comboCount = 0;
    }
    if (this.playerAttackAnim > 0) {
      this.playerAttackAnim = Math.max(0, this.playerAttackAnim - dt);
      if (this.playerAttackAnim <= 0) this.playerAttackPhase = 'none';
    }

    // 1. 玩家平滑惯性移动 + 椭圆脚步相位 + 脚步落地步尘
    this.updatePlayerMovement(dt, input);

    // 2. 波次计时与刷怪（开发特效沙盒模式下关闭自动刷怪）
    if (!this.sandboxMode) {
      this.updateSpawner(dt);
    }

    // 3. 更新 6 把可视化环身武器（独立瞄准 + 3 阶段挥砍/突刺/后坐力状态机）
    this.updateWeapons(dt, input);

    // 4. 更新弹道、旋转激光、地面预警区、持续大招领域、敌人 AI、拾取物与粒子
    this.updateProjectiles(dt);
    this.updateRotatingLasers(dt);
    this.updateHazards(dt);
    this.updateBossLines(dt);
    this.updateAstrolabeZones(dt);
    this.updateUltZones(dt);
    this.updateEnemies(dt);
    this.flushDeadEnemies();
    this.updatePickups(dt);
    this.updateArenaEvents(dt);
    this.updateVisualLists(dt);

    // 沙盒观察模式跳过波次倒计时与结算跳转，保留主角受击反馈但自动回满血
    if (this.sandboxMode) {
      if (this.playerHp < this.stats.maxHp) {
        this.playerHp = this.stats.maxHp;
      }
      return;
    }

    // 5. 波次结算判定：
    // - Boss 波次：击败 Boss 瞬间立刻清场结算通关；若倒计时归零 Boss 仍存活，则触发「超时死斗狂暴」逼出胜负！
    // - 普通波次：倒计时归零过波
    this.waveTimeLeft = Math.max(0, this.waveTimeLeft - dt);
    this.waveElapsedSec += dt;
    const spec = this.getCurrentWaveSpec();
    const isBossWave = Boolean(spec.bossKind || (spec.bossPool && spec.bossPool.length > 0));
    const activeBosses = isBossWave ? this.getActiveBosses() : [];
    const activeBoss = activeBosses[0] ?? null;

    // V1.47 AI 导演大招令牌更新：实时回收已结束/阵亡的大招令牌，并在双王场自动施加 4.5s 全局错峰喘息窗
    if (this.bossUltGlobalCooldown > 0) {
      this.bossUltGlobalCooldown = Math.max(0, this.bossUltGlobalCooldown - dt);
    }
    if (this.bossUltTokenOwnerId !== null) {
      const owner = this.enemies.find((e) => e.id === this.bossUltTokenOwnerId && e.hp > 0);
      if (!owner || (owner.bossUltTimer ?? 0) <= 0) {
        this.bossUltTokenOwnerId = null;
        if (this.getActiveBosses().length >= 2) {
          this.bossUltGlobalCooldown = Math.max(this.bossUltGlobalCooldown, 4.5);
        }
      }
    }

    if (isBossWave && activeBosses.length > 0 && this.waveTimeLeft <= 0 && !this.bossEnraged) {
      this.bossEnraged = true;
      for (const b of activeBosses) {
        b.damage = Math.round(b.damage * 1.35);
        b.speed = Math.round(b.speed * 1.25);
      }
      this.pushShockwave({
        x: activeBoss!.x,
        y: activeBoss!.y,
        maxRadius: 280,
        color: '#f43f5e',
        accentColor: '#fde047',
        kind: 'flame_vortex',
        life: 0.55,
        maxLife: 0.55,
        rotation: 0,
      });
      this.pushFloatingText({
        x: activeBoss!.x,
        y: activeBoss!.y - activeBoss!.radius - 26,
        vy: -30,
        text: activeBosses.length > 1 ? '⚠️ 限时已到 · 双王超时狂暴!' : '⚠️ 限时已到 · 首领超时狂暴!',
        color: '#fb7185',
        crit: true,
        life: 2.2,
        maxLife: 2.2,
      });
      this.triggerShake(0.4, 10);
      this.onSound?.('ult');
    }
    if (this.bossDeathLingerTimer > 0) {
      this.bossDeathLingerTimer = Math.max(0, this.bossDeathLingerTimer - dt);
      this.playerInvincibleTimer = Math.max(this.playerInvincibleTimer, 0.25);
    }
    if (
      this.phase === 'combat' &&
      ((isBossWave && !activeBoss && this.bossDeathLingerTimer <= 0) || (!isBossWave && this.waveTimeLeft <= 0))
    ) {
      this.completeWave();
    }
  }

  /**
   * 持续型英雄专属大招更新器（天雷劫域持续劈雷 / 极寒冰域+碎冰爆 / 焚天炎轮 / 星穹螺旋弹幕 / 影界引力奇点）
   */
  private updateUltZones(dt: number): void {
    for (let i = this.ultZones.length - 1; i >= 0; i--) {
      const z = this.ultZones[i];
      z.life -= dt;
      z.rotation += dt * 3.2;
      if (z.followPlayer) {
        z.x = this.playerX;
        z.y = this.playerY;
      }

      // 影界绝狱：持续引力拉扯范围内非 Boss 妖灵向奇点中心汇聚
      if (z.kind === 'shadow_singularity') {
        for (const e of this.enemies) {
          if (e.hp <= 0 || e.isBoss) continue;
          const dx = z.x - e.x;
          const dy = z.y - e.y;
          const d = Math.hypot(dx, dy);
          if (d > 14 && d < z.radius * 1.25) {
            const pull = 195 * dt;
            e.x += (dx / d) * pull;
            e.y += (dy / d) * pull;
          }
        }
      }

      z.tickTimer -= dt;
      if (z.tickTimer <= 0) {
        z.tickTimer += z.tickInterval;
        z.pulsesDone += 1;

        if (z.kind === 'thunder_storm') {
          // 🌩️ 雷霆机甲猫「天雷劫域」：每 0.22s 从天劈下 2~3 道粗壮雷击！优先劈领域内敌人，没怪也会在范围内随机落雷！
          const candidates = this.enemies.filter(
            (e) => e.hp > 0 && Math.hypot(e.x - z.x, e.y - z.y) <= z.radius + e.radius,
          );
          const strikeCount = candidates.length >= 4 ? 3 : 2;
          for (let s = 0; s < strikeCount; s++) {
            let tx: number;
            let ty: number;
            if (candidates.length > 0) {
              const picked = candidates[Math.floor(this.rng() * candidates.length)];
              tx = picked.x + (this.rng() - 0.5) * 26;
              ty = picked.y + (this.rng() - 0.5) * 26;
            } else {
              const ang = this.rng() * Math.PI * 2;
              const dist = Math.sqrt(this.rng()) * z.radius * 0.85;
              tx = Math.max(40, Math.min(this.arenaW - 40, z.x + Math.cos(ang) * dist));
              ty = Math.max(40, Math.min(this.arenaH - 40, z.y + Math.sin(ang) * dist));
            }
            // 从高空垂直劈下的锯齿状天雷！
            this.pushLightningBolt({
              points: [
                { x: tx + (this.rng() - 0.5) * 34, y: ty - 340 },
                { x: tx + (this.rng() - 0.5) * 44, y: ty - 220 },
                { x: tx + (this.rng() - 0.5) * 36, y: ty - 110 },
                { x: tx, y: ty },
              ],
              color: s === 0 ? '#fef08a' : '#67e8f9',
              life: 0.24,
              maxLife: 0.24,
              width: s === 0 ? 5.2 : 3.8,
            });
            this.pushShockwave({
              x: tx,
              y: ty,
              maxRadius: 68,
              color: '#38bdf8',
              accentColor: '#fef08a',
              kind: 'plasma',
              life: 0.24,
              maxLife: 0.24,
              rotation: 0,
            });
            this.spawnBurstParticles(tx, ty, '#fef08a', 6);
            for (const e of this.enemies) {
              if (e.hp <= 0) continue;
              if (Math.hypot(e.x - tx, e.y - ty) <= 68 + e.radius) {
                if (!e.isBoss && this.rng() < 0.35) {
                  e.stunTimer = Math.max(e.stunTimer ?? 0, 0.25);
                }
                this.damageEnemy(e, z.damage, this.rng() < 0.35, tx, ty, 130, 'skill', true, 'thunder');
              }
            }
          }
          // 持续天雷脉冲仅保留视听冲击，不再反复震动镜头（起手释放已给过单次 Trauma 震感）
        } else if (z.kind === 'frost_domain') {
          // ❄️ 霜月剑猫「极寒冰域」：持续霜华切割 + 70% 冰缓
          this.pushShockwave({
            x: z.x,
            y: z.y,
            maxRadius: z.radius * 0.96,
            color: z.color,
            accentColor: z.accentColor,
            kind: 'frost_star',
            life: 0.36,
            maxLife: 0.36,
            rotation: z.rotation,
          });
          for (const e of this.enemies) {
            if (e.hp <= 0) continue;
            if (Math.hypot(e.x - z.x, e.y - z.y) <= z.radius + e.radius) {
              e.slowTimer = Math.max(e.slowTimer ?? 0, 1.4);
              this.damageEnemy(e, z.damage, false, z.x, z.y, 45, 'skill', true, 'ice');
            }
          }
        } else if (z.kind === 'flame_vortex') {
          // 🔥 赤焰狐忍「焚天炎轮」：贴身火刃绞杀 + 沿途滞留火焰爆裂
          this.pushSlashBurst({
            x: z.x,
            y: z.y,
            angle: z.rotation,
            radius: z.radius,
            spread: Math.PI * 1.45,
            color: z.color,
            life: 0.24,
            maxLife: 0.24,
          });
          this.spawnBurstParticles(z.x, z.y, '#fb923c', 6);
          for (const e of this.enemies) {
            if (e.hp <= 0) continue;
            if (Math.hypot(e.x - z.x, e.y - z.y) <= z.radius + e.radius) {
              this.damageEnemy(e, z.damage, this.rng() < 0.4, z.x, z.y, 180, 'skill', true, 'fire');
            }
          }
        } else if (z.kind === 'bullet_storm') {
          // 🔫 星穹双枪兔「星穹狂潮」：浮游炮每 0.24s 旋转倾泻 6 向穿透星弹
          const volley = 6;
          for (let k = 0; k < volley; k++) {
            const a = (k / volley) * Math.PI * 2 + z.rotation * 0.85;
            const col = k % 2 === 0 ? z.color : z.accentColor;
            this.pushProjectile({
              id: this.nextId++,
              fromEnemy: false,
              element: 'thunder',
              x: z.x + Math.cos(a) * 20,
              y: z.y + Math.sin(a) * 20,
              prevX: z.x,
              prevY: z.y,
              vx: Math.cos(a) * 680,
              vy: Math.sin(a) * 680,
              angle: a,
              damage: z.damage,
              radius: 6,
              color: col,
              pierceLeft: 2 + this.stats.bonusPierce,
              hitIds: new Set(),
              lifeSec: 0.72,
              knockback: 115,
              critChance: 0.28 + this.getEffectiveCritBonus(),
              shape: 'bolt',
            });
          }
          if (z.pulsesDone % 2 === 1) {
            this.onSound?.('shoot');
          }
        } else if (z.kind === 'shadow_singularity') {
          // 🌌 影皇灵猫「影界绝狱」：虚空黑洞奇点周期迸发双弧影刃乱舞 + 次元空间裂隙绝斩！
          const slashBase = z.rotation + z.pulsesDone * 1.05;
          this.pushSlashBurst({
            x: z.x,
            y: z.y,
            angle: slashBase,
            radius: z.radius * 0.96,
            spread: Math.PI * 0.9,
            color: z.color,
            life: 0.24,
            maxLife: 0.24,
          });
          this.pushSlashBurst({
            x: z.x,
            y: z.y,
            angle: slashBase + Math.PI,
            radius: z.radius * 0.84,
            spread: Math.PI * 0.78,
            color: z.accentColor,
            life: 0.22,
            maxLife: 0.22,
          });
          this.pushShockwave({
            x: z.x,
            y: z.y,
            maxRadius: z.radius,
            color: z.color,
            accentColor: z.accentColor,
            kind: 'void_rift',
            life: 0.34,
            maxLife: 0.34,
            rotation: slashBase * 0.7,
          });
          this.spawnBurstParticles(z.x, z.y, z.color, 6);
          for (const e of this.enemies) {
            if (e.hp <= 0) continue;
            if (Math.hypot(e.x - z.x, e.y - z.y) <= z.radius + e.radius) {
              this.damageEnemy(e, z.damage, true, z.x, z.y, 60, 'skill', true, z.pulsesDone % 2 === 0 ? 'thunder' : 'ice');
            }
          }
          this.onSound?.('slash');
        }
      }

      // 领域到期结束：霜月剑猫引爆终焉碎冰核爆！
      if (z.life <= 0) {
        if (z.kind === 'frost_domain') {
          const shatterDmg = Math.round(z.damage * 2.8);
          this.pushShockwave({
            x: z.x,
            y: z.y,
            maxRadius: z.radius * 1.12,
            color: '#e0f2fe',
            accentColor: '#38bdf8',
            kind: 'frost_star',
            life: 0.48,
            maxLife: 0.48,
            rotation: z.rotation,
          });
          this.spawnBurstParticles(z.x, z.y, '#67e8f9', 26);
          this.pushFloatingText({
            x: z.x,
            y: z.y - 26,
            vy: -36,
            text: '❄️ 冰晶碎裂!',
            color: '#67e8f9',
            crit: true,
            life: 1.0,
            maxLife: 1.0,
          });
          for (const e of this.enemies) {
            if (e.hp <= 0) continue;
            if (Math.hypot(e.x - z.x, e.y - z.y) <= z.radius * 1.05 + e.radius) {
              if (!e.isBoss) e.stunTimer = Math.max(e.stunTimer ?? 0, 1.0);
              this.damageEnemy(e, shatterDmg, true, z.x, z.y, 260, 'skill', true, 'ice');
            }
          }
          this.triggerShake(0.28, 8.5);
          this.onSound?.('ult');
        }
        this.ultZones.splice(i, 1);
      }
    }
  }

  private updatePlayerMovement(dt: number, input: InputState): void {
    let ix = input.moveX;
    let iy = input.moveY;
    const mag = Math.hypot(ix, iy);
    if (mag > 1) {
      ix /= mag;
      iy /= mag;
    }

    const speedBoost = (this.playerSpeedBoostTimer > 0 ? 1.35 : 1) * (this.playerOverdriveTimer > 0 ? 1.15 : 1);
    const slowMult = this.playerSlowTimer > 0 ? 0.68 : 1;
    const effMoveSpeed = this.getEffectiveMoveSpeed() * slowMult;
    const targetVx = ix * effMoveSpeed * speedBoost;
    const targetVy = iy * effMoveSpeed * speedBoost;
    // 响应灵敏但有轻微弹性加速
    const accel = 16;
    this.playerVx += (targetVx - this.playerVx) * Math.min(1, accel * dt);
    this.playerVy += (targetVy - this.playerVy) * Math.min(1, accel * dt);

    this.playerX = Math.max(36, Math.min(this.arenaW - 36, this.playerX + this.playerVx * dt));
    this.playerY = Math.max(36, Math.min(this.arenaH - 36, this.playerY + this.playerVy * dt));

    const speed = Math.hypot(this.playerVx, this.playerVy);
    this.playerMoving = speed > 22;

    // V1.34 机制道具生命周期钩子（静止架设 / 动能蓄能 / 冷却衰减 / 浮游自律机）
    if (this.thornsIcdTimer > 0) this.thornsIcdTimer = Math.max(0, this.thornsIcdTimer - dt);
    if (this.chainDetonatorIcdTimer > 0) this.chainDetonatorIcdTimer = Math.max(0, this.chainDetonatorIcdTimer - dt);
    if (this.ultEchoTimer > 0) this.ultEchoTimer = Math.max(0, this.ultEchoTimer - dt);
    if (this.bunkerActiveTimer > 0) this.bunkerActiveTimer = Math.max(0, this.bunkerActiveTimer - dt);

    if (!this.playerMoving) {
      this.stationaryTimeSec += dt;
      if (this.stationaryTimeSec >= 0.8 && this.getItemStackCount('bunker_gyro') > 0) {
        this.bunkerActiveTimer = 0.5;
      }
    } else {
      this.stationaryTimeSec = 0;
      if (this.getItemStackCount('momentum_boots') > 0 && !this.momentumCharged) {
        this.momentumDistAccum += speed * dt;
        if (this.momentumDistAccum >= 360) {
          this.momentumDistAccum = 0;
          this.momentumCharged = true;
          this.emitRing(this.playerX, this.playerY, '#fde047', 44);
        }
      }
    }

    const droneStacks = this.getItemStackCount('auto_drone_pod');
    if (droneStacks > 0 && this.enemies.length > 0) {
      this.autoDroneCooldown -= dt;
      if (this.autoDroneCooldown <= 0) {
        this.autoDroneCooldown = 2.2;
        const targets = this.enemies
          .filter((en) => en.hp > 0)
          .sort(
            (a, b) =>
              Math.hypot(a.x - this.playerX, a.y - this.playerY) -
              Math.hypot(b.x - this.playerX, b.y - this.playerY),
          );
        const shotCount = Math.min(3, droneStacks);
        const droneDmg = Math.round((20 + this.waveIndex * 4.5) * this.getEffectiveTotalDamageMult());
        for (let k = 0; k < shotCount && targets.length > 0; k++) {
          const tgt = targets[k % targets.length];
          const ang = Math.atan2(tgt.y - this.playerY, tgt.x - this.playerX);
          const px = this.playerX + Math.cos(ang + (k - 0.5) * 0.4) * 26;
          const py = this.playerY + Math.sin(ang + (k - 0.5) * 0.4) * 26;
          this.projectiles.push({
            id: this.nextId++,
            fromEnemy: false,
            x: px,
            y: py,
            prevX: px,
            prevY: py,
            vx: Math.cos(ang) * 620,
            vy: Math.sin(ang) * 620,
            angle: ang,
            radius: 5.5,
            damage: droneDmg,
            critChance: 0.16 + this.getEffectiveCritBonus(),
            knockback: 75,
            pierceLeft: 1,
            color: '#38bdf8',
            lifeSec: 1.5,
            hitIds: new Set(),
            shape: 'bolt',
            homing: true,
            element: 'thunder',
          });
        }
      }
    }

    if (Math.abs(this.playerVx) > 12) {
      this.playerFacingX = this.playerVx > 0 ? 1 : -1;
    }

    // 身体随横向速度微倾（Brotato / Hades 级身体动势）
    const targetLean = (this.playerVx / Math.max(1, this.stats.moveSpeed)) * 0.16;
    this.playerBodyLean += (targetLean - this.playerBodyLean) * Math.min(1, 14 * dt);

    // 脚步相位推进 & 踩地步尘事件
    if (this.playerMoving) {
      const freq = 9 + (speed / 235) * 6.5;
      this.playerWalkPhase += freq * dt;
      const currSin = Math.sin(this.playerWalkPhase);
      if ((this.prevWalkSin < 0 && currSin >= 0) || (this.prevWalkSin > 0 && currSin <= 0)) {
        // 脚下星阵高速掠过时泛出轻盈青蓝悬浮微尘
        this.spawnFootstepDust(this.playerX, this.playerY + 14);
      }
      this.prevWalkSin = currSin;

      this.dashTrailAccum += dt;
      const isOverdriveTrail = this.playerOverdriveTimer > 0;
      const trailGap = isOverdriveTrail ? 0.075 : this.playerSpeedBoostTimer > 0 ? 0.09 : 0.16;
      if (this.dashTrailAccum > trailGap) {
        this.dashTrailAccum = 0;
        const skin = this.getActiveSkin();
        this.pushAfterimage({
          x: this.playerX,
          y: this.playerY,
          facingX: this.playerFacingX,
          color: isOverdriveTrail
            ? '#fbbf24'
            : this.playerSpeedBoostTimer > 0
              ? skin.palette.skillSecondary
              : skin.palette.skillPrimary,
          life: isOverdriveTrail ? 0.18 : 0.14,
          maxLife: isOverdriveTrail ? 0.18 : 0.14,
        });
      }
    } else {
      // 静止时平滑复位双腿
      this.playerWalkPhase *= Math.max(0, 1 - 10 * dt);
      this.prevWalkSin = 0;
    }

    // V1.31 防站桩挂机行为反制（困难/噩梦章节或无尽第 6 层起）：
    // 玩家在 28px 范围内连续站桩 >= 4.5s（无尽 W31+ 缩短至 2.8s 并升级为穿盾/高伤天基点名）召唤清晰预警红圈轰炸，打破站桩挂机最优解
    const antiCampEnabled =
      (!this.endlessMode && (this.chapterId === 'shrine' || this.chapterId === 'void')) ||
      (this.endlessMode && this.waveIndex >= 5);
    if (antiCampEnabled && this.waveTimeLeft > 2.0) {
      if (Math.hypot(this.playerX - this.antiCampAnchorX, this.playerY - this.antiCampAnchorY) > 28) {
        this.antiCampAnchorX = this.playerX;
        this.antiCampAnchorY = this.playerY;
        this.antiCampTimer = 0;
      } else {
        this.antiCampTimer += dt;
        const campThreshold = this.endlessMode && this.waveIndex >= 30 ? 2.8 : 4.5;
        if (this.antiCampTimer >= campThreshold) {
          this.antiCampTimer = 0;
          const ch = CHAPTERS[this.chapterId];
          const endlessScale = this.endlessMode ? getEndlessScaling(this.waveIndex, this.endlessBossKills).dmgMult : 1;
          const deepMult = this.endlessMode && this.waveIndex >= 30 ? 1.55 : 1;
          const baseDmg = Math.round(
            (18 + this.waveIndex * 2.2) * (this.endlessMode ? 1.15 * endlessScale : ch.dmgMult) * deepMult,
          );
          this.spawnHazard(this.playerX, this.playerY, 66, 0.95, baseDmg, '#f43f5e');
          this.pushFloatingText({
            x: this.playerX,
            y: this.playerY - 34,
            vy: -32,
            text: '⚠ 定点锁定！请保持走位',
            color: '#fb7185',
            crit: true,
            life: 1.3,
            maxLife: 1.3,
          });
        }
      }
    }

    // 眼神看向最近敌人或鼠标方向
    const nearest = this.findNearestEnemy(this.playerX, this.playerY, 520);
    if (input.manualAim && input.aimWorldX !== null && input.aimWorldY !== null) {
      this.playerLookAngle = Math.atan2(input.aimWorldY - this.playerY, input.aimWorldX - this.playerX);
    } else if (nearest) {
      this.playerLookAngle = Math.atan2(nearest.y - this.playerY, nearest.x - this.playerX);
    } else if (this.playerMoving) {
      this.playerLookAngle = Math.atan2(this.playerVy, this.playerVx);
    }

    // 更新 4 节物理围巾链（根据反方向速度与轻微摇曳风力自然滞后）
    const windX = -this.playerVx * 0.55 - this.playerFacingX * 36;
    const windY = -this.playerVy * 0.45 + Math.sin(this.elapsedSec * 9) * 32;
    this.scarf.update(this.playerX - this.playerFacingX * 4, this.playerY - 4, windX, windY, dt);
  }

  private updateSpawner(dt: number): void {
    const spec = this.getCurrentWaveSpec();
    if (this.waveTimeLeft <= 1.5) return;

    const targetEliteCount = getWaveEliteCount(spec);
    const isDualEliteWave = targetEliteCount >= 2;
    const isTripleEliteWave = targetEliteCount >= 3;
    const eliteHpMult = isTripleEliteWave ? 0.62 : isDualEliteWave ? 0.78 : 1;

    // 独立狂潮波开局预警横幅与首轮环形包围（低血高密度怪海，割草+发财高潮）
    if (spec.isHorde && !this.hordeIntroBannerTriggered && this.waveTimeLeft <= spec.durationSec - 1.2) {
      this.hordeIntroBannerTriggered = true;
      this.swarmRushBannerTimer = 2.4;
      const introBurst = this.ecoMode ? 10 : 16;
      const maxCap = this.ecoMode ? Math.round(spec.maxAlive * 0.68) : spec.maxAlive;
      for (let i = 0; i < introBurst && this.enemies.length < maxCap; i++) {
        const ang = (i / introBurst) * Math.PI * 2 + this.rng() * 0.18;
        const dist = 340 + this.rng() * 85;
        const sx = Math.max(48, Math.min(this.arenaW - 48, this.playerX + Math.cos(ang) * dist));
        const sy = Math.max(48, Math.min(this.arenaH - 48, this.playerY + Math.sin(ang) * dist));
        const kind = spec.pool[i % spec.pool.length];
        this.spawnEnemyAt(kind, sx, sy, false, { hpMultOverride: 0.72 });
      }
      this.triggerShake(0.16, 4.2);
      this.onSound?.('wave_clear');
    }

    // 精英波次第 1 只金冠精英（剩余 82% 时登场，留足输出与拿宝箱窗口）
    if (targetEliteCount >= 1 && !this.eliteSpawnedThisWave && this.waveTimeLeft <= spec.durationSec * 0.82) {
      this.eliteSpawnedThisWave = true;
      const eliteKind = spec.pool[spec.pool.length - 1] ?? 'samurai';
      const ang = this.rng() * Math.PI * 2;
      this.firstEliteSpawnAngle = ang;
      const sx = Math.max(64, Math.min(this.arenaW - 64, this.playerX + Math.cos(ang) * 340));
      const sy = Math.max(64, Math.min(this.arenaH - 64, this.playerY + Math.sin(ang) * 280));
      const spawned = this.spawnEnemyAt(eliteKind, sx, sy, true, { hpMultOverride: eliteHpMult });
      this.firstEliteAffixThisWave = spawned.eliteAffix ?? null;
      if (spawned.eliteAffix) this.elitesAffixesThisWave.push(spawned.eliteAffix);
      if (isDualEliteWave && spec.eliteStagger === false) {
        this.secondEliteDelayTimer = 3.5;
      }
      const affixMeta = spawned.eliteAffix ? ELITE_AFFIX_META[spawned.eliteAffix] : null;
      this.pushFloatingText({
        x: sx,
        y: sy - 34,
        vy: -30,
        text: affixMeta ? `★ ${affixMeta.label}·${ENEMIES[eliteKind].name}!` : '★ 金冠精英登场!',
        color: affixMeta ? affixMeta.color : '#fde047',
        crit: true,
        life: 1.6,
        maxLife: 1.6,
      });
    }

    // 双精英波次第 2 只金冠精英（支持错峰 46% 登场 或 3.5s 双子同台；词缀互斥且禁双旋转激光）
    if (isDualEliteWave && this.eliteSpawnedThisWave && !this.secondEliteSpawnedThisWave) {
      if (spec.eliteStagger === false) {
        this.secondEliteDelayTimer = Math.max(0, this.secondEliteDelayTimer - dt);
      }
      const readyForSecond =
        spec.eliteStagger === false
          ? this.secondEliteDelayTimer <= 0
          : this.waveTimeLeft <= spec.durationSec * 0.46;
      if (readyForSecond) {
        this.secondEliteSpawnedThisWave = true;
        const eliteKind = spec.pool[Math.max(0, spec.pool.length - 2)] ?? 'golem';
        // 从与第一只精英相反一侧刷出，避免两只叠在一起遮挡血条与技能读招
        const ang = this.firstEliteSpawnAngle + Math.PI + (this.rng() - 0.5) * 0.65;
        const sx = Math.max(64, Math.min(this.arenaW - 64, this.playerX + Math.cos(ang) * 340));
        const sy = Math.max(64, Math.min(this.arenaH - 64, this.playerY + Math.sin(ang) * 280));
        // 词缀安全保护：绝不与第一只同词缀；若第一只为雷域/极寒，或处于第 1 章新手关，则禁用第二只旋转激光；且全场至多 1 只霓虹乐伎防互奶
        const disallowStorm =
          this.firstEliteAffixThisWave === 'storm_caller' ||
          this.firstEliteAffixThisWave === 'frost_nova' ||
          (!this.endlessMode && this.chapterId === 'bamboo');
        const disallowMusician = this.firstEliteAffixThisWave === 'neon_musician';
        const allowedAffixes = ELITE_AFFIX_LIST.filter(
          (a) =>
            a !== this.firstEliteAffixThisWave &&
            (!disallowStorm || a !== 'storm_caller') &&
            (!disallowMusician || a !== 'neon_musician'),
        );
        const spawned = this.spawnEnemyAt(eliteKind, sx, sy, true, {
          hpMultOverride: eliteHpMult,
          allowedAffixes,
        });
        if (spawned.eliteAffix) this.elitesAffixesThisWave.push(spawned.eliteAffix);
        const affixMeta = spawned.eliteAffix ? ELITE_AFFIX_META[spawned.eliteAffix] : null;
        this.pushFloatingText({
          x: sx,
          y: sy - 34,
          vy: -30,
          text: affixMeta ? `★ 双精英 · ${affixMeta.label}降临!` : '★ 第二精英降临!',
          color: affixMeta ? affixMeta.color : '#fde047',
          crit: true,
          life: 1.6,
          maxLife: 1.6,
        });
      }
    }

    // V1.25 无尽高层（W21+）三精英增援：前两只先发后，剩 52% 时从侧翼刷出第 3 只互不同词缀精英（全场至多 1 只雷域）
    if (
      isTripleEliteWave &&
      this.secondEliteSpawnedThisWave &&
      !this.thirdEliteSpawnedThisWave &&
      this.waveTimeLeft <= spec.durationSec * 0.52
    ) {
      this.thirdEliteSpawnedThisWave = true;
      const eliteKind = spec.pool[Math.max(0, spec.pool.length - 3)] ?? 'assassin';
      const ang = this.firstEliteSpawnAngle + Math.PI * 0.5 + (this.rng() - 0.5) * 0.5;
      const sx = Math.max(64, Math.min(this.arenaW - 64, this.playerX + Math.cos(ang) * 350));
      const sy = Math.max(64, Math.min(this.arenaH - 64, this.playerY + Math.sin(ang) * 285));
      const hasStormAlready = this.elitesAffixesThisWave.includes('storm_caller');
      const hasMusicianAlready = this.elitesAffixesThisWave.includes('neon_musician');
      const allowedAffixes = ELITE_AFFIX_LIST.filter(
        (a) =>
          !this.elitesAffixesThisWave.includes(a) &&
          (!hasStormAlready || a !== 'storm_caller') &&
          (!hasMusicianAlready || a !== 'neon_musician'),
      );
      const spawned = this.spawnEnemyAt(eliteKind, sx, sy, true, {
        hpMultOverride: eliteHpMult,
        allowedAffixes,
      });
      if (spawned.eliteAffix) this.elitesAffixesThisWave.push(spawned.eliteAffix);
      const affixMeta = spawned.eliteAffix ? ELITE_AFFIX_META[spawned.eliteAffix] : null;
      this.pushFloatingText({
        x: sx,
        y: sy - 34,
        vy: -30,
        text: affixMeta ? `★ 三煞增援 · ${affixMeta.label}降临!` : '★ 第三精英增援!',
        color: affixMeta ? affixMeta.color : '#f43f5e',
        crit: true,
        life: 1.7,
        maxLife: 1.7,
      });
    }

    // V1.46 惊喜盗宝事件：黄金盗宝怪（主线 W4~W11 每局保底 1 只、无尽逢 7 的倍数层刷 1 只，绝不印钞破坏经济！）
    const isBossWaveNow = Boolean(spec.bossKind || (spec.bossPool && spec.bossPool.length > 0));
    if (!isBossWaveNow && !this.goblinSpawnedThisWave && this.waveElapsedSec >= 8) {
      const waveNum = this.waveIndex + 1;
      const shouldSpawnGoblin = this.endlessMode
        ? waveNum >= 7 && waveNum % 7 === 0
        : this.goblinsSpawnedThisRun < 1 &&
          waveNum >= 4 &&
          waveNum <= 11 &&
          (waveNum >= 9 || this.rng() < 0.34);
      this.goblinSpawnedThisWave = true;
      if (shouldSpawnGoblin) {
        this.goblinsSpawnedThisRun += 1;
        const ga = this.rng() * Math.PI * 2;
        const gx = Math.max(72, Math.min(this.arenaW - 72, this.playerX + Math.cos(ga) * 235));
        const gy = Math.max(72, Math.min(this.arenaH - 72, this.playerY + Math.sin(ga) * 210));
        this.spawnEnemyAt('loot_goblin', gx, gy, false);
      }
    }

    // ⚡ 怪潮来袭（第 3 波起非 Boss 波倒计时 12 秒触发一轮环形围剿；Boss 波关闭此通用触发保持战斗读招干净）
    if (
      !isBossWaveNow &&
      this.waveIndex >= 2 &&
      !this.swarmRushTriggered &&
      this.waveTimeLeft <= 12 &&
      this.waveTimeLeft > 3
    ) {
      this.swarmRushTriggered = true;
      this.swarmRushBannerTimer = 2.2;
      const rushCount = spec.isHorde ? (this.ecoMode ? 12 : 18) : this.ecoMode ? 10 : 14;
      const maxCap = this.ecoMode ? Math.round(spec.maxAlive * 0.68) : spec.maxAlive;
      const hordeHpOverride = spec.isHorde ? 0.72 : undefined;
      for (let i = 0; i < rushCount && this.enemies.length < maxCap; i++) {
        const ang = (i / rushCount) * Math.PI * 2 + this.rng() * 0.2;
        const dist = 330 + this.rng() * 90;
        const sx = Math.max(48, Math.min(this.arenaW - 48, this.playerX + Math.cos(ang) * dist));
        const sy = Math.max(48, Math.min(this.arenaH - 48, this.playerY + Math.sin(ang) * dist));
        const kind = i === 0 ? spec.pool[spec.pool.length - 1] : spec.pool[i % Math.min(2, spec.pool.length)];
        this.spawnEnemyAt(kind, sx, sy, false, hordeHpOverride ? { hpMultOverride: hordeHpOverride } : undefined);
      }
      this.triggerShake(0.16, 4);
      this.onSound?.('wave_clear');
    }

    const maxAlive = this.ecoMode ? Math.round(spec.maxAlive * 0.68) : spec.maxAlive;
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.enemies.length < maxAlive) {
      const rushFactor = this.swarmRushTriggered ? 0.72 : 1;
      // 成群刷怪：独立狂潮波（普通/无尽）或无尽中后期自动小队齐出，维持 98 只同屏上限的同时拉满割草爽感
      const clusterSize = isBossWaveNow
        ? 1
        : spec.isHorde
          ? this.ecoMode
            ? 2
            : 3
          : this.endlessMode
            ? this.waveIndex >= 15
              ? this.ecoMode
                ? 2
                : 3
              : this.waveIndex >= 7
                ? 2
                : 1
            : 1;
      const clusterIntervalScale = clusterSize === 3 ? 1.55 : clusterSize === 2 ? 1.25 : 1;
      this.spawnTimer =
        spec.spawnIntervalSec * rushFactor * clusterIntervalScale * (0.85 + this.rng() * 0.3);

      const baseAng = this.rng() * Math.PI * 2;
      const baseDist = 410 + this.rng() * 140;
      const mobHpOverride = spec.isHorde ? 0.72 : undefined;
      for (let c = 0; c < clusterSize && this.enemies.length < maxAlive; c++) {
        const kind = spec.pool[Math.floor(this.rng() * spec.pool.length)];
        const ang = baseAng + (c - (clusterSize - 1) * 0.5) * 0.22 + (this.rng() - 0.5) * 0.08;
        const dist = baseDist + (c > 0 ? (this.rng() - 0.5) * 55 : 0);
        const sx = Math.max(48, Math.min(this.arenaW - 48, this.playerX + Math.cos(ang) * dist));
        const sy = Math.max(48, Math.min(this.arenaH - 48, this.playerY + Math.sin(ang) * dist));
        this.spawnEnemyAt(kind, sx, sy, false, mobHpOverride ? { hpMultOverride: mobHpOverride } : undefined);
      }
    }
  }

  public spawnEnemyAt(
    kind: EnemyKind,
    x: number,
    y: number,
    isElite = false,
    options?: {
      hpMultOverride?: number;
      allowedAffixes?: EliteAffix[];
      excludeAffix?: EliteAffix | null;
      isBossLieutenant?: boolean;
    },
  ): EnemyEntity {
    const def = ENEMIES[kind];
    const ch = CHAPTERS[this.chapterId];
    // V1.29 无尽模式使用锚定 W30 按角色分轨曲线（normal / elite / boss），31+ 层不再对 waveHpCurve 二次叠加
    const endlessRole: 'normal' | 'elite' | 'boss' = def.isBoss ? 'boss' : isElite ? 'elite' : 'normal';
    const endlessCurve = this.endlessMode
      ? getEndlessScaling(this.waveIndex, this.endlessBossKills, endlessRole)
      : null;
    const crisis = !this.endlessMode ? CRISIS_LEVELS[this.crisisLevel] : CRISIS_LEVELS[0];
    const baseChapterHpMult = this.endlessMode ? 1.0 : ch.hpMult * crisis.hpMult;
    const baseChapterDmgMult = this.endlessMode ? 1.15 : ch.dmgMult * crisis.dmgMult;
    const endlessHpExtra = endlessCurve ? endlessCurve.hpMult : 1;
    const endlessDmgExtra = endlessCurve ? endlessCurve.dmgMult : 1;
    // 非线性波次血量曲线：仅 CH.01 新手章保留前两波血量折减；无尽 31+ 层锚定 W30（w=29）避免与幂曲线双重叠乘
    const useEarlyRamp = !this.endlessMode && this.chapterId === 'bamboo';
    const earlyRamp = useEarlyRamp ? (this.waveIndex === 0 ? 0.72 : this.waveIndex === 1 ? 0.88 : 1) : 1;
    const hpWaveIdx = this.endlessMode ? Math.min(this.waveIndex, 29) : this.waveIndex;
    const waveHpCurve = def.isBoss
      ? 1 + hpWaveIdx * 0.3
      : (1 + hpWaveIdx * 0.22 + Math.pow(Math.max(0, hpWaveIdx - 2), 1.38) * 0.1) * earlyRamp;
    const hpExtra = options?.hpMultOverride ?? 1;
    const hpScale = waveHpCurve * baseChapterHpMult * endlessHpExtra * (isElite ? 12 : 1) * hpExtra;
    // V1.25 消除无尽模式伤害双重叠乘：无尽基础斜率在 W10 封顶 1.54×，中后期全权交由 getEndlessScaling 统一控制，避免 25+ 层 Boss 一碰即秒！
    const baseWaveDmgRamp = this.endlessMode
      ? 1 + Math.min(this.waveIndex, 9) * 0.06
      : 1 + this.waveIndex * 0.11;
    const dmgScale =
      baseWaveDmgRamp *
      baseChapterDmgMult *
      endlessDmgExtra *
      (useEarlyRamp && this.waveIndex === 0 ? 0.8 : 1) *
      (isElite ? (options?.isBossLieutenant ? 1.25 : 1.45) : 1);
    const nightmareSpeedBoost = !this.endlessMode && this.chapterId === 'void' && this.waveIndex >= 3 && !def.isBoss ? 1.06 : 1;
    const maxHp = Math.max(8, Math.round(def.baseHp * hpScale));
    let eliteAffix: EliteAffix | undefined;
    if (isElite && !def.isBoss) {
      const pool = (options?.allowedAffixes && options.allowedAffixes.length > 0
        ? options.allowedAffixes
        : ELITE_AFFIX_LIST
      ).filter((a) => !options?.excludeAffix || a !== options.excludeAffix);
      const effectivePool = pool.length > 0 ? pool : ELITE_AFFIX_LIST;
      eliteAffix = effectivePool[Math.floor(this.rng() * effectivePool.length)];
    }

    const enemy: EnemyEntity = {
      id: this.nextId++,
      kind,
      x,
      y,
      vx: 0,
      vy: 0,
      hp: maxHp,
      maxHp,
      speed:
        def.speed *
        Math.min(2.1, 1 + this.waveIndex * 0.026) *
        (isElite ? 1.12 : 1) *
        nightmareSpeedBoost *
        crisis.enemySpeedMult *
        (this.hasDailyMutator('swift_hunt') ? 1.25 : 1),
      damage: Math.round(def.damage * dmgScale),
      radius: isElite && !def.isBoss
        ? Math.max(25, Math.min(31, Math.round(def.radius * (options?.isBossLieutenant ? 1.28 : 1.38))))
        : Math.round(def.radius * (isElite ? (options?.isBossLieutenant ? 1.28 : 1.38) : 1)),
      goldDrop: Math.round(def.goldDrop * (isElite ? 3.5 : 1)),
      facingX: x >= this.playerX ? -1 : 1,
      walkPhase: this.rng() * Math.PI * 2,
      flashTimer: 0,
      hitSquash: 0,
      knockVx: 0,
      knockVy: 0,
      aiState: 'chase',
      aiTimer: def.isBoss ? 1.45 : 1.5 + this.rng() * 1.5,
      aimAngle: 0,
      attackSwing: 0,
      isBoss: Boolean(def.isBoss),
      isElite,
      eliteAffix,
      eliteSkillTimer: eliteAffix ? 1.45 : undefined,
      bossPhase: def.isBoss ? 1 : undefined,
      isBossLieutenant: options?.isBossLieutenant ? true : undefined,
      isSummonedMinion: options?.isBossLieutenant ? true : undefined,
      cloakAlpha: kind === 'assassin' ? 1 : undefined,
      bossIntroTimer: def.isBoss ? 1.25 : undefined,
      bossIntroMax: def.isBoss ? 1.25 : undefined,
      bossAnim: def.isBoss || isElite ? 'idle' : undefined,
      bossAnimTimer: def.isBoss || isElite ? 0 : undefined,
      bossAnimMax: def.isBoss || isElite ? 0.1 : undefined,
      bossSlashDir: def.isBoss || isElite ? 1 : undefined,
      bossSkillIdx: def.isBoss || isElite ? 0 : undefined,
      bossSegments:
        kind === 'boss_zhulong'
          ? Array.from({ length: 9 }, (_, segIdx) => ({
              x: x + segIdx * 24,
              y: y + Math.sin(segIdx * 0.7) * 14,
            }))
          : undefined,
      goblinEscapeTimer: kind === 'loot_goblin' ? 12 : undefined,
      goblinEscapeMax: kind === 'loot_goblin' ? 12 : undefined,
      goblinHitDropCd: kind === 'loot_goblin' ? 0 : undefined,
      twinShieldSide: kind === 'boss_twins' ? 'none' : undefined,
      shieldFacingAngle:
        kind === 'boss_xuanwu' || eliteAffix === 'qin_vanguard'
          ? Math.atan2(this.playerY - y, this.playerX - x)
          : undefined,
    };
    this.enemies.push(enemy);
    if (!def.labOnly) {
      this.onDiscover?.('enemy', kind);
    }
    if (kind === 'boss_twins') {
      // 同步召唤伴生月神「望舒」（共享 boss_twins 血池，零改动单 Boss HUD！）
      const mx = Math.max(88, Math.min(this.arenaW - 88, this.playerX - (x - this.playerX) * 0.72));
      const my = Math.max(88, Math.min(this.arenaH - 88, this.playerY - (y - this.playerY) * 0.55 - 50));
      const moon = this.spawnEnemyAt('mage', mx, my, false);
      moon.bossNodeKind = 'moon_twin';
      moon.bossNodeOwnerId = enemy.id;
      moon.isSummonedMinion = true;
      moon.maxHp = enemy.maxHp;
      moon.hp = enemy.maxHp;
      moon.speed = Math.round(enemy.speed * 1.06);
      moon.damage = Math.round(enemy.damage * 0.92);
      moon.radius = 34;
      moon.aiTimer = 1.35;
      moon.bossAnim = 'idle';
      moon.bossAnimTimer = 0;
      moon.bossAnimMax = 0.1;
    }
    if (def.isBoss) {
      this.emitBossEntranceBanner(enemy);
    } else if (kind === 'loot_goblin') {
      this.pushShockwave({
        x: enemy.x,
        y: enemy.y,
        maxRadius: 110,
        color: '#fbbf24',
        accentColor: '#fef08a',
        kind: 'plasma',
        life: 0.4,
        maxLife: 0.4,
        rotation: 0,
      });
      this.pushFloatingText({
        x: enemy.x,
        y: enemy.y - enemy.radius - 52,
        vy: -24,
        text: '💰 黄金盗宝怪现身! 限时追击!',
        color: '#fde047',
        crit: true,
        life: 1.8,
        maxLife: 1.8,
      });
    } else if (isElite && eliteAffix) {
      // 小 Boss 级独立精英战将非阻塞登场闪光与战将横幅（不阻塞单测即时触发技能）
      const em = ELITE_AFFIX_META[eliteAffix];
      this.pushShockwave({
        x: enemy.x,
        y: enemy.y,
        maxRadius: 125,
        color: em.color,
        accentColor: em.accentColor,
        kind:
          eliteAffix === 'frost_nova'
            ? 'frost_star'
            : eliteAffix === 'inferno'
              ? 'flame_vortex'
              : eliteAffix === 'storm_caller'
                ? 'emp_blast'
                : 'plasma',
        life: 0.38,
        maxLife: 0.38,
        rotation: 0,
      });
      this.spawnBurstParticles(enemy.x, enemy.y, em.color, 12);
      this.pushFloatingText({
        x: enemy.x,
        y: enemy.y - enemy.radius - 32,
        vy: -24,
        text: options?.isBossLieutenant ? `⚡ 副官·${em.championName}` : `⚡ ${em.championName} · 登场!`,
        color: em.color,
        crit: true,
        life: 1.5,
        maxLife: 1.5,
      });
    }
    return enemy;
  }

  private getBossVfxMeta(kind: EnemyKind): {
    primary: string;
    accent: string;
    shockKind: ShockwaveRingEntity['kind'];
    entranceText: string;
    defeatText: string;
  } {
    if (kind === 'boss_samurai') {
      return {
        primary: '#34d399',
        accent: '#fde047',
        shockKind: 'plasma',
        entranceText: '👑 竹林影武者 · 降临!',
        defeatText: '✨ 竹林影武者 · 讨伐!',
      };
    }
    if (kind === 'boss_fox') {
      return {
        primary: '#fb923c',
        accent: '#fde047',
        shockKind: 'flame_vortex',
        entranceText: '👑 九尾炎灵狐 · 显圣!',
        defeatText: '✨ 九尾炎灵狐 · 讨伐!',
      };
    }
    if (kind === 'boss_catgod') {
      return {
        primary: '#38bdf8',
        accent: '#c084fc',
        shockKind: 'emp_blast',
        entranceText: '👑 零号机械猫神 · 降维!',
        defeatText: '✨ 零号机械猫神 · 神核崩解!',
      };
    }
    if (kind === 'boss_zhulong') {
      return {
        primary: '#06b6d4',
        accent: '#fbbf24',
        shockKind: 'flame_vortex',
        entranceText: '🐉 烛龙星虺 · 衔烛临世!',
        defeatText: '✨ 烛龙星虺 · 昼夜归寂!',
      };
    }
    if (kind === 'boss_spider') {
      return {
        primary: '#f43f5e',
        accent: '#f472b6',
        shockKind: 'crimson_moon',
        entranceText: '🕸️ 盘丝织命姬 · 登台起舞!',
        defeatText: '✨ 盘丝织命姬 · 天网断丝!',
      };
    }
    if (kind === 'boss_astrolabe') {
      return {
        primary: '#38bdf8',
        accent: '#fde047',
        shockKind: 'plasma',
        entranceText: '🧭 浑天星仪 · 司时降临!',
        defeatText: '✨ 浑天星仪 · 星枢停摆!',
      };
    }
    if (kind === 'boss_taotie') {
      return {
        primary: '#10b981',
        accent: '#fbbf24',
        shockKind: 'plasma',
        entranceText: '🐂 青铜饕餮 · 镇岳降临!',
        defeatText: '✨ 青铜饕餮 · 铜躯瓦解!',
      };
    }
    if (kind === 'boss_twins') {
      return {
        primary: '#f59e0b',
        accent: '#38bdf8',
        shockKind: 'flame_vortex',
        entranceText: '☀️ 日月双灵 · 曦和望舒降世!',
        defeatText: '✨ 日月双灵 · 交蚀归寂!',
      };
    }
    if (kind === 'boss_xuanwu') {
      return {
        primary: '#0284c7',
        accent: '#fb923c',
        shockKind: 'frost_star',
        entranceText: '🐢 玄武穹盾 · 镇海降临!',
        defeatText: '✨ 玄武穹盾 · 穹甲崩碎!',
      };
    }
    return {
      primary: '#f43f5e',
      accent: '#fde047',
      shockKind: 'crimson_moon',
      entranceText: '👑 终焉双刃机皇 · 君临!',
      defeatText: '✨ 终焉双刃机皇 · 讨伐!',
    };
  }

  private emitBossEntranceBanner(boss: EnemyEntity): void {
    const meta = this.getBossVfxMeta(boss.kind);
    this.emitRing(boss.x, boss.y, meta.primary, 135);
    this.pushFloatingText({
      x: boss.x,
      y: boss.y - boss.radius - 46,
      vy: -22,
      text: meta.entranceText,
      color: meta.accent,
      crit: true,
      life: 1.9,
      maxLife: 1.9,
    });
  }

  /** 开发测试场专用：一键重播首领戏剧化降临入场动画 */
  public replayBossIntro(boss: EnemyEntity): void {
    if (!boss.isBoss) return;
    boss.bossIntroTimer = 1.25;
    boss.bossIntroMax = 1.25;
    boss.aiState = 'chase';
    boss.aiTimer = 1.45;
    boss.bossAnim = 'idle';
    boss.bossAnimTimer = 0;
    boss.bossAnimMax = 0.1;
    this.emitBossEntranceBanner(boss);
  }

  /** 开发测试场专用：一键演示首领多段核心崩解超新星击败特效 */
  public triggerBossDeathDemo(boss: EnemyEntity): void {
    if (!boss.isBoss) return;
    const idx = this.enemies.indexOf(boss);
    if (idx >= 0) {
      this.enemies.splice(idx, 1);
    }
    this.spawnBossDeathEffect(boss);
    this.triggerShake(0.55, 11);
    this.onSound?.('boss_death');
  }

  /** 开发测试场专用：一键切换首领至指定阶段（P1/P2/P3），便于实验室逐阶段检视招式与视觉 */
  public forceBossPhase(boss: EnemyEntity, targetPhase: 1 | 2 | 3): void {
    if (!boss.isBoss || boss.hp <= 0) return;
    boss.bossIntroTimer = 0;
    boss.bossUltTimer = 0;
    boss.phaseTransitionTimer = 0;
    boss.aiState = 'chase';
    boss.aiTimer = 0.25;
    if (targetPhase === 1) {
      boss.bossPhase = 1;
      boss.hp = boss.maxHp;
    } else if (targetPhase === 2) {
      boss.bossPhase = 1;
      boss.hp = Math.floor(boss.maxHp * 0.69);
    } else {
      boss.bossPhase = 2;
      boss.hp = Math.floor(boss.maxHp * 0.34);
    }
  }

  /**
   * 触发 4 大关底首领「4 拍电影级专属终极大招」（供实战周期/转阶段自动触发，及特效实验室一键演示！）
   * - Beat 1 (0.00~0.85s): 舞台微暗角聚光 + 大招名横幅 + 专属奥义蓄势姿态
   * - Beat 2 (0.85~2.55s): 多拍高潮（次元居合斩痕 / 九尾莲华天幕 / 天基轨道网格+歼星炮 / 万刃幻影星剑）
   * - Beat 3 (2.55s): 终结大爆裂与巨型刀光/冲击波
   * - Beat 4 (2.55~3.55s): 1.0s 喘息破绽输出窗（exhaust）
   */
  public triggerBossUltimate(boss: EnemyEntity, force = false): boolean {
    if (!boss.isBoss || boss.hp <= 0) return false;
    // V1.47 双王协战 Attack Token 校验：严禁两只 Boss 同帧开 4 拍全屏大招，并确保收束后有 4.5s 喘息间隔
    if (!force && this.getActiveBosses().length >= 2) {
      if (
        (this.bossUltTokenOwnerId !== null && this.bossUltTokenOwnerId !== boss.id) ||
        this.bossUltGlobalCooldown > 0
      ) {
        boss.aiTimer = Math.max(boss.aiTimer, 1.85);
        boss.bossSkillIdx = Math.max(0, (boss.bossSkillIdx ?? 1) - 1);
        return false;
      }
    }
    this.bossUltTokenOwnerId = boss.id;
    const meta = this.getBossVfxMeta(boss.kind);
    const ultNames: Record<string, string> = {
      boss_samurai: '🌟 奥义 · 瞬影·千竹次元斩!',
      boss_fox: '🌟 奥义 · 九尾显圣·红莲天幕!',
      boss_catgod: '🌟 奥义 · 零号降维·天基歼星协议!',
      boss_zhulong: '🌟 奥义 · 衔烛盘天·昼夜星涡!',
      boss_spider: '🌟 奥义 · 天罗织命·八荒绯丝!',
      boss_astrolabe: '🌟 奥义 · 十二星辰·浑天裁决!',
      boss_taotie: '🌟 奥义 · 裂岳吞星·三连狂撞!',
      boss_twins: '🌟 奥义 · 日月同辉·交蚀天轮!',
      boss_xuanwu: '🌟 奥义 · 四象归元·玄冥炮阵!',
      boss: '🌟 奥义 · 终焉皇权·万刃星陨!',
    };
    boss.aiState = 'chase';
    boss.bossIntroTimer = 0;
    boss.bossUltMax = 3.55;
    boss.bossUltTimer = 3.55;
    boss.bossUltBeat = 0;
    boss.aimAngle = Math.atan2(this.playerY - boss.y, this.playerX - boss.x);
    this.setBossAnim(boss, 'ult_charge', 0.85, boss.aimAngle);

    // 舞台轻微聚光暗角 + 专属奥义宣言横幅 + 蓄势冲击环
    this.ultCutInTimer = Math.max(this.ultCutInTimer, 0.52);
    this.pushShockwave({
      x: boss.x,
      y: boss.y,
      maxRadius: 210,
      color: meta.primary,
      accentColor: meta.accent,
      kind: meta.shockKind,
      life: 0.46,
      maxLife: 0.46,
      rotation: 0,
    });
    this.pushFloatingText({
      x: boss.x,
      y: boss.y - boss.radius - 58,
      vy: -20,
      text: ultNames[boss.kind] ?? '🌟 首领终极奥义!',
      color: '#fde047',
      crit: true,
      life: 2.1,
      maxLife: 2.1,
    });
    this.triggerShake(0.28, 7.5);
    this.onSound?.('boss_telegraph');
    return true;
  }

  private spawnBossLine(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    halfWidth: number,
    color: string,
    accentColor: string,
    style: BossTelegraphLine['style'],
    warmupSec: number,
    damage: number,
  ): void {
    const cap = this.ecoMode ? 12 : 20;
    if (this.bossLines.length >= cap) this.bossLines.shift();
    this.bossLines.push({
      id: this.nextId++,
      x1,
      y1,
      x2,
      y2,
      halfWidth,
      color,
      accentColor,
      style,
      warmupSec,
      maxWarmupSec: Math.max(0.1, warmupSec),
      detonateLife: 0.36,
      maxDetonateLife: 0.36,
      detonated: false,
      damage,
    });
  }

  private pointToSegmentDist(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
    const vx = x2 - x1;
    const vy = y2 - y1;
    const lenSq = vx * vx + vy * vy;
    if (lenSq <= 0.001) return Math.hypot(px - x1, py - y1);
    const t = Math.max(0, Math.min(1, ((px - x1) * vx + (py - y1) * vy) / lenSq));
    return Math.hypot(px - (x1 + vx * t), py - (y1 + vy * t));
  }

  private updateAstrolabeZones(dt: number): void {
    for (let i = this.astrolabeZones.length - 1; i >= 0; i--) {
      const z = this.astrolabeZones[i];
      if (!z.detonated) {
        z.warmupSec -= dt;
        if (z.warmupSec <= 0) {
          z.detonated = true;
          const dx = this.playerX - z.x;
          const dy = this.playerY - z.y;
          const dist = Math.hypot(dx, dy);
          const ang = Math.atan2(dy, dx);
          const diff = Math.abs(Math.atan2(Math.sin(ang - z.safeAngle), Math.cos(ang - z.safeAngle)));
          const inSafeSector = dist <= z.radius && diff <= z.safeHalfAngle;
          if (inSafeSector) {
            // 玩家成功踏入翡翠生门扇区：无伤并触发「逆时洞察」破防首领！
            const boss = this.enemies.find((en) => en.id === z.sourceBossId && en.hp > 0);
            if (boss) {
              boss.bossBreakTimer = Math.max(boss.bossBreakTimer ?? 0, 3.6);
            }
            this.pushShockwave({
              x: this.playerX,
              y: this.playerY,
              maxRadius: 110,
              color: '#34d399',
              accentColor: '#fde047',
              kind: 'plasma',
              life: 0.42,
              maxLife: 0.42,
              rotation: 0,
            });
            this.pushFloatingText({
              x: this.playerX,
              y: this.playerY - 38,
              vy: -28,
              text: '✨ 逆时洞察! 浑天破防(+22%)',
              color: '#34d399',
              crit: true,
              life: 1.65,
              maxLife: 1.65,
            });
          } else if (dist <= z.radius + 14) {
            this.damagePlayer(z.damage);
          }
          this.triggerShake(0.36, 9.5);
          this.onSound?.('boss_burst');
        }
      } else {
        z.detonateLife -= dt;
        if (z.detonateLife <= 0) {
          this.astrolabeZones.splice(i, 1);
        }
      }
    }
  }

  /** 为候补神话首领生成可破坏战术子节点（日月星珠 / 彩灯傀儡茧） */
  private spawnBossNode(
    owner: EnemyEntity,
    nodeKind: 'sun_orb' | 'lantern_cocoon',
    x: number,
    y: number,
  ): EnemyEntity {
    const cx = Math.max(76, Math.min(this.arenaW - 76, x));
    const cy = Math.max(76, Math.min(this.arenaH - 76, y));
    const baseKind: EnemyKind = nodeKind === 'sun_orb' ? 'turret' : 'lantern';
    const node = this.spawnEnemyAt(baseKind, cx, cy, false);
    node.bossNodeKind = nodeKind;
    node.bossNodeOwnerId = owner.id;
    node.isSummonedMinion = true;
    node.speed = 0;
    node.damage = 0;
    node.radius = nodeKind === 'sun_orb' ? 20 : 19;
    const hpRatio = nodeKind === 'sun_orb' ? 0.022 : 0.018;
    node.maxHp = Math.max(160, Math.round(owner.maxHp * hpRatio));
    node.hp = node.maxHp;
    node.bossNodeMaxTimer = nodeKind === 'sun_orb' ? 10 : 4.2;
    node.bossNodeTimer = node.bossNodeMaxTimer;
    this.emitRing(cx, cy, nodeKind === 'sun_orb' ? '#fbbf24' : '#f472b6', 64);
    return node;
  }

  /** 更新烛龙星虺 9 节实时物理链坐标（定长平滑跟随，杜绝折叠重叠） */
  private updateBossSegments(e: EnemyEntity, dt: number): void {
    if (!e.bossSegments || e.bossSegments.length === 0) return;
    e.bossSegments[0].x = e.x;
    e.bossSegments[0].y = e.y;
    const segLen = 25;
    for (let s = 1; s < e.bossSegments.length; s++) {
      const prev = e.bossSegments[s - 1];
      const cur = e.bossSegments[s];
      let dx = cur.x - prev.x;
      let dy = cur.y - prev.y;
      const d = Math.hypot(dx, dy);
      if (d < 0.001) {
        dx = -e.facingX;
        dy = 0;
      } else {
        dx /= d;
        dy /= d;
      }
      // 柔和的龙身正弦侧摆，让 9 节游龙即使静止也有鲜活的游曳韵律
      const sway = Math.sin(this.elapsedSec * 5.2 - s * 0.72) * 18 * dt;
      const px = -dy;
      const py = dx;
      const nx = prev.x + dx * segLen + px * sway;
      const ny = prev.y + dy * segLen + py * sway;
      const rdx = nx - prev.x;
      const rdy = ny - prev.y;
      const rd = Math.hypot(rdx, rdy) || 1;
      cur.x = prev.x + (rdx / rd) * segLen;
      cur.y = prev.y + (rdy / rd) * segLen;
    }
  }

  private updateBossLines(dt: number): void {
    for (let i = this.bossLines.length - 1; i >= 0; i--) {
      const l = this.bossLines[i];
      if (!l.detonated) {
        l.warmupSec -= dt;
        if (l.warmupSec <= 0) {
          l.detonated = true;
          // 爆裂瞬间：高光束 + 沿线晶屑火花 + 公平线段伤害判定！
          this.pushBeam({
            x1: l.x1,
            y1: l.y1,
            x2: l.x2,
            y2: l.y2,
            color: l.color,
            coreColor: '#ffffff',
            width: Math.max(9, l.halfWidth * 0.9),
            life: 0.26,
            maxLife: 0.26,
          });
          const mx = (l.x1 + l.x2) * 0.5;
          const my = (l.y1 + l.y2) * 0.5;
          this.spawnBurstParticles(mx, my, l.accentColor, 8);
          const dToPlayer = this.pointToSegmentDist(this.playerX, this.playerY, l.x1, l.y1, l.x2, l.y2);
          if (dToPlayer <= l.halfWidth + 11) {
            this.damagePlayer(l.damage);
          }
          this.triggerShake(0.18, 6);
        }
      } else {
        l.detonateLife -= dt;
        if (l.detonateLife <= 0) {
          this.bossLines.splice(i, 1);
        }
      }
    }
  }

  /**
   * 推进 4 位首领的 4 拍电影级终极大招演出（返回 true 表示当前帧由大招全权接管移动与动作）
   */
  private updateBossUltimate(e: EnemyEntity, dt: number): boolean {
    if (!e.isBoss || !e.bossUltTimer || e.bossUltTimer <= 0 || !e.bossUltMax) return false;
    e.bossUltTimer = Math.max(0, e.bossUltTimer - dt);
    const elapsed = e.bossUltMax - e.bossUltTimer;
    let beat = e.bossUltBeat ?? 0;

    // 默认期间原地稳立/悬空，仅由特定节拍触发闪现位移
    e.vx = 0;
    e.vy = 0;
    const clampX = (v: number) => Math.max(96, Math.min(this.arenaW - 96, v));
    const clampY = (v: number) => Math.max(96, Math.min(this.arenaH - 96, v));

    if (e.kind === 'boss_samurai') {
      // 【瞬狱·千竹次元斩】Beat 2: 4 次瞬闪划出延迟次元斩痕 -> Beat 3: 收刀同步引爆 + 中心满月绝斩！
      const flashTimes = [0.85, 1.2, 1.55, 1.9];
      while (beat < flashTimes.length && elapsed >= flashTimes[beat]) {
        const prevX = e.x;
        const prevY = e.y;
        const ringA = beat * (Math.PI * 0.5) + 0.45 + e.id * 0.3;
        const destX = clampX(this.playerX + Math.cos(ringA) * 210);
        const destY = clampY(this.playerY + Math.sin(ringA) * 210);
        // 瞬闪翠金残影
        for (let k = 0; k < 4; k++) {
          const u = k / 4;
          this.pushAfterimage({
            x: prevX + (destX - prevX) * u,
            y: prevY + (destY - prevY) * u,
            facingX: destX >= prevX ? 1 : -1,
            color: k % 2 === 0 ? '#34d399' : '#fde047',
            life: 0.32,
            maxLife: 0.32,
          });
        }
        e.x = destX;
        e.y = destY;
        const cutA = Math.atan2(this.playerY - destY, this.playerX - destX) + (beat % 2 === 0 ? 0.14 : -0.14);
        const cx = this.playerX + Math.cos(cutA + Math.PI * 0.5) * ((beat % 2 === 0 ? 1 : -1) * 42);
        const cy = this.playerY + Math.sin(cutA + Math.PI * 0.5) * ((beat % 2 === 0 ? 1 : -1) * 42);
        const syncWarmup = Math.max(0.32, 2.52 - elapsed);
        this.spawnBossLine(
          cx - Math.cos(cutA) * 390,
          cy - Math.sin(cutA) * 390,
          cx + Math.cos(cutA) * 390,
          cy + Math.sin(cutA) * 390,
          17,
          '#34d399',
          '#fde047',
          'dimensional_cut',
          syncWarmup,
          Math.round(e.damage * 0.96),
        );
        this.setBossAnim(e, 'ult_active', 0.36, cutA);
        this.emitRing(destX, destY, '#34d399', 88);
        beat += 1;
      }
      if (beat === 4 && elapsed >= 2.52) {
        // Beat 3: 收刀入鞘，4 道次元斩痕同步引爆 + 中心 195px 满月绝斩！
        const aimA = Math.atan2(this.playerY - e.y, this.playerX - e.x);
        this.setBossAnim(e, 'slash', 0.34, aimA);
        this.pushSlashBurst({
          x: e.x,
          y: e.y,
          angle: aimA,
          radius: 195,
          spread: 3.6,
          color: '#34d399',
          life: 0.4,
          maxLife: 0.4,
        });
        this.pushShockwave({
          x: e.x,
          y: e.y,
          maxRadius: 245,
          color: '#34d399',
          accentColor: '#fde047',
          kind: 'plasma',
          life: 0.5,
          maxLife: 0.5,
          rotation: aimA,
        });
        this.triggerShake(0.36, 9.5);
        beat += 1;
      }
    } else if (e.kind === 'boss_fox') {
      // 【九尾显圣·红莲天幕】Beat 2: 360°九尾太阳轮升空，3 轮莲华炎阵 + 9 尾尖螺旋狐火 -> Beat 3: 三连巨型炎鞭波！
      const lotusTimes = [0.85, 1.4, 1.95];
      while (beat < lotusTimes.length && elapsed >= lotusTimes[beat]) {
        this.setBossAnim(e, 'ult_active', 0.52, e.aimAngle);
        const nodes = beat === 2 ? 6 : 5;
        const ringR = beat === 1 ? 156 : 112;
        const rot = beat * 0.55 + this.elapsedSec * 0.4;
        for (let k = 0; k < nodes; k++) {
          const a = (k / nodes) * Math.PI * 2 + rot;
          this.spawnHazard(
            this.playerX + Math.cos(a) * ringR,
            this.playerY + Math.sin(a) * ringR,
            66,
            0.86,
            Math.round(e.damage * 0.9),
            k % 2 === 0 ? '#fb923c' : '#f43f5e',
          );
        }
        // 9 条巨尾尾尖同步激射 9 枚金绯狐火花瓣！
        for (let k = 0; k < 9; k++) {
          const a = (k / 9) * Math.PI * 2 + beat * 0.35;
          this.pushProjectile({
            id: this.nextId++,
            fromEnemy: true,
            isBossCore: true,
            x: e.x + Math.cos(a) * 48,
            y: e.y + Math.sin(a) * 48,
            prevX: e.x,
            prevY: e.y,
            vx: Math.cos(a) * 255,
            vy: Math.sin(a) * 255,
            angle: a,
            damage: Math.round(e.damage * 0.78),
            radius: 8,
            color: k % 2 === 0 ? '#fde047' : '#f43f5e',
            pierceLeft: 1,
            hitIds: new Set(),
            lifeSec: 2.9,
            knockback: 0,
            critChance: 0,
          });
        }
        this.pushShockwave({
          x: e.x,
          y: e.y,
          maxRadius: 215,
          color: '#fb923c',
          accentColor: '#fde047',
          kind: 'flame_vortex',
          life: 0.48,
          maxLife: 0.48,
          rotation: rot,
        });
        beat += 1;
      }
      if (beat === 3 && elapsed >= 2.52) {
        // Beat 3: 九尾合拢前甩三层红莲烈焰鞭浪！
        const aimA = Math.atan2(this.playerY - e.y, this.playerX - e.x);
        this.setBossAnim(e, 'tail_whip', 0.38, aimA);
        [
          { r: 192, c: '#fb923c', life: 0.42 },
          { r: 158, c: '#f43f5e', life: 0.36 },
          { r: 124, c: '#fde047', life: 0.3 },
        ].forEach((layer, idx) => {
          this.pushSlashBurst({
            x: e.x + Math.cos(aimA) * (16 + idx * 10),
            y: e.y + Math.sin(aimA) * (16 + idx * 10),
            angle: aimA + (idx - 1) * 0.14,
            radius: layer.r,
            spread: 3.1,
            color: layer.c,
            life: layer.life,
            maxLife: layer.life,
          });
        });
        this.pushShockwave({
          x: e.x,
          y: e.y,
          maxRadius: 265,
          color: '#f43f5e',
          accentColor: '#fde047',
          kind: 'flame_vortex',
          life: 0.54,
          maxLife: 0.54,
          rotation: aimA,
        });
        this.triggerShake(0.36, 9.5);
        this.onSound?.('boss_telegraph');
        beat += 1;
      }
    } else if (e.kind === 'boss_catgod') {
      // 【零号降维·天基歼星协议】Beat 2: 全屏纵横天基网格 + 六翼脱体炮阵扫射 -> Beat 3: 六翼齐射超新星汇聚！
      if (beat === 0 && elapsed >= 0.85) {
        this.setBossAnim(e, 'ult_active', 1.7, e.aimAngle);
        const px = this.playerX;
        const py = this.playerY;
        // 2 横 + 2 纵清晰留安全格的天基歼星网格线！
        for (const off of [-105, 105]) {
          this.spawnBossLine(
            px - 440,
            py + off,
            px + 440,
            py + off,
            19,
            '#38bdf8',
            '#fde047',
            'orbital_grid',
            0.92,
            Math.round(e.damage * 0.98),
          );
          this.spawnBossLine(
            px + off,
            py - 380,
            px + off,
            py + 380,
            19,
            '#c084fc',
            '#67e8f9',
            'orbital_grid',
            0.92,
            Math.round(e.damage * 0.98),
          );
        }
        this.pushShockwave({
          x: e.x,
          y: e.y,
          maxRadius: 230,
          color: '#38bdf8',
          accentColor: '#c084fc',
          kind: 'emp_blast',
          life: 0.5,
          maxLife: 0.5,
          rotation: 0,
        });
        beat = 1;
      }
      const sweepTimes = [1.48, 1.85, 2.2];
      while (beat >= 1 && beat <= 3 && elapsed >= sweepTimes[beat - 1]) {
        // 胸口零号主炮 + 6 枚脱离光翼分三拍缓慢扫射 90° 歼星光束！
        const baseA = Math.atan2(this.playerY - e.y, this.playerX - e.x);
        const sweepOff = (beat - 2) * 0.36;
        const beamA = baseA + sweepOff;
        const endPt = clipRayToArena(e.x, e.y, beamA, 620, this.arenaW, this.arenaH);
        this.spawnBossLine(
          e.x,
          e.y,
          endPt.x,
          endPt.y,
          20,
          '#38bdf8',
          '#fde047',
          'orbital_grid',
          0.34,
          Math.round(e.damage * 0.94),
        );
        // 六芒星外扩光翼同步补射青金矩阵弹
        for (let k = 0; k < 6; k++) {
          const wa = (k / 6) * Math.PI * 2 + beat * 0.5;
          const wx = e.x + Math.cos(wa) * 76;
          const wy = e.y + Math.sin(wa) * 76;
          const aimW = Math.atan2(this.playerY - wy, this.playerX - wx);
          this.pushProjectile({
            id: this.nextId++,
            fromEnemy: true,
            isBossCore: true,
            x: wx,
            y: wy,
            prevX: wx,
            prevY: wy,
            vx: Math.cos(aimW) * 320,
            vy: Math.sin(aimW) * 320,
            angle: aimW,
            damage: Math.round(e.damage * 0.78),
            radius: 7.8,
            color: k % 2 === 0 ? '#38bdf8' : '#fde047',
            pierceLeft: 1,
            hitIds: new Set(),
            lifeSec: 2.8,
            knockback: 0,
            critChance: 0,
            shape: 'beam',
          });
        }
        beat += 1;
      }
      if (beat === 4 && elapsed >= 2.52) {
        // Beat 3: 零号神核天基过载爆裂冲击波！
        this.setBossAnim(e, 'cannon', 0.36, e.aimAngle);
        this.pushShockwave({
          x: e.x,
          y: e.y,
          maxRadius: 300,
          color: '#38bdf8',
          accentColor: '#fde047',
          kind: 'emp_blast',
          life: 0.56,
          maxLife: 0.56,
          rotation: 0,
        });
        this.pushShockwave({
          x: e.x,
          y: e.y,
          maxRadius: 235,
          color: '#c084fc',
          accentColor: '#ffffff',
          kind: 'plasma',
          life: 0.48,
          maxLife: 0.48,
          rotation: 0.5,
        });
        this.triggerShake(0.4, 10);
        this.onSound?.('boss_telegraph');
        beat += 1;
      }
    } else if (e.kind === 'boss_zhulong') {
      // 【衔烛盘天 · 昼夜绞杀】Beat 2: 9 节天龙绕玩家高速盘旋收缩 + 龙节交替昼金/夜紫弹幕 + 3 道交错龙息斩 -> Beat 3: 太极双色星潮！
      const orbitAngle = e.aimAngle + elapsed * 3.1;
      const orbitR = Math.max(150, 265 - elapsed * 32);
      const tx = clampX(this.playerX + Math.cos(orbitAngle) * orbitR);
      const ty = clampY(this.playerY + Math.sin(orbitAngle) * orbitR);
      e.x += (tx - e.x) * Math.min(1, dt * 6.5);
      e.y += (ty - e.y) * Math.min(1, dt * 6.5);
      this.updateBossSegments(e, dt);

      const pulseTimes = [0.9, 1.35, 1.8, 2.25];
      while (beat < pulseTimes.length && elapsed >= pulseTimes[beat]) {
        const isDay = beat % 2 === 0;
        this.setBossAnim(e, 'tail_whip', 0.34, orbitAngle);
        const segs = e.bossSegments ?? [{ x: e.x, y: e.y }];
        for (let s = 0; s < segs.length; s += 2) {
          const seg = segs[s];
          const toP = Math.atan2(this.playerY - seg.y, this.playerX - seg.x);
          const spd = isDay ? 275 : 190;
          this.pushProjectile({
            id: this.nextId++,
            fromEnemy: true,
            isBossCore: true,
            x: seg.x,
            y: seg.y,
            prevX: seg.x,
            prevY: seg.y,
            vx: Math.cos(toP) * spd,
            vy: Math.sin(toP) * spd,
            angle: toP,
            damage: Math.round(e.damage * 0.78),
            radius: isDay ? 7.5 : 8.5,
            color: isDay ? '#fbbf24' : '#a855f7',
            pierceLeft: 1,
            hitIds: new Set(),
            lifeSec: 2.8,
            knockback: 0,
            critChance: 0,
            shape: 'orb',
          });
        }
        const breathAng = Math.atan2(this.playerY - e.y, this.playerX - e.x);
        this.spawnBossLine(
          e.x,
          e.y,
          e.x + Math.cos(breathAng) * 620,
          e.y + Math.sin(breathAng) * 620,
          17,
          isDay ? '#fbbf24' : '#06b6d4',
          '#fef08a',
          'dimensional_cut',
          0.56,
          Math.round(e.damage * 0.92),
        );
        beat += 1;
      }
      if (beat === 4 && elapsed >= 2.52) {
        // Beat 3: 龙首太极星潮大爆裂 + 补刷 1 枚日月星珠供反制
        for (let k = 0; k < 14; k++) {
          const a = (k / 14) * Math.PI * 2 + elapsed;
          const isDay = k % 2 === 0;
          this.pushProjectile({
            id: this.nextId++,
            fromEnemy: true,
            isBossCore: true,
            x: e.x,
            y: e.y,
            prevX: e.x,
            prevY: e.y,
            vx: Math.cos(a) * (isDay ? 260 : 185),
            vy: Math.sin(a) * (isDay ? 260 : 185),
            angle: a,
            damage: Math.round(e.damage * 0.8),
            radius: 7.5,
            color: isDay ? '#fbbf24' : '#38bdf8',
            pierceLeft: 1,
            hitIds: new Set(),
            lifeSec: 2.7,
            knockback: 0,
            critChance: 0,
            shape: 'orb',
          });
        }
        this.pushShockwave({
          x: e.x,
          y: e.y,
          maxRadius: 270,
          color: '#06b6d4',
          accentColor: '#fbbf24',
          kind: 'flame_vortex',
          life: 0.54,
          maxLife: 0.54,
          rotation: 0,
        });
        this.triggerShake(0.36, 9.5);
        beat += 1;
      }
    } else if (e.kind === 'boss_spider') {
      // 【天罗织命 · 八荒绯丝】Beat 2: 两轮斜向 45° 交错绯金天网（留出清晰菱形安全格）+ 两侧 2 枚灯茧 -> Beat 3: 绯丝晶爆！
      if (beat === 0 && elapsed >= 0.86) {
        this.setBossAnim(e, 'ult_active', 1.65, e.aimAngle);
        const cx = this.playerX;
        const cy = this.playerY;
        const gap = 112;
        for (const offset of [-gap, gap]) {
          // +45° 斜丝
          this.spawnBossLine(
            clampX(cx + offset - 320),
            clampY(cy - 320),
            clampX(cx + offset + 320),
            clampY(cy + 320),
            15,
            '#f43f5e',
            '#fbcfe8',
            'dimensional_cut',
            0.78,
            Math.round(e.damage * 0.9),
          );
          // -45° 斜丝
          this.spawnBossLine(
            clampX(cx + offset - 320),
            clampY(cy + 320),
            clampX(cx + offset + 320),
            clampY(cy - 320),
            15,
            '#ec4899',
            '#fde047',
            'dimensional_cut',
            0.78,
            Math.round(e.damage * 0.9),
          );
        }
        beat = 1;
      } else if (beat === 1 && elapsed >= 1.65) {
        // 第二拍：纵横收口丝线 + 产下 2 枚彩灯傀儡茧
        const cx = this.playerX;
        const cy = this.playerY;
        for (const off of [-108, 108]) {
          this.spawnBossLine(
            clampX(cx + off),
            clampY(cy - 340),
            clampX(cx + off),
            clampY(cy + 340),
            15,
            '#f43f5e',
            '#fde047',
            'orbital_grid',
            0.72,
            Math.round(e.damage * 0.88),
          );
          this.spawnBossLine(
            clampX(cx - 340),
            clampY(cy + off),
            clampX(cx + 340),
            clampY(cy + off),
            15,
            '#f472b6',
            '#fde047',
            'orbital_grid',
            0.72,
            Math.round(e.damage * 0.88),
          );
        }
        const existingCocoons = this.enemies.filter((en) => en.bossNodeKind === 'lantern_cocoon').length;
        if (existingCocoons < 3) {
          this.spawnBossNode(e, 'lantern_cocoon', e.x - 125, e.y + 70);
          this.spawnBossNode(e, 'lantern_cocoon', e.x + 125, e.y - 70);
        }
        beat = 2;
      } else if (beat === 2 && elapsed >= 2.52) {
        // Beat 3: 纺车绯红冲击波 + 12 向折返丝针
        for (let k = 0; k < 12; k++) {
          const a = (k / 12) * Math.PI * 2;
          this.pushProjectile({
            id: this.nextId++,
            fromEnemy: true,
            isBossCore: true,
            x: e.x,
            y: e.y,
            prevX: e.x,
            prevY: e.y,
            vx: Math.cos(a) * 245,
            vy: Math.sin(a) * 245,
            angle: a,
            damage: Math.round(e.damage * 0.78),
            radius: 6.5,
            color: k % 2 === 0 ? '#f43f5e' : '#f472b6',
            pierceLeft: 1,
            hitIds: new Set(),
            lifeSec: 2.5,
            knockback: 0,
            critChance: 0,
            shape: 'bolt',
          });
        }
        this.pushShockwave({
          x: e.x,
          y: e.y,
          maxRadius: 255,
          color: '#f43f5e',
          accentColor: '#fbcfe8',
          kind: 'crimson_moon',
          life: 0.52,
          maxLife: 0.52,
          rotation: 0,
        });
        this.triggerShake(0.36, 9.2);
        beat = 3;
      }
    } else if (e.kind === 'boss_astrolabe') {
      // 【十二星辰 · 浑天裁决】Beat 2: 全屏 12 宫浑天星盘投影，11 宫炽红天罚、唯独亮起 1 个 45° 翡翠生门扇区！
      if (beat === 0 && elapsed >= 0.85) {
        this.setBossAnim(e, 'ult_active', 1.68, e.aimAngle);
        const toPlayer = Math.atan2(this.playerY - e.y, this.playerX - e.x);
        // 生门放在玩家侧方 75°~115° 处，既看得清又必须主动走位冲进生门！
        const side = this.rng() < 0.5 ? 1 : -1;
        const safeAngle = toPlayer + side * (Math.PI * 0.45);
        this.astrolabeZones.push({
          id: this.nextId++,
          x: e.x,
          y: e.y,
          radius: 440,
          safeAngle,
          safeHalfAngle: Math.PI / 7.2, // ~50° 宽敞翡翠生门，手机端手感极佳
          sectorCount: 12,
          rotation: safeAngle,
          warmupSec: 1.62,
          maxWarmupSec: 1.62,
          detonateLife: 0.48,
          maxDetonateLife: 0.48,
          detonated: false,
          damage: Math.round(e.damage * 1.18),
          sourceBossId: e.id,
        });
        this.pushFloatingText({
          x: e.x,
          y: e.y - e.radius - 36,
          vy: -18,
          text: '🧭 速入翡翠生门躲避十二宫天罚!',
          color: '#34d399',
          crit: true,
          life: 1.65,
          maxLife: 1.65,
        });
        beat = 1;
      } else if (beat === 1 && elapsed >= 1.55) {
        // 伴随一圈柔和的时停星弹点缀压迫感
        for (let k = 0; k < 10; k++) {
          const a = (k / 10) * Math.PI * 2 + 0.15;
          this.pushProjectile({
            id: this.nextId++,
            fromEnemy: true,
            isBossCore: true,
            x: e.x,
            y: e.y,
            prevX: e.x,
            prevY: e.y,
            vx: Math.cos(a) * 195,
            vy: Math.sin(a) * 195,
            angle: a,
            damage: Math.round(e.damage * 0.72),
            radius: 7,
            color: '#38bdf8',
            pierceLeft: 1,
            hitIds: new Set(),
            lifeSec: 3.4,
            knockback: 0,
            critChance: 0,
            shape: 'orb',
            freezeDelaySec: 0.42,
            freezeHoldSec: 0.85,
            freezeBurstSpeed: 295,
          });
        }
        beat = 2;
      } else if (beat === 2 && elapsed >= 2.52) {
        this.pushShockwave({
          x: e.x,
          y: e.y,
          maxRadius: 280,
          color: '#38bdf8',
          accentColor: '#fde047',
          kind: 'plasma',
          life: 0.52,
          maxLife: 0.52,
          rotation: 0,
        });
        beat = 3;
      }
    } else if (e.kind === 'boss_taotie') {
      // 【裂岳吞星 · 三连狂撞】Beat 2: 连续 3 次锁敌红廊高速狂奔撞击 + 落点青铜地震波 -> Beat 3: 过热喷蒸汽破防窗！
      const rushTimes = [0.86, 1.42, 1.98];
      while (beat < rushTimes.length && elapsed >= rushTimes[beat]) {
        const aimR = Math.atan2(this.playerY - e.y, this.playerX - e.x);
        e.aimAngle = aimR;
        this.setBossAnim(e, 'slash', 0.42, aimR);
        this.spawnBossLine(
          e.x,
          e.y,
          e.x + Math.cos(aimR) * 520,
          e.y + Math.sin(aimR) * 520,
          24,
          '#10b981',
          '#fbbf24',
          'dimensional_cut',
          0.32,
          Math.round(e.damage * 0.96),
        );
        e.x = clampX(e.x + Math.cos(aimR) * 230);
        e.y = clampY(e.y + Math.sin(aimR) * 230);
        this.pushShockwave({
          x: e.x,
          y: e.y,
          maxRadius: 195,
          color: '#10b981',
          accentColor: '#fbbf24',
          kind: 'plasma',
          life: 0.45,
          maxLife: 0.45,
          rotation: aimR,
        });
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2 + aimR;
          this.pushProjectile({
            id: this.nextId++,
            fromEnemy: true,
            isBossCore: true,
            x: e.x,
            y: e.y,
            prevX: e.x,
            prevY: e.y,
            vx: Math.cos(a) * 235,
            vy: Math.sin(a) * 235,
            angle: a,
            damage: Math.round(e.damage * 0.76),
            radius: 7.5,
            color: k % 2 === 0 ? '#fbbf24' : '#34d399',
            pierceLeft: 1,
            hitIds: new Set(),
            lifeSec: 2.3,
            knockback: 0,
            critChance: 0,
            shape: 'orb',
          });
        }
        this.triggerShake(0.28, 8);
        this.onSound?.('boss_atk');
        beat += 1;
      }
      if (beat === 3 && elapsed >= 2.52) {
        e.overheatTimer = 2.4;
        e.bossBreakTimer = Math.max(e.bossBreakTimer ?? 0, 2.8);
        this.pushShockwave({
          x: e.x,
          y: e.y,
          maxRadius: 265,
          color: '#fbbf24',
          accentColor: '#34d399',
          kind: 'flame_vortex',
          life: 0.54,
          maxLife: 0.54,
          rotation: 0,
        });
        this.pushFloatingText({
          x: e.x,
          y: e.y - e.radius - 36,
          vy: -22,
          text: '💨 引擎过热! 破防易伤!',
          color: '#67e8f9',
          crit: true,
          life: 1.6,
          maxLife: 1.6,
        });
        beat = 4;
      }
    } else if (e.kind === 'boss_twins') {
      // 【日月同辉 · 交蚀天轮】Beat 2: 曦和与望舒三次对角极速交叉穿刺 + 场中绽放金青双色星瓣弹幕！
      const moon = this.enemies.find((en) => en.bossNodeKind === 'moon_twin' && en.bossNodeOwnerId === e.id);
      const swapTimes = [0.88, 1.48, 2.08];
      while (beat < swapTimes.length && elapsed >= swapTimes[beat]) {
        this.setBossAnim(e, 'ult_active', 0.48, e.aimAngle);
        const a = (beat / 3) * Math.PI + 0.4;
        const rOrbit = 225;
        const sx1 = clampX(this.playerX + Math.cos(a) * rOrbit);
        const sy1 = clampY(this.playerY + Math.sin(a) * rOrbit);
        const sx2 = clampX(this.playerX - Math.cos(a) * rOrbit);
        const sy2 = clampY(this.playerY - Math.sin(a) * rOrbit);
        e.x = sx1;
        e.y = sy1;
        if (moon) {
          moon.x = sx2;
          moon.y = sy2;
        }
        this.spawnBossLine(sx1, sy1, sx2, sy2, 16, '#f59e0b', '#fef08a', 'dimensional_cut', 0.58, Math.round(e.damage * 0.88));
        this.spawnBossLine(
          clampX(this.playerX - Math.sin(a) * rOrbit),
          clampY(this.playerY + Math.cos(a) * rOrbit),
          clampX(this.playerX + Math.sin(a) * rOrbit),
          clampY(this.playerY - Math.cos(a) * rOrbit),
          15,
          '#38bdf8',
          '#e0f2fe',
          'dimensional_cut',
          0.58,
          Math.round(e.damage * 0.86),
        );
        for (let k = 0; k < 10; k++) {
          const pa = (k / 10) * Math.PI * 2 + beat * 0.35;
          const isSun = k % 2 === 0;
          const ox = isSun ? e.x : (moon?.x ?? e.x);
          const oy = isSun ? e.y : (moon?.y ?? e.y);
          this.pushProjectile({
            id: this.nextId++,
            fromEnemy: true,
            isBossCore: true,
            x: ox,
            y: oy,
            prevX: ox,
            prevY: oy,
            vx: Math.cos(pa) * 235,
            vy: Math.sin(pa) * 235,
            angle: pa,
            damage: Math.round(e.damage * 0.74),
            radius: 7,
            color: isSun ? '#fbbf24' : '#38bdf8',
            pierceLeft: 1,
            hitIds: new Set(),
            lifeSec: 2.6,
            knockback: 0,
            critChance: 0,
            shape: 'orb',
          });
        }
        this.onSound?.('boss_telegraph');
        beat += 1;
      }
      if (beat === 3 && elapsed >= 2.52) {
        e.twinShieldSide = 'none';
        this.pushShockwave({
          x: this.playerX,
          y: this.playerY,
          maxRadius: 240,
          color: '#f59e0b',
          accentColor: '#38bdf8',
          kind: 'flame_vortex',
          life: 0.5,
          maxLife: 0.5,
          rotation: 0,
        });
        beat = 4;
      }
    } else if (e.kind === 'boss_xuanwu') {
      // 【四象归元 · 玄冥炮阵】Beat 2: 四轮寒冰要塞弹幕墙 + 玄蛇旋光柱 -> Beat 3: 龟甲全面展开散热 3s（360° 绕背破核暴击！）
      const volleyTimes = [0.88, 1.32, 1.76, 2.2];
      if (beat === 0 && elapsed >= 0.88) {
        this.spawnRotatingLaser(e, 2, 430, 0.78, 2.4, 0.65, Math.round(e.damage * 0.88), '#38bdf8');
      }
      while (beat < volleyTimes.length && elapsed >= volleyTimes[beat]) {
        this.setBossAnim(e, 'cannon', 0.34, e.aimAngle);
        const baseA = Math.atan2(this.playerY - e.y, this.playerX - e.x);
        e.shieldFacingAngle = baseA;
        for (let k = -3; k <= 3; k++) {
          const a = baseA + k * 0.19;
          this.pushProjectile({
            id: this.nextId++,
            fromEnemy: true,
            isBossCore: true,
            chillsPlayer: k % 2 === 0,
            x: e.x,
            y: e.y,
            prevX: e.x,
            prevY: e.y,
            vx: Math.cos(a) * 245,
            vy: Math.sin(a) * 245,
            angle: a,
            damage: Math.round(e.damage * 0.78),
            radius: 7.4,
            color: k % 2 === 0 ? '#38bdf8' : '#e0f2fe',
            pierceLeft: 1,
            hitIds: new Set(),
            lifeSec: 2.7,
            knockback: 0,
            critChance: 0,
            shape: 'orb',
          });
        }
        this.onSound?.('boss_atk');
        beat += 1;
      }
      if (beat === 4 && elapsed >= 2.52) {
        e.overheatTimer = 3.2;
        this.pushShockwave({
          x: e.x,
          y: e.y,
          maxRadius: 270,
          color: '#0284c7',
          accentColor: '#fb923c',
          kind: 'frost_star',
          life: 0.54,
          maxLife: 0.54,
          rotation: 0,
        });
        this.pushFloatingText({
          x: e.x,
          y: e.y - e.radius - 36,
          vy: -22,
          text: '🔥 玄武散热开壳! 全向破核(+45%)!',
          color: '#fb923c',
          crit: true,
          life: 1.8,
          maxLife: 1.8,
        });
        beat = 5;
      }
    } else {
      // 【终焉皇权·万刃星陨】Beat 2: 6 把巨型悬浮绯金幻影星剑环列锁敌穿刺 -> Beat 3: 贯屏绯金 X 终焉斩裂！
      const swordTimes = [0.85, 1.09, 1.33, 1.57, 1.81, 2.05];
      while (beat < swordTimes.length && elapsed >= swordTimes[beat]) {
        this.setBossAnim(e, 'ult_active', 0.32, e.aimAngle);
        const sa = (beat / 6) * Math.PI * 2 + 0.35;
        const sx = clampX(this.playerX + Math.cos(sa) * 265);
        const sy = clampY(this.playerY + Math.sin(sa) * 265);
        const aimS = Math.atan2(this.playerY - sy, this.playerX - sx);
        this.spawnBossLine(
          sx,
          sy,
          sx + Math.cos(aimS) * 620,
          sy + Math.sin(aimS) * 620,
          17,
          beat % 2 === 0 ? '#f43f5e' : '#fbbf24',
          '#fef08a',
          'phantom_sword',
          0.66,
          Math.round(e.damage * 0.94),
        );
        this.emitRing(sx, sy, beat % 2 === 0 ? '#f43f5e' : '#fde047', 66);
        beat += 1;
      }
      if (beat === 6 && elapsed >= 2.52) {
        // Beat 3: 双剑合璧下劈，斩出贯屏巨型绯金 X 字终焉裂隙 + 双层巨型弧斩！
        const aimA = Math.atan2(this.playerY - e.y, this.playerX - e.x);
        this.setBossAnim(e, 'slash', 0.38, aimA);
        for (const diag of [-0.62, 0.62]) {
          const a = aimA + diag;
          this.spawnBossLine(
            this.playerX - Math.cos(a) * 380,
            this.playerY - Math.sin(a) * 380,
            this.playerX + Math.cos(a) * 380,
            this.playerY + Math.sin(a) * 380,
            21,
            diag < 0 ? '#f43f5e' : '#fbbf24',
            '#fef08a',
            'dimensional_cut',
            0.32,
            Math.round(e.damage * 1.02),
          );
        }
        this.pushSlashBurst({
          x: e.x,
          y: e.y,
          angle: aimA - 0.16,
          radius: 185,
          spread: 3.1,
          color: '#f43f5e',
          life: 0.4,
          maxLife: 0.4,
        });
        this.pushSlashBurst({
          x: e.x,
          y: e.y,
          angle: aimA + 0.16,
          radius: 165,
          spread: 2.9,
          color: '#fde047',
          life: 0.36,
          maxLife: 0.36,
        });
        this.pushShockwave({
          x: e.x,
          y: e.y,
          maxRadius: 265,
          color: '#f43f5e',
          accentColor: '#fde047',
          kind: 'crimson_moon',
          life: 0.52,
          maxLife: 0.52,
          rotation: aimA,
        });
        this.triggerShake(0.38, 9.8);
        beat += 1;
      }
    }

    // Beat 4 (elapsed >= 2.65s): 进入 0.9s 喘息破绽输出窗（exhaust）！
    if (elapsed >= 2.65 && e.bossAnim !== 'exhaust') {
      this.setBossAnim(e, 'exhaust', Math.max(0.35, e.bossUltTimer), e.aimAngle);
      this.pushFloatingText({
        x: e.x,
        y: e.y - e.radius - 46,
        vy: -22,
        text: '💫 破绽! 趁机输出!',
        color: '#67e8f9',
        crit: false,
        life: 0.95,
        maxLife: 0.95,
      });
    }

    e.bossUltBeat = beat;
    if (e.bossUltTimer <= 0) {
      e.bossAnim = 'idle';
      e.bossAnimTimer = 0;
      e.aiState = 'chase';
      e.aiTimer = 1.85;
    }
    e.walkPhase += 4.5 * dt;
    return true;
  }

  private spawnBossDeathEffect(boss: EnemyEntity): void {
    const meta = this.getBossVfxMeta(boss.kind);
    this.bossDeathEffects.push({
      id: this.nextId++,
      kind: boss.kind,
      x: boss.x,
      y: boss.y,
      radius: boss.radius,
      facingX: boss.facingX,
      color: meta.primary,
      accentColor: meta.accent,
      life: 2.15,
      maxLife: 2.15,
      burstStage: 0,
    });
    this.pushShockwave({
      x: boss.x,
      y: boss.y,
      maxRadius: 155,
      color: meta.primary,
      accentColor: '#ffffff',
      kind: 'plasma',
      life: 0.36,
      maxLife: 0.36,
      rotation: 0,
    });
  }

  private setBossAnim(
    e: EnemyEntity,
    anim: NonNullable<EnemyEntity['bossAnim']>,
    duration: number,
    angle?: number,
  ): void {
    e.bossAnim = anim;
    e.bossAnimMax = Math.max(0.08, duration);
    e.bossAnimTimer = Math.max(0.08, duration);
    if (angle !== undefined) {
      e.bossAnimAngle = angle;
    }
    if (anim === 'slash' || anim === 'tail_whip') {
      e.bossSlashDir = e.bossSlashDir === -1 ? 1 : -1;
    }
  }

  /**
   * V1.25 首领阶段轻型职能副官召唤（分章节/分无尽层数阶梯演进）：
   * - CH.01（普通）与无尽 W5：不召唤，保持新手清晰读招；
   * - CH.02/03（困难/噩梦）与无尽 W10/15：P2 召唤 1 只职能副官（0.52× 精英血）；
   * - 无尽 W20/25：P2 召唤 1 只 + P3 再召唤 1 只不同词缀副官；
   * - 无尽 W30+ 深渊首领：P2 双子副官齐出（0.48× 精英血，词缀互斥）+ P3 再补 1 只；
   * - 词缀白名单严格限定 vanguard / berserk（严禁旋转激光 storm_caller 防视觉过载）；
   * - 击破副官触发回血 18% + 大招减 CD 4s + 清普通敌弹 + 首领 5s 破防易伤(+22%)！
   */
  private spawnBossLieutenant(boss: EnemyEntity, bossPhase: 2 | 3 = 2): EnemyEntity[] {
    let count = 0;
    let hpMult = 0.52;
    if (!this.endlessMode) {
      if (bossPhase === 2 && (this.chapterId === 'shrine' || this.chapterId === 'void')) {
        count = 1;
      }
    } else {
      const waveNum = this.waveIndex + 1;
      if (bossPhase === 2) {
        if (waveNum >= 30) {
          count = 2;
          hpMult = 0.48;
        } else if (waveNum >= 10) {
          count = 1;
        }
      } else if (bossPhase === 3 && waveNum >= 20) {
        count = 1;
        hpMult = waveNum >= 30 ? 0.48 : 0.52;
      }
    }
    if (count <= 0) return [];
    // 防同屏副官过多糊屏：场上存活副官总数上限 2 只
    const activeLts = this.enemies.filter((e) => e.isBossLieutenant && e.hp > 0);
    const slotsAvailable = Math.max(0, 2 - activeLts.length);
    count = Math.min(count, slotsAvailable);
    if (count <= 0) return [];

    const kind: EnemyKind =
      boss.kind === 'boss_catgod' ? 'assassin' : boss.kind === 'boss_fox' ? 'lantern' : 'samurai';
    const baseAng = Math.atan2(this.playerY - boss.y, this.playerX - boss.x);
    const usedAffixes: EliteAffix[] = activeLts
      .map((lt) => lt.eliteAffix)
      .filter((a): a is EliteAffix => Boolean(a));
    const safePool: EliteAffix[] = ['vanguard', 'berserk'];
    const spawnedList: EnemyEntity[] = [];

    for (let i = 0; i < count; i++) {
      const side = count === 2 ? (i === 0 ? 1 : -1) : this.rng() < 0.5 ? 1 : -1;
      const ang = baseAng + side * (count === 2 ? 1.25 : 1.15);
      const sx = Math.max(88, Math.min(this.arenaW - 88, boss.x + Math.cos(ang) * 185));
      const sy = Math.max(88, Math.min(this.arenaH - 88, boss.y + Math.sin(ang) * 165));
      const available = safePool.filter((a) => !usedAffixes.includes(a));
      const lt = this.spawnEnemyAt(kind, sx, sy, true, {
        hpMultOverride: hpMult,
        allowedAffixes: available.length > 0 ? available : safePool,
        isBossLieutenant: true,
      });
      if (lt.eliteAffix) usedAffixes.push(lt.eliteAffix);
      spawnedList.push(lt);
      this.pushShockwave({
        x: sx,
        y: sy,
        maxRadius: 115,
        color: '#a855f7',
        accentColor: '#fde047',
        kind: 'plasma',
        life: 0.45,
        maxLife: 0.45,
        rotation: 0,
      });
      const affixMeta = lt.eliteAffix ? ELITE_AFFIX_META[lt.eliteAffix] : null;
      this.pushFloatingText({
        x: sx,
        y: sy - 34,
        vy: -32,
        text:
          count === 2 && i === 0
            ? '⚔ 双子护卫副官登场！击破破防回血'
            : affixMeta
              ? `⚔ 护卫副官(${affixMeta.label})！击破可破防回血`
              : '⚔ 护卫副官登场！击破可破防回血',
        color: '#e879f9',
        crit: true,
        life: 2.0,
        maxLife: 2.0,
      });
    }
    return spawnedList;
  }

  private spawnHazard(x: number, y: number, radius: number, delaySec: number, damage: number, color: string): void {
    const cap = this.ecoMode ? 10 : 16;
    if (this.hazards.length >= cap) return;
    this.hazards.push({
      id: this.nextId++,
      x: Math.max(48, Math.min(this.arenaW - 48, x)),
      y: Math.max(48, Math.min(this.arenaH - 48, y)),
      radius,
      delaySec,
      maxDelaySec: delaySec,
      damage,
      color,
      detonated: false,
    });
  }

  public hasActiveBossPylon(): boolean {
    return this.enemies.some((e) => e.bossPylon && e.hp > 0);
  }

  private spawnRotatingLaser(
    source: EnemyEntity,
    count: number,
    length: number,
    angularVel: number,
    durationSec: number,
    warmupSec: number,
    damage: number,
    color: string,
  ): void {
    this.rotatingLasers.push({
      id: this.nextId++,
      sourceEnemyId: source.id,
      x: source.x,
      y: source.y,
      angle: Math.atan2(this.playerY - source.y, this.playerX - source.x) + 0.42,
      angularVel,
      length,
      count,
      color,
      warmupSec,
      life: durationSec + warmupSec,
      maxLife: durationSec + warmupSec,
      damage,
    });
  }

  private updateRotatingLasers(dt: number): void {
    for (let i = this.rotatingLasers.length - 1; i >= 0; i--) {
      const lz = this.rotatingLasers[i];
      const owner = this.enemies.find((e) => e.id === lz.sourceEnemyId && e.hp > 0);
      if (!owner) {
        this.rotatingLasers.splice(i, 1);
        continue;
      }
      lz.x = owner.x;
      lz.y = owner.y;
      lz.life -= dt;
      if (lz.life <= 0) {
        this.rotatingLasers.splice(i, 1);
        continue;
      }
      if (lz.warmupSec > 0) {
        lz.warmupSec = Math.max(0, lz.warmupSec - dt);
        continue;
      }
      lz.angle += lz.angularVel * dt;
      // 检测玩家是否触碰任意一道扫场激光束
      for (let k = 0; k < lz.count; k++) {
        const a = lz.angle + (k / lz.count) * Math.PI * 2;
        const ex = lz.x + Math.cos(a) * lz.length;
        const ey = lz.y + Math.sin(a) * lz.length;
        const vx = ex - lz.x;
        const vy = ey - lz.y;
        const lenSq = vx * vx + vy * vy || 1;
        const t = Math.max(0, Math.min(1, ((this.playerX - lz.x) * vx + (this.playerY - lz.y) * vy) / lenSq));
        const px = lz.x + t * vx;
        const py = lz.y + t * vy;
        if (Math.hypot(this.playerX - px, this.playerY - py) <= 18) {
          this.damagePlayer(lz.damage);
        }
      }
    }
  }

  private updateHazards(dt: number): void {
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      h.delaySec -= dt;
      if (h.delaySec <= 0) {
        this.emitRing(h.x, h.y, h.color, h.radius);
        this.spawnBurstParticles(h.x, h.y, h.color, 14);
        if (Math.hypot(this.playerX - h.x, this.playerY - h.y) <= h.radius + 10) {
          this.damagePlayer(h.damage);
        }
        this.hazards.splice(i, 1);
      }
    }
  }

  private getWeaponSlotOffset(index: number, total: number): Vec2 {
    // 对称环绕主角的 6 个经典 Brotato 挂载点（左右错落排开，清晰可见）
    const presets: Vec2[] = [
      { x: 28, y: 2 },
      { x: -28, y: 2 },
      { x: 34, y: -16 },
      { x: -34, y: -16 },
      { x: 24, y: 18 },
      { x: -24, y: 18 },
    ];
    if (total === 1) return { x: this.playerFacingX * 26, y: 2 };
    return presets[index % presets.length];
  }

  private updateWeapons(dt: number, input: InputState): void {
    const count = this.weapons.length;
    for (let i = 0; i < count; i++) {
      const w = this.weapons[i];
      const def = WEAPONS[w.defId];
      const tierMeta = TIER_META[w.tier];
      const oc = this.getWeaponOverclockBonuses(w);
      const effectiveTierDmgMult = tierMeta.dmgMult * oc.dmgMult;
      const effectiveTierCdMult = tierMeta.cdMult * oc.cdMult;
      const slot = this.getWeaponSlotOffset(i, count);

      // 挂载点带轻微悬浮呼吸
      const hoverY = Math.sin(this.elapsedSec * 4.5 + i * 1.3) * 2.5;
      w.mountX = this.playerX + slot.x;
      w.mountY = this.playerY + slot.y + hoverY;

      if (w.muzzleFlashTimer > 0) w.muzzleFlashTimer = Math.max(0, w.muzzleFlashTimer - dt);

      // 弹簧阻尼模型更新后坐力回弹（非近战突刺状态时）
      if (w.animState === 'idle') {
        const force = -420 * w.offsetAlongAim - 26 * w.recoilVel;
        w.recoilVel += force * dt;
        w.offsetAlongAim += w.recoilVel * dt;
        if (Math.abs(w.offsetAlongAim) < 0.05 && Math.abs(w.recoilVel) < 0.5) {
          w.offsetAlongAim = 0;
          w.recoilVel = 0;
        }
      }

      // 瞄准目标（4 剑刃羁绊延长近战攻击范围；聚能激光柱在首领/精英在场时优先锁敌！）
      const bladeLv = this.getSynergyLevel('blade');
      const meleeTierReachBonus =
        def.style !== 'ranged' && w.tier >= 3
          ? def.id === 'spear'
            ? w.tier >= 4
              ? 65
              : 40
            : def.id === 'katana'
              ? w.tier >= 4
                ? 38
                : 22
              : def.id === 'dagger'
                ? w.tier >= 4
                  ? 36
                  : 18
                : def.id === 'scythe'
                  ? w.tier >= 4
                    ? 38
                    : 20
                  : 0
          : 0;
      const effectiveRange =
        (def.style !== 'ranged' && bladeLv >= 4 ? def.range * 1.22 : def.range) + meleeTierReachBonus;
      const target =
        def.id === 'laser_prism'
          ? this.findPriorityTarget(w.mountX, w.mountY, effectiveRange * 1.25)
          : def.style === 'ranged'
            ? this.findSmartRangedTarget(w.mountX, w.mountY, effectiveRange * 1.25)
            : this.findNearestEnemy(w.mountX, w.mountY, effectiveRange * 1.25);
      let desiredAngle = this.playerFacingX > 0 ? 0 : Math.PI;
      if (input.manualAim && input.aimWorldX !== null && input.aimWorldY !== null) {
        desiredAngle = Math.atan2(input.aimWorldY - w.mountY, input.aimWorldX - w.mountX);
      } else if (target) {
        desiredAngle = Math.atan2(target.y - w.mountY, target.x - w.mountX);
      } else if (this.playerMoving) {
        desiredAngle = Math.atan2(this.playerVy, this.playerVx);
      }

      if (def.id === 'laser_prism' && (w.laserActiveTimer ?? 0) > 0) {
        this.stepContinuousLaser(w, def, effectiveTierDmgMult, effectiveTierCdMult, desiredAngle, dt);
        continue;
      }

      if (def.id === 'arc_coil') {
        this.stepContinuousArcCoil(w, def, effectiveTierDmgMult, effectiveTierCdMult, target, desiredAngle, dt);
        continue;
      }

      if (w.animState === 'idle') {
        w.aimAngle = lerpAngle(w.aimAngle, desiredAngle, Math.min(1, 14 * dt));
        w.renderAngle = w.aimAngle;
        if (w.angleHistory.length > 0) w.angleHistory.shift();
      }

      // 冷却与开火触发
      w.cooldownTimer -= dt;
      const fireRange =
        def.id === 'laser_prism' && target && (target.isBoss || target.isElite)
          ? effectiveRange * 1.15
          : effectiveRange;
      const canAttack =
        w.animState === 'idle' &&
        w.cooldownTimer <= 0 &&
        target !== null &&
        Math.max(0, Math.hypot(target.x - w.mountX, target.y - w.mountY) - target.radius) <= fireRange;

      if (canAttack && target) {
        const atkSpeedMult = this.getEffectiveAttackSpeedMult(def.style === 'ranged');
        const effectiveCd = (def.cooldownSec * effectiveTierCdMult) / atkSpeedMult;
        w.cooldownTimer = Math.max(0.14, effectiveCd);
        w.attackTargetAngle = Math.atan2(target.y - w.mountY, target.x - w.mountX);
        w.aimAngle = w.attackTargetAngle;

        if (def.style === 'ranged') {
          this.fireRangedWeapon(w, def, effectiveTierDmgMult, i);
        } else {
          // 启动 3 阶段近战挥砍/突刺状态机
          w.animState = 'anticipation';
          w.animTimer = 0;
          w.hitIdsThisSwing.clear();
          w.angleHistory = [];
        }
      }

      // 推进近战 3 阶段动画状态机
      if (w.animState !== 'idle') {
        this.stepMeleeStateMachine(w, def, effectiveTierDmgMult, dt);
      }
    }
  }

  private stepMeleeStateMachine(
    w: EquippedWeapon,
    def: (typeof WEAPONS)[string],
    tierDmgMult: number,
    dt: number,
  ): void {
    w.animTimer += dt;
    const isThrust = def.style === 'thrust';
    const arc = def.swingArc ?? 2.1;
    const dir = w.swingDir;
    const durAnticipation = 0.085;
    const durStrike = 0.085;
    const durRecovery = 0.16;

    if (w.animState === 'anticipation') {
      const p = Math.min(1, w.animTimer / durAnticipation);
      const ease = p * p; // easeInQuad 蓄力拉紧
      // 同步触发主角上半身蓄力后拉联动
      this.playerAttackPhase = 'windup';
      this.playerAttackAnim = Math.max(this.playerAttackAnim, 0.1);
      this.playerAttackAngle = w.attackTargetAngle;
      if (isThrust) {
        w.renderAngle = w.attackTargetAngle;
        w.offsetAlongAim = -15 * ease;
      } else {
        w.renderAngle = w.attackTargetAngle - dir * (arc * 0.55 + 0.35 * ease);
        w.offsetAlongAim = -5 * ease;
      }
      if (p >= 1) {
        w.animState = 'strike';
        w.animTimer = 0;
        w.shotsFired += 1;
        this.playerAttackPhase = 'strike';
        this.playerAttackAnim = 0.16;
        this.playerAttackAngle = w.attackTargetAngle;
        this.onSound?.(
          isThrust ? 'thrust' : def.id === 'scythe' ? 'slash_heavy' : def.id === 'dagger' ? 'dagger' : 'slash',
        );

        const oc = this.getWeaponOverclockBonuses(w);
        const mastery = this.getWeaponMasteryBonuses(def.id);
        const baseProjDmg =
          this.getWeaponEffectiveBaseDamage(def) * tierDmgMult * mastery.dmgMult * this.getEffectiveTotalDamageMult();
        const projCritChance = def.critChance + mastery.critBonus + oc.critBonus + this.getEffectiveCritBonus();

        // 6 剑刃羁绊质变 或 星钢太刀 T3/T4 形态质变：挥砍发射穿透寒霜剑气！
        const katanaWaves = def.id === 'katana' && w.tier >= 4 ? 2 : def.id === 'katana' && w.tier >= 3 ? 1 : 0;
        const blade6Wave = !isThrust && this.getSynergyLevel('blade') >= 6 ? 1 : 0;
        const waveCount = Math.max(katanaWaves, blade6Wave);
        if (waveCount > 0) {
          const waveDmg = Math.round(baseProjDmg * 0.72);
          const spd = 580;
          for (let k = 0; k < waveCount; k++) {
            const offset = waveCount === 2 ? (k === 0 ? -0.14 : 0.14) : 0;
            const ang = w.attackTargetAngle + offset;
            this.pushProjectile({
              id: this.nextId++,
              fromEnemy: false,
              sourceWeaponUid: w.uid,
              sourceWeaponDefId: def.id,
              tier: w.tier,
              element: def.element,
              x: w.mountX + Math.cos(ang) * 28,
              y: w.mountY + Math.sin(ang) * 28,
              prevX: w.mountX,
              prevY: w.mountY,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd,
              angle: ang,
              damage: waveDmg,
              radius: 11,
              color: def.color,
              pierceLeft: 4,
              hitIds: new Set(),
              lifeSec: 0.65,
              knockback: 140,
              critChance: projCritChance,
              shape: 'wave',
            });
          }
        }

        // 雷霆长枪 T3/T4 高阶升维：突刺射出贯穿雷霆枪芒/神罚雷矛，贴身与中距统一由雷矛引下天降落雷（T4 传导 2 敌再引二次天雷，绝不双倍叠爆）
        if (def.id === 'spear' && w.tier >= 3) {
          const isGodSpear = w.tier >= 4;
          const spd = isGodSpear ? 760 : 700;
          const lanceRange = isGodSpear ? 305 : 265;
          const ang = w.attackTargetAngle;
          const startX = w.mountX + Math.cos(ang) * 16;
          const startY = w.mountY + Math.sin(ang) * 16;
          this.pushProjectile({
            id: this.nextId++,
            fromEnemy: false,
            sourceWeaponUid: w.uid,
            sourceWeaponDefId: def.id,
            tier: w.tier,
            element: 'thunder',
            x: startX,
            y: startY,
            prevX: w.mountX,
            prevY: w.mountY,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            angle: ang,
            damage: Math.max(1, Math.round(baseProjDmg * (isGodSpear ? 0.72 : 0.65))),
            radius: isGodSpear ? 12 : 10,
            color: isGodSpear ? '#fde047' : '#fbbf24',
            pierceLeft: isGodSpear ? 5 : 4,
            hitIds: new Set(),
            lifeSec: lanceRange / spd,
            knockback: 165,
            critChance: projCritChance,
            shape: 'thunder_lance',
            maxSkyStrikesLeft: 1,
          });
        }

        // 疾风双刃 T4 高阶升维：每第 3 次挥砍甩出 2 道交叉炽焰飞刃（中距补刀）
        if (def.id === 'dagger' && w.tier >= 4 && w.shotsFired % 3 === 0) {
          const spd = 650;
          const daggerRange = 225;
          const daggerDmg = Math.max(1, Math.round(baseProjDmg * 0.78));
          for (let k = 0; k < 2; k++) {
            const ang = w.attackTargetAngle + (k === 0 ? -0.15 : 0.15);
            this.pushProjectile({
              id: this.nextId++,
              fromEnemy: false,
              sourceWeaponUid: w.uid,
              sourceWeaponDefId: def.id,
              tier: w.tier,
              element: 'fire',
              x: w.mountX + Math.cos(ang) * 20,
              y: w.mountY + Math.sin(ang) * 20,
              prevX: w.mountX,
              prevY: w.mountY,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd,
              angle: ang,
              damage: daggerDmg,
              radius: 7.5,
              color: '#fb923c',
              pierceLeft: 2,
              hitIds: new Set(),
              lifeSec: daggerRange / spd,
              knockback: 105,
              critChance: projCritChance,
              shape: 'flame_dagger',
            });
          }
        }

        // 绯月镰刀 T4 高阶升维：挥砍向前推出厚重慢速穿透「血月炎浪」
        if (def.id === 'scythe' && w.tier >= 4) {
          const spd = 375;
          const waveRange = 230;
          const ang = w.attackTargetAngle;
          this.pushProjectile({
            id: this.nextId++,
            fromEnemy: false,
            sourceWeaponUid: w.uid,
            sourceWeaponDefId: def.id,
            tier: w.tier,
            element: 'fire',
            x: w.mountX + Math.cos(ang) * 32,
            y: w.mountY + Math.sin(ang) * 32,
            prevX: w.mountX,
            prevY: w.mountY,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            angle: ang,
            damage: Math.max(1, Math.round(baseProjDmg * 0.62)),
            radius: 22,
            color: '#f43f5e',
            pierceLeft: 8,
            hitIds: new Set(),
            lifeSec: waveRange / spd,
            knockback: 230,
            critChance: projCritChance,
            shape: 'crimson_wave',
          });
        }
      }
      return;
    }

    if (w.animState === 'strike') {
      const p = Math.min(1, w.animTimer / durStrike);
      const ease = 1 - Math.pow(2, -9 * p); // easeOutExpo 爆发快斩
      if (isThrust) {
        w.renderAngle = w.attackTargetAngle;
        w.offsetAlongAim = -15 + ease * 56;
      } else {
        const startA = w.attackTargetAngle - dir * (arc * 0.55 + 0.35);
        w.renderAngle = startA + dir * ease * (arc + 0.55);
        w.offsetAlongAim = 10 * Math.sin(p * Math.PI);
        w.angleHistory.push(w.renderAngle);
        if (w.angleHistory.length > 7) w.angleHistory.shift();
      }

      // 实时打击判定
      this.checkMeleeHits(w, def, tierDmgMult);

      if (p >= 1) {
        w.animState = 'recovery';
        w.animTimer = 0;
      }
      return;
    }

    if (w.animState === 'recovery') {
      const p = Math.min(1, w.animTimer / durRecovery);
      const ease = 1 - Math.cos(p * Math.PI * 0.5);
      if (isThrust) {
        w.offsetAlongAim = 41 * (1 - ease);
        w.renderAngle = w.attackTargetAngle;
      } else {
        const endA = w.attackTargetAngle + dir * (arc * 0.45 + 0.2);
        w.renderAngle = endA + (w.aimAngle - endA) * ease;
        w.offsetAlongAim *= 1 - ease;
        if (w.angleHistory.length > 0) w.angleHistory.shift();
      }
      if (p >= 1) {
        w.animState = 'idle';
        w.animTimer = 0;
        w.offsetAlongAim = 0;
        w.angleHistory = [];
        w.swingDir = (w.swingDir * -1) as 1 | -1; // 正反手交替挥砍！
      }
    }
  }

  private checkMeleeHits(
    w: EquippedWeapon,
    def: (typeof WEAPONS)[string],
    tierDmgMult: number,
  ): void {
    const isThrust = def.style === 'thrust';
    const bladeLv = this.getSynergyLevel('blade');
    const bladeDmgBonus = bladeLv >= 2 ? 1.15 : 1;
    const effectiveRange = bladeLv >= 4 ? def.range * 1.22 : def.range;
    const mastery = this.getWeaponMasteryBonuses(def.id);
    const oc = this.getWeaponOverclockBonuses(w);
    const rawDmg =
      this.getWeaponEffectiveBaseDamage(def) * tierDmgMult * mastery.dmgMult * this.getEffectiveTotalDamageMult() * bladeDmgBonus;
    const critChance = def.critChance + mastery.critBonus + oc.critBonus + this.getEffectiveCritBonus();

    for (const e of this.enemies) {
      if (e.hp <= 0 || w.hitIdsThisSwing.has(e.id)) continue;

      const dx = e.x - w.mountX;
      const dy = e.y - w.mountY;
      const dist = Math.hypot(dx, dy);
      if (dist > effectiveRange + e.radius) continue;

      const angToEnemy = Math.atan2(dy, dx);
      let diff = angToEnemy - w.attackTargetAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;

      const hitCone = isThrust ? 0.34 : (def.swingArc ?? 2.1) * 0.58;
      if (Math.abs(diff) <= hitCone || dist < e.radius + 22) {
        w.hitIdsThisSwing.add(e.id);
        const isCrit = this.rng() < critChance;
        const dmg = Math.round(rawDmg * (isCrit ? this.getEffectiveCritDamageMult(critChance) : 1));
        this.damageEnemy(e, dmg, isCrit, w.mountX, w.mountY, def.knockback, w.uid, true, def.element);

        // 雷霆长枪 T3/T4 的天降落雷与 T4 传导二次天雷已统一由突刺射出的 thunder_lance 结算，
        // 此处仅保留直刺命中的方向冲击手感（贴身敌人可吃满「直刺本体 + 贯穿雷矛 + 连环落雷」三段爆发）
        if (def.id === 'spear' && w.tier >= 3 && w.hitIdsThisSwing.size === 1) {
          this.triggerDirectionalKick(w.attackTargetAngle, 2.0);
        }

        // 疾风双刃 T3/T4 质变：暴击（T4 为每次命中）引爆炽焰火星！
        if (def.id === 'dagger' && ((w.tier >= 3 && isCrit) || w.tier >= 4)) {
          this.pushShockwave({
            x: e.x,
            y: e.y,
            maxRadius: 68,
            color: '#fb923c',
            accentColor: '#fef08a',
            kind: 'flame_vortex',
            life: 0.2,
            maxLife: 0.2,
            rotation: w.attackTargetAngle,
          });
          const burstDmg = Math.round(dmg * 0.48);
          for (const other of this.enemies) {
            if (other.id === e.id || other.hp <= 0) continue;
            if (Math.hypot(other.x - e.x, other.y - e.y) <= 68 + other.radius) {
              this.damageEnemy(other, burstDmg, false, e.x, e.y, 90, w.uid, false, 'fire');
            }
          }
        }

        // 绯月镰刀首次命中释放 360° 血月收割环（T3/T4 进化为烈焰血月炎浪）
        if (def.id === 'scythe' && w.hitIdsThisSwing.size === 1) {
          this.triggerDirectionalKick(w.attackTargetAngle, 2.2);
          this.pushShockwave({
            x: w.mountX,
            y: w.mountY,
            maxRadius: effectiveRange * (w.tier >= 4 ? 1.18 : 0.96),
            color: '#f43f5e',
            accentColor: w.tier >= 3 ? '#fb923c' : '#fda4af',
            kind: 'crimson_moon',
            life: 0.26,
            maxLife: 0.26,
            rotation: w.attackTargetAngle,
          });
          if (w.tier >= 4) {
            this.pushShockwave({
              x: w.mountX,
              y: w.mountY,
              maxRadius: effectiveRange * 0.72,
              color: '#fb923c',
              accentColor: '#fef08a',
              kind: 'flame_vortex',
              life: 0.24,
              maxLife: 0.24,
              rotation: -w.attackTargetAngle,
            });
          }
          if (w.tier >= 3) {
            const ringDmg = Math.round(dmg * 0.45);
            for (const other of this.enemies) {
              if (other.id === e.id || other.hp <= 0) continue;
              if (Math.hypot(other.x - w.mountX, other.y - w.mountY) <= effectiveRange * 1.05 + other.radius) {
                this.damageEnemy(other, ringDmg, false, w.mountX, w.mountY, 160, w.uid, false, 'fire');
              }
            }
          }
        }

        // 磁暴电弧圈自带粗高压连锁电弧弹跳（T3 扩至 4 目标，T4 扩至 6 目标！）
        if (def.chainTargets && def.chainTargets > 0) {
          const targets = w.tier >= 4 ? 6 : w.tier >= 3 ? 4 : def.chainTargets;
          this.triggerChainLightning(e, Math.round(dmg * 0.68), targets, w.uid, def.color, w.tier >= 3 ? 4.2 : 3.6);
        }
      }
    }
  }

  /**
   * 雷霆长枪专属「天降落雷 + T4 单跳传导二次天雷」统一结算器（近战直刺与贯穿雷霆枪芒共用，严格防递归防白屏）
   */
  private triggerSpearSkyLightning(
    target: EnemyEntity,
    baseDmg: number,
    tier: WeaponTier,
    weaponUid: number | undefined,
    originAngle: number,
    allowChainConduction: boolean,
  ): void {
    const isPrimary = allowChainConduction || tier <= 3;
    const radius = isPrimary ? 88 : 62;
    const boltDmg = Math.max(1, Math.round(baseDmg * (isPrimary ? 0.65 : 0.52)));

    if (isPrimary) {
      this.triggerDirectionalKick(originAngle, 2.0);
    }
    this.pushLightningBolt({
      points: [
        { x: target.x + (this.rng() - 0.5) * 16, y: target.y - (isPrimary ? 215 : 185) },
        { x: target.x + (this.rng() - 0.5) * 22, y: target.y - (isPrimary ? 105 : 90) },
        { x: target.x, y: target.y },
      ],
      color: isPrimary ? '#fef08a' : '#7dd3fc',
      life: isPrimary ? 0.24 : 0.2,
      maxLife: isPrimary ? 0.24 : 0.2,
      width: isPrimary ? 4.2 : 3.2,
    });
    this.pushShockwave({
      x: target.x,
      y: target.y,
      maxRadius: radius,
      color: isPrimary ? '#fbbf24' : '#38bdf8',
      accentColor: isPrimary ? '#ffffff' : '#fef08a',
      kind: 'plasma',
      life: isPrimary ? 0.24 : 0.2,
      maxLife: isPrimary ? 0.24 : 0.2,
      rotation: 0,
    });
    this.spawnBurstParticles(target.x, target.y, isPrimary ? '#fde047' : '#7dd3fc', isPrimary ? 6 : 4);

    // 副落雷对被传导的目标本身也造成落雷直击伤害
    if (!isPrimary && target.hp > 0) {
      this.damageEnemy(target, boltDmg, false, target.x, target.y - 30, 80, weaponUid, false, 'thunder');
    }

    for (const other of this.enemies) {
      if (other.id === target.id || other.hp <= 0) continue;
      if (Math.hypot(other.x - target.x, other.y - target.y) <= radius + other.radius) {
        this.damageEnemy(other, boltDmg, false, target.x, target.y, 110, weaponUid, false, 'thunder');
      }
    }

    // T4 神阶传导：从主落雷点向周围 180px 内最多 2 名最近敌人传导雷链，并在终点降下二次副落雷（绝不二次递归！）
    if (allowChainConduction && tier >= 4) {
      const candidates: Array<{ enemy: EnemyEntity; dist: number }> = [];
      for (const other of this.enemies) {
        if (other.id === target.id || other.hp <= 0) continue;
        const d = Math.hypot(other.x - target.x, other.y - target.y);
        if (d <= 185) {
          candidates.push({ enemy: other, dist: d });
        }
      }
      candidates.sort((a, b) => a.dist - b.dist);
      const chained = candidates.slice(0, 2);
      for (const c of chained) {
        this.pushLightningBolt({
          points: [
            { x: target.x, y: target.y },
            {
              x: (target.x + c.enemy.x) * 0.5 + (this.rng() - 0.5) * 18,
              y: (target.y + c.enemy.y) * 0.5 + (this.rng() - 0.5) * 18,
            },
            { x: c.enemy.x, y: c.enemy.y },
          ],
          color: '#fde047',
          life: 0.22,
          maxLife: 0.22,
          width: 3.4,
        });
        this.triggerSpearSkyLightning(c.enemy, baseDmg, tier, weaponUid, originAngle, false);
      }
    }
  }

  /** 推进持续放电型磁暴电弧圈（类似温斯顿特斯拉炮 / Warframe Amprex：实时锁敌追踪 + 持续电弧链传导） */
  private stepContinuousArcCoil(
    w: EquippedWeapon,
    def: (typeof WEAPONS)[string],
    tierDmgMult: number,
    tierCdMult: number,
    nearestTarget: EnemyEntity | null,
    desiredAngle: number,
    dt: number,
  ): void {
    const lockRange = def.range * 1.05;
    const inRange =
      nearestTarget !== null &&
      nearestTarget.hp > 0 &&
      Math.max(0, Math.hypot(nearestTarget.x - w.mountX, nearestTarget.y - w.mountY) - nearestTarget.radius) <= lockRange;

    if (!inRange || !nearestTarget) {
      w.arcActive = false;
      w.arcChainPoints = undefined;
      w.arcTickTimer = 0;
      w.aimAngle = lerpAngle(w.aimAngle, desiredAngle, Math.min(1, 14 * dt));
      w.renderAngle = w.aimAngle;
      return;
    }

    const targetAng = Math.atan2(nearestTarget.y - w.mountY, nearestTarget.x - w.mountX);
    w.aimAngle = lerpAngle(w.aimAngle, targetAng, Math.min(1, 18 * dt));
    w.renderAngle = w.aimAngle;
    w.attackTargetAngle = targetAng;
    // 持续放电时武器产生细微高频高压震颤 + 球尖常亮电弧
    w.offsetAlongAim = -1.6 + Math.sin(this.elapsedSec * 44 + w.uid * 2.1) * 1.05;
    w.muzzleFlashTimer = 0.05;

    // 实时构建「武器电浆球尖端 → 主目标 → 连锁目标们」持续链式路径（每帧紧跟目标移动，绝不断裂！）
    const tipDist = def.visualLength + 7;
    const tipX = w.mountX + Math.cos(w.renderAngle) * tipDist;
    const tipY = w.mountY + Math.sin(w.renderAngle) * tipDist;

    const maxBounces = w.tier >= 4 ? 6 : w.tier >= 3 ? 4 : w.tier >= 2 ? 3 : (def.chainTargets ?? 2);
    const jumpRange = w.tier >= 4 ? 255 : w.tier >= 3 ? 235 : 215;
    const chainEnemies: EnemyEntity[] = [nearestTarget];
    const visited = new Set<number>([nearestTarget.id]);
    let curr: EnemyEntity = nearestTarget;

    for (let b = 0; b < maxBounces; b++) {
      let next: EnemyEntity | null = null;
      let bestDist = jumpRange;
      for (let ei = 0; ei < this.enemies.length; ei++) {
        const cand = this.enemies[ei];
        if (cand.hp <= 0 || visited.has(cand.id)) continue;
        const d = Math.hypot(cand.x - curr.x, cand.y - curr.y);
        if (d < bestDist) {
          bestDist = d;
          next = cand;
        }
      }
      if (!next) break;
      visited.add(next.id);
      chainEnemies.push(next);
      curr = next;
    }

    const pts: Vec2[] = [{ x: tipX, y: tipY }];
    for (let i = 0; i < chainEnemies.length; i++) {
      pts.push({ x: chainEnemies[i].x, y: chainEnemies[i].y });
    }
    w.arcActive = true;
    w.arcChainPoints = pts;

    // 平稳持续跳伤节拍（攻速与高阶平滑提升频率，零卡顿）
    const atkSpeedMult = this.getEffectiveAttackSpeedMult(true);
    const tickInterval = Math.max(0.11, (0.21 * tierCdMult) / atkSpeedMult);
    w.arcTickTimer = (w.arcTickTimer ?? 0) - dt;
    if (w.arcTickTimer > 0) return;
    w.arcTickTimer = tickInterval;
    w.arcPulseCount = (w.arcPulseCount ?? 0) + 1;
    w.shotsFired += 1;

    const mastery = this.getWeaponMasteryBonuses(def.id);
    const oc = this.getWeaponOverclockBonuses(w);
    const rawDmg =
      this.getWeaponEffectiveBaseDamage(def) * tierDmgMult * mastery.dmgMult * this.getEffectiveTotalDamageMult();
    const critChance = def.critChance + mastery.critBonus + oc.critBonus + this.getEffectiveCritBonus();

    // 按持续放电节拍换算单跳伤害（总 DPS 与原本单发齐平且更稳定流畅）
    const baseTickDmg = rawDmg * 0.28;
    const isCrit = this.rng() < critChance;
    const primaryDmg = Math.max(1, Math.round(baseTickDmg * (isCrit ? this.getEffectiveCritDamageMult(critChance) : 1)));
    const allowPrimaryProc = w.arcPulseCount % 2 === 1;

    this.damageEnemy(
      nearestTarget,
      primaryDmg,
      isCrit,
      w.mountX,
      w.mountY,
      def.knockback * 0.35,
      w.uid,
      allowPrimaryProc,
      allowPrimaryProc ? 'thunder' : undefined,
    );

    const chainRatio = w.tier >= 4 ? 0.78 : w.tier >= 3 ? 0.72 : 0.66;
    const chainDmg = Math.max(1, Math.round(primaryDmg * chainRatio));
    for (let i = 1; i < chainEnemies.length; i++) {
      const targetEnemy = chainEnemies[i];
      const prev = chainEnemies[i - 1];
      this.damageEnemy(
        targetEnemy,
        chainDmg,
        false,
        prev.x,
        prev.y,
        45,
        w.uid,
        false,
        allowPrimaryProc && i <= 2 ? 'thunder' : undefined,
      );
    }

    // 节流粒子 & 阶数专属过载波（T3 节点电离环，T4 金蓝高压过载波；同时写入 lightningBolts 保持事件与测试 100% 兼容）
    if (w.arcPulseCount % 2 === 1) {
      this.onSound?.('arc_zap');
      this.spawnBurstParticles(nearestTarget.x, nearestTarget.y, w.tier >= 4 ? '#fde047' : '#7dd3fc', w.tier >= 3 ? 4 : 2);
      if (this.frameVfxBolts < 6) {
        this.frameVfxBolts += 1;
        this.pushLightningBolt({
          points: pts.slice(0, Math.min(pts.length, 4)),
          color: w.tier >= 4 ? '#fde047' : w.tier >= 3 ? '#c084fc' : def.color,
          life: 0.11,
          maxLife: 0.11,
          width: w.tier >= 4 ? 3.2 : 2.2,
        });
      }
    }
    if (w.tier >= 3 && w.arcPulseCount % 4 === 0) {
      this.emitRing(nearestTarget.x, nearestTarget.y, w.tier >= 4 ? '#fde047' : '#a855f7', w.tier >= 4 ? 54 : 38);
      if (w.tier >= 4 && chainEnemies.length >= 3) {
        this.emitRing(chainEnemies[2].x, chainEnemies[2].y, '#38bdf8', 34);
      }
    }
  }

  /** 推进持续扫射型激光炮（聚能激光柱）：平滑追踪目标 + 周期低尖峰伤害结算 */
  private stepContinuousLaser(
    w: EquippedWeapon,
    def: (typeof WEAPONS)[string],
    tierDmgMult: number,
    tierCdMult: number,
    desiredAngle: number,
    dt: number,
  ): void {
    const beamAngle = lerpAngle(w.laserBeamAngle ?? w.aimAngle, desiredAngle, Math.min(1, 5.2 * dt));
    w.laserBeamAngle = beamAngle;
    w.aimAngle = beamAngle;
    w.renderAngle = beamAngle;
    w.offsetAlongAim = -2.4;
    w.muzzleFlashTimer = 0.06;

    const atkSpeedMult = this.getEffectiveAttackSpeedMult(true);
    const tickInterval = Math.max(0.11, 0.2 / atkSpeedMult);
    w.laserActiveTimer = Math.max(0, (w.laserActiveTimer ?? 0) - dt);
    w.laserTickTimer = (w.laserTickTimer ?? 0) - dt;

    if (w.laserTickTimer <= 0) {
      w.laserTickTimer += tickInterval;
      this.applyContinuousLaserTick(w, def, tierDmgMult);
    }

    if (w.laserActiveTimer <= 0) {
      w.laserActiveTimer = 0;
      w.laserTickTimer = 0;
      const effectiveCd = (def.cooldownSec * tierCdMult) / atkSpeedMult;
      w.cooldownTimer = Math.max(0.28, effectiveCd);
    }
  }

  /** 执行持续激光的单次周期穿透判定（同跳多束叠加去重 +25%，按持续光束权重平滑触发元素/雷链） */
  private applyContinuousLaserTick(
    w: EquippedWeapon,
    def: (typeof WEAPONS)[string],
    tierDmgMult: number,
  ): void {
    const beamCount = w.laserBeamCount ?? (w.tier >= 4 ? 3 : w.tier >= 3 ? 2 : 1);
    const beamLen = w.laserBeamLen ?? def.range * 1.15;
    const baseAngle = w.laserBeamAngle ?? w.aimAngle;
    const muzzleX = w.mountX + Math.cos(baseAngle) * (def.visualLength + 4);
    const muzzleY = w.mountY + Math.sin(baseAngle) * (def.visualLength + 4);

    const mastery = this.getWeaponMasteryBonuses(def.id);
    const oc = this.getWeaponOverclockBonuses(w);
    const rawDmg =
      this.getWeaponEffectiveBaseDamage(def) * tierDmgMult * mastery.dmgMult * this.getEffectiveTotalDamageMult();
    const critChance = def.critChance + mastery.critBonus + oc.critBonus + this.getEffectiveCritBonus();

    const hitCounts = new Map<number, { enemy: EnemyEntity; hits: number }>();
    for (let b = 0; b < beamCount; b++) {
      const frac = beamCount === 1 ? 0 : b / (beamCount - 1) - 0.5;
      const ang = baseAngle + frac * (beamCount === 2 ? 0.16 : 0.28);
      const end = clipRayToArena(muzzleX, muzzleY, ang, beamLen, this.arenaW, this.arenaH);
      const vx = end.x - muzzleX;
      const vy = end.y - muzzleY;
      const lenSq = vx * vx + vy * vy || 1;
      for (let ei = 0; ei < this.enemies.length; ei++) {
        const e = this.enemies[ei];
        if (e.hp <= 0) continue;
        const t = Math.max(0, Math.min(1, ((e.x - muzzleX) * vx + (e.y - muzzleY) * vy) / lenSq));
        const dx = e.x - (muzzleX + t * vx);
        const dy = e.y - (muzzleY + t * vy);
        const hitR = e.radius + 14;
        if (dx * dx + dy * dy <= hitR * hitR) {
          const prev = hitCounts.get(e.id);
          if (prev) prev.hits += 1;
          else hitCounts.set(e.id, { enemy: e, hits: 1 });
        }
      }
    }

    let particleHits = 0;
    for (const { enemy: e, hits } of hitCounts.values()) {
      if (e.hp <= 0) continue;
      const isCrit = this.rng() < critChance;
      const overlapMult = 1 + (hits - 1) * 0.25;
      const dmg = Math.max(1, Math.round(rawDmg * overlapMult * (isCrit ? this.getEffectiveCritDamageMult(critChance) : 1)));
      // 持续高频跳伤按 55% 权重触发雷链/元素附着，保持电浆灼烧爽感同时防止每 0.2s 爆池
      const allowProc = this.rng() < 0.55;
      this.damageEnemy(
        e,
        dmg,
        isCrit,
        muzzleX,
        muzzleY,
        def.knockback * 0.32,
        w.uid,
        allowProc,
        allowProc ? def.element : undefined,
      );
      if (particleHits < 4) {
        particleHits += 1;
        this.spawnBurstParticles(e.x, e.y, def.accentColor, 2);
      }
    }
  }

  private fireRangedWeapon(
    w: EquippedWeapon,
    def: (typeof WEAPONS)[string],
    tierDmgMult: number,
    slotIdx = 0,
  ): void {
    w.shotsFired += 1;
    const gunLv = this.getSynergyLevel('gun');
    const salvoMult = gunLv >= 6 && w.shotsFired % 4 === 0 ? 2 : 1;

    // 3 阶/4 阶武器形态质变：弹幕数量、穿透与爆裂半径产生机制级跃迁
    let baseProjCount = def.projectileCount ?? 1;
    let baseSpread = def.spreadRad ?? 0;
    let tierExtraPierce = 0;
    let explosiveRadius = def.explosiveRadius;
    if (def.id === 'crossbow') {
      baseProjCount = w.tier >= 4 ? 3 : w.tier >= 3 ? 2 : 1;
      if (baseProjCount > 1) baseSpread = Math.max(baseSpread, 0.16);
    } else if (def.id === 'shotgun') {
      baseProjCount = w.tier >= 4 ? 7 : w.tier >= 3 ? 5 : 4;
      if (w.tier >= 3) baseSpread = 0.62;
    } else if (def.id === 'smg') {
      baseProjCount = w.tier >= 3 ? 2 : 1;
      if (w.tier >= 4) tierExtraPierce = 2;
    } else if (def.id === 'wand') {
      baseProjCount = w.tier >= 4 ? 4 : w.tier >= 3 ? 3 : 2;
      if (w.tier >= 3) baseSpread = 0.36;
    } else if (def.id === 'chakram') {
      baseProjCount = w.tier >= 4 ? 3 : w.tier >= 3 ? 2 : 1;
      if (baseProjCount > 1) baseSpread = 0.24;
    } else if (def.id === 'thunder_bomb' && explosiveRadius) {
      explosiveRadius = Math.round(explosiveRadius * (w.tier >= 4 ? 1.55 : w.tier >= 3 ? 1.35 : 1));
    }

    const count = baseProjCount * salvoMult;
    const spread = baseSpread + (salvoMult > 1 ? 0.14 : 0);
    const speed = def.projectileSpeed ?? 560;
    const mastery = this.getWeaponMasteryBonuses(def.id);
    const oc = this.getWeaponOverclockBonuses(w);
    const rawDmg =
      this.getWeaponEffectiveBaseDamage(def) * tierDmgMult * mastery.dmgMult * this.getEffectiveTotalDamageMult();
    const critChance = def.critChance + mastery.critBonus + oc.critBonus + this.getEffectiveCritBonus();
    const extraPierce = this.stats.bonusPierce + (gunLv >= 2 ? 1 : 0) + tierExtraPierce;

    const muzzleX = w.mountX + Math.cos(w.attackTargetAngle) * (def.visualLength + 4);
    const muzzleY = w.mountY + Math.sin(w.attackTargetAngle) * (def.visualLength + 4);

    // 聚能激光柱专属：持续 1.25 秒平滑扫射死光（多把激光错峰跳伤，彻底消除单帧 50 怪瞬爆卡顿尖峰！）
    if (def.id === 'laser_prism') {
      const tierBeams = w.tier >= 4 ? 3 : w.tier >= 3 ? 2 : 1;
      const beamCount = Math.min(4, tierBeams + (salvoMult > 1 ? 1 : 0));
      w.laserMaxDuration = 1.25;
      w.laserActiveTimer = 1.25;
      w.laserBeamCount = beamCount;
      w.laserBeamAngle = w.attackTargetAngle;
      w.laserBeamLen = def.range * 1.15;
      // 多把激光错开结算相位（槽位 0 立即点火跳伤，其余槽位依次错开 45ms），避免同帧扎堆结算
      w.laserTickTimer = (slotIdx % 4) * 0.045;
      w.renderAngle = w.attackTargetAngle;
      w.offsetAlongAim = -2.5;
      w.muzzleFlashTimer = 0.08;
      if (slotIdx % 4 === 0) {
        this.applyContinuousLaserTick(w, def, tierDmgMult);
        const atkSpeedMult = this.getEffectiveAttackSpeedMult(true);
        w.laserTickTimer = Math.max(0.11, 0.2 / atkSpeedMult);
      }
      this.spawnBurstParticles(muzzleX, muzzleY, def.accentColor, 4);
      this.onSound?.('laser');
      return;
    }

    // 散射雷铳 T4 质变：附带炽焰冲击波浪
    if (def.id === 'shotgun' && w.tier >= 4) {
      this.pushShockwave({
        x: muzzleX,
        y: muzzleY,
        maxRadius: 96,
        color: '#fb923c',
        accentColor: '#fef08a',
        kind: 'flame_vortex',
        life: 0.22,
        maxLife: 0.22,
        rotation: w.attackTargetAngle,
      });
    }

    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0 : i / (count - 1) - 0.5;
      const ang = w.attackTargetAngle + t * spread + (this.rng() - 0.5) * 0.03;
      this.pushProjectile({
        id: this.nextId++,
        fromEnemy: false,
        sourceWeaponUid: w.uid,
        sourceWeaponDefId: def.id,
        tier: w.tier,
        element: def.element,
        splitsOnHit: def.id === 'thunder_bomb' && w.tier >= 3,
        homing: def.id === 'wand',
        x: muzzleX,
        y: muzzleY,
        prevX: muzzleX,
        prevY: muzzleY,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed,
        angle: ang,
        damage: Math.round(rawDmg),
        radius: def.id === 'shotgun' ? 4.5 : def.id === 'thunder_bomb' ? 7.5 : def.id === 'chakram' ? 8 : 5.5,
        color: def.color,
        pierceLeft: (def.pierce ?? 1) + extraPierce,
        hitIds: new Set(),
        lifeSec: (def.range * 1.35) / speed,
        knockback: def.knockback,
        critChance,
        explosiveRadius,
        shape: def.projectileShape ?? 'orb',
      });
    }

    // 真实弹簧阻尼后坐力冲量 + 枪口/杖尖闪光 + 主角微幅击发联动
    w.recoilVel = def.id === 'shotgun' || def.id === 'thunder_bomb' ? -390 : def.id === 'smg' ? -155 : -245;
    w.offsetAlongAim = def.id === 'smg' ? -3 : -5;
    w.muzzleFlashTimer = 0.085;
    if (this.playerAttackPhase !== 'strike') {
      this.playerAttackPhase = 'strike';
      this.playerAttackAnim = Math.max(this.playerAttackAnim, 0.09);
      this.playerAttackAngle = w.attackTargetAngle;
    }
    this.spawnBurstParticles(muzzleX, muzzleY, def.accentColor, def.id === 'shotgun' ? 7 : 4);
    // V1.15：神阶霰弹渲染零掉帧后，完整归还厚重泵动喷子手感（强定向后坐 + 120ms 门控短促低幅爆震，爽感拉满且绝不晕屏）
    if (def.id === 'shotgun') {
      this.triggerDirectionalKick(w.attackTargetAngle, w.tier >= 3 ? 4.3 : 3.6);
      this.triggerShake(0.09, w.tier >= 3 ? 4.4 : 3.2);
      this.onSound?.('shotgun');
    } else if (def.id === 'thunder_bomb') {
      this.triggerDirectionalKick(w.attackTargetAngle, 2.6);
      this.onSound?.('bomb_launch');
    } else if (def.id === 'crossbow') {
      this.onSound?.('crossbow');
    } else if (def.id === 'wand') {
      this.onSound?.('magic_cast');
    } else if (def.id === 'chakram') {
      this.onSound?.('chakram');
    } else {
      this.onSound?.('shoot');
    }
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.prevX = p.x;
      p.prevY = p.y;

      // 紫晶法杖专属：自动追踪星陨彗星（平滑转向最近敌人）
      if (p.homing && !p.fromEnemy) {
        const target = this.findNearestEnemy(p.x, p.y, 460);
        if (target && !p.hitIds.has(target.id)) {
          const spd = Math.hypot(p.vx, p.vy) || 450;
          const desired = Math.atan2(target.y - p.y, target.x - p.x);
          const nextAng = lerpAngle(p.angle, desired, Math.min(1, 7.5 * dt));
          p.angle = nextAng;
          p.vx = Math.cos(nextAng) * spd;
          p.vy = Math.sin(nextAng) * spd;
        }
      }

      // 浑天星仪「时停星弹阵」：飞出后悬停冻结闪耀金光，倒计时结束瞬间二次加速爆发！
      let frozenNow = false;
      if (p.fromEnemy && p.freezeDelaySec !== undefined && p.freezeHoldSec !== undefined) {
        if (p.freezeDelaySec > 0) {
          p.freezeDelaySec -= dt;
        } else if (p.freezeHoldSec > 0) {
          p.freezeHoldSec -= dt;
          frozenNow = true;
          if (p.freezeHoldSec <= 0) {
            const burstSpd = p.freezeBurstSpeed ?? 300;
            p.vx = Math.cos(p.angle) * burstSpd;
            p.vy = Math.sin(p.angle) * burstSpd;
            p.color = '#fde047';
          }
        }
      }

      if (!frozenNow) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      p.lifeSec -= dt;

      if (p.lifeSec <= 0 || p.x < 0 || p.x > this.arenaW || p.y < 0 || p.y > this.arenaH) {
        this.projectiles.splice(i, 1);
        continue;
      }

      if (p.fromEnemy) {
        if (Math.hypot(p.x - this.playerX, p.y - this.playerY) < 16 + p.radius) {
          this.damagePlayer(p.damage);
          if (p.chillsPlayer) {
            this.playerSlowTimer = Math.max(this.playerSlowTimer, 1.35);
          }
          this.projectiles.splice(i, 1);
        }
        continue;
      }

      let consumed = false;
      for (const e of this.enemies) {
        if (e.hp <= 0 || p.hitIds.has(e.id)) continue;
        if (Math.hypot(e.x - p.x, e.y - p.y) <= e.radius + p.radius + 3) {
          p.hitIds.add(e.id);
          const isCrit = this.rng() < p.critChance;
          const dmg = Math.round(p.damage * (isCrit ? this.getEffectiveCritDamageMult(p.critChance) : 1));
          this.damageEnemy(
            e,
            dmg,
            isCrit,
            p.x - p.vx * 0.02,
            p.y - p.vy * 0.02,
            p.knockback,
            p.sourceWeaponUid,
            true,
            p.element,
          );

          // 雷霆长枪 T3/T4 贯穿雷霆枪芒命中：触发同源天降落雷（T4 同步向附近 2 敌传导余雷再引二次天雷！）
          if (p.shape === 'thunder_lance' && (p.maxSkyStrikesLeft ?? 0) > 0) {
            p.maxSkyStrikesLeft = (p.maxSkyStrikesLeft ?? 1) - 1;
            const lanceTier = (p.tier ?? 3) as WeaponTier;
            this.triggerSpearSkyLightning(e, dmg, lanceTier, p.sourceWeaponUid, p.angle, lanceTier >= 4);
          }

          // 紫晶法杖命中绽放奥术六芒星环（T4 额外冰爆伤害周围敌人）
          if (p.sourceWeaponDefId === 'wand') {
            const hexR = (p.tier ?? 1) >= 4 ? 72 : 42;
            this.pushShockwave({
              x: e.x,
              y: e.y,
              maxRadius: hexR,
              color: '#c084fc',
              accentColor: '#67e8f9',
              kind: 'arcane_hex',
              life: 0.24,
              maxLife: 0.24,
              rotation: p.angle,
            });
            if ((p.tier ?? 1) >= 4) {
              const novaDmg = Math.round(dmg * 0.55);
              for (const other of this.enemies) {
                if (other.id === e.id || other.hp <= 0) continue;
                if (Math.hypot(other.x - e.x, other.y - e.y) <= hexR + other.radius) {
                  this.damageEnemy(other, novaDmg, false, e.x, e.y, 110, p.sourceWeaponUid, false, 'ice');
                }
              }
            }
          }

          // 雷鸣手雷爆炸溅射 AoE + 多层次高压 EMP 雷暴爆裂（T3/T4 分裂子雷！）
          if (p.explosiveRadius && p.explosiveRadius > 0) {
            this.triggerShake(0.14, 5.2);
            this.onSound?.('bomb_explode');
            const isThunderBomb = p.sourceWeaponDefId === 'thunder_bomb';
            this.pushShockwave({
              x: p.x,
              y: p.y,
              maxRadius: p.explosiveRadius,
              color: isThunderBomb ? '#38bdf8' : p.color,
              accentColor: '#fef08a',
              kind: isThunderBomb ? 'emp_blast' : 'plasma',
              life: isThunderBomb ? 0.3 : 0.28,
              maxLife: isThunderBomb ? 0.3 : 0.28,
              rotation: this.rng() * Math.PI * 2,
            });
            if (isThunderBomb) {
              const isPrimaryBomb = Boolean(p.splitsOnHit) || (p.tier ?? 1) >= 2;
              this.spawnBurstParticles(p.x, p.y, '#38bdf8', isPrimaryBomb ? 6 : 3);
              this.spawnBurstParticles(p.x, p.y, '#fde047', isPrimaryBomb ? 4 : 2);
            } else {
              this.spawnBurstParticles(p.x, p.y, '#fb923c', 10);
            }
            const splashDmg = Math.round(dmg * 0.72);
            for (const other of this.enemies) {
              if (other.id === e.id || other.hp <= 0) continue;
              if (Math.hypot(other.x - p.x, other.y - p.y) <= p.explosiveRadius + other.radius) {
                this.damageEnemy(other, splashDmg, false, p.x, p.y, 200, p.sourceWeaponUid, false, p.element);
              }
            }
            if (p.splitsOnHit) {
              const subCount = (p.tier ?? 3) >= 4 ? 3 : 2;
              for (let s = 0; s < subCount; s++) {
                const subA = (s / subCount) * Math.PI * 2 + this.rng();
                this.pushProjectile({
                  id: this.nextId++,
                  fromEnemy: false,
                  sourceWeaponUid: p.sourceWeaponUid,
                  sourceWeaponDefId: 'thunder_bomb',
                  tier: 1,
                  element: 'thunder',
                  splitsOnHit: false,
                  x: p.x + Math.cos(subA) * 14,
                  y: p.y + Math.sin(subA) * 14,
                  prevX: p.x,
                  prevY: p.y,
                  vx: Math.cos(subA) * 260,
                  vy: Math.sin(subA) * 260,
                  angle: subA,
                  damage: Math.round(p.damage * 0.55),
                  radius: 5.5,
                  color: '#fde047',
                  pierceLeft: 1,
                  hitIds: new Set([e.id]),
                  lifeSec: 0.42,
                  knockback: 160,
                  critChance: p.critChance,
                  explosiveRadius: 64,
                  shape: 'orb',
                });
              }
            }
          }

          p.pierceLeft -= 1;
          if (p.pierceLeft <= 0) {
            consumed = true;
            break;
          }
        }
      }
      if (consumed) this.projectiles.splice(i, 1);
    }
  }

  /** 统一结算并移除所有 hp <= 0 的敌人（先摘除再结算，确保每只敌人至多且恰好结算一次） */
  private flushDeadEnemies(): void {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      if (i >= this.enemies.length) i = this.enemies.length - 1;
      if (i < 0) break;
      const e = this.enemies[i];
      if (!e) continue;
      if (e.hp <= 0) {
        this.enemies.splice(i, 1);
        this.handleEnemyKilled(e);
        if (i > this.enemies.length) i = this.enemies.length;
      }
    }
  }

  private updateEnemies(dt: number): void {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      if (i >= this.enemies.length) i = this.enemies.length - 1;
      if (i < 0) break;
      const e = this.enemies[i];
      if (!e) continue;
      if (e.hp <= 0) {
        this.enemies.splice(i, 1);
        this.handleEnemyKilled(e);
        if (i > this.enemies.length) i = this.enemies.length;
        continue;
      }

      if (e.flashTimer > 0) e.flashTimer = Math.max(0, e.flashTimer - dt);
      if (e.hitSquash > 0) e.hitSquash = Math.max(0, e.hitSquash - dt * 6.5);
      // 约 0.42s 完整 3 阶段动画窗（高举蓄力 -> 极速劈斩/后坐 -> 平滑收招），彻底告别过快抖动
      if (e.attackSwing > 0) e.attackSwing = Math.max(0, e.attackSwing - dt * 2.4);
      if (e.slowTimer && e.slowTimer > 0) e.slowTimer = Math.max(0, e.slowTimer - dt);
      if (e.shockTimer && e.shockTimer > 0) e.shockTimer = Math.max(0, e.shockTimer - dt);
      if (e.stunTimer && e.stunTimer > 0) e.stunTimer = Math.max(0, e.stunTimer - dt);
      if (e.shatterTimer && e.shatterTimer > 0) e.shatterTimer = Math.max(0, e.shatterTimer - dt);
      if (e.shieldTimer && e.shieldTimer > 0) e.shieldTimer = Math.max(0, e.shieldTimer - dt);
      if (e.elementReactionCd && e.elementReactionCd > 0) {
        e.elementReactionCd = Math.max(0, e.elementReactionCd - dt);
      }
      if (e.phaseTransitionTimer && e.phaseTransitionTimer > 0) {
        e.phaseTransitionTimer = Math.max(0, e.phaseTransitionTimer - dt);
      }
      if (e.bossBreakTimer && e.bossBreakTimer > 0) {
        e.bossBreakTimer = Math.max(0, e.bossBreakTimer - dt);
      }
      // 首领与独立精英战将 3 阶段动作计时推进（挥砍/甩尾/炮击/施法 结束后平滑进入 0.32s 收招回位 recover -> idle）
      if ((e.isBoss || e.isElite) && e.bossAnimTimer && e.bossAnimTimer > 0) {
        e.bossAnimTimer = Math.max(0, e.bossAnimTimer - dt);
        if (e.bossAnimTimer <= 0) {
          if (
            e.bossAnim === 'slash' ||
            e.bossAnim === 'tail_whip' ||
            e.bossAnim === 'cannon' ||
            e.bossAnim === 'cast'
          ) {
            e.bossAnim = 'recover';
            e.bossAnimMax = 0.32;
            e.bossAnimTimer = 0.32;
          } else if (e.bossAnim === 'recover') {
            e.bossAnim = 'idle';
            e.bossAnimMax = 0.1;
          }
        }
      }

      // 灼烧持续伤害结算（每 0.5 秒跳一次火伤，遵循护盾减伤与 Boss 硬锁血阀）
      if (e.burnTimer && e.burnTimer > 0) {
        e.burnTimer = Math.max(0, e.burnTimer - dt);
        e.burnTickAccum = (e.burnTickAccum ?? 0) + dt;
        if (e.burnTickAccum >= 0.5) {
          e.burnTickAccum -= 0.5;
          let dotMult = 1;
          if (e.shieldTimer && e.shieldTimer > 0) dotMult *= 0.5;
          if (e.kind === 'boss_catgod' && this.hasActiveBossPylon()) dotMult *= 0.6;
          if (e.phaseTransitionTimer && e.phaseTransitionTimer > 0) dotMult *= 0.15;
          const hpBeforeDot = e.hp;
          const rawTickDmg = Math.max(1, Math.round((e.burnDps ?? 10) * 0.5 * dotMult));
          let tickDmg = rawTickDmg;
          let nextHp = e.hp - tickDmg;
          if (e.isBoss) {
            if (e.bossPhase === 1) {
              const gate2 = Math.floor(e.maxHp * 0.7);
              if (e.hp > gate2 && nextHp < gate2) {
                nextHp = gate2;
                tickDmg = Math.max(0, e.hp - nextHp);
              }
            } else if (e.bossPhase === 2 && !e.isMidBoss) {
              const gate3 = Math.floor(e.maxHp * 0.35);
              if (e.hp > gate3 && nextHp < gate3) {
                nextHp = gate3;
                tickDmg = Math.max(0, e.hp - nextHp);
              }
            }
          }
          e.hp = nextHp;
          if (this.onCombatTelemetry) {
            const effDot = Math.max(0, hpBeforeDot - Math.max(0, nextHp));
            const phaseLoss = Math.max(0, rawTickDmg - (hpBeforeDot - nextHp));
            this.onCombatTelemetry({
              kind: 'damage',
              timeSec: this.elapsedSec,
              source: 'dot',
              targetRole: e.bossPylon ? 'pylon' : e.isBoss ? 'boss' : e.isElite ? 'elite' : 'normal',
              targetKind: e.kind,
              rawAfterMult: rawTickDmg,
              hitCapLoss: 0,
              phaseGateLoss: phaseLoss,
              effectiveDamage: effDot,
              overkill: Math.max(0, tickDmg - effDot),
              crit: false,
              element: 'fire',
            });
          }
          if (tickDmg > 0) {
            this.pushFloatingText({
              x: e.x + (this.rng() - 0.5) * 12,
              y: e.y - e.radius - 4,
              vy: -36,
              text: `${tickDmg}`,
              color: '#fb923c',
              crit: false,
              life: 0.42,
              maxLife: 0.42,
              enemyId: e.id,
              numericValue: tickDmg,
              isNumericDamage: true,
            });
          }
          // 若灼烧尾刀将敌人/Boss 血量扣至 0，立即完成正式死亡结算与摘除，杜绝同帧过波清场跳过击杀计数/掉落/遥测
          if (e.hp <= 0) {
            this.enemies.splice(i, 1);
            this.handleEnemyKilled(e);
            if (i > this.enemies.length) i = this.enemies.length;
            continue;
          }
        }
      }

      // 全首领 3 阶段硬锁血转场系统（70% 进二阶段 / 35% 进三阶段终焉狂暴，防秒杀并释放标志性机制！）
      if (e.isBoss && e.hp > 0) {
        if (e.bossPhase === 1 && e.hp <= e.maxHp * 0.7) {
          e.bossPhase = 2;
          e.phaseTransitionTimer = 1.25;
          e.aiState = 'chase';
          e.aiTimer = 0.85;
          e.bossSkillIdx = 4; // 转场结束后优先释放一次终极奥义！
          // 清理低阶杂弹并释放转场冲击波
          this.projectiles = this.projectiles.filter((p) => !p.fromEnemy || p.isBossCore);
          if (e.kind === 'boss_catgod') {
            // 召唤 2 座护盾充能塔（存活时 Boss 获得 75% 减伤护盾！）
            for (const side of [-1, 1]) {
              const px = Math.max(96, Math.min(this.arenaW - 96, e.x + side * 215));
              const py = Math.max(96, Math.min(this.arenaH - 96, e.y + 42));
              const pylon = this.spawnEnemyAt('turret', px, py, false);
              pylon.bossPylon = true;
              pylon.isSummonedMinion = true;
              pylon.maxHp = Math.max(420, Math.round(e.maxHp * 0.025));
              pylon.hp = pylon.maxHp;
              pylon.speed = 0;
              pylon.radius = 21;
              this.pushShockwave({
                x: px,
                y: py,
                maxRadius: 105,
                color: '#38bdf8',
                accentColor: '#ffffff',
                kind: 'plasma',
                life: 0.42,
                maxLife: 0.42,
                rotation: 0,
              });
            }
            this.pushFloatingText({
              x: e.x,
              y: e.y - e.radius - 22,
              vy: -30,
              text: '★ P2 天基护盾矩阵！速拆两侧充能塔',
              color: '#67e8f9',
              crit: true,
              life: 1.9,
              maxLife: 1.9,
            });
          } else if (e.kind === 'boss_fox') {
            this.spawnRotatingLaser(e, 2, 430, 0.82, 3.6, 0.8, Math.round(e.damage * 0.88), '#fb923c');
            this.pushShockwave({
              x: e.x,
              y: e.y,
              maxRadius: 260,
              color: '#fb923c',
              accentColor: '#fde047',
              kind: 'flame_vortex',
              life: 0.55,
              maxLife: 0.55,
              rotation: 0,
            });
            this.pushFloatingText({
              x: e.x,
              y: e.y - e.radius - 22,
              vy: -30,
              text: '★ P2 业火焚天 · 双旋炎柱展开!',
              color: '#fb923c',
              crit: true,
              life: 1.8,
              maxLife: 1.8,
            });
          } else if (e.kind === 'boss_zhulong') {
            this.spawnBossNode(e, 'sun_orb', e.x - 190, e.y - 70);
            this.spawnBossNode(e, 'sun_orb', e.x + 190, e.y + 70);
            this.pushShockwave({
              x: e.x,
              y: e.y,
              maxRadius: 265,
              color: '#06b6d4',
              accentColor: '#fbbf24',
              kind: 'flame_vortex',
              life: 0.54,
              maxLife: 0.54,
              rotation: 0,
            });
            this.pushFloatingText({
              x: e.x,
              y: e.y - e.radius - 22,
              vy: -30,
              text: '★ P2 衔烛临昼 · 速碎双日月星珠!',
              color: '#fbbf24',
              crit: true,
              life: 1.9,
              maxLife: 1.9,
            });
          } else if (e.kind === 'boss_spider') {
            this.spawnBossNode(e, 'lantern_cocoon', e.x - 140, e.y + 85);
            this.spawnBossNode(e, 'lantern_cocoon', e.x + 140, e.y + 85);
            this.pushShockwave({
              x: e.x,
              y: e.y,
              maxRadius: 255,
              color: '#f43f5e',
              accentColor: '#fbcfe8',
              kind: 'crimson_moon',
              life: 0.52,
              maxLife: 0.52,
              rotation: 0,
            });
            this.pushFloatingText({
              x: e.x,
              y: e.y - e.radius - 22,
              vy: -30,
              text: '★ P2 绯丝千灯 · 速清彩灯傀儡茧!',
              color: '#f472b6',
              crit: true,
              life: 1.85,
              maxLife: 1.85,
            });
          } else if (e.kind === 'boss_astrolabe') {
            this.spawnRotatingLaser(e, 3, 450, 0.72, 4.2, 0.85, Math.round(e.damage * 0.88), '#38bdf8');
            this.pushShockwave({
              x: e.x,
              y: e.y,
              maxRadius: 270,
              color: '#38bdf8',
              accentColor: '#fde047',
              kind: 'plasma',
              life: 0.55,
              maxLife: 0.55,
              rotation: 0,
            });
            this.pushFloatingText({
              x: e.x,
              y: e.y - e.radius - 22,
              vy: -30,
              text: '★ P2 浑天三针 · 顺时针绕圈躲避!',
              color: '#fde047',
              crit: true,
              life: 1.85,
              maxLife: 1.85,
            });
          } else if (e.kind === 'boss_taotie') {
            this.pushShockwave({
              x: e.x,
              y: e.y,
              maxRadius: 270,
              color: '#10b981',
              accentColor: '#fbbf24',
              kind: 'plasma',
              life: 0.54,
              maxLife: 0.54,
              rotation: 0,
            });
            this.pushFloatingText({
              x: e.x,
              y: e.y - e.radius - 22,
              vy: -30,
              text: '★ P2 镇岳狂奔 · 诱撞破防解禁!',
              color: '#34d399',
              crit: true,
              life: 1.85,
              maxLife: 1.85,
            });
          } else if (e.kind === 'boss_twins') {
            e.twinShieldSide = 'sun';
            this.pushShockwave({
              x: e.x,
              y: e.y,
              maxRadius: 260,
              color: '#f59e0b',
              accentColor: '#38bdf8',
              kind: 'flame_vortex',
              life: 0.54,
              maxLife: 0.54,
              rotation: 0,
            });
            this.pushFloatingText({
              x: e.x,
              y: e.y - e.radius - 22,
              vy: -30,
              text: '★ P2 曦和开盾 · 速转火攻击望舒!',
              color: '#38bdf8',
              crit: true,
              life: 1.9,
              maxLife: 1.9,
            });
          } else if (e.kind === 'boss_xuanwu') {
            this.spawnRotatingLaser(e, 2, 430, 0.72, 3.8, 0.85, Math.round(e.damage * 0.88), '#38bdf8');
            this.pushShockwave({
              x: e.x,
              y: e.y,
              maxRadius: 275,
              color: '#0284c7',
              accentColor: '#fb923c',
              kind: 'frost_star',
              life: 0.55,
              maxLife: 0.55,
              rotation: 0,
            });
            this.pushFloatingText({
              x: e.x,
              y: e.y - e.radius - 22,
              vy: -30,
              text: '★ P2 玄冥八卦 · 绕背切核打出暴击!',
              color: '#fb923c',
              crit: true,
              life: 1.9,
              maxLife: 1.9,
            });
          } else if (e.kind === 'boss') {
            // 终焉双刃机皇 P2：双刃绯金交叉光束 + 帝皇冲击波
            this.spawnRotatingLaser(e, 2, 410, 0.9, 3.3, 0.8, Math.round(e.damage * 0.88), '#f43f5e');
            this.pushShockwave({
              x: e.x,
              y: e.y,
              maxRadius: 260,
              color: '#f43f5e',
              accentColor: '#fde047',
              kind: 'flame_vortex',
              life: 0.54,
              maxLife: 0.54,
              rotation: 0,
            });
            this.pushFloatingText({
              x: e.x,
              y: e.y - e.radius - 22,
              vy: -30,
              text: '★ P2 帝皇裁决 · 双刃星陨解禁!',
              color: '#fb7185',
              crit: true,
              life: 1.8,
              maxLife: 1.8,
            });
          } else {
            // boss_samurai P2：翠竹双旋剑气 + 三连居合与八方竹阵
            this.spawnRotatingLaser(e, 2, 390, 0.88, 3.2, 0.78, Math.round(e.damage * 0.85), '#34d399');
            this.pushShockwave({
              x: e.x,
              y: e.y,
              maxRadius: 250,
              color: '#34d399',
              accentColor: '#fde047',
              kind: 'plasma',
              life: 0.52,
              maxLife: 0.52,
              rotation: 0,
            });
            this.pushFloatingText({
              x: e.x,
              y: e.y - e.radius - 22,
              vy: -30,
              text: '★ P2 影刃疾风 · 三连居合与八方竹阵解禁!',
              color: '#34d399',
              crit: true,
              life: 1.8,
              maxLife: 1.8,
            });
          }
          this.spawnBossLieutenant(e);
          this.spawnBurstParticles(e.x, e.y, '#fbbf24', 24);
          this.triggerShake(0.35, 9);
          this.onSound?.('boss_phase');
        } else if (e.bossPhase === 2 && !e.isMidBoss && e.hp <= e.maxHp * 0.35) {
          e.bossPhase = 3;
          e.phaseTransitionTimer = 1.3;
          e.aiState = 'chase';
          e.aiTimer = 0.65;
          e.bossSkillIdx = 4; // P3 终焉狂暴转场后优先释放终极奥义！
          this.projectiles = this.projectiles.filter((p) => !p.fromEnemy || p.isBossCore);
          if (e.kind === 'boss_catgod') {
            this.pushShockwave({
              x: e.x,
              y: e.y,
              maxRadius: 290,
              color: '#c084fc',
              accentColor: '#fde047',
              kind: 'plasma',
              life: 0.58,
              maxLife: 0.58,
              rotation: 0,
            });
            this.spawnRotatingLaser(e, 4, 480, 0.76, 4.4, 0.85, Math.round(e.damage * 0.92), '#c084fc');
            if (!this.hasActiveBossPylon()) {
              for (const side of [-1, 1]) {
                const px = Math.max(96, Math.min(this.arenaW - 96, e.x + side * 225));
                const py = Math.max(96, Math.min(this.arenaH - 96, e.y - 35));
                const pylon = this.spawnEnemyAt('turret', px, py, false);
                pylon.bossPylon = true;
                pylon.isSummonedMinion = true;
                pylon.maxHp = Math.max(360, Math.round(e.maxHp * 0.02));
                pylon.hp = pylon.maxHp;
                pylon.speed = 0;
                pylon.radius = 20;
              }
            }
            this.pushFloatingText({
              x: e.x,
              y: e.y - e.radius - 24,
              vy: -32,
              text: '★ P3 零号终焉协议 · 四向天基激光!',
              color: '#fde047',
              crit: true,
              life: 2.0,
              maxLife: 2.0,
            });
          } else if (e.kind === 'boss_fox') {
            this.pushShockwave({
              x: e.x,
              y: e.y,
              maxRadius: 280,
              color: '#f43f5e',
              accentColor: '#fde047',
              kind: 'flame_vortex',
              life: 0.58,
              maxLife: 0.58,
              rotation: 0,
            });
            this.spawnRotatingLaser(e, 3, 450, 0.88, 4.0, 0.82, Math.round(e.damage * 0.9), '#fb923c');
            for (let s = 0; s < 3; s++) {
              const a = (s / 3) * Math.PI * 2;
              const guard = this.spawnEnemyAt('lantern', e.x + Math.cos(a) * 110, e.y + Math.sin(a) * 110, false);
              guard.isSummonedMinion = true;
            }
            this.pushFloatingText({
              x: e.x,
              y: e.y - e.radius - 24,
              vy: -32,
              text: '★ P3 九尾焚天 · 三旋烈焰狂暴!',
              color: '#fde047',
              crit: true,
              life: 2.0,
              maxLife: 2.0,
            });
          } else if (e.kind === 'boss_zhulong') {
            this.spawnBossNode(e, 'sun_orb', e.x - 210, e.y);
            this.spawnBossNode(e, 'sun_orb', e.x + 210, e.y);
            this.pushShockwave({
              x: e.x,
              y: e.y,
              maxRadius: 290,
              color: '#fbbf24',
              accentColor: '#06b6d4',
              kind: 'flame_vortex',
              life: 0.58,
              maxLife: 0.58,
              rotation: 0,
            });
            this.pushFloatingText({
              x: e.x,
              y: e.y - e.radius - 24,
              vy: -32,
              text: '★ P3 烛龙破晓 · 九节齐射狂暴!',
              color: '#fde047',
              crit: true,
              life: 2.0,
              maxLife: 2.0,
            });
          } else if (e.kind === 'boss_spider') {
            this.spawnBossNode(e, 'lantern_cocoon', e.x - 160, e.y - 75);
            this.spawnBossNode(e, 'lantern_cocoon', e.x + 160, e.y - 75);
            this.spawnBossNode(e, 'lantern_cocoon', e.x, e.y + 135);
            this.pushShockwave({
              x: e.x,
              y: e.y,
              maxRadius: 280,
              color: '#f43f5e',
              accentColor: '#fde047',
              kind: 'crimson_moon',
              life: 0.56,
              maxLife: 0.56,
              rotation: 0,
            });
            this.pushFloatingText({
              x: e.x,
              y: e.y - e.radius - 24,
              vy: -32,
              text: '★ P3 盘丝终舞 · 天罗三茧齐落!',
              color: '#fde047',
              crit: true,
              life: 2.0,
              maxLife: 2.0,
            });
          } else if (e.kind === 'boss_astrolabe') {
            this.spawnRotatingLaser(e, 4, 470, 0.78, 4.4, 0.85, Math.round(e.damage * 0.92), '#fde047');
            this.pushShockwave({
              x: e.x,
              y: e.y,
              maxRadius: 295,
              color: '#38bdf8',
              accentColor: '#fde047',
              kind: 'plasma',
              life: 0.58,
              maxLife: 0.58,
              rotation: 0,
            });
            this.pushFloatingText({
              x: e.x,
              y: e.y - e.radius - 24,
              vy: -32,
              text: '★ P3 司时终焉 · 四象日晷天罚!',
              color: '#fde047',
              crit: true,
              life: 2.0,
              maxLife: 2.0,
            });
          } else if (e.kind === 'boss_taotie') {
            this.pushShockwave({
              x: e.x,
              y: e.y,
              maxRadius: 295,
              color: '#fbbf24',
              accentColor: '#10b981',
              kind: 'flame_vortex',
              life: 0.58,
              maxLife: 0.58,
              rotation: 0,
            });
            this.pushFloatingText({
              x: e.x,
              y: e.y - e.radius - 24,
              vy: -32,
              text: '★ P3 饕餮焚炉 · 三连裂岳狂冲!',
              color: '#fde047',
              crit: true,
              life: 2.0,
              maxLife: 2.0,
            });
          } else if (e.kind === 'boss_twins') {
            e.twinShieldSide = 'moon';
            this.pushShockwave({
              x: e.x,
              y: e.y,
              maxRadius: 285,
              color: '#38bdf8',
              accentColor: '#fbbf24',
              kind: 'plasma',
              life: 0.56,
              maxLife: 0.56,
              rotation: 0,
            });
            this.pushFloatingText({
              x: e.x,
              y: e.y - e.radius - 24,
              vy: -32,
              text: '★ P3 望舒开盾 · 集火突破曦和!',
              color: '#fde047',
              crit: true,
              life: 2.0,
              maxLife: 2.0,
            });
          } else if (e.kind === 'boss_xuanwu') {
            this.spawnRotatingLaser(e, 3, 460, 0.78, 4.2, 0.85, Math.round(e.damage * 0.92), '#38bdf8');
            this.pushShockwave({
              x: e.x,
              y: e.y,
              maxRadius: 295,
              color: '#0284c7',
              accentColor: '#fb923c',
              kind: 'frost_star',
              life: 0.58,
              maxLife: 0.58,
              rotation: 0,
            });
            this.pushFloatingText({
              x: e.x,
              y: e.y - e.radius - 24,
              vy: -32,
              text: '★ P3 镇海全开 · 玄蛇三旋冰炮!',
              color: '#fde047',
              crit: true,
              life: 2.0,
              maxLife: 2.0,
            });
          } else if (e.kind === 'boss') {
            this.pushShockwave({
              x: e.x,
              y: e.y,
              maxRadius: 280,
              color: '#f43f5e',
              accentColor: '#fde047',
              kind: 'flame_vortex',
              life: 0.56,
              maxLife: 0.56,
              rotation: 0,
            });
            this.spawnRotatingLaser(e, 3, 430, 0.94, 3.8, 0.82, Math.round(e.damage * 0.9), '#f43f5e');
            this.pushFloatingText({
              x: e.x,
              y: e.y - e.radius - 24,
              vy: -32,
              text: '★ P3 终焉剑域 · 皇权三旋绝斩!',
              color: '#fde047',
              crit: true,
              life: 2.0,
              maxLife: 2.0,
            });
          } else {
            this.pushShockwave({
              x: e.x,
              y: e.y,
              maxRadius: 270,
              color: '#f43f5e',
              accentColor: '#34d399',
              kind: 'flame_vortex',
              life: 0.55,
              maxLife: 0.55,
              rotation: 0,
            });
            for (const side of [-1, 1]) {
              const guard = this.spawnEnemyAt('samurai', e.x + side * 120, e.y + 30, false);
              guard.isSummonedMinion = true;
              guard.maxHp = Math.round(guard.maxHp * 1.8);
              guard.hp = guard.maxHp;
            }
            this.pushFloatingText({
              x: e.x,
              y: e.y - e.radius - 24,
              vy: -32,
              text: '★ P3 绯樱幻刃 · 四连居合绝斩!',
              color: '#fde047',
              crit: true,
              life: 2.0,
              maxLife: 2.0,
            });
          }
          this.spawnBossLieutenant(e, 3);
          this.spawnBurstParticles(e.x, e.y, '#fde047', 28);
          this.triggerShake(0.42, 11);
          this.onSound?.('boss_phase');
        }
      }

      const dx = this.playerX - e.x;
      const dy = this.playerY - e.y;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = dx / dist;
      const ny = dy / dist;
      if (Math.abs(dx) > 4) e.facingX = dx > 0 ? 1 : -1;

      // 首领戏剧化降临入场演出（1.25s 从天降落并触发地面召唤法阵 + 落地冲击波）
      if (e.isBoss && e.bossIntroTimer && e.bossIntroTimer > 0) {
        const prevIntro = e.bossIntroTimer;
        e.bossIntroTimer = Math.max(0, e.bossIntroTimer - dt);
        if (prevIntro > 0.42 && e.bossIntroTimer <= 0.42) {
          const introMeta = this.getBossVfxMeta(e.kind);
          this.pushShockwave({
            x: e.x,
            y: e.y,
            maxRadius: 215,
            color: introMeta.primary,
            accentColor: introMeta.accent,
            kind: introMeta.shockKind,
            life: 0.48,
            maxLife: 0.48,
            rotation: 0,
          });
          this.spawnBurstParticles(e.x, e.y, introMeta.accent, 22);
          this.triggerShake(0.28, 7.5);
          this.onSound?.('boss_telegraph');
        }
        e.vx = 0;
        e.vy = 0;
        e.walkPhase += 4.5 * dt;
        if (Math.hypot(this.playerX - e.x, this.playerY - e.y) < e.radius + 14) {
          this.damagePlayer(e.damage);
        }
        continue;
      }

      // 首领 4 拍电影级终极大招演出接管（蓄势 -> 多拍高潮 -> 终结爆裂 -> 1.0s 破绽喘息窗）
      if (e.isBoss && this.updateBossUltimate(e, dt)) {
        if (Math.hypot(this.playerX - e.x, this.playerY - e.y) < e.radius + 14) {
          this.damagePlayer(e.damage);
        }
        continue;
      }

      // 磁锁麻痹定身或 Boss 转场蓄力期间原地停顿
      if ((e.stunTimer && e.stunTimer > 0) || (e.phaseTransitionTimer && e.phaseTransitionTimer > 0)) {
        e.vx = 0;
        e.vy = 0;
        if (e.kind === 'boss_zhulong') this.updateBossSegments(e, dt);
        continue;
      }

      // 衰减辅助连线护盾 / 引力脉冲 / 烛龙白昼狂暴
      if (e.healerBuffTimer && e.healerBuffTimer > 0) {
        e.healerBuffTimer = Math.max(0, e.healerBuffTimer - dt);
        if (e.hp > 0 && e.hp < e.maxHp) {
          e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.03 * dt);
        }
      }
      if (e.gravityPulseTimer && e.gravityPulseTimer > 0) {
        e.gravityPulseTimer = Math.max(0, e.gravityPulseTimer - dt);
      }
      if (e.bossFrenzyTimer && e.bossFrenzyTimer > 0) {
        e.bossFrenzyTimer = Math.max(0, e.bossFrenzyTimer - dt);
      }
      if (e.overheatTimer && e.overheatTimer > 0) {
        e.overheatTimer = Math.max(0, e.overheatTimer - dt);
      }

      // 可破坏首领战术子节点（日月星珠 / 彩灯傀儡茧 / 望舒月灵伴生体 / 墨家脉冲机关鸟）
      if (e.bossNodeKind) {
        if (e.bossNodeKind === 'moon_twin') {
          const sunOwner = this.enemies.find((en) => en.id === e.bossNodeOwnerId && en.hp > 0);
          if (!sunOwner) {
            this.enemies.splice(i, 1);
            continue;
          }
          // 同步显示血量与曦和一致，确保单血条双体共死
          e.hp = sunOwner.hp;
          e.maxHp = sunOwner.maxHp;
          const twinDist = Math.hypot(sunOwner.x - e.x, sunOwner.y - e.y);
          sunOwner.twinSynergyActive = twinDist <= 190;
          // 望舒在 185~255px 远程绕圈游走并规律射出寒月棱镜弹
          const orbitDir = -1;
          const perpX = -ny * orbitDir;
          const perpY = nx * orbitDir;
          const mSpd = e.speed * (sunOwner.twinSynergyActive ? 1.18 : 1);
          if (dist < 175) {
            e.vx = (-nx * 0.55 + perpX * 0.85) * mSpd;
            e.vy = (-ny * 0.55 + perpY * 0.85) * mSpd;
          } else if (dist < 255) {
            e.vx = (nx * 0.14 + perpX * 0.96) * mSpd;
            e.vy = (ny * 0.14 + perpY * 0.96) * mSpd;
          } else {
            e.vx = (nx * 0.9 + perpX * 0.3) * mSpd;
            e.vy = (ny * 0.9 + perpY * 0.3) * mSpd;
          }
          e.x = Math.max(36, Math.min(this.arenaW - 36, e.x + e.vx * dt));
          e.y = Math.max(36, Math.min(this.arenaH - 36, e.y + e.vy * dt));
          e.walkPhase += 4.6 * dt;
          e.aiTimer -= dt * (sunOwner.twinSynergyActive ? 1.3 : 1);
          if (e.aiTimer <= 0 && (sunOwner.bossUltTimer ?? 0) <= 0) {
            const aimM = Math.atan2(dy, dx);
            const cnt = sunOwner.bossPhase === 3 ? 5 : 3;
            for (let k = 0; k < cnt; k++) {
              const a = aimM + (k - (cnt - 1) * 0.5) * 0.24;
              this.pushProjectile({
                id: this.nextId++,
                fromEnemy: true,
                isBossCore: true,
                chillsPlayer: k === Math.floor(cnt / 2),
                x: e.x,
                y: e.y,
                prevX: e.x,
                prevY: e.y,
                vx: Math.cos(a) * 235,
                vy: Math.sin(a) * 235,
                angle: a,
                damage: Math.round(e.damage * 0.72),
                radius: 7,
                color: '#38bdf8',
                pierceLeft: 1,
                hitIds: new Set(),
                lifeSec: 2.8,
                knockback: 0,
                critChance: 0,
                shape: 'orb',
              });
            }
            this.emitRing(e.x, e.y, '#38bdf8', 68);
            e.aiTimer = 2.05;
          }
          if (Math.hypot(this.playerX - e.x, this.playerY - e.y) < e.radius + 14) {
            this.damagePlayer(e.damage);
          }
          continue;
        }
        if (e.bossNodeKind === 'mech_bird') {
          // 墨家脉冲机关鸟：高速追踪主角，超时或碰触自爆！
          e.vx = nx * e.speed;
          e.vy = ny * e.speed;
          e.x = Math.max(24, Math.min(this.arenaW - 24, e.x + e.vx * dt));
          e.y = Math.max(24, Math.min(this.arenaH - 24, e.y + e.vy * dt));
          e.walkPhase += 12 * dt;
          if (e.bossNodeTimer !== undefined) {
            e.bossNodeTimer -= dt;
            if (e.bossNodeTimer <= 0) {
              this.emitRing(e.x, e.y, '#f59e0b', 56);
              this.enemies.splice(i, 1);
              continue;
            }
          }
          if (Math.hypot(this.playerX - e.x, this.playerY - e.y) < e.radius + 16) {
            this.damagePlayer(e.damage);
            this.emitRing(e.x, e.y, '#f59e0b', 68);
            this.enemies.splice(i, 1);
          }
          continue;
        }
        e.vx = 0;
        e.vy = 0;
        e.walkPhase += 3.6 * dt;
        if (e.bossNodeTimer !== undefined) {
          e.bossNodeTimer -= dt;
          if (e.bossNodeTimer <= 0) {
            if (e.bossNodeKind === 'lantern_cocoon') {
              // 4.2s 未清除则孵化高速自爆灯傀！
              const spawned = this.spawnEnemyAt('lantern', e.x, e.y, false);
              spawned.isSummonedMinion = true;
              spawned.speed *= 1.38;
              this.emitRing(e.x, e.y, '#f43f5e', 84);
              this.pushFloatingText({
                x: e.x,
                y: e.y - 26,
                vy: -24,
                text: '🏮 傀儡茧孵化!',
                color: '#fb7185',
                crit: false,
                life: 1.2,
                maxLife: 1.2,
              });
            }
            this.enemies.splice(i, 1);
          }
        }
        continue;
      }

      // 特殊事件怪：黄金盗宝怪（不攻击、沿场地内圈高速蛇形逃窜，12s 后钻入传送阵逃逸！）
      if (e.kind === 'loot_goblin') {
        if (e.goblinHitDropCd && e.goblinHitDropCd > 0) {
          e.goblinHitDropCd = Math.max(0, e.goblinHitDropCd - dt);
        }
        e.goblinEscapeTimer = Math.max(0, (e.goblinEscapeTimer ?? 12) - dt);
        if (e.goblinEscapeTimer <= 0) {
          this.pushShockwave({
            x: e.x,
            y: e.y,
            maxRadius: 96,
            color: '#fbbf24',
            accentColor: '#ffffff',
            kind: 'plasma',
            life: 0.36,
            maxLife: 0.36,
            rotation: 0,
          });
          this.pushFloatingText({
            x: e.x,
            y: e.y - 28,
            vy: -24,
            text: '💨 盗宝怪钻入星门溜走了!',
            color: '#fde047',
            crit: false,
            life: 1.5,
            maxLife: 1.5,
          });
          this.enemies.splice(i, 1);
          continue;
        }
        const slowFactorG = e.slowTimer && e.slowTimer > 0 ? 0.52 : 1;
        const fleeSpd = e.speed * slowFactorG;
        // 环绕式猫鼠追逐 AI：距离近时外逃，达到 190~275px 时沿切线高速蛇形绕圈逃窜，确保始终留在屏幕视野内供玩家爽快追击！
        const orbitDir = e.id % 2 === 0 ? 1 : -1;
        const tangX = -ny * orbitDir;
        const tangY = nx * orbitDir;
        const radialWeight = dist < 175 ? -0.92 : dist > 270 ? 0.68 : -0.14;
        const zigzag = Math.sin(this.elapsedSec * 5.2 + e.id) * 0.34;
        let steerX = nx * (radialWeight + zigzag) + tangX * 0.94;
        let steerY = ny * (radialWeight + zigzag) + tangY * 0.94;
        const pad = 120;
        if (e.x < pad) steerX += (pad - e.x) / 55;
        if (e.x > this.arenaW - pad) steerX -= (e.x - (this.arenaW - pad)) / 55;
        if (e.y < pad) steerY += (pad - e.y) / 55;
        if (e.y > this.arenaH - pad) steerY -= (e.y - (this.arenaH - pad)) / 55;
        const sl = Math.hypot(steerX, steerY) || 1;
        e.vx = (steerX / sl) * fleeSpd;
        e.vy = (steerY / sl) * fleeSpd;
        if (Math.abs(e.vx) > 4) e.facingX = e.vx > 0 ? 1 : -1;
        e.x = Math.max(32, Math.min(this.arenaW - 32, e.x + (e.vx + e.knockVx) * dt));
        e.y = Math.max(32, Math.min(this.arenaH - 32, e.y + (e.vy + e.knockVy) * dt));
        e.knockVx *= Math.pow(0.004, dt);
        e.knockVy *= Math.pow(0.004, dt);
        e.walkPhase += (9.5 + Math.hypot(e.vx, e.vy) * 0.12) * dt;
        continue;
      }

      // 分物种智能动作状态机（冰冻减速降至 35%；Boss 二/三阶段逐级提速；重甲精英为周边友军提供 +25% 移速光环）
      const slowFactor = e.slowTimer && e.slowTimer > 0 ? 0.35 : 1;
      const phaseSpd = e.isBoss ? (e.bossPhase === 3 ? 1.28 : e.bossPhase === 2 ? 1.16 : 1) : 1;
      const vanguardBuff =
        !e.isBoss &&
        !e.isElite &&
        this.enemies.some(
          (ally) =>
            ally.isElite &&
            ally.eliteAffix === 'vanguard' &&
            ally.hp > 0 &&
            Math.hypot(ally.x - e.x, ally.y - e.y) <= 185,
        )
          ? 1.25
          : 1;
      let moveSpeed = e.speed * slowFactor * phaseSpd * vanguardBuff;

      // 5 大独立小 Boss 级精英战将专属 AI（独立双招轮替 + 3阶段动作 + 智能绕圈走位，彻底脱离底层小兵模板！）
      let eliteHandledMovement = false;
      if (e.isElite && !e.isBoss && e.eliteAffix) {
        eliteHandledMovement = this.updateEliteAffixSkill(e, dt, dx, dy, dist, nx, ny, moveSpeed);
      }
      if (eliteHandledMovement) {
        e.x = Math.max(24, Math.min(this.arenaW - 24, e.x + (e.vx + e.knockVx) * dt));
        e.y = Math.max(24, Math.min(this.arenaH - 24, e.y + (e.vy + e.knockVy) * dt));
        e.knockVx *= Math.pow(0.004, dt);
        e.knockVy *= Math.pow(0.004, dt);
        e.walkPhase += (4 + Math.hypot(e.vx, e.vy) * 0.085) * dt;
        if (Math.hypot(this.playerX - e.x, this.playerY - e.y) < e.radius + 14) {
          this.damagePlayer(e.damage);
        }
        continue;
      }
      if (e.kind === 'wolf') {
        e.aiTimer -= dt;
        if (e.aiState === 'chase' && e.aiTimer <= 0 && dist < 290) {
          e.aiState = 'charge';
          e.aiTimer = 0.55; // 低伏红线蓄力警告
          e.aimAngle = Math.atan2(dy, dx);
          this.onSound?.('enemy_charge');
        } else if (e.aiState === 'charge') {
          moveSpeed = 12;
          if (e.aiTimer <= 0) {
            e.aiState = 'action';
            e.aiTimer = 0.42;
          }
        } else if (e.aiState === 'action') {
          e.vx = Math.cos(e.aimAngle) * e.speed * 3.1;
          e.vy = Math.sin(e.aimAngle) * e.speed * 3.1;
          if (e.aiTimer <= 0) {
            e.aiState = 'chase';
            e.aiTimer = 2.6 + this.rng();
          }
        }
      } else if (e.kind === 'mage') {
        e.aiTimer -= dt;
        if (e.aiState === 'chase') {
          moveSpeed = dist < 210 ? -e.speed * 0.4 : dist < 270 ? 0 : e.speed;
          if (e.aiTimer <= 0 && dist < 390) {
            e.aiState = 'charge';
            e.aiTimer = 0.55; // 举杖蓄力发光
            e.aimAngle = Math.atan2(dy, dx);
          }
        } else if (e.aiState === 'charge') {
          moveSpeed = 0;
          e.aimAngle = Math.atan2(dy, dx);
          if (e.aiTimer <= 0) {
            this.pushProjectile({
              id: this.nextId++,
              fromEnemy: true,
              x: e.x + Math.cos(e.aimAngle) * 18,
              y: e.y + Math.sin(e.aimAngle) * 18,
              prevX: e.x,
              prevY: e.y,
              vx: Math.cos(e.aimAngle) * 260,
              vy: Math.sin(e.aimAngle) * 260,
              angle: e.aimAngle,
              damage: e.damage,
              radius: 6,
              color: '#e879f9',
              pierceLeft: 1,
              hitIds: new Set(),
              lifeSec: 2.6,
              knockback: 0,
              critChance: 0,
            });
            e.aiState = 'chase';
            e.aiTimer = 2.3 + this.rng() * 0.8;
            e.attackSwing = 1.0; // 施法瞬间法杖后坐回弹
            this.onSound?.('enemy_cast');
          }
        }
      } else if (e.kind === 'parasol') {
        // 纸伞妖灵：周期撑开红伞护盾（aiState='action' 时正面减伤 65% 且加速滑行）
        e.aiTimer -= dt;
        if (e.aiState === 'chase' && e.aiTimer <= 0) {
          e.aiState = 'action';
          e.aiTimer = 1.65;
          e.aimAngle = Math.atan2(dy, dx);
        } else if (e.aiState === 'action') {
          e.vx = nx * e.speed * 1.25;
          e.vy = ny * e.speed * 1.25;
          if (e.aiTimer <= 0) {
            e.aiState = 'chase';
            e.aiTimer = 2.4;
          }
        }
      } else if (e.kind === 'lantern') {
        // 鬼火自爆灯：靠近主角进入 0.9s 红圈蓄力，随后剧烈自爆！
        if (e.aiState === 'chase' && dist < 118) {
          e.aiState = 'charge';
          e.aiTimer = 0.85;
          this.spawnHazard(e.x, e.y, 78, 0.85, Math.round(e.damage * 1.25), '#fb923c');
          this.onSound?.('enemy_charge');
        } else if (e.aiState === 'charge') {
          moveSpeed = 16;
          e.aiTimer -= dt;
          if (e.aiTimer <= 0) {
            this.onSound?.('enemy_explode');
            e.hp = 0; // 自爆消失（由 hazard 完成伤害）
            this.enemies.splice(i, 1);
            continue;
          }
        }
      } else if (e.kind === 'turret') {
        // 脉冲激光塔：锁定红线蓄力后发射高速三连激光弹
        e.aiTimer -= dt;
        if (e.aiState === 'chase') {
          moveSpeed = dist < 240 ? -e.speed * 0.35 : dist < 330 ? 0 : e.speed;
          if (e.aiTimer <= 0 && dist < 430) {
            e.aiState = 'charge';
            e.aiTimer = 0.72;
            e.aimAngle = Math.atan2(dy, dx);
          }
        } else if (e.aiState === 'charge') {
          moveSpeed = 0;
          if (e.aiTimer <= 0) {
            for (const offset of [-0.14, 0, 0.14]) {
              const a = e.aimAngle + offset;
              this.pushProjectile({
                id: this.nextId++,
                fromEnemy: true,
                x: e.x + Math.cos(a) * 18,
                y: e.y + Math.sin(a) * 18,
                prevX: e.x,
                prevY: e.y,
                vx: Math.cos(a) * 340,
                vy: Math.sin(a) * 340,
                angle: a,
                damage: e.damage,
                radius: 5.5,
                color: '#f43f5e',
                pierceLeft: 1,
                hitIds: new Set(),
                lifeSec: 2.2,
                knockback: 0,
                critChance: 0,
                shape: 'beam',
              });
            }
            e.aiState = 'chase';
            e.aiTimer = 2.6;
            e.attackSwing = 1.0; // 三连激光炮管弹性后坐
            this.onSound?.('enemy_cast');
          }
        }
      } else if (e.kind === 'assassin') {
        // 虚空瞬影刺客：半透明隐身蓄力并画出红线预警 -> 瞬间闪烁至玩家侧翼突袭！
        e.aiTimer -= dt;
        if (e.aiState === 'chase') {
          e.cloakAlpha = 1;
          if (e.aiTimer <= 0 && dist < 360) {
            e.aiState = 'charge';
            e.aiTimer = 0.72;
            e.cloakAlpha = 0.24;
            const flankA = Math.atan2(dy, dx) + (this.rng() < 0.5 ? 1.25 : -1.25);
            e.blinkTargetX = Math.max(48, Math.min(this.arenaW - 48, this.playerX + Math.cos(flankA) * 92));
            e.blinkTargetY = Math.max(48, Math.min(this.arenaH - 48, this.playerY + Math.sin(flankA) * 92));
          }
        } else if (e.aiState === 'charge') {
          moveSpeed = 12;
          if (e.aiTimer <= 0) {
            this.spawnBurstParticles(e.x, e.y, '#a855f7', 6);
            e.x = e.blinkTargetX ?? e.x;
            e.y = e.blinkTargetY ?? e.y;
            e.cloakAlpha = 1;
            e.aimAngle = Math.atan2(this.playerY - e.y, this.playerX - e.x);
            e.aiState = 'action';
            e.aiTimer = 0.34;
            e.attackSwing = 1;
            this.spawnBurstParticles(e.x, e.y, '#f43f5e', 8);
          }
        } else if (e.aiState === 'action') {
          e.vx = Math.cos(e.aimAngle) * e.speed * 2.85;
          e.vy = Math.sin(e.aimAngle) * e.speed * 2.85;
          if (e.aiTimer <= 0) {
            e.aiState = 'chase';
            e.aiTimer = 2.5 + this.rng() * 0.8;
          }
        }
      } else if (e.kind === 'frost_archer') {
        // 霜缚游侠：中距横向绕圈风筝骚扰 + 双发寒冰减速矢
        e.aiTimer -= dt;
        if (e.aiState === 'chase') {
          const strafeSign = e.id % 2 === 0 ? 1 : -1;
          if (dist < 220) {
            e.vx = (-nx * 0.55 - ny * 0.75 * strafeSign) * moveSpeed;
            e.vy = (-ny * 0.55 + nx * 0.75 * strafeSign) * moveSpeed;
            e.aiState = 'action';
            // 短暂绕行步态后在下方恢复
          }
          if (e.aiTimer <= 0 && dist < 390) {
            e.aiState = 'charge';
            e.aiTimer = 0.5;
            e.aimAngle = Math.atan2(dy, dx);
          }
        } else if (e.aiState === 'charge') {
          moveSpeed = 0;
          e.aimAngle = Math.atan2(dy, dx);
          if (e.aiTimer <= 0) {
            for (const offset of [-0.11, 0.11]) {
              const a = e.aimAngle + offset;
              this.pushProjectile({
                id: this.nextId++,
                fromEnemy: true,
                chillsPlayer: true,
                x: e.x + Math.cos(a) * 16,
                y: e.y + Math.sin(a) * 16,
                prevX: e.x,
                prevY: e.y,
                vx: Math.cos(a) * 290,
                vy: Math.sin(a) * 290,
                angle: a,
                damage: e.damage,
                radius: 5.5,
                color: '#38bdf8',
                pierceLeft: 1,
                hitIds: new Set(),
                lifeSec: 2.4,
                knockback: 0,
                critChance: 0,
                shape: 'bolt',
              });
            }
            e.aiState = 'chase';
            e.aiTimer = 2.2 + this.rng() * 0.6;
            e.attackSwing = 1.0; // 放箭瞬间弓弦震颤回弹
          }
        } else if (e.aiState === 'action') {
          e.aiState = 'chase';
        }
      } else if (e.kind === 'golem') {
        e.aiTimer -= dt;
        if (dist < e.radius + 54 && e.attackSwing <= 0 && e.aiTimer <= 0) {
          e.attackSwing = 1.0; // 巨傀近身双臂重砸动作
          e.aiTimer = 1.1;
        }
      } else if (e.kind === 'samurai' || e.isBoss) {
        if (!e.isBoss) {
          e.aiTimer -= dt;
          if (dist < e.radius + 56 && e.attackSwing <= 0 && e.aiTimer <= 0) {
            e.attackSwing = 1.0; // 常规机甲武士 3 阶段自然挥砍（配 0.58s 节拍间隔，彻底告别高频快抖）
            e.aiTimer = 0.58;
          }
        }
        if (e.isBoss) {
          const pCd = e.bossPhase === 3 ? 0.58 : e.bossPhase === 2 ? 0.74 : 0.92;
          // V1.47 双王 AI 导演压节奏：当搭档持令牌放 4 拍大招时，本王自动降速 0.45× 转为侧翼低频牵制
          const partnerCastingUlt = this.bossUltTokenOwnerId !== null && this.bossUltTokenOwnerId !== e.id;
          e.aiTimer -= (dt * (partnerCastingUlt ? 0.45 : 1)) / pCd;
          if (e.kind === 'boss_samurai') {
            // CH.01 竹林影武者（赛博居合剑豪 · 四大招式轮替 + 3阶段自然拔刀挥劈）：
            // Skill 0 满月居合·竹月大劈斩（0.48s 慢蓄收刀 -> 0.36s 225°巨型翠金月牙刀光 + 扇形剑气）
            // Skill 1 居合连斩（0.52s 蓄力走廊预警 -> 0.36s 高速穿斩 + 巨型翠竹刀光 + 侧向十字剑气 + P2/P3 竹印）
            // Skill 2 拔刀领域·八方竹阵（0.48s 插刀咏唱 + 对称翠竹爆裂环 + 环状月牙剑波）
            // Skill 3 P2/P3 翠竹旋风剑气光刃（旋转激光，P1 回退至满月大劈斩）
            if (e.aiState === 'chase' && e.aiTimer <= 0) {
              const slot = (e.bossSkillIdx ?? 0) % 5;
              e.bossSkillIdx = slot + 1;
              if (slot === 4) {
                this.triggerBossUltimate(e);
                continue;
              }
              const aimA = Math.atan2(dy, dx);
              if (slot === 0) {
                // 满月居合·竹月大劈斩（bossDashChainLeft = 0 标记原地大劈斩前摇）
                e.aiState = 'charge';
                e.aiTimer = 0.48;
                e.aimAngle = aimA;
                e.bossDashChainLeft = 0;
                this.setBossAnim(e, 'windup', 0.48, aimA);
              } else if (slot === 1) {
                // 居合连斩（高速穿斩）
                e.aiState = 'charge';
                e.aiTimer = 0.54;
                e.aimAngle = aimA;
                e.bossDashChainLeft = e.bossPhase === 3 ? 4 : e.bossPhase === 2 ? 3 : 2;
                this.setBossAnim(e, 'windup', 0.54, aimA);
              } else if (slot === 2) {
                // 拔刀领域·八方竹阵
                this.setBossAnim(e, 'cast', 0.48, aimA);
                const nodes = e.bossPhase === 3 ? 6 : 4;
                const rotOff = this.elapsedSec * 0.6;
                for (let k = 0; k < nodes; k++) {
                  const a = (k / nodes) * Math.PI * 2 + rotOff;
                  this.spawnHazard(
                    this.playerX + Math.cos(a) * 136,
                    this.playerY + Math.sin(a) * 136,
                    68,
                    0.88,
                    Math.round(e.damage * 0.88),
                    '#34d399',
                  );
                }
                const ringCount = e.bossPhase === 3 ? 12 : 8;
                for (let k = 0; k < ringCount; k++) {
                  const a = (k / ringCount) * Math.PI * 2 + rotOff;
                  this.pushProjectile({
                    id: this.nextId++,
                    fromEnemy: true,
                    isBossCore: true,
                    x: e.x,
                    y: e.y,
                    prevX: e.x,
                    prevY: e.y,
                    vx: Math.cos(a) * 285,
                    vy: Math.sin(a) * 285,
                    angle: a,
                    damage: Math.round(e.damage * 0.76),
                    radius: 7.8,
                    color: k % 2 === 0 ? '#34d399' : '#fde047',
                    pierceLeft: 1,
                    hitIds: new Set(),
                    lifeSec: 2.7,
                    knockback: 0,
                    critChance: 0,
                    shape: 'wave',
                  });
                }
                this.pushShockwave({
                  x: e.x,
                  y: e.y,
                  maxRadius: 195,
                  color: '#34d399',
                  accentColor: '#fde047',
                  kind: 'plasma',
                  life: 0.46,
                  maxLife: 0.46,
                  rotation: rotOff,
                });
                e.aiTimer = 2.25;
              } else if (
                (e.bossPhase ?? 1) >= 2 &&
                !this.rotatingLasers.some((l) => l.sourceEnemyId === e.id)
              ) {
                this.setBossAnim(e, 'cast', 0.52, aimA);
                const arms = e.bossPhase === 3 ? 3 : 2;
                this.spawnRotatingLaser(e, arms, 400, 0.9, 3.1, 0.8, Math.round(e.damage * 0.86), '#34d399');
                e.aiTimer = 3.2;
              } else {
                // P1 第四槽同样演出满月大劈斩，保持出招饱满节奏
                e.aiState = 'charge';
                e.aiTimer = 0.46;
                e.aimAngle = aimA;
                e.bossDashChainLeft = 0;
                this.setBossAnim(e, 'windup', 0.46, aimA);
              }
            } else if (e.aiState === 'charge') {
              moveSpeed = 8;
              e.aimAngle = Math.atan2(dy, dx);
              e.bossAnimAngle = e.aimAngle;
              if (e.aiTimer <= 0) {
                if ((e.bossDashChainLeft ?? 0) === 0) {
                  // 满月居合·竹月大劈斩释放！巨型 220° 翠金月牙刀光 + 扇形剑气 + 前冲步！
                  this.setBossAnim(e, 'slash', 0.36, e.aimAngle);
                  this.pushSlashBurst({
                    x: e.x + Math.cos(e.aimAngle) * 18,
                    y: e.y + Math.sin(e.aimAngle) * 18,
                    angle: e.aimAngle,
                    radius: 162,
                    spread: 3.1,
                    color: '#34d399',
                    life: 0.36,
                    maxLife: 0.36,
                  });
                  this.pushShockwave({
                    x: e.x,
                    y: e.y,
                    maxRadius: 170,
                    color: '#34d399',
                    accentColor: '#fde047',
                    kind: 'plasma',
                    life: 0.4,
                    maxLife: 0.4,
                    rotation: e.aimAngle,
                  });
                  // 近距满月剑气弧判定（可绕后闪避！）
                  const angToP = Math.atan2(dy, dx);
                  const diff = Math.abs(Math.atan2(Math.sin(angToP - e.aimAngle), Math.cos(angToP - e.aimAngle)));
                  if (dist <= 156 && diff <= 1.25) {
                    this.damagePlayer(Math.round(e.damage * 1.05));
                  }
                  if (e.bossPhase === 3) {
                    for (let k = 0; k < 14; k++) {
                      const a = (k / 14) * Math.PI * 2 + e.aimAngle;
                      this.pushProjectile({
                        id: this.nextId++,
                        fromEnemy: true,
                        isBossCore: true,
                        x: e.x,
                        y: e.y,
                        prevX: e.x,
                        prevY: e.y,
                        vx: Math.cos(a) * 305,
                        vy: Math.sin(a) * 305,
                        angle: a,
                        damage: Math.round(e.damage * 0.8),
                        radius: 8,
                        color: k % 2 === 0 ? '#34d399' : '#fde047',
                        pierceLeft: 1,
                        hitIds: new Set(),
                        lifeSec: 2.9,
                        knockback: 0,
                        critChance: 0,
                        shape: 'wave',
                      });
                    }
                  } else {
                    const fanHalf = e.bossPhase === 2 ? 4 : 3;
                    for (let k = -fanHalf; k <= fanHalf; k++) {
                      const a = e.aimAngle + k * 0.21;
                      this.pushProjectile({
                        id: this.nextId++,
                        fromEnemy: true,
                        isBossCore: true,
                        x: e.x,
                        y: e.y,
                        prevX: e.x,
                        prevY: e.y,
                        vx: Math.cos(a) * 295,
                        vy: Math.sin(a) * 295,
                        angle: a,
                        damage: Math.round(e.damage * 0.78),
                        radius: 7.8,
                        color: k % 2 === 0 ? '#34d399' : '#6ee7b7',
                        pierceLeft: 1,
                        hitIds: new Set(),
                        lifeSec: 2.8,
                        knockback: 0,
                        critChance: 0,
                        shape: 'wave',
                      });
                    }
                  }
                  this.spawnBurstParticles(e.x + Math.cos(e.aimAngle) * 44, e.y + Math.sin(e.aimAngle) * 44, '#34d399', 14);
                  this.triggerShake(0.18, 5.2);
                  this.onSound?.('boss_atk');
                  e.aiState = 'chase';
                  e.aiTimer = 2.05;
                } else {
                  // 居合连斩冲刺瞬间：同步挥出巨型翠竹追月刀光！
                  e.aiState = 'action';
                  e.aiTimer = 0.36;
                  this.setBossAnim(e, 'slash', 0.36, e.aimAngle);
                  this.pushSlashBurst({
                    x: e.x + Math.cos(e.aimAngle) * 24,
                    y: e.y + Math.sin(e.aimAngle) * 24,
                    angle: e.aimAngle,
                    radius: 142,
                    spread: 2.2,
                    color: '#34d399',
                    life: 0.32,
                    maxLife: 0.32,
                  });
                }
              }
            } else if (e.aiState === 'action') {
              e.vx = Math.cos(e.aimAngle) * e.speed * 4.4;
              e.vy = Math.sin(e.aimAngle) * e.speed * 4.4;
              if (e.aiTimer <= 0) {
                this.emitRing(e.x, e.y, '#34d399', 96);
                for (const side of [-1, 1]) {
                  const pa = e.aimAngle + side * (Math.PI * 0.5);
                  this.pushProjectile({
                    id: this.nextId++,
                    fromEnemy: true,
                    isBossCore: true,
                    x: e.x,
                    y: e.y,
                    prevX: e.x,
                    prevY: e.y,
                    vx: Math.cos(pa) * 275,
                    vy: Math.sin(pa) * 275,
                    angle: pa,
                    damage: Math.round(e.damage * 0.72),
                    radius: 7.5,
                    color: '#6ee7b7',
                    pierceLeft: 1,
                    hitIds: new Set(),
                    lifeSec: 2.2,
                    knockback: 0,
                    critChance: 0,
                    shape: 'wave',
                  });
                }
                if ((e.bossPhase ?? 1) >= 2) {
                  this.spawnHazard(e.x, e.y, 74, 0.82, Math.round(e.damage * 0.88), '#34d399');
                }
                const left = (e.bossDashChainLeft ?? 1) - 1;
                if (left > 0) {
                  e.bossDashChainLeft = left;
                  e.aiState = 'charge';
                  e.aiTimer = 0.42;
                  e.aimAngle = Math.atan2(dy, dx);
                  this.setBossAnim(e, 'windup', 0.42, e.aimAngle);
                } else {
                  e.aiState = 'chase';
                  e.aiTimer = 2.1;
                }
              }
            }
          } else if (e.kind === 'boss_fox') {
            // CH.02 九尾炎灵狐（霓虹神殿灵狐神官 · 九尾实体甩尾横扫 + 瞬步炎径 + 鸟居炎阵 + 螺旋狐火）：
            // Skill 0 九尾烈焰横扫（0.46s 九尾盘蓄聚焰 -> 0.38s 九尾前伸 1.48× 横扫 + 双层绯金巨型弧斩 + 炎轮冲击波 + 狐火溅射！）
            // Skill 1 神殿炎印·鸟居落火（对称 4/5/6 炎柱环）
            // Skill 2 灵狐瞬步·业火织径（安全侧翼瞬移 + 沿途 2/3 枚连环炎印 + 起终点烈焰旋涡）
            // Skill 3 九尾扇舞·双速螺旋狐火（P2/P3 与旋转业火炎柱交替）
            if (e.aiState === 'chase' && e.aiTimer <= 0) {
              const slot = (e.bossSkillIdx ?? 0) % 5;
              e.bossSkillIdx = slot + 1;
              if (slot === 4) {
                this.triggerBossUltimate(e);
                continue;
              }
              const aimA = Math.atan2(dy, dx);
              if (slot === 0) {
                // 九尾烈焰横扫前摇（九尾蓄势昂扬、尾尖炽热爆燃）
                e.aiState = 'charge';
                e.aiTimer = 0.46;
                e.aimAngle = aimA;
                this.setBossAnim(e, 'windup', 0.46, aimA);
              } else if (slot === 1) {
                this.setBossAnim(e, 'cast', 0.48, aimA);
                const count = e.bossPhase === 3 ? 6 : e.bossPhase === 2 ? 5 : 4;
                for (let k = 0; k < count; k++) {
                  const ang = (k / count) * Math.PI * 2 + this.elapsedSec * 0.7;
                  const off = k === 0 ? 0 : 114;
                  this.spawnHazard(
                    this.playerX + Math.cos(ang) * off,
                    this.playerY + Math.sin(ang) * off,
                    72,
                    0.92,
                    Math.round(e.damage * 0.92),
                    '#fb923c',
                  );
                }
                this.pushShockwave({
                  x: e.x,
                  y: e.y,
                  maxRadius: 165,
                  color: '#fb923c',
                  accentColor: '#fde047',
                  kind: 'flame_vortex',
                  life: 0.44,
                  maxLife: 0.44,
                  rotation: aimA,
                });
                e.aiTimer = 2.2;
              } else if (slot === 2) {
                // 灵狐瞬步·业火织径：优雅闪现至安全侧翼并沿途点亮连环狐火炎印！
                this.setBossAnim(e, 'cast', 0.36, aimA);
                const oldX = e.x;
                const oldY = e.y;
                const blinkAng = aimA + (this.rng() < 0.5 ? 1.15 : -1.15);
                const blinkDist = 250 + this.rng() * 70;
                const destX = Math.max(110, Math.min(this.arenaW - 110, this.playerX + Math.cos(blinkAng) * blinkDist));
                const destY = Math.max(110, Math.min(this.arenaH - 110, this.playerY + Math.sin(blinkAng) * blinkDist));
                this.pushShockwave({
                  x: oldX,
                  y: oldY,
                  maxRadius: 125,
                  color: '#fb923c',
                  accentColor: '#fde047',
                  kind: 'flame_vortex',
                  life: 0.44,
                  maxLife: 0.44,
                  rotation: 0,
                });
                const trailCount = (e.bossPhase ?? 1) >= 2 ? 3 : 2;
                for (let step = 1; step <= trailCount; step++) {
                  const u = step / (trailCount + 1);
                  this.spawnHazard(
                    oldX + (destX - oldX) * u,
                    oldY + (destY - oldY) * u,
                    66,
                    0.78 + step * 0.14,
                    Math.round(e.damage * 0.88),
                    '#fb923c',
                  );
                }
                e.x = destX;
                e.y = destY;
                this.pushShockwave({
                  x: destX,
                  y: destY,
                  maxRadius: 138,
                  color: '#f43f5e',
                  accentColor: '#fde047',
                  kind: 'flame_vortex',
                  life: 0.46,
                  maxLife: 0.46,
                  rotation: 0.6,
                });
                e.aiTimer = 1.95;
              } else if (
                (e.bossPhase ?? 1) >= 2 &&
                !this.rotatingLasers.some((l) => l.sourceEnemyId === e.id) &&
                this.rng() < 0.52
              ) {
                this.setBossAnim(e, 'cast', 0.52, aimA);
                const arms = e.bossPhase === 3 ? 3 : 2;
                this.spawnRotatingLaser(e, arms, 445, 0.86, 3.5, 0.8, Math.round(e.damage * 0.88), '#fb923c');
                e.aiTimer = 3.4;
              } else {
                // 九尾扇舞：双速错层狐火弹幕（奇数枚炽金高速 + 偶数枚绯红慢速）
                this.setBossAnim(e, 'cast', 0.46, aimA);
                const bullets = e.bossPhase === 3 ? 18 : e.bossPhase === 2 ? 14 : 9;
                for (let k = 0; k < bullets; k++) {
                  const a = (k / bullets) * Math.PI * 2 + this.elapsedSec * 1.5;
                  const spd = k % 2 === 0 ? 280 : 215;
                  this.pushProjectile({
                    id: this.nextId++,
                    fromEnemy: true,
                    isBossCore: true,
                    x: e.x,
                    y: e.y,
                    prevX: e.x,
                    prevY: e.y,
                    vx: Math.cos(a) * spd,
                    vy: Math.sin(a) * spd,
                    angle: a,
                    damage: Math.round(e.damage * 0.78),
                    radius: 7.8,
                    color: k % 2 === 0 ? '#fde047' : '#f43f5e',
                    pierceLeft: 1,
                    hitIds: new Set(),
                    lifeSec: 3.2,
                    knockback: 0,
                    critChance: 0,
                  });
                }
                this.pushShockwave({
                  x: e.x,
                  y: e.y,
                  maxRadius: 175,
                  color: '#f43f5e',
                  accentColor: '#fde047',
                  kind: 'flame_vortex',
                  life: 0.44,
                  maxLife: 0.44,
                  rotation: this.elapsedSec,
                });
                e.aiTimer = 2.15;
              }
            } else if (e.aiState === 'charge') {
              moveSpeed = 10;
              e.aimAngle = Math.atan2(dy, dx);
              e.bossAnimAngle = e.aimAngle;
              if (e.aiTimer <= 0) {
                // 九尾烈焰横扫释放！9 条炎尾前伸挥鞭 + 绯金巨型烈焰弧斩 + 炎轮冲击波 + 5/7 枚烈焰狐火！
                this.setBossAnim(e, 'tail_whip', 0.38, e.aimAngle);
                // 优雅微前冲 34px 强化甩尾发力感
                e.x = Math.max(48, Math.min(this.arenaW - 48, e.x + Math.cos(e.aimAngle) * 34));
                e.y = Math.max(48, Math.min(this.arenaH - 48, e.y + Math.sin(e.aimAngle) * 34));

                this.pushSlashBurst({
                  x: e.x + Math.cos(e.aimAngle) * 20,
                  y: e.y + Math.sin(e.aimAngle) * 20,
                  angle: e.aimAngle,
                  radius: 170,
                  spread: 2.9,
                  color: '#fb923c',
                  life: 0.38,
                  maxLife: 0.38,
                });
                this.pushSlashBurst({
                  x: e.x + Math.cos(e.aimAngle) * 14,
                  y: e.y + Math.sin(e.aimAngle) * 14,
                  angle: e.aimAngle + 0.14,
                  radius: 134,
                  spread: 2.35,
                  color: '#f43f5e',
                  life: 0.3,
                  maxLife: 0.3,
                });
                this.pushShockwave({
                  x: e.x,
                  y: e.y,
                  maxRadius: 190,
                  color: '#fb923c',
                  accentColor: '#fde047',
                  kind: 'flame_vortex',
                  life: 0.46,
                  maxLife: 0.46,
                  rotation: e.aimAngle,
                });
                const halfOrbs = e.bossPhase === 3 ? 3 : 2;
                for (let k = -halfOrbs; k <= halfOrbs; k++) {
                  const a = e.aimAngle + k * 0.24;
                  this.pushProjectile({
                    id: this.nextId++,
                    fromEnemy: true,
                    isBossCore: true,
                    x: e.x + Math.cos(a) * 36,
                    y: e.y + Math.sin(a) * 36,
                    prevX: e.x,
                    prevY: e.y,
                    vx: Math.cos(a) * 305,
                    vy: Math.sin(a) * 305,
                    angle: a,
                    damage: Math.round(e.damage * 0.8),
                    radius: 8.2,
                    color: k % 2 === 0 ? '#fde047' : '#fb923c',
                    pierceLeft: 1,
                    hitIds: new Set(),
                    lifeSec: 2.7,
                    knockback: 0,
                    critChance: 0,
                  });
                }
                const angToP = Math.atan2(this.playerY - e.y, this.playerX - e.x);
                const diff = Math.abs(Math.atan2(Math.sin(angToP - e.aimAngle), Math.cos(angToP - e.aimAngle)));
                if (Math.hypot(this.playerX - e.x, this.playerY - e.y) <= 165 && diff <= 1.2) {
                  this.damagePlayer(Math.round(e.damage * 1.02));
                }
                this.spawnBurstParticles(e.x + Math.cos(e.aimAngle) * 52, e.y + Math.sin(e.aimAngle) * 52, '#fde047', 18);
                this.triggerShake(0.22, 6.2);
                this.onSound?.('boss_atk');
                e.aiState = 'chase';
                e.aiTimer = 2.05;
              }
            }
          } else if (e.kind === 'boss_catgod') {
            // CH.03 零号机械猫神（最终关底·六翼炽天使天基主宰）：
            // Skill 0 炽翼天基齐射（0.44s 六翼全展+胸核开启蓄能 -> 0.38s 六翼同步青金轨道射线+双浮游重炮交错齐射！）
            // Skill 1 虚空奇点矩阵（中央 104px 巨型虚空奇点阵 + 外围 4/5 卫星锁阵）
            // Skill 2 天基矩阵·2/4向旋转激光网
            // Skill 3 零号星环矩阵弹幕（双速青紫轨道矩阵环 + 双炮拳交错炮火）
            if (e.aiState === 'chase' && e.aiTimer <= 0) {
              const slot = (e.bossSkillIdx ?? 0) % 5;
              e.bossSkillIdx = slot + 1;
              if (slot === 4) {
                this.triggerBossUltimate(e);
                continue;
              }
              const aimA = Math.atan2(dy, dx);
              if (slot === 0) {
                // 炽翼天基齐射前摇：六翼张开 + 胸核白金充能！
                e.aiState = 'charge';
                e.aiTimer = 0.44;
                e.aimAngle = aimA;
                this.setBossAnim(e, 'windup', 0.44, aimA);
              } else if (slot === 1) {
                // 虚空奇点矩阵：中心巨型奇点 + 对称卫星阵！
                this.setBossAnim(e, 'cast', 0.5, aimA);
                this.spawnHazard(
                  this.playerX,
                  this.playerY,
                  102,
                  0.96,
                  Math.round(e.damage * 0.98),
                  '#c084fc',
                );
                const sats = e.bossPhase === 3 ? 5 : 4;
                for (let k = 0; k < sats; k++) {
                  const ang = (k / sats) * Math.PI * 2 + this.elapsedSec * 0.5;
                  this.spawnHazard(
                    this.playerX + Math.cos(ang) * 144,
                    this.playerY + Math.sin(ang) * 144,
                    70,
                    0.92,
                    Math.round(e.damage * 0.9),
                    '#38bdf8',
                  );
                }
                this.pushShockwave({
                  x: e.x,
                  y: e.y,
                  maxRadius: 205,
                  color: '#c084fc',
                  accentColor: '#38bdf8',
                  kind: 'plasma',
                  life: 0.48,
                  maxLife: 0.48,
                  rotation: aimA,
                });
                e.aiTimer = 2.2;
              } else if (slot === 2 && !this.rotatingLasers.some((l) => l.sourceEnemyId === e.id)) {
                this.setBossAnim(e, 'cast', 0.52, aimA);
                const arms = e.bossPhase === 3 ? 4 : 2;
                this.spawnRotatingLaser(e, arms, 495, 0.8, 3.8, 0.82, Math.round(e.damage * 0.92), '#c084fc');
                this.pushShockwave({
                  x: e.x,
                  y: e.y,
                  maxRadius: 190,
                  color: '#38bdf8',
                  accentColor: '#fde047',
                  kind: 'emp_blast',
                  life: 0.44,
                  maxLife: 0.44,
                  rotation: 0,
                });
                e.aiTimer = 3.5;
              } else {
                // 零号星环矩阵弹幕 + 双浮游重炮交错齐射
                this.setBossAnim(e, 'cannon', 0.38, aimA);
                const halfSpread = e.bossPhase === 3 ? 2 : 1;
                for (const side of [-1, 1]) {
                  const gx = e.x + side * 48;
                  const gy = e.y + 6;
                  const aimG = Math.atan2(this.playerY - gy, this.playerX - gx);
                  for (let j = -halfSpread; j <= halfSpread; j++) {
                    const a = aimG + j * 0.16;
                    this.pushProjectile({
                      id: this.nextId++,
                      fromEnemy: true,
                      isBossCore: true,
                      x: gx,
                      y: gy,
                      prevX: gx,
                      prevY: gy,
                      vx: Math.cos(a) * 325,
                      vy: Math.sin(a) * 325,
                      angle: a,
                      damage: Math.round(e.damage * 0.78),
                      radius: 7.4,
                      color: '#38bdf8',
                      pierceLeft: 1,
                      hitIds: new Set(),
                      lifeSec: 3.1,
                      knockback: 0,
                      critChance: 0,
                      shape: 'beam',
                    });
                  }
                }
                const bullets = e.bossPhase === 3 ? 18 : e.bossPhase === 2 ? 14 : 10;
                for (let k = 0; k < bullets; k++) {
                  const a = (k / bullets) * Math.PI * 2 + this.elapsedSec;
                  const spd = k % 2 === 0 ? 275 : 225;
                  this.pushProjectile({
                    id: this.nextId++,
                    fromEnemy: true,
                    isBossCore: true,
                    x: e.x,
                    y: e.y,
                    prevX: e.x,
                    prevY: e.y,
                    vx: Math.cos(a) * spd,
                    vy: Math.sin(a) * spd,
                    angle: a,
                    damage: Math.round(e.damage * 0.76),
                    radius: 7.5,
                    color: k % 2 === 0 ? '#c084fc' : '#38bdf8',
                    pierceLeft: 1,
                    hitIds: new Set(),
                    lifeSec: 3.2,
                    knockback: 0,
                    critChance: 0,
                    shape: 'beam',
                  });
                }
                this.pushShockwave({
                  x: e.x,
                  y: e.y,
                  maxRadius: 185,
                  color: '#38bdf8',
                  accentColor: '#c084fc',
                  kind: 'plasma',
                  life: 0.44,
                  maxLife: 0.44,
                  rotation: aimA,
                });
                e.aiTimer = 2.1;
              }
            } else if (e.aiState === 'charge') {
              moveSpeed = 8;
              e.aimAngle = Math.atan2(dy, dx);
              e.bossAnimAngle = e.aimAngle;
              if (e.aiTimer <= 0) {
                // 炽翼天基齐射释放！6 枚浮游炽翼发射青金轨道光矛 + 双重炮汇聚脉冲 + 等离子冲击波！
                this.setBossAnim(e, 'cannon', 0.4, e.aimAngle);
                const wingOffsets: Array<[number, number]> = [
                  [-38, -28],
                  [-56, -10],
                  [-68, 10],
                  [38, -28],
                  [56, -10],
                  [68, 10],
                ];
                wingOffsets.forEach(([ox, oy], idx) => {
                  const wx = e.x + ox;
                  const wy = e.y + oy;
                  const a = Math.atan2(this.playerY - wy, this.playerX - wx) + (idx % 3 - 1) * 0.08;
                  // 炽翼炮口瞬间炫目光束闪现
                  this.pushBeam({
                    x1: wx,
                    y1: wy,
                    x2: wx + Math.cos(a) * 140,
                    y2: wy + Math.sin(a) * 140,
                    color: idx % 2 === 0 ? '#38bdf8' : '#c084fc',
                    coreColor: '#fef08a',
                    width: 6.5,
                    life: 0.2,
                    maxLife: 0.2,
                  });
                  this.pushProjectile({
                    id: this.nextId++,
                    fromEnemy: true,
                    isBossCore: true,
                    x: wx,
                    y: wy,
                    prevX: wx,
                    prevY: wy,
                    vx: Math.cos(a) * 355,
                    vy: Math.sin(a) * 355,
                    angle: a,
                    damage: Math.round(e.damage * 0.82),
                    radius: 8,
                    color: idx % 2 === 0 ? '#38bdf8' : '#fde047',
                    pierceLeft: 1,
                    hitIds: new Set(),
                    lifeSec: 3.0,
                    knockback: 0,
                    critChance: 0,
                    shape: 'beam',
                  });
                });
                this.pushShockwave({
                  x: e.x,
                  y: e.y,
                  maxRadius: 220,
                  color: '#38bdf8',
                  accentColor: '#fde047',
                  kind: 'emp_blast',
                  life: 0.48,
                  maxLife: 0.48,
                  rotation: e.aimAngle,
                });
                this.spawnBurstParticles(e.x, e.y, '#67e8f9', 18);
                this.triggerShake(0.24, 6.8);
                this.onSound?.('boss_telegraph');
                e.aiState = 'chase';
                e.aiTimer = 2.05;
              }
            }
          } else if (e.kind === 'boss_zhulong') {
            // 烛龙星虺（9 节物理链游龙 + 抢吃日月星珠反制博弈）：
            // 若场上有日月星珠，烛龙会游过去尝试吞吃；被吞则回血4%+白昼狂暴4s，被玩家抢爆则永夜麻痹破防！
            const sunOrb = this.enemies.find((en) => en.bossNodeKind === 'sun_orb' && en.hp > 0);
            if (sunOrb && Math.hypot(sunOrb.x - e.x, sunOrb.y - e.y) < 58) {
              const orbIdx = this.enemies.indexOf(sunOrb);
              if (orbIdx >= 0) {
                this.enemies.splice(orbIdx, 1);
                if (orbIdx <= i) i -= 1;
              }
              e.hp = Math.min(e.maxHp, Math.round(e.hp + e.maxHp * 0.04));
              e.bossFrenzyTimer = 4.2;
              this.pushShockwave({
                x: e.x,
                y: e.y,
                maxRadius: 190,
                color: '#fbbf24',
                accentColor: '#ffffff',
                kind: 'flame_vortex',
                life: 0.48,
                maxLife: 0.48,
                rotation: 0,
              });
              this.pushFloatingText({
                x: e.x,
                y: e.y - e.radius - 34,
                vy: -26,
                text: '☀️ 烛龙吞珠 · 白昼狂暴!',
                color: '#fde047',
                crit: true,
                life: 1.6,
                maxLife: 1.6,
              });
            }
            if (e.aiState === 'chase' && e.aiTimer <= 0) {
              const slot = (e.bossSkillIdx ?? 0) % 5;
              e.bossSkillIdx = slot + 1;
              if (slot === 4) {
                this.triggerBossUltimate(e);
                continue;
              }
              const aimA = Math.atan2(dy, dx);
              if (slot === 0) {
                // Skill 0：游龙侧舷星弹齐射（9 节龙身依次向两侧喷吐青金星弹！）
                this.setBossAnim(e, 'tail_whip', 0.44, aimA);
                const segs = e.bossSegments ?? [{ x: e.x, y: e.y }];
                for (let s = 0; s < segs.length; s += 2) {
                  const seg = segs[s];
                  const baseAng = Math.atan2(this.playerY - seg.y, this.playerX - seg.x);
                  for (const spread of [-0.26, 0.26]) {
                    const a = baseAng + spread;
                    this.pushProjectile({
                      id: this.nextId++,
                      fromEnemy: true,
                      isBossCore: true,
                      x: seg.x,
                      y: seg.y,
                      prevX: seg.x,
                      prevY: seg.y,
                      vx: Math.cos(a) * 235,
                      vy: Math.sin(a) * 235,
                      angle: a,
                      damage: Math.round(e.damage * 0.74),
                      radius: 7,
                      color: s % 4 === 0 ? '#fbbf24' : '#06b6d4',
                      pierceLeft: 1,
                      hitIds: new Set(),
                      lifeSec: 2.8,
                      knockback: 0,
                      critChance: 0,
                      shape: 'orb',
                    });
                  }
                }
                this.onSound?.('boss_atk');
                e.aiTimer = 1.9;
              } else if (slot === 1) {
                // Skill 1：衔珠日耀穿刺（红廊蓄力高速穿场 + 沿途日珥火环）
                e.aiState = 'charge';
                e.aiTimer = 0.56;
                e.aimAngle = aimA;
                this.setBossAnim(e, 'windup', 0.56, aimA);
              } else if (slot === 2) {
                // Skill 2：抛洒「日月星珠」（场上少于 2 枚时刷出供抢夺博弈）
                this.setBossAnim(e, 'cast', 0.46, aimA);
                const curOrbs = this.enemies.filter((en) => en.bossNodeKind === 'sun_orb').length;
                if (curOrbs < 2) {
                  const sideA = aimA + (this.rng() < 0.5 ? 1.15 : -1.15);
                  this.spawnBossNode(e, 'sun_orb', this.playerX + Math.cos(sideA) * 210, this.playerY + Math.sin(sideA) * 210);
                }
                for (let k = 0; k < 8; k++) {
                  const a = (k / 8) * Math.PI * 2 + aimA;
                  this.pushProjectile({
                    id: this.nextId++,
                    fromEnemy: true,
                    isBossCore: true,
                    x: e.x,
                    y: e.y,
                    prevX: e.x,
                    prevY: e.y,
                    vx: Math.cos(a) * 210,
                    vy: Math.sin(a) * 210,
                    angle: a,
                    damage: Math.round(e.damage * 0.75),
                    radius: 7.2,
                    color: k % 2 === 0 ? '#fbbf24' : '#38bdf8',
                    pierceLeft: 1,
                    hitIds: new Set(),
                    lifeSec: 2.7,
                    knockback: 0,
                    critChance: 0,
                    shape: 'orb',
                  });
                }
                e.aiTimer = 2.0;
              } else {
                // Skill 3：龙首明珠三连日珥灼圈
                this.setBossAnim(e, 'cast', 0.48, aimA);
                for (let k = 0; k < 3; k++) {
                  const a = aimA + (k - 1) * 0.6;
                  this.spawnHazard(
                    this.playerX + Math.cos(a) * (k === 1 ? 0 : 112),
                    this.playerY + Math.sin(a) * (k === 1 ? 0 : 112),
                    68,
                    0.98 + k * 0.14,
                    Math.round(e.damage * 0.92),
                    k === 1 ? '#fbbf24' : '#06b6d4',
                  );
                }
                e.aiTimer = 2.05;
              }
            } else if (e.aiState === 'charge') {
              moveSpeed = 12;
              if (e.aiTimer <= 0) {
                e.aiState = 'action';
                e.aiTimer = 0.44;
                this.setBossAnim(e, 'tail_whip', 0.44, e.aimAngle);
                this.onSound?.('boss_atk');
              }
            } else if (e.aiState === 'action') {
              const frenzyBoost = (e.bossFrenzyTimer ?? 0) > 0 ? 1.25 : 1;
              e.vx = Math.cos(e.aimAngle) * e.speed * 3.8 * frenzyBoost;
              e.vy = Math.sin(e.aimAngle) * e.speed * 3.8 * frenzyBoost;
              if (e.aiTimer <= 0) {
                this.spawnHazard(e.x, e.y, 76, 0.75, Math.round(e.damage * 0.9), '#fbbf24');
                this.emitRing(e.x, e.y, '#06b6d4', 110);
                e.aiState = 'chase';
                e.aiTimer = 1.95;
              }
            }
          } else if (e.kind === 'boss_spider') {
            // 盘丝织命姬（6 足 2-Bone IK 花旦机娘 + 绯丝封路 + 彩灯傀儡茧转火）：
            if (e.aiState === 'chase' && e.aiTimer <= 0) {
              const slot = (e.bossSkillIdx ?? 0) % 5;
              e.bossSkillIdx = slot + 1;
              if (slot === 4) {
                this.triggerBossUltimate(e);
                continue;
              }
              const aimA = Math.atan2(dy, dx);
              if (slot === 0) {
                // Skill 0：绯丝激光封锁线（2~3 道交叉丝线）
                this.setBossAnim(e, 'cast', 0.48, aimA);
                const count = e.bossPhase === 3 ? 3 : 2;
                for (let k = 0; k < count; k++) {
                  const a = aimA + (k - (count - 1) * 0.5) * 0.58;
                  this.spawnBossLine(
                    e.x,
                    e.y,
                    e.x + Math.cos(a) * 640,
                    e.y + Math.sin(a) * 640,
                    14,
                    '#f43f5e',
                    '#fbcfe8',
                    'dimensional_cut',
                    0.74,
                    Math.round(e.damage * 0.88),
                  );
                }
                this.onSound?.('boss_telegraph');
                e.aiTimer = 1.95;
              } else if (slot === 1) {
                // Skill 1：抛洒 2 枚「彩灯傀儡茧」逼玩家走位清茧！
                this.setBossAnim(e, 'cast', 0.46, aimA);
                const curCocoons = this.enemies.filter((en) => en.bossNodeKind === 'lantern_cocoon').length;
                if (curCocoons < 3) {
                  for (const side of [-1, 1]) {
                    const a = aimA + side * 0.85;
                    this.spawnBossNode(e, 'lantern_cocoon', e.x + Math.cos(a) * 140, e.y + Math.sin(a) * 140);
                  }
                }
                e.aiTimer = 2.05;
              } else if (slot === 2) {
                // Skill 2：千丝扇舞（9 向绯金丝针 + 轻盈侧跃换位）
                this.setBossAnim(e, 'slash', 0.36, aimA);
                for (let k = -4; k <= 4; k++) {
                  const a = aimA + k * 0.16;
                  this.pushProjectile({
                    id: this.nextId++,
                    fromEnemy: true,
                    isBossCore: true,
                    x: e.x,
                    y: e.y,
                    prevX: e.x,
                    prevY: e.y,
                    vx: Math.cos(a) * 260,
                    vy: Math.sin(a) * 260,
                    angle: a,
                    damage: Math.round(e.damage * 0.76),
                    radius: 6.2,
                    color: k % 2 === 0 ? '#f43f5e' : '#f472b6',
                    pierceLeft: 1,
                    hitIds: new Set(),
                    lifeSec: 2.5,
                    knockback: 0,
                    critChance: 0,
                    shape: 'bolt',
                  });
                }
                const leapA = aimA + (this.rng() < 0.5 ? 1.5 : -1.5);
                e.x = Math.max(84, Math.min(this.arenaW - 84, e.x + Math.cos(leapA) * 120));
                e.y = Math.max(84, Math.min(this.arenaH - 84, e.y + Math.sin(leapA) * 120));
                this.emitRing(e.x, e.y, '#f472b6', 84);
                this.onSound?.('boss_atk');
                e.aiTimer = 1.9;
              } else {
                // Skill 3：花旦纺车落印（菱形 4 阵延迟绯红爆圈）
                this.setBossAnim(e, 'cast', 0.45, aimA);
                for (let k = 0; k < 4; k++) {
                  const a = (k / 4) * Math.PI * 2;
                  this.spawnHazard(
                    this.playerX + Math.cos(a) * 105,
                    this.playerY + Math.sin(a) * 105,
                    66,
                    0.96,
                    Math.round(e.damage * 0.9),
                    '#f472b6',
                  );
                }
                e.aiTimer = 2.05;
              }
            }
          } else if (e.kind === 'boss_astrolabe') {
            // 浑天星仪（三层经纬神环 + 日晷旋转激光 + 时停星弹阵 + 引力脉冲）：
            if (e.aiState === 'chase' && e.aiTimer <= 0) {
              const slot = (e.bossSkillIdx ?? 0) % 5;
              e.bossSkillIdx = slot + 1;
              if (slot === 4) {
                this.triggerBossUltimate(e);
                continue;
              }
              const aimA = Math.atan2(dy, dx);
              if (slot === 0) {
                // Skill 0：日晷双光针 360° 缓慢旋转扫射（P2/P3 升至 3 针）
                this.setBossAnim(e, 'cast', 0.52, aimA);
                const beams = (e.bossPhase ?? 1) >= 2 ? 3 : 2;
                this.spawnRotatingLaser(e, beams, 440, 0.72, 3.8, 0.85, Math.round(e.damage * 0.86), '#38bdf8');
                this.onSound?.('boss_telegraph');
                e.aiTimer = 2.4;
              } else if (slot === 1) {
                // Skill 1：时停星弹阵（12 枚青金星弹飞出 0.42s 后集体时停悬空 0.85s，再二次加速爆发！）
                this.setBossAnim(e, 'cannon', 0.42, aimA);
                const count = (e.bossPhase ?? 1) >= 3 ? 14 : 10;
                for (let k = 0; k < count; k++) {
                  const a = (k / count) * Math.PI * 2 + aimA * 0.3;
                  this.pushProjectile({
                    id: this.nextId++,
                    fromEnemy: true,
                    isBossCore: true,
                    x: e.x,
                    y: e.y,
                    prevX: e.x,
                    prevY: e.y,
                    vx: Math.cos(a) * 205,
                    vy: Math.sin(a) * 205,
                    angle: a,
                    damage: Math.round(e.damage * 0.78),
                    radius: 7.4,
                    color: '#38bdf8',
                    pierceLeft: 1,
                    hitIds: new Set(),
                    lifeSec: 3.5,
                    knockback: 0,
                    critChance: 0,
                    shape: 'orb',
                    freezeDelaySec: 0.42,
                    freezeHoldSec: 0.85,
                    freezeBurstSpeed: 310,
                  });
                }
                this.emitRing(e.x, e.y, '#fde047', 125);
                this.onSound?.('boss_atk');
                e.aiTimer = 2.25;
              } else if (slot === 2) {
                // Skill 2：星象引力脉动（先温和内吸 0.7s + 外圈延时星爆）
                this.setBossAnim(e, 'cast', 0.72, aimA);
                e.gravityPulseTimer = 0.72;
                e.gravityPulseMode = 'pull';
                this.spawnHazard(e.x, e.y, 128, 1.05, Math.round(e.damage * 0.92), '#38bdf8');
                this.emitRing(e.x, e.y, '#38bdf8', 180);
                e.aiTimer = 2.1;
              } else {
                // Skill 3：经纬正十字天枢炮
                this.setBossAnim(e, 'cannon', 0.44, aimA);
                for (const a of [aimA, aimA + Math.PI * 0.5]) {
                  this.spawnBossLine(
                    e.x - Math.cos(a) * 460,
                    e.y - Math.sin(a) * 460,
                    e.x + Math.cos(a) * 460,
                    e.y + Math.sin(a) * 460,
                    16,
                    '#38bdf8',
                    '#fde047',
                    'orbital_grid',
                    0.76,
                    Math.round(e.damage * 0.92),
                  );
                }
                this.onSound?.('boss_telegraph');
                e.aiTimer = 2.15;
              }
            }
            // 温和引力场生效
            if (e.gravityPulseTimer && e.gravityPulseTimer > 0 && dist > 68 && dist < 360) {
              const pullDir = e.gravityPulseMode === 'push' ? 1 : -1;
              this.playerX = Math.max(24, Math.min(this.arenaW - 24, this.playerX + nx * pullDir * 72 * dt));
              this.playerY = Math.max(24, Math.min(this.arenaH - 24, this.playerY + ny * pullDir * 72 * dt));
            }
          } else if (e.kind === 'boss_taotie') {
            // 青铜饕餮（重装三连撞墙冲锋 + 撞墙过热眩晕破防 + 震岳重踏 + 巨颚吞星炮）：
            if (e.aiState === 'chase' && e.aiTimer <= 0) {
              const slot = (e.bossSkillIdx ?? 0) % 5;
              e.bossSkillIdx = slot + 1;
              if (slot === 4) {
                this.triggerBossUltimate(e);
                continue;
              }
              const aimA = Math.atan2(dy, dx);
              if (slot === 0 || slot === 2) {
                // Skill 0/2：红廊蓄力高速冲锋（P2/P3 连撞 2~3 次，撞壁或收尾过热眩晕破防！）
                e.aiState = 'charge';
                e.aiTimer = 0.56;
                e.aimAngle = aimA;
                e.bossDashChainLeft = slot === 2 ? ((e.bossPhase ?? 1) >= 2 ? 3 : 2) : 1;
                this.setBossAnim(e, 'windup', 0.56, aimA);
              } else if (slot === 1) {
                // Skill 1：震岳重踏（脚下青铜地震环 + 4 落石预警圈）
                this.setBossAnim(e, 'cast', 0.48, aimA);
                this.pushShockwave({
                  x: e.x,
                  y: e.y,
                  maxRadius: 210,
                  color: '#10b981',
                  accentColor: '#fbbf24',
                  kind: 'plasma',
                  life: 0.48,
                  maxLife: 0.48,
                  rotation: 0,
                });
                for (let k = 0; k < 4; k++) {
                  const a = (k / 4) * Math.PI * 2 + aimA;
                  this.spawnHazard(
                    this.playerX + Math.cos(a) * 110,
                    this.playerY + Math.sin(a) * 110,
                    68,
                    0.96,
                    Math.round(e.damage * 0.92),
                    '#fbbf24',
                  );
                }
                this.triggerShake(0.24, 6.5);
                e.aiTimer = 2.0;
              } else {
                // Skill 3：巨颚吞星重弹（5 道扇形翠金能量重炮）
                this.setBossAnim(e, 'cannon', 0.4, aimA);
                for (let k = -2; k <= 2; k++) {
                  const a = aimA + k * 0.22;
                  this.pushProjectile({
                    id: this.nextId++,
                    fromEnemy: true,
                    isBossCore: true,
                    x: e.x,
                    y: e.y,
                    prevX: e.x,
                    prevY: e.y,
                    vx: Math.cos(a) * 265,
                    vy: Math.sin(a) * 265,
                    angle: a,
                    damage: Math.round(e.damage * 0.84),
                    radius: 8.5,
                    color: k % 2 === 0 ? '#fbbf24' : '#10b981',
                    pierceLeft: 1,
                    hitIds: new Set(),
                    lifeSec: 2.5,
                    knockback: 0,
                    critChance: 0,
                    shape: 'orb',
                  });
                }
                this.onSound?.('boss_atk');
                e.aiTimer = 1.95;
              }
            } else if (e.aiState === 'charge') {
              moveSpeed = 10;
              if (e.aiTimer <= 0) {
                e.aiState = 'action';
                e.aiTimer = 0.46;
                this.setBossAnim(e, 'slash', 0.46, e.aimAngle);
                this.onSound?.('boss_atk');
              }
            } else if (e.aiState === 'action') {
              e.vx = Math.cos(e.aimAngle) * e.speed * 4.35;
              e.vy = Math.sin(e.aimAngle) * e.speed * 4.35;
              const hitWall = e.x <= 46 || e.x >= this.arenaW - 46 || e.y <= 46 || e.y >= this.arenaH - 46;
              if (e.aiTimer <= 0 || hitWall) {
                this.pushShockwave({
                  x: e.x,
                  y: e.y,
                  maxRadius: 170,
                  color: '#10b981',
                  accentColor: '#fbbf24',
                  kind: 'plasma',
                  life: 0.42,
                  maxLife: 0.42,
                  rotation: 0,
                });
                const left = (e.bossDashChainLeft ?? 1) - 1;
                if (hitWall || left <= 0) {
                  // 撞墙或结束三连冲：触发过热眩晕破防窗！
                  e.aiState = 'chase';
                  e.aiTimer = 2.1;
                  if (hitWall || (e.bossSkillIdx ?? 0) % 5 === 3) {
                    e.stunTimer = Math.max(e.stunTimer ?? 0, 1.85);
                    e.overheatTimer = 2.4;
                    e.bossBreakTimer = Math.max(e.bossBreakTimer ?? 0, 3.0);
                    this.pushFloatingText({
                      x: e.x,
                      y: e.y - e.radius - 32,
                      vy: -24,
                      text: hitWall ? '💥 撞壁过热! 破防易伤!' : '💨 引擎过热! 趁机输出!',
                      color: '#67e8f9',
                      crit: true,
                      life: 1.5,
                      maxLife: 1.5,
                    });
                  }
                } else {
                  e.bossDashChainLeft = left;
                  e.aiState = 'charge';
                  e.aiTimer = 0.42;
                  e.aimAngle = Math.atan2(dy, dx);
                  this.setBossAnim(e, 'windup', 0.42, e.aimAngle);
                }
              }
            }
          } else if (e.kind === 'boss_twins') {
            // 日月双灵（曦和烈阳近战 + 望舒远程伴生 + 轮换折射护盾）：
            if (e.aiState === 'chase' && e.aiTimer <= 0) {
              const slot = (e.bossSkillIdx ?? 0) % 5;
              e.bossSkillIdx = slot + 1;
              if (slot === 4) {
                this.triggerBossUltimate(e);
                continue;
              }
              const aimA = Math.atan2(dy, dx);
              if (slot === 0) {
                // Skill 0：曦和烈阳穿斩
                e.aiState = 'charge';
                e.aiTimer = 0.48;
                e.aimAngle = aimA;
                this.setBossAnim(e, 'windup', 0.48, aimA);
              } else if (slot === 1) {
                // Skill 1：轮换日月护盾（逼玩家在曦和与望舒之间切换目标！）
                this.setBossAnim(e, 'cast', 0.44, aimA);
                e.twinShieldSide = e.twinShieldSide === 'sun' ? 'moon' : 'sun';
                this.pushFloatingText({
                  x: e.x,
                  y: e.y - e.radius - 30,
                  vy: -22,
                  text: e.twinShieldSide === 'sun' ? '🛡 曦和启盾 · 转打望舒!' : '🛡 望舒启盾 · 集火曦和!',
                  color: e.twinShieldSide === 'sun' ? '#38bdf8' : '#fbbf24',
                  crit: true,
                  life: 1.55,
                  maxLife: 1.55,
                });
                e.aiTimer = 1.95;
              } else if (slot === 2) {
                // Skill 2：双阳日轮十向弹幕
                this.setBossAnim(e, 'cast', 0.45, aimA);
                for (let k = 0; k < 10; k++) {
                  const a = (k / 10) * Math.PI * 2 + aimA;
                  this.pushProjectile({
                    id: this.nextId++,
                    fromEnemy: true,
                    isBossCore: true,
                    x: e.x,
                    y: e.y,
                    prevX: e.x,
                    prevY: e.y,
                    vx: Math.cos(a) * 240,
                    vy: Math.sin(a) * 240,
                    angle: a,
                    damage: Math.round(e.damage * 0.76),
                    radius: 7.2,
                    color: '#fbbf24',
                    pierceLeft: 1,
                    hitIds: new Set(),
                    lifeSec: 2.6,
                    knockback: 0,
                    critChance: 0,
                    shape: 'orb',
                  });
                }
                this.onSound?.('boss_atk');
                e.aiTimer = 1.95;
              } else {
                // Skill 3：交蚀落印（日金月青交错 4 爆圈）
                this.setBossAnim(e, 'cast', 0.46, aimA);
                for (let k = 0; k < 4; k++) {
                  const a = (k / 4) * Math.PI * 2 + 0.4;
                  this.spawnHazard(
                    this.playerX + Math.cos(a) * 112,
                    this.playerY + Math.sin(a) * 112,
                    66,
                    0.96,
                    Math.round(e.damage * 0.88),
                    k % 2 === 0 ? '#f59e0b' : '#38bdf8',
                  );
                }
                e.aiTimer = 2.0;
              }
            } else if (e.aiState === 'charge') {
              moveSpeed = 14;
              if (e.aiTimer <= 0) {
                e.aiState = 'action';
                e.aiTimer = 0.36;
                this.setBossAnim(e, 'slash', 0.36, e.aimAngle);
                this.pushSlashBurst({
                  x: e.x + Math.cos(e.aimAngle) * 20,
                  y: e.y + Math.sin(e.aimAngle) * 20,
                  angle: e.aimAngle,
                  radius: 135,
                  spread: 2.3,
                  color: '#f59e0b',
                  life: 0.3,
                  maxLife: 0.3,
                });
              }
            } else if (e.aiState === 'action') {
              e.vx = Math.cos(e.aimAngle) * e.speed * 3.9;
              e.vy = Math.sin(e.aimAngle) * e.speed * 3.9;
              if (e.aiTimer <= 0) {
                this.emitRing(e.x, e.y, '#fbbf24', 95);
                e.aiState = 'chase';
                e.aiTimer = 1.85;
              }
            }
          } else if (e.kind === 'boss_xuanwu') {
            // 玄武穹盾（缓慢转向正面六爻重盾抗伤 65%，绕背切橙金核心 +45% 破核暴击！）：
            const desiredFace = Math.atan2(dy, dx);
            const turnRate = (e.overheatTimer ?? 0) > 0 ? 0.35 : 1.32;
            e.shieldFacingAngle = lerpAngle(e.shieldFacingAngle ?? desiredFace, desiredFace, Math.min(1, turnRate * dt));
            if (e.aiState === 'chase' && e.aiTimer <= 0) {
              const slot = (e.bossSkillIdx ?? 0) % 5;
              e.bossSkillIdx = slot + 1;
              if (slot === 4) {
                this.triggerBossUltimate(e);
                continue;
              }
              const faceA = e.shieldFacingAngle ?? desiredFace;
              if (slot === 0) {
                // Skill 0：正面双舷寒冰舰炮扇射
                this.setBossAnim(e, 'cannon', 0.42, faceA);
                for (let k = -3; k <= 3; k++) {
                  const a = faceA + k * 0.17;
                  this.pushProjectile({
                    id: this.nextId++,
                    fromEnemy: true,
                    isBossCore: true,
                    chillsPlayer: k === 0,
                    x: e.x,
                    y: e.y,
                    prevX: e.x,
                    prevY: e.y,
                    vx: Math.cos(a) * 245,
                    vy: Math.sin(a) * 245,
                    angle: a,
                    damage: Math.round(e.damage * 0.8),
                    radius: 7.4,
                    color: '#38bdf8',
                    pierceLeft: 1,
                    hitIds: new Set(),
                    lifeSec: 2.7,
                    knockback: 0,
                    critChance: 0,
                    shape: 'orb',
                  });
                }
                this.onSound?.('boss_atk');
                e.aiTimer = 2.0;
              } else if (slot === 1) {
                // Skill 1：背后玄蛇狙击寒光柱（锁敌激光预警线）
                this.setBossAnim(e, 'cast', 0.48, desiredFace);
                this.spawnBossLine(
                  e.x,
                  e.y,
                  e.x + Math.cos(desiredFace) * 620,
                  e.y + Math.sin(desiredFace) * 620,
                  16,
                  '#0284c7',
                  '#67e8f9',
                  'orbital_grid',
                  0.78,
                  Math.round(e.damage * 0.94),
                );
                this.onSound?.('boss_telegraph');
                e.aiTimer = 2.1;
              } else if (slot === 2) {
                // Skill 2：八卦寒霜矩阵环（6 枚冰阵环绕落点）
                this.setBossAnim(e, 'cast', 0.5, faceA);
                for (let k = 0; k < 4; k++) {
                  const a = (k / 4) * Math.PI * 2 + faceA;
                  this.spawnHazard(
                    this.playerX + Math.cos(a) * 115,
                    this.playerY + Math.sin(a) * 115,
                    68,
                    0.98,
                    Math.round(e.damage * 0.9),
                    '#38bdf8',
                  );
                }
                e.aiTimer = 2.15;
              } else {
                // Skill 3：聚变主炮齐射后短暂 2.0s 散热开壳窗口（诱导玩家绕背爆发！）
                this.setBossAnim(e, 'cannon', 0.44, faceA);
                for (let k = 0; k < 10; k++) {
                  const a = (k / 10) * Math.PI * 2 + faceA;
                  this.pushProjectile({
                    id: this.nextId++,
                    fromEnemy: true,
                    isBossCore: true,
                    x: e.x,
                    y: e.y,
                    prevX: e.x,
                    prevY: e.y,
                    vx: Math.cos(a) * 215,
                    vy: Math.sin(a) * 215,
                    angle: a,
                    damage: Math.round(e.damage * 0.76),
                    radius: 7.2,
                    color: k % 2 === 0 ? '#38bdf8' : '#fb923c',
                    pierceLeft: 1,
                    hitIds: new Set(),
                    lifeSec: 2.6,
                    knockback: 0,
                    critChance: 0,
                    shape: 'orb',
                  });
                }
                e.overheatTimer = 2.0;
                e.aiTimer = 2.25;
              }
            }
          } else {
            // 终焉试炼 · 终焉双刃机皇（四大皇权双刃战技轮替 + 3阶段双剑剪式劈斩）：
            // Skill 0 皇权十字大劈斩（0.48s 双巨剑后展蓄势 -> 0.36s 绯红+金双层十字巨型弧斩 + 六道绯金剑波）
            // Skill 1 双刃剪式冲斩（红金冲锋走廊 + 巨型绯金弧斩 + 落点 X 形四向帝皇剑波）
            // Skill 2 终焉裁决·星陨十字（X 形 4/5 枚绯金裁决阵 + 绯月冲击波）
            // Skill 3 帝皇星刃·双速绯金剑雨（P2/P3 与旋转绯金光刃交替）
            if (e.aiState === 'chase' && e.aiTimer <= 0) {
              const slot = (e.bossSkillIdx ?? 0) % 5;
              e.bossSkillIdx = slot + 1;
              if (slot === 4) {
                this.triggerBossUltimate(e);
                continue;
              }
              const aimA = Math.atan2(dy, dx);
              if (slot === 0) {
                e.aiState = 'charge';
                e.aiTimer = 0.48;
                e.aimAngle = aimA;
                e.bossDashChainLeft = 0;
                this.setBossAnim(e, 'windup', 0.48, aimA);
              } else if (slot === 1) {
                e.aiState = 'charge';
                e.aiTimer = 0.54;
                e.aimAngle = aimA;
                e.bossDashChainLeft = e.bossPhase === 3 ? 3 : e.bossPhase === 2 ? 2 : 1;
                this.setBossAnim(e, 'windup', 0.54, aimA);
              } else if (slot === 2) {
                this.setBossAnim(e, 'cast', 0.48, aimA);
                const arms = e.bossPhase === 3 ? 5 : 4;
                for (let k = 0; k < arms; k++) {
                  const a = Math.PI * 0.25 + (k / 4) * Math.PI * 2;
                  const distOff = k === 4 ? 0 : 118;
                  this.spawnHazard(
                    this.playerX + Math.cos(a) * distOff,
                    this.playerY + Math.sin(a) * distOff,
                    72,
                    0.9,
                    Math.round(e.damage * 0.92),
                    '#f43f5e',
                  );
                }
                this.pushShockwave({
                  x: e.x,
                  y: e.y,
                  maxRadius: 185,
                  color: '#f43f5e',
                  accentColor: '#fde047',
                  kind: 'crimson_moon',
                  life: 0.46,
                  maxLife: 0.46,
                  rotation: aimA,
                });
                e.aiTimer = 2.2;
              } else if (
                (e.bossPhase ?? 1) >= 2 &&
                !this.rotatingLasers.some((l) => l.sourceEnemyId === e.id) &&
                this.rng() < 0.5
              ) {
                this.setBossAnim(e, 'cast', 0.5, aimA);
                const arms = e.bossPhase === 3 ? 3 : 2;
                this.spawnRotatingLaser(e, arms, 420, 0.9, 3.3, 0.8, Math.round(e.damage * 0.88), '#f43f5e');
                e.aiTimer = 3.2;
              } else {
                this.setBossAnim(e, 'slash', 0.36, aimA);
                const bullets = e.bossPhase === 3 ? 20 : e.bossPhase === 2 ? 16 : 12;
                for (let k = 0; k < bullets; k++) {
                  const a = (k / bullets) * Math.PI * 2 + this.elapsedSec * 1.2;
                  const spd = k % 2 === 0 ? 285 : 225;
                  this.pushProjectile({
                    id: this.nextId++,
                    fromEnemy: true,
                    isBossCore: true,
                    x: e.x,
                    y: e.y,
                    prevX: e.x,
                    prevY: e.y,
                    vx: Math.cos(a) * spd,
                    vy: Math.sin(a) * spd,
                    angle: a,
                    damage: Math.round(e.damage * 0.76),
                    radius: 7.8,
                    color: k % 2 === 0 ? '#fb7185' : '#fbbf24',
                    pierceLeft: 1,
                    hitIds: new Set(),
                    lifeSec: 3.0,
                    knockback: 0,
                    critChance: 0,
                    shape: 'wave',
                  });
                }
                this.pushShockwave({
                  x: e.x,
                  y: e.y,
                  maxRadius: 195,
                  color: '#f43f5e',
                  accentColor: '#fde047',
                  kind: 'flame_vortex',
                  life: 0.46,
                  maxLife: 0.46,
                  rotation: aimA,
                });
                e.aiTimer = 2.25;
              }
            } else if (e.aiState === 'charge') {
              moveSpeed = 8;
              e.aimAngle = Math.atan2(dy, dx);
              e.bossAnimAngle = e.aimAngle;
              if (e.aiTimer <= 0) {
                if ((e.bossDashChainLeft ?? 0) === 0) {
                  // 皇权十字大劈斩释放！双巨剑交错放出绯红+炽金双层巨型弧斩！
                  this.setBossAnim(e, 'slash', 0.38, e.aimAngle);
                  this.pushSlashBurst({
                    x: e.x + Math.cos(e.aimAngle) * 20,
                    y: e.y + Math.sin(e.aimAngle) * 20,
                    angle: e.aimAngle - 0.16,
                    radius: 162,
                    spread: 2.75,
                    color: '#f43f5e',
                    life: 0.38,
                    maxLife: 0.38,
                  });
                  this.pushSlashBurst({
                    x: e.x + Math.cos(e.aimAngle) * 20,
                    y: e.y + Math.sin(e.aimAngle) * 20,
                    angle: e.aimAngle + 0.16,
                    radius: 146,
                    spread: 2.55,
                    color: '#fde047',
                    life: 0.34,
                    maxLife: 0.34,
                  });
                  this.pushShockwave({
                    x: e.x,
                    y: e.y,
                    maxRadius: 185,
                    color: '#f43f5e',
                    accentColor: '#fde047',
                    kind: 'crimson_moon',
                    life: 0.44,
                    maxLife: 0.44,
                    rotation: e.aimAngle,
                  });
                  for (let k = -2; k <= 2; k++) {
                    const a = e.aimAngle + k * 0.24;
                    this.pushProjectile({
                      id: this.nextId++,
                      fromEnemy: true,
                      isBossCore: true,
                      x: e.x,
                      y: e.y,
                      prevX: e.x,
                      prevY: e.y,
                      vx: Math.cos(a) * 300,
                      vy: Math.sin(a) * 300,
                      angle: a,
                      damage: Math.round(e.damage * 0.8),
                      radius: 8,
                      color: k % 2 === 0 ? '#f43f5e' : '#fde047',
                      pierceLeft: 1,
                      hitIds: new Set(),
                      lifeSec: 2.6,
                      knockback: 0,
                      critChance: 0,
                      shape: 'wave',
                    });
                  }
                  const angToP = Math.atan2(dy, dx);
                  const diff = Math.abs(Math.atan2(Math.sin(angToP - e.aimAngle), Math.cos(angToP - e.aimAngle)));
                  if (dist <= 160 && diff <= 1.2) {
                    this.damagePlayer(Math.round(e.damage * 1.05));
                  }
                  this.spawnBurstParticles(e.x + Math.cos(e.aimAngle) * 46, e.y + Math.sin(e.aimAngle) * 46, '#fde047', 16);
                  this.triggerShake(0.22, 6.2);
                  this.onSound?.('boss_atk');
                  e.aiState = 'chase';
                  e.aiTimer = 2.05;
                } else {
                  e.aiState = 'action';
                  e.aiTimer = 0.36;
                  this.setBossAnim(e, 'slash', 0.36, e.aimAngle);
                  this.pushSlashBurst({
                    x: e.x + Math.cos(e.aimAngle) * 24,
                    y: e.y + Math.sin(e.aimAngle) * 24,
                    angle: e.aimAngle,
                    radius: 150,
                    spread: 2.4,
                    color: '#f43f5e',
                    life: 0.32,
                    maxLife: 0.32,
                  });
                }
              }
            } else if (e.aiState === 'action') {
              e.vx = Math.cos(e.aimAngle) * e.speed * 4.2;
              e.vy = Math.sin(e.aimAngle) * e.speed * 4.2;
              if (e.aiTimer <= 0) {
                for (let k = 0; k < 4; k++) {
                  const a = e.aimAngle + Math.PI * 0.25 + (k * Math.PI) / 2;
                  this.pushProjectile({
                    id: this.nextId++,
                    fromEnemy: true,
                    isBossCore: true,
                    x: e.x,
                    y: e.y,
                    prevX: e.x,
                    prevY: e.y,
                    vx: Math.cos(a) * 290,
                    vy: Math.sin(a) * 290,
                    angle: a,
                    damage: Math.round(e.damage * 0.78),
                    radius: 8,
                    color: k % 2 === 0 ? '#f43f5e' : '#fde047',
                    pierceLeft: 1,
                    hitIds: new Set(),
                    lifeSec: 2.5,
                    knockback: 0,
                    critChance: 0,
                    shape: 'wave',
                  });
                }
                this.emitRing(e.x, e.y, '#fbbf24', 105);
                const left = (e.bossDashChainLeft ?? 1) - 1;
                if (left > 0) {
                  e.bossDashChainLeft = left;
                  e.aiState = 'charge';
                  e.aiTimer = 0.42;
                  e.aimAngle = Math.atan2(dy, dx);
                  this.setBossAnim(e, 'windup', 0.42, e.aimAngle);
                } else {
                  e.aiState = 'chase';
                  e.aiTimer = 2.15;
                }
              }
            }
          }
        }
      }

      if (e.aiState !== 'action') {
        if (e.isBoss && e.aiState === 'chase') {
          // 首领智能走位：彻底杜绝冲到主角脚心 (dist=0) 原地重叠卡死/抖动！
          // - 远程/法术首领（九尾炎灵狐、零号机械猫神）：保持 155~245px 优雅绕圈走位施法
          // - 近战/居合首领（竹林影武者、终焉双刃机皇）：贴近至剑距后侧移游走，蓄力冲斩（action）时全速穿斩！
          const orbitDir = (Math.floor(this.elapsedSec * 0.35 + e.id) % 2 === 0 ? 1 : -1);
          const perpX = -ny * orbitDir;
          const perpY = nx * orbitDir;
          const isRangedBoss =
            e.kind === 'boss_fox' ||
            e.kind === 'boss_catgod' ||
            e.kind === 'boss_spider' ||
            e.kind === 'boss_astrolabe' ||
            e.kind === 'boss_xuanwu';
          const frenzyMult = e.kind === 'boss_zhulong' && (e.bossFrenzyTimer ?? 0) > 0 ? 1.32 : 1;
          // 烛龙若有日月星珠在场，主动游向星珠抢吞！
          const zhulongOrb =
            e.kind === 'boss_zhulong'
              ? this.enemies.find((en) => en.bossNodeKind === 'sun_orb' && en.hp > 0)
              : undefined;
          if (zhulongOrb) {
            const odx = zhulongOrb.x - e.x;
            const ody = zhulongOrb.y - e.y;
            const od = Math.hypot(odx, ody) || 1;
            e.vx = (odx / od) * moveSpeed * 1.15 * frenzyMult;
            e.vy = (ody / od) * moveSpeed * 1.15 * frenzyMult;
          } else {
            const minBand = isRangedBoss ? 155 : e.radius + 32;
            const idealBand = isRangedBoss ? 245 : e.radius + 68;
            if (dist < minBand) {
              e.vx = (-nx * 0.48 + perpX * 0.88) * moveSpeed * frenzyMult;
              e.vy = (-ny * 0.48 + perpY * 0.88) * moveSpeed * frenzyMult;
            } else if (dist < idealBand) {
              e.vx = (nx * 0.16 + perpX * 0.94) * moveSpeed * frenzyMult;
              e.vy = (ny * 0.16 + perpY * 0.94) * moveSpeed * frenzyMult;
            } else {
              e.vx = (nx * 0.92 + perpX * 0.25) * moveSpeed * frenzyMult;
              e.vy = (ny * 0.92 + perpY * 0.25) * moveSpeed * frenzyMult;
            }
          }
        } else {
          e.vx = nx * moveSpeed;
          e.vy = ny * moveSpeed;
        }
      }

      // 叠加击退衰减
      e.x = Math.max(24, Math.min(this.arenaW - 24, e.x + (e.vx + e.knockVx) * dt));
      e.y = Math.max(24, Math.min(this.arenaH - 24, e.y + (e.vy + e.knockVy) * dt));
      if (e.kind === 'boss_zhulong') {
        this.updateBossSegments(e, dt);
      }
      e.knockVx *= Math.pow(0.004, dt);
      e.knockVy *= Math.pow(0.004, dt);

      // 步态相位随速度自然推进
      const actualSpd = Math.hypot(e.vx, e.vy);
      e.walkPhase += (4 + actualSpd * 0.085) * dt;

      // 接触玩家扣血
      if (Math.hypot(this.playerX - e.x, this.playerY - e.y) < e.radius + 14) {
        this.damagePlayer(e.damage);
      }
    }

    // 简单软分离，避免怪群重叠成一坨
    for (let i = 0; i < this.enemies.length; i++) {
      const a = this.enemies[i];
      for (let j = i + 1; j < this.enemies.length; j++) {
        const b = this.enemies[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const minDist = a.radius + b.radius;
        const d2 = dx * dx + dy * dy;
        if (d2 > 0.01 && d2 < minDist * minDist) {
          const d = Math.sqrt(d2);
          const push = (minDist - d) * 0.35;
          const px = (dx / d) * push;
          const py = (dy / d) * push;
          a.x -= px;
          a.y -= py;
          b.x += px;
          b.y += py;
        }
      }
    }
  }

  /**
   * 5 大独立小 Boss 级精英战将完整 AI（双招轮替 + 3 阶段专属动作 + 智能绕圈拉扯走位，绝不贴脸重叠卡死！）
   * 返回 true 表示当前帧已由独立战将 AI 全权接管（跳过底层小兵行为模板）
   */
  private updateEliteAffixSkill(
    e: EnemyEntity,
    dt: number,
    dx: number,
    dy: number,
    dist: number,
    nx: number,
    ny: number,
    moveSpeed: number,
  ): boolean {
    const affix = e.eliteAffix;
    if (!affix) return false;

    const applyEliteOrbitMove = (isRanged: boolean) => {
      const orbitDir = Math.floor(this.elapsedSec * 0.42 + e.id) % 2 === 0 ? 1 : -1;
      const perpX = -ny * orbitDir;
      const perpY = nx * orbitDir;
      const minBand = isRanged ? 145 : e.radius + 26;
      const idealBand = isRanged ? 225 : e.radius + 60;
      if (dist < minBand) {
        e.vx = (-nx * 0.45 + perpX * 0.88) * moveSpeed;
        e.vy = (-ny * 0.45 + perpY * 0.88) * moveSpeed;
      } else if (dist < idealBand) {
        e.vx = (nx * 0.18 + perpX * 0.94) * moveSpeed;
        e.vy = (ny * 0.18 + perpY * 0.94) * moveSpeed;
      } else {
        e.vx = (nx * 0.92 + perpX * 0.25) * moveSpeed;
        e.vy = (ny * 0.92 + perpY * 0.25) * moveSpeed;
      }
    };

    // ---------------- 1. berserk：绯刃狂将（狂刃二连穿斩 / 绯月旋风大劈斩） ----------------
    if (affix === 'berserk') {
      if (e.aiState === 'charge') {
        e.vx = 0;
        e.vy = 0;
        e.aiTimer -= dt;
        e.aimAngle = Math.atan2(dy, dx);
        e.bossAnimAngle = e.aimAngle;
        if (e.aiTimer <= 0) {
          if (e.eliteChargeSkill === 'secondary') {
            // Skill B：绯月旋风大劈斩（136px 绯金大弧斩 + 绯月冲击波 + 5 向剑气扇）
            this.setBossAnim(e, 'slash', 0.34, e.aimAngle);
            this.pushSlashBurst({
              x: e.x + Math.cos(e.aimAngle) * 16,
              y: e.y + Math.sin(e.aimAngle) * 16,
              angle: e.aimAngle,
              radius: 136,
              spread: 2.85,
              color: '#f43f5e',
              life: 0.34,
              maxLife: 0.34,
            });
            this.pushShockwave({
              x: e.x,
              y: e.y,
              maxRadius: 145,
              color: '#f43f5e',
              accentColor: '#fde047',
              kind: 'crimson_moon',
              life: 0.4,
              maxLife: 0.4,
              rotation: e.aimAngle,
            });
            for (let k = -2; k <= 2; k++) {
              const a = e.aimAngle + k * 0.24;
              this.pushProjectile({
                id: this.nextId++,
                fromEnemy: true,
                x: e.x,
                y: e.y,
                prevX: e.x,
                prevY: e.y,
                vx: Math.cos(a) * 280,
                vy: Math.sin(a) * 280,
                angle: a,
                damage: Math.round(e.damage * 0.78),
                radius: 7.2,
                color: k % 2 === 0 ? '#f43f5e' : '#fde047',
                pierceLeft: 1,
                hitIds: new Set(),
                lifeSec: 2.3,
                knockback: 0,
                critChance: 0,
                shape: 'wave',
              });
            }
            const angToP = Math.atan2(dy, dx);
            const diff = Math.abs(Math.atan2(Math.sin(angToP - e.aimAngle), Math.cos(angToP - e.aimAngle)));
            if (dist <= 134 && diff <= 1.2) {
              this.damagePlayer(Math.round(e.damage * 1.05));
            }
            this.triggerShake(0.16, 4.5);
            e.aiState = 'chase';
            e.eliteSkillTimer = 3.2;
          } else {
            // Skill A：狂刃二连穿斩冲刺！
            e.aiState = 'action';
            e.aiTimer = 0.34;
            this.setBossAnim(e, 'slash', 0.34, e.aimAngle);
            this.pushSlashBurst({
              x: e.x + Math.cos(e.aimAngle) * 18,
              y: e.y + Math.sin(e.aimAngle) * 18,
              angle: e.aimAngle,
              radius: 122,
              spread: 2.1,
              color: '#f43f5e',
              life: 0.28,
              maxLife: 0.28,
            });
          }
        }
        return true;
      }
      if (e.aiState === 'action') {
        e.aiTimer -= dt;
        e.vx = Math.cos(e.aimAngle) * e.speed * 3.9;
        e.vy = Math.sin(e.aimAngle) * e.speed * 3.9;
        if (e.aiTimer <= 0) {
          this.emitRing(e.x, e.y, '#f43f5e', 78);
          for (const side of [-1, 1]) {
            const pa = e.aimAngle + side * (Math.PI * 0.5);
            this.pushProjectile({
              id: this.nextId++,
              fromEnemy: true,
              x: e.x,
              y: e.y,
              prevX: e.x,
              prevY: e.y,
              vx: Math.cos(pa) * 245,
              vy: Math.sin(pa) * 245,
              angle: pa,
              damage: Math.round(e.damage * 0.68),
              radius: 6.8,
              color: '#fb7185',
              pierceLeft: 1,
              hitIds: new Set(),
              lifeSec: 1.9,
              knockback: 0,
              critChance: 0,
              shape: 'wave',
            });
          }
          e.eliteDashChainLeft = (e.eliteDashChainLeft ?? 1) - 1;
          if (e.eliteDashChainLeft > 0) {
            e.aiState = 'charge';
            e.eliteChargeSkill = 'primary';
            e.aiTimer = 0.42;
            e.aimAngle = Math.atan2(dy, dx);
            this.setBossAnim(e, 'windup', 0.42, e.aimAngle);
          } else {
            e.aiState = 'chase';
            e.eliteSkillTimer = 3.5;
          }
        }
        return true;
      }
      e.eliteSkillTimer = (e.eliteSkillTimer ?? 1.8) - dt;
      if (e.eliteSkillTimer <= 0 && dist < 440) {
        const slot = (e.bossSkillIdx ?? 0) % 2;
        e.bossSkillIdx = slot + 1;
        e.aimAngle = Math.atan2(dy, dx);
        e.aiState = 'charge';
        if (slot === 0) {
          e.eliteChargeSkill = 'primary';
          e.eliteDashChainLeft = 2;
          e.aiTimer = 0.48;
          this.setBossAnim(e, 'windup', 0.48, e.aimAngle);
        } else {
          e.eliteChargeSkill = 'secondary';
          e.eliteDashChainLeft = 0;
          e.aiTimer = 0.44;
          this.setBossAnim(e, 'windup', 0.44, e.aimAngle);
        }
        return true;
      }
      applyEliteOrbitMove(false);
      return true;
    }

    // ---------------- 2. frost_nova：霜冠冰姬（极寒十向星爆 / 寒晶冰棱齐射+冰环封锁） ----------------
    if (affix === 'frost_nova') {
      if (e.aiState === 'charge') {
        e.vx = 0;
        e.vy = 0;
        e.aiTimer -= dt;
        e.aimAngle = Math.atan2(dy, dx);
        if (e.aiTimer <= 0) {
          this.setBossAnim(e, 'cast', 0.4, e.aimAngle);
          if (e.eliteChargeSkill === 'secondary') {
            // Skill B：5 道极寒冰棱扇射 + 玩家两侧 2 座寒晶冰环陷阱！
            for (let k = -2; k <= 2; k++) {
              const a = e.aimAngle + k * 0.2;
              this.pushProjectile({
                id: this.nextId++,
                fromEnemy: true,
                chillsPlayer: true,
                x: e.x,
                y: e.y,
                prevX: e.x,
                prevY: e.y,
                vx: Math.cos(a) * 285,
                vy: Math.sin(a) * 285,
                angle: a,
                damage: Math.round(e.damage * 0.74),
                radius: 7.2,
                color: '#67e8f9',
                pierceLeft: 1,
                hitIds: new Set(),
                lifeSec: 2.6,
                knockback: 0,
                critChance: 0,
                shape: 'bolt',
              });
            }
            for (const side of [-1, 1]) {
              const fa = e.aimAngle + side * 1.1;
              this.spawnHazard(
                this.playerX + Math.cos(fa) * 84,
                this.playerY + Math.sin(fa) * 84,
                64,
                0.92,
                Math.round(e.damage * 0.82),
                '#38bdf8',
              );
            }
            this.pushShockwave({
              x: e.x,
              y: e.y,
              maxRadius: 130,
              color: '#67e8f9',
              accentColor: '#ffffff',
              kind: 'frost_star',
              life: 0.38,
              maxLife: 0.38,
              rotation: e.aimAngle,
            });
            e.eliteSkillTimer = 3.5;
          } else {
            // Skill A：极寒十向星爆！
            for (let k = 0; k < 10; k++) {
              const a = (k / 10) * Math.PI * 2 + this.elapsedSec;
              this.pushProjectile({
                id: this.nextId++,
                fromEnemy: true,
                chillsPlayer: true,
                x: e.x,
                y: e.y,
                prevX: e.x,
                prevY: e.y,
                vx: Math.cos(a) * 240,
                vy: Math.sin(a) * 240,
                angle: a,
                damage: Math.round(e.damage * 0.72),
                radius: 6.8,
                color: k % 2 === 0 ? '#38bdf8' : '#e0f2fe',
                pierceLeft: 1,
                hitIds: new Set(),
                lifeSec: 2.7,
                knockback: 0,
                critChance: 0,
                shape: 'bolt',
              });
            }
            this.pushShockwave({
              x: e.x,
              y: e.y,
              maxRadius: 148,
              color: '#38bdf8',
              accentColor: '#e0f2fe',
              kind: 'frost_star',
              life: 0.42,
              maxLife: 0.42,
              rotation: 0,
            });
            e.eliteSkillTimer = 3.8;
          }
          e.aiState = 'chase';
        }
        return true;
      }
      e.eliteSkillTimer = (e.eliteSkillTimer ?? 1.8) - dt;
      if (e.eliteSkillTimer <= 0) {
        const slot = (e.bossSkillIdx ?? 0) % 2;
        e.bossSkillIdx = slot + 1;
        e.aimAngle = Math.atan2(dy, dx);
        e.aiState = 'charge';
        e.eliteChargeSkill = slot === 0 ? 'primary' : 'secondary';
        e.aiTimer = 0.42;
        this.setBossAnim(e, 'windup', 0.42, e.aimAngle);
        return true;
      }
      applyEliteOrbitMove(true);
      return true;
    }

    // ---------------- 3. inferno：炎狱战巫（业火三连炎柱 / 炽炎火轮横扫弹幕） ----------------
    if (affix === 'inferno') {
      if (e.aiState === 'charge') {
        e.vx = 0;
        e.vy = 0;
        e.aiTimer -= dt;
        e.aimAngle = Math.atan2(dy, dx);
        if (e.aiTimer <= 0) {
          this.setBossAnim(e, 'cast', 0.42, e.aimAngle);
          if (e.eliteChargeSkill === 'secondary') {
            // Skill B：炽炎火轮横扫 + 8 枚双速炽金火球！
            this.pushSlashBurst({
              x: e.x + Math.cos(e.aimAngle) * 16,
              y: e.y + Math.sin(e.aimAngle) * 16,
              angle: e.aimAngle,
              radius: 128,
              spread: 2.55,
              color: '#fb923c',
              life: 0.34,
              maxLife: 0.34,
            });
            for (let k = 0; k < 8; k++) {
              const a = (k / 8) * Math.PI * 2 + e.aimAngle;
              const spd = k % 2 === 0 ? 265 : 205;
              this.pushProjectile({
                id: this.nextId++,
                fromEnemy: true,
                x: e.x,
                y: e.y,
                prevX: e.x,
                prevY: e.y,
                vx: Math.cos(a) * spd,
                vy: Math.sin(a) * spd,
                angle: a,
                damage: Math.round(e.damage * 0.74),
                radius: 7.4,
                color: k % 2 === 0 ? '#fde047' : '#fb923c',
                pierceLeft: 1,
                hitIds: new Set(),
                lifeSec: 2.6,
                knockback: 0,
                critChance: 0,
              });
            }
            this.pushShockwave({
              x: e.x,
              y: e.y,
              maxRadius: 150,
              color: '#fb923c',
              accentColor: '#fde047',
              kind: 'flame_vortex',
              life: 0.42,
              maxLife: 0.42,
              rotation: e.aimAngle,
            });
            e.eliteSkillTimer = 3.6;
          } else {
            // Skill A：业火三连炎柱！
            for (let k = 0; k < 3; k++) {
              const ang = (k / 3) * Math.PI * 2 + this.rng();
              const off = k === 0 ? 0 : 94;
              this.spawnHazard(
                this.playerX + Math.cos(ang) * off,
                this.playerY + Math.sin(ang) * off,
                68,
                0.95,
                Math.round(e.damage * 0.88),
                '#fb923c',
              );
            }
            this.pushShockwave({
              x: e.x,
              y: e.y,
              maxRadius: 145,
              color: '#fb923c',
              accentColor: '#fde047',
              kind: 'flame_vortex',
              life: 0.4,
              maxLife: 0.4,
              rotation: 0,
            });
            e.eliteSkillTimer = 4.0;
          }
          e.aiState = 'chase';
        }
        return true;
      }
      e.eliteSkillTimer = (e.eliteSkillTimer ?? 1.8) - dt;
      if (e.eliteSkillTimer <= 0) {
        const slot = (e.bossSkillIdx ?? 0) % 2;
        e.bossSkillIdx = slot + 1;
        e.aimAngle = Math.atan2(dy, dx);
        e.aiState = 'charge';
        e.eliteChargeSkill = slot === 0 ? 'primary' : 'secondary';
        e.aiTimer = 0.42;
        this.setBossAnim(e, 'windup', 0.42, e.aimAngle);
        return true;
      }
      applyEliteOrbitMove(true);
      return true;
    }

    // ---------------- 4. storm_caller：雷穹电磁尊（双臂雷域旋光 / 双炮高压雷枪齐射） ----------------
    if (affix === 'storm_caller') {
      if (e.aiState === 'charge') {
        e.vx = 0;
        e.vy = 0;
        e.aiTimer -= dt;
        e.aimAngle = Math.atan2(dy, dx);
        if (e.aiTimer <= 0) {
          if (e.eliteChargeSkill === 'secondary') {
            // Skill B：双浮游电炮无人机高压雷枪齐射！
            this.setBossAnim(e, 'cannon', 0.36, e.aimAngle);
            for (const side of [-1, 1]) {
              const gx = e.x + side * 32;
              const gy = e.y + 4;
              const ga = Math.atan2(this.playerY - gy, this.playerX - gx);
              this.pushBeam({
                x1: gx,
                y1: gy,
                x2: gx + Math.cos(ga) * 120,
                y2: gy + Math.sin(ga) * 120,
                color: '#38bdf8',
                coreColor: '#fef08a',
                width: 5.5,
                life: 0.2,
                maxLife: 0.2,
              });
              for (let j = -1; j <= 1; j++) {
                const a = ga + j * 0.16;
                this.pushProjectile({
                  id: this.nextId++,
                  fromEnemy: true,
                  x: gx,
                  y: gy,
                  prevX: gx,
                  prevY: gy,
                  vx: Math.cos(a) * 320,
                  vy: Math.sin(a) * 320,
                  angle: a,
                  damage: Math.round(e.damage * 0.74),
                  radius: 7,
                  color: j === 0 ? '#fde047' : '#38bdf8',
                  pierceLeft: 1,
                  hitIds: new Set(),
                  lifeSec: 2.6,
                  knockback: 0,
                  critChance: 0,
                  shape: 'beam',
                });
              }
            }
            this.pushShockwave({
              x: e.x,
              y: e.y,
              maxRadius: 145,
              color: '#fde047',
              accentColor: '#38bdf8',
              kind: 'emp_blast',
              life: 0.4,
              maxLife: 0.4,
              rotation: e.aimAngle,
            });
            e.eliteSkillTimer = 3.8;
          } else {
            // Skill A：双臂雷域旋光！
            this.setBossAnim(e, 'cast', 0.44, e.aimAngle);
            if (!this.rotatingLasers.some((l) => l.sourceEnemyId === e.id)) {
              this.spawnRotatingLaser(e, 2, 300, 0.78, 2.4, 0.82, Math.round(e.damage * 0.78), '#fde047');
            }
            this.pushShockwave({
              x: e.x,
              y: e.y,
              maxRadius: 138,
              color: '#fde047',
              accentColor: '#67e8f9',
              kind: 'emp_blast',
              life: 0.38,
              maxLife: 0.38,
              rotation: 0,
            });
            e.eliteSkillTimer = 4.6;
          }
          e.aiState = 'chase';
        }
        return true;
      }
      e.eliteSkillTimer = (e.eliteSkillTimer ?? 1.8) - dt;
      if (e.eliteSkillTimer <= 0) {
        const slot = (e.bossSkillIdx ?? 0) % 2;
        e.bossSkillIdx = slot + 1;
        e.aimAngle = Math.atan2(dy, dx);
        e.aiState = 'charge';
        e.eliteChargeSkill = slot === 0 ? 'primary' : 'secondary';
        e.aiTimer = 0.42;
        this.setBossAnim(e, 'windup', 0.42, e.aimAngle);
        return true;
      }
      applyEliteOrbitMove(true);
      return true;
    }

    // ---------------- 5. vanguard：紫晶重装骑将（紫晶护盾战意脉冲 / 重锤碎地三连震击） ----------------
    if (affix === 'vanguard') {
      if (e.aiState === 'charge') {
        e.vx = 0;
        e.vy = 0;
        e.aiTimer -= dt;
        e.aimAngle = Math.atan2(dy, dx);
        if (e.aiTimer <= 0) {
          // Skill B：重锤碎地三连震击（140px 紫金重砸弧 + 直线 3 道碎地震波印！）
          this.setBossAnim(e, 'slash', 0.36, e.aimAngle);
          this.pushSlashBurst({
            x: e.x + Math.cos(e.aimAngle) * 18,
            y: e.y + Math.sin(e.aimAngle) * 18,
            angle: e.aimAngle,
            radius: 140,
            spread: 2.5,
            color: '#c084fc',
            life: 0.34,
            maxLife: 0.34,
          });
          this.pushShockwave({
            x: e.x,
            y: e.y,
            maxRadius: 158,
            color: '#c084fc',
            accentColor: '#fde047',
            kind: 'emp_blast',
            life: 0.42,
            maxLife: 0.42,
            rotation: e.aimAngle,
          });
          for (let step = 1; step <= 3; step++) {
            const hx = Math.max(80, Math.min(this.arenaW - 80, e.x + Math.cos(e.aimAngle) * (step * 78)));
            const hy = Math.max(80, Math.min(this.arenaH - 80, e.y + Math.sin(e.aimAngle) * (step * 78)));
            this.spawnHazard(hx, hy, 58, 0.72 + step * 0.14, Math.round(e.damage * 0.86), '#c084fc');
          }
          const angToP = Math.atan2(dy, dx);
          const diff = Math.abs(Math.atan2(Math.sin(angToP - e.aimAngle), Math.cos(angToP - e.aimAngle)));
          if (dist <= 136 && diff <= 1.15) {
            this.damagePlayer(Math.round(e.damage * 1.05));
          }
          this.triggerShake(0.2, 5.4);
          e.aiState = 'chase';
          e.eliteSkillTimer = 4.2;
        }
        return true;
      }
      e.eliteSkillTimer = (e.eliteSkillTimer ?? 1.8) - dt;
      if (e.eliteSkillTimer <= 0) {
        const slot = (e.bossSkillIdx ?? 0) % 2;
        e.bossSkillIdx = slot + 1;
        e.aimAngle = Math.atan2(dy, dx);
        if (slot === 0) {
          // Skill A：即时展开 50% 减伤紫晶壁垒护盾 + 190px 战意脉冲 + 6 向护卫光刃（100% 兼容单测即时开盾！）
          e.eliteSkillTimer = 4.5;
          e.shieldTimer = 3.2;
          this.setBossAnim(e, 'cast', 0.42, e.aimAngle);
          this.pushShockwave({
            x: e.x,
            y: e.y,
            maxRadius: 190,
            color: '#c084fc',
            accentColor: '#fde047',
            kind: 'plasma',
            life: 0.44,
            maxLife: 0.44,
            rotation: 0,
          });
          for (let k = 0; k < 6; k++) {
            const a = (k / 6) * Math.PI * 2 + this.elapsedSec;
            this.pushProjectile({
              id: this.nextId++,
              fromEnemy: true,
              x: e.x,
              y: e.y,
              prevX: e.x,
              prevY: e.y,
              vx: Math.cos(a) * 235,
              vy: Math.sin(a) * 235,
              angle: a,
              damage: Math.round(e.damage * 0.72),
              radius: 7,
              color: k % 2 === 0 ? '#c084fc' : '#fde047',
              pierceLeft: 1,
              hitIds: new Set(),
              lifeSec: 2.3,
              knockback: 0,
              critChance: 0,
              shape: 'wave',
            });
          }
        } else {
          // Skill B：重锤碎地蓄力前摇！
          e.aiState = 'charge';
          e.eliteChargeSkill = 'secondary';
          e.aiTimer = 0.48;
          this.setBossAnim(e, 'windup', 0.48, e.aimAngle);
        }
        return true;
      }
      applyEliteOrbitMove(false);
      return true;
    }

    // ---------------- 6. star_jelly：蓬莱星母（蓝潮引力牵引星爆 / 紫汐斥力十向流光泡） ----------------
    if (affix === 'star_jelly') {
      if (e.gravityPulseTimer && e.gravityPulseTimer > 0 && dist > 56 && dist < 310) {
        const pullDir = e.gravityPulseMode === 'push' ? 1 : -1;
        this.playerX = Math.max(24, Math.min(this.arenaW - 24, this.playerX + nx * pullDir * 64 * dt));
        this.playerY = Math.max(24, Math.min(this.arenaH - 24, this.playerY + ny * pullDir * 64 * dt));
      }
      if (e.aiState === 'charge') {
        e.vx = 0;
        e.vy = 0;
        e.aiTimer -= dt;
        e.aimAngle = Math.atan2(dy, dx);
        if (e.aiTimer <= 0) {
          this.setBossAnim(e, 'cast', 0.44, e.aimAngle);
          if (e.eliteChargeSkill === 'secondary') {
            // Skill B：紫汐斥力脉冲 + 10 向青紫流光泡
            e.gravityPulseTimer = 0.35;
            e.gravityPulseMode = 'push';
            for (let k = 0; k < 10; k++) {
              const a = (k / 10) * Math.PI * 2 + e.aimAngle;
              this.pushProjectile({
                id: this.nextId++,
                fromEnemy: true,
                x: e.x,
                y: e.y,
                prevX: e.x,
                prevY: e.y,
                vx: Math.cos(a) * 215,
                vy: Math.sin(a) * 215,
                angle: a,
                damage: Math.round(e.damage * 0.72),
                radius: 7.4,
                color: k % 2 === 0 ? '#38bdf8' : '#c084fc',
                pierceLeft: 1,
                hitIds: new Set(),
                lifeSec: 2.6,
                knockback: 0,
                critChance: 0,
                shape: 'orb',
              });
            }
            this.pushShockwave({
              x: e.x,
              y: e.y,
              maxRadius: 150,
              color: '#c084fc',
              accentColor: '#38bdf8',
              kind: 'plasma',
              life: 0.42,
              maxLife: 0.42,
              rotation: 0,
            });
          } else {
            // Skill A：蓝潮温和内吸 + 中心延时星爆环
            e.gravityPulseTimer = 0.78;
            e.gravityPulseMode = 'pull';
            this.spawnHazard(e.x, e.y, 118, 1.05, Math.round(e.damage * 0.92), '#38bdf8');
            this.emitRing(e.x, e.y, '#38bdf8', 165);
          }
          e.aiState = 'chase';
          e.eliteSkillTimer = 3.2;
        }
        return true;
      }
      e.eliteSkillTimer = (e.eliteSkillTimer ?? 1.7) - dt;
      if (e.eliteSkillTimer <= 0 && dist < 440) {
        const slot = (e.bossSkillIdx ?? 0) % 2;
        e.bossSkillIdx = slot + 1;
        e.aiState = 'charge';
        e.eliteChargeSkill = slot === 0 ? 'primary' : 'secondary';
        e.aiTimer = 0.48;
        e.aimAngle = Math.atan2(dy, dx);
        this.setBossAnim(e, 'windup', 0.48, e.aimAngle);
        return true;
      }
      applyEliteOrbitMove(true);
      return true;
    }

    // ---------------- 7. neon_musician：霓虹乐伎（金弦护佑连线 / 琵琶五向音波弧） ----------------
    if (affix === 'neon_musician') {
      // 实时维护存活的护佑连线列表
      if (e.healerLinkTargetIds && e.healerLinkTargetIds.length > 0) {
        e.healerLinkTargetIds = e.healerLinkTargetIds.filter((tid) =>
          this.enemies.some((ally) => ally.id === tid && ally.hp > 0 && (ally.healerBuffTimer ?? 0) > 0),
        );
      }
      if (e.aiState === 'charge') {
        e.vx = 0;
        e.vy = 0;
        e.aiTimer -= dt;
        e.aimAngle = Math.atan2(dy, dx);
        if (e.aiTimer <= 0) {
          this.setBossAnim(e, 'cast', 0.42, e.aimAngle);
          if (e.eliteChargeSkill === 'secondary') {
            // Skill B：霓虹琵琶五向穿透音波弧
            for (let k = -2; k <= 2; k++) {
              const a = e.aimAngle + k * 0.22;
              this.pushProjectile({
                id: this.nextId++,
                fromEnemy: true,
                x: e.x,
                y: e.y,
                prevX: e.x,
                prevY: e.y,
                vx: Math.cos(a) * 260,
                vy: Math.sin(a) * 260,
                angle: a,
                damage: Math.round(e.damage * 0.74),
                radius: 7.5,
                color: k % 2 === 0 ? '#fbbf24' : '#34d399',
                pierceLeft: 1,
                hitIds: new Set(),
                lifeSec: 2.5,
                knockback: 0,
                critChance: 0,
                shape: 'wave',
              });
            }
            this.emitRing(e.x, e.y, '#fbbf24', 115);
          } else {
            // Skill A：金弦护佑连线（向至多 3 名附近非首领友军提供 3.2s 护盾减伤 + 持续回血，绝不给 Boss 奶血！）
            const allies = this.enemies
              .filter(
                (ally) =>
                  ally.id !== e.id &&
                  ally.hp > 0 &&
                  !ally.isBoss &&
                  !ally.bossNodeKind &&
                  Math.hypot(ally.x - e.x, ally.y - e.y) <= 340,
              )
              .sort((a, b) => Math.hypot(a.x - e.x, a.y - e.y) - Math.hypot(b.x - e.x, b.y - e.y))
              .slice(0, 3);
            e.healerLinkTargetIds = allies.map((a) => a.id);
            for (const ally of allies) {
              ally.healerBuffTimer = 3.2;
              this.emitRing(ally.x, ally.y, '#34d399', 48);
            }
            // 若无友军则给自己加 2.4s 音律护盾并发 6 枚护身音符弹
            if (allies.length === 0) {
              e.shieldTimer = Math.max(e.shieldTimer ?? 0, 2.4);
              for (let k = 0; k < 6; k++) {
                const a = (k / 6) * Math.PI * 2 + e.aimAngle;
                this.pushProjectile({
                  id: this.nextId++,
                  fromEnemy: true,
                  x: e.x,
                  y: e.y,
                  prevX: e.x,
                  prevY: e.y,
                  vx: Math.cos(a) * 215,
                  vy: Math.sin(a) * 215,
                  angle: a,
                  damage: Math.round(e.damage * 0.68),
                  radius: 6.8,
                  color: '#34d399',
                  pierceLeft: 1,
                  hitIds: new Set(),
                  lifeSec: 2.3,
                  knockback: 0,
                  critChance: 0,
                  shape: 'orb',
                });
              }
            }
            this.pushShockwave({
              x: e.x,
              y: e.y,
              maxRadius: 140,
              color: '#fbbf24',
              accentColor: '#34d399',
              kind: 'plasma',
              life: 0.4,
              maxLife: 0.4,
              rotation: 0,
            });
          }
          e.aiState = 'chase';
          e.eliteSkillTimer = 3.35;
        }
        return true;
      }
      e.eliteSkillTimer = (e.eliteSkillTimer ?? 1.65) - dt;
      if (e.eliteSkillTimer <= 0 && dist < 460) {
        const slot = (e.bossSkillIdx ?? 0) % 2;
        e.bossSkillIdx = slot + 1;
        e.aiState = 'charge';
        e.eliteChargeSkill = slot === 0 ? 'primary' : 'secondary';
        e.aiTimer = 0.44;
        e.aimAngle = Math.atan2(dy, dx);
        this.setBossAnim(e, 'windup', 0.44, e.aimAngle);
        return true;
      }
      applyEliteOrbitMove(true);
      return true;
    }

    // ---------------- 8. mohist_box：墨家千机匣（翻翼召唤脉冲机关鸟 / 八方鲁班箭阵） ----------------
    if (affix === 'mohist_box') {
      if (e.aiState === 'charge') {
        e.vx = 0;
        e.vy = 0;
        e.aiTimer -= dt;
        e.aimAngle = Math.atan2(dy, dx);
        if (e.aiTimer <= 0) {
          this.setBossAnim(e, 'cast', 0.48, e.aimAngle);
          if (e.eliteChargeSkill === 'secondary') {
            // Skill B：八方鲁班箭阵
            for (let k = 0; k < 8; k++) {
              const a = (k / 8) * Math.PI * 2 + e.aimAngle;
              this.pushProjectile({
                id: this.nextId++,
                fromEnemy: true,
                x: e.x,
                y: e.y,
                prevX: e.x,
                prevY: e.y,
                vx: Math.cos(a) * 265,
                vy: Math.sin(a) * 265,
                angle: a,
                damage: Math.round(e.damage * 0.74),
                radius: 6.5,
                color: k % 2 === 0 ? '#f59e0b' : '#34d399',
                pierceLeft: 1,
                hitIds: new Set(),
                lifeSec: 2.5,
                knockback: 0,
                critChance: 0,
                shape: 'bolt',
              });
            }
            this.emitRing(e.x, e.y, '#f59e0b', 115);
          } else {
            // Skill A：四翼翻开召唤 3 只脉冲机关鸟（全部击破立刻引发魔方过载破防！）
            const existingBirds = this.enemies.filter((en) => en.bossNodeKind === 'mech_bird' && en.bossNodeOwnerId === e.id).length;
            if (existingBirds < 3) {
              for (let k = 0; k < 3; k++) {
                const a = (k / 3) * Math.PI * 2 + e.aimAngle;
                const bx = Math.max(40, Math.min(this.arenaW - 40, e.x + Math.cos(a) * 58));
                const by = Math.max(40, Math.min(this.arenaH - 40, e.y + Math.sin(a) * 58));
                const bird = this.spawnEnemyAt('bat', bx, by, false);
                bird.bossNodeKind = 'mech_bird';
                bird.bossNodeOwnerId = e.id;
                bird.isSummonedMinion = true;
                bird.maxHp = Math.max(45, Math.round(e.maxHp * 0.05));
                bird.hp = bird.maxHp;
                bird.speed = 185;
                bird.damage = Math.round(e.damage * 0.65);
                bird.radius = 14;
                bird.bossNodeMaxTimer = 5.5;
                bird.bossNodeTimer = 5.5;
              }
            }
            this.pushShockwave({
              x: e.x,
              y: e.y,
              maxRadius: 135,
              color: '#f59e0b',
              accentColor: '#34d399',
              kind: 'plasma',
              life: 0.4,
              maxLife: 0.4,
              rotation: 0,
            });
          }
          e.aiState = 'chase';
          e.eliteSkillTimer = 3.4;
        }
        return true;
      }
      e.eliteSkillTimer = (e.eliteSkillTimer ?? 1.6) - dt;
      if (e.eliteSkillTimer <= 0 && dist < 450) {
        const slot = (e.bossSkillIdx ?? 0) % 2;
        e.bossSkillIdx = slot + 1;
        e.aiState = 'charge';
        e.eliteChargeSkill = slot === 0 ? 'primary' : 'secondary';
        e.aiTimer = 0.52;
        e.aimAngle = Math.atan2(dy, dx);
        this.setBossAnim(e, 'windup', 0.52, e.aimAngle);
        return true;
      }
      applyEliteOrbitMove(true);
      return true;
    }

    // ---------------- 9. qin_vanguard：秦铠重卫（正面玄金方盾推进抗伤 / 长戟突刺落空露背核） ----------------
    if (affix === 'qin_vanguard') {
      const desiredFace = Math.atan2(dy, dx);
      if (e.aiState !== 'action') {
        e.shieldFacingAngle = lerpAngle(e.shieldFacingAngle ?? desiredFace, desiredFace, Math.min(1, 2.2 * dt));
      }
      if (e.aiState === 'charge') {
        e.vx = 0;
        e.vy = 0;
        e.aiTimer -= dt;
        e.aimAngle = desiredFace;
        e.shieldFacingAngle = desiredFace;
        if (e.aiTimer <= 0) {
          if (e.eliteChargeSkill === 'secondary') {
            // Skill B：破阵长戟高速突刺，收招背部能源匣过热暴露破绽 1.8s！
            e.aiState = 'action';
            e.aiTimer = 0.36;
            this.setBossAnim(e, 'slash', 0.36, e.aimAngle);
            this.pushSlashBurst({
              x: e.x + Math.cos(e.aimAngle) * 20,
              y: e.y + Math.sin(e.aimAngle) * 20,
              angle: e.aimAngle,
              radius: 120,
              spread: 1.5,
              color: '#f59e0b',
              life: 0.28,
              maxLife: 0.28,
            });
          } else {
            // Skill A：举盾震地波 + 三向方阵戟芒
            this.setBossAnim(e, 'cast', 0.38, e.aimAngle);
            for (let k = -1; k <= 1; k++) {
              const a = e.aimAngle + k * 0.26;
              this.pushProjectile({
                id: this.nextId++,
                fromEnemy: true,
                x: e.x,
                y: e.y,
                prevX: e.x,
                prevY: e.y,
                vx: Math.cos(a) * 270,
                vy: Math.sin(a) * 270,
                angle: a,
                damage: Math.round(e.damage * 0.8),
                radius: 7.2,
                color: '#f59e0b',
                pierceLeft: 1,
                hitIds: new Set(),
                lifeSec: 2.2,
                knockback: 0,
                critChance: 0,
                shape: 'wave',
              });
            }
            this.emitRing(e.x, e.y, '#38bdf8', 110);
            e.aiState = 'chase';
            e.eliteSkillTimer = 3.0;
          }
        }
        return true;
      }
      if (e.aiState === 'action') {
        e.aiTimer -= dt;
        e.vx = Math.cos(e.aimAngle) * e.speed * 3.85;
        e.vy = Math.sin(e.aimAngle) * e.speed * 3.85;
        if (e.aiTimer <= 0) {
          e.overheatTimer = 1.8;
          e.bossBreakTimer = Math.max(e.bossBreakTimer ?? 0, 1.8);
          this.emitRing(e.x, e.y, '#fb923c', 88);
          e.aiState = 'chase';
          e.eliteSkillTimer = 3.2;
        }
        return true;
      }
      e.eliteSkillTimer = (e.eliteSkillTimer ?? 1.7) - dt;
      if (e.eliteSkillTimer <= 0 && dist < 410) {
        const slot = (e.bossSkillIdx ?? 0) % 2;
        e.bossSkillIdx = slot + 1;
        e.aiState = 'charge';
        e.eliteChargeSkill = slot === 0 ? 'primary' : 'secondary';
        e.aiTimer = 0.48;
        e.aimAngle = desiredFace;
        this.setBossAnim(e, 'windup', 0.48, desiredFace);
        return true;
      }
      applyEliteOrbitMove(false);
      return true;
    }

    return false;
  }

  private damageEnemy(
    enemy: EnemyEntity,
    damage: number,
    crit: boolean,
    fromX: number,
    fromY: number,
    knockback: number,
    source?: number | 'skill',
    allowThunderProc = true,
    element?: ElementType,
  ): void {
    // 日月双灵伴生体「望舒」受击共享血池转发至「曦和」本体（单 Boss 血条零改动！）
    if (enemy.bossNodeKind === 'moon_twin') {
      const sunOwner = this.enemies.find((en) => en.id === enemy.bossNodeOwnerId && en.hp > 0);
      if (sunOwner) {
        enemy.flashTimer = 0.08;
        enemy.hitSquash = 0.25;
        const shielded = sunOwner.twinShieldSide === 'moon';
        const forwarded = shielded ? Math.max(1, Math.round(damage * 0.2)) : damage;
        if (shielded) {
          this.emitRing(enemy.x, enemy.y, '#38bdf8', 46);
        }
        this.damageEnemy(sunOwner, forwarded, crit, fromX, fromY, 0, source, allowThunderProc, element);
      }
      return;
    }

    // 减伤与易伤：纸伞开伞 65% 减伤 / 重甲精英护盾 50% 减伤 / 零号猫神护盾塔 40% 减伤 / Boss 转场 85% 减伤 / 磁锁破甲 +25%
    let mult = 1;
    if (enemy.kind === 'parasol' && enemy.aiState === 'action') mult *= 0.35;
    if (enemy.shieldTimer && enemy.shieldTimer > 0) mult *= 0.5;
    if (enemy.healerBuffTimer && enemy.healerBuffTimer > 0) mult *= 0.65;
    if (enemy.kind === 'boss_catgod' && this.hasActiveBossPylon()) mult *= 0.6;
    if (enemy.kind === 'boss_twins' && enemy.twinShieldSide === 'sun') mult *= 0.2;
    // 玄武穹盾 / 秦铠重卫「正面重盾抗伤 + 绕背切核破甲暴击」方向判定！
    if (enemy.kind === 'boss_xuanwu' || enemy.eliteAffix === 'qin_vanguard') {
      if ((enemy.overheatTimer ?? 0) > 0) {
        mult *= 1.45;
      } else if (enemy.shieldFacingAngle !== undefined) {
        const hitAngle = Math.atan2(fromY - enemy.y, fromX - enemy.x);
        const diff = Math.abs(
          Math.atan2(Math.sin(hitAngle - enemy.shieldFacingAngle), Math.cos(hitAngle - enemy.shieldFacingAngle)),
        );
        if (diff <= 1.15) {
          mult *= enemy.kind === 'boss_xuanwu' ? 0.35 : 0.5;
        } else if (diff >= 1.98) {
          mult *= 1.45;
        }
      }
    }
    if (enemy.phaseTransitionTimer && enemy.phaseTransitionTimer > 0) mult *= 0.15;
    if (enemy.shatterTimer && enemy.shatterTimer > 0) mult *= 1.25;
    if (enemy.bossBreakTimer && enemy.bossBreakTimer > 0) mult *= 1.22;
    // V1.31 穿甲重击 + 护甲溢出(>54)转化首领/精英特攻（每溢 1 点护甲 +0.35% 精英/首领伤，封顶 +25%，避免后期护甲成死属性）
    const armorOverflowBonus = this.stats.armor > 54 ? Math.min(0.25, (this.stats.armor - 54) * 0.0035) : 0;
    if ((enemy.isBoss || enemy.isElite) && (this.stats.bossDamagePct > 0 || armorOverflowBonus > 0)) {
      mult *= 1 + this.stats.bossDamagePct + armorOverflowBonus;
    }

    let effectiveDamage = damage;
    let isCritHit = crit;
    if (this.momentumCharged && typeof source === 'number') {
      const mStacks = this.getItemStackCount('momentum_boots');
      this.momentumCharged = false;
      if (mStacks > 0) {
        if (!isCritHit) {
          isCritHit = true;
          effectiveDamage = Math.round(effectiveDamage * 2);
        }
        effectiveDamage = Math.round(effectiveDamage * (1 + 0.3 * mStacks));
        this.emitRing(enemy.x, enemy.y, '#fde047', 68);
      }
    }
    crit = isCritHit;
    const hpBefore = enemy.hp;
    const rawAfterMult = Math.max(1, Math.round(effectiveDamage * mult));
    let finalDamage = rawAfterMult;
    // 防瞬秒单次伤上限（Anti-One-Shot Cap）：Boss 单击最多扣 4.5% 最大生命，精英最多扣 7%
    if (enemy.isBoss) {
      const cap = Math.max(14, Math.round(enemy.maxHp * 0.045));
      finalDamage = Math.min(finalDamage, cap);
    } else if (enemy.isElite) {
      const cap = Math.max(14, Math.round(enemy.maxHp * 0.07));
      finalDamage = Math.min(finalDamage, cap);
    }
    const afterHitCap = finalDamage;

    // Boss 阶段硬锁血阀（保证 P1->P2 70% 与 P2->P3 35% 转场不被一击跳过；已贴门槛时实际扣血为 0，不记假 1 伤）
    let nextHp = enemy.hp - finalDamage;
    if (enemy.isBoss) {
      if (enemy.bossPhase === 1) {
        const gate2 = Math.floor(enemy.maxHp * 0.7);
        if (enemy.hp > gate2 && nextHp < gate2) {
          nextHp = gate2;
          finalDamage = Math.max(0, enemy.hp - nextHp);
        }
      } else if (enemy.bossPhase === 2 && !enemy.isMidBoss) {
        const gate3 = Math.floor(enemy.maxHp * 0.35);
        if (enemy.hp > gate3 && nextHp < gate3) {
          nextHp = gate3;
          finalDamage = Math.max(0, enemy.hp - nextHp);
        }
      }
    }
    enemy.hp = nextHp;
    // 黄金盗宝怪每次受击震落亮闪闪散币（0.32s ICD 防无限刷币）
    if (enemy.kind === 'loot_goblin' && enemy.hp > 0 && (enemy.goblinHitDropCd ?? 0) <= 0) {
      enemy.goblinHitDropCd = 0.32;
      const dropAng = this.rng() * Math.PI * 2;
      this.pushGoldPickup(enemy.x + Math.cos(dropAng) * 18, enemy.y + Math.sin(dropAng) * 18, 2);
      this.spawnBurstParticles(enemy.x, enemy.y, '#fde047', 4);
    }
    if (this.onCombatTelemetry) {
      const srcWeapon = typeof source === 'number' ? this.weapons.find((it) => it.uid === source) : undefined;
      const effDmg = Math.max(0, hpBefore - Math.max(0, nextHp));
      const actualDrop = Math.max(0, hpBefore - nextHp);
      this.onCombatTelemetry({
        kind: 'damage',
        timeSec: this.elapsedSec,
        source: source === 'skill' ? 'skill' : 'weapon',
        weaponUid: srcWeapon?.uid,
        weaponDefId: srcWeapon?.defId,
        targetRole: enemy.bossPylon ? 'pylon' : enemy.isBoss ? 'boss' : enemy.isElite ? 'elite' : 'normal',
        targetKind: enemy.kind,
        rawAfterMult,
        hitCapLoss: Math.max(0, rawAfterMult - afterHitCap),
        phaseGateLoss: Math.max(0, afterHitCap - actualDrop),
        effectiveDamage: effDmg,
        overkill: Math.max(0, finalDamage - effDmg),
        crit,
        element,
      });
    }
    if (finalDamage <= 0) {
      return;
    }
    enemy.flashTimer = 0.09;
    enemy.hitSquash = 1.0;
    enemy.lastHitAngle = Math.atan2(enemy.y - fromY, enemy.x - fromX);
    enemy.lastHitElement = element;
    enemy.lastHitCrit = crit;

    // 轻量 3 属性刃相共鸣（灼烧/冰缓/磁暴 -> 电浆爆/淬裂/磁锁）
    if (element && allowThunderProc && enemy.hp > 0) {
      this.applyElementalStatus(enemy, element, finalDamage, source);
    }

    // 累加武器或主动技伤害贡献统计 + 记录致命一击来源（用于大招双倍金币 & 武器熟练度 & 分材质打击音效）
    if (source === 'skill') {
      this.skillDamageDealt += finalDamage;
      enemy.killedBySkill = true;
      this.lastHitMaterial = 'heavy';
    } else if (typeof source === 'number') {
      const w = this.weapons.find((it) => it.uid === source);
      if (w) {
        w.damageDealt += finalDamage;
        enemy.lastHitWeaponDefId = w.defId;
        enemy.killedBySkill = false;
        this.lastHitMaterial = getWeaponHitMaterial(w.defId);
      }
    } else {
      this.lastHitMaterial = 'heavy';
    }

    if (!enemy.isBoss && knockback > 0) {
      const dx = enemy.x - fromX;
      const dy = enemy.y - fromY;
      const d = Math.hypot(dx, dy) || 1;
      enemy.knockVx += (dx / d) * knockback;
      enemy.knockVy += (dy / d) * knockback;
    }

    // V1.29 暴击吸血温和限频：仅直接武器有效暴击触发（技能/派生不触发），共享 0.12s ICD 且每 1s 窗口上限 max(12, 8% MaxHP)
    if (crit && this.stats.lifesteal > 0 && source !== 'skill' && allowThunderProc && finalDamage > 0) {
      if (this.elapsedSec - this.critHealWindowStart >= 1.0) {
        this.critHealWindowStart = this.elapsedSec;
        this.critHealWindowUsed = 0;
      }
      const critBudget = Math.max(12, Math.round(this.stats.maxHp * 0.08));
      const remainBudget = Math.max(0, critBudget - this.critHealWindowUsed);
      if (this.elapsedSec - this.lastCritHealTime >= 0.12 - 1e-6 && remainBudget > 0) {
        this.lastCritHealTime = this.elapsedSec;
        const healAllowed = Math.min(this.stats.lifesteal, remainBudget);
        const hpBeforeHeal = this.playerHp;
        this.playerHp = Math.min(this.stats.maxHp, this.playerHp + healAllowed);
        const eff = Math.max(0, this.playerHp - hpBeforeHeal);
        this.critHealWindowUsed += eff;
        if (this.onCombatTelemetry) {
          this.onCombatTelemetry({
            kind: 'heal',
            timeSec: this.elapsedSec,
            source: 'crit',
            attempted: this.stats.lifesteal,
            effective: eff,
            overheal: Math.max(0, healAllowed - eff),
          });
        }
      }
    }

    this.pushFloatingText({
      x: enemy.x + (this.rng() - 0.5) * 14,
      y: enemy.y - enemy.radius - 6,
      vy: crit ? -68 : -48,
      text: crit ? `${finalDamage}!` : `${finalDamage}`,
      color: crit ? '#fde047' : '#f8fafc',
      crit,
      life: 0.56,
      maxLife: 0.56,
      enemyId: enemy.id,
      numericValue: finalDamage,
      isNumericDamage: true,
    });

    const hitSparkCol = crit
      ? '#fde047'
      : element === 'fire'
        ? '#fb923c'
        : element === 'ice'
          ? '#67e8f9'
          : element === 'thunder'
            ? '#fef08a'
            : '#e0f2fe';
    this.spawnBurstParticles(enemy.x, enemy.y, hitSparkCol, crit ? 5 : 3);
    if (crit) {
      // V1.29：仅武器直接暴击在非阻塞期减 0.025s CD，且共享每 1s 窗口最多减 0.35s
      if (source !== 'skill' && allowThunderProc && this.dashCooldown > 0 && !this.hasBlockingActiveUlt()) {
        if (this.elapsedSec - this.cdrWindowStart >= 1.0) {
          this.cdrWindowStart = this.elapsedSec;
          this.cdrWindowUsed = 0;
        }
        const cdrStep = Math.min(0.025, Math.max(0, 0.35 - this.cdrWindowUsed));
        if (cdrStep > 0) {
          this.dashCooldown = Math.max(0, this.dashCooldown - cdrStep);
          this.cdrWindowUsed += cdrStep;
        }
      }
      this.onSound?.('crit');
      // 金色祝福「烈焰爆裂」：暴击引爆范围炎爆
      if (this.stats.burnOnCrit && allowThunderProc) {
        if (this.frameVfxWaves < 4) {
          this.frameVfxWaves += 1;
          this.emitRing(enemy.x, enemy.y, '#fb923c', 76);
        }
        const burnDmg = Math.max(8, Math.round(finalDamage * 0.45));
        for (const other of this.enemies) {
          if (other.id === enemy.id || other.hp <= 0) continue;
          if (Math.hypot(other.x - enemy.x, other.y - enemy.y) <= 76 + other.radius) {
            this.damageEnemy(other, burnDmg, false, enemy.x, enemy.y, 120, source, false);
          }
        }
      }
    } else {
      this.onSound?.('hit');
    }

    // ⚡ 雷霆羁绊特效结算（2件 22% 连锁 2 目标 / 4件 40% 连锁 4 目标 / 6件暴击落雷 AoE）
    if (allowThunderProc) {
      const thunderLv = this.getSynergyLevel('thunder');
      if (thunderLv >= 2) {
        const procChance = thunderLv >= 4 ? 0.4 : 0.22;
        if (this.rng() < procChance) {
          this.triggerChainLightning(
            enemy,
            Math.max(8, Math.round(damage * 0.55)),
            thunderLv >= 4 ? 4 : 2,
            source,
            '#fde047',
          );
        }
      }
      if (thunderLv >= 6 && crit) {
        // 6 雷霆质变：暴击召唤从天而降的落雷 AoE 轰击（伤害全额结算，同帧视觉落雷节流防卡顿）
        if (this.frameVfxBolts < 6) {
          this.frameVfxBolts += 1;
          this.pushLightningBolt({
            points: [
              { x: enemy.x + (this.rng() - 0.5) * 20, y: enemy.y - 190 },
              { x: enemy.x + (this.rng() - 0.5) * 26, y: enemy.y - 95 },
              { x: enemy.x, y: enemy.y },
            ],
            color: '#fef08a',
            life: 0.22,
            maxLife: 0.22,
            width: 4,
          });
          this.emitRing(enemy.x, enemy.y, '#fde047', 96);
          this.triggerShake(0.12, 4.8);
        }
        const strikeDmg = Math.max(18, Math.round(damage * 0.65));
        for (const other of this.enemies) {
          if (other.id === enemy.id || other.hp <= 0) continue;
          if (Math.hypot(other.x - enemy.x, other.y - enemy.y) <= 96 + other.radius) {
            this.damageEnemy(other, strikeDmg, false, enemy.x, enemy.y, 160, source, false);
          }
        }
      }
    }
  }

  /** 轻量 3 属性刃相共鸣（单怪 0.55s 内置冷却 ICD，防多弹道无限连环核爆；电浆爆 1.15×+电弧 / 淬裂 1.45×+3碎刃 / 磁锁定身+破甲+25%） */
  private applyElementalStatus(
    enemy: EnemyEntity,
    incoming: ElementType,
    baseDamage: number,
    source: number | 'skill' | undefined,
  ): void {
    const canReact = (enemy.elementReactionCd ?? 0) <= 0;
    const hasFire = (enemy.burnTimer ?? 0) > 0;
    const hasIce = (enemy.slowTimer ?? 0) > 0;
    const hasThunder = (enemy.shockTimer ?? 0) > 0;

    // 1. ⚡ 电浆爆（火 + 雷）：118px 炽电爆破（温和顿挫不乱炸飞）+ 2 道高压电弧溅射
    if (canReact && ((incoming === 'fire' && hasThunder) || (incoming === 'thunder' && hasFire))) {
      this.resonancePlasmaCount += 1;
      this.onSound?.('res_plasma');
      enemy.elementReactionCd = 0.55;
      enemy.burnTimer = 0;
      enemy.shockTimer = 0;
      const boomDmg = Math.max(18, Math.round(baseDamage * 1.15));
      if (this.frameVfxWaves < 4) {
        this.frameVfxWaves += 1;
        this.pushShockwave({
          x: enemy.x,
          y: enemy.y,
          maxRadius: 118,
          color: '#fb923c',
          accentColor: '#fde047',
          kind: 'react_overload',
          life: 0.32,
          maxLife: 0.32,
          rotation: this.rng() * Math.PI * 2,
        });
        this.spawnBurstParticles(enemy.x, enemy.y, '#fb923c', 8);
        this.pushFloatingText({
          x: enemy.x,
          y: enemy.y - enemy.radius - 18,
          vy: -58,
          text: '⚡电浆爆!',
          color: '#fb923c',
          crit: true,
          life: 0.72,
          maxLife: 0.72,
        });
      }
      for (const other of this.enemies) {
        if (other.hp <= 0) continue;
        if (Math.hypot(other.x - enemy.x, other.y - enemy.y) <= 118 + other.radius) {
          this.damageEnemy(other, boomDmg, false, enemy.x, enemy.y, 145, source, false);
        }
      }
      this.triggerChainLightning(
        enemy,
        Math.max(12, Math.round(baseDamage * 0.42)),
        2,
        source,
        '#fde047',
        2.2,
      );
      return;
    }

    // 2. 🔥 淬裂（火 + 冰）：炽刃骤冷淬火崩裂 —— 1.45× 单体爆发 + 迸射 3 枚霜火碎刃
    if (canReact && ((incoming === 'fire' && hasIce) || (incoming === 'ice' && hasFire))) {
      this.resonanceShatterCount += 1;
      this.onSound?.('res_shatter');
      enemy.elementReactionCd = 0.55;
      enemy.burnTimer = 0;
      enemy.slowTimer = 0;
      const quenchDmg = Math.max(22, Math.round(baseDamage * 1.45));
      const shardDmg = Math.max(10, Math.round(baseDamage * 0.42));
      if (this.frameVfxWaves < 4) {
        this.frameVfxWaves += 1;
        this.pushShockwave({
          x: enemy.x,
          y: enemy.y,
          maxRadius: 82,
          color: '#f43f5e',
          accentColor: '#67e8f9',
          kind: 'react_quench',
          life: 0.3,
          maxLife: 0.3,
          rotation: this.rng() * Math.PI * 2,
        });
        this.spawnBurstParticles(enemy.x, enemy.y, '#67e8f9', 6);
        this.pushFloatingText({
          x: enemy.x,
          y: enemy.y - enemy.radius - 18,
          vy: -64,
          text: '🔥淬裂!',
          color: '#fb7185',
          crit: true,
          life: 0.72,
          maxLife: 0.72,
        });
      }
      this.damageEnemy(enemy, quenchDmg, true, enemy.x, enemy.y, 110, source, false);
      // 迸射 3 枚霜火碎刃（控制弹道池上限避免高怪海卡顿）
      if (this.projectiles.length < 120) {
        const baseAng = this.rng() * Math.PI * 2;
        for (let i = 0; i < 3; i++) {
          const ang = baseAng + (i * Math.PI * 2) / 3;
          const speed = 440;
          this.pushProjectile({
            id: this.nextId++,
            fromEnemy: false,
            sourceWeaponUid: typeof source === 'number' ? source : undefined,
            x: enemy.x,
            y: enemy.y,
            prevX: enemy.x,
            prevY: enemy.y,
            vx: Math.cos(ang) * speed,
            vy: Math.sin(ang) * speed,
            angle: ang,
            damage: shardDmg,
            radius: 6.5,
            color: i % 2 === 0 ? '#67e8f9' : '#fb7185',
            pierceLeft: 1,
            hitIds: new Set<number>([enemy.id]),
            lifeSec: 0.26,
            knockback: 70,
            critChance: 0.15,
            shape: 'bolt',
          });
        }
      }
      return;
    }

    // 3. ❄️ 磁锁（冰 + 雷）：电磁寒霜定身 + 3.5 秒碎甲易伤 (+25%) + 95px 脉冲震荡
    if (canReact && ((incoming === 'ice' && hasThunder) || (incoming === 'thunder' && hasIce))) {
      this.resonanceLockCount += 1;
      this.onSound?.('res_maglock');
      enemy.elementReactionCd = 0.55;
      enemy.slowTimer = 0;
      enemy.shockTimer = 0;
      enemy.stunTimer = Math.max(enemy.stunTimer ?? 0, enemy.isBoss ? 0.35 : 0.85);
      enemy.shatterTimer = Math.max(enemy.shatterTimer ?? 0, 3.5);
      const pulseDmg = Math.max(10, Math.round(baseDamage * 0.4));
      if (this.frameVfxWaves < 4) {
        this.frameVfxWaves += 1;
        this.pushShockwave({
          x: enemy.x,
          y: enemy.y,
          maxRadius: 96,
          color: '#67e8f9',
          accentColor: '#fde047',
          kind: 'react_maglock',
          life: 0.34,
          maxLife: 0.34,
          rotation: this.rng() * Math.PI * 2,
        });
        this.pushFloatingText({
          x: enemy.x,
          y: enemy.y - enemy.radius - 18,
          vy: -56,
          text: '❄️磁锁!',
          color: '#67e8f9',
          crit: true,
          life: 0.72,
          maxLife: 0.72,
        });
      }
      for (const other of this.enemies) {
        if (other.hp <= 0 || other.id === enemy.id) continue;
        if (Math.hypot(other.x - enemy.x, other.y - enemy.y) <= 95 + other.radius) {
          this.damageEnemy(other, pulseDmg, false, enemy.x, enemy.y, 45, source, false);
        }
      }
      return;
    }

    // 单一元素附着
    if (incoming === 'fire') {
      enemy.burnTimer = Math.max(enemy.burnTimer ?? 0, 3.2);
      enemy.burnDps = Math.max(enemy.burnDps ?? 0, Math.max(8, Math.round(baseDamage * 0.26)));
    } else if (incoming === 'ice') {
      enemy.slowTimer = Math.max(enemy.slowTimer ?? 0, 2.2);
    } else if (incoming === 'thunder') {
      enemy.shockTimer = Math.max(enemy.shockTimer ?? 0, 3.2);
    }
  }

  /** 连锁闪电弹跳（支持雷霆羁绊与远程磁暴电弧圈，含武器起点连线、节点电爆与 T4 双轨金蓝电弧） */
  private triggerChainLightning(
    origin: EnemyEntity,
    chainDamage: number,
    maxBounces: number,
    source: number | 'skill' | undefined,
    color: string,
    width = 2.6,
    emitterTip?: Vec2,
    emitNodeRings = false,
    twinGoldArc = false,
  ): void {
    const visited = new Set<number>([origin.id]);
    let curr: EnemyEntity = origin;
    const boltPts: Vec2[] = emitterTip ? [emitterTip, { x: curr.x, y: curr.y }] : [{ x: curr.x, y: curr.y }];

    if (emitterTip) {
      this.spawnBurstParticles(origin.x, origin.y, '#7dd3fc', emitNodeRings ? 5 : 3);
      if (emitNodeRings) {
        this.emitRing(origin.x, origin.y, twinGoldArc ? '#fde047' : '#38bdf8', twinGoldArc ? 52 : 38);
      }
    }

    const jumpRange = emitterTip ? 235 : 185;
    for (let b = 0; b < maxBounces; b++) {
      let next: EnemyEntity | null = null;
      let bestDist = jumpRange;
      for (const cand of this.enemies) {
        if (cand.hp <= 0 || visited.has(cand.id)) continue;
        const d = Math.hypot(cand.x - curr.x, cand.y - curr.y);
        if (d < bestDist) {
          bestDist = d;
          next = cand;
        }
      }
      if (!next) break;
      visited.add(next.id);
      boltPts.push({ x: next.x, y: next.y });
      this.damageEnemy(next, chainDamage, false, curr.x, curr.y, 70, source, false, emitterTip ? 'thunder' : undefined);
      if (emitterTip) {
        this.spawnBurstParticles(next.x, next.y, twinGoldArc ? '#fde047' : '#7dd3fc', 3);
        if (emitNodeRings && b < 3) {
          this.emitRing(next.x, next.y, '#38bdf8', 32);
        }
      }
      curr = next;
    }

    if (boltPts.length >= 2 && this.frameVfxBolts < 8) {
      this.frameVfxBolts += 1;
      const lifeSec = emitterTip ? 0.24 : 0.2;
      this.pushLightningBolt({
        points: boltPts,
        color,
        life: lifeSec,
        maxLife: lifeSec,
        width,
      });
      // T4 神阶双轨金蓝雷电天网：追加一条相位交错的炽金副电弧
      if (twinGoldArc && this.frameVfxBolts < 8) {
        this.frameVfxBolts += 1;
        this.pushLightningBolt({
          points: boltPts,
          color: '#fde047',
          life: 0.2,
          maxLife: 0.2,
          width: Math.max(2.6, width * 0.68),
        });
      }
    }
  }

  private handleEnemyKilled(e: EnemyEntity): void {
    this.totalKills += 1;
    this.comboCount += 1;
    this.comboTimer = 3.5;
    if (this.comboCount > this.maxCombo) this.maxCombo = this.comboCount;
    // 武器击杀小幅缩减大招冷却 0.025s（严禁技能自身击杀自刷 CD，共享每 1s 窗口最多 0.35s）
    if (!e.killedBySkill && this.dashCooldown > 0 && !this.hasBlockingActiveUlt()) {
      if (this.elapsedSec - this.cdrWindowStart >= 1.0) {
        this.cdrWindowStart = this.elapsedSec;
        this.cdrWindowUsed = 0;
      }
      const cdrStep = Math.min(0.025, Math.max(0, 0.35 - this.cdrWindowUsed));
      if (cdrStep > 0) {
        this.dashCooldown = Math.max(0, this.dashCooldown - cdrStep);
        this.cdrWindowUsed += cdrStep;
      }
    }
    // 记录武器击杀数，结算时永久累积武器熟练度
    if (e.lastHitWeaponDefId) {
      this.weaponKillsThisRun[e.lastHitWeaponDefId] = (this.weaponKillsThisRun[e.lastHitWeaponDefId] ?? 0) + 1;
    }

    const def = ENEMIES[e.kind];
    this.spawnBurstParticles(e.x, e.y, def.color, e.isBoss ? 26 : e.isElite ? 18 : 11);
    this.emitRing(e.x, e.y, def.accent, e.isBoss ? 120 : e.isElite ? 85 : 34);
    if (e.bossPylon) {
      this.pylonsDestroyedThisWave += 1;
    } else if (e.bossNodeKind === 'sun_orb') {
      // 玩家抢先击碎日月星珠：引发「永夜反噬」麻痹烛龙 2.2s + 破防易伤 3.5s！
      const owner = this.enemies.find((en) => en.id === e.bossNodeOwnerId && en.hp > 0);
      if (owner) {
        owner.stunTimer = Math.max(owner.stunTimer ?? 0, 2.2);
        owner.bossBreakTimer = Math.max(owner.bossBreakTimer ?? 0, 3.5);
        this.pushShockwave({
          x: owner.x,
          y: owner.y,
          maxRadius: 185,
          color: '#38bdf8',
          accentColor: '#fde047',
          kind: 'emp_blast',
          life: 0.45,
          maxLife: 0.45,
          rotation: 0,
        });
        this.pushFloatingText({
          x: owner.x,
          y: owner.y - owner.radius - 36,
          vy: -28,
          text: '🌙 永夜反噬! 烛龙麻痹破防!',
          color: '#67e8f9',
          crit: true,
          life: 1.7,
          maxLife: 1.7,
        });
      }
      this.onSound?.('kill');
    } else if (e.bossNodeKind === 'lantern_cocoon') {
      this.pushHealPickup(e.x, e.y, Math.max(10, Math.round(this.stats.maxHp * 0.06)));
      this.pushFloatingText({
        x: e.x,
        y: e.y - 24,
        vy: -24,
        text: '✨ 破茧防孵化!',
        color: '#34d399',
        crit: false,
        life: 1.15,
        maxLife: 1.15,
      });
      this.onSound?.('kill');
    } else if (e.bossNodeKind === 'mech_bird') {
      const remainingBirds = this.enemies.filter(
        (en) => en.bossNodeKind === 'mech_bird' && en.bossNodeOwnerId === e.bossNodeOwnerId && en.hp > 0 && en.id !== e.id,
      ).length;
      if (remainingBirds === 0) {
        const box = this.enemies.find((en) => en.id === e.bossNodeOwnerId && en.hp > 0);
        if (box) {
          box.bossBreakTimer = Math.max(box.bossBreakTimer ?? 0, 2.4);
          this.emitRing(box.x, box.y, '#34d399', 110);
          this.pushFloatingText({
            x: box.x,
            y: box.y - box.radius - 26,
            vy: -24,
            text: '⚡ 清禽破机! 千机匣破防!',
            color: '#34d399',
            crit: true,
            life: 1.4,
            maxLife: 1.4,
          });
        }
      }
      this.onSound?.('kill');
    } else if (e.kind === 'loot_goblin') {
      // 黄金盗宝怪击破：满屏金币喷泉 + 1 座随机赛博补给箱！
      for (let c = 0; c < 10; c++) {
        const a = (c / 10) * Math.PI * 2 + this.rng() * 0.3;
        const r = 24 + this.rng() * 44;
        this.pushGoldPickup(e.x + Math.cos(a) * r, e.y + Math.sin(a) * r, 3);
      }
      const crateRewards: ArenaCrateReward[] = ['heal', 'overdrive', 'magnet'];
      const pickedReward = crateRewards[Math.floor(this.rng() * crateRewards.length)];
      this.supplyCrates.push({
        id: this.nextId++,
        x: Math.max(70, Math.min(this.arenaW - 70, e.x)),
        y: Math.max(70, Math.min(this.arenaH - 70, e.y)),
        hp: 30,
        maxHp: 30,
        radius: 22,
        reward: pickedReward,
        lifeSec: 28,
        maxLifeSec: 28,
        pulsePhase: 0,
        flashTimer: 0,
      });
      this.pushShockwave({
        x: e.x,
        y: e.y,
        maxRadius: 185,
        color: '#fbbf24',
        accentColor: '#ffffff',
        kind: 'plasma',
        life: 0.48,
        maxLife: 0.48,
        rotation: 0,
      });
      this.pushFloatingText({
        x: e.x,
        y: e.y - 34,
        vy: -28,
        text: '💰 盗宝怪击破! 金币喷泉+补给箱!',
        color: '#fde047',
        crit: true,
        life: 1.9,
        maxLife: 1.9,
      });
      this.triggerShake(0.26, 7);
      this.onSound?.('elite_kill');
    } else if (e.isBoss) {
      this.bossesKilledThisRun += 1;
      if (this.hpLostThisWave === 0 && !this.noDamageBossKindsThisRun.includes(e.kind)) {
        this.noDamageBossKindsThisRun.push(e.kind);
      }
      if (!this.endlessMode && this.waveElapsedSec <= 25) {
        this.speedMainBossAchieved = true;
      }
      if (this.endlessMode && this.waveIndex + 1 >= 30 && this.waveElapsedSec <= 20) {
        this.speedEndlessBossAchieved = true;
      }
      if (this.playerHp > 0 && this.playerHp <= this.stats.maxHp * 0.15) {
        this.lowHpClutchAchieved = true;
      }
      if (this.endlessMode && this.getBlessingStackCount('endless_blood_oath') >= 3) {
        this.killedBossWithThreePactsThisRun = true;
      }
      if (e.kind === 'boss_catgod' && this.pylonsDestroyedThisWave >= 4) {
        this.pylonBreakerAchieved = true;
      }
      this.spawnBossDeathEffect(e);
      if (this.bossUltTokenOwnerId === e.id) {
        this.bossUltTokenOwnerId = null;
      }
      this.enemies = this.enemies.filter((other) => other.bossNodeOwnerId !== e.id);
      const survivingBosses = this.enemies.filter((other) => other.isBoss && other.id !== e.id && other.hp > 0);
      if (survivingBosses.length > 0) {
        // V1.47 双王首杀反馈 & 残存者赋能（Survivor Boost）：
        // 清空阵亡 Boss 残留弹幕与预警线、即时回血 15% 正反馈奖励，并让残存首领吸能狂暴开启纯粹 1v1 决战！
        this.bossUltGlobalCooldown = Math.max(this.bossUltGlobalCooldown, 2.4);
        this.playerInvincibleTimer = Math.max(this.playerInvincibleTimer, 0.95);
        this.projectiles = this.projectiles.filter((p) => !p.fromEnemy);
        this.hazards = [];
        this.bossLines = [];
        this.astrolabeZones = [];
        const healAmt = Math.max(12, Math.round(this.stats.maxHp * 0.15));
        this.playerHp = Math.min(this.stats.maxHp, this.playerHp + healAmt);
        this.pushFloatingText({
          x: this.playerX,
          y: this.playerY - 34,
          vy: -26,
          text: `💚 击破首王! +${healAmt} 生命`,
          color: '#34d399',
          crit: true,
          life: 1.5,
          maxLife: 1.5,
        });
        for (const s of survivingBosses) {
          if (!s.survivorBoosted) {
            s.survivorBoosted = true;
            s.hp = Math.min(s.maxHp, s.hp + Math.round(s.maxHp * 0.1));
            s.speed = Math.round(s.speed * 1.12);
            s.damage = Math.round(s.damage * 1.12);
            if ((s.bossPhase ?? 1) < 2) {
              s.bossPhase = 2;
            }
            s.aiTimer = Math.min(s.aiTimer, 1.4);
            this.pushShockwave({
              x: s.x,
              y: s.y,
              maxRadius: 230,
              color: '#f43f5e',
              accentColor: '#fde047',
              kind: 'flame_vortex',
              life: 0.56,
              maxLife: 0.56,
              rotation: 0,
            });
            this.pushFloatingText({
              x: s.x,
              y: s.y - s.radius - 42,
              vy: -24,
              text: '🔥 残存暴走 · 1v1 决战!',
              color: '#fb7185',
              crit: true,
              life: 2.2,
              maxLife: 2.2,
            });
          }
        }
        this.hitstopTimer = Math.max(this.hitstopTimer, 0.08);
        this.triggerShake(0.42, 9.5);
        this.onSound?.('boss_death');
      } else {
        this.bossDeathLingerTimer = 1.65;
        this.playerInvincibleTimer = Math.max(this.playerInvincibleTimer, 2.0);
        this.projectiles = this.projectiles.filter((p) => !p.fromEnemy);
        this.rotatingLasers = [];
        this.hazards = [];
        this.bossLines = [];
        this.astrolabeZones = [];
        this.hitstopTimer = Math.max(this.hitstopTimer, 0.08);
        this.triggerShake(0.55, 11);
        this.onSound?.('boss_death');
      }
    } else if (e.isElite) {
      this.elitesKilledThisRun += 1;
      const em = e.eliteAffix ? ELITE_AFFIX_META[e.eliteAffix] : null;
      this.pushShockwave({
        x: e.x,
        y: e.y,
        maxRadius: 155,
        color: em?.color ?? '#fbbf24',
        accentColor: em?.accentColor ?? '#ffffff',
        kind:
          e.eliteAffix === 'frost_nova'
            ? 'frost_star'
            : e.eliteAffix === 'inferno'
              ? 'flame_vortex'
              : e.eliteAffix === 'storm_caller'
                ? 'emp_blast'
                : 'plasma',
        life: 0.44,
        maxLife: 0.44,
        rotation: 0,
      });
      this.spawnBurstParticles(e.x, e.y, em?.accentColor ?? '#fde047', 16);
      this.triggerShake(0.24, 7.2);
      this.onSound?.('elite_kill');
    } else {
      this.onSound?.('kill');
    }
    if (this.onCombatTelemetry) {
      this.onCombatTelemetry({
        kind: 'kill',
        timeSec: this.elapsedSec,
        targetRole: e.bossPylon ? 'pylon' : e.isBoss ? 'boss' : e.isElite ? 'elite' : 'normal',
        targetKind: e.kind,
        weaponDefId: e.lastHitWeaponDefId,
        killedBySkill: Boolean(e.killedBySkill),
      });
    }

    // V1.34「连锁爆破芯」：击杀带火/冰/雷异常敌人触发连锁元素爆裂（ICD 0.25s，Boss/精英上限受控）
    const chainStacks = this.getItemStackCount('chain_detonator');
    if (
      chainStacks > 0 &&
      this.chainDetonatorIcdTimer <= 0 &&
      ((e.burnTimer ?? 0) > 0 || (e.slowTimer ?? 0) > 0 || (e.shockTimer ?? 0) > 0)
    ) {
      this.chainDetonatorIcdTimer = 0.25;
      const baseCap = Math.round((28 + this.waveIndex * 8) * this.getEffectiveTotalDamageMult());
      const burstDmg = Math.round(
        Math.min(e.maxHp * 0.12, baseCap) * (1 + (chainStacks - 1) * 0.45),
      );
      if (burstDmg > 0) {
        this.emitRing(e.x, e.y, '#fb923c', 96);
        for (const other of this.enemies) {
          if (other.id === e.id || other.hp <= 0) continue;
          if (Math.hypot(other.x - e.x, other.y - e.y) <= 96 + other.radius) {
            this.damageEnemy(other, burstDmg, false, e.x, e.y, 45, 'skill', false);
          }
        }
      }
    }

    // 分裂数据体死亡时分裂出 2 只小型急速史莱姆（标记 isSummonedMinion=true 堵住双倍白嫖金币漏洞）
    if (e.kind === 'splitter' && this.enemies.length < 65) {
      for (const offset of [-18, 18]) {
        const child = this.spawnEnemyAt('slime', e.x + offset, e.y + (this.rng() - 0.5) * 14, false);
        child.isSummonedMinion = true;
        child.hp = Math.max(12, Math.round(child.hp * 0.55));
        child.maxHp = child.hp;
        child.radius = 11;
        child.speed *= 1.25;
      }
    }

    // 击杀首领职能副官：不弹宝箱打断 Boss 战走位，改为立刻触发破局收益（回血 18% + 大招减CD 4s + 清杂弹 + 首领 5s 破防易伤）
    if (e.isBossLieutenant) {
      const healAmt = Math.max(18, Math.round(this.stats.maxHp * 0.18));
      const hpBefore = this.playerHp;
      this.playerHp = Math.min(this.stats.maxHp, this.playerHp + healAmt);
      if (this.onCombatTelemetry) {
        const eff = Math.max(0, this.playerHp - hpBefore);
        this.onCombatTelemetry({
          kind: 'heal',
          timeSec: this.elapsedSec,
          source: 'encounter',
          attempted: healAmt,
          effective: eff,
          overheal: Math.max(0, healAmt - eff),
        });
      }
      if (this.dashCooldown > 0) {
        this.dashCooldown = Math.max(0, this.dashCooldown - 4);
      }
      this.projectiles = this.projectiles.filter((p) => !p.fromEnemy || p.isBossCore);
      const boss = this.getActiveBoss();
      if (boss) {
        boss.bossBreakTimer = Math.max(boss.bossBreakTimer ?? 0, 5);
        this.pushShockwave({
          x: boss.x,
          y: boss.y,
          maxRadius: 145,
          color: '#fde047',
          accentColor: '#ffffff',
          kind: 'plasma',
          life: 0.42,
          maxLife: 0.42,
          rotation: 0,
        });
        this.pushFloatingText({
          x: boss.x,
          y: boss.y - boss.radius - 26,
          vy: -34,
          text: `⚡ 副官击破！首领破防 +22% · 生命 +${healAmt}`,
          color: '#fde047',
          crit: true,
          life: 2.0,
          maxLife: 2.0,
        });
      }
      this.onSound?.('merge');
    } else if (e.isElite) {
      // V1.25 精英星辰宝箱每波上限 2 个：无尽三精英波第 3 只精英改为直接爆高额磁吸赏金 + 25% 生命回复，防弹窗轰炸
      if (this.eliteChestsDroppedThisWave < 2) {
        this.eliteChestsDroppedThisWave += 1;
        this.pickups.push({
          id: this.nextId++,
          kind: 'chest',
          x: e.x,
          y: e.y,
          value: 1,
          magnetized: false,
          lifeSec: 40,
        });
      } else {
        const bountyGold = Math.round((25 + this.waveIndex * 3) * (1 + this.stats.goldBonusPct));
        const bonusHeal = Math.max(20, Math.round(this.stats.maxHp * (this.endlessMode && this.waveIndex >= 30 ? 0.14 : 0.25)));
        this.pushGoldPickup(e.x, e.y, bountyGold, true);
        const hpBefore = this.playerHp;
        this.playerHp = Math.min(this.stats.maxHp, this.playerHp + bonusHeal);
        if (this.onCombatTelemetry) {
          const eff = Math.max(0, this.playerHp - hpBefore);
          this.onCombatTelemetry({
            kind: 'heal',
            timeSec: this.elapsedSec,
            source: 'encounter',
            attempted: bonusHeal,
            effective: eff,
            overheal: Math.max(0, bonusHeal - eff),
          });
        }
        this.pushFloatingText({
          x: e.x,
          y: e.y - e.radius - 24,
          vy: -32,
          text: `💰 精英赏金 +${bountyGold} · 生命 +${bonusHeal}`,
          color: '#fde047',
          crit: true,
          life: 1.8,
          maxLife: 1.8,
        });
      }
    }

    // V1.25 统一经济收敛：常规/无尽均走波次衰减掉率（34%→20%）；狂潮波靠 3 倍怪海发财、单怪面值 0.52×/0.55× 防印钞；大招不再无视掉率 100% 必掉
    const spec = this.getCurrentWaveSpec();
    const baseDropChance = this.getEndlessGoldDropChance();
    const effectiveDropChance = e.killedBySkill ? Math.min(0.85, baseDropChance + 0.1) : baseDropChance;
    const shouldDropGold =
      !e.isSummonedMinion && (e.isBoss || e.isElite || this.rng() < effectiveDropChance);
    if (shouldDropGold) {
      const ultGoldMult = e.killedBySkill ? 1.15 : 1;
      const endlessValMult = this.getEndlessGoldValueMult();
      const hordeValMult = spec.isHorde && !e.isBoss && !e.isElite ? (this.endlessMode ? 0.55 : 0.52) : 1;
      const goldMult =
        (1 + this.stats.goldBonusPct + this.getComboGoldBonusPct()) *
        ultGoldMult *
        endlessValMult *
        hordeValMult;
      const goldVal = Math.max(1, Math.round(e.goldDrop * goldMult));
      this.pushGoldPickup(e.x, e.y, goldVal, Boolean(e.killedBySkill));
    }

    if (e.isBoss || this.rng() < 0.09) {
      this.pushHealPickup(e.x + 12, e.y - 8, e.isBoss ? 35 : 14);
    }
  }

  /** 开发/压测专用：复用正式玩家受击结算链，显式控制移除护盾/强制未闪避/跳过无敌帧以检验单次失误容错 */
  public applyControlledPlayerHitForSim(
    rawDamage: number,
    opts?: { bypassShield?: boolean; bypassDodge?: boolean; bypassInvuln?: boolean },
  ): {
    taken: number;
    rawScaled: number;
    dodged: boolean;
    shielded: boolean;
    blockedByInvuln: boolean;
    died: boolean;
  } {
    return this.damagePlayer(rawDamage, opts);
  }

  private damagePlayer(
    rawDamage: number,
    opts?: { bypassShield?: boolean; bypassDodge?: boolean; bypassInvuln?: boolean },
  ): {
    taken: number;
    rawScaled: number;
    dodged: boolean;
    shielded: boolean;
    blockedByInvuln: boolean;
    died: boolean;
  } {
    if (this.phase !== 'combat' || (!opts?.bypassInvuln && this.playerInvincibleTimer > 0)) {
      return { taken: 0, rawScaled: 0, dodged: false, shielded: false, blockedByInvuln: true, died: false };
    }

    // 闪避判定（来自影雾斗篷 / 迅捷羁绊）
    const dodge = this.getEffectiveDodgeChance();
    if (!opts?.bypassDodge && dodge > 0 && this.rng() < dodge) {
      this.playerInvincibleTimer = 0.3;
      if (this.onCombatTelemetry) {
        this.onCombatTelemetry({
          kind: 'player_hit',
          timeSec: this.elapsedSec,
          raw: rawDamage,
          taken: 0,
          dodged: true,
          shielded: false,
          hpAfter: this.playerHp,
        });
      }
      this.pushFloatingText({
        x: this.playerX,
        y: this.playerY - 28,
        vy: -52,
        text: '闪避!',
        color: '#34d399',
        crit: false,
        life: 0.6,
        maxLife: 0.6,
      });
      this.onSound?.('player_dodge');
      return { taken: 0, rawScaled: 0, dodged: true, shielded: false, blockedByInvuln: false, died: false };
    }

    if (opts?.bypassShield) {
      this.playerShieldCharges = 0;
      this.playerTempShieldTimer = 0;
    }

    // 临时纳米护盾（满血吃修复箱转化）：同样完整抵挡 1 次伤害
    if (!opts?.bypassShield && this.playerTempShieldTimer > 0) {
      this.playerTempShieldTimer = 0;
      this.playerInvincibleTimer = 0.45;
      if (this.onCombatTelemetry) {
        this.onCombatTelemetry({
          kind: 'player_hit',
          timeSec: this.elapsedSec,
          raw: rawDamage,
          taken: 0,
          dodged: false,
          shielded: true,
          hpAfter: this.playerHp,
        });
      }
      this.emitRing(this.playerX, this.playerY, '#34d399', 82);
      this.spawnBurstParticles(this.playerX, this.playerY, '#6ee7b7', 12);
      this.triggerShake(0.14, 4);
      this.pushFloatingText({
        x: this.playerX,
        y: this.playerY - 30,
        vy: -56,
        text: '纳米护盾抵挡!',
        color: '#6ee7b7',
        crit: true,
        life: 0.78,
        maxLife: 0.78,
      });
      this.onSound?.('shield_block');
      return { taken: 0, rawScaled: 0, dodged: false, shielded: true, blockedByInvuln: false, died: false };
    }

    // V1.31 相位护盾：完全抵挡 1 次伤害；破盾无敌收紧至 0.45s（防站桩连续吃满多段白嫖无敌帧）
    if (!opts?.bypassShield && this.playerShieldCharges > 0) {
      this.playerShieldCharges -= 1;
      this.playerInvincibleTimer = 0.45;
      if (this.onCombatTelemetry) {
        this.onCombatTelemetry({
          kind: 'player_hit',
          timeSec: this.elapsedSec,
          raw: rawDamage,
          taken: 0,
          dodged: false,
          shielded: true,
          hpAfter: this.playerHp,
        });
      }
      this.emitRing(this.playerX, this.playerY, '#38bdf8', 78);
      this.spawnBurstParticles(this.playerX, this.playerY, '#67e8f9', 10);
      this.triggerShake(0.14, 4);
      this.pushFloatingText({
        x: this.playerX,
        y: this.playerY - 30,
        vy: -56,
        text: '相位抵挡!',
        color: '#67e8f9',
        crit: true,
        life: 0.72,
        maxLife: 0.72,
      });
      this.onSound?.('shield_block');
      this.triggerThornsCapacitorIfReady();
      return { taken: 0, rawScaled: 0, dodged: false, shielded: true, blockedByInvuln: false, died: false };
    }

    const scaledRaw = Math.round(rawDamage * this.stats.damageTakenMult);
    // V1.29 纯百分比护甲减伤（armor / (armor + 18)，上限 75%），彻底移除旧版固定减伤兜底避免高甲变 1 点伤害
    const armorPct = this.getEffectiveArmorReductionPct();
    const taken = Math.max(1, Math.round(scaledRaw * (1 - armorPct)));
    this.hpLostThisWave += taken;
    this.playerHp = Math.max(0, this.playerHp - taken);
    if (this.onCombatTelemetry) {
      this.onCombatTelemetry({
        kind: 'player_hit',
        timeSec: this.elapsedSec,
        raw: scaledRaw,
        taken,
        dodged: false,
        shielded: false,
        hpAfter: this.playerHp,
      });
    }
    const crisisInvuln = !this.endlessMode ? CRISIS_LEVELS[this.crisisLevel].invulnSec : 0.72;
    this.playerInvincibleTimer = crisisInvuln;
    this.playerHurtFlash = 0.22;
    this.triggerShake(0.2, 6);
    this.pushFloatingText({
      x: this.playerX,
      y: this.playerY - 28,
      vy: -55,
      text: `-${taken}`,
      color: '#fb7185',
      crit: true,
      life: 0.7,
      maxLife: 0.7,
    });
    this.onSound?.('hurt');
    if (this.playerHp > 0 && this.playerHp <= this.stats.maxHp * 0.25) {
      this.onSound?.('low_hp');
    }
    this.triggerThornsCapacitorIfReady();

    // V1.34「绝境反应炉」：每波首次生命跌破 35% 时获得临时相位护盾并释放全屏击退冲击波
    const novaStacks = this.getItemStackCount('nova_battery');
    if (
      novaStacks > 0 &&
      !this.novaBatteryTriggeredThisWave &&
      this.playerHp > 0 &&
      this.playerHp <= this.stats.maxHp * 0.35
    ) {
      this.novaBatteryTriggeredThisWave = true;
      this.playerShieldCharges += Math.min(2, novaStacks);
      this.emitRing(this.playerX, this.playerY, '#38bdf8', 220);
      for (const en of this.enemies) {
        if (en.hp <= 0) continue;
        const dx = en.x - this.playerX;
        const dy = en.y - this.playerY;
        const dist = Math.hypot(dx, dy) || 1;
        if (dist <= 240) {
          const push = en.isBoss ? 120 : 340;
          en.knockVx += (dx / dist) * push;
          en.knockVy += (dy / dist) * push;
        }
      }
      this.pushFloatingText({
        x: this.playerX,
        y: this.playerY - 46,
        vy: -54,
        text: '绝境护盾!',
        color: '#67e8f9',
        crit: true,
        life: 0.9,
        maxLife: 0.9,
      });
    }

    if (this.playerHp <= 0) {
      if (this.sandboxMode) {
        this.playerHp = this.stats.maxHp;
      } else {
        this.phase = 'defeat';
        return { taken, rawScaled: scaledRaw, dodged: false, shielded: false, blockedByInvuln: false, died: true };
      }
    }
    return { taken, rawScaled: scaledRaw, dodged: false, shielded: false, blockedByInvuln: false, died: false };
  }

  /** V1.34「荆棘雷电甲」：受击或破盾时爆发半径 180 的高压雷环并附加感电（ICD 1.8s） */
  private triggerThornsCapacitorIfReady(): void {
    const stacks = this.getItemStackCount('thorns_capacitor');
    if (stacks <= 0 || this.thornsIcdTimer > 0) return;
    this.thornsIcdTimer = 1.8;
    const armorBase = Math.max(8, this.stats.armor);
    const dmg = Math.round(armorBase * 4.5 * stacks * Math.max(1, this.getEffectiveTotalDamageMult() * 0.55));
    this.emitRing(this.playerX, this.playerY, '#facc15', 180);
    for (const en of this.enemies) {
      if (en.hp <= 0) continue;
      if (Math.hypot(en.x - this.playerX, en.y - this.playerY) <= 180 + en.radius) {
        this.damageEnemy(en, dmg, false, this.playerX, this.playerY, 90, 'skill', false, 'thunder');
      }
    }
  }

  private updatePickups(dt: number): void {
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      pk.lifeSec -= dt;
      if (pk.lifeSec <= 0) {
        this.pickups.splice(i, 1);
        continue;
      }
      const dx = this.playerX - pk.x;
      const dy = this.playerY - pk.y;
      const d = Math.hypot(dx, dy);
      if (d < this.stats.pickupRange) pk.magnetized = true;
      if (pk.magnetized && d > 0.1) {
        const spd = this.playerMagnetPulseTimer > 0 ? 840 : 480;
        pk.x += (dx / d) * spd * dt;
        pk.y += (dy / d) * spd * dt;
      }
      if (d < 22 || (pk.kind === 'chest' && d < 32)) {
        if (pk.kind === 'gold') {
          this.gold += pk.value;
          this.goldEarnedThisRun += pk.value;
          this.waveEligibleGrossGold += pk.value;
          this.syncGoldBastionHp();
          if (this.stats.healOnGold) {
            const hpBefore = this.playerHp;
            this.playerHp = Math.min(this.stats.maxHp, this.playerHp + 1);
            if (this.onCombatTelemetry) {
              const eff = Math.max(0, this.playerHp - hpBefore);
              this.onCombatTelemetry({
                kind: 'heal',
                timeSec: this.elapsedSec,
                source: 'gold',
                attempted: 1,
                effective: eff,
                overheal: Math.max(0, 1 - eff),
              });
            }
          }
          this.onSound?.('gold');
        } else if (pk.kind === 'chest') {
          this.pickups.splice(i, 1);
          this.openBlessingSelection();
          return;
        } else {
          const hpBefore = this.playerHp;
          this.playerHp = Math.min(this.stats.maxHp, this.playerHp + pk.value);
          this.playerHealFlashTimer = Math.max(this.playerHealFlashTimer, 0.52);
          if (this.onCombatTelemetry) {
            const eff = Math.max(0, this.playerHp - hpBefore);
            this.onCombatTelemetry({
              kind: 'heal',
              timeSec: this.elapsedSec,
              source: 'pickup',
              attempted: pk.value,
              effective: eff,
              overheal: Math.max(0, pk.value - eff),
            });
          }
          this.pushFloatingText({
            x: this.playerX,
            y: this.playerY - 26,
            vy: -45,
            text: `+${pk.value} HP`,
            color: '#34d399',
            crit: false,
            life: 0.65,
            maxLife: 0.65,
          });
          this.onSound?.('heal');
        }
        this.pickups.splice(i, 1);
      }
    }
  }

  private completeWave(): void {
    // 过波清场前兜底结算所有残留死亡敌人，确保击杀计数、精英宝箱、武器统计与遥测 0 遗漏
    this.flushDeadEnemies();
    if (this.playerHp > 0 && this.playerHp <= this.stats.maxHp * 0.15) {
      this.lowHpClutchAchieved = true;
    }
    this.syncRunAchievementPeaks();
    // 检查是否有未击杀的精英超时撤离，并自动吸走场上残留金币与未拾取的星辰宝箱（防止最后 1 秒击杀精英却吞宝箱！）
    this.eliteEscapedLastWave = this.enemies.some((e) => e.isElite && !e.isBoss && e.hp > 0);
    let hasUnpickedChest = false;
    for (const pk of this.pickups) {
      if (pk.kind === 'gold') {
        this.gold += pk.value;
        this.goldEarnedThisRun += pk.value;
        this.waveEligibleGrossGold += pk.value;
      } else if (pk.kind === 'chest') hasUnpickedChest = true;
    }
    // 过波清场前兜底结算所有在途能量飞星（防止波次最后 0.2s 打碎补给箱却被吞奖励）
    while (this.arenaRewardOrbs.length > 0) {
      const orb = this.arenaRewardOrbs.shift()!;
      this.applyCrateRewardToPlayer(orb.reward);
    }
    this.supplyCrates = [];
    this.riskAltar = null;
    this.pickups = [];
    this.enemies = [];
    this.projectiles = [];
    this.rotatingLasers = [];
    this.hazards = [];
    this.bossLines = [];
    this.astrolabeZones = [];
    this.ultZones = [];
    this.onSound?.('wave_clear');

    const spec = this.getCurrentWaveSpec();
    const totalWaves = this.getTotalWavesInChapter();
    if (!this.endlessMode && this.waveIndex >= totalWaves - 1) {
      this.phase = 'victory';
      return;
    }

    // V1.29 过波保底金币：无尽 31+ 层新增过波最低毛收入保底（0.5×当波基价20物价，只按本波合格毛收入差额补足，防买不起东西）
    if (this.endlessMode) {
      const bossBounty = spec.bossKind ? 45 + this.endlessBossKills * 24 + (spec.bossKind2 ? 35 : 0) : 0;
      const baseWaveReward =
        Math.round((7 + Math.min(12, this.waveIndex)) * 0.75) +
        Math.round(this.stats.waveBonusGold * 0.7) +
        bossBounty;
      this.gold += baseWaveReward;
      this.goldEarnedThisRun += baseWaveReward;
      this.waveEligibleGrossGold += baseWaveReward;
      const waveNum = this.waveIndex + 1;
      if (waveNum >= 31) {
        const minGrossFloor = Math.round(0.5 * this.getInflatedShopPrice(20));
        const topUp = Math.max(0, minGrossFloor - this.waveEligibleGrossGold);
        if (topUp > 0) {
          this.gold += topUp;
          this.goldEarnedThisRun += topUp;
          this.waveEligibleGrossGold += topUp;
        }
      }
    } else {
      const normalReward = 8 + Math.round(this.waveIndex * 1.0) + this.stats.waveBonusGold;
      this.gold += normalReward;
      this.goldEarnedThisRun += normalReward;
    }

    // V1.34「星穹复利卡」：过波进店按当前金币发放 10% 复利利息（每层上限 +30 金）
    const interestStacks = this.getItemStackCount('wave_interest');
    if (interestStacks > 0 && this.gold > 0) {
      const interestGold = Math.min(30 * interestStacks, Math.floor(this.gold * 0.1 * interestStacks));
      if (interestGold > 0) {
        this.gold += interestGold;
        this.goldEarnedThisRun += interestGold;
        this.waveEligibleGrossGold += interestGold;
      }
    }

    this.syncGoldBastionHp();
    this.shopGoldRerollsUsed = 0;
    this.shopRerollCost = this.getNextGoldRerollCost();
    this.shopFreeRerollsUsed = 0;
    this.generateShopOffers(true);

    // 无尽模式击败 Boss：绝不清零装备、绝不误判通关！直接弹出「首领讨伐 · 无尽升阶强化」金色祝福，选完无缝进入黑市继续冲层！
    if (this.endlessMode && spec.bossKind) {
      this.endlessBossKills += 1;
      this.lastClearedBossName =
        spec.bossKind2 && spec.duoTitle
          ? `${spec.duoTitle} (${ENEMIES[spec.bossKind].name} × ${ENEMIES[spec.bossKind2].name})`
          : ENEMIES[spec.bossKind].name;
      this.openBlessingSelection('boss', 'shop');
      return;
    }

    // V1.46 主线中段首领讨伐：奖励丰厚赏金并必出 1 次金色祝福三选一，随后无缝进店继续推进！
    if (!this.endlessMode && spec.isMidBoss) {
      const midBounty = 30;
      this.gold += midBounty;
      this.goldEarnedThisRun += midBounty;
      this.openBlessingSelection('elite', 'shop');
      return;
    }

    // 若场上残留未拾取的精英星辰宝箱，或每日异变「星穹赐福」每 3 波触发额外祝福，开启三选一后再进军械库
    const dailyBonusBlessing =
      this.hasDailyMutator('starlight_favor') && (this.waveIndex + 1) % 3 === 0;
    if (hasUnpickedChest || dailyBonusBlessing) {
      this.openBlessingSelection('elite', 'shop');
      return;
    }

    this.phase = 'shop';
  }

  /** V1.45 局内微交互事件：霓虹补给晶箱（击碎飞星归心触发磁铁/修复/过载）与风险契约祭坛（站圈献血换高额金币） */
  private updateArenaEvents(dt: number): void {
    const spec = this.getCurrentWaveSpec();

    const isBossWaveEvt = Boolean(spec.bossKind || (spec.bossPool && spec.bossPool.length > 0));

    if (!this.sandboxMode) {
      // 1. 霓虹补给晶箱刷新（每波 1 个，每日「贪婪盛宴」2 个）
      const targetCrates = this.hasDailyMutator('greed_feast') ? 2 : 1;
      const firstTriggerElapsed = isBossWaveEvt ? 14 : Math.max(7, spec.durationSec * 0.34);
      const nextTriggerElapsed = this.cratesSpawnedThisWave === 0 ? firstTriggerElapsed : firstTriggerElapsed + 12;
      if (this.cratesSpawnedThisWave < targetCrates && this.waveElapsedSec >= nextTriggerElapsed) {
        this.cratesSpawnedThisWave += 1;
        const angle = this.rng() * Math.PI * 2;
        const dist = 240 + this.rng() * 160;
        const cx = Math.max(120, Math.min(this.arenaW - 120, this.playerX + Math.cos(angle) * dist));
        const cy = Math.max(120, Math.min(this.arenaH - 120, this.playerY + Math.sin(angle) * dist));
        const rewardRoll = this.rng();
        const reward: ArenaCrateReward =
          rewardRoll < 0.44 ? 'magnet' : rewardRoll < 0.76 ? 'heal' : 'overdrive';
        const maxHp = Math.max(30, Math.round(35 + this.waveIndex * 18));
        this.supplyCrates.push({
          id: this.nextId++,
          x: cx,
          y: cy,
          hp: maxHp,
          maxHp,
          radius: 22,
          reward,
          lifeSec: 22,
          maxLifeSec: 22,
          pulsePhase: 0,
          flashTimer: 0,
        });
      }
    }

    // 更新晶箱受击（玩家弹道命中或贴身撞碎，兼顾近战/远程/走位手感）
    for (let i = this.supplyCrates.length - 1; i >= 0; i--) {
      const c = this.supplyCrates[i];
      c.lifeSec -= dt;
      c.pulsePhase += dt * 4.5;
      if (c.flashTimer > 0) c.flashTimer = Math.max(0, c.flashTimer - dt);
      if (c.lifeSec <= 0) {
        this.supplyCrates.splice(i, 1);
        continue;
      }

      // 玩家贴近直接撞破晶箱
      const playerDist = Math.hypot(this.playerX - c.x, this.playerY - c.y);
      let brokenByContact = false;
      if (playerDist <= c.radius + 26) {
        c.hp = 0;
        brokenByContact = true;
      } else {
        // 玩家投射物顺带击碎晶箱（不消耗弹道穿透，避免抢占怪物伤害）
        for (let pIdx = 0; pIdx < this.projectiles.length; pIdx++) {
          const pr = this.projectiles[pIdx];
          if (pr.fromEnemy) continue;
          if (Math.hypot(pr.x - c.x, pr.y - c.y) <= c.radius + pr.radius + 6) {
            c.hp -= Math.max(18, Math.round(pr.damage * 0.6));
            c.flashTimer = 0.08;
            break;
          }
        }
      }

      if (c.hp <= 0) {
        this.supplyCrates.splice(i, 1);
        this.triggerSupplyCrateReward(c, brokenByContact || playerDist <= c.radius + 58);
      }
    }

    // 更新补给箱碎裂后飞向主角的能量飞星（杜绝远程流弹打爆无感知）
    for (let i = this.arenaRewardOrbs.length - 1; i >= 0; i--) {
      const orb = this.arenaRewardOrbs[i];
      orb.elapsed += dt;
      const u = Math.min(1, orb.elapsed / Math.max(0.05, orb.duration));
      // 二次贝塞尔曲线（起点 → 弧线控制点 → 实时主角坐标），末尾加速俯冲入体！
      const ease = u * u * (3 - 2 * u);
      const inv = 1 - ease;
      const tx = this.playerX;
      const ty = this.playerY - 8;
      orb.x = inv * inv * orb.startX + 2 * inv * ease * orb.ctrlX + ease * ease * tx;
      orb.y = inv * inv * orb.startY + 2 * inv * ease * orb.ctrlY + ease * ease * ty;
      orb.trail.push({ x: orb.x, y: orb.y });
      if (orb.trail.length > 9) orb.trail.shift();

      if (u >= 1) {
        this.arenaRewardOrbs.splice(i, 1);
        this.applyCrateRewardToPlayer(orb.reward);
      }
    }

    // 2. 风险契约祭坛（第 3 波起的精英/狂潮波 32% 概率刷新，玩家可自由无视或站圈 1.8s 激活）
    if (
      !this.sandboxMode &&
      !this.altarRolledThisWave &&
      this.waveIndex >= 2 &&
      (spec.hasElite || spec.isHorde) &&
      !isBossWaveEvt &&
      this.waveElapsedSec >= 6
    ) {
      this.altarRolledThisWave = true;
      if (this.rng() < 0.32) {
        const ang = this.rng() * Math.PI * 2;
        const ax = Math.max(160, Math.min(this.arenaW - 160, this.arenaW / 2 + Math.cos(ang) * 320));
        const ay = Math.max(160, Math.min(this.arenaH - 160, this.arenaH / 2 + Math.sin(ang) * 230));
        this.riskAltar = {
          x: ax,
          y: ay,
          radius: 64,
          hpCostPct: 0.15,
          goldReward: Math.round(40 + this.waveIndex * 4),
          holdSec: 0,
          targetHoldSec: 1.8,
          activated: false,
          lifeSec: 20,
        };
      }
    }

    if (this.riskAltar && !this.riskAltar.activated) {
      const altar = this.riskAltar;
      altar.lifeSec -= dt;
      if (altar.lifeSec <= 0) {
        this.riskAltar = null;
        this.altarTickAccum = 0;
      } else {
        const inside = Math.hypot(this.playerX - altar.x, this.playerY - altar.y) <= altar.radius;
        if (inside) {
          altar.holdSec += dt;
          this.altarTickAccum += dt;
          if (this.altarTickAccum >= 0.36) {
            this.altarTickAccum = 0;
            this.onSound?.('altar_tick');
          }
          if (altar.holdSec >= altar.targetHoldSec) {
            altar.activated = true;
            this.altarTickAccum = 0;
            const hpLoss = Math.min(Math.max(0, this.playerHp - 1), Math.round(this.stats.maxHp * altar.hpCostPct));
            this.playerHp = Math.max(1, this.playerHp - hpLoss);
            this.gold += altar.goldReward;
            this.goldEarnedThisRun += altar.goldReward;
            this.waveEligibleGrossGold += altar.goldReward;
            this.syncGoldBastionHp();
            this.playerAltarFlashTimer = 0.55;
            this.triggerShake(0.22, 5.5);
            this.emitRing(altar.x, altar.y, '#c084fc', 150);
            this.emitRing(this.playerX, this.playerY, '#fde047', 105);
            this.spawnBurstParticles(altar.x, altar.y, '#fde047', 22);
            this.spawnBurstParticles(this.playerX, this.playerY, '#c084fc', 14);
            this.onSound?.('altar_pact');
            this.pushFloatingText({
              x: this.playerX,
              y: this.playerY - 34,
              vy: -56,
              text: `契约达成 +${altar.goldReward} 金币`,
              color: '#fde047',
              crit: true,
              life: 1.2,
              maxLife: 1.2,
            });
            this.pushArenaBanner(
              'altar',
              '星契达成',
              `-${hpLoss} 生命 → +${altar.goldReward} 金币`,
              '#c084fc',
            );
            this.riskAltar = null;
          }
        } else {
          altar.holdSec = Math.max(0, altar.holdSec - dt * 0.8);
          this.altarTickAccum = 0;
        }
      }
    }
  }

  private pushArenaBanner(
    kind: ArenaBannerEvent['kind'],
    title: string,
    detail: string,
    accent: string,
  ): void {
    this.lastArenaBanner = {
      id: this.nextBannerId++,
      kind,
      title,
      detail,
      accent,
      createdAt: this.elapsedSec,
    };
  }

  private triggerSupplyCrateReward(c: ArenaCrateEntity, immediate: boolean): void {
    this.onSound?.('crate_break');
    const col = c.reward === 'magnet' ? '#38bdf8' : c.reward === 'heal' ? '#34d399' : '#fbbf24';
    this.emitRing(c.x, c.y, col, 90);
    this.spawnBurstParticles(c.x, c.y, col, 12);
    if (immediate) {
      this.applyCrateRewardToPlayer(c.reward);
      return;
    }
    // 远程击碎：发射高速贝塞尔能量飞星直奔主角身体，抵达瞬间触发四维爆发！
    const mx = (c.x + this.playerX) * 0.5;
    const my = (c.y + this.playerY) * 0.5;
    const dx = this.playerX - c.x;
    const dy = this.playerY - c.y;
    const len = Math.max(1, Math.hypot(dx, dy));
    const side = (c.id % 2 === 0 ? 1 : -1) * Math.min(95, len * 0.28);
    this.arenaRewardOrbs.push({
      id: this.nextId++,
      reward: c.reward,
      startX: c.x,
      startY: c.y,
      ctrlX: mx - (dy / len) * side,
      ctrlY: my + (dx / len) * side - 24,
      x: c.x,
      y: c.y,
      elapsed: 0,
      duration: 0.26,
      trail: [{ x: c.x, y: c.y }],
    });
  }

  private applyCrateRewardToPlayer(reward: ArenaCrateReward): void {
    if (reward === 'magnet') {
      let pulled = 0;
      for (const pk of this.pickups) {
        if (pk.kind === 'gold' || pk.kind === 'heal') {
          pk.magnetized = true;
          pulled += 1;
        }
      }
      this.playerMagnetPulseTimer = 1.1;
      this.triggerShake(0.12, 3.2);
      this.emitRing(this.playerX, this.playerY, '#38bdf8', 195);
      this.spawnBurstParticles(this.playerX, this.playerY, '#67e8f9', 18);
      this.onSound?.('magnet_pulse');
      this.pushFloatingText({
        x: this.playerX,
        y: this.playerY - 32,
        vy: -56,
        text: pulled > 0 ? `星涡磁铁 · 吸附 ×${pulled}` : '星涡磁铁 · 全场牵引!',
        color: '#67e8f9',
        crit: true,
        life: 1.1,
        maxLife: 1.1,
      });
      this.pushArenaBanner(
        'magnet',
        '星涡磁铁',
        pulled > 0 ? `全场吸附 ${pulled} 枚掉落物` : '全场引力牵引激活',
        '#38bdf8',
      );
    } else if (reward === 'heal') {
      const healAmt = Math.max(18, Math.round(this.stats.maxHp * 0.22));
      const hpBefore = this.playerHp;
      this.playerHp = Math.min(this.stats.maxHp, this.playerHp + healAmt);
      const actualHeal = Math.max(0, this.playerHp - hpBefore);
      this.playerSlowTimer = 0;
      this.playerHealFlashTimer = 0.65;
      const convertedShield = actualHeal < Math.round(healAmt * 0.5);
      if (convertedShield) {
        this.playerTempShieldTimer = Math.max(this.playerTempShieldTimer, 8.0);
      }
      if (this.onCombatTelemetry) {
        this.onCombatTelemetry({
          kind: 'heal',
          timeSec: this.elapsedSec,
          source: 'pickup',
          attempted: healAmt,
          effective: actualHeal,
          overheal: Math.max(0, healAmt - actualHeal),
        });
      }
      this.emitRing(this.playerX, this.playerY, '#34d399', 128);
      this.spawnBurstParticles(this.playerX, this.playerY, '#6ee7b7', 16);
      this.onSound?.('heal');
      const txt = convertedShield
        ? actualHeal > 0
          ? `纳米修复 +${actualHeal} · 护盾 +1`
          : '满血转化 · 纳米护盾 +1!'
        : `纳米修复 +${actualHeal} HP`;
      this.pushFloatingText({
        x: this.playerX,
        y: this.playerY - 32,
        vy: -54,
        text: txt,
        color: '#6ee7b7',
        crit: true,
        life: 1.1,
        maxLife: 1.1,
      });
      this.pushArenaBanner(
        'heal',
        convertedShield ? '满血转化 · 纳米护盾' : '纳米修复',
        convertedShield
          ? actualHeal > 0
            ? `+${actualHeal} HP + 8s 纳米护盾`
            : '抵挡 1 次伤害 · 持续 8.0s'
          : `恢复 +${actualHeal} HP · 清除减速`,
        '#34d399',
      );
    } else {
      const nextDur =
        this.playerOverdriveTimer > 0
          ? Math.min(10.0, Math.max(6.5, this.playerOverdriveTimer + 3.5))
          : 6.5;
      this.playerOverdriveTimer = nextDur;
      this.playerOverdriveMax = Math.max(6.5, nextDur);
      this.triggerShake(0.18, 4.5);
      this.emitRing(this.playerX, this.playerY, '#fde047', 160);
      this.spawnBurstParticles(this.playerX, this.playerY, '#fbbf24', 20);
      this.onSound?.('overdrive_activate');
      this.pushFloatingText({
        x: this.playerX,
        y: this.playerY - 34,
        vy: -58,
        text: `过载超频 · 攻速 ×1.50!`,
        color: '#fde047',
        crit: true,
        life: 1.15,
        maxLife: 1.15,
      });
      this.pushArenaBanner(
        'overdrive',
        '过载超频',
        `全武器攻速 ×1.50 · 移速 +15% · ${nextDur.toFixed(1)}s`,
        '#fbbf24',
      );
    }
  }

  /** 开发实验室专用：在主角前方一键召唤指定场地道具或祭坛，实时试看图标与四维反馈 */
  public devSpawnArenaProp(kind: ArenaCrateReward | 'altar' | 'pickup_heal'): void {
    const px = Math.max(120, Math.min(this.arenaW - 120, this.playerX + 128));
    const py = Math.max(120, Math.min(this.arenaH - 120, this.playerY - 12));
    if (kind === 'altar') {
      this.riskAltar = {
        x: px,
        y: py,
        radius: 64,
        hpCostPct: 0.15,
        goldReward: Math.round(45 + this.waveIndex * 4),
        holdSec: 0,
        targetHoldSec: 1.8,
        activated: false,
        lifeSec: 30,
      };
      this.emitRing(px, py, '#c084fc', 88);
      return;
    }
    if (kind === 'pickup_heal') {
      this.pushHealPickup(px, py, Math.max(15, Math.round(this.stats.maxHp * 0.14)));
      this.emitRing(px, py, '#34d399', 50);
      return;
    }
    const maxHp = Math.max(30, Math.round(35 + this.waveIndex * 18));
    this.supplyCrates.push({
      id: this.nextId++,
      x: px,
      y: py,
      hp: maxHp,
      maxHp,
      radius: 22,
      reward: kind,
      lifeSec: 28,
      maxLifeSec: 28,
      pulsePhase: 0,
      flashTimer: 0,
    });
    const col = kind === 'magnet' ? '#38bdf8' : kind === 'heal' ? '#34d399' : '#fbbf24';
    this.emitRing(px, py, col, 64);
  }

  private updateVisualLists(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.pow(0.08, dt);
      p.vy *= Math.pow(0.08, dt);
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const f = this.floatingTexts[i];
      f.life -= dt;
      f.y += f.vy * dt;
      if (f.life <= 0) this.floatingTexts.splice(i, 1);
    }

    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      this.afterimages[i].life -= dt;
      if (this.afterimages[i].life <= 0) this.afterimages.splice(i, 1);
    }

    for (let i = this.slashBursts.length - 1; i >= 0; i--) {
      this.slashBursts[i].life -= dt;
      if (this.slashBursts[i].life <= 0) this.slashBursts.splice(i, 1);
    }

    for (let i = this.lightningBolts.length - 1; i >= 0; i--) {
      this.lightningBolts[i].life -= dt;
      if (this.lightningBolts[i].life <= 0) this.lightningBolts.splice(i, 1);
    }

    for (let i = this.beams.length - 1; i >= 0; i--) {
      this.beams[i].life -= dt;
      if (this.beams[i].life <= 0) this.beams.splice(i, 1);
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      this.shockwaves[i].life -= dt;
      if (this.shockwaves[i].life <= 0) this.shockwaves.splice(i, 1);
    }

    // 首领史诗级多段核心崩解 & 超新星击败演出（不阻塞 victory / 祝福弹窗，后台流畅播完！）
    const burstTimes = [0.16, 0.36, 0.56, 0.76];
    for (let i = this.bossDeathEffects.length - 1; i >= 0; i--) {
      const d = this.bossDeathEffects[i];
      d.life -= dt;
      const elapsed = d.maxLife - d.life;
      while (d.burstStage < burstTimes.length && elapsed >= burstTimes[d.burstStage]) {
        const ang = d.burstStage * 1.7 + d.id * 0.9;
        const distOff = 14 + (d.burstStage % 2) * 14;
        const bx = d.x + Math.cos(ang) * distOff;
        const by = d.y + Math.sin(ang) * distOff;
        this.emitRing(bx, by, d.burstStage % 2 === 0 ? d.color : d.accentColor, 88 + d.burstStage * 18);
        this.spawnBurstParticles(bx, by, d.burstStage % 2 === 0 ? '#ffffff' : d.accentColor, 10);
        this.triggerShake(0.16, 5.5);
        this.onSound?.('boss_burst');
        d.burstStage += 1;
      }
      if (d.burstStage === burstTimes.length && elapsed >= 0.96) {
        d.burstStage += 1;
        const meta = this.getBossVfxMeta(d.kind);
        this.pushShockwave({
          x: d.x,
          y: d.y,
          maxRadius: 340,
          color: d.color,
          accentColor: d.accentColor,
          kind: meta.shockKind,
          life: 0.62,
          maxLife: 0.62,
          rotation: 0,
        });
        const secondaryShockKind =
          d.kind === 'boss_samurai'
            ? 'crimson_moon'
            : d.kind === 'boss_fox'
              ? 'flame_vortex'
              : d.kind === 'boss_catgod'
                ? 'emp_blast'
                : 'plasma';
        this.pushShockwave({
          x: d.x,
          y: d.y,
          maxRadius: 235,
          color: d.accentColor,
          accentColor: '#ffffff',
          kind: secondaryShockKind,
          life: 0.52,
          maxLife: 0.52,
          rotation: 0.5,
        });
        this.spawnBurstParticles(d.x, d.y, '#ffffff', 22);
        this.spawnBurstParticles(d.x, d.y, d.color, 20);
        this.pushFloatingText({
          x: d.x,
          y: d.y - d.radius - 36,
          vy: -24,
          text: meta.defeatText,
          color: '#fde047',
          crit: true,
          life: 2.1,
          maxLife: 2.1,
        });
        this.triggerShake(0.5, 11);
        this.onSound?.('boss_supernova');
      }
      if (d.life <= 0) {
        this.bossDeathEffects.splice(i, 1);
      }
    }
  }

  /** V1.48 统一按敌人表面边缘距离（dist - radius）索敌，彻底消除打大体型 Boss/精英时的“贴脸不挥刀”盲区 */
  public findNearestEnemy(x: number, y: number, maxRange: number): EnemyEntity | null {
    let best: EnemyEntity | null = null;
    let bestDist = maxRange;
    for (const e of this.enemies) {
      if (e.hp <= 0) continue;
      const edgeDist = Math.max(0, Math.hypot(e.x - x, e.y - y) - e.radius);
      if (edgeDist < bestDist) {
        bestDist = edgeDist;
        best = e;
      }
    }
    return best;
  }

  /**
   * V1.48 远程武器智能索敌（表面边缘距离 + 战术节点优先）：
   * - 若有贴脸高危怪（边缘距 <= 95px），立即锁最近威胁保命；
   * - 否则对护盾塔 / 日月星珠 / 灯笼茧 / 机关鸟 / 黄金盗宝怪 / 霓虹乐伎赋予 0.55× 距离加权，防止杂兵吸走全屏火力！
   */
  public findSmartRangedTarget(x: number, y: number, maxRange: number): EnemyEntity | null {
    let urgentThreat: EnemyEntity | null = null;
    let urgentDist = 95;
    let best: EnemyEntity | null = null;
    let bestScore = Infinity;

    for (const e of this.enemies) {
      if (e.hp <= 0) continue;
      const edgeDist = Math.max(0, Math.hypot(e.x - x, e.y - y) - e.radius);
      if (edgeDist >= maxRange) continue;
      if (edgeDist < urgentDist && e.kind !== 'loot_goblin') {
        urgentDist = edgeDist;
        urgentThreat = e;
      }
      const isTacticalObjective =
        Boolean(e.bossPylon) ||
        e.bossNodeKind === 'sun_orb' ||
        e.bossNodeKind === 'lantern_cocoon' ||
        e.bossNodeKind === 'mech_bird' ||
        e.kind === 'loot_goblin' ||
        e.eliteAffix === 'neon_musician';
      const score = isTacticalObjective ? edgeDist * 0.55 : edgeDist;
      if (score < bestScore) {
        bestScore = score;
        best = e;
      }
    }
    return urgentThreat ?? best;
  }

  /**
   * V1.24 / V1.48 聚能激光柱专属智能锁敌：边缘距射程内优先锁定首领（Boss），其次精英战将，否则最近妖灵
   */
  public findPriorityTarget(x: number, y: number, maxRange: number): EnemyEntity | null {
    let bestBoss: EnemyEntity | null = null;
    let bestBossDist = maxRange;
    let bestElite: EnemyEntity | null = null;
    let bestEliteDist = maxRange;
    let bestNormal: EnemyEntity | null = null;
    let bestNormalDist = maxRange;

    for (const e of this.enemies) {
      if (e.hp <= 0) continue;
      const d = Math.max(0, Math.hypot(e.x - x, e.y - y) - e.radius);
      if (d >= maxRange) continue;
      if (e.isBoss) {
        if (d < bestBossDist) {
          bestBossDist = d;
          bestBoss = e;
        }
      } else if (e.isElite) {
        if (d < bestEliteDist) {
          bestEliteDist = d;
          bestElite = e;
        }
      } else if (d < bestNormalDist) {
        bestNormalDist = d;
        bestNormal = e;
      }
    }
    return bestBoss ?? bestElite ?? bestNormal;
  }

  private spawnFootstepDust(x: number, y: number): void {
    const cap = this.ecoMode ? 90 : 220;
    if (this.particles.length >= cap) return;
    const skin = this.getActiveSkin();
    for (let i = 0; i < 2 && this.particles.length < cap; i++) {
      this.particles.push({
        x: x + (this.rng() - 0.5) * 14,
        y: y + (this.rng() - 0.5) * 5,
        vx: -this.playerVx * 0.14 + (this.rng() - 0.5) * 24,
        vy: -this.playerVy * 0.12 - 6 - this.rng() * 12,
        size: 2.6 + this.rng() * 2.2,
        color: i === 0 ? skin.palette.ringPrimary : skin.palette.ringSecondary,
        life: 0.28,
        maxLife: 0.28,
        shape: 'dust',
      });
    }
  }

  /**
   * 伤害飘字池（硬上限 + 同怪短时伤害合并 + 玩家可关数字飘字保留状态提示）
   */
  private pushFloatingText(ft: FloatingTextEntity): void {
    if (ft.isNumericDamage && !this.showDamageNumbers) return;
    // 同怪 100ms 内连续吃伤害直接累加合并，避免原地叠满屏幕数字拖慢帧率
    if (ft.isNumericDamage && ft.enemyId !== undefined && ft.numericValue !== undefined) {
      for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
        const prev = this.floatingTexts[i];
        if (
          prev.isNumericDamage &&
          prev.enemyId === ft.enemyId &&
          prev.maxLife - prev.life <= 0.1 &&
          prev.numericValue !== undefined
        ) {
          prev.numericValue += ft.numericValue;
          if (ft.crit) {
            prev.crit = true;
            prev.color = '#fde047';
          }
          prev.text = prev.crit ? `${prev.numericValue}!` : `${prev.numericValue}`;
          prev.life = Math.max(prev.life, ft.life * 0.85);
          return;
        }
      }
    }
    const maxCap = this.ecoMode ? 26 : 48;
    if (this.floatingTexts.length >= maxCap) {
      // 优先淘汰最旧的普通数字，保留暴击与重要文本提示
      const dropIdx = this.floatingTexts.findIndex((item) => item.isNumericDamage && !item.crit);
      if (dropIdx >= 0) {
        this.floatingTexts.splice(dropIdx, 1);
      } else if (ft.isNumericDamage && !ft.crit) {
        return;
      } else {
        this.floatingTexts.shift();
      }
    }
    this.floatingTexts.push(ft);
  }

  /**
   * 行业主流「近邻合并 + 地面硬上限 + 溢出吸收」金币掉落池（Brotato / 吸血鬼幸存者思路）
   * - 56px 内同类未吸取金币自动合体，画面不糊屏
   * - 场上达到上限（普通 45 / 流畅 30）后，后续金币价值直接吸收到最近金币中，玩家 1 分不亏！
   */
  public pushGoldPickup(x: number, y: number, value: number, magnetized = false): void {
    const mergeRadiusSq = 56 * 56;
    let goldCount = 0;
    let nearMatch: PickupEntity | null = null;
    let nearDistSq = mergeRadiusSq;
    let fallbackTarget: PickupEntity | null = null;
    let fallbackDistSq = Infinity;

    for (let i = 0; i < this.pickups.length; i++) {
      const pk = this.pickups[i];
      if (pk.kind !== 'gold') continue;
      goldCount += 1;
      const dx = pk.x - x;
      const dy = pk.y - y;
      const dSq = dx * dx + dy * dy;
      if (!pk.magnetized && dSq <= nearDistSq) {
        nearDistSq = dSq;
        nearMatch = pk;
      }
      if ((!pk.magnetized || magnetized) && dSq < fallbackDistSq) {
        fallbackDistSq = dSq;
        fallbackTarget = pk;
      }
    }

    if (nearMatch) {
      nearMatch.value += value;
      nearMatch.lifeSec = Math.max(nearMatch.lifeSec, 25);
      if (magnetized) nearMatch.magnetized = true;
      return;
    }

    const cap = this.ecoMode ? 30 : 45;
    if (goldCount >= cap) {
      const target = fallbackTarget ?? this.pickups.find((pk) => pk.kind === 'gold');
      if (target) {
        target.value += value;
        target.lifeSec = Math.max(target.lifeSec, 25);
        if (magnetized) target.magnetized = true;
        return;
      }
    }

    this.pickups.push({
      id: this.nextId++,
      kind: 'gold',
      x,
      y,
      value,
      magnetized,
      lifeSec: 25,
    });
  }

  /** 地面回血包上限池（普通 12 / 流畅 8，满池淘汰最旧） */
  public pushHealPickup(x: number, y: number, value: number): void {
    const cap = this.ecoMode ? 8 : 12;
    let healCount = 0;
    let oldestIdx = -1;
    for (let i = 0; i < this.pickups.length; i++) {
      if (this.pickups[i].kind === 'heal') {
        if (oldestIdx < 0) oldestIdx = i;
        healCount += 1;
      }
    }
    if (healCount >= cap && oldestIdx >= 0) {
      this.pickups.splice(oldestIdx, 1);
    }
    this.pickups.push({
      id: this.nextId++,
      kind: 'heal',
      x,
      y,
      value,
      magnetized: false,
      lifeSec: 25,
    });
  }

  /**
   * 玩家投射物 / 敌方弹幕分池硬上限（绝不互相挤掉，永远保护 Boss 核心弹幕）
   */
  public pushProjectile(proj: ProjectileEntity): void {
    if (!proj.fromEnemy) {
      const cap = this.ecoMode ? 95 : 150;
      let count = 0;
      let oldestIdx = -1;
      for (let i = 0; i < this.projectiles.length; i++) {
        if (!this.projectiles[i].fromEnemy) {
          if (oldestIdx < 0) oldestIdx = i;
          count += 1;
        }
      }
      if (count >= cap && oldestIdx >= 0) {
        this.projectiles.splice(oldestIdx, 1);
      }
      this.projectiles.push(proj);
      return;
    }

    const cap = this.ecoMode ? 55 : 85;
    let count = 0;
    let oldestNonCoreIdx = -1;
    for (let i = 0; i < this.projectiles.length; i++) {
      const p = this.projectiles[i];
      if (p.fromEnemy) {
        count += 1;
        if (oldestNonCoreIdx < 0 && !p.isBossCore) oldestNonCoreIdx = i;
      }
    }
    if (count >= cap) {
      if (oldestNonCoreIdx >= 0) {
        this.projectiles.splice(oldestNonCoreIdx, 1);
      } else if (!proj.isBossCore) {
        return;
      }
    }
    this.projectiles.push(proj);
  }

  private pushLightningBolt(bolt: LightningBoltEntity): void {
    const cap = this.ecoMode ? 12 : 22;
    if (this.lightningBolts.length >= cap) this.lightningBolts.shift();
    this.lightningBolts.push(bolt);
  }

  private pushShockwave(sw: ShockwaveRingEntity): void {
    // 同位置短时同类型冲击波去重合并，避免多把霰弹/手雷在同一像素叠加几十层半透明环
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const prev = this.shockwaves[i];
      if (prev.kind === sw.kind && prev.maxLife - prev.life <= 0.08) {
        const dx = prev.x - sw.x;
        const dy = prev.y - sw.y;
        if (dx * dx + dy * dy <= 36 * 36) {
          prev.maxRadius = Math.max(prev.maxRadius, sw.maxRadius);
          prev.life = Math.max(prev.life, sw.life);
          return;
        }
      }
    }
    const cap = this.ecoMode ? 8 : 14;
    if (this.shockwaves.length >= cap) this.shockwaves.shift();
    this.shockwaves.push(sw);
  }

  private pushBeam(beam: BeamEffectEntity): void {
    const cap = this.ecoMode ? 10 : 16;
    if (this.beams.length >= cap) this.beams.shift();
    this.beams.push(beam);
  }

  private pushSlashBurst(sb: SlashBurstEntity): void {
    const cap = this.ecoMode ? 8 : 14;
    if (this.slashBursts.length >= cap) this.slashBursts.shift();
    this.slashBursts.push(sb);
  }

  private pushAfterimage(ai: AfterimageEntity): void {
    const cap = this.ecoMode ? 8 : 12;
    if (this.afterimages.length >= cap) this.afterimages.shift();
    this.afterimages.push(ai);
  }

  private spawnBurstParticles(x: number, y: number, color: string, count: number): void {
    const cap = this.ecoMode ? 90 : 220;
    const actualCount = this.ecoMode ? Math.max(2, Math.ceil(count * 0.45)) : count;
    if (this.particles.length >= cap) return;
    for (let i = 0; i < actualCount && this.particles.length < cap; i++) {
      const a = this.rng() * Math.PI * 2;
      const spd = 60 + this.rng() * 170;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 2.2 + this.rng() * 3,
        color,
        life: 0.24 + this.rng() * 0.16,
        maxLife: 0.4,
        shape: 'spark',
      });
    }
  }

  private emitRing(x: number, y: number, color: string, maxRadius: number): void {
    const cap = this.ecoMode ? 90 : 220;
    if (this.particles.length >= cap) return;
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      size: maxRadius,
      color,
      life: 0.28,
      maxLife: 0.28,
      shape: 'ring',
    });
  }

  /**
   * 轨道 ①：定向弹簧后坐力（Directional Camera Kick）
   * 重武器击发或重击时沿反方向轻推镜头 2~3px 并平滑回弹，封顶 4.5px，零随机乱跳、纯厚重打击感
   */
  public triggerDirectionalKick(angle: number, pixels: number): void {
    if (!this.screenShakeEnabled) return;
    const nx = this.camKickX - Math.cos(angle) * pixels;
    const ny = this.camKickY - Math.sin(angle) * pixels;
    const len = Math.hypot(nx, ny);
    const maxKick = 4.5;
    if (len > maxKick) {
      this.camKickX = (nx / len) * maxKick;
      this.camKickY = (ny / len) * maxKick;
    } else {
      this.camKickX = nx;
      this.camKickY = ny;
    }
  }

  /**
   * 轨道 ②：GDC 经典 Trauma² 分级镜头冲击震动
   * - 120ms 防抖门控合并高频叠震，封顶 <= 1.0（最大 11px）
   * - 渲染端叠加平滑双频阻尼波 + 平方衰减 + 整数像素对齐，既有爽快震感又绝无卡顿错觉
   */
  public triggerShake(_durationSec: number, magnitude: number): void {
    if (!this.screenShakeEnabled) return;
    const incomingTrauma = Math.max(0.28, Math.min(1.0, magnitude / 11));
    if (this.shakeGateTimer > 0 && incomingTrauma <= this.shakeTrauma + 0.14) {
      return;
    }
    this.shakeTrauma = Math.min(1, Math.max(this.shakeTrauma, incomingTrauma));
    this.shakeTime = this.shakeTrauma / 2.8;
    this.shakeMagnitude = this.shakeTrauma * this.shakeTrauma * 11;
    this.shakeGateTimer = 0.12;
  }

  /**
   * 导出当前局内断点快照（仅在离散安全节点调用：进军械库/买卖刷新锁定后/祝福弹层/新波开始时）
   * 固化当前货架与祝福选项，兼顾崩溃/切后台续战与防 SL 刷商店
   */
  public exportRunCheckpoint(savedAt: number = Date.now()): RunCheckpoint | null {
    if (this.phase === 'menu' || this.phase === 'victory' || this.phase === 'defeat') {
      return null;
    }
    const resumePhase: RunResumePhase =
      this.phase === 'shop'
        ? 'shop'
        : this.phase === 'blessing'
          ? 'blessing'
          : 'combat_wave_start';

    return {
      version: 1,
      savedAt,
      resumePhase,
      chapterId: this.chapterId,
      endlessMode: this.endlessMode,
      crisisLevel: this.crisisLevel,
      dailyDateKey: this.dailyChallenge?.dateKey,
      waveIndex: this.waveIndex,
      activeHeroId: this.activeHeroId,
      activeSkinId: this.activeSkinId,
      gold: this.gold,
      playerHp: Math.max(1, Math.round(this.playerHp)),
      playerShieldCharges: this.playerShieldCharges,
      totalKills: this.totalKills,
      maxCombo: this.maxCombo,
      skillDamageDealt: Math.round(this.skillDamageDealt),
      revivedThisRun: this.revivedThisRun,
      endlessBossKills: this.endlessBossKills,
      lastClearedBossName: this.lastClearedBossName,
      elapsedSec: Math.round(this.elapsedSec * 10) / 10,
      goldBastionHpApplied: this.goldBastionHpApplied,
      stats: { ...this.stats },
      ownedItems: [...this.ownedItems],
      ownedBlessings: [...this.ownedBlessings],
      weapons: this.weapons.map((w) => ({
        defId: w.defId,
        tier: w.tier,
        overclockLevel: w.overclockLevel,
        damageDealt: Math.round(w.damageDealt),
      })),
      weaponKillsThisRun: { ...this.weaponKillsThisRun },
      weaponMaxTierThisRun: { ...this.weaponMaxTierThisRun },
      weaponMasteryLevels: { ...this.weaponMasteryLevels },
      shopOffers: this.shopOffers.map((o) => ({ ...o })),
      shopRerollCost: this.shopRerollCost,
      shopFreeRerollsUsed: this.shopFreeRerollsUsed,
      shopFreeRerollsTotalUsed: this.shopFreeRerollsTotalUsed,
      shopGoldRerollsUsed: this.shopGoldRerollsUsed,
      pendingBlessingIds: this.pendingBlessings.map((b) => b.id),
      blessingPicksRemaining: this.blessingPicksRemaining,
      blessingExtraAdsUsed: this.blessingExtraAdsUsed,
      blessingReturnPhase: this.blessingReturnPhase,
      blessingSource: this.blessingSource,
    };
  }

  /**
   * 从离散断点快照无损恢复一局游戏
   * - shop：原样恢复军械库与 4 张货架（含锁定与刷新频控计数）
   * - blessing：原样恢复 3 张祝福选项（若原返回态为 combat 则先干净初始化当前波次）
   * - combat_wave_start：干净开启当前波次并精确恢复战前血量（绝不重复触发过波回血）
   */
  public restoreRunCheckpoint(cp: RunCheckpoint): boolean {
    if (!cp || cp.version !== 1) return false;
    if (!(cp.chapterId in CHAPTERS) || !(cp.activeHeroId in HEROES)) return false;

    const hero = HEROES[cp.activeHeroId];
    const migratedSkinId = cp.activeSkinId === 'mecha_cat_eva' ? 'mecha_cat_neon' : cp.activeSkinId;
    const skin = resolveHeroSkin(hero.id, migratedSkinId);

    this.activeHeroId = hero.id;
    this.activeSkinId = skin.id;
    this.chapterId = cp.chapterId;
    this.endlessMode = Boolean(cp.endlessMode);
    this.dailyChallenge =
      typeof cp.dailyDateKey === 'string' && cp.dailyDateKey.length >= 8
        ? getDailyChallengeSpec(cp.dailyDateKey)
        : null;
    this.rng = this.dailyChallenge ? createSeededRng(this.dailyChallenge.seed) : this.baseRng;
    this.crisisLevel = this.endlessMode || this.dailyChallenge ? 0 : clampCrisisLevel(cp.crisisLevel ?? 0);
    this.dashMaxCooldown = hero.skill.cooldownSec;
    this.waveIndex = Math.max(0, Math.floor(Number(cp.waveIndex) || 0));
    if (!this.endlessMode) {
      this.waveIndex = Math.min(this.waveIndex, this.getTotalWavesInChapter() - 1);
    }

    this.stats = { ...this.createDefaultStats(), ...(cp.stats ?? {}) };
    this.goldBastionHpApplied = Math.max(0, Number(cp.goldBastionHpApplied) || 0);
    this.gold = Math.max(0, Math.floor(Number(cp.gold) || 0));
    this.totalKills = Math.max(0, Math.floor(Number(cp.totalKills) || 0));
    this.maxCombo = Math.max(0, Math.floor(Number(cp.maxCombo) || 0));
    this.comboCount = 0;
    this.comboTimer = 0;
    this.skillDamageDealt = Math.max(0, Number(cp.skillDamageDealt) || 0);
    this.revivedThisRun = Boolean(cp.revivedThisRun);
    this.endlessBossKills = Math.max(0, Math.floor(Number(cp.endlessBossKills) || 0));
    this.lastClearedBossName = typeof cp.lastClearedBossName === 'string' ? cp.lastClearedBossName : '';
    this.elapsedSec = Math.max(0, Number(cp.elapsedSec) || 0);
    this.paused = false;
    this.bossEnraged = false;
    this.eliteEscapedLastWave = false;
    this.playerSpeedBoostTimer = 0;
    this.playerSlowTimer = 0;
    this.playerOverdriveTimer = 0;
    this.playerOverdriveMax = 6.5;
    this.playerHealFlashTimer = 0;
    this.playerMagnetPulseTimer = 0;
    this.playerAltarFlashTimer = 0;
    this.playerTempShieldTimer = 0;
    this.lastArenaBanner = null;
    this.altarTickAccum = 0;
    this.ultCutInTimer = 0;
    this.swarmRushTriggered = false;
    this.swarmRushBannerTimer = 0;

    this.ownedItems = Array.isArray(cp.ownedItems)
      ? cp.ownedItems.filter((id) => typeof id === 'string')
      : [];
    this.ownedBlessings = Array.isArray(cp.ownedBlessings)
      ? cp.ownedBlessings.filter((id) => typeof id === 'string')
      : [];

    this.weaponKillsThisRun = {};
    if (cp.weaponKillsThisRun && typeof cp.weaponKillsThisRun === 'object') {
      for (const [wid, cnt] of Object.entries(cp.weaponKillsThisRun)) {
        if (wid in WEAPONS) this.weaponKillsThisRun[wid] = Math.max(0, Math.floor(Number(cnt) || 0));
      }
    }
    this.weaponMaxTierThisRun = {};
    if (cp.weaponMaxTierThisRun && typeof cp.weaponMaxTierThisRun === 'object') {
      for (const [wid, t] of Object.entries(cp.weaponMaxTierThisRun)) {
        if (wid in WEAPONS) {
          this.weaponMaxTierThisRun[wid] = Math.max(1, Math.min(4, Math.floor(Number(t) || 1))) as WeaponTier;
        }
      }
    }
    this.weaponMasteryLevels = {};
    if (cp.weaponMasteryLevels && typeof cp.weaponMasteryLevels === 'object') {
      for (const [wid, lv] of Object.entries(cp.weaponMasteryLevels)) {
        if (wid in WEAPONS) this.weaponMasteryLevels[wid] = Math.max(1, Math.floor(Number(lv) || 1));
      }
    }

    // 重建武器槽（保留阶位、超限级与累计伤害）
    this.weapons = [];
    if (Array.isArray(cp.weapons)) {
      for (const cw of cp.weapons.slice(0, MAX_WEAPONS)) {
        if (!cw || !(cw.defId in WEAPONS)) continue;
        const tier = Math.max(1, Math.min(4, Math.floor(Number(cw.tier) || 1))) as WeaponTier;
        const oc = tier === 4 ? Math.max(0, Math.floor(Number(cw.overclockLevel) || 0)) : 0;
        const status = this.addOrMergeWeapon(cw.defId, tier, false, false);
        if (status === 'equipped') {
          const added = this.weapons[this.weapons.length - 1];
          added.overclockLevel = oc;
          added.damageDealt = Math.max(0, Number(cw.damageDealt) || 0);
        }
      }
    }
    if (this.weapons.length === 0) {
      for (const sw of hero.starterWeapons) {
        this.addOrMergeWeapon(sw.defId, sw.tier, false, false);
      }
    }

    // 恢复商店固化货架（推进 nextId 防止 offerId 冲突）
    let maxOfferId = this.nextId;
    const itemIdSet = new Set(ITEMS.map((it) => it.id));
    this.shopOffers = Array.isArray(cp.shopOffers)
      ? cp.shopOffers
          .filter((o) => {
            if (!o || (o.kind !== 'weapon' && o.kind !== 'item')) return false;
            return o.kind === 'weapon' ? o.defId in WEAPONS : itemIdSet.has(o.defId);
          })
          .map((o) => {
            const oid = Math.max(1, Math.floor(Number(o.offerId) || this.nextId++));
            if (oid >= maxOfferId) maxOfferId = oid + 1;
            return {
              offerId: oid,
              kind: o.kind,
              defId: o.defId,
              tier: o.tier ? (Math.max(1, Math.min(4, Math.floor(o.tier))) as WeaponTier) : undefined,
              isOverclock: Boolean(o.isOverclock),
              price: Math.max(1, Math.floor(Number(o.price) || 1)),
              sold: Boolean(o.sold),
              locked: Boolean(o.locked),
            };
          })
      : [];
    this.nextId = Math.max(this.nextId, maxOfferId + 1);
    this.shopGoldRerollsUsed = Math.max(0, Math.floor(Number(cp.shopGoldRerollsUsed) || 0));
    this.shopRerollCost = Math.max(1, Math.floor(Number(cp.shopRerollCost) || this.getNextGoldRerollCost()));
    this.shopFreeRerollsUsed = Math.max(0, Math.floor(Number(cp.shopFreeRerollsUsed) || 0));
    this.shopFreeRerollsTotalUsed = Math.max(0, Math.floor(Number(cp.shopFreeRerollsTotalUsed) || 0));

    // 恢复祝福弹层
    const allBlessingsById = new Map<string, BlessingDef>();
    for (const b of BLESSINGS) allBlessingsById.set(b.id, b);
    for (const b of ENDLESS_APEX_BLESSINGS) allBlessingsById.set(b.id, b);
    this.pendingBlessings = Array.isArray(cp.pendingBlessingIds)
      ? cp.pendingBlessingIds
          .map((id) => allBlessingsById.get(id))
          .filter((b): b is BlessingDef => Boolean(b))
      : [];
    this.blessingPicksRemaining = Math.max(0, Math.floor(Number(cp.blessingPicksRemaining) || 0));
    this.blessingExtraAdsUsed = Math.max(0, Math.min(2, Math.floor(Number(cp.blessingExtraAdsUsed) || 0)));
    this.blessingReturnPhase = cp.blessingReturnPhase === 'shop' ? 'shop' : 'combat';
    this.blessingSource = cp.blessingSource === 'boss' ? 'boss' : 'elite';

    const targetHp = Math.max(1, Math.min(this.stats.maxHp, Math.round(Number(cp.playerHp) || this.stats.maxHp)));
    const targetShields = Math.max(
      0,
      Math.min(this.stats.phaseShieldMax, Math.floor(Number(cp.playerShieldCharges) || 0)),
    );

    const clearArenaEntities = () => {
      this.enemies = [];
      this.projectiles = [];
      this.arenaRewardOrbs = [];
      this.supplyCrates = [];
      this.riskAltar = null;
      this.pickups = [];
      this.particles = [];
      this.floatingTexts = [];
      this.afterimages = [];
      this.slashBursts = [];
      this.lightningBolts = [];
      this.beams = [];
      this.shockwaves = [];
      this.rotatingLasers = [];
      this.hazards = [];
      this.ultZones = [];
      this.playerX = this.arenaW / 2;
      this.playerY = this.arenaH / 2;
      this.playerVx = 0;
      this.playerVy = 0;
      this.scarf.reset(this.playerX, this.playerY - 4, this.playerFacingX);
      this.positionWeaponsForPreview();
    };

    if (cp.resumePhase === 'shop') {
      clearArenaEntities();
      this.playerHp = targetHp;
      this.playerShieldCharges = targetShields;
      if (this.shopOffers.length === 0) {
        this.generateShopOffers(true);
      }
      this.phase = 'shop';
      return true;
    }

    if (cp.resumePhase === 'blessing' && this.pendingBlessings.length > 0 && this.blessingPicksRemaining > 0) {
      if (this.blessingReturnPhase === 'shop') {
        clearArenaEntities();
        this.playerHp = targetHp;
        this.playerShieldCharges = targetShields;
      } else {
        this.startWave(this.waveIndex);
        this.playerHp = targetHp;
        this.playerShieldCharges = targetShields;
      }
      this.phase = 'blessing';
      return true;
    }

    // combat_wave_start（或祝福列表为空时安全回退）
    this.startWave(this.waveIndex);
    this.playerHp = targetHp;
    this.playerShieldCharges = targetShields;
    return true;
  }
}
