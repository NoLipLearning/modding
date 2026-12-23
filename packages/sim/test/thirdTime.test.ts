import { appendFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildCatalog } from '@ci/shared';
import {
  addOfficer,
  callEnding,
  computeReview,
  createWorld,
  headlineFor,
  emptyInput,
  forwardKinematics,
  restore,
  sceneChoices,
  snapshot,
  stateHash,
  step,
  toRecording,
  type PlayerInput,
  type World,
} from '../src/index';
import { damageDriver, hitCivilian } from '../src/combat';
import { contentFolder } from './content';

/** "Third Time Today": the whole day, and every way the last hill can go. */
const REAL = buildCatalog(contentFolder('levels'), contentFolder('real'));
const CALL = REAL.incidents.find((i) => i.id === 'real-third-time-today')!;
const make = (seed = 1): World =>
  createWorld(REAL.levels[CALL.level]!, CALL, { seed, driverMode: 'asHappened' });
const flag = (w: World, f: string) => w.mission.flags.includes(f);
const go = (w: World, extra: Partial<PlayerInput> = {}) => step(w, { ...emptyInput(w), ...extra });
const ending = (w: World) => callEnding(CALL, computeReview(toRecording(w)))?.id;
const sceneId = (w: World) => (w.scene && w.scene.on >= 0 ? CALL.scenes![w.scene.on]!.id : '');
const gap = (w: World) => Math.hypot(w.driver.pos.x - w.officer.pos.x, w.driver.pos.z - w.officer.pos.z);

const KIND = [
  "What's your name?",
  'When did you last sleep?',
  'Tell them just like that',
  "I'll follow you over",
  'Leave the top strap off',
  "It's your bag",
  'Walk in with me',
  'Tell her what he told you',
];
const COLD = [
  'Did you take anything?',
  'Pat his pockets',
  'Let the medics look first',
  "They've got you now",
  'You have to wear them',
  'Let him look',
  'You have to go back in',
  "He's all yours",
];

/** Turns to a spot and walks to it. */
function toward(w: World, x: number, z: number, back = false): Partial<PlayerInput> {
  const o = w.officer.pos;
  return { yaw: Math.atan2(o.x - x, o.z - z), move: { x: 0, z: back ? -1 : 1 } };
}
const low = (w: World) =>
  ['lie', 'sitFloor', 'sit'].includes(w.driver.stage?.body ?? '') || w.driver.state === 'prone';
/** How high his chest is: on the sill, in the leaves, or on his feet. */
const chest = (w: World) =>
  w.driver.stage?.move?.name === 'tumbleOut'
    ? forwardKinematics(w.driver.pose, w.driver.pos, w.driver.yaw).spine.p.y - w.driver.pos.y
    : low(w)
      ? 0.25
      : 0.95;
