# Paid Leave PD · C# port checklist

[December 31 handoff for Claude](csharp-handoff-dec31.md) · CI failures, PR stack and Unity review steps.

### A11 and X1 · what still goes through the script engine, and what has to be finished first (Claude, December 31)

Thread "Move app start and frame loop to C#", code in `Assets/Scripts/Core/`. Read from `claude/unity-everything` at 2e112b9a. Three script engines start with the game: the game's own (`Game.cs`), one that makes bodies ahead (`Side.cs`, only from the first job on) and one that times lips (`Lips` in `Stage.cs`). `Rules.cs` starts a fourth for `--check` only.

**In every picture, in this order** (`frame` in `bridge/game.ts`, called by `Stage.Draw`)

| # | What | Old file | Job | Done when |
| --- | --- | --- | --- | --- |
| 1 | Mouse, keys, typing, window size | `MenusUnity.cs` to `ui/window.ts`, `web.ts` | A8, A11 | the menus' page and the play input take them in C# |
| 2 | Timers and everything that waits (`setTimeout`, promises, `fetch`) | `page.ts`, `ui/around.ts` | A11 | nothing old is left that sets one; new code uses `Core/Jobs.cs` |
| 3 | Microphone and friends' voices | `bridge/mic.ts`, `voice.ts` | A10 | |
| 4 | Films and clips under way | `record.ts`, `clip.ts` | A9 | |
| 5 | Bodies made ahead | `side.ts`, `sideWork.ts` | A6, A11 | `Sculpt` and the raccoon coat are asked for in C# (`Core/Jobs.cs`) |
| 6 | App: which screen is up, menus, reports, quality governor | `app.ts` | A8 has the menu half, A11 the rest | cut below |
| 7 | One picture of a call: input, ticks, events to captions, sounds and hands, camera | `play.ts` (2,173 lines), `loop.ts` | A11 | needs 8 to 11 |
| 8 | The rules, 30 times a second | `sim`, `shared`, `director` | B1 to B11 | converted, same hash on every tick |
| 9 | Co-op messages | `net/`, `NetUnity.cs` | A10 | needs 8 |
| 10 | Everybody and everything in its place | `views.ts` and `render/` | A6, A7, A12, A14, cars | each on the C# scene; `views.ts` itself is A11 |
| 11 | Effects | `gore.ts`, `boomFx.ts`, `crashFx.ts`, `taserScene.ts` and others | A1, A2, A5 | the sums are in C#, but the old side still asks for them and holds what they are drawn on |
| 12 | Handing the scene to Unity (the biggest cost: 4.3 of 8.8 ms in the bar fight) | `stage.ts` | A11 | `Core/SceneList.cs` draws from the C# scene, next to the old one while both exist |
| 13 | The replay in place of the call | `video/` | A9 | needs 10 and 12 |
| 14 | Words and signs over the picture | `hud/`, `bridge/hud.ts` | A8 | |
| 15 | Sounds of this picture | `audio/`, `bridge/sound.ts` | A3, A4 | |
| 16 | The menus' page painted | `bridge/ui/` | A8 | |

**Not every picture, but it keeps the engine in too:** lip timing (A4 has it in C#, `Audio/LipSync.cs`), saves (A8), bug reports and Sentry (A13), loading calls and levels (B1), the film scripts in `tools/unity/stories` (JavaScript that runs inside the player, A11), and the doors the checks use (`hash`, `log`, `view`, `press`; A11).

**How systems can move one at a time.** The rules' state that changes is small: 9 KB as JSON in the traffic stop, 13 in the noise complaint, 28 in the bar fight, and 0.04 to 0.11 ms to write out in Node, 30 times a second. (All frames, events, the level and the call are left out; each new frame is 1 to 5 KB more.) So `Core` hands the C# side a copy of the old world after every tick, as the same `World` the converted rules have. A C# view reads that `World` and never asks where it came from. When the rules move, the copy stops and the views notice nothing. C# views never write to it. Measured in Node only; reading it in C# is not measured yet.

**The cut in `app.ts`**

| Goes with the menus (A8) | Goes with the start and the frame loop (A11) |
| --- | --- |
| settings, save, career, daily, all screens and what their buttons do, results and shift report, bug report window, share sheet, toasts, lobby panel | making the parts and starting them, `frame`, `start`, `startShift` and `coopBegin` from the point where a world is made, preset and quality governor (`perf.ts`), title screen's camera, mode (`menu`, `play`, `review`, `video`, `clip`) |

The menus ask for a call through one door (`ICalls`: start, start a shift, leave, pause, watch) and hear back through one (`IScreens`: finished, paused, a new call came, the room changed).

**Before the engine can go (X1), in this order**

1. B1 to B11: the rules in C#, every tick the same (rules thread).
2. A6, A7, A12, A14 and cars: everything `views.ts` puts in place exists on the C# scene (people, town and cars threads).
3. A11: `SceneList`, then `views.ts` and `play.ts`.
4. A3 and A4: sounds and voices, fed with events by `play` in C#.
5. A8: display, then menus with their half of `app.ts`.
6. A9 and A10: replays, clips, co-op, microphone.
7. A13: reports. A11: stories and checks.
8. X1: `game.js`, `side.js`, `lips.js`, `rules.js`, ClearScript and the V8 files out of the build. Then a full call, a full shift and a co-op game in a player without them.

### A3 and A4 · all sound, music, voices and lips (Claude, December 31)

Everything today's sound code asks of the mixer is now worked out in C# (`packages/unity/Assets/Scripts/Audio`) and handed to the mixer that was already there. **Off by default. Needs Unity check**: nothing of this has run in Unity.

- Switches: `--native-sound` for all of it, `--native-town-sound` for only the town's noises (A3), `--old-sound` and `--old-town-sound` to go back; an old switch always wins. Whichever side is on makes the sound alone, so nothing plays twice.
- The rules still run in TypeScript, so today's code says what happened, with one call into C# a picture (`bridge/nativeSound.ts`).
- Checks: `tools/unity/audio/live.mjs` plays the same call twice in ClearScript and compares every order for the mixer; `tools/unity/audio/lips.mjs` compares the lips; `sh tools/unity/replay/check.sh videosound friendsound` compares the sound of the C# video player and of friends' voices. Numbers are in the pull request.
- For the C# replays, mic and voice chat (A9, A10): `VideoSound` (the video player's sound), `FriendSound` (friends' voices, and the player's own microphone on bug clips) and `Microphone`. Nothing makes them yet; whoever switches those on does.
- Still TypeScript until the rules are C#: predicting the player's own shot (`predict.ts`), which walls and doors a sound goes through, and the words of a call.
- [What is different on purpose, and old faults that were copied](csharp-differences.md)

### B1–B11 · every rule of the game (Claude, December 31)

On `claude/project-thread-clu7dl`, in `packages/unity/Assets/Scripts/Rules`. All of `packages/sim`, `packages/shared` and `packages/director` is C# now: 274 files, made by a converter from the TypeScript and checked against it. **Needs Unity check**: it builds in the Editor, nobody has played it there. Nothing is switched over. How it works and how to compare: [tools/unity/rules-check/README.md](../tools/unity/rules-check/README.md).

- All 73 levels and calls are read the same from `content/`.
- All 55 calls, one run each (seed 7, chaos bot playing), are the same on every tick: state hash, order of random numbers, number of events, everything in the world every 30 ticks, and at the end the whole recording, the grade and the incident video plan. 135,000 ticks.
- The same for one whole patrol shift (15,902 ticks), one horde round, and two officers in three calls, a horde round and the start of a shift.
- Speed in .NET on the same machine: a tick takes 0.16 to 0.57 ms in C# and 0.18 to 0.83 ms in Node. C# makes 80 to 290 KB of garbage a tick. Unity's own numbers are still to be measured.
- "matches" below means the file was converted and took part in these runs. Branches of the rules that the bot never reached are converted but not compared.

### A1, A2, A5 · connected to the live picture (Claude, December 31)

On `claude/project-thread-ev4um2`. **Needs Unity check**: nothing of this has run in Unity yet. Switches back: `--old-water`, `--old-hits`, `--old-fireFX`, and `--old-calls` for the short way into C#. How it works: [unity-flecks.md](unity-flecks.md).

- Eleven scenes compared number by number in ClearScript (`node tools/unity/effects/check.mjs`): ten the same to the last digit or within 0.004 mm, running flames within 0.015 mm.
- Five real calls (eight plays) with old and new: same state hash, and the same sum over everything handed over to be drawn (every tenth picture). These calls have no fire crew, so foam, hoses and running fire are only covered by the scenes.
- The digests in `port-tests/hits.mjs` and `water.mjs` moved because the hooks were added to those files; `reference/typescript` is unchanged.
- Still TypeScript on purpose: who a pellet hits (`pellets.ts`), scorch marks and the materials' own shader text.

### A8 · on-screen display, menus, settings and saves (Claude, December 31)

Code in `Assets/Scripts/Front/`, comparison in [tools/unity/front](../tools/unity/front/README.md). **Needs Unity check**: nothing of it has been compiled or run in Unity yet.

- **On-screen display: can be switched on** with `--native-hud`; `--old-hud` always wins. It takes one text a picture (3.6 KB). Off by default until Eric has seen it. Films made inside the game still use the old one, and so do the two counters of the horde and the raccoons.
- **Menus: can be switched on** with `--native-menus`; `--old-menus` always wins, and films and speed tests never use them. The play is still the script's (bridge/front/half.ts), and only the C# side writes the save and the settings then. Off by default until Eric has seen it. Ran in Unity on the PC without a fault (637e8ed2b). `--menu-walk=<folder>` plays itself: the game closes and starts once more at the end, so wait for `ALL GOOD` in walk.txt. One run through without Unity: `node tools/unity/menus/native.mjs`. In Unity: start the built game with `--native-menus --menu-walk=<folder>` (and once with `--menu-walk` alone for today's menus); it uses a save of its own, clicks through title, call, pause, review and video, and leaves pictures and `walk.txt` with what worked and the time each picture took.
- **Menu screens, layout, painting, mouse and keys of the page:** written, same answers as the old code, not switched on. They need the menu half of `app.ts`, which is being written.
- **Settings, keys, saves, daily, ranks:** the same. The one-time import of a browser career is in `Keep/BrowserSave.cs`.
- `Menus/PageUnity.cs` shows a C# page in Unity. The level editor's panel uses it too.
- Speed without Unity: laying out the title screen 24.6 ms in Node, 2.1 ms in C#; the settings 59.1 and 5.0. A picture of the display 0.6 ms in Node and 0.4 in C#, plus 0.5 to write the text for it, which goes away when the rules are in C#.
- [Old faults, for Eric to decide](csharp-old-faults-menus.md) · [What is different on purpose](csharp-differences.md)

### A9 and A10 · replays, online play, mic and editor

47 files have C# that gives the same answers as `reference/typescript` on the same input: 26 comparisons, `sh tools/unity/replay/check.sh`. Nothing is switched on and nothing has been compiled or run in Unity: **needs Unity check**. The files stay on "partly done" until then.

- What is there: the video player with its buttons, clips and reels, every camera, the words and cards on the video, voices and tools in replays, photo mode, the online connection and voice chat, the microphone and voice commands, the level editor.
- It runs on the C# rules, the C# street, people, cars and hands (`Core/Views.cs`), and the C# sound. `Core/PlayLinks.cs` puts the live call on them.
- `Core/App.cs` makes every part of the game once, the video, clips, microphone and co-op room included, and runs the pictures; `Core/AppUnity.cs` gives it what Unity has. Switch: `--csharp` (the script engine is then never made); by itself: `--csharp --film=<folder> --call=traffic-stop --seconds=30`. Check without Unity: `node tools/unity/playcs/whole.mjs`.
- The level editor opens from the C# menus (`Front/App/MenusStart.cs`).
- Calls and their incident videos play outside Unity: `tools/unity/playcs` with `real` or `video` behind the command.
- Not there: a co-op server on the player's own computer. Today's Unity game has none either.
- [Old faults, for Eric to decide](csharp-old-faults-replay-net.md) · [What is different on purpose](csharp-differences.md)

### A6 · how people stand, walk, fall and gesture

`packages/unity/Assets/Scripts/People/Poses`, off by default (`Poser.On`). The poser puts every joint where the old game does in 40 scenes: `tools/unity/people/compare.sh`. Not compared yet: weight, the tug over a gun, lifting, held things, car roofs, own-hand gestures, officers and the crowd, falls on Unity's physics. **Needs Unity check.**

The whole person (`People/Person.cs`, made by `People/PeopleMaker.cs`, which is the `IPeople` that `Core/Views.cs` asks for) joins the poser, body, face, fingers, clothes and held things. Nothing makes one yet: whoever starts the game asks `Poser.On` first. Six people dressed, posed, shot, restyled and healed are the same as in the old game (138 checks): `tools/unity/people/whole/compare.sh`. Not compared there: how the living face moves, and the fingers' shapes. **Needs Unity check.**

- [Old faults, for Eric to decide](csharp-old-faults-people.md)

### M1 · measurement tool

