import * as THREE from 'three';
import { css, fill, H, HAND, HEAVY, PLAIN, paper, Station, wob, words, type Draw } from './stationKit';
import { balls, BEIGE, BLACK, cabinet, carpet, chair, crt, DARK, desk, donut, donuts, genre, GOLD, IRON, keyboard, lamp, marker, mug, NAVY, note, OAK, paintRooms, stationWalls, PINK, plant, stack, STEEL, TEAL, terminal, WHITE } from './stationParts'; // prettier-ignore

/** The squad room with its four desks, the cell, the evidence and the office of a man nobody has seen. */

/** The one case with any work in it. */
const manhunt: Draw = (x, w, h) => {
  fill(x, w, h, 0xb98a55);
  for (let i = 0; i < 500; i++) {
    x.fillStyle = i % 2 ? 'rgba(90,55,25,.35)' : 'rgba(255,225,170,.3)';
    x.fillRect(wob(i, 1) * w, wob(i, 2) * h, 3, 3);
  }
  const card = (u: number, v: number, cw: number, ch: number, a: number, draw: Draw) => {
    x.save();
    x.translate(u * w, v * h);
    x.rotate(a);
    x.fillStyle = 'rgba(40,20,5,.35)';
    x.fillRect((-cw * w) / 2 + 4, (-ch * h) / 2 + 5, cw * w, ch * h);
    x.translate((-cw * w) / 2, (-ch * h) / 2);
    x.beginPath();
    x.rect(0, 0, cw * w, ch * h);
    x.clip();
    draw(x, cw * w, ch * h);
    x.restore();
  };
  // The lake, the links and four other places that are not here.
  card(0.24, 0.56, 0.4, 0.6, -0.02, (c, a, b) => {
    fill(c, a, b, 0xdfe8c8);
    c.fillStyle = '#8fc4de';
    c.fillRect(0, b * 0.62, a, b * 0.38);
    c.strokeStyle = '#ffffff';
    c.lineWidth = 7;
    for (let i = 0; i < 4; i++) {
      c.beginPath();
      c.moveTo(a * (0.1 + i * 0.25), 0);
      c.lineTo(a * (0.18 + i * 0.24), b * 0.62);
      c.moveTo(0, b * (0.12 + i * 0.15));
      c.lineTo(a, b * (0.09 + i * 0.16));
      c.stroke();
    }
    c.fillStyle = '#d02a20';
    for (const [u, v] of [
      [0.2, 0.75],
      [0.44, 0.84],
      [0.72, 0.72],
      [0.8, 0.22],
      [0.55, 0.9],
    ] as const) {
      // prettier-ignore
      c.beginPath();
      c.arc(u * a, v * b, 8, 0, 7);
      c.fill();
    }
  });
  const snap =
    (sky: string, ground: string, what: string): Draw =>
    (c, a, b) => {
      fill(c, a, b, 0xffffff);
      c.fillStyle = sky;
      c.fillRect(a * 0.07, b * 0.07, a * 0.86, b * 0.4);
      c.fillStyle = ground;
      c.fillRect(a * 0.07, b * 0.45, a * 0.86, b * 0.27);
      // From behind, from far away, or both: a hat and a pair of shoulders.
      c.fillStyle = '#27304a';
      c.fillRect(a * 0.42, b * 0.42, a * 0.16, b * 0.2);
      c.fillRect(a * 0.36, b * 0.3, a * 0.28, b * 0.05);
      c.fillStyle = '#d9a57c';
      c.fillRect(a * 0.44, b * 0.34, a * 0.12, b * 0.09);
      words(c, what, [a * 0.06, b * 0.75, a * 0.88, b * 0.2], '#22242c', HAND);
    };
  card(0.58, 0.44, 0.15, 0.3, 0.05, snap('#9fd8ff', '#4aa050', 'HOLE 9'));
  card(0.78, 0.4, 0.15, 0.3, -0.06, snap('#ffd9a0', '#3a8ac0', 'LAKE'));
  card(0.63, 0.8, 0.15, 0.3, -0.04, snap('#c8b8e8', '#e8c898', 'CRUISE?'));
  card(0.86, 0.78, 0.2, 0.28, 0.05, paper('LAST SEEN\nMARCH', 0xc23a2a, HAND));
  card(0.5, 0.11, 0.62, 0.16, 0.01, paper('WHERE IS THE CHIEF', 0x22242c, HEAVY));
  // String from everywhere to everywhere.
  x.strokeStyle = '#d02a20';
  x.lineWidth = 3.5;
  const pins = [[0.12, 0.64], [0.21, 0.7], [0.33, 0.62], [0.36, 0.33], [0.58, 0.31], [0.78, 0.27], [0.63, 0.67], [0.86, 0.66]] as const; // prettier-ignore
  for (const [a, b] of [
    [0, 6],
    [1, 5],
    [2, 5],
    [3, 4],
    [4, 5],
    [4, 6],
    [6, 7],
    [1, 6],
  ] as const) {
    x.beginPath();
    x.moveTo(pins[a]![0] * w, pins[a]![1] * h);
    x.lineTo(pins[b]![0] * w, pins[b]![1] * h);
    x.stroke();
  }
};
const cases: Draw = (x, w, h) => {
  fill(x, w, h, 0xf7f6f0);
  words(x, 'CASES', [w * 0.05, h * 0.04, w * 0.45, h * 0.18], css(NAVY));
  const col = (t: string, u: number, n: number, ink: string) => {
    words(x, t, [w * u, h * 0.26, w * 0.28, h * 0.13], ink, PLAIN);
    x.fillStyle = ink;
    for (let i = 0; i < n; i++) {
      const [a, b] = [w * (u + 0.03) + (i % 10) * w * 0.024, h * (0.46 + Math.floor(i / 10) * 0.16)];
      x.fillRect(a, b, 4, h * 0.11);
      if (i % 5 === 4) {
        x.save();
        x.translate(a - w * 0.045, b + h * 0.055);
        x.rotate(-0.45);
        x.fillRect(-w * 0.055, -2, w * 0.11, 4);
        x.restore();
      }
    }
  };
  col('OPEN', 0.03, 30, '#c23a2a');
  col('LOST', 0.36, 17, '#c98a1a');
  col('SOLVED', 0.69, 1, '#1f7a3a');
  words(x, '(HIM AGAIN)', [w * 0.7, h * 0.64, w * 0.27, h * 0.13], '#1f7a3a', HAND);
};

