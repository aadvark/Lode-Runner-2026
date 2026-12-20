// Headless physics/AI smoke test: runs every level with random input and checks invariants.
const path = require('path');
const Core = require(path.join(__dirname, '..', 'js', 'core.js'));
const LEVELS = require(path.join(__dirname, '..', 'js', 'levels.js'));
let seed = 12345; const rand = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
let fails = 0; const ev = {};
LEVELS.forEach((def, li) => {
  for (let run = 0; run < 6; run++) {
    const g = new Core.Game(def, li, { rand, cheats: run % 2 ? { invincible: true } : {}, emit: e => ev[e] = (ev[e] || 0) + 1 });
    let inp = {}, t = 0;
    for (let f = 0; f < 60 * 60; f++) {
      if (f % 20 === 0) {
        const r = rand();
        inp = { x: r < 0.3 ? -1 : r < 0.6 ? 1 : 0, y: rand() < 0.3 ? -1 : rand() < 0.5 ? 1 : 0, digL: rand() < 0.08, digR: rand() < 0.08 };
      }
      g.update(1 / 60, inp);
      const ents = [g.player].concat(g.guards);
      for (const e of ents) {
        if (![e.cx, e.cy, e.ox, e.oy].every(Number.isFinite) || e.cx < 0 || e.cx >= 28 || e.cy < 0 || e.cy >= 16 || Math.abs(e.ox) > 0.51 || Math.abs(e.oy) > 0.51) {
          console.log('BAD entity', li + 1, e.kind, e.cx, e.cy, e.ox, e.oy); fails++; break;
        }
        // never inside a solid tile (unless dying)
        if (e.alive !== false && g.solidTile(e.cx, e.cy) && g.state === 'play') { console.log('IN WALL', li + 1, e.kind, e.cx, e.cy, e.ox, e.oy, e.act); fails++; }
      }
      if (g.state !== 'play') break;
      if (fails > 5) process.exit(1);
    }
  }
});
console.log('events', ev);
console.log(fails ? 'FAILURES ' + fails : 'sim ok');
