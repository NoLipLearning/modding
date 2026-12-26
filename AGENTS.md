# AGENTS.md: guide for every AI coder on this repo

This file is for any AI coding tool (Claude, ChatGPT Codex, Google Jules/Gemini, Copilot, Grok, and others)
and any human helper. Read it fully before changing anything. The owner, Eric, is not a programmer, so
explain your work in plain words in the pull request.

## The game

**Paid Leave PD** (formerly "Critical Incident") is a co-op police game seen through a bodycam, played in the browser. You work
shifts for the department of the same name (a satirical department; it replaced the old "Harlow County PD"). Each
call plays out, then you get a narrated "critical incident video" rebuilt from what you actually did.

Vision: kinda realistic but funny, easy to learn, and above all **replayable**. The finish line: a new
friend plays 3 shifts without help, laughs every shift, and wants to play again tomorrow.

## Where the game is now

The calls, the town, co-op and the Real Calls (real bodycam videos rebuilt as scenes) are built and playable. What is
being worked on, and what comes next, is in `docs/lessons.md` under "Now".

**New features:** when Eric asks for a feature, build it in full, and be creatively bold inside it. An idea he did not ask
for that changes the game's direction goes to him first, with a short preview and your recommendation.

## Eric's rules (rewritten Dec 26, 2026; they replace every earlier version)

1. **Fun first.** Ask "would this make a friend laugh or want to keep playing?" Be creatively bold, and tell Eric
   plainly when an idea would hurt the game.
2. **Ragdolls first for funny**, along with surprise, timing and good lines. A car hit is a ragdoll and a car tap is a
   stumble. A taser is a shaky tense-up, usually to the ground, with no jump in the air.
3. **The player stays involved.** They don't have to choose every officer line, but a conversation never just plays by
   itself without them.
4. **Physical things work on every kind of character and everywhere in the game**: hits, falls, tasers, spray, wounds,
   moves. One-off jokes don't have to.
5. **New calls are built with co-op in mind**, and every call can always be played solo.
6. **Normal talking is equally loud for everyone.** Only yelling, screaming and people getting loud on purpose are louder.
7. **Before any change goes in, it passes the quick QA check**, and somebody films the moment it touches and looks at it.
   Every bug Eric reports gets its own quick check so it can't come back. No long runs.
8. **Look at the whole picture or clip before sending it to Eric**, and say what you caught: overlapping, cut off,
   floating, sunk in or out of place.
9. **When something needs Eric's yes, show a short, quick preview with the question.**
10. **Ask Eric only when something is hard to undo, changes the game's direction, or gives people a new look.** Settle
    small things yourself, and show him the before and after.
11. **On big decisions, think like an expert in that field**, do brief research and give a recommendation. Keep small asks
    quick and short.

## Decisions that still stand (do not undo these)

- Humor is edgy and satirical. The department is always "Paid Leave PD".
- Gore is **unblurred by default**. Blur only when the player opts in.
- **No consequences that carry over between shifts** for now (too hard to keep in sync in co-op).
- **Live AI suspects** (speech-to-text plus an AI model in character) are shelved. Don't build them.
- **Controller/gamepad support** is not needed. Don't build it.
- It stays a **web app** for now. An Electron desktop wrapper comes later, with no rewrites.
- Voices are VoxCPM, recorded on Eric's Windows PC. Start a recording run only with his yes. Every voice must be allowed in
  a game that is sold, so don't bring back the old non-commercial one.
- Art direction: smooth bodies (no visible cubes) where bullets tear chunks out; a mix of smooth detail,
  low-poly facets and comic/cel outlines. Fun and stylized, but never copy another game's art.
- Don't recreate any existing game's characters, levels, art or music.

## Repo layout

```
packages/shared    data schemas (zod), event types, math helpers
packages/sim       all game rules: 30 Hz fixed tick, seeded randomness, AI, combat, review
packages/director  turns a recorded call into the incident-video plan
packages/client    three.js rendering, bodycam look, input, audio, HUD, menus, video player
packages/server    co-op server (hosted on Render, see render.yaml and docs/hosting.md)
content/           levels and incident templates as JSON
tools/             build, asset, voice and sound helpers
docs/              design notes (dialogue, sounds, traffic stops, hosting, asset licenses)
```

Rule of thumb: game rules only change in `packages/sim`; the client just draws and sends input.
Keep game state separate from rendering so co-op stays in sync (both players must get the same result
from the same inputs and seed).

## Install, run, check

Node 22. From the repo root:

```bash
npm install
npm run dev          # play at the address it prints (usually http://localhost:5173)
npm run server       # co-op server, only needed for co-op
```

Keep testing quick. While you work, run only what your change touches:

```bash
npm run typecheck                          # about 15 seconds
npx vitest run packages/sim/test/taser     # only the test files whose path matches
npm run lint                               # about 20 seconds
```

