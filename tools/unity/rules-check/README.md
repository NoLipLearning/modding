# The game rules in C#, and how they are checked

`packages/unity/Assets/Scripts/Rules` holds every rule of the game in C# (namespace `PaidLeave.Sim`):

| Folder | What | Made by |
| --- | --- | --- |
| `Shared`, `Sim`, `Director` | one C# file for each TypeScript file of that package | the converter |
| `Plumbing` | copying, shared interfaces and field lists of those classes | the converter |
| `Runtime` | lists, tables, JSON, dice, and sines and powers that give V8's exact numbers | by hand |

**Changed by hand: do not convert over these files again.** The C# rules are the original now, and converting again would undo what was changed in them since. The converter stops unless it is given another folder (`OUT=<folder>`) or `--over`. So far:

- `Sim/Driver/Turned.cs`: a man going down onto his chest still turns his back while he is cuffed.
- `Sim/Shift.cs`: the calls of a shift take `handsOn` from it.
- `Sim/Commands.cs`: somebody a scene has lying down answers orders without getting up (`StaysDown`).
- `Director/PartnerCams.cs`, `Director/Best.cs`: a partner's camera against something isn't picked (`AgainstSomething`).
- `Shared/TimeOfDay.cs`, `Sim/World.cs`, `Shared/Schemas.cs`: which calls get the sky of their hour.
- `Sim/Shift.cs`: a car you pull over gives a stop at any hour (`RoadsideCall`), and drives on where there is none to run; afterwards it is "clear from the traffic stop".
- `Sim/Commands.cs`: a ticket without a reason (`Filled`).
- `Sim/Horde.cs`: the bar fight's radio call isn't given.
- Big crowds (`Sim/Mobs.cs`, all new): one line each in `World.cs`, `Snapshot.cs`, `Player.cs`, `PersonalSpace.cs` and `Civilians/Ai.cs`, and the field `mobs` or `mob` copied in `Plumbing/Sim.Types.cs` and `Plumbing/Shared.Schemas.cs`. `Raycast.cs`: whether a shot passes somebody of a crowd is worked out bone by bone only within 2 m of them, not 5. `Gather.cs` (new) says who comes to which call; `Shift.cs`, `World.cs` and `Horde.cs` ask it only with `crowds` in the options. Without them a call goes as before.
- `Shared/Terrain.cs`, `Sim/Skeleton.cs`, `Sim/Raycast.cs`, `Sim/Ragdoll/Solver.cs`: the same sums in the same order without making lists on the way. `Raycast.HoldStill` keeps bodies for several looks in one picture; the rules themselves never use it.
- `Sim/Looks.cs`: nobody of a crowd wears what somebody else there does. `Sim/World.cs`: passers-by keep apart (`Gather.Apart`), only with `crowds`.
- `Sim/Modifiers.cs`: takes a list of words too (a co-op shift hosted with mutators on crashed).
- `Sim/Interactions.cs`, `Sim/Mission.cs`: no Code 4 and no camera switched off between two calls (the same in TypeScript).
- `Sim/Recorder.cs`: the recording has the clock the player saw, in a shift too (the same in TypeScript).
- `Shared/TimeOfDay.cs`: the video's title card says the recording's hour (`CaptionAt`, the same in TypeScript).
- `Director/Best.cs`: a best moment stops before the bodycam is switched off (`LitUntil`, the same in TypeScript).
- `Sim/Mayhem.cs` (new, C# only, off with `--old-falls`; this check leaves it off) and the lines that ask it in `Sim/CarHit.cs`, `Sim/Tumble.cs`, `Sim/Vehicle.cs`, `Sim/LimpCars.cs`: wilder falls and crashes.
- `Sim/Smash.cs` (new, C# only, off with `--old-crashes`; this check leaves it off), the two places that ask it in `Sim/Vehicle.cs`, and `Vehicle.shunt` in `Plumbing/Sim.Types.cs`: a car that is run into is shoved.
- Only faster, with the same numbers (`AGAINST=<the copy before it> compare.mjs all --seeds 7` after any more of this): `Runtime/V8.cs` (sines up to 16 turns), `Sim/Player.cs` (`Edges`), `Sim/Doors.cs` (`DoorFar`), `Sim/Walk.cs`, `Sim/Nav.cs` (`Ahead` too: the walking grid worked out beside the game), `Sim/Ems.cs`, `Sim/EmsCrew.cs`, `Sim/FireCrew.cs`, `Sim/CotPath.cs` (`CotAcross`), `Sim/ColliderGrid.cs` (`SolidsNearPoint`), `Sim/Raycast.cs`, `Sim/Skeleton.cs`, `Sim/Ragdoll/Solver.cs`, `Shared/Terrain.cs`, `Sim/CarHit.cs` (`OnFoot`), `Sim/Others.cs` (`OthersIn`), `Sim/Tumble.cs`, `Sim/LimpCars.cs` (`BoxesBy`), `Sim/Vehicle.cs` (`CollideCars`, `Hits`), `Sim/Dialogue/Gestures.cs` (`Fidget`). For the riot: `march steps` (how long a step takes, the slowest ones too) and `march print` (whole marches as one number each) in `tools/unity/playcs`.
- `Sim/Raycast.cs`, `Combat.cs`, `Shotgun.cs`, `Rifle.cs`: a round meets an officer's real body, standing or limp, and leaves a wound there.
- `Sim/Driver/ReachIn.cs` (new), `Ai.cs`, `Wildcards.cs`, `Twists.cs`, `Scene.cs`, `Skeleton.cs`, `Director/Plan.cs`: a driver who goes for something walks back to the car and leans in for it, or takes it from the waistband.
- `Sim/PersonalSpace.cs`, `K9.cs`: an open car door is solid, and medics and backup keep clear of it.
- `Sim/PersonalSpace.cs` (`RoundDoorEdge`), `Driver/ReachIn.cs`, `Driver/Ai.cs`: a driver who reaches into the car walks round the edge of the open door, and straightens up before he turns to you.
- `Sim/EmsPose.cs` (`OverCuffs`): over somebody cuffed on his front a medic bends less far, or their face is in his hands.
- `Sim/EmsBeside.cs`: an officer who comes to cuff goes to the side across from the medic if there is floor there, also when he comes from the feet.
- `Sim/Ems.cs`, `Backup.cs`: nobody cuffs somebody the medics are lifting or have on the stretcher; the medics wait for cuffs that are going on.
- `Sim/Walk.cs`, `Backup.cs`: everybody on foot goes wide round the edge of an open car door (not in Real Calls).
- `Sim/EmsBeside.cs` (`KneelsToCuff`, `Reaches`), `EmsPatient.cs`: officer and medic kneel on opposite sides of somebody, measured where the picture puts them; medics stay on the patient's side of a counter.
- `Sim/EmsBeside.cs`, `Ems.cs`, `Backup.cs`, `PersonalSpace.cs`: whoever cuffs somebody the medics treat kneels in a spot of their own, and backup stands back before the patient is carried off.
- `Sim/Driver/Temper.cs`: nobody calms down within 15 seconds of a shot.
- `Sim/K9.cs`: dispatch says the dog can be had; he only comes when called.
- `Sim/Menu.cs`, `Commands.cs`, `Mission.cs`, `Driver/Lines.cs`: what can be said fits what has been said and done.
- `Sim/Dialogue/Floor.cs`, `Delivery.cs`: a person's lines all play at one speed, closer to how they were recorded.
- `Sim/Looks.cs`: caps instead of bare visors on ordinary people.
- `Sim/Dialogue/Hours.cs` (new; asked in `World.cs`, `Talk.cs`, `Floor.cs`, `Driver/Lines.cs`): by day nobody says a line that only fits the night.
- `Sim/Shift.cs`, `Sim/Recorder.cs` (and `startClock` in `Sim/Types.cs` and `Plumbing/Sim.Types.cs`): by day and at dusk a shift call's recording has the shift's own clock, so the incident video shows the time the player saw.
- `Sim/Dialogue/Floor.cs`: dispatch answers what the officer asked for by radio in the gaps of a running talk (`ANSWER`), and "Medic 7 is staging nearby" is dropped once the medics come in.
- `Sim/Backup.cs`: `TimeLeft`, the seconds dispatch names are the ones really left (Unit 14 and Medic 7; only recorded wordings; under 2.5 s it says Unit 14 is on scene), and calling for backup drops the call's own "Unit 14 ... minutes" line (`PLANNED`, `ForgetPlanned` in Floor.cs).
- `Sim/Dialogue/Floor.cs`: a radio line about Unit 14 on its way is dropped once Unit 14 is there.
- `Sim/CoverStory.cs`, `Director/Spin.cs`: "nothing happened" only when nobody was hurt and nobody fired.
- `Sim/StreetWork.cs` (new; asked in `StreetStop.cs`, `StreetTalk.cs`, `Menu.cs`, `World.cs`, `Traffic.cs`; pose `balance` in `Skeleton.cs`): somebody stopped on the street can be asked what they are up to, checked for ID, patted down, made to walk a line, or given a ticket; the quick list holds all five, and passers-by go round the two of them (`StreetStop.GiveRoom`).
- `Sim/EmsCrew.cs`, `EmsVan.cs`, `Ems.cs`, `CotPath.cs`: medics go round an open door, pick up speed, take corners in a curve and look where they go; the free one doesn't get pinched beside the stretcher or run on the spot against something; the stretcher is hardly pushed backwards; in a hallway the one who treats goes first; for the lift each takes the end they are nearer to; people standing about step aside for them (`PersonalSpace.LetBy`).
- `Sim/Combo.cs`, `Sim/HandsUp.cs` (new, C# only, off with `--old-cuffs`; this check leaves them off): punches come as jab, straight right and haymaker (asked in `Fists.cs`, fields in `Plumbing/Sim.Types.cs`); people choose whether and how to put their hands up (asked in `Driver/Ai.cs`, `Commands.cs`, `Civilians/Ai.cs`, `Menu.cs`, `StreetStop.cs`, `Crowd.cs`, `Recorder.cs`, `OthersActing.cs`).
- `Sim/Scuffle.cs`, `Sim/Interactions.cs`: a takedown is a struggle that can be lost (off with `--old-cuffs`).
- `Shared/Stage.cs`, `Shared/ContentSchemas.cs`, `Sim/Stage.cs`: the arms `oneUp` and `bothUp` in a scene (the same in TypeScript).
- `Sim/Beanbag.cs`: a beanbag puts anybody standing on the ground at any range, and shoves whoever lies there; its event says who it hit. (`playcs -- guns`)
- `Sim/Combat.cs` (`Spray`), `HandsOn.cs`, `Driver/Fight.cs`, `Driver/Ai.cs`, `Coughs.cs` (new): pepper spray gets everybody in the stream, whoever they are and whatever they are doing; they cough for 9 seconds, trip more often and take others down with them, and a second burst floors a suspect who is still up and blind. (`playcs -- spray`)

Add a line here with every other change.

```bash
node tools/unity/to-csharp/convert.mjs                                  # TypeScript to C#, about 15 seconds
node tools/unity/rules-check/compare.mjs bar-fight:7                    # one call in both, tick by tick
node tools/unity/rules-check/compare.mjs all --seeds 7                  # every call, about 2 minutes
node tools/unity/rules-check/compare.mjs shift/neighborhood:4 --ticks 19000
node tools/unity/rules-check/compare.mjs horde/bar-fight:3
node tools/unity/rules-check/compare.mjs bar-fight:5 --officers 2       # co-op
node tools/unity/rules-check/compare.mjs bar-fight:7 --speed            # how long a tick takes
node tools/unity/rules-check/compare.mjs all --seeds 7 --lines           # also which voice lines are read in ahead (Core/NextLines.cs)
AGAINST=<another copy of the repo> node tools/unity/rules-check/compare.mjs all --seeds 7   # against the C# there: for making it faster
node tools/unity/rules-check/compare.mjs catalog                        # content/ as both read it
```

It needs the .NET 8 SDK. Where the two part, it prints the tick and the first fields that differ. After the switch the converter is done with, and the C# is what people change.

## Good to know

- `Content.Read` must be set to something that gives the text of a file in `content/` before anything else is used.
- C# has one kind of nothing where TypeScript has two. Where the rules tell them apart: letting go of a prop or a face is `""`, looking straight ahead is `StageRules.STRAIGHT_AHEAD`, and "looked up, found none" is a field that ends in `Known`.
- `patches.mjs` says a few lines of the TypeScript another way before converting. A patch that no longer fits stops the converter.
- The classes are read and written by field name; `link.xml` keeps the player build from stripping them.
- `V8.Pow` has the same misplaced bracket as V8. It looks wrong and is right: every number of the old game was made with it.
