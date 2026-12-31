"""Summarize one local ClearScript capture with the Python standard library."""
import argparse
import bisect
import csv
import json
import math
from collections import Counter
from pathlib import Path


def summarize(folder):
    with (folder / "frames.csv").open(encoding="utf-8-sig") as stream:
        frames = list(csv.DictReader(stream))
    cpu = json.loads((folder / "busy.cpuprofile").read_text(encoding="utf-8-sig"))
    starts, names = [], []
    for line in (folder / "modules.tsv").read_text(encoding="utf-8-sig").splitlines():
        number, path = line.split("\t")
        starts.append(int(number))
        names.append(path)

    def module(line):
        i = bisect.bisect_right(starts, line) - 1
        return names[i] if i >= 0 else "[unmapped bundle]"

    ids, scripts = {}, set()
    for node in cpu["nodes"]:
        frame = node["callFrame"]
        if frame["url"].replace("\\", "/").split("/")[-1] == "game.js":
            scripts.add(int(frame["scriptId"]))
            name = module(frame["lineNumber"])
        else:
            name = "[other scripts or runtime]"
            if frame["functionName"] in ("(idle)", "(program)", "(garbage collector)"):
                name = frame["functionName"]
        ids[node["id"]] = name
    hits = Counter(ids[s] for s in cpu.get("samples") or [])
    total = sum(hits.values())
    report = dict(frames=len(frames), first_tick=int(frames[0]["tick"]),
                  last_tick=int(frames[-1]["tick"]), samples=total,
                  bundle_markers=len(starts), warnings=[])
    if len(frames) != 600:
        report["warnings"].append("Partial or test capture")
    if not scripts or not starts or not any(hits[path] for path in names):
        report["warnings"].append("No CPU samples mapped to bundle files")
    if report["first_tick"] == report["last_tick"]:
        report["warnings"].append("Simulation tick did not advance")
    for key in ("interval_ms", "draw_ms"):
        values = sorted(float(r[key]) for r in frames)
        report[key] = dict(mean=sum(values) / len(values),
                           p95=values[math.ceil(.95 * len(values)) - 1], peak=values[-1])
    for key in ("v8_used_bytes", "managed_bytes", "unity_allocated_bytes"):
        values = [int(r[key]) for r in frames if r[key]]
        report[key] = dict(first=values[0], last=values[-1], peak=max(values))
    report["cpu_by_file"] = [
        dict(file=name, self_samples=n, percent_of_all_samples=round(100 * n / total, 3))
        for name, n in hits.most_common()
    ]

    snapshot = folder / "end.heapsnapshot"
    if snapshot.exists():
        with snapshot.open(encoding="utf-8-sig") as stream:
            heap = json.load(stream)
        meta = heap["snapshot"]["meta"]
        fields, loc = meta["node_fields"], meta["location_fields"]
        sizes = heap["nodes"][fields.index("self_size")::len(fields)]
        by_file, seen = Counter(), set()
        locations = heap["locations"]
        for i in range(0, len(locations), len(loc)):
            if locations[i + loc.index("script_id")] not in scripts:
                continue
            index = locations[i + loc.index("object_index")] // len(fields)
            if index not in seen:
                by_file[module(locations[i + loc.index("line")])] += sizes[index]
                seen.add(index)
        report["heap"] = dict(total_shallow_bytes=sum(sizes),
                              other_or_unlocated_bytes=sum(sizes) - sum(by_file.values()),
                              source_location_shallow_bytes=dict(by_file.most_common()))
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    print(json.dumps(summarize(parser.parse_args().folder), indent=2))
