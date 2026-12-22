# From a bodycam video to a Real Call

The steps, in order. Two scripts do the parts that repeat. Frames, clips and captions of real people stay
in a folder outside the repository, never in it.

| Step             | What comes out                                                                                             |
| ---------------- | ---------------------------------------------------------------------------------------------------------- |
| 1. Get it        | On Eric's PC, one run of `yt-dlp`: the video (720p is enough) and its captions. YouTube refuses the cloud. |
| 2. Study it      | `npm run video -- <video> <captions.vtt>`: stamped frames, what a speech tool hears, the silences.         |
| 3. Break it down | `breakdown.md`: the timeline, a map from above, who wants what, the turning points.                        |
| 4. Write it      | The call's file in `content/real/`, and `npm run scene -- <id> --all` to read it as a script.              |
| 5. Rough it out  | People and pieces placed with `stage`; `npm run match -- <folder>` lays it beside the video.               |
| **Eric looks**   | Is it funny? Does the place look right? Nothing is voiced or modelled before this.                         |
| 6. Voice it      | All lines in one run on Eric's PC, checked with `tools/hear.py` for wrong words.                           |
| 7. Finish it     | Props, light, moves; every choice played to its end by someone who didn't write it.                        |
| **Eric looks**   | The scene as one sound file, and the side-by-side pictures.                                                |
| 8. Ship it       | The usual checks, then a pull request.                                                                     |

## Choosing a video

Short (raw bodycam of a few minutes, up to about twelve, no talk show round it), with a turn in it. The person should talk
big and end up fine. Never: a death, a minor, a sexual assault, a mental health crisis, someone badly hurt,
or a case still in court.

## Studying it

- `heard.txt` and `said.txt` are two opinions of the same words. Where they differ, or a word has a
  `[?]`, play that moment. YouTube blanks out swearing; the speech tool doesn't. If it stays unclear, write
  "unclear". Don't guess.
- What to keep from it is the order, the pauses, who talks over whom, what people repeat and what they
  never answer. That is where it is funny. Note the seconds.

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
