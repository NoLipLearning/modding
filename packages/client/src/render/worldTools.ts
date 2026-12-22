import * as THREE from 'three';
import type { LongGunId } from '@ci/sim';
import { toon } from './style';
import { Bag, buildWorldPistol, glows } from './weaponModels';

/** How long a partner's tool takes to come up out of the holster, seconds. */
export const DRAW_SECONDS = 0.28;
/** How far a full pistol kick tips the tool up, radians. */
export const KICK_ANGLE = 0.5;

/** The yellow taser as seen in somebody else's hand: same fist space as the world pistol. */
export function buildWorldTaser(): THREE.Group {
  const group = new THREE.Group();
  const yellow = toon(0xe0b810, { raw: true });
  const black = toon(0x111216, { raw: true });
  const b = new Bag();
  b.box(0.036, 0.046, 0.15, yellow, 0, -0.03, -0.02, 0, 0, 0, 0.006);
  b.box(0.038, 0.05, 0.036, black, 0, -0.03, -0.11, 0, 0, 0, 0.005);
  b.box(0.032, 0.13, 0.046, black, 0, -0.1, 0.03, -0.12, 0, 0, 0.006);
  b.box(0.01, 0.01, 0.05, black, 0, -0.068, -0.01, 0, 0, 0, 0.002);
  b.build(group);
  new Bag().box(0.008, 0.008, 0.006, glows().laser, 0, -0.045, -0.13, 0, 0, 0, 0.001).build(group);
  return group;
}

/** The pepper spray can as seen in somebody else's hand. */
export function buildWorldSpray(): THREE.Group {
  const group = new THREE.Group();
  const can = toon(0x23262e, { raw: true });
  const band = toon(0xd8481c, { raw: true });
  const b = new Bag();
  b.add(new THREE.CylinderGeometry(0.019, 0.019, 0.12, 10), can, 0, -0.08, 0.02);
  b.add(new THREE.CylinderGeometry(0.0195, 0.0195, 0.022, 10), band, 0, -0.06, 0.02);
  b.box(0.03, 0.026, 0.04, can, 0, -0.008, 0.012, 0, 0, 0, 0.005);
  b.box(0.012, 0.01, 0.012, band, 0, -0.006, -0.012, 0, 0, 0, 0.002);
  b.build(group);
  return group;
}

/**
 * A long gun seen in somebody else's hands: barrel along -z, the
 * stock back past the wrist. Partners with a long gun out used to show nothing at all.
 */
export function buildWorldLongGun(id: LongGunId = 'shotgun'): THREE.Group {
  const group = new THREE.Group();
  const metal = toon(0x2a2d33, { raw: true });
  const furniture = toon(id === 'beanbag' ? 0xf57b18 : 0x1a1b1f, { raw: true });
  const b = new Bag();
  b.box(0.04, 0.05, 0.3, metal, 0, -0.03, -0.12, 0, 0, 0, 0.006); // receiver
  b.add(
    new THREE.CylinderGeometry(0.011, 0.011, id === 'rifle' ? 0.24 : 0.36, 8).rotateX(Math.PI / 2),
    metal,
    0,
    -0.01,
    id === 'rifle' ? -0.38 : -0.44,
  );
  if (id === 'rifle') b.box(0.038, 0.13, 0.055, metal, 0, -0.1, -0.13, 0.15);
  b.box(0.036, 0.04, 0.22, furniture, 0, -0.06, -0.36, 0, 0, 0, 0.008); // fore-end
  b.box(0.032, 0.11, 0.045, furniture, 0, -0.1, 0.03, -0.25, 0, 0, 0.006); // pistol grip
  b.box(0.04, 0.07, 0.24, furniture, 0, -0.05, 0.16, 0.08, 0, 0, 0.01); // stock
  b.build(group);
  return group;
}

export interface MateToolLook {
  /** Which tool shows: 0 none, 1 pistol, 2 taser, 3 spray, 4 long gun. */
  tool: number;
  /** 0 just leaving the holster, 1 fully up. */
  rise: number;
  /** How far the last shot is still tipping the tool up, radians. */
  kick: number;
}

export interface MateTools {
  /** Shows the tool for this weapon number; `t` is the clock in seconds, `recoil` the officer's 0..1 kick. */
  set(weapon: number, recoil: number, t: number, recorded?: boolean, longGun?: LongGunId): void;
  look(): MateToolLook;
}

/**
 * The tools a partner or the officer in the video can hold, all in the given hand group.
 * Only one shows. A newly drawn tool swings up from the hip, and a shot tips it back.
 */
export function createMateTools(hand: THREE.Group): MateTools {
  const long = new THREE.Group();
  const variants = new Map<LongGunId, THREE.Group>();
  const models = [buildWorldPistol(), buildWorldTaser(), buildWorldSpray(), long];
  const swing = new THREE.Group();
  // Rotate around the centre of each handle, never around the slide.
  models.forEach((m, i) => {
    m.position.set(0, i === 2 ? 0.08 : 0.1, i === 2 ? -0.02 : -0.03);
    swing.add(m);
  });
  hand.add(swing);
  let tool = 1;
  let drawnAt = -Infinity;
  let rise = 1;
  let kick = 0;
  const show = () => models.forEach((m, i) => (m.visible = i === tool - 1));
  show();
  return {
    set(weapon, recoil, t, recorded = false, longGun = 'shotgun') {
      if (weapon === 4) {
        if (!variants.has(longGun)) {
          const m = buildWorldLongGun(longGun);
          m.name = longGun;
          variants.set(longGun, m);
          long.add(m);
        }
        for (const [id, m] of variants) m.visible = id === longGun;
      }
      const next = weapon >= 1 && weapon <= 4 ? weapon : 0;
      if (next !== tool) {
        // A rewind (video seek) can hand us an older clock: treat the tool as already up then.
        drawnAt = next === 0 ? -Infinity : t;
        tool = next;
        show();
      }
      if (recorded || t < drawnAt) drawnAt = -Infinity;
      const p = Math.min(1, Math.max(0, (t - drawnAt) / DRAW_SECONDS));
      rise = 1 - (1 - p) * (1 - p);
      kick = tool === 1 ? Math.min(1, Math.max(0, recoil)) * KICK_ANGLE : 0;
      // Barrel points along -z; a positive x turn lifts the muzzle, a negative one dips it.
      swing.rotation.x = kick - (1 - rise) * 1.1;
    },
    look: () => ({ tool, rise, kick }),
  };
}
