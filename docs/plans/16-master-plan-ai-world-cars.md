# Plan 16: master plan for smarter people, a livelier town, better movement and better cars

Replaces plans 14 and 15 (keep them for history; build from THIS file).
Written Dec 14, 2026 by the Opus planning thread. Track D (dialogue) rewritten the same day after a full audit, on Eric's ask. Nothing here is built yet. Waiting for Eric's go.

> **Corrections (Dec 14, checked against the code by a Claude Code thread; already applied below):**
> 1. **Talk key is T, not N.** T is talk (tap) and the line wheel (hold); N is mic mode and the co-op radio
>    (`packages/client/src/keys.ts`). W1 and M2 now say T. Don't rebind N.
> 2. **Space is already taken.** It jumps and, standing still, skips the dispatch radio line (`input.ts`). V3's handbrake
>    on Space is fine in the driver's seat, but it must keep both jobs on foot, and radio-skip won't work while driving.
> 3. **V2 builds on PR #266.** That PR already makes a player-driven car slide along a level wall on a glancing hit (and
>    swing in line with it), keeps the head-on stop, pulls away harder (about 31 mph in 2 s, same top speed) and turns
>    your view to the windshield when you get in. V2 adds what's left: car-vs-car hits, traffic and ambulance cars, the
>    small turn away from the hit, and the richer `carCrash` event for V4.
>
> Also confirmed in the code: F4 (`lowerFirst` in `driver/personality.ts`). Step 0's full-speed playthrough still has to
> happen on Eric's Mac (the cloud browser runs 5 to 8 times slower).

---

## For Eric: the short version

**What this is.** One list of 24 small steps that covers everything from plans 14 and 15: people with real
personalities who don't repeat themselves, a town you can walk around and chat with, warnings before someone
attacks, funnier backup and K9, smarter crowds and traffic, smoother walking, cars that feel heavy and slide,
dents where you actually hit, parts falling off, and a proper police-car cab.

**How experts do it (and what I picked).**

- _People:_ Valve's games (Left 4 Dead and others) pick each line by matching it against facts about the moment
  ("who is talking, how angry, what just happened, what did they already say"). The line that fits best wins, and
  it remembers what was said so it doesn't repeat. We copy that _idea_, small and in our own code: one shared "NPC brain"
  every person uses. This is the foundation, so it goes first.
- _Danger:_ action-game designers always show a "tell" half a second to a second before an attack, so a death feels
  fair and funny instead of cheap.
- _Cars:_ for a funny, easy game, designers use "arcade-plus": simple steering, but with weight you can see
  (the body dips when braking, leans in turns), forgiving slides and a handbrake. Full simulation is the wrong spend.
- _Dents:_ browser games push the car's surface in around each hit point (up to 6 per car). It looks like a real dent
  where you hit, it's cheap, and both co-op players see the same dents.

**Rules every step follows.** Each step is its own small PR. Each one passes `npm run qa` and adds a new QA check of its
own. Anything you can see gets before/after pictures for you before it merges. Nothing carries over between shifts
(dents and moods reset). No live AI suspects. Sonnet builds; harder steps are marked "Sonnet high".

**First, a check on your Mac (Step 0).** Before anything is built, Claude Code on your Mac plays the real game, runs its
own tests, compares what it finds with this plan, and comes back to you asking for approval, only for the fixes it agrees with.

**Then my recommended first steps:**

1. **Dialogue fixes D0–D3:** measure the talk, fix the grammar bug and wrong-mood lines, answer your key presses fast,
   stop the radio talking over people, shorten the monologues. (The full audit is at the top of Track D.)
2. **N1 the shared NPC brain + no repeated lines** (everything about people builds on it).
3. **D4 wide vocabulary:** every person sounds like themselves.
4. **V1 car weight and body motion** (pictures/video for you).

