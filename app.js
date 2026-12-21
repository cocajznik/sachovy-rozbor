import { Chess } from './vendor/chess.js';
// Při každé změně zvedni číslo ?v= v index.html, app.js i engine.js, aby se nemíchaly staré a nové soubory.
import { inBook } from './book.js?v=11';
import { explain, options, judge, accuracy, leftHanging, isBad, label, setPure, fig, uciOf, winPct, isMate, mateIn, MATE } from './explain.js?v=11';
import { DEFS, colour, piece, mark } from './pieces.js?v=11';
import { evaluate, stop } from './engine.js?v=11';

const $ = id => document.getElementById(id);
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
let pure = !!store.get('pure'); setPure(pure); // hodnotit jen podle Stockfishe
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
  G = { side, moves, fens: [moves[0].before, ...moves.map(m => m.after)], ucis: moves.map(uciOf), ev: store.get(key) || [], i: 0, cache: [], judged: [], book: 0, official: g.accuracies, elo: { w: g.white.rating, b: g.black.rating } };
  while (G.book < moves.length && inBook(G.fens[G.book + 1])) G.book++; // počet úvodních tahů podle teorie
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
// Hodnocení o k půltahů dřív z pohledu hráče, který je teď na tahu.
const past = (i, k) => i >= k ? G.ev[i - k][0].v * (k % 2 ? -1 : 1) : undefined;
const data = i => ({ fen: G.fens[i], uci: G.ucis[i], before: G.ev[i], after: G.ev[i + 1], mine: G.moves[i].color === G.side, prev: G.moves[i - 1], book: i < G.book, elo: G.elo[G.moves[i].color], ply: i, was: past(i, 1), was2: past(i, 2), was3: past(i, 3), own: i > 1 ? leftHanging(G.fens[i - 1], G.moves[i].color, G.moves[i - 1]) : [] });
const verdict = i => G.judged[i] ??= judge(data(i));
const known = i => i >= 0 && G.ev.length > i + 1;
const done = () => G.ev.length === G.fens.length;
function nextBad() {
  for (let i = G.i; known(i); i++) if (G.moves[i].color === G.side && (isBad(verdict(i).key) || verdict(i).slip)) return i + 1;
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
const badge = key => { const b = el('span', '', 'badge'); b.innerHTML = `<svg viewBox="-9 -9 18 18" aria-hidden="true">${mark(key, pure)}</svg>`; return b; };
function render() {
  const card = $('card'), i = G.i; let x = null;
  card.replaceChildren();
  if (!i) summary(card);
  else {
    const m = G.moves[i - 1], no = `${m.before.split(' ')[5]}${m.color === 'w' ? '.' : '…'} ${fig(m.san)}`;
    if (known(i - 1)) {
      x = at(i - 1);
      const h = el('h2', `${no} `); h.append(badge(x.key), el('span', label(x.key) + (m.color === G.side ? '' : ' soupeře'), 'k-' + x.key)); card.append(h);
      x.text.forEach(t => card.append(el('p', t)));
      const [top, ...rest] = x.options, also = rest.filter(o => !o.played).map(o => o.san), line = [];
      if (top && !top.played && !x.text.some(t => t.includes(top.san))) line.push(`${/best|great/.test(x.key) ? 'Stejně dobré' : 'Nejlepší'} bylo ${top.san}.`);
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
  const n = { me: {}, op: {} }, moves = { me: [], op: [] };
  G.moves.forEach((m, i) => { const j = verdict(i), w = m.color === G.side ? 'me' : 'op'; moves[w].push(data(i)); n[w][j.key] = (n[w][j.key] || 0) + 1; });
  // Přesnost přímo z chess.com, pokud ji u partie zveřejnil; jinak vlastní odhad
  const off = !pure && G.official, acc = w => {
    if (off) return `${off[(G.side === 'w') === (w === 'me') ? 'white' : 'black'].toLocaleString('cs', { maximumFractionDigits: 1 })} %`;
    const a = accuracy(moves[w]); return a === null ? '–' : `${Math.round(a)} %`;
  };
  const table = document.createElement('table');
  const row = (cells, k) => {
    const r = table.insertRow();
    cells.forEach((c, i) => r.append(el(i ? 'td' : 'th', c, !i && k ? 'k-' + k : '')));
    if (k) r.firstChild.prepend(badge(k));
  };
  row(['', 'Ty', 'Soupeř']); row([off || pure ? 'Přesnost' : 'Přesnost (odhad)', acc('me'), acc('op')]);
  for (const k of pure ? ['great', 'best', 'good', 'inaccuracy', 'mistake', 'blunder'] : ['brilliant', 'great', 'best', 'excellent', 'good', 'book', 'inaccuracy', 'mistake', 'miss', 'blunder']) row([label(k), n.me[k] || 0, n.op[k] || 0], k);
  card.append(el('h2', 'Rozbor je hotový'), table);
}

// ---------- Šachovnice ----------
function draw(fen, last, x) {
  const flip = G.side === 'b', xy = s => { const f = s.charCodeAt(0) - 97, r = 8 - s[1]; return flip ? [7 - f, 7 - r] : [f, r]; };
  let s = DEFS;
  const tint = x ? colour(x.key, pure) : '#f5f682';
  if (last) for (const q of [last.from, last.to]) { const [a, b] = xy(q); s += `<rect x="${a * 40}" y="${b * 40}" width="40" height="40" fill="${tint}" opacity=".6"/>`; }
  for (let k = 0; k < 8; k++) {
    const f = String.fromCharCode(97 + (flip ? 7 - k : k)), r = flip ? k + 1 : 8 - k;
    s += `<text x="${k * 40 + 38}" y="318" text-anchor="end" fill="${k % 2 ? '#739552' : '#ebecd0'}">${f}</text><text x="2" y="${k * 40 + 9}" fill="${k % 2 ? '#ebecd0' : '#739552'}">${r}</text>`;
  }
  for (const p of new Chess(fen).board().flat()) if (p) { const [a, b] = xy(p.square); s += `<g transform="translate(${a * 40} ${b * 40})">${piece(p.color, p.type)}</g>`; }
  const arrow = (u, col, w = 6, o = .85) => {
    const [a, b] = xy(u.slice(0, 2)).map(v => v * 40 + 20), [c, d] = xy(u.slice(2, 4)).map(v => v * 40 + 20), L = Math.hypot(c - a, d - b), ux = (c - a) / L, uy = (d - b) / L, h = 5 + w * 1.5, ex = c - ux * h, ey = d - uy * h, k = w * 1.5;
    const at = (x, y, n) => `${x - uy * n} ${y + ux * n}`, x0 = a + ux * 8, y0 = b + uy * 8, q = w / 2;
    return `<path fill="${col}" stroke="#fff" stroke-width="1.2" stroke-linejoin="round" paint-order="stroke" opacity="${o}" d="M${at(x0, y0, q)}L${at(ex, ey, q)}L${at(ex, ey, k)}L${c} ${d}L${at(ex, ey, -k)}L${at(ex, ey, -q)}L${at(x0, y0, -q)}Z"/>`;
  };
  x?.options.slice(1).reverse().forEach(o => { s += arrow(o.uci, '#2f9e4a', 3.4, .85); });
  if (x?.punish) s += arrow(x.punish, '#d3302a');
  const top = x && (x.options[0]?.uci || x.best);
  if (top) s += arrow(top, '#1f8f3c', 8, .9);
  if (x) { const [a, b] = xy(last.to); s += `<g transform="translate(${Math.min(a * 40 + 37, 311)} ${Math.max(b * 40 + 3, 9)})">${mark(x.key, pure)}</g>`; }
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
$('pure').checked = pure;
$('pure').onchange = () => { pure = $('pure').checked; setPure(pure); store.set('pure', pure); };
$('older').onclick = async () => { $('older').disabled = true; status('Načítám…'); try { await loadMonth(); } catch { status('Starší partie se nepodařilo načíst. Zkus to znovu.', true); } $('older').disabled = false; };
if (history.state?.review) history.replaceState(null, '');
try { for (const k of Object.keys(localStorage)) if (k.startsWith('a:')) localStorage.removeItem(k); } catch {} // rozbory ze starší verze
const saved = store.get('user'); if (saved) { $('user').value = saved; loadUser(saved); }
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
