import * as THREE from 'three';
import { buildCar } from './car';
import { css, fill, H, HAND, PLAIN, paper, Station, wob, words } from './stationKit';
import { BLACK, crt, DARK, donuts, GOLD, IRON, mug, note, OAK, PINK, stack, STEEL, TEAL, WHITE } from './stationParts'; // prettier-ignore
import { stationEast, stationFront } from './stationEast';
import { stationLobby, stationWest } from './stationWest';

/** The car park beside the station. Its middle is the piece's own, the street is to +z. */
const BAYS: [number, string, number][] = [
  [-5.6, 'CHIEF', 0xffd45a],
  [-3, 'UNIT 14', 0xf4efe0],
  [-0.4, 'K9', 0xaef0d0],
  [2.2, 'CHIEF', 0xffd45a],
  [4.8, 'UNIT 9', 0xf4efe0],
];

function cruiser(s: Station, wreck: boolean): void {
  const g = new THREE.Group();
  buildCar(
    { x: 0, y: 0, z: 0 },
    { color: 0x1b2234, plate: 'PD', police: true, ...(wreck ? {} : { type: 'patrolSuv' }) } as Parameters<typeof buildCar>[1], // prettier-ignore
    g,
  );
  const size = new THREE.Vector3();
  s.bake(g, (m) => {
    m.geometry.computeBoundingBox();
    m.geometry.boundingBox!.getSize(size);
    // All four wheels are one shape, and so are their rims.
    return wreck && size.x > 1.9 && size.y < 0.7 && size.z > 3.3 && size.z < 3.7;
  });
}

/** What it says on the doors. */
function livery(s: Station, unit: string): void {
  for (const e of [-1, 1])
    s.pic([e * 1.0, 0.84, 0.1], [1.5, 0.34], e * H, (c, w, h) => {
      fill(c, w, h, 0xf2f2ee);
      words(c, `POLICE ${unit}`, [w * 0.04, h * 0.1, w * 0.92, h * 0.8], '#1b2234');
    }, 160); // prettier-ignore
}

