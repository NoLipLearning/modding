import { speakerSlot, type SimEvent, type Vec3, type VoiceId } from '@ci/shared';
import { BACKUP_NAME, voiceOf, type Recording, type SpokenEvent } from '@ci/sim';
import { clipSoon, playClip } from '../audio/clips';
import { lineSeconds } from '../audio/speech';
import { VOICE_GAP } from '../audio/speechQueue';

/**
 * What people said on the call, heard again in the incident video. The recording has every line with its
 * time and length, so a line belongs to its moment of the footage: a pause, a freeze frame or a jump
 * stops it, and it is picked up again where the footage has got to.
 */
export type ReplayLine = {
  /** Footage time it sounds from and to. A radio line waits for a quiet moment, as it does on the call. */
  from: number;
  to: number;
  /** Somebody cut in, or it was over for the speaker: it stops at `to`, mid-word. */
  cut?: boolean;
  e: SpokenEvent;
  voice: VoiceId;
  slot?: string;
  radio: boolean;
};

/** The radio keeps out of talk at the scene, but not for longer than this (seconds): then it is old news. */
export const RADIO_WAIT = 8;
/** How loud people are while the narrator talks over the footage. */
export const UNDER_NARRATOR = 0.3;
/** Lines are fetched this far ahead (seconds of footage). */
const AHEAD = 8;
/** Not worth joining a line with less than this left (seconds). */
const TAIL = 0.3;

const isLine = (e: SimEvent): e is SpokenEvent =>
  e.type === 'cmd' || e.type === 'ask' || e.type === 'speak' || (e.type === 'radio' && !e.heard);

/** Who an event silences: a suspect tased, shot dead or knocked out, or a bystander killed. */
function silenced(e: SimEvent): { is: (l: ReplayLine) => boolean; forGood: boolean } | null {
  const suspect = (si?: number) => (l: ReplayLine) =>
    l.e.type === 'speak' && l.e.who === 'driver' && (l.e.si ?? 0) === (si ?? 0);
  if (e.type === 'tased') return { is: suspect(e.si), forGood: false };
  if (e.type === 'down') return { is: suspect(e.si), forGood: e.dead };
  if (e.type === 'shot' && e.hit?.kind === 'driver') return { is: suspect(e.hit.si ?? e.si), forGood: false };
  if (e.type === 'civilianHit' && e.dead)
    return { is: (l) => l.e.type === 'speak' && l.e.who === 'civilian' && l.e.civ === e.id, forGood: true };
  return null;
}

/** Every line of a recording with the footage time it is heard, one person at a time unless they talked over each other. */
export function replayLines(rec: Recording): ReplayLine[] {
  const who = rec.frames[0]?.driver.personality;
  const talk: ReplayLine[] = [];
  const radio: ReplayLine[] = [];
  const gone: ((l: ReplayLine) => boolean)[] = [];
  const stop = (list: ReplayLine[], t: number, is: (l: ReplayLine) => boolean = () => true) => {
    for (const l of list)
      if (l.to > t && is(l)) {
        l.to = t;
        l.cut = true;
      }
  };
  for (const e of rec.events) {
    if (e.type === 'cutOff') stop(e.radio ? radio : talk, e.t);
    const hush = silenced(e);
    if (hush) {
      stop(talk, e.t, hush.is);
      if (hush.forGood) gone.push(hush.is);
    }
    if (!isLine(e) || !e.text) continue;
    // Unit 14 has a voice of his own; a friend's officer sounds like any officer.
    const ai =
      e.type === 'speak' && voiceOf(e) === 'officer' && !!e.oi && rec.officers?.[e.oi] === BACKUP_NAME;
    const voice = ai ? 'civilian' : voiceOf(e);
    const slot = ai ? 'unit14' : voice === 'officer' ? undefined : speakerSlot(rec.incidentId, e, who);
    const l: ReplayLine = {
      from: e.t,
      to: e.t + (e.dur ?? lineSeconds(e.text)),
      e,
      voice,
      ...(slot ? { slot } : {}),
      radio: voice === 'dispatch',
    };
    if (gone.some((is) => is(l))) continue;
    if (l.radio) radio.push(l);
    else {
      if (!(e.type === 'speak' && e.over)) stop(talk, e.t);
      talk.push(l);
    }
  }
  const heard: ReplayLine[] = [];
  let free = 0;
  for (const l of radio) {
    const long = l.to - l.from;
    let at = Math.max(l.from, free);
    for (const o of talk) if (o.from < at + long && o.to > at) at = o.to + VOICE_GAP;
    if (at - l.from > RADIO_WAIT || long <= 0) continue;
    heard.push({ ...l, from: at, to: at + long });
    free = at + long + VOICE_GAP;
  }
  return [...talk.filter((l) => l.to - l.from > 0.05), ...heard].sort((a, b) => a.from - b.from);
}

