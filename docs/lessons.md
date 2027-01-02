# Hard-won lessons

Short rules that each came from a real mistake. Read before you start. Add a line when something
costs you time, in the form "do this, because that happened".

## Now

As of Dec 26, 2026. Eric's rules are in `AGENTS.md`.

- **Rough free roam** (Eric's yes, Dec 26): no clock, sign off any time, stop and cuff anyone, more people out, one ignored
  call that visibly goes wrong. The 15 minute shift stays in the menu. Eric plays it before anything is built on top.
- **Calls for 3 to 4 officers:** the bar fight and all the Real Calls are done. Next are the older calls, a few at a time (the list is in
  `callsForACrew.test.ts`). New calls follow "The rules for every new call" in `docs/scenes.md`.
- The finish line has not moved: a new friend plays 3 shifts without help, laughs every shift and wants to play tomorrow.

## Unity (`packages/unity`)

- Run Unity with its licence helper reachable: inside a sandbox it hangs for ten minutes without a clear error ("Licensing initialization failed" in the log).
- If a plugin misses a library, Unity still compiles, then says "executeMethod class could not be found". Look for "will not be loaded" in the log. ClearScript needs `System.Runtime.CompilerServices.Unsafe` beside it.
- How many dots make one step of the page is not dots per inch / 96 on a Mac: it is 2 there on every sharp screen (`PageWindow.Dots`). At 2.75 Eric's menus were over a third too large and cut off. Whatever is added to the title screen has to fit it: `ALONE=ratio`.
- Unity remembers the last window, and that wins over `PlayerSettings.fullScreenMode`. The game asks for the whole screen itself as it starts (`WindowUnity.cs`).
- On a Mac `Mouse.delta` is a quarter of the way in points, on purpose (Unity's issue UUM-148888), so the view turned about eleven times less than in the browser game. All mouse ways go through `PageWindow.Came`.
- Quick pictures do not mean a quick menu: our C# took under 0.1 ms, yet a highlight came a second late because the painter's own thread repainted the whole sheet at 3024x1718. Time that thread too (`MenuSheet.Took`, `ALONE=menu`).
- A soft shadow goes under the shape as a blurred shape (`Painter.Shadow`), not as a drop shadow on a finished picture: that took almost a second for one menu page.
- A see-through shader cannot read `_CameraDepthTexture` here: URP copies it only after everything see-through is drawn, and the lens's ink needs it that way. Hand over what the shader has to know instead (`Cloud.shader`: how far in front of its wall a puff is).
- What the town draws is not always known to the rules: the park's slide was a picture with one solid pole, and people walked through it. Anything to walk round needs a place in `Gather.cs` (`LANDMARKS`, `WIDE`).
- Something thrown against a box that stands on the floor can dip under the floor in the same step, miss the box's side and end up inside it. Push it out again after every correction (`Flecks.Free`).
- A preview without Unity that only blends colours hid what the real shader did (pepper spray came out as a copper pipe). `tools/unity/playcs/march.mjs` now paints wet things with the lines of `Cloud.shader` itself: do the same for other shaders before sending a film to the Mac.

## Testing

- The game server checks every input against `WireInputSchema` and silently drops what does not fit. A new kind of pick or key needs a test through that check: the pretend co-op in `qa/coopNew.ts` skips it.
- A client that steps the co-op world ahead of the server (`predictOfficer`) works on copies only: a jump guessed on the real world used the key press up.
- `captureFeedback` gives an id at once, also for an upload Sentry refused. Wait for its answer before saying "Sent" (`sentry.ts`).

- Browser tests used to reuse a game server that was already running and so tested old code. They
  now start their own. Only set `PW_REUSE=1` when you started the server yourself a moment ago.
- The cloud browser draws by software, runs about 8 times slower than a real computer and can run
  out of memory on long sessions. GitHub runs the browser tests instead.
- The full set takes 8 minutes or more on one cloud machine and longer when agents share it. GitHub runs it in
  eight parts in about 4 minutes, so run matching files while you work and leave the full set to GitHub.
- `npm run test:changed` picks nearly every test, because the rules code is all connected. It saves nothing
  for a change in `packages/sim/src`; name the test files you want instead.
- Browser tests can be flaky in the cloud: retry a failed one once before you believe a failure.
- The chaos bot (`npm run chaos`) lists calls that never end as warnings. Random input cannot
  always finish a call, so a warning is not a bug by itself. The same call twice is worth a look.
- `packages/sim/qa/ends.ts` has the new-player bot finish every call, because a call that could never end (an untreated
  overdose who died at the wheel) sat among the chaos bot's warnings for weeks and trapped whole shifts.
- A test that runs out of time can be a slow game, not a tight limit. Five did after every building became enterable:
  each sight line tested every wall in town and took half of every tick. Profile before raising the limit. Anything that
  casts rays goes through `packages/sim/src/colliderGrid.ts`.

- A talk score from a bot that never waits measures the bot. The Dec 14 dialogue audit ("answers 8 seconds late, radio over
  talk 68 times") came from a bot pressing a line every 3.5 seconds and counting its own presses; a bot that waits for quiet
  scores 0 late and 1 or 2 radio overlaps a call. Before planning a rebuild from a number, change the bot and see if it moves.
- Check-in follow-ups (`continuations.json`) find their remark by its exact words in `personalities.json` `unasked`. Reword
  one and the follow-up is orphaned; `checkins.test.ts` catches it.
- `npm run qa` (about a minute, no browser) plays patrol, a horde round, stops and the rest. It is
  required before every merge. Most of the small bugs friends find (a stop that takes over an
  unanswered call, traffic on the wrong side, shot rioters that never fall) are plain sim mistakes that
  a minute of simulated play catches. Add a check to `packages/sim/qa/` with every fix.
- The unit tests for one system can all pass while the whole game is wrong, because each test builds
  the world it wants. The horde test used to force "shot" fighters down by hand, so it never noticed
  that real bullets left them standing. Test through the real path (real shots, real answers).
- **A film shows another call than a check does** (Dec 27) unless it has the same player and twists: `--style chaos --twists random --mode random`. And `player()` in `tools/motion/players.ts` steps the world itself: do not `step` again.

## Building

- Game rules live in `packages/sim` only. If you fix a rule, check whether solo play and co-op each
  have their own copy of that code, and fix both. AI coders often patch one twin and miss the other.
- Give the coder a working example to copy (an existing call, car or NPC) when asking for a new one.
- Keep plans short (5 steps or fewer per PR). Big plans sprawl and burn usage.
- Use few AI agents and run them one at a time; each one spends the same usage pool. For a small
  fix, one session doing the work itself is cheaper than a planner plus a builder.
- Claude cannot hear. For anything about sound, list what should be heard and ask Eric to listen.
- three.js never frees shapes and pictures by itself. When you remove something from the scene for
  good, release its geometry, material and textures. The developer menu's "Memory check" line shows
  the counts; they should stop growing after the first couple of calls.

- Patrol walkers never remembered anything: `feedBrains` only ran for call worlds, because the patrol step returns early. Anything
  that needs a patrol-world person to "have seen" something must be fed in that early-return block (world.ts), and a test must fire
  a real shot and read the walker's memory, not push a memory in by hand.
- Walkers are part of the car test's hash (cars brake for them). When walkers start doing new things, `brain.qa.test.ts` car hashes
  change; check that its `calls` and `rng` still match before re-recording them.
- Glass that writes depth wipes the eyes and mouth off whoever is behind it, because a face is a see-through picture too. New glass gets
  `depthWrite: false`. Anybody staged in a car goes through `fitRoof`, never lifted by hand: seats change, and heads end up in the roof (Dec 26).
- **A new field on somebody in the frame must also go through `client/src/video/frames.ts`** (Dec 26): it rebuilds every person between two ticks, field by
  field. Handcuffs were in the recording, right in the preview page, and on nobody in the game.
- Two kinds of people do not bump into each other by themselves: officers, walkers, bystanders and suspects each have their own collide step in
  `sim/src/player.ts` and `crowd.ts`. Whoever is led in cuffs needs doors and bystanders too (`streetStop.ts`).
- Whoever is moved or turned by a rule in one tick (`m.yaw = ...`) is seen to do it over a moment: `easeShown` in
  `packages/sim/src/shown.ts` paces the recording, not the rules. A new kind of person who is drawn has to be added there.
  The same goes for an arm that changes hands (a bag, a door, a stride): `noPop.ts` takes the jump out.
- Two rotations that look alike can be turned half way round about the bone. Blending between them swings the forearm
  through the air: ease the turn first (`createTwistEase`).

## Voices and hosting

- Voices are recorded on Eric's Windows PC with Voice Studio (`docs/windows-voices.md`), only with his yes; don't try to
  generate them in the cloud.
- The online game deploys from the game branch by itself. A merge is a release to friends.
- NPC life part 2: friends who walk together are formed when a chat ends (not by a separate roll), because a pairing check that
  runs before the chat check steals every chat. The part-1 chat tests switch pairing off (`pairCool = 1e9`) so they stay about lone walkers.
- Suspect dynamics (Dec 19): angry suspects climb a ladder (square up, pace, step, circle, feint, then charge) and pepper spray, a
  taser (wires can be torn out) and a non-lethal shot all make him struggle first (`driver/fight.ts`). A test that
  needs him on the ground NOW (tased, shot down, sprayed to his knees) must allow for that: use `taseHim` from `test/helpers.ts`, run
  until `down`/`kneeling`, or clear `w.driver.fight`. A check on the "drops at once" kind is a bug in the check, not the sim.
- One person, one sex (Dec 21): everyone has their own recorded voice, so a new bystander or walk-on needs a `sex` in the content. A rolled one
  gave 21 of 155 people a voice that did not fit their body, because the voice sheet read the raw files and guessed "either".
- VoxCPM2 voice directions (Dec 21): keep them to one short sentence (sex, age, texture, manner). A pasted bio, a random age or a
  complaint such as "too robot" goes in as words to act out, and 36 of the first 150 voices came back robotic. Translate notes.
- A situation inherits its base call's text (Dec 21): a woman built on a man's call kept "Sir" and "detain him". Shared lines about a
  suspect go through `aboutPerson`; `pronouns.test.ts` reads the assembled calls.
- Two sessions got the same message and both built the studio's "pick 1 of 3" (Dec 21). Before building on a request that also reached the
  PC session, agree which one builds it.
- A scene that waits for a quiet moment has to hold the suspect from the moment it is due (Dec 22): otherwise the suspect attacks
  while the scene waits, and it never starts. `sceneHeld` is true from then on.
- Measuring a real video (Dec 22): a pitch tool follows a siren as happily as a voice, and a sound tool calls wind a sailboat. `tools/measure`
  now gives no pitch when something else has one, and a named sound counts only once it is checked. Look at a spectrogram first.
- A real call (Dec 23): a line's voice slot uses the call's id (`real-eighty-dollar-ticket`), not its file name. A recording list made from the
  file name would have made 302 clips that nobody ever speaks.
- Look at a new call's pictures on more than one run (Dec 23): some seeds gave the driver a cap that sank into the hairdo, all but the brim.
  A look that a call pins still has its hat rolled, unless the call names the hairdo.
- See-through ground patches get no shadow from `Batch` (Dec 23), so people on them seem to float: set `receiveShadow` on flat ground pieces.
- A call's conversation loading is not the same as it finishing. In two of the 22 oddball calls (Dec 23) the man told to come
  out was boxed in by his own kitchen table, and the talk went on as if he had. `packages/sim/qa/oddball.ts` walks up, opens doors and talks to the
  end; add a new conversation to its list. Start people where `findPath` finds a way out.
- Letters on a see-through sheet need `MeshLambertMaterial`: by day `dayLook.ts` turns every `MeshBasicMaterial` with a
  picture into a solid sign board, and the paper goes black.
- Test a tool that commits on a PC with no git name (Dec 23): Eric's PC never had one, so Send did 7 minutes of work and then failed at the
  commit, with 18,000 files left unsaved on the game branch. Every machine we test on has a name set, so nobody saw it.
- Turning a shout up hardly makes it louder (Dec 23): the soft clip and compressor in `sfx.ts` leave only 3.6 dB of a tripled gain. To
  make a fight stand out, play the talk lower (`"talk": 0.5` on the scene). Measure after the chain, not before it.
- Measure a threshold on the real voices before it may refuse anything (Dec 23): the studio would not choose a man's voice above 195 Hz, but
  two thirds of the men in the game sit above that, the officer included. Dale got nine tries and no voice. Pitch now ranks the tries only.
- Style words do not make a cloned voice shout (Dec 23): VoxCPM copies how the reference clip sounds. For a shout, use a clip of the same person
  already shouting as the reference (`tools/voice-studio/takes.py`, which also makes several takes of a line: `<key>-t2`, `-t3`). A hum in the voice clip is copied too, and the
  model then hangs on it for seconds and adds a stray syllable: 103 of one driver's 282 clips had that. Take the hum out of the clip first
  (`clean` in the list); `shape` in `engine.py` now refuses takes with holes or that start or stop mid-sound, which the word check can't hear.
  Compare lengths after a redo too: a two word line came back with four seconds of breathing behind it and stalled its scene.
- A passing sound check can be luck (Dec 23): the dialogue score passed on two hand-picked seeds while a typical stop had dispatch talking over
  people three times. New line lengths moved the timing and it failed. When a seeded check fails after a change of length, look at 20 seeds first.
- Anything stuck on a head has to bend with it (Dec 23): faces are rubber now (`faceRig.ts`), so hats, glasses, beards and wounds hang from the
  neck pivot and are picked up by themselves. Work out a spot on the head with `HumanView.bent`, not from the pivot alone. Look at every mood, hat
  and wound at `/faces.html?show=moods|wear|hurt|shot|guns|kinds|crowd` (add `&faces=old` for the flat faces).
- The officer's own hands (Dec 23): moves are keys in `gestureKeys.ts`, smoothed by a spring in `handMath.ts` and drawn by one bending hand
  and arm a side (`handRig.ts`). Look at them all at `/hands.html?play`, or in a call with `/talk.html` and `handAt('wag', 0.5)`. Write a
  hand's turn as quaternions along the short way round: blending two directions flipped the hand over in one frame, which only a test saw.
- A thing worked out from last picture's matrices goes with last picture's time step (Dec 23): the heads' wobble divided the old position by the new
  `dt`, and a steady run shook whenever a picture came late. Film faces changing with `/faces.html?show=film`, not just holding still.
- A spring that smooths drawn bodies also eats the acting (Dec 23): nods and hands landed an eighth of a second or more after the word, whatever the
  keys said. Judge a gesture on what is drawn (`life.ts`), not on its keys: the spring now aims ahead along the way a joint is going.
- Before calling a red browser check "old noise", read its error in the GitHub e2e log and play that one thing on the live build (Dec 23): of the
  checks red since Dec 21, five were only out of date (a tap of T now asks the first question, not "hands"; a case has five endings) and the "scene
  grows over ten calls" one counted before the town was drawn again. Checks nobody trusts hide the real break.
- A sculpted body costs a second or more to build, so never sculpt it while somebody plays (Dec 23): `tools/k9/bake.mjs` bakes the K9 into one file.
  Judge his moves with numbers (`packages/client/test/k9Dog.test.ts`): how fast a planted paw slides, not how a still looks.
- Anything merged by material alone is one mesh the size of the town, so it is drawn whichever way you look (Dec 23): shelf goods, cushions and
  240 unused blood splashes made up half of every view on Low. Cut merged piles with `tiles()` in `batch.ts`, keep an instanced mesh's `count` at what
  is in use, and give small rounded boxes to `Batch`, which draws them square past 44 m. `npx playwright test townBudget` shows the numbers.
- Blender props come in three to eight colours, and each colour is a draw (Dec 26: 90 new ones made Main Street 17% dearer). Whatever never moves goes
  through `glueProps`, small things on the ground through `glueLitter`, and the furniture of a building in the town goes in `ROOMS` so that nobody pays
  for it from down the road (all in `render/streetProps.ts`). A merged glow has to follow `emissiveIntensity`, or daylight can't switch it off.
- A browser test that waits a number of milliseconds is a coin toss on a slow machine (Dec 25): one picture can take seconds there, so nothing had been
  drawn yet, or a note that is up for five seconds had already gone. Wait for pictures (`drawnFrames` in `e2e/fixtures.ts`), run the game's own clock
  with `advance`, and write down what appears instead of looking for it later. Use a 320 x 180 window when only numbers matter.
- `gl.compile` does not build the shaders for shadows (Dec 25): the first person to walk into a lamp's light made the game stutter. `warmShadows` in
  `renderer.ts` draws a speck under the ground once per new place. A material made without `toon()` or `std()` is its own shader and stutters the same way.
- What a test compares between two players has to come from the sim (Dec 23): the co-op check failed half the time because a radio line that waited for
  this computer's own sound to finish was left out of `lines()`. Both games agreed all along.
- Say a suspect's label through `calledInText` (Dec 23): lowercasing it gave "the mr. rudd falls to the ground" in the video and "the dale" on the review.
- A script that lets a player do something must have a way on when that player goes down or drops out half way (Dec 23): the truck in the gas
  station fire stopped in the flames and the tailgate opened in empty air. `packages/sim/qa/coopNew.ts` plays two players against copies rebuilt from
  snapshots and compares every field; add a new call to its list.
- Loudness is judged at the end of the whole chain, not on the file (Dec 23): each voice was evened out only against itself, so civilians came out 14 to
  20 dB under the officer, and placing a voice in the world costs it about 4 dB more in Chrome (both ears
  together; it was first taken for 7 to 9 dB, which left people 2 to 3 dB over the officer). `npm run line-lengths` now brings every voice to
  one absolute level and `PLACED_MAKE_UP` gives back what the placing takes. A new recording run needs that command.
- A queue that lets people talk over the radio has to say the radio line again (Dec 23): the sim times both lanes apart, the speaker has one voice, and
  most dispatch lines on ordinary calls were cut off before 60% was heard. A sound made of short puffs on a beat chuffs: overlap them (`noiseSwell`).
- The raccoons (Dec 23): grown as soft shapes (`raccoonMesh.ts`), moved by `raccoonRig.ts`, placed by `raccoonView.ts`; look at `/raccoons.html?show=crowd|dead`.
  The rules say where they are ten times a second. Easing towards the last spot made their speed pulse and drew them 29 cm behind the bullet;
  carrying on the way they were going, on a spring, fixed both. A new move starts from where the body is and how fast it is going, never a cross-fade.
- A follow-up scene belongs to somebody too. If it is `with` a bystander and the player shoots them, it never
  starts and the call sticks. Give it `anyway: true`, and test each call with every helper dead or gone.
- A serious call still gets the review's stock jokes unless it has its own `serious` words. Read the whole
  review of a death before showing anyone.
- Feet slid because the legs were swung on a clock while the body moved at its own speed (Dec 23): 569 m of sliding in 365 m walked over 60 calls. Now the
  rules count steps by the ground covered (`sim/src/gait.ts`) and the picture nails each foot where it lands and bends the leg to it
  (`client/src/render/steps.ts`). Anything new that moves a person must move `stride` along; `walkedThisTick` misses people in a shootout. A pose
  only sets how low the hips are and where the legs rest: don't swing legs in a pose.
- **A small bounce can shake something else that swings.** The new steps moved the body 3 to 5 cm, in time with the soft head's own
  wobble (`createSlosh`), which made it several times bigger. After changing how a body moves, measure the head too, not only the part you changed.
- The hill call's yard turned black for single frames (Dec 23): one huge ground square lay a centimetre under the leaves. Under anything
  thin, lay big ground lower and cut it into smaller squares, and look at every frame of a clip, not at every tenth.
- **A suspect needs a way to run that exists on this map.** Eleven town calls named no place to run to, so he was moved on to an old road up to
  74 m away in one tick, and behind a shut door he jogged on the spot for ever (Dec 23). `sim/src/driver/runOff.ts` picks the spot, `burstDoors`
  opens the door, and `qa/runOff.qa.test.ts` runs every call: nobody moves more than 1.2 m in a tick and everybody gets away.
- `npm run line-lengths` puts every take of every voice at one absolute level. Evening voices out only among themselves left civilians 14 dB under the
  drivers.
- **The last limiter hides what you set before it.** Talk was already pushed into it, so a shout at 1.9 times the level came out only 2.5 dB louder than
  talk (Dec 23). Measure loudness after the whole sound chain, not in the table. Talk now leaves room above it (`TALK` in `audio/voiceTone.ts`).
- **Moving someone through an opening: check his limbs against the wall, not the picture from the front.** People are short (hips at 0.5 m), so Owen went
  through the wall under a 0.62 m sill and nobody saw it round the corner (Dec 23). `thirdTime.test.ts` ("out of the window") measures every limb; copy it.
- The fire department (Dec 23): `sim/src/fires.ts` says what is alight, `fireCrew.ts` is the twelve of them, `render/fireDepartment.ts` draws it; look
  at `/fire.html?cause=car&day=1` (`&lineup=1` for the crew). A call that lights its own petrol (`groundFire`) must not also catch from the officer's
  taser: that sent the engine early and it boxed in the truck in the gas station call. Serious calls get no fire crew.
- Water to reuse (a creek, a burst pipe): `render/water/waterGrid.ts`. `place` it, `add` water, `update` it; it runs downhill, stops at walls and
  keeps its volume. It is for looking at only: never let a rule read it, or co-op players drift apart.
- One look for every liquid (Eric, Dec 23): `render/liquid.ts`. Blood set it (solid deep colour, round lumpy edge, no foam or white rim); water is the
  same recipe in blue. A new liquid is a new colour there, not a new material.
- See-through smoke lets the ink outlines of everything behind it show. Puffs are solid lumpy clouds that shrink away (`render/smokePuffs.ts`), and the
  haze between them is laid on in the bodycam pass after the outlines (`smoke()` in `bodycamPass.ts`). `smokeReach` in `sim/src/fires.ts` is how far it
  goes, for the picture and for who coughs (`sim/src/smoke.ts`).
- **A paused picture must blend to one fixed moment.** The loop kept moving the blend between two ticks while no tick came, so everybody shook on the
  pause screen (Dec 23). `loop.ts` holds the blend while the game is held.
- A thing in a hand has an entry in `render/grips.ts`: where on it the hand goes and how thick it is there. The fingers close until they touch it.
  Two earlier tries passed their test and still "didn't look like they are holding things": look close up from five sides,
  `/stage.html?show=grip&only=nozzle,cup&arms=free` (`&sex=f` for a woman), and check finger and thumb, not only the distance to the fist.
- Stills hide what goes wrong between two poses: a phone coming down from the ear went round behind the head for a second.
  Film taking, using and putting away a thing: `/stage.html?show=handling`, then `frameAt(0 to 10)`.
- A jump in time inside a call says when and where it goes (`later` on the `cam` step). Without it the player reads "Camera switched off by the officer".
- Two slabs of a car that share a face flicker into a broken black line, because the outline is drawn from depth. Let one overlap the other clearly.
- The taser follows one rule for everybody (Eric, Dec 23): lock standing and shaking, over, shake on the ground, go slack, and never a jump.
  How the fall LOOKS is dealt from a shuffled deck of seven ("dont make every taser fall the same"): `sim/src/ragdoll/tase.ts`. Everyone is a real
  ragdoll; a new kind of person who can be tased goes through `dropPerson` (`bodies.ts`), never a pose of their own. A twitch must push the body as much
  one way as the other (`convulse`): the old one kicked the limbs upwards 30 times a second and threw every tased man up to a metre into the air.
- A stiff ragdoll held only by distances folds at the knees when it tips sideways. Hold its whole shape instead (`holdShape` in `ragdoll/solver.ts`).
- Any steady one-way hold inside a lying ragdoll makes it creep along the floor for good. A new way of falling found it: 7% of cuffed men slid away
  forever, face down with their hands under them. Test cuffs over a hundred seeds, not six, whenever a fall changes.
- The fire fights back (Eric, Dec 23: "they usually win but sometimes comically loose very rarely"). `creep` in `sim/src/fires.ts` lights things nearby and
  what was put out; `BEATEN_S`, `LOSE` and `punch` in `sim/src/fireCrew.ts` decide who wins (about 1 in 25 lost). See a loss: `/fire.html?lose=1&t=48`.
  Several fires share one cloud of smoke (`share`), or it hides the whole fight. Every flame in the game is `render/flames.ts`.
- Fire has to make sense (Eric, Dec 23). What burns is one list, `sim/src/fuel.ts`; add a new kind of thing there or no fire will ever go to it. A
  gap is crossed by a line of flame (`sim/src/fireLines.ts`), and one of those makes a run at the engine each visit. Water cuts flames, smoke and
  haze along the jets (`client/src/render/waterCuts.ts`). The crew's `wayTo` falls back to a straight line through walls when there is no way: use
  `route` in `fireCrew.ts`. They bunched up for ever at a locked door until `burstDoors`. `qa/fireAnywhere.qa.test.ts` walks them round every map.
- Better writing took the player's part away: the rewritten calls (Dec 22) had the officer say nearly everything by himself, with the first
  choice after half a minute or more, and Eric stopped playing them ("it just plays without me"). Count the choices when you rewrite a talk,
  not only how it reads: `packages/sim/qa/choices.qa.test.ts`.
- **Hills in town are `hills` in the level file, and streets stay flat** (Dec 23): cars, aim and call spots assume flat
  streets, so the town only has smooth humps on spare grass (`hills` in `neighborhood.json`) and drawn-only hills past
  the edge (`edges` of kind `hills`). `packages/sim/qa/hills.qa.test.ts` fails if one grows under a road, building or any
  call's things. Anything new drawn on the ground adds `groundY(x, z)`; anything new in the sim uses `heightAt`.
- Cars and people (Eric, Dec 23: "ragdoll from a car hit, stumble from a car tap"): `sim/src/carHit.ts`, with the speeds in `CAR_HIT`. `onFoot` lists every
  kind of person who can be hit: a new kind of person goes in there, and in `personAt` in `bodies.ts`. `reel()` makes anybody stumble without falling, so
  use it for shoves too. Film it at `/carhit.html?who=medic&speed=9` (2 is a tap, `&own=1` with `who=officer` is their own bodycam).
- Everybody who went limp from standing hopped a foot into the air first: a pose has its soles on the road, a limp body's joints are balls that
  reach under it, and pushing them out in one substep threw the whole body up. `standOn` in `sim/src/ragdoll/solver.ts` sets a new body down first.
  Look at the feet in the first ten frames of any fall.
- "They're levitating" (Eric, Dec 23): a body thrown at the car's own speed floats along in front of it, and a film from the side hides that. Give the
  body its own fall and let the car's real shape (`sim/src/ragdoll/carSolid.ts`, the outline it is drawn with) do the throwing. Measure it: count the
  ticks when nothing touches them and they are not falling (`carHit.test.ts`). A new kind of car needs its outline there.
- A preview server that was running during a big merge can keep serving the old rules. Restart it before you believe what a film shows.
- A system built for the suspect only (Dec 23): suspects fell limp while bystanders, medics and firefighters dropped into one stiff pose, because each
  kind of person had its own copy of being hit. Everyone who is not a suspect now falls through `sim/src/bodies.ts`: a new kind of person needs a case
  in `personAt` there and a row in `packages/sim/qa/everyone.qa.test.ts`, which uses every tool on every kind of person.
- Film from a second copy of the code (`git worktree`): the dev server reloads the page when a file changes, and the film is lost.
- Animals are shot part by part like people (Dec 23): shapes in `sim/src/animalShape.ts`, falls in `client/src/render/flop.ts` (a loose body, for looking
  at only: never let a rule read it), the dog's rules in `sim/src/k9Hurt.ts`. A new animal is a new shape plus a new `flop` skeleton. The legs are real
  gaps now, so a test bot must aim at the body (about 0.24 of its size up), not at the ankles.
- Never run `npm ci` while a check is running: the check reads half a `node_modules` and prints a thousand errors that are not there. And give a raccoon
  skin in a test a coarse grid (3.2, not 0.05), or it eats a core for minutes.
- The scenes behind the main menu are films (`client/public/menu/*.webm`), not live worlds: staged in `client/src/preview/menuFilm.ts`, filmed
  with `tools/film-menu.mjs`, listed in `ui/backdrop.ts`. If a character shown there changes looks, film it again. The films stay off under
  `?test=1` (add `&film=1`), because software drawing in the cloud is slow enough already. They are loony moments made up for the menu: don't
  show the game's best surprises there (Eric, Dec 23).
- Fleet services' drone (Dec 23): `sim/src/fleet.ts` brings ammo and fixes the cruiser, on patrol and on a call; `/fleet.html?do=repair&wear=0.9&eye=1`
  films it. A path check says yes to the empty nothing outside a building's walls (the apartment has no outdoors), so its first crate landed behind
  a wall. Put things down in a named room or by a level's own exit point, and test it on every place.
- A feature built on `Driver` reaches only suspects. Faces and gestures skipped medics, firefighters, the K9 handler and passers-by for that reason
  (Eric, Dec 23). Make new person features work through `actorOf` (`sim/src/stage.ts`), which finds anybody, and test one of each kind.
- Two things that move together need a check that they do not share the same space. The ambulance crew walked inside their own stretcher for
  seconds and nobody saw it until Eric asked "why is the medic in the bed" (Dec 23). Look at a picture from the side, not only the front.
- **Something on wheels swings before it goes.** The medic pushing the stretcher walked sideways while it turned, and swept it through his partner. `animate` in `sim/src/emsCrew.ts` now turns first, and whoever pushes waits for anyone in the way. And `clearOfPeople` only sees people on their feet: use `clearOfBodies` too, or a car drives off over whoever is lying there.
- The bank heist (Dec 23): `packages/client/bank.html?route=fight|text|keys|flee` plays it by itself for filming. Hats sunk into heads, hair through
  hats, painted-over windows and boxes in front of the door passed every test and only showed on film: film a new place early. A place that always
  stands in town (`content/levels/bank.json`) also moves the lists in `patrolMap` and `stage` tests, so run the whole set once before the pull request.
- `npm run voices` with all its bots takes over half an hour on four cores. For one new call, `VOICES_NO_BOT=1` lists its lines in 90 seconds;
  add only the new ones to the committed list, because that mode leaves out what only the bots hear.
- When several choices lead back to the same next line, read that line after each of them: about 70 answers fitted only the question the officer
  used to ask by himself (Dec 23). Give a choice its own answer, or skip the line that no longer fits. After rewriting a talk, run
  `EVERY_CHOICE=all npx vitest run -c vitest.qa.config.ts everyChoice` (about 20 minutes): it walks to every choice of every call.
- Fires (Dec 24): `sim/src/fireWays.ts` decides how a fire spreads from what is burning (tyres off cars, a wall of flame on grass and gas, embers from
  the rest) and `pickFight` in `fireCrew.ts` how the crew fights it. Anything that knocks people over goes through `bowlOver` in `carHit.ts`, which
  works on every kind of person. A test about the hoses must call `setFight(w, 'hoses')` first, because the crew may bring foam. And a limp body can
  come to rest pressed into a wall: whoever gets up must do so on the last clear floor (`clear` on a firefighter).
- Voice lines and blacks (Dec 24): `VOICES_NO_BOT=1 npm run voices` writes only the lines it finds without the bots, so it drops thousands of recorded
  ones from `content/voices/lines.json`. Merge its new lines in by hand and check the diff. And the toon look adds colour to anything that isn't an
  exact grey, so a "black" or steel with a hint of blue comes out blue: use equal red, green and blue (0x1b1b1b).
- Bodies in the ground and in each other (Dec 24): a pose or a fall knows where the joints are, not how thick the flesh is. `PARTICLE_RADIUS` in
  `ragdoll/body.ts` must match the drawn body, and every drawn person goes through `offFloor` in `humanView.ts` last, which lifts and bends them out of
  the floor. Anybody new on a call is placed with `freeSpot`, and two people who work side by side call `makeRoom` (`personalSpace.ts`).
  `offFloor.test.ts` and `apart.qa.test.ts` measure it, on the drawn skin.
- A review line is a claim (Dec 24): "No force used" looked only at guns and tasers, so pepper spray and fists didn't count, and a man on foot had a
  gun "under the driver's seat" because the text was written for the traffic stop. When you add a tool or a kind of call, run `tools/personas.ts`.
- Walls, furniture and gestures (Dec 24): `offWalls.ts` keeps drawn arms and guns out of walls, counters and cars (`setWalls` on every new level,
  `setCarsAt` every picture), and `standClear` in `personalSpace.ts` steps people out of furniture they were left standing in. A pose that starts with
  the hand inside the head gets thrown by `armClear`, so fix the pose's own angles: `posesClear.test.ts` measures them with that switched off.
- Bodies, animals and crowds (Dec 24): limp bodies meet a sofa in its drawn shape and roll off each other (`limpCars.ts`, `ragdoll/solver.ts`), animals
  keep their skin out of the ground and lie on slopes (`animalFloor.ts`), and `spread` in `horde.ts` and `strollStep` in `traffic.ts` keep fighters and
  walkers apart. Turning every fallen head sideways fixed the hair buns but hid every face: only fix the ones that need it, and look at a picture.
- Shots and sight are two questions (Dec 24): `raycast` met cars as plain boxes, so nobody in one could be shot. Anything that is fired now passes
  `glass` (a list: it goes through and `breakPanes` takes the windows out; `'stop'`: whole glass stops it, for darts, spray and beanbags). Sight,
  walking and driving still use the boxes. A new weapon must say which it is, or it stops at the box again.
- **Keeping things out of walls can get them stuck (Dec 24).** The stretcher that no longer goes through the van kept two
  medics shuffling on the pier for two minutes. Whenever a rule holds somebody back, time the whole job before and after,
  and give them a way out (`pressOn` in `emsCrew.ts`).
- **A thin wall hides from a check that tests points (Dec 24).** The stretcher looked clean while it stood right across a
  12 cm wall, because no test point was deep in it. Test the line from the medic's hands to the far end (`cotAcross`).
- The stretcher has its own route planner (`cotPath.ts`), because the way on foot fits a person and not 2.4 metres of
  medic and stretcher. A failed search costs the most, so it stops at `MOST` places. Time a tick after any change to it.
- Looking at a picture of every call (Dec 24): `std` and `toon` hand out one shared material per colour, so setting `emissive` on one lit up the back of
  every sign in town. Anything you change after making it needs `toonUnique`. Ground layers get their order from being painted first,
  one after the other (`flat` in `ticketPlace.ts`), not from height and never from a polygon offset, which drew them over
  everybody's feet: people and raccoons seemed to float. People stand at zero, so more than a centimetre of ground hides feet too. And a sign has a front: look at it from where the officer stands.
- **Look at the whole picture before sending it (Eric, Dec 24).** Check the parts that did not change as well: words over
  faces, stamps behind buttons, signs in the air, feet that are missing, plain boxes. `tools/motion/sheets.mjs` photographs every call.
  The picture server does not notice edits: start it again after a change, or you judge the old game.
- People in cars (Dec 24): the body got shorter legs, nobody moved the seats, and a later fix pushed heads lower still to clear the roof, so everyone
  sat half a metre deep in their seat. Seat height is one number now (`CAR_SEAT` in `skeleton.ts`) and the roof another (`CAR_ROOF`): move the car to
  the person, never the person into the car. A pose that looks right in a preview can still go wrong in the game, where `offWalls` moves arms: look at both.
- Looking into a car (Dec 24): sheet metal is only drawn from outside, so lowering a floor opened a strip of sky along the sides. A hole shows as the
  exact sky colour: read the pixel. Restart the picture server after a `git stash`, it kept serving the old pose.
- The boardwalk and the pier were drawn with their planks 14 cm up while everybody stands at zero, and the pictures that were meant to prove "nothing
  clips" showed it (Dec 24). Checking only the thing you changed misses the rest of the frame. A ray straight down at everybody's feet, in every call,
  found it in a minute and a half: do that after drawing any floor. The sea is `SEA` in `terrain.ts`, and `heightAt` knows it.
- The drone call (Dec 24, `real-drone-shoplifters`): the flying is `fpv.ts` in the sim, the nets `fpvNets.ts`, the moves `fpvPoses.ts`, the first flight `fpvTour.ts`; look at
  `/fpv.html?do=tour|buzz|net&seed=3&cam=drone|side|walk`. Bots that only drive straight at people hid that the chase was over in ten seconds: time a call with a bot that plays well.
  Inside `asSuspect` the main suspect and the extra are swapped, so "the other one" has to come from `allSuspects(world)`. Real Calls are not in `voices.ts`: their lines go on the recording list by hand.
- The drone call again (Dec 24): Eric liked the flying and "didn't know what to do". A new kind of play needs its goal, how far along it is and the
  one next step on the screen the whole time (`hud/fpvHud.ts`), not in a briefing. Things worn on the head hang on `HumanView.headMount`: on the
  neck joint they are lost inside a big head. What sits between two hands is placed after the pose is drawn, not before.
- Hands, arms and what they hold belong together (Dec 24): `HAND_SIZE` (sim `skeleton.ts`) is the one place for how big people's hands are, and
  `AT_WHEEL` with `WHEEL_WRISTS` puts them on the steering wheel, 31 cm ahead of the seat in every vehicle. `handsOnWheel.test` and `holding.test` notice.
- Hair, beards, cap rims and necklines met the skin in a chewed edge (Dec 24), because each corner of a body was one or the other. `edges.ts`
  gives every corner its distance to the edge and the shader draws it sharp. A new edge between two colours needs `out.over` and `out.skin`
  set in `anatomy.ts` and a line in `edges.test`. A jump in the shape's formula (`z < -0.03 ? a : b`) is jagged however it is drawn: use `frontBack`.
- `everyPartShot.test` shoots at everything that shows, from four sides. A hit zone smaller than the drawn body lets rounds through without a trace.
- The grocery bag and the medics' bag were free pendulums that nothing kept out of the body (Dec 24): the arm swung them like an empty hand, so they
  flew over the shoulder and sat up to 13 cm in the hip. Preview pictures of somebody standing still looked fine; it only showed on the move.
  A new bag needs `hangs: true` in `grips.ts` and a line in `bagsClear.test.ts`; `bagClear.ts` does the rest, on every body and beside walls.
- Animals and cars (Dec 24): Eric said the animal falls "aren't as good" as people's. The first film was made of animals shot on open grass, where
  they looked fine; the same hit filmed on a person and on an animal, by a car, showed it at once: people landed on the hood, animals went through
  the roof and out of the trunk. Compare the same hit on both, and next to something solid. Anything thrown meets cars with `toss` (sim) and `flopMeets` (client).
- No x-ray (Eric, Dec 24): anything that points at a person (outline, ring in the video, the word KNIFE) asks `packages/sim/src/sight.ts` first. A
  check on one point of a hand flickers, because the own hip covers it: look at the whole hand and what it holds. `noXray.test.ts` keeps it so.
- Things drawn on a wall ask where the wall's holes are (`levelGeometry(level).glass`), never fixed spots, and a lamp outside a door is
  `nightOnly` (Dec 24, `houseFront.test.ts`): a call by day had window frames beside its windows and a porch lamp glaring at 2 PM.
- A wound in a living face is rubbed out of its picture (`faceTorn.ts`), the picture itself stays whole: cut along the
  skin's cells it left shards of mouth. After any change to wounds, faces or hats look at `/faces.html?show=shot|guns|kinds`.
- Whatever hangs on the head wears a bent material (`faceBend.ts`). To change it, start from `unbent(material)`: patched on top of the
  bend the shader has everything twice, does not build, and the thing is silently not drawn (Dec 25, ski masks).
- The incident video showed everybody's words and played nobody's voice, on every call (Eric, Dec 25: "i dont hear the audio in the 80 ticket replay").
  Captions looked right, so no picture check could catch it. The video is its own player: a new sound or voice in live play needs its line in
  `video/player.ts` or `video/replayVoices.ts` too. `replayVoices.test.ts` keeps the voices in.
- People only walk through a doorway at least 0.9 m wide. A 0.7 m bathroom door in "In Use" (Dec 25) left him standing on the spot for
  ever, with nothing in the logs: when somebody in a scene won't go where he is told, measure the doors and the furniture first.
- `--until` in the film tool plays up to the moment at full speed, so old radio captions show late in the film. They are on time in the game.
- The drone's net (Dec 25) fell straight through people when only its knots were solid: the cords in between have to push off the body too
  (`netCloth.ts`). And a film from the side said it was fine while a real shot flung it over in one frame: film both `do=drape` and `do=net`.
- Something soft on somebody (a net, a sheet) goes round `measureBody` (`render/bodyShape.ts`): it measures the body as it is drawn, hair and hat
  included. The drone's net knew only a round head, so the hair stuck out of it. A bag stays on because its edge is drawn shut under what is in it.
- `flat()` paint on the ground ignores depth: never make it `transparent`, it is then drawn over people's faces. `alphaTest` is fine.
- Look whether a test file of that name exists before you write a new one: writing over it takes somebody else's checks away without a sound.
- Marks drawn on the HUD over something in the world (the green drone triangles, Dec 25) sit beside it near the edges unless they are bent like the
  lens: use `bent()` in `hud/swarmHud.ts`. Film calls that only happen by day with `--time day`: the film tool's default is night.
- The sun's shadows only reach so far from the officer. On one very big wall (the data center) that shows as a hard edge: turn `receiveShadow` off there.
- Two boxes side by side with one taller than the other leave single open dots along the shared edge, and two walls that end in the same plane flicker
  as a stripe (the donut shop, Dec 26). Interior walls go through `render/wallShape.ts`, which prevents both; `wallShape.test.ts` keeps it so.
- The police station (Dec 26): its rooms, desks, walls and solids are in `content/levels/station-lobby.json`, what you see in `packages/client/src/render/station*.ts`;
  a desk that moves has to move in both. Its rooms carry their own light (`selfLit`), because the town's lamps are switched off by day and a real lamp slows the whole
  town. Walk a new room with the stick before you trust it (`packages/sim/qa/station.qa.test.ts`): the first plan had a doorway nobody fitted through and no place for
  the fifth friend to stand, and both looked fine in pictures.
- A new field on a recorded `Frame` is not drawn until `client/src/video/frames.ts` passes it on: the picture is blended between frames and
  anything it does not name is dropped (the rammer's sparks and steam, Dec 26). The rules tests can't see that; film it.
- Read the `qa` result on the pull request's newest commit in the same step as the merge. The five-man pile (#544) was merged while its check was
  still running, with four parts already red, and had to come straight back out.
- A test with a random officer (`chaosBot`) plays out differently after any change of timing: look at what happened in it before blaming the change, and
  before picking another seed. And moving where one medic waits by 80 cm made him and the stretcher block each other in a doorway (Dec 26).
- **Building a call for three or four officers** (the bar fight, Dec 26). A talk holds two people; give the rest things to do with their feet and
  hands (search, mind the door), not more talk. What the searcher finds has to pay off in the talk within a minute: at first
  it came at the very end of the call, two and a half minutes later. Play it through with one, three and four pretend officers and read the
  whole transcript: that showed quips nobody heard and a man called a lawyer before he had said he was one. New: `crew` in `docs/scenes.md`.
- **Film a call with every officer moving, not only with officers put in place** (Dec 26). Tests that stood four officers exactly where they should be all
  passed; four who walked in and pressed F showed a stray press throwing a man on the floor and ending it for everybody, a prompt that said the wrong
  thing, and men dragged through the camera. `__ci.crew((w, oi) => input)` plays every officer on a call, with `npm run film -- CALL --crew 4 --js`.
- People walk off in the middle of a talk. Test a call with officers who leave as soon as they have heard what they came for: the bar fight could not
  be finished that way, alone either, because the talk they had left kept everybody else's from starting.
- What a crew is for, in the order Eric gave (Dec 26): help together first, then split up, then put together what each of them heard.
- Bodies are matched to people by their place in line. The game built them in the order of the file and the walk-ons turned up in another, so the
  stoner was drawn as the lawyer (Dec 26). Use `inPictureOrder` wherever bystanders are drawn.
- A thing laid on the floor by numbers can be inside the furniture: the tooth was in the bar counter. `walkable(level, at, at)` in a test finds it.
- A call's new lines go on the recording list with `npx tsx tools/queue-lines.ts CALL` (a Real Call too: `real-in-use`).
- **`npm run film` only sees the game's own picture** (Dec 26). Cards that are part of the web page (what you found, who lost at rock paper scissors) are not in
  the clip. To look at one, step the call with `begin` and `play` from `tools/film/inPage.mjs` and take a `page.screenshot`.
- **A teammate's event needs its own case and its name in `OWN` in `play.ts`** (Dec 26). A partner's fire extinguisher sprayed out of your own
  hands. `smallSounds.test.ts` caught it on GitHub: run it after adding an event that an officer makes.
- A thin thing laid on a floor can be inside the floor: three of five napkins were gone. Give it 3 cm (`off.y`) and look at it. A wide blanket on the
  spine only reads as a blanket when it goes outside the arms and is open in front; close to the body it is a vest.
- Something that sits on an officer's camera has to follow the way the camera really looks, not the way his body faces: the raccoon slid off sideways.
- A room's wall that faces away from the sun gets dotted stripes on its inner side by day (its own shadow lands right on it). Hide a thin sheet
  inside the wall: `shade()` in `render/roomKit.ts`. And a building placed in the town has to be added to the hand lists of levels in about
  26 test files (search for `levels/bank`), or they all fail with "which doesn't exist" (the courthouse, Dec 26).
- A new kind of mission has to be told to the co-op server too (Dec 26): Real Calls and Spike Strip only started alone for days, because the server loads its own
  copy of the content (`packages/server/src/content.ts`) and the start message only carries what `MissionPick` names. `everyMission.test.ts` starts them all.
- **More players on something one person did** (the drone call, Dec 26). Two pretend pilots who each started with a net won in one second, so everybody
  earns nets instead. "They split up" sent both to the same hiding place until each goal was scored by how far it is from the other's. Time it with one, two, three and
  four bots, and compare a solo run tick by tick with the old code. Film the opening with four too: the camera was set for one person and cut the fourth one off.
- Two people who answer each other need their lines matched by number; two lists drawn from freely gave "Split up!" and "Yes, they can!" (Dec 26).
- A side question that comes back to the same choices needs a node of its own with no steps, holding only the fork ("joinAsk" in Professional
  Courtesy). A fork takes four choices at most, so spread what a searcher found over the forks (Dec 26).
- **Things laid inside a car go by the car's own numbers**, not by guessing: the cups stood inside the seat and the card hung in front of the dash. The
  bench is 1.03 high and 0.95 behind the middle, the dash top 1.06 high (`CLUTTER` in `render/carInterior.ts`).
- When a job waits for everybody, never let one person hold it up: whoever is down, away or driving is not counted, and a clock ends the wait.
- Whose bodycam a co-op replay shows is decided in `packages/director/src/partnerCams.ts` (Dec 26). An event it does not know (`subjectOf`, `WORTH`) gets no
  camera: a new event worth seeing has to be added there, with who or what it happens to. Until then it only ever looked at the main suspect, and through walls.
- **A voice call rings more than once** (Dec 26): the co-op voice link made one offer, and a friend who was not on the call yet (still in the lobby, reloading)
  threw it away, so the two never heard each other. Whoever starts says hello, and the other side rings again. The same goes for any message two browsers need: ask what happens
  when the other one is not listening yet.
- **A dent needs corners to bend** (Dec 26): the ambulance and fire engine have a few very large flat sheets, so `dents.ts` cuts them finer near a hit first. Layers a finger
  apart (paint, frame, glass) must get the same smooth push, or the paint comes out through the windscreen.
- Anyone who gets up off a knee must be up before they move (`UP` in `driver/shootout.ts`): kneeling legs take no steps, so they slide. `npm run film -- patrol` films between calls.
- **Three jobs at once needs a hub, not a chain** (Dec 26, gas station fire): a node with no steps holding only the choices, each job raising its flag and
  coming straight back. The first version waited for the truck to arrive before anybody could roll the man over, so two officers stood and watched.
- A left hand in `gestureKeys.ts` is written as a right one in a mirror: a positive x is to the LEFT. With a minus it lands on top of the right hand and looks missing.
- Powder and spray that come in a stream need thin puffs: ten at 0.42 on top of each other were a solid white ball (`thick` in `sprayMist.ts`).
- **A second F press in a hold was a takedown** (Dec 26, bank heist): officers keep pressing while they wait for the rest, and the press after the hold threw the man on the floor.
  `handsOnHim` in `scene.ts` swallows it. Any new job with F near a suspect needs the same, and only a film of the whole crew showed it.
- To show a thing in the player's hand for a line, add a hand move that `holds` it (`plant` in `gestureKeys.ts`, `handProps.ts`) and write `officer:plant` in the line's `acting`.
- **What is done twice in a test can hide a step that never happens** (Dec 26): with the third hand on him while he was still talking, the hold began again from nothing, for as long as they
  pressed. The test had the third officer wait 3.5 seconds, so it passed. "The Eighty Dollar Ticket" had it too. Test a co-op step at the worst moment as well as at a polite one.
- **A call built on another takes its new goals and triggers with it** (Dec 26): `checkout-time` and `hedge-feud` got the barricaded man's window and boots. Set each new one to `null` there.
- Something to pick up within 1.5 m of a door takes the F press away from the door. Put it further off (`stickyDoor.test.ts` caught it).
- Somebody talking behind a shut door pokes his fingers through it with every gesture. Give him `"arms": "onHead"` until it opens.
- A trigger's line is dropped while a scene is talking. If the line matters, write it into the scene.
- **A thing somebody wears can come from two places** (Dec 26): the medics' new shirt had MEDIC painted on its back, and `carry.wear` still hung the old EMS board over it. The preview of one
  person showed nothing; the medics at work did (`/medics.html`). Look at a new outfit in the game, on the person who wears it there.
- Words on clothes are painted by `lettered` (`sculpt/anatomy.ts`), about 3.4 mm to a dot. A letter three dots wide has no room for an M: it reads as an H.
- **Shuffling back and forth counts as getting somewhere**: the medics' "three looks and on" never ran out between two posts, so they stood there for good. Give a wait a clock as well (`WAIT_PAST_S`).
- **A shooting ends the ordinary talk for good** (Dec 26): the clerk's scene never started in the armed robbery, because a scene without a `when` won't begin once shots were fired. The tests had a robber who gave up at once, so they passed. Film a call the way it really goes.
- `mission.ts` can't import `civilians/ai.ts`: they end up importing each other and nothing loads. Leave a mark on the person (`sent`) and let their own update act on it.
- **A call that ends by luck looks finished** (Dec 26): the robbery "ended" in the check only because the bot got shot. A gunman who leaned out from a spot he couldn't reach walked into the wall for ever. Anything a character walks to needs a way to give up (`stale` in `shootout.ts`).
- Several men picking the nearest cover pick the same one and stand in each other. Leave out what a friend has taken.
- Lines written in the code (yelps) go on the recording list with `tools/queue-lines.ts` too, whichever call you name.
- **Look behind a parked car too** (Dec 26): the HOA president's car had stood with its back end inside a house since the call was made, and every picture was taken from the front. Move the camera all the way round anything new.
- How near an officer has to be to take hold is measured from the middle of a thing. For something wide that is out of reach from its edge: give the piece `w` and `d`.
- **A wall's own material setting can be lost** (Dec 27): `Batch.flush` swaps plain colours for one shared material, so `shadowSide` and the like set on the original do nothing. Flush into a group of your own and set `customDepthMaterial` or `onBeforeShadow` on the meshes. The town sun's shadow forgives about 15 cm, more than an inside wall is thick.
- **Look inside the buildings too** (Dec 27): `places.html` has `__inside(x0, x1, z0, z1, corner)`. The first charts only showed outsides, and a garbage truck stood in the laundromat.
- **A view test that fails with the same odd numbers every time is looking somewhere else** (Dec 27): the station wall "2.8 m away" was the floor. Catching the mouse jumps the cursor to the middle, and on GitHub's machines that arrives after the lock (here before it), so it turned the view. Work out which camera gives those numbers before moving anything.
- **Knees that jump can be a rule that shakes** (Dec 27): two "keep apart" rules pushed the medics to and fro every tick, and the legs did as they were told. Look at the position before the legs. `shown.ts` now
  gives the drawn position weight; the rules still see the shaking one.
- A look somebody gives (`joltLook`, `attention.ts`) must not turn their body in the middle of an answer: `faceToFace.qa` caught people turning their back on the officer for every bang.
- `npx vitest run --disable-console-intercept NAME` eats the NAME and runs every test. Put the name first.
- Film a wall lean from the side as well: the head is the widest thing on our people and goes into the wall first.
- **Dressing the town costs triangles everywhere at once** (Dec 27): the polish put three spots over the frame budget, and only the browser test on the game branch noticed. Before merging new cars, shop fronts or furniture, run `TOWN_TIMES=night npx playwright test townBudget -g "low graphics"` in packages/client (3 minutes). `Batch.add` takes `small` (gone past 44 m) and `far` (a plainer stand-in from there).
- **Somebody who seems to float may have his knees on the floor** (Dec 27): measure the drawn skin first (`offFloor.test.ts`). The sun's shadow starts about a hand's width away on purpose (`shadow.bias`), and at night there is none: `underfoot.ts` draws the dark patch at the contact. Two long blue poles in an outside film are the officer's own first-person arms giving aid.
- **A leak hides until the limit is near** (Dec 27): every traffic car drew its own licence plate and nobody freed it, since November; the ten calls test only went red once people walked differently. To see which pictures stay behind, wrap `createTexture`, `deleteTexture` and `texSubImage2D` in the page and list the live ones by size and by who made the canvas.
- **A lamp more or less rebuilds every shader** (Dec 27): a call's place in town brought its own lamps, so arriving built 84 shaders at once, a three second freeze (reports 588, 589). Lamps for places now come from `render/spareLamps.ts`, which hang dark in town from the start. Never add or remove a light mid-shift; check `__ci.lamps().length`.
- **Auto graphics must not try the same thing twice in a row** (Dec 27): it went up, found it too heavy, came down and tried again, a stall each time. A preset that proved too heavy now waits a minute, then two, then four (`perf.ts`).
- `npm run film` needs `--bot none` when you set the scene up yourself, or the bot plays over it.
- **Following something that moves is still the same walk** (Dec 27): `goTo` started afresh every time its goal moved, so a medic beside the rolling stretcher never noticed that they were caught on a door. Keep `moved` when the goal only shifts a little.
- **Where help comes from must be out of sight** (Dec 27): a level without `hallExit` or `streetExit` (the data center) had the medics appear at the officer's own start. `walkInPoint` now looks for a spot nobody sees; use it for anybody who walks in.
- An ease that is switched off by a condition needs its own ease: the medics' heads snapped 20 degrees when they got something to look at halfway through a turn (`life.ts`).
- **`setValueAtTime(v, later)` on a fresh sound part is not `.value = v`** (Dec 27): taking them for the same made beeps too quiet in Unity's mixer. Comparing loudness band by band with Chromium found it; nobody would have by reading.
- **V8 inside Unity swallows errors** (Dec 27): ClearScript's engine has its own `console` that writes nowhere, so `console ??= ...` never replaces it. `bridge/web.ts` sets it outright; without that a missing file or a crash looks like nothing at all.
- **Browsers, Unity and Node work out sines a little differently** (Dec 27): the last digit differs, and a co-op call grows it into somebody standing elsewhere. Unity uses the server's sums now (`packages/unity/bridge/sums.ts`); the browser game still drifts and is put right by resyncs. Chromium 159 differs from Node in tangents, arctangents, arccosines and `exp` too, not only in sines, so `sums.ts` has them all; compare Unity with a browser only with those sums in both.
- **A worker that quietly does nothing** (Dec 27): the browser game hires workers to make bodies ahead. Unity's stand-in for `Worker` only knew the one for lips and dropped the rest without a word, so medics and fire crews were made on the spot. A stand-in has to say no (`undefined`) to what it cannot do.
- **A JSON copy cuts "the same object" apart** (Dec 27): code that asks `a.goal !== b.goal` behaves differently after `restore()`. Tie such pairs together again there (the medics' stretcher was one).
- **A pretend bad line must keep its order** (Dec 27): one timer per message lets two swap, which TCP never does, and it looked just like a co-op fault. Take the next in line when a timer fires.
- **"Nothing changed" must count pictures inside the picture** (Dec 27): Unity's menus skipped a page whose drawing orders were the same, and the in-call display hung in it as a picture, so it stood still while the "F8 Bug?" button was up. Words read from the game said all was well; only looking at the picture showed it.
- **A stand-in page hides what it cannot do** (Dec 27): Unity's page had no `innerHTML`, so the horde's wave counter was simply not there and nothing complained. Playing the same script in the browser and in Unity (`tools/unity/stories`) and laying the pictures side by side showed it in a minute.
- **A film's clock is not the wall's** (Dec 27): two games that play co-op in a check need `--live`, or each runs as fast as it can. And a check is not a player: with `--film` or `--speed` reports and numbers never leave the computer.
- **Unity's WebRTC add-on uses a closed link's address again for the next one**, so the old link's "closed" arrives at the new one. Ask the link how it is, don't believe the news.
- **A picture drawn on a canvas takes only `globalAlpha`**, not how see-through the last `fillStyle` was: the clip's sharp picture came out dark in Skia until the paint forgot the ink.
- **A check that leaves lines out does not see them broken** (Dec 28): the cloud's shader check drops every `#pragma` line, and one was cut in half, so all dust was pink in Unity. `packages/unity/test/flecks.test.ts` now reads those lines itself.
- **`emissiveIntensity` is 1 on every material nobody touched**: asking only that made plain walls count as lamps, so bullets and blood never found the wall that is drawn (`probe` in `render/impacts.ts`). Ask for the colour of the glow too.
- **A room's walls are one white mesh with the paint in its corners** (Dec 28): asking only `material.color` made every chip and puff of dust white. `probe` in `render/impacts.ts` now multiplies by the corner colours when `vertexColors` is on.
- **A new number list for C# in every picture is rubbish somebody has to clear** (Dec 28): each `Float32Array` handed over leaves a script object, a wrapper and a copy behind, and clearing them stops the game. Share one list once and write into it (`Share` in `bridge/billows.ts`).
- **A call from the script into C# costs 20 microseconds however little it does** (Dec 31): fifty small ones are a millisecond. `QuickCalls.cs` makes it 1.3 for every `ViewPass`; build new work on that, and measure in ClearScript (`tools/unity/effects`), not in Node.
- **three.js numbers its objects with `Math.random`** (Dec 31): one object less changes every dice roll after it. To compare two pictures, set the dice anew for each (`EFFECTS` in `tools/unity/play`).
- **A level's boxes have no ceilings** (Dec 28): `levelGeometry().colliders` is walls and furniture, so smoke went through and was cut off flat by the drawn ceiling. Use `solidsOf` in `render/ceilings.ts`.
- **A Unity shader without `_SHADOWS_SOFT` among its `multi_compile` lines gets hard shadow edges** (Dec 28), and nothing complains: white steam looked like footballs.
- **A mesh made in C# must turn its triangles round when left and right are swapped** (Dec 28), as `Stage.cs` does. All smoke and fire was drawn inside out in Unity: clouds looked like footballs, then had a "nipple" where the next ball poked through. The cloud's picture sheet had quietly swapped them itself, so it looked right there. `tools/unity/flecks/check.mjs` now asks for it.
- **A spot written as numbers goes stale when the thing it belongs to is turned** (Dec 28): five places had their own copy of where a gun ends in somebody's hand, from before the gun was turned in the fist, so flames and taser wires started 30 cm below it. Ask the model: `tools.tip()` in `render/worldTools.ts`.
- Something aimed below the floor passes under whatever stands on it, and lifted back up it is inside (Dec 31, pepper spray in Unity): end the way at the floor first, then look for walls.
- A check against the raw level files says little about the town (Dec 31): use `decorateLevel(placeBuildings(raw, levels))`, or every opened building looks as if it had no roof.
- **A voice keeps hold of the place it comes from, not a copy of it** (Dec 31): in TypeScript a line gets the speaker's own `pos`, so it follows somebody who walks while talking. C# that copies the three numbers leaves the voice behind.
- **Clearing away unused sound parts is up to the memory cleaner** (Dec 31), so two runs of the same call never agree on it: leave those orders (12 and 13) out before comparing.
- **A question from the game's script to C# is slow, however small (Dec 31).** The C# sound was slower in Unity than the old one because the script asked C# "are the sounds yours?" about twenty times a picture, and sent every picture as a text. Ask once and keep the answer, and send what comes with every picture as numbers (`number()` in `packages/unity/bridge/nativeSound.ts`).
- **A level written as JSON loses the rooms of the other places in town** (Dec 31): `siteLevel()` keeps them in a `WeakMap`, and only `everyRoom(level)` knows them. The C# town was short of 94 pieces until `bridge/town.ts` sent `everyRoom(level)` along.
- **Old fault, copied on purpose** (Dec 31): `dimLit` darkens paints that places share, for good. A call at dusk or at night after a day call in the same session has lit things that stay too dark, in the browser and in C#.
- **A number listed in a Unity shader's `Properties` but left out of `UnityPerMaterial` switches the SRP Batcher off for that whole shader** (Jan 1), and nothing complains. One forgotten `_Clothed` in `Person.hlsl` did it for `Paint.shader`, which draws nearly everything.
- **Look at how the build is compiled before shaving the code** (Jan 2): Unity makes a native build with its middle setting (`Release`) unless it is told otherwise. `Make.cs` now asks for `Master`.
  And a mark in a report belongs to the picture it was counted in: "memory swept" stood one line too early, so sweeping looked like waiting.
- **A speed test must not wait for what a game doesn't wait for** (Jan 1): `--speed` waited for the display's painter like a film does, so its first numbers were too slow.
- **A crash as the game closes may come from a file, not from the code** (Jan 1): Unity's own `dx12_pso_cache_lib.bin` in Temp had grown over many builds and crashed Direct3D on every close, also in older versions. Try an empty Temp folder before looking for what is let go of in the wrong order (`Core/Prepared.cs` clears it for each build).
- **A stop in the first seconds of a call is often not the drawing (Jan 1).** The speed report names it. No new memory and the time spread over many parts: C# being compiled for the first time (`Core/Beforehand.cs` does that ahead, only for files that know nothing of Unity). A different part every run, with "memory swept": the sweep after building a place (`Tidy` in `Core/App.cs`).
- **Anything that ends a call must ask whether there is one (Jan 1).** Code 4 pressed between two calls ended the patrol itself: its camera went off and the picture stayed black, up to 100 seconds, until the next call. `ALONE=shift node tools/unity/playcs/whole.mjs` plays a whole shift in about a minute and says how long it was black and what stays in memory.
- **Written to JSON and read back, nothing is shared any more** (Jan 1): the video's copy of a call gave each of its moments its own clothes and litter, and was most of what a long shift kept. `Share` in `VideoRules.cs` keeps what did not change once.
- **What the player saw belongs in the recording, not what the call says** (Jan 1): a shift moves a call's clock to its own hour, but the recording kept the call's, so End of the pier was 14:50 in play and 17:50 in the video. `shiftClock` in `recorder.ts` and `Recorder.cs`; check: `bugs.qa.test.ts` and `ALONE=shift` (with `TIME=day`, `dusk` or `night`).
- **Do slow work while something opaque covers the picture** (Jan 1): in Best moments the first picture of a clip is the slow one, and it fell just after its card had faded. Now it is made behind the full card (`RenderCard` in `VideoPlayer.Clips.cs`). A moment at the end of a call also ran on into the switched-off bodycam (`litUntil` in `best.ts`). `ALONE=shift` checks both.
- **Many people: count new memory before milliseconds** (Jan 1): sixty people ran at 125 pictures a second in .NET and at 30 on the Mac, where Mono sweeps the memory every second picture. `ALONE=speed CALL=crowd:60` says how much each picture makes. Posing people "every so many seconds" saves nothing once the game is slow, because by the next picture everybody is due again: pose so many per picture (`Core/Glances.cs`).
- **A list somebody adds to while it is gone through** stops the game only in the picture where it happens (Jan 1, `Views/Unseen.cs`, in the horde). Check: `crowd check`.
- **Look at a crowd from the side and from across the street** (Jan 1): numbers said "off the road" while they stood on the asphalt of a closed street, because only the lanes cars drive in were asked about.
- **One thing in the town is several meshes, one for each paint** (Jan 1): the circling camera hid a jukebox's body and left its posts and glass, or a wall and left its bricks. `Town/Hung.cs` names what belongs together, `Cutaway.cs` hides it together; a new room made with `PartKit` ends in `BakeRoom`. Look at it without Unity: `ORBIT=<folder> ALONE=calls:bar-fight node tools/unity/playcs/whole.mjs` draws that camera's view every 0.7 s, and `ORBIT_AT="120,185"` tells what is at a dot. `ORBIT_ROUND="set:jailRoom 18,-130"` draws the same view round a room or a spot no call is in. A sign and a lamp go into `BakeRoom` too: added afterwards, their letters went and their boards stayed. Two pictures 0.7 s apart hide a wall that blinks: the same run now names every piece that goes and comes back in one circle, and what fills the view from under 1.2 m.
- **Knocked away in the rules is not knocked away in the picture** (Jan 1): the rules let people fall through where a chair stood, while Unity's chair was jammed against a wall or under him, so he was drawn in it. Ask first whether it has room to go. Measure overlaps over many random throws (`chaos tumbles:<seed>`), not only in the filmed scene.
- **Turn the hands after the arms have been kept clear of the body (Jan 1).** Done before, a turned hand touched a hip and the whole arm was pushed somewhere
  else. The hand numbers looked fine; only `tools/unity/people/compare.sh` showed it, and that had not compiled for a while. Run it after any change to poses.
- **Playing a recording faster also makes it higher** (Jan 1): speed that followed mood and punctuation gave one person a new voice with every line, and Eric heard robots. One speed for each person, all call. Check: `ONLY=voices ALONE=reported node tools/unity/playcs/whole.mjs`.
- **A store that is too small for what is asked of it works for ever** (Jan 1): the drone mission asks for all 190 lines of its two thieves (68 MB unpacked) every fifth of a second, and the store for people's voices held 24 MB. So they pushed each other out, and about 55 recordings were unpacked every second for the whole flight; Eric called it unplayable. The list of parts blamed everything in turn, because the unpacking ran beside the game and its rubbish stopped whoever was busy. Ask for a line once (`PlayVoiceWarmer`), and give the store room for a whole call (`VoiceClips`). Check: `ALONE=fixed`. Look at any call: `BOT=1 CALL=real-drone-shoplifters SECONDS_LONG=60 ALONE=speed node tools/unity/playcs/whole.mjs` says how many were unpacked more than once, and what Unity has to draw; `CALL=all` lists every call with the slowest first.
- **Nothing may make the whole picture flash more than three times a second** (Jan 2, seen in a film of the bank): every shot turned up the brightness of the whole picture (`flash` in `PostParams`), ten times a second with an automatic gun, which can set off a seizure. The street lights of the cruiser's bar stuttered at seven a second too. Only the small thing itself may flicker (flame, bulb); what it throws on its surroundings goes through `Views/Flashing.cs`. Check: `ALONE=flashes node tools/unity/playcs/whole.mjs`. The browser game still has both.
- **Work that grows with the length of a picture makes a slow picture slower** (Jan 1): a thrown net worked out up to eight steps after a long picture, which made the next one long as well. Three at most now. And 840 little cords were 840 things to draw; they are one shape (`FpvDrone.cs`).
- **New state in the rules has to survive a copy** (Jan 2): a class without `ICopy` is written into a snapshot as nothing, and whoever joins a co-op call late has another world. Check it by stepping a restored copy beside the original.
- **If a check and the film disagree, find out what the check leaves out** (Jan 1): the Mac's chairs never matched the cloud's. The check built only the call's town, the game first builds the street behind the menus, and its tables stayed behind: solid, invisible, in every first call. Start a check the way the game starts.
- **What lets shots and eyes through still stops a body** (Jan 2): window panes are kept apart from the level's boxes, and falling people were only held out of the boxes. They tipped over the sill and hung there with their heads through the glass. Ask of every new see-through thing what a falling body does with it. Check: `chaos panes`.
- **Fixing the one chair in the film only moves the fault to the next chair** (Jan 1): each film of the wilder falls showed another head in another seat. Throwing 200 people at furniture without Unity (`chaos seats:<n>`) showed the causes: tables that rocked, bones checked only at their joints, and arms kept off an average person when the one beside them was twice as wide.
- **A wait on somebody's own clock never ends when that clock stands still** (Jan 2): a chair in a falling person was pushed off again "half a second later" by his falling time, which stops when he gets up, so it stayed in him for three seconds. Print the clock before changing the rule around it. And compare falls over 30 scenes, old against new: 16 differ by half from chance alone. `SEATS=<n>` is how many `seats` scenes there are; a higher number is skipped without a word.
- **Count the time of a clever search before you film it** (Jan 2): a search over 144 ways for a chair to hop out of somebody made one step of the falls take 530 ms, and its chair still went through his head, because it was let through him. What worked was simpler: it is heavy and slippery for a third of a second and slides out from under him. Nothing may pass through a person to get away from him, and a push that moved nothing is not tried the same way twice.
- **The rules' places are not where people are drawn** (Jan 1): an officer who cuffs somebody is drawn right beside them (`Cuffing.cs`), up to a metre from where the rules have them, and a running person's head is 30 cm ahead of their hips. Two checks on the rules' places passed while the film showed Unit 14 inside the medic and the driver's face in the door. Measure the bones after a picture (`Deep` and `InDoor` in `tools/unity/playcs/Reported.cs`) and look at it: `SHOTS=<folder> ONLY=crew ALONE=reported node tools/unity/playcs/whole.mjs`, then `node tools/unity/playcs/shots.mjs <folder>`.
- **A new rule for a crowd must ask about everybody in the place** (Jan 1): only the extra people went round those on the ground, so one of the bar's own guests walked through two of them in the film, and the check, which only asked about the extra people, said 0. Measure the legs as drawn: `ALONE=fallen node tools/unity/playcs/whole.mjs`.
- **What is skipped because it "never moves" has to be proved still** (Jan 1): the speed-up that stops looking at the resting town (`Town/AtRest.cs`) had frozen the ducks on the pond (copies in one mesh: the thing itself never moves) and the bank's vault door (a call's own piece, deep inside a building). Whoever changes something in the town calls `AtRest.Touch`. Check: `ALONE=still node tools/unity/playcs/whole.mjs` changes everything a call can change and names what did so without a word.
- **A check must stage the same scene as the film** (Jan 1): the checks outside Unity let half the crowd come (what a new computer gets), a film always all of them, so people ran into each other in the film and the check saw nobody near anybody. `whole.mjs` now brings everybody, and `ALONE=runners` measures the drawn bodies of those on their feet, arms too, after a shot.
- **Run every check again when a switch goes on for everyone** (Jan 2): the wilder falls passed all their own checks for a day. The check of the running crowd, made by somebody else, found at once that people thrown against a shut door lay half way through it.
- **Ask what is solid for whom** (Jan 2): window panes stop people who walk but not people who fall, so somebody tripped beside a shop window hung through the glass. Nobody in a crowd is tripped toward a wall now, and `ALONE=runners` looks for bodies in walls and panes, legs through the fallen and people running on the spot.
- **A speed-up of poses is proved picture by picture** (Jan 2): `HASH=file ALONE=speed CALL=<id> node tools/unity/playcs/whole.mjs` writes one number a picture
  for how everybody stands. Run the old version in a git worktree twice first: the same version has to agree with itself. Real time crept in through
  `Glances.Clock`, and in fights a few pictures still differ from run to run. `HASHAT=633` prints that picture, joint by joint.
- **Every fix that keeps people apart also takes falls away** (Jan 2): after three rounds of "nobody runs into anybody" the crowd was clean and no longer funny. `ALONE=runners` now also wants at least 40 falls in its four scenes. And a pose that is kept for a picture to save time may only be kept while the whole body doesn't turn: people getting up flickered upright every second picture.
- **Keep heads and hands apart on the drawn bodies, not in the rules** (Jan 2): the drawing lags about a tenth of a second behind the rules and adds its own
  movement, so a medic who was clear in the rules was drawn with the nose in the patient's face. `People/Poses/HeadRoom.cs` does it last, with a limit on the speed, or he jerks.
- **The C# game draws through `Show` in Core/StageUnity.cs, not through `Draw` in Stage.cs** (Jan 2): a light fix sent from `Draw` compiled, passed every
  check and did nothing in the film. Whatever a picture begins or ends with goes in a method that both call (`LampsFrom`, `LampsTo`).
- **"Every second" with `tick % 60` is everybody in the same tick** (Jan 2): forty rioters all looked for their way at once, every two seconds, and that one step
  took ten times as long. Give each their own moment (`Turn` in Protest.cs). An average hides it: look at the slowest steps (`march steps` in tools/unity/playcs).
- **A test that watches a crowd for a few seconds misses what goes wrong later.** Runners who jogged at a wall did it 5 to 10 seconds after the shot, and the check stopped at 7. And "is this way open?" has to ask everything that stops somebody (walls, closed doors, cars, posts, the end of the town), or they run at the one it forgot.
- **Clearing out memory ourselves was worse than leaving it to Unity** (Jan 2): a little at the end of each picture (`GCMode.Manual` and `CollectIncremental`) gave the riot 45 to 49 pictures a second on the PC, with 278 to 391 clearings. Unity by itself: 61 to 63, with 46. Making less new memory is what helps. It only shows in Unity, and was found because both ways were in one build, to be timed side by side.
- **Anything that eases with `Exp(-k * dt)` must ask first whether time jumped** (Jan 2): an incident video goes back by minutes, `Exp(920)` is
  infinite, and the knees of somebody lying there were no number any more. Jumps (dt below 0 or over 0.2) go straight to the goal.
- **Faces of people lying dead were painted again in every picture** (Jan 2): only their blood still crept, by a millionth of a dot, and each
  time 9,000 to 15,000 numbers were copied and painted. "Is it due?" isn't enough; ask "does it come out different?" too (`Same` in Core/SceneList.cs).
- **Films and timings start a call another way than a player does.** They pass "random" for the driver, the menu passes the setting ("as it happened"), so for a day nobody who played from the menu would have seen a big crowd. A feature that is switched on by default gets a check that presses the real button (`ALONE=modes:crowd node tools/unity/playcs/whole.mjs`).
- **Whoever repeats a list with numbers in it must keep what the numbers stand for.** A held person was drawn from last picture's list after one of their paints had been let go of: an error in Unity and a lost picture. `ALONE=speed` now fails when anything is drawn that was let go of.
- **The end and the beginning of a call each held one picture up for over half a second** (Jan 2): at its end the whole street was made anew, at its beginning everybody
  there at once. People of the street now rest out of sight (`Rest` in Core/Views.cs). Whoever is not ready as a call begins is made in the
  next pictures, those before the officer first and with the picture dark until they are there (`MakeNext`); a first try let them change clothes in plain sight, and
  that was seen at once. `ALONE=shift` checks it. Measure as Eric plays: with bigger crowds and high quality. Look at single pictures: an average of 90 a second hid these.
- **Dispatch's waiting lines never go stale** (Jan 2): behind a talkative call they were read out during the next one, with the old address. They are dropped when
  a call ends, and what the street said is dropped when one begins, captions too (`NewWords` in Core/Play.cs; `ALONE=shift` checks it).
- **A shift is one day** (Jan 2): every call's story names its own day and hour, so the camera's stamp jumped from one week to the next within a shift. In play the stamp
  counts on from the shift's start (`Stamp` in Core/PlayFacts.cs). The incident video has the same clock by day and at dusk
  (`startClock`, set in `StartCall`; `ONLY=daytime` compares them). By night it keeps the story's day and hour, because the narrator's recordings say them out loud.
- **What a picture says has to belong to the place it shows** (Jan 2): when a call ends the rules are a picture or more ahead of the screen (`Play.Arriving`). Whatever reads the
  shift for the screen waits for that, or its card lies over the old street. And big text never grows back while a line is being said (`line` in Front/Hud/Fit.cs).
- **That the rules say a line does not mean anybody hears it** (Jan 2): a radio line waits once more in Audio/SpeechQueue.cs and can be dropped there. A check for "dispatch answers" looks at
  the caption, which comes with the voice, not at the world's events.
- **A list of pictures that was left and comes back has a hole in it** (Jan 2): after a call the street's last frame was from before the call, so for two pictures the camera
  stood where the officer had been then, and halfway. `before` in Core/Play.cs marks the last old one; `ALONE=shift` measures camera to officer after every change.
- **In Unity every picture has to be handed its people and cars** (Jan 2): a picture without `renderer.Render` shows the town with nobody in it, and no check outside Unity sees
  that. Nothing new to show? Render the last one again (`lastPost` in Core/PlayPicture.cs).
- **A call that can now happen at another hour brings its old hour's words along** (Jan 2): "I don't know. Late." at two in the afternoon. Whoever widens `when` or the hours of a
  call reads its lines for the night first; `ONLY=daytime ALONE=reported` lists those a traffic stop can still say by day.
- **Nobody tells a game that the computer slept** (Jan 2, Eric's report 712): Unity stops every speaker when the sound device changes, and our mixer, which every spoken line
  waits for, stood still with it. `Speaking.cs` keeps it going, `Slept.cs` notices the sleep by the clock on the wall. Check: `ONLY=woken ALONE=reported`.
- **A report is on the disk before it goes out** (Jan 2): the server refused Eric's seventh in ten minutes and his words were gone. `Net/Outbox.cs`; check: `tools/unity/doors/check.mjs`.
  And a low battery looks like lag: reports now carry the battery, the time of a picture and our own share of it, so read those before looking for a slow piece of code.
- **Something that has to be somewhere on time may not be eased there** (Jan 2): a punch was drawn 0.15 s after it landed, because three things smooth an arm one after the other: the pose's spring (`Life`), keeping
  arms out of bodies (`ArmClear`), and `NoPop`. Each had to be told that this is a blow. Photograph the picture of the hit, not the pose.
- **Do not steer the view from the officer's own yaw (Jan 2).** The rules turn him 30 times a second and the picture is drawn 60 times or more, so an easing that starts from `o.yaw` each picture runs at half speed or less: the man who slipped out was out of sight for half a second. Keep the eased angle yourself (`ScuffleLook` in Core/PlayPicture.cs), and measure from the first moment, not once it has settled.
- **A line for timing that stays in costs more than what it timed** (Jan 2): one in `Hud/Painter.cs` wrote a text for every drawing order, on a thread of its own, and in Unity
  everybody waits while memory is swept: Eric's gas pump call fell from 71 pictures a second to 27. Speed tests here missed it, as they never painted the display. Now they do, and
  `ALONE=waste node tools/unity/playcs/whole.mjs` (half a minute, on GitHub with every change to the Unity scripts) fails when a picture takes more new memory than it should.
- **Never wait for anything while the screen is dark** (Jan 2): as a shift ended the game waited for the last call's footage to be written out, 2 s of black on Eric's PC. The card of the best
  moments now comes first and everything slow happens behind it. `ALONE=shift` tells real time, not only the game's own clock, which stands still in a long picture and so never saw it.
- **Recordings that are there at once hide late voices** (Jan 2): every check here gave the sound its recordings instantly and all one length, so nobody saw that first words were eaten by the murmur in
  nearly every call and that the first radio line came up to 16 s late. `ALONE=ontime` (a minute) plays five calls with recordings of their true length that take a tenth of a second to read;
  `ALONE=talk:0/3` tells it line by line for all calls.
