#!/usr/bin/env python3
"""
Generate ElevenLabs VO for EP027 Easy Foods Quiz.
Voice: Alex (yl2ZDV1MzN4HbQJbMihG) — SmartSide house voice.
Model: eleven_multilingual_v2.
Output: public/assets/sounds/vo/ep027/  (per-episode subfolder)

Format (name-and-reveal, same as EP006 flags):
  - SILENT during the timer phase — viewer just looks at the food + ticking timer.
  - One answer VO fires at reveal:  "It's <Food>!"
  - 4 episode-specific scene clips (intro hook + outro trio).

Run:
  python3 EP027_Easy_Foods_Quiz/scripts/generate_ep027_vo.py --dry-run        # write script.txt only
  python3 EP027_Easy_Foods_Quiz/scripts/generate_ep027_vo.py                  # full run
  python3 EP027_Easy_Foods_Quiz/scripts/generate_ep027_vo.py --only a_q1      # one clip
  python3 EP027_Easy_Foods_Quiz/scripts/generate_ep027_vo.py --force --only a_q1
"""

import argparse, json, os, re, time
from pathlib import Path
import requests

ROOT       = Path(__file__).resolve().parent.parent.parent     # …/Quiz
DATA       = ROOT / "public" / "data" / "ep027_easyfoods.json"
OUT_DIR    = ROOT / "public" / "assets" / "sounds" / "vo" / "ep027"
SCRIPT_TXT = Path(__file__).resolve().parent / "vo_script_ep027.txt"

# NEVER hardcode the key — read it from the environment:
#   export ELEVENLABS_API_KEY="sk_..."   (or set it inline before the command)
API_KEY  = os.environ.get("ELEVENLABS_API_KEY", "")
VOICE_ID = "yl2ZDV1MzN4HbQJbMihG"
MODEL    = "eleven_multilingual_v2"

SCENE_SETTINGS    = {"stability": 0.45, "similarity_boost": 0.80, "style": 0.72, "use_speaker_boost": True, "speed": 1.05}
ANSWER_SETTINGS   = {"stability": 0.40, "similarity_boost": 0.82, "style": 0.82, "use_speaker_boost": True, "speed": 1.08}

# Intro/outro handled elsewhere (CapCut assembly) — this script only produces the
# quiz-body reveal VOs. Leave empty to skip scene clips.
SCENE_SCRIPTS = []

# Reveal = bare food name + a short, varied reaction (EP013-food style). Bare name
# avoids the it's/these-are grammar trap and sounds natural and punchy. The pool
# mixes achievement cheers with food-delight reactions; we cycle deterministically
# so no two consecutive reveals repeat and each phrase spreads ~4× across 100 Qs.
REACTIONS = [
    "You got it!", "Fantastic!", "You're on a roll!", "Yum!", "Nailed it!",
    "Too easy!", "Nice one!", "Delicious!", "Spot on!", "Mouthwatering!",
    "Crushing it!", "Classic!", "Of course!", "Looks amazing!", "Great job!",
    "Easy one!", "You know your food!", "Yummy!", "Smashed it!", "So good!",
    "Tasty!", "Boom!", "Nicely done!", "That looks delicious!",
]

# Per-question reveal override. Use to fix a name or set a bespoke line.
ANSWER_OVERRIDES = {
    # e.g. "q42": "Crispy Fries! You're on a roll!",
}


def strip_markup(text):
    return re.sub(r"\*([^*]+)\*", r"\1", text)


def answer_line(q, i):
    name = (q.get("answer") or q.get("name") or "").strip()
    reaction = REACTIONS[i % len(REACTIONS)]
    return f"{name}! {reaction}"


def build_plan():
    data = json.loads(DATA.read_text())
    plan = []
    for slot, text in SCENE_SCRIPTS:
        plan.append((slot, text, SCENE_SETTINGS))
    for i, q in enumerate(data["questions"]):
        qid = q["id"]  # lowercase "q1"…"q100"
        atext = ANSWER_OVERRIDES.get(qid, answer_line(q, i))
        # No question VO — silent timer phase (Quiz-Blitz name-and-reveal).
        plan.append((f"a_{qid}", atext, ANSWER_SETTINGS))
    return plan


def write_script_txt(plan):
    lines = [f"{slot:<22}  {text}" for slot, text, _ in plan]
    SCRIPT_TXT.write_text("\n".join(lines) + "\n")
    print(f"  wrote {SCRIPT_TXT}  ({len(plan)} lines)")


def tts(text, settings, out_path):
    r = requests.post(
        f"https://api.elevenlabs.io/v1/text-to-speech/{VOICE_ID}",
        headers={"xi-api-key": API_KEY, "Content-Type": "application/json"},
        json={"text": text, "model_id": MODEL, "voice_settings": settings},
        timeout=90,
    )
    r.raise_for_status()
    out_path.write_bytes(r.content)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true", help="don't call ElevenLabs; just write the script.txt.")
    ap.add_argument("--only",    nargs="+", default=[], help="only generate listed slot names (e.g. a_q1).")
    ap.add_argument("--force",   action="store_true", help="overwrite existing files.")
    args = ap.parse_args()

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    plan = build_plan()
    write_script_txt(plan)

    if args.dry_run:
        print(f"[dry-run] would generate {len(plan)} clips into {OUT_DIR}")
        return

    if not API_KEY:
        raise SystemExit("ELEVENLABS_API_KEY is not set. Run:  export ELEVENLABS_API_KEY=\"sk_...\"")

    only = set(args.only)
    ok = skip = fail = 0
    for i, (slot, text, settings) in enumerate(plan, 1):
        if only and slot not in only:
            continue
        out = OUT_DIR / f"{slot}.mp3"
        if out.exists() and not args.force:
            print(f"  [{i:3}/{len(plan)}] {slot:<22}  SKIP (exists)")
            skip += 1
            continue
        try:
            tts(text, settings, out)
            sz = out.stat().st_size
            print(f"  [{i:3}/{len(plan)}] {slot:<22}  ✓ {sz} bytes — “{text[:60]}{'…' if len(text)>60 else ''}”")
            ok += 1
            time.sleep(0.25)
        except Exception as e:
            print(f"  [{i:3}/{len(plan)}] {slot:<22}  ✗ {e}")
            fail += 1

    print(f"\n✅ {ok} generated  ⏭ {skip} skipped  ❌ {fail} failed")


if __name__ == "__main__":
    main()
