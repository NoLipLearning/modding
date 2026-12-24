import * as THREE from 'three';
import type { BigGun } from '@ci/shared';
import type { LongGunId } from '@ci/sim';
import { toon } from './style';
import { Bag } from './weaponModels';

/**
 * Long guns in somebody else's hands, on the ground, or slung (Eric, Dec 24: "they have big guns"). Nobody's
 * real product: chunky toy versions with the parts that read from across a room. Gun space, as the world
 * pistol: the barrel along -z, up +y, the middle of the grip at (0, -0.1, 0.03).
 */
export type WorldGunId = LongGunId | BigGun;

const H = Math.PI / 2;
const steel = () => toon(0x4a505c, { raw: true });
const black = () => toon(0x23262c, { raw: true });
const wood = () => toon(0x9a5a2c, { raw: true });
const brass = () => toon(0xd9a63a, { raw: true });
const cloth = () => toon(0x5b6046, { raw: true });

/** Where the barrel ends. */
const TIP: Record<WorldGunId, number> = { beanbag: -0.5, shotgun: -0.5, rifle: -0.52, lmg: -0.62 };

const round = (r: number, len: number, seg = 10) => new THREE.CylinderGeometry(r, r, len, seg).rotateX(H);

function pump(b: Bag, furniture: THREE.Material): void {
  const [m, d] = [steel(), black()];
  b.box(0.044, 0.062, 0.2, m, 0, -0.03, -0.05, 0, 0, 0, 0.008); // receiver
  b.box(0.046, 0.022, 0.07, d, 0, -0.022, -0.06, 0, 0, 0, 0.003); // the port on its side
  b.add(round(0.0145, 0.38), m, 0, -0.008, -0.31);
  b.add(round(0.0135, 0.32), d, 0, -0.042, -0.29); // the tube under it
  b.add(round(0.019, 0.03), d, 0, -0.008, TIP.shotgun + 0.015);
  b.box(0.05, 0.012, 0.02, d, 0, -0.024, -0.44, 0, 0, 0, 0.003); // what holds the two together
  b.box(0.01, 0.018, 0.012, brass(), 0, 0.012, -0.47, 0, 0, 0, 0.002);
  // The pump, with its grooves.
  b.add(round(0.032, 0.15, 12), furniture, 0, -0.044, -0.28);
  for (let i = 0; i < 5; i++) b.add(round(0.0345, 0.008, 12), d, 0, -0.044, -0.336 + i * 0.028);
  // The stock, dropping to the shoulder, with a rubber end.
  b.box(0.038, 0.13, 0.05, furniture, 0, -0.1, 0.035, -0.25, 0, 0, 0.012);
  b.box(0.038, 0.06, 0.12, furniture, 0, -0.055, 0.1, 0.16, 0, 0, 0.012);
  b.box(0.04, 0.095, 0.12, furniture, 0, -0.085, 0.2, 0.12, 0, 0, 0.014);
  b.box(0.042, 0.105, 0.022, d, 0, -0.09, 0.268, 0.12, 0, 0, 0.006);
  b.add(new THREE.TorusGeometry(0.026, 0.005, 5, 12).rotateY(H), d, 0, -0.078, -0.02);
}

/** Spare shells on the side of the receiver. */
function shells(b: Bag): void {
  const red = toon(0xc4302a, { raw: true });
  for (let i = 0; i < 4; i++) {
    b.add(new THREE.CylinderGeometry(0.0105, 0.0105, 0.044, 8), red, 0.031, -0.028, -0.115 + i * 0.028);
    b.add(new THREE.CylinderGeometry(0.0115, 0.0115, 0.013, 8), brass(), 0.031, -0.055, -0.115 + i * 0.028);
  }
}

function carbine(b: Bag): void {
  const [m, d] = [steel(), black()];
  b.box(0.042, 0.06, 0.23, m, 0, -0.03, -0.07, 0, 0, 0, 0.007);
  b.box(0.026, 0.014, 0.4, d, 0, 0.006, -0.16, 0, 0, 0, 0.002); // the rail along the top
  for (let i = 0; i < 9; i++) b.box(0.029, 0.008, 0.012, m, 0, 0.012, -0.33 + i * 0.042, 0, 0, 0, 0.002);
  // The fore-end with its slots, the barrel and the brake on the end of it.
  b.box(0.05, 0.054, 0.19, d, 0, -0.024, -0.28, 0, 0, 0, 0.012);
  for (const s of [-1, 1])
    for (let i = 0; i < 4; i++)
      b.box(0.004, 0.014, 0.026, m, s * 0.0252, -0.02, -0.345 + i * 0.043, 0, 0, 0, 0.001);
  b.add(round(0.012, 0.16), m, 0, -0.014, -0.43);
  b.add(round(0.02, 0.055), d, 0, -0.014, TIP.rifle + 0.028);
  // A grip under the front, for the other hand.
  b.box(0.03, 0.075, 0.034, d, 0, -0.082, -0.3, 0.12, 0, 0, 0.01);
  // Two magazines taped together, the second one upside down.
  b.box(0.028, 0.1, 0.056, d, 0, -0.1, -0.11, 0.2, 0, 0, 0.006);
  b.box(0.028, 0.08, 0.052, d, 0, -0.172, -0.127, 0.42, 0, 0, 0.006);
  b.box(0.034, 0.022, 0.062, toon(0xbfae7a, { raw: true }), 0, -0.13, -0.116, 0.25, 0, 0, 0.003);
  // The sight.
  b.box(0.034, 0.012, 0.06, d, 0, 0.02, -0.09, 0, 0, 0, 0.003);
  b.add(new THREE.TorusGeometry(0.021, 0.006, 6, 14), d, 0, 0.046, -0.09);
  b.box(0.034, 0.13, 0.046, d, 0, -0.1, 0.032, -0.22, 0, 0, 0.01); // pistol grip
  b.add(new THREE.TorusGeometry(0.024, 0.005, 5, 12).rotateY(H), d, 0, -0.075, -0.012);
  // The folding stock.
  b.add(round(0.015, 0.16), m, 0, -0.02, 0.12);
  b.box(0.036, 0.034, 0.1, d, 0, -0.026, 0.17, 0, 0, 0, 0.01);
  b.box(0.036, 0.12, 0.028, d, 0, -0.066, 0.22, 0.06, 0, 0, 0.01);
  b.box(0.026, 0.02, 0.09, d, 0, -0.105, 0.18, -0.35, 0, 0, 0.006);
}

