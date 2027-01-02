# The traffic stop in Unity (a test next to the Godot one)

One plain traffic stop at night: walk up, talk, tase, he falls, cuff him. It is a test to compare engines, not the
game: the browser game is untouched and stays the real one.

## How it fits together

- **The rules are not rewritten.** `packages/sim` is bundled as it is (`build/rules.mjs`) and runs inside Unity in a
  small JavaScript engine (ClearScript V8). `bridge/entry.ts` is the only door between the two.
- **The picture, sound and menus are Unity's** (`Assets/Scripts`, `Assets/Shaders`). They only draw what the rules say.
- **Street, cars, people and voices come from today's game**, exported by `packages/godot/build/all.mjs`. They are
  never in git; `build/setup.mjs` puts them in place and downloads ClearScript.

## Commands (from this folder; needs Unity 6000.3.31f1 with a licence active)

```bash
node build/setup.mjs <exported folder> [folder with bold.ttf and text.ttf]
U=<Unity program>; $U -batchmode -quit -projectPath . -executeMethod PaidLeave.Make.Place     # puts the scene together
$U -batchmode -quit -projectPath . -executeMethod PaidLeave.Make.Mac --to <folder>            # or .Windows
```

`--native` after `.Mac` or `.Windows` makes the C# into machine code first (IL2CPP; needs that part of Unity and a C++ compiler). Only for `--csharp`.
`--development` makes the only kind of build that `--trace-states` works in. It listens on the network, so Windows may ask about its firewall.

The same three are in the editor under the "Paid Leave PD" menu. The built game understands:

- `--film=<folder> --proof=<file> --seed=12`: plays itself, saves pictures, sound and every key press
- `--speed=<file>`: plays itself as fast as it can and writes down the frame rate (with `--csharp` too, where `--quality=low|medium|high|ultra` picks the graphics; `--card` begins behind the loading card and counts from when it is gone, as in play)
- `--csharp --trace-states=<file>`: in a build made with `--development`, writes down what the graphics card had to make, for `states/` (see `Core/ReadyUnity.cs`); `--cold` starts without it, `--ready-at-once` makes all of it before the first picture and says how long that took
  - `states/WindowsPlayer-Direct3D12.graphicsstate` was written down on the PC on Jan 1: in a fresh build it cut the stop at the first shot from 150 to 33 ms. A paint or shader that changes later only makes it help less; then write it down again
- `-batchmode -nographics --check --check-out=<file>`: the fixed script for all four drivers

`node build/check.mjs <proof file>` plays the same presses in today's rules: they must end exactly the same.

## Not in it

Backup and the dog are heard on the radio but not drawn, no other cars or people, no wounds or blood, faces and mouths
do not move, no co-op, no pause menu.
