import { dist2d, type EvidenceSource } from '@ci/shared';
import { driverSay } from './driver/actions';
import { personalLine, recordBack } from './driver/personality';
import { gainEvidence } from './dialogue/talk';
import { withStoryRng } from './dialogue/story';
import { endMission, officerSay, radio } from './mission';
import { pointAt } from './points';
import { carPoint, DRIVER_DOOR, seatOf } from './vehicle';
import type { DriverState, World } from './types';

/**
 * The ordinary traffic stop (docs/traffic-stop.md): who the driver really is (his record), running
 * the license, the field sobriety tests, and the two quiet endings, a warning and a ticket.
 */

/** Seconds from "run it" to the answer: on the patrol car's laptop, and by radio. */
export const LAPTOP_S = 4;
export const RADIO_LICENSE_S = 8;
/** Ways a stop can end besides an arrest or "Code 4". */
export const STOP_ENDINGS = ['warned', 'ticketed'] as const;

/** Records the driver can have (the story's `record` var). */
export type StopRecord = 'clean' | 'suspended' | 'expired' | 'dui' | 'warrant' | 'stolen';
/** Records worth an arrest: letting these drive off is the worst call of the night. */
export const WANTED: readonly string[] = ['warrant', 'stolen', 'dui'];

const CALM: DriverState[] = ['in_car', 'standing', 'hands_up'];
/** How close to the patrol car's driver door counts as being at it (m). */
const DOOR_REACH_M = 1.9;

const vars = (w: World) => w.driver.story?.vars ?? {};
/** The driver's record, or '' on a call that is not a traffic stop. */
export const recordOf = (w: World): string => vars(w).record ?? '';
export const isStop = (w: World): boolean => recordOf(w) !== '';

const given = (w: World, src: EvidenceSource) =>
  !!w.driver.story?.facts.some((f) => f.ev.some((e) => e.src === src));
/** The driver has handed over his license. */
export const hasLicense = (w: World): boolean => given(w, 'license');
/** Dispatch's (or the laptop's) answer on the license is back. */
export const licenseRan = (w: World): boolean => ran(w);
const ran = (w: World) => w.events.some((e) => e.type === 'licenseRun');

/** True when the officer sits in, or stands at the driver door of, their own patrol car. */
export function atPatrolCar(w: World): boolean {
  const o = w.officer;
  if (seatOf(w, w.officers.indexOf(o))) return true;
  for (const car of w.cars)
    if (!car.ai && car.police && !car.ambulance && car.rail === undefined) {
      const p = carPoint(car, DRIVER_DOOR);
      if (dist2d(o.pos, p) < DOOR_REACH_M) return true;
    }
  // A roadside stop's patrol car is part of the scene.
  const prop = w.level.props.find((x) => x.id === 'patrol');
  const at = pointAt(w, 'patrolCar') ?? prop?.pos;
  if (!at) return false;
  const p = carPoint({ pos: at, yaw: prop?.rotY ?? 0 } as Parameters<typeof carPoint>[0], DRIVER_DOOR);
  return dist2d(o.pos, p) < DOOR_REACH_M;
}

/** The license can be run on the radio now. */
export const canRunByRadio = (w: World): boolean =>
  isStop(w) && w.officer.alive && hasLicense(w) && !ran(w) && !w.proc.licenseRun;
/** The license can be run on the patrol car's laptop now. */
export const canRunByLaptop = (w: World): boolean => canRunByRadio(w) && atPatrolCar(w);

/** Starts a license check; the answer comes in a few seconds. */
export function runLicense(w: World, how: 'laptop' | 'radio'): void {
  if (!isStop(w)) return;
  if (how === 'radio' && !hasLicense(w) && !ran(w)) {
    radio(w, 'Unit 12, I have nothing to run. Get a license from him first.');
    return;
  }
  if (how === 'laptop' ? !canRunByLaptop(w) : !canRunByRadio(w)) return;
  w.proc.licenseRun = { at: w.t + (how === 'laptop' ? LAPTOP_S : RADIO_LICENSE_S), how };
}

