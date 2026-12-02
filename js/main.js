/* =========================================================================
   Gathered Light — boot, render loop and interface
   -------------------------------------------------------------------------
   Starts the 3D album, frames the camera for the current screen, loads the
   photographs and hands everything else to the modules: book, interaction,
   pop-ups, ambience, music and adaptive quality.

   Nothing here depends on a server: index.html opens from a folder.
   ========================================================================= */
(function () {
  'use strict';

  var A = window.ALBUM || (window.ALBUM = {});
  var C = A.config || {
    cover: {}, insideCover: {}, photos: [], pageTitles: [], finalPages: [],
    interlude: {}, music: {}, palette: {}, render: {}
  };

  var W = 3.0;                 // page width, matches js/book.js
  var H = 4.15;                // page height

  var ui = {};
  var renderer, scene, camera, book, interaction, ambient, perf, keyLight;
  var DIR, OPEN_TARGET, CLOSED_TARGET, TMP;

  var baseDist = 16;
  var raf = 0;
  var last = 0;
  var time = 0;
  var blocked = false;
  var photos = [];
  var viewerIndex = 0;

  var parallax = { x: 0, y: 0, tx: 0, ty: 0 };
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ------------------------------------------------------------------ dom */
  function q(id) {
    return document.getElementById(id);
  }

  function collectUI() {
    ui.loader = q('loader');
    ui.stage = q('stage');
    ui.ambient = q('ambient');
    ui.hint = q('hint');
    ui.controls = q('controls');
    ui.prev = q('btn-prev');
    ui.next = q('btn-next');
    ui.current = q('page-current');
    ui.total = q('page-total');
    ui.label = q('page-label');
    ui.sound = q('btn-sound');
    ui.helpBtn = q('btn-help');
    ui.full = q('btn-full');
    ui.brand = q('brand');

    ui.helpOverlay = q('help');
    ui.helpClose = q('help-close');

    ui.viewer = q('viewer');
    ui.viewerClose = q('viewer-close');
    ui.viewerPrev = q('viewer-prev');
    ui.viewerNext = q('viewer-next');
    ui.viewerImg = q('viewer-img');
    ui.viewerTitle = q('viewer-title');
    ui.viewerNote = q('viewer-note');
    ui.viewerCount = q('viewer-count');

    ui.reader = q('reader');
    ui.readerClose = q('reader-close');
    ui.letterEyebrow = q('letter-eyebrow');
    ui.letterTitle = q('letter-title');
    ui.letterBody = q('letter-body');
    ui.letterSign = q('letter-sign');
    ui.letterPaper = ui.reader ? ui.reader.querySelector('.letter__paper') : null;
  }

  /* -------------------------------------------------------------- fallback */
  function fail(message) {
    if (ui.loader) ui.loader.classList.add('is-done');
    var old = document.querySelector('.js-fallback');
    if (old) old.parentNode.removeChild(old);

    var box = document.createElement('div');
    box.className = 'noscript js-fallback';
    var inner = document.createElement('div');
    inner.style.maxWidth = '36rem';

    var h = document.createElement('h1');
    h.style.cssText = 'margin:0 0 14px;font-weight:400;letter-spacing:.06em;font-size:clamp(24px,4vw,34px)';
    h.textContent = C.cover && C.cover.title ? C.cover.title : 'Gathered Light';

    var p = document.createElement('p');
    p.style.cssText = 'margin:0;font-size:17px;line-height:1.65;opacity:.85';
    p.textContent = message;

    inner.appendChild(h);
    inner.appendChild(p);
    box.appendChild(inner);
    document.body.appendChild(box);
  }

  function hasWebGL() {
    try {
      var c = document.createElement('canvas');
      return !!(window.WebGLRenderingContext &&
        (c.getContext('webgl') || c.getContext('experimental-webgl')));
    } catch (e) {
      return false;
    }
  }

  /* ------------------------------------------------------------------ boot */
  function boot() {
    collectUI();

    if (!window.THREE) {
      fail('The 3D library could not be loaded. Check that vendor/three.min.js sits next to index.html.');
      return;
    }
    if (!hasWebGL()) {
      fail('This album is drawn in 3D, and this browser or device has WebGL turned off. ' +
        'Try a current version of Chrome, Edge, Firefox or Safari with hardware acceleration enabled.');
      return;
    }

    DIR = new THREE.Vector3(0, 0.82, 0.57).normalize();
    OPEN_TARGET = new THREE.Vector3(0, 0.34, 0.04);
    CLOSED_TARGET = new THREE.Vector3(0, 0.26, 0.02);
    TMP = new THREE.Vector3();

    perf = new A.Perf({ onChange: applyQuality });
    if (perf.debug && q('fps')) q('fps').hidden = false;

    /* ---- renderer ---------------------------------------------------- */
    renderer = new THREE.WebGLRenderer({
      canvas: ui.stage,
      alpha: true,
      antialias: (window.devicePixelRatio || 1) < 2,
      powerPreference: 'high-performance'
    });
    renderer.setClearColor(0x000000, 0);
    renderer.setClearAlpha(0);
    if (THREE.sRGBEncoding !== undefined) renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.shadowMap.enabled = !C.render || C.render.shadows !== false;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setPixelRatio(perf.pixelRatio());

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(34, 1, 0.1, 120);

    /* ---- light ------------------------------------------------------- */
    scene.add(new THREE.HemisphereLight(0xfff7f0, 0xe3c9c8, 0.52));

    keyLight = new THREE.DirectionalLight(0xfff0e2, 0.62);
    keyLight.position.set(4.2, 9.5, 6.0);
    keyLight.castShadow = renderer.shadowMap.enabled;
    var mapSize = perf.tier >= 2 ? 1024 : 512;
    keyLight.shadow.mapSize.set(mapSize, mapSize);
    var sc = keyLight.shadow.camera;
    sc.left = -6;
    sc.right = 6;
    sc.top = 6;
    sc.bottom = -6;
    sc.near = 1;
    sc.far = 26;
    keyLight.shadow.bias = -0.0006;
    keyLight.shadow.normalBias = 0.02;
    keyLight.target.position.set(0, 0.2, 0);
    scene.add(keyLight);
    scene.add(keyLight.target);

    var fill = new THREE.DirectionalLight(0xf7dde4, 0.20);
    fill.position.set(-6.5, 3.2, 4.5);
    scene.add(fill);

    var rim = new THREE.DirectionalLight(0xfff6ee, 0.14);
    rim.position.set(-1.5, 2.4, -7);
    scene.add(rim);

    /* ---- ambience ---------------------------------------------------- */
    ambient = new A.Ambient(ui.ambient);
    ambient.init();
    ambient.setDensity(perf.ambientDensity());

    /* ---- interface --------------------------------------------------- */
    bindUI();
    resize();
    window.addEventListener('resize', requestResize, { passive: true });
    window.addEventListener('orientationchange', requestResize, { passive: true });
    if (window.matchMedia('(pointer: fine)').matches) {
      window.addEventListener('pointermove', onParallax, { passive: true });
    }

    /* ---- music ------------------------------------------------------- */
    A.Music.onStatus = syncSound;
    A.Music.init();
    syncSound();

    loadAlbum();
  }

  /* -------------------------------------------------------------- loading */
  function waitForFonts() {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    var specs = [
      '400 24px "Cormorant Garamond"',
      '500 24px "Cormorant Garamond"',
      '600 24px "Cormorant Garamond"',
      '400 24px "Caveat"',
      '500 24px "Caveat"'
    ];
    var jobs = specs.map(function (spec) {
      return document.fonts.load(spec).catch(function () {});
    });
    var ready = Promise.all(jobs);
    var timeout = new Promise(function (resolve) { setTimeout(resolve, 4500); });
    return Promise.race([ready, timeout]);
  }

  function setProgress(done, total) {
    if (!ui.loader) return;
    var sub = ui.loader.querySelector('.loader__sub');
    if (sub) {
      sub.textContent = total
        ? 'gathering photographs… ' + done + ' / ' + total
        : 'opening the album…';
    }
  }

  function loadAlbum() {
    waitForFonts()
      .then(function () {
        return A.PhotoManager.load(setProgress);
      })
      .then(function (list) {
        photos = list || [];
        var pages = A.PhotoManager.buildPages();

        A.Textures.setAnisotropy(renderer.capabilities.getMaxAnisotropy());

        book = new A.Book(scene, pages, { quality: perf.tier }).build();
        book.onChange = updateUI;

        interaction = new A.Interaction(ui.stage, camera, book, {
          isBlocked: function () { return blocked; },
          onPhoto: openViewer,
          onLetter: openLetter
        });

        noteLocalFileLimit();
        updateUI();
        start();

        // small handle for debugging from the console (?debug=1)
        A.app = {
          renderer: renderer, scene: scene, camera: camera,
          book: book, perf: perf, ambient: ambient, interaction: interaction,
          resize: resize, place: placeCamera
        };
      })
      .catch(function (err) {
        if (window.console) console.error(err);
        fail('The album could not finish opening. Reload the page once; if it keeps happening, ' +
          'check that the files in assets/ and js/ were uploaded in the same folders.');
      });
  }

  /* Opening index.html straight from a folder is fine, but Chrome and Edge
     will not let a page read local image data into a WebGL texture. The
     photographs then fall back to printed cards; say so in the help card. */
  function noteLocalFileLimit() {
    if (!A.PhotoManager.stats().tainted || !ui.helpOverlay) return;
    var card = ui.helpOverlay.querySelector('.helpcard');
    if (!card) return;
    var note = document.createElement('p');
    note.className = 'helpcard__foot';
    note.textContent = 'This copy was opened straight from a folder, so the browser is hiding the ' +
      'local photographs. Serve the folder over http (see README.md) and they will appear.';
    card.appendChild(note);
  }

  function start() {
    last = 0;
    raf = requestAnimationFrame(loop);
    var hide = function () {
      if (ui.loader) ui.loader.classList.add('is-done');
    };
    // one painted frame before the cover of the loader lifts
    requestAnimationFrame(function () {
      requestAnimationFrame(hide);
    });
    setTimeout(hide, 1200);
  }

  /* ----------------------------------------------------------------- loop */
  function loop(now) {
    raf = requestAnimationFrame(loop);

    var dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
    last = now;
    time += dt;

    perf.tick(dt);

    parallax.x += (parallax.tx - parallax.x) * Math.min(1, dt * 3.2);
    parallax.y += (parallax.ty - parallax.y) * Math.min(1, dt * 3.2);

    if (book) book.update(dt, time);
    placeCamera();
    if (ambient) ambient.update(dt, time);
    A.Music.update(dt);

    renderer.render(scene, camera);
  }

  function onParallax(e) {
    if (reduced || blocked) return;
    var w = window.innerWidth || 1;
    var h = window.innerHeight || 1;
    parallax.tx = (e.clientX / w) * 2 - 1;
    parallax.ty = -((e.clientY / h) * 2 - 1);
  }

  /* --------------------------------------------------------------- camera */
  function placeCamera() {
    if (!book) return;
    var p = book.coverP;
    TMP.copy(CLOSED_TARGET).lerp(OPEN_TARGET, p);
    var d = baseDist;
    camera.position.copy(TMP).addScaledVector(DIR, d);

    if (!reduced) {
      camera.position.x += parallax.x * 0.42;
      camera.position.y += parallax.y * 0.20;
      camera.position.z += parallax.x * 0.10;
    }
    camera.lookAt(TMP.x + parallax.x * 0.12, TMP.y, TMP.z);
  }

  /* Fit the real silhouette of the open album — the two pages and the
     tallest standing cards — rather than its bounding box, which is mostly
     empty air above the far edge. */
  function fitCamera() {
    var fillX = 0.88;
    var fillY = 0.74;
    var xEdge = W + 0.12;
    var zEdge = H / 2 + 0.12;
    var pts = [
      new THREE.Vector3(-xEdge, 0.26, -zEdge),
      new THREE.Vector3(xEdge, 0.26, -zEdge),
      new THREE.Vector3(xEdge, 0.26, zEdge),
      new THREE.Vector3(-xEdge, 0.26, zEdge),
      new THREE.Vector3(-W * 0.62, 2.40, -0.55),
      new THREE.Vector3(-W * 0.62, 2.40, 0.55),
      new THREE.Vector3(W * 0.62, 2.40, -0.55),
      new THREE.Vector3(W * 0.62, 2.40, 0.55)
    ];

    var d = 16;
    var v = new THREE.Vector3();
    for (var it = 0; it < 24; it++) {
      camera.position.copy(OPEN_TARGET).addScaledVector(DIR, d);
      camera.lookAt(OPEN_TARGET);
      camera.updateMatrixWorld();

      var mx = 0;
      var my = 0;
      for (var i = 0; i < pts.length; i++) {
        v.copy(pts[i]).project(camera);
        if (Math.abs(v.x) > mx) mx = Math.abs(v.x);
        if (Math.abs(v.y) > my) my = Math.abs(v.y);
      }

      var need = Math.max(mx / fillX, my / fillY);
      if (Math.abs(need - 1) < 0.004) break;
      d *= need;
    }
    baseDist = d;
  }

  /* --------------------------------------------------------------- resize */
  var resizeQueued = false;
  function requestResize() {
    if (resizeQueued) return;
    resizeQueued = true;
    requestAnimationFrame(function () {
      resizeQueued = false;
      resize();
    });
  }

  function resize() {
    if (!renderer) return;
    var w = Math.max(1, window.innerWidth);
    var h = Math.max(1, window.innerHeight);
    var aspect = w / h;

    renderer.setPixelRatio(perf ? perf.pixelRatio() : 1);
    renderer.setSize(w, h, false);

    camera.aspect = aspect;
    camera.fov = aspect < 0.82 ? 44 : 34;
    camera.updateProjectionMatrix();

    if (ambient) ambient.resize();
    fitCamera();
    placeCamera();
  }

  function applyQuality() {
    if (!renderer) return;
    renderer.setPixelRatio(perf.pixelRatio());
    resize();
    if (ambient) ambient.setDensity(perf.ambientDensity());
  }

  /* ------------------------------------------------------------------ ui */
  function updateUI() {
    if (!book) return;
    var info = book.spreadInfo();

    if (ui.current) ui.current.textContent = String(info.index + 1);
    if (ui.total) ui.total.textContent = String(info.total);
    if (ui.label) ui.label.textContent = book.isOpen ? 'spread' : 'cover';

    if (ui.controls) ui.controls.classList.toggle('is-ready', book.isOpen);
    if (ui.hint) ui.hint.classList.toggle('is-gone', book.isOpen);
    if (ui.prev) ui.prev.disabled = !book.isOpen;
    if (ui.next) ui.next.disabled = !book.isOpen || info.index >= info.total - 1;
  }

  function syncSound() {
    if (!ui.sound) return;
    var on = A.Music.enabled();
    ui.sound.setAttribute('aria-pressed', on ? 'true' : 'false');
    ui.sound.setAttribute('aria-label', on ? 'Turn music off' : 'Turn music on');
  }

  function setOverlay(el, open) {
    if (!el) return;
    el.hidden = false;
    el.classList.toggle('is-open', open);
    el.setAttribute('aria-hidden', open ? 'false' : 'true');
    blocked = [ui.viewer, ui.reader, ui.helpOverlay].some(function (o) {
      return o && o.classList.contains('is-open');
    });
  }

  /* ---- photographs ---------------------------------------------------- */
  function showPhoto(index) {
    if (!photos.length) return;
    viewerIndex = ((index % photos.length) + photos.length) % photos.length;
    var p = photos[viewerIndex];

    if (ui.viewerImg) {
      ui.viewerImg.classList.remove('is-loaded');
      ui.viewerImg.onload = function () { ui.viewerImg.classList.add('is-loaded'); };
      ui.viewerImg.onerror = function () { ui.viewerImg.classList.add('is-loaded'); };
      ui.viewerImg.src = p.src;
      ui.viewerImg.alt = p.title || 'Photograph';
    }
    if (ui.viewerTitle) ui.viewerTitle.textContent = p.title || '';
    if (ui.viewerNote) ui.viewerNote.textContent = p.caption || p.note || '';
    if (ui.viewerCount) {
      ui.viewerCount.textContent = (viewerIndex + 1) + '  /  ' + photos.length;
    }
    if (ui.viewerPrev) ui.viewerPrev.hidden = photos.length < 2;
    if (ui.viewerNext) ui.viewerNext.hidden = photos.length < 2;
  }

  function openViewer(photo) {
    if (!photos.length) return;
    var i = photos.indexOf(photo);
    showPhoto(i < 0 ? 0 : i);
    setOverlay(ui.viewer, true);
    if (ui.viewerClose) ui.viewerClose.focus();
  }

  function closeViewer() {
    setOverlay(ui.viewer, false);
  }

  /* ---- letters -------------------------------------------------------- */
  function openLetter(page) {
    var list = C.finalPages || [];
    var index = page && page.letterIndex != null ? page.letterIndex : 0;
    var def = list[index] || {};

    if (ui.letterEyebrow) ui.letterEyebrow.textContent = def.eyebrow || '';
    if (ui.letterTitle) ui.letterTitle.textContent = def.title || '';

    if (ui.letterBody) {
      ui.letterBody.innerHTML = '';
      (def.body || []).forEach(function (text) {
        var p = document.createElement('p');
        p.textContent = text;
        ui.letterBody.appendChild(p);
      });
    }
    if (ui.letterSign) ui.letterSign.textContent = def.sign || '';
    if (ui.letterPaper) ui.letterPaper.scrollTop = 0;

    setOverlay(ui.reader, true);
    if (ui.readerClose) ui.readerClose.focus();
  }

  function closeReader() {
    setOverlay(ui.reader, false);
  }

  /* ---- help ----------------------------------------------------------- */
  function openHelp() {
    setOverlay(ui.helpOverlay, true);
    if (ui.helpClose) ui.helpClose.focus();
  }

  function closeHelp() {
    setOverlay(ui.helpOverlay, false);
  }

  /* ---- fullscreen ----------------------------------------------------- */
  function toggleFullscreen() {
    var doc = document;
    var root = doc.documentElement;
    if (!doc.fullscreenElement && !doc.webkitFullscreenElement) {
      var req = root.requestFullscreen || root.webkitRequestFullscreen;
      if (req) {
        var p = req.call(root);
        if (p && p.catch) p.catch(function () {});
      }
    } else {
      var exit = doc.exitFullscreen || doc.webkitExitFullscreen;
      if (exit) exit.call(doc);
    }
  }

  /* ---- wiring --------------------------------------------------------- */
  function wireOverlay(el, closeFn) {
    if (!el) return;
    el.setAttribute('aria-hidden', 'true');
    el.addEventListener('click', function (e) {
      if (e.target === el) closeFn();
    });
  }

  function bindUI() {
    if (ui.prev) {
      ui.prev.addEventListener('click', function () {
        if (!book) return;
        if (!book.isOpen) { book.open(); return; }
        if (book.current <= 0) { book.close(); return; }
        book.startTurn(-1);
      });
    }

    if (ui.next) {
      ui.next.addEventListener('click', function () {
        if (!book) return;
        if (!book.isOpen) { book.open(); return; }
        book.startTurn(1);
      });
    }

    if (ui.sound) {
      ui.sound.addEventListener('click', function () {
        A.Music.toggle();
        syncSound();
      });
    }

    if (ui.helpBtn) ui.helpBtn.addEventListener('click', openHelp);
    if (ui.helpClose) ui.helpClose.addEventListener('click', closeHelp);
    if (ui.full) ui.full.addEventListener('click', toggleFullscreen);

    if (ui.brand) {
      ui.brand.addEventListener('click', function (e) {
        e.preventDefault();
        if (book && book.isOpen) book.close();
      });
    }

    if (ui.viewerClose) ui.viewerClose.addEventListener('click', closeViewer);
    if (ui.viewerPrev) ui.viewerPrev.addEventListener('click', function () { showPhoto(viewerIndex - 1); });
    if (ui.viewerNext) ui.viewerNext.addEventListener('click', function () { showPhoto(viewerIndex + 1); });

    if (ui.readerClose) ui.readerClose.addEventListener('click', closeReader);

    wireOverlay(ui.viewer, closeViewer);
    wireOverlay(ui.reader, closeReader);
    wireOverlay(ui.helpOverlay, closeHelp);

    window.addEventListener('keydown', onKey);

    // the first real gesture is the only moment the browser lets us start audio
    var once = function () {
      A.Music.autoStart();
      window.removeEventListener('pointerdown', once);
      window.removeEventListener('keydown', once);
    };
    window.addEventListener('pointerdown', once, { passive: true });
    window.addEventListener('keydown', once);
  }

  function onKey(e) {
    if (e.key === 'Escape') {
      if (ui.helpOverlay && ui.helpOverlay.classList.contains('is-open')) { closeHelp(); return; }
      if (ui.reader && ui.reader.classList.contains('is-open')) { closeReader(); return; }
      if (ui.viewer && ui.viewer.classList.contains('is-open')) { closeViewer(); return; }
      if (book && book.isOpen) book.close();
      return;
    }

    if (ui.viewer && ui.viewer.classList.contains('is-open')) {
      if (e.key === 'ArrowLeft') { e.preventDefault(); showPhoto(viewerIndex - 1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); showPhoto(viewerIndex + 1); }
    }
  }

  boot();
})();
