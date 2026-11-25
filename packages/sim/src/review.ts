import type { SimEvent } from '@ci/shared';
import type { Recording } from './recorder';

export type Grade = 'S' | 'A' | 'B' | 'C' | 'D' | 'F';
export type Review = {
  score: number;
  grade: Grade;
  items: [string, number][];
  outcome: string;
  verdict: { text: string; tone: 'ok' | 'bad' | 'none' };
  truth: { label: string; text: string };
  duration: number;
  cmds: number;
  shots: number;
  hits: number;
  dead: boolean;
  injured: boolean;
  fled: boolean;
  officerDown: boolean;
  cuffed: boolean;
  unjustified: number;
  driverShots: number;
};

type Shot = Extract<SimEvent, { type: 'shot' }>;
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

function truthText(
  rec: Recording,
  has: (t: SimEvent['type']) => boolean,
  revealed: 'gun' | 'phone' | null,
): string {
  if (rec.intent === 'fight' && revealed === 'gun')
    return "a loaded handgun, pulled from under the driver's seat.";
  if (rec.intent === 'fight')
    return "a loaded handgun under the driver's seat. He never got the chance to reach for it.";
  if (revealed === 'phone')
    return 'a cell phone. He was trying to record the stop. No weapon was in the car.';
  if (rec.intent === 'flee' || has('flee')) return 'no weapon. He ran because of the warrant.';
  return 'no weapon.';
}

/** Scores the call on procedure, not kills. Pure function of the recording. */
export function computeReview(rec: Recording): Review {
  const ev = rec.events;
  const has = (t: SimEvent['type']) => ev.some((e) => e.type === t);
  const shots = ev.filter((e): e is Shot => e.type === 'shot');
  const oShots = shots.filter((s) => s.by === 'officer');
  const dShots = shots.filter((s) => s.by === 'driver');
  const hitsOn = oShots.filter((s) => s.hit?.kind === 'driver');
  const unjust = oShots.filter((s) => !s.justified);
  const missed = oShots.filter((s) => s.hit?.kind !== 'driver');
  const reveal = ev.find((e): e is Extract<SimEvent, { type: 'reveal' }> => e.type === 'reveal');
  const dead = ev.some((e) => (e.type === 'down' && e.dead) || e.type === 'bledOut');
  const injured = hitsOn.length > 0;
  const fled = has('escaped');
  const offDown = has('officerDown');
  const cuffed = has('cuffed');
  const cmds = ev.filter((e) => e.type === 'cmd').length;
  const items: [string, number][] = [];
  let score = 100;
  const add = (text: string, pts: number) => {
    items.push([text, pts]);
    score += pts;
  };

  let outcome = 'Call cleared';
  if (offDown) outcome = 'Officer down';
  else if (fled) outcome = 'Suspect fled';
  else if (dead) outcome = 'Suspect deceased';
  else if (cuffed) outcome = injured ? 'Suspect injured, in custody' : 'Suspect in custody';
  else if (has('down')) outcome = 'Suspect injured, EMS en route';

  if (unjust.length) {
    const reasons = [...new Set(unjust.map((s) => s.reason))].join('; ');
    add(
      `${plural(unjust.length, 'round')} fired with no deadly threat (${reasons})`,
      -Math.min(70, unjust.length * 30),
    );
  }
  const force = ev.find(
    (e) => (e.type === 'shot' && e.by === 'officer') || e.type === 'taser' || e.type === 'takedown',
  );
  if (force && !ev.some((e) => e.type === 'cmd' && e.t <= force.t))
    add('Force used before any verbal command', -10);
  if (cmds >= 2) add('Clear verbal commands given', 5);
  else if (cmds === 0) add('No verbal commands given', -10);
  if (missed.length)
    add(`${plural(missed.length, 'round')} missed and unaccounted for`, -Math.min(15, missed.length * 3));
  const oh = ev.filter((e) => e.type === 'officerHit').length;
  if (oh && !offDown) add(`Officer wounded (${plural(oh, 'hit')})`, -Math.min(20, oh * 10));
  if (offDown) add('Officer killed in the line of duty', -60);
  if (fled) add('Suspect escaped on foot', -30);
  if (cuffed && oShots.length === 0) add('Resolved without deadly force', 15);
  if (has('tased')) add('Less-lethal force (taser) used', 0);
  if (oShots.length && !unjust.length && (dShots.length || reveal?.item === 'gun'))
    add('Deadly force used against an armed threat', 0);
  if (injured && !offDown) {
    if (rec.aided) add('Medical aid rendered and EMS requested', 10);
    else add('No medical aid requested for the injured suspect', -15);
  }
  if (has('drop')) {
    if (has('secured')) add("Suspect's weapon secured", 5);
    else add('Dropped weapon left unsecured', -5);
  }
  score = Math.max(0, Math.min(100, Math.round(score)));
  let grade: Grade =
    score >= 95 ? 'S' : score >= 85 ? 'A' : score >= 70 ? 'B' : score >= 55 ? 'C' : score >= 40 ? 'D' : 'F';
  if (unjust.length && 'SABC'.includes(grade)) grade = 'D';
  if (offDown) grade = 'F';
  const forceUsed = oShots.length > 0 || has('taser') || has('takedown');
  const verdict: Review['verdict'] = unjust.length
    ? { text: 'Use of force: outside policy', tone: 'bad' }
    : forceUsed
      ? { text: 'Use of force: within policy', tone: 'ok' }
      : { text: 'No force used', tone: 'none' };

  return {
    score,
    grade,
    items,
    outcome,
    verdict,
    truth: { label: 'What the driver had:', text: truthText(rec, has, reveal?.item ?? null) },
    duration: rec.duration,
    cmds,
    shots: oShots.length,
    hits: hitsOn.length,
    dead,
    injured,
    fled,
    officerDown: offDown,
    cuffed,
    unjustified: unjust.length,
    driverShots: dShots.length,
  };
}
