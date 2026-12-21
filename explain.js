// Převádí výstup enginu na česká vysvětlení. Každé tvrzení se ověřuje na šachovnici.
import { Chess } from './vendor/chess.js';

const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const NOM = { p: 'pěšec', n: 'jezdec', b: 'střelec', r: 'věž', q: 'dáma', k: 'král' };
const ACC = { p: 'pěšce', n: 'jezdce', b: 'střelce', r: 'věž', q: 'dámu', k: 'krále' };
const INS = { p: 'pěšcem', n: 'jezdcem', b: 'střelcem', r: 'věží', q: 'dámou', k: 'králem' };
const fem = t => t === 'r' || t === 'q';
const FIG = { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞' };
const other = c => (c === 'w' ? 'b' : 'w');
const cap = s => s[0].toUpperCase() + s.slice(1);

export const fig = san => san.replace(/[KQRBN]/g, c => FIG[c] + '\uFE0E');
export const MATE = 100000;
export const isMate = v => Math.abs(v) > 90000;
export const mateIn = v => MATE - Math.abs(v);
// Očekávaný výsledek v procentech. Převod je odvozený z hodnocení a značek, které chess.com ukázal u 9 partií.
const FROM = [0, 50, 100, 150, 200, 250, 300, 350, 400, 450, 500, 600, 700, 900, 1200, 1500], TO = [0, .55, 1.2, 1.85, 2.6, 3.6, 4.7, 5.6, 6.6, 7.6, 8.4, 9.3, 10, 10.7, 11.1, 11.4];
export const winPct = v => {
  const a = Math.abs(v), x = Math.min(1500, a); let i = 1;
  while (FROM[i] < x) i++;
  const y = a >= MATE - 4 ? 25 : a > MATE / 2 ? 14 : TO[i - 1] + (TO[i] - TO[i - 1]) * (x - FROM[i - 1]) / (FROM[i] - FROM[i - 1]);
  return 100 / (1 + Math.exp(-0.38 * Math.sign(v) * y));
};

const uciMove = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
export const uciOf = m => m.from + m.to + (m.promotion || '');
function play(fen, uci) {
  const c = new Chess(fen);
  try { return { c, m: c.move(uciMove(uci)) }; } catch { return null; }
}
const pieces = c => c.board().flat().filter(Boolean);

// Stejná pozice, ale na tahu je `color`. Vrací null, pokud by šlo sebrat krále.
function withTurn(fen, color) {
  const p = fen.split(' ');
  if (p[1] !== color) { p[1] = color; p[3] = '-'; }
  const c = new Chess(p.join(' '));
  const king = pieces(c).find(x => x.type === 'k' && x.color !== color);
  return king && c.attackers(king.square, color).length ? null : c;
}

// Čistý zisk strany na tahu z výměny na poli sq (0 = nevyplatí se brát).
function exchange(c, sq) {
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
function hanging(fen, color) {
  const c = withTurn(fen, other(color));
  if (!c) return [];
  return pieces(c).filter(p => p.color === color && p.type !== 'k' && c.attackers(p.square, other(color)).length)
    .map(p => ({ sq: p.square, type: p.type, gain: exchange(c, p.square) }))
    .filter(h => h.gain > 0).sort((a, b) => b.gain - a.gain);
}

function balance(c, color) {
  return pieces(c).reduce((s, p) => s + (p.type === 'k' ? 0 : p.color === color ? VAL[p.type] : -VAL[p.type]), 0);
}

// Přehraje variantu a vrátí změnu materiálu pro `color` v posledním klidném bodě.
function material(fen, pv, color, max = 9) {
  const c = new Chess(fen), start = balance(c, color), seq = [];
  for (const u of pv.slice(0, max + 1)) {
    let m; try { m = c.move(uciMove(u)); } catch { break; }
    seq.push({ san: m.san, quiet: !m.captured && !m.promotion && !c.inCheck(), bal: balance(c, color) - start });
  }
  for (let i = seq.length - 2; i >= 0; i--)
    if (seq[i + 1].quiet) {
      let first = i; // zkrátit variantu na okamžik, kdy je materiál už rozhodnutý
      while (first > 0 && seq[first - 1].bal === seq[i].bal) first--;
      return { delta: seq[i].bal, line: seq.slice(0, first + 1).map(s => fig(s.san)) };
    }
  return { delta: 0, line: [] };
}

const joinList = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' a ' + a[a.length - 1];
const PAIR = { r: 'obě věže', n: 'oba jezdce', b: 'oba střelce', q: 'obě dámy' };
const targets = f => joinList([...new Set(f.slice(0, 3).map(p => p.type))].map(t => f.slice(0, 3).filter(p => p.type === t).length > 1 ? PAIR[t] : ACC[t]));
const freeAcc = t => (fem(t) ? 'nekrytou ' : 'nekrytého ') + ACC[t];
const pron = t => (fem(t) ? 'ji' : 'ho');

function worth(n) {
  if (n >= 9) return 'dámu nebo materiál stejné hodnoty';
  if (n >= 5) return 'věž nebo materiál stejné hodnoty';
  if (n >= 3) return 'lehkou figuru nebo materiál stejné hodnoty';
  if (n === 2) return 'materiál v hodnotě dvou pěšců';
  return 'pěšce';
}

// Vidlička: táhnoucí figura napadá najednou aspoň dva cenné cíle a nejde výhodně sebrat.
function forkTargets(c, m) {
  const foe = other(m.color), type = m.promotion || m.piece;
  if (exchange(c, m.to) > 0) return [];
  const t = pieces(c).filter(p => p.color === foe && c.attackers(p.square, m.color).includes(m.to) &&
    (p.type === 'k' || (type !== 'k' && VAL[p.type] > VAL[type]) || (p.type !== 'p' && !c.attackers(p.square, foe).length)));
  return t.length >= 2 ? t.sort((a, b) => VAL[b.type] - VAL[a.type]) : [];
}

// Co tah dělá — věty, jejichž podmětem je tah sám („rozvíjí jezdce…“).
// pv a v (pokračování a hodnocení po tahu) rozliší oběť, dočasnou oběť a prostou ztrátu.
export function purposes(fen, uci, prev, pv = [], v = 0) {
  const r = play(fen, uci);
  if (!r) return [];
  const { c, m } = r, me = m.color, foe = other(me), after = c.fen(), out = [];
  const moveNo = +fen.split(' ')[5], add = s => out.push(s);
  if (c.isCheckmate()) return ['dává mat'];
  if (m.promotion) add(`proměňuje pěšce v ${ACC[m.promotion]}`);

  const lose = exchange(new Chess(after), m.to);
  const back = material(after, pv, me).delta + (m.captured ? VAL[m.captured] : 0);
  if (m.captured) {
    const net = VAL[m.captured] - lose;
    const free = !m.flags.includes('e') && !new Chess(after).attackers(m.to, foe).length;
    if (prev && prev.captured && prev.to === m.to && net <= VAL[prev.captured]) add(`bere zpět na ${m.to}`);
    else if (net > 0 && free) add(`bere ${freeAcc(m.captured)} na ${m.to}`);
    else if (net > 0) add(`získává materiál: bere ${ACC[m.captured]} na ${m.to}`);
    else if (net === 0) add(m.piece === m.captured ? `mění ${ACC[m.piece]} za ${ACC[m.captured]}` : `vyměňuje ${ACC[m.piece]} za ${ACC[m.captured]}`);
    else if (back >= 0 && pv.length > 1) return [`bere ${ACC[m.captured]} na ${m.to}. ${cap(ACC[m.piece])} jde sice sebrat, ale materiál se v dalších tazích vrátí`];
    else if (v < -150) return [`dává ${ACC[m.piece]} za ${ACC[m.captured]}, pozice už ale byla těžká`];
    else add(`obětuje ${ACC[m.piece]} za ${ACC[m.captured]}`);
  } else if (lose >= 2 && !(back >= 0 && pv.length > 1)) {
    if (v < -150) return [`nechává ${ACC[m.piece]} k sebrání, pozice už ale byla těžká`];
    add(`obětuje ${ACC[m.piece]}`);
  }

  if (/[kq]/.test(m.flags)) add('schovává krále do bezpečí');

  const fork = forkTargets(c, m);
  if (fork.length) add(`vytváří vidličku (napadá zároveň ${targets(fork)})`);
  else if (c.inCheck()) add('dává šach');

  const hadB = hanging(fen, me), hasA = hanging(after, me);
  const saved = hadB.find(h => h.gain >= 1 && (h.sq === m.from ? !hasA.some(x => x.sq === m.to) : c.get(h.sq)?.color === me && !hasA.some(x => x.sq === h.sq)));
  if (saved && !m.captured) {
    if (saved.sq === m.from) add(`odvádí napaden${fem(saved.type) ? 'ou' : 'ého'} ${ACC[saved.type]} do bezpečí`);
    else if (c.attackers(saved.sq, me).includes(m.to)) add(`kryje napaden${fem(saved.type) ? 'ou' : 'ého'} ${ACC[saved.type]} na ${saved.sq}`);
    else add(`chrání ${ACC[saved.type]} na ${saved.sq} před sebráním`);
  }
  if (!fork.length && !c.inCheck()) {
    const was = hanging(fen, foe).map(h => h.sq);
    const threat = hanging(after, foe).find(h => !was.includes(h.sq));
    if (threat) add(`vytváří hrozbu sebrat ${ACC[threat.type]} na ${threat.sq}`);
  }
  const home = me === 'w' ? '1' : '8';
  if (moveNo <= 15 && (m.piece === 'n' && 'bg'.includes(m.from[0]) || m.piece === 'b' && 'cf'.includes(m.from[0])) && m.from[1] === home && m.to[1] !== home)
    add(`rozvíjí ${ACC[m.piece]} do hry`);
  if (m.piece === 'p') {
    const file = m.to.charCodeAt(0), rank = +m.to[1];
    const passed = !pieces(c).some(p => p.type === 'p' && p.color === foe && Math.abs(p.square.charCodeAt(0) - file) <= 1 && (me === 'w' ? +p.square[1] > rank : +p.square[1] < rank));
    if (passed && !m.promotion && (me === 'w' ? rank >= 5 : rank <= 4)) add('posouvá volného pěšce blíž k proměně');
    else if (moveNo <= 12 && 'de'.includes(m.to[0]) && '45'.includes(m.to[1])) add('bojuje pěšcem o centrum');
    else if (moveNo <= 12 && 'cf'.includes(m.to[0]) && '45'.includes(m.to[1])) add('útočí na centrum ze strany');
    else if (moveNo <= 8 && 'de'.includes(m.to[0])) add('podpírá centrum');
    else if (moveNo <= 12 && m.to === (me === 'w' ? 'g3' : 'g6')) add('připravuje místo pro střelce na dlouhé diagonále');
  }
  if (m.piece === 'r' && !/[kq]/.test(m.flags) && m.from[0] !== m.to[0] && !pieces(c).some(p => p.type === 'p' && p.square[0] === m.to[0]))
    add(`staví věž na otevřený sloupec ${m.to[0]}`);
  if (m.piece === 'k' && !pieces(c).some(p => p.type === 'q') && pieces(c).filter(p => 'nbr'.includes(p.type)).length <= 4 && 'cdef'.includes(m.to[0]) && '3456'.includes(m.to[1]))
    add('zapojuje krále do hry, což je v koncovce důležité');
  if (!out.length && new Chess(fen).inCheck()) add('reaguje na šach');
  return out;
}

const says = p => joinList(p.slice(0, 2));

// Kolik procent šance na výhru tah stál (0 = nejlepší tah).
export const lossOf = d => (d.before[0].pv[0] === d.uci ? 0 : Math.max(0, winPct(d.before[0].v) - winPct(-d.after[0].v)));

// Odhad celkové přesnosti hráče. Přepočet je nastavený podle přesností, které chess.com zveřejnil
// u 19 partií (od 100 do 3400 Elo); průměrná odchylka je asi 4 body.
export function accuracy(list) {
  if (!list.length) return null;
  const pct = v => 100 / (1 + Math.exp(-0.003 * Math.max(-1500, Math.min(1500, v))));
  const sum = list.reduce((s, d) => {
    const l = d.before[0].pv[0] === d.uci ? 0 : Math.max(0, pct(d.before[0].v) - pct(-d.after[0].v));
    return s + Math.max(1, Math.min(100, 103.1668 * Math.exp(-0.0435 * l) - 3.1669));
  }, 0);
  return 100 * (sum / list.length / 100) ** 2.6;
}

// Figura (ne pěšec), kterou tah vědomě nechává soupeři k sebrání.
function offered(d) {
  const { c, m } = play(d.fen, d.uci);
  if (m.promotion || c.isCheckmate()) return null;
  const h = hanging(c.fen(), m.color).find(x => x.type !== 'p');
  return h && h.gain - (m.captured ? VAL[m.captured] : 0) >= (d.elo >= 2000 ? 2 : 1) ? h : null;
}

// d: { fen, uci, before:[{v,pv},…], after:[{v,pv}], mine, prev, prevKey, was, book, elo, stale }; v je z pohledu strany na tahu
// Pole figur, které visely už po předchozím tahu téhož hráče.
export const leftHanging = (fen, color, prev) => hanging(fen, color).filter(h => h.type !== 'p' && h.sq !== prev.to).map(h => h.sq);

// Skutečná oběť. Pravidla vycházejí ze 100 partií, u kterých je známé, co chess.com označil jako brilantní.
function sacrifice(d) {
  const h = offered(d);
  if (!h) return false;
  const { c, m } = play(d.fen, d.uci), fen = c.fen(), left = h.sq === m.to ? m.from : h.sq;
  if (!m.captured && !c.inCheck()) {
    // Tichý tah, který jen odpovídá stejně velkou hrozbou, oběť není; ani figura, která visela už dřív
    if (hanging(fen, other(m.color)).some(x => x.gain >= h.gain)) return false;
    if (d.elo >= 1000 && d.stale?.().includes(left)) return false;
  }
  // Musela existovat i možnost, při které by nic neviselo
  return new Chess(d.fen).moves({ verbose: true }).some(x =>
    !hanging(x.after, m.color).some(y => y.type !== 'p' && y.gain - (x.captured ? VAL[x.captured] : 0) >= 1));
}
// Nejnižší bilance materiálu v nejbližších tazích po zahraném tahu (0 = nic se neztratí).
function dropped(d, m) {
  const c = new Chess(d.fen), start = balance(c, m.color); let low = 0;
  [d.uci, ...d.after[0].pv.slice(0, 5)].every((u, i) => {
    try { c.move(uciMove(u)); } catch { return false; }
    if (i > 1) low = Math.min(low, balance(c, m.color) - start);
    return true;
  });
  return -low;
}
export function judge(d) {
  const best = d.before[0], v = -d.after[0].v, mover = winPct(v), top = winPct(best.v);
  const isBest = best.pv[0] === d.uci, loss = lossOf(d), second = d.before[1] ? winPct(d.before[1].v) : 0;
  const only = isBest && !!d.before[1] && top - second >= 13;
  const gift = isBad(d.prevKey) && d.prevKey !== 'inaccuracy'; // soupeř právě chyboval
  const out = key => ({ key, loss, isBest, only, gift });
  if (d.book && loss < 10) return out('book');
  if (!d.before[1]) return out('forced');
  // Slabším hráčům chess.com uzná i oběť, která není úplně nejlepší tah
  if (loss < (d.elo < 1000 ? 8 : 5) && mover >= 40 && winPct(isBest ? d.before[1].v : best.v) < 98.5 && !new Chess(d.fen).inCheck() && sacrifice(d)) return out('brilliant');
  const { c, m } = play(d.fen, d.uci);
  if (isBest && !c.isCheckmate()) {
    const back = m.captured && d.prev?.captured && d.prev.to === m.to; // samozřejmé dobrání není „skvělý tah“
    if (d.prevKey === 'blunder' || !back && only) return out('great');
  }
  if (c.isCheckmate()) return out(gift || only ? 'great' : 'best');
  // Zahozený rychlý mat
  if (!isBest && isMate(best.v) && best.v > 0 && mateIn(best.v) <= 3 && v < MATE / 2 && loss < 10) return out('miss');
  const mated = v < 0 && isMate(v) && mateIn(v) <= 2;
  if (loss >= 10) {
    const low = dropped(d, m);
    // Soupeř chyboval a výhoda, kterou tím dal, je zase pryč. Kdo při tom sám ztratí materiál, udělal hrubou chybu.
    if (gift && mover >= winPct(d.was) - 15 && !(loss >= 20 && low >= 2)) return out('miss');
    return out(loss >= 20 && (low >= 2 || v < -MATE / 2) ? 'blunder' : 'mistake');
  }
  if (!isBest && mated && !(best.v < -MATE / 2)) return out('mistake');
  return out(loss >= 5 ? 'inaccuracy' : loss >= 2 ? 'good' : isBest ? 'best' : 'excellent');
}

export const LABEL = { brilliant: 'Brilantní tah', great: 'Skvělý tah', best: 'Nejlepší tah', excellent: 'Výborný tah', good: 'Dobrý tah', book: 'Knižní tah', inaccuracy: 'Nepřesnost', mistake: 'Chyba', miss: 'Přehlédnutí', blunder: 'Hrubá chyba', forced: 'Jediný možný tah' };
export const isBad = k => k === 'blunder' || k === 'mistake' || k === 'miss' || k === 'inaccuracy';

export function explain(d) {
  const j = judge(d), me = d.mine, best = d.before[0], reply = d.after[0];
  const { c, m } = play(d.fen, d.uci), after = c.fen(), foe = other(m.color);
  // Tvary pro toho, kdo táhl, a pro protihráče
  const can = p => (me ? `soupeř ${p ? p + ' ' : ''}může` : `můžeš${p ? ' ' + p : ''}`), canE = can(''), getE = me ? 'soupeř získá' : 'získáš';
  const text = [];
  if (!isBad(j.key)) {
    if (c.isStalemate()) return { ...j, text: ['Pat. Partie končí remízou.'] };
    let p = purposes(d.fen, d.uci, d.prev, reply.pv, -reply.v);
    if (j.key === 'book') text.push('Známý tah z teorie zahájení.');
    if (j.key === 'brilliant') {
      const h = offered(d);
      text.push(h.sq === m.to ? `Oběť, která se vyplatí: ${ACC[h.type]} na ${h.sq} ${me ? 'si soupeř může' : 'si můžeš'} vzít, ale nepomůže ${me ? 'mu' : 'ti'} to.`
        : `Nechává ${ACC[h.type]} na ${h.sq} k sebrání, a přesto je to ${j.loss >= 2 ? 'dobrý tah' : 'správně'}.`);
      if (j.loss >= 2) text.push(`Ještě silnější ale bylo ${bestSan(d)}.`);
      p = p.filter(x => !/^obětuje|jde sice sebrat/.test(x));
    }
    if (p.length) text.push(`Tah ${says(p)}.`);
    else if (!text.length) text.push('Klidný tah, který nic nekazí.');
    if (j.only && !c.isCheckmate()) text.push('Byl to jediný opravdu dobrý tah, ostatní možnosti jsou znatelně horší.');
    else if (j.key === 'great' && j.gift && !c.isCheckmate()) text.push(me ? 'Správně tím využíváš soupeřovu chybu.' : 'Soupeř tím správně využil tvoji chybu.');
    if (isMate(-reply.v) && -reply.v > 0 && !c.isCheckmate()) text.push('Vynucuje mat, kterému už nejde zabránit.');
    else if (j.key === 'good') {
      const bp = purposes(d.fen, best.pv[0], d.prev, best.pv.slice(1), best.v);
      if (j.loss >= 3 && bp.length) text.push(`O něco přesnější bylo ${bestSan(d)}, které ${says(bp)}.`);
    }
    return { ...j, text };
  }

  // --- Proč je tah špatný ---
  const moverV = -reply.v, r = reply.pv[0] && play(after, reply.pv[0]);
  const mat = material(after, reply.pv, m.color), bestMat = material(d.fen, best.pv, m.color);
  const took = m.captured ? VAL[m.captured] : 0;
  const net = mat.delta + took; // celková změna materiálu od pozice před tahem
  let why = null, punish = null;

  if (c.isStalemate()) why = 'Tah vede k patu, takže vyhraná pozice končí jen remízou.';
  else if (c.isDraw() || c.isInsufficientMaterial()) why = 'Tah vede k remíze, přestože pozice nabízela víc.';
  else if (isMate(moverV) && moverV < 0 && r) {
    punish = reply.pv[0];
    why = r.c.isCheckmate() ? `Tah dovoluje okamžitý mat: ${fig(r.m.san)}.` : `Tah dovoluje nucený ${mates(mateIn(moverV))}, který začíná ${fig(r.m.san)}.`;
  } else if (isMate(best.v) && best.v > 0 && !(isMate(moverV) && moverV > 0)) {
    const b = play(d.fen, best.pv[0]);
    why = b.c.isCheckmate() ? `Tady šlo dát okamžitý mat: ${fig(b.m.san)}.` : `Tady byl k dispozici nucený ${mates(mateIn(best.v))}, který začíná ${fig(b.m.san)}.`;
  } else if (r && net < 0) {
    punish = reply.pv[0];
    const tSq = r.m.to, g = r.m.captured ? exchange(new Chess(after), tSq) : 0;
    const fork = forkTargets(r.c, r.m);
    if (r.m.captured && g > 0 && !r.m.flags.includes('e')) {
      const t = r.m.captured, before = hanging(d.fen, m.color);
      const bare = !c.attackers(tSq, m.color).length;
      const how = bare ? `nikdo ${pron(t)} nekryje` : VAL[r.m.piece] < VAL[t] ? 'a to levnější figurou' : 'obránců je na to málo';
      if (tSq === m.to) why = took
        ? `Tah sice bere ${ACC[m.captured]}, ale ${canE} na ${tSq} sebrat ${ACC[t]} (${fig(r.m.san)}), což je víc.`
        : `${cap(NOM[t])} na ${tSq} stojí na špatném poli: ${can(pron(t))} sebrat (${fig(r.m.san)}), ${how}.`;
      else if (before.some(h => h.sq === tSq)) why = `${cap(NOM[t])} na ${tSq} ${fem(t) ? 'byla napadená' : 'byl napadený'} už před tahem a tenhle tah to neřeší. ${cap(can(pron(t)))} sebrat (${fig(r.m.san)}).`;
      else if (new Chess(d.fen).attackers(tSq, m.color).includes(m.from)) why = `${cap(NOM[m.piece])} odchodem z ${m.from} přestává krýt ${ACC[t]} na ${tSq}. ${cap(can(pron(t)))} teď sebrat (${fig(r.m.san)}).`;
      else why = `Po tomto tahu ${canE} sebrat ${ACC[t]} na ${tSq} (${fig(r.m.san)}).`;
    } else if (fork.length) why = `Tah dovoluje vidličku ${fig(r.m.san)}: ${NOM[r.m.piece]} napadne zároveň ${targets(fork)}.`;
    if (!why) why = `Po ${mat.line.slice(0, 5).join(', ')} ${getE} ${worth(-net)}.`;
    else if (mat.line.length > 1 && -net >= 2 && !fork.length && -net > g) why += ` Celkem tak ${getE} ${worth(-net)}.`;
  }

  const bp = purposes(d.fen, best.pv[0], d.prev, best.pv.slice(1), best.v), bm = play(d.fen, best.pv[0]);
  if (!why && bestMat.delta > net && bestMat.delta > 0) {
    const g = bm.m.captured && !bm.m.flags.includes('e') ? exchange(new Chess(d.fen), bm.m.to) : 0;
    why = g > 0 ? `Šlo výhodně sebrat ${ACC[bm.m.captured]} na ${bm.m.to}.`
      : `Šlo získat ${worth(bestMat.delta)}${bestMat.line.length > 1 ? ` (${bestMat.line.slice(0, 5).join(', ')})` : ''}.`;
  }
  if (!why) why = positional(d, m, c) ;
  if (!why) {
    const rp = r ? purposes(after, reply.pv[0], m, reply.pv.slice(1), reply.v) : [];
    if (r) punish = reply.pv[0];
    if (r && m.captured && r.m.captured && r.m.to === m.to) why = `Výměna na ${m.to} pomáhá víc ${me ? 'soupeři' : 'tobě'}.`;
    else why = rp.length ? `Materiál se hned neztrácí, ale ${me ? 'soupeř má' : 'máš'} silnou odpověď ${fig(r.m.san)}, která ${says(rp)}.`
      : 'Materiál se hned neztrácí, ale pozice je po tomto tahu horší, než být musela.';
  }
  if (j.key === 'miss' && j.gift) text.push(me ? 'Soupeř předtím chyboval, ale tenhle tah to nevyužil.' : 'Tvůj předchozí tah byl chyba, ale soupeř ji nevyužil.');
  text.push(why);
  if (!c.isCheckmate() && !(isMate(best.v) && best.v > 0 && /mat/.test(why) && /k dispozici|okamžitý mat: /.test(why) && !punish))
    text.push(bp.length ? `Lepší bylo ${bestSan(d)}, které ${says(bp)}.` : `Lepší bylo ${bestSan(d)}.`);
  return { ...j, text, best: best.pv[0], punish };
}

// Až tři tahy, které šlo zahrát, od nejlepšího. Slabé varianty vynechá, i když je engine uvádí.
export function options(d) {
  const j = judge(d), limit = isBad(j.key) ? Math.min(10, j.loss) : 5;
  return d.before.filter((b, i) => b.pv.length && (!i || winPct(d.before[0].v) - winPct(b.v) < limit))
    .map(b => ({ uci: b.pv[0], san: fig(play(d.fen, b.pv[0]).m.san), played: b.pv[0] === d.uci }));
}

const bestSan = d => fig(play(d.fen, d.before[0].pv[0]).m.san);
const mates = n => (n <= 1 ? 'mat 1. tahem' : `mat ${n}. tahem`);

// Obecné zásady — použijí se, jen když nejde o taktiku.
function positional(d, m, c) {
  const moveNo = +d.fen.split(' ')[5], rights = f => f.split(' ')[2], mine = /[KQ]/, his = /[kq]/;
  const re = m.color === 'w' ? mine : his;
  const queens = pieces(c).some(p => p.type === 'q' && p.color !== m.color);
  if (m.piece === 'k' && !/[kq]/.test(m.flags) && re.test(rights(d.fen)) && queens) return 'Král tím ztrácí možnost rošády a zůstává v nebezpečí.';
  if (moveNo <= 8 && m.piece === 'q' && !m.captured) return 'Dáma vychází do hry příliš brzy. Lepší je nejdřív rozvinout jezdce a střelce.';
  if (m.piece === 'p' && queens && 'fgh'.includes(m.from[0])) {
    const k = pieces(c).find(p => p.type === 'k' && p.color === m.color).square;
    if ('gh'.includes(k[0]) && k[1] === (m.color === 'w' ? '1' : '8')) return 'Posun pěšce oslabuje kryt vlastního krále.';
  }
  if (moveNo <= 10 && m.piece === 'n' && 'ah'.includes(m.to[0])) return 'Jezdec na okraji šachovnice ovládá málo polí.';
  return null;
}
