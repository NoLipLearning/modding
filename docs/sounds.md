# Sounds and voices

## Voices (tools/make-voices.sh)

`npm run voices` lists every line the game can say in `content/voices/lines.json` and `content/voices/LINES.md`.
`bash tools/make-voices.sh` (on a Mac or Linux machine with internet and Python 3.10-3.12) installs the free
Kokoro-82M voice program (Apache-2.0), downloads its voices and writes a clip per line to
`packages/client/public/voice/ai/<who>/`. Add `--again` to remake every clip. The voice for each speaker is set in
`tools/make-voices-kokoro.py`.

**Your own recordings win.** Record a line, save it as `packages/client/public/voice/mine/<who>/<file>.m4a`
(or .mp3 / .wav) with the file name from `LINES.md`, then run `npm run voices -- --index`. Lines without any
clip are spoken by the browser's voice, as before.

## Sound effects (tools/sounds.mjs)

Put recordings in `packages/client/public/sfx/` named after the sound, with `_1`, `_2`... for variations,
then run `npm run sounds`. Anything missing keeps its synthesized sound.
A sound with several takes never plays the same one twice in a row (`nextTake` in `audio/samples.ts`).
The hits, falls, crash and siren are mixed by `tools/make-hit-sounds.py`.

Rules: **CC0 or public domain only**, each source logged in `docs/asset-licenses.md`; mono, trimmed, peak
around -3 dB, m4a/mp3, under about 300 KB each and about 8 MB in total.

| Name                                                                                 | What it is                                                                                                                                                                                                     |
| ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| shot                                                                                 | Pistol shot, outdoors, close (3-4 variations)                                                                                                                                                                  |
| shotTail                                                                             | The echo after a shot down a street (1-2)                                                                                                                                                                      |
| taser                                                                                | Taser firing and crackling, about 1 s                                                                                                                                                                          |
| thud                                                                                 | Bullet or blow hitting a body                                                                                                                                                                                  |
| punch / swing                                                                        | A fist landing; an arm through the air (all there is to hear of a miss). `audio/fistSound.ts`                                                                                                                  |
| fallBin / fallCar / fallFence / fallWater                                            | A body landing on that instead of the ground. Which one: `audio/fallSurface.ts`, by the tag of the thing in the level                                                                                          |
| carCrash                                                                             | A car into something hard, louder with speed                                                                                                                                                                   |
| cuff                                                                                 | Handcuffs ratcheting shut                                                                                                                                                                                      |
| click                                                                                | Dry fire: trigger on an empty gun                                                                                                                                                                              |
| reload                                                                               | Pistol magazine out and in, slide release                                                                                                                                                                      |
| whiz                                                                                 | Bullet passing close by                                                                                                                                                                                        |
| kick                                                                                 | Door kicked in: boot, splintering, slam                                                                                                                                                                        |
| locked                                                                               | Rattling a locked door handle                                                                                                                                                                                  |
| doorOpen / doorClose / doorPeek                                                      | House door opening, closing, cracking open a little                                                                                                                                                            |
| gateOpen / gateClose                                                                 | Metal yard gate                                                                                                                                                                                                |
| radioOn / radioOff                                                                   | Shoulder radio key-up chirp and squelch tail                                                                                                                                                                   |
| step_road, step_concrete, step_grass, step_gravel, step_wood, step_carpet, step_tile | Boot footsteps on each ground (3-4 variations each)                                                                                                                                                            |
| ambience                                                                             | Night suburb: distant traffic, crickets, hum (loop, 20-40 s)                                                                                                                                                   |
| engine                                                                               | Car engine idling (loop, a few seconds; the game pitches it up with speed)                                                                                                                                     |
| siren                                                                                | Police siren wail (loop). A wav, because an m4a leaves a gap where a loop joins. `audio/carAudio.ts` places it, bends its pitch as it goes by and halves it under talk                                         |
| static                                                                               | Radio static hiss (loop, short)                                                                                                                                                                                |
| w_shot, w_grunt, w_yelp, w_taser_scream, w_dying, w_gasp, w_scream                   | A woman's pain sounds (AI-made with ElevenLabs, Dec 20; see `audio/voiceTone.ts` for which man's sound each stands in for). A woman with no sound of her own for a moment plays the man's recording pitched up |
| menuMusic                                                                            | Title screen music (loop). Made by `python3 tools/make-menu-music.py`; it plays only on the menu screens, outside the bodycam mic sound                                                                        |

## The big noise session (screams, grunts, crowds, props)

Eric and friends record one long session and the splitter files every take. Cue list and notes: `tools/sound-session/cues.mjs`
(89 cues, 261 takes). Read-aloud script: `npm run noise:script -- --out <dir>` (add `--priority 1` for the must-have half).
Cut a recording: `npm run noise:split -- part-a.wav --part A` (needs ffmpeg). Each take is named by cue, e.g. `taser_scream_short_2.m4a`,
mono, high-passed at 80 Hz, peaked at -3 dB, and lands in `public/sfx/` with `index.json` rebuilt. Originals go to `sound-session-out/raw/` (not committed).
The files are Eric's and his friends' own voices, so they need no outside licence.

Recordings made so far (Dec 13): Part A (11 sounds) and Part B's 18 sounds from the short list (cues 18-46), 2 takes each, 80 clips. The later ones in Part B were found by word timestamps plus loudness and the cadence of the spoken slate, so a take can be off by a breath; replace any that sounds wrong by re-running `cut.py` with a corrected plan.
`tools/sound-session/slates.py` finds the spoken slates (local Whisper, `pip install faster-whisper`, nothing is uploaded) and
`tools/sound-session/cut.py` cuts, denoises (high-pass + afftdn tuned to the recording's own noise floor), scores (signal-to-noise, clipping, length), keeps the best 2 takes per sound
and normalizes to -3 dB peak. Part A all matched by order; for Part B the plan was written by hand from the slate listing.

Wired in the game (`sfx.voice(names)` in `audio/sfx.ts`, silent when no recording exists; hooks in `play.ts`): suspect shot = `shot_gasp`/`shot_cry`/`pain_*`;
punch or shove lands = `hit_grunt_*`/`hit_yelp_sharp`/`punch_taken`; a suspect's punch swing = `punch_effort`; takedown = `winded_gasp` (or `resist_grunt` when it fails);
someone goes down = `dying_groan`/`winded_gasp`; you get hit = `officer_hurt`; cuffs = `cuffed_sigh` (the 1-in-20 spin = `cuffed_spin_wheee`/`cuffed_tantrum`); tased = `taser_scream_*`/`taser_mama` plus `taser_stutter`
(instead of the synthesized scream); shooter surrenders = `surrender_*`, flees = `fear_squeal`/`fear_gasp`; a suspect sees the gun (mood 'gun') = `fear_gasp`/`fear_nervous_laugh`; K9 arrives or alerts = `dog_bark`.
Still unwired (no game event to hang them on yet): `partner_shot_me` (friendly fire), `dog_bitten_scream` (K9 bite).
