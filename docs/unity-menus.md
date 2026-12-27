# The menus inside Unity

The trial screen of piece C in `docs/unity-split.md`: the co-op lobby. Checked beside Chromium without the editor. **It has not run inside Unity yet.**

## How, and why not UI Toolkit

The split proposed Unity's UI Toolkit: every screen drawn again by hand, in a style language without grid or `::before`, and impossible to compare without a Mac.
Instead the browser game's own files run as they are: its section of `index.html`, `styles.css` and `ui/coopPanel.ts`. A small stand-in for a web page
places everything, and the painter that already does the on-screen display paints it. A change to the browser's menu shows up in Unity by itself.

It is not a browser. It knows what this screen uses, and `menus.missing()` lists every style it met and could not do; the check fails on one.

| File                                 | What it does                                                                       |
| ------------------------------------ | ---------------------------------------------------------------------------------- |
| `build/page.mjs`                     | Takes the wanted sections out of `index.html`, and the style sheet, at build time  |
| `bridge/ui/dom.ts`                   | Elements, events, what the game's code asks of `document`                          |
| `bridge/ui/css.ts`                   | Which rules count for an element. `browser.css`: what every browser adds by itself |
| `bridge/ui/layout.ts`, `ui/paint.ts` | Where everything goes, and the drawing orders for it                               |
| `bridge/menus.ts`                    | The door, `globalThis.menus`: open, close, mouse, keys. It is in `coop.js`         |
| `Assets/Scripts/Menus/MenuSheet.cs`  | Paints, on a thread of its own, and holds the clipboard. No Unity types            |
| `Assets/Scripts/Menus/MenusUnity.cs` | The only file that knows Unity: mouse, keyboard, the picture on the screen         |

## What the Unity thread would change

`var menus = new MenusUnity(js)` before `coop.js` runs, `js.Script.menus.open("coop")` for the lobby, and once a picture `menus.Show(now)` with the clock of `coop.wait` (milliseconds).
While `menus.Open`, leave out `HudUnity.Show` and give the player no input. It closes by itself when the call starts. Dispose it on the way out.

## The check

```bash
npx tsx tools/unity/menus/check.mjs pictures    # both side by side, about a minute; the pictures land in the folder
```

A real browser and a player in Unity's engine host and join each other's rooms by mouse and keys, on the real server, in four sizes of window. Everything is in the
same place, to half a dot (one and a half on a screen drawn 1.25 times larger). Under 1% of the dots clearly differ: the edges of letters.
A new picture takes about 15 ms to paint on the cloud machine, or 140 when the window changes size. That happens next to the game rather than in it, and only when something changed.

## Different from the browser

- "Mute" has no font in the style sheet, so a browser uses the computer's own (Arial). Unity uses Barlow.
- The drop-down list is drawn by us; a browser leaves that to the computer.
- The text about the microphone still says "your browser asks". Friends' voices are not in Unity yet, so testing the mic does nothing useful.

## For the other screens

Add the section's name to `thePage([...])` in `build/net.mjs`, bind its panel in `bridge/menus.ts`, and add it to the check. They also need grids with several columns,
`:nth-child`, `:last-of-type` and `:focus-within`.
