# Traffic stops: a start, a middle and an end

Most stops are ordinary. A few go bad. You don't know which until you've talked to the driver. The
call is `content/incidents/traffic-stop.json`; on-view stops on the patrol map reuse it. The driver
stays seated (see docs/dialogue.md).

## Why you pulled him over

Each run rolls a story var `reason` ("doing 58 in a 35", "a taillight that's out", "expired tags"...).
The officer's `explain` line is "I pulled you over for {reason}." (any command text in an incident's
`commandText` is filled from the story, and so are radio and dispatch lines). A car you lit up on
patrol was speeding: the shift passes `storyVars: { reason: 'doing 58 in a 35' }` into the world
(`WorldOpts.storyVars`), and pinned vars win over rolled ones. The briefing card is shown before
anything is rolled, so its "Reason" row stays neutral.

"Know why I stopped you?" (`why`) leads the quick list at the window, before the license. He
either owns up (with a joke) or pretends not to know.

## Who he really is

The story's `cast` has six records, picked by his intent (`weight` by intent). The intent odds are
comply 0.55, fight 0.25, flee 0.2, and the casts are weighted so a clean driver almost always
complies and a warrant or stolen-car driver almost never does.

| Record     | Var `record` | What is true                                     |
| ---------- | ------------ | ------------------------------------------------ |
| Clean      | `clean`      | Nothing. The most common.                        |
| Suspended  | `suspended`  | License suspended.                               |
| Expired    | `expired`    | Registration expired.                            |
| Drinking   | `dui`        | Drunk (`drunk: yes`): smell, tests, "nothing".   |
| Warrant    | `warrant`    | Aggravated assault warrant; may carry the pills. |
| Stolen car | `stolen`     | Car reported stolen, owner is someone else.      |

"As it happened" runs get the cast marked `asHappened` (the warrant). Each cast sets name, owner,
car, `status` (what he'd admit), `runResult` (what dispatch says), `plateReturn` (the 1.4 s
dispatch line), and its lie odds. The plate return says "stolen" only for the stolen cast and
mentions a warrant only for the warrant cast.

## Running the license

After he hands the license over (the `license` question):

- On the patrol car's laptop: with the officer seated in, or standing at the driver door of, the
  patrol car, "Run license" (`laptop`) shows on the quick list. The answer comes 4 s later and the
  officer reads it out.
- By radio: "Run license" (`runLicense`) on the Radio page, from anywhere. Dispatch answers after 8 s.

The result goes in the notebook as Dispatch evidence on the `record` fact ("Any problems?"), so a
driver who said everything was in order can be called out. Event: `licenseRun`.

## Ending the stop

- **Warning** (`warn`) and **ticket** (`ticket`): only while he is calm (in the car, standing, hands
  up) and you have made contact (asked why, asked the license, or explained). The call ends with
  a bodycam-off like Code 4 (`warned`, `ticketed`). They don't need an arrest, so `canClear` isn't
  involved.
- **Sobriety tests** (`sobriety`): he must be standing or hands up. Walk the line, touch the nose, the
  alphabet backwards, then the verdict (`sobriety` event, "Sobriety test" evidence on drinking). A
  fail offers `arrest`.
- **Arrest**: the usual arrest, cuffs.

The "Resolve the stop" objective is done by cuffing, a warning or a ticket.

## The review

- Ran the license +5, explained the reason +3.
- Warning or ticket for a driver with a warrant, a stolen car or a drink in him: -40.
- Arresting a clean, honest, compliant driver: -30.
- Outcomes: Warning issued, Citation issued, Arrested for DUI / on an active warrant / stolen car
  recovered / for driving on a suspended license.
- A stolen car, or a suspended license that ended in an arrest or a ticket, gets a (0 point) tow
  line. A ticket gets the quota line (0 points).
- `goodEndings` for the call is `cuffed`, `warned`, `ticketed`; a warning or ticket only counts
  for a driver who isn't wanted.

## Personalities and seated tells

Each traffic stop rolls a **personality**: who the driver is as a person, apart from what he is
hiding. The data is `content/dialogue/personalities.json` (zod schema in
`packages/shared/src/personality.ts`); the logic is `packages/sim/src/driver/personality.ts`. An
incident opts in with `"personalities": true`; other calls have none. A run can be pinned with
`WorldOpts.personality` (tests, debugging).

