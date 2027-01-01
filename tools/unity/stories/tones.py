"""tones.py <film>...: is a player's hum on it? (host 440 Hz, guest 620 Hz, half a second on and half a second off; coop.sh)

How much that pitch goes up and down once a second, next to how much it does so at other speeds. Speech and shots have no such
beat: about 1 to 3 without a hum, far more with one. It hears each film's last 12 seconds.
"""
import array, cmath, math, os, statistics, subprocess, sys

RATE, STEP = 8000, 400

for path in sys.argv[1:]:
    ffmpeg = os.environ.get("FFMPEG", "ffmpeg")
    raw = subprocess.run([ffmpeg, "-loglevel", "error", "-sseof", "-12", "-i", path, "-ac", "1", "-ar", str(RATE), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    x = array.array("f", raw)
    said = []
    for who, pitch in (("host", 440), ("guest", 620)):
        turn = [cmath.exp(-2j * math.pi * pitch * i / RATE) for i in range(STEP)]
        level = [abs(sum(x[at + i] * turn[i] for i in range(STEP))) / STEP for at in range(0, len(x) - STEP, STEP)]
        level = level[: len(level) // 20 * 20]
        beat = lambda hz: abs(sum(v * cmath.exp(-2j * math.pi * hz * i * STEP / RATE) for i, v in enumerate(level))) / len(level)
        others = statistics.median(beat(n / 12) for n in range(5, 40) if n % 12)
        said.append(f"{who} {beat(1) / others:.1f} (level {beat(1) * 1e4:.1f})")
    print(os.path.basename(path), ", ".join(said))
