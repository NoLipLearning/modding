import { actorFor, actorTake, voiceCast, lineKey, type Vec3, type VoiceId } from '@ci/shared';
import { record } from './ledger';
import { getVolumes, sfx } from './sfx';
import { occlusionAt } from './acoustics';
import {
  type Delivery,
  clipSoon,
  duckRadio,
  hasClip,
  playClip,
  playMumble,
  playPcm,
  stopClips,
} from './clips';
import { SpeechQueue, VOICE_GAP, type Channel, type Spoken } from './speechQueue';
import { mouths, OFFICER_MOUTH } from './mouthTrack';
import { loudness } from './voiceTone';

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
/** The browser speaks past the game's own mixer, so the main volume and how loud the line is go in here. */
function browserVolume(text: string, voice: Voice, vol: number): number {
  const v = getVolumes();
  return Math.max(0, Math.min(1, vol * v.voice * v.master * loudness(text, voice)));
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

/** Dispatch waits for this much quiet at the scene (seconds), so it does not start in the breath before a reply. */
export const RADIO_QUIET = 1;
/** How loud the radio stays while the officer talks over it. */
const DUCK = 0.35;

const queue = new SpeechQueue(
  {
    now: () => performance.now() / 1000,
    after: (s, fn) => void setTimeout(fn, s * 1000),
  },
  true,
);

/**
 * Queued speech shares one audible channel with scene dialogue. Dispatch and scene
 * jobs retain their labels so either can be cancelled independently. Resolves when the line STARTS playing, with what
 * captions need: `seconds` is the real length of a recorded clip; `ended` resolves when a
 * browser-voice utterance finishes. Both are null when unknown. Resolves null if the line was
 * replaced, went stale or was cleared. `urgent` lets a line cut in on the line that is playing.
 * `volume` (0-1) scales with the voice setting, e.g. to quieten a driver who is far away. `from` is where
 * the speaker stands: behind a wall or closed door the voice is quieter (and dull, for a recorded clip).
 * Dispatch keys the radio up as it starts and down as it ends. If people start talking over most of a line it is
 * said again at the next quiet moment, and `again` is told (for the caption).
 */
export function say(
  text: string,
  voice: Voice,
  urgent = false,
  volume = 1,
  from?: Vec3,
  slot?: string,
  again?: (s: Spoken) => void,
): Promise<Spoken | null> {
  const channel: Channel = voice === 'dispatch' ? 'radio' : 'voice';
  const clip = hasClip(text, voice, slot);
  const take = actorTake(slot, voice, lineKey(text));
  const loading = clip ? null : clipSoon(text, voice, slot);
  let stopNow: (() => void) | undefined;
  let cut = false;
  return queue.enqueue({
    channel,
    // The browser voice has one global queue: everything spoken that way shares a lane.
    lane: take || clip || !synth || !browserVoiceOn() ? undefined : 'tts',
    who: slot ?? voice,
    text,
    urgent,
    ...(channel === 'radio' ? { quiet: RADIO_QUIET, again: again ?? (() => undefined) } : {}),
    play: () => {
      stopAsides();
      cut = false;
      if (voice === 'officer') duckRadio(DUCK);
      const occ = from ? occlusionAt(`say:${voice}`, from.x, 1.5, from.z) : null;
      const vol = occ ? volume * occ.gain : volume;
      const c = playClip(text, voice, vol, occ ? occ.cutoff : undefined, 1, from, 0, slot);
      if (c) {
        stopNow = c.stop;
        if (channel === 'radio') sfx.radioBed(true);
        return { seconds: c.seconds, ended: null };
      }
      if (take || loading) {
        const seconds = (take ? voiceCast.seconds[take] : undefined) ?? lineSeconds(text);
        let cancelled = false;
        const began = performance.now();
        if (channel === 'radio') sfx.radioBed(true);
        stopNow = () => {
          cancelled = true;
        };
        void clipSoon(text, voice, slot)?.then((ok) => {
          const gone = (performance.now() - began) / 1000;
          if (!ok || cancelled || gone > seconds * LATE_JOIN) return;
          const late = playClip(text, voice, vol, occ?.cutoff, 1, from, gone, slot);
          if (late) stopNow = late.stop;
        });
        if (take && !voiceCast.seconds[take])
          record({
            kind: 'mumble',
            speaker: voice,
            text,
            key: lineKey(text),
            slot,
            actor: actorFor(slot),
            gain: 0,
          });
        return { seconds, ended: null };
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
        u.volume = browserVolume(text, voice, vol);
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
      cut = true;
      stopNow?.();
    },
    done: () => {
      if (channel === 'radio') sfx.radioBed(false, !cut);
      if (loading) stopNow?.();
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
/** Lines at the scene that go on sounding while somebody talks over them. */
const under = new Set<() => void>();

/** The next line at the scene is said over the one playing now, which carries on to its end. */
export function talkOver(): void {
  const c = onCue.voice;
  if (!c) return;
  under.add(c.stop);
  onCue.voice = null;
}

/**
 * A line the game has timed (the sim decides who has the floor and for how long, the same for every
 * player): it starts now and lasts `seconds`. Nothing here waits or drops. A line at the scene with
 * no clip is a murmur under its caption; only the radio falls back to the browser's voice.
 * Lines from outside the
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
  slot?: string,
  captionOnly = false,
  awaitingReply = false,
  mic?: { samples: Float32Array; rate: number },
  how?: Delivery,
): Spoken {
  const channel: Channel = voice === 'dispatch' ? 'radio' : 'voice';
  queue.reserve(seconds + (awaitingReply ? 1.65 : VOICE_GAP));
  onCue[channel === 'voice' ? 'radio' : 'voice']?.stop();
  stopAsides();
  const id = ++cueId;
  // One voice at a time: the game has given this line the floor, so whatever is still sounding
  // on the channel (a clip that ran longer than the game allowed for it) stops instead of
  // playing on underneath and turning both lines into mush.
  onCue[channel]?.stop();

  const occ = from ? occlusionAt(`say:${voice}`, from.x, 1.5, from.z) : null;
  const vol = occ ? volume * occ.gain : volume;
  if (voice === 'officer') duckRadio(DUCK);
  let stop: () => void = () => undefined;
  const c =
    (mic && playPcm(mic.samples, mic.rate, vol, text)) ||
    // A man saying a line recorded by a woman is played lower and so slower: he may run into the breath after
    // the line, and no further, so his last word is never cut off.
    playClip(
      text,
      voice,
      vol,
      occ ? occ.cutoff : undefined,
      rate,
      from,
      0,
      slot,
      undefined,
      how,
      seconds + VOICE_GAP,
    );
  if (c) stop = c.stop;
  else if (channel === 'voice' || actorFor(slot)) {
    // No recording yet: the caption carries the words and a murmur stands in for the voice. The
    // browser's own voice says one thing at a time and would push the lines after it back.
    const m =
      actorFor(slot) || captionOnly ? null : playMumble(voice, seconds, vol, from, text, !!occ?.cutoff);
    const take = actorTake(slot, voice, lineKey(text));
    if ((take && !voiceCast.seconds[take]) || (!take && captionOnly && !clipSoon(text, voice, slot, how)))
      record({
        kind: 'mumble',
        speaker: voice,
        text,
        key: lineKey(text),
        slot,
        actor: actorFor(slot),
        gain: 0,
      });
    if (m) stop = m.stop;
    const mouth = slot ?? (voice === 'officer' ? OFFICER_MOUTH : undefined);
    if (mouth) {
      const quiet = stop;
      const still = mouths.mime(mouth, text, seconds, () => performance.now() / 1000);
      stop = () => {
        quiet();
        still();
      };
    }
    // The clip may be on disk and just not downloaded yet (thousands load in the background):
    // fetch it now and, if it lands while the line still has a while to run, swap the murmur for
    // the real voice, joining the line where it has got to.
    const began = performance.now() / 1000;
    void clipSoon(text, voice, slot, how)?.then((ok) => {
      const gone = performance.now() / 1000 - began;
      if (!ok || onCue[channel]?.id !== id || gone > seconds * LATE_JOIN) return;
      const late = playClip(
        text,
        voice,
        vol,
        occ ? occ.cutoff : undefined,
        rate,
        from,
        gone,
        slot,
        undefined,
        how,
        seconds + VOICE_GAP,
      );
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
      u.volume = browserVolume(text, voice, vol);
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
  setTimeout(
    () => {
      if (!over) {
        stop();
        done();
      }
    },
    Math.max(seconds, c?.seconds ?? 0) * 1000,
  );
  return { seconds, ended: null };
}

// Live microphone commands share the same channel, including their stop callback.
export function sayMic(text: string, mic: { samples: Float32Array; rate: number }): Spoken {
  return sayOnCue(
    text,
    'officer',
    mic.samples.length / mic.rate,
    1,
    undefined,
    1,
    undefined,
    false,
    false,
    mic,
  );
}

/** The short reaction each voice is in the middle of, if any. */
const asides: Partial<Record<Voice, () => void>> = {};

function stopAsides() {
  for (const v of Object.keys(asides) as Voice[]) {
    asides[v]?.();
    delete asides[v];
  }
}

/**
 * A word in a quiet gap ("Uh huh.", "Okay."). It holds no channel, ducks
 * nothing and delays nothing. Only a recorded clip is played: the browser's own voice says one
 * thing at a time, so using it here would push the real lines back.
 */
export function sayAside(text: string, voice: Voice, volume = 1, from?: Vec3, slot?: string): boolean {
  if (queue.busy() || onCue.voice || onCue.radio) return false;
  stopAsides();
  const occ = from ? occlusionAt(`say:${voice}`, from.x, 1.5, from.z) : null;
  const c = playClip(
    text,
    voice,
    occ ? volume * occ.gain : volume,
    occ ? occ.cutoff : undefined,
    1,
    from,
    0,
    slot,
  );
  if (!c) {
    if (!actorFor(slot)) return false;
    const ready = clipSoon(text, voice, slot);
    if (!ready) return false;
    const began = performance.now();
    let cancelled = false;
    asides[voice] = () => {
      cancelled = true;
    };
    void ready.then((ok) => {
      if (!ok || cancelled || performance.now() - began > 180) return;
      const late = playClip(text, voice, occ ? volume * occ.gain : volume, occ?.cutoff, 1, from, 0, slot);
      if (late) asides[voice] = late.stop;
    });
    return true;
  }
  asides[voice] = c.stop;
  return true;
}

/** Stops the timed line being said on a channel mid-word (someone cut in). */
export function cutSpeech(channel: Channel): void {
  if (channel === 'voice') {
    for (const stop of under) stop();
    under.clear();
  } else queue.cut('radio');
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
  stopAsides();
  duckRadio(1);
  try {
    synth?.cancel();
  } catch {
    /* ignore */
  }
}

/** True while someone at the scene is in the middle of a spoken line (the game-timed ones). */
export function sceneIsTalking(): boolean {
  return !!(onCue.voice || onCue.radio || queue.busy());
}
