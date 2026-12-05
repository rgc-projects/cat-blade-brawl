import { SoundEvent } from '@core/GameEngine';

export type BgmMode = 'silent' | 'menu' | 'combat' | 'boss';
export type BgmTheme = 'bamboo' | 'shrine' | 'void' | 'endless';

type LeadTimbre = 'guzheng' | 'shamisen' | 'acid' | 'supersaw' | 'erhu' | 'choir' | 'brass';
type AccentTimbre = 'flute' | 'bell' | 'clang' | 'sparkle' | 'clapper' | 'gong' | 'brass_hit';
type DrumStyle =
  | 'bamboo'
  | 'shrine'
  | 'industrial'
  | 'trance'
  | 'boss_samurai'
  | 'boss_fox'
  | 'boss_catgod'
  | 'boss_endless';

interface TrackSpec {
  title: string;
  bpm: number;
  lead: number[]; // 64 steps (4 bars)
  bass: number[]; // 64 steps (4 bars)
  arp: number[]; // 32 steps
  chords: number[][]; // 4 bars
  leadTimbre: LeadTimbre;
  accentTimbre: AccentTimbre;
  drumStyle: DrumStyle;
  bassGrit: number;
  darkPad: boolean;
  /** 是否为半拍重型史诗 Boss 曲（决定旋律持续时长、呼吸空间与过门力度） */
  majesticBoss?: boolean;
}

interface ThemeSoundtrack {
  menu: TrackSpec;
  combat: TrackSpec;
  boss: TrackSpec;
}

export interface MusicCatalogEntry {
  theme: BgmTheme;
  mapName: string;
  bossName: string;
  styleTag: string;
  instruments: string;
  menuTitle: string;
  combatTitle: string;
  bossTitle: string;
  bossDesc: string;
}

export const MUSIC_CATALOG: MusicCatalogEntry[] = [
  {
    theme: 'bamboo',
    mapName: 'CH.01 夜竹幽林',
    bossName: '竹林影武者',
    styleTag: 'D 五声 / 剑豪对决',
    instruments: '古筝 · 竹笛 · 战鼓太鼓 · 击柝木梆',
    menuTitle: '夜竹霓虹',
    combatTitle: '猫刃疾走',
    bossTitle: '影刃断月（影武者专属）',
    bossDesc: '116→127 BPM 肃杀武士决斗：重型太鼓战鼓 + 木梆断喝 + 凄厉弓弦长音，P2/P3 刀光爆发',
  },
  {
    theme: 'shrine',
    mapName: 'CH.02 霓虹神殿',
    bossName: '九尾炎灵狐',
    styleTag: 'E 都节 / 妖狐祭典',
    instruments: '三味线 · 神殿风铃 · 青铜古钟 · 幽灵圣咏',
    menuTitle: '绯红鸟居',
    combatTitle: '神殿狂祭',
    bossTitle: '九尾绯祭（炎灵狐专属）',
    bossDesc: '124→135 BPM 魅惑狂乱妖狐舞曲：3-3-2 切分妖舞三味线 + 神殿青铜大钟 + 幽暗唱诗管风琴',
  },
  {
    theme: 'void',
    mapName: 'CH.03 赛博虚空',
    bossName: '零号机械猫神',
    styleTag: 'C 工业暗黑 / 机械神谕',
    instruments: '末日重铜管 · 大教堂管风琴 · 工业铁砧 · Acid',
    menuTitle: '深空矩阵',
    combatTitle: '数据突入',
    bossTitle: '零号神谕（机械猫神专属）',
    bossDesc: '104→115 BPM 巨神降临半拍史诗：毁灭级铜管 BWAAM + 宏大教堂管风琴 + 沉重机械踏步重锤',
  },
  {
    theme: 'endless',
    mapName: '∞ 无尽突围',
    bossName: '星穹试炼首领',
    styleTag: 'A 小调 / 星穹超限',
    instruments: 'Supersaw 领奏 · 星光钟 · 极速 Trance 鼓',
    menuTitle: '星穹备战',
    combatTitle: '无尽狂潮',
    bossTitle: '星穹霸主（无尽首领）',
    bossDesc: '130→141 BPM 英雄燃向试炼：明亮飙升合成铜管 + 史诗和声托举 + 极限冲榜律动',
  },
];

// ============================================================================
// 4 大地图 × 3 模式（共 12 首独立编曲）
// V1.20 彻底重写全部 Boss 战曲：告别“战斗曲简单加速”，按每个 Boss 性格与战斗机制量身定制！
// ============================================================================

