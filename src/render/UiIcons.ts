/**
 * 统一线条风格的赛博战术 SVG 图标库（全面替代杂乱的操作系统 Emoji）
 */

const svg = (body: string, size = 14) =>
  `<svg class="ui-ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const ICONS = {
  coin: (s = 14) =>
    `<svg class="ui-ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9.2" fill="#f59e0b" stroke="#0f172a" stroke-width="1.6"/><circle cx="12" cy="12" r="6.8" fill="#fbbf24" stroke="#fef08a" stroke-width="1.2"/><polygon points="12,7.2 14.2,12 12,16.8 9.8,12" fill="#fef9c3"/></svg>`,
  stardust: (s = 14) =>
    `<svg class="ui-ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 2l2.6 6.8L21.5 11.5l-6.9 2.7L12 21l-2.6-6.8L2.5 11.5l6.9-2.7L12 2z" fill="#a855f7" stroke="#e9d5ff" stroke-width="1.5" stroke-linejoin="round"/><polygon points="12,7 13.6,11.5 12,16 10.4,11.5" fill="#ffffff"/></svg>`,
  lock: (s = 13) =>
    svg(`<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>`, s),
  unlock: (s = 13) =>
    svg(`<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.6-1.6"/>`, s),
  refresh: (s = 14) =>
    svg(`<path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/>`, s),
  play: (s = 13) =>
    `<svg class="ui-ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="6,4 20,12 6,20"/></svg>`,
  pause: (s = 13) =>
    `<svg class="ui-ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>`,
  soundOn: (s = 14) =>
    svg(`<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/>`, s),
  soundOff: (s = 14) =>
    svg(
      `<g opacity="0.58"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 9.2a4.2 4.2 0 0 1 0 5.6"/></g><line x1="3" y1="3" x2="21" y2="21" stroke="#0b1122" stroke-width="4.4"/><line x1="3" y1="3" x2="21" y2="21" stroke="#fb7185" stroke-width="2.4"/>`,
      s,
    ),
  music: (s = 14) =>
    svg(`<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>`, s),
  musicOff: (s = 14) =>
    svg(
      `<g opacity="0.58"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></g><line x1="3" y1="3" x2="21" y2="21" stroke="#0b1122" stroke-width="4.4"/><line x1="3" y1="3" x2="21" y2="21" stroke="#fb7185" stroke-width="2.4"/>`,
      s,
    ),
  target: (s = 14) =>
    svg(`<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/><line x1="2" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="22" y2="12"/>`, s),
  sell: (s = 12) =>
    svg(`<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/>`, s),
  arrowRight: (s = 15) =>
    svg(`<line x1="5" y1="12" x2="19" y2="12"/><polyline points="13 6 19 12 13 18"/>`, s),
  check: (s = 13) =>
    svg(`<polyline points="20 6 9 17 4 12"/>`, s),
  crown: (s = 14) =>
    svg(`<path d="M3 18h18l-2-10-4 4-3-6-3 6-4-4-2 10z"/>`, s),
  heart: (s = 14) =>
    `<svg class="ui-ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="#fb7185" aria-hidden="true"><path d="M12 21s-7.5-4.8-9.5-9C1 8.5 3.3 5 6.8 5c2 0 3.7 1.1 5.2 2.8C13.5 6.1 15.2 5 17.2 5 20.7 5 23 8.5 21.5 12c-2 4.2-9.5 9-9.5 9z"/></svg>`,
  flame: (s = 14) =>
    `<svg class="ui-ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="#fb923c" aria-hidden="true"><path d="M12 2c2 4 6 5.5 6 11a6 6 0 1 1-12 0c0-2.5 1.2-4.8 3-6.5-.2 2 .8 3 2 3.5C10.5 7 11 4.5 12 2z"/></svg>`,
  // 5 大武器羁绊矢量徽章
  tagBlade: (s = 13) =>
    svg(`<path d="M14.5 17.5L3 6V3h3l11.5 11.5"/><path d="M13 19l6-6"/><path d="M16 16l4 4"/>`, s),
  tagGun: (s = 13) =>
    svg(`<path d="M3 9h15l3 3h-5l-1 4h-4l-1-3H5l-2 4V9z"/>`, s),
  tagThunder: (s = 13) =>
    svg(`<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>`, s),
  tagArcane: (s = 13) =>
    svg(`<polygon points="12 2 19 12 12 22 5 12 12 2"/><circle cx="12" cy="12" r="2.2"/>`, s),
  tagSwift: (s = 13) =>
    svg(`<path d="M3 8h13a3 3 0 1 0-3-3"/><path d="M3 12h16a3 3 0 1 1-3 3"/><path d="M3 16h9"/>`, s),
  // 道具通用战术徽章
  itemCore: (s = 26) =>
    `<svg class="ui-ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 20 7 20 17 12 22 4 17 4 7 12 2" fill="currentColor" fill-opacity="0.14"/><circle cx="12" cy="12" r="3.5"/></svg>`,
  home: (s = 14) =>
    svg(`<path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/>`, s),
  scroll: (s = 14) =>
    svg(`<path d="M8 21h12a2 2 0 0 0 2-2v-2H10v2a2 2 0 1 1-4 0V5a2 2 0 1 0-4 0v3h4"/><path d="M19 17V5a2 2 0 0 0-2-2H4"/>`, s),
  book: (s = 14) =>
    svg(`<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>`, s),
  gift: (s = 14) =>
    svg(`<polyline points="20 12 20 22 4 22 4 12"/><rect x="2" y="7" width="20" height="5" rx="1"/><line x1="12" y1="22" x2="12" y2="7"/><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z"/><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"/>`, s),
  settings: (s = 14) =>
    svg(`<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>`, s),
};

