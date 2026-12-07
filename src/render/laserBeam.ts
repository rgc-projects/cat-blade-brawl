export type LaserSynthStyle = 'laser_classic' | 'laser_cyber' | 'neon_beam' | 'crystal_beam';

export const DEFAULT_LASER_STYLE: LaserSynthStyle = 'laser_classic';
export const LASER_SAMPLE_RATE = 24_000;
export const LASER_IGNITION_FRAMES = 4_800;
export const LASER_LOOP_FRAMES = 38_400;
export const LASER_RELEASE_SECONDS = 0.11;

const TAU = 2 * Math.PI;

interface PulseCannonSpec {
  readonly kind: 'pulse_cannon';
  readonly f0: number;
  readonly glassHz: number;
  readonly pulseCycles: number;
  readonly oct2W: number;
  readonly harm3W: number;
  readonly glassW: number;
  readonly shimmerW: number;
  readonly airW: number;
}

type Resonance = readonly [
  centerHz: number, widthHz: number, partials: number, weight: number, width: number,
];

interface ShimmerBeamSpec {
  readonly kind: 'shimmer';
  readonly resonances: readonly Resonance[];
  readonly ignition: readonly [fromHz: number, toHz: number, edge: number];
}

const BEAM_SPECS: Record<LaserSynthStyle, PulseCannonSpec | ShimmerBeamSpec> = {
  laser_classic: {
    kind: 'pulse_cannon',
    f0: 65.625,
    glassHz: 918.75,
    pulseCycles: 7,
    oct2W: 0.055,
    harm3W: 0.048,
    glassW: 0.032,
    shimmerW: 0.016,
    airW: 0.025,
  },
  laser_cyber: {
    kind: 'pulse_cannon',
    f0: 75,
    glassHz: 1050,
    pulseCycles: 8,
    oct2W: 0.08,
    harm3W: 0.06,
    glassW: 0.038,
    shimmerW: 0.021,
    airW: 0.032,
  },
  neon_beam: {
    kind: 'shimmer',
    resonances: [
      [731, 49, 13, 0.58, 0.02],
      [1115, 91, 19, 1.00, 0.06],
      [1693, 126, 19, 0.75, 0.18],
      [2461, 206, 23, 0.46, 0.32],
      [3517, 279, 17, 0.20, 0.41],
    ],
    ignition: [510, 1140, 0.42],
  },
  crystal_beam: {
    kind: 'shimmer',
    resonances: [
      [833, 33, 11, 0.68, 0.04],
      [1331, 57, 15, 0.76, 0.07],
      [2047, 93, 19, 1.00, 0.16],
      [2891, 147, 19, 0.54, 0.31],
      [4283, 210, 17, 0.22, 0.41],
    ],
    ignition: [820, 1490, 0.61],
  },
};

function createPrng(initialSeed: number): () => number {
  let seed = initialSeed | 0;
  return (): number => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
  };
}

/** Circular pre-warmed TPT SVF bandpass for smooth, bell-free ionized plasma air. */
function circularSvfBandpass(src: Float64Array, fc: number, q: number): Float64Array {
  const n = src.length;
  const k = 1 / q;
  const g = Math.tan(Math.PI * Math.min(0.45, Math.max(0.002, fc / LASER_SAMPLE_RATE)));
  const a1 = 1 / (1 + g * (g + k));
  const a2 = g * a1;
  const a3 = g * a2;
  let ic1 = 0;
  let ic2 = 0;
  const pre = Math.min(n, 2048);
  for (let i = n - pre; i < n; i++) {
    const v3 = src[i] - ic2;
    const v1 = a1 * ic1 + a2 * v3;
    const v2 = ic2 + a2 * ic1 + a3 * v3;
    ic1 = 2 * v1 - ic1;
    ic2 = 2 * v2 - ic2;
  }
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const v3 = src[i] - ic2;
    const v1 = a1 * ic1 + a2 * v3;
    const v2 = ic2 + a2 * ic1 + a3 * v3;
    ic1 = 2 * v1 - ic1;
    ic2 = 2 * v2 - ic2;
    out[i] = v1;
  }
  return out;
}

