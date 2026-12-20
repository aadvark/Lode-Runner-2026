/* 2026 style: an underground gold mine. Extends World with
   - displaced rock blocks (diggable earth, iron-plated granite), a carved cave chamber, timber props,
     wall lanterns, wooden ladders and iron hand pipes
   - smooth modelled characters: a miner with hard hat, headlamp and pickaxe, and security robots
   - native gold nuggets, contact shadows, lantern halos, dust motes, headlamp beam and light selection */
(function (root) {
  'use strict';
  var W = Core.W, H = Core.H, T = Core.T, HS = Core.HS, TL = Tex.TILE;
  var NZ = Mesh.noise, SPH = Mesh.SPHERE, RBOX = Mesh.RBOX, SOFT = Mesh.SOFTBOX, CYL = Mesh.CYL, CONE = Mesh.CONE;
  var ONE = [1, 1, 1];
  var FACES = [
    { n: [0, 0, 1], c: [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]] },
    { n: [0, 0, -1], c: [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]] },
    { n: [1, 0, 0], c: [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]] },
    { n: [-1, 0, 0], c: [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]] },
    { n: [0, 1, 0], c: [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]] },
    { n: [0, -1, 0], c: [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]] }
  ];
  function wx(e) { return e.cx + e.ox; }
  function wy(e) { return (H - 1) - (e.cy + e.oy); }
  function ident() { return M4.ident(); }

  // the same displacement field everywhere, so neighbouring blocks stay watertight
  function disp(x, y, z, amp) {
    var s = 2.3;
    return [(NZ(x * s, y * s, z * s) - 0.5) * 0.10 * amp, (NZ(x * s + 31.7, y * s, z * s) - 0.5) * 0.05 * amp, (NZ(x * s, y * s + 57.1, z * s) - 0.5) * 0.10 * amp];
  }

  // subdivided, displaced box; tiles [side, top, bottom]
  function rockBox(b, X, Y, Z, hx, hy, hz, tiles, col, a, skip, n, amp) {
    for (var f = 0; f < 6; f++) {
      if (skip & (1 << f)) continue;
      var t = f === 4 ? tiles[1] : f === 5 ? tiles[2] : tiles[0], uv = Tex.uv(t), F = FACES[f].c, Nn = FACES[f].n;
      var P = [];
      for (var j = 0; j <= n; j++) {
        P[j] = [];
        for (var i = 0; i <= n; i++) {
          var s = i / n, tt = j / n, c = [];
          for (var k = 0; k < 3; k++) c[k] = F[0][k] + (F[1][k] - F[0][k]) * s + (F[3][k] - F[0][k]) * tt;
          var px = X + c[0] * hx, py = Y + c[1] * hy, pz = Z + c[2] * hz, d = disp(px, py, pz, amp);
          P[j][i] = [px + d[0], py + d[1], pz + d[2], uv[0] + (uv[2] - uv[0]) * s, uv[1] + (uv[3] - uv[1]) * (1 - tt)];
        }
      }
      b.ensure(n * n * 6);
      for (var jj = 0; jj < n; jj++) for (var ii = 0; ii < n; ii++) {
        b.quad([P[jj][ii], P[jj][ii + 1], P[jj + 1][ii + 1], P[jj + 1][ii]], col[0], col[1], col[2], a, Nn[0], Nn[1], Nn[2]);
      }
    }
  }

  function solidCell(g, x, y) {
    if (x < 0 || x >= W) return y >= -1 && y < H;
    if (y >= H) return true;
    if (y < 0) return false;
    var i = y * W + x, t = g.tiles[i];
    return (t === T.BRICK || t === T.SOLID || t === T.TRAP) && g.holeState[i] === HS.NONE;
  }

  // ------------------------------------------------------------------ static mine
  World.prototype.buildStaticMine = function (g, occ) {
    var b = this.stat; b.reset();
    var x, y, i;
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      i = y * W + x;
      var t = g.tiles[i], X = x, Y = H - 1 - y, a = occ && occ[i] ? 0.3 : 1;
      if (t === T.BRICK || t === T.TRAP || t === T.SOLID) {
        if (g.holeState[i] !== HS.NONE) continue;
        var skip = 0;
        if (a === 1) {
          if (this.opaqueAt(g, x + 1, y, occ)) skip |= 4;
          if (this.opaqueAt(g, x - 1, y, occ)) skip |= 8;
          if (this.opaqueAt(g, x, y - 1, occ)) skip |= 16;
          if (this.opaqueAt(g, x, y + 1, occ)) skip |= 32;
        }
        skip |= 2; // back faces are never seen against the cave wall
        if (t === T.SOLID) rockBox(b, X, Y, 0, 0.5, 0.5, 0.5, [TL.SOLID, TL.SOLID_TOP, TL.SOLID], ONE, a, skip, 3, 0.6);
        else rockBox(b, X, Y, 0, 0.5, 0.5, 0.5, [TL.BRICK, TL.BRICK_TOP, TL.BRICK], ONE, a, skip, 3, 1);
      } else if (t === T.LADDER || (t === T.HLADDER && g.revealed)) {
        this.ladderMine(b, X, Y, a, g.raw(x, y - 1) !== T.LADDER && !(g.raw(x, y - 1) === T.HLADDER && g.revealed));
      } else if (t === T.BAR) {
        b.meshM(M4.mul(M4.trans(X, Y + 0.38, 0), M4.rotZ(Math.PI / 2)), CYL, 0, 0, 0, 0.042, 0.5, 0.042, TL.IRON, ONE, a);
        var ends = [];
        if (g.raw(x - 1, y) !== T.BAR) ends.push(X - 0.42);
        if (g.raw(x + 1, y) !== T.BAR) ends.push(X + 0.42);
        if (!ends.length && x % 3 === 0) ends.push(X);
        for (var k = 0; k < ends.length; k++) {
          b.meshM(ident(), CYL, ends[k], Y + 0.46, 0, 0.018, 0.08, 0.018, TL.IRON, ONE, a);
          b.meshM(ident(), SPH, ends[k], Y + 0.38, 0, 0.06, 0.06, 0.06, TL.IRON, ONE, a);
        }
      }
    }
    // granite frame: side pillars and floor
    for (y = -1; y < H; y++) {
      rockBox(b, -1, H - 1 - y, 0, 0.5, 0.5, 0.5, [TL.FRAME, TL.FRAME, TL.FRAME], [0.8, 0.8, 0.8], 1, 2 | (y >= 0 ? 0 : 0), 3, 1.2);
      rockBox(b, W, H - 1 - y, 0, 0.5, 0.5, 0.5, [TL.FRAME, TL.FRAME, TL.FRAME], [0.8, 0.8, 0.8], 1, 2, 3, 1.2);
    }
    for (x = 0; x < W; x++) rockBox(b, x, -1, 0, 0.5, 0.5, 0.5, [TL.FRAME, TL.FRAME, TL.FRAME], [0.8, 0.8, 0.8], 1, 2 | 32, 3, 1.2);
    // timber props in front of the pillars and a header beam behind the top of the vault
    var wood = [0.9, 0.85, 0.8];
    [-1, W].forEach(function (px) {
      b.box(px, (H - 1) / 2 + 0.6, 0.42, 0.11, (H + 1.2) / 2, 0.08, [TL.WOOD_V, TL.WOOD_V, TL.WOOD_V], wood, 1, 0);
      b.box(px, H + 1.05, 0.0, 0.13, 0.13, 0.5, [TL.WOOD_H, TL.WOOD_H, TL.WOOD_H], wood, 1, 0);
    });
    b.box((W - 1) / 2, H + 1.05, 0.42, (W + 1.4) / 2, 0.12, 0.09, [TL.WOOD_H, TL.WOOD_H, TL.WOOD_H], wood, 1, 0);
    b.box((W - 1) / 2, H + 1.05, -0.5, (W + 1.4) / 2, 0.12, 0.09, [TL.WOOD_H, TL.WOOD_H, TL.WOOD_H], wood, 1, 0);
    this.caveWall(b, g);
    this.lanternsMine(b, g);
  };

  World.prototype.ladderMine = function (b, X, Y, a, top) {
    var z = -0.28;
    b.box(X - 0.32, Y, z, 0.045, 0.5, 0.04, [TL.WOOD_V, TL.WOOD_V, TL.WOOD_V], ONE, a, 0);
    b.box(X + 0.32, Y, z, 0.045, 0.5, 0.04, [TL.WOOD_V, TL.WOOD_V, TL.WOOD_V], ONE, a, 0);
    for (var k = 0; k < 3; k++) {
      var ry = Y - 0.333 + k * 0.333;
      b.meshM(ident(), RBOX, X, ry, z, 0.3, 0.028, 0.035, TL.WOOD_H, ONE, a);
      b.meshM(ident(), SPH, X - 0.32, ry, z + 0.04, 0.014, 0.014, 0.014, TL.IRON, ONE, a);
      b.meshM(ident(), SPH, X + 0.32, ry, z + 0.04, 0.014, 0.014, 0.014, TL.IRON, ONE, a);
    }
    if (top) {
      b.meshM(ident(), SOFT, X - 0.32, Y + 0.56, z, 0.055, 0.07, 0.05, TL.WOOD_V, ONE, a);
      b.meshM(ident(), SOFT, X + 0.32, Y + 0.56, z, 0.055, 0.07, 0.05, TL.WOOD_V, ONE, a);
    }
  };

  // carved chamber: rough rock behind the vault that closes in around its edges
  function caveZ(x, y) {
    var z = -0.62 - NZ(x * 0.6, y * 0.6, 0.3) * 0.32 - NZ(x * 1.9, y * 1.9, 5.1) * 0.12;
    var ex = Math.max(0, (-1.7 - x) / 2.6, (x - (W + 0.7)) / 2.6);
    var ey = Math.max(0, (-1.7 - y) / 2.2, (y - (H + 1.6)) / 2.4);
    var e = Math.min(1.3, Math.max(ex, ey));
    return z + e * e * 1.7;
  }
  World.prototype.caveWall = function (b, g) {
    var x0 = -8, x1 = W + 7, y0 = -6, y1 = H + 5, st = 0.5, uv = Tex.uv(TL.ROCKWALL);
    var u = (uv[0] + uv[2]) / 2, v = (uv[1] + uv[3]) / 2;
    var nx = Math.round((x1 - x0) / st), ny = Math.round((y1 - y0) / st), G = [], i, j;
    for (j = 0; j <= ny; j++) {
      G[j] = [];
      for (i = 0; i <= nx; i++) {
        var X = x0 + i * st, Y = y0 + j * st, z = caveZ(X, Y), e = 0.05;
        var dzx = (caveZ(X + e, Y) - caveZ(X - e, Y)) / (2 * e), dzy = (caveZ(X, Y + e) - caveZ(X, Y - e)) / (2 * e);
        var nl = Math.hypot(dzx, dzy, 1);
        // ambient occlusion from blocks standing in front of the wall
        var occl = 0, cnt = 0;
        for (var oy = -1; oy <= 1; oy += 2) for (var ox = -1; ox <= 1; ox += 2) {
          var cx = Math.round(X + ox * 0.45), cyy = Math.round((H - 1) - (Y + oy * 0.45));
          if (X > -1.6 && X < W + 0.6 && Y > -1.6 && Y < H + 0.5 && solidCell(g, cx, cyy)) occl++;
          cnt++;
        }
        var ao = 1 - 0.55 * occl / cnt;
        G[j][i] = [X, Y, z, -dzx / nl, -dzy / nl, 1 / nl, ao];
      }
    }
    b.ensure(nx * ny * 6);
    function V(p) { b.vtx(p[0], p[1], p[2], u, v, p[6], p[6], p[6], 1, p[3], p[4], p[5]); }
    for (j = 0; j < ny; j++) for (i = 0; i < nx; i++) {
      var A = G[j][i], B = G[j][i + 1], C = G[j + 1][i + 1], D = G[j + 1][i];
      V(A); V(B); V(C); V(A); V(C); V(D);
    }
  };

  World.prototype.lanternsMine = function (b, g) {
    var L = [], rows = [1, 6, 11], cols = [3, 10, 17, 24];
    for (var r = 0; r < rows.length; r++) for (var c = 0; c < cols.length; c++) {
      // find a nearby empty cell so the lantern never hides behind a ladder or block
      var best = null;
      for (var d = 0; d < 3 && !best; d++) for (var s = -1; s <= 1; s += 2) {
        var x = cols[c] + d * s, y = rows[r];
        if (x < 0 || x >= W) continue;
        if (g.tiles[y * W + x] === T.EMPTY && g.tiles[(y - 1) * W + x] !== T.LADDER) { best = [x, y]; break; }
      }
      if (!best) continue;
      var X = best[0], Y = H - 1 - best[1] + 0.22, z = -0.46;
      b.box(X, Y + 0.2, z - 0.1, 0.012, 0.012, 0.12, TL.IRON, ONE, 1, 0);            // wall bracket
      b.meshM(ident(), CYL, X, Y + 0.13, z, 0.012, 0.07, 0.012, TL.IRON, ONE, 1);     // hook
      b.meshM(ident(), CONE, X, Y + 0.06, z, 0.075, 0.03, 0.075, TL.IRON, ONE, 1);    // cap
      b.meshM(ident(), CYL, X, Y - 0.04, z, 0.055, 0.07, 0.055, TL.GLASS, ONE, 1);    // glass
      b.meshM(ident(), CYL, X, Y - 0.12, z, 0.07, 0.015, 0.07, TL.IRON, ONE, 1);      // base
      L.push([X, Y - 0.04, z + 0.12]);
    }
    this.lanterns = L;
  };

  // ------------------------------------------------------------------ characters
  function mp(b, base, px, py, pz, angX, angZ, tm, ox, oy, oz, sx, sy, sz, tile, col, a) {
    var m = M4.mul(base, M4.trans(px, py, pz));
    if (angX) m = M4.mul(m, M4.rotX(angX));
    if (angZ) m = M4.mul(m, M4.rotZ(angZ));
    b.meshM(m, tm, ox, oy, oz, sx, sy, sz, tile, col, a);
    return m;
  }
  function tint(c, k) { return [c[0] * k[0], c[1] * k[1], c[2] * k[2]]; }

  World.prototype.drawMiner = function (b, e, P, base, t, a) {
    var k = P.flash ? [1.6, 0.35, 0.3] : ONE, T2 = TL;
    // legs (hip pivots) with boots
    [[-0.085, P.legL, -P.spread * 0.3], [0.085, P.legR, P.spread * 0.3]].forEach(function (L) {
      var m = mp(b, base, L[0], 0.40, 0, L[1], L[2], SOFT, 0, -0.17, 0, 0.072, 0.19, 0.078, T2.DENIM, k, a);
      b.meshM(m, RBOX, 0, -0.355, 0.03, 0.082, 0.05, 0.115, T2.LEATHER, k, a);
    });
    // torso: flannel shirt, overall bib and straps, belt
    mp(b, base, 0, 0.44, 0, 0, 0, SOFT, 0, 0, 0, 0.165, 0.07, 0.11, T2.DENIM, k, a);
    mp(b, base, 0, 0.6, 0, 0, 0, SOFT, 0, 0, 0, 0.17, 0.17, 0.112, T2.SHIRT, k, a);
    mp(b, base, 0, 0.56, 0.095, 0, 0, RBOX, 0, 0, 0, 0.125, 0.1, 0.025, T2.DENIM, k, a);
    mp(b, base, -0.075, 0.66, 0.0, 0, 0, RBOX, 0, 0, 0, 0.025, 0.1, 0.118, T2.DENIM, k, a);
    mp(b, base, 0.075, 0.66, 0.0, 0, 0, RBOX, 0, 0, 0, 0.025, 0.1, 0.118, T2.DENIM, k, a);
    mp(b, base, 0, 0.455, 0, 0, 0, RBOX, 0, 0, 0, 0.172, 0.022, 0.116, T2.LEATHER, k, a);
    mp(b, base, 0, 0.455, 0.115, 0, 0, RBOX, 0, 0, 0, 0.03, 0.026, 0.01, T2.CHROME, k, a);
    // arms (shoulder pivots); the right hand holds the pickaxe while working
    var stow = P.act === 'climb' || P.act === 'climbIdle' || P.act === 'bar' || P.act === 'fall' || P.act === 'trapped' || P.act === 'dead';
    mp(b, base, -0.215, 0.72, 0, P.armL, -P.spread * 0.6, SOFT, 0, -0.14, 0, 0.055, 0.15, 0.058, T2.SHIRT, k, a);
    mp(b, base, -0.215, 0.72, 0, P.armL, -P.spread * 0.6, SPH, 0, -0.3, 0, 0.055, 0.055, 0.055, T2.LEATHER, k, a);
    var mR = mp(b, base, 0.215, 0.72, 0, P.armR, P.spread * 0.6, SOFT, 0, -0.14, 0, 0.055, 0.15, 0.058, T2.SHIRT, k, a);
    b.meshM(mR, SPH, 0, -0.3, 0, 0.055, 0.055, 0.055, T2.LEATHER, k, a);
    var pick;
    if (stow) pick = M4.mul(M4.mul(base, M4.trans(0.02, 0.6, -0.15)), M4.rotZ(0.7));
    else pick = M4.mul(M4.mul(mR, M4.trans(0, -0.3, 0.02)), M4.rotX(Math.PI / 2));
    b.meshM(pick, CYL, 0, stow ? 0 : 0.1, 0, 0.017, 0.2, 0.017, T2.WOOD_C, k, a);
    var head = M4.mul(pick, M4.trans(0, stow ? 0.2 : 0.29, 0));
    b.meshM(M4.mul(head, M4.rotZ(Math.PI / 2)), CONE, 0.075, 0, 0, 0.026, 0.08, 0.026, T2.CHROME, k, a);
    b.meshM(M4.mul(head, M4.rotZ(-Math.PI / 2)), CONE, -0.075, 0, 0, 0.026, 0.08, 0.026, T2.CHROME, k, a);
    b.meshM(head, RBOX, 0, 0, 0, 0.03, 0.03, 0.03, T2.IRON, k, a);
    // head: face, nose, eyes, moustache
    mp(b, base, 0, 0.84, 0, 0, 0, SPH, 0, 0, 0, 0.118, 0.122, 0.115, T2.SKIN, k, a);
    mp(b, base, 0, 0.826, 0.112, 0, 0, SPH, 0, 0, 0, 0.026, 0.024, 0.026, T2.SKIN, k, a);
    mp(b, base, -0.042, 0.858, 0.1, 0, 0, SPH, 0, 0, 0, 0.016, 0.018, 0.012, T2.DARK, k, a);
    mp(b, base, 0.042, 0.858, 0.1, 0, 0, SPH, 0, 0, 0, 0.016, 0.018, 0.012, T2.DARK, k, a);
    mp(b, base, 0, 0.792, 0.104, 0, 0, RBOX, 0, 0, 0, 0.055, 0.014, 0.018, T2.LEATHER, tint(k, [0.55, 0.45, 0.4]), a);
    // hard hat with brim, ridge and headlamp
    mp(b, base, 0, 0.9, 0, 0, 0, SPH, 0, 0, 0, 0.132, 0.105, 0.138, T2.HELMET, k, a);
    mp(b, base, 0, 0.905, 0.01, 0, 0, CYL, 0, 0, 0, 0.16, 0.01, 0.175, T2.HELMET, k, a);
    mp(b, base, 0, 0.95, 0, 0, 0, RBOX, 0, 0, 0, 0.022, 0.06, 0.13, T2.HELMET, k, a);
    var lamp = mp(b, base, 0, 0.945, 0.13, Math.PI / 2, 0, CYL, 0, 0, 0, 0.034, 0.025, 0.034, T2.IRON, k, a);
    b.meshM(lamp, SPH, 0, 0.026, 0, 0.026, 0.008, 0.026, TL.SPARK, [1, 0.95, 0.82], a);
    if (e.gold) this.nuggets(b, M4.mul(base, M4.trans(0, 1.12, 0)), 5, 0.8, a);
  };

  World.prototype.drawRobot = function (b, e, P, base, t, a) {
    var k = P.flash ? [1.6, 0.35, 0.3] : ONE, T2 = TL, red = [1, 0.12, 0.08];
    var hover = Math.sin(t * 5 + e.cx) * 0.008;
    base = M4.mul(base, M4.trans(0, hover, 0));
    [[-0.09, P.legL, -P.spread * 0.3], [0.09, P.legR, P.spread * 0.3]].forEach(function (L) {
      var m = mp(b, base, L[0], 0.40, 0, L[1], L[2], CYL, 0, -0.1, 0, 0.03, 0.1, 0.03, T2.CHROME, k, a);
      b.meshM(m, SOFT, 0, -0.25, 0, 0.058, 0.1, 0.066, T2.STEEL, k, a);
      b.meshM(m, RBOX, 0, -0.365, 0.03, 0.07, 0.035, 0.11, T2.STEEL, k, a);
    });
    mp(b, base, 0, 0.41, 0, 0, 0, RBOX, 0, 0, 0, 0.13, 0.04, 0.08, T2.DARK, k, a);
    mp(b, base, 0, 0.58, 0, 0, 0, RBOX, 0, 0, 0, 0.175, 0.16, 0.125, T2.STEEL, k, a);
    mp(b, base, 0, 0.475, 0, 0, 0, RBOX, 0, 0, 0, 0.178, 0.028, 0.128, T2.HAZARD, k, a);
    mp(b, base, 0, 0.64, 0.12, 0, 0, RBOX, 0, 0, 0, 0.08, 0.05, 0.015, T2.DARK, k, a);
    var pulse = 0.6 + 0.4 * Math.sin(t * 6 + e.cx * 1.7);
    mp(b, base, 0, 0.64, 0.135, 0, 0, SPH, 0, 0, 0, 0.022, 0.022, 0.01, TL.SPARK, [red[0] * pulse, red[1] * pulse, red[2] * pulse], a);
    mp(b, base, 0, 0.765, 0, 0, 0, CYL, 0, 0, 0, 0.035, 0.03, 0.035, T2.CHROME, k, a);
    // head with visor and a scanning eye
    mp(b, base, 0, 0.86, 0, 0, 0, RBOX, 0, 0, 0, 0.135, 0.095, 0.12, T2.STEEL, k, a);
    mp(b, base, 0, 0.87, 0.105, 0, 0, RBOX, 0, 0, 0, 0.112, 0.034, 0.03, T2.DARK, k, a);
    mp(b, base, Math.sin(t * 2.6 + e.cx) * 0.065, 0.87, 0.135, 0, 0, SPH, 0, 0, 0, 0.03, 0.016, 0.01, TL.SPARK, red, a);
    mp(b, base, 0.075, 0.99, -0.02, 0, 0, CYL, 0, 0, 0, 0.008, 0.05, 0.008, T2.CHROME, k, a);
    mp(b, base, 0.075, 1.045, -0.02, 0, 0, SPH, 0, 0, 0, 0.016, 0.016, 0.016, TL.SPARK, red, a);
    // arms with shoulder joints and claws
    [[-0.22, P.armL, -P.spread * 0.6], [0.22, P.armR, P.spread * 0.6]].forEach(function (A) {
      var m = mp(b, base, A[0], 0.7, 0, A[1], A[2], SPH, 0, 0, 0, 0.055, 0.055, 0.055, T2.CHROME, k, a);
      b.meshM(m, SOFT, 0, -0.14, 0, 0.042, 0.12, 0.045, T2.STEEL, k, a);
      b.meshM(M4.mul(m, M4.rotZ(0.35)), RBOX, -0.03, -0.29, 0, 0.012, 0.05, 0.02, T2.CHROME, k, a);
      b.meshM(M4.mul(m, M4.rotZ(-0.35)), RBOX, 0.03, -0.29, 0, 0.012, 0.05, 0.02, T2.CHROME, k, a);
    });
    if (e.gold) this.nuggets(b, M4.mul(base, M4.trans(0, 1.16, 0)), 9, 0.8, a);
  };

  // a small cluster of native gold nuggets
  World.prototype.nuggets = function (b, m, seed, sc, a) {
    var L = Mesh.LUMPS, s = sc || 1;
    var r = [[0, 0, 0, 0.13], [0.12, -0.03, 0.05, 0.09], [-0.11, -0.04, 0.03, 0.08], [0.03, -0.04, -0.09, 0.075]];
    for (var i = 0; i < r.length; i++) {
      var q = r[i], mm = M4.mul(m, M4.rotY(seed * 1.7 + i * 2.1));
      b.meshM(mm, L[(seed + i) % 3], q[0] * s, q[1] * s, q[2] * s, q[3] * s, q[3] * s * 0.8, q[3] * s, TL.GOLD, ONE, a);
    }
  };

  World.prototype.exitLantern = function (b, ex, t) {
    var sw = Math.sin(t * 1.8 + ex) * 0.12;
    var m = M4.mul(M4.trans(ex, H - 1 + 1.6, -0.28), M4.rotZ(sw));
    b.meshM(m, CYL, 0, -0.18, 0, 0.01, 0.18, 0.01, TL.IRON, ONE, 1);
    b.meshM(m, CONE, 0, -0.38, 0, 0.12, 0.04, 0.12, TL.IRON, ONE, 1);
    b.meshM(m, CYL, 0, -0.52, 0, 0.09, 0.11, 0.09, TL.BEACON, ONE, 1);
    b.meshM(m, CYL, 0, -0.65, 0, 0.11, 0.02, 0.11, TL.IRON, ONE, 1);
    return [ex + Math.sin(sw) * 0.52, H - 1 + 1.6 - 0.52 * Math.cos(sw), -0.28];
  };

  // ------------------------------------------------------------------ effects and lights
  World.prototype.drawFxMine = function (g, opts) {
    var gl = this.glow, sh = this.shade, du = this.dust, t = this.time, R = opts.camR || [1, 0, 0], U = opts.camU || [0, 1, 0];
    gl.reset(); sh.reset(); du.reset();
    var cands = [], i;
    // gold glints and glow
    for (i = 0; i < W * H; i++) {
      if (!g.goldMap[i]) continue;
      var x = i % W, Y = H - 1 - ((i / W) | 0);
      gl.sprite(x, Y - 0.32, 0.1, 0.55, [1, 0.6, 0.15, 0.28], R, U);
      for (var s = 0; s < 3; s++) {
        var ph = Math.sin(t * (2.1 + s * 0.7) + i * 3.1 + s * 2.0), tw = Math.pow(Math.max(0, ph), 12);
        if (tw > 0.02) gl.sprite(x + (s - 1) * 0.09, Y - 0.3 + s * 0.04, 0.18, 0.12, [1, 0.9, 0.6, tw * 0.9], R, U);
      }
      this.shadowFor(g, x, Y - 0.5, 0.26, 0.55);
      cands.push({ p: [x, Y - 0.2, 0.5], c: [0.9, 0.55, 0.15], k: 0.45, pri: 0.6 });
    }
    // lanterns: halo, flicker, light
    var lan = this.lanterns || [];
    for (i = 0; i < lan.length; i++) {
      var L = lan[i], fl = 0.85 + 0.1 * Math.sin(t * 13 + i * 5) + 0.05 * Math.sin(t * 31 + i);
      gl.sprite(L[0], L[1], L[2] - 0.05, 0.55, [1, 0.55, 0.22, 0.32 * fl], R, U);
      cands.push({ p: L, c: [1.0, 0.6, 0.3], k: 1.5 * fl, pri: 1 });
    }
    if (g.exitOpen) {
      for (var ex = 0; ex < W; ex++) {
        if (!g.isLadder(ex, 0)) continue;
        var lp0 = this.exitPos && this.exitPos[ex] || [ex, H + 0.1, -0.28];
        gl.sprite(lp0[0], lp0[1], lp0[2] + 0.1, 1.1, [1, 0.7, 0.3, 0.55 + Math.sin(t * 5) * 0.1], R, U);
        cands.push({ p: [lp0[0], lp0[1], 0.3], c: [1, 0.75, 0.4], k: 2.4, pri: 3 });
      }
    }
    for (var k = 0; k < g.guards.length; k++) {
      var ge = g.guards[k];
      if (!ge.alive) continue;
      var gx = wx(ge), gfeet = wy(ge) - 0.5;
      if (ge.spawnT <= 0) this.shadowFor(g, gx, gfeet, 0.28);
      gl.sprite(gx, gfeet + 0.87, 0.25, 0.3, [1, 0.08, 0.05, 0.35], R, U);
      cands.push({ p: [gx, gfeet + 0.9, 0.5], c: [1, 0.1, 0.05], k: 0.35, pri: 0.5 });
    }
    // the miner: contact shadow, headlamp spotlight and beam
    var pl = g.player, focus;
    this.spot = null;
    if (!opts.hidePlayer && !(g.state === 'dying' && pl.deadT > 1.0)) {
      var px = wx(pl), pfeet = wy(pl) - 0.5, yaw = pl.ryaw || 0;
      this.shadowFor(g, px, pfeet, 0.28);
      var climb = pl.act === 'climb' || pl.act === 'climbIdle';
      var dir = [Math.sin(yaw), climb ? 0.1 : -0.28, Math.cos(yaw)];
      var dl = Math.hypot(dir[0], dir[1], dir[2]); dir = [dir[0] / dl, dir[1] / dl, dir[2] / dl];
      var hp = [px + dir[0] * 0.16, pfeet + 0.945, 0.05 + dir[2] * 0.16];
      this.spot = { p: hp, d: dir, c: [2.6, 2.35, 2.0] };
      for (var bb = 1; bb <= 5; bb++) {
        var f = bb * 0.38;
        gl.sprite(hp[0] + dir[0] * f, hp[1] + dir[1] * f, hp[2] + dir[2] * f, 0.08 + bb * 0.08, [1, 0.9, 0.7, 0.10 / (1 + bb * 0.4)], R, U);
      }
      gl.sprite(hp[0], hp[1], hp[2] + 0.02, 0.16, [1, 0.95, 0.8, 0.8], R, U);
      focus = [px, pfeet + 0.7, 0];
      cands.push({ p: [px, pfeet + 1.4, 1.6], c: [0.5, 0.45, 0.4], k: 1, pri: 5 }); // soft fill so the miner reads
    } else {
      focus = opts.focus || [(W - 1) / 2, H / 2, 0];
      this.spot = { p: [opts.eye ? opts.eye[0] : focus[0], (opts.eye ? opts.eye[1] : focus[1] + 6), opts.eye ? opts.eye[2] : 12], d: norm([focus[0] - (opts.eye ? opts.eye[0] : focus[0]), focus[1] - (opts.eye ? opts.eye[1] : focus[1] + 6), focus[2] - (opts.eye ? opts.eye[2] : 12)]), c: [0.9, 0.8, 0.7] };
    }
    // dust motes drifting through the lamp light
    for (i = 0; i < 70; i++) {
      var h1 = Math.sin(i * 12.9898) * 43758.5453, r1 = h1 - Math.floor(h1);
      var h2 = Math.sin(i * 78.233) * 12543.1234, r2 = h2 - Math.floor(h2);
      var mx = focus[0] - 6 + ((r1 * 12 + t * 0.07 * (r2 - 0.5)) % 12 + 12) % 12;
      var my = focus[1] - 4 + ((r2 * 8 + t * 0.05 + Math.sin(t * 0.3 + i) * 0.2) % 8 + 8) % 8;
      var mz = -0.3 + ((i * 0.37) % 1.8);
      gl.sprite(mx, my, mz, 0.035, [1, 0.85, 0.6, 0.22], R, U);
    }
    // dig dust
    for (i = 0; i < this.particles.length; i++) {
      var pp = this.particles[i];
      if (pp.dust) du.sprite(pp.x, pp.y, pp.z, pp.size * (2.2 - pp.life), [0.32, 0.25, 0.2, 0.45 * Math.min(1, pp.life * 1.5)], R, U);
      else if (!pp.tile) gl.sprite(pp.x, pp.y, pp.z, pp.size * 4, [pp.col[0], pp.col[1], pp.col[2], 0.5 * Math.min(1, pp.life * 2)], R, U);
    }
    // choose the eight lights that matter most around the miner
    cands.forEach(function (c) { c.score = Math.hypot(c.p[0] - focus[0], c.p[1] - focus[1]) / c.pri; });
    cands.sort(function (a, b2) { return a.score - b2.score; });
    var lights = [];
    for (i = 0; i < cands.length && lights.length < 8; i++) lights.push({ p: cands[i].p, c: [cands[i].c[0] * cands[i].k, cands[i].c[1] * cands[i].k, cands[i].c[2] * cands[i].k] });
    this.lights = lights;
  };
  function norm(v) { var l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
})(this);