/** Four desks, four ways of not doing it. */
function bullpen(s: Station): void {
  const at = (x: number, back: boolean, draw: () => void) => s.put([x, 0, back ? 3.675 : 4.425], back ? Math.PI : 0, draw); // prettier-ignore
  const plate = (t: string) => {
    s.box(DARK, [0.36, 0.08, 0.05], [0.42, 0.77, 0.3]);
    s.pic([0.42, 0.81, 0.328], [0.34, 0.07], 0, paper(t, 0xffe9b0, PLAIN, 0x3a2416), 320);
  };
  // 1: under here somewhere is a detective.
  at(12.3, false, () => {
    desk(s);
    let top = 0.77;
    for (const [x, z, n] of [
      [-0.5, -0.12, 24],
      [-0.16, -0.18, 17],
      [0.2, -0.16, 21],
      [0.55, -0.12, 13],
      [-0.52, 0.18, 9],
      [0.56, 0.12, 6],
    ] as const)
      // prettier-ignore
      top = Math.max(top, stack(s, [x, 0.77, z], n, n, 0.035));
    s.box(0x3a6ab0, [0.05, 0.05, 0.2], [0.05, 0.78, 0.2], [0, 0.4, 0]);
    mug(s, [-0.5, 1.02, 0.18], GOLD);
  });
  // 2: nobody has ever sat here. It gets a prize for it.
  at(14.6, false, () => {
    desk(s);
    crt(s, [0, 0.77, -0.14], 0, terminal('NEW USER', 0));
    keyboard(s, [0, 0.77, 0.16], 0);
    s.tube(0xb8653a, [0.07, 0.05, 0.09], [-0.52, 0.77, 0.08]);
    s.ball(0x3f9a4a, 0.07, [-0.52, 0.94, 0.08], [1, 1.4, 1]);
    s.tube(GOLD, [0.07, 0.03, 0.13], [0.55, 0.83, -0.12]);
    s.box(DARK, [0.1, 0.06, 0.1], [0.55, 0.77, -0.12]);
  });
  // 3: on a raid, though not that sort.
  at(12.3, true, () => {
    desk(s);
    for (const [x, ry] of [[-0.45, 0.35], [0.12, 0], [0.62, -0.4]] as const)
      crt(s, [x, 0.77, -0.16], ry, (c, w, h) => {
        fill(c, w, h, 0x241a44);
        for (let i = 0; i < 9; i++) {
          c.fillStyle = ['#ff4a8a', '#40e0ff', '#ffd23a'][i % 3]!;
          c.fillRect(wob(i, 5) * w * 0.85, h * (0.3 + 0.5 * wob(i, 6)), w * 0.1, h * 0.1);
        }
        words(c, 'LVL 80', [w * 0.05, h * 0.04, w * 0.5, h * 0.2], '#ffffff', PLAIN);
      }); // prettier-ignore
    keyboard(s, [0.05, 0.77, 0.18], 0);
    s.glow(0xff40a0, 1.2, new THREE.BoxGeometry(0.46, 0.008, 0.18), [0.05, 0.773, 0.18]);
    for (let i = 0; i < 5; i++) s.tube(i % 2 ? 0x40d060 : 0x30a0e0, [0.03, 0.03, 0.13], [0.52 + (i % 3) * 0.075, 0.77, 0.16 + Math.floor(i / 3) * 0.09]); // prettier-ignore
  });
  // 4: has been watching the donut shop since 2017.
  at(14.6, true, () => {
    desk(s);
    for (let i = 0; i < 4; i++) {
      s.box(0xf09ac0, [0.44, 0.075, 0.32], [-0.46 + (wob(i, 4) - 0.5) * 0.06, 0.77 + i * 0.077, -0.05], [0, (wob(i, 5) - 0.5) * 0.3, 0]); // prettier-ignore
    }
    donuts(s, [0.1, 0.77, -0.02], 0.2, 6);
    s.rod(BLACK, 0.04, [0.48, 0.82, -0.2], [0.48, 0.82, 0.02], 8);
    s.rod(BLACK, 0.04, [0.57, 0.82, -0.2], [0.57, 0.82, 0.02], 8);
    s.box(BLACK, [0.1, 0.03, 0.08], [0.525, 0.81, -0.12]);
    plate('UNDERCOVER');
    s.box(0x2f7a3a, [0.02, 0.4, 0.02], [0.66, 0.77, -0.2]);
  });
  chair(s, [12.3, 5.15], 3.0, 0x3a4866);
  chair(s, [14.6, 5.15], 3.4, 0x3a4866);
  chair(s, [12.3, 2.95], 0.1, 0xc23a6a);
  chair(s, [14.6, 2.95], -0.3, 0x3a4866, 0xc8a878);
  balls(s, 12.9, 5.7, 14, 0.8, 1);
  s.tube(IRON, [0.15, 0.12, 0.3], [13.45, 0, 5.05], undefined, 12);
}

