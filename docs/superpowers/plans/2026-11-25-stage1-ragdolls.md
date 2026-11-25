# Stage 1 — Ragdolls Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** When the driver is tased, shot down, knocked over by a non-fatal hit, or taken down, his body becomes a fluid, floppy particle-and-stick ragdoll. The ragdoll lives in the sim, is recorded per tick, hits and wounds track it, the incident video replays it exactly, and there is a Realistic / Floppy / Ridiculous setting.

**Architecture:** A Verlet ragdoll (15 particles, distance and limit constraints, sphere-vs-ground/box collisions) lives in `packages/sim/src/ragdoll/`. While a ragdoll is active, `driverSkeleton(world)` returns a **`Skeleton` built from the particles**. Each joint gets a position and rotation from segment frames, so `hitVolumes`, wound `local` points, `dropGun` and `aimedAtDriver` all keep working unchanged. Frames record the 45 particle floats. The client gets one `HumanView.applySkeleton(skel)` that drives the box figure from any `Skeleton` (animated or ragdoll), so live play and the video render the same thing.

**Tech Stack:** TypeScript 5.9.3 strict, Vitest 5.1.2, three 0.187.0 (client), zod 4.6.7, Playwright 1.63.0. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-11-25-phase1-ragdoll-and-look-design.md` §3, §5, §6, §8 (owner calls in §5.3: once ragdolled always ragdolled, style changes feel not outcomes). Parent: `docs/superpowers/specs/2026-11-25-bodycam-police-game-design.md` §12.3 rules.

## Global Constraints

- Game rules (including all ragdoll physics) live only in `packages/sim`. The client only reads `Frame`/`World` and draws.
- All randomness via `world.rng`. Fixed 30 Hz tick. Same seed + inputs gives an identical `stateHash`, ragdoll included.
- Styles are data: `content/physics/ragdoll.json`, validated by `RagdollStylesSchema` (zod) in `@ci/shared`. Default style **floppy**.
- **Once ragdolled, always ragdolled:** the body never stands back up. A flee-intent driver cannot get up from `prone` once `driver.ragdolled` is true.
- **Style changes feel, not outcomes:** the scripted armed, phone and taser scenarios give the same review `outcome` and `grade` under all three styles.
- No ragdoll while the driver is `in_car` or `exiting`. Hits there keep the animated `down` pose.
- No NaN ever. Particles stay at y ≥ particle radius, outside collider boxes, and inside `level.bounds`.
- No file over ~400 lines. Tests use real code, not mocks.

## Review Focus

1. **Ragdoll starting against or inside a car box** (driver shot while standing at the open door). It must push out smoothly, with no explosion or tunnelling. Pinned in Task 2 (`starts overlapping a box → resolves with speed under the cap`).
2. **Several quick shots on an already ragdolled body.** Impulses must not stack into a launch. Pinned in Task 3 (`ten hits in one second keep every particle under the speed cap`).
3. **Seeking the incident video into the middle of a ragdoll.** The body shown must be the recorded one. Pinned in Task 4 e2e (`seek mid-ragdoll: rendered pelvis equals the frame's pelvis particle`).
4. **Ridiculous style flinging the body toward the map edge.** It stays inside `level.bounds`. Pinned in Task 2 (`huge impulse near the bounds edge stays inside bounds`).
5. **"Run it again" after a ragdoll run.** The next run starts with a posed, seated driver and no leftover ragdoll. Pinned in Task 4 e2e (`run again after a tase: driver seated, frame ragdoll null`).

---

## File Structure

```
content/physics/ragdoll.json            three named styles (data)
packages/shared/src/schemas.ts          + RagdollStyleSchema, RagdollStylesSchema, types
packages/shared/src/events.ts           down/fall gain `ragdoll: boolean`; new `settled` event
packages/sim/src/ragdoll/body.ts        particle indices, bones/braces/limits tables, createRagdoll
packages/sim/src/ragdoll/solver.ts      stepRagdoll (Verlet, substeps, constraints, collisions, sleep)
packages/sim/src/ragdoll/forces.ts      applyImpulse, twitch, handsBehind (cuffed)
packages/sim/src/ragdoll/skeleton.ts    ragdollSkeleton(particles) → Skeleton (segment frames)
packages/sim/src/ragdoll/control.ts     startRagdoll / ragdoll triggers + per-tick driver follow (world-level glue)
packages/sim/src/ragdoll/styles.ts      DEFAULT_RAGDOLL_STYLE (= floppy values)
packages/sim/test/ragdoll.test.ts       physics unit tests (Task 2)
packages/sim/test/ragdoll-world.test.ts integration tests (Task 3)
packages/client/src/render/humanView.ts + applySkeleton(skel)
packages/client/test/body-parity.test.ts client box figure == sim skeleton (positions)
```

