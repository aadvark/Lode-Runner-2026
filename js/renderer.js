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
    'uniform vec2 uPx; uniform float uTime; varying vec2 vUV;',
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
    '  c += texture2D(uBloom, vUV).rgb * 1.25 + texture2D(uBloom2, vUV).rgb * 0.9;',
    '  c = c * 1.08; c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);',
    '  float l = lu(c); c = mix(c, c * vec3(0.92, 1.0, 1.12), smoothstep(0.5, 0.0, l) * 0.5); c = mix(vec3(l), c, 1.12);',
    '  vec2 q = vUV - 0.5; c *= 1.0 - dot(q, q) * 0.75;',
    '  c += (fract(sin(dot(gl_FragCoord.xy + uTime, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;',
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
      this.pComp = prog(VS_FULL, FS_COMP, ['aPos'], ['uScene', 'uBloom', 'uBloom2', 'uPx', 'uTime']);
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
  }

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
      gl.uniform2f(u.uPx, 1 / fb.w, 1 / fb.h); gl.uniform1f(u.uTime, self.time % 100);
    });
    gl.activeTexture(gl.TEXTURE0);
    gl.enable(gl.DEPTH_TEST);
  };

  root.M4 = M4;
  root.Batch = Batch;
  root.FxBatch = FxBatch;
  root.Renderer = Renderer;
})(this);
