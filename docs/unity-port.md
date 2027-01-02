# Unity: everything the browser game has

Eric (Dec 27): "build it all out in unity until it's like the browser". This is the list to check that against, taken from
the game branch at `7b236247a`. The browser game stays as it is and is the reference.

**Where it stands (Dec 27, evening).** Ticked: seen running in the finished Unity game on the Mac. For a call that means the same state
as the browser at every recorded moment, with pictures of those moments looked at. It does not mean that every ending was tried.
No tick means nobody has looked at it closely in Unity yet; most of those run the browser's own code and may well be fine.

Known to be missing:

- Crash reports and the video of a bug report go to Sentry (`bridge/sentry.ts`, `Net/Reports.cs`) from a build that was given `SENTRY_DSN` when the game was bundled, or finds the address in the file `.paid-leave-sentry` in the home folder of the computer that builds (`build/address.mjs`) (Eric said yes on Dec 28; the address is not in this repository). A crash goes by itself, a video only when the player presses Send. Friends' voices are on no film (`friendGraph` in `audio/sfx.ts`; check: `tools/unity/stories/coop.sh friends`, then `tones.py` on the video), and such a build leaves no video file on the player's computer unless they tick the box. A build without the address sends nothing and puts the video in the player's Downloads. A crash of Unity itself is not reported.
- Bug reports, their film, scores and the anonymous numbers are C# (`Tape/Moments.cs`, `Net/Desk.cs`; `bridge/bugs.ts` gives them the names `app.ts` knows). `--old-reports` runs the browser's own code. `node tools/unity/reports/compare.mjs` holds the two against each other without Unity. Four things did not work in Unity before: a scored call went without its replay, a report did not say what kind of computer it came from, a film that took more than two minutes to send was given up, and nobody was told that the game ends (the quit number, and your seat in a co-op game). A crash now also says which call and seed it was.
- Films and clips on Windows (`Assets/Scripts/Tape/FilmWindows.cs`) are written but nobody has run them.
- The player's own voice is not on a bug video in Unity (in the browser it is, unless they are muted).
- Voice commands that listen all the time: they use Chrome's own service. Mic mode (hold and talk) is there.

Not tried yet:

- A live microphone, a real person with mouse and keys, and co-op over the internet.
- Same network play, watching a video together, acting out a scene, bringing a browser save over by hand.
- A bug report to the online server (one to a server on the same Mac arrives).

**How to use it.** Tick a line when the Unity game does the same thing as the browser, seen side by side with the same seed.
Paths are under `packages/client/src/` unless they start with `sim/` (`packages/sim/src/`), `content/`, `director/` or `server/`.

Each line says what kind of work it is:

- **RUN**: plain TypeScript or three.js scene code. It should run inside the engine as it is; check it, don't rewrite it.
- **SHADER**: the shape comes over by itself, the look is a shader patch that must be written again for Unity.
- **REDO**: it draws on the web page, or uses the browser's sound, keys, files or network. New code in Unity, same behaviour.

The rules (`packages/sim`, `packages/shared`, `packages/director`, `content/`) are all RUN and have one check: the same seed
and inputs give the same `stateHash` as the browser, for every call.

## 1. Order to work in

1. **The frame everything sits in** (section 2): picture, sound, keys, captions, HUD. Every call needs it.
2. **People and what happens to them** (section 3), on the traffic stop. When a hit, a fall, a wound, a taser and a face are
   right there, they are right in every call.
3. **The town** (section 4): 48 of the 60 calls happen on that one map.
4. **The first calls** (section 5, group A), then a whole shift with its menus and reports (section 6). This is a playable demo.
5. **Co-op** (section 7). Early, because it finds the places where two machines disagree.
6. **The other calls** (section 5, groups B to F), then the special modes (section 8).
7. **The incident video, clips and extras** (section 9), then the last settings and the leftovers (section 10).

## 2. The frame

### Picture

- [x] Renderer: 1280 x 720 layout grid, sharp on bigger screens, exposure, bloom, shadows. REDO `render/renderer.ts`, `quality.ts`
- [x] Bodycam lens: barrel bend, grain, colour, smoke and blood on the glass. SHADER `render/bodycamPass.ts`, `render/smokeEye.ts`, `render/lensDrops.ts`
- [x] Toon light, flat facets, ink outlines, night / dusk / day colours. RUN + SHADER `render/style.ts`, `render/materials.ts`, `render/timeOfDay.ts`, `render/dayLook.ts`
- [x] Sky, stars, moon, clouds, rain. SHADER `render/sky.ts`; RUN `render/rain.ts`
- [x] Soft light on people from the bodycam. SHADER `render/bodyLight.ts`
- [x] Muzzle flash, flashlight, spare lamps. **Never add or remove a light mid-shift** (it froze the browser for 3 s). RUN `render/lights.ts`, `render/spareLamps.ts`
- [x] Merged parts and shared models. SHADER `render/batch.ts`, `render/partKit.ts`; RUN `render/assets.ts`
- [x] Made ahead, so nothing stalls at the first shot: `render/warmKit.ts`, `render/sculpt/ahead.ts`. RUN, but the workers are REDO (section 11)
- [x] The loop: rules at 30 a second, picture blended between ticks. REDO `loop.ts`; what one frame does is in `play.ts` and `views.ts`

### Camera

- [x] Chest camera, lean, crouch, breathing, recoil, sway. RUN `camera/rig.ts`
- [x] Riding and driving. RUN `camera/ride.ts`
- [ ] Being thrown by a car. RUN `render/tumbleCam.ts`; bodycam switched off at the end of a call `render/camOff.ts`
- [ ] Drone cameras `fpvCam.ts`, `swarmCam.ts`; watching a teammate after going down `watch.ts`

### Keys and mouse

- [ ] Mouse look, all keys, hold and tap, mouse wheel, focus lost. REDO `input.ts`
- [ ] Changing keys; the defaults and the fixed keys. RUN `keys.ts`, REDO its screen `ui/keysUi.ts`
- [ ] Voice commands and mic mode, see section 7

### On screen (HUD): all REDO, drawn with a 2D canvas

The sums (what to show, where, for how long) are worth keeping; only the drawing calls change. All of it draws on one
`CanvasRenderingContext2D` that `render/renderer.ts` hands out, so one Unity stand-in for that surface brings the whole HUD over at once.