---

### Task 1: Ragdoll style data and event changes

**Files:**
- Create: `content/physics/ragdoll.json`
- Modify: `packages/shared/src/schemas.ts`, `packages/shared/src/events.ts`, `packages/shared/src/index.ts`
- Test: `packages/shared/test/content.test.ts` (extend)

**Interfaces:**
- Produces:
  - `RagdollStyle = { impulse: number; gravity: number; damping: number; limitLoose: number; bounce: number; spin: number; twitch: number; stiffDuration: number; maxSpeed: number }`. `RagdollStylesSchema` is an object with keys `realistic`, `floppy`, `ridiculous`, each a `RagdollStyle`. Type `RagdollStyleName = 'realistic' | 'floppy' | 'ridiculous'`.
  - Events: `fall: { pos: Vec3; ragdoll: boolean }`, `down: { pos: Vec3; dead: boolean; ragdoll: boolean }`, new `settled: { pos: Vec3 }`.
- [ ] **Step 1: Write the failing test.** `content.test.ts`:
  - `ragdoll.json` parses.
  - `impulse` is strictly increasing realistic < floppy < ridiculous, and so is `limitLoose`.
  - `ridiculous.gravity < 1 <= realistic.gravity`.
  - Every `damping` is in (0, 1).
  - A style missing `maxSpeed` fails to parse.
- [ ] **Step 2:** Run `npx vitest run packages/shared`. Expected: FAIL (file/schema missing).
- [ ] **Step 3:** Implement. Starting values to tune in Task 5:
  - realistic: impulse 1, gravity 1, damping 0.985, limitLoose 0, bounce 0.05, spin 0.2, twitch 0.6, stiffDuration 0.7, maxSpeed 9
  - floppy: 1.8, 1, 0.992, 0.25, 0.15, 0.6, 1.0, 0.9, 12
  - ridiculous: 3.5, 0.75, 0.996, 0.6, 0.35, 1.6, 2.2, 1.6, 18

  Then update every sim and client emitter and consumer of `down`/`fall` so typecheck passes. Emitters pass `ragdoll: false` for now; Task 3 sets the real values.
- [ ] **Step 4:** Run `npm run typecheck && npm test`. Expected: PASS.
- [ ] **Step 5:** Commit `feat(shared): ragdoll style data and settled event`.

### Task 2: Ragdoll physics core

**Files:**
- Create: `packages/sim/src/ragdoll/{body,solver,forces,skeleton,styles}.ts`
- Modify: `packages/sim/src/index.ts` (export the public pieces below)
- Test: `packages/sim/test/ragdoll.test.ts`

**Interfaces:**
- Consumes: `Skeleton`, `forwardKinematics`, `hitVolumes`, `POSES` (`skeleton.ts`); `Box`, `Aabb2`, `RagdollStyle` (`@ci/shared`); `Rng`.
- Produces:
  - `P` = particle index constants, in this order: `head 0, neck 1, pelvis 2, shoulderL 3, elbowL 4, handL 5, shoulderR 6, elbowR 7, handR 8, hipL 9, kneeL 10, footL 11, hipR 12, kneeR 13, footR 14`. `PARTICLE_COUNT = 15`, `PARTICLE_RADIUS` per index (head 0.11, hands/feet 0.05, others 0.07).
  - `type Ragdoll = { pos: Float64Array /*45*/; prev: Float64Array; rest: Float64Array /*per-constraint*/; style: RagdollStyle; stiffUntil: number; sleeping: boolean; calmTime: number; handsBehind: boolean; settledOnce: boolean }`
  - `createRagdoll(now: Skeleton, prev: Skeleton, style: RagdollStyle): Ragdoll`. Particles are taken from joint positions. The head is at `neck.p + R_neck·(0,0.17,0.01)`; hands and feet are the joint `p`. `prev` gives the initial velocity (one tick back). Constraint rest lengths are measured from `now`.
  - `stepRagdoll(rd: Ragdoll, dt: number, t: number, colliders: readonly Box[], bounds: Aabb2, rng: Rng): void`. Does 4 substeps and 10 constraint iterations. Order: Verlet integrate (gravity × `style.gravity`, damping), then bones (rigid), torso braces, joint limits (min/max distance widened by `limitLoose`), hands-behind if set, then ground and box collisions with friction and `bounce`, then bounds clamp. Speed is clamped to `style.maxSpeed`. While `t < stiffUntil`, every constraint incl. limits holds its rest length exactly (rigid body). Sleep: when the max particle displacement per tick stays < 0.002 m for 0.5 s, `sleeping = true` and integration is skipped.
  - `applyImpulse(rd, particle: number, dir: Vec3, speed: number): void`. Wakes the ragdoll. Adds `dir·speed` to that particle and half of it to its bone neighbours.
  - `twitch(rd, rng, strength: number): void`. Random small impulses on the limbs.
  - `ragdollSkeleton(rd: Ragdoll | Float64Array | readonly number[]): Skeleton`. Builds segment frames per joint: Y axis = parent→child sign convention matching the box figure (limbs hang along −Y from their pivot; spine and neck point +Y). The X axis is the body's left (shoulderL−shoulderR for the upper body, hipL−hipR for the pelvis and legs), orthogonalised against Y, with a world-X fallback when degenerate. Z = X×Y. `spine.p = pelvis + 0.08·Y_spine`. `hips.p = pelvis`. `root` = pelvis. Hand and foot joints take their elbow/knee rotation.
  - `DEFAULT_RAGDOLL_STYLE: RagdollStyle` (exactly the floppy values from Task 1).
