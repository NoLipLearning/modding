# From a bodycam video to a Real Call

The steps, in order. Scripts do the parts that repeat. Frames, clips and captions of real people stay
in a folder outside the repository, never in it.

| Step             | What comes out                                                                                             |
| ---------------- | ---------------------------------------------------------------------------------------------------------- |
| 1. Get it        | On Eric's PC, one run of `yt-dlp`: the video (720p is enough) and its captions. YouTube refuses the cloud. |
| 2. Study it      | `npm run video -- <video> <captions.vtt>`: stamped frames, what a speech tool hears, the silences.         |
| 3. Measure it    | `python tools/measure/run.py <folder>`: every word, voice, mood, sound, move and size on one timeline.     |
| 4. Break it down | `breakdown.md` (made by step 3), a map from above, who wants what, the turning points.                     |
| 5. Write it      | The call's file in `content/real/`, and `npm run scene -- <id> --all` to read it as a script.              |
| 6. Rough it out  | People and pieces placed with `stage`; `npm run match -- <folder>` lays it beside the video.               |
| **Eric looks**   | Is it funny? Does the place look right? Nothing is voiced or modelled before this.                         |
| 7. Voice it      | All lines in one run on Eric's PC, checked with `tools/hear.py` for wrong words.                           |
| 8. Finish it     | Props, light, moves; every choice played to its end by someone who didn't write it.                        |
| **Eric looks**   | The scene as one sound file, and the side-by-side pictures.                                                |
| 9. Ship it       | The usual checks, then a pull request.                                                                     |

## Choosing a video

Short (raw bodycam of a few minutes, up to about twelve, no talk show round it), with a turn in it. The person should talk
big and end up fine. Never: a death, a minor, a sexual assault, a mental health crisis, someone badly hurt,
or a case still in court. The one exception is "Third Time Today", which Eric picked himself: the man, the town
and every word are made up, his illness is never the joke, and the player can change how it ends. A call like
it has a `serious` block, so the review, the video and the paper leave their stock jokes out.

## Studying it

- `heard.txt` and `said.txt` are two opinions of the same words. Where they differ, or a word has a
  `[?]`, play that moment. YouTube blanks out swearing; the speech tool doesn't. If it stays unclear, write
  "unclear". Don't guess.
- What to keep from it is the order, the pauses, who talks over whom, what people repeat and what they
  never answer. That is where it is funny. Note the seconds.

## Measuring it

Set up once: `python3 -m venv ~/measure`, then `~/measure/bin/pip install -r tools/measure/requirements.txt`.
On Linux MediaPipe also needs `apt-get install libegl1 libgles2`. Everything runs on your own machine and nothing is uploaded. On four cores an eleven-minute video takes about
an hour, most of it `hear`. Use `~/measure/bin/python tools/measure/run.py <folder> [steps]`; it stops and says
so whenever a person has to write something. Put the video in the folder (several overlapping pieces are fine)
with a `video.json`; the top of `join.py` shows what goes in it.

| Step     | Gives                                                          | You write first                                                        |
| -------- | -------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `join`   | one clock, a stamped picture of every second in `work/sheets/` | `video.json`                                                           |
| `hear`   | what two speech tools hear                                     |                                                                        |
| `words`  | `lines.json`: start, end and sureness of every word            | `script.tsv`: start, end, who, words, note                             |
| `voice`  | loudness, pitch, effort, pace, pauses, waits, overlaps         |                                                                        |
| `sounds` | every other sound                                              | `sounds-checked.tsv` after a first run: start, end, what, note         |
| `camera` | turn, tip, lean, shake, brightness, cuts                       |                                                                        |
| `bodies` | 17 joints per person, where a face points, brows, eyes, mouth  |                                                                        |
| `place`  | camera height, distances, sizes                                | `marks.tsv` (top of `place.py`), `place-notes.tsv`: what, value, how   |
| `mood`   | how worked up each voice is, every jump and its cause          | `acts.tsv`, `mood-checked.tsv`, `jumps-checked.tsv` (top of `mood.py`) |
| `report` | `breakdown.json`, `breakdown.md`, and every stretch left empty | `beats.tsv`: id, start, end, what; `disputes.tsv`                      |

All `.tsv` files are plain text with a tab between columns.

- **The tools are a second opinion, not the answer.** Look at every sheet yourself and write `acts.tsv` from them.
  In a struggle the speech tools invent words: listen to those seconds again in short pieces, compare with
  YouTube's captions (`captions.py <folder> <captions.vtt>` adds them as a third listener), and write `[?]` for a word nobody can make out or `(word?)` for a best guess.
- **Loud is not angry.** `mood.py` only measures how far a voice is from that person's own usual. Look at every
  jump it flags and write in `jumps-checked.tsv` whether it was real and what caused it.
- **Check a named sound on a sound picture (a spectrogram).** The listening tools took wind for a sailboat, but they were
  right about the siren. A name you can't confirm gets "guess" in its note.
- Every value says `measured`, `eye` or `guess`. Keep it that way.
- Seconds that show a licence, papers or an address go in `hide` in `video.json`: they are blacked out in the
  sheets. Leave names out of `script.tsv` notes, and never copy the folder into the repository.
- Then read "Stretches with nothing recorded" at the end of `breakdown.md` and fill what matters.

**Checking ours against it.** Record our finished scene, make a second folder from it the same way (its
`script.tsv` is our call's own lines), then `python tools/measure/compare.py <real> <ours>`. `differences.md`
lists lines missing, words changed, waits, overlaps, voices, moods, sounds, moves and camera that don't match.

The tools' licences allow a game that is sold: Whisper, faster-whisper and wav2vec2 (MIT), AST (BSD-3),
YAMNet, MediaPipe and RTMPose (Apache-2.0). Left out for theirs: audeering's emotion reader and Meta's MMS
aligner (non-commercial), YOLO from Ultralytics (AGPL).

## Writing it

- **The whole video, start to finish, in the real words** (Eric, Dec 22: rewording takes the humor out).
  Stumbles, repeats and dull lines stay. Reword a line only if it doesn't work. If the full length plays
  badly, show Eric; don't cut it yourself.
- Ours: names, faces, voices, plates, addresses, the town. No footage or sound from the video in the game.
- What really happened is the main path. The player's choices branch off it, and every branch ends properly:
  the player tases in the first ten seconds, walks off, says nothing, lets them go, never writes the ticket.
- Real words can identify a person, so a lawyer reads every Real Call before the game is sold.
- The rules of writing a scene are in `docs/scenes.md`.

## Matching the picture

`match.json` in the study folder names moments of the video and where the officer stood in ours:

```json
{
  "call": "real-table-nine",
  "shots": [
    {
      "name": "arrive",
      "frame": "frames/0014.jpg",
      "t": 6,
      "x": -10.2,
      "z": -31,
      "at": "driver",
      "pitch": -6
    }
  ]
}
```

`t` is seconds into our call, `at` a person to face (or `yaw` in degrees). Pictures land in `side-by-side/`.
Get the distances right first: people in real footage stand about a metre from the camera, much closer than
feels natural when placing them. Then light, then props. Only make a new model when the scene needs it.

## The link

The video goes in `packages/client/src/ui/realSources.ts`, which only the hidden developer menu shows. Never
put it in the call: a link names the people the call has changed.
