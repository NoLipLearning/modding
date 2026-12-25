import * as THREE from 'three';
import { RIG, type Frame } from '@ci/sim';
import { paint, PartKit } from './partKit';
import { CORDS, createNetCloth, KNOTS, NET_SIDE, RIM, type Limb, type NetCloth } from './netCloth';
import { toonUnique } from './style';

/** The small racing drone as other people see it: a flat carbon X, four blurred props and a camera in front. */
type Body = { root: THREE.Object3D; pivots: Record<string, THREE.Object3D> };
/** The net is over them and drawn together this long after it lands (s). */
const DRAW_S = 0.7;
/** From hitting them to lying over their head (s). */
const LAND_S = 0.13;

/** Knots that get caught on them (spread over the net, not at its edge), and what they can be caught on. */
const SNAGS = [3, 6, 10].map((j) => j * KNOTS + 6);
const SNAG_ON = ['neck', 'spine', 'hips', 'kneeL', 'kneeR'] as const;

/** A net of real cords, with its weights round the edge. */
function netMesh(): { root: THREE.Object3D; cloth: NetCloth; draw(): void } {
  const cord = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.0075, 0.0075, 1, 4, 1, true),
    paint(0xf2f0e4),
    CORDS.length,
  );
  const lead = RIM.filter((_, i) => i % 4 === 0);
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

/** Which joints the cords lie on, and how thick the body is round them (m). */
const LIMBS: readonly (readonly [string, string, number])[] = [
  ['hips', 'neck', 0.215],
  ['shoulderL', 'elbowL', 0.1],
  ['elbowL', 'handL', 0.09],
  ['shoulderR', 'elbowR', 0.1],
  ['elbowR', 'handR', 0.09],
  ['hipL', 'kneeL', 0.14],
  ['hipR', 'kneeR', 0.14],
];
function limbsOf(b: Body): Limb[] {
  b.root.updateWorldMatrix(true, true);
  const at = (k: string, x = 0, y = 0, z = 0) => b.pivots[k]!.localToWorld(new THREE.Vector3(x, y, z));
  return [
    { a: at('neck', 0, 0.12), b: at('neck', 0, 0.38), r: 0.25 },
    ...LIMBS.map(([p, q, r]) => ({ a: at(p), b: at(q), r })),
    ...['kneeL', 'kneeR'].map((k) => ({ a: at(k), b: at(k, 0, -RIG.shin, 0.05), r: 0.11 })),
  ];
}

