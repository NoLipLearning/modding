import * as THREE from 'three';
import { fill, H, HAND, PLAIN, paper, Station, wob, words, css, type Draw } from './stationKit';
import { balls, BEIGE, BLACK, carpet, crt, DARK, donut, donuts, genre, GOLD, IRON, keyboard, lamp, marker, mug, NAVY, note, OAK, paintRooms, PINK, plant, stack, STEEL, tapes, TEAL, WHITE, chair, terminal } from './stationParts'; // prettier-ignore

/** The ready room, where every shift starts, and the public side with the front desk. */

/** Who is on, who is out, and the one who has not moved his peg. */
const board: Draw = (x, w, h) => {
  fill(x, w, h, 0xf7f6f0);
  words(x, 'ON SHIFT', [w * 0.05, h * 0.03, w * 0.9, h * 0.16], css(NAVY));
  const rows: [string, string, string][] = [
    ['12', 'YOU', '#1f7a3a'],
    ['14', 'LUNCH', '#c23a2a'],
    ['K9', 'OUT BACK', '#1f5aa0'],
    ['CHIEF', '—', '#22242c'],
  ];
  rows.forEach(([who, what, ink], i) => {
    const y = h * (0.23 + i * 0.19);
    x.fillStyle = '#c9c7bd';
    x.fillRect(w * 0.05, y, w * 0.9, 3);
    words(x, who, [w * 0.06, y + 4, w * 0.36, h * 0.17], css(NAVY), PLAIN);
    words(x, what, [w * 0.46, y + 4, w * 0.48, h * 0.17], ink, HAND);
  });
};
/** The film that has been on this telly since the shop shut. */
const paused: Draw = (x, w, h) => {
  fill(x, w, h, 0x1c3f8c);
  x.fillStyle = '#e8c65a';
  x.beginPath();
  x.arc(w * 0.68, h * 0.42, h * 0.17, 0, 7);
  x.fill();
  x.fillStyle = '#0d1a3c';
  x.fillRect(0, h * 0.68, w, h * 0.32);
  x.fillStyle = 'rgba(255,255,255,.35)';
  x.fillRect(0, h * 0.52, w, h * 0.04);
  words(x, 'PAUSE', [w * 0.05, h * 0.05, w * 0.42, h * 0.2], '#ffffff', PLAIN);
};
/** A film poster nobody took down: a shape and a title. */
const poster =
  (
    title: string,
    back: number,
    ink: string,
    art: (x: CanvasRenderingContext2D, w: number, h: number) => void,
  ): Draw =>
  // prettier-ignore
  (x, w, h) => {
    fill(x, w, h, back);
    art(x, w, h);
    words(x, title, [w * 0.06, h * 0.72, w * 0.88, h * 0.22], ink);
  };
const disc = (x: CanvasRenderingContext2D, color: string, u: number, v: number, r: number) => {
  x.fillStyle = color;
  x.beginPath();
  x.arc(u, v, r, 0, 7);
  x.fill();
};

