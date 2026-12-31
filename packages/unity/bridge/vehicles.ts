/**
 * The shapes of the cars, the ambulance, the fire engine and the stretcher from C# (Assets/Scripts/Cars/Models,
 * `globalThis.hosts.vehicles`). Without `hosts.vehicles` (or with --old-vehicles) the browser's own are used, which are the same
 * corner for corner: `npx tsx tools/unity/models/compare.ts`.
 */
import * as THREE from 'three';
import type { Axle } from '../../client/src/render/carKit';
import { elsewhere } from '../../client/src/render/elsewhere';

type Host = { Size(name: string): number; Take(name: string, to: Float32Array): string };

export function vehicles(): void {
  const host = (globalThis as { hosts?: { vehicles?: Host } }).hosts?.vehicles;
  if (!host) return;
  elsewhere.vehicle = (name) => {
    const n = host.Size(name);
    if (n < 0) return null;
    const all = new Float32Array(n);
    let at = 0;
    const take = (corners: number, size: number) =>
      new THREE.BufferAttribute(all.slice(at, (at += corners * size)), size);
    const parts: Record<string, THREE.BufferGeometry> = {};
    const axles: Axle[] = [];
    for (const line of host.Take(name, all).trimEnd().split('\n')) {
      const [key, count] = line.split(' ') as [string, string];
      if (count === 'axle') axles.push({ key, r: all[at++]!, z: all[at++]! });
      else {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', take(+count, 3));
        geo.setAttribute('normal', take(+count, 3));
        geo.setAttribute('uv', take(+count, 2));
        parts[key] = geo;
      }
    }
    return { parts, axles };
  };
}
