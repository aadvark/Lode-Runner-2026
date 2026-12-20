// Scripted scenarios: digging & trapping, hole regeneration, ladder exit.
const path = require('path');
const Core = require(path.join(__dirname, '..', 'js', 'core.js'));
function lvl(rows) { while (rows.length < 16) rows.unshift(''); return { name: 't', map: rows.map(r => r.padEnd(28, ' ')) }; }
let ok = true; const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); ok = ok && c; };
function run(g, secs, inp) { const ev = []; g.emit = e => ev.push(e); for (let i = 0; i < secs * 60; i++) { g.update(1 / 60, typeof inp === 'function' ? inp(g, i) : inp); } return ev; }

// 1. trap a guard
let g = new Core.Game(lvl(['S', 'S', 'S', 'S$', '############################', '', '', '', '', '', '', '', '', 'P           E      ', '############################', '@@@@@@@@@@@@@@@@@@@@@@@@@@@@']), 0, { rand: Math.random });
g.guards[0].cx = 8;
let ev = run(g, 0.2, { digR: true });
check(ev.includes('dig'), 'player digs');
ev = run(g, 3, {});
check(ev.includes('trap'), 'guard trapped in hole: ' + ev.filter(e => e !== 'step').join(','));
const gd = g.guards[0];
check(gd.cx === 1 && gd.cy === 14 && (gd.trapped > 0 || gd.escape), 'guard sits in hole at (1,14) got ' + gd.cx + ',' + gd.cy);
ev = run(g, 6, {});
check(g.state === 'dying' || ev.includes('guardDie') || ev.includes('death'), 'guard escaped & caught player or died: ' + ev.join(','));

// 2. regenerating brick kills guard
g = new Core.Game(lvl(['S', '$', '@', '', '', '', '', '', '', '', '', '', 'P   ', '##  ', '@@@@@@@@@@@@@@@@@@@@@@@@@@@@@']), 0, {});
g.guards.push(Object.assign({}, g.player, { kind: 'guard', alive: true, spawnT: 0, trapped: 0, escape: 0, gold: false, goldCool: 0, cx: 20, cy: 14 }));
// 3. ladder exit after gold
g = new Core.Game(lvl(['  H', '  H', '  H$', '############################', '', '', '', '', '', '', '', '', '', '', '', '']), 0, {});
g.player.cx = 0; g.player.cy = 2;
ev = run(g, 1.0, { x: 1 });
check(ev.includes('gold') && g.exitOpen, 'gold collected, exit open');
ev = run(g, 0.6, { x: -1 });
ev = run(g, 1.5, (gg) => ({ x: gg.player.cx < 2 ? 1 : gg.player.cx > 2 ? -1 : 0, y: gg.player.cx === 2 ? -1 : 0 }));
check(g.state === 'won', 'climbed to the top: won (state ' + g.state + ' at ' + g.player.cx + ',' + g.player.cy + ')');

// 4. fall & bar catch
g = new Core.Game(lvl(['P', '@  ', '   ', ' -----', '', '', '', '', '', '', '', '', '', '', '', '@@@@@@@@@@@@@@@@@@@@@@@@@@@@']), 0, {});
g.goldMap[27] = 1; g.goldTotal = 1;
run(g, 1.2, { x: 1 });
check(g.player.cy === 3 && g.isBar(g.player.cx, 3), 'caught bar after falling: ' + g.player.cx + ',' + g.player.cy + ' ' + g.player.act);
run(g, 0.3, { y: 1 });
run(g, 3, {});
check(g.player.cy === 14, 'dropped from bar to floor: y=' + g.player.cy);
process.exit(ok ? 0 : 1);
