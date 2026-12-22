/* 2026 style user interface: menus, HUD, level cards and notifications built as HTML/CSS
   over the 3D view (frosted glass, icons, mini-maps, toggles, transitions).
   It renders from the same app state and menu items as the canvas UI used by 1983 and Y2K. */
(function (root) {
  'use strict';
  var el = null, scrEl = null, hudEl = null, toastEl = null, bannerEl = null, api = null, active = false;
  var last = { scr: '', hud: '', toast: '', banner: '' };
  var maps = {};

  // ------------------------------------------------------------------ icons (inline SVG)
  function svg(d, extra) { return '<svg viewBox="0 0 24 24" aria-hidden="true"' + (extra || '') + '>' + d + '</svg>'; }
  var IC = {
    play: svg('<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>'),
    resume: svg('<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>'),
    cont: svg('<path d="M5 5.5v13l8-6.5zM13 5.5v13l8-6.5z" fill="currentColor"/>'),
    grid: svg('<rect x="4" y="4" width="7" height="7" rx="2" fill="currentColor"/><rect x="13" y="4" width="7" height="7" rx="2" fill="currentColor" opacity=".7"/><rect x="4" y="13" width="7" height="7" rx="2" fill="currentColor" opacity=".7"/><rect x="13" y="13" width="7" height="7" rx="2" fill="currentColor" opacity=".45"/>'),
    keys: svg('<rect x="2.5" y="6" width="19" height="12" rx="3" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M6 10h1.5M9.5 10H11M13 10h1.5M16.5 10H18M7 14h10" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'),
    spark: svg('<path d="M12 2.5l2.2 6.3 6.3 2.2-6.3 2.2L12 19.5l-2.2-6.3L3.5 11l6.3-2.2z" fill="currentColor"/><circle cx="19" cy="19" r="1.6" fill="currentColor"/>'),
    gear: svg('<path d="M12 8.5a3.5 3.5 0 100 7 3.5 3.5 0 000-7z" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'),
    palette: svg('<path d="M12 3a9 9 0 100 18c1.2 0 1.8-.9 1.4-1.9-.5-1.1.2-2.1 1.4-2.1H17a4 4 0 004-4c0-5.5-4-10-9-10z" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="7.5" cy="11" r="1.4" fill="currentColor"/><circle cx="10.5" cy="7" r="1.4" fill="currentColor"/><circle cx="15" cy="7.5" r="1.4" fill="currentColor"/>'),
    restart: svg('<path d="M5 12a7 7 0 107-7H8" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><path d="M9.5 2.5L6.5 5l3 2.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>'),
    camera: svg('<path d="M4 8h3l1.5-2h7L17 8h3v11H4z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><circle cx="12" cy="13" r="3.2" fill="none" stroke="currentColor" stroke-width="1.8"/>'),
    exit: svg('<path d="M10 5H5v14h5M14 8l4 4-4 4M18 12H9" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>'),
    back: svg('<path d="M14.5 5.5L8 12l6.5 6.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'),
    chevL: svg('<path d="M14.5 6L8.5 12l6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'),
    chevR: svg('<path d="M9.5 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'),
    lock: svg('<rect x="5" y="10.5" width="14" height="10" rx="2.5" fill="currentColor"/><path d="M8 10.5V8a4 4 0 018 0v2.5" fill="none" stroke="currentColor" stroke-width="2"/>'),
    sound: svg('<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/><path d="M15.5 9a4 4 0 010 6M18 6.5a7.5 7.5 0 010 11" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'),
    trash: svg('<path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>'),
    full: svg('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>'),
    eye: svg('<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="2.8" fill="currentColor"/>'),
    hand: svg('<path d="M8 13V6.5a1.5 1.5 0 013 0V12M11 11V4.5a1.5 1.5 0 013 0V11M14 11V6a1.5 1.5 0 013 0v7.5c0 4-2.5 6.5-6 6.5-2.5 0-4-1.2-5.2-3.2L4 13.5a1.4 1.4 0 012.3-1.5L8 14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>'),
    mouse: svg('<rect x="6.5" y="3" width="11" height="18" rx="5.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 7v3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'),
    nugget: svg('<path d="M4 15.5l3-6.5 5-2.5 5.5 1.5 3 5-2 5-6.5 1.5L6 19z" fill="url(#gg)"/><path d="M8 10.5l3.5-1.5 2 2" fill="none" stroke="#fff6d0" stroke-width="1.3" stroke-linecap="round" opacity=".9"/><defs><linearGradient id="gg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE9A3"/><stop offset=".55" stop-color="#F7B731"/><stop offset="1" stop-color="#B9740F"/></linearGradient></defs>'),
    helmet: svg('<path d="M3.5 16.5a8.5 8.5 0 0117 0z" fill="#F2B705"/><rect x="2" y="16" width="20" height="2.6" rx="1.3" fill="#D79A00"/><rect x="10.3" y="6.2" width="3.4" height="4" rx="1" fill="#FFF3C4"/>'),
    robot: svg('<rect x="5" y="7" width="14" height="11" rx="3" fill="currentColor"/><rect x="7.5" y="10.5" width="9" height="3" rx="1.5" fill="#1a0a0a"/><circle cx="12" cy="12" r="1.2" fill="#FF3B2F"/><path d="M12 7V4" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="3.5" r="1.3" fill="#FF3B2F"/>'),
    trophy: svg('<path d="M7 4h10v4a5 5 0 01-10 0zM7 6H4a3 3 0 003 4M17 6h3a3 3 0 01-3 4M12 13v4M8.5 20h7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>'),
    pause: svg('<rect x="6.5" y="5" width="4" height="14" rx="1.4" fill="currentColor"/><rect x="13.5" y="5" width="4" height="14" rx="1.4" fill="currentColor"/>')
  };
  function iconFor(label) {
    var L = label.toUpperCase();
    if (L.indexOf('START NEW') === 0) return IC.play;
    if (L.indexOf('CONTINUE') === 0) return IC.cont;
    if (L.indexOf('SELECT LEVEL') === 0) return IC.grid;
    if (L.indexOf('CONTROLS') === 0) return IC.keys;
    if (L.indexOf('CHEAT') === 0) return IC.spark;
    if (L.indexOf('OPTIONS') === 0) return IC.gear;
    if (L.indexOf('STYLE') === 0) return IC.palette;
    if (L.indexOf('RESUME') === 0) return IC.resume;
    if (L.indexOf('RESTART') === 0) return IC.restart;
    if (L.indexOf('VIEW') === 0) return IC.camera;
    if (L.indexOf('QUIT') === 0) return IC.exit;
    if (L.indexOf('BACK') === 0) return IC.back;
    if (L.indexOf('SOUND') === 0) return IC.sound;
    if (L.indexOf('RESOLUTION') === 0 || L.indexOf('PIXELS') === 0) return IC.eye;
    if (L.indexOf('MOUSE') === 0 || L.indexOf('INVERT') === 0) return IC.mouse;
    if (L.indexOf('SEE-THROUGH') === 0) return IC.eye;
    if (L.indexOf('TOUCH') === 0) return IC.hand;
    if (L.indexOf('TOGGLE FULL') === 0) return IC.full;
    if (L.indexOf('RESET') === 0) return IC.trash;
    if (L.indexOf('TYPE A CODE') === 0) return IC.keys;
    return IC.chevR;
  }

  // ------------------------------------------------------------------ text helpers
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function sentence(s) {
    s = String(s).toLowerCase().replace(/\s+/g, ' ').trim();
    s = s.replace(/\b(hi|ok|y2k)\b/g, function (m) { return m.toUpperCase(); });
    return s.charAt(0).toUpperCase() + s.slice(1);
  }
  function split(label) {
    var i = label.indexOf(': ');
    if (i < 0) return { name: sentence(label), value: null };
    return { name: sentence(label.slice(0, i)), value: label.slice(i + 2).trim() };
  }
  function num(n) { return Number(n).toLocaleString('en-US'); }

  // ------------------------------------------------------------------ level mini-maps
  function miniMap(i) {
    if (maps[i]) return maps[i];
    var L = api.LEVELS[i], c = document.createElement('canvas'), S = 6, W = Core.W, H = Core.H;
    c.width = W * S; c.height = H * S;
    var x = c.getContext('2d');
    var bg = x.createLinearGradient(0, 0, 0, c.height); bg.addColorStop(0, '#1b1512'); bg.addColorStop(1, '#0c0908');
    x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height);
    for (var r = 0; r < H; r++) for (var q = 0; q < W; q++) {
      var ch = (L.map[r] || '')[q] || ' ', px = q * S, py = r * S;
      if (ch === '#' || ch === 'X') { x.fillStyle = '#B4602F'; x.fillRect(px, py, S, S - 1); x.fillStyle = '#D9824A'; x.fillRect(px, py, S, 1); }
      else if (ch === '@') { x.fillStyle = '#5B6270'; x.fillRect(px, py, S, S); x.fillStyle = '#7E8696'; x.fillRect(px, py, S, 1); }
      else if (ch === 'H') { x.fillStyle = '#C79A5B'; x.fillRect(px + 1, py, 1, S); x.fillRect(px + S - 2, py, 1, S); x.fillRect(px + 1, py + 2, S - 2, 1); }
      else if (ch === '-') { x.fillStyle = '#9AA0A8'; x.fillRect(px, py + 1, S, 1); }
      else if (ch === '$') { x.fillStyle = '#FFCF4A'; x.beginPath(); x.arc(px + S / 2, py + S / 2 + 0.5, S / 2 - 0.6, 0, 7); x.fill(); }
      else if (ch === 'E') { x.fillStyle = '#FF4A3A'; x.fillRect(px + 1, py + 1, S - 2, S - 2); }
      else if (ch === 'P') { x.fillStyle = '#58D7FF'; x.fillRect(px + 1, py, S - 2, S); }
    }
    maps[i] = c.toDataURL();
    return maps[i];
  }

  // ------------------------------------------------------------------ building blocks
  function menuList(items, opts) {
    opts = opts || {};
    var h = '<div class="menu' + (opts.cls ? ' ' + opts.cls : '') + '">';
    items.forEach(function (it, i) {
      var sel = i === api.app.sel ? ' sel' : '';
      if (it.cheat) {
        var st = it.state, ctl;
        if (st === 'ON' || st === 'OFF') ctl = '<span class="switch' + (st === 'ON' ? ' on' : '') + '"><i></i></span>';
        else if (st) ctl = '<span class="stepper"><b data-act="dec" data-i="' + i + '">' + IC.chevL + '</b><em>' + esc(st) + '</em><b data-act="inc" data-i="' + i + '">' + IC.chevR + '</b></span>';
        else ctl = '<span class="use">Use</span>';
        h += '<div class="mi cheat' + sel + '" data-act="item" data-i="' + i + '"><code>' + esc(it.code) + '</code><span class="lb">' + esc(sentence(it.desc)) + '</span>' + ctl + '</div>';
        return;
      }
      var sp = split(it.label), val = '';
      if (sp.name.indexOf('Style') === 0 && sp.value) {
        var cur = api.save.skin;
        val = '<span class="seg">' + [['1983', '1983'], ['y2k', 'Y2K'], ['2026', '2026']].map(function (o) {
          return '<b class="' + (cur === o[0] ? 'on' : '') + '" data-act="style" data-v="' + o[0] + '">' + o[1] + '</b>';
        }).join('') + '</span>';
      } else if (sp.value !== null) {
        var v = sentence(sp.value);
        if (v === 'On' || v === 'Off') val = '<span class="switch' + (v === 'On' ? ' on' : '') + '"><i></i></span>';
        else val = '<span class="stepper"><b data-act="dec" data-i="' + i + '">' + IC.chevL + '</b><em>' + esc(v) + '</em><b data-act="inc" data-i="' + i + '">' + IC.chevR + '</b></span>';
      }
      var name = sp.value !== null || sp.name.indexOf('Style') === 0 ? sp.name : sentence(it.label);
      if (name.indexOf('Continue at level') === 0) name = 'Continue — level ' + it.label.replace(/\D+/g, '');
      if (name.indexOf('Restart level') === 0) name = 'Restart level <small>costs a life</small>';
      h += '<div class="mi' + sel + (it.label === 'BACK' ? ' backrow' : '') + '" data-act="item" data-i="' + i + '"><span class="ic">' + iconFor(it.label) + '</span><span class="lb">' + (name.indexOf('<small>') > 0 ? name : esc(name)) + '</span>' + val + (sp.value === null && it.label !== 'BACK' ? '<span class="go">' + IC.chevR + '</span>' : '') + '</div>';
    });
    return h + '</div>';
  }
  function header(title, sub) {
    return '<header class="hd"><div class="back" data-act="back">' + IC.back + '</div><div><h2>' + esc(title) + '</h2>' + (sub ? '<p>' + esc(sub) + '</p>' : '') + '</div></header>';
  }
  function kbd(s) { return s.split(' ').map(function (k) { return '<kbd>' + esc(k) + '</kbd>'; }).join(''); }

  // ------------------------------------------------------------------ screens
  // shown on the title screen when playing with a keyboard
  function howTo() {
    var rows = [['← → ↑ ↓', 'Run, climb and hang (or WASD)'], ['Z X', 'Dig down-left / down-right'], ['Space', 'Dig the way you face'],
      ['Q E', 'Turn the camera'], ['Tab', 'Whole-vault view'], ['Esc', 'Pause'], ['H', 'Show / hide key guide']];
    return '<div class="card howto"><h3>' + IC.keys + 'How to play</h3>' +
      '<p class="goal">Take every nugget, trap the robots in holes, then climb the escape ladder out the top.</p>' +
      '<div class="krows">' + rows.map(function (r) { return '<div class="kr"><span class="ks">' + kbd(r[0]) + '</span><span>' + esc(r[1]) + '</span></div>'; }).join('') + '</div>' +
      '<p class="mouse">' + IC.mouse + 'Mouse: drag to turn, left / right click to dig</p></div>';
  }

  function title() {
    var a = api.app, s = api.save;
    return '<div class="title">' +
      '<div class="brand"><div class="eyebrow">A descent into the sunken vaults</div>' +
      '<h1><span class="w1">Bullion</span><span class="w2">Run</span><span class="tag3d">3D</span></h1>' +
      '<div class="by">Dig. Trap. Escape. &nbsp;·&nbsp; 20 hand-built vaults</div></div>' +
      (api.touch() ? '<div class="card menu-card">' + menuList(api.items()) + '</div>'
        : '<div class="title-row"><div class="card menu-card">' + menuList(api.items()) + '</div>' + howTo() + '</div>') +
      '<div class="chips"><span class="chip">' + IC.trophy + ' Best <b>' + num(s.hi) + '</b></span><span class="chip">' + IC.grid + ' Vaults open <b>' + s.unlocked + ' / ' + api.LEVELS.length + '</b></span></div>' +
      '</div>' +
      '<footer class="hints">' + kbd('↑ ↓') + ' Navigate ' + kbd('Enter') + ' Select ' + kbd('G') + ' Style ' + kbd('M') + ' Sound ' + (s.sound ? 'on' : 'off') + '<span class="copy">© 2026 · An original game</span></footer>';
  }

  function levels() {
    var a = api.app, s = api.save, h = '<div class="page levels">' + header('Select a vault', 'Clear a vault to unlock the next one') + '<div class="lgrid">';
    for (var i = 0; i < api.LEVELS.length; i++) {
      var L = api.LEVELS[i], open = i < s.unlocked, sel = i === a.levelSel, p = Core.parseLevel(L);
      h += '<div class="lcard' + (sel ? ' sel' : '') + (open ? '' : ' locked') + '" data-act="level" data-i="' + i + '">' +
        '<div class="thumb"><img src="' + miniMap(i) + '" alt="">' + (open ? '' : '<span class="lk">' + IC.lock + '</span>') + '</div>' +
        '<div class="meta"><span class="n">' + String(i + 1).padStart(2, '0') + '</span><span class="nm">' + esc(open ? sentence(L.name) : 'Locked') + '</span></div>' +
        '<div class="ct"><span>' + IC.nugget + p.gold.length + '</span><span>' + IC.robot + p.guards.length + '</span></div></div>';
    }
    return h + '</div><footer class="hints">' + kbd('← → ↑ ↓') + ' Choose ' + kbd('Enter') + ' Play ' + kbd('Esc') + ' Back</footer></div>';
  }

  var CTRL = [
    ['← → ↑ ↓', 'Run, climb ladders and move along pipes (or WASD)'],
    ['↓', 'Let go of a pipe and drop'],
    ['Z', 'Dig down to the left (or J)'],
    ['X', 'Dig down to the right (or K)'],
    ['Space', 'Dig the way you are facing'],
    ['Q E', 'Turn the camera'], ['R F', 'Tilt the camera'], ['− =', 'Zoom (or mouse wheel)'],
    ['Tab', 'Tactical view of the whole vault (or C)'], ['V', 'Reset the camera'],
    ['G', 'Switch style: 1983 · Y2K · 2026'], ['M', 'Sound on / off'], ['H', 'Show / hide the key guide'], ['Esc', 'Pause (or P)'], ['`', 'Type a cheat code']
  ];
  function controls() {
    var h = '<div class="page controls">' + header('Controls & rules', 'No jumping — only digging') + '<div class="cols"><div class="card"><h3>' + IC.keys + 'Keyboard</h3><div class="krows">';
    CTRL.forEach(function (c) { h += '<div class="kr"><span class="ks">' + kbd(c[0]) + '</span><span>' + esc(c[1]) + '</span></div>'; });
    h += '</div><h3>' + IC.mouse + 'Mouse & touch</h3><p class="dim">Drag to orbit the camera, wheel or pinch to zoom. Left click digs left, right click digs right. Touch screens get an on-screen pad and dig buttons.</p></div>';
    h += '<div class="card rules"><h3>' + IC.nugget + 'How to play</h3><ul>' +
      '<li>Collect <b>every nugget</b> in the vault. A hidden escape ladder then appears — climb it off the top.</li>' +
      '<li>Dig holes in <b>soft earth</b> to the side below you. Holes refill after a few seconds and crush whatever is inside.</li>' +
      '<li><b>Iron-plated granite</b> cannot be dug. Some earth is a <b>false floor</b> and gives way underfoot.</li>' +
      '<li><b>Security robots</b> chase you. Trap them in holes and you can walk across their heads. A crushed robot is rebuilt at the top.</li>' +
      '<li>Robots pick up nuggets and drop them somewhere else — a trapped robot gives its nugget back.</li>' +
      '<li>Each cleared vault earns an extra life.</li></ul></div></div>' +
      '<footer class="hints">' + kbd('Esc') + ' Back</footer></div>';
    return h;
  }

  function cheatsScr() {
    return '<div class="page cheats">' + header('Cheat codes', 'Toggle here, or press ` during play and type a code') + '<div class="card wide">' + menuList(api.items(), { cls: 'cheatlist' }) + '</div></div>';
  }
  function options() {
    return '<div class="page options">' + header('Options', '← → changes a value') + '<div class="card narrow">' + menuList(api.items()) + '</div></div>';
  }
  function pause() {
    return '<div class="modal"><div class="card narrow"><div class="mh">' + IC.pause + '<h2>Paused</h2></div>' + menuList(api.items()) + '</div></div>';
  }
  function confirm() {
    var it = api.items(), a = api.app;
    return '<div class="modal"><div class="card confirm"><h2>' + esc(sentence(a.confirm ? a.confirm.text : 'Are you sure?')) + '</h2><div class="row">' +
      it.map(function (x, i) { return '<div class="btn' + (i === a.sel ? ' sel' : '') + (x.label === 'YES' ? ' danger' : '') + '" data-act="item" data-i="' + i + '">' + sentence(x.label) + '</div>'; }).join('') + '</div></div></div>';
  }
  function code() {
    return '<div class="modal"><div class="card code"><div class="mh">' + IC.spark + '<h2>Enter a cheat code</h2></div><div class="codebox">' + esc(api.app.code) + '<i class="caret"></i></div><p class="dim">' + kbd('Enter') + ' Apply ' + kbd('Esc') + ' Cancel</p></div></div>';
  }
  function intro() {
    var a = api.app, g = a.game, L = api.LEVELS[a.level];
    return '<div class="modal soft"><div class="card intro"><div class="eyebrow">Vault ' + String(a.level + 1).padStart(2, '0') + ' of ' + api.LEVELS.length + '</div><h2 class="big">' + esc(sentence(L.name)) + '</h2>' +
      '<div class="ibody"><img class="imap" src="' + miniMap(a.level) + '" alt=""><div class="iside">' +
      '<div class="stats"><span>' + IC.nugget + '<b>' + g.goldTotal + '</b> nuggets</span><span>' + IC.robot + '<b>' + g.guards.length + '</b> robots</span><span>' + IC.helmet + '<b>' + (api.cheats.infiniteLives ? '∞' : a.lives) + '</b> lives</span></div>' +
      '<p class="goal">Take every nugget, then climb the escape ladder out the top.</p>' +
      (api.touch()
        ? '<div class="ikeys"><span>' + kbd('◀ ▶ ▲ ▼') + 'Run &amp; climb</span><span>' + kbd('DIG') + 'Dig left / right</span><span>' + kbd('Drag') + 'Turn camera</span></div>'
        : '<div class="ikeys"><span>' + kbd('← → ↑ ↓') + 'Run &amp; climb</span><span>' + kbd('Z X') + 'Dig left / right</span><span>' + kbd('Q E') + 'Turn camera</span>' +
          '<span>' + kbd('Tab') + 'Whole-vault view</span><span>' + kbd('Esc') + 'Pause</span><span>' + kbd('H') + 'Key guide</span></div>') +
      '<div class="btn primary" data-act="start">' + IC.play + 'Start</div><p class="dim pulse">' + (api.touch() ? 'Tap to begin' : 'Press any key to begin') + '</p></div></div></div></div>';
  }
  function over(win) {
    var a = api.app, s = api.save, best = a.score > 0 && a.score >= s.hi && a.score > a.startHi;
    return '<div class="modal"><div class="card over ' + (win ? 'win' : 'lose') + '"><div class="mh">' + (win ? IC.trophy : IC.robot) + '<h2 class="big">' + (win ? 'Victory' : 'Game over') + '</h2></div>' +
      '<p>' + (win ? 'All ' + api.LEVELS.length + ' vaults emptied. The mine is yours.' : 'The robots keep the gold — this time.') + '</p>' +
      '<div class="score"><span>Final score</span><b>' + num(a.score) + '</b>' + (best ? '<em>New best!</em>' : '') + '</div>' +
      '<div class="btn primary' + (a.overT > 1.2 ? '' : ' wait') + '" data-act="item" data-i="0">' + IC.back + 'Back to title</div></div></div>';
  }

  // ------------------------------------------------------------------ HUD, toasts, banners
  function hud(scr) {
    var a = api.app, g = a.game;
    if (!g || scr === 'title' || scr === 'levels') return '';
    var L = api.LEVELS[a.level], total = g.goldTotal || 1, left = g.goldLeftCount, pct = Math.round((1 - left / total) * 100);
    var lives = api.cheats.infiniteLives ? '<span class="inf">∞</span>' : '';
    if (!api.cheats.infiniteLives) for (var i = 0; i < Math.min(a.lives, 8); i++) lives += IC.helmet;
    if (!api.cheats.infiniteLives && a.lives > 8) lives += '<span class="more">+' + (a.lives - 8) + '</span>';
    return '<div class="hud-l"><div class="glass score"><span class="lbl">Score</span><b>' + num(a.score) + '</b><span class="lbl">Best ' + num(Math.max(api.save.hi, a.score)) + '</span></div>' +
      '<div class="glass lives">' + lives + '</div></div>' +
      '<div class="hud-r"><div class="glass lvl"><span class="lbl">Vault ' + (a.level + 1) + '</span><b>' + esc(sentence(L.name)) + '</b></div>' +
      '<div class="glass gold' + (g.exitOpen ? ' open' : '') + '">' + IC.nugget + (g.exitOpen ? '<b>Exit open</b>' : '<b>' + left + '</b><span class="lbl">left</span>') +
      '<div class="bar"><i style="width:' + (g.exitOpen ? 100 : pct) + '%"></i></div></div>' +
      (api.anyCheat() ? '<div class="glass cheat">' + IC.spark + 'Cheats on</div>' : '') +
      (scr === 'play' ? '<div class="glass pbtn" data-act="pause">' + IC.pause + '</div>' : '') + '</div>' +
      (scr === 'play' && api.save.keyGuide && !api.touch() && !api.cheats.freecam ? '<div class="glass keyguide">' +
        [['← → ↑ ↓', 'Move'], ['Z X', 'Dig'], ['Q E', 'Camera'], ['Tab', 'Map'], ['Esc', 'Pause'], ['H', 'Hide']].map(function (k) { return '<span>' + kbd(k[0]) + k[1] + '</span>'; }).join('') + '</div>' : '');
  }
  function banner(scr) {
    var g = api.app.game;
    if (scr !== 'play' || !g) return '';
    if (g.state === 'won') return '<div class="ban big">Vault cleared!</div>';
    if (g.exitOpen && g.state === 'play') return '<div class="ban">Climb the escape ladder to the top!</div>';
    if (api.cheats.freecam) return '<div class="ban small">Free camera · WASD R F</div>';
    return '';
  }
  function toasts() {
    return api.app.toasts.map(function (t) { return '<div class="toast">' + esc(sentence(t.text)) + '</div>'; }).join('');
  }

  // ------------------------------------------------------------------ main entry points
  function render(scr) {
    if (!active) return;
    var h = '';
    switch (scr) {
      case 'title': h = title(); break;
      case 'levels': h = levels(); break;
      case 'controls': h = controls(); break;
      case 'cheats': h = cheatsScr(); break;
      case 'options': h = options(); break;
      case 'pause': h = pause(); break;
      case 'confirm': h = confirm(); break;
      case 'code': h = code(); break;
      case 'intro': h = intro(); break;
      case 'gameover': h = over(false); break;
      case 'victory': h = over(true); break;
    }
    h = '<div class="scr s-' + scr + '">' + h + '</div>';
    if (h !== last.scr) { scrEl.innerHTML = h; last.scr = h; var sel = scrEl.querySelector('.mi.sel, .lcard.sel'); if (sel && sel.scrollIntoView) sel.scrollIntoView({ block: 'nearest' }); }
    var hh = hud(scr);
    if (hh !== last.hud) { hudEl.innerHTML = hh; last.hud = hh; }
    var tt = toasts();
    if (tt !== last.toast) { toastEl.innerHTML = tt; last.toast = tt; }
    var bb = banner(scr);
    if (bb !== last.banner) { bannerEl.innerHTML = bb; last.banner = bb; }
    el.className = 'on scr-' + scr + (api.app.game ? ' ingame' : '');
  }

  function onClick(e) {
    var t = e.target.closest('[data-act]');
    if (!t || !active) return;
    e.preventDefault(); e.stopPropagation();
    if (root.Snd) Snd.init();
    var act = t.getAttribute('data-act'), i = +t.getAttribute('data-i');
    api.act(act, i, t.getAttribute('data-v'));
  }
  function onOver(e) {
    var t = e.target.closest('[data-i]');
    if (!t || !active) return;
    var act = t.getAttribute('data-act'), i = +t.getAttribute('data-i');
    if (act === 'item' || act === 'dec' || act === 'inc') api.hover('item', i);
    else if (act === 'level') api.hover('level', i);
  }

  function init(container, a) {
    el = container; api = a;
    el.innerHTML = '<div class="hud"></div><div class="banners"></div><div class="toasts"></div><div class="screen"></div>';
    hudEl = el.querySelector('.hud'); bannerEl = el.querySelector('.banners'); toastEl = el.querySelector('.toasts'); scrEl = el.querySelector('.screen');
    el.addEventListener('click', onClick);
    el.addEventListener('contextmenu', function (e) { if (e.target.closest('[data-act]')) e.preventDefault(); });
    el.addEventListener('mouseover', onOver);
  }
  function setActive(on) {
    active = !!on;
    if (!el) return;
    if (!active) { el.className = ''; scrEl.innerHTML = hudEl.innerHTML = toastEl.innerHTML = bannerEl.innerHTML = ''; last = { scr: '', hud: '', toast: '', banner: '' }; }
  }

  root.UI26 = { init: init, render: render, setActive: setActive, isActive: function () { return active; } };
})(this);
