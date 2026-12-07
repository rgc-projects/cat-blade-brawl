export type LaserSynthStyle = 'laser_classic' | 'laser_cyber' | 'neon_beam' | 'crystal_beam';

export const DEFAULT_LASER_STYLE: LaserSynthStyle = 'laser_classic';
export const LASER_SAMPLE_RATE = 24_000;
export const LASER_IGNITION_FRAMES = 2_112;
export const LASER_LOOP_FRAMES = 38_400;
export const LASER_RELEASE_SECONDS = 0.11;

const TAU = 2 * Math.PI;

interface WarmBeamSpec {
  readonly kind: 'warm_laser';
  readonly f0: number;
  readonly fmod: number;
  readonly fmIdx: number;
  readonly amDepth: number;
  readonly igStartHz: number;
  readonly lpHz: number;
  readonly airGain: number;
}

type Resonance = readonly [
  centerHz: number, widthHz: number, partials: number, weight: number, width: number,
];

interface ShimmerBeamSpec {
  readonly kind: 'shimmer';
  readonly resonances: readonly Resonance[];
  readonly ignition: readonly [fromHz: number, toHz: number, edge: number];
}

const BEAM_SPECS: Record<LaserSynthStyle, WarmBeamSpec | ShimmerBeamSpec> = {
  laser_classic: {
    kind: 'warm_laser',
    f0: 94,
    fmod: 35.5,
    fmIdx: 0.22,
    amDepth: 0.065,
    igStartHz: 2750,
    lpHz: 1400,
    airGain: 0.045,
  },
  laser_cyber: {
    kind: 'warm_laser',
    f0: 114,
    fmod: 39,
    fmIdx: 0.24,
    amDepth: 0.06,
    igStartHz: 3100,
    lpHz: 1850,
    airGain: 0.075,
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

function circularOnePoleLp(src: Float64Array, fc: number): Float64Array {
  const n = src.length;
  const a = Math.exp(-TAU * fc / LASER_SAMPLE_RATE);
  const b = 1 - a;
  let s = 0;
  // Pre-warm from tail so filter state is mathematically continuous across wrap.
  const pre = Math.min(n, 2048);
  for (let i = n - pre; i < n; i++) s = b * src[i] + a * s;
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    s = b * src[i] + a * s;
    out[i] = s;
  }
  return out;
}

function renderWarmLaser(spec: WarmBeamSpec): readonly [Float32Array, Float32Array] {
  const frames = LASER_LOOP_FRAMES;
  const ignFrames = LASER_IGNITION_FRAMES;
  // Exact integer cycles per loop guarantee click-free infinite looping.
  const c0 = Math.round(spec.f0 * frames / LASER_SAMPLE_RATE);
  const cm = Math.round(spec.fmod * frames / LASER_SAMPLE_RATE);
  const f0Exact = c0 * LASER_SAMPLE_RATE / frames;
  const fmExact = cm * LASER_SAMPLE_RATE / frames;

  const midRaw = new Float64Array(frames);
  const sideRaw = new Float64Array(frames);
  const sheenM = new Float64Array(frames);
  const sheenS = new Float64Array(frames);
  const sheenHz = [960, 1145, 1380, 1690];
  const sheenCycles = sheenHz.map((hz) => Math.round(hz * frames / LASER_SAMPLE_RATE));

  let sheenEnergy = 0;
  let sheenSideEnergy = 0;

  for (let i = 0; i < frames; i++) {
    const u = i / frames;
    const phC = TAU * c0 * u;
    const phM = TAU * cm * u;
    const phDrift = TAU * 2 * u;
    const modSin = Math.sin(phM + 0.2 * Math.sin(phDrift));
    const modCos = Math.cos(phM + 0.5);

    const fmCore = Math.sin(phC + spec.fmIdx * modSin);
    const odd3 = 0.21 * Math.sin(3 * phC + 0.45 * spec.fmIdx * Math.sin(phM + 1.0));
    const warm2 = 0.105 * Math.sin(2 * phC + 0.15);
    const odd5 = 0.058 * Math.sin(5 * phC + 0.35 * spec.fmIdx * Math.sin(phM + 2.1));

    const amEnv = 1 + spec.amDepth * Math.sin(phM);
    midRaw[i] = (fmCore + odd3 + warm2 + odd5) * amEnv;
    sideRaw[i] = (0.16 * odd3 + 0.24 * odd5) * modCos;

    if (spec.airGain > 0) {
      let sm = 0;
      let ss = 0;
      let w = 1;
      for (let k = 0; k < sheenCycles.length; k++) {
        const pk = TAU * sheenCycles[k] * u + k * 1.618;
        const wk = w * (1 + 0.18 * Math.sin(phM + k));
        sm += wk * Math.sin(pk + 0.15 * Math.sin(phM));
        ss += wk * 0.45 * Math.cos(pk);
        w *= 0.7;
      }
      sheenM[i] = sm;
      sheenS[i] = ss;
      sheenEnergy += sm * sm;
      sheenSideEnergy += ss * ss;
    }
  }

  if (spec.airGain > 0) {
    const invM = spec.airGain / Math.sqrt(sheenEnergy / frames + 1e-12);
    const invS = (spec.airGain * 0.65) / Math.sqrt(sheenSideEnergy / frames + 1e-12);
    for (let i = 0; i < frames; i++) {
      midRaw[i] = Math.tanh((midRaw[i] + sheenM[i] * invM) * 0.96);
      sideRaw[i] += sheenS[i] * invS;
    }
  } else {
    for (let i = 0; i < frames; i++) midRaw[i] = Math.tanh(midRaw[i] * 0.96);
  }

  const midLp = circularOnePoleLp(midRaw, spec.lpHz);
  const sideLp = circularOnePoleLp(sideRaw, spec.lpHz);

  let energy = 0;
  for (let i = 0; i < frames; i++) energy += midLp[i] * midLp[i];
  const scale = 0.20 / Math.sqrt(energy / frames + 1e-12);

  const left = new Float32Array(ignFrames + frames);
  const right = new Float32Array(ignFrames + frames);
  for (let i = 0; i < frames; i++) {
    left[ignFrames + i] = (midLp[i] + sideLp[i]) * scale;
    right[ignFrames + i] = (midLp[i] - sideLp[i]) * scale;
  }

  // Crisp 80ms downward dispersive laser ignition ("喀滋-哔呜!") blending seamlessly
  // into the unaltered last 120 frames of the loop lead-in.
  const activeIgnEnd = (ignFrames - 128) / LASER_SAMPLE_RATE; // ~0.0827s
  let phSw = 0;
  // Deterministic Mulberry32 PRNG for clean, repeatable resonant ignition spark.
  let seed = 0x5f3759df;
  const nextRand = (): number => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
  };
  let bx1 = 0;
  let bx2 = 0;
  let by1 = 0;
  let by2 = 0;

  for (let i = 0; i < ignFrames; i++) {
    const time = i / LASER_SAMPLE_RATE;
    const leadIdx = frames + i;
    if (i === 0) {
      left[0] = 0;
      right[0] = 0;
      continue;
    }
    const fSweep = f0Exact + (spec.igStartHz - f0Exact) * Math.exp(-time / 0.013);
    phSw += TAU * fSweep / LASER_SAMPLE_RATE;

    // Resonant time-varying bandpass spark sweeping down with the laser discharge.
    const sparkFreq = Math.max(220, Math.min(6200, fSweep * 1.15));
    const w0 = TAU * sparkFreq / LASER_SAMPLE_RATE;
    const sw = Math.sin(w0);
    const cw = Math.cos(w0);
    const alpha = sw / 6.0; // Q = 3.0
    const a0 = 1 + alpha;
    const sparkEnv =
      Math.min(1, time / 0.002) *
      Math.exp(-time / 0.015) *
      Math.max(0, 1 - time / activeIgnEnd) ** 2;
    const xi = nextRand() * sparkEnv;
    const spark = (alpha * xi - alpha * bx2 + 2 * cw * by1 - (1 - alpha) * by2) / a0;
    bx2 = bx1;
    bx1 = xi;
    by2 = by1;
    by1 = spark;

    const fadeEnd = Math.max(0, 1 - time / activeIgnEnd);
    const whipEnv = Math.min(1, time / 0.0025) * Math.exp(-time / 0.022) * (fadeEnd * fadeEnd);
    const whip =
      whipEnv *
      (0.58 * Math.sin(phSw + 0.22 * Math.sin(TAU * fmExact * time)) +
        0.25 * Math.sin(2 * phSw + 0.3) +
        0.12 * Math.sin(3 * phSw));

    const ign = fadeEnd > 0 ? Math.tanh((spark * 0.65 + whip * 0.95) * 1.12) * 0.62 * Math.min(1, fadeEnd * 5) : 0;
    const bloomU = Math.max(0, Math.min(1, (time - 0.016) / (activeIgnEnd - 0.016)));
    const bloom = Math.sin(0.5 * Math.PI * bloomU) ** 2;

    left[i] = left[leadIdx] * bloom + ign;
    right[i] = right[leadIdx] * bloom + ign;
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
  return spec.kind === 'warm_laser' ? renderWarmLaser(spec) : renderShimmerLaser(spec);
}
