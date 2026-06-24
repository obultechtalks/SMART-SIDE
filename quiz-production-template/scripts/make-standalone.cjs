#!/usr/bin/env node
'use strict';
/**
 * make-standalone.cjs
 * Generates a fully self-contained quiz HTML for any episode.
 * Mirrors quiz-preview.html (EP01) exactly — same player, embed pattern, no server needed.
 *
 * Usage:
 *   node scripts/make-standalone.cjs --ep ep002
 *   node scripts/make-standalone.cjs --ep ep003
 *   node scripts/make-standalone.cjs --ep ep002 --questions 3
 */

const fs   = require('fs');
const path = require('path');
const { execSync } = require('child_process');

// ─────────────────────────────────────────────────────────────
// CLI args
// ─────────────────────────────────────────────────────────────
const args  = process.argv.slice(2);
const nIdx  = args.indexOf('--questions');
const N_ARG = nIdx >= 0 ? parseInt(args[nIdx + 1], 10) : null;
const epIdx = args.indexOf('--ep');
const EP_ID = epIdx >= 0 ? args[epIdx + 1] : 'ep002';
console.log(`[make-standalone] ep=${EP_ID}`);

// ─────────────────────────────────────────────────────────────
// Paths
// ─────────────────────────────────────────────────────────────
// This script lives at EP005_Brands_Quiz/scripts/, so ROOT is two levels up.
const ROOT     = path.resolve(__dirname, '../..');
const PUB      = path.join(ROOT, 'public');
const DATA_DIR = path.join(PUB, 'data');

const found = fs.readdirSync(DATA_DIR).find(f => f.startsWith(EP_ID + '_') && f.endsWith('.json'));
if (!found) { console.error(`Episode data for "${EP_ID}" not found in ${DATA_DIR}`); process.exit(1); }
const DATA = path.join(DATA_DIR, found);

const VO_DIR  = path.join(PUB, 'assets', 'sounds', 'vo');
// Resolve a VO key to its actual mp3 path. Per-episode VOs live in
// vo/<ep>/<key>.mp3; theme-agnostic VOs live in vo/_shared/<key>.mp3; legacy
// flat layout (vo/<key>.mp3) is checked last for backward compat.
function resolveVoPath(key) {
  const candidates = [
    path.join(VO_DIR, EP_ID, `${key}.mp3`),
    path.join(VO_DIR, '_shared', `${key}.mp3`),
    path.join(VO_DIR, `${key}.mp3`),
  ];
  for (const c of candidates) if (fs.existsSync(c)) return c;
  return candidates[0];
}
// Prefer episode-specific BGM (quiz_loop_ep005.mp3) when it exists, fall back
// to the shared quiz_loop.mp3.
const BGM_EP   = path.join(PUB, 'assets', 'sounds', 'music', 'quiz_loop_ep005.mp3');
const BGM_DEF  = path.join(PUB, 'assets', 'sounds', 'music', 'quiz_loop.mp3');
const BGM      = fs.existsSync(BGM_EP) ? BGM_EP : BGM_DEF;
const CHAR    = path.join(PUB, 'assets', 'character.png');
const BULB    = path.join(PUB, 'assets', 'bulb.svg');
const YT_ICN  = path.join(PUB, 'assets', 'yt-icon.png');
const OUT     = path.join(PUB, `quiz-${EP_ID}.html`);

// ─────────────────────────────────────────────────────────────
// Theme map — colors per episode theme
// ─────────────────────────────────────────────────────────────
const THEMES = {
  science: {
    bg:        '#061825',
    tintRgb:   '6,182,212',
    hdrGrad:   'linear-gradient(90deg,#061825 0%,#082f49 30%,#0e5f7a 58%,#0891b2 80%,#22d3ee 100%)',
    optLbl:    '#0e7490',
    accentRgb: '34,211,238',
    accent:    '#22d3ee',
    hudColor:  '#22d3ee',
    largeImg:  true,
    swapImg:   true,
  },
  animals: {
    bg:        '#0a0f05',
    tintRgb:   '217,119,6',
    hdrGrad:   'linear-gradient(90deg,#0a0f05 0%,#3d2a00 30%,#92550a 58%,#d97706 80%,#f59e0b 100%)',
    optLbl:    '#b45309',
    accentRgb: '245,158,11',
    accent:    '#f59e0b',
    hudColor:  '#f59e0b',
    largeImg:  true,
    blur: { easy:'6px', medium:'8px', difficult:'12px', hard:'14px' },
    blurMode: 'halfClear',
  },
  geography: {
    bg:        '#0a0f05',
    tintRgb:   '245,158,11',
    hdrGrad:   'linear-gradient(90deg,#0a0f05 0%,#3d2a00 30%,#92550a 58%,#d97706 80%,#f59e0b 100%)',
    optLbl:    '#b45309',
    accentRgb: '245,158,11',
    accent:    '#f59e0b',
    hudColor:  '#34d399',
    largeImg:  true,
    blur: { easy:'0px', medium:'4px', difficult:'8px', hard:'8px' },
    blurMode: 'halfClear',
  },
  sports: {
    bg:        '#0a0305',
    tintRgb:   '249,115,22',
    hdrGrad:   'linear-gradient(90deg,#0a0305 0%,#3b0a00 30%,#7c2d12 58%,#ea580c 80%,#f97316 100%)',
    optLbl:    '#c2410c',
    accentRgb: '249,115,22',
    accent:    '#f97316',
    hudColor:  '#f97316',
    largeImg:  true,
    blur: { easy:'0px', medium:'4px', difficult:'8px', hard:'8px' },
    blurMode: 'halfClear',
  },
  brands: {
    // Dark navy cinematic — deep blue night-sky base with visible rotating
    // sunburst, every brand color pops, yellow accents on keywords/HUD.
    bg:        '#060d1c',
    tintRgb:   '8,15,32',
    hdrGrad:   'linear-gradient(90deg,#0a0a0f 0%,#1a1408 30%,#5c4406 55%,#b08b15 75%,#fbbf24 100%)',
    optLbl:    '#1d4ed8',
    accentRgb: '251,191,36',
    accent:    '#fbbf24',
    hudColor:  '#fbbf24',
    largeImg:  true,
    blur: { easy:'0px', medium:'4px', difficult:'8px', hard:'10px' },
    blurMode: 'halfClear',
    nativeAspect: true,
  },
  flags: {
    // Deep navy → teal: cool atmospheric "map at night / observatory" mood.
    // Cool palette pairs naturally with geographic content. White flag frame
    // keeps blue-on-blue flags from blending.
    bg:          '#0a1628',
    tintRgb:     '13,148,136',
    hdrGrad:     'linear-gradient(90deg,#0a1628 0%,#1e3a5f 28%,#155e75 55%,#0d9488 80%,#14b8a6 100%)',
    optLbl:      '#0f766e',
    accentRgb:   '13,148,136',
    accent:      '#0d9488',
    hudColor:    '#14b8a6',
    landscapeImg: true,
    largeImg:    true,
    blur: { easy:'0px', medium:'4px', difficult:'8px', hard:'10px' },
    blurMode: 'halfClear',
    nativeAspect: true,
  },
  capitals: {
    bg:             '#0d0218',
    tintRgb:        '168,85,247',
    hdrGrad:        'linear-gradient(90deg,#0d0218 0%,#2e1065 30%,#5b21b6 58%,#7c3aed 80%,#a855f7 100%)',
    optLbl:         '#7e22ce',
    accentRgb:      '168,85,247',
    accent:         '#a855f7',
    hudColor:       '#a855f7',
    landscapeImg:   true,
    largeImg:       true,
    showCountryLbl: true,
    blur: { easy:'0px', medium:'4px', difficult:'8px', hard:'10px' },
    blurMode: 'halfClear',
    nativeAspect: true,
  },
  cartoon: {
    bg:        '#0d0208',
    tintRgb:   '236,72,153',
    hdrGrad:   'linear-gradient(90deg,#0d0208 0%,#3b0764 30%,#86198f 58%,#c026d3 80%,#ec4899 100%)',
    optLbl:    '#9d174d',
    accentRgb: '236,72,153',
    accent:    '#ec4899',
    hudColor:  '#ec4899',
    largeImg:  true,
    blur: { easy:'0px', medium:'4px', difficult:'8px', hard:'8px' },
    blurMode: 'halfClear',
  },
  facts: {
    bg:        '#040a18',
    tintRgb:   '251,191,36',
    hdrGrad:   'linear-gradient(90deg,#040a18 0%,#1a1208 30%,#78350f 58%,#d97706 80%,#fbbf24 100%)',
    optLbl:    '#b45309',
    accentRgb: '251,191,36',
    accent:    '#fbbf24',
    hudColor:  '#fbbf24',
    largeImg:  true,
    blur: { easy:'0px', medium:'4px', difficult:'8px', hard:'10px' },
    blurMode: 'halfClear',
  },
  landmarks: {
    bg:           '#04141a',
    tintRgb:      '20,184,166',
    hdrGrad:      'linear-gradient(90deg,#04141a 0%,#053a3a 30%,#0f766e 58%,#0d9488 80%,#14b8a6 100%)',
    optLbl:       '#0f766e',
    accentRgb:    '20,184,166',
    accent:       '#14b8a6',
    hudColor:     '#14b8a6',
    landscapeImg: true,
    largeImg:     true,
    showCountryLbl: true,
    blur: { easy:'0px', medium:'4px', difficult:'8px', hard:'10px' },
    blurMode: 'halfClear',
    nativeAspect: true,
  },
  cuisines: {
    bg:           '#180603',
    tintRgb:      '220,38,38',
    hdrGrad:      'linear-gradient(90deg,#180603 0%,#450a0a 30%,#7f1d1d 58%,#b91c1c 80%,#dc2626 100%)',
    optLbl:       '#991b1b',
    accentRgb:    '220,38,38',
    accent:       '#dc2626',
    hudColor:     '#dc2626',
    landscapeImg: true,
    largeImg:     true,
    showCountryLbl: true,
    blur: { easy:'0px', medium:'4px', difficult:'8px', hard:'10px' },
    blurMode: 'halfClear',
    nativeAspect: true,
  },
  wildlife: {
    bg:           '#03140a',
    tintRgb:      '21,128,61',
    hdrGrad:      'linear-gradient(90deg,#03140a 0%,#0a2e1a 30%,#14532d 58%,#166534 80%,#15803d 100%)',
    optLbl:       '#15803d',
    accentRgb:    '21,128,61',
    accent:       '#22c55e',
    hudColor:     '#22c55e',
    landscapeImg: true, largeImg: true, showCountryLbl: true,
    blur: { easy:'0px', medium:'4px', difficult:'8px', hard:'10px' },
    blurMode: 'halfClear', nativeAspect: true,
  },
  fruits: {
    bg:           '#1a1003',
    tintRgb:      '250,204,21',
    hdrGrad:      'linear-gradient(90deg,#1a1003 0%,#451a03 30%,#854d0e 58%,#ca8a04 80%,#facc15 100%)',
    optLbl:       '#854d0e',
    accentRgb:    '250,204,21',
    accent:       '#facc15',
    hudColor:     '#facc15',
    landscapeImg: true, largeImg: true, showCountryLbl: true,
    blur: { easy:'0px', medium:'4px', difficult:'8px', hard:'10px' },
    blurMode: 'halfClear', nativeAspect: true,
  },
  flowers: {
    bg:           '#170318',
    tintRgb:      '217,70,239',
    hdrGrad:      'linear-gradient(90deg,#170318 0%,#3b0764 30%,#86198f 58%,#a21caf 80%,#d946ef 100%)',
    optLbl:       '#86198f',
    accentRgb:    '217,70,239',
    accent:       '#d946ef',
    hudColor:     '#d946ef',
    landscapeImg: true, largeImg: true, showCountryLbl: true,
    blur: { easy:'0px', medium:'4px', difficult:'8px', hard:'10px' },
    blurMode: 'halfClear', nativeAspect: true,
  },
  dogs: {
    bg:           '#1a0a03',
    tintRgb:      '249,115,22',
    hdrGrad:      'linear-gradient(90deg,#1a0a03 0%,#431407 30%,#7c2d12 58%,#c2410c 80%,#f97316 100%)',
    optLbl:       '#9a3412',
    accentRgb:    '249,115,22',
    accent:       '#f97316',
    hudColor:     '#f97316',
    landscapeImg: true, largeImg: true, showCountryLbl: true,
    blur: { easy:'0px', medium:'4px', difficult:'8px', hard:'10px' },
    blurMode: 'halfClear', nativeAspect: true,
  },
  fruit_veg: {
    bg:           '#06180a',
    tintRgb:      '16,185,129',
    hdrGrad:      'linear-gradient(90deg,#06180a 0%,#064e3b 30%,#065f46 58%,#047857 80%,#10b981 100%)',
    optLbl:       '#065f46',
    accentRgb:    '16,185,129',
    accent:       '#10b981',
    hudColor:     '#10b981',
    landscapeImg: true, largeImg: true, showCountryLbl: true,
    blur: { easy:'0px', medium:'4px', difficult:'8px', hard:'10px' },
    blurMode: 'halfClear', nativeAspect: true,
  },
  space: {
    bg:        '#02000f',
    tintRgb:   '99,102,241',
    hdrGrad:   'linear-gradient(90deg,#02000f 0%,#0c0a3e 30%,#1e1b75 58%,#3730a3 80%,#6366f1 100%)',
    optLbl:    '#3730a3',
    accentRgb: '99,102,241',
    accent:    '#6366f1',
    hudColor:  '#6366f1',
    largeImg:  true,
  },
  spacefacts: {
    bg:        '#150007',
    tintRgb:   '244,63,94',
    hdrGrad:   'linear-gradient(90deg,#150007 0%,#3b0011 30%,#881337 58%,#be123c 80%,#f43f5e 100%)',
    optLbl:    '#be123c',
    accentRgb: '244,63,94',
    accent:    '#f43f5e',
    hudColor:  '#f43f5e',
    largeImg:  true,
  },
};

