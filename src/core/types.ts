/**
 * 核心领域类型定义（纯 TypeScript，零 DOM 依赖）
 */

export type WeaponStyle = 'slash' | 'thrust' | 'ranged';
export type WeaponTier = 1 | 2 | 3 | 4;
export type WeaponAnimState = 'idle' | 'anticipation' | 'strike' | 'recovery';
export type WeaponTag = 'blade' | 'gun' | 'thunder' | 'arcane' | 'swift';
export type ElementType = 'fire' | 'ice' | 'thunder';
export type EliteAffix =
  | 'berserk'
  | 'frost_nova'
  | 'inferno'
  | 'storm_caller'
  | 'vanguard'
  | 'star_jelly'
  | 'neon_musician'
  | 'mohist_box'
  | 'qin_vanguard';
export type ProjectileShape =
  | 'orb'
  | 'bolt'
  | 'chakram'
  | 'beam'
  | 'wave'
  | 'thunder_lance'
  | 'flame_dagger'
  | 'crimson_wave';

export interface EliteAffixMeta {
  id: EliteAffix;
  label: string;
  /** 小 Boss 级独立精英战将名号 */
  championName: string;
  color: string;
  accentColor: string;
  desc: string;
  /** 仅在 DevVfxLab 实验室选秀区展示，未转正前不进入正式主线/无尽抽池 */
  labOnly?: boolean;
}

export interface SynergyTierInfo {
  threshold: 2 | 4 | 6;
  summary: string;
}

export interface SynergyDef {
  tag: WeaponTag;
  name: string;
  icon: string;
  color: string;
  tiers: [SynergyTierInfo, SynergyTierInfo, SynergyTierInfo];
}

export interface ActiveSynergyState {
  def: SynergyDef;
  count: number;
  activeLevel: 0 | 2 | 4 | 6;
}

export type HeroId =
  | 'star_cat'
  | 'flame_fox'
  | 'mecha_cat'
  | 'shadow_king'
  | 'frost_blade'
  | 'cyber_rabbit';
export type HeroSkillKind =
  | 'dash_slash'
  | 'flame_whirlwind'
  | 'emp_shockwave'
  | 'shadow_twin_slash'
  | 'frost_nova'
  | 'bullet_barrage';
export type SkinAccessory =
  | 'none'
  | 'sakura_ribbon'
  | 'gold_crown'
  | 'snow_crystal'
  | 'shrine_bell'
  | 'volt_horns'
  | 'astral_halo'
  | 'crimson_moon'
  | 'frost_lotus'
  | 'cyber_visor_ear';

export interface UnlockRule {
  /** 是否默认免费解锁 */
  free?: boolean;
  /** 通过进度自动解锁（满足任一即可） */
  killsRequired?: number;
  waveRequired?: number;
  clearsRequired?: number;
  /** 通关指定章节解锁（如 bamboo / shrine / void） */
  chapterClearRequired?: ChapterId;
  /** 无尽突围抵达指定层数解锁 */
  endlessWaveRequired?: number;
  /** 可消耗星尘直接兑换解锁（与进度/广告并存） */
  stardustCost?: number;
  /** 通过观看激励广告提前解锁所需次数 */
  adWatchesRequired?: number;
  /** 简短进度条件说明 */
  progressLabel: string;
}

export interface HeroSkinDef {
  id: string;
  heroId: HeroId;
  name: string;
  rarity: '经典' | '精致' | '传说';
  palette: {
    head: string;
    earInner: string;
    armor: string;
    armorStroke: string;
    chestCore: string;
    visorStart: string;
    visorMid: string;
    visorEnd: string;
    scarfCollar: string;
    cape: string;
    capeStroke: string;
    tail: string;
    tailTip: string;
    ringPrimary: string;
    ringSecondary: string;
    glowInner: string;
    glowOuter: string;
    paw: string;
    pawCuff: string;
    skillPrimary: string;
    skillSecondary: string;
    foreheadMark: string;
  };
  accessory: SkinAccessory;
  unlock: UnlockRule;
}

export interface HeroDef {
  id: HeroId;
  name: string;
  title: string;
  tagline: string;
  rarity: '初始' | '进阶' | '强力' | '稀有';
  defaultSkinId: string;
  starterWeapons: Array<{ defId: string; tier: WeaponTier }>;
  statBonuses: {
    maxHp?: number;
    damagePct?: number;
    attackSpeedPct?: number;
    moveSpeedPct?: number;
    critPct?: number;
    lifesteal?: number;
    armor?: number;
    pickupRangePct?: number;
    dodgePct?: number;
    bonusPierce?: number;
  };
  statBadges: string[];
  skill: {
    kind: HeroSkillKind;
    icon: string;
    name: string;
    cooldownSec: number;
    description: string;
  };
  unlock: UnlockRule;
}