/** Time-varying rising SVF bandpass for the airy sci-fi turbine charge opening. */
function risingChargeAir(
  src: Float64Array,
  fStart: number,
  fEnd: number,
  q: number,
): Float64Array {
  const n = src.length;
  const k = 1 / q;
  let ic1 = 0;
  let ic2 = 0;
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / LASER_SAMPLE_RATE;
    if (t > 0.118) break;
    const uc = Math.min(1, t / 0.112);
    const fc = fStart + (fEnd - fStart) * uc ** 1.15;
    const g = Math.tan(Math.PI * Math.min(0.45, fc / LASER_SAMPLE_RATE));
    const a1 = 1 / (1 + g * (g + k));
    const a2 = g * a1;
    const a3 = g * a2;
    const v3 = src[i] - ic2;
    const v1 = a1 * ic1 + a2 * v3;
    const v2 = ic2 + a2 * ic1 + a3 * v3;
    ic1 = 2 * v1 - ic1;
    ic2 = 2 * v2 - ic2;
    out[i] = v1;
  }
  return out;
}

/**
 * Bell-free Hi-Fi Pulse Energy Cannon synthesizer (A-weighted perceptual match to BV1cL41137NL):
 * 1. Deep, silky, organically breathing 65.6 Hz reactor core + warm 196 Hz 3rd harmonic (~50% perceived loudness)
 * 2. Pure steady glassy 918.75 Hz high-tech resonance + sub sidebands (~13% perceived loudness, zero 1.5–3.5 kHz screech)
 * 3. Smooth, non-percussive 4.5–9.5 kHz ionized plasma air + blurred harmonic sheen (~26% perceived loudness, zero ringing bells)
 * 4. Authentic 200ms ignition: 112ms rising airy turbine charge (0% bass) -> 6ms vacuum dip -> clean heavy cannon discharge
 */
