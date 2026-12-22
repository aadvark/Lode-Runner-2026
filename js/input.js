/* Keyboard, mouse and touch input. */
(function (root) {
  'use strict';
  var keys = {}, hits = {}, typed = [];
  var mouse = { dx: 0, dy: 0, wheel: 0, clicks: [], moveX: -1, moveY: -1, moved: false };
  var touch = { left: false, right: false, up: false, down: false, digL: false, digR: false, digLHit: false, digRHit: false };
  var touchUsed = false;
  // phones and tablets: touch is the main input even before the first touch lands on the game
  var coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches && !window.matchMedia('(any-pointer: fine)').matches);
  var surface = null, uiCanvas = null, uiScale = 1;
  var pointers = {}, pinchDist = 0;
  var listeners = [];

  function onKeyDown(e) {
    var c = e.code || e.key;
    if (!keys[c]) hits[c] = true;
    keys[c] = true;
    if (e.key && e.key.length === 1) typed.push(e.key);
    else if (e.key === 'Backspace' || e.key === 'Enter' || e.key === 'Escape') typed.push(e.key);
    listeners.forEach(function (f) { f(); });
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab', 'Backspace'].indexOf(c) >= 0) e.preventDefault();
  }
  function onKeyUp(e) { keys[e.code || e.key] = false; }

  function uiPos(cx, cy) {
    var r = uiCanvas.getBoundingClientRect();
    return [(cx - r.left) / r.width * uiCanvas.width / uiScale, (cy - r.top) / r.height * uiCanvas.height / uiScale];
  }

  // a thumb that just misses an on-screen pad or dig button must not grab the camera
  var touchBox = null;
  function nearTouchButtons(x, y) {
    if (!touchBox || touchBox.style.display === 'none') return false;
    var zones = touchBox.querySelectorAll('.pad, .digs'), m = 56;
    for (var i = 0; i < zones.length; i++) {
      var r = zones[i].getBoundingClientRect();
      if (r.width && x > r.left - m && x < r.right + m && y > r.top - m && y < r.bottom + m) return true;
    }
    return false;
  }
  function onPointerDown(e) {
    listeners.forEach(function (f) { f(); });
    if (e.pointerType === 'touch' && nearTouchButtons(e.clientX, e.clientY)) { touchUsed = true; e.preventDefault(); return; }
    if (e.pointerType === 'touch') touchUsed = true;
    pointers[e.pointerId] = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, button: e.button, drag: false, type: e.pointerType };
    var ids = Object.keys(pointers);
    if (ids.length === 2) {
      var a = pointers[ids[0]], b = pointers[ids[1]];
      pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
    }
    try { surface.setPointerCapture(e.pointerId); } catch (err) {}
    e.preventDefault();
  }
  function onPointerMove(e) {
    var p = uiPos(e.clientX, e.clientY);
    mouse.moveX = p[0]; mouse.moveY = p[1]; mouse.moved = true;
    var pt = pointers[e.pointerId];
    if (!pt) return;
    var ids = Object.keys(pointers);
    if (ids.length >= 2) {
      var a = pointers[ids[0]], b = pointers[ids[1]];
      pt.x = e.clientX; pt.y = e.clientY;
      var d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchDist) mouse.wheel += (pinchDist - d) * 0.02;
      pinchDist = d;
      a.drag = b.drag = true;
      return;
    }
    var dx = e.clientX - pt.x, dy = e.clientY - pt.y;
    pt.x = e.clientX; pt.y = e.clientY;
    if (!pt.drag && Math.hypot(pt.x - pt.sx, pt.y - pt.sy) > 6) pt.drag = true;
    if (pt.drag) { mouse.dx += dx; mouse.dy += dy; }
  }
  function onPointerUp(e) {
    var pt = pointers[e.pointerId];
    delete pointers[e.pointerId];
    if (!pt) return;
    if (!pt.drag) {
      var p = uiPos(e.clientX, e.clientY);
      mouse.clicks.push({ x: p[0], y: p[1], button: pt.button, touch: pt.type === 'touch' });
    }
  }

  function bindTouchButtons(container) {
    var btns = container.querySelectorAll('[data-k]');
    Array.prototype.forEach.call(btns, function (el) {
      var k = el.getAttribute('data-k');
      function down(e) {
        e.preventDefault(); e.stopPropagation();
        touchUsed = true;
        listeners.forEach(function (f) { f(); });
        el.classList.add('on');
        hits.__touch = true;
        if (k in touch) touch[k] = true;
        if (k === 'digL') touch.digLHit = true;
        if (k === 'digR') touch.digRHit = true;
        if (k === 'pause') hits.__pause = true;
        if (k === 'cam') hits.__cam = true;
        if (k === 'style') hits.__style = true;
        if (k === 'rotL') touch.rotL = true;
        if (k === 'rotR') touch.rotR = true;
        try { el.setPointerCapture(e.pointerId); } catch (err) {}
      }
      function up(e) {
        e.preventDefault(); e.stopPropagation();
        el.classList.remove('on');
        if (k in touch) touch[k] = false;
        if (k === 'rotL') touch.rotL = false;
        if (k === 'rotR') touch.rotR = false;
      }
      el.addEventListener('pointerdown', down);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    });
  }

  function init(surfaceEl, uiCanvasEl, touchContainer) {
    surface = surfaceEl; uiCanvas = uiCanvasEl;
    root.addEventListener('keydown', onKeyDown);
    root.addEventListener('keyup', onKeyUp);
    root.addEventListener('blur', function () { keys = {}; });
    surface.addEventListener('pointerdown', onPointerDown);
    surface.addEventListener('pointermove', onPointerMove);
    surface.addEventListener('pointerup', onPointerUp);
    surface.addEventListener('pointercancel', onPointerUp);
    surface.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    surface.addEventListener('wheel', function (e) { mouse.wheel += e.deltaY > 0 ? 1 : -1; e.preventDefault(); }, { passive: false });
    if (touchContainer) { touchBox = touchContainer; bindTouchButtons(touchContainer); }
  }

  function any(list) { for (var i = 0; i < list.length; i++) if (keys[list[i]]) return true; return false; }
  function hit(list) { for (var i = 0; i < list.length; i++) if (hits[list[i]]) return true; return false; }

  function endFrame() {
    hits = {}; typed = [];
    mouse.dx = mouse.dy = 0; mouse.wheel = 0; mouse.clicks = []; mouse.moved = false;
    touch.digLHit = touch.digRHit = false;
  }

  root.Input = {
    init: init, any: any, hit: hit, keys: function () { return keys; }, typed: function () { return typed; },
    mouse: mouse, touch: touch, endFrame: endFrame,
    touchUsed: function () { return touchUsed || coarse; },
    onActivity: function (f) { listeners.push(f); },
    anyHit: function () { for (var k in hits) if (hits[k]) return true; return mouse.clicks.length > 0 || touch.digLHit || touch.digRHit; },
    clearKeys: function () { keys = {}; hits = {}; },
    setUIScale: function (s) { uiScale = s || 1; }
  };
})(this);
