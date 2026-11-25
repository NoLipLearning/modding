# Bodycam Police Co-op Game — Design

Date: 2026-11-25
Status: Ready for owner approval
Working title: **"Critical Incident"** (placeholder — Claude's call, rename freely)

---

## 1. Intent and why

A first-person **co-op police game seen entirely through a bodycam**. 1–5 players
are officers responding to calls against AI suspects and civilians. It plays
like a tactical police shooter (Ready or Not is the stated reference): slow
room clearing, shouting commands, suspects who may comply, flee, or fight,
civilians in the way, penalties for bad shoots.

What makes it different:

1. **Every mission is based on a real, publicly released bodycam incident** —
   same situation and the same way it unfolds, but with the people anonymized
   (new names, faces, and locations).
2. **It's gory and realistic** — the violence lands the way it does in real
   footage.
3. **After each mission, the game produces an AI-narrated replay of what your
   squad actually did**, styled like the "critical incident videos" police
   departments release online: narrator, freeze-frames, circled weapons,
   side-by-side bodycams, shot timeline.

The owner wants it **3D, multiplayer, and good-looking** (the photoreal,
"is this real?" bodycam look).

## 2. Goals, non-goals, anti-goals

**Goals**
- Photoreal bodycam presentation that reads as real footage at a glance.
- Co-op PvE for 1–5 players over the internet.
- Missions built from real incidents through a repeatable pipeline.
- A post-mission narrated replay ("Option A") built from recorded game data.
- Realistic, graphic gore with a settings slider.
- Levels both outdoors and **inside houses and buildings** (room clearing).
- A **Patrol Shift** mode: drive a neighborhood map and take dispatch calls
  plus on-view incidents (§6.7).
- PC (Windows) first.

**Non-goals (for now)**
- PvP / players as suspects.
- Consoles, mobile, VR.
- Side-by-side comparison with the original real incident ("Option B") —
  possible later, not in scope.
- AI-generated photoreal video (video diffusion) of runs.
- A full **open city** (GTA / LSPDFR-style: city-wide traffic, crime that
  happens on its own, cross-district chases, transport to the station). The
  owner wants this as a **later mode**, after release. It's not in this plan,
  but nothing built now may rule it out (§6.7.3).
- Dedicated server fleet / matchmaking. Friends join via invite.

**Anti-goals (would be failure even if it works)**
- Using real people's names, faces, voices, or exact addresses, or shipping the
  real footage inside the game.
- A replay system that depends on expensive per-replay cloud compute.
- An arcade shooter feel (respawns, health regen, hit markers, kill streaks) —
  that breaks the "real footage" illusion.
- Building so much up front that nothing is playable for months. Every phase
  ends in something you can play.

## 3. Constraints

- **Engine: Unreal Engine 5** (owner approved). C++ for core systems, Blueprints
  for mission scripting and tuning.
- **Development happens on the owner's Windows PC.** The cloud session used to
  write this doc cannot run the Unreal editor (no GPU, Linux). Claude can write
  C++, configs, data files, tools, and docs; compiling, running, and
  playtesting happen on the owner's machine.
- Dev PC needs roughly: modern 8-core CPU, 32 GB RAM (64 better), RTX 3060-class
  GPU or better, ~300 GB free SSD.
- Player min spec target: RTX 2070 / RX 6600-class, 16 GB RAM, at 1080p
  (Claude's call — revisit after the first performance pass).
- Rating target: mature (ESRB M / PEGI 18). Steam requires a mature-content
  disclosure.
- Running costs should stay near zero until there are players: listen-server
  hosting (one player hosts), no dedicated servers.

**Who's building it (owner's answers):** one person, **new to Unreal**, **budget
close to $0**. No deadline was given, so the plan assumes part-time work with no
fixed date. This shapes everything below:

- **Claude writes code as C++.** Blueprints are binary editor files that
  Claude can't write as text. Every C++ class exposes its tuning values
  (camera sway, compliance speed, gore amounts) to the editor, so the owner can
  adjust them without touching code. The owner's Blueprint work is limited to
  wiring assets onto Claude's classes, with click-by-click instructions.
- **Small steps, each one checked on the owner's PC.** Every task ends with
  "open the editor, press Play, you should see X". The owner reports back what
  happened: pasted compile errors, screenshots, or "it works". Nothing gets
  stacked on top of an untested step.
- **Learning is built into the plan.** Phase 0 includes Epic's free beginner
  courses (Epic Developer Community) just far enough to move around the
  editor, place things in a level, and compile.
- **The owner writes the beat sheets.** Claude can't watch videos from its
  cloud session, so the owner watches the source video and fills in a
  beat-sheet template Claude provides. Claude turns that into the mission data.
- **$0 means free sources only** (see §7.1). The "looks real" bar comes from
  lighting, the bodycam effects, night settings and free scanned assets, not
  from bought art. The bodycam filter hides a lot, which suits a $0 budget.

## 4. Approaches considered

| Approach | Trade-offs | Verdict |
|---|---|---|
| **Unreal Engine 5 from scratch** | Best photoreal lighting (Lumen/Nanite), MetaHuman characters, built-in network replication, **built-in replay recorder** (`DemoNetDriver` / `UReplaySubsystem`). Steeper learning curve, heavy dev PC. Same engine as Ready or Not and Bodycam. | **Chosen** |
| Unity (HDRP) | Easier to learn, lighter. Photoreal is much harder; no built-in replay system; more networking work. Fights the two things the owner cares about most. | Rejected |
| Mod an existing game (e.g. Ready or Not) | Fastest to something playable. Can't sell it, can't control the bodycam look, narrated replay is near impossible. | Rejected as the product; could serve as a throwaway test of mission ideas |

## 5. Decisions made by the owner

- Police bodycam first-person game, 3D, good graphics.
- Missions based on real bodycam videos, **people anonymized** (not the exact person).
- Gory.
- Player is the responding officer.
- **Co-op vs. environment** (players are all cops; AI suspects/civilians).
- Draw from Ready or Not for tactical gameplay.
- Post-mission replay = **Option A**: narrated replay of *your* run, "released
  footage" style.
- Engine = **Unreal Engine 5**.
- Levels include **interiors** (houses, apartments, buildings).
- **Free roam = "Patrol Shift"** (a neighborhood map with calls), not a full
  open city. **A full open-city mode comes later.**

Everything in sections 6–10 not listed above is **Claude's proposal** and can
be changed.

## 6. Game design

### 6.1 Core loop

```
Mission select (briefing card: "Based on a real incident, 2019, Midwest US")
  → Pre-mission: pick loadout (pistol, taser, rifle, shotgun, flashlight, cuffs, OC spray)
  → Dispatch call over radio (in the car or on foot at arrival)
  → Arrive → investigate / talk / clear / react
  → Resolution: suspect arrested / suspect down / officer down / civilians hurt
  → Debrief: score + outcome + "Generate Incident Video"
  → Watch / save / export the narrated replay
```

### 6.2 Player verbs (Ready-or-Not-style)

- Move: walk, slow walk, crouch, lean, sprint (short, noisy).
- **Commands (voice-lines, key + context wheel):** "Police! Show me your hands!",
  "Get on the ground!", "Drop the weapon!", "Stop!" Optional mic voice
  recognition later (not in MVP).
- Use: open/peek door, kick door, flashlight, mirror under door (later).
- Non-lethal: taser, OC spray, bean-bag (later), hands-on takedown on
  compliant/surprised suspects.
- Lethal: pistol, rifle, shotgun. Realistic recoil, no crosshair, sights only.
- Restrain: cuff compliant suspects and civilians; report to dispatch.
- Medical: apply tourniquet / call EMS for wounded (affects score).
- Evidence: secure dropped weapons.

### 6.3 AI suspects and civilians

Utility/behavior-tree AI with a **compliance meter** (the Ready or Not model):
- Inputs: shouted commands, weapon aimed at them, number of officers, taser/OC,
  injuries, personality profile, mission script state.
- States: Calm → Agitated → (Comply | Flee | Fight | Surrender-then-fake |
  Barricade | Self-harm).
- **Mission scripts can trigger beats** that happened in the real incident (e.g.
  "suspect reaches into car at 00:42"), with a tunable chance of
  alternate behavior so replays differ.
- **Faithfulness rule (Claude's call):** the AI runs free by default, and a
  scripted beat fires only if its preconditions still hold. A cuffed suspect
  can't reach into the car, and a suspect who's been tased can't run. The real
  incident decides the *setup and the suspect's intentions*. What the players
  do decides how it ends. Success is judged on procedure (§6.4), never on
  matching the real outcome.
- Civilians: panic, freeze, run into line of fire, refuse to leave, film you
  on their phone.

### 6.4 Scoring / debrief

Score is about **procedure, not kills**: commands given before force, force
proportional to threat, civilians safe, wounded treated, evidence secured,
reports made. Unjustified force = mission failure or heavy penalty. A letter
grade plus a list ("Force used before warning: −15").

### 6.5 Health and damage

- No regen. Hits cause bleeding, limping, blurred/shaky camera, dropped weapon.
- Officers can be downed and revived by teammates if treated in time; otherwise
  killed (spectate teammates' bodycams).
- Body armor on torso; limbs, neck, head unprotected.

### 6.6 Gore

- Per-bone hit zones, entry/exit wounds as decals, blood spray particles,
  blood pools that grow over time, limb-impact animations, wound states on
  MetaHumans via material masks.
- **Gore slider:** Off / Reduced / Full (Claude's call). Defaults to Full;
  "Off" removes blood/wounds for streamers and stricter regions.
- No dismemberment in MVP (big art cost); revisit later.

### 6.7 Game modes and incident templates

#### 6.7.1 The core idea: everything is an incident template
Every call type is built once, as an **incident template**: a data asset that
describes the people involved (roles, personality ranges, intents and their
odds), the beats from the real incident and their preconditions, the
dispatch radio lines, the win/fail rules and the scoring rules. It also
describes **what kind of place it needs** ("roadside with room for two cars",
"house with 2+ rooms and a back door", "store with a counter").

A template can be played two ways:
- **Story mission:** placed in a hand-built level made for that incident, with
  fixed spawn points. This is the most faithful version of the real video.
- **Patrol call:** dropped into the patrol map at any **incident site** that
  matches what it needs, with people and outcome rolled randomly.

So every new mission also becomes a new patrol call almost for free. This has
to be built in from Phase 2, which is why the first mission is written as a
template plus a level, not as one-off level scripting.

#### 6.7.2 Patrol Shift mode
- **Map:** one neighborhood a few blocks wide, built with Unreal's
  World Partition. It has a main road, side streets, about 8–12 enterable
  houses and apartments, a gas station, a strip mall with a bar and a
  convenience store, a park and an alley. Night first, with day added later.
- **Incident sites:** markers placed around the map ("roadside pull-over
  spot", "house interior", "store interior", "parking lot"), each tagged with
  what kind of incident it fits.
- **The shift:** 20–40 minutes of game time. A **call generator** sends
  dispatch calls every few minutes, picking a template and a free matching
  site and rolling the people. **On-view incidents** also happen near the
  player, such as a car running a red light that you can choose to pull over.
  Calls can be accepted on the radio. Ignored calls are handed to another unit,
  with a small penalty.
- **Driving:** the patrol car uses Unreal's built-in vehicle system (Chaos
  Vehicles), with lights and siren toggles. The bodycam stays on while you
  drive, so the dashboard and windshield are in view.
- **Ambient life (kept light):** a few AI cars following simple spline
  routes, pedestrians on set paths, and lit windows. No full traffic
  simulation.
- **Co-op:** partners ride in the same car or drive their own units. Backup
  can be called to any active call.
- **End of shift:** a shift report listing every call with its grade, plus an
  **incident video for each call** (the replay system records the whole
  shift, and the director cuts one video per call).
- **Pursuits:** short foot chases and simple vehicle pullovers in this
  version. Full vehicle pursuits come later.

#### 6.7.3 Open City mode (later, after release)
A bigger map with city-wide traffic and crowds, crime that happens on its own,
vehicle pursuits, and arrests you transport to the station. It reuses the same
incident templates, call generator, AI, recording and incident video. What it
adds is world scale, traffic and crowd simulation, and pursuits. To keep that
door open, Phases 2–6 follow these rules:
- Incident templates never assume a specific level (they ask for a *kind* of site).
- The call generator, AI and recording never assume the map is small.
- The patrol map uses World Partition from day one, so it can grow.

## 7. The bodycam look

Done mostly with a post-process stack plus camera rig work; this is cheap
relative to its impact and is a top priority.

**Camera rig**
- Camera mounted on the **chest**, not the eyes: lower than eye height, offset
  to one side, doesn't follow head pitch fully. Weapon held up into frame.
- Body-driven sway: walking bob, breathing, running jolts, impacts.
- Optional "head-look" so the player can look around while the camera lags
  (tunable, as in Bodycam/Unrecord).

**Post-process stack**
- Wide-angle lens with barrel distortion (~120–140° FOV feel).
- Strong auto-exposure that blows out under flashlights and lags in the dark.
- Sensor noise/grain, slight chromatic aberration, vignette.
- **Fake video compression:** blocky macroblocking and smearing during fast
  motion, slight frame-rate stutter option.
- Rolling-shutter wobble on fast pans (subtle).
- Motion blur tuned high.
- Burned-in overlay: camera brand-style (fictional brand) + date/time + unit ID.
- Audio: clipped, compressed mic sound; muffled own voice; radio squelch.

**Lighting/world**
- Lumen global illumination, Nanite geometry, photoscanned assets from the Fab
  marketplace (check each pack's license), MetaHuman characters.
- Missions mostly at night/indoors (also hides cost and helps realism).

### 7.1 Free asset sources ($0 budget)

Check each source's license before use. Terms change, so record the license
next to each asset in `docs/asset-licenses.md`.

| Need | Free source |
|---|---|
| Characters (suspects, civilians, officers) | **MetaHuman** (free for use in Unreal) |
| Environments / props | Fab marketplace **free and monthly-free** packs; Epic's free sample projects (e.g. City Sample) for buildings and streets; Megascans only if the current Fab terms make it free |
| Animations | Unreal's built-in mannequin animations; Fab free animation packs; Mixamo (check current game-use terms). Cuffing, takedowns and tourniquets are rough or missing at first, so use simple placeholder versions and improve them later |
| Weapons | Fab free weapon packs; Unreal First Person template as a starting point |
| Sound effects / ambience | Sonniss free "GDC Game Audio Bundle" (royalty-free), freesound.org (CC0 only) |
| Voices (dispatch, suspects, civilians, narrator) | Local, free text-to-speech (e.g. Piper) with radio/phone filters applied; the owner and friends recording lines on a cheap mic |
| Fonts / UI | Google Fonts (open licenses) |

## 8. Multiplayer

- 1–5 players, **listen server** (host's PC is the server). Claude's call.
- Sessions/invites through **Steam** (Online Subsystem Steam) for release;
  LAN/direct IP during development. EOS is a fallback if Steam isn't ready.
- Unreal replication for movement, weapons, AI, doors, gore events. AI runs on
  the host only.
- Voice chat: Steam/EOS voice, **proximity + radio** channels (radio has
  squelch and filtered audio — fits the bodycam feel).
- **Player count vs. the real incident (Claude's call):** no AI officer
  teammates in the MVP. Each mission's data sets how many officers are there at
  the start, usually what the real call had. The rest of the squad arrives as
  **backup units** on staggered timers, the way backup really shows up. Solo
  players get one radio "backup ETA" that can be called in. AI squadmates are
  a possible later feature.
- Join in progress: allowed at mission start only in MVP.
- Host migration: not in MVP (mission ends if host leaves).

## 9. The narrated replay (Option A)

Goal: after a mission, produce a ~1–4 minute "Critical Incident Video" of the
squad's run, cheaply, on the player's PC.

### 9.1 Recording
- Use Unreal's built-in **replay system** (`DemoNetDriver`) on the host to record
  the full networked match. Cost: a few MB per 10-minute mission, negligible CPU.
- In parallel, record a compact **incident event log** (JSON) with timestamps:
  commands issued, shots fired (who/where/hit), injuries, deaths, compliance
  changes, arrests, civilians endangered, radio calls, EMS calls.
- After the mission the host shares the replay + log with the other players
  (file transfer over the session) so everyone can watch.

### 9.2 Building the video ("director")
1. **Highlight picker (plain game code, not AI):** rules over the event log —
   first contact, first command, weapon seen, first shot, each hit, arrest,
   officer down, end state. Produces a list of segments with times and which
   officer's camera to show.
2. **Narration script (AI text model):** send a short, anonymized summary of
   the event log (~2–5k tokens) to a cloud LLM (e.g. Claude Haiku-class model)
   with a prompt that writes it in the dry, factual tone of a department
   briefing ("At 02:14, Officer 2 entered the residence…"). Roughly a cent or
   less per replay. **Fallback when offline/no key:** templated narration from
   the same events, so the feature always works.
3. **Narrator voice:** text-to-speech. Because the budget is $0, the default
   is a **local TTS model on the player's PC** (free, no server). Cloud TTS is
   an optional upgrade later.
4. **Graphics overlay:** freeze-frame, circle/arrow around weapons, blurred
   faces of civilians (to sell the "released footage" style), shot timeline
   bar, split-screen of two officers' bodycams, title cards ("WARNING: Graphic
   content"), department-style seal (fictional).
5. **Playback:** the replay re-renders in the engine in real time on the
   player's GPU, following the director's segment list. No extra cost beyond
   normal gameplay.
6. **Export to MP4 (optional):** record the playback with the GPU encoder to a
   video file for sharing. Takes about as long as the video.
7. **Exports are always marked as game footage (Claude's call, firm).** Every
   exported MP4 has a permanent corner watermark ("GAME FOOTAGE — <game name>")
   and an end card. The agency, seal and camera brand are visibly fictional.
   This stops clips being passed off online as real police releases, which is
   a legal and platform risk, and it's free advertising.

### 9.3 Cost control ($0 budget)
- **Build order:** template narration and local TTS first. That version costs
  nothing and works offline. AI-written narration is added afterward as an
  upgrade.
- When AI narration is added, API keys never go in the game. A tiny endpoint
  on a free-tier serverless host passes narration requests through to the
  model, rate-limited per Steam ID. During development, cost is effectively
  $0 (a few test replays a day at about a cent or less each). At release it's
  about $0.01 per replay with local TTS. A daily spending cap turns AI
  narration off and falls back to the templates if it's hit.
- The template fallback means the game never breaks if the service is down or
  the cap is reached.

## 10. Missions from real incidents — content pipeline

### 10.1 Sourcing rules
- Source only **publicly released** bodycam footage (department releases,
  public-records releases, court exhibits). Keep a source log per mission
  (URL, date released, agency) for internal reference.
- **Footage is reference only.** Never ship it, never trace faces or voices from it.
- **Anonymize everything:** new names, new faces (MetaHuman generated), new
  voices, fictional city/agency, changed addresses and street layouts. Keep the
  *situation and sequence*, not the identity.
- Avoid incidents still in active litigation or extremely high-profile cases
  that are identifiable by sequence alone (Claude's call — reduces legal and PR
  risk).
- **Early legal check at $0 (Claude's call):** before Phase 2, look for free
  advice on the premise, the "based on a real incident" briefing card, and the
  anonymization rules. Options are a law school clinic or a "volunteer lawyers
  for the arts" group. If none is available, the safe default until a paid
  review is affordable is the wording **"inspired by real incidents"**, with no
  date or region on the card. Paid review before commercial release. Either
  way the pipeline stays the same. Only the briefing card and marketing
  wording change.

### 10.2 Per-mission workflow
```
1. Pick incident         → source log entry, content warning level
2. Break it down         → "beat sheet": timeline of what happened, second by second
3. Mission script        → data file: location, NPCs, personalities, forced beats,
                           branch chances, dispatch radio lines, win/fail rules
4. Level blockout        → greybox the location (apartment, gas station, roadside…)
5. Playtest the blockout → does it feel like the video? adjust beats
6. Art pass              → photoscanned assets, lighting, props
7. Characters            → MetaHumans + outfits + voice lines (actors or TTS)
8. Audio pass            → radio, ambience, voices
9. Replay check          → run the mission, generate the incident video, check
                           the highlight picker catches the key moments
10. Polish + ship
```
Missions are **data-driven**: a mission is an **incident template** (§6.7.1)
plus a level, so new missions mostly need content, not new code. Each new
template also becomes a Patrol Shift call once it has a matching site type in
the patrol map.

**Interiors:** house and apartment levels are built from a shared kit of
modular walls, doors, windows, stairs and furniture, so a new house is quick
to put together. Doors can be opened, peeked and kicked, and rooms are lit by
lamps and TVs or are dark. The same kit builds the enterable houses in the
patrol map.

### 10.3 Launch mission set (proposal)
Start with 3 small, very different call types, then grow:
1. **Traffic stop that turns violent** (roadside at night) — first mission,
   smallest level.
2. **Domestic disturbance in an apartment** (close-quarters, civilians).
3. **Armed person at a gas station / convenience store** (open + interior).

## 11. Project phases (each ends playable)

| Phase | What you get | Rough size (solo beginner, part-time) |
|---|---|---|
| 0. Setup + learn the basics | Install Unreal + Visual Studio, beginner courses, UE5 project in this repo from the First Person template, first C++ class compiles and shows up in the editor | 2–4 weeks |
| 1. Bodycam feel | Walk around a greybox level with the chest camera, post-process look, one pistol, flashlight. **Look test: does it look real?** | 4–6 weeks |
| 2. One mission, solo | Traffic stop as the first **incident template** + level: AI suspect with compliance, commands, damage, gore, scoring, debrief | 8–12 weeks |
| 3. Co-op | Same mission with 2–5 players over LAN/IP, then Steam invites; voice + radio | 6–10 weeks |
| 4. Replay | Record → event log → highlight picker → template narration + local TTS → playback with overlays → MP4 export with watermark; then AI narration upgrade | 6–10 weeks |
| 5. Content pipeline + interiors | Beat-sheet template, modular house/apartment kit, doors and room clearing; missions 2 (apartment domestic) and 3 (gas station) | 10–20 weeks |
| 6. Patrol Shift | Neighborhood map (World Partition), drivable patrol car, incident sites, call generator, on-view traffic stops, light ambient traffic and pedestrians, shift report with one incident video per call | 12–20 weeks |
| 7. Polish & release prep | Performance, settings, gore slider, Steam page ($100 fee), legal review, early access | 8–12 weeks |
| Later | **Open City mode** (§6.7.3), vehicle pursuits, more missions, day/night | After release |

Total: about **1.5–2.5 years part-time** to early access (Claude's call: Patrol
Shift goes in before early access, because it's a big part of what makes the
game worth buying. If time runs short, early access can ship after Phase 5
with Patrol Shift as the first big update). These are honest,
rough estimates. Phases 1–2 are where the fun first shows up, and the look
test at the end of Phase 1 is the first real "is this worth it?" check.

## 12. Repository and tooling (Claude's calls)

- UE5 project lives in this repo (`noliplearning/modding`) under `Game/`.
- **Git LFS** for the project's own `.uasset`, `.umap`, textures and audio.
  GitHub's free LFS storage is small, so **downloaded asset packs aren't
  committed**. They're listed in `docs/asset-licenses.md` with download links
  and git-ignored, since they can always be downloaded again. The owner also
  keeps a local backup of the whole project folder on an external drive or
  second disk.
- `docs/` for design, mission beat sheets, and source logs.
- `Tools/` for scripts (e.g. event-log → narration prompt builder, replay
  director tests that can run without the editor).
- Narration service in `Services/narration/` (small serverless function).

## 13. Left to the builder

- Exact UE5 version (latest stable at Phase 0) and plugin choices (e.g.
  Advanced Sessions, GAS vs. custom ability system).
- Class/module layout, naming conventions.
- AI implementation details (Behavior Trees vs. State Trees).
- Which marketplace assets to buy, within licensing rules.
- Specific LLM and TTS providers, within the cost targets in §9.3.
- Exact post-process parameter values.

## 14. Open risks

- **Scope.** Photoreal + co-op + AI + replay is a lot. The phase plan is the
  mitigation; cut scope inside a phase before slipping it.
- **Legal / public reaction** to recreating real incidents with gore. Mitigated
  by anonymization rules (§10.1) and a legal review before release.
- **Platform policy.** Steam allows mature violent content with disclosure;
  marketing to minors is off the table.
- **LLM narration of graphic content.** Some providers may soften or refuse
  graphic descriptions; keep narration clinical ("struck in the torso") and keep
  the template fallback.
