# Where the C# game does something else on purpose

The old TypeScript is the reference: C# copies what it does, faults included. What is different anyway is listed here, one part
of the game at a time, with the reason.

## Taser wires in live C# calls (January 2)

Each strand stops 3 mm before the first solid box along its drawn curve, including shut doors supplied by the existing door check. Either obstruction hides the probe spark. Moving back into the clear restores the lead if it is still attached. This only affects the picture. The rules still decide hits, shock duration and release. The old renderer and recorded playback retain their original behavior. Needs Unity check.

## Sound (A3 and A4, `packages/unity/Assets/Scripts/Audio`)

| Different                                                                                                                             | Why                                                                                                      | Can you hear it? |
| ------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ---------------- |
| No robot voice when a line has no recording.                                                                                          | That was the browser's own, for developers. Unity never had it, so today's Unity game murmurs there too. | No               |
| The list of recordings is read once and not tried again.                                                                              | In a browser the download can fail. In Unity the list is a file on the disk.                             | No               |
| Recordings that finish loading in the same picture are used in the order they were asked for.                                         | Today it depends on which one the computer happens to finish first, which would make two runs differ.    | No               |
| A mouth's shape is up to one picture (1/60 s) old, only while the rules are still TypeScript.                                         | The answer comes back with the one call a picture makes to C#. Goes when the rules are C#.               | No               |
| The live caption of an ad on the car radio comes one picture later, for the same reason.                                              | As above.                                                                                                | No               |
| In today's video player, people are turned down for the narrator one picture later (seen once in 6,300 pictures, right after a jump). | As above. The C# player has it in the same picture.                                                      | No               |

Copied as they are, though they look like faults (for Eric to decide on later):

- Lips worked out from the text, when a line has no lip track: `*stage directions*` are split at commas and full stops before
  they are taken out, so part of one can move the lips.
- Lips from the text: digits make no movement ("10-4" is a closed mouth), and an accented letter splits a word in two.
- Which take somebody uses for a scream or a cry is fixed per person, but counted in the order the files happened to load, so
  it can be another take after a restart.

## Replays, online play, mic and editor

- **Security camera:** the old code crashes when a level has a flat picture (a sprite) near the camera. The C# skips it.
- **Clips:** the browser's download links are not there; Unity writes files.
- **Low-resolution camera look:** its small sheet is emptied for each picture, because Unity keeps what was drawn on it.
- **Level editor:** its map fills the screen. Today's Unity page squeezes it to a thin line, because it does not understand one
  word of the style sheet (`initial`); the browser always did.
- **Words of the incident video:** captions and the radio call end above the player's buttons, wherever those begin. In the old game
  a second line could run under them. A saved clip has no buttons, so there they are where they were.
- **Online:** a server message that is not proper data shows other error words than the browser's.
- **Voice chat:** an answer and an address that arrive in the same picture go out in the browser's order, answer first. Today's Unity build sends the address first.
- **Microphone meter:** gets small pieces of sound as in the browser (128 samples), not the 2048 of today's Unity build.

## Menus, settings and saves

- **A save that cannot be read** is put aside under `ci-save-unreadable`. The old code starts a new career and writes over it.
- **Importing a save and starting over** keep the save from before under `ci-save-before`.
- **A browser career can be brought over once:** a new player gets a card on the title screen, and picks the file they saved in the browser game's settings. It never replaces a career that has something in it. The answer is kept under `ci-browser-import`.
- **A damaged horde record** (the word `null`) counts as no record. The old code crashes.
- **Enter in an open list with no chosen row** does nothing. The old Unity page throws an error.
- **With `--native-menus`, while the play is still the script's:** a short message on the screen, and a command picked in the same moment as the script's turn, come one picture later (about a hundredth of a second).
- **When a film of the rating or a scene cannot be saved**, the C# says so. The old code says nothing.
- **Where today's Unity page does not do what a browser does, the C# does what the browser does:** the demo's card, the microphone test that never stopped, the invisible box after a failed copy, and the size and length limit of the comment boxes.

