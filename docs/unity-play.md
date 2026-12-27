# Today's `play.ts` inside Unity: the on-screen display and the sound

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

`SLOW=<ms> WHY=<file>` on `play.dll` says which pictures were slow, and `why.mjs <file>` what they were busy with.

Both checks play in ClearScript, then play the same presses in the plain rules: the hashes must be the same. Both paint the display, and compare the pictures
with Chromium's (`OUT=<folder>` keeps them: the browser's, ours, and what differs).

Results (Dec 27, a 4-core cloud machine):

|                                       |                                                                                                                                                             |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Traffic stop, seeds 7, 8, 11, 12      | `44dd91bd`, `f0569a9f`, `4a51b1b7`, `321fc411`: the same as the plain rules                                                                                 |
| Every call, 14 seconds of random keys | 55 of 55 the same (22,186 ticks)                                                                                                                            |
| Opening                               | the engine 0.3 s, the first call 2.9 s, the next ones about 0.1 s                                                                                           |
| One picture, with the 3D handed over  | 2.4 to 3.0 ms in the middle, the slowest 1 in 100 4 to 9 ms                                                                                                 |
| Painting the display at 1920x1080     | 13.6 ms in the middle on the side thread, and only when something changed (2,985 of 14,400 pictures)                                                        |
| Display against Chromium              | 123 pictures: 1.4 to 1.8% of the painted dots off on average, 4.4% at most, all at the thin edges of letters; the furthest line of text half a dot too wide |

What is left:

- **One picture of 0.13 to 0.19 s at the first tick of a call** (it was 0.3 to 0.7 s). The rest of it is code that runs for the first time. Three things went:
  - `walksOf` and `coverPoints` (a robber looking for cover, 0.14 s in the middle of the bank heist) compared every spot with every wall of the map. Now
    only with what is beside it. The walks, the cover spots and the state after 15 seconds are the same as before in all 55 calls.
  - The dog, the ambulance, the medics and the big heads were made when they were needed, because Unity has no worker that makes them ahead.
    `ahead()` in `bridge/play.ts` makes them while the call opens. The first call therefore opens in 2.9 s and not 1.2 s; later ones in about 0.1 s.
    The 0.3 s stop when the medics walk in is gone with it.
- **The big heads.**
  `grill-incident` had one of 1.2 s more: the powder gave twenty people their big head in one picture. They now swell one after another, and only who
  is there to be seen (`render/swell.ts`); the longest left of it is 0.14 s. The browser game still has it.
- The big red "injured" glow is the slowest thing to paint. The display then comes a picture or two later; the game itself does not wait.
- The street props (`client/public/models/street`) are asked for by name through `host.Bytes`. The check finds them there; `setup.mjs` does not copy them yet.
- The drone, swarm and co-op displays were not compared.
- `play.ts` ran into one real fault of today's game while keys were hit at random: a shot into something at the exact middle of a map hit the sky ball,
  and every picture after it failed (`render/impacts.ts`). Fixed here, with a test. The browser game still has it.

# The sound (piece B)

Today's own sound code (`packages/client/src/audio`) runs unchanged. It asks a browser for an `AudioContext`; `bridge/sound.ts` is a stand-in that writes
down what was asked for, and C# mixes it the way a browser does. So every mix, echo, wobble and voice rule stays in one place, and a change in the browser
game's sound code is a change here too.

| File                                                              | What it does                                                                                                                               |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `packages/unity/bridge/sound.ts`                                  | The stand-in for Web Audio. Sends one list of orders a picture to `globalThis.hosts.sound`                                                 |
| `packages/unity/Assets/Scripts/Sound/`                            | The mixer. `Mixer.cs` has the list of orders, `Place.cs` direction and distance, `Room.cs` echo, `Shelf.cs` the recordings. No Unity types |
| `packages/unity/Assets/Scripts/Sound/SoundUnity.cs`               | The only file of it that knows Unity: gives the mix to the speakers                                                                        |
| `packages/unity/build/sound.mjs`, `packages/unity/build/hrtf.wav` | The lists beside the recordings, and how a head hears from every side                                                                      |
| `tools/unity/play/sound.mjs`                                      | The check                                                                                                                                  |

