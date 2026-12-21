# Voice Studio (VoxCPM for every voice)

`tools/voice-studio/` is a small Windows app for making the game's voices with VoxCPM2 on Eric's PC
(RTX 2070 Super), or on a rented GPU. It replaces running `Voice-Engine.cmd` in a console: the live log,
progress, pause/stop and every option are inside one window.

## First time on the PC

1. `git pull` in the game folder.
2. Double-click `tools\voice-studio\Build-Voice-Studio.cmd` once. It builds
   `Paid Leave Voice Studio.exe` with the C# compiler that ships with Windows and puts a shortcut on the
   desktop. Nothing is downloaded.
3. Open **Paid Leave Voice Studio** from the desktop. It pulls the latest game files, starts the studio
   (Python in `D:\PaidLeaveVoices\Vox2\env`, set `PD_VOX` to change it) and opens it in an Edge app window.
   Closing the window stops the studio.

## Tabs

- **Make lines**: the old engine's job (role voices), with speed mode (Standard, or Turbo = half precision,
  which the 2070 Super can do in hardware and bf16 it cannot), optional graph mode, which voices, most-heard first.
- **Cast**: a unique voice per person (the game's cast slots, `content/voices/cast.json`).
  1. *Sample everyone*: designs a voice from each person's bio, then makes 4 of their most-heard lines and a scream.
  2. *Review*: each person's face, samples and scream, with **Love** or **Redo voice** and a box for what is wrong.
     A note on Redo goes into the front of their next voice description. Every verdict and note is kept in
     `out/cast/review.json` and goes into the repo as `content/voices/cast-review.json` on Send, so a Claude
     thread can read what Eric meant and write better voice prompts. "Copy my notes for Claude" puts the same
     thing on the clipboard.
  3. *Make the rest for loved people*, then Send.
- **Scream Lab**: yelps, gasps, screams and other non-speech in any voice, with style words
  ("screaming in agony") and VoxCPM's sound tags (`[laughing]`, `[sigh]`, `[Surprise-wa]`). Keep a take as a
  person's own yelp, gasp or scream.
- **Speed**: times each mode on the same lines and offers a blind listen to check Turbo sounds as good.
- **Listen**: clips the checker flagged, to keep or redo.
- **Send & rent**: Send puts new clips in the game on a `voices/engine-<date>` branch (and removes the
  Kokoro copy of every line VoxCPM now voices). Rent packs a zip for a RunPod/Vast card; `rent-setup.sh` runs
  it there, and "Bring back" merges the results.

## How the game uses cast voices

A person with a take of a line plays it; a line they have no take of yet plays in the shared role voice
(`actorTake` in `packages/shared/src/voiceCast.ts`). A person with no scream of their own plays Eric's
recordings. `sexes` in cast.json pitches a voice when the body is the other sex (`castTone`).
The 9 traffic-stop drivers are one body with a rolled personality, so each type has its own slot:
`traffic-stop/driver#stoner` (`suspectSlot`). A type with no voice of its own falls back to the plain slot.

## Known limits

- Turbo and graph mode are untested on the real card until the Speed tab has run there.
- VoxCPM 2.0.3 needs torch 2.5 to 2.8 (newer torch removed `torch.jit.script`).