- [x] Drawing helpers, captions, dispatch and radio strip `hud/draw.ts`, `hud/scale.ts`, `hud/fit.ts`
- [x] The HUD itself: status, ammo, warnings, what the person in front of you is doing `hud/hud.ts`
- [x] Prompts `hud/prompt.ts`, `hud/quick.ts` · hints `hud/hints.ts` · objectives `hud/objectives.ts`
- [ ] Talk wheel and gear wheel `hud/wheel.ts`, `hud/gear.ts` · choices stay off faces `hud/offFaces.ts`
- [ ] Crosshair (shotgun ring as wide as the real spread) `hud/crosshair.ts` · which side a hit came from `hud/hitDir.ts`
- [ ] Notebook `hud/notebook.ts` · waypoint `hud/waypoint.ts` · outline on usable things `hud/outline.ts`
- [x] Shift strip and call offers `hud/shift.ts` · first-call lessons `hud/tutorial.ts`
- [ ] Drone displays `hud/fpvHud.ts`, `hud/fpvMarks.ts`, `hud/swarmHud.ts` · wave counter `hordeHud.ts` · raccoon count `raccoonHud.ts`
- [ ] Pat-down card, duel and found notes `ui/searchToast.ts` · Code 4 note `ui/code4Toast.ts` · secret found `ui/secrets.ts`

### Sound: all REDO on the output side (Web Audio)

- [x] Every recorded line and sound: `node tools/unity/sounds.mjs <folder>` (section 12)
- [ ] **Sounds made in code, with no file**: three small functions cover nearly all of them (section 12)
- [ ] The mix: volumes, clipping "bodycam mic", radio band, ducking after a shot, ear ring, three reverbs `audio/sfx.ts`, `audio/reverb.ts`, `audio/acoustics.ts`
- [ ] Who speaks when: the queue, takes, talking over, radio. RUN `audio/speechQueue.ts`, `audio/captionTime.ts`, `audio/voicePick.ts`, `audio/voiceTone.ts`, `audio/predict.ts`, `audio/workingSet.ts`; REDO `audio/speech.ts`, `audio/clips.ts`, `audio/samples.ts`
- [ ] Normal talking is equally loud for everyone; only yells and screams are louder (`gain` in `sound.json`)
- [ ] Mouths that follow the recording. RUN `audio/lipSync.ts`, `audio/mouthTrack.ts`; the worker is REDO `audio/lips.ts`, `audio/lipWorker.ts`
- [ ] Shift radio, car radio, party speakers, places that hum `audio/shiftRadio.ts`, `audio/carRadio.ts`, `audio/pieceMusic.ts`, `audio/soundZones.ts`
  - `soundZones.ts` is written again in C#: `Assets/Scripts/Made/TownSounds.cs`; `node tools/unity/made/town.mjs` holds it against the browser. It still has to be hooked up.
- [ ] Cars: engine, tyres, siren that dips under talk. `audio/carAudio.ts`
- [ ] What each event sounds like: `audio/bodyFalls.ts`, `audio/fallSurface.ts`, `audio/fistSound.ts`, `audio/toolSounds.ts`, `audio/smallSounds.ts`, `audio/pieceSounds.ts`, `audio/sceneSound.ts`, `audio/boomSound.ts`, `audio/fireSound.ts`, `audio/fleetSound.ts`, `audio/fpvSound.ts`, `audio/swarmSound.ts`, `audio/raccoonSounds.ts`, `chestCues.ts`
- [ ] The sound ledger (one line per sound played): keep it, it is how sound is tested here without ears `audio/ledger.ts`

## 3. People, animals, cars and everything physical

Eric's rule: hits, falls, tasers, spray, wounds and moves work on **every** kind of character, everywhere. Check each
line on all eight kinds: suspect, bystander, walker, medic, firefighter, officer, K9, raccoon.

### Bodies and faces

- [x] Sculpted bodies, clothes, hair. RUN `render/sculpt/` (`body`, `anatomy`, `mesher`, `carve`, `paint`, `palette`, `sdf`, `hatLine`, `bigHead`); SHADER `render/sculpt/{body,clothDetail,dots,edges,fabric}.ts`
- [x] Dressing: `render/humanView.ts`, `render/humanDetail.ts`, `render/outfitKit.ts`, `render/carryKit.ts`, `render/smokes.ts`, `render/bodyFit.ts`, `render/bodyShape.ts`, `render/skiMask.ts`, `render/officerLooks.ts`, `render/apron.ts`, `render/skirt.ts`, `render/fabricFlecks.ts`; what they wear `sim/wardrobe.ts`, `sim/looks.ts`
- [x] Drawn faces that act and squash. SHADER `render/faceBend.ts`, `render/faceKit.ts`; canvas pictures `render/faceRig.ts`, `render/faceDraw.ts`; RUN `render/faceActing.ts`, `render/expression.ts`, `render/expressionStyles.ts`, `render/faceTorn.ts`
- [ ] Eyes go to whoever is talking. RUN `render/gaze.ts`, `render/attention.ts`
- [ ] Other model pack (an old setting) `render/character.ts`. Leave out unless asked

### Moving

- [x] Walking, feet that stand still, hills. RUN `render/steps.ts`, `render/hillFeet.ts`, `render/terrain.ts`, `render/underfoot.ts`
- [ ] Small life, talking with the hands, folded arms. RUN `render/life.ts`, `render/bodyActing.ts`, `render/foldArms.ts`, `render/officerActs.ts`, `render/otherPeople.ts`, `render/liftCrew.ts`, `render/heldMotion.ts`
- [ ] Nothing pops, sinks or goes through walls, cars or its own head. RUN `render/noPop.ts`, `render/offFloor.ts`, `render/offWalls.ts`, `render/armClear.ts`, `render/bagClear.ts`
- [ ] Ragdolls: car hit = ragdoll, tap = stumble. RUN `sim/ragdoll/`, `sim/carHit.ts`, `sim/tumble.ts`; stars `render/hitStars.ts`

### The officer's own hands

- [x] Sculpted hands and sleeves. SHADER `render/handSculpt.ts`; RUN `render/handRig.ts`, `render/handSleeve.ts`, `render/personHands.ts`, `render/grips.ts`, `render/secondHand.ts`
- [ ] Gestures. RUN `render/gestures.ts`, `render/gestureKeys.ts`, `render/handPoses.ts`, `render/handMath.ts`, `render/handMotion.ts`, `render/handProps.ts`, `render/handSway.ts`, `render/handClearance.ts`, `render/handGrips.ts`, `render/handPunch.ts`
- [x] What they hold. RUN `render/viewmodel.ts`, `render/weaponModels.ts`, `render/longGunModel.ts`, `render/worldLongGuns.ts`, `render/worldTools.ts`, `render/sprayModel.ts`, `render/heldExtinguisher.ts`, `render/heldNozzle.ts`; taser screen is a canvas picture `render/taserModel.ts`

### Tools and what they do

- [ ] Pistol, shotgun, rifle, beanbag: shots, spread, casings, holes in walls, cars and glass. RUN `render/impacts.ts`, `render/casings.ts`, `render/pellets.ts`, `render/pelletStreaks.ts`, `render/chips.ts`; canvas pictures `render/impactArt.ts`; `sim/combat.ts`, `sim/shotgun.ts`, `sim/rifle.ts`, `sim/beanbag.ts`, `sim/longGuns.ts`
- [ ] Shots fired brings backup and medics by itself `sim/shotsFired.ts`
- [ ] Taser: wires, shaking tense-up, usually to the ground, no jump. RUN `render/taserWires.ts`, `taserScene.ts`; `sim/tased.ts`, `sim/ragdoll/tase.ts`
- [ ] Pepper spray. SHADER `render/sprayMist.ts` · fists and shoves `sim/fists.ts` · gun grabs `sim/grab.ts` · cuffs `render/cuffKit.ts` · search `sim/search.ts`
- [ ] Spike strips `render/spikeStrip.ts`, `sim/spikes.ts` · trunk and car radio `sim/equipment.ts`, `sim/carRadio.ts`
- [ ] Extinguisher and smoke. RUN `render/smokePuffs.ts`, `render/clods.ts`; `sim/extinguisher.ts`, `sim/smoke.ts`

