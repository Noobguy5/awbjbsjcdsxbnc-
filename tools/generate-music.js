/* ------------------------------------------------------------------
   tools/generate-music.js
   Generates an original, royalty-free ambient piano piece and encodes
   it to assets/audio/background-music.mp3.

   Everything is synthesised from scratch here (no samples, no
   third-party recordings), so the track is original work authored for
   this project and can be shipped with it.

   Usage:  node tools/generate-music.js
   Requires: npm i lamejs   (build-time only, not shipped)
------------------------------------------------------------------- */

const fs = require('fs');
const path = require('path');

// lamejs 1.2.1 expects these as globals when loaded through Node.
function loadLame(dir) {
  global.MPEGMode = require(path.join(dir, 'src/js/MPEGMode.js'));
  global.Lame = require(path.join(dir, 'src/js/Lame.js'));
  global.BitStream = require(path.join(dir, 'src/js/BitStream.js'));
  return require(dir);
}

let lamejs;
try {
  lamejs = loadLame('lamejs');
} catch (e) {
  try {
    lamejs = loadLame(path.resolve(__dirname, '../.tmpbuild/node_modules/lamejs'));
  } catch (e2) {
    console.error('lamejs not found. Run: npm i lamejs (build-time only)');
    process.exit(1);
  }
}

const SR = 44100;
const BPM = 66;
const BEAT = 60 / BPM;          // ~0.909 s
const BAR = BEAT * 4;           // ~3.636 s
const CYCLES = 10;              // each cycle = 4 bars
const TOTAL = Math.round(BAR * 4 * CYCLES + 9); // + reverb tail
const N = TOTAL * SR;

// ---------------------------------------------------------------- helpers
const midiToFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);

