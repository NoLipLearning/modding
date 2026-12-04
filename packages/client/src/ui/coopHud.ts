import type { Coop } from '../net/coop';
import { MUTE_KEY, RADIO_KEY, type Voice } from '../net/voice';

/** The co-op status line: room, players, ping and the state of your microphone. */
export function coopHudText(coop: Coop, voice: Voice): string {
  const mic =
    voice.micState === 'on'
      ? voice.selfMuted
        ? `mic muted (${MUTE_KEY.slice(3)})`
        : `hold ${RADIO_KEY.slice(3)} for radio`
      : voice.micState === 'asking'
        ? 'allow the microphone to talk'
        : 'no microphone';
  const ping = Math.round(coop.pingMs);
  const trouble = voice.trouble();
  if (trouble && !voice.talking) return `Room ${coop.code} · ${ping} ms · ${trouble}`;
  return `Room ${coop.code} · ${coop.names.join(', ')} · ${ping} ms · ${voice.talking ? 'ON THE RADIO' : mic}`;
}