## Cars, clothes and things people hold

- **Ambulance windows:** every ambulance has panes of its own, so shooting out one leaves the others whole.
- **Things worn for one call** keep their size when a person's look changes in the middle of it.
- **Weave of hanging cloth** is drawn by Unity's own paint (`Paint.shader`), in the same amounts as the browser's.
- **Hair no longer shows through hats.** In the old game it showed in a gap between a cap and its bill, and between a fire helmet and its brim. The bills of the cap and the visor sit about a centimetre higher, a fire helmet's band reaches its brim, a beanie is a little wider, and the crowns are rounder. Check: `dotnet run --project tools/unity/people/hats -c Release`.

- **Somebody being handcuffed turns his back to the officer** and so goes down away from him. In the old game he stayed face to face, and once the cuffs closed he dropped forward through the camera, which is 40 cm from him by then. It is the rules' own switch `handsOn` (`Rules/Sim/Driver/Turned.cs`), set where a call or shift begins (`CallDesk.cs`, `HostRooms.cs`), so a friend's copy has it too; a call hosted by the old server keeps the old way. Besides, his body is kept at least 20 cm from the lens however he goes down (`People/Poses/Cuffing.cs`), and the officer's hands are gone as soon as they let go. The bracelets no longer vanish for a picture as they close, and his wrists stay together while he goes down (they swung half a metre apart). Check: `dotnet run -c Release -- cuffs` in `tools/unity/playcs`.
  In the air a hand hangs down and trails behind the wrist, so its back leads. Only a wall or the floor can push it further. Look at any moment
  without Unity: `SHOTS=<folder> TIMES=2.3,2.5 dotnet run -c Release -- chaos chairs`, then `node shots.mjs <folder>`; `WAV=<folder>` writes the sound.

- **Wilder falls and crashes, on since Eric said yes to them on Jan 2** (`--old-falls` turns them off, `Rules/Sim/Mayhem.cs`): flying bodies bowl over whoever they hit, a car throws more people clear and higher, and bins, mailboxes, flower pots, tables and chairs fly off instead of standing fast. What is knocked away is the rules' to say (`World.knocked`), the same on every screen in a co-op game, and from then on it is in nobody's way; walkers kick it aside. Everybody in a co-op game needs the same switch. Film: `--csharp --film=<folder> --call=chaos:skittles|sidewalk|chairs --seconds=9`, with and without `--old-falls`. Check: `dotnet run -c Release -- chaos` in `tools/unity/playcs`.
  Nobody passes through things: a chair, table or bin only flies off if it has room to go (`Mayhem.Room`), else it stands firm and he lies on or against it; whoever comes down on a table stays on it; what lies where somebody gets up is kicked aside first; heads stay out of walls. That check runs the limp bodies in Unity's own physics engine without Unity (`sh tools/unity/physx/build.sh` once) and measures how deep everybody drawn sinks into walls, cars, furniture, floor and each other (`Depth.cs`). One scene: `-- chaos tumbles:3` throws people at furniture and walls all over town; `LIST=all` names every overlap, `TRACE=<thing ids>` follows a thing.
  Furniture is solid for every body part, also between its joints (`Mayhem.BonesOut`); tables stand firm until somebody knocks them, a limb on its way goes round what stands there (`Mayhem.Round`), and a chair wedged
  between him and a wall hops free (`Limp.Hop`). Arms and hands keep off the real size of people close by (`OffWalls.Girth`, not behind the switch). Check: `SEATS=8 dotnet run -c Release -- chaos` throws some 140 people at chairs and tables.
  A film of a staged scene writes `sunk.txt` beside its pictures: who is how deep in what, tick by tick (`Core/Sunk.cs`). `--call=chaos:chairs:front` films the chairs from straight ahead.
