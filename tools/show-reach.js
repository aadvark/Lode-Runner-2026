// Prints a level with cells the player can reach (from start, ladders hidden) marked '.'
// Usage: node tools/show-reach.js <levelNumber>
const path = require('path');
const Core = require(path.join(__dirname, '..', 'js', 'core.js'));
const LEVELS = require(path.join(__dirname, '..', 'js', 'levels.js'));
const n = +process.argv[2] - 1, lv = LEVELS[n], p = Core.parseLevel(lv);
const R = Core.reachable(p.tiles, false, p.player[0], p.player[1]);
lv.map.forEach((row, y) => console.log(String(y).padStart(2) + ' ' + row.split('').map((c, x) => (R[y * 28 + x] && c === ' ') ? '.' : c).join('')));