// ─────────────────────────────────────────────────────────────
// Load episode data
// ─────────────────────────────────────────────────────────────
const episode   = JSON.parse(fs.readFileSync(DATA, 'utf8'));
const N         = N_ARG !== null ? N_ARG : (episode.total || episode.questions.length);
const questions = [...(episode.questions || []), ...(episode.backups || [])].slice(0, N);
let THEME_KEY      = episode.theme || 'science';
// EP027 easy-foods reuses the flags NAME-AND-REVEAL layout (no A/B/C, big image +
// answer pill), then a dedicated override block restyles it. Title noun = "FOOD".
const IS_EASYFOODS = (THEME_KEY === 'easyfoods');
const TITLE_NOUN   = IS_EASYFOODS ? 'FOOD' : 'FLAG';
if (IS_EASYFOODS) THEME_KEY = 'flags';
const TH           = Object.assign({}, THEMES[THEME_KEY] || THEMES.science);  // clone so we can mutate
const BG_VIDEO_SRC = episode.bg_video ? episode.bg_video.replace(/^\//, '') : '';
const COUNTDOWN_VIDEO_SRC = episode.countdown_video
  ? episode.countdown_video.replace(/^\//, '')
  : '';

// ─── Per-question swap support (epXXX_swap.json) ────────────────
const swapPath = path.join(DATA_DIR, `${EP_ID}_swap.json`);
const SWAP_QS = new Set();
if (fs.existsSync(swapPath)) {
  try {
    const sd = JSON.parse(fs.readFileSync(swapPath, 'utf8'));
    for (const qn of (sd.swap_qs || [])) SWAP_QS.add(`q${qn}`);
  } catch (e) { console.warn(`[make-standalone] could not parse ${swapPath}: ${e.message}`); }
}
if (SWAP_QS.size > 0) {
  TH.swapImg = true;
  console.log(`[make-standalone] swap mode for ${SWAP_QS.size} questions: ${[...SWAP_QS].join(',')}`);
  for (const q of questions) {
    const qn = q.id.replace(/^q/, '');
    if (SWAP_QS.has(q.id)) {
      // Clue = q{N}_clue.jpg (shown during question), Answer = q{N}.jpg (shown at reveal)
      q.img  = `assets/images/${EP_ID}/q${qn}_clue.jpg`;
      q.img2 = `assets/images/${EP_ID}/q${qn}.jpg`;
    } else {
      // Non-swap: same image both slots (visually no swap, blur logic still applies)
      q.img2 = q.img;
    }
  }
}

console.log(`[make-standalone] theme=${THEME_KEY}  bg_video=${BG_VIDEO_SRC}  questions=${questions.length}`);

// ─────────────────────────────────────────────────────────────
// Episode sweep image (Easy tier)
// ─────────────────────────────────────────────────────────────
const sweepRelPath = (episode.sweeps && episode.sweeps['Easy'])
  ? episode.sweeps['Easy'].replace(/^\//, '')
  : 'assets/visuals/sweep_easy.png';
const SWEEP = path.join(PUB, sweepRelPath);

// ─────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────
function toB64(filePath, mime) {
  if (!fs.existsSync(filePath)) {
    console.warn(`  [WARN] missing: ${filePath}`);
    return '';
  }
  const data = fs.readFileSync(filePath).toString('base64');
  return `data:${mime};base64,${data}`;
}

function getVoDuration(filePath) {
  try {
    const out = execSync(
      `ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${filePath}"`,
      { encoding: 'utf8' }
    ).trim();
    return parseFloat(out) || 2.0;
  } catch (e) {
    console.warn(`  [WARN] ffprobe failed for ${filePath}: ${e.message}`);
    return 2.0;
  }
}

// ─────────────────────────────────────────────────────────────
// Collect VO files
// ─────────────────────────────────────────────────────────────
const voData = {};
const voDur  = {};

for (const q of questions) {
  const qid = q.id.toLowerCase();
  for (const prefix of ['q_', 'a_']) {
    const key  = `${prefix}${qid}`;
    const file = resolveVoPath(key);
    if (fs.existsSync(file)) {
      console.log(`  [VO] encoding ${key}.mp3 …`);
      voData[key] = toB64(file, 'audio/mpeg');
      voDur[key]  = getVoDuration(file);
      console.log(`       duration: ${voDur[key].toFixed(3)}s`);
    } else {
      voData[key] = '';
      voDur[key]  = 2.0;
    }
  }
}

// Encouragement + milestone clips (shared library — reusable across all episodes).
const SHARED_VO_KEYS = [
  'enc_crushing','enc_spot_on','enc_roll','enc_great_job','enc_nailed',
  'enc_pro','enc_nice_work','enc_quick','enc_smart','enc_bingo',
  'ms_warming','ms_flying','ms_halfway','ms_unstoppable','ms_stretch','ms_almost','ms_champion',
];
for (const key of SHARED_VO_KEYS) {
  const file = resolveVoPath(key);
  if (fs.existsSync(file)) {
    console.log(`  [SHARED VO] encoding ${key}.mp3 …`);
    voData[key] = toB64(file, 'audio/mpeg');
    voDur[key]  = getVoDuration(file);
  }
}

// ─────────────────────────────────────────────────────────────
// Encode static assets
// ─────────────────────────────────────────────────────────────
console.log('[make-standalone] Encoding BGM …');
const bgmB64  = toB64(BGM, 'audio/mpeg');

// Both ding and the new voice clip get loaded. The runtime prefers ding_voice at
// reveal (richer cue), but ding stays available as a fallback.
const sfxNames = ['bubble1', 'bubble2', 'bubble3', 'tick', 'sweep', 'buzzer', 'ding', 'ding_voice'];
const sfxB64   = {};
for (const name of sfxNames) {
  const file = path.join(PUB, 'assets', 'sounds', `${name}.mp3`);
  if (fs.existsSync(file)) {
    console.log(`  [SFX] encoding ${name}.mp3 …`);
    sfxB64[name] = toB64(file, 'audio/mpeg');
  }
}

console.log('[make-standalone] Encoding sweep …');
const sweepB64 = toB64(SWEEP, 'image/png');
console.log('[make-standalone] Encoding character.png …');
const charB64  = toB64(CHAR,  'image/png');
console.log('[make-standalone] Encoding yt-icon.png …');
const ytB64    = toB64(YT_ICN,'image/png');
console.log('[make-standalone] Encoding bulb.svg …');
const bulbB64  = toB64(BULB, 'image/svg+xml');
// Brand-quiz only: 3D star badge PNG
const STAR_BADGE = path.join(ROOT, 'EP005_Brands_Quiz/images/star-badge.png');
const starB64 = fs.existsSync(STAR_BADGE) ? toB64(STAR_BADGE, 'image/png') : '';

// Read native dimensions so each panel auto-resizes to the icon's aspect ratio.
function nativeDims(file) {
  try {
    const ext = path.extname(file).slice(1).toLowerCase();
    if (ext === 'svg') {
      const txt = fs.readFileSync(file, 'utf8').slice(0, 4096);
      // Prefer width/height attrs; fall back to viewBox.
      const w = txt.match(/\bwidth\s*=\s*["']?([\d.]+)/);
      const h = txt.match(/\bheight\s*=\s*["']?([\d.]+)/);
      if (w && h) return { w: parseFloat(w[1]), h: parseFloat(h[1]) };
      const vb = txt.match(/viewBox\s*=\s*["']\s*[-\d.]+\s+[-\d.]+\s+([\d.]+)\s+([\d.]+)/);
      if (vb) return { w: parseFloat(vb[1]), h: parseFloat(vb[2]) };
      return null;
    }
    if (ext === 'png') {
      const buf = fs.readFileSync(file);
      // PNG IHDR: bytes 16-24 hold width (uint32 BE), height (uint32 BE).
      const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
      return { w, h };
    }
    if (ext === 'jpg' || ext === 'jpeg') {
      const buf = fs.readFileSync(file);
      let i = 2;
      while (i < buf.length) {
        if (buf[i] !== 0xff) { i++; continue; }
        const marker = buf[i + 1];
        if (marker >= 0xc0 && marker <= 0xc3) {
          const h = buf.readUInt16BE(i + 5), w = buf.readUInt16BE(i + 7);
          return { w, h };
        }
        const len = buf.readUInt16BE(i + 2);
        i += 2 + len;
      }
      return null;
    }
  } catch (_) {}
  return null;
}

console.log('[make-standalone] Encoding question images (native aspect) …');
const imgB64 = {};
const imgDims = {};
for (const q of questions) {
  const imgFile = q.img ? path.join(PUB, q.img.replace(/^\//, '')) : '';
  if (imgFile && fs.existsSync(imgFile)) {
    const ext  = path.extname(imgFile).slice(1).toLowerCase();
    const mime = ext === 'svg' ? 'image/svg+xml'
               : ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg'
               : ext === 'webp' ? 'image/webp'
               : 'image/png';
    const dims = nativeDims(imgFile);
    if (dims) { q.imgW = dims.w; q.imgH = dims.h; imgDims[q.id] = dims; }
    console.log(`  [IMG] ${path.basename(imgFile)}  (${mime}${dims ? `, ${dims.w}×${dims.h}` : ''})`);
    imgB64[q.id] = toB64(imgFile, mime);
  } else {
    imgB64[q.id] = '';
  }
}

const img2B64 = {};
if (TH.swapImg) {
  console.log('[make-standalone] Encoding answer images (img2) …');
  for (const q of questions) {
    const img2File = q.img2 ? path.join(PUB, q.img2.replace(/^\//, '')) : '';
    if (img2File && fs.existsSync(img2File)) {
      const ext  = path.extname(img2File).slice(1).toLowerCase();
      const mime = ext === 'svg' ? 'image/svg+xml'
                 : ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg'
                 : ext === 'webp' ? 'image/webp'
                 : 'image/png';
      console.log(`  [IMG2] ${path.basename(img2File)}  (${mime})`);
      img2B64[q.id] = toB64(img2File, mime);
    } else {
      img2B64[q.id] = '';
    }
  }
}

let countdownVideoB64 = '';
if (COUNTDOWN_VIDEO_SRC) {
  const countdownFile = path.join(PUB, COUNTDOWN_VIDEO_SRC);
  console.log(`[make-standalone] Encoding countdown video ${path.basename(countdownFile)} …`);
  countdownVideoB64 = toB64(countdownFile, 'video/webm');
}
if (IS_EASYFOODS) {
  // horizontal red-smiley timer bar (transparent webm) reuses the fox-countdown slot
  const redbar = path.join(__dirname, 'timer_red.webm');
  if (fs.existsSync(redbar)) {
    countdownVideoB64 = 'data:video/webm;base64,' + fs.readFileSync(redbar).toString('base64');
    console.log('[make-standalone] EP027: red timer bar wired');
  }
}
// cycling background videos (ep025_bg) — file refs to keep the HTML light
const EF_BG_SRCS = IS_EASYFOODS
  ? ['BG1_lite.mp4','BG2_lite.mp4','BG03_lite.mp4','BG04_lite.mp4','bg05_lite.mp4',
     'bg06_lite.mp4','BG007_lite.mp4','BG008_lite.mp4','BG009_lite.mp4','BG10_lite.mp4']
      .map(f => 'file://' + encodeURI(path.join(PUB, 'assets/visuals/ep025_bg', f)))
  : [];

// Embed bg-vid as base64 so the HTML stays portable when moved out of public/.
// Per-level BG videos for brands theme: 5 levels + 1 intro/outro spare.
// Files at public/assets/visuals/ep005_bg/. Embedded as base64 so the
// standalone HTML stays portable.
const levelBgB64 = {};
if (THEME_KEY === 'brands') {
  const map = {
    1: 'BG1_lite.mp4',
    2: 'BG2_lite.mp4',
    3: 'BG03_lite.mp4',
    4: 'BG04_lite.mp4',
    5: 'bg05_lite.mp4',
    intro: 'bg06_lite.mp4',
  };
  for (const [k, name] of Object.entries(map)) {
    const f = path.join(PUB, 'assets', 'visuals', 'ep005_bg', name);
    if (fs.existsSync(f)) {
      console.log(`[make-standalone] Encoding level BG ${name} …`);
      levelBgB64[k] = toB64(f, 'video/mp4');
    }
  }
}

let bgVideoB64 = '';
if (BG_VIDEO_SRC) {
  const bgFile = path.join(PUB, BG_VIDEO_SRC);
  if (fs.existsSync(bgFile)) {
    console.log(`[make-standalone] Encoding bg video ${path.basename(bgFile)} …`);
    bgVideoB64 = toB64(bgFile, 'video/mp4');
  } else {
    console.warn(`  [WARN] bg video missing: ${bgFile}`);
  }
}

// ─────────────────────────────────────────────────────────────
// Build timeline
// ─────────────────────────────────────────────────────────────
// Per-episode override via JSON's `timing` block:
//   { "timing": { "viewer_q_pause": 1.2, "viewer_a_pause": 0.8 } }
const _tt = episode.timing || {};
const TC = {
  WAIT_BEFORE_PLAY : _tt.wait_before_play ?? 0.800,
  CARD_VO_OFFSET   : _tt.card_vo_offset   ?? 0.530,
  REVEAL_AVO_OFF   : _tt.reveal_avo_off   ?? 0.220,
  VIEWER_Q_PAUSE   : _tt.viewer_q_pause   ?? 1.500,
  VIEWER_A_PAUSE   : _tt.viewer_a_pause   ?? 2.000,
  SWEEP_COVER      : _tt.sweep_cover      ?? 0.520,
  SWEEP_HOLD       : _tt.sweep_hold       ?? 0.400,
  SWEEP_REVEAL     : _tt.sweep_reveal     ?? 0.500,
  SWEEP_SETTLE     : _tt.sweep_settle     ?? 0.140,
};
console.log(`[make-standalone] viewer_a_pause=${TC.VIEWER_A_PAUSE}s  viewer_q_pause=${TC.VIEWER_Q_PAUSE}s`);

const sceneConfig = episode.html_scenes || null;
const sceneSpecs = [];
if (sceneConfig) {
  if (sceneConfig.intro) {
    sceneSpecs.push({
      id: 'intro',
      type: 'intro',
      beforeIdx: 0,
      durationSec: Number(sceneConfig.intro.duration) || 10,
      data: sceneConfig.intro,
    });
  }
  for (const [levelIndex, level] of (sceneConfig.levels || []).entries()) {
    sceneSpecs.push({
      id: `level-${levelIndex + 1}`,
      type: 'level',
      beforeIdx: Math.max(0, (Number(level.before_question) || 1) - 1),
      durationSec: Number(level.duration) || 4,
      data: level,
    });
  }
  if (sceneConfig.outro) {
    sceneSpecs.push({
      id: 'outro',
      type: 'outro',
      beforeIdx: questions.length,
      durationSec: Number(sceneConfig.outro.duration) || 10,
      data: sceneConfig.outro,
    });
  }
}
const sceneTimings = [];
const scenesBefore = idx => sceneSpecs.filter(scene => scene.beforeIdx === idx);
const hasSceneBefore = idx => sceneSpecs.some(scene => scene.beforeIdx === idx);

const qTimings = [];
let cursor = sceneConfig ? 0 : TC.WAIT_BEFORE_PLAY;

for (let i = 0; i < questions.length; i++) {
  for (const scene of scenesBefore(i)) {
    sceneTimings.push({
      ...scene,
      startSec: cursor,
      endSec: cursor + scene.durationSec,
    });
    cursor += scene.durationSec;
  }

  const q   = questions[i];
  const qid = q.id.toLowerCase();
  const qDur = voDur[`q_${qid}`];
  const aDur = voDur[`a_${qid}`];

  const cardStart      = cursor;
  const voQStart       = cardStart + TC.CARD_VO_OFFSET;
  const viewerQPause   = Math.max((q.timer || 8) - qDur - TC.CARD_VO_OFFSET, 0.5);
  const revealAt       = voQStart  + qDur + viewerQPause;
  const voAStart       = revealAt  + TC.REVEAL_AVO_OFF;
  const cardEnd        = voAStart  + aDur + TC.VIEWER_A_PAUSE;
  let   contentSwapAt  = cardStart;

  let sweepStart = null, nextCardStart = null;
  if (i < questions.length - 1 && !hasSceneBefore(i + 1)) {
    sweepStart    = cardEnd;
    nextCardStart = sweepStart + TC.SWEEP_COVER + TC.SWEEP_HOLD + TC.SWEEP_REVEAL + TC.SWEEP_SETTLE;
    cursor = nextCardStart;
  } else {
    cursor = cardEnd;
  }

  qTimings.push({
    idx: i, id: q.id,
    contentSwapAt, cardStart, voQStart, revealAt, voAStart, cardEnd,
    sweepStart, nextCardStart,
    sweepEnterDir:  i % 2 === 0 ? 1 : -1,
    sweepRevealDir: i % 2 === 0 ? -1 : 1,
    qDur, aDur,
  });
}

for (const scene of scenesBefore(questions.length)) {
  sceneTimings.push({
    ...scene,
    startSec: cursor,
    endSec: cursor + scene.durationSec,
  });
  cursor += scene.durationSec;
}

for (let i = 1; i < qTimings.length; i++) {
  const prev = qTimings[i - 1];
  if (prev.sweepStart !== null) {
    qTimings[i].contentSwapAt = prev.sweepStart + TC.SWEEP_COVER + TC.SWEEP_HOLD;
  }
}

const TOTAL_DURATION = cursor + (sceneConfig ? 0 : 1.5);

const jsQuestions = questions.map((q) => ({
  id:      q.id,
  qid:     q.id.toLowerCase(),
  qtext:   q.question,
  a:       q.a,
  b:       q.b,
  c:       q.c,
  correct: q.correct.toUpperCase(),
  diff:    q.difficulty || 'Easy',
  timer:   q.timer || 8,
  imgB64:  imgB64[q.id] || '',
  img2B64: img2B64[q.id] || '',
  country: q.country || '',
  imgW:    q.imgW || 0,
  imgH:    q.imgH || 0,
  clueBlur: !!q.clue_blur,
}));

// ─────────────────────────────────────────────────────────────
// Generate HTML — mirrors quiz-preview.html structure exactly
// ─────────────────────────────────────────────────────────────
const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>SmartSide – Quiz ${EP_ID.toUpperCase()} (${N}Q)</title>
<style>
@import url('https://fonts.googleapis.com/css2?family=Nunito:wght@700;800;900&display=swap');
*{margin:0;padding:0;box-sizing:border-box;}
html,body{
  width:1280px;height:720px;overflow:hidden;
  background:#000;
  font-family:'Nunito','Arial Black',sans-serif;
}

#stage-wrap{
  position:absolute;top:0;left:0;width:640px;height:360px;
  transform:scale(2);transform-origin:0 0;
}

#stage{
  width:640px;height:360px;
  position:absolute;top:0;left:0;overflow:hidden;border-radius:0;
  background:${TH.bg};
  box-shadow:inset 0 0 60px rgba(0,0,0,.55),inset 0 0 20px rgba(0,0,0,.3);
  transition:background .5s ease;   /* smooth color crossfade on level change */
}
${THEME_KEY === 'brands' ? `
/* ─── Five rotating level BG colors. Runtime toggles .level-N on #stage. ─── */
#stage.level-1{background:#0e2160;}   /* electric royal blue */
#stage.level-2{background:#7a3a08;}   /* burnt amber/gold */
#stage.level-3{background:#0a4a44;}   /* deep teal cyan */
#stage.level-4{background:#5a1024;}   /* deep crimson */
#stage.level-5{background:#3f1c7a;}   /* royal purple */

/* Pulse rings removed — too distracting. BG color + sunburst alone provide motion. */
#bg-rings{display:none;}
` : ''}

#bg-vid{
  position:absolute;inset:0;width:100%;height:100%;
  object-fit:cover;object-position:center;
  z-index:0;opacity:${THEME_KEY === 'brands' ? '.18' : '.55'};
  ${THEME_KEY === 'brands' ? 'filter:saturate(.3) brightness(.7);' : ''}
}
#bg-vid-level{
  position:absolute;inset:0;width:100%;height:100%;
  object-fit:cover;object-position:center;
  z-index:0;opacity:.6;
}
#bg-tint{
  position:absolute;inset:0;z-index:1;
  background:linear-gradient(160deg,rgba(${TH.tintRgb},.22) 0%,rgba(0,0,0,.38) 100%);
}

#hdr{
  position:absolute;left:18px;top:18px;right:18px;height:40px;
  background:${TH.hdrGrad};
  border-radius:10px;
  transform:translateY(-180px);will-change:transform;z-index:10;
}
${THEME_KEY === 'brands' ? `
/* Brands: drop the contained title bar — float text directly on canvas
   for a bigger, bolder hero look (QuizBlitz-style). */
#hdr{background:transparent !important;border-radius:0 !important;height:auto !important;}
` : ''}
#qnum{
  position:absolute;left:10px;top:2px;width:36px;height:36px;
  border-radius:50%;background:#111;
  border:2.5px solid rgba(${TH.accentRgb},.8);
  box-shadow:0 0 0 1px rgba(${TH.accentRgb},.2),inset 0 0 6px rgba(${TH.accentRgb},.15);
  display:flex;align-items:center;justify-content:center;
  font:900 17px/1 'Nunito','Arial Black',sans-serif;color:#fff;
  opacity:0;transform:scale(.4);will-change:transform,opacity;z-index:2;
}
#qtxt{
  position:absolute;left:54px;right:72px;top:0;height:40px;
  display:flex;align-items:center;
  font:800 23px/1.2 'Nunito','Arial Black',sans-serif;color:#fff;
  word-spacing:2px;letter-spacing:0.3px;
  opacity:0;will-change:opacity;
}
#qtxt em   {color:#ffd700;font-style:normal;font-weight:900;}
#qtxt .hl2 {color:${TH.accent};font-weight:900;}
${THEME_KEY === 'brands' ? `
/* Title floats on canvas — tight, single-line, hugging the top edge. */
#qtxt{
  left:62px !important;right:62px !important;
  top:2px !important;height:38px !important;
  font-size:26px !important;font-weight:900 !important;line-height:1.05 !important;
  justify-content:center !important;
  letter-spacing:.3px !important;
  text-shadow:0 2px 0 rgba(0,0,0,.55), 0 4px 12px rgba(0,0,0,.5) !important;
  white-space:nowrap !important;
}
#qtxt em{
  color:#fbbf24 !important;
  text-shadow:0 2px 0 rgba(0,0,0,.55), 0 0 16px rgba(251,191,36,.65);
  animation:kw-pulse 1.6s ease-in-out infinite;
}
@keyframes kw-pulse{
  0%,100%{filter:brightness(1);}
  50%   {filter:brightness(1.22);}
}
/* 3D star badge — uses the embedded PNG (downloaded gold star) hue-shifted to
   purple via CSS filter. Number sits on top. Star PULSES (scale 1 ↔ 1.15). */
#qnum{
  left:6px !important;top:2px !important;
  width:52px !important;height:52px !important;
  border-radius:0 !important;border:0 !important;background:none !important;
  box-shadow:none !important;
  background-image:url("${starB64}") !important;
  background-size:contain !important;background-repeat:no-repeat !important;background-position:center !important;
  background-color:transparent !important;
  display:flex !important;align-items:center !important;justify-content:center !important;
  font:900 18px/1 'Nunito','Arial Black',sans-serif !important;
  color:#fff !important;
  text-shadow:0 2px 0 #111, 0 -1px 0 #111, 2px 0 0 #111, -2px 0 0 #111, 0 0 4px rgba(0,0,0,.9);
  /* Thin white BORDER traced around the star shape via 8-directional drop-shadows
     (QuizBlitz uses border, not separate frame). Then hue-rotate gold→purple,
     brightness lift, soft purple glow. */
  filter:
    drop-shadow(.5px 0 0 #fff) drop-shadow(-.5px 0 0 #fff)
    drop-shadow(0 .5px 0 #fff) drop-shadow(0 -.5px 0 #fff)
    hue-rotate(250deg) saturate(1.6) brightness(1.15)
    drop-shadow(0 4px 10px rgba(168,85,247,.65));
  animation:star-pulse 1.6s ease-in-out infinite;
  padding-top:2px !important;
}
@keyframes star-pulse{
  0%,100%{scale:1;}
  50%   {scale:1.18;}
}
/* Character — sized down, peeks over top edge. */
#hdr-icon{right:6px !important;top:-10px !important;width:48px !important;height:54px !important;}
` : ''}
#hdr-icon{
  position:absolute;right:4px;top:-8px;
  width:57px;height:67px;overflow:visible;
  opacity:0;transform:scale(.4);will-change:transform,opacity;
  z-index:20;pointer-events:none;
}
#hdr-icon img{width:100%;height:100%;object-fit:contain;object-position:top center;}

${TH.largeImg
  ? '#img-wrap{position:absolute;left:18px;top:80px;width:316px;height:200px;z-index:5;}'
  : TH.landscapeImg
    ? '#img-wrap{position:absolute;left:18px;top:100px;width:228px;height:152px;z-index:5;}'
    : '#img-wrap{position:absolute;left:18px;top:70px;width:228px;height:228px;z-index:5;}'}
#img-panel{
  position:absolute;inset:0;
  background:#ffffff;border-radius:14px;overflow:hidden;
  border:4px solid rgba(255,255,255,.98);
  box-shadow:
    0 14px 28px rgba(0,0,0,.38),
    0 0 0 1px rgba(255,255,255,.24),
    inset 0 1px 0 rgba(255,255,255,.72),
    inset 0 -10px 18px rgba(0,0,0,.12);
  transform:translateY(-180px);will-change:transform;
}
#img-panel img{
  width:100%;height:100%;object-fit:cover;object-position:center;display:block;
  transition:filter .45s ease, transform .45s ease;
}
${TH.swapImg ? `
#img-panel{ background:#0d1e35; }
#q-img{ position:relative;z-index:1;transition:opacity .45s ease; }
#q-img2{
  position:absolute;inset:0;z-index:2;
  width:100%;height:100%;object-fit:cover;object-position:center;display:block;
  opacity:0;transition:opacity .45s ease;
}
#img-panel.swapped #q-img{ opacity:0; }
#img-panel.swapped #q-img2{ opacity:1; }
` : ''}
#img-panel.blurred img{
  filter:blur(calc(var(--blur-base, 4px) * var(--blur-progress, 1)));
  transform:scale(var(--blur-scale, 1.03));
  transition: filter .4s ease;
}
#img-panel.tier-easy       { --blur-base: ${(TH.blur && TH.blur.easy) || '4px'};  --blur-scale: 1.03; }
#img-panel.tier-medium     { --blur-base: ${(TH.blur && TH.blur.medium) || '8px'};  --blur-scale: 1.05; }
#img-panel.tier-difficult  { --blur-base: ${(TH.blur && TH.blur.difficult) || '14px'}; --blur-scale: 1.08; }
#img-panel.tier-hard       { --blur-base: ${(TH.blur && TH.blur.hard) || '22px'}; --blur-scale: 1.12; }
#img-panel.tier-final-boss { --blur-base: ${(TH.blur && TH.blur.hard) || '22px'}; --blur-scale: 1.15; }

#opts{
  position:absolute;left:${TH.largeImg ? 352 : 264}px;top:56px;width:${TH.largeImg ? 250 : 290}px;height:248px;
  display:flex;flex-direction:column;justify-content:center;gap:8px;z-index:5;
}
.opt{
  width:100%;height:54px;border-radius:27px;
  background:#fff;box-shadow:2px 3px 10px rgba(0,0,0,.38);
  display:flex;align-items:center;position:relative;flex-shrink:0;
  transform:translateY(-180px);will-change:transform;
  transition:box-shadow .3s,opacity .35s,filter .35s;
}
.opt-lbl{
  position:absolute;left:0;top:0;width:54px;height:54px;border-radius:50%;
  background:${TH.optLbl};
  display:flex;align-items:center;justify-content:center;
  font:900 17px/1 'Nunito','Arial Black',sans-serif;color:#fff;
  transition:background .35s,box-shadow .35s;will-change:background;flex-shrink:0;
}
.opt-txt{
  position:absolute;left:70px;right:12px;
  font:800 14px/1.25 'Nunito','Arial Black',sans-serif;color:#1a1a1a;
  white-space:normal;word-break:break-word;
}

