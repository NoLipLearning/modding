# The menus inside Unity, and a whole shift

Every screen of the browser game: the title screen, settings, career, locker, case board, Real Calls, credits, pause, the review after a call,
the report after a shift, and the co-op lobby. Checked beside Chromium without the editor. **It has not run inside Unity yet.**

## How, and why not UI Toolkit

The split proposed Unity's UI Toolkit: every screen drawn again by hand, in a style language without grid or `::before`, and impossible to compare without a Mac.
Instead the browser game itself runs, `packages/client/src/app.ts` with its `index.html` and `styles.css`, in the engine inside Unity. A small stand-in for a web page
places everything, and the painter that already does the on-screen display paints it. Only the 3D is Unity's. So what `app.ts` does around a call comes along too:
the career and the case board after it, shifts, the daily, unlocks, saves as files. A change to the browser's menu shows up in Unity by itself.

It is not a browser. It knows what these screens use, and `game.missing()` lists every style it met and could not do; the check fails on one.

| File                                 | What it does                                                                                         |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| `bridge/game.ts`                     | The door, `globalThis.game`. It becomes `generated/game.js`, which is everything in one file         |
| `bridge/renderer.ts`                 | Stands in for the browser's renderer, since Unity draws                                              |
| `build/page.mjs`                     | Takes the page out of `index.html`, and the style sheet, at build time                               |
| `bridge/ui/dom.ts`                   | Elements, events, what the game's code asks of `document`                                            |
| `bridge/ui/css.ts`                   | Which rules count for an element. `browser.css`: what every browser adds by itself                   |
| `bridge/ui/layout.ts`, `ui/paint.ts` | Where everything goes, and the drawing orders for it                                                 |
| `bridge/ui/window.ts`                | The mouse, the keys, the wheel, drop-down lists                                                      |
| `Assets/Scripts/Menus/MenuSheet.cs`  | Paints, on a thread of its own; the clipboard, saved and opened files, pictures. No Unity types      |
| `Assets/Scripts/Menus/FilePicker.cs` | The Mac's and Windows' own "open a file" window. **Not tried on either yet**                         |
| `Assets/Scripts/Menus/MenusUnity.cs` | Knows Unity: mouse, keyboard, the picture on the screen                                              |
| `Assets/Scripts/Menus/FilmsUnity.cs` | Knows Unity: plays the films. `Shaders/Resources/Films.shader` puts them behind the page             |
| `build/films.mjs`                    | The browser's films in a form Unity can play (VP8 instead of VP9), 37 MB                             |
| `build/said.mjs`                     | "Allow it in the address bar" and the like, in words that fit an installed game                      |
| `bridge/mic.ts`                      | The microphone under a browser's names, for the browser game's own mic code                          |
| `Assets/Scripts/Mic/Moonshine.cs`    | Speech to words, with the model the browser game uses. `Listener.cs`: the two together, for the game |
| `Assets/Scripts/Mic/MicUnity.cs`     | Knows Unity: the microphone itself                                                                   |
| `Assets/Scripts/Side/Side.cs`        | A second engine beside the game that makes bodies ahead, the browser's workers. No Unity types       |
| `bridge/side.ts`, `sideWork.ts`      | Its two ends: who asks for a body, and the browser's own worker files that make it                   |
| `build/listen.mjs`                   | Fetches that model, 28 MB, one fixed version. It comes with the game, so no internet is needed       |

## What the Unity thread would change

1. `build/setup.mjs`: run `build/net.mjs`, copy `generated/game.js` instead of `play.js`, and copy `packages/client/public/menu/calls` to `StreamingAssets/menu/calls`
   (the pictures on the Real Calls cards). Then `node build/films.mjs` and `node build/listen.mjs`, which fill `StreamingAssets/menu` and `StreamingAssets/listener`.
   To the list of packages, for the listener: `microsoft.ml.onnxruntime.managed` 1.32.0 (`lib/netstandard2.0/Microsoft.ML.OnnxRuntime.dll`) and from
   `microsoft.ml.onnxruntime` 1.32.0 `runtimes/osx-arm64/native/libonnxruntime.dylib` for the Mac and `runtimes/win-x64/native/onnxruntime.dll` for Windows. If Unity
   says it misses `System.Numerics.Tensors` (9.0.0) or `System.Memory` (4.5.5), those too.
2. `Rules.cs`: `new StoreUnity(js)`, `new NetUnity(js)` and `new MenusUnity(js)` **before** `game.js` runs. Dispose them on the way out.
   For the microphone also `new Listener(new MicUnity(), Application.streamingAssetsPath + "/listener")` as `hosts.mic`; without it the game says there is none.
   And `new Side(<the text of generated/side.js>)` as `hosts.side` (copy that file along in `build/setup.mjs`). Without it medics, the K9 unit and a fire crew are made
   at the moment they drive up, and the game stands still for that: up to half a second a person on the cloud machine. `Dispose` it on the way out. What went wrong is in `Fault`.
   Player Settings need a "Microphone Usage Description", or a Mac never lets the game ask.