function lockers(s: Station): void {
  const names = ['12', '14', 'K9', '9', '7', '3', 'CHIEF', 'LOST'];
  s.put([-0.32, 0, 5], -H, () => {
    names.forEach((name, i) => {
      const x = -2.1 + i * 0.6;
      const open = i === 1;
      if (open) {
        // Lunch is kept here in bulk.
        s.box(0x2a3440, [0.58, 1.95, 0.04], [x, 0, -0.23]);
        for (const e of [-1, 1]) s.box(0x4f8a9a, [0.02, 1.95, 0.48], [x + e * 0.28, 0, 0]);
        s.box(0x4f8a9a, [0.58, 0.03, 0.48], [x, 1.92, 0]);
        for (const y of [0.05, 0.62, 1.2]) s.box(0x6a9aa6, [0.54, 0.02, 0.44], [x, y, 0]);
        for (let k = 0; k < 5; k++) s.box(0xf09ac0, [0.44, 0.09, 0.32], [x + (wob(k, 1) - 0.5) * 0.05, 0.64 + k * 0.095, 0]); // prettier-ignore
        for (let k = 0; k < 5; k++) s.box(0xf09ac0, [0.44, 0.09, 0.32], [x, 0.07 + k * 0.095, 0]);
        s.tube(0xf2f0e6, [0.05, 0.04, 0.2], [x - 0.12, 1.22, 0.05]);
        s.box(0x4f8a9a, [0.56, 1.9, 0.025], [x - 0.5, 0.02, 0.36], [0, -0.75, 0]);
        return;
      }
      s.box(i % 2 ? 0x4f8a9a : 0x5796a6, [0.585, 1.95, 0.48], [x, 0, 0]);
      for (let k = 0; k < 3; k++) s.box(0x2a4650, [0.3, 0.018, 0.01], [x, 1.62 + k * 0.05, 0.241]);
      s.box(BLACK, [0.03, 0.12, 0.03], [x + 0.2, 0.95, 0.25]);
      s.pic([x, 1.45, 0.245], [0.3, 0.13], 0, paper(name, 0x1b1d24, PLAIN), 200);
    });
    // The Chief's: cobwebs of tape and one padlock too many. Lost property: a sleeve that wants out.
    for (let k = 0; k < 3; k++) s.box(GOLD, [0.07, 0.09, 0.05], [1.62, 0.8 + k * 0.13, 0.26]);
    s.box(0xc03a5a, [0.12, 0.5, 0.03], [2.24, 0.55, 0.26], [0, 0, 0.12]);
    s.box(0x3a6a4a, [0.1, 0.28, 0.03], [1.98, 1.1, 0.26], [0, 0, -0.1]);
    // On top: hats, a cone, a trophy for taking part, a tuba.
    s.tube(0xf08030, [0.02, 0.12, 0.36], [-2.1, 1.95, 0]);
    s.box(0xf08030, [0.3, 0.02, 0.3], [-2.1, 1.95, 0]);
    s.box(0xb08a5a, [0.5, 0.32, 0.4], [-0.9, 1.95, 0]);
    s.pic([-0.9, 2.11, 0.205], [0.4, 0.2], 0, paper('XMAS', 0x8e2f2f, HAND, 0xb08a5a), 200);
    s.tube(GOLD, [0.09, 0.03, 0.17], [0.3, 2.08, 0]);
    s.box(DARK, [0.14, 0.12, 0.14], [0.3, 1.96, 0]);
    s.tube(GOLD, [0.26, 0.06, 0.4], [1.3, 1.98, 0], [0.3, 0, 0.5], 14);
  });
  // The bench in front, a boot, and the other boot.
  s.box(OAK, [0.32, 0.05, 2.9], [-1.39, 0.4, 4.95]);
  for (const z of [3.8, 6.1]) s.box(IRON, [0.24, 0.4, 0.06], [-1.39, 0, z]);
  const boot = (x: number, y: number, z: number, ry: number) =>
    s.put([x, y, z], ry, () => {
      s.box(BLACK, [0.1, 0.09, 0.27], [0, 0, 0.03]);
      s.box(BLACK, [0.1, 0.2, 0.12], [0, 0.06, -0.05]);
    });
  boot(-1.4, 0.45, 4.1, 1.2);
  boot(-1.05, 0, 5.8, 2.6);
  s.box(0x5f7fa0, [0.24, 0.05, 0.3], [-1.4, 0.45, 5.6], [0, 0.4, 0]);
}

