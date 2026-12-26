import { stopPose } from './streetStop';
import { dist2d, type BeatName, type FaceName } from '@ci/shared';
import { crowdPose } from './crowd';
import { workPose } from './roadwork';
import { lifePose } from './brain/life';
import { autoBeats, beatSecs, strokeAt, wordTime, type FreeArms } from './beats';
import { guessFace } from './dialogue/guessFace';
import { NO_JOKE } from './dialogue/takes';
import { freeHands } from './emsPose';
import type { CrewAct } from './fireCrewPose';
import { officerCue } from './officerActing';
import { fireWho, HANDLER, medicWho, officerWho, otherBody, othersIn, walkerWho, type OtherBody } from './others'; // prettier-ignore
import { actBeat, faceFresh, facePassing, faceUntil } from './stage';
import type { Walker, World } from './types';

/**
 * What the ambulance crew, the firefighters, the dog's handler and passers-by feel about what they are
 * doing. A line gives them a face and gestures the way it does anybody (`reactions.ts`, `gestures.ts`);
 * this is for the rest of the time. Picked from the clock and who they are, never the dice, so it
 * changes nothing else and every player sees the same.
 */
export type Cue = {
  /** A new key is a new moment: its first face and gesture come at once. */
  key: string;
  faces: readonly FaceName[];
  /** What the hands or head do as it begins, and now and then while it lasts. */
  first?: BeatName;
  idle?: readonly BeatName[];
  hands: FreeArms;
  /** Seconds a face lasts before the next. */
  every?: number;
  /** What they have their eyes on, if it isn't whoever is there. */
  gaze?: { x: number; z: number };
};

function medicCue(world: World, i: number): Cue | undefined {
  const e = world.ems!;
  const m = e.medics[i]!;
  const grave = !!world.incident.serious || NO_JOKE.includes(world.incident.id);
  // Hands on the gurney, on him or under him.
  const hands: FreeArms = freeHands(m.act);
  if (e.medics.some((x) => x.down))
    return { key: 'shot', faces: ['panicked', 'furious', 'disbelief', 'chokingUp'], first: 'openUp', idle: ['lookDown', 'shake', 'fling'], hands, every: 3 }; // prettier-ignore
  switch (e.phase) {
    case 'approach':
      return e.staged
        ? { key: 'staged', faces: grave ? ['listening', 'dreading'] : ['bored', 'skeptical', 'sideeye'], idle: ['watch', 'scan', 'shift', 'puff'], hands } // prettier-ignore
        : { key: 'in', faces: ['alarmed', 'stubborn'], idle: ['scan', 'chinUp'], hands };
    case 'treat': {
      const at = `treat:${e.outcome}`;
      // The one who isn't bent over him stands there with the gurney and an opinion.
      if (e.outcome === 'dead') return { key: at, faces: ['resigned', 'disappointed'], first: 'shake', idle: ['lookDown', 'sag'], hands }; // prettier-ignore
      if (e.outcome === 'narcan') return { key: at, faces: ['stubborn', 'hopeful', 'relieved'], idle: ['lookDown', 'nod'], hands, every: 2.4 }; // prettier-ignore
      if (e.outcome === 'fine') return { key: at, faces: grave ? ['relieved'] : ['eyeRoll', 'deadpan', 'judgmental'], first: 'puff', idle: ['shake', 'lookUp'], hands }; // prettier-ignore
      if (e.outcome === 'release') return { key: at, faces: grave ? ['listening'] : ['wincing', 'amused', 'judgmental'], idle: ['cock', 'nod'], hands }; // prettier-ignore
      return { key: at, faces: i ? ['dreading', 'listening', 'stubborn'] : ['stubborn', 'dreading', 'wincing'], idle: ['lookDown', 'nod', 'scan'], hands, every: 3 }; // prettier-ignore
    }
    case 'load':
      return { key: 'load', faces: ['wincing', 'bitingBack'], first: 'nods', hands, every: 1.6 };
    case 'wheel':
    case 'board':
      return e.outcome === 'transport'
        ? { key: 'roll', faces: ['stubborn', 'alarmed'], idle: ['lookDown', 'chinUp'], hands }
        : { key: 'back', faces: grave || e.outcome === 'dead' ? ['resigned', 'exhausted'] : ['exhausted', 'eyeRoll'], first: 'puff', idle: ['shake', 'sag'], hands }; // prettier-ignore
  }
  return undefined;
}