### Wounds and blood (unblurred unless the player turns blur on)

- [x] Wounds that tear the body. SHADER `render/gore.ts`, `render/sculpt/dots.ts`, `render/clothHoles.ts`; `render/goreStyle.ts`
- [ ] Limbs off, stumps, lumps, limbs on the ground. RUN `render/stump.ts`, `render/lumps.ts`, `render/groundLimbs.ts`; `sim/limbs.ts`
- [ ] Pools, trails, splats. RUN `render/liquid.ts`, `render/bloodSplats.ts`, `render/bloodTrail.ts`; `sim/bleed.ts`
- [ ] Officer hurt, down, bandaging, helped by a friend `sim/officerWounds.ts`, `sim/officerDown.ts`, `sim/woozy.ts`, `render/aidScene.ts`
- [ ] Settings: full, reduced, off, and blur

### Helpers and animals

- [ ] Backup officers (Unit 14) `sim/backup.ts`, `sim/crew.ts`, `sim/others.ts`
- [ ] Medics, stretcher, ambulance, and the 5% chance it blows up. RUN `render/ambulance.ts` (a canvas picture inside), `render/ambulanceShape.ts`, `render/medicKit.ts`, `render/boomFx.ts`; `sim/ems*.ts`
- [ ] Fire department, engine, hose, water that flows. RUN `render/fireDepartment.ts`, `render/fireEngine.ts`, `render/fireEngineShape.ts`, `render/fireCrewKit.ts`, `render/water/waterGrid.ts`, `render/water/waterDrops.ts`, `render/waterCuts.ts`; SHADER `render/water/waterSurface.ts`; `sim/fireCrew.ts`, `sim/hoseHold.ts`, `sim/water.ts`
- [x] Fire on anyone and anything. SHADER `render/flames.ts`; RUN `render/fireKit.ts`, `render/fireTrail.ts`, `render/fireWaysView.ts`; `sim/fires.ts`, `sim/fireLines.ts`, `sim/fireWays.ts`
- [ ] Biscuit the K9. RUN `render/dogView.ts`, `render/k9Motion.ts`, `render/dogDrool.ts`, `render/dogCarry.ts`, `render/flop.ts`, `render/flopMeets.ts`, `render/animalFloor.ts`; SHADER `render/dogFall.ts`; `sim/k9*.ts`
- [x] Raccoons. RUN `render/raccoonMesh.ts`, `render/raccoonView.ts`; SHADER `render/raccoonRig.ts`; `sim/critters.ts`
- [ ] Fleet services' drone (ammo and repairs) `render/fleetDrone.ts`, `sim/fleet.ts`

### Cars

- [x] Bodies, livery, inside, body motion, wheels. RUN `render/car.ts`, `render/carShapes.ts`, `render/carViews.ts`, `render/carInterior.ts`, `render/civilianTrim.ts`, `render/carMotion.ts`, `render/wheels.ts`, `render/carKit.ts`, `render/suvShape.ts`, `render/truckShape.ts`, `render/footwell.ts`, `render/dashStuff.ts`; canvas pictures `render/carLivery.ts`
- [ ] Dents, glass, skid marks, tyre smoke, metal on metal. RUN `render/dents.ts`, `render/carPanes.ts`, `render/skidMarks.ts`, `render/tyreSmoke.ts`, `render/ramFx.ts`; `sim/carDents.ts`, `sim/carGlass.ts`
- [ ] Driving with friends in the seats `sim/vehicle.ts`, `sim/trip.ts` · traffic keeps right `sim/traffic.ts`
- [ ] Chases, driving styles, crashes into buildings. RUN `render/crashFx.ts`, `render/crashKit.ts`; `sim/pursuit*.ts`, `sim/chase.ts`, `sim/aftermath.ts`

**The shapes of every vehicle are C#** (`Assets/Scripts/Cars/Models`, hook `elsewhere.vehicle`, `bridge/vehicles.ts`, `VehicleHost.cs`): the three
town cars, the patrol car, the SUV, the work truck, the ambulance, the fire engine and the stretcher, corner for corner the browser's.
`node tools/unity/models/compare.mjs` checks that in Unity's JavaScript engine; run it after a change to either. They are made beside the game while it
starts, and each is handed over once, in two calls. `--old-vehicles` uses the browser's. So are the patrol car's cabin and trunk, what lies about in cars and
on the dash (`Cabin.cs`): one mesh a material, 63 to draw for a patrol car where it was 123. Colours, lettering and the pictures are still the TypeScript's. What they are built from is `Assets/Scripts/Shapes` (no Unity in it, for anything that is made of shapes):
`Solid` (box, plane, cylinder, ring, ball, disc, lathe), `Outline` (an outline with holes, pushed out), `Kit` (many parts, one shape per material), `Place`
(turned and moved). Their corners come in three.js's order.

**Springs, torn bumpers, hubcaps and doors are C#** (`Assets/Scripts/Cars/Cars.cs`, `bridge/cars.ts`, `bridge/carPieces.ts`, hook `elsewhere.cars`): four springs, wheels and
shadow that stay on the road, a bumper that hangs, drags and drops off. It is fed the rules' ticks, not pictures, so co-op players see the
same. The rules still own place, speed, dents and hits. `--old-cars` gives the browser's lean back. Nothing in it is Unity's, so it runs without:
`dotnet run --project tools/unity/cars` checks it, `... town FILE` times it among the boxes of a real place, `... serve 8123` lends it to the browser for `npm run film -- patrol --js "$(cat tools/unity/cars/film.js)"`.
In Unity: `--story=tools/unity/stories/crash.js`, or `ambulance.js`, `ram.js` and `big.js` (SUV, ambulance and engine in turn) beside it. In film.js, `globalThis.VEHICLE = 'suv'` (`'ambulance'`, `'engine'`) in front.
Where the parts of each vehicle are and how big is one table, `carPieces.ts`, told to `Cars.Shape`: change a vehicle's looks, change it there. The engine's doors are painted on and stay; the truck on the rails keeps everything.

