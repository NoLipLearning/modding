import { viewPass } from './viewPass';
const tasers = viewPass('tasers', 97);
import * as THREE from 'three';

/** Where one officer's wires end this frame. */
export type WireEnds = {
  /** The front of the taser while the spent cartridge is still on it and in the hand; null lets that end fall. */
  muzzle: THREE.Vector3 | null;
  /** The spot on the suspect the probes are in, while the sim says the wires still reach him; null once they do not. */
  target: THREE.Vector3 | null;
  /** The cycle is running: the wires twitch and the probes spark. */
  live: boolean;
  /** The ground under the officer. */
  ground: number;
};

export type WireLook = {
  oi: number;
  /** The probes are in a suspect. */
  attached: boolean;
  /** The gun end is still on the taser. */
  held: boolean;
  live: boolean;
  a: [number, number, number];
  b: [number, number, number];
};

export type TaserWires = {
  /**
   * Officer `oi` fired from `from` at `to`. A hit sticks in the suspect; a miss sticks where it
   * landed, or falls when it ran out of wire in the air (`air`).
   */
  fired(oi: number, from: THREE.Vector3, to: THREE.Vector3, hit: boolean, air: boolean, ground: number): void;
  /** Call each frame with where each officer's wires end. */
  update(dt: number, ends: (oi: number) => WireEnds, time?: number): void;
  /** The wires still joined to a taser or a suspect. */
  look(): WireLook[];
  /** Wires lying on the ground, joined to nothing. */
  lying(): number;
  clear(): void;
};

const N = 14;
const FLY_TIME = 0.07;
const LIE_FOR = 30;
const MAX_LYING = 4;
/** A cartridge holds about this much wire: walk further than this from a stuck probe and it pulls off the gun. */
const WIRE_LENGTH = 11;

type Wire = {
  oi: number;
  a: THREE.Vector3;
  b: THREE.Vector3;
  dest: THREE.Vector3;
  fly: number;
  hit: boolean;
  air: boolean;
  held: boolean;
  attached: boolean;
  live: boolean;
  groundA: number;
  groundB: number;
  seed: number;
  /** Seconds left lying on the ground, once joined to nothing. */
  lie: number;
  strands: THREE.Line[];
  spark: THREE.Line;
};

const fall = (p: THREE.Vector3, ground: number, dt: number): void => {
  p.y = Math.max(ground + 0.008, p.y - dt * 4);
};

/**
 * Taser wires in the world: two thin strands from the front of the taser to the probes, for every
 * officer on the call. They stay joined for as long as the sim says they are, sag and twitch, and
 * are left on the ground afterwards.
 */