function files(s: Station): void {
  const hues = [0x66727e, 0x5a6a5c, 0x66727e, 0x7a6a58, 0x66727e];
  hues.forEach((hex, i) => cabinet(s, 11.27 + i * 0.54, 0.33, hex, i === 3 ? 0.18 : 0));
  stack(s, [11.3, 1.28, 0.3], 9, 21);
  s.box(0xc9a06a, [0.46, 0.3, 0.36], [11.85, 1.28, 0.3], [0, 0.1, 0]);
  s.box(0xc9a06a, [0.4, 0.26, 0.34], [11.88, 1.58, 0.3], [0, -0.2, 0]);
  plant(s, [12.9, 1.28, 0.3], false, 3);
  s.hang([12.35, 2.15, 0.09], [1.9, 0.62], 0, cases, STEEL, 260);
  // The water has a fish in it.
  s.box(WHITE, [0.36, 0.95, 0.36], [14.25, 0, 0.28]);
  s.tube(0x7ac0e8, [0.15, 0.15, 0.34], [14.25, 0.97, 0.28], undefined, 14);
  s.ball(0xff8a2a, 0.045, [14.22, 1.14, 0.44], [1.5, 0.9, 0.5]);
  s.box(0x4a90d0, [0.06, 0.05, 0.05], [14.17, 0.72, 0.47]);
  s.box(0xd0453a, [0.06, 0.05, 0.05], [14.33, 0.72, 0.47]);
  // Copier: still going on the same job, still the same end of him.
  s.put([10.46, 0, 7.15], H, () => {
    s.box(BEIGE, [0.88, 0.86, 0.62], [0, 0, 0]);
    s.box(0xc6bca4, [0.86, 0.09, 0.6], [0, 0.88, 0]);
    s.glow(0xb0ffd0, 1.2, new THREE.BoxGeometry(0.62, 0.012, 0.012), [0, 0.872, 0.312]);
    s.box(BLACK, [0.24, 0.05, 0.12], [0.28, 0.97, 0.2]);
    s.box(0xb0a890, [0.3, 0.02, 0.42], [-0.56, 0.6, 0], [0, 0, 0.25]);
    for (let i = 0; i < 9; i++)
      s.pic([-0.62 + (wob(i, 1) - 0.5) * 0.9, 0.014 + i * 0.003, 0.45 + wob(i, 2) * 0.5], [0.21, 0.29], wob(i, 3) * 6, (c, w, h) => {
        fill(c, w, h, 0xf6f3ea);
        c.fillStyle = '#6a6a70';
        for (const e of [0.34, 0.66]) {
          c.beginPath();
          c.ellipse(w * e, h * 0.5, w * 0.17, h * 0.27, 0, 0, 7);
          c.fill();
        }
      }, 100, -H); // prettier-ignore
  });
}

/** Paper that never went anywhere. It now holds the ceiling up, and has started to win. */
function tower(s: Station): void {
  let n = 0;
  for (let c = 0; c < 3; c++) {
    const high = [5, 8, 7][c]!;
    for (let r = 0; r < high; r++) {
      const [x, y] = [15.7 + c * 0.63, r * 0.385];
      s.box(n % 3 ? 0xc9a06a : 0xb88c58, [0.58, 0.375, 0.62], [x + (wob(n, 1) - 0.5) * 0.08, y, 7.98 + (wob(n, 2) - 0.5) * 0.1], [0, (wob(n, 3) - 0.5) * 0.14, 0]); // prettier-ignore
      s.box(0xe6d9b8, [0.6, 0.02, 0.1], [x, y + 0.36, 7.98]);
      if (n % 4 === 1) note(s, [x, y + 0.18, 7.6], [0.34, 0.15], Math.PI, ['TO DO', 'TO DO\n(OLD)', 'URGENT\n2011', 'LAWSUITS\nA – B', 'MISC'][Math.floor(n / 4)]!); // prettier-ignore
      n++;
    }
  }
  // The tile it lifted, and the dark above.
  s.box(BLACK, [1.18, 0.01, 1.1], [16.6, 3.176, 7.85]);
  s.box(0xcfcabb, [1.1, 0.03, 1.0], [16.62, 3.05, 7.95], [0.05, 0, -0.1]);
}

