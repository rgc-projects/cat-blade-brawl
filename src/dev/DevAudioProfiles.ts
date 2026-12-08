/**
 * 🎛️ 开发实验室专属：A / B / C / D 四版音效 + ★ 我的混搭 实时对比引擎（DEV ONLY，正式包 0 字节！）
 *
 * - A · legacy_remote   ：远端 V1.38 (397ac59) 原版纯 Web Audio 合成
 * - B · cc0_raw         ：开源 CC0 实录素材（Kenney + OpenGameArt，src/dev/audio/cc0/，不进 dist/）
 * - C · mid_stylized    ：中间版 V1.42 赛博二次元离线母带 MP3（src/dev/audio/stylized/，不进 dist/）
 * - D · current_refined ：当前新版 V1.43 纯净合成 + 6 武防拥挤 + 4 武器精修 + 4 Boss 定制
 * - ★ · custom_mix      ：按单条音效逐一选定的「我的混搭」实时实战方案（自动持久化到 localStorage）
 */

import { HitMaterialKind, SoundEvent } from '@core/GameEngine';
import {
  ArcZapClipMode,
  BossVoiceKind,
  buildSeamlessLoopBuffer,
  DEFAULT_MUTED_PROD_SOUND_EVENTS,
  LaserSynthStyle,
  SoundEngine,
} from '@render/SoundEngine';

export const ARC_ZAP_CLIP_MODES: readonly { id: ArcZapClipMode; label: string; desc: string }[] = [
  { id: 'only_a', label: '⚡ 仅 A 轨（单音效）', desc: '锁定只播第 1 个电弧实录（arc_zap_a / cc0_arc_a / arc_crackle_a）' },
  { id: 'only_b', label: '★ 仅 B 轨（正式默认）', desc: 'V1.48 正式默认：锁定只播第 2 个电弧实录（arc_zap_b / cc0_arc_b / arc_crackle_b），彻底消除双轨交替感' },
  { id: 'alternate', label: '🔁 A/B 交替（旧版）', desc: '旧版双轨轮流交替播放（arc_zap_a ↔ arc_zap_b）' },
];

export const LASER_BEAM_STYLES: readonly { id: LaserSynthStyle; label: string; desc: string }[] = [
  { id: 'laser_classic', label: '⚡ 脉冲能量炮·合成', desc: '纯代码 A计权脉冲炮合成（离线兜底轨）：空气涡轮充能 + 65.6Hz 呼吸反应堆 + 919Hz 晶振' },
  { id: 'laser_cyber', label: '✦ 脉冲光束·高亮合成', desc: '同款纯代码高亮脉冲炮，基频 75Hz + 1.05kHz 晶振' },
  { id: 'neon_beam', label: '◇ 霓虹共振流', desc: '高频共振峰群光束，偏轻透空灵质感' },
];

export type AuditionBaseVersionId =
  | 'legacy_remote'
  | 'cc0_raw'
  | 'mid_stylized'
  | 'current_refined'
  | 'v144_default'
  | 'material_impact';
export type LabAudioVersionId = AuditionBaseVersionId | 'custom_mix';
export type AuditionTargetKey = SoundEvent | 'boss_warning' | 'ui_click';

export interface PerSoundLiveDsp {
  gain: number; // 0 ~ 2.0 (1.0 = 100%)
  pitch: number; // 0.6 ~ 1.6 (1.0 = 原调)
  lowpassHz: number; // 800 ~ 16000 (16000 = 全频直通)
  cooldownMs: number; // 0 = 默认节流，>0 = 强制最小触发间隔 ms
  muted: boolean;
}

export interface AudioLabSnapshot {
  id: string;
  name: string;
  createdAt: string;
  activeVersion: LabAudioVersionId;
  picks: Record<string, AuditionBaseVersionId>;
  dsp: Record<string, PerSoundLiveDsp>;
}

export const DEFAULT_SOUND_DSP: Readonly<PerSoundLiveDsp> = {
  gain: 1,
  pitch: 1,
  lowpassHz: 16000,
  cooldownMs: 0,
  muted: false,
};

export interface LabAudioVersionMeta {
  id: LabAudioVersionId;
  shortTag: string;
  shortLabel: string;
  name: string;
  desc: string;
  accent: string;
  cssCls: string;
  isDefaultProd?: boolean;
}

/**
 * 可无限扩展的多版本音源注册表（未来新增 G / H / I 版本仅需在此追加 1 项 + 路由分支，UI 自动适配无需改布局）
 */
export const LAB_BASE_VERSIONS: readonly (LabAudioVersionMeta & { id: AuditionBaseVersionId })[] = [
  {
    id: 'v144_default',
    shortTag: 'E',
    shortLabel: 'E默认★',
    name: 'E · V1.44 正式默认',
    desc: '你的 28 条定稿方案 + 霓虹贯流激光 + 机械弩箭发射 + CC0 电弧 + 12 项底噪关闭',
    accent: '#22d3ee',
    cssCls: 'v-e',
    isDefaultProd: true,
  },
  {
    id: 'material_impact',
    shortTag: 'F',
    shortLabel: 'F分材质',
    name: 'F · 分材质打击实验',
    desc: '基于 E 默认方案，按武器材质分流打击音效（刃切/弹丸/电浆/重击），方便 A/B 对比',
    accent: '#fb7185',
    cssCls: 'v-f',
  },
  {
    id: 'current_refined',
    shortTag: 'D',
    shortLabel: 'D V1.43',
    name: 'D · 精修 V1.43',
    desc: 'V1.43 纯净合成全开（含旧激光/旧弩箭/4 Boss 定制警报/轻背景打击）',
    accent: '#38bdf8',
    cssCls: 'v-d',
  },
  {
    id: 'cc0_raw',
    shortTag: 'B',
    shortLabel: 'B开源',
    name: 'B · 开源 CC0',
    desc: 'Kenney + OpenGameArt 开源 CC0 实录素材（40 条 -14 LUFS 响度对齐）',
    accent: '#f59e0b',
    cssCls: 'v-b',
  },
  {
    id: 'mid_stylized',
    shortTag: 'C',
    shortLabel: 'C母带',
    name: 'C · 风格母带',
    desc: 'V1.42 赛博二次元离线母带 MP3（32 条 D 小调厅堂混响）',
    accent: '#c084fc',
    cssCls: 'v-c',
  },
  {
    id: 'legacy_remote',
    shortTag: 'A',
    shortLabel: 'A旧版',
    name: 'A · 旧版 V1.38',
    desc: '远端 397ac59 原始纯合成基准',
    accent: '#94a3b8',
    cssCls: 'v-a',
  },
] as const;

export const LAB_AUDIO_VERSIONS: readonly LabAudioVersionMeta[] = [
  ...LAB_BASE_VERSIONS,
  {
    id: 'custom_mix',
    shortTag: '★',
    shortLabel: '★混搭',
    name: '★ 我的混搭',
    desc: '按你在每条音效上选定的版本/无音效/DSP 逐条实时混搭（未改条目默认跟随 E · V1.44 正式默认）',
    accent: '#34d399',
    cssCls: 'v-mix',
  },
] as const;

export const VERSION_SHORT_TAG: Record<AuditionBaseVersionId, string> = Object.fromEntries(
  LAB_BASE_VERSIONS.map((v) => [v.id, v.shortTag]),
) as Record<AuditionBaseVersionId, string>;

export const VERSION_META_BY_ID: Record<LabAudioVersionId, LabAudioVersionMeta> = Object.fromEntries(
  LAB_AUDIO_VERSIONS.map((v) => [v.id, v]),
) as Record<LabAudioVersionId, LabAudioVersionMeta>;

const VALID_BASE_IDS = new Set<string>(LAB_BASE_VERSIONS.map((v) => v.id));

