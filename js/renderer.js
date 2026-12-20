/* Minimal WebGL renderer: one textured, flat-shaded box primitive, batched.
   Primitive lighting: per-face shade levels + stepped distance fog to black.
   See-through blocks use ordered (Bayer) dithering instead of real blending. */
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
    scale: function (x, y, z) { var m = M4.ident(); m[0] = x; m[5] = y; m[10] = z; return m; }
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
  var LIGHT = (function () { var v = [-0.45, 0.8, 0.6], l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; })();
  function shadeFor(nx, ny, nz) {
    var d = nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2];
    var s = 0.38 + 0.62 * Math.max(0, d);
    if (ny > 0.9) s = Math.max(s, 0.98);
    return Math.round(s * 6) / 6; // quantised: deliberately primitive
  }
  var AXIS_SHADE = FACES.map(function (f) { return shadeFor(f.n[0], f.n[1], f.n[2]); });

  // ---------------------------------------------------------------- batch
  function Batch(cap) {
    this.cap = cap || 4096;
    this.data = new Float32Array(this.cap * 9);
    this.n = 0; // vertices
    this.buf = null; this.dirty = true;
  }
  Batch.prototype.reset = function () { this.n = 0; this.dirty = true; };
  Batch.prototype.ensure = function (verts) {
    if ((this.n + verts) <= this.cap) return;
    while (this.cap < this.n + verts) this.cap *= 2;
    var d = new Float32Array(this.cap * 9); d.set(this.data); this.data = d;
  };
  Batch.prototype.v = function (x, y, z, u, v, r, g, b, a) {
    var d = this.data, i = this.n * 9;
    d[i] = x; d[i + 1] = y; d[i + 2] = z; d[i + 3] = u; d[i + 4] = v; d[i + 5] = r; d[i + 6] = g; d[i + 7] = b; d[i + 8] = a;
    this.n++;
  };
  // Axis aligned box. tiles: number or [side, top, bottom] or 6-array per face; col [r,g,b]; skip: bitmask of faces to omit
  Batch.prototype.box = function (cx, cy, cz, hx, hy, hz, tiles, col, alpha, skip, uvScale) {
    this.ensure(36);
    var a = alpha === undefined ? 1 : alpha;
    for (var f = 0; f < 6; f++) {
      if (skip && (skip & (1 << f))) continue;
      var t = typeof tiles === 'number' ? tiles : tiles.length === 6 ? tiles[f] : (f === 4 ? tiles[1] : f === 5 ? tiles[2] : tiles[0]);
      var uv = Tex.uv(t), sh = AXIS_SHADE[f];
      var r = col[0] * sh, g = col[1] * sh, b = col[2] * sh;
      var F = FACES[f].c;
      var q = [];
      for (var k = 0; k < 4; k++) {
        var cu = UVC[k][0], cv = UVC[k][1];
        if (uvScale) { cu *= uvScale[0]; cv *= uvScale[1]; }
        q.push([cx + F[k][0] * hx, cy + F[k][1] * hy, cz + F[k][2] * hz, uv[0] + (uv[2] - uv[0]) * cu, uv[1] + (uv[3] - uv[1]) * cv]);
      }
      var idx = [0, 1, 2, 0, 2, 3];
      for (var j = 0; j < 6; j++) { var p = q[idx[j]]; this.v(p[0], p[1], p[2], p[3], p[4], r, g, b, a); }
    }
  };
  // Box transformed by matrix m (unit cube scaled by half extents h, offset o in local space)
  Batch.prototype.boxM = function (m, ox, oy, oz, hx, hy, hz, tiles, col, alpha) {
    this.ensure(36);
    var a = alpha === undefined ? 1 : alpha;
    for (var f = 0; f < 6; f++) {
      var t = typeof tiles === 'number' ? tiles : tiles.length === 6 ? tiles[f] : (f === 4 ? tiles[1] : f === 5 ? tiles[2] : tiles[0]);
      var uv = Tex.uv(t), N = FACES[f].n;
      var nx = m[0] * N[0] + m[4] * N[1] + m[8] * N[2], ny = m[1] * N[0] + m[5] * N[1] + m[9] * N[2], nz = m[2] * N[0] + m[6] * N[1] + m[10] * N[2];
      var nl = Math.hypot(nx, ny, nz) || 1;
      var sh = shadeFor(nx / nl, ny / nl, nz / nl);
      var r = col[0] * sh, g = col[1] * sh, b = col[2] * sh;
      var F = FACES[f].c, q = [];
      for (var k = 0; k < 4; k++) {
        var lx = ox + F[k][0] * hx, ly = oy + F[k][1] * hy, lz = oz + F[k][2] * hz;
        q.push([m[0] * lx + m[4] * ly + m[8] * lz + m[12], m[1] * lx + m[5] * ly + m[9] * lz + m[13], m[2] * lx + m[6] * ly + m[10] * lz + m[14],
          uv[0] + (uv[2] - uv[0]) * UVC[k][0], uv[1] + (uv[3] - uv[1]) * UVC[k][1]]);
      }
      var idx = [0, 1, 2, 0, 2, 3];
      for (var j = 0; j < 6; j++) { var p = q[idx[j]]; this.v(p[0], p[1], p[2], p[3], p[4], r, g, b, a); }
    }
  };

  // ---------------------------------------------------------------- GL
  var VS = [
    'attribute vec3 aPos; attribute vec2 aUV; attribute vec4 aCol;',
    'uniform mat4 uVP; varying vec2 vUV; varying vec4 vCol; varying float vDepth;',
    'void main(){ vec4 p = uVP * vec4(aPos,1.0); gl_Position = p; vUV = aUV; vCol = aCol; vDepth = p.w; }'
  ].join('\n');
  var FS = [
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
    var p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    this.prog = p;
    this.aPos = gl.getAttribLocation(p, 'aPos'); this.aUV = gl.getAttribLocation(p, 'aUV'); this.aCol = gl.getAttribLocation(p, 'aCol');
    this.uVP = gl.getUniformLocation(p, 'uVP'); this.uFog = gl.getUniformLocation(p, 'uFog');
    this.uTex = gl.getUniformLocation(p, 'uTex'); this.uBright = gl.getUniformLocation(p, 'uBright');
    var tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, Tex.build());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.tex = tex;
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.frontFace(gl.CCW);
    this.fog = [14, 40];
    this.bright = 1;
  }
  Renderer.prototype.resize = function (w, h) {
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    this.gl.viewport(0, 0, w, h);
  };
  Renderer.prototype.begin = function (vp) {
    var gl = this.gl;
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.prog);
    gl.uniformMatrix4fv(this.uVP, false, vp);
    gl.uniform2f(this.uFog, this.fog[0], this.fog[1]);
    gl.uniform1f(this.uBright, this.bright);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.uniform1i(this.uTex, 0);
  };
  Renderer.prototype.draw = function (batch) {
    if (!batch.n) return;
    var gl = this.gl;
    if (!batch.buf) batch.buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, batch.buf);
    if (batch.dirty) { gl.bufferData(gl.ARRAY_BUFFER, batch.data.subarray(0, batch.n * 9), gl.DYNAMIC_DRAW); batch.dirty = false; }
    gl.enableVertexAttribArray(this.aPos); gl.vertexAttribPointer(this.aPos, 3, gl.FLOAT, false, 36, 0);
    gl.enableVertexAttribArray(this.aUV); gl.vertexAttribPointer(this.aUV, 2, gl.FLOAT, false, 36, 12);
    gl.enableVertexAttribArray(this.aCol); gl.vertexAttribPointer(this.aCol, 4, gl.FLOAT, false, 36, 20);
    gl.drawArrays(gl.TRIANGLES, 0, batch.n);
  };

  root.M4 = M4;
  root.Batch = Batch;
  root.Renderer = Renderer;
})(this);
