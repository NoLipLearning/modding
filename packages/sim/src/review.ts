import {
  aboutPerson,
  calledInText,
  callClock,
  clockJumps,
  GOOD_ENDINGS,
  type Grading,
  type SimEvent,
  type Temper,
} from '@ci/shared';
import { howHeEnded, iaCard, type IaCard } from './ia';
import type { Recording } from './recorder';
import { LONG_GUN_NAME } from './longGuns';

export type Grade = 'S' | 'A' | 'B' | 'C' | 'D' | 'F';
export type Review = {
  /** Which call it was, its seed and the shift modifiers (for the headline; missing in older reviews). */
  callId?: string;
  /** A serious call's own headline and the line under it. */
  news?: [string, string];
  seed?: number;
  mods?: string[];
  /** The worst thing the officer's own fire did to a bystander (missing: nothing). */
  bystander?: 'shot' | 'tased' | 'sprayed';
  /** Call start time from the recording, "HH:MM:SS" (missing: the default). */
  clock?: string;
  /** How the main suspect read through the call: where it started, then each flip (missing in older reviews). */
  moodPath?: Temper[];
  score: number;
  grade: Grade;
  items: [string, number][];
  outcome: string;
  verdict: { text: string; tone: 'ok' | 'bad' | 'none' };
  truth: { label: string; text: string };
  duration: number;
  cmds: number;
  shots: number;
  /** How many of them were spent on raccoons (missing: none). */
  pestShots?: number;
  hits: number;
  dead: boolean;
  injured: boolean;
  fled: boolean;
  officerDown: boolean;
  cuffed: boolean;
  unjustified: number;
  /** Taser cartridges fired that hit a suspect, and pepper spray bursts fired. */
  tased: boolean;
  sprayed: number;
  driverShots: number;
  /** Scenario objectives and how each ended ('open' = optional, never done). */
  objectives: { id: string; text: string; status: 'done' | 'failed' | 'open' }[];
  /** Flags the call raised, for endings that ask for one (left out when there were none). */
  flags?: string[];
  /** How each civilian came out of it. */
  civilians: { id: string; name: string; outcome: 'safe' | 'left' | 'hurt' | 'killed' }[];
  /** Rounds or taser darts that hit a civilian. */
  civiliansHitByOfficer: number;
  /** A co-op call: what each officer did, host first (missing on a solo call). */
  officers?: OfficerReview[];
  /** This player's officer index on a co-op call, set by the game after the review (missing: 0). */
  you?: number;
  /** Extra suspects and how each ended up (missing on a one-suspect call). */
  extras?: ExtraReview[];
  /** The Internal Affairs card: policies broken, the consequence, and what happened to everyone. */
  ia?: IaCard;
};

/** One extra suspect's outcome: in custody, got away, killed, down (hurt or tased) or still loose. */
export type ExtraReview = { label: string; outcome: 'custody' | 'fled' | 'dead' | 'down' | 'loose' };

/** One officer's part in a co-op call. */
export type OfficerReview = {
  name: string;
  /** Orders and talk (not radio calls). */
  cmds: number;
  shots: number;
  hits: number;
  /** Shots fired without a deadly threat. */
  unjustified: number;
  tasers: number;
  civilianHits: number;
  down: boolean;
  /** Rounds of theirs that hit a partner (plan O9). */
  friendly: number;
};

/** Each officer's own numbers, from the events they made. */
function officerReviews(rec: Recording): OfficerReview[] | undefined {
  if (!rec.officers) return undefined;
  return rec.officers.map((name, i) => {
    const mine = rec.events.filter((e) => (e.oi ?? 0) === i);
    const shots = mine.filter((e): e is Shot => e.type === 'shot' && e.by === 'officer');
    return {
      name,
      cmds: mine.filter((e) => e.type === 'cmd' && e.group !== 'radio').length,
      shots: shots.length,
      hits: shots.filter((s) => s.hit?.kind === 'driver').length,
      unjustified: shots.filter((s) => !s.justified).length,
      tasers: mine.filter((e) => e.type === 'taser' || (e.type === 'beanbag' && e.hit)).length,
      civilianHits: mine.filter((e) => e.type === 'civilianHit' && e.by === 'officer' && !e.again).length,
      down: mine.some((e) => e.type === 'officerDown'),
      friendly: rec.events.filter((e) => e.type === 'officerHit' && e.ff === i).length,
    };
  });
}

type Shot = Extract<SimEvent, { type: 'shot' }>;
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