The roll uses its own seeded stream (`seed ^ 0x7e4501a1`), so it never reshuffles the story, the
twists or anything else, and co-op peers agree. It is stored on the driver (`driver.personality`:
id, its own dice, and what it is doing right now), so snapshots carry it.

| Id         | Who                                                                             |
| ---------- | ------------------------------------------------------------------------------- |
| `nervous`  | First-timer. Over-apologises, tells show even when honest, hands glued to wheel |
| `chief`    | "I know the chief". Name-drops, angry, folds when the record comes back         |
| `traveler` | "Traveling, not driving". Refuses the license once, quotes the Wheel Code       |
| `stoner`   | The chill one. Friendly, overshares, eating, may lie about "nothing in the car" |
| `streamer` | Narrates to "chat", films you                                                   |
| `hurry`    | Late for a pickup. "Can you just write it fast?"                                |

### Format

```jsonc
{
  "id": "traveler",
  "name": "\"I'm traveling, not driving\"", // review name
  "vibe": "Says he is 'traveling'...", // the notebook note, shown once you have met him
  "weight": {
    // every part multiplies; missing is 1
    "base": 1,
    "intent": { "comply": 1.6, "fight": 0.5 },
    "record": { "dui": 2.5, "warrant": 0.3 }, // the story's record var (the cast)
  },
  "mood": { "anger": 8, "fear": -6 }, // added to MOOD_START[intent]
  "lieOdds": 0.7, // multiplies every fact's lie odds
  "seatTells": ["glance"], // tells shown even when honest
  "tellEvery": [5, 11], // seconds between tells (default)
  "refuseLicense": 1, // refuses this many times (explaining the stop ends it)
  "foldsOnRecord": false, // anger drops when dispatch's answer is bad
  "lines": { "greet": ["..."], "licenseRefuse": ["..."] },
}
```

Line moments (all optional, each falls back to the shared lines): `greet` (the officer reaches the
window), `whyPrefix` / `whySuffix` (wrapped around the "Know why I stopped you?" answer),
`licenseOk`, `licenseRefuse`, `licenseRelent`, `explain` / `explainAgain`, `recordBad` /
`recordClean` (dispatch's answer), `warn`, `warnBad` (a warning to a wanted driver), `ticket`,
`out` (told to step out), `arrest`, and `idle` (muttering while the officer is at the patrol car).
A line must not be about race, ethnicity, religion, disability or sexuality: the joke is on the
excuses and the department.

### Seated tells

While the officer is within about 3.4 m of the window, a seeded timer shows one tell at a time
for 3 to 4 seconds, then waits. The cue bar says it (`SEAT_TELL_CUE`) and the driver's seated pose
or yaw changes a little (`seatPose`, `seatLook`).

| Tell     | Cue                            | Who shows it                                                      |
| -------- | ------------------------------ | ----------------------------------------------------------------- |
| `grip`   | gripping the wheel             | the personality's `seatTells` (nervous)                           |
| `glance` | glancing at the passenger seat | `seatTells`, a lie about the stash, or a gun on or in the car     |
| `drift`  | hand drifting out of sight     | only a driver with a gun: `fight` intent or the waistband twist   |
| `film`   | filming you                    | `seatTells` (streamer; no phone prop, so it never reads as reach) |
| `eat`    | eating                         | `seatTells` (stoner), cosmetic                                    |
| `clock`  | checking the time              | `seatTells` (chief, hurry)                                        |

Tells are hints, not proof: an honest nervous driver glances and grips, and a gun driver mostly
shows nothing but "hands on the wheel". That is the default cue for everyone at the window, so it
no longer leaks his intent. A drifting hand is a real warning: "Hands on the wheel" (`wheel`)
brings it back up and keeps it up for 15 seconds.

## Weapons at the window

The car door is metal and stops everything. The glass, for everybody in any car alike (`packages/sim/src/carGlass.ts`):

- a round or shotgun pellets shatter it and carry on to whoever is behind it;
- a beanbag shatters it and is spent on it; the next one goes in;
- taser darts and pepper spray stop at whole glass, and go in where the window is broken or wound down.

Talking at the window does not depend on the glass. Somebody sprayed in the seat gets out for air.