/** Radios, tasers and what should hang on the outlines. */
function gear(s: Station): void {
  s.put([-2.33, 0, 8.18], Math.PI, () => {
    s.box(0x66727e, [3.1, 0.9, 0.46], [0, 0, 0]);
    s.box(OAK, [3.16, 0.05, 0.52], [0, 0.9, 0]);
    for (let i = 0; i < 4; i++) {
      s.box(0x7d8a96, [0.7, 0.36, 0.015], [-1.14 + i * 0.76, 0.48, 0.235]);
      s.box(BLACK, [0.22, 0.025, 0.02], [-1.14 + i * 0.76, 0.66, 0.25]);
      s.box(0x7d8a96, [0.7, 0.36, 0.015], [-1.14 + i * 0.76, 0.07, 0.235]);
    }
    s.box(0xb99360, [2.9, 1.15, 0.03], [0, 1.15, -0.22]);
    // Eight outlines, three things.
    const shape = (x: number, y: number, what: number, there: boolean) => {
      const [hex, d] = there ? [BLACK, 0.06] : [WHITE, 0.006];
      const z = -0.2 + d / 2;
      if (what === 0) {
        s.box(hex, [0.26, 0.08, d], [x, y, z]);
        s.box(hex, [0.08, 0.15, d], [x + 0.08, y - 0.13, z]);
      } else if (what === 1) {
        s.box(hex, [0.12, 0.24, d], [x, y - 0.13, z]);
        s.box(hex, [0.025, 0.14, d], [x - 0.03, y + 0.11, z]);
      } else s.box(hex, [0.05, 0.42, d], [x, y - 0.2, z]);
    };
    [0, 0, 0, 1, 1, 1, 2, 2].forEach((what, i) => shape(-1.26 + i * 0.36, 1.95, what, i === 3 || i === 6)); // prettier-ignore
    s.box(GOLD, [0.26, 0.08, 0.06], [-0.9, 1.45, -0.17]);
    s.box(GOLD, [0.08, 0.15, 0.06], [-0.82, 1.32, -0.17]);
    note(s, [0.05, 1.45, -0.198], [0.7, 0.24], 0, 'BORROWED', 0xc23a2a, true);
    s.box(0xe05a3a, [0.3, 0.13, 0.08], [0.95, 1.4, -0.16]);
    s.box(0xe05a3a, [0.08, 0.16, 0.08], [1.03, 1.27, -0.16]);
    s.tube(0x4ab0e0, [0.06, 0.06, 0.12], [0.88, 1.52, -0.16]);
    // Six chargers, one radio; and a rack of clipboards.
    s.box(BLACK, [1.0, 0.09, 0.24], [-0.85, 0.95, 0]);
    for (let i = 0; i < 6; i++) s.glow(i === 4 ? 0x40ff70 : 0xff4030, 1.2, new THREE.BoxGeometry(0.03, 0.02, 0.01), [-1.27 + i * 0.165, 0.99, 0.125]); // prettier-ignore
    s.box(0x2a2e38, [0.09, 0.2, 0.06], [-0.61, 1.0, 0]);
    s.rod(BLACK, 0.01, [-0.64, 1.2, 0], [-0.64, 1.36, 0]);
    stack(s, [0.25, 0.95, 0.02], 4, 3);
    s.ball(NAVY, 0.14, [0.85, 0.98, 0], [1, 0.75, 1]);
    s.box(BLACK, [0.22, 0.015, 0.13], [0.85, 0.96, 0.16]);
    s.box(0xd9b46a, [0.26, 0.06, 0.12], [1.3, 0.95, 0.05], [0, 0.4, 0]);
  });
}

