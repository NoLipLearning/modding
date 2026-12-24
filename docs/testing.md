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