export interface Vec2 {
  x: number;
  y: number;
}

export interface WeaponDef {
  id: string;
  name: string;
  style: WeaponStyle;
  tags: WeaponTag[];
  color: string;
  accentColor: string;
  baseDamage: number;
  cooldownSec: number;
  range: number;
  knockback: number;
  critChance: number;
  price: number;
  /** 近战武器长度或远程武器炮身长度 */
  visualLength: number;
  /** 远程专属 */
  projectileCount?: number;
  spreadRad?: number;
  projectileSpeed?: number;
  pierce?: number;
  projectileShape?: ProjectileShape;
  /** 爆炸弹药溅射半径（如雷鸣手雷） */
  explosiveRadius?: number;
  /** 自带连锁闪电目标数（如磁暴电弧圈） */
  chainTargets?: number;
  /** 近战挥砍弧度（rad） */
  swingArc?: number;
  /** 武器附带属性（火/冰/雷，用于触发电浆爆/淬裂/磁锁共鸣） */
  element?: ElementType;
  /** 3 阶紫色质变词条说明 */
  evolutionT3?: string;
  /** 4 阶金色终极质变词条说明 */
  evolutionT4?: string;
  description: string;
}

export interface EquippedWeapon {
  uid: number;
  defId: string;
  tier: WeaponTier;
  /** V1.22 满 4 阶后的温和线性超限锻造等级（0=普通，1+=神话+1/+2...，借鉴 Limit Break：每级线性 +10% 武器基伤） */
  overclockLevel: number;
  cooldownTimer: number;
  /** 当前武器世界坐标（环身挂载点） */
  mountX: number;
  mountY: number;
  /** 实际瞄准角（平滑插值） */
  aimAngle: number;
  /** 最终渲染角（叠加蓄力/挥砍/后坐力） */
  renderAngle: number;
  /** 突刺或后坐力沿 aimAngle 方向的偏移（正=前刺，负=后坐） */
  offsetAlongAim: number;
  /** 弹簧速度（后坐力阻尼回弹） */
  recoilVel: number;
  /** 枪口/杖尖闪光计时 */
  muzzleFlashTimer: number;
  /** 3 阶段攻击动画状态机 */
  animState: WeaponAnimState;
  animTimer: number;
  swingDir: 1 | -1;
  attackTargetAngle: number;
  hitIdsThisSwing: Set<number>;
  /** 用于绘制丝滑多边形刀光残影（Smear）的历史角度队列 */
  angleHistory: number[];
  /** 本局累计造成伤害（用于暂停界面 DPS 与 MVP 统计） */
  damageDealt: number;
  /** 累计开火次数（用于 6 枪械齐射计数） */
  shotsFired: number;
  /** 持续激光武器专属状态（聚能激光柱：平滑扫射光束 + 错峰周期跳伤） */
  laserActiveTimer?: number;
  laserMaxDuration?: number;
  laserTickTimer?: number;
  laserBeamCount?: number;
  laserBeamAngle?: number;
  laserBeamLen?: number;
  /** 持续放电武器专属状态（磁暴电弧圈：实时锁敌追踪 + 持续链式放电 + 平稳周期跳伤） */
  arcActive?: boolean;
  arcTickTimer?: number;
  arcChainPoints?: Vec2[];
  arcPulseCount?: number;
}

export type ItemRarity = 'common' | 'rare' | 'epic';

export type ItemPassiveTag =
  | 'bunker_gyro'
  | 'thorns_capacitor'
  | 'gold_overdrive'
  | 'nova_battery'
  | 'chain_detonator'
  | 'auto_drone_pod'
  | 'ult_echo_core'
  | 'momentum_boots'
  | 'wave_interest'
  | 'guardian_aegis';

export interface ItemDef {
  id: string;
  name: string;
  icon: string;
  price: number;
  description: string;
  /** V1.34 品质、叠层上限与通用机制钩子（杜绝无限叠加与散落硬编码） */
  rarity?: ItemRarity;
  maxStacks?: number;
  passiveTag?: ItemPassiveTag;
  passiveSummary?: string;
  effects: {
    maxHp?: number;
    damagePct?: number;
    attackSpeedPct?: number;
    moveSpeedPct?: number;
    critPct?: number;
    lifesteal?: number;
    armor?: number;
    pickupRangePct?: number;
    dodgePct?: number;
    skillCdPct?: number;
    goldBonusPct?: number;
    bonusPierce?: number;
    waveBonusGold?: number;
  };
}

