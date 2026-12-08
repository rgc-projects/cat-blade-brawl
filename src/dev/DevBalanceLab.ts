/**
 * 📊 《猫刃突围》数值与无尽模拟实验室面板（Dev Balance & Endless Lab UI）
 *
 * 工程隔离：
 * - 位于 src/dev/，仅由 DevVfxLab（import.meta.env.DEV）加载，正式包 0 字节。
 * - 提供：自由配装（6槽武器+阶数+超限 / 英雄 / 天赋 / 熟练度 / 祝福 / 圣遗物 / 商店模组）、
 *   章节与无尽 1~120 层任意跳波、木桩测试、AI风筝/手操/站桩对照、实时有效DPS/过量/限伤/EHP/回血面板、
 *   一键多波无尽扫描（含内联 SVG 曲线图）、A/B 基准对比与报告导出。
 */

import { ELEMENT_META, ELITE_AFFIX_META, ENEMIES, ITEMS, SYNERGIES, TIER_META, WEAPONS } from '@core/catalog';
import {
  BLESSINGS,
  CHAPTER_LIST,
  CHAPTERS,
  ENDLESS_APEX_BLESSINGS,
  getEndlessScaling,
  getWaveSpecForRun,
} from '@core/chapters';
import { GameEngine, InputState } from '@core/GameEngine';
import { HERO_LIST, HEROES } from '@core/heroes';
import { ChapterId, EnemyKind, GamePhase, HeroId, WeaponTag, WeaponTier } from '@core/types';
import {
  applySimBuildToEngine,
  cloneBuildConfig,
  CombatLedger,
  computeAutoKiteInput,
  ContinuousRunResult,
  ContinuousStrategyId,
  diffSnapshots,
  EndlessSweepResult,
  FixedStepAccumulator,
  formatContinuousRunMarkdown,
  formatSweepReportMarkdown,
  parseSimBuildJson,
  runChapterSweepSim,
  runContinuousProgressionSim,
  runEndlessSweepSim,
  runHeadlessWaveSim,
  sanitizeSimBuild,
  scaleSimBuildToWave,
  SIM_BUILD_PRESETS,
  SimBuildConfig,
  SimControlMode,
  SimScenario,
  TalentPresetId,
  TelemetrySnapshot,
  validateSimBuild,
  WaveSimResult,
} from './BalanceSimulator';

export const BALANCE_LAB_STYLE = `
.bal-sec {
  background: rgba(15, 23, 42, 0.72);
  border: 1px solid rgba(148, 163, 184, 0.16);
  border-radius: 9px;
  padding: 9px;
  margin-bottom: 8px;
}
.bal-sec-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11.5px;
  font-weight: 800;
  color: #7dd3fc;
  margin-bottom: 7px;
  gap: 6px;
}
.bal-sec-head .bal-sub {
  font-size: 10px;
  font-weight: 600;
  color: #94a3b8;
}
.bal-chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.bal-chip {
  padding: 4px 7px;
  border-radius: 6px;
  border: 1px solid rgba(148, 163, 184, 0.22);
  background: rgba(30, 41, 59, 0.78);
  color: #cbd5e1;
  font-size: 10.5px;
  font-weight: 700;
  cursor: pointer;
  transition: border-color 0.12s, background 0.12s, color 0.12s;
}
.bal-chip:hover { border-color: #38bdf8; color: #fff; }
.bal-chip.active {
  background: rgba(14, 165, 233, 0.26);
  border-color: #38bdf8;
  color: #e0f2fe;
}
.bal-chip.accent {
  background: rgba(245, 158, 11, 0.2);
  border-color: rgba(251, 191, 36, 0.55);
  color: #fde68a;
}
.bal-chip.accent:hover { background: rgba(245, 158, 11, 0.34); color: #fff; }
.bal-chip.purple {
  background: rgba(168, 85, 247, 0.2);
  border-color: rgba(192, 132, 252, 0.55);
  color: #e9d5ff;
}
.bal-chip.green {
  background: rgba(16, 185, 129, 0.22);
  border-color: rgba(52, 211, 153, 0.55);
  color: #a7f3d0;
}
.bal-chip.danger {
  background: rgba(244, 63, 94, 0.2);
  border-color: rgba(251, 113, 133, 0.55);
  color: #fecdd3;
}
.bal-row {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 6px;
}
.bal-row label {
  font-size: 10.5px;
  color: #94a3b8;
  white-space: nowrap;
}
.bal-input, .bal-select {
  background: rgba(15, 23, 42, 0.92);
  border: 1px solid rgba(148, 163, 184, 0.28);
  color: #f8fafc;
  border-radius: 6px;
  padding: 3px 6px;
  font-size: 11px;
  font-weight: 700;
  outline: none;
}
.bal-input:focus, .bal-select:focus { border-color: #38bdf8; }
.bal-range {
  flex: 1;
  accent-color: #38bdf8;
  cursor: pointer;
}
.bal-wslot {
  display: grid;
  grid-template-columns: 1fr auto auto auto;
  align-items: center;
  gap: 4px;
  padding: 4px 5px;
  border-radius: 6px;
  background: rgba(30, 41, 59, 0.65);
  border: 1px solid rgba(148, 163, 184, 0.14);
  margin-bottom: 4px;
}
.bal-wslot select { width: 100%; min-width: 0; }
.bal-mini-btn {
  padding: 2px 6px;
  border-radius: 5px;
  border: 1px solid rgba(148, 163, 184, 0.26);
  background: rgba(15, 23, 42, 0.85);
  color: #e2e8f0;
  font-size: 10.5px;
  font-weight: 800;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
}
.bal-mini-btn:hover { border-color: #38bdf8; color: #fff; }
.bal-stepper-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
}
.bal-stepper {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 3px;
  padding: 3px 5px;
  border-radius: 6px;
  background: rgba(30, 41, 59, 0.6);
  border: 1px solid rgba(148, 163, 184, 0.12);
  font-size: 10.5px;
}
.bal-stepper.has-count {
  border-color: rgba(56, 189, 248, 0.55);
  background: rgba(14, 165, 233, 0.14);
}
.bal-stepper-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: #e2e8f0;
  flex: 1;
}
.bal-stepper-ctrl {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  flex-shrink: 0;
}
.bal-stepper-val {
  min-width: 14px;
  text-align: center;
  font: 800 10.5px/1 monospace;
  color: #fde047;
}
.bal-fold-btn {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: transparent;
  border: none;
  color: #7dd3fc;
  font-size: 11.5px;
  font-weight: 800;
  cursor: pointer;
  padding: 0;
}
.bal-syn-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 5px;
}
.bal-syn-pill {
  font-size: 10px;
  font-weight: 700;
  padding: 2px 6px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.85);
  border: 1px solid rgba(148, 163, 184, 0.25);
  color: #cbd5e1;
}

/* 右侧画布浮层：实时战斗遥测面板 */
.bal-telemetry-dock {
  position: absolute;
  top: 46px;
  right: 12px;
  width: 320px;
  max-height: calc(100% - 102px);
  overflow-y: auto;
  z-index: 7;
  background: rgba(7, 11, 20, 0.88);
  border: 1px solid rgba(56, 189, 248, 0.36);
  border-radius: 11px;
  padding: 10px;
  backdrop-filter: blur(8px);
  box-shadow: 0 12px 32px rgba(2, 6, 23, 0.65);
  color: #e2e8f0;
  font-size: 11px;
}
.bal-telemetry-dock.hidden { display: none; }
.bal-telemetry-dock.collapsed {
  width: auto;
  max-height: none;
  padding: 6px 10px;
}
.bal-dock-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-bottom: 8px;
}
.bal-telemetry-dock.collapsed .bal-dock-head { margin-bottom: 0; }
.bal-dock-title {
  font-size: 11.5px;
  font-weight: 800;
  color: #f8fafc;
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.bal-kpi-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
  margin-bottom: 8px;
}
.bal-kpi {
  background: rgba(15, 23, 42, 0.86);
  border: 1px solid rgba(148, 163, 184, 0.16);
  border-radius: 7px;
  padding: 6px 8px;
}
.bal-kpi-lbl {
  font-size: 10px;
  color: #94a3b8;
  margin-bottom: 2px;
}
.bal-kpi-val {
  font: 800 15px/1.15 ui-monospace, Consolas, monospace;
  color: #38bdf8;
}
.bal-kpi-sub {
  font-size: 10px;
  color: #cbd5e1;
  margin-top: 2px;
}
.bal-alerts {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-bottom: 8px;
}
.bal-alert {
  padding: 4px 7px;
  border-radius: 6px;
  font-size: 10.5px;
  font-weight: 700;
}
.bal-alert.danger { background: rgba(244, 63, 94, 0.22); border: 1px solid rgba(251, 113, 133, 0.5); color: #fecdd3; }
.bal-alert.warn { background: rgba(245, 158, 11, 0.18); border: 1px solid rgba(251, 191, 36, 0.45); color: #fde68a; }
.bal-alert.good { background: rgba(16, 185, 129, 0.18); border: 1px solid rgba(52, 211, 153, 0.45); color: #a7f3d0; }

.bal-bar-item {
  margin-bottom: 5px;
}
.bal-bar-head {
  display: flex;
  justify-content: space-between;
  font-size: 10.5px;
  margin-bottom: 2px;
}
.bal-bar-track {
  height: 6px;
  border-radius: 999px;
  background: rgba(30, 41, 59, 0.9);
  overflow: hidden;
}
.bal-bar-fill {
  height: 100%;
  border-radius: 999px;
}
.bal-diff-box {
  background: rgba(30, 41, 59, 0.72);
  border: 1px solid rgba(168, 85, 247, 0.45);
  border-radius: 7px;
  padding: 6px 8px;
  margin-bottom: 8px;
  font-size: 10.5px;
}
.bal-pos { color: #34d399; font-weight: 800; }
.bal-neg { color: #fb7185; font-weight: 800; }

/* 右侧遥测面板：视图切换 & 敌方全量数值档案 */
.bal-dock-tabs {
  display: flex;
  gap: 4px;
  margin-bottom: 7px;
}
.bal-dock-tab {
  flex: 1;
  border: 1px solid rgba(148, 163, 184, 0.24);
  background: rgba(15, 23, 42, 0.72);
  color: #94a3b8;
  border-radius: 6px;
  padding: 3px 6px;
  font-size: 10.5px;
  font-weight: 700;
  cursor: pointer;
}
.bal-dock-tab.active {
  background: rgba(14, 165, 233, 0.24);
  border-color: rgba(56, 189, 248, 0.65);
  color: #e0f2fe;
}
.bal-dock-tab.enemy.active {
  background: rgba(244, 63, 94, 0.22);
  border-color: rgba(251, 113, 133, 0.68);
  color: #ffe4e6;
}
.bal-enemy-sec {
  margin-top: 8px;
  padding-top: 7px;
  border-top: 1px solid rgba(251, 113, 133, 0.26);
}
.bal-enemy-sec.standalone {
  margin-top: 0;
  padding-top: 0;
  border-top: none;
}
.bal-enemy-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 10.5px;
  font-weight: 800;
  color: #fda4af;
  margin-bottom: 5px;
}
.bal-enemy-scale-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 8px;
  font-size: 10px;
  color: #cbd5e1;
  background: rgba(15, 23, 42, 0.78);
  border: 1px solid rgba(148, 163, 184, 0.16);
  border-radius: 6px;
  padding: 5px 7px;
  margin-bottom: 6px;
}
.bal-enemy-boss-card {
  background: linear-gradient(135deg, rgba(69, 10, 26, 0.62), rgba(15, 23, 42, 0.88));
  border: 1px solid rgba(251, 113, 133, 0.52);
  border-radius: 8px;
  padding: 7px 8px;
  margin-bottom: 6px;
  font-size: 10px;
}
.bal-enemy-boss-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  font-weight: 800;
  color: #fecdd3;
  margin-bottom: 4px;
}
.bal-enemy-kv-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px 6px;
  margin-top: 4px;
}
.bal-enemy-kv {
  background: rgba(7, 11, 20, 0.6);
  border: 1px solid rgba(148, 163, 184, 0.14);
  border-radius: 5px;
  padding: 3px 6px;
  line-height: 1.35;
}
.bal-enemy-kv b {
  color: #f8fafc;
  font-family: ui-monospace, Consolas, monospace;
}
.bal-enemy-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.bal-enemy-row {
  background: rgba(15, 23, 42, 0.78);
  border: 1px solid rgba(148, 163, 184, 0.15);
  border-radius: 6px;
  padding: 5px 7px;
  font-size: 10px;
  line-height: 1.38;
}
.bal-enemy-row.elite {
  border-color: rgba(251, 191, 36, 0.45);
  background: rgba(66, 32, 6, 0.34);
}
.bal-enemy-row-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 4px;
  font-weight: 800;
  color: #f1f5f9;
}
.bal-enemy-pill {
  display: inline-block;
  padding: 0 5px;
  border-radius: 4px;
  font-size: 9.5px;
  font-weight: 800;
  background: rgba(148, 163, 184, 0.18);
  color: #cbd5e1;
}
.bal-enemy-pill.elite { background: rgba(245, 158, 11, 0.25); color: #fde68a; }
.bal-enemy-pill.def { background: rgba(56, 189, 248, 0.2); color: #7dd3fc; }
.bal-enemy-pill.vuln { background: rgba(244, 63, 94, 0.24); color: #fda4af; }

/* 底部多波扫描结果抽屉 */
.bal-sweep-modal {
  position: absolute;
  left: 12px;
  right: 344px;
  bottom: 48px;
  max-height: 58%;
  overflow-y: auto;
  z-index: 8;
  background: rgba(7, 11, 20, 0.94);
  border: 1px solid rgba(56, 189, 248, 0.45);
  border-radius: 11px;
  padding: 12px;
  backdrop-filter: blur(8px);
  box-shadow: 0 16px 40px rgba(2, 6, 23, 0.75);
  color: #e2e8f0;
  font-size: 11px;
}
.bal-sweep-modal.hidden { display: none; }
.bal-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 11px;
  margin-top: 8px;
}
.bal-table th, .bal-table td {
  padding: 5px 6px;
  border-bottom: 1px solid rgba(148, 163, 184, 0.16);
  text-align: right;
  white-space: nowrap;
}
.bal-table th:first-child, .bal-table td:first-child,
.bal-table th:nth-child(2), .bal-table td:nth-child(2),
.bal-table th:last-child, .bal-table td:last-child { text-align: left; }
.bal-table th { color: #7dd3fc; font-weight: 800; }
.bal-svg-wrap {
  margin-top: 8px;
  background: rgba(15, 23, 42, 0.78);
  border: 1px solid rgba(148, 163, 184, 0.16);
  border-radius: 8px;
  padding: 6px;
}

/* 画布中央实时战局结算浮卡（通关 / 阵亡详细诊断） */
.bal-result-card {
  position: absolute;
  top: 50%;
  left: calc(50% - 155px);
  transform: translate(-50%, -50%);
  width: 410px;
  max-width: calc(100% - 370px);
  z-index: 9;
  background: rgba(7, 11, 20, 0.94);
  border: 1.5px solid rgba(56, 189, 248, 0.55);
  border-radius: 13px;
  padding: 14px 16px;
  backdrop-filter: blur(10px);
  box-shadow: 0 20px 52px rgba(2, 6, 23, 0.85);
  color: #f8fafc;
  font-size: 11.5px;
}
.bal-result-card.hidden { display: none; }
.bal-result-card.defeat {
  border-color: rgba(251, 113, 133, 0.72);
  box-shadow: 0 20px 52px rgba(136, 19, 55, 0.35);
}
.bal-result-card.victory {
  border-color: rgba(52, 211, 153, 0.72);
  box-shadow: 0 20px 52px rgba(6, 78, 59, 0.35);
}
.bal-res-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 7px;
  margin: 10px 0;
}
.bal-res-box {
  background: rgba(15, 23, 42, 0.86);
  border: 1px solid rgba(148, 163, 184, 0.18);
  border-radius: 8px;
  padding: 7px 9px;
}
.bal-res-lbl { font-size: 10px; color: #94a3b8; }
.bal-res-val { font: 800 15px/1.2 ui-monospace, Consolas, monospace; margin-top: 2px; }

/* 实机式实时血量 & Boss 大血条 HUD（复刻正式关卡观感） */
.bal-live-hud {
  position: absolute;
  top: 74px;
  left: 12px;
  right: 344px;
  z-index: 6;
  pointer-events: none;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.bal-live-hud.hidden { display: none; }
.bal-player-bar-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.bal-hp-card {
  min-width: 220px;
  max-width: 280px;
  background: rgba(7, 11, 20, 0.82);
  border: 1px solid rgba(56, 189, 248, 0.35);
  border-radius: 9px;
  padding: 6px 9px;
  backdrop-filter: blur(6px);
}
.bal-hp-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
  font-weight: 800;
  color: #f8fafc;
  margin-bottom: 4px;
}
.bal-hp-track {
  position: relative;
  height: 11px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.95);
  border: 1px solid rgba(148, 163, 184, 0.25);
  overflow: hidden;
}
.bal-hp-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #10b981, #34d399);
  transition: width 0.08s linear;
}
.bal-hp-fill.mid { background: linear-gradient(90deg, #f59e0b, #fbbf24); }
.bal-hp-fill.low { background: linear-gradient(90deg, #e11d48, #fb7185); }
.bal-hp-sub {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 4px;
  font-size: 10px;
  color: #cbd5e1;
}
.bal-boss-bar {
  max-width: 460px;
  background: rgba(15, 10, 24, 0.86);
  border: 1px solid rgba(244, 63, 94, 0.55);
  border-radius: 10px;
  padding: 7px 11px;
  backdrop-filter: blur(6px);
  box-shadow: 0 8px 24px rgba(136, 19, 55, 0.28);
}
.bal-boss-bar.hidden { display: none; }
.bal-boss-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11.5px;
  font-weight: 800;
  color: #fecdd3;
  margin-bottom: 4px;
}
.bal-boss-track {
  position: relative;
  height: 13px;
  border-radius: 999px;
  background: rgba(24, 16, 34, 0.96);
  border: 1px solid rgba(251, 113, 133, 0.4);
  overflow: hidden;
}
.bal-boss-fill {
  height: 100%;
  background: linear-gradient(90deg, #e11d48, #f97316, #fbbf24);
  transition: width 0.08s linear;
}
.bal-boss-tick {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 1.5px;
  background: rgba(255, 255, 255, 0.65);
}
`;

