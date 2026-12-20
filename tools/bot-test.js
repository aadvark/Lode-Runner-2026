// Plays every level through the real game engine (sentinels removed) with a planning bot.
// Proves each level can be completed with the actual movement/digging physics.
const path = require('path');
const Core = require(path.join(__dirname, '..', 'js', 'core.js'));
const LEVELS = require(path.join(__dirname, '..', 'js', 'levels.js'));
const W = Core.W, H = Core.H, T = Core.T;

function neighbors(g, x, y, revealed) {
  // same rules as the verifier, but holes that are open count as empty
  const pt = (xx, yy) => {
    if (xx < 0 || xx >= W) return T.SOLID; if (yy < 0) return T.EMPTY; if (yy >= H) return T.SOLID;
    const t = g.tiles[yy * W + xx];
    if (t === T.HLADDER) return revealed ? T.LADDER : T.EMPTY;
    if (t === T.TRAP) return T.EMPTY;
    if (g.holeState[yy * W + xx] >= 2) return T.EMPTY;
    return t;
  };
  const solid = (xx, yy) => { const t = pt(xx, yy); return t === T.BRICK || t === T.SOLID; };
  const out = []; let t = pt(x, y); if (t === T.BRICK) t = T.EMPTY;
  const lad = t === T.LADDER, bar = t === T.BAR, bt = pt(x, y + 1);
  const standB = y + 1 >= H || bt === T.BRICK || bt === T.SOLID || bt === T.LADDER;
  if (!lad && !bar && !standB) return [[x, y + 1, 'fall']];
  if (!solid(x - 1, y)) out.push([x - 1, y, 'walk']);
  if (!solid(x + 1, y)) out.push([x + 1, y, 'walk']);
  if (lad && y > 0 && !solid(x, y - 1)) out.push([x, y - 1, 'up']);
  if ((lad || bt === T.LADDER || bar) && y + 1 < H && !solid(x, y + 1)) out.push([x, y + 1, 'down']);
  if (!bar || lad) for (const d of [-1, 1]) {
    const tx = x + d;
    if (tx < 0 || tx >= W || y + 1 >= H) continue;
    if (g.tiles[(y + 1) * W + tx] === T.BRICK && g.holeState[(y + 1) * W + tx] === 0 && g.tiles[y * W + tx] !== T.TRAP && pt(tx, y) === T.EMPTY && !g.goldMap[y * W + tx]) out.push([tx, y + 1, 'dig', d]);
  }
  return out;
}
function bfs(g, sx, sy, revealed) {
  const prev = new Map(), key = (x, y) => y * W + x, q = [[sx, sy]];
  prev.set(key(sx, sy), null);
  for (let i = 0; i < q.length; i++) {
    const [x, y] = q[i];
    for (const n of neighbors(g, x, y, revealed)) { const k = key(n[0], n[1]); if (!prev.has(k)) { prev.set(k, [x, y, n]); q.push([n[0], n[1]]); } }
  }
  return prev;
}
function firstStep(prev, tx, ty) {
  let k = ty * W + tx; if (!prev.has(k)) return null;
  let step = null;
  while (prev.get(k)) { const [px, py, n] = prev.get(k); step = n; k = py * W + px; }
  return step;
}

let failed = 0;
LEVELS.forEach((def, li) => {
  const g = new Core.Game(def, li, { cheats: {} });
  g.removeGuards();
  const p = g.player;
  let act = null, frames = 0, lastProgress = 0, lastGold = g.goldLeft();
  const MAX = 60 * 60 * 8;
  while (g.state === 'play' && frames < MAX) {
    frames++;
    const centered = !p.digging && Math.abs(p.ox) < 0.06 && Math.abs(p.oy) < 0.06;
    if (centered || !act) {
      const prev = bfs(g, p.cx, p.cy, g.revealed);
      let target = null;
      if (g.exitOpen) {
        let best = 1e9;
        for (let x = 0; x < W; x++) if (g.isLadder(x, 0) && prev.has(x)) { target = [x, 0]; break; }
      } else {
        // nearest gold whose collection does not strand the rest
        const golds = []; for (let i = 0; i < W * H; i++) if (g.goldMap[i]) golds.push([i % W, (i / W) | 0]);
        let bestD = 1e9;
        for (const gd of golds) {
          if (!prev.has(gd[1] * W + gd[0])) continue;
          const R = Core.reachable(g.tiles, false, gd[0], gd[1]);
          const ok = golds.every(o => R[o[1] * W + o[0]]);
          let d = 0, k = gd[1] * W + gd[0]; while (prev.get(k)) { d++; const v = prev.get(k); k = v[1] * W + v[0]; }
          if (!ok) d += 1000;
          if (d < bestD) { bestD = d; target = gd; }
        }
      }
      if (target && target[0] === p.cx && target[1] === p.cy) { act = { x: 0, y: g.exitOpen ? -1 : 0 }; }
      else {
        const s = target && firstStep(prev, target[0], target[1]);
        if (!s) { act = { x: 0, y: 0 }; }
        else if (s[2] === 'walk') act = { x: s[0] - p.cx, y: 0 };
        else if (s[2] === 'up') act = { x: 0, y: -1 };
        else if (s[2] === 'down') act = { x: 0, y: 1 };
        else if (s[2] === 'fall') act = { x: 0, y: 0 };
        else if (s[2] === 'dig') act = { digL: s[3] < 0, digR: s[3] > 0, then: { x: s[3], y: 0 } };
      }
    }
    let inp = act || {};
    if (act && act.then && !(act.digL || act.digR)) inp = act.then;
    g.update(1 / 60, inp);
    if (act && (act.digL || act.digR)) act = { x: act.then.x, y: 0 };
    const gl = g.goldLeft();
    if (gl !== lastGold) { lastGold = gl; lastProgress = frames; }
    if (frames - lastProgress > 60 * 90) break;
  }
  const ok = g.state === 'won';
  if (!ok) failed++;
  console.log(`L${String(li + 1).padStart(2, '0')} ${ok ? 'SOLVED' : 'STUCK '} ${def.name.padEnd(18)} ${(frames / 60).toFixed(1)}s  gold left ${g.goldLeft()}  at ${p.cx},${p.cy} state ${g.state}`);
});
console.log(failed ? failed + ' level(s) not solved by bot' : 'bot solved all levels');
process.exit(failed ? 1 : 0);
