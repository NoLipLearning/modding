# Plan 17: testing, Mac feel check (Dec 14, 2026)

Research only, no game code. Full reasoning and the debate: research/testing-and-bloat-2026-12-14.md in the project files.
## Final recommendation (build order)
1. **A. Tag slow tests, nightly for them** (cloud, Sonnet, small). Full local run ~7 min to ~2 min.
2. **M. Mac "feel check": `npm run feel`** (Mac Claude Code, Sonnet high). One command, under 2 minutes, real Chrome with GPU (`PW_GPU=1`, already wired in tools/mac-playtest.sh, still unverified on the Mac: verify first):
   - Scripted fixed-seed route through 3 scenes (a traffic stop, an indoor call, a shootout) using the existing proof-scene machinery.
   - Screenshots at fixed moments, compared to saved "good" pictures with a tolerance; differences shown as a before/after sheet for Eric. Never fails on tiny pixel noise.
   - Frame time (95th percentile slowest frames) and graphics/JS memory after each scene (reuses `__ci.stats().memory`); fail on a budget or on growth call after call (the earlier leak check).
   - Sound ledger vs expected cues for each scene (missing or doubled; reuses `__ci.sound.summary()`).
   - Run it only on PRs that touch client files, and when Eric asks.
3. **B. Shared invariants** in qa and chaos (cloud, Sonnet).
4. **C. Golden replay, small readable summary** (cloud, Sonnet high).
5. **E. Browser-file coverage list, then prune true duplicates** (needs Eric to see the list).
6. **D. Dead-code sweep, split app.ts/play.ts during plan 16** (when convenient).

Plan 16 can start after step 1. Steps 2-4 run beside it.

## Mac setup notes (for Claude Code on the Mac)
- Do not run chaos at 200 runs and the Mac feel check at once; one long thing at a time.
- Before building M: run `PW_GPU=1 npm run proof -- person` and confirm it really uses the GPU; if not, set PW_GPU=0 and tell Eric the numbers are software-rendered.
- Eric's rules still apply: no long browser runs, before/after pictures before anything visual goes into the game, `npm run qa` before merge.

## Update after debate round 2 (Dec 14)
## Changes to the recommendation
1. **Golden replay is parked** (not cancelled). Build it only if a bug gets past invariants + qa that a replay would have caught. This removes the autopilot-accept risk.
2. **Invariants move into step 1** with the slow-test tagging (small, cloud, Sonnet).
3. **`npm run feel` starts WARN-ONLY** for its first weeks (prints a report and pictures, never blocks a merge) until we see it is stable, so flaky results cannot train people to ignore red. It first proves the GPU path.
4. **feel scope grows a little, cheap:** scenes = traffic stop, indoor call, shootout, + crowded street with cars (once plan 16 adds townies/traffic) + HUD/menu; also logs longest frame, hitch count, time to playable, first-sound delay, GPU name (flag software rendering), and a 10 s clip per scene for Eric. Run it at the end of each plan-16 phase and on request, not on every client PR.
5. **Browser-test pruning waits** until feel has run stably for a while.
6. **Eric's 5 minutes of real play before a merge group** stays the main feel check. Add one test per real bug that escapes.
7. Plan 16 can start right after step 1.

## Final build order
1. A + B: tag slow tests (nightly) and shared invariants in qa/chaos (cloud, Sonnet).
2. M: Mac `npm run feel`, warn-only (Mac Claude Code, Sonnet high). Verify PW_GPU first.
3. Start plan 16. Run feel at the end of each phase.
4. Later, only if needed: golden replay (C), browser-test coverage list then pruning (E), dead-code sweep (D).

This replaces the build order above: golden replay parked, invariants in step 1, feel check warn-only.
