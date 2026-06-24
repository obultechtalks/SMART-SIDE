# SmartSide Quiz — Portable Production Template

Everything needed to produce a 100-question "name-and-reveal" quiz episode
(SmartSide style: star badge, big image with rock/glow/pop-in, draining progress
bar, reveal with answer VO) on **any machine**. Distilled from EP027 (Easy Foods),
which uses the current best pipeline (WAAPI deterministic render).

Pipeline in one line:
**JSON deck → build self-contained HTML → review/swap images → generate VO →
deterministic render (video) → CapCut (BGM + intro/outro).**

---

## 0. Prerequisites (per machine)

- **Node 18+**, **Python 3.10+**, **ffmpeg 6+** (with libx264), **ffprobe**
- **Playwright + Chromium**: `npm i playwright && npx playwright install chromium`
  - The scripts auto-search common Playwright locations; simplest is a local
    `node_modules/playwright` at the repo root.
- **ElevenLabs API key** (for VO) — provide via env var, NEVER hardcode:
  `export ELEVENLABS_API_KEY="sk_..."` (the script reads `os.environ`).
- Voice: Alex `yl2ZDV1MzN4HbQJbMihG`, model `eleven_multilingual_v2`.

---

## 1. What's in this template

```
_TEMPLATE_SmartSide_Quiz/
├── README.md                     ← this file
├── data-schema.example.json      ← the deck JSON shape (one sample question)
├── scripts/
│   ├── make-standalone.cjs       ← JSON + assets → one self-contained HTML
│   ├── review_server.cjs         ← localhost image grid; paste URL → swap live
│   ├── generate_vo.py            ← ElevenLabs reveal VOs (name + reaction)
│   └── render-waapi.cjs          ← deterministic WAAPI render → MP4 (zero held frames)
└── assets/
    └── timer_red.webm            ← red-smiley timer bar (only if you reuse the fox slot)
```

---

## 2. Repo layout the scripts expect

These are **path conventions** (not shipped here — provide on the target machine):

```
<repo>/public/
├── data/<epid>_<name>.json                    ← your deck (see schema)
├── assets/images/<epid>/<slug>.jpg            ← question images (1200×800, 3:2)
├── assets/sounds/
│   ├── vo/<epid>/a_qN.mp3                      ← per-episode reveal VOs (generated)
│   ├── vo/_shared/{enc_*,ms_*}.mp3            ← SHARED cheers + milestones (reused)
│   ├── music/quiz_loop_<epid>.mp3            ← BGM (or add in CapCut later)
│   ├── tick.mp3, sweep.mp3, ding_voice.mp3, ding.mp3, bubble1.mp3   ← SFX
├── assets/character.png, bulb.svg, yt-icon.png
├── assets/visuals/sweep_easy.png              ← reveal sweep image
├── assets/visuals/<epid>_bg/BG*.mp4           ← per-section background videos (lite)
└── EP005_Brands_Quiz/images/star-badge.png    ← gold star PNG (hue-shifted to purple)
```

**Shared assets are bundled** in `quiz-production-template/shared-assets/` (≈29 MB):
`sounds/vo/_shared/{enc_*,ms_*}` (17), the 5 SFX mp3s, `character.png`, `bulb.svg`,
`yt-icon.png`, `visuals/sweep_easy.png`, `star-badge.png`, and 10 `visuals/bg/*.mp4`.
Fonts (Nunito) load via Google Fonts `@import` (needs internet at build, or self-host).

Deploy them into the repo layout on a fresh machine (run from this folder):
```bash
cd quiz-production-template/shared-assets
mkdir -p ../../public/assets/sounds/vo ../../public/assets/visuals/<epid>_bg
cp -R sounds/*            ../../public/assets/sounds/      # SFX + vo/_shared
cp character.png bulb.svg yt-icon.png  ../../public/assets/
cp visuals/sweep_easy.png ../../public/assets/visuals/
cp visuals/bg/*.mp4       ../../public/assets/visuals/<epid>_bg/   # point EF_BG_SRCS here
cp star-badge.png         ../../public/assets/             # point STAR_BADGE here
```
(Set `<epid>` and the `EF_BG_SRCS` / `STAR_BADGE` paths in the scripts per §3.)

---

## 3. Per-episode setup (the ONLY things you change)

Copy `scripts/*` into `EPxxx_<Name>_Quiz/scripts/` and rename with an `-epXXX`
suffix (project rule: **never edit shared scripts for one episode**). Then update
the episode id in each:

- **make-standalone.cjs** — mostly `--ep epXXX` driven. Hardcodes to check:
  - `BGM_EP` (line ~55): currently `quiz_loop_ep005.mp3` → point at your BGM or
    leave (BGM is added in CapCut anyway).
  - `EF_BG_SRCS` (line ~536): `assets/visuals/ep025_bg/...` → your `<epid>_bg`.
  - `STAR_BADGE` (line ~440): path to `star-badge.png`.
- **generate_vo.py** — `DATA`, `OUT_DIR`, `SCRIPT_TXT` (key comes from `ELEVENLABS_API_KEY` env). Reveal lines and
  reaction pool live here; `SCENE_SCRIPTS=[]` skips intro/outro (handled in CapCut).
