# Plan 17: leaner testing and the Mac feel check

Written Dec 14, 2026. Eric's ask: a better way to test than the chaos bot alone, and worry about code bloat. Research and the full three-way debate: `research/testing-and-bloat-2026-12-14.md` in the project files.

**Finding:** the code is not bloated (about 81k game lines, 0.24% copy-paste, about 130 unused exports). The tests are slow and overlap: `npm run qa` takes about 70 s, the full unit suite about 7 min (four files are about 60% of it), and 77 browser files are too slow for the cloud.

**Rules for every step:** one small PR each; `npm run qa` must pass before merge; do not delete or weaken any test; no game behaviour changes; Sonnet medium unless marked.

## Step 1 (cloud, Sonnet): slow tests nightly + always-on invariants

**1a. Tag slow tests.**
- Slow files (seconds, single thread, Dec 7): `cast.test.ts` "200 seeded calls" 254, `fightFeel.test.ts` "across every call" 203, server `soak.test.ts` 130, `silence.test.ts` 57. Re-measure first with `npx vitest run --reporter=json --outputFile=/tmp/t.json` and tag whatever is over 40 s.
- Add a `slow` Vitest project (or `.slow.test.ts` naming) so `npm test` skips them and `npm run test:slow` runs only them. Nothing is deleted or edited.
- The nightly check runs `npm test` plus `npm run test:slow`.
- Done when: `npm test` is about 2 min locally, `npm run test:slow` passes, qa passes, docs/testing.md has a short "three speeds" section.

**1b. Shared invariants.**
- Move the `sanity()` rules out of `packages/sim/src/chaos.ts` into one module (`packages/sim/src/invariants.ts`) used by chaos AND the qa bot. Run them every tick in `packages/sim/qa/`.
- Keep `outOfMap` and `carThroughPerson` as they are. Add: no NaN or Infinity in any position, health or money; nobody inside a wall; no dead person acting; no call stuck unfinished after its time limit.
- Each new rule gets one unit test that proves it can fail (feed it a bad state).
- Done when: qa still 164+ passing, chaos output unchanged on a clean run, new rules listed in docs/testing.md.

After step 1, plan 16 can start. Steps below run beside it.

## Step 2 (Mac, Claude Code on Eric's Mac, Sonnet high): `npm run feel`

Only the Mac has the real GPU, speakers and frame rate. Eric's rules: no long runs, no approval stops, before/after pictures for him.

**2a. Verify the GPU first.** Run `PW_GPU=1 npm run proof -- person` (tools/mac-playtest.sh already sets `PW_GPU=1`; never confirmed on the Mac). Report the graphics chip name. If it is software rendering, set `PW_GPU=0` and say so; every later number must be labelled with the chip.

**2b. Build `npm run feel`** (new `tools/feel.mjs`, reuse `tools/proof.mjs` scene setup, `__ci.stats().memory`, `__ci.sound.summary()`). Under 2 minutes:
- Fixed-seed scenes: a traffic stop, an indoor call, a shootout, and later a crowded street with cars (add when plan 16 brings townies/traffic) and a HUD/menu screen.
- Pictures at fixed moments, compared to saved good pictures with a tolerance (never pixel-exact). Output a before/after sheet for Eric.
- Per scene: 95th-percentile frame time, longest single frame, hitch count, memory after each call (growth call after call fails: the old leak check), time to playable, delay from trigger to first sound, voice clips loaded, and a 10 s screen clip.
- Sound ledger: expected cues against played cues (missing or doubled).
- Report always starts with the graphics chip name and flags a software-rendered run.
- **Warn-only for its first weeks:** prints the report and pictures, never blocks a merge. Switch individual checks to blocking only after they have been stable for a while and Eric agrees.
- Run it at the end of each plan-16 phase and when Eric asks, not on every PR.
- Done when: one command writes `feel-out/` (not committed), runs under 2 min, docs/testing.md explains how to read it.

## Later, only if needed (do not build now)
- **Golden replay: PARKED.** Debate result: the "accept new output" button gets pressed without reading and real bugs get accepted. Build it only if a bug gets past invariants + qa that a replay would have caught.
- **Browser-test pruning:** wait until `feel` has run stably. First list, per browser file, what it checks that the sim does not; Eric sees the list; only true duplicates go; the rest move to a manual full-browser command.
- **Dead-code sweep:** remove 4 old tools (`tools/call-table.ts`, `clip-samples.mjs`, `conversation-video.ts`, `town-map.ts`) and unused exports found by `npx knip` (about 90 values, 41 types). Keep `packages/desktop` files (false alarm; add a knip config).
- **Split `app.ts` (1,889 lines) and `play.ts` (1,390):** only while plan 16 touches them.

## Always
Eric's 5 minutes of real play before a merge group stays the main feel check. Every real bug that escapes gets one new test.