function breakCorner(s: Station): void {
  // Couch: taped, slept on, still warm.
  s.put([-7.49, 0, 1.55], H, () => {
    s.box(0x7a5236, [2.1, 0.3, 0.88], [0, 0.06, 0]);
    s.box(0x8a5f40, [2.1, 0.5, 0.24], [0, 0.34, -0.33], [-0.12, 0, 0]);
    for (const e of [-1, 1]) {
      s.box(0x8a5f40, [0.22, 0.54, 0.88], [e * 0.95, 0.06, 0]);
      s.box(0x9a6c4a, [0.82, 0.15, 0.62], [e * 0.42, 0.35, 0.1]);
    }
    s.box(0xb9bdc4, [0.1, 0.155, 0.63], [0.5, 0.352, 0.1], [0, 0.5, 0]);
    s.box(0xb9bdc4, [0.5, 0.156, 0.08], [0.45, 0.353, 0.2]);
    s.box(0x4a6aa8, [0.8, 0.05, 0.7], [-0.45, 0.5, 0.12], [0.03, 0.15, 0.04]);
    s.box(WHITE, [0.4, 0.12, 0.3], [-0.68, 0.53, -0.02], [0, 0.3, 0.2]);
  });
  s.hang([-7.905, 1.95, 2.6], [1.5, 1.05], H, board, STEEL, 300);
  s.box(BLACK, [0.05, 0.03, 0.14], [-7.88, 1.37, 2.9]);
  // Telly on a cart, turned to the couch.
  s.put([-4.7, 0, 1.35], -H, () => {
    for (const x of [-0.36, 0.36])
      for (const z of [-0.24, 0.24]) s.box(BLACK, [0.035, 0.82, 0.035], [x, 0.04, z]);
    for (const y of [0.16, 0.8]) s.box(IRON, [0.8, 0.03, 0.56], [0, y, 0]);
    s.box(BLACK, [0.5, 0.1, 0.34], [0, 0.19, 0]);
    s.glow(0x40e0a0, 1.2, new THREE.BoxGeometry(0.12, 0.03, 0.01), [0.12, 0.24, 0.175]);
    tapes(s, [-0.02, 0.3, 0], 0.5, 5);
    crt(s, [0, 0.83, -0.02], 0, paused, 1.35);
    s.rod(STEEL, 0.006, [0.05, 1.44, -0.1], [0.3, 1.85, -0.14], 4);
    s.rod(STEEL, 0.006, [-0.05, 1.44, -0.1], [-0.3, 1.8, -0.14], 4);
  });
  // Coffee.
  s.put([-2.65, 0, 0.37], 0, () => {
    s.box(TEAL, [2.7, 0.88, 0.58], [0, 0, 0]);
    s.box(0xe0d8c4, [2.76, 0.05, 0.64], [0, 0.88, 0]);
    for (let i = 0; i < 4; i++) {
      s.box(0x3a939a, [0.6, 0.68, 0.015], [-1.0 + i * 0.67, 0.1, 0.295]);
      s.box(STEEL, [0.03, 0.14, 0.02], [-0.78 + i * 0.67, 0.55, 0.31]);
    }
    s.box(IRON, [0.32, 0.36, 0.26], [-1.05, 0.93, -0.04]);
    s.box(BLACK, [0.26, 0.17, 0.05], [-1.05, 1.0, 0.1]);
    s.tube(0x1c0f08, [0.08, 0.09, 0.15], [-1.05, 0.95, 0.12]);
    s.glow(0xff3020, 1.3, new THREE.BoxGeometry(0.03, 0.03, 0.01), [-0.94, 1.24, 0.1]);
    note(s, [-1.05, 1.42, -0.27], [0.36, 0.16], 0, 'SINCE 2009', 0x22242c, true);
    [0xe05a92, 0x3f7a52, GOLD, 0x2f5f8e].forEach((hex, i) =>
      mug(s, [-0.68 + i * 0.13, 0.93, 0.12 - (i % 2) * 0.12], hex),
    );
    donuts(s, [0.12, 0.93, 0.02], 0.15, 1);
    s.box(0xc9ccd2, [0.5, 0.28, 0.34], [0.68, 0.93, -0.06]);
    s.box(BLACK, [0.32, 0.2, 0.01], [0.62, 0.97, 0.115]);
    s.box(0xa8c860, [0.1, 0.05, 0.02], [0.6, 1.0, 0.118]);
    s.box(WHITE, [0.05, 0.06, 0.012], [0.87, 1.1, 0.116]);
    s.pic([0.62, 1.32, 0.02], [0.44, 0.17], 0, paper('NOT FOR\nEVIDENCE', 0xc23a2a), 300);
    s.tube(0x8a5a34, [0.09, 0.08, 0.2], [1.1, 0.93, 0]);
    s.box(OAK, [1.4, 0.03, 0.22], [0.55, 1.72, -0.18]);
    tapes(s, [0.55, 1.75, -0.2], 1.3, 11, 0.7);
  });
  // Fridge: whose lunch it is has been settled before.
  s.put([-0.775, 0, 0.39], 0, () => {
    s.box(0xe8e2d0, [0.74, 1.78, 0.6], [0, 0.02, 0]);
    s.box(0xf4f0e2, [0.72, 0.56, 0.04], [0, 1.22, 0.31]);
    s.box(0xf4f0e2, [0.72, 1.14, 0.04], [0, 0.05, 0.31]);
    s.box(STEEL, [0.03, 0.3, 0.04], [-0.3, 1.3, 0.35]);
    s.box(STEEL, [0.03, 0.4, 0.04], [-0.3, 0.7, 0.35]);
    s.pic([0.08, 0.72, 0.335], [0.46, 0.14], 0, (x, w, h) => {
      fill(x, w, h, 0xf2c21a);
      words(x, 'EXHIBIT  EXHIBIT', [0, 0, w, h], '#15161a', PLAIN);
    });
    note(s, [0.1, 1.5, 0.335], [0.34, 0.24], 0, 'WHO ATE\nEXHIBIT C', 0x1f5aa0, true);
    s.tube(0xb8653a, [0.1, 0.07, 0.12], [0.18, 1.8, 0]);
    s.box(0xc98a5a, [0.4, 0.2, 0.3], [-0.095, 1.8, 0]);
  });
}

