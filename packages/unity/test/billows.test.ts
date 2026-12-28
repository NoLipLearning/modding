import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { flecks } from '../bridge/flecks';
import { createChips } from '../../client/src/render/chips';
import { elsewhere } from '../../client/src/render/elsewhere';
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
      Seen: say('Seen'),
      Burn: say('Burn'),
      Muzzles: true,
      Shot: say('Shot'),
      StepShots: say('StepShots', 0),
      SeenMuzzles: say('SeenMuzzles'),
      StepSmoke: say('StepSmoke', 1),
      StepWater: (...a: unknown[]) => {
        said.push(['StepWater', ...a]);
        // One of them came down.
        (a[3] as Float32Array).set([1, 4, 0, 5, 0.04]);
        return 0;
      },
    };
    const none = () => {};
    (globalThis as { hosts?: unknown }).hosts = { flecks: { Place: say('Place'), Reset: none, Step: none, Count: () => 0, Billows } }; // prettier-ignore
    flecks();
  });
  afterEach(() => {
    for (const k of ['chips', 'puffs', 'drops', 'fire', 'muzzle'] as const) delete elsewhere[k];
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
    expect([pool, dt, water]).toEqual([0, 0.02, null]);
    expect([...(fresh as Float32Array)].slice(12, 18)).toEqual([1, 1, 2, 0, 3, 0]);
    expect(fresh).toHaveLength(24);
    // It knows the walls it has to stay out of, without a shot having been fired.
    expect(told('Place')).toHaveLength(1);
    expect(draw(room)).toBe(0);
    expect(told('Seen')).toEqual([['Seen', 0]]);
    room.visible = false;
    draw(room);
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
    draw(scene);
    expect(said.map(([n]) => n).filter((n) => n.includes('Shot') || n.includes('Muzzles'))).toEqual([]);
    f.flash({ x: 1, y: 2, z: 3 }, 0, { dir: { x: 0, y: 0, z: -1 }, gun: 'rifle', t: 0 });
    f.flash({ x: 1, y: 2, z: 3 }, 1);
    expect(told('Shot').map(([, a]) => [...(a as Float32Array)])).toEqual([[1, 2, 3, 0, 0, -1, 1, 0]]);
    draw(scene);
    expect(told('SeenMuzzles')).toHaveLength(1);
    expect(scene.children.filter((c) => (c as THREE.PointLight).isPointLight && (c as THREE.PointLight).intensity > 0)).toHaveLength(2); // prettier-ignore
    f.update(0.02);
    draw(scene);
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
    expect(draw(a.group) + draw(b.group)).toBe(0);
    expect(told('Burn')).toHaveLength(1);
    const [, id, t, size, to] = told('Burn')[0]!;
    expect([id, t, size, (to as Float32Array)[12]]).toEqual([0, 3, 1, 7]);
  });
});
