import { IncidentSchema, loadLevel, type SimEvent } from '@ci/shared';
import {
  createWorld,
  emptyInput,
  FIRE_CREW,
  forwardKinematics,
  particlesFromSkeleton,
  POSES,
  step,
  type Frame,
} from '@ci/sim';
import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import levelJson from '../../../content/levels/route9.json';
import incidentJson from '../../../content/incidents/traffic-stop.json';
import type { HumanView } from '../src/render/humanView';
import { pelletShots } from '../src/render/pellets';
import { frameAt } from '../src/video/frames';
import { civFace, civLies, createWorldViews, woundedBody, type WorldViews } from '../src/views';

/** Everybody who is not a suspect goes down limp: how that is drawn, replayed and wounded. */

type Civ = NonNullable<Frame['civilians']>[number];
type Shot = Extract<SimEvent, { type: 'shot' }>;

const template = (() => {
  const w = createWorld(
    loadLevel(levelJson),
    { ...IncidentSchema.parse(incidentJson), scenes: undefined },
    { seed: 1, driverMode: 'comply' },
  );
  for (let i = 0; i < 6; i++) step(w, emptyInput(w));
  return w.frames[0]!;
})();
/** A limp body lying around `x`, `z`. */
const lying = (x: number, z: number): number[] =>
  Array.from(particlesFromSkeleton(forwardKinematics(POSES.down, { x, y: 0, z }, 0)));

const spot = (x: number) => ({ pos: { x, y: 0, z: 9 }, yaw: 0 });
const stand = POSES.idle.slice();
/** A frame with one of each: a bystander, a passer-by, a medic, a firefighter and the K9 handler. */
const frame = (t: number, body?: number[], civ: Partial<Civ> = {}): Frame => {
  const b = body ? { body } : {};
  const down = body ? { down: true } : {};
  return {
    ...template,
    t,
    civilians: [{ ...spot(2), pose: stand, phone: false, gone: false, ...b, ...civ }],
    walkers: [{ ...spot(4), phase: 0, ...down, ...b }],
    ems: { medics: [{ ...spot(6), pose: stand, ...down, ...b }], gurney: null },
    fireCrew: {
      crew: FIRE_CREW,
      men: [{ i: 0, x: 8, z: 9, yaw: 0, act: body ? 'down' : 'stand', for: 0, ...b }],
      jets: [],
    },
    k9: { dog: { ...spot(12), mode: 'heel' as never }, handler: { ...spot(10), ...down, ...b } },
  };
};
const people = (f: Frame) => [
  f.civilians![0]!,
  f.walkers![0]!,
  f.ems!.medics[0]!,
  f.fireCrew!.men[0]!,
  f.k9!.handler,
];
const IDS = ['bob', 'walker:0', 'medic:0', 'fire:0', 'k9:handler'];
const PLACES = [2, 4, 6, 8, 10];

describe('a limp body between two frames of a recording', () => {
  test('goes from the one to the other, for every kind of person', () => {
    const f = frameAt([frame(0, lying(0, 0)), frame(0.1, lying(1, 2))], 0.05)!;
    const want = lying(0.5, 1);
    for (const { body } of people(f)) {
      expect(body).toHaveLength(45);
      body!.forEach((v, i) => expect(v).toBeCloseTo(want[i]!, 9));
    }
  });
  test('at rest it is the very same array, not a copy', () => {
    const b = lying(0, 0);
    for (const p of people(frameAt([frame(0, b), frame(0.1, b)], 0.05)!)) expect(p.body).toBe(b);
  });
  test('going down and getting up, it is as the earlier frame has it', () => {
    const b = lying(0, 0);
    for (const p of people(frameAt([frame(0, b), frame(0.1)], 0.05)!)) expect(p.body).toBe(b);
    for (const p of people(frameAt([frame(0), frame(0.1, b)], 0.05)!)) expect(p).not.toHaveProperty('body');
  });
});

describe('the face of somebody who was hit', () => {
  const civ = (o: Partial<Civ>) => frame(0, undefined, o).civilians![0]!;
  test('hurts while they lie there and recovers once they are up, wherever the video is wound to', () => {
    const hit = { hurt: 5, dead: Infinity };
    expect(civFace(hit, 4, false)).toBeUndefined();
    expect(civFace(hit, 5.5, false)).toBe('pain');
    expect(civFace(hit, 9, true)).toBe('pain');
    expect(civFace(hit, 12, false)).toBeUndefined();
    expect(civFace(hit, 9, true)).toBe('pain');
    expect(civFace({ hurt: 5, dead: 8 }, 12, false)).toBe('out');
  });
  test('lying is limp or posed lying, and not on hands and knees', () => {
    expect(civLies(civ({ body: lying(0, 0) }))).toBe(true);
    expect(civLies(civ({ pose: POSES.down.slice() }))).toBe(true);
    for (const p of ['idle', 'crawl', 'kneel', 'sit'] as const)
      expect(civLies(civ({ pose: POSES[p].slice() })), p).toBe(false);
  });
});