- [ ] **Step 1: Write the failing tests** (`ragdoll.test.ts`; build a ragdoll from `forwardKinematics(POSES.idle, origin, 0)` with `prev = now`):
  - `at creation, ragdollSkeleton hit volumes equal FK hit volumes within 1e-6` (every capsule `a`, `b`).
  - `falls and stays above ground`: after 4 s, every particle y ≥ its radius − 1e-6.
  - `bone lengths stay within 3% of rest` at every tick for 4 s after an impulse of 8 m/s at the pelvis.
  - `settles`: `sleeping` is true within 6 s, and after that pos doesn't change between ticks.
  - `no NaN`: 600 ticks with random impulses every 10 ticks leave every coordinate finite.
  - `deterministic`: two ragdolls with the same rng seed and impulses give identical `pos` arrays.
  - `a shot pushes the body along the shot direction`: an impulse +x 6 m/s on the chest (neck particle) moves the pelvis x by > 0.3 m within 1 s.
  - `style order`: the same impulse gives pelvis travel realistic < floppy < ridiculous (styles from the JSON).
  - `starts overlapping a box → resolves with speed under the cap`: a box overlapping the pelvis at start; after 1 s no particle is inside it, and no particle ever exceeded `maxSpeed` (track `|pos−prev|/dt`). (Review Focus 1)
  - `huge impulse near the bounds edge stays inside bounds`: ridiculous style, 50 m/s outward, bounds ±3 m. All particles stay within bounds. (Review Focus 4)
  - `stiff phase holds shape`: with `stiffUntil = 1`, every pairwise rest distance holds within 1% for t < 1 while it topples.
  - `performance`: 300 ticks take < 50 ms.
- [ ] **Step 2:** Run `npx vitest run packages/sim/test/ragdoll.test.ts`. Expected: FAIL (modules missing).
- [ ] **Step 3:** Implement. Constraint tables live in `body.ts`.
  - **Bones:** head–neck, neck–pelvis, neck–shoulderL/R, shoulder–elbow, elbow–hand, pelvis–hipL/R, hip–knee, knee–foot.
  - **Braces:** shoulderL–hipR, shoulderR–hipL, shoulderL–shoulderR, hipL–hipR, shoulderL/R–pelvis.
  - **Limits as [min,max] fractions of the rest straight-line distance:** hand–shoulder [0.35, 1.0], foot–hip [0.45, 1.0], head–pelvis [0.85, 1.05], knee–pelvis-opposite-hip [0.6, 1.3]. Widen by `limitLoose`.
- [ ] **Step 4:** Run the same command. Expected: PASS (12 tests).
- [ ] **Step 5:** Commit `feat(sim): verlet ragdoll core`.

### Task 3: Ragdoll in the world (triggers, follow, recording)

**Files:**
- Create: `packages/sim/src/ragdoll/control.ts`
- Modify: `packages/sim/src/types.ts` (`Driver` gains `ragdoll: Ragdoll | null`, `ragdolled: boolean`, `prevPose: number[]`, `prevPos: Vec3`, `prevYaw: number`. `WorldOpts` gains `ragdoll?: RagdollStyle`. `Frame.driver` gains `ragdoll: number[] | null`), `world.ts`, `combat.ts` (`damageDriver(world, zone, hit?: { p: Vec3; dir: Vec3; part: number })`; taser path), `interactions.ts` (takedown), `driver/ai.ts` (ragdoll branch, flee block, tased timer unchanged), `raycast.ts` (`driverSkeleton` returns `ragdollSkeleton` when `driver.ragdoll`), `recorder.ts`, `index.ts`
- Test: `packages/sim/test/ragdoll-world.test.ts`

