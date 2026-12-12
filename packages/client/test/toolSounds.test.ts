import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import type { SimEvent } from '@ci/shared';
import { DEFAULT_EQUIPMENT, type Frame } from '@ci/sim';
import { audioLog } from '../src/audio/sfx';
import { createToolCues, toolSounds, type CueState } from '../src/audio/toolSounds';
import { createMateTools, DRAW_SECONDS, KICK_ANGLE } from '../src/render/worldTools';
import { createChestReplay } from '../src/video/chestReplay';
import type { ChestRig } from '../src/render/viewmodel';
import type { WorldViews } from '../src/views';

const base: CueState = {
  weapon: 0,
  reload: 0,
  empty: false,
  guard: false,
  arc: false,
  left: 0,
  landed: 0,
  lying: 0,
  surface: 'road',
};

describe('tool sound cues', () => {
  test('each thing is heard once, when it happens', () => {
    const c = createToolCues();
    expect(c.update(base)).toEqual([]); // the first frame only remembers
    expect(c.update({ ...base, weapon: 1 })).toEqual(['draw']);
    expect(c.update({ ...base, weapon: 1 })).toEqual([]);
    expect(c.update({ ...base, weapon: 1, landed: 1 })).toEqual(['casing']);
    expect(c.update({ ...base, weapon: 1, landed: 1, empty: true })).toEqual(['slideLock']);
    expect(c.update({ ...base, weapon: 0, landed: 1, empty: true })).toEqual(['holster']);
  });

  test('a reload is heard in stages, and the slide only runs forward if it was locked back', () => {
    const run = (empty: boolean) => {
      const c = createToolCues();
      const said: string[] = [];
      c.update({ ...base, weapon: 1, empty });
      for (let r = 0.02; r < 1; r += 0.02) said.push(...c.update({ ...base, weapon: 1, empty, reload: r }));
      return said;
    };
    expect(run(true)).toEqual(['magOut', 'magIn', 'slide']);
    expect(run(false)).toEqual(['magOut', 'magIn']);
  });

  test('the taser arcs, ticks four times a second, and its wires are heard dropping', () => {
    const c = createToolCues();
    const tz = { ...base, weapon: 2 };
    c.update(tz);
    expect(c.update({ ...tz, arc: true, left: 5.5 })).toEqual(['taserArc']);
    const ticks: string[] = [];
    for (let left = 5.49; left > 4.5; left -= 1 / 60) ticks.push(...c.update({ ...tz, arc: true, left }));
    expect(ticks.filter((n) => n === 'taserTick')).toHaveLength(4);
    expect(c.update({ ...tz, lying: 1 })).toEqual(['wire']);
  });

  test('the spray guard clicks both ways; a pause or a seek makes no sound', () => {
    const c = createToolCues();
    const sp = { ...base, weapon: 3 };
    c.update(sp);
    expect(c.update({ ...sp, guard: true })).toEqual(['guard']);
    expect(c.update({ ...sp, guard: false })).toEqual(['guard']);
    expect(c.update({ ...sp, weapon: 1 }, true)).toEqual([]);
    c.reset();
    expect(c.update({ ...base, weapon: 2 })).toEqual([]);
  });

  test('every sound writes its name to the audio log, the casing with its ground', () => {
    audioLog.length = 0;
    toolSounds.draw();
    toolSounds.holster();
    toolSounds.slideLock();
    toolSounds.slide();
    toolSounds.magOut();
    toolSounds.magIn();
    toolSounds.casing('tile');
    toolSounds.casing('grass');
    toolSounds.taserArc();
    toolSounds.taserTick();
    toolSounds.wire();
    toolSounds.guard();
    expect(audioLog).toEqual([
      'tool:draw',
      'tool:holster',
      'tool:slideLock',
      'tool:slide',
      'tool:magOut',
      'tool:magIn',
      'tool:casing:tile',
      'tool:casing:grass',
      'tool:taserArc',
      'tool:taserTick',
      'tool:wire',
      'tool:guard',
    ]);
  });
});

describe("a partner's tool", () => {
  const shown = (hand: THREE.Group) => hand.children[0]!.children.map((m) => m.visible);

  test('shows the model for the weapon they hold, one at a time', () => {
    const hand = new THREE.Group();
    const tools = createMateTools(hand);
    tools.set(1, 0, 0);
    expect(shown(hand)).toEqual([true, false, false, false]);
    tools.set(2, 0, 1);
    expect(shown(hand)).toEqual([false, true, false, false]);
    tools.set(3, 0, 2);
    expect(shown(hand)).toEqual([false, false, true, false]);
    tools.set(4, 0, 2.5);
    expect(shown(hand)).toEqual([false, false, false, true]);
    tools.set(0, 0, 3);
    expect(shown(hand)).toEqual([false, false, false, false]);
    expect(tools.look().tool).toBe(0);
  });

  test('swings up on the draw and tips back on a shot', () => {
    const hand = new THREE.Group();
    const tools = createMateTools(hand);
    tools.set(0, 0, 10);
    tools.set(1, 0, 10.01);
    expect(tools.look().rise).toBe(0);
    tools.set(1, 0, 10.01 + DRAW_SECONDS / 2);
    const half = tools.look().rise;
    expect(half).toBeGreaterThan(0.5);
    expect(half).toBeLessThan(1);
    expect(hand.children[0]!.rotation.x).toBeLessThan(0); // muzzle still dipped
    tools.set(1, 0, 11);
    expect(tools.look().rise).toBe(1);
    expect(hand.children[0]!.rotation.x).toBe(0);
    tools.set(1, 1, 11.1);
    expect(tools.look().kick).toBeCloseTo(KICK_ANGLE);
    expect(hand.children[0]!.rotation.x).toBeCloseTo(KICK_ANGLE);
    // A video rewind: the clock runs back, the tool is simply up.
    tools.set(1, 0, 2);
    expect(tools.look().rise).toBe(1);
  });
});