export const CC0_LASER_CANDIDATES = [
  { id: 'cc0_pulse_vortex', label: '★① 脉动能量涡流(新)', desc: 'CC0 1.0 (julianmateo_ #524165)：深邃科幻脉冲能量场，零刺耳啸叫，最贴近脉冲能量炮科技感' },
  { id: 'cc0_pulse_cannon_master', label: '★② 脉冲炮复合母带(新)', desc: 'CC0 1.0 三轨复合母带 (#524165+#883509+#768431)：深邃脉动 + 晶亮光学束 + 紧致低频激光核' },
  { id: 'cc0_pulse_scanner', label: '★③ 科幻晶亮光束(新)', desc: 'CC0 1.0 (Qvantor #883509)：极其清澈高亮的未来光学激光束，手机外放穿透力极佳' },
  { id: 'cc0_pulse_tractor', label: '★④ 丝滑聚能光柱(新)', desc: 'CC0 1.0 (Qvantor #883865)：明亮丝滑持续能量牵引光束，久听不累' },
  { id: 'cc0_pulse_bass', label: '★⑤ 重低音脉冲激光(新)', desc: 'CC0 1.0 (bullsquid_ #768431)：紧致有力的低频脉冲光柱循环，打击感强' },
  { id: 'cc0_pulse_heavy', label: '★⑥ 电影级重炮光束(新)', desc: 'CC0 1.0 (marlonnnnnn #831471)：宏大厚重的科幻能量重炮光束' },
  { id: 'cc0_beam_plasma_hybrid', label: '⑦ 电浆聚焦·母带', desc: 'CC0 连续激光核 + 高压电弧微滋复合母带（1.6kHz，零沉闷低频）' },
  { id: 'cc0_beam_energy_hybrid', label: '⑧ 高能电浆炮', desc: 'CC0 能量束主干 + 真实电弧颗粒（命运追踪步枪 / 虚空辉光感）' },
  { id: 'cc0_beam_unfa', label: '⑨ FPS离子光束', desc: '知名开源游戏音效师 unfa 制作的专业 CC0 FPS 光束武器循环' },
  { id: 'cc0_beam_light', label: '⑩ 赛博光棱束', desc: 'CC0 明亮科幻光棱射线 + 轻盈电火花（80% 中高频聚焦）' },
  { id: 'cc0_beam_continuous', label: '⑪ 纯净连续激光', desc: 'CC0 Laser Beam Continuous 纯净原版（0% 低频，1.3kHz 专注滋鸣）' },
  { id: 'cc0_beam_electric_zap', label: '⑫ 高压电弧滋鸣', desc: 'CC0 Electric Zap Loop 真实高压电弧持续滋滋声（4.9kHz 颗粒感）' },
  { id: 'cc0_beam_ion_stream', label: '⑬ 离子聚能流', desc: 'CC0 温润顺滑连续离子能量流（880Hz 均衡共鸣，极稳不刺耳）' },
  { id: 'cc0_beam_ray_sharp', label: '⑭ 锐利等离子线', desc: 'CC0 游戏专用高频等离子射线循环（jobro 制作，锋利轻快）' },
] as const;

export type Cc0LaserCandidateId = (typeof CC0_LASER_CANDIDATES)[number]['id'];

const CUSTOM_MIX_STORAGE_KEY = 'cat_blade_dev_audio_mix_v3';
const CUSTOM_DSP_STORAGE_KEY = 'cat_blade_dev_audio_dsp_v2';
const SNAPSHOTS_STORAGE_KEY = 'cat_blade_dev_audio_snapshots_v1';
const CC0_LASER_PICK_KEY = 'cat_blade_dev_cc0_laser_v1';
const ARC_ZAP_MODE_KEY = 'cat_blade_dev_arc_zap_mode_v1';

const CC0_MP3_MODULES = import.meta.glob<string>('./audio/cc0/*.mp3', {
  query: '?url',
  import: 'default',
  eager: true,
});

const MID_MP3_MODULES = import.meta.glob<string>('./audio/stylized/*.mp3', {
  query: '?url',
  import: 'default',
  eager: true,
});

const DEV_MP3_URLS = new Map<string, string>();
let cc0TotalCount = 0;
let midTotalCount = 0;

for (const [path, url] of Object.entries(CC0_MP3_MODULES)) {
  const m = path.match(/\/([^/]+)\.mp3$/i);
  if (m) {
    DEV_MP3_URLS.set(m[1], url);
    cc0TotalCount += 1;
  }
}
for (const [path, url] of Object.entries(MID_MP3_MODULES)) {
  const m = path.match(/\/([^/]+)\.mp3$/i);
  if (m) {
    DEV_MP3_URLS.set(m[1], url);
    midTotalCount += 1;
  }
}

const GOLD_COMBO_RATIOS = [1, 1.122, 1.26, 1.335, 1.498, 1.682, 1.888, 2.0];

export class DevAudioComparator {
  private readonly sound: SoundEngine;
  private activeVersion: LabAudioVersionId = 'v144_default';
  private readonly customPicks = new Map<AuditionTargetKey, AuditionBaseVersionId>();
  private readonly liveDsp = new Map<AuditionTargetKey, PerSoundLiveDsp>();
  private snapshots: AudioLabSnapshot[] = [];
  private soloKey: AuditionTargetKey | null = null;
  private currentDsp: { out: AudioNode; pitch: number; gain: number; cooldownOverrideMs?: number } | null = null;
  private readonly lastAt = new Map<string, number>();
  private readonly bufCache = new Map<string, AudioBuffer>();
  private readonly pendingLoads = new Map<string, Promise<void>>();
  private goldComboStep = 0;
  private lastGoldAt = 0;
  private bossBurstIndex = 0;
  private lastBossBurstAt = 0;
  private hitRR = 0;
  private arcRR = 0;
  private arcZapClipMode: ArcZapClipMode = 'only_b';
  private selectedCc0LaserId: Cc0LaserCandidateId = 'cc0_beam_plasma_hybrid';
  private cc0LaserLoop: {
    clipId: string;
    src: AudioBufferSourceNode;
    lp: BiquadFilterNode;
    gain: GainNode;
    stopTimer: number | null;
  } | null = null;
  private cc0LaserLoopActive = false;

  constructor(sound: SoundEngine) {
    this.sound = sound;
    this.loadCustomPicks();
  }

