import { buildCatalog, carOnGround, dressSite, heightAt, type Level } from '@ci/shared';
import { describe, expect, it } from 'vitest';
import { createShift, createWorld, emptyInput, step, stepShift, type World } from '../src/index';
import { dropPerson } from '../src/bodies';
import { raycast } from '../src/raycast';
import { newCar } from '../src/vehicle';
import { contentFolder } from '../test/content';

/**
 * Dec 23, Eric: "add elevation around the town, like little hills". The hills must never grow through a street, a
 * building or a call, and everybody has to walk, fall and be shot on them like on flat ground.
 */
const cat = buildCatalog(contentFolder('levels'), contentFolder('incidents'));
const town = cat.levels.neighborhood!;
const SLACK = 0.05;
type Rect = { minX: number; maxX: number; minZ: number; maxZ: number };

/** The highest the ground gets inside a rectangle. */
function highest(level: Level, r: Rect): number {
  let top = 0;
  const nx = Math.max(1, Math.ceil((r.maxX - r.minX) / 0.5));
  const nz = Math.max(1, Math.ceil((r.maxZ - r.minZ) / 0.5));
  for (let i = 0; i <= nx; i++)
    for (let j = 0; j <= nz; j++)
      top = Math.max(
        top,
        heightAt(level, r.minX + ((r.maxX - r.minX) * i) / nx, r.minZ + ((r.maxZ - r.minZ) * j) / nz),
      );
  return top;
}

