# Why friends don't come back: chaos gets a reaction, not a score

Design review, Dec 17 2026. Research only: **nothing here is built or approved for building yet.**
Eric asked what would take the game to the next level by remaking systems that already exist, not by
adding new ones. Friends have playtested and weren't eager to play again. Eric's biggest worry is that
the game punishes the fun play (tasing and chaos). He turned down score-based fixes and chose this
direction instead: the world reacts to chaos, and nothing marks you down for it.

Full page with the shift timeline: https://claude.ai/artifact/B7Hx96TFeguLUJJE2szzDD

## The short version

Friends tase people because that's the fun part. Right now the game responds with points off, a D or F
and "Demoted", then a joke from a pool of four or five that they've heard by the second shift. The fix
isn't a score for chaos. It's making the world react: right away, about the exact thing you did, getting
bigger if you keep going, and ending at Code 4 with the department covering for you. Almost every piece
of that is already in the game.

| Count | What it means                                                                                                             |
| ----- | ------------------------------------------------------------------------------------------------------------------------- |
| 4     | newspaper headlines for tasing a suspect in the whole game (`sim/headline.ts`)                                            |
| 5     | press-statement lines per severity, whatever you actually did (`director/spin.ts`)                                        |
| 0     | reactions shown when a call ends mid-shift on patrol (`closeCall` in `sim/shift.ts` keeps the grade for the shift report) |
| 0     | bystanders who step in now (`HEAT.maxInterveners: 0` in `sim/heat.ts`, switched off on Dec 8)                             |

## Top 3 (build order: 1 and 2 together, then 3)

1. **Stop the scolding** (small, Claude). The letter grade moves into "Details". Internal Affairs stops
   saying "Demoted" for chaos and goes satirical: the worse it gets, the more paid leave, a medal for
   "restraint", a promotion to get you off the street. "Fired" stays only for shooting a partner or an
   unjustified killing, so there is still a line. A clean call gets the dry joke: "No findings. Internal
   Affairs is suspicious." Remakes: review screen, IA consequences (`sim/review.ts`, `sim/ia.ts`).
2. **The department responds at Code 4** (medium; Claude builds it, ChatGPT writes the lines). The
   moment a call ends, the bodycam replays your worst moment (the auto-replay from PR 283 already picks
   one). Over it, the department explains it away using what actually happened: who, with what, what they
   were holding, who filmed it. Example: "The man was holding a burrito, which the officer reasonably took
   for a weapon. The burrito has been placed on paid leave." Then one IA stamp. Remakes: auto-replay,
   press statement, IA card, headline.
3. **The scene reacts while you do it** (medium; Claude builds the triggers, ChatGPT writes the lines).
   Within a few seconds of a tase, bystanders gasp and phones come up. The filmer shouts what you did
   ("He tased the burrito guy!"), and your partner, backup or dispatch gets one line on the radio. Keep
   going and it builds. Remakes: crowd reactions (`sim/crowd.ts`), filming bystanders, radio, and heat
   brought back in a softer form.

## The reaction ladder

| When              | Who reacts                                                                                                               | Already built                                                                                              | What changes                                                                                                                                         |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0 to 1 s          | The person you hit drops what they hold, ragdolls, yelps                                                                 | drops, ragdoll, cuffed spin                                                                                | the yelp is about what they were doing ("My burrito!")                                                                                               |
| 1 to 3 s          | The crowd: gasps, phones up, a filmer narrating                                                                          | street crowds duck, flee or film (plan 16); call bystanders film and say "I'm recording this"              | the filmer says what you did; on a call the crowd reacts to tases, not only shots                                                                    |
| 3 to 8 s          | Your side: partner, backup, dispatch or Sgt. Dozer, one line on the radio                                                | radio, partner quips, Dozer (first shift only)                                                             | Dozer is the department's voice all shift. Lines wait for a gap, because the dialogue audit found the radio talking over people 64 times in 10 calls |
| If you keep going | It builds: more phones, a badge-number demand, a brave citizen with fists, backup groaning in                            | heat makes witnesses step in, but it is off (too much for shooting sprees, Dec 8)                          | bring it back gently, for repeat chaos only, never on the first tase, funny not deadly. **Eric decides, after seeing a sample**                      |
| Code 4            | The department covers for you: replay, specific spin, IA stamp, one "what happened next" line                            | all the pieces, but on patrol they only appear in the shift report, and the spin is one of 5 general lines | show it on the spot, written from the call's facts                                                                                                   |
| End of shift      | Your rap sheet: the night's misdeeds as the evening news, awards, recap reel, optional "???" hints in the personnel file | shift report, awards, reel, personnel file                                                                 | lead with the misdeeds; hints are a curiosity hook, not points                                                                                       |

## Why this brings people back

- **Curiosity has no bottom.** About 8 things you can do to someone (tase, punch, shove, spray,
  beanbag, take down, cuff, hit with the car) times about 8 kinds of someone (suspect, bystander,
  filmer, partner, backup, medic, driver, the dog) is about 64 combinations, plus whatever they were
  holding. "What happens if I tase the medic?" brings a friend back, if the answer is funny and specific.
- **Specific beats generic.** A joke from a pool of five wears out by shift two. A line built from the
  facts is different every time because the facts are.
- **Same act, same kind of reaction.** Tasing a filmer always makes the crowd angrier. Once players learn
  the rules they aim for reactions, which is the loop immersive sims run on.
