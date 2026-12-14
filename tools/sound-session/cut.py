#!/usr/bin/env python3
"""Cuts takes out of a recording, cleans the noise, scores each take and keeps the best ones.

usage: cut.py recording.m4a plan.json outdir [--keep 2] [--dry]
plan.json: [{"name": "hit_grunt_light", "take": 1, "start": 13.6, "end": 14.0}, ...]  (seconds in the recording)
Needs ffmpeg and numpy. Writes <outdir>/<name>_<n>.m4a (n = rank, best first) and <outdir>/report.json.
Quality score (higher is better): signal-to-noise ratio of the take, minus penalties for clipping and for a
take that is much longer than the median take of the same sound; a take with SNR under 18 dB or any clipping is dropped
unless it is the only one.
"""
import json, subprocess, sys, os, wave, tempfile
import numpy as np

SR = 44100

def load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 's16le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, 'int16').astype('float32') / 32768

def db(x):
    return 10 * np.log10(float(np.mean(np.square(x))) + 1e-12)

def noise_floor(x):
    w = SR // 50
    k = len(x) // w
    d = 10 * np.log10(np.mean(np.square(x[:k * w].reshape(k, w)), axis=1) + 1e-12)
    return float(np.percentile(d, 10))

def main():
    a = [x for x in sys.argv[1:] if not x.startswith('--')]
    keep = int(sys.argv[sys.argv.index('--keep') + 1]) if '--keep' in sys.argv else 2
    if '--keep' in sys.argv: a.remove(sys.argv[sys.argv.index('--keep') + 1])
    dry = '--dry' in sys.argv
    rec, planf, outdir = a
    x = load(rec)
    floor = noise_floor(x)
    plan = json.load(open(planf))
    os.makedirs(outdir, exist_ok=True)
    groups = {}
    for p in plan:
        s0 = max(0, int((p['start'] - 0.06) * SR)); s1 = min(len(x), int((p['end'] + 0.25) * SR))
        seg = x[s0:s1]
        core = x[int(p['start'] * SR):int(p['end'] * SR)]
        clip = int(np.sum(np.abs(seg) >= 0.985))
        snr = db(core) - floor
        peak = 20 * np.log10(float(np.max(np.abs(seg))) + 1e-9)
        p.update(dict(snr=round(snr, 1), peak=round(peak, 1), clipped=clip, dur=round(p['end'] - p['start'], 2), _seg=seg))
        groups.setdefault(p['name'], []).append(p)
    report = []
    for name, items in groups.items():
        med = float(np.median([i['dur'] for i in items]))
        for i in items:
            i['score'] = round(i['snr'] - (20 if i['clipped'] else 0) - max(0, i['dur'] - 2.5 * med) * 3, 1)
        items.sort(key=lambda i: -i['score'])
        good = [i for i in items if i['snr'] >= 18 and not i['clipped']] or items[:1]
        for rank, i in enumerate(good[:keep], 1):
            i['file'] = f'{name}_{rank}.m4a'
        for i in items:
            report.append({k: v for k, v in i.items() if not k.startswith('_')} | {'kept': 'file' in i})
        if dry: continue
        for i in good[:keep]:
            seg = i['_seg']
            with tempfile.NamedTemporaryFile(suffix='.wav') as t:
                with wave.open(t.name, 'wb') as w:
                    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(seg, -1, 1) * 32767).astype('int16').tobytes())
                # Noise cleanup: high-pass for rumble, spectral denoise tuned to this recording's measured noise floor.
                nf = max(-80, min(-30, floor))
                clean = subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', t.name, '-af', f'highpass=f=90,afftdn=nr=12:nf={nf:.0f}:tn=0', '-f', 'wav', '-'], capture_output=True, check=True).stdout
            with tempfile.NamedTemporaryFile(suffix='.wav') as t2:
                t2.write(clean); t2.flush()
                vd = subprocess.run(['ffmpeg', '-i', t2.name, '-af', 'volumedetect', '-f', 'null', '-'], capture_output=True, text=True).stderr
                pk = float(vd.split('max_volume:')[1].split('dB')[0])
                gain = -3 - pk
                dur = len(seg) / SR
                subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', t2.name, '-af', f'volume={gain:.2f}dB,afade=t=in:d=0.01,afade=t=out:st={max(0, dur - 0.18):.2f}:d=0.18', '-c:a', 'aac', '-b:a', '96k', os.path.join(outdir, i['file'])], check=True)
    json.dump(dict(noise_floor_db=round(floor, 1), takes=report), open(os.path.join(outdir, 'report.json'), 'w'), indent=1)
    for r in report:
        print(f"{r['name']:20s} take {r['take']} {r['dur']:4.1f}s snr {r['snr']:5.1f} peak {r['peak']:5.1f} clip {r['clipped']} score {r['score']:5.1f} {'-> ' + r['file'] if r.get('kept') and 'file' in r else 'dropped'}")

main()