export function stationWest(): THREE.Group {
  const s = new Station();
  paintRooms(s, ['ready']);
  s.own(carpet([[-8, 0, 0, 8.5]]));
  lamp(s, -5.6, 1.9);
  lamp(s, -5.6, 4.5);
  lamp(s, -5.6, 7.1, true, true);
  lamp(s, -2.4, 1.9);
  lamp(s, -2.4, 4.5);
  lamp(s, -2.4, 7.1);
  breakCorner(s);
  lockers(s);
  gear(s);
  // The way out: the shop's gates, still beeping at nobody, and the board for the films with explosions.
  for (const z of [3.63, 5.37]) {
    s.box(BEIGE, [0.46, 0.06, 0.13], [-7.37, 0, z]);
    s.box(BEIGE, [0.05, 1.4, 0.07], [-7.57, 0.05, z]);
    s.box(BEIGE, [0.05, 1.4, 0.07], [-7.17, 0.05, z]);
    s.box(BEIGE, [0.45, 0.06, 0.08], [-7.37, 1.4, z]);
    for (const y of [0.4, 0.8, 1.15]) s.box(0xb0a890, [0.36, 0.04, 0.04], [-7.37, y, z]);
  }
  genre(s, 'ACTION', [-7.35, 2.86, 4.5], H, 'CARS', 1.9);
  s.pic([-6.6, 0.016, 4.5], [0.9, 1.5], H, (x, w, h) => {
    fill(x, w, h, 0x2a2c34);
    words(x, 'BE KIND\nREWIND', [w * 0.06, h * 0.1, w * 0.88, h * 0.8], '#8f8a78');
  }, 160, -H); // prettier-ignore
  genre(s, 'HORROR', [-2.65, 2.86, 1.15], 0, 'COFFEE', 1.8);
  genre(s, 'LATE FEES', [-2.33, 2.86, 7.35], Math.PI, 'GUNS', 1.9);
  // The front window looks straight at the donut shop. So does the department's best telescope.
  s.put([-5.62, 0, 7.78], -0.18, () => {
    for (let i = 0; i < 3; i++) s.rod(DARK, 0.02, [0, 1.1, 0], [Math.sin(i * 2.09) * 0.24, 0, Math.cos(i * 2.09) * 0.24]); // prettier-ignore
    s.rod(GOLD, 0.055, [0, 1.1, -0.3], [0, 1.32, 0.42], 10);
    s.rod(BLACK, 0.035, [0, 1.07, -0.4], [0, 1.1, -0.3], 8);
  });
  s.hang([-4.18, 1.62, 8.405], [0.42, 0.62], Math.PI, paper('6:02 GLAZED\n6:14 GLAZED\n6:31 JAM\n6:40 GLAZED\n7:05 SHUT?!\n7:06 OPEN', 0x22242c, HAND), OAK, 340); // prettier-ignore
  // Posters left by the shop, and a film star with a new head.
  const dark = poster('BAD COP II', 0xc23a2a, '#ffe9b0', (x, w, h) => {
    disc(x, '#f2a03a', w * 0.5, h * 0.36, w * 0.36);
    x.fillStyle = '#1b1d24';
    x.fillRect(w * 0.3, h * 0.28, w * 0.4, h * 0.42);
    disc(x, '#1b1d24', w * 0.5, h * 0.24, w * 0.13);
  });
  s.hang([-7.26, 1.6, 8.405], [0.62, 0.92], Math.PI, dark, BLACK, 200);
  s.hang([-0.095, 1.65, 7.9], [0.62, 0.92], -H, poster('CLOCK OFF', 0x1c3f6c, '#ffffff', (x, w, h) => {
    disc(x, '#f0ead8', w * 0.5, h * 0.38, w * 0.33);
    x.fillStyle = '#c23a2a';
    x.fillRect(w * 0.48, h * 0.18, w * 0.05, h * 0.21);
    x.fillRect(w * 0.48, h * 0.37, w * 0.24, h * 0.03);
  }), BLACK, 200); // prettier-ignore
  s.hang(
    [-0.095, 1.55, 0.5],
    [0.5, 0.66],
    -H,
    paper('EMPLOYEE\nOF THE\nMONTH\n\n(VACANT)', 0x27304a),
    GOLD,
    220,
  );
  balls(s, -5.2, 2.3, 4, 0.6, 2);
  marker(s, [-6.7, 0, 2.95], 4, 0.6);
  donut(s, [-6.72, 0.03, 2.78], PINK);
  plant(s, [-7.55, 0, 7.9], false);
  return s.build('stationWest');
}

