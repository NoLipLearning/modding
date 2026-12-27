import * as THREE from 'three';
import type { Level } from '@ci/shared';
import { Batch, quadGeo, triGeo, type Frame } from './batch';
import { paintTexture, signTexture } from './signKit';
import { toon, toonUnique } from './style';
import { litLevel } from './timeOfDay';
import { shingleTex, sidingTex } from './worldTex';

type Landmark = NonNullable<Level['landmarks']>[number];

export type ParkView = {
  /** Ducks paddle by day, the water tower light blinks, the bus shelter ad changes. `t` is seconds. */
  update(t: number): void;
  /** Changes the church sign as a shift goes on (0 to 1); `undefined`: its own text. */
  shiftAt(k: number | undefined): void;
};

/** The church has had a day too (Eric, Dec 25): a message for the start, the middle and the end of a shift. */
export const SIGN_NEWS = ['THOU SHALT\nNOT STEAL', 'WHO TOOK\nTHE BELL', 'BELL IS BACK\nWE SAW YOU\nDALE'];
/** Which text is up: 0 its own, 1 to 3 the news. */
export const signAt = (k: number | undefined): number =>
  k === undefined ? 0 : 1 + Math.min(2, Math.max(0, Math.floor(k * 3)));

/**
 * The park, the plaza, the church and the water tower: one-off set pieces from the `landmarks`
 * list (kinds this file knows; the shop kit draws the rest). Drawn only; their collision is in
 * the level's solids.
 */
