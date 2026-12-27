import type { Level } from '@ci/shared';
import * as THREE from 'three';

type Lamp = THREE.PointLight | THREE.SpotLight;
type LampDef = NonNullable<Level['lights']>[number];

/** The lamps a place on the map can ask for, hung in the town from the start and dark until then. */
export type SpareLamps = {
  /** One that fits, lit as `l` says; null when there is none left (then a new one has to be made). */
  take(l: LampDef): Lamp | null;
  /** Dark again, for the next call. */
  giveBack(lamp: Lamp): void;
};

const keyOf = (l: LampDef) => `${l.kind}${l.shadow ? '+shadow' : ''}`;

/** The most lamps of each kind that any one place on this map adds when a call happens there. */
export function lampsNeeded(level: Level): Map<string, number> {
  const most = new Map<string, number>();
  for (const s of level.sites ?? []) {
    const here = new Map<string, number>();
    for (const l of s.adds?.lights ?? []) here.set(keyOf(l), (here.get(keyOf(l)) ?? 0) + 1);
    for (const [k, n] of here) most.set(k, Math.max(n, most.get(k) ?? 0));
  }
  return most;
}

/**
 * Every shader is written for a fixed number of lamps. A call that brought its own (the police car's light bar,
 * the lamps in a flat) changed that number, so the graphics card had to build all of them again: the town stood
 * still for three seconds on arrival (Eric's reports 588 and 589). A dark lamp costs next to nothing.
 */
export function createSpareLamps(level: Level, root: THREE.Object3D): SpareLamps {
  const free = new Map<string, Lamp[]>();
  const home = new Map<Lamp, string>();
  const park = (lamp: Lamp) => {
    lamp.intensity = 0;
    lamp.name = 'spareLamp';
    lamp.position.set(0, -60, 0);
    // Nothing to draw a shadow of: the last picture of one is kept, and only made when there is none.
    lamp.shadow.autoUpdate = false;
  };
  for (const [key, n] of lampsNeeded(level))
    for (let i = 0; i < n; i++) {
      const lamp = key.startsWith('spot') ? new THREE.SpotLight() : new THREE.PointLight();
      lamp.castShadow = key.endsWith('+shadow');
      lamp.shadow.bias = -0.0004;
      lamp.shadow.needsUpdate = true;
      lamp.distance = 1;
      park(lamp);
      root.add(lamp);
      if (lamp instanceof THREE.SpotLight) root.add(lamp.target);
      home.set(lamp, key);
      free.set(key, [...(free.get(key) ?? []), lamp]);
    }
  return {
    take(l) {
      const lamp = free.get(keyOf(l))?.pop();
      if (!lamp) return null;
      lamp.color.set(l.color);
      lamp.intensity = l.intensity;
      lamp.distance = l.range;
      lamp.decay = 2;
      if (lamp instanceof THREE.SpotLight) {
        lamp.angle = l.angle ?? 0.5;
        lamp.penumbra = l.penumbra ?? 0.5;
      }
      lamp.shadow.autoUpdate = true;
      lamp.shadow.needsUpdate = true;
      return lamp;
    },
    giveBack(lamp) {
      const key = home.get(lamp);
      if (!key || free.get(key)?.includes(lamp)) return;
      park(lamp);
      free.set(key, [...(free.get(key) ?? []), lamp]);
    },
  };
}
