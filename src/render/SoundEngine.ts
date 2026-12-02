import { SoundEvent } from '@core/GameEngine';

export type BgmMode = 'silent' | 'menu' | 'combat' | 'boss';

// ============================================================================
// 64 步（4 小节完整曲式 A -> A' -> B -> C + 过门鼓花）赛博国风 & 弗里吉亚 Boss 战曲谱
// ============================================================================
// 音高参考（Hz）：
// D2=73.42 Eb2=77.78 F2=87.31 F#2=92.50 G2=98.00 A2=110.00 Bb2=116.54 C3=130.81
// D3=146.83 Eb3=155.56 F3=174.61 F#3=185.00 G3=196.00 A3=220.00 Bb3=233.08 C4=261.63
// D4=293.66 Eb4=311.13 F4=349.23 F#4=369.99 G4=392.00 A4=440.00 Bb4=466.16 C5=523.25
// D5=587.33 Eb5=622.25 F5=698.46 F#5=739.99 G5=783.99 A5=880.00 Bb5=932.33 C6=1046.50 D6=1174.66

// 1. 大厅《夜竹霓虹 · Cyber Bamboo Sanctuary》(96 BPM · D 小调五声禅意电子国风)
const MENU_LEAD: number[] = [
  // Bar 1 (Dm9)
  293.66, 0, 0, 349.23, 440.0, 0, 523.25, 0, 440.0, 0, 0, 392.0, 349.23, 0, 0, 0,
  // Bar 2 (Bbmaj7)
  349.23, 0, 0, 440.0, 587.33, 0, 523.25, 0, 440.0, 0, 392.0, 0, 349.23, 0, 293.66, 0,
  // Bar 3 (C6)
  392.0, 0, 440.0, 0, 523.25, 0, 587.33, 0, 698.46, 0, 587.33, 0, 523.25, 0, 440.0, 0,
  // Bar 4 (Asus4 -> Am7 柔和回落)
  440.0, 0, 0, 392.0, 349.23, 0, 392.0, 0, 440.0, 0, 0, 0, 349.23, 0, 0, 0,
];

const MENU_BASS: number[] = [
  73.42, 0, 0, 0, 0, 0, 110.0, 0, 73.42, 0, 0, 0, 0, 0, 0, 0,
  58.27, 0, 0, 0, 0, 0, 87.31, 0, 58.27, 0, 0, 0, 0, 0, 0, 0,
  65.41, 0, 0, 0, 0, 0, 98.0, 0, 65.41, 0, 0, 0, 0, 0, 0, 0,
  55.0, 0, 0, 0, 0, 0, 82.41, 0, 55.0, 0, 0, 0, 65.41, 0, 0, 0,
];

const MENU_ARP: number[] = [
  293.66, 440.0, 523.25, 587.33, 293.66, 440.0, 523.25, 698.46,
  233.08, 349.23, 440.0, 587.33, 233.08, 349.23, 440.0, 523.25,
  261.63, 392.0, 440.0, 523.25, 261.63, 392.0, 523.25, 587.33,
  220.0, 329.63, 392.0, 440.0, 220.0, 349.23, 440.0, 523.25,
];

// 2. 常规战斗《猫刃疾走 · Neon Katana Rush》(130 BPM · 赛博合成波 × 东方五声快剑)
const COMBAT_LEAD: number[] = [
  // Bar 1 (A 句：利落标志性五声剑刃动机)
  587.33, 0, 523.25, 440.0, 587.33, 0, 698.46, 0, 587.33, 0, 523.25, 440.0, 392.0, 0, 440.0, 0,
  // Bar 2 (A' 句：下沉蓄力再扬起)
  440.0, 0, 523.25, 587.33, 698.46, 0, 587.33, 523.25, 440.0, 0, 392.0, 349.23, 440.0, 0, 0, 0,
  // Bar 3 (B 句：高音区扬升突破！)
  587.33, 0, 698.46, 0, 880.0, 0, 783.99, 698.46, 880.0, 0, 1046.5, 0, 880.0, 0, 783.99, 698.46,
  // Bar 4 (C 句：热血收束 + 过门回落)
  783.99, 0, 698.46, 587.33, 698.46, 0, 587.33, 523.25, 587.33, 0, 523.25, 440.0, 523.25, 587.33, 440.0, 0,
];