- A dent of 0.3 or more pops the cap of the wheel next to it: it rolls on its edge, wobbles and lies down.
- A hit in the side (0.35, together) breaks the front door's latch: it swings with what the car does. Hit harder or again (0.7), run past a post or crashed with it open, it tears off. A very hard hit from the front (0.7) springs one too.
- In co-op every copy works it out from the same ticks. The lowest seat says every 5 s how things hang and lie, and tells whoever joins later all of it (`share` in `bridge/cars.ts`); who lost something gets it back from whoever still has it. A copy that stood still or was put right by the server keeps its cars (`over`). `node tools/unity/cars/coop.mjs` plays three copies on the real C#, one of them stuttering, one late.
- A call from the rules' JavaScript into C# costs about 0.02 ms whatever it does, so one a picture tells how all cars sit (`Cars.Picture`): 0.02 ms for ten cars, against 0.23 with one call each. What lies loose and new rubber are only asked for when there is any.
- `... replay FILE` plays recorded calls to `hosts.cars` again: for the size of the tail kick in a real place without Unity.

**Flat tyres, kerbs and skid marks are C# too** (`Assets/Scripts/Cars/Wheels.cs`, `bridge/carWheels.ts`). Story: `wheels.js`. New next to the browser:

- A flat tyre is squashed, comes loose after 4 m, loses its three strips and is a bare, sparking rim after 26 m. The car leans on it. How far each wheel ran is among what co-op players tell each other. The sparks are the effects' (`elsewhere.bits`) and only Unity draws them.
- Each wheel climbs a kerb by itself (`kerbs()` in `render/terrain.ts`) and the bump goes into its spring. Looks only: speed and way stay the rules'.
- Every wheel that slides leaves its own mark, darker the harder it slides, in place of two fixed lines behind the rear wheels. C# says where (`Marks`), `skidMarks.ts` lays it. ChatGPT's `SmallEffects.cs` does the sums of one strip and of tyre smoke, so the two go together.
- Films need 10 pictures a second or more: a strip longer than 2.5 m between two pictures is left out, which looks like a gap.

**Broken lamps, the cracked windscreen and brake lights** (`Assets/Scripts/Cars/Lamps.cs`, `bridge/carLamps.ts`; story `lamps.js`). New next to the browser:

- A dent breaks the lamp nearest to it: dark, with teeth of glass in its edge. A patrol car's beam moves to the lamp that is left, and is out with both.
- A dent in front of 0.3 or more cracks the windscreen, further with every hit. A window shot out is still `carPanes.ts`; the cracks go with it.
- Every car that slows down harder than 2 m/s² shows brake lights, and keeps them on for six seconds at a stand. A crash does not count as braking.
- All of it follows from the dents and the ticks, so co-op players see the same and nothing is sent.