function renderPulseCannon(spec: PulseCannonSpec): readonly [Float32Array, Float32Array] {
  const frames = LASER_LOOP_FRAMES;
  const ignFrames = LASER_IGNITION_FRAMES;

  // Exact integer cycles per loop guarantee click-free infinite looping.
  const c0 = Math.round((spec.f0 * frames) / LASER_SAMPLE_RATE);
  const cGlass = Math.round((spec.glassHz * frames) / LASER_SAMPLE_RATE);

  const subM = new Float64Array(frames);
  const subS = new Float64Array(frames);
  const glassM = new Float64Array(frames);
  const glassS = new Float64Array(frames);
  const sin0 = new Float64Array(frames);
  const cos0 = new Float64Array(frames);

  for (let i = 0; i < frames; i++) {
    const u = i / frames;
    const phDrift1 = TAU * 2 * u;
    const phDrift2 = TAU * 3 * u;
    const phP = TAU * spec.pulseCycles * u;

    // Layer 1: Deep, silky, organically breathing 65.6 Hz reactor core
    const wobble =
      0.28 * Math.sin(phDrift1) + 0.16 * Math.sin(phDrift2 + 0.8) + 0.08 * Math.sin(phP);
    const ph0 = TAU * c0 * u + wobble;
    const s0 = Math.sin(ph0);
    const c0v = Math.cos(ph0);
    sin0[i] = s0;
    cos0[i] = c0v;

    const subEnv = 1 + 0.052 * Math.sin(phDrift1 + 0.3) + 0.03 * Math.sin(phP - 0.6);
    subM[i] =
      subEnv *
      (0.96 * s0 +
        spec.oct2W * Math.sin(2 * ph0 + 0.2) +
        spec.harm3W * Math.sin(3 * ph0 + 0.5));
    subS[i] = 0.35 * spec.harm3W * Math.sin(3 * ph0) * Math.sin(phDrift2);

    // Layer 2: Pure steady glassy 918.75 Hz high-tech resonance + f0 sidebands
    const phG = TAU * cGlass * u;
    const gEnv = 0.85 + 0.16 * Math.sin(phDrift1 + 1.1) + 0.1 * Math.sin(phP);
    glassM[i] =
      spec.glassW *
      gEnv *
      (0.82 * Math.sin(phG + 0.1 * s0) +
        0.18 * Math.sin(phG - ph0 + 0.4) +
        0.14 * Math.sin(phG - 2 * ph0 + 0.9));
    glassS[i] = spec.glassW * 0.42 * gEnv * Math.cos(phG + 0.1 * s0) * Math.sin(phDrift2 + 0.4);
  }

  // Layer 3A: Smooth, bell-free 4.6 / 6.7 / 8.9 kHz ionized plasma air breath
  const rng = createPrng(0x41137f09);
  const nl = new Float64Array(frames);
  const nr = new Float64Array(frames);
  for (let i = 0; i < frames; i++) {
    nl[i] = rng();
    nr[i] = rng();
  }
  const air1M = circularSvfBandpass(nl, 4600, 1.8);
  const air2M = circularSvfBandpass(nl, 6700, 1.8);
  const air3M = circularSvfBandpass(nl, 8900, 2.0);
  const air1S = circularSvfBandpass(nr, 4850, 1.8);
  const air2S = circularSvfBandpass(nr, 7050, 1.8);
  const air3S = circularSvfBandpass(nr, 9200, 2.0);

  const airM = new Float64Array(frames);
  const airS = new Float64Array(frames);
  let airEM = 0;
  let airES = 0;
  for (let i = 0; i < frames; i++) {
    const u = i / frames;
    const mod = 0.78 + 0.28 * Math.sin(TAU * spec.pulseCycles * u) + 0.1 * Math.sin(TAU * 3 * u);
    const am = (0.55 * air1M[i] + 0.72 * air2M[i] + 0.62 * air3M[i]) * mod;
    const as = (0.55 * air1S[i] + 0.72 * air2S[i] + 0.62 * air3S[i]) * mod;
    airM[i] = am;
    airS[i] = as;
    airEM += am * am;
    airES += as * as;
  }
  const airScaleM = spec.airW / Math.sqrt(airEM / frames + 1e-12);
  const airScaleS = (spec.airW * 0.85) / Math.sqrt(airES / frames + 1e-12);

  // Layer 3B: Ultra-soft blurred ion shimmer (dense detuned partials via trig recurrence, zero bell pings!)
  const shM = new Float64Array(frames);
  const shS = new Float64Array(frames);
  const shBands: readonly (readonly [number, number, number])[] = [
    [4610, 280, 0.72],
    [6700, 380, 1.0],
    [8880, 420, 0.76],
  ];
  for (let bIdx = 0; bIdx < shBands.length; bIdx++) {
    const [chz, bw, w] = shBands[bIdx];
    for (let p = 0; p < 7; p++) {
      const pos = (2 * p) / 6 - 1;
      const cyc = Math.round(((chz + bw * pos) * frames) / LASER_SAMPLE_RATE);
      const step = (TAU * cyc) / frames;
      const phInit = bIdx * 2.1 + p * 1.73;
      const amp = w * Math.exp(-1.2 * pos * pos);
      const sideAmp = amp * 0.65 * Math.sin(p * 2.4 + bIdx);

      const cosStep = Math.cos(step);
      const sinStep = Math.sin(step);
      let cos = Math.cos(phInit);
      let sin = Math.sin(phInit);

      const fmOff = p * 0.9;
      const fmCos = 0.24 * Math.cos(fmOff);
      const fmSin = 0.24 * Math.sin(fmOff);

      for (let i = 0; i < frames; i++) {
        const fm = sin0[i] * fmCos + cos0[i] * fmSin;
        const cFm = 1 - 0.5 * fm * fm;
        shM[i] += amp * (sin * cFm + cos * fm);
        shS[i] += sideAmp * (cos * cFm - sin * fm);
        const nextCos = cos * cosStep - sin * sinStep;
        sin = sin * cosStep + cos * sinStep;
        cos = nextCos;
      }
    }
  }
  let shEM = 0;
  let shES = 0;
  for (let i = 0; i < frames; i++) {
    const mod = 0.75 + 0.3 * Math.sin((TAU * spec.pulseCycles * i) / frames + 0.4);
    shM[i] *= mod;
    shS[i] *= mod;
    shEM += shM[i] * shM[i];
    shES += shS[i] * shS[i];
  }
  const shScaleM = spec.shimmerW / Math.sqrt(shEM / frames + 1e-12);
  const shScaleS = (spec.shimmerW * 0.8) / Math.sqrt(shES / frames + 1e-12);

  const midRaw = new Float64Array(frames);
  const sideRaw = new Float64Array(frames);
  let energy = 0;
  for (let i = 0; i < frames; i++) {
    const m = subM[i] + glassM[i] + airM[i] * airScaleM + shM[i] * shScaleM;
    const s = subS[i] + glassS[i] + airS[i] * airScaleS + shS[i] * shScaleS;
    midRaw[i] = m;
    sideRaw[i] = s;
    energy += m * m;
  }
  const scale = 0.22 / Math.sqrt(energy / frames + 1e-12);

  const left = new Float32Array(ignFrames + frames);
  const right = new Float32Array(ignFrames + frames);
  for (let i = 0; i < frames; i++) {
    left[ignFrames + i] = Math.tanh((midRaw[i] + sideRaw[i]) * scale * 1.04) / 1.04;
    right[ignFrames + i] = Math.tanh((midRaw[i] - sideRaw[i]) * scale * 1.04) / 1.04;
  }

  // Authentic 200ms Pulse Cannon ignition:
  // 0–112ms rising airy turbine charge (0% bass) -> 6ms clean vacuum dip -> 120–194ms cannon blast -> unaltered loop lead-in!
  const activeEnd = ignFrames - 128;
  const activeEndSec = activeEnd / LASER_SAMPLE_RATE;
  const rngIg = createPrng(0x7331b001);
  const chNL = new Float64Array(activeEnd);
  const chNR = new Float64Array(activeEnd);
  for (let i = 0; i < activeEnd; i++) {
    chNL[i] = rngIg();
    chNR[i] = rngIg();
  }
  const c1M = risingChargeAir(chNL, 1500, 2400, 2.8);
  const c2M = risingChargeAir(chNL, 3200, 4600, 2.4);
  const c3M = risingChargeAir(chNL, 5600, 8200, 2.2);
  const c1S = risingChargeAir(chNR, 1620, 2550, 2.8);
  const c2S = risingChargeAir(chNR, 3400, 4850, 2.4);
  const c3S = risingChargeAir(chNR, 5900, 8500, 2.2);

  const cAirM = new Float64Array(activeEnd);
  const cAirS = new Float64Array(activeEnd);
  const normEnd = Math.min(activeEnd, Math.floor(0.11 * LASER_SAMPLE_RATE));
  let cEM = 0;
  let cES = 0;
  for (let i = 0; i < activeEnd; i++) {
    const m = 0.55 * c1M[i] + 0.85 * c2M[i] + c3M[i];
    const s = 0.55 * c1S[i] + 0.85 * c2S[i] + c3S[i];
    cAirM[i] = m;
    cAirS[i] = s;
    if (i < normEnd) {
      cEM += m * m;
      cES += s * s;
    }
  }
  const invCM = 1 / Math.sqrt(cEM / Math.max(1, normEnd) + 1e-12);
  const invCS = 1 / Math.sqrt(cES / Math.max(1, normEnd) + 1e-12);

  let phT1 = 0;
  let phT2 = 0;
  let phSub = 0;
  let phGIg = 0;

  for (let i = 0; i < ignFrames; i++) {
    if (i === 0) {
      left[0] = 0;
      right[0] = 0;
      continue;
    }
    const t = i / LASER_SAMPLE_RATE;
    const leadIdx = frames + i;
    const fadeEnd = Math.max(0, 1 - i / activeEnd);
    let ignM = 0;
    let ignS = 0;

    if (i < activeEnd) {
      if (t < 0.114) {
        const uc = t / 0.112;
        const envC =
          Math.min(1, t / 0.012) *
          (0.45 + 0.55 * uc) *
          Math.max(0, 1 - Math.max(0, t - 0.104) / 0.01);
        phT1 += (TAU * (1450 + 750 * uc)) / LASER_SAMPLE_RATE;
        phT2 += (TAU * (3400 + 1300 * uc)) / LASER_SAMPLE_RATE;
        const toneHint = 0.22 * Math.sin(phT1) + 0.25 * Math.sin(phT2);
        ignM = (cAirM[i] * invCM * 0.085 + toneHint * 0.022) * envC;
        ignS = cAirS[i] * invCS * 0.048 * envC;
      } else if (t >= 0.12) {
        const td = t - 0.12;
        phSub += (TAU * (spec.f0 + 108 * Math.exp(-td / 0.014))) / LASER_SAMPLE_RATE;
        const subE = Math.min(1, td / 0.005) * Math.exp(-td / 0.032) * (fadeEnd * fadeEnd);
        const subHit =
          0.42 * subE * (Math.sin(phSub) + 0.22 * Math.sin(2 * phSub) + 0.1 * Math.sin(3 * phSub));

        phGIg += (TAU * spec.glassHz) / LASER_SAMPLE_RATE;
        const gHit =
          0.032 * Math.min(1, td / 0.004) * Math.exp(-td / 0.028) * fadeEnd * Math.sin(phGIg);
        const tail = Math.min(1, fadeEnd * 5);
        ignM = (subHit + gHit) * tail;
      }
    }

    const bloomU = Math.max(0, Math.min(1, (t - 0.12) / (activeEndSec - 0.12)));
    const bloom = Math.sin(0.5 * Math.PI * bloomU) ** 2;
    left[i] = left[leadIdx] * bloom + ignM + ignS;
    right[i] = right[leadIdx] * bloom + ignM - ignS;
  }

  return [left, right];
}