const COMBAT_BASS: number[] = [
  // Bar 1: Dm 八度滚动 FM 贝斯
  73.42, 0, 146.83, 73.42, 73.42, 0, 146.83, 73.42, 73.42, 0, 146.83, 73.42, 87.31, 0, 110.0, 73.42,
  // Bar 2: Bb -> C
  58.27, 0, 116.54, 58.27, 58.27, 0, 116.54, 58.27, 65.41, 0, 130.81, 65.41, 65.41, 0, 130.81, 65.41,
  // Bar 3: Dm -> F
  73.42, 0, 146.83, 73.42, 73.42, 0, 146.83, 87.31, 87.31, 0, 174.61, 87.31, 73.42, 0, 146.83, 73.42,
  // Bar 4: C -> A 强推进回转
  65.41, 0, 130.81, 65.41, 65.41, 0, 130.81, 65.41, 55.0, 0, 110.0, 55.0, 65.41, 73.42, 82.41, 110.0,
];

const COMBAT_ARP: number[] = [
  293.66, 440.0, 587.33, 440.0, 293.66, 523.25, 587.33, 523.25,
  233.08, 349.23, 440.0, 349.23, 261.63, 392.0, 523.25, 392.0,
  293.66, 440.0, 698.46, 587.33, 349.23, 523.25, 698.46, 523.25,
  261.63, 392.0, 523.25, 392.0, 220.0, 329.63, 440.0, 523.25,
];

// 3. Boss 终极决战《终焉妖神 · Phrygian Overdrive》(144→148→154 BPM 三阶段动态演进！)
// 采用极具压迫感与妖异赛博史诗感的 D Phrygian Dominant（D - Eb - F# - G - A - Bb - C）
// 标志性的降二级（D <-> Eb）和降六级（A <-> Bb）半音张力，对标 Katana ZERO / Hades / Darksynth Boss 曲！
const BOSS_LEAD: number[] = [
  // Bar 1 (威压主题动机：D5 -> Eb5 半音压迫 + A4 -> Bb4 妖气下切)
  587.33, 0, 622.25, 0, 587.33, 440.0, 466.16, 440.0, 369.99, 0, 440.0, 0, 587.33, 0, 466.16, 440.0,
  // Bar 2 (张力爬升：Eb5 强切分冲击 -> 高音 A5 爆发)
  622.25, 0, 587.33, 466.16, 440.0, 0, 587.33, 622.25, 739.99, 0, 783.99, 0, 880.0, 0, 783.99, 739.99,
  // Bar 3 (高潮主旋律：Bb5 -> A5 史诗嘶鸣 + D6 制高点！)
  880.0, 0, 932.33, 0, 880.0, 783.99, 739.99, 783.99, 880.0, 0, 1174.66, 0, 932.33, 880.0, 783.99, 739.99,
  // Bar 4 (终焉连击下行 + 鼓花蓄力直冲 Bar 1 强落点)
  783.99, 0, 739.99, 622.25, 587.33, 0, 622.25, 587.33, 466.16, 440.0, 369.99, 440.0, 466.16, 587.33, 622.25, 0,
];