/** Bars, a bed, and a bird on the outside. The key is where anyone can get it. */
function cell(s: Station): void {
  const bar = (x: number, z: number) => s.rod(0x5a6470, 0.018, [x, 0, z], [x, 2.62, z], 5);
  for (let z = 0.15; z < 2.85; z += 0.13) bar(17, z);
  for (let x = 17; x < 17.31; x += 0.13) bar(x, 2.9);
  for (let x = 18.25; x < 19.98; x += 0.13) bar(x, 2.9);
  for (const y of [0.03, 1.05, 2.6]) {
    s.box(0x4a5460, [0.05, 0.05, 2.9], [17, y, 1.45]);
    if (y !== 1.05 && y !== 0.03) s.box(0x4a5460, [3, 0.05, 0.05], [18.5, y, 2.9]);
    s.box(0x4a5460, [1.75, 0.05, 0.05], [19.12, y, 2.9]);
  }
  // The gate, wide open, tied there with a tie.
  s.put([18.25, 0, 2.93], -0.12, () => {
    for (let i = 0; i < 8; i++)
      s.rod(0x6a7682, 0.018, [0.05 + i * 0.12, 0.06, 0.07], [0.05 + i * 0.12, 2.5, 0.07], 6);
    for (const y of [0.06, 1.05, 2.46]) s.box(0x6a7682, [0.92, 0.05, 0.05], [0.47, y, 0.07]);
    s.box(0xc23a2a, [0.06, 0.4, 0.03], [0.55, 0.8, 0.12], [0, 0, 0.1]);
  });
  // Bed: made, with a mint on it.
  s.box(0x4a5460, [0.9, 0.3, 2.0], [19.46, 0, 1.1]);
  s.box(WHITE, [0.88, 0.16, 1.98], [19.46, 0.3, 1.1]);
  s.box(0x7a4a9a, [0.9, 0.04, 1.35], [19.46, 0.45, 1.42]);
  s.box(WHITE, [0.6, 0.12, 0.36], [19.46, 0.46, 0.36]);
  s.box(0x3f9a6a, [0.06, 0.02, 0.06], [19.46, 0.585, 0.36]);
  s.box(WHITE, [0.4, 0.62, 0.2], [17.42, 0.2, 0.16]);
  s.tube(WHITE, [0.2, 0.13, 0.42], [17.42, 0, 0.45], undefined, 12);
  s.tube(0xd8d8d4, [0.21, 0.21, 0.04], [17.42, 0.42, 0.45], undefined, 12);
  // Marks for the days, which gave up counting; a very small framed picture of outside.
  s.pic([18.3, 1.75, 0.066], [1.1, 0.5], 0, (x, w, h) => {
    fill(x, w, h, 0xc4cfc2);
    x.fillStyle = '#5a6660';
    for (let i = 0; i < 22; i++) x.fillRect(w * (0.03 + (i % 11) * 0.05 + Math.floor((i % 11) / 4) * 0.02), h * (0.12 + Math.floor(i / 11) * 0.45), 3, h * 0.3); // prettier-ignore
    words(x, 'NICE STAY\n★★★★★', [w * 0.62, h * 0.1, w * 0.36, h * 0.8], '#5a6660', HAND);
  });
  s.hang([19.4, 1.7, 0.095], [0.5, 0.36], 0, (x, w, h) => {
    fill(x, w, h, 0x8fd0f0);
    x.fillStyle = '#5ab060';
    x.fillRect(0, h * 0.6, w, h * 0.4);
  }, GOLD); // prettier-ignore
  // The key on its hook.
  s.box(DARK, [0.03, 0.18, 0.16], [16.95, 1.5, 2.45]);
  s.add(GOLD, new THREE.TorusGeometry(0.05, 0.012, 5, 12), [16.9, 1.5, 2.45], [0, H, 0]);
  s.box(GOLD, [0.015, 0.2, 0.03], [16.9, 1.27, 2.45]);
  s.box(GOLD, [0.015, 0.03, 0.07], [16.9, 1.28, 2.48]);
  s.pic([16.93, 1.8, 2.45], [0.34, 0.15], -H, paper('KEY', 0x15161a, HEAVY, 0xf2c21a), 260);
}

