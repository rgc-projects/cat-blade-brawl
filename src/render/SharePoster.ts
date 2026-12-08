/**
 * V1.36 零后端炫耀战报 PNG 生成器（离屏 Canvas 绘制赛博霓虹竖版海报）
 */
import { TIER_META, WEAPONS } from '@core/catalog';
import { CHAPTERS, CRISIS_LEVELS } from '@core/chapters';
import { ChapterId, CrisisLevel, WeaponTier } from '@core/types';

export interface SharePosterPayload {
  titleText: string;
  titleColor: string;
  heroName: string;
  skinName: string;
  mode: 'chapter' | 'endless' | 'daily';
  chapterId: ChapterId;
  crisisLevel: CrisisLevel;
  wave: number;
  cleared: boolean;
  kills: number;
  maxCombo: number;
  totalDamage: number;
  mvpLabel: string;
  mvpSharePct: number;
  weapons: Array<{ defId: string; tier: number; overclockLevel: number }>;
  dateKey: string;
}

function fmtDmg(n: number): string {
  if (n >= 100_000_000) return `${(n / 100_000_000).toFixed(2)}亿`;
  if (n >= 100_000) return `${(n / 10_000).toFixed(1)}万`;
  return Math.round(n).toLocaleString('zh-CN');
}

export function renderSharePosterDataUrl(payload: SharePosterPayload): string | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  const W = 720;
  const H = 1040;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // 背景渐变
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#090e1f');
  bg.addColorStop(0.5, '#131632');
  bg.addColorStop(1, '#090b18');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // 霓虹网格与边框
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= W; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  for (let y = 0; y <= H; y += 40) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  ctx.strokeStyle = payload.cleared ? '#fbbf24' : '#38bdf8';
  ctx.lineWidth = 3;
  ctx.strokeRect(24, 24, W - 48, H - 48);

  // 顶部品牌与称号
  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 20px "Microsoft YaHei", sans-serif';
  ctx.fillText('猫刃突围 // CYBER BLADE V1.50', 48, 72);

  ctx.fillStyle = payload.titleColor || '#fde047';
  ctx.font = 'bold 22px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`✦ ${payload.titleText}`, W - 48, 72);
  ctx.textAlign = 'left';

  // 主标题
  const chName = CHAPTERS[payload.chapterId]?.name ?? '夜竹幽林';
  const modeBanner =
    payload.mode === 'daily'
      ? `⚡ 每日异变特训 · 第 ${payload.wave} 波`
      : payload.mode === 'endless'
        ? `∞ 无尽突围 · 抵达第 ${payload.wave} 层`
        : `${chName}${payload.crisisLevel > 0 ? ` · ${CRISIS_LEVELS[payload.crisisLevel].name}` : ''} · 第 ${payload.wave} 波`;

  ctx.fillStyle = payload.cleared ? '#fde047' : '#f8fafc';
  ctx.font = 'bold 46px "Microsoft YaHei", sans-serif';
  ctx.fillText(payload.cleared ? '突围凯旋 · 战报档案' : '星穹征途 · 战报档案', 48, 152);

  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 22px "Microsoft YaHei", sans-serif';
  ctx.fillText(`${payload.heroName}（${payload.skinName}）`, 48, 194);

  ctx.fillStyle = '#67e8f9';
  ctx.font = 'bold 24px "Microsoft YaHei", sans-serif';
  ctx.fillText(modeBanner, 48, 236);

  // 4 格核心 KPI
  const kpis = [
    { label: '抵达波次', val: `W${payload.wave}`, color: '#fde047' },
    { label: '本局击败', val: `${payload.kills}`, color: '#34d399' },
    { label: '最高连击', val: `${payload.maxCombo}`, color: '#38bdf8' },
    { label: '累计输出', val: fmtDmg(payload.totalDamage), color: '#fb7185' },
  ];
  const cardW = 148;
  const cardGap = 10;
  kpis.forEach((k, i) => {
    const cx = 48 + i * (cardW + cardGap);
    const cy = 276;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.fillRect(cx, cy, cardW, 108);
    ctx.strokeRect(cx, cy, cardW, 108);

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 16px "Microsoft YaHei", sans-serif';
    ctx.fillText(k.label, cx + 16, cy + 34);
    ctx.fillStyle = k.color;
    ctx.font = 'bold 30px "Microsoft YaHei", sans-serif';
    ctx.fillText(k.val, cx + 16, cy + 80);
  });

  // 终局 6 神兵阵列
  ctx.fillStyle = '#cbd5e1';
  ctx.font = 'bold 22px "Microsoft YaHei", sans-serif';
  ctx.fillText(`终局神兵配装 (${payload.weapons.length}/6)`, 48, 444);

  const slots = payload.weapons.slice(0, 6);
  slots.forEach((w, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const wx = 48 + col * 316;
    const wy = 468 + row * 94;
    const def = WEAPONS[w.defId];
    const tm = TIER_META[Math.max(1, Math.min(4, w.tier)) as WeaponTier];
    const accent = w.overclockLevel > 0 ? '#fbbf24' : tm.color;

    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.fillRect(wx, wy, 304, 78);
    ctx.strokeRect(wx, wy, 304, 78);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 22px "Microsoft YaHei", sans-serif';
    ctx.fillText(def?.name ?? w.defId, wx + 18, wy + 34);

    ctx.fillStyle = accent;
    ctx.font = 'bold 18px "Microsoft YaHei", sans-serif';
    const tierTxt = w.overclockLevel > 0 ? `✦ 神阶 +${w.overclockLevel}` : `${tm.label} (T${w.tier})`;
    ctx.fillText(tierTxt, wx + 18, wy + 62);
  });

  // MVP 输出高光条
  ctx.fillStyle = 'rgba(30, 22, 54, 0.92)';
  ctx.strokeStyle = 'rgba(192, 132, 252, 0.55)';
  ctx.lineWidth = 2;
  ctx.fillRect(48, 780, W - 96, 118);
  ctx.strokeRect(48, 780, W - 96, 118);

  ctx.fillStyle = '#e9d5ff';
  ctx.font = 'bold 20px "Microsoft YaHei", sans-serif';
  ctx.fillText('本局核心输出 MVP', 70, 818);
  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 28px "Microsoft YaHei", sans-serif';
  ctx.fillText(
    payload.mvpLabel ? `${payload.mvpLabel} · 占比 ${payload.mvpSharePct}%` : '全员协同作战',
    70,
    862,
  );

  // 底部日期水印
  ctx.fillStyle = '#64748b';
  ctx.font = '18px "Microsoft YaHei", sans-serif';
  ctx.fillText(`战报日期 ${payload.dateKey} · 欢迎在 TapTap 分享你的终局神装构筑`, 48, H - 56);

  return canvas.toDataURL('image/png');
}

export function downloadSharePosterPng(payload: SharePosterPayload): boolean {
  const dataUrl = renderSharePosterDataUrl(payload);
  if (!dataUrl) return false;
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = `cat-blade-report-${payload.dateKey}-w${payload.wave}.png`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  return true;
}
