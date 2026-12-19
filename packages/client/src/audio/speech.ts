import { lineKey, type Vec3, type VoiceId } from '@ci/shared';
import { record } from './ledger';
import { getVolumes, sfx } from './sfx';
import { occlusionAt } from './acoustics';
import { clipSoon, duckRadio, hasClip, playClip, playMumble, stopClips } from './clips';
import { SpeechQueue, VOICE_GAP, type Channel, type Spoken } from './speechQueue';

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

/**
 * No robot voice (plan W8): a line with no recorded clip plays as a burst of radio static under its
 * caption, never the browser's own voice. The browser voice stays behind a developer setting.
 */
const BROWSER_VOICE_KEY = 'ci-browser-voice';
export function browserVoiceOn(): boolean {
  try {
    return localStorage.getItem(BROWSER_VOICE_KEY) === '1';
  } catch {
    return false;
  }
}
export function setBrowserVoice(on: boolean): void {
  try {
    if (on) localStorage.setItem(BROWSER_VOICE_KEY, '1');
    else localStorage.removeItem(BROWSER_VOICE_KEY);
  } catch {
    /* private window: stays off */
  }
}
/** About how long a line takes to say (seconds), for the caption and the static. */
export const lineSeconds = (text: string): number => 0.6 + text.split(/\s+/).length / 2.6;
/** The static stand-in for a line with no clip; returns its length. */
function staticFor(text: string): number {
  const sec = lineSeconds(text);
  sfx.radio(Math.min(1.2, sec));
  return sec;
}

/** How loud the radio stays while the officer talks over it. */
const DUCK = 0.35;
/** A reaction sits under the line it reacts to. */
const ASIDE_VOLUME = 0.7;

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
  actor?: string,
): Promise<Spoken | null> {
  const channel: Channel = voice === 'dispatch' ? 'radio' : 'voice';
  const clip = hasClip(text, voice, actor);
  const requested = clip ? null : clipSoon(text, voice, actor);
  let cancelled = false;
  let stopNow: (() => void) | undefined;
  return queue.enqueue({
    channel,
    // The browser voice has one global queue: everything spoken that way shares a lane.
    lane: clip || !synth || !browserVoiceOn() ? undefined : 'tts',
    who: voice,
    text,
    urgent,
    play: () => {
      if (voice === 'officer') duckRadio(DUCK);
      const occ = from ? occlusionAt(`say:${voice}`, from.x, 1.5, from.z) : null;
      const vol = occ ? volume * occ.gain : volume;
      const c = playClip(text, voice, vol, occ ? occ.cutoff : undefined, 1, from, 0, actor);
      if (c) {
        stopNow = c.stop;
        return { seconds: c.seconds, ended: null };
      }
      if (requested) {
        const ended = Promise.race([
          requested,
          new Promise<false>((r) => setTimeout(() => r(false), 1200)),
        ]).then((ok) => {
          if (cancelled) return;
          const late = ok ? playClip(text, voice, vol, occ?.cutoff, 1, from, 0, actor) : null;
          if (late) stopNow = late.stop;
          else
            record({
              kind: 'mumble',
              speaker: voice,
              text,
              key: lineKey(text),
              bus: channel === 'radio' ? 'radio' : 'sfx',
            });
          return new Promise<void>((r) => setTimeout(r, 1000 * (late?.seconds ?? staticFor(text))));
        });
        return { seconds: null, ended };
      }
      if (!synth || !browserVoiceOn()) {
        // Radio static stands in for the missing clip: a fallback, as far as the ledger is concerned.
        record({
          kind: 'mumble',
          speaker: voice,
          text,
          key: lineKey(text),
          bus: channel === 'radio' ? 'radio' : 'sfx',
        });
        return { seconds: staticFor(text), ended: null };
      }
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
        record({ kind: 'browserVoice', speaker: voice, text, key: lineKey(text), at: from, gain: u.volume });
        synth.speak(u);
        return { seconds: null, ended };
      } catch {
        /* speech unavailable: captions still show */
        return { seconds: null, ended: null };
      }
    },
    stop: () => {
      cancelled = true;
      stopNow?.();
    },
    done: () => {
      cancelled = true;
      if (voice === 'officer') duckRadio(1);
    },
  });
}

/** A clip that arrives later than this share of its line is left out: the murmur carries on. */
export const LATE_JOIN = 0.5;

/** The line the game timed that is being said on each channel, so it can be cut off. */
const onCue: Record<Channel, { stop: () => void; done: () => void; id: number } | null> = {
  radio: null,
  voice: null,
};
let cueId = 0;

/**
 * A line the game has timed (the sim decides who has the floor and for how long, the same for every
 * player): it starts now and lasts `seconds`. Nothing here waits or drops. A line at the scene with
 * no clip is a murmur under its caption; only the radio falls back to the browser's voice.
 * Lines lines from outside the
 * sim that use the queue (the tutorial, the video's narrator) wait behind it.
 */