export interface BalanceLabController {
  activate: () => void;
  deactivate: () => void;
  renderSidebar: (panelEl: HTMLDivElement) => void;
  getInput: (manualInput: InputState) => InputState;
  beforeStep: () => void;
  afterStep: (dt: number) => void;
  stepLive: (frameDt: number, getManualInput: () => InputState) => number;
  getHudSummary: () => string;
  getConfig: () => SimBuildConfig;
  isDockCollapsed: () => boolean;
}

function fmtNum(v: number): string {
  if (!Number.isFinite(v)) return '0';
  if (Math.abs(v) >= 1_000_000) return `${(v / 1_000_000).toFixed(2)}M`;
  if (Math.abs(v) >= 10_000) return `${(v / 1_000).toFixed(1)}k`;
  return Math.round(v).toLocaleString('en-US');
}

function renderSweepSvg(sweep: EndlessSweepResult): string {
  const rows = sweep.rows;
  if (rows.length < 2) return '';
  const w = 520;
  const h = 128;
  const padL = 44;
  const padR = 14;
  const padT = 14;
  const padB = 22;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;
  const maxDps = Math.max(100, ...rows.map((r) => r.snapshot.effectiveDps));
  const xOf = (i: number) => padL + (i / (rows.length - 1)) * innerW;
  const yDps = (v: number) => padT + innerH - (v / maxDps) * innerH;
  const yHp = (pct: number) => padT + innerH - (Math.max(0, Math.min(100, pct)) / 100) * innerH;

  const dpsPts = rows.map((r, i) => `${xOf(i).toFixed(1)},${yDps(r.snapshot.effectiveDps).toFixed(1)}`).join(' ');
  const hpPts = rows.map((r, i) => `${xOf(i).toFixed(1)},${yHp(r.snapshot.minHpPct).toFixed(1)}`).join(' ');
  const dots = rows
    .map((r, i) => {
      const cx = xOf(i).toFixed(1);
      const cy = yDps(r.snapshot.effectiveDps).toFixed(1);
      const col = r.cleared ? '#34d399' : r.timedOut ? '#fbbf24' : '#fb7185';
      return `<circle cx="${cx}" cy="${cy}" r="3.6" fill="${col}" stroke="#0f172a" stroke-width="1.2"/>
              <text x="${cx}" y="${h - 6}" text-anchor="middle" fill="#94a3b8" font-size="9">W${r.waveNumber}</text>`;
    })
    .join('');

  return `
    <div class="bal-svg-wrap">
      <div style="display:flex;justify-content:space-between;font-size:10px;color:#94a3b8;margin-bottom:2px;">
        <span>曲线图：<span style="color:#38bdf8;">━ 有效 DPS</span> · <span style="color:#a78bfa;">┅ 最低血线%</span>（绿点过关 / 红点阵亡 / 黄点超时）</span>
        <span>峰值 DPS: ${fmtNum(maxDps)}</span>
      </div>
      <svg viewBox="0 0 ${w} ${h}" style="width:100%;height:120px;display:block;">
        <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + innerH}" stroke="rgba(148,163,184,0.28)"/>
        <line x1="${padL}" y1="${padT + innerH}" x2="${w - padR}" y2="${padT + innerH}" stroke="rgba(148,163,184,0.28)"/>
        <text x="${padL - 4}" y="${padT + 8}" text-anchor="end" fill="#64748b" font-size="9">${fmtNum(maxDps)}</text>
        <text x="${padL - 4}" y="${padT + innerH}" text-anchor="end" fill="#64748b" font-size="9">0</text>
        <polyline fill="none" stroke="#a78bfa" stroke-width="1.6" stroke-dasharray="4 3" points="${hpPts}"/>
        <polyline fill="none" stroke="#38bdf8" stroke-width="2.2" points="${dpsPts}"/>
        ${dots}
      </svg>
    </div>
  `;
}

