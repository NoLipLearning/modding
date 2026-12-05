# Sound and voice audit (plan S1, Dec 5 2026)

The "confirm first" list from stage 4 of the plan, answered.

## Voice lines

- Lines the game can say: **3,202** (from `npm run voices`, which plays every call with a bot, Dec 5).
- Lines with a clip: **894**. Lines with no clip: **2,308** (they fall back to the browser voice).
  Every missing line is new since the last listing (Dec 3); 123 lines from then are no longer said.
- Before this listing, `content/voices/lines.json` was from Dec 3 (1,017 lines, all voiced), so the
  release check `npm run voices -- --check` passed while new lines from Dec 4 and 5 were unvoiced.
  The check is only as fresh as the last `npm run voices`. The Mac run must start with that listing.
- Missing by speaker:

| Speaker                                 | Lines | No clip |
| --------------------------------------- | ----- | ------- |
| driver (suspects)                       | 2,138 | 1,590   |
| civilian (bystanders, chase commentary) | 427   | 289     |
| dispatch                                | 333   | 242     |
| officer                                 | 231   | 135     |
| narrator                                | 59    | 50      |
| medic                                   | 14    | 2       |

Most of the new suspect lines come from the call generator (Dec 4), which mixes parts into new calls,
and the mood lines (W10). **Before the beta, run `bash tools/make-voices.sh`**: it makes only the
2,308 missing clips (Kokoro, free, offline once installed) and then `npm run voices -- --check` passes.

The listing now takes several hours on one core (it did not finish in 2). `npm run voices -- --part 0/4` to `--part 3/4`
(four terminals or `&`), then `npm run voices -- --merge 4`, does the same in about 1.5 hours.

### Does the voice script redo everything?

No. Each clip's file name ends in a short fingerprint of its text (for example
`aaah-i-got-shot-eae2f2`), and `tools/make-voices.sh` only makes clips whose file is missing. Changing
one line's text makes exactly one new clip. The plan's S2 (incremental pipeline) is already in place
from W8; nothing more to build there.

## Sound effects still made up in code (synthesized)

These play a made-up tone or noise because no recording exists. S5 replaces them.

| Sound                         | Where                                                                                                                                                   | Notes                                    |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| taser                         | `sfx.taser`, `toolSounds.taserArc/taserTick`                                                                                                            | `taser` sample listed but no file        |
| bullet whiz                   | `sfx.whiz`                                                                                                                                              | `whiz` sample listed but no file         |
| radio on / off                | `sfx.radio`, `sfx.squelch`                                                                                                                              | `radioOn`/`radioOff` listed but no files |
| tile footsteps                | `sfx.step('tile')`                                                                                                                                      | no `step_tile_*` files                   |
| siren                         | `setSiren`                                                                                                                                              | no recorded loop                         |
| explosion                     | `sfx.boom`                                                                                                                                              |                                          |
| bodycam off beep              | `sfx.camOff`                                                                                                                                            | fine as a beep                           |
| pepper spray                  | `sfx.spray`                                                                                                                                             |                                          |
| tyre screech, crash, car horn | `sfx.tyre`, `sfx.crash`, `sfx.horn`                                                                                                                     |                                          |
| alarm                         | `sfx.alarm`                                                                                                                                             |                                          |
| spike strip                   | `sfx.strip`                                                                                                                                             |                                          |
| gun handling                  | `toolSounds` draw, holster, slide, mag out/in, casing, guard                                                                                            |                                          |
| town sound zones              | `soundZones.ts`: 18 kinds (hum, buzz, frog, water, buoy, bass, cheer, wind, dog, tv, radio, phone, birds, gulls, crossing bell, engine, kids, crickets) | all synthesized                          |

Already recorded: gunshots and tails, thuds, cuffs, click, reload, kicks, locked door, doors and
creaks, gate, footsteps (concrete, grass, wood, carpet, road, gravel), crickets, engine, radio static.

## Licences

Every file in `packages/client/public/sfx/` is listed in `docs/asset-licenses.md` and every one is
CC0 (Kenney, OpenGameArt, Free Firearm Sound Library). The menu music is our own (synthesized by a
script). The voice clips are Kokoro, Apache-2.0. **Everything shipped today can be sold.**

## ElevenLabs terms (read Dec 5)

ElevenLabs' help centre says: "All paid plans include a commercial license, provided you're not using
Beta Services." The free plan has no commercial licence and needs "elevenlabs.io" credited. Voice
Design output is not called out separately. So: an ElevenLabs officer voice is fine to sell **only if
the clips are made on a paid plan**; otherwise use a Kokoro blend, which is already cleared.
Source: https://elevenlabs.io/docs/help-center/legal/can-i-publish-the-content-i-generate-on-the-platform

## Left for Eric

- `AGENTS.md` (and `CLAUDE.md`, which points to it) still says the officer voice is non-commercial.
  That was true of the old Piper voice, not of Kokoro. The file is Eric's rule list, so it is left
  as it is here; Eric can change that line when he picks the new officer voice (plan S3).
