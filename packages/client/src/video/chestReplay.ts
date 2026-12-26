import * as THREE from 'three';
import { DEFAULT_EQUIPMENT, type Frame } from '@ci/sim';
import { surfaceAt, type Level, type SimEvent } from '@ci/shared';
import { createChestCues } from '../chestCues';
import type { ChestRig } from '../render/viewmodel';
import { mistFromEvent, puffFromEvent, type SprayMist } from '../render/sprayMist';
import type { TaserWires } from '../render/taserWires';
import type { HumanView } from '../render/humanView';
import type { WorldViews } from '../views';

type Fo = Frame['officer'];
/** What the recording's events say about one officer's tools at a moment of the video. */
type Kit = {
  ammo: number;
  /** When a pistol reload began (call seconds), and when the fresh magazine counts. */
  reloadAt: number;
  refillAt: number;
  taserArmed: boolean;
  taserReloadAt: number;
  rearmAt: number;
  pepper: number;
  /** The suspect the probes are in (-1 none), and until when the cycle runs. */
  stuck: number;
  liveUntil: number;
};

export type ChestReplay = {
  /** Every event of the recording, in order. `live` when it plays now (not while seeking). */
  event(e: SimEvent, live: boolean, camIdx: number): void;
  /** Poses the bodycam's hands for this frame. `dt` is video seconds since the last frame (0 while frozen). */
  pose(fo: Fo, camIdx: number, t: number, bobX: number, bobY: number, dt: number): void;
  /** Moves the wires and the mist. `firstPerson` is false while the picture orbits or sits on the dashcam. */
  update(f: Frame, camIdx: number, t: number, dt: number, firstPerson: boolean): void;
  /** Test only: what the events say the bodycam officer's tools hold. */
  look(camIdx: number, t: number): { ammo: number; reload: number; taserArmed: boolean; pepper: number };
  setLevel(level: Level): void;
  /** Back to the start of a recording (also before a seek replays the events). */
  reset(): void;
};

/**
 * The recording keeps where the officer looked and what happened, not the state of the tools. This
 * rebuilds that state from the events (rounds fired, reloads, taser cartridges, spray bursts) so the
 * incident video shows the same slide, case, readout, wires and mist as the call did.
 */
