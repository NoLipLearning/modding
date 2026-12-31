# Visual port checks

Run from this directory after npm install at the root, with Node 22+ and .NET 8.
Use a shell with binary pipes such as Bash. These checks use the reference/typescript
file hashes and stop on changed inputs. Keep generated streams out of Git.

```sh
set -o pipefail
dotnet build Port.csproj -c Release && node --import tsx water.mjs | dotnet bin/Release/net8.0/Port.dll
```

A1 compares water, surface and lens buffers over three seeds. The wall, sloped
floor, push, pooled lens slots and large delta exercise the reference behavior.
Timing excludes trace transfer. Peak memory includes runtime and test overhead.
The Unity renderer still uses its existing paths. Do not enable a new default
until live, replay and paired camera checks pass in the Editor.

A2 uses real traffic-stop shotgun events. The test compares instancing matrices,
pellet suspect indices, pane centres for six bodies, front glass removal and
rewind, ordinary panel deformation and cloth slots. Times cover streaks only.

```sh
dotnet build Hits.csproj -c Release && node --import tsx hits.mjs | dotnet bin/Release/net8.0/Hits.dll
```

## A3 · listen to the two sources in Unity

Use the frozen reference for the browser capture. From the repository root
with Chromium installed for Playwright and esbuild available, run

```sh
node tools/unity/made/town.mjs artifact/town
dotnet run -c Release --project tools/unity/port-tests/Town.csproj -- artifact/town
```

The first test measures 18 sounds and a walk through the real zone locations
using the comparison script's steady loops. Its limits are 0.1 dB in absolute
level difference and 15% relative waveform error. The second test alternates
between browser PCM and freshly synthesized C# at irregular block boundaries.
It requires every sample to equal the corresponding selected source.

1. In Unity open an empty scene with an AudioListener. Add TownAudition to
   a separate empty GameObject with an unused AudioSource.
2. Set Folder to the absolute artifact/town directory. Keep Run at walk or
   enter a loop name such as phone, birds or dog.
3. Enter Play Mode and choose Play town comparison from the component menu.
   Toggle Use Browser during playback. Both sources advance on the same clock.
   Listen for changes at dusk, near zone boundaries and during menu fades.
4. Choose Stop town comparison before switching runs.

This is an isolated Editor audition. It refuses to start alongside the game.
The live level view still creates TypeScript sound zones directly. Running
the C# stream on top of those would double the ambience. Leave the live path
alone until the Editor review and a native level owner can select one source.