**Harder crashes** (C# only, on by default since Eric said yes to the clip on Jan 1; `--old-crashes` turns them off). A car that is run into is a rule (`Rules/Sim/Smash.cs`, `Vehicle.shunt`): it is shoved and spun by where and how heavily it was hit, takes people and the next car along, and sits there a moment. Then traffic drives back to its lane, or is towed once nobody is near. What comes off is for the eye (`Cars/Paint/LoosePanels.cs`): hood, trunk lid, light bar and the fire engine's ladders give way, flap and fly. Where such a part ends up lying can differ a little between two co-op screens; the crash itself can't. Scenes: `--call=crash:wall`, `tbone`, `row`, `ambulance` or `kinds` (`Core/StagedCrashes.cs`). Checks in `tools/unity/playcs`: `-- crash`, and `-- crash town seed=3` (somebody rams traffic for 150 s: does it get going again, and is a friend who joins in the middle of a crash in step to the end?).

**How the metal folds** (`Assets/Scripts/Cars/Folds.cs`, used by `Cars/Paint/CarDents.cs`): each kind of car has its own table of creases. Where the rules put a dent, the corners of the metal there are pushed in from where they were when the car was new, so hits add up and never drift. It is worked out off the main thread and shown four pictures after the hit; loose panels wait for it. The bumper sits deeper to match (`Cars.Sinks`).

**What flies and breaks in a crash** (`Assets/Scripts/Cars/Paint/SmashFx.cs`, hooked in by `MovingCars.smash`): sparks, flakes of its own paint and dust where a new dent comes, windows that go by how hard and where the hit was (`Breaks`; the rules' `glass` is not touched), sparks under a bent car that slides on, and steam from a radiator. All from the dents in the frame, so co-op and the film show the same. The sound is `Sfx.Smashed`: layers by speed, and a row of cars counts as one crash. Check: `tools/unity/playcs -- crash`, with `shots=` for pictures (chips, sparks, dust and steam are drawn too) and `sound=` for .wav files with how loud they are.

What slides about on a patrol car's dash is `Assets/Scripts/Cars/Dash.cs`: it goes by the ticks, so two players in one car see the same coffee slide.

Clipping seen, for the pass over everything: a front wheel dips into the grass after an ambulance crash; a car pushing on against a wall at an angle gets a corner in up to 0.35 m; a hanging bumper swings out in front while backing off; the lettering of a rear door sinks into a dent.

A fault of the shared rules, to fix after the move to C#: traffic that drives into a parked car stays stuck there for good.
Tried and taken out (3f033c42f, PR 622): a crashed car stopping right at the wall instead of a little before it. The practice driver then missed the spike strip more often (numbers in the PR).

Ambulances and fire engines crumple in `Crumple.cs`, on a thread of its own, and show it four pictures after the hit (`bridge/crumple.ts`).
It does the sums of `bend` in `client/src/render/dents.ts`: change both, then run `node tools/unity/cars/bend.mjs`, which compares them.
Ordinary cars stay with dents.ts, which is quicker for them than handing them over.

### Talking

- [ ] The whole talk system: choices, interrupting, silence, personality, moods, what was heard. RUN `sim/dialogue/`, `sim/driver/`, `sim/brain/`, `sim/civilians/`, `content/dialogue/`
- [ ] A conversation never plays by itself without the player

## 4. The town and the places

- [x] Building a level from its file. RUN `render/levelView.ts`, `render/worldDetail.ts`, `render/worldTex.ts` (canvas pictures), `render/groundKit.ts`, `render/wallShape.ts`, `render/doorOff.ts`
- [x] Buildings and shops: `render/buildingDress.ts`, `render/shopKit.ts`, `render/shopDress.ts`, `render/civicKit.ts`, `render/marketKit.ts`, `render/signKit.ts` (canvas pictures)
- [x] Streets: `render/townStreets.ts`, `render/streetKit.ts`, `render/streetBuilt.ts`, `render/edgeKit.ts`, `render/railKit.ts`, `render/yardKit.ts`, `render/workTrucks.ts`, `render/stillCars.ts`; SHADER `render/streetProps.ts`
- [ ] Seeing into windows, and rooms you walk into. SHADER `render/interiorView.ts`; RUN `render/roomDress.ts`, `render/roomKit.ts`, `render/interiorClutter.ts`, `render/homeKit.ts`, `render/houseKit.ts`
- [ ] Things that break (hydrants, fruit stands) `render/messView.ts`, `sim/mess.ts` · the dug-up street `render/roadworkView.ts`, `sim/roadwork.ts`
- [ ] People who live there, crowds that react, small jokes, secrets `sim/residents.ts`, `sim/crowd.ts`, `sim/townJokes.ts`, `sim/secrets.ts`
- [ ] Doors that stick, are kicked, are locked `sim/doors.ts`, `sim/stickyDoors.ts`

The 18 levels (`content/levels/`):

- [x] `route9` (done as the first test; check it against the browser again when section 3 is in)
- [x] `neighborhood`, the town, with its hills, routes, walks and day / dusk / night
- [x] `station-lobby` `render/stationKit.ts` (SHADER), `render/stationEast.ts`, `render/stationWest.ts`, `render/stationParts.ts`, `render/stationLot.ts`
- [x] `apartment` · `house` · `motel-room` · `donut-shop` `render/donutKit.ts`
- [x] `bank` `render/bankRoom.ts`, `render/bankKit.ts` · `courthouse` `render/courtKit.ts` · `jail` `render/jailKit.ts` · `cartel-yard`
- [x] `data-center` `render/dataCenterPlace.ts` · `plaza` `render/plazaPlace.ts`, `render/plazaKit.ts`
- [x] `church-road` `render/ticketPlace.ts` · `last-chance` `render/fuelPlace.ts` · `half-acre` `render/raccoonPlace.ts` · `cobbler-court` `render/diaperKit.ts`
- [x] `hillside` `render/hillPlace.ts`, `render/thirdTimeKit.ts`; SHADER `render/libraryPlace.ts`

## 5. The calls: 53 ordinary, 7 Real Calls

One file each: `content/incidents/<id>.json` or `content/real/<id>.json`. Tick a call when it plays from the first radio line to
the report, every ending is reachable, its `stateHash` matches, and its props, voices and sounds are there. Many files build on another one
(`base`), so do the base first; it is in brackets. What the scenes are dressed with: `render/setKit.ts`, `render/setOddball.ts`,
`render/sceneProps.ts`, `render/itemModels.ts`, `render/paperwork.ts`, plus the kit named on the line.

**A. First: the browser's demo calls and the ones other calls are built on**

- [x] `traffic-stop` Traffic stop, Route 9
- [x] `ride-along` Your first call, with Sgt. Dozer's lessons (`sim/rideAlong.ts`, `sim/tutorial.ts`)
- [x] `shoplifter` Harbor Plaza corner store
- [x] `domestic-3b` Alder Court 3B
- [x] `noise-complaint` Alder Court 3B [domestic-3b]
- [x] `case-chiefs-parking-spot` Who Stole the Chief's Parking Spot (the demo's story case)
- [x] `gas-station-armed` Armed man at the gas station (`quikFuelKit`, `robberyKit`)
- [x] `bar-fight` The Anchor (`brawlKit`, `anchorKit`)
- [x] `barricaded-man` 1180 Park Lane (`brotherKit`)
- [x] `person-in-crisis` Millbrook Park (`pondKit`, `parkKit`). Played serious: no jokes, no fires
- [x] `slumped-driver` Main St (`slumpKit`)
- [x] `welfare-check` Alder Court

**B. Town calls**

- [x] `alley-prowler` [gas-station-armed] · [x] `birch-produce` [pump-dispute] · [x] `bake-sale` [pump-dispute]
- [x] `pump-dispute` [gas-station-armed] (`pumpKit`, `pumpCallKit`) · [x] `drunk-disorderly` [bar-fight] · [x] `free-refill` [bar-fight]
- [x] `hedge-feud` [barricaded-man] · [x] `flamingo-violation` [hedge-feud] · [x] `checkout-time` [barricaded-man]
- [x] `grill-incident` [drunk-disorderly] (`trailerKit`, big heads) · [x] `spin-cycle` [pump-dispute]
- [x] `motel-noise` [noise-complaint] · [x] `room-four` [welfare-check] · [x] `gamer-welfare` [welfare-check]
- [x] `park-streaker` [person-in-crisis] · [x] `end-of-the-pier` [person-in-crisis]
- [x] `report-an-officer` [domestic-3b] · [x] `evidence-return` [shoplifter]
- [x] `stuck-at-crossing` [slumped-driver] (`railKit`) · [x] `test-drive` [traffic-stop] · [x] `unit-13` [alley-prowler]

**C. Gunfights**

- [x] `robbery-in-progress` [gas-station-armed] · [x] `donut-heist` [gas-station-armed]
- [x] `bank-heist` [gas-station-armed] (dye pack: SHADER `render/dyeSmoke.ts`) · [x] `cartel-shootout` [gas-station-armed]

**D. After a chase** (all [traffic-stop], `render/crashKit.ts`)

- [x] `aftermath-drive-through` · [x] `aftermath-flip-flops` · [x] `aftermath-gnomes` · [x] `aftermath-receipt`

**E. The case board** (story calls, opened by rank: `sim/cases.ts`)

- [x] `case-mailbox-bandit` · [x] `case-the-will` · [x] `case-influencer-hostage` · [x] `case-karaoke-night` · [x] `case-hoa-standoff`
- [x] `case-duck-pond-accords` [park-streaker] · [x] `case-pump-three` [pump-dispute] · [x] `case-captains-father` [alley-prowler]
- [x] `case-union-party` [noise-complaint] · [x] `case-last-cruller` [donut-heist] · [x] `case-do-not-disturb` [checkout-time]
- [x] `case-bake-sale-cartel` [bake-sale] · [x] `case-complaint-unit-12` [report-an-officer]

**F. Real Calls and the drone defence** (each has its own place, words and moves; random surprises are off)

- [x] `drone-shoplifters` Eyes in the Sky (section 8)
- [x] `eighty-dollar-ticket` · [x] `in-use` · [x] `professional-courtesy`
- [x] `raccoon-flood` One Third of Them · [x] `ten-dollars-of-regular` · [x] `third-time-today`
- [x] `data-center` Ninety Percent of the Water (section 8)

- [ ] Backup that walks into any call (`walk-ons`, `content/incidents/walk-ons.json`, not a call itself)

## 6. Menus and a whole shift

Every screen is REDO: today it is HTML in `packages/client/index.html`, styled by `ui/styles.css`, filled by the files below.

- [x] Loading screen `main.ts` · screens, who shows when `app.ts` (2,467 lines; also starts and ends every call)
- [ ] Title with moving bodycam pictures `ui/menu.ts`, `ui/backdrop.ts` (4 films in `public/menu`, one picture and film per call in `public/menu/calls`) · notes, beta, welcome `ui/welcome.ts`
- [ ] Pick a call, briefing card, driver picker `ui/menu.ts` · Real Calls `ui/realCalls.ts` · case board `ui/cases.ts`
- [ ] Start a shift, 15 or 30 minutes, 12 mutators `ui/daily.ts`, `sim/modifiers.ts` · Daily Shift and its share text `daily.ts`
- [x] The shift itself: starts in the station, calls only start when answered, builds to one big call. RUN `sim/shift.ts`, `sim/shiftShape.ts`, `sim/pacing.ts`, `sim/firstShift.ts`
- [x] Call report: grade, headline, Internal Affairs, cover story `ui/review.ts`, `ui/news.ts`; `sim/review.ts`, `sim/headline.ts`, `sim/ia.ts`, `sim/coverStory.ts`
- [x] Shift report: best moments, awards, tomorrow `ui/shiftReport.ts`, `ui/tomorrow.ts`, `ui/xp.ts`; `sim/awards.ts`
- [ ] Rank, locker, things to wear `ui/career.ts`, `cosmetics.ts`; `sim/career.ts`. Nothing else carries over between shifts
- [ ] Pause: go on, restart, same again, skip, quit, bug report, voice levels `ui/pause.ts`, `ui/lagPanel.ts`
- [ ] Settings (`settings.ts`): blood, blur, hints, outlines, waypoints, captions, text size, five volumes, mouse, field of view, camera shake, invert, aim hold or toggle, graphics (auto and by hand), keys, mic, shared numbers, bug clips
- [ ] Saves, with export, import and reset `saves.ts`, `ui/saveTools.ts`. REDO: the browser's storage becomes a file. **Let players bring their browser save over**
- [ ] Credits and licences `credits.ts`, `ui/credits.ts` · small pieces `ui/dom.ts`, `ui/uiScale.ts`, `ui/makeWay.ts`

## 7. Co-op and voice

- [x] Server: unchanged (`packages/server`). Unity speaks the same messages over a WebSocket
- [ ] Rooms, join code, up to 5 officers, smoothing, lag. REDO the socket, keep the sums `net/coop.ts`, `net/lag.ts`, `net/sameScene.ts`
- [ ] Coming back into your seat `net/savedSeat.ts` · same network play `net/lan.ts`
- [x] Lobby and status `ui/coopPanel.ts`, `ui/coopOnline.ts`, `ui/coopHud.ts`
- [x] Friends' voices, by distance and by radio. REDO: WebRTC `net/voice.ts`, `ui/voiceUi.ts`; RUN `net/voiceMix.ts`
- [ ] Mic mode: hold, say it, the suspect understands. REDO `mic/capture.ts`, `mic/mic.ts`, `mic/offline.ts`, `mic/listenWorker.ts`, `ui/micUi.ts`; RUN `mic/intent.ts`, `mic/conversation.ts`, `mic/store.ts` · voice commands `voiceCommands.ts`
- [x] A Unity player and a browser player in one room stay in step (a very good test while both exist)

## 8. Special modes

- [x] Free roam: no clock, stop and cuff anyone `sim/freeRoam.ts`, `sim/streetStop.ts`
- [x] Mandatory Overtime, the hidden riot (5 clicks on the title badge), solo and co-op `hordeHud.ts`, `sim/horde.ts`
- [ ] Ride-along `sim/rideAlong.ts` · spike strip practice `sim/pursuitTries.ts`
- [ ] Flying the drone, nets, bringing it back `render/fpvDrone.ts`, `render/fpvPilot.ts`, `render/netCloth.ts`, `sim/fpv*.ts`
- [x] Drone defence at the data center `render/swarmView.ts`, `sim/swarm.ts`
- [ ] Act out a scene with a friend `ui/actScene.ts`, `sim/actScene.ts`
- [ ] The demo cut `demo.ts` (three calls, one case, closing card)

## 9. Incident video and clips

- [x] The plan of the video. RUN `packages/director`
- [ ] The player: rebuilt scenes, cameras, chapters `video/player.ts`, `video/frames.ts`, `video/cutaway.ts`, `video/chestReplay.ts`, `video/dogCam.ts`, `video/fixedCams.ts`, `video/clipCards.ts`, `video/heardLines.ts`, `video/replayVoices.ts`
- [x] What is written over it. REDO (canvas) `video/overlay.ts` · buttons and timeline `ui/videoControls.ts`
- [x] Saving a clip, wide and 9:16, with sound. REDO, needs another encoder `video/clipEncoder.ts`, `video/webm.ts`, `video/export.ts`, `video/vertical.ts`, `video/clipFormat.ts`, `audio/clipTape.ts`, `ui/clipUi.ts`

## 10. Everything around it

- [x] F8 bug report with the last 10 to 20 seconds of picture `report.ts`, `bugClip.ts` · crash reports `sentry.ts`
- [ ] Anonymous play numbers (off switch in settings) `beta.ts` · questions after a shift `ui/questions.ts`
- [ ] Automatic graphics `perf.ts` · photos for tests `photo.ts` · test hook `debugApi.ts`
- [ ] Eric's hidden developer menu `ui/devTools.ts`, `ui/realSources.ts` · rate the calls `ui/rateCalls.ts`
- [ ] Community calls from a folder `ui/community.ts` · desktop app bridge `desktop.ts`
- [ ] Level editor `editor/`. Keep it in the browser; it makes the same level files
- [ ] `preview/` pages are for looking at work in progress. Leave them out

## 11. Files that touch the page directly

Found by searching every file in `packages/client/src` (without `preview/` and `editor/`) for the browser's own calls, with
comments left out. Everything not named here does not.

| What it uses                                                                      | Files                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | In Unity                                                                                                                |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| **HUD canvas**                                                                    | `hud/draw.ts` and through it all of `hud/`, `video/overlay.ts`, `video/clipCards.ts`, `video/player.ts`, `ui/career.ts`, `ui/backdrop.ts`, `ui/welcome.ts`, `app.ts`                                                                                                                                                                                                                                                                                                                                               | one stand-in for the 2D drawing calls, or redraw                                                                        |
| **Pictures painted on a canvas for the 3D world** (signs, livery, faces, screens) | `views.ts`, `render/`: `ambulance`, `bankRoom`, `car`, `carInterior`, `carLivery`, `civilianTrim`, `courtKit`, `dogView`, `faceKit`, `faceRig`, `fireEngine`, `fireWaysView`, `fleetDrone`, `gore`, `impactArt`, `interiorClutter`, `interiorView`, `materials`, `medicKit`, `plazaPlace`, `roomKit`, `signKit`, `sprayMist`, `stationKit`, `stationParts`, `taserModel`, `ticketPlace`, `worldDetail`, `worldTex` (`dataCenterPlace`, `faceDraw`, `houseKit` and `stationWest` paint on a canvas they are handed) | most are fixed: paint them once here and ship the pictures. `faceKit`, `faceRig` and `taserModel` change while you play |
| **HTML menus**                                                                    | `app.ts`, `main.ts`, `hordeHud.ts`, `raccoonHud.ts`, `demo.ts`, `daily.ts`, `desktop.ts`, `bugClip.ts`, `mic/mic.ts`, `video/export.ts`, and all of `ui/`                                                                                                                                                                                                                                                                                                                                                          | new screens                                                                                                             |
| **Web Audio**                                                                     | `audio/`: `sfx`, `samples`, `clips`, `speech`, `reverb`, `carRadio`, `pieceMusic`, `soundZones`, `toolSounds`, `clipTape`; `net/voice.ts`, `ui/voiceUi.ts`, `mic/capture.ts`                                                                                                                                                                                                                                                                                                                                       | new sound output, same calls                                                                                            |
| **Keys and mouse**                                                                | `input.ts`, `play.ts`, `app.ts`, `mic/mic.ts`, `net/voice.ts`, `video/player.ts`, `ui/`: `actScene`, `clipUi`, `coopPanel`, `daily`, `keysUi`, `menu`, `pause`, `rateCalls`, `videoControls`                                                                                                                                                                                                                                                                                                                       | new input, same `keys.ts` names                                                                                         |
| **Background workers**                                                            | `audio/lips.ts` (`lipWorker`), `mic/offline.ts` (`listenWorker`), `render/raccoonView.ts` (`raccoonWorker`), `render/sculpt/ahead.ts` (`shapeWorker`)                                                                                                                                                                                                                                                                                                                                                              | a second engine on its own thread                                                                                       |
| **Browser storage**                                                               | `saves.ts`, `settings.ts`, `beta.ts`, `hordeHud.ts`, `app.ts`, `audio/speech.ts`, `mic/mic.ts`, `net/savedSeat.ts`, `video/clipFormat.ts`, `video/heardLines.ts`, `ui/questions.ts`, `ui/rateCalls.ts`, `ui/welcome.ts`                                                                                                                                                                                                                                                                                            | a file; one small stand-in for `localStorage` covers all                                                                |
| **Network**                                                                       | `net/coop.ts` (WebSocket), `net/voice.ts` (WebRTC), `beta.ts`, `ui/coopOnline.ts`, and fetching own files in `audio/clips.ts`, `audio/samples.ts`, `render/dogView.ts`, `video/replayVoices.ts`                                                                                                                                                                                                                                                                                                                    | WebSocket and file reads                                                                                                |
| **Page address** (`?test=1` and so on)                                            | `app.ts`, `daily.ts`, `debugApi.ts`, `demo.ts`, `hordeHud.ts`, `quality.ts`, `sentry.ts`, `settings.ts`, `render/faceRig.ts`, `render/goreStyle.ts`, `ui/`: `coopOnline`, `coopPanel`, `daily`, `menu`, `saveTools`                                                                                                                                                                                                                                                                                                | a stand-in `location`                                                                                                   |
| **Microphone and speech**                                                         | `mic/capture.ts`, `voiceCommands.ts`, `net/voice.ts`, `ui/voiceUi.ts`, `ui/welcome.ts`                                                                                                                                                                                                                                                                                                                                                                                                                             | Unity's microphone                                                                                                      |
| **Video**                                                                         | `bugClip.ts`, `video/clipEncoder.ts`, `video/export.ts`, `ui/backdrop.ts`, `ui/realCalls.ts`, `ui/welcome.ts`                                                                                                                                                                                                                                                                                                                                                                                                      | a video player and an encoder                                                                                           |
| **WebGL picture passes**                                                          | `render/renderer.ts`, `render/bodycamPass.ts`, `photo.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                          | URP                                                                                                                     |

**Shader patches** (`onBeforeCompile` or `ShaderMaterial`), 25 files: `render/` `batch`, `bodyLight`, `bodycamPass`, `clothHoles`,
`dogFall`, `dyeSmoke`, `faceBend`, `faceKit`, `flames`, `gore`, `handSculpt`, `interiorView`, `libraryPlace`, `partKit`, `raccoonRig`, `sky`,
`sprayMist`, `stationKit`, `streetProps`, `sculpt/body`, `sculpt/clothDetail`, `sculpt/dots`, `sculpt/edges`, `sculpt/fabric`, `water/waterSurface`.
For the traffic stop: `bodyLight`, `faceBend`, `faceKit`, `gore`, `handSculpt`, `sprayMist` and the five in `sculpt/` first.

## 12. Voices and sounds

`node tools/unity/sounds.mjs <folder>` makes every recording the game has as Ogg Vorbis (mono, quality 5) with one `sound.json`, in
the layout `packages/unity/build/voices.mjs` writes: `{ lines: {id: [file, gain]}, sounds: {name: [files]} }`. Running it again
only makes what changed.

- It needs an ffmpeg with `libvorbis`. If yours has none, point `FFMPEG` at one that does.
- File names are the line ids (`cast/<slot>/<line>.ogg`), so an old `sound.json` never points at the wrong line.
- Everything is 33,034 files, about 900 MB: 32,885 lines and 74 named sounds. Making them took about 10 minutes on a four-core machine.
- For a quick try: `--only=bar-fight` makes the lines whose id contains that text (and all the sounds).
- Put the folder in `StreamingAssets`, not `Resources`, and load a line when it is needed (`UnityWebRequestMultimedia` with a `file://`
  address). In `Resources` the editor would import all of them and the game would carry an index of every one from the start.

