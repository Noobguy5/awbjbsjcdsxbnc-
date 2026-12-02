/* =========================================================================
   Gathered Light — page turning & pointer interaction
   -------------------------------------------------------------------------
   Three ways to turn a page, all driving the same 3D leaf:
     • drag a page across (the page follows your finger, then settles)
     • click / tap the half of the spread you want to move toward
     • swipe, or use the arrow keys and on-screen buttons

   Photographs are tested first so a click on a photograph never turns a page.
   ========================================================================= */
(function () {
  'use strict';

  var A = (window.ALBUM = window.ALBUM || {});

  function Interaction(canvas, camera, book, opts) {
    this.canvas = canvas;
    this.camera = camera;
    this.book = book;
    this.opts = opts || {};
    this.ray = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();
    this.pointer = new THREE.Vector2();
    this.down = null;
    this.drag = null;
    this.hoverObj = null;
    this.hoverCheck = 0;
    this.enabled = true;
    this.bind();
  }

  Interaction.prototype.isBlocked = function () {
    return !this.enabled || (this.opts.isBlocked && this.opts.isBlocked());
  };

  Interaction.prototype.raycast = function (objects, clientX, clientY) {
    var rect = this.canvas.getBoundingClientRect();
    this.ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.ray.setFromCamera(this.ndc, this.camera);
    var hits = this.ray.intersectObjects(objects, false);
    return hits.length ? hits[0] : null;
  };

  Interaction.prototype.pageObjects = function () {
    return this.book.pagePickables.concat(this.book.coverPickables);
  };

  Interaction.prototype.bind = function () {
    var self = this;
    var c = this.canvas;

    c.addEventListener('pointerdown', function (e) { self.onDown(e); }, { passive: true });
    c.addEventListener('pointermove', function (e) { self.onMove(e); }, { passive: true });
    c.addEventListener('pointerup', function (e) { self.onUp(e); }, { passive: true });
    c.addEventListener('pointercancel', function (e) { self.cancel(e); }, { passive: true });
    c.addEventListener('pointerleave', function () { self.clearHover(); }, { passive: true });
    c.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    window.addEventListener('keydown', function (e) {
      if (self.isBlocked()) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); self.turn(1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); self.turn(-1); }
      else if (e.key === 'Enter' && !self.book.isOpen) { self.book.open(); }
    });
  };

  /* Which face of the open book is under the pointer? */
  Interaction.prototype.hitInfo = function (clientX, clientY) {
    var hit = this.raycast(this.pageObjects(), clientX, clientY);
    if (!hit) return null;
    var side = hit.point.x > 0 ? 'right' : 'left';
    var isCover = this.book.coverPickables.indexOf(hit.object) !== -1;
    var page = null;
    var ref = hit.object.userData.pageRef;
    if (ref && ref.leaf) page = ref.side === 'front' ? ref.leaf.front : ref.leaf.back;
    return { hit: hit, side: side, isCover: isCover, page: page };
  };

  /* The photograph under the pointer — but only once it has stood up.
     A card folded flat must never swallow a click meant for the page. */
  Interaction.prototype.pickPopup = function (clientX, clientY) {
    if (!this.book.isOpen) return null;
    var rect = this.canvas.getBoundingClientRect();
    this.ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.ray.setFromCamera(this.ndc, this.camera);
    var hits = this.ray.intersectObjects(this.book.photoPickables, false);
    for (var i = 0; i < hits.length; i++) {
      var pop = hits[i].object.userData.popup;
      if (pop && pop.rise > 0.5) {
        return { ref: hits[i].object.userData.photoRef, popup: pop };
      }
    }
    return null;
  };

  Interaction.prototype.onDown = function (e) {
    if (this.isBlocked()) return;
    this.clearDrag();
    this.pointer.set(e.clientX, e.clientY);

    var photoPick = this.pickPopup(e.clientX, e.clientY);
    var info = this.hitInfo(e.clientX, e.clientY);

    this.down = {
      x: e.clientX,
      y: e.clientY,
      t: performance.now(),
      photo: photoPick ? photoPick.ref : null,
      info: info,
      moved: false,
      id: e.pointerId
    };

    if (this.canvas.setPointerCapture) {
      try { this.canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    }
  };

  Interaction.prototype.onMove = function (e) {
    if (this.isBlocked()) return;
    var d = this.down;
    var dx = d ? e.clientX - d.x : 0;
    var dy = d ? e.clientY - d.y : 0;

    if (d) {
      if (!d.moved && Math.abs(dx) + Math.abs(dy) > 7) d.moved = true;

      if (d.moved && !this.drag && !d.photo && this.book.isOpen && !this.book.turn && d.info) {
        // decide the direction from which page was grabbed and where it's going
        var dir = d.info.side === 'right' ? 1 : -1;
        var matches = (dir === 1 && dx < -14) || (dir === -1 && dx > 14);
        if (matches && this.book.canTurn(dir)) {
          var t = this.book.beginDrag(dir);
          if (t) {
            this.drag = { turn: t, dir: dir, x0: d.x };
            this.canvas.classList.add('is-dragging');
          }
        }
      }

      if (this.drag) {
        var span = Math.max(240, this.canvas.clientWidth * 0.42);
        var prog = Math.min(1, Math.abs(dx - (this.drag.dir === 1 ? -14 : 14)) / span);
        var p = this.drag.dir === 1 ? prog : 1 - prog;
        this.book.dragTo(p);
        return;
      }
    }

    // hover feedback for photographs
    var now = performance.now();
    if (now - this.hoverCheck > 45 && !this.drag) {
      this.hoverCheck = now;
      this.updateHover(e.clientX, e.clientY);
    }
  };

  Interaction.prototype.updateHover = function (x, y) {
    if (!this.book.isOpen) {
      var ci = this.hitInfo(x, y);
      this.canvas.style.cursor = ci ? 'pointer' : 'grab';
      return;
    }
    var pick = this.pickPopup(x, y);
    var obj = pick ? pick.popup : null;
    if (this.hoverObj && this.hoverObj !== obj) this.hoverObj.hoverTarget = 0;
    this.hoverObj = obj;
    if (obj) obj.hoverTarget = 1;
    this.canvas.style.cursor = obj ? 'pointer' : 'grab';
  };

  Interaction.prototype.clearHover = function () {
    if (this.hoverObj) this.hoverObj.hoverTarget = 0;
    this.hoverObj = null;
    this.canvas.style.cursor = '';
  };

  Interaction.prototype.onUp = function (e) {
    if (this.isBlocked()) { this.down = null; return; }
    var d = this.down;
    this.down = null;

    if (this.drag) {
      var t = this.drag.turn;
      var span = Math.max(240, this.canvas.clientWidth * 0.42);
      var dx = e.clientX - this.drag.x0;
      var prog = Math.min(1, Math.abs(dx) / span);
      var p = this.drag.dir === 1 ? prog : 1 - prog;
      var commit = this.drag.dir === 1 ? p > 0.3 : p < 0.7;
      this.book.endDrag(commit);
      this.drag = null;
      this.canvas.classList.remove('is-dragging');
      return;
    }

    if (!d || d.moved) return;

    // a clean click / tap
    if (!this.book.isOpen) {
      if (d.info) this.book.open();
      return;
    }
    if (d.photo) {
      if (this.opts.onPhoto) this.opts.onPhoto(d.photo);
      return;
    }
    if (d.info) {
      // the closing letters open into a reading window instead of turning
      if (d.info.page && d.info.page.kind === 'letter' && this.opts.onLetter) {
        this.opts.onLetter(d.info.page);
        return;
      }
      if (d.info.side === 'right') this.turn(1);
      else this.turn(-1);
    }
  };

  Interaction.prototype.cancel = function () {
    this.down = null;
    if (this.drag) {
      this.book.endDrag(false);
      this.drag = null;
      this.canvas.classList.remove('is-dragging');
    }
    this.clearHover();
  };

  Interaction.prototype.clearDrag = function () {
    this.down = null;
    if (this.drag) {
      this.book.endDrag(false);
      this.drag = null;
      this.canvas.classList.remove('is-dragging');
    }
  };

  Interaction.prototype.turn = function (dir) {
    if (!dir) return;
    if (!this.book.isOpen) { this.book.open(); return; }
    if (dir < 0 && this.book.current === 0) {
      // closing the album from the first spread
      this.book.close();
      return;
    }
    this.book.startTurn(dir);
  };

  A.Interaction = Interaction;
})();
