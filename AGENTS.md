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

The roadmap is built: first 15 minutes, NPC moods, rank and the case board, the call generator, and the
friends-beta tools (bug button, numbers page). What is left is the friends beta itself, then shipping
as a desktop app. The current steps are in `docs/lessons.md` under "Now".

**New features:** when Eric asks for a feature, build it. Don't add features he didn't ask for. Ideas
that came from research or from your own review (tuning sliders, a color page, and the like) wait
until later: write them down as a note, don't build them.

## Eric's standing rules (do not undo these)

- Humor is edgy and satirical. The department is always "Paid Leave PD".
- Gore is **unblurred by default**. Blur only when the player opts in.
- **No consequences that carry over between shifts** for now (too hard to keep in sync in co-op).
- **Live AI suspects** (speech-to-text plus an AI model in character) are shelved. Don't build them.
- **Controller/gamepad support** is not needed. Don't build it.
- It stays a **web app** for now. An Electron desktop wrapper comes later, with no rewrites.
- The officer voice is Kokoro (Apache-2.0, fine to sell). Don't bring back the old non-commercial voice.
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
npm run test:changed                       # only tests touched by your branch
```

Once, before you open a pull request:

```bash
npm run lint
npm run typecheck
npm run qa           # the quick QA check: about 1 minute, EVERY pull request must pass it before merging
npm test             # every unit test: about 8 minutes in the cloud, so run it once, not per edit
```

**`npm run qa` is mandatory (Eric, Dec 14).** It plays the first minutes of every call type with the chaos
bot, a patrol shift (calls only start when answered, traffic keeps right), a horde round (people who are
shot fall), traffic stops, tasers, cuffs, K9, the dead staying silent, voice lines not overlapping, state
between calls and a co-op sync check. It is sim-only (no browser) and takes about a minute on four cores.
Paste its result in the PR. When you fix a bug or add a feature that a friend would notice, add a check
to `packages/sim/qa/` (or to `vitest.qa.config.ts` if a test already exists) so it can never come back.
Known faults it skips are listed, with a reason, in `packages/sim/qa/sweep.ts`; fix and delete them.

Browser tests: there are 77 files and they crawl in the cloud. Run the short set (`npm run test:smoke`,
5 files) only when your change touches what the player sees. The full set (`npm run test:e2e`), the
chaos bot and the first-hour run are for Eric's Mac before a friends wave: `bash tools/mac-playtest.sh`.

Add `?test=1` to the page address to expose the `window.__ci` test hook. Add tests for what you change.
GitHub Actions minutes have run out, so these checks are run locally; say in the PR which ones you ran
and the result. If you cannot run e2e, say so plainly.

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
- **A change to how something looks** attaches before and after pictures taken the same way on the
  same machine.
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