**Sounds with no file.** About 40 sounds are made by code in the browser and will be silent in Unity until they are made there
too: glass, spray, the extinguisher, ambulance blowing up, fire, horns, car alarm, phone, shop bell, the taser's crackle, raccoons, drones,
steps on tile, and layers under recorded sounds (shot, punch, cuffs, doors).

Do not make them one by one. Nearly all are lists of calls to **three small functions** in `audio/sfx.ts`, so run that file as it is and give
Unity just these:

- `tone(dest, freq, dur, vol, shape = 'sine', f1, delay = 0)`: a sine, square, triangle or sawtooth sliding exponentially from `freq` to
  `f1` (if given), while its loudness slides exponentially from `vol` to 0.0005, both over `dur` seconds.
- `noiseHit(dest, dur, f0, f1, vol, filter = 'lowpass', q = 0.7, delay = 0)`: white noise at 0.9 to 1.1 speed through one filter whose
  frequency slides exponentially from `f0` to `f1` (never under 40), with the same loudness slide.
- `noiseSwell(dest, freq, filter, q, vol)`: the same noise through a still filter, its loudness following the `SWELL` curve for `SWELL_S` seconds.
- The filters are Web Audio's biquads: for `lowpass` and `highpass` the `q` is in decibels, for `bandpass` it is a plain Q.
- `out(at)` is the place in the world (none: right at the ears); `sfxBus`, `radioBus` say which part of the mix.

