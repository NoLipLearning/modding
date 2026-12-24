"""Reads a recording made by `tape.mjs` and says what a player would complain about: `python3 tools/audio-scan/mix.py DIR/name [...]`.

Each voice line: how loud it reaches the speakers, how far it stands over everything else at that moment, whether it was cut.
The whole tape: flat-topped samples, sudden jumps, how loud it gets, seconds of near silence. Needs numpy only."""
import json, sys
import numpy as np

DB = lambda p: 10 * np.log10(np.maximum(p, 1e-12))


def biquad(b, a, z):
    return (b[0] + b[1] * z + b[2] * z * z) / (1 + a[0] * z + a[1] * z * z)


def weigh(rate, n):
    # The ear's weighting that tools/line-lengths.ts sets every voice's level by (ITU-R BS.1770), so the two agree.
    z = np.exp(-2j * np.pi * np.fft.rfftfreq(n, 1 / rate) / rate)
    k, q, h = np.tan(np.pi * 1681.974 / rate), 0.70718, 10 ** (4 / 20); m = h ** 0.49967; d = 1 + k / q + k * k
    shelf = biquad([(h + m * k / q + k * k) / d, 2 * (k * k - h) / d, (h - m * k / q + k * k) / d], [2 * (k * k - 1) / d, (1 - k / q + k * k) / d], z)
    k, q = np.tan(np.pi * 38.135 / rate), 0.50033; d = 1 + k / q + k * k
    return np.abs(shelf * biquad([1, -2, 1], [2 * (k * k - 1) / d, (1 - k / q + k * k) / d], z)) ** 2


def power(x, rate, hop):
    n = len(x) // hop; fr = x[: n * hop].reshape(n, hop)
    win = np.hanning(hop); sp = np.abs(np.fft.rfft(fr * win, axis=1)) ** 2 * weigh(rate, hop)
    return sp.sum(1) * 2 / (hop * np.sum(win ** 2))


def load(path):
    j = json.load(open(path + '.json')); x = np.fromfile(path + '.f32', np.float32).reshape(-1, 7)
    return j, x


def lines(j, x):
    """Every spoken line with what was heard of it."""
    r = j['rate']; hop = r // 20
    p = lambda s: power(s, r, hop)
    out = p(x[:, 0]) + p(x[:, 1])
    voice = p(x[:, 4]) + p(x[:, 5]); radio = 2 * p(x[:, 6])
    rest = p(x[:, 2] - x[:, 4] - x[:, 6]) + p(x[:, 3] - x[:, 5] - x[:, 6])
    got = []
    says = [e for e in j['ledger'] if e['kind'] == 'clip']
    for e in says:
        a = int((e['wall'] - j['t0']) * 20); b = a + max(1, int(e['seconds'] * 20))
        if a < 0 or a >= len(out): continue
        mine, other = (radio, voice + rest) if e['bus'] == 'radio' else (voice, radio + rest)
        m = mine[a:b]
        if not len(m): continue
        on = m > m.max() * 0.03
        # Heard until: the last loud moment, against how long it should last.
        last = np.flatnonzero(on)[-1] + 1 if on.any() else 0
        full = b <= len(out)
        got.append(dict(t=round(e['wall'] - j['t0'], 1), who=e['speaker'], slot=e.get('slot'), text=e['text'], dist=e.get('distance'), muffled=e.get('muffled'),
            gain=e.get('gain'), sec=round(e['seconds'], 2), out=round(float(DB(out[a:b][on].mean())), 1), voice=round(float(DB(m[on].mean())), 1),
            over=round(float(np.median(DB(m[on]) - DB(other[a:b][on]))), 1), buried=round(float((DB(m[on]) < DB(other[a:b][on]) + 3).mean()), 2),
            heard=round(last / 20 / e['seconds'], 2) if full else None))
    return got, dict(out=out, voice=voice, radio=radio, rest=rest)


def main():
    for path in sys.argv[1:]:
        j, x = load(path); got, p = lines(j, x); r = j['rate']
        spk = x[:, :2]; peak = np.abs(spk).max()
        d = np.abs(np.diff(spk[:, 0])); hop = r // 20
        pre = np.abs(x[:, 2:4]).max(1)
        print(f"== {path.split('/')[-1]}: {len(x) / r:.0f} s, loudest sample {peak:.2f}, over full: {int((np.abs(spk) > 1).sum())}, before the limiter {pre.max():.1f}, over 2.0 for {(pre > 2).mean() * 100:.1f}% of the time")
        quiet = DB(p['out']) < -75
        run = best = at = 0
        for i, q in enumerate(quiet):
            run = run + 1 if q else 0
            if run > best: best, at = run, i
        print(f"   middle loudness {np.median(DB(p['out'])):.1f} dB, loudest 5% {np.percentile(DB(p['out']), 95):.1f}, longest dead silence {best / 20:.1f} s (ends {at / 20:.0f} s)")
        for g in got:
            flag = ''.join(['  BURIED' if g['over'] < 6 else '', '  CUT' if g['heard'] is not None and g['heard'] < 0.8 else ''])
            print(f"   {g['t']:6.1f} {g['who']:9} {str(g['dist'] or ''):>5} m out {g['out']:6.1f} over rest {g['over']:5.1f} heard {g['heard']} {g['text'][:60]}{flag}")
        json.dump(got, open(path + '.lines.json', 'w'))


if __name__ == '__main__': main()
