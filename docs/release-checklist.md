# Release checklist (plan D11)

Run this top to bottom before a version goes to players, on a computer that has never had the game
on it (or a fresh user account). Tick each line. If a line fails, fix it and start that section again.
`docs/release.md` has the one command that builds and publishes a release.

## Minimum machine (plan D8)

What we tell players. This is our estimate from how the game is built, not yet measured on real
hardware, so check it on the slowest computer you can find and adjust it here.

- **Windows 10 or 11 (64-bit), macOS 12 or newer, or a current Linux.**
- **8 GB of memory.**
- **Graphics:** any card or built-in graphics from about 2017 on that supports WebGL 2
  (Intel UHD 620, AMD Vega 8, or anything newer). The title screen warns when WebGL 2 is missing.
- **About 1 GB of disk** for the desktop app (about 650 MB installed, plus saves and clips).
- **For co-op:** an internet connection, or the same home network when one player hosts.

How the game keeps up: Graphics starts on **Auto**. It picks Low, Medium or High and then steps down
after 2 seconds below 60 frames a second, and back up after 8 seconds well above it
(`packages/client/src/perf.ts`). Low draws at 60% size with no shadows or glow.

Worst view to test: daytime, on the busiest street in town looking down its whole length with
traffic, during a call with backup on scene. On a laptop with built-in graphics, the
Low preset should hold a steady picture there.

## 1. Install

- [ ] Download the installer from the release page.
- [ ] Windows: the "unknown publisher" warning appears (the app is not signed yet) and "Run anyway"
      installs it. Mac: right-click, Open, Open.
- [ ] The app opens full screen on the title screen with music. F11 switches full screen.
- [ ] The footer shows "Beta · build ..." with the commit of this release.

## 2. First time

- [ ] The anonymous numbers note shows once, and "Turn it off" turns it off in Settings.
- [ ] Settings shows the gore and blur options; the warning on the title screen names them.
- [ ] Credits & legal opens and lists every pack in `docs/asset-licenses.md`.

## 3. Tutorial and three shifts

- [ ] The ride-along plays to its end without help and teaches stopping, talking and the radio.
- [ ] Shift 1 starts with an easy traffic stop within seconds.
- [ ] Shifts 2 and 3 play to their reports. Each report has the laugh question; shift 3 also asks
      "play again tomorrow?" and the fun score.
- [ ] A call video plays from a report, with narration and subtitles.
- [ ] Rank goes up at least once and the case board shows what unlocked.

## 4. Co-op

- [ ] Online: two computers join the same room with the invite link, test the mic, play a call
      together and both see the same result.
- [ ] Same network: one player hosts in the app, the other joins by the address it shows.
- [ ] The microphone note explains why the browser asks before it asks.

## 5. Clips and files

- [ ] Saving a clip puts a .webm in Videos/Critical Incident and opens the folder.
- [ ] The save file is in the app's data folder with up to 5 backups (Settings, Save tools).
- [ ] The bug button sends a report that shows up as a GitHub issue with the app's log.
- [ ] A call file dropped in the calls folder appears under community calls and plays.

## 6. Update and uninstall

- [ ] Installing the previous version and starting it offers this version; accepting it updates.
      (Needs the public releases repo Eric decides on; until then, skip and note it.)
- [ ] The "What's new" card shows once after the update.
- [ ] Uninstalling removes the app. Saves stay in the data folder unless the player deletes it.

## 7. Score

- [ ] Eric plays it and scores it 1 to 10. Below 7 gets fixed first.
- [ ] Eric decides how and where to sell it.

| Date | Version | Who ran it | Failed lines | Score |
| ---- | ------- | ---------- | ------------ | ----- |
|      |         |            |              |       |
