# How to write a scene

A scene is a conversation that plays in order. One person speaks, then the next, and the player's
choices send it one way or another. A call can hold several. They sit in the call's own file as
`scenes`, a list:

- an ordinary call: `content/incidents/<call>.json`
- a Real Call (its own screen, never in a patrol shift): `content/real/<call>.json`

Outside its scenes a call works as it always has, using its mood lines (`lines`, `civilians[].say`,
`story`, `dispatch`). Those are the fallback, so keep them, and write them short and plain: they are
picked one at a time and can land anywhere. Read a whole call out with `npm run scene -- <call id>`:
it
prints each scene as a script (`--all` for every way through, start to finish) and says what is wrong
with the file.

## An example

```json
"scenes": [
  {
    "id": "doorway",
    "within": 3,
    "start": "hello",
    "nodes": [
      {
        "id": "hello",
        "steps": [
          { "who": "officer", "say": "Evening. Somebody called about a, uh, a noise?" },
          { "who": "driver", "say": "No." },
          { "wait": 2 },
          { "who": "neighbor", "say": "Yes they did-" },
          { "who": "driver", "say": "Go inside, Carol.", "gap": 0 },
          { "who": "driver", "say": "I had two. Two beers.", "if": "drunk" }
        ],
        "fork": {
          "choices": [
            { "label": "Who's Carol?", "say": "Who's Carol?", "next": "carol" },
            { "label": "Hands out of your pockets", "cmd": "hands", "say": "Take your hands out of your pockets for me.", "next": "pockets" }
          ],
          "silence": { "after": 8, "next": "carol" }
        }
      },
      { "id": "carol", "steps": [{ "who": "neighbor", "say": ["I'm Carol.", "Me. I'm Carol."] }], "done": true },
      { "id": "pockets", "steps": [{ "do": "handsUp" }, { "who": "driver", "say": "They're cold.", "gap": 1 }], "done": true }
    ],
    "broken": { "gun": ["Whoa, okay."], "tased": ["Carol! Carol, get the-"], "any": ["What are you doing?"] },
    "away": { "dist": 9, "lines": ["Is that it?"] }
  },
  {
    "id": "cuffed",
    "within": 5,
    "if": "cuffed",
    "start": "a",
    "nodes": [{ "id": "a", "steps": [{ "who": "driver", "say": "Can somebody turn the oven off?", "gap": 1.5 }], "done": true }]
  }
]
```

## The scene

