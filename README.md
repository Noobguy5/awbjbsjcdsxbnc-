# Gathered Light — a 3D memory album

A hardcover album that opens on a table: real hinged pages that curl around
the spine, photographs that rise out of the paper as thick cards, two closing
letters that open into a reading window, drifting petals, and an original
piano loop. Blush, cream and old gold; no build step, no backend, no keys.

Open `index.html` and it runs.

```
index.html                  the whole page shell
css/style.css               type, colour, chrome, overlays, loader
css/responsive.css          tablet / phone / short-viewport rules
js/config.js                ← everything you are likely to edit
js/textures.js              paper, cloth, floral art and photo printing (canvas)
js/photo-manager.js         loads the manifest and lays out the pages
js/popups.js                the hinged 3D photograph cards
js/book.js                  boards, spine, page block, leaf bending, cover
js/page-turning.js          drag / swipe / click / keys / hover
js/animations.js            petals, bokeh, sparkles, butterflies (2D canvas)
js/audio.js                 one faded, looping audio element
js/performance.js           adaptive quality + ?debug=1 readout
js/main.js                  boot, camera framing, loop, all UI wiring
assets/photos/              9 placeholder photographs (neutral still lifes)
assets/audio/               original background music
assets/fonts/               Cormorant Garamond + Caveat (WOFF2)
assets/textures/            reserved for your own textures (unused)
vendor/three.min.js         three.js r149, MIT
tools/generate-music.js     build-time synthesiser for the mp3 (not shipped code)
.nojekyll                   tells GitHub Pages to serve the files as-is
```

## Using it

| Action | How |
| --- | --- |
| Open the album | Click / tap the cover |
| Turn a page | Drag the page across, swipe, click the half you want to move toward, use ‹ › or ← → |
| Look closer | Click a standing photograph |
| Read a letter | Click one of the two closing pages |
| Music | The note button, top right |
| Fullscreen | The frame button, top right |
| Help | The question mark button |

The two letters are always the final spread. The layout inserts one quiet
interlude page when the photograph pages would otherwise separate them.

## Run it locally

Because browsers will not load local images into a 3D texture from `file://`,
serve the folder while you work:

```
npx serve .
# or
python -m http.server 8000        # Windows: py -m http.server 8000
```

Then visit `http://localhost:3000` (serve) or `http://localhost:8000`
(python). Opening `index.html` by double-click still works — the book, type
and music are all local — but in Chrome/Edge the photographs appear as
printed placeholder cards, because the browser hides local image pixels from
WebGL. Serving over http or using GitHub Pages removes that limit.

## Publish on GitHub Pages

1. Create a repository and copy the **contents** of this folder into it, so
   `index.html` sits at the repository root (not inside a sub-folder).
2. Commit and push to `main`.
3. Repository → **Settings → Pages → Build and deployment**.
4. Source: **Deploy from a branch**, Branch: `main`, Folder: `/ (root)`.
5. Save. The album appears at `https://<user>.github.io/<repo>/` after a
   minute or two.

All paths are relative, so the sub-folder URL works without changes.
`.nojekyll` stops Jekyll from touching the asset folders. Keep the file names
and folder layout exactly as they are.

## Personalise it

### The cover

`js/config.js` → `cover`:

```js
cover: {
  eyebrow: 'a collection of small things',
  title: 'Gathered Light',
  subtitle: 'photographs & little notes',
  spine: 'Gathered Light',
  monogram: '✦'
}
```

Keep the title fairly short — it is set in wide capitals. The same name also
appears in the top-left of `index.html` (two lines: `brand__title` and
`brand__sub`) and in the `<title>` tag; update those if you rename the album.

The opening page inside the cover is `insideCover` in the same file
(`kicker`, `script`, `note`, `card`).

### Photographs

1. Drop your files into `assets/photos/` (JPG, PNG or WebP; portrait works
   best, around 900 × 1200 is plenty).
