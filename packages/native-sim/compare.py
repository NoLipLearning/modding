"""Run the frozen Node recorder and current native probe against one recorded tape."""
import argparse
import hashlib
import html
import json
import math
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import time

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
PIN = 'f796a634cb80666fb106ec8de1d876f34fde5483'
SOURCES = ['packages/sim/src', 'packages/sim/test/content.ts', 'packages/shared/src',
           'packages/shared/package.json', 'packages/sim/package.json',
           'packages/native-sim/record.mjs', 'content']
DIGEST = 'b525809dd5566ea95815f8ebf49d3c84413081d090dffec132a0c834cee2ce09'


def digest(root):
    h = hashlib.sha256()
    for name in SOURCES:
        src = root / name
        for path in sorted(src.rglob('*') if src.is_dir() else [src],
                           key=lambda p: p.as_posix()):
            if path.is_file():
                h.update(path.relative_to(root).as_posix().encode() + bytes(1))
                h.update(hashlib.sha256(path.read_bytes()).digest())
    return h.hexdigest()


def stage(dest):
    # Prefer the pinned Git object even when the checkout contains later edits.
    if shutil.which('git') and subprocess.run(
            ['git', 'cat-file', '-e', PIN + '^{commit}'], cwd=ROOT,
            stderr=subprocess.DEVNULL).returncode == 0:
        archive = dest / 'rules.tar'
        subprocess.run(['git', 'archive', '-o', archive, PIN, '--', *SOURCES],
                       cwd=ROOT, check=True)
        subprocess.run(['tar', '-xf', archive], cwd=dest, check=True)
        archive.unlink()
    else:
        # Also support an exported snapshot, but only with identical file bytes.
        for name in SOURCES:
            src = ROOT / name
            (dest / name).parent.mkdir(parents=True, exist_ok=True)
            (shutil.copytree if src.is_dir() else shutil.copyfile)(src, dest / name)
    if digest(dest) != DIGEST:
        raise ValueError('Frozen sources unavailable or changed. Fetch origin reference/typescript.')
    scope = dest / 'node_modules/@ci'
    scope.mkdir(parents=True)
    if sys.platform == 'win32':
        subprocess.run(['cmd', '/c', 'mklink', '/J', scope / 'shared',
                        dest / 'packages/shared'], check=True)
    else:
        (scope / 'shared').symlink_to(dest / 'packages/shared', target_is_directory=True)


def validate(tape, call, seed):
    data = json.loads(tape)
    if not isinstance(data, dict) or data.get('call') != call or type(data.get('seed')) is not int or data['seed'] != seed:
        raise ValueError('Tape call or seed mismatch')
    frames = data.get('inputs')
    if not isinstance(frames, list) or not frames or abs(seed) > 2**53 - 1:
        raise ValueError('Expected a nonempty inputs array and a safe integer seed')
    for tick, frame in enumerate(frames, 1):
        yaw = frame.get('yaw') if isinstance(frame, dict) else None
        if type(yaw) not in (float, int) or not math.isfinite(yaw):
            raise ValueError(f'Missing or invalid yaw at tick {tick}')
    return len(frames)


def measure(command, cwd, diff=False):
    start = time.perf_counter()
    result = subprocess.run(command, cwd=cwd, capture_output=True, text=True)
    ms = round((time.perf_counter() - start) * 1000, 2)
    if diff and result.returncode == 1:
        match = re.fullmatch(r'tick (\d+) (.+)', result.stdout.strip(), re.S)
        if match:
            return {'tick': int(match[1]), 'detail': match[2]}
    if result.returncode:
        raise RuntimeError(result.stderr or result.stdout or 'Failed to run ' + command[0])
    if diff:
        return None
    return {'wallMs': ms, 'peakBytes': int(result.stdout.splitlines()[-1])}


def pictures(manifest, report, output):
    pair = json.loads(manifest.read_bytes())
    fields = ('call', 'seed', 'inputSha256', 'tick', 'camera')
    left, right = pair['reference'], pair['candidate']
    if any(left[k] != right[k] for k in fields) or any(left[k] != report[k] for k in fields[:3]):
        raise ValueError('Capture metadata mismatch')
    if type(left['tick']) is not int or not 0 <= left['tick'] <= report['ticks'] or not left['camera']:
        raise ValueError('Invalid capture tick or camera')
    try:
        from PIL import Image
    except ImportError as exc:
        raise ValueError('Install Pillow to validate the optional screenshots') from exc
    for side in ('reference', 'candidate'):
        src = manifest.parent / pair[side]['file']
        saved = output / (side + '.png')
        shutil.copyfile(src, saved)
        with Image.open(saved, formats=['PNG']) as image:
            image.verify()
        with Image.open(saved, formats=['PNG']) as image:
            image.load()
    return {k: left[k] for k in ('tick', 'camera')}


def compare(call, seed, tape, output, captures=None):
    raw = tape.read_bytes()
    ticks = validate(raw, call, seed)
    output.mkdir(parents=True, exist_ok=False)
    report = dict(reference=PIN, call=call, seed=seed, ticks=ticks,
                  inputSha256=hashlib.sha256(raw).hexdigest(),
                  scope='Hybrid. C# supplies seed, clock, direct yaw and initial cast traits/RNG. '
                        'Frozen Node supplies other fields and both hashes. RNG call order and visual parity are unverified.')
    if captures:
        report['captures'] = pictures(captures, report, output)
    subprocess.run(['dotnet', 'build', 'Tests', '-c', 'Release', '--nologo'], cwd=HERE, check=True)
    dll = ['dotnet', HERE / 'Tests/bin/Release/net8.0/Tests.dll']
    # Stage beneath the repo for npm dependency resolution. No worktree or branch changes.
    with tempfile.TemporaryDirectory(dir=HERE) as tmp:
        root = Path(tmp)
        stage(root)
        work = root / 'trace'
        work.mkdir()
        (work / 'inputs.json').write_bytes(raw)
        node = ['node', '--import', 'tsx', '--input-type=module', '-e',
                "await import('./packages/native-sim/record.mjs'); console.log(process.resourceUsage().maxRSS * 1024)",
                '--', 'record.mjs', work, call, str(seed)]
        report['nodeReference'] = measure(node, root)
        report['nativeProbe'] = measure([*dll, work, 'emit-profile'], root)
        report['nodeWithNativeFields'] = measure(node, root)
        report['firstDifference'] = measure([*dll, work, 'report'], root, diff=True)
    status = 'First difference' if report['firstDifference'] else 'No hybrid differences'
    info = json.dumps(report, ensure_ascii=True, indent=2)
    (output / 'report.json').write_text(info + '\n', encoding='utf8')
    page = '<!doctype html><meta charset=utf-8><title>Native comparison</title>'
    page += '<style>body{font:16px system-ui;margin:3%}pre{white-space:pre-wrap}section{display:flex}figure{margin:0;width:50%}img{width:100%}</style>'
    page += f'<h1>{status}</h1><pre>{html.escape(info)}</pre>'
    if captures:
        page += '<section><figure>Reference<img src="reference.png"></figure><figure>Candidate<img src="candidate.png"></figure></section>'
    (output / 'report.html').write_text(page, encoding='utf8')
    print(info)
    return int(bool(report['firstDifference']))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('call')
    parser.add_argument('seed', type=int)
    parser.add_argument('tape', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--captures', type=Path)
    try:
        sys.exit(compare(**vars(parser.parse_args())))
    except (OSError, RuntimeError, ValueError, KeyError, TypeError, SyntaxError, subprocess.CalledProcessError) as error:
        parser.error(str(error))
