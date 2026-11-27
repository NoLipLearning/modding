# Phase 1 — Ragdolls and Look Upgrade — Design

Date: 2026-11-25
Status: Ready for owner approval
Parent design: `docs/superpowers/specs/2026-11-25-bodycam-police-game-design.md` (Phase 1 in §11)
Builds on: Phase 0 (`docs/superpowers/plans/2026-11-25-phase0-foundation.md`), branch `claude/practical-edison-bwcrqu`

---

## 1. Intent and why

The owner played Phase 0 and asked for two things:

1. **Ragdolls.** When someone is **tased** or **shot**, the body should go limp and move
   with physics: **fluid and funny when they ragdoll**. Today the driver snaps into a fixed
   "lying down" pose.
2. **Keep building at high detail.** This is Phase 1 of the parent design: real people,
   models, textures, lighting and sound. The owner allows helper agents and asked for "no
   mistakes", which here means every change is tested and independently reviewed.

The owner handed the "how" to Claude ("whatever you think is best"). Everything below
that isn't quoted from the owner is **Claude's call**.

## 2. Split into 1A and 1B

The free character, vehicle and sound packs (Quaternius, Kenney, Sonniss) can only be
downloaded through itch.io / web pages this cloud session can't automate. Poly Haven
textures and props *are* reachable. So:

- **Phase 1A (this design, build now):** ragdolls, real textures and props from Poly
  Haven, and lighting upgrades. Needs nothing from the owner.
- **Phase 1B (outline only, §9):** real rigged characters and animations, real cars, and
  recorded audio. Starts when the owner drops the free packs into the repo. 1A must not
  block it, and the ragdoll must drive skinned characters the same way it drives the
  box figures.

## 3. Goals, non-goals, anti-goals (1A)

**Goals**
- Tased: the body **locks stiff and twitches** (about 0.8 s), **topples**, and settles
  as a ragdoll. The driver stays down for the rest of the tase, then is cuffable as today.
- Shot (incapacitating or fatal): the body is **knocked along the shot direction** at the
  hit point, limbs flail and flop, and it settles naturally on the ground and against cars.
- Takedown: a short, floppy fall into prone.
- **Ragdoll setting: Realistic / Floppy (default) / Ridiculous.**
- Shots still hit the ragdolled body correctly (head/torso/limb zones). Wounds stay
  stuck to the right body part as it flops.
- **The incident video shows exactly what happened**: same flop, same landing.
- Real PBR textures on the road, gravel, grass, house walls and roofs; real props.
- Lighting: volumetric flashlight / headlight / streetlight beams in light fog, a wet-road
  option, better shadows on High.
- Everything still runs at the Medium preset in a mid-range browser.

**Non-goals (1A)**
- Getting back up from a ragdoll into a standing animation (the driver never stands up
  after a ragdoll in this mission; cuffing works on the ragdolled body).
- Ragdolling the officer (officer death keeps the current camera slump).
- Car physics / Rapier (comes with driving in Patrol Shift).
- Real characters, cars and audio (1B).

**Anti-goals**
- Ragdoll physics that run only on screen, so replay, co-op or hit detection disagree
  with what you saw.
- Bodies that explode, jitter forever, sink into the road or pass through cars.
- "Ridiculous" becoming the default, or tied to gore. Gore and ragdoll are independent
  settings.
- Frame-rate drops when a ragdoll is active.

## 4. Approaches considered

