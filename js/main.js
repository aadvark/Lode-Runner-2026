/* BULLION RUN 3D - application: screens, camera, HUD, cheats, saving, main loop. */
(function () {
  'use strict';
  var W = Core.W, H = Core.H, STEP = 1 / 60;
  var GAME_SPEED = { slow: 0.6, normal: 0.75, fast: 1.0 }, SPEEDS = ['slow', 'normal', 'fast'];
  var LEVELS = window.LEVELS;
  var PAL = Tex.PAL;

  // ------------------------------------------------------------------ save data
  var SAVE_KEY = 'bullionrun3d.save.v1';
  var save = (function () {
    var s = {};
    try { s = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') || {}; } catch (e) { s = {}; }
    var d = { unlocked: 1, hi: 0, sound: true, pix: 2, sens: 3, invert: false, touch: 'auto', lastLevel: 0, seeThrough: true, best: {}, skin: '1983', keyGuide: true, speed: 'normal' };
    for (var k in d) if (s[k] === undefined) s[k] = d[k];
    return s;
  })();
  function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} }

  // ------------------------------------------------------------------ cheats
  var cheats = { invincible: false, infiniteLives: false, freeze: false, speed: false, instantDig: false, noRegen: false, regenSpeed: 5, drill: false, freecam: false };
  var CHEATS = [
    { code: 'IRONHIDE', key: 'invincible', desc: 'INVINCIBILITY' },
    { code: 'NINELIVES', key: 'infiniteLives', desc: 'UNLIMITED LIVES' },
    { code: 'MIDASTOUCH', act: 'gold', desc: 'COLLECT ALL GOLD' },
    { code: 'STATUES', key: 'freeze', desc: 'FREEZE SENTINELS' },
    { code: 'VANISH', act: 'vanish', desc: 'REMOVE SENTINELS' },
    { code: 'QUICKSILVER', key: 'speed', desc: 'RUN FASTER' },
    { code: 'SHOVELHAND', key: 'instantDig', desc: 'INSTANT DIGGING' },
    { code: 'BEDROCK', key: 'noRegen', desc: 'BRICKS NEVER REGROW' },
    { code: 'REGEN1-9', regen: true, desc: 'BRICK REGROWTH SPEED' },
    { code: 'DRILLBIT', key: 'drill', desc: 'DIG THROUGH STONE' },
    { code: 'SKYLADDER', act: 'ladder', desc: 'RAISE ESCAPE LADDERS' },
    { code: 'SKIPPER', act: 'skip', desc: 'SKIP THIS LEVEL' },
    { code: 'MASTERKEY', act: 'unlock', desc: 'UNLOCK ALL LEVELS' },
    { code: 'FREECAM', key: 'freecam', desc: 'FREE CAMERA (WASD R F)' },
    { code: 'CLEANSLATE', act: 'off', desc: 'ALL CHEATS OFF' }
  ];
  function anyCheat() { for (var k in cheats) if (k !== 'regenSpeed' && cheats[k]) return true; return cheats.regenSpeed !== 5; }

  // ------------------------------------------------------------------ DOM
  var glCanvas = document.getElementById('gl'), ui = document.getElementById('ui'), uctx = ui.getContext('2d');
  var stage = document.getElementById('stage'), touchPad = document.getElementById('touch');
  var R;
  try { R = new Renderer(glCanvas); }
  catch (e) {
    document.getElementById('nogl').style.display = 'block';
    return;
  }
  Input.init(stage, ui, touchPad);
  Input.onActivity(function () { Snd.init(); });
  Snd.setEnabled(save.sound);
  var world = new World();

  // ------------------------------------------------------------------ visual style: 1983 or 2026
  var MOD = false;
  var MPAL = {}; // 1983 palette entry -> 2026 UI colour
  [['K', '#05070D'], ['B', '#1E4FA8'], ['G', '#2FBF7A'], ['C', '#1FA3B8'], ['R', '#E0364A'], ['M', '#B23A9A'], ['N', '#6B4200'],
   ['L', '#A9B8CF'], ['D', '#62708A'], ['b', '#6F9CFF'], ['g', '#6CFFB0'], ['c', '#6FE9FF'], ['r', '#FF5E6C'], ['m', '#FF7AE0'],
   ['Y', '#FFD35C'], ['W', '#EEF4FF'], ['O', '#FF8A3D'], ['o', '#D9541E'], ['d', '#3A0A0A'], ['s', '#2A2F3A'], ['k', '#1A2040']]
    .forEach(function (e) { MPAL[PAL[e[0]].toUpperCase()] = e[1]; });
  // Three looks, one game - a nod to how computer graphics change every two decades:
  //   1983  low-res pixels, 16 colours, flat shading, bitmap font
  //   Y2K   glossy neon, bloom, star field, smooth canvas UI
  //   2026  an underground mine: modelled miner and robots, procedural rock, lantern and headlamp
  //         lighting, cinematic grading and a modern HTML interface
  var MINE = false;
  var SKINS = ['1983', 'y2k', '2026'], SKIN_MODE = { '1983': 'classic', y2k: 'y2k', '2026': 'mine' };
  if (SKINS.indexOf(save.skin) < 0) save.skin = '1983';
  // a landing-page link can pick the style: play.html?style=1983|y2k|2026
  var qStyle = /[?&]style=([^&#]+)/.exec(location.search);
  if (qStyle) { qStyle = decodeURIComponent(qStyle[1]).toLowerCase(); if (SKINS.indexOf(qStyle) >= 0) { save.skin = qStyle; persist(); } }
  var styleBtn = touchPad.querySelector('[data-k="style"]');
  var ui26 = document.getElementById('ui26');
  function applySkin() {
    var want = SKIN_MODE[save.skin], got = R.setMode(want);
    MOD = got !== 'classic'; MINE = got === 'mine';
    world.setMode(got);
    Font.setModern(MOD, MPAL);
    stage.classList.toggle('modern', MOD);
    stage.classList.toggle('mine', MINE);
    ui.style.display = MINE ? 'none' : '';
    UI26.setActive(MINE);
    if (styleBtn) styleBtn.textContent = { '1983': "'83", y2k: 'Y2K', '2026': "'26" }[save.skin];
    resize();
    if (got !== want) { save.skin = '1983'; persist(); toast('THIS STYLE IS NOT SUPPORTED HERE', PAL.r); applySkin(); }
  }
  function setSkin(v) {
    if (SKINS.indexOf(v) < 0 || v === save.skin) return;
    save.skin = v; persist();
    applySkin();
    toast('STYLE: ' + styleName() + ' ' + { '1983': '(CLASSIC)', y2k: '(MILLENNIUM)', '2026': '(MODERN)' }[save.skin], PAL.c);
    Snd.play('select');
  }
  function toggleSkin(d) { setSkin(SKINS[(SKINS.indexOf(save.skin) + (d || 1) + SKINS.length) % SKINS.length]); }
  function styleName() { return save.skin === 'y2k' ? 'Y2K' : save.skin; }

  // ------------------------------------------------------------------ app state
  var app = {
    screen: 'title', back: [], sel: 0, hits: [], game: null, level: 0, score: 0, lives: 5,
    acc: 0, introT: 0, toasts: [], code: '', demo: null, demoT: 0, t: 0, overT: 0, startHi: 0, levelSel: 0, confirm: null
  };
  var uiW = 320, uiH = 200, uiScale = 1;

  // ------------------------------------------------------------------ camera
  var cam = {
    mode: 'shoulder', yaw: 0.38, pitch: 0.3, dist: 6.5, tyaw: 0, tpitch: 0.3, tzoom: 1,
    eye: [13.5, 8, 30], look: [13.5, 7, 0], ahead: 0, sign: 1, snap: true,
    free: { pos: [13.5, 8, 18], yaw: 0, pitch: -0.1 }, fog: [12, 34], orbit: 0
  };
  function resetCam() { cam.yaw = 0.38; cam.pitch = 0.3; cam.dist = 6.5; cam.tyaw = 0; cam.tpitch = 0.3; cam.tzoom = 1; }

  function vecAdd(a, b, s) { return [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s]; }
  function dirOf(yaw, pitch) { return [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)]; }

  function tacticalDist(aspect) {
    var tv = Math.tan(Math.PI / 6), th = tv * aspect;
    return Math.max(15.5 / th, 9.8 / tv) * 1.04 + 1.5;
  }

  function updateCamera(dt, g, mode, interactive) {
    var aspect = uiW / uiH;
    var sens = [0.4, 0.6, 0.8, 1.0, 1.3, 1.7][save.sens] || 1;
    var free = cheats.freecam && (app.screen === 'play');
    if (interactive) {
      var rot = 0, tilt = 0, zoom = 0;
      if (Input.any(['KeyQ']) || Input.touch.rotL) rot += 1;
      if (Input.any(['KeyE']) || Input.touch.rotR) rot -= 1;
      if (!free) {
        if (Input.any(['KeyR'])) tilt += 1;
        if (Input.any(['KeyF'])) tilt -= 1;
      }
      if (Input.any(['Minus', 'NumpadSubtract'])) zoom += 1;
      if (Input.any(['Equal', 'NumpadAdd'])) zoom -= 1;
      var m = Input.mouse;
      var dyaw = rot * 1.8 * dt - m.dx * 0.006 * sens;
      var dpitch = tilt * 1.2 * dt + m.dy * 0.005 * sens * (save.invert ? -1 : 1);
      var dz = zoom * 6 * dt + m.wheel * 0.8;
      if (free) {
        cam.free.yaw += dyaw; cam.free.pitch = Math.max(-1.4, Math.min(1.4, cam.free.pitch - dpitch));
      } else if (mode === 'tactical') {
        cam.tyaw += dyaw; cam.tpitch = Math.max(-0.3, Math.min(1.35, cam.tpitch + dpitch)); cam.tzoom = Math.max(0.45, Math.min(1.6, cam.tzoom + dz * 0.04));
      } else {
        var tch = Input.touchUsed();                   // touch: gentler limits so a stray swipe can't bury the view
        cam.yaw += dyaw; cam.pitch = Math.max(-0.35, Math.min(tch ? 0.9 : 1.35, cam.pitch + dpitch)); cam.dist = Math.max(tch ? 4.5 : 3, Math.min(tch ? 12 : 18, cam.dist + dz));
        if (rot || tilt || zoom || m.dx || m.dy || m.wheel) app.camT = app.t;
        else if (tch && app.t - (app.camT || 0) > 3) {  // touch: drift back to the normal angle and distance when left alone
          var kk = 1 - Math.exp(-dt * 1.6);
          cam.pitch += (0.3 - cam.pitch) * kk; cam.dist += (6.5 - cam.dist) * kk;
        }
      }
    }
    var eye, look, k = 7;
    if (free) {
      var f = cam.free, fw = [-Math.sin(f.yaw) * Math.cos(f.pitch), Math.sin(f.pitch), -Math.cos(f.yaw) * Math.cos(f.pitch)];
      var rt = [Math.cos(f.yaw), 0, -Math.sin(f.yaw)], sp = 8 * dt;
      if (Input.any(['KeyW'])) f.pos = vecAdd(f.pos, fw, sp);
      if (Input.any(['KeyS'])) f.pos = vecAdd(f.pos, fw, -sp);
      if (Input.any(['KeyD'])) f.pos = vecAdd(f.pos, rt, sp);
      if (Input.any(['KeyA'])) f.pos = vecAdd(f.pos, rt, -sp);
      if (Input.any(['KeyR'])) f.pos[1] += sp;
      if (Input.any(['KeyF'])) f.pos[1] -= sp;
      eye = f.pos.slice(); look = vecAdd(f.pos, fw, 1); k = 30;
    } else if (mode === 'tactical' || !g) {
      look = [(W - 1) / 2, (H - 1) / 2 - 0.3, 0];
      var d = tacticalDist(aspect) * cam.tzoom;
      eye = vecAdd(look, dirOf(cam.tyaw + (mode === 'orbit' ? cam.orbit : 0), cam.tpitch), d);
      k = 3.5;
    } else {
      var p = g.player, px = p.cx + p.ox, py = (H - 1) - (p.cy + p.oy);
      cam.ahead += (p.facing * 0.6 - cam.ahead) * Math.min(1, dt * 1.5);
      var tgt = [px + cam.ahead * Math.cos(cam.yaw), py + 0.35, 0];
      var dir = dirOf(cam.yaw, cam.pitch), right = [Math.cos(cam.yaw), 0, -Math.sin(cam.yaw)];
      var narrow = Math.max(1, Math.min(2.4, 1.5 / aspect)); // pull back on tall/portrait screens
      eye = vecAdd(vecAdd(tgt, dir, cam.dist * narrow), right, 0.7);
      look = vecAdd(tgt, right, 0.4);
    }
    if (cam.snap) { cam.eye = eye; cam.look = look; cam.snap = false; }
    else {
      var a = 1 - Math.exp(-dt * k);
      for (var i = 0; i < 3; i++) { cam.eye[i] += (eye[i] - cam.eye[i]) * a; cam.look[i] += (look[i] - cam.look[i]) * a; }
    }
    // control mapping follows the camera: screen-left is always "left"
    var fx = cam.look[0] - cam.eye[0], fz = cam.look[2] - cam.eye[2], fl = Math.hypot(fx, fz) || 1;
    var rx = -fz / fl;
    if (Math.abs(rx) > 0.3) cam.sign = rx > 0 ? 1 : -1;
    // fog follows distance to the subject
    var dist = Math.hypot(cam.look[0] - cam.eye[0], cam.look[1] - cam.eye[1], cam.look[2] - cam.eye[2]);
    var fogS = mode === 'tactical' || free ? dist + 10 : dist + 9, fogE = fogS + 30;
    cam.fog[0] += (fogS - cam.fog[0]) * Math.min(1, dt * 3); cam.fog[1] += (fogE - cam.fog[1]) * Math.min(1, dt * 3);
  }

  // ------------------------------------------------------------------ resize
  function resize() {
    var cw = stage.clientWidth || window.innerWidth, ch = stage.clientHeight || window.innerHeight;
    var aspect = cw / ch;
    if (aspect >= 1.6) { uiH = 200; uiW = Math.round(200 * aspect); }
    else { uiW = 320; uiH = Math.round(320 / aspect); }
    if (!MOD) {
      if (ui.width !== uiW || ui.height !== uiH) { ui.width = uiW; ui.height = uiH; }
      uctx.setTransform(1, 0, 0, 1, 0, 0); uiScale = 1; Input.setUIScale(1);
      var px = [1, 1, 2, 3][save.pix] || 2;
      R.resize(uiW * px, uiH * px);
      return;
    }
    // 2026: UI and 3D at (close to) native resolution
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    uiScale = Math.min(8, ch * dpr / uiH);
    var uw = Math.round(uiW * uiScale), uh = Math.round(uiH * uiScale);
    if (ui.width !== uw || ui.height !== uh) { ui.width = uw; ui.height = uh; }
    uctx.setTransform(uiScale, 0, 0, uiScale, 0, 0);
    Input.setUIScale(uiScale);
    var rs = [1, 0.6, 0.8, 1][save.pix] || 0.8;
    var gw = cw * dpr * rs, gh = ch * dpr * rs, cap = 2560 / Math.max(gw, gh);
    if (cap < 1) { gw *= cap; gh *= cap; }
    R.resize(Math.max(64, Math.round(gw)), Math.max(64, Math.round(gh)));
  }
  window.addEventListener('resize', resize);

  // ------------------------------------------------------------------ game flow
  function toast(text, col) { app.toasts.push({ text: text, t: 2.2, col: col || PAL.Y }); if (app.toasts.length > 4) app.toasts.shift(); }

  function onGameEvent(name, data) {
    if (!app.game) return;
    world.onEvent(app.game, name, data);
    switch (name) {
      case 'fallStart': if (data && data.kind === 'player') Snd.startFall(); return;
      case 'land': if (data && data.kind === 'player') Snd.stopFall(); return;
      case 'digFail':
        Snd.play('digFail');
        if (data && data.why && app.t - (app.digHintT || -9) > 2.5) {
          app.digHintT = app.t;
          toast({ stone: MINE ? 'GRANITE CAN\'T BE DUG - DIG THE SOFT EARTH BLOCKS' : 'STONE CAN\'T BE DUG - DIG THE BRICKS',
                  blocked: 'CAN\'T DIG - THE SPACE BESIDE YOU MUST BE EMPTY',
                  nothing: 'NOTHING TO DIG THERE - YOU DIG THE FLOOR BESIDE YOU' }[data.why], PAL.r);
        }
        return;
      case 'win': Snd.play('win'); return;
      case 'death': Snd.play('death'); return;
      default: Snd.play(name);
    }
  }

  function newGame(level) {
    app.score = 0; app.lives = 5; app.startHi = save.hi;
    startLevel(level, true);
  }

  function startLevel(i, fresh) {
    app.level = i;
    app.game = new Core.Game(LEVELS[i], i, { cheats: cheats, emit: onGameEvent });
    world.particles = []; world.version = -1;
    Snd.stopFall();
    app.screen = 'intro'; app.introT = 0; app.acc = 0;
    if (fresh) { cam.snap = true; }
    save.lastLevel = i; if (save.unlocked < i + 1) save.unlocked = i + 1;
    persist();
  }

  function loseLife() {
    if (!cheats.infiniteLives) app.lives--;
    if (app.lives <= 0) {
      app.lives = 0;
      app.screen = 'gameover'; app.overT = 0;
      Snd.play('gameOver');
      commitHi();
      return;
    }
    startLevel(app.level, false);
  }

  function nextLevel() {
    app.lives = Math.min(99, app.lives + 1);
    Snd.play('extraLife');
    var n = app.level + 1;
    if (save.unlocked < Math.min(LEVELS.length, n + 1)) save.unlocked = Math.min(LEVELS.length, n + 1);
    commitHi();
    if (n >= LEVELS.length) { app.screen = 'victory'; app.overT = 0; Snd.play('title'); persist(); return; }
    startLevel(n, false);
  }

  function commitHi() { if (app.score > save.hi) save.hi = app.score; persist(); }

  // ------------------------------------------------------------------ cheats
  function applyCheat(c, fromCode) {
    var g = app.game, inGame = g && (app.screen === 'play' || app.screen === 'pause' || app.screen === 'code' || app.screen === 'cheats');
    if (c.key) {
      cheats[c.key] = !cheats[c.key];
      toast(c.code + ': ' + (cheats[c.key] ? 'ON' : 'OFF'));
      if (c.key === 'freecam' && cheats.freecam) { cam.free.pos = cam.eye.slice(); var fx = cam.look[0] - cam.eye[0], fy = cam.look[1] - cam.eye[1], fz = cam.look[2] - cam.eye[2]; cam.free.yaw = Math.atan2(-fx, -fz); cam.free.pitch = Math.atan2(fy, Math.hypot(fx, fz)); }
      Snd.play('cheat'); return true;
    }
    if (c.act === 'unlock') { save.unlocked = LEVELS.length; persist(); toast('ALL LEVELS UNLOCKED'); Snd.play('cheat'); return true; }
    if (c.act === 'off') { for (var k in cheats) cheats[k] = k === 'regenSpeed' ? 5 : false; toast('CHEATS OFF'); Snd.play('cheat'); return true; }
    if (!inGame || !g || g.state !== 'play') { toast('ONLY DURING PLAY', PAL.r); Snd.play('bad'); return false; }
    if (c.act === 'gold') { g.collectAllGold(); toast('GOLD COLLECTED'); }
    else if (c.act === 'vanish') { g.removeGuards(); toast('SENTINELS REMOVED'); }
    else if (c.act === 'ladder') { g.revealLadders(); toast('ESCAPE LADDERS RAISED'); }
    else if (c.act === 'skip') { g.state = 'won'; g.stateT = 0.4; toast('LEVEL SKIPPED'); }
    Snd.play('cheat');
    return true;
  }

  function enterCode(str) {
    str = str.toUpperCase().replace(/[^A-Z0-9]/g, '');
    var m = /^REGEN([1-9])$/.exec(str);
    if (m) { cheats.regenSpeed = +m[1]; toast('BRICK REGROWTH SPEED ' + m[1]); Snd.play('cheat'); return true; }
    for (var i = 0; i < CHEATS.length; i++) if (CHEATS[i].code === str) return applyCheat(CHEATS[i], true);
    toast('UNKNOWN CODE', PAL.r); Snd.play('bad');
    return false;
  }

  // ------------------------------------------------------------------ menus
  function go(screen) { app.back.push({ screen: app.screen, sel: app.sel }); app.screen = screen; app.sel = 0; Snd.play('select'); }
  function goBack() {
    var b = app.back.pop();
    if (b) { app.screen = b.screen; app.sel = b.sel; } else { app.screen = 'title'; app.sel = 0; }
    Snd.play('menu');
  }
  function toTitle() { app.back = []; app.screen = 'title'; app.sel = 0; app.game = null; Snd.stopFall(); commitHi(); }

  function onOff(v) { return v ? 'ON' : 'OFF'; }

  function menuItems() {
    var s = app.screen;
    if (s === 'title') {
      var it = [{ label: 'START NEW GAME', fn: function () { newGame(0); } }];
      if (save.lastLevel > 0) it.push({ label: 'CONTINUE AT LEVEL ' + (save.lastLevel + 1), fn: function () { newGame(save.lastLevel); } });
      it.push({ label: 'SELECT LEVEL', fn: function () { app.levelSel = Math.min(save.lastLevel, save.unlocked - 1); go('levels'); } });
      it.push({ label: 'CONTROLS & RULES', fn: function () { go('controls'); } });
      it.push({ label: 'CHEAT CODES', fn: function () { go('cheats'); } });
      it.push({ label: 'OPTIONS', fn: function () { go('options'); } });
      it.push({ label: 'STYLE: ' + styleName() + { '1983': '  (CLASSIC)', y2k: '  (MILLENNIUM)', '2026': '  (MODERN)' }[save.skin], fn: function (d) { toggleSkin(d); }, adj: true });
      return it;
    }
    if (s === 'pause') {
      return [
        { label: 'RESUME', fn: function () { app.screen = 'play'; app.back = []; Snd.play('select'); } },
        { label: 'RESTART LEVEL  (COSTS A LIFE)', fn: function () { app.back = []; app.screen = 'play'; app.game.killPlayer('restart'); if (app.game.state !== 'dying') { app.game.state = 'dying'; app.game.stateT = 0.2; } } },
        { label: 'VIEW: ' + (cam.mode === 'tactical' ? 'TACTICAL' : 'OVER-THE-SHOULDER'), fn: function () { cam.mode = cam.mode === 'tactical' ? 'shoulder' : 'tactical'; Snd.play('menu'); } },
        { label: 'STYLE: ' + styleName(), fn: function (d) { toggleSkin(d); }, adj: true },
        { label: 'CONTROLS & RULES', fn: function () { go('controls'); } },
        { label: 'CHEATS', fn: function () { go('cheats'); } },
        { label: 'OPTIONS', fn: function () { go('options'); } },
        { label: 'QUIT TO TITLE', fn: function () { app.confirm = { text: 'QUIT THIS GAME?', fn: toTitle }; go('confirm'); } }
      ];
    }
    if (s === 'options') {
      return [
        { label: 'STYLE: ' + { '1983': '1983 CLASSIC', y2k: 'Y2K MILLENNIUM', '2026': '2026 MODERN' }[save.skin], fn: function (d) { toggleSkin(d); }, adj: true },
        { label: 'SOUND: ' + onOff(save.sound), fn: function () { save.sound = !save.sound; Snd.setEnabled(save.sound); persist(); Snd.play('select'); }, adj: true },
        { label: (MOD ? 'RESOLUTION: ' + ['', 'FAST', 'BALANCED', 'SHARP'][save.pix] : 'PIXELS: ' + ['', 'CHUNKY', 'NORMAL', 'FINE'][save.pix]), fn: function (d) { save.pix = ((save.pix - 1 + (d || 1) + 3) % 3) + 1; persist(); resize(); }, adj: true },
        { label: 'MOUSE/TOUCH TURN SPEED: ' + save.sens, fn: function (d) { save.sens = ((save.sens - 1 + (d || 1) + 5) % 5) + 1; persist(); }, adj: true },
        { label: 'INVERT TILT: ' + onOff(save.invert), fn: function () { save.invert = !save.invert; persist(); }, adj: true },
        { label: 'GAME SPEED: ' + save.speed.toUpperCase(), fn: function (d) { save.speed = SPEEDS[(SPEEDS.indexOf(save.speed) + (d || 1) + 3) % 3]; persist(); }, adj: true },
        { label: 'KEY GUIDE: ' + onOff(save.keyGuide), fn: function () { save.keyGuide = !save.keyGuide; persist(); }, adj: true },
        { label: 'SEE-THROUGH WALLS: ' + onOff(save.seeThrough), fn: function () { save.seeThrough = !save.seeThrough; persist(); }, adj: true },
        { label: 'TOUCH CONTROLS: ' + save.touch.toUpperCase(), fn: function (d) { var o = ['auto', 'on', 'off']; save.touch = o[(o.indexOf(save.touch) + (d || 1) + 3) % 3]; persist(); }, adj: true },
        { label: 'TOGGLE FULL SCREEN', fn: function () { toggleFullscreen(); } },
        { label: 'RESET SAVED PROGRESS', fn: function () { app.confirm = { text: 'ERASE PROGRESS & HI-SCORE?', fn: function () { save.unlocked = 1; save.hi = 0; save.lastLevel = 0; persist(); toast('PROGRESS ERASED'); goBack(); } }; go('confirm'); } },
        { label: 'BACK', fn: goBack }
      ];
    }
    if (s === 'cheats') {
      var list = CHEATS.map(function (c) {
        var state = c.key ? onOff(cheats[c.key]) : c.regen ? String(cheats.regenSpeed) : '';
        return { code: c.code, desc: c.desc, state: state, fn: function (d) {
          if (c.regen) { cheats.regenSpeed = Math.max(1, Math.min(9, cheats.regenSpeed + (d || 1))); if (!d && cheats.regenSpeed === 9 && false) cheats.regenSpeed = 1; Snd.play('menu'); return; }
          applyCheat(c);
        }, adj: !!c.regen, cheat: true };
      });
      list.push({ label: 'TYPE A CODE...', fn: function () { app.code = ''; go('code'); } });
      list.push({ label: 'BACK', fn: goBack });
      return list;
    }
    if (s === 'confirm') {
      return [{ label: 'NO', fn: goBack }, { label: 'YES', fn: function () { var f = app.confirm.fn; app.back.pop(); app.screen = app.back.length ? app.back[app.back.length - 1].screen : 'title'; f(); } }];
    }
    if (s === 'controls' || s === 'gameover' || s === 'victory') return [{ label: 'BACK', fn: s === 'controls' ? goBack : toTitle }];
    return [];
  }

  function toggleFullscreen() {
    var d = document, el = d.documentElement;
    try {
      if (!d.fullscreenElement && !d.webkitFullscreenElement) (el.requestFullscreen || el.webkitRequestFullscreen).call(el);
      else (d.exitFullscreen || d.webkitExitFullscreen).call(d);
    } catch (e) {}
  }

  function menuInput(items) {
    if (!items.length) return;
    var up = Input.hit(['ArrowUp', 'KeyW']), dn = Input.hit(['ArrowDown', 'KeyS']);
    var lf = Input.hit(['ArrowLeft', 'KeyA']), rt = Input.hit(['ArrowRight', 'KeyD']);
    if (up) { app.sel = (app.sel - 1 + items.length) % items.length; Snd.play('menu'); }
    if (dn) { app.sel = (app.sel + 1) % items.length; Snd.play('menu'); }
    if (app.sel >= items.length) app.sel = items.length - 1;
    var it = items[app.sel];
    if ((lf || rt) && it.adj) { it.fn(lf ? -1 : 1); Snd.play('menu'); }
    if (Input.hit(['Enter', 'NumpadEnter', 'Space'])) it.fn();
    // mouse
    var m = Input.mouse;
    if (m.moved) for (var i = 0; i < app.hits.length; i++) { var h = app.hits[i]; if (m.moveX >= h.x && m.moveX < h.x + h.w && m.moveY >= h.y && m.moveY < h.y + h.h && app.sel !== h.i) { app.sel = h.i; } }
    for (var c = 0; c < m.clicks.length; c++) {
      var cl = m.clicks[c];
      for (var j = 0; j < app.hits.length; j++) {
        var hh = app.hits[j];
        if (cl.x >= hh.x && cl.x < hh.x + hh.w && cl.y >= hh.y && cl.y < hh.y + hh.h) {
          app.sel = hh.i;
          var item = items[hh.i];
          if (item) item.fn(cl.button === 2 ? -1 : undefined);
          return;
        }
      }
    }
  }

  // ------------------------------------------------------------------ per-screen update
  function gameInput() {
    var free = cheats.freecam;
    var t = Input.touch;
    var left = Input.any(['ArrowLeft']) || (!free && Input.any(['KeyA'])) || t.left;
    var right = Input.any(['ArrowRight']) || (!free && Input.any(['KeyD'])) || t.right;
    var up = Input.any(['ArrowUp']) || (!free && Input.any(['KeyW'])) || t.up;
    var down = Input.any(['ArrowDown']) || (!free && Input.any(['KeyS'])) || t.down;
    var DL = ['KeyZ', 'KeyJ', 'Comma'], DR = ['KeyX', 'KeyK', 'Period'];
    var dl = Input.any(DL) || Input.hit(DL) || t.digL || t.digLHit;
    var dr = Input.any(DR) || Input.hit(DR) || t.digR || t.digRHit;
    var m = Input.mouse;
    for (var i = 0; i < m.clicks.length; i++) { if (m.clicks[i].touch) continue; if (m.clicks[i].button === 0) dl = true; else if (m.clicks[i].button === 2) dr = true; }
    var s = cam.sign;
    return {
      x: ((right ? 1 : 0) - (left ? 1 : 0)) * s,
      y: up ? -1 : down ? 1 : 0,
      digL: s > 0 ? dl : dr, digR: s > 0 ? dr : dl,
      dig: Input.any(['Space']) || Input.hit(['Space'])
    };
  }

  function updatePlay(dt) {
    var g = app.game;
    if (Input.hit(['Escape', 'KeyP']) || Input.hit(['__pause'])) { app.screen = 'pause'; app.sel = 0; app.back = []; Snd.stopFall(); Snd.play('select'); return; }
    if (Input.hit(['Backquote', 'IntlBackslash'])) { app.back = [{ screen: 'play', sel: 0 }]; app.code = ''; app.screen = 'code'; return; }
    if (Input.hit(['Tab', 'KeyC']) || Input.hit(['__cam'])) { cam.mode = cam.mode === 'tactical' ? 'shoulder' : 'tactical'; toast(cam.mode === 'tactical' ? 'TACTICAL VIEW' : 'SHOULDER VIEW', PAL.c); }
    if (Input.hit(['KeyV'])) { resetCam(); toast('CAMERA RESET', PAL.c); }
    var inp = gameInput();
    app.acc = Math.min(app.acc + dt * (GAME_SPEED[save.speed] || 0.75), 0.25);   // game speed scales the whole simulation evenly
    while (app.acc >= STEP) {
      app.acc -= STEP;
      g.update(STEP, inp);
      if (g.scoreGain) { app.score += g.scoreGain; if (app.score > save.hi) save.hi = app.score; }
      if (g.state === 'dying' && g.stateT <= 0) { loseLife(); return; }
      if (g.state === 'won' && g.stateT <= 0) { nextLevel(); return; }
    }
    if (g.state !== 'play') Snd.stopFall();
  }

  function updateDemo(dt) {
    if (!app.demo || app.demoT <= 0) {
      var li = Math.floor(Math.random() * Math.min(LEVELS.length, Math.max(4, save.unlocked)));
      app.demo = new Core.Game(LEVELS[li], li, { cheats: { invincible: true } });
      app.demoT = 40; cam.snap = true;
    }
    app.demoT -= dt;
    var g = app.demo;
    g.revealLadders();
    // move the invisible quarry around so the sentinels patrol
    app.demoMove = (app.demoMove || 0) - dt;
    if (app.demoMove <= 0) {
      app.demoMove = 4 + Math.random() * 4;
      for (var tries = 0; tries < 50; tries++) {
        var x = Math.floor(Math.random() * W), y = Math.floor(Math.random() * H);
        if (g.eff(x, y) === Core.T.EMPTY && g.standable(x, y + 1, g.player)) { g.player.cx = x; g.player.cy = y; g.player.ox = g.player.oy = 0; break; }
      }
    }
    g.update(Math.min(dt, 0.05), {});
    g.state = 'play';
  }

  // ------------------------------------------------------------------ drawing helpers (UI canvas)
  function txt(s, x, y, c, sc, sh) { Font.draw(uctx, s, x, y, c || PAL.W, sc || 1, sh); }
  function ctr(s, y, c, sc, sh) { Font.center(uctx, s, uiW / 2, y, c || PAL.W, sc || 1, sh); }
  function rr(x, y, w, h, r) {
    uctx.beginPath(); uctx.moveTo(x + r, y); uctx.arcTo(x + w, y, x + w, y + h, r); uctx.arcTo(x + w, y + h, x, y + h, r);
    uctx.arcTo(x, y + h, x, y, r); uctx.arcTo(x, y, x + w, y, r); uctx.closePath();
  }
  function rgba(hex, a) { hex = Font.col(hex); return 'rgba(' + parseInt(hex.substr(1, 2), 16) + ',' + parseInt(hex.substr(3, 2), 16) + ',' + parseInt(hex.substr(5, 2), 16) + ',' + a + ')'; }
  function panel(x, y, w, h, border) {
    if (MOD) {
      var bc = border || PAL.B;
      uctx.save();
      rr(x, y, w, h, 4);
      var gr = uctx.createLinearGradient(0, y, 0, y + h);
      gr.addColorStop(0, 'rgba(14,22,44,0.86)'); gr.addColorStop(1, 'rgba(5,8,18,0.9)');
      uctx.fillStyle = gr; uctx.shadowColor = rgba(bc, 0.55); uctx.shadowBlur = 10; uctx.fill();
      uctx.shadowBlur = 0;
      uctx.lineWidth = 0.6; uctx.strokeStyle = rgba(bc, 0.95); uctx.stroke();
      var hl = uctx.createLinearGradient(x, 0, x + w, 0);
      hl.addColorStop(0, 'rgba(255,255,255,0)'); hl.addColorStop(0.5, 'rgba(255,255,255,0.35)'); hl.addColorStop(1, 'rgba(255,255,255,0)');
      uctx.fillStyle = hl; uctx.fillRect(x + 6, y + 0.9, w - 12, 0.5);
      uctx.restore();
      return;
    }
    x = Math.round(x); y = Math.round(y);
    uctx.fillStyle = '#000'; uctx.fillRect(x, y, w, h);
    uctx.fillStyle = border || PAL.b;
    uctx.fillRect(x, y, w, 1); uctx.fillRect(x, y + h - 1, w, 1); uctx.fillRect(x, y, 1, h); uctx.fillRect(x + w - 1, y, 1, h);
    uctx.fillRect(x + 2, y + 2, w - 4, 1); uctx.fillRect(x + 2, y + h - 3, w - 4, 1); uctx.fillRect(x + 2, y + 2, 1, h - 4); uctx.fillRect(x + w - 3, y + 2, 1, h - 4);
  }
  function blink(rate) { return Math.floor(app.t * (rate || 2)) % 2 === 0; }

  function selBar(x, y, w, h) {
    if (!MOD) { uctx.fillStyle = PAL.B; uctx.fillRect(x, y, w, h); return; }
    uctx.save();
    var g = uctx.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, 'rgba(90,200,255,0.42)'); g.addColorStop(1, 'rgba(90,200,255,0.03)');
    rr(x, y, w, h, Math.min(3, h / 2)); uctx.fillStyle = g; uctx.fill();
    uctx.fillStyle = '#6FE9FF'; uctx.shadowColor = '#6FE9FF'; uctx.shadowBlur = 4; uctx.fillRect(x, y + 1, 1, h - 2);
    uctx.restore();
  }
  function drawList(items, x, y, w, lh, colFn) {
    app.hits = [];
    for (var i = 0; i < items.length; i++) {
      var it = items[i], yy = y + i * lh, selc = i === app.sel;
      if (selc) selBar(x - 3, yy - 2, w + 6, lh);
      var label = it.label;
      var col = selc ? PAL.Y : (colFn ? colFn(it) : PAL.W);
      if (it.cheat) {
        txt(it.code, x, yy, selc ? PAL.Y : PAL.c);
        txt(it.desc, x + 72, yy, selc ? PAL.Y : PAL.L);
        if (it.state) txt(it.state, x + w - Font.width(it.state), yy, it.state === 'ON' ? PAL.g : it.state === 'OFF' ? PAL.D : PAL.Y);
      } else txt(label, x, yy, col);
      if (selc && (MOD || blink(3))) txt('}', x - 9, yy, PAL.Y);
      app.hits.push({ x: x - 3, y: yy - 2, w: w + 6, h: lh, i: i });
    }
  }

  function drawLogoModern(y) {
    var title = 'BULLION RUN', s = 3.6;
    while (s > 1.4 && Font.width(title, s) + 14 * s / 3 > uiW - 24) s -= 0.2;
    var tw = Font.width(title, s), bw = 13 * s / 2.6, w = tw + 4 + bw, x = uiW / 2 - w / 2, h = 7 * s;
    var gr = uctx.createLinearGradient(0, y, 0, y + h);
    gr.addColorStop(0, '#FFF6C9'); gr.addColorStop(0.45, '#FFC443'); gr.addColorStop(1, '#FF5E2B');
    Font.draw(uctx, title, x, y, gr, s, { color: 'rgba(255,120,40,0.7)', blur: 12 });
    // "3D" badge
    var bx = x + tw + 4, by = y + h * 0.12, bh = h * 0.76;
    uctx.save();
    rr(bx, by, bw, bh, 2.5);
    uctx.fillStyle = 'rgba(20,60,90,0.55)'; uctx.shadowColor = 'rgba(80,220,255,0.9)'; uctx.shadowBlur = 8; uctx.fill();
    uctx.shadowBlur = 0; uctx.lineWidth = 0.8; uctx.strokeStyle = '#6FE9FF'; uctx.stroke();
    uctx.restore();
    Font.center(uctx, '3D', bx + bw / 2, by + bh / 2 - 7 * s * 0.4 / 2, '#BFF6FF', s * 0.4, { color: 'rgba(80,220,255,0.9)', blur: 6 });
    var ly = y + h + 4, lg = uctx.createLinearGradient(x, 0, x + w, 0);
    lg.addColorStop(0, 'rgba(255,190,80,0)'); lg.addColorStop(0.5, 'rgba(255,190,80,0.9)'); lg.addColorStop(1, 'rgba(255,190,80,0)');
    uctx.fillStyle = lg; uctx.fillRect(x, ly, w, 0.6);
    return y + h + 6;
  }
  function drawLogo(y) {
    if (MOD) return drawLogoModern(y);
    var title = 'BULLION RUN', tail = ' 3D';
    var s = 4;
    while (s > 1 && Font.width(title + tail, s) > uiW - 16) s--;
    var w = Font.width(title + tail, s), x = Math.round(uiW / 2 - w / 2);
    Font.draw(uctx, title + tail, x + s, y + s, PAL.d, s);
    // brick-striped letters: red base, orange upper half, yellow top edge
    Font.draw(uctx, title, x, y, PAL.R, s);
    uctx.save(); uctx.beginPath(); uctx.rect(0, y, uiW, Math.round(3.5 * s)); uctx.clip();
    Font.draw(uctx, title, x, y, PAL.O, s);
    uctx.restore();
    uctx.save(); uctx.beginPath(); uctx.rect(0, y, uiW, s); uctx.clip(); Font.draw(uctx, title, x, y, PAL.Y, s); uctx.restore();
    Font.draw(uctx, tail, x + Font.width(title, s) + s, y, PAL.Y, s);
    return y + 7 * s + 2;
  }

  function scoreBarModern() {
    var y = uiH - 14, g = app.game;
    uctx.save();
    var bg = uctx.createLinearGradient(0, y - 4, 0, uiH);
    bg.addColorStop(0, 'rgba(4,8,18,0)'); bg.addColorStop(0.35, 'rgba(4,8,18,0.82)'); bg.addColorStop(1, 'rgba(4,8,18,0.95)');
    uctx.fillStyle = bg; uctx.fillRect(0, y - 4, uiW, uiH - y + 4);
    var hl = uctx.createLinearGradient(0, 0, uiW, 0);
    hl.addColorStop(0, 'rgba(111,233,255,0)'); hl.addColorStop(0.5, 'rgba(111,233,255,0.7)'); hl.addColorStop(1, 'rgba(111,233,255,0)');
    uctx.fillStyle = hl; uctx.fillRect(0, y - 1.5, uiW, 0.5);
    uctx.restore();
    var parts = [
      ['SCORE', String(app.score).padStart(7, '0'), PAL.W],
      ['HI', String(Math.max(save.hi, app.score)).padStart(7, '0'), PAL.L],
      ['LIVES', cheats.infiniteLives ? '\u221E' : String(app.lives), PAL.g],
      ['GOLD', g ? (g.exitOpen ? 'EXIT OPEN' : String(g.goldLeftCount)) : '0', g && g.exitOpen ? PAL.g : PAL.Y],
      ['LEVEL', String(app.level + 1) + '/' + LEVELS.length, PAL.W]
    ];
    var ls = 0.62, total = 0;
    parts.forEach(function (p) { total += Font.width(p[0], ls) + 3 + Font.width(p[1]) + 12; });
    var x = Math.max(4, (uiW - total + 12) / 2);
    parts.forEach(function (p) {
      Font.draw(uctx, p[0], x, y + 2.6, '#7F93B5', ls); x += Font.width(p[0], ls) + 3;
      Font.draw(uctx, p[1], x, y, p[2]); x += Font.width(p[1]) + 12;
    });
    if (anyCheat() && uiW >= 380) Font.draw(uctx, 'CHEATS ON', uiW - Font.width('CHEATS ON', ls) - 5, y + 2.6, blink(1) ? PAL.r : PAL.R, ls);
  }
  function scoreBar() {
    if (MOD) return scoreBarModern();
    var y = uiH - 11;
    uctx.fillStyle = '#000'; uctx.fillRect(0, y - 1, uiW, 12);
    uctx.fillStyle = PAL.B; uctx.fillRect(0, y - 2, uiW, 1);
    var g = app.game;
    var parts = [
      ['SCORE', String(app.score).padStart(7, '0'), PAL.W],
      ['HI', String(Math.max(save.hi, app.score)).padStart(7, '0'), PAL.W],
      ['MEN', cheats.infiniteLives ? '**' : String(app.lives).padStart(2, '0'), PAL.g],
      ['GOLD', g ? String(g.goldLeftCount).padStart(2, '0') : '00', g && g.exitOpen ? PAL.g : PAL.Y],
      ['LEVEL', String(app.level + 1).padStart(2, '0'), PAL.W]
    ];
    var total = 0;
    parts.forEach(function (p) { total += Font.width(p[0] + ' ' + p[1]) + 10; });
    var x = Math.max(2, Math.round((uiW - total) / 2));
    parts.forEach(function (p) {
      txt(p[0], x, y + 1, PAL.c); x += Font.width(p[0]) + 6;
      txt(p[1], x, y + 1, p[2]); x += Font.width(p[1]) + 10;
    });
    if (anyCheat() && uiW >= 380) txt('CHEAT', uiW - 34, y + 1, blink(1) ? PAL.r : PAL.R);
  }

  function drawToasts(dt) {
    var y = 6;
    for (var i = app.toasts.length - 1; i >= 0; i--) {
      var tt = app.toasts[i]; tt.t -= dt;
      if (tt.t <= 0) { app.toasts.splice(i, 1); continue; }
    }
    for (var j = 0; j < app.toasts.length; j++) { ctr(app.toasts[j].text, y, app.toasts[j].col, 1, PAL.K); y += 10; }
  }

  // ------------------------------------------------------------------ screens (UI)
  function drawTitle() {
    var y = Math.max(8, Math.round(uiH * 0.08));
    y = drawLogo(y) + 8;
    ctr('A DESCENT INTO THE SUNKEN VAULTS', y, PAL.c, 1, PAL.K); y += 14;
    var items = menuItems();
    var w = 200, x = Math.round(uiW / 2 - w / 2) + 14, lh = 11;
    panel(x - 18, y - 6, w + 8, items.length * lh + 10, PAL.B);
    drawList(items, x, y, w - 20, lh);
    y += items.length * lh + 12;
    ctr('HI-SCORE ' + String(save.hi).padStart(7, '0'), y, PAL.Y, 1, PAL.K); y += 10;
    var touch = Input.touchUsed(), fh = touch ? 23 : 45;
    if (MOD) {
      var fg = uctx.createLinearGradient(0, uiH - fh - 8, 0, uiH);
      fg.addColorStop(0, 'rgba(4,8,18,0)'); fg.addColorStop(0.3, 'rgba(4,8,18,0.85)'); fg.addColorStop(1, 'rgba(4,8,18,0.95)');
      uctx.fillStyle = fg; uctx.fillRect(0, uiH - fh - 8, uiW, fh + 8);
    } else { uctx.fillStyle = '#000'; uctx.fillRect(0, uiH - fh, uiW, fh); uctx.fillStyle = PAL.B; uctx.fillRect(0, uiH - fh, uiW, 1); }
    if (!touch) {
      ctr('HOW TO PLAY: TAKE ALL THE GOLD, CLIMB OUT THE TOP', uiH - 42, PAL.Y);
      ctr('ARROWS/WASD RUN+CLIMB   Z/X DIG LEFT/RIGHT', uiH - 31, PAL.W);
      ctr('Q/E CAMERA  TAB MAP  ESC PAUSE  H KEY GUIDE', uiH - 21, PAL.W);
    }
    ctr('ENTER/CLICK SELECT - G: STYLE - M: SOUND ' + onOff(save.sound), uiH - 10, PAL.L);
  }

  function drawLevels() {
    backdrop();
    ctr('SELECT LEVEL', 10, PAL.Y, 2, PAL.N);
    var cols = 5, bw = 50, bh = 22, gap = 6;
    var gw = cols * bw + (cols - 1) * gap, x0 = Math.round(uiW / 2 - gw / 2), y0 = 34;
    app.hits = [];
    for (var i = 0; i < LEVELS.length; i++) {
      var c = i % cols, r = Math.floor(i / cols), x = x0 + c * (bw + gap), y = y0 + r * (bh + gap);
      var open = i < save.unlocked, sel = i === app.levelSel;
      panel(x, y, bw, bh, sel ? PAL.Y : open ? PAL.b : PAL.D);
      if (sel) selBar(x + 3, y + 3, bw - 6, bh - 6);
      Font.center(uctx, open ? String(i + 1).padStart(2, '0') : '--', x + bw / 2, y + 8, open ? (sel ? PAL.Y : PAL.W) : PAL.D, 1);
      app.hits.push({ x: x, y: y, w: bw, h: bh, i: i });
    }
    var yb = y0 + 4 * (bh + gap) + 4;
    var L = LEVELS[app.levelSel], p = Core.parseLevel(L);
    if (app.levelSel < save.unlocked) {
      ctr((app.levelSel + 1) + '. ' + L.name, yb, PAL.Y);
      ctr('GOLD ' + p.gold.length + '   SENTINELS ' + p.guards.length, yb + 11, PAL.L);
    } else ctr('LOCKED - CLEAR LEVEL ' + app.levelSel + ' FIRST', yb, PAL.r);
    ctr('ARROWS + ENTER  /  CLICK  -  ESC: BACK', uiH - 12, PAL.D);
  }

  function updateLevels() {
    var n = LEVELS.length;
    if (Input.hit(['ArrowLeft', 'KeyA'])) { app.levelSel = (app.levelSel + n - 1) % n; Snd.play('menu'); }
    if (Input.hit(['ArrowRight', 'KeyD'])) { app.levelSel = (app.levelSel + 1) % n; Snd.play('menu'); }
    if (Input.hit(['ArrowUp', 'KeyW'])) { app.levelSel = (app.levelSel + n - 5) % n; Snd.play('menu'); }
    if (Input.hit(['ArrowDown', 'KeyS'])) { app.levelSel = (app.levelSel + 5) % n; Snd.play('menu'); }
    var go2 = Input.hit(['Enter', 'NumpadEnter', 'Space']);
    var m = Input.mouse;
    if (m.moved) app.hits.forEach(function (h) { if (m.moveX >= h.x && m.moveX < h.x + h.w && m.moveY >= h.y && m.moveY < h.y + h.h) app.levelSel = h.i; });
    m.clicks.forEach(function (cl) { app.hits.forEach(function (h) { if (cl.x >= h.x && cl.x < h.x + h.w && cl.y >= h.y && cl.y < h.y + h.h) { if (app.levelSel === h.i || !cl.touch || true) { app.levelSel = h.i; go2 = true; } } }); });
    if (go2) {
      if (app.levelSel < save.unlocked) { app.back = []; newGame(app.levelSel); Snd.play('start'); }
      else Snd.play('bad');
    }
  }

  var CONTROL_LINES = [
    ['GOAL', 'TAKE ALL THE GOLD, THEN CLIMB AN', PAL.Y],
    ['', 'ESCAPE LADDER OFF THE TOP.', PAL.Y],
    ['ARROWS/WASD', 'RUN, CLIMB, DROP FROM BARS'],
    ['Z OR J', 'DIG DOWN TO THE LEFT'],
    ['X OR K', 'DIG DOWN TO THE RIGHT'],
    ['SPACE', 'DIG THE WAY YOU ARE FACING'],
    ['MOUSE CLICK', 'LEFT/RIGHT BUTTON DIGS L/R'],
    ['MOUSE DRAG', 'TURN CAMERA   WHEEL: ZOOM'],
    ['Q E / R F', 'TURN / TILT CAMERA  - = ZOOM'],
    ['TAB OR C', 'TACTICAL VIEW OF THE VAULT'],
    ['V', 'RESET CAMERA    G: 1983/2026 STYLE'],
    ['ESC OR P', 'PAUSE       M: SOUND ON/OFF'],
    ['` KEY', 'TYPE A CHEAT CODE'],
    ['TOUCH', 'PAD, DIG BUTTONS, DRAG, PINCH'],
    ['TIPS', 'SENTINELS STUCK IN HOLES CAN BE', PAL.c],
    ['', 'WALKED OVER. BRICKS REGROW AND', PAL.c],
    ['', 'CRUSH WHATEVER IS INSIDE. STONE', PAL.c],
    ['', 'CANNOT BE DUG. SOME BRICKS LIE.', PAL.c]
  ];
  function backdrop() {
    var w = Math.min(uiW - 8, 316), x = Math.round(uiW / 2 - w / 2);
    panel(x, 2, w, uiH - 4, PAL.B);
    return x;
  }
  function drawControls() {
    backdrop();
    ctr('CONTROLS & RULES', 8, PAL.Y, 1, PAL.N);
    var lh = uiH >= 220 ? 10 : 9, y = 21, x = Math.round(uiW / 2 - 148);
    CONTROL_LINES.forEach(function (l) {
      txt(l[0], x, y, PAL.c);
      txt(l[1], x + 72, y, l[2] || PAL.W);
      y += lh;
    });
    app.hits = [{ x: 0, y: uiH - 16, w: uiW, h: 16, i: 0 }];
    ctr('} BACK', uiH - 13, blink(2) ? PAL.Y : PAL.N);
  }

  function drawCheats() {
    backdrop();
    ctr('CHEAT CODES', 7, PAL.Y, 1, PAL.N);
    ctr('SELECT TO USE, OR PRESS ` IN GAME', 16, PAL.L);
    var items = menuItems(), w = Math.min(uiW - 30, 290), x = Math.round(uiW / 2 - w / 2) + 4;
    var lh = Math.min(10, Math.floor((uiH - 36) / items.length));
    drawList(items, x, 28, w - 8, lh);
  }

  function drawOptions() {
    if (!app.game) backdrop();
    ctr('OPTIONS', 12, PAL.Y, 2, PAL.N);
    var items = menuItems(), w = 230, x = Math.round(uiW / 2 - w / 2) + 10;
    panel(x - 16, 36, w + 4, items.length * 12 + 10, PAL.B);
    drawList(items, x, 42, w - 24, 12);
    ctr('LEFT/RIGHT CHANGES VALUES', uiH - 12, PAL.D);
  }

  function drawPause() {
    var items = menuItems(), w = 210, h = items.length * 12 + 34, x = Math.round(uiW / 2 - w / 2), y = Math.round((uiH - 12) / 2 - h / 2);
    panel(x, y, w, h, PAL.b);
    ctr('PAUSED', y + 8, PAL.Y);
    drawList(items, x + 16, y + 24, w - 28, 12);
  }

  function drawConfirm() {
    var w = 200, h = 56, x = Math.round(uiW / 2 - w / 2), y = Math.round(uiH / 2 - h / 2);
    panel(x, y, w, h, PAL.r);
    ctr(app.confirm ? app.confirm.text : 'ARE YOU SURE?', y + 10, PAL.W);
    drawList(menuItems(), x + 70, y + 26, 60, 12);
  }

  function drawCode() {
    var w = 220, h = 50, x = Math.round(uiW / 2 - w / 2), y = Math.round(uiH / 2 - h / 2);
    panel(x, y, w, h, PAL.M);
    ctr('ENTER CHEAT CODE', y + 9, PAL.m);
    ctr(app.code + (blink(3) ? '_' : ' '), y + 23, PAL.Y);
    ctr('ENTER: OK   ESC: CANCEL', y + 37, PAL.D);
  }
  function updateCode() {
    var ty = Input.typed();
    for (var i = 0; i < ty.length; i++) {
      var k = ty[i];
      if (k === 'Escape') { goBack(); return; }
      if (k === 'Enter') { enterCode(app.code); goBack(); return; }
      if (k === 'Backspace') app.code = app.code.slice(0, -1);
      else if (/^[a-zA-Z0-9]$/.test(k) && app.code.length < 14) { app.code += k.toUpperCase(); Snd.play('menu'); }
    }
    if (Input.mouse.clicks.length) goBack();
  }

  function drawIntro() {
    var g = app.game, L = LEVELS[app.level], touch = Input.touchUsed();
    var w = Math.min(uiW - 8, 300), h = 112, x = Math.round(uiW / 2 - w / 2), y = Math.round(uiH * 0.42 - h / 2);
    panel(x, y, w, h, PAL.b);
    ctr('LEVEL ' + String(app.level + 1).padStart(2, '0'), y + 8, PAL.Y, 2, PAL.N);
    ctr(L.name, y + 28, PAL.W);
    ctr('GOLD ' + g.goldTotal + '    SENTINELS ' + g.guards.length + '    MEN ' + (cheats.infiniteLives ? '**' : app.lives), y + 41, PAL.c);
    ctr('TAKE ALL THE GOLD, THEN CLIMB OUT THE TOP', y + 56, PAL.g);
    if (touch) {
      ctr('PAD: RUN AND CLIMB    DIG BUTTONS: DIG', y + 69, PAL.L);
      ctr('DRAG TO TURN THE CAMERA    II: PAUSE', y + 80, PAL.L);
    } else {
      ctr('ARROWS/WASD RUN+CLIMB   Z/X DIG LEFT/RIGHT', y + 69, PAL.L);
      ctr('Q/E CAMERA  TAB MAP  ESC PAUSE  H KEYS', y + 80, PAL.L);
    }
    if (blink(2)) ctr(touch ? 'TAP TO START' : 'PRESS ANY KEY TO START', y + 97, PAL.W);
  }

  // compact key guide shown during play (H toggles it)
  var GUIDE = [['ARROWS', 'MOVE'], ['Z X', 'DIG'], ['Q E', 'TURN'], ['TAB', 'MAP'], ['ESC', 'PAUSE'], ['H', 'HIDE']];
  function drawKeyGuide() {
    if (!save.keyGuide || Input.touchUsed()) return;
    var ls = MOD ? 0.62 : 1, x = 4, y = uiH - (MOD ? 26 : 22), lines = [[], []];
    GUIDE.forEach(function (k, i) { lines[i < 3 ? 0 : 1].push(k); });
    lines.forEach(function (ln, r) {
      var xx = x, yy = y - (1 - r) * 9;
      ln.forEach(function (k) {
        Font.draw(uctx, k[0], xx, yy, MOD ? '#6FE9FF' : PAL.Y, ls); xx += Font.width(k[0], ls) + 3;
        Font.draw(uctx, k[1], xx, yy, MOD ? '#B8C6E0' : PAL.L, ls); xx += Font.width(k[1], ls) + 7;
      });
    });
  }

  function drawOver(title, sub) {
    var w = 240, h = 78, x = Math.round(uiW / 2 - w / 2), y = Math.round((uiH - 12) / 2 - h / 2);
    panel(x, y, w, h, PAL.r);
    ctr(title, y + 9, PAL.r, 2, PAL.R);
    ctr(sub, y + 30, PAL.W);
    ctr('SCORE ' + String(app.score).padStart(7, '0'), y + 42, PAL.Y);
    if (app.score > 0 && app.score >= save.hi && app.score > app.startHi) ctr('NEW HI-SCORE!', y + 53, blink(4) ? PAL.g : PAL.G);
    app.hits = [{ x: x, y: y, w: w, h: h, i: 0 }];
    if (app.overT > 1.2) ctr('PRESS ENTER', y + 65, blink(2) ? PAL.W : PAL.D);
  }

  // ------------------------------------------------------------------ main loop
  // 2026 interface: actions from the HTML menus
  UI26.init(ui26, {
    app: app, save: save, cheats: cheats, LEVELS: LEVELS, items: menuItems, anyCheat: anyCheat, touch: function () { return Input.touchUsed(); },
    hover: function (kind, i) { if (kind === 'level') app.levelSel = i; else if (app.sel !== i) app.sel = i; },
    act: function (kind, i, v) {
      Input.clearKeys();
      if (kind === 'item' || kind === 'dec' || kind === 'inc') {
        var it = menuItems()[i]; if (!it) return;
        app.sel = i;
        it.fn(kind === 'dec' ? -1 : kind === 'inc' ? 1 : undefined);
        if (kind !== 'item') Snd.play('menu');
      } else if (kind === 'style') setSkin(v);
      else if (kind === 'level') {
        app.levelSel = i;
        if (i < save.unlocked) { app.back = []; newGame(i); Snd.play('start'); } else Snd.play('bad');
      } else if (kind === 'back') goBack();
      else if (kind === 'start') { if (app.screen === 'intro') { app.screen = 'play'; app.acc = 0; Snd.play('start'); } }
      else if (kind === 'pause') { if (app.screen === 'play') { app.screen = 'pause'; app.sel = 0; app.back = []; Snd.stopFall(); Snd.play('select'); } }
    }
  });

  var last = performance.now();
  applySkin();

  // iOS Safari ignores user-scalable=no: block double-tap and pinch zoom ourselves, and undo any zoom that slips through
  (function () {
    var lastEnd = 0, vp = document.querySelector('meta[name=viewport]');
    function unzoom() {
      if (!vp || !window.visualViewport || window.visualViewport.scale <= 1.01) return;
      var c = vp.getAttribute('content'); vp.setAttribute('content', c + ', minimum-scale=1'); setTimeout(function () { vp.setAttribute('content', c); }, 50);
    }
    document.addEventListener('touchend', function (e) {
      var now = Date.now();
      if (now - lastEnd < 350 && e.cancelable) {
        e.preventDefault();                                      // stops the double-tap zoom...
        var t = e.target && e.target.closest && e.target.closest('[data-act]');
        if (t) t.click();                                        // ...but still counts the second tap on a button
      }
      lastEnd = now;
      setTimeout(unzoom, 400);
    }, { passive: false });
    ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (n) { document.addEventListener(n, function (e) { e.preventDefault(); }, { passive: false }); });
    document.addEventListener('dblclick', function (e) { e.preventDefault(); }, { passive: false });
    if (window.visualViewport) window.visualViewport.addEventListener('resize', function () { setTimeout(unzoom, 300); });
  })();

  // landscape only on touch devices: pause while upright, and on the first tap try to
  // go full screen and lock the orientation (only some browsers allow the lock)
  var portraitMQ = window.matchMedia ? window.matchMedia('(orientation: portrait) and (pointer: coarse)') : { matches: false };
  if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) {
    var tryLock = function () {
      document.removeEventListener('pointerdown', tryLock, true);
      var de = document.documentElement, rq = de.requestFullscreen || de.webkitRequestFullscreen;
      if (!rq || document.fullscreenElement) return;
      try {
        var pr = rq.call(de, { navigationUI: 'hide' });
        if (pr && pr.then) pr.then(function () { if (screen.orientation && screen.orientation.lock) return screen.orientation.lock('landscape'); }).catch(function () {});
      } catch (e) {}
    };
    document.addEventListener('pointerdown', tryLock, true);
  }
  function frame(now) {
    var dt = Math.min(0.1, (now - last) / 1000); last = now;
    app.t += dt;
    if (Input.hit(['KeyM']) && app.screen !== 'code') { save.sound = !save.sound; Snd.setEnabled(save.sound); persist(); toast('SOUND ' + onOff(save.sound), PAL.c); }
    if ((Input.hit(['KeyG']) && app.screen !== 'code') || Input.hit(['__style'])) toggleSkin(1);
    if (Input.hit(['KeyH']) && app.screen !== 'code') { save.keyGuide = !save.keyGuide; persist(); toast('KEY GUIDE ' + onOff(save.keyGuide) + (save.keyGuide ? '' : ' (H TO SHOW)'), PAL.c); }

    if (portraitMQ.matches && app.screen === 'play') { app.screen = 'pause'; app.sel = 0; app.back = []; Snd.stopFall(); }
    var g = app.game, scr = app.screen;
    // ---------------- update
    switch (scr) {
      case 'title': case 'options': case 'controls': case 'cheats': case 'confirm':
        if (scr !== 'title' && Input.hit(['Escape', 'Backspace'])) { goBack(); break; }
        if (scr === 'controls' && (Input.hit(['Enter', 'Space']) || Input.mouse.clicks.length)) { goBack(); break; }
        menuInput(menuItems());
        break;
      case 'levels':
        if (Input.hit(['Escape', 'Backspace'])) { goBack(); break; }
        updateLevels(); break;
      case 'code': updateCode(); break;
      case 'intro':
        app.introT += dt;
        if (Input.hit(['Escape'])) { app.screen = 'pause'; app.back = []; app.sel = 0; break; }
        if (app.introT > 0.35 && (Input.anyHit())) { app.screen = 'play'; app.acc = 0; Snd.play('start'); Input.mouse.clicks = []; }
        break;
      case 'play': updatePlay(dt); break;
      case 'pause':
        if (Input.hit(['Escape', 'KeyP']) || Input.hit(['__pause'])) { app.screen = 'play'; Snd.play('select'); break; }
        menuInput(menuItems());
        break;
      case 'gameover': case 'victory':
        app.overT += dt;
        if (app.overT > 1.2 && (Input.hit(['Enter', 'Space', 'Escape']) || Input.mouse.clicks.length)) toTitle();
        break;
    }

    // ---------------- 3D scene
    scr = app.screen; g = app.game;
    var scene = g, interactive = true, mode = cam.mode, hide = false;
    if (scr === 'title' || scr === 'levels' || scr === 'controls' || scr === 'cheats' && !g || scr === 'options' && !g || scr === 'confirm' && !g || scr === 'code' && !g) {
      updateDemo(dt); scene = app.demo; mode = 'orbit'; interactive = false; hide = true;
      cam.orbit = Math.sin(app.t * 0.12) * 0.55;
    } else if (scr === 'intro') { mode = 'tactical'; interactive = false; }
    else if (scr === 'gameover' || scr === 'victory') { interactive = false; }
    if (scr === 'pause' || scr === 'code' || scr === 'cheats' || scr === 'options' || scr === 'controls' || scr === 'confirm') interactive = interactive && scr === 'pause';
    if (scene) {
      updateCamera(dt, scene, mode, interactive);
      world.update(scene, scr === 'play' || scene === app.demo ? dt : 0);
      var shoulder = mode === 'shoulder' && !(cheats.freecam && scr === 'play');
      var tgt = scene.player ? [scene.player.cx + scene.player.ox, (H - 1) - (scene.player.cy + scene.player.oy) + 0.1, 0.1] : cam.look;
      var occ = world.computeOcclusion(scene, cam.eye, tgt, save.seeThrough && shoulder && !hide);
      world.prepare(scene, occ);
      var aspect = uiW / uiH;
      var proj = M4.persp(Math.PI / 3, aspect, 0.1, 300);
      var view = M4.lookAt(cam.eye, cam.look, [0, 1, 0]);
      world.drawDynamic(scene, scr === 'play' || scene === app.demo ? dt : 0, {
        hidePlayer: hide, camR: [view[0], view[4], view[8]], camU: [view[1], view[5], view[9]], focus: cam.look, eye: cam.eye
      });
      R.fog = cam.fog;
      R.bright = scr === 'pause' || scr === 'gameover' || scr === 'victory' ? (MINE ? 0.7 : 0.55) : hide ? (MINE ? 0.85 : MOD ? 0.6 : 0.5) : 1;
      R.eye = cam.eye; R.time = app.t; R.lights = world.lights; R.spot = world.spot;
      R.begin(M4.mul(proj, view));
      R.draw(world.stat);
      R.draw(world.dyn);
      if (MOD) { R.drawFx(world.shade, 'shade'); if (MINE) R.drawFx(world.dust, 'alpha'); R.drawFx(world.glow, 'add'); }
      R.end();
    }

    // ---------------- UI
    uctx.clearRect(0, 0, uiW + 1, uiH + 1);
    if (MINE) {
      app.hits = [];
      for (var ti = app.toasts.length - 1; ti >= 0; ti--) { app.toasts[ti].t -= dt; if (app.toasts[ti].t <= 0) app.toasts.splice(ti, 1); }
      UI26.render(scr);
    } else switch (scr) {
      case 'title': drawTitle(); break;
      case 'levels': drawLevels(); break;
      case 'controls': drawControls(); break;
      case 'cheats': drawCheats(); break;
      case 'options': drawOptions(); break;
      case 'pause': drawPause(); break;
      case 'confirm': drawConfirm(); break;
      case 'code': drawCode(); break;
      case 'intro': drawIntro(); break;
      case 'gameover': drawOver('GAME OVER', 'THE SENTINELS KEEP THE GOLD'); break;
      case 'victory': drawOver('VICTORY!', 'ALL 20 VAULTS EMPTIED'); break;
    }
    if (!MINE && g && scr !== 'title' && scr !== 'levels') scoreBar();
    if (!MINE && scr === 'play' && g && !cheats.freecam) drawKeyGuide();
    if (!MINE && scr === 'play' && g) {
      if (g.exitOpen && g.state === 'play' && blink(2)) ctr('CLIMB TO THE TOP!', 6 + app.toasts.length * 10, PAL.g, 1, PAL.K);
      if (cheats.freecam) txt('FREE CAMERA', 4, 4, PAL.m);
      if (g.state === 'won') ctr('VAULT CLEARED!', Math.round(uiH * 0.3), PAL.Y, 2, PAL.N);
    }
    if (!MINE) drawToasts(dt);

    // touch pad visibility
    var showTouch = (save.touch === 'on' || (save.touch === 'auto' && Input.touchUsed())) && (scr === 'play' || (scr === 'intro' && !MINE));
    touchPad.style.display = showTouch ? 'block' : 'none';

    Input.endFrame();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  Snd.play('title');
  window.BR = { app: app, cheats: cheats, cam: cam, save: save, startLevel: startLevel, newGame: newGame };
})();
