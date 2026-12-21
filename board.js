// Základní práce se šachovnicí: kdo co napadá, co se vyplatí sebrat, kolik je materiálu.
import { Chess } from './vendor/chess.js';

export const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
export const other = c => (c === 'w' ? 'b' : 'w');

export const uciMove = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
export const uciOf = m => m.from + m.to + (m.promotion || '');
export function play(fen, uci) {
  const c = new Chess(fen);
  try { return { c, m: c.move(uciMove(uci)) }; } catch { return null; }
}
export const pieces = c => c.board().flat().filter(Boolean);

// Stejná pozice, ale na tahu je `color`. Vrací null, pokud by šlo sebrat krále.
export function withTurn(fen, color) {
  const p = fen.split(' ');
  if (p[1] !== color) { p[1] = color; p[3] = '-'; }
  const c = new Chess(p.join(' '));
  const king = pieces(c).find(x => x.type === 'k' && x.color !== color);
  return king && c.attackers(king.square, color).length ? null : c;
}

// Čistý zisk strany na tahu z výměny na poli sq (0 = nevyplatí se brát).
export function exchange(c, sq) {
  const t = c.get(sq);
  if (!t || t.type === 'k') return 0;
  // Bere vždy nejlevnější figura, která smí
  const took = c.attackers(sq, c.turn()).sort((a, b) => (VAL[c.get(a).type] || 99) - (VAL[c.get(b).type] || 99))
    .some(from => { try { return c.move({ from, to: sq, promotion: 'n' }); } catch { return false; } });
  if (!took) return 0;
  const g = VAL[t.type] - exchange(c, sq);
  c.undo();
  return Math.max(0, g);
}

// Figury barvy `color`, které může soupeř výhodně sebrat.
export function hanging(fen, color) {
  const c = withTurn(fen, other(color));
  if (!c) return [];
  return pieces(c).filter(p => p.color === color && p.type !== 'k' && c.attackers(p.square, other(color)).length)
    .map(p => ({ sq: p.square, type: p.type, gain: exchange(c, p.square) }))
    .filter(h => h.gain > 0).sort((a, b) => b.gain - a.gain);
}

export function balance(c, color) {
  return pieces(c).reduce((s, p) => s + (p.type === 'k' ? 0 : p.color === color ? VAL[p.type] : -VAL[p.type]), 0);
}