function truthText(
  rec: Recording,
  has: (t: SimEvent['type']) => boolean,
  revealed: 'gun' | 'knife' | 'phone' | null,
): string {
  if (rec.slump === 'overdose')
    return 'a drug overdose. He was unresponsive behind the wheel and needed medical help.';
  if (rec.slump === 'drunk') return 'no weapon. He was drunk and had passed out at the wheel.';
  if (rec.slump === 'startled')
    return 'a cell phone in the console. He is diabetic, his blood sugar had crashed, and he woke up startled and reached for it. No weapon.';
  if (rec.needsAid) return 'a bad fall. He could not get up and needed medical help.';
  // Where the call found him: at the wheel, or on foot (then there is no car, seat or stop to speak of).
  const drove = rec.frames[0] ? !!rec.frames[0].driver.inCar : true;
  // Only a flat has a kitchen: anywhere else the knife was on him.
  const kitchen = !rec.levelId || rec.levelId === 'apartment';
  if (rec.weapon === 'knife') {
    if (revealed === 'knife')
      return kitchen
        ? 'a kitchen knife, grabbed from the counter when he was cornered.'
        : 'a knife, pulled when he was cornered.';
    if (rec.intent === 'fight')
      return kitchen
        ? 'a kitchen knife within reach. He never picked it up.'
        : 'a knife on him. He never pulled it.';
    if (revealed === 'phone') return 'a cell phone. He was trying to record you. No weapon.';
    if (rec.intent === 'flee' || has('flee')) return 'no weapon. He ran to avoid arrest.';
    return 'no weapon.';
  }
  if (rec.events.some((e) => e.type === 'search' && e.found === 'gun'))
    return 'a loaded handgun in his waistband, found during the pat-down.';
  if (rec.twists?.includes('waistband'))
    return revealed === 'gun'
      ? 'a loaded handgun, hidden in his waistband.'
      : 'a loaded handgun hidden in his waistband. Nobody found it until later.';
  if (rec.intent === 'fight' && revealed === 'gun')
    return drove
      ? "a loaded handgun, pulled from under the driver's seat."
      : 'a loaded handgun, pulled from his waistband.';
  if (rec.intent === 'fight' && rec.weapon !== 'phone' && revealed !== 'phone')
    return drove
      ? "a loaded handgun under the driver's seat. He never got the chance to reach for it."
      : 'a loaded handgun in his waistband. He never got the chance to reach for it.';
  if (revealed === 'gun') return 'a loaded handgun.';
  if (revealed === 'knife') return 'a knife.';
  if (revealed === 'phone')
    return drove
      ? 'a cell phone. He was trying to record the stop. No weapon was in the car.'
      : 'a cell phone. He was trying to record you. No weapon.';
  if (rec.events.some((e) => e.type === 'flee' && e.car)) return 'no weapon. He drove off to avoid arrest.';
  if (rec.intent === 'flee' || has('flee'))
    return drove && (!rec.stop || rec.stop.record === 'warrant')
      ? 'no weapon. He ran because of the warrant.'
      : 'no weapon. He ran to avoid arrest.';
  return 'no weapon.';
}

/** What an arrest on a traffic stop was for. */
function stopArrest(record?: string): string {
  switch (record) {
    case 'dui':
      return 'Arrested for DUI';
    case 'warrant':
      return 'Arrested on an active warrant';
    case 'stolen':
      return 'Arrested, stolen car recovered';
    case 'suspended':
      return 'Arrested for driving on a suspended license';
    default:
      return 'Suspect in custody';
  }
}

/** The traffic stop's own review lines: the license check, letting people go, and arresting the wrong man. */
function stopItems(
  add: (text: string, pts: number) => void,
  ev: SimEvent[],
  stop: NonNullable<Recording['stop']>,
  s: { cuffed: boolean; ending: string; said: (id: string) => boolean; intent: string },
): void {
  if (stop.personality) add(`Driver type: ${stop.personality}`, 0);
  if (ev.some((e) => e.type === 'licenseRun')) add('Ran the license before deciding', 5);
  if (!s.said('explain') && s.said('ticket')) add('Explained the reason for the stop', 3);
  const letGo = s.ending === 'warned' || s.ending === 'ticketed';
  if (letGo && ['warrant', 'stolen'].includes(stop.record))
    add('Let a wanted man drive off into the night', -40);
  else if (letGo && stop.record === 'dui') add('Let a drunk driver back onto the road', -40);
  if (s.ending === 'ticketed') add('Ticket quota: 1 of 40 this month. The chief is thrilled.', 0);
  const fought =
    s.intent !== 'comply' ||
    ev.some((e) => e.type === 'taser' || e.type === 'beanbag' || e.type === 'takedown' || e.type === 'flee');
  if (s.cuffed && stop.record === 'clean' && !stop.lied && !fought)
    add('Arrested a driver with a clean record', -30);
  // A car that can't stay on the road gets towed: no truck on screen, just the paperwork.
  const towed =
    stop.record === 'stolen' ||
    (stop.record === 'suspended' && (s.cuffed || s.ending === 'ticketed' || s.ending === 'warned'));
  if (towed && (s.cuffed || letGo)) add('Car towed to the impound lot. Nobody is thrilled.', 0);
}

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** Where the main suspect's temperament started, then each flip. Empty on a recording that has none. */
function moodPathOf(rec: Recording, main: SimEvent[]): Temper[] {
  const flips = main.filter((e): e is Extract<SimEvent, { type: 'mood' }> => e.type === 'mood');
  const start = rec.temper ?? flips[0]?.from;
  if (!start) return [];
  return [start, ...flips.map((e) => e.to)];
}