#prog-wrap{
  position:absolute;left:150px;bottom:18px;width:390px;height:24px;
  background:linear-gradient(180deg,rgba(0,0,0,.55) 0%,rgba(0,0,0,.42) 40%,rgba(0,0,0,.50) 100%);
  box-shadow:inset 0 3px 6px rgba(0,0,0,.35),inset 0 1px 2px rgba(0,0,0,.2),
             0 1px 0 rgba(255,255,255,.4);
  border-radius:12px;overflow:hidden;
  pointer-events:none;
  opacity:0;will-change:opacity;z-index:5;
}
${THEME_KEY === 'flags' ? `
/* ── EP06 / flags theme: blitz-style layout on top of the brand template ──
   - No A/B/C options
   - Big centered flag (replaces left-side small panel)
   - Left-column tier list (EASY / MEDIUM / HARD / IMPOSSIBLE)
   - 3D glass answer pill below the flag (EP05 reveal style)
   - Original watermark, bulb, fox bar sizes preserved */

/* ── EP06 / flags blitz format (locked design) ──
   All units in DESIGN SPACE (640×360, canvas scales 2× to viewport).
   Outer margins 60 each side. Content column 520 wide. */

/* Title bar: constant "GUESS THE FLAG" — "GUESS THE" white, "FLAG" yellow.
   Centered horizontally across the full header bar. */
#qtxt{
  font-size:0 !important;
  left:0 !important; right:0 !important;
  justify-content:center !important;
}
#qtxt::before{
  content:'GUESS THE ';
  font:900 24px 'Nunito','Arial Black',sans-serif;
  color:#fff;letter-spacing:1px;
  text-shadow:2px 2px 0 rgba(0,0,0,.55);
}
#qtxt::after{
  content:'${TITLE_NOUN}';
  font:900 24px 'Nunito','Arial Black',sans-serif;
  color:#fbbf24;letter-spacing:1px;
  text-shadow:2px 2px 0 rgba(0,0,0,.55);
}
/* Keep #hdr-icon visible — SmartSide character returns to the title bar. */
#opts{display:none !important;}
#tier-list{display:none !important;}

/* Flag hero — variable per-Q frame computed by runtime within a 380×200 box.
   These CSS rules only set top anchor and visual frame styling. */
#img-wrap{
  top:70px !important;
  z-index:5 !important;
}
#img-panel{
  border-radius:12px !important;
  border:4px solid #fff !important;
  background:transparent !important;
  ${IS_EASYFOODS ? '' : 'box-shadow:none !important;'}
}
#img-panel img{object-fit:cover !important;object-position:center !important;}

/* Combined progress / answer strip — same shape and dimensions in both
   phases. Fox countdown sweep during timer; purple gradient + country name
   on reveal. */
/* Answer reveal — no pill, no backdrop. Just bold amber text directly on
   the canvas, fades in at reveal. Shares the same slot as the progress bar. */
#answer-pill{
  position:absolute;left:145px;top:283px;
  width:350px;height:60px;
  background:transparent;border:0;box-shadow:none;border-radius:0;
  overflow:visible;opacity:0;will-change:opacity;z-index:5;
  transition:opacity .25s ease;
}
#answer-pill.on{opacity:1;}
#answer-pill #ans-fill{display:none;}
#answer-pill #ans-text{
  position:absolute;inset:0;display:flex;align-items:center;justify-content:center;
  font:900 38px 'Nunito','Arial Black',sans-serif;
  color:#fbbf24;letter-spacing:.6px;
  paint-order:stroke fill;-webkit-text-stroke:3px #000;
  text-shadow:0 4px 0 rgba(0,0,0,.6),0 8px 22px rgba(0,0,0,.45);
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:0 8px;
}

/* Fox countdown — back, sized EXACTLY to the strip so it fills it edge-to-edge
   instead of sitting tiny inside. object-fit:cover stretches the fox+bar to
   the full strip width and height. */
/* Progress bar — 352×84 design (= 704×168 viewport), 10% bigger than 320×76.
   Centered horizontally. No container clipping. */
#prog-wrap{
  display:block !important;
  position:absolute !important;
  left:144px !important;top:271px !important;
  right:auto !important;bottom:auto !important;
  width:352px !important;height:84px !important;
  z-index:6 !important;
  border-radius:0 !important;overflow:visible !important;
  transition:opacity .3s ease !important;
}
#fox-countdown{
  width:100% !important;height:100% !important;
  object-fit:contain !important;object-position:center !important;
  display:block !important;
}
#prog-wrap.hide-for-reveal{opacity:0 !important;}

/* Footer row baseline (below the strip): Q-counter on the left, bulb at the
   bottom-right, nudged a bit further right so it sits on the same vertical
   line as the SMART SIDE watermark above. */
#ep-progress{bottom:6px !important;left:9px !important;}
#logo-badge{right:3px !important;bottom:5px !important;top:auto !important;}
` : ''}
${THEME_KEY === 'brands' ? `
/* EP05 brands layout: centered hero image + bottom answer strip.
   Width/height are set per-Q via inline JS (uses native imgW/imgH to minimize whitespace).
   The defaults below are starting values; JS overrides them. */
#img-wrap{
  /* left & width set per-Q by JS (uses native imgW/imgH).
     We DON'T center with translateX(-50%) so the JS-computed left is honoured. */
  top:70px;
  z-index:5;
}
/* Rock animation — gentle left-right tilt (no Y bob).
   Uses the CSS individual rotate property so it doesn't fight the
   transform applied at reveal (scale + translate). */
#img-panel{
  animation:brand-rock 2.6s ease-in-out infinite, brand-glow 1.8s ease-in-out infinite;
  transition:transform .42s cubic-bezier(.34,1.4,.64,1);
  transform-origin:50% 90%;   /* tilt pivots near the bottom for a "trophy on shelf" feel */
}
@keyframes brand-rock{
  0%,100%{rotate:-1.5deg;}
  50%   {rotate: 1.5deg;}
}
/* Pop-in at question start: bouncy scale + fade. Plays once per Q. */
#img-wrap.pop-in #img-panel{
  animation:brand-pop-in .65s cubic-bezier(.34,1.56,.64,1) 1,
            brand-rock 2.6s ease-in-out infinite,
            brand-glow 1.8s ease-in-out infinite;
}
@keyframes brand-pop-in{
  0%  {scale:.35;opacity:0;}
  55% {scale:1.15;opacity:1;}
  78% {scale:.96;opacity:1;}
  100%{scale:1.0;opacity:1;}
}
/* At reveal: shrinks 22% + slides up, freeing the slot for the answer text. */
#img-wrap.shrunk #img-panel{transform:scale(.78) translateY(-22px);}
/* brand-float retired — replaced by brand-rock (left/right tilt). */
/* glow pulse on the panel shadow — warm gold halo matches the charcoal+gold theme */
@keyframes brand-glow{
  0%,100%{box-shadow:3px 5px 22px rgba(0,0,0,.55), 0 0 0 rgba(251,191,36,0);}
  50%   {box-shadow:3px 8px 38px rgba(0,0,0,.55), 0 0 36px rgba(251,191,36,.75);}
}
/* Reveal phase reuses the same float + glow — consistent motion across both phases.
   No bouncy zoom-pop; the yellow brand text appearing IS the reveal cue. */
#opts{display:none !important;}
/* Hide the default bottom progress bar — brands uses its own #brand-strip below the image */
#prog-wrap{display:none !important;}
/* Clean white frame matching EP06 flag style — thin white border, dark drop shadow.
   Real float (Y bob) + soft glow pulse. */
#img-panel{
  background:#fff !important;
  border:5px solid #fff !important;
  border-radius:12px !important;
  box-shadow:4px 8px 24px rgba(0,0,0,.55) !important;
  animation:brand-rock 2.6s ease-in-out infinite, brand-glow 2.4s ease-in-out infinite;
}
#img-panel img{object-fit:contain !important;object-position:center !important;padding:0 !important;}
/* ── Progress bar — EP06 shipped style ──
   White rounded outline + dark-navy starfield interior + solid color drain fill
   (no diagonal stripes). On reveal: pill fades to transparent, yellow brand
   text appears in the same slot. */
/* Soft glossy pastel gradient empty area — blush, cream, mint, sky, lavender, pink.
   Subtle white glass highlight on top + tiny sparkle dots scattered. */
#brand-strip{
  position:absolute;left:144px;bottom:24px;width:352px;height:28px;
  background:
    /* tiny sparkle dots */
    radial-gradient(circle at 12% 45%, rgba(255,255,255,.95) 0.6px, transparent 1.2px),
    radial-gradient(circle at 28% 60%, rgba(255,255,255,.85) 0.5px, transparent 1.1px),
    radial-gradient(circle at 48% 30%, rgba(255,255,255,.95) 0.6px, transparent 1.2px),
    radial-gradient(circle at 64% 70%, rgba(255,255,255,.80) 0.5px, transparent 1.1px),
    radial-gradient(circle at 82% 40%, rgba(255,255,255,.95) 0.6px, transparent 1.2px),
    /* glass highlight — soft white sheen across the top half */
    linear-gradient(180deg,rgba(255,255,255,.65) 0%,rgba(255,255,255,.15) 35%,rgba(255,255,255,0) 55%),
    /* pastel rainbow base */
    linear-gradient(90deg,
      #F6CCD0 0%, #F4F2DC 20%, #CCF5E6 40%,
      #D3E2F1 60%, #EBCBF3 80%, #F6C7D9 100%);
  border:2px solid rgba(255,255,255,.92);
  box-shadow:0 8px 22px rgba(0,0,0,.5), inset 0 -2px 4px rgba(0,0,0,.08);
  border-radius:18px;overflow:hidden;
  z-index:6;opacity:0;
}
#brand-fill{
  position:absolute;inset:0;width:100%;
  background-color:#22c55e;
  background-image:repeating-linear-gradient(
    45deg, rgba(255,255,255,.32) 0px, rgba(255,255,255,.32) 6px,
           transparent 6px, transparent 12px);
  border-radius:18px;
  transition:background-color .5s;     /* smooth green → yellow → red shift */
  will-change:width,background-color;
  overflow:visible;
}
/* chevron-flow retired — replaced by static diagonal stripes. */
@keyframes _unused_chevron_flow{
  0%   {background-position:0 0;}
  100% {background-position:-40px 0;}
}
/* SmartSide bulb at the leading edge of the fill — wiggles + glows. */
#brand-fill::after{
  content:'';position:absolute;
  right:-18px;top:50%;
  width:46px;height:46px;
  background-image:url("${bulbB64}");
  background-size:contain;background-repeat:no-repeat;background-position:center;
  filter:drop-shadow(0 2px 6px rgba(0,0,0,.5)) drop-shadow(0 0 14px rgba(251,191,36,.9));
  z-index:4;pointer-events:none;
  transform-origin:50% 50%;
  animation:bulb-wiggle .7s ease-in-out infinite;
}
@keyframes bulb-wiggle{
  0%   {transform:translateY(-50%) rotate(-1.7deg) scale(1);}
  50%  {transform:translateY(-50%) rotate(1.7deg)  scale(1.010);}
  100% {transform:translateY(-50%) rotate(-1.7deg) scale(1);}
}
/* Old diagonal hatch overlay removed — chevron pattern lives in the fill bg. */
/* Ribbon burst — 6 SVG bezier paths in metallic gold/white that erupt INTO the
   brand name. Each ribbon draws via stroke-dashoffset, holds briefly, fades.
   Cinematic, broadcast-grade reveal. */
#ribbon-burst{
  position:absolute;inset:0;
  pointer-events:none;z-index:90;
}
#ribbon-burst svg{
  position:absolute;inset:0;width:100%;height:100%;
  overflow:visible;
}
#ribbon-burst .ribbon{
  fill:none;stroke-linecap:round;stroke-linejoin:round;
  stroke-dasharray:700;stroke-dashoffset:700;
  opacity:0;will-change:stroke-dashoffset,opacity;
  filter:drop-shadow(0 2px 6px rgba(0,0,0,.55));
}
@keyframes ribbon-fly{
  0%   {stroke-dashoffset:700;opacity:0;}
  8%   {opacity:1;}
  55%  {stroke-dashoffset:0;opacity:1;}
  80%  {opacity:1;}
  100% {stroke-dashoffset:-200;opacity:0;}
}
#ribbon-burst.go .ribbon{animation:ribbon-fly 1.4s cubic-bezier(.2,.6,.25,1) forwards;}
/* Per-ribbon stagger so they cascade IN rather than fire simultaneously. */
#ribbon-burst.go .ribbon.r1{animation-delay:0.00s;}
#ribbon-burst.go .ribbon.r2{animation-delay:0.05s;}
#ribbon-burst.go .ribbon.r3{animation-delay:0.10s;}
#ribbon-burst.go .ribbon.r4{animation-delay:0.15s;}
#ribbon-burst.go .ribbon.r5{animation-delay:0.20s;}
#ribbon-burst.go .ribbon.r6{animation-delay:0.25s;}
#brand-text{
  /* Vertical-centered with line-height to give descenders (p/g/y/f) room.
     QuizBlitz-style: clean WHITE bold sans-serif, subtle dark drop shadow only
     (no thick black stroke), letter-spacing for premium feel. */
  position:absolute;left:0;right:0;top:50%;transform:translate(0,-50%);
  display:flex;align-items:center;justify-content:center;
  font:900 32px/1.25 'Nunito','Arial Black',sans-serif;color:#fff;
  letter-spacing:.4px;
  text-shadow:0 2px 4px rgba(0,0,0,.55), 0 6px 18px rgba(0,0,0,.45);
  opacity:0;transition:opacity .22s ease;
  white-space:nowrap;overflow:visible;padding:0 14px 4px;
  z-index:2;
  will-change:transform,opacity;
}
/* Backdrop flash — appears behind the brand text at reveal moment. */
#brand-flash{
  position:absolute;left:50%;top:50%;transform:translate(-50%,-50%) scale(.5);
  width:260px;height:80px;border-radius:50%;
  background:radial-gradient(ellipse at center,rgba(251,191,36,.55) 0%,rgba(251,191,36,.18) 40%,transparent 75%);
  filter:blur(8px);
  opacity:0;z-index:1;pointer-events:none;
  will-change:transform,opacity;
}
#brand-strip.revealed #brand-flash{animation:brand-flash 0.85s ease-out 1;}
@keyframes brand-flash{
  0%  {opacity:0;transform:translate(-50%,-50%) scale(.45);}
  35% {opacity:1;transform:translate(-50%,-50%) scale(1.15);}
  100%{opacity:0;transform:translate(-50%,-50%) scale(1.55);}
}
/* Brand text pulse on reveal — one strong throb. */
#brand-strip.revealed #brand-text{animation:brand-text-pulse 0.7s cubic-bezier(.34,1.56,.64,1) 1;}
@keyframes brand-text-pulse{
  0%  {transform:translate(0,-50%) scale(.55);opacity:0;}
  35% {transform:translate(0,-50%) scale(1.18);opacity:1;}
  65% {transform:translate(0,-50%) scale(0.96);opacity:1;}
  100%{transform:translate(0,-50%) scale(1.00);opacity:1;}
}
/* On reveal: pill outer drops away cleanly so only the yellow brand text remains
   floating below the icon. Allow overflow so letter descenders (y/g/p) aren't
   clipped by the strip's pill bounds. */
#brand-strip.revealed{
  background:transparent;
  background-image:none;
  border-color:transparent;
  box-shadow:none;
  overflow:visible;
}
#brand-strip.revealed #brand-text{opacity:1;}
#brand-strip.revealed #brand-fill{opacity:0;}
` : ''}
#fox-countdown{
  width:100%;height:100%;display:block;object-fit:contain;
}
#prog-fill{
  height:100%;width:100%;border-radius:12px;background:#22c55e;
  transition:width .08s linear,background .6s;
  position:relative;overflow:hidden;will-change:width,background;
}
#prog-fill::after{
  content:'';position:absolute;inset:0;
  background:repeating-linear-gradient(
    45deg,rgba(255,255,255,.26) 0px,rgba(255,255,255,.26) 6px,transparent 6px,transparent 12px
  );
}

