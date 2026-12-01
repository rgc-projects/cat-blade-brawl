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