export type EnemyKind =
  | 'slime'
  | 'bat'
  | 'samurai'
  | 'wolf'
  | 'mage'
  | 'golem'
  | 'parasol'
  | 'lantern'
  | 'turret'
  | 'splitter'
  | 'assassin'
  | 'frost_archer'
  | 'loot_goblin'
  | 'boss'
  | 'boss_samurai'
  | 'boss_fox'
  | 'boss_catgod'
  | 'boss_zhulong'
  | 'boss_spider'
  | 'boss_astrolabe'
  | 'boss_taotie'
  | 'boss_twins'
  | 'boss_xuanwu';

export type ChapterId = 'bamboo' | 'shrine' | 'void';

export type CrisisLevel = 0 | 1 | 2 | 3 | 4 | 5;

export type WaveType = 'normal' | 'elite' | 'horde' | 'boss';

export interface BlessingDef {
  id: string;
  name: string;
  tag: string;
  color: string;
  description: string;
  /** V1.23 可堆叠硬上限（借鉴《土豆兄弟》道具持有上限，防止无限叠加导致平方爆炸） */
  maxStacks?: number;
  effects: {
    maxHp?: number;
    damagePct?: number;
    attackSpeedPct?: number;
    moveSpeedPct?: number;
    critPct?: number;
    lifesteal?: number;
    armor?: number;
    dodgePct?: number;
    skillCdPct?: number;
    pickupRangePct?: number;
    goldBonusPct?: number;
    bonusPierce?: number;
    burnOnCrit?: boolean;
    healOnSkill?: number;
    healOnGold?: boolean;
    /** V1.22 经典无尽首领圣遗物词条（借鉴《土豆兄弟》缓步动物/衬垫/土豆发射器 & 《雨中冒险2》穿甲弹） */
    phaseShieldStacks?: number;
    goldToHpRate?: number;
    hpToDamageRatio?: number;
    bossDamagePct?: number;
    damageTakenPct?: number;
  };
}

export interface HazardZoneEntity {
  id: number;
  x: number;
  y: number;
  radius: number;
  delaySec: number;
  maxDelaySec: number;
  damage: number;
  color: string;
  detonated: boolean;
}

export interface EnemyDef {
  kind: EnemyKind;
  name: string;
  baseHp: number;
  speed: number;
  damage: number;
  radius: number;
  goldDrop: number;
  color: string;
  accent: string;
  isBoss?: boolean;
  /** 仅在 DevVfxLab 实验室选秀区展示，未转正前不进入正式图鉴与常规刷怪池 */
  labOnly?: boolean;
}