function addResonance(mid: Float32Array, side: Float32Array, resonance: Resonance): void {
  const [centerHz, widthHz, partials, weight, width] = resonance;
  for (let partial = 0; partial < partials; partial++) {
    const position = (2 * partial) / (partials - 1) - 1;
    const hz = centerHz + widthHz * (position + 0.022 * Math.sin(partial * 2.7));
    const step = (TAU * Math.round((hz * LASER_LOOP_FRAMES) / LASER_SAMPLE_RATE)) / LASER_LOOP_FRAMES;
    const phase = (Math.PI * partial * (partial + 1)) / partials + centerHz;
    const level = (weight * Math.exp(-1.7 * position * position)) / Math.sqrt(partials);
    const stereo = width * Math.sin(partial * 2.39996) * level;
    const cosStep = Math.cos(step);
    const sinStep = Math.sin(step);
    let cos = Math.cos(phase);
    let sin = Math.sin(phase);
    for (let frame = 0; frame < mid.length; frame++) {
      mid[frame] += level * sin;
      side[frame] += stereo * cos;
      const nextCos = cos * cosStep - sin * sinStep;
      sin = sin * cosStep + cos * sinStep;
      cos = nextCos;
    }
  }
}

function renderShimmerLaser(spec: ShimmerBeamSpec): readonly [Float32Array, Float32Array] {
  const frames = LASER_LOOP_FRAMES;
  const mid = new Float32Array(frames);
  const side = new Float32Array(frames);
  for (const resonance of spec.resonances) addResonance(mid, side, resonance);

  const radius = 240;
  const windowSize = radius * 2 + 1;
  let energy = 0;
  for (let offset = -radius; offset <= radius; offset++) {
    energy += mid[(frames + offset) % frames] ** 2;
  }
  const left = new Float32Array(LASER_IGNITION_FRAMES + frames);
  const right = new Float32Array(left.length);
  for (let frame = 0; frame < frames; frame++) {
    const gain = 0.16 / Math.max(0.32, Math.sqrt(energy / windowSize));
    const index = LASER_IGNITION_FRAMES + frame;
    left[index] = (mid[frame] + side[frame]) * gain;
    right[index] = (mid[frame] - side[frame]) * gain;
    const leaving = (frame + frames - radius) % frames;
    const entering = (frame + radius + 1) % frames;
    energy += mid[entering] ** 2 - mid[leaving] ** 2;
  }

  const [startHz, endHz, edge] = spec.ignition;
  let phase = 0;
  for (let frame = 0; frame < LASER_IGNITION_FRAMES; frame++) {
    const time = frame / LASER_SAMPLE_RATE;
    const focus = 1 - Math.exp(-time / 0.011);
    phase += (TAU * (startHz + (endHz - startHz) * focus)) / LASER_SAMPLE_RATE;
    const strike =
      Math.min(1, time / 0.0025) *
      Math.exp(-time / 0.015) *
      Math.max(0, 1 - time / 0.063) ** 2;
    const flash =
      strike *
      (0.33 * Math.sin(phase) +
        0.22 * Math.sin(1.94 * phase) +
        edge * 0.32 * Math.sin(3.12 * phase) +
        edge * 0.15 * Math.sin(4.47 * phase));
    const bloom = Math.sin((Math.PI / 2) * Math.min(1, time / 0.029)) ** 2;
    const leadIn = frames + frame;
    left[frame] = left[leadIn] * bloom + flash;
    right[frame] = right[leadIn] * bloom + flash;
  }
  return [left, right];
}

