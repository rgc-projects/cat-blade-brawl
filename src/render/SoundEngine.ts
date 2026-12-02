import { SoundEvent } from '@core/GameEngine';

export type BgmMode = 'silent' | 'menu' | 'combat' | 'boss';

// D 小调五声音阶（Hz）：D4=293.66, F4=349.23, G4=392.00, A4=440.00, C5=523.25, D5=587.33, F5=698.46, G5=783.99, A5=880.00
// 32 步（2 小节 16 分音符）A/B 双乐句演进，告别 1 小节机械循环感
const MENU_LEAD: number[] = [
  293.66, 0, 0, 349.23, 440.0, 0, 523.25, 0,
  440.0, 0, 392.0, 0, 349.23, 0, 0, 0,
  293.66, 0, 440.0, 0, 587.33, 0, 523.25, 0,
  440.0, 0, 392.0, 349.23, 392.0, 0, 0, 0,
];

const COMBAT_LEAD: number[] = [
  587.33, 0, 523.25, 440.0, 587.33, 0, 698.46, 0,
  587.33, 523.25, 440.0, 392.0, 440.0, 0, 349.23, 0,
  440.0, 0, 523.25, 587.33, 698.46, 0, 880.0, 0,
  783.99, 698.46, 587.33, 523.25, 587.33, 0, 440.0, 0,
];

const BOSS_LEAD: number[] = [
  587.33, 587.33, 0, 698.46, 880.0, 0, 783.99, 698.46,
  587.33, 0, 523.25, 587.33, 440.0, 0, 349.23, 440.0,
  587.33, 0, 698.46, 880.0, 1046.5, 0, 880.0, 783.99,
  698.46, 587.33, 523.25, 440.0, 523.25, 587.33, 440.0, 0,
];

// 32 步低音律动（Dm -> Bb -> C -> A 经典赛博热血进行，含八度跳跃）
const COMBAT_BASS: number[] = [
  73.42, 0, 146.83, 0, 73.42, 0, 146.83, 73.42,
  58.27, 0, 116.54, 0, 58.27, 0, 116.54, 58.27,
  65.41, 0, 130.81, 0, 65.41, 0, 130.81, 65.41,
  55.0, 0, 110.0, 0, 82.41, 0, 110.0, 0,
];

const BOSS_BASS: number[] = [
  73.42, 73.42, 146.83, 73.42, 73.42, 0, 146.83, 87.31,
  58.27, 58.27, 116.54, 58.27, 65.41, 0, 130.81, 65.41,
  73.42, 73.42, 146.83, 73.42, 87.31, 0, 174.61, 87.31,
  55.0, 55.0, 110.0, 55.0, 65.41, 73.42, 82.41, 55.0,
];

const MENU_BASS: number[] = [
  73.42, 0, 0, 0, 110.0, 0, 0, 0,
  58.27, 0, 0, 0, 87.31, 0, 0, 0,
  65.41, 0, 0, 0, 98.0, 0, 0, 0,
  55.0, 0, 0, 0, 82.41, 0, 0, 0,
];

// 4 组和弦垫音（每 8 步切一次和弦：Dm / Bb / C / Am）
const PAD_CHORDS: number[][] = [
  [146.83, 220.0, 261.63, 349.23], // Dm7
  [116.54, 174.61, 220.0, 293.66], // Bbmaj7
  [130.81, 196.0, 220.0, 261.63], // C6
  [110.0, 164.81, 220.0, 261.63], // Am7
];

// 金币连拾音阶爬升倍率（D 小调五声，连续拾金多巴胺拉满）
const GOLD_COMBO_RATIOS = [1, 1.06, 1.122, 1.189, 1.26, 1.335, 1.414, 1.498];

