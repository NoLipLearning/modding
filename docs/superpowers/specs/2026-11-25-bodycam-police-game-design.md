# Bodycam Police Co-op Game — Design

Date: 2026-11-25 (revised: switched to web tech for speed)
Status: Ready for owner approval
Working title: **"Critical Incident"** (placeholder, rename freely)

---

## 1. Intent and why

This is a first-person **co-op police game seen entirely through a bodycam**.
One to five players are officers responding to calls against AI suspects and
civilians. It plays like a tactical police shooter (Ready or Not is the stated
reference): slow room clearing, shouted commands, suspects who may comply,
flee or fight, civilians in the way, and penalties for bad shoots.

What makes it different:

1. **Every mission is based on a real, publicly released bodycam incident.**
   The situation and the way it unfolds stay the same, but the people are
   anonymized with new names, faces and locations.
2. **It's gory and realistic.** The violence lands the way it does in real
   footage.
3. **After each call, the game produces an AI-narrated incident video of what
   your squad actually did.** It is styled like the "critical incident videos"
   police departments release, with a narrator, freeze-frames, circled
   weapons, a 3D reconstruction angle and a shot timeline.
4. **There's more than set missions.** Missions happen outdoors and inside
   houses, and there's a **Patrol Shift** mode where you drive a neighborhood
   and take calls. A full **Open City** mode comes later.

The owner wants it 3D, multiplayer, good-looking, and **built fast**. The
owner played the browser prototype, liked its look, and asked for that look
improved rather than spending years in Unreal.

## 2. Goals, non-goals, anti-goals

**Goals**
- A bodycam presentation that reads as real footage at a glance. The bar is
  "the prototype, clearly improved" (§7).
- Co-op PvE for 1–5 players over the internet.
- Missions built from real incidents through a repeatable pipeline.
- Levels outdoors and **inside houses and buildings** (room clearing).
- A post-call narrated incident video built from recorded game data.
- Realistic, graphic gore with a Full / Reduced / Off setting.
- **Patrol Shift** mode (§6.7).
- **Code that's easy to build on:** clean structure, automated tests, and
  every change checked by running the game.
- Plays in a desktop browser first. A desktop app for Steam comes later.

**Non-goals (for now)**
- PvP, or players as suspects.
- Consoles, mobile, VR.
- Side-by-side comparison with the original real incident (possible later).
- AI-generated photoreal video of runs.
- A full **Open City** mode. The owner wants it later, after release. It's
  not in this plan, but nothing built now may rule it out (§6.7.3).
- Matchmaking with strangers. Friends join by link or invite.

**Anti-goals (would be failure even if it works)**
- Using real people's names, faces, voices or exact addresses, or shipping
  real footage inside the game.
- Exported videos that could pass as real police releases. They always carry
  a GAME FOOTAGE watermark (§9).
- An incident video that depends on expensive cloud compute per replay.
- An arcade feel: respawns, health regen, hit markers, kill streaks.
- One giant file or tangled code that every new feature has to fight. The
  prototype was a single file on purpose, because it was throwaway. The real
  game must not grow that way.
- Long stretches with nothing playable. Every phase ends in a build the owner
  can play from a link.

## 3. Constraints

- **Who's building it:** one owner who is **new to game dev**, with a budget
  **close to $0** and no deadline. **Claude writes and tests the code.** The
  owner plays builds, gives feedback, and writes beat sheets from real videos.
- **Claude must be able to build, run and check everything in its cloud
  session.** That's the whole reason for choosing web tech: Claude runs the
  game in a headless browser, plays scripted scenarios, takes screenshots and
  runs the tests, with no compile-and-report loop through the owner.
- **Network:** the cloud session currently reaches npm and GitHub only.
  Downloading free 3D assets needs a few more hosts allowed (§7.2). The owner
  approves this once.
- **Player hardware target:** a mid-range gaming PC or laptop with a discrete
  GPU in Chrome or Edge, running 60 fps at 1080p with the internal render at
  1280×720 and upscaled. The low resolution suits the bodycam look and saves
  a lot of GPU. Integrated graphics get a "low" preset.
- **Rating:** mature (ESRB M / PEGI 18). Steam needs a mature-content disclosure.
- **Running costs ~$0** until there are players (§8.3).

## 4. Approaches considered