- **Nobody holds his arms into whoever stands right in front of him** (Jan 1, C# only): crossed or half raised arms hang until there is room (`Poser.MakeRoom`). To see here what a film in Unity sees: `ALONE=film CALL=bar-fight TIMES=19,19.2 SHOTS=<folder> node tools/unity/playcs/whole.mjs`, then `shots.mjs`.
- **Everything solid for a falling body is what is drawn** (Jan 1, C# only): what belonged to a place that was taken down is forgotten (`Ragdolls.Forget`), a town that stays for the next call keeps its chairs, and the cars parked for that one call are solid in it. `chaos chairs` checks all three.
- **A limp arm lies on its own thigh or belly, not in it** (Jan 1, C# only): `People/Poses/OffSelf.cs`, checked by `hands`. Whoever lies on his own cuffed hands may press them 5 cm deeper into his back, where nobody sees them.
- **Whoever rolls off his back to get up brings his arms round the side** (C# only, with the harder crashes): in the old game the arm stayed behind, folded over his own shoulder, and the hand came out through the jacket. `Bodies.ArmsRound`, checked by `chaos` (`OwnArms.cs`).
- **Whoever goes down on his front kicks his heels up a little** (C# only, Jan 2): that is how his feet turn over under him. In the old game a foot swung out sideways, square to the leg, until it lay flat (`Steps.Through`).
- **Nobody is dizzy beside a post, a wall or a car** (C# only, with the harder crashes, Jan 2): in the old game somebody who swayed there after getting up looked as if he ran on the spot at it, and might sit down again over it. With something in arm's reach he is steady (`Woozy.Open`).
- **Somebody may fight the handcuffs** (C# only, on since Eric said yes to the clip on Jan 1; `--old-cuffs` turns it off): half way through he twists and drags the officer about. Tap the use key to hold on, shove to put him on the ground once the bar is past 60%, lose it and he is loose. Win and he goes down with the second cuff on. Whoever stands within a meter and a half of where he lands goes over with him. A partner close by makes it easier. `Rules/Sim/Scuffle.cs`, checked by `scuffles`, filmed with `--call=chaos:cuffs`.
- **Somebody cuffed stays cuffed when the medics lift him** (Jan 2, C# only): both hands behind the back, on the way up and on the stretcher. In the old game the arms came loose and hung at his sides. Checked by `patients`. Also in a fall: cuffed arms don't flop, they stay on his back (`OffSelf.Behind`), checked by `scuffles`.
- **"Get off my neck" only with somebody kneeling on him** (Jan 2, C# only): lines about a knee, a neck or a back are left out while no officer pins him, and in the handcuff fight also those about the ground (`DriverYelps.Fitting`).
- **Window panes stop falling people** (Jan 2, C# only, on with the harder car crashes or the wilder falls): in the browser game they fall through the glass and stay hanging over the sill. Shots and eyes go through as before, and the glass does not break.
- **Shut doors stop falling people** (Jan 2, C# only, with the harder car crashes or the wilder falls, `LimpCars.ShutDoors`): before, nothing but feet and shots asked about doors, and somebody thrown against a shut one lay half way through it. Open and swinging doors, and gates, give way as before. Check: `chaos doors:1` and `doors:2` in `tools/unity/playcs`.

## Quik Fuel shop (January 2, report #716)

In native C# the two store aisles extend away from the drinks cases. Four more shelves line the back wall and two more coolers stand beside the first. The new fixtures block movement, sight and shots using the existing furniture rules. The original site markers stay put. Use the same build on both co-op seats.

Stock rests on the boards, the checkout faces the clerk and the outdoor litter pass skips the store footprint. Exterior placements still consume the original sequence of random draws. The original report clip was unavailable, so the particular orange object still needs a visual check in Unity.
## Patrol handling (#715)

Live player-driven patrol cars take a slower steering set, limit hard cornering at speed and slide on the handbrake. Steer into the slide for a quicker recovery. AI, crew vehicles, non-police cars and impact logic retain their own handling. Updated native rules require matching builds in co-op. Needs Unity check.
## Drone pursuit and nets

The live first flight uses navigation and bounded footsteps instead of assigning runner positions along a line. Both runners check car clearance. A direct net catch trips its target and can knock down the other runner in reach with a clear path. Only a direct catch scores or counts toward both netted. Check tour camera timing, rescue and co-op on the same build.
## Coordinated bank robbery

In bank-heist only, two active armed robbers share visible contacts. The lead holds cover and prioritizes the front when officers split up. The second prioritizes the rear and can approach a reported entrance when blocked. Coordination ends when either stops fighting. No changes to the bag carrier, negotiation, damage or weapon timing. Needs Unity check.
## Driving the patrol car (#715)

Seated bodycams hide held tools while keeping the selection. In the live driver view, gloved hands follow the rim on the cruiser and SUV. Raised instrument bezels, vents and radio controls give the dash depth. Needs Unity check.
## Door kick on a live call

A successful door kick shows a right boot on the bodycam and drives the officer’s right hip and knee in outside and teammate views. Uses the existing cooldown without delaying the door. The boot is camera-relative and uses standard uniform colors. Recorded playback is unchanged. Needs Unity check.

## Bug reports and their films

- **A bug report carries the last forty lines of the game's log**, as the desktop app's do. Today's Unity build sends none. The player's own folder is written as `~`.
- **A film that could not be written** is removed from the disk at once. Today's Unity build leaves the piece until the game closes.
- **The footage of the last two calls** can still be sent after the next one began, and never goes with the wrong call.

## Everybody and everything in the picture (`views.ts`)

- **The medic's bag** is not built anew when a mask or pads are merely not mentioned any more.
- **Blood splats** have no ink line or shine (the old game shows those only with the test look `comic`), and fall the same way for everybody in a co-op call.
- **Walls hidden for a camera** come back in the next picture, not in the same one.

## Put right after the move (Jan 1, 2027)

- **Settings that did nothing** are gone: how round people are, and the choice of a listener (there is one, and it needs no internet).
- **Somebody already lying down** answers "hands" and "stop" where he lies instead of starting to walk or turn.
- **Things that hang on a wall** go with the wall when a camera circling a room hides it.
- **The best fall** of a video isn't filmed by a partner who stands with his camera against something.
- **The data center** has a picture in the list of calls.
- **The sky** of a call is the sky of its hour, in the call, its video and behind an open front door (Duck Pond, the noise complaint and others were grey or black).
- **The fields by the church** have no black holes, and a headlamp on somebody lying down throws no beam.
- **Key hints** don't say again what the prompt already says, and letters on signs are measured before they are painted, so they fit.
- **A camera circling a room** leaves nothing hanging in the air where a wall was taken away: window panes, panels, lamps, the bricks, sign and awning outside, or the glass of a jukebox. Tall furniture goes whole or stays whole, and the shops further on keep their fronts. Signs keep their letters, and a hanging sign goes with its letters. What was in the way stays away for a second, so nothing blinks, and so does a pillar or a wall right in front of the lens.
- **The incident video**: the drone's display and every label stay above the buttons and off the subtitles, and "Caption size" counts there too.
- **A jump in the incident video** leaves pools of blood as big as they were at that moment (they began again from nothing).
- **An officer who stays down** is shown by a camera under the ceiling or on a pole 2.6 s after the fall, if they lie there for more than 7 s. After 5 s of that it goes on to the next still, shot or words of the narrator, or to its summary; at once where no camera sees them. Whoever picked the bodycam view keeps it.
- **Blood on the lens** of the video stays on the camera it fell on (it was on every other camera too).
- **The video's summary page**: the newspaper ends above the buttons, and the press release's heading has no dark edge.
- **Co-op on the online game** from the installed game keeps trying for about 90 s and says the server is waking up (it asked once). As in the browser.
- **The horde** has no radio call, task list or "Code 4" of the bar fight; on patrol with no call running there is no "Code 4" either.
- **A ticket** for somebody who was stopped for nothing in particular names no reason (it said "{reason}").
- **The talk list** keeps off the readout on the taser.
- **Title screen**: one card at a time. **Credits** name what this game is built with.
- **The car's computer** stands above the "F8 Bug?" button, and the horde's line goes under a radio message instead of over it.
- **The horde** offers no lines to say to the man of the bar fight, and the note of a town secret goes under the horde's own line.
- **A chair in the street of the horde** is drawn as a chair (it was a brown box), and no rioter walks through it, with big crowds or small ones.
- **Limp hands** (Eric, Jan 1) fold at the wrist only towards the palm or the back of the hand; the forearm turns first. In the old game a hand
  on the floor or against a wall could fold up to 90 degrees sideways over the thumb. In the air they hang, and the fingers stay loose instead of
  opening and shutting with the elbow. Check: `dotnet run -c Release -- wrists` in `tools/unity/playcs`.
- **Everybody's hands** (Eric, Jan 1) turn and bend for what they do (`People/Poses/Palms.cs`): palms to the front with the hands up or to stop
  somebody, up in a shrug, down on a lap. In the old game a hand was always in line with its forearm, thumb up. Runners and people throwing a
  punch make fists, and hands no longer jump when they let go of a steering wheel. The arms are where they were. Check: `dotnet run -c Release -- hands`
  in `tools/unity/playcs`; `tools/unity/people/compare.sh` tells hands apart from the rest.
- **Hands keep out of people who stand close by** (`OffWalls.OthersBy`): they went right through an arm or a face next to them. In 40 s of a full bar
  that was 392 pictures, now 95, mostly quick swings. The same check counts them.
- **Chairs, toilets and benches** have a seat and a back for whoever falls on them. They were one block as high as the back, so people thrown onto
  a row of chairs lay a metre up, on nothing. Unity's physics now has sofas in their real shape too (`SoftSeat` in `Rules/Sim/LimpCars.cs`).
- **Harder car crashes, on since Eric said yes to them on Jan 1** (`--old-crashes` turns them off, `Rules/Sim/Smash.cs`): a struck car is shoved and spun and takes along who
  and what is in its way; metal folds, hoods, lids, light bars and ladders come off, with sparks, glass and steam. More in `docs/unity-port.md`, "Cars".
- **Your own team** can be shot: a round leaves a wound where it lands, and a second one finds them on the ground.
- **A driver going for a weapon** walks back and leans into the car for it instead of having it in the hand.
- **An open car door** is solid for everybody, and arms of people in cars stay out of the door, the wheel and the dash (`People/Poses/SeatRoom.cs`).
- **Medics and officers** never share a spot: backup kneels beside them to cuff and then steps back. Nobody calms down right after a shot.
- **The K9** comes only when called, and **the talk list** drops what has been answered or no longer fits.
- **Voices**: each person keeps one speed (and so one pitch) all call, whatever the mood; the bodycam's mic bends loud voices about half as hard.
- **The share video** is only made when somebody asks for it.
- **By day** nobody says "tonight" or "Late": another recorded line takes its place or it is left out (`Rules/Sim/Dialogue/Hours.cs`). A new night line in a call that can also happen by day goes in the list there.
- **Dispatch** repeats a line only when it was talked over in its first quarter, and its caption goes away in between. What is no longer true (Unit 14 or the ambulance "en route" when they stand there) isn't said.
- **The Internal Affairs card** has lines of its own for an officer who was shot or beaten, and for shots that hit nobody.
- **Captions** stay left of the car's small screen; with big text the screen moves above them.
- **Wheels** fill their arches, and ordinary people wear caps instead of bare visors.

- **The beanbag shotgun** knocks down whoever it hits at any range (in the browser only up to 15 m), and you see and hear it land: a flying bag that bounces off, a jolt, a yelp.
- **Chunks** fly out of people again, smaller than they once were: from the shotgun, the rifle, and a pistol round on a spot already hit. The widest hole is smaller than in the browser.
- **Pepper spray** gets everybody in the stream, not only the nearest. All of them cough, also on the ground or in cuffs; the blind trip over, or blunder into others and go down with them. A second burst floors a suspect who is still up.

## New in the C# game

- **Big crowds** (`Rules/Sim/Mobs.cs`): up to 100 more people at a call that asks for them with `WorldOpts.mobs`. Eric said yes to them on Jan 1. The native build has them (`--small-crowds` turns them off); the ordinary build is too slow for them and only has them with `--crowds`. People gather round 34 calls and friends walk the streets in groups (`Rules/Sim/Gather.cs`), and the horde has twice as many rioters, with as few as before swinging at once. Real Calls stay as they are. People further away have a simpler body and are posed less often (`Core/Glances.cs`, `People/Bodies/Rough.cs`), which changes nothing in the rules. See it: `--csharp --call=look:park-streaker`, `look:street`, `horde`, or `crowd:60`. Check: `dotnet run -c Release -- crowd` (also `crowd calls 0/4` and `crowd film`) in `tools/unity/playcs`. How many come is settled before a call or shift begins, by how earlier ones ran on the host's computer: half at first, then a quarter to all of them (`Core/CrowdRoom.cs`, `--crowd-room=0.5` for always half).
- **After a shot the crowd doesn't come back to its old spots** (big crowds only): about half of those who ran stay well away, the others stand further off, behind a car or a corner if there is one. Nobody in a group wears somebody else's clothes. In a shift, friends out walking who are far away and out of sight turn up round a corner near an officer, so a street on foot isn't empty; there are never more people than before, and both co-op screens show the same ones.
- **Dispatch answers a call for backup or an ambulance in the middle of a talk** (Jan 2, C# only): in the browser game the answer waits for the end of the talk, and is dropped if the help has come by then. The sound plays it after the line being said then (`Answer` in Audio/SpeechQueue.cs), and talk doesn't cut it off. It names the time that is left as it is heard (`Backup.TimeLeft`: "about 10 seconds out", where the browser game always says twenty), and the call's own "E.T.A. four minutes" line is dropped once the officer has called. Checked by `ONLY=daytime`.
- **More to do at a street stop** (Jan 2, C# only): in the browser game somebody stopped on the street could only be let go. Now they can be asked, checked for ID, patted down, made to walk a line and given a ticket (`Rules/Sim/StreetWork.cs`). Its 40 new lines have no recordings yet.
- **Medics move like people** (Jan 2, C# only): see `Sim/EmsCrew.cs` in `tools/unity/rules-check/README.md`. Check: `ONLY=medics ALONE=reported node tools/unity/playcs/whole.mjs`.
- **A takedown is a struggle** (Jan 2, C# only; `--old-cuffs` turns this and the next four off): the use key grabs him, tapping it hangs on, shove throws him once the bar is past three quarters. Too slow and he slips out and runs or swings. From behind it is easier, and somebody who has given up goes down at once. `Rules/Sim/Scuffle.cs` (`Tackle`), drawn in `People/Poses/Clinch.cs`.
- **Cuffs off** looks like cuffs on: his back turned, both hands at work, the bracelets open one after the other, and he rubs his wrists.
- **A kneeling man's hands** go behind him while the cuffs go on. They were on his knees.
- **People choose whether to put their hands up, and how** (`Rules/Sim/HandsUp.cs`): high, by the head, in front, behind the head, or only one. Who doesn't want to folds his arms, shrugs, waves it off or points, and may come round when told again. A gun on them settles it for bystanders.
- **Punches** (`Rules/Sim/Combo.cs`): a jab, a straight right, and a haymaker for whoever keeps going. A miss or a pause starts again at the jab. Everybody's fist is there when it lands; poses eased it, so it arrived after his head had gone back (`Striking` in `People/Poses/Life.cs`).
  Checks for all five: `dotnet run -c Release -- takedowns` in `tools/unity/playcs`, or one part of it: `tackle`, `clinch`, `off`, `cuffing`, `choose`, `looks`, `punches`, `films`. Films: `--call=chaos:hands:tackle|slip|punches|off|kneel|up` (`Core/StagedHands.cs`).

## Optional door kick

With `--new-kick`, a kick waits five game ticks for impact before the lock, door, sound and reaction change. Every player in a test session must start with the same setting. Leaving the switch out restores the immediate swing with no kick animation. Both live views aim at the latch side. The short officer model steps forward visually without moving the player's collision position.
