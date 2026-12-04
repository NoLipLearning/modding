import * as THREE from 'three';
import { Bag, GRIP, glows, gripSpace, mats, v } from './weaponModels';

/** What the taser in the hand is doing, from the sim. */
export type TaserState = {
  /** A live cartridge is on the front. */
  armed: boolean;
  /** The spent cartridge's wires are still in somebody. */
  linked: boolean;
  /** Seconds the current five-second cycle still has to run (0 = not running). */
  left: number;
};

export type TaserRig = {
  group: THREE.Group;
  muzzle: THREE.Vector3;
  /** Where the left hand holds a fresh cartridge, in gun space. */
  carry: THREE.Vector3;
  /** Call each frame. `reload` is 0..1 (0 = not reloading). Returns how hard it buzzes and how much the left hand carries. */
  update(state: TaserState, reload: number, dt: number): { buzz: number; carryW: number };
  /** The trigger sent a cycle: the arc snaps at once. */
  fired(): void;
  look(): { readout: string; arc: boolean; doors: boolean };
};

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** What the readout on the back says. */
export function readoutText(s: TaserState, reload: number): string {
  if (reload > 0) return 'LOAD';
  if (s.left > 0) return s.left.toFixed(1);
  if (s.linked) return '0.0';
  return s.armed ? 'RDY' : '---';
}

/** The small screen on the back: big digits a player can read at a glance. Plain dark where there is no canvas. */
function makeScreen(): { mesh: THREE.Mesh; show(text: string, hot: boolean): void } {
  const canvas = typeof document === 'undefined' ? null : document.createElement('canvas');
  const mat = new THREE.MeshBasicMaterial({ color: canvas ? 0xffffff : 0x0c1410, toneMapped: false });
  let tex: THREE.CanvasTexture | null = null;
  const g = canvas?.getContext('2d') ?? null;
  if (canvas && g) {
    canvas.width = 64;
    canvas.height = 32;
    tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.colorSpace = THREE.SRGBColorSpace;
    mat.map = tex;
  }
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.034, 0.017), mat);
  mesh.frustumCulled = false;
  let shown = '';
  return {
    mesh,
    show(text, hot) {
      const key = `${text}|${hot}`;
      if (key === shown) return;
      shown = key;
      if (!g || !tex) return;
      g.fillStyle = '#07100b';
      g.fillRect(0, 0, 64, 32);
      g.fillStyle = hot ? '#ffe14a' : '#6dff8a';
      g.font = 'bold 26px monospace';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, 32, 17, 60);
      tex.needsUpdate = true;
    },
  };
}

/**
 * The taser: bright yellow and black, a cartridge with two probe bays on the front, electrodes the
 * arc jumps between, and a readout on the back that counts the cycle down. Gun space as the pistol.
 */
