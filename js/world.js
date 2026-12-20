/* Builds the 3D scene for a Game: static level mesh, characters, gold, holes, beacons, particles. */
(function (root) {
  'use strict';
  var W = Core.W, H = Core.H, T = Core.T, HS = Core.HS, TL = Tex.TILE;

  function hex(c) { return [parseInt(c.substr(1, 2), 16) / 255, parseInt(c.substr(3, 2), 16) / 255, parseInt(c.substr(5, 2), 16) / 255]; }
  var CLASSIC = {
    white: [1, 1, 1], brick: [1, 1, 1], solid: [0.95, 0.95, 1], ladder: [1, 1, 1], bar: [1, 1, 1], frame: [0.75, 0.75, 1],
    pSuit: hex('#55FF55'), pDark: hex('#00AA00'), pLegs: hex('#5555FF'), pHead: [1, 1, 1],
    gRobe: hex('#FF55FF'), gDark: hex('#AA00AA'), gLegs: hex('#AA00AA'),
    gold: [1, 1, 1], beacon: [1, 1, 1], red: hex('#FF5555'), yellow: hex('#FFFF55'),
    dig: hex('#FF7722'), regen: hex('#AA0000'), antenna: hex('#FF5555')
  };
  var MODERN = {
    white: [1, 1, 1], brick: [1, 1, 1], solid: [1, 1, 1], ladder: [1, 1, 1], bar: [1, 1, 1], frame: [1, 1, 1],
    pSuit: hex('#3CFFE0'), pDark: [1, 1, 1], pLegs: [0.78, 0.83, 0.9], pHead: [1, 1, 1],
    gRobe: hex('#FF2E4A'), gDark: [1, 1, 1], gLegs: [0.9, 0.9, 1],
    gold: [1, 1, 1], beacon: [1, 1, 1], red: hex('#FF2E4A'), yellow: hex('#FFD35C'),
    dig: hex('#FF7A2A'), regen: hex('#FF4A1A'), antenna: hex('#FF2E4A')
  };
  var MINE = {
    white: [1, 1, 1], brick: [1, 1, 1], solid: [1, 1, 1], ladder: [1, 1, 1], bar: [1, 1, 1], frame: [1, 1, 1],
    pSuit: [0.6, 0.45, 0.3], pDark: [1, 1, 1], pLegs: [1, 1, 1], pHead: [1, 1, 1],
    gRobe: hex('#FF6A2A'), gDark: [1, 1, 1], gLegs: [1, 1, 1],
    gold: [1, 1, 1], beacon: [1, 1, 1], red: hex('#FF3A2A'), yellow: hex('#FFD070'),
    dig: [1, 1, 1], regen: [1, 1, 1], antenna: hex('#FF2E2A')
  };
  var COL = {};
  function useCol(src) { for (var k in src) COL[k] = src[k]; }
  useCol(CLASSIC);

  function wx(e) { return e.cx + e.ox; }
  function wy(e) { return (H - 1) - (e.cy + e.oy); }

  function World() {
    this.stat = new Batch(8192);
    this.dyn = new Batch(4096);
    this.version = -1;
    this.occKey = '';
    this.particles = [];
    this.revealT = 0;
    this.time = 0;
    this.modern = false;
    this.glow = new FxBatch(512);
    this.dust = new FxBatch(256);
    this.mine = false;
    this.mode = 'classic';
    this.lanterns = [];
    this.spot = null;
    this.shade = new FxBatch(256);
    this.lights = [];
  }

  // 'classic' = 1983, 'y2k', 'mine' = 2026
  World.prototype.setMode = function (mode) {
    this.mode = mode;
    this.modern = mode !== 'classic';
    this.mine = mode === 'mine';
    useCol(mode === 'mine' ? MINE : mode === 'y2k' ? MODERN : CLASSIC);
    this.version = -1;
    this.particles = [];
  };
  World.prototype.setModern = function (on) { this.setMode(on ? 'y2k' : 'classic'); };

  World.prototype.opaqueAt = function (g, x, y, occ) {
    if (x < 0 || x >= W || y >= H) return true;
    if (y < 0) return false;
    var i = y * W + x, t = g.tiles[i];
    if (occ && occ[i]) return false;
    if (g.holeState[i] !== HS.NONE) return false;
    return t === T.BRICK || t === T.SOLID || t === T.TRAP;
  };

  World.prototype.buildStatic = function (g, occ) {
    if (this.mine) return this.buildStaticMine(g, occ);
    var b = this.stat; b.reset();
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
      var i = y * W + x, t = g.tiles[i], X = x, Y = H - 1 - y;
      var a = occ && occ[i] ? 0.3 : 1;
      if (t === T.BRICK || t === T.TRAP || t === T.SOLID) {
        if (g.holeState[i] !== HS.NONE) continue;
        var skip = 0;
        if (a === 1) {
          if (this.opaqueAt(g, x + 1, y, occ)) skip |= 4;
          if (this.opaqueAt(g, x - 1, y, occ)) skip |= 8;
          if (this.opaqueAt(g, x, y - 1, occ)) skip |= 16;
          if (this.opaqueAt(g, x, y + 1, occ)) skip |= 32;
        }
        if (t === T.SOLID) b.box(X, Y, 0, 0.5, 0.5, 0.5, [TL.SOLID, TL.SOLID_TOP, TL.SOLID], COL.solid, a, skip);
        else b.box(X, Y, 0, 0.5, 0.5, 0.5, [TL.BRICK, TL.BRICK_TOP, TL.BRICK], COL.brick, a, skip);
      } else if (t === T.LADDER || (t === T.HLADDER && g.revealed)) {
        this.ladder(b, X, Y, a, g.raw(x, y - 1) !== T.LADDER && !(g.raw(x, y - 1) === T.HLADDER && g.revealed));
      } else if (t === T.BAR) {
        b.box(X, Y + 0.38, 0, 0.5, 0.06, 0.06, TL.BAR, COL.bar, a);
        // little hanging brackets at the ends of each bar run
        if (g.raw(x - 1, y) !== T.BAR) b.box(X - 0.46, Y + 0.44, 0, 0.04, 0.06, 0.06, TL.BAR, COL.bar, a);
        if (g.raw(x + 1, y) !== T.BAR) b.box(X + 0.46, Y + 0.44, 0, 0.04, 0.06, 0.06, TL.BAR, COL.bar, a);
      }
    }
    // frame: side pillars and bedrock
    for (var yy = -1; yy < H; yy++) {
      b.box(-1, H - 1 - yy, 0, 0.5, 0.5, 0.5, TL.FRAME, COL.frame, 1, yy >= 0 ? 0 : 0);
      b.box(W, H - 1 - yy, 0, 0.5, 0.5, 0.5, TL.FRAME, COL.frame, 1, 0);
    }
    for (var xx = 0; xx < W; xx++) b.box(xx, -1, 0, 0.5, 0.5, 0.5, TL.FRAME, COL.frame, 1, 16);
    // 2026: a lit back wall behind the vault (front face only, so it never blocks a rotated camera)
    if (this.mode === 'y2k') {
      for (var wy0 = -1; wy0 < H; wy0++) for (var wx0 = -1; wx0 <= W; wx0++) b.box(wx0, H - 1 - wy0, -0.6, 0.5, 0.5, 0.05, TL.WALL, [1, 1, 1], 1, 62);
    }
  };

  World.prototype.ladder = function (b, X, Y, a, top) {
    var z = -0.28;
    b.box(X - 0.34, Y, z, 0.055, 0.5, 0.055, TL.LADDER, COL.ladder, a);
    b.box(X + 0.34, Y, z, 0.055, 0.5, 0.055, TL.LADDER, COL.ladder, a);
    for (var k = 0; k < 3; k++) b.box(X, Y - 0.333 + k * 0.333, z, 0.3, 0.035, 0.04, TL.LADDER, COL.ladder, a);
    if (top) { b.box(X - 0.34, Y + 0.56, z, 0.07, 0.06, 0.07, TL.LADDER, COL.ladder, a); b.box(X + 0.34, Y + 0.56, z, 0.07, 0.06, 0.07, TL.LADDER, COL.ladder, a); }
  };

  World.prototype.update = function (g, dt) {
    this.time += dt;
    for (var i = this.particles.length - 1; i >= 0; i--) {
      var p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) { this.particles.splice(i, 1); continue; }
      p.vy -= (p.grav === undefined ? 9 : p.grav) * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    }
  };

  World.prototype.burst = function (x, y, n, col, speed, life, size, grav, tile, dust) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, u = Math.random() * 2 - 1, s = (speed || 3) * (0.4 + Math.random() * 0.6);
      var r = Math.sqrt(1 - u * u);
      this.particles.push({ x: x, y: y, z: 0, vx: Math.cos(a) * r * s, vy: Math.abs(u) * s + 1, vz: Math.sin(a) * r * s, life: (life || 0.7) * (0.6 + Math.random() * 0.6), col: col, size: size || 0.06, grav: grav, tile: tile, dust: dust, rot: Math.random() * 6 });
    }
  };

  // camera-dependent see-through cells; returns Uint8Array or null
  World.prototype.computeOcclusion = function (g, eye, target, enabled) {
    if (!enabled) return null;
    var occ = new Uint8Array(W * H), any = false, N = 48;
    for (var k = 1; k < N; k++) {
      var f = k / N;
      var px = eye[0] + (target[0] - eye[0]) * f, py = eye[1] + (target[1] - eye[1]) * f, pz = eye[2] + (target[2] - eye[2]) * f;
      if (Math.abs(pz) > 0.62) continue;
      for (var oy = -1; oy <= 1; oy++) {
        var x = Math.round(px), y = Math.round(H - 1 - py + oy * 0.35);
        if (x < 0 || x >= W || y < 0 || y >= H) continue;
        var t = g.tiles[y * W + x];
        if (t === T.BRICK || t === T.SOLID || t === T.TRAP || t === T.LADDER || t === T.HLADDER) { occ[y * W + x] = 1; any = true; }
      }
    }
    return any ? occ : null;
  };

  World.prototype.prepare = function (g, occ) {
    var key = occ ? Array.prototype.join.call(occ, '') : '';
    if (g.version !== this.version || key !== this.occKey) {
      this.buildStatic(g, occ);
      this.version = g.version; this.occKey = key;
    }
  };

  // ------------------------------------------------------------------ characters
  function part(b, base, px, py, pz, angX, angZ, ox, oy, oz, hx, hy, hz, tiles, col, a) {
    var m = M4.mul(base, M4.trans(px, py, pz));
    if (angX) m = M4.mul(m, M4.rotX(angX));
    if (angZ) m = M4.mul(m, M4.rotZ(angZ));
    b.boxM(m, ox, oy, oz, hx, hy, hz, tiles, col, a);
  }

  World.prototype.drawCharacter = function (b, e, kind, t, alpha, dt) {
    var X = wx(e), Y = wy(e) - 0.5;
    var act = e.act, anim = e.anim || 0;
    var targetYaw;
    if (act === 'climb' || act === 'climbIdle') targetYaw = Math.PI;
    else if (act === 'bar' || act === 'fall' || act === 'trapped' || act === 'spawn') targetYaw = e.facing * 0.5;
    else targetYaw = e.facing * Math.PI / 2;
    if (e.ryaw === undefined) e.ryaw = targetYaw;
    var d = targetYaw - e.ryaw;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    e.ryaw += d * Math.min(1, dt * 14);

    var armL = 0, armR = 0, legL = 0, legR = 0, bob = 0, lean = 0, spread = 0, jx = 0;
    var s = Math.sin(anim * 13);
    switch (act) {
      case 'run': legL = s * 0.8; legR = -s * 0.8; armL = -s * 0.7; armR = s * 0.7; bob = Math.abs(Math.cos(anim * 13)) * 0.04; break;
      case 'climb': armL = -2.7 + s * 0.45; armR = -2.7 - s * 0.45; legL = -0.5 - s * 0.4; legR = -0.5 + s * 0.4; break;
      case 'climbIdle': armL = -2.7; armR = -2.5; legL = -0.3; legR = -0.5; break;
      case 'bar': armL = -3.05 + s * 0.15; armR = -3.05 - s * 0.15; legL = s * 0.3; legR = -s * 0.3; bob = -0.12; break;
      case 'fall': armL = -2.9 + Math.sin(t * 30) * 0.3; armR = -2.9 - Math.sin(t * 30) * 0.3; spread = 0.35; break;
      case 'dig': armL = armR = -1.1 + Math.sin(t * 40) * 0.5; lean = 0.35; break;
      case 'trapped': armL = -2.8 + Math.sin(t * 18) * 0.5; armR = -2.8 - Math.sin(t * 18) * 0.5; jx = Math.sin(t * 45) * 0.035; break;
      case 'dead': armL = -2.5; armR = -2.5; spread = 0.5; break;
      default: armL = Math.sin(t * 2.2) * 0.05; armR = -armL; break;
    }
    var base = M4.mul(M4.trans(X + jx, Y + bob, 0.05), M4.rotY(e.ryaw));
    if (lean) base = M4.mul(base, M4.rotX(lean));
    if (act === 'dead') {
      var k = Math.min(1, (e.deadT || 0) / 0.8);
      base = M4.mul(base, M4.rotY(k * 12));
      base = M4.mul(base, M4.scale(1 - k * 0.7, 1 - k * 0.9, 1 - k * 0.7));
    }
    var isP = kind === 'player';
    if (this.mine) {
      var P = { armL: armL, armR: armR, legL: legL, legR: legR, spread: spread, act: act, flash: act === 'dead' && Math.floor(t * 12) % 2 };
      if (isP) this.drawMiner(b, e, P, base, t, alpha); else this.drawRobot(b, e, P, base, t, alpha);
      return;
    }
    var suit = isP ? COL.pSuit : COL.gRobe, dark = isP ? COL.pDark : COL.gDark, legs = isP ? COL.pLegs : COL.gLegs;
    var headTiles = isP ? [TL.FACE_P, TL.BACK_P, TL.BACK_P, TL.BACK_P, TL.BACK_P, TL.BACK_P] : [TL.FACE_G, TL.BACK_G, TL.BACK_G, TL.BACK_G, TL.BACK_G, TL.BACK_G];
    var bodyTile = isP ? TL.SUIT_P : TL.ROBE_G;
    if (act === 'dead' && Math.floor(t * 12) % 2) { suit = COL.red; dark = COL.red; legs = COL.red; }
    var a = alpha;
    // torso
    part(b, base, 0, 0.52, 0, 0, 0, 0, 0, 0, 0.17, 0.18, 0.11, bodyTile, [1, 1, 1], a);
    // head
    part(b, base, 0, 0.83, 0, 0, 0, 0, 0, 0, 0.14, 0.13, 0.13, headTiles, [1, 1, 1], a);
    if (!isP) { // sentinel antenna
      part(b, base, 0, 1.0, 0, 0, 0, 0, 0, 0, 0.025, 0.05, 0.025, TL.SPARK, COL.antenna, a);
    }
    // arms
    var limb = isP ? TL.LIMB_P : TL.LIMB_G;
    part(b, base, -0.235, 0.68, 0, armL, -spread * 0.6, 0, -0.15, 0, 0.06, 0.16, 0.06, limb, dark, a);
    part(b, base, 0.235, 0.68, 0, armR, spread * 0.6, 0, -0.15, 0, 0.06, 0.16, 0.06, limb, dark, a);
    // legs
    part(b, base, -0.085, 0.34, 0, legL, -spread * 0.3, 0, -0.17, 0, 0.075, 0.17, 0.08, limb, legs, a);
    part(b, base, 0.085, 0.34, 0, legR, spread * 0.3, 0, -0.17, 0, 0.075, 0.17, 0.08, limb, legs, a);
    if (this.modern && act !== 'dead') {
      if (isP) { // backpack with a status light
        part(b, base, 0, 0.56, -0.15, 0, 0, 0, 0, 0, 0.12, 0.13, 0.05, TL.LIMB_P, [0.85, 0.9, 1], a);
        part(b, base, 0, 0.6, -0.205, 0, 0, 0, 0, 0, 0.03, 0.05, 0.01, TL.SPARK, COL.pSuit, a);
      } else { // shoulder plates
        part(b, base, -0.235, 0.8, 0, 0, -0.25, 0, 0, 0, 0.08, 0.04, 0.08, TL.LIMB_G, [1, 1, 1], a);
        part(b, base, 0.235, 0.8, 0, 0, 0.25, 0, 0, 0, 0.08, 0.04, 0.08, TL.LIMB_G, [1, 1, 1], a);
      }
    }
    if (e.gold) part(b, base, 0, 1.1, 0, 0, 0, 0, 0, 0, 0.14, 0.08, 0.1, [TL.GOLD, TL.GOLD_TOP, TL.GOLD], COL.gold, a);
  };

  // ------------------------------------------------------------------ dynamic scene
  World.prototype.drawDynamic = function (g, dt, opts) {
    var b = this.dyn, t = this.time; b.reset();
    opts = opts || {};
    // gold
    for (var i = 0; i < W * H; i++) {
      if (!g.goldMap[i]) continue;
      var x = i % W, y = (i / W) | 0, X = x, Y = H - 1 - y;
      if (this.mine) { this.nuggets(b, M4.trans(X, Y - 0.4, 0.08), i, 1.15, 1); continue; }
      var m = M4.mul(M4.trans(X, Y - 0.3 + Math.sin(t * 3 + x) * 0.05, 0.05), M4.rotY(t * 1.6 + x * 0.7));
      b.boxM(m, 0, 0, 0, 0.24, 0.12, 0.15, [TL.GOLD, TL.GOLD, TL.GOLD, TL.GOLD, TL.GOLD_TOP, TL.GOLD], COL.gold, 1);
      b.boxM(m, 0, 0.16, 0, 0.16, 0.05, 0.1, [TL.GOLD, TL.GOLD, TL.GOLD, TL.GOLD, TL.GOLD_TOP, TL.GOLD], COL.gold, 1);
    }
    // holes being dug / refilling
    for (var h = 0; h < g.holes.length; h++) {
      var ho = g.holes[h], HX = ho.x, HY = H - 1 - ho.y, solid = ho.orig === T.SOLID;
      if (ho.state === HS.DIG) {
        var p = 1 - Math.max(0, ho.t) / ho.dur, hh = Math.max(0.02, 1 - p);
        b.box(HX, HY - 0.5 + hh / 2, 0, 0.5, hh / 2, 0.5, solid ? TL.SOLID : TL.RUBBLE, [1, 1, 1], 1);
      } else if (ho.state === HS.FILL) {
        var q = 1 - Math.max(0, ho.t) / ho.dur, fh = Math.max(0.02, q);
        b.box(HX, HY - 0.5 + fh / 2, 0, 0.5 * (0.6 + 0.4 * q), fh / 2, 0.5 * (0.6 + 0.4 * q), solid ? [TL.SOLID, TL.SOLID_TOP, TL.SOLID] : [TL.BRICK, TL.BRICK_TOP, TL.BRICK], [1, 1, 1], 1);
      } else if (ho.state === HS.OPEN && !g.cheats.noRegen && ho.t < 1.2 && Math.floor(t * 10) % 2) {
        // warning flicker shortly before the brick returns
        b.box(HX, HY - 0.47, 0, 0.48, 0.03, 0.48, TL.RUBBLE, [1, 1, 1], 0.6);
      }
    }
    // exit beacons
    if (g.exitOpen) {
      for (var ex = 0; ex < W; ex++) {
        if (!g.isLadder(ex, 0)) continue;
        if (this.mine) { (this.exitPos = this.exitPos || {})[ex] = this.exitLantern(b, ex, t); continue; }
        var bm = M4.mul(M4.trans(ex, H - 1 + 1.25 + Math.sin(t * 4) * 0.1, -0.28), M4.mul(M4.rotY(t * 3), M4.rotZ(Math.PI / 4)));
        var fl = Math.floor(t * 8) % 2 ? [1, 1, 1] : COL.yellow;
        b.boxM(bm, 0, 0, 0, 0.18, 0.18, 0.18, TL.BEACON, fl, 1);
        for (var c = 0; c < 3; c++) {
          var cy = H - 1 + 0.6 + ((t * 1.5 + c / 3) % 1) * 1.6;
          b.box(ex, cy, -0.28, 0.25 - c * 0.05, 0.03, 0.03, TL.WHITE, COL.yellow, 1);
        }
      }
    }
    // guards
    for (var k = 0; k < g.guards.length; k++) {
      var ge = g.guards[k];
      if (!ge.alive) continue;
      var a = 1;
      if (ge.spawnT > 0) { a = Math.max(0.08, 1 - ge.spawnT / Core.CFG.respawnDelay); if (Math.floor(t * 16) % 2) a *= 0.5; }
      this.drawCharacter(b, ge, 'guard', t, a, dt);
    }
    // player
    var pl = g.player;
    if (g.state === 'dying') pl.deadT = (pl.deadT || 0) + dt; else pl.deadT = 0;
    if (!(g.state === 'dying' && pl.deadT > 1.0) && !opts.hidePlayer) {
      var pa = g.cheats.invincible && !this.mine && Math.floor(t * 8) % 4 === 0 ? 0.55 : 1;
      this.drawCharacter(b, pl, 'player', t, pa, dt);
    }
    // particles
    for (var pi = 0; pi < this.particles.length; pi++) {
      var pp = this.particles[pi];
      if (pp.dust) continue;
      if (pp.tile !== undefined) { b.boxM(M4.mul(M4.trans(pp.x, pp.y, pp.z), M4.rotY(pp.rot + pp.life * 6)), 0, 0, 0, pp.size, pp.size * 0.8, pp.size, pp.tile, pp.col, 1); continue; }
      b.box(pp.x, pp.y, pp.z, pp.size, pp.size, pp.size, TL.SPARK, pp.col, 1);
    }
    if (this.mine) this.drawFxMine(g, opts);
    else if (this.modern) this.drawFx(g, opts);
  };

  // ------------------------------------------------------------------ 2026 extras: glows, contact shadows, lights
  World.prototype.floorBelow = function (g, x, r) {
    for (var y = Math.max(0, r); y < H; y++) {
      var t = g.tiles[y * W + x];
      if ((t === T.BRICK || t === T.TRAP || t === T.SOLID) && g.holeState[y * W + x] === HS.NONE) return (H - 1 - y) + 0.5;
    }
    return -0.5;
  };
  World.prototype.shadowFor = function (g, X, feetY, size, k) {
    var x = Math.max(0, Math.min(W - 1, Math.round(X)));
    var r = Math.floor((H - 1) - feetY + 0.02) + 1;
    var top = this.floorBelow(g, x, r), d = feetY - top;
    if (d < -0.05 || d > 4) return;
    var a = (k || 0.6) * (1 - d / 4);
    this.shade.flat(X, top + 0.012, 0.02, size * (1 + d * 0.25), size * 0.75 * (1 + d * 0.25), [0, 0, 0, a]);
  };
  World.prototype.drawFx = function (g, opts) {
    var gl = this.glow, sh = this.shade, t = this.time, R = opts.camR || [1, 0, 0], U = opts.camU || [0, 1, 0];
    gl.reset(); sh.reset();
    var lights = [], cands = [];
    for (var i = 0; i < W * H; i++) {
      if (!g.goldMap[i]) continue;
      var x = i % W, Y = H - 1 - ((i / W) | 0);
      var gy = Y - 0.3 + Math.sin(t * 3 + x) * 0.05;
      gl.sprite(x, gy, 0.1, 0.7, [1, 0.62, 0.15, 0.45], R, U);
      this.shadowFor(g, x, Y - 0.42, 0.3, 0.5);
      cands.push({ p: [x, gy + 0.1, 0.7], c: [0.9, 0.55, 0.15], k: 0.75 });
    }
    for (var h = 0; h < g.holes.length; h++) {
      var ho = g.holes[h];
      if (ho.state === HS.OPEN) gl.sprite(ho.x, H - 1 - ho.y - 0.45, 0.2, 0.45, [1, 0.35, 0.08, 0.35], R, U);
    }
    if (g.exitOpen) {
      for (var ex = 0; ex < W; ex++) {
        if (!g.isLadder(ex, 0)) continue;
        var by = H - 1 + 1.25 + Math.sin(t * 4) * 0.1;
        gl.sprite(ex, by, -0.28, 1.3, [1, 0.85, 0.4, 0.6 + Math.sin(t * 6) * 0.15], R, U);
        cands.push({ p: [ex, by, 0.6], c: [1, 0.85, 0.45], k: 1.6 });
      }
    }
    for (var k = 0; k < g.guards.length; k++) {
      var ge = g.guards[k];
      if (!ge.alive || ge.spawnT > 0) continue;
      var gx = wx(ge), gfeet = wy(ge) - 0.5;
      gl.sprite(gx, gfeet + 0.84, 0.2, 0.42, [1, 0.1, 0.18, 0.4], R, U);
      this.shadowFor(g, gx, gfeet, 0.3);
    }
    var pl = g.player, lp;
    if (!opts.hidePlayer && !(g.state === 'dying' && pl.deadT > 1.0)) {
      var px = wx(pl), pfeet = wy(pl) - 0.5;
      this.shadowFor(g, px, pfeet, 0.3);
      lp = [px, pfeet + 0.9, 1.0];
      gl.sprite(px, pfeet + 0.6, -0.18, 0.28, [0.2, 1, 0.9, 0.35], R, U);
    } else lp = opts.focus ? [opts.focus[0], opts.focus[1] + 1, 2.2] : [(W - 1) / 2, H / 2, 3];
    lights.push({ p: lp, c: [1.15, 0.95, 0.75] });
    for (var pi = 0; pi < this.particles.length; pi++) {
      var pp = this.particles[pi];
      gl.sprite(pp.x, pp.y, pp.z, pp.size * 4, [pp.col[0], pp.col[1], pp.col[2], 0.5 * Math.min(1, pp.life * 2)], R, U);
    }
    // nearest light sources to the runner get real light
    cands.sort(function (a, b) { return Math.hypot(a.p[0] - lp[0], a.p[1] - lp[1]) - Math.hypot(b.p[0] - lp[0], b.p[1] - lp[1]); });
    for (var c = 0; c < cands.length && lights.length < 4; c++) {
      var L = cands[c];
      lights.push({ p: L.p, c: [L.c[0] * L.k, L.c[1] * L.k, L.c[2] * L.k] });
    }
    this.lights = lights;
  };

  World.prototype.onEvent = function (g, name, data) {
    var p = g.player, X = wx(p), Y = wy(p);
    if (this.mine) {
      switch (name) {
        case 'gold': this.burst(X, Y, 16, hex('#FFC850'), 2.5, 0.6, 0.035); return;
        case 'dig':
          this.burst(data.x, H - 1 - data.y + 0.4, 9, [1, 1, 1], 2.6, 0.7, 0.05, 9, TL.BRICK);
          this.burst(data.x, H - 1 - data.y + 0.3, 8, [1, 1, 1], 0.8, 1.2, 0.22, -0.5, undefined, true);
          return;
        case 'regen': this.burst(data.x, H - 1 - data.y + 0.5, 6, [1, 1, 1], 0.6, 1.0, 0.2, -0.3, undefined, true); return;
        case 'guardDie': if (data) { this.burst(wx(data), wy(data), 18, hex('#FF7A2A'), 3.5, 0.6, 0.03); this.burst(wx(data), wy(data), 6, [1, 1, 1], 2, 0.8, 0.05, 9, TL.STEEL); } return;
        case 'death': this.burst(X, Y, 10, [1, 1, 1], 1, 1.4, 0.25, -0.3, undefined, true); return;
        case 'reveal':
          for (var ri = 0; ri < W * H; ri++) if (g.tiles[ri] === T.HLADDER) this.burst(ri % W, H - 1 - ((ri / W) | 0), 3, [1, 1, 1], 0.6, 1.0, 0.18, -0.3, undefined, true);
          return;
        case 'trap': if (data) this.burst(wx(data), wy(data) + 0.3, 6, [1, 1, 1], 0.7, 1.0, 0.2, -0.3, undefined, true); return;
      }
      return;
    }
    switch (name) {
      case 'gold': this.burst(X, Y, 14, COL.yellow, 3, 0.6, 0.05); break;
      case 'dig': this.burst(data.x, H - 1 - data.y + 0.4, 10, COL.dig, 2.5, 0.6, 0.06); break;
      case 'regen': this.burst(data.x, H - 1 - data.y + 0.5, 6, COL.regen, 1.5, 0.4, 0.05); break;
      case 'guardDie': if (data) this.burst(wx(data), wy(data), 16, COL.gRobe, 3, 0.8, 0.06); break;
      case 'death': this.burst(X, Y, 30, COL.pSuit, 4, 1.2, 0.07); break;
      case 'reveal':
        for (var i = 0; i < W * H; i++) if (g.tiles[i] === T.HLADDER) this.burst(i % W, H - 1 - ((i / W) | 0), 4, [1, 1, 1], 1.5, 0.8, 0.05, 0);
        break;
      case 'trap': if (data) this.burst(wx(data), wy(data) + 0.3, 8, COL.gRobe, 2, 0.5, 0.05); break;
    }
  };

  root.World = World;
  root.WCOL = COL;
})(this);
