# Unity: which pieces can be built side by side

A proposal (Dec 27), read from the Unity branch at `c33c76e4b` and `docs/unity-port.md`. **Nothing in here is started.** The
Unity thread (PR 607) has to agree to section 1 first.

## The main idea

Today's code does not have to be written again piece by piece. It needs Unity to stand in for the parts of a web page it
leans on. `bridge/page.ts` and `Canvas.cs` already do that for the canvas, and `stage.ts` for three.js. Each piece below is one more
stand-in, so each has a clear edge: on one side today's file, unchanged; on the other one C# class.

Tried in the cloud: today's whole on-screen display (`drawPlayHud`) ran unchanged on `bridge/page.ts` for 900 ticks of the traffic
stop. A picture is about 130 drawing orders and takes 0.17 ms to write down in Node. Painting it in Unity was not timed.

The cloud can run the same engine Unity uses: ClearScript 7.5.1.1 and SkiaSharp both have Linux versions. So "without the
Unity editor" below means: the piece's C# (no Unity types) and its TypeScript run together in a small .NET program, beside a real browser.

## 1. To agree with the Unity thread first (its own files, about one sitting)

1. **Run today's `play.ts`, not a copy of it.** `entry.ts` and `stage.ts` rebuild parts of `createPlay` by hand (events, hands, hits). If
   they call `createPlay` instead, the display, hints, event sounds, co-op and drone modes come along, and every piece below plugs
   into something real. This is the one big decision. If the answer is no, pieces A, B and D each need their own hand-written hook.
2. **One door per piece.** A piece is `bridge/<name>.ts` plus `Assets/Scripts/<Name>/`. The TypeScript finds its C# side as
   `globalThis.hosts.<name>`; `Game.cs` puts it there with one line per piece. Only the Unity thread edits `Game.cs`, `Stage.cs`, `Rules.cs`,
   `entry.ts`, `stage.ts`, `page.ts`, the scene and the project settings.
3. **C# in a piece has no Unity types**, except one thin file `<Name>Unity.cs` that hands the result to Unity. That is what makes the cloud check possible.
4. **Real timers.** `setTimeout` and `setInterval` in `page.ts` do nothing today. Co-op, menus and sounds need them, run from `Update`.
5. **`content.ts` stand-in** in `build/rules.mjs`: it reads its files with Vite's `import.meta.glob`, which the Unity bundle does not have.
   Co-op and the video import it.
6. **The painter out of `Canvas.cs`**: the part that runs orders on SkiaSharp into its own file without Unity types (it only uses `Mathf` and `Debug`), and
   a list of fonts instead of one. The Unity thread does this split, then hands the new file to piece A.

## 2. The pieces

### A. On-screen display

- **Goal:** everything in `hud/` on the screen, exactly as in the browser, in place of `Hud.cs`.
- **Owns:** `bridge/hud.ts`, `Assets/Scripts/Hud/`, the painter file from point 6.
- **Interface:** in: the `ctx` that `render/renderer.ts` hands out, which is a `Canvas` of `page.ts`. Out: one see-through 1280 x 720 picture
  (drawn at the screen's own size) per frame. Also gives `measureText` real widths; it guesses today, which breaks captions in the wrong place.
- **Check:** same tick, same orders, painted by Chromium and by SkiaSharp, compared dot by dot; time per picture.
- **Watch out:** painting and uploading a full picture every frame costs time. Measure first; if needed paint only when the orders change.

### B. Sound

- **Goal:** all sounds, the mix, the radio band, ducking, the rooms, who speaks when.
- **Owns:** `bridge/sound.ts`, `Assets/Scripts/Sound/` (replaces `Sound.cs`), `Assets/Scripts/Made/` (done: 107 sounds and the town's 18 loops).
- **Interface:** in: the names that `audio/sfx.ts`, `samples.ts`, `clips.ts` and `speech.ts` export, with the browser half replaced by orders
  (play this file or made sound, here, this loud, on this bus). Out: played sources; for a line, its samples to `stage.speak` for the mouth.
- **Check:** the sound ledger (`audio/ledger.ts`) of a whole call, line for line against the browser; the mix itself by loudness in eight bands, as `tools/unity/made/` does.

### C. Menus, settings and reports

- **Goal:** every screen of section 6 of the port list.
- **Owns:** `bridge/menus.ts`, `Assets/Scripts/Menus/`, `Assets/UI/`.
- **Interface:** `ui/*.ts` keep their logic and talk to a small stand-in for the page's elements (text, class, click, input). That stand-in keeps a Unity
  UI Toolkit tree in step. `index.html` and `styles.css` are turned into UI Toolkit files by a script, not by hand.
- **Check:** click through every screen in Chromium and in the stand-in; both trees must have the same text, classes and state.
- **Watch out:** the hardest piece. UI Toolkit has no grid, no `::before` and only simple animations; the style sheet has 45, 9 and 8 of those among about 640 rules. **How it looks can
  only be judged in Unity.** Start with one screen (settings) before promising the rest.

### D. Co-op

- **Goal:** a Unity player and a browser player in one room, against the unchanged server.
- **Owns:** `bridge/net.ts`, `Assets/Scripts/Net/`.
- **Interface:** a stand-in for the browser's `WebSocket` (open, send, message, close) over .NET's own; `net/coop.ts` runs unchanged on top.
- **Check:** complete in the cloud: the real server, one real browser and one .NET player in the same call; the same `stateHash` at the end, with lag and a dropped line put in on purpose.
- **Later, on its own:** friends' voices (`net/voice.ts`). They need WebRTC, which is an extra Unity package.

### E. Saves and settings on disk

- **Goal:** saves, settings, export, import, and bringing a browser save over.
- **Owns:** `bridge/store.ts`, `Assets/Scripts/Store/`.
- **Interface:** a stand-in for `localStorage` (and the few other stores `saves.ts` uses) that writes files safely: first a new file, then swap.
- **Check:** complete in the cloud: a save written by the browser opens there and the other way round; pulling the plug mid-write loses nothing.

### F. Incident video

- **Goal:** the narrated video after a call, with its cameras, chapters and words.
- **Owns:** `bridge/video.ts`, `Assets/Scripts/Video/`.
- **Interface:** `video/player.ts` runs unchanged. It draws through the same `views` as the game, so `stage.ts` must be able to hand over a picture from any camera, with its lens
  look (bodycam, security camera, dashcam). What is written over it goes through A, its sounds through B.
- **Check:** the same recording in both: per frame the same camera, the same words, the same sounds. The picture itself only in Unity.
- **Later, on its own:** saving a clip as a file. It needs a video encoder; which one is a licence question.

## 3. Order

| When                              | What                                      | Why                                                                  |
| --------------------------------- | ----------------------------------------- | -------------------------------------------------------------------- |
| Now, Unity thread                 | Section 1                                 | Everything plugs into it                                             |
| First, three threads side by side | A display, B sound, D co-op               | They share no files, and nearly all of it can be proven in the cloud |
| Beside them, small                | E saves                                   | A short job; the menus need it                                       |
| Next                              | C menus (one screen first, then the rest) | Needs E and real timers; its look needs somebody at Unity            |
| Last                              | F video                                   | Needs A, B and the change to `stage.ts`                              |

**Better left with the Unity thread:** keys and mouse (small, sits in `Game.cs`), the town and other places, shaders, and speed. They all change
`Stage.cs` or `stage.ts`, or can only be judged on a real screen.

**Every piece still needs a last look in Unity on Eric's Mac**: one short check each, not a long run.
