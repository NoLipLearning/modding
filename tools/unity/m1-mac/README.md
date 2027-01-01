# M1 on the Mac, Dec 31

`claude/unity-everything` at 0b323c99, M3 Pro on battery, 640x480, no window, seed 12. On/off figures: two runs each. Costs: one capture of 600 pictures.

| Pictures a second | as is | `--old-stride` | `--old-bodies` | both | every old switch |
|---|---|---|---|---|---|
| Bar fight | 110, 110 | 128, 128 | 115, 115 | 138 (one run) | 135, 139 |
| Patrol map, driving | 84, 78 | 99, 89 | 86, 82 | 98, 99 | not run |

`--old-walk`, `--old-falls`, `--old-hands`: no clear difference. `--old-faces`: 105 and 104, so the C# faces are a gain.

Calls into C# per picture, over 1,000 pictures: Stride 51.9 in the bar fight, 37 in the bank heist, 21 in the horde; all the rest together about 15 in the bar fight. One Stride call takes about 14 microseconds, for 3 numbers or for 512. The calls that hand over the scene (`stage.ts`) are not counted, nor is the patrol map.

| ms a picture | patrol | bar fight |
|---|---|---|
| Whole picture | 12.9 | 8.8 |
| Handing the scene to Unity (of which `updateMatrixWorld` 2.0 and 1.7) | 5.96 | 4.29 |
| Small C# calls | 1.08 | 1.39 |
| TypeScript side of the C# parts | 0.87 | 0.34 |
| A6 people | 2.78 | 0.77 |
| A8 screen text and menus | 0.30 | 0.61 |
| Game rules, all B jobs | 0.40 | 0.55 |
| A4 sound | 0.37 | 0.16 |
| A7 town and cars | 0.21 | 0.19 |

The jobs are split by file name (`jobs.py`), so small differences are rough. No fire and no online play in these scenes.

Memory in the bar fight: script 146 to 178 MB, C# 146 to 159 MB, Unity 527 MB, and 381 MB of number arrays held by the script (not traced).

`ab.sh` turns parts on and off, `m-patrol.sh` with `patrol.js` times the patrol map, `m1sum.py` and `jobs.py` read a capture. They use the folders on Eric's Mac.
`walk-near-walls.patch` is a fix for `packages/native-sim/Walk.cs`: not compiled or run yet.

## The people pieces (`claude/project-thread-ldsxv4` at cfdeba31)

- `ldsxv4-fix.patch`: the two changes it needs to run in Unity once it is combined with 2e112b9a. `Sculpting.Shapes` is written in full
  (the cars brought in a namespace of the same name), and `QuickCalls.Open` answers -1 for a part that isn't a `ViewPass` (AnimalMotion),
  which then goes the ordinary way.
- `scenes/run.js`, `scenes/pull.js`: somebody at a run, and two officers each pulling a man out of the bar fight, as stories for the Unity build.
  `pull.js` wants a line in front that says who walks off with his man and whom the camera watches: `var how = { goes: 0, watch: false };`.
- `m-film.sh <builds folder> <name> <story> [switches]` films one from start to end.

`core-fix.patch`: what 9e6d33e5c (everything joined) needs to compile and to start: `GameSound.Desk.Numbers` in full, and the `QuickCalls` change above.
`scenes/hud.js` (the display on a traffic stop, wheels, notebook and pause) and `scenes/dog.js` (the police dog comes, sniffs round the car and is then shot) are the other two scenes.

`menus-fix.patch`: what d97cc644d (menus) needs to compile: `FilmFile` in Front/App means `PaidLeave.Core.FilmFile`, not the one in Tape.

`held-fix.patch`: what 58ed727d7 (moving cars) needs to compile and to start: `Side` in Cars/Paint means `PaidLeave.Three.Side`, and the `QuickCalls` change.

`views-fix.patch`: what e9e5c9b2d (who and what is shown) needs to compile and to start: `IPerson`, `Seen` and `Joint` in Views and Core/Views.cs mean the ones in `PaidLeave.People`, and the `QuickCalls` change.

`people-fix.patch`: what 966948d3d (faces and bodies) needs to compile: `Part` means `PaidLeave.Sculpting.Part` in People/Bodies, `Filter` means `PaidLeave.Three.Filter` in SculptBody.cs and FaceKit.cs.

`csharp-start-fix.patch`: what 5bf43f7b3 needs to start with `--csharp`: `Sim.Content.Read` is set in AppUnity before App is made.

`video-words-fix.patch`: on 0d4ae6871, `Core/App.cs` gives the incident video's sheet to the display. Without it the title card, captions and camera text only reach saved clips.
