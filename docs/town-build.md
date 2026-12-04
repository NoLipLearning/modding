# Town rebuild: guard rails and baseline

The town (the patrol map, `content/levels/neighborhood.json`) is being rebuilt in small steps
following the town plan. This page lists the checks every step must keep green and the facts the
plan asked to confirm first.

## Checks

- `packages/shared/test/town.test.ts`: every call's points exist at every site of its kind; nothing
  solid stands in a lane (cars parked at the kerb are fine); no scene point is inside anything solid;
  street dressing keeps 3.5 m from scene points and stays off roads; walk loops are on pavement and
  traffic routes on roads; the dressed town is identical every time it is built (co-op players match).
- `packages/client/e2e/townBudget.spec.ts`: 13 fixed viewpoints on Low and High. Draw calls may grow
  to 1.5x the baseline, triangles by 200k, lights by 6. Baseline: `e2e/town-baseline.json`.
  `TOWN_BASELINE=write` records a new one; `TOWN_SHOTS=<dir>` saves a screenshot per viewpoint.
- `npx tsx tools/town-map.ts out.png` draws the town from above as the game builds it.

The `ms` numbers in the baseline come from the software renderer the tests run on. They only compare
against each other, never against a real graphics card.

## Facts confirmed before building

- **Calls pick a site by kind** with the shift's random numbers (`sim/shift.ts`). A second site of a
  kind adds variety straight away. Story cases also ask by kind, not by a fixed address.
- **Saved clips are video files**, so changing the level never breaks an old clip.
- **The Daily** only stores the score, so a changed town changes how future Dailies play, not old results.
- **The dressing** (`decorateLevel`) uses one random stream seeded by the level id. Adding a house or a
  pavement moves the bins and mailboxes after it. That is fine: every player builds the same town.
- **The HUD clock** comes from the call's `clock` (default 02:14). Three story calls are set in the
  day (`case-mailbox-bandit` 14:22, plus the shoplifter and person-in-crisis skies).
- **28 lines in call files say "tonight"** or similar, so day shifts need those calls kept to night or
  given neutral wording (step 14).
- **The middle street** is "Oak St" in the level and "Alder Street" in voiced lines; the signs change
  to Alder in step 3.
- Two streetlights stood inside the Oak and Cedar crossings. They moved a few metres onto the
  pavement (the lane test caught them).

## Building kit decision

Yes to a compact `lot` entry and a `shopfront` prop that the dressing step expands, instead of
hand-writing hundreds of boxes into the level file. They arrive with the first step that needs them.
