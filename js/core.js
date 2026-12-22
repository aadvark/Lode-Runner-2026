/* BULLION RUN 3D - core game simulation (no DOM, also runs under node for tests) */
(function (root) {
  'use strict';

  var W = 28, H = 16;
  var T = { EMPTY: 0, BRICK: 1, SOLID: 2, LADDER: 3, BAR: 4, TRAP: 5, HLADDER: 6 };
  var CHARS = { ' ': 0, '.': 0, '#': 1, '@': 2, 'H': 3, '-': 4, 'X': 5, 'S': 6 };
  // hole states
  var HS = { NONE: 0, DIG: 1, OPEN: 2, FILL: 3 };

  var CFG = {
    playerSpeed: 4.2,
    fallSpeed: 6.0,
    guardSpeedBase: 2.75,
    guardSpeedStep: 0.045,
    guardSpeedMax: 3.6,
    digTime: 0.30,
    holeOpen: 7.0,
    holeFill: 0.85,
    trapTime: 2.6,
    respawnDelay: 1.4,
    deathTime: 1.6,
    winTime: 2.4,
    goldScore: 250,
    trapScore: 75,
    killScore: 75,
    levelScore: 1500
  };

  function parseLevel(def) {
    var tiles = new Uint8Array(W * H), gold = [], guards = [], player = null;
    for (var y = 0; y < H; y++) {
      var row = (def.map[y] || '');
      for (var x = 0; x < W; x++) {
        var c = row.charAt(x) || ' ';
        var t = 0;
        if (c === '$') gold.push([x, y]);
        else if (c === 'E') guards.push([x, y]);
        else if (c === 'P') player = [x, y];
        else t = CHARS[c] !== undefined ? CHARS[c] : 0;
        tiles[y * W + x] = t;
      }
    }
    return { name: def.name, tiles: tiles, gold: gold, guards: guards, player: player || [1, H - 2] };
  }

  function approach(v, target, step) {
    if (v < target) return Math.min(target, v + step);
    if (v > target) return Math.max(target, v - step);
    return v;
  }

  function sgn(v) { return v > 0 ? 1 : v < 0 ? -1 : 0; }

  function makeEnt(kind, x, y) {
    return {
      kind: kind, cx: x, cy: y, ox: 0, oy: 0, falling: false, facing: 1,
      act: 'stand', anim: 0, moving: false,
      // guard fields
      alive: true, spawnT: 0, trapped: 0, escape: 0, escDir: 0, gold: false, goldT: 0, goldCool: 0,
      tx: x, ty: y, hasTarget: false, stuckT: 0, lastPX: x, lastPY: y, id: 0, trapHole: -1
    };
  }

  // ---------------------------------------------------------------------
  function Game(levelDef, levelIndex, opts) {
    opts = opts || {};
    this.def = levelDef;
    this.levelIndex = levelIndex || 0;
    this.cheats = opts.cheats || {};
    this.emit = opts.emit || function () {};
    this.rand = opts.rand || Math.random;
    var lv = parseLevel(levelDef);
    this.name = lv.name;
    this.tiles = lv.tiles;
    this.goldMap = new Uint8Array(W * H);
    for (var i = 0; i < lv.gold.length; i++) this.goldMap[lv.gold[i][1] * W + lv.gold[i][0]] = 1;
    this.goldTotal = lv.gold.length;
    this.holeState = new Uint8Array(W * H);
    this.holes = []; // {x,y,state,t,orig,dur}
    this.revealed = false;
    this.exitOpen = false;
    this.version = 1; // bump when static geometry changes
    this.time = 0;
    this.state = 'play'; // play | dying | won
    this.stateT = 0;
    this.player = makeEnt('player', lv.player[0], lv.player[1]);
    this.player.digT = 0; this.player.digDir = 0; this.player.digging = false;
    this.guards = [];
    for (var g = 0; g < lv.guards.length; g++) {
      var ge = makeEnt('guard', lv.guards[g][0], lv.guards[g][1]);
      ge.id = g;
      this.guards.push(ge);
    }
    this.guardSpeed = Math.min(CFG.guardSpeedMax, CFG.guardSpeedBase + CFG.guardSpeedStep * this.levelIndex);
    this.dist = new Int16Array(W * H);
    this.distT = 0;
    this.scoreGain = 0;
    this.goldLeftCount = this.goldTotal;
    if (this.goldTotal === 0) this.revealLadders();
  }

  var P = Game.prototype;

  P.idx = function (x, y) { return y * W + x; };

  P.raw = function (x, y) {
    if (x < 0 || x >= W) return T.SOLID;
    if (y < 0) return T.EMPTY;
    if (y >= H) return T.SOLID;
    return this.tiles[y * W + x];
  };

  // effective tile for physics
  P.eff = function (x, y) {
    if (x < 0 || x >= W) return T.SOLID;
    if (y < 0) return T.EMPTY;
    if (y >= H) return T.SOLID;
    var i = y * W + x, t = this.tiles[i];
    if (t === T.HLADDER) return this.revealed ? T.LADDER : T.EMPTY;
    if (t === T.TRAP) return T.EMPTY;
    var hs = this.holeState[i];
    if (hs === HS.OPEN || hs === HS.FILL) return T.EMPTY;
    return t;
  };

  P.isLadder = function (x, y) { return this.eff(x, y) === T.LADDER; };
  P.isBar = function (x, y) { return this.eff(x, y) === T.BAR; };
  P.solidTile = function (x, y) { var t = this.eff(x, y); return t === T.BRICK || t === T.SOLID; };

  P.guardInCell = function (x, y, self) {
    for (var i = 0; i < this.guards.length; i++) {
      var g = this.guards[i];
      if (g === self || !g.alive || g.spawnT > 0) continue;
      if (g.cx === x && g.cy === y && !g.falling) return g;
    }
    return null;
  };

  P.standable = function (x, y, self) {
    if (y >= H) return true;
    var t = this.eff(x, y);
    if (t === T.BRICK || t === T.SOLID || t === T.LADDER) return true;
    if (this.guardInCell(x, y, self)) return true;
    return false;
  };

  P.passableFor = function (e, x, y) {
    if (x < 0 || x >= W || y >= H) return false;
    if (this.solidTile(x, y)) return false;
    if (e.kind === 'guard' && this.guardInCell(x, y, e)) return false;
    return true;
  };

  P.canStop = function (e) {
    if (this.isLadder(e.cx, e.cy) || this.isBar(e.cx, e.cy)) return true;
    return this.standable(e.cx, e.cy + 1, e);
  };

  P.guardOverlap = function (e) {
    var ex = e.cx + e.ox, ey = e.cy + e.oy, best = 99;
    for (var i = 0; i < this.guards.length; i++) {
      var g = this.guards[i];
      if (g === e || !g.alive || g.spawnT > 0) continue;
      var dx = Math.abs(g.cx + g.ox - ex), dy = Math.abs(g.cy + g.oy - ey);
      if (dx < 0.92 && dy < 0.92) best = Math.min(best, dx + dy);
    }
    return best;
  };

  // generic movement / physics. ix,iy in {-1,0,1}. returns true if moved
  P.move = function (e, ix, iy, speed, dt) {
    var step = speed * dt;
    var lad = this.isLadder(e.cx, e.cy), bar = this.isBar(e.cx, e.cy);
    var fall;
    if (lad) fall = false;
    else if (bar && Math.abs(e.oy) < 1e-4) fall = false;
    else if (e.oy < -1e-4) fall = true;
    else fall = !this.standable(e.cx, e.cy + 1, e);

    var ox0 = e.ox, oy0 = e.oy, cx0 = e.cx, cy0 = e.cy;
    var before = e.kind === 'guard' ? this.guardOverlap(e) : 99;

    if (fall) {
      if (!e.falling) this.emit('fallStart', e);
      e.falling = true; e.act = 'fall';
      e.ox = approach(e.ox, 0, step * 1.5);
      var prev = e.oy;
      e.oy += CFG.fallSpeed * dt;
      if (prev < 0 && e.oy >= 0 && this.canStop(e)) {
        this.land(e);
      } else if (e.oy >= 0.5) {
        if (e.cy + 1 < H && !this.solidTile(e.cx, e.cy + 1)) {
          e.cy++; e.oy -= 1;
          if (e.oy >= 0 && this.canStop(e)) this.land(e);
        } else {
          this.land(e);
        }
      }
      if (e.kind === 'guard' && this.guardOverlap(e) < before && this.guardOverlap(e) < 99) {
        e.ox = ox0; e.oy = oy0; e.cx = cx0; e.cy = cy0;
      }
      e.moving = true;
      return true;
    }

    if (e.falling) this.land(e);
    var moved = false;

    var canUp = false, canDown = false;
    if (iy < 0) {
      if (lad) canUp = e.oy > 1e-4 || (e.cy > 0 && this.passableFor(e, e.cx, e.cy - 1));
      else if (e.oy > 1e-4 && this.isLadder(e.cx, e.cy + 1)) canUp = true;
    } else if (iy > 0) {
      if (e.oy < -1e-4) canDown = true;
      else if (lad || this.isLadder(e.cx, e.cy + 1)) canDown = this.passableFor(e, e.cx, e.cy + 1);
      else if (bar && !this.standable(e.cx, e.cy + 1, e)) canDown = true;
    }

    if (canUp) {
      e.ox = approach(e.ox, 0, step);
      e.oy -= step;
      if (e.oy < 0) {
        var L = this.isLadder(e.cx, e.cy);
        if (!L || !(e.cy > 0 && this.passableFor(e, e.cx, e.cy - 1))) e.oy = 0;
      }
      if (e.oy < -0.5) { e.cy--; e.oy += 1; }
      e.act = 'climb'; moved = true;
    } else if (canDown) {
      e.ox = approach(e.ox, 0, step);
      if (bar && !lad && Math.abs(e.oy) < 1e-4 && !this.isLadder(e.cx, e.cy + 1)) {
        e.oy = 0.02; // let go of the bar
        e.act = 'fall';
      } else {
        e.oy += step;
        if (e.oy > 0) {
          var below = this.passableFor(e, e.cx, e.cy + 1);
          if (!below) e.oy = 0;
        }
        if (e.oy >= 0.5) { e.cy++; e.oy -= 1; }
        e.act = 'climb';
      }
      moved = true;
    } else if (ix !== 0) {
      e.facing = ix;
      var aligned = true;
      if (Math.abs(e.oy) > 1e-4) {
        e.oy = approach(e.oy, 0, step);
        if (Math.abs(e.oy) > 0.22) aligned = false;
      }
      if (aligned) {
        e.ox += ix * step;
        if (e.ox * ix > 0 && !this.passableFor(e, e.cx + ix, e.cy)) e.ox = 0;
        if (e.ox >= 0.5) { e.cx++; e.ox -= 1; }
        else if (e.ox < -0.5) { e.cx--; e.ox += 1; }
      }
      moved = true;
      e.act = this.isBar(e.cx, e.cy) ? 'bar' : (this.isLadder(e.cx, e.cy) && Math.abs(e.oy) > 0.05 ? 'climb' : 'run');
    } else {
      e.act = bar && Math.abs(e.oy) < 1e-4 ? 'bar' : (lad && !this.standable(e.cx, e.cy + 1, e) || (lad && Math.abs(e.oy) > 0.01) ? 'climb' : 'stand');
      if (lad && e.act === 'stand' && this.isLadder(e.cx, e.cy)) e.act = 'climbIdle';
    }

    if (e.kind === 'guard' && moved) {
      var after = this.guardOverlap(e);
      if (after < 99 && after < before) {
        e.ox = ox0; e.oy = oy0; e.cx = cx0; e.cy = cy0; moved = false;
      }
    }
    var did = moved && (e.ox !== ox0 || e.oy !== oy0 || e.cx !== cx0 || e.cy !== cy0);
    e.moving = did;
    return did;
  };

  P.land = function (e) {
    e.oy = 0; e.falling = false;
    e.act = 'stand';
    this.emit('land', e);
  };

  // --------------------------------------------------------------------- holes
  P.holeAt = function (x, y) {
    for (var i = 0; i < this.holes.length; i++) if (this.holes[i].x === x && this.holes[i].y === y) return this.holes[i];
    return null;
  };

  // why the last dig failed (for a hint): 'stone', 'blocked', 'nothing', or '' when there is no useful hint
  P.canDig = function (dir) {
    var p = this.player;
    this.digWhy = '';
    if (p.falling || this.state !== 'play') return false;
    if (this.isBar(p.cx, p.cy) && !this.isLadder(p.cx, p.cy)) return false;
    if (Math.abs(p.oy) > 0.3) return false;
    var tx = p.cx + dir, ty = p.cy + 1;
    if (tx < 0 || tx >= W || ty >= H) { this.digWhy = 'nothing'; return false; }
    var t = this.raw(tx, ty);
    if (this.holeState[ty * W + tx] !== HS.NONE) return false;
    if (t === T.SOLID && !this.cheats.drill) { this.digWhy = 'stone'; return false; }
    if (!(t === T.BRICK || (t === T.SOLID && this.cheats.drill))) { this.digWhy = 'nothing'; return false; }
    var above = this.eff(tx, p.cy);
    if (above !== T.EMPTY) { this.digWhy = 'blocked'; return false; }
    if (this.raw(tx, p.cy) === T.TRAP) { this.digWhy = 'blocked'; return false; }
    if (this.goldMap[p.cy * W + tx]) { this.digWhy = 'blocked'; return false; }
    for (var i = 0; i < this.guards.length; i++) {
      var g = this.guards[i];
      if (!g.alive || g.spawnT > 0) continue;
      if (Math.abs(g.cx + g.ox - tx) < 0.75 && Math.abs(g.cy + g.oy - p.cy) < 0.75) return false;
    }
    return true;
  };

  P.startDig = function (dir) {
    var p = this.player;
    if (!this.canDig(dir)) { this.emit('digFail', { why: this.digWhy, dir: dir }); return false; }
    var tx = p.cx + dir, ty = p.cy + 1;
    p.facing = dir;
    p.ox = 0; p.oy = 0;
    var dur = this.cheats.instantDig ? 0.001 : CFG.digTime;
    p.digging = true; p.digT = dur; p.digDir = dir;
    var h = { x: tx, y: ty, state: HS.DIG, t: dur, dur: dur, orig: this.raw(tx, ty) };
    this.holes.push(h);
    this.holeState[ty * W + tx] = HS.DIG;
    this.version++;
    this.emit('dig', h);
    return true;
  };

  P.regenOpenTime = function () {
    var r = this.cheats.regenSpeed || 5;
    return CFG.holeOpen * 5 / r;
  };

  P.updateHoles = function (dt) {
    var p = this.player;
    for (var i = this.holes.length - 1; i >= 0; i--) {
      var h = this.holes[i], k = h.y * W + h.x;
      if (h.state === HS.DIG) {
        h.t -= dt;
        if (h.t <= 0) {
          h.state = HS.OPEN; h.t = this.regenOpenTime(); h.dur = h.t;
          this.holeState[k] = HS.OPEN; this.version++;
        }
      } else if (h.state === HS.OPEN) {
        if (!this.cheats.noRegen) h.t -= dt;
        if (h.t <= 0) {
          h.state = HS.FILL; h.t = CFG.holeFill; h.dur = h.t;
          this.holeState[k] = HS.FILL;
          this.emit('regenStart', h);
        }
      } else if (h.state === HS.FILL) {
        var pin = p.cx === h.x && p.cy === h.y;
        if (pin && this.cheats.invincible) { h.t = Math.max(h.t, 0.05); continue; }
        if (this.cheats.noRegen) { h.state = HS.OPEN; this.holeState[k] = HS.OPEN; h.t = this.regenOpenTime(); continue; }
        h.t -= dt;
        if (h.t <= 0) {
          this.holeState[k] = HS.NONE;
          this.holes.splice(i, 1);
          this.version++;
          this.emit('regen', h);
          if (pin && this.state === 'play') this.killPlayer('crushed');
          for (var g = 0; g < this.guards.length; g++) {
            var ge = this.guards[g];
            if (ge.alive && ge.spawnT <= 0 && ge.cx === h.x && ge.cy === h.y) this.killGuard(ge);
          }
          // gold can never be sealed in a brick: push it up
          if (this.goldMap[k]) { this.goldMap[k] = 0; this.placeGoldNear(h.x, h.y - 1); }
        }
      }
    }
  };

  P.placeGoldNear = function (x, y) {
    for (var r = 0; r < H; r++) {
      var yy = y - r;
      if (yy < 0) break;
      if (this.eff(x, yy) === T.EMPTY && this.raw(x, yy) !== T.TRAP && !this.goldMap[yy * W + x]) { this.goldMap[yy * W + x] = 1; return; }
    }
    // fallback: anywhere empty
    for (var i = 0; i < W * H; i++) if (this.tiles[i] === T.EMPTY && !this.goldMap[i] && !this.holeState[i]) { this.goldMap[i] = 1; return; }
  };

  // --------------------------------------------------------------------- gold
  P.goldLeft = function () {
    var n = 0;
    for (var i = 0; i < W * H; i++) n += this.goldMap[i];
    for (var g = 0; g < this.guards.length; g++) if (this.guards[g].gold) n++;
    return n;
  };

  P.revealLadders = function () {
    if (this.revealed) { this.exitOpen = true; return; }
    this.revealed = true; this.exitOpen = true; this.version++;
    this.emit('reveal');
  };

  P.collectAllGold = function () {
    var n = 0;
    for (var i = 0; i < W * H; i++) if (this.goldMap[i]) { this.goldMap[i] = 0; n++; }
    for (var g = 0; g < this.guards.length; g++) if (this.guards[g].gold) { this.guards[g].gold = false; n++; }
    this.addScore(n * CFG.goldScore);
    this.goldLeftCount = 0;
    if (n) this.emit('gold');
    this.revealLadders();
  };

  P.addScore = function (n) { this.scoreGain += n; };

  // --------------------------------------------------------------------- guards
  P.killGuard = function (g) {
    this.addScore(CFG.killScore);
    this.emit('guardDie', g);
    this.respawnGuard(g);
  };

  P.respawnGuard = function (g) {
    var p = this.player;
    for (var y = 0; y < H; y++) {
      var cands = [];
      for (var x = 0; x < W; x++) {
        if (this.eff(x, y) !== T.EMPTY || this.raw(x, y) === T.TRAP || this.raw(x, y) === T.HLADDER) continue;
        if (this.goldMap[y * W + x]) continue;
        if (Math.abs(x - p.cx) < 3 && Math.abs(y - p.cy) < 3) continue;
        if (this.guardInCell(x, y, g)) continue;
        cands.push(x);
      }
      if (cands.length) {
        var cx = cands[Math.floor(this.rand() * cands.length)];
        g.cx = cx; g.cy = y; g.ox = 0; g.oy = 0; g.falling = false;
        g.trapped = 0; g.escape = 0; g.spawnT = CFG.respawnDelay; g.hasTarget = false; g.trapHole = -1;
        g.act = 'stand';
        return;
      }
    }
    g.alive = false;
  };

  P.computeDist = function () {
    // reverse BFS over the guards' planning graph from the player's cell.
    var dist = this.dist, n = W * H, i;
    for (i = 0; i < n; i++) dist[i] = -1;
    var adjRev = this._adjRev || (this._adjRev = []);
    for (i = 0; i < n; i++) adjRev[i] = adjRev[i] || [], adjRev[i].length = 0;
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
      if (this.planSolid(x, y)) continue;
      var nb = this.planNeighbors(x, y);
      for (var k = 0; k < nb.length; k++) adjRev[nb[k]].push(y * W + x);
    }
    var p = this.player, start = p.cy * W + p.cx;
    var q = [start]; dist[start] = 0;
    for (var qi = 0; qi < q.length; qi++) {
      var c = q[qi], d = dist[c], r = adjRev[c];
      for (var j = 0; j < r.length; j++) if (dist[r[j]] < 0) { dist[r[j]] = d + 1; q.push(r[j]); }
    }
  };

  // planning tile: guards are blind to holes and to trap bricks
  P.planTile = function (x, y) {
    if (x < 0 || x >= W) return T.SOLID;
    if (y < 0) return T.EMPTY;
    if (y >= H) return T.SOLID;
    var t = this.tiles[y * W + x];
    if (t === T.HLADDER) return this.revealed ? T.LADDER : T.EMPTY;
    if (t === T.TRAP) return T.BRICK;
    return t;
  };
  P.planSolid = function (x, y) { var t = this.planTile(x, y); return t === T.BRICK || t === T.SOLID; };
  P.planNeighbors = function (x, y) {
    var out = [], t = this.planTile(x, y);
    var lad = t === T.LADDER, bar = t === T.BAR;
    var bt = this.planTile(x, y + 1);
    var standB = y + 1 >= H || bt === T.BRICK || bt === T.SOLID || bt === T.LADDER;
    if (!lad && !bar && !standB) { out.push((y + 1) * W + x); return out; }
    if (x > 0 && !this.planSolid(x - 1, y)) out.push(y * W + x - 1);
    if (x < W - 1 && !this.planSolid(x + 1, y)) out.push(y * W + x + 1);
    if (lad && y > 0 && !this.planSolid(x, y - 1)) out.push((y - 1) * W + x);
    if ((lad || bt === T.LADDER || bar) && y + 1 < H && !this.planSolid(x, y + 1)) out.push((y + 1) * W + x);
    return out;
  };

  P.chooseTarget = function (g) {
    var here = g.cy * W + g.cx, p = this.player;
    if (this.dist[here] < 0) return this.chooseApproach(g);
    var nb = this.planNeighbors(g.cx, g.cy);
    var best = -1, bestScore = 1e9;
    for (var i = 0; i < nb.length; i++) {
      var n = nb[i], nx = n % W, ny = (n / W) | 0;
      var d = this.dist[n];
      if (d < 0) continue;
      var s = d * 10;
      // tie breaks: keep horizontal heading, prefer moving toward player
      if (ny === g.cy && sgn(nx - g.cx) === g.facing) s -= 1;
      if (ny === g.cy && sgn(nx - g.cx) === sgn(p.cx - g.cx)) s -= 2;
      s += this.rand() * 0.5;
      if (s < bestScore) { bestScore = s; best = n; }
    }
    if (best < 0) { g.hasTarget = false; return; }
    g.lastPX = g.cx; g.lastPY = g.cy;
    g.tx = best % W; g.ty = (best / W) | 0; g.hasTarget = true;
  };

  // The player cannot be reached: walk to the reachable spot nearest to them and wait there.
  P.chooseApproach = function (g) {
    var p = this.player, start = g.cy * W + g.cx;
    var prev = this._prev || (this._prev = new Int16Array(W * H));
    for (var i = 0; i < W * H; i++) prev[i] = -2;
    prev[start] = -1;
    var q = [start], best = start;
    var h = function (n) { return Math.abs(n % W - p.cx) * 3 + Math.abs(((n / W) | 0) - p.cy) * 4; };
    var bestH = h(start);
    for (var qi = 0; qi < q.length; qi++) {
      var c = q[qi], nb = this.planNeighbors(c % W, (c / W) | 0);
      for (var k = 0; k < nb.length; k++) {
        var n = nb[k];
        if (prev[n] !== -2) continue;
        prev[n] = c; q.push(n);
        var hn = h(n) + qi * 0.0001;
        if (hn < bestH) { bestH = hn; best = n; }
      }
    }
    if (best === start) { g.hasTarget = false; g.idleT = 0.6 + this.rand() * 0.6; return; }
    var step = best;
    while (prev[step] !== start && prev[step] >= 0) step = prev[step];
    g.tx = step % W; g.ty = (step / W) | 0; g.hasTarget = true;
  };

  P.updateGuard = function (g, dt) {
    if (!g.alive) return;
    if (g.spawnT > 0) { g.spawnT -= dt; g.act = 'spawn'; return; }
    var sp = this.guardSpeed;
    g.goldCool = Math.max(0, g.goldCool - dt);

    if (g.trapped > 0) {
      g.act = 'trapped';
      g.trapped -= dt;
      g.anim += dt;
      if (g.trapped <= 0) { g.escape = 1; g.act = 'climb'; }
      return;
    }
    if (g.escape) {
      this.updateEscape(g, dt, sp);
      return;
    }

    var ix = 0, iy = 0;
    if (g.idleT > 0) g.idleT -= dt;
    if (!this.cheats.freeze && !(g.idleT > 0 && !g.hasTarget)) {
      var atT = g.hasTarget && g.cx === g.tx && g.cy === g.ty && Math.abs(g.ox) <= sp * dt + 1e-3 && Math.abs(g.oy) <= sp * dt + 1e-3;
      if (!g.hasTarget || atT || g.falling) {
        if (atT) { g.ox = 0; g.oy = 0; }
        if (!g.falling) this.chooseTarget(g);
      }
      if (g.hasTarget) {
        var fx = g.cx + g.ox, fy = g.cy + g.oy;
        if (g.ty !== g.cy) iy = sgn(g.ty - fy);
        else if (Math.abs(g.oy) > 1e-3 && g.tx === g.cx) iy = sgn(-g.oy);
        if (iy === 0) ix = sgn(g.tx - fx);
      }
    }
    var moved = this.move(g, ix, iy, sp, dt);
    g.anim += moved ? dt : 0;
    if ((ix || iy) && !moved && !g.falling) {
      g.stuckT += dt;
      if (g.stuckT > 0.35) { g.stuckT = 0; g.hasTarget = false; g.lastPX = g.tx; g.lastPY = g.ty; this.chooseTargetRandom(g); }
    } else g.stuckT = 0;

    // fell into a hole?
    var k = g.cy * W + g.cx, hs = this.holeState[k];
    if ((hs === HS.OPEN || hs === HS.FILL) && !g.falling && Math.abs(g.ox) < 0.2 && Math.abs(g.oy) < 0.2) {
      g.ox = 0; g.oy = 0;
      g.trapped = CFG.trapTime * (1 - Math.min(0.35, this.levelIndex * 0.015));
      g.hasTarget = false;
      if (g.trapHole !== k) { this.addScore(CFG.trapScore); this.emit('trap', g); }
      g.trapHole = k;
      if (g.gold) {
        var ay = g.cy - 1;
        if (ay >= 0 && this.eff(g.cx, ay) === T.EMPTY && !this.goldMap[ay * W + g.cx] && this.raw(g.cx, ay) !== T.TRAP) {
          this.goldMap[ay * W + g.cx] = 1; g.gold = false; g.goldCool = 2; this.emit('goldDrop', g);
        }
      }
      return;
    }

    // gold handling
    if (!g.falling) {
      var gi = g.cy * W + g.cx;
      if (!g.gold && g.goldCool <= 0 && this.goldMap[gi] && Math.abs(g.ox) < 0.3 && Math.abs(g.oy) < 0.3) {
        this.goldMap[gi] = 0; g.gold = true; g.goldT = 3 + this.rand() * 9;
        this.emit('guardGold', g);
      } else if (g.gold) {
        g.goldT -= dt;
        if (g.goldT <= 0 && Math.abs(g.ox) < 0.12 && Math.abs(g.oy) < 0.12 && this.raw(g.cx, g.cy) === T.EMPTY && !this.goldMap[gi] &&
            !this.holeState[gi] && this.solidTile(g.cx, g.cy + 1) && this.holeState[(g.cy + 1) * W + g.cx] === HS.NONE) {
          this.goldMap[gi] = 1; g.gold = false; g.goldCool = 4;
          this.emit('goldDrop', g);
        }
      }
    }
  };

  P.chooseTargetRandom = function (g) {
    var nb = this.planNeighbors(g.cx, g.cy);
    if (!nb.length) return;
    var n = nb[Math.floor(this.rand() * nb.length)];
    g.tx = n % W; g.ty = (n / W) | 0; g.hasTarget = true;
  };

  P.updateEscape = function (g, dt, sp) {
    var step = sp * dt;
    g.act = 'climb';
    if (g.escape === 1) {
      // climb up out of the hole
      if (g.cy <= 0 || !this.passableFor(g, g.cx, g.cy - 1)) {
        if (g.oy < 0) g.oy = approach(g.oy, 0, step);
        g.stuckT += dt;
        if (g.stuckT > 1.2) { g.stuckT = 0; g.escape = 0; }
        return;
      }
      g.oy -= step;
      if (g.oy < -0.5) { g.cy--; g.oy += 1; }
      if (g.cy < (g.trapHole / W | 0) && g.oy <= 0) {
        g.oy = 0; g.escape = 2;
        var p = this.player, d = sgn(p.cx - g.cx) || (this.rand() < 0.5 ? -1 : 1);
        var okA = this.passableFor(g, g.cx + d, g.cy), okB = this.passableFor(g, g.cx - d, g.cy);
        g.escDir = okA ? d : okB ? -d : 0;
        if (!g.escDir) { g.escape = 0; }
      }
      g.anim += dt;
      return;
    }
    // escape === 2: step sideways onto solid ground ignoring the hole below
    var d2 = g.escDir;
    if (!this.passableFor(g, g.cx + d2, g.cy) && g.ox * d2 >= 0) { g.escape = 0; return; }
    var ox0 = g.ox, before = this.guardOverlap(g);
    g.ox += d2 * step; g.facing = d2; g.act = 'run'; g.anim += dt;
    var after = this.guardOverlap(g);
    if (after < 99 && after < before) { g.ox = ox0; g.stuckT += dt; if (g.stuckT > 1.5) { g.stuckT = 0; g.escape = 0; } return; }
    if (g.ox * d2 >= 0.5) {
      g.cx += d2; g.ox -= d2;
      // now standing beside the hole: resume normal behaviour
      g.escape = 0; g.hasTarget = false; g.trapHole = -1;
    }
  };

  // --------------------------------------------------------------------- player
  P.killPlayer = function (why) {
    if (this.state !== 'play') return;
    if (this.cheats.invincible) return;
    this.state = 'dying'; this.stateT = CFG.deathTime;
    this.player.act = 'dead';
    this.emit('death', why);
  };

  P.updatePlayer = function (dt, input) {
    var p = this.player;
    if (p.digging) {
      p.digT -= dt;
      p.act = 'dig';
      if (p.digT <= 0) p.digging = false;
      return;
    }
    if (input.digL || input.digR || input.dig) {
      var dir = input.digL ? -1 : input.digR ? 1 : p.facing;
      if (this.startDig(dir)) return;
    }
    var sp = CFG.playerSpeed * (this.cheats.speed ? 1.6 : 1);
    var cyPrev = p.cy, oyPrev = p.oy;
    var moved = this.move(p, input.x || 0, input.y || 0, sp, dt);
    if (moved) p.anim += dt;
    if (moved && !p.falling) {
      if (p.act === 'climb' && (p.cy !== cyPrev || Math.floor(p.oy * 3) !== Math.floor(oyPrev * 3))) this.emit('climb');
      else if (p.act === 'run') this.emit('step');
      else if (p.act === 'bar') this.emit('barStep');
    }
    // gold
    var gi = p.cy * W + p.cx;
    if (this.goldMap[gi] && Math.abs(p.ox) < 0.5 && Math.abs(p.oy) < 0.5) {
      this.goldMap[gi] = 0;
      this.addScore(CFG.goldScore);
      this.emit('gold');
      if (this.goldLeft() === 0) this.revealLadders();
    }
    // exit: climbed to the top row on a ladder with the exit open
    if (this.exitOpen && p.cy === 0 && p.oy <= 0.05 && this.isLadder(p.cx, 0)) {
      this.state = 'won'; this.stateT = CFG.winTime;
      this.addScore(CFG.levelScore);
      this.emit('win');
    }
  };

  P.checkCollisions = function () {
    if (this.state !== 'play') return;
    var p = this.player, px = p.cx + p.ox, py = p.cy + p.oy;
    for (var i = 0; i < this.guards.length; i++) {
      var g = this.guards[i];
      if (!g.alive || g.spawnT > 0) continue;
      if (Math.abs(g.cx + g.ox - px) < 0.62 && Math.abs(g.cy + g.oy - py) < 0.62) { this.killPlayer('caught'); return; }
    }
  };

  P.update = function (dt, input) {
    this.time += dt;
    this.scoreGain = 0;
    if (this.state === 'dying' || this.state === 'won') {
      this.stateT -= dt;
      this.updateHoles(dt);
      return;
    }
    this.updatePlayer(dt, input || {});
    this.updateHoles(dt);
    this.distT -= dt;
    if (this.distT <= 0) { this.computeDist(); this.distT = 0.12; }
    for (var i = 0; i < this.guards.length; i++) this.updateGuard(this.guards[i], dt);
    this.checkCollisions();
    this.goldLeftCount = this.goldLeft();
    if (this.goldLeftCount === 0 && !this.exitOpen) this.revealLadders();
  };

  P.removeGuards = function () {
    for (var i = 0; i < this.guards.length; i++) {
      var g = this.guards[i];
      if (g.gold) this.placeGoldNear(g.cx, g.cy);
    }
    this.guards = [];
  };

  // --------------------------------------------------------------------- player reachability (level verifier)
  function playerNeighbors(tiles, revealed, x, y) {
    function pt(xx, yy) {
      if (xx < 0 || xx >= W) return T.SOLID;
      if (yy < 0) return T.EMPTY;
      if (yy >= H) return T.SOLID;
      var t = tiles[yy * W + xx];
      if (t === T.HLADDER) return revealed ? T.LADDER : T.EMPTY;
      if (t === T.TRAP) return T.EMPTY;
      return t;
    }
    function solid(xx, yy) { var t = pt(xx, yy); return t === T.BRICK || t === T.SOLID; }
    var out = [], t = pt(x, y);
    if (t === T.BRICK) t = T.EMPTY; // standing inside a dug hole
    var lad = t === T.LADDER, bar = t === T.BAR;
    var bt = pt(x, y + 1);
    var standB = y + 1 >= H || bt === T.BRICK || bt === T.SOLID || bt === T.LADDER;
    if (!lad && !bar && !standB) { out.push([x, y + 1, 'fall']); return out; }
    if (!solid(x - 1, y)) out.push([x - 1, y, 'walk']);
    if (!solid(x + 1, y)) out.push([x + 1, y, 'walk']);
    if (lad && y > 0 && !solid(x, y - 1)) out.push([x, y - 1, 'up']);
    if ((lad || bt === T.LADDER || bar) && y + 1 < H && !solid(x, y + 1)) out.push([x, y + 1, 'down']);
    if (!bar || lad) {
      for (var d = -1; d <= 1; d += 2) {
        var tx = x + d;
        if (tx < 0 || tx >= W || y + 1 >= H) continue;
        if (pt(tx, y + 1) === T.BRICK && tiles[y * W + tx] !== T.TRAP && pt(tx, y) === T.EMPTY) out.push([tx, y + 1, 'dig']);
      }
    }
    return out;
  }

  function reachable(tiles, revealed, sx, sy) {
    var seen = new Uint8Array(W * H), q = [[sx, sy]];
    seen[sy * W + sx] = 1;
    for (var i = 0; i < q.length; i++) {
      var nb = playerNeighbors(tiles, revealed, q[i][0], q[i][1]);
      for (var k = 0; k < nb.length; k++) {
        var j = nb[k][1] * W + nb[k][0];
        if (!seen[j]) { seen[j] = 1; q.push([nb[k][0], nb[k][1]]); }
      }
    }
    return seen;
  }

  // Returns {ok, problems[]}
  function verifyLevel(def) {
    var lv = parseLevel(def), problems = [];
    for (var y = 0; y < H; y++) if ((def.map[y] || '').length !== W) problems.push('row ' + y + ' length ' + (def.map[y] || '').length);
    if (def.map.length !== H) problems.push('rows: ' + def.map.length);
    if (!lv.gold.length) problems.push('no gold');
    var tiles = lv.tiles;
    var hasExit = false;
    for (var x = 0; x < W; x++) if (tiles[x] === T.LADDER || tiles[x] === T.HLADDER) hasExit = true;
    if (!hasExit) problems.push('no ladder reaches the top row');
    var R = reachable(tiles, false, lv.player[0], lv.player[1]);
    lv.gold.forEach(function (g) { if (!R[g[1] * W + g[0]]) problems.push('gold unreachable at ' + g[0] + ',' + g[1]); });
    // ordering: gold reach sets must be chain-orderable
    var golds = lv.gold.slice();
    var reachFrom = golds.map(function (g) { return reachable(tiles, false, g[0], g[1]); });
    // sort by "how many other gold it can reach" descending; check chain
    var order = golds.map(function (g, i) { return i; });
    order.sort(function (a, b) {
      var ca = 0, cb = 0;
      golds.forEach(function (g) { ca += reachFrom[a][g[1] * W + g[0]]; cb += reachFrom[b][g[1] * W + g[0]]; });
      return cb - ca;
    });
    for (var i = 0; i + 1 < order.length; i++) {
      var a = order[i], b = order[i + 1];
      var gb = golds[b];
      if (!reachFrom[a][gb[1] * W + gb[0]]) problems.push('gold order broken: ' + golds[a] + ' -> ' + gb);
    }
    if (order.length) {
      var last = golds[order[order.length - 1]];
      var RE = reachable(tiles, true, last[0], last[1]);
      var exitOK = false;
      for (x = 0; x < W; x++) if (RE[x] && (tiles[x] === T.LADDER || tiles[x] === T.HLADDER)) exitOK = true;
      if (!exitOK) problems.push('exit unreachable after last gold ' + last);
    }
    lv.guards.forEach(function (g) {
      var t = tiles[g[1] * W + g[0]];
      if (t !== T.EMPTY) problems.push('guard on non-empty tile');
    });
    return { ok: problems.length === 0, problems: problems, gold: lv.gold.length, guards: lv.guards.length };
  }

  var Core = { W: W, H: H, T: T, HS: HS, CFG: CFG, Game: Game, parseLevel: parseLevel, verifyLevel: verifyLevel, reachable: reachable };
  if (typeof module !== 'undefined' && module.exports) module.exports = Core;
  else root.Core = Core;
})(this);