const SOUNDTRACKS: Record<BgmTheme, ThemeSoundtrack> = {
  // --------------------------------------------------------------------------
  // CH.01 夜竹幽林 · Boss：竹林鬼武者
  // --------------------------------------------------------------------------
  bamboo: {
    menu: {
      title: '夜竹霓虹',
      bpm: 96,
      leadTimbre: 'guzheng',
      accentTimbre: 'flute',
      drumStyle: 'bamboo',
      bassGrit: 0,
      darkPad: false,
      chords: [
        [146.83, 220.0, 261.63, 329.63],
        [116.54, 174.61, 220.0, 293.66],
        [130.81, 196.0, 220.0, 261.63],
        [110.0, 146.83, 196.0, 220.0],
      ],
      lead: [
        293.66, 0, 0, 349.23, 440.0, 0, 523.25, 0, 440.0, 0, 0, 392.0, 349.23, 0, 0, 0,
        349.23, 0, 0, 440.0, 587.33, 0, 523.25, 0, 440.0, 0, 392.0, 0, 349.23, 0, 293.66, 0,
        392.0, 0, 440.0, 0, 523.25, 0, 587.33, 0, 698.46, 0, 587.33, 0, 523.25, 0, 440.0, 0,
        440.0, 0, 0, 392.0, 349.23, 0, 392.0, 0, 440.0, 0, 0, 0, 349.23, 0, 0, 0,
      ],
      bass: [
        73.42, 0, 0, 0, 0, 0, 110.0, 0, 73.42, 0, 0, 0, 0, 0, 0, 0,
        58.27, 0, 0, 0, 0, 0, 87.31, 0, 58.27, 0, 0, 0, 0, 0, 0, 0,
        65.41, 0, 0, 0, 0, 0, 98.0, 0, 65.41, 0, 0, 0, 0, 0, 0, 0,
        55.0, 0, 0, 0, 0, 0, 82.41, 0, 55.0, 0, 0, 0, 65.41, 0, 0, 0,
      ],
      arp: [
        293.66, 440.0, 523.25, 587.33, 293.66, 440.0, 523.25, 698.46,
        233.08, 349.23, 440.0, 587.33, 233.08, 349.23, 440.0, 523.25,
        261.63, 392.0, 440.0, 523.25, 261.63, 392.0, 523.25, 587.33,
        220.0, 329.63, 392.0, 440.0, 220.0, 349.23, 440.0, 523.25,
      ],
    },
    combat: {
      title: '猫刃疾走',
      bpm: 128,
      leadTimbre: 'guzheng',
      accentTimbre: 'flute',
      drumStyle: 'bamboo',
      bassGrit: 160,
      darkPad: false,
      chords: [
        [146.83, 220.0, 293.66, 349.23],
        [116.54, 174.61, 233.08, 293.66],
        [146.83, 220.0, 261.63, 349.23],
        [130.81, 196.0, 220.0, 261.63],
      ],
      lead: [
        587.33, 0, 523.25, 440.0, 587.33, 0, 698.46, 0, 587.33, 0, 523.25, 440.0, 392.0, 0, 440.0, 0,
        440.0, 0, 523.25, 587.33, 698.46, 0, 587.33, 523.25, 440.0, 0, 392.0, 349.23, 440.0, 0, 0, 0,
        587.33, 0, 698.46, 0, 880.0, 0, 783.99, 698.46, 880.0, 0, 1046.5, 0, 880.0, 0, 783.99, 698.46,
        783.99, 0, 698.46, 587.33, 698.46, 0, 587.33, 523.25, 587.33, 0, 523.25, 440.0, 523.25, 587.33, 440.0, 0,
      ],
      bass: [
        73.42, 0, 146.83, 73.42, 73.42, 0, 146.83, 73.42, 73.42, 0, 146.83, 73.42, 87.31, 0, 110.0, 73.42,
        58.27, 0, 116.54, 58.27, 58.27, 0, 116.54, 58.27, 65.41, 0, 130.81, 65.41, 65.41, 0, 130.81, 65.41,
        73.42, 0, 146.83, 73.42, 73.42, 0, 146.83, 87.31, 87.31, 0, 174.61, 87.31, 73.42, 0, 146.83, 73.42,
        65.41, 0, 130.81, 65.41, 65.41, 0, 130.81, 65.41, 55.0, 0, 110.0, 55.0, 65.41, 73.42, 82.41, 110.0,
      ],
      arp: [
        293.66, 440.0, 587.33, 440.0, 293.66, 523.25, 587.33, 523.25,
        233.08, 349.23, 440.0, 349.23, 261.63, 392.0, 523.25, 392.0,
        293.66, 440.0, 698.46, 587.33, 349.23, 523.25, 698.46, 523.25,
        261.63, 392.0, 523.25, 392.0, 220.0, 329.63, 440.0, 523.25,
      ],
    },
    // Boss 专属《影刃断月》：116 BPM 肃杀武士决斗！沉稳厚重太鼓 + 击柝木梆 + 凄厉弓弦长音（绝不急促！）
    boss: {
      title: '影刃断月',
      bpm: 116,
      leadTimbre: 'erhu',
      accentTimbre: 'clapper',
      drumStyle: 'boss_samurai',
      bassGrit: 220,
      darkPad: true,
      majesticBoss: true,
      chords: [
        [146.83, 220.0, 293.66], // D5 肃杀空五度
        [155.56, 233.08, 311.13], // Eb5 幽暗半音压迫
        [130.81, 196.0, 261.63], // C5 拔刀蓄势
        [110.0, 164.81, 220.0], // A5 决胜回转
      ],
      // 宽广呼吸感、带着悲壮与杀意的武士弓弦主旋律（大长音 + 剑气滑音，与 16 分碎音彻底拉开气质）
      lead: [
        // Bar 1: D5 凝视拔刀 -> Eb5 寒刃出鞘 -> D5 沉降
        587.33, 0, 0, 0, 622.25, 0, 587.33, 0, 440.0, 0, 0, 0, 0, 0, 392.0, 0,
        // Bar 2: Eb5 压境 -> C5 -> D5 剑影回旋
        622.25, 0, 0, 0, 587.33, 0, 523.25, 0, 440.0, 0, 0, 466.16, 440.0, 0, 0, 0,
        // Bar 3: A5 鬼刃断月凄厉制高点！
        880.0, 0, 0, 0, 932.33, 0, 880.0, 0, 783.99, 0, 0, 698.46, 587.33, 0, 0, 0,
        // Bar 4: 血樱落刃下行收势
        622.25, 0, 587.33, 0, 523.25, 0, 440.0, 0, 466.16, 0, 440.0, 0, 392.0, 0, 440.0, 0,
      ],
      // 沉稳武士低音持续脉冲（留白有力，配合太鼓重击）
      bass: [
        73.42, 0, 0, 0, 73.42, 0, 73.42, 0, 73.42, 0, 0, 0, 110.0, 0, 73.42, 0,
        77.78, 0, 0, 0, 77.78, 0, 77.78, 0, 77.78, 0, 0, 0, 73.42, 0, 65.41, 0,
        65.41, 0, 0, 0, 65.41, 0, 98.0, 0, 73.42, 0, 0, 0, 87.31, 0, 73.42, 0,
        55.0, 0, 0, 0, 55.0, 0, 55.0, 0, 77.78, 0, 73.42, 0, 65.41, 0, 55.0, 0,
      ],
      // P2/P3 解锁的凌厉拔刀古筝切分伴奏
      arp: [
        293.66, 0, 440.0, 587.33, 311.13, 0, 440.0, 587.33,
        311.13, 0, 466.16, 622.25, 293.66, 0, 440.0, 587.33,
        261.63, 0, 392.0, 523.25, 293.66, 0, 440.0, 587.33,
        220.0, 0, 349.23, 440.0, 233.08, 0, 392.0, 440.0,
      ],
    },
  },

  // --------------------------------------------------------------------------
  // CH.02 霓虹神殿 · Boss：九尾炎魔狐
  // --------------------------------------------------------------------------
  shrine: {
    menu: {
      title: '绯红鸟居',
      bpm: 100,
      leadTimbre: 'shamisen',
      accentTimbre: 'bell',
      drumStyle: 'shrine',
      bassGrit: 0,
      darkPad: true,
      chords: [
        [164.81, 246.94, 329.63, 349.23],
        [174.61, 261.63, 329.63, 440.0],
        [130.81, 196.0, 246.94, 329.63],
        [123.47, 185.0, 246.94, 311.13],
      ],
      lead: [
        329.63, 0, 349.23, 0, 440.0, 0, 493.88, 0, 523.25, 0, 493.88, 440.0, 349.23, 0, 329.63, 0,
        349.23, 0, 440.0, 0, 523.25, 0, 659.25, 0, 523.25, 0, 493.88, 0, 440.0, 0, 0, 0,
        659.25, 0, 698.46, 0, 659.25, 523.25, 493.88, 0, 440.0, 0, 493.88, 523.25, 493.88, 0, 349.23, 0,
        329.63, 0, 311.13, 0, 329.63, 0, 493.88, 0, 440.0, 0, 349.23, 0, 329.63, 0, 0, 0,
      ],
      bass: [
        82.41, 0, 0, 0, 0, 0, 123.47, 0, 82.41, 0, 0, 0, 0, 0, 0, 0,
        87.31, 0, 0, 0, 0, 0, 130.81, 0, 87.31, 0, 0, 0, 0, 0, 0, 0,
        65.41, 0, 0, 0, 0, 0, 98.0, 0, 65.41, 0, 0, 0, 0, 0, 0, 0,
        61.74, 0, 0, 0, 0, 0, 92.5, 0, 61.74, 0, 0, 0, 77.78, 0, 0, 0,
      ],
      arp: [
        329.63, 349.23, 493.88, 523.25, 329.63, 440.0, 493.88, 659.25,
        349.23, 440.0, 523.25, 659.25, 349.23, 440.0, 523.25, 698.46,
        261.63, 329.63, 493.88, 523.25, 261.63, 392.0, 493.88, 659.25,
        246.94, 311.13, 392.0, 493.88, 246.94, 329.63, 440.0, 493.88,
      ],
    },
    combat: {
      title: '神殿狂祭',
      bpm: 132,
      leadTimbre: 'shamisen',
      accentTimbre: 'bell',
      drumStyle: 'shrine',
      bassGrit: 210,
      darkPad: true,
      chords: [
        [164.81, 246.94, 329.63, 392.0],
        [174.61, 261.63, 349.23, 440.0],
        [130.81, 196.0, 261.63, 329.63],
        [123.47, 185.0, 246.94, 311.13],
      ],
      lead: [
        659.25, 0, 698.46, 659.25, 493.88, 0, 523.25, 493.88, 440.0, 0, 493.88, 523.25, 659.25, 0, 0, 0,
        698.46, 0, 659.25, 523.25, 493.88, 0, 440.0, 349.23, 329.63, 0, 440.0, 493.88, 523.25, 0, 493.88, 0,
        659.25, 0, 698.46, 0, 880.0, 0, 987.77, 880.0, 1046.5, 0, 987.77, 880.0, 698.46, 0, 659.25, 0,
        698.46, 659.25, 523.25, 493.88, 523.25, 0, 659.25, 0, 493.88, 0, 622.25, 0, 659.25, 493.88, 349.23, 0,
      ],
      bass: [
        82.41, 0, 164.81, 82.41, 82.41, 0, 164.81, 87.31, 82.41, 0, 164.81, 82.41, 123.47, 0, 130.81, 82.41,
        87.31, 0, 174.61, 87.31, 87.31, 0, 174.61, 87.31, 65.41, 0, 130.81, 65.41, 65.41, 0, 130.81, 82.41,
        82.41, 0, 164.81, 82.41, 110.0, 0, 164.81, 110.0, 130.81, 0, 196.0, 130.81, 87.31, 0, 174.61, 87.31,
        65.41, 0, 130.81, 65.41, 61.74, 0, 123.47, 61.74, 61.74, 0, 123.47, 61.74, 77.78, 82.41, 98.0, 123.47,
      ],
      arp: [
        329.63, 349.23, 493.88, 659.25, 329.63, 440.0, 523.25, 659.25,
        349.23, 440.0, 523.25, 698.46, 261.63, 329.63, 493.88, 523.25,
        329.63, 493.88, 659.25, 698.46, 440.0, 523.25, 659.25, 880.0,
        261.63, 349.23, 493.88, 659.25, 246.94, 311.13, 493.88, 622.25,
      ],
    },
    // Boss 专属《九尾绯祭》：124 BPM 魅惑狂乱妖狐舞曲（3-3-2 妖舞切分 + 青铜大钟 + 幽灵唱诗管风琴 + 摇曳三味线！）
    boss: {
      title: '九尾绯祭',
      bpm: 124,
      leadTimbre: 'choir',
      accentTimbre: 'gong',
      drumStyle: 'boss_fox',
      bassGrit: 250,
      darkPad: true,
      majesticBoss: true,
      chords: [
        [164.81, 246.94, 329.63, 349.23], // Em(b9) 妖火缭绕
        [174.61, 261.63, 349.23, 440.0], // Fmaj 绯红盛放
        [130.81, 196.0, 261.63, 311.13], // C / D# 妖异减七
        [123.47, 185.0, 246.94, 311.13], // B7 魅惑终结
      ],
      // 妖狐幽灵唱诗主旋律（带有华丽摇曳的 3-3-2 祭典舞步，妩媚又致命！）
      lead: [
        // Bar 1: E5 -> F5 妖媚半音起舞 -> B4 顿挫 -> C5
        659.25, 0, 0, 698.46, 0, 0, 659.25, 0, 493.88, 0, 0, 523.25, 0, 0, 493.88, 0,
        // Bar 2: F5 -> A5 狐火腾空 -> G#? 不，都节 B5 诡谲悬停
        698.46, 0, 0, 880.0, 0, 0, 698.46, 0, 659.25, 0, 0, 622.25, 0, 0, 659.25, 0,
        // Bar 3: C6 -> B5 -> A5 业火华彩高潮！
        1046.5, 0, 0, 987.77, 0, 0, 880.0, 0, 698.46, 0, 0, 659.25, 0, 0, 880.0, 0,
        // Bar 4: D#5 妖狐尖笑导音强悬念回落 E5
        698.46, 0, 659.25, 0, 622.25, 0, 0, 0, 493.88, 0, 523.25, 0, 622.25, 0, 659.25, 0,
      ],
      // 3-3-2 祭典摇曳贝斯线（与普通战斗 4/4 完全不同的狐狸舞步律动！）
      bass: [
        82.41, 0, 0, 82.41, 0, 0, 87.31, 0, 82.41, 0, 0, 123.47, 0, 0, 87.31, 0,
        87.31, 0, 0, 87.31, 0, 0, 130.81, 0, 82.41, 0, 0, 77.78, 0, 0, 82.41, 0,
        65.41, 0, 0, 65.41, 0, 0, 98.0, 0, 87.31, 0, 0, 82.41, 0, 0, 65.41, 0,
        61.74, 0, 0, 61.74, 0, 0, 77.78, 0, 61.74, 0, 92.5, 0, 123.47, 0, 61.74, 0,
      ],
      // 妖狐三味线旋舞伴奏（P1 轻点、P2/P3 狂乱翻飞）
      arp: [
        329.63, 349.23, 0, 493.88, 523.25, 0, 659.25, 493.88,
        349.23, 440.0, 0, 523.25, 698.46, 0, 659.25, 523.25,
        261.63, 329.63, 0, 493.88, 659.25, 0, 880.0, 659.25,
        246.94, 311.13, 0, 493.88, 622.25, 0, 659.25, 493.88,
      ],
    },
  },

  // --------------------------------------------------------------------------
  // CH.03 赛博虚空 · Boss：零号机械猫神
  // --------------------------------------------------------------------------
  void: {
    menu: {
      title: '深空矩阵',
      bpm: 92,
      leadTimbre: 'acid',
      accentTimbre: 'clang',
      drumStyle: 'industrial',
      bassGrit: 120,
      darkPad: true,
      chords: [
        [130.81, 155.56, 196.0, 233.08],
        [138.59, 174.61, 207.65, 261.63],
        [103.83, 130.81, 155.56, 196.0],
        [98.0, 130.81, 146.83, 196.0],
      ],
      lead: [
        261.63, 0, 311.13, 0, 392.0, 0, 349.23, 0, 311.13, 0, 277.18, 0, 261.63, 0, 0, 0,
        277.18, 0, 311.13, 0, 415.3, 0, 392.0, 0, 349.23, 0, 311.13, 0, 277.18, 0, 261.63, 0,
        523.25, 0, 466.16, 0, 415.3, 0, 392.0, 0, 349.23, 0, 311.13, 0, 392.0, 0, 0, 0,
        392.0, 0, 349.23, 0, 311.13, 0, 277.18, 0, 261.63, 0, 196.0, 0, 261.63, 0, 0, 0,
      ],
      bass: [
        65.41, 0, 0, 65.41, 0, 0, 98.0, 0, 65.41, 0, 0, 0, 69.3, 0, 0, 0,
        69.3, 0, 0, 69.3, 0, 0, 103.83, 0, 69.3, 0, 0, 0, 65.41, 0, 0, 0,
        51.91, 0, 0, 51.91, 0, 0, 77.78, 0, 51.91, 0, 0, 0, 58.27, 0, 0, 0,
        49.0, 0, 0, 49.0, 0, 0, 73.42, 0, 49.0, 0, 58.27, 0, 65.41, 0, 0, 0,
      ],
      arp: [
        261.63, 311.13, 392.0, 523.25, 261.63, 311.13, 415.3, 392.0,
        277.18, 349.23, 415.3, 554.37, 277.18, 349.23, 415.3, 523.25,
        207.65, 261.63, 311.13, 392.0, 207.65, 261.63, 349.23, 311.13,
        196.0, 261.63, 293.66, 392.0, 196.0, 233.08, 311.13, 392.0,
      ],
    },
    combat: {
      title: '数据突入',
      bpm: 134,
      leadTimbre: 'acid',
      accentTimbre: 'clang',
      drumStyle: 'industrial',
      bassGrit: 280,
      darkPad: true,
      chords: [
        [130.81, 196.0, 261.63, 311.13],
        [138.59, 207.65, 277.18, 349.23],
        [103.83, 155.56, 207.65, 261.63],
        [98.0, 146.83, 196.0, 246.94],
      ],
      lead: [
        523.25, 0, 554.37, 523.25, 392.0, 0, 466.16, 0, 523.25, 0, 622.25, 554.37, 523.25, 0, 392.0, 0,
        554.37, 0, 523.25, 466.16, 415.3, 0, 392.0, 0, 349.23, 0, 392.0, 415.3, 392.0, 0, 0, 0,
        622.25, 0, 698.46, 0, 783.99, 0, 830.61, 783.99, 698.46, 0, 622.25, 554.37, 523.25, 0, 622.25, 0,
        783.99, 0, 698.46, 622.25, 554.37, 0, 523.25, 466.16, 415.3, 0, 392.0, 466.16, 523.25, 0, 392.0, 0,
      ],
      bass: [
        65.41, 65.41, 130.81, 65.41, 65.41, 0, 130.81, 69.3, 65.41, 65.41, 130.81, 65.41, 98.0, 0, 116.54, 65.41,
        69.3, 69.3, 138.59, 69.3, 69.3, 0, 138.59, 69.3, 58.27, 58.27, 116.54, 58.27, 65.41, 0, 98.0, 65.41,
        51.91, 51.91, 103.83, 51.91, 51.91, 0, 103.83, 51.91, 58.27, 58.27, 116.54, 58.27, 65.41, 0, 130.81, 65.41,
        49.0, 49.0, 98.0, 49.0, 49.0, 0, 98.0, 49.0, 58.27, 65.41, 69.3, 77.78, 98.0, 0, 116.54, 65.41,
      ],
      arp: [
        261.63, 311.13, 392.0, 523.25, 277.18, 349.23, 415.3, 554.37,
        261.63, 392.0, 466.16, 622.25, 233.08, 311.13, 392.0, 523.25,
        207.65, 261.63, 311.13, 415.3, 233.08, 293.66, 349.23, 466.16,
        196.0, 246.94, 293.66, 392.0, 261.63, 311.13, 392.0, 523.25,
      ],
    },
    // Boss 专属《零号神谕》：104→110→116 BPM 巨型机械神明半拍末日史诗！
    // 彻底抛弃急促 160 BPM 电音！用末日铜管 BWAAM + 宏大教堂管风琴圣咏 + 半拍机械巨步重锤营造神明压迫感！
    boss: {
      title: '零号神谕',
      bpm: 104,
      leadTimbre: 'brass',
      accentTimbre: 'brass_hit',
      drumStyle: 'boss_catgod',
      bassGrit: 340,
      darkPad: true,
      majesticBoss: true,
      chords: [
        [130.81, 196.0, 261.63, 311.13], // Cm 机械神殿威仪
        [138.59, 207.65, 277.18, 349.23], // Db 末日半音降临
        [103.83, 155.56, 207.65, 261.63], // Ab 苍穹审判
        [98.0, 146.83, 196.0, 246.94], // G 终焉圣谕
      ],
      // 史诗神明慢板铜管/圣咏旋律（大长音、大跨度五度与半音，庄严、恐怖、极具巨物感！）
      lead: [
        // Bar 1: C4 庄严宣告 -> G4 巍峨升起 -> Eb4 冰冷凝视
        261.63, 0, 0, 0, 0, 0, 392.0, 0, 311.13, 0, 0, 0, 0, 0, 277.18, 0,
        // Bar 2: Db4 轨道炮充能 -> F4 -> Eb4 -> C4 重压
        277.18, 0, 0, 0, 349.23, 0, 311.13, 0, 261.63, 0, 0, 0, 0, 0, 196.0, 0,
        // Bar 3: Ab4 神罚天降宏大长音 -> G4 -> Eb4 -> F4
        415.3, 0, 0, 0, 0, 0, 392.0, 0, 311.13, 0, 0, 0, 349.23, 0, 392.0, 0,
        // Bar 4: B4 末日审判高音撕裂 -> C5 巨神归位
        493.88, 0, 0, 0, 0, 0, 523.25, 0, 392.0, 0, 0, 0, 311.13, 0, 277.18, 0,
      ],
      // 巨神沉重踏步超低音（C1/C2 缓慢如山岳崩塌，绝不乱跳！）
      bass: [
        65.41, 0, 0, 0, 0, 0, 65.41, 0, 65.41, 0, 0, 0, 0, 0, 69.3, 0,
        69.3, 0, 0, 0, 0, 0, 69.3, 0, 65.41, 0, 0, 0, 49.0, 0, 65.41, 0,
        51.91, 0, 0, 0, 0, 0, 51.91, 0, 58.27, 0, 0, 0, 65.41, 0, 51.91, 0,
        49.0, 0, 0, 0, 0, 0, 49.0, 0, 49.0, 0, 58.27, 0, 65.41, 0, 69.3, 0,
      ],
      // 轨道瞄准冷酷数字脉动（P2/P3 作为高频科技底纹衬托巨神铜管，不喧宾夺主）
      arp: [
        261.63, 0, 392.0, 523.25, 261.63, 0, 311.13, 392.0,
        277.18, 0, 415.3, 554.37, 277.18, 0, 349.23, 415.3,
        207.65, 0, 311.13, 415.3, 207.65, 0, 261.63, 392.0,
        196.0, 0, 293.66, 392.0, 246.94, 0, 392.0, 493.88,
      ],
    },
  },

  // --------------------------------------------------------------------------
  // ∞ 无尽突围 · Boss：星穹霸主（英雄试炼）
  // --------------------------------------------------------------------------
  endless: {
    menu: {
      title: '星穹备战',
      bpm: 110,
      leadTimbre: 'supersaw',
      accentTimbre: 'sparkle',
      drumStyle: 'trance',
      bassGrit: 80,
      darkPad: false,
      chords: [
        [220.0, 261.63, 329.63, 392.0],
        [174.61, 220.0, 261.63, 329.63],
        [130.81, 196.0, 261.63, 329.63],
        [196.0, 246.94, 293.66, 392.0],
      ],
      lead: [
        440.0, 0, 523.25, 0, 659.25, 0, 587.33, 0, 523.25, 0, 493.88, 0, 440.0, 0, 0, 0,
        349.23, 0, 440.0, 0, 523.25, 0, 659.25, 0, 587.33, 0, 523.25, 0, 440.0, 0, 0, 0,
        523.25, 0, 587.33, 0, 659.25, 0, 783.99, 0, 880.0, 0, 783.99, 0, 659.25, 0, 587.33, 0,
        587.33, 0, 659.25, 0, 783.99, 0, 659.25, 0, 587.33, 0, 523.25, 0, 493.88, 0, 0, 0,
      ],
      bass: [
        55.0, 0, 110.0, 0, 55.0, 0, 110.0, 0, 55.0, 0, 110.0, 0, 65.41, 0, 82.41, 0,
        87.31, 0, 174.61, 0, 87.31, 0, 174.61, 0, 87.31, 0, 174.61, 0, 73.42, 0, 87.31, 0,
        65.41, 0, 130.81, 0, 65.41, 0, 130.81, 0, 65.41, 0, 130.81, 0, 73.42, 0, 82.41, 0,
        98.0, 0, 196.0, 0, 98.0, 0, 196.0, 0, 98.0, 0, 146.83, 0, 123.47, 0, 110.0, 0,
      ],
      arp: [
        440.0, 523.25, 659.25, 880.0, 440.0, 523.25, 659.25, 783.99,
        349.23, 440.0, 523.25, 698.46, 349.23, 440.0, 523.25, 659.25,
        261.63, 329.63, 392.0, 523.25, 261.63, 392.0, 523.25, 659.25,
        293.66, 392.0, 493.88, 587.33, 293.66, 392.0, 493.88, 783.99,
      ],
    },
    combat: {
      title: '无尽狂潮',
      bpm: 136,
      leadTimbre: 'supersaw',
      accentTimbre: 'sparkle',
      drumStyle: 'trance',
      bassGrit: 220,
      darkPad: false,
      chords: [
        [220.0, 261.63, 329.63, 440.0],
        [174.61, 220.0, 261.63, 349.23],
        [130.81, 196.0, 261.63, 329.63],
        [196.0, 246.94, 293.66, 392.0],
      ],
      lead: [
        880.0, 0, 783.99, 659.25, 783.99, 0, 880.0, 0, 1046.5, 0, 880.0, 783.99, 659.25, 0, 587.33, 0,
        659.25, 0, 783.99, 880.0, 1046.5, 0, 880.0, 783.99, 659.25, 0, 523.25, 587.33, 659.25, 0, 0, 0,
        1046.5, 0, 1174.66, 0, 1318.5, 0, 1174.66, 1046.5, 1174.66, 0, 1318.5, 0, 1567.98, 0, 1318.5, 1174.66,
        1046.5, 0, 880.0, 783.99, 880.0, 0, 1046.5, 0, 1174.66, 0, 1046.5, 880.0, 783.99, 880.0, 659.25, 0,
      ],
      bass: [
        55.0, 0, 110.0, 55.0, 55.0, 0, 110.0, 55.0, 55.0, 0, 110.0, 55.0, 65.41, 0, 82.41, 55.0,
        87.31, 0, 174.61, 87.31, 87.31, 0, 174.61, 87.31, 87.31, 0, 174.61, 87.31, 73.42, 0, 87.31, 73.42,
        65.41, 0, 130.81, 65.41, 65.41, 0, 130.81, 65.41, 65.41, 0, 130.81, 65.41, 73.42, 0, 82.41, 65.41,
        98.0, 0, 196.0, 98.0, 98.0, 0, 196.0, 98.0, 82.41, 0, 164.81, 82.41, 98.0, 110.0, 123.47, 82.41,
      ],
      arp: [
        440.0, 523.25, 659.25, 880.0, 440.0, 659.25, 783.99, 1046.5,
        349.23, 440.0, 523.25, 698.46, 349.23, 523.25, 659.25, 880.0,
        261.63, 392.0, 523.25, 659.25, 329.63, 523.25, 659.25, 783.99,
        392.0, 493.88, 587.33, 783.99, 329.63, 440.0, 587.33, 783.99,
      ],
    },
    // 无尽 Boss《星穹霸主》：130→135→140 BPM 宏大英雄终极对决（克制不乱飙，高亢铜管+圣咏）
    boss: {
      title: '星穹霸主',
      bpm: 130,
      leadTimbre: 'supersaw',
      accentTimbre: 'brass_hit',
      drumStyle: 'boss_endless',
      bassGrit: 280,
      darkPad: true,
      majesticBoss: true,
      chords: [
        [220.0, 261.63, 329.63, 440.0],
        [174.61, 220.0, 261.63, 349.23],
        [196.0, 246.94, 293.66, 392.0],
        [164.81, 207.65, 246.94, 329.63],
      ],
      lead: [
        440.0, 0, 0, 523.25, 659.25, 0, 0, 587.33, 659.25, 0, 0, 0, 880.0, 0, 783.99, 0,
        698.46, 0, 0, 659.25, 587.33, 0, 523.25, 0, 659.25, 0, 0, 0, 0, 0, 587.33, 0,
        783.99, 0, 0, 880.0, 987.77, 0, 880.0, 0, 1046.5, 0, 0, 0, 987.77, 0, 880.0, 0,
        830.61, 0, 0, 783.99, 659.25, 0, 830.61, 0, 987.77, 0, 880.0, 0, 830.61, 0, 659.25, 0,
      ],
      bass: [
        55.0, 0, 0, 55.0, 110.0, 0, 55.0, 0, 55.0, 0, 0, 55.0, 82.41, 0, 73.42, 0,
        87.31, 0, 0, 87.31, 174.61, 0, 87.31, 0, 87.31, 0, 0, 87.31, 73.42, 0, 65.41, 0,
        98.0, 0, 0, 98.0, 196.0, 0, 98.0, 0, 98.0, 0, 0, 98.0, 87.31, 0, 82.41, 0,
        82.41, 0, 0, 82.41, 164.81, 0, 82.41, 0, 82.41, 0, 98.0, 0, 103.83, 0, 82.41, 0,
      ],
      arp: [
        440.0, 0, 523.25, 659.25, 440.0, 0, 659.25, 880.0,
        349.23, 0, 440.0, 523.25, 349.23, 0, 523.25, 698.46,
        392.0, 0, 493.88, 587.33, 392.0, 0, 587.33, 783.99,
        329.63, 0, 415.3, 493.88, 329.63, 0, 493.88, 659.25,
      ],
    },
  },
};

const GOLD_COMBO_RATIOS = [1, 1.06, 1.122, 1.189, 1.26, 1.335, 1.414, 1.498];

interface BgmSynthGraph {
  sidechainBus: GainNode;
  drumBus: GainNode;
  reverbSend: GainNode | null;
  delaySend: GainNode | null;
  delayNode: DelayNode | null;
  noiseBuffer: AudioBuffer | null;
  saturationCurve: Float32Array<ArrayBuffer> | null;
  lightweight: boolean;
  attachCleanup: boolean;
}

interface CachedBgmEntry {
  buffer: AudioBuffer;
  loopStart: number;
  loopEnd: number;
  engine: 'static-mp3' | 'offline-baked';
}

export const BGM_MP3_PAD_SEC = 0.25;
const MAX_BAKED_BGM_CACHE = 8;

export interface StaticBgmTrackMeta {
  key: string;
  fileName: string;
  theme: BgmTheme;
  mode: Exclude<BgmMode, 'silent'>;
  bossPhase: 1 | 2 | 3;
}