| Approach | Trade-offs | Verdict |
|---|---|---|
| **Web tech: TypeScript + three.js** (the prototype's tech, rebuilt properly) | Claude can build, run, play-test and screenshot it alone, so it's by far the fastest. Plays from a link, and the owner installs nothing. The graphics ceiling is below Unreal (no Lumen or MetaHumans), and a huge open city is harder. | **Chosen** (owner picked) |
| Godot 4 | Text-based project files Claude can write, and better rendering than the browser. Claude can't easily see or play-test it, so the owner would be back to testing every step. | Rejected |
| Unreal Engine 5 (previous plan) | Best graphics and a built-in replay system. Claude can't run it, the owner is new to it, and it would take about 1.5–2.5 years. | Rejected for speed |

## 5. Decisions made by the owner

- Police bodycam first-person game, 3D, good graphics.
- Missions based on real bodycam videos, **people anonymized**.
- Gory.
- Player is the responding officer.
- **Co-op vs. environment.**
- Draw from Ready or Not for tactical gameplay.
- Post-call replay = **narrated replay of your own run**, "released footage" style.
- Levels include **interiors** (houses, apartments, buildings).
- Free roam = **Patrol Shift** (a neighborhood map with calls), not a full
  open city. **Open City mode comes later.**
- **Build it with web tech (approach A)**, improving the prototype's look,
  for faster development.
- The code must be easy to build on and well written.

Everything else below is **Claude's proposal** and can be changed.

## 6. Game design

### 6.1 Core loop (story mission)
```
Mission select (briefing card: "Inspired by real incidents")
  → Loadout (pistol, taser, flashlight, cuffs; rifle/shotgun later)
  → Dispatch call on the radio
  → Arrive → investigate / talk / clear / react
  → Resolution: in custody / suspect down / officer down / suspect fled
  → Review screen: grade, findings, "what the driver really had"
  → Incident video (watch, skip around, export)
```

### 6.2 Player verbs
- Move: walk, sprint, crouch, lean (later), slow walk.
- **Commands** on keys with a context wheel: "Show me your hands!", "Get on the
  ground!", "Drop the weapon!", "Step out of the vehicle!", "Stop!", plus
  "Come here" and "Leave the area" for civilians. Mic voice commands later.
- Doors: open, peek, kick. Flashlight.
- Less-lethal: taser, takedown. OC spray later.
- Lethal: pistol at launch, rifle and shotgun later. No crosshair; you aim
  with the sights.
- Restrain (hold to cuff), secure weapons, render aid / call EMS, radio
  dispatch, call backup.

### 6.3 AI suspects and civilians
- **Compliance meter** (0–100) driven by commands, whether a weapon is aimed
  at them, distance, the number of officers, injuries and personality.
- **Intent** is rolled per run from the incident template's odds (for
  example armed, compliant or runner), as in the prototype.
- **Behaviours:** comply, hands up, kneel or prone, flee, fight, barricade,
  fake surrender, and for civilians panic, freeze, film you, or refuse to leave.
