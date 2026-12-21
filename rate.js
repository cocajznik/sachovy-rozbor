// Popis tahu čísly, ze kterých se určuje jeho značka.
import { Chess } from './vendor/chess.js';
import { KEYS, BIAS, TREES, BRILLIANT } from './model.js?v=10';
import { VAL, other, uciMove, play, exchange, hanging, balance } from './board.js?v=10';

const MATE = 100000, TYPE = { p: 1, n: 2, b: 3, r: 4, q: 5, k: 6 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// Hodnocení našeho enginu převedené na stupnici, kterou ukazuje chess.com (v pěšcích).
export const FROM = [0, 50, 100, 150, 200, 250, 300, 350, 400, 450, 500, 600, 700, 900, 1200, 1500], TO = [0, .46, 1.08, 1.7, 2.4, 3.4, 4.3, 5.4, 6.4, 7.4, 8.1, 8.9, 9.7, 10.1, 11, 11.5];
export function pawns(v) {
  const a = Math.abs(v), x = Math.min(1500, a); let i = 1;
  while (FROM[i] < x) i++;
  const y = a >= MATE - 4 ? 25 : a > MATE / 2 ? 14 : TO[i - 1] + (TO[i] - TO[i - 1]) * (x - FROM[i - 1]) / (FROM[i] - FROM[i - 1]);
  return Math.sign(v) * y;
}
// Čím silnější hráč, tím přísněji chess.com stejnou ztrátu hodnotí.
export const strict = elo => 0.34 + 0.42 * clamp((elo - 900) / 1400, 0, 1);
export const chance = (v, elo) => 1 / (1 + Math.exp(-strict(elo) * pawns(v)));

const mateFor = v => (v > MATE / 2 ? MATE - v : 99), mateBy = v => (v < -MATE / 2 ? MATE + v : 99);
const net = (h, m) => h.gain - (m.captured ? VAL[m.captured] : 0);

// d: { fen, uci, before, after, prev, elo, ply, was, was2, own }
// was / was2 / was3 = hodnocení před soupeřovým tahem, před minulým vlastním tahem a před tahem soupeře předtím (z pohledu hráče)
export function describe(d) {
  const { c, m } = play(d.fen, d.uci), elo = d.elo || 1500, foe = other(m.color), P = v => chance(v, elo);
  const start = new Chess(d.fen), fen = c.fen(), over = c.isCheckmate();
  const best = d.before[0].v, now = -d.after[0].v, top = P(best), mover = P(now);
  const rank = d.before.findIndex(b => b.pv[0] === d.uci), second = d.before[1] ? P(d.before[1].v) : 0, third = d.before[2] ? P(d.before[2].v) : 0;
  const was = d.was ?? best, was2 = d.was2 ?? was, was3 = d.was3 ?? was2;
  // Co po tahu visí a co viselo předtím
  const hung = over ? [] : hanging(fen, m.color), piece = hung.find(h => h.type !== 'p'), pawn = hung.find(h => h.type === 'p');
  const had = hanging(d.fen, m.color), hadPiece = had.find(h => h.type !== 'p');
  const left = piece && (piece.sq === m.to ? m.from : piece.sq);
  const threat = c.inCheck() ? 0 : hanging(fen, foe)[0]?.gain || 0, prey = hanging(d.fen, foe)[0]?.gain || 0;
  let safe = 0; // počet možností, při kterých by nic neviselo
  const legal = start.moves({ verbose: true });
  if (piece && net(piece, m) >= 1) for (const x of legal) {
    if (!hanging(x.after, m.color).some(y => y.type !== 'p' && net(y, x) >= 1)) safe++;
    if (safe >= 5) break;
  }
  // Materiál v nejbližších tazích po zahraném a po nejlepším tahu
  const line = pv => {
    const g = new Chess(d.fen), b0 = balance(g, m.color); let low = 0, end = 0;
    pv.slice(0, 7).every((u, i) => {
      try { g.move(uciMove(u)); } catch { return false; }
      const b = balance(g, m.color) - b0;
      if (i) low = Math.min(low, b);
      if (i % 2) end = b;
      return true;
    });
    return [low, end];
  };
  const [low, end] = line([d.uci, ...d.after[0].pv]), [bestLow, bestEnd] = line(d.before[0].pv);
  const taken = piece && d.after[0].pv[0]?.slice(2, 4) === piece.sq ? 1 : 0;
  const all = fen.split(' ')[0].replace(/[^a-zA-Z]/g, '').toLowerCase();
  return [
    elo, d.ply, legal.length, top, mover, top - mover, rank < 0 ? top - mover : top - P(d.before[rank].v), rank < 0 ? 3 : rank,
    second, top - second, second - third, clamp(pawns(best), -15, 15), clamp(pawns(now), -15, 15), clamp(pawns(best) - pawns(now), -9, 30),
    mateFor(best), mateBy(best), mateFor(now), mateBy(now),
    P(was), top - P(was), P(was2) - P(was), P(was2), P(was3) - P(was2), mover - P(was),
    m.captured ? VAL[m.captured] : 0, d.prev?.captured ? (d.prev.to === m.to ? 2 : 1) : 0, m.promotion ? 1 : 0, c.inCheck() ? 1 : 0, start.inCheck() ? 1 : 0, over ? 1 : 0, TYPE[m.piece], /[kq]/.test(m.flags) ? 1 : 0,
    piece ? net(piece, m) : -9, piece ? VAL[piece.type] : 0, piece && piece.sq === m.to ? 1 : 0, piece && had.some(h => h.sq === left) ? 1 : 0, piece && d.own && d.own.includes(left) ? 1 : 0, taken, safe,
    pawn ? 1 : 0, hadPiece ? hadPiece.gain : 0, threat, prey, piece ? threat - piece.gain : -9,
    low, end, bestLow, bestEnd, bestEnd - end, balance(start, m.color), all.length,
    c.attackers(m.to, foe).length, c.attackers(m.to, m.color).length, exchange(start, m.to),
  ];
}
export const NAMES = 'elo ply legal top mover loss loss2 rank second gap gap2 pBest pNow pLoss mFor mBy nFor nBy was gift opOwn was2 opPrev vsWas cap recap promo check inCheck over type castle net offer offTo stale stale2 taken safe pawnHang hadHang threat prey counter low end bLow bEnd endDiff bal men att def see'.split(' ');

const walk = (n, x) => { while (typeof n !== 'number') n = x[n[0]] <= n[1] ? n[2] : n[3]; return n; };
const sum = (trees, x) => trees.reduce((s, t) => s + walk(t, x), 0);
const NET = NAMES.indexOf('net'), LOSS = NAMES.indexOf('loss');
// Nejpravděpodobnější značka z těch, které `allowed` připouští.
export function rate(x, allowed = () => true) {
  if (x[NET] >= 1 && x[LOSS] < .12 && sum(BRILLIANT, x) > -.405) return 'brilliant'; // pravděpodobnost nad 40 %
  const score = KEYS.map((k, i) => (allowed(k) ? BIAS[i] + sum(TREES[i], x) : -Infinity));
  return KEYS[score.indexOf(Math.max(...score))];
}
