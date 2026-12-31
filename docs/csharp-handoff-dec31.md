# Paid Leave PD · Claude handoff for December 31, 2026

**Start from [this handoff branch](https://github.com/NoLipLearning/modding/tree/chatgpt/csharp-profiler).** It contains the A3 code at `667ec2cfec084de1ffc150d814d367dc1ccc651e` plus the handoff, focused lint fix and M1 capture tool. No need to combine the earlier PRs again. The [port checklist](csharp-port-checklist.md) tracks 765 files. Of those, 574 are unstarted, 111 partial, 21 reserved and 59 excluded. None have cleared both comparison and Unity review.

## First things to do

1. Fetch current branch tips and check for overlap before each job. Keep existing branches intact. Use a new `chatgpt/` branch and a draft PR for each job. Do not merge, force-push, rename or delete branches.
2. The six comparison-script errors are fixed on this branch. Leave the inherited TypeScript errors untouched. Reproduce the checks from [port-tests](../tools/unity/port-tests/README.md).
3. Review the open A1–A3 work with Eric. **A1 and A2 have no live renderer hookup or launch flags.** The A3 comparison is Editor-only. Do not mistake the old visuals in the player for a C# test. No Unity Editor, Unity co-op or paired gameplay captures ran here.
4. For a switchover, compare the same recording, seed, tick and camera or measure sound, check speed and memory, then get Eric's Unity approval. Keep the old path selectable until the finish line. Preserve reference bugs and report them. Record intentional divergences in `docs/csharp-differences.md`.
5. [M1 capture tool](../tools/unity/m1/README.md) is ready for an Editor check. The ClearScript smoke test passed. Wait for Eric’s busy-call JSON and frames.csv before continuing. V8 source locations cover only part of the heap. Keep raw heap snapshots private. The walker investigation and Stage 4 ranking are still pending.

## Comparison lint follow-up

Claude, skip the six Node import fixes listed below. They are already included here. Focused ESLint went from six errors to zero. Both standalone builds passed with zero warnings. All 930 water frames, 60 pellet frames, six glass layouts, cloth checks and 1,198 dent vertices passed again. No runtime code changed.

Water timing reversed on this run (105.75 ms C# vs 90.44 ms Node). The earlier run favored C#. Repeat under controlled conditions before switching. The full repo and Unity Editor were not rerun for this follow-up.

## Earlier CI and outstanding failures

All eight unit and QA test shards passed on each of PRs #647–652. The lint job and aggregate QA check failed on all six. [Latest lint log](https://github.com/NoLipLearning/modding/actions/runs/52892181807/job/163746616188) · [earlier baseline](https://github.com/NoLipLearning/modding/actions/runs/52855755636/job/163624458167)

| File | Problem and next action |
| --- | --- |
| `tools/unity/port-tests/frozen.mjs` | Fixed here with URL from node:url. |
| `tools/unity/port-tests/hits.mjs` | Fixed here with performance from node:perf_hooks. |
| `tools/unity/port-tests/water.mjs` | Fixed here with performance from node:perf_hooks and Buffer from node:buffer. |
| `packages/client/src/render/raccoonRig.ts` | Inherited prefer-const on line 342. Leave the reference untouched. |
| `packages/unity/bridge/ui/body.ts` | Inherited triple-slash directive on line 1. Leave the reference untouched. |

Local Job 1 typecheck and browser build passed. The timed laterCalls test failed locally but its assertions passed separately on 57 offers. The browser suite timed out waiting for the shift-start sound at audio.spec.ts line 85 after two passes and one skip. The remaining 212 did not run. GitHub's eight shards do not cover that browser run.

## What is in the stack

| Draft | Delivered and tested | What remains |
| --- | --- | --- |
| [#647](https://github.com/NoLipLearning/modding/pull/647) | Job 0 inventory and branch audit | Already carried into #648. Keep counts current. |
| [#648](https://github.com/NoLipLearning/modding/pull/648) | Job 1 combined viewmodel, drones, building doors and the standalone native experiment. 12 C# entry points and 64 flag combinations passed outside Unity. | In Unity compare `--native-viewmodel`, `--native-drones`, `--native-doors` against corresponding `--old-*` switches. Old wins when both are present. |
| [#649](https://github.com/NoLipLearning/modding/pull/649) | Job 2 [comparison command](../packages/native-sim/README.md#job-2-comparison). Three traffic-stop seeds, 90 hybrid ticks. Deliberate yaw change detected at tick 3. | Paired PNGs must come from external captures. Node still computes both hashes and supplies most fields. Full RNG order and independent world stepping remain open. |
| [#650](https://github.com/NoLipLearning/modding/pull/650) | A1 WaterGrid.cs, WaterSurface.cs and LensDrops.cs. 930 frames compared byte for byte. | Native mesh and material hookup, water cuts, lens shading, live and replay pictures. Leave airborne water on the existing Billows path. |
| [#651](https://github.com/NoLipLearning/modding/pull/651) | A2 PelletTrails.cs, HitSurfaces.cs and CarPanes.cs. 60 trail frames, seven cloth passes, six pane layouts, 1,198 dent vertices. | Full pellet event handling, cloth intersections and shader, mesh binding and visuals. Only front-pane break and rewind tested. |
| [#652](https://github.com/NoLipLearning/modding/pull/652) | A3 TownTrack.cs and TownAudition.cs. All 18 sounds and walk passed tolerances. Phone had the largest waveform error at 12.5%. Source switching checked 43,930,624 samples. | Use an empty Play Mode scene per the [listening instructions](../tools/unity/port-tests/README.md). Keep 371-sample generation chunks to preserve rounding. The live level view directly starts TS sound zones. Starting both would double ambience. |

## Boundaries and benchmark

The [frozen reference](https://github.com/NoLipLearning/modding/tree/reference/typescript) is `f796a634cb80666fb106ec8de1d876f34fde5483`. Never push to it. Keep the original TS, standalone browser and Node paths intact. No new bridge or TS outside comparison tests. ClearScript remains in the player. No gameplay defaults changed in these jobs.

Respect Claude's reserved work in `claude/project-thread-ev4um2` (crashes, smoke, rain, spray, torn flesh), `claude/project-thread-ldsxv4` (brawl pulls and grab), and `claude/unity-car-people` (runovers). Also recheck `claude/unity-car-wheels` for impacts and `claude/real-hits-and-sounds` for hit stars. See the [protected file list](csharp-port-checklist.md#source-checks-and-holds). Use recorded results for blocked dependencies.

For M1, repeat `sh packages/native-sim/benchmark.sh` on an idle machine. Earlier walker medians were 64.7 ms Node and 84.1 ms C# with peak process memory of 229,208 and 44,176 KiB respectively. Other tests ran concurrently. These are preliminary process measurements, not Unity frame timings.
