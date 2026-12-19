# The house voice

How people in Paid Leave PD talk. Set by Eric's blind line check on Dec 19 (he picked the winners without
knowing who wrote them) and his note after it: "edgy and funny", "more witty and funny and shocking",
"a variety of yelps and screams".

## What won, what lost

- Won: jokes aimed at policing, the department and the situation. "Chat is voting on whether I comply."
  "I pulled over before your lights came on. I just felt you back there."
- Lost every round: gentle, human-detail writing with no edge (a sweet story about a dad, a grandma, a cake).
- "None of them" four times: lines that were only a type ("Sorry! Sorry!", "K.", "Over a hedge?!").
  A type is not a joke.

## Rules

1. **Sound like a person first (Eric, Dec 19: "the lines need to not all sound super AI").** Most lines
   are plain: what a real person blurts with a gun or a ticket in their face. "It's a taillight, man!"
   A joke is the exception, about one line in four. A setup plus a punchline on every line is the tell.
   Read it out loud; if nobody would say it without a writer, cut it. No tidy threes, no "not X, but Y",
   no line that explains its own joke. Repeating yourself, trailing off and bad grammar are all fine.
2. **Punch at the badge, the department, the system, or the speaker.** Paid leave, lost paperwork,
   settlements, body cameras that "malfunction", going viral. Never at a group of people for who they are.
3. **Dark is good. Cruel to the helpless is not.** A man joking about being shot over a peach is the game.
   The person in crisis and the grieving widow stay straight.
4. **Say the quiet part.** People at gunpoint talk about what it will look like on the news.
5. **Short.** A line is shouted over a bodycam. Aim for 15 words or fewer; over 6 seconds is a monologue.
6. **Each kind of person has their own engine.** The bored teen roasts you. The nervous driver confesses
   to things nobody asked about. If a line would fit anyone, it belongs to no one.
7. **Keep a little heart.** One sincere beat lands harder when everything around it is a joke. One, not ten.
8. **Pain is mostly just pain.** Screams, "My leg! My leg!", "You shot me!". A funny one ("OW! That's my
   texting hand!") only now and then, so it surprises. Yelps live in `packages/sim/src/driver/yelps.ts`,
   by cause.

## After you write

- New or changed lines have no recording until the voice run: `npm run voices` lists them.
- `npm run qa` checks nobody talks over anybody and no call fills up with long lines
  (`packages/sim/qa/dialogue.qa.test.ts`). Those limits only go down.