Then open the pull request and let GitHub do the rest. **It runs every test there is, the QA check included,
in eight parts side by side, together with the newest game branch, in about four minutes.** Merge when the
check called `qa` is green:

```bash
gh api "repos/NoLipLearning/modding/commits/$(git rev-parse HEAD)/check-runs?per_page=50" \
  --jq '.check_runs[] | [.name, .status, .conclusion] | @tsv'
```

- **Do not run `npm run qa` or `npm test` on your own machine as well.** They take 8 minutes or more there and slow down
  whatever else it is doing. Do run them there if GitHub's checks do not start.
- If a part is red, open its log, then run only the failing file here: `npx vitest run -c vitest.all.config.ts <name>`.
- **Another change merged first?** Do not check again unless there was a conflict or it touched the same system.
  Every merge is checked once more on the game branch itself, everything together. If that goes red, whoever
  merged last fixes it or takes their change back out at once.
- Several small finished changes? Put them on one branch and check them once.
- No run at all on your pull request usually means it has a merge conflict: merge the game branch in and push.

**The `qa` check is mandatory (Eric, Dec 14).** It plays the first minutes of every call type with the chaos
bot, a patrol shift (calls only start when answered, traffic keeps right), a horde round (people who are
shot fall), traffic stops, tasers, cuffs, K9, the dead staying silent, voice lines not overlapping, state
between calls and a co-op sync check, plus every unit test. When you fix a bug or add a feature that a friend
would notice, add a check to `packages/sim/qa/` so it can never come back. **Keep each test file under about 40
seconds:** one long file holds everybody up, so split it (see `sweep.ts` and `sweep0.qa.test.ts`).
Known faults it skips are listed, with a reason, in `packages/sim/qa/sweep.ts`; fix and delete them.

Browser tests: there are 80 files and they crawl in the cloud. Run the short set (`npm run test:smoke`,
5 files) only when your change touches what the player sees. GitHub plays the full set on the game branch
after each merge, so don't start it yourself, and no long runs on Eric's computers.

Add `?test=1` to the page address to expose the `window.__ci` test hook. Add tests for what you change.
The browser tests run by themselves on the game branch, on ten machines, one run at a time. Say in the PR what
you looked at in a browser, if anything.

## How to contribute

- The game branch is **`claude/practical-edison-bwcrqu`**. `main` is out of date; ignore it.
- Start a **new branch from the game branch** for each task, named after your tool and task,
  for example `codex/fix-taser-sound` or `jules/add-bar-call`.
- **One task per branch and per pull request.** Keep it small and focused.
- Open a pull request **into `claude/practical-edison-bwcrqu`**. Never push to it directly and never
  force-push. Outside tools (Codex, Jules, Copilot, Grok) never merge their own PR: a Claude thread
  reviews it. A Claude thread in Eric's project may merge its own PR once the checks above pass.
- **Never commit secrets** (API keys, tokens, .env files, passwords).
- Don't add large binary files or new paid services without asking.
- Don't change these rules or delete other people's work to make your change fit.
- In the PR description: what you changed, why, how you tested it, and anything unfinished.

## Proof (every PR)

Saying "fixed" is not proof. Put the evidence in the PR, where a reviewer who did not write the code
can read it. Tools and how to read them: `docs/testing.md`.

- **A bug fix starts with a check that fails on the bug.** Write the test (or the chaos bot rule)
  first, show it failing, then fix it and show it passing. Paste both results.
- **A change to sound** attaches the voice summary for one call (`__ci.sound.summary()`): how many
  lines had a real recording and which fell back to the murmur.
- **A change that moves** is filmed: `npm run film -- CALL --from 5 --for 5` ("Film" in `docs/testing.md`), about half a minute.
- **A change to how something looks** attaches before and after pictures taken the same way on the
  same machine.
- **A quick picture check goes with every change a player could see (Eric, Dec 24).** Photograph the calls it
  touches plus two others picked at random (six calls at most), lay them out on one sheet and look at it once,
  whole frame: words over faces, things cut off, floating, sunk in, inside each other or out of place. Commands:
  "Contact sheets" in `docs/testing.md`. Keep it to a few minutes: no full run of every call, no extra agents.
  Fix what is wrong and say what you caught. Settle small doubts yourself and show Eric the before and after; ask him only
  when it gives people a new look (rule 10).
- **Something that happens many times in a shift** (shots, tases, arrivals) is tested many times,
  not once. Most leaks and slowdowns only show on the thirtieth repeat.

## Plan check (every PR)

If the task came with a plan, copy every plan item into the PR as a checklist and tick each one only
when it is really in the code. Say plainly which items were left out and why. AI coders sometimes
drop part of a feature silently; this step catches it.

Then have someone else check it: a fresh session that did not write the code reads only the plan
and the diff and answers pass or fail for each item. Builders grade their own work too kindly.

## Hard-won lessons

Read `docs/lessons.md` before you start. Add a line there whenever a mistake costs you time.