They run in `sfx.ts` and, through `synth`, in `raccoonSounds`, `fpvSound`, `swarmSound`, `fireSound`, `fleetSound`, `boomSound` and
`toolSounds`. What they do not cover, nearly all of it running loops: `setSqueal` (sliding tyres), `setEngine`, `setSiren` and the radio hiss (recordings exist for these three), `tripHum`, the ear ring,
`carRadio`, `pieceMusic`, `soundZones` (hums, crickets, water in town: done, `TownSounds.cs`), and the fallback scream in `tasedScream` (never heard: recordings exist).
The three reverb rooms are made from noise by the formula in `audio/reverb.ts`.

# Hands (C#)

An officer's hands on somebody being handcuffed, and that person's arms while he goes along with it or fights it. The rules still say how far it
is (`cuffProg`) and how it ends; the drawing in the browser stays as it was.

- `Assets/Scripts/Grip.cs`: the arms and hands themselves, no Unity types. `GripHost.cs`: its door (`hosts.grip`). `bridge/grip.ts`: lays it on the game's own
  bodies, moves the officer's lens in behind the man, and gives the officer's hands their pose. The places it hooks into are in `client/src/render/holds.ts`.
- `--old-hands` draws it as the browser does, to compare.
- `WorldOpts.handsOn` (off in the old game, on in the C# one): a kneeling suspect, or one with his hands up, turns his back for it (`sim/src/driver/turned.ts`). This one is a rule,
  so both players in co-op must have it on. Without it the hands still work, from the front.
- A loose body lying on its chest has its arms pulled back too. On its back only the officer's hands follow.
- Without Unity: `node tools/unity/grip/film.mjs traffic-stop --mode comply --from 69.2 --for 2.2 --time day` films it in the browser with this very C# answering
  (needs dotnet, `DOTNET=path`), `--before` leaves it off. After that build, `dotnet <temp>/grip/grip.dll check` cuffs people in every way and looks for faults,
  `... speed <asked.txt>` says what a picture costs.
- In Unity: `tools/unity/stories/cuff.js`. The `GRIP` line leaves the first 20 pictures out of its average and tells their worst apart.
- The bracelets themselves (`client/src/render/cuffKit.ts`) are drawn the same everywhere: a ring round the wrist, four links, and until the second is
  on it dangles from the first.
- **The fight over the gun** (`Assets/Scripts/Tug.cs`, same door; `bridge/tug.ts`): the gun is a weight between two pairs of hands. His fists close on it, his
  yanks and the officer's pulls throw it about, and both bodies hang on it. The rules still say who is ahead (`world.grab.bar`) and who gets it. Worked out once
  a tick from the rules' own events: `packages/unity/test/tug.test.ts`. A taser is fought over the same way. In Unity: `tools/unity/stories/tug.js` with
  `{what:'gun'}` or `'taser'`; the `TUG` part of the `GRIP` line says what it cost.
- **Pulling somebody out of a brawl** (`Assets/Scripts/Haul.cs`, same door; `bridge/haul.ts`): the officer's hands close on his arm and the two of them haul on it:
  he throws himself back at the fight every second or so, the officer hauls him off again. For everybody the call lets you pull (`crew.pull`), in the player's own
  view and in the partner's. The rules still say who has whom and where they go (`world.pull`). They put him up to 2.4 m off while an arm is 0.4 m, so a hand is on him
  only within 1.2 m: an officer who stands still loses his grip half way, one who goes along keeps it. A chair or a cone in his near hand: he is taken above the elbow.
  A drawn gun leaves only the left hand. Checks: `packages/unity/test/haul.test.ts`, `grip.dll check`. Film: `tools/unity/grip/film.mjs bar-fight --partner --js
  "$(cat tools/unity/grip/scenes/pull.js)" --from 2.2 --for 3`. The `HAUL` part of the `GRIP` line says what it cost.
- Things people only hold (phones, bottles, knives, long guns) stay in TypeScript: `grips.ts` already closes jointed fingers round each of them.
- For the clipping pass over everything: the list at the end of "Weight" below.

# Weight (C#)

Somebody shoved, punched, shot and still standing, stopping dead, limping or getting up. The rules move a person who is shoved a metre in one
tick; the browser draws him there at once. Here his body has to get there: the feet stagger after it, the trunk, head and arms go their own way.

- `Assets/Scripts/Balance.cs`: the sums, no Unity types, on a fixed step of the call's clock. `BalanceHost.cs`: its door (`hosts.balance`).
  `bridge/balance.ts`: feeds it. The places it hooks into are in `client/src/render/moves.ts`.
- For the eye only: nothing here is read by the rules or sent to the other player. He is drawn up to about a metre from where the rules have him, and is
  back there after about two seconds. A shot fired in that moment goes by the rules' spot, as ever; that lies in the same direction for whoever shoved him.
- Everybody is worked out once a tick from the call's film (`world.frames`), and a picture shows what is between two ticks. Shoves and punches come from
  the rules' own events. So both players see the same stagger at any picture speed: `packages/unity/test/balance.test.ts`. (The film carries a shove
  out at 7 m/s, `sim/src/shown.ts`: whoever looks for a sudden jump finds none. That is why people slid instead of staggering in the first build.)
