/* =========================================================================
   Gathered Light — configuration
   -------------------------------------------------------------------------
   EVERYTHING you are likely to want to edit lives in this one file:
     • the cover wording
     • the photograph manifest
     • the captions and page titles
     • the two closing letters
     • the music path and volume

   All paths are RELATIVE to index.html, so the album keeps working when it
   is published in a GitHub Pages sub-folder (e.g. /my-repo/).
   ========================================================================= */

window.ALBUM = window.ALBUM || {};

window.ALBUM.config = {

  /* -----------------------------------------------------------------------
     1. COVER — replace these four lines with your own. Keep them fairly
        short: the title is set in wide, finely spaced capitals.
     ----------------------------------------------------------------------- */
  cover: {
    eyebrow: 'a collection of small things',
    title: 'Gathered Light',
    subtitle: 'photographs & little notes',
    spine: 'Gathered Light',
    // Small mark printed above the title. One or two characters works best.
    monogram: '✦'
  },

  /* -----------------------------------------------------------------------
     2. INSIDE FRONT COVER — the page you see when the album first opens.
     ----------------------------------------------------------------------- */
  insideCover: {
    kicker: 'for you',
    script: 'Some days deserve to be kept.',
    note: 'Made slowly, and with a great deal of fondness.',
    // Text on the little card tucked into the pocket (keep it short).
    card: 'Open gently.'
  },

  /* -----------------------------------------------------------------------
     3. PHOTOGRAPH MANIFEST
     -----------------------------------------------------------------------
     The browser cannot list a folder, so the album reads this list.
     To add a photograph:
       1. copy the file into  assets/photos/
       2. add one line to the array below
     Any number of entries works — the album builds the pages for you and
     always keeps the two closing letters as the final spread.

     file    : path relative to index.html (jpg / jpeg / png / webp)
     title   : the name printed on the page and in the viewer
     note    : the small handwritten line under the caption (optional)
     caption : handwritten caption printed on the page (optional)
     focus   : 'center' | 'top' | 'bottom' — cropping bias (optional)

     The nine images shipped here are neutral placeholder photographs.
     Replace them with your own.
     ----------------------------------------------------------------------- */
  photos: [
    { file: 'assets/photos/photo1.jpg', title: 'Roses, early light', caption: 'still warm from the window', note: 'place 01', focus: 'center' },
    { file: 'assets/photos/photo2.jpg', title: 'That evening sky',   caption: 'we stopped to look',        note: 'place 02', focus: 'center' },
    { file: 'assets/photos/photo3.jpg', title: 'Pressed & kept',     caption: 'small flat flowers',         note: 'keepsake', focus: 'center' },
    { file: 'assets/photos/photo4.jpg', title: 'The quiet chair',    caption: 'afternoon, unhurried',       note: 'place 03', focus: 'center' },
    { file: 'assets/photos/photo5.jpg', title: 'First blossom',      caption: 'barely there, already spring', note: 'place 04', focus: 'center' },
    { file: 'assets/photos/photo6.jpg', title: 'Letters & film',     caption: 'everything worth keeping',   note: 'keepsake', focus: 'center' },
    { file: 'assets/photos/photo7.jpg', title: 'Something sweet',    caption: 'eaten slowly, standing up',  note: 'keepsake', focus: 'center' },
    { file: 'assets/photos/photo8.jpg', title: 'The long way home',  caption: 'roses on both sides',        note: 'place 05', focus: 'center' },
    { file: 'assets/photos/photo9.jpg', title: 'A windowsill, June', caption: 'it grew anyway',             note: 'place 06', focus: 'center' }
  ],

  /* -----------------------------------------------------------------------
     4. PAGE TITLES — used above the photographs, one per photo page.
        They repeat if there are more pages than titles.
     ----------------------------------------------------------------------- */
  pageTitles: [
    'Small Hours',
    'Places We Kept',
    'Little Keepsakes',
    'Soft Afternoons',
    'Things That Bloomed'
  ],

  /* -----------------------------------------------------------------------
     5. THE TWO CLOSING PAGES — these two are always the final spread and
        always open into a full reading window. Placeholder prose: write
        your own words here. Each page is about 350–650 words when read.
     ----------------------------------------------------------------------- */
  finalPages: [
    {
      eyebrow: 'page the first',
      title: 'To someone worth noticing',
      // Short preview printed on the album page itself:
      preview: [
        'I wanted to make something',
        'that didn\u2019t need an occasion \u2014',
        'just a place for the ordinary,',
        'good things to sit together.'
      ],
      body: [
        'This is not a grand gesture. It is a small, careful one: a book of ordinary days, assembled because they turned out to matter.',
        'I have always liked the way you notice things \u2014 the light on a wall at four in the afternoon, a song in a shop, someone\u2019s small kindness that everyone else walked past. You keep the good parts of a day longer than most people do. That is a rare kind of attention, and it makes the people around you feel seen.',
        'So these pages are a thank you. For the conversations that went longer than planned. For the way you remember the details other people forget. For the honest answer when an honest answer was harder than a polite one. For showing up, again and again, in the unglamorous ways that actually count.',
        'There is no occasion attached to this. No anniversary, no milestone, nothing to commemorate. It simply seemed wrong to let all of it go unrecorded \u2014 the ordinary, well-lived, quietly good things.'
      ],
      sign: 'with fondness \u2014'
    },
    {
      eyebrow: 'page the second',
      title: 'A few things I hope you know',
      preview: [
        'You are steadier than you think,',
        'kinder than you let on,',
        'and far better company',
        'than you give yourself credit for.'
      ],
      body: [
        'If you ever look back at these photographs and wonder why they were kept, here is the plain answer: because you were there.',
        'I hope you know that you are good at things you do not give yourself credit for. That your patience is not invisible. That the way you make a room easier to be in is a real skill, not a small one. That the people who love you are not being polite.',
        'I hope the next year is gentle with you. I hope it has more slow mornings than hurried ones, more good news than bad, and at least a few days that end with the feeling of having spent your time on something you actually cared about.',
        'And I hope you keep collecting things like this \u2014 not photographs exactly, but moments: the ones that seem too small to save and turn out to be the whole point. Keep them. Put them somewhere safe. Take them out on the days that need them.'
      ],
      sign: 'always in your corner \u2014'
    }
  ],

  /* Filler page used only when the photograph count would otherwise leave
     the two letters on separate spreads. It always sits before them. */
  interlude: {
    eyebrow: 'a pause',
    line: 'Between the photographs, a little quiet.',
    script: 'and then, a few words'
  },

  /* -----------------------------------------------------------------------
     6. MUSIC — original ambient piano, generated for this project.
        Replace the file to use your own track (keep the same path, or edit
        this line). See README.md for the licence note.
     ----------------------------------------------------------------------- */
  music: {
    src: 'assets/audio/background-music.mp3',
    volume: 0.42,
    fadeIn: 2600,
    fadeOut: 900
  },

  /* -----------------------------------------------------------------------
     7. PALETTE — used by the paper, cover and illustration painters.
        Change these and the whole album re-skins itself on reload.
     ----------------------------------------------------------------------- */
  palette: {
    paper:      '#f2e0c6',
    paperDeep:  '#e8d1b4',
    paperShade: '#d9bb9b',
    ink:        '#48342b',
    inkSoft:    '#7a604c',
    blush:      '#efcfd2',
    blushDeep:  '#e2b3b9',
    rose:       '#d49ba3',
    roseDeep:   '#b57c86',
    gold:       '#c3a075',
    goldSoft:   '#e2caa8',
    lavender:   '#b9a7c9',
    cream:      '#fffaf2'
  },

  /* -----------------------------------------------------------------------
     8. RENDERING HINTS
        maxPixelRatio caps the canvas resolution (battery / GPU friendly).
        The album lowers this automatically if frames start to drop.
     ----------------------------------------------------------------------- */
  render: {
    maxPixelRatio: 2,
    maxPixelRatioMobile: 1.75,
    shadows: true,
    ambientDensity: 1.0
  }
};
