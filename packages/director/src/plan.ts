import { partnerCuts, type CamCut } from './partnerCams';
import { dogCut, DOG_CHASE_LINES, DOG_FIND_LINES, DOG_PET_LINES, HIDE_LINES } from './dogCam';
import { aboutPerson, calledFirst, calledInText, type Level, type SimEvent } from '@ci/shared';
import { bodycamSees, headlineFor, type Frame, type Recording, type Review } from '@ci/sim';
import { buildTimeline, type Chapter, type Marker } from './timeline';
import { pressStatement } from './spin';
import { callClock, clockJumps } from '@ci/shared';
import { feet, pick, sceneOf, speechSeconds, speechSecondsLong, spokenClock, type Scene } from './narration';

export type Freeze = {
  t: number;
  hold: number;
  target: 'hand' | 'chest' | null;
  /** Whose (missing: the main suspect; 1 is the first of the others). */
  si?: number;
  color: string;
  label: string;
  text: string;
  orbit?: { dist: number; shot?: Extract<SimEvent, { type: 'shot' }> };
};
/** A department-style ring drawn on the live footage around a person's hands or chest. */
export type Highlight = {
  t: number;
  dur: number;
  target: 'hand' | 'chest';
  si?: number;
  color: string;
  label: string;
};
export type VideoPlan = {
  duration: number;
  /** The dispatch call, shown on black after the title card (missing when the call had no radio traffic). */
  dispatch?: { lines: { at: number; text: string }[]; hold: number };
  highlights: Highlight[];
  /** Scrub-bar tick marks and the chapter list. */
  markers: Marker[];
  chapters: Chapter[];
  /**
   * The highlight cut: stretches of footage jumped over (a quiet minute of standing around), so the
   * video is the action and the talk that leads up to it, not the whole call in real time.
   */
  skips: [number, number][];
  pursuit?: [number, number][];
  /** Stretches played at SLOW_MO, the second or so before a freeze frame. */
  slow: [number, number][];
  /** Stretches where the director cuts to the dashcam for a wide shot (used when the scene has a patrol car). */
  dashCuts: [number, number][];
  /**
   * Stretches worth a wide shot from a shop's security camera (plan V6): the shots, darts, stabs
   * and runs. The player uses them only where the scene has a security camera with a clear view.
   */
  secCuts?: [number, number][];
  /** Co-op only: for each officer's own video, the stretches a partner's camera shows better (see partnerCams.ts). */
  camCuts?: CamCut[][];
  /** The one stretch shown from the K9's chest camera, when he had a moment on this call (see dogCam.ts). */
  dogCut?: [number, number];
  intro: { text: string; hold: number };
  freezes: Freeze[];
  voiceovers: { t: number; text: string }[];
  windows: [number, number][];
  summary: string[];
  /** The department's closing press statement, a line per paragraph (plan V4). */
  press?: string[];
  /** The fake local-news clipping about the call, for the end card. */
  news: { paper: string; headline: string; sub: string };
  outro: { text: string; hold: number };
  shots: { t: number; by: 'officer' | 'driver' }[];
  /** Call start time, "HH:MM:SS" (the camera clock); missing means the default 02:14:07. */
  clock?: string;
  /** Where a scene moved the time of day on (see `callClock`). */
  clockJumps?: { t: number; clock: string }[];
};

/** Slow-motion speed just before a freeze frame. */
export const SLOW_MO = 0.35;
const SLOW_LEAD = 1;
const DOG_LINES = { chase: DOG_CHASE_LINES, find: DOG_FIND_LINES, pet: DOG_PET_LINES };
const WHITE = '#ffffff';
const YELLOW = '#ffd34d';
const RED = '#ff3b30';
/** Things happening: always in the cut, with a few seconds either side. */
const ACTION: readonly SimEvent['type'][] = [
  'exit',
  'reach',
  'reveal',
  'shot',
  'taser',
  'beanbag',
  'flee',
  'hide',
  'takedown',
  'cuffed',
  'down',
  'officerHit',
  'officerDown',
  'drop',
  'aid',
  'secured',
  'tased',
  'fall',
  'kneel',
  'twist',
  'search',
  'caught',
  'revived',
  'brawlHit',
  'escaped',
  'emsArrived',
  'emsTreat',
  'emsTransport',
  'emsBoom',
];
/** Talk: in the cut when it leads up to the action, opens the call, or fits the budget. */
const TALK: readonly SimEvent['type'][] = ['cmd', 'speak', 'radio', 'ask'];
/** Seconds of footage the cut aims for (freeze frames, title and summary come on top). */
export const CUT_TARGET_S = 40;
/** The title card is up this long at most; the narrator finishes the briefing over the first footage. */
export const INTRO_CARD_S = 5;
/** The most freeze frames a video stops for. The rest are said over the moving footage. */
export const MAX_FREEZES = 4;
/** Talk this long before an action is the lead-up, and always stays. */
const LEAD_UP_S = 8;
/** A gap shorter than this plays fast instead of jumping. */
const MIN_SKIP_S = 3;

type Draft = Omit<Freeze, 'hold'>;
const hold = (f: Draft): Freeze => ({
  ...f,
  hold: Math.max(f.orbit ? 4.5 : 2, speechSeconds(f.text) + 0.4),
});

