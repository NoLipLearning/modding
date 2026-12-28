# Co-op inside Unity

Piece D of `docs/unity-split.md`. A Unity player and a browser player sit in one room, against the unchanged server; `net/coop.ts` runs as it is.
Everything was checked without the editor, in the engine Unity uses. **None of it has run inside Unity yet**, nor over the internet to the online server.

## What is where

| File                                            | What it does                                                                                                  |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `packages/unity/bridge/net.ts`                  | The stand-in for the browser's `WebSocket`, and the door: `globalThis.coop`                                   |
| `packages/unity/bridge/sums.ts`                 | Sines, tangents, their inverses and powers of e exactly as the server works them out. Without it copies drift |
| `packages/unity/build/net.mjs`                  | Makes `generated/coop.js`: everything in `play.js`, plus co-op. A game loads one or the other                 |
| `packages/unity/Assets/Scripts/Net/Sockets.cs`  | The lines to a server, on threads of their own. No Unity types                                                |
| `packages/unity/Assets/Scripts/Net/NetUnity.cs` | The only file that knows Unity: hands `Sockets` to the JavaScript, keeps the game running in the background   |
| `tools/unity/net/`                              | The checks                                                                                                    |

## What the Unity thread would change

**With the menus, load `game.js` and follow `docs/unity-menus.md` instead:** the lobby and the saves are in there, and only `NetUnity` and `StoreUnity` are still needed.
What follows is for `coop.js`, co-op without any menu, which the checks play.

1. `build/setup.mjs`: run `build/net.mjs` and copy `coop.js`. `Rules.cs`: load `coop.js` instead of `play.js`, with `new NetUnity(js)` **before** it, and dispose that on the way out.
2. Once a picture: `coop.on()` true, or a call of your own on the screen: `stage.draw(now, dt)` as before. Otherwise `coop.wait(now)`, or the lobby hears nothing.
3. For the menu: `coop.host(name, mission)`, `coop.join(code, name)`, `coop.start()`, `coop.stop()`, `coop.stepOut()`, `coop.stepIn()`, `coop.leave()`.
   `coop.state()` is JSON with all a lobby shows: the code, who is there, their ping, and `text`, a sentence for the player.
4. `coop.server('ws://192.168.1.20:8787/ws')` picks another server than the online one.

## Not in here

- Friends' voices: they are in `game.js` only (below).
- A look for the time of day per call, which `app.ts` sets from the menu's choice.

## Friends' voices

The browser game's own `net/voice.ts` runs as it is: who rings whom, distance, walls, the radio (N), mute (M). `bridge/voice.ts` is the
`RTCPeerConnection` it asks for, `Assets/Scripts/Net/VoiceUnity.cs` makes the links, and what a friend says goes into our own mixer
(`Sound/Line.cs`) like any other sound. A Unity player and a browser player hear each other.

- **The package:** Unity's own `com.unity.webrtc` 3.0.0 of September 2025, from Unity's package server. It is the newest there (looked up
  Dec 27, 2026), and it changes rarely: the version before it is from December 2024.
- **Its licence:** the Unity Companion License: free, for use with Unity only. Its `Third Party Notices.md` names Google's WebRTC and more.
  Both have to be read, and the notices put into the credits, before the game is sold.
- **To swap it:** only `VoiceUnity.cs` and one line of `Packages/manifest.json` know it. It came in with one commit.
- **It reuses the address of a closed link.** News about the old one then reaches the new one, so `VoiceUnity.cs` asks for the state itself.
- It closes itself before `OnDestroy`, so the game lets go of the links in `OnApplicationQuit`.
- A browser takes echo and hiss out of a microphone and evens out how loud people are. Unity does none of that, so headphones are better.
- With `--film` or `--speed` the microphone is a hum (`Mic/MicHum.cs`) and only this computer is asked for addresses.

`tools/unity/stories/coop.sh talk` lets two finished games hum at each other; `GUEST=browser` makes the guest a browser in Chrome.

## Saves and settings (piece E)

`localStorage` of the browser, as files in one folder: `bridge/store.ts` and `Assets/Scripts/Store`. The game's own code reads and writes it as it is.
A file is written whole beside the old one and then swapped in, so a crash mid-save leaves the old one.

1. `new StoreUnity(js)` **before** the script runs; dispose it on the way out, which writes what is still waiting.
2. `play.settings(saves.settings())` at the start and after a change. `coop.comeBack()` at the start gives the seat back after a crash; `coop.bye()` on a proper exit gives it up.
3. The career after a call, and Import and Export, are in `game.js`.

## The checks (.NET 8, no Unity)

```bash
npx tsx tools/unity/net/check.mjs                  # with a real browser: a slow line, a cut one, and Unity as the host
npx tsx tools/unity/net/check.mjs saves            # a browser's save opened here and back, and a seat got back after a crash
dotnet run --project tools/unity/net/net.csproj -c Release -- store    # torn files, and the plug pulled 40 times
npx tsx tools/unity/net/check.mjs every            # every mission, six at a time (BAD_LINE=1: over a slow line)
```

"The same" means the whole copy of the call, to the last digit, and never put right by the server. GitHub's "Unity co-op" plays every mission on Linux and
then again on a Mac and on Windows.

## Found on the way

- The **browser game** drifts from its server in the last digits, because Chromium works out most sums differently from Node. The server's resyncs put it right.
- After coming back into a call, or a resync, a medic with the stretcher could look up another way. Fixed in `sim/src/snapshot.ts`, on the Unity branch only: the live browser game still has it.
- **A game that people download gets old.** The online server updates by itself with the game branch, and only `NET_VERSION` keeps different rules apart.

## One number for the rules

`build/version.mjs` makes a number out of every rule, call and level; a comment does not change it, a rule does. Unity says it when it opens the line: `/ws?rules=53f1d723f17e`.
Today's server ignores that. Before Unity goes out, **the server would need** three things:

1. Work out the same number when it is built (`rules()` from the same file), and keep it.
2. Where a line comes in (`server.ts`, `wss.on('connection', (ws, req)`), read `rules` from the address. With another number than its own, answer the first `host` or `join`
   with the error `version` it already has, and words that fit: "There is a new version of the game. Update it to play online."
3. Let a line without a number in as today: that is the browser game, which always comes from the same server.
