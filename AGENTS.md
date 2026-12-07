# AGENTS.md: guide for every AI coder on this repo

This file is for any AI coding tool (Claude, ChatGPT Codex, Google Jules/Gemini, Copilot, Grok, and others)
and any human helper. Read it fully before changing anything. The owner, Eric, is not a programmer, so
explain your work in plain words in the pull request.

## The game

**Critical Incident** is a co-op police game seen through a bodycam, played in the browser. You work
shifts for the **Paid Leave PD** (a satirical department; it replaced the old "Harlow County PD"). Each
call plays out, then you get a narrated "critical incident video" rebuilt from what you actually did.

Vision: kinda realistic but funny, easy to learn, and above all **replayable**. The finish line: a new
friend plays 3 shifts without help, laughs every shift, and wants to play again tomorrow.

## The official plan (work in this order)

1. The first 15 minutes, polished. (Done.)
2. NPC moods (calm, nervous, drunk, hostile) and consequences **inside** a call.
3. Reasons to come back: rank, Daily score, a Paid Leave PD case board of story calls that unlock by rank.
4. Content: both breadth and depth, including a call generator that assembles truly different scenarios.
5. Friends beta (bug button, quit stats), then ship as a desktop app with our own officer voice.

Each stage ends with Eric scoring it 1 to 10; below 7 gets fixed first.

**Feature freeze (Eric, Dec 7 2026):** no new features. Only finish, fix and polish what exists, until
the friends finish line above is met. If an idea is new, write it down as a note; don't build it.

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

Before you open a pull request, all of these must pass:

```bash
npm run lint
npm run typecheck
npm test             # unit tests (vitest)
npm run test:e2e     # browser tests (Playwright, builds the game first)
```

Keep testing quick: lint, typecheck and unit tests on every change. Long browser runs (e2e, chaos,
first hour) are slow in the cloud; run them on Eric's Mac with `bash tools/mac-playtest.sh`.

Add `?test=1` to the page address to expose the `window.__ci` test hook. Add tests for what you change.
GitHub Actions minutes have run out, so these checks are run locally; say in the PR which ones you ran
and the result. If you cannot run e2e, say so plainly.

## How to contribute

- The game branch is **`claude/practical-edison-bwcrqu`**. `main` is out of date; ignore it.
- Start a **new branch from the game branch** for each task, named after your tool and task,
  for example `codex/fix-taser-sound` or `jules/add-bar-call`.
- **One task per branch and per pull request.** Keep it small and focused.
- Open a pull request **into `claude/practical-edison-bwcrqu`**. Never push to it directly, never
  force-push, never merge your own PR. A Claude thread reviews and tests it, and Eric decides.
- **Never commit secrets** (API keys, tokens, .env files, passwords).
- Don't add large binary files or new paid services without asking.
- Don't change these rules or delete other people's work to make your change fit.
- In the PR description: what you changed, why, how you tested it, and anything unfinished.

## Plan check (every PR)

If the task came with a plan, copy every plan item into the PR as a checklist and tick each one only
when it is really in the code. Say plainly which items were left out and why. AI coders sometimes
drop part of a feature silently; this step catches it.

## Hard-won lessons

- Browser tests can reuse a leftover preview or co-op server and test old code. Kill leftovers first
  (`pkill -f vite; pkill -f "@ci/server"`).
- The cloud browser runs about 8x slower and can run out of memory on long sessions. Use the Mac.
- Voices are made on Eric's Mac (`npm run voices`); don't try to generate them in the cloud.
- Give the coder a working example to copy (an existing call, car or NPC) when asking for a new one.
- Keep plans short (5 steps or fewer per PR). Big plans sprawl and burn usage.
- Use few AI agents and run them one at a time; each one spends the same usage pool.
