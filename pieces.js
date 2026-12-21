// Vlastní kresba figur (pole 40×40) a značek tahů.
const FOOT = 'M10.5 35.5Q9 35.5 9 34V32.6Q9 29.6 12 29.6H28Q31 29.6 31 32.6V34Q31 35.5 29.5 35.5Z';
const SHAPE = {
  p: ['M14.6 30C17.6 26.6 18 23 17.7 20.4H22.3C22 23 22.4 26.6 25.4 30Z', 'M14.6 18.3H25.4A1.4 1.4 0 0 1 25.4 21.1H14.6A1.4 1.4 0 0 1 14.6 18.3Z', 'M20 7.6A5.7 5.7 0 0 1 20 19A5.7 5.7 0 0 1 20 7.6Z', 'M12 35.5Q10.5 35.5 10.5 34V32.6Q10.5 29.4 13.5 29.4H26.5Q29.5 29.4 29.5 32.6V34Q29.5 35.5 28 35.5Z'],
  r: ['M13.2 30L14.2 16H25.8L26.8 30Z', 'M10.6 7.2H14.8V10.2H17.9V7.2H22.1V10.2H25.2V7.2H29.4V13.6Q29.4 17 26 17H14Q10.6 17 10.6 13.6Z', FOOT],
  b: ['M15 30C17.6 28 17.8 25.6 17.6 24H22.4C22.2 25.6 22.4 28 25 30Z', 'M20 7.6C24.4 10.4 27 14.6 27 18.4C27 22 24.2 24.2 20 24.2C15.8 24.2 13 22 13 18.4C13 14.6 15.6 10.4 20 7.6Z', 'M20 3.6A2.4 2.4 0 0 1 20 8.4A2.4 2.4 0 0 1 20 3.6Z', 'M14.4 23.2H25.6A1.4 1.4 0 0 1 25.6 26H14.4A1.4 1.4 0 0 1 14.4 23.2Z', FOOT],
  n: ['M12.4 30C12.2 25.4 15.6 23.2 18 20.2C15.6 20.8 14.2 21.4 13 22.8C12 24 10.4 24 9.2 22.8C7.8 21.4 7.8 19.8 8.8 18.4L13.2 11.4C13.8 10.2 14.2 9 14.2 7.4C14.2 6.2 15.4 5.8 16.2 6.6L18.4 8.6C25.8 9 30.4 14.6 30.2 22C30.1 25 29.4 27.6 28.4 30Z', FOOT],
  q: ['M12.2 27L7.8 13.4L14.4 19.2L15.6 9.6L20 18.2L24.4 9.6L25.6 19.2L32.2 13.4L27.8 27Q20 29.4 12.2 27Z', 'M7.6 9.8A2.2 2.2 0 0 1 7.6 14.2A2.2 2.2 0 0 1 7.6 9.8Z', 'M15.2 5.8A2.2 2.2 0 0 1 15.2 10.2A2.2 2.2 0 0 1 15.2 5.8Z', 'M24.8 5.8A2.2 2.2 0 0 1 24.8 10.2A2.2 2.2 0 0 1 24.8 5.8Z', 'M32.4 9.8A2.2 2.2 0 0 1 32.4 14.2A2.2 2.2 0 0 1 32.4 9.8Z', 'M12.6 26H27.4L28.4 30.4H11.6Z', FOOT],
  k: ['M18.4 3.4H21.6V6H24.2V9.2H21.6V13H18.4V9.2H15.8V6H18.4Z', 'M12.4 28C8 24.4 6.6 20.6 8.2 17C10 13 15.6 12.4 20 16.2C24.4 12.4 30 13 31.8 17C33.4 20.6 32 24.4 27.6 28Z', 'M20 10.8C22.6 12.8 22.8 15.6 20 19.4C17.2 15.6 17.4 12.8 20 10.8Z', 'M12.6 26H27.4L28.4 30.4H11.6Z', FOOT],
};
// Drobné detaily navrch: oko a hříva jezdce, zářez střelce.
const DETAIL = {
  n: s => `<circle cx="17" cy="13.2" r="1.25" fill="${s}"/><path d="M23.4 12.6C26 15 26.9 18.4 26.6 22.4" fill="none" stroke="${s}" stroke-width="1.3" stroke-linecap="round"/>`,
  b: s => `<path d="M20.6 16.8L24 12.4" stroke="${s}" stroke-width="1.6" stroke-linecap="round"/>`,
};
const TONE = { w: ['#8d8984', '#8d8984'], b: ['#34312f', '#bdb8b3'] };

