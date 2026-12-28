# What flies off when something is hit, in C#

The visual effects drawn by C# in the Unity version so far: chips, broken glass, sparks, dust, and blood in the air. Smoke, fire
and water spray are still the browser's.

- **Who decides:** the shared rules and `client/render/impacts.ts`, as before: what was hit, where, the colours, the dice, and
  when a window comes down. Nothing here is ever asked by the rules, so co-op, the server and the state hash don't know of it.
- **Who draws:** `Assets/Scripts/Flecks/Flecks.cs` moves everything, `FlecksUnity.cs` draws it with two draw calls,
  `Shaders/Resources/Cloud.shader` paints dust and sparks. `bridge/flecks.ts` hands the hits over. While it is there, the
  browser's chips and puffs (`render/chips.ts`) are not made at all (`elsewhere.chips`).
- **To compare:** `--old-flecks` leaves it out.

What is better: pieces bounce off walls and furniture and come to lie flat, a window of a building comes down over its whole
size, bullets on metal and cars throw sparks, dust is soft and lit instead of solid lumps.

**Blood in the air:** `gore.ts` decides who bleeds, where and how much (and `amount()`, the player's own setting), then hands it to
`impacts.blood` instead of its dots. The drops fly as wet drops with a fine mist, stop at the first wall or floor, and
`Landed` tells `gore.ts` where: it puts its usual marks there, streaked the way the drop flew. Wounds, pools and the drops on the
lens are untouched. Marks appear when the drops arrive, up to four on walls for each picture.

**Why not Unity's own particle system:** it moves with the number of pictures a second, so the pieces would lie elsewhere on a
friend's screen and in the incident video. This moves in steps of 1/120 s with dice from the hit itself.

## The checks

    node tools/unity/flecks/check.mjs      # .NET 8, a few seconds, no Unity
    npx vitest run packages/unity/test/flecks

The first plays 45 hits on each of five maps at 30, 60 and 144 pictures a second, stuttering, and not watched at all: every piece
has to end in exactly the same place, none inside anything or under the floor, and every mark of blood has to lie on something.

To film it in Unity, once as it is and once with `--old-flecks`: `--story=tools/unity/stories/hits.js --bare --film=<folder>`
(a wall, a stove, a car door, the cruiser's window). The blood is
`tools/unity/stories/blood.js`, the same way: one round into a man with his back to a wall, seen from the side. The log's `FLECKS` line says what it costs for each picture.

## Not yet

- Car windows still break at the spot of the shot, not over their whole size: the event does not say how large the pane is.
- Pieces and drops stop at the map's solid boxes, not at cars or people.
- Blood that lands on a table leaves no mark there.