// Boss 咆哮 FM 贝斯线（D -> Eb -> D -> C -> Bb -> A 经典暗黑 Darksynth 行进）
const BOSS_BASS: number[] = [
  // Bar 1: D1 猛烈 16 分切分 + Eb1 降二压迫
  73.42, 73.42, 146.83, 73.42, 73.42, 0, 146.83, 73.42, 77.78, 77.78, 155.56, 77.78, 73.42, 0, 146.83, 73.42,
  // Bar 2: Eb1 -> C2 -> D2
  77.78, 77.78, 155.56, 77.78, 65.41, 0, 130.81, 65.41, 73.42, 73.42, 146.83, 73.42, 92.5, 0, 110.0, 73.42,
  // Bar 3: Bb1 -> A1 -> D2（史诗和声托举）
  58.27, 58.27, 116.54, 58.27, 58.27, 0, 116.54, 58.27, 55.0, 55.0, 110.0, 55.0, 73.42, 73.42, 146.83, 73.42,
  // Bar 4: Eb1 -> Bb1 -> A1 强蓄力回转
  77.78, 77.78, 155.56, 77.78, 58.27, 0, 116.54, 58.27, 55.0, 55.0, 110.0, 55.0, 65.41, 73.42, 77.78, 55.0,
];

// Boss 16 分急促暗黑琶音（P2 / P3 自动解锁！）
const BOSS_ARP: number[] = [
  293.66, 369.99, 440.0, 587.33, 311.13, 392.0, 466.16, 622.25,
  311.13, 392.0, 466.16, 587.33, 293.66, 369.99, 440.0, 739.99,
  233.08, 293.66, 349.23, 466.16, 220.0, 293.66, 369.99, 440.0,
  311.13, 392.0, 466.16, 622.25, 220.0, 311.13, 369.99, 587.33,
];

// 4 组和弦垫音（按每 16 步 / 每小节切换）
const MENU_CHORDS: number[][] = [
  [146.83, 220.0, 261.63, 329.63], // Dm9
  [116.54, 174.61, 220.0, 293.66], // Bbmaj7
  [130.81, 196.0, 220.0, 261.63], // C6
  [110.0, 146.83, 196.0, 220.0], // Asus4
];

const COMBAT_CHORDS: number[][] = [
  [146.83, 220.0, 293.66, 349.23], // Dm
  [116.54, 174.61, 233.08, 293.66], // Bb
  [146.83, 220.0, 261.63, 349.23], // Dm7/F
  [130.81, 196.0, 220.0, 261.63], // C -> A
];

// Boss Phrygian 暗黑强力和弦（D5 / Eb5 / Bb5 / A5）
const BOSS_CHORDS: number[][] = [
  [146.83, 220.0, 293.66, 369.99], // D major (Phrygian Dominant I)
  [155.56, 233.08, 311.13, 392.0], // Eb major (bII 极强压迫感!)
  [116.54, 174.61, 233.08, 293.66], // Bb major (bVI 史诗张力)
  [110.0, 164.81, 220.0, 277.18], // A major / power turnaround
];

// 金币连拾音阶爬升倍率（D 小调五声，连续拾金多巴胺拉满）
const GOLD_COMBO_RATIOS = [1, 1.06, 1.122, 1.189, 1.26, 1.335, 1.414, 1.498];

