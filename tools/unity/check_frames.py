"""Compare traffic-stop captures at the same tick. Requires Pillow and NumPy."""
import argparse
import json
from pathlib import Path
import subprocess

import numpy as np
from PIL import Image, ImageDraw, ImageOps


def compare(manifest, shots, output, tolerance=0.08):
    rows = json.loads(manifest.read_text())
    if not rows:
        raise ValueError("empty capture manifest")
    output.mkdir(parents=True, exist_ok=True)
    report = []
    seen = set()
    for row in rows:
        tick = row["tick"]
        name = f"{manifest.stem}-{tick:04d}"
        if tick in seen or row["file"] != name + ".png":
            raise ValueError(f"duplicate or inconsistent tick {tick}")
        seen.add(tick)
        entry = {"tick": tick, "hash": row["hash"]}
        report.append(entry)
        candidates = list(shots.glob(name + "-*.jpg"))
        if len(candidates) != 1:
            entry["status"] = "missing" if not candidates else "ambiguous"
            continue
        image = candidates[0]
        entry["candidate_hash"] = image.stem[len(name)+1:]
        ref = Image.open(manifest.parent / row["file"]).convert("RGB")
        test = Image.open(image).convert("RGB")
        if ref.size != test.size:
            entry["status"] = "size mismatch"
            continue
        delta = np.abs(np.asarray(ref, dtype=np.int16)-np.asarray(test, dtype=np.int16))
        # Allow JPEG noise. Check small regions for missing objects too.
        changed = delta.max(axis=2) > 32
        tiles = [patch.mean() for strip in np.array_split(changed, 9)
                 for patch in np.array_split(strip, 16, axis=1) if patch.size]
        entry.update(changed=float(changed.mean()), worst_tile=float(max(tiles)))
        if entry["candidate_hash"] != entry["hash"]:
            status = "state mismatch"
        elif entry["changed"] > tolerance or entry["worst_tile"] > 0.55:
            status = "review"
        else:
            status = "pass"
        entry["status"] = status
        heat = ImageOps.colorize(Image.fromarray(np.minimum(delta.max(axis=2)*3,255).astype('uint8')),
                                 '#09161d', '#ffb140')
        sheet = Image.new('RGB', (1440, 324), '#09161d')
        draw = ImageDraw.Draw(sheet)
        for i, (title, frame) in enumerate([('Browser', ref), ('Unity', test), ('Difference x3', heat)]):
            draw.text((480*i+10,8), title, fill='white')
            sheet.paste(ImageOps.contain(frame,(480,270)),(480*i,26))
        draw.text((10,302),f"Tick {tick}    {status}    {entry['changed']:.2%} changed    "
                  f"worst tile {entry['worst_tile']:.2%}", fill='#7fe1dc')
        sheet.save(output / (name + '.png'))
    (output/'report.json').write_text(json.dumps(report,indent=2))
    return report


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('manifest', type=Path)
    p.add_argument('shots', type=Path)
    p.add_argument('output', type=Path)
    p.add_argument('--player', type=Path, help='launch a Unity build into an empty shots directory')
    p.add_argument('--tolerance', type=float, default=.08)
    a = p.parse_args()
    if a.player:
        a.shots.mkdir(parents=True, exist_ok=True)
        if any(a.shots.iterdir()):
            p.error('use an empty capture folder')
        ticks = ','.join(str(int(row['tick'])) for row in json.loads(a.manifest.read_text()))
        stem = a.manifest.stem
        seed = int(stem.split('-')[0].removeprefix('seed'))
        args = [str(a.player.resolve()), f'--film={a.shots.resolve()}', f'--seed={seed}', f'--compare-ticks={ticks}']
        if '-gun' in stem:
            args.append('--gun')
        if '-clean' in stem:
            args.append('--bare')
        subprocess.run(args,check=True,timeout=600)
    result = compare(a.manifest,a.shots,a.output,a.tolerance)
    print(json.dumps(result,indent=2))
    raise SystemExit(int(any(x['status']!='pass' for x in result)))