/** `flown`: the picture is the drone's own, so it is not in it. `body`: runner 0 or 1 as drawn right now. */
export function createFpvDrone(
  scene: THREE.Scene,
  body: (si: number) => Body | undefined,
): { apply(f: Frame['fpv'], flown: boolean, t: number): void } {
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
  root.visible = false;
  scene.add(root);
  root.rotation.order = 'YXZ';
  type Net = ReturnType<typeof netMesh>;
  const flying: Net[] = [];
  /** One per runner: on them, or on its way off them. `since`: the catch it belongs to, `off`: when it came off. */
  /** A knot that is caught on them: it keeps its place on that joint, or a good roll takes the whole net off. */
  type Snag = { k: number; on: THREE.Object3D; at: THREE.Vector3 };
  type Worn = Net & {
    snags: Snag[];
    landed: boolean;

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
  const hands = (b: Body) =>
    ['handL', 'handR'].map((k) => b.pivots[k]!.localToWorld(new THREE.Vector3(0, -0.05, 0)));

  const wornBy = (si: number): Worn => {
    const n = worn[si];
    if (n) return n;
    const made: Worn = { ...netMesh(), snags: [], landed: true, t: -99, since: -99, off: -99, held: null };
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
      n.cloth.lay((x, z) => v.set(top.x + x * NET_SIDE, top.y + 0.35, top.z + z * NET_SIDE));
      for (let k = 0; k < 14; k++) n.cloth.step(0.1, limbs, floor, { drawn: k / 14 });
    }
    n.held = null;
    n.snags = [];
  };
  /** Out of the air and square over a head, open wide: `left` seconds before it touches. */
  const land = (n: Worn, top: THREE.Vector3, dt: number, left: number, arc = 0) => {
    const k = Math.min(1, dt / Math.max(dt, left));
    n.cloth.lay((x, z, i) => {
      const y = top.y + 0.28 - Math.max(0, Math.hypot(x, z) * NET_SIDE - 0.3) * 0.8;
      v.set(top.x + x * NET_SIDE, y + arc, top.z + z * NET_SIDE);
      return new THREE.Vector3().fromArray(n.cloth.pos, i * 3).lerp(v, k);
    });
  };
  const snag = (n: Worn, b: Body) => {
    const joints = SNAG_ON.map((k) => ({
      on: b.pivots[k]!,
      p: b.pivots[k]!.getWorldPosition(new THREE.Vector3()),
    }));
    n.snags = SNAGS.flatMap((k) => {
      v.fromArray(n.cloth.pos, k * 3);
      const near = joints.reduce((a, c) => (c.p.distanceTo(v) < a.p.distanceTo(v) ? c : a));
      return near.p.distanceTo(v) < 0.5 ? [{ k, on: near.on, at: near.on.worldToLocal(v.clone()) }] : [];
    });
  };
  const wear = (n: Worn, si: number, since: number, by: number | undefined, t: number): boolean => {
    const b = body(si);
    if (!b) return false;
    const limbs = limbsOf(b);
    const floor = b.root.position.y;
    const dt = t - n.t;
    if (n.since !== since || dt < 0 || dt > 0.5) start(n, limbs, floor, t);
    n.since = since;
    if (!n.snags.length && t - since > DRAW_S) snag(n, b);
    const caught = n.snags.map((s) => ({ k: s.k, at: s.on.localToWorld(s.at.clone()), pull: 0.25 }));
    if (!n.landed) {
      const left = LAND_S - (t - since);
      if (dt > 0) land(n, limbs[0]!.b, dt, left);
      n.landed = left <= dt;
      return true;
    }
    const helper = by === undefined ? undefined : body(by);
    if (!helper) n.held = null;
    else {
      helper.root.updateWorldMatrix(true, true);
      const at = hands(helper);
      const held = n.held?.by === by ? n.held! : { by: by!, k: n.cloth.grab(at), at: t };
      n.held = held;
      const k = Math.min(1, (t - held.at) / 0.35);
      // The hands close on it, and then it goes where they go.
      at.forEach((h, i) => h.lerp(v.fromArray(n.cloth.pos, held.k[i]! * 3), 1 - k));
      if (dt > 0) n.cloth.step(dt, limbs, floor, { drawn: 1, held: [...caught, ...at.map((h, i) => ({ k: held.k[i]!, at: h }))] }); // prettier-ignore
      return true;
    }
    if (dt > 0)
      n.cloth.step(dt, limbs, floor, { drawn: Math.min(1, Math.max(0, t - since) / DRAW_S), held: caught });
    return true;
  };
  /** Off them: through the air to where it ends up, on the ground or over the other one's head. */
  const shed = (n: Worn, s: NonNullable<NonNullable<Frame['fpv']>['shed']>, t: number): boolean => {
    const dt = t - n.t;
    const other = s.on ? body(s.by) : undefined;
    const limbs = other ? limbsOf(other) : [];
    const goal = other
      ? limbs[0]!.b.clone().setY(limbs[0]!.b.y + 0.3)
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
      land(n, limbs[0]!.b, dt, 0.3 - age, 0.35 * Math.sin((age / 0.3) * Math.PI));
    } else if (other) n.cloth.step(dt, limbs, floor, { drawn: Math.min(0.8, age - 0.3) });
    else
      n.cloth.step(dt, [], floor, { drawn: 0.8, heap: Math.min(1, Math.max(0, age - 0.35) * 2), to: goal });
    return true;
  };
  return {
    apply(f, flown, t) {
      for (const l of [...flying, ...worn]) if (l) l.root.visible = false;
      f?.nets?.forEach((n, k) => {
        let net = flying[k];
        if (!net) scene.add((net = flying[k] = netMesh()).root);
        net.root.visible = true;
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
        net.draw();
        flew = { pos: net.cloth.pos.slice(), t };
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
      root.visible = !!f && !flown;
      if (!f) return;
      root.position.set(f.pos.x, f.pos.y, f.pos.z);
      root.rotation.set(-f.tilt[0] * 0.9, f.yaw, f.phase === 'tour' || f.dead ? f.roll : -f.tilt[1] * 0.9);
    },
  };
}
