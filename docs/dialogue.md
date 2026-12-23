# Conversations: stories, lies and tells

Every suspect gets a **story** when the call starts: who they are, where they're coming from, whose
car it is, whether they've been drinking. Each fact is true or a lie, and it's rolled from the
call's data file with the call's seed, so co-op players all get the same story. The officer finds
lies three ways:

1. **Contradictions.** What the suspect says doesn't match the evidence: the ID they hand over, the
   plate return on the radio, what the pat-down finds, the smell of alcohol up close, or what a
   witness says.
2. **Tells.** A lie can come out with a hesitation ("Uh..."), eyes looking away, fidgeting hands or
   too much detail. Nervous honest people show tells sometimes too, so a tell is a hint, not proof.
3. **Pressure.** "Are you lying to me?" works on a liar who is rattled, and makes an honest person
   angry.

The **notebook** (J) lists every fact the officer has heard about, with what the suspect said and
what the evidence says. A mismatch is marked, and the quick list offers to call it out ("Your
license says Marcus Hale."). A suspect caught in a lie confesses, runs or blows up, depending on
who they are.

## Where it lives

| Piece                                      | File                                               |
| ------------------------------------------ | -------------------------------------------------- |
| Data format (zod)                          | `packages/shared/src/dialogue.ts`                  |
| Shared questions                           | `content/dialogue/common.json`                     |
| A call's story and extra questions         | the `story` block of `content/incidents/<id>.json` |
| Rolling a story                            | `packages/sim/src/dialogue/story.ts`               |
| Asking, answering, tells, notes, call-outs | `packages/sim/src/dialogue/talk.ts`                |
| Notebook on screen                         | `packages/client/src/hud/notebook.ts`              |

Everything is in the sim (state on the suspect: `driver.story`, `driver.notes`, `driver.tell`), so
the client only draws it. A question goes through `PlayerInput.ask` (wire `ak`).

## Writing a call's story

```jsonc
"story": {
  // Random picks, filled into any text as {name}. A pick can list several values.
  "vars": { "first": ["Marcus"], "last": ["Hale"], "alias": ["Mark", "Mike", "Jay"] },
  "facts": [
    {
      "id": "name",
      "label": "Name",
      "truth": "{first} {last}",
      // What they claim instead, when they lie. lieOdds by intent (fight / comply / flee).
      "lie": ["{alias} Cole", "{alias} Hale"],
      "lieOdds": { "fight": 0.8, "comply": 0.1, "flee": 0.7 },
      // Where the truth can be found: license, plate, search, near (smell, sight), witness,
      // dispatch (what the radio said).
      "evidence": { "license": "{first} {last}", "plate": "{first} {last}" },
      // Calling it out, and what a caught liar says.
      "callout": "Your license says {truth}. Try again.",
      "confess": ["Fine. It's {truth}. Happy?"]
    }
  ],
  // Questions only this call has (the shared ones are in common.json).
  "questions": []
}
```

A question names the fact it asks about and gives answer lines for the truth and for the lie.
`{claim}` is what the suspect says the fact is, `{truth}` is the real value, and `{name}` is any
var. `opens` adds follow-up questions to the quick list, marked NEW. `needs` holds a question back
until another has been asked.

```jsonc
{
  "id": "where",
  "label": "Coming from?",
  "text": "Where are you coming from tonight?",
  "fact": "from",
  "truth": ["Just coming from {claim}."],
  "lie": ["From... {claim}. Yeah."],
  "opens": ["drinking"],
}
```

## Witnesses

`witnesses` lists the bystanders who saw something, by civilian id, with what each says. Facing one
puts "What did you see?" first on the quick list; asking it adds every fact's `witness` evidence to
the notebook.

```jsonc
"witnesses": { "bartender": ["{bartender}"] }
```

A var can differ by cast, so the bartender tells the version of events that really happened.

## Calls

Every call has a story except the welfare check, where the resident is on the floor. The story
belongs to the main suspect: a lookout or second suspect has none yet.

A call without a `story` block still uses the old fixed questions (license, weapons, whose car).

## Traffic stops: the driver stays seated

On a traffic stop the driver stays in the car, and you talk through the window. Staying seated is normal; getting out without being told is the red flag.

- `roles.driver.staysInCar: true` (set in `traffic-stop.json`): the driver does not get out when you walk up and does not get out on the `exitAfter` timer (it is ignored; `exitAfter` stays required for other calls). He leaves only when you order "Step out" (`out`), or a twist makes him. Calls without the flag keep the old behaviour. On-view stops on the patrol map reuse this incident, so they get it too.
- While seated he faces forward, turns his head and shoulders toward you when you are at the window, and a compliant driver keeps his hands on the wheel (the cue bar says so). At the window the quick list leads with the first story question; "Step out" is still on the order list.
- `stall` now only means he refuses the first one or two "Step out" orders until you explain the stop (the line he says is the call's `stall` line). It no longer keeps him in the car when you walk up.
- `jumpsOut` (traffic stop odds 0.4, for `fight` and `flee`): he gets out unasked, at a rolled moment: when you first come within about 6 m, 2-8 s after you reach the window, or after you've been at the window and walk back more than 8 m. He says an agitated line, the twist is logged for the review, and the cue bar shows "got out without being told" for a few seconds.

See docs/traffic-stop.md for the stop's reason, the driver's record (cast), running the license and the endings.

## Who talks when (dialogue flow, steps 2 and 3)

The rules live in `packages/sim/src/dialogue/floor.ts` and `beats.ts`, so both players in co-op hear
the same thing at the same moment.

- **One person at a time.** Every line gets a start time and a length from the game. A line waits
  for whoever is talking; a shouted order cuts in; a passing remark that finds no gap is let go.
- **A pause before answering, by mood** (`BEATS`): hostile 0.12 to 0.35 s, calm 0.35 to 0.7 s,
  nervous 0.5 to 1.0 s, drunk 0.9 to 1.6 s. Panicking, almost none. A lie adds 0.3 to 0.6 s, and a
  hesitation adds a full second more.
- **Short reactions** (`content/dialogue/common.json`, `reactions`). While an officer talks, the
  person may drop in "Uh huh." or "What?". After a long answer, if the player says nothing, the
  officer may say "Okay.". These are their own kind of event (`react`): they never wait in line,
  never delay a line and never cut one off. Each has a rate cap so they stay rare.
- None of this rolls the dice, so adding or changing a pause or a reaction line never changes how a
  call plays out for a given seed.

`npm run conversations` plays ten set calls and writes what was said when, with the pause before
each answer and the reactions, into `conversations/`.

- **Interruptions** (step 4, `interrupt.ts`). A question over someone's answer cuts in at once
  unless they have under 0.6 s left. They take it by mood (`INTERRUPT_MOOD`, lines in
  `interruptions`); a nervous person may have to find their place (`lostPlace`). Orders cut in with
  no mood cost. Hostile and drunk people sometimes cut into an officer's line of 2.8 s or more
  (`buttIn`), at most once every 25 s.
- **Silence** (step 5, `silence.ts`). After an exchange, about 6 s of the officer just looking at
  them (10 s for a calm person) gets a response: a liar fills the silence at `OVERSHARE_ODDS`
  (a visible tell), otherwise a line by mood (`silence`). After 20 s with nothing said to them the
  person asks what happens now (`prompts`), up to three times, 30 s apart.
- **People start things** (step 6, `unasked.ts`). With an officer near and about 4 s of real quiet,
  someone with a personality brings up one of their own `unasked` lines, and every second time asks
  one of their `questionsBack` (`content/dialogue/personalities.json`). A question puts its two or
  three quick answers on the player's list (`ask:back:<n>`) for `BACK_OPEN_S`; each answer has the
  officer's line, the reply and a mood change. First thing after `UNASKED_FIRST`, then one every
  `UNASKED_EVERY`; each line and question is used once per call. Anyone also remarks once on a
  pistol out while they comply, backup being called and a search that found nothing (`comments`
  in `common.json`, by mood). Nothing is said while anyone has the floor, and no dice are rolled.
  The silence rules go first after a question, and the 20 s prompt only takes over once they have
  run out of things to bring up.
- **One key holds a conversation** (step 7, `onekey.ts`). The quick list's first line (what a tap
  says) follows a traffic stop's own steps while the driver is seated (`stopNext`): why I stopped
  you, license, run it (the laptop when standing at the patrol car, else the radio), then by what
  came back: explain and a warning (clean), explain and a ticket (expired, suspended), or step out
  (wanted, stolen, drunk, or a caught lie about drinking). Urgent orders for his state still come
  first, then answers to a question he asked, then a caught lie, then the stop's step, then
  follow-ups. A follow-up stays on offer for `FOLLOW_Q_S` or until asked. Asking what was already
  answered gets `alreadyAsked` by mood (`AGAIN_MOOD`), unless the lie was caught since. Holding the
  talk key past 0.35 s and letting go without touching the wheel says the line firmly
  (`input.firm`, `FIRM`): orders are shouted and land harder, most on nervous people; hostile
  people get angrier. The wheel reopens on its last page for 15 s and dims lines already said.
- **Voices, captions, looking** (step 8, `delivery.ts`, client `audio/clips.ts`). `npm run
line-lengths` measures every clip with ffmpeg and writes the seconds of voice in it
  (`lineLengths.json`, the sim's timing) and `voice/trim.json` (start, seconds, gain): the game plays
  only that window, so the files are not changed and the beats above are the only gaps. The gain
  brings every take of every voice, louder or softer, to one level (`TALK_DB`), measured the way
  broadcasters do it, so a naturally loud voice is not louder than anybody else. People's own takes
  (`voice/cast/`) get the same in `voice/castLevels.json`. Run it after every new group of voices.
  `npm run line-lengths -- --check` fails if a clip would be heard with over 0.05 s of silence on it.
  How loud a line is said is decided by its words when it plays (`effort` in `audio/voiceTone.ts`):
  talk, a shout, or a scream. Nothing else makes one person louder than another, only distance and
  walls. The main suspect's lines carry a `rate`: up to `RATE_PANIC`
  as panic rises, `RATE_DRUNK` when drunk; the clip is played at that rate and `dur` allows for
  it. The officer's own clip drops to `OFFICER_UNDER` while a person's clip is also playing.
  Routine radio traffic waits for a gap in the talk at the scene, at most `RADIO_WAIT_MAX`;
  urgent traffic and the answer to the officer's own radio call do not wait. A line at the scene
  with no clip is a murmur under its caption (the browser's voice is only used for the radio).
  A timed caption comes up phrase by phrase with its voice (`captionShown`) and dims 0.2 s after
  the voice stops. The person turns to the officer who spoke to them last (`LOOK_S`). Two
  officers asking within `ONE_AT_A_TIME_S` get `oneAtATime` and an answer to the second; one
  officer always firm and one always plain gets the `goodCop` remark once.

## Dispatch knows when to be quiet (Dec 8 playtest)

- **Colour waits for a gap.** A scripted dispatch line after the briefing, the district line, the
  weather, moon and partner lines are `aside`s (`say(..., { aside: true })`): they wait for
  `RADIO_ASIDE_QUIET` seconds of nobody talking at the scene, never play while things are tense
  (weapon out, running, tased, fighting), and are let go after `RADIO_ASIDE_KEEP` seconds. A
  scripted line that is news (backup, a caution; `NEWS` in `mission.ts`) is never let go. An aside
  that is waiting never holds up news behind it.
- **The briefing comes on the drive.** On a Patrol Shift dispatch gives the call's details a few
  seconds after "copy, en route" (`ShiftCall.brief`), and the scene's first dispatch event is
  marked `heard`: it stays on the record, because the incident video opens with it, but is not
  played or captioned again. Calls whose first line needs something the scene rolls (a plate, a
  name) keep it at the scene.
- **Less chatter on patrol.** Filler after `FILL_AFTER` 45 s of quiet (was 25), banter every
  `BANTER_EVERY` 150 s (was 95), two caller updates on a drive (was four), and the quiet is counted
  from the end of the last line, so dispatch no longer starts a line on top of its own.
- **Lines fit the moment** (`FITS` in `menu.ts`). "Do you know why I stopped you?" needs him in
  the car or standing; the license, explaining the stop and the easy way out need him on his feet;
  weapons questions stop after the pat-down. Face down or kneeling and not cuffed, the quick list
  leads with orders and cuffs, not small talk.

## Who is talking, and how (Dec 8 playtest)

- **Voices come from where the speaker stands.** A clip (or the murmur that stands in for one) said
  by someone at the scene goes through a panner at their position (`placed` in
  `client/audio/clips.ts`), so a voice on your left is on your left and one behind you is behind
  you. Only the direction: loudness by distance and the muffling through walls are unchanged. The
  radio and your own officer are not placed.
- **Delivery follows the words** (`inflection` in `delivery.ts`). A shouted line plays a little
  quicker and brighter (`RATE_SHOUT`, `RATE_YELL` for capitals) and louder; a line with "uh" or
  "..." in it drags (`RATE_HESITANT`). The sim times the line at that speed, so co-op stays in
  step, and it needs no new recordings.
- New lines get voiced on the Mac with one command: `git pull && bash tools/mac-voices.sh`.