const facing = (w: World): Partial<PlayerInput> => ({
  yaw: Math.atan2(w.officer.pos.x - w.driver.pos.x, w.officer.pos.z - w.driver.pos.z),
  pitch: Math.atan2(w.driver.pos.y + chest(w) - (w.officer.pos.y + 1.35), Math.max(0.5, gap(w))),
});
type How = (w: World) => Partial<PlayerInput>;
const HILL = [
  [8.4, 4.6],
  [8, -3.5],
  [5.2, -7],
  [4.2, -8],
] as const;
/** An ordinary player: answers, stays near, and on the hill walks round to the window. */
function play(w: World, wants: string[] | null, stop: (w: World) => boolean, seconds = 900, how?: How): void {
  let leg = 0;
  for (let i = 0; i < seconds * 30 && !w.mission.ended && !stop(w); i++) {
    const open = wants ? sceneChoices(w) : [];
    const mine = open.find((o) => wants!.includes(o.choice.label));
    let move: Partial<PlayerInput> = facing(w);
    if (flag(w, 'atHouse') && leg < HILL.length && !w.scene?.dark) {
      const [x, z] = HILL[leg]!;
      if (Math.hypot(w.officer.pos.x - x, w.officer.pos.z - z) < 0.6) leg++;
      move = toward(w, x, z);
    } else if (!flag(w, 'atHouse') && gap(w) > 2.6) move = toward(w, w.driver.pos.x, w.driver.pos.z);
    go(w, { ...move, ...(mine ? { ask: mine.id } : {}), ...how?.(w) });
  }
}
/** Up to the moment he comes out of the window. */
function toWindow(w: World, wants: string[] | null = KIND): void {
  play(w, wants, (x) => flag(x, 'putDown'));
  expect(flag(w, 'putDown'), `t ${w.t.toFixed(0)} scene ${sceneId(w)} ${w.scene?.node}`).toBe(true);
}
/** Backwards round the corner and up the hill, eyes on him. */
const backing: How = (w) => {
  const o = w.officer;
  const goal =
    o.pos.x < 7.4 && o.pos.z < -3.4
      ? { x: 8.6, z: -4.4 }
      : o.pos.z < 8.5
        ? { x: 7.6, z: 9.4 }
        : { x: -17, z: 13.5 };
  const dx = goal.x - o.pos.x;
  const dz = goal.z - o.pos.z;
  const d = Math.hypot(dx, dz) || 1;
  const yaw = facing(w).yaw!;
  return {
    ...facing(w),
    move: {
      x: (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / d,
      z: (-dx * Math.sin(yaw) - dz * Math.cos(yaw)) / d,
    },
  };
};
const over = (w: World) => !!w.mission.ended;
const finish = (w: World, how: How = () => ({}), seconds = 200) => {
  play(w, [], over, seconds, how);
  log(w, w.t);
};

/** THIRD_LOG=file: writes what happened there, for reading a run. */
const log = (w: World, from = 0) => {
  const file = process.env.THIRD_LOG;
  if (file)
    appendFileSync(
      file,
      [
        `== t ${w.t} ended ${w.mission.ended} as ${ending(w)}, hp ${w.driver.hp}/${w.officer.hp}: ${w.mission.flags.join()}`,
      ]
        .concat(w.events.filter((e) => e.t >= from).map((e) => JSON.stringify(e).slice(0, 190)))
        .join(String.fromCharCode(10)) + String.fromCharCode(10),
    );
};

describe('third time today', () => {
  it('plays the whole day, and lives if he knows you and the gun stays in', () => {
    const w = make();
    toWindow(w);
    expect(flag(w, 'trust')).toBe(true);
    // The gown came off at the house: he climbs out with nothing on but the paper band.
    expect(w.driver.stage?.wear).toEqual(['wristband', 'bare']);
    for (let i = 0; i < 30 * 40 && !over(w) && !flag(w, 'sat'); i++)
      go(w, {
        ...(gap(w) < 7 ? backing(w) : facing(w)),
        ...(sceneChoices(w)[0] ? { ask: sceneChoices(w)[0]!.id } : {}),
      });
    expect(flag(w, 'sat')).toBe(true);
    play(w, ["Yeah. I'm riding with you"], over, 90);
    expect(ending(w)).toBe('rode');
  });

  it('saying nothing at all still gets through the day', () => {
    const w = make(2);
    toWindow(w, null);
    expect(flag(w, 'trust')).toBe(false);
    finish(w, facing);
    expect(w.mission.ended, `${sceneId(w)} ${w.scene?.node} ${w.driver.state}`).toBeTruthy();
  });

  it('out of the window: over the sill, never through the wall, down in a heap, up and round to you', () => {
    // The wall and its opening, as in the level (tools: make-level.py): sill 0.62 m up, top 1.97 m.
    const [inside, outside, sill, top] = [-3.8, -4, 0.62, 1.97];
    const LIMBS = [
      ['hips', 'neck', 0.1],
      ['shoulderL', 'elbowL', 0.04],
      ['elbowL', 'handL', 0.03],
      ['shoulderR', 'elbowR', 0.04],
      ['elbowR', 'handR', 0.03],
      ['hipL', 'kneeL', 0.05],
      ['kneeL', 'footL', 0.03],
      ['hipR', 'kneeR', 0.05],
      ['kneeR', 'footR', 0.03],
    ] as const;
    const w = make(6);
    toWindow(w, COLD);
    play(w, [], (x) => !!x.driver.stage?.move, 30, facing);
    w.officer.pos.x = 5.9;
    w.officer.pos.z = -7.2;
    const bad: string[] = [];
    let [low, yaw, spin] = [9, w.driver.yaw, 0];
    const from = w.t;
    while (w.t - from < 3.2) {
      go(w, facing(w));
      const d = w.driver;
      const t = (w.t - from).toFixed(2);
      const at = forwardKinematics(d.pose, d.pos, d.yaw);
      low = Math.min(low, at.hips.p.y);
      // The middle of his head: a whole head's breadth from being buried.
      const head = at.neck.p.y + at.neck.R[4]! * 0.31;
      if (head < 0.14) bad.push(`${t} head ${head.toFixed(2)}`);
      for (const [a, b, r] of LIMBS) {
        const [p, q] = [at[a].p, at[b].p];
        for (const z of [inside, outside]) {
          if (p.z > z === q.z > z) continue;
          const y = p.y + ((q.y - p.y) * (z - p.z)) / (q.z - p.z);
          if (y - r < sill || y + r > top) bad.push(`${t} ${a}-${b} ${y.toFixed(2)} at ${z}`);
        }
        if (Math.min(p.y, q.y) < -0.06)
          bad.push(`${t} ${a}-${b} ${Math.min(p.y, q.y).toFixed(2)} in the ground`);
      }
      const turned = Math.abs(Math.atan2(Math.sin(d.yaw - yaw), Math.cos(d.yaw - yaw)));
      spin = Math.max(spin, turned);
      yaw = d.yaw;
    }
    expect(bad).toEqual([]);
    expect(low).toBeLessThan(0.32);
    // No spinning round on his belly in one go.
    expect(spin).toBeLessThan(0.2);
  });

  it('shot on the hill: about nine seconds after he shows, and both answers have their ending', () => {
    for (const [label, id] of [
      ["He didn't have anything", 'nothing'],
      ['I thought he had it', 'fear'],
    ] as const) {
      const w = make(3);
      toWindow(w, COLD);
      const t0 = w.t;
      let shot = 0;
      for (let i = 0; i < 30 * 30 && w.driver.hp > 0 && !over(w); i++) {
        const near = gap(w) < 3.2 && w.driver.pos.z < 20 && w.t - t0 > 3;
        if (near && !shot)
          shot = w.t - w.events.find((e) => e.type === 'speak' && e.t > t0 && e.who === 'officer')!.t;
        // Backs up to the top of the slope and stops there.
        go(w, {
          ...(w.officer.pos.z < 3 ? backing(w) : facing(w)),
          weapon: 1,
          aim: true,
          fire: near && i % 8 < 2,
        });
      }
      expect(w.driver.hp).toBeLessThanOrEqual(0);
      log(w, w.t);
      if (process.env.THIRD_LOG) appendFileSync(process.env.THIRD_LOG, `shot after ${shot}\n`);
      expect(shot).toBeGreaterThan(7);
      expect(shot).toBeLessThan(17);
      play(w, [label], over, 200);
      expect(w.mission.ended).toBeTruthy();
      expect(ending(w), `hp ${w.driver.hp}`).toBe(id);
    }
  });

  it('tased, or cuffed after it, ends', () => {
    for (const cuff of [true, false]) {
      const w = make(4);
      toWindow(w, COLD);
      for (let i = 0; i < 30 * 30 && !w.events.some((e) => e.type === 'tased') && !over(w); i++)
        go(w, { ...(gap(w) > 4 ? facing(w) : backing(w)), weapon: 2, fire: gap(w) < 4.5 && i % 8 < 2 });
      expect(w.events.some((e) => e.type === 'tased')).toBe(true);
      finish(
        w,
        (x) =>
          cuff
            ? {
                ...(gap(x) > 1.2 ? toward(x, x.driver.pos.x, x.driver.pos.z) : facing(x)),
                weapon: 0,
                interact: true,
              }
            : { weapon: 0 },
        120,
      );
      expect(w.mission.ended, `${cuff} ${sceneId(w)} ${w.scene?.node} ${w.driver.state}`).toBeTruthy();
      expect(ending(w)).toBe(cuff ? 'cuffed' : 'held');
    }
  });

  it('he reaches you when you stand still and he has no reason to stop', () => {
    const w = make(5);
    toWindow(w, COLD);
    play(w, [], (x) => flag(x, 'attacked') || over(x), 40, facing);
    expect(flag(w, 'attacked')).toBe(true);
    finish(w, facing, 150);
    expect(w.mission.ended, `${sceneId(w)} ${w.scene?.node} ${w.driver.state}`).toBeTruthy();
  });

  it('go back up the hill in time, keep going, and he runs out of hill', () => {
    const w = make(6);
    const wants = [...COLD, "I'm gonna back up", 'Back up the hill'];
    play(w, wants, (x) => sceneId(x) === 'hill' && x.scene?.node === 'back');
    play(w, wants, (x) => flag(x, 'tired') || over(x), 60, backing);
    log(w, w.t - 30);
    expect(flag(w, 'tired')).toBe(true);
    finish(w);
    expect(ending(w)).toBe('sat');
  });

  it('waiting for Unit 14 means he is taken down by hand', () => {
    const w = make(7);
    toWindow(w, [...COLD, "They won't come till it's down", 'Wait for Unit 14']);
    play(w, [], (x) => flag(x, 'taken') || over(x), 40, facing);
    expect(flag(w, 'taken')).toBe(true);
    finish(w);
    expect(ending(w)).toBe('held');
  });

  const zones: [string, (w: World) => boolean][] = [
    ['library', (w) => w.t > 14],
    ['road', (w) => flag(w, 'atRoad') && sceneId(w) === 'road'],
    ['clinic', (w) => flag(w, 'atClinic') && sceneId(w) === 'clinic'],
  ];
  it.each(zones)('spoiled at the %s: a gun, an order or a taser goes on with the day', (_name, there) => {
    for (const what of ['gun', 'order', 'taser'] as const) {
      const w = make(8);
      play(w, KIND, there);
      const at = w.t;
      const seen = w.scene!.done.length;
      play(
        w,
        KIND,
        (x) => x.t > at + 6,
        20,
        (x) =>
          what === 'order'
            ? x.t < at + 0.1
              ? { command: 'ground' }
              : {}
            : { weapon: what === 'gun' ? 1 : 2, fire: what === 'taser' && Math.floor(x.t * 30) % 8 < 2 },
      );
      play(
        w,
        KIND,
        (x) => flag(x, 'putDown'),
        900,
        () => ({ weapon: 0 }),
      );
      if (!flag(w, 'putDown')) log(w, at - 1);
      expect(
        flag(w, 'putDown'),
        `${what} ${sceneId(w)} ${w.scene?.node} done ${seen} ${w.driver.state}`,
      ).toBe(true);
    }
  });
  it.each(zones)('shot or cuffed at the %s ends the call there', (_name, there) => {
    for (const what of ['shot', 'cuffed'] as const) {
      const w = make(9);
      play(w, KIND, there);
      const at = w.t;
      const tap = (x: World) => Math.floor(x.t * 30) % 8 < 2;
      const tased = (x: World) => x.events.some((e) => e.type === 'tased');
      play(
        w,
        KIND,
        (x) => (what === 'shot' ? x.driver.hp <= 0 : x.driver.state === 'cuffed'),
        30,
        (x) =>
          what === 'shot'
            ? { weapon: 1, aim: true, fire: tap(x) }
            : tased(x)
              ? {
                  ...(gap(x) > 1.1 ? toward(x, x.driver.pos.x, x.driver.pos.z) : {}),
                  weapon: 0,
                  interact: true,
                }
              : { weapon: 2, fire: tap(x) },
      );
      finish(w, () => ({ weapon: 0 }), 90);
      if (!w.mission.ended) log(w, at);
      expect(w.mission.ended, `${what} ${sceneId(w)} ${w.driver.state} ${w.driver.hp}`).toBeTruthy();
      expect(ending(w)).toBe(what === 'shot' ? 'morning' : 'cuffed');
    }
  });

  const HELPERS = ['desk', 'medic', 'nurse'] as const;
  it.each(zones)('the other person at the %s shot, or gone: the call still ends', (_name, there) => {
    const who = HELPERS[zones.findIndex((z) => z[1] === there)]!;
    for (const what of ['shot', 'gone'] as const) {
      const w = make(11);
      play(w, KIND, there);
      const c = w.civilians.find((x) => x.id === who)!;
      if (what === 'shot') hitCivilian(w, who, 'torso', 100, 'officer');
      else c.state = 'gone';
      // And the talk is broken off, so somebody has to pick it up again.
      play(
        w,
        KIND,
        (x) => !!x.scene!.rough,
        12,
        () => ({ weapon: 1 }),
      );
      play(
        w,
        KIND,
        (x) => over(x) || flag(x, 'putDown'),
        900,
        () => ({ weapon: 0 }),
      );
      expect(over(w) || flag(w, 'putDown'), `${what} ${sceneId(w)} ${w.scene?.node}`).toBe(true);
      if (what === 'shot') expect(ending(w)).toBe('worse');
    }
  });

  it('a wound that does not put him down ends it too', () => {
    const w = make(12);
    play(w, KIND, zones[0]![1]);
    play(
      w,
      [],
      (x) => x.driver.wounded,
      20,
      (x) => ({
        weapon: 1,
        aim: true,
        fire: Math.floor(x.t * 30) % 8 < 2,
      }),
    );
    expect(w.driver.hp).toBeGreaterThan(0);
    finish(w, () => ({ weapon: 0 }), 90);
    expect(ending(w)).toBe('injured');
  });

  it('left standing at the top of the hill, he comes to you', () => {
    const w = make(13);
    play(w, KIND, (x) => flag(x, 'atHouse') && !x.scene?.dark);
    for (let i = 0; i < 30 * 400 && !over(w); i++) go(w);
    expect(over(w), `${sceneId(w)} ${w.scene?.node}`).toBe(true);
  });

  it('shot at the window with the leg in his hand: nobody can say he put it down', () => {
    const w = make(14);
    play(w, COLD, (x) => sceneId(x) === 'hill' && x.scene?.node !== 'top' && gap(x) < 7);
    for (let i = 0; i < 6 && w.driver.hp > 0; i++) damageDriver(w, 'head');
    expect(flag(w, 'putDown')).toBe(false);
    const said = new Set<string>();
    play(w, ['He had a table leg'], over, 200, (x) => {
      for (const c of sceneChoices(x)) said.add(c.choice.label);
      return {};
    });
    expect([...said]).toContain('He had a table leg');
    expect([...said]).not.toContain("He didn't have anything");
    expect(ending(w)).toBe('fear');
  });

  it('the review and the paper leave their jokes out of it', () => {
    const w = make(15);
    play(w, KIND, zones[0]![1]);
    for (let i = 0; i < 6 && w.driver.hp > 0; i++) damageDriver(w, 'head');
    finish(w, () => ({ weapon: 0 }), 90);
    const rec = toRecording(w);
    const r = computeReview(rec);
    const own = CALL.serious!;
    expect(rec.suspect).toBe('man');
    expect(r.ia!.fates[0]).toEqual({ who: 'The man', fate: own.fates.dead });
    expect(r.ia!.cover).toBe(own.cover.dead);
    expect(headlineFor(r).headline).toBe(own.news.dead[0]);
  });

  it('plays the same twice, and for a friend who joins halfway', () => {
    const a = make(10);
    addOfficer(a);
    toWindow(a);
    const wire = JSON.parse(JSON.stringify(snapshot(a))) as ReturnType<typeof snapshot>;
    const b = restore(REAL.levels[CALL.level]!, CALL, wire);
    for (let i = 0; i < 300; i++) {
      go(a, facing(a));
      go(b, facing(b));
    }
    expect(stateHash(b)).toBe(stateHash(a));
  });
});
