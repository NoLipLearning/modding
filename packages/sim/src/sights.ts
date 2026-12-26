import { pendingCall, type Shift, type ShiftLine } from './shift';

/**
 * On-view moments (places-and-calls plan, step P8): between calls, now and then something small
 * happens to a passer-by near the unit. Walk up to them (on foot, within a couple of metres) for a
 * short exchange, or drive past: ignoring one costs nothing. Picked from the shift's seed without
 * touching its dice, so both co-op players see the same ones and the calls stay as they were.
 */
export type Sight = {
  id: string;
  /** The radio notice when it starts. */
  notice: string;
  /** The waypoint label over the person. */
  label: string;
  /** What the passer-by is called in the captions. */
  name: string;
  /** How they stand while it lasts (one of the town's wait poses). */
  pose: string;
  /** The exchange when an officer walks up: you, then them, then (sometimes) dispatch. */
  lines: readonly (readonly [ShiftLine['who'], string])[];
};

export const SIGHTS: readonly Sight[] = [
  {
    id: 'bench-sleeper',
    notice: 'Someone is fast asleep on the bus bench up ahead. Check on them, or let them dream.',
    label: 'ASLEEP',
    name: 'Bench sleeper',
    pose: 'staring',
    lines: [
      ['officer', 'Hello? Wake up. The bus came and went. Twice.'],
      ['local', "I'm not asleep. I'm resting my eyes. Aggressively."],
      ['dispatch', 'Logged as a wellness check. All is well. Very well rested.'],
    ],
  },
  {
    id: 'lost-tourist',
    notice: 'A passer-by is waving at your unit like they are landing a plane.',
    label: 'WAVING',
    name: 'Tourist',
    pose: 'looking',
    lines: [
      ['officer', 'Everything alright?'],
      ['local', 'Which way to the harbor? My phone says I am in the harbor. I am not wet.'],
      ['officer', 'East. Follow the seagulls and the smell.'],
    ],
  },
  {
    id: 'meter-argument',
    notice: 'Someone is yelling at a parking meter. The meter is winning.',
    label: 'ARGUING',
    name: 'Motorist',
    pose: 'staring',
    lines: [
      ['officer', "Step away from the meter, please. It can't hear you."],
      ['local', 'It ate four quarters and gave me nine minutes. That is theft, officer. Arrest it.'],
      ['dispatch', 'Public Works says the meter has a clean record.'],
    ],
  },
  {
    id: 'lemonade',
    notice: 'Unlicensed lemonade stand on the corner. Enforce the code, or buy a cup.',
    label: 'LEMONADE',
    name: 'Young entrepreneur',
    pose: 'waiting',
    lines: [
      ['officer', 'Do you have a permit for this stand?'],
      ['local', 'Five dollars a cup. The lemon is organic. The permit is extra.'],
      ['dispatch', 'Unit, the chief says buy two and look the other way.'],
    ],
  },
  {
    id: 'cat-walker',
    notice: 'A person is walking a cat on a leash. Mostly the cat is walking the person.',
    label: 'CAT',
    name: 'Cat owner',
    pose: 'looking',
    lines: [
      ['officer', 'Is that cat... okay?'],
      ['local', 'He is fine. He is just choosing not to move. We respect his choices.'],
    ],
  },
  {
    id: 'pigeon-truther',
    notice: 'Someone is reading pamphlets aloud to the pigeons. The pigeons look nervous.',
    label: 'PAMPHLETS',
    name: 'Concerned citizen',
    pose: 'reading',
    lines: [
      ['officer', 'Morning. What are we telling the birds today?'],
      ['local', 'The truth. They are drones, officer. Write that down. Why are you not writing that down?'],
      ['officer', 'I am writing it down.'],
    ],
  },
  {
    id: 'jaywalker',
    notice:
      'A pedestrian is crossing against the light, very slowly, while making eye contact with your unit.',
    label: 'JAYWALKING',
    name: 'Jaywalker',
    pose: 'staring',
    lines: [
      ['officer', "Hey, that's a red light."],
      ['local', "I know. I wanted to see if you'd do anything. You're doing something. Good for you."],
    ],
  },
  {
    id: 'street-preacher',
    notice: 'Someone on a crate is preaching to an empty bus stop. It is going well, by bus stop standards.',
    label: 'PREACHING',
    name: 'Street preacher',
    pose: 'staring',
    lines: [
      ['officer', 'Who are we saving today?'],
      ['local', "The bus stop, officer. And you, if there's time. There isn't, really."],
      ['dispatch', 'Logged. Unit, do not get saved on the clock.'],
    ],
  },
  {
    id: 'selfie-crime',
    notice: 'Someone is taking selfies with your parked patrol car. Lots of them.',
    label: 'SELFIES',
    name: 'Influencer',
    pose: 'looking',
    lines: [
      ['officer', 'Can I help you?'],
      ['local', "Can you look like you're arresting me? Just for the grid. Tense, but warm."],
    ],
  },
  {
    id: 'ticket-fan',
    notice: 'Someone is applauding every car that gets a parking ticket.',
    label: 'CLAPPING',
    name: 'Parking fan',
    pose: 'waiting',
    lines: [
      ['officer', 'Why are you clapping?'],
      ['local', "Justice, officer. Small justice. It's the only kind I get."],
    ],
  },
  {
    id: 'costume-mascot',
    notice: 'A person in a giant hot-dog costume is standing completely still on the corner.',
    label: 'HOT DOG',
    name: 'Hot dog',
    pose: 'staring',
    lines: [
      ['officer', 'Everything okay in there?'],
      ['local', "I'm on break. I can't take the head off on break. It's in the contract."],
      ['dispatch', 'Unit, the hot dog is licensed. Move along.'],
    ],
  },
  {
    id: 'lost-wallet',
    notice: 'A pedestrian is searching the gutter with a phone torch, muttering.',
    label: 'SEARCHING',
    name: 'Pedestrian',
    pose: 'looking',
    lines: [
      ['officer', 'Lose something?'],
      ['local', 'My wallet. Also my keys. Also, honestly, the thread of my life. Mostly the wallet.'],
      ['officer', "I'll keep an eye out."],
    ],
  },
  {
    id: 'drone-guy',
    notice: 'Someone is flying a drone very low over the street, at about head height.',
    label: 'DRONE',
    name: 'Drone pilot',
    pose: 'looking',
    lines: [
      ['officer', 'Bring it down, please.'],
      ['local', 'It is down. This is as high as it goes. It was very cheap.'],
    ],
  },
  {
    id: 'mime',
    notice: 'A mime is pretending to be trapped in a box on the pavement. The mime looks genuinely stuck.',
    label: 'MIME',
    name: 'Mime',
    pose: 'waiting',
    lines: [
      ['officer', 'Do you need help getting out?'],
      ['local', '...'],
      ['officer', "That's a nod. I got a nod. I think we're fine."],
      ['dispatch', 'Unit, a mime cannot give consent verbally. Use your judgement.'],
    ],
  },
  {
    id: 'doorbell',
    notice:
      'Someone is ringing every doorbell on the block and running away. This is not a child. This is a fifty-year-old.',
    label: 'DOORBELLS',
    name: 'Prankster',
    pose: 'staring',
    lines: [
      ['officer', 'Ding-dong ditch? Really?'],
      ['local', 'My therapist said find something that brings me joy. This brings me joy.'],
    ],
  },
  {
    id: 'sign-spinner',
    notice: 'A sign spinner is advertising Gary Pruitt, Attorney at Law, directly at your car.',
    label: 'SIGN',
    name: 'Sign spinner',
    pose: 'waiting',
    lines: [
      ['officer', "You know I'm the police, right?"],
      ['local', "That's why I'm spinning at you. You're the target market's favourite thing."],
    ],
  },
];

