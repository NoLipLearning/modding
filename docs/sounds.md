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

Rules: **CC0 or public domain only**, each source logged in `docs/asset-licenses.md`; mono, trimmed, peak
around -3 dB, m4a/mp3, under about 300 KB each and about 8 MB in total.

| Name | What it is |
|---|---|
| shot | Pistol shot, outdoors, close (3-4 variations) |
| shotTail | The echo after a shot down a street (1-2) |
| taser | Taser firing and crackling, about 1 s |
| thud | Bullet or blow hitting a body |
| cuff | Handcuffs ratcheting shut |
| click | Dry fire: trigger on an empty gun |
| reload | Pistol magazine out and in, slide release |
| whiz | Bullet passing close by |
| kick | Door kicked in: boot, splintering, slam |
| locked | Rattling a locked door handle |
| doorOpen / doorClose / doorPeek | House door opening, closing, cracking open a little |
| gateOpen / gateClose | Metal yard gate |
| radioOn / radioOff | Shoulder radio key-up chirp and squelch tail |
| step_road, step_concrete, step_grass, step_gravel, step_wood, step_carpet, step_tile | Boot footsteps on each ground (3-4 variations each) |
| ambience | Night suburb: distant traffic, crickets, hum (loop, 20-40 s) |
| engine | Car engine idling (loop, a few seconds; the game pitches it up with speed) |
| siren | Police siren wail (loop) |
| static | Radio static hiss (loop, short) |
| menuMusic | Title screen music (loop). Made by `python3 tools/make-menu-music.py`; it plays only on the menu screens, outside the bodycam mic sound |

## The big noise session (screams, grunts, crowds, props)

Eric and friends record one long session and the splitter files every take. Cue list and notes: `tools/sound-session/cues.mjs`
(89 cues, 261 takes). Read-aloud script: `npm run noise:script -- --out <dir>` (add `--priority 1` for the must-have half).
Cut a recording: `npm run noise:split -- part-a.wav --part A` (needs ffmpeg). Each take is named by cue, e.g. `taser_scream_short_2.m4a`,
mono, high-passed at 80 Hz, peaked at -3 dB, and lands in `public/sfx/` with `index.json` rebuilt. Originals go to `sound-session-out/raw/` (not committed).
The files are Eric's and his friends' own voices, so they need no outside licence.

These names have a synthesized or voice-line fallback today and need a small hook in `play.ts` / `video/player.ts` to play (the clips load but stay
unused until wired): `taser_*` (the `tased` event, replacing the synth `tasedScream`), `shot_*`/`dying_*` (shot `hit` events on a suspect),
`surrender_*`/`cuffed_*` (cuffed event, tantrum), `punch_*`/`resist_*` (fists, pat-down), `dog_*` (K9), `horde_*` (horde mode),
`crowd_*` and `scream_*` (panic near gunfire or crashes), `melon_punch`/`celery_snap`/`wet_*` (gore layers under `thud`), `taser_crackle`/`keys_jingle`/`radio_chirp_*`/`siren_mouth` (the missing taser, cuff, radio and siren recordings).