function handlerCue(world: World): Cue | undefined {
  const k = world.k9!;
  const dog = { x: k.dog.pos.x, z: k.dog.pos.z };
  const cue = (
    key: string,
    faces: readonly FaceName[],
    first?: BeatName,
    idle?: readonly BeatName[],
    more: Partial<Cue> = {},
  ): Cue =>
    // prettier-ignore
    ({ key, faces, ...(first ? { first } : {}), ...(idle ? { idle } : {}), hands: 'both', ...more });
  if (k.outcry && (k.outcry.dead || world.t - k.outcry.at < 9))
    return k.outcry.dead
      ? cue('dogDead', ['devastated', 'disbelief', 'chokingUp'], 'openUp', ['lookDown', 'shake', 'headBack'], { gaze: dog, every: 4 }) // prettier-ignore
      : cue('dogHurt', ['panicked', 'furious', 'disbelief'], 'openUp', ['fling', 'shake', 'plead'], { gaze: dog, every: 3 }); // prettier-ignore
  if (k.bolt) return cue('bolt', ['alarmed', 'pleading', 'embarrassed'], 'whoa', ['beckon', 'plead'], { gaze: dog, every: 3 }); // prettier-ignore
  if (k.chase)
    return k.chase.caught < 0
      ? cue('chase', ['yelling', 'manic'], 'point', ['fling', 'outThere'], { gaze: dog, every: 2 })
      : cue('caught', ['bragging', 'impressed', 'proud'], 'fistShake', ['nods', 'clap'], { gaze: dog });
  if (k.dog.mode === 'pet') return cue('pet', ['amused', 'lovestruck'], 'laugh', ['nod']);
  if (k.track) return cue('track', ['suspicious', 'scheming'], 'point', ['scan', 'cock'], { gaze: dog });
  if (k.calm) return cue(`calm:${k.calm.phase}`, ['hopeful', 'listening', 'chokingUp'], undefined, ['slowNod', 'lookDown']); // prettier-ignore
  if (k.find) return cue(`find:${k.find.leg}`, ['suspicious', 'impressed'], undefined, ['nod', 'outThere'], { gaze: dog }); // prettier-ignore
  switch (k.phase) {
    case 'approach':
      return cue('approach', ['smug', 'proud'], 'chinUp', ['nod']);
    case 'sniff':
      return cue('sniff', ['listening', 'suspicious', 'hopeful'], undefined, ['cock', 'watch', 'nod', 'shift']); // prettier-ignore
    case 'result':
      if (k.hit) return cue('alert', ['proud', 'smug', 'bragging'], 'point', ['nods', 'openUp', 'chinUp']);
      return k.dog.mode === 'drool'
        ? cue('food', ['embarrassed', 'forcedSmile', 'disappointed'], 'facepalm', ['shrug', 'shake'])
        : cue('clear', ['sheepish', 'proud', 'innocent'], 'shrug', ['watch', 'shift', 'scan', 'nod']);
    case 'leaving':
      return cue('leaving', ['proud', 'exhausted'], 'wave', ['nod']);
  }
  return undefined;
}

