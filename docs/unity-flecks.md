# What flies off when something is hit, in C#

The first of the visual effects drawn by C# in the Unity version: chips, broken glass, sparks and dust. Smoke, fire, blood in
the air and water spray are still the browser's.

- **Who decides:** the shared rules and `client/render/impacts.ts`, as before: what was hit, where, the colours, the dice, and
  when a window comes down. Nothing here is ever asked by the rules, so co-op, the server and the state hash don't know of it.
- **Who draws:** `Assets/Scripts/Flecks/Flecks.cs` moves everything, `FlecksUnity.cs` draws it with two draw calls,
  `Shaders/Resources/Cloud.shader` paints dust and sparks. `bridge/flecks.ts` hands the hits over. While it is there, the
  browser's chips and puffs (`render/chips.ts`) are not made at all (`elsewhere.chips`).
- **To compare:** `--old-flecks` leaves it out.

What is better: pieces bounce off walls and furniture and come to lie flat, a window of a building comes down over its whole
size, bullets on metal and cars throw sparks, dust is soft and lit instead of solid lumps.

**Why not Unity's own particle system:** it moves with the number of pictures a second, so the pieces would lie elsewhere on a
friend's screen and in the incident video. This moves in steps of 1/120 s with dice from the hit itself.

## The checks

    node tools/unity/flecks/check.mjs      # .NET 8, a few seconds, no Unity
    npx vitest run packages/unity/test/flecks

The first plays 45 hits on each of five maps at 30, 60 and 144 pictures a second, stuttering, and not watched at all: every piece
has to end in exactly the same place, none inside anything or under the floor.

To film it in Unity, once as it is and once with `--old-flecks`: `--story=tools/unity/stories/hits.js --bare --film=<folder>`
(a wall, a stove, a car door, the cruiser's window). The log's `FLECKS` line says what it costs for each picture.

## Not yet

- Car windows still break at the spot of the shot, not over their whole size: the event does not say how large the pane is.
- Pieces bounce off the map's solid boxes, not off cars or people.