#ep-progress{
  position:absolute;left:18px;bottom:18px;
  display:flex;align-items:center;gap:6px;z-index:10;
}
#ep-counter{
  font:700 11px 'Nunito','Arial Black',sans-serif;color:rgba(255,255,255,.75);
  background:rgba(0,0,0,.45);border-radius:6px;padding:3px 7px;letter-spacing:.5px;
}
.diff-easy      {color:#4ade80;font:700 10px 'Nunito',sans-serif;background:rgba(74,222,128,.18);border-radius:5px;padding:2px 6px;}
.diff-medium    {color:#fbbf24;font:700 10px 'Nunito',sans-serif;background:rgba(251,191,36,.18);border-radius:5px;padding:2px 6px;}
.diff-difficult {color:#fb923c;font:700 10px 'Nunito',sans-serif;background:rgba(251,146,60,.18);border-radius:5px;padding:2px 6px;}
.diff-hard      {color:#f87171;font:700 10px 'Nunito',sans-serif;background:rgba(248,113,113,.18);border-radius:5px;padding:2px 6px;}
.diff-final-boss{color:#e879f9;font:700 10px 'Nunito',sans-serif;background:rgba(232,121,249,.18);border-radius:5px;padding:2px 6px;}
${episode.hide_tier_badge ? `#diff-badge{display:none !important;}` : ''}

#wm{
  position:absolute;right:6px;top:138px;
  writing-mode:vertical-lr;transform:rotate(180deg);
  color:rgba(255,255,255,.65);font:700 11px 'Nunito',sans-serif;letter-spacing:.8px;
  user-select:none;z-index:99;display:flex;align-items:center;gap:4px;
  background:rgba(0,0,0,.22);border-radius:8px;padding:8px 4px;
}
#wm-left{
  position:absolute;left:6px;top:138px;
  /* Match the right-side reading direction (bottom-up) so the two mirror cleanly. */
  writing-mode:vertical-lr;transform:rotate(180deg);
  color:rgba(255,255,255,.65);font:700 11px 'Nunito',sans-serif;letter-spacing:.8px;
  user-select:none;z-index:99;display:flex;align-items:center;gap:4px;
  background:rgba(0,0,0,.22);border-radius:8px;padding:8px 4px;
}
#wm-left .wm-yticon-l{
  display:inline-block;width:16px;height:11px;flex-shrink:0;
  background-size:contain;background-repeat:no-repeat;background-position:center;
  transform:rotate(90deg);
}
#wm-yticon{
  display:inline-block;width:16px;height:11px;flex-shrink:0;
  background-size:contain;background-repeat:no-repeat;background-position:center;
  transform:rotate(90deg);
}

#logo-badge{position:absolute;right:0px;bottom:10px;z-index:100;will-change:transform;}
${THEME_KEY === 'brands' ? `
/* Brands: nudge the bulb further right, past the canvas edge, so it sits
   visually flush with the SMART SIDE watermark column above. */
#logo-badge{right:-10px !important;}
/* Bulb pulses like the star — same 1.6s scale cycle. */
#logo-badge img{animation:bulb-pulse 1.6s ease-in-out infinite;}
@keyframes bulb-pulse{
  0%,100%{scale:1;}
  50%   {scale:1.18;}
}
` : ''}
#logo-badge img{height:42px;width:auto;display:block;}

#sweep{ /* no rounded corners */
  position:absolute;inset:0;z-index:110;border-radius:0;
  transform:translateX(110%);pointer-events:none;
  will-change:transform;
  background-repeat:no-repeat;
  background-position:center;
  background-size:100% 100%;
  background-color:transparent;
  filter:blur(10px) saturate(1.1);
  mix-blend-mode:screen;
  opacity:.9;
}

#scene-overlay{
  position:absolute;inset:0;z-index:500;display:none;overflow:hidden;
  background:#061825;
  color:#fff;text-align:center;
}
#scene-overlay::before{
  content:'';position:absolute;inset:-80px;
  background:
    radial-gradient(circle at 18% 18%,rgba(34,211,238,.20),transparent 32%),
    radial-gradient(circle at 82% 78%,rgba(255,235,77,.18),transparent 32%),
    repeating-radial-gradient(circle at 50% 50%,transparent 0 28px,rgba(255,255,255,.024) 29px 30px);
  transform:rotate(-8deg);pointer-events:none;
}
#scene-overlay::after{
  content:'';position:absolute;left:-20%;right:-20%;bottom:-42%;height:72%;
  background:radial-gradient(ellipse at center,rgba(34,211,238,.24),transparent 64%);
  pointer-events:none;
}
#scene-content{
  position:absolute;inset:0;z-index:2;
}
.scene-panel{
  position:absolute;inset:0;
  display:none;
  opacity:0;
  will-change:transform,opacity;
}
#scene-overlay[data-scene="intro"] #scene-intro{display:block;}
#scene-overlay[data-scene="level"] #scene-level{display:block;}
#scene-overlay[data-scene="outro"] #scene-outro{display:block;}

#scene-intro{
  padding:132px 60px 72px;
}
#scene-intro-inner{
  position:absolute;left:0;right:0;top:0;bottom:0;
  display:flex;flex-direction:column;align-items:center;justify-content:flex-start;
}
#scene-intro-eyebrow{
  margin-top:44px;
  font:900 12px/1 'Nunito',sans-serif;letter-spacing:3px;color:${TH.accent};
  text-transform:uppercase;opacity:.95;
}
#scene-intro-title{
  max-width:1280px;margin-top:18px;text-align:center;
  font:900 104px/0.95 'Nunito','Arial Black',sans-serif;font-style:italic;
  letter-spacing:-1px;text-shadow:8px 8px 0 rgba(0,0,0,.85),0 0 70px rgba(34,211,238,.28);
}
#scene-intro-title .line1{color:#ffe94d;font-size:136px;}
#scene-intro-title .line2{color:#fff;font-size:98px;}
#scene-intro-title .line3{color:${TH.accent};font-size:118px;}
#scene-intro-subtitle{
  max-width:1050px;margin-top:18px;
  font:700 16px/1.45 'Nunito',sans-serif;color:rgba(255,255,255,.86);
}
#scene-intro-tiles{
  position:absolute;left:50%;bottom:110px;transform:translateX(-50%);
  display:grid;grid-template-columns:repeat(4,320px);gap:36px;z-index:3;
}
#scene-intro-tiles .scene-tile{
  width:320px;height:200px;border-radius:22px;overflow:hidden;
  border:6px solid #fff;
  box-shadow:0 0 0 2px rgba(34,211,238,.6),0 16px 50px rgba(0,0,0,.85),0 0 70px rgba(34,211,238,.35);
  background:#0f172a;
  transform:scale(0) rotate(-10deg);
  opacity:0;
}
#scene-intro-tiles .scene-tile img{width:100%;height:100%;object-fit:cover;display:block;}

#scene-level{
  display:flex;align-items:center;justify-content:center;
}
#scene-level-block{
  position:relative;z-index:3;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:36px;
  opacity:0;transform:scale(.7);will-change:transform,opacity;
}
#scene-level-pre{
  font:900 70px 'Nunito';font-style:italic;color:#fff;letter-spacing:6px;
  text-shadow:5px 5px 0 rgba(0,0,0,.8),0 0 40px rgba(255,255,255,.3);
}
#scene-level-main{
  font:900 240px/.9 'Nunito';font-style:italic;letter-spacing:-2px;
  text-shadow:10px 10px 0 rgba(0,0,0,.9);
}
#scene-level-sub{
  font:900 64px 'Nunito';color:#fff;letter-spacing:3px;text-shadow:4px 4px 0 rgba(0,0,0,.8);
}
#scene-level-sub em{font-style:normal;}
#scene-level-bulb{
  position:absolute;top:46px;right:46px;width:120px;height:120px;z-index:4;
  filter:drop-shadow(0 0 25px rgba(255,235,77,.6)) drop-shadow(0 6px 18px rgba(0,0,0,.6));
  opacity:0;
}
#scene-level-bulb img{width:100%;height:100%;object-fit:contain;display:block;}

#scene-outro{
  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:38px;
  padding:60px 60px 72px;
}
#scene-outro-medal{
  position:relative;width:640px;height:760px;opacity:0;transform:scale(0) rotate(-180deg);will-change:transform,opacity;
  max-width:80vw;max-height:54vh;
}
#scene-outro-medal .ribbon-l,
#scene-outro-medal .ribbon-r{
  position:absolute;top:0;width:140px;height:520px;
}
#scene-outro-medal .ribbon-l{
  left:140px;
  background:linear-gradient(180deg,#dc2626 0%,#b91c1c 50%,#7f1d1d 100%);
  clip-path:polygon(0 0,100% 0,100% 100%,60% 88%,0 100%);
  box-shadow:inset -8px 0 16px rgba(0,0,0,.3);
}
#scene-outro-medal .ribbon-r{
  right:140px;
  background:linear-gradient(180deg,#2563eb 0%,#1d4ed8 50%,#1e3a8a 100%);
  clip-path:polygon(0 0,100% 0,100% 100%,40% 88%,0 100%);
  box-shadow:inset 8px 0 16px rgba(0,0,0,.3);
}
#scene-outro-medal .disc{
  position:absolute;bottom:0;left:50%;transform:translateX(-50%);
  width:560px;height:560px;border-radius:50%;
  background:radial-gradient(circle at 30% 28%,#fff6c2 0%,#ffe066 18%,#f59e0b 60%,#b45309 95%);
  box-shadow:inset 0 0 0 14px #fbbf24,inset 0 0 0 22px #d97706,inset 0 -22px 40px rgba(0,0,0,.35),inset 0 22px 32px rgba(255,255,255,.45),0 24px 60px rgba(0,0,0,.6);
}
#scene-outro-medal .disc::before{
  content:'';position:absolute;inset:46px;border-radius:50%;
  background:radial-gradient(circle at 35% 32%,#fff5b8 0%,#ffd54f 30%,#d97706 92%);
  box-shadow:inset 0 -10px 18px rgba(120,53,15,.4),inset 0 10px 14px rgba(255,255,255,.4);
}
#scene-outro-medal .star{
  position:absolute;inset:46px;display:flex;align-items:center;justify-content:center;z-index:3;
  font:900 280px/1 'Nunito';color:#7f1d1d;text-shadow:4px 4px 0 rgba(0,0,0,.25),0 0 40px rgba(255,255,255,.4);
}
#scene-outro-medal .disc::after{
  content:'';position:absolute;top:30px;left:60px;
  width:200px;height:80px;border-radius:50%;
  background:linear-gradient(180deg,rgba(255,255,255,.7) 0%,rgba(255,255,255,0) 100%);
  filter:blur(8px);transform:rotate(-25deg);z-index:2;
}
#scene-outro-headline{
  font:900 90px/1 'Nunito';font-style:italic;color:#ffe94d;text-align:center;
  letter-spacing:3px;text-shadow:6px 6px 0 rgba(0,0,0,.85),0 0 70px rgba(255,235,77,.5);
  opacity:0;transform:translateY(40px);will-change:transform,opacity;
}
#scene-outro-card{
  display:flex;flex-direction:column;align-items:center;gap:18px;
  opacity:0;transform:translateY(20px);will-change:transform,opacity;
}
#scene-outro-thanks{
  font:900 110px/1 'Nunito';font-style:italic;color:#ffe94d;text-align:center;
  text-shadow:6px 6px 0 rgba(0,0,0,.85),0 0 70px rgba(255,235,77,.5);
}
#scene-outro-sub{
  font:900 70px/1 'Nunito';color:#fff;text-align:center;
  text-shadow:5px 5px 0 rgba(0,0,0,.85);
}
#scene-outro-sub em{color:${TH.accent};font-style:normal;}
#scene-outro-btnwrap{display:flex;align-items:center;gap:50px;}
#scene-outro-btn{
  background:linear-gradient(180deg,#ef4444,#b91c1c);
  border:6px solid #fff;border-radius:22px;padding:32px 90px;
  font:900 82px 'Nunito';font-style:italic;color:#fff;letter-spacing:4px;
  box-shadow:10px 12px 36px rgba(0,0,0,.8),inset 0 5px 10px rgba(255,255,255,.3);
  text-shadow:3px 3px 0 rgba(0,0,0,.5);
  display:flex;align-items:center;gap:34px;
}
#scene-outro-bell{font-size:80px;animation:bellRing .55s ease-in-out infinite alternate;}
#scene-outro-thumbs{
  font-size:170px;opacity:0;transform:scale(0) rotate(-30deg);will-change:transform,opacity;
  filter:drop-shadow(0 8px 24px rgba(0,0,0,.7));
}
#scene-scores{
  display:none;margin-top:12px;width:min(760px, 86vw);
  grid-template-columns:1fr 1fr;gap:7px;
}
.scene-score{
  padding:7px 10px;border-radius:8px;background:rgba(255,255,255,.09);
  border:1px solid rgba(255,255,255,.14);
  font:800 11px/1.2 'Nunito',sans-serif;color:#fff;
}
#scene-progress{
  display:none;
}

