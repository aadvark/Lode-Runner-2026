/* Text for the UI canvas: a 5x7 bitmap font (1983 style) or a smooth system typeface (2026 style). */
(function (root) {
  'use strict';
  var G = {
    'A': '01110100011000111111100011000110001', 'B': '11110100011000111110100011000111110',
    'C': '01110100011000010000100001000101110', 'D': '11110100011000110001100011000111110',
    'E': '11111100001000011110100001000011111', 'F': '11111100001000011110100001000010000',
    'G': '01110100011000010111100011000101111', 'H': '10001100011000111111100011000110001',
    'I': '01110001000010000100001000010001110', 'J': '00111000100001000010000101001001100',
    'K': '10001100101010011000101001001010001', 'L': '10000100001000010000100001000011111',
    'M': '10001110111010110101100011000110001', 'N': '10001100011100110101100111000110001',
    'O': '01110100011000110001100011000101110', 'P': '11110100011000111110100001000010000',
    'Q': '01110100011000110001101011001001101', 'R': '11110100011000111110101001001010001',
    'S': '01111100001000001110000010000111110', 'T': '11111001000010000100001000010000100',
    'U': '10001100011000110001100011000101110', 'V': '10001100011000110001100010101000100',
    'W': '10001100011000110101101011010101010', 'X': '10001100010101000100010101000110001',
    'Y': '10001100011000101010001000010000100', 'Z': '11111000010001000100010001000011111',
    '0': '01110100011001110101110011000101110', '1': '00100011000010000100001000010001110',
    '2': '01110100010000100010001000100011111', '3': '11111000100010000010000011000101110',
    '4': '00010001100101010010111110001000010', '5': '11111100001111000001000011000101110',
    '6': '00110010001000011110100011000101110', '7': '11111000010001000100010000100001000',
    '8': '01110100011000101110100011000101110', '9': '01110100011000101111000010001001100',
    ' ': '00000000000000000000000000000000000', '.': '00000000000000000000000000110001100',
    ',': '00000000000000000000011000010001000', ':': '00000011000110000000011000110000000',
    '!': '00100001000010000100001000000000100', '?': '01110100010000100010001000000000100',
    '-': '00000000000000011111000000000000000', '+': '00000001000010011111001000010000000',
    '/': '00001000100001000100010000100010000', "'": '00100001000100000000000000000000000',
    '(': '00010001000100001000010000010000010', ')': '01000001000001000010000100010001000',
    '<': '00010001000100010000010000010000010', '>': '01000001000001000001000100010001000',
    '=': '00000000001111100000111110000000000', '*': '00000101010111011111011101010100000',
    '#': '01010010101111101010111110101001010', '%': '11000110010001000100010001001100011',
    '&': '01100100101010001000101011001001101', '_': '00000000000000000000000000000011111',
    '"': '01010010100000000000000000000000000', '[': '01110010000100001000010000100001110',
    ']': '01110000100001000010000100001001110', '$': '00100011111010001110001011111000100',
    '^': '00100011101010100100001000010000100', '|': '00100001000010000100101010111000100',
    '{': '00000001000100011111010000010000000', '}': '00000001000001011111000100010000000',
    '@': '01110100011011110101101111000001110', '~': '00000000000100010101000100000000000', '`': '01000001000000000000000000000000000'
  };
  var CW = 6, CH = 8;

  function drawBitmap(ctx, str, x, y, color, scale, shadow) {
    scale = scale || 1;
    str = String(str).toUpperCase();
    if (shadow && typeof shadow === 'string') drawBitmap(ctx, str, x + scale, y + scale, shadow, scale, null);
    ctx.fillStyle = color || '#FFF';
    var cx = x;
    for (var i = 0; i < str.length; i++) {
      var g = G[str[i]] || G['?'];
      for (var r = 0; r < 7; r++) for (var c = 0; c < 5; c++) {
        if (g.charCodeAt(r * 5 + c) === 49) ctx.fillRect(cx + c * scale, y + r * scale, scale, scale);
      }
      cx += CW * scale;
    }
  }

  // ---- 2026 style: smooth system typeface, same layout box as the 5x7 glyphs (7 units tall)
  var modern = false, MAP = {};
  var FAMILY = "'Segoe UI Variable Display', 'Segoe UI', 'SF Pro Display', -apple-system, BlinkMacSystemFont, 'Helvetica Neue', Roboto, Ubuntu, Arial, sans-serif";
  var mctx = null;
  function fontFor(scale) { return (scale >= 2 ? '800 ' : '600 ') + (9.6 * scale).toFixed(2) + 'px ' + FAMILY; }
  function prep(str) { return String(str).toUpperCase().replace(/\}/g, '\u203A').replace(/`/g, '\u2018'); }
  function spacing(ctx, scale) { if ('letterSpacing' in ctx) ctx.letterSpacing = (0.55 * scale).toFixed(2) + 'px'; }
  function drawModern(ctx, str, x, y, color, scale, shadow) {
    scale = scale || 1;
    str = prep(str);
    ctx.save();
    ctx.font = fontFor(scale); spacing(ctx, scale);
    ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    var col = typeof color === 'string' ? (MAP[color.toUpperCase()] || color) : (color || '#EAF2FF');
    if (shadow && typeof shadow === 'object') { ctx.shadowColor = shadow.color; ctx.shadowBlur = shadow.blur; }
    else { ctx.shadowColor = shadow ? 'rgba(0,0,0,0.85)' : 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 2.5 * scale; ctx.shadowOffsetY = 0.6 * scale; }
    ctx.fillStyle = col;
    ctx.fillText(str, x, y + 7 * scale);
    ctx.restore();
  }
  function widthModern(str, scale) {
    scale = scale || 1;
    if (!mctx) mctx = document.createElement('canvas').getContext('2d');
    mctx.font = fontFor(scale); spacing(mctx, scale);
    return mctx.measureText(prep(str)).width - 0.55 * scale;
  }

  function draw(ctx, str, x, y, color, scale, shadow) { (modern ? drawModern : drawBitmap)(ctx, str, x, y, color, scale, shadow); }
  function width(str, scale) { return modern ? widthModern(str, scale) : String(str).length * CW * (scale || 1) - (scale || 1); }
  function center(ctx, str, cx, y, color, scale, shadow) { draw(ctx, str, modern ? cx - width(str, scale) / 2 : Math.round(cx - width(str, scale) / 2), y, color, scale, shadow); }
  function setModern(on, map) { modern = !!on; if (map) MAP = map; }
  function col(c) { return modern && typeof c === 'string' ? (MAP[c.toUpperCase()] || c) : c; }

  root.Font = { draw: draw, width: width, center: center, setModern: setModern, col: col, isModern: function () { return modern; }, CW: CW, CH: CH };
})(this);
