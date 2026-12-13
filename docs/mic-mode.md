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

Not built yet (later steps): offline listener (today it uses the browser's speech service, Chrome/Edge
only, audio goes to Google), MP4 export with the voice and the Safari check, co-op sharing, 18 intents
and the per-archetype reply packs, the half-day spike numbers (needs real mics and people).