[Busy-call capture instructions](../tools/unity/m1/README.md). The 600-frame ClearScript WaterGrid smoke test passed. Needs Unity check. Waiting for a busy-call report before investigating walker speed or ranking Stage 4. No file status changes.

- Next up is Editor review of A1–A4.

### A2 · pellet trails and hit surfaces

60 streak frames, six body types, seven cloth passes and 1,198 dent vertices compared. Ordinary panel bending is in HitSurfaces.cs. Needs Unity check and live hookup. Hold impacts for claude/unity-car-wheels, debris for claude/project-thread-ev4um2 and hit stars for claude/real-hits-and-sounds.


### A1 · water buffers

930 frames passed numeric comparisons. Needs Unity check for material edges, lens shading and live hookup. Airborne water remains on the existing Billows path pending Claude. No defaults changed.


### Job 2 comparison reports

[Run the comparison](../packages/native-sim/README.md#job-2-comparison) on a recorded tape. The command stages the frozen Job 1 rules and compares the hybrid candidate tick by tick. It writes HTML and JSON, with optional paired PNGs supplied by the tester.

- On traffic-stop, seeds 1, 7 and 11 passed 30 hybrid ticks each. A deliberate yaw change was identified at tick 3 with both values. The native probe still relies on Node for unported state and both hashes. Full RNG order remains unverified.
- No new gameplay ports or switches. Totals remain unchanged. **Needs Unity check** for paired captures, co-op and performance in the player.


### Job 1 baseline

The four Job 1 inputs below are together on `chatgpt/csharp-combined`. The reference for Job 2 is the same commit pinned once as `reference/typescript`. Never update that reference. Use the combined branch as the starting point for later work. **Needs Unity check**. File counts are unchanged because the visual ports were already counted as partial in Job 0.

### Job 1 checks

The three optional hosts share Game.cs. With no flags these three systems use the old path. Launch Unity with the appropriate flag to compare the same recorded moment. The old flag takes priority and a missing implementation falls back to TypeScript.

| System | Opt in | Restore | Inspect in Unity |
| --- | --- | --- | --- |
| First-person equipment | `--native-viewmodel` | `--old-viewmodel` | Sway, recoil, reload, draw and holster |
| Drones and net | `--native-drones` | `--old-drones` | Flight, swarm spacing and net motion |
| Building doors | `--native-doors` | `--old-doors` | Swing, lift and replay rewind |

- Type check, browser build, 64 focused tests, 12 standalone C# tests and 64 flag combinations passed outside Unity. The Node rules script ran 1,800 ticks each on seeds 7, 8, 11 and 12. No Unity comparison was made.
- The native experiment still takes unported state from Node. Node calculates both hashes. No full native call or speed verdict. Keep the walker timing issue for M1.
- Lint flagged the existing mutable declaration in raccoonRig.ts and reference directive in bridge/ui/body.ts. Preserve both. See the draft PR for suite results and outstanding checks.
- Retain the three opt-ins until the comparisons and Eric's Editor review pass.

Of **765 files**, **439 still need work or verification**. This includes 199 with partial C# evidence and 15 on hold. Another 268 match and wait for the look in Unity. The other 58 need no direct C# port. These are source counts, not a percentage of effort. Bridge and client rows can describe different parts of one feature.

## How to resume

1. Fetch the latest Claude branches before each job. Skip overlapping systems and list them as waiting. Use recorded TypeScript results for those dependencies. Keep existing branches intact. Use one fresh `chatgpt/` branch and one draft PR per job. Never merge, force-push, rename, delete or overwrite a branch.
2. **Job 1** starts at `chatgpt/unity-together`. Carry this checklist forward and bring in the four sources below. Reconcile overlapping Game.cs registrations. Preserve the old TypeScript in place. Run all tests, including browser, Node and Unity. Once combined and tested, create `reference/typescript` at that exact version once and never update it. Base later work on the combination.
3. **Job 2** builds on native-sim. One command takes a call, seed and recorded inputs. Run both versions, save the first different tick, field and values, plus paired pictures where relevant. Record speed and memory. Comparison.cs compares supplied data, but its probe is not a native world step.
4. **A1 → A2 → A3** precede **M1**. At M1 measure busy-call Unity frame time and memory by system. Profile and fix the slower C# walker loop versus Node. If Unity is unavailable, supply the measuring tool and instructions, then wait for measurements. Rank Stage 4 only from results. Respect dependencies, put B1 before all other B jobs and leave B10 then B11 until last among rules.
5. After every part update paths, statuses, totals, evidence and next action here. Push, report what ran or failed and stop for review. No new TS or bridge code outside comparison tests. New features belong in C#.

## Reading the counts

- **not started** means no applicable native implementation was identified for the file's main work.
- **partly done** means a concrete helper, host, probe or branch port exists. This includes work outside the starting branch. It does not establish behavioral parity or integration.
- **matches** requires passing reference comparisons, including timing and memory evidence. **switched over** also requires Eric's Unity approval and C# as the default. Preserve the developer fallback until the finish line.
- **Claude Code owns it** takes precedence for reserved work. Mixed files retain their own status with a hold on shared work. **not needed** gives the reason for skipping a direct port. Retain reference tools and preserve visible behavior even when browser plumbing goes away.
- Tables use **New** for not started, **Partial** for partly done, **Match** for matches, **Default** for switched over, **Hold** for Claude ownership and **Skip** for not needed.

| Source | Files | New | Partial | Match | Default | Hold | Skip |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `packages/sim` | 237 | 0 | 0 | 233 | 0 | 0 | 4 |
| `packages/shared` | 26 | 0 | 0 | 25 | 0 | 0 | 1 |
| `packages/director` | 11 | 0 | 0 | 10 | 0 | 0 | 1 |
| `packages/client` | 444 | 217 | 177 | 0 | 0 | 8 | 42 |
| `packages/unity/bridge` | 47 | 8 | 22 | 0 | 0 | 7 | 10 |
| **Total** | 765 | 225 | 199 | 268 | 0 | 15 | 58 |

## Job map

Each file has one primary job for counting. A11–A14 cover additional client work outside A1–A10. X1 is the final Unity build cleanup after the native paths are approved. Job 2 and M1 cut across packages without taking ownership of gameplay files.

| Job | Main work | Files | New | Partial | Match | Default | Hold | Skip |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A1 | Water, hose cuts and lens drops | 6 | 0 | 5 | 0 | 0 | 1 | 0 |
| A2 | Bullet strikes, debris, cloth, dents and glass | 12 | 1 | 10 | 0 | 0 | 1 | 0 |
| A3 | Town ambience and listener hookup | 1 | 0 | 1 | 0 | 0 | 0 | 0 |
| A4 | Other sound, music, voices and lip tracks | 38 | 0 | 36 | 0 | 0 | 0 | 2 |
| A5 | Fire, smoke and haze | 12 | 1 | 7 | 0 | 0 | 4 | 0 |
| A6 | People, motion, clothing, equipment, wounds and blood | 110 | 69 | 36 | 0 | 0 | 5 | 0 |
| A7 | World, buildings, lighting, vehicles and props | 96 | 86 | 6 | 0 | 0 | 4 | 0 |
| A8 | HUD, menus, input, settings, save import and storage | 73 | 1 | 71 | 0 | 0 | 0 | 1 |
| A9 | Cameras, replay presentation, clips, export and photo mode | 32 | 1 | 29 | 0 | 0 | 0 | 2 |
| A10 | Network client, mic, voice commands and editor | 23 | 0 | 23 | 0 | 0 | 0 | 0 |
| A11 | Application lifetime, frame loop, renderer and worker scheduling | 53 | 10 | 7 | 0 | 0 | 0 | 36 |
| A12 | Animal models, movement and falls | 12 | 6 | 6 | 0 | 0 | 0 | 0 |
| A13 | Diagnostics, reporting and bug capture | 7 | 1 | 4 | 0 | 0 | 0 | 2 |
| A14 | Drone, swarm and net visuals after Job 1 | 4 | 0 | 4 | 0 | 0 | 0 | 0 |
| B1 | Shared data, content, snapshots, RNG, math and state hash | 37 | 1 | 1 | 31 | 0 | 0 | 4 |
| B2 | Weapons, ray tests, damage and wounds | 13 | 0 | 0 | 13 | 0 | 0 | 0 |
| B3 | Motion, navigation, contact, doors and bodies | 39 | 0 | 0 | 39 | 0 | 0 | 0 |
| B4 | Vehicles, drivers on the road and traffic | 19 | 0 | 0 | 19 | 0 | 0 | 0 |
| B5 | People, perception, crowds, arrests and live AI | 42 | 0 | 0 | 41 | 0 | 0 | 1 |
| B6 | Conversation, commands, partner, backup and dispatch | 28 | 0 | 0 | 28 | 0 | 0 | 0 |
| B7 | K9, animals, responders, fire and water | 36 | 0 | 0 | 36 | 0 | 0 | 0 |
| B8 | Calls, scenes, shifts, career, scoring and review | 36 | 0 | 0 | 36 | 0 | 0 | 0 |
| B9 | Other modes, drones, horde and duel | 12 | 0 | 0 | 12 | 0 | 0 | 0 |
| B10 | Director, recorder, replay rules and co-op sync | 13 | 0 | 0 | 12 | 0 | 0 | 1 |
| B11 | World and complete call step | 2 | 1 | 0 | 1 | 0 | 0 | 0 |
| X1 | Remove scripting dependencies from Unity builds | 9 | 0 | 0 | 0 | 0 | 0 | 9 |

**A11** includes boot, scene submission and background jobs. **A12** covers the animals players see while B7 handles their rules. **A13** keeps opt-in diagnostics and reporting. **A14** verifies the drone code brought in by Job 1 and covers remaining presentation. **X1** retires the Unity use of all TS shims, scripts, worker and lip engines, ClearScript and V8 runtime binaries. Check Game.cs, Rules.cs, Side.cs, build inputs and the packaged player. Keep the standalone browser and Node reference runnable.

## Source checks and holds

The inventory is pinned to `39bc1121b34c03f98542e62e810b5e6d11907a23` on `chatgpt/unity-together`. It covers all non-test .ts paths in the five roots, including declarations, preview utilities and the Vite config. Test suites and harnesses under test, qa, e2e and firsthour, plus Playwright test configs, are excluded. Server and other build tools are outside these roots.

Compared branch changes against this starting point for **23 chatgpt and 341 claude branches**. Of 364 comparisons, 173 had no unique commits and 191 had changes. Inspected the differing Unity and native-sim implementations. Historical branch differences are not a combined build. The 15 extra source paths found in branch changes are listed separately below.

| Source at audit | Commit | Treatment |
| --- | --- | --- |
| `chatgpt/unity-viewmodel` | `fb1758106` | Job 1 · Viewmodel.cs and hand motion |
| `chatgpt/unity-drones` | `99ba23612` | Job 1 · Drones.cs and net motion |
| `chatgpt/unity-doors` | `aa96158d8` | Job 1 · Doors.cs for buildings |
| `chatgpt/native-4-brains` | `87665e7df` | Job 1 · includes comparison, foundations, navigation and selected AI routines |
| `chatgpt/unity-cam-off` | `77faff8e3` | A9 · CamOffMotion.cs is outside the four Job 1 inputs |
| `claude/project-thread-ev4um2` | `8f6b9d287` | Wait on explosion and crash smoke, pepper spray, torn flesh and rain |
| `claude/project-thread-ldsxv4` | `117ce5145` | Reserve brawl pulls and the grab. Vehicle model changes also overlap |
| `claude/unity-car-people` | `38e4f3227` | Wait on runovers, body contact and vehicle pieces |
| `claude/unity-car-wheels` | `620e328b6` | Wait on wheels. Recheck impacts, skid marks, car views, ground, terrain and world detail |

Leave `Billows*.cs`, `Flecks*.cs`, `Gobs.cs`, `Cars.cs`, `Limp.cs`, `boomFx.ts`, `crashFx.ts`, `ramFx.ts`, `rain.ts`, `sprayMist.ts`, `lumps.ts`, `grab.ts`, `carHit.ts` untouched. In particular A1 cannot change the Billows water host and A2 cannot change Flecks or competing wheel work. Recheck the exact overlaps before each part. Browser preview files with the same names stay untouched too.

**Comparison gates** — Always compare to the frozen branch after Job 1. For B jobs use at least three seeds per call, identical inputs, every tick, RNG call order, full state and stateHash. Resolve the first difference before advancing. For A jobs use the same call, seed, moment and camera. Compare position, shape, timing and size with paired captures, or measure sound. Preserve original bugs and list them for Eric. Record approved differences in `docs/csharp-differences.md`. Keep regression tests. Fix slower C# before changing defaults.

**Finish line** — Verify a full call, full shift and synced Unity-to-Unity co-op game without the scripting engine in the player. Check the browser build and seeded Node replay independently.

## Starting files

Join each directory heading and filename for the repository path. A blank note means the main work described in the job map remains.

### `packages/sim/src` · 176

| File | Job | Status | Evidence or reason |
| --- | --- | --- | --- |
| `actScene.ts` | B8 | matches | Converted. Whole calls compared, see the note at the top |
| `acting.ts` | B3 | matches | Converted. Whole calls compared, see the note at the top |
| `aftermath.ts` | B8 | matches | Converted. Whole calls compared, see the note at the top |
| `animalRoom.ts` | B7 | matches | Converted. Whole calls compared, see the note at the top |
| `animalShape.ts` | B7 | matches | Converted. Whole calls compared, see the note at the top |
| `animalToss.ts` | B7 | matches | Converted. Whole calls compared, see the note at the top |
| `awards.ts` | B8 | matches | Converted. Whole calls compared, see the note at the top |
| `backup.ts` | B6 | matches | Converted. Whole calls compared, see the note at the top |
| `balance.ts` | B1 | not needed | Offline QA bot |
| `banter.ts` | B6 | matches | Converted. Whole calls compared, see the note at the top |
| `beanbag.ts` | B2 | matches | Converted. Whole calls compared, see the note at the top |
| `beatDefs.ts` | B8 | matches | Converted. Whole calls compared, see the note at the top |
| `beats.ts` | B8 | matches | Converted. Whole calls compared, see the note at the top |
| `bleed.ts` | B2 | matches | Converted. Whole calls compared, see the note at the top |
| `bodies.ts` | B3 | matches | Converted. Whole calls compared, see the note at the top |
| `carDents.ts` | B4 | matches | Converted. Whole calls compared, see the note at the top |
| `carGlass.ts` | B4 | matches | Converted. Whole calls compared, see the note at the top |
| `carHit.ts` | B4 | matches | Converted. Whole calls compared, see the note at the top |
| `carRadio.ts` | B4 | matches | Converted. Whole calls compared, see the note at the top |
| `career.ts` | B8 | matches | Converted. Whole calls compared, see the note at the top |
| `cases.ts` | B8 | matches | Converted. Whole calls compared, see the note at the top |
| `cast.ts` | B5 | matches | Converted. Whole calls compared, see the note at the top |
| `chaos.ts` | B1 | not needed | Offline QA bot |
| `chase.ts` | B4 | matches | Converted. Whole calls compared, see the note at the top |
| `closing.ts` | B8 | matches | Converted. Whole calls compared, see the note at the top |
| `colliderGrid.ts` | B3 | matches | Converted. Whole calls compared, see the note at the top |
| `combat.ts` | B2 | matches | Converted. Whole calls compared, see the note at the top |
| `commands.ts` | B6 | matches | Converted. Whole calls compared, see the note at the top |
| `copBarks.ts` | B6 | matches | Converted. Whole calls compared, see the note at the top |
| `cotPath.ts` | B7 | matches | Converted. Whole calls compared, see the note at the top |
| `coverStory.ts` | B8 | matches | Converted. Whole calls compared, see the note at the top |
| `crew.ts` | B8 | matches | Converted. Whole calls compared, see the note at the top |
| `critters.ts` | B7 | matches | Converted. Whole calls compared, see the note at the top |
| `crowd.ts` | B5 | matches | Converted. Whole calls compared, see the note at the top |
| `districts.ts` | B8 | matches | Converted. Whole calls compared, see the note at the top |
| `doors.ts` | B3 | matches | Converted. Whole calls compared, see the note at the top |
| `drives.ts` | B4 | matches | Converted. Whole calls compared, see the note at the top |
| `duel.ts` | B9 | matches | Converted. Whole calls compared, see the note at the top |
| `ems.ts` | B7 | matches | Converted. Whole calls compared, see the note at the top |
| `emsBeside.ts` | B7 | matches | Converted. Whole calls compared, see the note at the top |
| `emsBoom.ts` | B7 | matches | Converted. Whole calls compared, see the note at the top |
| `emsCare.ts` | B7 | matches | Converted. Whole calls compared, see the note at the top |
| `emsCrew.ts` | B7 | matches | Converted. Whole calls compared, see the note at the top |
| `emsDoors.ts` | B7 | matches | Converted. Whole calls compared, see the note at the top |
| `emsPatient.ts` | B7 | matches | Converted. Whole calls compared, see the note at the top |
| `emsPose.ts` | B7 | matches | Converted. Whole calls compared, see the note at the top |
| `emsShock.ts` | B7 | matches | Converted. Whole calls compared, see the note at the top |
| `emsVan.ts` | B7 | matches | Converted. Whole calls compared, see the note at the top |
| `equipment.ts` | B1 | matches | Converted. Whole calls compared, see the note at the top |
| `extinguisher.ts` | B7 | matches | Converted. Whole calls compared, see the note at the top |
| `faces.ts` | B3 | matches | Converted. Whole calls compared, see the note at the top |
| `fireCrew.ts` | B7 | matches | Converted. Whole calls compared, see the note at the top |
| `fireCrewLines.ts` | B7 | matches | Converted. Whole calls compared, see the note at the top |
| `fireCrewPose.ts` | B7 | matches | Converted. Whole calls compared, see the note at the top |
| `fireLines.ts` | B7 | matches | Converted. Whole calls compared, see the note at the top |
| `fireWays.ts` | B7 | matches | Converted. Whole calls compared, see the note at the top |
| `fires.ts` | B7 | matches | Converted. Whole calls compared, see the note at the top |
| `firstShift.ts` | B8 | matches | Converted. Whole calls compared, see the note at the top |
| `fists.ts` | B3 | matches | Converted. Whole calls compared, see the note at the top |
| `fleet.ts` | B9 | matches | Converted. Whole calls compared, see the note at the top |
| `fpv.ts` | B9 | matches | Converted. Whole calls compared, see the note at the top |
| `fpvDice.ts` | B9 | matches | Converted. Whole calls compared, see the note at the top |
| `fpvNetActs.ts` | B9 | matches | Converted. Whole calls compared, see the note at the top |
| `fpvNets.ts` | B9 | matches | Converted. Whole calls compared, see the note at the top |
| `fpvPoses.ts` | B9 | matches | Converted. Whole calls compared, see the note at the top |
| `fpvTour.ts` | B9 | matches | Converted. Whole calls compared, see the note at the top |
| `freeRoam.ts` | B8 | matches | Converted. Whole calls compared, see the note at the top |
| `fuel.ts` | B7 | matches | Converted. Whole calls compared, see the note at the top |
| `gait.ts` | B3 | matches | Converted. Whole calls compared, see the note at the top |
| `grab.ts` | B3 | matches | Converted. Whole calls compared, see the note at the top |
| `handsOn.ts` | B3 | matches | Converted. Whole calls compared, see the note at the top |
| `headline.ts` | B8 | matches | Converted. Whole calls compared, see the note at the top |
| `heat.ts` | B9 | matches | Converted. Whole calls compared, see the note at the top |
| `heave.ts` | B8 | matches | Converted. Whole calls compared, see the note at the top |
| `horde.ts` | B9 | matches | Converted. Whole calls compared, see the note at the top |
| `hoseHold.ts` | B7 | matches | Converted. Whole calls compared, see the note at the top |
| `ia.ts` | B8 | matches | Converted. Whole calls compared, see the note at the top |
| `index.ts` | B1 | not needed | TS re-exports only |
| `interactions.ts` | B5 | matches | Converted. Whole calls compared, see the note at the top |
| `jolts.ts` | B3 | matches | Converted. Whole calls compared, see the note at the top |
| `jump.ts` | B3 | matches | Converted. Whole calls compared, see the note at the top |
| `k9.ts` | B7 | matches | Converted. Whole calls compared, see the note at the top |
| `k9Bolt.ts` | B7 | matches | Converted. Whole calls compared, see the note at the top |
| `k9Calm.ts` | B7 | matches | Converted. Whole calls compared, see the note at the top |
| `k9Chase.ts` | B7 | matches | Converted. Whole calls compared, see the note at the top |
| `k9Find.ts` | B7 | matches | Converted. Whole calls compared, see the note at the top |
| `k9Hurt.ts` | B7 | matches | Converted. Whole calls compared, see the note at the top |
| `k9Round.ts` | B7 | matches | Converted. Whole calls compared, see the note at the top |
| `k9Track.ts` | B7 | matches | Converted. Whole calls compared, see the note at the top |
| `keys.ts` | B3 | matches | Converted. Whole calls compared, see the note at the top |
| `laughs.ts` | B6 | matches | Converted. Whole calls compared, see the note at the top |
| `limbs.ts` | B2 | matches | Converted. Whole calls compared, see the note at the top |
| `limpCars.ts` | B4 | matches | Converted. Whole calls compared, see the note at the top |
| `longGunPeople.ts` | B5 | matches | Converted. Whole calls compared, see the note at the top |
| `longGuns.ts` | B2 | matches | Converted. Whole calls compared, see the note at the top |
| `looks.ts` | B3 | matches | Converted. Whole calls compared, see the note at the top |
| `menu.ts` | B6 | matches | Converted. Whole calls compared, see the note at the top |
| `mess.ts` | B8 | matches | Converted. Whole calls compared, see the note at the top |
| `mission.ts` | B8 | matches | Converted. Whole calls compared, see the note at the top |
| `modifiers.ts` | B8 | matches | Converted. Whole calls compared, see the note at the top |
| `moreMoves.ts` | B3 | matches | Converted. Whole calls compared, see the note at the top |
| `moveKit.ts` | B3 | matches | Converted. Whole calls compared, see the note at the top |
| `muck.ts` | B8 | matches | Converted. Whole calls compared, see the note at the top |
| `nav.ts` | B3 | matches | Converted. Whole calls compared, see the note at the top |
| `net.ts` | B10 | matches | Converted. Whole calls compared, see the note at the top |
| `nudge.ts` | B8 | matches | Converted. Whole calls compared, see the note at the top |
| `officerActing.ts` | B3 | matches | Converted. Whole calls compared, see the note at the top |
| `officerDown.ts` | B3 | matches | Converted. Whole calls compared, see the note at the top |
| `officerWounds.ts` | B2 | matches | Converted. Whole calls compared, see the note at the top |
| `others.ts` | B7 | matches | Converted. Whole calls compared, see the note at the top |
| `othersActing.ts` | B3 | matches | Converted. Whole calls compared, see the note at the top |
| `pacing.ts` | B8 | matches | Converted. Whole calls compared, see the note at the top |
| `passing.ts` | B4 | matches | Converted. Whole calls compared, see the note at the top |
| `personalSpace.ts` | B5 | matches | Converted. Whole calls compared, see the note at the top |
| `player.ts` | B3 | matches | Converted. Whole calls compared, see the note at the top |
| `points.ts` | B1 | matches | Converted. Whole calls compared, see the note at the top |
| `pursuit.ts` | B4 | matches | Converted. Whole calls compared, see the note at the top |
| `pursuitCrash.ts` | B4 | matches | Converted. Whole calls compared, see the note at the top |
| `pursuitLines.ts` | B4 | matches | Converted. Whole calls compared, see the note at the top |
| `pursuitRail.ts` | B4 | matches | Converted. Whole calls compared, see the note at the top |
| `pursuitStyles.ts` | B4 | matches | Converted. Whole calls compared, see the note at the top |
| `pursuitTraffic.ts` | B4 | matches | Converted. Whole calls compared, see the note at the top |
| `pursuitTries.ts` | B4 | matches | Converted. Whole calls compared, see the note at the top |
| `raycast.ts` | B2 | matches | Converted. Whole calls compared, see the note at the top |
| `raycastTags.ts` | B2 | matches | Converted. Whole calls compared, see the note at the top |
| `recorder.ts` | B10 | matches | Converted. Whole calls compared, see the note at the top |
| `residents.ts` | B5 | matches | Converted. Whole calls compared, see the note at the top |
| `review.ts` | B8 | matches | Converted. Whole calls compared, see the note at the top |
| `rideAlong.ts` | B8 | matches | Converted. Whole calls compared, see the note at the top |
| `rifle.ts` | B2 | matches | Converted. Whole calls compared, see the note at the top |
| `rising.ts` | B3 | matches | Converted. Whole calls compared, see the note at the top |
| `rng.ts` | B1 | matches | Converted. Whole calls compared, see the note at the top |
| `roadwork.ts` | B8 | matches | Converted. Whole calls compared, see the note at the top |
| `rookie.ts` | B8 | matches | Converted. Whole calls compared, see the note at the top |
| `rooms.ts` | B8 | matches | Converted. Whole calls compared, see the note at the top |
| `roundCar.ts` | B7 | matches | Converted. Whole calls compared, see the note at the top |
| `scene.ts` | B8 | matches | Converted. Whole calls compared, see the note at the top |
| `search.ts` | B5 | matches | Converted. Whole calls compared, see the note at the top |
| `secrets.ts` | B8 | matches | Converted. Whole calls compared, see the note at the top |
| `shift.ts` | B8 | matches | Converted. Whole calls compared, see the note at the top |
| `shiftShape.ts` | B8 | matches | Converted. Whole calls compared, see the note at the top |
| `shiftSnapshot.ts` | B1 | matches | Converted. Whole calls compared, see the note at the top |
| `shotgun.ts` | B2 | matches | Converted. Whole calls compared, see the note at the top |
| `shotsFired.ts` | B2 | matches | Converted. Whole calls compared, see the note at the top |
| `shown.ts` | B3 | matches | Converted. Whole calls compared, see the note at the top |
| `sight.ts` | B5 | matches | Converted. Whole calls compared, see the note at the top |
| `sights.ts` | B2 | matches | Converted. Whole calls compared, see the note at the top |
| `skeleton.ts` | B3 | matches | Converted. Whole calls compared, see the note at the top |
| `smoke.ts` | B7 | matches | Converted. Whole calls compared, see the note at the top |
| `snapshot.ts` | B1 | matches | Converted. Whole calls compared, see the note at the top |
| `spikes.ts` | B4 | matches | Converted. Whole calls compared, see the note at the top |
| `stage.ts` | B8 | matches | Converted. Whole calls compared, see the note at the top |
| `stickyDoors.ts` | B3 | matches | Converted. Whole calls compared, see the note at the top |
| `stop.ts` | B8 | matches | Converted. Whole calls compared, see the note at the top |
| `stopCar.ts` | B4 | matches | Converted. Whole calls compared, see the note at the top |
| `streetStop.ts` | B8 | matches | Converted. Whole calls compared, see the note at the top |
| `streetTalk.ts` | B6 | matches | Converted. Whole calls compared, see the note at the top |
| `suspects.ts` | B5 | matches | Converted. Whole calls compared, see the note at the top |
| `swarm.ts` | B9 | matches | Converted. Whole calls compared, see the note at the top |
| `swarmShape.ts` | B9 | matches | Converted. Whole calls compared, see the note at the top |
| `tased.ts` | B2 | matches | Converted. Whole calls compared, see the note at the top |
| `tells.ts` | B5 | matches | Converted. Whole calls compared, see the note at the top |
| `tended.ts` | B3 | matches | Converted. Whole calls compared, see the note at the top |
| `townJokes.ts` | B6 | matches | Converted. Whole calls compared, see the note at the top |
| `traffic.ts` | B4 | matches | Converted. Whole calls compared, see the note at the top |
| `trip.ts` | B8 | matches | Converted. Whole calls compared, see the note at the top |
| `tumble.ts` | B3 | matches | Converted. Whole calls compared, see the note at the top |
| `tutorial.ts` | B8 | matches | Converted. Whole calls compared, see the note at the top |
| `types.ts` | B1 | matches | Converted. Whole calls compared, see the note at the top |
| `unsteady.ts` | B3 | matches | Converted. Whole calls compared, see the note at the top |
| `vehicle.ts` | B4 | matches | Converted. Whole calls compared, see the note at the top |
| `walk.ts` | B3 | matches | Converted. Whole calls compared, see the note at the top |
| `wardrobe.ts` | B3 | matches | Converted. Whole calls compared, see the note at the top |
| `water.ts` | B7 | matches | Converted. Whole calls compared, see the note at the top |
| `woozy.ts` | B3 | matches | Converted. Whole calls compared, see the note at the top |
| `world.ts` | B11 | matches | Converted. Whole calls compared, see the note at the top |

### `packages/sim/src/brain` · 6

| File | Job | Status | Evidence or reason |
| --- | --- | --- | --- |
| `attach.ts` | B5 | matches | Converted. Whole calls compared, see the note at the top |
| `hints.ts` | B5 | matches | Converted. Whole calls compared, see the note at the top |
| `index.ts` | B5 | not needed | TS re-exports only |
| `life.ts` | B5 | matches | Converted. Whole calls compared, see the note at the top |
| `memory.ts` | B5 | matches | Converted. Whole calls compared, see the note at the top |
| `traits.ts` | B5 | matches | Converted. Whole calls compared, see the note at the top |

### `packages/sim/src/civilians` · 5

| File | Job | Status | Evidence or reason |
| --- | --- | --- | --- |
| `ai.ts` | B5 | matches | Converted. Whole calls compared, see the note at the top |
| `assist.ts` | B5 | matches | Converted. Whole calls compared, see the note at the top |
| `lines.ts` | B5 | matches | Converted. Whole calls compared, see the note at the top |
| `onward.ts` | B5 | matches | Converted. Whole calls compared, see the note at the top |
| `target.ts` | B5 | matches | Converted. Whole calls compared, see the note at the top |

### `packages/sim/src/dialogue` · 20

| File | Job | Status | Evidence or reason |
| --- | --- | --- | --- |
| `attention.ts` | B6 | matches | Converted. Whole calls compared, see the note at the top |
| `beats.ts` | B6 | matches | Converted. Whole calls compared, see the note at the top |
| `checkin.ts` | B6 | matches | Converted. Whole calls compared, see the note at the top |
| `delivery.ts` | B6 | matches | Converted. Whole calls compared, see the note at the top |
| `expressions.ts` | B6 | matches | Converted. Whole calls compared, see the note at the top |
| `floor.ts` | B6 | matches | Converted. Whole calls compared, see the note at the top |
| `gestures.ts` | B6 | matches | Converted. Whole calls compared, see the note at the top |
| `guessFace.ts` | B6 | matches | Converted. Whole calls compared, see the note at the top |
| `heardOf.ts` | B6 | matches | Converted. Whole calls compared, see the note at the top |
| `hearing.ts` | B6 | matches | Converted. Whole calls compared, see the note at the top |
| `interrupt.ts` | B6 | matches | Converted. Whole calls compared, see the note at the top |
| `onekey.ts` | B6 | matches | Converted. Whole calls compared, see the note at the top |
| `pace.ts` | B6 | matches | Converted. Whole calls compared, see the note at the top |
| `personal.ts` | B6 | matches | Converted. Whole calls compared, see the note at the top |
| `reactions.ts` | B6 | matches | Converted. Whole calls compared, see the note at the top |
| `silence.ts` | B6 | matches | Converted. Whole calls compared, see the note at the top |
| `story.ts` | B6 | matches | Converted. Whole calls compared, see the note at the top |
| `takes.ts` | B6 | matches | Converted. Whole calls compared, see the note at the top |
| `talk.ts` | B6 | matches | Converted. Whole calls compared, see the note at the top |
| `unasked.ts` | B6 | matches | Converted. Whole calls compared, see the note at the top |

### `packages/sim/src/driver` · 21

| File | Job | Status | Evidence or reason |
| --- | --- | --- | --- |
| `actions.ts` | B5 | matches | Converted. Whole calls compared, see the note at the top |
| `ai.ts` | B5 | matches | Converted. Whole calls compared, see the note at the top |
| `brawl.ts` | B5 | matches | Converted. Whole calls compared, see the note at the top |
| `fight.ts` | B5 | matches | Converted. Whole calls compared, see the note at the top |
| `headedOff.ts` | B5 | matches | Converted. Whole calls compared, see the note at the top |
| `legShot.ts` | B5 | matches | Converted. Whole calls compared, see the note at the top |
| `lines.ts` | B5 | matches | Converted. Whole calls compared, see the note at the top |
| `mood.ts` | B5 | matches | Converted. Whole calls compared, see the note at the top |
| `personality.ts` | B5 | matches | Converted. Whole calls compared, see the note at the top |
| `pile.ts` | B5 | matches | Converted. Whole calls compared, see the note at the top |
| `pull.ts` | B5 | matches | Converted. Whole calls compared, see the note at the top |
| `runOff.ts` | B5 | matches | Converted. Whole calls compared, see the note at the top |
| `shootout.ts` | B5 | matches | Converted. Whole calls compared, see the note at the top |
| `slump.ts` | B5 | matches | Converted. Whole calls compared, see the note at the top |
| `struggle.ts` | B5 | matches | Converted. Whole calls compared, see the note at the top |
| `temper.ts` | B5 | matches | Converted. Whole calls compared, see the note at the top |
| `turned.ts` | B5 | matches | Converted. Whole calls compared, see the note at the top |
| `twists.ts` | B5 | matches | Converted. Whole calls compared, see the note at the top |
| `wildcards.ts` | B5 | matches | Converted. Whole calls compared, see the note at the top |
| `woundPose.ts` | B5 | matches | Converted. Whole calls compared, see the note at the top |
| `yelps.ts` | B5 | matches | Converted. Whole calls compared, see the note at the top |

### `packages/sim/src/ragdoll` · 9

| File | Job | Status | Evidence or reason |
| --- | --- | --- | --- |
| `body.ts` | B3 | matches | Converted. Whole calls compared, see the note at the top |
| `brace.ts` | B3 | matches | Converted. Whole calls compared, see the note at the top |
| `carSolid.ts` | B3 | matches | Converted. Whole calls compared, see the note at the top |
| `control.ts` | B3 | matches | Converted. Whole calls compared, see the note at the top |
| `forces.ts` | B3 | matches | Converted. Whole calls compared, see the note at the top |
| `skeleton.ts` | B3 | matches | Converted. Whole calls compared, see the note at the top |
| `solver.ts` | B3 | matches | Converted. Whole calls compared, see the note at the top |
| `styles.ts` | B3 | matches | Converted. Whole calls compared, see the note at the top |
| `tase.ts` | B3 | matches | Converted. Whole calls compared, see the note at the top |

### `packages/shared/src` · 26

| File | Job | Status | Evidence or reason |
| --- | --- | --- | --- |
| `beatSheet.ts` | B1 | matches | Converted. Whole calls compared, see the note at the top |
| `catalog.ts` | B1 | matches | Converted. Whole calls compared, see the note at the top |
| `clock.ts` | B1 | matches | Converted. Whole calls compared, see the note at the top |
| `community.ts` | B1 | matches | Converted. Whole calls compared, see the note at the top |
| `contentDepth.ts` | B1 | matches | Converted. Whole calls compared, see the note at the top |
| `decor.ts` | B1 | matches | Converted. Whole calls compared, see the note at the top |
| `dialogue.ts` | B1 | matches | Converted. Whole calls compared, see the note at the top |
| `events.ts` | B1 | matches | Converted. Whole calls compared, see the note at the top |
| `generator.ts` | B1 | matches | Converted. Whole calls compared, see the note at the top |
| `index.ts` | B1 | not needed | TS re-exports only |
| `interior.ts` | B1 | matches | Original conversion compared. [Quik Fuel exception](csharp-differences.md) adds native fixtures. Layout test only, needs Unity check |
| `level.ts` | B1 | matches | Converted. Whole calls compared, see the note at the top |
| `math.ts` | B1 | matches | Converted. Whole calls compared, see the note at the top |
| `openUp.ts` | B1 | matches | Converted. Whole calls compared, see the note at the top |
| `outfits.ts` | B1 | matches | Converted. Whole calls compared, see the note at the top |
| `personality.ts` | B1 | matches | Converted. Whole calls compared, see the note at the top |
| `pronouns.ts` | B1 | matches | Converted. Whole calls compared, see the note at the top |
| `scene.ts` | B1 | matches | Converted. Whole calls compared, see the note at the top |
| `schemas.ts` | B1 | matches | Converted. Whole calls compared, see the note at the top |
| `secrets.ts` | B1 | matches | Converted. Whole calls compared, see the note at the top |
| `stage.ts` | B1 | matches | Converted. Whole calls compared, see the note at the top |
| `stageSite.ts` | B1 | matches | Converted. Whole calls compared, see the note at the top |
| `terrain.ts` | B1 | matches | Converted. Whole calls compared, see the note at the top |
| `timeOfDay.ts` | B1 | matches | Converted. Whole calls compared, see the note at the top |
| `voice.ts` | B1 | matches | Converted. Whole calls compared, see the note at the top |
| `voiceCast.ts` | B1 | matches | Converted. Whole calls compared, see the note at the top |

### `packages/director/src` · 11

| File | Job | Status | Evidence or reason |
| --- | --- | --- | --- |
| `adaptive.ts` | B10 | matches | Converted. Whole calls compared, see the note at the top |
| `best.ts` | B10 | matches | Converted. Whole calls compared, see the note at the top |
| `clip.ts` | B10 | matches | Converted. Whole calls compared, see the note at the top |
| `dogCam.ts` | B10 | matches | Converted. Whole calls compared, see the note at the top |
| `index.ts` | B10 | not needed | TS re-exports only |
| `limpBodies.ts` | B10 | matches | Converted. Whole calls compared, see the note at the top |
| `narration.ts` | B10 | matches | Converted. Whole calls compared, see the note at the top |
| `partnerCams.ts` | B10 | matches | Converted. Whole calls compared, see the note at the top |
| `plan.ts` | B10 | matches | Converted. Whole calls compared, see the note at the top |
| `spin.ts` | B10 | matches | Converted. Whole calls compared, see the note at the top |
| `timeline.ts` | B10 | matches | Converted. Whole calls compared, see the note at the top |

### `packages/client` · 1

| File | Job | Status | Evidence or reason |
| --- | --- | --- | --- |
| `vite.config.ts` | A11 | not needed | Browser build config |

### `packages/client/src` · 31

| File | Job | Status | Evidence or reason |
| --- | --- | --- | --- |
| `app.ts` | A11 | written | Menus in Front/App, calls in `Core/CallDesk.cs`, the rest in `Core/App.cs` and `Core/AppUnity.cs`; on with `--csharp`. Title screen, call, review, video and a shift run without a script engine in `tools/unity/playcs/whole.mjs`; needs its first run in Unity |
| `beta.ts` | A13 | partly done | Net/Desk.cs; Core/ReportDoor.cs, FilmDoor.cs and ReportsUnity.cs; checked by tools/unity/doors. Waits for the C# start of the game; needs Unity check |
| `bugClip.ts` | A13 | partly done | Tape/Moments.cs; Core/ReportDoor.cs, FilmDoor.cs and ReportsUnity.cs; checked by tools/unity/doors. Waits for the C# start of the game; needs Unity check |
| `chestCues.ts` | A4 | partly done | Audio/ToolSounds.cs and Replay/ChestCues.cs |
| `content.ts` | B1 | partly done | `Core/GameFiles.cs` reads every call, case and level from the game's files; not connected |
| `cosmetics.ts` | A8 | partly done | Front/Keep/Cosmetics.cs. Same answers as the old code. Not switched on yet; needs Unity check |
| `credits.ts` | A8 | partly done | Front/Keep/Credits.cs. Same answers as the old code. Not switched on yet; needs Unity check |
| `daily.ts` | A8 | partly done | Front/Keep/Daily.cs. Same answers as the old code. Not switched on yet; needs Unity check |
| `debugApi.ts` | A13 | not needed | Browser test entry |
| `demo.ts` | A8 | partly done | Front/Ui/DemoUi.cs. Same answers as the old code. Not switched on yet; needs Unity check |
| `desktop.ts` | A11 | not needed | Electron wrapper |
| `fpvCam.ts` | A9 | partly done | Replay/Cameras/FpvCam.cs. Same answers as the old code; needs Unity check |
| `hordeHud.ts` | A8 | partly done | Front/Hud/HordeHud.cs. Same answers as the old code. Not switched on yet; needs Unity check |
| `input.ts` | A8 | partly done | Front/Hands.cs. Same answers as the old code. Not switched on yet; needs Unity check |
| `keys.ts` | A8 | partly done | Front/Keep/Keys.cs. Same answers as the old code. Not switched on yet; needs Unity check |
| `loop.ts` | A11 | partly done | `Core/PlayCams.cs` (PlayLoop) |
| `main.ts` | A11 | not needed | Browser bootstrap and CSS |
| `perf.ts` | A11 | partly done | `Core/Perf.cs` |
| `photo.ts` | A9 | partly done | Replay/Cameras/Photo.cs, PhotoUnity.cs. Same answers as the old code; needs Unity check |
| `play.ts` | A11 | partly done | `Core/Play*.cs`, a whole call plays without a script engine (`tools/unity/playcs`); not connected |
| `quality.ts` | A8 | partly done | Front/Keep/Quality.cs. Same answers as the old code. Not switched on yet; needs Unity check |
| `raccoonHud.ts` | A8 | partly done | Front/Hud/RaccoonHud.cs. Same answers as the old code. Not switched on yet; needs Unity check |
| `report.ts` | A13 | partly done | Net/Desk.cs; Core/ReportDoor.cs, FilmDoor.cs and ReportsUnity.cs; checked by tools/unity/doors. Waits for the C# start of the game; needs Unity check |
| `saves.ts` | A8 | partly done | Front/Keep/Saves.cs. Same answers as the old code. Not switched on yet; needs Unity check |
| `sentry.ts` | A13 | partly done | Net/Reports.cs; Core/ReportDoor.cs, FilmDoor.cs and ReportsUnity.cs; checked by tools/unity/doors. Waits for the C# start of the game; needs Unity check |
| `settings.ts` | A8 | partly done | Front/Keep/Settings.cs. Same answers as the old code. Not switched on yet; needs Unity check |
| `swarmCam.ts` | A9 | partly done | Replay/Cameras/SwarmCam.cs. Same answers as the old code; needs Unity check |
| `taserScene.ts` | A6 | not started |  |
| `views.ts` | A11 | partly done | Core/Views.cs, linked to the live call by Core/PlayLinks.cs. Every call ran on it outside Unity; needs Unity check |
| `voiceCommands.ts` | A10 | partly done | Talk/VoiceCommands.cs. Same answers as the old code; needs Unity check |
| `watch.ts` | A9 | partly done | Replay/Cameras/Watch.cs. Same answers as the old code; needs Unity check |

### `packages/client/src/audio` · 36

| File | Job | Status | Evidence or reason |
| --- | --- | --- | --- |
| `acoustics.ts` | A4 | partly done | Acoustics.cs. The walls and doors are still asked in TypeScript until the rules are C# |
| `bodyFalls.ts` | A4 | partly done | Same orders as today, --native-sound. Needs Unity check |
| `boomSound.ts` | A4 | partly done | Same orders as today, --native-sound. Needs Unity check |
| `captionTime.ts` | A4 | partly done | Same orders as today, --native-sound. Needs Unity check |
| `carAudio.ts` | A4 | partly done | Same orders as today, --native-sound. Needs Unity check |
| `carRadio.ts` | A4 | partly done | Same orders as today, --native-sound. Needs Unity check |
| `clipTape.ts` | A4 | partly done | Reel.cs, VideoSound.cs |
| `clips.ts` | A4 | partly done | Same orders as today, --native-sound. Needs Unity check |
| `fallSurface.ts` | A4 | partly done | Same orders as today, --native-sound. Needs Unity check |
| `fireSound.ts` | A4 | partly done | Same orders as today, --native-sound. Needs Unity check |
| `fistSound.ts` | A4 | partly done | Same orders as today, --native-sound. Needs Unity check |
| `fleetSound.ts` | A4 | partly done | Same orders as today, --native-sound. Needs Unity check |
| `fpvSound.ts` | A4 | partly done | Same orders as today, --native-sound. Needs Unity check |
| `ledger.ts` | A4 | not needed | Reference sound test log. Use for comparisons |
| `lipSync.ts` | A4 | partly done | Same orders as today, --native-sound. Needs Unity check |
| `lipWorker.ts` | A4 | partly done | Lips.cs, on a thread of its own |
| `lips.ts` | A4 | partly done | Lips.cs, Mouths.cs |
| `mouthTrack.ts` | A4 | partly done | Same orders as today, --native-sound. Needs Unity check |
| `pieceMusic.ts` | A4 | partly done | Same orders as today, --native-sound. Needs Unity check |
| `pieceSounds.ts` | A4 | partly done | Same orders as today, --native-sound. Needs Unity check |
| `predict.ts` | A4 | partly done | Predicting the own shot stays with the rules; its sounds are C# |
| `raccoonSounds.ts` | A4 | partly done | Same orders as today, --native-sound. Needs Unity check |
| `reverb.ts` | A4 | partly done | Same orders as today, --native-sound. Needs Unity check |
| `samples.ts` | A4 | partly done | Same orders as today, --native-sound. Needs Unity check |
| `sceneSound.ts` | A4 | partly done | Same orders as today, --native-sound. Needs Unity check |
| `sfx.ts` | A4 | partly done | Same orders as today, --native-sound. Needs Unity check |
| `shiftRadio.ts` | A4 | partly done | Same orders as today, --native-sound. Needs Unity check |
| `smallSounds.ts` | A4 | partly done | Same orders as today, --native-sound. Needs Unity check |
| `soundZones.ts` | A3 | partly done | TownZones.cs in the live game, --native-town-sound |
| `speech.ts` | A4 | partly done | Same orders as today, --native-sound. Needs Unity check |
| `speechQueue.ts` | A4 | partly done | Same orders as today, --native-sound. Needs Unity check |
| `swarmSound.ts` | A4 | partly done | Same orders as today, --native-sound. Needs Unity check |
| `toolSounds.ts` | A4 | partly done | Same orders as today, --native-sound. Needs Unity check |
| `voicePick.ts` | A4 | partly done | Same orders as today, --native-sound. Needs Unity check |
| `voiceTone.ts` | A4 | partly done | Same orders as today, --native-sound. Needs Unity check |
| `workingSet.ts` | A4 | partly done | Same orders as today, --native-sound. Needs Unity check |

### `packages/client/src/camera` · 2

| File | Job | Status | Evidence or reason |
| --- | --- | --- | --- |
| `ride.ts` | A9 | partly done | Replay/Cameras/Ride.cs. Same answers as the old code; needs Unity check |
| `rig.ts` | A9 | partly done | Replay/Cameras/Rig.cs. Same answers as the old code; needs Unity check |

### `packages/client/src/editor` · 4

| File | Job | Status | Evidence or reason |
| --- | --- | --- | --- |
| `editor.ts` | A10 | partly done | Planner/. Same answers as the old code; needs Unity check |
| `mount.ts` | A10 | partly done | Planner/, opened by the C# menus (Front/App/MenusStart.cs). Same answers as the old code; needs Unity check |
| `ops.ts` | A10 | partly done | Planner/. Same answers as the old code; needs Unity check |
| `plan.ts` | A10 | partly done | Planner/. Same answers as the old code; needs Unity check |

### `packages/client/src/hud` · 21

| File | Job | Status | Evidence or reason |
| --- | --- | --- | --- |
| `crosshair.ts` | A8 | partly done | Front/Hud/Crosshair.cs. Same answers as the old code. On with `--native-hud`; needs Unity check |
| `draw.ts` | A8 | partly done | Front/Hud/Draw.cs. Same answers as the old code. On with `--native-hud`; needs Unity check |
| `fit.ts` | A8 | partly done | Front/Hud/Fit.cs. Same answers as the old code. On with `--native-hud`; needs Unity check |
| `fpvHud.ts` | A8 | partly done | Front/Hud/FpvHud.cs. Same answers as the old code. On with `--native-hud`; needs Unity check |
| `fpvMarks.ts` | A8 | partly done | Front/Hud/FpvMarks.cs. Same answers as the old code. On with `--native-hud`; needs Unity check |
| `gear.ts` | A8 | partly done | Front/Hud/GearWheel.cs. Same answers as the old code. On with `--native-hud`; needs Unity check |
| `hints.ts` | A8 | partly done | Front/Hud/Hints.cs. Same answers as the old code. On with `--native-hud`; needs Unity check |
| `hitDir.ts` | A8 | partly done | Front/Hud/HitDir.cs. Same answers as the old code. On with `--native-hud`; needs Unity check |
| `hud.ts` | A8 | partly done | Front/Hud/Hud.cs. Same answers as the old code. On with `--native-hud`; needs Unity check |
| `notebook.ts` | A8 | partly done | Front/Hud/Notebook.cs. Same answers as the old code. On with `--native-hud`; needs Unity check |
| `objectives.ts` | A8 | partly done | Front/Hud/Objectives.cs. Same answers as the old code. On with `--native-hud`; needs Unity check |
| `offFaces.ts` | A8 | partly done | Front/Hud/OffFaces.cs. Same answers as the old code. On with `--native-hud`; needs Unity check |
| `outline.ts` | A8 | partly done | Front/Hud/Outline.cs. Same answers as the old code. On with `--native-hud`; needs Unity check |
| `prompt.ts` | A8 | partly done | Front/Hud/Prompt.cs. Same answers as the old code. On with `--native-hud`; needs Unity check |
| `quick.ts` | A8 | partly done | Front/Hud/Quick.cs. Same answers as the old code. On with `--native-hud`; needs Unity check |
| `scale.ts` | A8 | partly done | Front/Hud/Scale.cs. Same answers as the old code. On with `--native-hud`; needs Unity check |
| `shift.ts` | A8 | partly done | Front/Hud/ShiftHud.cs. Same answers as the old code. On with `--native-hud`; needs Unity check |
| `swarmHud.ts` | A8 | partly done | Front/Hud/SwarmHud.cs. Same answers as the old code. On with `--native-hud`; needs Unity check |
| `tutorial.ts` | A8 | partly done | Front/Hud/Tutorial.cs. Same answers as the old code. On with `--native-hud`; needs Unity check |
| `waypoint.ts` | A8 | partly done | Front/Hud/Waypoint.cs. Same answers as the old code. On with `--native-hud`; needs Unity check |
| `wheel.ts` | A8 | partly done | Front/Hud/Wheel.cs. Same answers as the old code. On with `--native-hud`; needs Unity check |

### `packages/client/src/mic` · 7

| File | Job | Status | Evidence or reason |
| --- | --- | --- | --- |
| `capture.ts` | A10 | partly done | Talk/Capture.cs, MicSound.cs. Same answers as the old code; needs Unity check |
| `conversation.ts` | A10 | partly done | Talk/Conversation.cs. Same answers as the old code; needs Unity check |
| `intent.ts` | A10 | partly done | Talk/Intent.cs. Same answers as the old code; needs Unity check |
| `listenWorker.ts` | A10 | partly done | Talk/ListenWorker.cs. Same answers as the old code; needs Unity check |
| `mic.ts` | A10 | partly done | Talk/Mic.cs. Same answers as the old code; needs Unity check |
| `offline.ts` | A10 | partly done | Talk/OfflineListener.cs. Same answers as the old code; needs Unity check |
| `store.ts` | A10 | partly done | Talk/VoiceStore.cs. Same answers as the old code; needs Unity check |

### `packages/client/src/net` · 7

| File | Job | Status | Evidence or reason |
| --- | --- | --- | --- |
| `coop.ts` | A10 | partly done | Online/Coop.cs, Server.cs. Same answers as the old code; needs Unity check |
| `lag.ts` | A10 | partly done | Online/Lag.cs. Same answers as the old code; needs Unity check |
| `lan.ts` | A10 | partly done | Online/Lan.cs. Same answers as the old code; needs Unity check |
| `sameScene.ts` | A10 | partly done | Online/SameScene.cs. Same answers as the old code; needs Unity check |
| `savedSeat.ts` | A10 | partly done | Online/SavedSeat.cs. Same answers as the old code; needs Unity check |
| `voice.ts` | A10 | partly done | Online/Voice.cs, Peer.cs. Same answers as the old code; needs Unity check |
| `voiceMix.ts` | A10 | partly done | Online/VoiceMix.cs. Same answers as the old code; needs Unity check |

### `packages/client/src/preview` · 32

| File | Job | Status | Evidence or reason |
| --- | --- | --- | --- |
| `bank.ts` | A11 | not needed | Browser preview tool |
| `carHit.ts` | A11 | not needed | Browser preview tool |
| `chunky.ts` | A11 | not needed | Browser preview tool |
| `clothes.ts` | A11 | not needed | Browser preview tool |
| `dog.ts` | A11 | not needed | Browser preview tool |
| `faces.ts` | A11 | not needed | Browser preview tool |
| `fire.ts` | A11 | not needed | Browser preview tool |
| `fleet.ts` | A11 | not needed | Browser preview tool |
| `fpv.ts` | A11 | not needed | Browser preview tool |
| `fuelStop.ts` | A11 | not needed | Browser preview tool |
| `goreTest.ts` | A11 | not needed | Browser preview tool |
| `hands.ts` | A11 | not needed | Browser preview tool |
| `hats.ts` | A11 | not needed | Browser preview tool |
| `hillside.ts` | A11 | not needed | Browser preview tool |
| `k9.ts` | A11 | not needed | Browser preview tool |
| `k9Bake.ts` | A11 | not needed | Browser preview tool |
| `k9Dogs.ts` | A11 | not needed | Browser preview tool |
| `k9Film.ts` | A11 | not needed | Browser preview tool |
| `k9Sculpt.ts` | A11 | not needed | Browser preview tool |
| `k9Stage.ts` | A11 | not needed | Browser preview tool |
| `medics.ts` | A11 | not needed | Browser preview tool |
| `menuFilm.ts` | A11 | not needed | Browser preview tool |
| `others.ts` | A11 | not needed | Browser preview tool |
| `places.ts` | A11 | not needed | Browser preview tool |
| `portrait.ts` | A11 | not needed | Browser preview tool |
| `props.ts` | A11 | not needed | Browser preview tool |
| `raccoons.ts` | A11 | not needed | Browser preview tool |
| `seats.ts` | A11 | not needed | Browser preview tool |
| `stage.ts` | A11 | not needed | Browser preview tool |
| `talk.ts` | A11 | not needed | Browser preview tool |
| `ticketStop.ts` | A11 | not needed | Browser preview tool |
| `wardrobeLooks.ts` | A11 | not needed | Browser preview tool |

### `packages/client/src/render` · 232

| File | Job | Status | Evidence or reason |
| --- | --- | --- | --- |
| `aidScene.ts` | A6 | partly done | `People/Wounds/AidScene.cs`, compared with the browser over 354 pictures (`tools/unity/wounds`), the same; not switched on. Needs Unity check |
| `ambulance.ts` | A7 | not started | Hold shared work |
| `ambulanceShape.ts` | A7 | not started | Hold shared work |
| `anchorKit.ts` | A7 | partly done | Town/AnchorKit.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `animalFloor.ts` | A12 | not started |  |
| `apron.ts` | A6 | not started |  |
| `armClear.ts` | A6 | partly done | `People/Poses/ArmClear.cs`, whole, not switched on |
| `assets.ts` | A11 | not started |  |
| `attention.ts` | A6 | partly done | `People/Poses/Attention.cs`, whole, not switched on |
| `bagClear.ts` | A6 | partly done | `People/Poses/BagClear.cs`, whole, not switched on |
| `bankKit.ts` | A7 | partly done | Town/BankKit.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `bankRoom.ts` | A7 | partly done | Town/BankRoom.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `batch.ts` | A11 | not started |  |
| `bloodSplats.ts` | A6 | partly done | `Views/BloodSplats.cs`, compared with the browser over 354 pictures (`tools/unity/wounds`), the same; not switched on. Needs Unity check |
| `bloodTrail.ts` | A6 | partly done | `People/Wounds/BloodTrail.cs`, compared with the browser over 354 pictures (`tools/unity/wounds`), the same; not switched on. Needs Unity check |
| `bodyActing.ts` | A6 | partly done | `People/Poses/BodyActing.cs`, whole, not switched on |
| `bodyFit.ts` | A6 | not started |  |
| `bodyLight.ts` | A6 | partly done | `People/Bodies/BodyLight.cs`, same numbers as the browser, not switched on. Needs Unity check |
| `bodyShape.ts` | A6 | not started |  |
| `bodycamPass.ts` | A9 | partly done | Replay/Pictures/BodycamPass.cs. Same answers as the old code; needs Unity check |
| `boomFx.ts` | A5 | Claude Code owns it | Crash, explosion or weather effects |
| `brawlKit.ts` | A6 | not started |  |
| `brotherKit.ts` | A7 | partly done | Town/BrotherKit.cs. Worn parts wait for the C# people; needs Unity check (`--native-town`) |
| `buildingDress.ts` | A7 | partly done | Town/BuildingDress.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `camOff.ts` | A9 | partly done | Replay/Cameras/CamOff.cs. Same answers as the old code; needs Unity check |
| `car.ts` | A7 | not started | Hold shared work |
| `carInterior.ts` | A7 | not started |  |
| `carKit.ts` | A7 | partly done | Town/CarKit.cs. Only the parts the town needs; the cars thread has the rest; needs Unity check (`--native-town`) |
| `carLivery.ts` | A7 | not started |  |
| `carMotion.ts` | A7 | partly done | Cars/Paint/CarMotion.cs, same as the browser, not connected. Needs Unity check |
| `carPanes.ts` | A2 | partly done | CarPanes.cs centres and rewind. Mesh binding remains |
| `carShapes.ts` | A7 | not started |  |
| `carViews.ts` | A7 | partly done | Cars/Paint/MovingCars.cs and SprungCars.cs, same as the browser, not connected. Needs Unity check |
| `carryKit.ts` | A6 | not started |  |
| `casings.ts` | A2 | partly done | SmallEffects.cs |
| `ceilings.ts` | A7 | partly done | Town/Ceilings.cs. Same as the old code (`small:` in tools/unity/town); Core/Views.cs calls it; needs Unity check |
| `character.ts` | A6 | not started |  |
| `chips.ts` | A2 | partly done | Flecks.cs handles debris. Hold shared host |
| `civicKit.ts` | A7 | partly done | Town/CivicKit.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `civilianTrim.ts` | A6 | not started |  |
| `clods.ts` | A7 | not started |  |
| `clothHoles.ts` | A2 | partly done | HitHost.cs finds the holes, connected. Material text remains. Needs Unity check |
| `courtKit.ts` | A7 | partly done | Town/CourtKit.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `crashFx.ts` | A5 | Claude Code owns it | Crash, explosion or weather effects |
| `crashKit.ts` | A7 | partly done | Town/CrashKit.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `cuffKit.ts` | A6 | not started |  |
| `dashStuff.ts` | A7 | partly done | Cars/Paint/CarMotion.cs, same as the browser, not connected. Needs Unity check |
| `dataCenterPlace.ts` | A7 | partly done | Town/DataCenterPlace.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `dayLook.ts` | A7 | partly done | Town/DayLook.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `dents.ts` | A2 | partly done | PanelDents, Crumple.cs and Cars/Paint/CarDents.cs. Needs Unity check |
| `diaperKit.ts` | A6 | not started |  |
| `dogCarry.ts` | A12 | not started |  |
| `dogDrool.ts` | A12 | not started |  |
| `dogFall.ts` | A12 | partly done | AnimalMotion.cs |
| `dogView.ts` | A12 | partly done | AnimalMotion.cs |
| `donutKit.ts` | A7 | partly done | Town/DonutKit.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `doorOff.ts` | A7 | partly done | Job 1 · Doors.cs |
| `dyeSmoke.ts` | A5 | partly done | FireHost.cs, connected. Material remains. Needs Unity check |
| `edgeKit.ts` | A7 | partly done | Town/EdgeKit.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `elsewhere.ts` | A7 | not started | Hold shared work |
| `expression.ts` | A6 | partly done | `People/Faces/Expression.cs`, same numbers as the browser, not switched on. Needs Unity check |
| `expressionStyles.ts` | A6 | partly done | `People/Faces/ExpressionStyles.cs`, same numbers as the browser, not switched on. Needs Unity check |
| `fabricFlecks.ts` | A6 | partly done | `People/Wounds/FabricFlecks.cs`, compared with the browser over 354 pictures (`tools/unity/wounds`), the same; not switched on. Needs Unity check |
| `faceActing.ts` | A6 | partly done | `People/Faces/FaceActing.cs`, same numbers as the browser, not switched on. Needs Unity check |
| `faceBend.ts` | A6 | partly done | `People/Faces/FaceBend.cs`, same numbers as the browser, not switched on. Needs Unity check |
| `faceDraw.ts` | A6 | partly done | `People/Faces/FaceDraw.cs`, same numbers as the browser, not switched on. Needs Unity check |
| `faceKit.ts` | A6 | partly done | `People/Faces/FaceKit.cs`, same numbers as the browser, not switched on. Needs Unity check |
| `faceRig.ts` | A6 | partly done | `People/Faces/FaceRig.cs`, same numbers as the browser, not switched on. Needs Unity check |
| `faceTorn.ts` | A6 | partly done | `People/Faces/FaceTorn.cs`, same numbers as the browser, not switched on. Needs Unity check |
| `fireCrewKit.ts` | A6 | not started |  |
| `fireDepartment.ts` | A7 | not started |  |
| `fireEngine.ts` | A7 | not started | Hold shared work |
| `fireEngineShape.ts` | A7 | not started | Hold shared work |
| `fireKit.ts` | A7 | partly done | Town/FireKit.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `fireTrail.ts` | A5 | partly done | Billows.cs flames, connected. Black line remains. Needs Unity check |
| `fireWaysView.ts` | A5 | partly done | FireHost.cs and Billows.cs, connected. Models remain. Needs Unity check |
| `flames.ts` | A5 | partly done | Billows.cs. Hold shared host |
| `fleetDrone.ts` | A14 | partly done | Job 1 · Drones.cs |
| `flop.ts` | A12 | partly done | AnimalMotion.cs |
| `flopMeets.ts` | A12 | not started |  |
| `foldArms.ts` | A6 | partly done | `People/Poses/FoldArms.cs`, whole, not switched on |
| `footwell.ts` | A7 | not started |  |
| `fpvDrone.ts` | A14 | partly done | Job 1 · Drones.cs |
| `fpvPilot.ts` | A6 | not started |  |
| `fuelPlace.ts` | A7 | partly done | Town/FuelPlace.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `gaze.ts` | A6 | partly done | `Views/Gaze.cs`, same numbers as the browser, not switched on. Needs Unity check |
| `gestureKeys.ts` | A6 | partly done | `People/Poses/GestureKeys.cs`, whole, not switched on |
| `gestures.ts` | A6 | partly done | `People/Poses/Gestures.cs`, whole, not switched on |
| `gore.ts` | A6 | partly done | `People/Wounds/Gore.cs`, compared with the browser over 354 pictures (`tools/unity/wounds`), the same; not switched on. Needs Unity check |
| `goreStyle.ts` | A6 | partly done | `People/Bodies/GoreStyles.cs`, same numbers as the browser, not switched on. Needs Unity check |
| `grips.ts` | A6 | not started |  |
| `groundKit.ts` | A7 | partly done | Town/GroundKit.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `groundLimbs.ts` | A6 | partly done | `People/Poses/GroundLimbs.cs`, whole, not switched on |
| `handClearance.ts` | A6 | not started |  |
| `handGrips.ts` | A6 | not started |  |
| `handMath.ts` | A6 | not started |  |
| `handMotion.ts` | A6 | partly done | `Items/HandMotion.cs`, same numbers as the browser, not switched on. Needs Unity check |
| `handPoses.ts` | A6 | not started |  |
| `handProps.ts` | A6 | not started |  |
| `handPunch.ts` | A6 | partly done | `Items/HandPunch.cs`, same numbers as the browser, not switched on. Needs Unity check |
| `handRig.ts` | A6 | not started |  |
| `handSculpt.ts` | A6 | not started |  |
| `handSleeve.ts` | A6 | not started |  |
| `handSway.ts` | A6 | partly done | Job 1 · Viewmodel.cs |
| `heldExtinguisher.ts` | A6 | not started |  |
| `heldMotion.ts` | A6 | partly done | Job 1 · Viewmodel.cs |
| `heldNozzle.ts` | A6 | not started |  |
| `hillFeet.ts` | A6 | partly done | `People/Poses/HillFeet.cs`, whole, not switched on |
| `hillPlace.ts` | A7 | partly done | Town/HillPlace.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `hitStars.ts` | A2 | partly done | HitHost.cs, connected. Mesh remains. Needs Unity check |
| `holds.ts` | A6 | written | `People/Poses/Holds.cs`, `HoldsLink` in `Core/PlayLinks.cs`; on with `--csharp` |
| `homeKit.ts` | A7 | partly done | Town/HomeKit.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `houseKit.ts` | A7 | partly done | Town/HouseKit.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `humanDetail.ts` | A6 | not started |  |
| `humanView.ts` | A6 | partly done | `People/Person.cs`, `People/PeopleMaker.cs`, whole, not switched on |
| `impactArt.ts` | A2 | partly done | `People/Wounds/ImpactArt.cs`, compared with the browser over 354 pictures (`tools/unity/wounds`), the same; not switched on. Needs Unity check |
| `impactBounds.ts` | A2 | partly done | HitHost.cs boxes, connected. The exact hit remains. Needs Unity check |
| `impacts.ts` | A2 | partly done | Flecks.cs handles debris. Hold shared host |
| `interiorClutter.ts` | A7 | partly done | Town/InteriorClutter.cs. Quik Fuel differs intentionally (#716). Needs Unity check |
| `interiorView.ts` | A7 | partly done | Town/InteriorViews.cs. Quik Fuel differs intentionally (#716). Needs Unity check |
| `itemModels.ts` | A6 | not started |  |
| `jailKit.ts` | A7 | partly done | Town/JailKit.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `k9Motion.ts` | A12 | partly done | AnimalMotion.cs |
| `lensDrops.ts` | A1 | partly done | LensDrops.cs, connected. Needs Unity check |
| `levelView.ts` | A7 | partly done | Job 1 · Doors.cs |
| `libraryPlace.ts` | A7 | partly done | Town/LibraryPlace.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `life.ts` | A6 | partly done | `People/Poses/Life.cs`, whole, not switched on |
| `liftCrew.ts` | A6 | partly done | `People/Poses/LiftCrew.cs`, whole, not switched on |
| `lights.ts` | A7 | partly done | Town/FlashLights.cs. Same as the old code (`small:` in tools/unity/town); Core/Views.cs calls it; needs Unity check |
| `liquid.ts` | A6 | partly done | GroundEffects.cs |
| `longGunModel.ts` | A6 | not started |  |
| `lumps.ts` | A6 | Claude Code owns it | Pepper spray or torn flesh |
| `marketKit.ts` | A7 | partly done | Town/MarketKit.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `materials.ts` | A11 | not started |  |
| `medicKit.ts` | A6 | not started |  |
| `messView.ts` | A7 | partly done | Breakables.cs |
| `moves.ts` | A6 | partly done | `People/Poses/Weight.cs`, whole, not switched on |
| `netCloth.ts` | A14 | partly done | Job 1 · Drones.cs |
| `noPop.ts` | A6 | partly done | `People/Poses/NoPop.cs`, whole, not switched on |
| `offFloor.ts` | A6 | partly done | `People/Poses/OffFloor.cs`, whole, not switched on |
| `offWalls.ts` | A6 | partly done | `People/Poses/OffWalls.cs`, whole, not switched on |
| `officerActs.ts` | A6 | partly done | `People/Poses/Crowd.cs`, whole, not switched on |
| `officerLooks.ts` | A6 | not started |  |
| `otherPeople.ts` | A6 | not started | Hold shared work |
| `outfitKit.ts` | A6 | not started |  |
| `paperwork.ts` | A6 | not started |  |
| `parkKit.ts` | A7 | partly done | Town/ParkKit.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `partKit.ts` | A7 | partly done | Town/PartKits.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `pelletStreaks.ts` | A2 | partly done | PelletTrails.cs, connected. Needs Unity check |
| `pellets.ts` | A2 | partly done | Pellet suspect selection. Event fan-out remains |
| `personHands.ts` | A6 | partly done | Items/PersonHands.cs, same numbers as the browser, not connected. Needs Unity check |
| `plazaKit.ts` | A7 | not started |  |
| `plazaPlace.ts` | A7 | partly done | Town/PlazaPlace.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `pondKit.ts` | A7 | partly done | Town/PondKit.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `pumpCallKit.ts` | A7 | partly done | Town/PumpCallKit.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `pumpKit.ts` | A7 | partly done | Town/PumpKit.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `quikFuelKit.ts` | A7 | partly done | Town/QuikFuelKit.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `raccoonMesh.ts` | A12 | not started |  |
| `raccoonPlace.ts` | A7 | partly done | Town/RaccoonPlace.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `raccoonRig.ts` | A12 | partly done | AnimalMotion.cs |
| `raccoonView.ts` | A12 | partly done | AnimalMotion.cs |
| `raccoonWorker.ts` | A12 | not started |  |
| `railKit.ts` | A7 | partly done | Town/RailKit.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `rain.ts` | A5 | Claude Code owns it | Crash, explosion or weather effects |
| `ramFx.ts` | A5 | Claude Code owns it | Crash, explosion or weather effects |
| `renderer.ts` | A11 | partly done | Core/ScreenUnity.cs draws a C# scene through the lens (`Stage.Show`); needs Unity check |
| `roadworkView.ts` | A7 | partly done | Town/RoadworkView.cs. Same as the old code (`small:` in tools/unity/town); Core/Views.cs calls it; needs Unity check |
| `robberyKit.ts` | A7 | partly done | Town/RobberyKit.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `roomDress.ts` | A7 | partly done | Town/RoomDress.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `roomKit.ts` | A7 | partly done | Town/RoomKit.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `sceneProps.ts` | A7 | partly done | Town/SceneProps.cs. Same as the old code (`small:` in tools/unity/town); Core/Views.cs calls it; needs Unity check |
| `sculpt.ts` | A6 | not started |  |
| `secondHand.ts` | A6 | not started |  |
| `setKit.ts` | A7 | partly done | Town/SetKit.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `setOddball.ts` | A7 | partly done | Town/SetOddball.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `shopDress.ts` | A7 | partly done | Town/ShopDress.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `shopKit.ts` | A7 | partly done | Town/ShopKit.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `signKit.ts` | A7 | partly done | Town/SignKit.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `skiMask.ts` | A6 | not started |  |
| `skidMarks.ts` | A7 | partly done | Cars/Paint/SkidMarks.cs, same as the browser, not connected. Needs Unity check |
| `skirt.ts` | A6 | not started |  |
| `sky.ts` | A7 | partly done | Town/Sky.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `slumpKit.ts` | A6 | not started |  |
| `smokeEye.ts` | A5 | partly done | FireHost.cs, connected. Needs Unity check |
| `smokePuffs.ts` | A5 | partly done | SmallEffects.cs |
| `smokes.ts` | A5 | not started |  |
| `spareLamps.ts` | A7 | partly done | Town/SpareLampss.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `spikeStrip.ts` | A7 | partly done | Town/SpikeStrips.cs. Same as the old code (`small:` in tools/unity/town); Core/Views.cs calls it; needs Unity check |
| `sprayMist.ts` | A6 | Claude Code owns it | Pepper spray or torn flesh |
| `sprayModel.ts` | A6 | not started |  |
| `stationEast.ts` | A7 | partly done | Town/StationEasts.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `stationKit.ts` | A7 | partly done | Town/StationKit.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `stationLot.ts` | A7 | partly done | Town/StationLots.cs. Same except the parked cruisers, which come from the cars thread; needs Unity check (`--native-town`) |
| `stationParts.ts` | A7 | partly done | Town/StationParts.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `stationWest.ts` | A7 | partly done | Town/StationWests.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `steps.ts` | A6 | partly done | `People/Poses/Steps.cs`, whole, not switched on |
| `stillCars.ts` | A7 | partly done | Town/StillCars.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `streetBuilt.ts` | A7 | partly done | Town/StreetBuilt.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `streetKit.ts` | A7 | partly done | Town/StreetKit.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `streetProps.ts` | A7 | partly done | Town/StreetProps.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `stump.ts` | A6 | partly done | GroundEffects.cs |
| `style.ts` | A7 | partly done | Town/Style.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `suvShape.ts` | A7 | not started | Hold shared work |
| `swarmView.ts` | A14 | partly done | Job 1 · Drones.cs |
| `swell.ts` | A6 | not started |  |
| `taserModel.ts` | A6 | not started |  |
| `taserWires.ts` | A6 | partly done | Tasers.cs and Views/TaserWires.cs. Live C# wall clipping needs Unity check. See [differences](csharp-differences.md). |
| `terrain.ts` | A7 | partly done | Town/Terrain.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `thirdTimeKit.ts` | A7 | partly done | Town/ThirdTimeKit.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `ticketPlace.ts` | A7 | partly done | Town/TicketPlace.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `timeOfDay.ts` | A7 | partly done | Town/TimeOfDay.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `townStreets.ts` | A7 | partly done | Town/TownStreets.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `trailerKit.ts` | A7 | partly done | Town/TrailerKit.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `truckShape.ts` | A7 | not started |  |
| `tumbleCam.ts` | A9 | partly done | Replay/Cameras/TumbleCam.cs. Same answers as the old code; needs Unity check |
| `tyreSmoke.ts` | A5 | partly done | SmallEffects.cs |
| `underfoot.ts` | A6 | partly done | `People/Poses/Underfoot.cs`, whole, not switched on |
| `unseen.ts` | A11 | not started |  |
| `viewPass.ts` | A11 | not needed | TS handoff only. Retire in X1 |
| `viewmodel.ts` | A6 | partly done | Job 1 · Viewmodel.cs |
| `visualAudit.ts` | A13 | not needed | Reference pose inspection tool |
| `wallShape.ts` | A7 | partly done | Town/WallShape.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `warmKit.ts` | A7 | not started |  |
| `waterCuts.ts` | A1 | partly done | FireHost.cs, connected. Needs Unity check |
| `weaponModels.ts` | A6 | not started |  |
| `wheels.ts` | A7 | Claude Code owns it | Wheel work |
| `workTrucks.ts` | A7 | partly done | Town/WorkTrucks.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `worldDetail.ts` | A7 | partly done | Town/WorldDetails.cs. Quik Fuel differs intentionally (#716). Needs Unity check |
| `worldLongGuns.ts` | A6 | not started |  |
| `worldTex.ts` | A7 | partly done | Town/WorldTex.cs. Draws the same as the old code; needs Unity check (`--native-town`) |
| `worldTools.ts` | A6 | not started |  |
| `yardKit.ts` | A7 | partly done | Town/YardKit.cs. Draws the same as the old code; needs Unity check (`--native-town`) |

### `packages/client/src/render/sculpt` · 15

| File | Job | Status | Evidence or reason |
| --- | --- | --- | --- |
| `ahead.ts` | A6 | partly done | `People/Bodies/SculptAhead.cs`, same numbers as the browser, not switched on. Needs Unity check |
| `anatomy.ts` | A6 | not started |  |
| `bigHead.ts` | A6 | partly done | `People/Bodies/BigHeads.cs`, same numbers as the browser, not switched on. Needs Unity check |
| `body.ts` | A6 | partly done | `People/Bodies/SculptBody.cs`, same numbers as the browser, not switched on. Needs Unity check |
| `carve.ts` | A6 | not started |  |
| `clothDetail.ts` | A6 | not started |  |
| `dots.ts` | A6 | partly done | `People/Bodies/Dots.cs`, same numbers as the browser, not switched on. Needs Unity check |
| `edges.ts` | A6 | not started |  |
| `fabric.ts` | A6 | not started |  |
| `hatLine.ts` | A6 | not started |  |
| `mesher.ts` | A6 | not started |  |
| `paint.ts` | A6 | not started |  |
| `palette.ts` | A6 | not started |  |
| `sdf.ts` | A6 | not started |  |
| `shapeWorker.ts` | A6 | not started |  |

### `packages/client/src/render/water` · 3

| File | Job | Status | Evidence or reason |
| --- | --- | --- | --- |
| `waterDrops.ts` | A1 | partly done | Billows.cs water step. Hold shared host |
| `waterGrid.ts` | A1 | partly done | WaterGrid.cs, connected. Pouring in remains. Needs Unity check |
| `waterSurface.ts` | A1 | partly done | WaterSurface.cs drawn by WaterUnity.cs, connected. Needs Unity check |

### `packages/client/src/ui` · 36

| File | Job | Status | Evidence or reason |
| --- | --- | --- | --- |
| `actScene.ts` | A8 | partly done | Front/Ui/ActSceneUi.cs. Same answers as the old code. Not switched on yet; needs Unity check |
| `backdrop.ts` | A8 | partly done | Front/Ui/BackdropUi.cs. Same answers as the old code. Not switched on yet; needs Unity check |
| `career.ts` | A8 | partly done | Front/Ui/CareerUi.cs. Same answers as the old code. Not switched on yet; needs Unity check |
| `cases.ts` | A8 | partly done | Front/Ui/CasesUi.cs. Same answers as the old code. Not switched on yet; needs Unity check |
| `clipUi.ts` | A8 | partly done | Front/Ui/ClipUi.cs. Same answers as the old code. Not switched on yet; needs Unity check |
| `code4Toast.ts` | A8 | partly done | Front/Ui/ToastUi.cs. Same answers as the old code. Not switched on yet; needs Unity check |
| `community.ts` | A8 | partly done | Front/Ui/CommunityUi.cs. Same answers as the old code. Not switched on yet; needs Unity check |
| `coopHud.ts` | A8 | partly done | Front/Ui/CoopHudUi.cs. Same answers as the old code. Not switched on yet; needs Unity check |
| `coopOnline.ts` | A8 | partly done | Front/Ui/CoopOnlineUi.cs. Same answers as the old code. Not switched on yet; needs Unity check |
| `coopPanel.ts` | A8 | partly done | Front/Ui/CoopPanelUi.cs. Same answers as the old code. Not switched on yet; needs Unity check |
| `credits.ts` | A8 | partly done | Front/Ui/CreditsUi.cs. Same answers as the old code. Not switched on yet; needs Unity check |
| `daily.ts` | A8 | partly done | Front/Ui/DailyUi.cs. Same answers as the old code. Not switched on yet; needs Unity check |
| `devTools.ts` | A8 | partly done | Front/Ui/DevToolsUi.cs. Same answers as the old code. Not switched on yet; needs Unity check |
| `dom.ts` | A8 | not needed | DOM helpers. Retain time display in UI |
| `keysUi.ts` | A8 | partly done | Front/Ui/KeysUi.cs. Same answers as the old code. Not switched on yet; needs Unity check |
| `lagPanel.ts` | A8 | partly done | Front/Ui/LagPanelUi.cs. Same answers as the old code. Not switched on yet; needs Unity check |
| `makeWay.ts` | A8 | partly done | Front/Ui/MakeWayUi.cs. Same answers as the old code. Not switched on yet; needs Unity check |
| `menu.ts` | A8 | partly done | Front/Ui/MenuUi.cs. Same answers as the old code. Not switched on yet; needs Unity check |
| `micUi.ts` | A8 | partly done | Front/Ui/MicUi.cs. Same answers as the old code. Not switched on yet; needs Unity check |
| `news.ts` | A8 | partly done | Front/Ui/NewsUi.cs. Same answers as the old code. Not switched on yet; needs Unity check |
| `pause.ts` | A8 | partly done | Front/Ui/PauseUi.cs. Same answers as the old code. Not switched on yet; needs Unity check |
| `questions.ts` | A8 | partly done | Front/Ui/QuestionsUi.cs. Same answers as the old code. Not switched on yet; needs Unity check |
| `rateCalls.ts` | A8 | partly done | Front/Ui/RateCallsUi.cs. Same answers as the old code. Not switched on yet; needs Unity check |
| `realCalls.ts` | A8 | partly done | Front/Ui/RealCallsUi.cs. Same answers as the old code. Not switched on yet; needs Unity check |
| `realSources.ts` | A8 | partly done | Front/Ui/RealSourcesUi.cs. Same answers as the old code. Not switched on yet; needs Unity check |
| `review.ts` | A8 | partly done | Front/Ui/ReviewUi.cs. Same answers as the old code. Not switched on yet; needs Unity check |
| `saveTools.ts` | A8 | partly done | Front/Ui/SaveToolsUi.cs. Same answers as the old code. Not switched on yet; needs Unity check |
| `searchToast.ts` | A8 | partly done | Front/Ui/ToastUi.cs. Same answers as the old code. Not switched on yet; needs Unity check |
| `secrets.ts` | A8 | partly done | Front/Ui/SecretsUi.cs. Same answers as the old code. Not switched on yet; needs Unity check |
| `shiftReport.ts` | A8 | partly done | Front/Ui/ShiftReportUi.cs. Same answers as the old code. Not switched on yet; needs Unity check |
| `tomorrow.ts` | A8 | partly done | Front/Ui/TomorrowUi.cs. Same answers as the old code. Not switched on yet; needs Unity check |
| `uiScale.ts` | A8 | partly done | Front/Ui/UiScaleUi.cs. Same answers as the old code. Not switched on yet; needs Unity check |
| `videoControls.ts` | A8 | partly done | Front/Ui/VideoControlsUi.cs. Same answers as the old code. Not switched on yet; needs Unity check |
| `voiceUi.ts` | A8 | partly done | Front/Ui/VoiceUi.cs. Same answers as the old code. Not switched on yet; needs Unity check |
| `welcome.ts` | A8 | partly done | Front/Ui/WelcomeUi.cs. Same answers as the old code. Not switched on yet; needs Unity check |
| `xp.ts` | A8 | partly done | Front/Ui/XpUi.cs. Same answers as the old code. Not switched on yet; needs Unity check |

### `packages/client/src/video` · 17

| File | Job | Status | Evidence or reason |
| --- | --- | --- | --- |
| `bulletCam.ts` | A9 | partly done | Replay/Cameras/BulletCam.cs. Same answers as the old code; needs Unity check |
| `chestReplay.ts` | A9 | partly done | Replay/ChestReplay.cs. Same answers as the old code; needs Unity check |
| `clipCards.ts` | A9 | partly done | Replay/Pictures/ClipCards.cs. Same answers as the old code; needs Unity check |
| `clipEncoder.ts` | A9 | not needed | Browser export. Keep Unity film export |
| `clipFormat.ts` | A9 | partly done | Replay/Pictures/ClipFormat.cs. Same answers as the old code; needs Unity check |
| `cutaway.ts` | A9 | partly done | Replay/Cameras/Cutaway.cs. Same answers as the old code; needs Unity check |
| `dogCam.ts` | A9 | partly done | Replay/Cameras/DogCam.cs. Same answers as the old code; needs Unity check |
| `export.ts` | A9 | partly done | Replay/Pictures/Exporter.cs. Same answers as the old code; needs Unity check |
| `fixedCams.ts` | A9 | partly done | Replay/Cameras/FixedCams.cs. Same answers as the old code; needs Unity check |
| `frames.ts` | A9 | partly done | Replay/Frames.cs. Same answers as the old code; needs Unity check |
| `heardLines.ts` | A9 | partly done | Replay/Pictures/HeardLines.cs. Same answers as the old code; needs Unity check |
| `overlay.ts` | A9 | partly done | Replay/Pictures/Overlay.cs. Same answers as the old code; needs Unity check |
| `player.ts` | A9 | partly done | Replay/Player/. Same answers as the old code; needs Unity check |
| `replayLens.ts` | A9 | partly done | Replay/Cameras/ReplayLens.cs. Same answers as the old code; needs Unity check |
| `replayVoices.ts` | A9 | partly done | Replay/ReplayVoices.cs. Same answers as the old code; needs Unity check |
| `vertical.ts` | A9 | partly done | Replay/Pictures/Vertical.cs. Same answers as the old code; needs Unity check |
| `webm.ts` | A9 | not needed | Browser export. Keep Unity film export |

### `packages/unity/bridge` · 39

| File | Job | Status | Evidence or reason |
| --- | --- | --- | --- |
| `balance.ts` | A6 | partly done | `People/Poses/Weight.cs`, whole, not switched on |
| `billows.ts` | A1 | Claude Code owns it | Billows host spans A1 and A5 |
| `carPieces.ts` | A7 | Claude Code owns it | Vehicle overlap |
| `cars.ts` | A7 | Claude Code owns it | Vehicle overlap |
| `clip.ts` | A9 | partly done | Clips.cs |
| `clipping.ts` | A6 | partly done | `People/Poses/Clipping.cs`, whole, not switched on |
| `counters.ts` | A8 | not started |  |
| `crumple.ts` | A7 | Claude Code owns it | Vehicle overlap |
| `entry.ts` | B11 | not started | Replace TS step inside Rules.cs |
| `faceMotion.ts` | A6 | partly done | FaceMotion.cs |
| `faces.ts` | A9 | partly done | Hud.hlsl handles replay blur |
| `flecks.ts` | A2 | Claude Code owns it | Flecks host |
| `game.ts` | A11 | partly done | Game.cs still invokes TS |
| `grip.ts` | A6 | written | Grip.cs, `People/Poses/Cuffing.cs`; on with `--csharp` |
| `hud.ts` | A8 | partly done | HudUnity.cs |
| `limp.ts` | A6 | Claude Code owns it | Runovers |
| `line.ts` | A10 | partly done | Online/Lines.cs. Same answers as the old code; needs Unity check |
| `lips.ts` | A4 | partly done | Lips.cs, Mouths.cs |
| `mic.ts` | A10 | partly done | Talk/MicSound.cs, TalkUnity.cs. Same answers as the old code; needs Unity check |
| `net.ts` | A10 | partly done | NetUnity.cs |
| `page.ts` | X1 | not needed | Browser or engine shim. Retire after consumers |
| `parcel.ts` | X1 | not needed | Browser or engine shim. Retire after consumers |
| `places.ts` | A11 | not started | Replace work before retiring worker engine |
| `play.ts` | A11 | partly done | Game.cs still invokes TS |
| `record.ts` | A9 | partly done | Tapes.cs |
| `renderer.ts` | A11 | partly done | Stage.cs |
| `replayCamera.ts` | A9 | partly done | Replay/Cameras/DesktopLens.cs. Same answers as the old code; needs Unity check |
| `sentry.ts` | A13 | partly done | Reports.cs |
| `side.ts` | A11 | not started | Replace work before retiring worker engine |
| `sideWork.ts` | A11 | not started | Replace work before retiring worker engine |
| `sound.ts` | A4 | not needed | Web Audio emulation. Keep SoundUnity.cs output |
| `stage.ts` | A11 | partly done | Stage.cs |
| `store.ts` | A8 | partly done | StoreUnity.cs. Preserve co-op recovery across restarts |
| `sums.ts` | B1 | partly done | V8.cs |
| `tug.ts` | A6 | written | Tug.cs, `People/Poses/Pull.cs`; on with `--csharp` |
| `haul.ts` | A6 | written | Haul.cs, `People/Poses/Hauling.cs`; on with `--csharp`, off with `--old-pull` |
| `video.ts` | A9 | partly done | VideoUnity.cs |
| `videoBar.ts` | A9 | not started |  |
| `voice.ts` | A10 | partly done | Online/Links.cs. Same answers as the old code; needs Unity check |
| `web.ts` | X1 | not needed | Browser or engine shim. Retire after consumers |

### `packages/unity/bridge/ui` · 8

| File | Job | Status | Evidence or reason |
| --- | --- | --- | --- |
| `around.ts` | A8 | partly done | MenuSheet.cs handles clipboard and files |
| `body.ts` | X1 | not needed | Browser or engine shim. Retire after consumers |
| `css.ts` | X1 | not needed | Browser or engine shim. Retire after consumers |
| `dom.ts` | X1 | not needed | Browser or engine shim. Retire after consumers |
| `layout.ts` | X1 | not needed | Browser or engine shim. Retire after consumers |
| `paint.ts` | A8 | partly done | Painter.cs |
| `the-page.d.ts` | X1 | not needed | Browser or engine shim. Retire after consumers |
| `window.ts` | X1 | not needed | Browser or engine shim. Retire after consumers |

## Branch-only paths

Outside the starting totals. Recount if brought into the combined tree. The source column identifies a branch where the path appeared.

| Path | Job | Status | Reason or dependency | Source |
| --- | --- | --- | --- | --- |
| `packages/client/src/preview/picks/chaos.ts` | A11 | not needed | Browser preview tool | `claude/project-thread-q4e4n4` |
| `packages/client/src/preview/picks/crews.ts` | A11 | not needed | Browser preview tool | `claude/project-thread-q4e4n4` |
| `packages/client/src/preview/picks/drive.ts` | A11 | not needed | Browser preview tool | `claude/project-thread-q4e4n4` |
| `packages/client/src/preview/picks/falls.ts` | A11 | not needed | Browser preview tool | `claude/project-thread-q4e4n4` |
| `packages/client/src/preview/picks/fights.ts` | A11 | not needed | Browser preview tool | `claude/project-thread-q4e4n4` |
| `packages/client/src/preview/picks/index.ts` | A11 | not needed | Browser preview tool | `claude/project-thread-q4e4n4` |
| `packages/client/src/preview/picks/kit.ts` | A11 | not needed | Browser preview tool | `claude/project-thread-q4e4n4` |
| `packages/client/src/preview/picks/people.ts` | A11 | not needed | Browser preview tool | `claude/project-thread-q4e4n4` |
| `packages/client/src/preview/picks/promo.ts` | A11 | not needed | Browser preview tool | `claude/project-thread-q4e4n4` |
| `packages/client/src/preview/picks/rooms.ts` | A11 | not needed | Browser preview tool | `claude/project-thread-q4e4n4` |
| `packages/client/src/preview/picks/town.ts` | A11 | not needed | Browser preview tool | `claude/project-thread-q4e4n4` |
| `packages/client/src/preview/picks/townProps.ts` | A11 | not needed | Browser preview tool | `claude/project-thread-q4e4n4` |
| `packages/client/src/preview/tl80.ts` | A11 | not needed | Browser preview tool | `claude/project-thread-yh19rp` |
| `packages/client/src/render/tl80Truck.ts` | A7 | not started | Truck model on a separate branch | `claude/project-thread-yh19rp` |
| `packages/unity/bridge/carWheels.ts` | A7 | Claude Code owns it | Wheel work | `claude/unity-car-wheels` |