export const DEFS = `<defs>
<linearGradient id="fw" gradientUnits="userSpaceOnUse" x1="8" y1="0" x2="32" y2="0"><stop offset="0" stop-color="#fff"/><stop offset=".55" stop-color="#f7f5f2"/><stop offset="1" stop-color="#d3cfca"/></linearGradient>
<linearGradient id="fb" gradientUnits="userSpaceOnUse" x1="8" y1="0" x2="32" y2="0"><stop offset="0" stop-color="#726e6a"/><stop offset=".5" stop-color="#5b5754"/><stop offset="1" stop-color="#45413f"/></linearGradient></defs>`;

export const piece = (color, type) => `<g transform="translate(-2.4 -3.8)scale(1.12)"><ellipse cx="20" cy="35.4" rx="11.5" ry="1.7" opacity=".22"/><g fill="url(#f${color})" stroke="${TONE[color][0]}" stroke-width=".9" stroke-linejoin="round">${SHAPE[type].map(d => `<path d="${d}"/>`).join('')}</g>${DETAIL[type]?.(TONE[color][1]) || ''}</g>`;

const MARK = { brilliant: '#1baaa0', great: '#4a90bf', best: '#86b82f', excellent: '#86b82f', good: '#8fb08c', book: '#ad8762', inaccuracy: '#f3bd3f', mistake: '#ee8a08', miss: '#f8665a', blunder: '#d61f2c', forced: '#97a3ab' };
const W = 'fill="none" stroke="#fff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"';
const bang = x => `<path fill="#fff" d="M${x - 1.25}-4.7H${x + 1.25}L${x + .85} 1.1H${x - .85}Z"/><circle cx="${x}" cy="3.4" r="1.25" fill="#fff"/>`;
const ask = x => `<path ${W} d="M${x - 1.9}-2.5C${x - 1.8}-5.1 ${x + 2.1}-5.1 ${x + 2}-2.3C${x + 1.9}-.7 ${x} -.6 ${x} 1.1"/><circle cx="${x}" cy="3.8" r="1.25" fill="#fff"/>`;
const ICON = {
  brilliant: bang(-2) + bang(2), great: bang(0), inaccuracy: ask(-1.9) + bang(2.9), mistake: ask(0), blunder: `<g transform="scale(.86)">${ask(-3.4) + ask(3.4)}</g>`,
  best: '<path fill="#fff" d="M0-5.2L1.5-1.8L5.1-1.5L2.4.9L3.2 4.5L0 2.6L-3.2 4.5L-2.4.9L-5.1-1.5L-1.5-1.8Z"/>',
  excellent: '<path fill="#fff" d="M-4.9-.6H-2.7V4.2H-4.9ZM-1.9-.7L.2-4.6C1.6-4.9 2.2-3.8 1.9-2.6L1.6-1.3H3.9C4.9-1.3 5.3-.5 5.1.3L4.2 3.2C4 3.9 3.5 4.2 2.8 4.2H-1.9Z"/>',
  good: `<path ${W} d="M-3.7.3L-1.1 2.9L3.8-2.6"/>`,
  book: '<path fill="#fff" d="M-.5-2.9C-1.8-4-3.5-4.2-5.2-3.9V3.1C-3.5 2.8-1.8 3-.5 4ZM.5-2.9C1.8-4 3.5-4.2 5.2-3.9V3.1C3.5 2.8 1.8 3 .5 4Z"/>',
  miss: `<path ${W} d="M-2.9-2.9L2.9 2.9M2.9-2.9L-2.9 2.9"/>`,
  forced: `<path ${W} d="M-3.8 0H3.6M.8-2.9L3.7 0L.8 2.9"/>`,
};
// Původní sada značek pro režim „jen Stockfish“
const sign = t => `<text x="0" y="3.9" text-anchor="middle" font-size="11" font-weight="900" font-family="system-ui,sans-serif" fill="#fff">${t}</text>`;
const PURE_MARK = { great: '#5c8bb0', best: '#81b64c', good: '#95b776', inaccuracy: '#f7c631', mistake: '#ffa459', blunder: '#fa412d', forced: '#97a3ab' };
const PURE_ICON = { great: sign('!'), inaccuracy: sign('?!'), mistake: sign('?'), blunder: sign('??'), best: ICON.best, good: ICON.good, forced: ICON.forced };
export const colour = (key, pure) => (pure ? PURE_MARK : MARK)[key];
// Kulatá značka se středem v [0,0] a poloměrem 8
export const mark = (key, pure) => `<circle r="8" cy=".7" opacity=".25"/><circle r="8" fill="${colour(key, pure)}"/>${(pure ? PURE_ICON : ICON)[key]}`;