export function listAllBgmTrackSpecs(): StaticBgmTrackMeta[] {
  const themes: BgmTheme[] = ['bamboo', 'shrine', 'void', 'endless'];
  const list: StaticBgmTrackMeta[] = [];
  for (const theme of themes) {
    list.push({ key: `${theme}:menu:1`, fileName: `${theme}_menu_p1.mp3`, theme, mode: 'menu', bossPhase: 1 });
    list.push({ key: `${theme}:combat:1`, fileName: `${theme}_combat_p1.mp3`, theme, mode: 'combat', bossPhase: 1 });
    for (const phase of [1, 2, 3] as const) {
      list.push({
        key: `${theme}:boss:${phase}`,
        fileName: `${theme}_boss_p${phase}.mp3`,
        theme,
        mode: 'boss',
        bossPhase: phase,
      });
    }
  }
  return list;
}

/**
 * V1.27 大厂级静态 MP3 预烘焙原声 + 零爆音移动端 Web Audio 引擎
 * - 优先加载打包在 ./audio/bgm/*.mp3 的静态预烘焙立体声循环音轨（含 0.25s 周期不变嵌入缓冲窗，彻底规避各手机 MP3 编码延迟导致的循环接缝停顿）
 * - 支持智能预测预加载（大厅预载战斗曲、战斗预载 Boss P1、Boss P1→P2→P3 逐阶预载），切曲 0ms 秒响 + 零实时合成 CPU 占空比
 * - 若静态资源不可用则无缝降级到 OfflineAudioContext 离线烘焙或轻量实时合成
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private bgmDuckGain: GainNode | null = null;
  private realtimeGraph: BgmSynthGraph | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private saturationCurve: Float32Array<ArrayBuffer> | null = null;

  private readonly bgmCache = new Map<string, CachedBgmEntry>();
  private readonly pendingLoads = new Map<string, Promise<CachedBgmEntry | null>>();
  private readonly rawMp3Cache = new Map<string, ArrayBuffer>();
  private readonly pendingFetches = new Map<string, Promise<ArrayBuffer | null>>();
  private activeBgmSource: AudioBufferSourceNode | null = null;
  private activeBgmSourceGain: GainNode | null = null;
  private activeBgmKey: string | null = null;
  private activeBgmTheme: BgmTheme | null = null;
  private activeBgmMode: Exclude<BgmMode, 'silent'> | null = null;
  private activeBgmStartedAt = 0;
  private activeBgmStartOffset = 0;
  private activeBgmLoopStart = 0;
  private activeBgmLoopEnd = 0;
  private outgoingBgm: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
  private bgmRenderToken = 0;
  private bgmPlaybackEngine: 'idle' | 'static-mp3' | 'offline-baked' | 'realtime' = 'idle';

  private activeSfxVoices = 0;
  private readonly mobileAudio: boolean = SoundEngine.detectMobileAudio();

  private muted = false;
  private bgmEnabled = true;
  private adMuted = false;
  private bgMuted = false;
  private sfxVolume = 0.85;
  private bgmVolume = 0.75;
  private lastAt = new Map<string, number>();

  private bgmMode: BgmMode = 'silent';
  private bgmTheme: BgmTheme = 'bamboo';
  private bossPhase: 1 | 2 | 3 = 1;
  private bgmTimer: ReturnType<typeof setInterval> | null = null;
  private bgmStep = 0;
  private nextNoteTime = 0;
  private unlocked = false;

  private goldComboStep = 0;
  private lastGoldAt = 0;

  private static detectMobileAudio(): boolean {
    if (typeof globalThis === 'undefined') return false;
    const g = globalThis as unknown as { tap?: unknown; wx?: unknown };
    if (g.tap || g.wx) return true;
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      if (window.matchMedia('(pointer: coarse)').matches) return true;
    }
    if (typeof navigator !== 'undefined') {
      if ((navigator.maxTouchPoints ?? 0) > 0) return true;
      if (/Android|iPhone|iPad|iPod|Mobile|MicroMessenger/i.test(navigator.userAgent ?? '')) return true;
    }
    return false;
  }

  public getBgmPlaybackEngine(): 'idle' | 'static-mp3' | 'offline-baked' | 'realtime' {
    return this.bgmPlaybackEngine;
  }

  public getBakedCacheSize(): number {
    return this.bgmCache.size;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public isBgmEnabled(): boolean {
    return this.bgmEnabled;
  }

  public isRunning(): boolean {
    return Boolean(this.ctx && this.ctx.state === 'running');
  }

  public getMusicMode(): BgmMode {
    return this.bgmMode;
  }

  public getMusicTheme(): BgmTheme {
    return this.bgmTheme;
  }

  public getBossPhase(): 1 | 2 | 3 {
    return this.bossPhase;
  }

  public getCurrentTrackTitle(): string {
    return this.getActiveTrack().title;
  }

  public getSfxVolume(): number {
    return this.sfxVolume;
  }

  public getBgmVolume(): number {
    return this.bgmVolume;
  }

  public setVolumes(bgmVol: number, sfxVol: number): void {
    this.bgmVolume = Math.max(0, Math.min(1, bgmVol));
    this.sfxVolume = Math.max(0, Math.min(1, sfxVol));
    this.applyBusGains();
    this.syncBgmLoop();
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    this.applyBusGains();
    this.syncBgmLoop();
    return this.muted;
  }

  public toggleBgm(): boolean {
    this.bgmEnabled = !this.bgmEnabled;
    if (this.bgmEnabled) this.unlockAudio();
    this.applyBusGains();
    this.syncBgmLoop();
    return this.bgmEnabled;
  }

  public setAdMuted(flag: boolean): void {
    this.adMuted = flag;
    this.applyBusGains();
    this.syncBgmLoop();
  }

  public setBackgroundMuted(flag: boolean): void {
    this.bgMuted = flag;
    if (this.ctx) {
      if (flag && this.ctx.state === 'running') void this.ctx.suspend();
      else if (!flag && !this.muted && !this.adMuted && this.ctx.state === 'suspended') void this.ctx.resume();
    }
    this.applyBusGains();
    this.syncBgmLoop();
  }

  public unlockAudio(): void {
    this.unlocked = true;
    const ctx = this.ensureCtx();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().then(() => {
        this.applyBusGains();
        this.syncBgmLoop();
      });
    }
    this.applyBusGains();
    this.syncBgmLoop();
  }

  /**
   * 原子化设置当前 BGM 主题 / 模式 / Boss 阶段（避免分步调用产生中间态误切与瞬时爆音）
   * - 同主题 Boss 战中仅 bossPhase 演进时，自动启用拍点对齐 + 同小节同拍位置无缝衔接
   */
  public setMusicState(theme: BgmTheme, mode: BgmMode, bossPhase = 1): void {
    const clamped: 1 | 2 | 3 = mode === 'boss' ? (bossPhase >= 3 ? 3 : bossPhase === 2 ? 2 : 1) : 1;
    const sameTheme = this.bgmTheme === theme;
    const sameMode = this.bgmMode === mode;
    const samePhase = this.bossPhase === clamped;
    if (sameTheme && sameMode && samePhase) return;

    const isSameBossPhaseAdvance = sameTheme && sameMode && mode === 'boss' && !samePhase;
    this.bgmTheme = theme;
    this.bgmMode = mode;
    this.bossPhase = clamped;
    if (!isSameBossPhaseAdvance) {
      this.bgmStep = 0;
      if (this.ctx) this.nextNoteTime = this.ctx.currentTime + 0.05;
    }
    this.syncDelayTime();
    this.syncBgmLoop(isSameBossPhaseAdvance);
  }

  public setMusicTheme(theme: BgmTheme): void {
    if (this.bgmTheme === theme) return;
    this.bgmTheme = theme;
    this.bgmStep = 0;
    this.syncDelayTime();
    if (this.ctx) this.nextNoteTime = this.ctx.currentTime + 0.05;
    this.syncBgmLoop(false);
  }

  public setMusicMode(mode: BgmMode): void {
    if (this.bgmMode === mode) return;
    this.bgmMode = mode;
    this.bgmStep = 0;
    if (mode !== 'boss') this.bossPhase = 1;
    this.syncDelayTime();
    if (this.ctx) this.nextNoteTime = this.ctx.currentTime + 0.05;
    this.syncBgmLoop(false);
  }

  public setBossPhase(phase: number): void {
    const clamped: 1 | 2 | 3 = phase >= 3 ? 3 : phase === 2 ? 2 : 1;
    if (this.bossPhase === clamped) return;
    this.bossPhase = clamped;
    this.syncDelayTime();
    this.syncBgmLoop(this.bgmMode === 'boss');
  }

  /** 图鉴音乐点唱机一键试听入口（强制立即从第 1 小节第 1 拍起播，便于逐阶对比试听） */
  public previewTrack(theme: BgmTheme, mode: Exclude<BgmMode, 'silent'>, bossPhase: 1 | 2 | 3 = 1): void {
    if (!this.bgmEnabled) this.bgmEnabled = true;
    if (this.muted) this.muted = false;
    this.bgmTheme = theme;
    this.bgmMode = mode;
    this.bossPhase = mode === 'boss' ? bossPhase : 1;
    this.bgmStep = 0;
    this.unlockAudio();
    this.syncDelayTime();
    if (this.ctx) this.nextNoteTime = this.ctx.currentTime + 0.04;
    this.applyBusGains();
    this.syncBgmLoop(false);
  }

  private getTrackSpec(theme: BgmTheme, mode: BgmMode): TrackSpec {
    const set = SOUNDTRACKS[theme];
    if (mode === 'boss') return set.boss;
    if (mode === 'combat') return set.combat;
    return set.menu;
  }

  private getActiveTrack(): TrackSpec {
    return this.getTrackSpec(this.bgmTheme, this.bgmMode);
  }

  private getTrackBpm(theme: BgmTheme, mode: BgmMode, bossPhase: 1 | 2 | 3): number {
    const track = this.getTrackSpec(theme, mode);
    if (mode === 'boss') {
      // 温和克制的史诗升温（绝不加速到失真）：P1 基准 -> P2 +5 BPM -> P3 +11 BPM
      return bossPhase === 3 ? track.bpm + 11 : bossPhase === 2 ? track.bpm + 5 : track.bpm;
    }
    return track.bpm;
  }

  public getCurrentBpm(): number {
    return this.getTrackBpm(this.bgmTheme, this.bgmMode, this.bossPhase);
  }

  private getStepDurationSec(bpm = this.getCurrentBpm()): number {
    return 60 / bpm / 4;
  }

  private syncDelayTime(): void {
    if (!this.ctx || !this.realtimeGraph?.delayNode) return;
    const dottedEighth = Math.min(0.95, this.getStepDurationSec() * 3);
    this.realtimeGraph.delayNode.delayTime.setTargetAtTime(dottedEighth, this.ctx.currentTime, 0.06);
  }

  private applyBusGains(): void {
    if (!this.ctx || !this.sfxGain || !this.bgmGain) return;
    const now = this.ctx.currentTime;
    const sfxOut = this.muted || this.adMuted || this.bgMuted ? 0 : this.sfxVolume;
    const bgmOut =
      this.muted || this.adMuted || this.bgMuted || !this.bgmEnabled || this.bgmMode === 'silent'
        ? 0
        : this.bgmVolume;
    this.sfxGain.gain.setTargetAtTime(sfxOut, now, 0.015);
    this.bgmGain.gain.setTargetAtTime(bgmOut, now, 0.05);
  }

  private duckBgm(depth = 0.78, holdSec = 0.35): void {
    if (!this.ctx || !this.bgmDuckGain) return;
    const now = this.ctx.currentTime;
    const g = this.bgmDuckGain.gain;
    g.cancelScheduledValues(now);
    g.setTargetAtTime(Math.max(0.55, depth), now, 0.045);
    g.setTargetAtTime(1.0, now + holdSec, 0.16);
  }

  private isBgmAudible(): boolean {
    return (
      this.unlocked &&
      !this.muted &&
      !this.adMuted &&
      !this.bgMuted &&
      this.bgmEnabled &&
      this.bgmVolume > 0.01 &&
      this.bgmMode !== 'silent'
    );
  }

  private getOfflineAudioContextCtor():
    | (new (numberOfChannels: number, length: number, sampleRate: number) => OfflineAudioContext)
    | null {
    const g = globalThis as unknown as {
      OfflineAudioContext?: new (numberOfChannels: number, length: number, sampleRate: number) => OfflineAudioContext;
      webkitOfflineAudioContext?: new (
        numberOfChannels: number,
        length: number,
        sampleRate: number,
      ) => OfflineAudioContext;
    };
    const Ctor = g.OfflineAudioContext || g.webkitOfflineAudioContext;
    return typeof Ctor === 'function' ? Ctor : null;
  }

  private stopRealtimeFallback(): void {
    if (this.bgmTimer !== null) {
      globalThis.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    if (this.bgmPlaybackEngine === 'realtime') {
      this.bgmPlaybackEngine = 'idle';
    }
  }

  private fadeOutAndStopNode(
    source: AudioBufferSourceNode,
    gain: GainNode,
    ctx: AudioContext,
    startFadeAt: number,
    fadeSec: number,
  ): void {
    try {
      const now = ctx.currentTime;
      const t0 = Math.max(now, startFadeAt);
      gain.gain.cancelScheduledValues(t0);
      if (t0 > now + 0.004) {
        // 延迟到目标拍点再淡出：保持满音量直至拍点前夕，避免提前掉音量
        gain.gain.setValueAtTime(1.0, Math.max(now, t0 - 0.01));
      }
      gain.gain.setTargetAtTime(0.0001, t0, Math.max(0.008, fadeSec * 0.35));
      source.stop(t0 + fadeSec + 0.06);
      source.onended = () => {
        if (this.outgoingBgm?.source === source) {
          this.outgoingBgm = null;
        }
        try {
          source.disconnect();
          gain.disconnect();
        } catch {
          // ignore disconnect errors
        }
      };
    } catch {
      if (this.outgoingBgm?.source === source) {
        this.outgoingBgm = null;
      }
      try {
        source.disconnect();
        gain.disconnect();
      } catch {
        // ignore
      }
    }
  }

  private stopBakedLoop(fadeSec = 0.06): void {
    const prevSource = this.activeBgmSource;
    const prevGain = this.activeBgmSourceGain;
    const prevOutgoing = this.outgoingBgm;
    this.activeBgmSource = null;
    this.activeBgmSourceGain = null;
    this.activeBgmKey = null;
    this.activeBgmTheme = null;
    this.activeBgmMode = null;
    this.activeBgmStartedAt = 0;
    this.activeBgmStartOffset = 0;
    this.activeBgmLoopStart = 0;
    this.activeBgmLoopEnd = 0;
    this.outgoingBgm = null;
    if (this.bgmPlaybackEngine === 'static-mp3' || this.bgmPlaybackEngine === 'offline-baked') {
      this.bgmPlaybackEngine = 'idle';
    }
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (prevOutgoing) {
      this.fadeOutAndStopNode(prevOutgoing.source, prevOutgoing.gain, this.ctx, now, Math.min(fadeSec, 0.06));
    }
    if (prevSource && prevGain) {
      this.fadeOutAndStopNode(prevSource, prevGain, this.ctx, now, fadeSec);
    }
  }

  private startBufferLoop(
    ctx: AudioContext,
    key: string,
    theme: BgmTheme,
    mode: Exclude<BgmMode, 'silent'>,
    entry: CachedBgmEntry,
    quantizeBossPhase = false,
  ): void {
    if (!this.bgmGain || !this.isBgmAudible()) return;
    if (this.activeBgmKey === key && this.activeBgmSource) return;

    this.stopRealtimeFallback();

    const now = ctx.currentTime;
    const prevLoopDur = this.activeBgmLoopEnd - this.activeBgmLoopStart;
    const nextLoopDur = entry.loopEnd - entry.loopStart;
    const canQuantizeBossPhase =
      quantizeBossPhase &&
      mode === 'boss' &&
      this.activeBgmSource !== null &&
      this.activeBgmSourceGain !== null &&
      this.activeBgmTheme === theme &&
      this.activeBgmMode === 'boss' &&
      prevLoopDur > 0.5 &&
      nextLoopDur > 0.5;

    let startAt = now;
    let startOffset = entry.loopStart;
    let fadeInSec = 0.09;

    if (canQuantizeBossPhase && this.activeBgmSource && this.activeBgmSourceGain) {
      const prevSource = this.activeBgmSource;
      const prevGain = this.activeBgmSourceGain;
      this.activeBgmSource = null;
      this.activeBgmSourceGain = null;

      if (now < this.activeBgmStartedAt - 0.005) {
        // 连续爆发跨阶段（如 P1→P2 尚在等下一拍时瞬间进入 P3）：静默取消未起播的中间阶段，沿用同一目标拍点
        startAt = this.activeBgmStartedAt;
        const normPos =
          ((((this.activeBgmStartOffset - this.activeBgmLoopStart) % prevLoopDur) + prevLoopDur) % prevLoopDur) /
          prevLoopDur;
        startOffset = entry.loopStart + normPos * nextLoopDur;
        fadeInSec = 0.04;
        try {
          prevGain.gain.cancelScheduledValues(now);
          prevGain.gain.setValueAtTime(0.0001, now);
          prevSource.stop(now + 0.01);
          prevSource.onended = () => {
            try {
              prevSource.disconnect();
              prevGain.disconnect();
            } catch {
              // ignore
            }
          };
        } catch {
          // ignore
        }
      } else {
        // 正常 Boss 转阶段：等待至下一个四分音符拍点（≤0.5s），并精确落到新阶段同一小节同一拍，零抢拍零和声撞车！
        const elapsed = Math.max(0, now - this.activeBgmStartedAt);
        const posInPrevLoop =
          (((this.activeBgmStartOffset - this.activeBgmLoopStart + elapsed) % prevLoopDur) + prevLoopDur) %
          prevLoopDur;
        const beatDurPrev = prevLoopDur / 16; // 4 bars × 4 beats
        const currentBeatFloat = posInPrevLoop / beatDurPrev;
        const nextBeatIdx = Math.ceil(currentBeatFloat + 0.04);
        const waitSec = Math.max(0.015, (nextBeatIdx - currentBeatFloat) * beatDurPrev);
        startAt = now + waitSec;
        const targetBeatWrapped = ((nextBeatIdx % 16) + 16) % 16;
        startOffset = entry.loopStart + (targetBeatWrapped / 16) * nextLoopDur;
        fadeInSec = 0.04;

        if (this.outgoingBgm) {
          this.fadeOutAndStopNode(this.outgoingBgm.source, this.outgoingBgm.gain, ctx, now, 0.05);
        }
        this.outgoingBgm = { source: prevSource, gain: prevGain };
        this.fadeOutAndStopNode(prevSource, prevGain, ctx, Math.max(now, startAt - 0.012), 0.055);
      }
    } else {
      this.stopBakedLoop(0.18);
    }

    const src = ctx.createBufferSource();
    src.buffer = entry.buffer;
    src.loop = true;
    src.loopStart = entry.loopStart;
    src.loopEnd = entry.loopEnd;

    const fadeGain = ctx.createGain();
    fadeGain.gain.setValueAtTime(0.0001, now);
    if (startAt > now + 0.002) {
      fadeGain.gain.setValueAtTime(0.0001, Math.max(now, startAt - 0.002));
    }
    fadeGain.gain.linearRampToValueAtTime(1.0, startAt + fadeInSec);

    src.connect(fadeGain);
    fadeGain.connect(this.bgmGain);
    src.start(startAt, startOffset);

    this.activeBgmSource = src;
    this.activeBgmSourceGain = fadeGain;
    this.activeBgmKey = key;
    this.activeBgmTheme = theme;
    this.activeBgmMode = mode;
    this.activeBgmStartedAt = startAt;
    this.activeBgmStartOffset = startOffset;
    this.activeBgmLoopStart = entry.loopStart;
    this.activeBgmLoopEnd = entry.loopEnd;
    this.bgmPlaybackEngine = entry.engine;
  }

  private cacheBgmEntry(key: string, entry: CachedBgmEntry): void {
    if (this.bgmCache.has(key)) {
      this.bgmCache.delete(key);
    }
    this.bgmCache.set(key, entry);
    while (this.bgmCache.size > MAX_BAKED_BGM_CACHE) {
      const oldestKey = this.bgmCache.keys().next().value;
      if (oldestKey === undefined || oldestKey === this.activeBgmKey) break;
      this.bgmCache.delete(oldestKey);
    }
  }

  private getStaticMp3Url(theme: BgmTheme, mode: Exclude<BgmMode, 'silent'>, bossPhase: 1 | 2 | 3): string | null {
    if (typeof window === 'undefined' || typeof fetch !== 'function') return null;
    const fileName = `${theme}_${mode}_p${mode === 'boss' ? bossPhase : 1}.mp3`;
    try {
      return new URL(`./audio/bgm/${fileName}`, window.location.href).toString();
    } catch {
      return `./audio/bgm/${fileName}`;
    }
  }

  /** 在用户首次点击前就可静默预拉取 MP3 字节流，点击瞬间 15ms 内解码出声 */
  public warmUpStaticTrack(theme: BgmTheme, mode: Exclude<BgmMode, 'silent'>, bossPhase: 1 | 2 | 3 = 1): void {
    const phase: 1 | 2 | 3 = mode === 'boss' ? bossPhase : 1;
    const key = `${theme}:${mode}:${phase}`;
    if (this.bgmCache.has(key)) return;
    if (this.ctx) {
      void this.loadStaticBgmMp3(this.ctx, key, theme, mode, phase);
    } else {
      void this.fetchMp3Bytes(key, theme, mode, phase);
    }
  }

  private fetchMp3Bytes(
    key: string,
    theme: BgmTheme,
    mode: Exclude<BgmMode, 'silent'>,
    bossPhase: 1 | 2 | 3,
  ): Promise<ArrayBuffer | null> {
    const cached = this.rawMp3Cache.get(key);
    if (cached) return Promise.resolve(cached);
    const inflight = this.pendingFetches.get(key);
    if (inflight) return inflight;

    const url = this.getStaticMp3Url(theme, mode, bossPhase);
    if (!url) return Promise.resolve(null);

    const p = fetch(url)
      .then((res) => {
        if (!res.ok) return null;
        const ct = (res.headers?.get?.('content-type') ?? '').toLowerCase();
        if (ct.includes('text/html')) return null;
        return res.arrayBuffer();
      })
      .then((buf) => {
        if (!buf || buf.byteLength < 1024) return null;
        this.rawMp3Cache.set(key, buf);
        while (this.rawMp3Cache.size > 6) {
          const oldest = this.rawMp3Cache.keys().next().value;
          if (oldest === undefined) break;
          this.rawMp3Cache.delete(oldest);
        }
        return buf;
      })
      .catch(() => null)
      .finally(() => {
        this.pendingFetches.delete(key);
      });

    this.pendingFetches.set(key, p);
    return p;
  }

  private decodeAudioBufferCompat(ctx: AudioContext, raw: ArrayBuffer): Promise<AudioBuffer> {
    const copy = raw.slice(0);
    return new Promise<AudioBuffer>((resolve, reject) => {
      try {
        const ret = ctx.decodeAudioData(
          copy,
          (decoded) => resolve(decoded),
          (err) => reject(err ?? new Error('decodeAudioData failed')),
        );
        if (ret && typeof (ret as Promise<AudioBuffer>).then === 'function') {
          (ret as Promise<AudioBuffer>).then(resolve, reject);
        }
      } catch (err) {
        reject(err);
      }
    });
  }

  private loadStaticBgmMp3(
    liveCtx: AudioContext,
    key: string,
    theme: BgmTheme,
    mode: Exclude<BgmMode, 'silent'>,
    bossPhase: 1 | 2 | 3,
  ): Promise<CachedBgmEntry | null> {
    const cached = this.bgmCache.get(key);
    if (cached) return Promise.resolve(cached);
    const inflight = this.pendingLoads.get(key);
    if (inflight) return inflight;
    if (typeof liveCtx.decodeAudioData !== 'function') return Promise.resolve(null);

    const p = (async (): Promise<CachedBgmEntry | null> => {
      try {
        const bytes = await this.fetchMp3Bytes(key, theme, mode, bossPhase);
        if (!bytes) return null;
        const decoded = await this.decodeAudioBufferCompat(liveCtx, bytes);
        const bpm = this.getTrackBpm(theme, mode, bossPhase);
        const loopDur = this.getStepDurationSec(bpm) * 64;
        // 周期不变嵌入缓冲窗 [0.25s, 0.25s + loopDur]：对任意 MP3 解码器的首部填充偏移完全免疫，100% 无缝循环！
        const hasPad = decoded.duration >= loopDur + BGM_MP3_PAD_SEC * 1.4;
        const loopStart = hasPad ? BGM_MP3_PAD_SEC : 0;
        const loopEnd = hasPad
          ? Math.min(decoded.duration - 0.015, BGM_MP3_PAD_SEC + loopDur)
          : decoded.duration;
        const entry: CachedBgmEntry = {
          buffer: decoded,
          loopStart,
          loopEnd,
          engine: 'static-mp3',
        };
        this.cacheBgmEntry(key, entry);
        this.rawMp3Cache.delete(key);
        return entry;
      } catch {
        return null;
      } finally {
        this.pendingLoads.delete(key);
      }
    })();

    this.pendingLoads.set(key, p);
    return p;
  }

  /** 智能预测预载下一首相邻曲目：大厅→战斗、战斗→Boss P1、Boss P1→P2→P3 全部 0ms 秒切 */
  private scheduleAdjacentPreload(
    ctx: AudioContext,
    theme: BgmTheme,
    mode: Exclude<BgmMode, 'silent'>,
    bossPhase: 1 | 2 | 3,
  ): void {
    if (mode === 'menu') {
      void this.loadStaticBgmMp3(ctx, `${theme}:combat:1`, theme, 'combat', 1);
    } else if (mode === 'combat') {
      void this.loadStaticBgmMp3(ctx, `${theme}:boss:1`, theme, 'boss', 1);
    } else if (mode === 'boss' && bossPhase === 1) {
      // 无尽模式高配构建可能几秒内连跨 P1→P2→P3，进入 Boss P1 即同时预载 P2 与 P3 保证 0ms 命中
      void this.loadStaticBgmMp3(ctx, `${theme}:boss:2`, theme, 'boss', 2);
      void this.loadStaticBgmMp3(ctx, `${theme}:boss:3`, theme, 'boss', 3);
    } else if (mode === 'boss' && bossPhase === 2) {
      void this.loadStaticBgmMp3(ctx, `${theme}:boss:3`, theme, 'boss', 3);
    }
  }

  /**
   * 仅用于开发构建期脚本：将指定音轨用原生 OfflineAudioContext 渲染为含首尾 0.25s 周期缓冲窗的 16-bit 立体声 WAV
   * 随后由 ffmpeg 压成 ~90KB 的 96kbps MP3 随包发布，手机端实现 0ms 渲染等待 + 零爆音。
   */
  public async renderPaddedLoopWav(
    theme: BgmTheme,
    mode: Exclude<BgmMode, 'silent'>,
    bossPhase: 1 | 2 | 3 = 1,
    sampleRate = 44100,
  ): Promise<{ wav: ArrayBuffer; loopDur: number; paddedDur: number }> {
    const OfflineCtor = this.getOfflineAudioContextCtor();
    if (!OfflineCtor) throw new Error('OfflineAudioContext unavailable');

    const phase: 1 | 2 | 3 = mode === 'boss' ? bossPhase : 1;
    const bpm = this.getTrackBpm(theme, mode, phase);
    const stepDur = this.getStepDurationSec(bpm);
    const loopDur = stepDur * 64;
    const padSec = BGM_MP3_PAD_SEC;
    const loopFrames = Math.round(loopDur * sampleRate);
    const padFrames = Math.round(padSec * sampleRate);
    // 渲染 3 遍完整循环 + 首尾过渡段，截取第 3 遍稳态窗口 [loopFrames * 2 - padFrames, loopFrames * 3 + padFrames)
    // 确保 1.45s 厅堂混响与延迟尾音在起止两侧达到 100% 稳态周期一致
    const totalRenderFrames = loopFrames * 3 + padFrames + Math.round(sampleRate * 0.35);
    const totalSteps = Math.ceil(totalRenderFrames / sampleRate / stepDur) + 2;

    const offlineCtx = new OfflineCtor(2, totalRenderFrames, sampleRate);
    const master = offlineCtx.createGain();
    master.gain.setValueAtTime(1.0, 0);
    let postMaster: AudioNode = master;
    if (typeof offlineCtx.createBiquadFilter === 'function') {
      // 20Hz 高通直流阻断器（DC Blocker），杜绝任何非线性饱和残余直流进入压限器或循环接缝
      const dcBlocker = offlineCtx.createBiquadFilter();
      dcBlocker.type = 'highpass';
      dcBlocker.frequency.setValueAtTime(20, 0);
      dcBlocker.Q.setValueAtTime(0.707, 0);
      master.connect(dcBlocker);
      postMaster = dcBlocker;
    }
    if (typeof offlineCtx.createDynamicsCompressor === 'function') {
      // 与原版电脑端实时引擎完全一致的母带压限参数（温和 6:1，保留动态冲击力）
      const comp = offlineCtx.createDynamicsCompressor();
      comp.threshold.setValueAtTime(-14, 0);
      comp.knee.setValueAtTime(18, 0);
      comp.ratio.setValueAtTime(6, 0);
      comp.attack.setValueAtTime(0.004, 0);
      comp.release.setValueAtTime(0.14, 0);
      postMaster.connect(comp);
      comp.connect(offlineCtx.destination);
    } else {
      postMaster.connect(offlineCtx.destination);
    }

    const graph = this.createBgmSynthGraph(offlineCtx, master, stepDur, false, false);
    for (let i = 0; i <= totalSteps; i++) {
      this.scheduleBgmStep(offlineCtx, graph, theme, mode, phase, i % 64, i * stepDur, stepDur);
    }

    const rendered = await offlineCtx.startRendering();
    const outFrames = loopFrames + padFrames * 2;
    const chL = rendered.getChannelData(0);
    const chR = rendered.numberOfChannels > 1 ? rendered.getChannelData(1) : chL;

    // 构造数学上 100% 严格周期的 4 小节循环基准：取第 3 遍稳态段，并在首部 20ms 用升余弦平滑融合第 4 遍延续尾音
    // 随后按精确周期 loopFrames 延拓出首尾 0.25s 缓冲窗，确保 20 首音轨在任意浏览器/手机 MP3 解码偏移下均零相位跳变！
    const baseL = new Float32Array(loopFrames);
    const baseR = new Float32Array(loopFrames);
    const pass3Start = loopFrames * 2;
    const pass4Start = loopFrames * 3;
    const xfadeFrames = Math.min(Math.round(sampleRate * 0.02), Math.floor(loopFrames * 0.02));
    for (let i = 0; i < loopFrames; i++) {
      let l = chL[pass3Start + i] ?? 0;
      let r = chR[pass3Start + i] ?? 0;
      if (i < xfadeFrames) {
        const tailIdx = pass4Start + i;
        if (tailIdx < chL.length) {
          const alpha = 0.5 - 0.5 * Math.cos((Math.PI * i) / xfadeFrames);
          l = l * alpha + (chL[tailIdx] ?? 0) * (1 - alpha);
          r = r * alpha + (chR[tailIdx] ?? 0) * (1 - alpha);
        }
      }
      baseL[i] = l;
      baseR[i] = r;
    }

    let maxAbs = 0;
    for (let i = 0; i < loopFrames; i++) {
      const aL = Math.abs(baseL[i]);
      const aR = Math.abs(baseR[i]);
      if (aL > maxAbs) maxAbs = aL;
      if (aR > maxAbs) maxAbs = aR;
    }
    // 仅在真正接近满幅时柔和限至 0.95（-0.45dB），避免无谓压低响度导致发闷
    const normScale = maxAbs > 0.95 ? 0.95 / maxAbs : 1.0;

    // 标准 44-byte RIFF PCM WAV 编码（44.1kHz, 16-bit, stereo）
    const dataBytes = outFrames * 4;
    const wav = new ArrayBuffer(44 + dataBytes);
    const view = new DataView(wav);
    const writeStr = (off: number, s: string) => {
      for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
    };
    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + dataBytes, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, 2, true); // stereo
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 4, true);
    view.setUint16(32, 4, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, dataBytes, true);

    let pos = 44;
    for (let i = 0; i < outFrames; i++) {
      const idx = (((i - padFrames) % loopFrames) + loopFrames) % loopFrames;
      const l = Math.max(-1, Math.min(1, baseL[idx] * normScale));
      const r = Math.max(-1, Math.min(1, baseR[idx] * normScale));
      view.setInt16(pos, Math.round(l * 32767), true);
      view.setInt16(pos + 2, Math.round(r * 32767), true);
      pos += 4;
    }

    return { wav, loopDur: loopFrames / sampleRate, paddedDur: outFrames / sampleRate };
  }

  /**
   * 兜底方案：仅当静态 MP3 不可用时，使用 OfflineAudioContext 离线烘焙 2 遍 4 小节提取无缝循环。
   */
  private bakeTrackLoop(
    liveCtx: AudioContext,
    key: string,
    theme: BgmTheme,
    mode: Exclude<BgmMode, 'silent'>,
    bossPhase: 1 | 2 | 3,
  ): Promise<CachedBgmEntry | null> {
    const cached = this.bgmCache.get(key);
    if (cached) return Promise.resolve(cached);

    const inflight = this.pendingLoads.get(key);
    if (inflight) return inflight;

    const OfflineCtor = this.getOfflineAudioContextCtor();
    if (!OfflineCtor || typeof liveCtx.createBuffer !== 'function') {
      return Promise.resolve(null);
    }

    const promise = (async (): Promise<CachedBgmEntry | null> => {
      try {
        const sampleRate = Math.max(22050, Math.min(96000, Math.round(liveCtx.sampleRate || 44100)));
        const bpm = this.getTrackBpm(theme, mode, bossPhase);
        const stepDur = this.getStepDurationSec(bpm);
        const loopDur = stepDur * 64;
        const loopFrames = Math.max(1, Math.round(loopDur * sampleRate));
        const fadeFrames = Math.min(Math.max(64, Math.round(sampleRate * 0.006)), Math.floor(loopFrames * 0.05));
        const totalFrames = loopFrames * 2 + fadeFrames;

        const offlineCtx = new OfflineCtor(2, totalFrames, sampleRate);
        const master = offlineCtx.createGain();
        master.gain.setValueAtTime(0.92, 0);
        let postMaster: AudioNode = master;
        if (typeof offlineCtx.createBiquadFilter === 'function') {
          const dcBlocker = offlineCtx.createBiquadFilter();
          dcBlocker.type = 'highpass';
          dcBlocker.frequency.setValueAtTime(20, 0);
          dcBlocker.Q.setValueAtTime(0.707, 0);
          master.connect(dcBlocker);
          postMaster = dcBlocker;
        }
        if (typeof offlineCtx.createDynamicsCompressor === 'function') {
          const comp = offlineCtx.createDynamicsCompressor();
          comp.threshold.setValueAtTime(-12, 0);
          comp.knee.setValueAtTime(16, 0);
          comp.ratio.setValueAtTime(8, 0);
          comp.attack.setValueAtTime(0.003, 0);
          comp.release.setValueAtTime(0.14, 0);
          postMaster.connect(comp);
          comp.connect(offlineCtx.destination);
        } else {
          postMaster.connect(offlineCtx.destination);
        }

        const graph = this.createBgmSynthGraph(offlineCtx, master, stepDur, false, false);
        for (let i = 0; i <= 128; i++) {
          this.scheduleBgmStep(offlineCtx, graph, theme, mode, bossPhase, i % 64, i * stepDur, stepDur);
        }

        const rendered = await offlineCtx.startRendering();
        const channels = Math.min(2, rendered.numberOfChannels);
        const loopBuffer = liveCtx.createBuffer(channels, loopFrames, sampleRate);

        let maxAbs = 0;
        for (let ch = 0; ch < channels; ch++) {
          const srcData = rendered.getChannelData(ch);
          const dstData = loopBuffer.getChannelData(ch);
          for (let i = 0; i < loopFrames; i++) {
            let v = srcData[loopFrames + i] ?? 0;
            if (i < fadeFrames) {
              const tailIdx = loopFrames * 2 + i;
              const tailVal = tailIdx < srcData.length ? srcData[tailIdx] : 0;
              const alpha = i / fadeFrames;
              v = v * alpha + tailVal * (1 - alpha);
            }
            dstData[i] = v;
            const av = Math.abs(v);
            if (av > maxAbs) maxAbs = av;
          }
        }

        if (maxAbs > 0.86) {
          const scale = 0.86 / maxAbs;
          for (let ch = 0; ch < channels; ch++) {
            const dstData = loopBuffer.getChannelData(ch);
            for (let i = 0; i < loopFrames; i++) {
              dstData[i] *= scale;
            }
          }
        }

        const entry: CachedBgmEntry = {
          buffer: loopBuffer,
          loopStart: 0,
          loopEnd: loopBuffer.duration,
          engine: 'offline-baked',
        };
        this.cacheBgmEntry(key, entry);
        return entry;
      } catch {
        return null;
      } finally {
        this.pendingLoads.delete(key);
      }
    })();

    this.pendingLoads.set(key, promise);
    return promise;
  }

  private ensureRealtimeGraph(ctx: AudioContext): BgmSynthGraph | null {
    if (!this.bgmGain) return null;
    if (!this.realtimeGraph) {
      this.realtimeGraph = this.createBgmSynthGraph(
        ctx,
        this.bgmGain,
        this.getStepDurationSec(),
        this.mobileAudio,
        true,
      );
    }
    return this.realtimeGraph;
  }

  private startRealtimeFallback(ctx: AudioContext): void {
    this.stopBakedLoop(0.06);
    if (this.bgmTimer !== null) return;
    this.ensureRealtimeGraph(ctx);
    this.syncDelayTime();
    this.nextNoteTime = ctx.currentTime + 0.08;
    const intervalMs = this.mobileAudio ? 45 : 26;
    this.bgmPlaybackEngine = 'realtime';
    this.bgmTimer = globalThis.setInterval(() => this.schedulerTick(), intervalMs);
  }

  private syncBgmLoop(quantizeBossPhase = false): void {
    if (!this.isBgmAudible()) {
      this.bgmRenderToken++;
      this.stopRealtimeFallback();
      this.stopBakedLoop(0.05);
      return;
    }

    const ctx = this.ensureCtx();
    if (!ctx) return;

    const mode = this.bgmMode as Exclude<BgmMode, 'silent'>;
    const theme = this.bgmTheme;
    const phase: 1 | 2 | 3 = mode === 'boss' ? this.bossPhase : 1;
    const key = `${theme}:${mode}:${phase}`;

    // 命中内存缓存：0ms 瞬时切换（同 Boss 战阶段演进自动对齐拍点无缝衔接）
    const cached = this.bgmCache.get(key);
    if (cached) {
      this.bgmRenderToken++;
      this.startBufferLoop(ctx, key, theme, mode, cached, quantizeBossPhase);
      this.scheduleAdjacentPreload(ctx, theme, mode, phase);
      return;
    }
    if (this.activeBgmKey === key && this.activeBgmSource) return;

    const token = ++this.bgmRenderToken;
    this.stopRealtimeFallback();

    // 1. 首选大厂级静态 MP3 音轨（~15ms 硬件解码出声，0 手机合成延迟、0 杂音）
    if (typeof ctx.decodeAudioData === 'function' && this.getStaticMp3Url(theme, mode, phase)) {
      void this.loadStaticBgmMp3(ctx, key, theme, mode, phase).then(async (entry) => {
        if (token !== this.bgmRenderToken || !this.isBgmAudible() || !this.ctx) return;
        if (entry) {
          this.startBufferLoop(this.ctx, key, theme, mode, entry, quantizeBossPhase);
          this.scheduleAdjacentPreload(this.ctx, theme, mode, phase);
          return;
        }
        // 静态 MP3 不可用时降级到离线烘焙或轻量实时合成
        const baked = await this.bakeTrackLoop(this.ctx, key, theme, mode, phase);
        if (token !== this.bgmRenderToken || !this.isBgmAudible() || !this.ctx) return;
        if (baked) this.startBufferLoop(this.ctx, key, theme, mode, baked, quantizeBossPhase);
        else this.startRealtimeFallback(this.ctx);
      });
      return;
    }

    // 2. 离线烘焙兜底
    if (this.getOfflineAudioContextCtor() && typeof ctx.createBuffer === 'function') {
      void this.bakeTrackLoop(ctx, key, theme, mode, phase).then((entry) => {
        if (token !== this.bgmRenderToken || !this.isBgmAudible() || !this.ctx) return;
        if (entry) this.startBufferLoop(this.ctx, key, theme, mode, entry, quantizeBossPhase);
        else this.startRealtimeFallback(this.ctx);
      });
      return;
    }

    // 3. 最终兜底：轻量实时合成
    this.startRealtimeFallback(ctx);
  }

  private schedulerTick(): void {
    if (!this.isBgmAudible()) return;
    const ctx = this.ensureCtx();
    if (!ctx || ctx.state !== 'running' || !this.realtimeGraph) return;

    const now = ctx.currentTime;
    if (this.nextNoteTime < now - 0.2) {
      this.nextNoteTime = now + 0.05;
    }
    const stepDur = this.getStepDurationSec();
    const lookaheadSec = this.mobileAudio ? 0.22 : 0.12;
    const mode = this.bgmMode as Exclude<BgmMode, 'silent'>;

    while (this.nextNoteTime < now + lookaheadSec) {
      this.scheduleBgmStep(
        ctx,
        this.realtimeGraph,
        this.bgmTheme,
        mode,
        this.bossPhase,
        this.bgmStep % 64,
        this.nextNoteTime,
        stepDur,
      );
      this.nextNoteTime += stepDur;
      this.bgmStep = (this.bgmStep + 1) % 64;
    }
  }

  private scheduleBgmStep(
    ctx: BaseAudioContext,
    graph: BgmSynthGraph,
    theme: BgmTheme,
    mode: Exclude<BgmMode, 'silent'>,
    bossPhase: 1 | 2 | 3,
    step: number,
    time: number,
    stepDur: number,
  ): void {
    const scBus = graph.sidechainBus;
    const drums = graph.drumBus;

    const track = this.getTrackSpec(theme, mode);
    const isMenu = mode === 'menu';
    const isBoss = mode === 'boss';
    const bar = step >> 4; // 0..3
    const inBar = step & 15; // 0..15

    // === 1. 每小节和弦基座（零号机械猫神用宏大教堂管风琴，其余用立体声温暖/暗黑垫音） ===
    if (inBar === 0) {
      const chord = track.chords[bar % track.chords.length];
      const padDur = stepDur * 15.6;
      if (track.drumStyle === 'boss_catgod') {
        // 零号机械猫神：宏大庄严大教堂管风琴持续和弦！
        for (let i = 0; i < chord.length; i++) {
          this.bgmCathedralOrganVoice(ctx, graph, scBus, chord[i], time, padDur, 0.048);
        }
      } else {
        const padPeak = isMenu ? 0.042 : isBoss ? 0.042 : 0.034;
        for (let i = 0; i < chord.length; i++) {
          this.bgmPadVoice(ctx, graph, scBus, chord[i], time, padDur, padPeak, track.darkPad);
        }
      }
      if (!isMenu && (bar === 0 || (bar === 2 && (!isBoss || bossPhase >= 2)))) {
        this.bgmCrash(ctx, graph, drums, time, isBoss ? 0.14 : 0.095);
      }
    }

    // === 2. 专属特色音色点缀（每个 Boss / 地图一眼辨识的灵魂标志！） ===
    if (track.accentTimbre === 'brass_hit' && inBar === 0) {
      // 零号机械猫神 / 无尽首领：每小节首拍巨神级末日铜管 BWAAM 轰鸣！
      const root = track.chords[bar % track.chords.length][0] * 0.5;
      this.bgmBrassHornVoice(ctx, graph, scBus, root, time, stepDur * 7.5, bossPhase >= 2 ? 0.14 : 0.115);
      if (track.drumStyle === 'boss_catgod' && bossPhase >= 2) {
        // P2/P3 叠加五度宏大圣咏和声铜管
        this.bgmBrassHornVoice(ctx, graph, scBus, root * 1.5, time, stepDur * 6.5, 0.08);
      }
    } else if (track.accentTimbre === 'gong' && inBar === 0 && (bar === 0 || bar === 2)) {
      // 九尾炎魔狐：深沉神殿青铜妖钟轰鸣 + 高频风铃！
      const root = track.chords[bar % track.chords.length][0];
      this.bgmGongVoice(ctx, graph, drums, root, time, stepDur * 14, 0.13);
      this.bgmBellVoice(ctx, graph, scBus, root * 4, time + stepDur * 2, stepDur * 5, 0.055);
    } else if (track.accentTimbre === 'clapper' && (inBar === 2 || inBar === 14)) {
      // 竹林鬼武者：和风击柝木梆清脆断喝（卡在拔刀前夕的留白里！）
      this.bgmClapperVoice(ctx, graph, drums, time, 0.11);
      if (inBar === 14 && bossPhase >= 2) {
        this.bgmClapperVoice(ctx, graph, drums, time + stepDur * 0.5, 0.085);
      }
    } else if (track.accentTimbre === 'bell' && (inBar === 0 || inBar === 8)) {
      const chord = track.chords[bar % track.chords.length];
      const bellFreq = chord[(inBar === 0 ? 2 : 3) % chord.length] * 4;
      this.bgmBellVoice(ctx, graph, scBus, bellFreq, time, stepDur * 5.5, isMenu ? 0.042 : 0.055);
    } else if (track.accentTimbre === 'flute' && bar >= 2 && inBar === 0) {
      const leadNote = track.lead[step] || track.chords[bar % track.chords.length][2] * 2;
      this.bgmFluteVoice(ctx, graph, scBus, leadNote, time, stepDur * 6.5, isMenu ? 0.045 : 0.055);
    } else if (track.accentTimbre === 'clang' && !isMenu && (inBar === 4 || inBar === 12)) {
      this.bgmIndustrialClang(ctx, graph, drums, time, 0.055);
    } else if (track.accentTimbre === 'sparkle' && inBar % 4 === 0 && bar >= 1) {
      const arpNote = track.arp[(step >> 1) % track.arp.length] * 2;
      this.bgmBellVoice(ctx, graph, scBus, arpNote, time, stepDur * 2.8, isMenu ? 0.03 : 0.042);
    }

    // === 3. 贝斯线（大厅温暖 Sub / 战斗 FM 贝斯 / Boss 沉重史诗低音） ===
    const bassFreq = track.bass[step];
    if (bassFreq > 0) {
      if (isMenu && track.bassGrit === 0) {
        this.bgmSubWarmBass(ctx, graph, scBus, bassFreq, time, stepDur * 4.5, 0.14);
      } else if (track.majesticBoss) {
        // Boss 曲采用更浑厚、延音更长的史诗低音（绝不急促碎响）
        const bassDur = stepDur * 2.4;
        const grit = track.bassGrit + (bossPhase - 1) * 65;
        this.bgmFmBassVoice(ctx, graph, scBus, bassFreq, time, bassDur, 0.19, grit);
      } else {
        const bassDur = isMenu ? stepDur * 2.2 : stepDur * 1.08;
        const bassPeak = isMenu ? 0.115 : 0.16;
        this.bgmFmBassVoice(ctx, graph, scBus, bassFreq, time, bassDur, bassPeak, track.bassGrit, isMenu);
      }
    }

    // === 4. 伴奏琶音 / 织体（按 Boss 角色定制专属织体，绝不千篇一律！） ===
    if (isMenu) {
      if (bar >= 2 && step % 2 === 0) {
        const arpF = track.arp[(step >> 1) % track.arp.length];
        this.bgmArpPluck(ctx, graph, scBus, arpF, time, stepDur * 1.8, 0.032, 1650);
      }
    } else if (isBoss) {
      const arpF = track.arp[step % track.arp.length];
      if (arpF > 0) {
        if (track.drumStyle === 'boss_samurai' && bossPhase >= 2) {
          // 鬼武者 P2/P3：凌厉拔刀古筝切分伴奏
          this.bgmGuzhengLead(ctx, graph, scBus, arpF, time, stepDur * 1.6, bossPhase === 3 ? 0.075 : 0.055, false);
        } else if (track.drumStyle === 'boss_fox') {
          // 九尾炎魔狐：全程妖娆三味线旋舞伴奏（P2/P3 音量与亮度飙升！）
          const peak = bossPhase === 3 ? 0.088 : bossPhase === 2 ? 0.072 : 0.052;
          this.bgmShamisenLead(ctx, graph, scBus, arpF, time, stepDur * 1.4, peak, false);
        } else if (track.drumStyle === 'boss_catgod' && bossPhase >= 2) {
          // 零号机械猫神 P2/P3：冷酷轨道炮数字脉冲底纹（柔和不喧宾夺主）
          this.bgmArpPluck(ctx, graph, scBus, arpF, time, stepDur * 0.9, bossPhase === 3 ? 0.042 : 0.03, 2200);
        } else if (track.drumStyle === 'boss_endless' && bossPhase >= 2) {
          this.bgmArpPluck(ctx, graph, scBus, arpF, time, stepDur * 0.95, 0.046, 2600);
        }
      }
    } else {
      const fullArp = track.drumStyle === 'industrial' || track.drumStyle === 'trance' || bar >= 2;
      if (fullArp || step % 2 === 0) {
        const arpF = track.arp[step % track.arp.length];
        const cutoff = track.leadTimbre === 'acid' ? 2800 : 2100;
        this.bgmArpPluck(ctx, graph, scBus, arpF, time, stepDur * 0.88, fullArp ? 0.044 : 0.026, cutoff);
      }
    }

    // === 5. 专属主旋律领奏 ===
    const leadFreq = track.lead[step];
    if (leadFreq > 0) {
      const dur = track.majesticBoss ? stepDur * 4.2 : isMenu ? stepDur * 3.0 : stepDur * 1.75;
      if (track.leadTimbre === 'erhu') {
        // 竹林鬼武者：凄厉弓弦/尺八决斗主旋律，P3 叠加高八度剑鸣！
        this.bgmErhuVoice(ctx, graph, scBus, leadFreq, time, dur, 0.12);
        if (bossPhase === 3) {
          this.bgmSupersawVoice(ctx, graph, scBus, leadFreq, time, dur * 0.85, 0.055, 3200, false);
        }
      } else if (track.leadTimbre === 'choir') {
        // 九尾炎魔狐：幽灵神殿唱诗管风琴主音，P3 叠加高八度妖狐尖啸！
        this.bgmChoirOrganVoice(ctx, graph, scBus, leadFreq, time, dur, 0.115);
        if (bossPhase >= 2) {
          this.bgmBellVoice(ctx, graph, scBus, leadFreq * 2, time, stepDur * 3.2, 0.038);
        }
        if (bossPhase === 3) {
          this.bgmSupersawVoice(ctx, graph, scBus, leadFreq, time, dur * 0.8, 0.055, 3400, false);
        }
      } else if (track.leadTimbre === 'brass') {
        // 零号机械猫神：末日史诗铜管 + 教堂唱诗高音（P2/P3 解锁高八度神明圣咏！）
        this.bgmBrassHornVoice(ctx, graph, scBus, leadFreq, time, dur, 0.125);
        if (bossPhase >= 2) {
          this.bgmChoirOrganVoice(ctx, graph, scBus, leadFreq * 2, time, dur * 0.95, bossPhase === 3 ? 0.095 : 0.065);
        }
      } else if (track.leadTimbre === 'guzheng') {
        this.bgmGuzhengLead(ctx, graph, scBus, leadFreq, time, dur, isMenu ? 0.105 : 0.115, true);
        if (!isMenu && bar >= 2) {
          this.bgmSupersawVoice(ctx, graph, scBus, leadFreq, time, dur * 0.95, 0.05, 2900, false);
        }
      } else if (track.leadTimbre === 'shamisen') {
        this.bgmShamisenLead(ctx, graph, scBus, leadFreq, time, dur, 0.11, true);
      } else if (track.leadTimbre === 'acid') {
        const cutoff = isMenu ? 1900 : 3200;
        const acidQ = isMenu ? 2.6 : 4.6;
        const acidEndHz = isMenu ? 460 : 360;
        this.bgmAcidLead(ctx, graph, scBus, leadFreq, time, dur, isMenu ? 0.075 : 0.095, cutoff, true, acidQ, acidEndHz);
      } else {
        const cutoff = isBoss ? 2600 + bossPhase * 550 : isMenu ? 2100 : 3400;
        this.bgmSupersawVoice(ctx, graph, scBus, leadFreq, time, dur, isBoss ? 0.092 : isMenu ? 0.068 : 0.085, cutoff, true);
        if (isBoss && bossPhase === 3) {
          this.bgmSupersawVoice(ctx, graph, scBus, leadFreq * 0.5, time, dur * 0.9, 0.056, 2200, false);
        }
      }
    }

    // === 6. 差异化地图 & Boss 专属鼓组编排 ===
    const isFillZone = bar === 3 && inBar >= 12;
    if (isMenu) {
      if (inBar === 0 || inBar === 10) this.bgmKick(ctx, graph, drums, time, 0.14, 0.78);
      if (inBar === 8) this.bgmRimshot(ctx, graph, drums, time, 0.048);
      if (inBar % 4 === 2) this.bgmHiHat(ctx, graph, drums, time, 0.025, false);
      return;
    }

    // --- Boss 1：竹林鬼武者（和风太鼓战鼓阵列，宽广霸气不急促！） ---
    if (track.drumStyle === 'boss_samurai') {
      if (isFillZone) {
        this.bgmTaikoVoice(ctx, graph, drums, time, 0.24 + (inBar - 12) * 0.02, 108 + (inBar - 12) * 14);
        if (inBar === 14 || inBar === 15) this.bgmSnare(ctx, graph, drums, time, 0.15);
      } else {
        const taikoHit =
          inBar === 0 ||
          inBar === 6 ||
          inBar === 8 ||
          (bossPhase >= 2 && (inBar === 11 || inBar === 14)) ||
          (bossPhase === 3 && inBar === 3);
        if (taikoHit) this.bgmTaikoVoice(ctx, graph, drums, time, inBar === 0 ? 0.3 : 0.23, inBar === 0 ? 96 : 112);
        if (inBar === 4 || inBar === 12) this.bgmSnare(ctx, graph, drums, time, 0.16);
        if (bossPhase >= 2 && inBar % 4 === 2) this.bgmHiHat(ctx, graph, drums, time, 0.04, false);
      }
      return;
    }

    // --- Boss 2：九尾炎魔狐（3-3-2 魅惑祭典狐舞鼓点！） ---
    if (track.drumStyle === 'boss_fox') {
      if (isFillZone) {
        if (inBar === 12 || inBar === 14 || inBar === 15) this.bgmSnare(ctx, graph, drums, time, 0.18);
        if (inBar === 13) this.bgmTaikoVoice(ctx, graph, drums, time, 0.24, 118);
      } else {
        if (inBar === 0 || inBar === 6 || inBar === 8) this.bgmTaikoVoice(ctx, graph, drums, time, 0.26, 105);
        if (inBar === 3 || inBar === 11) this.bgmRimshot(ctx, graph, drums, time, 0.085);
        if (inBar === 4 || inBar === 12) this.bgmSnare(ctx, graph, drums, time, 0.18);
        if (inBar % 2 === 0) {
          this.bgmHiHat(ctx, graph, drums, time, inBar % 4 === 2 ? 0.055 : 0.028, inBar === 14 && bossPhase >= 2);
        }
      }
      return;
    }

    // --- Boss 3：零号机械猫神（104 BPM 半拍末日巨神踏步 + 工业铁砧重锤！） ---
    if (track.drumStyle === 'boss_catgod') {
      if (isFillZone) {
        if (inBar === 12 || inBar === 14) {
          this.bgmKick(ctx, graph, drums, time, 0.32, 0.35);
          this.bgmIndustrialClang(ctx, graph, drums, time, 0.12);
        }
        if (inBar === 15) this.bgmSnare(ctx, graph, drums, time, 0.22);
      } else {
        const heavyKick =
          inBar === 0 ||
          inBar === 10 ||
          (bossPhase >= 2 && inBar === 6) ||
          (bossPhase === 3 && (inBar === 4 || inBar === 14));
        if (heavyKick) this.bgmKick(ctx, graph, drums, time, 0.32, 0.36);
        if (inBar === 8) {
          this.bgmSnare(ctx, graph, drums, time, 0.24);
          this.bgmIndustrialClang(ctx, graph, drums, time, 0.11);
        }
        if (inBar % 2 === 0 && (bossPhase >= 2 || inBar % 4 === 2)) {
          this.bgmHiHat(ctx, graph, drums, time, inBar % 4 === 2 ? 0.05 : 0.026, inBar === 12);
        }
      }
      return;
    }

    // --- 无尽 Boss《星穹霸主》 ---
    if (track.drumStyle === 'boss_endless') {
      if (isFillZone) {
        this.bgmSnare(ctx, graph, drums, time, 0.16 + (inBar - 12) * 0.02);
        if (inBar === 12 || inBar === 14) this.bgmKick(ctx, graph, drums, time, 0.26, 0.44);
      } else {
        if (inBar % 4 === 0 || (bossPhase === 3 && inBar === 14)) this.bgmKick(ctx, graph, drums, time, 0.26, 0.44);
        if (inBar === 4 || inBar === 12) this.bgmSnare(ctx, graph, drums, time, 0.19);
        if (inBar % 2 === 0) this.bgmHiHat(ctx, graph, drums, time, inBar % 4 === 2 ? 0.056 : 0.03, inBar === 14);
      }
      return;
    }

    // --- 常规战斗 4 种地图鼓组 ---
    if (isFillZone) {
      const fillAcc = 0.13 + (inBar - 12) * 0.024;
      this.bgmSnare(ctx, graph, drums, time, fillAcc);
      if (inBar === 12 || inBar === 14) this.bgmKick(ctx, graph, drums, time, 0.23, 0.46);
    } else if (track.drumStyle === 'shrine') {
      if (inBar === 0 || inBar === 6 || inBar === 8 || inBar === 14) this.bgmKick(ctx, graph, drums, time, 0.24, 0.5);
      if (inBar === 4 || inBar === 12) this.bgmSnare(ctx, graph, drums, time, 0.175);
      if (inBar === 3 || inBar === 11) this.bgmRimshot(ctx, graph, drums, time, 0.065);
      if (inBar % 2 === 0) this.bgmHiHat(ctx, graph, drums, time, inBar % 4 === 2 ? 0.056 : 0.03, inBar === 14);
    } else if (track.drumStyle === 'industrial') {
      if (inBar % 4 === 0 || inBar === 14) this.bgmKick(ctx, graph, drums, time, 0.26, 0.44);
      if (inBar === 4 || inBar === 12) this.bgmSnare(ctx, graph, drums, time, 0.19);
      this.bgmHiHat(ctx, graph, drums, time, inBar % 4 === 2 ? 0.06 : 0.028, inBar === 6);
    } else if (track.drumStyle === 'trance') {
      if (inBar % 4 === 0) this.bgmKick(ctx, graph, drums, time, 0.25, 0.45);
      if (inBar === 4 || inBar === 12) this.bgmSnare(ctx, graph, drums, time, 0.175);
      if (inBar % 4 === 2) this.bgmHiHat(ctx, graph, drums, time, 0.062, true);
      else if (inBar % 2 === 1) this.bgmHiHat(ctx, graph, drums, time, 0.03, false);
    } else {
      if (inBar % 4 === 0) this.bgmKick(ctx, graph, drums, time, 0.24, 0.5);
      if (inBar === 4 || inBar === 12) this.bgmSnare(ctx, graph, drums, time, 0.17);
      if (inBar % 2 === 0 || inBar === 15) {
        this.bgmHiHat(ctx, graph, drums, time, inBar % 4 === 2 ? 0.056 : 0.032, inBar === 14);
      }
    }
  }

  // ===== 新增 Boss 专属乐器声部（末日铜管 / 教堂管风琴 / 幽灵唱诗 / 悲壮弓弦 / 太鼓 / 青铜大钟 / 木梆） =====

  /** 零号机械猫神专属：末日史诗铜管 BWAAM（缓慢推起滤波器 + 双失谐锯齿 + 模拟饱和 + 厅堂混响） */
  private bgmBrassHornVoice(
    ctx: BaseAudioContext,
    graph: BgmSynthGraph,
    dest: AudioNode,
    freq: number,
    time: number,
    dur: number,
    peak: number,
  ): void {
    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    const sub = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    oscA.type = 'sawtooth';
    oscB.type = 'sawtooth';
    sub.type = 'triangle';
    oscA.frequency.setValueAtTime(freq, time);
    oscB.frequency.setValueAtTime(freq, time);
    sub.frequency.setValueAtTime(freq * 0.5, time);
    oscA.detune.setValueAtTime(-9, time);
    oscB.detune.setValueAtTime(9, time);

    filter.type = 'lowpass';
    filter.Q.setValueAtTime(2.2, time);
    filter.frequency.setValueAtTime(220, time);
    filter.frequency.exponentialRampToValueAtTime(1850, time + Math.min(0.28, dur * 0.35));
    filter.frequency.exponentialRampToValueAtTime(420, time + dur);

    if (time > 0) gain.gain.setValueAtTime(0, 0);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + Math.min(0.14, dur * 0.2));
    gain.gain.setValueAtTime(peak * 0.85, time + dur * 0.68);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    gain.gain.linearRampToValueAtTime(0, time + dur + 0.015);

    oscA.connect(filter);
    oscB.connect(filter);
    sub.connect(filter);

    if (!graph.lightweight && graph.saturationCurve && typeof ctx.createWaveShaper === 'function') {
      const shaper = ctx.createWaveShaper();
      shaper.curve = graph.saturationCurve;
      filter.connect(shaper);
      shaper.connect(gain);
      if (graph.attachCleanup) {
        oscA.onended = () => {
          oscA.disconnect();
          oscB.disconnect();
          sub.disconnect();
          filter.disconnect();
          shaper.disconnect();
          gain.disconnect();
        };
      }
    } else {
      filter.connect(gain);
      if (graph.attachCleanup) {
        oscA.onended = () => {
          oscA.disconnect();
          oscB.disconnect();
          sub.disconnect();
          filter.disconnect();
          gain.disconnect();
        };
      }
    }

    gain.connect(dest);
    if (graph.reverbSend) gain.connect(graph.reverbSend);
    oscA.start(time);
    oscB.start(time);
    sub.start(time);
    oscA.stop(time + dur + 0.04);
    oscB.stop(time + dur + 0.04);
    sub.stop(time + dur + 0.04);
  }

  /** 零号机械猫神专属：大教堂神圣管风琴（基频 + 八度 + 十二度泛音管叠加） */
  private bgmCathedralOrganVoice(
    ctx: BaseAudioContext,
    graph: BgmSynthGraph,
    dest: AudioNode,
    freq: number,
    time: number,
    dur: number,
    peak: number,
  ): void {
    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const o3 = graph.lightweight ? null : ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    o1.type = 'triangle';
    o2.type = 'sawtooth';
    o1.frequency.setValueAtTime(freq, time);
    o2.frequency.setValueAtTime(freq * 2, time);

    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.32, time);
    const g3 = o3 ? ctx.createGain() : null;
    if (o3 && g3) {
      o3.type = 'sine';
      o3.frequency.setValueAtTime(freq * 3, time);
      g3.gain.setValueAtTime(0.18, time);
    }

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1450, time);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.16);
    gain.gain.setValueAtTime(peak * 0.9, time + dur * 0.8);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    gain.gain.linearRampToValueAtTime(0, time + dur + 0.015);

    o1.connect(filter);
    o2.connect(g2);
    g2.connect(filter);
    if (o3 && g3) {
      o3.connect(g3);
      g3.connect(filter);
    }
    filter.connect(gain);
    gain.connect(dest);
    if (graph.reverbSend) gain.connect(graph.reverbSend);

    if (graph.attachCleanup) {
      o1.onended = () => {
        o1.disconnect();
        o2.disconnect();
        o3?.disconnect();
        g2.disconnect();
        g3?.disconnect();
        filter.disconnect();
        gain.disconnect();
      };
    }
    o1.start(time);
    o2.start(time);
    o3?.start(time);
    o1.stop(time + dur + 0.04);
    o2.stop(time + dur + 0.04);
    o3?.stop(time + dur + 0.04);
  }

  /** 九尾炎魔狐 / 机械猫神 P2+：幽灵唱诗共振峰领奏（双带通共振模拟人声 "Ah/Oo" 妖异圣咏！） */
  private bgmChoirOrganVoice(
    ctx: BaseAudioContext,
    graph: BgmSynthGraph,
    dest: AudioNode,
    freq: number,
    time: number,
    dur: number,
    peak: number,
  ): void {
    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const f1 = ctx.createBiquadFilter();
    const f2 = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    oscA.type = 'sawtooth';
    oscB.type = 'triangle';
    oscA.frequency.setValueAtTime(freq, time);
    oscB.frequency.setValueAtTime(freq, time);
    oscA.detune.setValueAtTime(-6, time);
    oscB.detune.setValueAtTime(6, time);

    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(5.6, time);
    lfoGain.gain.setValueAtTime(freq * 0.012, time);
    lfo.connect(lfoGain);
    lfoGain.connect(oscA.frequency);
    lfoGain.connect(oscB.frequency);

    f1.type = 'bandpass';
    f1.frequency.setValueAtTime(Math.max(480, Math.min(1800, freq * 1.45)), time);
    f1.Q.setValueAtTime(3.0, time);

    f2.type = 'lowpass';
    f2.frequency.setValueAtTime(2400, time);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + Math.min(0.14, dur * 0.25));
    gain.gain.setValueAtTime(peak * 0.85, time + dur * 0.72);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    gain.gain.linearRampToValueAtTime(0, time + dur + 0.015);

    oscA.connect(f1);
    oscB.connect(f1);
    f1.connect(f2);
    f2.connect(gain);
    gain.connect(dest);
    if (graph.reverbSend) gain.connect(graph.reverbSend);
    if (graph.delaySend) gain.connect(graph.delaySend);

    if (graph.attachCleanup) {
      oscA.onended = () => {
        oscA.disconnect();
        oscB.disconnect();
        lfo.disconnect();
        lfoGain.disconnect();
        f1.disconnect();
        f2.disconnect();
        gain.disconnect();
      };
    }
    oscA.start(time);
    oscB.start(time);
    lfo.start(time);
    oscA.stop(time + dur + 0.04);
    oscB.stop(time + dur + 0.04);
    lfo.stop(time + dur + 0.04);
  }

  /** 竹林鬼武者专属：凄厉武士二胡/尺八弓弦主音（带下滑起音 + 表现力颤音 + 厅堂混响） */
  private bgmErhuVoice(
    ctx: BaseAudioContext,
    graph: BgmSynthGraph,
    dest: AudioNode,
    freq: number,
    time: number,
    dur: number,
    peak: number,
  ): void {
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const bp = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq * 0.94, time);
    osc.frequency.exponentialRampToValueAtTime(freq, time + 0.075);

    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(5.8, time);
    lfoGain.gain.setValueAtTime(0.001, time);
    lfoGain.gain.linearRampToValueAtTime(freq * 0.016, time + 0.22);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(Math.min(2800, freq * 2.1), time);
    bp.Q.setValueAtTime(1.8, time);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.09);
    gain.gain.setValueAtTime(peak * 0.88, time + dur * 0.72);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    gain.gain.linearRampToValueAtTime(0, time + dur + 0.015);

    osc.connect(bp);
    bp.connect(gain);
    gain.connect(dest);
    if (graph.reverbSend) gain.connect(graph.reverbSend);
    if (graph.delaySend) gain.connect(graph.delaySend);

    if (graph.attachCleanup) {
      osc.onended = () => {
        osc.disconnect();
        lfo.disconnect();
        lfoGain.disconnect();
        bp.disconnect();
        gain.disconnect();
      };
    }
    osc.start(time);
    lfo.start(time);
    osc.stop(time + dur + 0.04);
    lfo.stop(time + dur + 0.04);
  }

  /** 平滑连续侧链压低（使用 setTargetAtTime 杜绝快速连打跳变，同时保持紧致律动回弹） */
  private triggerSmoothSidechain(graph: BgmSynthGraph, time: number, depth: number, releaseTau: number): void {
    const sc = graph.sidechainBus.gain;
    sc.cancelScheduledValues(time);
    sc.setTargetAtTime(Math.max(0.25, Math.min(0.95, depth)), time, 0.0025);
    sc.setTargetAtTime(1.0, time + 0.01, releaseTau);
  }

  /** 和风重型太鼓战鼓（深沉木腔共鸣 + 鼓槌皮面拍击 + 平滑侧链抽吸） */
  private bgmTaikoVoice(
    ctx: BaseAudioContext,
    graph: BgmSynthGraph,
    dest: AudioNode,
    time: number,
    peak: number,
    baseFreq = 104,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq * 1.45, time);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.56, time + 0.16);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.34);
    gain.gain.linearRampToValueAtTime(0, time + 0.352);
    osc.connect(gain);
    gain.connect(dest);
    if (graph.reverbSend) gain.connect(graph.reverbSend);
    if (graph.attachCleanup) {
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };
    }
    osc.start(time);
    osc.stop(time + 0.36);

    // 鼓皮拍击中低噪（带 3ms 软起音防爆音）
    if (graph.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = graph.noiseBuffer;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(720, time);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, time);
      ng.gain.linearRampToValueAtTime(peak * 0.45, time + 0.003);
      ng.gain.exponentialRampToValueAtTime(0.0001, time + 0.055);
      ng.gain.linearRampToValueAtTime(0, time + 0.062);
      src.connect(lp);
      lp.connect(ng);
      ng.connect(dest);
      if (graph.attachCleanup) {
        src.onended = () => {
          src.disconnect();
          lp.disconnect();
          ng.disconnect();
        };
      }
      src.start(time);
      src.stop(time + 0.068);
    }

    this.triggerSmoothSidechain(graph, time, 0.56, 0.036);
  }

  /** 竹林鬼武者专属：和风木梆/击柝（清脆干爽的双共振木击声，带微起音防咔哒） */
  private bgmClapperVoice(ctx: BaseAudioContext, graph: BgmSynthGraph, dest: AudioNode, time: number, peak: number): void {
    [1380, 2240].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, time);
      osc.frequency.exponentialRampToValueAtTime(f * 0.88, time + 0.032);
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(peak * (idx === 0 ? 1 : 0.6), time + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.042);
      gain.gain.linearRampToValueAtTime(0, time + 0.048);
      osc.connect(gain);
      gain.connect(dest);
      if (graph.reverbSend) gain.connect(graph.reverbSend);
      if (graph.attachCleanup) {
        osc.onended = () => {
          osc.disconnect();
          gain.disconnect();
        };
      }
      osc.start(time);
      osc.stop(time + 0.054);
    });
  }

  /** 九尾炎魔狐专属：神殿深沉青铜妖钟/大锣（长尾金属泛音） */
  private bgmGongVoice(
    ctx: BaseAudioContext,
    graph: BgmSynthGraph,
    dest: AudioNode,
    freq: number,
    time: number,
    dur: number,
    peak: number,
  ): void {
    const ratios = graph.lightweight ? [1, 1.414, 2.09] : [1, 1.414, 2.09, 2.76];
    ratios.forEach((r, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq * r, time);
      const p = peak / (idx + 1);
      const d = dur * (1 - idx * 0.14);
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(p, time + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + d);
      gain.gain.linearRampToValueAtTime(0, time + d + 0.015);
      osc.connect(gain);
      gain.connect(dest);
      if (graph.reverbSend) gain.connect(graph.reverbSend);
      if (graph.attachCleanup) {
        osc.onended = () => {
          osc.disconnect();
          gain.disconnect();
        };
      }
      osc.start(time);
      osc.stop(time + dur + 0.05);
    });
  }

  // ===== 常规地图乐器声部 =====

  private bgmPadVoice(
    ctx: BaseAudioContext,
    graph: BgmSynthGraph,
    dest: AudioNode,
    freq: number,
    time: number,
    dur: number,
    peak: number,
    dark: boolean,
  ): void {
    const oscA = ctx.createOscillator();
    const oscB = graph.lightweight ? null : ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    oscA.type = dark ? 'sawtooth' : 'triangle';
    oscA.frequency.setValueAtTime(freq, time);
    oscA.detune.setValueAtTime(oscB ? -7 : 0, time);
    if (oscB) {
      oscB.type = 'triangle';
      oscB.frequency.setValueAtTime(freq, time);
      oscB.detune.setValueAtTime(7, time);
    }

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(dark ? 680 : 1050, time);
    filter.Q.setValueAtTime(1.1, time);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + Math.min(0.24, dur * 0.22));
    gain.gain.setValueAtTime(peak * 0.84, time + dur * 0.72);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    gain.gain.linearRampToValueAtTime(0, time + dur + 0.015);

    oscA.connect(filter);
    oscB?.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    if (graph.reverbSend) gain.connect(graph.reverbSend);

    if (graph.attachCleanup) {
      oscA.onended = () => {
        oscA.disconnect();
        oscB?.disconnect();
        filter.disconnect();
        gain.disconnect();
      };
    }
    oscA.start(time);
    oscB?.start(time);
    oscA.stop(time + dur + 0.03);
    oscB?.stop(time + dur + 0.03);
  }

  private bgmSubWarmBass(
    ctx: BaseAudioContext,
    graph: BgmSynthGraph,
    dest: AudioNode,
    freq: number,
    time: number,
    dur: number,
    peak: number,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    gain.gain.linearRampToValueAtTime(0, time + dur + 0.012);
    osc.connect(gain);
    gain.connect(dest);
    if (graph.attachCleanup) {
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };
    }
    osc.start(time);
    osc.stop(time + dur + 0.025);
  }

  private bgmFmBassVoice(
    ctx: BaseAudioContext,
    graph: BgmSynthGraph,
    dest: AudioNode,
    freq: number,
    time: number,
    dur: number,
    peak: number,
    modDepth: number,
    softMenu = false,
  ): void {
    const carrier = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const modGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    carrier.type = softMenu ? 'triangle' : 'sawtooth';
    carrier.frequency.setValueAtTime(freq, time);

    mod.type = 'sine';
    mod.frequency.setValueAtTime(freq * 2, time);
    modGain.gain.setValueAtTime(softMenu ? modDepth * 0.45 : modDepth, time);
    modGain.gain.exponentialRampToValueAtTime(10, time + dur);

    filter.type = 'lowpass';
    // 大厅待机使用温和低 Q 且跳过硬饱和削波，彻底消除 CH.03《深空矩阵》低中频“bo bo”失真闷响；战斗保持扎实低频冲击力
    filter.Q.setValueAtTime(softMenu ? 1.4 : 2.4, time);
    filter.frequency.setValueAtTime(softMenu ? 880 : 1200, time);
    filter.frequency.exponentialRampToValueAtTime(softMenu ? 160 : 150, time + dur);

    if (time > 0) gain.gain.setValueAtTime(0, 0);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + (softMenu ? 0.012 : 0.006));
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    gain.gain.linearRampToValueAtTime(0, time + dur + 0.012);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(filter);

    if (!softMenu && !graph.lightweight && graph.saturationCurve && typeof ctx.createWaveShaper === 'function') {
      const shaper = ctx.createWaveShaper();
      shaper.curve = graph.saturationCurve;
      filter.connect(shaper);
      shaper.connect(gain);
      if (graph.attachCleanup) {
        carrier.onended = () => {
          carrier.disconnect();
          mod.disconnect();
          modGain.disconnect();
          filter.disconnect();
          shaper.disconnect();
          gain.disconnect();
        };
      }
    } else {
      filter.connect(gain);
      if (graph.attachCleanup) {
        carrier.onended = () => {
          carrier.disconnect();
          mod.disconnect();
          modGain.disconnect();
          filter.disconnect();
          gain.disconnect();
        };
      }
    }

    gain.connect(dest);
    carrier.start(time);
    mod.start(time);
    carrier.stop(time + dur + 0.025);
    mod.stop(time + dur + 0.025);
  }

  private bgmSupersawVoice(
    ctx: BaseAudioContext,
    graph: BgmSynthGraph,
    dest: AudioNode,
    freq: number,
    time: number,
    dur: number,
    peak: number,
    cutoffPeak: number,
    sendEffects: boolean,
  ): void {
    const detunes = graph.lightweight ? [-8, 8] : [-11, 0, 11];
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    filter.type = 'lowpass';
    filter.Q.setValueAtTime(2.6, time);
    filter.frequency.setValueAtTime(cutoffPeak, time);
    filter.frequency.exponentialRampToValueAtTime(620, time + dur);

    const perVoiceGain = peak / (graph.lightweight ? 1.6 : 2.2);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(perVoiceGain, time + 0.009);
    gain.gain.setValueAtTime(perVoiceGain * 0.72, time + dur * 0.55);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    gain.gain.linearRampToValueAtTime(0, time + dur + 0.012);

    const oscs: OscillatorNode[] = [];
    for (let i = 0; i < detunes.length; i++) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(freq, time);
      o.detune.setValueAtTime(detunes[i], time);
      o.connect(filter);
      oscs.push(o);
    }

    filter.connect(gain);
    gain.connect(dest);
    if (sendEffects) {
      if (graph.delaySend) gain.connect(graph.delaySend);
      if (graph.reverbSend) gain.connect(graph.reverbSend);
    }

    if (graph.attachCleanup) {
      oscs[0].onended = () => {
        for (const o of oscs) o.disconnect();
        filter.disconnect();
        gain.disconnect();
      };
    }
    for (const o of oscs) {
      o.start(time);
      o.stop(time + dur + 0.025);
    }
  }

  private bgmGuzhengLead(
    ctx: BaseAudioContext,
    graph: BgmSynthGraph,
    dest: AudioNode,
    freq: number,
    time: number,
    dur: number,
    peak: number,
    sendEffects: boolean,
  ): void {
    const body = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    body.type = 'triangle';
    body.frequency.setValueAtTime(freq * 1.012, time);
    body.frequency.exponentialRampToValueAtTime(freq, time + 0.035);

    overtone.type = 'sawtooth';
    overtone.frequency.setValueAtTime(freq * 2, time);

    const overGain = ctx.createGain();
    overGain.gain.setValueAtTime(0.32, time);
    overGain.gain.exponentialRampToValueAtTime(0.01, time + Math.min(0.11, dur));

    filter.type = 'lowpass';
    filter.Q.setValueAtTime(3.0, time);
    filter.frequency.setValueAtTime(4200, time);
    filter.frequency.exponentialRampToValueAtTime(680, time + dur);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    gain.gain.linearRampToValueAtTime(0, time + dur + 0.012);

    body.connect(filter);
    overtone.connect(overGain);
    overGain.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    if (sendEffects) {
      if (graph.delaySend) gain.connect(graph.delaySend);
      if (graph.reverbSend) gain.connect(graph.reverbSend);
    }

    if (graph.attachCleanup) {
      body.onended = () => {
        body.disconnect();
        overtone.disconnect();
        overGain.disconnect();
        filter.disconnect();
        gain.disconnect();
      };
    }
    body.start(time);
    overtone.start(time);
    body.stop(time + dur + 0.025);
    overtone.stop(time + dur + 0.025);
  }

  private bgmShamisenLead(
    ctx: BaseAudioContext,
    graph: BgmSynthGraph,
    dest: AudioNode,
    freq: number,
    time: number,
    dur: number,
    peak: number,
    sendEffects: boolean,
  ): void {
    const osc = ctx.createOscillator();
    const sub = ctx.createOscillator();
    const bp = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq * 1.028, time);
    osc.frequency.exponentialRampToValueAtTime(freq, time + 0.022);

    sub.type = 'square';
    sub.frequency.setValueAtTime(freq * 0.5, time);
    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.22, time);

    bp.type = 'bandpass';
    bp.Q.setValueAtTime(1.8, time);
    bp.frequency.setValueAtTime(Math.min(5400, freq * 3.8), time);
    bp.frequency.exponentialRampToValueAtTime(Math.max(420, freq * 1.15), time + dur);

    const envEnd = Math.min(dur, 0.32);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + envEnd);
    gain.gain.linearRampToValueAtTime(0, time + envEnd + 0.012);

    osc.connect(bp);
    sub.connect(subGain);
    subGain.connect(bp);
    bp.connect(gain);
    gain.connect(dest);
    if (sendEffects) {
      if (graph.delaySend) gain.connect(graph.delaySend);
      if (graph.reverbSend) gain.connect(graph.reverbSend);
    }

    if (graph.attachCleanup) {
      osc.onended = () => {
        osc.disconnect();
        sub.disconnect();
        subGain.disconnect();
        bp.disconnect();
        gain.disconnect();
      };
    }
    osc.start(time);
    sub.start(time);
    osc.stop(time + dur + 0.025);
    sub.stop(time + dur + 0.025);
  }

  private bgmAcidLead(
    ctx: BaseAudioContext,
    graph: BgmSynthGraph,
    dest: AudioNode,
    freq: number,
    time: number,
    dur: number,
    peak: number,
    cutoffPeak: number,
    sendEffects: boolean,
    q = 4.6,
    endCutoff = 360,
  ): void {
    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    oscA.type = 'sawtooth';
    oscB.type = 'square';
    oscA.frequency.setValueAtTime(freq, time);
    oscB.frequency.setValueAtTime(freq, time);
    oscB.detune.setValueAtTime(6, time);

    filter.type = 'lowpass';
    filter.Q.setValueAtTime(q, time);
    filter.frequency.setValueAtTime(cutoffPeak, time);
    filter.frequency.exponentialRampToValueAtTime(endCutoff, time + dur);

    if (time > 0) gain.gain.setValueAtTime(0, 0);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    gain.gain.linearRampToValueAtTime(0, time + dur + 0.012);

    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    if (sendEffects) {
      if (graph.delaySend) gain.connect(graph.delaySend);
      if (graph.reverbSend) gain.connect(graph.reverbSend);
    }

    if (graph.attachCleanup) {
      oscA.onended = () => {
        oscA.disconnect();
        oscB.disconnect();
        filter.disconnect();
        gain.disconnect();
      };
    }
    oscA.start(time);
    oscB.start(time);
    oscA.stop(time + dur + 0.025);
    oscB.stop(time + dur + 0.025);
  }

  private bgmFluteVoice(
    ctx: BaseAudioContext,
    graph: BgmSynthGraph,
    dest: AudioNode,
    freq: number,
    time: number,
    dur: number,
    peak: number,
  ): void {
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(5.2, time);
    lfoGain.gain.setValueAtTime(freq * 0.011, time);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + Math.min(0.22, dur * 0.25));
    gain.gain.setValueAtTime(peak * 0.8, time + dur * 0.72);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    gain.gain.linearRampToValueAtTime(0, time + dur + 0.015);

    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    osc.connect(gain);
    gain.connect(dest);
    if (graph.reverbSend) gain.connect(graph.reverbSend);

    if (graph.attachCleanup) {
      osc.onended = () => {
        osc.disconnect();
        lfo.disconnect();
        lfoGain.disconnect();
        gain.disconnect();
      };
    }
    osc.start(time);
    lfo.start(time);
    osc.stop(time + dur + 0.03);
    lfo.stop(time + dur + 0.03);
  }

  private bgmBellVoice(
    ctx: BaseAudioContext,
    graph: BgmSynthGraph,
    dest: AudioNode,
    freq: number,
    time: number,
    dur: number,
    peak: number,
  ): void {
    const carrier = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const modGain = ctx.createGain();
    const gain = ctx.createGain();

    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(freq, time);
    mod.type = 'sine';
    mod.frequency.setValueAtTime(freq * 2.756, time);
    modGain.gain.setValueAtTime(freq * 0.65, time);
    modGain.gain.exponentialRampToValueAtTime(1, time + dur);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    gain.gain.linearRampToValueAtTime(0, time + dur + 0.015);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(gain);
    gain.connect(dest);
    if (graph.reverbSend) gain.connect(graph.reverbSend);

    if (graph.attachCleanup) {
      carrier.onended = () => {
        carrier.disconnect();
        mod.disconnect();
        modGain.disconnect();
        gain.disconnect();
      };
    }
    carrier.start(time);
    mod.start(time);
    carrier.stop(time + dur + 0.03);
    mod.stop(time + dur + 0.03);
  }

  private bgmIndustrialClang(ctx: BaseAudioContext, graph: BgmSynthGraph, dest: AudioNode, time: number, peak: number): void {
    const osc = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const modGain = ctx.createGain();
    const hp = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'square';
    osc.frequency.setValueAtTime(340, time);
    mod.type = 'sawtooth';
    mod.frequency.setValueAtTime(1047, time);
    modGain.gain.setValueAtTime(720, time);
    modGain.gain.exponentialRampToValueAtTime(20, time + 0.22);

    hp.type = 'highpass';
    hp.frequency.setValueAtTime(1100, time);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.24);
    gain.gain.linearRampToValueAtTime(0, time + 0.252);

    mod.connect(modGain);
    modGain.connect(osc.frequency);
    osc.connect(hp);
    hp.connect(gain);
    gain.connect(dest);
    if (graph.reverbSend) gain.connect(graph.reverbSend);

    if (graph.attachCleanup) {
      osc.onended = () => {
        osc.disconnect();
        mod.disconnect();
        modGain.disconnect();
        hp.disconnect();
        gain.disconnect();
      };
    }
    osc.start(time);
    mod.start(time);
    osc.stop(time + 0.26);
    mod.stop(time + 0.26);
  }

  private bgmArpPluck(
    ctx: BaseAudioContext,
    graph: BgmSynthGraph,
    dest: AudioNode,
    freq: number,
    time: number,
    dur: number,
    peak: number,
    cutoff: number,
  ): void {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(freq, time);
    filter.type = 'lowpass';
    filter.Q.setValueAtTime(2.0, time);
    filter.frequency.setValueAtTime(cutoff, time);
    filter.frequency.exponentialRampToValueAtTime(420, time + dur);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    gain.gain.linearRampToValueAtTime(0, time + dur + 0.012);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    if (graph.delaySend) gain.connect(graph.delaySend);
    if (graph.attachCleanup) {
      osc.onended = () => {
        osc.disconnect();
        filter.disconnect();
        gain.disconnect();
      };
    }
    osc.start(time);
    osc.stop(time + dur + 0.025);
  }

  private bgmKick(
    ctx: BaseAudioContext,
    graph: BgmSynthGraph,
    dest: AudioNode,
    time: number,
    peak: number,
    sidechainDepth = 0.5,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(155, time);
    osc.frequency.exponentialRampToValueAtTime(36, time + 0.1);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.2);
    gain.gain.linearRampToValueAtTime(0, time + 0.212);
    osc.connect(gain);
    gain.connect(dest);
    if (graph.attachCleanup) {
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };
    }
    osc.start(time);
    osc.stop(time + 0.22);

    const click = ctx.createOscillator();
    const clickGain = ctx.createGain();
    click.type = 'triangle';
    click.frequency.setValueAtTime(950, time);
    click.frequency.exponentialRampToValueAtTime(140, time + 0.018);
    clickGain.gain.setValueAtTime(0.0001, time);
    clickGain.gain.linearRampToValueAtTime(peak * 0.45, time + 0.0012);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.022);
    clickGain.gain.linearRampToValueAtTime(0, time + 0.026);
    click.connect(clickGain);
    clickGain.connect(dest);
    if (graph.attachCleanup) {
      click.onended = () => {
        click.disconnect();
        clickGain.disconnect();
      };
    }
    click.start(time);
    click.stop(time + 0.03);

    this.triggerSmoothSidechain(graph, time, sidechainDepth, 0.032);
  }

  private bgmSnare(ctx: BaseAudioContext, graph: BgmSynthGraph, dest: AudioNode, time: number, peak: number): void {
    if (graph.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = graph.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2200, time);
      bp.Q.setValueAtTime(0.95, time);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(peak, time + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.15);
      gain.gain.linearRampToValueAtTime(0, time + 0.158);
      src.connect(bp);
      bp.connect(gain);
      gain.connect(dest);
      if (graph.reverbSend) gain.connect(graph.reverbSend);
      if (graph.attachCleanup) {
        src.onended = () => {
          src.disconnect();
          bp.disconnect();
          gain.disconnect();
        };
      }
      src.start(time);
      src.stop(time + 0.165);
    }
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, time);
    osc.frequency.exponentialRampToValueAtTime(118, time + 0.06);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak * 0.62, time + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.085);
    gain.gain.linearRampToValueAtTime(0, time + 0.092);
    osc.connect(gain);
    gain.connect(dest);
    if (graph.attachCleanup) {
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };
    }
    osc.start(time);
    osc.stop(time + 0.098);
  }

  private bgmRimshot(ctx: BaseAudioContext, graph: BgmSynthGraph, dest: AudioNode, time: number, peak: number): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, time);
    osc.frequency.exponentialRampToValueAtTime(260, time + 0.03);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.045);
    gain.gain.linearRampToValueAtTime(0, time + 0.052);
    osc.connect(gain);
    gain.connect(dest);
    if (graph.reverbSend) gain.connect(graph.reverbSend);
    if (graph.attachCleanup) {
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };
    }
    osc.start(time);
    osc.stop(time + 0.058);
  }

  private bgmHiHat(ctx: BaseAudioContext, graph: BgmSynthGraph, dest: AudioNode, time: number, peak: number, open: boolean): void {
    if (!graph.noiseBuffer) return;
    const dur = open ? 0.13 : 0.036;
    const src = ctx.createBufferSource();
    src.buffer = graph.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(open ? 6200 : 7600, time);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.0025);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    gain.gain.linearRampToValueAtTime(0, time + dur + 0.006);
    src.connect(hp);
    hp.connect(gain);
    gain.connect(dest);
    if (graph.attachCleanup) {
      src.onended = () => {
        src.disconnect();
        hp.disconnect();
        gain.disconnect();
      };
    }
    src.start(time);
    src.stop(time + dur + 0.012);
  }

  private bgmCrash(ctx: BaseAudioContext, graph: BgmSynthGraph, dest: AudioNode, time: number, peak: number): void {
    if (!graph.noiseBuffer) return;
    const dur = 0.65;
    const src = ctx.createBufferSource();
    src.buffer = graph.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(4800, time);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    gain.gain.linearRampToValueAtTime(0, time + dur + 0.015);
    src.connect(hp);
    hp.connect(gain);
    gain.connect(dest);
    if (graph.reverbSend) gain.connect(graph.reverbSend);
    if (graph.attachCleanup) {
      src.onended = () => {
        src.disconnect();
        hp.disconnect();
        gain.disconnect();
      };
    }
    src.start(time);
    src.stop(time + dur + 0.025);
  }

  // ===== 音频总线与效果链初始化 =====

  private ensureCtx(): AudioContext | null {
    if (this.muted || this.adMuted || this.bgMuted) return null;
    if (!this.ctx) {
      const g = globalThis as unknown as {
        tap?: {
          createWebAudioContext?: () => AudioContext;
          onAudioInterruptionBegin?: (cb: () => void) => void;
          onAudioInterruptionEnd?: (cb: () => void) => void;
        };
        wx?: {
          createWebAudioContext?: () => AudioContext;
          onAudioInterruptionBegin?: (cb: () => void) => void;
          onAudioInterruptionEnd?: (cb: () => void) => void;
        };
        AudioContext?: typeof AudioContext;
        webkitAudioContext?: typeof AudioContext;
      };
      // 现代 iOS Safari 音频会话配置：防止被静音拨片误关或降级缓冲
      if (typeof navigator !== 'undefined') {
        const navWithAudio = navigator as unknown as { audioSession?: { type: string } };
        try {
          if (navWithAudio.audioSession) navWithAudio.audioSession.type = 'playback';
        } catch {
          // ignore unsupported audioSession
        }
      }

      const miniRt = g.tap ?? g.wx;
      if (miniRt?.createWebAudioContext) {
        this.ctx = miniRt.createWebAudioContext();
      } else {
        const Ctor = g.AudioContext || g.webkitAudioContext;
        if (!Ctor) return null;
        // 移动端使用 latencyHint: 'playback' 放大底层硬件音频缓冲，根治高帧率渲染下的 buffer underrun 刺啦杂音
        if (this.mobileAudio) {
          try {
            this.ctx = new Ctor({ latencyHint: 'playback' });
          } catch {
            this.ctx = new Ctor();
          }
        } else {
          this.ctx = new Ctor();
        }
      }
      if (miniRt?.onAudioInterruptionBegin) {
        miniRt.onAudioInterruptionBegin(() => this.setBackgroundMuted(true));
      }
      if (miniRt?.onAudioInterruptionEnd) {
        miniRt.onAudioInterruptionEnd(() => this.setBackgroundMuted(false));
      }
      this.initAudioGraph(this.ctx);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  private createNoiseBuffer(ctx: BaseAudioContext): AudioBuffer | null {
    if (typeof ctx.createBuffer !== 'function') return null;
    const len = Math.max(1, Math.floor((ctx.sampleRate || 44100) * 1.0));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate || 44100);
    const data = buf.getChannelData(0);
    let seed = 0x13579bdf;
    for (let i = 0; i < len; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      data[i] = (seed / 0xffffffff) * 2 - 1;
    }
    return buf;
  }

  public getSaturationCurve(): Float32Array<ArrayBuffer> {
    if (!this.saturationCurve) {
      // 奇数长度（257 点）精确对称饱和曲线：中点 i=128 严格映射 x=0 -> 0.0，彻底消除偶数曲线在静音输入产生的直流偏置（DC Offset）
      const curve = new Float32Array(257);
      for (let i = 0; i < 257; i++) {
        const x = i / 128 - 1;
        curve[i] = i === 128 ? 0 : Math.tanh(x * 2.2);
      }
      this.saturationCurve = curve;
    }
    return this.saturationCurve;
  }

  private createBgmSynthGraph(
    ctx: BaseAudioContext,
    outputBus: AudioNode,
    stepDur: number,
    lightweight: boolean,
    attachCleanup: boolean,
  ): BgmSynthGraph {
    const now = ctx.currentTime;
    const drumBus = ctx.createGain();
    drumBus.connect(outputBus);

    const sidechainBus = ctx.createGain();
    sidechainBus.gain.setValueAtTime(1.0, now);
    sidechainBus.connect(outputBus);

    let delayNode: DelayNode | null = null;
    let delaySend: GainNode | null = null;
    if (typeof ctx.createDelay === 'function' && typeof ctx.createBiquadFilter === 'function') {
      const delay = ctx.createDelay(1.2);
      delay.delayTime.setValueAtTime(Math.min(0.95, stepDur * 3), now);
      const fb = ctx.createGain();
      fb.gain.setValueAtTime(0.3, now);
      const damp = ctx.createBiquadFilter();
      damp.type = 'lowpass';
      damp.frequency.setValueAtTime(2200, now);
      const send = ctx.createGain();
      send.gain.setValueAtTime(lightweight ? 0.36 : 0.34, now);

      send.connect(delay);
      delay.connect(damp);
      damp.connect(fb);
      fb.connect(delay);
      damp.connect(outputBus);
      delayNode = delay;
      delaySend = send;
    }

    // 离线烘焙（lightweight=false）完整保留 1.45s 立体声厅堂混响；移动端实时降级模式跳过高耗 ConvolverNode 避免音频线程欠载
    let reverbSend: GainNode | null = null;
    if (!lightweight && typeof ctx.createConvolver === 'function' && typeof ctx.createBuffer === 'function') {
      const sampleRate = ctx.sampleRate || 44100;
      const irLen = Math.max(1, Math.floor(sampleRate * 1.45));
      const ir = ctx.createBuffer(2, irLen, sampleRate);
      let s1 = 0x2468ace1;
      let s2 = 0x97531fdb;
      const ch0 = ir.getChannelData(0);
      const ch1 = ir.getChannelData(1);
      for (let i = 0; i < irLen; i++) {
        const decay = Math.pow(1 - i / irLen, 2.7);
        s1 = (s1 * 1664525 + 1013904223) >>> 0;
        s2 = (s2 * 1664525 + 1013904223) >>> 0;
        ch0[i] = ((s1 / 0xffffffff) * 2 - 1) * decay;
        ch1[i] = ((s2 / 0xffffffff) * 2 - 1) * decay;
      }
      const conv = ctx.createConvolver();
      conv.buffer = ir;
      const revSend = ctx.createGain();
      revSend.gain.setValueAtTime(0.28, now);
      const revLp = ctx.createBiquadFilter();
      revLp.type = 'lowpass';
      revLp.frequency.setValueAtTime(3100, now);

      revSend.connect(conv);
      conv.connect(revLp);
      revLp.connect(outputBus);
      reverbSend = revSend;
    }

    return {
      sidechainBus,
      drumBus,
      reverbSend,
      delaySend,
      delayNode,
      noiseBuffer: this.createNoiseBuffer(ctx),
      saturationCurve: this.getSaturationCurve(),
      lightweight,
      attachCleanup,
    };
  }

  private initAudioGraph(ctx: AudioContext): void {
    this.noiseBuffer = this.createNoiseBuffer(ctx);
    this.getSaturationCurve();

    // 透明保护限幅器（阈值 -2dB，仅在 BGM + 大招 SFX 同时叠加超峰时兜底，绝不对已做完母带的静态 MP3 二次压扁！）
    const masterTrim = ctx.createGain();
    masterTrim.gain.setValueAtTime(1.0, ctx.currentTime);
    if (typeof ctx.createDynamicsCompressor === 'function') {
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.setValueAtTime(-2.5, ctx.currentTime);
      limiter.knee.setValueAtTime(6, ctx.currentTime);
      limiter.ratio.setValueAtTime(12, ctx.currentTime);
      limiter.attack.setValueAtTime(0.002, ctx.currentTime);
      limiter.release.setValueAtTime(0.1, ctx.currentTime);
      masterTrim.connect(limiter);
      limiter.connect(ctx.destination);
    } else {
      masterTrim.connect(ctx.destination);
    }

    this.sfxGain = ctx.createGain();
    this.sfxGain.connect(masterTrim);

    this.bgmDuckGain = ctx.createGain();
    this.bgmDuckGain.gain.setValueAtTime(1.0, ctx.currentTime);
    this.bgmDuckGain.connect(masterTrim);

    this.bgmGain = ctx.createGain();
    this.bgmGain.connect(this.bgmDuckGain);

    // realtimeGraph 惰性创建：离线烘焙模式下 live AudioContext 绝不挂载任何空闲 Convolver/Delay 节点
    this.applyBusGains();
  }

  private throttle(key: string, minMs: number): boolean {
    const now = performance.now();
    const prev = this.lastAt.get(key) ?? 0;
    if (now - prev < minMs) return false;
    this.lastAt.set(key, now);
    return true;
  }

  private jitter(pct = 0.08): number {
    return 1 + (Math.random() * 2 - 1) * pct;
  }

  private acquireSfxSlot(): boolean {
    const limit = this.mobileAudio ? 10 : 18;
    if (this.activeSfxVoices >= limit) return false;
    this.activeSfxVoices++;
    return true;
  }

  private releaseSfxSlot(): void {
    this.activeSfxVoices = Math.max(0, this.activeSfxVoices - 1);
  }

  private tone(
    freq: number,
    endFreq: number,
    dur: number,
    type: OscillatorType,
    peak: number,
    delay = 0,
    filterCutoff?: number,
  ): void {
    const ctx = this.ensureCtx();
    const out = this.sfxGain;
    if (!ctx || !out || this.sfxVolume <= 0.01 || peak <= 0.0005) return;
    if (!this.acquireSfxSlot()) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(24, freq), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(24, endFreq), now + dur);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + Math.max(0.003, Math.min(0.008, dur * 0.25)));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    gain.gain.linearRampToValueAtTime(0, now + dur + 0.012);

    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      this.releaseSfxSlot();
    };

    if (filterCutoff && typeof ctx.createBiquadFilter === 'function') {
      const flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(filterCutoff, now);
      osc.connect(flt);
      flt.connect(gain);
      osc.onended = () => {
        release();
        osc.disconnect();
        flt.disconnect();
        gain.disconnect();
      };
    } else {
      osc.connect(gain);
      osc.onended = () => {
        release();
        osc.disconnect();
        gain.disconnect();
      };
    }
    gain.connect(out);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  private noiseBurst(
    startFreq: number,
    endFreq: number,
    dur: number,
    peak: number,
    filterType: BiquadFilterType = 'bandpass',
    q = 1.4,
    delay = 0,
  ): void {
    const ctx = this.ensureCtx();
    const out = this.sfxGain;
    if (!ctx || !out || !this.noiseBuffer || this.sfxVolume <= 0.01 || peak <= 0.0005) return;
    if (!this.acquireSfxSlot()) return;

    const now = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const offset = Math.random() * Math.max(0.05, this.noiseBuffer.duration - dur - 0.05);

    const flt = ctx.createBiquadFilter();
    flt.type = filterType;
    flt.Q.setValueAtTime(q, now);
    flt.frequency.setValueAtTime(Math.max(60, startFreq), now);
    flt.frequency.exponentialRampToValueAtTime(Math.max(60, endFreq), now + dur);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + Math.max(0.003, Math.min(0.007, dur * 0.2)));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    gain.gain.linearRampToValueAtTime(0, now + dur + 0.012);

    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      this.releaseSfxSlot();
    };

    src.connect(flt);
    flt.connect(gain);
    gain.connect(out);
    src.onended = () => {
      release();
      src.disconnect();
      flt.disconnect();
      gain.disconnect();
    };
    src.start(now, offset, dur + 0.02);
  }

  public playUiClick(): void {
    if (this.throttle('ui_click', 40)) {
      const j = this.jitter(0.04);
      this.tone(820 * j, 1180 * j, 0.04, 'triangle', 0.07);
      this.noiseBurst(3800, 2400, 0.022, 0.035, 'highpass', 1.0);
    }
  }

  public playBossWarning(): void {
    this.duckBgm(0.68, 0.75);
    [220, 155.56, 220, 155.56].forEach((f, idx) => {
      const d = idx * 0.24;
      this.tone(f, f * 0.86, 0.21, 'sawtooth', 0.14, d, 1350);
      this.tone(f * 0.5, f * 0.44, 0.22, 'sine', 0.16, d);
    });
  }

  public play(ev: SoundEvent): void {
    switch (ev) {
      case 'slash':
        if (this.throttle('slash', 72)) {
          const j = this.jitter(0.09);
          this.noiseBurst(1350 * j, 3600 * j, 0.055, 0.14, 'bandpass', 2.1, 0);
          this.noiseBurst(3200 * j, 780 * j, 0.08, 0.11, 'bandpass', 1.6, 0.035);
          this.tone(1420 * j, 620 * j, 0.075, 'triangle', 0.06, 0.01);
          this.tone(260 * j, 110 * j, 0.08, 'sine', 0.075, 0);
        }
        break;

      case 'thrust':
        if (this.throttle('thrust', 78)) {
          const j = this.jitter(0.08);
          this.noiseBurst(2900 * j, 950 * j, 0.075, 0.14, 'bandpass', 2.4);
          this.tone(1860 * j, 1120 * j, 0.085, 'sine', 0.085);
          this.tone(2790 * j, 1980 * j, 0.06, 'triangle', 0.045, 0.01);
        }
        break;

      case 'shoot':
        if (this.throttle('shoot', 62)) {
          const j = this.jitter(0.1);
          this.noiseBurst(2600 * j, 900 * j, 0.034, 0.095, 'bandpass', 1.8);
          this.tone(920 * j, 280 * j, 0.06, 'triangle', 0.085, 0, 2200);
          this.tone(180 * j, 75 * j, 0.045, 'sine', 0.07);
        }
        break;

      case 'shotgun':
        if (this.throttle('shotgun', 85)) {
          const j = this.jitter(0.06);
          this.tone(142 * j, 36, 0.18, 'sine', 0.3);
          this.tone(275 * j, 68, 0.13, 'triangle', 0.18, 0, 720);
          this.noiseBurst(2200 * j, 240, 0.21, 0.25, 'lowpass', 0.9);
          this.noiseBurst(3800 * j, 1600, 0.03, 0.14, 'bandpass', 2.2);
        }
        break;

      case 'hit':
        if (this.throttle('hit', 52)) {
          const j = this.jitter(0.12);
          this.tone(215 * j, 86 * j, 0.052, 'sine', 0.085);
          this.noiseBurst(1100 * j, 420 * j, 0.032, 0.065, 'lowpass', 1.0);
        }
        break;

      case 'crit':
        if (this.throttle('crit', 62)) {
          const j = this.jitter(0.06);
          this.tone(160 * j, 52, 0.09, 'sine', 0.15);
          this.tone(1174.66 * j, 1567.98 * j, 0.11, 'triangle', 0.11);
          this.tone(1760 * j, 2349.32 * j, 0.12, 'sine', 0.08, 0.018);
          this.noiseBurst(4200 * j, 2200, 0.045, 0.08, 'highpass', 1.2);
        }
        break;

      case 'kill':
        if (this.throttle('kill', 60)) {
          const j = this.jitter(0.1);
          this.tone(520 * j, 145 * j, 0.09, 'triangle', 0.095, 0, 1800);
          this.noiseBurst(3400 * j, 980 * j, 0.07, 0.09, 'bandpass', 1.5);
        }
        break;

      case 'gold':
        if (this.throttle('gold', 42)) {
          const now = performance.now();
          if (now - this.lastGoldAt < 420) {
            this.goldComboStep = Math.min(GOLD_COMBO_RATIOS.length - 1, this.goldComboStep + 1);
          } else {
            this.goldComboStep = 0;
          }
          this.lastGoldAt = now;
          const mult = GOLD_COMBO_RATIOS[this.goldComboStep];
          this.tone(1174.66 * mult, 1567.98 * mult, 0.08, 'sine', 0.085);
          this.tone(2349.32 * mult, 2637.02 * mult, 0.09, 'sine', 0.05, 0.015);
        }
        break;

      case 'dash':
        this.noiseBurst(750, 3200, 0.07, 0.15, 'bandpass', 1.8, 0);
        this.noiseBurst(3000, 520, 0.11, 0.12, 'bandpass', 1.4, 0.05);
        this.tone(620, 1320, 0.065, 'triangle', 0.1, 0);
        this.tone(1180, 380, 0.11, 'sine', 0.09, 0.04);
        break;

      case 'ult':
        // 主动技释放绝不压低 BGM，避免战斗音乐出现突兀中断感
        this.tone(125, 32, 0.38, 'sine', 0.28);
        this.noiseBurst(550, 3600, 0.14, 0.16, 'bandpass', 1.2, 0);
        this.noiseBurst(2800, 340, 0.24, 0.14, 'lowpass', 0.9, 0.08);
        [293.66, 440, 587.33, 698.46, 880].forEach((f, idx) => {
          this.tone(f, f * 1.01, 0.26, idx % 2 === 0 ? 'triangle' : 'sine', 0.075, idx * 0.025);
        });
        break;

      case 'hurt':
        this.tone(145, 42, 0.2, 'sine', 0.25);
        this.tone(210, 72, 0.16, 'sawtooth', 0.13, 0, 680);
        this.noiseBurst(950, 220, 0.15, 0.16, 'lowpass', 1.1);
        break;

      case 'buy':
        this.tone(587.33, 880, 0.09, 'triangle', 0.11);
        this.tone(880, 1174.66, 0.11, 'sine', 0.09, 0.05);
        break;

      case 'merge':
        this.duckBgm(0.85, 0.28);
        this.noiseBurst(4200, 1800, 0.05, 0.1, 'bandpass', 2.8);
        [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
          this.tone(f, f * 1.015, 0.22, 'triangle', 0.11, idx * 0.055);
          this.tone(f * 2, f * 2.01, 0.16, 'sine', 0.045, idx * 0.055 + 0.01);
        });
        break;

      case 'wave_clear':
        this.duckBgm(0.85, 0.32);
        [392.0, 493.88, 587.33, 783.99, 987.77].forEach((f, idx) => {
          this.tone(f, f * 1.01, 0.28, 'triangle', 0.1, idx * 0.06);
        });
        break;
    }
  }
}