3. Once, when Unity is ready: `stage.begin()` as before and then `game.begin()`, which shows the title screen.
4. Once a picture: `menus.Input()`, `stage.draw(now, dt)` as before (it gives the whole game its turn), `menus.Show()`.
   While `menus.Open`, leave out `HudUnity.Show`: the display is then painted along with the page.
   That is so in a call too, as long as the "F8 Bug?" button is up. While `menus.Scene` is false a film fills the screen, and the 3D need not be drawn.
5. `Game.cs` no longer reads the mouse and keys itself: `Input()` hands all of them on, by the names a browser gives them, and the player's own key settings count.

## The check

```bash
npx tsx tools/unity/menus/check.mjs pictures            # everything, about four minutes; the pictures land in the folder
npx tsx tools/unity/menus/check.mjs pictures career     # or one part: lobby, screens [name], career, films, mic, side, together
npx tsx tools/unity/menus/check.mjs pictures whole      # ten minutes and more: whole [ride | shift | roam | horde]
```

A real browser and a player in Unity's engine do the same by mouse and keys. Everything is in the same place to half a dot (one and a half on a screen drawn 1.25 times
larger), and the dots are compared as well: what differs is the edges of letters. The career part plays the same call and the same shift on both, and the careers come out
the same; it carries a save each way as a file, and shuts the game and opens it again.
A new picture takes 100 to 200 ms to paint on the cloud machine. That happens next to the game rather than in it, and only when something changed.

The films are compared at the same moment, two seconds in. For the microphone a file with one of the officer's own lines takes the place of a voice: both mic tests,
a player who says no, and two orders in a call, understood about a quarter of a second after the key is let go.
The listener was put beside the browser's library with 36 of the game's voice lines: 22 the same to the letter, and in the other 14 it also has the end of the sentence.
The library leaves out what comes after the last whole second, so "Which way?" becomes "Which".

`together` is a call for two on the real server, a player in Unity and one in a browser: the host opens the incident video, jumps in it, stops it and closes it, and the
friend's goes along. Once with the host in Unity and once with the host in the browser.

`whole` plays from the title screen with the bot that plays like somebody new: the ride-along, a full shift to its report, ten minutes of free roam signed off with the key,
and horde mode until it is over. Both sides do the same, and every ten seconds everything is compared to the last digit. The browser gets Unity's sums (`bridge/sums.ts`) for
it, because Chromium rounds the last digit in its own way and a shift grows that into another one within two minutes. The first picture of a shift takes
three to five seconds on the cloud machine: the town and its people are built then, the same code as in the browser.

## Different from the browser

- Things are where they end up at once: a page does not slide or fade in.
- "Mute" and a few small buttons have no font in the style sheet, so a browser uses the computer's own (Arial). Unity uses Barlow.
- A tick (✓) and the newspaper's Georgia come from the computer, as in a browser. Where there is no Georgia it is Times.
- The drop-down list is drawn by us; a browser leaves that to the computer.
- The mic hears the game's own loudspeakers: a browser takes that echo away, Unity does not. Headphones are better.
- Always listening (voice commands) and the browser's own speech service are left out: both are Google's, through Chrome.
- The mic test in the settings works. In the browser it does nothing, because the button in the co-op room has the same name.

## Filming the game

`bridge/record.ts` is the `MediaRecorder` the browser game asks for (the last seconds for a bug report, "Record video", acted scenes). Unity's
side is `Assets/Scripts/Tape`: `Eye.cs` takes the finished picture from the graphics card without anybody waiting for it, `Tapes.cs` puts
picture and sound on one clock and writes them on a thread of its own, `FilmMac.cs` and `FilmWindows.cs` use the encoder the computer has
(AVAssetWriter, Media Foundation), so there is nothing to ship and nothing to license. A film is always an MP4 of 1280 x 720.

Check: `--live --story=tools/unity/stories/film.js` films a call with shots in it; `look.sh` shows the film and `sync.py` says when it flashes and
when it bangs (0.04 s apart on the Mac). A check saves to a folder of its own, never to the player's Downloads.

A clip to share is made picture by picture (`bridge/clip.ts` for the browser's `clipEncoder.ts`, `Tape/Clips.cs`): the game draws a moment, Unity
renders it without the menu, the display and the tall layout are painted on a thread of their own, and only then comes the next moment. Its sound
is a second `Mixer` that shares the recordings and keeps the film's time; `sound.ts` therefore has a list of orders for every sound card. A still is
the same with one picture. Check: `--live --story=tools/unity/stories/clip.js`.

Crash reports: `node tools/unity/stories/sentry.mjs 9377 <folder>` stands in for Sentry, and the game with
`--live --sentry=http://key@127.0.0.1:9377/7 --story=tools/unity/stories/film.js` sends it a bug video and one crash. A check takes no other address than this computer's.
