import { SoundEvent } from '@core/GameEngine';

/**
 * 零外部 mp3 依赖的 Web Audio 动作音效合成器（带节流与广告自动静音）
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private adMuted = false;
  private lastAt = new Map<string, number>();

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  public setAdMuted(flag: boolean): void {
    this.adMuted = flag;
  }

  private ensureCtx(): AudioContext | null {
    if (this.muted || this.adMuted || typeof window === 'undefined') return null;
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    if (!this.ctx) this.ctx = new Ctor();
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
  ): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + dur);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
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