- **It makes clips.** The Code 4 replay with the spin over it is a ready-made 10-second clip.
- **Stakes stay inside the call.** While you tase the burrito guy, the real suspect walks off, the
  crowd turns, your partner tases you back. Lethal Company works the same way.

## What I measured

The rookie bot (`sim/rookie.ts`) played six whole patrol shifts with no screen: 46 finished calls. The
measuring script was scratch only and isn't committed.

- **By the book is enough for top grades:** 91% A or S (S12, A30, C3, F1). 70% ended "Suspect in custody".
- **What tasing costs today** (`sim/review.ts`): force before any order -10; each over-aggressive tase
  -5 (up to -15); each bystander tased -20. A few of those and the call drops to D or F and IA says "Demoted".
- **Where the time goes** (two shifts where the bot never got stuck): on a call 28 to 29%, driving 24 to
  32%, waiting 40 to 47%. Median 25 s on scene. 16 to 19 stretches of 30 s or more with nothing
  happening, 12 to 15 minutes per 30-minute shift. 2 to 3 repeat calls a shift (the grill call 3 times in one).
- **Caveat:** it's a bot. People spend longer on scene and do sillier things. What it does show is that
  plain orders ace a call, and nothing reacts when a call ends mid-shift.

## Other root causes (the plan fixes most of them along the way)

- **The punchline arrives 20 minutes late.** On patrol a call closes in silence (fixed by top-3 item 2).
- **The jokes run out.** Small pools picked by type (fixed by lines built from facts).
- **Too much dead time.** About 70% of a shift is driving and waiting (runner-up: 20-minute shifts).
- **Every call ends the same few ways.** Endings hang on talked down, cuffed, fled, hurt.
- **Co-op has no shared stakes.** Partner-on-partner reactions exist; extend them to whoever caused the chaos.

## All remakes, ranked by "wants to play tomorrow"

| #   | Remake                        | What changes                                                                               | Built from                                      | Size            | Who                     |
| --- | ----------------------------- | ------------------------------------------------------------------------------------------ | ----------------------------------------------- | --------------- | ----------------------- |
| 1   | Stop the scolding             | grade into Details; satirical IA; Fired only for a partner or unjustified killing          | review screen, IA                               | small           | Claude                  |
| 2   | Department responds at Code 4 | replay, spin from the call's facts, IA stamp, fate line                                    | auto-replay, press statement, IA card, headline | medium          | Claude (lines: ChatGPT) |
| 3   | Scene reacts live             | filmers shout what you did, radio quips in gaps, crowd reacts to tases                     | crowd, filmers, radio, Dozer                    | medium          | Claude (lines: ChatGPT) |
| 4   | Gentle escalation             | repeat chaos brings phones, badge demands, a brave citizen; never first tase, never deadly | heat (now off)                                  | small to medium | Claude, Eric's OK first |
| 5   | Tighter shifts                | 20-minute default, closer calls, every shift ends on a planned big call                    | shift clock, pacing picker, spike finale        | small           | Claude                  |
| 6   | Rap sheet at shift end        | shift report leads with the night's misdeeds as the evening news                           | shift report, awards, reel                      | small           | Claude                  |
| 7   | "???" hints                   | personnel file shows a few unseen misdeeds as hints, no points                             | personnel file                                  | tiny            | Claude, optional        |
| 8   | No call twice a shift         | a call type isn't offered twice in one shift until the pool runs out                       | pacing picker                                   | tiny            | Claude                  |

## What not to build

- No chaos score, points or currency. The reaction is the reward.
- No new unlock tracks or modes. Ranks, unlocks, cases, the Daily, endings and awards already exist.
- No more one-off jokes as the main draw. New writing goes into fill-in-the-facts lines.
- Cut while remaking: when the Code 4 card lands, fold the review's stats and objectives under "Details".
- How to tell it worked: the numbers page logs sessions, so check whether a friend starts a second
  session on another day.

## How this fits the standing rules

- No consequences carried between shifts: every reaction lives inside the call or the shift.
- The Dec 8 backlash choice stays Eric's: item 4 needs his OK and a sample first.
- New reaction lines are dialogue, so ChatGPT writes them. Claude builds the facts each line can use,
  when lines trigger, the Code 4 card and the scoring changes. New lines need a voice run on Eric's Mac.

## Sources

- Game Developer: [Goat Simulator Q&A](https://gamedeveloper.com/business/q-a-the-weird-wacky-success-that-is-i-goat-simulator-i-)
  and [review of its critical reception](https://gamedeveloper.com/business/a-serious-review-of-the-critical-reception-of-a-completely-absurd-game).
- GamesBeat, [a guide to systems-based game development](https://gamesbeat.com/why-and-how-systems-based-game-design-works/);
  [Immersive sim](https://en.wikipedia.org/wiki/Immersive_sim).
- Ryan, Rigby and Przybylski (2006), [The motivational pull of video games](https://www.doi.org/10.1007/S11031-006-9051-8).
- [Untitled Goose Game](https://en.wikipedia.org/wiki/Untitled_Goose_Game): villagers react; mischief is the goal.
- PC Gamer on [Lethal Company](https://pcgamer.com/your-new-co-op-survival-horror-obsession-is-about-being-underpaid-and-overworked-space-scavengers)
  and [Hitman](https://www.pcgamer.com/how-io-made-the-hitman-trilogy-its-stealth-masterpiece/).
- Game measurements: six rookie-bot shifts on the game branch, Dec 17 2026; line pools counted in the code.