export interface EnemyEntity {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  radius: number;
  goldDrop: number;
  facingX: 1 | -1;
  walkPhase: number;
  flashTimer: number;
  hitSquash: number;
  knockVx: number;
  knockVy: number;
  /** 技能/蓄力状态机（用于狼扑击、秘术师举杖、骨兵挥刀、Boss横扫） */
  aiState: 'chase' | 'charge' | 'action';
  aiTimer: number;
  aimAngle: number;
  attackSwing: number;
  isBoss: boolean;
  isElite?: boolean;
  eliteAffix?: EliteAffix;
  eliteSkillTimer?: number;
  eliteDashChainLeft?: number;
  /** 独立精英小 Boss 当前蓄力招式标记（驱动精准地面预警与双技能轮替） */
  eliteChargeSkill?: 'primary' | 'secondary';
  shieldTimer?: number;
  isSummonedMinion?: boolean;
  slowTimer?: number;
  burnTimer?: number;
  burnDps?: number;
  burnTickAccum?: number;
  shockTimer?: number;
  stunTimer?: number;
  shatterTimer?: number;
  bossPhase?: 1 | 2 | 3;
  phaseTransitionTimer?: number;
  bossDashChainLeft?: number;
  bossPylon?: boolean;
  /** V1.25 首领 P2 召唤的轻型职能副官（不掉星辰宝箱，击杀触发回血/大招充能/首领破防） */
  isBossLieutenant?: boolean;
  /** V1.25 击破首领副官后触发的破防易伤剩余时长（秒，首领额外承受 +22% 伤害） */
  bossBreakTimer?: number;
  cloakAlpha?: number;
  blinkTargetX?: number;
  blinkTargetY?: number;
  killedBySkill?: boolean;
  lastHitWeaponDefId?: string;
  /** 单体属性共鸣内置冷却（ICD，0.55s 防高频多弹道无限连环淬裂/电浆爆） */
  elementReactionCd?: number;
  /** 最近一次受击方向角、元素与暴击标记（驱动 0.09s 受击方向星闪与元素受击描边，零额外实体开销） */
  lastHitAngle?: number;
  lastHitElement?: ElementType;
  lastHitCrit?: boolean;
  /** 首领戏剧化出场动画倒计时（降临高度缓动 + 地面召唤法阵） */
  bossIntroTimer?: number;
  bossIntroMax?: number;
  /** 首领 3 阶段自然挥砍/甩尾/炮击/施法 + 终极大招蓄势/爆发/喘息状态机 */
  bossAnim?:
    | 'idle'
    | 'windup'
    | 'slash'
    | 'tail_whip'
    | 'cast'
    | 'cannon'
    | 'recover'
    | 'ult_charge'
    | 'ult_active'
    | 'exhaust';
  bossAnimTimer?: number;
  bossAnimMax?: number;
  bossAnimAngle?: number;
  bossSlashDir?: 1 | -1;
  bossSkillIdx?: number;
  /** 首领 4 拍电影级终极大招计时与拍次状态 */
  bossUltTimer?: number;
  bossUltMax?: number;
  bossUltBeat?: number;
  /** 烛龙星虺 9 节实时物理链体节坐标（头节跟随本体，其余 8 节定长柔性跟随） */
  bossSegments?: Array<{ x: number; y: number }>;
  /** 首领可破坏战术子节点（日月星珠 / 彩灯傀儡茧 / 望舒月灵伴生体 / 脉冲机关鸟） */
  bossNodeKind?: 'sun_orb' | 'lantern_cocoon' | 'moon_twin' | 'mech_bird';
  bossNodeOwnerId?: number;
  bossNodeTimer?: number;
  bossNodeMaxTimer?: number;
  /** 日月双灵轮换护盾状态（sun=曦和开盾 / moon=望舒开盾 / none=双体均可输出）与连线增幅标记 */
  twinShieldSide?: 'sun' | 'moon' | 'none';
  twinSynergyActive?: boolean;
  /** 玄武穹盾 / 秦铠重卫正面朝向角（支持正面重盾减伤 + 绕背爆核暴击！） */
  shieldFacingAngle?: number;
  /** 饕餮三连撞墙过热眩晕 / 玄武散热破核窗口标记 */
  overheatTimer?: number;
  /** 黄金盗宝怪逃跑倒计时与挨打爆币冷却 */
  goblinEscapeTimer?: number;
  goblinEscapeMax?: number;
  goblinHitDropCd?: number;
  /** 霓虹乐伎护盾连线目标 ID 与友军受护盾/回血增益倒计时 */
  healerLinkTargetIds?: number[];
  healerBuffTimer?: number;
  /** 引力脉冲（蓬莱星母 / 浑天星仪）可视化与力场状态 */
  gravityPulseTimer?: number;
  gravityPulseMode?: 'pull' | 'push';
  /** 烛龙吞珠白昼狂暴倒计时 */
  bossFrenzyTimer?: number;
  /** 主线章节中段首领标记（2 阶段紧凑血量，击破必掉金色祝福并推进波次） */
  isMidBoss?: boolean;
  /** V1.47 双王协战标记（0.62× 血量、AI 大招令牌错峰释放、单王倒下后触发残存狂暴） */
  isDuoBoss?: boolean;
  /** 双王站位序号（0=主王左侧，1=副王右侧） */
  duoBossSlot?: 0 | 1;
  /** 残存者赋能狂暴状态（搭档倒下后开启纯粹 1v1 决战） */
  survivorBoosted?: boolean;
}

export interface AstrolabeZoneEntity {
  id: number;
  x: number;
  y: number;
  radius: number;
  /** 翡翠生门扇区中心角（弧度） */
  safeAngle: number;
  /** 翡翠生门半角宽度（默认 PI/8 = 22.5°，总宽 45°） */
  safeHalfAngle: number;
  sectorCount: number;
  rotation: number;
  warmupSec: number;
  maxWarmupSec: number;
  detonateLife: number;
  maxDetonateLife: number;
  detonated: boolean;
  damage: number;
  sourceBossId: number;
}