#hud{
  position:fixed;bottom:0;left:0;right:0;height:36px;
  background:rgba(0,0,0,.88);
  display:flex;align-items:center;gap:12px;padding:0 16px;
  z-index:9999;
  font-family:'Nunito','Arial Black',sans-serif;
}
#playBtn{
  background:none;border:1.5px solid ${TH.hudColor};color:${TH.hudColor};
  border-radius:6px;padding:2px 12px;cursor:pointer;
  font:700 13px 'Nunito',sans-serif;
  transition:background .15s,color .15s;
}
#playBtn:hover{background:${TH.hudColor};color:#000;}
#scrub-outer{
  flex:1;height:8px;background:#1e293b;border-radius:4px;
  cursor:pointer;position:relative;
}
#scrub-fill{
  height:100%;background:${TH.hudColor};border-radius:4px;
  width:0%;pointer-events:none;
}
#hud-time{color:#94a3b8;font:600 12px monospace;min-width:56px;}
#hud-label{color:#64748b;font:600 11px monospace;min-width:140px;white-space:nowrap;overflow:hidden;}

/* ════════════════════════════════════════════════════════════════
   RECORD MODE — disable the 9 @keyframes (JS drives them imperatively).
   Toggled by render scripts via document.documentElement.classList.add('record-mode').
   See EP005_Brands_Quiz/IMPERATIVE_ANIMATION_PLAN.md
   ════════════════════════════════════════════════════════════════ */
html.record-mode #qtxt em,
html.record-mode #brand-text em,
html.record-mode #qnum,
html.record-mode #img-wrap.pop-in #img-panel,
html.record-mode #img-panel,
html.record-mode #brand-fill::after,
html.record-mode #logo-badge img,
html.record-mode #brand-strip.revealed #brand-flash,
html.record-mode #brand-strip.revealed #brand-text {
  animation: none !important;
}
/* bulb-wiggle replacement: the pseudo-element can't take inline style, so
   it reads CSS variables that JS sets on the parent #brand-fill each frame. */
html.record-mode #brand-fill::after {
  transform: translateY(-50%) rotate(var(--bw-r, 0deg)) scale(var(--bw-s, 1)) !important;
}
${IS_EASYFOODS ? `
/* ═══════ EP027 EASY-FOODS LAYOUT OVERRIDES (pass 1) ═══════ */
/* remove the teal title bar; title floats at the top */
#hdr{background:none !important;box-shadow:none !important;border:none !important;top:4px !important;}
#hdr::before,#hdr::after{display:none !important;}
/* title vertically centered on the same line as the star + character; gap puts
   a clean space between "GUESS THE" (::before) and "FOOD" (::after). */
#qtxt{top:0 !important;height:56px !important;display:flex !important;align-items:center !important;justify-content:center !important;gap:9px !important;left:64px !important;right:64px !important;}
#qtxt::before{color:#ffffff !important;}
/* kill the dark gradient strip behind the timer bar */
#prog-wrap{background:none !important;box-shadow:none !important;}
/* dim the cycling background video so foreground reads clearly */
#bg-vid{opacity:.5 !important;}
/* SmartSide character — top-right corner, mirroring the star on the left so the
   top row reads: star · question · character on one line. */
#hdr-icon,#char-img{display:block !important;}
#hdr-icon{
  position:absolute !important;right:-12px !important;left:auto !important;top:0 !important;
  width:56px !important;height:56px !important;overflow:visible !important;z-index:20 !important;
}
#hdr-icon img{object-position:center !important;}
/* step counter → EP05 brands 3D purple star badge (hue-shifted gold star PNG),
   number on top, white traced border, gentle pulse. */
#qnum{
  position:absolute !important;left:-2px !important;top:2px !important;
  width:52px !important;height:52px !important;
  border-radius:0 !important;border:0 !important;background:none !important;
  background-color:transparent !important;box-shadow:none !important;
  background-image:url("${starB64}") !important;
  background-size:contain !important;background-repeat:no-repeat !important;background-position:center !important;
  display:flex !important;align-items:center !important;justify-content:center !important;overflow:visible !important;
  font:900 18px/1 'Nunito','Arial Black',sans-serif !important;color:#fff !important;
  text-shadow:0 2px 0 #111, 0 -1px 0 #111, 2px 0 0 #111, -2px 0 0 #111, 0 0 4px rgba(0,0,0,.9) !important;
  filter:
    drop-shadow(.5px 0 0 #fff) drop-shadow(-.5px 0 0 #fff)
    drop-shadow(0 .5px 0 #fff) drop-shadow(0 -.5px 0 #fff)
    hue-rotate(250deg) saturate(1.6) brightness(1.15)
    drop-shadow(0 4px 10px rgba(168,85,247,.65)) !important;
  padding-top:2px !important;
  animation:star-pulse 1.6s ease-in-out infinite !important;
  z-index:30 !important;
}
#qnum::before{content:none !important;}
@keyframes star-pulse{0%,100%{scale:1;}50%{scale:1.15;}}
/* remove black strips, bright white text */
#ep-progress{background:none !important;box-shadow:none !important;}
#ep-counter{background:none !important;color:#fff !important;text-shadow:0 2px 3px rgba(0,0,0,.85) !important;}
/* no difficulty/level badge — single-tier foods quiz */
#diff-badge{display:none !important;}
#wm{background:none !important;box-shadow:none !important;}
/* ── Bottom row aligned on one line with the progress bar (center ~36px from
   bottom): step counter (left) · progress bar (center) · bulb (right). ── */
#ep-progress{left:12px !important;bottom:27px !important;top:auto !important;}
#logo-badge{left:auto !important;right:12px !important;top:auto !important;bottom:14px !important;
  width:44px !important;height:44px !important;z-index:40 !important;
  animation:ef-bulb 1.5s ease-in-out infinite !important;}
@keyframes ef-bulb{0%,100%{transform:scale(1);filter:drop-shadow(0 0 4px rgba(255,235,77,.4))}
  50%{transform:scale(1.05);filter:drop-shadow(0 0 9px rgba(255,235,77,.7))}}
/* ── Image life — rock tilt + warm gold glow + bouncy pop-in (EP05 brands parity).
   These CSS @keyframes drive the LIVE preview. In record mode they're disabled by
   html.record-mode #img-panel{animation:none} and JS drives them per-frame. */
#img-panel{
  transform-origin:50% 90%;
  animation:ef-rock 2.6s ease-in-out infinite, ef-glow 1.8s ease-in-out infinite;
}
@keyframes ef-rock{0%,100%{rotate:-1.5deg;}50%{rotate:1.5deg;}}
@keyframes ef-glow{
  0%,100%{box-shadow:3px 5px 22px rgba(0,0,0,.55),0 0 0 rgba(251,191,36,0);}
  50%    {box-shadow:3px 8px 38px rgba(0,0,0,.55),0 0 36px rgba(251,191,36,.75);}
}
#img-wrap.pop-in #img-panel{
  animation:ef-pop .65s cubic-bezier(.34,1.56,.64,1) 1,
            ef-rock 2.6s ease-in-out infinite,
            ef-glow 1.8s ease-in-out infinite;
}
@keyframes ef-pop{0%{scale:.35;opacity:0;}55%{scale:1.15;opacity:1;}78%{scale:.96;opacity:1;}100%{scale:1;opacity:1;}}
/* Left mirror watermark — clean (no dark chip), matching the right side. */
#wm-left{background:none !important;box-shadow:none !important;}

/* ══════ EP05 brands progress bar (ported) — replaces the red-smiley timer ══════
   Deterministic CSS/JS-driven drain bar with the SmartSide bulb at the leading
   edge; on reveal the pill drops away and the food name throbs in. */
#prog-wrap,#answer-pill{display:none !important;}
#brand-strip{
  position:absolute !important;left:144px;bottom:22px;width:352px;height:28px;
  background:
    radial-gradient(circle at 12% 45%, rgba(255,255,255,.95) 0.6px, transparent 1.2px),
    radial-gradient(circle at 28% 60%, rgba(255,255,255,.85) 0.5px, transparent 1.1px),
    radial-gradient(circle at 48% 30%, rgba(255,255,255,.95) 0.6px, transparent 1.2px),
    radial-gradient(circle at 64% 70%, rgba(255,255,255,.80) 0.5px, transparent 1.1px),
    radial-gradient(circle at 82% 40%, rgba(255,255,255,.95) 0.6px, transparent 1.2px),
    linear-gradient(180deg,rgba(255,255,255,.65) 0%,rgba(255,255,255,.15) 35%,rgba(255,255,255,0) 55%),
    linear-gradient(90deg,#F6CCD0 0%, #F4F2DC 20%, #CCF5E6 40%, #D3E2F1 60%, #EBCBF3 80%, #F6C7D9 100%);
  border:2px solid rgba(255,255,255,.92);
  box-shadow:0 8px 22px rgba(0,0,0,.5), inset 0 -2px 4px rgba(0,0,0,.08);
  border-radius:18px;overflow:hidden;z-index:6;opacity:0;
}
#brand-fill{
  position:absolute;inset:0;width:100%;
  background-color:#22c55e;
  background-image:repeating-linear-gradient(45deg, rgba(255,255,255,.32) 0px, rgba(255,255,255,.32) 6px, transparent 6px, transparent 12px);
  border-radius:18px;transition:background-color .5s;will-change:width,background-color;overflow:visible;
}
#brand-fill::after{
  content:'';position:absolute;right:-18px;top:50%;width:46px;height:46px;
  background-image:url("${bulbB64}");
  background-size:contain;background-repeat:no-repeat;background-position:center;
  filter:drop-shadow(0 2px 6px rgba(0,0,0,.5)) drop-shadow(0 0 14px rgba(251,191,36,.9));
  z-index:4;pointer-events:none;transform-origin:50% 50%;
  animation:bulb-wiggle .7s ease-in-out infinite;
}
@keyframes bulb-wiggle{
  0%{transform:translateY(-50%) rotate(-1.7deg) scale(1);}
  50%{transform:translateY(-50%) rotate(1.7deg) scale(1.010);}
  100%{transform:translateY(-50%) rotate(-1.7deg) scale(1);}
}
#brand-text{
  position:absolute;left:0;right:0;top:50%;transform:translate(0,-50%);
  display:flex;align-items:center;justify-content:center;
  font:900 32px/1.25 'Nunito','Arial Black',sans-serif;color:#fff;letter-spacing:.4px;
  text-shadow:0 2px 4px rgba(0,0,0,.55), 0 6px 18px rgba(0,0,0,.45);
  opacity:0;transition:opacity .22s ease;white-space:nowrap;overflow:visible;padding:0 14px 4px;
  z-index:2;will-change:transform,opacity;
}
#brand-flash{
  position:absolute;left:50%;top:50%;transform:translate(-50%,-50%) scale(.5);
  width:260px;height:80px;border-radius:50%;
  background:radial-gradient(ellipse at center,rgba(251,191,36,.55) 0%,rgba(251,191,36,.18) 40%,transparent 75%);
  filter:blur(8px);opacity:0;z-index:1;pointer-events:none;will-change:transform,opacity;
}
#brand-strip.revealed #brand-flash{animation:brand-flash 0.85s ease-out 1;}
@keyframes brand-flash{
  0%{opacity:0;transform:translate(-50%,-50%) scale(.45);}
  35%{opacity:1;transform:translate(-50%,-50%) scale(1.15);}
  100%{opacity:0;transform:translate(-50%,-50%) scale(1.55);}
}
#brand-strip.revealed #brand-text{animation:brand-text-pulse 0.7s cubic-bezier(.34,1.56,.64,1) 1;}
@keyframes brand-text-pulse{
  0%{transform:translate(0,-50%) scale(.55);opacity:0;}
  35%{transform:translate(0,-50%) scale(1.18);opacity:1;}
  65%{transform:translate(0,-50%) scale(0.96);opacity:1;}
  100%{transform:translate(0,-50%) scale(1.00);opacity:1;}
}
#brand-strip.revealed{background:transparent;background-image:none;border-color:transparent;box-shadow:none;overflow:visible;}
#brand-strip.revealed #brand-text{opacity:1;}
#brand-strip.revealed #brand-fill{opacity:0;}
` : ''}
</style>
</head>
<body>

<div id="stage-wrap">
<div id="stage">
  ${bgVideoB64 ? `<video id="bg-vid" src="${bgVideoB64}" autoplay loop muted playsinline></video>`
    : IS_EASYFOODS ? `<video id="bg-vid" autoplay loop muted playsinline></video>` : ''}
  ${THEME_KEY === 'brands' ? `<video id="bg-vid-level" autoplay loop muted playsinline></video>` : ''}
  <div id="bg-tint"></div>
  ${THEME_KEY === 'brands' ? '<div id="bg-rings"></div>' : ''}
  <div id="hdr">
    <div id="qnum"></div>
    <div id="qtxt"></div>
    <div id="hdr-icon"><img id="char-img" src="" alt="character"></div>
  </div>
  <div id="img-wrap">
    <div id="img-panel"><img id="q-img" src="" alt="question visual">${TH.swapImg ? '<img id="q-img2" src="" alt="answer visual">' : ''}</div>
  </div>
  ${(THEME_KEY === 'brands' || IS_EASYFOODS) ? '<div id="brand-strip"><div id="brand-fill"></div><div id="brand-flash"></div><div id="brand-text"></div></div>' : ''}
  <div id="opts">
    <div class="opt" id="optA"><div class="opt-lbl" id="lblA">A</div><div class="opt-txt" id="txtA"></div></div>
    <div class="opt" id="optB"><div class="opt-lbl" id="lblB">B</div><div class="opt-txt" id="txtB"></div></div>
    <div class="opt" id="optC"><div class="opt-lbl" id="lblC">C</div><div class="opt-txt" id="txtC"></div></div>
  </div>
  <div id="prog-wrap">${countdownVideoB64
    ? `<video id="fox-countdown" src="${countdownVideoB64}" muted playsinline preload="auto"></video>`
    : '<div id="prog-fill"></div>'}</div>
  <div id="ep-progress">
    <div id="ep-counter">Q<span id="ep-pos">1</span>/<span id="ep-tot">${N}</span></div>
    <div id="diff-badge" class="diff-easy">Easy</div>
  </div>
  <div id="logo-badge"><img id="bulb-img" src="" alt="SmartSide"></div>
  <div id="wm">
    <span id="wm-yticon"></span>SMART SIDE
  </div>
  ${(THEME_KEY === 'brands' || IS_EASYFOODS) ? '<div id="wm-left"><span class="wm-yticon-l"></span>SMART SIDE</div>' : ''}
  ${THEME_KEY === 'flags' ? `
  <div id="tier-list">
    <div class="tier" data-tier="Easy">EASY</div>
    <div class="tier" data-tier="Medium">MEDIUM</div>
    <div class="tier" data-tier="Hard">HARD</div>
    <div class="tier" data-tier="Impossible">IMPOSSIBLE</div>
  </div>
  <div id="answer-pill"><div id="ans-fill"></div><span id="ans-text"></span></div>
  ` : ''}
  <div id="sweep"></div>
  <div id="scene-overlay">
    <div id="scene-content">
      <div id="scene-eyebrow"></div>
      <div id="scene-title"></div>
      <div id="scene-subtitle"></div>
      <div id="scene-range"></div>
      <div id="scene-scores"></div>
      <div id="scene-cta">SUBSCRIBE FOR THE NEXT CHALLENGE</div>
      <div id="scene-rule"></div>
    </div>
    <div id="scene-progress"><div id="scene-progress-fill"></div></div>
  </div>
</div>
</div>

<div id="hud">
  <button id="playBtn" onclick="togglePlay()">▶</button>
  <div id="scrub-outer"><div id="scrub-fill"></div></div>
  <span id="hud-time">0.0s</span>
  <span id="hud-label">Waiting…</span>
</div>

<script>
// ══════════════════════════════════════════════════════════════
// EMBEDDED ASSETS
// ══════════════════════════════════════════════════════════════
const BGM_SRC    = ${JSON.stringify(bgmB64)};
const SWEEP_SRC  = ${JSON.stringify(sweepB64)};
const LEVEL_BG_SRCS = ${JSON.stringify(levelBgB64)};
// VO durations (used to schedule encouragements + milestones at runtime)
const VO_DUR     = ${JSON.stringify(voDur)};
const CHAR_SRC   = ${JSON.stringify(charB64)};
const BULB_SRC   = ${JSON.stringify(bulbB64)};
const YT_SRC     = ${JSON.stringify(ytB64)};
const VO_SRCS    = ${JSON.stringify(voData)};
const SFX_SRCS   = ${JSON.stringify(sfxB64)};
const Q_IMGS     = ${JSON.stringify(imgB64)};
const Q_IMGS2    = ${JSON.stringify(img2B64)};