export function stationLot(): THREE.Group {
  const s = new Station(0.03, 512, 0.1);
  // Tarmac, patched, and the bays.
  s.box(0x474b54, [18.9, 0.02, 10.4], [0, 0, 0.1]);
  for (const [x, z, w, d] of [
    [-7.4, 2.2, 2.2, 1.4],
    [3.4, 2.6, 3, 1.1],
    [7.6, 0.4, 1.4, 2],
  ] as const)
    s.box(0x3a3d46, [w, 0.004, d], [x, 0.02, z]);
  for (let i = 0; i < 6; i++) s.box(0xe9e4d2, [0.1, 0.006, 4.6], [-6.9 + i * 2.6, 0.02, -2.9]);
  for (const [x, name, ink] of BAYS) {
    s.box(0xb9b6aa, [1.7, 0.13, 0.18], [x, 0.02, -5.0]);
    s.box(IRON, [0.06, 1.15, 0.06], [x, 0, -5.35]);
    s.box(BLACK, [1.24, 0.42, 0.05], [x, 1.13, -5.35]);
    s.pic([x, 1.34, -5.322], [1.18, 0.36], 0, (c, w, h) => {
      fill(c, w, h, 0x1a1b22);
      words(c, name, [w * 0.05, h * 0.06, w * 0.9, h * 0.88], css(ink));
    }, 200); // prettier-ignore
  }
  // The Chief's first bay: freshly painted, never used, going back to nature.
  s.pic([-5.6, 0.032, -2.2], [1.9, 0.8], 0, (c, w, h) => {
    fill(c, w, h, 0x474b54);
    words(c, 'CHIEF', [0, 0, w, h], '#ffd45a');
  }, 120, -H); // prettier-ignore
  for (let i = 0; i < 26; i++) {
    const [x, z] = [-5.6 + (wob(i, 1) - 0.5) * 2.1, -4.7 + wob(i, 2) * 2];
    for (let k = 0; k < 3; k++) s.add(k % 2 ? 0x5a9a40 : 0x3f7a34, new THREE.ConeGeometry(0.03, 0.2 + 0.3 * wob(i, k), 4), [x + k * 0.04, 0.12 + 0.15 * wob(i, k), z], [0.3 * (k - 1), i, 0.2]); // prettier-ignore
    if (i % 4 === 0) s.ball(GOLD, 0.045, [x, 0.36, z], [1, 0.5, 1]);
  }
  s.tube(0xf08030, [0.03, 0.16, 0.5], [-5.6, 0.04, -0.4]);
  s.box(0xf08030, [0.36, 0.03, 0.36], [-5.6, 0.02, -0.4]);
  s.tube(WHITE, [0.075, 0.105, 0.12], [-5.6, 0.26, -0.4]);

  // Unit 14: on bricks since the wheels went, with a wheel clamp on the one that is left.
  s.put([-3, 0.02, -3], Math.PI, () => {
    cruiser(s, true);
    for (const [x, z] of [[-0.75, 1.42], [0.75, 1.42], [-0.75, -1.4]] as const) for (let i = 0; i < 3; i++) s.box(0xa8553a, [0.34, 0.1, 0.22], [x, i * 0.105, z], [0, i * 0.5, 0]); // prettier-ignore
    s.put([0.86, 0.34, -1.4], H, () => {
      s.tube(BLACK, [0.34, 0.34, 0.24], [0, -0.12, 0], [H, 0, 0], 16);
      s.tube(GOLD, [0.27, 0.27, 0.05], [0, 0, 0.14], [H, 0, 0], 12);
      s.box(GOLD, [0.14, 0.5, 0.06], [0, 0, 0.12]);
      s.box(0xc23a2a, [0.1, 0.1, 0.06], [0, 0.02, 0.18]);
    });
    note(s, [0.2, 1.17, 0.98], [0.3, 0.2], 0, 'BACK IN\n5 MIN', 0xc23a2a, true);
  });
  // K9: the only car that is ready, and what happened to its headrest.
  s.put([-0.4, 0.02, -3], Math.PI, () => {
    cruiser(s, false);
    livery(s, 'K9');
  });

  // The other Chief's bay: the boat, which is what the overtime was.
  s.put([2.2, 0.02, -2.9], Math.PI, () => {
    for (const e of [-1, 1]) {
      s.box(STEEL, [0.07, 0.07, 3.4], [e * 0.45, 0.34, 0]);
      s.tube(BLACK, [0.26, 0.26, 0.16], [e * 0.98, 0.18, -0.4], [0, 0, H], 14);
      s.tube(STEEL, [0.12, 0.12, 0.17], [e * 0.98, 0.175, -0.4], [0, 0, H], 10);
    }
    s.rod(STEEL, 0.035, [0.45, 0.38, 1.7], [0, 0.42, 2.35]);
    s.rod(STEEL, 0.035, [-0.45, 0.38, 1.7], [0, 0.42, 2.35]);
    s.rod(STEEL, 0.03, [0, 0.42, 2.3], [0, 0, 2.3]);
    const hull = new THREE.Shape([[-0.85, -2], [0.85, -2], [0.92, 0.2], [0.6, 1.4], [0, 2.1], [-0.6, 1.4], [-0.92, 0.2]].map(([a, b]) => new THREE.Vector2(a, b))); // prettier-ignore
    const deck = new THREE.ExtrudeGeometry(hull, { depth: 0.62, bevelEnabled: false }).rotateX(H);
    const p = deck.attributes.position!;
    for (let i = 0; i < p.count; i++) if (p.getY(i) < -0.3) p.setXYZ(i, p.getX(i) * 0.45, p.getY(i), p.getZ(i) * 0.82); // prettier-ignore
    deck.computeVertexNormals();
    s.add(WHITE, deck, [0, 1.06, 0]);
    s.add(
      0x2f5f8e,
      new THREE.ExtrudeGeometry(hull, { depth: 0.1, bevelEnabled: false }).rotateX(H),
      [0, 1.12, 0],
    );
    s.box(0x8a5a34, [1.3, 0.03, 2.2], [0, 1.12, -0.7]);
    s.box(WHITE, [1.1, 0.42, 0.5], [0, 1.12, 0.4]);
    s.box(0x8fd0e8, [1.1, 0.34, 0.03], [0, 1.52, 0.55], [-0.4, 0, 0]);
    for (const e of [-1, 1]) s.box(0xc23a44, [0.45, 0.5, 0.4], [e * 0.32, 1.14, -0.5]);
    s.box(BLACK, [0.34, 0.55, 0.36], [0, 1.0, -2.1]);
    s.box(BLACK, [0.12, 0.7, 0.16], [0, 0.4, -2.12]);
    s.box(0xd02a2a, [0.3, 0.1, 0.16], [-0.16, 1.86, 0.45]);
    s.box(0x2a52d0, [0.3, 0.1, 0.16], [0.16, 1.86, 0.45]);
    for (const e of [-0.28, 0.28]) s.rod(STEEL, 0.015, [e, 1.5, 0.45], [e, 1.87, 0.45], 4);
    for (const e of [-1, 1])
      s.pic([e * 0.905, 0.95, -0.8], [1.5, 0.2], e * H, (c, w, h) => {
        fill(c, w, h, 0xffffff);
        words(c, 'OVERTIME', [0, 0, w, h], '#1f3a6a', HAND);
      }, 140); // prettier-ignore
  });

  // Unit 9: a golf cart, and the last of the light bars.
  s.put([4.8, 0.02, -3.4], 0.12, () => {
    for (const x of [-0.5, 0.5]) for (const z of [-0.75, 0.75]) s.tube(BLACK, [0.22, 0.22, 0.18], [x, 0.13, z], [0, 0, H], 12); // prettier-ignore
    s.box(WHITE, [1.1, 0.16, 2.2], [0, 0.26, 0]);
    s.box(0x1b2234, [1.1, 0.4, 0.5], [0, 0.4, 0.86], [-0.12, 0, 0]);
    s.box(0x1b2234, [1.1, 0.34, 0.8], [0, 0.4, -0.55]);
    s.box(0xd8c8a0, [1.02, 0.12, 0.5], [0, 0.74, -0.42]);
    s.box(0xd8c8a0, [1.02, 0.42, 0.1], [0, 0.84, -0.72], [-0.12, 0, 0]);
    for (const x of [-0.5, 0.5])
      for (const z of [-0.85, 0.7]) s.rod(STEEL, 0.018, [x, 0.6, z], [x, 1.8, z * 0.9], 5);
    s.box(WHITE, [1.2, 0.06, 1.9], [0, 1.8, -0.05]);
    s.box(0xd02a2a, [0.4, 0.12, 0.2], [-0.22, 1.86, 0]);
    s.box(0x2a52d0, [0.4, 0.12, 0.2], [0.22, 1.86, 0]);
    s.add(BLACK, new THREE.TorusGeometry(0.15, 0.018, 5, 14), [-0.25, 0.95, 0.42], [-0.7, 0, 0]);
    s.pic([0, 0.62, 1.145], [0.8, 0.2], 0, (c, w, h) => {
      fill(c, w, h, 0x1b2234);
      words(c, 'POLICE', [0, 0, w, h], '#ffffff');
    }, 160, -0.12); // prettier-ignore
  });

  // Impounded: a child's pedal car, clamped, with three tickets on it.
  s.put([7.3, 0.02, -1.2], -0.6, () => {
    s.box(0xd02a2a, [0.42, 0.2, 0.9], [0, 0.12, 0]);
    s.box(0xd02a2a, [0.4, 0.16, 0.3], [0, 0.3, -0.28]);
    for (const x of [-0.24, 0.24]) for (const z of [-0.3, 0.3]) s.tube(BLACK, [0.12, 0.12, 0.07], [x, 0.085, z], [0, 0, H], 10); // prettier-ignore
    s.tube(GOLD, [0.14, 0.14, 0.05], [0.3, 0.095, 0.3], [0, 0, H], 10);
    s.box(GOLD, [0.06, 0.3, 0.1], [0.32, 0.0, 0.3]);
    for (let i = 0; i < 3; i++)
      s.box(WHITE, [0.1, 0.004, 0.15], [-0.1 + i * 0.1, 0.325, 0.2], [0, i * 0.4, 0]);
  });
  s.box(IRON, [0.05, 1.05, 0.05], [8.1, 0, -1.7]);
  s.box(BLACK, [0.9, 0.36, 0.05], [8.1, 1.05, -1.7]);
  s.pic([8.1, 1.23, -1.672], [0.86, 0.32], 0, paper('IMPOUND', 0xffb04a, undefined, 0x1a1b22), 200);

  // The gatehouse and its arm: everyone who works here has driven through it.
  s.put([-6.2, 0, 4.3], 0, () => {
    s.box(0xb9b6aa, [1.5, 0.12, 1.5], [0, 0, 0]);
    s.box(TEAL, [1.1, 0.9, 1.1], [0, 0.12, 0]);
    for (const x of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) s.box(TEAL, [0.1, 1.05, 0.1], [x, 1.0, z]);
    s.box(0x2a2c34, [0.96, 0.02, 0.96], [0, 1.02, 0]);
    s.box(WHITE, [1.45, 0.12, 1.45], [0, 2.05, 0]);
    s.box(GOLD, [1.46, 0.05, 1.46], [0, 2.02, 0]);
    crt(s, [-0.2, 1.04, -0.2], 0, (c, w, h) => {
      fill(c, w, h, 0x2a2a30);
      for (let i = 0; i < 160; i++) {
        c.fillStyle = i % 2 ? '#9a9aa4' : '#5a5a64';
        c.fillRect(wob(i, 1) * w, wob(i, 2) * h, w * 0.08, 2);
      }
    }, 0.7); // prettier-ignore
    mug(s, [0.3, 1.04, 0.2], PINK);
    stack(s, [0.25, 1.04, -0.25], 3, 2);
    s.pic([0, 0.58, 0.556], [0.96, 0.3], 0, paper('BACK SOON', 0xc23a2a, HAND), 200);
  });
  s.box(GOLD, [0.3, 1.0, 0.3], [-4.95, 0, 4.3]);
  for (let i = 0; i < 4; i++) s.box(i % 2 ? WHITE : 0xc9402f, [0.42, 0.11, 0.06], [-4.6 + i * 0.41, 0.86 + i * 0.06, 4.3], [0, 0, 0.145]); // prettier-ignore
  for (let i = 0; i < 6; i++) s.box(i % 2 ? 0xc9402f : WHITE, [0.42, 0.06, 0.11], [-2.5 + i * 0.4, 0.02, 3.6 + i * 0.11], [0, -0.27, 0]); // prettier-ignore
  s.box(0xc9402f, [0.3, 0.09, 0.02], [-2.9, 0.86, 4.3], [0, 0, 1.2]);

  // Lamps, and the flag at a height nobody can explain.
  for (const x of [-1.7, 6.1]) {
    s.box(IRON, [0.13, 4.7, 0.13], [x, 0, -5.4]);
    s.box(IRON, [0.13, 0.09, 1.3], [x, 4.65, -4.85]);
    s.glow(0xfff1c8, 1.3, new THREE.BoxGeometry(0.24, 0.05, 0.6), [x, 4.62, -4.55]);
  }
  s.tube(STEEL, [0.045, 0.06, 6.4], [2.4, 0, 4.9]);
  s.ball(GOLD, 0.1, [2.4, 6.45, 4.9]);
  s.tube(0xb9b6aa, [0.35, 0.4, 0.14], [2.4, 0, 4.9], undefined, 14);
  for (let i = 0; i < 6; i++) {
    const y = 4.3 + Math.sin(i * 0.9) * 0.03;
    const z = 4.9 + Math.sin(i * 1.1) * 0.03 + i * 0.05;
    s.box(0x2c5aa0, [0.25, 0.9, 0.06], [2.57 + i * 0.23, y, z]);
    s.box(WHITE, [0.25, 0.2, 0.07], [2.57 + i * 0.23, y + 0.35, z]);
  }
  // Where the meetings are held.
  s.put([7.4, 0.02, 2.6], 0.25, () => {
    s.box(OAK, [1.9, 0.06, 0.8], [0, 0.72, 0]);
    for (const e of [-1, 1]) {
      s.box(0x8a5a34, [1.9, 0.05, 0.28], [0, 0.42, e * 0.72]);
      s.rod(DARK, 0.04, [e * 0.7, 0, -0.75], [e * 0.7, 0.74, 0.25]);
      s.rod(DARK, 0.04, [e * 0.7, 0, 0.75], [e * 0.7, 0.74, -0.25]);
    }
    donuts(s, [-0.5, 0.78, 0.05], 0.3, 2);
    for (let i = 0; i < 4; i++)
      mug(s, [0.05 + i * 0.2, 0.78, (i % 2) * 0.24 - 0.12], [TEAL, PINK, GOLD, WHITE][i]!);
    s.rod(WHITE, 0.025, [0.1, 0.1, 0], [0.1, 2.35, 0], 6);
    for (let i = 0; i < 8; i++) {
      const cone = new THREE.ConeGeometry(1.35, 0.45, 2, 1, true, (i * Math.PI) / 4, Math.PI / 4);
      s.add(i % 2 ? WHITE : PINK, cone, [0.1, 2.25, 0]);
      s.add(i % 2 ? 0xc8c4ba : 0xa84070, new THREE.ConeGeometry(1.33, 0.42, 2, 1, true, (i * Math.PI) / 4, Math.PI / 4).scale(-1, 1, 1), [0.1, 2.22, 0]); // prettier-ignore
    }
  });
  // The bin: what the shredder could not get through.
  s.put([-8.4, 0, -4.8], 0, () => {
    s.box(0x2f6a4a, [1.7, 1.0, 1.0], [0, 0.1, 0]);
    s.box(0x255a3c, [1.76, 0.08, 1.06], [0, 1.06, 0]);
    s.box(0x1f4a32, [0.86, 0.05, 1.06], [-0.44, 1.24, -0.28], [-0.75, 0, 0]);
    for (let i = 0; i < 30; i++) s.box(i % 5 ? WHITE : 0xf2d58a, [0.3, 0.012, 0.03], [-0.42 + (wob(i, 1) - 0.5) * 0.8, 1.14 + 0.16 * wob(i, 2), 0.1 + (wob(i, 3) - 0.3) * 0.7], [wob(i, 4) - 0.5, i, wob(i, 5) - 0.5]); // prettier-ignore
    s.pic([0, 0.6, 0.506], [1.1, 0.34], 0, (c, w, h) => {
      fill(c, w, h, 0x2f6a4a);
      words(c, 'ARCHIVE', [0, 0, w, h], '#ffffff', PLAIN);
    }, 160); // prettier-ignore
  });
  return s.build('stationLot');
}

export const STATION_PIECES: Record<string, () => THREE.Group> = {
  stationWest,
  stationLobby,
  stationEast,
  stationFront,
  stationLot,
};
