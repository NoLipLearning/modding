# Replays, online play, mic and editor: old code against C#

`sh tools/unity/replay/check.sh [part…]` runs the old TypeScript and the C# on the same input and compares every value.

- `parts/<name>.mjs` calls `pinned(...)` on every old file it covers (it stops if one is not what it is on
  `reference/typescript`), runs the old code and `put`s cases: what went in, what came out.
- `parts/<Name>.cs` holds a class with the part's name that implements `IPart` and runs the C# on the same input.
- `tape(call, seed)` in `kit.mjs` gives the recording, review and plan of a call played by the chaos bot (kept in `artifact/`).
- `lib/Lib.csproj` compiles the Unity-free files the way Unity does: C# 9, netstandard2.1. Files called `*Unity.cs` and
  `*Host.cs` hold the Unity side and are left out, so those **need a Unity check**.

Rules of the port: same names and same numbers as the old file, in one system at a time (never one small C# call per
item from the script engine). A fault in the old code is copied and listed in `docs/csharp-old-faults-replay-net.md`.

The whole player (`player`) runs the real `video/player.ts` with everything round it faked (`stand.mjs`) and writes down
each thing it asks for, in order: 23 videos, buttons, clips and reels. `ONLY=shop` runs the cases with that in their name,
`TIME=1` also says what one picture takes. Outside Unity, on one machine, one picture's decisions took about 0.12 ms in
C# and 0.13 ms in the old code (whose number includes writing the log). The C# makes about 26 KB of garbage a picture.
That is the video's own thinking only: drawing the people, the street and the sound is not in it.

`onlineRules` and `videoRules` run on the real rules in C# (`Assets/Scripts/Rules`), through `Online/SimRules.cs` and
`Replay/Player/VideoRules.cs`. On Dec 31 the calls could not be loaded in C# yet, so `onlineRules` and the `call` half of
`videoRules` stop there; the headlines and the dirt on the lens already match. `RulesDir=<folder>` builds with another copy of the rules.
