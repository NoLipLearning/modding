# Mic mode (talk to suspects)

Hold the mic key (N, rebindable; on co-op calls N is the team radio, so mic mode waits for step 8), say an order, let go. Off by default (Settings > Mic mode).
Q, T and the wheel stay a full, equal way to play and are never changed by this.

Built so far (plan: steps 1-4 of the Dec 12 build plan):

- `mic/capture.ts`: raw sound while the key is held (AudioWorklet, 16 kHz mono, max 8 s, memory only).
- `mic/intent.ts`: exact phrases first (`voiceCommands.ts`), then close guesses for safe orders. Scary
  orders (arrest, cuff, search, drop, ground, knees, shots fired) are never picked by a guess alone.
  Miss ladder: "...what?", then a "Did you mean" menu (scroll, tap the mic key), then it plays the
  highlighted line by itself after 4 s. Backspace within 8 s of a verdict logs a "wrong" report in
  localStorage `ci.micReports` (local only).
- `mic/store.ts` + `audio/clips.ts playPcm`: your voice plays as the officer's line (bodycam-mic filter)
  and is kept in memory for the call; the replay (`video/player.ts`) plays it again. Replay choice:
  my voice / game voice / none (Settings). Cleared when the next call starts or by "Delete my voice".
- Settings: Test microphone (asks only after a click, level meter, plain-words problems), no-mic and
  blocked-mic messages in the HUD.

- Offline listener (Dec 17): `mic/offline.ts` + `mic/listenWorker.ts` run Moonshine Tiny (MIT, English,
  q8, about 28 MB) with transformers.js 4.3.2 in a worker. Both load from CDNs (jsdelivr, Hugging Face) on
  first use only, then from the browser cache; NOT an npm dependency on purpose (the npm package drags in
  a 550 MB native runtime for every install and Render build). Default listener; Settings > "Who listens"
  can pick the browser's speech service instead. Clips under 0.25 s or near-silent are never sent (small
  models invent words on silence). While it downloads, the HUD shows a percentage and borrows the browser
  service if there is one. If it fails to load, it falls back to the browser service; if neither exists the
  HUD says so. Measured in headless Chromium (cloud, wasm): ready 4 s, 4 s of speech heard in 0.3-0.4 s.

Not built yet (later steps): MP4 export with the voice and the Safari check, co-op sharing, 18 intents
and the per-archetype reply packs, the half-day spike numbers (needs real mics and people).

## Dialogue round (Dec 13)

- More things to say (all through the same hold-N key): name, whose car, where from, where going,
  been drinking, anything in the car, license, "are you lying", plus chat: insult, thanks, sorry, small
  talk (`packages/client/src/voiceCommands.ts`, chat in `packages/sim/src/dialogue/talk.ts`).
- Every type answers chat in its own words (`chatInsult/Thanks/Sorry/Small` in
  `content/dialogue/personalities.json`); common fallbacks by mood are in `common.json` under `chat`.
- 3 new types (`over`, `bored`, `theater`) and 10 hooks (`content/dialogue/hooks.json`): a hook is one
  personal obsession (cat, crypto, mom...) drawn for about 7 in 10 people on top of any type; it feeds
  small talk and the things they bring up on their own.
- Anti-repeat: a person never repeats a line from their own last 5 (`pickFresh`).
- Line bible check: `packages/sim/test/lineBible.test.ts` (no duplicates, vocabulary, all chat moments).
- Tests keep using the older six types (`vitest.setup.ts`) so seeds tuned earlier keep their person.
- NOT voiced yet. Do the humor check, then `npm run voices` and Eric's Mac command.