/** Seconds a sight lasts before the person walks on. */
export const SIGHT_FOR = 60;
/** Seconds between sights. */
const SIGHT_GAP: [number, number] = [70, 160];
/** How close an officer on foot must come to start the exchange (metres). */
export const SIGHT_REACH = 2.5;
/** Where a sight may start: not too close to the unit, not out of sight. */
const SIGHT_NEAR = 15;
const SIGHT_FAR = 60;

/** A sight under way: which one, whose walker, and when it ends. */
export type SightNow = { id: string; walker: number; until: number };

/** A whole number from the seed, without the shift's dice. */
function hashed(seed: number, salt: number, n: number): number {
  let h = (seed ^ Math.imul(salt + 7, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) % n;
}

const gap = (shift: Shift, k: number) =>
  SIGHT_GAP[0] + hashed(shift.seed, 500 + k, SIGHT_GAP[1] - SIGHT_GAP[0]);

/** The sight showing now, if any, with where its person is (for the waypoint). */
export function sightNow(shift: Shift): { sight: Sight; pos: { x: number; y: number; z: number } } | null {
  const s = shift.sight;
  if (!s || shift.call) return null;
  const w = shift.patrol.walkers[s.walker];
  const sight = SIGHTS.find((x) => x.id === s.id);
  return w && sight ? { sight, pos: w.pos } : null;
}

/** One patrol tick of on-view moments. `say` puts a line on the shift radio. */
export function updateSights(
  shift: Shift,
  say: (who: ShiftLine['who'], text: string, name?: string) => void,
): void {
  if (shift.opts.tutorial || shift.opts.firstShift) return;
  const seen = (shift.sightsSeen ??= []);
  shift.nextSightAt ??= gap(shift, 0);
  const s = shift.sight;
  const walkers = shift.patrol.walkers;
  if (s) {
    const w = walkers[s.walker];
    const sight = SIGHTS.find((x) => x.id === s.id)!;
    if (!w || w.down || shift.t >= s.until) return endSight(shift, w);
    const near = shift.patrol.officers.some(
      (o) => o.alive && !o.seated && Math.hypot(o.pos.x - w.pos.x, o.pos.z - w.pos.z) < SIGHT_REACH,
    );
    if (!near) return;
    for (const [who, text] of sight.lines) say(who, text, who === 'local' ? sight.name : undefined);
    shift.sightsDone = (shift.sightsDone ?? 0) + 1;
    return endSight(shift, w, 4);
  }
  if (shift.t < shift.nextSightAt || pendingCall(shift) || shift.speeder || shift.t >= shift.length - 90)
    return;
  const fresh = SIGHTS.filter((x) => !seen.includes(x.id));
  const o = shift.patrol.officers[0]!;
  const near = walkers
    .map((w, i) => ({ w, i, d: Math.hypot(w.pos.x - o.pos.x, w.pos.z - o.pos.z) }))
    .filter(
      (x) =>
        !x.w.down && !x.w.post && !x.w.stop && x.w.job === undefined && x.d >= SIGHT_NEAR && x.d <= SIGHT_FAR,
    );
  if (!fresh.length) {
    // Free roam has no end to it, so the odd sights come round again.
    if (shift.opts.freeRoam) seen.length = 0;
    shift.nextSightAt = shift.opts.freeRoam ? shift.t + 60 : Infinity;
    return;
  }
  if (!near.length) {
    shift.nextSightAt = shift.t + 10;
    return;
  }
  const sight = fresh[hashed(shift.seed, 600 + seen.length, fresh.length)]!;
  const pick = near[hashed(shift.seed, 700 + seen.length, near.length)]!;
  seen.push(sight.id);
  pick.w.waitT = SIGHT_FOR;
  pick.w.pose = sight.pose;
  shift.sight = { id: sight.id, walker: pick.i, until: shift.t + SIGHT_FOR };
  say('notice', sight.notice);
}

function endSight(shift: Shift, w: Shift['patrol']['walkers'][number] | undefined, linger = 0): void {
  if (w && !w.down) w.waitT = linger || 0.01;
  shift.sight = null;
  shift.nextSightAt = shift.t + gap(shift, (shift.sightsSeen ?? []).length);
}
