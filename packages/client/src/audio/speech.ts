import type { Vec3, VoiceId } from '@ci/shared';
import { getVolumes } from './sfx';
import { occlusionAt } from './acoustics';
import { duckRadio, hasClip, playClip, stopClips } from './clips';
import { SpeechQueue, type Channel, type Spoken } from './speechQueue';

export type Voice = VoiceId;
export type { Spoken };
const VOICE: Record<Voice, { i: number; rate: number; pitch: number }> = {
  dispatch: { i: 0, rate: 1.12, pitch: 1.05 },
  officer: { i: 1, rate: 1.18, pitch: 0.85 },
  driver: { i: 2, rate: 1.08, pitch: 0.75 },
  civilian: { i: 4, rate: 1.14, pitch: 1.2 },
  narrator: { i: 3, rate: 0.98, pitch: 0.92 },
  medic: { i: 5, rate: 1.1, pitch: 0.95 },
};

let voices: SpeechSynthesisVoice[] = [];
const synth: SpeechSynthesis | null = typeof speechSynthesis === 'undefined' ? null : speechSynthesis;
const loadVoices = () => {
  if (synth) voices = synth.getVoices().filter((v) => /^en/i.test(v.lang));
};
if (synth) {
  loadVoices();
  synth.addEventListener?.('voiceschanged', loadVoices);
}

/** How loud the radio stays while the officer talks over it. */
const DUCK = 0.35;

const queue = new SpeechQueue({
  now: () => performance.now() / 1000,
  after: (s, fn) => void setTimeout(fn, s * 1000),
});

/**
 * Queued speech, never awaited for timing (some browsers never report that speech finished). The
 * dispatch radio is one channel, the people at the scene another, and the two may overlap, the
 * radio ducking while the officer speaks. Resolves when the line STARTS playing, with what
 * captions need: `seconds` is the real length of a recorded clip; `ended` resolves when a
 * browser-voice utterance finishes. Both are null when unknown. Resolves null if the line was
 * replaced, went stale or was cleared. `urgent` lets a line cut in on the line that is playing.
 * `volume` (0-1) scales with the voice setting, e.g. to quieten a driver who is far away. `from` is where
 * the speaker stands: behind a wall or closed door the voice is quieter (and dull, for a recorded clip).
 */
export function say(
  text: string,
  voice: Voice,
  urgent = false,
  volume = 1,
  from?: Vec3,
): Promise<Spoken | null> {
  const channel: Channel = voice === 'dispatch' ? 'radio' : 'voice';
  const clip = hasClip(text, voice);
  let stopNow: (() => void) | undefined;
  return queue.enqueue({
    channel,
    // The browser voice has one global queue: everything spoken that way shares a lane.
    lane: clip || !synth ? undefined : 'tts',
    who: voice,
    text,
    urgent,
    play: () => {
      if (voice === 'officer') duckRadio(DUCK);
      const occ = from ? occlusionAt(`say:${voice}`, from.x, 1.5, from.z) : null;
      const vol = occ ? volume * occ.gain : volume;
      const c = playClip(text, voice, vol, occ ? occ.cutoff : undefined);
      if (c) {
        stopNow = c.stop;
        return { seconds: c.seconds, ended: null };
      }
      if (!synth) return { seconds: null, ended: null };
      try {
        const u = new SpeechSynthesisUtterance(text);
        const v = VOICE[voice];
        const pick = voices.length ? voices[v.i % voices.length] : undefined;
        if (pick) u.voice = pick;
        u.rate = v.rate;
        u.pitch = v.pitch;
        u.volume = Math.max(0, Math.min(1, vol * getVolumes().voice));
        const ended = new Promise<void>((resolve) => {
          u.onend = () => resolve();
          u.onerror = () => resolve();
        });
        stopNow = () => synth.cancel();
        synth.speak(u);
        return { seconds: null, ended };
      } catch {
        /* speech unavailable: captions still show */
        return { seconds: null, ended: null };
      }
    },
    stop: () => stopNow?.(),
    done: () => {
      if (voice === 'officer') duckRadio(1);
    },
  });
}

/** Cuts off the dispatch radio line playing and any waiting behind it; the people at the scene carry on. */
export function skipRadio(): void {
  queue.clear('radio');
  duckRadio(1);
}

export function stopSpeech(): void {
  queue.clear();
  stopClips();
  duckRadio(1);
  try {
    synth?.cancel();
  } catch {
    /* ignore */
  }
}
