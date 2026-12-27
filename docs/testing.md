# Testing tools

Small checks that let Claude (and any AI coder) catch what a player would see or hear, built on the
parts the game already has. Plan: "Plan 12: Better testing without a Lab" (Dec 8, 2026). Everything
here is only reachable with `?test=1` in the page address or from the developer menu.

## The sound ledger

Claude can't hear, so every sound the game starts is written down as one line in the **sound
ledger**. Each line says:

| Field                               | Meaning                                                                                                                                                                                     |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `game`, `wall`                      | game time (seconds into the call) and real time when it started                                                                                                                             |
| `kind`                              | `clip` (a recorded voice line), `mumble` (no clip: the murmur, or radio static), `browserVoice` (the browser read it out), `sting` (music sting), `event` (any other sound effect, by name) |
| `speaker`                           | who said it (`officer`, `driver`, `dispatch`...) or the sound's name (`shot`, `door:open`)                                                                                                  |
| `text`, `key`                       | the words and the clip key, for speech                                                                                                                                                      |
| `bus`                               | where it went: `dry` (your own voice), `sfx` (the scene), `radio`, `music`                                                                                                                  |
| `gain`                              | how loud it was started (before the master volume)                                                                                                                                          |
| `at`, `bearing`, `side`, `distance` | where it was placed, and where that is for your ears: `bearing` in degrees clockwise from straight ahead, `side` is ahead, left, right or behind                                            |
| `muffled`                           | heard through a wall or door                                                                                                                                                                |
| `seconds`                           | how long it lasts, when known                                                                                                                                                               |

The last 2,000 lines are kept. From the test hook:

```js
__ci.sound.ledger(); // every line
__ci.sound.summary(); // this call: per speaker, real clips against fallbacks, and the fallback lines
__ci.sound.clear();
__ci.audio(); // the old short strings (clip:officer/key, mumble:driver, shot), still kept
```

A **fallback** (`mumble` or `browserVoice`) means a caption had no recorded voice. There are two
reasons: the clip is missing on disk (a real gap: voice it on the Mac), or it had not loaded yet (the
slow cloud browser, the first seconds of a session). To tell them apart, look the line's
`speaker/key` up in `packages/client/public/voice/index.json`.

The developer menu shows a **Voice check** line: "Voices this call: 41 real, 3 murmur", with the
murmured lines listed.

## The missing-voice checks

- `packages/client/test/voiceClips.test.ts` (unit, no browser, under a second): every line in
  `content/voices/lines.json` must have a clip in `voice/index.json`. Lines with a `{placeholder}`
  filled in while playing are the only ones skipped. It fails with the list of lines to voice.
- `packages/client/e2e/soundLedger.spec.ts` (browser, about 2 minutes in the cloud): a traffic stop
  on seed 2 with a few orders says no officer line that has no clip on disk. This catches lines
  written in the game's code that never made it into `lines.json`.

Known limit: the ledger does not yet tell a recorded sound effect from a synthesized one (both are
`event`), and it records what the game started, not what reached the speakers.

## Sanity rules in the chaos bot

`npm run chaos` plays every call with random inputs and no screen. Besides crashes and broken
numbers it now checks, five times a second of game time:

| Problem            | Meaning                                                                       | Fails the run?          |
| ------------------ | ----------------------------------------------------------------------------- | ----------------------- |
| `outOfMap`         | a person or a car is more than 3 m past the map's edge                        | yes                     |
| `carThroughPerson` | a car moving faster than 2 m/s has someone on their feet well inside its body | no, listed as a warning |

`carThroughPerson` is a warning because cars don't stop for people yet (ambient traffic drives
through walkers). The count tells you whether a change made it better or worse. When that is fixed,
take it out of `CHAOS_WARNINGS` in `packages/sim/src/chaos.ts` so it fails.

How long it takes in the cloud (measured Dec 8, 2026): `--runs 5 --shifts 2` is about 10 minutes
for 247 runs. For a quick look at one call, `npm run chaos -- --only traffic-stop --runs 5` takes
seconds. The big run (`--runs 200`) is for Eric's Mac.

To add a rule, add a case to `sanity()` in `packages/sim/src/chaos.ts` and a line to its unit test.

## Film (`npm run film`)

Footage of any moment of any call, with no graphics chip and nothing else to start. It is the first thing to reach for when
a change moves: do not write a new filming script.