- **Real incident vs. variations (Claude's call):** each story mission has a
  **"As it happened"** mode, where intent, items and beats are pinned to what
  happened in the real video (the default on first play). It also has a
  **"Variations"** mode that rolls from the template's odds. The owner's beat
  sheet records only what really happened. Claude proposes the variations and
  their odds, and the owner OKs them. Patrol calls always use variations.
- **Faithfulness rule:** the real incident sets the situation and the
  suspect's intentions. A scripted beat (e.g. "reaches into the car") fires
  only if its preconditions still hold, so a cuffed suspect can't reach. The
  players' actions decide how it ends.
- **Shoot / don't-shoot ambiguity is a core feature.** What comes out of the
  reach is rolled (gun, phone, wallet), lighting is poor, and the player
  decides. Justification is judged on what was **visible** at the moment of
  each shot.

### 6.4 Scoring / review
Scored on procedure, not kills: commands before force, force matching the
threat, civilians kept safe, aid rendered, weapons secured, reporting.
Unjustified force caps the grade at D. The review screen also reveals what the
suspect really had. (This is the prototype's system, kept and expanded.)

### 6.5 Health and damage
No regen. Hits cause bleeding, a limp, a shaky or blurred camera, or a dropped
weapon. Downed officers can be revived by teammates in time; otherwise they
spectate teammates' bodycams. Armor covers the torso only.

### 6.6 Gore
Hit zones, entry wounds as decals on characters, blood spray particles,
splatter decals on the ground and walls, and blood pools that grow over time.
Full / Reduced / Off. No dismemberment at launch.

### 6.7 Game modes and incident templates

#### 6.7.1 Everything is an incident template
Each call type is a **data file** (JSON, checked against a schema). It lists:
- the people (roles, personality ranges, intents and their odds)
- the beats from the real incident and their preconditions
- items (gun, phone, wallet, knife) and their odds
- dispatch lines, win/fail rules and scoring rules
- **the kind of place it needs** ("roadside with room for two cars", "house
  with 2+ rooms and a back door", "store with a counter")

A template plays two ways:
- **Story mission:** in a hand-built level made for that incident.
- **Patrol call:** dropped into the patrol map at any **incident site** that
  fits, with people and outcome rolled randomly.

Every new mission is also a new patrol call. This is built in from the first
mission onward.

#### 6.7.2 Patrol Shift mode
- **Map:** one neighborhood a few blocks wide, with a main road, side streets,
  about 8–12 enterable houses and apartments, a gas station, a strip mall
  (bar and convenience store), a park and an alley. Night first, day later.
  The map is split into chunks that load as you approach.
- **Incident sites:** markers tagged with what kind of incident they fit.
- **The shift:** 20–40 minutes. A **call generator** sends dispatch calls,
  picking a template and a free matching site and rolling the people.
  **On-view incidents** (a car runs a red light; you choose to pull it over)
  also happen. You accept calls on the radio; ignored calls get handed to
  another unit.
- **Driving:** a drivable patrol car (physics engine vehicle) with lights and
  siren. The bodycam stays on while you drive.
- **Ambient life, kept light:** a few AI cars on set routes, pedestrians on
  paths, lit windows.
- **Co-op:** ride in the same car or drive your own units, and call backup to
  any active call.
- **End of shift:** a report listing each call with its grade, plus an
  **incident video per call**.
- Short foot chases and simple pullovers. Full vehicle pursuits come later.

#### 6.7.3 Open City mode (later, after release)
A larger map with city-wide traffic and crowds, crime that happens on its own,
vehicle pursuits, and transport to the station. It reuses templates, the call
generator, AI, recording and the incident video. To keep that door open:
- templates never assume a specific level, only a *kind* of site;
- the simulation, call generator and recording never assume a small map;
- the world is chunk-streamed from the start.

## 7. The look

### 7.1 What carries over from the prototype (the owner liked it)
- A chest-mounted camera that lags behind your view a little, walking bob,
  breathing.
- The post-process stack: fisheye lens with chromatic edges, sensor grain,
  laggy auto-exposure that blows out under the flashlight, compression
  smearing on fast turns, rolling-shutter wobble, vignette, a burned-in
  timestamp and camera ID.
- Night scenes lit by sodium streetlights, the light bar, headlights and the
  flashlight.

### 7.2 The upgrades ("a little more improved")
| Area | Prototype | Real game |
|---|---|---|
| Characters | Boxes | **Rigged, animated 3D people** (CC0 character packs) with clothing variants, animation blending (walk, run, hands up, kneel, prone, aim, reach, fall) and **ragdolls** when shot |
| Environment | Boxes and noise textures | **Real models and textures:** cars, houses, props, foliage; scanned PBR materials for asphalt, concrete, grass and wood |
| Lighting | Basic | Better shadows, **ambient occlusion**, **volumetric beams** for the flashlight and headlights in fog, wet-road reflections, emissive bloom |
| Gore | Particles and circles | Wound decals that wrap onto characters and walls, better blood particles, growing pools |
| Weapons | Box pistol | Modeled pistol and taser with hands/gloves, sights, slide recoil animation |
| Audio | Synthesized | Real recorded gunshots, footsteps, radio and ambience (CC0 / royalty-free libraries), bodycam mic clipping kept |

**Free asset sources** (CC0 or royalty-free; every asset's license is logged
in `docs/asset-licenses.md`): Poly Haven (models, textures, HDRIs), ambientCG
(textures), Kenney and Quaternius (characters, animations, props, vehicles),
the Sonniss GDC audio bundles, and freesound (CC0 only). These sites need to
be allowed in the cloud environment's network settings (one approval from the
owner). If any stay blocked, the owner downloads that pack once and Claude
commits it.

Voices: browser text-to-speech in the prototype. The real game uses a free
local TTS model to pre-generate dispatch, suspect and civilian lines as
audio files, plus the owner and friends recording lines on a cheap mic.

### 7.3 Look test
At the end of Phase 1 (§11), owner and Claude compare the new build to the
prototype side by side on the same scene. The bar is: clearly better, and
still reads as bodycam footage.

## 8. Multiplayer

### 8.1 Model
- **Authoritative server** (Node.js) runs the same simulation code the browser
  runs in single-player. Clients send inputs; the server sends state
  snapshots at 20–30 Hz; clients interpolate and predict their own movement.
- Transport: WebSockets for MVP, which is simple and works everywhere.
  WebTransport later if latency needs it.
- 1–5 players per session, joined by a shareable link or invite code.
- Voice: proximity + radio channels via WebRTC (later in Phase 3), with radio
  getting squelch and a filter.

### 8.2 Single-player uses the same code
Single-player runs the simulation inside the browser with no server, so solo
and co-op never drift apart.

### 8.3 Hosting at ~$0
- **Development:** the server runs in Claude's session and on the owner's PC
  (`npm run server`) for LAN tests.
- **Playtests with friends:** one small server on a free or near-free tier
  (provider is Claude's call when we get there; the owner creates the free
  account).
- **Steam release:** the desktop app can host a session on the player's own
  PC (a listen server), so there's no server bill.

## 9. The incident video

### 9.1 Recording
The simulation records a compact **snapshot stream** (positions, poses, states)
at 30 Hz plus an **event log** (commands, shots with what was visible,
reveals, hits, downs, cuffs, aid, radio). A 10-minute call is a few MB. In
co-op, the server records and sends the file to everyone.

### 9.2 Building the video ("director")
1. **Highlight picker** (plain code): rules over the event log choose the
   freeze-frames and the 1× windows. Quiet stretches play at 4×.
2. **Narration script:** templates first, as in the prototype. Later an LLM
   writes the narration in a dry department-briefing tone from an anonymized
   event summary, through a tiny serverless proxy with a daily spending cap
   (about a cent per video). Templates stay as the fallback.
3. **Narrator voice:** local TTS / browser speech. **Narration never blocks
   playback.** Each freeze lasts a fixed time worked out from the text length
   and doesn't wait on the speech engine reporting back. (This fixes the
   prototype bug where the video appeared frozen.)
4. **Overlays:** title card, freeze-frames with circled items, a 3D
   reconstruction angle with distance in feet, face blur, shot timeline, and
   side-by-side bodycams in co-op.
5. **Controls:** clickable on-screen buttons (play/pause, skip to next
   highlight, back, exit, watch again), plus a draggable timeline. Keys stay
   as shortcuts. (This fixes the prototype bug where the end screen had no
   way out by mouse.)
6. **Export:** WebM/MP4 via the browser's recorder in the desktop app and in
   normal browser tabs. The **GAME FOOTAGE watermark is always burned in**,
   and the agency, seal and camera brand are visibly fictional.

## 10. Missions from real incidents — content pipeline

### 10.1 Sourcing rules
- Only **publicly released** footage. Keep a private source log per mission.
- Footage is **reference only**: never shipped, never traced.
- **Anonymize everything:** names, faces, voices, agency, city and street
  layout. Keep the *situation and sequence*.
- Avoid incidents in active litigation or that are identifiable by sequence
  alone.
- **What counts as public (Claude's call):** anything shared beyond the owner
  and invited friends. Friends-only playtests are not public. Early access on
  Steam is a commercial release and needs the paid review plus the $100 Steam
  fee. That's an owner decision when we reach Phase 7.
- **Legal at $0:** before the first public build, look for free advice (law
  school clinic, volunteer lawyers for the arts). Until then the wording is
  "inspired by real incidents", with no date or place on the card. Paid review
  before commercial release.

### 10.2 Per-mission workflow
```
1. Owner picks a public video → fills the beat-sheet template (second by second)
2. Claude turns the beat sheet into an incident template (JSON)
3. Claude builds or reuses a level from the kit; greybox first
4. Claude plays it with scripted test runs (each intent) + screenshots
5. Owner plays the build link → feedback → adjust
6. Art + audio pass
7. Incident video check: the highlight picker catches the key moments
8. Template also tagged for Patrol Shift sites
```

### 10.3 Levels and interiors
Levels are **data**: a level file places pieces from modular kits (road,
sidewalk, house walls/doors/windows/stairs, furniture, store fixtures) plus
lights, incident sites and spawn points. Doors can be opened, peeked and
kicked. The same kit builds the patrol map's enterable houses. A simple
in-browser **level editor** (place and move kit pieces, save the file) comes
in Phase 5 so the owner can tweak layouts without code.

### 10.4 Launch missions
1. **Traffic stop** (roadside, night): the prototype's mission, rebuilt.
2. **Domestic disturbance in an apartment** (close quarters, civilians).
3. **Armed person at a gas station / convenience store** (outdoor + interior).

Added since (2026-11-27/28), each also a Patrol Shift call at its site: 4 welfare check,
5 slumped driver, 6 **daytime shoplifter** at the Harbor Plaza corner store (the first daylight
call: an incident may set its own `env` sky for the story mission; shift calls keep the shift's
sky), 7 **person in crisis** in Millbrook Park at dawn (talking him down keeps the knife away),
8 **bar fight** at The Anchor with the other man, the bartender and two patrons, 9 **barricaded
man** in 1180 Park Lane, the first enterable house (`content/levels/house.json`, placed on the
patrol map), behind a locked front door and a locked bedroom door.

## 11. Phases (each ends with a build the owner plays from a link)

| # | Phase | What the owner gets |
|---|---|---|
| 0 | **Foundation** | New TypeScript project, simulation/rendering split, tests and CI running. The traffic stop runs on the new structure **at least as well as the prototype**, with the incident video bugs fixed |
| 1 | **Look upgrade** | Real characters with animations and ragdolls, real models and textures, better lighting, volumetric flashlight, real audio. **Look test** vs. the prototype |
| 2 | **Templates + interiors** | Incident template system, house/apartment kit, doors and room clearing, civilians. Mission 2: apartment domestic |
| 3 | **Co-op** | Server, join by link, 2–5 players, prediction, radio + proximity voice, co-op incident video with multiple bodycams |
| 4 | **Incident video v2** | Timeline scrubbing, multi-angle, export with watermark, AI-written narration with a template fallback |
| 5 | **Content pipeline** | Beat-sheet → template tooling, level editor, mission 3: gas station |
| 6 | **Patrol Shift** | Neighborhood map, drivable patrol car, incident sites, call generator, on-view stops, ambient traffic and pedestrians, shift report |
| 7 | **Release prep** | Performance presets, settings, desktop app build, Steam page, legal check, early access |
| Later | Open City, vehicle pursuits, more weapons, day/night, more missions | — |

### 11.1 Reordered build plan (owner, 2026-11-26)

The owner asked to finish the asset integration first, then build **only the core
systems**, "quickly but right", before any more world or content work. Phase 1 is
now "Core systems", in this order. Phases 2-7 above stay as they are and start after it.

| Step | Core system | Status |
|---|---|---|
| 0 | Foundation (sim/render split, tests, CI, traffic stop) | Done |
| 1.1 | Ragdolls (tase, shots, falls, takedowns; replay matches) | Done |
| 1.2 | **Asset integration**: owner's Quaternius packs, real characters and cars driven by the sim, collision from models, lighting check | Done (PR #3, merged) |
| 1.3 | **Interaction + AI core**: command wheel (Orders/Talk/Restrain/Radio), hint bar, suspect's hidden mood, data-driven twists, procedure grading | Done (PR #2) |
| 1.4 | **Player controller**: lean, bodycam sway, collision against model colliders, one "use" interaction for doors and items | Done (PR after #2) |
| 1.5 | **Weapons and equipment**: inventory (pistol, taser, cuffs, flashlight, radio), reload rules, damage and gore rules in one place | Done: numbers in content/equipment/default.json, limited taser cartridges |
| 1.6 | **Mission framework + event recording**: objectives, triggers and roles as scenario data; every system logs events the video, review and score read | Done: `objectives`, `triggers` and role spawn points in the incident JSON (conditions on events, time, driver state, place, flags); objective/trigger/flag/end events; HUD list and review section |
| 1.7 | **Asset and level format**: level files listing models, lights, colliders and spawn points, in a save format a future editor can write | Done: level files carry `version`, `env` (sky, fog, ambient, moon) and `lights` (point/spot, shadows, light-bar strobes); props take `scale`; `loadLevel` upgrades old files and `saveLevel` writes byte-identical canonical JSON |
| 1.8 | **Audio system**: spatial sound, radio filter, voice lines, surface footsteps | Done: sfx/radio/ambience buses with volumes; world sounds placed in 3D (HRTF) with the ears on the bodycam, also in the video; shoulder-radio band filter with static while dispatch talks; driver voice quieter with distance; footsteps by ground type from level `surfaces`; door and gate sounds. Recorded voice clips can replace TTS later |
| 1.9 | **Settings, saves, performance**: options persisted, a frame-time budget with presets | Done: volume and voice volume settings; Auto graphics keeps a 60 fps budget by stepping between Low/Medium/High (2 s over budget to drop, 8 s calm to rise, 4 s cooldown); a versioned save keeps runs, best score per call and recent history, shown on the review and menu |
| 1.10 | **Netcode-ready check**: inputs and commands serializable, sim snapshots, no game state in rendering | Done: a JSON input log replays a call exactly; `snapshot`/`restore` resume mid-call (ragdolls included) with identical results; a client test checks the renderer only uses read-only sim calls plus create/step and never writes to the world |

**Progress notes (keep updated so work can resume after a break):** each step is
built on branch `claude/project-thread-5468rp`, opened as its own PR against
`claude/practical-edison-bwcrqu`, and merged before the next starts. A step is done
when `npm test`, `npm run typecheck`, `npm run lint` and `npm run test:e2e` pass and
screenshots have been checked. Keys in use: WASD, Shift, C crouch, Q/E lean, T order wheel,
F use/take down/cuff/aid, G peek door, V kick door, Z radio/clear, L light, R reload, 1-3 weapons, Tab help.

### 11.2 Phase 2 build plan (owner picked it, 2026-11-26)

Phase 1 finished on 2026-11-26. New estimate: early access in **about 2–4 months**
of regular sessions. Phase 2 is built in this order, one PR per step, on the same
branch and with the same "done" rule as §11.1:

| Step | System | Status |
|---|---|---|
| 2.1 | **Incident templates + mission select**: an incident names the kind of site it needs, levels list tagged sites, a content registry, a mission select with briefing cards and "As it happened" / "Variations", suspects that start on foot at any point | Done: incidents carry `mission`, `site.kind`, `level`, `briefing` (rows + video caption) and optional `talk`/`radio` wheel pages; levels list `sites` (kinds + their own points); `buildCatalog` checks every content file links up; the menu lists missions and fills the briefing from data; the client switches levels per call and per recording; `roles.driver.onFoot` starts the suspect standing with the beat clock running |
| 2.2 | **Interior kit**: walls with door and window gaps, floors, ceilings and rooms as level data; collision and bullet/sight blocking built from them; simple furniture; a greybox apartment | Done: level `interior` (walls along X/Z with door, gap and window openings, floors, ceiling, rooms, furniture) and `ground`; `levelGeometry` turns it into walk-blocking solids and bullet/sight colliders (windows block walking only, closed doors block shots and sight, `lineOfSight`); carpet and tile footsteps; `content/levels/apartment.json`, a 6-room apartment off a hallway with a back door |
| 2.3 | **Doors and room clearing**: peek (crack a door), kick, rooms marked clear once seen and empty or under control; `roomCleared` events usable in objectives | Done: G cracks a door open to look (G again closes it, X opens it the rest of the way); V kicks a door in, breaking a lock (`locked` doors only rattle on X/G) and startling a suspect close by; rooms are sampled on a floor grid and clear once 85% has been in the bodycam's view with nothing blocking it and the suspect isn't loose inside; the officer calls "Kitchen clear!"; rooms can be `clearable: false` (a hallway) |
| 2.4 | **Civilians**: more than one person per call; calm, panic, freeze, film and refuse-to-leave behaviours; "Come here", "Leave the area" and "Get back"; commands go to the person you face; civilian harm graded | Done |
| 2.5 | **Mission 2: apartment domestic**: the call, the apartment level, a suspect who may have a knife, a victim and a neighbor; scripted test runs for each intent; plays from the menu | Done |

### 11.3 Phase 3 build plan: co-op (owner picked it, 2026-11-26)

Phase 2 finished on 2026-11-26. The owner said to keep building the next phases
back to back. Phase 3 is built in this order, one PR per step, with the same
"done" rule as §11.1:

| Step | System | Status |
|---|---|---|
| 3.1 | **Several officers in one sim**: up to 5 officers per call, each with their own input every tick; the suspect and bystanders react to the nearest officer still standing; the call is lost only when every officer is down; events, frames and recordings say which officer did what; snapshots carry every officer | Done: `addOfficer`, `removeOfficer`, `stepAll(world, inputs)` (`step` is `stepAll` with one input, so solo runs are unchanged), `focusOfficer`, events tagged `oi`, frame `others`, recording `officers` |
| 3.2 | **Game server**: `packages/server` (Node, WebSockets) runs the same sim; rooms with a short join code, 2–5 players, host picks the mission; the server collects every player's input each tick, steps the world and sends the tick's inputs to everyone, with a state hash every second and a full snapshot to late joiners or on a hash mismatch; `npm run server` | Done: `packages/server` (`npm run server`, port 8787, `ws://…/ws`, `/health`); 4-letter codes without I or O; the host starts and restarts the call; a player who joins mid-call gets their own officer next tick; a player who leaves leaves their officer standing; inputs are checked, rate-limited and queued so jitter never doubles or drops a shot; the wire protocol and `applyTick` live in `@ci/sim` (`net.ts`) so the browser uses the same code |
| 3.3 | **Client networking**: a Co-op menu (host a room, or join by code or link `?room=CODE`), a lobby, the client stepping the same world from the server's inputs, its own movement predicted so it feels instant, the other officers drawn with their names, a disconnect banner | Done: a Co-op block in the menu (your name, Host a room, Join by code; `?room=CODE` fills the code in, Copy invite link), a lobby listing who is in, Start for the host; the page steps its copy of the call from the server's ticks (`applyTick`) and views it as its own officer (`viewAs`); your movement is predicted through the inputs the server hasn't used yet (`predictOfficer`, acked with `q`/`acks`); teammates are drawn with name tags, their shots, orders and lines heard where they stand; a room/ping strip and a lost-connection banner; `?server=` points at another server |
| 3.4 | **Radio and proximity voice**: WebRTC voice between players (signalled through the game server), loud when close and fading with distance, a push-to-talk radio key that reaches everyone with a squelch and a radio filter, mute per player | Done: a WebRTC audio link to each teammate (offers and answers go through the game server; public STUN, no TURN yet, so some strict networks won't connect until hosted playtests add a relay); their voice comes from where their officer stands, full within 2.5 m and gone by 22 m; hold **T** to talk on the radio (everyone hears you through the shoulder-radio filter, with squelch on key-up and key-down); **M** mutes your mic; Mute buttons per teammate in the lobby; a downed officer goes quiet; the co-op strip shows the mic state |
| 3.5 | **Co-op incident video**: the review and video for a co-op call, a bodycam picker (every officer's camera), each officer's shots and force graded under their name | Done: the review lists every officer (orders, rounds fired and on target, shots outside policy, taser, bystander hits, down) with their name, red when they broke policy; the video opens on your own bodycam and a Bodycam picker (or keys 1–5) switches to any officer's camera mid-video, with the other officers drawn in the scene and the camera's name burned into the overlay; the HUD overlay shows your name on a co-op call. Known gaps: a player who joined late has no footage from before they joined, and the narration still speaks of one officer |

**How the network works (Claude's call):** the sim is deterministic, so
instead of streaming the whole world 20–30 times a second the server streams
each tick's *inputs*, and every client steps the same world. That costs a few
kilobytes a second per player, and the rendering code reads a normal
world exactly like single-player. The server stays the authority: it decides
the inputs that count for each tick, checks a state hash every second, and
sends a full snapshot to fix any client that drifts (for example a browser
whose maths differ in the last decimal). Each player's own movement is
predicted locally so it feels instant.

### 11.4 Phase 6 build plan: Patrol Shift (owner, 2026-11-26)

The owner said to leave incident video v2 (Phase 4) for later, because the
current video is already good, and to focus on the core game. The order is now:
finish Phase 3 co-op, then **Phase 6 Patrol Shift** (the core loop), then
Phase 5 (content pipeline), with Phase 4 last. Phase 6 is built in this order,
one PR per step, with the same "done" rule as §11.1:

| Step | System | Status |
|---|---|---|
| 6.1 | **Neighborhood map (greybox)**: a few blocks with a main road, side streets, houses, an apartment block, a gas station, a strip mall, a park and an alley, lit for night; a level can place another level's building (its walls, rooms, doors and points) at an offset, so the apartment from mission 2 becomes enterable buildings on the map; each placed building is an incident site; roadside sites along the streets; both missions play on the map from a debug pick | Done: `content/levels/neighborhood.json` (about 200 × 200 m): Main St and Birch Ave running north-south, Alder St and Cedar St east-west, sidewalks and centre lines, streetlights, 14 outside-only houses, a gas station (canopy, pumps, kiosk with a counter), a strip mall (bar, laundromat, corner store), a park and a fenced alley, parked cars. A level's `place` list copies in another level's building moved by `at` (walls, rooms, furniture, doors, collision, lamps and points); mission 2's apartment is placed three times (Alder Court, Main St Apartments, Birch Flats) and got a street door at the west end of its hall. Sites can carry `adds` (props, collision, lamps) that exist only during a call there, so the three roadside sites bring the stopped car, your car and the light bar; a placed building's rooms only count for clearing on a call at that building. Sites of kinds `store`, `gasStation`, `bar`, `park` and `alley` wait for their calls. New `block` prop for greybox boxes. Later: enterable houses, turning placed buildings, chunk loading |
| 6.2 | **The shift in the sim**: a shift owns the map, the officers and a clock; between calls you patrol a quiet world; a call generator picks an incident and a free site that fits and rolls the people; you accept a call on the radio (ignored calls go to another unit); the call runs as a normal call world at that site, then you're back on patrol; each call's grade and recording are kept | Done: `createShift(level, { seed, incidents, length, names })` and `stepShift(shift, inputs)` in `@ci/sim` (`shift.ts`). Between calls the officers are in a patrol world (`WorldOpts.patrol`: no suspect, bystanders, dispatch, objectives or recording). Dispatch offers a call 20–40 s in and 40–90 s after each one, picking an incident and a matching site (not the last one again); the new `answer` input (on the wire as `ans`) takes it, or after 30 s Unit 14 does. Once an officer is within 15 m of the site the call starts as a normal call world at that site, with each officer's position, health, ammo and gear carried in and back out; its grade, score, outcome and recording are kept on the call. No new calls in the last 90 s; the shift ends on time or when every officer is down. Same seed and inputs give the same shift. Shift snapshots (for co-op late joiners) come with 6.5 |
| 6.3 | **Drivable patrol car**: a simple sim vehicle (steer, throttle, brake, collisions with the map), get in and out with the use key, lights and siren, the bodycam stays on while you drive; a traffic stop happens where you parked behind the car | Done: `vehicle.ts` in `@ci/sim`: cars in `world.cars` with a simple bicycle model (W/S throttle, brake and reverse, A/D steering with less lock at speed, drag, up to 24 m/s) that stop against walls, cars and the map edge; X at the driver's door gets in (or the other door, as passenger), X again gets out once below 2 m/s; F in the driver's seat cycles lights, siren, off; seated officers ride along with a lower camera that turns with the car; people on foot can't walk through a car. The shift parks the unit's car at the map's `patrolCarStart` and carries it into and out of calls. The browser draws cars from frames (light bar strobes, headlights), with engine sound by speed and a wailing siren. A roadside site still has its own staged patrol car, so arriving there swaps your car for it and you start on foot behind the stopped car; stopping a car anywhere you like comes with the on-view stops in 6.4. Not yet: bullets hitting cars, AI walking around cars, a sitting pose for passengers |
| 6.4 | **On-view stops and ambient life**: a few AI cars on set routes along the roads (one may run a light, and you choose to pull it over), pedestrians on paths, lit windows | Done: `traffic.ts` in `@ci/sim`. Levels may list `routes` (car loops in their lane) and `walks` (sidewalk loops); the neighborhood has four rectangular loops over six streets (two new: Elm St and Pine St) and six walks. A shift puts 8 cars and 10 pedestrians on them. Cars follow their lane by pure pursuit, slow for corners and for cars, officers and people ahead, and ghost through each other at crossings rather than lock up. Every 60–150 s on patrol a car near you starts speeding (a radio notice); it stays catchable for 45 s. Any car with a police car right behind it with its lights on for over a second pulls over to the curb and stops; that starts an on-view traffic stop staged where it stopped (`moveSite` turns the roadside template to the car's spot and heading). The browser draws traffic cars in their own paint with lit lamps, and pedestrians with a walking step. Not yet: traffic lights and crossings, lit windows, cars reacting to a siren alone |
| 6.5 | **Shift in the client**: a Patrol Shift menu entry, radio call offers with accept, a GPS arrow to the call, a shift clock, an end-of-shift report listing each call with its grade and its incident video | Done (solo): a **Patrol Shift** button on the menu starts a 30-minute shift on the patrol map with every call that fits one of its sites. The page steps the shift and follows you from the patrol world into each call and back. Dispatch's offers and your replies play on the radio with captions; **Y** answers. The HUD shows the time left, the call on offer with its 30 s countdown, then the call and a GPS arrow with the distance to it; a speeder gets a yellow notice and an arrow until it gets away; each call's grade shows when you clear it. The end-of-shift report lists every call (cleared, handed off) with its outcome, grade and a **Video** button for its incident video, and each call counts toward your saved bests. Sirens now come from whichever car has one on |
| 6.6 | **Co-op shift**: the server runs the shift; a shift snapshot for late joiners; every officer on the same map, in and out of calls together | Done: the host's lobby has **Start a Patrol Shift together**. The server runs a `Shift` instead of one call and streams its ticks; every page steps its own copy with `applyShiftTick`, following everyone into each call and back out. `shiftSnapshot` / `restoreShift` carry a whole shift (patrol world, the call on scene, dispatch state) to a player who joins mid-shift (they get an officer on patrol and on the call) or drifts (`shiftHash` checks it once a second). Anyone can answer the radio. Earlier calls' videos stay with the players who were there; your own officer isn't predicted ahead while seated in a car. Not yet: a separate car per officer |

**How a shift fits the existing code (Claude's call):** a call is still one
world made by `createWorld(level, incident, { site })`, so every system built
so far (AI, damage, review, video, co-op lockstep) works unchanged on a patrol
call. The shift only decides *which* call runs *where* and *when*, and carries
the officers between the patrol world and each call.

### 11.5 Phase 5 build plan: content pipeline (2026-11-26)

After the Patrol Shift, Phase 5 makes new missions cheap to add. Same "done"
rule as §11.1, one PR per step:

| Step | System | Status |
|---|---|---|
| 5.1 | **Beat-sheet tool**: the owner fills a plain Markdown template (header lines, briefing, a second-by-second timeline, people, objectives); `npm run beats -- <file>` checks it and turns it into an incident file, with errors in plain words; `--write` saves it to `content/incidents/` | Done: `parseBeatSheet` / `incidentFromBeatSheet` in `@ci/shared` (`beatSheet.ts`), `tools/beats.ts`, and `docs/beat-sheet-template.md` (filled in with mission 3 as the example). Timeline rows become dispatch lines, radio triggers, highlight beats and suspect lines; anything else is kept as a note |
| 5.2 | **Mission 3: armed man at the gas station** made with the tool from its beat sheet, on the neighborhood's gas station site, played with scripted runs for each intent and screenshots | Done: `content/incidents/gas-station-armed.json` came straight from `npm run beats -- docs/beat-sheet-template.md --write`, with no hand edits. It is mission 3 on the menu, plays at the neighborhood's gas station (the store, its counter and the clerk), and also comes up as a Patrol Shift call there. Scripted runs: as it happened he waits until he sees you, then pulls a gun and fires; each way the call can go runs 40 s without getting stuck; a runner gets out the front door and away behind the station. Not yet: the clerk ducking behind the counter (a note on the sheet) |
| 5.3 | **In-browser level editor**: place, move and turn kit pieces on a level, then save the level file | Done: **Level editor** on the menu opens a top-down plan of any level file (as written, so placed buildings stay placed). Click picks a wall, piece of furniture, prop, placed building or named point (a site's points too); drag moves it in 0.1 m steps (arrow keys nudge, Shift for 1 m); R turns it (furniture and walls a quarter turn, props 15°); Delete removes it (named points stay, since missions use them); Ctrl+Z undoes. Add puts a wall, a greybox block (with its collision) or any furniture at the view centre. **Try it** plays the level's own mission with the edits, and going back to the menu returns to the editor. **Save file** downloads `<id>.json` in the same format the game reads (`saveLevel`), ready to drop into `content/levels/`. Not yet: editing doors, floors, rooms, lights and wall openings; resizing |

**Timing:** this is no longer measured in years. Claude does the building and
testing, and the owner's time goes to playing and giving feedback. Phase 0
fits in a few working sessions. Rough guess: early access in **about 3–6
months** of regular sessions. The speed depends mostly on how often we work
and how much art polish the owner wants. Claude re-estimates after Phase 1.

## 12. Code structure and quality (Claude's calls)

### 12.1 Stack (versions pinned at Phase 0 to the then-current stable releases)
- **TypeScript** (strict) + **Vite** (dev server and build)
- **three.js** (rendering) + **postprocessing** (effects pipeline) + a custom
  bodycam pass
- **Rapier** (physics: character controller, ragdolls, vehicle, raycasts)
- **zod** (schemas for incident templates, levels and save files)
- **ws** (Node WebSocket server)
- **Vitest** (unit tests) + **Playwright** (browser tests: boot, scripted
  play-throughs, screenshot checks)
- **ESLint + Prettier**; GitHub Actions CI runs lint, typecheck, unit and
  browser tests on every push

### 12.2 Layout (npm workspaces)
```
packages/
  sim/        Pure game rules. No rendering, no DOM. Runs in browser AND server.
              Entities, AI, compliance, incidents, scoring, event log, recorder.
              Fixed 30 Hz tick, seeded randomness → reproducible runs and tests.
  client/     three.js rendering, bodycam post-processing, input, audio, UI,
              incident video player. Reads sim state; never owns game rules.
  server/     Node co-op server: runs sim, relays inputs/snapshots, records.
  director/   Builds the incident video plan from an event log (pure, tested).
  shared/     Schemas (zod), types, constants, network messages.
content/
  incidents/  Incident templates (JSON)
  levels/     Level files (JSON) placing kit pieces
  assets/     Models, textures, audio (Git LFS), + asset-licenses.md
tools/        Scripts: asset import/compression, beat-sheet → template helper
prototype/    The throwaway prototype, kept for reference only
```

### 12.3 Rules that keep it easy to build on
- **Game rules live only in `sim`.** Rendering, audio and UI only read state
  and send inputs. That's what makes co-op, replays and tests all work from
  one source of truth.
- **Seeded randomness and a fixed tick.** Any bug report can be replayed
  exactly from its seed and inputs.
- **Content is data, not code.** New missions and levels shouldn't need new
  code unless they add a new kind of behaviour.
- **Every behaviour has a test.** Sim logic gets unit tests (e.g. "cuffed
  suspect never fires the reach beat"). Each mission gets a scripted browser
  play-through per intent that must reach the expected outcome, plus a
  screenshot.
- **Small modules, clear names, no file over ~400 lines** without a reason.
- **Performance budget checked in CI:** frame time on the test scene and
  bundle size are tracked.

### 12.4 How Claude and the owner work
- **Playable links (Claude's call):** single-player builds are published as
  private claude.ai pages. Those allow up to ~16 MB per file and 256 MB per
  version, load assets from files published alongside the page, and can't
  connect to outside servers. That's fine for single-player with compressed
  assets (KTX2 textures, meshopt/Draco models). **Co-op builds (Phase 3+)** need
  a separate free static host plus the game server. The owner creates the free
  account(s) then.
- **Repo (Claude's call):** stays in `NoLipLearning/modding` (private), so
  nothing is public before the legal check. CI runs unit tests on every push,
  and the slower browser tests run on pull requests to stay inside the private
  repo's free CI minutes. Large assets are compressed, and Git LFS is used only
  when a file needs it, to stay inside the free storage.
- Claude works on the `claude/...` branch, runs everything, and only hands
  over builds that pass all tests and have been played through in the
  headless browser.
- Each phase step ends with a **playable link** (published page) and a short
  note: what changed, what to try, and what to look for.
- The owner plays and replies with what felt right or wrong. Claude turns that
  into fixes.
- Merges to `main` happen when the owner is happy with a phase.

## 13. Left to the builder
- Exact library versions (pinned at Phase 0), internal module boundaries
  beyond §12.2.
- Specific asset picks within the free-license rules.
- Netcode details (snapshot format, interpolation delay).
- Free-tier hosting provider for co-op playtests.
- LLM and TTS providers within the cost cap.

## 14. Open risks
- **Graphics ceiling** is lower than Unreal. Mitigation: the bodycam filter,
  night settings, good lighting and real assets; the look test at Phase 1 is
  the checkpoint.
- **Browser performance** with many characters, lights and shadows.
  Mitigation: 720p internal render, a performance budget in CI, and quality
  presets.
- **Asset availability** if download hosts stay blocked. Mitigation: the owner
  approves the network hosts once, or downloads packs manually.
- **Legal / public reaction** to recreating real incidents with gore.
  Mitigation: the anonymization rules, the watermark and legal advice before
  the first public build.
- **Open City later** needs a bigger world than browsers handle easily.
  Mitigation: chunk streaming from the start, and the desktop app has more
  headroom than a browser tab.

## 15. What the prototype taught us
- The core loop (stop → reach → gun or phone → decision → review → video)
  works and is the hook.
- The bodycam post-process stack is worth keeping as-is and building on.
- **Bug:** narration blocked the incident video when the browser's speech
  engine didn't report finishing, so it looked frozen. Fixed by design in §9.2.3.
- **Bug:** the incident video had keyboard-only controls and no way out by
  mouse. Fixed by design in §9.2.5.
- One-file code was fine for a test and wrong for the real game (§12).
