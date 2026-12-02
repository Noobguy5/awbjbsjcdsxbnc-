/* =========================================================================
   Gathered Light — the book
   -------------------------------------------------------------------------
   A real 3D hardcover: two boards, a spine, a page block with visible
   thickness, and one hinged leaf per sheet of paper. Every leaf is a
   subdivided mesh whose vertices are bent along an arc each frame, so the
   page genuinely curls around the spine instead of fading.

   Coordinate system
     x  → away from the spine (the page's width)
     y  → up, out of the table
     z  → across the page's height (the near edge is +z)
   ========================================================================= */
(function () {
  'use strict';

  var A = (window.ALBUM = window.ALBUM || {});
  var T = A.Textures;

  var W = 3.0;              // page width
  var H = 4.15;             // page height
  var LEAF_T = 0.034;       // paper thickness
  var COVER_T = 0.085;      // board thickness
  var COLS = 26;            // page subdivisions across the width
  var ROWS = 3;             // page subdivisions across the height
  var HALF_H = H / 2;
  var BASE_Y = COVER_T;     // top of the back board

  var TAU = Math.PI * 2;

  /* ------------------------------------------------------------------ math */
  function lerp(a, b, t) { return a + (b - a) * t; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function easeInOut(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }
  function smooth(a, b, x) {
    var t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  }

  /* --------------------------------------------------------------- shapes */
  function roundedShape(w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    var s = new THREE.Shape();
    var x = -w / 2;
    var y = -h / 2;
    s.moveTo(x + r, y);
    s.lineTo(x + w - r, y);
    s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r);
    s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h);
    s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r);
    s.quadraticCurveTo(x, y, x + r, y);
    return s;
  }

  /* A flat rounded panel with normalised UVs, laid horizontal. */
  function roundedPanel(w, h, r, opts) {
    opts = opts || {};
    var geo = new THREE.ShapeGeometry(roundedShape(w, h, r), 9);
    var pos = geo.attributes.position;
    var uv = geo.attributes.uv;
    for (var i = 0; i < pos.count; i++) {
      var px = pos.getX(i);
      var py = pos.getY(i);
      var u = (px + w / 2) / w;
      var v = (py + h / 2) / h;
      if (opts.mirrorU) u = 1 - u;
      if (opts.mirrorV) v = 1 - v;
      uv.setXY(i, u, v);
    }
    geo.rotateX(opts.down ? Math.PI / 2 : -Math.PI / 2);
    geo.computeVertexNormals();
    return geo;
  }

  function boardShell(w, h, t, r) {
    var geo = new THREE.ExtrudeGeometry(roundedShape(w, h, r), {
      depth: t,
      bevelEnabled: false,
      curveSegments: 9
    });
    geo.rotateX(-Math.PI / 2);   // the extrusion becomes the board's thickness, 0..t
    return geo;
  }

  /* ------------------------------------------------------------- the leaf */
  function gridGeometry(isBack) {
    var cols = COLS + 1;
    var rows = ROWS + 1;
    var count = cols * rows;
    var geo = new THREE.BufferGeometry();
    var pos = new Float32Array(count * 3);
    var uv = new Float32Array(count * 2);
    var idx = [];
    var i, j;
    for (j = 0; j < rows; j++) {
      for (i = 0; i < cols; i++) {
        var u = i / COLS;
        var v = 1 - j / ROWS;
        var k = (j * cols + i) * 2;
        uv[k] = isBack ? 1 - u : u;
        uv[k + 1] = v;
      }
    }
    for (j = 0; j < ROWS; j++) {
      for (i = 0; i < COLS; i++) {
        var a = j * cols + i;
        var b = a + 1;
        var c = a + cols;
        var d = c + 1;
        if (isBack) idx.push(a, b, c, b, d, c);
        else idx.push(a, c, b, b, c, d);
      }
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    // big static bounds: the page swings a long way and is never culled
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), W * 2.4);
    return geo;
  }

  var arcCache = null;
  function computeArc(p) {
    if (!arcCache) arcCache = [];
    for (var i = 0; i <= COLS; i++) arcCache[i] = arcCache[i] || { x: 0, y: 0, a: 0 };
    var a0 = p * Math.PI;
    // the curl only exists mid-turn, so both ends lie perfectly flat
    var curl = Math.sin(Math.PI * p) * 0.62;
    var seg = W / COLS;
    var x = 0;
    var y = 0;
    arcCache[0].x = 0;
    arcCache[0].y = 0;
    arcCache[0].a = a0;
    for (var k = 1; k <= COLS; k++) {
      var u = (k - 0.5) / COLS;
      var a = a0 + curl * u * u;
      x += Math.cos(a) * seg;
      y += Math.sin(a) * seg;
      arcCache[k].x = x;
      arcCache[k].y = y;
      arcCache[k].a = a;
    }
    return arcCache;
  }

  function writePositions(geo, pts, offset) {
    var pos = geo.attributes.position.array;
    var k = 0;
    for (var j = 0; j <= ROWS; j++) {
      var z = -HALF_H + (j / ROWS) * H;
      for (var i = 0; i <= COLS; i++) {
        var pt = pts[i];
        var u = i / COLS;
        var nx = -Math.sin(pt.a);
        var ny = Math.cos(pt.a);
        var lift = 0.014 * u * u;
        pos[k++] = pt.x + nx * offset;
        pos[k++] = pt.y + ny * offset + lift;
        pos[k++] = z;
      }
    }
    geo.attributes.position.needsUpdate = true;
    geo.computeVertexNormals();
  }

  /* ------------------------------------------------------------------ Book */
  function Book(scene, pages, opts) {
    this.scene = scene;
    this.pages = pages;
    this.opts = opts || {};
    this.root = null;
    this.leaves = [];
    this.current = 0;          // number of turned leaves == spread index
    this.spreadCount = 0;
    this.coverP = 0;
    this.coverTarget = 0;
    this.turn = null;
    this.isOpen = false;
    this.openT = 0;
    this.onChange = null;
    this.photoPickables = [];
    this.pagePickables = [];
    this.coverPickables = [];
    this.time = 0;
  }

  Book.prototype.build = function () {
    var self = this;
    var q = this.opts.quality || 3;
    var root = (this.root = new THREE.Group());
    this.scene.add(root);

    var pageCount = this.pages.length;
    var n = (this.nLeaves = Math.max(1, Math.ceil(pageCount / 2)));
    this.spreadCount = n;

    /* ---- table shadow ------------------------------------------------- */
    var shadowTex = T.toTexture(T.shadowCanvas());
    var tableShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        color: 0x4a2a2e
      })
    );
    tableShadow.rotation.x = -Math.PI / 2;
    tableShadow.position.set(0, 0.002, 0);
    tableShadow.scale.set(W * 2.9, H * 1.85, 1);
    tableShadow.renderOrder = 0;
    root.add(tableShadow);
    this.tableShadow = tableShadow;

    /* ---- back board --------------------------------------------------- */
    var backBoard = new THREE.Group();
    backBoard.position.set(W / 2, 0, 0);
    var backShell = new THREE.Mesh(
      boardShell(W, H, COVER_T, 0.075),
      new THREE.MeshStandardMaterial({ color: 0xcf9ea6, roughness: 0.82, metalness: 0.02 })
    );
    backShell.castShadow = true;
    backBoard.add(backShell);
    var backTex = T.toTexture(T.backCoverCanvas());
    var backTop = new THREE.Mesh(
      roundedPanel(W, H, 0.075, {}),
      new THREE.MeshStandardMaterial({ map: backTex, roughness: 0.9 })
    );
    backTop.position.y = COVER_T + 0.001;
    backBoard.add(backTop);
    var backUnder = new THREE.Mesh(
      roundedPanel(W, H, 0.075, { down: true, mirrorU: true, mirrorV: true }),
      new THREE.MeshStandardMaterial({ map: backTex, roughness: 0.9 })
    );
    backUnder.position.y = -0.001;
    backBoard.add(backUnder);
    root.add(backBoard);

    /* ---- spine -------------------------------------------------------- */
    var totalT = COVER_T * 2 + n * LEAF_T;
    var spineTex = T.toTexture(T.spineCanvas());
    spineTex.wrapS = spineTex.wrapT = THREE.ClampToEdgeWrapping;
    var spine = new THREE.Mesh(
      new THREE.BoxGeometry(COVER_T * 1.15, totalT, H * 0.997),
      new THREE.MeshStandardMaterial({ map: spineTex, roughness: 0.85 })
    );
    spine.position.set(-COVER_T * 0.56, totalT / 2, 0);
    spine.castShadow = q >= 2;
    root.add(spine);
    this.spine = spine;

    /* ---- page blocks -------------------------------------------------- */
    var edgeTex = T.toTexture(T.edgeCanvas());
    edgeTex.wrapS = edgeTex.wrapT = THREE.RepeatWrapping;
    edgeTex.repeat.set(1, 4);
    var edgeMat = new THREE.MeshStandardMaterial({ map: edgeTex, roughness: 0.95, color: 0xfff6e8 });

    this.rightBlock = new THREE.Mesh(new THREE.BoxGeometry(W * 0.985, 1, H * 0.985), edgeMat);
    this.rightBlock.position.set(W * 0.5, BASE_Y, 0);
    this.rightBlock.receiveShadow = true;
    root.add(this.rightBlock);

    this.leftBlock = new THREE.Mesh(new THREE.BoxGeometry(W * 0.985, 1, H * 0.985), edgeMat);
    this.leftBlock.position.set(-W * 0.5, BASE_Y + COVER_T, 0);
    this.leftBlock.receiveShadow = true;
    root.add(this.leftBlock);

    /* ---- leaves ------------------------------------------------------- */
    for (var i = 0; i < n; i++) {
      var front = this.pages[i * 2];
      var back = this.pages[i * 2 + 1];
      if (!back) {
        back = { kind: 'blank', photos: [], number: 0, side: 'left', title: '', eyebrow: '' };
        this.pages[i * 2 + 1] = back;
      }
      this.leaves.push(this.buildLeaf(i, front, back));
    }

    /* ---- front board -------------------------------------------------- */
    var coverPivot = new THREE.Group();
    root.add(coverPivot);
    this.coverPivot = coverPivot;

    var board = new THREE.Group();
    board.position.set(W / 2, 0, 0);
    coverPivot.add(board);

    var coverShell = new THREE.Mesh(
      boardShell(W, H, COVER_T, 0.075),
      new THREE.MeshStandardMaterial({ color: 0xd8a8b0, roughness: 0.85, metalness: 0.02 })
    );
    coverShell.castShadow = true;
    board.add(coverShell);

    var coverTex = T.toTexture(T.coverCanvas());
    var coverTop = new THREE.Mesh(
      roundedPanel(W, H, 0.075, {}),
      new THREE.MeshStandardMaterial({ map: coverTex, roughness: 0.78, metalness: 0.04 })
    );
    coverTop.position.y = COVER_T + 0.001;
    coverTop.castShadow = false;
    board.add(coverTop);
    this.coverTop = coverTop;

    // the pastedown: what you see when the cover falls open
    var insideTex = T.toTexture(T.insideCoverCanvas());
    var insideMat = new THREE.MeshStandardMaterial({ map: insideTex, roughness: 0.95 });
    var inside = new THREE.Mesh(
      roundedPanel(W, H, 0.075, { down: true, mirrorU: true, mirrorV: true }),
      insideMat
    );
    inside.position.y = -0.001;
    board.add(inside);
    this.insideCover = inside;

    this.coverPickables = [coverTop, inside, coverShell];

    /* ---- satin ribbon bookmark ---------------------------------------- */
    var ribbon = new THREE.Group();
    var ribbonMat = new THREE.MeshStandardMaterial({
      color: 0xc9939b, roughness: 0.52, metalness: 0.06, side: THREE.DoubleSide
    });
    var rw = 0.21;
    // the part lying across the cover
    var flatRibbon = new THREE.Mesh(new THREE.PlaneGeometry(rw, H * 0.46), ribbonMat);
    flatRibbon.rotation.x = -Math.PI / 2;
    flatRibbon.position.set(W * 0.6, totalT + 0.007, HALF_H - H * 0.23 + 0.03);
    ribbon.add(flatRibbon);
    // the tail, cut into a point, hanging over the front edge
    var tailShape = new THREE.Shape();
    var tl = 0.44;
    tailShape.moveTo(-rw / 2, 0);
    tailShape.lineTo(rw / 2, 0);
    tailShape.lineTo(rw / 2, -tl + rw * 0.7);
    tailShape.lineTo(0, -tl);
    tailShape.lineTo(-rw / 2, -tl + rw * 0.7);
    tailShape.closePath();
    var tail = new THREE.Mesh(new THREE.ShapeGeometry(tailShape, 4), ribbonMat);
    tail.position.set(W * 0.6, totalT + 0.004, HALF_H + 0.055);
    tail.rotation.x = 0.22;
    ribbon.add(tail);
    ribbon.traverse(function (o) { o.castShadow = false; });
    root.add(ribbon);
    this.ribbon = ribbon;

    this.setCoverP(0);
    this.setTurned(0);
    this.root.position.x = -W / 2;
    return this;
  };

  /* -------------------------------------------------------------- a leaf */
  Book.prototype.buildLeaf = function (index, frontPage, backPage) {
    var leaf = {
      index: index,
      front: frontPage,
      back: backPage,
      p: 0,
      group: new THREE.Group(),
      frontAnchor: new THREE.Group(),
      backAnchor: new THREE.Group(),
      frontPhotos: [],
      backPhotos: [],
      shade: 1
    };

    leaf.frontGeo = gridGeometry(false);
    leaf.backGeo = gridGeometry(true);

    var frontTex = T.toTexture(T.pageCanvas(frontPage, {
      side: 'right',
      index: index * 2 + 1
    }));
    var backTex = T.toTexture(T.pageCanvas(backPage, {
      side: 'left',
      index: index * 2 + 2
    }));

    // matte stock: fully rough, no metalness, with a fine paper tooth bump
    var paperBump = T.bumpTexture();
    leaf.frontMat = new THREE.MeshStandardMaterial({
      map: frontTex, roughness: 1.0, metalness: 0.0,
      bumpMap: paperBump, bumpScale: 0.018
    });
    leaf.backMat = new THREE.MeshStandardMaterial({
      map: backTex, roughness: 1.0, metalness: 0.0,
      bumpMap: paperBump, bumpScale: 0.018
    });

    leaf.frontMesh = new THREE.Mesh(leaf.frontGeo, leaf.frontMat);
    leaf.frontMesh.receiveShadow = true;
    leaf.frontMesh.userData.pageRef = { leaf: leaf, side: 'front' };

    leaf.backMesh = new THREE.Mesh(leaf.backGeo, leaf.backMat);
    leaf.backMesh.receiveShadow = true;
    leaf.backMesh.userData.pageRef = { leaf: leaf, side: 'back' };

    leaf.group.add(leaf.frontMesh);
    leaf.group.add(leaf.backMesh);

    leaf.group.add(leaf.frontAnchor);
    leaf.group.add(leaf.backAnchor);

    this.pagePickables.push(leaf.frontMesh, leaf.backMesh);

    // photographs
    var self = this;
    if (frontPage.photos && frontPage.photos.length) {
      var layout = A.Popups.chooseLayout(frontPage.photos.length, index);
      frontPage.photos.forEach(function (photo, k) {
        var spec = layout[k % layout.length];
        var obj = A.Popups.create(photo, spec, W, H);
        obj.delay = spec.delay + 0.05;
        leaf.frontAnchor.add(obj.group);
        leaf.frontPhotos.push(obj);
        obj.pickables.forEach(function (m) { self.photoPickables.push(m); });
      });
    }
    if (backPage.photos && backPage.photos.length) {
      var bl = A.Popups.chooseLayout(backPage.photos.length, index + 2);
      backPage.photos.forEach(function (photo, k) {
        var spec = bl[k % bl.length];
        var obj = A.Popups.create(photo, spec, W, H);
        obj.group.position.x *= -1;
        obj.group.rotation.y *= -1;
        obj.group.rotation.z *= -1;
        obj.delay = spec.delay + 0.05;
        leaf.backAnchor.add(obj.group);
        leaf.backPhotos.push(obj);
        obj.pickables.forEach(function (m) { self.photoPickables.push(m); });
      });
    }

    leaf.group.position.set(0, BASE_Y + (this.nLeaves - index) * LEAF_T, 0);
    this.root.add(leaf.group);

    this.updateLeafGeometry(leaf);
    return leaf;
  };

  Book.prototype.updateLeafGeometry = function (leaf) {
    var pts = computeArc(leaf.p);
    writePositions(leaf.frontGeo, pts, 0.0022);
    writePositions(leaf.backGeo, pts, -0.0022);
    leaf.frontAnchor.rotation.z = leaf.p * Math.PI;
    leaf.backAnchor.rotation.z = (leaf.p - 1) * Math.PI;
    // a thread of shading while the page is in the air
    var s = 1 - Math.sin(Math.PI * leaf.p) * 0.11;
    leaf.frontMat.color.setScalar(s);
    leaf.backMat.color.setScalar(s);
  };

  /* --------------------------------------------------------- turning state */
  Book.prototype.setCoverP = function (p) {
    this.coverP = p;
    var y0 = BASE_Y + this.nLeaves * LEAF_T;
    var y1 = COVER_T;
    var e = easeInOut(p);
    var lift = Math.sin(Math.PI * p) * 0.03;
    this.coverPivot.position.y = lerp(y0, y1, e) + lift;
    this.coverPivot.rotation.z = e * Math.PI;
    this.root.position.x = -W / 2 * (1 - e);
    // the cast shadow always sits under the middle of the album, so it
    // follows the book as the closed cover slides into the open spread
    this.tableShadow.position.x = W / 2 * (1 - e);
    // the inside cover is only worth drawing from the moment it's lifted
    this.insideCover.visible = p > 0.02;
    this.ribbon.visible = p < 0.55;
  };

  Book.prototype.setTurned = function (turned) {
    var n = this.nLeaves;
    var rightH = Math.max(0.0002, (n - turned) * LEAF_T - 0.002);
    var leftH = Math.max(0.0002, turned * LEAF_T - 0.002);
    this.rightBlock.scale.y = rightH;
    this.rightBlock.position.y = BASE_Y + rightH / 2;
    this.leftBlock.scale.y = leftH;
    this.leftBlock.position.y = BASE_Y + COVER_T + leftH / 2;
    this.leftBlock.visible = leftH > 0.004;
    this.tableShadow.scale.x = W * (2.15 + 0.75 * smooth(0, 1, this.coverP));
    this.tableShadow.material.opacity = 0.42 - 0.10 * this.coverP;
  };

  Book.prototype.leafY = function (leaf) {
    var rightY = BASE_Y + (this.nLeaves - leaf.index) * LEAF_T;
    var leftY = BASE_Y + COVER_T + (leaf.index + 1) * LEAF_T;
    return lerp(rightY, leftY, smooth(0.12, 0.92, leaf.p));
  };

  /* ------------------------------------------------------------- open/close */
  Book.prototype.open = function () {
    if (this.isOpen) return false;
    this.isOpen = true;
    this.coverTarget = 1;
    this.openT = 0;
    this.coverBusy = true;
    this.emit();
    return true;
  };

  Book.prototype.close = function () {
    if (!this.isOpen) return false;
    this.isOpen = false;
    this.coverTarget = 0;
    this.coverBusy = true;
    this.emit();
    return true;
  };

  Book.prototype.canTurn = function (dir) {
    if (!this.isOpen || this.coverP < 0.995 || this.turn) return false;
    var next = this.current + dir;
    return next >= 0 && next < this.spreadCount;
  };

  Book.prototype.startTurn = function (dir) {
    if (!this.canTurn(dir)) return null;
    var leafIndex = dir > 0 ? this.current : this.current - 1;
    this.current += dir;
    var t = {
      leaf: this.leaves[leafIndex],
      dir: dir,
      p: dir > 0 ? 0 : 1,
      auto: true,
      t: 0,
      p0: dir > 0 ? 0 : 1,
      to: dir > 0 ? 1 : 0,
      dur: 0.95,
      onDone: null
    };
    this.turn = t;
    this.setTurned(this.turnedNow());
    this.emit();
    return t;
  };

  Book.prototype.turnedNow = function () {
    if (!this.turn) return this.current;
    var t = this.turn;
    return t.dir > 0 ? (this.current - 1 + t.p) : (this.current + t.p);
  };

  /* live dragging: the page follows the pointer, then settles */
  Book.prototype.beginDrag = function (dir) {
    if (!this.canTurn(dir)) return null;
    var leafIndex = dir > 0 ? this.current : this.current - 1;
    this.current += dir;
    var t = {
      leaf: this.leaves[leafIndex],
      dir: dir,
      p: dir > 0 ? 0 : 1,
      auto: false,
      t: 0,
      p0: dir > 0 ? 0 : 1,
      to: dir > 0 ? 1 : 0,
      dur: 0.55,
      onDone: null,
      dragging: true
    };
    this.turn = t;
    this.emit();
    return t;
  };

  Book.prototype.dragTo = function (p) {
    if (!this.turn || !this.turn.dragging) return;
    this.turn.p = clamp(p, 0, 1);
    this.setLeafP(this.turn.leaf, this.turn.p);
    this.setTurned(this.turnedNow());
  };

  Book.prototype.endDrag = function (commit) {
    if (!this.turn || !this.turn.dragging) return;
    var t = this.turn;
    t.dragging = false;
    t.auto = true;
    t.t = 0;
    t.p0 = t.p;
    if (commit) {
      t.to = t.dir > 0 ? 1 : 0;
      t.dur = 0.42 + 0.42 * Math.abs(t.to - t.p0);
    } else {
      t.to = t.dir > 0 ? 0 : 1;
      t.dur = 0.34 + 0.30 * Math.abs(t.to - t.p0);
      var book = this;
      t.onDone = function () {
        // the turn never happened
        book.current -= t.dir;
      };
    }
    this.emit();
  };

    Book.prototype.setLeafP = function (leaf, p) {
    leaf.p = p;
    leaf.group.position.y = this.leafY(leaf);
    this.updateLeafGeometry(leaf);
  };

  /* ------------------------------------------------------------------ tick */
  Book.prototype.update = function (dt, time) {
    var i;
    var self2 = this;
    this.time = time;

    /* cover */
    if (this.coverBusy || Math.abs(this.coverP - this.coverTarget) > 0.0001) {
      var speed = this.coverTarget > this.coverP ? 1.85 : 1.05;
      var step = dt / speed;
      if (this.coverTarget > this.coverP) this.coverP = Math.min(this.coverTarget, this.coverP + step);
      else this.coverP = Math.max(this.coverTarget, this.coverP - step);
      // ease the interpolation parameter so it swings rather than slides
      var e = this.coverP;
      this.setCoverP(e);
      if (this.coverP === this.coverTarget) this.coverBusy = false;
    }

    /* leaf turn */
    if (this.turn) {
      var t = this.turn;
      if (t.auto) {
        t.t += dt;
        var k = Math.min(1, t.t / t.dur);
        t.p = t.p0 + (t.to - t.p0) * easeInOut(k);
        if (k >= 1) {
          t.p = t.to;
          this.setLeafP(t.leaf, t.p);
          this.turn = null;
          if (t.onDone) t.onDone();
          this.emit();
        } else {
          this.setLeafP(t.leaf, t.p);
        }
      }
      this.setTurned(this.turnedNow());
    }

    /* photographs follow the spread */
    var open = this.coverP > 0.9;
    for (i = 0; i < this.leaves.length; i++) {
      var leaf = this.leaves[i];
      var frontOn = open && i === this.current && leaf.p < 0.02;
      var backOn = open && i === this.current - 1 && leaf.p > 0.985;
      this.setPhotoTargets(leaf.frontPhotos, frontOn, dt);
      this.setPhotoTargets(leaf.backPhotos, backOn, dt);
      leaf.group.visible = true;
    }

    /* idle paper life: the top sheet breathes very slightly */
    for (i = 0; i < this.leaves.length; i++) {
      var lf = this.leaves[i];
      if (lf.p < 0.001 || lf.p > 0.999) {
        var breath = Math.sin(time * 0.9 + i * 0.7) * 0.0016;
        lf.group.position.y = this.leafY(lf) + breath;
      }
    }
  };

  Book.prototype.setPhotoTargets = function (list, on, dt) {
    for (var i = 0; i < list.length; i++) {
      var o = list[i];
      if (on) {
        if (o.delayLeft == null) o.delayLeft = o.delay + i * 0.02;
        if (o.delayLeft > 0) {
          o.delayLeft -= dt;
          o.target = 0;
        } else {
          o.target = 1;
        }
      } else {
        o.delayLeft = null;
        o.target = 0;
      }
      A.Popups.update(o, dt, this.time);
    }
  };

  Book.prototype.emit = function () {
    if (this.onChange) this.onChange(this);
  };

  Book.prototype.spreadInfo = function () {
    return {
      index: this.current,
      total: this.spreadCount
    };
  };

  Book.prototype.dispose = function () {
    this.root.traverse(function (o) {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (o.material.map) o.material.map.dispose();
        o.material.dispose();
      }
    });
    this.scene.remove(this.root);
  };

  /* static helpers used by main.js */
  Book.W = W;
  Book.H = H;
  Book.LEAF_T = LEAF_T;
  Book.COVER_T = COVER_T;

  A.Book = Book;
})();