Defaults already chosen (from the coordinator's notes): arcade-style handbrake, dents on every car hit, fake rear-view
mirror, townies sometimes give tips toward real calls, walk-and-talk on with a clear end.

---

## Step 0: Claude Code on Eric's Mac checks this plan first (Eric, Dec 14)

**This section is an instruction to Claude Code running on Eric's Mac**, where the real game runs at full speed. Do this
_before_ building any step below. Don't build anything during Step 0.

1. **Get set up.** Pull the game branch `claude/practical-edison-bwcrqu`, `npm install`, read `AGENTS.md`,
   `docs/lessons.md` and this file (`docs/plans/16-master-plan-ai-world-cars.md`).
2. **Run your own tests, your own way.** Don't just re-run what this plan ran. At minimum:
   - `npm run qa` and `npm run conversations -- --out /tmp/conv` (the dialogue counts this plan quotes in Track D).
   - Play the real game with `npm run dev` in a browser you control: 3 traffic stops (one calm, one hostile, one drunk),
     one noise complaint, one welfare check, 5 minutes of patrol on foot and in the car, one crash into a wall, one horde round.
     Listen for repeated lines, late answers, the radio talking over people, wrong-mood lines, long monologues, silences,
     and anything else that feels off. Note what the car feels like (weight, crashes, sticking to walls).
   - Write down your own fault list _before_ you re-read the plan's lists, so the plan doesn't steer what you notice.
3. **Compare.** For each fault in this plan (Track D table F1–F13, and the "what I found" notes in the other tracks),
   mark it **confirmed**, **not seen**, or **different** (with what you saw). Then list faults you found that this plan
   missed, and any step you think is wrong, too big, in the wrong order, or not worth doing.
4. **Report to Eric and ask before building.** Write the report to `docs/plans/16-mac-check-<date>.md` in plain words
   (Eric isn't a programmer): what you tested, what you found, where you agree, where you disagree and why, and your
   recommended first 3 steps. End with one clear question: "Do you approve building these fixes?" **Only ask for
   approval for the steps you agree with.** If you disagree with a step, say so and propose the change instead of
   building the plan's version. Then stop and wait for Eric's yes.
5. Keep it cheap: one playthrough of each item above is enough; no long automated browser runs.

---

## Builder rules (read before ANY step)

1. Read `AGENTS.md` and `docs/lessons.md` first. Game branch: `claude/practical-edison-bwcrqu`. Branch off it, PR into it.
2. **Game rules live in `packages/sim` only.** The client just draws. Anything that changes what happens (who says what,
   where a car ends up, dents, parts falling off) is sim. Anything purely visual (body lean, shader, camera sway) is client.
3. **Determinism (co-op and the incident video depend on it).**
   - Never use `Math.random`, `Date.now`, or frame time in sim. Every choice uses a seeded rng.
   - **Never take numbers from `world.rng` for a new feature.** That shared stream drives traffic, calls and stories;
     an extra draw reshuffles everything after it and breaks existing tests and seeds. Give each new system its own
     stream, stored as a plain number on the state (copy the pattern in `sim/src/driver/personality.ts`: `rng: number`
     holding the state, `createRng(state)` → draw → save `.state()` back). Seed it from `seed ^ salt` (see `seeded()` in `shift.ts`).
   - New state must be plain data (no class instances, no functions, no Maps) so snapshots in `snapshot.ts` /
     `shiftSnapshot.ts` carry it. If a new field must be in the co-op hash, add it to `stateHash` and say so in the PR.
   - Fixed 30 Hz tick: use `DT`, never wall time.
4. **Content in JSON, not code.** Lines live under `content/dialogue/` and are validated with zod schemas in
   `packages/shared`. New lines are text-only until Eric's next Mac voice run; list them in the PR under "Lines for the
   voice run". Humor: satire aimed at institutions and the department, never at protected groups.
5. **Opportunistic file splits** (rework idea 2): `shift.ts` (933 lines), `headline.ts` (810), `world.ts` (758),
   `types.ts` (786), `rookie.ts` (696). Rule: only split a file _when your step has to edit it anyway_, and do the
   split as the **first commit** of the PR with zero behavior change (`npm run typecheck` + `npm run qa` green before
   you add features). Never split two of them in one PR. Keep the old file as the re-export point so imports don't break.
   Suggested seams: `types.ts` → `types/vehicle.ts`, `types/people.ts`, `types/world.ts`; `shift.ts` → `shift/calls.ts`
   (offer/start/close), `shift/speeder.ts`, `shift/index.ts`; `world.ts` → split by setup vs per-tick update.
   `headline.ts` and `rookie.ts` are not touched by this plan; leave them.
6. **Checks:** while working, run only matching tests (`npx vitest run packages/sim/test/<name>`). Before the PR:
   `npm run lint`, `npm run typecheck`, `npm run qa`, `npm test` once. **No long cloud browser runs.** Pictures: one short
   scripted screenshot run, `deviceScaleFactor: 2`, saved to `/mnt/project-files/plan16/<step>/before|after`.
7. Every step adds a QA test in `packages/sim/qa/<topic>.qa.test.ts` (same style as `patrol.qa.test.ts`: build a shift
   with `createShift`, step it with `stepShift`, assert). It must run in under ~10 seconds. Add the file to nothing else:
   `vitest.qa.config.ts` already includes `packages/sim/qa/**`.
8. A **co-op determinism check** used by many steps (write once in N1, reuse): `qa/sync.ts` exporting
   `twinRun(seed, seconds, inputsFn)` that builds two identical shifts, steps both with the same inputs, and asserts
   `shiftHash` matches every 30 ticks.
9. Merge rule: Claude threads may merge their own PRs once local checks pass; visual steps wait for Eric's OK on the pictures.

Model/effort: **Sonnet medium** unless the step says otherwise.

---

## Track N: the NPC brain (people)

### N1. Shared NPC brain + bark memory (foundation) — Sonnet high

**Goal:** one small module every speaking person uses: a personality (traits), a short memory, and a line picker that
scores lines by context and never repeats recent ones. Satisfies Eric's Dec 13 rule "every NPC unique with a wide vocabulary".
**Files:** new `sim/src/brain/` with `traits.ts`, `memory.ts`, `pick.ts`, `index.ts`; new schema in
`packages/shared` (`LinePoolSchema`); new content `content/dialogue/pools/*.json`. Wire into: `civilians/ai.ts`
(`civSay`), `driver/actions.ts` (`driverSay`) and `banter.ts` (`banterLine`) behind the picker. Read
`driver/personality.ts` first: it already rolls a personality for drivers; the brain must _wrap and reuse_ it, not replace it.
**Approach:**

- `Brain = { traits: Record<Trait, number /*0..1*/>, voice: string, recent: string[] /*last 8 line ids*/, saidAt: Record<string, number>, rng: number }`.
  Traits (keep it to 6): `bold, rude, chatty, nervous, dumb, weird`. Rolled once from the person's own seeded stream.
- Line entry: `{ id, text, when: { event: string, trait?: {name, min?, max?}, mood?: [lo,hi], state?: string[] }, weight?, cooldownS? }`.
- `pickLine(brain, event, ctx)`: filter by `event`, score = number of matched criteria (most specific wins, Valve-style),
  drop anything in `recent` or on cooldown, then weighted pick among the top score with the brain's own rng. Fall back to
  the least-recently-used line if all are blocked (never go silent because of memory).
- Per-person vocabulary: each brain also picks 2 "verbal tics" (a pet word, a filler like "listen…") from a pool and the
  picker may prefix/suffix them (chance by `chatty`), so two people with the same line still sound different.
  **Pitfalls:** don't draw from `world.rng`; the brain stream starts from `seed ^ hash(personId)`. Keep existing lines working:
  first PR ports the existing pools as-is into the new format (no new writing) so behavior only changes by "no repeats".
  Snapshot: brain is plain data on the person.
  **New QA check:** `qa/brain.qa.test.ts`: (a) one NPC asked the same event 8 times never repeats within its memory window;
  (b) two NPCs with different seeds produce different line sequences; (c) `twinRun` hash match over 60 s of patrol + one stop.
  **Done when:** all existing speakers go through `pickLine`; qa green; PR lists every ported pool.

### N2. Personalities change behavior, not just words — Sonnet medium

**Goal:** traits nudge decisions: `bold` people flee less and argue more, `nervous` people fidget and comply fast, `dumb`
ones do the wrong thing confidently, `weird` ones get odd lines.
**Files:** `driver/mood.ts` (`bump` multipliers), `driver/temper.ts`, `civilians/ai.ts` (`updateCivilians` choices),
`brain/traits.ts` (one table `TRAIT_EFFECTS`).
**Approach:** one table of small multipliers (±25% max) read at existing decision points. No new states.
**Pitfalls:** balance: the rampage rate (1 in 3 today, target 1 in 5) must not go up. Add the rate to the check.
**New QA check:** `qa/traits.qa.test.ts`: over 40 seeded stops, bold suspects flee/fight at least 1.3x as often as
nervous ones; overall fight rate stays ≤ current rate.
**Done when:** table exists, behavior differences measurable, qa green.

### N3. Danger tells (telegraphs) — Sonnet medium

**Goal:** 0.5–1.0 s visible warning before any dangerous act: reaching for a weapon, charging, swinging, grabbing your gun, fleeing a car.
**Files:** `driver/actions.ts`, `driver/brawl.ts`, `driver/shootout.ts`, `grab.ts` (already has a `tell` phase: copy it),
`horde.ts` (`tickFighter`); client: `render/gestures.ts` for the pose, `audio` for a short cue.
**Approach:** add a `windup: { kind, until }` field; the dangerous act only fires when `t >= until`. During windup the
NPC plays a pose (hand to waistband, shoulders drop, head snaps to you) and may bark ("Oh, it's like THAT?"). Length by
trait: bold 0.5 s, nervous 1.0 s. The player can interrupt (taser, shout, tackle) during windup.
**Pitfalls:** windup timing must be sim ticks. Existing tests that expect an instant attack will need their timings
updated, not deleted. The incident video should show the tell: make sure an event (`'tell'`) is recorded.
**New QA check:** `qa/tells.qa.test.ts`: in 30 seeded hostile stops and one horde round, every `shot`/`melee` event by an
NPC is preceded by a `tell` event from the same NPC 0.45–1.05 s earlier.
**Done when:** check green; before/after short clip or 3 pictures of the windup poses for Eric.

### N4. Backup (Unit 14) and K9 quirks — Sonnet medium

**Goal:** funny, readable partners. Unit 14 gets a brain (N1) plus 4 comedic mistakes with low odds: parks badly, narrates
the obvious on the radio, eats during the call, cuffs the wrong person and apologises. K9 gets funny failures: chases a
squirrel, sniffs the officer, finds a sandwich instead of drugs. Never game-breaking: a mistake costs seconds, not the call.
**Files:** `backup.ts` (`updateBackupArrival`, `backupInput`), `k9.ts` (`updateK9`), pools in `content/dialogue/pools/backup.json`, `k9.json`.
**Approach:** each quirk is a tiny state with its own rng stream; at most one quirk per call; never during gunfire.
**Pitfalls:** `backupInput` feeds the same input path as a player: keep quirks as input tweaks, not teleports.
**New QA check:** `qa/partners.qa.test.ts`: over 30 calls with backup, quirks happen 15–40% of calls, never while a
`shot` event fired in the last 5 s, and the call still finishes.

### N5. Crowd reactions — Sonnet medium

**Goal:** bystanders react to noise and violence: gunshot → duck/run; a fight → circle and film with phones; tase → "ooooh";
word spreads person to person over a few seconds.
**Files:** `civilians/ai.ts`, `traffic.ts` (`updateWalkers` for ambient walkers), new `sim/src/brain/alarm.ts`.
**Approach:** a "stimulus" list per tick (`{kind, pos, loud}` from existing events). Each walker within range gets
`alarm` 0–1 with a short per-person delay (word spreads), then picks react / flee / film by traits. Cap: 12 reacting walkers.
**Pitfalls:** walkers today use `world.rng` in `spawnAmbient`; do NOT add draws there. Store a per-walker rng state on `Walker`.
Performance: distance checks on squared distance, early-out by grid if > 40 walkers.
**New QA check:** `qa/crowd.qa.test.ts`: fire one shot on patrol; within 3 s every walker within 25 m has left the walk
state; no walker moves toward the shooter except `film` (stays > 8 m); `twinRun` hash match.

### N6. Horde roles — Sonnet medium

**Goal:** horde rounds feel planned: attackers, circlers (flank), one brave leader, runners (panic), throwers.
**Files:** `horde.ts` (`startHorde`, `tickFighter`). **Approach:** assign a role at spawn from the horde's own stream
(weights per wave), each role a small steering rule. **Pitfalls:** the current horde qa test must still pass; shot fighters must still fall (Dec 14 bug).
**New QA check:** extend `qa/horde.qa.test.ts`: every wave has ≥1 circler and exactly one leader; circlers reach the player's side or back at least once.

### N7. Smarter traffic — Sonnet medium

**Goal:** honk when blocked, slow and pull right for sirens, swerve around a stopped car, rare road rage (driver gets out and yells, never shoots).
**Files:** `traffic.ts` (`updateTraffic`), `pursuitTraffic.ts` (read only, don't break), client audio for honks.
**Approach:** add `TrafficAi.mood` and a per-car rng state; yield = target lane offset +1.5 m and speed ×0.4 while a
police car with siren is within 30 m behind. Road rage chance 1 in 40 blocked events, capped one per 5 min.
**Pitfalls:** `laneSide.test.ts` and `traffic.test.ts` are in the qa set: cars must still drive on the right outside a yield.
**New QA check:** `qa/traffic.qa.test.ts`: with siren on behind a car for 5 s, it slows below 50% and shifts right; no car ever on the wrong side for > 2 s.

---

## Track W: open world (walk-up life)

### W1. Chattable townies (no call starts) — Sonnet high

**Goal:** walk up to any ambient walker, press the talk key (T), get a short 1–3 line exchange with a named person who has a
mood and a personality, and **nothing else happens**: no call, no scene, no mission.
**Files:** `traffic.ts` (`Walker` gets `name`, `brain`, `chatT`), `types.ts` (Walker type: split `types.ts` first, see rule 5),
`interactions.ts` (`useHintNow`: "T Chat"), `dialogue/onekey.ts` (how T routes), pools `content/dialogue/pools/townie.json`
(≥ 120 lines across moods/traits/time of day/district), client `hud` to show the line.
**Approach:** the walker stops, turns to you, says an opener; player gets up to 2 follow-ups ("Seen anything weird?",
"Have a nice day"). The walker resumes walking after. Each walker remembers it talked to you this shift (brain memory) and
says something different the second time ("You again?"). Names from the existing faces/looks generator.
**Pitfalls:** walkers are drawn by the client from `world.walkers`: new fields must be optional so old snapshots load.
The talk key must not open a suspect dialogue on patrol. In co-op, only the officer who pressed hears the full exchange;
the line is still a world event so both see the bubble.
**New QA check:** `qa/townies.qa.test.ts`: on patrol, chat with 10 different walkers: `shift.call` stays null, no
`offered` call is created by chatting, each walker resumes walking within 6 s, no line repeats for the same walker.
**Done when:** check green; 2 pictures for Eric (chat bubble on the street).

### W2. Ambient reactions to the cop — Sonnet medium

**Goal:** people notice you: wave, avoid eye contact, hide a drink, film you, cross the street; more when your gun is out
or siren is on. **Files:** `traffic.ts` (`updateWalkers`), reuse N5 alarm code. Client: `render/gestures.ts` poses.
**New QA check:** extend `qa/crowd.qa.test.ts`: walking past 20 walkers with gun holstered, at least 3 react with a
friendly/neutral gesture and none flee; with gun drawn, at least half keep > 4 m.

### W3. Rumors that point to real calls — Sonnet medium

**Goal:** a chat sometimes gives a tip ("Guy at the laundromat is acting real weird"), and the next call offered in that
district is the hinted one. Exploring pays off. **Files:** `shift.ts` (`offerCall`: split `shift.ts` first, rule 5), new
`shift/rumors.ts`, townie pool tags `tip`. **Approach:** at shift start, pre-roll the next 3 calls from a rumor stream
(NOT `world.rng`), let townies quote them; when `offerCall` runs, take the pre-rolled one. Following a tip gives a small
points bonus on that call. **Pitfalls:** call order must stay identical for both co-op players: pre-roll lives in the
shift state and is snapshotted. No carry-over: rumors are per shift.
**New QA check:** `qa/rumors.qa.test.ts`: for 10 seeds, every rumor heard matches a call that is later offered (place and
kind) and `twinRun` matches.

### W4. Interest points ("Make it a call") — Sonnet medium

**Goal:** small things worth a look on foot (loose dog, two neighbors arguing, a parking meter dispute) with a subtle
shimmer, no forced scene; pressing F offers "Make it a call" which starts a small call there.
**Files:** new `sim/src/interest.ts`, `shift.ts` (`startOnView` exists for traffic: reuse it for interest calls),
`content/incidents` (3 tiny templates). **New QA check:** `qa/interest.qa.test.ts`: interest points never start a call
unless the player presses F on one; pressing F starts exactly one call there.

---

## Track D: fix the dialogue system (rewritten Dec 14 after a full audit)

### What the audit found (measured, not guessed)

I ran the game's own conversation recorder (`npm run conversations`: 10 set calls, 90 s of talk each, no browser) on the
current game branch, and read every dialogue file and pool. The engine that decides _who speaks when_ is solid (zero
people talking over each other). The problems are timing at the edges, thin and shared writing, and choices that feel
like filling in a form.

| #   | Fault                                                                                                                                                                                                                                                                                   | Evidence                                 | Fixed in |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | -------- |
| F1  | **Your key press is answered late.** 23 presses in 10 calls were heard more than 3 s after you pressed, worst 8.3 s. 170 lines waited their turn, average 4.0 s, worst 17.4 s.                                                                                                          | conversation summary + transcripts       | D2       |
| F2  | **Dispatch talks over the scene.** 64 times in 10 calls the radio and the person in front of you speak at once (e.g. the 7.8 s plate return at the start of every stop runs under the suspect's first line). Talk lines don't wait for the radio; only the radio waits for talk.        | summary column "radio over talk"         | D2       |
| F3  | **Monologues hold the floor.** 14 of 242 scene lines run over 6 s (one is 11.5 s), and they get cut off mid-word half the time.                                                                                                                                                         | transcripts                              | D3       |
| F4  | **Grammar bug when a personality adds an opener.** "Yeah, yeah. let me guess. going 22 in a 45…": `lowerFirst` in `driver/personality.ts` lowercases the answer even when the opener ends with a full stop.                                                                             | transcript 01, code line ~133            | D1       |
| F5  | **Wrong mood, wrong line.** The calm, clean-record driver opens with "Why you shining that light in my face?": the generic `agit` pool fires regardless of temper.                                                                                                                      | transcript 01, `driver/lines.ts`         | D1       |
| F6  | **Every suspect shares the same answers.** The 7 shared questions (`content/dialogue/common.json`) have only 2–4 answers each. "It's mine." and "Nothing. I know my limits." came out of 4 different people in 10 calls. Breaks Eric's Dec 13 rule (every NPC unique, wide vocabulary). | answer counts per question               | D4       |
| F7  | **Personalities are thin.** 6 types, most moments have 1–2 lines (`recordBad`, `recordClean`: 1 line each). The 3 extra types from the mic-mode sample (over-explainer, bored teen, theater kid) were never added to the game.                                                          | `personalities.json` counts              | D4       |
| F8  | **Bystanders have 2–3 lines per mood** and no memory (`civilians/lines.ts`). Non-traffic calls fall back to a 3-line `NEUTRAL` set.                                                                                                                                                     | code                                     | D4, D8   |
| F9  | **Line picks use the shared dice** (`freshLine` and `civSay` draw from `world.rng`), so any new line reshuffles traffic and calls, and the "no repeat" memory only looks back 400 events.                                                                                               | `driver/lines.ts`, `civilians/ai.ts`     | D1       |
| F10 | **Choices are a form, not a person.** The officer always says the exact same sentence for each question, and the quick list offers only _what_ to ask, never _how_. Your attitude never shows, and people never react to it.                                                            | `menu.ts` `quickLinesNow`, `lineTextNow` | D5       |
| F11 | **Nobody remembers the conversation.** Answers never refer back ("Like I said, Bible study"), and the same person can be asked again and answer as if fresh except for 9 shared "already asked" lines.                                                                                  | `onekey.ts`, `common.json alreadyAsked`  | D6       |
| F12 | **Voice gaps.** 43 of 273 heard lines (16%) have no recorded clip and fall back to the browser voice; the drunk stop is worst (14 of 30).                                                                                                                                               | summary "no clip"                        | D9       |
| F13 | **Long dead air on some calls.** 17 silences over 3 s, worst 15.7 s (hostile stop), while other calls have none.                                                                                                                                                                        | summary                                  | D7       |

**How the experts do it (and what we take):**

- _Valve (Left 4 Dead, Elan Ruskin GDC 2012):_ lines are picked by matching facts about the moment; the most specific
  match wins, and a memory of what was said stops repeats. → our line picker (plan step N1) plus facts like mood, temper,
  what was asked, what was caught.
- _Supergiant (Hades, Kasavin & Korb GDC 2021):_ "what would this character notice?": thousands of small, specific lines
  that react to what just happened, prioritised so the most specific always plays first, and never-repeat as a hard rule.
  → callbacks and reactions (D6), a width target per person (D4).
- _Campo Santo (Firewatch, GDC 2017 "Do You Copy?"):_ the player can interrupt at any time, choices carry tone, and _not_
  answering is a choice too. → D2 responsiveness, D5 tone choices.
- _Bodycam realism + radio drama practice:_ one voice at a time, short lines (under ~5 s), radio ducks under live speech.
  → D2, D3.

### D0. Dialogue score in `npm run qa` (do this first) — Sonnet medium

**Goal:** turn the conversation recorder's numbers into a fast QA check, so every later step proves it helped.
**Files:** move the counting core of `tools/conversations.ts` into `packages/sim/qa/talkScore.ts` (no file writing, no
clip lookup), keep the tool as a thin wrapper; new `qa/dialogue.qa.test.ts`.
**Approach:** run 4 of the 10 set calls (calm stop, hostile stop, drunk-and-disorderly, welfare check) for 60 s each.
Assert _today's_ numbers as ceilings (so nothing gets worse): talking over = 0; key press heard > 3 s late ≤ today's;
radio over talk ≤ today's; lines over 6 s ≤ today's. Each later D step lowers the ceiling it fixes.
**Pitfalls:** must stay under ~10 s; reuse `createWorld`/`step` exactly like the tool. Don't count "no clip" here (clips
are not in the sim); that's D9.
**Done when:** qa green, the table printed in the PR.

### D1. Quick fixes: grammar, wrong-mood lines, own dice — Sonnet medium

**Goal:** fix F4, F5, F9 and the 400-event memory limit.
**Files:** `driver/personality.ts` (`lowerFirst`: only lowercase when the opener ends in `,` `—` or `…`), `driver/lines.ts`
(`linesOf`, `freshLine`), `civilians/ai.ts` (`civSay`, `onScared`), `types.ts` (Driver/Civilian get `said: string[]` and `talkRng: number`).
**Approach:** split `agit` into temper-gated pools (`agitCalm`, `agitNervous`, `agitHostile`); a calm or nervous person
never uses hostile lines. Replace the event-log scan with the person's own `said` list (last 8, kept on the person, so it
survives snapshots). All line picks draw from `talkRng`, seeded `seed ^ hash(personId) ^ 0x7a1c`.
**Pitfalls:** changing the dice changes which lines tests see; update text-matching tests, never delete them. `said` must be in the snapshot.
**New QA check:** in `dialogue.qa`: (a) no line ever starts with a lowercase letter after `. `; (b) 20 calm stops: zero lines from hostile pools; (c) `twinRun` hash matches; (d) traffic and call order identical to before the change for 5 seeds (proves we stopped touching `world.rng`).

### D2. You get answered fast, and the radio waits its turn — Sonnet high

**Goal:** fix F1 and F2. Pressing talk is answered within about a second; dispatch never talks over the person in front of you
unless it's urgent.
**Files:** `dialogue/floor.ts` (`say`, the queue, `INTERRUPT_GRACE`), `dialogue/delivery.ts` (`radioHeld`, `RADIO_WAIT_MAX`), `dialogue/unasked.ts`.
**Approach:**

1. The player's line is king: when the player presses, any _unasked_ remark or reaction still waiting is dropped, and a
   person mid-line who has more than `INTERRUPT_GRACE` left is cut at the next word break with a short "—" (already
   supported for orders; extend to questions). Target: player line starts ≤ 0.8 s after the press.
2. Two-way radio courtesy: scene _remarks_ (not answers) wait for a radio line to finish; routine radio waits for a gap
   (as now) but the long plate return is split into two parts ("Plate returns to a gray sedan." / "Registered to Dale
   Nguyen.") so it can slot between lines. Urgent radio ("shots fired") still breaks in.
3. While the radio does speak at the same time as the scene (urgent only), send a `duck` flag on the event so the client
   lowers radio volume under live speech (client `audio`, one line).
   **Pitfalls:** all timing is in sim ticks so co-op hears the same thing. Don't let the radio starve forever: keep the
   `RADIO_WAIT_MAX` cap.
   **New QA check:** lower the D0 ceilings: key press heard > 3 s late = 0 and worst ≤ 1.5 s; radio over talk ≤ 10 across the 4 calls (urgent only).

### D3. Short lines with breathing room — Sonnet medium

**Goal:** fix F3. Every scene line fits in about 5 s; long jokes become two beats the officer can cut between.
**Files:** content pools (`content/dialogue/*.json`, incident `lines`), `packages/shared` schema (allow a line to be an
array of beats), `dialogue/floor.ts` (play beats as one turn with a 0.3 s gap where an interrupt can land).
**Approach:** a content lint test lists every line over 5.0 s (from `lineLengths.json`, or the estimate when missing); the
builder splits or trims them. Beats keep the joke but give the player a natural place to cut in.
**New QA check:** a content test (`qa/lineLint.qa.test.ts`): no scene line over 6 s, at most 2% over 5 s; D0 ceiling "lines over 6 s" = 0.
**Note for Eric:** trimmed lines need a new voice take; they go on the Mac voice list (D9).

### D4. Wide vocabulary: every person sounds like themselves — Sonnet high (writing-heavy)

**Goal:** fix F6, F7, F8 and meet the Dec 13 rule.
**Files:** `content/dialogue/common.json` (answers move into per-type pools), `personalities.json` (add the 3 mic-mode
types: over-explainer, bored teen, theater kid, using the approved sample at
`/mnt/project-files/dialogue/mic-dialogue-sample-2026-12-13.md`), civilian pools to `content/dialogue/pools/civilians.json`,
the N1 line picker for selection.
**Approach (targets the content test enforces):**

- Each of the 7 shared questions: ≥ 3 truthful and ≥ 3 lying answers **per personality type** (9 types → 50+ per question),
  plus a neutral fallback set of 8.
- Each personality moment (`greet`, `explain`, `recordBad`, `recordClean`, `warn`, `ticket`, `out`, `arrest`, `idle`): ≥ 4 lines.
- Civilians: ≥ 10 lines per behavior × situation; `NEUTRAL` fallback sets ≥ 8 lines each.
- Each person also rolls 2 verbal tics (N1), so shared lines still sound personal.
- Writing rules for the builder: satire at institutions and the department; no line used twice anywhere in the content
  ("line bible" check); match the type's voice; the "man/ain't" street voice belongs to specific types, not to everyone.
  **Pitfalls:** this is a lot of writing. Split into 3 PRs if needed: (a) questions, (b) personality moments + 3 new types,
  (c) civilians. Text-only until the Mac voice run.
  **New QA check:** `qa/vocab.qa.test.ts`: the counts above; no duplicate line text across all content; over 20 seeded stops no
  answer text is heard from 2 different people in the same shift.

### D5. Choices with attitude — Sonnet high

**Goal:** fix F10. Choices say _how_ you say it, and people react to your tone.
**Files:** `content/dialogue/common.json` (each question gets officer phrasings by tone), `menu.ts` (`quickLinesNow`,
`lineLabelNow`, `lineTextNow`), `dialogue/onekey.ts` (`FIRM` table becomes a tone table), `PlayerInput` (`tone?: 'calm'|'firm'|'joke'`) in `packages/shared`.
**Approach:**

- Every officer question has 3 tones: calm ("Where you headed tonight?"), firm ("Where. Are you. Going."), joke ("Big plans tonight, or just fleeing the scene of your life choices?"), with 2+ variants each so the officer doesn't repeat either.
- Tap the talk key = calm (the recommended line stays on top, unchanged for new players); hold = firm (as today); a third
  key (or the quick list's 4th slot) = joke, shown only when the scene isn't tense (reuse `TENSE` from `delivery.ts`).
- People react by type: the chief loves jokes, the hostile type gets angrier at firm, the nervous type panics at firm and
  relaxes at jokes. One table, small mood bumps (±10).
- The incident video's narrator can call out the officer's style ("Officer chose comedy. During a felony.").
  **Pitfalls:** tone must ride the input to the sim so co-op agrees; the quick list still caps at 4 entries; don't add a tone
  to orders (cuff, out of the car), only to talk.
  **New QA check:** `dialogue.qa`: joke tone never offered while the suspect is `armed`/`reaching`/`flee`; the officer never says the same question text twice in a row in a call; a joke to the chief type lowers anger, firm to a hostile raises it.

### D6. People remember the conversation — Sonnet medium

**Goal:** fix F11. Callbacks, consistency and "you already asked" in each person's own voice.
**Files:** `dialogue/talk.ts` (`askQuestion`), `dialogue/onekey.ts` (already-asked handling), personality pools (`alreadyAsked`,
`callback` moments), N1 picker (`after` tags: +1 score when the line answers the last thing said).
**Approach:** a person keeps `facts said` (already there as `story.facts[].said`). A repeated question gets an answer that
restates the claim in the type's voice ("Like I SAID, Bible study. Late one. Very holy."). A liar caught out references
the earlier lie. Small reaction beats ("…okay.") are chosen to fit the previous line via `after` tags.
**New QA check:** `dialogue.qa`: asking the same question 3 times gives 3 different lines that all contain the same claim; ≥ 30% of reactions have an `after` match when one exists.

### D7. No dead air — Sonnet medium

**Goal:** fix F13. Silences over 3 s only when the scene is supposed to be tense or the player is away.
**Files:** `dialogue/silence.ts`, `dialogue/unasked.ts` (`UNASKED_QUIET`, `UNASKED_EVERY`), personality `idle` pools.
**Approach:** if nobody has spoken for 3 s and the officer is within talk range, the person fills it (idle line, fidget
line, or a question back) by type: chatty types sooner (2 s), the hostile type uses pointed silence once then talks. Keep
"the dead stay silent" and "tased people don't chat" rules.
**New QA check:** D0 ceiling: no silence over 6 s with the officer within 4 m of a talking-capable person, in all 4 calls.

### D8. Walk-and-talk and townie chats share one conversation model — Sonnet medium

**Goal:** a conversation survives stepping a few meters; it ends past 7 m or after turning away for 2 s, with a clear
"(conversation ended)" cue and one closing line. Townie chats (W1) use the same model, so they get every fix above for free.
**Files:** `dialogue/talk.ts` (`TALKABLE`, `updateDialogue`), W1 chat code.
**New QA check:** `qa/walktalk.qa.test.ts`: walking 4 m keeps the conversation; 8 m ends it with exactly one closing line; it never starts a call.

### D9. Voice coverage gate and the Mac voice list — Sonnet medium

**Goal:** fix F12 and keep it fixed. Every line the player can hear has a clip, or is on a list for the next voice run.
**Files:** `tools/voices.ts` (`--status`), a new `tools/voice-todo.ts` that writes `/mnt/project-files/voices/todo-<date>.md`
grouped by voice, `tools/conversations.ts` (keeps the "no clip" column).
**Approach:** every D step that adds or changes lines regenerates the todo list in its PR. After Eric's Mac run, the
conversation tool should show ≤ 5% heard lines without a clip.
**New QA check:** none in `npm run qa` (clips aren't in the sim); instead the PR pastes `npm run voices:status` and the todo
list count. Target after the next Mac run: "no clip" ≤ 14 of 273 on the conversation tool (today 43).

### Order inside Track D

D0 → D1 → D2 → D3 → D4 (a, b, c) → D5 → D6 → D7 → D8 → D9 (after every writing step). D0–D3 are fixes and can start right
away; D4–D6 depend on the N1 line picker.

---

## Track M: movement and the use key

What's already there (checked): walking already accelerates smoothly (`damp(…, 9)` in `player.ts`), the bodycam already bobs
(`camera/`), and walls already push you out. So this track is _polish_, not new systems.

### M1. Wall and corner sliding — Sonnet medium

**Goal:** no sticking on box corners, door frames or car corners; you slide along. **Files:** `player.ts` (`collide`,
`updateOfficerMovement`), `doors.ts` (`collideDoors`), `vehicle.ts` (`collideCars`).
**Approach:** after collision, remove only the velocity component into the wall (`vel -= n * min(0, vel·n)`) instead of
keeping full velocity into it; resolve solids nearest-first and run the pass twice for corners. Optional tiny 0.15 m corner
rounding on solids.
**New QA check:** `qa/movement.qa.test.ts`: officer walking at 30° into a long wall moves ≥ 70% of free speed along it;
walking into a box corner from 20 angles never gets stuck (moves ≥ 0.5 m in 1 s).

### M2. One clear use key — Sonnet medium

**Goal:** F is "use", T is "talk", one prompt at a time with a priority list, a short 0.15 s prompt delay so it doesn't
flicker, and no accidental scene starts. **Files:** `interactions.ts` (`useHintNow` order), client `hud` hint bar.
**Approach:** turn `useHintNow` into a table `[{ test, label, act, priority }]` so the prompt you see is always the action F does.
**New QA check:** `qa/usekey.qa.test.ts`: for 40 scripted positions (door + car + suspect + townie nearby), the hint shown
equals the action that pressing F performs.

### M3. Footsteps by surface + step-up curbs — Sonnet medium

**Goal:** footstep sound follows surface (road, grass, wood, tile) using `surfaceAt`; low curbs (< 0.25 m) are stepped over smoothly.
**Files:** client audio, `player.ts`. **New QA check:** extend `qa/movement.qa.test.ts`: walking over a 0.2 m curb never stops the officer.

---

## Track V: vehicles (replaces plan 15)

### V1. Weight and body motion (client only) — Sonnet medium

**Goal:** the car body pitches when braking/accelerating, rolls in turns, bounces over curbs; camera shake scales with speed.
**Files:** `client/src/render/car.ts` (where the car group is placed per frame), new `client/src/render/carMotion.ts`.
**Approach:** from consecutive sim snapshots compute longitudinal accel and lateral accel (`speed * yawRate`); drive a
spring-damper per car (`pitch`, `roll`, `heave`; stiffness ~60, damping ~10, clamp pitch 4°, roll 5°). Rotate only the _body_
mesh, not wheels. Keep a `Map<carId, MotionState>` on the client.
**Pitfalls:** client only: no sim change, no co-op risk. Use render-frame dt, but clamp it (tab switching).
**New QA check:** this is client-only, so add a sim-side guard instead: `qa/vehicles.qa.test.ts` (new file, used by all V
steps): a car driven through a 60 s script ends in the same position on `twinRun`. Plus a client unit test for the
spring (`client/test/carMotion.test.ts`): a hard brake gives positive pitch that settles under 0.1° within 1 s.
**Done when:** 10-second clip or 3 pictures (braking, turning, curb) for Eric.

### V2. Gentler, better crash response (sim) — Sonnet high

**Goal:** replace "snap back + reverse at 15%" with a real bounce: glancing hits scrape along the wall and keep most speed;
head-on hits stop dead; the car turns a little away from the hit point. Fixes the stuck-against-wall feel.
**Already done in PR #266:** glancing hits on level walls slide along them (`slide()` in `vehicle.ts`, player cars only) and
head-on hits still stop. Extend that, don't replace it, and keep its tests in `packages/sim/test/vehicle.test.ts` green.
What's left: car-vs-car, AI and ambulance cars, the yaw kick, and the richer `carCrash` event.
**Files:** `sim/src/vehicle.ts` (`updateCars` hit branch, `hits`, `slide`), new `sim/src/carHit.ts`.
**Approach:** find the contact normal `n` (the wall face or the other car's box face nearest to the car's 3 collision
circles). Split velocity into normal and tangent parts: `vn → -vn * 0.2`, `vt → vt * (1 - 0.3*impactRatio)`. Add yaw kick
`±0.6 rad/s * impactRatio` depending on which side of the center the contact was. Then push out along `n` until not hitting.
Fire `carCrash` with `{speed: |vn|, carId, local hit point, normal}` (extra fields used by V4). Keep `unstick` as a fallback.
**Pitfalls:** `pursuitRail.ts` cars skip `updateCars` (fine). Ambulance and AI cars also use this path: test them.
Car-vs-car: both cars get half the impulse. Keep it ≤ 3 small iterations per tick.
**New QA check (vehicles.qa):** (a) drive at 15 m/s into a wall at 20°: car keeps ≥ 60% speed along the wall and is never
stuck > 1 s; (b) head-on at 15 m/s: speed < 2 m/s after; (c) car-vs-car: both get `carCrash`; (d) `twinRun` match.

### V3. Grip, slide and handbrake (arcade) — Sonnet high

**Goal:** fast turns slide a little and recover; Space = handbrake (driver's seat only; on foot Space still jumps and skips the radio line) for a short controlled slide. Forgiving; no spin-outs unless you panic-steer.
**Files:** `vehicle.ts` (add `slip: number` sideways speed to `Vehicle`), `types.ts`, input mapping in client `input.ts`/`keys.ts`
(PlayerInput gets `handbrake?: boolean`), new `CAR_TUNING` table in `sim/src/carTuning.ts`.
**Approach:** keep the bicycle model for heading; add lateral velocity `slip` that is pushed by turning at speed
(`slip += speed * yawRate * looseness * DT`) and decays (`slip *= exp(-grip*DT)`; grip 6, handbrake rear grip 1.5 and
yaw assist +40%). Position moves by forward + sideways. Arcade assists: auto counter-steer when |slip| > 3 m/s.
**Pitfalls:** the spike-strip flats code and pursuit lines read `car.speed`: keep `speed` meaning forward speed. New input
field must be in the net input schema (packages/shared) so co-op sends it.
**New QA check (vehicles.qa):** handbrake at 15 m/s + full steer rotates the car 60–150° within 1.5 s and it comes out
of the slide by itself within 3 s with steering centered; normal 90° turn at 10 m/s never slips > 2 m/s.
**Done when:** Eric tries a build and says the feel is right (ask him to try after this step; offer 3 presets in `CAR_TUNING`).

### V4. Damage records in the sim — Sonnet medium

**Goal:** each car keeps up to 6 hit records and a health number, written only from the deterministic crash path.
**Files:** `types.ts` (`Vehicle.dents?: {x,y,z, nx,nz, depth}[]`, `health?: number`), `carHit.ts` (V2), `snapshot.ts`.
**Approach:** on `carCrash` with `|vn| > 3 m/s`: hit point in the car's own frame, depth = `min(0.25, (|vn|-3)*0.02)`.
If a new hit lands within 0.4 m of an old one, deepen it (stack); else add; if 6 already, merge into the nearest.
Health −= depth*200. Every car you touch dents (default). Resets each shift (new world).
**Pitfalls:** round stored numbers to 3 decimals so hash comparisons are stable. Add a compact dent summary to `stateHash`.
**New QA check (vehicles.qa):** same crash script on two twin runs gives identical `dents`; never > 6 dents; a 10 m/s hit
dents, a 2 m/s bump doesn't.

### V5. Dent rendering — Sonnet high (riskiest visual step; before/after pictures first)

**Goal:** the body shows dents exactly where the hits are, with creases and scuffed paint.
**Files:** `client/src/render/carShapes.ts` (one-time subdivision of each body type: about 2x vertices, still shared),
`car.ts` (material per damaged car), new `client/src/render/dentMaterial.ts`.
**Approach:** `onBeforeCompile` on the body material: uniforms `uDents[6]` (vec4: local pos + depth) and `uDentN[6]`;
in the vertex stage, for each dent, `w = 1 - smoothstep(0, r, dist)`, push the vertex along `-normal` by `depth * w`
plus a little hash noise for creases; pass `w` to the fragment stage to darken/scratch paint. Undamaged cars keep the shared
material; a car gets its own cloned material only after its first dent (cap 8 cloned materials; beyond that oldest-first reuse).
**Pitfalls:** shadow pass must use the same displacement (`customDepthMaterial`) or shadows won't match. Normals: recompute
roughly by offsetting along the dent gradient, or accept flat-shaded look (it's low-poly anyway). Glass is a separate
mesh: crack it via V6, don't displace it.
**New QA check:** sim side already covered by V4; add `client/test/dentMaterial.test.ts`: the shader compiles with 0 and 6
dents (headless three.js `WebGLRenderer` is not available in node; test the JS that builds uniforms and the string injection).
**Done when:** Eric approves before/after pictures: 1 light bump, 1 side scrape, 1 heavy front crash, police car and pickup.

### V6. Parts that break off — Sonnet medium

**Goal:** past thresholds: bumper hangs then drops, mirror snaps, hood pops, headlight goes dark, windows crack then shatter.
**Files:** sim `carHit.ts` (`Vehicle.broken?: number` bitmask, decided in sim so co-op agrees), client `car.ts` +
`crashFx.ts` (reuse chips/glass), `carKit.ts` for the loose part meshes.
**New QA check (vehicles.qa):** a scripted 3-crash run gives the same `broken` mask on twin runs; a part never comes back within the shift.
**Done when:** before/after pictures.

### V7. Police cab: dress and gadgets — Sonnet medium (pictures first)

**Goal:** cage between seats, push bar, spotlight, dash laptop showing the current call text, radio head with blinking
lights, shotgun rack, coffee cup, donut box, cheap air freshener. **Files:** `client/src/render/carInterior.ts`,
`interiorClutter.ts`, `carLivery.ts`. Merge geometry per part group (low draw calls). Low-poly + cel outline style.
**New QA check:** client-only; add a draw-call budget test in `client/test/` that builds the police interior and asserts
≤ 12 meshes. **Done when:** pictures approved.

### V8. Driver view: hands on wheel, fake mirror, dash lights — Sonnet medium

**Goal:** hands turn with the wheel, a fake rear-view mirror strip (blurred, tinted copy of the road behind: a tiny low-res
second camera at 1/8 resolution updated every 3rd frame; if that costs > 1 ms, fall back to a static gradient), dash lights
follow siren/indicator. **Files:** `carViews.ts`, `carInterior.ts`, `handGrips.ts`. **Check:** perf budget logged by
`perf.ts`; client test for hand pose from steer angle. Pictures.

### V9. Suspect in the back seat — Sonnet medium

**Goal:** a cuffed suspect visibly sits behind the cage and says things during the drive (brain pool `backseat`).
**Files:** sim arrest flow (find where cuffed suspects are removed), `vehicle.ts` seats (add a rear seat slot for NPCs only).
**New QA check:** after cuffing and "put in car", the suspect's position follows the rear seat for 20 s of driving.

### V10. Engine, squeal and scrape sounds — Sonnet medium

Engine pitch from speed with 3 fake gear steps, tire squeal from `slip`, scrape loop during wall contact (event from V2).
Client audio only. Check: a client unit test that pitch rises monotonically within a gear.

### V11. Hurt car handling + car classes + civilian interiors + report line — Sonnet medium

Health < 40: steering pulls 5% to one side and smokes; < 10: engine dies (comic limp; fleet services line). Car classes in
`CAR_TUNING` (patrol heavy and stable, pickup slow, hatch quick). More civilian clutter variety. Shift report adds "Vehicle
damage" with a dry joke. **Check (vehicles.qa):** a car at 5 health cannot exceed 4 m/s; classes give different top speeds; damage resets in a new shift.

---

## Build order (one PR at a time, never in parallel)

| #   | Step                                                | Why here                            | Pictures for Eric          |
| --- | --------------------------------------------------- | ----------------------------------- | -------------------------- |
| 1   | D0 dialogue score in qa, D1 quick dialogue fixes    | measure, then fix bugs friends hear | no                         |
| 2   | N1 shared brain + no repeats                        | foundation for every person         | no                         |
| 3   | D2 fast answers + radio courtesy, D3 short lines    | biggest dialogue feel fix           | no                         |
| 4   | V1 car weight and body motion                       | big feel win, no risk               | yes (clip)                 |
| 5   | D4 wide vocabulary (3 PRs)                          | Eric's "every NPC unique" rule      | no (sample lines for Eric) |
| 6   | D5 choices with attitude, D6 memory, D7 no dead air | dialogue depth                      | no                         |
| 7   | N3 danger tells                                     | fairness, small                     | yes                        |
| 8   | W1 chattable townies + D8 walk-and-talk             | Eric's main open-world ask          | yes                        |
| 9   | M1 wall sliding + M2 one use key                    | everyday feel                       | no                         |
| 10  | V2 crash response                                   | needed before dents                 | no                         |
| 11  | V4 dent records → V5 dent look                      | Eric's dent ask                     | yes, before merge          |
| 12  | N2 traits change behavior                           | depth                               | no                         |
| 13  | W2 reactions to the cop, N5 crowds                  | living town                         | yes                        |
| 14  | V7 police cab, V8 driver view                       | cab ask                             | yes                        |
| 15  | V3 grip and handbrake                               | Eric tries it                       | no (play test)             |
| 16  | W3 rumors, W4 interest points                       | exploring pays off                  | no                         |
| 17  | N4 backup/K9 quirks                                 | comedy                              | no                         |
| 18  | V6 parts off, V9 back seat, V10 sound               | polish                              | yes (V6)                   |
| 19  | N6 horde roles, N7 traffic, M3 footsteps, V11       | the rest                            | no                         |
| —   | D9 voice list                                       | after every writing step            | no                         |

About 32 PRs. Every line written (N1, W1, N4, D3–D7) goes on the D9 voice list for the next Mac run.

## Risks

- **Co-op drift:** all new choices on their own rng streams; `twinRun` check in every sim step.
- **Breaking old tests:** N3 changes attack timing; builders update timings, never delete or skip tests.
- **Frame rate:** dents cap 6 per car and 8 damaged materials; crowds cap 12 reacting walkers; mirror has a fallback.
- **Scope creep:** these are the only features. Ideas found while building go in the PR notes, not in code.

## Research notes (short)

- Line picking by "most specific matching rule wins" + memory of what was said: Valve's response-rules system
  (Elan Ruskin, GDC 2012, "AI-driven Dynamic Dialog through Fuzzy Pattern Matching";
  https://developer.valvesoftware.com/wiki/Response_Rules).
- Arcade handling: most "good handling" feel comes from the sideways grip curve and visible weight transfer, not engine
  or suspension detail (EA's NFS Heat handling notes; gamedeveloper.com "Implementing racing games").
- Dents: uniform array of impact points with a smoothstep falloff in the vertex shader
  (github.com/benschg/three-shader-deform), as in many browser games.
- Telegraphs: standard action-game practice of a visible wind-up before an attack so failure feels fair.
