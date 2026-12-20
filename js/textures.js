/* Procedural 16x16 pixel-art texture atlas (8x8 tiles in a 128x128 canvas).
   All art is generated here at start-up from a small EGA-style palette. */
(function (root) {
  'use strict';
  var PAL = {
    K: '#000000', B: '#0000AA', G: '#00AA00', C: '#00AAAA', R: '#AA0000', M: '#AA00AA', N: '#AA5500', L: '#AAAAAA',
    D: '#555555', b: '#5555FF', g: '#55FF55', c: '#55FFFF', r: '#FF5555', m: '#FF55FF', Y: '#FFFF55', W: '#FFFFFF',
    O: '#FF7722', o: '#CC4400', d: '#550000', s: '#333333', k: '#222244'
  };
  var TILE = {
    WHITE: 0, BRICK: 1, BRICK_TOP: 2, SOLID: 3, SOLID_TOP: 4, LADDER: 5, BAR: 6, GOLD: 7,
    FACE_P: 8, FACE_G: 9, SUIT_P: 10, ROBE_G: 11, FRAME: 12, BEACON: 13, RUBBLE: 14, GOLD_TOP: 15,
    BACK_P: 16, BACK_G: 17, LOGO_BRICK: 18, SPARK: 19, WALL: 20, LIMB_P: 21, LIMB_G: 22,
    // 2026 (mine) materials: the mine shader picks a procedural material by tile id
    SKIN: 23, DENIM: 24, SHIRT: 25, LEATHER: 26, HELMET: 27, STEEL: 28, CHROME: 29, WOOD_V: 30, WOOD_H: 31,
    IRON: 32, ROCKWALL: 33, DARK: 34, GLASS: 35, HAZARD: 36, WOOD_C: 37
  };
  var SIZE = 128, T = 16;

  function rng(seed) { var s = seed >>> 0; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

  function build() {
    var cv = document.createElement('canvas');
    cv.width = SIZE; cv.height = SIZE;
    var ctx = cv.getContext('2d');
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, SIZE, SIZE);
    function tile(t, fn) {
      var ox = (t % 8) * T, oy = Math.floor(t / 8) * T;
      fn(function (x, y, c) { if (x < 0 || y < 0 || x >= T || y >= T) return; ctx.fillStyle = PAL[c] || c; ctx.fillRect(ox + x, oy + y, 1, 1); },
        function (x, y, w, h, c) { ctx.fillStyle = PAL[c] || c; ctx.fillRect(ox + x, oy + y, w, h); });
    }

    tile(TILE.WHITE, function (px, rect) { rect(0, 0, 16, 16, 'W'); });

    function brick(px, rect, top) {
      var r = rng(top ? 77 : 31);
      rect(0, 0, 16, 16, 'd');
      for (var course = 0; course < 4; course++) {
        var y0 = course * 4, off = (course % 2) ? 4 : 0;
        for (var bx = -8; bx < 16; bx += 8) {
          var x0 = bx + off;
          for (var y = y0; y < y0 + 3; y++) for (var x = x0; x < x0 + 7; x++) {
            var c = 'R';
            if (y === y0) c = 'O';
            else if (x === x0) c = 'r';
            var n = r();
            if (n < 0.12) c = 'o'; else if (n < 0.2 && c === 'R') c = 'r';
            if (top && y !== y0 && n > 0.85) c = 'O';
            px(x, y, c);
          }
        }
      }
    }
    tile(TILE.BRICK, function (px, rect) { brick(px, rect, false); });
    tile(TILE.BRICK_TOP, function (px, rect) { brick(px, rect, true); });

    function stone(px, rect, top) {
      var r = rng(top ? 5 : 9);
      rect(0, 0, 16, 16, 'L');
      for (var y = 0; y < 16; y++) for (var x = 0; x < 16; x++) if (r() < 0.18) px(x, y, 'D');
      rect(0, 0, 16, 1, 'W'); rect(0, 0, 1, 16, 'W');
      rect(0, 15, 16, 1, 's'); rect(15, 0, 1, 16, 's');
      rect(1, 14, 14, 1, 'D'); rect(14, 1, 1, 14, 'D');
      // rivets mark it as unbreakable
      var rv = [[3, 3], [12, 3], [3, 12], [12, 12]];
      rv.forEach(function (p) { px(p[0], p[1], 'W'); px(p[0] + 1, p[1] + 1, 's'); px(p[0] + 1, p[1], 'D'); px(p[0], p[1] + 1, 'D'); });
      if (!top) { rect(6, 7, 4, 2, 'D'); }
    }
    tile(TILE.SOLID, function (px, rect) { stone(px, rect, false); });
    tile(TILE.SOLID_TOP, function (px, rect) { stone(px, rect, true); });

    tile(TILE.LADDER, function (px, rect) {
      rect(0, 0, 16, 16, 'W');
      var r = rng(3);
      for (var y = 0; y < 16; y++) for (var x = 0; x < 16; x++) if (r() < 0.15) px(x, y, 'L');
      rect(0, 15, 16, 1, 'L');
    });
    tile(TILE.BAR, function (px, rect) {
      rect(0, 0, 16, 16, 'c');
      for (var x = 0; x < 16; x += 4) rect(x, 0, 1, 16, 'C');
      rect(0, 0, 16, 2, 'W');
    });
    tile(TILE.GOLD, function (px, rect) {
      rect(0, 0, 16, 16, 'N');
      rect(1, 1, 14, 14, 'Y');
      rect(1, 1, 14, 2, 'W');
      rect(2, 12, 12, 2, 'O');
      rect(4, 5, 8, 5, 'N'); rect(5, 6, 6, 3, 'Y');
      px(3, 3, 'W'); px(12, 4, 'W');
    });
    tile(TILE.GOLD_TOP, function (px, rect) {
      rect(0, 0, 16, 16, 'N'); rect(1, 1, 14, 14, 'Y'); rect(2, 2, 5, 2, 'W'); px(11, 10, 'W');
    });
    tile(TILE.FACE_P, function (px, rect) {
      rect(0, 0, 16, 16, 'W');
      rect(0, 0, 16, 3, 'L');
      rect(2, 5, 12, 5, 'C');
      rect(3, 6, 4, 2, 'c'); rect(9, 6, 4, 2, 'c');
      rect(4, 12, 8, 1, 'L');
    });
    tile(TILE.BACK_P, function (px, rect) { rect(0, 0, 16, 16, 'W'); rect(0, 0, 16, 3, 'L'); rect(6, 4, 4, 10, 'L'); });
    tile(TILE.FACE_G, function (px, rect) {
      rect(0, 0, 16, 16, 'M');
      rect(2, 3, 12, 11, 'K');
      rect(3, 6, 3, 2, 'r'); rect(10, 6, 3, 2, 'r');
      px(4, 6, 'W'); px(11, 6, 'W');
      rect(5, 11, 6, 1, 'R');
    });
    tile(TILE.BACK_G, function (px, rect) { rect(0, 0, 16, 16, 'M'); rect(7, 0, 2, 16, 'm'); });
    tile(TILE.SUIT_P, function (px, rect) {
      rect(0, 0, 16, 16, 'g'); rect(0, 10, 16, 2, 'G'); rect(7, 10, 2, 2, 'Y'); rect(0, 0, 16, 1, 'W');
    });
    tile(TILE.ROBE_G, function (px, rect) {
      rect(0, 0, 16, 16, 'm'); rect(7, 0, 2, 16, 'M'); rect(0, 13, 16, 3, 'M');
    });
    tile(TILE.FRAME, function (px, rect) {
      rect(0, 0, 16, 16, 'B');
      rect(0, 0, 16, 1, 'b'); rect(0, 0, 1, 16, 'b');
      rect(0, 7, 16, 1, 'k'); rect(8, 0, 1, 7, 'k'); rect(3, 8, 1, 8, 'k');
    });
    tile(TILE.BEACON, function (px, rect) {
      rect(0, 0, 16, 16, 'Y');
      for (var i = 0; i < 4; i++) { rect(i * 4, 0, 2, 16, 'W'); }
    });
    tile(TILE.RUBBLE, function (px, rect) {
      var r = rng(11);
      rect(0, 0, 16, 16, 'd');
      for (var y = 0; y < 16; y++) for (var x = 0; x < 16; x++) { var n = r(); if (n < 0.35) px(x, y, 'R'); else if (n < 0.45) px(x, y, 'O'); }
    });
    tile(TILE.LOGO_BRICK, function (px, rect) { rect(0, 0, 16, 16, 'O'); rect(0, 14, 16, 2, 'R'); rect(14, 0, 2, 16, 'R'); rect(0, 0, 16, 2, 'Y'); });
    tile(TILE.SPARK, function (px, rect) { rect(0, 0, 16, 16, 'W'); });
    tile(TILE.LIMB_P, function (px, rect) { rect(0, 0, 16, 16, 'W'); });
    tile(TILE.LIMB_G, function (px, rect) { rect(0, 0, 16, 16, 'W'); });
    return cv;
  }

  // ------------------------------------------------------------------ 2026 skin
  // Same 8x8 tile grid at 64px per tile (512x512), smooth shading, plus a second
  // atlas holding emissive (self-lit) colour for the bloom pass.
  var MS = 512, MT = 64;
  function buildModern() {
    var al = document.createElement('canvas'), em = document.createElement('canvas');
    al.width = al.height = em.width = em.height = MS;
    var A = al.getContext('2d'), E = em.getContext('2d');
    A.fillStyle = '#808080'; A.fillRect(0, 0, MS, MS);
    E.fillStyle = '#000'; E.fillRect(0, 0, MS, MS);
    function lin(c, x0, y0, x1, y1, stops) { var g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach(function (s, i) { g.addColorStop(i / (stops.length - 1), s); }); return g; }
    function rrect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
    function noise(c, seed, amt, light) {
      var r = rng(seed);
      for (var i = 0; i < 260; i++) { c.fillStyle = (r() < 0.5 ? 'rgba(0,0,0,' : 'rgba(255,255,255,') + (r() * amt * (light ? 1 : 0.7)).toFixed(3) + ')'; c.fillRect(r() * MT, r() * MT, 1 + r() * 2, 1 + r() * 2); }
    }
    function tile(t, fa, fe) {
      var ox = (t % 8) * MT, oy = Math.floor(t / 8) * MT;
      A.save(); A.beginPath(); A.rect(ox, oy, MT, MT); A.clip(); A.translate(ox, oy); fa(A); A.restore();
      E.save(); E.beginPath(); E.rect(ox, oy, MT, MT); E.clip(); E.translate(ox, oy); if (fe) fe(E); E.restore();
    }
    // bevelled panel: base gradient, light top-left edge, dark bottom-right edge
    function bevel(c, x, y, w, h, r, top, bot, hi, lo, bw) {
      rrect(c, x, y, w, h, r); c.fillStyle = lin(c, 0, y, 0, y + h, [top, bot]); c.fill();
      c.lineWidth = bw || 2;
      c.strokeStyle = hi; c.beginPath(); c.moveTo(x + r, y + 1); c.lineTo(x + w - r, y + 1); c.moveTo(x + 1, y + r); c.lineTo(x + 1, y + h - r); c.stroke();
      c.strokeStyle = lo; c.beginPath(); c.moveTo(x + r, y + h - 1); c.lineTo(x + w - r, y + h - 1); c.moveTo(x + w - 1, y + r); c.lineTo(x + w - 1, y + h - r); c.stroke();
    }

    tile(TILE.WHITE, function (c) { c.fillStyle = '#fff'; c.fillRect(0, 0, MT, MT); });
    tile(TILE.SPARK, function (c) { c.fillStyle = '#fff'; c.fillRect(0, 0, MT, MT); }, function (c) { c.fillStyle = '#fff'; c.fillRect(0, 0, MT, MT); });

    // terracotta ceramic bricks: two courses, glowing ember seams
    function brick(c, top) {
      c.fillStyle = '#2a0b06'; c.fillRect(0, 0, MT, MT);
      for (var row = 0; row < 2; row++) {
        var off = row ? -16 : 0;
        for (var bx = off; bx < MT; bx += 32) {
          bevel(c, bx + 1.5, row * 32 + 1.5, 29, 29, 4, top ? '#e0673e' : '#d25a34', top ? '#a8381c' : '#97301a', 'rgba(255,190,140,0.55)', 'rgba(40,5,0,0.55)', 2);
        }
      }
      noise(c, top ? 4 : 8, 0.12, true);
    }
    function brickE(c) {
      c.fillStyle = '#000'; c.fillRect(0, 0, MT, MT);
      c.strokeStyle = 'rgba(255,80,20,0.55)'; c.lineWidth = 1.2;
      for (var row = 0; row < 2; row++) {
        c.beginPath(); c.moveTo(0, row * 32 + 0.6); c.lineTo(MT, row * 32 + 0.6); c.stroke();
        var off = row ? 16 : 0;
        for (var bx = off; bx <= MT; bx += 32) { c.beginPath(); c.moveTo(bx + 0.6, row * 32); c.lineTo(bx + 0.6, row * 32 + 32); c.stroke(); }
      }
    }
    tile(TILE.BRICK, function (c) { brick(c, false); }, brickE);
    tile(TILE.BRICK_TOP, function (c) { brick(c, true); }, brickE);
    tile(TILE.RUBBLE, function (c) {
      c.fillStyle = '#3a120a'; c.fillRect(0, 0, MT, MT);
      var r = rng(12);
      for (var i = 0; i < 40; i++) { c.fillStyle = r() < 0.5 ? '#9c3a1e' : '#c8552c'; c.beginPath(); c.arc(r() * MT, r() * MT, 2 + r() * 5, 0, 7); c.fill(); }
    }, function (c) {
      var r = rng(13);
      for (var i = 0; i < 30; i++) { c.fillStyle = 'rgba(255,120,30,' + (0.4 + r() * 0.6).toFixed(2) + ')'; c.fillRect(r() * MT, r() * MT, 2, 2); }
    });

    // gunmetal bedrock: machined slab, cyan status lights mark it as indestructible
    function slab(c, top) {
      c.fillStyle = '#0b0e15'; c.fillRect(0, 0, MT, MT);
      bevel(c, 1, 1, 62, 62, 6, top ? '#4a5468' : '#3c4558', '#232a38', 'rgba(200,220,255,0.45)', 'rgba(0,0,0,0.7)', 2);
      rrect(c, 12, 12, 40, 40, 5); c.fillStyle = lin(c, 0, 12, 0, 52, ['#262d3c', '#323b4e']); c.fill();
      c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 1.5; c.stroke();
      [[6, 6], [58, 6], [6, 58], [58, 58]].forEach(function (p) { c.fillStyle = '#1a1f2a'; c.beginPath(); c.arc(p[0], p[1], 2.6, 0, 7); c.fill(); c.fillStyle = '#9fb0c8'; c.beginPath(); c.arc(p[0] - 0.6, p[1] - 0.6, 1.1, 0, 7); c.fill(); });
      noise(c, top ? 21 : 22, 0.06);
    }
    function slabE(c) {
      c.strokeStyle = 'rgba(40,220,255,0.75)'; c.lineWidth = 1.4;
      c.beginPath(); c.moveTo(20, 32); c.lineTo(44, 32); c.stroke();
      c.fillStyle = 'rgba(60,230,255,0.9)'; c.fillRect(30, 18, 4, 3); c.fillRect(30, 43, 4, 3);
    }
    tile(TILE.SOLID, function (c) { slab(c, false); }, slabE);
    tile(TILE.SOLID_TOP, function (c) { slab(c, true); }, slabE);

    // ladder: anodised alloy with a cyan light core
    tile(TILE.LADDER, function (c) { c.fillStyle = lin(c, 0, 0, MT, 0, ['#7fb6d6', '#e8f6ff', '#9ccbe6']); c.fillRect(0, 0, MT, MT); },
      function (c) { c.fillStyle = 'rgba(30,170,230,0.55)'; c.fillRect(0, 0, MT, MT); });
    // hand bar: neon tube
    tile(TILE.BAR, function (c) { c.fillStyle = lin(c, 0, 0, 0, MT, ['#ffd0f4', '#ff6ad8', '#c03aa8']); c.fillRect(0, 0, MT, MT); },
      function (c) { c.fillStyle = 'rgba(255,60,200,0.95)'; c.fillRect(0, 0, MT, MT); });

    // polished gold ingot
    function goldA(c, top) {
      bevel(c, 0, 0, 64, 64, 4, top ? '#fff1a8' : '#ffe27a', top ? '#e9b43a' : '#c8861c', 'rgba(255,255,230,0.9)', 'rgba(120,60,0,0.6)', 3);
      c.fillStyle = 'rgba(255,255,255,0.55)'; c.beginPath(); c.moveTo(8, 8); c.lineTo(30, 8); c.lineTo(14, 30); c.lineTo(8, 30); c.closePath(); c.fill();
      if (!top) { rrect(c, 18, 24, 28, 16, 3); c.strokeStyle = 'rgba(150,90,0,0.55)'; c.lineWidth = 2; c.stroke(); }
    }
    function goldE(c) { c.fillStyle = 'rgba(255,170,30,0.35)'; c.fillRect(0, 0, MT, MT); }
    tile(TILE.GOLD, function (c) { goldA(c, false); }, goldE);
    tile(TILE.GOLD_TOP, function (c) { goldA(c, true); }, goldE);

    // exit beacon: pure light
    tile(TILE.BEACON, function (c) { c.fillStyle = '#fff6c8'; c.fillRect(0, 0, MT, MT); }, function (c) { c.fillStyle = '#ffd860'; c.fillRect(0, 0, MT, MT); });

    // runner: white composite helmet, smoked visor with a cyan light strip
    tile(TILE.FACE_P, function (c) {
      c.fillStyle = lin(c, 0, 0, 0, MT, ['#ffffff', '#cfd9e4']); c.fillRect(0, 0, MT, MT);
      rrect(c, 6, 18, 52, 26, 9); c.fillStyle = lin(c, 0, 18, 0, 44, ['#1b2a40', '#060a12']); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(12, 21, 18, 3);
    }, function (c) { c.fillStyle = 'rgba(70,240,255,0.95)'; c.fillRect(12, 31, 40, 4); });
    tile(TILE.BACK_P, function (c) {
      c.fillStyle = lin(c, 0, 0, 0, MT, ['#f4f8fb', '#c6d1dd']); c.fillRect(0, 0, MT, MT);
      c.fillStyle = '#9fb0c2'; c.fillRect(28, 0, 8, MT);
    }, function (c) { c.fillStyle = 'rgba(70,240,255,0.6)'; c.fillRect(30, 40, 4, 12); });
    tile(TILE.SUIT_P, function (c) {
      c.fillStyle = lin(c, 0, 0, 0, MT, ['#eef3f8', '#b9c6d3']); c.fillRect(0, 0, MT, MT);
      rrect(c, 16, 10, 32, 30, 6); c.fillStyle = '#16a99a'; c.fill();
      c.fillStyle = '#2b3a4d'; c.fillRect(0, 46, MT, 8);
      c.fillStyle = '#ffd35c'; c.fillRect(28, 46, 8, 8);
    }, function (c) { c.fillStyle = 'rgba(40,255,220,0.85)'; c.fillRect(22, 16, 20, 3); c.fillStyle = 'rgba(255,200,60,0.7)'; c.fillRect(29, 47, 6, 6); });
    tile(TILE.LIMB_P, function (c) { c.fillStyle = lin(c, 0, 0, MT, 0, ['#9aa9bb', '#e6edf4', '#a8b6c6']); c.fillRect(0, 0, MT, MT); c.fillStyle = '#2b3a4d'; c.fillRect(0, 52, MT, 12); });

    // sentinel: black chrome shell with a red scanner band
    tile(TILE.FACE_G, function (c) {
      c.fillStyle = lin(c, 0, 0, 0, MT, ['#3a3f52', '#12141c']); c.fillRect(0, 0, MT, MT);
      c.fillStyle = '#050608'; c.fillRect(0, 22, MT, 18);
      c.fillStyle = 'rgba(255,255,255,0.25)'; c.fillRect(6, 4, 30, 3);
    }, function (c) { c.fillStyle = 'rgba(255,30,50,1)'; c.fillRect(8, 27, 48, 7); c.fillStyle = 'rgba(255,200,200,1)'; c.fillRect(18, 29, 8, 3); c.fillRect(38, 29, 8, 3); });
    tile(TILE.BACK_G, function (c) { c.fillStyle = lin(c, 0, 0, 0, MT, ['#34384a', '#11131a']); c.fillRect(0, 0, MT, MT); c.fillStyle = '#050608'; c.fillRect(0, 22, MT, 18); },
      function (c) { c.fillStyle = 'rgba(255,30,50,0.6)'; c.fillRect(0, 29, MT, 3); });
    tile(TILE.ROBE_G, function (c) {
      c.fillStyle = lin(c, 0, 0, MT, 0, ['#1c1e28', '#3b4054', '#1c1e28']); c.fillRect(0, 0, MT, MT);
      c.strokeStyle = '#0a0b10'; c.lineWidth = 3; c.beginPath(); c.moveTo(32, 0); c.lineTo(32, MT); c.moveTo(0, 50); c.lineTo(MT, 50); c.stroke();
    }, function (c) { c.fillStyle = 'rgba(255,40,60,0.9)'; c.beginPath(); c.arc(32, 22, 5, 0, 7); c.fill(); c.fillRect(0, 49, MT, 2); });
    tile(TILE.LIMB_G, function (c) { c.fillStyle = lin(c, 0, 0, MT, 0, ['#15161e', '#4a5066', '#15161e']); c.fillRect(0, 0, MT, MT); });

    // vault frame: dark navy alloy with a faint cyan trace
    tile(TILE.FRAME, function (c) {
      bevel(c, 0, 0, 64, 64, 3, '#1c2547', '#0c1128', 'rgba(140,170,255,0.4)', 'rgba(0,0,0,0.7)', 2);
      c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 2; c.strokeRect(10, 10, 44, 44);
    }, function (c) { c.strokeStyle = 'rgba(60,140,255,0.5)'; c.lineWidth = 1.2; c.strokeRect(10.5, 10.5, 43, 43); });
    // back wall of the vault
    tile(TILE.WALL, function (c) {
      c.fillStyle = '#0b0f1c'; c.fillRect(0, 0, MT, MT);
      bevel(c, 1, 1, 62, 62, 3, '#151c30', '#0e1324', 'rgba(110,140,220,0.18)', 'rgba(0,0,0,0.6)', 1.5);
      noise(c, 41, 0.05);
    }, function (c) { c.fillStyle = 'rgba(50,110,220,0.35)'; c.fillRect(4, 4, 2, 2); c.fillRect(58, 58, 2, 2); });
    tile(TILE.LOGO_BRICK, function (c) { brick(c, true); });
    return { albedo: al, emissive: em };
  }

  function uv(t) {
    var e = 0.6 / SIZE;
    var u0 = (t % 8) / 8 + e, v0 = Math.floor(t / 8) / 8 + e;
    return [u0, v0, u0 + 1 / 8 - 2 * e, v0 + 1 / 8 - 2 * e];
  }

  root.Tex = { PAL: PAL, TILE: TILE, build: build, buildModern: buildModern, uv: uv };
})(this);
