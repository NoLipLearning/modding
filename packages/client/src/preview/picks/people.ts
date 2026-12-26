// PREVIEW ONLY: Eric's picks for people: turning to whoever talks, the face going first, clothes going wrong.
import {
  Actor,
  COP,
  NEW,
  POSES,
  THREE,
  expr,
  look,
  openSet,
  pose,
  CAST,
  q,
  run,
  tag,
  name,
  type Set,
} from './kit';
import type { HumanColors } from '../../render/humanView';

const X = 0;
const Z = 8;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const talk = (t: number) => Math.max(0, Math.sin(t * 17) * 0.5 + Math.sin(t * 11.3) * 0.4 + 0.25);

function shoe(s: Set, x: number, z: number, yaw: number, color: number) {
  const m = new THREE.MeshLambertMaterial({ color });
  const g = new THREE.Group();
  const sole = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.055, 0.13, 4, 10).rotateX(Math.PI / 2).scale(1, 0.62, 1),
    m,
  );
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.058, 0.09, 12), m);
  top.position.set(0, 0.05, -0.06);
  const hole = new THREE.Mesh(
    new THREE.CircleGeometry(0.04, 12).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({ color: 0x111111 }),
  );
  hole.position.set(0, 0.096, -0.06);
  g.add(sole, top, hole);
  g.traverse((o) => (o.castShadow = true));
  g.rotation.set(0, yaw, Math.PI / 2.15, 'YXZ');
  g.position.set(x, 0.075, z);
  s.scene.add(g);
}