/** Brings the answer in once its time is up, and plays out the sobriety tests. */
export function updateStop(w: World): void {
  const r = w.proc.licenseRun;
  if (r && w.t >= r.at) {
    w.proc.licenseRun = null;
    const result = vars(w).runResult ?? 'Valid. No wants, no warrants.';
    w.events.push({ t: w.t, type: 'licenseRun', how: r.how, result });
    gainEvidence(w, 'dispatch');
    if (r.how === 'radio') radio(w, `Unit 12, that license returns: ${result}`);
    else officerSay(w, `Laptop's back. ${result}`, true);
    recordBack(w, recordOf(w) !== 'clean');
  }
  const s = w.proc.sobrietyRun;
  while (s && s.steps.length && w.t >= s.steps[0]!.at) {
    const step = s.steps.shift()!;
    if (step.text.startsWith('>')) officerSay(w, step.text.slice(1));
    else driverSay(w, step.text, true);
    if (!s.steps.length) {
      w.proc.sobrietyRun = null;
      w.proc.sobrietyDone = true;
      w.events.push({ t: w.t, type: 'sobriety', pass: s.pass });
      gainEvidence(w, 'tests');
      if (!s.pass) {
        w.proc.followUps = ['arrest'];
        w.proc.followUntil = w.t + 10;
      }
    }
  }
}

/** Warn or ticket: he is calm (in the car, standing, hands up), and you have talked to him. */
export function canEndStop(w: World): boolean {
  const d = w.driver;
  return (
    isStop(w) &&
    !w.mission.ended &&
    w.officer.alive &&
    !d.slump &&
    CALM.includes(d.state) &&
    (d.askedQ.includes('why') || d.askedQ.includes('license') || w.proc.explained)
  );
}

/** The tests need him out of the car and calm. */
export const canSobriety = (w: World): boolean =>
  isStop(w) &&
  !w.mission.ended &&
  w.officer.alive &&
  !w.proc.sobrietyDone &&
  !w.proc.sobrietyRun &&
  (w.driver.state === 'standing' || w.driver.state === 'hands_up');

const WARN_OK = [
  'Thank you, officer! I will drive like my mother is in the back seat.',
  "Seriously? You're the best. I'm going to be a better person. Starting now.",
  "Wow. Thanks. I'm telling everybody. Is the chief on Yelp?",
];
const WARN_BAD = [
  "Really? Wow. Okay. Thanks. I'll be, uh, going. Far.",
  "Appreciate it, officer. Real nice. Don't look in the trunk. I mean, you didn't. Bye.",
  "You won't regret this. You will, a little. Bye!",
];
const TICKET = [
  "A ticket. For that. Wow. Great way to fund the department's snack budget.",
  "That's my third one this week. Do I get a punch card?",
  'Sure. Write it. I love paying for your pension.',
  'You know the ticket costs more than the car, right?',
];

/** "I'm letting you off with a warning." He thanks you and drives off; the call ends. */
export function warn(w: World): void {
  if (!canEndStop(w)) return;
  const bad = WANTED.includes(recordOf(w));
  driverSay(w, personalLine(w, bad ? 'warnBad' : 'warn') ?? pick(w, bad ? WARN_BAD : WARN_OK), true);
  endMission(w, 3.5, 'warned');
}

/** "I'm writing you a ticket for {reason}." He grumbles; the call ends. */
export function ticket(w: World): void {
  if (!canEndStop(w)) return;
  driverSay(w, personalLine(w, 'ticket') ?? pick(w, TICKET), true);
  endMission(w, 3.5, 'ticketed');
}

/** "A few tests for me": walk the line, touch your nose, the alphabet backwards. */
export function sobriety(w: World): void {
  if (!isStop(w)) return;
  const d = w.driver;
  if (d.state === 'in_car') {
    driverSay(w, 'Here? In the car? Let me out first, I guess?', true);
    return;
  }
  if (!canSobriety(w)) return;
  const pass = vars(w).drunk !== 'yes' && d.temper.start !== 'drunk';
  const t = w.t;
  w.proc.sobrietyRun = {
    pass,
    steps: [
      {
        at: t + 2,
        text: pass
          ? 'Heel to toe, nine steps. Look at me, I am a gymnast.'
          : 'One... two... whoa. Who moved the line?',
      },
      {
        at: t + 4.6,
        text: pass ? 'Nose. Left hand, then right. Nailed it.' : 'Nose? This is my ear. Close enough.',
      },
      {
        at: t + 7.2,
        text: pass
          ? 'Z, Y, X, W, V, U... want the rest, or is this enough?'
          : 'Z, Y, ... uh ... W? ...No. Hold on. Start over.',
      },
      {
        at: t + 9.4,
        text: pass ? ">He's steady. He passed." : '>He failed. He is drunk.',
      },
    ],
  };
}

function pick(w: World, lines: string[]): string {
  const story = w.driver.story;
  return story ? withStoryRng(story, (rng) => rng.pick(lines)) : lines[0]!;
}
