# NEXT: the one list (from the Dec 21, 2026 roadmap)

Full roadmap: https://claude.ai/artifact/BJKeJoNqSN5WEvFPMRD15i

## Rules
- Take the top unchecked item for your builder (Claude or ChatGPT). Nothing else.
- Check your work once against its "done when" line, then stop. Anything new you notice goes under **Parked** below. Do not build it.
- Locked places/areas reopen only for a bug that breaks them or a frame-rate drop.
- Eric can ask for anything any time. Answer within a day: **now** (under a day, touches nothing locked), **after item N** (say how dates move) or **parked**.
- One builder per feature: Claude specs, ChatGPT builds content, Claude checks and merges. Content PRs say how they were voiced, tested and kept within the draw-call budget.
- Detail PRs add no net draw calls (town baseline is a ceiling).
- Only Eric and the weekly Opus re-plan add or reorder items.

## Now (Stage 1, Dec 22 - Jan 4)
- [ ] 1. Green merge gate: `qa:fast` (~60 s) on merges, full qa nightly; failing tests fixed or deleted; car-through-person and brain hash fixed; PRs 267/301 closed, 257 decided. **Done when:** 0 failing tests, qa:fast <= 90 s, 3 green days. (Claude)
- [ ] 2. Play goes straight into the 15-minute first shift; call list under "Pick a call". **Done when:** Play to first call < 60 s. (Claude)
- [ ] 3. Review leads with the story; letter grade small and hidden on the first shift; top 2 "what moved it" with the fix; no score numbers change. **Done when:** no review shows F without a visible cause. (Claude)
- [ ] 4. Eric runs `tools/mac-playtest.sh` once; refresh town baseline; perf pass (instancing, per-block merge, distance culling, window lights to emissive). **Done when:** 45 fps on Eric's Mac at shift start. (Eric, then Claude)
- [ ] 5. ChatGPT, in parallel: 12 call-tied gags + 4-5 landmarks from Claude's one-page specs. **Done when:** each passes its spec, screenshots locked, net draw calls <= 0.

## Next (Stage 2, Jan 5 - Feb 1)
Scene reacts to chaos (crowd, yelps, Dozer) · 20-min shifts ending on a big call, driving <= 15%, waiting <= 20% · 5 hero places + one joke in the 6 most-visited interiors (after perf) · district lighting grade · voice first-shift paths and chaos reactions.

## Then
Stage 3 friends test Feb 2 - Mar 8 (pass: 3 of 5 finish shift 1 unaided, 3 of 5 say funny, menu quits < 30%, 60% of shifts finished). Stage 4: RC Apr 5, Next Fest registration Apr 25, demo May 24, Next Fest Jun 14-21.

## Parked
Horde growth, spike strip expansion, cartel interiors, plan 16 M2/M3 and car steps, 4 free parcels, church/trailer/landmark interiors, clutter density and interior variety rules, day/night, weather, foliage, new meta, women suspects, Electron, secrets beyond the 12 gags, unvoiced lines off the first-shift path.
