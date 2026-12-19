import { Chess } from './vendor/chess.js';
import { explain, options, judge, isBad, LABEL, fig, uciOf, winPct, isMate, mateIn, MATE } from './explain.js';
import { evaluate, stop } from './engine.js';

const $ = id => document.getElementById(id);
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
let user = '', archives = [], G = null, run = 0, query = 0;

// ---------- Seznam partií ----------
async function api(url) {
  const r = await fetch(url);
  if (r.status === 404) throw new Error('Hráče s tímhle jménem chess.com nezná. Zkontroluj, jestli je napsané správně.');
  if (!r.ok) throw new Error('Chess.com teď neodpovídá. Zkus to za chvíli znovu.');
  return r.json();
}
const status = (t, err) => { $('status').textContent = t; $('status').classList.toggle('err', !!err); };
async function loadUser(name) {
  const q = ++query;
  user = name.trim().toLowerCase(); if (!user) return;
  $('games').replaceChildren(); $('older').hidden = true; status('Načítám partie…');
  try {
    const a = (await api(`https://api.chess.com/pub/player/${encodeURIComponent(user)}/games/archives`)).archives;
    if (q !== query) return;
    archives = a; store.set('user', name.trim());
    await loadMonth(q);
    if (q === query && !$('games').children.length) status('Tenhle hráč zatím nemá žádné partie.');
  } catch (e) { if (q === query) status(e instanceof TypeError ? 'Nejde se připojit k chess.com. Zkontroluj internet a zkus to znovu.' : e.message, true); }
}
async function loadMonth(q = query) {
  const before = $('games').children.length;
  while (archives.length && $('games').children.length < before + 10) {
    const url = archives[archives.length - 1];
    const games = (await api(url)).games;
    if (q !== query) return;
    archives.pop();
    $('games').append(...games.reverse().filter(g => g.rules === 'chess' && g.pgn).map(gameRow));
  }
  status(''); $('older').hidden = !archives.length;
}
function gameRow(g) {
  const white = g.white.username.toLowerCase() === user, me = white ? g.white : g.black, opp = white ? g.black : g.white;
  const res = me.result === 'win' ? ['Výhra', 'vyhra'] : opp.result === 'win' ? ['Prohra', 'prohra'] : ['Remíza', 'remiza'];
  const li = document.createElement('li'), b = document.createElement('button');
  const mk = (t, s, c) => { const e = document.createElement(t); e.textContent = s; if (c) e.className = c; return e; };
  b.append(mk('b', res[0], res[1]), mk('span', `${opp.username} (${opp.rating})`), mk('small', new Date(g.end_time * 1000).toLocaleDateString('cs', { day: 'numeric', month: 'numeric', year: '2-digit' })));
  b.onclick = () => open(g, white ? 'w' : 'b', `${me.username} – ${opp.username}`);
  li.append(b); return li;
}

