# Staging a call: things, places and moves

How a call's place is dressed and what the people in it do. The words people say are in
`docs/writing-voice.md`; this is everything they point at. It is all content: one `stage` block in
the incident file, and `act`s in its triggers and conversations.

See every pose, prop and piece with its name: `npm run dev`, then `/stage.html?show=people`
(or `holds`, `wears`, `pieces`; `&turn=1.5` walks round them).

```json
"stage": {
  "pieces": [
    { "id": "stool", "kind": "stoolDown", "at": "suspectStart", "off": { "x": 0.8 }, "rotY": 0.4 },
    { "kind": "brokenBottle", "at": "suspectStart", "off": { "x": -0.6, "z": 0.5 } }
  ],
  "people": {
    "otherMan": { "do": "sitFloor", "arms": "holdNose", "off": { "x": 1.2 } },
    "driver": { "to": "otherMan", "hold": "glass" }
  }
}
```

## Pieces: things that stand there only during this call

| Field           | Meaning                                                                                                                                                                              |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `kind`          | the model: one of the names on `/stage.html?show=pieces` (code: `client/src/render/setKit.ts`)                                                                                       |
| `at`, `off`     | a point of the place (or `suspectCar`), and metres from it in the scene's own direction. For a car +z is ahead of it and +x its left side. `off.y` is height, for a table or a shelf |
| `rotY`, `scale` | turn (radians) and size                                                                                                                                                              |
| `solid`         | `{ w, h, d }`: a box that stops people and bullets. It stays solid even if the piece is `gone`, so leave it off anything that disappears                                             |
| `id`            | needed when an act changes it, or someone walks or looks to it                                                                                                                       |
| `gone`          | `true`: not there at first                                                                                                                                                           |
| `sites`         | only at these places, for a call that can happen at several                                                                                                                          |

`car` in the stage is laid over the stopped car's own settings: `{ "color": 1193046, "plate": "..." }`.

### The $80 ticket stop's own pieces

Made for one call but free for any. They stand on the ground at their middle and face +z.

| Piece                                  | What it is, and its params                                                                                                                                             |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `brickChurch`, `roadsideHall`          | brick church with a steeple (22 wide, 15 deep, 16 high) and its low tan hall (13 x 12 x 3.6)                                                                           |
| `yardShop`, `yardShed`                 | long dark red workshop (24 x 12 x 3.4; `text` is the notice) and a sheet metal shed (`w`, `d`, `h`, `color`)                                                           |
| `churchSign`, `parkingSign`            | lettered signs (`text`, lines split with `\n`)                                                                                                                         |
| `yardFence`, `yardPole`                | chain link along x (`len`) and a tall floodlight pole (`h`)                                                                                                            |
| `dirtLot`, `tanPad`, `field`           | flat ground, `w` by `d`: gravel and clay, cracked concrete, dry grass (`color`; `plain` for one flat colour)                                                           |
| `parkingBays`, `roadEdge`, `tallGrass` | painted bays along z (`len`, `deep`), a broken road edge along z (`len`, `w`, `color`), a verge along x (`len`, `d`, `h`; `green` for a lush one instead of a dry one) |

