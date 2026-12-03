# Critical Incident

A co-op police game seen entirely through a bodycam. Each call is based on a real, publicly
released bodycam incident with everyone anonymized. After each call you get a narrated
"critical incident video" rebuilt from what you actually did.

- Design: `docs/superpowers/specs/2026-11-25-bodycam-police-game-design.md`
- Current plan: `docs/superpowers/plans/2026-11-25-phase0-foundation.md`
- AI coders and helpers: read `AGENTS.md` first
- The first throwaway prototype (one HTML file): `prototype/`

## Run it

```bash
npm install
npm run dev
```

Then open the address it prints (usually http://localhost:5173). Chrome or Edge recommended.

## Check it

```bash
npm run lint && npm run typecheck && npm test
```

```bash
npm run test:e2e
```

The browser tests build the game, then play scripted calls in headless Chromium.
Add `?test=1` to the page address to expose the `window.__ci` test hook.

## Layout

```
packages/shared    data schemas (zod), event types, math helpers
packages/sim       all game rules: 30 Hz fixed tick, seeded randomness, driver AI, combat, review
packages/director  turns a recorded call into the incident-video plan (freezes, narration, speed)
packages/client    three.js rendering, bodycam look, input, audio, HUD, menus, incident video player
content/           levels and incident templates as JSON
tools/             build helpers (npm run build && npm run artifact → artifact/ for publishing)
```

Rule of thumb: game rules only ever change in `packages/sim`; the client just draws and sends input.