const LIFE: Partial<Record<NonNullable<NonNullable<Walker['life']>['act']>, Omit<Cue, 'key' | 'hands'>>> = {
  phone: { faces: ['amused', 'spacedOut', 'disbelief'], idle: ['laugh', 'shake'] },
  smoke: { faces: ['spacedOut', 'bored'], idle: ['lookUp', 'puff', 'shift'] },
  browse: { faces: ['remembering', 'skeptical', 'impressed'], idle: ['cock', 'leanIn', 'chinUp'] },
  wait: { faces: ['bored', 'irritated', 'eyeRoll'], idle: ['puff', 'shift', 'scan', 'lookUp'] },
  sit: { faces: ['relieved', 'bored', 'spacedOut'], idle: ['lookUp', 'scan', 'sag'] },
  chat: {
    faces: ['amused', 'bragging', 'disbelief', 'laughing', 'skeptical', 'smug'],
    idle: ['openUp', 'nods', 'outThere', 'laugh', 'shrug', 'palm', 'shake', 'fling', 'headBack'],
    every: 2.6,
  },
  stare: { faces: ['judgmental', 'suspicious'], first: 'chinUp', idle: ['shake', 'cock'] },
  greet: { faces: ['grateful'], first: 'nods' },
  gawk: { faces: ['mockShock', 'impressed', 'wincing'], first: 'doubleTake', idle: ['leanIn', 'shake', 'drawBack'], every: 3 }, // prettier-ignore
  report: { faces: ['panicked', 'alarmed', 'whispering'], first: 'outThere', idle: ['outThere', 'nods', 'scan', 'fling'], every: 3 }, // prettier-ignore
};
const CROWD: Record<NonNullable<Walker['react']>['mode'], Omit<Cue, 'key' | 'hands'>> = {
  duck: { faces: ['terrified', 'trembling'], first: 'flinch', every: 2 },
  flee: { faces: ['panicked', 'terrified', 'wailing'], idle: ['doubleTake'], every: 2.5 },
  freeze: { faces: ['frozen', 'begging'], idle: ['shake'], every: 2.5 },
  film: { faces: ['starstruck', 'mockShock', 'amused'], first: 'leanIn', idle: ['shake', 'headBack', 'scan'], every: 3 }, // prettier-ignore
  return: { faces: ['relieved', 'dreading'], first: 'puff', idle: ['doubleTake', 'shake'] },
};

/** Just walking: something on their mind, once there is somebody near enough to see it. */
const STROLL: Omit<Cue, 'key' | 'hands'> = {
  faces: ['spacedOut', 'remembering', 'proud', 'bored', 'amused', 'skeptical'],
  idle: ['scan', 'lookUp', 'nod', 'cock', 'shrug', 'lookAway'],
  every: 6,
};
const SEEN = 16;

/** Stopped, chased, cuffed and driven off: not one of them thinks it is fair. */
const STOPPED: Record<import('./streetStop').Stop['phase'], readonly FaceName[]> = {
  held: ['offended', 'skeptical', 'innocent'],
  ran: ['alarmed', 'manic'],
  cuffed: ['embarrassed', 'offended', 'sheepish'],
  riding: ['fuming', 'sheepish'],
  booked: ['bored'],
};

function walkerCue(world: World, w: Walker): Cue | undefined {
  if (w.stop)
    return {
      key: `stop:${w.stop.phase}`,
      faces: STOPPED[w.stop.phase],
      hands: stopPose(w) ? 'none' : 'both',
    };
  const pose = crowdPose(w) ?? workPose(w) ?? lifePose(w);
  // The phone is in the right hand; kneeling or hands up, both are taken.
  const hands: FreeArms = pose === 'holdPhone' ? 'left' : pose && pose !== 'converse' ? 'none' : 'both';
  const r = w.react;
  if (r) return r.delay > 0 ? undefined : { ...CROWD[r.mode], key: r.mode, hands };
  const act = w.life?.act;
  const on = act && LIFE[act];
  if (on) return { ...on, key: act, hands };
  if (w.life?.phase === 'tag') return { key: 'tag', faces: ['amused', 'smug'], idle: ['nod'], hands };
  if (!act && world.officers.some((o) => dist2d(o.pos, w.pos) < SEEN))
    return { ...STROLL, key: 'stroll', hands };
  return undefined;
}

const HOSING: readonly CrewAct[] = ['hose', 'hoseBack', 'whip'];
const CREW: Record<Exclude<CrewAct, 'down' | 'tased'>, readonly [readonly FaceName[], BeatName?]> = {
  stand: [['proud', 'exhausted', 'innocent'], 'puff'],
  walk: [['sheepish', 'exhausted', 'proud']],
  run: [['alarmed', 'manic'], 'doubleTake'],
  panic: [['terrified', 'wailing', 'panicked']],
  bucketRun: [['alarmed', 'stubborn', 'manic']],
  hose: [['snarling', 'manic', 'stubborn', 'wincing']],
  hoseBack: [['dreading', 'bitingBack', 'wincing']],
  whip: [['panicked', 'mockShock']],
  throw: [['yelling']],
  extinguish: [['smug', 'goofy']],
  chop: [['furious', 'manic']],
  megaphone: [['furious', 'yelling', 'fuming']],
  wave: [['bragging', 'proud']],
  fallen: [['stunned', 'hurt']],
  getUp: [['embarrassed', 'offended']],
};