| Approach | Trade-offs | Verdict |
|---|---|---|
| **A. Particle-and-stick ("Verlet") ragdoll inside the sim** | Small, pure TypeScript, deterministic, easy to make floppy and silly, testable in Node. Collisions are spheres vs ground and boxes, which is enough for road and cars. | **Chosen** (Claude's call; owner delegated) |
| B. Rapier physics engine in the sim | Realistic joints and collisions; we'll need it for driving. Bigger WASM dependency and setup; overkill for one floppy body now. | Deferred to Patrol Shift |
| C. Ragdoll only on screen (client) | Fastest, but the video, hit detection and future co-op would disagree with what happened. | Rejected (anti-goal) |

## 5. Ragdoll design (sim)

### 5.1 Body model
- **14 particles**: head, neck, pelvis, shoulderL/R, elbowL/R, handL/R, hipL/R, kneeL/R,
  footL/R. Each has a position, previous position (Verlet), radius and mass.
- **Initialised from the current animated pose** at the moment of ragdoll start (from
  `forwardKinematics`), with initial velocity from the last two ticks' joint positions,
  so the motion carries on with no pop.
- **Constraints** (solved 8–12 iterations per substep, 4 substeps per 30 Hz tick):
  - **Bones**: fixed distance (neck-head, neck-pelvis, shoulders-neck, upper/lower arms,
    hips-pelvis, thighs, shins).
  - **Torso box**: cross-braces (shoulderL-hipR, shoulderR-hipL, shoulder-shoulder,
    hip-hip) so the torso doesn't fold like paper.
  - **Joint limits** as min/max distances (hand-to-shoulder, foot-to-hip, head-to-pelvis),
    so elbows, knees and the neck can't bend backwards to absurd angles. Ridiculous
    loosens these.
- **Collisions**: every particle vs the ground (y = 0) with friction, and vs level
  `colliders` boxes (cars, houses, trees, poles) with push-out plus friction.
- **Damping** per style; **sleep** when total motion drops below a threshold for 0.5 s
  (stops jitter, saves CPU). Any new impulse wakes it.

### 5.2 Styles (data, not code)
`content/physics/ragdoll.json` (zod-validated) holds the three styles. Each style has:
- impulse scale
- gravity scale
- damping
- joint-limit looseness
- bounce
- spin
- taser twitch strength
- stiff duration

| Style | Feel |
|---|---|
| Realistic | Modest knock-back, quick settle, tight joints |
| **Floppy** (default) | Bigger knock-back, loose limbs, a little bounce, longer flop |
| Ridiculous | Huge knock-back and spin, very loose joints, extra bounce and slightly floaty gravity, long twitchy taser dance |

The style is a **world option** (`WorldOpts.ragdoll`) and is recorded with the run, so the
replay uses the same style.

### 5.3 Triggers
| Event | Ragdoll behaviour |
|---|---|
| `tased` | **Stiff phase** (`stiffDuration`): every constraint rigid, random twitch impulses each tick, centre of mass pushed to topple. Then floppy. Stays ragdolled until the tase ends; then the driver is `prone` **at the ragdoll's resting place** and can be cuffed. |
| `down` (shot, dead or incapacitated) | Impulse at the hit particle along the shot direction (zone-scaled: head > torso > limb), plus a little spin. Stays ragdolled. |
| `fall` (non-fatal hit → prone) | Same as `down` but a smaller impulse; settles, then the driver is `prone` at that spot. |
| `takedown` (success) | A small shove away from the officer; settles, then `prone`. |
| Further shots on a ragdolled body | Add impulses at the hit particle (body jerks). |
| Cuffing a ragdolled body | Allowed. The driver's state becomes `cuffed`; the body **stays a ragdoll** where it lies, and a soft constraint pulls both hands together behind the pelvis, so the cuffs are visible without a re-pose animation. |

**Once ragdolled, always ragdolled (Claude's call).** A driver who has ragdolled stays a
ragdoll for the rest of the run, settled or not. The state machine still says
`tased → prone → cuffed` / `down`, but the body, hit volumes and wound frames stay
particle-based. A ragdolled driver **never gets back up**, so the flee-intent "get up and
run" from `prone` is blocked once `ragdolled` is set. The flee path still works from a
`prone` reached by obeying "Get on the ground" (no ragdoll). That costs some escapes after a
takedown or tase, which is realistic.

While ragdolled, the driver's `pos`/`yaw` follow the pelvis and head particles every tick,
so AI, interactions, distance checks and dropped-gun placement keep working.

**Style changes feel, not outcomes (Claude's call).** Every style must produce the same
mission result for the same inputs: same states, same review outcome and grade. Only where
the body comes to rest may differ. Knock-back speed is capped per style, and particles are
clamped to the level bounds. Tests run the scripted armed, phone and taser scenarios under
all three styles and compare review outcomes. The director's distance narration uses
positions at the first shot (before any ragdoll), so it doesn't change.

### 5.4 Hit detection and wounds while ragdolled
- `hitVolumes` builds capsules from **particle pairs**, using the **same 11 part indices**
  as today (head, chest, pelvis, arms, legs).
- Each part has a **segment frame**: origin at its first particle, Y axis along the bone,
  twist taken from the body's facing (shoulder/hip cross vector). It is computed by one
  shared function, `segmentFrame`, used by both the sim and the client. A wound's `local`
  point is stored in that frame, so it stays on the right spot as the body flops and during
  replay seeks.
- Animated (non-ragdoll) parts keep today's joint frames. Switching is per state, not
  mid-hit.

### 5.5 Recording and replay
- `Frame.driver` gains `ragdoll: number[] | null` (14 × xyz). When set, renderers use it
  instead of the pose. The video plays the **recorded** particles, so it matches exactly
  without re-simulating.
- Determinism: all randomness (twitch impulses, spin) uses `world.rng`.

## 6. Rendering ragdolls (client)
- When `frame.driver.ragdoll` is present, each body part's pivot group is placed with a
  **world transform** from `segmentFrame` (the box human's groups are re-parented to the
  scene root while ragdolled, and restored after).
- Smooth 60 fps: particle positions are interpolated between the last two sim frames
  (same as the camera blending from Phase 0's fix).
- Gore keeps working: wounds are children of the pivot groups, and blood pools spawn under
  the pelvis particle when the body settles.
- 1B's skinned characters use the same segment frames to set bone rotations.

## 7. Look upgrade (1A)

### 7.1 Assets: fetch, store, license
- `tools/fetch-assets.mjs` downloads a **pinned list** (`content/assets/manifest.json`:
  id, type, resolution, license, source URL) from the Poly Haven API at **1k** (2k for the
  road), checks file sizes and writes `content/assets/<id>/…`.
- **Assets are committed to the repo (Claude's call).** They're plain JPG + GLB, no Git LFS
  yet (well under GitHub's per-file limit), so CI, the browser tests and publishing never
  need network access. The fetch script exists only to reproduce or refresh them. KTX2 /
  meshopt compression and LFS come in 1B if the budget needs them.
- Each asset is logged in `docs/asset-licenses.md` (all Poly Haven assets are CC0).
- Budget: **≤ 40 MB total** shipped assets in 1A (published pages allow 64 MB per publish
  and 16 MB per file). Textures are JPG, models are glTF/GLB.

### 7.2 What changes on screen
| Area | Change |
|---|---|
| Road | Poly Haven asphalt (albedo, normal, roughness), worn lane paint, a **wet-road option** (lower roughness, puddle mask) |
| Shoulder / ground | Gravel and grass PBR sets |
| Houses | Brick or plaster walls, roof material, window frames, porch light glow |
| Props | Poly Haven fire hydrant, chain-link fence (replacing the box fence), barrels and boxes, trash, cones if available |
| Beams | Volumetric light cones for the flashlight, patrol headlights/takedown light and streetlights (additive cone meshes with soft edges and noise) |
| Shadows | High preset: streetlight shadows on, contact-hardening softness, bigger maps |
| Sky | Faint night HDRI for subtle reflections on cars and wet road (Poly Haven, CC0) |

Box-built cars and people stay until 1B. Everything uses the existing light rig and the
bodycam post pass.

### 7.3 Settings additions
- **Ragdoll:** Realistic / Floppy / Ridiculous.
- **Wet roads:** On/Off (default On at night).
- The Graphics preset gains control of volumetric beams (off on Low).

## 8. Quality bar ("no mistakes")
- Built with **subagent-driven development**: a fresh implementer per task, plus a
  reviewer per task and a final whole-branch review.
- Sim ragdoll **unit tests**:
  - stays above ground
  - bone lengths within 3%
  - settles within 6 s
  - never produces NaN
  - same seed gives the same result
  - a shot pushes the body along the shot direction
  - taser stiff phase, then collapse
  - style changes displacement in order (Realistic < Floppy < Ridiculous)
  - pushes out of car boxes
  - shots hit the ragdolled body with correct zones
  - wounds' local points map back to the same world spot after the body moves
- **Browser tests**:
  - taser and shooting runs reach the review screen
  - a screenshot shows the body on the ground
  - the video's ragdoll frames equal the live frames
  - no page errors
  - frame time with an active ragdoll stays within budget
- **Visual check**: before/after screenshots of road, houses, beams and the ragdoll,
  compared with Phase 0.

## 9. Phase 1B outline (after the owner's downloads)
- Quaternius *Universal Base Characters* + *Universal Animation Library* (CC0): rigged,
  skinned humans with walk, run, idle, hands-up, kneel, aim and falls. These are mapped
  onto the sim's pose/joint model, and the ragdoll drives the bones through §6.
- Quaternius *Downtown City Kit* (or Kenney car kit, CC0): real sedan and police car,
  street props.
- Recorded audio (CC0): gunshots, taser crackle, footsteps, radio.
- Officer hands and a modeled pistol.
- Owner task: download the zips (exact links and clicks provided) and drop them into
  `content/incoming/` (or attach them in chat).

## 10. Left to the builder
- Exact constraint stiffness and iteration counts within §5.1 ranges; style numbers
  (tuned by screenshot and feel, recorded in the JSON).
- Which specific Poly Haven asset IDs, within the list and budget.
- Volumetric beam shader details.

---

## 11. Added by the owner: talking to the suspect, things going sideways, audio

Owner's words: commands "aren't on screen once he's finally out of the car and you need
to interact. Think of a better system for making orders and the randomness of something
going sideways", plus better audio "and all that good stuff". The owner asked for all of it
("do it all"). **Build order: ragdolls (§5–6) → interaction (§11.1–11.3) → audio (§11.4) →
look (§7).** Each stage is its own plan with its own reviews.

### 11.1 Command wheel (Claude's call: option A, Ready-or-Not style)
- **Hold T** (or middle mouse) to open a radial wheel in the centre of the screen. While it's
  open, mouse movement picks a slice instead of turning (the world keeps running in real
  time). Release to issue it. Number keys 1–8 pick a slice directly.
- **Tap T** to give the **smart default**: the best order for the moment, shown in the hint bar.
- **Context hint bar** (always visible at the bottom while a suspect is near): the suspect's
  visible cues (e.g. *hands not visible · agitated · in vehicle*), what Q does now, and
  the X / H / Enter prompts. The Tab help sheet still exists.
- **Slices change with the situation**, with three sub-wheels:
  - **Orders** (top level), context-dependent:
    - Step out of the vehicle
    - Turn off the engine
    - Hands on the steering wheel
    - Show me your hands
    - Don't move / Stop
    - Turn around
    - Walk backwards toward me
    - Get on your knees
    - Get on the ground
    - Drop the weapon
    - Hands behind your back
  - **Talk**:
    - License and registration
    - Do you have any weapons on you?
    - Whose car is this?
    - Calm down, talk to me (de-escalate)
    - Explain the stop ("You've got a warrant")
    - You're under arrest
  - **Restrain**: pat down (search), handcuff. Holding X still cuffs.
  - **Radio**: request backup, run plate, request EMS, shots fired.
- The old one-key commands (E, G, T) are removed; Q becomes the wheel. Help, menu and tests
  are updated to match.

### 11.2 The suspect's hidden mood (sim)
- New hidden values per run: **fear, anger, panic** (0–100), plus **deception** and the
  existing intent and compliance.
- Calm, clear, well-timed orders and **Talk / de-escalation** lower anger and panic.
- **Over-aggression** raises anger and panic. That means shouting the same order over and
  over, pointing a gun at someone who is already complying, or getting in his face. High
  panic or anger can **flip intent** (comply → flee, flee → fight) through the twist system.
- Answers to Talk lines depend on mood and truthfulness: lying, refusing, stalling, or
  cooperating. They come back as `speak` events, so captions, the incident video and the
  review all see them.
- The review gains procedure items: explained the reason for the stop, asked about weapons,
  patted down before transport, used de-escalation, and over-aggression (penalised).

### 11.3 "Going sideways": twists (incident-template data)
- Each incident template lists **twists** with odds and preconditions, in the same style as
  the reach beat. At the start the sim **secretly rolls 0–2 twists** (seeded). In "As it
  happened" mode they're pinned to the real call's twist.
- Twists for the traffic stop (single suspect):
  - **Waistband gun**: the gun is on his body, not in the car. A pat-down finds it, or he
    pulls it later.
  - **Pull away during cuffing**: may then flee or fight.
  - **Bolt during the pat-down**.
  - **Fake surrender**: hands up, then a sudden reach.
  - **Stalling in the car**: won't get out, needs repeated orders or explaining the stop.
  - **Lies about the car**: "running the plate" on the radio reveals the mismatch, which
    raises his panic.
- Every twist fires only if its preconditions still hold (Faithfulness rule), and is
  logged as an event, so the incident video can narrate it ("While being handcuffed, the
  driver pulls away").
- **Not in this stage:** a passenger or second person. That needs multi-character AI and
  comes with civilians in Phase 2.

### 11.4 Audio
- **Spatial sound**: every sound is placed in 3D (stereo pan + distance falloff) relative
  to the chest camera.
- **Voices**: pre-generated voice lines (local TTS, run once by a build script) if a free
  offline TTS model is reachable from the cloud session. Otherwise browser speech stays.
  Either way, the radio voices get a radio filter (band-pass, squelch, crackle) when
  pre-generated.
- **More sound effects**:
  - car door open and slam, engine idle near the cars
  - footsteps that change with the surface (asphalt / gravel / grass)
  - cuff ratchet, taser crackle for the whole tase
  - ear-ringing and muffled hearing after nearby gunshots, heavy breathing when hurt
  - distant ambience (dog bark, far traffic, radio chatter)
  - the bodycam mic's clipping kept
- 1B replaces synthesized sounds with recorded CC0 ones once the owner's downloads arrive.