function mulberry(seed) {
  let a = seed >>> 0;
  return function () {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry(20260114);

// Soft piano-ish voice: a few slightly inharmonic partials with
// independent decays. Played gently (low velocity) throughout.
const PARTIALS = [
  { mul: 1.0, amp: 1.0, decay: 1.0 },
  { mul: 2.001, amp: 0.42, decay: 1.5 },
  { mul: 3.004, amp: 0.2, decay: 2.1 },
  { mul: 4.01, amp: 0.1, decay: 2.9 },
  { mul: 5.02, amp: 0.045, decay: 3.8 },
  { mul: 6.03, amp: 0.025, decay: 5.0 },
  { mul: 7.05, amp: 0.012, decay: 6.4 },
];

const L = new Float32Array(N);
const R = new Float32Array(N);

function addPiano(when, midi, velocity, pan, decayScale) {
  const f = midiToFreq(midi);
  const start = Math.floor(when * SR);
  const dur = Math.min(7.5, 3.2 * decayScale) * SR;
  const total = Math.floor(dur);
  const gl = Math.sqrt((1 - pan) * 0.5) * 1.42;
  const gr = Math.sqrt((1 + pan) * 0.5) * 1.42;
  const attack = Math.floor(SR * 0.004);
  const baseDecay = 1 / (0.55 * decayScale);
  const bright = 0.55 + velocity * 0.6;

  for (let i = 0; i < total; i++) {
    const idx = start + i;
    if (idx >= N) break;
    const t = i / SR;
    let env = i < attack ? i / attack : 1;
    let s = 0;
    for (let p = 0; p < PARTIALS.length; p++) {
      const pt = PARTIALS[p];
      const amp = pt.amp * (p === 0 ? 1 : bright * Math.pow(BAR === 0 ? 1 : 1, 1));
      const d = Math.exp(-t * baseDecay * pt.decay);
      if (d < 0.0004) continue;
      s += amp * d * Math.sin(2 * Math.PI * f * pt.mul * t);
    }
    env *= Math.exp(-t * 0.22);
    const v = s * env * velocity * 0.145;
    L[idx] += v * gl;
    R[idx] += v * gr;
  }
}

function addPad(when, midis, duration, level) {
  const start = Math.floor(when * SR);
  const len = Math.floor(duration * SR);
  const atk = Math.floor(SR * 1.6);
  const rel = Math.floor(SR * 2.2);
  for (let n = 0; n < midis.length; n++) {
    const f = midiToFreq(midis[n]);
    const detune = 1 + (n % 2 === 0 ? 0.0009 : -0.0011);
    const ph = rnd() * Math.PI * 2;
    const lvl = level / Math.sqrt(midis.length);
    for (let i = 0; i < len; i++) {
      const idx = start + i;
      if (idx >= N) break;
      const t = i / SR;
      let env = 1;
      if (i < atk) env = i / atk;
      else if (i > len - rel) env = Math.max(0, (len - i) / rel);
      env = env * env * (3 - 2 * env);
      const s =
        Math.sin(2 * Math.PI * f * detune * t + ph) * 0.6 +
        Math.sin(2 * Math.PI * f * 2 * detune * t + ph * 0.5) * 0.22 +
        Math.sin(2 * Math.PI * f * 0.5 * t + ph * 0.2) * 0.25;
      const v = s * env * lvl * 0.075;
      L[idx] += v * 1.02;
      R[idx] += v * 0.98;
    }
  }
}

// Reverb: Freeverb-style combs + allpasses, tuned for a large soft room.
function reverb(input, spread) {
  const out = new Float32Array(input.length);
  const combTunings = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617];
  const allTunings = [556, 441, 341, 225];
  const combBufs = combTunings.map((d) => ({
    buf: new Float32Array(d + spread),
    idx: 0,
    store: 0,
  }));
  const apBufs = allTunings.map((d) => ({
    buf: new Float32Array(d + spread),
    idx: 0,
  }));
  const feedback = 0.855;
  const damp = 0.28;
  for (let i = 0; i < input.length; i++) {
    const x = input[i] * 0.14;
    let acc = 0;
    for (let c = 0; c < combBufs.length; c++) {
      const cb = combBufs[c];
      const y = cb.buf[cb.idx];
      cb.store = y * (1 - damp) + cb.store * damp;
      cb.buf[cb.idx] = x + cb.store * feedback;
      if (++cb.idx >= cb.buf.length) cb.idx = 0;
      acc += y;
    }
    for (let a = 0; a < apBufs.length; a++) {
      const ab = apBufs[a];
      const b = ab.buf[ab.idx];
      const y = -acc + b;
      ab.buf[ab.idx] = acc + b * 0.5;
      if (++ab.idx >= ab.buf.length) ab.idx = 0;
      acc = y;
    }
    out[i] = acc * 0.55;
  }
  return out;
}

// ---------------------------------------------------------------- harmony
// A slowly turning progression in D major. Every chord is a soft
// extension, so any two adjacent notes sound consonant.
const PROG = [
  { root: 38, notes: [50, 54, 57, 61, 64, 66] }, // Dmaj9
  { root: 35, notes: [47, 50, 54, 57, 61, 62] }, // Bm9
  { root: 31, notes: [43, 50, 54, 57, 59, 62] }, // Gmaj7/9
  { root: 33, notes: [45, 49, 52, 55, 57, 64] }, // A7sus4 -> A
];

// Sparse, human-feeling arpeggio pattern: 1..2 notes per beat, with
// generous rest so the reverb and pad can breathe.
const ARP_PATTERNS = [
  [0, 2, 4, 3, 5, 2],
  [0, 3, 5, 4, 2, 3],
  [1, 3, 4, 5, 3, 1],
  [0, 2, 5, 4, 3, 5],
];

for (let cycle = 0; cycle < CYCLES; cycle++) {
  for (let bar = 0; bar < 4; bar++) {
    const chord = PROG[(bar + cycle) % PROG.length];
    const barStart = (cycle * 4 + bar) * BAR;

    // bass, very soft, with an octave shimmer
    addPiano(barStart + 0.02, chord.root, 0.34, -0.12, 1.9);
    addPiano(barStart + BAR * 0.52, chord.root + 12, 0.16, 0.08, 1.6);

    // pad bed
    addPad(
      barStart + 0.1,
      [chord.notes[0], chord.notes[2], chord.notes[4]],
      BAR * 1.05,
      0.95
    );

    // arpeggio
    const pat = ARP_PATTERNS[(bar + cycle) % ARP_PATTERNS.length];
    for (let s = 0; s < 4; s++) {
      const stride = BEAT * (s === 2 ? 1.0 : 0.5);
      const noteIdx = pat[(s + bar) % pat.length];
      const note = chord.notes[noteIdx % chord.notes.length];
      const when = barStart + s * BEAT + (rnd() - 0.5) * 0.045;
      const vel = 0.26 + rnd() * 0.2;
      const pan = (rnd() - 0.5) * 1.1;
      addPiano(when, note + (s === 3 ? 12 : 0), vel, pan, 1.0);
      if (s === 1 && rnd() > 0.55) {
        addPiano(when + BEAT * 0.24, note + 7, vel * 0.55, -pan, 0.8);
      }
    }

    // a single high "bell" note now and then
    if (rnd() > 0.45) {
      const note = chord.notes[3 + (cycle % 3)] + 12;
      addPiano(barStart + BAR * (0.3 + rnd() * 0.4), note, 0.18, (rnd() - 0.5) * 0.8, 1.4);
    }
  }
}

// ---------------------------------------------------------------- mixdown
console.log('reverb...');
const dryL = L.slice();
const wet = reverb(dryL, 0);
// decorrelated right-channel reverb for width
const wetR = reverb(R.slice(), 23);

const outL = new Float32Array(N);
const outR = new Float32Array(N);
const fadeEnd = 8 * SR;
for (let i = 0; i < N; i++) {
  let l = L[i] * 0.78 + wet[i] * 0.65;
  let r = R[i] * 0.78 + wetR[i] * 0.65;
  // gentle start swell + graceful ending
  const tStart = Math.min(1, i / (1.2 * SR));
  const tEnd = i > N - fadeEnd ? Math.max(0, (N - i) / fadeEnd) : 1;
  const g = tStart * (0.35 + 0.65 * tEnd);
  outL[i] = l * g;
  outR[i] = r * g;
}

// normalise to a comfortable level (-14 LUFS-ish, peak safe)
let peak = 0;
for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(outL[i]), Math.abs(outR[i]));
const gain = 0.72 / (peak || 1);
let sum = 0;
for (let i = 0; i < N; i++) {
  outL[i] *= gain;
  outR[i] *= gain;
  sum += outL[i] * outL[i] + outR[i] * outR[i];
}
const rms = Math.sqrt(sum / (N * 2));
// keep it quiet and unobtrusive
const target = 0.055;
const extra = Math.min(1.4, target / (rms || 1));
for (let i = 0; i < N; i++) {
  outL[i] = Math.max(-1, Math.min(1, outL[i] * extra));
  outR[i] = Math.max(-1, Math.min(1, outR[i] * extra));
}
console.log('peak', peak.toFixed(3), 'rms', rms.toFixed(4), 'len', (N / SR).toFixed(1) + 's');

// ---------------------------------------------------------------- encode
console.log('encoding mp3...');
const enc = new lamejs.Mp3Encoder(2, SR, 128);
const toInt16 = (f) => {
  const a = new Int16Array(f.length);
  for (let i = 0; i < f.length; i++) {
    const s = Math.max(-1, Math.min(1, f[i]));
    a[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return a;
};
const l16 = toInt16(outL);
const r16 = toInt16(outR);
const chunks = [];
const BLOCK = 1152;
for (let i = 0; i < l16.length; i += BLOCK) {
  const buf = enc.encodeBuffer(l16.subarray(i, i + BLOCK), r16.subarray(i, i + BLOCK));
  if (buf.length > 0) chunks.push(Buffer.from(buf));
}
const tail = enc.flush();
if (tail.length > 0) chunks.push(Buffer.from(tail));
const mp3 = Buffer.concat(chunks);
const outPath = path.resolve(__dirname, '../assets/audio/background-music.mp3');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, mp3);
console.log('wrote', outPath, (mp3.length / 1024 / 1024).toFixed(2) + ' MB');