export function stationLobby(): THREE.Group {
  const s = new Station();
  paintRooms(s, ['lobby', 'desk']);
  s.own(carpet([[0, 10, 0, 3.2]]));
  for (const x of [1.8, 5, 8.2]) lamp(s, x, 5.8);
  lamp(s, 2.6, 1.5);
  lamp(s, 6.6, 1.5);
  // The floor: big black and white squares, worn where the queue stands.
  for (let i = 0; i < 12; i++)
    for (let k = i % 2; k < 6; k += 2)
      s.add(0x4a5866, new THREE.PlaneGeometry(0.81, 0.85), [0.1 + 0.408 + i * 0.8166, 0.011, 3.3 + 0.425 + k * 0.85], [-H, 0, 0]); // prettier-ignore
  // Four seats out of a cinema, one up, one taken by a cactus.
  s.put([0.55, 0, 6.2], H, () => {
    for (let i = 0; i < 5; i++) {
      const x = -1.6 + i * 0.8;
      s.box(BLACK, [0.07, 0.62, 0.6], [x + (i === 4 ? 0.4 : -0.4), 0, 0]);
      const up = i === 3;
      s.box(
        0xb0303a,
        [0.68, 0.12, 0.5],
        up ? [x, 0.36, -0.1] : [x, 0.36, 0.08],
        up ? [-1.25, 0, 0] : undefined,
      );
      s.box(0xc23a44, [0.68, 0.56, 0.12], [x, 0.4, -0.32], [-0.12, 0, 0]);
    }
    plant(s, [1.6, 0.48, 0.05], true, 2);
    note(s, [0.8, 0.72, -0.235], [0.42, 0.18], 0, 'WET', 0xc23a2a, true);
  });
  // The table, with something to read from when the shop was open.
  s.box(OAK, [1.4, 0.05, 0.8], [1.7, 0.7, 6.2]);
  for (const x of [1.1, 2.3]) for (const z of [5.9, 6.5]) s.box(DARK, [0.06, 0.7, 0.06], [x, 0, z]);
  s.box(0x2f5f8e, [0.22, 0.012, 0.3], [1.2, 0.75, 6.42], [0, 0.3, 0]);
  s.box(0xc23a44, [0.22, 0.012, 0.3], [1.28, 0.762, 6.38], [0, -0.2, 0]);
  // Snacks: one row left, and it is stuck.
  s.put([9.6, 0, 4.3], -H, () => {
    s.box(0xb8322a, [0.8, 1.85, 0.64], [0, 0, 0]);
    s.box(BLACK, [0.52, 1.2, 0.01], [-0.09, 0.5, 0.322]);
    for (let r = 0; r < 4; r++) {
      s.box(STEEL, [0.5, 0.015, 0.02], [-0.09, 0.6 + r * 0.28, 0.33]);
      for (let c = 0; c < 4; c++)
        if (r === 1 || wob(r * 4 + c, 4) > 0.72)
          s.box([GOLD, 0x3f9a4a, PINK, 0x4ab0e0][c]!, [0.09, 0.16, 0.02], [-0.27 + c * 0.12, 0.62 + r * 0.28, 0.335], [0, 0, r === 1 && c === 2 ? 0.5 : 0]); // prettier-ignore
    }
    s.box(IRON, [0.12, 0.3, 0.02], [0.29, 1.1, 0.325]);
    s.glow(0x60e0ff, 1.1, new THREE.BoxGeometry(0.1, 0.05, 0.01), [0.29, 1.5, 0.327]);
    s.box(BLACK, [0.5, 0.18, 0.02], [-0.09, 0.2, 0.325]);
    note(s, [0.02, 1.72, 0.326], [0.6, 0.17], 0, 'ATE MY BADGE', 0x22242c, true);
  });
  // Staff picks: the shop's rack, the department's faces.
  s.put([9.78, 0, 6.3], -H, () => {
    s.box(0x2b2f7a, [1.8, 1.7, 0.1], [0, 0, -0.08]);
    s.pic([0, 1.55, -0.026], [1.7, 0.24], 0, (x, w, h) => {
      fill(x, w, h, 0x2b2f7a);
      words(x, 'STAFF PICKS', [0, h * 0.06, w, h * 0.9], '#ffd23a');
    }); // prettier-ignore
    const SKIN = ['#e0ac7c', '#8a5a3a', '#f0c8a0', '#b87a4a'];
    for (let r = 0; r < 2; r++) {
      s.box(GOLD, [1.76, 0.03, 0.14], [0, 0.18 + r * 0.66, 0.02]);
      for (let c = 0; c < 4; c++)
        s.pic([-0.66 + c * 0.44, 0.5 + r * 0.66, 0.0], [0.38, 0.54], 0, (x, w, h) => {
          fill(x, w, h, 0xf1e4c4);
          const i = r * 4 + c;
          words(x, i === 5 ? 'FOUND' : 'WANTED', [w * 0.06, h * 0.03, w * 0.88, h * 0.17], '#5a2a1a');
          disc(x, SKIN[i % 4]!, w / 2, h * 0.47, w * 0.23);
          x.fillStyle = ['#3a2416', '#1b1d24', '#c98a2a', '#8a8a90'][(i * 3) % 4]!;
          x.fillRect(w * 0.26, h * 0.25, w * 0.48, h * (i % 3 ? 0.1 : 0.16));
          x.fillStyle = '#15161a';
          x.fillRect(w * 0.38, h * 0.45, w * 0.06, h * 0.035);
          x.fillRect(w * 0.56, h * 0.45, w * 0.06, h * 0.035);
          x.fillRect(w * 0.42, h * 0.56, w * 0.16, h * 0.02);
          words(x, ['★★★★★', '★★', '★★★★', '★'][i % 4]!, [w * 0.05, h * 0.76, w * 0.9, h * 0.18], '#c98a1a');
        }, 230); // prettier-ignore
    }
  });
  // Take a number. They have got as far as 3.
  s.put([3.92, 0, 8.26], Math.PI, () => {
    s.tube(IRON, [0.03, 0.03, 0.95], [0, 0, 0]);
    s.tube(IRON, [0.17, 0.19, 0.04], [0, 0, 0], undefined, 14);
    s.box(0xc23a2a, [0.26, 0.3, 0.2], [0, 0.95, 0]);
    s.tube(0xc23a2a, [0.13, 0.13, 0.2], [0, 1.15, 0], [H, 0, 0], 14);
    s.box(WHITE, [0.07, 0.12, 0.01], [0, 0.88, 0.11], [0.3, 0, 0]);
    s.pic([0, 1.13, 0.102], [0.22, 0.2], 0, paper('TAKE\nA NO.', 0xf6f3ea, undefined, 0xc23a2a), 260);
    for (let i = 0; i < 7; i++)
      s.box(WHITE, [0.06, 0.004, 0.09], [Math.sin(i * 2.4) * (0.25 + i * 0.06), 0.014, 0.3 + Math.cos(i * 2.4) * 0.3], [0, i, 0]); // prettier-ignore
  });
  // Complaints are taken in at the top and seen to at once.
  s.put([6.29, 0, 8.23], Math.PI, () => {
    s.box(0x4a5560, [0.52, 0.62, 0.4], [0, 0, 0]);
    s.box(0xd9e2e8, [0.44, 0.44, 0.01], [0, 0.08, 0.202]);
    for (let i = 0; i < 26; i++) s.box(i % 5 ? WHITE : 0xf2d58a, [0.018, 0.2 + 0.2 * wob(i), 0.012], [-0.2 + (i % 13) * 0.033, 0.09, 0.21], [0, 0, (wob(i, 2) - 0.5) * 0.9]); // prettier-ignore
    s.box(BLACK, [0.54, 0.14, 0.42], [0, 0.62, 0]);
    s.box(OAK, [0.46, 0.34, 0.34], [0, 0.76, 0]);
    s.box(BLACK, [0.3, 0.02, 0.05], [0, 1.09, 0.03]);
    s.pic([0, 0.94, 0.172], [0.42, 0.2], 0, paper('COMPLAINTS', 0xf6f3ea, undefined, 0x5e3b22), 300);
    s.box(WHITE, [0.2, 0.2, 0.006], [0, 1.05, 0.03], [0.1, 0, 0]);
    s.glow(0x50ff70, 1.3, new THREE.BoxGeometry(0.03, 0.03, 0.01), [0.2, 0.69, 0.212]);
  });
  genre(s, 'COMEDY', [6.29, 2.86, 7.75], Math.PI, undefined, 1.5);
  genre(s, 'DRAMA', [3.2, 2.86, 3.6], 0, 'FRONT DESK', 1.9);
  // Now serving.
  s.put([5.9, 2.72, 3.31], 0, () => {
    s.box(BLACK, [1.2, 0.36, 0.08], [0, -0.18, 0]);
    s.pic([0, 0, 0.043], [1.14, 0.32], 0, (x, w, h) => {
      fill(x, w, h, 0x120606);
      words(x, 'NOW SERVING', [w * 0.04, h * 0.12, w * 0.6, h * 0.76], '#ff5a3a');
      words(x, '3', [w * 0.68, 0, w * 0.28, h * 1.02], '#ffb03a');
    }, 260); // prettier-ignore
  });
  s.pic([8.75, 2.5, 3.268], [0.76, 0.2], 0, paper('STAFF', 0xf6f3ea, undefined, 0x2375a2));
  note(s, [0.068, 1.85, 5.2], [0.62, 0.8], H, 'IF YOU SEE\nSOMETHING\n\nTAKE A\nNUMBER', NAVY);
  s.hang([0.095, 1.75, 7.3], [0.62, 0.92], H, poster('EVIDENCE\nOF LOVE', 0xe58aa8, '#ffffff', (x, w, h) => {
    disc(x, '#c23a44', w * 0.38, h * 0.32, w * 0.2);
    disc(x, '#c23a44', w * 0.62, h * 0.32, w * 0.2);
    x.fillStyle = '#c23a44';
    x.beginPath();
    x.moveTo(w * 0.2, h * 0.38);
    x.lineTo(w * 0.8, h * 0.38);
    x.lineTo(w * 0.5, h * 0.66);
    x.fill();
  }), BLACK, 200); // prettier-ignore

  // ---- behind the glass
  s.put([4, 0, 2.6], 0, () => {
    s.box(TEAL, [7.2, 0.9, 0.5], [0, 0, 0]);
    s.box(GOLD, [7.21, 0.06, 0.51], [0, 0.62, 0]);
    s.box(OAK, [7.3, 0.05, 0.62], [0, 0.9, 0]);
    crt(s, [-2.4, 0.95, 0], Math.PI, terminal('PLATE?'));
    keyboard(s, [-2.4, 0.95, -0.22], Math.PI);
    crt(s, [0.7, 0.95, 0], Math.PI, terminal('SOLITAIRE', 3));
    keyboard(s, [0.7, 0.95, -0.22], Math.PI);
    s.tube(GOLD, [0.02, 0.06, 0.05], [-0.8, 0.95, 0.14], undefined, 12);
    note(s, [-0.45, 1.05, 0.2], [0.3, 0.16], 0, 'BROKEN', 0xc23a2a, true);
    s.box(DARK, [0.03, 0.1, 0.03], [-0.45, 0.95, 0.17]);
    stack(s, [2.3, 0.95, 0], 7, 6);
    stack(s, [2.75, 0.95, 0.02], 3, 9);
    donuts(s, [1.6, 0.95, 0], Math.PI, 5);
    mug(s, [-1.6, 0.95, -0.1], PINK);
    mug(s, [-1.45, 0.95, 0.1], TEAL);
  });
  chair(s, [2.8, 1.8], 0.2);
  // The shelves of the shop. What is on them is cases now, which is why some come with a sequel.
  s.put([4.8, 0, 0.2], 0, () => {
    s.box(0x2b2f7a, [7.6, 2.0, 0.03], [0, 0, -0.12]);
    for (let i = 0; i < 5; i++) s.box(0x3a40a0, [0.04, 2.0, 0.28], [-3.78 + i * 1.89, 0, 0]);
    for (let r = 0; r < 5; r++) {
      s.box(0x3a40a0, [7.6, 0.03, 0.28], [0, 0.08 + r * 0.46, 0]);
      if (r === 4) break;
      for (let c = 0; c < 4; c++) {
        const [x, i] = [-2.835 + c * 1.89, r * 4 + c];
        if (i % 5 === 3) {
          for (let k = 0; k < 3; k++) {
            s.box(0xc9a06a, [0.44, 0.28, 0.24], [x - 0.55 + k * 0.55, 0.11 + r * 0.46, 0]);
            s.box(WHITE, [0.2, 0.09, 0.01], [x - 0.55 + k * 0.55, 0.2 + r * 0.46, 0.122]);
          }
        } else tapes(s, [x, 0.11 + r * 0.46, 0.02], 1.78, i * 3, i % 4 === 1 ? 0.5 : 0.9);
      }
    }
  });
  for (const [x, t] of [[1.96, 'UNSOLVED'], [3.86, 'UNSOLVED'], [5.74, 'UNSOLVED'], [7.64, 'SOLVED']] as const) // prettier-ignore
    s.pic([x, 2.2, 0.125], [1.3, 0.2], 0, (c, w, h) => {
      fill(c, w, h, 0x2b2f7a);
      words(c, t, [0, 0, w, h], '#ffd23a');
    }); // prettier-ignore
  return s.build('stationLobby');
}