// ══════════════════════════════════════════════════════════════
// EPISODE DATA
// ══════════════════════════════════════════════════════════════
const QUESTIONS = ${JSON.stringify(jsQuestions, null, 2)};
const QTIMINGS  = ${JSON.stringify(qTimings,    null, 2)};
const SCENES    = ${JSON.stringify(sceneTimings, null, 2)};
const TOTAL       = ${TOTAL_DURATION.toFixed(4)};
const BLUR_REVEAL   = ${episode.blur_reveal ? 'true' : 'false'};
const BLUR_MODE     = ${TH.blurMode ? JSON.stringify(TH.blurMode) : "'step'"};
const NATIVE_ASPECT = ${TH.nativeAspect ? 'true' : 'false'};
const SWAP_IMG    = ${TH.swapImg ? 'true' : 'false'};
const SWAP_QS_SET = new Set(${JSON.stringify([...SWAP_QS])});

// ══════════════════════════════════════════════════════════════
// TIMING CONSTANTS
// ══════════════════════════════════════════════════════════════
const CARD_VO_OFFSET = ${TC.CARD_VO_OFFSET};
const SWEEP_COVER    = ${TC.SWEEP_COVER};
const SWEEP_HOLD     = ${TC.SWEEP_HOLD};
const SWEEP_REVEAL   = ${TC.SWEEP_REVEAL};
const SWEEP_SETTLE   = ${TC.SWEEP_SETTLE};

// ══════════════════════════════════════════════════════════════
// DOM REFS
// ══════════════════════════════════════════════════════════════
const $id = id => document.getElementById(id);

$id('char-img').src  = CHAR_SRC;
$id('bulb-img').src  = BULB_SRC;
$id('wm-yticon').style.backgroundImage = \`url('\${YT_SRC}')\`;
// Also set the YT icon on the left mirror watermark (brands theme only).
{
  const lyt = document.querySelector('#wm-left .wm-yticon-l');
  if (lyt) lyt.style.backgroundImage = \`url('\${YT_SRC}')\`;
}
// Use the actual bulb sweep image (sweep_easy.png) — matches EP06 pattern.
$id('sweep').style.backgroundImage = \`url("\${SWEEP_SRC}")\`;
$id('sweep').style.filter = 'none';            // remove blur — we want the bulb crisp
$id('sweep').style.mixBlendMode = 'normal';    // show as-is, no blend
$id('sweep').style.opacity = '1';

// (Particle confetti retired — replaced by SVG ribbons declared inline in the markup.)

// ══════════════════════════════════════════════════════════════
// AUDIO
// ══════════════════════════════════════════════════════════════
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

async function decodeDataUri(dataUri) {
  if (!dataUri) return null;
  const b64 = dataUri.split(',')[1];
  const bin = atob(b64);
  const buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  return audioCtx.decodeAudioData(buf.buffer);
}

const audioBufs = {};
let   bgmBuf    = null;
let   bgmNode   = null;
const sfxBufs   = {};

if (!window.__RECORD_MODE) {
  (async () => {
    if (BGM_SRC) bgmBuf = await decodeDataUri(BGM_SRC);
    for (const [key, src] of Object.entries(VO_SRCS)) {
      if (src) audioBufs[key] = await decodeDataUri(src);
    }
    for (const [key, src] of Object.entries(SFX_SRCS)) {
      if (src) sfxBufs[key] = await decodeDataUri(src);
    }
  })();
}

function playDing() {
  [[880,0],[1320,0.08],[1760,0.18]].forEach(([freq,when]) => {
    const osc = audioCtx.createOscillator(), g = audioCtx.createGain();
    osc.connect(g); g.connect(audioCtx.destination);
    osc.type = 'sine'; osc.frequency.value = freq;
    const t = audioCtx.currentTime + when;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.26, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
    osc.start(t); osc.stop(t + 0.7);
  });
}

function playSfxBuf(key, vol) {
  const buf = sfxBufs[key];
  if (!buf) return;
  const src = audioCtx.createBufferSource();
  src.buffer = buf;
  const gain = audioCtx.createGain();
  gain.gain.value = vol;
  src.connect(gain);
  gain.connect(audioCtx.destination);
  src.start();
}

const sfxEvents = [];
for (const tm of QTIMINGS) {
  const timerSec   = (QUESTIONS[tm.idx] && QUESTIONS[tm.idx].timer) || 8;
  const timerStart = tm.idx === 0 ? tm.cardStart + 0.500 : tm.cardStart;
  const msPerStep  = (timerSec * 1000) / 100;
  const tickStart  = timerStart + (40 * msPerStep / 1000) + 0.215;
  const bubbleTime = tm.idx === 0 ? tm.contentSwapAt : tm.contentSwapAt + 0.140;
  // Single bubble pop when the image lands (bubble2 + bubble3 removed).
  sfxEvents.push({t: bubbleTime,         key: 'bubble1', vol: 0.70});
  sfxEvents.push({t: tm.revealAt,        key: '__ding__', vol: 1.0});
  if (tm.sweepStart !== null) {
    sfxEvents.push({t: tm.sweepStart + 0.040, key: 'sweep', vol: 0.42});
  }
  const step96Time = timerStart + 0.96 * timerSec;
  // Buzzer at the 96% mark removed — voice clip at revealAt is the cue now.
  const tickEnd = Math.min(tm.revealAt, step96Time);
  for (let tt = tickStart; tt < tickEnd; tt += 0.215) {
    sfxEvents.push({t: tt, key: 'tick', vol: 0.52});
  }
}

const sfxPlayed = new Set();

function maybeSfx(t) {
  for (const ev of sfxEvents) {
    const uid = ev.key + '@' + ev.t.toFixed(3);
    if (t >= ev.t && !sfxPlayed.has(uid)) {
      sfxPlayed.add(uid);
      if (ev.key === '__ding__') {
        // Prefer the voice clip (ding_voice). Fall back to ding.mp3, then to the
        // synthesized playDing oscillator if neither is loaded.
        if (sfxBufs['ding_voice']) playSfxBuf('ding_voice', 1.1);
        else if (sfxBufs['ding']) playSfxBuf('ding', 1.1);
        else playDing();
      }
      else { playSfxBuf(ev.key, ev.vol); }
    }
  }
}

// BGM gain is exposed so VO playback can DUCK it (drop ~6 dB) while the VO
// plays, then ramp it back up.
const BGM_BASE_GAIN  = 0.065;            // matches the old quiz_loop perceived loudness
const BGM_DUCKED_GAIN = 0.032;           // ~ -6 dB
let   bgmGainNode = null;

function startBgm() {
  if (!bgmBuf) return;
  stopBgm();
  bgmNode = audioCtx.createBufferSource();
  bgmNode.buffer = bgmBuf;
  bgmNode.loop   = true;
  bgmGainNode = audioCtx.createGain();
  bgmGainNode.gain.value = BGM_BASE_GAIN;
  bgmNode.connect(bgmGainNode);
  bgmGainNode.connect(audioCtx.destination);
  bgmNode.start();
}
function duckBgm(durationSec) {
  if (!bgmGainNode) return;
  const now = audioCtx.currentTime;
  const g = bgmGainNode.gain;
  // Ramp down 60ms before the VO, hold during, ramp up 150ms after.
  g.cancelScheduledValues(now);
  g.setValueAtTime(g.value, now);
  g.linearRampToValueAtTime(BGM_DUCKED_GAIN, now + 0.06);
  g.setValueAtTime(BGM_DUCKED_GAIN, now + 0.06 + Math.max(0, durationSec - 0.06));
  g.linearRampToValueAtTime(BGM_BASE_GAIN,   now + 0.06 + Math.max(0, durationSec - 0.06) + 0.15);
}

function stopBgm() {
  if (bgmNode) { try { bgmNode.stop(); } catch(_) {} bgmNode = null; }
}

const voNodes = {};
function stopAllVo() {
  for (const [, n] of Object.entries(voNodes)) { try { n.stop(); } catch(_) {} }
  for (const k in voNodes) delete voNodes[k];
}

const voEvents = [];

// Encouragement pool (rotates) — fires for ~30% of Qs at revealAt + a small offset.
const ENC_POOL = ['enc_crushing','enc_spot_on','enc_roll','enc_great_job','enc_nailed',
                  'enc_pro','enc_nice_work','enc_quick','enc_smart','enc_bingo'];
// Hand-picked Q indices (1..100) where an encouragement fires — ~30/100.
const ENC_QIDS = new Set([3,7,11,14,17,22,26,29,33,37,42,46,49,53,58,62,65,69,73,77,82,85,88,92,95,99]);

// Milestone fires at specific Qs — plays during sweep into next level/segment.
const MS_AT_QID = {
  20: 'ms_warming', 40: 'ms_flying', 50: 'ms_halfway',
  60: 'ms_unstoppable', 80: 'ms_stretch', 90: 'ms_almost', 100: 'ms_champion',
};

for (const tm of QTIMINGS) {
  const qid = tm.id.toLowerCase();
  const qNum = parseInt(qid.slice(1), 10);
  voEvents.push({ t: tm.voQStart, key: 'q_' + qid });
  voEvents.push({ t: tm.voAStart, key: 'a_' + qid });
  // Encouragement ~0.45s after the answer VO starts.
  if (ENC_QIDS.has(qNum)) {
    const aDur = VO_DUR['a_' + qid] || 0.7;
    voEvents.push({ t: tm.voAStart + aDur + 0.35, key: ENC_POOL[qNum % ENC_POOL.length] });
  }
  // Milestone ~0.25s before sweep starts — bridges into the next level/segment.
  if (MS_AT_QID[qNum] && tm.sweepStart !== null) {
    voEvents.push({ t: Math.max(tm.voAStart + (VO_DUR['a_' + qid] || 0.7) + 0.05, tm.sweepStart - 0.85), key: MS_AT_QID[qNum] });
  }
}

const voPlayed = new Set();

function maybePlayVo(t) {
  for (const ev of voEvents) {
    const uid = ev.key + '@' + ev.t.toFixed(3);
    if (t >= ev.t && !voPlayed.has(uid)) {
      voPlayed.add(uid);
      const buf = audioBufs[ev.key];
      if (buf) {
        const src = audioCtx.createBufferSource();
        src.buffer = buf;
        const gain = audioCtx.createGain();
        gain.gain.value = 1.2;
        src.connect(gain);
        gain.connect(audioCtx.destination);
        src.start();
        // Duck the BGM by ~6 dB for the duration of this VO clip.
        duckBgm(buf.duration);
        voNodes[uid] = src;
      }
    }
  }
}

// ══════════════════════════════════════════════════════════════
// PLAYBACK STATE
// ══════════════════════════════════════════════════════════════
let tCurrent = 0;
let playing  = false;
let lastRaf  = null;

// ══════════════════════════════════════════════════════════════
// HELPERS
// ══════════════════════════════════════════════════════════════
function lerp(a, b, t) { return a + (b - a) * t; }
function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

// EP005 imperative-animation helpers (replaces 9 CSS @keyframes for seek-frame).
// See EP005_Brands_Quiz/IMPERATIVE_ANIMATION_PLAN.md for the full design.
function phaseAt(t, period) { return ((t % period) + period) % period / period; }
// Sinusoidal 0→1→0 oscillation (matches CSS ease-in-out triangle for ambient loops).
function pulseAt(t, period) { return (1 - Math.cos(2 * Math.PI * phaseAt(t, period))) / 2; }
// Linearly interpolate values across multiple keyframe stops.
// stops = [[0,{prop:val}], [0.55,{...}], [1,{...}]] — keys must match across stops.
function interpStops(progress, stops) {
  for (let i = 0; i < stops.length - 1; i++) {
    const p1 = stops[i][0], p2 = stops[i+1][0];
    if (progress >= p1 && progress <= p2) {
      const localT = p2 === p1 ? 0 : (progress - p1) / (p2 - p1);
      const v1 = stops[i][1], v2 = stops[i+1][1], out = {};
      for (const k of Object.keys(v1)) out[k] = lerp(v1[k], v2[k], localT);
      return out;
    }
  }
  return stops[stops.length - 1][1];
}

function cubicBezier(x1, y1, x2, y2) {
  function A(a1,a2){return 1-3*a2+3*a1;}
  function B(a1,a2){return 3*a2-6*a1;}
  function C(a1)   {return 3*a1;}
  function calcB(t,a1,a2){return((A(a1,a2)*t+B(a1,a2))*t+C(a1))*t;}
  function slopeB(t,a1,a2){return 3*A(a1,a2)*t*t+2*B(a1,a2)*t+C(a1);}
  function getTforX(x){
    let t=x;
    for(let i=0;i<8;i++){const s=slopeB(t,x1,x2);if(!s)break;t-=(calcB(t,x1,x2)-x)/s;}
    return t;
  }
  return function(t){
    if(t<=0)return 0; if(t>=1)return 1;
    return calcB(getTforX(t),y1,y2);
  };
}
const springEase = cubicBezier(0.34, 1.56, 0.64, 1);
const sweepEase  = cubicBezier(0.42, 0, 0.58, 1);
const exitEase   = cubicBezier(0.55, 0, 1, 0.45);
const easeEase   = cubicBezier(0.25, 0.1, 0.25, 1);

function parseQtext(raw) {
  return raw
    .replace(/\\*(.*?)\\*/g, '<em>$1</em>')
    .replace(/~(.*?)~/g,     '<span class="hl2">$1</span>');
}

function setFontSize(el, text) {
  const len = text.length;
  el.style.fontSize = len > 58 ? '14px' : len > 48 ? '16px' : len > 38 ? '18px' : '';
}

function activeSceneAt(t) {
  return SCENES.find(scene => t >= scene.startSec && t < scene.endSec) || null;
}

function renderScene(scene, t) {
  const overlay = $id('scene-overlay');
  if (!scene) {
    overlay.style.display = 'none';
    return false;
  }

  overlay.style.display = 'block';
  const data = scene.data || {};
  const local = t - scene.startSec;
  const duration = Math.max(scene.endSec - scene.startSec, 0.01);
  const progress = clamp(local / duration, 0, 1);
  const enter = springEase(clamp(local / 0.65, 0, 1));
  const exit = clamp((scene.endSec - t) / 0.5, 0, 1);
  const visibility = Math.min(enter, exit);

  const content = $id('scene-content');
  content.style.opacity = String(visibility);
  content.style.transform =
    \`translateY(\${lerp(18, 0, enter)}px) scale(\${lerp(.94, 1, enter)})\`;

  let eyebrow = data.eyebrow || data.name || '';
  let title = data.title || '';
  let subtitle = data.subtitle || '';
  let range = data.range || '';
  let showCta = scene.type === 'outro';

  // Match EP002's rendered-scene sequence while remaining one self-contained HTML.
  if (scene.type === 'intro') {
    if (local < 4.15) {
      eyebrow = data.eyebrow || 'SMART SIDE PRESENTS';
    } else if (local < 8.05) {
      eyebrow = 'BEFORE WE BEGIN';
      title = 'SUBSCRIBE TO SMART SIDE';
      subtitle = 'New visual quizzes, mysteries, and extraordinary facts.';
      range = '';
      showCta = true;
    } else {
      eyebrow = 'LEVEL 1';
      title = data.level_name || 'WONDER SEEKER';
      subtitle = 'Start with Earth\\'s famous extremes.';
      range = data.level_range || 'Questions 1-20';
    }
  } else if (scene.type === 'outro' && local < 3.15) {
    eyebrow = 'CHALLENGE COMPLETE';
    title = 'GREAT JOB!';
    subtitle = 'You reached the end of all 70 questions.';
    range = '';
    showCta = false;
  }

  $id('scene-eyebrow').textContent = eyebrow;
  $id('scene-title').textContent = title;
  $id('scene-subtitle').textContent = subtitle;
  $id('scene-range').textContent = range;
  $id('scene-range').style.display = range ? 'block' : 'none';
  $id('scene-rule').style.background = data.color || '${TH.accent}';
  $id('scene-rule').style.boxShadow =
    \`0 0 18px \${data.color || '${TH.accent}'}\`;

  const scores = $id('scene-scores');
  scores.innerHTML = '';
  if (scene.type === 'outro' && Array.isArray(data.score_bands)) {
    scores.style.display = 'grid';
    for (const band of data.score_bands) {
      const item = document.createElement('div');
      item.className = 'scene-score';
      item.textContent = band;
      scores.appendChild(item);
    }
  } else {
    scores.style.display = 'none';
  }
  $id('scene-cta').style.display = showCta ? 'block' : 'none';
  $id('scene-progress-fill').style.width = (progress * 100).toFixed(2) + '%';

  if (scene.type === 'intro') {
    $id('scene-title').style.fontSize = '37px';
  } else if (scene.type === 'outro') {
    $id('scene-title').style.fontSize = '34px';
  } else {
    $id('scene-title').style.fontSize = '42px';
  }
  $id('hud-label').textContent =
    scene.type === 'level' ? (data.name || 'Level') :
    scene.type === 'outro' ? 'Outro' : 'Intro';
  return true;
}

// ══════════════════════════════════════════════════════════════
// IMPERATIVE ANIMATIONS (record-mode only)
// Replaces 9 CSS @keyframes so seek-frame capture is deterministic from t.
// Disable point: \`html.record-mode\` CSS rules turn off the originals.
// See EP005_Brands_Quiz/IMPERATIVE_ANIMATION_PLAN.md.
// ══════════════════════════════════════════════════════════════
function _applyImperativeAnims(t, tm, q) {
  if (!document.documentElement.classList.contains('record-mode')) return;

  const imgPanel  = $id('img-panel');
  const brandFlash = $id('brand-flash');
  const brandText  = $id('brand-text');
  const brandFill  = $id('brand-fill');
  const qnumEl     = $id('qnum');
  const bulbBadge  = document.querySelector('#logo-badge img');

  // ── Ambient infinite oscillations ──────────────────────────
  // kw-pulse on every <em> (filter:brightness 1 ↔ 1.22, 1.6s ease-in-out)
  const kwBright = lerp(1.0, 1.22, pulseAt(t, 1.6));
  document.querySelectorAll('#qtxt em, #brand-text em').forEach(e => {
    e.style.filter = 'brightness(' + kwBright + ')';
  });

  // star-pulse on #qnum (scale 1 ↔ 1.18, 1.6s)
  if (qnumEl) qnumEl.style.scale = String(lerp(1.0, 1.18, pulseAt(t, 1.6)));

  // brand-rock on #img-panel (rotate -1.5 ↔ +1.5, 2.6s)
  if (imgPanel) {
    const rockDeg = lerp(-1.5, 1.5, pulseAt(t, 2.6));
    imgPanel.style.rotate = rockDeg + 'deg';

    // brand-glow on #img-panel (box-shadow pulse, 1.8s)
    const gp = pulseAt(t, 1.8);
    imgPanel.style.boxShadow =
      '3px ' + lerp(5, 8, gp) + 'px ' + lerp(22, 38, gp) + 'px rgba(0,0,0,.55), '
      + '0 0 ' + lerp(0, 36, gp) + 'px rgba(251,191,36,' + lerp(0, 0.75, gp) + ')';
  }

  // bulb-pulse on #logo-badge img (scale 1 ↔ 1.18, 1.6s)
  if (bulbBadge) bulbBadge.style.scale = String(lerp(1.0, 1.18, pulseAt(t, 1.6)));

  // bulb-wiggle (on #brand-fill::after) — controlled via CSS variables since
  // pseudo-elements can't take inline style. The .record-mode CSS rules below
  // make the pseudo's transform use var(--bw-r) and var(--bw-s).
  if (brandFill) {
    const bwp = pulseAt(t, 0.7);
    brandFill.style.setProperty('--bw-r', lerp(-1.7, 1.7, bwp) + 'deg');
    brandFill.style.setProperty('--bw-s', String(lerp(1.0, 1.010, bwp)));
  }

  // ── One-shot: brand-pop-in on #img-panel ───────────────────
  // Fires per Q at contentSwapAt (Q1) or contentSwapAt + SWEEP_SETTLE (Q2+).
  // 0.65s, easing cubic-bezier(.34,1.56,.64,1) = springEase.
  if (imgPanel) {
    const popStart = tm.idx === 0 ? tm.contentSwapAt : tm.contentSwapAt + SWEEP_SETTLE;
    const popP = clamp((t - popStart) / 0.65, 0, 1);
    const popEased = springEase(popP);
    const pop = interpStops(popEased, [
      [0,    { sc: 0.35, op: 0 }],
      [0.55, { sc: 1.15, op: 1 }],
      [0.78, { sc: 0.96, op: 1 }],
      [1,    { sc: 1.00, op: 1 }],
    ]);
    imgPanel.style.scale   = String(pop.sc);
    imgPanel.style.opacity = String(pop.op);
  }

  // ── One-shot: brand-flash on #brand-flash (0.85s ease-out at revealAt) ─
  if (brandFlash) {
    const fp = clamp((t - tm.revealAt) / 0.85, 0, 1);
    const fpEased = easeEase(fp);                       // close to ease-out
    if (fp >= 1) {
      brandFlash.style.opacity = '0';
    } else {
      const fl = interpStops(fpEased, [
        [0,    { op: 0, sc: 0.45 }],
        [0.35, { op: 1, sc: 1.15 }],
        [1,    { op: 0, sc: 1.55 }],
      ]);
      brandFlash.style.opacity = String(fl.op);
      brandFlash.style.transform = 'translate(-50%,-50%) scale(' + fl.sc + ')';
    }
  }

  // ── One-shot: brand-text-pulse on #brand-text (0.7s springEase at revealAt) ─
  if (brandText) {
    const tp = clamp((t - tm.revealAt) / 0.7, 0, 1);
    const tpEased = springEase(tp);
    if (tp >= 1) {
      brandText.style.transform = 'translate(0,-50%) scale(1)';
      brandText.style.opacity = '1';
    } else if (tp > 0) {
      const tx = interpStops(tpEased, [
        [0,    { sc: 0.55, op: 0 }],
        [0.35, { sc: 1.18, op: 1 }],
        [0.65, { sc: 0.96, op: 1 }],
        [1,    { sc: 1.00, op: 1 }],
      ]);
      brandText.style.transform = 'translate(0,-50%) scale(' + tx.sc + ')';
      brandText.style.opacity = String(tx.op);
    }
  }
}

// ══════════════════════════════════════════════════════════════
// SEEK
// ══════════════════════════════════════════════════════════════
function seekTotalSec(t) {
  if (renderScene(activeSceneAt(t), t)) return;

  let activeIdx = 0;
  for (let i = QTIMINGS.length - 1; i >= 0; i--) {
    if (t >= QTIMINGS[i].contentSwapAt) { activeIdx = i; break; }
  }

  const tm = QTIMINGS[activeIdx];
  const q  = QUESTIONS[activeIdx];

  $id('qnum').textContent   = String(activeIdx + 1);
  $id('qtxt').innerHTML     = '<span>' + parseQtext(q.qtext) + '</span>';
  setFontSize($id('qtxt'), q.qtext);
  $id('txtA').textContent   = q.a;
  $id('txtB').textContent   = q.b;
  $id('txtC').textContent   = q.c;
  $id('ep-pos').textContent = String(activeIdx + 1);
  const diffBadge = $id('diff-badge');
  const DIFF_LABEL = {Easy:'Easy', Medium:'Medium', Difficult:'Tough', Hard:'Hard'};
  diffBadge.textContent = DIFF_LABEL[q.diff] || q.diff;
  const diffKey = q.diff.toLowerCase().split(' ').join('-');
  diffBadge.className   = 'diff-' + diffKey;
  // Flags theme: highlight the matching tier in the left-side tier list,
  // and stage the answer-pill text (revealed later in the timer logic).
  const tierList = $id('tier-list');
  if (tierList) {
    for (const el of tierList.querySelectorAll('.tier')) {
      el.classList.toggle('on', el.dataset.tier === q.diff);
    }
  }
  const ansText = $id('ans-text');
  if (ansText) ansText.textContent = q[q.correct.toLowerCase()] || q.answer || q.country || '';
  const ansPill = $id('answer-pill');
  if (ansPill) ansPill.classList.remove('on');
  const brandStrip = $id('brand-strip');
  const brandText = $id('brand-text');
  const brandFill = $id('brand-fill');
  if (brandText) brandText.textContent = q[q.correct.toLowerCase()] || q.answer || q.country || '';
  if (brandStrip) brandStrip.classList.remove('revealed');
  if (brandStrip) brandStrip.style.opacity = '0';
  if (brandFill) brandFill.style.width = '0%';
  // Reset icon-shrink at the start of every frame; the reveal branch re-applies.
  const _wrapReset = $id('img-wrap');
  if (_wrapReset) _wrapReset.classList.remove('shrunk');
  // Pop-in animation on FIRST entry of a new question. Use dataset.qid as a guard
  // so the animation doesn't restart on every rAF tick.
  if (_wrapReset && _wrapReset.dataset.popQid !== q.id) {
    _wrapReset.dataset.popQid = q.id;
    _wrapReset.classList.remove('pop-in');
    void _wrapReset.offsetWidth;        // force reflow so animation re-fires
    _wrapReset.classList.add('pop-in');
  }
  // BRANDS: rotate BG video every 20 questions (5 levels of 20 → 100 total).
  // Stage toggles .level-N class (drives color fallback); level BG video src
  // swaps when the level changes (only — not every frame).
  const _stageEl = $id('stage');
  if (_stageEl) {
    const lvl = Math.min(5, Math.floor(activeIdx / 20) + 1);
    for (let n = 1; n <= 5; n++) _stageEl.classList.remove('level-' + n);
    _stageEl.classList.add('level-' + lvl);
    const _bg = $id('bg-vid-level');
    if (_bg && _bg.dataset.lvl !== String(lvl) && LEVEL_BG_SRCS[lvl]) {
      _bg.dataset.lvl = String(lvl);
      _bg.src = LEVEL_BG_SRCS[lvl];
      _bg.play().catch(() => {});
      // Hide the original full-quiz bg-vid so only the level one is visible.
      const _origBg = $id('bg-vid');
      if (_origBg) _origBg.style.display = 'none';
    }
  }
  // (Reveal celebration effect dropped — ship clean.)
  const imgPanelEl = $id('img-panel');
  imgPanelEl.classList.remove('reveal-pop');
  imgPanelEl.classList.remove('tier-easy','tier-medium','tier-difficult','tier-hard','tier-final-boss');
  imgPanelEl.classList.add('tier-' + diffKey);
  imgPanelEl.style.setProperty('--blur-progress', '1');
  // Per-question panel sizing — flag's natural aspect within a 380×180 box.
  // Centered horizontally; top anchored at y=70. Smaller max height than
  // before so the fox bar below has breathing room from the flag's bottom edge.
  if (NATIVE_ASPECT && q.imgW && q.imgH) {
    const wrapEl = $id('img-wrap');
    const isBrands = ${THEME_KEY === 'brands' ? 'true' : 'false'};
    const isEF = ${IS_EASYFOODS ? 'true' : 'false'};
    const MAX_W = isBrands ? 380 : isEF ? 470 : 380;
    const MAX_H = isBrands ? 210 : isEF ? 208 : 180;
    const r = q.imgW / q.imgH;
    let w, h;
    if (r > MAX_W / MAX_H) { w = MAX_W; h = Math.round(MAX_W / r); }
    else                   { h = MAX_H; w = Math.round(MAX_H * r); }
    wrapEl.style.width  = w + 'px';
    wrapEl.style.height = h + 'px';
    wrapEl.style.left   = Math.round((640 - w) / 2) + 'px';
    if (isBrands) {
      // Title at top:2-40, progress bar top ~308. Image floor at 50 (~10px below title).
      // Mid-point: (50 + 308)/2 = 179. top = 179 - h/2, clamped to >= 50.
      wrapEl.style.top = Math.max(50, Math.round(179 - h / 2)) + 'px';
    } else if (isEF) {
      wrapEl.style.top = '48px';
    } else {
      wrapEl.style.top = '70px';
    }
  }
  const qImg = $id('q-img');
  qImg.src = Q_IMGS[q.id] || '';
  qImg.style.display = Q_IMGS[q.id] ? 'block' : 'none';

  const qImg2 = $id('q-img2');
  if (qImg2) {
    qImg2.src = q.img2B64 || '';
    qImg2.style.display = q.img2B64 ? 'block' : 'none';
  }

  const imgPanel = $id('img-panel');
  // Per-question swap: clue → answer crossfade (no blur)
  const isPerQSwap = SWAP_QS_SET.has(q.id);
  if (SWAP_IMG && isPerQSwap) {
    // Swap question: crossfade at reveal, no blur applied
    if (t >= tm.revealAt) imgPanel.classList.add('swapped');
    else imgPanel.classList.remove('swapped');
    imgPanel.classList.remove('blurred');
  } else if (SWAP_IMG && SWAP_QS_SET.size === 0) {
    // Theme-wide swap (EP01 science style)
    if (t >= tm.revealAt) imgPanel.classList.add('swapped');
    else imgPanel.classList.remove('swapped');
  } else if (BLUR_REVEAL) {
    const curQ  = QUESTIONS[tm.idx] || {};
    const tier  = (curQ.diff || 'Easy').toLowerCase();
    const isHardTier = (tier === 'difficult' || tier === 'hard' || tier === 'final-boss');
    const shouldBlur = isHardTier || !!curQ.clueBlur;
    if (t < tm.revealAt && shouldBlur) {
      imgPanel.classList.add('blurred');
      if (isHardTier) {
        const elapsed = t - tm.cardStart;
        const timerSec = curQ.timer || 8;
        let progress;
        if (BLUR_MODE === 'halfClear') {
          progress = Math.max(0, 1 - (elapsed * 2) / timerSec);
        } else {
          const steps = Math.floor(Math.max(0, elapsed) / 3);
          progress = Math.max(0, 1 - steps * 0.30);
        }
        imgPanel.style.setProperty('--blur-progress', progress.toFixed(2));
      } else {
        imgPanel.style.setProperty('--blur-progress', '1');
      }
    } else {
      imgPanel.classList.remove('blurred');
    }
  } else {
    imgPanel.classList.remove('blurred');
  }

  const dropStart  = tm.idx === 0 ? tm.contentSwapAt : tm.contentSwapAt + SWEEP_SETTLE;
  const floatStart = dropStart + CARD_VO_OFFSET;
  const revealed   = t >= tm.revealAt;
  // At reveal, switch the bottom strip to the revealed state.
  const ansPillR = $id('answer-pill');
  if (ansPillR) ansPillR.classList.toggle('on', revealed);
  const progWrapR = $id('prog-wrap');
  if (progWrapR) progWrapR.classList.toggle('hide-for-reveal', revealed);
${IS_EASYFOODS ? `
  // ── EP027: cycle bg video per section + reveal shrink-up of the image ──
  { const _bgs = ${JSON.stringify(EF_BG_SRCS)};
    const _bgv = $id('bg-vid');
    if (_bgv && _bgs.length) {
      const _want = _bgs[Math.floor(tm.idx / 10) % _bgs.length];
      if (_bgv.getAttribute('data-cur') !== _want) {
        _bgv.setAttribute('data-cur', _want); _bgv.src = _want;
        if (playing) _bgv.play().catch(()=>{});
      }
    }
    // Reveal: shrink + lift the photo so the food name (in #brand-strip below)
    // has clean room — matches EP05 brands' .shrunk treatment (~20% smaller, up).
    const _ip = $id('img-panel');
    if (_ip && revealed) {
      const _rp = Math.min(1, (t - tm.revealAt) / 0.4), _e = 1 - Math.pow(1 - _rp, 3);
      _ip.style.transform = 'translateY(' + (-20 * _e) + 'px) scale(' + (1 - 0.20 * _e) + ')';
      _ip.style.transformOrigin = 'center center';
    }
  }
