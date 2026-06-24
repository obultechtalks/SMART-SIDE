#!/usr/bin/env python3
"""
Generate ElevenLabs VO for EP028 Animals Quiz.
Voice: Alex (yl2ZDV1MzN4HbQJbMihG) — SmartSide house voice.
Model: eleven_multilingual_v2.
Output: public/assets/sounds/vo/ep028/  (per-episode subfolder)

Format (name-and-reveal, same as EP027 easyfoods):
  - SILENT during the timer phase — viewer just looks at the animal + ticking timer.
  - One answer VO fires at reveal:  "Lion! You got it!"
  - Scene clips handled in CapCut — SCENE_SCRIPTS=[] skips them here.

Run:
  python3 EP028_Animals_Quiz/scripts/generate_vo-ep028.py --dry-run        # write script.txt only
  python3 EP028_Animals_Quiz/scripts/generate_vo-ep028.py                  # full run
  python3 EP028_Animals_Quiz/scripts/generate_vo-ep028.py --only a_q1      # one clip
  python3 EP028_Animals_Quiz/scripts/generate_vo-ep028.py --force --only a_q1
"""

import argparse, json, os, re, time
from pathlib import Path
import requests

ROOT       = Path(__file__).resolve().parent.parent.parent     # …/smart-side
DATA       = ROOT / "public" / "data" / "ep028_animals.json"
OUT_DIR    = ROOT / "public" / "assets" / "sounds" / "vo" / "ep028"
SCRIPT_TXT = Path(__file__).resolve().parent / "vo_script_ep028.txt"

# NEVER hardcode the key — read it from the environment:
#   export ELEVENLABS_API_KEY="sk_..."   (or set it inline before the command)
API_KEY  = os.environ.get("ELEVENLABS_API_KEY", "")
VOICE_ID = "yl2ZDV1MzN4HbQJbMihG"
MODEL    = "eleven_multilingual_v2"

SCENE_SETTINGS  = {"stability": 0.45, "similarity_boost": 0.80, "style": 0.72, "use_speaker_boost": True, "speed": 1.05}
ANSWER_SETTINGS = {"stability": 0.40, "similarity_boost": 0.82, "style": 0.82, "use_speaker_boost": True, "speed": 1.08}

# Intro/outro handled in CapCut — leave empty to skip scene clips here.
SCENE_SCRIPTS = []

# Reveal = animal name + short reaction. Cycles deterministically so no two
# consecutive questions repeat and each phrase spreads ~4x across 100 Qs.
REACTIONS = [
    "You got it!", "Fantastic!", "You're on a roll!", "Nailed it!", "Amazing!",
    "Too easy!", "Nice one!", "Spot on!", "Crushing it!", "Wild guess?",
    "Great job!", "Easy one!", "Smashed it!", "Boom!", "Nicely done!",
    "Classic!", "Of course!", "Incredible!", "That was quick!", "You knew it!",
    "Well done!", "Right on!", "Impressive!", "You're an animal expert!",
]

# National animals/birds get an educational reveal. Shared animals (Tiger, Lion,
# Elephant, Bear) are NOT tagged — multiple countries claim them. All others get
# just the name + reaction from the normal pool.
ANSWER_OVERRIDES = {
    "q3":  "Cow! Nepal's national animal!",
    "q10": "Rooster! France's national bird!",
    "q11": "Llama! Bolivia's national animal!",
    "q12": "Moose! Sweden's national animal!",
    "q14": "Jaguar! Belize's national animal!",
    "q19": "Peacock! India's national bird!",
    "q20": "Giant Panda! China's national animal!",
    "q21": "Kangaroo! Australia's national animal!",
    "q22": "Bald Eagle! America's national bird!",
    "q26": "Kiwi! New Zealand's national bird!",
    "q27": "Emu! Australia's national bird!",
    "q28": "Flamingo! The Bahamas' national bird!",
    "q29": "Beaver! Canada's national animal!",
    "q30": "Springbok! South Africa's national animal!",
    "q31": "Komodo Dragon! Indonesia's national animal!",
    "q32": "Scarlet Macaw! Honduras' national bird!",
    "q33": "Hoopoe! Israel's national bird!",
    "q34": "Keel-billed Toucan! Belize's national bird!",
    "q35": "Sri Lanka Junglefowl! Sri Lanka's national bird!",
    "q36": "Fennec Fox! Algeria's national animal!",
    "q37": "Robin! The United Kingdom's national bird!",
    "q38": "Mute Swan! Denmark's national bird!",
    "q51": "Markhor! Pakistan's national animal!",
    "q52": "Philippine Eagle! The Philippines' national bird!",
    "q53": "Quetzal! Guatemala's national bird!",
    "q54": "Himalayan Monal! Nepal's national bird!",
    "q55": "Harpy Eagle! Panama's national bird!",
    "q56": "Carabao! The Philippines' national animal!",
    "q57": "Cock-of-the-rock! Peru's national bird!",
    "q58": "Black-necked Crane! Bhutan's national bird!",
    "q59": "Golden Eagle! Mexico's national bird!",
    "q60": "Okapi! The Congo's national animal!",
    "q61": "Grey Crowned Crane! Uganda's national bird!",
    "q62": "Wolverine! Finland's national animal!",
    "q63": "King Cobra! India's national reptile!",
    "q75": "American Bison! The national mammal of the USA!",
}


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
        qid = q["id"]
        atext = ANSWER_OVERRIDES.get(qid, answer_line(q, i))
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
            print(f"  [{i:3}/{len(plan)}] {slot:<22}  check {sz} bytes  \"{text[:60]}{'...' if len(text)>60 else ''}\"")
            ok += 1
            time.sleep(0.25)
        except Exception as e:
            print(f"  [{i:3}/{len(plan)}] {slot:<22}  x {e}")
            fail += 1

    print(f"\nok={ok} skipped={skip} failed={fail}")


if __name__ == "__main__":
    main()
