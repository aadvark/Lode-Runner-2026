/* WebGL renderer with two looks sharing one batched box geometry:
   1983 - per-face quantised shade, stepped fog to black, ordered-dither see-through, low-res pixels.
   2026 - per-pixel lit materials with emissive maps, point lights, star-field sky, soft glow and
          contact-shadow sprites, hologram see-through, two-radius bloom, FXAA, filmic grade. */
(function (root) {
  'use strict';

  // ---------------------------------------------------------------- mat4 (column major)
  var M4 = {
    ident: function () { var m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; },
    mul: function (a, b) {
      var o = new Float32Array(16);
      for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) {
        o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
      }
      return o;
    },
    persp: function (fovy, aspect, near, far) {
      var f = 1 / Math.tan(fovy / 2), m = new Float32Array(16);
      m[0] = f / aspect; m[5] = f; m[10] = (far + near) / (near - far); m[11] = -1; m[14] = 2 * far * near / (near - far);
      return m;
    },
    lookAt: function (e, t, up) {
      var zx = e[0] - t[0], zy = e[1] - t[1], zz = e[2] - t[2];
      var l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l;
      var xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
      l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
      var yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
      var m = new Float32Array(16);
      m[0] = xx; m[4] = xy; m[8] = xz; m[12] = -(xx * e[0] + xy * e[1] + xz * e[2]);
      m[1] = yx; m[5] = yy; m[9] = yz; m[13] = -(yx * e[0] + yy * e[1] + yz * e[2]);
      m[2] = zx; m[6] = zy; m[10] = zz; m[14] = -(zx * e[0] + zy * e[1] + zz * e[2]);
      m[15] = 1;
      return m;
    },
    trans: function (x, y, z) { var m = M4.ident(); m[12] = x; m[13] = y; m[14] = z; return m; },
    rotY: function (a) { var m = M4.ident(), c = Math.cos(a), s = Math.sin(a); m[0] = c; m[2] = -s; m[8] = s; m[10] = c; return m; },
    rotX: function (a) { var m = M4.ident(), c = Math.cos(a), s = Math.sin(a); m[5] = c; m[6] = s; m[9] = -s; m[10] = c; return m; },
    rotZ: function (a) { var m = M4.ident(), c = Math.cos(a), s = Math.sin(a); m[0] = c; m[1] = s; m[4] = -s; m[5] = c; return m; },
    scale: function (x, y, z) { var m = M4.ident(); m[0] = x; m[5] = y; m[10] = z; return m; },
    inv: function (m) {
      var o = new Float32Array(16);
      var a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3], a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7];
      var a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11], a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];
      var b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11;
      var b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12, b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30;
      var b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
      var det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
      if (!det) return M4.ident();
      det = 1 / det;
      o[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det; o[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
      o[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det; o[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
      o[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det; o[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
      o[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det; o[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
      o[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det; o[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
      o[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det; o[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
      o[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det; o[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
      o[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det; o[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
      return o;
    }
  };

  // ---------------------------------------------------------------- box faces
  // order: +Z, -Z, +X, -X, +Y, -Y ; corners CCW from outside; uv per corner
  var FACES = [
    { n: [0, 0, 1], c: [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]] },
    { n: [0, 0, -1], c: [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]] },
    { n: [1, 0, 0], c: [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]] },
    { n: [-1, 0, 0], c: [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]] },
    { n: [0, 1, 0], c: [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]] },
    { n: [0, -1, 0], c: [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]] }
  ];
  var UVC = [[0, 1], [1, 1], [1, 0], [0, 0]];

  // ---------------------------------------------------------------- batch
  // vertex: pos(3) uv(2) colour(4) normal(3) = 12 floats. Lighting happens in the shaders.
  var VF = 12, QIDX = [0, 1, 2, 0, 2, 3];
  function Batch(cap) {
    this.cap = cap || 4096;
    this.data = new Float32Array(this.cap * VF);
    this.n = 0; // vertices
    this.buf = null; this.dirty = true;
  }
  Batch.prototype.reset = function () { this.n = 0; this.dirty = true; };
  Batch.prototype.ensure = function (verts) {
    if ((this.n + verts) <= this.cap) return;
    while (this.cap < this.n + verts) this.cap *= 2;
    var d = new Float32Array(this.cap * VF); d.set(this.data); this.data = d;
  };
  Batch.prototype.quad = function (q, r, g, b, a, nx, ny, nz) {
    var d = this.data;
    for (var j = 0; j < 6; j++) {
      var p = q[QIDX[j]], i = this.n * VF;
      d[i] = p[0]; d[i + 1] = p[1]; d[i + 2] = p[2]; d[i + 3] = p[3]; d[i + 4] = p[4];
      d[i + 5] = r; d[i + 6] = g; d[i + 7] = b; d[i + 8] = a; d[i + 9] = nx; d[i + 10] = ny; d[i + 11] = nz;
      this.n++;
    }
  };
  function faceTile(tiles, f) { return typeof tiles === 'number' ? tiles : tiles.length === 6 ? tiles[f] : (f === 4 ? tiles[1] : f === 5 ? tiles[2] : tiles[0]); }
  // Axis aligned box. tiles: number or [side, top, bottom] or 6-array per face; col [r,g,b]; skip: bitmask of faces to omit
  Batch.prototype.box = function (cx, cy, cz, hx, hy, hz, tiles, col, alpha, skip, uvScale) {
    this.ensure(36);
    var a = alpha === undefined ? 1 : alpha;
    for (var f = 0; f < 6; f++) {
      if (skip && (skip & (1 << f))) continue;
      var uv = Tex.uv(faceTile(tiles, f)), F = FACES[f].c, N = FACES[f].n, q = [];
      for (var k = 0; k < 4; k++) {
        var cu = UVC[k][0], cv = UVC[k][1];
        if (uvScale) { cu *= uvScale[0]; cv *= uvScale[1]; }
        q.push([cx + F[k][0] * hx, cy + F[k][1] * hy, cz + F[k][2] * hz, uv[0] + (uv[2] - uv[0]) * cu, uv[1] + (uv[3] - uv[1]) * cv]);
      }
      this.quad(q, col[0], col[1], col[2], a, N[0], N[1], N[2]);
    }
  };
  // Box transformed by matrix m (unit cube scaled by half extents h, offset o in local space)
  Batch.prototype.boxM = function (m, ox, oy, oz, hx, hy, hz, tiles, col, alpha) {
    this.ensure(36);
    var a = alpha === undefined ? 1 : alpha;
    for (var f = 0; f < 6; f++) {
      var uv = Tex.uv(faceTile(tiles, f)), N = FACES[f].n;
      var nx = m[0] * N[0] + m[4] * N[1] + m[8] * N[2], ny = m[1] * N[0] + m[5] * N[1] + m[9] * N[2], nz = m[2] * N[0] + m[6] * N[1] + m[10] * N[2];
      var nl = Math.hypot(nx, ny, nz) || 1;
      var F = FACES[f].c, q = [];
      for (var k = 0; k < 4; k++) {
        var lx = ox + F[k][0] * hx, ly = oy + F[k][1] * hy, lz = oz + F[k][2] * hz;
        q.push([m[0] * lx + m[4] * ly + m[8] * lz + m[12], m[1] * lx + m[5] * ly + m[9] * lz + m[13], m[2] * lx + m[6] * ly + m[10] * lz + m[14],
          uv[0] + (uv[2] - uv[0]) * UVC[k][0], uv[1] + (uv[3] - uv[1]) * UVC[k][1]]);
      }
      this.quad(q, col[0], col[1], col[2], a, nx / nl, ny / nl, nz / nl);
    }
  };

  // Single vertex with its own normal (smooth meshes)
  Batch.prototype.vtx = function (x, y, z, u, v, r, g, b, a, nx, ny, nz) {
    var d = this.data, i = this.n * VF;
    d[i] = x; d[i + 1] = y; d[i + 2] = z; d[i + 3] = u; d[i + 4] = v;
    d[i + 5] = r; d[i + 6] = g; d[i + 7] = b; d[i + 8] = a; d[i + 9] = nx; d[i + 10] = ny; d[i + 11] = nz;
    this.n++;
  };
  // Smooth mesh template (see Mesh below) placed by matrix m, scaled by s and offset by o in local space.
  // Template uv (0..1) is mapped inside the tile, so shaders can use it as a local surface coordinate.
  Batch.prototype.meshM = function (m, tm, ox, oy, oz, sx, sy, sz, tile, col, alpha) {
    var nv = tm.length / 8;
    this.ensure(nv);
    var a = alpha === undefined ? 1 : alpha, uv = Tex.uv(tile), du = uv[2] - uv[0], dv = uv[3] - uv[1];
    for (var k = 0; k < tm.length; k += 8) {
      var lx = ox + tm[k] * sx, ly = oy + tm[k + 1] * sy, lz = oz + tm[k + 2] * sz;
      var nx = tm[k + 3] / sx, ny = tm[k + 4] / sy, nz = tm[k + 5] / sz;
      var wx = m[0] * nx + m[4] * ny + m[8] * nz, wy = m[1] * nx + m[5] * ny + m[9] * nz, wz = m[2] * nx + m[6] * ny + m[10] * nz;
      var nl = Math.hypot(wx, wy, wz) || 1;
      this.vtx(m[0] * lx + m[4] * ly + m[8] * lz + m[12], m[1] * lx + m[5] * ly + m[9] * lz + m[13], m[2] * lx + m[6] * ly + m[10] * lz + m[14],
        uv[0] + du * tm[k + 6], uv[1] + dv * tm[k + 7], col[0], col[1], col[2], a, wx / nl, wy / nl, wz / nl);
    }
  };

  // ---------------------------------------------------------------- smooth mesh templates
  // Each is a flat Float32Array of triangles: x y z nx ny nz u v, unit-sized around the origin.
  var Mesh = (function () {
    function hash3(x, y, z) { var h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return h - Math.floor(h); }
    function vnoise(x, y, z) {
      var ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), fx = x - ix, fy = y - iy, fz = z - iz;
      fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
      function L(a, b, t) { return a + (b - a) * t; }
      return L(L(L(hash3(ix, iy, iz), hash3(ix + 1, iy, iz), fx), L(hash3(ix, iy + 1, iz), hash3(ix + 1, iy + 1, iz), fx), fy),
               L(L(hash3(ix, iy, iz + 1), hash3(ix + 1, iy, iz + 1), fx), L(hash3(ix, iy + 1, iz + 1), hash3(ix + 1, iy + 1, iz + 1), fx), fy), fz);
    }
    // parametric surface f(u, v) -> [x, y, z]; u around, v from bottom pole to top pole
    function surface(f, nu, nv) {
      var P = [], N = [], i, j;
      for (j = 0; j <= nv; j++) { P[j] = []; for (i = 0; i <= nu; i++) P[j][i] = f(i / nu, j / nv); }
      var e = 1e-3;
      for (j = 0; j <= nv; j++) {
        N[j] = [];
        for (i = 0; i <= nu; i++) {
          var u = i / nu, v = Math.min(1 - e, Math.max(e, j / nv));
          var a = f(u + e, v), b = f(u - e, v), c = f(u, v + e), d = f(u, v - e);
          var tu = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], tv = [c[0] - d[0], c[1] - d[1], c[2] - d[2]];
          var n = [tu[1] * tv[2] - tu[2] * tv[1], tu[2] * tv[0] - tu[0] * tv[2], tu[0] * tv[1] - tu[1] * tv[0]];
          var l = Math.hypot(n[0], n[1], n[2]);
          var p = P[j][i];
          if (l < 1e-9) n = [0, j === 0 ? -1 : 1, 0]; else n = [n[0] / l, n[1] / l, n[2] / l];
          if (n[0] * p[0] + n[1] * p[1] + n[2] * p[2] < 0) n = [-n[0], -n[1], -n[2]];
          N[j][i] = n;
        }
      }
      var out = [];
      function push(j, i) { var p = P[j][i], n = N[j][i]; out.push(p[0], p[1], p[2], n[0], n[1], n[2], i / nu, j / nv); }
      function tri(a, b, c) {
        var pa = P[a[0]][a[1]], pb = P[b[0]][b[1]], pc = P[c[0]][c[1]];
        var ux = pb[0] - pa[0], uy = pb[1] - pa[1], uz = pb[2] - pa[2], wx = pc[0] - pa[0], wy = pc[1] - pa[1], wz = pc[2] - pa[2];
        var fx = uy * wz - uz * wy, fy = uz * wx - ux * wz, fz = ux * wy - uy * wx;
        if (Math.hypot(fx, fy, fz) < 1e-10) return;
        var na = N[a[0]][a[1]], nb = N[b[0]][b[1]], nc = N[c[0]][c[1]];
        var s = fx * (na[0] + nb[0] + nc[0]) + fy * (na[1] + nb[1] + nc[1]) + fz * (na[2] + nb[2] + nc[2]);
        if (s < 0) { var t = b; b = c; c = t; }
        push(a[0], a[1]); push(b[0], b[1]); push(c[0], c[1]);
      }
      for (j = 0; j < nv; j++) for (i = 0; i < nu; i++) { tri([j, i], [j, i + 1], [j + 1, i + 1]); tri([j, i], [j + 1, i + 1], [j + 1, i]); }
      return new Float32Array(out);
    }
    function sp(c, e) { return (c < 0 ? -1 : 1) * Math.pow(Math.abs(c), e); }
    // superellipsoid: e = 1 sphere, e -> 0 cube with rounded edges
    function superEllipsoid(e, nu, nv) {
      return surface(function (u, v) {
        var th = u * Math.PI * 2, ph = v * Math.PI - Math.PI / 2;
        return [sp(Math.cos(ph), e) * sp(Math.cos(th), e), sp(Math.sin(ph), e), sp(Math.cos(ph), e) * sp(Math.sin(th), e)];
      }, nu, nv);
    }
    function lump(seed, amt) {
      return surface(function (u, v) {
        var th = u * Math.PI * 2, ph = v * Math.PI - Math.PI / 2;
        var d = [Math.cos(ph) * Math.cos(th), Math.sin(ph), Math.cos(ph) * Math.sin(th)];
        var r = 1 + (vnoise(d[0] * 2.2 + seed, d[1] * 2.2, d[2] * 2.2) - 0.5) * amt + (vnoise(d[0] * 5 + seed, d[1] * 5, d[2] * 5) - 0.5) * amt * 0.4;
        return [d[0] * r, d[1] * r, d[2] * r];
      }, 14, 10);
    }
    // capped cylinder along y from -1 to 1, radius 1
    function cylinder(seg, r1) {
      var out = [], top = r1 === undefined ? 1 : r1;
      for (var i = 0; i < seg; i++) {
        var a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
        var c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
        var slope = (1 - top) / 2, nl = Math.hypot(1, slope);
        var n0 = [c0 / nl, slope / nl, s0 / nl], n1 = [c1 / nl, slope / nl, s1 / nl];
        var u0 = i / seg, u1 = (i + 1) / seg;
        // side (CCW from outside)
        out.push(c0, -1, s0, n0[0], n0[1], n0[2], u0, 0, c1 * top, 1, s1 * top, n1[0], n1[1], n1[2], u1, 1, c1, -1, s1, n1[0], n1[1], n1[2], u1, 0);
        out.push(c0, -1, s0, n0[0], n0[1], n0[2], u0, 0, c0 * top, 1, s0 * top, n0[0], n0[1], n0[2], u0, 1, c1 * top, 1, s1 * top, n1[0], n1[1], n1[2], u1, 1);
        // caps
        out.push(0, 1, 0, 0, 1, 0, 0.5, 0.5, c1 * top, 1, s1 * top, 0, 1, 0, 0.5 + c1 * 0.5, 0.5 + s1 * 0.5, c0 * top, 1, s0 * top, 0, 1, 0, 0.5 + c0 * 0.5, 0.5 + s0 * 0.5);
        out.push(0, -1, 0, 0, -1, 0, 0.5, 0.5, c0, -1, s0, 0, -1, 0, 0.5 + c0 * 0.5, 0.5 + s0 * 0.5, c1, -1, s1, 0, -1, 0, 0.5 + c1 * 0.5, 0.5 + s1 * 0.5);
      }
      // make winding consistent with normals
      for (var k = 0; k < out.length; k += 24) {
        var ax = out[k], ay = out[k + 1], az = out[k + 2], bx = out[k + 8], by = out[k + 9], bz = out[k + 10], cx = out[k + 16], cy = out[k + 17], cz = out[k + 18];
        var fx = (by - ay) * (cz - az) - (bz - az) * (cy - ay), fy = (bz - az) * (cx - ax) - (bx - ax) * (cz - az), fz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
        if (fx * out[k + 3] + fy * out[k + 4] + fz * out[k + 5] < 0) {
          for (var q = 0; q < 8; q++) { var t = out[k + 8 + q]; out[k + 8 + q] = out[k + 16 + q]; out[k + 16 + q] = t; }
        }
      }
      return new Float32Array(out);
    }
    return {
      noise: vnoise,
      SPHERE: superEllipsoid(1, 18, 12),
      RBOX: superEllipsoid(0.22, 16, 12),
      SOFTBOX: superEllipsoid(0.45, 16, 12),
      CYL: cylinder(14),
      CONE: cylinder(14, 0.55),
      LUMPS: [lump(1.3, 0.55), lump(7.7, 0.6), lump(13.1, 0.5)]
    };
  })();

  // Soft glow / shadow sprites for the 2026 style. vertex: pos(3) corner(2) colour(4)
  var FXU = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  function FxBatch(cap) { this.cap = cap || 512; this.data = new Float32Array(this.cap * 9); this.n = 0; this.buf = null; this.dirty = true; }
  FxBatch.prototype.reset = function () { this.n = 0; this.dirty = true; };
  FxBatch.prototype.quad4 = function (p, col) {
    if (this.n + 6 > this.cap) { while (this.cap < this.n + 6) this.cap *= 2; var nd = new Float32Array(this.cap * 9); nd.set(this.data); this.data = nd; }
    var d = this.data;
    for (var j = 0; j < 6; j++) {
      var k = QIDX[j], i = this.n * 9;
      d[i] = p[k][0]; d[i + 1] = p[k][1]; d[i + 2] = p[k][2]; d[i + 3] = FXU[k][0]; d[i + 4] = FXU[k][1];
      d[i + 5] = col[0]; d[i + 6] = col[1]; d[i + 7] = col[2]; d[i + 8] = col[3];
      this.n++;
    }
  };
  // camera-facing sprite; R and U are the camera's right/up vectors
  FxBatch.prototype.sprite = function (x, y, z, s, col, R, U) {
    var p = [];
    for (var k = 0; k < 4; k++) {
      var a = FXU[k][0] * s, b = FXU[k][1] * s;
      p.push([x + R[0] * a + U[0] * b, y + R[1] * a + U[1] * b, z + R[2] * a + U[2] * b]);
    }
    this.quad4(p, col);
  };
  // flat sprite lying on a floor
  FxBatch.prototype.flat = function (x, y, z, sx, sz, col) {
    this.quad4([[x - sx, y, z + sz], [x + sx, y, z + sz], [x + sx, y, z - sz], [x - sx, y, z - sz]], col);
  };

  // ---------------------------------------------------------------- shaders
  // 1983: flat, quantised per-face shade, stepped fog to black, ordered-dither see-through
  var VS_CLASSIC = [
    'attribute vec3 aPos; attribute vec2 aUV; attribute vec4 aCol; attribute vec3 aNrm;',
    'uniform mat4 uVP; varying vec2 vUV; varying vec4 vCol; varying float vDepth;',
    'void main(){ vec4 p = uVP * vec4(aPos,1.0); gl_Position = p; vUV = aUV; vDepth = p.w;',
    '  float d = dot(aNrm, normalize(vec3(-0.45, 0.8, 0.6)));',
    '  float s = 0.38 + 0.62 * max(0.0, d); if (aNrm.y > 0.9) s = max(s, 0.98);',
    '  s = floor(s * 6.0 + 0.5) / 6.0;',
    '  vCol = vec4(aCol.rgb * s, aCol.a); }'
  ].join('\n');
  var FS_CLASSIC = [
    'precision mediump float;',
    'uniform sampler2D uTex; uniform vec2 uFog; uniform float uBright;',
    'varying vec2 vUV; varying vec4 vCol; varying float vDepth;',
    'float b2(vec2 a){ a = mod(floor(a), 2.0); return mod(a.x * 2.0 + a.y * 3.0, 4.0); }',
    'float bayer(vec2 p){ return (4.0 * b2(p) + b2(floor(p / 2.0))) / 16.0; }',
    'void main(){',
    '  if (vCol.a < 0.999 && vCol.a <= bayer(gl_FragCoord.xy) + 0.03) discard;',
    '  vec4 t = texture2D(uTex, vUV);',
    '  vec3 c = t.rgb * vCol.rgb * uBright;',
    '  float f = clamp((vDepth - uFog.x) / (uFog.y - uFog.x), 0.0, 1.0);',
    '  f = floor(f * 4.0) / 4.0;',
    '  c *= (1.0 - f);',
    '  gl_FragColor = vec4(c, 1.0);',
    '}'
  ].join('\n');

  // 2026: per-pixel hemisphere + sun + point lights, specular, rim, emissive -> bloom mask in alpha
  var VS_MODERN = [
    'attribute vec3 aPos; attribute vec2 aUV; attribute vec4 aCol; attribute vec3 aNrm;',
    'uniform mat4 uVP; varying vec2 vUV; varying vec4 vCol; varying vec3 vPos; varying vec3 vN;',
    'void main(){ gl_Position = uVP * vec4(aPos,1.0); vUV = aUV; vCol = aCol; vPos = aPos; vN = aNrm; }'
  ].join('\n');
  var FS_MODERN = [
    'precision mediump float;',
    'uniform sampler2D uTex; uniform sampler2D uEmi;',
    'uniform vec3 uEye; uniform vec2 uFog; uniform float uBright; uniform float uTime; uniform vec3 uFogCol;',
    'uniform vec3 uLP[4]; uniform vec3 uLC[4];',
    'varying vec2 vUV; varying vec4 vCol; varying vec3 vPos; varying vec3 vN;',
    'void main(){',
    '  vec3 alb = texture2D(uTex, vUV).rgb * vCol.rgb;',
    '  vec3 emi = texture2D(uEmi, vUV).rgb * vCol.rgb;',
    '  vec3 N = normalize(vN); vec3 V = normalize(uEye - vPos);',
    '  float dist = length(uEye - vPos);',
    '  if (vCol.a < 0.999) {',
    // x-ray hologram for blocks between the camera and the runner: glowing edges + drifting scanlines
    '    vec2 l = fract(vUV * 8.0); float e = min(min(l.x, 1.0 - l.x), min(l.y, 1.0 - l.y));',
    '    float scan = step(mod(gl_FragCoord.y + uTime * 24.0, 4.0), 1.0);',
    '    if (e > 0.07 && scan < 0.5) discard;',
    '    vec3 hc = mix(vec3(0.25, 0.85, 1.0), alb, 0.35);',
    '    float k = e <= 0.07 ? 0.9 : 0.14;',
    '    gl_FragColor = vec4(hc * k * uBright, e <= 0.07 ? 0.5 : 0.0); return;',
    '  }',
    '  vec3 sun = normalize(vec3(-0.42, 0.82, 0.55));',
    '  vec3 amb = mix(vec3(0.10, 0.07, 0.09), vec3(0.24, 0.30, 0.48), N.y * 0.5 + 0.5);',
    '  float nd = max(dot(N, sun), 0.0);',
    '  vec3 lit = amb + vec3(1.0, 0.95, 0.88) * nd * 0.85;',
    '  float gl = dot(alb, vec3(0.3, 0.5, 0.2));',
    '  float shin = 0.12 + 0.9 * gl * gl;',
    '  vec3 spec = vec3(1.0, 0.97, 0.9) * pow(max(dot(N, normalize(sun + V)), 0.0), 48.0) * shin;',
    '  for (int i = 0; i < 4; i++) {',
    '    vec3 L = uLP[i] - vPos; float d2 = dot(L, L); L *= inversesqrt(d2);',
    '    float att = 1.0 / (1.0 + d2 * 0.55);',
    '    lit += uLC[i] * max(dot(N, L), 0.0) * att;',
    '    spec += uLC[i] * pow(max(dot(N, normalize(L + V)), 0.0), 32.0) * att * shin;',
    '  }',
    '  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0);',
    '  vec3 c = alb * lit + spec + emi * 1.6 + rim * vec3(0.20, 0.35, 0.65) * 0.35;',
    '  float bloom = clamp(dot(emi, vec3(0.5)) * 1.4 + max(dot(spec, vec3(0.33)) - 0.35, 0.0), 0.0, 1.0);',
    '  float f = smoothstep(uFog.x, uFog.y, dist);',
    '  c = mix(c * uBright, uFogCol * uBright, f);',
    '  gl_FragColor = vec4(c, bloom * (1.0 - f) * uBright);',
    '}'
  ].join('\n');

  // 2026 (mine): procedural materials picked by tile id, bump-mapped rock, wood grain, metals,
  // eight point lights plus the miner's headlamp spotlight, warm dusty fog
  var FS_MINE = [
    '#ifdef GL_FRAGMENT_PRECISION_HIGH',
    'precision highp float;',
    '#else',
    'precision mediump float;',
    '#endif',
    'uniform vec3 uEye; uniform vec2 uFog; uniform float uBright; uniform float uTime; uniform vec3 uFogCol;',
    'uniform vec3 uLP[8]; uniform vec3 uLC[8]; uniform vec3 uSP; uniform vec3 uSD; uniform vec3 uSC;',
    'varying vec2 vUV; varying vec4 vCol; varying vec3 vPos; varying vec3 vN;',
    'float hash(vec3 p){ p = fract(p * 0.3183099 + vec3(0.11, 0.17, 0.13)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }',
    'float noise(vec3 x){ vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);',
    '  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),',
    '             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }',
    'float fbm(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; } return s; }',
    'float fbm3(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 3; i++) { s += a * noise(p); p = p * 2.07 + vec3(4.1, 1.3, 7.7); a *= 0.5; } return s; }',
    'bool is(float id, float k){ return abs(id - k) < 0.5; }',
    'void main(){',
    '  float id = floor(vUV.x * 8.0) + 8.0 * floor(vUV.y * 8.0);',
    '  vec2 l = fract(vUV * 8.0);',
    '  vec3 p = vPos; vec3 N = normalize(vN); vec3 V = normalize(uEye - p);',
    '  float dist = length(uEye - p);',
    '  if (vCol.a < 0.999) {',
    '    float e = min(min(l.x, 1.0 - l.x), min(l.y, 1.0 - l.y));',
    '    float scan = step(mod(gl_FragCoord.x + gl_FragCoord.y, 3.0), 0.5);',
    '    if (e > 0.06 && scan < 0.5) discard;',
    '    gl_FragColor = vec4(vec3(1.0, 0.62, 0.28) * (e <= 0.06 ? 0.85 : 0.12) * uBright, e <= 0.06 ? 0.45 : 0.0); return;',
    '  }',
    '  vec3 alb = vec3(0.7); float rough = 0.6; float metal = 0.0; vec3 emi = vec3(0.0); float bump = 0.0; float bs = 4.0; float wrap = 0.0;',
    '  if (id < 0.5) { alb = vec3(0.8); }',
    '  else if (id < 2.5 || is(id, 14.0) || is(id, 18.0)) {',  // diggable earth & sandstone
    '    float n = fbm(p * vec3(1.6, 5.0, 1.6));',
    '    float strata = sin(p.y * 6.5 + n * 5.0) * 0.5 + 0.5;',
    '    alb = mix(vec3(0.46, 0.17, 0.07), vec3(0.78, 0.38, 0.16), strata);',
    '    alb = mix(alb, vec3(0.88, 0.58, 0.30), smoothstep(0.6, 0.85, noise(p * 7.0)) * 0.55);',
    '    float peb = smoothstep(0.74, 0.8, noise(p * 13.0 + 3.0)); alb = mix(alb, vec3(0.55, 0.50, 0.45), peb * 0.75);',
    '    if (N.y > 0.6) alb = mix(alb, vec3(0.42, 0.26, 0.15), 0.45);',
    '    float e = min(min(l.x, 1.0 - l.x), min(l.y, 1.0 - l.y)) + (noise(p * 18.0) - 0.5) * 0.035;',
    '    alb *= 1.0 - (1.0 - smoothstep(0.015, 0.07, e)) * 0.7;',
    '    bump = 1.0; bs = 4.5; rough = 0.85;',
    '  }',
    '  else if (is(id, 3.0) || is(id, 4.0) || is(id, 12.0)) {',  // granite bedrock, iron-plated corners
    '    float n = fbm(p * 2.6);',
    '    alb = mix(vec3(0.22, 0.23, 0.26), vec3(0.45, 0.46, 0.50), n);',
    '    float sp = step(0.9, noise(p * 37.0)); alb += sp * 0.18; rough = 0.55 - sp * 0.35;',
    '    bump = 0.8; bs = 3.5;',
    '    if (!is(id, 12.0)) {',
    '      vec2 c = abs(l - 0.5);',
    '      vec2 bc = l - 0.5; vec2 cc = sign(bc) * 0.39;',
    '      if (length(bc - cc) < 0.05) { alb = vec3(0.62, 0.62, 0.66); metal = 0.5; rough = 0.25; bump = 0.0; }',
    '      else if (length(bc - cc) < 0.07) alb *= 0.55;',
    '      float e2 = min(min(l.x, 1.0 - l.x), min(l.y, 1.0 - l.y)); alb *= 0.65 + 0.35 * smoothstep(0.0, 0.05, e2);',
    '    } else alb *= 0.7;',
    '  }',
    '  else if (is(id, 20.0) || is(id, 33.0)) {',  // cave wall with gold veins
    '    float n = fbm(p * 1.3);',
    '    alb = mix(vec3(0.09, 0.07, 0.06), vec3(0.26, 0.21, 0.17), n);',
    '    float v = abs(noise(p * vec3(1.2, 2.6, 1.2)) - 0.5);',
    '    float vein = (1.0 - smoothstep(0.006, 0.016, v)) * smoothstep(0.66, 0.78, noise(p * 0.33 + 11.0));',
    '    alb = mix(alb, vec3(0.95, 0.70, 0.25), vein); metal = vein; rough = mix(0.9, 0.3, vein);',
    '    emi = vec3(0.16, 0.08, 0.015) * vein * (0.6 + 0.4 * sin(uTime * 1.3 + p.x * 3.0));',
    '    bump = 1.3; bs = 2.2;',
    '  }',
    '  else if (is(id, 30.0) || is(id, 31.0)) {',  // timber, grain follows the beam
    '    vec3 q = is(id, 30.0) ? p.xzy : p.yzx;',
    '    float g = sin((q.x + q.y) * 55.0 + noise(vec3(q.x * 9.0, q.y * 9.0, q.z * 1.2)) * 7.0);',
    '    alb = mix(vec3(0.24, 0.14, 0.07), vec3(0.45, 0.29, 0.15), g * 0.5 + 0.5) * (0.8 + 0.3 * noise(q * vec3(3.0, 3.0, 0.6)));',
    '    rough = 0.75; bump = 0.3; bs = 12.0;',
    '  }',
    '  else if (is(id, 37.0)) {',  // carried wood (pickaxe handle): local grain
    '    alb = mix(vec3(0.30, 0.18, 0.09), vec3(0.50, 0.32, 0.17), sin(l.x * 40.0 + sin(l.y * 9.0) * 2.0) * 0.5 + 0.5); rough = 0.6;',
    '  }',
    '  else if (is(id, 32.0) || is(id, 6.0)) {',  // iron with rust
    '    float r = smoothstep(0.45, 0.75, fbm3(p * 7.0));',
    '    alb = mix(vec3(0.30, 0.30, 0.32), vec3(0.40, 0.19, 0.09), r); metal = 1.0 - r * 0.8; rough = mix(0.3, 0.85, r);',
    '  }',
    '  else if (is(id, 7.0) || is(id, 15.0)) {',  // native gold
    '    alb = vec3(1.0, 0.74, 0.26); metal = 1.0; rough = 0.22; emi = vec3(0.16, 0.09, 0.01); bump = 0.4; bs = 9.0;',
    '  }',
    '  else if (is(id, 13.0) || is(id, 35.0)) {',  // lantern glass / exit light
    '    alb = vec3(1.0, 0.8, 0.5); emi = vec3(1.0, 0.62, 0.28) * (is(id, 13.0) ? 2.2 : 1.5) * (0.92 + 0.08 * sin(uTime * 17.0 + p.x * 5.0));',
    '  }',
    '  else if (is(id, 19.0)) { alb = vCol.rgb; emi = vCol.rgb * 1.5; }',
    '  else if (is(id, 23.0)) { alb = vec3(0.84, 0.58, 0.43); rough = 0.55; wrap = 0.5; }',  // skin
    '  else if (is(id, 24.0)) { alb = vec3(0.16, 0.25, 0.40) * (0.92 + 0.16 * sin(l.x * 160.0) * sin(l.y * 160.0)); rough = 0.85; }',  // denim
    '  else if (is(id, 25.0)) { float a = step(0.5, fract(l.x * 5.0)), b = step(0.5, fract(l.y * 5.0));',  // flannel check
    '    alb = mix(vec3(0.62, 0.10, 0.07), vec3(0.16, 0.04, 0.04), (a + b) * 0.5) + (a * b) * vec3(0.05); rough = 0.9; }',
    '  else if (is(id, 26.0)) { alb = vec3(0.30, 0.18, 0.10); rough = 0.55; }',  // leather
    '  else if (is(id, 27.0)) { alb = vec3(0.95, 0.66, 0.06); rough = 0.22; }',  // hard hat
    '  else if (is(id, 28.0)) { alb = vec3(0.30, 0.33, 0.38) * (1.0 - 0.5 * step(fract(l.y * 3.0), 0.05)); metal = 0.55; rough = 0.32; }',  // robot paint
    '  else if (is(id, 29.0)) { alb = vec3(0.78, 0.80, 0.84); metal = 1.0; rough = 0.14; }',  // chrome
    '  else if (is(id, 34.0)) { alb = vec3(0.035); rough = 0.45; }',
    '  else if (is(id, 36.0)) { float s = step(0.5, fract((l.x + l.y) * 4.0)); alb = mix(vec3(0.05), vec3(0.95, 0.66, 0.05), s); rough = 0.4; }',
    '  else { alb = vec3(0.6); }',
    '  if (!is(id, 19.0)) alb *= vCol.rgb;',
    '  if (bump > 0.0) {',
    '    vec3 q = p * bs; float e = 0.015; float h0 = fbm3(q);',
    '    vec3 g = vec3(fbm3(q + vec3(e * bs, 0.0, 0.0)) - h0, fbm3(q + vec3(0.0, e * bs, 0.0)) - h0, fbm3(q + vec3(0.0, 0.0, e * bs)) - h0) / e;',
    '    N = normalize(N - bump * 0.05 * (g - dot(g, N) * N));',
    '  }',
    '  vec3 diff = alb * (1.0 - metal); vec3 F0 = mix(vec3(0.04), alb, metal);',
    '  float shin = exp2(11.0 * (1.0 - rough) + 1.0); float sn = (shin + 8.0) / 25.0;',
    '  vec3 col = diff * mix(vec3(0.07, 0.055, 0.045), vec3(0.13, 0.13, 0.15), N.y * 0.5 + 0.5);',
    '  { vec3 L = normalize(vec3(-0.35, 0.65, 0.68)); vec3 H = normalize(L + V);',
    '    col += (diff * max(dot(N, L), 0.0) + F0 * pow(max(dot(N, H), 0.0), shin) * sn * 0.5) * vec3(0.42, 0.38, 0.33); }',
    '  for (int i = 0; i < 8; i++) {',
    '    vec3 L = uLP[i] - p; float d2 = dot(L, L); L *= inversesqrt(d2);',
    '    float att = 1.0 / (1.0 + d2 * 0.14);',
    '    float ndl = max((dot(N, L) + wrap) / (1.0 + wrap), 0.0);',
    '    vec3 H = normalize(L + V);',
    '    col += (diff * ndl + F0 * pow(max(dot(N, H), 0.0), shin) * sn * step(0.0, dot(N, L))) * uLC[i] * att;',
    '  }',
    '  { vec3 L = uSP - p; float d = length(L); L /= d;',
    '    float cone = smoothstep(0.80, 0.97, dot(-L, uSD)); float att = cone / (1.0 + d * d * 0.06);',
    '    float ndl = max((dot(N, L) + wrap) / (1.0 + wrap), 0.0); vec3 H = normalize(L + V);',
    '    col += (diff * ndl + F0 * pow(max(dot(N, H), 0.0), shin) * sn * step(0.0, dot(N, L))) * uSC * att; }',
    '  vec3 R = reflect(-V, N);',
    '  col += F0 * mix(vec3(0.02, 0.015, 0.012), vec3(0.32, 0.22, 0.12), clamp(R.y * 0.5 + 0.5, 0.0, 1.0)) * (1.0 - rough) * 0.9;',
    '  col += emi;',
    '  float bloom = clamp(dot(emi, vec3(0.6)) + max(dot(col - emi, vec3(0.33)) - 0.8, 0.0), 0.0, 1.0);',
    '  float f = smoothstep(uFog.x, uFog.y, dist);',
    '  col = mix(col * uBright, uFogCol * uBright, f);',
    '  gl_FragColor = vec4(col, bloom * (1.0 - f) * uBright);',
    '}'
  ].join('\n');

  // fullscreen-triangle vertex shader shared by the sky and post passes
  var VS_FULL = 'attribute vec2 aPos; varying vec2 vUV; void main(){ vUV = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }';
  // star field + nebula sky, looked up by view direction so it turns with the camera
  var FS_BG = [
    'precision mediump float;',
    'uniform mat4 uInv; uniform float uTime; uniform float uBright; uniform vec3 uFogCol; varying vec2 vUV;',
    'float h(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }',
    'float n3(vec3 x){ vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);',
    '  return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y),',
    '             mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }',
    'void main(){',
    '  vec4 a = uInv * vec4(vUV * 2.0 - 1.0, -1.0, 1.0); vec4 b = uInv * vec4(vUV * 2.0 - 1.0, 1.0, 1.0);',
    '  vec3 d = normalize(b.xyz / b.w - a.xyz / a.w);',
    '  float y = d.y;',
    '  vec3 c = mix(uFogCol * 1.4, vec3(0.012, 0.016, 0.04), smoothstep(-0.1, 0.6, y));',
    '  c = mix(c, vec3(0.02, 0.01, 0.02), smoothstep(-0.05, -0.6, y));',
    '  float neb = n3(d * 3.0) * 0.6 + n3(d * 7.0) * 0.4;',
    '  c += vec3(0.20, 0.05, 0.28) * pow(neb, 3.0) * 0.55 + vec3(0.02, 0.10, 0.20) * pow(n3(d * 2.0 + 4.0), 2.0) * 0.6;',
    '  vec3 g = d * 220.0; vec3 cell = floor(g); float s = h(cell);',
    '  float star = step(0.985, s) * smoothstep(0.5, 0.0, length(fract(g) - 0.5));',
    '  star *= 0.6 + 0.4 * sin(uTime * (1.0 + s * 4.0) + s * 40.0);',
    '  c += vec3(0.85, 0.9, 1.0) * star * smoothstep(-0.2, 0.2, y);',
    '  gl_FragColor = vec4(c * uBright, star * 0.6 * uBright);',
    '}'
  ].join('\n');
  var VS_FX = [
    'attribute vec3 aPos; attribute vec2 aUV; attribute vec4 aCol; uniform mat4 uVP;',
    'varying vec2 vUV; varying vec4 vCol; void main(){ gl_Position = uVP * vec4(aPos, 1.0); vUV = aUV; vCol = aCol; }'
  ].join('\n');
  var FS_FX = [
    'precision mediump float; uniform float uBright; varying vec2 vUV; varying vec4 vCol;',
    'void main(){ float r = length(vUV); float a = clamp(1.0 - r, 0.0, 1.0); a = a * a * vCol.a;',
    '  gl_FragColor = vec4(vCol.rgb * a * uBright, a); }'
  ].join('\n');
  // bright pass: the emissive mask in alpha (plus very bright pixels) drives the glow
  var FS_BRIGHT = [
    'precision mediump float; uniform sampler2D uSrc; uniform vec2 uPx; varying vec2 vUV;',
    'vec3 s(vec2 o){ vec4 t = texture2D(uSrc, vUV + o * uPx); float l = dot(t.rgb, vec3(0.3, 0.55, 0.15));',
    '  return t.rgb * (t.a + max(l - 0.82, 0.0) * 1.5); }',
    'void main(){ gl_FragColor = vec4((s(vec2(-1.0,-1.0)) + s(vec2(1.0,-1.0)) + s(vec2(-1.0,1.0)) + s(vec2(1.0,1.0))) * 0.25, 1.0); }'
  ].join('\n');
  var FS_BLUR = [
    'precision mediump float; uniform sampler2D uSrc; uniform vec2 uDir; varying vec2 vUV;',
    'void main(){ vec3 c = texture2D(uSrc, vUV).rgb * 0.227;',
    '  c += (texture2D(uSrc, vUV + uDir * 1.385).rgb + texture2D(uSrc, vUV - uDir * 1.385).rgb) * 0.316;',
    '  c += (texture2D(uSrc, vUV + uDir * 3.231).rgb + texture2D(uSrc, vUV - uDir * 3.231).rgb) * 0.070;',
    '  gl_FragColor = vec4(c, 1.0); }'
  ].join('\n');
  // composite: FXAA-style edge smoothing, bloom, filmic curve, colour grade, vignette, dither
  var FS_COMP = [
    'precision mediump float; uniform sampler2D uScene; uniform sampler2D uBloom; uniform sampler2D uBloom2;',
    'uniform vec2 uPx; uniform float uTime; uniform float uMode; varying vec2 vUV;',
    'float lu(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }',
    'vec3 fxaa(){',
    '  vec3 cM = texture2D(uScene, vUV).rgb;',
    '  vec3 cNW = texture2D(uScene, vUV + vec2(-1.0,-1.0) * uPx).rgb; vec3 cNE = texture2D(uScene, vUV + vec2(1.0,-1.0) * uPx).rgb;',
    '  vec3 cSW = texture2D(uScene, vUV + vec2(-1.0,1.0) * uPx).rgb; vec3 cSE = texture2D(uScene, vUV + vec2(1.0,1.0) * uPx).rgb;',
    '  float lNW = lu(cNW), lNE = lu(cNE), lSW = lu(cSW), lSE = lu(cSE), lM = lu(cM);',
    '  float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE))); float lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));',
    '  if (lMax - lMin < max(0.04, lMax * 0.12)) return cM;',
    '  vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), ((lNW + lSW) - (lNE + lSE)));',
    '  float red = max((lNW + lNE + lSW + lSE) * 0.03125, 0.0078);',
    '  float rmin = 1.0 / (min(abs(dir.x), abs(dir.y)) + red);',
    '  dir = clamp(dir * rmin, vec2(-8.0), vec2(8.0)) * uPx;',
    '  vec3 A = 0.5 * (texture2D(uScene, vUV + dir * (1.0/3.0 - 0.5)).rgb + texture2D(uScene, vUV + dir * (2.0/3.0 - 0.5)).rgb);',
    '  vec3 B = A * 0.5 + 0.25 * (texture2D(uScene, vUV - dir * 0.5).rgb + texture2D(uScene, vUV + dir * 0.5).rgb);',
    '  float lB = lu(B); return (lB < lMin || lB > lMax) ? A : B; }',
    'void main(){',
    '  vec3 c = fxaa();',
    '  vec2 q = vUV - 0.5;',
    '  float gr = fract(sin(dot(gl_FragCoord.xy + uTime, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;',
    '  if (uMode < 0.5) {',
    '    c += texture2D(uBloom, vUV).rgb * 1.25 + texture2D(uBloom2, vUV).rgb * 0.9;',
    '    c = c * 1.08; c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);',
    '    float l = lu(c); c = mix(c, c * vec3(0.92, 1.0, 1.12), smoothstep(0.5, 0.0, l) * 0.5); c = mix(vec3(l), c, 1.12);',
    '    c *= 1.0 - dot(q, q) * 0.75;',
    '    c += gr / 255.0;',
    '  } else {',
    // cinematic mine grade: exposure, ACES, warm highlights / cool shadows, heavier vignette, film grain
    '    c += texture2D(uBloom, vUV).rgb * 0.9 + texture2D(uBloom2, vUV).rgb * 1.1;',
    '    c *= 1.35; c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);',
    '    float l = lu(c);',
    '    c = mix(c * vec3(0.90, 0.98, 1.10), c * vec3(1.06, 0.99, 0.90), smoothstep(0.05, 0.6, l));',
    '    c = mix(vec3(l), c, 1.08);',
    '    c *= 1.0 - pow(dot(q, q) * 1.6, 1.4);',
    '    c += gr * 0.022 * (1.0 - l * 0.6);',
    '  }',
    '  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);',
    '}'
  ].join('\n');

  // ---------------------------------------------------------------- GL
  function Renderer(canvas) {
    var gl = canvas.getContext('webgl', { antialias: false, alpha: false, depth: true, preserveDrawingBuffer: false }) ||
             canvas.getContext('experimental-webgl', { antialias: false, alpha: false });
    if (!gl) throw new Error('WebGL not available');
    this.gl = gl; this.canvas = canvas;
    function sh(type, src) {
      var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    }
    function prog(vs, fs, attrs, unis) {
      var p = gl.createProgram();
      gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      var o = { p: p, a: {}, u: {} };
      attrs.forEach(function (n) { o.a[n] = gl.getAttribLocation(p, n); });
      unis.forEach(function (n) { o.u[n] = gl.getUniformLocation(p, n); });
      return o;
    }
    var MESH_A = ['aPos', 'aUV', 'aCol', 'aNrm'];
    this.pClassic = prog(VS_CLASSIC, FS_CLASSIC, MESH_A, ['uVP', 'uFog', 'uTex', 'uBright']);
    this.modernOK = true;
    try {
      this.pModern = prog(VS_MODERN, FS_MODERN, MESH_A, ['uVP', 'uFog', 'uTex', 'uEmi', 'uBright', 'uEye', 'uTime', 'uFogCol', 'uLP', 'uLC']);
      this.pBg = prog(VS_FULL, FS_BG, ['aPos'], ['uInv', 'uTime', 'uBright', 'uFogCol']);
      this.pFx = prog(VS_FX, FS_FX, ['aPos', 'aUV', 'aCol'], ['uVP', 'uBright']);
      this.pBright = prog(VS_FULL, FS_BRIGHT, ['aPos'], ['uSrc', 'uPx']);
      this.pBlur = prog(VS_FULL, FS_BLUR, ['aPos'], ['uSrc', 'uDir']);
      this.pComp = prog(VS_FULL, FS_COMP, ['aPos'], ['uScene', 'uBloom', 'uBloom2', 'uPx', 'uTime', 'uMode']);
      this.pMine = prog(VS_MODERN, FS_MINE, MESH_A, ['uVP', 'uFog', 'uBright', 'uEye', 'uTime', 'uFogCol', 'uLP', 'uLC', 'uSP', 'uSD', 'uSC']);
    } catch (e) { this.modernOK = false; if (root.console) console.warn('2026 style unavailable:', e); }

    function texFrom(img, smooth) {
      var t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      if (smooth) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); }
      else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, smooth ? gl.LINEAR : gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    }
    this.tex = texFrom(Tex.build(), false);
    this._texFrom = texFrom;
    this.texM = null; this.texE = null; // built on first use of the 2026 style

    this.tri = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.tri);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.frontFace(gl.CCW);
    this.fog = [14, 40];
    this.bright = 1;
    this.modern = false;
    this.fb = null;
    this.lights = [];
    this.eye = [0, 0, 10];
    this.time = 0;
    this.fogCol = [0.035, 0.05, 0.10];
    this.mine = false;
    this.spot = null;
    this.mineFog = [0.022, 0.016, 0.013];
  }

  // mode: 'classic' (1983), 'y2k' or 'mine' (2026). Returns the mode actually in use.
  Renderer.prototype.setMode = function (mode) {
    var on = this.setModern(mode !== 'classic');
    this.mine = on && mode === 'mine';
    return !on ? 'classic' : this.mine ? 'mine' : 'y2k';
  };
  Renderer.prototype.setModern = function (on) {
    on = !!on && this.modernOK;
    if (on && !this.texM) {
      try {
        var m = Tex.buildModern();
        this.texM = this._texFrom(m.albedo, true);
        this.texE = this._texFrom(m.emissive, true);
        this._targets();
      } catch (e) { this.modernOK = false; on = false; if (root.console) console.warn('2026 style unavailable:', e); }
    }
    this.modern = on;
    return on;
  };

  function makeTarget(gl, w, h, depth) {
    var t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    var f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    var rb = null;
    if (depth) {
      rb = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
    }
    var ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (!ok) throw new Error('framebuffer incomplete');
    return { t: t, f: f, rb: rb, w: w, h: h };
  }
  function freeTarget(gl, o) { if (!o) return; gl.deleteTexture(o.t); gl.deleteFramebuffer(o.f); if (o.rb) gl.deleteRenderbuffer(o.rb); }

  Renderer.prototype._targets = function () {
    var gl = this.gl, w = this.canvas.width, h = this.canvas.height;
    if (this.fb && this.fb.w === w && this.fb.h === h) return;
    [this.fb, this.b1, this.b2, this.b3, this.b4].forEach(function (o) { freeTarget(gl, o); });
    this.fb = makeTarget(gl, w, h, true);
    var qw = Math.max(1, w >> 2), qh = Math.max(1, h >> 2);
    this.b1 = makeTarget(gl, qw, qh); this.b2 = makeTarget(gl, qw, qh);
    var sw = Math.max(1, w >> 4), sh = Math.max(1, h >> 4);
    this.b3 = makeTarget(gl, sw, sh); this.b4 = makeTarget(gl, sw, sh);
  };

  Renderer.prototype.resize = function (w, h) {
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    this.gl.viewport(0, 0, w, h);
    if (this.modern) this._targets();
  };

  Renderer.prototype._full = function (prog) {
    var gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.tri);
    gl.enableVertexAttribArray(prog.a.aPos); gl.vertexAttribPointer(prog.a.aPos, 2, gl.FLOAT, false, 8, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  // keep only the attributes a program uses switched on
  Renderer.prototype._attribs = function (n) {
    var gl = this.gl;
    for (var i = 0; i < 4; i++) { if (i < n) gl.enableVertexAttribArray(i); else gl.disableVertexAttribArray(i); }
  };

  Renderer.prototype.begin = function (vp) {
    var gl = this.gl, P;
    this.vp = vp;
    if (!this.modern) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      P = this.pClassic;
      gl.useProgram(P.p);
      gl.uniformMatrix4fv(P.u.uVP, false, vp);
      gl.uniform2f(P.u.uFog, this.fog[0], this.fog[1]);
      gl.uniform1f(P.u.uBright, this.bright);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.uniform1i(P.u.uTex, 0);
      this.cur = P;
      return;
    }
    this._targets();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb.f);
    gl.viewport(0, 0, this.fb.w, this.fb.h);
    if (this.mine) {
      var fc = this.mineFog;
      gl.clearColor(fc[0] * this.bright, fc[1] * this.bright, fc[2] * this.bright, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      P = this.pMine;
      gl.useProgram(P.p);
      gl.uniformMatrix4fv(P.u.uVP, false, vp);
      gl.uniform2f(P.u.uFog, this.fog[0], this.fog[1] * 1.2);
      gl.uniform1f(P.u.uBright, this.bright);
      gl.uniform1f(P.u.uTime, this.time);
      gl.uniform3fv(P.u.uEye, this.eye);
      gl.uniform3fv(P.u.uFogCol, fc);
      var mp = new Float32Array(24), mc = new Float32Array(24);
      for (var j = 0; j < 8; j++) {
        var ML = this.lights[j];
        if (ML) { mp.set(ML.p, j * 3); mc.set(ML.c, j * 3); } else mp.set([0, -999, 0], j * 3);
      }
      gl.uniform3fv(P.u.uLP, mp); gl.uniform3fv(P.u.uLC, mc);
      var S = this.spot || { p: [0, -999, 0], d: [0, 1, 0], c: [0, 0, 0] };
      gl.uniform3fv(P.u.uSP, S.p); gl.uniform3fv(P.u.uSD, S.d); gl.uniform3fv(P.u.uSC, S.c);
      this.cur = P;
      return;
    }
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    // sky
    var B = this.pBg;
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
    gl.useProgram(B.p); this._attribs(0);
    gl.uniformMatrix4fv(B.u.uInv, false, M4.inv(vp));
    gl.uniform1f(B.u.uTime, this.time); gl.uniform1f(B.u.uBright, this.bright);
    gl.uniform3fv(B.u.uFogCol, this.fogCol);
    this._full(B);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
    // lit geometry
    P = this.pModern;
    gl.useProgram(P.p);
    gl.uniformMatrix4fv(P.u.uVP, false, vp);
    gl.uniform2f(P.u.uFog, this.fog[0] * 0.9, this.fog[1] * 1.1);
    gl.uniform1f(P.u.uBright, this.bright);
    gl.uniform1f(P.u.uTime, this.time);
    gl.uniform3fv(P.u.uEye, this.eye);
    gl.uniform3fv(P.u.uFogCol, this.fogCol);
    var lp = new Float32Array(12), lc = new Float32Array(12);
    for (var i = 0; i < 4; i++) {
      var L = this.lights[i];
      if (L) { lp.set(L.p, i * 3); lc.set(L.c, i * 3); } else lp.set([0, -999, 0], i * 3);
    }
    gl.uniform3fv(P.u.uLP, lp); gl.uniform3fv(P.u.uLC, lc);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.texM); gl.uniform1i(P.u.uTex, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.texE); gl.uniform1i(P.u.uEmi, 1);
    gl.activeTexture(gl.TEXTURE0);
    this.cur = P;
  };

  Renderer.prototype.draw = function (batch) {
    if (!batch.n) return;
    var gl = this.gl, P = this.cur;
    if (!batch.buf) batch.buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, batch.buf);
    if (batch.dirty) { gl.bufferData(gl.ARRAY_BUFFER, batch.data.subarray(0, batch.n * VF), gl.DYNAMIC_DRAW); batch.dirty = false; }
    var S = VF * 4;
    this._attribs(0);
    gl.enableVertexAttribArray(P.a.aPos); gl.vertexAttribPointer(P.a.aPos, 3, gl.FLOAT, false, S, 0);
    gl.enableVertexAttribArray(P.a.aUV); gl.vertexAttribPointer(P.a.aUV, 2, gl.FLOAT, false, S, 12);
    gl.enableVertexAttribArray(P.a.aCol); gl.vertexAttribPointer(P.a.aCol, 4, gl.FLOAT, false, S, 20);
    gl.enableVertexAttribArray(P.a.aNrm); gl.vertexAttribPointer(P.a.aNrm, 3, gl.FLOAT, false, S, 36);
    gl.drawArrays(gl.TRIANGLES, 0, batch.n);
  };

  // soft sprites (2026 only): mode 'add' for glows, 'shade' for contact shadows
  Renderer.prototype.drawFx = function (fx, mode) {
    if (!this.modern || !fx.n) return;
    var gl = this.gl, P = this.pFx;
    gl.useProgram(P.p);
    gl.uniformMatrix4fv(P.u.uVP, false, this.vp);
    gl.uniform1f(P.u.uBright, this.bright);
    if (!fx.buf) fx.buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, fx.buf);
    if (fx.dirty) { gl.bufferData(gl.ARRAY_BUFFER, fx.data.subarray(0, fx.n * 9), gl.DYNAMIC_DRAW); fx.dirty = false; }
    this._attribs(0);
    gl.enableVertexAttribArray(P.a.aPos); gl.vertexAttribPointer(P.a.aPos, 3, gl.FLOAT, false, 36, 0);
    gl.enableVertexAttribArray(P.a.aUV); gl.vertexAttribPointer(P.a.aUV, 2, gl.FLOAT, false, 36, 12);
    gl.enableVertexAttribArray(P.a.aCol); gl.vertexAttribPointer(P.a.aCol, 4, gl.FLOAT, false, 36, 20);
    gl.enable(gl.BLEND); gl.depthMask(false); gl.disable(gl.CULL_FACE);
    if (mode === 'shade') gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
    else if (mode === 'alpha') gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    else gl.blendFunc(gl.ONE, gl.ONE);
    gl.drawArrays(gl.TRIANGLES, 0, fx.n);
    gl.disable(gl.BLEND); gl.depthMask(true); gl.enable(gl.CULL_FACE);
    gl.useProgram(this.cur.p);
  };

  // post-processing for the 2026 style: bloom at two radii, then composite to the screen
  Renderer.prototype.end = function () {
    if (!this.modern) return;
    var gl = this.gl, self = this;
    gl.disable(gl.DEPTH_TEST);
    this._attribs(0);
    function pass(prog, target, setup) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.f : null);
      gl.viewport(0, 0, target ? target.w : self.canvas.width, target ? target.h : self.canvas.height);
      gl.useProgram(prog.p); setup(prog.u); self._full(prog);
    }
    function src(t, unit, loc) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(loc, unit); }
    var fb = this.fb, b1 = this.b1, b2 = this.b2, b3 = this.b3, b4 = this.b4;
    pass(this.pBright, b1, function (u) { src(fb.t, 0, u.uSrc); gl.uniform2f(u.uPx, 1.5 / fb.w, 1.5 / fb.h); });
    pass(this.pBlur, b2, function (u) { src(b1.t, 0, u.uSrc); gl.uniform2f(u.uDir, 1 / b1.w, 0); });
    pass(this.pBlur, b1, function (u) { src(b2.t, 0, u.uSrc); gl.uniform2f(u.uDir, 0, 1 / b1.h); });
    pass(this.pBlur, b3, function (u) { src(b1.t, 0, u.uSrc); gl.uniform2f(u.uDir, 1 / b1.w, 0); });
    pass(this.pBlur, b4, function (u) { src(b3.t, 0, u.uSrc); gl.uniform2f(u.uDir, 1.5 / b3.w, 0); });
    pass(this.pBlur, b3, function (u) { src(b4.t, 0, u.uSrc); gl.uniform2f(u.uDir, 0, 1.5 / b3.h); });
    pass(this.pComp, null, function (u) {
      src(fb.t, 0, u.uScene); src(b1.t, 1, u.uBloom); src(b3.t, 2, u.uBloom2);
      gl.uniform2f(u.uPx, 1 / fb.w, 1 / fb.h); gl.uniform1f(u.uTime, self.time % 100); gl.uniform1f(u.uMode, self.mine ? 1 : 0);
    });
    gl.activeTexture(gl.TEXTURE0);
    gl.enable(gl.DEPTH_TEST);
  };

  root.M4 = M4;
  root.Batch = Batch;
  root.FxBatch = FxBatch;
  root.Mesh = Mesh;
  root.Renderer = Renderer;
})(this);