// ---------- Rozbor ----------
async function open(g, side, names) {
  const c = new Chess();
  try { c.loadPgn(g.pgn); } catch { return status('Tuhle partii se nepodařilo přečíst.', true); }
  const moves = c.history({ verbose: true });
  if (!moves.length) return status('V téhle partii nepadl žádný tah.', true);
  const key = 'b:' + (g.uuid || g.url), me = ++run;
  stop();
  G = { side, moves, fens: [moves[0].before, ...moves.map(m => m.after)], ucis: moves.map(uciOf), ev: store.get(key) || [], i: 0, cache: [] };
  $('names').textContent = names; $('home').hidden = true; $('review').hidden = false; scrollTo(0, 0);
  if (!history.state?.review) history.pushState({ review: 1 }, '');
  render();
  try {
    while (G.ev.length < G.fens.length) {
      const i = G.ev.length, p = new Chess(G.fens[i]);
      const r = p.isCheckmate() ? [{ v: -MATE, pv: [] }] : p.isStalemate() || p.isInsufficientMaterial() ? [{ v: 0, pv: [] }] : await evaluate(G.fens[0], G.ucis.slice(0, i));
      if (me !== run) return;
      if (!r.length) throw new Error('engine');
      G.ev.push(r);
      if (G.i === i || G.i === i - 1 || G.i === 0 || G.ev.length === G.fens.length) render(); else bar();
    }
    const keys = (store.get('keys') || []).filter(k => k !== key); keys.push(key);
    while (keys.length > 40) try { localStorage.removeItem(keys.shift()); } catch {}
    store.set(key, G.ev); store.set('keys', keys);
  } catch { if (me === run) { G.failed = true; render(); } }
}
const at = i => G.cache[i] ??= { ...explain(data(i)), options: G.moves[i].color === G.side ? options(data(i)) : [] };
const data = i => ({ fen: G.fens[i], uci: G.ucis[i], before: G.ev[i], after: G.ev[i + 1], mine: G.moves[i].color === G.side, prev: G.moves[i - 1] });
const known = i => i >= 0 && G.ev.length > i + 1;
const done = () => G.ev.length === G.fens.length;
function nextBad() {
  for (let i = G.i; known(i); i++) if (G.moves[i].color === G.side && isBad(judge(data(i)).key)) return i + 1;
  return 0;
}
function standing(i) {
  const v = G.ev[i][0].v * (G.fens[i].split(' ')[1] === G.side ? 1 : -1);
  if (Math.abs(v) === MATE) return v > 0 ? 'Vyhráváš matem.' : 'Soupeř vyhrává matem.';
  if (isMate(v)) return v > 0 ? `Máš nucený mat ${mateIn(v)}. tahem.` : `Soupeř má nucený mat ${mateIn(v)}. tahem.`;
  const a = Math.abs(v), who = v > 0;
  if (a < 60) return 'Pozice je vyrovnaná.';
  if (a < 150) return who ? 'Stojíš o něco lépe.' : 'Soupeř stojí o něco lépe.';
  if (a < 400) return who ? 'Máš jasnou výhodu.' : 'Soupeř má jasnou výhodu.';
  return who ? 'Máš vyhranou pozici.' : 'Soupeř má vyhranou pozici.';
}
function bar() {
  $('progress').hidden = done(); $('progress').firstElementChild.style.width = `${G.ev.length / G.fens.length * 100}%`;
  $('prev').disabled = !G.i; $('next').disabled = G.i >= G.moves.length;
  const n = nextBad(); $('nextBad').disabled = !n; $('nextBad').textContent = !n && done() ? 'Bez další chyby' : 'Další chyba';
}
const el = (t, s, c) => { const e = document.createElement(t); e.textContent = s; if (c) e.className = c; return e; };
function render() {
  const card = $('card'), i = G.i; let x = null;
  card.replaceChildren();
  if (!i) summary(card);
  else {
    const m = G.moves[i - 1], no = `${m.before.split(' ')[5]}${m.color === 'w' ? '.' : '…'} ${fig(m.san)}`;
    if (known(i - 1)) {
      x = at(i - 1);
      const h = el('h2', `${no} `); h.append(el('span', LABEL[x.key] + (m.color === G.side ? '' : ' soupeře'), 'k-' + x.key)); card.append(h);
      x.text.forEach(t => card.append(el('p', t)));
      const [top, ...rest] = x.options, also = rest.filter(o => !o.played).map(o => o.san), line = [];
      if (top && !top.played && !x.text.some(t => t.includes(top.san))) line.push(`Nejlepší bylo ${top.san}.`);
      if (also.length) line.push(`Další možnosti: ${also.join(', ')}.`);
      if (line.length) card.append(el('p', line.join(' '))); card.append(el('p', standing(i), 'pos'));
    } else card.append(el('h2', no), el('p', G.failed ? 'Engine se zastavil. Vrať se na seznam a otevři partii znovu.' : 'Tenhle tah se ještě počítá…'));
  }
  if (G.ev[i]) {
    const v = G.ev[i][0].v * (G.fens[i].split(' ')[1] === 'w' ? 1 : -1);
    $('evalbar').firstElementChild.style.height = `${winPct(v)}%`;
  }
  $('evalbar').classList.toggle('flip', G.side === 'b');
  draw(G.fens[i], i ? G.moves[i - 1] : null, x); bar();
}
function summary(card) {
  if (G.failed) return card.append(el('h2', 'Rozbor se nepovedl'), el('p', 'Engine se zastavil. Vrať se na seznam a otevři partii znovu.'));
  if (!done()) return card.append(el('h2', 'Počítám rozbor…'), el('p', 'Hotové tahy si můžeš procházet už teď.'));
  const n = {}, acc = { me: [], op: [] };
  G.moves.forEach((m, i) => { const j = judge(data(i)), mine = m.color === G.side; acc[mine ? 'me' : 'op'].push(j.accuracy); if (mine) n[j.key] = (n[j.key] || 0) + 1; });
  const avg = a => a.length ? `${Math.round(a.reduce((s, v) => s + v, 0) / a.length)} %` : '–';
  const dl = document.createElement('dl');
  for (const [t, v, k] of [['Tvoje přesnost', avg(acc.me)], ['Přesnost soupeře', avg(acc.op)], ['Výborné tahy', n.great || 0, 'great'], ['Nepřesnosti', n.inaccuracy || 0, 'inaccuracy'], ['Chyby', n.mistake || 0, 'mistake'], ['Hrubé chyby', n.blunder || 0, 'blunder']])
    dl.append(el('dt', t, k && 'k-' + k), el('dd', v));
  card.append(el('h2', 'Rozbor je hotový'), dl);
}