export function sayOnCue(
  text: string,
  voice: Voice,
  seconds: number,
  volume = 1,
  from?: Vec3,
  /** How fast the sim says the line is delivered (1 = as recorded). */
  rate = 1,
  actor?: string,
): Spoken {
  const channel: Channel = voice === 'dispatch' ? 'radio' : 'voice';
  queue.hold(channel, seconds + VOICE_GAP);
  const id = ++cueId;
  // One voice at a time: the game has given this line the floor, so whatever is still sounding
  // on the channel (a clip that ran longer than the game allowed for it) fades out instead of
  // playing on underneath and turning both lines into mush.
  onCue[channel]?.stop();
  // Nobody talks over their own aside.
  asides[voice]?.();
  delete asides[voice];
  const occ = from ? occlusionAt(`say:${voice}`, from.x, 1.5, from.z) : null;
  const vol = occ ? volume * occ.gain : volume;
  if (voice === 'officer') duckRadio(DUCK);
  let stop: () => void = () => undefined;
  const c = playClip(text, voice, vol, occ ? occ.cutoff : undefined, rate, from, 0, actor);
  if (c) stop = c.stop;
  else if (channel === 'voice' || clipSoon(text, voice, actor)) {
    // No recording yet: the caption carries the words and a murmur stands in for the voice. The
    // browser's own voice says one thing at a time and would push the lines after it back.
    const m = playMumble(voice, seconds, vol, from, text, !!occ?.cutoff);
    if (m) stop = m.stop;
    // The clip may be on disk and just not downloaded yet (the cache loads on demand):
    // fetch it now and, if it lands while the line still has a while to run, swap the murmur for
    // the real voice, joining the line where it has got to.
    const began = performance.now() / 1000;
    void clipSoon(text, voice, actor)?.then((ok) => {
      const gone = performance.now() / 1000 - began;
      if (!ok || onCue[channel]?.id !== id || gone > seconds * LATE_JOIN) return;
      const late = playClip(text, voice, vol, occ ? occ.cutoff : undefined, rate, from, gone, actor);
      if (!late) return;
      m?.stop();
      stop = late.stop;
    });
  } else if (!synth || !browserVoiceOn()) {
    record({ kind: 'mumble', speaker: voice, text, key: lineKey(text), bus: 'radio', seconds });
    staticFor(text);
  } else {
    try {
      const u = new SpeechSynthesisUtterance(text);
      const v = VOICE[voice];
      const pick = voices.length ? voices[v.i % voices.length] : undefined;
      if (pick) u.voice = pick;
      u.rate = v.rate;
      u.pitch = v.pitch;
      u.volume = Math.max(0, Math.min(1, vol * getVolumes().voice));
      stop = () => synth.cancel();
      // The browser says one thing at a time, so a line that runs long just pushes the next one back.
      record({
        kind: 'browserVoice',
        speaker: voice,
        text,
        key: lineKey(text),
        at: from,
        gain: u.volume,
        seconds,
      });
      synth.speak(u);
    } catch {
      /* speech unavailable: captions still show */
    }
  }
  let over = false;
  const done = () => {
    if (over) return;
    over = true;
    if (onCue[channel]?.id === id) onCue[channel] = null;
    if (voice === 'officer') duckRadio(1);
  };
  onCue[channel] = {
    id,
    done,
    stop: () => {
      stop();
      done();
    },
  };
  setTimeout(done, seconds * 1000);
  return { seconds, ended: null };
}

/** The short reaction each voice is in the middle of, if any. */
const asides: Partial<Record<Voice, () => void>> = {};

/**
 * A word dropped in under someone else's line ("Uh huh.", "Okay."). It holds no channel, ducks
 * nothing and delays nothing. Only a recorded clip is played: the browser's own voice says one
 * thing at a time, so using it here would push the real lines back.
 */
export function sayAside(text: string, voice: Voice, volume = 1, from?: Vec3, actor?: string): boolean {
  asides[voice]?.();
  const occ = from ? occlusionAt(`say:${voice}`, from.x, 1.5, from.z) : null;
  const c = playClip(
    text,
    voice,
    (occ ? volume * occ.gain : volume) * ASIDE_VOLUME,
    occ ? occ.cutoff : undefined,
    1,
    from,
    0,
    actor,
  );
  if (!c) return false;
  asides[voice] = c.stop;
  return true;
}

/** Stops the timed line being said on a channel mid-word (someone cut in). */
export function cutSpeech(channel: Channel): void {
  onCue[channel]?.stop();
}

/** Cuts off the dispatch radio line playing and any waiting behind it; the people at the scene carry on. */
export function skipRadio(): void {
  queue.clear('radio');
  cutSpeech('radio');
  duckRadio(1);
}

export function stopSpeech(): void {
  queue.clear();
  cutSpeech('radio');
  cutSpeech('voice');
  stopClips();
  for (const v of Object.keys(asides) as Voice[]) delete asides[v];
  duckRadio(1);
  try {
    synth?.cancel();
  } catch {
    /* ignore */
  }
}

/** True while someone at the scene is in the middle of a spoken line: a game-timed one or one from the speech queue. */
export function sceneIsTalking(): boolean {
  return onCue.voice !== null || queue.busy('voice');
}