export interface BossTelegraphLine {
  id: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  halfWidth: number;
  color: string;
  accentColor: string;
  style: 'dimensional_cut' | 'orbital_grid' | 'phantom_sword';
  warmupSec: number;
  maxWarmupSec: number;
  detonateLife: number;
  maxDetonateLife: number;
  detonated: boolean;
  damage: number;
}

export interface BossDeathEffect {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  radius: number;
  facingX: 1 | -1;
  color: string;
  accentColor: string;
  life: number;
  maxLife: number;
  burstStage: number;
}

export interface RotatingLaserEntity {
  id: number;
  sourceEnemyId: number;
  x: number;
  y: number;
  angle: number;
  angularVel: number;
  length: number;
  count: number;
  color: string;
  warmupSec: number;
  life: number;
  maxLife: number;
  damage: number;
}

export interface ProjectileEntity {
  id: number;
  fromEnemy: boolean;
  isBossCore?: boolean;
  sourceWeaponUid?: number;
  sourceWeaponDefId?: string;
  tier?: WeaponTier;
  element?: ElementType;
  splitsOnHit?: boolean;
  chillsPlayer?: boolean;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  angle: number;
  damage: number;
  radius: number;
  color: string;
  pierceLeft: number;
  hitIds: Set<number>;
  lifeSec: number;
  knockback: number;
  critChance: number;
  explosiveRadius?: number;
  shape?: ProjectileShape;
  homing?: boolean;
  /** 雷霆枪芒剩余可召唤天降落雷的次数（防多穿透同帧无限爆雷） */
  maxSkyStrikesLeft?: number;
  /** 浑天星仪「时停星弹阵」延迟冻结与二次加速爆发参数 */
  freezeDelaySec?: number;
  freezeHoldSec?: number;
  freezeBurstSpeed?: number;
}

export interface BeamEffectEntity {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  coreColor: string;
  width: number;
  life: number;
  maxLife: number;
}

export interface ShockwaveRingEntity {
  x: number;
  y: number;
  maxRadius: number;
  color: string;
  accentColor: string;
  life: number;
  maxLife: number;
  kind:
    | 'ring'
    | 'plasma'
    | 'emp_blast'
    | 'react_overload'
    | 'react_quench'
    | 'react_maglock'
    | 'frost_star'
    | 'flame_vortex'
    | 'arcane_hex'
    | 'void_rift'
    | 'crimson_moon';
  rotation: number;
}

export interface LightningBoltEntity {
  points: Vec2[];
  color: string;
  life: number;
  maxLife: number;
  width: number;
}

export interface PickupEntity {
  id: number;
  kind: 'gold' | 'heal' | 'chest';
  x: number;
  y: number;
  value: number;
  magnetized: boolean;
  lifeSec: number;
}

export interface ParticleEntity {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  shape: 'circle' | 'spark' | 'ring' | 'dust';
}

export interface FloatingTextEntity {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  crit: boolean;
  life: number;
  maxLife: number;
  enemyId?: number;
  numericValue?: number;
  isNumericDamage?: boolean;
}

export interface AfterimageEntity {
  x: number;
  y: number;
  facingX: 1 | -1;
  color: string;
  life: number;
  maxLife: number;
}

export interface SlashBurstEntity {
  x: number;
  y: number;
  angle: number;
  radius: number;
  spread: number;
  color: string;
  life: number;
  maxLife: number;
}

export type UltZoneKind =
  | 'thunder_storm'
  | 'frost_domain'
  | 'flame_vortex'
  | 'bullet_storm'
  | 'shadow_singularity';

export interface UltimateZoneEntity {
  id: number;
  kind: UltZoneKind;
  x: number;
  y: number;
  radius: number;
  color: string;
  accentColor: string;
  life: number;
  maxLife: number;
  tickTimer: number;
  tickInterval: number;
  damage: number;
  followPlayer: boolean;
  rotation: number;
  pulsesDone: number;
  /** 是否在持续期间锁定大招冷却与再次施法（默认 true；影皇脱手影阵为 false，释放即进 CD） */
  blocksCooldown?: boolean;
}

export type ArenaCrateReward = 'magnet' | 'heal' | 'overdrive';

/** V1.35 霓虹补给晶箱（击碎触发全屏吸金磁铁 / 纳米修复 / 过载狂飙） */
export interface ArenaCrateEntity {
  id: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  radius: number;
  reward: ArenaCrateReward;
  lifeSec: number;
  maxLifeSec: number;
  pulsePhase: number;
  flashTimer: number;
}

