// PREVIEW ONLY: ordinary dogs in the game's flat-colour look. One sculpted skin per pose, small dark eyes, real proportions. +z forward, metres.
import * as THREE from 'three';
import { cone, ell, leaf, field, skinField, type Prim, type V } from './k9Sculpt';
import { toonUnique } from '../render/style';
export type Kind = 'shepherd' | 'lab' | 'beagle' | 'puppy';
type Pt = { x: number; y: number; z: number; ny: number; nz: number; nx: number };
type Part = Prim & { col: (p: Pt, l: THREE.Vector3) => number; inv?: THREE.Matrix4 };
type Spec = {
  base: number;
  dark: number;
  light: number;
  ear: number;
  earIn: number;
  head: number;
  snout: number;
  wide: number;
  leg: number;
  fat: number;
  thick: number;
  ears: 'up' | 'flop' | 'long' | 'half';
  tail: 'low' | 'out' | 'up';
  size: number;
};
const SPEC: Record<Kind, Spec> = {
  shepherd: {
    base: 0xa8703c,
    dark: 0x2e231b,
    light: 0xc39a68,
    ear: 0x3a2a1e,
    earIn: 0xb08468,
    head: 1.3,
    snout: 1,
    wide: 1,
    leg: 1,
    fat: 1,
    thick: 1.12,
    ears: 'up',
    tail: 'low',
    size: 1,
  },
  lab: {
    base: 0xcfa868,
    dark: 0xc0945a,
    light: 0xdcc090,
    ear: 0xb98a4e,
    earIn: 0xb98a4e,
    head: 1.34,
    snout: 0.88,
    wide: 1.2,
    leg: 0.95,
    fat: 1.12,
    thick: 1.22,
    ears: 'flop',
    tail: 'out',
    size: 0.97,
  },
  beagle: {
    base: 0xa8683a,
    dark: 0x2b2320,
    light: 0xe0d8cc,
    ear: 0x94562c,
    earIn: 0x94562c,
    head: 1.42,
    snout: 0.85,
    wide: 1.08,
    leg: 0.72,
    fat: 1.04,
    thick: 1.16,
    ears: 'long',
    tail: 'up',
    size: 0.88,
  },
  puppy: {
    base: 0xa8703c,
    dark: 0x33271e,
    light: 0xc39a68,
    ear: 0x3a2a1e,
    earIn: 0xb08468,
    head: 1.62,
    snout: 0.72,
    wide: 1.12,
    leg: 0.68,
    fat: 1.05,
    thick: 1.4,
    ears: 'half',
    tail: 'low',
    size: 0.86,
  },
};
const patch = () => {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#16223f';
  g.fillRect(0, 0, 256, 128);
  g.strokeStyle = '#c8a83c';
  g.lineWidth = 9;
  g.strokeRect(8, 8, 240, 112);
  g.fillStyle = '#e8e8e8';
  g.font = 'bold 84px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('K9', 128, 70);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};
const cache = new Map<string, THREE.Group>();
export function realDog(
  kind: Kind,
  pose: 'stand' | 'sit' = 'stand',
  ink = 0,
  res = 0.0062,
  turn = 0,
): THREE.Group {
  const id = [kind, pose, ink, res, turn].join();
  if (cache.has(id)) return cache.get(id)!.clone();
  const s = SPEC[kind],
    root = new THREE.Group(),
    T = s.thick,
    F = s.fat,
    Lg = s.leg,
    sit = pose === 'sit';
  const drop = 0.43 * (1 - Lg);
  const Y = (y: number) => (y > 0.43 ? y - drop : y * Lg); // shorter legs, same body
  const parts: Part[] = [];
  const pt = (p: Prim, col: Part['col']) => parts.push({ ...p, col });
  // --- body ---
  const A: V = sit ? [0, 0.17, -0.17] : [0, Y(0.475), -0.2],
    B: V = sit ? [0, 0.17 + 0.27, 0.055] : [0, Y(0.465), 0.15];
  const ax = new THREE.Vector3(...B).sub(new THREE.Vector3(...A)),
    len = ax.length();
  ax.normalize();
  const up = new THREE.Vector3(0, ax.z, -ax.y);
  const on = (t: number, u: number, x = 0): V => [
    x,
    A[1] + ax.y * len * t + up.y * u,
    A[2] + ax.z * len * t + up.z * u,
  ];
  const ang = -Math.atan2(ax.y, ax.z);
  const body: Part['col'] = (p) => {
    const r = new THREE.Vector3(0, p.y - A[1], p.z - A[2]),
      t = r.dot(ax) / len,
      u = r.dot(up);
    if (kind === 'lab') return u < -0.075 ? s.light : s.base;
    if (kind === 'beagle') return t > 1.12 || u < -0.045 ? s.light : u > -0.02 && t > -0.05 ? s.dark : s.base;
    return u > 0.018 - Math.abs(t - 0.45) * 0.03 && t < 1.12 ? s.dark : u < -0.085 ? s.light : s.base;
  };
  const e0 = parts.length;
  pt(ell('b', on(0.95, -0.03), [0.092 * F, 0.132 * F, 0.15], 0.05, [ang, 0, 0]), body);
  pt(ell('b', on(0.5, 0.0), [0.083 * F, 0.1 * F, 0.17], 0.06, [ang, 0, 0]), body);
  pt(ell('b', on(0.02, 0.0), [0.084 * F, 0.098 * F, 0.11], 0.06, [ang, 0, 0]), body);
  const torso = parts.slice(e0);
  // --- neck and head ---
  const H = sit ? new THREE.Vector3(0, 0.635, 0.145) : new THREE.Vector3(0, Y(0.7), 0.325);
  const nb = on(0.92, 0.045);
  pt(cone('n', nb, [0, H.y - 0.03, H.z - 0.03], 0.086 * F, 0.054 * s.head, 0.05), (p) =>
    kind === 'beagle'
      ? p.nz > 0.35
        ? s.light
        : p.nz < -0.1
          ? s.dark
          : s.base
      : kind === 'lab'
        ? s.base
        : p.nz < -0.45
          ? s.dark
          : p.nz > 0.7
            ? s.light
            : s.base,
  );
  const M = new THREE.Matrix4().compose(
      H,
      new THREE.Quaternion().setFromEuler(new THREE.Euler(sit ? 0.08 : 0.1, turn, 0, 'YXZ')),
      new THREE.Vector3(s.head, s.head, s.head),
    ),
    I = M.clone().invert();
  const v = new THREE.Vector3();
  const hp = (p: Prim, col: Part['col']) => {
    const d = p.d;
    parts.push({
      ...p,
      k: p.k * s.head,
      inv: I,
      col,
      d: (x, y, z) => {
        v.set(x, y, z).applyMatrix4(I);
        return d(v.x, v.y, v.z) * s.head;
      },
    });
  };
  const W = s.wide,
    sn = s.snout,
    zt = 0.062 + 0.088 * sn; // muzzle tip
  const shep = kind === 'shepherd' || kind === 'puppy';
  const face: Part['col'] = (_p, l) => {
    if (shep) {
      const ax2 = Math.abs(l.x);
      if (l.z > 0.052 && l.y < 0.018 && (ax2 < 0.03 || l.z > 0.075)) return l.y < -0.047 ? s.light : s.dark;
      if (l.y > 0.04 && l.z < 0.045) return s.dark;
      if (ax2 > 0.04 && l.y < -0.005) return s.light;
      return s.base;
    }
    if (kind === 'beagle')
      return l.z > 0.066 || (Math.abs(l.x) < 0.011 && l.z > 0.0) || l.y < -0.04 ? s.light : s.base;
    return l.z > 0.075 && l.y < -0.02 ? s.light : s.base;
  };
  hp(ell('h', [0, 0, 0], [0.064 * W, 0.057, 0.071], 0.03), face);
  for (const q of [1, -1]) hp(ell('h', [q * 0.034 * W, -0.021, 0.022], [0.031, 0.032, 0.042], 0.03), face);
  hp(cone('h', [0, -0.02, 0.045], [0, -0.024, zt - 0.02], 0.037 * W, 0.0275 * W, 0.022), face);
  hp(cone('h', [0, -0.043, 0.04], [0, -0.043, zt - 0.03], 0.024 * W, 0.0185 * W, 0.012), face);
  // --- ears ---
  for (const q of [1, -1]) {
    const ec: Part['col'] = (p, l) => {
      const t = l.y - 0.034;
      const u = Math.abs(l.x - q * (0.04 * W + t * 0.24));
      return p.nz > 0.2 && t > 0.014 && u < 0.019 * (1 - (t / 0.092) ** 1.5) ? s.earIn : s.ear;
    };
    const stand = s.ears === 'up' || (s.ears === 'half' && q > 0);
    if (stand)
      hp(
        leaf(
          'h',
          [q * 0.04 * W, 0.034, -0.012],
          [q * 0.24, 1, -0.02],
          [q * 0.35, 0, 1],
          0,
          0.088,
          (t) => 0.033 * Math.max(0, 1 - (t / 0.1) ** 1.6) + 0.001,
          0.0062,
          0.012,
        ),
        ec,
      );
    else if (s.ears === 'half') {
      hp(
        leaf(
          'h',
          [q * 0.04 * W, 0.034, -0.012],
          [q * 0.4, 1, 0.05],
          [q * 0.35, 0, 1],
          0,
          0.045,
          () => 0.029,
          0.0062,
          0.012,
        ),
        () => s.ear,
      );
      hp(
        leaf(
          'h',
          [q * 0.06 * W, 0.078, -0.006],
          [q * 0.35, -0.55, 0.75],
          [q * 0.2, 0.75, 0.5],
          0,
          0.052,
          (t) => 0.029 * Math.sqrt(Math.max(0, 1 - (t / 0.056) ** 2)) + 0.003,
          0.0062,
          0.01,
        ),
        () => s.ear,
      );
    } else {
      const L = s.ears === 'long' ? 0.105 : 0.072,
        w = s.ears === 'long' ? 0.034 : 0.031,
        hy = s.ears === 'long' ? 0.02 : 0.034;
      hp(
        cone('h', [q * 0.044 * W, hy, -0.008], [q * 0.064 * W, hy, -0.004], 0.013, 0.013, 0.014),
        () => s.ear,
      );
      hp(
        leaf(
          'h',
          [q * 0.068 * W, hy + 0.004, -0.004],
          [q * 0.13, -1, 0.14],
          [q, 0.12, 0.25],
          0,
          L,
          (t) =>
            w *
              (0.62 + 0.38 * Math.sin((t / L) * Math.PI * 0.75)) *
              Math.sqrt(Math.max(0, 1 - (t / (L * 1.06)) ** 5)) +
            0.003,
          0.0068,
          0.012,
        ),
        () => s.ear,
      );
    }
  }
  // --- legs ---
  const sock =
    (y0: number): Part['col'] =>
    (p) =>
      kind === 'beagle' ? (p.y < 0.24 ? s.light : s.base) : p.y < y0 ? s.light : s.base;
  for (const q of [1, -1]) {
    const x = q * 0.066 * (0.6 + 0.4 * F) + q * 0.006;
    if (sit) {
      const sh = on(0.93, -0.055, x);
      pt(cone('l', sh, [x, 0.22, 0.105], 0.058 * T, 0.036 * T, 0.03), sock(0.2));
      pt(cone('l', [x, 0.22, 0.105], [x, 0.05, 0.115], 0.034 * T, 0.0255 * T, 0.02), sock(0.2));
      pt(ell('l', [x, 0.024, 0.138], [0.032 * T, 0.025, 0.046 * T], 0.02), sock(0.2));
      const hx = q * (0.075 * F + 0.012);
      pt(ell('l', [hx, 0.125, -0.115], [0.054 * T, 0.098, 0.105], 0.035, [0.35, 0, 0]), sock(0.03));
      pt(cone('l', [hx * 1.15, 0.04, -0.12], [hx * 1.25, 0.03, 0.02], 0.027 * T, 0.024 * T, 0.03), sock(0.2));
      pt(ell('l', [hx * 1.28, 0.024, 0.045], [0.031 * T, 0.024, 0.045 * T], 0.02), sock(0.2));
    } else {
      pt(
        cone('l', [x * 1.02, Y(0.45), 0.165], [x * 1.12, Y(0.3), 0.135], 0.058 * T, 0.036 * T, 0.03),
        sock(0.2),
      );
      pt(
        cone('l', [x * 1.12, Y(0.3), 0.135], [x * 1.1, Y(0.06), 0.15], 0.034 * T, 0.0245 * T, 0.02),
        sock(0.2),
      );
      pt(ell('l', [x * 1.1, 0.024, 0.172], [0.031 * T, 0.0245, 0.044 * T], 0.02), sock(0.2));
      pt(
        cone('l', [x, Y(0.46), -0.2], [x * 1.18, Y(0.31), -0.15], 0.083 * (0.5 + 0.5 * T), 0.05 * T, 0.035),
        sock(0.2),
      );
      pt(
        cone('l', [x * 1.18, Y(0.31), -0.15], [x * 1.12, Y(0.165), -0.262], 0.046 * T, 0.025 * T, 0.025),
        sock(0.2),
      );
      pt(
        cone('l', [x * 1.12, Y(0.165), -0.262], [x * 1.1, 0.045, -0.24], 0.0255 * T, 0.0225 * T, 0.015),
        sock(0.2),
      );
      pt(ell('l', [x * 1.1, 0.024, -0.215], [0.03 * T, 0.0245, 0.043 * T], 0.02), sock(0.2));
    }
  }
  // --- tail ---
  const tp: V[] = sit
    ? [
        [0, 0.1, -0.25],
        [0.03, 0.045, -0.34],
        [0.12, 0.034, -0.42],
        [0.2, 0.03, -0.42],
      ]
    : s.tail === 'low'
      ? [on(-0.22, 0.045), [0, A[1] - 0.05, -0.345], [0, A[1] - 0.17, -0.385], [0, A[1] - 0.235, -0.43]]
      : s.tail === 'out'
        ? [on(-0.2, 0.04), [0, A[1] + 0.05, -0.37], [0, A[1] + 0.09, -0.44], [0, A[1] + 0.15, -0.5]]
        : [on(-0.2, 0.05), [0, A[1] + 0.12, -0.325], [0, A[1] + 0.2, -0.34], [0, A[1] + 0.27, -0.315]];
  const tr =
    kind === 'lab'
      ? [0.036, 0.03, 0.022, 0.012]
      : kind === 'beagle'
        ? [0.027, 0.023, 0.019, 0.012]
        : [0.034, 0.039, 0.036, 0.014];
  for (let i = 0; i < 3; i++)
    pt(cone('t', tp[i]!, tp[i + 1]!, tr[i]!, tr[i + 1]!, 0.02), () =>
      kind === 'lab' ? s.base : kind === 'beagle' ? (i === 2 ? s.light : s.dark) : i === 0 ? s.base : s.dark,
    );
  // Names for the skeleton (k9Rig.ts): body, neck, head, then each leg from the top down, then the tail.
  if (kind === 'puppy' && !sit) {
    const leg = (q: string) => ['fa', 'fb', 'fc', 'ha', 'hb', 'hc', 'hd'].map((n) => n + q);
    const names = [
      'chest',
      'spine',
      'pelvis',
      'neck',
      ...Array<string>(7).fill('head'),
      'ear',
      ...leg('L'),
      ...leg('R'),
      't0',
      't1',
      't2',
    ];
    parts.forEach((p, i) => (p.bone = names[i]!));
  }
  // --- one skin ---
  const f = field(parts);
  const sk = skinField(f, [-0.2, -0.01, -0.55], [0.26, 0.95, 0.56], res);
  const mk = (sk2: { pos: number[]; nor: number[]; idx: number[] }, col?: number[]) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(sk2.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(sk2.nor, 3));
    if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(sk2.idx);
    return g;
  };
  const cols: number[] = [],
    c = new THREE.Color(),
    cs = new THREE.Color(),
    l = new THREE.Vector3();
  for (let i = 0; i < sk.pos.length; i += 3) {
    const p: Pt = {
      x: sk.pos[i]!,
      y: sk.pos[i + 1]!,
      z: sk.pos[i + 2]!,
      nx: sk.nor[i]!,
      ny: sk.nor[i + 1]!,
      nz: sk.nor[i + 2]!,
    };
    l.set(p.x, p.y, p.z).applyMatrix4(I);
    const ds = parts.map((q) => q.d(p.x, p.y, p.z)),
      m = Math.min(...ds);
    let w = 0;
    cs.setRGB(0, 0, 0);
    ds.forEach((d, j) => {
      const e = Math.exp(-(d - m) * 700);
      if (e < 0.02) return;
      c.set(parts[j]!.col(p, l));
      cs.r += c.r * e;
      cs.g += c.g * e;
      cs.b += c.b * e;
      w += e;
    });
    cols.push(cs.r / w, cs.g / w, cs.b / w);
  }
  const inkM = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: `void main(){ vec4 p = modelViewMatrix*vec4(position,1.); p.xyz += normalize(normalMatrix*normal)*${ink.toFixed(5)}; gl_Position = projectionMatrix*p; }`,
    fragmentShader: 'void main(){ gl_FragColor = vec4(0.03,0.035,0.06,1.); }',
  });
  const add = (g: THREE.BufferGeometry, m: THREE.Material, line = false, par: THREE.Object3D = root) => {
    const o = new THREE.Mesh(g, m);
    o.castShadow = true;
    par.add(o);
    if (line && ink) par.add(new THREE.Mesh(g, inkM));
    return o;
  };
  const skin = add(
    mk(sk, cols),
    toonUnique({
      color: ink ? 0xffffff : new THREE.Color(0.42, 0.42, 0.42),
      raw: true,
      smooth: true,
      vertexColors: true,
    }),
    true,
  );
  // --- vest: the body's own shape, a little bigger ---
  const tf = field([...torso, ...parts.filter((p) => p.bone === 'n' || p.bone === 'neck')]);
  const cut = (x: number, y: number, z: number) => {
    const r = (y - A[1]) * ax.y + (z - A[2]) * ax.z;
    // The young shepherd's vest covers only his back and sides, so nothing blue shows under him when he sits.
    const under = kind === 'puppy' ? -0.055 - ((y - A[1]) * up.y + (z - A[2]) * up.z) : -1;
    return Math.max(tf(x, y, z) - 0.0125, len * 0.32 - r, r - len * 0.86, under);
  };
  const vs = skinField(cut, [-0.16, -0.01, -0.35], [0.16, 0.8, 0.36], res);
  const vest = add(mk(vs), toonUnique({ color: 0x27407c, raw: true, smooth: true }), true);
  const cloth = [vest];
  const pm = new THREE.MeshLambertMaterial({ map: patch() });
  for (const q of [1, -1]) {
    const g = new THREE.PlaneGeometry(0.105, 0.0525, 10, 6),
      p = g.attributes.position!;
    for (let i = 0; i < p.count; i++) {
      const o = on(0.6, 0.022 + p.getY(i), 0),
        k = (p.getX(i) * -q) / len;
      const y = o[1] + ax.y * len * k,
        z = o[2] + ax.z * len * k;
      let x = 0.25;
      for (let n = 0; n < 40; n++) x -= Math.max(0, cut(x, y, z)) * 0.8;
      p.setXYZ(i, q * (x + 0.0022), y, z);
    }
    g.computeVertexNormals();
    cloth.push(add(g, pm));
  }
  // --- face details, in head space ---
  const head = new THREE.Group();
  head.applyMatrix4(M);
  root.add(head);
  const wv = new THREE.Vector3();
  const hf = (x: number, y: number, z: number) => {
    wv.set(x, y, z).applyMatrix4(M);
    return f(wv.x, wv.y, wv.z) / s.head;
  };
  const front = (x: number, y: number) => {
    let z = 0.24;
    for (let n = 0; n < 60; n++) z -= Math.max(0, hf(x, y, z)) * 0.8;
    return z;
  };
  const flat = (h: number) => toonUnique({ color: h, raw: true, smooth: true }),
    plain = (h: number) => new THREE.MeshBasicMaterial({ color: h });
  const nose = add(
    new THREE.SphereGeometry(1, 18, 12).scale(0.0165 * (0.6 + 0.4 * W), 0.0125, 0.0115),
    flat(0x15130f),
    false,
    head,
  );
  nose.position.set(0, -0.0095, zt + 0.0015);
  const ng = add(
    new THREE.SphereGeometry(1, 8, 6).scale(0.0045, 0.0018, 0.002),
    plain(0x9a9aa4),
    false,
    head,
  );
  ng.position.set(0.003, 0.0005, zt + 0.0095);
  const er = kind === 'puppy' ? 0.0138 : 0.0128;
  for (const q of [1, -1]) {
    const ex = q * 0.031 * (0.5 + 0.5 * W),
      ey = 0.0115,
      ez = front(ex, ey);
    const g = new THREE.Group();
    g.position.set(ex, ey, ez - er * 0.42);
    g.name = 'eye';
    g.rotation.y = q * 0.45;
    head.add(g);
    add(
      new THREE.SphereGeometry(1, 18, 14).scale(er * 1.22, er * 1.12, er * 0.86),
      plain(0x1a120d),
      false,
      g,
    );
    add(new THREE.SphereGeometry(er, 18, 14), plain(0x24140b), false, g);
    const gl = add(new THREE.SphereGeometry(er * 0.27, 10, 8), plain(0xffffff), false, g);
    gl.position.set(er * 0.3 - q * 0.45 * er * 0.3, er * 0.4, er * 0.8);
    // Eyebrow spots for shepherds.
    if (shep) {
      const bx = q * 0.027,
        by = 0.034;
      const b = add(
        new THREE.SphereGeometry(1, 12, 8).scale(0.0105, 0.0055, 0.004),
        flat(s.light),
        false,
        head,
      );
      b.position.set(bx, by, front(bx, by) - 0.0012);
      b.rotation.set(-0.6, q * 0.4, q * -0.25);
    }
  }
  // Mouth: a soft closed smile.
  const mp: THREE.Vector3[] = [];
  for (let i = -10; i <= 10; i++) {
    const a = i / 10,
      x = Math.sin(a * 1.45) * 0.031 * W;
    const z = zt - 0.013 - Math.abs(a) ** 1.6 * (zt - 0.013 - 0.068);
    const y = -0.0385 + Math.abs(a) ** 2.6 * 0.0125 - (1 - Math.abs(a)) * 0.0;
    const o = new THREE.Vector3(x || 1e-4, 0, z - (zt - 0.075)).normalize();
    let X = o.x * 0.12,
      Z = zt - 0.075 + o.z * 0.12;
    for (let n = 0; n < 50; n++) {
      const d = Math.max(0, hf(X, y, Z)) * 0.8;
      X -= o.x * d;
      Z -= o.z * d;
    }
    mp.push(new THREE.Vector3(X, y, Z));
  }
  add(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(mp), 40, 0.0016, 6),
    plain(shep ? 0x0c0907 : 0x4a2c1c),
    false,
    head,
  );
  root.scale.setScalar(s.size);
  const wrap = new THREE.Group();
  wrap.add(root);
  wrap.userData.rig = {
    parts,
    torso,
    skin,
    cloth,
    head,
    H,
    nb,
    A,
    B,
    on,
    tp,
    size: s.size,
    x: 0.066 * (0.6 + 0.4 * F) + 0.006,
    Y,
  };
  wrap.userData.tris = sk.idx.length / 3;
  cache.set(id, wrap);
  return wrap;
}