2. Add one entry per photograph to `photos` in `js/config.js`, in the order
   you want them to appear:

```js
{ file: 'assets/photos/harbour.jpg',
  title: 'The harbour, early',
  caption: 'still cold, still quiet',
  note: 'place 07',
  focus: 'center' }
```

- `title` — printed on the page and in the viewer.
- `caption` — the handwritten line under the title (optional).
- `note` — small line in the viewer (optional).
- `focus` — `top` / `center` / `bottom`: which part of a tall photo to keep.

One to three photographs share a page, in a changing rhythm. Any number of
entries works; the pages and the closing spread are rebuilt automatically.
To remove the placeholders, delete their files and their `photos` entries.

The nine images shipped here are neutral, generated placeholder still lifes —
not real people or personal photographs. Replace them with your own.

### Page titles

`pageTitles` in `js/config.js` are the large headings above the photographs;
they repeat if there are more pages than titles.

### The two letters

`finalPages` in `js/config.js`. Each entry has:

- `eyebrow` — tiny label at the top of the album page.
- `title` — heading on both the page and the reading window.
- `preview` — the four handwritten lines printed on the album page.
- `body` — an array of paragraphs for the reading window.
- `sign` — the line under the letter.

Both letters are written as appreciation, with no personal facts; replace
them with your own words.

### Music

The track is `assets/audio/background-music.mp3`, set in `music` in
`js/config.js` (volume and fade times too). To use your own file, either keep
the same path or point `music.src` at the new file. The music fades in on the
first interaction and never restarts when a page turns; the note button
mutes/fades it out and remembers the choice for the session.

**Licence of the shipped track:** it is an original 2:34 instrumental
composed and rendered for this album by `tools/generate-music.js` (piano
partials, a warm pad and a Freeverb-style reverb), and it is dedicated to the
public domain under CC0 1.0. No third-party samples or recordings are used, so it is safe
to publish and monetise. If you replace it, check the licence of the new
track yourself. `tools/generate-music.js` is a build-time script only — the
site needs Node and `lamejs` to regenerate the mp3, but not to run the album.

### Colours

`palette` in `js/config.js` re-skins the paper, cover art, ink and floral
illustration on reload. Everything is painted procedurally at runtime, so
there are no texture files to re-export.

## Performance

Quality adapts: pixel ratio is capped (`render.maxPixelRatio`), and if frames
drop the album lowers the pixel ratio and decoration density before anything
else. Shadows can be switched off with `render.shadows: false`. Devices that
prefer reduced motion get slower, sparser ambience.

Measured in the preview Chromium on this machine (Windows, 1280 × 800 window,
device pixel ratio 1, quality tier 3), with the album open:

- 25 draw calls, 1,774 triangles, 14 textures.
- Full frame (book update, camera, ambience, render, `gl.finish()`):
  **1.34 ms average**, 1.20 ms median, 3.10 ms 95th percentile over 120
  frames — roughly 745 fps of headroom.

The displayed refresh rate itself could not be measured here: the preview
window was not on screen, so the browser paused `requestAnimationFrame`.
Those figures are per-frame CPU + GPU cost, not a screenshot-verified frame
rate. To check on your own machine, add `?debug=1` to the URL for a live
counter, or run `ALBUM.Perf.summary()` in the console after browsing for a
few seconds.

## Browser support and accessibility

Chrome, Edge, Firefox and Safari (current versions), desktop and mobile.
WebGL is required; without it the page shows a plain explanation instead of
the book. Fonts are bundled, so nothing is fetched from a third party.
Controls are real buttons with labels, overlays can be closed with Escape or
a click on the backdrop, and the 3D stage is pointer-driven.

## Credits

- three.js r149 — MIT.
- Cormorant Garamond and Caveat — SIL Open Font License 1.1.
- All paper, cloth, floral and sparkle artwork is drawn with the Canvas API
  at runtime by `js/textures.js`.
- Background music — original, CC0 1.0 (see above).