| Field            | What it does                                                                                                                                                                                  |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`             | Its name, for people reading the file.                                                                                                                                                        |
| `with`           | Who it is with: `driver` (the main suspect, the default even when he is on foot), `extra1` to `extra3`, or a bystander's id.                                                                  |
| `within`         | It starts when an officer is this close to them, in metres. Default 4. Use 2.6 for a car window.                                                                                              |
| `if`             | It only starts while this is true (see Conditions).                                                                                                                                           |
| `when`           | It only starts once this has happened, in the condition language `triggers` use: `{ "event": "tased" }`, `{ "after": 40 }`, `{ "near": "barDoor", "radius": 3 }`.                             |
| `first`          | `true`: the talk keys do nothing until it starts. Only for a call that is built around its opening.                                                                                           |
| `start`, `nodes` | The part it starts at, and its parts.                                                                                                                                                         |
| `orders`         | An order with its own part: `{ "ground": "noWay" }`. The order is given and he does it or not by the usual rules, then the part `noWay` plays. Use `if: "kneeling"` in it to tell which.      |
| `broken`         | What the person it is with says when it stops early, by cause. One line each time.                                                                                                            |
| `away`           | The officer walks off further than `dist`: the scene waits, and these are said after them, in order. It picks up where it was when they come back.                                            |
| `close`          | The officer comes closer than `dist`: one of these is said (once each, in order), then nothing for six seconds, or until they back off. Someone set on running does, if they stay that close. |
| `ignores`        | Causes that don't stop it, such as `["gun"]` for a scene where guns are already out. With `shot`, a hit that puts the suspect out of the car still does.                                      |
| `stubborn`       | `true`: he does nothing he is told while it runs. The order is said, he answers with one of his `refuse` lines, and the scene goes on.                                                        |
| `acted`          | `true`: everyone acts out their lines and listens with their body, from the words alone, and lips shape the words.                                                                            |
| `props`          | Loose things the scene moves (only a cake so far; ask for more).                                                                                                                              |

Each scene plays once. Only one plays at a time: the first in the list whose moment has come. So put
the opening first, and the "after" scenes (cuffed, tased, a second person) below it. A scene waits up to
four seconds for people to stop chatting before it starts.

An ordinary conversation never starts while a weapon is out, or once anyone has been hurt, chased or
cuffed. For a scene that belongs after that, say so: give it a `when`, or an `if` with one of `cuffed`
`down` `prone` `kneeling` `handsUp` `armed` `gunOut` `fight`.

A shared walk-on (`content/incidents/walk-ons.json`) can have `scenes` too. They come after the call's
own, and only when that person turned up.

## A part (`nodes`)

Its `id` is letters, digits, `-` and `_`, without spaces.

`steps` happen in order, then exactly one of these:

| Field    | What happens next                                                                                                                                          |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `next`   | Straight on to another part.                                                                                                                               |
| `fork`   | The player picks, from 1 to 4 `choices`. `silence` is what happens if they say nothing for `after` seconds; without it people wait.                        |
| `branch` | The first whose `if` holds: `[{ "if": "lied", "next": "caught" }, { "next": "fine" }]`. The last has no `if`.                                              |
| `random` | One of these parts, by the luck of the call: `["a", "b"]`. This is what makes a call worth playing twice.                                                  |
| `done`   | The scene is over and the call goes on by the ordinary rules.                                                                                              |
| `end`    | The scene is over and so is the call, after this many seconds. Add `"reason": "warned"`, `"ticketed"` or `"cleared"` if that is how it goes on the record. |

A choice is `label` (what the player reads, 52 letters at most), `say` (what the officer says; leave it
out for something done without a word), `next`, and if wanted `if` and `cmd`. `cmd` is an order from the
wheel that means the same: `out`, `hands`, `stop`, `turn`, `walkback`, `knees`, `ground`, `drop`,
`behind`, `comeHere`, `leave`, `getBack`; or a talk key: `warn`, `ticket`, `sobriety`, `arrest`,
`license`; or a radio call: `ems`, `backup`, `plate`, `runLicense`, `shotsFired`, which is then really made,
in the choice's own words. It counts from the moment only talk is left before the choice; earlier, an order stops the scene
like any other. For anything but the radio it only picks the choice: the script still has to do what follows (`do`, `end`).

**The player says the officer's side.** In an ordinary call a choice comes in the first seconds and then every few
lines, with at least two things to say and a different answer to each. Nothing happens until the player picks, so
there is no `silence`: write a "Say nothing" choice instead. `"once": true` makes a choice a side question: asked
once, then the same choice comes back without it. `packages/sim/qa/choices.qa.test.ts` holds every call to this.
Only the Real Calls, which play a real video, let the officer talk by himself.

## A step

| Step                                                                                                | Meaning                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `{ "who": "driver", "say": "..." }`                                                                 | A line. `who` is `officer`, `driver`, `extra1`, `dispatch`, `unit14` (on the radio), a bystander's id, or `phone:mom` (a voice out of a phone; any name after the colon, each with its own voice). **Bystanders can have turns.** A person who isn't at the call this time is skipped.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `"say": ["...", "..."]`                                                                             | Different wordings of the same line; each run of the call uses one.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `"gap": 2`                                                                                          | Silence before the line, in seconds. Left out, a pause worked out from the words in `dialogue/pace.ts` (shouts overlap, awkward answers hang). Real Calls: a third of a second.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| a line ending in `-`, then `"gap": 0`                                                               | The second person cuts the first one off. Write the first line only as far as it gets: the voice reads what is there.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `"over": 1.5` on a line                                                                             | It starts that many seconds before the last line ends, and both are heard: people shouting at once. Keep it for real rows; captions show both.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `"take": 2` on a line                                                                               | The second recording of it, for words that come back (`3` the third, up to 9): the same shout never sounds twice the same. The first plays if that one isn't recorded.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `"loud": 3` on a line                                                                               | How loud, for a line that is really yelled: `3`. Leave it off everything else: plain talk is equally loud for everybody, in scenes and outside them, and a line with `!` is a shout by itself. (`"talk"` on a scene no longer does anything.)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `"beats": [{ "do": "shake", "on": "don't" }]` on a line                                             | A gesture on a word: see "Beats" in `docs/staging.md`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `"acting": "caught, shrug@whatever"` on a line or an answer                                         | Faces and gestures for the line in short: see "Acting" in `docs/staging.md`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `{ "wait": 3 }`                                                                                     | Nobody says anything.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `{ "do": "exit" }`                                                                                  | The main suspect does something: `exit` (gets out of the car), `handsUp`, `giveUp` (turns his back with his hands behind him, ready for the cuffs: end every arrest with this or `kneel`), `kneel`, `run`, `reach` (goes for whatever he has), `gone` (is no longer here; only with the camera off). `wake` (a slumped driver comes round) and `aid` (he gets first aid, Narcan if it was pills). `run` is on foot, so get him out of the car first; `handsUp`, `giveUp` and `kneel` do nothing in the car. `disarm`: he has put his gun down, so he won't go for it any more and one set on fighting gives that up (show the gun with acts). After `run` or `reach` the scene ends by itself. For a stop played for real there are also `pull` (dragged out of the driver's seat to the ground; ends with the flag `pulledOut`), `layDown` (face down, hands ready for cuffs) and `load` (in cuffs, into the back of the patrol car). `getUp` puts him back on his feet from the ground or a tase, before he does anything else. |
| `{ "pass": true }`                                                                                  | What the call's `passing` describes comes through once (`from`, `to`, `top` speed, `clear` metres): the rail truck. It stops for anyone in its way. Flag `passed` when it is clear; wait for it with `until`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `{ "until": "atCar", "max": 9 }`                                                                    | Waits until a flag or condition is true, or `max` seconds have gone.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `{ "drive": "leave" }`                                                                              | The stopped car drives off along that route of the call's `stopCar`. Flags: `left:leave`, then `arrived:leave` at the end of it, or `boxedIn` when the patrol car is in the way. The scene doesn't wait for the officer while the car is moving.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `{ "drive": "clear", "by": "officer" }`                                                             | Someone else drives it: the officer who pressed the key (they are put in the seat and get out where it stops), or a bystander's id. Every route needs a `clear`-like path that is out of the way of people lying on the ground.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `{ "window": 0.45 }`                                                                                | The driver's window: 0 open to 1 shut.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `{ "siren": true }`                                                                                 | The patrol car's siren on or off. The player can still work it with L.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `{ "pose": "phone" }`                                                                               | A gesture until the next one: `chest` (taps it), `phone`, `reachOver`, `eat`, `none`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `{ "sound": "phone" }`                                                                              | `phone`, `carDoor`, `crinkle` or `squish`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `{ "place": { "officer": "roadCop", "driver": "manRoad" }, "look": "driver", "clock": "10:02:11" }` | Everyone named is somewhere else, standing, with nothing going on: another place, or later the same day. `officer` is every officer, side by side. Only with the camera off, so put it between `cam` `off` and `on`. `look`: what the officers then face. `clock`: what the bodycam and the replay show from there on.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `{ "do": "attack" }`                                                                                | The main suspect, on foot, goes for the officer: a fist fight, or a grab for a gun that is out. The ordinary rules take over.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `{ "cam": "off" }` / `"on"`                                                                         | The bodycam goes dark or comes back. People can still be heard. The screen says the officer switched it off, so for a jump ahead add `"later": "10:02 AM, Quarry Road"`: it then shows that time and place instead.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `{ "act": { "who": "kara", "do": "stand" } }`                                                       | Someone moves, points, walks over, puts something down, or a piece of the scene changes: `docs/staging.md` has all the words.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `{ "flag": "sawCake" }`                                                                             | Remembers something, for a later `if`, and for an ending (`"when": { "flag": "sawCake" }`). With `"in": 70` it goes up that many seconds later, whatever has become of the scene by then (a clock on the wall).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |

Any step can have an `if`; when it isn't true the step is skipped.

A `fork` may list up to eight choices, and the player is offered the first four that fit. Put the ones that come and go (a thing a searcher found) first.

With `use`, `"at": "driverDoor"` says where: a point, a person or a piece. Without it, it is done beside whoever the scene is with.

A choice may have `"use": true`: it is made with the use key (F), close enough to touch, such as pulling
someone out of a car. For someone in a car that means standing at their door.

## Conditions (`if`)

One of these words, or a flag's name. Put `!` in front for "not". A list means all of them.

- How he came to the call: `drunk` `nervous` `hostile` `calm`
- What he is going to do, rolled in secret: `fight` `comply` `flee`
- He has told the officer something untrue (from the call's `story`): `lied`
- What he is doing: `asleep` (slumped at the wheel; he says nothing until he wakes) `seated` `standing` `handsUp` `kneeling` `prone` `cuffed` `down` `armed`
- The officer has something drawn: `gunOut`
- An officer is in the patrol car: `driving`
- More than one player: `coop`. Three or more: `crew3`. Four: `crew4`
- Which driver it is: `type:stoner` (any id in `content/dialogue/personalities.json`)
- A rolled word of the call's `story`: `var:record=suspended` (for `record` there is a shorter way:
  `record:suspended`)
- Which version of the story is true this time: `version:plate`, the `id` of an entry in the story's
  `cast` (give the entries an `id` if they have none)
- An earlier scene was cut short (a gun, a shot): `broke:window`, the scene's `id`. For the scene that picks up
  what is left, so the call can't get stuck
- `{ "lift": "bed2Door" }` in a trigger's `do` takes a door off its hinges and leans it on the wall beside the frame: open for good, for everybody
  (`liftDoor` in `sim/src/doors.ts`). Follow a `together` choice with it. `near` in a trigger takes a stage piece too: `{ "near": "tomatoes", "radius": 1.7 }`.
- `{ "send": "clerk" }` in a trigger's `do` has a bystander walk out by their own exit, as if told to leave.
- A bystander with `"until": "rayComing"` is not at the call yet: nothing that happens there scares them before that flag is up.
- A scene that should start in the middle of a gunfight needs a `when`. With only an `if`, it waits for a call where nobody has shot and no gun is out.
- In a shootout, two officers who can both see a gunman from different sides shake him (`flanked` in `sim/src/driver/shootout.ts`): splitting up is worth something in every one of them.
- Two people out of each other's earshot: `apart:kara,driver,8` (at least 8 metres; `officer` works too, for the nearest player). A named point works in place of a person, so `!apart:driver,gateFront,.3` means he has got there

## What the player can do in the middle of it

They can do anything they always could. A scene stops for good, and the ordinary rules take over from
where everyone is standing, when one of these happens:

| Cause                  | What it was                                                                                                           |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `gun`                  | A weapon comes out.                                                                                                   |
| `shot`, `tased`, `hit` | A shot, a taser, or a punch, shove, spray or takedown.                                                                |
| `cuffed`               | Handcuffs go on.                                                                                                      |
| `order`                | An order that isn't a choice's `cmd` and isn't in `orders`.                                                           |
| `ran`, `weapon`        | He runs, or goes for a weapon. He won't do it by himself in the middle of a scene; the script has to send him (`do`). |

When the officer walks off, the scene waits for them to come back. Meanwhile the talk keys and the radio
work as usual, so they can talk to somebody else. An order still stops the scene.

The picture always comes back when a scene is over or stops, except when the call ends with it (`end`).

While people are talking the questions and calm words do nothing, and the radio waits for the next
choice. If the call should have something to say after it goes wrong, give it a scene for that (`"if": "cuffed"`,
`"when": { "event": "tased" }`). People who are hurt or dead say nothing.

While a scene plays nobody else at the call speaks, except pain. Radio news waits for the next choice, or the end.
Everything works in co-op; any officer can make a choice.

## Writing it

- `docs/writing-voice.md` has the voice. In a scene the joke is the situation; nobody in it is joking.
- Words are read out exactly as written, so write what should be heard. No stage directions inside a line.
- `{owner}`, `{reason}` and the call's other story words, and `{address}`, work in a line. Each value is a
  separate recording, so use them only where they matter.
- Officer lines are spoken by the player's one officer voice, whoever plays.
- A call built on another (`"base"`) does not get the other call's scenes: write its own.
- From real footage: the whole thing, in order, in the words people really said, stumbles and dull lines
  included. Rewording removes the humor. Change a line only when it doesn't work, or when it holds a name, a
  plate, an address or a place. Never the real face or a voice made to sound like the real person.

A scene with `"ignores": ["gun", "order", "tased"]` plays on through those: for a struggle whose script already
has them in it.

## The rules for every new call: a crew, and alone

Eric (Dec 26): future calls are built with co-op in mind, "but always able to play solo". Decide this before writing the talk.
`callsForACrew.test.ts` fails for a new call that has nothing for a second, third or fourth officer.

1. **Alone comes first.** One officer can finish the call and hear all of its best parts. Nothing the call needs may hang on a second
   pair of hands: the buddy, a bystander, the clock or a word from you does what nobody got round to. Extra goals show with `if: "coop"`.
2. **Together, then apart, then together again.** Open with something everybody has to do, split the crew over two or three
   places or jobs, and end with something that needs what each of them found or heard.
3. **Work for hands and feet, not more talk.** A talk holds two people. The third and fourth search, carry, hold, mind a door or put something
   out. Friends are on their mics, so officers three and four need no written lines.
4. **Jobs are taken by walking up to them.** Nobody is given a role, and anybody can do any job, also when a friend leaves.
5. **It pays off within a minute.** What the searcher brings gives the talker something new to say.
6. **It is harder with more officers, or stranger**: a man who starts again when nobody stands by him, a drone for each officer, one more walk-on.
7. **At least one thing goes wrong for an officer that a partner has to fix**, in a comedy: a raccoon on the camera, powder in the face.
   A serious call gets quiet jobs instead (his bag, a blanket) and no jokes.
8. **Check it with one, two and four.** A test that plays it alone and never touches the extra jobs, a test where somebody else does them, and a film with
   every officer moving (`--crew 4`).

## Something for the third and fourth officer (`crew`)

A scene keeps two officers busy at most (`beside`, or a second talk of its own). The `crew` field of a call gives the others
jobs. Every call must still play from start to finish with one officer, so nothing the call needs may hang on it. The
example is `bar-fight.json`; the rules are in `packages/sim/src/crew.ts`.

- `strangers`: who is sure to walk in with the third officer, then the fourth. An id, or `any` for one of the shared walk-ons.
- `finds`: pieces of the `stage` that can be picked up with F, by anybody, alone too. Each raises its `id` as a flag, and
  everybody sees who found what. Give a choice in the talk `if: ["phone", "!phoneAsked"]`: what the searcher finds is
  a new thing for the talker to say. Pay it off soon, not at the end of the call.
  "Third Time Today" shows the quiet kind: his napkins, his bag and a blanket, each handed to him in the talk.
  `stays: true` is for something you only look at or count, and `reach` for something wider than an arm's length.
- `sneaks`: people who try to walk out with something, one at a time, with three officers or more. `caught` is what they
  say each time somebody is in the way, `gone` what somebody else says when one gets out. The flags are `sneaking`,
  `caughtOne` and `gotAway`. `"after": "burst"` keeps them in their place until that flag is up.

- `pull`: the fight at the start takes everybody to break up. With two officers or more each has to pull a man out of it with F
  (`label` is the prompt, `off` what he says, `back` what he says when he is let go of) and stay with him. The rules are in
  `driver/pull.ts`. Alone, the fight ends as it always did. The flag `brokenUp` is raised either way: start the talks from it.
- `until`: the call is a case to be put together, and stays open until this flag. The suspect waits between the talks, and an
  officer can walk off in the middle of one and start another. What had been told by then (a flag was raised) stays told.

### Everybody has to take hold (`together`)

A choice that is a job for hands (`packages/sim/src/heave.ts`; the example is "The Eighty Dollar Ticket"):

```json
{ "label": "Lift her up", "next": "up", "together": ["Don't you drop me."] }
```

With two officers or more it only happens once every officer who can help has walked up and pressed F. The lines are what the
person says as the second, third and fourth take hold (at most three). Somebody who is down, away or in a car is not waited
for, and after `HEAVE.wait` seconds whoever has hold does it without the rest. Alone it is an ordinary choice.

Everybody else is drawn with both hands on it, stepped up and side by side, for as long as they hold (client `render/liftCrew.ts`): nothing to set up in the call.
For something wide, name a stage piece with `w` and `d` in its `params` (the lawn full of flamingos): everybody can take hold of
its edge, and is drawn there until the piece changes.

### Several jobs at once (a hub)

"Ten Dollars of Regular" has three at the same moment: his truck, the man, and the fire. The node `jobs` has no steps and holds
only the choices. Each job raises its flag first (`truckGoing`, `rolled`), does its thing without waiting for the end of it, and goes
to `more`, which sends the talk back to `jobs` for whatever is left. Give each job an objective with a `now` flag: a crew sees all of
those at once, one officer sees the first. Alone, the buddy or a choice ("Take your time") does what
nobody got round to; `silence` is for the Real Calls only (`choices.qa.test.ts`).

The third job is no choice at all: the **fire extinguisher** in the cruiser's trunk (`packages/sim/src/extinguisher.ts`) works in every call
with a cruiser that opens, whenever something is burning. It puts out fires and people (`driverDoused`), cools a scene's own `groundFire`
(`low`, then `out`, with the flags `fireOut` and `foughtFire`), and blinds whoever gets it in the face, partners too. It holds 12 seconds.

### Somebody has to do it (`duel`)

Rock, paper, scissors between two or more officers, on the fork of a node (`packages/sim/src/duel.ts`; the example is "In Use"):

```json
{
  "id": "duel",
  "steps": [],
  "fork": {
    "duel": { "tie": "again" },
    "choices": [
      { "label": "Rock", "next": "lost" },
      { "label": "Paper", "next": "lost" },
      { "label": "Scissors", "next": "lost" }
    ]
  }
}
```

Everybody picks unseen, then everybody sees all the hands. The losing hands play on until one is left; `tie` is the node in between
and leads back. A later choice with `"loser": true` is only for the one who lost, or for anybody once he has gone. Someone who
picks nothing for 12 seconds has a fist out. One officer alone can't play: put a `branch` on `coop` in front of it.

### Something all over your camera (`splat`)

`{ "splat": "dye", "at": "bag", "range": 4.2 }` covers the bodycam of every officer within range of that person or piece
(`packages/sim/src/muck.ts`; `dye` or `sugar`, the bank heist and the donut heist). A partner wipes it off with F, three wipes. It thins out by
itself: in 7 seconds alone, in 16 with a partner who should be wiping. Add a kind in `MUCK_KINDS` and its colour in `bodycamPass.ts`.

### An animal on your camera

In the raccoon flood there are more raccoons for every extra officer, and one of them can grab hold of an officer's face (`CLING` in
`critters.ts`). He can't get it off himself: a partner has to, with F or by any rougher means. It never happens alone.

New officers' lines are for the people they talk to. Nobody writes lines for the officers to each other: friends are on their mics.

## Trouble during a scene

A suspect puts off whatever he was going to do while people are talking, with two exceptions (not for a
real call, which plays as it happened):

- **Nobody answers him.** With a choice open and no answer for 14 seconds, one who came to `fight` or to
  `flee` stops waiting.
- **He is told to turn round.** `{ "do": "kneel" }` is the moment it shows: two in three of those who came
  to fight or run do that instead of kneeling. Lines after it are only said if he kneels.

## What they yell when force is used

`pain` in the incident, next to `scenes`: each person's own yelps, so nobody screams in somebody else's
words. Leave a person or a moment out and the shared ones in `sim/src/driver/yelps.ts` play. Not inherited.

```json
"pain": { "driver": { "shot": ["Aah! Oh my God!"], "tased": ["Aah! Turn it off!"], "givesUp": ["Okay, I'm done."] },
          "kara": { "scared": ["Okay, okay. I'm not moving."] } }
```

Moments: `shot`, `hit`, `tased`, `sprayed`, `held` (fighting or pinned on the ground), `running`, `charging`,
`givesUp`, and for bystanders `scared`. Start a scream with "Aah!" and then words: the voice engine reads
"GAAAH" and "AAAGH" as letters. Don't name the leg or the arm in `shot`, it plays wherever they were hit.

## From a real video

The whole way from a video to a Real Call is in `docs/real-calls.md`.

## A call that is not a comedy

- `serious` on the call: what became of him, the department's version and the paper's headline, for each way
  it can end (`dead`, `hurt`, `held`, `free`). The review, the video and the paper use these in place of
  their stock jokes, and call him by its `noun`.
- `anyway: true` on a scene: it plays even when the person it is with is dead or has left. Use it on the
  scenes that pick a call up again after it is cut short, or the call can stick.
- `shot` in an `if`: a bullet has hit him, whether or not he is still standing (`down` waits until he falls).
