# M1 busy-call capture

Needs Unity check. Use the current Unity project with its normal generated game.js. Keep the bundle unchanged during capture. Leave the old paths enabled for the baseline. Use a local single-player session without speed, video, audit or other profiler runs.

1. Enter Play Mode. Open a busy call, wait for loading to settle and find a view with several moving NPCs. Note the call, seed if available, camera, resolution, platform and active switches.
2. In the Inspector open the **Game** component's three-dot menu. Choose **M1 → Capture 600 frames and local heap snapshot**. Return focus to the game and keep playing. The snapshot can stall the Editor and needs free memory and disk space. For lighter repeats use **Capture 600 frames**.
3. Wait for **M1 capture saved in** in the Console. Copy that directory path. A tick reset or stopping Play Mode early can produce a partial capture. Repeat if interrupted or paused.
4. From the repo root run the following with Python 3. On Windows use `py -3` in place of `python3`.

```sh
python3 tools/unity/m1/report.py "PATH_FROM_CONSOLE" > m1-report.json
```

Send the JSON, frames.csv and your notes. Keep end.heapsnapshot private. It can include session data and strings from the game. Analyze locally on a machine with several times the snapshot size free in RAM. Keep busy.cpuprofile for local inspection in a CPU profile viewer. Delete local captures when finished.

## Reading the numbers

- interval_ms measures elapsed time between consecutive Stage.Draw returns, including waits and sampling overhead. draw_ms measures the existing draw and late call timer, including host work. Neither measures GPU time. Check tick progression and warnings before comparing runs.
- cpu_by_file counts self samples in the main V8 engine by function source line and esbuild module banner. Percentages include idle and runtime samples. Inlining and generated helpers can obscure attribution. Other engines and native Unity work need separate profiling.
- Memory counters show sampled levels every 30 frames and on the last frame. V8 used heap, managed memory and Unity allocated bytes overlap. Do not sum them. The optional snapshot follows the timed window. Shallow bytes only count objects with V8 source locations in the sampled bundle. Most objects may have no location. These figures cannot rank total memory ownership or allocation rates.
- Compare repeated captures of the same scene and settings. This is diagnostic tooling. A recorded reference comparison, walker investigation and Stage 4 ranking are still pending.

## Smoke test

On Linux x64 with npm dependencies installed, Node 22+, .NET 8 and Python 3, run `sh tools/unity/m1/test.sh`. This bundles the existing WaterGrid and exercises ClearScript, the capture writer and report parser. The harness uses step indices and process working set for the host callbacks. It does not measure Unity performance.