/** Who carries something: the captain's megaphone leaves him a hand, the rest need both. */
const CAPTAIN = 0;
const LADEN: readonly number[] = [6, 7, 8, 10];
/** The hands a firefighter has left over for talking and swearing. */
function crewHands(act: CrewAct, i: number): FreeArms {
  if (!['stand', 'walk', 'run', 'wave', 'megaphone'].includes(act) || LADEN.includes(i)) return 'none';
  return i === CAPTAIN ? 'left' : 'both';
}
const CREW_IDLE: Partial<Record<CrewAct, readonly BeatName[]>> = {
  stand: ['nods', 'openUp', 'wipeEyes', 'scan', 'shrug'],
  walk: ['shrug', 'wipeEyes', 'fling'],
  run: ['point', 'beckon', 'fling'],
  megaphone: ['point', 'fling', 'fistShake', 'chop', 'beckon'],
  wave: ['fistShake', 'clap', 'openUp', 'nods'],
};

function crewCue(world: World, i: number): Cue | undefined {
  const c = world.fireCrew!;
  const m = c.men[i]!;
  if (m.act === 'down' || m.act === 'tased') return undefined;
  const [faces, first] = CREW[m.act];
  const watching = m.act === 'stand' || HOSING.includes(m.act);
  return {
    key: m.act,
    faces,
    ...(first ? { first } : {}),
    ...(CREW_IDLE[m.act] ? { idle: CREW_IDLE[m.act]! } : {}),
    hands: crewHands(m.act, i),
    every: m.act === 'stand' ? 4 : 2.6,
    ...(watching && c.phase !== 'pack' && c.phase !== 'leaving' ? { gaze: { x: c.at.x, z: c.at.z } } : {}),
  };
}

/** A steady number for each person, so no two change face on the same tick. */
const own = (who: string): number => {
  let h = 7;
  for (let i = 0; i < who.length; i++) h = (Math.imul(h, 31) + who.charCodeAt(i)) >>> 0;
  return Math.imul(h, 0x9e3779b1) >>> 0;
};

function act(world: World, who: string, cue: Cue | undefined): void {
  const had = world.acting?.[who];
  if (!cue && !had) return;
  const b = otherBody(world, who);
  if (!b) return;
  const t = world.t;
  if (b.beats) {
    b.beats = b.beats.filter((x) => t < x.from + beatSecs(x.do, x.hold));
    if (!b.beats.length) delete b.beats;
  }
  b.hands = cue?.hands ?? 'both';
  if (cue?.gaze) b.gaze = cue.gaze;
  else delete b.gaze;
  const n = own(who);
  if (!cue) {
    // Nothing going on: the last face melts, and then there is nothing to keep.
    if (b.key !== undefined) {
      delete b.key;
      if (!facePassing(world, who)) actBeat(world, who, { face: null });
    }
    if (!b.beats && !(b.face && t < (b.face.release ?? 0))) delete world.acting![who];
    return;
  }
  if (b.key !== cue.key) {
    b.key = cue.key;
    // Nobody takes it in at the same instant.
    b.since = t + 0.05 + (n % 9) * 0.04;
    b.turn = -1;
  }
  const every = (cue.every ?? 5) * (0.9 + (n % 5) * 0.05);
  const turn = Math.floor((t - b.since!) / every);
  // A face that has only just come is seen first; this one follows.
  if (turn < 0 || turn === b.turn || b.next || faceFresh(world, who)) return;
  b.turn = turn;
  const face = cue.faces[turn ? (turn + n) % cue.faces.length : 0]!;
  // Still in the face of something just said: this one is waiting underneath.
  if (facePassing(world, who) && b.passing) b.passing.base = face;
  else actBeat(world, who, { face });
  const beat = turn ? cue.idle?.[(turn + n) % cue.idle.length] : cue.first;
  if (beat && !b.beats) actBeat(world, who, { do: beat });
}