export function getSynergyIconSvg(tag: string, size = 13): string {
  if (tag === 'blade') return ICONS.tagBlade(size);
  if (tag === 'gun') return ICONS.tagGun(size);
  if (tag === 'thunder') return ICONS.tagThunder(size);
  if (tag === 'arcane') return ICONS.tagArcane(size);
  return ICONS.tagSwift(size);
}

/**
 * 6 大英雄主动大招专属赛博矢量 SVG 徽章（彻底告别突兀的操作系统 Emoji）
 */
export function getSkillIconSvg(kind: string, size = 30): string {
  const wrap = (body: string) =>
    `<svg class="skill-svg-ico" width="${size}" height="${size}" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  switch (kind) {
    case 'flame_whirlwind':
      // 焚天炎轮：实心炽焰火核 + 旋风火弧
      return wrap(
        `<path d="M14 3.5c3.4 3.6 7.5 6 7.5 11.5a7.5 7.5 0 0 1-15 0c0-3.2 1.6-5.8 3.8-7.8 0 2.1 1.2 3.3 2.6 4C12.3 8.2 13 5.6 14 3.5z" fill="currentColor" fill-opacity="0.88" stroke="#0f172a" stroke-width="1.4"/><path d="M14 10.5c1.6 1.8 3 3.2 3 5.4a3 3 0 0 1-6 0c0-1.6.9-3 3-5.4z" fill="#fef08a" stroke="none"/><path d="M4.5 18.5a11 11 0 0 0 19 0" stroke-width="2"/>`,
      );
    case 'emp_shockwave':
      // 天雷劫域：实心深靛雷域核 + 实心高能闪电
      return wrap(
        `<circle cx="14" cy="14" r="10.5" fill="#1e1b4b" stroke="currentColor" stroke-width="2"/><polygon points="15.5 5.5 8.5 15 13.8 15 12.5 22.5 19.5 13 14.2 13 15.5 5.5" fill="currentColor" stroke="#ffffff" stroke-width="1.1"/>`,
      );
    case 'frost_nova':
      // 极寒冰域：实心冰晶六角核 + 锐利霜刺
      return wrap(
        `<line x1="14" y1="3" x2="14" y2="25" stroke-width="2.2"/><line x1="4.5" y1="8.5" x2="23.5" y2="19.5" stroke-width="2.2"/><line x1="23.5" y1="8.5" x2="4.5" y2="19.5" stroke-width="2.2"/><polygon points="14 7.2 19.8 10.6 19.8 17.4 14 20.8 8.2 17.4 8.2 10.6" fill="currentColor" stroke="#0f172a" stroke-width="1.5"/><polygon points="14 10.4 17 12.2 17 15.8 14 17.6 11 15.8 11 12.2" fill="#ffffff" stroke="none"/>`,
      );
    case 'bullet_barrage':
      // 星穹狂潮：实心星弹核心 + 8 向实体星芒射线
      return wrap(
        `<circle cx="14" cy="14" r="5.2" fill="currentColor" stroke="#0f172a" stroke-width="1.4"/><circle cx="14" cy="14" r="2.2" fill="#ffffff" stroke="none"/><path d="M14 2.5v4.8M14 20.7v4.8M2.5 14h4.8M20.7 14h4.8M5.8 5.8l3.4 3.4M18.8 18.8l3.4 3.4M22.2 5.8l-3.4 3.4M9.2 18.8l-3.4 3.4" stroke-width="2.2"/>`,
      );
    case 'shadow_twin_slash':
      // 影界绝狱：实心双刃星芒交叉斩
      return wrap(
        `<polygon points="14 2.5 16.8 11.2 25.5 14 16.8 16.8 14 25.5 11.2 16.8 2.5 14 11.2 11.2" fill="currentColor" fill-opacity="0.86" stroke="#0f172a" stroke-width="1.4"/><path d="M5 21L21 5M7 7l14 14" stroke="#ffffff" stroke-width="2"/>`,
      );
    default:
      // 瞬步斩：实心月牙星刃斩弧
      return wrap(
        `<path d="M4.5 20.5C8.5 8.5 16 4.5 23.5 4.5c-2 7.5-6.5 14.5-19 16z" fill="currentColor" fill-opacity="0.88" stroke="#0f172a" stroke-width="1.4"/><path d="M6.5 21.5L21.5 6.5" stroke="#ffffff" stroke-width="2"/><path d="M15.5 21.5l6.5-6.5" stroke-width="2"/>`,
      );
  }
}

/**
 * 章节地图与无尽模式赛博主题徽章 SVG（让地图选择一眼可辨、脱离纯文本感）
 */
export function getChapterEmblemSvg(chapterId: 'bamboo' | 'shrine' | 'void' | 'endless' | 'daily', size = 38): string {
  switch (chapterId) {
    case 'bamboo':
      // CH.01 夜竹幽林：霓虹翠竹 + 弯月
      return `<svg class="ch-emblem-svg" width="${size}" height="${size}" viewBox="0 0 40 40" fill="none" aria-hidden="true">
        <defs><radialGradient id="chBgBamboo" cx="50%" cy="45%" r="55%"><stop offset="0%" stop-color="#34d399" stop-opacity="0.34"/><stop offset="100%" stop-color="#064e3b" stop-opacity="0.06"/></radialGradient></defs>
        <rect x="2" y="2" width="36" height="36" rx="8" fill="url(#chBgBamboo)" stroke="#34d399" stroke-opacity="0.55" stroke-width="1.4"/>
        <path d="M27.5 11.5a5.5 5.5 0 1 1-6.5 7.4 4.4 4.4 0 0 0 6.5-7.4z" fill="#a7f3d0" opacity="0.9"/>
        <path d="M12 33V11M12 19l-4-2M12 25l4-2.5M19 33V15M19 22l4.5-2.5M26.5 33V20" stroke="#34d399" stroke-width="2.2" stroke-linecap="round"/>
        <path d="M10.5 16h3M10.5 23h3M17.5 21h3M17.5 28h3" stroke="#d1fae5" stroke-width="1.3" stroke-linecap="round"/>
      </svg>`;
    case 'shrine':
      // CH.02 霓虹神殿：绯红赛博鸟居 + 妖狐灵火
      return `<svg class="ch-emblem-svg" width="${size}" height="${size}" viewBox="0 0 40 40" fill="none" aria-hidden="true">
        <defs><radialGradient id="chBgShrine" cx="50%" cy="45%" r="55%"><stop offset="0%" stop-color="#fb7185" stop-opacity="0.36"/><stop offset="100%" stop-color="#4c0519" stop-opacity="0.08"/></radialGradient></defs>
        <rect x="2" y="2" width="36" height="36" rx="8" fill="url(#chBgShrine)" stroke="#fb7185" stroke-opacity="0.6" stroke-width="1.4"/>
        <path d="M8 13.5Q20 10 32 13.5" stroke="#fb7185" stroke-width="2.6" stroke-linecap="round"/>
        <path d="M10.5 18.5h19" stroke="#fda4af" stroke-width="2" stroke-linecap="round"/>
        <path d="M14 14v18M26 14v18M20 13v5.5" stroke="#fb7185" stroke-width="2.2" stroke-linecap="round"/>
        <path d="M20 22c1.6 2 3.2 3 3.2 5.4a3.2 3.2 0 1 1-6.4 0c0-2.4 1.6-3.4 3.2-5.4z" fill="#fde047" opacity="0.92"/>
      </svg>`;
    case 'void':
      // CH.03 赛博虚空：霓虹脉冲六边形矩阵核心
      return `<svg class="ch-emblem-svg" width="${size}" height="${size}" viewBox="0 0 40 40" fill="none" aria-hidden="true">
        <defs><radialGradient id="chBgVoid" cx="50%" cy="50%" r="55%"><stop offset="0%" stop-color="#c084fc" stop-opacity="0.38"/><stop offset="100%" stop-color="#2e1065" stop-opacity="0.08"/></radialGradient></defs>
        <rect x="2" y="2" width="36" height="36" rx="8" fill="url(#chBgVoid)" stroke="#c084fc" stroke-opacity="0.6" stroke-width="1.4"/>
        <polygon points="20,7 31,13.5 31,26.5 20,33 9,26.5 9,13.5" stroke="#c084fc" stroke-width="1.9" fill="#a855f7" fill-opacity="0.16"/>
        <polygon points="20,12.5 26,16 26,24 20,27.5 14,24 14,16" stroke="#38bdf8" stroke-width="1.6" fill="#38bdf8" fill-opacity="0.18"/>
        <circle cx="20" cy="20" r="2.8" fill="#f0abfc"/>
      </svg>`;
    case 'daily':
      // DAILY 每日特训：星穹青电脉冲核
      return `<svg class="ch-emblem-svg" width="${size}" height="${size}" viewBox="0 0 40 40" fill="none" aria-hidden="true">
        <defs><radialGradient id="chBgDaily" cx="50%" cy="50%" r="55%"><stop offset="0%" stop-color="#38bdf8" stop-opacity="0.42"/><stop offset="100%" stop-color="#082f49" stop-opacity="0.08"/></radialGradient></defs>
        <rect x="2" y="2" width="36" height="36" rx="8" fill="url(#chBgDaily)" stroke="#38bdf8" stroke-opacity="0.72" stroke-width="1.4"/>
        <circle cx="20" cy="20" r="11.5" stroke="#67e8f9" stroke-opacity="0.45" stroke-width="1.4" stroke-dasharray="4 3"/>
        <polygon points="22,8.5 12.5,21.5 19.2,21.5 17.5,31.5 27.5,18.5 20.8,18.5" fill="#fde047" stroke="#0f172a" stroke-width="1.4" stroke-linejoin="round"/>
      </svg>`;
    default:
      // ENDLESS 无尽突围：鎏金无限符 + 冲榜皇冠芒
      return `<svg class="ch-emblem-svg" width="${size}" height="${size}" viewBox="0 0 40 40" fill="none" aria-hidden="true">
        <defs><radialGradient id="chBgEndless" cx="50%" cy="50%" r="55%"><stop offset="0%" stop-color="#fbbf24" stop-opacity="0.4"/><stop offset="100%" stop-color="#451a03" stop-opacity="0.08"/></radialGradient></defs>
        <rect x="2" y="2" width="36" height="36" rx="8" fill="url(#chBgEndless)" stroke="#fbbf24" stroke-opacity="0.65" stroke-width="1.4"/>
        <path d="M14 25c-2.8 0-5-2.2-5-5s2.2-5 5-5c3.5 0 6 5 12 5 2.8 0 5-2.2 5-5s-2.2-5-5-5c-3.5 0-6 5-12 5z" stroke="#fde047" stroke-width="2.4" stroke-linecap="round"/>
        <path d="M20 7.5l1.2 2.8 2.8 1.2-2.8 1.2L20 15.5l-1.2-2.8-2.8-1.2 2.8-1.2L20 7.5z" fill="#fef08a"/>
      </svg>`;
  }
}

/**
 * 星魂天赋专属赛博实心徽章（6 项属性，与主角同款饱满色块 + 锐利细描边，彻底告别半透明空心线框）
 */
export function getTalentIconSvg(talentId: string, size = 20): string {
  switch (talentId) {
    case 'vitality':
      return `<svg class="ui-ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 20.8s-7.4-4.7-9.4-8.8C1.2 8.4 3.5 4.8 7 4.8c2 0 3.7 1.1 5 2.8 1.3-1.7 3-2.8 5-2.8 3.5 0 5.8 3.6 4.4 7.2-2 4.1-9.4 8.8-9.4 8.8z" fill="#f43f5e" stroke="#0f172a" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 9.2v5.6M9.2 12h5.6" stroke="#ffffff" stroke-width="2.1" stroke-linecap="round"/></svg>`;
    case 'might':
      return `<svg class="ui-ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M15.2 3.5l5.3 0 0 5.3-9.8 9.8-5.3-5.3L15.2 3.5z" fill="#fb923c" stroke="#0f172a" stroke-width="1.6" stroke-linejoin="round"/><path d="M14.8 6.2l3 3-7.2 7.2-1.8-1.8z" fill="#fef08a"/><path d="M4 20l4.8-4.8M7.5 11.5l5 5" stroke="#fbbf24" stroke-width="2.4" stroke-linecap="round"/></svg>`;
    case 'agility':
      return `<svg class="ui-ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true"><polygon points="4,17 13,5 17,5 12,12 20,12 10,20 12,14 4,17" fill="#34d399" stroke="#0f172a" stroke-width="1.5" stroke-linejoin="round"/><path d="M3 8.5h6M2.5 12h5" stroke="#a7f3d0" stroke-width="2" stroke-linecap="round"/></svg>`;
    case 'fortune':
      return `<svg class="ui-ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9.2" fill="#f59e0b" stroke="#0f172a" stroke-width="1.6"/><circle cx="12" cy="12" r="6.6" fill="#fbbf24" stroke="#fef08a" stroke-width="1.2"/><polygon points="12,6.8 14.5,12 12,17.2 9.5,12" fill="#ffffff"/></svg>`;
    case 'focus':
      return `<svg class="ui-ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="#1e3a8a" stroke="#38bdf8" stroke-width="2"/><circle cx="12" cy="12" r="4" fill="#38bdf8"/><circle cx="12" cy="12" r="1.8" fill="#ffffff"/><path d="M12 2v3.5M12 18.5V22M2 12h3.5M18.5 12H22" stroke="#bae6fd" stroke-width="2" stroke-linecap="round"/></svg>`;
    default:
      // haste
      return `<svg class="ui-ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true"><polygon points="14 2 4.5 13.5 11.8 13.5 10 22 19.5 10.5 12.2 10.5 14 2" fill="#c084fc" stroke="#0f172a" stroke-width="1.6" stroke-linejoin="round"/><polygon points="13 5.5 7.6 12.2 12 12.2 11.2 17.8 16.4 11.8 12.4 11.8" fill="#f5d0fe"/></svg>`;
  }
}