export function createDevBalanceLab(opts: {
  stageEl: HTMLElement;
  getEngine: () => GameEngine | null;
  onSyncChapter?: (chapterId: ChapterId) => void;
  onStatusChanged?: () => void;
  onDockToggle?: (collapsed: boolean) => void;
}): BalanceLabController {
  let config: SimBuildConfig = cloneBuildConfig(SIM_BUILD_PRESETS.mid_w15);
  /** V1.47 跳波自动同步发育开关：开启后切换波次/模式时，武器阶数、超限、模组、圣遗物与金币随目标波次自动成长或降级 */
  let autoScaleOnWave = true;
  let active = false;
  let dockCollapsed = false;
  let dockViewMode: 'all' | 'player' | 'enemy' = 'all';
  let foldRelics = true;
  let foldBlessings = false;
  let foldItems = false;
  let lastHudFlush = 0;
  let lastLiveBarFlush = 0;
  let baselineSnapshot: TelemetrySnapshot | null = null;
  let baselineLabel = '';
  let lastSweep: EndlessSweepResult | null = null;
  let lastSingleSim: WaveSimResult | null = null;
  let lastContinuousSim: ContinuousRunResult | null = null;
  let sidebarHost: HTMLDivElement | null = null;
  let waveStartGold = 0;
  let liveResultShown = false;
  let dockExportToast = '';
  let dockExportToastUntil = 0;

  function copyTextSafe(text: string): Promise<boolean> {
    if (navigator.clipboard?.writeText) {
      return navigator.clipboard.writeText(text).then(
        () => true,
        () => fallbackCopyText(text),
      );
    }
    return Promise.resolve(fallbackCopyText(text));
  }

  function fallbackCopyText(text: string): boolean {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      ta.style.pointerEvents = 'none';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }

  function downloadJsonFile(fileName: string, data: unknown): void {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function flashDockToast(msg: string): void {
    dockExportToast = msg;
    dockExportToastUntil = performance.now() + 1800;
    renderTelemetryDock(true);
  }

  const ledger = new CombatLedger();

  // 创建右侧实时遥测浮层、底部无尽扫描结果抽屉与中央战局结算浮卡
  const dockEl = document.createElement('div');
  dockEl.id = 'dev-bal-telemetry-dock';
  dockEl.className = 'bal-telemetry-dock hidden';
  opts.stageEl.appendChild(dockEl);

  const sweepEl = document.createElement('div');
  sweepEl.id = 'dev-bal-sweep-modal';
  sweepEl.className = 'bal-sweep-modal hidden';
  opts.stageEl.appendChild(sweepEl);

  const resultEl = document.createElement('div');
  resultEl.id = 'dev-bal-result-card';
  resultEl.className = 'bal-result-card hidden';
  opts.stageEl.appendChild(resultEl);

  const liveHudEl = document.createElement('div');
  liveHudEl.id = 'dev-bal-live-hud';
  liveHudEl.className = 'bal-live-hud hidden';
  liveHudEl.innerHTML = `
    <div class="bal-player-bar-row">
      <div class="bal-hp-card">
        <div class="bal-hp-head">
          <span id="bal-live-hp-lbl">❤️ HP 100 / 100</span>
          <span id="bal-live-shield" style="color:#67e8f9"></span>
        </div>
        <div class="bal-hp-track"><div class="bal-hp-fill" id="bal-live-hp-fill" style="width:100%"></div></div>
        <div class="bal-hp-sub">
          <span id="bal-live-skill">⚡ 奥义就绪</span>
          <span id="bal-live-meta">⏱ 0.0s · 💀 0 · 🪙 0</span>
        </div>
      </div>
    </div>
    <div class="bal-boss-bar hidden" id="bal-live-boss-box">
      <div class="bal-boss-head">
        <span id="bal-live-boss-name">👑 Boss</span>
        <span id="bal-live-boss-hp">0 / 0</span>
      </div>
      <div class="bal-boss-track">
        <div class="bal-boss-fill" id="bal-live-boss-fill" style="width:100%"></div>
        <div class="bal-boss-tick" style="left:70%"></div>
        <div class="bal-boss-tick" style="left:35%"></div>
      </div>
    </div>
  `;
  opts.stageEl.appendChild(liveHudEl);

  const liveHpLbl = liveHudEl.querySelector<HTMLSpanElement>('#bal-live-hp-lbl')!;
  const liveShieldEl = liveHudEl.querySelector<HTMLSpanElement>('#bal-live-shield')!;
  const liveHpFill = liveHudEl.querySelector<HTMLDivElement>('#bal-live-hp-fill')!;
  const liveSkillEl = liveHudEl.querySelector<HTMLSpanElement>('#bal-live-skill')!;
  const liveMetaEl = liveHudEl.querySelector<HTMLSpanElement>('#bal-live-meta')!;
  const liveBossBox = liveHudEl.querySelector<HTMLDivElement>('#bal-live-boss-box')!;
  const liveBossName = liveHudEl.querySelector<HTMLSpanElement>('#bal-live-boss-name')!;
  const liveBossHp = liveHudEl.querySelector<HTMLSpanElement>('#bal-live-boss-hp')!;
  const liveBossFill = liveHudEl.querySelector<HTMLDivElement>('#bal-live-boss-fill')!;

  function updateLiveCombatBars(force = false): void {
    if (!active) return;
    const now = performance.now();
    if (!force && now - lastLiveBarFlush < 60) return;
    lastLiveBarFlush = now;

    const engine = opts.getEngine();
    if (!engine) return;
    const maxHp = Math.max(1, Math.round(engine.stats.maxHp));
    const hp = Math.max(0, Math.round(engine.playerHp));
    const pct = Math.max(0, Math.min(100, (hp / maxHp) * 100));
    liveHpLbl.textContent = `❤️ ${hp} / ${maxHp} (${Math.round(pct)}%)`;
    liveShieldEl.textContent = engine.playerShieldCharges > 0 ? `🛡️×${engine.playerShieldCharges}` : '';
    liveHpFill.style.width = `${pct.toFixed(1)}%`;
    liveHpFill.className = `bal-hp-fill${pct <= 28 ? ' low' : pct <= 58 ? ' mid' : ''}`;
    const heroSkillName = engine.getActiveHero().skill.name;
    const activeUlt = engine.getActiveUltRemaining();
    liveSkillEl.textContent = activeUlt
      ? `✨ ${heroSkillName} ${activeUlt.life.toFixed(1)}s`
      : engine.dashCooldown <= 0.05
        ? `⚡ ${heroSkillName} 就绪`
        : `⏳ ${heroSkillName} ${engine.dashCooldown.toFixed(1)}s`;
    liveMetaEl.textContent = `⏱ ${Math.max(0, engine.waveTimeLeft).toFixed(1)}s · 💀 ${engine.totalKills} · 🪙 ${engine.gold}`;

    const boss = engine.getActiveBoss();
    if (boss) {
      liveBossBox.classList.remove('hidden');
      const bPct = Math.max(0, Math.min(100, (boss.hp / Math.max(1, boss.maxHp)) * 100));
      const bName = ENEMIES[boss.kind]?.name ?? boss.kind;
      const pylonTag = boss.kind === 'boss_catgod' && engine.hasActiveBossPylon() ? ' · 🛡️护盾塔减伤' : '';
      const phaseTag = `P${boss.bossPhase ?? 1}`;
      liveBossName.textContent = `👑 ${bName} [${phaseTag}]${pylonTag}`;
      liveBossHp.textContent = `${fmtNum(boss.hp)} / ${fmtNum(boss.maxHp)} (${Math.round(bPct)}%)`;
      liveBossFill.style.width = `${bPct.toFixed(1)}%`;
    } else {
      liveBossBox.classList.add('hidden');
    }
  }

  // 阻止浮层点击穿透到画布刷怪
  dockEl.addEventListener('click', (e) => e.stopPropagation());
  sweepEl.addEventListener('click', (e) => e.stopPropagation());
  resultEl.addEventListener('click', (e) => e.stopPropagation());

  function hideResultCard(): void {
    liveResultShown = false;
    resultEl.classList.add('hidden');
  }

  function showLiveResultCard(engine: GameEngine): void {
    if (liveResultShown) return;
    liveResultShown = true;
    const snap = ledger.getSnapshot(engine, config);
    const spec = getWaveSpecForRun(config.chapterId, engine.waveIndex, config.endless);
    const isDefeat = engine.phase === 'defeat' || snap.died;
    const modePrefix = config.endless ? '无尽' : CHAPTERS[config.chapterId].code;
    const topSrc = snap.sources[0]
      ? `${snap.sources[0].label} (${snap.sources[0].sharePct.toFixed(0)}%)`
      : '—';
    const goldEarned = Math.max(0, engine.gold - waveStartGold);
    const nextWaveAllowed =
      config.endless || config.waveNumber < CHAPTERS[config.chapterId].waves.length;

    resultEl.className = `bal-result-card ${isDefeat ? 'defeat' : 'victory'}`;
    resultEl.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
        <div style="font-size:15px;font-weight:900;color:${isDefeat ? '#fb7185' : '#34d399'};">
          ${isDefeat ? '💀 已被击败' : '✅ 本波通关'} · ${modePrefix} W${engine.waveIndex + 1} ${spec.title}
        </div>
        <button class="bal-mini-btn" id="bal-res-close">✕</button>
      </div>
      <div style="margin-top:4px;font-size:11px;color:#cbd5e1;">
        ${
          isDefeat
            ? `存活 <b style="color:#fde047">${snap.elapsedSec.toFixed(1)}s</b> · 致命一击实扣 <b style="color:#fb7185">-${fmtNum(snap.lastHitTaken)}</b>（税前 ${fmtNum(snap.lastHitRaw)}）· 护甲减伤 ${snap.armorPct.toFixed(0)}%`
            : `通关耗时 <b style="color:#34d399">${snap.elapsedSec.toFixed(1)}s</b>${snap.bossTtkSec !== null ? ` · Boss TTK <b style="color:#fde047">${snap.bossTtkSec}s</b>` : ''} · 最低血线 <b style="color:${snap.minHpPct < 25 ? '#fb7185' : '#34d399'}">${snap.minHpPct}%</b>`
        }
      </div>
      ${
        snap.bossMaxHp > 0 && isDefeat
          ? `<div style="margin-top:5px;padding:5px 8px;border-radius:7px;background:rgba(244,63,94,0.16);border:1px solid rgba(251,113,133,0.4);font-size:11px;">
               👑 Boss 残血：<b style="color:#fda4af">${fmtNum(snap.bossRemainingHp)} / ${fmtNum(snap.bossMaxHp)} (${snap.bossRemainingHpPct}%)</b>（已打掉 ${100 - snap.bossRemainingHpPct}%）
             </div>`
          : ''
      }
      <div class="bal-res-grid">
        <div class="bal-res-box">
          <div class="bal-res-lbl">有效 DPS / 总有效伤害</div>
          <div class="bal-res-val" style="color:#38bdf8">${fmtNum(snap.effectiveDps)}/s</div>
          <div style="font-size:10px;color:#94a3b8">总伤 ${fmtNum(snap.totalEffectiveDamage)} · 击杀 ${snap.killsTotal}</div>
        </div>
        <div class="bal-res-box">
          <div class="bal-res-lbl">承伤 & 防御统计</div>
          <div class="bal-res-val" style="color:${isDefeat ? '#fb7185' : '#34d399'}">EHP ${fmtNum(snap.ehp)}</div>
          <div style="font-size:10px;color:#94a3b8">受击 ${snap.hitsTaken} · 闪 ${snap.hitsDodged} · 盾 ${snap.hitsShielded} · 总承 ${fmtNum(snap.totalDamageTaken)}</div>
        </div>
        <div class="bal-res-box">
          <div class="bal-res-lbl">有效回血 / 溢疗</div>
          <div class="bal-res-val" style="color:#a78bfa">+${fmtNum(snap.totalHealEffective)}</div>
          <div style="font-size:10px;color:#94a3b8">暴击${Math.round(snap.healBySource.crit)} 技${Math.round(snap.healBySource.skill)} 溢疗${fmtNum(snap.totalOverheal)}</div>
        </div>
        <div class="bal-res-box">
          <div class="bal-res-lbl">头号输出 / 金币收益</div>
          <div class="bal-res-val" style="font-size:12.5px;color:#fde047">${topSrc}</div>
          <div style="font-size:10px;color:#94a3b8">金币 +${goldEarned} · 限伤损 ${snap.hitCapLossPct.toFixed(0)}%</div>
        </div>
      </div>
      <div class="bal-alerts" style="margin-bottom:8px;">
        ${snap.alerts.map((a) => `<div class="bal-alert ${a.level}">${a.level === 'danger' ? '🔴' : a.level === 'warn' ? '🟡' : '🟢'} ${a.text}</div>`).join('')}
      </div>
      <div class="bal-chip-row" style="justify-content:flex-end;">
        <button class="bal-chip accent" id="bal-res-copy-md" title="一键复制本局完整 Markdown 战报（含配装、我方承伤回血、敌方与 Boss 全量数据）">📋 复制战报</button>
        <button class="bal-chip" id="bal-res-export-json" title="下载结构化 JSON 文件用于 Python / Excel 深度分析">💾 导出JSON</button>
        <button class="bal-chip purple" id="bal-res-pin">📌 钉为基准A</button>
        ${isDefeat && !config.godMode ? '<button class="bal-chip accent" id="bal-res-god">🛡 无敌重开</button>' : ''}
        <button class="bal-chip" id="bal-res-retry">↻ 重开本波</button>
        ${!isDefeat && nextWaveAllowed ? `<button class="bal-chip green" id="bal-res-next">▶ 下一波 (W${config.waveNumber + 1})</button>` : ''}
      </div>
    `;

    resultEl.querySelector('#bal-res-close')?.addEventListener('click', () => resultEl.classList.add('hidden'));
    resultEl.querySelector('#bal-res-copy-md')?.addEventListener('click', (ev) => {
      const btn = ev.currentTarget as HTMLButtonElement;
      const bundle = buildLiveRunExport(engine, snap, spec);
      void copyTextSafe(bundle.markdown).then((ok) => {
        btn.textContent = ok ? '✅ 已复制战报' : '⚠ 复制失败';
        setTimeout(() => {
          btn.textContent = '📋 复制战报';
        }, 1600);
      });
    });
    resultEl.querySelector('#bal-res-export-json')?.addEventListener('click', (ev) => {
      const btn = ev.currentTarget as HTMLButtonElement;
      const bundle = buildLiveRunExport(engine, snap, spec);
      downloadJsonFile(bundle.fileName, bundle.json);
      btn.textContent = '✅ 已下载JSON';
      setTimeout(() => {
        btn.textContent = '💾 导出JSON';
      }, 1600);
    });
    resultEl.querySelector('#bal-res-retry')?.addEventListener('click', () => launchLiveWave());
    resultEl.querySelector('#bal-res-god')?.addEventListener('click', () => {
      config.godMode = true;
      if (sidebarHost) renderSidebar(sidebarHost);
      launchLiveWave();
    });
    resultEl.querySelector('#bal-res-pin')?.addEventListener('click', () => {
      baselineSnapshot = snap;
      baselineLabel = `${config.name} (W${engine.waveIndex + 1})`;
      renderTelemetryDock(true);
    });
    resultEl.querySelector('#bal-res-next')?.addEventListener('click', () => {
      const nextWave = config.waveNumber + 1;
      config = autoScaleOnWave ? scaleSimBuildToWave(config, nextWave, config.endless) : { ...config, waveNumber: nextWave };
      if (sidebarHost) renderSidebar(sidebarHost);
      launchLiveWave();
    });
  }

  const fixedStepper = new FixedStepAccumulator(1 / 60);

  function launchLiveWave(): void {
    const engine = opts.getEngine();
    if (!engine) return;
    hideResultCard();
    fixedStepper.reset();
    applySimBuildToEngine(engine, config);
    waveStartGold = engine.gold;
    ledger.reset(engine.stats.maxHp);
    engine.onCombatTelemetry = (ev) => ledger.record(ev);
    opts.onSyncChapter?.(config.chapterId);
    opts.onStatusChanged?.();
    updateLiveCombatBars(true);
    renderTelemetryDock(true);
  }

  /** 计算本波与场上实时敌方全量数值档案（血量、防御/减伤、攻击力、技能伤害、移速与波次倍率） */
  function buildEnemyIntelHtml(
    engine: GameEngine,
    spec: ReturnType<typeof getWaveSpecForRun>,
    armorPct: number,
    standalone: boolean,
  ): string {
    const ch = CHAPTERS[engine.chapterId];
    const waveIdx = engine.waveIndex;
    const isEndless = engine.endlessMode;
    const useEarlyRamp = !isEndless && engine.chapterId === 'bamboo';
    const earlyRamp = useEarlyRamp ? (waveIdx === 0 ? 0.72 : waveIdx === 1 ? 0.88 : 1) : 1;
    const hpWaveIdx = isEndless ? Math.min(waveIdx, 29) : waveIdx;
    const baseChapterHpMult = isEndless ? 1.0 : ch.hpMult;
    const baseChapterDmgMult = isEndless ? 1.15 : ch.dmgMult;
    const baseWaveDmgRamp = isEndless ? 1 + Math.min(waveIdx, 9) * 0.06 : 1 + waveIdx * 0.11;
    const earlyDmgFactor = useEarlyRamp && waveIdx === 0 ? 0.8 : 1;
    const speedMult = Math.min(2.1, 1 + waveIdx * 0.026);
    const nightmareSpeedBoost = !isEndless && engine.chapterId === 'void' && waveIdx >= 3 ? 1.06 : 1;

    const endlessNorm = isEndless ? getEndlessScaling(waveIdx, engine.endlessBossKills, 'normal') : { hpMult: 1, dmgMult: 1 };
    const endlessElite = isEndless ? getEndlessScaling(waveIdx, engine.endlessBossKills, 'elite') : { hpMult: 1, dmgMult: 1 };
    const endlessBoss = isEndless ? getEndlessScaling(waveIdx, engine.endlessBossKills, 'boss') : { hpMult: 1, dmgMult: 1 };

    const normWaveCurve = (1 + hpWaveIdx * 0.22 + Math.pow(Math.max(0, hpWaveIdx - 2), 1.38) * 0.1) * earlyRamp;
    const bossWaveCurve = 1 + hpWaveIdx * 0.3;

    const normHpMult = normWaveCurve * baseChapterHpMult * endlessNorm.hpMult;
    const eliteHpMult = normWaveCurve * baseChapterHpMult * endlessElite.hpMult * 12;
    const bossHpMult = bossWaveCurve * baseChapterHpMult * endlessBoss.hpMult;
    const normDmgMult = baseWaveDmgRamp * baseChapterDmgMult * endlessNorm.dmgMult * earlyDmgFactor;
    const eliteDmgMult = baseWaveDmgRamp * baseChapterDmgMult * endlessElite.dmgMult * earlyDmgFactor * 1.45;
    const bossDmgMult = baseWaveDmgRamp * baseChapterDmgMult * endlessBoss.dmgMult * earlyDmgFactor;

    const armorFactor = Math.max(0.25, 1 - armorPct / 100);
    const afterArmor = (raw: number): number => Math.max(1, Math.round(raw * armorFactor));
    const fmtHit = (raw: number): string => `${fmtNum(raw)}<span style="color:#94a3b8">(实${fmtNum(afterArmor(raw))})</span>`;

    const aliveEnemies = engine.enemies.filter((e) => e.hp > 0);
    const aliveBoss = engine.getActiveBoss();
    const alivePylons = aliveEnemies.filter((e) => e.bossPylon);
    const aliveElites = aliveEnemies.filter((e) => !e.isBoss && e.isElite);
    const aliveNormals = aliveEnemies.filter((e) => !e.isBoss && !e.isElite && !e.bossPylon);

    // 1. 首领全维数值卡片（在场实时优先；若本波配了 Boss 但未在场/已击破，则回退理论配置值）
    let bossCardHtml = '';
    const bossKind = aliveBoss?.kind ?? spec.bossKind;
    if (bossKind && ENEMIES[bossKind]) {
      const bDef = ENEMIES[bossKind];
      const bMaxHp = aliveBoss ? aliveBoss.maxHp : Math.max(8, Math.round(bDef.baseHp * bossHpMult));
      const bHp = aliveBoss ? Math.max(0, Math.round(aliveBoss.hp)) : 0;
      const bPct = bMaxHp > 0 ? Math.round((bHp / bMaxHp) * 100) : 0;
      const bDmg = aliveBoss ? aliveBoss.damage : Math.round(bDef.damage * bossDmgMult);
      const bSpd = Math.round(aliveBoss ? aliveBoss.speed : bDef.speed * speedMult);
      const bRad = aliveBoss ? aliveBoss.radius : bDef.radius;
      const bPhase = aliveBoss?.bossPhase ?? 1;
      const hitCap = Math.max(14, Math.round(bMaxHp * 0.045));
      const gateP2 = Math.floor(bMaxHp * 0.7);
      const gateP3 = Math.floor(bMaxHp * 0.35);

      const defTags: string[] = [];
      if (aliveBoss?.phaseTransitionTimer && aliveBoss.phaseTransitionTimer > 0) {
        defTags.push(`<span class="bal-enemy-pill def">转场减伤 85% (${aliveBoss.phaseTransitionTimer.toFixed(1)}s)</span>`);
      }
      if (bossKind === 'boss_catgod' && engine.hasActiveBossPylon()) {
        const pylonHp = alivePylons[0] ? fmtNum(alivePylons[0].maxHp) : fmtNum(Math.round(bMaxHp * 0.04));
        defTags.push(`<span class="bal-enemy-pill def">护盾塔减伤 60% (${alivePylons.length}座·${pylonHp}HP)</span>`);
      } else if (bossKind === 'boss_catgod') {
        defTags.push(`<span class="bal-enemy-pill">P2/P3护盾塔 60%减伤(塔血4%/3%)</span>`);
      }
      if (aliveBoss?.bossBreakTimer && aliveBoss.bossBreakTimer > 0) {
        defTags.push(`<span class="bal-enemy-pill vuln">副官破防 +22%易伤(${aliveBoss.bossBreakTimer.toFixed(1)}s)</span>`);
      }
      if (aliveBoss?.shatterTimer && aliveBoss.shatterTimer > 0) {
        defTags.push(`<span class="bal-enemy-pill vuln">磁锁破甲 +25%易伤</span>`);
      }
      if (defTags.length === 0) {
        defTags.push('<span class="bal-enemy-pill">常规 0%减伤</span>');
      }

      const bossSkillLines: string[] = [];
      if (bossKind === 'boss_samurai') {
        bossSkillLines.push(`贴身/冲刺斩: <b>${fmtHit(bDmg)}</b>`);
        bossSkillLines.push(`剑气弹幕(0.76×): <b>${fmtHit(Math.round(bDmg * 0.76))}</b>`);
        bossSkillLines.push(`血樱地裂圈(0.88×): <b>${fmtHit(Math.round(bDmg * 0.88))}</b>`);
        bossSkillLines.push(`P2/P3双旋激光(0.85×): <b>${fmtHit(Math.round(bDmg * 0.85))}</b>`);
      } else if (bossKind === 'boss_fox') {
        bossSkillLines.push(`贴身/甩尾: <b>${fmtHit(bDmg)}</b>`);
        bossSkillLines.push(`九尾狐火弹(0.78×): <b>${fmtHit(Math.round(bDmg * 0.78))}</b>`);
        bossSkillLines.push(`爆裂狐火阵(0.90×): <b>${fmtHit(Math.round(bDmg * 0.9))}</b>`);
        bossSkillLines.push(`P2/P3炎柱旋光(0.85×): <b>${fmtHit(Math.round(bDmg * 0.85))}</b>`);
      } else {
        bossSkillLines.push(`贴身/冲撞: <b>${fmtHit(bDmg)}</b>`);
        bossSkillLines.push(`星核弹幕(0.78×): <b>${fmtHit(Math.round(bDmg * 0.78))}</b>`);
        bossSkillLines.push(`卫星轰炸圈(0.90×): <b>${fmtHit(Math.round(bDmg * 0.9))}</b>`);
        bossSkillLines.push(`4向天基激光(0.88×): <b>${fmtHit(Math.round(bDmg * 0.88))}</b>`);
      }

      bossCardHtml = `
        <div class="bal-enemy-boss-card">
          <div class="bal-enemy-boss-head">
            <span>👑 ${bDef.name} ${aliveBoss ? `[P${bPhase}]` : '[本波首领·已离场]'}</span>
            <span style="font-family:ui-monospace,Consolas,monospace;color:#fde68a">${aliveBoss ? `${fmtNum(bHp)}/${fmtNum(bMaxHp)} (${bPct}%)` : `满血 ${fmtNum(bMaxHp)}`}</span>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:4px;">
            ${defTags.join('')}
            <span class="bal-enemy-pill">单击限伤 ≤${fmtNum(hitCap)}(4.5%)</span>
            <span class="bal-enemy-pill">锁血阀 70%:${fmtNum(gateP2)} / 35%:${fmtNum(gateP3)}</span>
          </div>
          <div style="color:#cbd5e1;margin-bottom:3px;">
            移速 <b>${bSpd}</b> px/s · 半径 <b>${bRad}</b>px · 场上激光 <b>${engine.rotatingLasers.length}</b> · 预警圈 <b>${engine.hazards.length}</b> · 敌弹 <b>${engine.projectiles.filter((p) => p.fromEnemy).length}</b>
          </div>
          <div class="bal-enemy-kv-grid">
            ${bossSkillLines.map((line) => `<div class="bal-enemy-kv">${line}</div>`).join('')}
          </div>
        </div>
      `;
    }

    // 2. 敌方小怪与精英明细（优先聚合在场实时实体，补全本波配置池）
    const describeMobSkill = (kind: EnemyKind, atk: number, isElite: boolean, affix?: string): { defNote: string; skillNote: string } => {
      const defs: string[] = [];
      if (isElite) defs.push('单击限伤7%');
      if (kind === 'parasol') defs.push('开伞65%减伤');
      if (affix === 'vanguard') defs.push('重甲盾50%减伤');
      const defNote = defs.length > 0 ? defs.join('·') : '0%减伤';

      const skills: string[] = [];
      if (kind === 'mage' || kind === 'turret') {
        skills.push(`弹幕 ${fmtNum(Math.round(atk * 0.74))}(实${fmtNum(afterArmor(Math.round(atk * 0.74)))})`);
      } else if (kind === 'frost_archer') {
        skills.push(`冰箭(缓速) ${fmtNum(Math.round(atk * 0.72))}(实${fmtNum(afterArmor(Math.round(atk * 0.72)))})`);
      } else if (kind === 'lantern') {
        skills.push(`自爆圈(1.25×) ${fmtNum(Math.round(atk * 1.25))}(实${fmtNum(afterArmor(Math.round(atk * 1.25)))})`);
      } else if (kind === 'wolf' || kind === 'assassin') {
        skills.push(`扑击/闪袭 ${fmtNum(atk)}`);
      } else if (kind === 'splitter') {
        skills.push(`阵亡分裂小体`);
      }
      if (isElite) {
        skills.push(`精英重斩(1.05×) ${fmtNum(Math.round(atk * 1.05))}`);
        skills.push(`预警圈(0.86×) ${fmtNum(Math.round(atk * 0.86))}`);
      }
      return { defNote, skillNote: skills.length > 0 ? skills.join(' · ') : '近战撞击' };
    };

    interface EnemyRowItem {
      key: string;
      name: string;
      isElite: boolean;
      count: number;
      hp: number;
      maxHp: number;
      atk: number;
      speed: number;
      defNote: string;
      skillNote: string;
      live: boolean;
      extraTag?: string;
    }

    const rowMap = new Map<string, EnemyRowItem>();
    for (const e of aliveEnemies) {
      if (e.isBoss) continue;
      const key = `${e.kind}|${e.isElite ? 'E' : 'N'}|${e.eliteAffix ?? ''}|${e.bossPylon ? 'P' : ''}`;
      const existing = rowMap.get(key);
      if (existing) {
        existing.count += 1;
        if (e.hp > existing.hp) existing.hp = Math.round(e.hp);
        continue;
      }
      const def = ENEMIES[e.kind];
      const affixMeta = e.eliteAffix ? ELITE_AFFIX_META[e.eliteAffix] : null;
      const { defNote, skillNote } = describeMobSkill(e.kind, e.damage, Boolean(e.isElite), e.eliteAffix);
      const liveDefs: string[] = [defNote];
      if (e.shieldTimer && e.shieldTimer > 0) liveDefs.unshift('护盾中50%减伤');
      if (e.kind === 'parasol' && e.aiState === 'action') liveDefs.unshift('开伞中65%减伤');
      if (e.shatterTimer && e.shatterTimer > 0) liveDefs.push('磁锁+25%易伤');
      rowMap.set(key, {
        key,
        name: e.bossPylon ? `${def.name}(护盾塔)` : def.name,
        isElite: Boolean(e.isElite),
        count: 1,
        hp: Math.round(e.hp),
        maxHp: e.maxHp,
        atk: e.damage,
        speed: Math.round(e.speed),
        defNote: liveDefs.filter((v, _idx, arr) => v !== '0%减伤' || arr.length === 1).join('·'),
        skillNote: e.bossPylon ? '提供首领 60% 减伤' : skillNote,
        live: true,
        extraTag: affixMeta ? `${affixMeta.label}·${affixMeta.championName}` : e.isBossLieutenant ? '首领副官' : undefined,
      });
    }

    // 补全本波配置池中尚未刷新到场上的小怪理论数值，方便开局 0 秒即查看全波数据
    for (const kind of spec.pool) {
      const def = ENEMIES[kind];
      if (!def || def.isBoss) continue;
      const hasAny = Array.from(rowMap.values()).some((r) => r.key.startsWith(`${kind}|N|`));
      if (hasAny) continue;
      const estHp = Math.max(8, Math.round(def.baseHp * normHpMult));
      const estAtk = Math.round(def.damage * normDmgMult);
      const estSpd = Math.round(def.speed * speedMult * nightmareSpeedBoost);
      const { defNote, skillNote } = describeMobSkill(kind, estAtk, false);
      rowMap.set(`${kind}|N|cfg`, {
        key: `${kind}|N|cfg`,
        name: def.name,
        isElite: false,
        count: 0,
        hp: estHp,
        maxHp: estHp,
        atk: estAtk,
        speed: estSpd,
        defNote,
        skillNote,
        live: false,
      });
    }

    const sortedRows = Array.from(rowMap.values()).sort((a, b) => {
      if (a.isElite !== b.isElite) return a.isElite ? -1 : 1;
      if (a.live !== b.live) return a.live ? -1 : 1;
      return b.maxHp - a.maxHp;
    });

    const maxRows = standalone ? 14 : 6;
    const rowsHtml =
      sortedRows.length > 0
        ? sortedRows
            .slice(0, maxRows)
            .map(
              (r) => `
          <div class="bal-enemy-row ${r.isElite ? 'elite' : ''}">
            <div class="bal-enemy-row-head">
              <span>${r.isElite ? '⚡ ' : ''}${r.name}${r.extraTag ? ` <span class="bal-enemy-pill elite">${r.extraTag}</span>` : ''}</span>
              <span class="bal-enemy-pill">${r.live ? `在场 ×${r.count}` : '本波配置'}</span>
            </div>
            <div style="color:#cbd5e1;margin-top:2px;">
              血量 <b>${fmtNum(r.maxHp)}</b> · 攻击 <b>${fmtHit(r.atk)}</b> · 移速 <b>${r.speed}</b>
            </div>
            <div style="color:#94a3b8;margin-top:1px;">
              防: <span style="color:#7dd3fc">${r.defNote}</span> · 技: <span style="color:#fde68a">${r.skillNote}</span>
            </div>
          </div>
        `,
            )
            .join('')
        : '<div style="color:#64748b;font-size:10px;">当前木桩场景无常规刷怪池</div>';

    const hiddenCount = Math.max(0, sortedRows.length - maxRows);

    return `
      <div class="bal-enemy-sec ${standalone ? 'standalone' : ''}">
        <div class="bal-enemy-title">
          <span>👹 敌方全量数值档案（含护甲实伤）</span>
          <span style="color:#94a3b8;font-weight:700">场上 普${aliveNormals.length} · 精${aliveElites.length} · 王${aliveBoss ? 1 : 0}</span>
        </div>
        <div class="bal-enemy-scale-bar">
          <span>普血 <b>×${normHpMult.toFixed(1)}</b></span>
          <span>精血 <b>×${eliteHpMult.toFixed(0)}</b></span>
          <span>王血 <b>×${bossHpMult.toFixed(1)}</b></span>
          <span>攻倍 <b>×${normDmgMult.toFixed(2)}</b>(精×${eliteDmgMult.toFixed(2)})</span>
          <span>速 <b>×${speedMult.toFixed(2)}</b></span>
          <span>刷怪 <b>${spec.spawnIntervalSec.toFixed(2)}s</b></span>
        </div>
        ${bossCardHtml}
        <div class="bal-enemy-list">${rowsHtml}</div>
        ${hiddenCount > 0 ? `<div style="font-size:9.5px;color:#94a3b8;margin-top:4px;text-align:center;">另有 ${hiddenCount} 种兵种，点击上方「👹 敌方档案」展开全览</div>` : ''}
      </div>
    `;
  }

  /** 构建当前战局（实时 / 通关 / 阵亡）的完整 Markdown 战报与结构化 JSON，支持一键复制或下载分析 */
  function buildLiveRunExport(
    engine: GameEngine,
    snap: TelemetrySnapshot,
    spec: ReturnType<typeof getWaveSpecForRun>,
  ): { markdown: string; json: Record<string, unknown>; fileName: string } {
    const ch = CHAPTERS[engine.chapterId];
    const waveNum = engine.waveIndex + 1;
    const isEndless = engine.endlessMode;
    const modeTag = isEndless ? '无尽模式' : `${ch.code} ${ch.name}`;
    const outcome =
      engine.phase === 'defeat' || snap.died
        ? 'defeat'
        : engine.phase === 'victory' || engine.phase === 'shop'
          ? 'victory'
          : 'live';
    const outcomeLabel = outcome === 'defeat' ? '被击败' : outcome === 'victory' ? '已通关' : '进行中采样';
    const heroDef = HEROES[config.heroId];
    const goldEarned = Math.max(0, engine.gold - waveStartGold);

    // 复算与敌方档案完全一致的波次缩放与 Boss/小怪全量数据
    const waveIdx = engine.waveIndex;
    const useEarlyRamp = !isEndless && engine.chapterId === 'bamboo';
    const earlyRamp = useEarlyRamp ? (waveIdx === 0 ? 0.72 : waveIdx === 1 ? 0.88 : 1) : 1;
    const hpWaveIdx = isEndless ? Math.min(waveIdx, 29) : waveIdx;
    const baseChapterHpMult = isEndless ? 1.0 : ch.hpMult;
    const baseChapterDmgMult = isEndless ? 1.15 : ch.dmgMult;
    const baseWaveDmgRamp = isEndless ? 1 + Math.min(waveIdx, 9) * 0.06 : 1 + waveIdx * 0.11;
    const earlyDmgFactor = useEarlyRamp && waveIdx === 0 ? 0.8 : 1;
    const speedMult = Math.min(2.1, 1 + waveIdx * 0.026);
    const endlessNorm = isEndless ? getEndlessScaling(waveIdx, engine.endlessBossKills, 'normal') : { hpMult: 1, dmgMult: 1 };
    const endlessElite = isEndless ? getEndlessScaling(waveIdx, engine.endlessBossKills, 'elite') : { hpMult: 1, dmgMult: 1 };
    const endlessBoss = isEndless ? getEndlessScaling(waveIdx, engine.endlessBossKills, 'boss') : { hpMult: 1, dmgMult: 1 };
    const normWaveCurve = (1 + hpWaveIdx * 0.22 + Math.pow(Math.max(0, hpWaveIdx - 2), 1.38) * 0.1) * earlyRamp;
    const bossWaveCurve = 1 + hpWaveIdx * 0.3;
    const normHpMult = normWaveCurve * baseChapterHpMult * endlessNorm.hpMult;
    const eliteHpMult = normWaveCurve * baseChapterHpMult * endlessElite.hpMult * 12;
    const bossHpMult = bossWaveCurve * baseChapterHpMult * endlessBoss.hpMult;
    const normDmgMult = baseWaveDmgRamp * baseChapterDmgMult * endlessNorm.dmgMult * earlyDmgFactor;
    const eliteDmgMult = baseWaveDmgRamp * baseChapterDmgMult * endlessElite.dmgMult * earlyDmgFactor * 1.45;
    const bossDmgMult = baseWaveDmgRamp * baseChapterDmgMult * endlessBoss.dmgMult * earlyDmgFactor;
    const armorFactor = Math.max(0.25, 1 - snap.armorPct / 100);
    const afterArmor = (raw: number): number => Math.max(1, Math.round(raw * armorFactor));

    const aliveBoss = engine.getActiveBoss();
    const bossKind = aliveBoss?.kind ?? spec.bossKind;
    let bossReport: Record<string, unknown> | null = null;
    if (bossKind && ENEMIES[bossKind]) {
      const bDef = ENEMIES[bossKind];
      const bMaxHp = aliveBoss ? aliveBoss.maxHp : Math.max(8, Math.round(bDef.baseHp * bossHpMult));
      const bHp = aliveBoss ? Math.max(0, Math.round(aliveBoss.hp)) : snap.bossRemainingHp;
      const bDmg = aliveBoss ? aliveBoss.damage : Math.round(bDef.damage * bossDmgMult);
      const bSpd = Math.round(aliveBoss ? aliveBoss.speed : bDef.speed * speedMult);
      bossReport = {
        kind: bossKind,
        name: bDef.name,
        phase: aliveBoss?.bossPhase ?? null,
        hp: bHp,
        maxHp: bMaxHp,
        remainingPct: bMaxHp > 0 ? Math.round((bHp / bMaxHp) * 100) : 0,
        speed: bSpd,
        singleHitCap: Math.max(14, Math.round(bMaxHp * 0.045)),
        lockGates: { p2Hp: Math.floor(bMaxHp * 0.7), p3Hp: Math.floor(bMaxHp * 0.35) },
        contactDamage: { raw: bDmg, postArmor: afterArmor(bDmg) },
        bulletDamage: { raw: Math.round(bDmg * 0.78), postArmor: afterArmor(Math.round(bDmg * 0.78)) },
        hazardDamage: { raw: Math.round(bDmg * 0.9), postArmor: afterArmor(Math.round(bDmg * 0.9)) },
        laserDamage: { raw: Math.round(bDmg * 0.86), postArmor: afterArmor(Math.round(bDmg * 0.86)) },
      };
    }

    const waveMobs = spec.pool
      .filter((k) => ENEMIES[k] && !ENEMIES[k].isBoss)
      .map((k) => {
        const d = ENEMIES[k];
        const hp = Math.max(8, Math.round(d.baseHp * normHpMult));
        const atk = Math.round(d.damage * normDmgMult);
        return {
          kind: k,
          name: d.name,
          hp,
          atkRaw: atk,
          atkPostArmor: afterArmor(atk),
          speed: Math.round(d.speed * speedMult),
        };
      });

    const weaponsSummary = config.weapons.map((w) => ({
      defId: w.defId,
      name: WEAPONS[w.defId]?.name ?? w.defId,
      tier: w.tier,
      overclockLevel: w.overclock,
    }));

    const nowDate = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const stamp = `${nowDate.getFullYear()}${pad(nowDate.getMonth() + 1)}${pad(nowDate.getDate())}-${pad(nowDate.getHours())}${pad(nowDate.getMinutes())}${pad(nowDate.getSeconds())}`;
    const filePrefix = isEndless ? `endless-W${waveNum}` : `${ch.code.replace('.', '')}-W${waveNum}`;
    const fileName = `catblade-${filePrefix}-${outcome}-${stamp}.json`;

    const json: Record<string, unknown> = {
      exportedAt: nowDate.toISOString(),
      meta: {
        outcome,
        mode: modeTag,
        endless: isEndless,
        chapterId: engine.chapterId,
        waveNumber: waveNum,
        waveTitle: spec.title,
        scenario: config.scenario,
        controlMode: config.controlMode,
        godMode: config.godMode,
        seed: config.seed,
        elapsedSec: Number(snap.elapsedSec.toFixed(2)),
        waveTimeLeftSec: Number(Math.max(0, engine.waveTimeLeft).toFixed(2)),
        goldEarned,
      },
      build: {
        presetName: config.name,
        heroId: config.heroId,
        heroName: heroDef?.name ?? config.heroId,
        talentPreset: config.talentPreset,
        masteryLevel: config.masteryLevel,
        weapons: weaponsSummary,
        blessings: config.blessings,
        items: config.items,
      },
      playerTelemetry: {
        effectiveDps: Math.round(snap.effectiveDps),
        rolling5sDps: Math.round(snap.rolling5sDps),
        totalEffectiveDamage: Math.round(snap.totalEffectiveDamage),
        overkillPct: Number(snap.overkillPct.toFixed(1)),
        hitCapLossPct: Number(snap.hitCapLossPct.toFixed(1)),
        critRatePct: Number(snap.critRatePct.toFixed(1)),
        hp: snap.currentHp,
        maxHp: snap.maxHp,
        minHpPct: snap.minHpPct,
        ehp: Math.round(snap.ehp),
        armorPct: Number(snap.armorPct.toFixed(1)),
        dodgePct: Number(snap.dodgePct.toFixed(1)),
        incomingDps: Number(snap.incomingDps.toFixed(1)),
        totalDamageTaken: Math.round(snap.totalDamageTaken),
        hitsTaken: snap.hitsTaken,
        hitsDodged: snap.hitsDodged,
        hitsShielded: snap.hitsShielded,
        lastHitRaw: snap.lastHitRaw,
        lastHitTaken: snap.lastHitTaken,
        expectedMobHitsToDeath: snap.expectedMobHitsToDeath,
        expectedBossHitsToDeath: snap.expectedBossHitsToDeath,
        healPerSec: Number(snap.healPerSec.toFixed(1)),
        totalHealEffective: Math.round(snap.totalHealEffective),
        totalOverheal: Math.round(snap.totalOverheal),
        healBySource: snap.healBySource,
        killsTotal: snap.killsTotal,
        killsElite: snap.killsElite,
        killsBoss: snap.killsBoss,
        bossTtkSec: snap.bossTtkSec,
      },
      weaponBreakdown: snap.sources.map((s) => ({
        key: s.key,
        label: s.label,
        dps: Math.round(s.dps),
        effectiveDamage: Math.round(s.effectiveDamage),
        rawDamage: Math.round(s.rawDamage),
        overkill: Math.round(s.overkill),
        hitCapLoss: Math.round(s.hitCapLoss),
        sharePct: Number(s.sharePct.toFixed(1)),
        critRatePct: Number(s.critRatePct.toFixed(1)),
      })),
      enemyIntel: {
        scaling: {
          normalHpMult: Number(normHpMult.toFixed(2)),
          eliteHpMult: Number(eliteHpMult.toFixed(1)),
          bossHpMult: Number(bossHpMult.toFixed(2)),
          normalDmgMult: Number(normDmgMult.toFixed(2)),
          eliteDmgMult: Number(eliteDmgMult.toFixed(2)),
          bossDmgMult: Number(bossDmgMult.toFixed(2)),
          speedMult: Number(speedMult.toFixed(2)),
          spawnIntervalSec: Number(spec.spawnIntervalSec.toFixed(2)),
        },
        boss: bossReport,
        waveMobs,
      },
      alerts: snap.alerts,
    };

    const mdLines: string[] = [
      `## 📊 《猫刃突围》数值实验室战报 · ${modeTag} W${waveNum} ${spec.title}（${outcomeLabel}）`,
      `- **配装**：${config.name} ｜ 英雄：${heroDef?.name ?? config.heroId} ｜ 天赋：${config.talentPreset} ｜ 熟练度：Lv.${config.masteryLevel} ｜ 操控：${config.controlMode} ｜ 种子：${config.seed}`,
      `- **6槽武器**：${weaponsSummary.map((w) => `${w.name}(T${w.tier}${w.overclockLevel > 0 ? `+${w.overclockLevel}` : ''})`).join(' / ')}`,
      `- **战局**：耗时 ${snap.elapsedSec.toFixed(1)}s ｜ 击杀 ${snap.killsTotal}（精英 ${snap.killsElite} / Boss ${snap.killsBoss}）｜ 金币 +${goldEarned}${snap.bossTtkSec !== null ? ` ｜ Boss TTK ${snap.bossTtkSec}s` : ''}`,
    ];
    if (outcome === 'defeat') {
      mdLines.push(
        `- **💀 阵亡诊断**：致命一击实扣 **-${fmtNum(snap.lastHitTaken)}**（税前 ${fmtNum(snap.lastHitRaw)}，护甲减伤 ${snap.armorPct.toFixed(0)}%）${snap.bossMaxHp > 0 ? ` ｜ Boss 残血 ${fmtNum(snap.bossRemainingHp)}/${fmtNum(snap.bossMaxHp)} (${snap.bossRemainingHpPct}%)` : ''}`,
      );
    }
    mdLines.push(
      '',
      '### ⚔️ 我方输出与生存',
      `- **有效 DPS**：${fmtNum(snap.effectiveDps)}/s（5s 滑动 ${fmtNum(snap.rolling5sDps)}/s）｜ 总有效伤：${fmtNum(snap.totalEffectiveDamage)} ｜ 暴击率：${snap.critRatePct.toFixed(0)}% ｜ 溢出 ${snap.overkillPct.toFixed(0)}% / 限伤损耗 ${snap.hitCapLossPct.toFixed(0)}%`,
      `- **生存与承伤**：HP ${snap.currentHp}/${snap.maxHp}（最低 ${snap.minHpPct}%）｜ EHP ${fmtNum(snap.ehp)} ｜ 护甲 ${snap.armorPct.toFixed(0)}% / 闪避 ${snap.dodgePct.toFixed(0)}% ｜ 受击 ${snap.hitsTaken} / 闪 ${snap.hitsDodged} / 盾 ${snap.hitsShielded} ｜ 总承伤 ${fmtNum(snap.totalDamageTaken)}（${snap.incomingDps.toFixed(1)}/s）`,
      `- **回复明细**：有效回血 +${fmtNum(snap.totalHealEffective)}（${snap.healPerSec.toFixed(1)}/s，溢疗 ${fmtNum(snap.totalOverheal)}）｜ 暴击 ${Math.round(snap.healBySource.crit)} / 技能 ${Math.round(snap.healBySource.skill)} / 拾金 ${Math.round(snap.healBySource.gold)} / 血包 ${Math.round(snap.healBySource.pickup)} / 副官 ${Math.round(snap.healBySource.encounter)}`,
      '',
      '| 武器/技能 | 有效DPS | 占比 | 暴击率 |',
      '|---|---:|---:|---:|',
      ...snap.sources.slice(0, 8).map((s) => `| ${s.label} | ${fmtNum(s.dps)}/s | ${s.sharePct.toFixed(1)}% | ${s.critRatePct.toFixed(0)}% |`),
      '',
      '### 👹 敌方波次与首领数值',
      `- **波次倍率**：普血 ×${normHpMult.toFixed(1)} ｜ 精血 ×${eliteHpMult.toFixed(0)} ｜ 王血 ×${bossHpMult.toFixed(1)} ｜ 攻倍 ×${normDmgMult.toFixed(2)}（精 ×${eliteDmgMult.toFixed(2)}）｜ 移速 ×${speedMult.toFixed(2)} ｜ 刷怪 ${spec.spawnIntervalSec.toFixed(2)}s`,
    );
    if (bossReport) {
      const b = bossReport as {
        name: string;
        hp: number;
        maxHp: number;
        remainingPct: number;
        singleHitCap: number;
        contactDamage: { raw: number; postArmor: number };
        bulletDamage: { raw: number; postArmor: number };
        hazardDamage: { raw: number; postArmor: number };
        laserDamage: { raw: number; postArmor: number };
      };
      mdLines.push(
        `- **首领 ${b.name}**：血量 ${fmtNum(b.hp)}/${fmtNum(b.maxHp)}（${b.remainingPct}%）｜ 单击限伤 ≤${fmtNum(b.singleHitCap)} ｜ 碰撞 ${b.contactDamage.raw}(实${b.contactDamage.postArmor}) ｜ 弹幕 ${b.bulletDamage.raw}(实${b.bulletDamage.postArmor}) ｜ 预警圈 ${b.hazardDamage.raw}(实${b.hazardDamage.postArmor}) ｜ 激光 ${b.laserDamage.raw}(实${b.laserDamage.postArmor})`,
      );
    }
    if (waveMobs.length > 0) {
      mdLines.push(
        `- **本波小怪**：${waveMobs.slice(0, 8).map((m) => `${m.name}(HP ${fmtNum(m.hp)} / 攻 ${m.atkRaw}→实${m.atkPostArmor})`).join('；')}`,
      );
    }
    if (snap.alerts.length > 0) {
      mdLines.push('', '### 🩺 自动诊断', ...snap.alerts.map((a) => `- [${a.level.toUpperCase()}] ${a.text}`));
    }

    return { markdown: mdLines.join('\n'), json, fileName };
  }

  function renderTelemetryDock(force = false): void {
    if (!active) return;
    const now = performance.now();
    if (!force && now - lastHudFlush < 220) return;
    lastHudFlush = now;

    const engine = opts.getEngine();
    if (!engine) return;
    const snap = ledger.getSnapshot(engine, config);

    if (dockCollapsed) {
      dockEl.classList.add('collapsed');
      dockEl.innerHTML = `
        <div class="bal-dock-head">
          <div class="bal-dock-title">📊 有效DPS <span style="color:#38bdf8">${fmtNum(snap.effectiveDps)}</span></div>
          <button class="bal-mini-btn" id="bal-dock-toggle">展开</button>
        </div>
      `;
      dockEl.querySelector('#bal-dock-toggle')?.addEventListener('click', () => {
        dockCollapsed = false;
        dockEl.classList.remove('collapsed');
        opts.onDockToggle?.(false);
        renderTelemetryDock(true);
      });
      return;
    }

    dockEl.classList.remove('collapsed');
    const spec = getWaveSpecForRun(config.chapterId, engine.waveIndex, config.endless);
    const waveStatus =
      engine.phase === 'defeat'
        ? '<span style="color:#fb7185">💀 已阵亡</span>'
        : engine.phase === 'shop' || engine.phase === 'victory'
          ? '<span style="color:#34d399">✅ 本波已通关</span>'
          : `<span style="color:#fde047">⏱ ${Math.max(0, engine.waveTimeLeft).toFixed(1)}s</span>`;

    let diffHtml = '';
    if (baselineSnapshot) {
      const d = diffSnapshots(baselineSnapshot, snap);
      const fmtDelta = (val: number, unit: string, invertGood = false) => {
        const good = invertGood ? val <= 0 : val >= 0;
        const sign = val > 0 ? '+' : '';
        return `<span class="${good ? 'bal-pos' : 'bal-neg'}">${sign}${val.toFixed(1)}${unit}</span>`;
      };
      diffHtml = `
        <div class="bal-diff-box">
          <div style="display:flex;justify-content:space-between;margin-bottom:3px;">
            <strong>🆚 A/B 对比（基准: ${baselineLabel}）</strong>
            <button class="bal-mini-btn" id="bal-clear-base">清除</button>
          </div>
          <div>有效DPS ${fmtDelta(d.effectiveDpsDeltaPct, '%')} · EHP ${fmtDelta(d.ehpDeltaPct, '%')} · 最低血线 ${fmtDelta(d.minHpPctDelta, '%')}</div>
          ${d.bossTtkDeltaSec !== null ? `<div>Boss TTK 变化: ${fmtDelta(d.bossTtkDeltaSec, 's', true)}</div>` : ''}
        </div>
      `;
    }

    const barsHtml =
      snap.sources.length > 0
        ? snap.sources
            .slice(0, 7)
            .map(
              (s) => `
            <div class="bal-bar-item">
              <div class="bal-bar-head">
                <span style="color:${s.color};font-weight:700">${s.label}</span>
                <span>${fmtNum(s.dps)}/s · <b>${s.sharePct.toFixed(1)}%</b> · 暴${s.critRatePct.toFixed(0)}%</span>
              </div>
              <div class="bal-bar-track">
                <div class="bal-bar-fill" style="width:${Math.min(100, s.sharePct).toFixed(1)}%;background:${s.color}"></div>
              </div>
            </div>
          `,
            )
            .join('')
        : '<div style="color:#64748b;font-size:10.5px;">等待交战数据...</div>';

    const alertsHtml = snap.alerts
      .map((a) => `<div class="bal-alert ${a.level}">${a.level === 'danger' ? '🔴' : a.level === 'warn' ? '🟡' : '🟢'} ${a.text}</div>`)
      .join('');

    const enemyIntelHtml = buildEnemyIntelHtml(engine, spec, snap.armorPct, dockViewMode === 'enemy');
    const showPlayerPart = dockViewMode === 'all' || dockViewMode === 'player';
    const showEnemyPart = dockViewMode === 'all' || dockViewMode === 'enemy';

    const showToast = dockExportToast && performance.now() < dockExportToastUntil;

    dockEl.innerHTML = `
      <div class="bal-dock-head">
        <div class="bal-dock-title">📊 ${config.scenario === 'wave' ? `W${engine.waveIndex + 1} ${spec.title}` : '受控木桩基准'} · ${waveStatus}</div>
        <div style="display:flex;gap:3px;flex-shrink:0;">
          <button class="bal-mini-btn" id="bal-dock-copy" title="一键复制当前战局完整 Markdown 数据（含我方+敌方）">📋复制</button>
          <button class="bal-mini-btn" id="bal-dock-export" title="下载当前战局完整 JSON 分析文件">💾导出</button>
          <button class="bal-mini-btn" id="bal-pin-base" title="把当前遥测钉为 A/B 基准">📌基准</button>
          <button class="bal-mini-btn" id="bal-dock-toggle">收起</button>
        </div>
      </div>
      ${showToast ? `<div style="margin-bottom:6px;padding:3px 7px;border-radius:5px;background:rgba(16,185,129,0.22);border:1px solid rgba(52,211,153,0.5);color:#a7f3d0;font-size:10px;font-weight:800;text-align:center;">${dockExportToast}</div>` : ''}

      <div class="bal-dock-tabs">
        <button class="bal-dock-tab ${dockViewMode === 'all' ? 'active' : ''}" data-dock-tab="all">全览(我+敌)</button>
        <button class="bal-dock-tab ${dockViewMode === 'player' ? 'active' : ''}" data-dock-tab="player">⚔️ 我方</button>
        <button class="bal-dock-tab enemy ${dockViewMode === 'enemy' ? 'active' : ''}" data-dock-tab="enemy">👹 敌方档案</button>
      </div>

      ${
        showPlayerPart
          ? `
      <div class="bal-kpi-grid">
        <div class="bal-kpi">
          <div class="bal-kpi-lbl">全波均有效 DPS（全场）</div>
          <div class="bal-kpi-val">${fmtNum(snap.effectiveDps)}</div>
          <div class="bal-kpi-sub">近5s: ${fmtNum(snap.rolling5sDps)}${snap.bossEffectiveDps > 0 ? ` · 王单体 ${fmtNum(snap.bossEffectiveDps)}` : ''} · 暴 ${snap.critRatePct.toFixed(0)}%</div>
        </div>
        <div class="bal-kpi">
          <div class="bal-kpi-lbl">溢出 & 限伤损耗</div>
          <div class="bal-kpi-val" style="color:${snap.hitCapLossPct > 20 ? '#fbbf24' : '#cbd5e1'}">${snap.overkillPct.toFixed(0)}% / ${snap.hitCapLossPct.toFixed(0)}%</div>
          <div class="bal-kpi-sub">总有效 ${fmtNum(snap.totalEffectiveDamage)} · 击杀 ${snap.killsTotal}</div>
        </div>
        <div class="bal-kpi">
          <div class="bal-kpi-lbl">估算 EHP${snap.damageTakenMult > 1.001 ? ` (承伤×${snap.damageTakenMult.toFixed(2)})` : ''} / 血线</div>
          <div class="bal-kpi-val" style="color:${snap.minHpPct < 30 ? '#fb7185' : '#34d399'}">${fmtNum(snap.ehp)}</div>
          <div class="bal-kpi-sub">HP ${snap.currentHp}/${snap.maxHp} (最低${snap.minHpPct}%)</div>
        </div>
        <div class="bal-kpi">
          <div class="bal-kpi-lbl">承伤 vs 有效回复</div>
          <div class="bal-kpi-val" style="color:#a78bfa">${snap.healPerSec.toFixed(1)}/s</div>
          <div class="bal-kpi-sub">受击${snap.hitsTaken} 闪${snap.hitsDodged} 盾${snap.hitsShielded} · 承${snap.incomingDps.toFixed(1)}/s</div>
        </div>
      </div>

      <div style="display:flex;justify-content:space-between;gap:4px;font-size:9.5px;color:#94a3b8;margin-bottom:6px;padding:4px 6px;border-radius:6px;background:rgba(15,23,42,0.72);" title="估算口径：仅计护甲与承伤倍率，不含闪避/相位盾/回血；参考攻击为当前波次${snap.refMobLabel}(${snap.refMobRawDmg})与${snap.refBossLabel}(${snap.refBossRawDmg})">
        <span>护甲 ${snap.armorPct.toFixed(0)}% · 闪避 ${snap.dodgePct.toFixed(0)}%</span>
        <span>估算无回血/盾：${snap.refMobLabel} ${snap.expectedMobHitsToDeath}下 · ${snap.refBossLabel} ${snap.expectedBossHitsToDeath}下</span>
      </div>

      ${diffHtml}
      <div class="bal-alerts">${alertsHtml}</div>

      <div style="font-size:10.5px;font-weight:800;color:#7dd3fc;margin-bottom:5px;">武器 / 技能有效伤害占比</div>
      ${barsHtml}

      <div style="font-size:10px;color:#94a3b8;margin-top:6px;border-top:1px solid rgba(148,163,184,0.14);padding-top:5px;">
        回复明细：暴击 ${Math.round(snap.healBySource.crit)} · 技能 ${Math.round(snap.healBySource.skill)} · 拾金 ${Math.round(snap.healBySource.gold)} · 血包 ${Math.round(snap.healBySource.pickup)} · 副官 ${Math.round(snap.healBySource.encounter)}（溢疗 ${snap.totalOverheal}）
      </div>
      `
          : ''
      }

      ${showEnemyPart ? enemyIntelHtml : ''}
    `;

    dockEl.querySelectorAll<HTMLButtonElement>('[data-dock-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextMode = btn.dataset.dockTab as 'all' | 'player' | 'enemy';
        if (nextMode && nextMode !== dockViewMode) {
          dockViewMode = nextMode;
          renderTelemetryDock(true);
        }
      });
    });
    dockEl.querySelector('#bal-dock-copy')?.addEventListener('click', () => {
      const bundle = buildLiveRunExport(engine, snap, spec);
      void copyTextSafe(bundle.markdown).then((ok) => {
        flashDockToast(ok ? '✅ 已复制完整战报 (Markdown，含我方与敌方数据)' : '⚠ 剪贴板不可用，请点击 💾导出');
      });
    });
    dockEl.querySelector('#bal-dock-export')?.addEventListener('click', () => {
      const bundle = buildLiveRunExport(engine, snap, spec);
      downloadJsonFile(bundle.fileName, bundle.json);
      flashDockToast(`✅ 已导出 ${bundle.fileName}`);
    });
    dockEl.querySelector('#bal-dock-toggle')?.addEventListener('click', () => {
      dockCollapsed = true;
      opts.onDockToggle?.(true);
      renderTelemetryDock(true);
    });
    dockEl.querySelector('#bal-pin-base')?.addEventListener('click', () => {
      baselineSnapshot = snap;
      baselineLabel = `${config.name} (W${engine.waveIndex + 1})`;
      renderTelemetryDock(true);
    });
    dockEl.querySelector('#bal-clear-base')?.addEventListener('click', () => {
      baselineSnapshot = null;
      baselineLabel = '';
      renderTelemetryDock(true);
    });
  }

  function renderSweepModal(): void {
    if (!lastSweep && !lastSingleSim && !lastContinuousSim) {
      sweepEl.classList.add('hidden');
      return;
    }
    sweepEl.classList.remove('hidden');

    if (lastContinuousSim) {
      const c = lastContinuousSim;
      const statusBadge = c.diedAtWave
        ? `<span style="color:#fb7185">💀 止步 W${c.diedAtWave}（最高过 W${c.highestClearedWave}）</span>`
        : c.timedOutAtWave
          ? `<span style="color:#fbbf24">⏱ W${c.timedOutAtWave} 超时</span>`
          : `<span style="color:#34d399">✅ 全程通过 W${c.highestClearedWave}</span>`;
      const rowsHtml = c.milestones
        .map(
          (m) => `
          <tr>
            <td><b>W${m.wave}</b></td>
            <td>${m.maxHp}</td>
            <td>${m.armor} (${m.armorPct}%)</td>
            <td>${m.t4Count}/6 · +${m.avgOverclock}</td>
            <td>${m.itemCount}</td>
            <td>${m.blessingCount}</td>
            <td style="color:#fbbf24">${m.recent10AvgGrossGold}</td>
            <td style="color:${m.hpTakenThisWave > 0 ? '#fb7185' : '#94a3b8'}">${m.hpTakenThisWave}</td>
            <td style="color:${m.bossTtkSec !== null && m.bossTtkSec > 90 ? '#fb7185' : '#fde047'}">${m.bossTtkSec !== null ? `${m.bossTtkSec}s` : '—'}</td>
          </tr>
        `,
        )
        .join('');

      sweepEl.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <div style="font-size:12.5px;font-weight:800;color:#f8fafc;">
            🚀 真实连续成长报告 · ${c.heroName} · ${c.strategyLabel} · ${statusBadge}
          </div>
          <div style="display:flex;gap:5px;">
            <button class="bal-chip accent" id="bal-copy-cont-md">📋 复制 Markdown</button>
            <button class="bal-chip" id="bal-export-cont-json">💾 导出 JSON</button>
            <button class="bal-chip danger" id="bal-close-sweep">✕ 关闭</button>
          </div>
        </div>
        <div style="margin-top:6px;display:flex;flex-wrap:wrap;gap:10px;font-size:10.5px;color:#cbd5e1;">
          <span>培养: <b>${c.talentPreset}/Lv.${c.masteryLevel}</b> · 种子 <b>${c.seed}</b></span>
          <span>W31+ 零扣血波: <b style="color:${c.totalWavesAfter30 > 0 && c.zeroDamageWavesAfter30 / c.totalWavesAfter30 > 0.7 ? '#fbbf24' : '#34d399'}">${c.zeroDamageWavesAfter30}/${c.totalWavesAfter30}</b></span>
          <span>Boss 均耗时: <b style="color:#fde047">${c.avgBossTtkSec ?? '—'}s</b> · 最长: <b style="color:${(c.maxBossTtkSec ?? 0) > 90 ? '#fb7185' : '#38bdf8'}">${c.maxBossTtkSec ?? '—'}s</b>${c.maxBossTtkWave ? `(W${c.maxBossTtkWave})` : ''}</span>
          <span>超90s拖沓: <b>${c.bossSlowOver90Count}/${c.totalBossFights}</b></span>
          <span>耗时: <b>${c.elapsedComputeMs}ms</b>（仿真 ${(c.totalCombatSec / 60).toFixed(1)}min）</span>
        </div>
        ${c.deathReason ? `<div class="bal-alert danger" style="margin-top:6px;">🔴 ${c.deathReason}</div>` : ''}
        <table class="bal-table">
          <thead>
            <tr>
              <th>层数</th><th>生命上限</th><th>护甲(减伤)</th><th>T4/均超限</th><th>模组</th><th>祝福</th><th>近10波均毛金</th><th>本波扣血</th><th>Boss耗时</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      `;

      sweepEl.querySelector('#bal-copy-cont-md')?.addEventListener('click', (ev) => {
        const btn = ev.currentTarget as HTMLButtonElement;
        void copyTextSafe(formatContinuousRunMarkdown(c)).then((ok) => {
          btn.textContent = ok ? '✅ 已复制报告' : '⚠ 复制失败';
          setTimeout(() => {
            btn.textContent = '📋 复制 Markdown';
          }, 1500);
        });
      });
      sweepEl.querySelector('#bal-export-cont-json')?.addEventListener('click', (ev) => {
        const btn = ev.currentTarget as HTMLButtonElement;
        downloadJsonFile(`catblade-continuous-${c.heroId}-${c.strategy}-seed${c.seed}-W${c.highestClearedWave}.json`, c);
        btn.textContent = '✅ 已导出JSON';
        setTimeout(() => {
          btn.textContent = '💾 导出 JSON';
        }, 1500);
      });
      sweepEl.querySelector('#bal-close-sweep')?.addEventListener('click', () => {
        lastContinuousSim = null;
        sweepEl.classList.add('hidden');
      });
      return;
    }

    if (lastSweep) {
      const s = lastSweep;
      const rowsHtml = s.rows
        .map((r) => {
          const sn = r.snapshot;
          const badge = r.cleared
            ? '<span style="color:#34d399;font-weight:800">✅ 过关</span>'
            : r.timedOut
              ? '<span style="color:#fbbf24;font-weight:800">⏱ 超时</span>'
              : '<span style="color:#fb7185;font-weight:800">💀 阵亡</span>';
          const topSrc = sn.sources[0] ? `${sn.sources[0].label}(${sn.sources[0].sharePct.toFixed(0)}%)` : '—';
          return `
            <tr>
              <td><b>W${r.waveNumber}</b></td>
              <td>${r.waveType}</td>
              <td>${badge}</td>
              <td>${r.durationSec}s</td>
              <td style="color:#38bdf8;font-weight:700">${fmtNum(sn.effectiveDps)}</td>
              <td>${sn.bossTtkSec !== null ? `${sn.bossTtkSec}s` : '—'}</td>
              <td style="color:${sn.minHpPct < 25 ? '#fb7185' : '#a7f3d0'}">${sn.minHpPct}%</td>
              <td>${sn.hitCapLossPct.toFixed(0)}%</td>
              <td style="color:#cbd5e1">${topSrc}</td>
            </tr>
          `;
        })
        .join('');

      sweepEl.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <div style="font-size:12.5px;font-weight:800;color:#f8fafc;">
            📈 ${s.modeLabel}固定构筑跳层扫描 · ${s.buildName}
            <span style="font-size:10.5px;color:#94a3b8;font-weight:600;margin-left:6px;">
              最高过关 <b style="color:#34d399">W${s.highestClearedWave}</b> · 首次失败 <b style="color:#fb7185">${s.firstFailedWave ? `W${s.firstFailedWave}` : '无'}</b> · 均有效DPS <b style="color:#38bdf8">${fmtNum(s.avgEffectiveDps)}</b> · 计算耗时 ${s.elapsedComputeMs}ms
            </span>
          </div>
          <div style="display:flex;gap:5px;">
            <button class="bal-chip accent" id="bal-copy-md">📋 复制 Markdown</button>
            <button class="bal-chip danger" id="bal-close-sweep">✕ 关闭</button>
          </div>
        </div>
        ${renderSweepSvg(s)}
        <table class="bal-table">
          <thead>
            <tr>
              <th>波次</th><th>类型</th><th>结果</th><th>耗时</th><th>有效DPS</th><th>Boss TTK</th><th>最低血线</th><th>限伤损</th><th>头号输出</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      `;

      sweepEl.querySelector('#bal-copy-md')?.addEventListener('click', (ev) => {
        const md = formatSweepReportMarkdown(s, config);
        navigator.clipboard?.writeText(md).catch(() => {});
        const btn = ev.currentTarget as HTMLButtonElement;
        btn.textContent = '✅ 已复制报告';
        setTimeout(() => {
          btn.textContent = '📋 复制 Markdown';
        }, 1500);
      });
      sweepEl.querySelector('#bal-close-sweep')?.addEventListener('click', () => {
        lastSweep = null;
        sweepEl.classList.add('hidden');
      });
      return;
    }

    if (lastSingleSim) {
      const r = lastSingleSim;
      const sn = r.snapshot;
      sweepEl.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <div style="font-size:12.5px;font-weight:800;color:#f8fafc;">
            ⚡ 极速单波模拟结果 · W${r.waveNumber} ${r.waveTitle}（${r.cleared ? '✅ 过关' : r.timedOut ? '⏱ 超时' : '💀 阵亡'} · ${r.durationSec}s）
          </div>
          <div style="display:flex;gap:5px;">
            <button class="bal-chip purple" id="bal-pin-single">📌 钉为基准A</button>
            <button class="bal-chip danger" id="bal-close-sweep">✕ 关闭</button>
          </div>
        </div>
        <div style="margin-top:6px;display:flex;flex-wrap:wrap;gap:12px;font-size:11px;">
          <span>有效 DPS: <b style="color:#38bdf8">${fmtNum(sn.effectiveDps)}</b></span>
          <span>总有效伤: <b>${fmtNum(sn.totalEffectiveDamage)}</b></span>
          <span>Boss TTK: <b style="color:#fde047">${sn.bossTtkSec !== null ? `${sn.bossTtkSec}s` : '—'}</b></span>
          <span>最低血线: <b style="color:${sn.minHpPct < 25 ? '#fb7185' : '#34d399'}">${sn.minHpPct}%</b></span>
          <span>击杀: <b>${sn.killsTotal}</b>（精英${sn.killsElite}/Boss${sn.killsBoss}）</span>
          <span>金币收入: <b style="color:#fbbf24">+${r.goldEarned}</b></span>
        </div>
        <div class="bal-alerts" style="margin-top:6px;margin-bottom:0;">
          ${sn.alerts.map((a) => `<div class="bal-alert ${a.level}">${a.level === 'danger' ? '🔴' : a.level === 'warn' ? '🟡' : '🟢'} ${a.text}</div>`).join('')}
        </div>
      `;
      sweepEl.querySelector('#bal-pin-single')?.addEventListener('click', () => {
        baselineSnapshot = sn;
        baselineLabel = `${config.name} 极速W${r.waveNumber}`;
        renderTelemetryDock(true);
      });
      sweepEl.querySelector('#bal-close-sweep')?.addEventListener('click', () => {
        lastSingleSim = null;
        sweepEl.classList.add('hidden');
      });
    }
  }

  function computeSynergySummaryHtml(): string {
    const tagCounts: Record<WeaponTag, number> = { blade: 0, gun: 0, thunder: 0, arcane: 0, swift: 0 };
    const elems = new Set<string>();
    for (const slot of config.weapons) {
      const def = WEAPONS[slot.defId];
      if (!def) continue;
      for (const tg of def.tags) tagCounts[tg] += 1;
      if (def.element) elems.add(def.element);
    }
    const pills: string[] = [];
    for (const [tag, cnt] of Object.entries(tagCounts) as [WeaponTag, number][]) {
      if (cnt >= 2) {
        const meta = SYNERGIES[tag];
        const tierLv = cnt >= 6 ? 6 : cnt >= 4 ? 4 : 2;
        pills.push(`<span class="bal-syn-pill" style="border-color:${meta.color};color:${meta.color}">${meta.icon}${meta.name} ${tierLv}</span>`);
      }
    }
    if (elems.has('fire') && elems.has('thunder')) pills.push(`<span class="bal-syn-pill" style="border-color:#fb923c;color:#fb923c">⚡电浆爆</span>`);
    if (elems.has('fire') && elems.has('ice')) pills.push(`<span class="bal-syn-pill" style="border-color:#fb7185;color:#fb7185">🔥淬裂</span>`);
    if (elems.has('ice') && elems.has('thunder')) pills.push(`<span class="bal-syn-pill" style="border-color:#67e8f9;color:#67e8f9">❄️磁锁破甲</span>`);
    return pills.length > 0 ? `<div class="bal-syn-pills">${pills.join('')}</div>` : '';
  }

  function renderSidebar(panelEl: HTMLDivElement): void {
    sidebarHost = panelEl;
    const chObj = CHAPTERS[config.chapterId] ?? CHAPTER_LIST[0];
    const sliderMaxWave = config.endless ? Math.max(200, config.waveNumber) : chObj.waves.length;
    if (!config.endless && config.waveNumber > chObj.waves.length) {
      config.waveNumber = chObj.waves.length;
    }
    const quickWaves = config.endless
      ? [1, 15, 30, 45, 60, 80, 100, 150, 200]
      : [1, Math.min(3, chObj.waves.length), Math.min(6, chObj.waves.length), Math.min(9, chObj.waves.length), chObj.waves.length].filter(
          (v, idx, arr) => arr.indexOf(v) === idx,
        );

    const weaponOptions = Object.values(WEAPONS)
      .map((w) => `<option value="${w.id}">${w.name}${w.element ? ` (${ELEMENT_META[w.element].short})` : ''}</option>`)
      .join('');

    const weaponSlotsHtml = config.weapons
      .map(
        (slot, idx) => `
        <div class="bal-wslot" data-widx="${idx}">
          <select class="bal-select bal-w-def">${weaponOptions.replace(`value="${slot.defId}"`, `value="${slot.defId}" selected`)}</select>
          <select class="bal-select bal-w-tier" style="width:52px;">
            ${([1, 2, 3, 4] as WeaponTier[])
              .map((t) => `<option value="${t}" ${slot.tier === t ? 'selected' : ''}>T${t}</option>`)
              .join('')}
          </select>
          <input class="bal-input bal-w-oc" type="number" min="0" max="25" value="${slot.overclock}" title="无尽超限等级" style="width:44px;" ${config.endless ? '' : 'disabled'} />
          <button class="bal-mini-btn bal-w-del" title="移除">✕</button>
        </div>
      `,
      )
      .join('');

    const renderSteppers = (
      list: Array<{ id: string; name: string; maxStacks?: number }>,
      targetMap: Record<string, number>,
      kind: 'item' | 'blessing',
    ) =>
      list
        .map((entry) => {
          const cnt = targetMap[entry.id] ?? 0;
          const capText = entry.maxStacks ? `/${entry.maxStacks}` : '';
          return `
            <div class="bal-stepper ${cnt > 0 ? 'has-count' : ''}">
              <span class="bal-stepper-name" title="${entry.name}">${entry.name}</span>
              <span class="bal-stepper-ctrl">
                <button class="bal-mini-btn bal-step-btn" data-kind="${kind}" data-id="${entry.id}" data-delta="-1">−</button>
                <span class="bal-stepper-val">${cnt}${capText}</span>
                <button class="bal-mini-btn bal-step-btn" data-kind="${kind}" data-id="${entry.id}" data-delta="1" data-max="${entry.maxStacks ?? 99}">+</button>
              </span>
            </div>
          `;
        })
        .join('');

    const relicTotal = ENDLESS_APEX_BLESSINGS.reduce((s, r) => s + (config.blessings[r.id] ?? 0), 0);
    const blessTotal = BLESSINGS.reduce((s, b) => s + (config.blessings[b.id] ?? 0), 0);
    const itemTotal = ITEMS.reduce((s, it) => s + (config.items[it.id] ?? 0), 0);

    const legality = validateSimBuild(config);
    const legalityBannerHtml = legality.isLegal
      ? `<div style="margin-bottom:8px;padding:5px 8px;border-radius:7px;background:rgba(16,185,129,0.14);border:1px solid rgba(52,211,153,0.4);color:#a7f3d0;font-size:10px;font-weight:700;display:flex;justify-content:space-between;align-items:center;">
           <span>✅ 合法正式构筑（实机固定种子已接入）</span>
           <span style="color:#6ee7b7">Seed ${config.seed}</span>
         </div>`
      : `<div style="margin-bottom:8px;padding:6px 8px;border-radius:7px;background:rgba(245,158,11,0.16);border:1px solid rgba(251,191,36,0.55);color:#fde68a;font-size:10px;">
           <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;font-weight:800;">
             <span>⚠ 自由实验越界构筑（勿直接作正式结论）</span>
             <button class="bal-mini-btn" id="bal-sanitize-build" style="border-color:rgba(251,191,36,0.6);color:#fef08a;">🛡 一键合规</button>
           </div>
           <div style="margin-top:3px;color:#fcd34d;line-height:1.35;">${legality.violations.map((v) => `• ${v}`).join('<br/>')}</div>
         </div>`;

    panelEl.innerHTML = `
      ${legalityBannerHtml}
      <div class="bal-sec">
        <div class="bal-sec-head">
          <span>🎯 一键构筑预设</span>
          <span class="bal-sub">自动配装并开跑</span>
        </div>
        <div class="bal-chip-row">
          ${Object.entries(SIM_BUILD_PRESETS)
            .map(
              ([k, p]) =>
                `<button class="bal-chip ${config.name === p.name ? 'active' : ''}" data-preset="${k}">${p.name}</button>`,
            )
            .join('')}
        </div>
      </div>

      <div class="bal-sec">
        <div class="bal-sec-head">
          <span>🚀 关卡跳波 & 场景</span>
          <button class="bal-chip green" id="bal-launch-btn">▶ 立即开跑</button>
        </div>
        <div class="bal-chip-row">
          <button class="bal-chip ${config.endless ? 'active' : ''}" data-mode="endless">∞ 无尽模式</button>
          ${CHAPTER_LIST.map(
            (ch) =>
              `<button class="bal-chip ${!config.endless && config.chapterId === ch.id ? 'active' : ''}" data-mode="${ch.id}" title="${ch.name} (${ch.waves.length}波)">${ch.code} ${ch.name}</button>`,
          ).join('')}
        </div>
        <div class="bal-chip-row" style="margin-top:5px;">
          ${(
            [
              ['wave', '真实波次'],
              ['dummy_boss', 'Boss木桩'],
              ['dummy_horde', '10群怪桩'],
              ['dummy_line', '5直线桩'],
            ] as [SimScenario, string][]
          )
            .map(([sc, lbl]) => `<button class="bal-chip ${config.scenario === sc ? 'active' : ''}" data-sc="${sc}">${lbl}</button>`)
            .join('')}
        </div>
        <div class="bal-row">
          <label>第 W</label>
          <input class="bal-input" id="bal-wave-num" type="number" min="1" ${config.endless ? 'max="9999"' : `max="${chObj.waves.length}"`} value="${config.waveNumber}" style="width:62px;" title="${config.endless ? '无尽支持任意高波次输入（无 120 上限）' : `本章节共 ${chObj.waves.length} 波`}"/>
          <input class="bal-range" id="bal-wave-range" type="range" min="1" max="${sliderMaxWave}" value="${Math.min(sliderMaxWave, config.waveNumber)}"/>
        </div>
        <div class="bal-chip-row" style="margin-top:5px;">
          ${quickWaves.map((w) => `<button class="bal-chip ${config.waveNumber === w ? 'active' : ''}" data-qwave="${w}">W${w}</button>`).join('')}
        </div>
        <div class="bal-chip-row" style="margin-top:5px;">
          <button class="bal-chip ${autoScaleOnWave ? 'green' : ''}" id="bal-autoscale-toggle" title="开启后：改波次或切模式时，自动按真实成长曲线缩放武器阶数/超限/模组/圣遗物与金币；关闭后：保持固定配装跨层测上限">${autoScaleOnWave ? '⚡ 跳波同步发育：开' : '🔒 固定配装跳层'}</button>
          <button class="bal-chip" id="bal-scale-now" title="立即按当前第 W${config.waveNumber} 波自动匹配一套合法发育装备与属性">🔄 按W${config.waveNumber}重配</button>
        </div>
        <div class="bal-row" style="flex-wrap:wrap;">
          ${(
            [
              ['auto_kite', '🤖 AI风筝'],
              ['manual', '🎮 手操'],
              ['stationary', '🗿 站桩对照'],
            ] as [SimControlMode, string][]
          )
            .map(([m, lbl]) => `<button class="bal-chip ${config.controlMode === m ? 'active' : ''}" data-ctrl="${m}">${lbl}</button>`)
            .join('')}
          <button class="bal-chip ${config.godMode ? 'accent' : ''}" id="bal-god-toggle">${config.godMode ? '🛡 无敌观摩' : '❤️ 真实受击'}</button>
        </div>
        <div class="bal-row">
          <label>随机种子</label>
          <input class="bal-input" id="bal-seed" type="number" value="${config.seed}" style="width:82px;"/>
          <label>持有金币</label>
          <input class="bal-input" id="bal-gold" type="number" min="0" max="99999" step="100" value="${config.heldGold}" style="width:74px;" title="用于测试黄金壁垒动态生命"/>
        </div>
      </div>

      <div class="bal-sec">
        <div class="bal-sec-head">
          <span>🌟 英雄 & 局外培养</span>
          <span class="bal-sub">星魂 + 熟练度</span>
        </div>
        <div class="bal-chip-row">
          ${HERO_LIST.map(
            (h) => `<button class="bal-chip ${config.heroId === h.id ? 'active' : ''}" data-hero="${h.id}">${h.name}</button>`,
          ).join('')}
        </div>
        <div class="bal-row" style="justify-content:space-between;">
          <div class="bal-chip-row">
            ${(
              [
                ['new', '新号0级'],
                ['mid', '中培养4级'],
                ['max', '满培养'],
              ] as [TalentPresetId, string][]
            )
              .map(([tp, lbl]) => `<button class="bal-chip ${config.talentPreset === tp ? 'active' : ''}" data-tp="${tp}">${lbl}</button>`)
              .join('')}
          </div>
          <label>熟练度
            <select class="bal-select" id="bal-mastery">
              ${[1, 2, 3, 4, 5].map((lv) => `<option value="${lv}" ${config.masteryLevel === lv ? 'selected' : ''}>Lv.${lv}</option>`).join('')}
            </select>
          </label>
        </div>
      </div>

      <div class="bal-sec">
        <div class="bal-sec-head">
          <span>🗡️ 武器配装 (${config.weapons.length}/6)</span>
          <div style="display:flex;gap:4px;">
            <button class="bal-mini-btn" id="bal-all-t4" title="全部一键升至 T4">全T4</button>
            <button class="bal-mini-btn" id="bal-all-oc5" title="全部超限+5" ${config.endless ? '' : 'disabled'}>超限+5</button>
            <button class="bal-mini-btn" id="bal-add-weapon" ${config.weapons.length >= 6 ? 'disabled' : ''}>+武器</button>
          </div>
        </div>
        ${weaponSlotsHtml || '<div style="color:#64748b;font-size:10.5px;">暂无武器，点击「+武器」添加</div>'}
        ${computeSynergySummaryHtml()}
      </div>

      <div class="bal-sec">
        <button class="bal-fold-btn" id="bal-fold-relics">
          <span>👑 无尽圣遗物（已选 ${relicTotal}）</span><span>${foldRelics ? '▾' : '▸'}</span>
        </button>
        ${foldRelics ? `<div class="bal-stepper-grid" style="margin-top:6px;">${renderSteppers(ENDLESS_APEX_BLESSINGS, config.blessings, 'blessing')}</div>` : ''}
      </div>

      <div class="bal-sec">
        <button class="bal-fold-btn" id="bal-fold-bless">
          <span>✨ 金色祝福（已选 ${blessTotal}）</span><span>${foldBlessings ? '▾' : '▸'}</span>
        </button>
        ${foldBlessings ? `<div class="bal-stepper-grid" style="margin-top:6px;">${renderSteppers(BLESSINGS, config.blessings, 'blessing')}</div>` : ''}
      </div>

      <div class="bal-sec">
        <button class="bal-fold-btn" id="bal-fold-items">
          <span>🧩 商店模组（已选 ${itemTotal}）</span><span>${foldItems ? '▾' : '▸'}</span>
        </button>
        ${foldItems ? `<div class="bal-stepper-grid" style="margin-top:6px;">${renderSteppers(ITEMS, config.items, 'item')}</div>` : ''}
      </div>

      <div class="bal-sec">
        <div class="bal-sec-head">
          <span>🚀 真实连续成长模拟 (W1→目标层)</span>
          <span class="bal-sub">串联商店/合成/超限/掉落</span>
        </div>
        <div class="bal-chip-row">
          <button class="bal-chip green" id="bal-cont-100" title="以当前英雄/培养/种子从 W1 合法初始装备连打至 W100">🚀 连续W1→100</button>
          <button class="bal-chip accent" id="bal-cont-nostar" title="全程禁拿「星核铸体」对照路线，检验非星核 Boss 耗时">🚫 禁星核W100</button>
          <button class="bal-chip danger" id="bal-cont-afk" title="W1~W30 正常发育，W31 起不移动不放大招负向对照">🗿 W31+站桩对照</button>
        </div>
      </div>

      <div class="bal-sec">
        <div class="bal-sec-head">
          <span>⚡ 固定构筑跳层扫描 & 分享</span>
          <span class="bal-sub">每波重注当前配装与满血</span>
        </div>
        <div class="bal-chip-row">
          <button class="bal-chip accent" id="bal-sim-single">⚡ 极速单波</button>
          <button class="bal-chip green" id="bal-sweep-chapter">📋 扫 ${chObj.code} 全${chObj.waves.length}波</button>
          <button class="bal-chip purple" id="bal-sweep-30">📈 跳层 W5→30</button>
          <button class="bal-chip purple" id="bal-sweep-60">📈 跳层 W15→60</button>
          <button class="bal-chip purple" id="bal-sweep-100">📈 跳层 W30→100</button>
          <button class="bal-chip purple" id="bal-sweep-200">📈 跳层 W50→200</button>
        </div>
        <div class="bal-chip-row" style="margin-top:6px;">
          <button class="bal-chip" id="bal-export-json">📤 复制配装JSON</button>
          <button class="bal-chip" id="bal-import-json">📥 导入配装JSON</button>
        </div>
      </div>
    `;

    panelEl.querySelector('#bal-sanitize-build')?.addEventListener('click', () => {
      config = sanitizeSimBuild(config);
      renderSidebar(panelEl);
      launchLiveWave();
    });

    // 绑定所有事件
    panelEl.querySelectorAll<HTMLButtonElement>('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = SIM_BUILD_PRESETS[btn.dataset.preset ?? ''];
        if (!p) return;
        config = cloneBuildConfig(p);
        renderSidebar(panelEl);
        launchLiveWave();
      });
    });

    panelEl.querySelector('#bal-launch-btn')?.addEventListener('click', () => launchLiveWave());

    const applyWaveSelection = (nextWave: number, nextEndless: boolean = config.endless): void => {
      const maxChapterWave = CHAPTERS[config.chapterId].waves.length;
      const clamped = nextEndless ? Math.max(1, Math.floor(nextWave)) : Math.max(1, Math.min(maxChapterWave, Math.floor(nextWave)));
      if (autoScaleOnWave) {
        config = scaleSimBuildToWave(config, clamped, nextEndless);
      } else {
        config.endless = nextEndless;
        config.waveNumber = clamped;
      }
      renderSidebar(panelEl);
      launchLiveWave();
    };

    panelEl.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const m = btn.dataset.mode;
        if (m === 'endless') {
          applyWaveSelection(config.waveNumber, true);
        } else {
          config.chapterId = (m as ChapterId) || 'bamboo';
          const clamped = Math.min(config.waveNumber, CHAPTERS[config.chapterId].waves.length);
          applyWaveSelection(clamped, false);
        }
      });
    });

    panelEl.querySelectorAll<HTMLButtonElement>('[data-sc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        config.scenario = (btn.dataset.sc as SimScenario) || 'wave';
        renderSidebar(panelEl);
        launchLiveWave();
      });
    });

    const waveRange = panelEl.querySelector<HTMLInputElement>('#bal-wave-range');
    waveRange?.addEventListener('change', () => {
      applyWaveSelection(Number(waveRange.value) || 1);
    });

    const waveNumInput = panelEl.querySelector<HTMLInputElement>('#bal-wave-num');
    waveNumInput?.addEventListener('change', () => {
      applyWaveSelection(Number(waveNumInput.value) || 1);
    });

    panelEl.querySelectorAll<HTMLButtonElement>('[data-qwave]').forEach((btn) => {
      btn.addEventListener('click', () => {
        applyWaveSelection(Number(btn.dataset.qwave) || 1);
      });
    });

    panelEl.querySelector('#bal-autoscale-toggle')?.addEventListener('click', () => {
      autoScaleOnWave = !autoScaleOnWave;
      renderSidebar(panelEl);
    });

    panelEl.querySelector('#bal-scale-now')?.addEventListener('click', () => {
      config = scaleSimBuildToWave(config, config.waveNumber, config.endless);
      renderSidebar(panelEl);
      launchLiveWave();
    });

    panelEl.querySelectorAll<HTMLButtonElement>('[data-ctrl]').forEach((btn) => {
      btn.addEventListener('click', () => {
        config.controlMode = (btn.dataset.ctrl as SimControlMode) || 'auto_kite';
        renderSidebar(panelEl);
        opts.onStatusChanged?.();
      });
    });

    panelEl.querySelector('#bal-god-toggle')?.addEventListener('click', () => {
      config.godMode = !config.godMode;
      renderSidebar(panelEl);
      opts.onStatusChanged?.();
    });

    panelEl.querySelector<HTMLInputElement>('#bal-seed')?.addEventListener('change', (ev) => {
      config.seed = Math.max(1, Math.floor(Number((ev.currentTarget as HTMLInputElement).value) || 1));
    });

    panelEl.querySelector<HTMLInputElement>('#bal-gold')?.addEventListener('change', (ev) => {
      config.heldGold = Math.max(0, Math.floor(Number((ev.currentTarget as HTMLInputElement).value) || 0));
      launchLiveWave();
    });

    panelEl.querySelectorAll<HTMLButtonElement>('[data-hero]').forEach((btn) => {
      btn.addEventListener('click', () => {
        config.heroId = (btn.dataset.hero as HeroId) || 'star_cat';
        renderSidebar(panelEl);
        launchLiveWave();
      });
    });

    panelEl.querySelectorAll<HTMLButtonElement>('[data-tp]').forEach((btn) => {
      btn.addEventListener('click', () => {
        config.talentPreset = (btn.dataset.tp as TalentPresetId) || 'mid';
        renderSidebar(panelEl);
        launchLiveWave();
      });
    });

    panelEl.querySelector<HTMLSelectElement>('#bal-mastery')?.addEventListener('change', (ev) => {
      const v = Number((ev.currentTarget as HTMLSelectElement).value);
      config.masteryLevel = (v >= 1 && v <= 5 ? v : 3) as 1 | 2 | 3 | 4 | 5;
      launchLiveWave();
    });

    panelEl.querySelectorAll<HTMLDivElement>('.bal-wslot').forEach((row) => {
      const idx = Number(row.dataset.widx);
      row.querySelector<HTMLSelectElement>('.bal-w-def')?.addEventListener('change', (ev) => {
        config.weapons[idx].defId = (ev.currentTarget as HTMLSelectElement).value;
        renderSidebar(panelEl);
        launchLiveWave();
      });
      row.querySelector<HTMLSelectElement>('.bal-w-tier')?.addEventListener('change', (ev) => {
        config.weapons[idx].tier = (Number((ev.currentTarget as HTMLSelectElement).value) || 1) as WeaponTier;
        launchLiveWave();
      });
      row.querySelector<HTMLInputElement>('.bal-w-oc')?.addEventListener('change', (ev) => {
        config.weapons[idx].overclock = Math.max(0, Math.min(25, Math.floor(Number((ev.currentTarget as HTMLInputElement).value) || 0)));
        launchLiveWave();
      });
      row.querySelector<HTMLButtonElement>('.bal-w-del')?.addEventListener('click', () => {
        config.weapons.splice(idx, 1);
        renderSidebar(panelEl);
        launchLiveWave();
      });
    });

    panelEl.querySelector('#bal-add-weapon')?.addEventListener('click', () => {
      if (config.weapons.length >= 6) return;
      const ids = Object.keys(WEAPONS);
      const nextId = ids[config.weapons.length % ids.length];
      config.weapons.push({ defId: nextId, tier: 4, overclock: 0 });
      renderSidebar(panelEl);
      launchLiveWave();
    });

    panelEl.querySelector('#bal-all-t4')?.addEventListener('click', () => {
      for (const w of config.weapons) w.tier = 4;
      renderSidebar(panelEl);
      launchLiveWave();
    });

    panelEl.querySelector('#bal-all-oc5')?.addEventListener('click', () => {
      for (const w of config.weapons) w.overclock = Math.min(25, w.overclock + 5);
      renderSidebar(panelEl);
      launchLiveWave();
    });

    panelEl.querySelector('#bal-fold-relics')?.addEventListener('click', () => {
      foldRelics = !foldRelics;
      renderSidebar(panelEl);
    });
    panelEl.querySelector('#bal-fold-bless')?.addEventListener('click', () => {
      foldBlessings = !foldBlessings;
      renderSidebar(panelEl);
    });
    panelEl.querySelector('#bal-fold-items')?.addEventListener('click', () => {
      foldItems = !foldItems;
      renderSidebar(panelEl);
    });

    panelEl.querySelectorAll<HTMLButtonElement>('.bal-step-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const kind = btn.dataset.kind;
        const id = btn.dataset.id ?? '';
        const delta = Number(btn.dataset.delta) || 0;
        const max = Number(btn.dataset.max) || 99;
        const map = kind === 'item' ? config.items : config.blessings;
        const next = Math.max(0, Math.min(max, (map[id] ?? 0) + delta));
        if (next === 0) delete map[id];
        else map[id] = next;
        renderSidebar(panelEl);
        launchLiveWave();
      });
    });

    const triggerContinuous = (strategy: ContinuousStrategyId) => {
      lastSweep = null;
      lastSingleSim = null;
      lastContinuousSim = runContinuousProgressionSim({
        heroId: config.heroId,
        chapterId: config.chapterId,
        endless: true,
        talentPreset: config.talentPreset,
        masteryLevel: config.masteryLevel,
        seed: config.seed,
        targetWave: 100,
        strategy,
      });
      renderSweepModal();
    };
    panelEl.querySelector('#bal-cont-100')?.addEventListener('click', () => triggerContinuous('balanced'));
    panelEl.querySelector('#bal-cont-nostar')?.addEventListener('click', () => triggerContinuous('no_star_core'));
    panelEl.querySelector('#bal-cont-afk')?.addEventListener('click', () => triggerContinuous('afk_after_w30'));

    panelEl.querySelector('#bal-sim-single')?.addEventListener('click', () => {
      lastSweep = null;
      lastContinuousSim = null;
      lastSingleSim = runHeadlessWaveSim(config, 160);
      renderSweepModal();
    });

    const triggerSweep = (waves: number[]) => {
      lastSingleSim = null;
      lastContinuousSim = null;
      lastSweep = runEndlessSweepSim(config, waves, 130);
      renderSweepModal();
    };
    panelEl.querySelector('#bal-sweep-chapter')?.addEventListener('click', () => {
      lastSingleSim = null;
      lastContinuousSim = null;
      lastSweep = runChapterSweepSim(config, 140);
      renderSweepModal();
    });
    panelEl.querySelector('#bal-sweep-30')?.addEventListener('click', () => triggerSweep([5, 10, 15, 20, 25, 30]));
    panelEl.querySelector('#bal-sweep-60')?.addEventListener('click', () => triggerSweep([15, 20, 25, 30, 35, 40, 45, 50, 55, 60]));
    panelEl.querySelector('#bal-sweep-100')?.addEventListener('click', () => triggerSweep([30, 40, 50, 60, 70, 80, 90, 100]));
    panelEl.querySelector('#bal-sweep-200')?.addEventListener('click', () => triggerSweep([50, 75, 100, 125, 150, 175, 200]));

    panelEl.querySelector('#bal-export-json')?.addEventListener('click', (ev) => {
      const raw = JSON.stringify(config, null, 2);
      navigator.clipboard?.writeText(raw).catch(() => {});
      const btn = ev.currentTarget as HTMLButtonElement;
      btn.textContent = '✅ 已复制JSON';
      setTimeout(() => {
        btn.textContent = '📤 复制配装JSON';
      }, 1400);
    });

    panelEl.querySelector('#bal-import-json')?.addEventListener('click', () => {
      const raw = window.prompt('粘贴之前导出的配装 JSON：');
      if (!raw) return;
      const parsedRes = parseSimBuildJson(raw);
      if (!parsedRes.ok) {
        window.alert(`JSON 格式无效：${parsedRes.error}`);
        return;
      }
      const merged: SimBuildConfig = {
        ...cloneBuildConfig(config),
        ...parsedRes.config,
        name: parsedRes.config.name || '自定义导入配装',
      };
      const v = validateSimBuild(merged);
      config = v.isLegal ? merged : sanitizeSimBuild(merged);
      if (!v.isLegal) {
        window.alert(`检测到越界字段，已自动合规清洗：\n- ${v.violations.join('\n- ')}`);
      }
      if (sidebarHost) renderSidebar(sidebarHost);
      launchLiveWave();
    });
  }

  const controller: BalanceLabController = {
    activate() {
      active = true;
      dockEl.classList.remove('hidden');
      liveHudEl.classList.remove('hidden');
      if (lastSweep || lastSingleSim || lastContinuousSim) sweepEl.classList.remove('hidden');
      launchLiveWave();
    },
    deactivate() {
      active = false;
      fixedStepper.reset();
      dockEl.classList.add('hidden');
      liveHudEl.classList.add('hidden');
      sweepEl.classList.add('hidden');
      hideResultCard();
      const engine = opts.getEngine();
      if (engine) {
        engine.onCombatTelemetry = undefined;
        engine.sandboxMode = true;
      }
    },
    renderSidebar,
    getInput(manualInput: InputState): InputState {
      const engine = opts.getEngine();
      if (!engine || !active) return manualInput;
      if (config.controlMode === 'manual') return manualInput;
      if (config.controlMode === 'stationary') {
        return { moveX: 0, moveY: 0, aimWorldX: null, aimWorldY: null, manualAim: false };
      }
      return computeAutoKiteInput(engine, true);
    },
    beforeStep() {
      const engine = opts.getEngine();
      if (!engine || !active) return;
      // 实机观摩若拾取精英宝箱弹出三选一，自动关闭不中断测试
      if (engine.phase === 'blessing') {
        if (engine.pendingBlessings.length > 0) {
          engine.chooseBlessing(engine.pendingBlessings[0].id);
        } else {
          engine.phase = 'combat';
        }
      }
    },
    afterStep(dt: number) {
      const engine = opts.getEngine();
      if (!engine || !active) return;
      if (config.godMode && config.scenario === 'wave' && engine.playerHp <= 0) {
        engine.playerHp = Math.max(1, engine.stats.maxHp);
        engine.phase = 'combat';
      }
      // 波次中途拾取精英宝箱：自动跳过弹窗继续激战，不误判通关
      if (engine.phase === 'blessing' && engine.blessingReturnPhase === 'combat') {
        if (engine.pendingBlessings.length > 0) {
          engine.chooseBlessing(engine.pendingBlessings[0].id);
        } else {
          engine.phase = 'combat';
        }
      }
      ledger.advanceTime(dt, engine);
      const postPhase = engine.phase as GamePhase;
      const waveEnded =
        postPhase === 'defeat' ||
        postPhase === 'shop' ||
        postPhase === 'victory' ||
        (postPhase === 'blessing' && engine.blessingReturnPhase === 'shop');
      if (waveEnded) {
        updateLiveCombatBars(true);
        renderTelemetryDock(true);
        showLiveResultCard(engine);
      } else {
        updateLiveCombatBars(false);
        renderTelemetryDock(false);
      }
    },
    stepLive(frameDt: number, getManualInput: () => InputState): number {
      const engine = opts.getEngine();
      if (!engine || !active) return 0;
      return fixedStepper.advance(frameDt, (fixedDt) => {
        controller.beforeStep();
        if (engine.phase !== 'combat') return false;
        const inp = controller.getInput(getManualInput());
        engine.step(fixedDt, inp);
        controller.afterStep(fixedDt);
        return (engine.phase as GamePhase) === 'combat';
      });
    },
    getHudSummary(): string {
      const modeTag = config.endless ? `无尽 W${config.waveNumber}` : `${CHAPTERS[config.chapterId].code} W${config.waveNumber}`;
      const ctrlTag = config.controlMode === 'auto_kite' ? 'AI风筝' : config.controlMode === 'stationary' ? '站桩对照' : '手操';
      return `数值模拟 · ${modeTag} (${ctrlTag} · ${config.godMode ? '无敌' : '真实受击'}) · 阶数 ${TIER_META[config.weapons[0]?.tier ?? 1].label}`;
    },
    getConfig: () => config,
    isDockCollapsed: () => dockCollapsed,
  };
  return controller;
}
