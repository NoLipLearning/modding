import type { SimEvent } from '@ci/shared';
import type { Recording, Review } from '@ci/sim';
import { feet, speechSeconds, speechSecondsLong, spokenClock } from './narration';

export type Freeze = {
  t: number;
  hold: number;
  target: 'hand' | 'chest' | null;
  color: string;
  label: string;
  text: string;
  orbit?: { dist: number };
};
export type VideoPlan = {
  duration: number;
  intro: { text: string; hold: number };
  freezes: Freeze[];
  voiceovers: { t: number; text: string }[];
  windows: [number, number][];
  summary: string[];
  outro: { text: string; hold: number };
  shots: { t: number; by: 'officer' | 'driver' }[];
};

const WHITE = '#ffffff';
const YELLOW = '#ffd34d';
const RED = '#ff3b30';
const NOTABLE: readonly SimEvent['type'][] = [
  'exit',
  'cmd',
  'reach',
  'reveal',
  'shot',
  'taser',
  'flee',
  'takedown',
  'cuffed',
  'down',
  'officerHit',
  'officerDown',
  'drop',
  'aid',
  'secured',
  'tased',
  'speak',
  'radio',
  'fall',
  'kneel',
  'twist',
  'search',
];

type Draft = Omit<Freeze, 'hold'>;
const hold = (f: Draft): Freeze => ({
  ...f,
  hold: Math.max(f.orbit ? 6 : 2.4, speechSeconds(f.text) + 0.4),
});

function summaryLines(rec: Recording, r: Review): string[] {
  const ev = rec.events;
  const sum: string[] = [];
  if (r.officerDown) sum.push('The officer was struck by gunfire and later died of his injuries.');
  if (r.dead) sum.push('The driver was pronounced dead at the scene.');
  else if (r.injured)
    sum.push(
      rec.aided
        ? 'The driver was treated at the scene and taken to a hospital.'
        : 'The driver was injured. No medical aid was requested by the officer.',
    );
  if (r.fled) sum.push('The driver escaped on foot and remains at large.');
  if (r.cuffed && !r.injured) sum.push('The driver was taken into custody without injury.');
  if (rec.intent === 'fight' || rec.twists?.includes('waistband'))
    sum.push('A loaded handgun was recovered.');
  else if (ev.some((e) => e.type === 'reveal' && e.item === 'phone'))
    sum.push("No weapon was recovered. The object in the driver's hand was a cell phone.");
  else sum.push('No weapon was recovered.');
  const force = r.shots > 0 || ev.some((e) => e.type === 'taser' || e.type === 'takedown');
  sum.push(
    r.unjustified
      ? 'Preliminary review: the use of force was found to be outside department policy.'
      : force
        ? 'Preliminary review: the use of force was found to be within department policy.'
        : 'No force was used.',
  );
  return sum;
}

/** Officer-to-driver distance at time t, from the recorded frames (0 if none). */
function distanceAt(rec: Recording, t: number): number {
  let f = rec.frames[0];
  for (const fr of rec.frames) {
    if (fr.t > t) break;
    f = fr;
  }
  return f ? Math.hypot(f.officer.pos.x - f.driver.pos.x, f.officer.pos.z - f.driver.pos.z) : 0;
}