/** Belt-fed, out of a box that has "PROPERTY OF" sprayed over. Far too much gun for a credit union. */
function beltFed(b: Bag): void {
  const [m, d] = [steel(), black()];
  b.box(0.062, 0.08, 0.29, m, 0, -0.026, -0.1, 0, 0, 0, 0.01);
  b.box(0.068, 0.022, 0.16, d, 0, 0.022, -0.11, 0, 0, 0, 0.008); // the lid over the belt
  // The barrel in its jacket of holes, with a flared end.
  b.add(round(0.026, 0.2, 12), d, 0, -0.012, -0.34);
  for (let i = 0; i < 4; i++) b.add(round(0.029, 0.014, 12), m, 0, -0.012, -0.265 - i * 0.05);
  b.add(round(0.015, 0.2), m, 0, -0.012, -0.5);
  b.add(new THREE.CylinderGeometry(0.018, 0.031, 0.06, 12).rotateX(H), d, 0, -0.012, TIP.lmg + 0.03);
  b.box(0.012, 0.045, 0.014, m, 0, 0.022, -0.43, 0, 0, 0, 0.003);
  // The carry handle, and the two legs folded back along the barrel.
  b.box(0.018, 0.05, 0.014, m, 0, 0.044, -0.21, 0, 0, 0, 0.003);
  b.box(0.026, 0.022, 0.12, wood(), 0, 0.075, -0.19, 0, 0, 0, 0.009);
  for (const s of [-1, 1]) b.add(round(0.008, 0.24, 6), d, s * 0.034, -0.046, -0.36, 0, s * 0.05);
  // The box of rounds and the belt coming up out of it.
  b.box(0.1, 0.12, 0.14, cloth(), 0.012, -0.135, -0.13, 0, 0, 0, 0.012);
  b.box(0.104, 0.018, 0.144, d, 0.012, -0.076, -0.13, 0, 0, 0, 0.005);
  for (let i = 0; i < 9; i++) {
    const a = (i / 8) * 2.5;
    b.add(
      new THREE.CylinderGeometry(0.0035, 0.0085, 0.062, 6).rotateX(-H),
      brass(),
      0.05 + 0.032 * Math.sin(a),
      -0.035 - 0.034 * Math.cos(a) + 0.002,
      -0.13,
    );
  }
  b.box(0.036, 0.13, 0.05, d, 0, -0.1, 0.032, -0.22, 0, 0, 0.011);
  b.add(new THREE.TorusGeometry(0.026, 0.006, 5, 12).rotateY(H), d, 0, -0.082, -0.014);
  b.box(0.044, 0.05, 0.13, wood(), 0, -0.035, 0.1, 0.1, 0, 0, 0.012);
  b.box(0.046, 0.115, 0.12, wood(), 0, -0.065, 0.19, 0.1, 0, 0, 0.018);
  b.box(0.05, 0.125, 0.02, d, 0, -0.07, 0.256, 0.1, 0, 0, 0.006);
}

/** One long gun. */
export function buildWorldLongGun(id: WorldGunId = 'shotgun'): THREE.Group {
  const group = new THREE.Group();
  const b = new Bag();
  if (id === 'rifle') carbine(b);
  else if (id === 'lmg') beltFed(b);
  else {
    pump(b, id === 'beanbag' ? toon(0xf57b18, { raw: true }) : wood());
    if (id === 'shotgun') shells(b);
  }
  b.build(group);
  return group;
}

/** The same gun lying on its side, as things in a hand and on the ground are built: barrel along +x, grip toward +z. */
export function lyingLongGun(id: WorldGunId, name: string): THREE.Group {
  const g = buildWorldLongGun(id);
  g.name = name;
  g.quaternion.setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(0, 0, -1),
      new THREE.Vector3(-1, 0, 0),
    ),
  );
  g.position.y = 0.03;
  const out = new THREE.Group();
  out.name = name;
  out.add(g);
  return out;
}

const _tip = new THREE.Vector3();
/** Where a round leaves the gun in this hand (`gun` in humanView.ts), in the world. A new vector. */
export const muzzleOf = (gun: THREE.Object3D, big?: WorldGunId): THREE.Vector3 =>
  gun.localToWorld(big ? _tip.set(0, 0.08, TIP[big] - 0.03).clone() : _tip.set(0, -0.2, 0.03).clone());
