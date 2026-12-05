# Clips: measurements and browsers (plan V1)

How long Share clip takes, and where it works. Measured Dec 5 2026 with `tools/clip-samples.mjs`
(it plays each call with a simple bot, presses Share clip and times it).

## Time to make a clip

These numbers come from the cloud test machine, which has **no graphics card** (the browser draws
3D in software). A normal gaming PC or a recent laptop draws each frame many times faster, so treat
these as the worst case, not what players see.

| Graphics | Call                         | Clip length | Time to make | File size |
| -------- | ---------------------------- | ----------- | ------------ | --------- |
| Low      | Traffic stop                 | 22 s        | 101-106 s    | 8.3 MB    |
| Low      | Armed man at the gas station | 22 s        | 151 s        | 8.2 MB    |
| Low      | Bar fight                    | 22 s        | 155 s        | 8.5 MB    |
| Low      | Domestic, apartment 3B       | 22 s        | 100 s        | 8.2 MB    |
| Low      | Shoplifter                   | 22 s        | 159 s        | 7.8 MB    |
| Low      | Park streaker                | 22 s        | 136 s        | 7.9 MB    |
| High     | Traffic stop                 | 22 s        | 255 s        | 8.7 MB    |

So High takes about 2.5 times as long as Low on the same machine. The clip is drawn frame by frame
and stamped with its own time, so a slow machine only makes it take longer; the video itself is
never choppy. Since plan V3 the best-moment clip is made in the background while the review is open,
so on most machines it is ready by the time the player presses Share clip.

## Browsers

| Browser                             | How the clip is made                                        | Status                          |
| ----------------------------------- | ----------------------------------------------------------- | ------------------------------- |
| Chrome, Edge (Windows, Mac, Linux)  | WebCodecs, VP9 in a .webm file                              | Tested here (Chromium)          |
| Desktop app (Electron, plan D2)     | Same as Chrome                                              | Smoke-tested on Linux           |
| Firefox                             | WebCodecs where it has it, else the canvas recorder (.webm) | Not tested here (not installed) |
| Safari (Mac, iPhone)                | Canvas recorder, .mp4                                       | Not tested here (not installed) |
| Any browser inside an embedded page | Blocked (downloads are not allowed there)                   | Says so and offers nothing      |

If a browser can do neither, Share clip says so plainly, and the still picture of the moment is
offered instead (plan V8).

## Sample clips

Six sample clips (vertical 9:16, from six different calls) are in
`/mnt/project-files/plans/clips/` for Eric to score (plan V9). Make new ones with:

```bash
npm run build -w @ci/client
node tools/clip-samples.mjs out-folder --quality low
```