export function createTaserRig(): TaserRig {
  const M = mats();
  const G = glows();
  const group = new THREE.Group();
  const b = new Bag();
  // Body and a black grip with the same lean as the pistol's, so the hand fits both.
  b.box(0.042, 0.05, 0.15, M.yellow, 0, 0.02, -0.03, 0, 0, 0, 0.008);
  b.box(0.044, 0.012, 0.1, M.black, 0, -0.012, -0.045, 0, 0, 0, 0.004); // underside
  b.box(0.012, 0.01, 0.07, M.black, 0, 0.047, -0.02, 0, 0, 0, 0.003); // top spine
  b.box(0.031, 0.105, 0.046, M.black, 0, GRIP.y, GRIP.z, GRIP.tilt, 0, 0, 0.007);
  for (let i = 0; i < 5; i++)
    for (const s of [-1, 1]) {
      const p = gripSpace(s * 0.016, 0.034 - i * 0.015, 0);
      b.box(0.003, 0.008, 0.036, M.yellow, p.x, p.y, p.z, GRIP.tilt, 0, 0, 0.001);
    }
  // Hazard stripes down both sides, and the safety lever on the left.
  for (let i = 0; i < 3; i++)
    for (const s of [-1, 1])
      b.box(0.002, 0.044, 0.01, M.black, s * 0.0212, 0.02, -0.07 + i * 0.022, 0.5, 0, 0, 0.001);
  b.box(0.006, 0.008, 0.024, M.black, -0.023, 0.03, 0.02, 0.3, 0, 0, 0.002);
  b.box(0.008, 0.008, 0.052, M.black, 0, -0.04, -0.014, 0, 0, 0, 0.002); // trigger guard
  b.box(0.008, 0.034, 0.008, M.black, 0, -0.024, -0.04, 0, 0, 0, 0.002);
  b.box(0.007, 0.022, 0.009, M.black, 0, -0.026, -0.003, 0.35, 0, 0, 0.002); // trigger
  b.box(0.012, 0.01, 0.012, M.black, 0, 0.0535, -0.065, 0, 0, 0, 0.002); // front sight
  b.box(0.04, 0.024, 0.006, M.black, 0, 0.027, 0.045, 0, 0, 0, 0.002); // readout bezel
  // The two electrodes the arc jumps between: rails from the body, above and below the cartridge.
  b.box(0.006, 0.005, 0.054, M.steel, 0, 0.0505, -0.13, 0, 0, 0, 0.002);
  b.box(0.006, 0.005, 0.054, M.steel, 0, -0.0105, -0.13, 0, 0, 0, 0.002);
  b.build(group);
  const lights = new Bag();
  lights.box(0.01, 0.01, 0.004, G.laser, 0, -0.012, -0.0965, 0, 0, 0, 0.002); // the red dot's lens
  lights.build(group);
  const screen = makeScreen();
  screen.mesh.position.set(0, 0.027, 0.0484);
  group.add(screen.mesh);

  // The cartridge: it leaves on a reload and a fresh one, doors shut, goes on.
  const cartridge = new THREE.Group();
  const c = new Bag();
  c.box(0.046, 0.054, 0.05, M.black, 0, 0.02, -0.126, 0, 0, 0, 0.007);
  c.box(0.018, 0.004, 0.052, M.yellow, 0, 0.049, -0.126, 0, 0, 0, 0.001);
  c.box(0.013, 0.017, 0.003, M.dark, -0.011, 0.02, -0.1515, 0, 0, 0, 0.001); // open bays
  c.box(0.013, 0.017, 0.003, M.dark, 0.011, 0.02, -0.1515, 0, 0, 0, 0.001);
  c.build(cartridge);
  const doors = new THREE.Group();
  const dr = new Bag();
  dr.box(0.015, 0.019, 0.004, M.yellow, -0.011, 0.02, -0.153, 0, 0, 0, 0.002);
  dr.box(0.015, 0.019, 0.004, M.yellow, 0.011, 0.02, -0.153, 0, 0, 0, 0.002);
  dr.build(doors);
  cartridge.add(doors);
  group.add(cartridge);

  // The arc: a jagged blue line between the electrodes, redrawn every frame it is on.
  const ARC_N = 6;
  const arcPos = new Float32Array(ARC_N * 3);
  const arcGeo = new THREE.BufferGeometry();
  arcGeo.setAttribute('position', new THREE.BufferAttribute(arcPos, 3));
  const arc = new THREE.Line(arcGeo, new THREE.LineBasicMaterial({ color: 0xa8dcff, toneMapped: false }));
  arc.frustumCulled = false;
  arc.visible = false;
  const spark = new THREE.Mesh(
    new THREE.SphereGeometry(0.007, 6, 4),
    new THREE.MeshBasicMaterial({ color: 0xd8f0ff, toneMapped: false }),
  );
  spark.visible = false;
  group.add(arc, spark);

  const carry = v(0, 0, 0);
  let fireT = 0;
  let clock = 0;
  let text = '';
  return {
    group,
    muzzle: v(0, 0.02, -0.16),
    carry,
    fired() {
      fireT = 0.3;
    },
    look: () => ({ readout: text, arc: arc.visible, doors: doors.visible }),
    update(state, reload, dt) {
      clock += dt;
      fireT = Math.max(0, fireT - dt);
      const r = reload;
      text = readoutText(state, r);
      screen.show(text, state.left > 0);
      // The arc ticks about nineteen times a second for as long as the cycle runs.
      const on = (state.left > 0 || fireT > 0) && r <= 0;
      const tick = on && Math.floor(clock * 38) % 2 === 0;
      arc.visible = spark.visible = tick;
      if (tick) {
        for (let i = 0; i < ARC_N; i++) {
          const s = i / (ARC_N - 1);
          const edge = i === 0 || i === ARC_N - 1 ? 0 : 1;
          arcPos[i * 3] = (Math.random() - 0.5) * 0.014 * edge;
          arcPos[i * 3 + 1] = lerp(0.048, -0.008, s);
          arcPos[i * 3 + 2] = -0.158 - Math.random() * 0.008 * edge;
        }
        arcGeo.attributes.position!.needsUpdate = true;
        spark.position.set(arcPos[6]!, arcPos[7]!, arcPos[8]!);
        spark.scale.setScalar(0.6 + Math.random() * 0.9);
      }
      // The reload in stages: the spent cartridge pops off the front and falls away, the left hand
      // brings a fresh one up from the belt, and it is pushed home with its doors shut.
      const p = cartridge.position;
      p.set(0, 0, 0);
      cartridge.rotation.set(0, 0, 0);
      cartridge.visible = true;
      doors.visible = state.armed;
      let carryW = 0;
      if (r > 0) {
        if (r < 0.34) {
          const fall = Math.max(0, (r - 0.15) / 0.19);
          p.z = -smooth(0.05, 0.15, r) * 0.06 - fall * 0.05;
          p.y = -fall * fall * 0.3;
          cartridge.rotation.x = -fall * 1.6;
          doors.visible = false;
        } else if (r < 0.44) cartridge.visible = false;
        else {
          const up = smooth(0.44, 0.64, r);
          const seat = smooth(0.66, 0.74, r);
          p.set(lerp(-0.1, 0, up), lerp(-0.2, 0, up), lerp(0.06, -0.055, up) * (1 - seat));
          doors.visible = true;
        }
        carryW = smooth(0.4, 0.5, r) * (1 - smooth(0.76, 0.86, r));
      }
      carry.set(p.x, p.y - 0.008, p.z - 0.126);
      return { buzz: tick ? 1 : on ? 0.4 : 0, carryW };
    },
  };
}
