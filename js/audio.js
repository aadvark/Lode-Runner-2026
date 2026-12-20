/* PC-speaker style sound effects, synthesised live with square waves (WebAudio).
   Every sound here is original; nothing is sampled. */
(function (root) {
  'use strict';
  var ctx = null, master = null, enabled = true, fallOsc = null, fallGain = null;
  var lastTick = {};

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = enabled ? 0.16 : 0;
    // gentle low-pass to take the harsh edge off, like a cheap speaker cone
    var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5200;
    master.connect(lp); lp.connect(ctx.destination);
  }

  function setEnabled(on) {
    enabled = !!on;
    if (master) master.gain.setValueAtTime(enabled ? 0.16 : 0, ctx.currentTime);
    if (!enabled) stopFall();
  }

  // play a list of [freq, duration, (slideTo)] notes back to back
  function seq(notes, opts) {
    if (!ctx || !enabled) return;
    opts = opts || {};
    var t = ctx.currentTime + 0.005, vol = opts.vol || 0.5, type = opts.type || 'square';
    for (var i = 0; i < notes.length; i++) {
      var n = notes[i], f = n[0], d = n[1];
      if (f > 0) {
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = type;
        o.frequency.setValueAtTime(f, t);
        if (n[2]) o.frequency.exponentialRampToValueAtTime(Math.max(20, n[2]), t + d);
        g.gain.setValueAtTime(vol, t);
        g.gain.setValueAtTime(vol, t + d * 0.85);
        g.gain.linearRampToValueAtTime(0, t + d);
        o.connect(g); g.connect(master);
        o.start(t); o.stop(t + d + 0.01);
      }
      t += d;
    }
  }

  // stepped random "buzz" - the speaker being toggled erratically
  function buzz(f0, f1, dur, steps, vol) {
    if (!ctx || !enabled) return;
    var t = ctx.currentTime + 0.005, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'square';
    for (var i = 0; i < steps; i++) {
      var k = i / steps, f = f0 + (f1 - f0) * k;
      o.frequency.setValueAtTime(f * (0.7 + Math.random() * 0.6), t + dur * k);
    }
    g.gain.setValueAtTime(vol || 0.4, t); g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  }

  function rate(name, gap) {
    var now = ctx ? ctx.currentTime : 0;
    if (lastTick[name] && now - lastTick[name] < gap) return false;
    lastTick[name] = now; return true;
  }

  function startFall() {
    if (!ctx || !enabled || fallOsc) return;
    fallOsc = ctx.createOscillator(); fallGain = ctx.createGain();
    fallOsc.type = 'square';
    fallOsc.frequency.setValueAtTime(1400, ctx.currentTime);
    fallOsc.frequency.exponentialRampToValueAtTime(180, ctx.currentTime + 2.2);
    fallGain.gain.setValueAtTime(0.18, ctx.currentTime);
    fallOsc.connect(fallGain); fallGain.connect(master); fallOsc.start();
  }
  function stopFall() {
    if (!fallOsc) return;
    try { fallGain.gain.setValueAtTime(0, ctx.currentTime); fallOsc.stop(ctx.currentTime + 0.02); } catch (e) {}
    fallOsc = null; fallGain = null;
  }

  var SFX = {
    gold: function () { seq([[988, 0.035], [1319, 0.035], [1760, 0.05], [2637, 0.06]], { vol: 0.45 }); },
    dig: function () { buzz(520, 90, 0.22, 14, 0.45); },
    digFail: function () { if (rate('df', 0.25)) seq([[110, 0.05]], { vol: 0.3 }); },
    regen: function () { if (rate('rg', 0.05)) seq([[90, 0.05, 420]], { vol: 0.28 }); },
    climb: function () { if (rate('cl', 0.09)) seq([[lastTick.cf = lastTick.cf === 700 ? 560 : 700, 0.018]], { vol: 0.22 }); },
    step: function () { if (rate('st', 0.16)) seq([[lastTick.sf = lastTick.sf === 150 ? 120 : 150, 0.012]], { vol: 0.25 }); },
    barStep: function () { if (rate('bs', 0.13)) seq([[lastTick.bf = lastTick.bf === 1250 ? 1050 : 1250, 0.015]], { vol: 0.16 }); },
    trap: function () { seq([[392, 0.06], [0, 0.02], [262, 0.06], [196, 0.09]], { vol: 0.4 }); },
    guardDie: function () { buzz(900, 60, 0.4, 22, 0.4); },
    guardGold: function () { seq([[660, 0.03], [440, 0.04]], { vol: 0.2 }); },
    goldDrop: function () { seq([[440, 0.03], [660, 0.04]], { vol: 0.18 }); },
    death: function () {
      stopFall();
      var n = [];
      for (var i = 0; i < 14; i++) { n.push([880 - i * 50, 0.045]); n.push([660 - i * 40, 0.035]); }
      n.push([110, 0.25, 40]);
      seq(n, { vol: 0.45 });
    },
    reveal: function () { seq([[262, 0.05], [330, 0.05], [392, 0.05], [523, 0.05], [659, 0.05], [784, 0.05], [1047, 0.12]], { vol: 0.4 }); },
    win: function () {
      stopFall();
      seq([[523, 0.09], [659, 0.09], [784, 0.09], [1047, 0.18], [0, 0.05], [784, 0.09], [1047, 0.3]], { vol: 0.45 });
    },
    gameOver: function () {
      seq([[392, 0.22], [370, 0.22], [349, 0.22], [330, 0.4], [0, 0.1], [262, 0.18], [247, 0.18], [196, 0.6, 98]], { vol: 0.45 });
    },
    extraLife: function () { seq([[784, 0.06], [988, 0.06], [1175, 0.06], [1568, 0.12]], { vol: 0.35 }); },
    menu: function () { seq([[880, 0.02]], { vol: 0.25 }); },
    select: function () { seq([[660, 0.03], [990, 0.05]], { vol: 0.3 }); },
    cheat: function () { seq([[1200, 0.04], [600, 0.04], [1200, 0.04], [1800, 0.08]], { vol: 0.35 }); },
    bad: function () { seq([[150, 0.12], [100, 0.15]], { vol: 0.35 }); },
    start: function () { seq([[392, 0.07], [523, 0.07], [659, 0.07], [784, 0.14]], { vol: 0.38 }); },
    title: function () { seq([[262, 0.1], [0, 0.03], [262, 0.06], [392, 0.1], [523, 0.2], [0, 0.05], [494, 0.08], [523, 0.25]], { vol: 0.35 }); }
  };

  root.Snd = {
    init: init, setEnabled: setEnabled, isEnabled: function () { return enabled; },
    play: function (name) { if (SFX[name]) { try { SFX[name](); } catch (e) {} } },
    startFall: startFall, stopFall: stopFall
  };
})(this);
