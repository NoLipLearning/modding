import { dist2d, type BeatName, type FaceName, type SceneCause, type Vec3 } from '@ci/shared';
import { actBeat, faceUntil, personOf, SETTLED } from '../stage';
import { joltLook } from '../jolts';
import { otherOf, talkingMedic } from '../others';
import type { Civilian, Driver, World } from '../types';

/**
 * What people do while others talk (docs/staging.md, "Acting"): they look at whoever is speaking, a
 * speaker looks at whoever they are answering, and someone waiting for the officer's answer waits
 * like a person. No dice: the same for every player.
 */
const HEAR_M = 9;
/** Heads turn one after another, not like a tennis crowd (seconds after the line starts). */
const TURN_S = 0.18;
/** After the last word they stay with whoever said it, in case there is more, not straight back to the officer. */
const STAY_S = 2.5;

const everyone = (w: World): string[] => [
  'driver',
  ...w.extras.map((_, i) => `extra${i + 1}`),
  ...w.civilians.map((c) => c.id),
];
/** Free to look about: up or seated, and in nobody's fight. */
function free(p: Driver | Civilian): boolean {
  if (p.hp <= 0) return false;
  if ('temper' in p)
    return (
      ['in_car', 'standing', 'hands_up', 'kneeling', 'cuffed'].includes(p.state) &&
      !p.ragdoll &&
      !p.slump &&
      !p.gunOut &&
      !p.knifeOut &&
      !p.phoneOut
    );
  return ['idle', 'argue', 'film', 'cower'].includes(p.state) && !p.scared;
}

/** Who is saying the line now, by the names scripts use (`officer`, `driver`, `extra1`, a bystander's id). */
export function speakerNow(world: World): string | undefined {
  const n = world.floor.now.talk;
  if (!n || n.until <= world.t) return undefined;
  const [kind, civ, si] = n.who.split(':');
  if (kind === 'civilian') return civ;
  if (kind === 'driver') return si && si !== '0' ? `extra${si}` : 'driver';
  if (kind === 'medic') return talkingMedic(world);
  return 'officer';
}

/** The officer they answer: whoever spoke to them last, or the nearest one when that one is gone. */
function officerBy(world: World, at: Vec3): Vec3 | undefined {
  const here = world.officers.filter((o) => o.alive && !o.away);
  const asked = world.officers[world.floor.react.askedBy];
  if (asked && here.includes(asked)) return asked.pos;
  return here.map((o) => o.pos).sort((a, b) => dist2d(a, at) - dist2d(b, at))[0];
}

/** Once a tick, after everyone has moved: who looks at whom. */
export function updateAttention(world: World): void {
  const now = speakerNow(world);
  const f = world.floor;
  if (now && now !== f.heard?.who) f.heard = { who: now, ...(f.heard ? { before: f.heard.who } : {}) };
  if (now) f.heard!.until = f.now.talk!.until;
  const who = now ?? (f.heard && world.t < (f.heard.until ?? 0) + STAY_S ? f.heard.who : undefined);
  const since = world.t - (f.now.talk?.from ?? 0);
  const said = who && who !== 'officer' ? (personOf(world, who) ?? otherOf(world, who)) : undefined;
  everyone(world).forEach((id, i) => {
    const p = personOf(world, id);
    if (!p) return;
    const s = p.stage;
    if (s?.attends) {
      delete s.gaze;
      delete s.attends;
      delete s.bang;
    }
    if (s) delete s.hears;
    // Something banged, broke or fell over there: that first, whoever is talking.
    const noise = joltLook(world, id);
    if (noise && s?.gaze === undefined && !(s?.look || s?.shy || s?.move) && free(p)) {
      const body = (p.stage ??= { body: 'stand', arms: 'free', busy: false });
      body.gaze = noise;
      body.attends = body.bang = true;
      // His shoulders stay where the officer has them: which way a suspect stands is a rule, not a look.
      // And in the middle of an answer it is a glance, not somebody turning their back on the officer.
      const o = id === who && f.heard?.before === 'officer' ? officerBy(world, p.pos) : undefined;
      if (o && dist2d(o, p.pos) < HEAR_M) body.hears = { x: o.x, z: o.z, says: true };
      else if (!('temper' in p)) body.hears = { ...noise };
      return;
    }
    // Talking to the officer, on their feet: they turn to them, whatever the scene had them facing.
    const o = officerBy(world, p.pos);
    if (
      id === who &&
      f.heard?.before === 'officer' &&
      s &&
      !(s.once?.to || s.look || s.shy || s.move || s.walk || SETTLED.includes(s.body)) &&
      free(p) &&
      o &&
      dist2d(o, p.pos) < HEAR_M
    ) {
      delete s.gaze;
      s.hears = { x: o.x, z: o.z, says: true };
      return;
    }
    // What the scene has them look at (or not look at) comes first.
    if (s?.gaze !== undefined || s?.look || s?.shy || s?.move || s?.walk || !free(p)) return;
    let at: Vec3 | undefined;
    if (id === who) {
      const to = f.heard?.before;
      if (to && to !== 'officer' && to !== id) at = (personOf(world, to) ?? otherOf(world, to))?.pos;
    } else if (said && since > TURN_S * (1 + (i % 3))) at = said.pos;
    if (!at || dist2d(at, p.pos) > HEAR_M || dist2d(at, p.pos) < 0.2) return;
    const body = (p.stage ??= { body: 'stand', arms: 'free', busy: false });
    body.gaze = { x: at.x, z: at.z };
    body.attends = true;
    body.hears = { ...body.gaze };
  });
}

