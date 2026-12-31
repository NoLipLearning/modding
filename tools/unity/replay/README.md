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