/** V1.35 风险契约祭坛（可选站圈 1.8s 献血换高额军械库金币，绝不致死） */
export interface RiskAltarEntity {
  x: number;
  y: number;
  radius: number;
  hpCostPct: number;
  goldReward: number;
  holdSec: number;
  targetHoldSec: number;
  activated: boolean;
  lifeSec: number;
}

/** 补给箱击碎后飞向主角的能量飞星（杜绝屏外流弹静默触发无感知） */
export interface ArenaRewardOrbEntity {
  id: number;
  reward: ArenaCrateReward;
  startX: number;
  startY: number;
  ctrlX: number;
  ctrlY: number;
  x: number;
  y: number;
  elapsed: number;
  duration: number;
  trail: Array<{ x: number; y: number }>;
}

/** 场地道具 / 祭坛触发后的轻量顶部提示事件（供战斗 HUD 非阻塞微横幅与血条脉冲同步） */
export interface ArenaBannerEvent {
  id: number;
  kind: 'heal' | 'overdrive' | 'magnet' | 'altar';
  title: string;
  detail: string;
  accent: string;
  createdAt: number;
}

export interface ShopOffer {
  offerId: number;
  kind: 'weapon' | 'item';
  defId: string;
  tier?: WeaponTier;
  /** V1.21 六神装智能商店生成的「超限锻造核心」标识 */
  isOverclock?: boolean;
  price: number;
  sold: boolean;
  locked: boolean;
}

export type GamePhase = 'menu' | 'combat' | 'shop' | 'blessing' | 'victory' | 'defeat';

export interface PlayerStats {
  maxHp: number;
  damageMult: number;
  attackSpeedMult: number;
  moveSpeed: number;
  critBonus: number;
  lifesteal: number;
  armor: number;
  pickupRange: number;
  dodgeChance: number;
  skillCdMult: number;
  goldBonusPct: number;
  bonusPierce: number;
  waveBonusGold: number;
  burnOnCrit: boolean;
  healOnSkill: number;
  healOnGold: boolean;
  /** V1.22 经典无尽构筑属性（无连乘爆炸，无百分比扣血） */
  phaseShieldMax: number;
  goldToHpRate: number;
  hpToDamageRatio: number;
  bossDamagePct: number;
  damageTakenMult: number;
}

export type RunResumePhase = 'shop' | 'blessing' | 'combat_wave_start';

export interface RunCheckpointWeapon {
  defId: string;
  tier: WeaponTier;
  overclockLevel: number;
  damageDealt: number;
}

/**
 * 局内离散安全节点断点快照（借鉴《土豆兄弟》波次/商店节点架构，100% 零 DOM 纯 JSON，防 SL 固化货架）
 */
export interface RunCheckpoint {
  version: 1;
  savedAt: number;
  resumePhase: RunResumePhase;
  chapterId: ChapterId;
  endlessMode: boolean;
  /** V1.34 星穹危机难度等级（0-5，旧断点缺省为 0） */
  crisisLevel?: CrisisLevel;
  /** V1.35 每日异变特训日期键（用于断点续战无损恢复今日固定种子与词条） */
  dailyDateKey?: string;
  waveIndex: number;
  activeHeroId: HeroId;
  activeSkinId: string;
  gold: number;
  playerHp: number;
  playerShieldCharges: number;
  totalKills: number;
  maxCombo: number;
  skillDamageDealt: number;
  revivedThisRun: boolean;
  endlessBossKills: number;
  lastClearedBossName: string;
  elapsedSec: number;
  goldBastionHpApplied: number;
  stats: PlayerStats;
  ownedItems: string[];
  ownedBlessings: string[];
  weapons: RunCheckpointWeapon[];
  weaponKillsThisRun: Record<string, number>;
  weaponMaxTierThisRun: Record<string, WeaponTier>;
  weaponMasteryLevels: Record<string, number>;
  // 军械库防 SL 固化货架与广告/金币频控计数
  shopOffers: ShopOffer[];
  shopRerollCost: number;
  shopFreeRerollsUsed: number;
  shopFreeRerollsTotalUsed: number;
  shopGoldRerollsUsed: number;
  // 祝福选择防 SL 固化选项
  pendingBlessingIds: string[];
  blessingPicksRemaining: number;
  blessingExtraAdsUsed: number;
  blessingReturnPhase: 'combat' | 'shop';
  blessingSource: 'elite' | 'boss';
}