Two cars belong to it: car type `workTruck` (its driver's door opens, `setWindow` winds the glass) and
`patrolSuv` (only with `police`; `rearDoor` swings, with a bench behind the cage). Paperwork for a hand
or the ground: `ticketBook`, `ticket`, `clipboard`, `insurance`, `papers`. To see it all standing in its
place: `/ticket-stop.html?show=place` or `yard`, with `&eye=x,y,z&look=x,y,z`.

### Fire, and the petrol station in the desert

Fire is for any call. On a person it is worn: `flames` (alight), `flamesLow` (nearly out), `smoulder`
(smoke only); swap them with `wear` and `unwear`. On the ground it is the piece `groundFire` (`w`, `d`),
burning from the moment it is set `here`; `out` puts it out and leaves the scorch mark. It has its own sound.

| Piece                                   | What it is                                                                            |
| --------------------------------------- | ------------------------------------------------------------------------------------- |
| `fuelCanopy`, `fuelIsland`              | the roof on its posts, and one island with its pumps                                  |
| `fuelStore`, `blockWall`, `desertHills` | the shop, the wall round the lot, and the hills behind                                |
| `boatTrailer`                           | a boat on its trailer                                                                 |
| `nozzleDown`, `phoneAndWallet`          | dropped on the ground: a pump nozzle on its hose, and what was in his pockets         |
| `tailgateDown`                          | the back of a pickup let down; set it at the truck's back edge, where the truck stops |

In the hand: `nozzle`, `extinguisher`. On the feet: `sandalL`, `sandalR`, `flipFlopL`, `flipFlopR`, `sockL` (part of the sculpted leg, so they bleed and come off with it). To see it all: `/fuel-stop.html`
(`eye=x,y,z&look=x,y,z`, `fire=1`, `moved=1`, `gate=1`).

### The chase endings and the test drive

| Piece                                                                      | What it is, and its params                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `gnomeSpill`, `gnome`                                                      | fourteen gnomes over about 3 by 3 metres (`mix` spreads them another way), and one standing                                                                                                                                                                                                                                                                                                                                                                                           |
| `carGlass`, `flipFlop`                                                     | broken headlight and window over 2 metres of road, and one shoe                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `carBalloons`, `carBed`, `carToothbrush`                                   | inside a stopped car: put them `at` `suspectCar` with no `off`. They ride along when it rolls; set them `gone` before it drives away                                                                                                                                                                                                                                                                                                                                                  |
| `carFoil`, `carBottle`, `carInsulin`, `aidBag`                             | the slumped driver's front seat, one per story (`version`), and the first-aid bag on the curb                                                                                                                                                                                                                                                                                                                                                                                         |
| `crossingArm`, `weedyRails`                                                | the barrier across the lane, from its hinge (`set`: `up`), and sixty metres of rust and grass over the rails                                                                                                                                                                                                                                                                                                                                                                          |
| `crumpledOnes`, `twelveCents`, `pennyDish`                                 | small things for a counter: set `off.y` to its height                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `phoneDown`, `coffeeCups`, `crullerBox`, `pinkOnes`                        | more counter things: a phone, paper cups, an open box of crullers, a few pink donuts. Set `off.y` to the height                                                                                                                                                                                                                                                                                                                                                                       |
| `caneDown`, `takeout`, `breadDown`, `flourSacks`                           | on the floor: a cane, days of takeout, a baguette, two sacks                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `tvGame`                                                                   | a game on a TV that is already there, moving. Put it a hair in front of the screen                                                                                                                                                                                                                                                                                                                                                                                                    |
| `halfHedge`                                                                | a hedge cut in half at the waist, clippings on the lawn                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `orangeCord`                                                               | an extension cord from its plug end, `len` metres; `tug` pulls it a foot                                                                                                                                                                                                                                                                                                                                                                                                              |
| `binderOpen`, `receipts`, `sneaker`, `pumpLock`                            | on the ground by a pump, and the lock hanging open on it                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `gumAndFive`, `counterPistol`                                              | for the Quik Fuel counter: a five and a pack of gum, and a pistol lying on its side. The man there wears `waistGrip` and holds `pinchedPistol`                                                                                                                                                                                                                                                                                                                                        |
| `queueRope`, `dyeBag`                                                      | for a bank: a velvet rope (`params.len`), an open duffel of cash (`burst` goes off, `red` is how it stays). The bank's vault is part of the building: act on the piece `bankVault` (`count` starts its clock, `open` swings the door). Worn with them: the hat `skiMask` in their look (`bareHead` takes it off), `duffel`, `duffelFull`, `duffelRed`, `dyed`. A suspect may hold a `pistol`, `shotgun`, `rifle` or `lmg`: it counts as a gun in his hand, and it is the one he fires |
| `pinkCase`, `debBox`, `partyHat`                                           | for the donut shop: the stuck glass case with a bag of powdered sugar on it (`open` throws up the lid and the sugar; follow it with a `splat` of `sugar`), a taped box with a note, and a party hat, which is also something to `wear`                                                                                                                                                                                                                                                |
| `workBoots`, `stapler`, `deadTomatoes`                                     | for the barricaded man: a pair of work boots on the floor (worn as `bootL`, `bootR`), a red stapler for a table, two pots of dead tomatoes to stand in                                                                                                                                                                                                                                                                                                                                |
| `rayPhone`, `blueSlush`                                                    | for the armed robbery: a lit phone lying face up, full of messages, and a large blue slush with its receipt under it                                                                                                                                                                                                                                                                                                                                                                  |
| `flamingoFlock`, `hoaFile`, `rudeMat`                                      | for the flamingos: forty birds that an act can shove over (`down`) and stand up as one (`tight`), her file, and his doormat                                                                                                                                                                                                                                                                                                                                                           |
| `stationWest`, `stationLobby`, `stationEast`, `stationFront`, `stationLot` | the police station, one part of the building each: not for calls to place, they stand in `station-lobby.json` and the town                                                                                                                                                                                                                                                                                                                                                            |
| `coatRack`, `weddingTable`, `regularsWall`, `barTv`                        | The Anchor: a coat stand in a veil, two coasters and wings for a table top, a dozen frames for a wall, the game on a bracket (lift the last three with `off.y`)                                                                                                                                                                                                                                                                                                                       |

A driver who stands `at` `suspectCar` after a chase must be behind it (`off.z` below -2.5): the front of
the car is inside whatever building it hit.

### In Use (the sting house)

Worn over the trousers: `diaper` (clean), `diaperFull` (it hangs, with green puffs and flies) and `diaperLid` (a clean one on
top of that). In the hand: `diaper`. Pieces: `diaperPack` (for a table), `diaperOne`, `diaperRow` (ten, numbered, on the floor),
`diaperSpill` (the same after somebody ran through them), `ringLight` and `baggedSeat` (bin bags on a car's back seat).
`"unitCar": { "yaw": 0 }` in a call's file puts the other unit's car, open and lit, at the level's point `patrolCar`.

### The raccoon yard

`firWood` (a belt of forest along x: `len`, `d`, `seed`), `firTree` (`h`, `seed`), `burlTree`, `ferns` (`w`, `d`, `n`), `shingleShed`,
`woodsHouse`, `backDeck`, `mossLog`, `woodsFloor` (`w`, `d`, `moss`) and `kibble`. To see them standing in place, and every
raccoon pose: `/raccoons.html?show=place`, `poses`, `crowd`, `dead` or `lady`, with `&eye=x,y,z&look=x,y,z`.

### Raccoons

`critters` in a call's file puts a swarm in its yard (rules: `sim/src/critters.ts`). They beg until the flag
`flood` goes up or one is hurt, then all `count` of them come, `up` at a time.

| Field                | Meaning                                                                                                     |
| -------------------- | ----------------------------------------------------------------------------------------------------------- |
| `count`, `up`, `big` | how many in all, at most at once, and how many are old males with no tail                                   |
| `spots`, `from`      | circles they sit in at first (`x`, `z`, `r`, `n`), and where the rest run in                                |
| `carYaw`             | how the patrol car stands at the level's point `patrolCar`; it has ammunition and bandages during the flood |

Flags the call raises: `flood`, `kibble` (food by the main person), `goHome` (they leave for good). Flags it gets back:
`flood`, `raccoonsDone`. Events for triggers: `critterWave` (`n` 1 to 3), `critterBite`, `critterHit`, `crittersCleared`.

## People: how they are when you arrive

The key is `driver` (the main suspect), `extra1`, `extra2` or a bystander's id.

| Field       | Meaning                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `at`, `off` | start somewhere else than their start point                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `do`        | the body: `stand`, `sit` (with `h`, the seat's height: 0.45 a couch, 0.75 a bar stool), `sitFloor`, `crouch`, `lie`, `lean`, `squat`, `kneelOne`, `sitCross`, `slouch` and `sitForward` (on a seat, with `h`), `leanOver` (forearms on a counter or car). An arms word works here too                                                                                                                                                                                                                    |
| `arms`      | `foldArms`, `hipHands`, `call` (phone at the ear: add `"hold": "phone"`), `drink`, `holdNose`, `holdArm`, `handsBack`, `carry`, `hover` (hand near the waistband), `photo` (taking a picture: add `"hold": "phoneUp"`), `clasped`, `oneHip`, `hugSelf`, `thinking`, `onHead` (oh no), `coverFace`, `coverEars`, `holdBelly`, `rubNeck`, `shadeEyes`, `thumbsBelt` (near the waistband: not for a suspect), `wring`, `signing` (writing on what is in the right hand: add `"hold": "ticketBook"`), `free` |
| `to`        | who or what they face: a person, `officer`, a piece's id, a point                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `hold`      | in the right hand: see `/stage.html?show=holds` (`client/src/render/carryKit.ts`). A drink is sipped by itself, a `foodBag` is hugged in the arm and hangs by its handles on a walk                                                                                                                                                                                                                                                                                                                      |
| `wear`      | a list, over their clothes: see `/stage.html?show=wears`                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `shy`       | looks away whenever you look at them                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `limp`      | `L`, `R` or `LR`: the leg they favour all call long; they walk and run with a limp, and slower                                                                                                                                                                                                                                                                                                                                                                                                           |
| `hidesBack` | keeps their front to you, so you never see what is on their back unless they turn                                                                                                                                                                                                                                                                                                                                                                                                                        |

**Hats and worn things fit themselves.** A new hat goes in `hat()` (`outfitKit.ts`) on the one `HAT` block; the hair
under it gives way and big heads bend it (`sculpt/hatLine.ts`), so a new hairdo needs no hat numbers either. A new worn
thing gets a `fit` and uses `strap`, `lay`, `shove` or `swell` (`bodyFit.ts`) to lie on whoever wears it. Look at all of
them on everyone at `/hats.html?set=m` (`f`, `old`, `big`, `crew`, `worn`; `&view=side`); `hatFit.test.ts` checks them.

Heads stay under car roofs: anybody sitting in a car is let down in the seat by `fitRoof` (`humanView.ts`) when their
hair or hat is too tall. Look at every hairdo in every car at `/seats.html?set=m` (`f`, `hats`; `&view=side|front|top`);
`roofFit.test.ts` checks them. The height of an ordinary car's roof is `CAR_ROOF` in the sim, for drawing and for falls.

Wearing `bikeLock` means locked in place: they can't walk, run, kneel or lie down until an act does `"unwear": "bikeLock"`. With their hands up they can be cuffed where they stand.

Each staged bystander can be named as a target as `spot:<id>`, the place where they started.

Whatever they are doing ends by itself when something stronger happens: an order that works, a shot,
a taser, cuffs, a run, a fight. What they held falls to the ground; what they wear stays on.

## Acts: what changes while the call plays

`{ "act": { ... } }` in a trigger's `do`, or as a step of a conversation.

```json
{ "act": { "who": "driver", "do": "walk", "to": "otherMan", "stop": 1.2, "then": "foldArms" } }
{ "act": { "who": "driver", "do": "point", "to": "otherMan" } }
{ "act": { "who": "kara", "do": "stand", "hold": null } }
{ "act": { "who": "driver", "put": true, "to": "counterStart" } }
{ "act": { "piece": "stool", "set": "gone" } }
```

- **Once:** `point`, `shove`, `pat`, `wave`, `keys`, `tryHandle`, `knock`, `salute`, `offer`, `fanFace`, `dustOff`, `throwHands`. About a second and a half (`secs`
  changes it), then back to what they were doing.
- **`look`** needs `to`: eyes and head go there for 3 seconds (`secs`).
- **`walk`** needs `to`: goes round walls and furniture, stops `stop` metres short, then does `then`.
  If there is no way there they stay put. With `wary` they only move while you aren't looking at them.
- **A sound from a piece:** any piece can be `set` to `buzz` (hedge trimmer), `knock` (stale bread on a counter) or `bell` (shop door). It is heard from where the piece is.
- **`hold`, `put`, `wear`, `unwear`:** `put` sets down what they hold, at their feet or on `to`.
- **`face`:** the face they pull from now on, whatever they are doing or saying, until the next one
  (`null`: their own again). Names: `/stage.html?show=faces`. The script's own: `yelling`, `defiant`
  (chin up, lips pressed), `hurt`. For surprise use `alarmed`, for a flat stare `deadpan`, for a smirk
  `smug`. The 39 added on Dec 23, and when to use them:
  - Listening and thinking: `listening`, `skeptical`, `suspicious`, `remembering`, `lightbulb`, `bored`,
    `spacedOut`, `stubborn`, `resigned`.
  - Hiding something: `caught`, `scheming`, `nervousLaugh`, `whispering`, `shushing`, `bitingBack`,
    `fakeCrying`, `mockShock`.
  - Showing off or wanting something: `bragging`, `proud`, `jealous`, `begging`, `bargaining`, `hopeful`,
    `grateful`, `starstruck`, `lovestruck`.
  - Angry: `fuming` (holding it in), `scoffing`, `snarling`, `sulking`.
  - Upset or scared: `dreading`, `stunned`, `chokingUp`, `sniffling`, `wailing`.
  - Body: `wincing`, `gagging`. Out of their mind: `delirious`, `manic`.

  A face fades over about a second, eyes first and mouth last, so set the next one early rather than
  late. Moods shape the talking by themselves (an angry person talks through the teeth).

- **Pieces:** `set` is `gone`, `here`, or a word the piece's own `update` knows: a `speaker` has `on` and
  `off`, a `parkedCar` has `flash` (unlocked by a key fob) and `shut` (its open door closes).

- **How they walk:** `walk` takes `pace` (metres a second, up to 4; an ordinary walk is about 1.4) and
  `limp: true` (drags the left leg). `stagger` (0 to 1) is somebody barely on their feet: arms out for balance,
  weaving, slowing and rushing on, now and then one very wide step. It goes well with `limp`.
- **Twitching:** `twitch` (0 to 1) on any act: from then on the head, shoulders, hands and back jerk in fits,
  whatever else they do, until an act says `twitch: 0`. 0.3 is somebody unwell, 1 is somebody losing it.
- **By themselves:** a suspect bleeding from a leg staggers, and a `nervous` one in high panic twitches, in every
  call. Not with a weapon out, hands up or in cuffs (cuffs beat even a scene's `stagger`), tased or dead. Both are
  in `packages/sim/src/unsteady.ts`.
- **Hills:** a level with `terrain` (a grid of heights, `packages/shared/src/terrain.ts`) has sloping ground:
  people, bodies, shots, blood and shells follow it. Pieces stand at the height in their `pos.y`. Cars and
  walking paths ignore it, so keep roads flat. Every level without it stays exactly as it was.

### Whole-body moves (close-up scenes)

`do` also takes one of these. Each holds, with its own small motion, until the next `do`; `look` turns
the head without ending it. They work in the seat, standing, on the ground and in cuffs. A taser, a
shot or a new state (an order that works, being cuffed) ends them, so say the next one after it.
See them on `/stage.html?show=moves`, or one of them in time with `&move=kick&every=0.07`.

| Where             | Moves                                                                                                                                                                                                                                                                                                                                                        |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Driver's seat     | `sill` (forearm on the window sill), `leanOut` (further out, squinting up), `palms` (both hands out to you), `dig` (turned away, rummaging), `papers` (head down, leafing; hold `papers`), `readPaper` (sheet up by the face; hold `papers`), `sign` (hold `pen`), `wheel` (hand on the wheel, won't look)                                                   |
| At the door       | `seatOut` (door open, sat facing out, arguing), `pullDoor` (1.6 s: reaches for the door, leans back in), `pulledOut` (1.4 s: seat to face down)                                                                                                                                                                                                              |
| On the ground     | `elbow` (sat propped on one arm, jabbing a finger), `kick` (1 s, hits at 0.4 s, back to `elbow`), `zapped` (4 s: stiff, limp, back up to `elbow`), `wristHeld` (after `pulledOut`: folded on the knees, wrist held out, behind the back by 5.4 s), `pullFree` (1.7 s: from there to `elbow`), `rollOver` (3 s: hands and knees, then face down, back to you) |
| In cuffs          | `cuffedSit` (legs out), `lifted` (2.3 s: up to `cuffedStand`), `cuffedStand` (back to the officer, looks over a shoulder), `backSeat` (looks up at you), `backSeatAway` (won't look, head back now and then)                                                                                                                                                 |
| Someone else      | `lift` (2.2 s: both hands under an arm, and up; same timing as `lifted`)                                                                                                                                                                                                                                                                                     |
| On foot           | `squareUp`, `backOff` (palms out), `begKneel`, `sob`, `laughBent`, `outOfBreath`, `dance`, `stagger`, `tantrum`, `retch`, `shiver`, `peek` (past you, both sides), `shadowBox`, `preach`, `flex`, `tieShoe`                                                                                                                                                  |
| Out of a window   | `climbOut` (2.4 s, with `to`: over a sill and down onto that point, from 0.5 to 1.9 s; the sill at knee height), `tumbleOut` (3.2 s, with `to`: head first over a sill at hip height, down in a heap, up on all fours and round to the officer; the wall about 0.45 of the way)                                                                              |
| Up and down       | `sitDown` (1.8 s), `getUp` (2.4 s), `fallBack` (1.1 s, onto the backside), `hugKnees`                                                                                                                                                                                                                                                                        |
| More in cuffs     | `cuffedKneel`, `cuffedSulk` (sat, chin on chest)                                                                                                                                                                                                                                                                                                             |
| More at the wheel | `handsOnWheel` (ten and two), `headOnWheel`, `wheelDrum`                                                                                                                                                                                                                                                                                                     |

A look may also pin `hairdo` (`short`, `long`, `buzz`, `bald`, `bun`, `curly`, `set`, `crop`, `bob`), `old: true` (lines in the face, a softer build) and the outfits
`western`, `workwear`, `sweatshirt` and `quilted`, which nobody is given at random.

The suspect is dressed in the call's file (dispatch describes him). Everybody else in an ordinary call is
dressed by hand in `packages/sim/src/wardrobe.ts`: give a new call a row there, one clear colour each.
Nobody may match anybody else (`wardrobe.test.ts`), and people rolled from the seed swap a top that is taken.

### Beats: what they do on the words they say

A moving mouth on a still body looks dead. A line can carry `beats`: small gestures that land on a
word, on top of whatever the body is doing (sitting, standing, cuffed). Anyone of any build can do them.

```json
{
  "who": "driver",
  "say": "I don't want to pay it.",
  "beats": [
    { "do": "shake", "on": "don't" },
    { "do": "nod", "who": "officer", "late": 0.3 }
  ]
}
```

| Field   | Meaning                                                                                     |
| ------- | ------------------------------------------------------------------------------------------- |
| `do`    | the gesture (the names are below)                                                           |
| `face`  | a face, held until the next one. With or instead of `do`                                    |
| `on`    | the word or words of the line it lands on, exactly as written. Left out: as the line starts |
| `late`  | seconds later than that                                                                     |
| `who`   | someone else than the speaker: how a listener takes it                                      |
| `hands` | one of the officer's own moves (the table below), landing on that word                      |
| `hand`  | `left` or `right`. In a driver's window the left hand is the one you see                    |

- **Head and body:** `nod`, `nods`, `shake`, `chinUp`, `lookDown`, `lookAway`, `headBack` (what?!),
  `leanIn`, `drawBack`, `sag`, `doubleTake`, `scan` (who is watching?), `lookUp` (Lord give me strength), `noNo`, `slowNod`,
  `cock` (excuse me?), `recoil`, `flinch`, `startle` (a door slams), `duck` (a shot, close by), `pushDoor`, `bounce`, `shift` (weight to the other leg), `puff`, `laugh`, `twist` (unbelievable).
- **Hands:** `shrug`, `palm`, `fling`, `chop`, `chops`, `point`, `self`, `thumb` (over the shoulder),
  `outThere`, `wave` (forget it), `stop`, `slap`, `brow`, `give`, `beckon`, `write`, `radio`, `paper`,
  `openUp` (honest), `whoa`, `plead`, `rubHands`, `scratch`, `temple`, `facepalm`, `swear` (hand to God), `sweep` (done), `roll`
  (and so on), `thisBig`, `pinch` (one little beer), `pointDown`, `clap`, `fistShake`, `count`, `wipeEyes`, `watch`, `rubNeckOnce`, `cough` (into the elbow).

Two hand gestures close together run into each other by themselves, and no two are the same size. People standing about do small
things on their own every few seconds (`fidget` in `gestures.ts`). See them all: `/stage.html?show=beats`, one in time: `&beat=clap`.

**The officer's own hands** (`hands`), seen in front of the bodycam:
`{ "hands": "count", "on": "two things" }` in `beats`, or `officer:count@two things` in a line's `acting`. Look at any of them at `/hands.html?play`.

| When the officer...            | `hands`                                                                       |
| ------------------------------ | ----------------------------------------------------------------------------- |
| gives an order with the hands  | `handsUp`, `turnRound`, `crossWrists` (behind your back), `wheel`, `keyTwist` |
|                                | (turn it off), `dropIt`, `pointDown` (on the ground), `stop`, `stopBoth`      |
| wants someone here, or gone    | `beckon`, `crook` (one slow finger), `shoo`, `pointAway`, `thumbBack`         |
| calms someone down             | `easyNow`                                                                     |
| points at them or himself      | `point`, `pointHip` (casual), `self`                                          |
| argues or explains             | `chop`, `chops`, `slap` (hand in palm), `count` (one, two, three), `palm`     |
| gives up on them               | `shrug`, `fling`                                                              |
| says no, or warns              | `wag` (finger), `watching` (I'm watching you)                                 |
| is friendly                    | `hello`, `thumbsUp`, `okay`                                                   |
| does paperwork                 | `handOut` (wants a licence), `license` (reads it), `notebook`, `ticket`       |
| tests someone, knocks, reports | `followFinger`, `knock`, `radio`                                              |
| is bored, or done              | `watch` (checks the time), `gloves`, `knuckles`, `dustOff`                    |
| has hold of someone's plant    | `plant` (shows it), `plantTip` (tips it over the floor)                       |

One a line is plenty, and lines with none are good too. A move still under half done is finished before the next
one, so keep them more than a second apart. Officer lines nobody wrote any for pick one from their words.

`"acted": true` on a scene gives every line without `beats` a few that fit its words, and lips that make
the shapes of the words. `"beats": []` keeps someone still for that line, which is worth more than a
gesture on a punch line. Two or three a line is plenty. Cuffed or held arms stay where they are, and the
head and chest still talk. Lines of ordinary calls, outside acted scenes, get one or two by themselves (code:
`sim/src/dialogue/gestures.ts`), unless the person holds something, walks, is cuffed or has an arms word. To watch a call's opening frame by
frame: `/talk.html?call=<id>&from=60`, then `frameAt(62.5)` in the console.

### Acting: faces and gestures on every line of the ordinary calls

The 52 ordinary calls carry the same thing in one short string, on a line or on an answer the player picks:

```json
{ "who": "driver", "say": "I had like two. With dinner.", "acting": "sheepish, count@two, clerk:eyeRoll" }
```

Names are faces (`FACES`) or gestures (`BEATS`), in the order they happen. `@words` waits for those words of
the line (they can't hold a comma), and `who:` in front gives it to somebody listening. What a face does by itself:

- It starts with its word, stays for the line and a little after, then melts back into the mood, or into
  the face the scene had set with an act. A line with no face of its own goes on in the last one.
- On an officer's line everything belongs to a listener, so name them.
- One face and one or two gestures are plenty. Nothing on a punch line but a straight face.
- A line without `acting` gets a face guessed from its words (`sim/src/dialogue/guessFace.ts`).

By themselves people look at whoever is talking, a speaker looks at whoever they answer, and whoever waits
for the player to pick something gets restless (`sim/src/dialogue/attention.ts`). Whatever a scene has them
look at comes first. Real Calls get none of this: every glance there is copied from the video.
`packages/sim/test/lineActing.test.ts` checks the names, words and people; `actingPlay.test.ts` plays every call
and fails on a face that flickers or a suspect who never says a word.

An act for someone who isn't on this run (a bystander who didn't turn up) does nothing.

### Everybody else: medics, firefighters, the dog's handler, passers-by, officers

They have the same faces, gestures and fingers as a suspect, through the same code. `sim/src/others.ts` gives each a name
(`medic:0`, `fire:3`, `handler`, `walker:7`) and keeps their acting in `world.acting`, so `faceUntil`, `actBeat` and the rest of
`stage.ts` work on them. What they feel about what they are doing is in the tables in `sim/src/othersActing.ts`; the client draws all
of them with `drawOther` (`client/src/render/otherPeople.ts`). A new kind of person needs a line in `othersIn`, a cue, and `drawOther`.
Hands that hold something say so in the cue's `hands`. Real Calls are left alone. Look at them: `/others.html?show=medic`
(`handler`, `walker`, `fire`; `&n=` picks which). Checked by `sim/qa/others.qa.test.ts`.

Officers (`officer:0` is the host, `officer:1` a partner or Unit 14) are in it too, for whoever is looking at them and for the
incident video: `sim/src/officerActing.ts` has their moods, which body gesture goes with each bodycam hand move (`SEEN_AS`) and with
each order (`ORDER_HANDS`). `officer:smug` in a line's `acting` shows on that officer. The head never turns on its own to look at
somebody: a partner's head shows where the player looks. Look at one: `/others.html?show=officer&act=order` (`talk`, `aim`, `hurt`, `down`, `cuffed`).

### The ambulance crew

Two medics, two jobs. Medic 0 has the patient and starts at once; medic 1 drives, opens the back, brings the stretcher and helps.
Who does what for whom is a list of steps per outcome in `sim/src/emsCare.ts` (`carePlan`); add an animation as a `MedicAct` in
`emsPose.ts`, and what is in their hands in `medicHolds` and `client/src/render/medicKit.ts`. The van, its doors and the stretcher through
them: `emsVan.ts` and `client/src/render/ambulance.ts`. Look at them: `/medics.html?do=hurt` (`dead`, `fine`, or `od` with
`&call=slumped-driver`). Checked by `sim/qa/medics.qa.test.ts`.

An officer can do anything to them half way through: take the van (`stolen` in `ems.ts`), sit in it, call another, shoot one of them. While
they are at its back doors `car.loading` holds it still. Whoever is on the stretcher belongs to the crew only while `e.held`; a patient who gets
up is let go (`lostThem`).

Every door is a real one: it opens before anybody goes through it and is pulled or pushed shut by whoever is at it (`emsDoors.ts`, all four
leaves on `car.leaves`). **One in twenty that drives off with a patient blows up** (`emsBoom.ts`, drawn by `render/boomFx.ts`), settled by the
call's own seed, never in a serious call. The patient still counts as taken to hospital. See it: `/medics.html?do=hurt&boom=1`, or `?boom` on the
game's own address for every one of them. A test that measures people's speed near an ambulance needs `boom: 0`.

### Bodies and big reactions

In the ordinary calls bodies act by themselves, drawn only (`packages/client/src/render/bodyActing.ts`): weight goes
from hip to hip, the chest comes round to whoever they deal with, talking leans in and puts a free hand on
the loud words. It stops for a weapon, a wound, a walk, or a pose that isn't plain standing. A gesture or a
prop keeps the arm it uses.

**A take** is one big held reaction from somebody listening (`packages/sim/src/dialogue/takes.ts`). To ask for one,
give the listener one of these faces in the line's `acting`: `stunned`, `mockShock`, `offended`, `alarmed`,
`disbelief`, `disgusted` (a dip, a jump up, and held) or `caught`, `frozen` (shoulders up, dead still). There
is one at most every 12 seconds, the other listeners keep their hands still for it, and the calls that are
no joke never get one. In the dry calls it is always the stiff kind, nobody jumps. Put it on the line that
is the joke, and use a smaller face for the rest.

**Hands** never go into the head or chest: whatever the poses and gestures add up to, `armClear.ts` moves the
arm out until it rests on the surface, eased so nothing snaps. So a pose may aim at the face; it will stop
there. Within nine metres of the camera hands have fingers (`personHands.ts`): they close round what is held
and follow the gesture's name (add new gestures to `DOING`). A hand that has been shot goes back to the mitten.

**Light**: people carry a soft light from the bodycam in their own material (`bodyLight.ts`), full at night and
faint by day, and heads don't throw shadow on their own faces. Put `ownLit` on anything new that people wear.

### Who looks at whom

People look at each other by themselves; a scene only says so when it wants something special.

- **Whoever is talking.** The sim picks the main target (`packages/sim/src/dialogue/attention.ts`):
  while a suspect or bystander talks, and for 2.5 s after, everybody free within 9 m looks at them, and turns
  the shoulders when that is farther round than a neck goes. The client does the same for medics, the crew
  and the dog's handler.
- **The small looks** are drawn by the client (`packages/client/src/render/gaze.ts`): a talker glances at the
  person they mention, that person looks up, the others check how they take it. A bang turns heads, a
  drawn gun holds them (an officer's pointed at somebody else can wait until the talking is done). Any look lasts at least 0.4 s.
- **You**, when you talk and when they answer you. When it is quiet: you under half the time, else each other or nothing much.
- The eyes go first and the head follows; a glance is mostly eyes. Eyes turned aside show their whites.
- A scene's own `gaze`, `look` or `shy` always wins: nothing here touches it.

## Adding a model

One function in `setKit.ts` or `carryKit.ts`, standing on the ground at the origin and facing +z.
A vehicle or prop that stands in the town goes in `workTrucks.ts` or `streetBuilt.ts` instead (`BUILT`): it takes the place of the `.glb` of
that name, and `packages/client/test/streetBuilt.test.ts` holds it to the room the town leaves. See some: `/props.html?only=food_truck,slide`.
`PartKit` merges it to one draw per material. No real lights (one slows the whole town): use
`shine`. `packages/client/test/setKit.test.ts` checks its size and cost, and that every name a call
uses exists. A person, piece or point that isn't there stops the call from loading, with the reason.

## What clothes are made of

Everything anybody wears is part of the body's sculpt (`render/sculpt/anatomy.ts`), so it tears and falls with
it. On top of that each person has a picture of their clothes, made from the same shapes (`sculpt/paint.ts`):
that is where thin things go (stitches, pockets, zips, belt loops). To add one, draw it in `anatomy.ts` where
`fine.on` is set, and the picture has it. The cloth itself (denim, knit, leather, folds) is `sculpt/fabric.ts`;
a new outfit picks its fabric in `fabricOf`. A wound turns the picture off where the body changed, and blood is
drawn over it. See everybody: `/clothes.html?set=m|f|crew|rolled|calls&view=front|side|back&near=chest|legs&wound=1`,
and `&pose=handsUp` (any of `POSES`; the cuffed ones wear the cuffs) or `&outfit=robe,apron` for one kind. Look at hands up, sitting, kneeling and
from behind: that is where clothes split. Something open below the waist (robe, coat) hangs by `sculpt/skirt.ts`.
Check: `packages/client/test/clothes.test.ts`, in `npm run qa`.
