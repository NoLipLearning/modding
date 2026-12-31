#!/bin/sh
set -eu
cd "$(dirname "$0")/../../.."
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
node -e 'const {createRequire} = require("node:module");
createRequire(require.resolve("tsx"))("esbuild").buildSync({
  entryPoints:["packages/client/src/render/water/waterGrid.ts"],
  globalName:"water", bundle:true, outfile:process.argv[1]
})' "$work/grid.js"
dotnet run --project tools/unity/m1 -c Release -- "$work/grid.js" "$work"
python3 -B - "$work" <<'PY'
import sys
from pathlib import Path
sys.path.insert(0, "tools/unity/m1")
from report import summarize

full, short = sorted((summarize(p) for p in Path(sys.argv[1]).glob("M1-*")),
                     key=lambda r: -r["frames"])
assert short["frames"] == 1 and "heap" not in short and short["warnings"]
assert full["frames"] == 600 and not full["warnings"], full["warnings"]
assert full["first_tick"] == 1 and full["last_tick"] == 600
assert full["draw_ms"]["mean"] > 0 and full["interval_ms"]["mean"] > 0
assert full["v8_used_bytes"]["peak"] > 0
assert sum(r["self_samples"] for r in full["cpu_by_file"]) == full["samples"]
grid = "packages/client/src/render/water/waterGrid.ts"
assert any(r["file"] == grid for r in full["cpu_by_file"])
h = full["heap"]
assert h["source_location_shallow_bytes"][grid] > 0
assert sum(h["source_location_shallow_bytes"].values()) + h["other_or_unlocated_bytes"] == h["total_shallow_bytes"]
print("PASS 600 frames, WaterGrid CPU and heap locations, totals, early tick reset")
PY
