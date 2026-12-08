# QoL notes from the Dec 8 debug pass

Ideas only. Per AGENTS.md these wait until Eric asks for them; nothing here is built.

1. **Bodycam date is always 2026-11-25.** `packages/director/src/narration.ts` hardcodes the date in the
   timestamp, while the daily shift uses the real date. A fix would store the date with the recording so
   co-op replays stay identical.
2. **Black frame on the way into the ride-along / drive.** The first-hour bot caught one fully black
   screenshot between the menu and the car. A short fade would hide it.
3. **Two calls can run past 8 minutes.** The chaos bot found barricaded-man (seed 543298866) and
   case-hoa-standoff (seed 823999132) still going after 8 minutes of random play. A real player probably
   leaves sooner, but a gentle "wrap it up" nudge from dispatch would stop a stuck call dragging on.
   Re-run with `npm run chaos -- --only barricaded-man --seed 543298866 --runs 1`.
4. **Menus and HUD read well.** No small or faint text problems seen in the screenshots.
