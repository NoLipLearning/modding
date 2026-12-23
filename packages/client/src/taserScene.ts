import * as THREE from 'three';
import { hitVolumes, suspectAt, suspectSkeleton, taserLinkOf, tripping, type World } from '@ci/sim';
import type { SimEvent, Vec3 } from '@ci/shared';
import type { ChestRig } from './render/viewmodel';
import type { TaserState } from './render/taserModel';
import { createTaserWires, type TaserWires } from './render/taserWires';
import type { WorldViews } from './views';

export type TaserScene = {
  wires: TaserWires;
  /** A taser was fired (yours or a teammate's): the wires fly. */
  fired(w: World, e: Extract<SimEvent, { type: 'taser' }>): void;
  /** Before the hands are posed: tells your taser what the sim says (cartridge, wires, seconds left). */
  before(w: World): TaserState;
  /** After the hands are posed: moves every officer's wires. */
  after(w: World, dt: number): void;
  reset(): void;
};

/**
 * Joins the sim's taser state to what is drawn: the wires run from each officer's taser to the
 * spot the probes hit for exactly as long as the sim says they reach, and the readout on your own
 * taser counts the sim's cycle down.
 */
export function createTaserScene(views: WorldViews, chest: ChestRig): TaserScene {
  const wires = createTaserWires(views.scene);
  /** Per officer: the suspect and body part the probes are in. */
  const stuck = new Map<number, { si: number; part: number }>();
  const NONE = { muzzle: null, target: null, live: false, ground: 0 };

  const muzzleOf = (w: World, oi: number): THREE.Vector3 => {
    const o = w.officers[oi]!;
    if (o === w.officer) return chest.muzzleWorld();
    const gun = views.teammates[oi]?.gun;
    return gun
      ? gun.localToWorld(new THREE.Vector3(0, -0.2, 0.03))
      : new THREE.Vector3(o.pos.x, o.pos.y + 1.2, o.pos.z);
  };
  const mid = (a: Vec3, b: Vec3) => new THREE.Vector3((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);

  return {
    wires,
    fired(w, e) {
      const oi = e.oi ?? 0;
      const o = w.officers[oi];
      if (!o) return;
      if (o === w.officer) chest.taserFired();
      const si = e.si ?? 0;
      const s = suspectAt(w, si);
      const to = new THREE.Vector3(e.b.x, e.b.y, e.b.z);
      const already = wires.look().some((l) => l.oi === oi && l.attached);
      if (e.hit && s && !already) {
        // The probes stay in the part of him they landed nearest.
        let part = 0;
        let best = Infinity;
        hitVolumes(suspectSkeleton(s), tripping(w)).forEach((h, i) => {
          const d2 = mid(h.a, h.b).distanceToSquared(to);
          if (d2 < best) [best, part] = [d2, i];
        });
        stuck.set(oi, { si, part });
      }
      const reach = Math.hypot(e.b.x - e.a.x, e.b.y - e.a.y, e.b.z - e.a.z);
      const air = !e.hit && reach > w.equipment.taser.range - 0.05;
      wires.fired(oi, muzzleOf(w, oi), to, e.hit, air, o.pos.y);
    },
    before(w) {
      const o = w.officer;
      const link = taserLinkOf(w, o);
      const s = link >= 0 ? suspectAt(w, link) : undefined;
      const left = s?.state === 'tased' ? Math.max(0, w.equipment.taser.tasedFor - s.t) : 0;
      const state = { armed: o.taser > 0, linked: link >= 0, left };
      chest.taserState(state);
      return state;
    },
    after(w, dt) {
      wires.update(dt, (oi) => {
        const o = w.officers[oi];
        if (!o) return NONE;
        // The wires leave the taser with the spent cartridge: on a reload, a holster or a fresh one.
        const tz = w.equipment.taser;
        const reloading = o.reloadUntil > w.t && 1 - (o.reloadUntil - w.t) / tz.reloadTime > 0.06;
        const held = o.alive && o.weapon === 2 && o.taser === 0 && !reloading;
        const muzzle = held ? muzzleOf(w, oi) : null;
        const link = taserLinkOf(w, o);
        const at = stuck.get(oi);
        const s = link >= 0 && at?.si === link ? suspectAt(w, link) : undefined;
        if (!s || !at) return { muzzle, target: null, live: false, ground: o.pos.y };
        const h = hitVolumes(suspectSkeleton(s), tripping(w))[at.part]!;
        const target = mid(h.a, h.b);
        // On his skin, on the side the officer is.
        const out = new THREE.Vector3(o.pos.x - target.x, 0, o.pos.z - target.z);
        if (out.lengthSq() > 1e-6) target.addScaledVector(out.normalize(), h.r * 0.8);
        return { muzzle, target, live: s.state === 'tased', ground: o.pos.y };
      });
    },
    reset() {
      wires.clear();
      stuck.clear();
    },
  };
}