export const people = {
  /** Five people round an argument: eyes, then head, then shoulders go to whoever is talking. */
  turn() {
    const s = openSet();
    const lines: [number, number, string, string][] = [
      [0.4, 2, 'Man in the middle', 'He started it.'],
      [2.3, 3.9, 'Neighbor', 'Yesterday you said it was the dog.'],
      [4.2, 6, 'Officer', 'Whose shoe is that?'],
      [6.3, 7.8, 'Old man', "It's the dog's."],
    ];
    const speaker = [2, 0, 4, 3];
    const spots: [number, number][] = [
      [-1.7, 0.5],
      [-0.95, -0.7],
      [0, -1.05],
      [1.05, -0.65],
      [1.75, 0.55],
    ];
    const five = spots.map(
      ([x, z], i) =>
        new Actor(s, i === 4 ? COP : [6, 3, 1, 4][i]!, { x: X + x, y: 0, z: Z + z }, Math.atan2(-x, 0.9 - z)),
    );
    const home = five.map((a) => a.yaw);
    tag((t) => {
      const l = lines.find((e) => t >= e[0] && t < e[1]);
      return { left: NEW ? 'NEW' : 'NOW', ...(l ? { who: l[2], say: l[3] } : {}) };
    });
    five.forEach((a, i) => {
      const late = [0.12, 0.38, 0.2, 0.55, 0.26][i]!;
      a.act = (t) => {
        const n = lines.findIndex((e) => t >= e[0] && t < e[1]);
        a.mouth = speaker[n] === i ? talk(t) : 0;
        a.ease(speaker[n] === i ? (Math.sin(t * 5) > 0 ? POSES.converse : POSES.agitated) : POSES.idle, 7);
        if (!NEW) return;
        const heard = lines.reduce((n, e, j) => (t >= e[0] + late ? j : n), -1);
        if (heard < 0) return;
        const who = speaker[heard]!;
        const to = five[who === i ? (i === 4 ? 2 : 4) : who]!;
        a.look = { x: to.pos.x, z: to.pos.z };
        const want = Math.atan2(to.pos.x - a.pos.x, to.pos.z - a.pos.z);
        // The shoulders follow the head, late, and only part of the way.
        const goal = home[i]! + Math.max(-0.9, Math.min(0.9, wrap(want - home[i]!) * 0.7));
        if (t > lines[heard]![0] + late + 0.25) a.yaw += wrap(goal - a.yaw) * (1 - Math.exp(-4.5 / 30));
        if (heard === 2 && i === 2 && t > 4.9) a.face ??= expr('guilty', t);
        if (heard === 3 && i === 1 && t > 6.9) a.face ??= expr('disbelief', t);
      };
    });
    run(s, five, (_t, cam) => look(cam, [X + 0.1, 1.75, Z + 4.6], [X, 0.95, Z - 0.3], 42));
  },
  /** A close-up: the face hears it before the mouth answers. */
  facefirst() {
    const s = openSet();
    const a = new Actor(s, Number(q.get('who') ?? 0), { x: X, y: 0, z: Z }, 0);
    const F = NEW ? 2.05 : 2.75;
    tag((t) => ({
      left: NEW ? 'NEW: the face goes first' : 'NOW: face and words together',
      ...(t > 0.4 && t < 2.2
        ? { who: 'Officer', say: 'Your wife says you live here.' }
        : t > 2.75 && t < 4.3
          ? { who: 'Him', say: 'Which wife?' }
          : {}),
    }));
    a.look = { x: X + 0.1, z: Z + 3, y: 1.3 };
    a.act = (t) => {
      a.mouth = t > 2.75 && t < 3.6 ? talk(t) : 0;
      if (!a.face && t < 0.1) a.face = expr('smug', 0, F);
      if (t > F && a.face?.name === 'smug') a.face = expr('alarmed', t);
      if (NEW && t > F + 0.35) a.look = { x: X + 1.6, z: Z + 2, y: 1.2 };
      if (NEW && t > 2.75) a.look = { x: X + 0.1, z: Z + 3, y: 1.3 };
    };
    run(s, [a], (_t, cam) => look(cam, [X + 0.25, 1.38, Z + 1.75], [X, 1.24, Z], 32));
  },
  /** After the fight: a shoe gone, the pants down, and the hat on the wrong head. */
  clothes() {
    const s = openSet();
    const base = (n: number, o: Partial<HumanColors>) => ({ ...CAST[n]!, ...o });
    const looks: HumanColors[] = [base(0, {}), base(2, { top: 0x3f7f9a }), base(6, {}), { ...COP }];
    const four = looks.map(
      (l, i) => new Actor(s, l, { x: X + (i - 1.5) * 1.15, y: 0, z: Z }, [0.15, 0.1, 0.35, -0.3][i]!),
    );
    ['LOST A SHOE', 'LOST THE PANTS', 'LOST HIS HARD HAT', 'FOUND A HARD HAT'].forEach((n, i) =>
      name(s, n, X + (i - 1.5) * 1.15, i % 2 ? 1.98 : 2.2, Z, 20),
    );
    four[0]!.v.carry.wear(['sockL']);
    four[1]!.v.setPants(true);
    // A plain yellow hard hat, a little too small for him.
    const yellow = new THREE.MeshLambertMaterial({ color: 0xf2c21a });
    const hat = new THREE.Group();
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.235, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.82, 1.1),
      yellow,
    );
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.275, 0.022, 28).scale(1, 1, 1.16), yellow);
    brim.position.z = 0.025;
    const ridge = new THREE.Mesh(
      new THREE.TorusGeometry(0.225, 0.02, 8, 24, Math.PI).rotateY(Math.PI / 2).scale(1, 0.86, 1.1),
      yellow,
    );
    hat.add(dome, brim, ridge);
    hat.traverse((o) => (o.castShadow = true));
    hat.scale.setScalar(1.24);
    hat.position.set(0.015, Number(q.get('hy') ?? 0.5), -0.01);
    hat.rotation.set(-0.1, 0.2, -0.13);
    four[3]!.v.pivots.neck!.add(hat);
    shoe(s, X - 1.35, Z + 0.75, 0.9, 0xd8402e);
    const faces = ['confused', 'embarrassed', 'suspicious', 'proud'] as const;
    four.forEach((a, i) => {
      a.face = expr(faces[i]!, 0);
      a.act = (t) => {
        if (i === 0) a.look = t % 5 < 2.6 ? { x: X - 1.35, z: Z + 0.75, y: 0 } : { x: X, z: Z + 6 };
        if (i === 1)
          a.ease(
            pose({ shLx: -0.55, shLz: -0.3, elL: -0.75, shRx: -0.55, shRz: 0.3, elR: -0.75, spineX: 0.12 }),
            6,
          );
        if (i === 2) a.look = { x: four[3]!.pos.x, z: four[3]!.pos.z, y: 1.5 };
        if (i === 3) a.look = { x: X, z: Z + 6 };
      };
    });
    run(s, four, (_t, cam) => look(cam, [X, 1.45, Z + 5.4], [X, 0.98, Z], 36));
  },
  /** Eight new mixes from the clothes and hair that are already in the game. */
  variety() {
    const s = openSet();
    const set: Partial<HumanColors>[] = [
      { outfit: 'robe', hairdo: 'curly', glasses: true, build: 'heavy' as never },
      { outfit: 'tank', hairdo: 'long', hat: 'cap' },
      { outfit: 'apron', hairdo: 'bun', sex: 'f' as never },
      { outfit: 'jogger', hairdo: 'buzz', hat: 'visor' },
      { outfit: 'hoodie', hairdo: 'bald', old: true, glasses: true },
      { outfit: 'polo', hairdo: 'curly', hat: 'santa' },
      { outfit: 'bartender', hairdo: 'long', old: true },
      { outfit: 'tee', hairdo: 'bob', sex: 'f' as never, hat: 'beanie' },
    ];
    const faces = [
      'suspicious',
      'smug',
      'judgmental',
      'goofy',
      'irritated',
      'laughing',
      'bored',
      'sideeye',
    ] as const;
    const all = set.map((o, i) => {
      const r = CAST[(i * 3 + 1) % 8]!;
      return new Actor(
        s,
        { ...r, hat: undefined, glasses: false, old: false, ...o } as HumanColors,
        { x: X + (i - 3.5) * 0.86, y: 0, z: Z + (i % 2) * 0.55 },
        (3.5 - i) * 0.06,
      );
    });
    const P2 = [
      POSES.idle,
      POSES.agitated,
      POSES.converse,
      POSES.idle,
      pose({ shLx: -0.5, elL: -1.2, shLz: 0.5 }),
      POSES.idle,
      POSES.holdPhone,
      POSES.idle,
    ];
    all.forEach((a, i) => {
      a.face = expr(faces[i]!, 0);
      a.act = () => a.ease(P2[i]!, 5);
    });
    run(s, all, (_t, cam) => look(cam, [X, 1.5, Z + 6.6], [X, 0.85, Z], 38));
  },
};
