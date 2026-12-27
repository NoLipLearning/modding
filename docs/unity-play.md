# Today's `play.ts` inside Unity: the on-screen display, the sound and the incident video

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

# Replays and the incident video (piece F)

Today's own film player (`packages/client/src/video/player.ts`) runs unchanged: the narrated video with its cameras, chapters, captions, slow motion, 3D
reconstruction, dashcam, security cameras, newspaper and end cards, and the best moments. It moves the same people a call does, so they, the camera, the
words and the sound arrive in Unity the way they already do.

| File                                                | What it does                                                                                                                       |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `packages/unity/bridge/video.ts`                    | The door: `globalThis.video`. Now the start of the `play.js` bundle                                                                |
| `packages/unity/bridge/videoBar.ts`                 | The buttons under the video, painted. In the browser they are a web page's (`ui/videoControls.ts`)                                 |
| `packages/unity/Assets/Scripts/Video/VideoUnity.cs` | The only file of it that knows Unity: mouse, walls out of the way, blurred faces                                                   |
| `packages/unity/build/swap.mjs`                     | Puts the painted buttons in the place of the web page's, and keeps the calls and maps in the bundle as text until one is asked for |
| `tools/unity/play/video.mjs`, `videoPage.ts`        | The check                                                                                                                          |

## What the Unity thread would change

1. After `play.js` is loaded: `var video = new VideoUnity(js, street)`, with `street` the object that holds Unity's copy of the map.
2. When a call is over: `video.Watch()`, or `video.Best()` for the best moments. `video.On` turns false by itself when the player leaves it.
3. While `video.On`, every picture: `video.Point(mouse, down)`, then `stage.draw` as in a call, then `video.Show()` right after it. The mouse has to be
   free. `video.Hot` says when to show the pointing hand. Keys go through `play.key` as always: Space, arrows, Escape.