export function createTaserWires(scene: THREE.Object3D): TaserWires {
  const wireMat = new THREE.LineBasicMaterial({ color: 0xd8d8c0 });
  const sparkMat = new THREE.LineBasicMaterial({ color: 0xa8dcff, toneMapped: false });
  const wires: Wire[] = [];
  let clock = 0;
  let lastTick: number | undefined;
  const side = new THREE.Vector3();
  const tmp = new THREE.Vector3();

  const line = (n: number, mat: THREE.Material): THREE.Line => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const l = new THREE.Line(g, mat);
    l.frustumCulled = false;
    scene.add(l);
    return l;
  };
  const remove = (wr: Wire): void => {
    for (const l of [...wr.strands, wr.spark]) {
      scene.remove(l);
      l.geometry.dispose();
    }
    wires.splice(wires.indexOf(wr), 1);
  };
  const joined = (wr: Wire) => wr.held || wr.attached || wr.fly < 1;
  /** Lets go of everything: the wire is litter from now on. */
  const drop = (wr: Wire): void => {
    wr.held = wr.attached = wr.live = false;
    wr.fly = 1;
    if (wr.lie <= 0) wr.lie = LIE_FOR;
    const litter = wires.filter((k) => !joined(k));
    if (litter.length > MAX_LYING) remove(litter.reduce((x, k) => (k.lie < x.lie ? k : x)));
  };

  const draw = (wr: Wire): void => {
    if (tasers) {
      const a = tasers.data;
      a.set([clock, wr.seed, wr.groundA, wr.groundB]);
      wr.a.toArray(a, 4);
      wr.b.toArray(a, 7);
      a[10] = +wr.live;
      a[11] = +wr.attached;
      a[12] = wr.fly;
      a[13] = +wr.held;
      tasers.run(0, 14, 97);
      wr.spark.visible = a[96] === 1;
      for (let j = 0; j < 3; j++) {
        const pos = (j === 2 ? wr.spark : wr.strands[j]!).geometry.attributes
          .position as THREE.BufferAttribute;
        for (let i = 0; i < pos.count; i++) {
          const n = j * 42 + i * 3;
          pos.setXYZ(i, a[n]!, a[n + 1]!, a[n + 2]!);
        }
        pos.needsUpdate = true;
      }
      return;
    }
    side.set(wr.b.z - wr.a.z, 0, wr.a.x - wr.b.x);
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
    side.normalize();
    const dist = wr.a.distanceTo(wr.b);
    const flying = wr.fly < 1;
    // Taut while it flies and while the current runs; otherwise it hangs, more the closer you stand.
    const slack = flying || wr.live ? 0.02 : 0.1 + Math.max(0, WIRE_LENGTH - dist) * 0.03;
    const onGround = !wr.held && !wr.attached && !flying;
    wr.strands.forEach((l, k) => {
      const pos = l.geometry.attributes.position as THREE.BufferAttribute;
      const sgn = k === 0 ? -1 : 1;
      for (let i = 0; i < N; i++) {
        const s = i / (N - 1);
        const mid = Math.sin(Math.PI * s);
        tmp.lerpVectors(wr.a, wr.b, s);
        // The strands leave the two bays side by side; in a body the lower probe lands below the upper.
        tmp.addScaledVector(side, sgn * (0.011 + (wr.attached ? 0 : 0.03 * s)));
        if (wr.attached && k === 1) tmp.y -= 0.13 * s * s;
        const ground = wr.groundA + (wr.groundB - wr.groundA) * s + 0.008;
        if (onGround) {
          tmp.y = Math.max(ground, tmp.y - mid);
          tmp.addScaledVector(side, Math.sin(s * 9 + wr.seed + k) * 0.06 * mid);
        } else {
          tmp.y -= slack * mid * mid * (1 + 0.15 * k);
          if (wr.live) {
            tmp.y += Math.sin(clock * 70 + i * 1.7 + k) * 0.012 * mid;
            tmp.addScaledVector(side, Math.sin(clock * 83 + i * 2.3 + k * 2) * 0.01 * mid);
          }
          if (i > 0 && i < N - 1) tmp.y = Math.max(ground, tmp.y);
        }
        pos.setXYZ(i, tmp.x, tmp.y, tmp.z);
      }
      pos.needsUpdate = true;
    });
    // A small blue spark jumps between the two probes while the current runs.
    const on = wr.live && wr.attached && Math.floor(clock * 38) % 2 === 0;
    wr.spark.visible = on;
    if (on) {
      const pos = wr.spark.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < 4; i++) {
        const s = i / 3;
        const j = i === 0 || i === 3 ? 0 : 0.03;
        pos.setXYZ(
          i,
          wr.b.x + (Math.random() - 0.5) * j,
          wr.b.y - 0.13 * s + (Math.random() - 0.5) * j,
          wr.b.z + (Math.random() - 0.5) * j,
        );
      }
      pos.needsUpdate = true;
    }
  };

  return {
    fired(oi, from, to, hit, air, ground) {
      const old = wires.find((wr) => wr.oi === oi && joined(wr));
      // Another cycle down wires that are already in him: nothing new flies.
      if (old && old.attached && hit) return;
      if (old) drop(old);
      wires.push({
        oi,
        a: from.clone(),
        b: from.clone(),
        dest: to.clone(),
        fly: 0,
        hit,
        air,
        held: true,
        attached: false,
        live: false,
        groundA: ground,
        groundB: ground,
        seed: wires.length * 2.4 + oi,
        lie: 0,
        strands: [line(N, wireMat), line(N, wireMat)],
        spark: line(4, sparkMat),
      });
    },
    update(dt, ends, time) {
      if (tasers && time !== undefined) {
        const tick = Math.floor(time * 30 + 1e-6);
        dt = lastTick === undefined ? 1 / 30 : Math.max(0, tick - lastTick) / 30;
        lastTick = tick;
        clock = tick / 30;
      } else clock += dt;
      for (const wr of [...wires]) {
        if (tasers) {
          const loose = !joined(wr);
          const e = loose ? undefined : ends(wr.oi);
          const a = tasers.data;
          a.set([
            dt,
            wr.groundA,
            wr.groundB,
            wr.fly,
            +wr.held,
            +wr.attached,
            +wr.hit,
            +wr.air,
            +!!e?.muzzle,
            +!!e?.target,
            +!!e?.live,
            e?.ground ?? 0,
          ]);
          wr.a.toArray(a, 12);
          wr.b.toArray(a, 15);
          e?.muzzle?.toArray(a, 18);
          e?.target?.toArray(a, 21);
          wr.dest.toArray(a, 24);
          tasers.run(3, 27, 18);
          wr.groundA = a[1]!;
          wr.fly = a[3]!;
          wr.held = !!a[4];
          wr.attached = !!a[5];
          wr.live = !!a[10];
          wr.a.fromArray(a, 12);
          wr.b.fromArray(a, 15);
          if (loose) {
            wr.lie -= dt;
            if (wr.lie <= 0) {
              remove(wr);
              continue;
            }
          } else if (!joined(wr)) drop(wr);
          draw(wr);
          continue;
        }
        if (!joined(wr)) {
          fall(wr.a, wr.groundA, dt);
          fall(wr.b, wr.groundB, dt);
          wr.lie -= dt;
          if (wr.lie <= 0) remove(wr);
          else draw(wr);
          continue;
        }
        const e = ends(wr.oi);
        // The gun end: on the taser while it is in the hand with the spent cartridge on, else falling.
        if (wr.held && e.muzzle) {
          wr.a.copy(e.muzzle);
          wr.groundA = e.ground;
        } else {
          wr.held = false;
          fall(wr.a, wr.groundA, dt);
        }
        // The probe end: flying out, then in the suspect, or where a miss landed.
        if (wr.fly < 1) {
          wr.fly = Math.min(1, wr.fly + dt / FLY_TIME);
          wr.b.lerpVectors(wr.a, wr.hit && e.target ? e.target : wr.dest, wr.fly);
          if (wr.fly >= 1) wr.attached = wr.hit && !!e.target;
        } else if (wr.attached) {
          if (e.target) wr.b.copy(e.target);
          else wr.attached = false;
        } else if (wr.air || wr.hit) fall(wr.b, wr.groundB, dt);
        wr.live = wr.attached && e.live;
        if (wr.held && !wr.attached && wr.a.distanceTo(wr.b) > WIRE_LENGTH) wr.held = false;
        if (!joined(wr)) drop(wr);
        draw(wr);
      }
    },
    look: () =>
      wires.filter(joined).map((wr) => ({
        oi: wr.oi,
        attached: wr.attached,
        held: wr.held,
        live: wr.live,
        a: wr.a.toArray() as [number, number, number],
        b: wr.b.toArray() as [number, number, number],
      })),
    lying: () => wires.filter((wr) => !joined(wr)).length,
    clear() {
      lastTick = undefined;
      for (const wr of [...wires]) remove(wr);
    },
  };
}
