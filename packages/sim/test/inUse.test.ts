import { describe, expect, it } from 'vitest';
import { buildCatalog, dist2d, type Vec3 } from '@ci/shared';
import {
  callEnding,
  computeReview,
  createWorld,
  emptyInput,
  pointAt,
  sceneChoices,
  sceneUse,
  step,
  toRecording,
  type PlayerInput,
  type World,
} from '../src/index';
import { P } from '../src/ragdoll/body';
import { contentFolder } from './content';
import { PERSONAS } from '../qa/personas';

/** "In Use": the man in the diaper leaves in handcuffs whatever the player picks, does or breaks. */
const REAL = buildCatalog(contentFolder('levels'), contentFolder('real'));
const CALL = REAL.incidents.find((i) => i.id === 'real-in-use')!;
const make = (seed = 1): World =>
  createWorld(REAL.levels[CALL.level]!, CALL, { seed, driverMode: 'asHappened' });
const flag = (w: World, f: string) => w.mission.flags.includes(f);
const go = (w: World, extra: Partial<PlayerInput> = {}) => step(w, { ...emptyInput(w), ...extra });
const face = (w: World, at: Vec3, y = 1): Partial<PlayerInput> => {
  const o = w.officer.pos;
  const d = Math.max(0.3, Math.hypot(at.x - o.x, at.z - o.z));
  return { yaw: Math.atan2(-(at.x - o.x), -(at.z - o.z)), pitch: Math.atan2(at.y + y - 1.6, d) };
};
const heard = (w: World) =>
  w.events.flatMap((e) => (e.type === 'speak' || e.type === 'radio' ? [e.text] : []));
const endedAs = (w: World) => callEnding(CALL, computeReview(toRecording(w)))?.id;
const wears = (w: World) => w.driver.stage?.wear ?? [];
/** Where to stand: in the living room, and for a moment by the kitchen table. */
const ROOM = { x: 7.6, y: 0, z: 3.5 };
const KITCHEN = [
  { x: 5.8, y: 0, z: 4.2 },
  { x: 6.4, y: 0, z: 5.6 },
];

/** Plays it like a person: goes where the goals say, takes these choices, cuffs him when told. */
function play(w: World, wants: string[], done = () => w.mission.ended, seconds = 540): boolean {
  let leg = 0;
  for (let i = 0; i < seconds * 30 && !done(); i++) {
    const open = sceneChoices(w);
    const mine = open.find((o) => wants.includes(o.choice.label)) ?? open[0];
    let to: Vec3 = ROOM;
    if (flag(w, 'needOne') && !flag(w, 'gotOne')) to = KITCHEN[leg]!;
    else if (flag(w, 'patTime') && !flag(w, 'inCar')) to = w.driver.pos;
    if (to === KITCHEN[0] && dist2d(w.officer.pos, to) < 0.4) leg = 1;
    const near = to === w.driver.pos ? 0.9 : 0.3;
    const walks = !flag(w, 'inCar') && dist2d(w.officer.pos, to) > near;
    const cuffs = flag(w, 'ready') && w.driver.state !== 'cuffed';
    go(w, {
      ...face(w, walks ? to : w.driver.pos),
      ...(walks ? { move: { x: 0, z: 1 } } : {}),
      ...(mine && !mine.choice.use ? { ask: mine.id } : {}),
      interact: cuffs ? true : !!sceneUse(w) && i % 2 === 0,
    });
  }
  return done();
}

describe('in use', { timeout: 90_000 }, () => {
  it('goes down at a run on the evidence, feet first', () => {
    const w = make();
    play(w, ['Fine. Two minutes'], () => !!w.driver.ragdoll);
    const from = { ...w.driver.pos };
    let feet = 0;
    for (let i = 0; i < 45; i++) {
      go(w);
      feet = Math.max(feet, w.driver.ragdoll!.pos[P.footR * 3 + 1]!);
    }
    expect(feet).toBeGreaterThan(0.4);
    expect(dist2d(from, w.driver.pos)).toBeGreaterThan(1);
  });
  it('goes from the couch to the wrong back seat', () => {
    const w = make();
    expect(play(w, ['The door stays open'])).toBe(true);
    expect(w.driver.state).toBe('cuffed');
    expect(w.driver.loaded).toBe(true);
    expect(wears(w)).toContain('diaper');
    expect(wears(w)).not.toContain('diaperFull');
    expect(heard(w).at(-1)).toBe('Towels.');
    expect(endedAs(w)).toBe('inUse');
  });

  it('give him the door shut and he runs for it, over the evidence', () => {
    const w = make(2);
    expect(play(w, ['Fine. Two minutes'], () => flag(w, 'slipped'))).toBe(true);
    // Off his feet for real, by the kitchen door and not out of it.
    expect(w.events.some((e) => e.type === 'fall')).toBe(true);
    expect(dist2d(w.driver.pos, pointAt(w, 'slipSpot')!)).toBeLessThan(1.5);
    expect(play(w, [])).toBe(true);
    expect(w.driver.loaded).toBe(true);
    expect(endedAs(w)).toBe('twelve');
  });

  it.each([3, 4, 5])('tased and cuffed on the couch: he is told why, and gets a lid on it (%i)', (seed) => {
    const w = make(seed);
    play(w, [], () => heard(w).includes('What is he wearing?'));
    for (let i = 0; i < 60 * 30 && w.driver.state !== 'cuffed'; i++)
      go(w, PERSONAS['arrests everybody']!(w, i));
    expect(w.driver.state).toBe('cuffed');
    expect(play(w, [])).toBe(true);
    expect(heard(w)).toContain("There's no kid. It was me on the phone. The whole time.");
    expect(wears(w)).toContain('diaperLid');
    expect(w.driver.loaded).toBe(true);
    expect(endedAs(w)).toBe('lid');
  });

  it('says nothing at all: the talk goes on to the cuffs by itself', () => {
    const w = make(4);
    for (let i = 0; i < 460 * 30 && !flag(w, 'ready'); i++) {
      const walks = dist2d(w.officer.pos, ROOM) > 0.4;
      go(w, { ...face(w, walks ? ROOM : w.driver.pos), ...(walks ? { move: { x: 0, z: 1 } } : {}) });
    }
    expect(flag(w, 'ready')).toBe(true);
  });
});