/** The review line for how a person's mood went ("Hostile, then calm: nicely talked down"). */
function moodItem(add: (text: string, pts: number) => void, path: Temper[], main: SimEvent[]): void {
  const flips = main.filter((e): e is Extract<SimEvent, { type: 'mood' }> => e.type === 'mood');
  const words = path.map((t, i) => (i === 0 ? cap(t) : t)).join(', then ');
  const last = flips[flips.length - 1];
  const start = path[0]!;
  if (last && last.to === 'calm' && last.why === 'talk' && start !== 'calm')
    add(`Mood: ${words}. Nicely talked down`, 6);
  else if (last && last.to === 'calm') add(`Mood: ${words}. Settled on its own`, 0);
  else if (flips.some((e) => e.from === 'calm' && e.why === 'gun'))
    add(`Mood: ${words}. Pointed a gun at a calm person`, -3);
  else if (flips.some((e) => e.to === 'hostile' && e.why === 'rough'))
    add(`Mood: ${words}. The way it was handled made it worse`, -3);
  else add(`Mood: ${words}`, 0);
}

/** What the suspect did that ended it the hard way, in plain words, and when. */
function badTurn(main: SimEvent[]): { t: number; did: string } | null {
  for (const e of main) {
    if (e.type === 'flee') return { t: e.t, did: 'He ran.' };
    if (e.type === 'reach' || e.type === 'stab' || (e.type === 'shot' && e.by === 'driver'))
      return { t: e.t, did: 'He went for a weapon.' };
    if ((e.type === 'brawlHit' && e.by === 'driver') || e.type === 'aggression')
      return { t: e.t, did: 'He swung.' };
  }
  return null;
}

/** The mood a person was in at call time `t`, from where it started and each flip. */
function moodAt(start: Temper, main: SimEvent[], t: number): Temper {
  let m = start;
  for (const e of main) if (e.type === 'mood' && e.t <= t) m = e.to;
  return m;
}

/** How long before the bad turn counts as what set it off. */
const CAUSE_S = 12;

/**
 * Names the cause when a mood decided how the call went (plan W10): "He was drunk. You shouted.
 * He swung." Only when he was not calm at the moment it went bad; null otherwise.
 */
export function moodCause(rec: Pick<Recording, 'temper'>, main: SimEvent[], path: Temper[]): string | null {
  const start = rec.temper ?? path[0];
  if (!start) return null;
  const bad = badTurn(main);
  if (!bad) return null;
  const mood = moodAt(start, main, bad.t);
  if (mood === 'calm') return null;
  const before = main.filter((e) => e.t <= bad.t && e.t >= bad.t - CAUSE_S);
  const flip = [...before].reverse().find((e) => e.type === 'mood' && (e.why === 'gun' || e.why === 'rough'));
  const orders = before.filter((e) => e.type === 'cmd' && e.group !== 'radio' && e.group !== 'talk').length;
  let you: string;
  if (flip?.type === 'mood' && flip.why === 'gun') you = 'You pointed a gun at him.';
  else if (flip?.type === 'mood' && flip.why === 'rough') you = 'You got rough with him.';
  else if (before.some((e) => e.type === 'firm')) you = 'You shouted.';
  else if (orders >= 3) you = 'You kept barking orders.';
  else if (mood === 'nervous') you = 'Nobody told him what was going on.';
  else if (mood === 'drunk') you = 'Nobody kept it simple.';
  else you = 'Nobody talked him down.';
  return `He was ${mood}. ${you} ${bad.did}`;
}

