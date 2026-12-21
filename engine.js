// Stockfish běží ve vlastním vlákně přímo v zařízení, nic se nikam neposílá.
import { MATE } from './explain.js?v=10';
let worker, onLine = () => {}, ready, busy = Promise.resolve();
function start() {
  return ready ??= new Promise((ok, fail) => {
    worker = new Worker('vendor/stockfish-19-lite-single.js');
    worker.onerror = () => { ready = null; fail(new Error('engine')); };
    worker.onmessage = e => {
      const l = String(e.data);
      if (l.startsWith('uciok')) { worker.postMessage('setoption name MultiPV value 3'); worker.postMessage('isready'); }
      else if (l.startsWith('readyok')) ok();
      else onLine(l);
    };
    worker.postMessage('uci');
  });
}
export const stop = () => worker?.postMessage('stop');
// Vrací [{v, pv}, …] z pohledu strany na tahu.
export function evaluate(startFen, ucis) {
  return busy = busy.catch(() => {}).then(start).then(() => new Promise((ok, fail) => {
    const a = [];
    const died = worker.onerror; worker.onerror = e => { died(e); fail(new Error('engine')); };
    onLine = l => {
      const m = l.match(/ multipv (\d) .*?score (cp|mate) (-?\d+).* pv (.*)/);
      if (m && !/bound/.test(l)) a[m[1] - 1] = { v: m[2] === 'cp' ? +m[3] : Math.sign(+m[3]) * (MATE - Math.abs(+m[3])), pv: m[4].split(' ').slice(0, 10) };
      if (l.startsWith('bestmove')) { onLine = () => {}; ok(a); }
    };
    worker.postMessage(`position fen ${startFen}${ucis.length ? ' moves ' + ucis.join(' ') : ''}`);
    worker.postMessage('go depth 14 movetime 1500');
  }));
}