/** The room at the back of the shop, with the curtain, now with evidence in it. */
function evidence(s: Station): void {
  s.box(0x5a4a7a, [1.4, 0.95, 0.1], [20.75, 0, 2.9]);
  s.box(OAK, [1.46, 0.05, 0.3], [20.76, 0.95, 2.9]);
  s.pic([20.76, 0.55, 2.956], [1.2, 0.42], 0, (x, w, h) => {
    fill(x, w, h, 0x1b1d24);
    words(x, 'MUST BE 18', [w * 0.04, h * 0.06, w * 0.92, h * 0.88], '#ff5a8a');
  });
  // A grille over the counter, bent where an arm goes through.
  for (let i = 0; i < 12; i++) if (i < 7 || i > 8) s.rod(STEEL, 0.008, [20.12 + i * 0.123, 1.0, 2.9], [20.12 + i * 0.123, 2.5, 2.9], 4); // prettier-ignore
  s.box(STEEL, [1.42, 0.04, 0.04], [20.77, 2.5, 2.9]);
  s.box(0x5a4a7a, [2.9, 0.68, 0.1], [21.5, 2.54, 2.9]);
  // The beads, on their strings.
  for (let i = 0; i < 9; i++)
    s.add(IRON, new THREE.PlaneGeometry(0.012, 1.84), [21.56 + i * 0.142, 1.62, 2.9]);
  for (let i = 0; i < 9; i++) for (let k = 0; k < 7; k++)
    s.box([PINK, GOLD, 0x40b0c0][(i + k) % 3]!, [0.035, 0.21, 0.03], [21.56 + i * 0.142, 0.72 + k * 0.255, 2.9 + 0.02 * Math.sin(k + i)]); // prettier-ignore
  const shelf = (w: number) => {
    for (let r = 0; r < 4; r++) s.box(STEEL, [w, 0.03, 0.4], [0, 0.12 + r * 0.55, 0]);
    for (const e of [-1, 1])
      for (const z of [-0.18, 0.18]) s.box(IRON, [0.04, 2.0, 0.04], [(e * w) / 2, 0, z]);
  };
  s.put([21.5, 0, 0.28], 0, () => {
    shelf(2.76);
    const bag = (x: number, y: number, hex: number, h = 0.3) => {
      s.box(0xb08a56, [0.24, h, 0.16], [x, y, 0.02]);
      s.box(0xd0453a, [0.24, 0.04, 0.162], [x, y + h - 0.07, 0.02]);
      s.add(hex, new THREE.PlaneGeometry(0.12, 0.1), [x, y + 0.12, 0.102]);
    };
    for (let i = 0; i < 7; i++) if (i !== 4) bag(-1.18 + i * 0.36, 0.15, [WHITE, GOLD, PINK][i % 3]!, 0.26 + 0.1 * wob(i)); // prettier-ignore
    // Exhibit A: money. There was more of it on Monday.
    for (let i = 0; i < 9; i++) if (i < 4 || i > 6) for (let k = 0; k < 3; k++) {
      s.box(0x6aa060, [0.17, 0.05, 0.28], [-1.2 + i * 0.2, 0.7 + k * 0.052, 0]);
      s.box(WHITE, [0.172, 0.051, 0.06], [-1.2 + i * 0.2, 0.7 + k * 0.052, 0]);
    } // prettier-ignore
    note(s, [-0.2, 0.78, 0.18], [0.32, 0.14], 0, 'I.O.U.', 0x1f5aa0, true);
    for (let i = 0; i < 3; i++) bag(0.62 + i * 0.27, 0.7, GOLD, 0.24);
    // The third shelf: a traffic light, a garden gnome, a bowling ball, somebody's leg.
    s.box(0x2a3a2a, [0.17, 0.42, 0.14], [-1.1, 1.25, 0]);
    [0xff3a2a, 0xffb82a, 0x40e060].forEach((hex, i) => s.glow(hex, i === 1 ? 1.3 : 0.4, new THREE.CylinderGeometry(0.05, 0.05, 0.02, 10), [-1.1, 1.59 - i * 0.125, 0.075], [H, 0, 0])); // prettier-ignore
    s.ball(0x2a2c5a, 0.12, [-0.7, 1.37, 0]);
    s.tube(0x3a6ab0, [0.05, 0.11, 0.2], [-0.35, 1.25, 0]);
    s.ball(0xe8b890, 0.06, [-0.35, 1.48, 0]);
    s.tube(0xd0302a, [0.005, 0.07, 0.17], [-0.35, 1.51, 0]);
    s.box(0xe0ac7c, [0.1, 0.42, 0.11], [0.05, 1.27, 0]);
    s.box(0xe0ac7c, [0.1, 0.07, 0.22], [0.05, 1.25, 0.06]);
    for (let i = 0; i < 3; i++) bag(0.5 + i * 0.32, 1.25, PINK, 0.34);
    s.tube(GOLD, [0.16, 0.05, 0.26], [-0.6, 1.8, 0], [0, 0, 0.1], 12);
    s.box(0x7a5a3a, [0.5, 0.18, 0.3], [0.6, 1.8, 0]);
  });
  // A plant that is a matter for the court and is looked after better than anything else here.
  s.put([20.29, 0, 1.5], H, () => {
    shelf(1.56);
    for (let i = 0; i < 3; i++) plant(s, [-0.48 + i * 0.48, 0.7, 0], true, i * 2);
    s.glow(0xff60d0, 1.25, new THREE.BoxGeometry(1.3, 0.04, 0.1), [0, 1.2, 0]);
    s.tube(0x40a0d0, [0.07, 0.08, 0.15], [0.55, 0.15, 0.05]);
    for (let i = 0; i < 3; i++) s.box(0xc9a06a, [0.42, 0.34, 0.34], [-0.5 + i * 0.48, 1.25, 0]);
  });
  // The body bag was the only thing that was the right length.
  s.put([22.61, 0, 1.36], 0, () => {
    s.box(IRON, [0.56, 0.22, 1.68], [0, 0, 0]);
    s.ball(0x23262e, 0.5, [0, 0.27, 0.12], [0.52, 0.2, 1.3]);
    s.box(STEEL, [0.02, 0.012, 1.0], [0, 0.366, 0.15]);
    s.box(WHITE, [0.42, 0.1, 0.28], [0, 0.26, -0.66], [0.15, 0, 0]);
    s.box(0xc23a2a, [0.12, 0.14, 0.08], [0.18, 0.22, -0.86], [0, 0.3, 0]);
  });
  s.hang([22.88, 1.55, 1.5], [0.5, 0.3], -H, paper('SHH', 0x8e2f2f, HAND), DARK);
}

