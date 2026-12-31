import { dronePass as native } from './netCloth';
import * as THREE from 'three';
import { type Frame } from '@ci/sim';
import { paint, PartKit } from './partKit';
import { measureBody, type Part } from './bodyShape';
import { CORDS, createNetCloth, NET_SIDE, RIM, type Limb, type NetCloth } from './netCloth';
import { toonUnique } from './style';

/** The small racing drone as other people see it: a flat carbon X, four blurred props and a camera in front. */
type Body = {
  root: THREE.Object3D;
  pivots: Record<string, THREE.Object3D>;
  setNet(hands: 'caught' | 'pulling' | null): void;
};
/** The net is over them and drawn together this long after it lands (s). */
const DRAW_S = 0.7;
/** From hitting them to lying over their head (s). */
const LAND_S = 0.13;

/** The edge draws shut round their waist: how far round them (metres) and how far a cord of it can still move. */
const WAIST_R = 0.24;
const GIVE = 0.1;

/** A net of real cords, with its weights round the edge. */
function netMesh(): { root: THREE.Object3D; cloth: NetCloth; draw(): void } {
  const cord = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.006, 0.006, 1, 4, 1, true),
    paint(0xf2f0e4),
    CORDS.length,
  );
  const lead = RIM.filter((_, i) => i % 5 === 0);
  const weight = new THREE.InstancedMesh(new THREE.SphereGeometry(0.026, 8, 6), paint(0xc23a34), lead.length);
  const root = new THREE.Group();
  root.add(cord, weight);
  for (const m of [cord, weight]) {
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }
  const cloth = createNetCloth();
  const [a, b, d, up, one] = [0, 0, 0, 1, 1].map((y) => new THREE.Vector3(0, y, 0)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3]; // prettier-ignore
  const m = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  return {
    root,
    cloth,
    draw() {
      CORDS.forEach(([i, j], n) => {
        a.fromArray(cloth.pos, i * 3);
        b.fromArray(cloth.pos, j * 3);
        const l = d.subVectors(b, a).length() || 1e-4;
        turn.setFromUnitVectors(up, d.divideScalar(l));
        cord.setMatrixAt(n, m.compose(a.add(b).multiplyScalar(0.5), turn, one.set(1, l, 1)));
      });
      lead.forEach((k, n) => {
        a.fromArray(cloth.pos, k * 3);
        weight.setMatrixAt(n, m.makeTranslation(a.x, a.y, a.z));
      });
      cord.instanceMatrix.needsUpdate = weight.instanceMatrix.needsUpdate = true;
    },
  };
}

/** A hand, from the wrist to the first joint of the fingers: their ends go through the mesh. */
const HAND_R = 0.075;
/** Where cords get hooked on a hand (its own space): two fingers and the thumb. */
const FINGERS = [[0.05, -0.24, 0.07], [-0.05, -0.24, 0.07], [0, -0.12, 0.09]].map((p) => new THREE.Vector3(...p)); // prettier-ignore
/** The parts of a body as it stands now. `arms`: with the forearms and hands. */
function limbsOf(b: Body, parts: readonly Part[], arms = true): Limb[] {
  b.root.updateWorldMatrix(true, true);
  const out: Limb[] = [];
  for (const { joint, from, to, map, most } of parts) {
    if (!arms && joint.startsWith('elbow')) continue;
    const m = b.pivots[joint]!.matrixWorld;
    const turn = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().extractRotation(m)).transpose();
    out.push({ a: from.clone().applyMatrix4(m), b: to.clone().applyMatrix4(m), r: most + 0.012, shape: map, turn }); // prettier-ignore
  }
  if (arms)
    for (const k of ['handL', 'handR']) {
      const m = b.pivots[k]!.matrixWorld;
      out.push({ a: new THREE.Vector3(0, -0.03, 0).applyMatrix4(m), b: new THREE.Vector3(0, -0.15, 0.02).applyMatrix4(m), r: HAND_R }); // prettier-ignore
    }
  return out;
}