describe('drawn', () => {
  let views: WorldViews;
  beforeAll(() => {
    // Node has no canvas (one that takes every stroke and draws nothing) and no model files.
    const g: object = new Proxy(
      {},
      { get: (_t, k) => (k === 'then' ? undefined : () => g), set: () => true },
    );
    const el = () => ({ width: 0, height: 0, getContext: () => g });
    vi.stubGlobal('document', { createElement: el, createElementNS: el });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    views = createWorldViews(loadLevel(levelJson), 1);
    views.setCivilians([{ id: 'bob' }] as never);
    for (let i = 0; i < 3; i++) views.applyFrame(frame(i / 30));
  }, 60000);
  afterAll(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const hitOn = (id: string): NonNullable<Shot['hit']> =>
    ({ kind: 'civilian', id, zone: 'torso', part: 1, local: {}, p: {}, n: {} }) as never;
  const shot = (id: string, o: Partial<Shot> = {}): Shot =>
    ({ t: 1, type: 'shot', by: 'officer', dir: { x: 0, y: 0, z: 1 }, hit: hitOn(id), ...o }) as Shot;
  const everyone = (): HumanView[] =>
    IDS.map((id) => {
      const h = woundedBody(shot(id), views);
      expect(h, id).toBeDefined();
      return h!;
    });

  test('a round finds whoever it hit, and not the suspect', () => {
    const all = everyone();
    expect(new Set(all).size).toBe(IDS.length);
    expect(all).not.toContain(views.driver);
    expect(all.map((h) => h.root.position.x)).toEqual(PLACES);
  });

  test('never the suspect in place of somebody with no body here, pellets included', () => {
    const pellet = (id: string) =>
      pelletShots(shot('bob', { pellets: [{ dir: { x: 0, y: 0, z: 1 }, hit: hitOn(id) }] }))[0]!;
    for (const id of ['nobody', 'walker:99', 'medic:9', 'fire:99']) {
      expect(woundedBody(shot(id), views), id).toBeUndefined();
      expect(woundedBody(shot(id, { si: 1 }), views), id).toBeUndefined();
      expect(woundedBody(pellet(id), views), id).toBeUndefined();
    }
    expect(woundedBody(pellet('medic:0'), views)).toBe(everyone()[2]);
    expect(woundedBody({ t: 1, type: 'shot', hit: { kind: 'driver' } } as never, views)).toBe(views.driver);
  });

  test('limp, each lies where the body is; up again, each stands', () => {
    const neck = (h: HumanView) => {
      h.root.updateWorldMatrix(true, true);
      return h.pivots.neck!.getWorldPosition(new THREE.Vector3());
    };
    const all = everyone();
    for (const h of all) expect(neck(h).y).toBeGreaterThan(1);
    const b = lying(20, 30);
    const want = forwardKinematics(POSES.down, { x: 20, y: 0, z: 30 }, 0).neck.p;
    // Long enough for the change-over from standing to be done.
    for (let t = 1; t < 3; t += 0.1) views.applyFrame(frame(t, b, { phone: true }));
    for (const h of all) expect(neck(h).distanceTo(want as THREE.Vector3)).toBeLessThan(0.05);
    expect(all[0]!.phone.visible).toBe(false);
    for (let t = 3; t < 6; t += 0.1) views.applyFrame(frame(t));
    for (const h of all) expect(neck(h).y).toBeGreaterThan(1);
    expect(all.map((h) => h.root.position.x)).toEqual(PLACES);
  });

  test('everybody hit but alive looks hurt, not dead, and the dead look dead', () => {
    const all = everyone();
    const faces = all.map((h) => vi.spyOn(h, 'setFace'));
    const now = (t: number) => {
      views.applyFrame(frame(t, lying(20, 30)));
      return faces.map((f) => f.mock.lastCall![0]);
    };
    const hit = (t: number, dead: boolean) =>
      IDS.forEach((id) =>
        views.officerAct({ t, type: 'civilianHit', id, zone: 'leg', dead, weapon: 'pistol' } as never),
      );
    hit(6.1, false);
    expect(now(6.2)).toEqual(IDS.map(() => 'pain'));
    hit(6.3, true);
    expect(now(6.4)).toEqual(IDS.map(() => 'out'));
    // The replay wound back to before it killed them.
    expect(now(6.2)).toEqual(IDS.map(() => 'pain'));
    views.setSpeechScene('');
    faces.forEach((f) => f.mockRestore());
  });

  test('spray hurts, and shuts the eyes of, everybody', () => {
    const all = everyone();
    const faces = all.map((h) => vi.spyOn(h, 'setFace'));
    const reels = Object.fromEntries(IDS.map((id) => [id, [3, 1.5, 1] as [number, number, 1]]));
    views.applyFrame({ ...frame(6.5), reels });
    for (const [i, f] of faces.entries()) {
      expect(f.mock.lastCall![0], IDS[i]).toBe('pain');
      expect(f.mock.lastCall![4], IDS[i]).toMatchObject({ blind: true });
    }
    faces.forEach((f) => f.mockRestore());
  });

  test('a new rioter in the place of a dead one has a living face', () => {
    const face = vi.spyOn(views.civilians[0]!, 'setFace');
    const at = (t: number) => {
      views.applyFrame(frame(t));
      return face.mock.lastCall![0];
    };
    views.officerAct({ t: 7, type: 'civilianHit', id: 'bob', zone: 'head', dead: true } as never);
    expect(at(10)).toBe('out');
    views.officerAct({ t: 11, type: 'hordeSpawn', id: 'bob', weapon: 'fist' } as never);
    expect(at(12)).toBeUndefined();
  });
});