/** Every sign of the Chief but one. */
function chief(s: Station): void {
  s.box(0x7a3a30, [3.3, 0.014, 2.3], [20.3, 0, 6.7]);
  s.box(0x9a5a40, [3.0, 0.016, 2.0], [20.3, 0, 6.7]);
  // The desk, and somebody in the chair, seen through the glass: hat, dark glasses, coat. It is a mop.
  s.put([20.42, 0, 6.7], -H, () => {
    s.box(DARK, [1.8, 0.7, 0.74], [0, 0, 0]);
    s.box(0x7a4a2a, [1.9, 0.07, 0.86], [0, 0.7, 0]);
    s.box(GOLD, [1.5, 0.03, 0.01], [0, 0.55, 0.375]);
    s.box(BLACK, [0.5, 0.09, 0.06], [-0.1, 0.77, 0.3]);
    s.pic([-0.1, 0.815, 0.333], [0.46, 0.075], 0, paper('CHIEF', 0xffd45a, HEAVY, 0x1b1d24), 300);
    stack(s, [0.62, 0.77, 0.06], 19, 40, 0.03);
    s.box(0xc23a2a, [0.2, 0.08, 0.16], [-0.62, 0.77, 0.05]);
    s.box(0xc23a2a, [0.24, 0.05, 0.05], [-0.62, 0.86, 0.05]);
    s.box(0xe8dcc0, [0.3, 0.005, 0.2], [0.15, 0.771, -0.05]);
    s.tube(0x40b0c0, [0.05, 0.03, 0.13], [-0.35, 0.77, -0.1]);
    s.rod(PINK, 0.005, [-0.35, 0.8, -0.1], [-0.3, 0.98, -0.12], 4);
  });
  s.put([21.57, 0, 6.7], -H, () => {
    s.box(0x4a2418, [0.52, 0.1, 0.5], [0, 0.42, 0]);
    s.box(0x4a2418, [0.52, 0.82, 0.12], [0, 0.48, -0.22]);
    for (const e of [-1, 1]) s.box(0x4a2418, [0.07, 0.24, 0.4], [e * 0.27, 0.5, 0.03]);
    s.tube(BLACK, [0.04, 0.24, 0.38], [0, 0, 0]);
    s.rod(0xd9b46a, 0.016, [0, 0.1, 0.05], [0, 1.36, 0.02], 6);
    s.ball(NAVY, 0.25, [0, 0.8, 0.02], [0.95, 1.05, 0.6]);
    for (const e of [-1, 1]) {
      s.ball(NAVY, 0.12, [e * 0.2, 0.96, 0.03]);
      s.box(GOLD, [0.11, 0.02, 0.09], [e * 0.23, 1.03, 0.03]);
      s.tube(NAVY, [0.06, 0.05, 0.36], [e * 0.26, 0.6, 0.08], [0.25, 0, e * 0.12]);
    }
    s.box(GOLD, [0.06, 0.07, 0.02], [-0.1, 0.9, 0.165]);
    // The strings of the mop make a fair beard.
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * 6.28;
      s.rod(0xe8e0cc, 0.022, [Math.sin(a) * 0.04, 1.38, Math.cos(a) * 0.04], [Math.sin(a) * 0.12, 1.09 + 0.05 * wob(i), 0.02 + Math.cos(a) * 0.12], 5); // prettier-ignore
    }
    s.ball(0xe8e0cc, 0.12, [0, 1.26, 0.02], [1, 1.1, 1]);
    s.box(BLACK, [0.25, 0.07, 0.02], [0, 1.235, 0.14]);
    for (const e of [-1, 1]) s.box(BLACK, [0.015, 0.02, 0.15], [e * 0.125, 1.27, 0.07]);
    s.tube(NAVY, [0.19, 0.13, 0.1], [0, 1.33, 0.01], [0.1, 0, 0], 14);
    s.box(BLACK, [0.22, 0.015, 0.12], [0, 1.33, 0.15], [0.25, 0, 0]);
    s.box(GOLD, [0.05, 0.06, 0.02], [0, 1.36, 0.175]);
  });
  // Bottles in a globe would be a cliché; a putting green is only what he left out.
  s.box(0x3f9a4a, [0.5, 0.02, 2.4], [18.75, 0, 6.75]);
  s.tube(0x15161a, [0.055, 0.055, 0.004], [18.75, 0.02, 5.8], undefined, 12);
  s.rod(WHITE, 0.007, [18.75, 0.02, 5.8], [18.75, 0.62, 5.8], 4);
  s.box(0xd0302a, [0.16, 0.1, 0.01], [18.83, 0.51, 5.8]);
  for (let i = 0; i < 6; i++) s.ball(WHITE, 0.022, [18.6 + 0.35 * wob(i, 1), 0.04, 6.1 + 1.4 * wob(i, 2)]);
  // Clubs, one gone from the bag; parasol and cool box; and the cases, packed.
  s.put([22.6, 0, 8.12], 0, () => {
    s.tube(0x2f5f8e, [0.16, 0.15, 0.9], [0, 0, 0], [0.05, 0, 0.05], 12);
    for (let i = 0; i < 5; i++) {
      const [x, z] = [Math.sin(i * 1.3) * 0.09, Math.cos(i * 1.3) * 0.09];
      s.rod(STEEL, 0.008, [x, 0.8, z], [x * 1.6, 1.16, z * 1.6], 4);
      s.box(i % 2 ? STEEL : DARK, [0.09, 0.06, 0.05], [x * 1.6, 1.13, z * 1.6]);
    }
  });
  s.put([22.58, 0, 5.3], 0, () => {
    s.box(0x3a8ac0, [0.5, 0.32, 0.34], [0.02, 0, 0.1]);
    s.box(WHITE, [0.52, 0.08, 0.36], [0.02, 0.32, 0.1]);
    s.rod(WHITE, 0.018, [0.2, 0, -0.18], [0.24, 1.7, -0.2], 6);
    s.tube(PINK, [0.02, 0.09, 1.0], [0.235, 0.75, -0.2], [0, 0, -0.02], 8);
  });
  s.box(0x8a4a2a, [0.62, 0.42, 0.2], [18.1, 0, 8.26]);
  s.box(GOLD, [0.62, 0.04, 0.21], [18.1, 0.18, 8.26]);
  s.box(0x2f7a8a, [0.5, 0.6, 0.22], [18.1, 0, 7.98], [0, 0.1, 0]);
  s.pic([18.1, 0.3, 7.865], [0.3, 0.16], Math.PI, paper('MIAMI', 0xc23a2a), 300);
  // On the walls: the marlin, the man, and the calendar.
  s.put([17.68, 2.75, 6.6], H, () => {
    s.box(DARK, [1.5, 0.5, 0.03], [0, -0.25, 0]);
    s.ball(0x2a5a9a, 0.2, [0, 0, 0.1], [2.6, 0.8, 0.5]);
    s.ball(0xd0dce4, 0.18, [0.02, -0.05, 0.11], [2.5, 0.6, 0.5]);
    s.rod(0x1f3a5a, 0.014, [0.48, 0.02, 0.1], [0.86, 0.1, 0.12], 5);
    s.add(0x1f4a7a, new THREE.ConeGeometry(0.17, 0.42, 4).scale(1, 1, 0.15), [0.12, 0.27, 0.1], [0, 0, 0.5]);
    for (const e of [-1, 1])
      s.box(0x1f4a7a, [0.07, 0.34, 0.02], [-0.6, -0.17 + e * 0.13, 0.1], [0, 0, e * 0.7]);
    s.ball(WHITE, 0.03, [0.38, 0.05, 0.19]);
    s.ball(BLACK, 0.015, [0.39, 0.05, 0.215]);
  });
  s.hang([18.25, 1.95, 8.405], [0.62, 0.8], Math.PI, (x, w, h) => {
    fill(x, w, h, 0x7a9ab8);
    // A fine portrait, with his thumb over the lens.
    x.fillStyle = '#27304a';
    x.fillRect(w * 0.2, h * 0.6, w * 0.6, h * 0.4);
    x.fillStyle = '#e0ac7c';
    x.beginPath();
    x.ellipse(w * 0.56, h * 0.38, w * 0.38, h * 0.3, 0.4, 0, 7);
    x.fill();
  }, GOLD); // prettier-ignore
  s.hang([19.35, 1.85, 8.405], [0.7, 0.72], Math.PI, (x, w, h) => {
    fill(x, w, h, 0xf6f3ea);
    x.fillStyle = '#c23a2a';
    x.fillRect(0, 0, w, h * 0.2);
    words(x, 'JUNE', [0, 0, w, h * 0.2], '#ffffff');
    for (let i = 0; i < 28; i++) {
      const [a, b] = [w * (0.05 + (i % 7) * 0.13), h * (0.25 + Math.floor(i / 7) * 0.18)];
      x.fillStyle = i === 15 ? '#e05a5a' : '#8fd0a0';
      x.fillRect(a, b, w * 0.115, h * 0.155);
      words(x, i === 15 ? 'WORK' : 'OFF', [a, b, w * 0.115, h * 0.155], '#22242c', PLAIN);
    }
  }, DARK, 300); // prettier-ignore
  // Under the slot in his door: the post.
  for (let i = 0; i < 26; i++) s.box([WHITE, 0xf0e2b8, WHITE, 0xf0a8a0][i % 4]!, [0.24, 0.012, 0.13], [19.15 + (wob(i, 1) - 0.5) * 0.5, 0.015 + i * 0.006, 5.2 + (wob(i, 2) - 0.5) * 0.3], [0, wob(i, 3) * 3, 0]); // prettier-ignore
  // Welcome back, from the last time somebody thought so.
  s.put([17.52, 2.72, 6.62], -H, () => {
    s.pic([0, 0, 0], [2.9, 0.42], 0, (x, w, h) => {
      fill(x, w, h, 0xd9c79a);
      words(x, 'WELCOME BACK, CHIEF', [w * 0.03, h * 0.06, w * 0.94, h * 0.88], '#a08a6a');
    }, 170); // prettier-ignore
    for (const [e, hex] of [[-1.55, 0xb0706a], [-1.68, 0x7a94a0]] as const) s.ball(hex, 0.09, [e, -0.5 + e * 0.05, 0.06], [1, 0.75, 1]); // prettier-ignore
  });
  note(s, [17.53, 1.72, 5.2], [0.26, 0.3], -H, 'IN A\nMEETING', 0x22242c, true);
}