/**
 * 9 种精英金色祝福 + 5 种无尽首领圣遗物 专属实心赛博徽章 SVG（用于三选一弹窗与祝福图鉴）
 */
export function getBlessingIconSvg(blessingId: string, color: string, size = 34): string {
  const frame = (inner: string, rim = color) =>
    `<svg class="blessing-svg-ico" width="${size}" height="${size}" viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <polygon points="18,2 32,10 32,26 18,34 4,26 4,10" fill="#1e293b" stroke="${rim}" stroke-width="2" stroke-linejoin="round"/>
      <polygon points="18,5 29,11.5 29,24.5 18,31 7,24.5 7,11.5" fill="#1e1b4b" stroke="${rim}" stroke-opacity="0.45" stroke-width="1"/>
      ${inner}
    </svg>`;

  switch (blessingId) {
    case 'blessing_burn':
      return frame(`<path d="M18 8c3.6 3.8 7 6.2 7 11.2a7 7 0 1 1-14 0c0-3 1.5-5.4 3.4-7.2 0 2 1.2 3 2.4 3.6C16.2 12.5 17 10 18 8z" fill="#fb923c" stroke="#0f172a" stroke-width="1.2"/><path d="M18 14.5c1.6 1.8 2.8 3 2.8 5a2.8 2.8 0 1 1-5.6 0c0-1.5.9-2.8 2.8-5z" fill="#fef08a"/>`);
    case 'blessing_echo':
      return frame(`<path d="M9 24C12 14 17 10 25 10c-2 6-5.5 12-16 14z" fill="#38bdf8" stroke="#0f172a" stroke-width="1.2"/><path d="M13 26.5c2.2-7 6-10 13-10.5-1.5 4.8-4.5 9-13 10.5z" fill="#bae6fd" stroke="#0f172a" stroke-width="1"/>`);
    case 'blessing_greed':
      return frame(`<circle cx="18" cy="18" r="8.5" fill="#f59e0b" stroke="#0f172a" stroke-width="1.3"/><circle cx="18" cy="18" r="6" fill="#fbbf24" stroke="#fef08a" stroke-width="1"/><polygon points="18,13 20.6,18 18,23 15.4,18" fill="#ffffff"/>`);
    case 'blessing_overdrive':
      return frame(`<polygon points="20 7.5 10.5 19 17.5 19 16 28.5 25.5 17 18.5 17" fill="#34d399" stroke="#0f172a" stroke-width="1.3" stroke-linejoin="round"/><polygon points="19 11 13.5 17.8 18 17.8 17.2 24.5 22.5 18 18.2 18" fill="#ecfdf5"/>`);
    case 'blessing_aegis':
      return frame(`<path d="M18 8.5L26.5 12v6.5c0 4.8-3.6 8.3-8.5 10-4.9-1.7-8.5-5.2-8.5-10V12L18 8.5z" fill="#0284c7" stroke="#bae6fd" stroke-width="1.5" stroke-linejoin="round"/><polygon points="18,12.5 22,18 18,23.5 14,18" fill="#e0f2fe"/>`);
    case 'blessing_titan':
      return frame(`<polygon points="18,8 27,18 18,28 9,18" fill="#f43f5e" stroke="#fda4af" stroke-width="1.4" stroke-linejoin="round"/><polygon points="18,12.5 22.5,18 18,23.5 13.5,18" fill="#fff1f2"/>`);
    case 'blessing_magnet':
      return frame(`<path d="M12 11v7a6 6 0 0 0 12 0v-7h-3.6v7a2.4 2.4 0 0 1-4.8 0v-7H12z" fill="#a78bfa" stroke="#0f172a" stroke-width="1.2"/><rect x="12" y="10" width="3.6" height="3.2" fill="#f43f5e"/><rect x="20.4" y="10" width="3.6" height="3.2" fill="#38bdf8"/><circle cx="18" cy="10" r="2" fill="#fef08a"/>`);
    case 'blessing_vamp':
      return frame(`<path d="M18 26.5s-6.8-4.2-8.6-8c-1.2-3.2.8-6.4 4-6.4 1.8 0 3.3 1 4.6 2.5 1.3-1.5 2.8-2.5 4.6-2.5 3.2 0 5.2 3.2 4 6.4-1.8 3.8-8.6 8-8.6 8z" fill="#e11d48" stroke="#fda4af" stroke-width="1.3"/><polygon points="18,15 20.4,19 18,22.5 15.6,19" fill="#fff1f2"/>`);
    case 'blessing_pierce':
      return frame(`<line x1="9" y1="25" x2="25" y2="11" stroke="#c084fc" stroke-width="3.2" stroke-linecap="round"/><polygon points="27.5,8.5 18.5,10 23.5,12 24,17.5" fill="#f5d0fe" stroke="#0f172a" stroke-width="1"/><path d="M12 14l10 10" stroke="#38bdf8" stroke-width="2" stroke-linecap="round"/>`);
    case 'endless_phase_shield':
      return frame(`<circle cx="18" cy="18" r="8.5" fill="#0284c7" stroke="#67e8f9" stroke-width="1.8"/><polygon points="18,11 23.5,18 18,25 12.5,18" fill="#e0f2fe"/>`, '#38bdf8');
    case 'endless_gold_bastion':
      return frame(`<path d="M18 8.5L26.5 12v6.5c0 4.8-3.6 8.3-8.5 10-4.9-1.7-8.5-5.2-8.5-10V12L18 8.5z" fill="#f59e0b" stroke="#fef08a" stroke-width="1.5"/><polygon points="18,12.5 21.5,18 18,23.5 14.5,18" fill="#ffffff"/>`, '#fbbf24');
    case 'endless_blood_core':
      return frame(`<circle cx="18" cy="18" r="8" fill="#e11d48" stroke="#fda4af" stroke-width="1.6"/><polygon points="18,11 21,15 25,18 21,21 18,25 15,21 11,18 15,15" fill="#fef08a"/>`, '#fb7185');
    case 'endless_armor_pierce':
      return frame(`<polygon points="18,8 26,18 18,28 10,18" fill="#9333ea" stroke="#e9d5ff" stroke-width="1.5"/><line x1="11" y1="25" x2="25" y2="11" stroke="#fef08a" stroke-width="2.6" stroke-linecap="round"/>`, '#c084fc');
    default:
      // endless_blood_oath
      return frame(`<polygon points="18,7 22,14 29,18 22,22 18,29 14,22 7,18 14,14" fill="#f43f5e" stroke="#fef08a" stroke-width="1.4"/><circle cx="18" cy="18" r="3.4" fill="#ffffff"/>`, '#f43f5e');
  }
}