/** Render a short ignition followed by a sample-aligned stereo sustain loop. */
export function renderLaserBeam(style: LaserSynthStyle): readonly [Float32Array, Float32Array] {
  const spec = BEAM_SPECS[style];
  return spec.kind === 'pulse_cannon' ? renderPulseCannon(spec) : renderShimmerLaser(spec);
}

/**
 * Rebuilds any browser-decoded MP3 AudioBuffer into a bit-exact seamless loop in RAM:
 * - Strips MP3 LAME encoder priming/padding on both ends (eliminating Chrome/WebKit ~25ms wrap clicks)
 * - Equal-power crossfades the tail onto the head so `dst[loopLen - 1] -> dst[0]` are two consecutive
 *   original samples (`0.000` discontinuity on every loop wrap across all browsers)
 */
export function buildSeamlessLoopBuffer(ctx: AudioContext, raw: AudioBuffer): AudioBuffer {
  const sr = raw.sampleRate || 44100;
  const total = raw.length;
  const trim = Math.min(Math.floor(sr * 0.065), Math.floor(total * 0.14));
  const usable = total - trim * 2;
  if (usable < Math.floor(sr * 0.3) || typeof ctx.createBuffer !== 'function') return raw;
  const xfade = Math.min(Math.floor(sr * 0.2), Math.floor(usable * 0.28));
  const loopLen = usable - xfade;
  const channels = Math.max(1, raw.numberOfChannels);
  const out = ctx.createBuffer(channels, loopLen, sr);
  for (let ch = 0; ch < channels; ch++) {
    const src = raw.getChannelData(ch);
    const dst = out.getChannelData(ch);
    for (let i = 0; i < loopLen; i++) {
      dst[i] = src[trim + i];
    }
    for (let i = 0; i < xfade; i++) {
      const a = (i / xfade) * (Math.PI * 0.5);
      dst[i] = dst[i] * Math.sin(a) + src[trim + loopLen + i] * Math.cos(a);
    }
  }
  return out;
}
