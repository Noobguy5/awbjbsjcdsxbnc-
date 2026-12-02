/* =========================================================================
   Gathered Light — ambient life
   -------------------------------------------------------------------------
   One 2D canvas behind the 3D book carries every drifting thing: petals,
   bokeh, twinkles and a few butterflies. Sprites are pre-rendered once and
   reused; the particle pool never grows, so the cost stays flat.
   ========================================================================= */
(function () {
  'use strict';

  var A = (window.ALBUM = window.ALBUM || {});

  var PETAL_MAX = 30;
  var BOKEH_MAX = 16;
  var SPARK_MAX = 18;
  var FLY_MAX = 4;

  function rnd(a, b) { return a + Math.random() * (b - a); }

  /* ------------------------------------------------------------- sprites */
  function petalSprite(color) {
    var s = 96;
    var c = document.createElement('canvas');
    c.width = c.height = s;
    var ctx = c.getContext('2d');
    var g = ctx.createRadialGradient(s * 0.42, s * 0.34, 2, s * 0.5, s * 0.5, s * 0.5);
    g.addColorStop(0, color[0]);
    g.addColorStop(0.6, color[1]);
    g.addColorStop(1, color[2]);
    ctx.fillStyle = g;
    ctx.beginPath();
    // a soft petal: pointed at both ends
    ctx.moveTo(s * 0.5, s * 0.06);
    ctx.bezierCurveTo(s * 0.92, s * 0.28, s * 0.9, s * 0.72, s * 0.5, s * 0.96);
    ctx.bezierCurveTo(s * 0.1, s * 0.72, s * 0.08, s * 0.28, s * 0.5, s * 0.06);
    ctx.fill();
    return c;
  }

  function glowSprite(inner, outer) {
    var s = 128;
    var c = document.createElement('canvas');
    c.width = c.height = s;
    var ctx = c.getContext('2d');
    var g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, inner);
    g.addColorStop(0.35, outer);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    return c;
  }

  function starSprite() {
    var s = 64;
    var c = document.createElement('canvas');
    c.width = c.height = s;
    var ctx = c.getContext('2d');
    var g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,255,246,1)');
    g.addColorStop(0.25, 'rgba(255,246,226,0.55)');
    g.addColorStop(1, 'rgba(255,240,220,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(255,253,244,0.95)';
    ctx.beginPath();
    ctx.moveTo(s / 2, s * 0.08);
    ctx.quadraticCurveTo(s * 0.53, s * 0.47, s * 0.92, s / 2);
    ctx.quadraticCurveTo(s * 0.53, s * 0.53, s / 2, s * 0.92);
    ctx.quadraticCurveTo(s * 0.47, s * 0.53, s * 0.08, s / 2);
    ctx.quadraticCurveTo(s * 0.47, s * 0.47, s / 2, s * 0.08);
    ctx.fill();
    return c;
  }

  /* ------------------------------------------------------------- ambient */
  function Ambient(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.dpr = 1;
    this.w = 1;
    this.h = 1;
    this.petals = [];
    this.bokeh = [];
    this.sparks = [];
    this.flies = [];
    this.density = 1;
    this.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.ready = false;
  }

  Ambient.prototype.init = function () {
    this.sprites = {
      petalA: petalSprite(['rgba(255,240,240,0.95)', 'rgba(238,196,203,0.85)', 'rgba(226,172,182,0.15)']),
      petalB: petalSprite(['rgba(255,249,240,0.95)', 'rgba(244,214,205,0.85)', 'rgba(226,190,180,0.12)']),
      petalC: petalSprite(['rgba(250,244,255,0.9)', 'rgba(216,200,228,0.8)', 'rgba(196,178,214,0.12)']),
      glow: glowSprite('rgba(255,250,240,0.9)', 'rgba(255,236,228,0.35)'),
      glowRose: glowSprite('rgba(255,232,238,0.85)', 'rgba(240,198,212,0.28)'),
      star: starSprite()
    };

    for (var i = 0; i < PETAL_MAX; i++) this.petals.push(this.makePetal());
    for (var j = 0; j < BOKEH_MAX; j++) this.bokeh.push(this.makeBokeh());
    for (var k = 0; k < SPARK_MAX; k++) this.sparks.push(this.makeSpark());
    for (var f = 0; f < FLY_MAX; f++) this.flies.push(this.makeFly());

    this.resize();
    this.ready = true;
    return this;
  };

  Ambient.prototype.makePetal = function () {
    return {
      x: Math.random(),
      y: Math.random(),
      z: rnd(0.35, 1),
      size: rnd(9, 26),
      rot: rnd(0, 6.283),
      spin: rnd(-0.6, 0.6),
      vy: rnd(0.008, 0.024),
      sway: rnd(0.4, 1.4),
      phase: rnd(0, 6.283),
      sprite: ['petalA', 'petalB', 'petalC'][Math.floor(Math.random() * 3)],
      alpha: rnd(0.35, 0.8)
    };
  };

  Ambient.prototype.makeBokeh = function () {
    return {
      x: Math.random(),
      y: Math.random(),
      r: rnd(28, 110),
      vy: rnd(-0.006, -0.002),
      phase: rnd(0, 6.283),
      alpha: rnd(0.12, 0.34),
      rose: Math.random() > 0.5
    };
  };

  Ambient.prototype.makeSpark = function () {
    return {
      x: Math.random(),
      y: Math.random(),
      r: rnd(4, 13),
      phase: rnd(0, 6.283),
      speed: rnd(0.3, 1.1),
      drift: rnd(0.004, 0.014)
    };
  };

  Ambient.prototype.makeFly = function () {
    return {
      x: Math.random(),
      y: rnd(0.1, 0.9),
      z: rnd(0.5, 1),
      size: rnd(9, 17),
      speed: rnd(0.014, 0.03),
      dir: Math.random() > 0.5 ? 1 : -1,
      phase: rnd(0, 6.283),
      flap: rnd(5, 8),
      turn: rnd(0.001, 0.004)
    };
  };

  Ambient.prototype.resize = function () {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = this.canvas.clientWidth || window.innerWidth;
    var h = this.canvas.clientHeight || window.innerHeight;
    if (w === this.w && h === this.h && dpr === this.dpr) return;
    this.dpr = dpr;
    this.w = w;
    this.h = h;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  Ambient.prototype.setDensity = function (d) {
    this.density = Math.max(0, Math.min(1, d));
  };

  Ambient.prototype.update = function (dt, t) {
    if (!this.ready) return;
    var ctx = this.ctx;
    var w = this.w;
    var h = this.h;
    var slow = this.reduced ? 0.25 : 1;
    var d = this.density;

    ctx.clearRect(0, 0, w, h);

    /* bokeh ---------------------------------------------------------- */
    var nb = Math.round(BOKEH_MAX * d);
    for (var b = 0; b < nb; b++) {
      var o = this.bokeh[b];
      o.y += o.vy * dt * slow;
      var ox = (o.x + Math.sin(t * 0.12 + o.phase) * 0.012) * w;
      var oy = o.y * h;
      if (o.y < -0.2) { o.y = 1.15; o.x = Math.random(); }
      ctx.globalAlpha = o.alpha * (0.7 + 0.3 * Math.sin(t * 0.5 + o.phase));
      var sp = o.rose ? this.sprites.glowRose : this.sprites.glow;
      ctx.drawImage(sp, ox - o.r, oy - o.r, o.r * 2, o.r * 2);
    }
    ctx.globalAlpha = 1;

    /* petals --------------------------------------------------------- */
    var np = Math.round(PETAL_MAX * d);
    for (var i = 0; i < np; i++) {
      var p = this.petals[i];
      p.y += p.vy * dt * slow * (0.5 + p.z);
      p.phase += dt * p.sway * slow;
      p.rot += p.spin * dt * slow * 0.4;
      if (p.y > 1.08) { p.y = -0.08; p.x = Math.random(); }
      var px = (p.x + Math.sin(p.phase) * 0.035 * p.z) * w;
      var py = p.y * h;
      var size = p.size * p.z;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(p.rot + Math.sin(p.phase * 0.7) * 0.5);
      ctx.globalAlpha = p.alpha * (0.55 + 0.45 * p.z);
      ctx.drawImage(this.sprites[p.sprite], -size / 2, -size / 2, size, size * 1.35);
      ctx.restore();
    }
    ctx.globalAlpha = 1;

    /* sparkles ------------------------------------------------------- */
    var ns = Math.round(SPARK_MAX * d);
    for (var s = 0; s < ns; s++) {
      var k = this.sparks[s];
      var tw = Math.sin(t * k.speed + k.phase);
      if (tw < 0.15) continue;
      var a = Math.pow(tw, 3) * 0.75;
      var sx = (k.x + Math.sin(t * 0.18 + k.phase) * k.drift) * w;
      var sy = (k.y + Math.cos(t * 0.13 + k.phase) * k.drift) * h;
      var sr = k.r * (0.6 + tw * 0.6);
      ctx.globalAlpha = a;
      ctx.drawImage(this.sprites.star, sx - sr, sy - sr, sr * 2, sr * 2);
    }
    ctx.globalAlpha = 1;

    /* butterflies ---------------------------------------------------- */
    var nf = Math.round(FLY_MAX * d);
    for (var f = 0; f < nf && f < this.flies.length; f++) {
      var fly = this.flies[f];
      fly.phase += dt * slow;
      fly.x += fly.speed * fly.dir * dt * slow * (0.6 + fly.z);
      fly.y += Math.sin(fly.phase * 1.7) * 0.0006 * slow;
      if (fly.x > 1.1) { fly.x = -0.1; fly.dir = 1; }
      if (fly.x < -0.1) { fly.x = 1.1; fly.dir = -1; }
      this.drawFly(ctx, fly, t);
    }
    ctx.globalAlpha = 1;
  };

  Ambient.prototype.drawFly = function (ctx, fly, t) {
    var x = fly.x * this.w;
    var y = fly.y * this.h;
    var s = fly.size * fly.z;
    var flap = Math.sin(t * fly.flap + fly.phase);
    var open = 0.35 + 0.65 * Math.abs(flap);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(t * 0.6 + fly.phase) * 0.25 + (fly.dir > 0 ? 0.15 : -0.15));
    ctx.scale(fly.dir, 1);
    ctx.globalAlpha = 0.5 * fly.z + 0.12;
    var g = ctx.createLinearGradient(-s, -s, s, s);
    g.addColorStop(0, 'rgba(255,240,238,0.95)');
    g.addColorStop(0.5, 'rgba(238,196,206,0.9)');
    g.addColorStop(1, 'rgba(214,166,180,0.85)');
    ctx.fillStyle = g;
    // upper wings
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-s * 0.9 * open, -s * 1.15, -s * 1.35 * open, -s * 0.1, -s * 0.12, s * 0.08);
    ctx.bezierCurveTo(-s * 0.7 * open, s * 0.2, -s * 0.55 * open, s * 0.6, 0, s * 0.35);
    ctx.bezierCurveTo(s * 0.55 * open, s * 0.6, s * 0.7 * open, s * 0.2, s * 0.12, s * 0.08);
    ctx.bezierCurveTo(s * 1.35 * open, -s * 0.1, s * 0.9 * open, -s * 1.15, 0, 0);
    ctx.fill();
    ctx.strokeStyle = 'rgba(150,100,112,0.35)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.1);
    ctx.lineTo(0, s * 0.4);
    ctx.stroke();
    ctx.restore();
  };

  A.Ambient = Ambient;
})();
