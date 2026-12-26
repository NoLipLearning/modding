import type { SimEvent } from '@ci/shared';
import type { Recording } from '@ci/sim';

export type MarkerKind = 'command' | 'reveal' | 'shot' | 'force' | 'aid' | 'camOff';
export type Marker = { t: number; kind: MarkerKind; label: string };
export type Chapter = { name: string; t: number };

const ESCALATION = new Set<SimEvent['type']>([
  'reach',
  'reveal',
  'shot',
  'taser',
  'beanbag',
  'flee',
  'stab',
  'aggression',
  'takedown',
]);
const RESOLUTION = new Set<SimEvent['type']>([
  'cuffed',
  'secured',
  'aid',
  'down',
  'escaped',
  'officerDown',
  'end',
]);

function marker(e: SimEvent): Marker | null {
  switch (e.type) {
    case 'cmd':
      return e.group === 'radio' ? null : { t: e.t, kind: 'command', label: `Command: ${e.text}` };
    case 'caught':
      return { t: e.t, kind: 'command', label: `Caught lying: ${e.label.toLowerCase()}` };
    case 'revived':
      return { t: e.t, kind: 'aid', label: 'Narcan: he comes to' };
    case 'reach':
      return { t: e.t, kind: 'reveal', label: 'Reaches' };
    case 'reveal':
      return { t: e.t, kind: 'reveal', label: `Reveals ${e.item === 'phone' ? 'an object' : `a ${e.item}`}` };
    case 'shot':
      return { t: e.t, kind: 'shot', label: e.by === 'officer' ? 'Officer fires' : 'Suspect fires' };
    case 'taser':
      return { t: e.t, kind: 'force', label: 'Taser' };
    case 'beanbag':
      return { t: e.t, kind: 'force', label: e.down ? 'Beanbag knock-down' : 'Beanbag round' };
    case 'takedown':
      return e.ok ? { t: e.t, kind: 'force', label: 'Takedown' } : null;
    case 'stab':
      return e.hit ? { t: e.t, kind: 'force', label: 'Stabbing attack' } : null;
    case 'aid':
      return { t: e.t, kind: 'aid', label: 'First aid' };
    case 'emsArrived':
      return { t: e.t, kind: 'aid', label: 'Ambulance on scene' };
    case 'emsTransport':
      return { t: e.t, kind: 'aid', label: 'Taken to hospital' };
    case 'emsBoom':
      return { t: e.t, kind: 'aid', label: 'Ambulance explodes' };
    case 'camOff':
      return { t: e.t, kind: 'camOff', label: 'Camera off' };
    default:
      return null;
  }
}

/** Scrub-bar markers and chapters, derived from the recorded events only. */
/** `seen`: events to mark at another moment than they happened, or not at all (null): a weapon nobody saw yet. */
export function buildTimeline(
  rec: Recording,
  seen = new Map<SimEvent, SimEvent | null>(),
): { markers: Marker[]; chapters: Chapter[] } {
  const ev = rec.events;
  const markers: Marker[] = [];
  const marks = ev.flatMap((e) => (seen.has(e) ? (seen.get(e) ?? []) : e)).sort((a, b) => a.t - b.t);
  for (const e of marks) {
    const m = marker(e);
    const prev = markers[markers.length - 1];
    if (m && !(prev && prev.kind === m.kind && prev.label === m.label && m.t - prev.t < 0.6)) markers.push(m);
  }
  const firstOf = (pred: (e: SimEvent) => boolean, after = 0): number | null =>
    ev.find((e) => e.t >= after && pred(e))?.t ?? null;
  const arrival = firstOf((e) => e.type === 'carExit' || e.type === 'door');
  const contact = firstOf(
    (e) =>
      (e.type === 'cmd' && e.group !== 'radio') ||
      e.type === 'ask' ||
      (e.type === 'speak' && e.who !== 'dispatch') ||
      e.type === 'exit',
  );
  const escalation = firstOf((e) => ESCALATION.has(e.type));
  const resolution = firstOf((e) => RESOLUTION.has(e.type), escalation ?? 0);
  const raw: [string, number | null][] = [
    ['Dispatch', 0],
    ['Arrival', arrival],
    ['Contact', contact],
    ['Escalation', escalation],
    ['Resolution', resolution],
  ];
  const chapters: Chapter[] = [];
  for (const [name, t] of raw) {
    if (t === null || t > rec.duration) continue;
    const last = chapters[chapters.length - 1];
    if (!last || t > last.t + 1) chapters.push({ name, t });
  }
  return { markers, chapters };
}

/** The chapter playing at time t. */
export const chapterAt = (chapters: readonly Chapter[], t: number): number =>
  chapters.reduce((k, c, i) => (c.t <= t ? i : k), 0);