- **render-waapi.cjs** — `HTML_PATH`, `FRAME_DIR`, `OUT_DIR`, and the output name
  (search `ep027`). It bakes a **VO+SFX stem, NO BGM** by default.

---

## 4. The build → render commands (in order)

```bash
# 1) Build the self-contained HTML  (reads public/data/<epid>_*.json, embeds everything)
node EPxxx_*/scripts/make-standalone-epXXX.cjs --ep epXXX
#    → writes public/quiz-epXXX.html  (then FREEZE it: see step 5)

# 2) Review / swap images (optional, live):  open http://localhost:80XX
node EPxxx_*/scripts/review_server.cjs

# 3) Generate reveal VOs (ElevenLabs).  Preview first, then commit:
python3 EPxxx_*/scripts/generate_vo.py --dry-run        # writes vo_script_*.txt only
python3 EPxxx_*/scripts/generate_vo.py                  # generate all
python3 EPxxx_*/scripts/generate_vo.py --force --only a_q20 a_q21   # regen a few

# 4) REBUILD after VO/image changes (VOs are embedded + drive timing), then re-freeze.

# 5) Render the body video (deterministic, sharp, all animations):
node EPxxx_*/scripts/render-waapi-epXXX.cjs --seconds 30 --1080   # quick test FIRST
node EPxxx_*/scripts/render-waapi-epXXX.cjs --full --2k           # full render
```

Run the full render **detached** so it survives the session:
```bash
nohup node EPxxx_*/scripts/render-waapi-epXXX.cjs --full --2k > renders/_full.log 2>&1 &
tail -f renders/_full.log
```

---

## 5. Freeze + approval (workflow rule)

Move the build out of `public/` into the episode folder and treat it as the locked
source of truth; **get explicit approval before rendering**:
```bash
mv public/quiz-epXXX.html EPxxx_*/quiz-preview-epXXX.html
```
The render script reads the **frozen** episode-folder HTML, not `public/`.

---

## 6. Render settings — the learnings (don't relearn these)

| Resolution | Flag | Capture speed | ~Disk (PNG frames) | Full 14-min ETA |
|---|---|---|---|---|
| 1080p | `--1080` | ~4.7 fps | ~14 GB | ~1.5–2 h |
| **2K / 1440p** | `--2k` | ~2.4 fps | ~55 GB | **~3 h (recommended)** |
| 4K | (default) | ~1.1 fps | **~200 GB** | ~7 h |

- **Codec:** libx264, **crf 12**, preset medium, yuv420p, **32 fps**.
- **4K usually won't fit on disk** (200 GB of intermediate PNGs) and takes ~7 h —
  prefer **2K** unless you truly need a 4K master and have the space/time.
- Frames are written to `renders/_frames_*` then auto-deleted after encode. Peak
  disk = the table above. Don't run other big jobs concurrently.
- Pattern = **WAAPI deterministic seek**: drives `__seekTotalSec(t)` (layout/reveal)
  + phase-locks CSS `@keyframes` via the Web Animations API → **zero held frames,
  sharp text, every animation intact**. (The old EP005 "seek-frame/record-mode"
  path is deprecated — it crushes CSS pulses and mis-handles audio.)

---

## 7. Audio model (so the render mix is correct)

The HTML schedules everything via two arrays it exposes globally:
- `sfxEvents` — tick / sweep / `__ding__` / bubble1 (keys → embedded `SFX_SRCS`).
- `voEvents`  — per Q: `a_qN` (reveal) + **`enc_*` (encouragement, ~26 Qs)** +
  **`ms_*` (milestones at Q20/40/50/60/80/90/100)**. `q_qN` are empty (silent timer).

`render-waapi.cjs` reads BOTH arrays + the embedded base64 sources and rebuilds the
mix (VO gain 1.2, SFX per-event vol). **It excludes BGM on purpose** → you get a
clean stem to drop BGM under in CapCut, then normalize the final to **-14 LUFS**.
(If you want BGM baked in + auto-normalized, see the EP025 script's loudnorm block.)

---

## 8. Background-video gotcha (already fixed in this template)

On a frozen render clock, a new section's bg video never decodes by itself
(`readyState` stays 0 → frozen/"repeated" background). `render-waapi.cjs` fixes this:
when `#bg-vid.src` changes it force-`load()`s and seeks `currentTime = t % duration`
each frame (awaiting decode) so every section shows its own moving background.

---

## 9. QA checklist before render

- [ ] No duplicate answer names across the deck (unique reveals/images).
- [ ] Every `img` slug has a file in `assets/images/<epid>/`.
- [ ] `name`/`a`/`answer` in sync; `correct` set.
- [ ] Question text ≤ 6 words where shown; one `*yellow*` keyword if applicable.
- [ ] VO regenerated after any name change (`--force --only a_qN ...`), then rebuild.
- [ ] HTML rebuilt after ANY image/VO/JSON change (assets are embedded).
- [ ] Quick `--seconds 30 --1080` test looks right before the full run.

---

## 10. CapCut hand-off

The render is the **body** only (VO + SFX + moving bg, no BGM). In CapCut:
1. Lay the body MP4.
2. Add **BGM** under it; duck slightly under VO; normalize final to -14 LUFS.
3. Stitch **preroll + intro + outro** (produced separately).
4. Export 1080p/2K H.264 for YouTube.
