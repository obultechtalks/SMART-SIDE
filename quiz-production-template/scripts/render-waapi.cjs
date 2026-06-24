#!/usr/bin/env node
// EP027 — WAAPI-seek deterministic renderer (adapted from EP025's canonical path).
//
// Pattern (the current/best one — NOT the old EP005 seek-frame copy):
//   - Load the LOCKED episode HTML with window.__RECORD_MODE = true so the page's
//     own wall-clock rAF loop never runs (we drive every frame ourselves).
//   - Per frame: __seekTotalSec(t) drives the JS-parametric motion (layout,
//     reveal shrink, brand-strip fill, sizing) AND we phase-lock the CSS
//     @keyframes (star-pulse, ef-rock/ef-glow/ef-pop, bulb-wiggle, brand-text
//     pulse/flash) via the Web Animations API so NOTHING is crushed to 2 frames.
//   - One exact PNG per frame via CDP → zero held frames, sharp 4K text.
//
// AUDIO: this episode's BGM is mixed LATER in post, so this render bakes in only
// the foreground stem — VO (a_qN) + encouragement (enc_*) + milestones (ms_*) +
// SFX (tick/sweep/ding/bubble) at the HTML's own gains. NO BGM, NO loudnorm (the
// final mix is normalized in CapCut once BGM is under it).
//
// Usage:
//   node EP027_Easy_Foods_Quiz/scripts/render-waapi-ep027.cjs [--seconds 30] [--full]
//                                                             [--1080] [--fps 32] [--crf 12]
//
// Output: EP027_Easy_Foods_Quiz/renders/quiz_ep027_waapi_<N>s_<res>_<fps>fps_crf<crf>_noBGM.mp4

const fs   = require('fs');
const path = require('path');
const os   = require('os');
const { spawnSync } = require('child_process');

function loadPlaywright() {
  const candidates = [
    path.join(__dirname, '../../node_modules/playwright'),
    path.join(__dirname, '../node_modules/playwright'),
    '/Users/obulsubbareddybhojja/.npm/_npx/e41f203b7505f1fb/node_modules/playwright',
    '/tmp/pwsnap/node_modules/playwright',
    'playwright',
  ];
  for (const c of candidates) { try { return require(c); } catch (_) {} }
  console.error('Playwright not found. Run: npm install playwright && npx playwright install chromium');
  process.exit(1);
}
const { chromium } = loadPlaywright();

// ── Args ────────────────────────────────────────────────────
const argv    = process.argv.slice(2);
const SECONDS = argv.includes('--full') ? null
              : (parseInt(argv[argv.indexOf('--seconds') + 1], 10) || 30);
const CRF     = parseInt(argv[argv.indexOf('--crf') + 1], 10) || 12;
const FPS     = parseInt(argv[argv.indexOf('--fps') + 1], 10) || 32;
// Resolution: --1080 (1920×1080), --2k/--1440 (2560×1440), default 4K (3840×2160).
// Design space is 640×360, so stage scale = width/640 (3 / 4 / 6).
const RES = argv.includes('--1080') ? '1080'
          : (argv.includes('--2k') || argv.includes('--1440')) ? '1440'
          : '4k';
const DIM = { '1080': [1920, 1080, 3], '1440': [2560, 1440, 4], '4k': [3840, 2160, 6] }[RES];
const VIEW_W = DIM[0], VIEW_H = DIM[1], STAGE_SCALE = DIM[2];

const ROOT      = path.resolve(__dirname, '..', '..');
// CANONICAL: the episode-folder (locked) HTML is the source of truth — NOT public/.
const HTML_PATH = path.join(ROOT, 'EP027_Easy_Foods_Quiz/quiz-preview-ep027.html');
const FRAME_DIR = path.join(ROOT, 'renders/_frames_ep027_waapi');
const OUT_DIR   = path.join(ROOT, 'EP027_Easy_Foods_Quiz/renders');

function die(msg) { console.error(`\n✗ ABORT — ${msg}\n`); process.exit(1); }

