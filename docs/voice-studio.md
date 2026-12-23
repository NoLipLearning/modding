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

## Finding and sorting

One bar works the same on People, Lines and Scream Lab, and remembers its settings when you change tab or reopen the app:

- **Search** looks in names, calls, bios, notes and the words of every line. While something is typed, each tab shows how
  many it has. `/` jumps to it, Esc clears it.
- **Buttons with counts** narrow the list: _Needs you_, _Pick a voice_, _Review_, _Wrong voice_, _Loved_ and so on.
- **Order**: next up first (what needs you, then most heard), same call together, most heard, newest, name.

The yellow button at the top is always the next useful step; _All steps_ holds the rest.

**Undo** (Z on the People tab) takes back the last Love, Redo or picked voice, up to 30, with all its clips. Dropped clips go
to `out/trash` (the newest 60 are kept). Undo is forgotten when the app closes; the trash is not. A damaged
`actors.json` or `tries.json` is never written over: the page says so, and `out/cast/backups` has a copy per day.

## Tabs

- **People**: a unique voice per person (the game's cast slots, `content/voices/cast.json`). _Same call together_ adds
  **Hear all**, which plays one line from each person in a call, so two who sound alike stand out. The steps, in order: 0. _Fix wrong voices_: 3 voices to pick from for anyone whose voice is the other sex. The old one stays until the pick.
  1. _Sample everyone_: designs a voice from each person's written direction (`tools/voice-studio/voices.json`:
     one short sentence with sex, age, texture and manner), then makes 3 of their most-heard lines and a scream.
  2. _Review_: the list on the left, one person on the right with their face, clips, a note box, **Redo voice** and
     **Love it**. Either one moves on to the next person and starts playing. Keys: Space plays, L loves, R redoes,
     arrows move, Enter uses the try played last. **Redo voice makes three new voices to pick from** (the model gives a different voice every time, so
     choosing by ear beats rewriting the words): as written, more relaxed, and bigger. They are made between a running
     job's clips, kept in `out/cast/tries.json`, and played with 1, 2, 3. The pick gets 3 lines and a scream by itself.
     Under _Change the direction_, buttons (age, pitch, texture, speed, attitude, more human) rewrite the direction and
     take out what it said about the same thing; the sex always comes from the game. _Start from_ borrows a loved voice of
     the same sex: only mood and speed can change then, so the two people sound related. A note on Redo is turned into words the model can act on (`note_words`:
     "too robot" asks for a real person talking, "idk" adds nothing) and added to their direction. Every verdict and note is
     kept in `out/cast/review.json` and goes into the repo as `content/voices/cast-review.json` on Send, so a
     Claude thread can read what Eric meant and write better voice prompts.
  3. _Make the rest_ for loved people.
  4. _Send to game_.
- **Lines**: every line of every person, made or not, and the shared clips made here. Play them in a row, keep or redo the
  ones the checker flagged, or redo any single line: a person's is made again right away as a new take. On the right,
  _Shared lines_ makes the role voices (officer, medic, narrator, anyone without their own recording).
- **Breakdown**: every line in the game, where it stands (made, making today, waits for a pick, made earlier in a shared
  voice, waits for a dispatch voice, not made) and what a player hears for it now (new voice, old computer voice, or
  silent: a murmur or static, with a caption). _Why these ones today?_ gives the reasons with live numbers. The table is one row per
  person, call or kind; press a heading to sort, a colour's name to filter, a row to see its lines. "Heard" counts come
  from `packages/client/public/cast/cast.json`: run `python3 tools/cast-sheet.py` after lines change.
- **Scream Lab**: yelps, gasps, screams and other non-speech in any voice, with style words
  ("screaming in agony") and VoxCPM's sound tags (`[laughing]`, `[sigh]`, `[Surprise-wa]`). Keep a take as a
  person's own yelp, gasp or scream.
- **Speed**: the _Sound test_ makes three people (those marked "too robot" first) four ways: Turbo and Standard, each with
  normal settings (cfg 2, 10 steps) and relaxed ones (cfg 1.6, 24 steps). Eric picks blind, and the winner makes every new
  voice and line. Clips already made stay as they are. Below it, the speed choice: Standard, or Turbo (half precision, which the 2070 Super can do in hardware and bf16 it cannot).
  Measured on Eric's PC: Standard 10.56 s a line, Turbo 4.78, Turbo with graph mode 46.6 (the card's memory
  fills up, so leave graphs off). The test times the modes and offers a blind listen.
