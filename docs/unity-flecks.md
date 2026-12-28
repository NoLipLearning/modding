# What flies off when something is hit, in C#

The visual effects drawn by C# in the Unity version so far: chips, broken glass, sparks, dust, blood in the air, smoke,
flames and water spray. Muzzle flashes are still the browser's.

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

**Smoke, flames and thrown water** (`Billows.cs` moves them, `BillowsUnity.cs` and `Billow.shader` draw them, `bridge/billows.ts` hands
them over): the same shapes, colours and numbers as in the browser, so the flames look as Eric picked them. New: smoke stops at walls,
spreads flat under a ceiling and is lit from below by the fire; thrown water stops at walls. The hoses' drops keep
the time of landing that the rules gave them, and nothing here is ever asked by the rules. Smoke moves 30 times a second and water 60,
drawn in between. The glow on the ground stays the browser's. `--old-billows` leaves only this part out, `--old-flecks` everything.

**Why not Unity's own particle system:** it moves with the number of pictures a second, so the pieces would lie elsewhere on a
friend's screen and in the incident video. This moves in steps of 1/120 s with dice from the hit itself.

## The checks

    node tools/unity/flecks/check.mjs      # .NET 8, a few seconds, no Unity
    npx vitest run packages/unity/test/flecks

The first plays 45 hits on each of five maps at 30, 60 and 144 pictures a second, stuttering, and not watched at all: every piece
has to end in exactly the same place, none inside anything or under the floor, and every mark of blood has to lie on something.
It does the same with smoke and water at 45 walls of each map (never through one), and says what a big fire costs.

To film it in Unity, once as it is and once with `--old-flecks`: `--story=tools/unity/stories/hits.js --bare --film=<folder>`
(a wall, a stove, a car door, the cruiser's window). The blood is
`tools/unity/stories/blood.js`, the same way: one round into a man with his back to a wall, seen from the side. The log's `FLECKS` line says what it costs for each picture.
Smoke, fire and water: `tools/unity/stories/fire.js`, with and without `--old-billows` (log line `BILLOWS`): a big fire outdoors with
the crew, then a small one in a room.

## Not yet

- Smoke and water go through cars and people; they stop only at the map's solid boxes.
- Car windows still break at the spot of the shot, not over their whole size: the event does not say how large the pane is.
- Pieces and drops stop at the map's solid boxes, not at cars or people.
- Blood that lands on a table leaves no mark there.