describe('the incident video rebuilds the tools from the events', () => {
  const calls: string[] = [];
  const set: unknown[][] = [];
  let taser = { armed: true, linked: false, left: 0 };
  let empty = false;
  let charges = -1;
  const chest = {
    shot: () => calls.push('shot'),
    dryFire: () => calls.push('dryFire'),
    taserFired: () => calls.push('taserFired'),
    sprayPressed: () => calls.push('sprayPressed'),
    pistolState: (e: boolean) => (empty = e),
    taserState: (s: typeof taser) => (taser = s),
    sprayState: (c: number) => (charges = c),
    longGunLook: () => {},
    moving: () => undefined,
    settle: () => undefined,
    set: (...a: unknown[]) => set.push(a),
    muzzleWorld: () => new THREE.Vector3(),
    sprayLook: () => ({ guard: 0, lit: 0, press: 0 }),
    taserLook: () => ({ readout: '', arc: false, doors: false }),
    pistolLook: () => ({ slide: 0, casings: 0, landed: 0 }),
  } as unknown as ChestRig;
  const views = {
    extras: [],
    teammates: [],
    driver: undefined,
    camera: new THREE.Object3D(),
  } as unknown as WorldViews;
  const fo = (weapon: number) =>
    ({
      pos: { x: 0, y: 0, z: 0 },
      vel: { x: 0, y: 0, z: 0 },
      yaw: 0,
      pitch: 0,
      weapon,
      aimBlend: 0,
      recoil: 0,
      fl: false,
      alive: true,
    }) as unknown as Frame['officer'];
  const ev = (t: number, type: string, extra: object = {}) => ({ t, type, ...extra }) as unknown as SimEvent;
  const at = { a: { x: 0, y: 1, z: 0 }, b: { x: 0, y: 1, z: -3 } };

  test('rounds, reloads, the cartridge and the spray bursts are counted from the recording', () => {
    const r = createChestReplay({ chest, views });
    const mag = DEFAULT_EQUIPMENT.pistol.magSize;
    for (let i = 0; i < mag; i++) r.event(ev(1 + i * 0.2, 'shot', { by: 'officer' }), true, 0);
    expect(calls.filter((c) => c === 'shot')).toHaveLength(mag);
    r.event(ev(4.5, 'shot', { by: 'driver' }), true, 0); // the suspect's shot is not ours
    r.event(ev(4.6, 'shot', { by: 'officer', oi: 1 }), true, 0); // nor is a partner's
    expect(calls.filter((c) => c === 'shot')).toHaveLength(mag);
    r.pose(fo(1), 0, 5, 0, 0, 1 / 30);
    expect(empty).toBe(true);
    expect(r.look(0, 5).ammo).toBe(0);

    r.event(ev(6, 'reload', { weapon: 'pistol' }), true, 0);
    r.pose(fo(1), 0, 6.8, 0, 0, 1 / 30);
    expect(set.at(-1)![6]).toBeCloseTo(0.8 / DEFAULT_EQUIPMENT.pistol.reloadTime);
    expect(set.at(-1)![7]).toBeCloseTo(1 / 30); // the hands move at the video's pace
    r.pose(fo(1), 0, 8, 0, 0, 0); // frozen frame: no time passes
    expect(set.at(-1)![7]).toBe(0);
    expect(empty).toBe(false);
    expect(r.look(0, 8)).toMatchObject({ ammo: mag, reload: 0 });

    r.event(ev(9, 'taser', { hit: true, ...at }), true, 0);
    r.pose(fo(2), 0, 10, 0, 0, 1 / 30);
    expect(taser.armed).toBe(false);
    expect(taser.linked).toBe(true);
    expect(taser.left).toBeCloseTo(DEFAULT_EQUIPMENT.taser.tasedFor - 1);
    r.event(ev(12, 'getUp'), true, 0);
    r.event(ev(13, 'reload', { weapon: 'taser' }), true, 0);
    r.pose(fo(2), 0, 16, 0, 0, 1 / 30);
    expect(taser).toEqual({ armed: true, linked: false, left: 0 });

    r.event(ev(17, 'spray', { hit: false, ...at }), true, 0);
    r.pose(fo(3), 0, 18, 0, 0, 1 / 30);
    expect(charges).toBe(DEFAULT_EQUIPMENT.pepper.charges - 1);
    r.event(ev(19, 'dryFire'), true, 0);
    expect(calls.slice(-2)).toEqual(['dryFire', 'sprayPressed']);
  });

  test('a seek replays the events silently and snaps the hands into place', () => {
    const r = createChestReplay({ chest, views });
    calls.length = 0;
    r.reset();
    r.event(ev(1, 'shot', { by: 'officer' }), false, 0);
    r.event(ev(2, 'taser', { hit: false, ...at }), false, 0);
    expect(calls).toEqual([]);
    r.pose(fo(1), 0, 3, 0, 0, 1 / 30);
    expect(set.at(-1)![7]).toBeUndefined();
    expect(r.look(0, 3)).toMatchObject({ ammo: DEFAULT_EQUIPMENT.pistol.magSize - 1, taserArmed: false });
    r.pose(fo(1), 0, 3.03, 0, 0, 1 / 30);
    expect(set.at(-1)![7]).toBeCloseTo(1 / 30);
  });
});
