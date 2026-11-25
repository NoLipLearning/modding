# Phase 0 — Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the traffic-stop prototype as a clean, tested TypeScript codebase (sim / director / client split) that plays at least as well as `prototype/index.html`, with the incident-video bugs fixed, published as a playable link.

**Architecture:** All game rules live in `packages/sim`, a pure TypeScript simulation with a fixed 30 Hz tick and seeded randomness. It has no DOM and no three.js, so the same code can later run on a co-op server. `packages/director` turns a recorded event log into an incident-video plan. `packages/client` renders sim state with three.js, applies the bodycam look, handles input, audio and UI, and plays the incident video. Missions and levels are JSON content validated by zod schemas in `packages/shared`.

**Tech Stack:** TypeScript 5.9.3 (strict), Vite 8.3.8, three 0.187.0 (+ @types/three 0.187.0), zod 4.6.7, Vitest 5.1.2, @playwright/test **1.63.0** (matches the preinstalled Chromium), ESLint 10 + typescript-eslint 8.74.0, Prettier 3.10.1, npm workspaces, Node 22.

**Spec:** `docs/superpowers/specs/2026-11-25-bodycam-police-game-design.md` (sections §6, §7.1, §9, §12 drive this phase). Behaviour reference: `prototype/index.html`. When this plan says "port X", copy the prototype's tuning values and logic for X, restructured into the named module.

## Global Constraints

- Game rules live **only** in `packages/sim`. `client` reads state and sends inputs; it never decides outcomes (spec §12.3).
- Fixed tick `TICK_HZ = 30`; all randomness from `createRng(seed)`. Same seed + same inputs gives an identical state hash.
- Content is data: `content/levels/*.json`, `content/incidents/*.json`, validated by zod at load and in tests.
- No source file over ~400 lines without a reason.
- TypeScript `strict: true`, `noUncheckedIndexedAccess: true`. No `any` in `sim`, `director` or `shared`.
- Internal render resolution 1280×720, upscaled to the window with letterboxing (spec §3).
- Gore setting: `full | reduced | off` with multipliers 1 / 0.35 / 0 (prototype values).
- Incident video: **narration never blocks playback** (spec §9.2.3), **clickable controls** (§9.2.5), and the **GAME FOOTAGE watermark is always drawn** (§9.2.6).
- All names, agency (Harlow County PD), plate (LAM-4712) and camera brand (CI-CAM X1) are fictional; keep them.
- The copy on screen and the narration lines are ported verbatim from the prototype unless a task says otherwise.

## Review Focus