export function buildPlan(rec: Recording, review: Review, introText: string): VideoPlan {
  const ev = rec.events;
  const first = <T extends SimEvent['type']>(
    type: T,
    pred?: (e: Extract<SimEvent, { type: T }>) => boolean,
  ) => ev.find((e): e is Extract<SimEvent, { type: T }> => e.type === type && (!pred || pred(e as never)));
  const fz: Draft[] = [];
  const vo: { t: number; text: string }[] = [];

  const exit = first('exit');
  if (exit)
    fz.push({
      t: exit.t + 1.9,
      target: 'chest',
      color: WHITE,
      label: 'DRIVER EXITS VEHICLE',
      text: `At ${spokenClock(exit.t)}, the driver steps out of the vehicle.`,
    });
  for (const tw of ev) {
    if (tw.type === 'twist') vo.push({ t: tw.t, text: tw.text });
  }
  const sg = first('search', (e) => e.found === 'gun');
  if (sg)
    fz.push({
      t: sg.t + 0.3,
      target: 'chest',
      color: RED,
      label: 'HANDGUN FOUND',
      text: "During the pat-down, the officer finds a handgun in the driver's waistband.",
    });
  const cmd = first('cmd', (e) => e.group !== 'radio');
  if (cmd) vo.push({ t: cmd.t, text: 'The officer gives verbal commands.' });
  const reach = first('reach');
  if (reach)
    fz.push({
      t: reach.t + 0.6,
      target: 'hand',
      color: YELLOW,
      label: 'DRIVER REACHES INTO VEHICLE',
      text: 'The driver turns away and reaches back into the vehicle.',
    });
  const rev = first('reveal');
  if (rev)
    fz.push(
      rev.item === 'gun'
        ? {
            t: rev.t + 0.35,
            target: 'hand',
            color: RED,
            label: 'HANDGUN',
            text: 'He comes out holding a handgun, highlighted here.',
          }
        : {
            t: rev.t + 0.35,
            target: 'hand',
            color: YELLOW,
            label: 'UNKNOWN OBJECT',
            text: 'He comes out holding a dark object, highlighted here. It was later identified as a cell phone.',
          },
    );
  const os = ev.filter(
    (e): e is Extract<SimEvent, { type: 'shot' }> => e.type === 'shot' && e.by === 'officer',
  );
  const s0 = os[0];
  if (s0) {
    const burst = os.filter((e) => e.t - s0.t < 4).length;
    const dist = distanceAt(rec, s0.t);
    fz.push({
      t: s0.t + 0.05,
      target: 'chest',
      color: WHITE,
      label: 'FIRST ROUND FIRED',
      text: `The officer fires ${burst === 1 ? 'one round' : `${burst} rounds`}.${s0.justified ? '' : " At this moment, no weapon is visible in the driver's hands."}`,
    });
    fz.push({
      t: s0.t + 0.05,
      target: null,
      color: WHITE,
      label: 'ANGLE 2 · 3D RECONSTRUCTION FROM INCIDENT LOG',
      orbit: { dist },
      text: `This reconstruction shows where the officer and the driver were when the first round was fired. They were about ${feet(dist)} feet apart.`,
    });
  }
  const ds = first('shot', (e) => e.by === 'driver');
  if (ds)
    fz.push({
      t: ds.t + 0.05,
      target: 'hand',
      color: RED,
      label: 'DRIVER FIRES',
      text: 'The driver fires at the officer.',
    });
  const tz = first('tased');
  if (tz)
    fz.push({
      t: tz.t + 0.4,
      target: 'chest',
      color: YELLOW,
      label: 'TASER DEPLOYED',
      text: 'The officer deploys a taser, and the driver falls to the ground.',
    });
  const fl = first('flee');
  if (fl) vo.push({ t: fl.t, text: 'The driver runs.' });
  const td = first('takedown', (e) => e.ok);
  if (td) vo.push({ t: td.t, text: 'The officer takes the driver to the ground.' });
  const dn = first('down');
  if (dn)
    fz.push({
      t: dn.t + 1.2,
      target: 'chest',
      color: WHITE,
      label: 'DRIVER STRUCK',
      text: dn.dead ? 'The driver is struck and falls.' : 'The driver is struck and goes down.',
    });
  const dr = first('drop');
  if (dr) vo.push({ t: dr.t, text: 'The handgun falls to the ground.' });
  const od = first('officerDown');
  if (od)
    fz.push({
      t: od.t + 0.3,
      target: null,
      color: WHITE,
      label: 'OFFICER STRUCK',
      text: 'The officer is struck and goes down.',
    });
  const ai = first('aid');
  if (ai) vo.push({ t: ai.t, text: 'The officer requests emergency medical services and begins first aid.' });
  const cf = first('cuffed');
  if (cf) vo.push({ t: cf.t, text: `The driver is taken into custody at ${spokenClock(cf.t)}.` });

  const freezes = fz
    .filter((f) => f.t <= rec.duration)
    .sort((a, b) => a.t - b.t)
    .map(hold);
  const summary = summaryLines(rec, review);
  const outroText = `Incident summary. ${summary.join(' ')} This video was generated from the incident log of a game session.`;
  return {
    duration: rec.duration,
    intro: { text: introText, hold: Math.max(4, speechSecondsLong(introText)) },
    freezes,
    voiceovers: vo.filter((v) => v.t <= rec.duration).sort((a, b) => a.t - b.t),
    windows: ev
      .filter((e) => NOTABLE.includes(e.type))
      .map((e) => [e.t - 1.8, e.t + (e.type === 'radio' ? 4 : 2.6)]),
    summary,
    outro: { text: outroText, hold: speechSecondsLong(outroText) },
    shots: ev.flatMap((e) => (e.type === 'shot' ? [{ t: e.t, by: e.by }] : [])),
  };
}

/** Playback speed: real time near anything notable, 4x through quiet stretches. */
export function speedAt(plan: VideoPlan, t: number): 1 | 4 {
  return plan.windows.some(([a, b]) => t >= a && t <= b) ? 1 : 4;
}