4. `Lens.shader`, only for players who turn on blurred faces: put this into `Hud.hlsl` (shaders are the Unity thread's, so it is not in there yet), and
   `i.texcoord = Blurred(i.texcoord);` as the first step. `VideoUnity` sets both numbers. Only checked by reading.

   ```hlsl
   float4 _HudFace; // a face to blur: x, y, wide and high on the 1280x720 page
   float _HudSquare; // how large the squares are; 0 while there is none
   float2 Blurred(float2 uv)
   {
       if (_HudSquare <= 0 || _HudBox.x <= 0) return uv;
       float2 at = (uv - 0.5) / _HudBox.xy + 0.5;
       at = float2(at.x, 1 - at.y) * float2(1280, 720) - _HudFace.xy;
       if (any(at < 0) || any(at > _HudFace.zw)) return uv;
       at = (floor(at / _HudSquare) + 0.5) * _HudSquare + _HudFace.xy;
       at = float2(at.x / 1280, 1 - at.y / 720);
       return (at - 0.5) * _HudBox.xy + 0.5;
   }
   ```

5. When a call on another map opens: `video.NewStreet()`.

`play.load()` takes the calls and maps out of the bundle now and needs no `content.json`; giving it one does no harm.

Good to know:

- The walls the reconstruction takes away are found by the box they fill, because Unity's street is a copy of its own. A wall that was joined with others in
  Unity stays where it is. That is the first thing to look at inside Unity.
- The buttons sit a little lower than in the browser, where they cover the captions and the newspaper. Mark in, Mark out, Share clip and Record video are left
  out, because saving a video file needs an encoder.
- The newspaper asks for Georgia, which a Mac and a Windows PC both have. It is read from the computer, not shipped.

## The check

```bash
node tools/unity/play/video.mjs                  # five calls: jumps, pauses, other cameras, blurred faces, and every button pressed
node tools/unity/play/video.mjs bank-heist 60    # one call, 60 seconds of it with somebody hitting every key
```

It plays a call in ClearScript, watches its video there, gives the very same recording to the browser game's own player in Chromium, and compares picture by
picture the camera, the lens, every word on the page and every sound that starts. `OUT=<folder>` keeps pictures of both.

Results (Dec 27, a 4-core cloud machine): the traffic stop with its script and with random keys, the gas station robbery, the bank heist and the grill call.

|                        |                                                                                                                                                   |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| 30,000 pictures        | the same camera, lens and words in every one, blurred faces, dashcam, security cameras and reconstruction included                                |
| Sounds                 | the same ones, within a tenth of a second in three calls, 0.4 s in the grill call and 0.9 s in the bank heist                                     |
| Opening a video        | 0.02 to 0.22 s, and 0.02 to 0.39 s for its first picture                                                                                          |
| One picture            | 1.5 to 6.5 ms in the middle. The reconstruction used to stop for 0.2 s every eighth picture; now 0.03 s at most (`cutaway.ts`), same walls hidden |
| Buttons                | every one pressed: pause, next highlight, back 5 s, jumping along the bar, cameras, watch again, exit, best moments                               |
| The four traffic stops | end the same as before                                                                                                                            |

Two kinds of sounds are left out of the comparison: ears ring "once at a time" by the sound card's clock, which Chromium does not keep in step here, and
shell cases roll by dice. The newspaper was painted in Times here, because this machine has no Georgia.

Seen in both, so a fault of today's game: "PAUSED" is painted over "FREEZE FRAME", and the red heading of the press release is smeared by its own outline.

What is left:

- **None of it has run inside Unity, and nobody has listened to it.**
- Saving a clip as a file.
- Watching together in co-op: the player already has it (`film().watchState()` and `followWatch()`), the co-op piece has to send it.
- The report after a call and the list of a shift's calls are web pages in the browser game and belong to the menus. They only have to call `watch(n)` and `best()`.
- `generated/coop.js` (piece D) is a bundle of its own. To have the video in it, import `./video` there and use the plugins of `build/swap.mjs`, as `rules.mjs` does.

# Which shapes stand still

`node tools/unity/play/still.mjs 8` plays all 55 calls for 8 seconds with somebody hitting every key, and compares every shape in every picture with the
picture before: its place, its form, its paint, its copies, and whether it is seen. "Town" is everything in the map's own group (`views.level.root`).

| Map (calls)       | Town shapes that never changed | Town triangles that never changed | Changed in a picture | Handing over, without and with the town |
| ----------------- | ------------------------------ | --------------------------------- | -------------------- | --------------------------------------- |
| neighborhood (50) | 1,641 of 1,667                 | 1,418,802 of 1,422,509            | 8 on average, 25 max | 2.0 and 9.2 ms                          |
| route9 (1)        | 351 of 362                     | 162,724 of 162,988                | 3 on average, 11 max | 0.9 and 2.3 ms                          |
| apartment (3)     | 25 of 28                       | 14,867 of 14,973                  | 1 on average, 3 max  | about the same                          |
| data-center (1)   | 46 of 46                       | 43,160 of 43,160                  | none                 | 0.9 and 1.3 ms                          |

So 98 to 100 of every 100 shapes of the town can be handed over once. The other 14 maps are not the start of a call, and were not measured by themselves.

What does change in a town:

- **Always:** the smoke of the grill (its form), pictures on televisions, the old dog's belly, a parade float and jeans on a line.
- **Half of the time:** the paint of blinking and failing lights and of the cruiser's light bar.
- **When somebody does something:** doors, the car that was stopped, pieces a call takes away (`applyPieces`), its glass.

A list of names would miss the third kind in a call nobody played this way. Safer: hand every shape over once, and again whenever its place, form, paint or
visibility differs from what was handed over last.

Outside the town (people, tools, blood) nearly everything changes: about 3 of 4 shapes. Times are Node's on a 4-core cloud machine.

# Every call, to hold next to Unity

`node tools/unity/play/calls.mjs` plays each of the 55 calls, the 7 Real Calls and the horde with a test player and
takes 3 to 6 pictures of each in today's browser game. The pictures are not in git; they are in the project's files under
`unity-compare/calls/`. For every call there are

- `CALL-0385.jpg` and so on: the picture (1280 x 720) at that tick;
- `CALL.json`: `seed`, `time` (the time of day the browser gives the sky), `moments` (tick, what it shows, state hash, eye,
  yaw, pitch) and `press`, one text for every tick.

To get the same moment in Unity: `play.start(call, seed)` (for `horde`: `play.horde(seed)`), then for every tick
`play.press(press[t])` and one picture of a thirtieth of a second. After `tick` of them `play.hash()` has to be the one in
the file. The list of keys is put away in the pictures; Tab does that.

`node tools/unity/play/check.mjs calls <folder> [call ...]` does exactly this in Unity's JavaScript engine, without Unity,
and compares the display with Chromium's on the way.

## What it found

- `play.start` left out the random surprises every ordinary call has in the browser, and the looseness of falls from the
  settings. It now sets a call up as app.ts does. The old door in entry.ts got the surprises too.
- `play.start` did not know the Real Calls. It takes them now, and `play.real()` lists them.
- `play.horde(seed)` starts the horde. A horde run has no report and no video: when it is over, `play.hordeResult()` gives
  the line that the browser shows over the title screen, and keeps the best run.
- The horde's wave counter and the raccoon counter are not on the browser's canvas but beside it, as pieces of web page, so
  Unity never got them. `bridge/counters.ts` runs both files unchanged and paints what they write.
- The drone's and the data center's screens ask for letters of one width ("monospace") and got others. `Letters.cs` now
  takes Menlo (Mac) or Consolas (Windows), or else IBM Plex Mono, which the game brings along.
- The drone call (`real-drone-shoplifters`) is the one call whose hash can differ: from about tick 2100 a few ticks do. The
  sine, arctangent and so on of two versions of the JavaScript engine differ in the last digit, and the chase makes that
  bigger. Changing only that last digit in Node gives the same kind of differences, so nothing in the port causes it. Its
  file has the browser's own hash too (`browser`). Today's browsers and the co-op server have this between them as well.
- The horde's and the raccoons' counters are not in the browser pictures, because they are not on its canvas.
