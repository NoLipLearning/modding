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

| Record      | Var `record` | What is true                                      |
| ----------- | ------------ | ------------------------------------------------- |
| Clean       | `clean`      | Nothing. The most common.                         |
| Suspended   | `suspended`  | License suspended.                                |
| Expired     | `expired`    | Registration expired.                             |
| Drinking    | `dui`        | Drunk (`drunk: yes`): smell, tests, "nothing".    |
| Warrant     | `warrant`    | Aggravated assault warrant; may carry the pills.  |
| Stolen car  | `stolen`     | Car reported stolen, owner is someone else.       |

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
