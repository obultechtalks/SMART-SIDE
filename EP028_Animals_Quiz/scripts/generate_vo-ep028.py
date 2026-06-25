#!/usr/bin/env python3
"""
Generate ElevenLabs VO for EP028 Animals Quiz.
Voice: Alex (yl2ZDV1MzN4HbQJbMihG) — SmartSide house voice.
Model: eleven_multilingual_v2.
Output: public/assets/sounds/vo/ep028/  (per-episode subfolder)

Two clips per question:
  q_qN  — hint VO fires at timer START  (e.g. "Buzz buzz")
  a_qN  — answer VO fires at REVEAL     (e.g. "Bee! You got it!")

Run:
  python3 EP028_Animals_Quiz/scripts/generate_vo-ep028.py --dry-run
  python3 EP028_Animals_Quiz/scripts/generate_vo-ep028.py
  python3 EP028_Animals_Quiz/scripts/generate_vo-ep028.py --force --only q_q12 a_q12
"""

import argparse, json, os, time
from pathlib import Path
import requests

ROOT       = Path(__file__).resolve().parent.parent.parent
DATA       = ROOT / "public" / "data" / "ep028_animals.json"
OUT_DIR    = ROOT / "public" / "assets" / "sounds" / "vo" / "ep028"
SCRIPT_TXT = Path(__file__).resolve().parent / "vo_script_ep028.txt"

API_KEY  = os.environ.get("ELEVENLABS_API_KEY", "")
VOICE_ID = "yl2ZDV1MzN4HbQJbMihG"
MODEL    = "eleven_multilingual_v2"

HINT_SETTINGS   = {"stability": 0.50, "similarity_boost": 0.78, "style": 0.65, "use_speaker_boost": True, "speed": 1.10}
ANSWER_SETTINGS = {"stability": 0.40, "similarity_boost": 0.82, "style": 0.82, "use_speaker_boost": True, "speed": 1.08}

SCENE_SCRIPTS = []

REACTIONS = [
    "You got it!", "Fantastic!", "You're on a roll!", "Nailed it!", "Amazing!",
    "Too easy!", "Nice one!", "Spot on!", "Crushing it!", "Wild guess?",
    "Great job!", "Easy one!", "Smashed it!", "Boom!", "Nicely done!",
    "Classic!", "Of course!", "Incredible!", "That was quick!", "You knew it!",
    "Well done!", "Right on!", "Impressive!", "You're an animal expert!",
]