export type ReplayVoices = {
  load(rec: Recording): void;
  /** When a line is heard (a radio line may wait), or undefined when it is not. */
  heardAt(e: SimEvent): number | undefined;
  /**
   * Call every frame. `on`: the footage is running with its sound. `steady`: at about normal speed, so a
   * line may start. `under`: the narrator is talking.
   */
  update(t: number, on: boolean, steady: boolean, under: boolean): void;
  stop(): void;
};

export function createReplayVoices(d: {
  /** Where the speaker is and how loud from there; no place for the one wearing the camera. */
  place(l: ReplayLine): { at?: Vec3; volume: number };
  /** Lines something else says (the player's own microphone), or that he wants silent. */
  skip(e: SimEvent): boolean;
  play?: typeof playClip;
  fetch?: typeof clipSoon;
}): ReplayVoices {
  const play = d.play ?? playClip;
  const fetch = d.fetch ?? clipSoon;
  let lines: ReplayLine[] = [];
  let at = new Map<SimEvent, number>();
  const on = new Map<ReplayLine, { stop(): void; level?(k: number): void }>();
  /** Lines already started at this pass of the footage: a clip that ended a touch early is not begun again. */
  let said = new Set<ReplayLine>();
  let last = -1;
  let quiet = false;
  const hush = () => {
    for (const s of on.values()) s.stop();
    on.clear();
    said = new Set();
  };
  return {
    load(rec) {
      hush();
      lines = replayLines(rec);
      at = new Map(lines.map((l) => [l.e, l.from]));
      last = -1;
    },
    heardAt: (e) => at.get(e),
    update(t, running, steady, under) {
      if (!running || t < last || t - last > 1) hush();
      last = t;
      if (under !== quiet) {
        quiet = under;
        for (const s of on.values()) s.level?.(under ? UNDER_NARRATOR : 1);
      }
      for (const l of lines) {
        if (l.from > t + AHEAD) break;
        if (l.to <= t || d.skip(l.e)) continue;
        if (l.from > t) {
          void fetch(l.e.text, l.voice, l.slot, l.e);
          continue;
        }
        if (!running || !steady || said.has(l) || l.to - t < TAIL) continue;
        // Whoever spoke before has had his time, even if the computer ran behind.
        for (const [o, s] of on)
          if (o.to <= t + 0.01 && o.radio === l.radio) {
            s.stop();
            on.delete(o);
          }
        const { at: place, volume } = d.place(l);
        const c = play(
          l.e.text,
          l.voice,
          volume,
          l.voice === 'officer' && !place ? undefined : 0,
          l.e.rate ?? 1,
          l.radio ? undefined : place,
          t - l.from,
          l.slot,
          undefined,
          l.e,
          (l.cut ? (l.e.dur ?? Infinity) : l.to - l.from) + VOICE_GAP,
        );
        // Not here yet: it is on its way, and joins the line where it has got to.
        if (!c) continue;
        if (under) c.level?.(UNDER_NARRATOR);
        said.add(l);
        on.set(l, c);
      }
      for (const [l, s] of on)
        if (t >= l.to + (l.cut ? 0 : VOICE_GAP)) {
          s.stop();
          on.delete(l);
        }
    },
    stop: hush,
  };
}
