/**
 * 统一线条风格的赛博战术 SVG 图标库（全面替代杂乱的操作系统 Emoji）
 */

const svg = (body: string, size = 14) =>
  `<svg class="ui-ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const ICONS = {
  coin: (s = 14) =>
    `<svg class="ui-ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="#fbbf24" fill-opacity="0.2" stroke="#fbbf24" stroke-width="2"/><path d="M12 7v10M9 10h6M9 14h6" stroke="#fde047" stroke-width="1.8" stroke-linecap="round"/></svg>`,
  stardust: (s = 14) =>
    `<svg class="ui-ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 2l2.4 6.6L21 11l-6.6 2.4L12 20l-2.4-6.6L3 11l6.6-2.4L12 2z" fill="#c084fc" fill-opacity="0.28" stroke="#e9d5ff" stroke-width="1.8" stroke-linejoin="round"/></svg>`,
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
    svg(`<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="22" y1="9" x2="16" y2="15"/><line x1="16" y1="9" x2="22" y2="15"/>`, s),
  music: (s = 14) =>
    svg(`<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>`, s),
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
    `<svg class="skill-svg-ico" width="${size}" height="${size}" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  switch (kind) {
    case 'flame_whirlwind':
      // 烈焰旋风斩：双弧旋风火刃
      return wrap(
        `<path d="M14 4c3 3.5 7 5.5 7 11a7 7 0 0 1-14 0c0-3 1.5-5.5 3.5-7.5 0 2 1.2 3.2 2.5 3.8C12.2 8.5 13 6 14 4z" fill="currentColor" fill-opacity="0.22"/><path d="M4.5 17.5a11 11 0 0 0 19 0" stroke-dasharray="3 3"/>`,
      );
    case 'emp_shockwave':
      // 电磁震荡：高压电磁脉冲波
      return wrap(
        `<circle cx="14" cy="14" r="10.5" stroke-dasharray="4 3" opacity="0.65"/><circle cx="14" cy="14" r="6" fill="currentColor" fill-opacity="0.16"/><polygon points="15 7 9.5 15 14 15 13 21 18.5 13 14 13 15 7" fill="currentColor" fill-opacity="0.35"/>`,
      );
    case 'frost_nova':
      // 绝对零度：六瓣霜华冰晶
      return wrap(
        `<line x1="14" y1="3" x2="14" y2="25"/><line x1="4.5" y1="8.5" x2="23.5" y2="19.5"/><line x1="23.5" y1="8.5" x2="4.5" y2="19.5"/><polygon points="14 8.5 18.8 11.2 18.8 16.8 14 19.5 9.2 16.8 9.2 11.2" fill="currentColor" fill-opacity="0.24"/>`,
      );
    case 'bullet_barrage':
      // 弹幕过载：放射星弹齐射
      return wrap(
        `<circle cx="14" cy="14" r="3.5" fill="currentColor" fill-opacity="0.35"/><path d="M14 3v5M14 20v5M3 14h5M20 14h5M6.2 6.2l3.5 3.5M18.3 18.3l3.5 3.5M21.8 6.2l-3.5 3.5M9.7 18.3l-3.5 3.5"/>`,
      );
    case 'shadow_twin_slash':
      // 影阵双斩：双星芒虚空交叉斩
      return wrap(
        `<path d="M5 21L21 5"/><path d="M7 7l14 14"/><polygon points="14 3 16.5 11.5 25 14 16.5 16.5 14 25 11.5 16.5 3 14 11.5 11.5" fill="currentColor" fill-opacity="0.18"/>`,
      );
    default:
      // 瞬步斩：疾光星刃斩弧
      return wrap(
        `<path d="M5 20C9 9 16 5 23 5c-2 7-6 14-18 15z" fill="currentColor" fill-opacity="0.22"/><path d="M6 22L22 6"/><path d="M15 21l7-7" opacity="0.65"/>`,
      );
  }
}

/**
 * 章节地图与无尽模式赛博主题徽章 SVG（让地图选择一眼可辨、脱离纯文本感）
 */
export function getChapterEmblemSvg(chapterId: 'bamboo' | 'shrine' | 'void' | 'endless', size = 38): string {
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
 * 星魂天赋专属赛博矢量图标（6 项属性直观区分）
 */
export function getTalentIconSvg(talentId: string, size = 18): string {
  switch (talentId) {
    case 'vitality':
      return `<svg class="ui-ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 20.5s-7-4.5-9-8.5C1.5 8.5 3.8 5.2 7 5.2c2 0 3.6 1.1 5 2.7 1.4-1.6 3-2.7 5-2.7 3.2 0 5.5 3.3 4 6.8-2 4-9 8.5-9 8.5z" fill="#fb7185" fill-opacity="0.25" stroke="#fb7185" stroke-width="2" stroke-linejoin="round"/><path d="M12 9.5v5M9.5 12h5" stroke="#fecdd3" stroke-width="1.8" stroke-linecap="round"/></svg>`;
    case 'might':
      return `<svg class="ui-ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M15 4l5 0 0 5-9.5 9.5-5-5L15 4z" fill="#f97316" fill-opacity="0.25" stroke="#fb923c" stroke-width="1.9" stroke-linejoin="round"/><path d="M4 20l4.5-4.5M8 12l4 4" stroke="#fed7aa" stroke-width="2" stroke-linecap="round"/></svg>`;
    case 'agility':
      return `<svg class="ui-ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 9h12a3 3 0 1 0-3-3M3 13.5h15a3 3 0 1 1-3 3M5 18h7" stroke="#34d399" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    case 'fortune':
      return `<svg class="ui-ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="#fbbf24" fill-opacity="0.22" stroke="#fbbf24" stroke-width="2"/><path d="M12 7.5v9M9.5 10.5h5M9.5 13.5h5" stroke="#fef08a" stroke-width="1.8" stroke-linecap="round"/></svg>`;
    case 'focus':
      return `<svg class="ui-ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="7.5" stroke="#38bdf8" stroke-width="1.9"/><circle cx="12" cy="12" r="2.8" fill="#38bdf8"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" stroke="#bae6fd" stroke-width="1.9" stroke-linecap="round"/></svg>`;
    default:
      // haste
      return `<svg class="ui-ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true"><polygon points="13.5 2.5 4.5 13.5 12 13.5 10.5 21.5 19.5 10.5 12 10.5 13.5 2.5" fill="#c084fc" fill-opacity="0.28" stroke="#d8b4fe" stroke-width="1.9" stroke-linejoin="round"/></svg>`;
  }
}
