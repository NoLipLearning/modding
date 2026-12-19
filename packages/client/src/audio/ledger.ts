import type { Vec3 } from '@ci/shared';

/**
 * The sound ledger: one structured line for every sound the game plays, so a test
 * or Claude can tell which lines had a real voice and which fell back to the murmur, how loud, and
 * from which side, without hearing anything. Cheap: a fixed-size ring of plain objects, no work
 * unless something plays.
 */
export type SoundKind = 'clip' | 'mumble' | 'browserVoice' | 'sample' | 'synth' | 'sting' | 'event';

export type LedgerEntry = {
  /** Seconds of game time when it started (null outside a call). */
  game: number | null;
  /** performance.now() / 1000 when it started. */
  wall: number;
  kind: SoundKind;
  /** The voice for speech (officer, driver, dispatch...), else the sound's name. */
  speaker: string;
  /** For speech: the words and the clip key; else the sound's name. */
  text?: string;
  key?: string;
  slot?: string;
  actor?: string;
  bus?: 'sfx' | 'dry' | 'radio' | 'music' | 'ambience';
  /** The gain the sound was started at (before the master volume). */
  gain?: number;
  /** Where it was placed in the world, if it was. */
  at?: { x: number; y: number; z: number };
  /** Where it sits for the listener: degrees clockwise from straight ahead (90 = right, 180 = behind). */
  bearing?: number;
  side?: 'ahead' | 'left' | 'right' | 'behind';
  distance?: number;
  /** Heard through a wall or door (low-passed). */
  muffled?: boolean;
  /** Seconds it lasts, when known. */
  seconds?: number;
};

const MAX = 2000;
const ring: LedgerEntry[] = [];
let ear: Vec3 = { x: 0, y: 1.6, z: 0 };
let fwd: Vec3 = { x: 0, y: 0, z: -1 };
let clock: () => number | null = () => null;

/** Where the ears are and which way they face (called with the audio listener). */
export function ledgerListener(pos: Vec3, forward: Vec3): void {
  ear = pos;
  fwd = forward;
}

/** What "game time" means for new entries (set by the app to the world's clock). */
export function ledgerClock(fn: () => number | null): void {
  clock = fn;
}

/** Left/right/behind of a point from the listener, from the ear's position and facing. */
export function bearingOf(
  at: Vec3,
  from: Vec3 = ear,
  facing: Vec3 = fwd,
): { bearing: number; side: LedgerEntry['side']; distance: number } {
  const dx = at.x - from.x;
  const dz = at.z - from.z;
  const distance = Math.hypot(dx, dz);
  // Angle of the point minus angle of the facing, in the ground plane; clockwise seen from above.
  const a = Math.atan2(dx, -dz) - Math.atan2(facing.x, -facing.z);
  let deg = Math.round(((a * 180) / Math.PI + 720) % 360);
  if (deg === 360) deg = 0;
  const side = deg <= 45 || deg >= 315 ? 'ahead' : deg < 135 ? 'right' : deg <= 225 ? 'behind' : 'left';
  return { bearing: deg, side, distance: Math.round(distance * 10) / 10 };
}

/** Adds one line to the ledger. Returns the entry so the caller can fill in a length later. */
export function record(e: Omit<LedgerEntry, 'game' | 'wall'>): LedgerEntry {
  const entry: LedgerEntry = { game: safeClock(), wall: performance.now() / 1000, ...e };
  if (e.at) {
    entry.at = { x: round(e.at.x), y: round(e.at.y), z: round(e.at.z) };
    Object.assign(entry, bearingOf(e.at));
  }
  if (entry.gain !== undefined) entry.gain = Math.round(entry.gain * 1000) / 1000;
  ring.push(entry);
  if (ring.length > MAX) ring.splice(0, ring.length - MAX);
  return entry;
}

const round = (n: number) => Math.round(n * 100) / 100;
function safeClock(): number | null {
  try {
    const t = clock();
    return t === null ? null : Math.round(t * 100) / 100;
  } catch {
    return null;
  }
}

/** The old string form of an entry (`clip:officer/key`, `mumble:driver`, `shot`), for older tests. */
export function asString(e: LedgerEntry): string {
  if (e.kind === 'clip') return `clip:${e.speaker}/${e.key}`;
  if (e.kind === 'mumble') return `mumble:${e.speaker}`;
  if (e.kind === 'browserVoice') return `tts:${e.speaker}`;
  if (e.kind === 'sting') return `sting:${e.speaker}`;
  return e.speaker;
}

let callStart = -Infinity;
/** Marks the start of a call: `summary()` with no argument counts from here. */
export function markCall(): void {
  callStart = performance.now() / 1000;
}

export const ledger = (): LedgerEntry[] => ring.slice();
export const clearLedger = (): void => void (ring.length = 0);

export type VoiceSummary = {
  /** Per speaker: lines with a real clip and lines that fell back (murmur or browser voice). */
  speakers: Record<string, { real: number; fallback: number }>;
  real: number;
  fallback: number;
  /** Every fallback line, oldest first, so the missing clip can be found. */
  fallbacks: { speaker: string; text: string; kind: SoundKind }[];
};

/** Real clips against fallbacks, per speaker, since `since` (wall seconds; default: this call's start). */
export function summary(since = callStart): VoiceSummary {
  const out: VoiceSummary = { speakers: {}, real: 0, fallback: 0, fallbacks: [] };
  for (const e of ring) {
    if (e.wall < since) continue;
    const speech = e.kind === 'clip' || e.kind === 'mumble' || e.kind === 'browserVoice';
    if (!speech) continue;
    const s = (out.speakers[e.speaker] ??= { real: 0, fallback: 0 });
    if (e.kind === 'clip') {
      s.real++;
      out.real++;
    } else {
      s.fallback++;
      out.fallback++;
      out.fallbacks.push({ speaker: e.speaker, text: e.text ?? '', kind: e.kind });
    }
  }
  return out;
}

/** The developer menu's line: "Voices this call: 41 real, 3 murmur" and the murmured lines. */
export function voicesLine(): string {
  const s = summary();
  if (!s.real && !s.fallback) return 'Voices this call: nothing said yet.';
  const head = `Voices this call: ${s.real} real, ${s.fallback} murmur.`;
  if (!s.fallback) return head;
  const list = s.fallbacks.slice(-8).map((f) => `${f.speaker}: "${f.text}"`);
  return `${head} No clip for: ${list.join('; ')}${s.fallbacks.length > 8 ? ' (and more)' : ''}. Tell Claude.`;
}