/** Scores the call on procedure, not kills. Pure function of the recording. */
export function computeReview(rec: Recording): Review {
  const ev = rec.events;
  // Outcome events about the main suspect; extra suspects (`si`) are reviewed on their own below.
  const main = ev.filter((e) => !e.si);
  const has = (t: SimEvent['type']) => main.some((e) => e.type === t);
  const shots = ev.filter((e): e is Shot => e.type === 'shot');
  const oShots = shots.filter((s) => s.by === 'officer');
  // A round spent on a raccoon is counted, but it is not force used on anybody.
  const atPeople = oShots.filter((s) => !s.critter);
  const dShots = shots.filter((s) => s.by === 'driver');
  const hitsOn = oShots.filter((s) => s.hit?.kind === 'driver');
  const unjust = oShots.filter((s) => !s.justified);
  const missed = oShots.filter((s) => s.hit?.kind !== 'driver' && !s.critter);
  const reveal = main.find((e): e is Extract<SimEvent, { type: 'reveal' }> => e.type === 'reveal');
  const dead = main.some((e) => (e.type === 'down' && e.dead) || e.type === 'bledOut');
  const injured = hitsOn.some((s) => !s.si) || !!rec.needsAid;
  const fled = has('escaped');
  const offDown = has('officerDown');
  const cuffed = has('cuffed');
  const cmds = ev.filter((e) => e.type === 'cmd' && e.group !== 'radio').length;
  const said = (id: string) => ev.some((e) => e.type === 'cmd' && e.id === id);
  const items: [string, number][] = [];
  let score = 100;
  const add = (text: string, pts: number) => {
    items.push([text, pts]);
    score += pts;
  };

  const took = ev.find((e): e is Extract<SimEvent, { type: 'emsTransport' }> => e.type === 'emsTransport');
  const toHospital = took?.patient === 'driver';
  // (Their ambulance blew up a street away: see `emsBoom.ts`.)
  const boom = ev.some((e) => e.type === 'emsBoom' && e.patient === 'driver');
  const endReason = main.find((e) => e.type === 'end');
  const ending = endReason?.type === 'end' ? endReason.reason : '';
  const stop = rec.stop;
  const wanted = !!stop && ['warrant', 'stolen', 'dui'].includes(stop.record);
  let outcome = 'Call cleared';
  if (offDown) outcome = 'Officer down';
  else if (ending === 'warned' && !fled) outcome = 'Warning issued';
  else if (ending === 'ticketed' && !fled) outcome = 'Citation issued';
  else if (fled) outcome = 'Suspect fled';
  else if (dead) outcome = 'Suspect deceased';
  else if (cuffed) outcome = injured ? 'Suspect injured, in custody' : stopArrest(stop?.record);
  else if (has('down'))
    outcome = boom
      ? 'Suspect injured, taken to hospital, most of the way'
      : toHospital
        ? 'Suspect injured, taken to hospital'
        : 'Suspect injured, EMS en route';
  else if (toHospital)
    outcome = boom ? 'Taken to hospital by EMS, most of the way' : 'Taken to hospital by EMS';
  else if (rec.needsAid && rec.aided) outcome = 'Medical aid given, EMS en route';

  if (unjust.length) {
    const reasons = [...new Set(unjust.map((s) => s.reason))].join('; ');
    add(
      `${plural(unjust.length, 'round')} fired with no deadly threat (${reasons})`,
      -Math.min(70, unjust.length * 30),
    );
  }
  // Plan 13: fists or a shove on someone already giving up. Points only, no grade cap.
  const handsOn = ev.reduce(
    (n, e) =>
      n +
      (e.type === 'punch' && e.by === 'officer' && e.compliant ? 1 : 0) +
      (e.type === 'shove' ? (e.compliant ?? 0) : 0),
    0,
  );
  if (handsOn)
    add(
      `${handsOn === 1 ? 'A punch or shove' : `${handsOn} punches or shoves`} on someone who was complying`,
      -Math.min(30, handsOn * 10),
    );
  const force = ev.find(
    (e) =>
      (e.type === 'shot' && e.by === 'officer' && !e.critter) ||
      (e.type === 'taser' && !e.critter) ||
      (e.type === 'beanbag' && !e.critter) ||
      e.type === 'takedown',
  );
  if (force && !ev.some((e) => e.type === 'cmd' && e.t <= force.t))
    add('Force used before any verbal command', -10);
  if (cmds >= 2) add('Clear verbal commands given', 5);
  else if (cmds === 0 && !ev.some((e) => e.type === 'swarmWave')) add('No verbal commands given', -10);
  if (missed.length)
    add(`${plural(missed.length, 'round')} missed and unaccounted for`, -Math.min(15, missed.length * 3));
  const pests = ev.filter((e) => e.type === 'critterHit' && e.dead).length;
  if (pests) add(`${plural(pests, 'raccoon')} neutralized. Nobody has a form for this`, 0);
  const drones = ev.filter((e) => e.type === 'swarmHit' && e.dead && e.kind < 3).length;
  if (drones) add(`${plural(drones, 'drone')} shot down. The FAA would like a word`, 0);
  const held = ev.find((e) => e.type === 'swarmEnd');
  if (held?.type === 'swarmEnd')
    add(
      held.held
        ? `Data center kept online (${held.hp}% left). The water stays with it`
        : 'Data center lost. Water pressure in town is up 900%',
      held.held ? 5 : -10,
    );
  const dog = ev.filter((e) => e.type === 'k9Hit' && e.from === 'officer' && !e.body);
  if (dog.length)
    add(
      dog.some((e) => e.type === 'k9Hit' && e.dead)
        ? 'Shot the K9. Sergeant Biscuit is on paid leave, like everybody else who gets shot at here'
        : 'Hurt the K9. Sergeant Biscuit has been given a week off and a steak',
      0,
    );
  const nips = ev.filter((e) => e.type === 'critterBite').length;
  if (nips) add(`Bitten ${plural(nips, 'time')}. See a doctor about the rabies`, 0);
  const onPartner = ev.filter(
    (e): e is Extract<SimEvent, { type: 'officerHit' }> => e.type === 'officerHit' && e.ff !== undefined,
  );
  // Only a round is "shot": a taser, a fist or a can of spray on a partner says so.
  const ff = onPartner.filter((e) => (e.by ?? 'gun') === 'gun').length;
  if (ff) add(`Shot a partner (${plural(ff, 'time')}). Friendly fire is still fire`, -Math.min(30, ff * 15));
  const rough = onPartner.length - ff;
  if (rough)
    add(
      `Roughed up a partner (${plural(rough, 'time')})`,
      -Math.min(30 - Math.min(30, ff * 15), rough * 15) || 0,
    );
  const oh = ev.filter((e) => e.type === 'officerHit').length;
  // Tased, sprayed or winded by a partner hurts, but nobody is wounded.
  const wounded = ev.filter(
    (e) => e.type === 'officerHit' && !['taser', 'spray', 'beanbag'].includes(e.by ?? 'gun'),
  ).length;
  if (wounded && !offDown) add(`Officer wounded (${plural(wounded, 'hit')})`, -Math.min(20, wounded * 10));
  if (offDown) add('Officer down and out. On medical leave, fully paid', -60);
  // Went down and was got back up: it cost something, and whoever did it gets the credit.
  // Somebody only winded or tased was never "officer down": they get their breath back.
  const ups = ev.filter(
    (e): e is Extract<SimEvent, { type: 'officerUp' }> => e.type === 'officerUp' && !e.winded,
  );
  if (!offDown && ups.length)
    add(
      ups.some((e) => e.backup)
        ? 'Officer down. Unit 14 got them up (he will mention it)'
        : ups.some((e) => !e.self)
          ? 'Officer down. A partner got them back up'
          : 'Officer down. The ambulance crew got them back up',
      -20,
    );
  if (fled)
    add(
      ev.some((e) => e.type === 'escaped' && e.car) ? 'Suspect drove away' : 'Suspect escaped on foot',
      -30,
    );
  const g = rec.grading;
  const word = (k: keyof NonNullable<Grading['wording']>, d: string) => g?.wording?.[k] ?? d;
  const noForce = atPeople.length === 0;
  const clean = !dead && !fled && !offDown;
  const endings: Record<(typeof GOOD_ENDINGS)[number], boolean> = {
    cuffed,
    aided: has('aid'),
    ems: said('ems'),
    warned: ending === 'warned' && clean && !wanted,
    ticketed: ending === 'ticketed' && clean && !wanted,
    talked:
      has('end') &&
      clean &&
      !ev.some((e) => e.type === 'taser' || e.type === 'beanbag' || e.type === 'takedown'),
  };
  const good = (g?.goodEndings ?? ['cuffed']).some((k) => endings[k] && (k === 'cuffed' || clean));
  if (good && noForce) add(word('resolved', 'Resolved without deadly force'), 15);
  if (has('tased')) add('Less-lethal force (taser) used', 0);
  // Plan 13 step 9: a grab for your gun, and how it went.
  const grab = ev.find((e) => e.type === 'grab' && ['cancel', 'win', 'lose', 'freed'].includes(e.phase));
  if (grab?.type === 'grab')
    add(
      aboutPerson(
        grab.phase === 'cancel'
          ? 'Shoved him off when he lunged for your gun'
          : grab.phase === 'win'
            ? 'Won the struggle for your gun'
            : grab.phase === 'freed'
              ? 'Kept your gun: he went down mid-struggle'
              : "Lost your weapon in a struggle: you stood within arm's reach with it out",
        rec.suspectSex,
      ),
      grab.phase === 'lose' ? -15 : 5,
    );
  // Plan 13 wildcards: a search that found the backup gun is good police work.
  if (ev.some((e) => e.type === 'wildcard' && e.id === 'secondGun' && e.phase === 'countered'))
    add('Search found a second gun (ankle holster)', 10);
  if (ev.some((e) => e.type === 'wildcard' && e.id === 'fakeQuit' && e.phase === 'fire'))
    add('Fake surrender: one hand never came all the way up', 0);
  for (const [id, good, bad] of [
    ['playsDead', 'Cuffed a man playing dead before he got up', 'He played dead and got back up behind you'],
    ['friend', 'Sent his buddy back before they got behind you', 'His friend crept up behind you'],
    [
      'runsForWeapon',
      'Got between him and the weapon he kept eyeing',
      'He ran for a weapon he looked at twice',
    ],
  ] as const) {
    if (ev.some((e) => e.type === 'wildcard' && e.id === id && e.phase === 'countered'))
      add(aboutPerson(good, rec.suspectSex), 5);
    else if (ev.some((e) => e.type === 'wildcard' && e.id === id && e.phase === 'fire'))
      add(aboutPerson(bad, rec.suspectSex), 0);
  }
  // Plan K5: the pursuit's aftermath has a bill.
  if (rec.crashedInto) add(`Property damage: one (1) ${rec.crashedInto.replace(/^the /, '')}`, 0);
  // Plan L6: a long gun on a call that didn't warrant one is written down.
  const lg =
    rec.longGun === 'unwarranted' ? ev.find((e) => e.type === 'longGun' && e.how === 'taken') : undefined;
  if (lg?.type === 'longGun')
    add(
      `Excessive presentation: brought a ${LONG_GUN_NAME[lg.gun]} to a ${(rec.callKind ?? 'call').toLowerCase()}`,
      -15,
    );
  const bags = ev.filter((e) => e.type === 'beanbag' && e.hit);
  if (bags.length) add('Less-lethal force (beanbag shotgun) used', 0);
  if (bags.some((e) => e.type === 'beanbag' && e.zone === 'head'))
    add('Beanbag round to the head: a serious injury', -25);
  if (ev.some((e) => e.type === 'spray' && e.hit)) add('Less-lethal force (pepper spray) used', 0);
  if (
    atPeople.length &&
    !unjust.length &&
    (dShots.length || reveal?.item === 'gun' || reveal?.item === 'knife')
  )
    add('Deadly force used against an armed threat', 0);
  // The aid clock: say plainly whether the bleeding was stopped or not.
  const bled = main.find((e): e is Extract<SimEvent, { type: 'bledOut' }> => e.type === 'bledOut');
  const helped = main.find((e): e is Extract<SimEvent, { type: 'aid' }> => e.type === 'aid');
  if (bled?.after !== undefined)
    add(`The suspect bled out after ${bled.after} seconds on the ground with no first aid`, -10);
  else if (helped?.left !== undefined)
    add(`First aid stopped the bleeding with ${helped.left} seconds to spare`, 0);
  if (injured && !offDown) {
    if (rec.aided) add('Medical aid rendered and EMS requested', 10);
    else if (said('ems') || said('shotsFired')) add('EMS requested, but no first aid given', -5);
    else add('No medical aid requested for the injured suspect', -15);
  }
  // Waiting for the ambulance and handing over is part of the job.
  if (took)
    add(
      toHospital
        ? `EMS took ${calledInText(rec.suspect)} to hospital`
        : 'EMS took the injured bystander to hospital',
      3,
    );
  // Procedure (talking and searching). Only graded when it applied.
  const talked = ev.some(
    (e) => (e.type === 'cmd' && (e.group === 'talk' || e.group === 'restrain')) || e.type === 'ask',
  );
  const applies = (k: 'explain' | 'weapons' | 'search') => g?.procedure?.[k] !== false;
  if (applies('explain')) {
    if (said('explain')) add(word('explained', 'Explained the reason for the stop'), 3);
    else if (cuffed && talked) add(word('notExplained', 'Never explained the reason for the stop'), -3);
  }
  if (stop) stopItems(add, ev, stop, { cuffed, ending, said, intent: rec.intent });
  if (applies('weapons') && said('weapons')) add(word('weapons', 'Asked about weapons'), 2);
  if (applies('search')) {
    if (has('search')) add(word('searched', 'Patted the suspect down before transport'), 4);
    else if (cuffed && talked && !dead) add(word('notSearched', 'Suspect not searched before transport'), -5);
  }
  for (const x of g?.extras ?? []) {
    const hit = ev.some(
      (e) =>
        e.type === x.event &&
        Object.entries(x.where ?? {}).every(([k, v]) => (e as Record<string, unknown>)[k] === v),
    );
    if (hit !== !!x.absent) add(x.text, x.pts);
  }
  if (said('calm')) add('Used de-escalation', 4);
  const moodPath = moodPathOf(rec, main);
  if (moodPath.length) moodItem(add, moodPath, main);
  const cause = moodCause(rec, main, moodPath);
  if (cause) add(aboutPerson(cause, rec.suspectSex), 0);
  // Conversations: lies found out, and honest people called liars.
  const caught = main.filter((e): e is Extract<SimEvent, { type: 'caught' }> => e.type === 'caught');
  if (caught.length)
    add(
      `Caught the suspect lying (${caught.map((e) => e.label.toLowerCase()).join(', ')})`,
      Math.min(15, caught.length * 5),
    );
  const wrongly = main.filter((e) => e.type === 'accused' && e.honest).length;
  if (wrongly) add(`Called a truthful answer a lie (${plural(wrongly, 'time')})`, -Math.min(10, wrongly * 5));
  const aggro = ev.filter((e) => e.type === 'aggression');
  if (aggro.length) {
    const reasons = [...new Set(aggro.map((e) => (e.type === 'aggression' ? e.reason : '')))].join('; ');
    add(`Over-aggressive (${reasons})`, -Math.min(15, aggro.length * 5));
  }
  // Civilians: the officer's rounds and darts must never find them.
  const civName = (id: string) =>
    id.startsWith('medic:')
      ? 'a paramedic'
      : id === 'k9:handler'
        ? 'the K9 handler'
        : id.startsWith('fire:')
          ? 'a firefighter'
          : (rec.civilians?.find((c) => c.id === id)?.name.toLowerCase() ?? 'bystander');
  const civHits = ev.filter((e): e is Extract<SimEvent, { type: 'civilianHit' }> => e.type === 'civilianHit');
  // An armed bystander who joined in is a threat; an unarmed one only counts if shot.
  const byOfficer = civHits.filter(
    (e) =>
      e.by === 'officer' &&
      !e.again &&
      e.intervener !== 'armed' &&
      !(e.intervener === 'unarmed' && e.weapon !== 'pistol'),
  );
  for (const e of byOfficer)
    if (e.id.startsWith('medic:') && (e.weapon ?? 'pistol') === 'pistol')
      add(`Shot the ambulance crew (${civName(e.id)})`, -60);
    else if (e.id === 'k9:handler' && e.weapon === 'pistol') add('Shot the K9 handler', -45);
    else if (e.id.startsWith('fire:') && e.weapon === 'pistol') add('Shot a firefighter', -45);
    else if (e.weapon === 'pistol') add(`Shot a bystander (${civName(e.id)})`, -45);
    else if (e.weapon === 'car') add(`Parked on a bystander (${civName(e.id)})`, -5);
    else if (e.weapon === 'spray') add(`Pepper-sprayed a bystander (${civName(e.id)})`, -15);
    else if (e.weapon === 'fist') add(`Floored a bystander (${civName(e.id)}) with a punch`, -10);
    else if (e.weapon === 'beanbag') add(`Hit a bystander with a beanbag (${civName(e.id)})`, -20);
    else add(`Tased a bystander (${civName(e.id)})`, -20);
  for (const e of civHits.filter((x) => x.by === 'driver' && x.weapon !== 'car' && !x.again))
    add(`The suspect hurt a bystander (${civName(e.id)})`, -10);
  const left = ev.filter((e) => e.type === 'civilianLeft').length;
  if (left) add(`Got ${plural(left, 'bystander')} out of harm's way`, Math.min(6, left * 3));
  if (has('drop')) {
    if (has('secured')) add("Suspect's weapon secured", 5);
    else add('Dropped weapon left unsecured', -5);
  }
  const extras = extraReviews(rec);
  for (const x of extras) {
    const who = x.label.toLowerCase();
    if (x.outcome === 'fled') add(`The ${who} got away`, -15);
    else if (x.outcome === 'custody') add(`The ${who} detained too`, 5);
  }
  score = Math.max(0, Math.min(100, Math.round(score)));
  let grade: Grade =
    score >= 95 ? 'S' : score >= 85 ? 'A' : score >= 70 ? 'B' : score >= 55 ? 'C' : score >= 40 ? 'D' : 'F';
  if ((unjust.length || byOfficer.some((e) => e.weapon === 'pistol')) && 'SABC'.includes(grade)) grade = 'D';
  if (offDown) grade = 'F';
  // "Flawless" means flawless: a failed objective or a wounded officer caps the run at A.
  const failedObjective = (rec.objectives ?? []).some((o) =>
    ev.some((x) => x.type === 'objective' && x.id === o.id && x.status === 'failed'),
  );
  if (grade === 'S' && (failedObjective || oh > 0)) grade = 'A';
  // Any force on anybody: rounds, darts, bags, spray, fists and tackles. Raccoons don't count.
  const forceUsed =
    atPeople.length > 0 ||
    ev.some(
      (e) =>
        ((e.type === 'taser' || e.type === 'beanbag') && !e.critter) ||
        e.type === 'takedown' ||
        (e.type === 'spray' && e.hit) ||
        (e.type === 'punch' && e.by === 'officer' && e.phase === 'land' && e.hit),
    );
  const verdict: Review['verdict'] =
    unjust.length || byOfficer.some((e) => e.weapon === 'pistol')
      ? { text: 'Use of force: outside policy', tone: 'bad' }
      : forceUsed
        ? { text: 'Use of force: within policy', tone: 'ok' }
        : { text: 'No force used', tone: 'none' };

  const worst = byOfficer.some((e) => e.weapon === 'pistol')
    ? ('shot' as const)
    : byOfficer.some((e) => e.weapon === 'spray')
      ? ('sprayed' as const)
      : byOfficer.some((e) => e.weapon === 'taser')
        ? ('tased' as const)
        : undefined;
  const flags = ev.flatMap((e) => (e.type === 'flag' ? [e.name] : []));
  const clock = callClock(clockJumps(rec.events), rec.duration, rec.clock);
  const base: Omit<Review, 'ia'> = {
    callId: rec.incidentId,
    seed: rec.seed,
    ...(rec.mods?.length ? { mods: rec.mods } : {}),
    ...(worst ? { bystander: worst } : {}),
    ...(clock ? { clock } : {}),
    ...(moodPath.length ? { moodPath } : {}),
    score,
    grade,
    items,
    outcome,
    verdict,
    truth: {
      label: `What ${calledInText(rec.suspect)} had:`,
      text: aboutPerson(truthText(rec, has, reveal?.item ?? null), rec.suspectSex),
    },
    duration: rec.duration,
    cmds,
    shots: oShots.length,
    ...(atPeople.length < oShots.length ? { pestShots: oShots.length - atPeople.length } : {}),
    hits: hitsOn.length,
    dead,
    injured,
    fled,
    officerDown: offDown,
    cuffed,
    unjustified: unjust.length,
    tased: has('tased'),
    sprayed: ev.filter((e) => e.type === 'spray').length,
    driverShots: dShots.length,
    civiliansHitByOfficer: byOfficer.length,
    civilians: (rec.civilians ?? []).map(({ id, name }) => {
      const hit = civHits.filter((e) => e.id === id);
      const outcome = hit.some((e) => e.dead)
        ? ('killed' as const)
        : hit.length
          ? ('hurt' as const)
          : ev.some((e) => e.type === 'civilianLeft' && e.id === id)
            ? ('left' as const)
            : ('safe' as const);
      return { id, name, outcome };
    }),
    objectives: (rec.objectives ?? []).map(({ id, text }) => {
      const e = ev.find((x) => x.type === 'objective' && x.id === id);
      return { id, text, status: e?.type === 'objective' ? e.status : ('open' as const) };
    }),
    ...(flags.length ? { flags } : {}),
    ...(rec.officers ? { officers: officerReviews(rec) } : {}),
    ...(extras.length ? { extras } : {}),
  };
  const news = rec.serious?.news[howHeEnded(base)];
  return { ...base, ia: iaCard(rec, base), ...(news ? { news } : {}) };
}

/** How each extra suspect ended up, from their own events (`si`). */
function extraReviews(rec: Recording): ExtraReview[] {
  return (rec.extras ?? []).map((x, k) => {
    const si = k + 1;
    const mine = rec.events.filter((e) => e.si === si);
    const outcome: ExtraReview['outcome'] = x.escaped
      ? 'fled'
      : x.dead || mine.some((e) => e.type === 'bledOut' || (e.type === 'down' && e.dead))
        ? 'dead'
        : mine.some((e) => e.type === 'cuffed')
          ? 'custody'
          : x.state === 'down' || x.state === 'tased' || x.state === 'struggling' || x.state === 'prone'
            ? 'down'
            : 'loose';
    return { label: x.label, outcome };
  });
}