/** `flown`: whose drone the picture comes from (an officer's number, or -1): that one is not in it. `body`: runner 0 or 1 as drawn right now. */
export function createFpvDrone(
  scene: THREE.Scene,
  body: (si: number) => Body | undefined,
): { apply(f: Frame['fpv'], flown: number, t: number): void } {
  const k = new PartKit();
  const CARBON = 0x1e2126;
  for (const s of [-1, 1]) k.box(CARBON, [0.03, 0.012, 0.34], [0, 0, 0], [0, (s * Math.PI) / 4, 0]);
  k.box(CARBON, [0.07, 0.045, 0.16], [0, 0.03, 0.005]);
  k.box(0xe0a020, [0.045, 0.04, 0.095], [0, 0.072, 0.02]);
  k.box(0x15171b, [0.05, 0.05, 0.04], [0, 0.04, -0.1], [0.45, 0, 0]);
  k.tube(0x5fb0d8, [0.014, 0.014, 0.012], [0, 0.05, -0.124], [Math.PI / 2 + 0.45, 0, 0], 8);
  k.tube(0xc23a34, [0.004, 0.004, 0.09], [0, 0.09, 0.09], [0.5, 0, 0], 5);
  const root = k.build('fpvDrone');
  const blur = paint(0xb9c2cc).clone();
  blur.transparent = true;
  blur.opacity = 0.28;
  blur.depthWrite = false;
  for (const x of [-0.12, 0.12])
    for (const z of [-0.12, 0.12]) {
      const m = new PartKit().tube(0xc23a34, [0.014, 0.016, 0.03], [x, 0.015, z]).build('motor');
      root.add(m);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(0.064, 14).rotateX(-Math.PI / 2), blur);
      disc.position.set(x, 0.036, z);
      root.add(disc);
    }
  const light = new THREE.Mesh(
    new THREE.BoxGeometry(0.03, 0.015, 0.01),
    toonUnique({ color: 0xff3020, emissive: 0xff3020, emissiveIntensity: 1.4 }),
  );
  light.position.set(0, 0.05, 0.088);
  root.add(light);
  root.rotation.order = 'YXZ';
  /** One for each officer, made when somebody first flies it. */
  const racers: THREE.Object3D[] = [];
  const racer = (i: number) => {
    if (!racers[i]) scene.add((racers[i] = i ? root.clone() : root));
    return racers[i]!;
  };
  type Net = ReturnType<typeof netMesh>;
  const flying: Net[] = [];
  /** One per runner: on them, or on its way off them. `since`: the catch it belongs to, `off`: when it came off. */
  /** A knot that is caught on them: it keeps its place on that joint, or a good roll takes the whole net off. */
  type Snag = { k: number; on: THREE.Object3D; at: THREE.Vector3; pull: number };
  type Worn = Net & {
    snags: Snag[];
    hooks: Snag[];
    landed: boolean;
    parts?: Part[];
    hips?: THREE.Vector3 | undefined;

    t: number;
    since: number;
    off: number;
    held: { by: number; k: number[]; at: number } | null;
  };
  const worn: (Worn | undefined)[] = [];
  /** The last net seen in the air: whoever is caught next is caught by that one. */
  let flew: { pos: Float32Array; t: number } | null = null;
  const v = new THREE.Vector3();
  const e = new THREE.Euler();
  /** The other one's shape, measured when a hand of theirs or their head first gets to a net. */
  const shapes = new WeakMap<Body, { parts: Part[]; t: number }>();
  let now = 0;
  const partsOf = (b: Body): Part[] => {
    const had = shapes.get(b);
    if (had && now >= had.t && now - had.t < 20) return had.parts;
    const parts = measureBody(b.root, b.pivots);
    shapes.set(b, { parts, t: now });
    return parts;
  };
  const hands = (b: Body) =>
    ['handL', 'handR'].map((k) => b.pivots[k]!.localToWorld(new THREE.Vector3(0, -0.05, 0)));

  const wornBy = (si: number): Worn => {
    const n = worn[si];
    if (n) return n;
    const made: Worn = {
      ...netMesh(),
      snags: [],
      hooks: [],
      landed: true,
      t: -99,
      since: -99,
      off: -99,
      held: null,
    };
    scene.add(made.root);
    return (worn[si] = made);
  };
  /** From wherever it was a moment ago, or, when the picture jumped here, spread over them and left to settle. */
  const start = (n: Worn, limbs: Limb[], floor: number, t: number) => {
    const from = flew;
    const top = limbs[0]!.b;
    n.landed = !(from && Math.abs(t - from.t) < 0.25);
    if (!n.landed) n.cloth.lay((_, __, k) => v.fromArray(from!.pos, k * 3));
    else {
      n.cloth.lay((x, z) => v.set(top.x + x * NET_SIDE, top.y + limbs[0]!.r + 0.05, top.z + z * NET_SIDE));
      for (let k = 0; k < 14; k++) n.cloth.step(0.1, limbs, floor, { drawn: k / 14 });
    }
    n.held = null;
    n.snags = [];
    n.hooks = [];
  };
  /** Out of the air and square over a head, open wide: `left` seconds before it touches. */
  const land = (n: Worn, { b: top, r }: Limb, dt: number, left: number, arc = 0) => {
    const k = Math.min(1, dt / Math.max(dt, left));
    n.cloth.lay((x, z, i) => {
      const y = top.y + r + 0.03 - Math.max(0, Math.hypot(x, z) * NET_SIDE - r) * 0.8;
      v.set(top.x + x * NET_SIDE, y + arc, top.z + z * NET_SIDE);
      return new THREE.Vector3().fromArray(n.cloth.pos, i * 3).lerp(v, k);
    });
  };
  /** Every knot of the edge closes in on the waist from the side it came down on, so the head can't slip out. */
  const waist = (n: Worn, on: THREE.Object3D) => {
    n.snags = RIM.map((k) => {
      const at = on.worldToLocal(new THREE.Vector3().fromArray(n.cloth.pos, k * 3)).setY(0);
      return { k, on, at: at.setLength(WAIST_R), pull: 0.3 };
    });
  };
  /**
   * Their hands: fingers go through the mesh and hook the cords there, and those go where the hand goes. One pulled
   * too far slips off them, and the next cord that comes near is caught instead.
   */
  const hook = (n: Worn, b: Body) => {
    for (const on of [b.pivots.handL!, b.pivots.handR!]) {
      const mine = n.hooks.filter((s) => s.on === on && on.localToWorld(s.at.clone()).distanceTo(v.fromArray(n.cloth.pos, s.k * 3)) < 0.3); // prettier-ignore
      n.hooks = [...n.hooks.filter((s) => s.on !== on), ...mine];
      const spots = FINGERS.filter((f) => !mine.some((s) => s.at === f));
      const at = spots.map((f) => on.localToWorld(f.clone()));
      n.cloth.grab(at).forEach((k, i) => {
        if (n.hooks.some((s) => s.k === k) || v.fromArray(n.cloth.pos, k * 3).distanceTo(at[i]!) > 0.16)
          return;
        n.hooks.push({ k, on, at: spots[i]!, pull: 0.35 });
      });
    }
  };
  const wear = (n: Worn, si: number, since: number, by: number | undefined, t: number): boolean => {
    const b = body(si);
    if (!b) return false;
    if (n.since !== since || !n.parts) n.parts = measureBody(b.root, b.pivots);
    // `by` themselves: off over their own head.
    const self = by === si;
    const helper = by === undefined ? undefined : body(by);
    b.setNet('caught');
    helper?.setNet('pulling');
    // Round whoever pulls at it as well, but not round the arms that do.
    const limbs = limbsOf(b, n.parts, !self);
    if (helper && !self) limbs.push(...limbsOf(helper, partsOf(helper), false));
    const floor = b.root.position.y;
    const dt = t - n.t;
    if (n.since !== since || dt < 0 || dt > 0.5) start(n, limbs, floor, t);
    n.since = since;
    // It goes along with whoever wears it: somebody running doesn't run out from under it.
    const hips = b.pivots.hips!.getWorldPosition(new THREE.Vector3());
    if (n.hips && dt > 0 && dt <= 0.5)
      n.cloth.shift(v.subVectors(hips, n.hips).multiplyScalar(helper && !self ? 0.4 : 0.9));
    n.hips = dt > 0.5 || dt < 0 ? undefined : hips;
    if (n.landed && !n.snags.length) waist(n, b.pivots.hips!);
    if (n.landed && t - since > 0.3) hook(n, b);
    // The edge has some give, and more of it as long as it isn't shut or somebody is pulling at it.
    const shut = Math.min(1, Math.max(0, t - since) / DRAW_S);
    const give = GIVE + (1 - shut) * 0.8 + (helper ? 0.12 : 0);
    const loose = n.snags.map((s) => {
      const at = s.on.localToWorld(s.at.clone());
      const off = v.fromArray(n.cloth.pos, s.k * 3).sub(at);
      return { k: s.k, at: at.add(off.clampLength(0, give)), pull: s.pull };
    });
    const hooked = n.hooks.map((s) => ({ k: s.k, at: s.on.localToWorld(s.at.clone()), pull: s.pull }));
    // Off over their own head: it stays put round them until the hands have the front of it up.
    const up = self && n.held?.by === by && t - n.held.at > 0.42;
    const caught = up ? [] : self ? loose : [...loose, ...hooked];
    if (!n.landed) {
      const left = LAND_S - (t - since);
      if (dt > 0) land(n, limbs[0]!, dt, left);
      if (left < LAND_S / 2) n.cloth.clear(limbs);
      n.landed = left <= dt;
      return true;
    }
    if (!helper) n.held = null;
    else {
      helper.root.updateWorldMatrix(true, true);
      const at = hands(helper);
      // By the edge: that is what you pull a net off with, and the head stays in it until it gives.
      const held = n.held?.by === by ? n.held! : { by: by!, k: n.cloth.grab(at, true), at: t };
      n.held = held;
      const k = Math.min(1, (t - held.at) / 0.35);
      // The hands close on it, and then it goes where they go.
      at.forEach((h, i) => h.lerp(v.fromArray(n.cloth.pos, held.k[i]! * 3), 1 - k));
      if (dt > 0) n.cloth.step(dt, limbs, floor, { drawn: 1, held: [...caught, ...at.map((h, i) => ({ k: held.k[i]!, at: h }))] }); // prettier-ignore
      return true;
    }
    if (dt > 0) n.cloth.step(dt, limbs, floor, { drawn: shut, held: caught });
    return true;
  };
  /** Off them: through the air to where it ends up, on the ground or over the other one's head. */
  const shed = (n: Worn, s: NonNullable<NonNullable<Frame['fpv']>['shed']>, t: number): boolean => {
    const dt = t - n.t;
    const other = s.on ? body(s.by) : undefined;
    const limbs = other ? limbsOf(other, partsOf(other)) : [];
    other?.setNet('caught');
    const goal = other
      ? limbs[0]!.b.clone().setY(limbs[0]!.b.y + limbs[0]!.r)
      : new THREE.Vector3(s.to.x, s.to.y, s.to.z);
    const age = t - s.at;
    if (dt < 0 || dt > 0.5) {
      n.cloth.lay((x, z) => v.set(goal.x + x, goal.y + 0.1, goal.z + z));
      n.off = s.at;
    } else if (n.off !== s.at) {
      n.off = s.at;
      const c = new THREE.Vector3();
      for (let k = 0; k < n.cloth.pos.length; k += 3) c.add(v.fromArray(n.cloth.pos, k));
      c.divideScalar(n.cloth.pos.length / 3);
      const fly = other ? 0.4 : 0.62;
      n.cloth.throwAt(
        goal
          .clone()
          .sub(c)
          .divideScalar(fly)
          .setY((goal.y - c.y) / fly + 3 * fly),
      );
    }
    n.held = null;
    if (dt <= 0) return true;
    const floor = other ? other.root.position.y : s.to.y;
    if (other && age < 0.3) {
      // In the air it opens again, and comes down square on their head.
      land(n, limbs[0]!, dt, 0.3 - age, 0.35 * Math.sin((age / 0.3) * Math.PI));
      n.cloth.clear(limbs);
    } else if (other) n.cloth.step(dt, limbs, floor, { drawn: Math.min(0.8, age - 0.3) });
    else
      n.cloth.step(dt, [], floor, { drawn: 0.8, heap: Math.min(1, Math.max(0, age - 0.35) * 2), to: goal });
    return true;
  };
  return {
    apply(f, flown, t) {
      now = t;
      for (const i of [0, 1]) body(i)?.setNet(null);
      for (const l of [...flying, ...worn]) if (l) l.root.visible = false;
      f?.nets?.forEach((n, k) => {
        let net = flying[k];
        if (!net) scene.add((net = flying[k] = netMesh()).root);
        net.root.visible = true;
        if (native) {
          const b = native.data;
          b[0] = n.open;
          b[1] = t;
          native.run(4, 2, 1323);
          net.cloth.lay((_x, _y, i) =>
            v
              .fromArray(b, i * 3)
              .applyEuler(e.set(-n.pitch, n.yaw, 0, 'YXZ'))
              .add(n.pos as THREE.Vector3),
          );
        } else {
          const w = NET_SIDE * (0.12 + 0.88 * n.open);
          e.set(-n.pitch, n.yaw, 0, 'YXZ');
          net.cloth.lay((x, y, i) => {
            // The weighted corners lead, the middle bags out behind, and the whole of it ripples.
            const lag = -(0.5 - (x * x + y * y)) * 0.9 * n.open + 0.05 * Math.sin(t * 31 + i * 0.7) * n.open;
            return v
              .set(x * w, y * w, lag)
              .applyEuler(e)
              .add(n.pos as THREE.Vector3);
          });
        }
        net.draw();
        if (!flew) flew = { pos: net.cloth.pos.slice(), t };
        else {
          flew.pos.set(net.cloth.pos);
          flew.t = t;
        }
      });
      for (const { si, at, by } of f?.netted ?? []) {
        const n = wornBy(si);
        if (!wear(n, si, at, by, t)) continue;
        n.root.visible = true;
        if (n.t !== t) n.draw();
        n.t = t;
      }
      // One that passed on to the other's head and then comes off there is still the same net.
      if (f?.shed) {
        let n = wornBy(f.shed.from);
        if (!f.shed.on && Math.abs(n.t - t) > 0.5) {
          const o = worn[1 - f.shed.from];
          if (o && Math.abs(o.t - t) < 0.5 && !f.netted?.some((x) => x.si === 1 - f.shed!.from)) n = o;
        }
        shed(n, f.shed, t);
        n.root.visible = true;
        if (n.t !== t) n.draw();
        n.t = t;
      }
      for (const r of racers) r.visible = false;
      if (!f) return;
      [f, ...(f.wing ?? [])].forEach((n, i) => {
        const r = racer(i);
        // The first flight is one drone's, and everybody watches it.
        r.visible = f.phase === 'tour' ? i === 0 && flown < 0 : i !== flown && !n.off;
        r.position.set(n.pos.x, n.pos.y, n.pos.z);
        if (native) {
          const b = native.data;
          b[0] = n.tilt[0];
          b[1] = n.tilt[1];
          b[2] = n.roll;
          b[3] = +(f.phase === 'tour' || !!n.dead);
          native.run(5, 4, 2);
          r.rotation.set(b[0], n.yaw, b[1]);
        } else
          r.rotation.set(-n.tilt[0] * 0.9, n.yaw, f.phase === 'tour' || n.dead ? n.roll : -n.tilt[1] * 0.9);
      });
    },
  };
}