export function buildPark(level: Level, root: THREE.Object3D, into?: Batch): ParkView {
  // Drawn into the caller's batch when given (it flushes), else into our own.
  const b = into ?? new Batch();
  const extra: THREE.Object3D[] = [];
  const lit = litLevel();
  const dark = toon(0x2a2d33);
  const steel = toon(0x8f949c);
  const wood = toon(0x7a5a3a);
  const white = toon(0xf4f1ea);
  const bronze = toon(0x5a7a62);
  const stone = toon(0x9a9a96);
  const blinks: THREE.MeshToonMaterial[] = [];
  const ducks: { body: THREE.InstancedMesh; head: THREE.InstancedMesh; spots: DuckSpot[] }[] = [];
  const ads: { mat: THREE.MeshBasicMaterial; maps: THREE.Texture[] }[] = [];

  /** A plane facing out of the frame (local +x) at local (x, y, z), for letters or a lit face. */
  const face = (mat: THREE.Material, w: number, h: number, f: Frame, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    const c = Math.cos(f.ry);
    const s = Math.sin(f.ry);
    m.position.set(f.x + x * c + z * s, f.y + y, f.z - x * s + z * c);
    m.rotation.y = f.ry + Math.PI / 2;
    extra.push(m);
    return m;
  };
  const board = (
    text: string,
    glow: number,
    w: number,
    h: number,
    f: Frame,
    x: number,
    y: number,
    z: number,
  ) => {
    b.box(dark, 0.12, h, w, x, y, z, f);
    return face(
      new THREE.MeshBasicMaterial({ map: signTexture(text, glow, w / h), fog: true }),
      w,
      h,
      f,
      x + 0.065,
      y,
      z,
    );
  };
  const paint = (
    text: string,
    color: number,
    w: number,
    h: number,
    f: Frame,
    x: number,
    y: number,
    z: number,
  ) =>
    face(
      new THREE.MeshLambertMaterial({
        map: paintTexture(text, color, w / h),
        transparent: true,
        depthWrite: false,
      }),
      w,
      h,
      f,
      x,
      y,
      z,
    );

  /** Each church sign: its own text, then the shift's three. */
  const signs: THREE.Mesh[][] = [];
  const tmp = new THREE.Object3D();
  type DuckSpot = { cx: number; cz: number; rx: number; rz: number; a: number; speed: number };
  for (const lm of level.landmarks ?? []) landmark(lm);

  function landmark(lm: Landmark) {
    const at = lm.at ?? { x: 0, z: 0 };
    const f: Frame = { x: at.x, y: 0, z: at.z, ry: lm.rotY ?? 0 };
    switch (lm.kind) {
      case 'pond':
        pond(lm);
        break;
      case 'gazebo': {
        // An octagon on a low deck: posts, a rail, a pointed roof, two benches inside.
        const r = 2.5;
        b.add(white, new THREE.CylinderGeometry(r + 0.2, r + 0.3, 0.3, 8), 0, 0.15, 0, {
          frame: f,
          ry: Math.PI / 8,
        });
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          b.box(white, 0.16, 2.6, 0.16, Math.cos(a) * r, 1.6, Math.sin(a) * r, f);
          if (i === 2) continue; // the way in
          const a2 = a + Math.PI / 8;
          const rr = r * Math.cos(Math.PI / 8);
          b.box(
            white,
            0.08,
            0.08,
            2 * r * Math.sin(Math.PI / 8),
            Math.cos(a2) * rr,
            1.15,
            Math.sin(a2) * rr,
            f,
            -a2,
          );
        }
        b.add(toon(0x5a5a60), new THREE.ConeGeometry(r + 0.6, 1.8, 8), 0, 3.8, 0, {
          frame: f,
          ry: Math.PI / 8,
        });
        for (const z of [-1.2, 1.2]) b.box(wood, 2.4, 0.08, 0.45, 0, 0.75, z, f);
        // Carved into one post.
        paint('E.B. WAS HERE', 0x3a2a1a, 0.5, 0.12, { ...f, ry: f.ry }, r + 0.09, 1.3, 0);
        break;
      }
      case 'playground': {
        // A slide, a swing frame with two swings, and a spring horse in a police hat.
        const red = toon(0xd04030);
        const yellow = toon(0xe8c030);
        const blue = toon(0x3a6ad0);
        b.box(steel, 0.08, 2, 0.08, 0, 1, -0.4, f);
        b.box(steel, 0.08, 2, 0.08, 0, 1, 0.4, f);
        b.box(red, 0.9, 0.08, 0.9, 0, 2, 0, f);
        for (let i = 0; i < 6; i++) b.box(steel, 0.06, 0.06, 0.8, -0.3 - i * 0.12, 0.3 + i * 0.3, 0, f);
        b.add(yellow, new THREE.BoxGeometry(3.2, 0.06, 0.6), 1.6, 1.0, 0, { frame: f, rz: -0.62 });
        // Swings, 4 m along.
        for (const x of [-1.2, 1.2]) {
          b.add(blue, new THREE.BoxGeometry(0.08, 2.6, 0.08), x, 1.25, 3.2, { frame: f, rx: 0.3 });
          b.add(blue, new THREE.BoxGeometry(0.08, 2.6, 0.08), x, 1.25, 4.8, { frame: f, rx: -0.3 });
        }
        b.box(blue, 2.6, 0.1, 0.1, 0, 2.5, 4, f);
        for (const x of [-0.5, 0.5]) {
          for (const dz of [-0.2, 0.2]) b.box(steel, 0.02, 1.9, 0.02, x, 1.5, 4 + dz, f);
          b.box(dark, 0.45, 0.05, 0.2, x, 0.55, 4, f);
        }
        // The horse.
        const brown = toon(0x8a5a2a);
        b.add(steel, new THREE.CylinderGeometry(0.08, 0.08, 0.4, 6), 2, 0.2, -2.2, { frame: f });
        b.box(brown, 0.8, 0.35, 0.3, 2, 0.6, -2.2, f);
        b.box(brown, 0.25, 0.4, 0.22, 2.4, 0.9, -2.2, f);
        b.box(dark, 0.32, 0.08, 0.3, 2.42, 1.14, -2.2, f);
        b.box(toon(0x1e2a4a), 0.22, 0.12, 0.24, 2.42, 1.22, -2.2, f);
        break;
      }
      case 'statue': {
        // The founder, asleep in a recliner, on a plinth.
        b.box(stone, 2.2, 1.3, 2.6, 0, 0.65, 0, f);
        b.box(stone, 2.5, 0.12, 2.9, 0, 1.36, 0, f);
        b.box(bronze, 1.1, 0.5, 1.6, 0, 1.67, 0, f); // seat
        b.add(bronze, new THREE.BoxGeometry(0.3, 1.1, 1.6), -0.7, 2.25, 0, { frame: f, rz: -0.5 }); // back
        b.add(bronze, new THREE.BoxGeometry(0.9, 0.2, 1.4), 0.95, 1.75, 0, { frame: f, rz: 0.15 }); // footrest
        for (const z of [-0.7, 0.7]) b.box(bronze, 1.0, 0.35, 0.22, -0.1, 2.05, z, f); // arms
        b.add(bronze, new THREE.BoxGeometry(0.9, 0.42, 0.7), -0.25, 2.15, 0, { frame: f, rz: -0.45 }); // body
        b.add(bronze, new THREE.SphereGeometry(0.42, 10, 8), -0.05, 2.25, 0, { frame: f }); // belly
        b.add(bronze, new THREE.SphereGeometry(0.22, 10, 8), -0.72, 2.72, 0, { frame: f }); // head
        for (const z of [-0.18, 0.18]) b.box(bronze, 1.2, 0.16, 0.18, 0.75, 1.95, z, f); // legs
        // The plaque goes on the long side, where the founder is seen in profile.
        board(
          'IN HONOUR OF\nTHIRTY YEARS OF PAID LEAVE',
          0xe8d8a0,
          1.9,
          0.5,
          { ...f, ry: f.ry + Math.PI / 2 },
          1.3,
          0.8,
          0,
        );
        break;
      }
      case 'busshelter': {
        // Posts, a roof, a glass back, a bench, a lit ad that changes and a timetable.
        const glass = toon(0x9ab8c8, { transparent: true, opacity: 0.35, depthWrite: false });
        for (const z of [-1.6, 1.6]) for (const x of [-0.7, 0.7]) b.box(steel, 0.08, 2.4, 0.08, x, 1.2, z, f);
        b.box(steel, 1.7, 0.1, 3.5, 0, 2.45, 0, f);
        b.box(glass, 0.04, 1.9, 3.2, -0.7, 1.2, 0, f);
        b.box(wood, 0.4, 0.06, 2.4, -0.45, 0.48, 0, f);
        // The ad panel stands at one end, facing the pavement.
        const adF: Frame = { ...f, ry: f.ry };
        b.box(dark, 0.16, 1.7, 1.2, 0, 1.15, 1.75, adF);
        const maps = (lm.text ?? '').split('|').map((t) => signTexture(t, 0xffffff, 1.1 / 1.5));
        const mat = new THREE.MeshBasicMaterial({ map: maps[0]!, fog: true });
        face(mat, 1.1, 1.5, adF, 0.09, 1.15, 1.75);
        if (maps.length > 1) ads.push({ mat, maps });
        board('BUS 14\nNEXT BUS:\nEVENTUALLY', 0xf0e8d0, 0.6, 0.6, f, -0.66, 1.5, -1.0);
        break;
      }
      case 'hotdog': {
        b.box(toon(0xe8e4d8), 1.0, 0.9, 1.8, 0, 0.75, 0, f);
        b.box(toon(0xd04030), 1.02, 0.18, 1.82, 0, 0.95, 0, f);
        for (const z of [-0.6, 0.6])
          b.add(dark, new THREE.CylinderGeometry(0.22, 0.22, 0.08, 10), 0.52, 0.22, z, {
            frame: f,
            rz: Math.PI / 2,
          });
        b.add(steel, new THREE.CylinderGeometry(0.03, 0.03, 1.6, 5), 0, 1.9, 0, { frame: f });
        b.add(toon(0xe8c030), new THREE.ConeGeometry(1.2, 0.5, 8), 0, 2.7, 0, { frame: f });
        board('HOT DOGS · PROBABLY', 0xffc040, 1.6, 0.3, f, 0.52, 1.35, 0);
        break;
      }
      case 'parklamp': {
        b.add(dark, new THREE.CylinderGeometry(0.06, 0.09, 3.4, 6), 0, 1.7, 0, { frame: f });
        b.add(
          toonUnique({ color: 0x302a20, emissive: 0xffe2a8, emissiveIntensity: 0.4 + 2.2 * lit, raw: true }),
          new THREE.SphereGeometry(0.24, 10, 8),
          0,
          3.55,
          0,
          { frame: f },
        );
        break;
      }
      case 'watertower':
        waterTower(lm, f);
        break;
      case 'church':
        church(lm);
        break;
      case 'gravestone': {
        const h = lm.h ?? 0.9;
        b.box(stone, 0.18, h, 0.7, 0, h / 2, 0, f);
        b.add(stone, new THREE.CylinderGeometry(0.35, 0.35, 0.18, 10, 1, false, 0, Math.PI), 0, h, 0, {
          frame: f,
          rz: Math.PI / 2,
          ry: Math.PI / 2,
        });
        if (lm.text) paint(lm.text, 0x2a2a2a, 0.62, 0.36, f, 0.1, h * 0.6, 0);
        break;
      }
      case 'manholeParty': {
        // The lid is off, the light is on, and somebody down there has a balloon.
        b.add(
          toonUnique({ color: 0xffb13a, emissive: 0xff9a20, emissiveIntensity: 0.9, raw: true }),
          new THREE.CircleGeometry(0.44, 22),
          0,
          0.03,
          0,
          { frame: f, rx: -Math.PI / 2 },
        );
        b.add(dark, new THREE.TorusGeometry(0.46, 0.05, 6, 22), 0, 0.03, 0, { frame: f, rx: Math.PI / 2 });
        b.add(steel, new THREE.CylinderGeometry(0.46, 0.46, 0.06, 20), 0.95, 0.06, 0.25, { frame: f });
        b.add(white, new THREE.CylinderGeometry(0.008, 0.008, 1.75, 4), 0, 0.9, 0, { frame: f });
        b.add(toon(0xe0342c), new THREE.SphereGeometry(0.3, 14, 10).scale(1, 1.18, 1), 0, 2.1, 0, {
          frame: f,
        });
        break;
      }
      case 'googly': {
        // Somebody has been round with a bag of eyes.
        for (const [i, z] of [-0.075, 0.075].entries()) {
          b.add(white, new THREE.SphereGeometry(0.075, 10, 8), 0.2, 0.62, z, { frame: f });
          b.add(
            dark,
            new THREE.SphereGeometry(0.035, 8, 6),
            0.255,
            i ? 0.6 : 0.645,
            z + (i ? 0.02 : -0.015),
            { frame: f },
          );
        }
        break;
      }
      case 'bottleNote': {
        const glass = toonUnique({ color: 0x4a9a6a, transparent: true, opacity: 0.6, raw: true });
        const lie = { frame: f, rx: Math.PI / 2 };
        b.add(glass, new THREE.CylinderGeometry(0.06, 0.06, 0.26, 10), 0, 0.085, 0, lie);
        b.add(glass, new THREE.CylinderGeometry(0.025, 0.045, 0.12, 8), 0, 0.085, 0.19, lie);
        b.add(white, new THREE.CylinderGeometry(0.03, 0.03, 0.2, 8), 0, 0.085, 0, lie);
        b.add(wood, new THREE.CylinderGeometry(0.025, 0.025, 0.05, 8), 0, 0.085, 0.27, lie);
        break;
      }
      case 'lettersign': {
        // A church notice board: white face, black letters, on a brick base.
        const lines = (lm.text ?? '').split('\n');
        const w = Math.max(2.2, Math.max(...lines.map((l) => l.length)) * 0.19);
        b.box(toon(0x8a3a2a), 0.4, 0.7, w + 0.4, 0, 0.35, 0, f);
        b.box(white, 0.18, 1.0, w + 0.2, 0, 1.2, 0, f);
        const own = paint(lm.text ?? '', 0x111111, w, 0.85, f, 0.1, 1.2, 0);
        signs.push([own, ...SIGN_NEWS.map((t) => paint(t, 0x111111, w, 0.85, f, 0.1, 1.2, 0))]);
        for (const m of signs.at(-1)!.slice(1)) m.visible = false;
        break;
      }
    }
  }

  function pond(lm: Landmark) {
    // An irregular pond from three overlapping flat ovals, a stone rim and six ducks.
    const at = lm.at!;
    const to = lm.to ?? at;
    const cx = (at.x + to.x) / 2;
    const cz = (at.z + to.z) / 2;
    const hx = Math.abs(to.x - at.x) / 2;
    const hz = Math.abs(to.z - at.z) / 2;
    const water = toon(0x3a7a9a);
    const mud = toon(0x5a5040);
    const lobes = [
      { x: 0, z: 0, sx: hx, sz: hz * 0.7 },
      { x: -hx * 0.25, z: hz * 0.45, sx: hx * 0.7, sz: hz * 0.5 },
      { x: hx * 0.3, z: -hz * 0.4, sx: hx * 0.65, sz: hz * 0.55 },
    ];
    for (const l of lobes) {
      const rim = new THREE.CylinderGeometry(1, 1, 0.06, 20);
      rim.scale(l.sx + 0.35, 1, l.sz + 0.35);
      b.add(mud, rim, cx + l.x, 0.025, cz + l.z);
      const g = new THREE.CylinderGeometry(1, 1, 0.04, 20);
      g.scale(l.sx, 1, l.sz);
      b.add(water, g, cx + l.x, 0.05, cz + l.z);
    }
    const n = 6;
    const bodyGeo = new THREE.SphereGeometry(0.22, 8, 6).scale(1.4, 0.8, 1);
    const headGeo = new THREE.SphereGeometry(0.11, 8, 6);
    const body = new THREE.InstancedMesh(bodyGeo, toon(0x8a6a3a), n);
    const head = new THREE.InstancedMesh(headGeo, toon(0x2a6a3a), n);
    const spots: DuckSpot[] = [];
    for (let i = 0; i < n; i++)
      spots.push({
        cx,
        cz,
        rx: hx * (0.25 + 0.1 * (i % 3)),
        rz: hz * (0.3 + 0.08 * (i % 4)),
        a: (i / n) * Math.PI * 2,
        speed: 0.05 + 0.015 * (i % 3),
      });
    ducks.push({ body, head, spots });
    placeDucks(0);
    extra.push(body, head);
  }

  function placeDucks(t: number) {
    // By day they paddle round slowly; by night they sit still where they are.
    const swim = lit < 0.5 ? t : 0;
    for (const d of ducks) {
      d.spots.forEach((s, i) => {
        const a = s.a + swim * s.speed;
        const x = s.cx + Math.cos(a) * s.rx;
        const z = s.cz + Math.sin(a) * s.rz;
        const yaw = Math.atan2(-Math.sin(a) * s.rx, Math.cos(a) * s.rz) + Math.PI / 2;
        tmp.position.set(x, 0.14, z);
        tmp.rotation.set(0, yaw, 0);
        tmp.updateMatrix();
        d.body.setMatrixAt(i, tmp.matrix);
        tmp.position.set(x + Math.cos(yaw) * 0.26, 0.32, z - Math.sin(yaw) * 0.26);
        tmp.updateMatrix();
        d.head.setMatrixAt(i, tmp.matrix);
      });
      d.body.instanceMatrix.needsUpdate = true;
      d.head.instanceMatrix.needsUpdate = true;
    }
  }

  function waterTower(lm: Landmark, f: Frame) {
    // Four splayed legs with cross braces, a white tank with the town name, a red light on top.
    const h = lm.h ?? 17;
    const tankH = 5;
    const legTop = h - tankH - 0.6;
    const r = 3.6;
    for (const [sx, sz] of [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ] as const) {
      const lean = 0.06;
      b.add(
        steel,
        new THREE.CylinderGeometry(0.16, 0.2, legTop, 6),
        sx * 2.6 * 1.15,
        legTop / 2,
        sz * 2.6 * 1.15,
        {
          frame: f,
          rx: -sz * lean,
          rz: sx * lean,
        },
      );
    }
    for (const y of [legTop * 0.35, legTop * 0.7])
      for (const [x, z, ry] of [
        [0, 3.0, 0],
        [0, -3.0, 0],
        [3.0, 0, Math.PI / 2],
        [-3.0, 0, Math.PI / 2],
      ] as const)
        b.box(steel, 6, 0.1, 0.1, x, y, z, f, ry);
    b.add(steel, new THREE.CylinderGeometry(0.4, 0.4, legTop, 8), 0, legTop / 2, 0, { frame: f });
    b.add(white, new THREE.CylinderGeometry(r, r, tankH, 20), 0, legTop + 0.6 + tankH / 2, 0, { frame: f });
    b.add(white, new THREE.CylinderGeometry(r * 0.9, r * 0.6, 0.6, 20), 0, legTop + 0.3, 0, { frame: f });
    b.add(toon(0xb8bcc2), new THREE.ConeGeometry(r + 0.15, 1.6, 20), 0, h + 0.8, 0, { frame: f });
    b.add(steel, new THREE.TorusGeometry(r + 0.4, 0.05, 4, 24), 0, legTop + 0.7, 0, {
      frame: f,
      rx: Math.PI / 2,
    });
    // The name on the town side, the graffiti under it.
    const tf: Frame = { ...f, ry: f.ry };
    paint('MILLBROOK', 0x2a4a8a, 5.2, 1.3, tf, r + 0.02, legTop + 0.6 + tankH * 0.62, 0);
    if (lm.text) paint(lm.text, 0xc03050, 4.4, 0.6, tf, r + 0.03, legTop + 0.6 + tankH * 0.25, 0);
    const red = toonUnique({ color: 0x300808, emissive: 0xff2020, emissiveIntensity: 2, raw: true });
    blinks.push(red);
    b.add(red, new THREE.SphereGeometry(0.2, 8, 6), 0, h + 1.7, 0, { frame: f });
  }

  function church(lm: Landmark) {
    // White board walls, a grey gable roof along the length, a steeple at the front end with a red
    // door under it, and tall coloured windows down both sides.
    const at = lm.at!;
    const to = lm.to ?? at;
    const x0 = Math.min(at.x, to.x);
    const x1 = Math.max(at.x, to.x);
    const z0 = Math.min(at.z, to.z);
    const z1 = Math.max(at.z, to.z);
    const W = x1 - x0;
    const D = z1 - z0;
    const cx = (x0 + x1) / 2;
    const wallH = lm.h ?? 6;
    const cz = (z0 + z1) / 2;
    // Made of what the houses are made of: lap siding on a stone footing, corner boards, shingles.
    const boards = toon(0xf4f1ea, { map: sidingTex() });
    const roof = toon(0x5a5a60, { map: shingleTex() });
    const trim = toon(0xd9d3c4);
    b.mbox(stone, W + 0.2, 0.42, D + 0.2, cx, 0.21, cz);
    b.mbox(boards, W, wallH, D, cx, wallH / 2, cz);
    for (const x of [x0, x1]) for (const z of [z0, z1]) b.box(trim, 0.2, wallH, 0.2, x, wallH / 2, z);
    // Gable roof: two slopes from the ridge out over the eaves, with a pale board along every edge.
    const tan = Math.tan(0.62);
    const out = W / 2 + 0.55;
    const top = wallH + (tan * W) / 2 + 0.18;
    const [zA, zB, thick] = [z0 - 0.45, z1 + 0.45, 0.2];
    const P = (p: number, z: number, down = 0) =>
      new THREE.Vector3(cx + p, top - Math.abs(p) * tan - down, z);
    const face4 = (m: THREE.Material, c: THREE.Vector3[], n: THREE.Vector3) =>
      b.add(m, quadGeo(c[0]!, c[1]!, c[2]!, c[3]!, n), 0, 0, 0);
    for (const s of [-1, 1]) {
      face4(roof, [P(0, zA), P(0, zB), P(s * out, zB), P(s * out, zA)], new THREE.Vector3(0, 1, 0));
      face4(dark, [P(0, zA, thick), P(0, zB, thick), P(s * out, zB, thick), P(s * out, zA, thick)], new THREE.Vector3(0, -1, 0)); // prettier-ignore
      face4(trim, [P(s * out, zA), P(s * out, zB), P(s * out, zB, thick), P(s * out, zA, thick)], new THREE.Vector3(s, 0, 0)); // prettier-ignore
      for (const [z, n] of [[zA, -1], [zB, 1]] as const) // prettier-ignore
        face4(trim, [P(0, z), P(s * out, z), P(s * out, z, thick), P(0, z, thick)], new THREE.Vector3(0, 0, n)); // prettier-ignore
    }
    b.add(dark, new THREE.BoxGeometry(0.24, 0.24, zB - zA).rotateZ(Math.PI / 4), cx, top, cz);
    for (const [z, n] of [
      [z0, -1],
      [z1, 1],
    ] as const)
      // prettier-ignore
      b.add(
        boards,
        triGeo(
          new THREE.Vector3(x0, wallH, z),
          new THREE.Vector3(x1, wallH, z),
          new THREE.Vector3(cx, wallH + (tan * W) / 2, z),
          new THREE.Vector3(0, 0, n),
          new THREE.Vector3(0, 1, 0),
        ),
        0,
        0,
        0,
      );
    // Steeple on the front (low z) end: tower, belfry, spire.
    const sz = z0 + 1.6;
    const towerH = lm.h ? lm.h + 4 : 10;
    b.mbox(stone, 3.4, 0.42, 3.4, cx, 0.21, sz);
    b.mbox(boards, 3.2, towerH, 3.2, cx, towerH / 2, sz);
    for (const dx of [-1.6, 1.6])
      for (const dz of [-1.6, 1.6]) b.box(trim, 0.18, towerH, 0.18, cx + dx, towerH / 2, sz + dz);
    b.box(trim, 3.5, 0.22, 3.5, cx, towerH - 0.05, sz);
    for (const [dx, dz] of [
      [1.3, 1.3],
      [1.3, -1.3],
      [-1.3, 1.3],
      [-1.3, -1.3],
    ] as const)
      b.box(white, 0.3, 2.2, 0.3, cx + dx, towerH + 1.1, sz + dz);
    b.box(trim, 3.5, 0.2, 3.5, cx, towerH + 2.3, sz);
    b.add(roof, new THREE.ConeGeometry(2.0, 5.5, 4), cx, towerH + 2.4 + 2.75, sz, { ry: Math.PI / 4 });
    b.add(toon(0xc8a040), new THREE.SphereGeometry(0.4, 8, 6), cx, towerH + 1.2, sz);
    // The red double door in its frame, on the front, with two steps up to it.
    const red = toon(0x8a2a2a);
    const door = z0 - 0.06;
    b.box(trim, 2.0, 2.85, 0.1, cx, 1.42, door + 0.02);
    b.box(red, 1.6, 2.6, 0.12, cx, 1.3, door);
    b.box(dark, 0.03, 2.6, 0.14, cx, 1.3, door);
    for (const s of [-1, 1]) {
      for (const [y, h] of [
        [0.65, 0.8],
        [1.8, 1.1],
      ] as const)
        // prettier-ignore
        b.box(toon(0x641c1c), 0.5, h, 0.15, cx + s * 0.4, y, door);
      b.box(toon(0xd2a64a), 0.06, 0.26, 0.2, cx + s * 0.09, 1.2, door);
    }
    b.box(stone, 2.8, 0.14, 1.3, cx, 0.07, z0 - 0.65);
    b.box(stone, 2.4, 0.14, 0.8, cx, 0.21, z0 - 0.4);
    // Tall windows down both long sides, faintly lit at night.
    const glass = toonUnique({
      color: 0x3a2a4a,
      emissive: 0xc890ff,
      emissiveIntensity: 0.15 + 0.9 * lit,
      raw: true,
    });
    for (let z = z0 + 5; z < z1 - 1.5; z += 3.5)
      for (const [x, n] of [
        [x0, -1],
        [x1, 1],
      ] as const) {
        // prettier-ignore
        // A pointed arch, a pale frame round it, a sill and thin bars.
        b.box(trim, 0.1, 2.76, 1.24, x + n * 0.02, 2.75, z);
        b.add(
          trim,
          new THREE.CylinderGeometry(0.62, 0.62, 0.1, 3, 1).rotateZ(Math.PI / 2),
          x + n * 0.02,
          4.42,
          z,
        );
        b.box(glass, 0.08, 2.6, 1.0, x + n * 0.05, 2.8, z);
        b.add(
          glass,
          new THREE.CylinderGeometry(0.47, 0.47, 0.08, 3, 1).rotateZ(Math.PI / 2),
          x + n * 0.05,
          4.32,
          z,
        );
        for (const y of [2.1, 2.9, 3.7]) b.box(trim, 0.05, 0.05, 1.0, x + n * 0.09, y, z);
        b.box(trim, 0.05, 2.6, 0.05, x + n * 0.09, 2.8, z);
        b.box(trim, 0.26, 0.1, 1.4, x + n * 0.1, 1.42, z);
      }
  }

  if (!into) b.flush(root, true);
  for (const m of extra) root.add(m);
  return {
    shiftAt(k) {
      const n = signAt(k);
      for (const s of signs) s.forEach((m, i) => (m.visible = i === n));
    },
    update(t) {
      for (const m of blinks) m.emissiveIntensity = (t % 2 < 1 ? 3 : 0.1) * (0.2 + lit);
      if (lit < 0.5) placeDucks(t);
      for (const a of ads) {
        const map = a.maps[Math.floor(t / 7) % a.maps.length]!;
        if (a.mat.map !== map) {
          a.mat.map = map;
          a.mat.needsUpdate = true;
        }
      }
    },
  };
}
