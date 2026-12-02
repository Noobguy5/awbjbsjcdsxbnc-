/* =========================================================================
   Gathered Light — photo manager
   -------------------------------------------------------------------------
   Loads the photographs listed in config.photos, then lays out the album:

       page 1 … n          photographs, 1–3 per page, in manifest order
       one interlude page  only when needed to keep the letters together
       last two pages      the closing letters (always the final spread)

   Nothing here needs a backend: the manifest is the list, the browser is
   never asked to read a directory.
   ========================================================================= */
(function () {
  'use strict';

  var A = (window.ALBUM = window.ALBUM || {});
  var C = A.config;

  // How many photographs land on each successive photo page. The pattern
  // is cycled, so between one and three photographs per page, never the
  // same rhythm twice in a row.
  var CHUNKS = [2, 3, 1, 3, 2, 2, 3, 1];

  var photos = [];
  var pages = [];
  var stats = { total: 0, loaded: 0, failed: [], tainted: false };

  /* Browsers treat a page opened straight from a folder as an opaque origin,
     so a local <img> drawn into a canvas taints it and WebGL refuses to
     upload it. Test once: if that is the case the photographs fall back to
     printed placeholder cards instead of killing the render loop. */
  function cannotUse(img) {
    if (location.protocol !== 'file:') return false;
    try {
      var c = document.createElement('canvas');
      c.width = c.height = 1;
      var ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0, 1, 1);
      ctx.getImageData(0, 0, 1, 1);
      return false;
    } catch (e) {
      return true;
    }
  }

  /* ------------------------------------------------------------- loading */
  function loadOne(entry, index) {
    return new Promise(function (resolve) {
      var img = new Image();
      img.decoding = 'async';
      var done = false;

      var timer = setTimeout(function () {
        if (!done) { done = true; resolve(null); }
      }, 15000);

      img.onload = function () {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve(img);
      };
      img.onerror = function () {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve(null);
      };
      img.src = entry.file;
      if (img.complete && img.naturalWidth) {
        // hot cache
        img.onload();
      }
    }).then(function (img) {
      if (!img) stats.failed.push(entry.file);
      if (img && cannotUse(img)) stats.tainted = true;
      var photo = {
        index: index,
        id: 'photo-' + (index + 1),
        src: entry.file,
        title: entry.title || ('Photograph ' + (index + 1)),
        caption: entry.caption || '',
        note: entry.note || '',
        focus: entry.focus || 'center',
        image: stats.tainted ? null : img,
        pageIndex: -1
      };
      photos[index] = photo;
      stats.loaded++;
      return photo;
    });
  }

  function load(onProgress) {
    var list = (C.photos || []).slice();
    stats.total = list.length;
    var jobs = list.map(function (entry, i) {
      return loadOne(entry, i).then(function (p) {
        if (onProgress) onProgress(stats.loaded, stats.total);
        return p;
      });
    });
    return Promise.all(jobs).then(function () {
      photos = photos.filter(Boolean);
      photos.forEach(function (p, i) { p.index = i; p.id = 'photo-' + (i + 1); });
      return photos;
    });
  }

  /* ------------------------------------------------------------- paging */
  function pad2(n) { return n < 10 ? '0' + n : String(n); }

  function buildPages() {
    pages = [];
    var i = 0;
    var chunk = 0;
    var plate = 0;
    var titles = C.pageTitles && C.pageTitles.length ? C.pageTitles : ['Photographs'];

    while (i < photos.length) {
      var size = Math.min(CHUNKS[chunk % CHUNKS.length], photos.length - i);
      var slice = photos.slice(i, i + size);
      slice.forEach(function (p) { p.pageIndex = pages.length; });

      pages.push({
        kind: 'photo',
        photos: slice,
        photoOffset: i,
        eyebrow: 'plate ' + pad2(++plate),
        title: titles[pages.length % titles.length],
        number: 0,          // filled in below
        side: 'auto'
      });
      i += size;
      chunk++;
    }

    if (!photos.length) {
      // An album with no photographs still opens: one quiet page.
      pages.push({
        kind: 'interlude',
        photos: [],
        eyebrow: C.interlude.eyebrow,
        line: 'No photographs yet \u2014 add yours to assets/photos and list them in js/config.js.',
        number: 0,
        side: 'auto'
      });
    }

    // keep the two letters on one spread: the photo pages must be odd in
    // number, otherwise a quiet interlude page joins them.
    var photoPageCount = pages.filter(function (p) { return p.kind === 'photo'; }).length;
    if (photoPageCount % 2 === 0) {
      pages.push({
        kind: 'interlude',
        photos: [],
        eyebrow: C.interlude.eyebrow,
        line: C.interlude.line,
        script: C.interlude.script,
        number: 0,
        side: 'auto'
      });
    }

    (C.finalPages || []).forEach(function (def, n) {
      pages.push({
        kind: 'letter',
        letterIndex: n,
        photos: [],
        eyebrow: def.eyebrow,
        title: def.title,
        preview: def.preview,
        body: def.body,
        sign: def.sign,
        number: 0,
        side: 'auto'
      });
    });

    pages.forEach(function (p, idx) {
      p.number = idx + 1;                 // physical page number
      p.side = idx % 2 === 0 ? 'right' : 'left';
    });

    return pages;
  }

  A.PhotoManager = {
    load: load,
    buildPages: buildPages,
    getPhotos: function () { return photos; },
    getPages: function () { return pages; },
    getPhotoByIndex: function (i) { return photos[i]; },
    stats: function () { return stats; }
  };
})();