/**
 * V1.18 影院级零包体 Web Audio 音效与互动配乐引擎
 * - 立体声算法混响（ConvolverNode 脉冲响应）+ BPM 同步附点八分反馈延迟 + 真实底鼓侧链抽吸（Sidechain Pumping）
 * - 柔和模拟饱和（WaveShaper）+ FM 咆哮贝斯 + 3 声部失谐 Supersaw 主音 + 东方赛博拨弦（古筝/三味线韵味）
 * - 64 步 4 小节完整曲式（A-A'-B-C + 过门鼓花 + 吊镲强落点），且 Boss 战支持 P1/P2/P3 血量三阶段动态升温！
 * - 0 KB 外部音频依赖，100% 原创商用安全，支持微信/TapTap 任意手势自动续醒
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

  public setMusicMode(mode: BgmMode): void {
    if (this.bgmMode === mode) return;
    this.bgmMode = mode;
    this.bgmStep = 0;
    if (mode !== 'boss') this.bossPhase = 1;
    this.syncDelayTime();
    if (this.ctx) this.nextNoteTime = this.ctx.currentTime + 0.05;
    this.syncBgmLoop();
  }

  /** Boss 战三阶段动态音乐升级（P1 暗流威压 -> P2 Supersaw+急促琶音爆发 -> P3 154BPM 终焉狂暴） */
  public setBossPhase(phase: number): void {
    const clamped: 1 | 2 | 3 = phase >= 3 ? 3 : phase === 2 ? 2 : 1;
    if (this.bossPhase === clamped) return;
    this.bossPhase = clamped;
    this.syncDelayTime();
  }

  private getCurrentBpm(): number {
    if (this.bgmMode === 'boss') {
      return this.bossPhase === 3 ? 154 : this.bossPhase === 2 ? 148 : 144;
    }
    return this.bgmMode === 'combat' ? 130 : 96;
  }

  private getStepDurationSec(): number {
    return 60 / this.getCurrentBpm() / 4;
  }

  private syncDelayTime(): void {
    if (!this.ctx || !this.delayNode) return;
    // 附点八分音符（3 个 16 分音符）节拍同步回声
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

    const isMenu = this.bgmMode === 'menu';
    const isBoss = this.bgmMode === 'boss';
    const bar = step >> 4; // 0, 1, 2, 3
    const inBar = step & 15; // 0..15

    // === 1. 宽广温暖立体声和弦垫音（每小节切换一次，带立体声混响） ===
    if (inBar === 0) {
      const chords = isBoss ? BOSS_CHORDS : isMenu ? MENU_CHORDS : COMBAT_CHORDS;
      const chord = chords[bar % chords.length];
      const padDur = stepDur * 15.6;
      const padPeak = isMenu ? 0.042 : isBoss ? 0.036 : 0.034;
      for (let i = 0; i < chord.length; i++) {
        this.bgmPadVoice(ctx, scBus, chord[i], time, padDur, padPeak, isBoss);
      }
      // 战斗/Boss 第 1 小节与第 3 小节强落点加金属吊镲冲击感！
      if (!isMenu && (bar === 0 || (bar === 2 && (!isBoss || this.bossPhase >= 2)))) {
        this.bgmCrash(ctx, drums, time, isBoss ? 0.13 : 0.095);
      }
    }

    // === 2. Boss P2/P3 切分 Supersaw 强力和弦重击（Stabs） ===
    if (isBoss && this.bossPhase >= 2 && (inBar === 6 || inBar === 12)) {
      const chord = BOSS_CHORDS[bar % BOSS_CHORDS.length];
      for (let i = 1; i < chord.length; i++) {
        this.bgmSupersawVoice(ctx, scBus, chord[i] * 2, time, stepDur * 1.6, 0.036, 2600, false);
      }
    }

    // === 3. 暗黑赛博 FM 咆哮贝斯线（走 Sidechain 随底鼓抽吸！） ===
    const bassArr = isBoss ? BOSS_BASS : isMenu ? MENU_BASS : COMBAT_BASS;
    const bassFreq = bassArr[step];
    if (bassFreq > 0) {
      if (isMenu) {
        this.bgmSubWarmBass(ctx, scBus, bassFreq, time, stepDur * 4.5, 0.14);
      } else {
        const bassDur = isBoss ? stepDur * 0.92 : stepDur * 1.08;
        const grit = isBoss ? (this.bossPhase >= 2 ? 420 : 280) : 165;
        const bassPeak = isBoss ? 0.19 : 0.16;
        this.bgmFmBassVoice(ctx, scBus, bassFreq, time, bassDur, bassPeak, grit);
      }
    }

    // === 4. 16 分赛博动态琶音（推动肾上腺素加速感） ===
    if (isMenu) {
      if (bar >= 2 && step % 2 === 0) {
        const arpF = MENU_ARP[(step >> 1) % MENU_ARP.length];
        this.bgmArpPluck(ctx, scBus, arpF, time, stepDur * 1.8, 0.032, 1600);
      }
    } else if (isBoss) {
      // Boss P2/P3 解锁高速 16 分暗黑弗里吉亚琶音！
      if (this.bossPhase >= 2) {
        const arpF = BOSS_ARP[step % BOSS_ARP.length];
        const cutoff = this.bossPhase === 3 ? 3400 : 2400;
        this.bgmArpPluck(ctx, scBus, arpF, time, stepDur * 0.85, this.bossPhase === 3 ? 0.055 : 0.044, cutoff);
      }
    } else {
      // 常规战斗：B/C 小节加入 16 分背景律动琶音提升层次感
      if (bar >= 2 || step % 2 === 0) {
        const arpF = COMBAT_ARP[step % COMBAT_ARP.length];
        this.bgmArpPluck(ctx, scBus, arpF, time, stepDur * 0.88, bar >= 2 ? 0.042 : 0.026, 2100);
      }
    }

    // === 5. 主旋律：东方赛博古筝拨弦 & Boss Supersaw 英雄史诗主音 ===
    const leadArr = isBoss ? BOSS_LEAD : isMenu ? MENU_LEAD : COMBAT_LEAD;
    const leadFreq = leadArr[step];
    if (leadFreq > 0) {
      if (isMenu) {
        this.bgmGuzhengLead(ctx, scBus, leadFreq, time, stepDur * 3.1, 0.105, true);
      } else if (isBoss) {
        const dur = stepDur * 1.85;
        const cutoff = this.bossPhase === 3 ? 4400 : this.bossPhase === 2 ? 3600 : 2400;
        // 3 声部失谐 Supersaw 主音 + 附点回声 + 混响，史诗张力拉满！
        this.bgmSupersawVoice(ctx, scBus, leadFreq, time, dur, 0.088, cutoff, true);
        // P3 终焉狂暴：叠加低八度厚重音色，压迫感爆棚！
        if (this.bossPhase === 3) {
          this.bgmSupersawVoice(ctx, scBus, leadFreq * 0.5, time, dur * 0.9, 0.055, 2200, false);
        }
      } else {
        // 战斗曲：A/A' 小节用凌厉电子古筝拨弦，B/C 高潮小节叠加 Supersaw 领奏！
        const dur = stepDur * 1.75;
        this.bgmGuzhengLead(ctx, scBus, leadFreq, time, dur, 0.11, true);
        if (bar >= 2) {
          this.bgmSupersawVoice(ctx, scBus, leadFreq, time, dur * 0.95, 0.05, 2900, false);
        }
      }
    }

    // === 6. 鼓组编排 + 第 4 小节结尾蓄力过门鼓花（Drum Fill） ===
    const isFillZone = bar === 3 && inBar >= 12;
    if (isMenu) {
      if (inBar === 0 || inBar === 10) this.bgmKick(ctx, drums, time, 0.14, 0.78);
      if (inBar === 8) this.bgmRimshot(ctx, drums, time, 0.048);
      if (inBar % 4 === 2) this.bgmHiHat(ctx, drums, time, 0.025, false);
    } else if (isBoss) {
      if (isFillZone) {
        // 第 4 小节结尾 4 步强力军鼓+通鼓滚奏过门，直冲下一循环吊镲爆发！
        const fillAcc = 0.12 + (inBar - 12) * 0.025;
        this.bgmSnare(ctx, drums, time, fillAcc);
        if (inBar === 12 || inBar === 14) this.bgmKick(ctx, drums, time, 0.26, 0.45);
      } else {
        // P1 猛烈切分底鼓；P3 解锁双踩疾驰！
        const kickHit =
          inBar === 0 ||
          inBar === 6 ||
          inBar === 8 ||
          (this.bossPhase >= 2 && inBar === 14) ||
          (this.bossPhase === 3 && (inBar === 2 || inBar === 10));
        if (kickHit) this.bgmKick(ctx, drums, time, 0.28, 0.42);
        if (inBar === 4 || inBar === 12) this.bgmSnare(ctx, drums, time, 0.2);
        // 16 分持续高压踩镲 + 反拍开镲
        const hatPeak = inBar % 4 === 2 ? 0.068 : inBar % 2 === 0 ? 0.048 : 0.028;
        this.bgmHiHat(ctx, drums, time, hatPeak, inBar === 6 || inBar === 14);
      }
    } else {
      // 常规战斗 4/4 Synthwave 鼓组 + Bar 4 结尾过门
      if (isFillZone) {
        if (inBar === 12 || inBar === 14 || inBar === 15) this.bgmSnare(ctx, drums, time, 0.15);
        if (inBar === 13) this.bgmKick(ctx, drums, time, 0.22, 0.52);
      } else {
        if (inBar % 4 === 0) this.bgmKick(ctx, drums, time, 0.24, 0.5);
        if (inBar === 4 || inBar === 12) this.bgmSnare(ctx, drums, time, 0.17);
        if (inBar % 2 === 0 || inBar === 15) {
          this.bgmHiHat(ctx, drums, time, inBar % 4 === 2 ? 0.056 : 0.032, inBar === 14);
        }
      }
    }
  }

  // ===== 6 大影院级合成乐器声部 =====

  /** 1. 温暖立体声和弦垫音（双微失谐三角波 + 柔和低通 + 送混响） */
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

  /** 2. 温暖大厅 Sub 贝斯 */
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

  /** 3. 赛博朋克 FM 咆哮贝斯（载波+调制器 FM 金属咬合力 + 低通包络 + 模拟饱和） */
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

  /** 4. 3 声部失谐 Supersaw 领奏（大场面 Synthwave / Boss 史诗主音 + 延迟与混响） */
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

  /** 5. 东方赛博古筝/三味线拨弦主音（带轻微揉弦滑音 + 亮丽拨弦泛音 + 附点回声） */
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

  /** 6. 高速 16 分赛博脉冲琶音 */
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

  /** 808 强劲底鼓 + 自动触发 Sidechain 侧链抽吸！ */
  private bgmKick(
    ctx: AudioContext,
    dest: AudioNode,
    time: number,
    peak: number,
    sidechainDepth = 0.5,
  ): void {
    // 1. 低频胸腔 Sub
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

    // 2. 鼓槌瞬态 Click（让手机外放也能听清扎实底鼓点）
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

    // 3. 真实 Sidechain 侧链呼吸抽吸
    if (this.sidechainBus) {
      const sc = this.sidechainBus.gain;
      sc.setValueAtTime(1.0, time);
      sc.linearRampToValueAtTime(sidechainDepth, time + 0.006);
      sc.exponentialRampToValueAtTime(1.0, time + 0.155);
    }
  }

  /** 混合原声/赛博军鼓（带空间混响尾音） */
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

  /** 强落点金属吊镲（赋予 4 小节曲式真正的段落爆发感！） */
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
    // 1. 预生成 1 秒白噪声缓冲（供刀刃破风、霰弹火药爆响、军鼓/吊镲零开销复用）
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

    // 2. 柔和模拟饱和曲线（给 Boss FM 贝斯增加温暖厚重的电子撕裂感）
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const x = (i / 128) - 1;
      curve[i] = Math.tanh(x * 2.2);
    }
    this.saturationCurve = curve;

    // 3. 主总线动态压缩器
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

    // 4. BGM 子总线：鼓组直通 bgmGain，合成器/贝斯走 Sidechain 总线随底鼓抽吸
    this.drumBus = ctx.createGain();
    this.drumBus.connect(this.bgmGain);

    this.sidechainBus = ctx.createGain();
    this.sidechainBus.gain.setValueAtTime(1.0, ctx.currentTime);
    this.sidechainBus.connect(this.bgmGain);

    // 5. BPM 同步附点八分反馈延迟总线（带低通滤波，温暖不刺耳）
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

    // 6. 立体声算法厅堂混响（程序化生成 1.3s 指数衰减立体声脉冲响应，瞬间拥有录音室空间感！）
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
