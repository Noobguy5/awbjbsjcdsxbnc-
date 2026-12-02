/* =========================================================================
   Gathered Light — adaptive quality
   -------------------------------------------------------------------------
   Measures real frame times and steps the renderer down (pixel ratio,
   shadow map, decoration density) before the book itself ever suffers.
   Add ?debug=1 to any URL to see the live counter.
   ========================================================================= */
(function () {
  'use strict';

  var A = (window.ALBUM = window.ALBUM || {});

  var DPR_CAP = [1.0, 1.28, 1.6, 2.0];
  var AMBIENT = [0.18, 0.45, 0.75, 1.0];

  function Perf(opts) {
    opts = opts || {};
    this.debug = /[?&]debug=1/.test(location.search);
    this.el = this.debug ? document.getElementById('fps') : null;

    var small = window.matchMedia('(max-width: 820px)').matches;
    var cores = navigator.hardwareConcurrency || 4;
    var mem = navigator.deviceMemory || 4;
    var modest = small || cores <= 4 || mem <= 4;

    this.maxTier = modest ? 2 : 3;
    this.tier = this.maxTier;
    this.hardMax = this.maxTier;

    this.frames = 0;
    this.acc = 0;
    this.fps = 60;
    this.avg = 60;
    this.strikes = 0;
    this.good = 0;
    this.upgrades = 0;
    this.lastDowngrade = 0;
    this.time = 0;
    this.settled = false;
    this.warmup = 2.2;
    this.samples = [];
    this.onChange = opts.onChange || null;
    this.onQuality = opts.onQuality || null;
  }

  Perf.prototype.pixelRatio = function () {
    var dpr = window.devicePixelRatio || 1;
    var cap = DPR_CAP[this.tier];
    var cfg = (A.config && A.config.render) || {};
    var busy = window.matchMedia('(max-width: 820px)').matches ? 1.75 : 2;
    return Math.min(dpr, cap, cfg.maxPixelRatio || busy);
  };

  Perf.prototype.ambientDensity = function () {
    var cfg = (A.config && A.config.render) || {};
    return AMBIENT[this.tier] * (cfg.ambientDensity || 1);
  };

  Perf.prototype.apply = function () {
    if (this.onChange) this.onChange(this.tier);
    if (this.onQuality) this.onQuality(this.tier);
    if (this.el) this.render();
  };

  Perf.prototype.setTier = function (tier) {
    tier = Math.max(0, Math.min(this.hardMax, tier));
    if (tier === this.tier) return;
    this.tier = tier;
    this.apply();
  };

  Perf.prototype.tick = function (dt) {
    this.time += dt;
    this.frames++;
    this.acc += dt;

    if (this.acc < 0.5) return;
    var fps = this.frames / this.acc;
    this.frames = 0;
    this.acc = 0;
    this.fps = fps;
    this.avg = this.avg * 0.65 + fps * 0.35;

    if (this.time > this.warmup && !this.settled && this.samples.length < 40) {
      this.samples.push(Math.round(fps));
    }

    if (this.time < this.warmup) { this.renderThrottled(); return; }

    if (fps < 38) {
      this.strikes++;
      this.good = 0;
      if (this.strikes >= 2 && this.tier > 0) {
        this.strikes = 0;
        this.lastDowngrade = this.time;
        this.upgrades = Math.min(this.upgrades, 1);
        this.setTier(this.tier - 1);
      }
    } else if (fps > 57) {
      this.good++;
      this.strikes = 0;
      // at most two cautious steps back up, and never straight after a drop
      if (this.good >= 12 && this.upgrades < 2 && this.tier < this.hardMax &&
          this.time - this.lastDowngrade > 25) {
        this.good = 0;
        this.upgrades++;
        this.setTier(this.tier + 1);
      }
    } else {
      this.good = 0;
      this.strikes = Math.max(0, this.strikes - 1);
    }

    this.renderThrottled();
  };

  Perf.prototype.renderThrottled = function () {
    if (!this.el) return;
    var now = performance.now();
    if (now - (this._lastPrint || 0) < 480) return;
    this._lastPrint = now;
    this.render();
  };

  Perf.prototype.render = function () {
    if (!this.el) return;
    var s = 'fps ' + this.fps.toFixed(0) +
      '  ·  avg ' + this.avg.toFixed(0) +
      '\ntier ' + this.tier + '/' + this.hardMax +
      '  ·  dpr ' + this.pixelRatio().toFixed(2);
    if (this.info) s += '\n' + this.info;
    this.el.textContent = s;
  };

  Perf.prototype.summary = function () {
    var s = this.samples;
    if (!s.length) return null;
    var sorted = s.slice().sort(function (a, b) { return a - b; });
    var sum = s.reduce(function (a, b) { return a + b; }, 0);
    return {
      samples: s.length,
      min: sorted[0],
      median: sorted[Math.floor(sorted.length / 2)],
      avg: Math.round(sum / s.length),
      tier: this.tier,
      dpr: this.pixelRatio()
    };
  };

  A.Perf = Perf;
})();
