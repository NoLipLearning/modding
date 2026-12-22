import * as THREE from 'three';
import { paint, PartKit } from './partKit';
import { TICKET_PIECES } from './ticketPlace';

/**
 * The pieces a call's scene is dressed with (`stage.pieces` in an incident; the names are in
 * docs/staging.md). One function per piece, built standing on the ground at the origin, facing +z.
 * They are there only during the call. No lights: a real light slows the whole town, so anything
 * that shines uses `shine`.
 */
export type SetParams = Record<string, unknown>;
export type SetView = {
  group: THREE.Group;
  /** Called every frame: the state an act put it in (undefined at first), how long ago, and the time. */
  update?(set: string | undefined, since: number, t: number): void;
};
type Make = (p: SetParams) => THREE.Group | SetView;

/** The same small spread every time for the same piece. */
const jitter = (i: number, k: number) => {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
const H = Math.PI / 2;

function stool(k: PartKit, lying: boolean): PartKit {
  // Lying down, the whole thing is turned onto its side about the seat's rim.
  const put = (hex: number, dims: [number, number, number], x: number, y: number, z: number, tilt = 0) =>
    lying
      ? k.tube(hex, dims, [0.17 - x, z + 0.19, y - 0.35], [H, 0, tilt], 12)
      : k.tube(hex, dims, [x, y, z], [0, 0, tilt], 12);
  put(0x8a2a22, [0.18, 0.18, 0.07], 0, 0.72, 0);
  put(0xb8bcc8, [0.185, 0.185, 0.02], 0, 0.68, 0);
  put(0x9aa0a8, [0.03, 0.03, 0.66], 0, 0.34, 0);
  put(0x9aa0a8, [0.15, 0.17, 0.03], 0, 0.015, 0);
  put(0x9aa0a8, [0.13, 0.13, 0.015], 0, 0.26, 0);
  return k;
}

const PIECES: Record<string, Make> = {
  stool: () => stool(new PartKit(), false).build('set:stool'),
  stoolDown: () => stool(new PartKit(), true).build('set:stoolDown'),
  brokenBottle: () => {
    const k = new PartKit();
    const glass = paint(0x8a4a10, 0.35);
    // The neck, snapped off and lying down, and a scatter of pieces in a wet patch.
    k.add(
      paint(0x2c1c10, 0.05),
      new THREE.CircleGeometry(0.3, 12).scale(1, 0.7, 1),
      [0, 0.012, 0],
      [-H, 0, 0],
    );
    k.add(glass, new THREE.CylinderGeometry(0.014, 0.034, 0.13, 8, 1, true), [0.1, 0.034, 0.03], [H, 0.7, 0]);
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4;
      const r = 0.06 + 0.24 * jitter(i, 1);
      const s = 0.016 + 0.026 * jitter(i, 2);
      k.add(
        glass,
        new THREE.ConeGeometry(s, s * 2, 3),
        [Math.cos(a) * r, 0.018, Math.sin(a) * r * 0.75],
        [jitter(i, 3) * 3, jitter(i, 4) * 3, jitter(i, 5) * 3],
      );
    }
    return k.build('set:brokenBottle');
  },
  brokenPlate: () => {
    const k = new PartKit();
    const white = paint(0xf2f0e8, 0.3);
    for (let i = 0; i < 10; i++) {
      const a = i * 2.4;
      const r = 0.05 + 0.3 * jitter(i, 6);
      const cut = 0.5 + jitter(i, 7) * 0.7;
      k.add(
        white,
        new THREE.CylinderGeometry(0.07 + 0.04 * jitter(i, 8), 0.05, 0.012, 5, 1, false, a, cut),
        [Math.cos(a) * r, 0.014, Math.sin(a) * r],
        [0.1 * jitter(i, 9), a * 2, 0],
      );
    }
    return k.build('set:brokenPlate');
  },
  mail: () => {
    const k = new PartKit();
    const COLORS = [0xf2f0e8, 0xf2f0e8, 0xe8dcb8, 0xd0dce8, 0xf2f0e8, 0xe0c8c0];
    for (let i = 0; i < 14; i++) {
      const x = (jitter(i, 1) - 0.5) * 0.7;
      const z = (jitter(i, 2) - 0.5) * 0.55;
      k.box(COLORS[i % 6]!, [0.23, 0.005, 0.11], [x, 0.01 + i * 0.004, z], [0, jitter(i, 3) * 3, 0]);
      if (i % 3 === 0)
        k.box(0xc02a22, [0.09, 0.0055, 0.02], [x, 0.0125 + i * 0.004, z], [0, jitter(i, 3) * 3, 0]);
    }
    // The local paper, rolled in its bag, twice over.
    k.tube(0xc8c4b8, [0.035, 0.035, 0.3], [0.28, 0.05, 0.2], [H, 0.5, 0]);
    k.tube(0xc8c4b8, [0.035, 0.035, 0.3], [-0.3, 0.05, -0.1], [H, -0.9, 0]);
    return k.build('set:mail');
  },
  // The $80 ticket stop's church, yard and ground.
  ...TICKET_PIECES,
};
/** Every name a piece's `kind` may use. */
export const SET_KINDS: readonly string[] = Object.keys(PIECES);

export function buildSet(kind: string, params: SetParams = {}): SetView | null {
  const made = PIECES[kind]?.(params);
  return made ? (made instanceof THREE.Group ? { group: made } : made) : null;
}
