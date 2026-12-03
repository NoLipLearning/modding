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
