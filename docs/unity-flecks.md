# What flies off when something is hit, in C#

The visual effects drawn by C# in the Unity version so far: chips, broken glass, sparks, dust, blood in the air, smoke,
flames, water spray and the flame out of a gun.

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

**Explosions and crashes** (`Haze` in `Billows.cs`): `boomFx.ts`, `crashFx.ts` and `ramFx.ts` still work out every lump of fire, smoke and
dust from how long ago it was. C# only puts it where there is room: along a wall, flat under a ceiling. Smoke gets smaller at the end instead of
half see-through. Scrap and doors fly their whole way once (`Flights`), against walls, and lie there. The dye pack keeps its own look on purpose
(`dyeSmoke.ts` says why).

**Pepper spray and powder** (`Spray` in `Flecks.cs`): soft puffs in the rules' own cone, and never through a wall. The dice come from where and which way it was
sprayed, so every player and the video see the same cloud. Who is stung stays with the rules and `sprayMist.ts`.

**Torn lumps** (`Gobs.cs`): `lumps.ts` throws them with its own dice and draws the streaks on the walls; C# moves and draws the lumps. At a wall C#
asks what it is like there and waits for the answer.

**Rain** (`Raining` in `Flecks.cs`): a drop ends at the first roof, car park or street under it and splashes there. Rooms count as covered
because of the ceilings below; a test looks at every building of every level.

**Ceilings:** a level's own boxes (`levelGeometry().colliders`) hold none. `solidsOf` in `render/ceilings.ts` adds one over every room.

**Handing over without rubbish:** three number lists are shared once with C# (`Share`): what is new, what comes back, and what this
picture shows. TypeScript writes into them and C# reads them with one copy each. Never hand C# a new list for every picture: with
forty fires that was 329 KB of rubbish a picture and 2.0 ms, now 8 KB and 0.4 ms (.NET 8 in the cloud), and clearing rubbish is a freeze.

**The flame out of a gun** (`Billows.cs`, `Blast`): one short flame with every shot, for at least one picture, bigger for a rifle and a
shotgun, cut short by a wall. The browser game has only the light, which stays. `--old-flash` leaves only the flame out.

**Why not Unity's own particle system:** it moves with the number of pictures a second, so the pieces would lie elsewhere on a
friend's screen and in the incident video. This moves in steps of 1/120 s with dice from the hit itself.

## Marks, water on the ground and the rest of fire

Three more switches, each with its own C# file and all without any of Unity's code, so they are checked here in the cloud:

- `hosts.water` (`WaterHost.cs`, drawn by `WaterUnity.cs` and `Water.shader`; `--old-water`): how water runs and its whole surface. Through
  the stage it never had its round edge, because `stage.ts` never sent `uDepths`: the whole square was painted as water. Now it has.
- `hosts.hits` (`HitHost.cs`; `--old-hits`): blood on the lens, a shotgun's streaks, the star of a punch, holes in loose cloth, dents in
  ordinary cars, and which part of a building a round can have met. three.js still says exactly where in that part, and the materials are still the browser's.
- `hosts.fireFX` (`FireHost.cs`; `--old-fireFX`): the dye pack's cloud (same look, Eric's rule), smoke over the lens, where hoses cut
  through smoke, foam, burning tyres, the blanket. Running fire, embers and burning hats are drawn with every other flame by
  `Billows.cs` (`Trail`, `Licks`), so they go with `--old-billows` and light the smoke over them.

**The short way into C#** (`QuickCalls.cs`, `hosts.quick`; `--old-calls`): one ordinary call into a `ViewPass` costs about 20 microseconds,
whatever it works out: finding the method 5, wrapping the list 5, reading and writing it 10. `QuickCalls` keeps hold of each list and copies
straight out of it: 1.3. `viewPass.ts` uses it for every `ViewPass`, ChatGPT's too, so nobody has to change anything. A new `ViewPass` gets it by itself.

Who calls how often, counted in a bar fight of 25 s (Dec 31, `tools/unity/play`, 1,650 pictures): `stride` 53 times a picture, balance 3, tasers 1.6, small effects 0.9,
falls 0.4, cars 3.1 before their own single call, grip none (one a picture during cuffing). At 20 microseconds the steps alone were about a millisecond. Balance, grip and faces keep the
ordinary way: together under 0.1 ms. The limp bodies could not be counted without Unity.

## The checks

    node tools/unity/flecks/check.mjs      # .NET 8, a few seconds, no Unity
    npx vitest run packages/unity/test/flecks
    node tools/unity/effects/check.mjs     # the three above, against the browser's own code, a few seconds

The last plays eleven scenes in ClearScript twice, without and with the C#, and compares every number. `EFFECTS=old|long|on` with
`tools/unity/play` (`script 2 draw`, or `keys 40 <file> <call>`) does it with whole calls: `drawn` is a sum over all that is handed over to be drawn.

The first plays 45 hits on each of five maps at 30, 60 and 144 pictures a second, stuttering, and not watched at all: every piece
has to end in exactly the same place, none inside anything or under the floor, and every mark of blood has to lie on something.
It does the same with smoke and water at 45 walls of each map (never through one), with explosions, spray, torn lumps and rain, and says what a big fire
and a shootout in the rain cost.

To film it in Unity, once as it is and once with `--old-flecks`: `--story=tools/unity/stories/hits.js --bare --film=<folder>`
(a wall, a stove, a car door, the cruiser's window). The blood is
`tools/unity/stories/blood.js`, the same way: one round into a man with his back to a wall, seen from the side. The log's `FLECKS` line says what it costs for each picture.
Smoke, fire and water: `tools/unity/stories/fire.js`, with and without `--old-billows` (log line `BILLOWS`): a big fire outdoors with
the crew, then a small one in a room.
Spray, powder, torn lumps, an ambulance blowing up and rain: `tools/unity/stories/wet.js`, with and without `--old-billows`.
A shotgun's streaks, dents, blood on the lens, water that runs off, burning ground and foam: `tools/unity/stories/marks.js`, with and without
`--old-water --old-hits --old-fireFX` (log line `WATER`).
The gun's flame: `tools/unity/stories/flash.js`, with and without `--old-flash`: your own pistol, shotgun and rifle, then a suspect
who shoots, seen from the side.

## Not yet

- Smoke and water go through cars and people; they stop only at the map's solid boxes.
- Car windows still break at the spot of the shot, not over their whole size: the event does not say how large the pane is.
- Pieces and drops stop at the map's solid boxes, not at cars or people.
- Blood that lands on a table leaves no mark there.
