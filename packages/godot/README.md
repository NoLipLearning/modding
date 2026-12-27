# The traffic stop in Godot (first test of the desktop version)

One plain traffic stop at night: walk up, talk, tase, he falls, cuff him. It is a test, not the game: the browser
game is untouched and stays the real one.

## How it fits together

- **The rules are not rewritten.** `packages/sim` is bundled as it is (`build/rules.mjs`) and runs inside Godot in a
  small JavaScript engine (ClearScript V8). `bridge/entry.ts` is the only door between the two.
- **The picture, sound and menus are Godot's** (`scripts/`, `shaders/`). They only draw what the rules say.
- **Street, cars, people and voices are made from today's game** by `node build/all.mjs` into `generated/`, which is never
  in git. Run it again after the browser game changes.

## Commands (from this folder; needs Godot 4.8 with C# and .NET 10)

```bash
node build/all.mjs                       # makes generated/ (starts the browser game on port 5199 by itself)
dotnet build && godot --headless --path . --import
godot --path .                           # play
godot --path . -- --film --seed=12 --proof=/tmp/p.json   # plays itself, and saves every key press
node build/check.mjs /tmp/p.json         # the same presses in today's rules must end exactly the same
godot --headless --path . --export-release Windows out/windows/PaidLeavePD.exe
```

Send the whole `out/windows` folder: the `.exe` does not start without the `data_…` folder beside it. A copy that is
given to anybody else needs Godot's licence text with it.

## Not in it

Everything outside this one stop: backup and the dog are heard on the radio but not drawn, no other cars or people, no wounds
or blood, faces and mouths do not move, no co-op, no pause menu.
