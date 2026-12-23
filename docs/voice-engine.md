# Voice engine (faster VoxCPM2 voices, with a live log)

Plan 17 steps 0 to 3, plus the "send to game" part of step 6. Runs on Eric's Windows PC with the existing
VoxCPM2 install in `D:\PaidLeaveVoices\Vox2` (the same one Voice Studio and PD-Vox.py use).

**Start it:** double-click `tools\voice-engine\Voice-Engine.cmd` in the game folder and pick a number.

| Pick | What it does                                                                                                                                                                  |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Shows how many lines still need a voice. Makes nothing.                                                                                                                       |
| 2    | Speed test: 30 lines made the old way and the new way with the same seeds. Says how much faster it is and whether the audio is identical. Clips go to `golden\` to listen to. |
| 3    | Makes 20 lines, as a quick try.                                                                                                                                               |
| 4    | Makes every missing line. Safe to close and start again: finished lines are kept.                                                                                             |
| 5    | Copies finished clips into the game, rebuilds the voice list, saves them on a `voices/engine-<date>` branch on GitHub and opens the pull request page.                        |
| 6    | Installs and tries the word check. It also installs itself the first time it is needed.                                                                                       |
| 7    | Opens the live page for the last run.                                                                                                                                         |

## Live log

While it works, a page opens at http://127.0.0.1:8765. It shows the line being made, lines done and left,
lines per minute, time left, where the time goes (generate, save, check, encode), the last clips made
(with players) and a **Needs a listen** list with Keep and Redo buttons. Pause and Resume buttons are at the
top. The console shows the same log, and it is saved to `D:\PaidLeaveVoices\Engine\engine.log`.

## Why it is faster without losing quality

Same model, same voice reference clips (`Vox2\GameBatch\references\<voice>.wav`), same settings
(cfg 2.0, 10 steps, the PD-All.py seed rule: crc32 of the line key). Nothing quality-related is turned down. The speed comes from:

1. **Fewer lines.** Only lines in today's game list (read straight from the game branch on GitHub) that have
   no VoxCPM clip yet. Dispatch is VoxCPM too (Eric, Dec 23). Lines already made by PD-All.py in
   `Vox2\GameBatch\wav\<voice>\<key>.wav` are reused by option 5, not remade. On Dec 20 that was 7,130 of the
   7,397 lines the game needs, leaving 267 to make. One take per line.
2. **No repeated work.** The model loads once. Each voice's reference clip is encoded once and reused,
   instead of once per line. Option 2 proves the audio comes out identical.
3. **No waiting.** Saving, checking and m4a encoding run on two background threads while the graphics card
   starts the next line.
4. **A checker instead of extra takes.** Every clip is checked for silence, clipping, wrong length and a
   cut-off ending, and speech-to-text compares the words to the script. A failed clip gets one
   automatic retake with a new seed; if that fails too it goes on the Needs a listen list and is held back
   from the game until Eric keeps it. The speech-to-text (`listener.py`) runs as a program of its own from
   `Vox2\wordcheck`, so installing it can never change the voice model's Python; its log is `log.txt` there.
   To start over, close the app and delete that folder.

## Files (in `D:\PaidLeaveVoices\Engine`, set `PD_VOICE_OUT` to move it)

`<voice>\<key>.wav` and `.m4a` (the clips), `.sig` (proof a clip matches today's text, voice and settings),
`engine.log`, `status.json` (what the page shows), `flagged.json` (needs a listen), `kept.json`,
`attempts.json` (retake seeds), `bench.txt` and `golden\` (speed test).

## For coders

`python tools/voice-engine/engine.py run --fake --out <tmp> --limit 30 --no-page --exit-when-done` tests the
whole pipeline with a beep instead of the model (no GPU). `PD_FAKE_BAD=2` makes some takes silent to exercise
retakes and the listen list. The old way (PD-All.py) took about 8.8 s per clip on the RTX 2070 Super (7,567 clips in 18.5 h). Not used on
purpose: `optimize=True` (needs Triton, not on Windows) and fp16 (changes the sound). Still to do from plan 17: step 4 (batched Nano-vLLM engine trial under WSL2),
step 5 (rented card, needs Eric's OK) and the rest of step 6 (a packaged app window). Ordering by how often a
line is heard in play is not built: lines go officer, civilian, driver, medic, narrator, in the game's order.