- Running: he leans into a bend and into getting going; whoever turns right back or stops dead skids on for a step (up to about half a metre), sits back
  into it with his arms out and comes after. He stops at walls (`clear` in `bridge/balance.ts`). Only somebody turning hard at a run, within 35 m
  of an officer, is worked out. On top of `Stride.cs`, which plants the feet. Film: `grip/film.mjs traffic-stop --view side --js` with `scenes/run.js`.
- Ducking (`Startle`): a shot, a kicked or slammed door, a crash or the ambulance going up makes everybody in earshot duck away from it, whoever they are; officers
  and the dog handler less. Nearer is sooner and deeper, and a second bang soon after moves them less. It lies on top of the rules' own reactions
  (`sim/src/jolts.ts`), which play the same whatever the direction and leave some people out. Not in the horde. In Unity: `stories/tug.js` with `{what:'bang'}`.
- Whoever only stands or strolls is not worked out at all; he wakes when hit, limping, reeling, turning or changing speed at once.
- `--old-walk` draws it as the browser does, to compare; `--old-run` only the running. `--old-pull` shows the brawl pull as before. The `BALANCE` line in the log says what it cost.
- Not in here: falls and loose bodies (`Limp.cs`), tasers, animals.
- Without Unity: `tools/unity/grip/film.mjs`, as above; `grip.dll check` also throws people about in every way and looks for faults,
  `grip.dll trace <asked.txt>` writes down what went in and came out.
- In Unity: `tools/unity/stories/weight.js` with `{what:'shove'}`, `'punch'`, `'limp'` or `'rise'`.

Left for the one clipping pass over everything (Eric, Dec 28: build the rest of the C# first): his head and near hand fill the lens for a moment
when he fights the cuffs on the ground; his own two hands overlap there; his cuffed hands pass through each other behind his back; the right
sleeve is a big plain shape at the side for a moment while he kneels; the glove goes a little through his palm;
his right hand goes through the open patrol car door when he is shoved beside it (before this too); in the fight over the gun his nose fills the lens for a moment as he grabs it, and his left forearm
lies across his chin.

**New memory (Jan 2).** `ALONE=waste node tools/unity/playcs/whole.mjs` plays three big calls with the bot, paints their display as the game does and limits the new memory of a
picture (`tools/unity/playcs/Painted.cs`). GitHub runs it with every change to the Unity scripts (`unity-waste.yml`). `ALONE=speed` tells the painter's time as well.
