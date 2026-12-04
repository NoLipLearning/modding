import type { Incident } from '@ci/shared';
import { canClear } from './interactions';
import { seatOf } from './vehicle';
import type { Shift } from './shift';

/**
 * The guided first shift (plan W4). Sgt. Dozer rides along in shift one only and says one short
 * line, once, at each moment a new player tends to get lost. And the first shift's calls are
 * picked, not rolled: each one teaches one new thing, close together.
 */

type Moment = { id: string; text: string; when: (s: Shift) => boolean };

const lastLine = (s: Shift) => s.radio.at(-1)?.t ?? -99;
/** Seconds since anything happened on the call (any event). */
const callQuiet = (s: Shift) => (s.call ? s.call.t - (s.call.events.at(-1)?.t ?? 0) : 0);

/** In the order they tend to come up. Each is said at most once per shift; under 15 in all. */
const MOMENTS: Moment[] = [
  {
    id: 'offer',
    text: "That's us. Y to answer. Or don't, and Unit 14 gets the glory. He loves glory.",
    when: (s) => s.calls.length === 1 && s.calls[0]!.state === 'offered' && s.t - s.calls[0]!.offeredAt > 3,
  },
  {
    id: 'drive',
    text: 'Follow the arrow. L for the lights if you want to feel important. Hold it for the siren.',
    when: (s) => !s.call && s.calls.some((c) => c.state === 'enRoute') && seatOf(s.patrol, 0)?.seat === 0,
  },
  {
    id: 'walk',
    text: "Car's that way, rookie. F at the door. Walking there takes a week.",
    when: (s) =>
      !s.call &&
      s.calls.some((c) => c.state === 'enRoute' && s.t - (c.acceptedAt ?? 0) > 12) &&
      !seatOf(s.patrol, 0),
  },
  {
    id: 'arrive',
    text: "We're here. Get out and go talk to them. T to talk, hold T for the list. I'll guard the car.",
    when: (s) => !!s.call && s.call.t > 1 && s.call.t < 20,
  },
  {
    id: 'stall',
    text: 'You can just talk to people, you know. T. Words. You have them.',
    when: (s) => !!s.call && s.call.t > 20 && callQuiet(s) > 25,
  },
  {
    id: 'code4',
    text: 'When it is handled, Z for Code 4. Then we watch the tape and see how bad it was.',
    when: (s) => !!s.call && s.call.t > 15 && canClear(s.call),
  },
  {
    id: 'review',
    text: "That video's going in the training reel. Under 'what not to do', but still. Fame.",
    when: (s) => !s.call && s.calls.some((c) => c.state === 'done') && s.t - lastLine(s) > 4,
  },
  {
    id: 'quiet',
    text: 'Quiet. I love quiet. Quiet means nobody is filming us.',
    when: (s) => !s.call && s.calls.some((c) => c.state === 'done') && s.t - lastLine(s) > 20,
  },
];

/** One step of Dozer's first-shift lines: at most one new line, never on top of another. */
export function dozerTick(shift: Shift, say: (text: string) => void): void {
  if (!shift.opts.firstShift || shift.opts.tutorial) return;
  if (shift.t - lastLine(shift) < 4) return;
  const said = (shift.dozer ??= []);
  const m = MOMENTS.find((x) => !said.includes(x.id) && x.when(shift));
  if (!m) return;
  said.push(m.id);
  say(m.text);
}

/** Every line Dozer can say on a first shift (for the voice list and tests). */
export const DOZER_LINES = MOMENTS.map((m) => m.text);

/**
 * The first shift's calls in teaching order, after the opening traffic stop: one where you only
 * talk, one with a door, one where someone runs. Each step lists what fits, best first; the time
 * of day decides which of them can come out.
 */
const TEACHING_ORDER: string[][] = [
  ['traffic-stop'],
  ['noise-complaint', 'hedge-feud', 'slumped-driver', 'drunk-disorderly'],
  ['welfare-check', 'gamer-welfare', 'domestic-3b', 'noise-complaint'],
  ['shoplifter', 'park-streaker', 'alley-prowler', 'drunk-disorderly'],
];
/** First-shift calls come from sites this close to the officer when there are any (m). */
export const FIRST_SHIFT_NEAR = 150;

/** Narrows the options for the next first-shift call: the teaching order, then the nearest sites. */
export function firstShiftOptions<T extends { inc: Incident; d: number }>(shift: Shift, options: T[]): T[] {
  const n = shift.calls.length;
  if (!shift.opts.firstShift || n >= TEACHING_ORDER.length) return options;
  const used = new Set(shift.calls.map((c) => c.incidentId));
  let pool = options;
  for (const id of TEACHING_ORDER[n]!) {
    const hit = options.filter((o) => o.inc.id === id && (n === 0 || !used.has(id)));
    if (hit.length) {
      pool = hit;
      break;
    }
  }
  const near = pool.filter((o) => o.d <= FIRST_SHIFT_NEAR);
  return near.length ? near : pool;
}
