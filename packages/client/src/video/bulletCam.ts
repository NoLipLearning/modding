import * as T from 'three';
import type { SimEvent } from '@ci/shared';

type Shot = Extract<SimEvent, { type: 'shot' }>;
export const LAUNCH = 0.65;
export const CONTACT = 0.73;
const unit = (n: number) => Math.min(1, Math.max(0, n));
function ease(x: number) {
  x = unit(x);
  return x * x * (3 - 2 * x);
}

/** No integration: a seek evaluates exactly the same tip and camera. */
export function bulletAt(shot: Shot | undefined, elapsed: number, hold: number) {
  if (
    !shot ||
    shot.by !== 'officer' ||
    shot.critter ||
    !shot.hit ||
    (shot.hit.kind !== 'driver' && shot.hit.kind !== 'civilian') ||
    elapsed < LAUNCH ||
    hold <= LAUNCH
  )
    return null;
  const start = new T.Vector3().copy(shot.from);
  const end = new T.Vector3().copy(shot.hit.p);
  const forward = end.clone().sub(start);
  const distance = forward.length();
  if (!Number.isFinite(distance) || distance < 1.3) return null;
  forward.normalize();
  const right = new T.Vector3(-forward.z, 0, forward.x);
  if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
  right.normalize();
  const up = right.clone().cross(forward);
  const u = unit((elapsed - LAUNCH) / (hold - LAUNCH));
  const flight = unit(u / CONTACT);
  const after = unit((u - CONTACT) / (1 - CONTACT));
  // The simulation starts at eye level. Emerge beyond the recorded weapon.
  const skip = Math.min(0.52, 1.04 / distance);
  const tip = start.lerp(end, skip + (1 - skip) * flight);
  const turn = ease(flight);
  const arc = Math.PI * (0.04 + 0.92 * turn);
  const pull = ease((flight - 0.72) / 0.28);
  const radius = 0.205 + 0.76 * (1 - ease(flight / 0.23)) + 0.51 * pull + 0.3 * ease(after);
  const back = 0.64 + 1.6 * Math.sin(arc) + 0.57 * pull + 0.6 * after;
  const offset = right
    .clone()
    .multiplyScalar(Math.cos(arc))
    .addScaledVector(up, Math.sin(arc) + 0.17)
    .addScaledVector(forward, -back)
    .setLength(radius);
  const eye = tip.clone().add(offset);
  const look = tip
    .clone()
    .addScaledVector(forward, -0.025 * (1 - pull))
    .addScaledVector(up, 0.025 * after);
  const fov = 31 + 6 * pull + 3 * ease(after);
  return {
    eye,
    look,
    fov,
    tip,
    end,
    forward,
    right,
    up,
    flight,
    after,
    distance,
    pellet: shot.gun === 'shotgun',
    rifle: shot.gun === 'rifle',
  };
}
export type BulletPose = NonNullable<ReturnType<typeof bulletAt>>;

/** Move the recorded shot out of the resume queue at contact, once per playback. */
export function takeImpact(queue: SimEvent[], shot: Shot, pose: BulletPose) {
  if (pose.flight < 1) return;
  const i = queue.findIndex(
    (e) => e.type === 'shot' && e.t === shot.t && e.by === shot.by && (e.oi ?? 0) === (shot.oi ?? 0),
  );
  if (i >= 0) return queue.splice(i, 1)[0];
}

/** Round-local +Z is the path. The tapered nose ends at exactly z=0. */
export function bulletProps() {
  const root = new T.Group(),
    round = new T.Group();
  root.name = 'Incident reconstruction';
  root.add(round);
  const mat = (color: number) => new T.MeshBasicMaterial({ color });
  const copper = new T.MeshStandardMaterial({
    color: 0xe89444,
    emissive: 0x602402,
    metalness: 0.32,
    roughness: 0.29,
  });
  const profile = [
    [0, -0.065],
    [0.011, -0.065],
    [0.012, -0.061],
    [0.012, -0.024],
    [0.01, -0.013],
    [0.006, -0.004],
    [0, 0],
  ];
  const slug = new T.Mesh(
    new T.LatheGeometry(
      profile.map(([r, z]) => new T.Vector2(r, z)),
      32,
    ),
    copper,
  );
  slug.rotation.x = Math.PI / 2;
  const ball = new T.Mesh(new T.SphereGeometry(0.011, 20, 12), copper);
  ball.position.z = -0.011;
  round.add(slug, ball);
  const trim = new T.Group();
  round.add(trim);
  for (const z of [-0.061, -0.054, -0.038]) {
    const band = new T.Mesh(
      new T.TorusGeometry(0.012, 0.00085, 6, 28),
      mat(z === -0.054 ? 0x623417 : 0xffce70),
    );
    band.position.z = z;
    trim.add(band);
  }
  // A rotating copper highlight gives the spin a visible reference.
  const glint = new T.Mesh(new T.BoxGeometry(0.002, 0.0008, 0.032), mat(0xffdf96));
  glint.position.set(0, 0.012, -0.041);
  trim.add(glint);
  const wake = new T.Group();
  root.add(wake);
  const haze = new T.MeshBasicMaterial({
    color: 0xffdd91,
    transparent: true,
    opacity: 0.23,
    depthWrite: false,
  });
  for (let i = 0; i < 5; i++) {
    const streak = new T.Mesh(new T.CylinderGeometry(0.00065, 0.00005, 0.28, 5), haze);
    const a = (2 * Math.PI * i) / 5;
    streak.rotation.x = -Math.PI / 2;
    streak.position.set(0.014 * Math.cos(a), 0.014 * Math.sin(a), 0.21 + i * 0.024);
    wake.add(streak);
  }
  const basis = new T.Matrix4();
  return {
    root,
    update(p: BulletPose) {
      root.position.copy(p.tip);
      basis.makeBasis(p.right, p.up, p.forward.clone().negate());
      root.quaternion.setFromRotationMatrix(basis);
      // Positive local Z points back toward the shooter.
      round.rotation.set(0, Math.PI, p.flight * Math.PI * 11);
      round.scale.setScalar(p.rifle ? 1.13 : 1);
      round.visible = wake.visible = p.flight < 1;
      slug.visible = trim.visible = !p.pellet;
      ball.visible = p.pellet;
      wake.rotation.z = p.flight * 4;
      wake.scale.z = p.pellet ? 0.48 : 1;
    },
  };
}