**Interfaces:**
- Consumes: Task 2 exports.
- Produces:
  - `startRagdoll(world, kind: 'tase' | 'shot' | 'fall' | 'takedown', push?: { particle: number; dir: Vec3; speed: number }): void`. No-op when `in_car`/`exiting`. Sets `ragdolled = true`. For `tase`, sets `stiffUntil = t + style.stiffDuration` and gives a topple push away from the officer.
  - `PART_TO_PARTICLE: readonly number[]` (11 entries: head→head, chest→neck, pelvis→pelvis, upperArm→elbow, forearm→hand, thigh→knee, shin→foot, L/R as appropriate).
  - Shot impulse speed = `style.impulse × {head 3.2, torso 2.6, arm 1.4, leg 1.8}[zone]` m/s along the shot `dir`, plus a spin push of `style.spin` on a random particle. Takedown push 2.5 × `style.impulse` away from the officer. Fall (non-fatal) uses 0.6 × the shot speed.
  - `updateRagdollFollow(world): void`, called each tick from `updateDriver` when `driver.ragdoll` is set:
    - steps the ragdoll
    - applies `twitch` every tick while `state === 'tased'` and `t < stiffUntil + 0.4`
    - sets `handsBehind = state === 'cuffed'`
    - sets `driver.pos` = pelvis xz (y 0), and `driver.yaw = atan2(head.x−pelvis.x, head.z−pelvis.z)`
    - emits `settled {pos}` the first time the ragdoll sleeps.
  - `driverSkeletonFromFrame(d: Frame['driver']): Skeleton` (ragdoll if present, else FK).
  - `down`/`fall` events carry `ragdoll: true` when a ragdoll starts with them.