type Wait = readonly [FaceName, BeatName];
/** Waiting for the officer to say something, by how he came to the call. */
const WAITS: Record<string, readonly Wait[]> = {
  nervous: [['listening', 'nod'], ['dreading', 'lookDown'], ['hopeful', 'leanIn'], ['guilty', 'lookAway']],
  hostile: [['stubborn', 'chinUp'], ['irritated', 'shrug'], ['fuming', 'lookAway'], ['scoffing', 'headBack']],
  drunk: [['confused', 'leanIn'], ['spacedOut', 'lookDown'], ['remembering', 'lookAway'], ['hopeful', 'nods']],
  calm: [['listening', 'nod'], ['skeptical', 'chinUp'], ['bored', 'lookAway'], ['hopeful', 'shrug']],
}; // prettier-ignore
const WAIT_FIRST = 3.2;
const WAIT_EVERY = 5;

/** A choice has been open since `since`: whoever it is put to does something about the silence. */
export function whileWaiting(world: World, who: string, since: number, can: boolean): void {
  // Counted in ticks: in seconds, rounding skipped the moment in half the calls.
  const ticks = Math.round((world.t - since - WAIT_FIRST) * 30);
  if (ticks < 0 || ticks % (WAIT_EVERY * 30)) return;
  const n = ticks / (WAIT_EVERY * 30);
  const p = personOf(world, who);
  // Somebody lying there wide awake waits too, with the face alone.
  if (!p || !(free(p) || ('temper' in p && p.state === 'down' && p.hp > 0 && !p.slump))) return;
  const kind = 'temper' in p ? p.temper.kind : 'calm';
  const list = WAITS[kind] ?? WAITS.calm!;
  const [face, beat] = list[n % list.length]!;
  faceUntil(world, who, face, world.t + 3);
  if (can) actBeat(world, who, { do: beat });
}

/** Everyone near when the talk is cut short by what somebody did. */
const SHOCK: Partial<Record<SceneCause, readonly [suspect: FaceName, others: FaceName]>> = {
  gun: ['alarmed', 'alarmed'],
  shot: ['terrified', 'terrified'],
  tased: ['hurt', 'wincing'],
  hit: ['offended', 'stunned'],
  cuffed: ['resigned', 'wincing'],
  weapon: ['defiant', 'panicked'],
  ran: ['panicked', 'stunned'],
};
export function faceTrouble(world: World, cause: SceneCause): void {
  const faces = SHOCK[cause];
  if (!faces) return;
  for (const id of everyone(world)) {
    const p = personOf(world, id);
    if (p && p.hp > 0 && dist2d(p.pos, world.officer.pos) < 15)
      faceUntil(world, id, faces[id === 'driver' ? 0 : 1], world.t + 3);
  }
}