export function createChestReplay(d: {
  chest: ChestRig;
  views: WorldViews;
  mist?: SprayMist;
  wires?: TaserWires;
}): ChestReplay {
  const eq = DEFAULT_EQUIPMENT;
  const kits = new Map<number, Kit>();
  const cues = createChestCues(d.chest);
  let level: Level | null = null;
  let snap = true;
  let lastFo: Fo | null = null;
  const fresh = (): Kit => ({
    ammo: eq.pistol.magSize,
    reloadAt: -Infinity,
    refillAt: Infinity,
    taserArmed: true,
    taserReloadAt: -Infinity,
    rearmAt: Infinity,
    pepper: eq.pepper.charges,
    stuck: -1,
    liveUntil: -Infinity,
  });
  /** The officer's kit, brought up to time `t` (a reload that has finished by then counts). */
  const kit = (oi: number, t: number): Kit => {
    let k = kits.get(oi);
    if (!k) kits.set(oi, (k = fresh()));
    if (t >= k.refillAt) [k.ammo, k.refillAt] = [eq.pistol.magSize, Infinity];
    if (t >= k.rearmAt) [k.taserArmed, k.rearmAt] = [true, Infinity];
    return k;
  };
  const reloadOf = (k: Kit, weapon: number, t: number): number => {
    const [at, len] =
      weapon === 2 ? [k.taserReloadAt, eq.taser.reloadTime] : [k.reloadAt, eq.pistol.reloadTime];
    const p = (t - at) / len;
    return (weapon === 1 || weapon === 2) && p > 0 && p < 1 ? p : 0;
  };
  const body = (si: number): HumanView | undefined => (si ? d.views.extras[si - 1] : d.views.driver);
  const who = (f: Frame, oi: number): Fo | undefined => (oi === 0 ? f.officer : f.others?.[oi - 1]);
  const v3 = new THREE.Vector3();
  const gunTip = (h: HumanView | null | undefined) => h?.gun.localToWorld(new THREE.Vector3(0, -0.2, 0.03));

  return {
    setLevel(l) {
      level = l;
    },
    reset() {
      kits.clear();
      d.wires?.clear();
      d.mist?.clear();
      cues.reset();
      d.chest.settle();
      snap = true;
    },
    event(e, live, camIdx) {
      const oi = e.oi ?? 0;
      const own = oi === camIdx;
      if (e.type === 'shot' && e.by === 'officer' && !e.gun) {
        const k = kit(oi, e.t);
        k.ammo = Math.max(0, k.ammo - 1);
        if (live && own) d.chest.shot(lastFo?.pos.y ?? 0);
      } else if (e.type === 'reload') {
        const k = kit(oi, e.t);
        if (e.weapon === 'pistol') [k.reloadAt, k.refillAt] = [e.t, e.t + eq.pistol.reloadReadyAt];
        else {
          [k.taserReloadAt, k.rearmAt] = [e.t, e.t + eq.taser.reloadReadyAt];
          k.stuck = -1;
        }
      } else if (e.type === 'dryFire') {
        if (!live || !own) return;
        d.chest.dryFire();
        if (lastFo?.weapon === 3) d.chest.sprayPressed();
      } else if (e.type === 'taser') {
        const k = kit(oi, e.t);
        k.taserArmed = false;
        if (e.hit) [k.stuck, k.liveUntil] = [e.si ?? 0, e.t + eq.taser.tasedFor];
        if (!live) return;
        if (own) d.chest.taserFired();
        const from = own
          ? d.chest.muzzleWorld()
          : (gunTip(d.views.teammates[oi]) ?? v3.set(e.a.x, e.a.y, e.a.z));
        const reach = Math.hypot(e.b.x - e.a.x, e.b.y - e.a.y, e.b.z - e.a.z);
        const already = d.wires?.look().some((l) => l.oi === oi && l.attached);
        if (!(e.hit && already))
          d.wires?.fired(
            oi,
            from,
            new THREE.Vector3(e.b.x, e.b.y, e.b.z),
            e.hit,
            !e.hit && reach > eq.taser.range - 0.05,
            lastFo?.pos.y ?? 0,
          );
      } else if (e.type === 'getUp' || e.type === 'cuffed' || e.type === 'down') {
        for (const k of kits.values()) if (k.stuck === (e.si ?? 0)) k.stuck = -1;
      } else if (e.type === 'spray') {
        const k = kit(oi, e.t);
        k.pepper = Math.max(0, k.pepper - 1);
        if (!live || !d.mist) return;
        if (own) d.chest.sprayPressed();
        const nozzle = own
          ? d.chest.muzzleWorld()
          : (gunTip(d.views.teammates[oi]) ?? v3.set(e.a.x, e.a.y, e.a.z));
        mistFromEvent(d.mist, nozzle, e, eq.pepper);
      } else if (e.type === 'extinguisher' && e.phase === 'puff' && live && d.mist && e.a)
        puffFromEvent(d.mist, own ? d.chest.muzzleWorld() : v3.set(e.a.x, e.a.y, e.a.z), e);
    },
    pose(fo, camIdx, t, bobX, bobY, dt) {
      lastFo = fo;
      const k = kit(camIdx, t);
      const weapon = fo.alive && !fo.seated ? fo.weapon : 0;
      const reload = reloadOf(k, weapon, t);
      const left = k.stuck >= 0 ? Math.max(0, k.liveUntil - t) : 0;
      d.chest.pistolState(k.ammo === 0);
      d.chest.taserState({ armed: k.taserArmed, linked: k.stuck >= 0, left });
      d.chest.sprayState(k.pepper);
      d.chest.longGunLook(fo.lg);
      d.chest.moving({
        yaw: fo.yaw,
        pitch: fo.pitch,
        speed: Math.hypot(fo.vel.x, fo.vel.z),
        wall: Infinity,
        fx: 1,
      });
      // The first frame after a seek snaps into place; after that the hands move at the video's pace.
      d.chest.set(
        weapon,
        fo.aimBlend,
        fo.recoil,
        bobX,
        bobY,
        fo.fl && !fo.seated,
        reload,
        snap ? undefined : dt,
      );
      cues.update(
        {
          weapon,
          reload,
          empty: k.ammo === 0,
          left,
          lying: d.wires?.lying() ?? 0,
          surface: level ? surfaceAt(level, fo.pos.x, fo.pos.z) : 'road',
        },
        snap || dt <= 0,
      );
      snap = false;
    },
    update(f, camIdx, t, dt, firstPerson) {
      d.wires?.update(dt, (oi) => {
        const o = who(f, oi);
        const k = kit(oi, t);
        if (!o) return { muzzle: null, target: null, live: false, ground: 0 };
        // The wires leave the taser with the spent cartridge: on a reload, a holster or a fresh one.
        const held = o.alive && o.weapon === 2 && !k.taserArmed && reloadOf(k, 2, t) <= 0.06;
        const muzzle = !held
          ? null
          : oi === camIdx
            ? firstPerson
              ? d.chest.muzzleWorld()
              : (gunTip(d.views.officer) ?? null)
            : (gunTip(d.views.teammates[oi]) ?? null);
        const h = k.stuck >= 0 ? body(k.stuck) : undefined;
        const target = h?.pivots.spine?.getWorldPosition(new THREE.Vector3()) ?? null;
        return { muzzle, target, live: !!target && t < k.liveUntil, ground: o.pos.y };
      });
      d.mist?.update(dt, d.views.camera.position);
    },
    look(camIdx, t) {
      const k = kit(camIdx, t);
      return { ammo: k.ammo, reload: reloadOf(k, 1, t), taserArmed: k.taserArmed, pepper: k.pepper };
    },
  };
}