## What the Unity thread would change

1. Run `tools/unity/sounds.mjs <generated>/sound` (from PR 608, copied here), then `setup.mjs`. It copies the recordings to `StreamingAssets/sound` and fetches NVorbis, which reads them.
2. After `play.js` is loaded and **before the first call opens**: `SoundUnity.On(camera, js)`. One listener in the scene, on the same object is fine.
3. Volumes come with `play.settings(json)`, as in the browser.
4. For the menu: `play.scene('menu')`; a call sets `world` by itself.
5. For films: `On(camera, js, patient: true)`, and `Film(seconds)` gives the sound that goes with that many seconds of pictures.
6. Unity's own sounds (`Made/`, `AudioSource`s) have to go, or everything is heard twice.

Good to know:

- Sounds start 0.03 s later than asked for, because orders reach the mixer once a picture. `SoundCard.Ahead` is that number.
- A recording is read on another thread the first time it is needed, so its first use can come a moment late, as in the browser.
- About 160 MB of recordings stay in memory at most.
- The player's microphone and co-op voices are not part of this.

## The check

```bash
node tools/unity/play/sound.mjs                       # a minute of the traffic stop with its script
node tools/unity/play/sound.mjs 60 grill-incident     # any call with somebody hitting every key
UNITY=1 node tools/unity/play/sound.mjs 20            # every call in a row, Unity's mixer only
```

It plays in ClearScript, mixes in C#, hands the very same orders and recordings to Chromium's real Web Audio, and compares loudness in eight bands every
fifth of a second. `OUT=<folder>` keeps `unity.wav` and `browser.wav`; `OGG=<folder>` keeps the recordings for the next run. It needs ffmpeg.

Results (Dec 27, a 4-core cloud machine):

|                                        |                                                                                    |
| -------------------------------------- | ---------------------------------------------------------------------------------- |
| 11 calls, 13 to 60 seconds each        | 0.01 to 0.27 decibels from the browser on average, 99 of 100 moments within 2.1    |
| All 55 calls in a row, 20 seconds each | none stops; parts and memory level off (about 1,000 parts, 159 MB)                 |
| Traffic stop, seed 7                   | `44dd91bd`: sound changes nothing in the rules                                     |
| Cost                                   | 3 to 6% of one processor, 13% in the bank heist, 2.5% in the scripted traffic stop |
| Reading Ogg files                      | NVorbis gives the same samples as ffmpeg                                           |

The loudest differences are single beeps whose wave starts at another point. Chromium works out the pitch for that first moment slightly differently; nobody hears it.

What is left:

- **None of it has run inside Unity, and nobody has listened to it.**
- The comparison starts from the same orders. It proves the mixer, not that the sound code asks for the same things in the same second as in a browser.
- When the first picture is mixed, C# is still being compiled: about 0.1 s once. If that crackles, call `Mixer.Fill` a few times before the source plays.

## Where the methods and the data come from

- `Knob.cs`, `Squeeze.cs`, `Place.cs`, `Room.cs`, `Filter.cs`, `Tone.cs` and the playing of recordings in `Mixer.cs` follow Chromium's Web Audio (Blink,
  `third_party/blink/renderer`), BSD licence: "Copyright (C) 2010, Google Inc. / The Chromium Authors". Its notice has to be in the finished game's credits.
- `hrtf.wav` is made by `build/heads.mjs` from MIT's measurements of a KEMAR dummy head (Bill Gardner and Keith Martin, MIT Media Lab, 1994). Their page says
  "provided free with no restrictions on use, provided the authors are cited when the data is used in any research or commercial application"
  (https://sound.media.mit.edu/resources/KEMAR.html, read Dec 27). They are on the credits screen. It took the place of Chromium's own file, whose
  source (IRCAM) gives no clear terms. Bass was added back, because MIT's loudspeaker had little. Against Chromium with its own file: 0.21 decibels off
  on average in the traffic stop (99 of 100 within 3.0) and 0.20 in the grill call. Without the file, `Place.cs` falls back to plain left and right.
- NVorbis 0.10.5, MIT licence.