describe('the little hills in town', () => {
  it('there are some, and none is a cliff', () => {
    expect(town.hills!.length).toBeGreaterThan(20);
    for (const k of town.hills!) expect(k.h / Math.min(k.rx, k.rz), `${k.x},${k.z}`).toBeLessThan(0.3);
  });

  it('leave every street, building, room, door, thing and path flat', () => {
    const bad: string[] = [];
    const flat = (what: string, r: Rect) => {
      const h = highest(town, r);
      if (h > SLACK) bad.push(`${what} ${r.minX.toFixed(1)},${r.minZ.toFixed(1)} is on ${h.toFixed(2)} m`);
    };
    const spot = (what: string, p: { x: number; z: number }) =>
      flat(what, { minX: p.x, maxX: p.x, minZ: p.z, maxZ: p.z });
    for (const s of town.surfaces ?? []) flat(s.kind, s.area);
    // A yard tree may stand on one (it is drawn at its height, and its trunk is a solid); nothing else may.
    const trees = town.props.filter((p) => p.kind === 'tree').map((p) => p.pos);
    const trunk = (s: Rect) =>
      trees.some((t) => t.x > s.minX && t.x < s.maxX && t.z > s.minZ && t.z < s.maxZ);
    for (const s of town.solids) if (!trunk(s)) flat('solid', s);
    for (const r of town.interior?.rooms ?? []) for (const a of r.areas) flat('room', a);
    for (const d of town.doors ?? []) spot('door', d.hinge);
    for (const [n, p] of Object.entries(town.points)) spot(`point ${n}`, p);
    for (const p of town.props) if (p.kind !== 'tree') spot(p.kind, p.pos);
    expect(bad).toEqual([]);
  });

  it('leave every call flat, wherever in town it can happen', () => {
    let seen = 0;
    const bad = new Set<string>();
    for (const inc of cat.incidents.filter((i) => i.level === town.id))
      for (const site of (town.sites ?? []).filter((s) => s.kinds.some((k) => k === inc.site.kind))) {
        const dressed = dressSite(town, site, inc)!;
        const spots = [
          ...Object.entries(dressed.points ?? {}),
          ...(dressed.adds?.props ?? []).map((p) => [p.id ?? p.kind, p.pos] as const),
        ];
        seen += spots.length;
        for (const [n, p] of spots)
          if (
            p.y > -50 &&
            highest(town, { minX: p.x - 1, maxX: p.x + 1, minZ: p.z - 1, maxZ: p.z + 1 }) > 0.12
          )
            bad.add(`${inc.id} at ${site.id}: ${n} ${p.x.toFixed(1)},${p.z.toFixed(1)}`);
      }
    expect(seen).toBeGreaterThan(200);
    expect([...bad]).toEqual([]);
  });

  const big = town.hills![0]!;
  const call = cat.incidents.find((i) => i.level === town.id && i.civilians?.length)!;
  const make = (): World => createWorld(town, call, { seed: 4, driverMode: 'comply' });

  it('carry the officer over the top without a hop, and stop a shot at the slope', () => {
    const w = make();
    const o = w.officer;
    o.pos = { x: big.x, y: 0, z: big.z + big.rz + 1.5 };
    let top = 0;
    for (let i = 0; i < 260 && o.pos.z > big.z - 2; i++) {
      step(w, { ...emptyInput(w), yaw: 0, move: { x: 0, z: 1 } });
      expect(Math.abs(o.pos.y - heightAt(town, o.pos.x, o.pos.z))).toBeLessThan(0.06);
      top = Math.max(top, o.pos.y);
    }
    expect(top).toBeGreaterThan(big.h * 0.95);
    const from = { x: big.x, y: big.h / 2, z: big.z + big.rz + 1 };
    const hit = raycast(w, from, { x: 0, y: 0, z: -1 }, 40)!;
    expect(hit.kind === 'world' && hit.tag).toBe('ground');
    expect(hit.p.y).toBeCloseTo(heightAt(town, hit.p.x, hit.p.z), 1);
    expect(hit.p.z).toBeGreaterThan(big.z);
  });

  it('stand everybody else on the slope: suspect, bystander and walker', () => {
    const w = make();
    const at = () => ({ x: big.x + 1, y: 0, z: big.z + 1 });
    const h = heightAt(town, big.x + 1, big.z + 1);
    expect(h).toBeGreaterThan(0.8);
    w.driver.pos = at();
    w.driver.state = 'standing' as World['driver']['state'];
    w.walkers.push({ pos: at(), yaw: 0 } as World['walkers'][number]);
    w.civilians[0]!.pos = at();
    step(w, emptyInput(w));
    for (const p of [w.driver.pos, w.walkers.at(-1)!.pos, w.civilians[0]!.pos])
      expect(p.y).toBeCloseTo(heightAt(town, p.x, p.z), 3);
  });

  it.each(['shot', 'tase'] as const)('hold up a bystander and a passer-by who fall (%s)', (how) => {
    const w = make();
    const at = () => ({ x: big.x + 0.5, y: big.h, z: big.z + 0.5 });
    w.walkers = [{ pos: at(), yaw: 0 } as World['walkers'][number]];
    w.civilians[0]!.pos = at();
    step(w, emptyInput(w));
    w.walkers[0]!.down = true;
    w.civilians[0]!.state = 'down';
    for (const id of ['walker:0', w.civilians[0]!.id]) dropPerson(w, id, how);
    for (let i = 0; i < 120; i++) step(w, emptyInput(w));
    expect(Object.keys(w.bodies ?? {}).length).toBe(2);
    for (const { rd } of Object.values(w.bodies!))
      for (let i = 0; i < rd.pos.length; i += 3)
        expect(rd.pos[i + 1]!).toBeGreaterThan(heightAt(town, rd.pos[i]!, rd.pos[i + 2]!) - 0.12);
  });

  it('a car hits somebody on a hilltop like anywhere else, and they never go through the ground', () => {
    const w = make();
    const top = { x: big.x, y: big.h, z: big.z };
    expect(big.h).toBeGreaterThan(0.9);
    w.walkers = [{ pos: { ...top }, yaw: 0 } as World['walkers'][number]];
    const car = newCar('unit', { x: big.x, y: 0, z: big.z - 3 }, 0);
    car.speed = 9;
    car.seats[0] = 0;
    w.officer.seated = true;
    w.cars = [car];
    let thrown = false;
    let over = 0;
    for (let i = 0; i < 150; i++) {
      step(w, emptyInput(w));
      const p = w.bodies?.['walker:0']?.rd.pos;
      if (!p) continue;
      thrown = true;
      for (let o = 0; o < p.length; o += 3) {
        const up = p[o + 1]! - heightAt(town, p[o]!, p[o + 2]!);
        expect(up).toBeGreaterThan(-0.12);
        over = Math.max(over, up);
      }
    }
    expect(thrown).toBe(true);
    expect(over).toBeLessThan(5);
  });

  it('the drone sets its ammo crate down on the slope, not inside the hill', () => {
    const s = createShift(town, { seed: 3, incidents: cat.incidents, length: 1800, time: 'day' });
    s.nextCallAt = s.nextOnViewAt = 1e9;
    const w = s.patrol;
    w.officer.pos = { x: big.x, y: big.h, z: big.z };
    Object.assign(w.officer, { ammo: 2, mags: 0 });
    for (let i = 0; i < 900 && !w.fleet?.crate; i++)
      stepShift(s, [{ ...emptyInput(w), ...(i === 0 ? { command: 'ammo' as const } : {}) }]);
    const c = w.fleet!.crate!.pos;
    expect(heightAt(town, c.x, c.z)).toBeGreaterThan(0.3);
    expect(c.y).toBeCloseTo(heightAt(town, c.x, c.z), 3);
  });

  it('lift and tip a car that drives onto one, and the officer in it', () => {
    const up = carOnGround(town, { x: big.x + big.rx * 0.5, z: big.z }, -Math.PI / 2);
    expect(up.y).toBeGreaterThan(0.5);
    // Facing the top (toward -x): nose up, level side to side.
    expect(up.nose).toBeGreaterThan(0.1);
    expect(Math.abs(up.left)).toBeLessThan(0.05);
    expect(carOnGround(town, { x: 0, z: 0 }, 0)).toEqual({ y: 0, nose: 0, left: 0 });
  });

  it('keep a car on its wheels all the way over: none hang in the air at the top, no belly in the grass', () => {
    let [hang, belly] = [0, 9];
    for (const h of town.hills!)
      for (let a = 0; a < 8; a++) {
        const yaw = (a * Math.PI) / 8;
        const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
        for (let d = -9; d <= 9; d += 0.25) {
          const p = { x: h.x + s * d, z: h.z + c * d };
          const on = carOnGround(town, p, yaw);
          // How far the car's flat underside is above the grass, at a spot on it.
          const gap = (x: number, z: number) =>
            on.y +
            z * Math.tan(on.nose) +
            x * Math.tan(on.left) -
            heightAt(town, p.x + x * c + z * s, p.z - x * s + z * c);
          const wheels = [gap(0.8, 1.45), gap(-0.8, 1.45), gap(0.8, -1.45), gap(-0.8, -1.45)];
          hang = Math.max(hang, wheels.reduce((n, g) => n + g, 0) / 4);
          belly = Math.min(belly, gap(0, 0));
        }
      }
    expect(hang).toBeLessThan(0.08);
    // The body starts 0.36 m above the bottom of the wheels.
    expect(belly).toBeGreaterThan(-0.36);
  });
});
