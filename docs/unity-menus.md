# The menus inside Unity, and a whole shift

Every screen of the browser game: the title screen, settings, career, locker, case board, Real Calls, credits, pause, the review after a call,
the report after a shift, and the co-op lobby. Checked beside Chromium without the editor. **It has not run inside Unity yet.**

## How, and why not UI Toolkit

The split proposed Unity's UI Toolkit: every screen drawn again by hand, in a style language without grid or `::before`, and impossible to compare without a Mac.
Instead the browser game itself runs, `packages/client/src/app.ts` with its `index.html` and `styles.css`, in the engine inside Unity. A small stand-in for a web page
places everything, and the painter that already does the on-screen display paints it. Only the 3D is Unity's. So what `app.ts` does around a call comes along too:
the career and the case board after it, shifts, the daily, unlocks, saves as files. A change to the browser's menu shows up in Unity by itself.

It is not a browser. It knows what these screens use, and `game.missing()` lists every style it met and could not do; the check fails on one.

| File                                 | What it does                                                                                    |
| ------------------------------------ | ----------------------------------------------------------------------------------------------- |
| `bridge/game.ts`                     | The door, `globalThis.game`. It becomes `generated/game.js`, which is everything in one file    |
| `bridge/renderer.ts`                 | Stands in for the browser's renderer, since Unity draws                                         |
| `build/page.mjs`                     | Takes the page out of `index.html`, and the style sheet, at build time                          |
| `bridge/ui/dom.ts`                   | Elements, events, what the game's code asks of `document`                                       |
| `bridge/ui/css.ts`                   | Which rules count for an element. `browser.css`: what every browser adds by itself              |
| `bridge/ui/layout.ts`, `ui/paint.ts` | Where everything goes, and the drawing orders for it                                            |
| `bridge/ui/window.ts`                | The mouse, the keys, the wheel, drop-down lists                                                 |
| `Assets/Scripts/Menus/MenuSheet.cs`  | Paints, on a thread of its own; the clipboard, saved and opened files, pictures. No Unity types |
| `Assets/Scripts/Menus/FilePicker.cs` | The Mac's and Windows' own "open a file" window. **Not tried on either yet**                    |
| `Assets/Scripts/Menus/MenusUnity.cs` | The only file that knows Unity: mouse, keyboard, the picture on the screen                      |

## What the Unity thread would change

1. `build/setup.mjs`: run `build/net.mjs`, copy `generated/game.js` instead of `play.js`, and copy `packages/client/public/menu/calls` to `StreamingAssets/menu/calls`
   (the pictures on the Real Calls cards).
2. `Rules.cs`: `new StoreUnity(js)`, `new NetUnity(js)` and `new MenusUnity(js)` **before** `game.js` runs. Dispose them on the way out.
3. Once, when Unity is ready: `stage.begin()` as before and then `game.begin()`, which shows the title screen.
4. Once a picture: `menus.Input()`, `stage.draw(now, dt)` as before (it gives the whole game its turn), `menus.Show()`.
   While `menus.Open`, leave out `HudUnity.Show`: the display is then painted along with the page.
5. `Game.cs` no longer reads the mouse and keys itself: `Input()` hands all of them on, by the names a browser gives them, and the player's own key settings count.

## The check

```bash
npx tsx tools/unity/menus/check.mjs pictures            # everything, about four minutes; the pictures land in the folder
npx tsx tools/unity/menus/check.mjs pictures career     # or one part: lobby, screens [name], career
```

A real browser and a player in Unity's engine do the same by mouse and keys. Everything is in the same place to half a dot (one and a half on a screen drawn 1.25 times
larger), and the dots are compared as well: what differs is the edges of letters. The career part plays the same call and the same shift on both, and the careers come out
the same; it carries a save each way as a file, and shuts the game and opens it again.
A new picture takes 100 to 200 ms to paint on the cloud machine. That happens next to the game rather than in it, and only when something changed.

## Different from the browser

- The films behind the title screen and on the Real Calls cards do not play. The cards show their still picture.
- Things are where they end up at once: a page does not slide or fade in.
- "Mute" and a few small buttons have no font in the style sheet, so a browser uses the computer's own (Arial). Unity uses Barlow.
- A tick (✓) and the newspaper's Georgia come from the computer, as in a browser. Where there is no Georgia it is Times.
- The drop-down list is drawn by us; a browser leaves that to the computer.
- Saving a clip as a video, bug reports with a clip, and the microphone (mic test, talking to suspects, friends' voices) are not there. The buttons are.