export function stationEast(): THREE.Group {
  const s = new Station();
  paintRooms(s, ['squad', 'holding', 'evidence', 'chief']);
  s.own(carpet([[10, 17, 0, 2.9], [10, 23, 2.9, 4.9], [10, 17.6, 4.9, 8.5]])); // prettier-ignore
  s.box(0x7a8a82, [3, 0.012, 2.9], [18.5, 0, 1.45]);
  s.box(0x5a5068, [3, 0.012, 2.9], [21.5, 0, 1.45]);
  s.box(0x6a4a34, [5.4, 0.012, 3.6], [20.3, 0, 6.7]);
  for (const x of [12.3, 14.6]) for (const z of [1.6, 4.1, 6.6]) lamp(s, x, z, true, x > 14 && z > 6);
  lamp(s, 18.5, 1.45);
  lamp(s, 21.4, 1.4, true, true);
  lamp(s, 18.6, 3.9);
  lamp(s, 21.4, 3.9);
  lamp(s, 19.6, 6.7);
  lamp(s, 21.9, 6.7, false);
  bullpen(s);
  files(s);
  tower(s);
  cell(s);
  evidence(s);
  chief(s);
  s.hang([10.095, 1.62, 4.2], [2.7, 1.5], H, manhunt, DARK, 330);
  marker(s, [16.2, 0, 5.6], 7, 0.4);
  donut(s, [16.35, 0.03, 5.75], 0x6a3a20);
  genre(s, 'NEW RELEASES', [18.4, 2.98, 3.25], 0, 'HOLDING', 2.1);
  genre(s, 'CLASSICS', [21.5, 2.98, 3.25], 0, 'EVIDENCE', 1.6);
  genre(s, 'FANTASY', [17.25, 2.98, 4.35], -H, 'CHIEF', 1.6);
  // The way to the lot.
  s.pic([22.93, 2.52, 3.9], [0.9, 0.22], -H, (x, w, h) => {
    fill(x, w, h, 0x1f7a3a);
    words(x, 'CARS (SOME)', [w * 0.04, 0, w * 0.92, h], '#ffffff');
  });
  s.box(TEAL, [0.5, 0.012, 1.0], [22.6, 0.003, 3.9]);
  return s.build('stationEast');
}