```bash
npm run film -- traffic-stop --from 5 --for 5                       # those five seconds, as the player sees them
npm run film -- bank-heist --from 30 --for 5 --time day --view side # a camera beside the suspect
npm run film -- traffic-stop --until 'w.driver.tasedCount > 0' --for 6   # from one second before it happens
```

It writes `film-out/NAME.mp4`, `NAME.jpg` (up to twenty stills on one sheet, the second on each: look at this one) and
`NAME.json` (every event and line with its time). All the options are at the top of `tools/film/film.mjs`.

- **It jumps.** Everything before the first wanted picture is played without painting, several times faster than live.
- **It paints with Mesa**, twice as fast as the software drawing inside Chrome and sharper (`drawnBy` in
  `tools/motion/browser.mjs`; the contact sheets use it too). `DRAW=swiftshader` goes back.
- **The same command gives the same film**: the clock is held and chance is seeded, so before and after differ only by the change.
- Measured Dec 24 on a 4-core cloud machine: 5 seconds of a call (10 pictures a second) in about 30 seconds, 15 to 20 of them
  start-up, then 0.25 to 0.4 s a picture. `--fps 30` for a clip somebody will watch.

**The loops on the Real Calls cards** are filmed the same way: `node tools/film/cards.mjs [CALL]` cuts one to three moments
together and writes `public/menu/calls/CALL.webm` and its still, `CALL.webp`. A new Real Call needs a line in its `CARDS`.

**Many films at once:** write them in the pull request's description, one a line, and GitHub's machines make them side by side:

```
Film: bank-heist --from 40 --for 10
Film: every --from 5 --for 5
```

`every` is every call there is. Fetch them with
`gh api repos/NoLipLearning/modding/actions/runs/RUN/artifacts` and then `gh api .../artifacts/ID/zip > film.zip`.
A new push films again, so take the lines out when you are done. `Browser tests: yes` in the description runs the browser
tests for that pull request, on ten machines.

## Proof pictures

`npm run proof -- <scene> [<scene>...]` sets a named moment up in the real game on a fixed seed,
takes pictures from fixed spots and writes, into `proof-out/` (not committed):

- `<scene>.png`: the pictures on one sheet, labelled.
- `<scene>.json`: the voice summary (real recordings against murmurs), how many voice clips had
  loaded (`clipsReady`), and the graphics memory counts.

Before and after a change, on the same machine:

```bash
npm run proof -- taser --out proof-out/before          # on the code before the change
npm run proof -- taser --out proof-out/after --before proof-out/before
```

The second run also writes `taser-before-after.png`.

Scenes (in `packages/client/e2e/proof.spec.ts`): `person` (front, side, back, face), `taser`
(the wires, the fall, on the ground), `shot` (impact, wound close up, on the ground),
`lightbar-window` (patrol car lights beside a house, across the flash cycle), or `all`. Adding one
is a `setup` and a list of `shots`; copy an existing scene.

In the cloud each scene takes 1 to 3 minutes. Voice clips load slowly there (about 500 of 3,400 in
two minutes), so murmurs in the cloud's notes usually mean "not loaded yet", not "missing": the
unit test `voiceClips.test.ts` is the check for missing recordings.

## Do it many times

`packages/client/e2e/repeat.spec.ts` starts a fresh traffic stop call after call and, in each,
shoots the suspect in the head three times, or tases him, or does nothing. After every call it
reads the graphics memory counts. From the third call on they must stay level (within 10%); a count
that keeps climbing means something is never freed. `REPEAT=50` for a long run (default 8 calls,
about 7 minutes for the three tests in the cloud).

Known leak found by it on Dec 8, 2026: each new call leaves about 16 shapes behind, even with
nothing done (373 after call 1, 488 after call 8). Shots and tases add nothing on top. The tests
are marked as expected to fail (`KNOWN_LEAK`) until that is fixed; take the flag out with the fix.

## One thing on top of another

Most faults left are where two features meet. `tools/pairs.ts` puts a suspect in the middle of one of 27 things (getting
out of the car, being cuffed, kneeling, tased...), makes one of 39 others happen to him, and then looks for 20 seconds
for anything that can't be: two states at once, a dead man holding a gun, somebody stuck for good, a call that won't end.