` : ''}

  const inExitSweep = tm.sweepStart !== null
    && t >= tm.sweepStart
    && t < tm.sweepStart + SWEEP_COVER + SWEEP_HOLD;

  if (inExitSweep) {
    const elapsed = t - tm.sweepStart;
    const exitX   = tm.sweepEnterDir * 750;

    { const p = exitEase(clamp(elapsed / 0.300, 0, 1));
      $id('hdr').style.opacity   = String(lerp(1, 0, p));
      $id('hdr').style.transform = \`translateX(\${lerp(0, exitX, p)}px)\`; }

    { const e2 = elapsed - 0.055; const fromX = revealed ? 12 : 0;
      if (e2 >= 0) {
        const p = exitEase(clamp(e2 / 0.320, 0, 1));
        $id('img-panel').style.opacity   = String(lerp(1, 0, p));
        $id('img-panel').style.transform = \`translateX(\${lerp(fromX, exitX, p)}px)\`;
      } else {
        $id('img-panel').style.opacity   = '1';
        $id('img-panel').style.transform = \`translateX(\${fromX}px)\`;
      } }

    const wrongOpts = ['A','B','C'].filter(l => l !== q.correct);
    wrongOpts.forEach((lbl, wi) => {
      const e2 = elapsed - wi * 0.025; const el = $id('opt' + lbl);
      el.style.filter = revealed ? 'grayscale(.7)' : '';
      if (e2 >= 0) {
        const p  = exitEase(clamp(e2 / 0.260, 0, 1));
        const op = revealed ? 0.28 : 1;
        el.style.opacity   = String(lerp(op, 0, p));
        el.style.transform = \`scale(0.96) translateX(\${lerp(0, exitX, p)}px)\`;
      } else {
        el.style.opacity   = revealed ? '0.28' : '1';
        el.style.transform = revealed ? 'scale(0.96)' : 'translateY(0)';
        el.style.boxShadow = '';
        $id('lbl' + lbl).style.background = '';
        $id('lbl' + lbl).style.boxShadow  = '';
        $id('lbl' + lbl).style.transform  = '';
      }
    });

    { const e2 = elapsed - 0.035; const fromX = revealed ? -36 : 0;
      const cEl = $id('opt' + q.correct); const cLbl = $id('lbl' + q.correct);
      if (e2 >= 0) {
        const p = exitEase(clamp(e2 / 0.300, 0, 1));
        cEl.style.opacity   = String(lerp(1, 0, p));
        cEl.style.transform = \`translateX(\${lerp(fromX, exitX, p)}px)\`;
        cEl.style.boxShadow = ''; cLbl.style.background = ''; cLbl.style.boxShadow = ''; cLbl.style.transform = '';
      } else {
        cEl.style.opacity   = '1'; cEl.style.filter = '';
        cEl.style.transform = \`translateX(\${fromX}px)\`;
        if (revealed) {
          cEl.style.boxShadow  = '0 0 0 2.5px #22c55e,4px 4px 16px rgba(0,0,0,.45)';
          cLbl.style.background = '#22c55e';
          cLbl.style.boxShadow  = '0 0 0 4px rgba(34,197,94,.55),0 0 18px rgba(34,197,94,.5)';
          cLbl.style.transform  = 'scale(1)';
        } else {
          cEl.style.boxShadow = ''; cLbl.style.background = ''; cLbl.style.boxShadow = ''; cLbl.style.transform = '';
        }
      } }

    $id('qnum').style.opacity    = '1';
    $id('qnum').style.transform  = 'scale(1)';
    $id('hdr-icon').style.opacity   = '1';
    $id('hdr-icon').style.transform = 'scale(1)';
    $id('qtxt').style.opacity = '1';
    $id('prog-wrap').style.opacity = '0';
    // Brands: keep the strip hidden but still in revealed state so the navy pill
    // doesn't re-flash during the sweep transition.
    if (brandStrip) {
      brandStrip.style.opacity = '0';
      if (t >= tm.revealAt) brandStrip.classList.add('revealed');
    }

  } else if (!revealed) {
    ['A','B','C'].forEach(l => {
      const el = $id('opt' + l), lbl = $id('lbl' + l);
      el.style.opacity = ''; el.style.filter = ''; el.style.boxShadow = '';
      lbl.style.background = ''; lbl.style.boxShadow = ''; lbl.style.transform = '';
    });
    $id('img-panel').style.opacity = '';

    { const p = springEase(clamp((t - dropStart) / 0.300, 0, 1));
      $id('hdr').style.opacity   = '';
      $id('hdr').style.transform = \`translateY(\${lerp(-180, 0, p)}px)\`; }
    { const p = springEase(clamp((t - dropStart - 0.045) / 0.300, 0, 1));
      // Brands + EasyFoods: kill the legacy translateY slide-in. Force transform
      // to none so the CSS .pop-in scale animation alone drives the entrance.
      if (${(THEME_KEY === 'brands' || IS_EASYFOODS) ? 'false' : 'true'}) {
        $id('img-panel').style.transform = \`translateY(\${lerp(-180, 0, p)}px)\`;
      } else {
        $id('img-panel').style.transform = 'none';
      } }
    [0.090, 0.135, 0.180].forEach((d, i) => {
      const p = springEase(clamp((t - dropStart - d) / 0.300, 0, 1));
      $id('opt' + ['A','B','C'][i]).style.transform = \`translateY(\${lerp(-180, 0, p)}px)\`;
    });
    { const p  = springEase(clamp((t - dropStart - 0.150) / 0.220, 0, 1));
      const op = clamp((t - dropStart - 0.150) / 0.180, 0, 1);
      $id('qnum').style.transform = \`scale(\${lerp(0.4, 1, p)})\`;
      $id('qnum').style.opacity   = String(op); }
    { const p  = springEase(clamp((t - dropStart - 0.190) / 0.250, 0, 1));
      const op = clamp((t - dropStart - 0.190) / 0.200, 0, 1);
      $id('hdr-icon').style.transform = \`scale(\${lerp(0.4, 1, p)})\`;
      $id('hdr-icon').style.opacity   = String(op); }
    { const p = easeEase(clamp((t - dropStart - 0.150) / 0.280, 0, 1));
      $id('qtxt').style.opacity = String(p); }

    if (t >= floatStart) {
      const elapsed = t - floatStart;
      const FLOAT_CFG = [
        {id:'hdr',       dur:4.000, ampY:1, ampX:0},
        {id:'img-panel', dur:2.600, ampY:5, ampX:4},
        {id:'optA',      dur:3.000, ampY:5, ampX:0},
        {id:'optB',      dur:3.000, ampY:5, ampX:0},
        {id:'optC',      dur:3.000, ampY:5, ampX:0},
      ];
      for (const {id, dur, ampY, ampX} of FLOAT_CFG) {
        const factor = Math.sin(((elapsed % dur) / dur) * Math.PI);
        $id(id).style.transform = ampX > 0
          ? \`translate(\${ampX * factor}px, \${-ampY * factor}px)\`
          : \`translateY(\${-ampY * factor}px)\`;
      }
    }

    const timerBarStart = tm.idx === 0 ? tm.cardStart + 0.500 : tm.cardStart;
    const timerSec = q.timer || 8;
    const progWrap = $id('prog-wrap');
    const progFill = $id('prog-fill');
    const foxCountdown = $id('fox-countdown');
    const ansFill = $id('ans-fill');
    if (t >= timerBarStart && t < tm.revealAt) {
      progWrap.style.opacity = '1';
      if (brandStrip) brandStrip.style.opacity = '1';
      const pct = 100 - clamp((t - timerBarStart) / timerSec, 0, 1) * 100;
      // Drive the strip's inner fill bar via scaleX
      if (ansFill) ansFill.style.transform = 'scaleX(' + (pct / 100).toFixed(4) + ')';
      if (foxCountdown) {
        const timerKey = String(tm.idx) + ':' + timerBarStart.toFixed(3);
        if (foxCountdown.dataset.timerKey !== timerKey) {
          // New question: reset to start, set playback rate so the bar's
          // ~10s animation drains in exactly timerSec seconds.
          foxCountdown.dataset.timerKey = timerKey;
          foxCountdown.currentTime = 0;
          foxCountdown.playbackRate = 9.95 / timerSec;
        }
        // Hard sync only when scrubbing/seeking (e.g. user manually advanced
        // the timeline). Threshold lifted so normal playback stays smooth.
        const expectedTime = clamp((t - timerBarStart) / timerSec, 0, 1) * 9.95;
        if (Math.abs(foxCountdown.currentTime - expectedTime) > 1.5) {
          foxCountdown.currentTime = expectedTime;
        }
        if (playing) foxCountdown.play().catch(()=>{});
        else foxCountdown.pause();
      } else if (progFill) {
        progFill.style.width      = pct + '%';
        progFill.style.background = pct > 50 ? '#22c55e' : pct > 25 ? '#fbbf24' : '#ef4444';
      }
      if (brandFill) {
        brandFill.style.width = pct + '%';
        brandFill.style.backgroundColor = pct > 50 ? '#22c55e' : pct > 25 ? '#fbbf24' : '#ef4444';
      }
    } else {
      progWrap.style.opacity = '0';
      if (foxCountdown) foxCountdown.pause();
      if (t >= tm.revealAt) {
        if (brandStrip) {
          brandStrip.style.opacity = '1';
          brandStrip.classList.add('revealed');
        }
      } else {
        if (brandStrip) {
          brandStrip.style.opacity = '0';
          brandStrip.classList.remove('revealed');
        }
      }
      if (brandFill) brandFill.style.width = '0%';
    }

  } else {
    $id('hdr').style.opacity   = '';
    $id('hdr').style.transform = 'translateY(0)';
    $id('qnum').style.opacity    = '1'; $id('qnum').style.transform  = 'scale(1)';
    $id('hdr-icon').style.opacity   = '1'; $id('hdr-icon').style.transform = 'scale(1)';
    $id('qtxt').style.opacity = '1';
    $id('img-panel').style.opacity   = '';
    // Brands: let the .shrunk CSS rule on parent wrap drive transform via scale.
    // EasyFoods: the EP027 reveal block above already drives a JS shrink (works in
    // live + record), so leave its transform untouched here.
    // Other themes: keep the legacy translateX nudge.
    ${IS_EASYFOODS ? '' : `$id('img-panel').style.transform = ${THEME_KEY === 'brands' ? "'scale(.78) translateY(-22px)'" : "'translateX(12px)'"};`}

    const wrongOpts2 = ['A','B','C'].filter(l => l !== q.correct);
    wrongOpts2.forEach(l => {
      const el = $id('opt' + l), lbl = $id('lbl' + l);
      el.style.opacity = '0.28'; el.style.filter = 'grayscale(.7)'; el.style.transform = 'scale(.96)';
      el.style.boxShadow = ''; lbl.style.background = ''; lbl.style.boxShadow = ''; lbl.style.transform = '';
    });

    const cEl  = $id('opt' + q.correct);
    const cLbl = $id('lbl' + q.correct);
    cEl.style.opacity   = ''; cEl.style.filter = '';
    cEl.style.transform = 'translateX(-36px)';
    cEl.style.boxShadow = '0 0 0 2.5px #22c55e,4px 4px 16px rgba(0,0,0,.45)';
    cLbl.style.background = '#22c55e';
    cLbl.style.boxShadow  = '0 0 0 4px rgba(34,197,94,.55),0 0 18px rgba(34,197,94,.5)';

    const pp = clamp((t - tm.revealAt) / 0.460, 0, 1);
    let sc;
    if      (pp <= 0.35) sc = lerp(1,    1.22, pp / 0.35);
    else if (pp <= 0.65) sc = lerp(1.22, 0.93, (pp - 0.35) / 0.30);
    else                 sc = lerp(0.93, 1.00, (pp - 0.65) / 0.35);
    cLbl.style.transform = \`scale(\${sc.toFixed(4)})\`;
    $id('prog-wrap').style.opacity = '0';

    // Brands theme: in reveal phase, show the answer strip with brand name.
    if (brandStrip) {
      brandStrip.style.opacity = '1';
      brandStrip.classList.add('revealed');
    }
    if (brandFill) brandFill.style.width = '0%';
    // Shrink the icon panel and let the answer text occupy the freed slot below.
    const _wrap = $id('img-wrap');
    if (_wrap) _wrap.classList.add('shrunk');
    // Trigger confetti burst once at the reveal moment (within first 0.15s of revealAt).
    if (Math.abs(t - tm.revealAt) < 0.15) {
      const ip = $id('img-panel');
      if (ip && !ip.classList.contains('reveal-pop')) ip.classList.add('reveal-pop');
    }
  }

  { const badgeStart = floatStart + 0.200;
    if (t >= badgeStart) {
      const factor = Math.sin(((t - badgeStart) % 3.800) / 3.800 * Math.PI);
      $id('logo-badge').style.transform = \`translateY(\${-3 * factor}px)\`;
    } else {
      $id('logo-badge').style.transform = 'translateY(0)';
    } }

  const sweepEl = $id('sweep');
  let sweepTx, sweepFound = false;
  for (const stm of QTIMINGS) {
    if (stm.sweepStart === null) continue;
    const ss = stm.sweepStart;
    const sc2 = ss + SWEEP_COVER;
    const sh = sc2 + SWEEP_HOLD + SWEEP_SETTLE;
    const sr = sh + SWEEP_REVEAL;
    const enterFrom = stm.sweepEnterDir  * 110;
    const exitTo    = stm.sweepRevealDir * 110;
    if (t >= ss && t < sr + 0.05) {
      sweepFound = true;
      if (t < sc2) {
        const p = sweepEase(clamp((t - ss) / SWEEP_COVER, 0, 1));
        sweepTx = lerp(enterFrom, 0, p) + '%';
      } else if (t < sh) {
        sweepTx = '0%';
      } else if (t < sr) {
        const p = sweepEase(clamp((t - sh) / SWEEP_REVEAL, 0, 1));
        sweepTx = lerp(0, exitTo, p) + '%';
      } else {
        sweepTx = exitTo + '%';
      }
      break;
    }
  }
  if (!sweepFound) sweepTx = (tm.sweepEnterDir * 110) + '%';
  sweepEl.style.transform = \`translateX(\${sweepTx})\`;

  // Imperative animations (record-mode only): replaces 9 CSS @keyframes so
  // every frame's animation state is a deterministic function of t.
  _applyImperativeAnims(t, tm, q);

  let label;
  if (t < QTIMINGS[0].contentSwapAt)      label = 'Intro';
  else if (inExitSweep)                   label = 'Sweep exit';
  else if (!revealed && t < tm.voQStart)  label = 'Drop-in';
  else if (!revealed)                     label = 'Q' + q.id + ': Timer';
  else if (t < tm.voAStart)               label = 'Q' + q.id + ': Reveal';
  else if (tm.sweepStart !== null && t >= tm.sweepStart) label = 'Sweep →';
  else                                    label = 'Q' + q.id + ': Answer VO';
  $id('hud-label').textContent = label;
}

// ══════════════════════════════════════════════════════════════
// PLAYBACK LOOP
// ══════════════════════════════════════════════════════════════
function loop(now) {
  if (!playing) return;
  const dt = lastRaf !== null ? (now - lastRaf) / 1000 : 0;
  lastRaf = now;
  tCurrent += dt;
  if (tCurrent >= TOTAL) {
    tCurrent = 0;
    voPlayed.clear();
    sfxPlayed.clear();
    stopAllVo();
    stopBgm();
    startBgm();
  }
  seekTotalSec(tCurrent);
  maybePlayVo(tCurrent);
  maybeSfx(tCurrent);
  updateHUD();
  requestAnimationFrame(loop);
}

function updateHUD() {
  const pct = TOTAL > 0 ? (tCurrent / TOTAL) * 100 : 0;
  $id('scrub-fill').style.width = pct + '%';
  $id('hud-time').textContent   = tCurrent.toFixed(1) + 's';
  $id('playBtn').textContent    = playing ? '⏸' : '▶';
}

function seek(t) {
  const newT = clamp(t, 0, TOTAL);
  tCurrent = newT;
  stopAllVo();
  voPlayed.clear();
  sfxPlayed.clear();
  for (const ev of voEvents) { if (ev.t <= newT) voPlayed.add(ev.key + '@' + ev.t.toFixed(3)); }
  for (const ev of sfxEvents) { if (ev.t <= newT) sfxPlayed.add(ev.key + '@' + ev.t.toFixed(3)); }
  if (playing) { stopBgm(); startBgm(); }
  seekTotalSec(tCurrent);
  updateHUD();
}

function togglePlay() {
  playing = !playing;
  if (playing) {
    lastRaf = null;
    audioCtx.resume().then(() => startBgm());
    requestAnimationFrame(loop);
  } else {
    stopBgm();
  }
  updateHUD();
}

$id('scrub-outer').addEventListener('click', e => {
  const rect = $id('scrub-outer').getBoundingClientRect();
  seek((e.clientX - rect.left) / rect.width * TOTAL);
});

document.addEventListener('keydown', e => {
  if (e.target !== document.body && e.target.tagName !== 'BODY') return;
  if (e.key === ' ')          { e.preventDefault(); togglePlay(); }
  if (e.key === 'ArrowRight') { e.preventDefault(); seek(tCurrent + 5); }
  if (e.key === 'ArrowLeft')  { e.preventDefault(); seek(tCurrent - 5); }
});

$id('stage').addEventListener('click', () => {
  const moments = [];
  for (const scene of SCENES) {
    moments.push(scene.startSec, scene.endSec);
  }
  for (const tm of QTIMINGS) {
    moments.push(tm.contentSwapAt, tm.voQStart, tm.revealAt, tm.voAStart);
    if (tm.sweepStart !== null) moments.push(tm.sweepStart);
  }
  moments.push(TOTAL);
  const next = moments.filter(m => m > tCurrent + 0.05).sort((a,b) => a-b)[0];
  if (next !== undefined) seek(next);
});

// ══════════════════════════════════════════════════════════════
// INIT
// ══════════════════════════════════════════════════════════════
seekTotalSec(0);
updateHUD();

window.__seekTotalSec     = seekTotalSec;
window.__totalDurationSec = () => TOTAL;

// Kiosk / autoplay + click-anywhere fallback overlay.
// Modern browsers block <audio> autoplay until a user gesture, which leaves the
// quiz frozen on Q1 with no obvious way to start. We try autoplay first, and if
// the audio context is still suspended after a short delay, we show a centered
// "Click to start" overlay that:
//   - covers the stage so any click anywhere triggers playback
//   - disappears as soon as playback actually begins
(function kiosk() {
  // Render mode (set by scripts/render_quiz.cjs via addInitScript): skip the
  // autoplay rAF loop so the renderer can drive frames via __seekTotalSec
  // without our wall-clock loop() racing ahead and overwriting tCurrent.
  // The play button + scrub bar remain functional for manual viewing.
  if (window.__RECORD_MODE) return;
  const params = new URLSearchParams(location.search);
  const debug = params.get('debug') === '1';
  if (debug) return;
  const hud = document.getElementById('hud');
  if (hud) hud.style.display = 'none';

  let started = false;
  const start = () => {
    if (started) return;
    try { if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume(); } catch(_){}
    try { if (typeof playing !== 'undefined' && !playing) togglePlay(); } catch(_){}
    started = (typeof playing !== 'undefined' && playing);
    if (started && overlay) overlay.remove();
  };

  // Build a centered click-to-start overlay. Stays hidden until we know
  // autoplay failed (i.e., the audio context is still suspended after a beat).
  const overlay = document.createElement('div');
  overlay.id = 'tap-to-start';
  overlay.style.cssText = [
    'position:fixed','inset:0','z-index:99999',
    'display:flex','align-items:center','justify-content:center',
    'background:rgba(0,0,0,.55)','backdrop-filter:blur(3px)',
    'cursor:pointer','color:#fff','font-family:Nunito,sans-serif',
    'opacity:0','transition:opacity .3s ease','pointer-events:none',
  ].join(';');
  overlay.innerHTML = '<div style="text-align:center"><div style="font-size:96px;line-height:1;text-shadow:0 6px 30px rgba(251,191,36,.7)">▶</div><div style="margin-top:18px;font-size:28px;font-weight:900;letter-spacing:3px">CLICK TO START</div></div>';
  overlay.addEventListener('click', start);
  document.body.appendChild(overlay);

  // Try autoplay after 600ms.
  setTimeout(() => {
    start();
    // After another 300ms, if still not started, reveal the overlay.
    setTimeout(() => {
      if (!started) {
        overlay.style.opacity = '1';
        overlay.style.pointerEvents = 'auto';
      }
    }, 300);
  }, 600);

  // Also start on the first key/touch anywhere in the doc.
  ['pointerdown','keydown','touchstart'].forEach(ev =>
    document.addEventListener(ev, start, { passive:true })
  );
})();
</script>
</body>
</html>`;

// ─────────────────────────────────────────────────────────────
// Write output
// ─────────────────────────────────────────────────────────────
console.log(`[make-standalone] Writing ${OUT} …`);
fs.writeFileSync(OUT, html, 'utf8');
const size = (fs.statSync(OUT).size / 1024 / 1024).toFixed(2);
console.log(`[make-standalone] Done! ${OUT} (${size} MB)`);