/** The opening words of the closing card, by kind of call and how it ended. */
function summaryLead(scene: Scene, r: Review, P: Picker, hurt = false): string {
  const call =
    scene === 'welfare' ? 'The welfare check' : scene === 'slumped' ? 'The medical check' : 'The call';
  if (r.officerDown)
    return P('lead', [
      'Incident summary. An officer was killed.',
      'Incident summary. This incident ended in the death of an officer.',
      'Incident summary. The department lost an officer today.',
      'Incident summary. An officer did not survive this call.',
      'Incident summary. This call cost the life of an officer.',
    ]);
  if (r.dead)
    return P('lead', [
      'Incident summary. This incident was fatal.',
      `Incident summary. ${call} ended in a death.`,
      'Incident summary. Someone did not go home from this call.',
      `Incident summary. ${call} ended in a fatality.`,
      'Incident summary. This incident resulted in a loss of life.',
    ]);
  if (r.injured || hurt)
    return P('lead', [
      'Incident summary. Someone was hurt.',
      `Incident summary. ${call} ended with an injury.`,
      'Incident summary. There were injuries.',
      `Incident summary. ${call} did not end cleanly.`,
      'Incident summary. Medical attention was required.',
    ]);
  if (r.fled)
    return P('lead', [
      'Incident summary. The subject got away.',
      'Incident summary. The subject left before the paperwork did.',
      'Incident summary. The subject is no longer at the scene.',
      'Incident summary. The subject declined to stay.',
      'Incident summary. Custody was attempted.',
    ]);
  return P('lead', [
    'Incident summary.',
    `Incident summary. ${call} ended without injury.`,
    'Incident summary. Everyone went home.',
    `Incident summary. ${call} ended quietly.`,
    'Incident summary. Nobody was hurt, which the department is still looking into.',
  ]);
}

/** The last thing to hurt the officer who died was a raccoon. */
function felledByRaccoons(ev: Recording['events']): boolean {
  const down = ev.find((e) => e.type === 'officerDown');
  if (!down) return false;
  const hurt = ev.filter(
    (e) =>
      (e.type === 'officerHit' || e.type === 'critterBite') &&
      e.t <= down.t &&
      (e.oi ?? 0) === (down.oi ?? 0),
  );
  return hurt.at(-1)?.type === 'critterBite';
}
/** What put the officer down for good: the last thing that hit them. */
const downedBy = (ev: SimEvent[]) => {
  const e = ev.filter((x) => x.type === 'officerHit').at(-1);
  return e?.type === 'officerHit' ? (e.by ?? 'gun') : 'gun';
};
/** Only a flat has a kitchen counter to take a knife from (older recordings: always the flat). */
const inKitchen = (rec: Recording) => !rec.levelId || rec.levelId === 'apartment';
/** The taser set him alight (the gas station fire). */
const burned = (rec: Recording) => rec.events.some((e) => e.type === 'flag' && e.name === 'onFire');

function summaryLines(rec: Recording, r: Review): string[] {
  const ev = rec.events;
  const the = calledInText(rec.suspect);
  const The = calledFirst(rec.suspect);
  const knife = rec.weapon === 'knife';
  const sum: string[] = [];
  if (r.officerDown)
    sum.push(
      felledByRaccoons(ev)
        ? 'The officer was overrun by raccoons and later died of his injuries.'
        : ev.some((e) => e.type === 'officerHit' && e.by === 'knife')
          ? 'The officer was stabbed and later died of his injuries.'
          : downedBy(ev) === 'car'
            ? 'The officer was struck by a car and later died of his injuries.'
            : downedBy(ev) === 'fist'
              ? 'The officer was beaten and later died of his injuries.'
              : 'The officer was struck by gunfire and later died of his injuries.',
    );
  if (r.dead) sum.push(`${The} was pronounced dead at the scene.`);
  else if (r.injured)
    sum.push(
      rec.aided
        ? `${The} was treated at the scene and taken to a hospital.`
        : `${The} was injured. No medical aid was requested by the officer.`,
    );
  if (burned(rec)) sum.push(`${The} was burned when the officer's taser lit the gasoline.`);
  if (r.fled)
    sum.push(
      ev.some((e) => e.type === 'escaped' && e.car)
        ? `${The} drove away and remains at large.`
        : `${The} escaped on foot and remains at large.`,
    );
  if (rec.needsAid && !r.dead && !r.injured)
    sum.push(
      rec.aided
        ? `${The} received medical aid at the scene and was taken to a hospital.`
        : `${The} needed medical aid. None was requested by the officer.`,
    );
  if (r.cuffed && !r.injured) sum.push(`${The} was taken into custody without injury.`);
  if (knife && rec.intent === 'fight') sum.push(`A ${inKitchen(rec) ? 'kitchen ' : ''}knife was recovered.`);
  else if (
    !knife &&
    ((rec.intent === 'fight' && rec.weapon !== 'phone') || rec.twists?.includes('waistband'))
  )
    sum.push('A loaded handgun was recovered.');
  else if (ev.some((e) => e.type === 'reveal' && e.item === 'phone'))
    sum.push(`No weapon was recovered. The object in ${the}'s hand was a cell phone.`);
  else sum.push('No weapon was recovered.');
  // The review's own answer, so the video and the review never disagree (spray and fists count).
  const force = r.verdict.tone !== 'none';
  sum.push(
    r.unjustified
      ? 'Preliminary review: the use of force was found to be outside department policy.'
      : force
        ? 'Preliminary review: the use of force was found to be within department policy.'
        : 'No force was used.',
  );
  return sum;
}