/** The face of a noise: at once, or as soon as the one that has only just come has been seen. */
function noiseFace(world: World, who: string, b: OtherBody, name: FaceName, until: number): void {
  if (faceFresh(world, who)) b.next = { name, until };
  else {
    delete b.next;
    faceUntil(world, who, name, until);
  }
}

/** What was yelled over the hoses, a cough, a soaking: these never go through the floor, where lines do. */
function overheard(world: World): void {
  for (let i = world.events.length - 1; i >= 0; i--) {
    const e = world.events[i]!;
    if (e.t < world.t) return;
    if (e.type === 'yell') {
      const who = fireWho(e.man);
      const b = otherBody(world, who);
      if (!b) continue;
      noiseFace(world, who, b, (e.words && guessFace(e.words)) || 'yelling', world.t + e.dur + 0.5);
      if (!e.words || b.beats) continue;
      const said = autoBeats(e.words, who, e.dur).slice(0, 2);
      if (said.length)
        b.beats = said.map((x) => ({
          do: x.do!,
          from: world.t + Math.max(0, wordTime(e.words!, x.on, e.dur) - strokeAt(x)),
        }));
    } else if (e.type === 'cough' && /^(fire:|officer)/.test(e.who)) {
      const who = e.who.startsWith('fire:') ? e.who : officerWho(e.oi ?? 0);
      const b = otherBody(world, who);
      if (!b) continue;
      delete b.beats;
      noiseFace(world, who, b, 'gagging', world.t + e.dur);
      actBeat(world, who, { do: 'cough' });
    } else if (e.type === 'soaked' || (e.type === 'trip' && e.phase === 'hit')) {
      const who = e.type === 'soaked' && e.man !== undefined ? fireWho(e.man) : officerWho(e.oi ?? 0);
      const b = otherBody(world, who);
      if (b) noiseFace(world, who, b, 'mockShock', world.t + 1.2);
    }
  }
}

/** Once a tick, after they have all moved. */
export function actOthers(world: World): void {
  if (world.incident.real) return;
  const here = othersIn(world);
  if (world.acting) {
    const up = new Set(here.filter((o) => o.up).map((o) => o.who));
    for (const who of Object.keys(world.acting)) if (!up.has(who)) delete world.acting[who];
  }
  for (const [who, b] of Object.entries(world.acting ?? {}))
    if (b.next) noiseFace(world, who, b, b.next.name, b.next.until);
  world.ems?.medics.forEach((m, i) => !m.gone && !m.down && act(world, medicWho(i), medicCue(world, i)));
  if (here.some((o) => o.who === HANDLER)) act(world, HANDLER, handlerCue(world));
  if (world.fireCrew && world.fireCrew.phase !== 'gone')
    world.fireCrew.men.forEach((m, i) => !m.gone && act(world, fireWho(i), crewCue(world, i)));
  world.walkers.forEach((w, i) => !w.down && act(world, walkerWho(i), walkerCue(world, w)));
  world.officers.forEach((o, i) => {
    const who = officerWho(i);
    const b = o.alive && !o.down ? otherBody(world, who) : undefined;
    if (!b) return;
    act(world, who, officerCue(world, o));
    if (o.hp < (b.hp ?? o.hp) - 0.5) noiseFace(world, who, b, 'wincing', world.t + 1.4);
    b.hp = o.hp;
  });
  overheard(world);
}

/** The part of it a recorded frame carries: the picture lays the gestures over the pose itself. */
export type OtherFrame = Pick<OtherBody, 'beats' | 'hands' | 'gaze'> & { expression?: OtherBody['face'] };
export function othersFrame(world: World): Record<string, OtherFrame> | undefined {
  const out: Record<string, OtherFrame> = {};
  let any = false;
  for (const [who, b] of Object.entries(world.acting ?? {})) {
    any = true;
    out[who] = {
      ...(b.beats ? { beats: b.beats } : {}),
      ...(b.hands ? { hands: b.hands } : {}),
      ...(b.gaze ? { gaze: b.gaze } : {}),
      ...(b.face && world.t < (b.face.release ?? b.face.until) ? { expression: b.face } : {}),
    };
  }
  return any ? out : undefined;
}
