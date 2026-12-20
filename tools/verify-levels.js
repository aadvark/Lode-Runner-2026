// Checks every level: row sizes, gold reachability (with digging), gold ordering and exit reachability.
// Usage: node tools/verify-levels.js
const path = require('path');
const Core = require(path.join(__dirname, '..', 'js', 'core.js'));
const LEVELS = require(path.join(__dirname, '..', 'js', 'levels.js'));
let bad = 0;
LEVELS.forEach((lv, i) => {
  const r = Core.verifyLevel(lv);
  const tag = String(i + 1).padStart(2, '0');
  if (r.ok) console.log(`L${tag} OK    ${lv.name.padEnd(22)} gold=${r.gold} guards=${r.guards}`);
  else { bad++; console.log(`L${tag} FAIL  ${lv.name}\n   - ` + r.problems.join('\n   - ')); }
});
console.log(bad ? `${bad} level(s) failed` : `all ${LEVELS.length} levels verified`);
process.exit(bad ? 1 : 0);
