import { readdirSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import { decorateLevel, LevelSchema, levelGeometry, placeBuildings, type Level } from '@ci/shared';
import type { Vehicle } from '@ci/sim';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { flecks } from '../bridge/flecks';
import { createBoomFx } from '../../client/src/render/boomFx';
import { createLumps } from '../../client/src/render/lumps';
import { createRain } from '../../client/src/render/rain';
import { createSprayMist } from '../../client/src/render/sprayMist';
import { createChips } from '../../client/src/render/chips';
import { elsewhere } from '../../client/src/render/elsewhere';
import { solidsOf } from '../../client/src/render/ceilings';
import { flames } from '../../client/src/render/flames';
import { createFlashLights } from '../../client/src/render/lights';
import { createPuffs } from '../../client/src/render/smokePuffs';
import { createDrops } from '../../client/src/render/water/waterDrops';

/** The Unity version draws smoke, fire and water in C# (packages/unity/bridge/billows.ts). There is never a second copy. */
type Said = [string, ...unknown[]];
let said: Said[] = [];
/** As the stage does it: what is hidden, or stands in something hidden, is not come past. */
const draw = (o: THREE.Object3D): number => {
  if (!o.visible) return 0;
  const m = o as THREE.InstancedMesh;
  m.onBeforeRender(null!, null!, null!, null!, null!, null!);
  const lumps = m.isInstancedMesh ? m.count : 0;
  return lumps + o.children.reduce((n, c) => n + draw(c), 0);
};
let [given, back, shown] = [0, 1, 1].map(() => new Float32Array(1)) as [Float32Array, Float32Array, Float32Array]; // prettier-ignore
/** One picture: everything is come past, then C# reads what was written down for it (BillowsUnity.cs, `Take`). */
const picture = (...all: THREE.Object3D[]): number => {
  const lumps = all.reduce((n, o) => n + draw(o), 0);
  const l = [...shown.slice(1, 1 + shown[0]!)];
  shown[0] = 0;
  for (let i = 0; i < l.length;) {
    const what = l[i++]!;
    const many = [0, 1, 0, 1 + l[i]!, 19, 1 + l[i]! * 13, 1, 0][what]!;
    said.push([
      ['', 'Seen', 'SeenMuzzles', 'Through', 'Burn', 'Haze', 'Rain', 'SeenGobs'][what]!,
      ...l.slice(i, i + many),
    ]);
    i += many;
  }
  return lumps;
};
const told = (name: string) => said.filter(([n]) => n === name);

describe('smoke, fire and water drawn elsewhere', () => {
  beforeEach(() => {
    said = [];
    const say =
      <T>(name: string, answer?: T) =>
      (...a: unknown[]) => (said.push([name, ...a]), answer as T);
    const Billows = {
      Smoke: say('Smoke', 0),
      Water: say('Water', 1),
      Seats: (s: Float32Array) => (said.push(['Seats', s]), told('Seats').length - 1),
      Clear: say('Clear'),
      Share: (...a: [Float32Array, Float32Array, Float32Array]) => void ([given, back, shown] = a),
      Muzzles: true,
      Shot: say('Shot'),
      StepShots: say('StepShots', 0),
      StepSmoke: (pool: number, dt: number, many: number, water: number) => (
        said.push(['StepSmoke', pool, dt, given.slice(0, many), given.slice(many, many + water)]),
        1
      ),
      StepWater: (pool: number, dt: number, many: number) => {
        said.push(['StepWater', pool, dt, given.slice(0, many)]);
        // One of them came down.
        back.set([1, 4, 0, 5, 0.04]);
        return 0;
      },
      Flights: say('Flights'),
      Free: say('Free', 1),
      Spray: say('Spray'),
      StepSpray: say('StepSpray'),
      ClearSpray: say('ClearSpray'),
      Gobs: say('Gobs'),
      ClearGobs: say('ClearGobs'),
      Gob: () => said.push(['Gob', ...given.slice(0, 20)]),
      // The first one comes to a wall at once, and slides down it afterwards.
      StepGobs: (dt: number, one: number) => {
        said.push(['StepGobs', dt, one]);
        const answered = told('AnswerGob').length > 0;
        back.set(dt || !answered ? [1, 0, answered ? 2 : 1, 1, answered ? 1.2 : 1.4, 2, 0, 1] : [0]);
        return 1;
      },
      AnswerGob: say('AnswerGob'),
    };
    const none = () => {};
    (globalThis as { hosts?: unknown }).hosts = { flecks: { Place: say('Place'), Reset: none, Step: none, Count: () => 0, Billows } }; // prettier-ignore
    flecks();
  });
  afterEach(() => {
    for (const k of [
      'chips',
      'puffs',
      'drops',
      'fire',
      'muzzle',
      'haze',
      'mist',
      'rain',
      'gobs',
      'free',
      'flights',
    ] as const)
      delete elsewhere[k];
    delete (globalThis as { hosts?: unknown }).hosts;
  });

  it('sends the smoke over once a picture, and says when it is really in it', () => {
    createChips(new THREE.Scene(), () => [{ center: { x: 1, y: 2, z: 3 }, half: { x: 4, y: 5, z: 6 } }]);
    const room = new THREE.Group();
    const p = createPuffs(2);
    room.add(p.mesh);
    p.update(0.02);
    expect(said.map(([n]) => n)).toEqual(['Smoke']);
    for (let i = 0; i < 5; i++) p.add(i, 1, 2, { up: 3, color: 0xffffff });
    expect(p.count()).toBe(2);
    p.update(0.02);
    const [, pool, dt, fresh, water] = told('StepSmoke')[0]!;
    expect([pool, dt, [...(water as Float32Array)]]).toEqual([0, 0.02, []]);
    expect([...(fresh as Float32Array)].slice(12, 18)).toEqual([1, 1, 2, 0, 3, 0]);
    expect(fresh).toHaveLength(24);
    // It knows the walls it has to stay out of, without a shot having been fired.
    expect(told('Place')).toHaveLength(1);
    expect(picture(room)).toBe(0);
    expect(told('Seen')).toEqual([['Seen', 0]]);
    room.visible = false;
    picture(room);
    expect(told('Seen')).toHaveLength(1);
    p.clear();
    expect(p.count()).toBe(0);
  });

  it('throws the water, and what lands may splash again', () => {
    const down: number[][] = [];
    const d = createDrops(50, (...at) => {
      down.push(at);
      d.burst(at[0], at[1], at[2], 3, 1);
    });
    d.throw(0, 1, 0, 1, 2, 3, 0.04);
    d.throw(0, 1, 0, 1, 2, 3, 0.04, 0.5);
    d.update(0.02);
    const fresh = told('StepWater')[0]![3] as Float32Array;
    expect([fresh[7], fresh[8], fresh[16]]).toEqual([9, 0, 0.5]);
    expect(down.map((x) => x.map((v) => +v.toFixed(3)))).toEqual([[4, 0, 5, 0.04]]);
    expect(d.count()).toBe(3);
    d.update(0.02);
    const spray = told('StepWater')[1]![3] as Float32Array;
    expect([spray.length, spray[8], spray[17], spray[26]]).toEqual([27, 1, 1, 1]);
  });

  it('gives a shot its flame, and the light stays as it was', () => {
    const scene = new THREE.Scene();
    const f = createFlashLights(scene);
    f.update(0.02);
    picture(scene);
    expect(said.map(([n]) => n).filter((n) => n.includes('Shot') || n.includes('Muzzles'))).toEqual([]);
    f.flash({ x: 1, y: 2, z: 3 }, 0, { dir: { x: 0, y: 0, z: -1 }, gun: 'rifle', t: 0 });
    f.flash({ x: 1, y: 2, z: 3 }, 1);
    expect(told('Shot').map(([, a]) => [...(a as Float32Array)])).toEqual([[1, 2, 3, 0, 0, -1, 1, 0]]);
    picture(scene);
    expect(told('SeenMuzzles')).toHaveLength(1);
    expect(scene.children.filter((c) => (c as THREE.PointLight).isPointLight && (c as THREE.PointLight).intensity > 0)).toHaveLength(2); // prettier-ignore
    f.update(0.02);
    picture(scene);
    // It is out: nothing more is asked or drawn.
    expect(told('SeenMuzzles')).toHaveLength(1);
    f.update(0.02);
    expect(told('StepShots')).toHaveLength(1);
  });

  it('burns where the fire stands, one set of seats for all that are alike', () => {
    const seats = [{ x: 0, y: 0, z: 0, h: 1 }];
    const [a, b] = [flames('a', seats), flames('b', seats)];
    expect(told('Seats')).toHaveLength(1);
    a.group.position.set(7, 0, 0);
    a.group.updateMatrixWorld(true);
    a.draw(3, 1);
    b.draw(3, 0);
    expect(picture(a.group, b.group)).toBe(0);
    expect(told('Burn')).toHaveLength(1);
    const [, id, t, size, ...to] = told('Burn')[0]!;
    expect([id, t, size, to[12]]).toEqual([0, 3, 1, 7]);
    // Water through both, said once; and in the next picture again.
    const cuts = [{ ax: 1, ay: 2, az: 3, bx: 4, by: 5, bz: 6, r: 7 }];
    for (const f of [a, b]) f.draw(3, 1, cuts);
    for (let i = 1; i < 3; i++) {
      picture(a.group, b.group);
      expect(told('Burn')).toHaveLength(1 + 2 * i);
      expect(told('Through').slice(1)).toEqual(Array(i).fill(['Through', 7, 1, 2, 3, 4, 5, 6, 7]));
    }
  });

  it('blows an ambulance up without the lumps of the browser', () => {
    const scene = new THREE.Scene();
    const car = { id: 'wreck:1', wreck: 1, pos: { x: 5, y: 0, z: 6 }, yaw: 0 } as unknown as Vehicle;
    createBoomFx(scene).apply([car], 1.3);
    const names: string[] = [];
    scene.traverseVisible((o) => (o as THREE.InstancedMesh).isInstancedMesh && names.push(o.name));
    picture(scene);
    const [, many, ...all] = told('Haze')[0] as [string, number, ...number[]];
    expect(many).toBeGreaterThan(20);
    expect(all.every(Number.isFinite)).toBe(true);
    expect(told('Flights')).toHaveLength(1);
    // Only its solid bits are lumps of the browser's own.
    expect(names.filter((n) => /fire|smoke/i.test(n))).toEqual([]);
    createBoomFx(new THREE.Scene()).apply([], 9);
  });

  it('sprays the same cloud for everybody, and not a dot of the browser', () => {
    const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    const scene = new THREE.Scene();
    const mist = createSprayMist(scene);
    mist.fired(v(0.2, 1.1, 0), v(0, 1.4, 0), v(0, 0, -1), 3.4, 0.32);
    // A friend's can is drawn elsewhere, but the burst is the same one.
    createSprayMist(scene).fired(v(9, 1.1, 0), v(0, 1.4, 0), v(0, 0, -1), 3.4, 0.32);
    const [a, b] = told('Spray');
    expect(a![1]).toBe(b![1]);
    expect(scene.children).toHaveLength(0);
    // Who is stung stays with the game's own code.
    for (let i = 0; i < 20; i++) mist.update(1 / 60, v(0, 1.4, -2));
    expect(mist.sting()).toBeGreaterThan(0);
    expect(told('StepSpray')).toHaveLength(20);
    mist.clear();
    mist.update(1 / 60, v(0, 1.4, -2));
    expect(told('StepSpray')).toHaveLength(20);
  });

  it('throws torn lumps, asks what the wall is like, and draws the streak there', () => {
    const scene = new THREE.Scene();
    const lumps = createLumps(scene, () => [], () => ({ x: 1, y: 1.4, z: 2.1 })); // prettier-ignore
    picture(scene);
    expect(told('SeenGobs')).toHaveLength(0);
    lumps.throw({ x: 1, y: 1.4, z: 1 }, { x: 0, y: 0, z: 1 }, 5, 3, 0x224488, true);
    expect(told('Gob')).toHaveLength(5);
    lumps.update(1 / 60);
    expect(told('AnswerGob')[0]!.slice(1, 3)).toEqual([0, true]);
    expect(lumps.streaks()).toBe(1);
    lumps.update(1 / 60);
    picture(scene);
    expect(told('SeenGobs')).toHaveLength(1);
    expect(scene.children.some((o) => (o as THREE.Mesh).geometry instanceof THREE.DodecahedronGeometry)).toBe(false); // prettier-ignore
  });

  it('rains only when it rains', () => {
    const scene = new THREE.Scene();
    const rain = createRain(scene);
    picture(scene);
    expect(told('Rain')).toHaveLength(0);
    rain.visible = true;
    picture(scene);
    expect(told('Rain')).toHaveLength(1);
  });

  it('has a roof over every building of every level, or it would rain inside', () => {
    const dir = new URL('../../../content/levels/', import.meta.url);
    const raw: Record<string, Level> = {};
    for (const f of readdirSync(dir)) {
      const l = LevelSchema.parse(JSON.parse(readFileSync(new URL(f, dir), 'utf8')));
      raw[l.id] = l;
    }
    const open: string[] = [];
    let many = 0;
    for (const id of Object.keys(raw)) {
      const level = decorateLevel(placeBuildings(raw[id]!, raw));
      const all = solidsOf(level);
      for (const { area: a, sign } of level.buildings ?? []) {
        many++;
        for (let i = 1; i < 100; i++) {
          const [x, z] = [a.minX + ((a.maxX - a.minX) * (i % 10)) / 10, a.minZ + ((a.maxZ - a.minZ) * Math.floor(i / 10)) / 10]; // prettier-ignore
          if (i % 10 === 0 || i < 10) continue;
          if (all.some(({ center: c, half: h }) => Math.abs(x - c.x) < h.x && Math.abs(z - c.z) < h.z && c.y + h.y > 2.2)) continue; // prettier-ignore
          open.push(`${id} ${sign ?? ''} at ${x}, ${z}`);
          break;
        }
      }
    }
    expect(many).toBeGreaterThan(30);
    expect(open).toEqual([]);
  });

  it('has a ceiling over every room, for the smoke to stop at', () => {
    const at = new URL('../../../content/levels/house.json', import.meta.url);
    const level = LevelSchema.parse(JSON.parse(readFileSync(at, 'utf8')));
    const all = solidsOf(level);
    expect(solidsOf(level)).toBe(all);
    const { floors, height } = level.interior!;
    const over = all.slice(-floors.length);
    expect(all.length).toBe(levelGeometry(level).colliders.length + floors.length);
    for (const b of over) expect(b.center.y - b.half.y).toBeLessThanOrEqual(height + 1e-6);
  });
});