# Hint lines — spoken during the timer phase (q_qN slots).
# Modelled on the competitor formula: sound effect OR punchy description.
HINT_LINES = {
    "q1":  "Man's best friend",
    "q2":  "Meow meow",
    "q3":  "Moo moo",
    "q4":  "Gallop gallop",
    "q5":  "Oink oink",
    "q6":  "Baa baa",
    "q7":  "Cluck cluck",
    "q8":  "Quack quack",
    "q9":  "Hop hop",
    "q10": "Silent swimmer",
    "q11": "Ribbit ribbit",
    "q12": "Buzz buzz",
    "q13": "Beautiful wings",
    "q14": "Slowest racer ever",
    "q15": "Walking sideways",
    "q16": "Dangerous ocean hunter",
    "q17": "Super smart sea animal",
    "q18": "Biggest animal on Earth",
    "q19": "Can't fly but can swim",
    "q20": "King of the sky",
    "q21": "Colorful and loud",
    "q22": "Never forgets",
    "q23": "King of the jungle",
    "q24": "Fierce striped hunter",
    "q25": "Swings through trees",
    "q26": "Tallest animal ever",
    "q27": "Black and white stripes",
    "q28": "Huge mouth alert",
    "q29": "One big horn",
    "q30": "Sharp teeth incoming",
    "q31": "Jump jump",
    "q32": "Cute and sleepy",
    "q33": "Black and white bear",
    "q34": "Strongest jungle giant",
    "q35": "Pink and fabulous",
    "q36": "Beautiful tail feathers",
    "q37": "Silent night hunter",
    "q38": "Eight arms",
    "q39": "Howling at the moon",
    "q40": "Clever and sneaky",
    "q41": "Honey lover",
    "q42": "Desert traveler",
    "q43": "Clapping flippers",
    "q44": "Biggest bird alive",
    "q45": "Floating in the ocean",
    "q46": "Tiny ocean horse",
    "q47": "Color changing reptile",
    "q48": "Green spiky lizard",
    "q49": "Forest graceful leaper",
    "q50": "Giant antlers",
    "q51": "Our closest relative",
    "q52": "Orange forest climber",
    "q53": "Spotted jungle cat",
    "q54": "Spots not stripes",
    "q55": "Huge mustache guy",
    "q56": "Cute swimmer",
    "q57": "Animal engineer",
    "q58": "Masked troublemaker",
    "q59": "Dangerous spikes",
    "q60": "Armor body",
    "q61": "Slowest climber ever",
    "q62": "Long nose incoming",
    "q63": "Weirdest animal ever",
    "q64": "Unicorn of the sea",
    "q65": "Massive ocean ray",
    "q66": "Hard shell seafood",
    "q67": "Colorful beak seabird",
    "q68": "Huge colorful beak",
    "q69": "Huge deadly lizard",
    "q70": "Cube shaped poop maker",
    "q71": "Largest rodent ever",
    "q72": "Cute red climber",
    "q73": "Small but ferocious",
    "q74": "Big eyes long tail",
    "q75": "Covered in scales",
    "q76": "Cute smiling amphibian",
    "q77": "Happiest animal alive",
    "q78": "Tiny but furious",
    "q79": "Long nosed insect eater",
    "q80": "Half pig half anteater",
    "q81": "Half zebra half giraffe",
    "q82": "Gentle sea giant",
    "q83": "Dangerous bird alert",
    "q84": "Tiny flightless bird",
    "q85": "Prehistoric looking bird",
    "q86": "Most colorful monkey",
    "q87": "Enormous eyes, tiny body",
    "q88": "Creepy long finger",
    "q89": "Scariest deep sea shark",
    "q90": "Ugliest fish in the sea",
    "q91": "Most powerful punch",
    "q92": "Ocean dragon plant",
    "q93": "See through frog",
    "q94": "Tiniest armadillo ever",
    "q95": "Hairless underground rodent",
    "q96": "Strangest nose ever",
    "q97": "Deep sea cute octopus",
    "q98": "Blue ribbon in the ocean",
    "q99": "World's smallest monkey",
    "q100":"Blue feet, blue feet!",
}

# Answer overrides — leave empty; all animals just get name + reaction.
ANSWER_OVERRIDES = {}


def answer_line(q, i):
    name = (q.get("answer") or q.get("name") or "").strip()
    reaction = REACTIONS[i % len(REACTIONS)]
    return f"{name}! {reaction}"


def build_plan():
    data = json.loads(DATA.read_text())
    plan = []
    for slot, text in SCENE_SCRIPTS:
        plan.append((slot, text, HINT_SETTINGS))
    for i, q in enumerate(data["questions"]):
        qid = q["id"]
        # Hint clip (timer phase)
        hint = HINT_LINES.get(qid, "")
        if hint:
            plan.append((f"q_{qid}", hint, HINT_SETTINGS))
        # Answer clip (reveal phase)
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
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--only",    nargs="+", default=[])
    ap.add_argument("--force",   action="store_true")
    args = ap.parse_args()

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    plan = build_plan()
    write_script_txt(plan)

    if args.dry_run:
        print(f"[dry-run] would generate {len(plan)} clips into {OUT_DIR}")
        return

    if not API_KEY:
        raise SystemExit("ELEVENLABS_API_KEY is not set.")

    only = set(args.only)
    ok = skip = fail = 0
    for i, (slot, text, settings) in enumerate(plan, 1):
        if only and slot not in only:
            continue
        out = OUT_DIR / f"{slot}.mp3"
        if out.exists() and not args.force:
            print(f"  [{i:3}/{len(plan)}] {slot:<22}  SKIP")
            skip += 1
            continue
        try:
            tts(text, settings, out)
            print(f"  [{i:3}/{len(plan)}] {slot:<22}  ok  \"{text[:55]}{'...' if len(text)>55 else ''}\"")
            ok += 1
            time.sleep(0.25)
        except Exception as e:
            print(f"  [{i:3}/{len(plan)}] {slot:<22}  FAIL {e}")
            fail += 1

    print(f"\nok={ok} skipped={skip} failed={fail}")


if __name__ == "__main__":
    main()
