# Today's `play.ts` inside Unity, and the on-screen display

The answer to the big question in section 1 of the split proposal (`docs/unity-split.md`, PR 608): **yes, `createPlay` runs unchanged in the
engine Unity uses.** Piece A, the on-screen display, is built on top of it. Everything was checked in the cloud with ClearScript's own V8 and
SkiaSharp on Linux. **None of it has run inside Unity yet.**

## What is where

| File                                                                        | What it does                                                                                                              |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `packages/unity/bridge/web.ts`                                              | What `play.ts` needs of a web page beyond `page.ts`: key and mouse events, the mouse lock, timers, the address, `console` |
| `packages/unity/bridge/play.ts`                                             | The door: `globalThis.play`, and `globalThis.stage` with the calls `Stage.cs` already makes                               |
| `packages/unity/bridge/hud.ts`                                              | Sends the display's drawing orders to `globalThis.hosts.hud`, and asks it how wide a text is                              |
| `packages/unity/Assets/Scripts/Hud/Painter.cs`, `Letters.cs`, `HudSheet.cs` | Paint those orders. No Unity types                                                                                        |
| `packages/unity/Assets/Scripts/Hud/HudUnity.cs`, `Assets/Shaders/Hud.hlsl`  | The only two files of it that know Unity                                                                                  |
| `packages/unity/build/fonts.mjs`                                            | Makes the font files out of the npm packages the browser game uses                                                        |
| `tools/unity/play/`                                                         | The checks                                                                                                                |

`build/rules.mjs` makes `generated/play.js` next to `rules.js`. `play.js` has everything `rules.js` has, so a game loads one or the other.

## What the Unity thread would change

1. `Rules.cs`: load `play.js` instead of `rules.js`. After it is loaded, `new HudUnity(js)`.
2. `Game.cs`: no `Step()` and no `rules.Tick` any more. `play.ts` runs the ticks itself inside `stage.draw(now, dt)`. Start a call with
   `play.start(id, seed)`, and pass on what the player does: `play.key("KeyE", true)`, `play.button(0, true)`, `play.move(dx, dy)` (mouse, in dots),
   `play.scroll(dy)`, `play.away()` (window lost), `play.loose()` (mouse let go). Codes are the browser's. For films, `play.press(json)` as before.
3. Until sounds and doors are pieces of their own, `play.view()` gives the same text `rules.tick` gave, once a picture, with all events since the last one.
4. `hud.Show()` after the stage has drawn, and `OverPicture` as the last step of `Lens.shader` (the two lines are at the top of `Hud.hlsl`).
   `Hud.cs` can go then.
5. `play.post()` holds what the bodycam does to the picture: blood on the lens, flashes, fade to black.

Good to know:

- **Errors are silent in Unity today.** ClearScript's V8 brings a `console` that writes nowhere, so `page.ts` never put its own there. `web.ts` does; give
  the engine a `host` with `Log(string)` to see them.
- **The project mixes colours in light (linear), a browser does not.** The display has to be mixed in before the picture is turned back into light, or every
  see-through panel comes out too pale.
- `setup.mjs` now also fetches HarfBuzz, which sets letters beside each other the way a browser does, and `Make.cs` knows its two files, so run `setup.mjs` once before `Make`. No `.meta` files
  are included: Unity makes them.
- The display is painted on a side thread and shown one picture late. `Show(true)` waits for it, for films.

## The checks

Needs the .NET 8 SDK (`DOTNET=<path>` if it is not on the path) and a Chromium for the comparison.

```bash
node tools/unity/play/check.mjs            # the traffic stop with its script, four drivers
node tools/unity/play/check.mjs keys 25    # every call for 25 seconds with somebody hitting every key
```

Both play in ClearScript, then play the same presses in the plain rules: the hashes must be the same. Both paint the display, and compare the pictures
with Chromium's (`OUT=<folder>` keeps them: the browser's, ours, and what differs).

Results (Dec 27, a 4-core cloud machine):

|                                       |                                                                                                                                                             |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Traffic stop, seeds 7, 8, 11, 12      | `44dd91bd`, `f0569a9f`, `4a51b1b7`, `321fc411`: the same as the plain rules                                                                                 |
| Every call, 14 seconds of random keys | 55 of 55 the same (22,186 ticks)                                                                                                                            |
| Opening                               | the engine 0.3 s, the first call 1.4 s, the next ones under 0.1 s                                                                                           |
| One picture, with the 3D handed over  | 2.4 to 3.0 ms in the middle, the slowest 1 in 100 4 to 9 ms                                                                                                 |
| Painting the display at 1920x1080     | 13.6 ms in the middle on the side thread, and only when something changed (2,985 of 14,400 pictures)                                                        |
| Display against Chromium              | 123 pictures: 1.4 to 1.8% of the painted dots off on average, 4.4% at most, all at the thin edges of letters; the furthest line of text half a dot too wide |

What is left:

- **One long picture (0.2 to 0.4 s) at the first tick on most maps.** That is the known cost of checking walk lines (`walksOf`), and the browser game has it too.
  `grill-incident` had one of 1.3 s that was not looked into.
- The big red "injured" glow is the slowest thing to paint. The display then comes a picture or two later; the game itself does not wait.
- The street props (`client/public/models/street`) are asked for by name through `host.Bytes`. The check finds them there; `setup.mjs` does not copy them yet.
- The drone, swarm and co-op displays were not compared.
- `play.ts` ran into one real fault of today's game while keys were hit at random: a shot into something at the exact middle of a map hit the sky ball,
  and every picture after it failed (`render/impacts.ts`). Fixed here, with a test. The browser game still has it.
