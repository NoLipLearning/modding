import {
  conversationTopic,
  quickLines,
  lineText,
  backAnswers,
  sceneAhead,
  voiceOf,
  type World,
} from '@ci/sim';
import { speakerSlot, suspectSlot } from '@ci/shared';
import { clipSoon } from './clips';

// Refresh the handful of likely responses when the topic changes. A queued reply always goes first.
export function createVoiceWarmer() {
  let last: World | undefined,
    next = 0,
    count = -1;
  return (w: World) => {
    if (w === last && w.t < next && next - w.t < 0.6 && count === w.floor.waiting.length) return;
    count = w.floor.waiting.length;
    last = w;
    next = w.t + 0.22;
    const id = w.incident.id,
      who = w.driver.personality?.id;
    for (const { e } of w.floor.waiting.slice(0, 4))
      void clipSoon(e.text, voiceOf(e), speakerSlot(id, e, who));
    // A scripted scene (the Real Calls) knows what it says next, nearest first.
    for (const e of sceneAhead(w)) void clipSoon(e.text, voiceOf(e), speakerSlot(id, e, who), e);
    if (
      w.opts.patrol ||
      w.mission.ended ||
      Math.hypot(w.officer.pos.x - w.driver.pos.x, w.officer.pos.z - w.driver.pos.z) > 14
    )
      return;
    const slot = suspectSlot(id, 0, who);
    const t = conversationTopic(w);
    if (t) {
      for (const text of [t.open, t.detail, t.listen, t.close, t.help, t.heard])
        void clipSoon(text, 'driver', slot);
      for (const text of [t.question, t.afterDetail, t.afterListen]) void clipSoon(text, 'officer');
    }
    for (const a of backAnswers(w)) if (a.reply) void clipSoon(a.reply, 'driver', slot);
    for (const action of quickLines(w)) {
      const text = lineText(w, action);
      if (text) void clipSoon(text, 'officer');
    }
  };
}