// ---------- Šachovnice ----------
let sprite;
async function loadPieces() {
  const doc = new DOMParser().parseFromString(await (await fetch('vendor/pieces.svg')).text(), 'image/svg+xml');
  sprite = {};
  for (const c of 'wb') for (const t of 'kqrbnp') sprite[c + t] = doc.getElementById(c + t).outerHTML.replace(/ id="[^"]*"/g, '');
  if (G) render();
}
function draw(fen, last, x) {
  if (!sprite) return;
  const flip = G.side === 'b', xy = s => { const f = s.charCodeAt(0) - 97, r = 8 - s[1]; return flip ? [7 - f, 7 - r] : [f, r]; };
  let s = '';
  const colour = x && ({ great: '#22a5bd', best: '#4caf62', good: '#4caf62', inaccuracy: '#e0b020', mistake: '#ee7f1e', blunder: '#e0382d' }[x.key]) || '#e0c84a';
  if (last) for (const q of [last.from, last.to]) { const [a, b] = xy(q); s += `<rect x="${a * 40}" y="${b * 40}" width="40" height="40" fill="${colour}" opacity=".55"/>`; }
  for (let k = 0; k < 8; k++) {
    const f = String.fromCharCode(97 + (flip ? 7 - k : k)), r = flip ? k + 1 : 8 - k;
    s += `<text x="${k * 40 + 38}" y="318" text-anchor="end" fill="${k % 2 ? '#4d6a7d' : '#f3f6f8'}">${f}</text><text x="2" y="${k * 40 + 9}" fill="${k % 2 ? '#f3f6f8' : '#4d6a7d'}">${r}</text>`;
  }
  for (const p of new Chess(fen).board().flat()) if (p) { const [a, b] = xy(p.square); s += `<g transform="translate(${a * 40} ${b * 40})">${sprite[p.color + p.type]}</g>`; }
  const arrow = (u, col, w = 6, o = .85) => {
    const [a, b] = xy(u.slice(0, 2)).map(v => v * 40 + 20), [c, d] = xy(u.slice(2, 4)).map(v => v * 40 + 20), L = Math.hypot(c - a, d - b), ux = (c - a) / L, uy = (d - b) / L, h = 5 + w * 1.5, ex = c - ux * h, ey = d - uy * h, k = w * 1.5;
    return `<g fill="${col}" stroke="${col}" opacity="${o}"><line x1="${a + ux * 8}" y1="${b + uy * 8}" x2="${ex}" y2="${ey}" stroke-width="${w}"/><path stroke="none" d="M${c} ${d}L${ex - uy * k} ${ey + ux * k}L${ex + uy * k} ${ey - ux * k}Z"/></g>`;
  };
  x?.options.slice(1).reverse().forEach(o => { s += arrow(o.uci, '#2f9e4a', 3, .7); });
  if (x?.punish) s += arrow(x.punish, '#d3302a');
  const top = x && (x.options[0]?.uci || x.best);
  if (top) s += arrow(top, '#1f8f3c', 8, .9);
  $('board').innerHTML = `<svg viewBox="0 0 320 320" font-size="9" font-weight="600" font-family="system-ui">${s}</svg>`;
}

// ---------- Ovládání ----------
const go = i => { if (G && i >= 0 && i <= G.moves.length) { G.i = i; render(); } };
$('prev').onclick = () => go(G.i - 1); $('next').onclick = () => go(G.i + 1); $('nextBad').onclick = () => { const n = nextBad(); if (n) go(n); };
$('back').onclick = () => history.back();
addEventListener('popstate', () => { if ($('review').hidden) return; run++; stop(); $('review').hidden = true; $('home').hidden = false; });
addEventListener('keydown', e => { if ($('review').hidden) return; if (e.key === 'ArrowLeft') go(G.i - 1); if (e.key === 'ArrowRight') go(G.i + 1); });
let sx = null;
$('board').addEventListener('touchstart', e => { sx = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
$('board').addEventListener('touchend', e => { if (sx === null) return; const d = e.changedTouches[0].clientX - sx; if (Math.abs(d) > 40) go(G.i + (d < 0 ? 1 : -1)); sx = null; });
$('userForm').onsubmit = e => { e.preventDefault(); $('user').blur(); loadUser($('user').value); };
$('older').onclick = async () => { $('older').disabled = true; status('Načítám…'); try { await loadMonth(); } catch { status('Starší partie se nepodařilo načíst. Zkus to znovu.', true); } $('older').disabled = false; };
if (history.state?.review) history.replaceState(null, '');
loadPieces();
try { for (const k of Object.keys(localStorage)) if (k.startsWith('a:')) localStorage.removeItem(k); } catch {} // rozbory ze starší verze
const saved = store.get('user'); if (saved) { $('user').value = saved; loadUser(saved); }
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