/**
 * V1.15 高阶零包体 Web Audio DSP 音效 + 多轨赛博国风合成 BGM 引擎
 * - 主总线内置 DynamicsCompressor 防破音 + 大招/警报自动 BGM 闪避（Ducking）
 * - 预生成白噪声缓冲：实现真实刀刃破风、霰弹火药低音轰鸣、金属共鸣与真实 808 鼓组
 * - Lookahead 前瞻调度器：基于 AudioContext.currentTime 精准排程，掉帧不跑拍
 * - 极轻 0 KB 音频文件增量，100% 原创零版权风险，完美适配微信/TapTap H5 小游戏
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private bgmDuckGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private bgmEnabled = true;
  private adMuted = false;
  private bgMuted = false;
  private sfxVolume = 0.85;
  private bgmVolume = 0.75;
  private lastAt = new Map<string, number>();

  private bgmMode: BgmMode = 'silent';
  private bgmTimer: ReturnType<typeof setInterval> | null = null;
  private bgmStep = 0;
  private nextNoteTime = 0;
  private unlocked = false;

  // 金币连拾音高递增状态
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

  /** 支持移动端/微信 WebView 任意用户手势重复唤醒（不仅触发一次） */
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
    if (this.ctx) this.nextNoteTime = this.ctx.currentTime + 0.05;
    this.syncBgmLoop();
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
    this.bgmGain.gain.setTargetAtTime(bgmOut, now, 0.04);
  }

  private duckBgm(depth = 0.42, holdSec = 0.35): void {
    if (!this.ctx || !this.bgmDuckGain) return;
    const now = this.ctx.currentTime;
    const g = this.bgmDuckGain.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(depth, now + 0.03);
    g.exponentialRampToValueAtTime(1.0, now + holdSec + 0.18);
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
      this.nextNoteTime = ctx.currentTime + 0.06;
    }
    // Lookahead 前瞻调度：每 28ms 提前 110ms 排程精准音频时间轴，绝不因帧率波动跑拍
    this.bgmTimer = globalThis.setInterval(() => this.schedulerTick(), 28);
  }

  private getStepDurationSec(): number {
    // 16 分音符时长：Menu 104 BPM, Combat 128 BPM, Boss 144 BPM
    const bpm = this.bgmMode === 'boss' ? 144 : this.bgmMode === 'combat' ? 128 : 104;
    return 60 / bpm / 4;
  }

  private schedulerTick(): void {
    if (this.muted || this.adMuted || this.bgMuted || !this.bgmEnabled || this.bgmMode === 'silent') return;
    const ctx = this.ensureCtx();
    if (!ctx || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    if (this.nextNoteTime < now - 0.15) {
      this.nextNoteTime = now + 0.04;
    }
    const stepDur = this.getStepDurationSec();
    const lookaheadSec = 0.11;

    while (this.nextNoteTime < now + lookaheadSec) {
      this.scheduleBgmStep(ctx, this.bgmStep % 32, this.nextNoteTime, stepDur);
      this.nextNoteTime += stepDur;
      this.bgmStep = (this.bgmStep + 1) % 32;
    }
  }

  private scheduleBgmStep(ctx: AudioContext, step: number, time: number, stepDur: number): void {
    const out = this.bgmGain;
    if (!out) return;

    const isMenu = this.bgmMode === 'menu';
    const isBoss = this.bgmMode === 'boss';

    // 1. 温暖赛博和弦垫音（每 8 步切换一次 Dm7 -> Bbmaj7 -> C6 -> Am7）
    if (step % 8 === 0) {
      const chord = PAD_CHORDS[(step >> 3) % PAD_CHORDS.length];
      const padDur = stepDur * 7.8;
      const padPeak = isMenu ? 0.042 : isBoss ? 0.032 : 0.036;
      for (const freq of chord) {
        this.bgmPadVoice(ctx, out, freq, time, padDur, padPeak);
      }
    }

    // 2. 滤波锯齿贝斯线（带低通滤波包络，浑厚有力）
    const bassArr = isBoss ? BOSS_BASS : isMenu ? MENU_BASS : COMBAT_BASS;
    const bassFreq = bassArr[step];
    if (bassFreq > 0) {
      const bassDur = isMenu ? stepDur * 2.8 : stepDur * 1.15;
      const bassPeak = isMenu ? 0.12 : isBoss ? 0.17 : 0.15;
      this.bgmBassVoice(ctx, out, bassFreq, time, bassDur, bassPeak, isMenu ? 420 : 880);
    }

    // 3. 电子国风五声拨弦主旋律（带快速滤音拨弦质感 + 轻柔延迟回声）
    const leadArr = isBoss ? BOSS_LEAD : isMenu ? MENU_LEAD : COMBAT_LEAD;
    const leadFreq = leadArr[step];
    if (leadFreq > 0) {
      const leadDur = isMenu ? stepDur * 2.2 : stepDur * 1.45;
      const leadPeak = isMenu ? 0.095 : isBoss ? 0.12 : 0.105;
      this.bgmPluckVoice(ctx, out, leadFreq, time, leadDur, leadPeak, isBoss);
      // 柔和延迟回声（八分附点回响，营造赛博空间立体感）
      this.bgmPluckVoice(ctx, out, leadFreq, time + stepDur * 1.5, leadDur * 0.75, leadPeak * 0.34, false);
    }

    // 4. 真实合成鼓组（808 底鼓 + 白噪军鼓 + 16 分律动踩镲）
    if (isMenu) {
      // 大厅轻律动：柔和底鼓 + 细碎轻踩镲
      if (step % 8 === 0) this.bgmKick(ctx, out, time, 0.13);
      if (step % 4 === 2) this.bgmHiHat(ctx, out, time, 0.028, false);
    } else if (isBoss) {
      // Boss 急促战鼓：重底鼓 + 切分加花 + 犀利军鼓 + 16 分满踩镲
      if (step % 4 === 0 || step === 14 || step === 30) this.bgmKick(ctx, out, time, 0.24);
      if (step % 8 === 4) this.bgmSnare(ctx, out, time, 0.16);
      this.bgmHiHat(ctx, out, time, step % 2 === 0 ? 0.055 : 0.032, step % 8 === 6);
    } else {
      // 常规战斗：经典 4/4 Synthwave 律动
      if (step % 4 === 0) this.bgmKick(ctx, out, time, 0.21);
      if (step % 8 === 4) this.bgmSnare(ctx, out, time, 0.135);
      if (step % 2 === 0 || step % 8 === 7) {
        this.bgmHiHat(ctx, out, time, step % 4 === 2 ? 0.05 : 0.028, step % 16 === 14);
      }
    }
  }

  private bgmPadVoice(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    time: number,
    dur: number,
    peak: number,
  ): void {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(950, time);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + Math.min(0.18, dur * 0.25));
    gain.gain.setValueAtTime(peak * 0.85, time + dur * 0.72);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    osc.onended = () => {
      osc.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
    osc.start(time);
    osc.stop(time + dur + 0.03);
  }

  private bgmBassVoice(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    time: number,
    dur: number,
    peak: number,
    cutoffPeak: number,
  ): void {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);
    filter.type = 'lowpass';
    filter.Q.setValueAtTime(3.2, time);
    filter.frequency.setValueAtTime(cutoffPeak, time);
    filter.frequency.exponentialRampToValueAtTime(135, time + dur);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    osc.onended = () => {
      osc.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  private bgmPluckVoice(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    time: number,
    dur: number,
    peak: number,
    edgy: boolean,
  ): void {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = edgy ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(freq, time);
    // 轻微滑音拨弦韵味
    osc.frequency.exponentialRampToValueAtTime(freq * 0.997, time + dur);

    filter.type = 'lowpass';
    filter.Q.setValueAtTime(2.5, time);
    filter.frequency.setValueAtTime(edgy ? 3600 : 2800, time);
    filter.frequency.exponentialRampToValueAtTime(520, time + dur);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    osc.onended = () => {
      osc.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  private bgmKick(ctx: AudioContext, dest: AudioNode, time: number, peak: number): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.085);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.14);
    osc.connect(gain);
    gain.connect(dest);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(time);
    osc.stop(time + 0.16);
  }

  private bgmSnare(ctx: AudioContext, dest: AudioNode, time: number, peak: number): void {
    // 噪声擦片层
    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1950, time);
      bp.Q.setValueAtTime(1.1, time);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(peak, time + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.11);
      src.connect(bp);
      bp.connect(gain);
      gain.connect(dest);
      src.onended = () => {
        src.disconnect();
        bp.disconnect();
        gain.disconnect();
      };
      src.start(time);
      src.stop(time + 0.12);
    }
    // 鼓腔基频体
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210, time);
    osc.frequency.exponentialRampToValueAtTime(115, time + 0.06);
    gain.gain.setValueAtTime(peak * 0.55, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.075);
    osc.connect(gain);
    gain.connect(dest);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(time);
    osc.stop(time + 0.085);
  }

  private bgmHiHat(ctx: AudioContext, dest: AudioNode, time: number, peak: number, open: boolean): void {
    if (!this.noiseBuffer) return;
    const dur = open ? 0.12 : 0.036;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(6800, time);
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
    // 1. 预生成 1 秒白噪声缓冲（供刀刃破风、霰弹火药爆响、军鼓/踩镲零开销复用）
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

    // 2. 主总线压缩器 + SFX / BGM 分轨增益 + 自动闪避节点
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

    this.applyBusGains();
  }

  private throttle(key: string, minMs: number): boolean {
    const now = performance.now();
    const prev = this.lastAt.get(key) ?? 0;
    if (now - prev < minMs) return false;
    this.lastAt.set(key, now);
    return true;
  }

  /** 随机微调音高（±pct），让高频挥砍/枪声/命中自然生动、绝不单调刺耳 */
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
    // 随机偏移噪声起点，避免连续采样听感完全一致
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
    this.duckBgm(0.32, 1.1);
    [220, 165, 220, 165].forEach((f, idx) => {
      const d = idx * 0.24;
      this.tone(f, f * 0.86, 0.21, 'sawtooth', 0.13, d, 1200);
      this.tone(f * 0.5, f * 0.45, 0.22, 'sine', 0.15, d);
    });
  }

  public play(ev: SoundEvent): void {
    switch (ev) {
      case 'slash':
        if (this.throttle('slash', 72)) {
          const j = this.jitter(0.09);
          // 空气破风斩击噪声 + 金属刀刃寒鸣
          this.noiseBurst(1350 * j, 3600 * j, 0.055, 0.14, 'bandpass', 2.1, 0);
          this.noiseBurst(3200 * j, 780 * j, 0.08, 0.11, 'bandpass', 1.6, 0.035);
          this.tone(1420 * j, 620 * j, 0.075, 'triangle', 0.06, 0.01);
          this.tone(260 * j, 110 * j, 0.08, 'sine', 0.075, 0);
        }
        break;

      case 'thrust':
        if (this.throttle('thrust', 78)) {
          const j = this.jitter(0.08);
          // 高速穿刺气爆 + 锐利枪尖金属共振
          this.noiseBurst(2900 * j, 950 * j, 0.075, 0.14, 'bandpass', 2.4);
          this.tone(1860 * j, 1120 * j, 0.085, 'sine', 0.085);
          this.tone(2790 * j, 1980 * j, 0.06, 'triangle', 0.045, 0.01);
        }
        break;

      case 'shoot':
        if (this.throttle('shoot', 62)) {
          const j = this.jitter(0.1);
          // 赛博微冲/灵能枪：利落消音脉冲瞬态 + 高频微爆
          this.noiseBurst(2600 * j, 900 * j, 0.034, 0.095, 'bandpass', 1.8);
          this.tone(920 * j, 280 * j, 0.06, 'triangle', 0.085, 0, 2200);
          this.tone(180 * j, 75 * j, 0.045, 'sine', 0.07);
        }
        break;

      case 'shotgun':
        if (this.throttle('shotgun', 85)) {
          const j = this.jitter(0.06);
          // 4 层厚重泵动雷铳轰鸣：低音炮胸腔重击 + 火药爆破宽噪 + 金属击针清脆声
          this.tone(142 * j, 36, 0.18, 'sine', 0.3);
          this.tone(275 * j, 68, 0.13, 'triangle', 0.18, 0, 720);
          this.noiseBurst(2200 * j, 240, 0.21, 0.25, 'lowpass', 0.9);
          this.noiseBurst(3800 * j, 1600, 0.03, 0.14, 'bandpass', 2.2);
        }
        break;

      case 'hit':
        if (this.throttle('hit', 52)) {
          const j = this.jitter(0.12);
          // 扎实闷响打击感（替代刺耳方波嘟声）
          this.tone(215 * j, 86 * j, 0.052, 'sine', 0.085);
          this.noiseBurst(1100 * j, 420 * j, 0.032, 0.065, 'lowpass', 1.0);
        }
        break;

      case 'crit':
        if (this.throttle('crit', 62)) {
          const j = this.jitter(0.06);
          // 暴击重锤低音 + 璀璨星晶共振双音
          this.tone(160 * j, 52, 0.09, 'sine', 0.15);
          this.tone(1174.66 * j, 1567.98 * j, 0.11, 'triangle', 0.11);
          this.tone(1760 * j, 2349.32 * j, 0.12, 'sine', 0.08, 0.018);
          this.noiseBurst(4200 * j, 2200, 0.045, 0.08, 'highpass', 1.2);
        }
        break;

      case 'kill':
        if (this.throttle('kill', 60)) {
          const j = this.jitter(0.1);
          // 击杀能量爆裂脆响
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
          // 清脆真实硬币金属叮当声 + 连续拾取音阶递增
          this.tone(1174.66 * mult, 1567.98 * mult, 0.08, 'sine', 0.085);
          this.tone(2349.32 * mult, 2637.02 * mult, 0.09, 'sine', 0.05, 0.015);
        }
        break;

      case 'dash':
        // 瞬步疾风破空 + 赛博跃迁脉冲
        this.noiseBurst(750, 3200, 0.07, 0.15, 'bandpass', 1.8, 0);
        this.noiseBurst(3000, 520, 0.11, 0.12, 'bandpass', 1.4, 0.05);
        this.tone(620, 1320, 0.065, 'triangle', 0.1, 0);
        this.tone(1180, 380, 0.11, 'sine', 0.09, 0.04);
        break;

      case 'ult':
        // 史诗大招释放：自动压低 BGM + 电影级 Sub-Drop + 广域能量爆发 + 五声和弦
        this.duckBgm(0.35, 0.55);
        this.tone(125, 32, 0.38, 'sine', 0.32);
        this.noiseBurst(550, 3600, 0.14, 0.18, 'bandpass', 1.2, 0);
        this.noiseBurst(2800, 340, 0.24, 0.16, 'lowpass', 0.9, 0.08);
        [293.66, 440, 587.33, 698.46, 880].forEach((f, idx) => {
          this.tone(f, f * 1.01, 0.26, idx % 2 === 0 ? 'triangle' : 'sine', 0.075, idx * 0.025);
        });
        break;

      case 'hurt':
        // 护盾震裂低频重击 + 粗粝噪声冲击
        this.tone(145, 42, 0.2, 'sine', 0.25);
        this.tone(210, 72, 0.16, 'sawtooth', 0.13, 0, 680);
        this.noiseBurst(950, 220, 0.15, 0.16, 'lowpass', 1.1);
        break;

      case 'buy':
        // 黑市成交清脆双音
        this.tone(587.33, 880, 0.09, 'triangle', 0.11);
        this.tone(880, 1174.66, 0.11, 'sine', 0.09, 0.05);
        break;

      case 'merge':
        // 武器升阶锻造：铁砧清鸣 + 辉煌四音琶音
        this.duckBgm(0.55, 0.38);
        this.noiseBurst(4200, 1800, 0.05, 0.1, 'bandpass', 2.8);
        [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
          this.tone(f, f * 1.015, 0.22, 'triangle', 0.11, idx * 0.055);
          this.tone(f * 2, f * 2.01, 0.16, 'sine', 0.045, idx * 0.055 + 0.01);
        });
        break;

      case 'wave_clear':
        // 过波凯旋明亮和弦
        this.duckBgm(0.5, 0.45);
        [392.0, 493.88, 587.33, 783.99, 987.77].forEach((f, idx) => {
          this.tone(f, f * 1.01, 0.28, 'triangle', 0.1, idx * 0.06);
        });
        break;
    }
  }
}