```bash
node --import tsx tools/pairs.ts                 # every pair (1,053, about 10 minutes)
node --import tsx tools/pairs.ts cuffed taser    # the pairs whose names contain these words, with what happened
node --import tsx tools/pairs.ts chain 300 7     # 300 random chains of three, from seed 7
node --import tsx tools/pairs.ts people 300 7    # the same on bystanders, medics, firefighters, partners, the K9 handler
node --import tsx tools/pairs.ts twins 200 7     # a partner joins in the middle: both games must stay the same
```

A new thing a person can do goes in `DOING`, and a new thing that can happen in `HAPPENS` (`packages/sim/qa/pairs.ts`).

## Awkward players

`tools/personas.ts` plays every call as ten people who don't play it straight (does nothing, walks off mid-sentence,
shoots everybody, sprays and punches, uses every tool on the dead, Code 4 at once...). It checks that the call can still
end, and that the review, the paper and Internal Affairs say only what happened (`packages/sim/qa/lies.ts`).

```bash
node --import tsx tools/personas.ts                            # everybody on every call, about 10 minutes
node --import tsx tools/personas.ts shoots bake out.jsonl fight # one kind of player, one call, against a fighter
```

A new line in the review needs a rule in `lies.ts` for when it would be untrue.

## How everybody moves and looks (`tools/motion`)

- **The motion watchdog** plays whole calls in Node with the real drawing code, 60 pictures a second, and
  lists joints that snap, people and cars that jump, spin, vanish in view or look the wrong way:
  `BOT=chaos OUT=/tmp/motion npx vitest run --config tools/motion/vitest.config.ts watch` (`BOT`, `SEED`,
  `CALLS`, `SECONDS`, `SHARD` in `watch.run.ts`). `trace` with `CALL WHO FROM TO` prints one person picture
  by picture. It is a list to look through, not a pass or fail: people walk off for good and turn round fast.
- **Every move there is, and changes from any one to any other** (about 45 seconds):
  `SEED=1 PAIRS=60 OUT=file.json npx vitest run --config tools/motion/vitest.config.ts moves` writes how fast the
  fastest limb went in each. Over 40 rad/s somebody sees a snap. New moves go in `moveNames.ts`.
- **Backs turned and people in one another**: `OUT=/tmp/facing SHARD=0/4 SEED=2 npx vitest run --config tools/motion/vitest.config.ts
facing` (rules only, 55 calls, about 45 s in four shares) lists who talks with their back turned, who stands in whom, and when.
  Film what it finds with `--style chaos --twists random --mode random` and the same seed, or it is another call.
- **People who stop, start, turn back or swerve in one tick**: `OUT=/tmp/turns SHARD=0/4 SEED=2 npx vitest run --config
tools/motion/vitest.config.ts turns` (all four shards side by side: about 40 seconds). One line for each: call, what, who, when.
- **Contact sheets** need the still server (`npx vite --config tools/motion/vite.still.mjs --port 5182`):
  `node tools/motion/sheets.mjs --out DIR` takes every call's opening from the eye and the side and one
  moment later on, then `python3 tools/motion/tile.py DIR OUTDIR` lays them out in labelled sheets.
  `still.mjs` takes one moment of one call.
  For the quick check with each change add `--calls a,b,c` (six at most, about half a minute each). Start the still
  server again after an edit, or the pictures show the old game.
- **One building of any level**, with what stands in front cut away: `/places.html?level=neighborhood&time=day`, then `__see(x0, x1, z0, z1, h, from)` (see `preview/places.ts`).
- **The flicker test**: `sheets.mjs --flicker` draws a frozen moment again with the camera a millimetre away
  and lists the patches that change (`flicker.jsonl`). `still` must be 0, or the test itself is at fault.

## People in cars

`packages/sim/qa/carGlass.qa.test.ts` shoots at everybody who can sit in a car: each car shape, each front seat, through the side window, the
windshield and the back window, and at the door, which must stop it. `packages/client/test/carGlass.test.ts` checks that the windows in the rules
(`GLAZING` in `packages/sim/src/carGlass.ts`) are the ones that are drawn. A new or reshaped car needs its windows in `GLAZING`; those two tell you.

## The quick QA check (`npm run qa`)

Every pull request runs this before it merges. It is simulation only (no browser), runs on all cores
and takes about a minute. It has three parts:

1. **Call sweep** (`packages/sim/qa/sweep*.qa.test.ts`): the chaos bot plays the first 90 game-seconds of
   every call type once (four files, one per core) and fails on a crash, a NaN, a desync, a bad review
   or anything out of bounds. Faults found but not fixed yet are listed in `sweep.ts` (`KNOWN`).
2. **Scenarios** (`patrol.qa.test.ts`, `horde.qa.test.ts`, `calls.qa.test.ts`): calls only start when
   answered, traffic drives on the right, lights while a call rings do not start a stop, shot rioters
   fall and stay down, a taser leaves the officer able to give orders, a whole patrol shift stays sane.
3. **Existing fast tests** picked in `vitest.qa.config.ts`: traffic stops, cuffing, K9, shooting and
   ragdoll, the dead staying silent, voice lines not overlapping, and co-op sync.

To add a check, write the test, add it under `packages/sim/qa/` and keep the whole run under about 2 minutes.

## Screen checks (`tools/screens/`)

Five small bots for everything flat on the screen. They need a dev server
(`npx vite --port 5183 --strictPort` in `packages/client`) and Playwright's Chromium; pictures and
lists go to `SCREENS_OUT`. By default the 3D is switched off, which makes them about ten times faster.

| Command                                                                     | What it does                                                                                                                                        |
| --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `node tools/screens/menus.mjs [--size a,b] [--shots all]`                   | opens every menu screen by its buttons at 11 window sizes and lists cut, covered, overlapping or unreadable text                                    |
| `node tools/screens/views.mjs [--calls a,b] [--again 5]`                    | plays calls to their end and checks the pause card, review, video player and shift report the same way; also counts what each call leaves in memory |
| `node tools/screens/hudlab.mjs [--scales 1,1.5] [--snaps call:second:mode]` | draws the HUD of every call in every state and lists words that run over each other; `--snaps` saves one picture for before and after               |
| `node tools/screens/masher.mjs [--only name] [--random 3]`                  | presses the wrong key at the wrong moment, loads broken saves, and checks the player is never stuck                                                 |
| `npx tsx tools/screens/coop.mjs [--only drop,restart] [--shots 1] [--gl 1]` | two players in two pages on its own co-op server: wrong code, same names, reload, dropped line, background tab, host leaving, server restart        |
| `npx tsx tools/screens/coopCalls.mjs [--only id,id] [--gl 1 --wait 3]`      | every mission with two players in two pages: starts for both, the second player walks, no drift, the review comes up (about 5 minutes for all)      |
| `node tools/screens/reload.mjs [--only shift,daily] [--how close]`          | reloads or closes the page in the middle of a call, shift, Daily, ride-along, pause, review or report, and checks the save and the next shift       |
| `node tools/screens/hud.mjs --calls a,b`                                    | plays in the real client and compares the HUD (tool, ammo, injury, speaker) with the sim; slow                                                      |

Do not edit `packages/client/src` while one runs: the dev server reloads the page under it. Restart
the server before `hudlab` after swapping files, or it can load two copies of a module.
The quick guards are `hudOverlap`, `coopJitter`, `callToasts`, `keys`, `inputHeld` and `menuScreens` in
`packages/client/test/`.

## Listening without ears: `tools/audio-scan/`

- **Every recording:** `python3 tools/audio-scan/scan.py --out DIR` measures all 31,700 clips (dead air, cut words, holes, hiss,
  hum, clipping, level; `--sample 500` for a quick look), then `report.py DIR` lists the faults and `DIR/redo.json`, the lines
  that only a new recording can fix. `texts.ts DIR` finds the words of lines written in scripts. Numpy and ffmpeg only.
- **What reaches the speakers:** start Vite, then `node tools/audio-scan/tape.mjs --port 5173 --out DIR [scenario ...]`. It plays
  the real game on a clock of its own and renders the real sound graph frame by frame, so a slow computer records exactly what
  a player hears. `python3 tools/audio-scan/mix.py DIR/<scenario>` gives, per spoken line, how loud it is and how far it stands
  over everything else, and says if anything clips. The scenarios (`scenarios.mjs`) are whole calls with a bot, `everyEvent`
  (one of every event the rules send, from you and from a partner: which are silent?), `leaks` (what still sounds when paused,
  left or restarted) and `placement` (one sound at a time all round the listener).
- Do not edit the client while a tape runs: Vite then serves a second copy of the sound module and the taps go quiet. Record at
  48 kHz (the default): at half that the left-right panner takes 5 dB more off a voice.