1. **Speech engine silent, missing, or never reports "end"** (common in embedded pages). The incident video must still reach the end card. This is pinned in Task 11 (e2e with `speechSynthesis.speak` stubbed to a no-op) and Task 8 (durations come from text length only).
2. **Mission ends right after a key event**, so the planned freeze time is after the recording ends. The video must still finish. Pinned in Task 8 (`buildPlan` clamps or drops freezes past `duration`).
3. **Pointer lock denied** (embedded viewer). The game must not get stuck "paused"; arrow keys and unlocked mouse movement still aim. Pinned in Task 10 e2e.
4. **Running the mission again several times** (Run it again, then watch, then run again). State, gore and replay must fully reset. Pinned in Task 11 e2e (two runs; gore decal count back to 0 at start of run 2; replay of run 2 has only run 2's events).
5. **Small or odd window sizes** (e.g. 800×600, 1600×900). Canvas letterboxes, and menus scroll rather than clip. Pinned in Task 9 e2e screenshots at two sizes.

---

## File Structure

```
package.json                     workspaces + scripts (dev, build, test, test:e2e, lint, typecheck, artifact)
tsconfig.base.json  eslint.config.js  .prettierrc.json  .gitignore
.github/workflows/ci.yml
content/levels/route9.json       traffic-stop level (solids, colliders, props, lights, points)
content/incidents/traffic-stop.json
packages/shared/src/
  math.ts        Vec3 type + small pure helpers (add, sub, scale, len, lerp, damp, wrapAngle, clamp)
  schemas.ts     zod: LevelSchema, IncidentSchema (+ inferred types Level, Incident)
  events.ts      SimEvent discriminated union
  index.ts
packages/sim/src/
  rng.ts         createRng(seed) mulberry32
  world.ts       World type, createWorld(level, incident, opts), step(world, input), stateHash(world)
  player.ts      officer movement, collision, weapons state, reload
  skeleton.ts    POSE_KEYS, POSES, forwardKinematics(pose, root) -> joint positions; hitVolumes()
  raycast.ts     raycast(world, origin, dir, maxDist) against hit volumes + level colliders + ground
  driver/ai.ts   driver state machine (port updateDriver/checkBeat/checkFlee)
  driver/lines.ts driver line pools
  commands.ts    issueCommand (port)
  combat.ts      officer fire (pistol/taser), driver fire, damage, justification
  interactions.ts cuff, takedown, secure, aid, clear-scene availability + actions
  mission.ts     dispatch schedule, end conditions
  recorder.ts    Frame snapshot per tick
  review.ts      computeReview (port computeDebrief)
  index.ts
packages/sim/test/*.test.ts
packages/director/src/
  narration.ts   speechSeconds(text), intro/summary text builders
  plan.ts        buildPlan(recording, review) -> VideoPlan
  index.ts
packages/director/test/*.test.ts
packages/client/
  index.html
  src/main.ts            bootstrap, error banner if no WebGL
  src/app.ts             mode machine: menu | play | review | video
  src/loop.ts            fixed-step accumulator driving sim.step
  src/settings.ts        Settings (gore, driver, sens, quality) + localStorage (try/catch)
  src/quality.ts         QUALITY presets
  src/input.ts           keyboard/mouse/pointer-lock -> PlayerInput
  src/render/renderer.ts WebGLRenderer + RT + post + present to 2D screen canvas
  src/render/bodycamPass.ts  port post shader + lum readback auto-exposure
  src/render/levelView.ts    builds three scene from Level JSON (port prototype geometry)
  src/render/humanView.ts    box-human mesh driven by pose array
  src/render/viewmodel.ts    pistol/taser viewmodel
  src/render/gore.ts         particles, splats, wounds, pools, holes; reset(); applyEvent()
  src/render/lights.ts       strobe, flash lights, torch
  src/camera/rig.ts          CameraRig (chest lag, bob, roll, recoil) pure update()
  src/audio/sfx.ts           port synthesized sfx
  src/audio/speech.ts        say(text, voice) fire-and-forget; never awaited for timing
  src/hud/hud.ts             bodycam overlay, captions, prompts, help
  src/ui/menu.ts  src/ui/review.ts  src/ui/videoControls.ts  src/ui/styles.css
  src/video/player.ts        incident video playback (time, freezes, seek, orbit)
  src/video/overlay.ts       freeze circles, labels, timeline, watermark, face blur, cards
  src/video/export.ts        MediaRecorder webm
  src/debugApi.ts            window.__ci (only when URL has ?test=1)
  e2e/*.spec.ts  playwright.config.ts
tools/build-artifact.mjs   turns dist/ into artifact/ (page body + files) for publishing
```

---

### Task 1: Workspace, tooling, CI

**Files:**
- Create: `package.json`, `tsconfig.base.json`, `eslint.config.js`, `.prettierrc.json`, `.gitignore` (node_modules, dist, artifact, test-results, playwright-report), `.github/workflows/ci.yml`, `packages/{shared,sim,director,client}/package.json` + `tsconfig.json`, `packages/sim/test/smoke.test.ts`

**Interfaces:**
- Produces: root scripts `npm run lint`, `npm run typecheck` (tsc -b), `npm test` (vitest run across packages), `npm run test:e2e` (playwright in client), `npm run dev`, `npm run build`. Package names `@ci/shared`, `@ci/sim`, `@ci/director`, `@ci/client`.

- [ ] **Step 1:** Write `packages/sim/test/smoke.test.ts`: `expect(1 + 1).toBe(2)`.
- [ ] **Step 2:** Create the workspace files with the pinned versions in the header. `ci.yml`: on push runs `npm ci`, `lint`, `typecheck` and `test`; on pull_request it also runs `npx playwright install chromium` and `test:e2e`.
- [ ] **Step 3:** Run `npm install && npm run lint && npm run typecheck && npm test`. Expected: all pass, 1 test.
- [ ] **Step 4:** Commit `chore: workspace, tooling and CI`.

### Task 2: Shared schemas, events, content files

**Files:**
- Create: `packages/shared/src/{math,schemas,events,index}.ts`, `content/levels/route9.json`, `content/incidents/traffic-stop.json`
- Test: `packages/shared/test/content.test.ts`

**Interfaces:**
- Produces:
  - `type Vec3 = { x: number; y: number; z: number }`, `v3(x,y,z)`, `add`, `sub`, `scale`, `len`, `dist2d(a,b)`, `lerp`, `damp(a,b,lambda,dt)`, `wrapAngle`, `clamp`.
  - `LevelSchema` → `Level`: `{ id, solids: Aabb2[] /*{minX,maxX,minZ,maxZ}*/, colliders: Box[] /*{center:Vec3, half:Vec3, tag:string}*/, props: Prop[] /*{kind:'car'|'house'|'tree'|'streetlight'|'mailbox'|'trashcan'|'fence', pos:Vec3, rotY?:number, params?:Record<string,unknown>}*/, points: Record<string,Vec3> /* playerStart, driverSeat, driverStand, patrolCar, suspectCar, ... */, bounds: Aabb2 }`.
  - `IncidentSchema` → `Incident`: `{ id, title, roles:{driver:{exitAfter:[number,number]}}, intents: {fight:number, comply:number, flee:number}, asHappened:{intent:'fight'|'comply'|'flee'}, beats:[{id:'reach', after:[number,number], requires:{states:string[], maxCompliance:number}}], reachItem:{fight:'gun', comply:'phone', flee:'phone'}, dispatch:[{at:number, text:string}], intro:string }`.
  - `SimEvent` union with `t: number` and `type` in: `radio, cmd, speak, exit, reach, reveal{item}, beatSkipped, shot{by,weapon,from,dir,justified,reason,state,hit}, taser{hit,a,b}, tased, dropItem, drop{pos,ry}, kneel, fall{pos}, down{pos,dead}, bledOut, flee, escaped, takedown{ok}, cuffed, secured, aid, officerHit{hp}, officerDown`. `hit` is `{kind:'driver', zone:'head'|'torso'|'arm'|'leg', part:number, local:Vec3, p:Vec3, n:Vec3} | {kind:'world', p:Vec3, n:Vec3} | {kind:'officer'} | null`.
- [ ] **Step 1: Write the failing test.** `content.test.ts`: both JSON files parse with their schema. Intent odds sum to 1 (±1e-6). The level has points `playerStart`, `driverSeat`, `driverStand`. A level with a missing `points.playerStart` fails to parse.
- [ ] **Step 2:** Run `npm test -w @ci/shared`. Expected: FAIL (module missing).
- [ ] **Step 3:** Implement. Port the content values from the prototype: car positions (patrol −4.4,0,−3; sedan −4.6,0,7), SEAT (−4.18,0,7.15), STAND (−3.15,0,7.45), player start (−3.2,0,−1.6), solids from `addSolid` calls, houses, streetlights, trees (place the 80 trees deterministically from a fixed seed in the level file, not at runtime), and dispatch lines at 1.4 s and 16 s. Intent odds 0.4 / 0.3 / 0.3. `asHappened.intent = 'fight'`. Reach `after:[7,12]`, `requires.states:['standing','hands_up']`, `maxCompliance:70`.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(shared): schemas, events, route9 level and traffic-stop incident`.

### Task 3: Sim core — rng, world, tick, officer movement

**Files:**
- Create: `packages/sim/src/{rng,world,player,index}.ts`
- Test: `packages/sim/test/{world,player}.test.ts`

**Interfaces:**
- Consumes: `Level`, `Incident`, math helpers.
- Produces:
  - `createRng(seed:number): { next():number; range(a:number,b:number):number; pick<T>(a:readonly T[]):T }`
  - `type PlayerInput = { move:{x:number;z:number}; yaw:number; pitch:number; sprint:boolean; crouchToggle:boolean; aim:boolean; fire:boolean; weapon?:0|1|2; reload:boolean; flashlightToggle:boolean; command?:'hands'|'ground'|'drop'|'out'; interact:boolean /*X held*/; aid:boolean; clear:boolean }`
  - `type WorldOpts = { seed:number; driverMode:'random'|'asHappened'|'fight'|'comply'|'flee' }`
  - `createWorld(level, incident, opts): World`; `step(world, input): void` (advances exactly 1/30 s); `stateHash(world): string`
  - `World` fields used later: `t`, `rng`, `level`, `incident`, `officer:{pos,vel,yaw,pitch,crouch,hp,alive,weapon,ammo,mags,taser,aimBlend,recoil,reloadUntil,fl,cuffProg,deathT}`, `driver` (Task 5), `events: SimEvent[]`, `mission:{ended,endAt,outcome?, firstForce?, cmdTotal}`, `frames` (Task 7).
- [ ] **Step 1: Write the failing tests.** (a) Two worlds with seed 42 and the same 300 scripted inputs have equal `stateHash`, and seed 43 differs. (b) Holding `move.z=1` facing +z for 2 s moves the officer about 5 m (walk 2.5 m/s, ±0.6). (c) Walking into the sedan's solid never puts the officer inside it (distance to box ≥ 0.35 − 1e-6). (d) Sprint only applies when moving forward and not aiming.
- [ ] **Step 2:** Run `npm test -w @ci/sim`. Expected: FAIL.
- [ ] **Step 3:** Implement. Port the movement speeds (crouch 1.3, sprint 5.7, aim 1.7, walk 2.5), damping λ=9, and `collide()` from the prototype. Yaw and pitch come from input as absolute values; the client owns mouse accumulation. `stateHash` is a short hash (FNV-1a) of rounded officer, driver and event-count fields.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(sim): world, fixed tick, seeded rng, officer movement`.

### Task 4: Skeleton, hit volumes, raycast

**Files:**
- Create: `packages/sim/src/{skeleton,raycast}.ts`
- Test: `packages/sim/test/raycast.test.ts`

**Interfaces:**
- Produces:
  - `POSE_KEYS` (16 keys, same order as the prototype's `PK`), `POSES: Record<'idle'|'agitated'|'sit'|'handsUp'|'reach'|'holdPhone'|'aim'|'kneel'|'prone'|'cuffed'|'down'|'tased'|'run'|'offLow'|'offAim', number[]>` (port values).
  - `type Joints = { hips, chest, neck, head, shoulderL, elbowL, handL, shoulderR, elbowR, handR, hipL, kneeL, footL, hipR, kneeR, footR }: Vec3 each`
  - `forwardKinematics(pose:number[], rootPos:Vec3, rootYaw:number): Joints`: same joint offsets and rotation order (Euler XYZ, root yaw about Y) as the prototype's `makeHuman`.
  - `hitVolumes(j:Joints): { zone:'head'|'torso'|'arm'|'leg'; part:number; a:Vec3; b:Vec3; r:number }[]`: capsules head (r .12), torso (.2), pelvis (.17, zone torso), upper and lower arms (.055), thighs (.075), shins (.055). `part` indices are stable and documented in the file.
  - `raycast(world, origin, dir, maxDist): { kind:'driver'; zone; part; p; n; local:Vec3 } | { kind:'world'; p; n } | null`. Tests capsules, level `colliders` (slab method on boxes) and the ground plane y=0. `local` is the hit point relative to the part's segment start, in the segment's frame, so the client can attach wounds.
- [ ] **Step 1: Write the failing tests.** Driver standing idle at the origin facing +z, ray from (0,1.55,−5) along +z → zone `head`. From (0,1.1,−5) → `torso`. Same ray with the driver in the `prone` pose → misses the driver (hits world or null). A collider box between the origin and the driver → `kind:'world'` with distance less than the driver's. FK: idle pose hand height between 0.7 and 0.9 m. `handsUp` hand height > 1.6 m.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement the FK with plain 3×3 rotation math (no three.js in sim) and the ray–capsule and ray–box intersection.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit `feat(sim): skeleton FK, hit volumes, raycast`.

### Task 5: Driver AI, commands, the reach beat

**Files:**
- Create: `packages/sim/src/driver/{ai,lines}.ts`, `packages/sim/src/commands.ts`
- Modify: `packages/sim/src/world.ts` (call `updateDriver` each tick)
- Test: `packages/sim/test/driver.test.ts`

**Interfaces:**
- Produces: `World.driver = { state: DriverState; t; pos; yaw; hp; intent:'fight'|'comply'|'flee'; compliance; lastCmd; cmdCount:Record<string,number>; beatAt; beatDone; gunOut; phoneOut; fireCd; firstShot; wounded; legHits; fledOnce; escaped; speakAt; exitAt; aided; runPhase; flinch; deadLogged; pose:number[] /*final applied pose*/; doorAngle }`, with `DriverState = 'in_car'|'exiting'|'standing'|'reaching'|'holding'|'armed'|'hands_up'|'kneeling'|'prone'|'flee'|'tased'|'down'|'cuffed'`. `issueCommand(world, id)`. `aimedAtDriver(world): boolean` (aimBlend ≥ 0.6, angle < 0.22 rad, distance < 25).
- [ ] **Step 1: Write the failing tests.**
  - `driverMode:'asHappened'` always gives intent `fight`. `'random'` over 1000 seeds gives the fight share 0.4 ± 0.05.
  - The driver exits when the officer comes within 2.6 m of the door point, or when the `out` command is issued.
  - With `comply`, standing, and two `hands` commands while aimed → state `hands_up`.
  - **Faithfulness:** a driver forced to `prone` before `beatAt` never enters `reaching`, and a `beatSkipped` event is logged.
  - The reach with intent `fight` gives `reveal{item:'gun'}` then `armed`. With `comply` it gives `reveal{item:'phone'}` then `holding`.
  - `flee` with the officer under 3.1 m gives `flee`, and an `escaped` event once the distance is over 60 m.
  - Liveness: on all three intents, running to the end with no input never throws and never makes NaN positions.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Port the prototype's `updateDriver`, `checkBeat`, `checkFlee`, `issueCommand` (all compliance numbers, factors, timings, line pools). Replace `Math.random` with `world.rng`. Speech becomes `speak` events (`who`, `text`). Pose blending (damp toward the target pose, run swing, tased jitter via rng, flinch) produces `driver.pose`.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit `feat(sim): driver AI, commands, reach beat with preconditions`.

### Task 6: Combat, interactions, mission flow

**Files:**
- Create: `packages/sim/src/{combat,interactions,mission}.ts`
- Modify: `packages/sim/src/world.ts`
- Test: `packages/sim/test/{combat,interactions}.test.ts`

**Interfaces:**
- Produces: `officerFire(world)` (pistol: 0.16 s cadence, spread 0.004 aimed / 0.05 hip + 0.012×movement, recoil; taser: 9 m range, one charge, 2 s reload); `driverFire(world)` (port hit chance and line-of-sight blocking); `threatNow(world): {threat:boolean; reason:string}`, which is **justified only if `driver.gunOut`**; `damageDriver(world, zone)` (port damage values head 160 / torso 42 / arm 20 / leg 26 and state changes); interaction predicates `canCuff, canTakedown, canSecure, canAid, canClear` and actions (port, with cuff hold of 1.6 s); `mission.ended`, `mission.endAt`, and the dispatch schedule taken from `incident.dispatch`.
- [ ] **Step 1: Write the failing tests.**
  - A shot while the driver is `holding` a phone logs `shot.justified=false` with the reason `'driver holding a cell phone'`.
  - A shot while `armed` logs `justified=true`.
  - Three torso hits (42 each) on an armed driver give `down{dead:true}` and a `drop` event.
  - A taser hit gives `tased`, then `prone` after 5.5 s.
  - Holding `interact` for 1.6 s within 1.9 m of a prone driver gives `cuffed`.
  - The officer's hp reaching ≤ 0 gives `officerDown` and `mission.ended`, with `endAt = t + 5`.
  - `clear` is ignored while the driver is `standing`, and ends the mission 0.3 s later when `cuffed`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement by porting the prototype, using `raycast` from Task 4 and `world.rng`.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit `feat(sim): combat, interactions, mission flow`.

### Task 7: Recorder and review

**Files:**
- Create: `packages/sim/src/{recorder,review}.ts`
- Test: `packages/sim/test/review.test.ts`

**Interfaces:**
- Produces:
  - `type Frame = { t; officer:{pos:Vec3; yaw; pitch; crouch:boolean; weapon:0|1|2; aimBlend; recoil; fl:boolean; alive:boolean; hp}; driver:{pos; yaw; pose:number[]; gunOut; phoneOut; doorAngle}; groundGun:{visible:boolean; pos:Vec3; ry:number} }`. One frame per tick, appended to `world.frames`.
  - `type Recording = { seed; incidentId; frames: Frame[]; events: SimEvent[]; duration:number; intent; aided:boolean }` from `toRecording(world)`.
  - `computeReview(rec: Recording): Review` with `Review = { score; grade:'S'|'A'|'B'|'C'|'D'|'F'; items:[string,number][]; outcome:string; verdict:{text:string; tone:'ok'|'bad'|'none'}; truth:string; duration; cmds; shots; hits; dead; injured; fled; officerDown; cuffed; unjustified; driverShots }`. Port `computeDebrief` exactly, including the copy, the caps, grade capping at D on unjustified force, and F on officer down. `truth` becomes plain text with a separate bold prefix, rendered by the UI.
- [ ] **Step 1: Write the failing tests.**
  - Compliant path (hands → ground → prone → cuff, no takedown) with 2 commands → score 100 (100 + 5 + 15 clamped), grade `S`, verdict text `No force used`, tone `none`.
  - The same path plus a successful takedown → verdict `Use of force: within policy`.
  - One shot at a phone holder → contains the item `1 round fired with no deadly threat (driver holding a cell phone)` with −30, and grade ≤ D.
  - Officer down → grade `F`.
  - Recording frame count = round(duration × 30) ± 1.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit `feat(sim): recorder and procedural review`.

### Task 8: Director (incident video plan)

**Files:**
- Create: `packages/director/src/{narration,plan,index}.ts`
- Test: `packages/director/test/plan.test.ts`

**Interfaces:**
- Consumes: `Recording`, `Review`, `SimEvent`.
- Produces:
  - `speechSeconds(text:string): number` = `clamp(words / 2.6, 1.6, 12)` (narrator at about 156 wpm).
  - `type Freeze = { t; hold:number /* seconds the video stays frozen */; target:'hand'|'chest'|null; color:string; label:string; text:string; orbit?:{ dist:number } }`
  - `type VideoPlan = { duration; intro:{text; hold}; freezes:Freeze[]; voiceovers:{t; text}[]; windows:[number,number][]; summary:string[]; outro:{text; hold}; shots:{t; by:'officer'|'driver'}[] }`
  - `buildPlan(rec, review): VideoPlan`: port `buildPlan` and the narration copy. `hold = max(2.4, speechSeconds(text) + 0.4)`, or 6 for orbit. `intro.hold = max(4, speechSeconds(intro))`. `outro.hold = speechSeconds(outro)`.
  - `speedAt(plan, t): 1 | 4`.
- [ ] **Step 1: Write the failing tests.**
  - An armed run gives freezes in time order, including labels `HANDGUN`, `FIRST ROUND FIRED` and an orbit freeze.
  - A phone run gives the label `UNKNOWN OBJECT` and text containing `cell phone`.
  - **Every hold is finite and ≤ 12.4** (no unbounded waiting).
  - **A freeze whose `t` is past `rec.duration` is dropped.** A recording that ends 0.2 s after `down` has no freeze after its duration.
  - `speedAt` is 1 inside any window and 4 outside.
  - The summary for a phone run contains `No weapon was recovered`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit `feat(director): incident video plan with non-blocking timings`.

### Task 9: Client foundation — renderer, bodycam pass, level view, menu

**Files:**
- Create: `packages/client/index.html`, `src/{main,app,loop,settings,quality,debugApi}.ts`, `src/render/{renderer,bodycamPass,levelView,humanView,lights}.ts`, `src/ui/{menu.ts,styles.css}`, `playwright.config.ts`, `e2e/boot.spec.ts`

**Interfaces:**
- Consumes: sim `createWorld`, `step`, `World`. Shared `Level`.
- Produces:
  - `type Quality = 'low'|'medium'|'high'`. `QUALITY: Record<Quality,{renderScale:number; shadows:boolean; shadowMap:number; bloom:boolean}>`, with low {0.6,false,512,false}, medium {0.85,true,1024,true}, high {1,true,2048,true}. The default is `medium`.
  - `Settings = { gore:'full'|'reduced'|'off'; driver:'random'|'asHappened'|'fight'|'comply'|'flee'; sens:number; quality:Quality }`, persisted with try/catch.
  - `createRenderer(canvas, quality): { render(scene, camera, post:PostParams):void; exposure:number; setQuality(q):void }`. The post shader is ported verbatim from the prototype's latest version (mipmap bloom, block 0.62/0.7, exposure clamp 0.35–4, target 0.11).
  - `buildLevelView(level): { scene; strobe(t:number):void; sedanDoor:Object3D; groundGun:Mesh }`: port the prototype geometry, materials and lights, driven by the level JSON.
  - `createHumanView(colors): { root; applyPose(pose:number[]):void; partMeshes:Mesh[] /* same order as sim part indices */; hand:Object3D; head:Object3D; chest:Object3D; gun:Object3D; phone:Object3D }`
  - `window.__ci` (only with `?test=1`): `{ mode(); world(); start(opts); advance(seconds) /* steps sim synchronously */; input(partial:Partial<PlayerInput>); stats(){ decals:number; events:number } }`
  - Menu port: the call details card, gore / driver / sensitivity controls, plus a **Graphics: Low / Medium / High** control and a **Driver: "As it happened"** option, and the Start button.
- [ ] **Step 1: Write the failing e2e test** `boot.spec.ts`:
  - Loads `/?test=1` with no page errors, and the menu shows the "Critical Incident" heading.
  - After `__ci.start({seed:1, driverMode:'comply'})` and `advance(1)`, a screenshot's centre region isn't uniformly black (mean luminance > 3/255).
  - At viewport 800×600 the Start button can be scrolled into view and clicked.
  - At 1600×900 the canvas is letterboxed to 16:9.
- [ ] **Step 2:** Run `npm run test:e2e`. Expected: FAIL.
- [ ] **Step 3:** Implement. The loop uses a fixed-step accumulator (max 5 steps per frame) and interpolates render positions between the last two sim states. Playwright launches Chromium with `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader`, `--trace off`, against `vite preview`.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit `feat(client): renderer, bodycam pass, level view, menu`.

### Task 10: Client gameplay — input, camera rig, viewmodel, HUD, audio, gore, review screen

**Files:**
- Create: `src/input.ts`, `src/camera/rig.ts`, `src/render/{viewmodel,gore}.ts`, `src/audio/{sfx,speech}.ts`, `src/hud/hud.ts`, `src/ui/review.ts`, `e2e/play.spec.ts`
- Test (unit, vitest in client): `packages/client/test/rig.test.ts`

**Interfaces:**
- Produces:
  - `createCameraRig(): { update(o:Frame['officer'], dt:number): { pos:Vec3; quat:[number,number,number,number]; bobX:number; bobY:number; angVel:number; rollShutter:number }; reset(o):void }`: a port of `updateCamera`, as a pure function of officer state over time. **Live play and the incident video both use it**, so the replay bodycam matches what the player saw.
  - `createGore(scene, level:'full'|'reduced'|'off'): { reset():void; applyEvent(e:SimEvent, human):void; update(dt):void; count():number }`
  - `say(text, voice:'dispatch'|'officer'|'driver'|'narrator', interrupt?:boolean): void`. Fire-and-forget. Never returns a promise that anything waits on.
  - `showReview(review:Review, handlers:{watch(); again(); menu()})`: port the review card.
- [ ] **Step 1: Write the failing tests.**
  - Rig unit test: a constant yaw step from 0 to π/2 converges within 0.5 s (error < 0.01), and `angVel` > 0 during the turn.
  - e2e `play.spec.ts`:
    - (a) Armed scripted run via `__ci` (aim at the driver after `armed`, fire until `down`, aid, clear) reaches the review screen with outcome `Suspect deceased` and verdict `Use of force: within policy`.
    - (b) Phone run: firing while `holding` gives the `Use of force: outside policy` verdict.
    - (c) **Pointer lock denied** (stub `requestPointerLock` to throw): after Start the game isn't paused, and holding ArrowLeft for 1 s changes `__ci.world().officer.yaw`.
    - (d) No page errors during either run.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. Port the HUD copy and prompts, the sfx synth, the viewmodel geometry and transforms, the gore visuals and the review card. Input builds `PlayerInput` each tick. Mouse look works with or without pointer lock, and the game pauses on Esc only if lock was actually granted.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit `feat(client): gameplay, HUD, audio, gore, review screen`.

### Task 11: Incident video player with clickable controls

**Files:**
- Create: `src/video/{player,overlay,export}.ts`, `src/ui/videoControls.ts`, `e2e/video.spec.ts`

**Interfaces:**
- Consumes: `VideoPlan`, `speedAt`, `Recording`, `createCameraRig`, `createGore`, `say`.
- Produces: `createVideoPlayer(deps): { start(rec, review):void; tick(dt):void; play():void; pause():void; next():void /* jump to 1.2 s before the next freeze */; back():void /* −5 s */; seek(t):void; exit():void; phase():'intro'|'play'|'outro' }`.
  - **Timing is driven only by plan holds and clock time.** `say()` is called at the start of each intro, freeze, voiceover and outro, and never awaited.
  - `seek(t)` resets gore and re-applies every event with `e.t ≤ t` (no particles), and resets the camera rig and runs it forward from the frame 2 s before `t`.
  - Controls (DOM buttons over the canvas): Play/Pause, Back 5s, Next highlight, a timeline slider (`input type=range`, id `videoScrub`), Exit. The outro card has the buttons **Watch again** and **Back to review**. Keys Space / ← / → / Esc stay as shortcuts.
  - Overlays port the prototype's: watermark (always), timestamp, captions, freeze circles and labels, orbit line and feet, face pixelation, shot timeline, title card and summary card.
  - Export: a **Record video** button shown only if `MediaRecorder` and `canvas.captureStream` exist. It saves `critical-incident-video.webm`.
- [ ] **Step 1: Write the failing e2e test** `video.spec.ts`:
  - With `speechSynthesis.speak` stubbed to a no-op (never ends), an armed run's video goes from intro to outro, driven by `__ci.advance`-style video stepping (`__ci.videoAdvance(seconds)`, added here), within `plan` total time + 5 s. The outro shows a **Back to review** button, and clicking it shows the review screen.
  - Clicking **Next highlight** during play increases the video time.
  - Dragging `#videoScrub` to 50% sets the time to about duration/2 (±0.5 s), and the gore decal count equals the number of driver-hit events before that time.
  - **Run twice:** Run it again → at the start of run 2, `__ci.stats().decals === 0`. Run 2's video plan contains no events from run 1.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit `feat(client): incident video player with clickable controls and seeking`.

### Task 12: Publishable build, docs, parity check

**Files:**
- Create: `tools/build-artifact.mjs`, `README.md` (root: what this is, how to run `npm install`, `npm run dev`, tests, project layout)
- Modify: `prototype/README.md` (point to the real game)

**Interfaces:**
- Produces: `npm run artifact` → `artifact/index.html` (the body of `dist/index.html` with `<title>` and links kept, and no `<!doctype>/<html>/<head>/<body>` wrappers) + `artifact/assets/*`, with relative paths (Vite `base: './'`).
- [ ] **Step 1:** Write `tools/build-artifact.mjs` and run `npm run build && npm run artifact`. Expected: `artifact/index.html` exists and has no `<html` tag, and the assets are listed.
- [ ] **Step 2: Parity check.** Run all e2e tests, then a manual headless session taking screenshots at the same moments as the prototype tests (walk up, armed, shot, review, freeze, orbit, outro). Compare them side by side with the prototype screenshots. Expected: same or better on every shot. Note anything worse and fix it before publishing.
- [ ] **Step 3:** Publish `artifact/index.html` with its asset files as the new playable link.
- [ ] **Step 4:** Commit `chore: publishable build, README` and push the branch.
