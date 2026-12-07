import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildSeamlessLoopBuffer,
  DEFAULT_LASER_STYLE,
  LASER_IGNITION_FRAMES,
  LASER_LOOP_FRAMES,
  LASER_RELEASE_SECONDS,
  LASER_SAMPLE_RATE,
  renderLaserBeam,
} from '@render/laserBeam';
import { LASER_PREVIEW_SECONDS, SoundEngine } from '@render/SoundEngine';

function audioParam() {
  return {
    value: 1,
    cancelScheduledValues: vi.fn(),
    setValueAtTime: vi.fn(),
    setTargetAtTime: vi.fn(),
  };
}

function audioNode() {
  return { connect: vi.fn(), disconnect: vi.fn() };
}

function filterNode() {
  return { ...audioNode(), frequency: audioParam(), Q: audioParam() };
}

function gainNode() {
  return { ...audioNode(), gain: audioParam() };
}

function bufferSource() {
  return {
    ...audioNode(),
    loop: false,
    loopStart: 0,
    loopEnd: 0,
    playbackRate: audioParam(),
    start: vi.fn(),
    stop: vi.fn(),
    onended: null as (() => void) | null,
  };
}

class MockAudioContext {
  static last: MockAudioContext;
  readonly state = 'running';
  readonly sampleRate = 48000;
  readonly destination = audioNode();
  readonly sources: ReturnType<typeof bufferSource>[] = [];
  readonly filters: ReturnType<typeof filterNode>[] = [];
  readonly gains: ReturnType<typeof gainNode>[] = [];
  currentTime = 1;

  constructor() {
    MockAudioContext.last = this;
  }

  createBuffer(channels: number, length: number) {
    const data = Array.from({ length: channels }, () => new Float32Array(length));
    return { getChannelData: (channel: number) => data[channel] };
  }

  createBufferSource() {
    const source = bufferSource();
    this.sources.push(source);
    return source;
  }

  createBiquadFilter() {
    const filter = filterNode();
    this.filters.push(filter);
    return filter;
  }

  createGain() {
    const gain = gainNode();
    this.gains.push(gain);
    return gain;
  }
}

afterEach(() => vi.unstubAllGlobals());