- [ ] **Step 1: Write the failing tests** (`ragdoll-world.test.ts`, reusing the `driverReady`/`aimAndFire` patterns from `combat.test.ts`):
  - `taser: stiff, then collapses`:
    - after the taser hit `driver.ragdoll` is set and `ragdolled` is true
    - during the stiff phase the neck–pelvis distance stays within 1% of rest
    - within 3 s the pelvis y < 0.35
    - after 5.5 s the state is `prone` and `canCuff` works within 1.9 m of `driver.pos`.
  - `fatal torso shots knock the body along the shot direction`: the pelvis moves > 0.25 m along the horizontal shot direction within 1 s of `down`. `down.ragdoll === true`.
  - `shots still hit the ragdolled body with the right zone`: after settling, a ray from 3 m above aimed at the head particle hits `zone 'head'`.
  - `wound local maps back after the body moves`: take a hit's `local` and `part`, step 2 s, then `R·local + p` of the same pivot in the current `driverSkeleton` lies within 0.12 m of a capsule of that part.
  - `ten hits in one second keep every particle under the speed cap` (Review Focus 2).
  - `a ragdolled runner never gets up`: flee intent, takedown, then 10 s with the officer 8 m away gives state still `prone`, no `flee` event.
  - `cuffed ragdoll pulls the hands together behind the back`: after cuffing, within 2 s the handL–handR distance < 0.25 and both hands are behind the pelvis (negative along the body's Z).
  - `no ragdoll in the car`: shooting the seated driver gives `down.ragdoll === false` and `driver.ragdoll === null`.
  - `frames record particles`: once ragdolled, the last frame's `driver.ragdoll` has length 45 and equals `driver.ragdoll.pos`.
  - `style changes feel, not outcomes`: for each of the scripted armed (shoot to down), phone (shoot once, cuff) and taser (tase, cuff) runs, `computeReview(toRecording(w))` `outcome` and `grade` are identical across realistic/floppy/ridiculous.
  - `deterministic with ragdoll`: same seed + script gives an equal `stateHash` (extend `stateHash` with pelvis particle xyz).
- [ ] **Step 2:** Run `npx vitest run packages/sim`. Expected: the new tests FAIL.
- [ ] **Step 3:** Implement. Ragdoll creation uses `forwardKinematics(d.prevPose, d.prevPos, d.prevYaw)` as `prev`, so motion carries on. The AI writes `prevPose/prevPos/prevYaw` at the top of each tick.
- [ ] **Step 4:** Run `npm test && npm run typecheck && npm run lint`. Expected: all PASS (existing 62 + new).
- [ ] **Step 5:** Commit `feat(sim): ragdolls on tase, shots, falls and takedowns`.

### Task 4: Client rendering, setting, gore, replay

**Files:**
- Modify: `packages/client/src/render/humanView.ts` (add `applySkeleton(skel: Skeleton): void`), `views.ts` (`applyFrame` uses `driverSkeletonFromFrame`), `video/frames.ts` (`frameAt` interpolates `ragdoll` arrays when both frames have one), `render/gore.ts` (pool on `settled`; on `down`/`fall` only when `ragdoll === false`), `settings.ts` + `index.html` + `ui/menu.ts` (`ragdoll: RagdollStyleName`, select `#ragdollSel` labelled "Ragdoll", default `floppy`), `content.ts` (load and parse `ragdoll.json`), `app.ts` (pass `ragdoll: STYLES[settings.ragdoll]` into `createWorld`), `debugApi`/`app.ts` extra `driverPelvis(): {x,y,z}` (world position of the driver view's hips group)
- Test: `packages/client/test/body-parity.test.ts`, `packages/client/e2e/ragdoll.spec.ts`, `packages/client/e2e/fixtures.ts` (types)

**Interfaces:**
- Consumes: `driverSkeletonFromFrame`, `ragdollSkeleton`, `forwardKinematics`, `RagdollStylesSchema`.
- Produces: `HumanView.applySkeleton(skel)`. It sets each pivot group's local transform so its world position and rotation equal the joint's `p`/`R`, parents first (root, hips, spine, neck, shoulders, elbows, hips L/R, knees). `applyPose` stays (the officer still uses it).
- [ ] **Step 1: Write the failing tests.**
  - `body-parity.test.ts` (vitest, node, real three):
    - (a) for poses idle, handsUp, prone, aim at yaw 0.7, after `applyPose` + `updateMatrixWorld`, every pivot's world position equals `forwardKinematics` joint `p` within 1e-6
    - (b) after `applySkeleton(ragdollSkeleton(rd))` for a ragdoll stepped 1 s after an impulse, every pivot's world position and rotation (as a matrix) equal the skeleton's within 1e-6.
  - `ragdoll.spec.ts`:
    - `taser run`: tase the standing driver via `__ci`, advance 3 s, then `driverPelvis().y < 0.35`, a screenshot (`test-results/ragdoll-tased.png`), cuff, clear; the review shows **Suspect in custody**; no page errors.
    - `seek mid-ragdoll: rendered pelvis equals the frame's pelvis particle`: watch the video, seek to 1 s after the `tased` event, and `driverPelvis()` is within 0.02 m of the recorded frame's pelvis particle (expose `video().frameDriverPelvis`). (Review Focus 3)
    - `run again after a tase: driver seated, frame ragdoll null`. (Review Focus 5)
    - `ridiculous style plays a shooting run with no page errors`: set `#ragdollSel` to ridiculous via the menu, then a scripted armed run reaches the review.
- [ ] **Step 2:** Run `npx vitest run packages/client` and `cd packages/client && npx playwright test e2e/ragdoll.spec.ts --trace off`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npm test && npm run typecheck && npm run lint`, then the full `npx playwright test --trace off`. Expected: all PASS.
- [ ] **Step 5:** Commit `feat(client): render ragdolls, ragdoll setting, replay`.

### Task 5: Tune the feel and publish

**Files:**
- Modify: `content/physics/ragdoll.json` (values only)
- Create: `tools/ragdoll-filmstrip.mjs` (headless capture script: for each style it runs the taser and shot scenarios and saves 6 screenshots at 0.25 s steps from the trigger to `artifact-shots/<style>-<scenario>-<n>.png`; the folder is git-ignored)

- [ ] **Step 1:** Run the filmstrip script and look at all 36 frames. Check against the spec's feel targets:
  - Taser: stiff, twitching topple, then a sack-like collapse.
  - Shot: knocked along the bullet, limbs flail, settles.
  - Realistic is restrained; Floppy is loose with a little bounce; Ridiculous is huge and spinning, with a taser "dance".
  - None jitter after settling, sink into the road, or pass through the car.
- [ ] **Step 2:** Adjust values in `ragdoll.json` only, re-run the filmstrip until all targets hold, then re-run `npm test` (Task 1's ordering test and Task 3's outcome test must still pass).
- [ ] **Step 3:** `npm run build && npm run artifact` and publish the artifact to the existing link with the new asset file names (remove the old JS file).
- [ ] **Step 4:** Commit `chore: tune ragdoll styles` and push.