/** What the narration calls the suspect ("driver" in older recordings). */
const noun = (rec: Recording) => calledInText(rec.suspect).replace(/^the /, '');

/** Officer-to-driver distance at time t, from the recorded frames (0 if none). */
function distanceAt(rec: Recording, t: number): number {
  let f = rec.frames[0];
  for (const fr of rec.frames) {
    if (fr.t > t) break;
    f = fr;
  }
  return f ? Math.hypot(f.officer.pos.x - f.driver.pos.x, f.officer.pos.z - f.driver.pos.z) : 0;
}

/** Picks a line for a kind of moment (see `pick`), never one in the avoid list or already used. */
export type Picker = (key: string, options: readonly string[]) => string;

/**
 * `opts.avoid`: narration lines this player heard in recent videos of the same call; the plan picks
 * others where it can, so watching the call again sounds new (plan V4).
 * `opts.level`: the place it happened, so nothing is pointed out before a bodycam really has it in the picture.
 */
export function buildPlan(
  rec: Recording,
  review: Review,
  introText: string,
  opts: { avoid?: Iterable<string>; level?: Level } = {},
): VideoPlan {
  const said = new Set(opts.avoid ?? []);
  const P: Picker = (key, options) => {
    const line = pick(rec.seed, key, options, said);
    said.add(line);
    return line;
  };
  const the = calledInText(rec.suspect);
  const The = calledFirst(rec.suspect);
  /** A line about the suspect the event happened to, reworded when that suspect is a woman. */
  const S = (e: { si?: number }, text: string) =>
    e.si
      ? aboutPerson(
          text.replaceAll(The, 'The second suspect').replaceAll(the, 'the second suspect'),
          rec.extraSexes?.[e.si - 1],
        )
      : aboutPerson(text, rec.suspectSex);
  const ev = rec.events;
  const first = <T extends SimEvent['type']>(
    type: T,
    pred?: (e: Extract<SimEvent, { type: T }>) => boolean,
  ) => ev.find((e): e is Extract<SimEvent, { type: T }> => e.type === type && (!pred || pred(e as never)));
  const fz: Draft[] = [];
  const vo: { t: number; text: string }[] = [];
  const who = noun(rec);
  const WHO = who.toUpperCase();
  const Who = who.charAt(0).toUpperCase() + who.slice(1);
  const scene = sceneOf(rec.from ?? rec.incidentId);
  const hl: Highlight[] = [];
  const jumps = clockJumps(ev);
  const clock = (t: number) => spokenClock(t, callClock(jumps, t, rec.clock));

  const exit = first('exit');
  if (exit)
    fz.push({
      t: exit.t + 1.9,
      target: 'chest',
      color: WHITE,
      label: 'DRIVER EXITS VEHICLE',
      text: P('exit', [
        `At ${clock(exit.t)}, the driver steps out of the vehicle.`,
        `At ${clock(exit.t)}, the driver gets out of the car.`,
        `The driver opens the door and steps out at ${clock(exit.t)}.`,
        `At ${clock(exit.t)}, the driver exits the vehicle, uninvited.`,
        `The driver leaves the vehicle at ${clock(exit.t)}, against the officer's wishes.`,
        `At ${clock(exit.t)}, the driver decides to get out.`,
      ]),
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
  if (cmd)
    vo.push({
      t: cmd.t,
      text:
        scene === 'welfare'
          ? P('cmd', [
              'The officer announces himself and checks on the resident.',
              'The officer calls out to the resident and listens for a reply.',
              'The officer identifies himself, loudly, as required.',
              'The officer calls out and waits, as trained.',
              'The officer knocks and announces. Department policy calls this a welfare check.',
            ])
          : scene === 'slumped'
            ? S(
                cmd,
                P('cmd', [
                  'The officer taps on the window and checks on the driver.',
                  'The officer calls to the driver and tries to wake him.',
                  'The officer knocks on the glass and asks if the driver is all right.',
                  'The officer attempts to rouse the driver, per procedure.',
                  'The officer checks on the driver, who is not answering.',
                ]),
              )
            : P('cmd', [
                'The officer gives verbal commands.',
                `The officer gives ${the} commands.`,
                'The officer begins giving commands.',
                'The officer issues clear, lawful commands.',
                'The officer gives commands, in a calm and professional tone, according to the officer.',
                'The officer begins to communicate.',
              ]),
    });
  // A weapon or a reach is only pointed out once a bodycam has it on screen; one no camera ever saw is left out
  // (Eric, Dec 24: the red circle came up the moment a knife was pulled, walls or not).
  const reached = first('reach');
  const reachAt = reached && firstSeen(rec, opts.level, reached, () => true, reached.t + 1);
  const reach = reached && reachAt !== null ? { ...reached, t: reachAt! } : undefined;
  if (reach)
    fz.push({
      t: reach.t + 0.6,
      ...whose(reach),
      target: 'hand',
      color: YELLOW,
      ...(exit
        ? {
            label: 'DRIVER REACHES INTO VEHICLE',
            text: S(
              reach,
              P('reach', [
                'The driver turns away and reaches back into the vehicle.',
                'The driver turns and reaches back inside the car.',
                "The driver leans back into the vehicle, out of the officer's view.",
                'The driver reaches into the car. The officer cannot see his hands.',
                'The driver ducks back inside the vehicle and reaches for something.',
              ]),
            ),
          }
        : rec.weapon === 'knife' && inKitchen(rec)
          ? {
              label: `${WHO} REACHES`,
              text: S(
                reach,
                P('reach', [
                  `${The} turns toward the kitchen counter and reaches for something.`,
                  `${The} moves to the counter and reaches for an object.`,
                  `${The} steps toward the counter. His hands leave the officer's view.`,
                  `${The} turns his back and reaches toward the counter.`,
                  `${The} goes for the counter, against instructions.`,
                ]),
              ),
            }
          : {
              label: `${WHO} REACHES`,
              text: S(
                reach,
                P('reach', [
                  `${The} turns away and reaches for something.`,
                  `${The} moves a hand toward a pocket.`,
                  `${The} reaches toward his waistband.`,
                  `${The}'s hand disappears from view.`,
                  `${The} reaches for an object the officer cannot see.`,
                ]),
              ),
            }),
    });
  if (reach)
    hl.push({
      t: reach.t,
      ...whose(reach),
      dur: 2.2,
      target: 'hand',
      color: YELLOW,
      label: exit ? `${Who} reaches into vehicle` : `${Who} reaches`,
    });
  const shown = first('reveal');
  const revAt =
    shown && firstSeen(rec, opts.level, shown, (d) => d.gunOut || !!d.knifeOut || d.phoneOut, Infinity);
  const rev = shown && revAt !== null ? { ...shown, t: revAt! } : undefined;
  if (rev)
    fz.push(
      rev.item === 'knife'
        ? {
            t: rev.t + 0.35,
            ...whose(rev),
            target: 'hand',
            color: RED,
            label: 'KNIFE',
            text: S(rev, 'He turns back holding a kitchen knife, highlighted here.'),
          }
        : rev.item === 'gun'
          ? {
              t: rev.t + 0.35,
              ...whose(rev),
              target: 'hand',
              color: RED,
              label: 'HANDGUN',
              text: S(rev, 'He comes out holding a handgun, highlighted here.'),
            }
          : {
              t: rev.t + 0.35,
              ...whose(rev),
              target: 'hand',
              color: YELLOW,
              label: 'UNKNOWN OBJECT',
              text: S(
                rev,
                P('phone', [
                  'He comes out holding a dark object, highlighted here. It was later identified as a cell phone.',
                  'He brings out a dark object, highlighted here. It was later identified as a cell phone.',
                  'He turns back with a dark object, highlighted here. It was later identified as a cell phone.',
                  'He produces an object, highlighted here. The object was later identified as a cell phone.',
                  'He is holding something dark, highlighted here. Investigators later determined it was a cell phone.',
                ]),
              ),
            },
    );
  if (rev)
    hl.push({
      t: rev.t,
      ...whose(rev),
      dur: 2.6,
      target: 'hand',
      color: rev.item === 'phone' ? YELLOW : RED,
      label:
        rev.item === 'knife'
          ? 'Knife visible'
          : rev.item === 'gun'
            ? 'Handgun visible'
            : 'Object later identified as a cell phone',
    });
  const os = ev.filter(
    (e): e is Extract<SimEvent, { type: 'shot' }> => e.type === 'shot' && e.by === 'officer',
  );
  // Rounds fired at raccoons are not rounds fired at her.
  const k9 = ev.find(
    (e): e is Extract<SimEvent, { type: 'k9Hit' }> => e.type === 'k9Hit' && e.from === 'officer' && !e.body,
  );
  if (k9) {
    const did =
      k9.by === 'car' ? 'runs over' : k9.by === 'taser' ? 'tases' : k9.by === 'punch' ? 'hits' : 'shoots';
    vo.push({ t: k9.t, text: `The officer ${did} the police dog. The dog is a sergeant.` });
  }
  // The drones: each wave, the first one that lands on the officer, and how it came out.
  for (const w of ev)
    if (w.type === 'swarmWave')
      vo.push({
        t: w.t,
        text: [
          'Drones approach the building.',
          'A second wave arrives.',
          'A third wave arrives. Some are carrying something.',
          'The last wave arrives.',
        ][w.n - 1]!,
      });
  const flattened = first('swarmHurt');
  if (flattened) vo.push({ t: flattened.t, text: 'A drone finds the officer.' });
  const stood = first('swarmEnd');
  if (stood)
    vo.push({
      t: stood.t,
      text: stood.held
        ? 'The building stays online.'
        : 'The data center goes dark. Water returns to the rest of the town.',
    });
  const vermin = os.find((e) => e.critter && !ev.some((x) => x.type === 'k9Hit' && x.t === e.t));
  if (vermin)
    vo.push({
      t: vermin.t,
      text: `The officer opens fire on the ${ev.some((x) => x.type === 'swarmWave') ? 'drones' : 'raccoons'}.`,
    });
  const s0 = os.find((e) => !e.critter);
  if (s0) {
    const burst = os.filter((e) => !e.critter && e.t >= s0.t && e.t - s0.t < 4).length;
    const dist = distanceAt(rec, s0.t);
    fz.push({
      t: s0.t,
      target: 'chest',
      color: WHITE,
      label: 'FIRST ROUND FIRED',
      text: `The officer fires ${burst === 1 ? 'one round' : `${burst} rounds`}.${s0.justified ? '' : ` At this moment, no weapon is visible in ${the}'s hands.`}`,
    });
    fz.push({
      t: s0.t,
      target: null,
      color: WHITE,
      label: 'ANGLE 2 · 3D RECONSTRUCTION FROM INCIDENT LOG',
      orbit: { dist, shot: s0 },
      text: `Reconstruction: when the first round was fired, the officer and ${the} were about ${feet(dist)} feet apart.`,
    });
  }
  let lastShot = -9;
  for (const e of ev)
    // A round at a raccoon or a drone is not a round at him.
    if (e.type === 'shot' && !e.critter && e.t - lastShot > 0.6) {
      lastShot = e.t;
      hl.push(
        e.by === 'officer'
          ? { t: e.t, dur: 1.2, target: 'chest', color: WHITE, label: 'Officer fires' }
          : { t: e.t, dur: 1.2, target: 'hand', color: RED, label: `${Who} fires` },
      );
    }
  const ds = first('shot', (e) => e.by === 'driver');
  if (ds)
    fz.push({
      t: ds.t,
      target: 'hand',
      color: RED,
      label: `${WHO} FIRES`,
      text: `${The} fires at the officer.`,
    });
  const st = first('stab', (e) => e.hit);
  if (st)
    fz.push({
      t: st.t + 0.1,
      target: 'hand',
      color: RED,
      label: `${WHO} ATTACKS`,
      text: `${The} slashes at the officer with the knife.`,
    });
  const tz = first('tased');
  if (tz)
    fz.push({
      t: tz.t + 0.4,
      target: 'chest',
      color: YELLOW,
      label: 'TASER DEPLOYED',
      text: S(
        tz,
        ev.some((e) => e.type === 'flag' && e.name === 'onFire' && Math.abs(e.t - tz.t) < 1)
          ? `The officer deploys a taser beside a gas pump, and ${the} catches fire.`
          : `The officer deploys a taser, and ${the} falls to the ground.`,
      ),
    });
  const fl = first('flee');
  if (fl)
    vo.push({
      t: fl.t,
      text: S(
        fl,
        fl.car
          ? `${The} leaves at speed.`
          : P('flee', [
              `${The} runs.`,
              `${The} bolts and runs.`,
              `${The} takes off on foot.`,
              `${The} flees on foot, ending the conversation.`,
              `${The} leaves at speed.`,
              `${The} chooses to run.`,
            ]),
      ),
    });
  const hid = first('hide');
  if (hid) vo.push({ t: hid.t, text: P('hide', HIDE_LINES) });
  const td = first('takedown', (e) => e.ok);
  if (td) vo.push({ t: td.t, text: S(td, `The officer takes ${the} to the ground.`) });
  const dn = first('down');
  if (dn)
    fz.push({
      t: dn.t + 1.2,
      target: 'chest',
      color: WHITE,
      label: `${WHO} STRUCK`,
      text: S(dn, dn.dead ? `${The} is struck and falls.` : `${The} is struck and goes down.`),
    });
  const dr = first('drop');
  if (dr)
    vo.push({
      t: dr.t,
      text: dr.item === 'knife' ? 'The knife falls to the floor.' : 'The handgun falls to the ground.',
    });
  const od = first('officerDown');
  if (od)
    fz.push({
      t: od.t + 0.3,
      target: null,
      color: WHITE,
      ...(felledByRaccoons(ev)
        ? { label: 'OFFICER OVERRUN', text: 'The officer is overrun by raccoons and goes down.' }
        : { label: 'OFFICER STRUCK', text: 'The officer is struck and goes down.' }),
    });
  const ai = first('aid');
  if (ai)
    vo.push({
      t: ai.t,
      text:
        scene === 'welfare' || scene === 'slumped' || rec.needsAid
          ? P('aid', [
              `The officer finds ${the} in need of help, requests emergency medical services and begins first aid.`,
              'The officer calls for an ambulance and starts first aid.',
              'The officer radios for medics and begins first aid.',
              `The officer requests an ambulance and starts working on ${the}.`,
              'The officer calls it in and begins first aid, as trained.',
            ])
          : P('aid', [
              'The officer requests emergency medical services and begins first aid.',
              'The officer calls for medical help and begins first aid.',
              'The officer renders aid. The department would like that noted.',
              'The officer requests an ambulance and begins first aid.',
              'The officer begins first aid, promptly, according to the officer.',
            ]),
    });
  const ea = first('emsArrived');
  if (ea)
    vo.push({
      t: ea.t,
      text: P('ems', [
        `An ambulance arrives at ${clock(ea.t)}.`,
        `Paramedics arrive at ${clock(ea.t)}.`,
        `Medics reach the scene at ${clock(ea.t)}.`,
        `At ${clock(ea.t)}, emergency medical services arrive.`,
        `The ambulance pulls up at ${clock(ea.t)}.`,
      ]),
    });
  const et = first('emsTransport');
  if (et)
    vo.push({
      t: et.t,
      text:
        et.patient === 'driver'
          ? `${The} is taken to hospital by ambulance.`
          : 'The injured bystander is taken to hospital by ambulance.',
    });
  const eb = first('emsBoom');
  if (eb)
    vo.push({
      t: eb.t + 1.2,
      text: P('emsBoom', [
        `At ${clock(eb.t)}, the ambulance explodes. The department says this is unrelated.`,
        `The ambulance explodes at ${clock(eb.t)}. Its cause is listed as "ambulance".`,
        `At ${clock(eb.t)}, the ambulance explodes. It was due for service in March.`,
      ]),
    });
  const cf = first('cuffed');
  if (cf) {
    vo.push({
      t: cf.t,
      text: S(
        cf,
        P('cuffed', [
          `${The} is taken into custody at ${clock(cf.t)}.`,
          `At ${clock(cf.t)}, ${the} is handcuffed.`,
          `At ${clock(cf.t)}, ${the} is placed in handcuffs.`,
          `${The} is detained at ${clock(cf.t)}.`,
          `Custody is established at ${clock(cf.t)}.`,
        ]),
      ),
    });
    hl.push({ t: cf.t, dur: 2, target: 'hand', color: WHITE, label: `${Who} handcuffed` });
  }

  // Plan 13 step 13: fists, grabs, wildcards, bystanders, shootouts and the climb get their lines.
  const punch = first('punch', (e) => e.by === 'officer' && e.phase === 'land' && e.hit);
  if (punch)
    vo.push({
      t: punch.t,
      text: punch.compliant
        ? S(
            punch,
            P('punchBad', [
              `The officer delivers a closed-fist strike to ${the}, who had already stopped resisting.`,
              `The officer punches ${the}, who was, at that moment, complying.`,
              `The officer throws a punch. ${The} had his hands up. The department is reviewing the wind-up.`,
            ]),
          )
        : P('punch', [
            'The officer delivers a single closed-fist strike, with a full wind-up.',
            'The officer throws a looping punch. It lands.',
            'The officer uses a hand strike, as described in no training manual.',
            'The officer winds up like a pitcher and connects.',
          ]),
    });
  const sv = first('shove', (e) => e.hit > 0);
  if (sv) vo.push({ t: sv.t, text: 'The officer creates distance with a two-handed push.' });
  const gr = first('grab', (e) => e.phase === 'win' || e.phase === 'lose');
  if (gr)
    fz.push(
      gr.phase === 'lose'
        ? {
            t: gr.t + 0.3,
            target: 'hand',
            color: RED,
            label: 'WEAPON TAKEN',
            text: `${The} grabs the officer's weapon and wins the struggle for it.`,
          }
        : {
            t: gr.t + 0.3,
            target: 'hand',
            color: YELLOW,
            label: 'WEAPON RETAINED',
            text: `${The} grabs for the officer's weapon. The officer keeps it.`,
          },
    );
  const WILD_LINES: Record<string, [string, string, string]> = {
    fakeQuit: ['FAKE SURRENDER', `${The} appears to give up. One hand never comes all the way up.`, ''],
    secondGun: [
      'SECOND WEAPON',
      `${The} goes for a second handgun, kept in an ankle holster.`,
      'The search turns up a second handgun in an ankle holster.',
    ],
    tough: [
      'UNUSUALLY TOUGH',
      `${The} shrugs off hits that would stop most people. He is not wearing a shirt.`,
      '',
    ],
    playsDead: [
      'NOT DEAD',
      `${The}, believed down, gets back up.`,
      `${The} was pretending. The officer cuffs him anyway.`,
    ],
    friend: [
      'SECOND PERSON',
      'A friend of the suspect moves in behind the officer.',
      'The officer orders a bystander back. They go.',
    ],
    runsForWeapon: [
      'RUNS FOR WEAPON',
      `${The} runs for a baseball bat on the ground.`,
      'The officer gets to the bat first.',
    ],
  };
  const wf = first('wildcard', (e) => e.phase === 'fire');
  const wl = wf && WILD_LINES[wf.id];
  if (wf && wl)
    fz.push({
      t: wf.t + 0.4,
      target: 'chest',
      color: wf.id === 'tough' ? YELLOW : RED,
      label: wl[0],
      text: S(wf, wl[1]),
    });
  const wcn = first('wildcard', (e) => e.phase === 'countered');
  const wcl = wcn && WILD_LINES[wcn.id];
  if (wcn && wcl?.[2]) vo.push({ t: wcn.t, text: S(wcn, wcl[2]) });
  const iv = first('intervene', (e) => e.phase !== 'back');
  if (iv)
    vo.push({
      t: iv.t,
      text:
        iv.phase === 'fetch'
          ? 'A bystander leaves the scene, announcing plans to get a gun.'
          : P('intervene', [
              'A bystander, upset by what just happened, intervenes.',
              'A member of the public steps in with opinions about the use of force.',
              'A bystander decides to get involved.',
            ]),
    });
  const sh = first('shooter', (e) => e.phase === 'surrender' || e.phase === 'flee' || e.phase === 'charge');
  if (sh)
    vo.push({
      t: sh.t,
      text:
        sh.phase === 'surrender'
          ? 'Out of ammunition, the shooter gives up.'
          : sh.phase === 'flee'
            ? 'Out of ammunition, the shooter runs.'
            : 'Out of ammunition, the shooter charges the officer.',
    });
  const mt = first('mantle');
  if (mt) vo.push({ t: mt.t, text: 'The officer climbs. The footage is unflattering.' });

  // Stopping the video is for the moments that matter. Someone getting out of a car is said over
  // the moving footage whenever there is anything better to stop for, and so is whatever is left
  // over once the video has stopped MAX_FREEZES times (a reach goes before a weapon or a shot does).
  const inTime = fz.filter((f) => f.t <= rec.duration);
  const weight = (f: Draft) => (f.label === 'DRIVER EXITS VEHICLE' ? 0 : / REACHES/.test(f.label) ? 1 : 2);
  const big = inTime.some((f) => weight(f) > 0);
  const ranked = [...inTime]
    .filter((f) => !big || weight(f) > 0)
    .sort((a, b) => weight(b) - weight(a) || a.t - b.t)
    .slice(0, MAX_FREEZES);
  for (const f of inTime) if (!ranked.includes(f)) vo.push({ t: f.t, text: f.text });
  const freezes = ranked.sort((a, b) => a.t - b.t || fz.indexOf(a) - fz.indexOf(b)).map(hold);
  const dog = dogCut(
    rec,
    freezes.filter((f) => weight(f) > 0).map((f) => f.t),
  );
  if (dog) vo.push({ t: dog.cut[0], text: P('dogCam', DOG_LINES[dog.kind]) });
  const summary = summaryLines(rec, review);
  const news = headlineFor(review);
  const press = pressStatement(rec, review, P);
  const outroText = `${summaryLead(scene, review, P, burned(rec))} ${summary.join(' ')} ${press.spoken} Local coverage: ${news.headline}. This video was generated from the incident log of a game session.`;
  const slow = freezes
    .filter((f) => !f.orbit)
    .map((f): [number, number] => [Math.max(0, f.t - SLOW_LEAD), f.t])
    .reduce<[number, number][]>((out, w) => {
      const last = out[out.length - 1];
      if (last && w[0] <= last[1]) last[1] = Math.max(last[1], w[1]);
      else out.push(w);
      return out;
    }, []);
  const seen = new Map<SimEvent, SimEvent | null>();
  if (reached) seen.set(reached, reach ?? null);
  if (shown) seen.set(shown, rev ?? null);
  return {
    duration: rec.duration,
    ...buildTimeline(rec, seen),
    highlights: hl.filter((h) => h.t <= rec.duration).sort((a, b) => a.t - b.t),
    slow,
    dashCuts: clearOf(dashCuts(rec), dog?.cut),
    secCuts: clearOf(secCuts(rec), dog?.cut),
    ...(dog ? { dogCut: dog.cut } : {}),
    ...(rec.officers && rec.officers.length > 1
      ? {
          // The cut to a partner goes with the moment the weapon is seen, not when it came out.
          camCuts: partnerCuts(
            {
              ...rec,
              events: ev.map((e) => (e === shown && rev ? rev : e)).sort((a, b) => a.t - b.t),
            },
            opts.level,
          ),
        }
      : {}),
    intro: { text: introText, hold: Math.min(INTRO_CARD_S, Math.max(4, speechSecondsLong(introText))) },
    freezes,
    voiceovers: vo.filter((v) => v.t <= rec.duration).sort((a, b) => a.t - b.t),
    ...highlightCut(rec, freezes, dog?.cut),
    summary,
    press: press.lines,
    news: { paper: news.paper, headline: news.headline, sub: news.sub },
    outro: { text: outroText, hold: speechSecondsLong(outroText) },
    clock: rec.clock,
    ...(jumps.length ? { clockJumps: jumps } : {}),
    shots: ev.flatMap((e) => (e.type === 'shot' ? [{ t: e.t, by: e.by }] : [])),
  };
}

/** Which suspect an event is about, for the ring drawn round them. */
const whose = (e: { si?: number }): { si?: number } => (e.si ? { si: e.si } : {});

/** It has to stay in the picture this long to count as seen, not flash by in a gap. */
const SEEN_S = 0.3;
/** A swinging arm hides it for a moment now and then: that does not start the count again. */
const GAP_S = 0.15;

/**
 * When a bodycam first has the suspect's hand in the picture, from the event on, while `held` is true of them.
 * Null when none ever does. Without a level there is nothing to look through: the event's own time.
 * Any officer's camera counts on a co-op call, so everybody watching together gets the same video.
 */
function firstSeen(
  rec: Recording,
  level: Level | undefined,
  e: { t: number; si?: number },
  held: (d: Frame['driver']) => boolean,
  until: number,
): number | null {
  if (!level) return e.t;
  let since: number | null = null;
  let last = 0;
  let out = false;
  for (const f of rec.frames) {
    if (f.t < e.t) continue;
    const d = e.si ? f.extras?.[e.si - 1] : f.driver;
    const has = !!d && held(d);
    // Dropped or taken off them: there is nothing left to see.
    if (out && !has) return null;
    out ||= has;
    const sees = has && [f.officer, ...(f.others ?? [])].some((o) => bodycamSees(level, f, o, d, 'hand'));
    if (sees) {
      since ??= f.t;
      last = f.t;
    } else if (since !== null && f.t - last > GAP_S) since = null;
    if (sees && since !== null && f.t - since >= SEEN_S - 1e-6) return since;
    if (f.t > until && since === null) return null;
  }
  return null;
}

/** Merges overlapping [a, b] stretches (sorted by start). */
function merge(list: [number, number][]): [number, number][] {
  const out: [number, number][] = [];
  for (const w of [...list].sort((a, b) => a[0] - b[0])) {
    const last = out[out.length - 1];
    if (last && w[0] <= last[1]) last[1] = Math.max(last[1], w[1]);
    else out.push([w[0], w[1]]);
  }
  return out;
}
const span = (list: [number, number][]) => list.reduce((s, [a, b]) => s + b - a, 0);

/**
 * Which footage the video plays (`windows`, at 1x) and which it jumps over (`skips`). Action and
 * freeze frames always stay, with the talk that leads up to them and the opening exchange; other
 * talk stays while the cut is under CUT_TARGET_S, earliest first. Short gaps play at 4x instead.
 */
function highlightCut(
  rec: Recording,
  freezes: Freeze[],
  dog?: [number, number],
): { windows: [number, number][]; skips: [number, number][] } {
  const end = rec.duration;
  const actions = rec.events.filter((e) => ACTION.includes(e.type)).map((e) => e.t);
  const must: [number, number][] = [
    [0, 3.5],
    [Math.max(0, end - 3), end],
    ...actions.map((t): [number, number] => [t - 2.5, t + 3]),
    ...freezes.map((f): [number, number] => [f.t - 2.5, f.t + 1]),
    ...(dog ? [dog] : []),
  ];
  const talk = rec.events.filter((e) => TALK.includes(e.type));
  const firstTalk = talk.slice(0, 4).map((e) => e.t);
  const leadUp = (t: number) => actions.some((a) => a >= t && a - t <= LEAD_UP_S);
  const optional: [number, number][] = [];
  for (const e of talk) {
    // People are heard in the video, so the footage stays until the line is said.
    const said = 'dur' in e && e.dur ? e.dur + 0.3 : 0;
    const w: [number, number] = [e.t - 1, e.t + Math.max(said, e.type === 'radio' ? 4 : 2.6)];
    if (leadUp(e.t) || firstTalk.includes(e.t)) must.push(w);
    else optional.push(w);
  }
  let keep = merge(must);
  for (const w of optional) {
    const next = merge([...keep, w]);
    if (span(next) > CUT_TARGET_S) break;
    keep = next;
  }
  keep = keep.map(([a, b]): [number, number] => [Math.max(0, a), Math.min(end, b)]);
  const skips: [number, number][] = [];
  let at = 0;
  for (const [a, b] of keep) {
    if (a - at >= MIN_SKIP_S) skips.push([at, a]);
    at = Math.max(at, b);
  }
  if (end - at >= MIN_SKIP_S) skips.push([at, end - 0.01]);
  return { windows: keep, skips };
}

/** Seconds of footage left after the skips (before speed changes). */
export const cutFootage = (plan: VideoPlan): number => plan.duration - span(plan.skips);

/** Other cameras' cuts end where the dog's begins, and are left out when that leaves only a flash. */
const clearOf = (cuts: [number, number][], dog?: [number, number]): [number, number][] =>
  dog
    ? cuts
        .map(([a, b]): [number, number] => (b > dog[0] && a < dog[1] ? [a, dog[0]] : [a, b]))
        .filter(([a, b]) => b - a >= 1.1)
    : cuts;

/** Wide dashcam shots: the car-door arrival (or the start of the call), and a foot chase leaving the bodycam's view. */
function dashCuts(rec: Recording): [number, number][] {
  const out: [number, number][] = [];
  const exit = rec.events.find((e) => e.type === 'carExit');
  out.push(exit ? [exit.t, exit.t + 3.5] : [0, 3.2]);
  const flee = rec.events.find((e) => e.type === 'flee');
  if (flee && distanceAt(rec, flee.t + 2) > 6) out.push([flee.t + 0.8, flee.t + 5]);
  return out.filter(([a]) => a < rec.duration);
}

/** Events a security camera is worth cutting to, and how many cuts a call gets at most. */
const SEC_EVENTS: readonly SimEvent['type'][] = ['shot', 'taser', 'stab', 'flee', 'officerFell'];
const SEC_MAX = 3;

/** Security-camera cutaways: a few seconds around the call's first few big moments, away from the dash cuts. */
export function secCuts(rec: Recording): [number, number][] {
  const dash = dashCuts(rec);
  const out: [number, number][] = [];
  for (const e of rec.events) {
    if (out.length >= SEC_MAX) break;
    if (!SEC_EVENTS.includes(e.type) || e.t >= rec.duration) continue;
    const cut: [number, number] = [Math.max(0, e.t - 0.6), Math.min(rec.duration, e.t + 2.6)];
    const clash = (w: [number, number]) => cut[0] < w[1] + 4 && w[0] < cut[1] + 4;
    if (dash.some(clash) || out.some(clash)) continue;
    out.push(cut);
  }
  return out;
}

/** The skip `t` falls in, if any: the player jumps to its end. */
export const skipAt = (plan: VideoPlan, t: number): [number, number] | undefined =>
  plan.skips.find(([a, b]) => t >= a && t < b);

/** Real seconds added by slow motion (an upper bound for the whole video's length). */
export const slowExtra = (plan: VideoPlan): number =>
  plan.slow.reduce((s, [a, b]) => s + (b - a) * (1 / SLOW_MO - 1), 0);

/** Playback speed: slow motion just before a freeze, real time near anything notable, 4x through quiet stretches. */
export function speedAt(plan: VideoPlan, t: number): number {
  if (skipAt(plan, t)) return 4;
  if (plan.slow.some(([a, b]) => t >= a && t < b)) return SLOW_MO;
  const run = plan.pursuit?.find(([a, b]) => t >= a && t < b);
  if (run)
    return t < run[0] + 3 || t >= run[1] - 3 || plan.windows.some(([a, b]) => t >= a && t <= b) ? 1 : 1.5;
  return plan.windows.some(([a, b]) => t >= a && t <= b) ? 1 : 4;
}