describe('continuous laser audio', () => {
  it.each([DEFAULT_LASER_STYLE, 'laser_cyber', 'neon_beam', 'crystal_beam'] as const)('renders a steady, sample-aligned %s loop', (style) => {
    const [left, right] = renderLaserBeam(style);
    const start = LASER_IGNITION_FRAMES;
    const end = start + LASER_LOOP_FRAMES;
    for (const channel of [left, right]) {
      expect(channel).toHaveLength(end);
      expect(channel[0]).toBe(0);
      // The last part of the ignition is the identical, unaltered lead-in to the loop wrap.
      expect(channel.slice(start - 120, start)).toEqual(channel.slice(end - 120, end));
    }
    let min = Infinity;
    let max = -Infinity;
    const block = LASER_SAMPLE_RATE / 50;
    for (let offset = start; offset < end; offset += block) {
      let energy = 0;
      for (let i = offset; i < offset + block; i++) {
        energy += ((left[i] + right[i]) / 2) ** 2;
      }
      const rms = Math.sqrt(energy / block);
      min = Math.min(rms, min);
      max = Math.max(rms, max);
    }
    expect(min).toBeGreaterThan(0.12);
    expect(max / min).toBeLessThan(1.35);
  });

  it('keeps the combat source running across frames and releases only the paused voice', () => {
    vi.stubGlobal('AudioContext', MockAudioContext);
    const sound = new SoundEngine();
    sound.play('laser');
    expect(MockAudioContext.last).toBeUndefined();

    sound.syncContinuousLaser(true);
    const ctx = MockAudioContext.last;
    const [source] = ctx.sources;
    expect(source.start).toHaveBeenCalledOnce();
    expect(source.loop).toBe(true);
    expect(source.loopStart).toBe(LASER_IGNITION_FRAMES / LASER_SAMPLE_RATE);
    expect(source.loopEnd).toBe((LASER_IGNITION_FRAMES + LASER_LOOP_FRAMES) / LASER_SAMPLE_RATE);

    ctx.currentTime = 1.1;
    sound.syncContinuousLaser(true, 1.1, { pitch: 1.2, gain: 0.6, lowpassHz: 2200 });
    sound.syncContinuousLaser(true, 1.1, { pitch: 1.2, gain: 0.6, lowpassHz: 2200 });
    expect(ctx.sources).toHaveLength(1);
    expect(source.playbackRate.setTargetAtTime).toHaveBeenCalledOnce();
    expect(source.playbackRate.setTargetAtTime).toHaveBeenCalledWith(1.2, 1.1, 0.022);
    expect(ctx.filters.at(-1)?.frequency.setTargetAtTime).toHaveBeenCalledWith(2200, 1.1, 0.025);
    expect(ctx.gains.at(-2)?.gain.setTargetAtTime).toHaveBeenCalledWith(expect.closeTo(0.62, 2), 1.1, 0.025);

    sound.setPausedMuffle(true);
    sound.syncContinuousLaser(false);
    expect(source.stop).toHaveBeenCalledOnce();
    expect(source.stop).toHaveBeenCalledWith(1.1 + LASER_RELEASE_SECONDS);
    sound.setPausedMuffle(false);
    sound.syncContinuousLaser(true);
    source.onended?.();
    sound.syncContinuousLaser(true);
    expect(source.disconnect).toHaveBeenCalledOnce();
    expect(ctx.sources).toHaveLength(2);
    expect(ctx.sources[1].stop).not.toHaveBeenCalled();
  });

  it('allows live audition tuning and replaces an earlier preview on the audio clock', () => {
    vi.stubGlobal('AudioContext', MockAudioContext);
    const sound = new SoundEngine();
    sound.play('laser', { auditionOneShot: true });
    const ctx = MockAudioContext.last;
    const [first] = ctx.sources;
    expect(first.stop).toHaveBeenCalledWith(1 + LASER_PREVIEW_SECONDS + LASER_RELEASE_SECONDS);

    ctx.currentTime = 1.3;
    expect(sound.tuneLaserPreview({ pitch: 1.1, gain: 0.8, lowpassHz: 1700 })).toBe(true);
    expect(first.playbackRate.setTargetAtTime).toHaveBeenCalledWith(1.1, 1.3, 0.022);
    expect(first.playbackRate.setTargetAtTime).toHaveBeenCalledWith(1.1 * 0.68, 1 + LASER_PREVIEW_SECONDS, 0.024);
    expect(ctx.filters.at(-1)?.frequency.setTargetAtTime).toHaveBeenCalledWith(1700, 1.3, 0.025);
    sound.syncContinuousLaser(false);
    expect(first.stop).toHaveBeenCalledOnce();

    sound.play('laser', { auditionOneShot: true });
    expect(ctx.sources).toHaveLength(2);
    expect(first.stop).toHaveBeenLastCalledWith(1.3 + LASER_RELEASE_SECONDS);
    first.onended?.();
    expect(sound.tuneLaserPreview()).toBe(true);
  });

  it('rebuilds decoded MP3 audio into a click-free seamless PCM loop regardless of encoder padding', () => {
    const sr = 44100;
    const len = sr * 2; // 2.0s with simulated MP3 padding spikes at both edges
    const left = new Float32Array(len);
    const right = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      // Non-integer frequency inside MP3 so raw start & end never align naturally
      const v = 0.6 * Math.sin((2 * Math.PI * 67.3 * i) / sr);
      left[i] = i < 1200 || i > len - 1200 ? 0 : v;
      right[i] = i < 1200 || i > len - 1200 ? 0 : v * 0.9;
    }
    const raw = {
      sampleRate: sr,
      length: len,
      duration: len / sr,
      numberOfChannels: 2,
      getChannelData: (ch: number) => (ch === 0 ? left : right),
    } as unknown as AudioBuffer;
    const ctx = {
      createBuffer: (channels: number, length: number, sampleRate: number) => {
        const data = Array.from({ length: channels }, () => new Float32Array(length));
        return {
          sampleRate,
          length,
          duration: length / sampleRate,
          numberOfChannels: channels,
          getChannelData: (ch: number) => data[ch],
        };
      },
    } as unknown as AudioContext;

    const looped = buildSeamlessLoopBuffer(ctx, raw);
    expect(looped.length).toBeGreaterThan(sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = looped.getChannelData(ch);
      // Wrap from last sample back to sample 0 must be continuous (<= normal adjacent step delta)
      const wrapJump = Math.abs(d[d.length - 1] - d[0]);
      expect(wrapJump).toBeLessThan(0.01);
    }
  });
});
