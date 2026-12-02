/* =========================================================================
   Gathered Light — texture atelier
   -------------------------------------------------------------------------
   Every page, the cover, the inside cover, the paper edges and the photo
   cards are painted into 2D canvases at load time. Nothing is fetched, so
   there are no missing-image surprises and the art stays crisp at any size.

   Exports (window.ALBUM.Textures):
     pageCanvas(def, meta)     → canvas for one album page
     coverCanvas()             → the front cover design
     backCoverCanvas()         → plain cloth for the back board
     insideCoverCanvas()       → the pastedown with its little pocket
     spineCanvas()             → cloth spine with raised bands
     edgeCanvas()              → page-block edge
     shadowCanvas()            → soft contact shadow
     photoCanvas(img, opts)    → a finished photo card face
     photoBackCanvas()         → the back of a photo card
     toTexture(canvas)         → THREE texture with sane settings
   ========================================================================= */
(function () {
  'use strict';

  var A = (window.ALBUM = window.ALBUM || {});
  var C = A.config;

  /* ---------------------------------------------------------------- sizes */
  var PAGE_W = 1280;
  var PAGE_H = Math.round(PAGE_W * (4.15 / 3.0)); // matches the 3D page ratio
  var isSmall = window.matchMedia('(max-width: 820px)').matches;
  if (isSmall) {
    PAGE_W = 960;
    PAGE_H = Math.round(PAGE_W * (4.15 / 3.0));
  }

  var P = C.palette;

  /* ---------------------------------------------------------------- utils */
  function el(w, h) {
    var c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function rng(seed) {
    var a = seed >>> 0 || 1;
    return function () {
      a ^= a << 13; a >>>= 0;
      a ^= a >>> 17;
      a ^= a << 5; a >>>= 0;
      return (a >>> 0) / 4294967296;
    };
  }

  function rgba(hex, alpha) {
    var h = hex.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + alpha + ')';
  }

  function shade(hex, amt) {
    var h = hex.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    var r = Math.max(0, Math.min(255, ((n >> 16) & 255) + amt));
    var g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt));
    var b = Math.max(0, Math.min(255, (n & 255) + amt));
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  /* manual letter-spacing (canvas letterSpacing is not universal) */
  function spacedText(ctx, text, x, y, spacing, align) {
    var chars = String(text).split('');
    var widths = [];
    var total = 0;
    var i;
    for (i = 0; i < chars.length; i++) {
      var w = ctx.measureText(chars[i]).width;
      widths.push(w);
      total += w + spacing;
    }
    total -= spacing;
    var cx = x;
    if (align === 'center') cx = x - total / 2;
    else if (align === 'right') cx = x - total;
    ctx.textAlign = 'left';
    for (i = 0; i < chars.length; i++) {
      ctx.fillText(chars[i], cx, y);
      cx += widths[i] + spacing;
    }
    return total;
  }

  function wrapLines(ctx, text, maxW) {
    var words = String(text).split(/\s+/);
    var lines = [];
    var line = '';
    for (var i = 0; i < words.length; i++) {
      var test = line ? line + ' ' + words[i] : words[i];
      if (ctx.measureText(test).width > maxW && line) {
        lines.push(line);
        line = words[i];
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  /* ------------------------------------------------------------- drawing */
  var noiseTile = null;
  function noisePattern(ctx, w, h, alpha) {
    if (!noiseTile) {
      noiseTile = el(220, 220);
      var nctx = noiseTile.getContext('2d');
      var img = nctx.createImageData(220, 220);
      for (var i = 0; i < img.data.length; i += 4) {
        var v = 150 + Math.random() * 105;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
        img.data[i + 3] = Math.random() * 90;
      }
      nctx.putImageData(img, 0, 0);
    }
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.globalCompositeOperation = 'multiply';
    var pat = ctx.createPattern(noiseTile, 'repeat');
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  function fibers(ctx, w, h, count, seed, color, alpha) {
    var r = rng(seed);
    ctx.save();
    ctx.strokeStyle = color;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 0.8;
    for (var i = 0; i < count; i++) {
      var x = r() * w;
      var y = r() * h;
      var len = 8 + r() * 46;
      var a = (r() - 0.5) * 0.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + Math.cos(a) * len * 0.5, y + Math.sin(a) * len * 0.5 + (r() - 0.5) * 3,
        x + Math.cos(a) * len, y + Math.sin(a) * len);
      ctx.stroke();
    }
    ctx.restore();
  }

  /* A five-petal blossom — used for flowers, confetti and pressed petals. */
  function blossom(ctx, x, y, r, rot, fill, alpha, core) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot || 0);
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    ctx.fillStyle = fill;
    for (var i = 0; i < 5; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI * 2) / 5);
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.58, r * 0.33, r * 0.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    if (core !== false) {
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.19, 0, Math.PI * 2);
      ctx.fillStyle = core || rgba(P.gold, 0.85);
      ctx.fill();
    }
    ctx.restore();
  }

  function leafShape(ctx, x, y, len, rot, fill, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(len * 0.42, -len * 0.2, len, 0);
    ctx.quadraticCurveTo(len * 0.42, len * 0.2, 0, 0);
    ctx.fill();
    ctx.restore();
  }

  /* A slender pressed-flower sprig: curved stem, paired leaves, buds. */
  function sprig(ctx, x, y, len, angle, scale, color, seed, flowerColor) {
    var r = rng(seed || 7);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.35;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(len * 0.12, -len * 0.3, len * 0.5, -len * 0.62, len, -len * 0.92);
    ctx.stroke();

    var pairs = 4 + Math.floor(r() * 3);
    for (var i = 1; i <= pairs; i++) {
      var t = i / (pairs + 1);
      var px = len * (0.1 + t * 0.78);
      var py = -len * (0.18 + t * 0.66);
      var s = (1 - t * 0.45) * len * 0.19;
      leafShape(ctx, px, py, s, -0.55 + (r() - 0.5) * 0.35, color, 0.85);
      leafShape(ctx, px + 2, py, s * 0.92, Math.PI + 0.55 + (r() - 0.5) * 0.35, color, 0.8);
    }
    // buds along the tip
    var buds = 2 + Math.floor(r() * 2);
    for (var b = 0; b < buds; b++) {
      var tt = 0.62 + b * 0.17;
      blossom(ctx, len * (0.18 + tt * 0.7), -len * (0.3 + tt * 0.6), len * 0.075,
        r() * 6, flowerColor || rgba(P.rose, 0.9), 0.9);
    }
    ctx.restore();
  }

  function sparkle(ctx, x, y, r, color, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.quadraticCurveTo(r * 0.14, -r * 0.14, r, 0);
    ctx.quadraticCurveTo(r * 0.14, r * 0.14, 0, r);
    ctx.quadraticCurveTo(-r * 0.14, r * 0.14, -r, 0);
    ctx.quadraticCurveTo(-r * 0.14, -r * 0.14, 0, -r);
    ctx.fill();
    ctx.restore();
  }

  function pearl(ctx, x, y, r, alpha) {
    var g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
    g.addColorStop(0, 'rgba(255,255,252,' + (alpha || 1) + ')');
    g.addColorStop(0.6, 'rgba(248,235,222,' + (alpha || 1) + ')');
    g.addColorStop(1, 'rgba(214,190,178,' + (alpha || 1) * 0.75 + ')');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  /* Fine linen weave, laid over the paper so it reads as a real sheet. */
  function weave(ctx, w, h, alpha, seed) {
    var r = rng(seed || 5);
    var step = Math.max(5, Math.round(w / 150));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 1;
    for (var x = 0; x < w; x += step) {
      ctx.strokeStyle = r() > 0.5 ? 'rgba(140,102,72,0.10)' : 'rgba(255,250,238,0.20)';
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5 + (r() - 0.5) * 1.2, h);
      ctx.stroke();
    }
    for (var y = 0; y < h; y += step + 1) {
      ctx.strokeStyle = r() > 0.5 ? 'rgba(255,249,236,0.18)' : 'rgba(140,102,72,0.08)';
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(w, y + 0.5 + (r() - 0.5) * 1.2);
      ctx.stroke();
    }
    ctx.restore();
  }

  /* Fine paper tooth, tiled as a bump map so the sheets read as matte stock
     instead of printed vinyl. Created once and shared by every page. */
  var bumpTex = null;
  function bumpTexture() {
    if (bumpTex) return bumpTex;
    var s = 256;
    var c = el(s, s);
    var ctx = c.getContext('2d');
    var img = ctx.createImageData(s, s);
    for (var i = 0; i < img.data.length; i += 4) {
      var v = 128 + (Math.random() - 0.5) * 120;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    ctx.strokeStyle = 'rgba(255,255,255,0.30)';
    ctx.lineWidth = 1;
    var r = rng(77);
    for (var k = 0; k < 120; k++) {
      var x = r() * s;
      var y = r() * s;
      var len = 4 + r() * 14;
      var a = (r() - 0.5) * 0.9;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
      ctx.stroke();
    }
    bumpTex = toTexture(c, { wrap: true });
    if (THREE.LinearEncoding !== undefined) bumpTex.encoding = THREE.LinearEncoding;
    bumpTex.repeat.set(5, 7);
    return bumpTex;
  }

  /* ---------------------------------------------------------- paper base */
  function paperBase(ctx, w, h, opts) {
    opts = opts || {};
    var side = opts.side || 'right';
    var g = ctx.createLinearGradient(0, 0, w * 0.6, h);
    g.addColorStop(0, opts.light || '#f8ebd4');
    g.addColorStop(0.45, P.paper);
    g.addColorStop(1, shade(P.paper, -22));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // mottled warm stains, so the sheet is never a flat field
    var r = rng(opts.seed || 11);
    for (var i = 0; i < 9; i++) {
      var sx = r() * w;
      var sy = r() * h;
      var rad = (0.10 + r() * 0.30) * w;
      var sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, rad);
      var a = 0.05 + r() * 0.08;
      sg.addColorStop(0, 'rgba(190,148,108,' + a + ')');
      sg.addColorStop(1, 'rgba(190,148,108,0)');
      ctx.fillStyle = sg;
      ctx.fillRect(0, 0, w, h);
    }

    weave(ctx, w, h, 0.5, (opts.seed || 11) + 9);
    fibers(ctx, w, h, 420, (opts.seed || 11) + 3, 'rgba(146,110,80,0.34)', 0.55);
    noisePattern(ctx, w, h, 0.55);

    // spine gutter shadow — pages curve down into the binding
    var gw = w * 0.18;
    var gutter = ctx.createLinearGradient(side === 'left' ? w : 0, 0, side === 'left' ? w - gw : gw, 0);
    gutter.addColorStop(0, 'rgba(106,70,58,0.32)');
    gutter.addColorStop(0.45, 'rgba(106,70,58,0.10)');
    gutter.addColorStop(1, 'rgba(106,70,58,0)');
    ctx.fillStyle = gutter;
    ctx.fillRect(side === 'left' ? w - gw : 0, 0, gw, h);

    // outer edge lift
    var ow = w * 0.055;
    var outer = ctx.createLinearGradient(side === 'left' ? 0 : w, 0, side === 'left' ? ow : w - ow, 0);
    outer.addColorStop(0, 'rgba(104,70,56,0.24)');
    outer.addColorStop(1, 'rgba(104,70,56,0)');
    ctx.fillStyle = outer;
    ctx.fillRect(side === 'left' ? 0 : w - ow, 0, ow, h);

    // top / bottom subtle falloff
    var tv = ctx.createLinearGradient(0, 0, 0, h * 0.16);
    tv.addColorStop(0, 'rgba(112,74,60,0.16)');
    tv.addColorStop(1, 'rgba(112,74,60,0)');
    ctx.fillStyle = tv;
    ctx.fillRect(0, 0, w, h * 0.16);

    var bv = ctx.createLinearGradient(0, h, 0, h * 0.9);
    bv.addColorStop(0, 'rgba(112,74,60,0.10)');
    bv.addColorStop(1, 'rgba(112,74,60,0)');
    ctx.fillStyle = bv;
    ctx.fillRect(0, h * 0.9, w, h * 0.1);
  }

  function pageBorder(ctx, w, h, side) {
    var inset = Math.round(w * 0.055);
    var inner = inset + Math.round(w * 0.012);
    ctx.save();
    ctx.strokeStyle = rgba(P.gold, 0.42);
    ctx.lineWidth = 1.2;
    ctx.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
    ctx.strokeStyle = rgba(P.rose, 0.20);
    ctx.lineWidth = 0.8;
    ctx.strokeRect(inner, inner, w - inner * 2, h - inner * 2);

    // corner ticks
    ctx.strokeStyle = rgba(P.gold, 0.7);
    ctx.lineWidth = 1.4;
    var t = w * 0.028;
    var i2 = inset - 5;
    var corners = [
      [i2, i2, 1, 1],
      [w - i2, i2, -1, 1],
      [i2, h - i2, 1, -1],
      [w - i2, h - i2, -1, -1]
    ];
    for (var i = 0; i < corners.length; i++) {
      var c = corners[i];
      ctx.beginPath();
      ctx.moveTo(c[0] + c[2] * t, c[1]);
      ctx.lineTo(c[0], c[1]);
      ctx.lineTo(c[0], c[1] + c[3] * t);
      ctx.stroke();
    }
    ctx.restore();
  }

  function pageNumber(ctx, w, h, n, side) {
    if (!n) return;
    ctx.save();
    ctx.font = '400 ' + Math.round(w * 0.021) + 'px "Cormorant Garamond", Georgia, serif';
    ctx.fillStyle = rgba(P.inkSoft, 0.62);
    ctx.textAlign = 'center';
    var x = side === 'left' ? w * 0.5 : w * 0.5;
    spacedText(ctx, String(n), x, h * 0.958, w * 0.006, 'center');
    ctx.restore();
  }

  /* Decorative pressed-flower cluster in a page corner. */
  function cornerFlora(ctx, w, h, side, seed) {
    var r = rng(seed || 5);
    ctx.save();
    if (side === 'left') {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    sprig(ctx, w * 0.06, h * 0.115, w * 0.30, -0.14, 1, rgba(P.roseDeep, 0.5), 3 + seed,
      rgba(P.blushDeep, 0.85));
    blossom(ctx, w * 0.075, h * 0.075, w * 0.026, r() * 3, rgba(P.blushDeep, 0.75), 0.9);
    blossom(ctx, w * 0.115, h * 0.128, w * 0.017, r() * 3, rgba(P.lavender, 0.55), 0.8);
    sparkle(ctx, w * 0.16, h * 0.062, w * 0.011, rgba(P.gold, 0.7), 0.9);
    ctx.restore();
  }

  /* ------------------------------------------------------------- the pages */
  function pageCanvas(def, meta) {
    var w = PAGE_W;
    var h = PAGE_H;
    var c = el(w, h);
    var ctx = c.getContext('2d');
    var side = meta.side || 'right';
    var seed = (meta.index || 1) * 97 + (def.kind === 'letter' ? 41 : 7);

    if (def.kind === 'insideCover') {
      return insideCoverCanvas();
    }

    paperBase(ctx, w, h, { side: side, seed: seed });
    pageBorder(ctx, w, h, side);

    var cx = side === 'left' ? w * 0.47 : w * 0.53;

    if (def.kind === 'photo') {
      cornerFlora(ctx, w, h, side, seed);

      // eyebrow, top
      ctx.save();
      ctx.font = '500 ' + Math.round(w * 0.019) + 'px "Cormorant Garamond", Georgia, serif';
      ctx.fillStyle = rgba(P.roseDeep, 0.72);
      spacedText(ctx, def.eyebrow || 'PLATE', w * 0.5, h * 0.085, w * 0.011, 'center');

      // title + caption in the near band (kept clear of standing photographs)
      ctx.font = '500 ' + Math.round(w * 0.058) + 'px "Cormorant Garamond", Georgia, serif';
      ctx.fillStyle = rgba(P.ink, 0.94);
      var title = def.title || '';
      var tw = spacedText(ctx, title, w * 0.5, h * 0.845, w * 0.004, 'center');

      // rule under the title
      ctx.strokeStyle = rgba(P.gold, 0.5);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(w * 0.5 - tw * 0.36, h * 0.867);
      ctx.lineTo(w * 0.5 + tw * 0.36, h * 0.867);
      ctx.stroke();
      sparkle(ctx, w * 0.5, h * 0.867, w * 0.008, rgba(P.gold, 0.8), 0.8);

      if (def.caption) {
        ctx.font = '400 ' + Math.round(w * 0.043) + 'px "Caveat", "Segoe Script", cursive';
        ctx.fillStyle = rgba(P.ink, 0.95);
        var lines = wrapLines(ctx, def.caption, w * 0.62);
        for (var i = 0; i < lines.length && i < 2; i++) {
          ctx.fillText(lines[i], w * 0.5, h * 0.902 + i * h * 0.032);
        }
      }
      ctx.restore();
      pageNumber(ctx, w, h, def.number, side);
      return c;
    }

    if (def.kind === 'letter') {
      cornerFlora(ctx, w, h, side === 'left' ? 'right' : 'left', seed + 4);
      ctx.save();
      ctx.textAlign = 'center';

      // small top ornament
      ctx.strokeStyle = rgba(P.gold, 0.55);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(w * 0.5 - w * 0.07, h * 0.072);
      ctx.lineTo(w * 0.5 + w * 0.07, h * 0.072);
      ctx.stroke();
      sparkle(ctx, w * 0.5, h * 0.072, w * 0.012, rgba(P.gold, 0.85), 0.9);

      ctx.font = '500 ' + Math.round(w * 0.0175) + 'px "Cormorant Garamond", Georgia, serif';
      ctx.fillStyle = rgba(P.roseDeep, 0.78);
      spacedText(ctx, (def.eyebrow || '').toUpperCase(), w * 0.5, h * 0.115, w * 0.012, 'center');

      // title, shrunk until it fits on one line
      var titleText = def.title || '';
      var tSize = Math.round(w * 0.050);
      ctx.font = '400 ' + tSize + 'px "Cormorant Garamond", Georgia, serif';
      while (tSize > Math.round(w * 0.032) && ctx.measureText(titleText).width > w * 0.82) {
        tSize -= 2;
        ctx.font = '400 ' + tSize + 'px "Cormorant Garamond", Georgia, serif';
      }
      ctx.fillStyle = rgba(P.roseDeep, 0.95);
      spacedText(ctx, titleText, w * 0.5, h * 0.169, w * 0.0015, 'center');

      // rule under the title
      ctx.strokeStyle = rgba(P.gold, 0.5);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(w * 0.5 - w * 0.085, h * 0.203);
      ctx.lineTo(w * 0.5 + w * 0.085, h * 0.203);
      ctx.stroke();
      ctx.restore();

      var body = def.body || [];
      if (body.length) {
        // Print the whole letter on the page, shrinking until it fills the
        // available block without spilling past the signature.
        var maxW = w * 0.82;
        var x0 = w * 0.09;
        var top = h * 0.228;
        var bottom = h * 0.895;
        var maxH = bottom - top;
        var size = Math.round(w * 0.031);
        var minSize = Math.round(w * 0.020);
        var layout;
        while (true) {
          var lh = Math.round(size * 1.42);
          var gap = Math.round(size * 0.62);
          ctx.font = '500 ' + size + 'px "Cormorant Garamond", Georgia, serif';
          var blocks = body.map(function (t) { return wrapLines(ctx, t, maxW); });
          var lineCount = blocks.reduce(function (n, b) { return n + b.length; }, 0);
          var height = lineCount * lh + (body.length - 1) * gap;
          layout = { blocks: blocks, lh: lh, gap: gap, size: size, height: height };
          if (height <= maxH || size <= minSize) break;
          size -= 1;
        }

        ctx.save();
        ctx.textAlign = 'left';
        ctx.font = '500 ' + layout.size + 'px "Cormorant Garamond", Georgia, serif';
        ctx.fillStyle = rgba(P.ink, 0.97);
        var y = top + layout.size;
        for (var b = 0; b < layout.blocks.length; b++) {
          var lines = layout.blocks[b];
          for (var li = 0; li < lines.length; li++) {
            if (y > bottom) break;
            var indent = li === 0 ? w * 0.026 : 0;
            ctx.fillText(lines[li], x0 + indent, y);
            y += layout.lh;
          }
          if (b < layout.blocks.length - 1) y += layout.gap;
        }
        ctx.restore();
      } else {
        // fallback for handwritten previews when no body is supplied
        ctx.save();
        ctx.textAlign = 'center';
        ctx.font = '400 ' + Math.round(w * 0.042) + 'px "Caveat", "Segoe Script", cursive';
        ctx.fillStyle = rgba(P.ink, 0.9);
        var pl = def.preview || [];
        var startY = h * 0.40;
        for (var p = 0; p < pl.length; p++) {
          ctx.fillText(pl[p], w * 0.5, startY + p * h * 0.05);
        }
        ctx.restore();
      }

      if (def.sign) {
        ctx.save();
        ctx.textAlign = 'right';
        ctx.font = '400 ' + Math.round(w * 0.036) + 'px "Caveat", "Segoe Script", cursive';
        ctx.fillStyle = rgba(P.ink, 0.86);
        ctx.fillText(def.sign, w * 0.885, h * 0.932);
        ctx.restore();
      }

      pageNumber(ctx, w, h, def.number, side);
      return c;
    }

    if (def.kind === 'interlude') {
      var cx0 = w * 0.5;
      sprig(ctx, cx0 - w * 0.10, h * 0.52, w * 0.22, -0.9, 0.85, rgba(P.roseDeep, 0.45), 21,
        rgba(P.blushDeep, 0.8));
      sprig(ctx, cx0 + w * 0.10, h * 0.52, w * 0.22, Math.PI + 0.9, 0.85, rgba(P.roseDeep, 0.45), 33,
        rgba(P.blushDeep, 0.8));
      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = '400 ' + Math.round(w * 0.05) + 'px "Caveat", "Segoe Script", cursive';
      ctx.fillStyle = rgba(P.ink, 0.78);
      var il = wrapLines(ctx, def.line || '', w * 0.6);
      for (var q = 0; q < il.length; q++) {
        ctx.fillText(il[q], cx0, h * 0.60 + q * h * 0.05);
      }
      ctx.font = '500 ' + Math.round(w * 0.017) + 'px "Cormorant Garamond", Georgia, serif';
      ctx.fillStyle = rgba(P.roseDeep, 0.6);
      spacedText(ctx, (def.eyebrow || '').toUpperCase(), cx0, h * 0.72, w * 0.014, 'center');
      ctx.restore();
      pageNumber(ctx, w, h, def.number, side);
      return c;
    }

    // fallback: quiet cream page
    pageNumber(ctx, w, h, def.number, side);
    return c;
  }

  /* --------------------------------------------------- inside front cover */
  function insideCoverCanvas() {
    var w = PAGE_W;
    var h = PAGE_H;
    var c = el(w, h);
    var ctx = c.getContext('2d');

    paperBase(ctx, w, h, { side: 'left', seed: 123 });
    pageBorder(ctx, w, h, 'left');

    // pocket, lower third
    var py = h * 0.70;
    var px = w * 0.13;
    var pw = w * 0.74;
    var ph = h * 0.20;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(px, py + ph);
    ctx.lineTo(px, py + ph * 0.28);
    ctx.quadraticCurveTo(px + pw * 0.5, py - ph * 0.12, px + pw, py + ph * 0.28);
    ctx.lineTo(px + pw, py + ph);
    ctx.closePath();
    var pg = ctx.createLinearGradient(px, py, px + pw, py + ph);
    pg.addColorStop(0, rgba(P.blush, 0.95));
    pg.addColorStop(1, rgba(P.blushDeep, 0.92));
    ctx.fillStyle = pg;
    ctx.fill();
    ctx.strokeStyle = rgba(P.roseDeep, 0.35);
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // stitching
    ctx.setLineDash([5, 7]);
    ctx.strokeStyle = rgba('#ffffff', 0.5);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(px + 9, py + ph - 9);
    ctx.lineTo(px + 9, py + ph * 0.32);
    ctx.quadraticCurveTo(px + pw * 0.5, py - ph * 0.04, px + pw - 9, py + ph * 0.32);
    ctx.lineTo(px + pw - 9, py + ph - 9);
    ctx.stroke();
    ctx.setLineDash([]);

    // tucked card
    var cw = w * 0.34;
    var chh = h * 0.20;
    var cx1 = w * 0.5;
    var cy1 = py + ph * 0.42;
    ctx.save();
    ctx.translate(cx1, cy1);
    ctx.rotate(-0.035);
    ctx.fillStyle = 'rgba(80,50,50,0.14)';
    ctx.filter = 'blur(6px)';
    ctx.fillRect(-cw / 2 + 3, -chh + 6, cw, chh);
    ctx.filter = 'none';
    var cg = ctx.createLinearGradient(0, -chh, 0, 0);
    cg.addColorStop(0, '#fffdf7');
    cg.addColorStop(1, '#f8efe0');
    ctx.fillStyle = cg;
    ctx.fillRect(-cw / 2, -chh, cw, chh);
    ctx.strokeStyle = rgba(P.gold, 0.45);
    ctx.lineWidth = 1;
    ctx.strokeRect(-cw / 2 + 8, -chh + 8, cw - 16, chh - 16);
    ctx.fillStyle = rgba(P.roseDeep, 0.85);
    ctx.font = '400 ' + Math.round(w * 0.045) + 'px "Caveat", "Segoe Script", cursive';
    ctx.textAlign = 'center';
    ctx.fillText(C.insideCover.card || '', 0, -chh * 0.36);
    blossom(ctx, 0, -chh * 0.62, w * 0.014, 0.4, rgba(P.blushDeep, 0.75), 0.9);
    ctx.restore();
    ctx.restore();

    // script above the pocket
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = '400 ' + Math.round(w * 0.052) + 'px "Caveat", "Segoe Script", cursive';
    ctx.fillStyle = rgba(P.ink, 0.86);
    ctx.fillText(C.insideCover.script || '', w * 0.5, h * 0.42);
    ctx.font = '400 ' + Math.round(w * 0.038) + 'px "Caveat", "Segoe Script", cursive';
    ctx.fillStyle = rgba(P.inkSoft, 0.8);
    var nl = wrapLines(ctx, C.insideCover.note || '', w * 0.6);
    for (var i = 0; i < nl.length; i++) {
      ctx.fillText(nl[i], w * 0.5, h * 0.485 + i * h * 0.033);
    }

    // little ornament + kicker at the top
    ctx.font = '500 ' + Math.round(w * 0.017) + 'px "Cormorant Garamond", Georgia, serif';
    ctx.fillStyle = rgba(P.roseDeep, 0.7);
    spacedText(ctx, (C.insideCover.kicker || '').toUpperCase(), w * 0.5, h * 0.145, w * 0.016, 'center');
    ctx.strokeStyle = rgba(P.gold, 0.45);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(w * 0.5 - w * 0.055, h * 0.185);
    ctx.lineTo(w * 0.5 + w * 0.055, h * 0.185);
    ctx.stroke();
    sparkle(ctx, w * 0.5, h * 0.185, w * 0.015, rgba(P.gold, 0.8), 0.9);

    sprig(ctx, w * 0.5 - w * 0.075, h * 0.245, w * 0.15, -1.0, 0.9, rgba(P.roseDeep, 0.4), 12,
      rgba(P.blushDeep, 0.75));
    sprig(ctx, w * 0.5 + w * 0.075, h * 0.245, w * 0.15, Math.PI + 1.0, 0.9, rgba(P.roseDeep, 0.4), 18,
      rgba(P.blushDeep, 0.75));
    ctx.restore();

    return c;
  }

  /* ------------------------------------------------------------ the cover */
  function cloth(ctx, w, h, base, seed) {
    var g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, shade(base, 12));
    g.addColorStop(0.45, base);
    g.addColorStop(1, shade(base, -14));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // woven diagonal threads
    ctx.save();
    ctx.globalAlpha = 0.055;
    ctx.strokeStyle = '#5c2f36';
    ctx.lineWidth = 1.6;
    for (var i = -h; i < w + h; i += 7) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + h, h);
      ctx.stroke();
    }
    ctx.strokeStyle = '#ffffff';
    for (var j = -h; j < w + h; j += 9) {
      ctx.beginPath();
      ctx.moveTo(j, 0);
      ctx.lineTo(j - h, h);
      ctx.stroke();
    }
    ctx.restore();
    noisePattern(ctx, w, h, 0.55);
    fibers(ctx, w, h, 200, seed || 3, 'rgba(120,70,80,0.18)', 0.45);

    // soft light from the upper left
    var lg = ctx.createRadialGradient(w * 0.26, h * 0.16, 0, w * 0.26, h * 0.16, w * 0.95);
    lg.addColorStop(0, 'rgba(255,246,240,0.34)');
    lg.addColorStop(0.55, 'rgba(255,246,240,0.06)');
    lg.addColorStop(1, 'rgba(90,45,52,0.16)');
    ctx.fillStyle = lg;
    ctx.fillRect(0, 0, w, h);
  }

  function coverCanvas() {
    var w = PAGE_W;
    var h = PAGE_H;
    var c = el(w, h);
    var ctx = c.getContext('2d');

    cloth(ctx, w, h, '#e2b3b9', 31);

    // inset gold rules
    ctx.save();
    ctx.strokeStyle = rgba(P.goldSoft, 0.75);
    ctx.lineWidth = 1.6;
    ctx.strokeRect(w * 0.055, h * 0.048, w * 0.89, h * 0.904);
    ctx.strokeStyle = rgba(P.goldSoft, 0.32);
    ctx.lineWidth = 1;
    ctx.strokeRect(w * 0.072, h * 0.061, w * 0.856, h * 0.878);

    // pearls at the inner frame corners
    pearl(ctx, w * 0.072, h * 0.061, w * 0.0075, 0.9);
    pearl(ctx, w * 0.928, h * 0.061, w * 0.0075, 0.9);
    pearl(ctx, w * 0.072, h * 0.939, w * 0.0075, 0.9);
    pearl(ctx, w * 0.928, h * 0.939, w * 0.0075, 0.9);

    // delicate oval wreath behind the title
    ctx.strokeStyle = rgba(P.gold, 0.42);
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.455, w * 0.30, h * 0.175, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = rgba(P.gold, 0.2);
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.455, w * 0.315, h * 0.188, 0, 0, Math.PI * 2);
    ctx.stroke();

    // growing sprigs on the wreath's shoulders
    sprig(ctx, w * 0.235, h * 0.56, w * 0.20, -0.35, 0.85, rgba(P.gold, 0.62), 44, rgba(P.cream, 0.85));
    sprig(ctx, w * 0.765, h * 0.56, w * 0.20, Math.PI + 0.35, 0.85, rgba(P.gold, 0.62), 51, rgba(P.cream, 0.85));

    // monogram
    ctx.textAlign = 'center';
    ctx.font = '400 ' + Math.round(w * 0.055) + 'px "Cormorant Garamond", Georgia, serif';
    ctx.fillStyle = rgba('#fff6ee', 0.72);
    ctx.fillText(C.cover.monogram || '✦', w * 0.5, h * 0.335);

    // eyebrow
    ctx.font = '500 ' + Math.round(w * 0.0175) + 'px "Cormorant Garamond", Georgia, serif';
    ctx.fillStyle = rgba('#6f4149', 0.62);
    spacedText(ctx, (C.cover.eyebrow || '').toUpperCase(), w * 0.5, h * 0.402, w * 0.0075, 'center');

    // embossed title: light lip above, warm shadow below
    var titleSize = Math.round(w * 0.088);
    ctx.font = '500 ' + titleSize + 'px "Cormorant Garamond", Georgia, serif';
    ctx.fillStyle = 'rgba(255,247,240,0.55)';
    spacedText(ctx, C.cover.title || '', w * 0.5, h * 0.487, w * 0.008, 'center');
    var tg = ctx.createLinearGradient(0, h * 0.44, 0, h * 0.50);
    tg.addColorStop(0, '#8d5b63');
    tg.addColorStop(0.55, '#734750');
    tg.addColorStop(1, '#5f3a42');
    ctx.fillStyle = tg;
    ctx.shadowColor = 'rgba(60,28,34,0.35)';
    ctx.shadowBlur = 5;
    ctx.shadowOffsetY = 2;
    spacedText(ctx, C.cover.title || '', w * 0.5, h * 0.486, w * 0.008, 'center');
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    // rule + diamond
    var ry = h * 0.532;
    ctx.strokeStyle = rgba(P.goldSoft, 0.8);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(w * 0.5 - w * 0.10, ry);
    ctx.lineTo(w * 0.5 - w * 0.035, ry);
    ctx.moveTo(w * 0.5 + w * 0.035, ry);
    ctx.lineTo(w * 0.5 + w * 0.10, ry);
    ctx.stroke();
    sparkle(ctx, w * 0.5, ry, w * 0.012, 'rgba(255,246,236,0.85)', 0.95);

    // subtitle
    ctx.font = 'italic 400 ' + Math.round(w * 0.028) + 'px "Cormorant Garamond", Georgia, serif';
    ctx.fillStyle = 'rgba(255,248,242,0.72)';
    spacedText(ctx, (C.cover.subtitle || '').toLowerCase(), w * 0.5, h * 0.575, w * 0.004, 'center');

    // lower ornament
    sprig(ctx, w * 0.5 - w * 0.005, h * 0.735, w * 0.10, -1.4, 1.0, rgba(P.gold, 0.55), 61, rgba(P.cream, 0.8));
    sprig(ctx, w * 0.5 + w * 0.005, h * 0.735, w * 0.10, Math.PI + 1.4, 1.0, rgba(P.gold, 0.55), 66, rgba(P.cream, 0.8));
    ctx.font = '400 ' + Math.round(w * 0.020) + 'px "Cormorant Garamond", Georgia, serif';
    ctx.fillStyle = rgba('#6f4149', 0.45);
    spacedText(ctx, 'MCMXXIV', w * 0.5, h * 0.875, w * 0.012, 'center');

    // gentle outer vignette to sell the board
    var vg = ctx.createRadialGradient(w * 0.5, h * 0.42, w * 0.2, w * 0.5, h * 0.5, w * 0.82);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(80,40,48,0.20)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    return c;
  }

  function backCoverCanvas() {
    var c = el(PAGE_W, PAGE_H);
    var ctx = c.getContext('2d');
    cloth(ctx, PAGE_W, PAGE_H, '#dcacb3', 9);
    var vg = ctx.createRadialGradient(PAGE_W * 0.5, PAGE_H * 0.45, PAGE_W * 0.2, PAGE_W * 0.5, PAGE_H * 0.5, PAGE_W * 0.8);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(80,40,48,0.22)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, PAGE_W, PAGE_H);
    return c;
  }

  function spineCanvas() {
    var w = 256;
    var h = 1024;
    var c = el(w, h);
    var ctx = c.getContext('2d');
    var g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, '#b98b93');
    g.addColorStop(0.18, '#d9a9b0');
    g.addColorStop(0.55, '#e5b8be');
    g.addColorStop(1, '#b8868e');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    noisePattern(ctx, w, h, 0.45);

    // raised bands
    for (var i = 1; i <= 4; i++) {
      var y = (h / 5) * i;
      var bg = ctx.createLinearGradient(0, y - 12, 0, y + 12);
      bg.addColorStop(0, 'rgba(255,246,238,0.30)');
      bg.addColorStop(0.5, 'rgba(120,70,78,0.18)');
      bg.addColorStop(1, 'rgba(255,246,238,0.18)');
      ctx.fillStyle = bg;
      ctx.fillRect(0, y - 12, w, 24);
      ctx.strokeStyle = 'rgba(195,160,117,0.45)';
      ctx.lineWidth = 1;
      ctx.strokeRect(14, y - 8, w - 28, 16);
    }

    // vertical title
    ctx.save();
    ctx.translate(w * 0.5, h * 0.5);
    ctx.rotate(Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.font = '500 ' + Math.round(w * 0.15) + 'px "Cormorant Garamond", Georgia, serif';
    ctx.fillStyle = 'rgba(255,248,242,0.55)';
    spacedText(ctx, (C.cover.spine || '').toUpperCase(), 2, 1.5, 9, 'center');
    ctx.fillStyle = 'rgba(110,62,70,0.62)';
    spacedText(ctx, (C.cover.spine || '').toUpperCase(), 0, 0, 9, 'center');
    ctx.restore();

    // edge shading
    var eg = ctx.createLinearGradient(0, 0, w, 0);
    eg.addColorStop(0, 'rgba(70,35,42,0.35)');
    eg.addColorStop(0.2, 'rgba(70,35,42,0)');
    eg.addColorStop(0.8, 'rgba(70,35,42,0)');
    eg.addColorStop(1, 'rgba(70,35,42,0.35)');
    ctx.fillStyle = eg;
    ctx.fillRect(0, 0, w, h);
    return c;
  }

  function edgeCanvas() {
    var w = 512;
    var h = 256;
    var c = el(w, h);
    var ctx = c.getContext('2d');
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#f7ead8');
    g.addColorStop(0.5, '#fdf5e8');
    g.addColorStop(1, '#efdfcb');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // leaf edges
    var r = rng(4);
    for (var i = 0; i < h; i += 3) {
      ctx.strokeStyle = 'rgba(160,124,98,' + (0.10 + r() * 0.2) + ')';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, i + 0.5);
      ctx.lineTo(w, i + 0.5 + (r() - 0.5) * 0.8);
      ctx.stroke();
    }
    noisePattern(ctx, w, h, 0.4);
    return c;
  }

  function shadowCanvas() {
    var s = 256;
    var c = el(s, s);
    var ctx = c.getContext('2d');
    var g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(74,42,44,0.55)');
    g.addColorStop(0.35, 'rgba(74,42,44,0.34)');
    g.addColorStop(0.7, 'rgba(74,42,44,0.10)');
    g.addColorStop(1, 'rgba(74,42,44,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    return c;
  }

  /* ----------------------------------------------------------- photo card */
  /* A finished photo card: warm paper mat, image window, handwritten line. */
  function photoCanvas(img, opts) {
    opts = opts || {};
    var CW = 960;
    var CH = 1200;
    var c = el(CW, CH);
    var ctx = c.getContext('2d');
    var pad = 35;
    var bottom = opts.caption ? 128 : 45;

    // paper card
    var g = ctx.createLinearGradient(0, 0, CW, CH);
    g.addColorStop(0, '#fffefb');
    g.addColorStop(0.55, '#fdf9f0');
    g.addColorStop(1, '#f7ecda');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, CW, CH);
    noisePattern(ctx, CW, CH, 0.38);

    var iw = CW - pad * 2;
    var ih = CH - pad - bottom;
    var draw = fitCover(img, iw, ih, opts.focus);
    ctx.save();
    ctx.beginPath();
    ctx.rect(pad, pad, iw, ih);
    ctx.clip();
    ctx.drawImage(img, draw.x, draw.y, draw.w, draw.h);
    // gentle warm grade + soft vignette, but keep the photograph's contrast
    ctx.fillStyle = 'rgba(255,232,214,0.05)';
    ctx.fillRect(pad, pad, iw, ih);
    var vg = ctx.createRadialGradient(pad + iw / 2, pad + ih / 2, ih * 0.28, pad + iw / 2, pad + ih / 2, ih * 0.80);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(50,28,24,0.26)');
    ctx.fillStyle = vg;
    ctx.fillRect(pad, pad, iw, ih);
    ctx.restore();

    // printed window: a crisp hairline and a deeper frame shadow
    ctx.strokeStyle = 'rgba(88,58,44,0.32)';
    ctx.lineWidth = 2;
    ctx.strokeRect(pad + 1, pad + 1, iw - 2, ih - 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1;
    ctx.strokeRect(pad + 4.5, pad + 4.5, iw - 9, ih - 9);

    if (opts.caption) {
      ctx.font = '400 ' + Math.round(CW * 0.052) + 'px "Caveat", "Segoe Script", cursive';
      ctx.fillStyle = 'rgba(106,81,71,0.88)';
      ctx.textAlign = 'center';
      var line = opts.caption;
      while (ctx.measureText(line).width > CW * 0.86 && line.length > 4) {
        line = line.slice(0, -2);
      }
      ctx.fillText(line, CW / 2, CH - 34);
    }
    return c;
  }

  function photoBackCanvas() {
    var CW = 960;
    var CH = 1200;
    var c = el(CW, CH);
    var ctx = c.getContext('2d');
    var g = ctx.createLinearGradient(0, 0, CW, CH);
    g.addColorStop(0, '#fffcf4');
    g.addColorStop(1, '#f3e8d6');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, CW, CH);
    noisePattern(ctx, CW, CH, 0.4);
    ctx.strokeStyle = 'rgba(195,160,117,0.35)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(40, 40, CW - 80, CH - 80);
    ctx.font = '400 ' + Math.round(CW * 0.09) + 'px "Cormorant Garamond", Georgia, serif';
    ctx.fillStyle = 'rgba(181,124,134,0.55)';
    ctx.textAlign = 'center';
    ctx.fillText('✦', CW / 2, CH / 2 + CW * 0.03);
    return c;
  }

  /* cover-fit maths for the photo window */
  function fitCover(img, w, h, focus) {
    var ir = img.naturalWidth / img.naturalHeight;
    var br = w / h;
    var dw, dh, dx, dy;
    if (ir > br) {
      dh = h;
      dw = h * ir;
      dx = (w - dw) / 2;
      dy = 0;
    } else {
      dw = w;
      dh = w / ir;
      dx = 0;
      var f = focus === 'top' ? 0 : focus === 'bottom' ? 1 : 0.5;
      dy = (h - dh) * f;
    }
    return { x: dx, y: dy, w: dw, h: dh };
  }

  /* -------------------------------------------------------------- export */
  var maxAniso = 1;

  function toTexture(canvas, opts) {
    opts = opts || {};
    var t = new THREE.CanvasTexture(canvas);
    if (THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding;
    t.anisotropy = maxAniso;
    if (opts.wrap) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
    }
    t.needsUpdate = true;
    return t;
  }

  A.Textures = {
    PAGE_W: PAGE_W,
    PAGE_H: PAGE_H,
    pageCanvas: pageCanvas,
    coverCanvas: coverCanvas,
    backCoverCanvas: backCoverCanvas,
    insideCoverCanvas: insideCoverCanvas,
    spineCanvas: spineCanvas,
    edgeCanvas: edgeCanvas,
    shadowCanvas: shadowCanvas,
    photoCanvas: photoCanvas,
    photoBackCanvas: photoBackCanvas,
    bumpTexture: bumpTexture,
    toTexture: toTexture,
    setAnisotropy: function (a) { maxAniso = a; },
    helpers: { el: el, blossom: blossom, sprig: sprig, sparkle: sparkle, pearl: pearl, shade: shade, rgba: rgba }
  };
})();