  private loadCustomPicks(): void {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      const raw = window.localStorage.getItem(CUSTOM_MIX_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, string>;
        for (const [k, v] of Object.entries(parsed)) {
          if (VALID_BASE_IDS.has(v)) {
            this.customPicks.set(k as AuditionTargetKey, v as AuditionBaseVersionId);
          }
        }
      }
      const rawDsp = window.localStorage.getItem(CUSTOM_DSP_STORAGE_KEY);
      if (rawDsp) {
        const parsedDsp = JSON.parse(rawDsp) as Record<string, Partial<PerSoundLiveDsp>>;
        for (const [k, v] of Object.entries(parsedDsp)) {
          this.liveDsp.set(k as AuditionTargetKey, {
            gain: typeof v.gain === 'number' ? Math.max(0, Math.min(2, v.gain)) : 1,
            pitch: typeof v.pitch === 'number' ? Math.max(0.6, Math.min(1.6, v.pitch)) : 1,
            lowpassHz: typeof v.lowpassHz === 'number' ? Math.max(800, Math.min(16000, v.lowpassHz)) : 16000,
            cooldownMs: typeof v.cooldownMs === 'number' ? Math.max(0, Math.min(500, v.cooldownMs)) : 0,
            muted: Boolean(v.muted),
          });
        }
      }
      const rawSnaps = window.localStorage.getItem(SNAPSHOTS_STORAGE_KEY);
      if (rawSnaps) {
        const parsedSnaps = JSON.parse(rawSnaps) as AudioLabSnapshot[];
        if (Array.isArray(parsedSnaps)) {
          this.snapshots = parsedSnaps.slice(0, 12);
        }
      }
      const rawLaser = window.localStorage.getItem(CC0_LASER_PICK_KEY);
      if (rawLaser && CC0_LASER_CANDIDATES.some((c) => c.id === rawLaser)) {
        this.selectedCc0LaserId = rawLaser as Cc0LaserCandidateId;
      }
      const rawArcMode = window.localStorage.getItem(ARC_ZAP_MODE_KEY);
      if (rawArcMode === 'only_a' || rawArcMode === 'only_b' || rawArcMode === 'alternate') {
        this.arcZapClipMode = rawArcMode;
        this.sound.setArcZapClipMode(rawArcMode);
      }
    } catch {
      // ignore storage errors
    }
  }

  public getArcZapClipMode(): ArcZapClipMode {
    return this.arcZapClipMode;
  }

  public setArcZapClipMode(mode: ArcZapClipMode): void {
    this.arcZapClipMode = mode;
    this.sound.setArcZapClipMode(mode);
    try {
      window.localStorage?.setItem(ARC_ZAP_MODE_KEY, mode);
    } catch {
      // ignore
    }
  }

  public getSelectedCc0LaserId(): Cc0LaserCandidateId {
    return this.selectedCc0LaserId;
  }

  public setSelectedCc0LaserId(id: Cc0LaserCandidateId): void {
    if (this.selectedCc0LaserId === id) return;
    this.selectedCc0LaserId = id;
    this.warmUpDevBanks();
    try {
      window.localStorage?.setItem(CC0_LASER_PICK_KEY, id);
    } catch {
      // ignore
    }
    if (this.cc0LaserLoopActive) {
      this.stopCc0LaserLoop(true);
    }
  }

  private saveSnapshots(): void {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      window.localStorage.setItem(SNAPSHOTS_STORAGE_KEY, JSON.stringify(this.snapshots.slice(0, 12)));
    } catch {
      // ignore storage errors
    }
  }

  public listSnapshots(): readonly AudioLabSnapshot[] {
    return this.snapshots;
  }

  public saveSnapshot(name: string): AudioLabSnapshot {
    const picks: Record<string, AuditionBaseVersionId> = {};
    for (const [k, v] of this.customPicks.entries()) picks[k] = v;
    const dsp: Record<string, PerSoundLiveDsp> = {};
    for (const [k, v] of this.liveDsp.entries()) {
      if (this.isDspModified(v)) dsp[k] = { ...v };
    }
    const snap: AudioLabSnapshot = {
      id: `snap_${Date.now().toString(36)}`,
      name: name.trim() || `方案 ${this.snapshots.length + 1}`,
      createdAt: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
      activeVersion: this.activeVersion,
      picks,
      dsp,
    };
    this.snapshots.unshift(snap);
    if (this.snapshots.length > 12) this.snapshots.length = 12;
    this.saveSnapshots();
    return snap;
  }

  public loadSnapshot(id: string): AudioLabSnapshot | null {
    const snap = this.snapshots.find((s) => s.id === id);
    if (!snap) return null;
    this.customPicks.clear();
    for (const [k, v] of Object.entries(snap.picks)) {
      if (VALID_BASE_IDS.has(v)) this.customPicks.set(k as AuditionTargetKey, v);
    }
    this.liveDsp.clear();
    for (const [k, v] of Object.entries(snap.dsp)) {
      this.liveDsp.set(k as AuditionTargetKey, { ...DEFAULT_SOUND_DSP, ...v });
    }
    this.activeVersion = snap.activeVersion;
    this.soloKey = null;
    this.saveCustomPicks();
    return snap;
  }

  public deleteSnapshot(id: string): void {
    this.snapshots = this.snapshots.filter((s) => s.id !== id);
    this.saveSnapshots();
  }

  public exportPresetJson(): string {
    const picks: Record<string, AuditionBaseVersionId> = {};
    for (const [k, v] of this.customPicks.entries()) picks[k] = v;
    const dsp: Record<string, PerSoundLiveDsp> = {};
    for (const [k, v] of this.liveDsp.entries()) {
      if (this.isDspModified(v)) dsp[k] = v;
    }
    return JSON.stringify(
      {
        schema: 'cat-blade-audio-preset-v2',
        activeVersion: this.activeVersion,
        picks,
        dsp,
      },
      null,
      2,
    );
  }

  public importPresetJson(raw: string): { ok: boolean; count: number; error?: string } {
    try {
      const parsed = JSON.parse(raw) as {
        activeVersion?: string;
        picks?: Record<string, string>;
        dsp?: Record<string, Partial<PerSoundLiveDsp>>;
      };
      this.customPicks.clear();
      this.liveDsp.clear();
      let count = 0;
      if (parsed.picks && typeof parsed.picks === 'object') {
        for (const [k, v] of Object.entries(parsed.picks)) {
          if (VALID_BASE_IDS.has(v)) {
            this.customPicks.set(k as AuditionTargetKey, v as AuditionBaseVersionId);
            count += 1;
          }
        }
      }
      if (parsed.dsp && typeof parsed.dsp === 'object') {
        for (const [k, v] of Object.entries(parsed.dsp)) {
          const next: PerSoundLiveDsp = {
            gain: typeof v.gain === 'number' ? Math.max(0, Math.min(2, v.gain)) : 1,
            pitch: typeof v.pitch === 'number' ? Math.max(0.6, Math.min(1.6, v.pitch)) : 1,
            lowpassHz: typeof v.lowpassHz === 'number' ? Math.max(800, Math.min(16000, v.lowpassHz)) : 16000,
            cooldownMs: typeof v.cooldownMs === 'number' ? Math.max(0, Math.min(500, v.cooldownMs)) : 0,
            muted: Boolean(v.muted),
          };
          if (this.isDspModified(next)) {
            this.liveDsp.set(k as AuditionTargetKey, next);
            count += 1;
          }
        }
      }
      if (parsed.activeVersion && (parsed.activeVersion === 'custom_mix' || VALID_BASE_IDS.has(parsed.activeVersion))) {
        this.activeVersion = parsed.activeVersion as LabAudioVersionId;
      } else {
        this.activeVersion = 'custom_mix';
      }
      this.soloKey = null;
      this.saveCustomPicks();
      return { ok: true, count };
    } catch (err) {
      return { ok: false, count: 0, error: String(err) };
    }
  }

  private saveCustomPicks(): void {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      const obj: Record<string, AuditionBaseVersionId> = {};
      for (const [k, v] of this.customPicks.entries()) obj[k] = v;
      window.localStorage.setItem(CUSTOM_MIX_STORAGE_KEY, JSON.stringify(obj));

      const dspObj: Record<string, PerSoundLiveDsp> = {};
      for (const [k, v] of this.liveDsp.entries()) {
        if (this.isDspModified(v)) dspObj[k] = v;
      }
      window.localStorage.setItem(CUSTOM_DSP_STORAGE_KEY, JSON.stringify(dspObj));
    } catch {
      // ignore storage errors
    }
  }

  public isDspModified(d?: PerSoundLiveDsp | null): boolean {
    if (!d) return false;
    return (
      Math.abs(d.gain - 1) > 0.015 ||
      Math.abs(d.pitch - 1) > 0.015 ||
      d.lowpassHz < 15500 ||
      d.cooldownMs > 0 ||
      d.muted
    );
  }

  public getSoundDsp(key: AuditionTargetKey): PerSoundLiveDsp {
    const cur = this.liveDsp.get(key);
    return cur ? { ...cur } : { ...DEFAULT_SOUND_DSP };
  }

  public hasSoundCustomization(key: AuditionTargetKey): boolean {
    return this.customPicks.has(key) || this.isDspModified(this.liveDsp.get(key));
  }

  public updateSoundDsp(key: AuditionTargetKey, patch: Partial<PerSoundLiveDsp>): PerSoundLiveDsp {
    const next: PerSoundLiveDsp = { ...this.getSoundDsp(key), ...patch };
    if (this.isDspModified(next)) this.liveDsp.set(key, next);
    else this.liveDsp.delete(key);
    if (key === 'laser') {
      if (next.muted) this.sound.stopLaserPreview();
      else this.sound.tuneLaserPreview(next);
    }
    this.saveCustomPicks();
    return next;
  }

  public resetSoundDsp(key: AuditionTargetKey): void {
    this.liveDsp.delete(key);
    if (key === 'laser') {
      this.sound.tuneLaserPreview(this.getSoundDsp('laser'));
    }
    this.saveCustomPicks();
  }

  public getSoloKey(): AuditionTargetKey | null {
    return this.soloKey;
  }

  public toggleSoloKey(key: AuditionTargetKey): AuditionTargetKey | null {
    this.soloKey = this.soloKey === key ? null : key;
    return this.soloKey;
  }

  public clearSolo(): void {
    this.soloKey = null;
  }

  public getMutedSoundCount(): number {
    let n = 0;
    for (const v of this.liveDsp.values()) {
      if (v.muted) n += 1;
    }
    return n;
  }

  public getTunedSoundCount(): number {
    const keys = new Set<AuditionTargetKey>();
    for (const k of this.customPicks.keys()) keys.add(k);
    for (const [k, v] of this.liveDsp.entries()) {
      if (this.isDspModified(v)) keys.add(k);
    }
    return keys.size;
  }

  public getVersion(): LabAudioVersionId {
    return this.activeVersion;
  }

  public setVersion(ver: LabAudioVersionId): void {
    this.activeVersion = ver;
    if (ver === 'cc0_raw' || ver === 'mid_stylized' || ver === 'custom_mix') {
      this.warmUpDevBanks();
    }
  }

  public getCustomPick(key: AuditionTargetKey): AuditionBaseVersionId | null {
    return this.customPicks.get(key) ?? null;
  }

  public setCustomPick(key: AuditionTargetKey, ver: AuditionBaseVersionId | null): void {
    if (ver === null) this.customPicks.delete(key);
    else this.customPicks.set(key, ver);
    this.saveCustomPicks();
  }

  public clearCustomPicks(): void {
    this.customPicks.clear();
    this.liveDsp.clear();
    this.soloKey = null;
    this.saveCustomPicks();
  }

  public applyBatchBaseline(ver: AuditionBaseVersionId, keys: readonly AuditionTargetKey[]): void {
    for (const k of keys) {
      this.customPicks.set(k, ver);
    }
    this.saveCustomPicks();
  }

  public playUiClickInVersion(ver: LabAudioVersionId): void {
    this.withLiveDsp('ui_click', false, () => {
      const resolved = this.resolveVersionFor('ui_click', ver);
      if (resolved === 'cc0_raw') {
        if (!this.playClip('cc0_ui_click', 0.45, this.jitter(0.04))) this.sound.playUiClick();
        return;
      }
      this.sound.playUiClick();
    });
  }

  public getCustomPickCount(): number {
    return this.customPicks.size;
  }

  public resolveVersionFor(key: AuditionTargetKey, ver: LabAudioVersionId = this.activeVersion): AuditionBaseVersionId {
    if (ver === 'custom_mix') {
      return this.customPicks.get(key) ?? 'v144_default';
    }
    return ver;
  }

  /** 判断某条音效在指定版本下是否默认静默（例如 E 默认方案已关闭 12 项底噪，F 开启了 hit/crit 分材质打击） */
  public isDefaultMutedInVersion(key: AuditionTargetKey, ver: LabAudioVersionId = this.activeVersion): boolean {
    const resolved = this.resolveVersionFor(key, ver);
    if (resolved !== 'v144_default' && resolved !== 'material_impact') return false;
    if (key === 'boss_warning' || key === 'ui_click') return false;
    if (resolved === 'material_impact' && (key === 'hit' || key === 'crit')) return false;
    return DEFAULT_MUTED_PROD_SOUND_EVENTS.has(key);
  }

  public exportCustomMixText(labelLookup: (k: AuditionTargetKey) => string): string {
    const allKeys = new Set<AuditionTargetKey>([...this.customPicks.keys(), ...this.liveDsp.keys()]);
    if (allKeys.size === 0) {
      return '尚未修改条目（当前全部使用 E · V1.44 正式默认方案 + 100% 原始参数）。';
    }
    const lines = ['【猫刃突围 · 我的实时音效定稿与调音清单】'];
    for (const k of allKeys) {
      const v = this.customPicks.get(k) ?? 'v144_default';
      const dsp = this.liveDsp.get(k);
      if (dsp?.muted) {
        lines.push(`- ${labelLookup(k)} (${k}) => 🔇 无音效（关闭该行为音效）`);
        continue;
      }
      const baseName = VERSION_META_BY_ID[v]?.name ?? v;
      const laserNote =
        k === 'laser' && v === 'cc0_raw'
          ? ` [${CC0_LASER_CANDIDATES.find((c) => c.id === this.selectedCc0LaserId)?.label ?? this.selectedCc0LaserId}: ${this.selectedCc0LaserId}]`
          : k === 'laser' && (v === 'v144_default' || v === 'material_impact')
            ? ` [${this.sound.getLaserUseProdSample() ? '★ 脉动能量涡流·正式默认(CC0)' : (LASER_BEAM_STYLES.find((s) => s.id === this.sound.getLaserStyle())?.label ?? this.sound.getLaserStyle())}]`
            : '';
      const parts: string[] = [`${baseName}${laserNote}`];
      if (dsp) {
        if (Math.abs(dsp.gain - 1) > 0.015) parts.push(`音量${Math.round(dsp.gain * 100)}%`);
        if (Math.abs(dsp.pitch - 1) > 0.015) parts.push(`音高${dsp.pitch.toFixed(2)}×`);
        if (dsp.lowpassHz < 15500) parts.push(`低通LPF ${(dsp.lowpassHz / 1000).toFixed(1)}kHz`);
        if (dsp.cooldownMs > 0) parts.push(`间隔${dsp.cooldownMs}ms`);
      }
      lines.push(`- ${labelLookup(k)} (${k}) => ${parts.join(' · ')}`);
    }
    return lines.join('\n');
  }

  public getBankCounts(): { cc0Loaded: number; cc0Total: number; midLoaded: number; midTotal: number } {
    let cc0Loaded = 0;
    let midLoaded = 0;
    for (const id of this.bufCache.keys()) {
      if (id.startsWith('cc0_')) cc0Loaded += 1;
      else midLoaded += 1;
    }
    return { cc0Loaded, cc0Total: cc0TotalCount, midLoaded, midTotal: midTotalCount };
  }

  public warmUpDevBanks(): void {
    const bus = this.sound.getSfxBusTarget();
    for (const [id, url] of DEV_MP3_URLS.entries()) {
      if (this.bufCache.has(id) || this.pendingLoads.has(id)) continue;
      const p = (async () => {
        try {
          const res = await fetch(url);
          if (!res.ok) return;
          const arr = await res.arrayBuffer();
          const ctx = bus?.ctx ?? this.sound.getSfxBusTarget()?.ctx;
          if (!ctx || typeof ctx.decodeAudioData !== 'function') return;
          const decoded = await ctx.decodeAudioData(arr.slice(0));
          const isContinuousLaser = id.startsWith('cc0_pulse_') || id.startsWith('cc0_beam_');
          this.bufCache.set(id, isContinuousLaser ? buildSeamlessLoopBuffer(ctx, decoded) : decoded);
        } catch {
          // ignore until AudioContext unlocked
        } finally {
          this.pendingLoads.delete(id);
        }
      })();
      this.pendingLoads.set(id, p);
    }
  }

  private throttle(key: string, minMs: number): boolean {
    const effMin = this.currentDsp?.cooldownOverrideMs ?? minMs;
    const now = performance.now();
    const prev = this.lastAt.get(key) ?? -99999;
    if (now - prev < effMin) return false;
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
    const bus = this.sound.getSfxBusTarget();
    if (!bus || peak <= 0.0005) return;
    const dsp = this.currentDsp;
    const out = dsp?.out ?? bus.out;
    const effPeak = peak * (dsp?.gain ?? 1);
    if (effPeak <= 0.0005) return;
    const p = dsp?.pitch ?? 1;
    const { ctx } = bus;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(24, Math.min(18000, freq * p)), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(24, Math.min(18000, endFreq * p)), now + dur);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(effPeak, now + Math.max(0.0025, Math.min(0.007, dur * 0.22)));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    gain.gain.linearRampToValueAtTime(0, now + dur + 0.012);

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
    const bus = this.sound.getSfxBusTarget();
    if (!bus || !bus.noiseBuffer || peak <= 0.0005) return;
    const dsp = this.currentDsp;
    const out = dsp?.out ?? bus.out;
    const effPeak = peak * (dsp?.gain ?? 1);
    if (effPeak <= 0.0005) return;
    const p = dsp?.pitch ?? 1;
    const { ctx, noiseBuffer } = bus;
    const now = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const offset = Math.random() * Math.max(0.05, noiseBuffer.duration - dur - 0.05);

    const flt = ctx.createBiquadFilter();
    flt.type = filterType;
    flt.Q.setValueAtTime(q, now);
    flt.frequency.setValueAtTime(Math.max(60, Math.min(18000, startFreq * p)), now);
    flt.frequency.exponentialRampToValueAtTime(Math.max(60, Math.min(18000, endFreq * p)), now + dur);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(effPeak, now + Math.max(0.002, Math.min(0.006, dur * 0.18)));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    gain.gain.linearRampToValueAtTime(0, now + dur + 0.012);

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

  private playClip(id: string, gainVal = 0.56, rate = 1.0, delay = 0): boolean {
    const bus = this.sound.getSfxBusTarget();
    if (!bus) return false;
    const buf = this.bufCache.get(id);
    if (!buf) {
      this.warmUpDevBanks();
      return false;
    }
    const dsp = this.currentDsp;
    const out = dsp?.out ?? bus.out;
    const effGain = gainVal * (dsp?.gain ?? 1);
    if (effGain <= 0.002) return true;
    const effRate = rate * (dsp?.pitch ?? 1);
    const { ctx } = bus;
    const now = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.setValueAtTime(Math.max(0.45, Math.min(2.2, effRate)), now);
    const g = ctx.createGain();
    const safeGain = Math.max(0.005, effGain);
    if (buf.duration >= 0.45) {
      // 长音频/循环母带加 10ms 平滑防破音淡入淡出，杜绝首帧爆音
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(safeGain, now + 0.01);
      const fadeOutStart = Math.max(now + 0.02, now + buf.duration / Math.max(0.45, effRate) - 0.02);
      g.gain.setValueAtTime(safeGain, fadeOutStart);
      g.gain.linearRampToValueAtTime(0.0001, fadeOutStart + 0.018);
    } else {
      g.gain.setValueAtTime(safeGain, now);
    }
    src.connect(g);
    g.connect(out);
    src.onended = () => {
      src.disconnect();
      g.disconnect();
    };
    src.start(now);
    return true;
  }

  private withLiveDsp(key: AuditionTargetKey, isLiveCombat: boolean, fn: () => void, beamPreview = false): void {
    const dsp = this.liveDsp.get(key);
    if (isLiveCombat) {
      if (this.soloKey !== null && this.soloKey !== key) return;
      if (dsp?.muted) return;
    }
    const hasCustom = this.isDspModified(dsp);
    if (!hasCustom || !dsp) {
      fn();
      return;
    }
    const bus = this.sound.getSfxBusTarget();
    if (!bus) {
      fn();
      return;
    }
    let outNode: AudioNode = bus.out;
    let lpNode: BiquadFilterNode | null = null;
    if (!beamPreview && dsp.lowpassHz < 15500 && typeof bus.ctx.createBiquadFilter === 'function') {
      lpNode = bus.ctx.createBiquadFilter();
      lpNode.type = 'lowpass';
      lpNode.frequency.setValueAtTime(Math.max(600, Math.min(16000, dsp.lowpassHz)), bus.ctx.currentTime);
      lpNode.Q.setValueAtTime(0.7, bus.ctx.currentTime);
      lpNode.connect(bus.out);
      outNode = lpNode;
    }
    const ov = {
      out: outNode,
      pitch: dsp.pitch,
      gain: dsp.gain,
      lowpassHz: beamPreview ? dsp.lowpassHz : undefined,
      cooldownOverrideMs: isLiveCombat && dsp.cooldownMs > 0 ? dsp.cooldownMs : undefined,
    };
    this.currentDsp = ov;
    this.sound.setDevDspOverride(ov);
    try {
      fn();
    } finally {
      this.currentDsp = null;
      this.sound.setDevDspOverride(null);
      if (lpNode) {
        const nodeToClean = lpNode;
        window.setTimeout(() => {
          try {
            nodeToClean.disconnect();
          } catch {
            // ignore
          }
        }, 1600);
      }
    }
  }

  public playActive(ev: SoundEvent, material: HitMaterialKind = 'blade'): void {
    this.withLiveDsp(ev, true, () => {
      this.playInVersionRaw(this.resolveVersionFor(ev), ev, false, material);
    });
  }

  private stopCc0LaserLoop(immediate = false): void {
    const loop = this.cc0LaserLoop;
    if (!loop) return;
    this.cc0LaserLoopActive = false;
    if (loop.stopTimer !== null) {
      window.clearTimeout(loop.stopTimer);
      loop.stopTimer = null;
    }
    const dispose = () => {
      try {
        loop.src.stop();
      } catch {
        // ignore
      }
      try {
        loop.src.disconnect();
        loop.lp.disconnect();
        loop.gain.disconnect();
      } catch {
        // ignore
      }
      if (this.cc0LaserLoop === loop) {
        this.cc0LaserLoop = null;
        this.cc0LaserLoopActive = false;
      }
    };
    const bus = this.sound.getSfxBusTarget();
    if (!bus) {
      dispose();
      return;
    }
    const now = bus.ctx.currentTime;
    const fadeSec = immediate ? 0.014 : 0.095;
    try {
      loop.gain.gain.cancelScheduledValues(now);
      loop.gain.gain.setValueAtTime(Math.max(0.0001, loop.gain.gain.value), now);
      loop.gain.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
    } catch {
      // ignore
    }
    if (immediate && this.cc0LaserLoop === loop) {
      // 切曲时立刻解绑引用，让旧声道平滑 14ms 淡出销毁，避免强切产生一帧咔哒破音
      this.cc0LaserLoop = null;
      this.cc0LaserLoopActive = false;
    }
    loop.stopTimer = window.setTimeout(dispose, Math.round(fadeSec * 1000) + 25);
  }

  private syncCc0LaserLoop(active: boolean, intensity: number, dsp?: PerSoundLiveDsp): void {
    if (!active) {
      if (this.cc0LaserLoopActive) this.stopCc0LaserLoop(false);
      return;
    }
    const bus = this.sound.getSfxBusTarget();
    const clipId = this.selectedCc0LaserId;
    const buf = this.bufCache.get(clipId);
    if (!bus || !buf) {
      this.warmUpDevBanks();
      return;
    }
    const pitch = Math.max(0.55, Math.min(1.8, dsp?.pitch ?? 1));
    const dspGain = Math.max(0, Math.min(2.2, dsp?.gain ?? 1));
    const lpHz = Math.max(600, Math.min(16000, dsp?.lowpassHz ?? 16000));
    const targetGain = Math.min(0.65, 0.34 * Math.max(0.75, Math.min(1.35, intensity)) * dspGain);
    if (targetGain <= 0.002) {
      if (this.cc0LaserLoopActive) this.stopCc0LaserLoop(false);
      return;
    }

    if (this.cc0LaserLoop && this.cc0LaserLoop.clipId !== clipId) {
      this.stopCc0LaserLoop(true);
    }
    const now = bus.ctx.currentTime;
    if (this.cc0LaserLoop) {
      const wasStopping = this.cc0LaserLoop.stopTimer !== null;
      if (wasStopping) {
        window.clearTimeout(this.cc0LaserLoop.stopTimer!);
        this.cc0LaserLoop.stopTimer = null;
      }
      this.cc0LaserLoopActive = true;
      this.cc0LaserLoop.src.playbackRate.setTargetAtTime(pitch, now, 0.03);
      this.cc0LaserLoop.lp.frequency.setTargetAtTime(lpHz, now, 0.035);
      if (wasStopping) {
        // 先取消未完成的淡出斜坡再平滑拉回目标增益，杜绝自动机碰撞导致的一帧破音
        const curG = Math.max(0.0001, this.cc0LaserLoop.gain.gain.value);
        this.cc0LaserLoop.gain.gain.cancelScheduledValues(now);
        this.cc0LaserLoop.gain.gain.setValueAtTime(curG, now);
      }
      this.cc0LaserLoop.gain.gain.setTargetAtTime(targetGain, now, 0.028);
      return;
    }

    const src = bus.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    // buf 解码后已通过 buildSeamlessLoopBuffer 完成去 MP3 头尾延迟与等功率闭环拼接，0..duration 全程零破音
    src.loopStart = 0;
    src.loopEnd = buf.duration;
    src.playbackRate.setValueAtTime(pitch, now);

    const lp = bus.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(lpHz, now);
    lp.Q.setValueAtTime(0.7, now);

    const gain = bus.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(targetGain, now + 0.05);

    src.connect(lp);
    lp.connect(gain);
    gain.connect(bus.out);
    src.start(now, 0);

    this.cc0LaserLoop = { clipId, src, lp, gain, stopTimer: null };
    this.cc0LaserLoopActive = true;
  }

  /** 同步实验室右侧实时激光持续声道（支持 E/F 合成光束 + B 开源 CC0 5 选 1 持续循环！） */
  public syncContinuousLaser(active: boolean, intensity = 1): void {
    if (!active) {
      this.sound.syncContinuousLaser(false);
      this.syncCc0LaserLoop(false, 0);
      return;
    }
    if (this.soloKey !== null && this.soloKey !== 'laser') {
      this.sound.syncContinuousLaser(false);
      this.syncCc0LaserLoop(false, 0);
      return;
    }
    const dsp = this.liveDsp.get('laser');
    if (dsp?.muted) {
      this.sound.syncContinuousLaser(false);
      this.syncCc0LaserLoop(false, 0);
      return;
    }
    const resolved = this.resolveVersionFor('laser');
    if (resolved === 'cc0_raw') {
      this.sound.syncContinuousLaser(false);
      this.syncCc0LaserLoop(true, intensity, dsp);
      return;
    }
    this.syncCc0LaserLoop(false, 0);
    if (resolved !== 'v144_default' && resolved !== 'material_impact') {
      this.sound.syncContinuousLaser(false);
      return;
    }
    this.sound.syncContinuousLaser(true, intensity, dsp);
  }

  public playMaterialSample(material: HitMaterialKind, isCrit = false): void {
    const key: AuditionTargetKey = isCrit ? 'crit' : 'hit';
    this.withLiveDsp(key, false, () => {
      this.sound.playMaterialImpact(material, isCrit);
    });
  }

  public playBossWarningActive(bossKind?: BossVoiceKind): void {
    this.withLiveDsp('boss_warning', true, () => {
      this.playBossWarningInVersionRaw(this.resolveVersionFor('boss_warning'), bossKind);
    });
  }

  public playBossWarningInVersion(ver: LabAudioVersionId, bossKind?: BossVoiceKind): void {
    this.withLiveDsp('boss_warning', false, () => {
      this.playBossWarningInVersionRaw(ver, bossKind);
    });
  }

  private playBossWarningInVersionRaw(ver: LabAudioVersionId, bossKind?: BossVoiceKind): void {
    const resolved = this.resolveVersionFor('boss_warning', ver);
    if (bossKind) this.sound.setActiveBossKind(bossKind);
    const kind = this.sound.getActiveBossKind();
    if (resolved === 'v144_default' || resolved === 'material_impact') {
      this.sound.playBossWarning(kind);
      return;
    }
    if (resolved === 'current_refined') {
      this.sound.playBossWarningRefinedV143(kind);
      return;
    }
    if (resolved === 'legacy_remote') {
      [220, 155.56, 220, 155.56].forEach((f, idx) => {
        const d = idx * 0.24;
        this.tone(f, f * 0.86, 0.21, 'sawtooth', 0.24, d, 1450);
        this.tone(f * 0.5, f * 0.44, 0.22, 'sine', 0.28, d);
      });
      return;
    }
    if (resolved === 'cc0_raw') {
      const clip =
        kind === 'boss_samurai'
          ? 'cc0_boss_samurai'
          : kind === 'boss_fox'
            ? 'cc0_boss_fox'
            : kind === 'boss_catgod'
              ? 'cc0_boss_catgod'
              : 'cc0_boss_king';
      if (!this.playClip(clip, 0.64, 1.0)) this.sound.playBossWarning(kind);
      return;
    }
    const clip =
      kind === 'boss_samurai'
        ? 'katana_draw'
        : kind === 'boss_fox'
          ? 'eastern_gong'
          : kind === 'boss_catgod'
            ? 'mech_powerup'
            : 'boss_intro_king_fx';
    if (!this.playClip(clip, 0.68, 1.0)) {
      this.sound.playBossWarning(kind);
    }
  }

  public playInVersion(
    ver: LabAudioVersionId,
    ev: SoundEvent,
    bypassThrottle = false,
    material: HitMaterialKind = 'blade',
  ): void {
    const version = this.resolveVersionFor(ev, ver);
    const beamPreview =
      ev === 'laser' && bypassThrottle && (version === 'v144_default' || version === 'material_impact');
    this.withLiveDsp(ev, !bypassThrottle, () => {
      this.playInVersionRaw(version, ev, bypassThrottle, material);
    }, beamPreview);
  }

  private playV143Fallback(ev: SoundEvent): void {
    this.sound.play(ev, { ignoreDefaultMute: true, forceLegacyV143: true });
  }

  private playInVersionRaw(
    ver: LabAudioVersionId,
    ev: SoundEvent,
    bypassThrottle = false,
    material: HitMaterialKind = 'blade',
  ): void {
    const resolved = this.resolveVersionFor(ev, ver);
    if (resolved === 'v144_default') {
      this.sound.play(ev, { auditionOneShot: bypassThrottle });
      return;
    }
    if (resolved === 'material_impact') {
      if (ev === 'hit' || ev === 'crit') {
        this.sound.playMaterialImpact(material, ev === 'crit');
        return;
      }
      this.sound.play(ev, { auditionOneShot: bypassThrottle });
      return;
    }
    if (resolved === 'current_refined') {
      this.sound.play(ev, { ignoreDefaultMute: true, forceLegacyV143: true });
      return;
    }
    if (resolved === 'legacy_remote') {
      this.playLegacyRemote(ev, bypassThrottle);
      return;
    }
    if (resolved === 'cc0_raw') {
      this.playCc0Raw(ev, bypassThrottle);
      return;
    }
    this.playMidStylized(ev, bypassThrottle);
  }

  /** A · 远端 397ac59 原版纯合成（1:1 复原） */
  private playLegacyRemote(ev: SoundEvent, bypassThrottle: boolean): void {
    const ok = (k: string, ms: number) => bypassThrottle || this.throttle(`A:${k}`, ms);
    switch (ev) {
      case 'slash':
        if (ok('slash', 65)) {
          const j = this.jitter(0.09);
          this.noiseBurst(1600 * j, 4800 * j, 0.052, 0.28, 'bandpass', 2.2, 0);
          this.noiseBurst(3800 * j, 920 * j, 0.085, 0.22, 'bandpass', 1.6, 0.028);
          this.tone(1780 * j, 760 * j, 0.082, 'triangle', 0.16, 0.008, 4200);
          this.tone(285 * j, 105 * j, 0.075, 'sine', 0.2, 0);
        }
        break;
      case 'slash_heavy':
        if (ok('slash_heavy', 85)) {
          const j = this.jitter(0.07);
          this.tone(195 * j, 58 * j, 0.15, 'sine', 0.34, 0);
          this.tone(540 * j, 210 * j, 0.13, 'sawtooth', 0.15, 0.01, 1350);
          this.noiseBurst(950 * j, 2900 * j, 0.08, 0.28, 'bandpass', 1.5, 0);
          this.noiseBurst(2600 * j, 420 * j, 0.13, 0.24, 'lowpass', 1.1, 0.04);
        }
        break;
      case 'dagger':
        if (ok('dagger', 52)) {
          const j = this.jitter(0.11);
          this.noiseBurst(3200 * j, 6200 * j, 0.036, 0.25, 'highpass', 1.3, 0);
          this.tone(2450 * j, 1180 * j, 0.05, 'triangle', 0.15, 0, 5200);
          this.tone(360 * j, 165 * j, 0.04, 'sine', 0.14, 0);
        }
        break;
      case 'thrust':
        if (ok('thrust', 70)) {
          const j = this.jitter(0.08);
          this.noiseBurst(3400 * j, 1100 * j, 0.075, 0.28, 'bandpass', 2.4, 0);
          this.tone(2150 * j, 1180 * j, 0.09, 'sawtooth', 0.15, 0, 4400);
          this.tone(3100 * j, 2100 * j, 0.065, 'triangle', 0.13, 0.012);
          this.tone(240 * j, 88 * j, 0.065, 'sine', 0.2, 0);
        }
        break;
      case 'shoot':
        if (ok('shoot', 56)) {
          const j = this.jitter(0.1);
          this.noiseBurst(3600 * j, 1200 * j, 0.028, 0.24, 'bandpass', 1.7, 0);
          this.tone(1120 * j, 260 * j, 0.058, 'triangle', 0.22, 0, 3200);
          this.tone(210 * j, 74 * j, 0.048, 'sine', 0.22, 0);
        }
        break;
      case 'crossbow':
        if (ok('crossbow', 65)) {
          const j = this.jitter(0.08);
          this.tone(360 * j, 195 * j, 0.065, 'sawtooth', 0.18, 0, 1800);
          this.noiseBurst(4200 * j, 1800 * j, 0.045, 0.24, 'highpass', 1.4, 0.005);
          this.tone(1680 * j, 820 * j, 0.055, 'triangle', 0.15, 0.01);
        }
        break;
      case 'shotgun':
        if (ok('shotgun', 82)) {
          const j = this.jitter(0.06);
          this.tone(155 * j, 34, 0.2, 'sine', 0.44, 0);
          this.tone(310 * j, 68, 0.13, 'triangle', 0.28, 0, 920);
          this.noiseBurst(2800 * j, 260, 0.22, 0.36, 'lowpass', 0.9, 0);
          this.noiseBurst(4600 * j, 1900, 0.032, 0.24, 'bandpass', 2.0, 0);
        }
        break;
      case 'bomb_launch':
        if (ok('bomb_launch', 85)) {
          const j = this.jitter(0.07);
          this.tone(290 * j, 115 * j, 0.095, 'sine', 0.28, 0);
          this.noiseBurst(1600 * j, 520 * j, 0.065, 0.2, 'bandpass', 1.5, 0);
        }
        break;
      case 'bomb_explode':
        if (ok('bomb_explode', 85)) {
          const j = this.jitter(0.06);
          this.tone(132 * j, 32, 0.26, 'sine', 0.44, 0);
          this.noiseBurst(2400 * j, 220, 0.26, 0.34, 'lowpass', 0.85, 0);
          this.noiseBurst(5200 * j, 1800, 0.09, 0.22, 'highpass', 1.4, 0.01);
          this.tone(920 * j, 280 * j, 0.11, 'sawtooth', 0.14, 0.01, 2200);
        }
        break;
      case 'laser':
        if (ok('laser', 130)) {
          const j = this.jitter(0.05);
          this.tone(540 * j, 1480 * j, 0.07, 'sawtooth', 0.18, 0, 3800);
          this.tone(1320 * j, 840 * j, 0.18, 'triangle', 0.18, 0.04, 4200);
          this.noiseBurst(4800 * j, 2600 * j, 0.15, 0.18, 'bandpass', 2.8, 0.02);
        }
        break;
      case 'arc_zap':
        if (ok('arc_zap', 120)) {
          const j = this.jitter(0.12);
          this.noiseBurst(5400 * j, 2200 * j, 0.048, 0.24, 'bandpass', 3.2, 0);
          this.tone(1880 * j, 620 * j, 0.055, 'sawtooth', 0.15, 0, 4600);
          this.tone(2640 * j, 1320 * j, 0.04, 'square', 0.09, 0.015, 3600);
        }
        break;
      case 'magic_cast':
        if (ok('magic_cast', 78)) {
          const j = this.jitter(0.08);
          this.tone(1174.66 * j, 1760 * j, 0.1, 'sine', 0.2, 0);
          this.tone(1760 * j, 2349.32 * j, 0.095, 'triangle', 0.13, 0.02);
          this.noiseBurst(3600 * j, 1800 * j, 0.06, 0.14, 'bandpass', 2.6, 0);
        }
        break;
      case 'chakram':
        if (ok('chakram', 72)) {
          const j = this.jitter(0.08);
          this.tone(880 * j, 1520 * j, 0.06, 'triangle', 0.18, 0, 3800);
          this.tone(1520 * j, 960 * j, 0.075, 'sine', 0.16, 0.045);
          this.noiseBurst(3800 * j, 1900 * j, 0.07, 0.2, 'bandpass', 3.0, 0);
        }
        break;
      case 'hit':
        if (ok('hit', 46)) {
          const j = this.jitter(0.11);
          this.noiseBurst(3800 * j, 1500 * j, 0.022, 0.24, 'bandpass', 1.6, 0);
          this.tone(245 * j, 70 * j, 0.056, 'triangle', 0.26, 0, 1200);
          this.tone(140 * j, 52 * j, 0.048, 'sine', 0.22, 0);
        }
        break;
      case 'crit':
        if (ok('crit', 55)) {
          const j = this.jitter(0.06);
          this.tone(185 * j, 46, 0.105, 'sine', 0.38, 0);
          this.noiseBurst(4800 * j, 1900, 0.048, 0.26, 'highpass', 1.2, 0);
          this.tone(1318.5 * j, 1760 * j, 0.115, 'triangle', 0.22, 0.005);
          this.tone(2093 * j, 2637 * j, 0.12, 'sine', 0.16, 0.02);
        }
        break;
      case 'kill':
        if (ok('kill', 52)) {
          const j = this.jitter(0.1);
          this.tone(620 * j, 155 * j, 0.088, 'triangle', 0.24, 0, 2200);
          this.noiseBurst(4200 * j, 1050 * j, 0.072, 0.22, 'bandpass', 1.5, 0);
        }
        break;
      case 'elite_kill':
        this.playV143Fallback('elite_kill');
        break;
      case 'res_plasma':
      case 'res_shatter':
      case 'res_maglock':
      case 'enemy_charge':
      case 'enemy_cast':
      case 'enemy_explode':
      case 'low_hp':
        // 远端旧版无独立音效（静默）
        break;
      case 'boss_atk':
        // 旧版首领攻击复用玩家 slash
        this.playLegacyRemote('slash', true);
        break;
      case 'boss_telegraph':
      case 'boss_phase':
        this.playLegacyRemote('ult', true);
        break;
      case 'boss_death':
        this.bossBurstIndex = 0;
        this.lastBossBurstAt = performance.now();
        this.tone(150, 30, 0.48, 'sine', 0.56, 0);
        this.tone(240, 56, 0.32, 'sawtooth', 0.28, 0, 950);
        this.noiseBurst(5400, 900, 0.26, 0.34, 'bandpass', 1.3, 0);
        this.tone(1046.5, 523.25, 0.34, 'triangle', 0.22, 0.02);
        break;
      case 'boss_burst': {
        const now = performance.now();
        if (now - this.lastBossBurstAt > 1600) this.bossBurstIndex = 0;
        this.lastBossBurstAt = now;
        const step = Math.min(4, this.bossBurstIndex++);
        const pm = 1 + step * 0.15;
        this.tone(165 * pm, 44, 0.2, 'sine', 0.4, 0);
        this.tone(420 * pm, 160 * pm, 0.16, 'sawtooth', 0.2, 0, 1600);
        this.noiseBurst(3200 * pm, 480, 0.19, 0.3, 'lowpass', 1.0, 0);
        break;
      }
      case 'boss_supernova':
        this.tone(135, 24, 1.25, 'sine', 0.6, 0);
        this.tone(104, 28, 0.85, 'sawtooth', 0.3, 0, 520);
        this.noiseBurst(2800, 140, 1.15, 0.44, 'lowpass', 0.85, 0);
        this.noiseBurst(6400, 1600, 0.36, 0.28, 'highpass', 1.2, 0.02);
        [1567.98, 2093.0, 2637.02, 3135.96].forEach((f, idx) => {
          this.tone(f, f * 0.96, 0.28, 'sine', 0.16, 0.12 + idx * 0.075);
        });
        [293.66, 440.0, 587.33, 739.99].forEach((f, idx) => {
          this.tone(f, f * 1.005, 0.92, idx < 2 ? 'triangle' : 'sine', 0.18, 0.28 + idx * 0.04, 3400);
        });
        break;
      case 'gold':
        if (ok('gold', 42)) {
          const now = performance.now();
          if (now - this.lastGoldAt < 420) {
            this.goldComboStep = Math.min(GOLD_COMBO_RATIOS.length - 1, this.goldComboStep + 1);
          } else {
            this.goldComboStep = 0;
          }
          this.lastGoldAt = now;
          const mult = GOLD_COMBO_RATIOS[this.goldComboStep];
          this.tone(1174.66 * mult, 1567.98 * mult, 0.08, 'sine', 0.16, 0);
          this.tone(2349.32 * mult, 2637.02 * mult, 0.09, 'sine', 0.1, 0.015);
        }
        break;
      case 'dash':
        this.noiseBurst(850, 3800, 0.075, 0.26, 'bandpass', 1.8, 0);
        this.noiseBurst(3400, 560, 0.11, 0.22, 'bandpass', 1.4, 0.045);
        this.tone(660, 1420, 0.068, 'triangle', 0.18, 0);
        this.tone(1240, 380, 0.11, 'sine', 0.16, 0.04);
        break;
      case 'ult':
        this.tone(135, 30, 0.42, 'sine', 0.44, 0);
        this.noiseBurst(600, 4200, 0.15, 0.28, 'bandpass', 1.2, 0);
        this.noiseBurst(3200, 340, 0.28, 0.24, 'lowpass', 0.9, 0.08);
        [293.66, 440, 587.33, 698.46, 880].forEach((f, idx) => {
          this.tone(f, f * 1.01, 0.3, idx % 2 === 0 ? 'triangle' : 'sine', 0.15, idx * 0.025);
        });
        break;
      case 'hurt':
        this.tone(155, 40, 0.22, 'sine', 0.4, 0);
        this.tone(220, 68, 0.18, 'sawtooth', 0.22, 0, 740);
        this.noiseBurst(1100, 220, 0.16, 0.28, 'lowpass', 1.1, 0);
        break;
      case 'shield_block':
      case 'crate_break':
      case 'altar_pact':
        this.playV143Fallback('merge');
        break;
      case 'heal':
        this.playLegacyRemote('gold', true);
        break;
      case 'player_dodge':
        break;
      case 'buy':
      case 'merge':
      case 'wave_clear':
        this.playV143Fallback(ev);
        break;
    }
  }

  /** B · 开源 CC0 实录素材（Kenney + OpenGameArt，-14 LUFS 响度对齐） */
  private playCc0Raw(ev: SoundEvent, bypassThrottle: boolean): void {
    const ok = (k: string, ms: number) => bypassThrottle || this.throttle(`B:${k}`, ms);
    const kind = this.sound.getActiveBossKind();
    switch (ev) {
      case 'slash':
        if (ok('slash', 68)) this.playClip('cc0_slash', 0.54, this.jitter(0.06));
        break;
      case 'slash_heavy':
        if (ok('slash_heavy', 88)) this.playClip('cc0_slash_heavy', 0.6, this.jitter(0.05));
        break;
      case 'dagger':
        if (ok('dagger', 56)) this.playClip('cc0_dagger', 0.5, this.jitter(0.08));
        break;
      case 'thrust':
        if (ok('thrust', 74)) this.playClip('cc0_thrust', 0.56, this.jitter(0.06));
        break;
      case 'arc_zap':
        if (ok('arc_zap', 120)) {
          const clip =
            this.arcZapClipMode === 'only_a'
              ? 'cc0_arc_a'
              : this.arcZapClipMode === 'only_b'
                ? 'cc0_arc_b'
                : this.arcRR++ % 2 === 0
                  ? 'cc0_arc_a'
                  : 'cc0_arc_b';
          this.playClip(clip, 0.5, this.jitter(0.07));
        }
        break;
      case 'shoot':
        if (ok('shoot', 60)) this.playClip('cc0_shoot', 0.48, this.jitter(0.07));
        break;
      case 'crossbow':
        if (ok('crossbow', 68)) this.playClip('cc0_crossbow', 0.54, this.jitter(0.06));
        break;
      case 'shotgun':
        if (ok('shotgun', 88)) this.playClip('cc0_shotgun', 0.62, this.jitter(0.05));
        break;
      case 'bomb_launch':
        if (ok('bomb_launch', 88)) this.playClip('cc0_bomb_launch', 0.52, this.jitter(0.06));
        break;
      case 'bomb_explode':
        if (ok('bomb_explode', 88)) this.playClip('cc0_bomb_explode', 0.64, this.jitter(0.05));
        break;
      case 'laser':
        if (bypassThrottle) {
          this.playClip(this.selectedCc0LaserId, 0.42, 1.0);
        }
        break;
      case 'magic_cast':
        if (ok('magic_cast', 80)) this.playClip('cc0_magic', 0.54, this.jitter(0.06));
        break;
      case 'chakram':
        if (ok('chakram', 76)) this.playClip('cc0_chakram', 0.52, this.jitter(0.06));
        break;
      case 'hit':
        if (ok('hit', 68)) {
          const clip = this.hitRR++ % 2 === 0 ? 'cc0_hit_a' : 'cc0_hit_b';
          this.playClip(clip, 0.24, this.jitter(0.08));
        }
        break;
      case 'crit':
        if (ok('crit', 62)) this.playClip('cc0_crit', 0.56, this.jitter(0.05));
        break;
      case 'kill':
        if (ok('kill', 72)) this.playClip('cc0_kill', 0.34, this.jitter(0.07));
        break;
      case 'res_plasma':
        if (ok('res_plasma', 160)) this.playClip('cc0_res_plasma', 0.54, this.jitter(0.06));
        break;
      case 'res_shatter':
        if (ok('res_shatter', 160)) this.playClip('cc0_res_shatter', 0.56, this.jitter(0.06));
        break;
      case 'res_maglock':
        if (ok('res_maglock', 160)) this.playClip('cc0_res_maglock', 0.54, this.jitter(0.06));
        break;
      case 'enemy_charge':
        if (ok('enemy_charge', 280)) this.playClip('cc0_enemy_charge', 0.42, this.jitter(0.06));
        break;
      case 'enemy_cast':
        if (ok('enemy_cast', 240)) this.playClip('cc0_enemy_cast', 0.32, this.jitter(0.08));
        break;
      case 'enemy_explode':
        if (ok('enemy_explode', 200)) this.playClip('cc0_enemy_explode', 0.56, this.jitter(0.05));
        break;
      case 'hurt':
        this.playClip('cc0_hurt', 0.58, this.jitter(0.05));
        break;
      case 'low_hp':
        if (ok('low_hp', 2000)) this.playClip('cc0_low_hp', 0.46, 1.0);
        break;
      case 'shield_block':
        if (ok('shield_block', 110)) this.playClip('cc0_shield', 0.56, this.jitter(0.05));
        break;
      case 'player_dodge':
        if (ok('player_dodge', 110)) this.playClip('cc0_dodge', 0.44, this.jitter(0.06));
        break;
      case 'heal':
        if (ok('heal', 120)) this.playClip('cc0_heal', 0.48, 1.05);
        break;
      case 'crate_break':
        this.playClip('cc0_crate', 0.52, 1.1);
        break;
      case 'altar_pact':
        this.playClip('cc0_altar', 0.58, 1.0);
        break;
      case 'ult':
        this.playClip('cc0_ult', 0.62, 1.0);
        break;
      case 'boss_atk':
        if (ok('boss_atk', 360)) {
          const clip =
            kind === 'boss_samurai'
              ? 'cc0_slash_heavy'
              : kind === 'boss_fox'
                ? 'cc0_magic'
                : kind === 'boss_catgod'
                  ? 'cc0_laser'
                  : 'cc0_boss_slam';
          if (!this.playClip(clip, 0.56, 0.92)) this.playV143Fallback('boss_atk');
        }
        break;
      case 'boss_phase':
        if (ok('boss_phase', 420)) {
          if (!this.playClip('cc0_boss_catgod', 0.66, 0.88)) this.playV143Fallback('boss_phase');
        }
        break;
      case 'boss_telegraph':
        if (ok('boss_telegraph', 280)) {
          const clip =
            kind === 'boss_samurai'
              ? 'cc0_boss_samurai'
              : kind === 'boss_fox'
                ? 'cc0_boss_fox'
                : kind === 'boss_catgod'
                  ? 'cc0_boss_catgod'
                  : 'cc0_boss_slam';
          if (!this.playClip(clip, 0.64, 1.0)) this.playV143Fallback('boss_telegraph');
        }
        break;
      case 'boss_death': {
        const clip = kind === 'boss_catgod' ? 'cc0_boss_powerdown' : 'cc0_boss_boom';
        if (!this.playClip(clip, 0.68, 1.0)) this.playV143Fallback('boss_death');
        break;
      }
      case 'boss_burst':
        if (!this.playClip('cc0_boss_slam', 0.54, 1.0 + Math.random() * 0.15)) this.playV143Fallback('boss_burst');
        break;
      case 'boss_supernova':
        if (!this.playClip('cc0_boss_boom', 0.74, 0.92)) this.playV143Fallback('boss_supernova');
        break;
      default:
        this.playV143Fallback(ev);
        break;
    }
  }

  /** C · 中间版 V1.42 赛博二次元离线母带 MP3 */
  private playMidStylized(ev: SoundEvent, bypassThrottle: boolean): void {
    const ok = (k: string, ms: number) => bypassThrottle || this.throttle(`C:${k}`, ms);
    const kind = this.sound.getActiveBossKind();
    switch (ev) {
      case 'slash':
        if (ok('slash', 68)) this.playClip('katana_slash', 0.56, this.jitter(0.06));
        break;
      case 'slash_heavy':
        if (ok('slash_heavy', 88)) this.playClip('scythe_whoosh', 0.6, this.jitter(0.05));
        break;
      case 'dagger':
        if (ok('dagger', 56)) this.playClip('dagger_swish', 0.5, this.jitter(0.08));
        break;
      case 'thrust':
        if (ok('thrust', 74)) this.playClip('spear_thunder', 0.58, this.jitter(0.05));
        break;
      case 'shoot':
        if (ok('shoot', 60)) this.playClip('smg_shot', 0.5, this.jitter(0.07));
        break;
      case 'crossbow':
        if (ok('crossbow', 68)) this.playClip('crossbow_twang', 0.54, this.jitter(0.06));
        break;
      case 'shotgun':
        if (ok('shotgun', 88)) this.playClip('shotgun_boom', 0.62, this.jitter(0.05));
        break;
      case 'bomb_launch':
        if (ok('bomb_launch', 88)) this.playLegacyRemote('bomb_launch', true);
        break;
      case 'bomb_explode':
        if (ok('bomb_explode', 88)) this.playClip('explosion_crunch', 0.62, this.jitter(0.05));
        break;
      case 'laser':
        if (ok('laser', 140)) this.playClip('laser_beam', 0.56, this.jitter(0.04));
        break;
      case 'arc_zap':
        if (ok('arc_zap', 120)) {
          const clip =
            this.arcZapClipMode === 'only_a'
              ? 'arc_crackle_a'
              : this.arcZapClipMode === 'only_b'
                ? 'arc_crackle_b'
                : this.arcRR++ % 2 === 0
                  ? 'arc_crackle_a'
                  : 'arc_crackle_b';
          this.playClip(clip, 0.54, this.jitter(0.07));
        }
        break;
      case 'magic_cast':
        if (ok('magic_cast', 80)) this.playClip('magic_arcane', 0.54, this.jitter(0.06));
        break;
      case 'chakram':
        if (ok('chakram', 76)) this.playClip('chakram_spin', 0.54, this.jitter(0.06));
        break;
      case 'hit':
        if (ok('hit', 74)) {
          const clip = this.hitRR++ % 2 === 0 ? 'hit_punch_a' : 'hit_punch_b';
          this.playClip(clip, 0.22, this.jitter(0.08));
        }
        break;
      case 'crit':
        if (ok('crit', 62)) this.playClip('hit_crit', 0.54, this.jitter(0.05));
        break;
      case 'kill':
        if (ok('kill', 72)) this.playV143Fallback('kill');
        break;
      case 'boss_atk':
        if (ok('boss_atk', 360)) {
          const clip =
            kind === 'boss_samurai'
              ? 'sword_clash'
              : kind === 'boss_fox'
                ? 'fire_whoosh'
                : kind === 'boss_catgod'
                  ? 'laser_orbital'
                  : 'void_warp';
          if (!this.playClip(clip, 0.58, 1.0)) this.playV143Fallback('boss_atk');
        }
        break;
      case 'boss_phase':
      case 'boss_telegraph':
        if (ok('boss_telegraph', 280)) {
          const clip =
            kind === 'boss_samurai'
              ? 'ground_slam'
              : kind === 'boss_fox'
                ? 'fire_roar'
                : kind === 'boss_catgod'
                  ? 'mech_reactor'
                  : 'void_warp';
          if (!this.playClip(clip, 0.66, 1.0)) this.playV143Fallback('boss_telegraph');
        }
        break;
      case 'boss_death': {
        const clip =
          kind === 'boss_samurai'
            ? 'boss_death_samurai_fx'
            : kind === 'boss_fox'
              ? 'beast_roar'
              : kind === 'boss_catgod'
                ? 'mech_powerdown'
                : 'boss_boom';
        if (!this.playClip(clip, 0.68, 1.0)) this.playV143Fallback('boss_death');
        break;
      }
      case 'boss_burst': {
        const clip =
          kind === 'boss_samurai'
            ? 'sword_clash'
            : kind === 'boss_fox'
              ? 'fire_whoosh'
              : kind === 'boss_catgod'
                ? 'laser_orbital'
                : 'void_warp';
        if (!this.playClip(clip, 0.56, 1.0 + Math.random() * 0.14)) this.playV143Fallback('boss_burst');
        break;
      }
      case 'boss_supernova':
        if (!this.playClip('boss_boom', 0.72, 0.96)) this.playV143Fallback('boss_supernova');
        break;
      default:
        this.playV143Fallback(ev);
        break;
    }
  }
}
