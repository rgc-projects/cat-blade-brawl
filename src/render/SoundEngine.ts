import { SoundEvent } from '@core/GameEngine';

export type BgmMode = 'silent' | 'menu' | 'combat' | 'boss';
export type BgmTheme = 'bamboo' | 'shrine' | 'void' | 'endless';

type LeadTimbre = 'guzheng' | 'shamisen' | 'acid' | 'supersaw';
type AccentTimbre = 'flute' | 'bell' | 'clang' | 'sparkle';
type DrumStyle = 'bamboo' | 'shrine' | 'industrial' | 'trance';

interface TrackSpec {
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
}

interface ThemeSoundtrack {
  menu: TrackSpec;
  combat: TrackSpec;
  boss: TrackSpec;
}

// ============================================================================
// 4 大地图专属原声曲库（每张地图拥有独立的调式、音色、鼓组律动与 4 小节完整曲式）
// ============================================================================

const SOUNDTRACKS: Record<BgmTheme, ThemeSoundtrack> = {
  // --------------------------------------------------------------------------
  // CH.01 夜竹幽林 · D 小调五声 / D 弗里吉亚（古筝 + 竹笛泛音 + 武士疾走电音）
  // --------------------------------------------------------------------------
  bamboo: {
    menu: {
      bpm: 96,
      leadTimbre: 'guzheng',
      accentTimbre: 'flute',
      drumStyle: 'bamboo',
      bassGrit: 0,
      darkPad: false,
      chords: [
        [146.83, 220.0, 261.63, 329.63], // Dm9
        [116.54, 174.61, 220.0, 293.66], // Bbmaj7
        [130.81, 196.0, 220.0, 261.63], // C6
        [110.0, 146.83, 196.0, 220.0], // Asus4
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
      bpm: 130,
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
    // Boss：竹林鬼武者（D Phrygian Dominant 霸气剑豪战鼓！）
    boss: {
      bpm: 144,
      leadTimbre: 'supersaw',
      accentTimbre: 'flute',
      drumStyle: 'bamboo',
      bassGrit: 320,
      darkPad: true,
      chords: [
        [146.83, 220.0, 293.66, 369.99], // D
        [155.56, 233.08, 311.13, 392.0], // Eb (bII)
        [116.54, 174.61, 233.08, 293.66], // Bb
        [110.0, 164.81, 220.0, 277.18], // A
      ],
      lead: [
        587.33, 0, 622.25, 0, 587.33, 440.0, 466.16, 440.0, 369.99, 0, 440.0, 0, 587.33, 0, 466.16, 440.0,
        622.25, 0, 587.33, 466.16, 440.0, 0, 587.33, 622.25, 739.99, 0, 783.99, 0, 880.0, 0, 783.99, 739.99,
        880.0, 0, 932.33, 0, 880.0, 783.99, 739.99, 783.99, 880.0, 0, 1174.66, 0, 932.33, 880.0, 783.99, 739.99,
        783.99, 0, 739.99, 622.25, 587.33, 0, 622.25, 587.33, 466.16, 440.0, 369.99, 440.0, 466.16, 587.33, 622.25, 0,
      ],
      bass: [
        73.42, 73.42, 146.83, 73.42, 73.42, 0, 146.83, 73.42, 77.78, 77.78, 155.56, 77.78, 73.42, 0, 146.83, 73.42,
        77.78, 77.78, 155.56, 77.78, 65.41, 0, 130.81, 65.41, 73.42, 73.42, 146.83, 73.42, 92.5, 0, 110.0, 73.42,
        58.27, 58.27, 116.54, 58.27, 58.27, 0, 116.54, 58.27, 55.0, 55.0, 110.0, 55.0, 73.42, 73.42, 146.83, 73.42,
        77.78, 77.78, 155.56, 77.78, 58.27, 0, 116.54, 58.27, 55.0, 55.0, 110.0, 55.0, 65.41, 73.42, 77.78, 55.0,
      ],
      arp: [
        293.66, 369.99, 440.0, 587.33, 311.13, 392.0, 466.16, 622.25,
        311.13, 392.0, 466.16, 587.33, 293.66, 369.99, 440.0, 739.99,
        233.08, 293.66, 349.23, 466.16, 220.0, 293.66, 369.99, 440.0,
        311.13, 392.0, 466.16, 622.25, 220.0, 311.13, 369.99, 587.33,
      ],
    },
  },

  // --------------------------------------------------------------------------
  // CH.02 霓虹神殿 · E 都节/平调子音阶（E - F - A - B - C + D#）
  // 绯红鸟居 + 妖异三味线疾弹 + 神殿风铃钟鸣 + 祭典切分鼓点！
  // --------------------------------------------------------------------------
  shrine: {
    menu: {
      bpm: 100,
      leadTimbre: 'shamisen',
      accentTimbre: 'bell',
      drumStyle: 'shrine',
      bassGrit: 0,
      darkPad: true,
      chords: [
        [164.81, 246.94, 329.63, 349.23], // Em(b9) 幽邃鸟居感
        [174.61, 261.63, 329.63, 440.0], // Fmaj7
        [130.81, 196.0, 246.94, 329.63], // Cmaj7
        [123.47, 185.0, 246.94, 311.13], // B7 妖冶归属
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
      bpm: 134,
      leadTimbre: 'shamisen',
      accentTimbre: 'bell',
      drumStyle: 'shrine',
      bassGrit: 220,
      darkPad: true,
      chords: [
        [164.81, 246.94, 329.63, 392.0], // Em
        [174.61, 261.63, 349.23, 440.0], // F (bII 东方妖异色)
        [130.81, 196.0, 261.63, 329.63], // C
        [123.47, 185.0, 246.94, 311.13], // B7
      ],
      // 极富辨识度的东方妖狐祭典三味线疾奏（E-F-A-B-C 跃动）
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
    // Boss：九尾炎魔狐（148→154→160 BPM · 绯红业火狂乱三味线 + 神殿妖钟！）
    boss: {
      bpm: 148,
      leadTimbre: 'shamisen',
      accentTimbre: 'bell',
      drumStyle: 'shrine',
      bassGrit: 380,
      darkPad: true,
      chords: [
        [164.81, 246.94, 329.63, 349.23], // Em(b9)
        [174.61, 261.63, 349.23, 440.0], // F
        [130.81, 196.0, 261.63, 311.13], // C / D# dim tension
        [123.47, 185.0, 246.94, 311.13], // B7
      ],
      lead: [
        659.25, 698.46, 659.25, 493.88, 523.25, 0, 659.25, 698.46, 880.0, 0, 698.46, 659.25, 523.25, 493.88, 440.0, 0,
        698.46, 0, 880.0, 698.46, 659.25, 0, 622.25, 659.25, 880.0, 0, 987.77, 0, 1046.5, 0, 987.77, 880.0,
        1318.5, 0, 1396.9, 1318.5, 1046.5, 987.77, 880.0, 987.77, 1046.5, 0, 1318.5, 0, 987.77, 880.0, 698.46, 659.25,
        698.46, 659.25, 622.25, 659.25, 880.0, 698.46, 659.25, 523.25, 493.88, 523.25, 622.25, 659.25, 698.46, 880.0, 987.77, 0,
      ],
      bass: [
        82.41, 82.41, 164.81, 82.41, 87.31, 0, 174.61, 82.41, 82.41, 82.41, 164.81, 82.41, 130.81, 0, 123.47, 82.41,
        87.31, 87.31, 174.61, 87.31, 87.31, 0, 174.61, 87.31, 61.74, 61.74, 123.47, 61.74, 77.78, 0, 123.47, 82.41,
        65.41, 65.41, 130.81, 65.41, 87.31, 0, 174.61, 87.31, 82.41, 82.41, 164.81, 82.41, 61.74, 61.74, 123.47, 61.74,
        87.31, 87.31, 174.61, 87.31, 65.41, 0, 130.81, 65.41, 61.74, 61.74, 123.47, 61.74, 77.78, 82.41, 87.31, 61.74,
      ],
      arp: [
        329.63, 349.23, 493.88, 659.25, 349.23, 440.0, 523.25, 698.46,
        329.63, 493.88, 622.25, 659.25, 349.23, 523.25, 698.46, 880.0,
        261.63, 329.63, 493.88, 659.25, 246.94, 311.13, 493.88, 622.25,
        349.23, 440.0, 659.25, 698.46, 246.94, 329.63, 493.88, 659.25,
      ],
    },
  },

  // --------------------------------------------------------------------------
  // CH.03 赛博虚空 · C 弗里吉亚/工业暗黑合成波（C - Db - Eb - F - G - Ab - Bb）
  // 冰冷高科技酸味 Acid 主音 + 工业金属撞击打击乐 + 重型失真机械贝斯！
  // --------------------------------------------------------------------------
  void: {
    menu: {
      bpm: 102,
      leadTimbre: 'acid',
      accentTimbre: 'clang',
      drumStyle: 'industrial',
      bassGrit: 120,
      darkPad: true,
      chords: [
        [130.81, 155.56, 196.0, 233.08], // Cm7
        [138.59, 174.61, 207.65, 261.63], // Db maj7 (冰冷科幻半音)
        [103.83, 130.81, 155.56, 196.0], // Abmaj7
        [98.0, 130.81, 146.83, 196.0], // Gsus4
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
      bpm: 136,
      leadTimbre: 'acid',
      accentTimbre: 'clang',
      drumStyle: 'industrial',
      bassGrit: 300,
      darkPad: true,
      chords: [
        [130.81, 196.0, 261.63, 311.13], // Cm
        [138.59, 207.65, 277.18, 349.23], // Db
        [103.83, 155.56, 207.65, 261.63], // Ab
        [98.0, 146.83, 196.0, 246.94], // G
      ],
      // 纯正赛博朋克 Acid 科技脉冲动机（冷酷精准、极具压迫感）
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
    // Boss：零号机械猫神（150→156→162 BPM · 终极工业重金属机械神明降临！）
    boss: {
      bpm: 150,
      leadTimbre: 'acid',
      accentTimbre: 'clang',
      drumStyle: 'industrial',
      bassGrit: 460,
      darkPad: true,
      chords: [
        [130.81, 196.0, 261.63, 311.13], // Cm
        [138.59, 207.65, 277.18, 311.13], // Db (机械警报半音)
        [103.83, 155.56, 207.65, 261.63], // Ab
        [98.0, 146.83, 196.0, 246.94], // G
      ],
      lead: [
        523.25, 523.25, 554.37, 0, 523.25, 392.0, 415.3, 392.0, 311.13, 0, 392.0, 0, 523.25, 554.37, 622.25, 0,
        554.37, 554.37, 622.25, 0, 698.46, 0, 622.25, 554.37, 523.25, 0, 698.46, 0, 783.99, 0, 830.61, 783.99,
        1046.5, 0, 1108.7, 0, 1046.5, 830.61, 783.99, 830.61, 1046.5, 0, 1244.5, 0, 1108.7, 1046.5, 830.61, 783.99,
        830.61, 783.99, 698.46, 622.25, 554.37, 0, 622.25, 698.46, 783.99, 698.46, 622.25, 554.37, 523.25, 554.37, 622.25, 0,
      ],
      bass: [
        65.41, 65.41, 130.81, 65.41, 69.3, 69.3, 138.59, 65.41, 65.41, 65.41, 130.81, 65.41, 77.78, 0, 98.0, 65.41,
        69.3, 69.3, 138.59, 69.3, 58.27, 0, 116.54, 58.27, 65.41, 65.41, 130.81, 65.41, 82.41, 0, 98.0, 65.41,
        51.91, 51.91, 103.83, 51.91, 51.91, 0, 103.83, 51.91, 49.0, 49.0, 98.0, 49.0, 65.41, 65.41, 130.81, 65.41,
        69.3, 69.3, 138.59, 69.3, 51.91, 0, 103.83, 51.91, 49.0, 49.0, 98.0, 49.0, 58.27, 65.41, 69.3, 49.0,
      ],
      arp: [
        261.63, 277.18, 392.0, 523.25, 277.18, 311.13, 415.3, 554.37,
        261.63, 392.0, 523.25, 622.25, 277.18, 415.3, 554.37, 698.46,
        207.65, 261.63, 392.0, 523.25, 196.0, 261.63, 349.23, 493.88,
        277.18, 349.23, 415.3, 622.25, 196.0, 277.18, 392.0, 523.25,
      ],
    },
  },

  // --------------------------------------------------------------------------
  // ∞ 无尽突围 · A 小调史诗超限 Trance（A - B - C - D - E - F - G）
  // 极速冲榜燃曲：明亮飙升 Supersaw + 超速 Trance 琶音 + 满油 4/4 狂潮节拍！
  // --------------------------------------------------------------------------
  endless: {
    menu: {
      bpm: 112,
      leadTimbre: 'supersaw',
      accentTimbre: 'sparkle',
      drumStyle: 'trance',
      bassGrit: 80,
      darkPad: false,
      chords: [
        [220.0, 261.63, 329.63, 392.0], // Am7
        [174.61, 220.0, 261.63, 329.63], // Fmaj7
        [130.81, 196.0, 261.63, 329.63], // C
        [196.0, 246.94, 293.66, 392.0], // G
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
      bpm: 140,
      leadTimbre: 'supersaw',
      accentTimbre: 'sparkle',
      drumStyle: 'trance',
      bassGrit: 240,
      darkPad: false,
      chords: [
        [220.0, 261.63, 329.63, 440.0], // Am
        [174.61, 220.0, 261.63, 349.23], // F
        [130.81, 196.0, 261.63, 329.63], // C
        [196.0, 246.94, 293.66, 392.0], // G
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
    boss: {
      bpm: 152,
      leadTimbre: 'supersaw',
      accentTimbre: 'sparkle',
      drumStyle: 'trance',
      bassGrit: 400,
      darkPad: true,
      chords: [
        [220.0, 261.63, 329.63, 440.0], // Am
        [233.08, 293.66, 349.23, 466.16], // Bb (Phrygian bII!)
        [174.61, 220.0, 261.63, 349.23], // F
        [164.81, 207.65, 246.94, 329.63], // E7
      ],
      lead: [
        880.0, 0, 932.33, 880.0, 783.99, 659.25, 698.46, 659.25, 880.0, 0, 1046.5, 0, 932.33, 880.0, 783.99, 0,
        932.33, 0, 880.0, 783.99, 698.46, 0, 659.25, 698.46, 880.0, 0, 1046.5, 0, 1318.5, 0, 1174.66, 1046.5,
        1318.5, 0, 1396.9, 0, 1318.5, 1174.66, 1046.5, 1174.66, 1318.5, 0, 1760.0, 0, 1396.9, 1318.5, 1174.66, 1046.5,
        1174.66, 1046.5, 932.33, 880.0, 783.99, 0, 830.61, 880.0, 1046.5, 932.33, 880.0, 830.61, 880.0, 1046.5, 1318.5, 0,
      ],
      bass: [
        55.0, 55.0, 110.0, 55.0, 58.27, 0, 116.54, 55.0, 55.0, 55.0, 110.0, 55.0, 82.41, 0, 87.31, 55.0,
        58.27, 58.27, 116.54, 58.27, 58.27, 0, 116.54, 58.27, 82.41, 82.41, 164.81, 82.41, 65.41, 0, 82.41, 55.0,
        87.31, 87.31, 174.61, 87.31, 87.31, 0, 174.61, 87.31, 65.41, 65.41, 130.81, 65.41, 82.41, 82.41, 164.81, 82.41,
        58.27, 58.27, 116.54, 58.27, 87.31, 0, 174.61, 87.31, 82.41, 82.41, 164.81, 82.41, 98.0, 103.83, 110.0, 82.41,
      ],
      arp: [
        440.0, 466.16, 659.25, 880.0, 466.16, 587.33, 698.46, 932.33,
        440.0, 523.25, 659.25, 1046.5, 415.3, 493.88, 659.25, 830.61,
        349.23, 440.0, 523.25, 698.46, 329.63, 415.3, 493.88, 659.25,
        466.16, 587.33, 698.46, 932.33, 329.63, 440.0, 659.25, 880.0,
      ],
    },
  },
};

// 金币连拾音阶爬升倍率（D 小调五声，连续拾金多巴胺拉满）
const GOLD_COMBO_RATIOS = [1, 1.06, 1.122, 1.189, 1.26, 1.335, 1.414, 1.498];

/**
 * V1.19 四大地图专属互动原声 + 影院级零包体 Web Audio 音效引擎
 * - CH.01 夜竹幽林（D 小调五声 · 古筝 + 竹笛泛音 + 剑豪战鼓）
 * - CH.02 霓虹神殿（E 都节音阶 · 妖异三味线 + 神殿风铃钟鸣 + 祭典切分鼓）
 * - CH.03 赛博虚空（C 弗里吉亚 · 酸味 Acid 合成器 + 工业金属敲击 + 重失真机械贝斯）
 * - ∞ 无尽突围（A 小调超限 Trance · 飙升 Supersaw + 极速星穹琶音）
 * - 每张地图均含独立大厅/战斗/三阶段动态 Boss 曲，0 KB 外部文件增量，100% 原创商用安全
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private bgmDuckGain: GainNode | null = null;
  private sidechainBus: GainNode | null = null;
  private drumBus: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private delayNode: DelayNode | null = null;
  private delaySend: GainNode | null = null;
  private saturationCurve: Float32Array<ArrayBuffer> | null = null;
  private noiseBuffer: AudioBuffer | null = null;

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

  /** 切后台/失焦时自动暂停音频与 BGM（满足 TapTap 审核“后台与退出”规范） */
  public setBackgroundMuted(flag: boolean): void {
    this.bgMuted = flag;
    if (this.ctx) {
      if (flag && this.ctx.state === 'running') void this.ctx.suspend();
      else if (!flag && !this.muted && !this.adMuted && this.ctx.state === 'suspended') void this.ctx.resume();
    }
    this.applyBusGains();
    this.syncBgmLoop();
  }

  /** 支持移动端/微信 WebView 任意用户手势重复唤醒 */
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

  /** 切换地图主题原声（夜竹幽林 / 霓虹神殿 / 赛博虚空 / 无尽突围） */
  public setMusicTheme(theme: BgmTheme): void {
    if (this.bgmTheme === theme) return;
    this.bgmTheme = theme;
    this.bgmStep = 0;
    this.syncDelayTime();
    if (this.ctx) this.nextNoteTime = this.ctx.currentTime + 0.05;
    this.syncBgmLoop();
  }

  public setMusicMode(mode: BgmMode): void {
    if (this.bgmMode === mode) return;
    this.bgmMode = mode;
    this.bgmStep = 0;
    if (mode !== 'boss') this.bossPhase = 1;
    this.syncDelayTime();
    if (this.ctx) this.nextNoteTime = this.ctx.currentTime + 0.05;
    this.syncBgmLoop();
  }

  /** Boss 战三阶段动态音乐升级（P1 暗流威压 -> P2 Supersaw/琶音爆发 -> P3 终焉狂暴加速） */
  public setBossPhase(phase: number): void {
    const clamped: 1 | 2 | 3 = phase >= 3 ? 3 : phase === 2 ? 2 : 1;
    if (this.bossPhase === clamped) return;
    this.bossPhase = clamped;
    this.syncDelayTime();
  }

  private getActiveTrack(): TrackSpec {
    const set = SOUNDTRACKS[this.bgmTheme];
    if (this.bgmMode === 'boss') return set.boss;
    if (this.bgmMode === 'combat') return set.combat;
    return set.menu;
  }

  public getCurrentBpm(): number {
    const base = this.getActiveTrack().bpm;
    if (this.bgmMode === 'boss') {
      return this.bossPhase === 3 ? base + 10 : this.bossPhase === 2 ? base + 4 : base;
    }
    return base;
  }

  private getStepDurationSec(): number {
    return 60 / this.getCurrentBpm() / 4;
  }

  private syncDelayTime(): void {
    if (!this.ctx || !this.delayNode) return;
    const dottedEighth = Math.min(0.95, this.getStepDurationSec() * 3);
    this.delayNode.delayTime.setTargetAtTime(dottedEighth, this.ctx.currentTime, 0.06);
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

  private duckBgm(depth = 0.42, holdSec = 0.35): void {
    if (!this.ctx || !this.bgmDuckGain) return;
    const now = this.ctx.currentTime;
    const g = this.bgmDuckGain.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(Math.max(0.05, g.value), now);
    g.linearRampToValueAtTime(depth, now + 0.03);
    g.exponentialRampToValueAtTime(1.0, now + holdSec + 0.2);
  }

  private syncBgmLoop(): void {
    const shouldPlay =
      this.unlocked &&
      !this.muted &&
      !this.adMuted &&
      !this.bgMuted &&
      this.bgmEnabled &&
      this.bgmVolume > 0.01 &&
      this.bgmMode !== 'silent';

    if (!shouldPlay) {
      if (this.bgmTimer !== null) {
        globalThis.clearInterval(this.bgmTimer);
        this.bgmTimer = null;
      }
      return;
    }

    if (this.bgmTimer !== null) return;
    const ctx = this.ensureCtx();
    if (ctx) {
      this.syncDelayTime();
      this.nextNoteTime = ctx.currentTime + 0.06;
    }
    this.bgmTimer = globalThis.setInterval(() => this.schedulerTick(), 26);
  }

  private schedulerTick(): void {
    if (this.muted || this.adMuted || this.bgMuted || !this.bgmEnabled || this.bgmMode === 'silent') return;
    const ctx = this.ensureCtx();
    if (!ctx || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    if (this.nextNoteTime < now - 0.16) {
      this.nextNoteTime = now + 0.04;
    }
    const stepDur = this.getStepDurationSec();
    const lookaheadSec = 0.115;

    while (this.nextNoteTime < now + lookaheadSec) {
      this.scheduleBgmStep(ctx, this.bgmStep % 64, this.nextNoteTime, stepDur);
      this.nextNoteTime += stepDur;
      this.bgmStep = (this.bgmStep + 1) % 64;
    }
  }

  private scheduleBgmStep(ctx: AudioContext, step: number, time: number, stepDur: number): void {
    const scBus = this.sidechainBus;
    const drums = this.drumBus;
    if (!scBus || !drums) return;

    const track = this.getActiveTrack();
    const isMenu = this.bgmMode === 'menu';
    const isBoss = this.bgmMode === 'boss';
    const bar = step >> 4; // 0..3
    const inBar = step & 15; // 0..15

    // === 1. 每小节立体声和弦垫音 + 强落点吊镲 ===
    if (inBar === 0) {
      const chord = track.chords[bar % track.chords.length];
      const padDur = stepDur * 15.6;
      const padPeak = isMenu ? 0.042 : isBoss ? 0.036 : 0.034;
      for (let i = 0; i < chord.length; i++) {
        this.bgmPadVoice(ctx, scBus, chord[i], time, padDur, padPeak, track.darkPad);
      }
      if (!isMenu && (bar === 0 || (bar === 2 && (!isBoss || this.bossPhase >= 2)))) {
        this.bgmCrash(ctx, drums, time, isBoss ? 0.13 : 0.095);
      }
    }

    // === 2. 地图特色点缀乐器（夜竹笛韵 / 神殿风铃 / 虚空金属敲击 / 无尽星光钟） ===
    if (track.accentTimbre === 'bell' && (inBar === 0 || inBar === 8)) {
      // 霓虹神殿：空灵神殿高音风铃钟鸣
      const chord = track.chords[bar % track.chords.length];
      const bellFreq = chord[(inBar === 0 ? 2 : 3) % chord.length] * 4;
      this.bgmBellVoice(ctx, scBus, bellFreq, time, stepDur * 5.5, isMenu ? 0.042 : 0.055);
    } else if (track.accentTimbre === 'flute' && bar >= 2 && inBar === 0) {
      // 夜竹幽林：B/C 小节引入悠扬赛博竹笛长音呼应
      const leadNote = track.lead[step] || track.chords[bar % track.chords.length][2] * 2;
      this.bgmFluteVoice(ctx, scBus, leadNote, time, stepDur * 6.5, isMenu ? 0.045 : 0.055);
    } else if (track.accentTimbre === 'clang' && !isMenu && (inBar === 4 || inBar === 12 || (isBoss && inBar === 14))) {
      // 赛博虚空：冷酷工业金属撞击音色（Cyberpunk 工业骨架）
      this.bgmIndustrialClang(ctx, drums, time, isBoss ? 0.075 : 0.055);
    } else if (track.accentTimbre === 'sparkle' && inBar % 4 === 0 && bar >= 1) {
      // 无尽突围：明亮高音星光闪烁钟
      const arpNote = track.arp[(step >> 1) % track.arp.length] * 2;
      this.bgmBellVoice(ctx, scBus, arpNote, time, stepDur * 2.8, isMenu ? 0.03 : 0.042);
    }

    // === 3. Boss P2/P3 切分强力和弦重击 ===
    if (isBoss && this.bossPhase >= 2 && (inBar === 6 || inBar === 12)) {
      const chord = track.chords[bar % track.chords.length];
      for (let i = 1; i < chord.length; i++) {
        this.bgmSupersawVoice(ctx, scBus, chord[i] * 2, time, stepDur * 1.6, 0.036, 2600, false);
      }
    }

    // === 4. 贝斯线（大厅温暖 Sub 或 FM 咆哮贝斯 + Sidechain 抽吸） ===
    const bassFreq = track.bass[step];
    if (bassFreq > 0) {
      if (isMenu && track.bassGrit === 0) {
        this.bgmSubWarmBass(ctx, scBus, bassFreq, time, stepDur * 4.5, 0.14);
      } else {
        const bassDur = isBoss ? stepDur * 0.92 : isMenu ? stepDur * 2.2 : stepDur * 1.08;
        const grit = isBoss ? track.bassGrit + (this.bossPhase - 1) * 90 : track.bassGrit;
        const bassPeak = isBoss ? 0.19 : isMenu ? 0.12 : 0.16;
        this.bgmFmBassVoice(ctx, scBus, bassFreq, time, bassDur, bassPeak, grit);
      }
    }

    // === 5. 16 分动态赛博琶音 ===
    if (isMenu) {
      if (bar >= 2 && step % 2 === 0) {
        const arpF = track.arp[(step >> 1) % track.arp.length];
        this.bgmArpPluck(ctx, scBus, arpF, time, stepDur * 1.8, 0.032, 1650);
      }
    } else if (isBoss) {
      if (this.bossPhase >= 2) {
        const arpF = track.arp[step % track.arp.length];
        const cutoff = this.bossPhase === 3 ? 3500 : 2500;
        this.bgmArpPluck(ctx, scBus, arpF, time, stepDur * 0.85, this.bossPhase === 3 ? 0.056 : 0.044, cutoff);
      }
    } else {
      const fullArp = track.drumStyle === 'industrial' || track.drumStyle === 'trance' || bar >= 2;
      if (fullArp || step % 2 === 0) {
        const arpF = track.arp[step % track.arp.length];
        const cutoff = track.leadTimbre === 'acid' ? 2800 : 2100;
        this.bgmArpPluck(ctx, scBus, arpF, time, stepDur * 0.88, fullArp ? 0.044 : 0.026, cutoff);
      }
    }

    // === 6. 地图专属主旋律领奏 ===
    const leadFreq = track.lead[step];
    if (leadFreq > 0) {
      const dur = isMenu ? stepDur * 3.0 : isBoss ? stepDur * 1.85 : stepDur * 1.75;
      if (track.leadTimbre === 'guzheng') {
        this.bgmGuzhengLead(ctx, scBus, leadFreq, time, dur, isMenu ? 0.105 : 0.115, true);
        if (!isMenu && bar >= 2) {
          this.bgmSupersawVoice(ctx, scBus, leadFreq, time, dur * 0.95, 0.05, 2900, false);
        }
      } else if (track.leadTimbre === 'shamisen') {
        this.bgmShamisenLead(ctx, scBus, leadFreq, time, dur, isBoss ? 0.125 : 0.11, true);
        if (isBoss && this.bossPhase >= 2) {
          this.bgmSupersawVoice(ctx, scBus, leadFreq, time, dur * 0.9, 0.068, 3600, false);
        }
      } else if (track.leadTimbre === 'acid') {
        const cutoff = isBoss ? 2800 + this.bossPhase * 700 : isMenu ? 1900 : 3200;
        this.bgmAcidLead(ctx, scBus, leadFreq, time, dur, isBoss ? 0.105 : isMenu ? 0.075 : 0.095, cutoff, true);
        if (isBoss && this.bossPhase === 3) {
          this.bgmSupersawVoice(ctx, scBus, leadFreq * 0.5, time, dur * 0.9, 0.055, 2200, false);
        }
      } else {
        // supersaw（夜竹 Boss / 无尽突围）
        const cutoff = isBoss ? 2400 + this.bossPhase * 700 : isMenu ? 2100 : 3400;
        this.bgmSupersawVoice(ctx, scBus, leadFreq, time, dur, isBoss ? 0.09 : isMenu ? 0.068 : 0.085, cutoff, true);
        if (isBoss && this.bossPhase === 3) {
          this.bgmSupersawVoice(ctx, scBus, leadFreq * 0.5, time, dur * 0.9, 0.056, 2200, false);
        }
      }
    }

    // === 7. 差异化地图鼓组编排 + 第 4 小节过门鼓花 ===
    const isFillZone = bar === 3 && inBar >= 12;
    if (isMenu) {
      if (inBar === 0 || inBar === 10) this.bgmKick(ctx, drums, time, 0.14, 0.78);
      if (inBar === 8) this.bgmRimshot(ctx, drums, time, 0.048);
      if (inBar % 4 === 2) this.bgmHiHat(ctx, drums, time, 0.025, false);
      return;
    }

    if (isFillZone) {
      const fillAcc = 0.13 + (inBar - 12) * 0.026;
      this.bgmSnare(ctx, drums, time, fillAcc);
      if (inBar === 12 || inBar === 14) this.bgmKick(ctx, drums, time, isBoss ? 0.27 : 0.23, 0.45);
      return;
    }

    if (isBoss) {
      // Boss 三阶段动态鼓组（按地图风格区分切分律动）
      const kickHit =
        inBar === 0 ||
        inBar === 6 ||
        inBar === 8 ||
        (track.drumStyle === 'industrial' && inBar === 11) ||
        (this.bossPhase >= 2 && inBar === 14) ||
        (this.bossPhase === 3 && (inBar === 2 || inBar === 10));
      if (kickHit) this.bgmKick(ctx, drums, time, 0.28, 0.42);
      if (inBar === 4 || inBar === 12) this.bgmSnare(ctx, drums, time, 0.2);
      const hatPeak = inBar % 4 === 2 ? 0.068 : inBar % 2 === 0 ? 0.048 : 0.028;
      this.bgmHiHat(ctx, drums, time, hatPeak, inBar === 6 || inBar === 14);
    } else if (track.drumStyle === 'shrine') {
      // 神殿祭典鼓点：太鼓切分底鼓（0, 3, 6, 8, 14）+ 脆响祭典鼓边
      if (inBar === 0 || inBar === 6 || inBar === 8 || inBar === 14) this.bgmKick(ctx, drums, time, 0.24, 0.5);
      if (inBar === 4 || inBar === 12) this.bgmSnare(ctx, drums, time, 0.175);
      if (inBar === 3 || inBar === 11) this.bgmRimshot(ctx, drums, time, 0.065);
      if (inBar % 2 === 0) this.bgmHiHat(ctx, drums, time, inBar % 4 === 2 ? 0.056 : 0.03, inBar === 14);
    } else if (track.drumStyle === 'industrial') {
      // 赛博虚空工业电鼓：重锤四拍 + 11/14 切分机械踩踏 + 满 16 分冷酷踩镲
      if (inBar % 4 === 0 || inBar === 14) this.bgmKick(ctx, drums, time, 0.26, 0.44);
      if (inBar === 4 || inBar === 12) this.bgmSnare(ctx, drums, time, 0.19);
      this.bgmHiHat(ctx, drums, time, inBar % 4 === 2 ? 0.06 : 0.028, inBar === 6);
    } else if (track.drumStyle === 'trance') {
      // 无尽突围狂潮 Trance：强劲四拍 + 标志性反拍开放踩镲飙速
      if (inBar % 4 === 0) this.bgmKick(ctx, drums, time, 0.25, 0.45);
      if (inBar === 4 || inBar === 12) this.bgmSnare(ctx, drums, time, 0.175);
      if (inBar % 4 === 2) this.bgmHiHat(ctx, drums, time, 0.062, true);
      else if (inBar % 2 === 1) this.bgmHiHat(ctx, drums, time, 0.03, false);
    } else {
      // 夜竹幽林：经典 4/4 Synthwave 疾走律动
      if (inBar % 4 === 0) this.bgmKick(ctx, drums, time, 0.24, 0.5);
      if (inBar === 4 || inBar === 12) this.bgmSnare(ctx, drums, time, 0.17);
      if (inBar % 2 === 0 || inBar === 15) {
        this.bgmHiHat(ctx, drums, time, inBar % 4 === 2 ? 0.056 : 0.032, inBar === 14);
      }
    }
  }

  // ===== 合成乐器声部（古筝 / 竹笛 / 三味线 / 神殿钟 / Acid / 工业敲击 / Supersaw / FM 贝斯） =====

  private bgmPadVoice(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    time: number,
    dur: number,
    peak: number,
    dark: boolean,
  ): void {
    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    oscA.type = dark ? 'sawtooth' : 'triangle';
    oscB.type = 'triangle';
    oscA.frequency.setValueAtTime(freq, time);
    oscB.frequency.setValueAtTime(freq, time);
    oscA.detune.setValueAtTime(-7, time);
    oscB.detune.setValueAtTime(7, time);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(dark ? 680 : 1050, time);
    filter.Q.setValueAtTime(1.1, time);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + Math.min(0.24, dur * 0.22));
    gain.gain.setValueAtTime(peak * 0.84, time + dur * 0.72);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    if (this.reverbSend) gain.connect(this.reverbSend);

    oscA.onended = () => {
      oscA.disconnect();
      oscB.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
    oscA.start(time);
    oscB.start(time);
    oscA.stop(time + dur + 0.03);
    oscB.stop(time + dur + 0.03);
  }

  private bgmSubWarmBass(
    ctx: AudioContext,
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
    osc.connect(gain);
    gain.connect(dest);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  private bgmFmBassVoice(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    time: number,
    dur: number,
    peak: number,
    modDepth: number,
  ): void {
    const carrier = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const modGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    carrier.type = 'sawtooth';
    carrier.frequency.setValueAtTime(freq, time);

    mod.type = 'sine';
    mod.frequency.setValueAtTime(freq * 2, time);
    modGain.gain.setValueAtTime(modDepth, time);
    modGain.gain.exponentialRampToValueAtTime(12, time + dur);

    filter.type = 'lowpass';
    filter.Q.setValueAtTime(3.6, time);
    filter.frequency.setValueAtTime(1250, time);
    filter.frequency.exponentialRampToValueAtTime(155, time + dur);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(filter);

    if (this.saturationCurve && typeof ctx.createWaveShaper === 'function') {
      const shaper = ctx.createWaveShaper();
      shaper.curve = this.saturationCurve;
      filter.connect(shaper);
      shaper.connect(gain);
      carrier.onended = () => {
        carrier.disconnect();
        mod.disconnect();
        modGain.disconnect();
        filter.disconnect();
        shaper.disconnect();
        gain.disconnect();
      };
    } else {
      filter.connect(gain);
      carrier.onended = () => {
        carrier.disconnect();
        mod.disconnect();
        modGain.disconnect();
        filter.disconnect();
        gain.disconnect();
      };
    }

    gain.connect(dest);
    carrier.start(time);
    mod.start(time);
    carrier.stop(time + dur + 0.02);
    mod.stop(time + dur + 0.02);
  }

  private bgmSupersawVoice(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    time: number,
    dur: number,
    peak: number,
    cutoffPeak: number,
    sendEffects: boolean,
  ): void {
    const detunes = [-11, 0, 11];
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    filter.type = 'lowpass';
    filter.Q.setValueAtTime(2.6, time);
    filter.frequency.setValueAtTime(cutoffPeak, time);
    filter.frequency.exponentialRampToValueAtTime(620, time + dur);

    const perVoiceGain = peak / 2.2;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(perVoiceGain, time + 0.009);
    gain.gain.setValueAtTime(perVoiceGain * 0.72, time + dur * 0.55);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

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
      if (this.delaySend) gain.connect(this.delaySend);
      if (this.reverbSend) gain.connect(this.reverbSend);
    }

    oscs[0].onended = () => {
      for (const o of oscs) o.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
    for (const o of oscs) {
      o.start(time);
      o.stop(time + dur + 0.02);
    }
  }

  /** 夜竹古筝拨弦 */
  private bgmGuzhengLead(
    ctx: AudioContext,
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

    body.connect(filter);
    overtone.connect(overGain);
    overGain.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    if (sendEffects) {
      if (this.delaySend) gain.connect(this.delaySend);
      if (this.reverbSend) gain.connect(this.reverbSend);
    }

    body.onended = () => {
      body.disconnect();
      overtone.disconnect();
      overGain.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
    body.start(time);
    overtone.start(time);
    body.stop(time + dur + 0.02);
    overtone.stop(time + dur + 0.02);
  }

  /** 霓虹神殿专属：凌厉三味线疾弹（更干脆的拨片起振 + 鼻音带通共振） */
  private bgmShamisenLead(
    ctx: AudioContext,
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

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + Math.min(dur, 0.32));

    osc.connect(bp);
    sub.connect(subGain);
    subGain.connect(bp);
    bp.connect(gain);
    gain.connect(dest);
    if (sendEffects) {
      if (this.delaySend) gain.connect(this.delaySend);
      if (this.reverbSend) gain.connect(this.reverbSend);
    }

    osc.onended = () => {
      osc.disconnect();
      sub.disconnect();
      subGain.disconnect();
      bp.disconnect();
      gain.disconnect();
    };
    osc.start(time);
    sub.start(time);
    osc.stop(time + dur + 0.02);
    sub.stop(time + dur + 0.02);
  }

  /** 赛博虚空专属：高共振酸味 Acid 领奏（TB-303 风格滤波扫频） */
  private bgmAcidLead(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    time: number,
    dur: number,
    peak: number,
    cutoffPeak: number,
    sendEffects: boolean,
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
    filter.Q.setValueAtTime(7.5, time);
    filter.frequency.setValueAtTime(cutoffPeak, time);
    filter.frequency.exponentialRampToValueAtTime(340, time + dur);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    if (sendEffects) {
      if (this.delaySend) gain.connect(this.delaySend);
      if (this.reverbSend) gain.connect(this.reverbSend);
    }

    oscA.onended = () => {
      oscA.disconnect();
      oscB.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
    oscA.start(time);
    oscB.start(time);
    oscA.stop(time + dur + 0.02);
    oscB.stop(time + dur + 0.02);
  }

  /** 夜竹专属：空灵竹笛/尺八泛音长音（带柔和颤音 LFO + 立体声混响） */
  private bgmFluteVoice(
    ctx: AudioContext,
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

    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    osc.connect(gain);
    gain.connect(dest);
    if (this.reverbSend) gain.connect(this.reverbSend);

    osc.onended = () => {
      osc.disconnect();
      lfo.disconnect();
      lfoGain.disconnect();
      gain.disconnect();
    };
    osc.start(time);
    lfo.start(time);
    osc.stop(time + dur + 0.03);
    lfo.stop(time + dur + 0.03);
  }

  /** 霓虹神殿 / 无尽星穹专属：清越 FM 金属风铃神殿钟声 */
  private bgmBellVoice(
    ctx: AudioContext,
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
    // 非整数比 2.756 产生真实金属钟铃泛音！
    mod.frequency.setValueAtTime(freq * 2.756, time);
    modGain.gain.setValueAtTime(freq * 0.65, time);
    modGain.gain.exponentialRampToValueAtTime(1, time + dur);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(gain);
    gain.connect(dest);
    if (this.reverbSend) gain.connect(this.reverbSend);

    carrier.onended = () => {
      carrier.disconnect();
      mod.disconnect();
      modGain.disconnect();
      gain.disconnect();
    };
    carrier.start(time);
    mod.start(time);
    carrier.stop(time + dur + 0.03);
    mod.stop(time + dur + 0.03);
  }

  /** 赛博虚空专属：工业金属冷酷敲击（Inharmonic FM Clang） */
  private bgmIndustrialClang(ctx: AudioContext, dest: AudioNode, time: number, peak: number): void {
    const osc = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const modGain = ctx.createGain();
    const hp = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'square';
    osc.frequency.setValueAtTime(420, time);
    mod.type = 'sawtooth';
    mod.frequency.setValueAtTime(1147, time);
    modGain.gain.setValueAtTime(680, time);
    modGain.gain.exponentialRampToValueAtTime(20, time + 0.14);

    hp.type = 'highpass';
    hp.frequency.setValueAtTime(1400, time);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.15);

    mod.connect(modGain);
    modGain.connect(osc.frequency);
    osc.connect(hp);
    hp.connect(gain);
    gain.connect(dest);
    if (this.reverbSend) gain.connect(this.reverbSend);

    osc.onended = () => {
      osc.disconnect();
      mod.disconnect();
      modGain.disconnect();
      hp.disconnect();
      gain.disconnect();
    };
    osc.start(time);
    mod.start(time);
    osc.stop(time + 0.17);
    mod.stop(time + 0.17);
  }

  private bgmArpPluck(
    ctx: AudioContext,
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
    filter.Q.setValueAtTime(2.2, time);
    filter.frequency.setValueAtTime(cutoff, time);
    filter.frequency.exponentialRampToValueAtTime(420, time + dur);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    if (this.delaySend) gain.connect(this.delaySend);
    osc.onended = () => {
      osc.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  private bgmKick(
    ctx: AudioContext,
    dest: AudioNode,
    time: number,
    peak: number,
    sidechainDepth = 0.5,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(155, time);
    osc.frequency.exponentialRampToValueAtTime(38, time + 0.09);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.17);
    osc.connect(gain);
    gain.connect(dest);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(time);
    osc.stop(time + 0.19);

    const click = ctx.createOscillator();
    const clickGain = ctx.createGain();
    click.type = 'triangle';
    click.frequency.setValueAtTime(950, time);
    click.frequency.exponentialRampToValueAtTime(140, time + 0.018);
    clickGain.gain.setValueAtTime(peak * 0.45, time);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.022);
    click.connect(clickGain);
    clickGain.connect(dest);
    click.onended = () => {
      click.disconnect();
      clickGain.disconnect();
    };
    click.start(time);
    click.stop(time + 0.028);

    if (this.sidechainBus) {
      const sc = this.sidechainBus.gain;
      sc.setValueAtTime(1.0, time);
      sc.linearRampToValueAtTime(sidechainDepth, time + 0.006);
      sc.exponentialRampToValueAtTime(1.0, time + 0.155);
    }
  }

  private bgmSnare(ctx: AudioContext, dest: AudioNode, time: number, peak: number): void {
    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2200, time);
      bp.Q.setValueAtTime(0.95, time);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(peak, time + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.14);
      src.connect(bp);
      bp.connect(gain);
      gain.connect(dest);
      if (this.reverbSend) gain.connect(this.reverbSend);
      src.onended = () => {
        src.disconnect();
        bp.disconnect();
        gain.disconnect();
      };
      src.start(time);
      src.stop(time + 0.15);
    }
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, time);
    osc.frequency.exponentialRampToValueAtTime(118, time + 0.06);
    gain.gain.setValueAtTime(peak * 0.62, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.085);
    osc.connect(gain);
    gain.connect(dest);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(time);
    osc.stop(time + 0.095);
  }

  private bgmRimshot(ctx: AudioContext, dest: AudioNode, time: number, peak: number): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, time);
    osc.frequency.exponentialRampToValueAtTime(260, time + 0.03);
    gain.gain.setValueAtTime(peak, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.045);
    osc.connect(gain);
    gain.connect(dest);
    if (this.reverbSend) gain.connect(this.reverbSend);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(time);
    osc.stop(time + 0.055);
  }

  private bgmHiHat(ctx: AudioContext, dest: AudioNode, time: number, peak: number, open: boolean): void {
    if (!this.noiseBuffer) return;
    const dur = open ? 0.13 : 0.036;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(open ? 6200 : 7600, time);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    src.connect(hp);
    hp.connect(gain);
    gain.connect(dest);
    src.onended = () => {
      src.disconnect();
      hp.disconnect();
      gain.disconnect();
    };
    src.start(time);
    src.stop(time + dur + 0.01);
  }

  private bgmCrash(ctx: AudioContext, dest: AudioNode, time: number, peak: number): void {
    if (!this.noiseBuffer) return;
    const dur = 0.62;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(4800, time);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    src.connect(hp);
    hp.connect(gain);
    gain.connect(dest);
    if (this.reverbSend) gain.connect(this.reverbSend);
    src.onended = () => {
      src.disconnect();
      hp.disconnect();
      gain.disconnect();
    };
    src.start(time);
    src.stop(time + dur + 0.02);
  }

  // ===== 音频总线与效果链初始化 =====

  private ensureCtx(): AudioContext | null {
    if (this.muted || this.adMuted || this.bgMuted) return null;
    if (!this.ctx) {
      const g = globalThis as unknown as {
        tap?: { createWebAudioContext?: () => AudioContext };
        wx?: { createWebAudioContext?: () => AudioContext };
        AudioContext?: typeof AudioContext;
        webkitAudioContext?: typeof AudioContext;
      };
      const miniRt = g.tap ?? g.wx;
      if (miniRt?.createWebAudioContext) {
        this.ctx = miniRt.createWebAudioContext();
      } else {
        const Ctor = g.AudioContext || g.webkitAudioContext;
        if (!Ctor) return null;
        this.ctx = new Ctor();
      }
      this.initAudioGraph(this.ctx);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  private initAudioGraph(ctx: AudioContext): void {
    if (typeof ctx.createBuffer === 'function') {
      const len = Math.max(1, Math.floor(ctx.sampleRate * 1.0));
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let seed = 0x13579bdf;
      for (let i = 0; i < len; i++) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        data[i] = (seed / 0xffffffff) * 2 - 1;
      }
      this.noiseBuffer = buf;
    }

    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const x = i / 128 - 1;
      curve[i] = Math.tanh(x * 2.2);
    }
    this.saturationCurve = curve;

    const dest: AudioNode =
      typeof ctx.createDynamicsCompressor === 'function'
        ? (() => {
            const comp = ctx.createDynamicsCompressor();
            comp.threshold.setValueAtTime(-14, ctx.currentTime);
            comp.knee.setValueAtTime(18, ctx.currentTime);
            comp.ratio.setValueAtTime(6, ctx.currentTime);
            comp.attack.setValueAtTime(0.004, ctx.currentTime);
            comp.release.setValueAtTime(0.14, ctx.currentTime);
            comp.connect(ctx.destination);
            return comp;
          })()
        : ctx.destination;

    this.sfxGain = ctx.createGain();
    this.sfxGain.connect(dest);

    this.bgmDuckGain = ctx.createGain();
    this.bgmDuckGain.gain.setValueAtTime(1.0, ctx.currentTime);
    this.bgmDuckGain.connect(dest);

    this.bgmGain = ctx.createGain();
    this.bgmGain.connect(this.bgmDuckGain);

    this.drumBus = ctx.createGain();
    this.drumBus.connect(this.bgmGain);

    this.sidechainBus = ctx.createGain();
    this.sidechainBus.gain.setValueAtTime(1.0, ctx.currentTime);
    this.sidechainBus.connect(this.bgmGain);

    if (typeof ctx.createDelay === 'function' && typeof ctx.createBiquadFilter === 'function') {
      const delay = ctx.createDelay(1.2);
      delay.delayTime.setValueAtTime(this.getStepDurationSec() * 3, ctx.currentTime);
      const fb = ctx.createGain();
      fb.gain.setValueAtTime(0.32, ctx.currentTime);
      const damp = ctx.createBiquadFilter();
      damp.type = 'lowpass';
      damp.frequency.setValueAtTime(2200, ctx.currentTime);
      const send = ctx.createGain();
      send.gain.setValueAtTime(0.34, ctx.currentTime);

      send.connect(delay);
      delay.connect(damp);
      damp.connect(fb);
      fb.connect(delay);
      damp.connect(this.bgmGain);
      this.delayNode = delay;
      this.delaySend = send;
    }

    if (typeof ctx.createConvolver === 'function' && typeof ctx.createBuffer === 'function') {
      const irLen = Math.max(1, Math.floor(ctx.sampleRate * 1.3));
      const ir = ctx.createBuffer(2, irLen, ctx.sampleRate);
      let s1 = 0x2468ace1;
      let s2 = 0x97531fdb;
      for (let i = 0; i < irLen; i++) {
        const decay = Math.pow(1 - i / irLen, 2.8);
        s1 = (s1 * 1664525 + 1013904223) >>> 0;
        s2 = (s2 * 1664525 + 1013904223) >>> 0;
        ir.getChannelData(0)[i] = ((s1 / 0xffffffff) * 2 - 1) * decay;
        ir.getChannelData(1)[i] = ((s2 / 0xffffffff) * 2 - 1) * decay;
      }
      const conv = ctx.createConvolver();
      conv.buffer = ir;
      const revSend = ctx.createGain();
      revSend.gain.setValueAtTime(0.24, ctx.currentTime);
      const revLp = ctx.createBiquadFilter();
      revLp.type = 'lowpass';
      revLp.frequency.setValueAtTime(3200, ctx.currentTime);

      revSend.connect(conv);
      conv.connect(revLp);
      revLp.connect(this.bgmGain);
      this.reverbSend = revSend;
    }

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

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(24, freq), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(24, endFreq), now + dur);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + Math.min(0.008, dur * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    if (filterCutoff && typeof ctx.createBiquadFilter === 'function') {
      const flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(filterCutoff, now);
      osc.connect(flt);
      flt.connect(gain);
      osc.onended = () => {
        osc.disconnect();
        flt.disconnect();
        gain.disconnect();
      };
    } else {
      osc.connect(gain);
      osc.onended = () => {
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
    gain.gain.linearRampToValueAtTime(peak, now + Math.min(0.007, dur * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(flt);
    flt.connect(gain);
    gain.connect(out);
    src.onended = () => {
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
    this.duckBgm(0.28, 1.15);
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
        this.duckBgm(0.35, 0.55);
        this.tone(125, 32, 0.38, 'sine', 0.32);
        this.noiseBurst(550, 3600, 0.14, 0.18, 'bandpass', 1.2, 0);
        this.noiseBurst(2800, 340, 0.24, 0.16, 'lowpass', 0.9, 0.08);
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
        this.duckBgm(0.55, 0.38);
        this.noiseBurst(4200, 1800, 0.05, 0.1, 'bandpass', 2.8);
        [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
          this.tone(f, f * 1.015, 0.22, 'triangle', 0.11, idx * 0.055);
          this.tone(f * 2, f * 2.01, 0.16, 'sine', 0.045, idx * 0.055 + 0.01);
        });
        break;

      case 'wave_clear':
        this.duckBgm(0.5, 0.45);
        [392.0, 493.88, 587.33, 783.99, 987.77].forEach((f, idx) => {
          this.tone(f, f * 1.01, 0.28, 'triangle', 0.1, idx * 0.06);
        });
        break;
    }
  }
}
