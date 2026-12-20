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
    BACK_P: 16, BACK_G: 17, LOGO_BRICK: 18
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
    return cv;
  }

  function uv(t) {
    var e = 0.5 / SIZE;
    var u0 = (t % 8) / 8 + e, v0 = Math.floor(t / 8) / 8 + e;
    return [u0, v0, u0 + 1 / 8 - 2 * e, v0 + 1 / 8 - 2 * e];
  }

  root.Tex = { PAL: PAL, TILE: TILE, build: build, uv: uv };
})(this);