- **Send to game**: puts new clips in the game on a `voices/engine-<date>` branch (and removes the Kokoro copy of
  every line VoxCPM now voices). "Copy my notes for Claude" puts the review on the clipboard. Renting is folded
  away here: it packs a zip for a RunPod/Vast card, `rent-setup.sh` runs it there, and "Bring back" merges the results.

  _Old lines on this computer_ finds recordings of words the game no longer has: it asks GitHub for the newest line list
  and refuses to guess without it. It shows every line and the space first, and only then offers to delete them, for good.
  Voices, tries, screams, voice samples, notes, Lab takes and Eric's own recordings are never on the list, and a person
  keeps the old lines until all the new ones are made. Send also leaves lines out that are no longer in the game.

**Man or woman:** the game decides, and the voice follows. Every bystander, walk-on and suspect has a fixed `sex` in
`content/incidents/*.json`, and the cast sheet copies it. A voice made for the other sex, unless its measured pitch clearly
fits after all, gets 3 new ones to pick from (_Fix wrong voices_, or _Sample everyone_). Until then the person is tagged
"wrong voice" and Send leaves them out.

The live log is the bar along the bottom; click it to open.

**New calls before they are in the game:** `python3 tools/voice-studio/next-batch.py <batch.json> <branch>` writes
`next-batch.json`. Once that is in the game branch the studio shows _Record new calls_: those lines only, call by call, in
the voices people already have; the officer's, radio and any-suspect lines in the role's shared voice. New people get three voices to pick from first; then press it again. Several batch files can go in at once, and the lists of
finished calls must go in again each time. A
line's `how` ("shouting, out of breath") goes to the model as style words over the voice; if they are heard in the clip, the
second take is made without them. A finished call from another script goes in as an extra `ready.json`, first in line. The
clips land where they always do, so Send works before or after the calls are merged. Delete the file when they are in.

**By itself overnight:** _All steps > Carry on by itself_ (or `POST /api/batch-make {"keep": true}`). When a job ends the studio
asks GitHub every 3 minutes for a newer game, reads the lists again and records what is new, without a restart. Someone with
no voice, or one of the wrong sex, gets the best of three tries (right sex, clean, words right), logged as `CHOSEN FOR YOU`
and tagged on their page; the other two stay there to pick from. A failed clip is tried twice, not all night. It keeps the PC
awake, and ends with Stop or after 6 hours with nothing new.

**Dispatch** speaks in `tools/voice-studio/dispatch.wav`, a voice designed from words (Eric, Dec 23). Sgt. Dozer is a person
like any other, with a man's voice of his own.

**Word check:** after each new clip a second program (faster-whisper, on the processor) writes down what it hears and
compares it with the script. It installs itself the first time the app opens (about 500 MB, in `Vox2\wordcheck`, never in
the voice model's folder). The bottom bar always says whether it is on, installing, off or not working, and the log of a
job says how many clips nobody listened to.

**Using less of the computer:** the _Computer use_ menu on the same bar (also on the Speed tab) caps how much of the
graphics card making voices may take: Full power, Balanced (60%), Light (35%) or Very light (15%). It works right away,
also in the middle of a clip, and is remembered. The clips come out the same, only later (about 1.7, 2.9 and 6.7 times
as long). Below full power, other programs also go first on the processor. It does not free the card's memory: before a
big game, press Stop and close the app. How it works: `Voice.brake` in `tools/voice-engine/engine.py` rests in proportion
after each small step of the model.

## How the game uses cast voices

A person with a take of a line plays it; a line they have no take of yet plays in the shared role voice
(`actorTake` in `packages/shared/src/voiceCast.ts`). A person with no scream of their own plays Eric's
recordings. `sexes` in cast.json pitches a voice when the body is the other sex (`castTone`).
The 9 traffic-stop drivers are one body with a rolled personality, so each type has its own slot:
`traffic-stop/driver#stoner` (`suspectSlot`). A type with no voice of its own falls back to the plain slot.

## Known limits

- VoxCPM 2.0.3 needs torch 2.5 to 2.8 (newer torch removed `torch.jit.script`).
