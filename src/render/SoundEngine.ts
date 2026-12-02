import { SoundEvent } from '@core/GameEngine';

export type BgmMode = 'silent' | 'menu' | 'combat' | 'boss';

// D 小调五声音阶电子国风旋律（Hz）：D4 F4 G4 A4 C5 D5 F5 A5
const MENU_MELODY = [293.66, 0, 349.23, 440, 523.25, 0, 440, 392, 349.23, 0, 440, 587.33, 523.25, 0, 440, 349.23];
const COMBAT_MELODY = [293.66, 440, 523.25, 587.33, 523.25, 440, 392, 440, 349.23, 440, 587.33, 698.46, 587.33, 523.25, 440, 392];
const BOSS_MELODY = [293.66, 293.66, 440, 587.33, 698.46, 587.33, 523.25, 440, 349.23, 523.25, 698.46, 880, 698.46, 587.33, 523.25, 440];
const BASS_PATTERN = [73.42, 0, 73.42, 0, 87.31, 0, 87.31, 0, 98.0, 0, 98.0, 0, 110.0, 0, 87.31, 0];

/**
 * 零外部 mp3 依赖的 Web Audio 动作音效 + 动态电子国风合成 BGM 引擎
 * - 极轻包体（零音频文件），完美契合小游戏首包体积限制
 * - 支持音效/音乐独立开关与激励视频广告自动静音钩子
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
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
  private unlocked = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public isBgmEnabled(): boolean {
    return this.bgmEnabled;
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
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    this.syncBgmLoop();
    return this.muted;
  }

  public toggleBgm(): boolean {
    this.bgmEnabled = !this.bgmEnabled;
    if (this.bgmEnabled) this.unlockAudio();
    this.syncBgmLoop();
    return this.bgmEnabled;
  }

  public setAdMuted(flag: boolean): void {
    this.adMuted = flag;
    this.syncBgmLoop();
  }

  /** 切后台/失焦时自动暂停音频与 BGM（满足 TapTap 审核“后台与退出”规范） */
  public setBackgroundMuted(flag: boolean): void {
    this.bgMuted = flag;
    if (this.ctx) {
      if (flag && this.ctx.state === 'running') void this.ctx.suspend();
      else if (!flag && !this.muted && !this.adMuted && this.ctx.state === 'suspended') void this.ctx.resume();
    }
    this.syncBgmLoop();
  }

  public unlockAudio(): void {
    this.unlocked = true;
    this.ensureCtx();
    this.syncBgmLoop();
  }

  public setMusicMode(mode: BgmMode): void {
    if (this.bgmMode === mode) return;
    this.bgmMode = mode;
    this.bgmStep = 0;
    this.syncBgmLoop();
  }

  private syncBgmLoop(): void {
    if (this.bgmTimer !== null) {
      globalThis.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    if (
      !this.unlocked ||
      this.muted ||
      this.adMuted ||
      this.bgMuted ||
      !this.bgmEnabled ||
      this.bgmVolume <= 0.01 ||
      this.bgmMode === 'silent'
    ) {
      return;
    }
    const stepMs = this.bgmMode === 'boss' ? 140 : this.bgmMode === 'combat' ? 165 : 240;
    this.bgmTimer = globalThis.setInterval(() => this.tickBgmStep(), stepMs);
  }

  private tickBgmStep(): void {
    if (this.muted || this.adMuted || this.bgMuted || !this.bgmEnabled || this.bgmMode === 'silent') return;
    const ctx = this.ensureCtx();
    if (!ctx || ctx.state !== 'running') return;

    const idx = this.bgmStep % 16;
    this.bgmStep += 1;
    const vol = this.bgmVolume;
    if (vol <= 0.01) return;

    const melody =
      this.bgmMode === 'boss' ? BOSS_MELODY : this.bgmMode === 'combat' ? COMBAT_MELODY : MENU_MELODY;
    const leadFreq = melody[idx];
    const bassFreq = BASS_PATTERN[idx];

    // 电子国风五声主旋律拨弦
    if (leadFreq > 0) {
      const leadGain = (this.bgmMode === 'menu' ? 0.024 : 0.032) * vol;
      const leadWave: OscillatorType = this.bgmMode === 'boss' ? 'sawtooth' : 'triangle';
      this.tone(leadFreq, leadFreq * 0.996, this.bgmMode === 'menu' ? 0.22 : 0.14, leadWave, leadGain, 0, true);
    }

    // 赛博低音贝斯律动
    if (bassFreq > 0) {
      const bassGain = (this.bgmMode === 'menu' ? 0.022 : 0.04) * vol;
      this.tone(bassFreq, bassFreq * 0.92, 0.16, 'sine', bassGain, 0, true);
    }

    // 战斗/Boss 模式加入电子底鼓节拍
    if (this.bgmMode !== 'menu' && idx % 4 === 0) {
      this.tone(128, 44, 0.09, 'sine', (this.bgmMode === 'boss' ? 0.06 : 0.045) * vol, 0, true);
    }
    if (this.bgmMode === 'boss' && idx % 4 === 2) {
      this.tone(860, 260, 0.04, 'square', 0.018 * vol, 0, true);
    }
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
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  private throttle(key: string, minMs: number): boolean {
    const now = performance.now();
    const prev = this.lastAt.get(key) ?? 0;
    if (now - prev < minMs) return false;
    this.lastAt.set(key, now);
    return true;
  }

  private tone(
    freq: number,
    endFreq: number,
    dur: number,
    type: OscillatorType,
    peak: number,
    delay = 0,
    isBgm = false,
  ): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const scaledPeak = isBgm ? peak : peak * this.sfxVolume;
    if (scaledPeak <= 0.0005) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + dur);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(scaledPeak, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  public playUiClick(): void {
    if (this.throttle('ui_click', 45)) {
      this.tone(680, 920, 0.045, 'triangle', 0.045);
    }
  }

  public playBossWarning(): void {
    [220, 165, 220, 165].forEach((f, idx) => {
      this.tone(f, f * 0.9, 0.22, 'sawtooth', 0.09, idx * 0.24);
    });
  }

  public play(ev: SoundEvent): void {
    switch (ev) {
      case 'slash':
        if (this.throttle('slash', 75)) this.tone(520, 150, 0.11, 'sawtooth', 0.055);
        break;
      case 'thrust':
        if (this.throttle('thrust', 80)) this.tone(680, 220, 0.1, 'triangle', 0.07);
        break;
      case 'shoot':
        if (this.throttle('shoot', 70)) this.tone(860, 420, 0.07, 'triangle', 0.05);
        break;
      case 'shotgun':
        if (this.throttle('shotgun', 90)) this.tone(240, 65, 0.14, 'sawtooth', 0.1);
        break;
      case 'hit':
        if (this.throttle('hit', 55)) this.tone(320, 180, 0.05, 'square', 0.035);
        break;
      case 'crit':
        if (this.throttle('crit', 65)) {
          this.tone(980, 520, 0.09, 'triangle', 0.08);
          this.tone(1320, 880, 0.08, 'sine', 0.06, 0.02);
        }
        break;
      case 'kill':
        if (this.throttle('kill', 65)) this.tone(420, 140, 0.09, 'sine', 0.055);
        break;
      case 'gold':
        if (this.throttle('gold', 50)) this.tone(1046, 1396, 0.07, 'sine', 0.05);
        break;
      case 'dash':
        this.tone(720, 200, 0.14, 'sawtooth', 0.08);
        this.tone(1100, 440, 0.12, 'triangle', 0.06, 0.02);
        break;
      case 'ult':
        // 史诗大招低音炮 + 赛博能量和弦释放
        this.tone(130, 42, 0.32, 'sine', 0.14);
        this.tone(240, 75, 0.24, 'sawtooth', 0.09);
        this.tone(587, 1174, 0.2, 'triangle', 0.075, 0.03);
        this.tone(880, 1760, 0.18, 'sine', 0.06, 0.07);
        break;
      case 'hurt':
        this.tone(150, 62, 0.18, 'sawtooth', 0.11);
        break;
      case 'buy':
        this.tone(587, 880, 0.1, 'triangle', 0.08);
        break;
      case 'merge':
        this.tone(523, 659, 0.16, 'triangle', 0.1, 0);
        this.tone(659, 784, 0.18, 'sine', 0.1, 0.06);
        this.tone(1046, 1318, 0.28, 'sine', 0.1, 0.12);
        break;
      case 'wave_clear':
        [392, 493.88, 587.33, 783.99].forEach((f, idx) =>
          this.tone(f, f * 1.02, 0.25, 'triangle', 0.08, idx * 0.065),
        );
        break;
    }
  }
}
