import * as THREE from 'three';
import { DIAPER_WEARS } from '../src/render/diaperKit';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { Act } from '@ci/shared';
import { buildHold, createCarry, createLitter, HOLD_KINDS, WEAR_KINDS } from '../src/render/carryKit';
import { buildSet, SET_KINDS } from '../src/render/setKit';
import { CATALOG } from '../src/content';

const cost = (g: THREE.Object3D) => {
  let draws = 0;
  let tris = 0;
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    draws++;
    tris += (m.geometry.index ?? m.geometry.attributes.position!).count / 3;
  });
  return { draws, tris };
};
/** The signs of the bank, the courthouse, the jail and the police station are painted on a canvas, and there is none here. */
const withCanvas = () => {
  const g: object = new Proxy(
    { measureText: () => ({ width: 1 }) },
    { get: (t, k) => (k in t ? t[k as never] : k === 'then' ? undefined : () => g), set: () => true },
  );
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => g }) });
};
afterEach(() => vi.unstubAllGlobals());

/** Everything any call names in its stage or in an act, wherever the act sits. */
const acts = (x: unknown): Act[] =>
  !x || typeof x !== 'object'
    ? []
    : [...('act' in x ? [x.act as Act] : []), ...Object.values(x).flatMap((v) => acts(v))];

describe('what calls dress their scenes with', () => {
  test('every name a call uses has a model', () => {
    for (const inc of CATALOG.incidents) {
      for (const p of inc.stage?.pieces ?? []) expect(SET_KINDS, inc.id).toContain(p.kind);
      const people = Object.values(inc.stage?.people ?? {});
      const did = acts(inc).filter((a) => 'who' in a);
      for (const h of [...people.map((p) => p.hold), ...did.map((a) => a.hold)])
        if (h) expect(HOLD_KINDS, inc.id).toContain(h);
      for (const w of [...people.flatMap((p) => p.wear ?? []), ...did.map((a) => a.wear)])
        if (w) expect([...WEAR_KINDS, 'bare', 'bareHead'], inc.id).toContain(w);
    }
  });

  // (Not the parked car, the ambulance or its gurney: they are the game's own, and draw on a real page.)
  const OWN = ['parkedCar', 'ambulance', 'gurney'];
  test.each(SET_KINDS.filter((k) => !OWN.includes(k)))(
    'piece %s stands on the ground and is cheap',
    (kind) => {
      if (/^(bank|court|jail|station)/.test(kind)) withCanvas();
      const { group } = buildSet(kind)!;
      const box = new THREE.Box3().setFromObject(group);
      // The data center is played on its roof: 0 is the roof, and the building and its car park are below it.
      const below = /^dc(Grounds|Building|Roof|Corner)$/.test(kind);
      if (!below) expect(box.min.y).toBeGreaterThan(-0.03);
      // Things lying in a stopped car, round a pump or on the track's gravel bed are up in the air.
      if (/^(car[A-Z]\w*|pumpLock|weedyRails)$/.test(kind)) expect(box.max.y).toBeLessThan(1.5);
      // A roof whose posts are on the islands, and a tailgate at the back of a truck.
      else if (!/^(fuelCanopy|tailgateDown)$/.test(kind)) expect(box.min.y).toBeLessThan(0.05);
      const c = cost(group);
      expect(c.draws).toBeLessThanOrEqual(6);
      // A whole room of a building is one piece, and so is a car park with the 44 trees round it.
      const whole =
        /^(bank(Lobby|Tellers|Vault)|courtRoom|jail(Front|Room)|station(West|Lobby|East|Lot)|plazaGround|dcGrounds)$/.test(
          kind,
        );
      expect(c.tris).toBeLessThan(whole ? 16000 : 4000);
    },
  );

  test.each(HOLD_KINDS)('held %s is small enough for a hand', (kind) => {
    const size = new THREE.Box3().setFromObject(buildHold(kind)!).getSize(new THREE.Vector3());
    // A machine gun takes both of them.
    expect(Math.max(size.x, size.y, size.z)).toBeLessThan(kind === 'lmg' ? 0.95 : 0.8);
    expect(cost(buildHold(kind)!).draws).toBeLessThanOrEqual(8);
  });

  test('changing what is held and worn thirty times leaves nothing behind', () => {
    const joints = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(() => new THREE.Group());
    const [hand, spine, neck, hips, footL, footR, handL, head, thighL, thighR, shinL, shinR] =
      joints as THREE.Group[] & Record<0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11, THREE.Group>;
    const carry = createCarry(
      hand,
      { spine, neck, head, hips, footL, footR, handL, thighL, thighR, shinL, shinR },
      (f) => (feet = f),
    );
    let feet: object | undefined;
    const root = new THREE.Group();
    const litter = createLitter(root);
    const count = () => joints.reduce((n, j) => n + j.children.length, root.children.length);
    for (let i = 0; i < 30; i++) {
      carry.hold(HOLD_KINDS[i % HOLD_KINDS.length]);
      const kind = WEAR_KINDS[i % WEAR_KINDS.length]!;
      carry.wear([kind]);
      carry.update(i);
      litter.apply([{ item: 'glass', pos: { x: i, y: 0, z: 0 }, ry: 0 }]);
      // Held, worn and lying there. What goes on a foot is part of the leg instead.
      // A diaper has a part on each leg as well.
      const more = (DIAPER_WEARS as Record<string, { more?: readonly unknown[] }>)[kind]?.more?.length ?? 0;
      expect(count() + (feet ? 1 : 0)).toBe(3 + more);
    }
    carry.hold(undefined);
    carry.wear(undefined);
    litter.apply(undefined);
    carry.update(31);
    expect(count()).toBe(0);
  });
});