/** The street side: the slot for tapes after hours, still in use, and what faces the pavement. */
export function stationFront(): THREE.Group {
  const s = new Station(0.05, 512, 0.12);
  // After-hours returns, by the ready room's window.
  s.put([-7.35, 0, 8.6], 0, () => {
    s.box(0x2b2f7a, [0.62, 1.5, 0.14], [0, 0, 0]);
    s.box(BLACK, [0.44, 0.09, 0.02], [0, 1.12, 0.07]);
    s.box(0x2a2e38, [0.08, 0.13, 0.12], [0.1, 1.12, 0.12], [0.5, 0, 0.2]);
    s.box(BLACK, [0.16, 0.05, 0.09], [-0.1, 1.14, 0.1], [0.2, 0.3, 0]);
    s.pic([0, 0.86, 0.072], [0.54, 0.3], 0, (x, w, h) => {
      fill(x, w, h, 0x2b2f7a);
      words(x, 'RETURNS', [w * 0.04, h * 0.04, w * 0.92, h * 0.5], '#ffd23a');
      words(x, 'AFTER HOURS', [w * 0.08, h * 0.58, w * 0.84, h * 0.32], '#ffffff', PLAIN);
    }, 300); // prettier-ignore
    note(s, [0, 0.58, 0.075], [0.4, 0.18], 0, 'WEAPONS', 0xc23a2a, true);
  });
  // Striped canvas over the front windows, sun-bleached at one end.
  const awn = (x: number, w: number) => {
    const n = Math.round(w / 0.3);
    for (let i = 0; i < n; i++) s.box(i % 2 ? 0xf0e6cc : i > n - 4 ? 0x7fa8a4 : TEAL, [w / n, 0.03, 0.75], [x - w / 2 + ((i + 0.5) * w) / n, 2.72, 8.9], [0.42, 0, 0]); // prettier-ignore
    for (let i = 0; i < n; i++) s.box(i % 2 ? 0xf0e6cc : i > n - 4 ? 0x7fa8a4 : TEAL, [w / n, 0.16, 0.02], [x - w / 2 + ((i + 0.5) * w) / n, 2.43, 9.24]); // prettier-ignore
  };
  awn(-5.7, 2.7);
  awn(13.3, 3.1);
  awn(21.4, 2.3);
  // A step at each of the ways out to the cars.
  s.box(0xb9b6aa, [0.6, 0.025, 1.7], [-8.32, 0, 4.5]);
  s.box(0xb9b6aa, [1.0, 0.025, 1.3], [23.56, 0, 3.9]);
  // What is left of the shop's colours round the outside, and a frame to every window and door.
  const { walls } = stationWalls();
  for (const w of walls.slice(0, 5)) {
    const alongX = w.from.z === w.to.z;
    const len = alongX ? w.to.x - w.from.x : w.to.z - w.from.z;
    const out = alongX ? 1 : w.from.x < 0 ? -1 : 1;
    const strip = (hex: number, a: number, b: number, y0: number, y1: number, deep: number) => {
      const [u, off] = [(a + b) / 2, out * (0.06 + deep / 2)];
      if (alongX) s.box(hex, [b - a, y1 - y0, deep], [w.from.x + u, y0, w.from.z + off]);
      else s.box(hex, [deep, y1 - y0, b - a], [w.from.x + off, y0, w.from.z + u]);
    };
    const doors = (w.openings ?? []).filter((o) => o.kind !== 'window');
    let from = 0;
    for (const o of [...doors, { at: len, width: 0 }]) {
      strip(0x8a5a4a, from, o.at, 0, 0.42, 0.05);
      strip(0x5f9a9a, from, o.at, 0.42, 0.5, 0.03);
      strip(0xb87a94, from, o.at, 0.5, 0.56, 0.03);
      strip(0xc9ac68, from, o.at, 0.56, 0.62, 0.03);
      from = o.at + o.width;
    }
    for (const o of w.openings ?? []) {
      const [a, b] = [o.at, o.at + o.width];
      const top = o.top ?? 2.1;
      const sill = o.sill ?? 0;
      strip(WHITE, a - 0.08, b + 0.08, top, top + 0.1, 0.07);
      for (const e of [a - 0.08, b]) strip(WHITE, e, e + 0.08, sill, top, 0.07);
      if (sill) strip(WHITE, a - 0.12, b + 0.12, sill - 0.08, sill, 0.13);
    }
  }
  return s.build('stationFront');
}
