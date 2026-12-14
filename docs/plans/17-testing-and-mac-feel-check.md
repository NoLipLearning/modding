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
