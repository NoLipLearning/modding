"""Import reviewed VoiceLab stage files in a local game checkout. Dry run unless --apply."""
import argparse
import json
import re
import shutil
import subprocess
import wave
from pathlib import Path


def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def install(repo, stage, approvals, apply=False):
    target = repo / "content/voices/cast.json"
    public = repo / "packages/client/public/voice/cast"
    cast = read(target)
    selected = read(approvals)
    proposed = read(stage / "slots.json")
    takes = read(stage / "actor-index.json")
    if not isinstance(selected, dict) or not selected:
        raise ValueError("Provide an explicit slot-to-actor selection.")
    for slot, actor in selected.items():
        if not re.fullmatch(r"[a-zA-Z0-9-]+(?:/[a-zA-Z0-9-]+)?", slot) or not re.fullmatch(r"[a-z0-9-]+", actor):
            raise ValueError(f"Invalid mapping {slot} to {actor}")
        if actor == "officer" or slot == "officer":
            raise ValueError("Keep the officer on Kokoro.")
        if proposed.get(slot, slot if slot in ("dispatch", "medic") else None) != actor:
            raise ValueError(f"Check the proposed assignment for {slot}")
        if cast["slots"].get(slot, actor) != actor:
            raise ValueError(f"Existing assignment differs for {slot}")
    copies = []
    for key, filename in takes.items():
        if not re.fullmatch(r"[a-z0-9-]+/(?:(?:driver|civilian|dispatch|medic)/[a-z0-9-]+|reaction/(?:yelp|gasp|scream))", key):
            raise ValueError(f"Invalid take {key}")
        if key.split("/")[0] not in selected.values():
            continue
        if filename != key + ".wav":
            raise ValueError(f"Incorrect path for {key}")
        src, dst = stage / filename, public / (key + ".m4a")  # the game plays small m4a files
        if not src.resolve().is_relative_to(stage.resolve()) or not dst.resolve().is_relative_to(public.resolve()):
            raise ValueError("Outside pack directory")
        with wave.open(str(src), "rb") as wav:
            n = wav.getnframes()
            duration = n / wav.getframerate()
            if (wav.getnchannels() != 1 or wav.getsampwidth() != 2 or
                    not .08 <= duration <= 60 or len(wav.readframes(n)) != 2 * n):
                raise ValueError(f"Invalid WAV for {key}")
        if not dst.exists():
            copies.append((src, dst))
        cast["seconds"][key] = round(duration, 4)
    for slot, actor in selected.items():
        role = ("dispatch" if slot in ("dozer", "dispatch") else "medic" if slot == "medic"
                else "driver" if re.search(r"/(?:driver|extra[0-9]+)$", slot) else "civilian")
        if not any(k.startswith(f"{actor}/{role}/") for k in cast["seconds"]):
            raise ValueError(f"No {role} dialogue staged for {slot}")
    cast["slots"].update(selected)
    if apply:
        for src, dst in copies:
            dst.parent.mkdir(parents=True, exist_ok=True)
            subprocess.run([shutil.which("ffmpeg") or "ffmpeg", "-loglevel", "error", "-y", "-i", str(src), "-ac", "1",
                            "-c:a", "aac", "-b:a", "64k", str(dst)], check=True)
        tmp = target.with_suffix(".json.tmp")
        tmp.write_text(json.dumps(cast, indent=2, sort_keys=True) + "\n", encoding="utf8")
        tmp.replace(target)
    print("Installed" if apply else "Dry run", len(selected), "approved slots,", len(copies), "new files")
    print("Missing dialogue for a cast character stays caption-only. Check line coverage before release.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("stage", type=Path)
    parser.add_argument("approved_slots", type=Path)
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    install(Path(__file__).resolve().parents[1], args.stage, args.approved_slots, args.apply)
