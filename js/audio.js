/* =========================================================================
   Gathered Light — background music
   -------------------------------------------------------------------------
   A single looping audio element, faded by hand so it can drift in and out
   without ever restarting on a page turn. Nothing plays until the visitor
   has interacted with the page (browser autoplay policy), and the choice is
   remembered for the session.
   ========================================================================= */
(function () {
  'use strict';

  var A = (window.ALBUM = window.ALBUM || {});
  var KEY = 'gathered-light:sound';

  function store(value) {
    try { window.sessionStorage.setItem(KEY, value); } catch (e) { /* private mode */ }
  }
  function recall() {
    try { return window.sessionStorage.getItem(KEY); } catch (e) { return null; }
  }

  function Music() {
    this.cfg = (A.config && A.config.music) || {};
    this.el = null;
    this.target = 0;
    this.level = 0;
    this.started = false;
    this.failed = false;
    this.userOff = recall() === 'off';
    this.ready = false;
  }

  Music.prototype.init = function () {
    var self = this;
    if (!this.cfg.src) { this.failed = true; return this; }
    var el = new Audio();
    el.preload = 'auto';
    el.loop = true;
    el.volume = 0;
    el.src = this.cfg.src;
    el.addEventListener('error', function () {
      self.failed = true;
      if (self.onStatus) self.onStatus(self);
    });
    el.addEventListener('canplay', function () {
      self.ready = true;
    });
    // an mp3 without a Xing header reports an infinite duration in Chrome,
    // which confuses looping; one long seek makes the browser measure it
    el.addEventListener('loadedmetadata', function () {
      self.measureDuration();
    });
    this.el = el;
    return this;
  };

  Music.prototype.measureDuration = function () {
    var el = this.el;
    if (!el || el.duration !== Infinity) return;
    var resume = !el.paused;
    var back = function () {
      el.removeEventListener('seeked', back);
      try { el.currentTime = 0; } catch (e) { /* ignore */ }
      if (resume && el.paused) {
        var p = el.play();
        if (p && p.catch) p.catch(function () {});
      }
    };
    el.addEventListener('seeked', back);
    try { el.currentTime = 1e7; } catch (e) { /* ignore */ }
  };

  Music.prototype.enabled = function () {
    return this.target > 0;
  };

  Music.prototype.play = function () {
    var self = this;
    if (!this.el || this.failed) return Promise.resolve(false);
    this.target = 1;
    this.started = true;
    store('on');
    var p = this.el.play();
    if (p && p.then) {
      return p.then(function () {
        if (self.onStatus) self.onStatus(self);
        return true;
      }).catch(function () {
        // blocked or the file is missing — stay silent, never break the album
        self.target = 0;
        if (self.onStatus) self.onStatus(self);
        return false;
      });
    }
    return Promise.resolve(true);
  };

  Music.prototype.pause = function () {
    this.target = 0;
    this.userOff = true;
    store('off');
    if (this.onStatus) this.onStatus(this);
  };

  Music.prototype.toggle = function () {
    if (this.target > 0) {
      this.pause();
      return false;
    }
    this.userOff = false;
    this.play();
    return true;
  };

  /* called on the very first gesture: keeps the ambience optional but warm */
  Music.prototype.autoStart = function () {
    if (this.started || this.userOff || this.failed) return;
    this.play();
  };

  Music.prototype.update = function (dt) {
    if (!this.el) return;
    var goal = this.target > 0 ? (this.cfg.volume || 0.4) : 0;
    if (Math.abs(goal - this.level) < 0.0015) {
      this.level = goal;
    } else {
      var rate = this.target > 0 ? dt / ((this.cfg.fadeIn || 2400) / 1000)
                                 : dt / ((this.cfg.fadeOut || 900) / 1000);
      this.level += (goal - this.level) * Math.min(1, rate);
    }
    try { this.el.volume = Math.max(0, Math.min(1, this.level)); } catch (e) { /* ignore */ }
    if (this.target === 0 && this.level < 0.002 && !this.el.paused) this.el.pause();
  };

  A.Music = new Music();
})();