(async () => {
  // ── Preflight ──────────────────────────────────────────────
  if (!fs.existsSync(HTML_PATH))
    die(`locked episode HTML not found: ${HTML_PATH}\n  Build + freeze it before rendering.`);

  fs.rmSync(FRAME_DIR, { recursive: true, force: true });
  fs.mkdirSync(FRAME_DIR, { recursive: true });
  fs.mkdirSync(OUT_DIR, { recursive: true });

  console.log(`\n▸ EP027 WAAPI-seek render (deterministic, zero held frames)`);
  console.log(`  HTML : ${HTML_PATH}`);
  console.log(`  AUDIO: VO + enc + ms + SFX stem (NO BGM — mixed in post)`);

  const browser = await chromium.launch({
    args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'],
  });
  const ctx = await browser.newContext({
    viewport: { width: VIEW_W, height: VIEW_H },
    deviceScaleFactor: 1,
  });
  // Skip the HTML's own wall-clock loop; we drive frames via __seekTotalSec.
  // (NOTE: we do NOT add the 'record-mode' CLASS — that would disable the CSS
  //  @keyframes and hand motion to the imperative path. We want the CSS layer
  //  LIVE so the WAAPI controller phase-locks exactly what the preview shows.)
  await ctx.addInitScript(() => { window.__RECORD_MODE = true; });

  const page = await ctx.newPage();
  page.on('pageerror', e => console.log('[page]', e.message));
  page.on('console', m => { if (m.type() === 'error') console.log('[err]', m.text()); });

  await page.goto('file://' + HTML_PATH, { waitUntil: 'load' });
  await page.addStyleTag({ content: `
    #hud { display: none !important; }
    html, body { width: ${VIEW_W}px; height: ${VIEW_H}px; overflow: hidden; }
    #stage-wrap { transform: scale(${STAGE_SCALE}) !important; }
  ` });
  await page.evaluate(() => document.fonts && document.fonts.ready);
  // FREEZE THE PAGE CLOCK. Neutralise rAF so the HTML's loop can never re-arm and
  // race our per-frame seek (assigning the module-closure `playing` from evaluate
  // is unreliable; killing rAF is the robust kill).
  await page.evaluate(() => {
    window.requestAnimationFrame = () => 0;
    try { if (typeof lastRaf !== 'undefined') lastRaf = null; } catch (_) {}
    try { playing = false; } catch (_) {}
  });
  console.log(`  resolution: ${VIEW_W}×${VIEW_H} (stage scale ${STAGE_SCALE})`);

  const totalSec = await page.evaluate(() => window.__totalDurationSec());
  const captureSec = SECONDS !== null ? SECONDS : Math.ceil(totalSec);
  const frameCount = FPS * captureSec;
  console.log(`  HTML totalSec=${totalSec.toFixed(2)}s, rendering ${captureSec}s = ${frameCount} frames @ ${FPS}fps`);

  // Grab audio schedule + embedded base64 sources from the page.
  const grabbed = await page.evaluate(() => ({
    sfx: (typeof sfxEvents !== 'undefined' ? sfxEvents : []).slice(),
    vo:  (typeof voEvents  !== 'undefined' ? voEvents  : []).slice(),
    VO_SRCS:  typeof VO_SRCS  !== 'undefined' ? VO_SRCS  : {},
    SFX_SRCS: typeof SFX_SRCS !== 'undefined' ? SFX_SRCS : {},
  }));
  const audioPlan = { sfx: grabbed.sfx, vo: grabbed.vo };
  const embedded  = { VO_SRCS: grabbed.VO_SRCS, SFX_SRCS: grabbed.SFX_SRCS };
  console.log(`  audio plan: ${audioPlan.sfx.length} sfx + ${audioPlan.vo.length} VO events`);

  // Install the WAAPI seek controller. Infinite animations are absolute-phase
  // locked; finite (one-shot) animations play forward from the frame they appear.
  // ALSO drives the cycling #bg-vid deterministically: on a frozen clock with
  // playing=false the HTML never decodes a new section's video (readyState stays
  // 0 → bg looks frozen/"repeated"). So when the src changes we force .load() and
  // every frame we seek currentTime = t % duration, awaiting the decode, so each
  // section shows its own moving background.
  await page.evaluate(() => {
    const firstSeen = new WeakMap();
    const onceWithTimeout = (el, ev, ms) => new Promise((res) => {
      let done = false;
      const fin = () => { if (done) return; done = true; el.removeEventListener(ev, fin); clearTimeout(tid); res(); };
      const tid = setTimeout(fin, ms);
      el.addEventListener(ev, fin, { once: true });
    });
    window.__waapiSeek = async (t) => {
      window.__seekTotalSec(t);
      const tms = t * 1000;
      for (const a of document.getAnimations()) {
        let inf = false;
        try { inf = a.effect.getComputedTiming().iterations === Infinity; } catch (_) {}
        a.pause();
        if (inf) {
          a.currentTime = tms;
        } else {
          if (!firstSeen.has(a)) firstSeen.set(a, t);
          a.currentTime = (t - firstSeen.get(a)) * 1000;
        }
      }
      // ── Deterministic background video (cycles per section) ──
      const bg = document.getElementById('bg-vid');
      if (bg) {
        const src = bg.getAttribute('src') || '';
        if (src) {
          if (bg.dataset.decSrc !== src) {
            bg.dataset.decSrc = src;
            try { bg.pause(); bg.load(); } catch (_) {}
            await onceWithTimeout(bg, 'loadeddata', 4000);
          }
          const dur = (bg.duration && isFinite(bg.duration) && bg.duration > 0) ? bg.duration : 5;
          const target = t % dur;
          try {
            bg.currentTime = target;
            await onceWithTimeout(bg, 'seeked', 1500);
          } catch (_) {}
        }
      }
    };
  });

  // ── Capture: one exact PNG per frame ────────────────────────
  const client = await ctx.newCDPSession(page);
  console.log(`\n── Capturing ${frameCount} frames (WAAPI seek) ──`);
  const startWall = Date.now();
  for (let i = 0; i < frameCount; i++) {
    const t = i / FPS;
    await page.evaluate((tt) => window.__waapiSeek(tt), t);
    const shot = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    fs.writeFileSync(path.join(FRAME_DIR, `frame_${String(i).padStart(5, '0')}.png`),
                     Buffer.from(shot.data, 'base64'));
    if (i % 64 === 0 && i > 0) {
      const el = (Date.now() - startWall) / 1000;
      console.log(`  ${i}/${frameCount} frames (${(i / el).toFixed(1)} fps capture)`);
    }
  }
  await browser.close();
  console.log(`  ✓ ${frameCount} exact frames in ${((Date.now() - startWall) / 1000).toFixed(0)}s (0 held)`);

  // ── Build the foreground audio stem (VO + enc + ms + SFX). NO BGM. ──
  const VO_GAIN = 1.2;
  let audioPath = null;
  if (Object.keys(embedded.VO_SRCS).length || Object.keys(embedded.SFX_SRCS).length) {
    console.log(`\n── Building audio stem (VO + SFX, no BGM) ──`);
    const adir = fs.mkdtempSync(path.join(os.tmpdir(), 'ep027aud-'));
    const writeUri = (name, uri) => {
      if (!uri || !uri.startsWith('data:')) return null;
      const f = path.join(adir, name + '.mp3');
      fs.writeFileSync(f, Buffer.from(uri.slice(uri.indexOf(',') + 1), 'base64'));
      return f;
    };
    const voF = {}, sfxF = {};
    for (const [k, s] of Object.entries(embedded.VO_SRCS))  { const f = writeUri('vo_' + k, s);  if (f) voF[k] = f; }
    for (const [k, s] of Object.entries(embedded.SFX_SRCS)) { const f = writeUri('sfx_' + k, s); if (f) sfxF[k] = f; }

    const inputs = [], filterParts = [], mixLabels = [];
    let idx = 0;
    for (const ev of audioPlan.sfx.filter(e => e.t < captureSec)) {
      let key = ev.key, vol = ev.vol != null ? ev.vol : 1.0;
      if (key === '__ding__') { key = sfxF['ding_voice'] ? 'ding_voice' : 'ding'; vol = 1.1; }
      const file = sfxF[key]; if (!file) continue;
      inputs.push('-i', file);
      const d = Math.round(ev.t * 1000);
      filterParts.push(`[${idx}:a]volume=${vol.toFixed(3)},adelay=${d}|${d}[s${idx}]`);
      mixLabels.push(`[s${idx}]`); idx++;
    }
    for (const ev of audioPlan.vo.filter(e => e.t < captureSec)) {
      const file = voF[ev.key]; if (!file) continue;   // q_qN are empty (silent) → skipped
      inputs.push('-i', file);
      const d = Math.round(ev.t * 1000);
      filterParts.push(`[${idx}:a]volume=${VO_GAIN},adelay=${d}|${d}[v${idx}]`);
      mixLabels.push(`[v${idx}]`); idx++;
    }
    if (!mixLabels.length) {
      console.log('  (no audio events in range — video only)');
    } else {
      const filterComplex = filterParts.join(';') +
        `;${mixLabels.join('')}amix=inputs=${mixLabels.length}:duration=longest:normalize=0[aout]`;
      audioPath = path.join(FRAME_DIR, '_audio.m4a');
      const filterPath = path.join(adir, '_filter.txt');
      fs.writeFileSync(filterPath, filterComplex);
      const r = spawnSync('ffmpeg', ['-y', ...inputs, '-filter_complex_script', filterPath,
        '-map', '[aout]', '-c:a', 'aac', '-b:a', '192k', '-t', String(captureSec), audioPath]);
      if (r.status !== 0 || !fs.existsSync(audioPath)) {
        console.log('  WARN: audio mix failed, rendering video-only');
        console.log((r.stderr || Buffer.alloc(0)).toString().split('\n').slice(-12).join('\n'));
        audioPath = null;
      } else {
        console.log(`  ✓ audio stem ${(fs.statSync(audioPath).size / 1024).toFixed(0)} KB (${mixLabels.length} tracks, no BGM)`);
      }
    }
    fs.rmSync(adir, { recursive: true, force: true });
  } else {
    console.log(`\n── No embedded audio found; rendering VIDEO-ONLY ──`);
  }

  // ── Encode ──────────────────────────────────────────────────
  const resTag = RES === '1080' ? '1080p' : RES === '1440' ? '1440p' : '4k';
  const outPath = path.join(OUT_DIR, `quiz_ep027_waapi_${captureSec}s_${resTag}_${FPS}fps_crf${CRF}_noBGM.mp4`);
  console.log(`\n── Encoding (libx264 crf=${CRF}) ──`);
  const vidCmd = ['-y', '-framerate', String(FPS), '-i', path.join(FRAME_DIR, 'frame_%05d.png')];
  if (audioPath) vidCmd.push('-i', audioPath);
  vidCmd.push('-c:v', 'libx264', '-preset', 'medium', '-crf', String(CRF), '-pix_fmt', 'yuv420p');
  if (audioPath) vidCmd.push('-c:a', 'aac', '-b:a', '192k', '-shortest');
  vidCmd.push('-t', String(captureSec), outPath);
  const vidRes = spawnSync('ffmpeg', vidCmd);
  if (vidRes.status !== 0) {
    console.log(vidRes.stderr.toString().split('\n').slice(-30).join('\n'));
    throw new Error('ffmpeg video encode failed');
  }
  const sz = (fs.statSync(outPath).size / 1024 / 1024).toFixed(1);
  console.log(`  ✓ ${outPath} (${sz} MB)`);

  fs.rmSync(FRAME_DIR, { recursive: true, force: true });
  console.log(`\n✓ Done: ${outPath}\n`);
})().catch(e => { console.error(e); process.exit(1); });
