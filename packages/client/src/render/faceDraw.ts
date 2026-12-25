/** The drawn features, laid out fresh for every picture from the actor's controls: nothing snaps. */
import type { ActorFrame } from './faceActing';
import { MOUTH_Y } from './faceBend';
import type { Torn } from './faceTorn';

const INK = '#17100d';
const BLOOD = '#8e0f12';
const U = 1600;
const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const sm = (a: number, b: number, x: number) => {
  const k = clamp((x - a) / (b - a));
  return k * k * (3 - 2 * k);
};
/** More than this much of a mouth or an eye shot away, and none of it is drawn. */
const GONE = 0.55;
type Pt = [number, number];
export type FaceStyle = {
  fem?: boolean;
  old?: boolean;
  brow?: string;
  browW?: number;
  dark?: boolean;
  /** One buck tooth hanging out of the resting grin. */
  tooth?: boolean;
};
/** A wound on or by the face, in the head's own units: it runs, and the run bends with the skin. */
export type Bleed = {
  x: number;
  y: number;
  /** Seconds since the round went in. */
  age: number;
  /** Which way is down on this head just now (it may be lying on its side). */
  dx: number;
  dy: number;
  k: number;
  /** How big the hole itself is: a run starts at its lip. */
  r: number;
};
const px = (x: number) => (0.5 + x / 0.2) * 320;
const py = (y: number) => (0.5 - (y - 0.16) / 0.24) * 384;

export function drawFace(
  g: CanvasRenderingContext2D,
  a: ActorFrame,
  st: FaceStyle,
  rubber: number,
  blood?: {
    runs: readonly Bleed[];
    /** Blood in the mouth, 0 to 1. */
    mouth: number;
    /** What is gone altogether. */
    torn?: Torn | null;
    /** Hit by the mouth with something bigger than one handgun round. */
    big?: boolean;
  },
) {
  const k = g.canvas.width / 320;
  g.setTransform(k, 0, 0, k, 0, 0);
  g.clearRect(0, 0, 320, 384);
  g.lineCap = g.lineJoin = 'round';
  // On dark skin the ink gets a soft pale edge, as today's faces have.
  g.shadowColor = st.dark ? 'rgba(255,226,195,.55)' : 'transparent';
  g.shadowBlur = st.dark ? 2 * k : 0;
  const fold = st.dark ? '#3a1d14' : '#8a4a34';
  const ell = (x: number, y: number, rx: number, ry: number, c: string) => {
    g.fillStyle = c;
    g.beginPath();
    g.ellipse(px(x), py(y), Math.max(0, rx * U), Math.max(0, ry * U), 0, 0, 7);
    g.fill();
  };
  /** A stroke that swells in the middle, like a brush. */
  const brush = (p: [Pt, Pt, Pt], w: number, c = INK, tail = 0.45, alpha = 1) => {
    if (alpha < 0.01 || w <= 0) return;
    g.globalAlpha = alpha;
    g.fillStyle = c;
    g.beginPath();
    const n = 18;
    const at = (q: number): Pt => {
      const u = 1 - q;
      return [
        px(u * u * p[0][0] + 2 * u * q * p[1][0] + q * q * p[2][0]),
        py(u * u * p[0][1] + 2 * u * q * p[1][1] + q * q * p[2][1]),
      ];
    };
    for (const s of [1, -1])
      for (let i = 0; i <= n; i++) {
        const q = s > 0 ? i / n : 1 - i / n;
        const [x, y] = at(q),
          [x2, y2] = at(Math.min(1, q + 0.01)),
          [x1, y1] = at(Math.max(0, q - 0.01));
        const l = Math.hypot(x2 - x1, y2 - y1) || 1;
        const h = w * U * 0.5 * (tail + (1 - tail) * Math.sin(Math.PI * q));
        g.lineTo(x - ((y2 - y1) / l) * h * s, y + ((x2 - x1) / l) * h * s);
      }
    g.fill();
    g.globalAlpha = 1;
  };

  const torn = blood?.torn;
  if (a.drunk > 0.03) {
    const b = g.createRadialGradient(px(0), py(0.124), 1, px(0), py(0.124), 0.036 * U);
    b.addColorStop(0, `rgba(214,58,58,${0.75 * clamp(a.drunk)})`);
    b.addColorStop(1, 'rgba(214,58,58,0)');
    g.fillStyle = b;
    g.fillRect(px(-0.036), py(0.16), 0.072 * U, 0.072 * U);
  }
  const gone = clamp(a.gone);
  for (const s of [1, -1]) {
    const lift = s > 0 ? a.bl : a.br,
      tilt = s > 0 ? a.tl : a.tr,
      op = Math.max(0, s > 0 ? a.el : a.er);
    const ex = s * 0.061,
      ey = 0.186;
    if (a.blush > 0.02) {
      const x = px(s * 0.066),
        y = py(0.134);
      const b = g.createRadialGradient(x, y, 1, x, y, 50);
      b.addColorStop(0, `rgba(232,70,58,${0.5 * clamp(a.blush)})`);
      b.addColorStop(1, 'rgba(222,71,48,0)');
      g.fillStyle = b;
      g.fillRect(x - 50, y - 50, 100, 100);
    }
    const big = (1.05 + 0.14 * a.pop * rubber) * (st.old ? 0.93 : 1);
    const white = clamp(Math.max(sm(0.98, 1.16, (a.el + a.er) / 2), a.white));
    const rx = 0.0175 * big,
      ry = 0.0245 * big;
    const wx = mix(rx, rx + 0.0085, white),
      wy = mix(ry, ry + 0.0065, white) * (1 + 0.12 * Math.max(0, op - 1));
    // The lids close over a round eye: the upper one falls past the middle, the cheek lifts the lower.
    const shut = clamp(1 - op / 0.94);
    const top = ey + mix(wy * 1.25, -0.006 + 0.012 * a.sq, sm(0, 1, shut));
    const low = ey - mix(wy * 1.3, wy * 0.42, clamp(a.sq) * 0.75) * mix(1, 0.6, shut);
    const arch = mix(0.011, mix(-0.008, 0.016, sm(0.3, 0.7, a.sq)), sm(0.45, 1, shut));
    const cut = () => {
      g.beginPath();
      g.moveTo(px(ex - 0.034), py(top - arch));
      g.quadraticCurveTo(px(ex), py(top + arch), px(ex + 0.034), py(top - arch));
      g.lineTo(px(ex + 0.034), py(low - 0.004));
      g.quadraticCurveTo(px(ex), py(low + 0.008 * a.sq), px(ex - 0.034), py(low - 0.004));
      g.closePath();
      g.clip();
    };
    if (shut < 0.97 && gone < 0.5) {
      g.save();
      cut();
      if (white > 0.02) {
        g.globalAlpha = sm(0.01, 0.12, white);
        ell(ex, ey, wx + 0.003, wy + 0.003, INK);
        ell(ex, ey, wx, wy, '#fff8e6');
        g.globalAlpha = 1;
      }
      const small = mix(1, 0.6 * a.pupil, white) * (a.pupil > 1 ? mix(a.pupil ** 0.5, 1, white) : 1);
      const sx = ex + a.gx * mix(0.009, 0.0115, white) - s * a.cross * mix(0.006, 0.0095, white),
        sy = ey + a.gy * mix(0.007, 0.0125, white);
      if (white > 0.02) {
        g.beginPath();
        g.ellipse(px(ex), py(ey), wx * U, wy * U, 0, 0, 7);
        if (white > 0.5) g.clip();
      }
      const charm = Math.max(a.star, a.heart);
      if (charm > 0.3) {
        // Stars or hearts, drawn as big as the eye allows.
        const R = 0.0205 * Math.min(1.25, charm);
        g.beginPath();
        if (a.heart >= a.star) {
          const y = ey - 0.002;
          g.moveTo(px(ex), py(y - R));
          for (const d of [1, -1])
            g.bezierCurveTo(
              px(ex + d * R * (d > 0 ? 1.5 : 0.45)),
              py(y + (d > 0 ? -0.05 : 1.45) * R),
              px(ex + d * R * (d > 0 ? 0.45 : 1.5)),
              py(y + (d > 0 ? 1.45 : -0.05) * R),
              px(ex),
              py(y + (d > 0 ? 0.45 : -1) * R),
            );
          g.fillStyle = '#e0323c';
        } else {
          for (let i = 0; i < 10; i++) {
            const q = (i * Math.PI) / 5 + 0.12 * Math.sin(a.t * 3 + s);
            const d = R * (i % 2 ? 0.48 : 1.08);
            g.lineTo(px(ex + d * Math.sin(q)), py(ey + d * Math.cos(q)));
          }
          g.fillStyle = '#f2b21b';
        }
        g.closePath();
        g.fill();
        g.strokeStyle = INK;
        g.lineWidth = 0.0032 * U;
        g.stroke();
      } else ell(sx, sy, rx * small, ry * small, INK);
      ell(
        sx - 0.005 * small,
        sy + 0.0085 * small,
        0.0056 * Math.sqrt(small),
        0.006 * Math.sqrt(small),
        '#fff',
      );
      if (a.pupil > 1.05) ell(sx + 0.006, sy - 0.008, 0.003, 0.0032, '#fff');
      g.restore();
    }
    if (gone >= 0.5) {
      // Out cold: crosses, drawn in as the eyes give up.
      const h = 0.0165 * sm(0.5, 0.95, gone);
      for (const d of [1, -1])
        brush(
          [
            [ex - h, ey + d * h],
            [ex, ey],
            [ex + h, ey - d * h],
          ],
          0.0085,
          INK,
          0.6,
        );
    }
    const lash = gone >= 0.5 ? 0 : sm(0.04, 0.22, shut);
    brush(
      [
        [ex - 0.027, top - arch * 0.75],
        [ex, top + arch * 0.85],
        [ex + 0.027, top - arch * 0.75],
      ],
      0.0078,
      INK,
      0.45,
      lash,
    );
    if (st.fem && gone < 0.5) {
      const y = mix(ey + wy * 0.55, top - arch * 0.75, sm(0.1, 0.6, shut));
      for (const j of [0, 1])
        brush(
          [
            [ex + s * (0.02 + j * 0.004), y + 0.003 - j * 0.007],
            [ex + s * (0.028 + j * 0.003), y + 0.006 - j * 0.007],
            [ex + s * (0.034 + j * 0.002), y + 0.013 - j * 0.009],
          ],
          0.0042,
          INK,
          0.3,
        );
    }
    brush(
      [
        [ex - 0.022, ey - 0.031],
        [ex, ey - 0.02 - 0.003 * a.sq],
        [ex + 0.022, ey - 0.031],
      ],
      0.0045,
      fold,
      0.3,
      sm(0.15, 0.5, a.sq),
    );
    if (st.old) {
      brush(
        [
          [ex - 0.018, ey - 0.036],
          [ex, ey - 0.043],
          [ex + 0.019, ey - 0.035],
        ],
        0.0035,
        fold,
        0.2,
        0.65,
      );
      for (const j of [0, 1])
        brush(
          [
            [s * 0.09, 0.19 - j * 0.011],
            [s * 0.096, 0.191 - j * 0.013],
            [s * 0.101, 0.194 - j * 0.016],
          ],
          0.003,
          fold,
          0.3,
          0.6 + 0.4 * clamp(a.sq),
        );
      brush(
        [
          [s * 0.035, 0.116],
          [s * (0.05 + 0.008 * a.smile), 0.1],
          [s * 0.051, 0.078],
        ],
        0.0042,
        fold,
        0.2,
        0.6,
      );
    }
    if (torn && (s > 0 ? torn.eyeL : torn.eyeR) > GONE) {
      // Shot out: no bits of an eye left hanging round the hole.
      g.globalCompositeOperation = 'destination-out';
      ell(ex, ey - 0.002, 0.037, 0.034, '#000');
      g.globalCompositeOperation = 'source-over';
    }
    const by = 0.2215 + (lift > 0 ? 0.0115 * Math.tanh(lift * 0.8) : 0.016 * lift);
    const w = (st.browW ?? 0.0145) * (1 + 0.12 * Math.max(0, -lift));
    brush(
      [
        [s * (0.03 - 0.005 * Math.max(0, -tilt)), by + tilt * 0.011],
        [s * 0.06, by + 0.0085 + lift * 0.0025 + 0.002 * tilt],
        [s * 0.094, by - tilt * 0.0105 - 0.002],
      ],
      w,
      st.brow ?? INK,
    );
    if (a.tear > 0.05) {
      const y = 0.158;
      brush(
        [
          [ex - 0.017, y],
          [ex, y - 0.006],
          [ex + 0.017, y],
        ],
        0.006,
        '#83cff4',
        0.3,
        clamp(a.tear),
      );
      const f = (a.t * 0.55 + (s > 0 ? 0.45 : 0)) % 1;
      const ty = mix(0.154, 0.085, f * f);
      if (a.tear > 0.55) ell(ex + s * 0.012, ty, 0.0042 * sm(0, 0.15, f), 0.0065 * sm(0, 0.15, f), '#8fd6fa');
    }
  }
  if (a.sweat > 0.2) {
    const f = (a.t * 0.4) % 1;
    g.globalAlpha = clamp(a.sweat) * sm(0, 0.1, f) * (1 - sm(0.85, 1, f));
    const y = mix(0.24, 0.17, f * f);
    ell(0.0905, y, 0.0042, 0.0075, '#86cdee');
    ell(0.0895, y + 0.002, 0.0014, 0.0026, '#fff');
    g.globalAlpha = 1;
  }
  if (a.vein > 0.1) {
    // It stands out on the side of the forehead, and beats.
    const v = clamp(a.vein, 0, 1.4);
    for (const [x, y, h] of [
      [0.028, 0.246, 1],
      [0.037, 0.238, -1],
    ] as const)
      brush(
        [
          [x - 0.011 * v, y + 0.008 * h * v],
          [x + 0.001 * h, y + 0.001 * h],
          [x + 0.011 * v, y + 0.006 * h * v],
        ],
        0.0052 * v,
        '#a32c2c',
        0.35,
        clamp(a.vein * 1.4),
      );
  }
  if (a.snot > 0.08) {
    const n = clamp(a.snot),
      x = -0.009,
      y = 0.115;
    const len = 0.02 * n * (1 + 0.25 * Math.sin(a.t * 2.1));
    g.globalAlpha = clamp(n * 2) * 0.9;
    ell(x, y - len * 0.5, 0.0032, len * 0.55, '#b9d59a');
    ell(x, y - len, 0.0045, 0.0052, '#b9d59a');
    ell(x - 0.0012, y - len + 0.001, 0.0012, 0.0016, '#fff');
    g.globalAlpha = 1;
  }
  // Frown lines, brow lines, wrinkled nose.
  const frown = sm(0.2, 0.9, -(a.tl + a.tr) / 2 - (a.bl + a.br) * 0.25);
  for (const s of [1, -1]) {
    brush(
      [
        [s * 0.009, 0.224],
        [s * 0.012, 0.214],
        [s * 0.008, 0.204],
      ],
      0.0045,
      fold,
      0.3,
      frown,
    );
    brush(
      [
        [s * 0.006, 0.166 + 0.004 * a.nose],
        [s * 0.016, 0.172],
        [s * 0.024, 0.163],
      ],
      0.0045,
      fold,
      0.3,
      sm(0.15, 0.7, a.nose),
    );
  }
  const up = sm(0.55, 1.1, (a.bl + a.br) / 2) + (st.old ? 0.35 : 0);
  for (const j of [0, 1])
    brush(
      [
        [-0.05, 0.258 + j * 0.011],
        [0, 0.262 + j * 0.012],
        [0.05, 0.258 + j * 0.011],
      ],
      0.0035,
      fold,
      0.15,
      0.6 * clamp(up),
    );

  // Under the ink, so the eyes and mouth stay readable through it. No halo: painted underneath, it would
  // come out on top of the blood and turn it pink on dark skin.
  g.save();
  g.shadowColor = 'transparent';
  g.globalCompositeOperation = 'destination-over';
  for (const w of blood?.runs ?? []) {
    const far = w.r + 0.08 * w.k * (1 - Math.exp(-w.age / 2.2));
    for (const [side, len, wide] of [
      [-0.011, 0.6, 0.0065],
      [0.002, 1, 0.009],
      [0.013, 0.42, 0.005],
    ] as const) {
      const sx = w.x + side * w.dy,
        sy = w.y - side * w.dx;
      const ex = sx + w.dx * far * len,
        ey = sy + w.dy * far * len;
      g.strokeStyle = BLOOD;
      g.lineWidth = wide * U;
      g.beginPath();
      g.moveTo(px(sx), py(sy));
      g.quadraticCurveTo(px((sx + ex) / 2 + side * 0.3), py((sy + ey) / 2), px(ex), py(ey));
      g.stroke();
      ell(ex, ey, wide * 0.72, wide * 0.8, BLOOD);
    }
  }
  g.restore();
  /** Rubs the open holes out of the picture. */
  const rub = () => {
    if (!torn?.shapes.length) return;
    g.save();
    g.shadowColor = 'transparent';
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = g.strokeStyle = '#000';
    g.lineWidth = 0.004 * U;
    g.beginPath();
    for (const o of torn.shapes) {
      for (let i = 0; i < o.length; i += 2)
        if (i) g.lineTo(px(o[i]!), py(o[i + 1]!));
        else g.moveTo(px(o[0]!), py(o[1]!));
      g.closePath();
    }
    // The stroke joins the pieces up and rounds the corners off.
    g.fill();
    g.stroke();
    g.restore();
  };
  // One handgun's hole in the lips leaves a mouth that can still talk; a bigger one takes its share of it.
  const spared = !torn || !blood?.big;
  if (!spared && torn.mouth > GONE) return rub();
  if (spared) rub();

  // ---- the mouth: one outline that slides between every shape ----
  const L = a.lip;
  const talk = clamp(a.talk);
  const calm = 1 - 0.45 * talk * clamp(L.loud * 1.5); // speech pulls the expression back a little
  const round = clamp(L.round + a.pucker * 0.7 * calm);
  const half =
    0.036 *
    mix(a.wide, 1 + (a.wide - 1) * 0.7, talk) *
    (1 + 0.2 * L.wide - 0.46 * round) *
    (1 + 0.1 * clamp(a.smile));
  const cx = 0.006 * a.slant + 0.017 * Math.tanh(a.side);
  const curve = a.smile * 0.0165 * mix(1, 0.8, talk);
  const slant = a.slant * 0.0065;
  const free = 1 - clamp(L.shut);
  const gapAt =
    clamp(L.open * 0.62 + L.jaw * 0.55 + a.open * calm * (1 - 0.5 * talk * (1 - L.open)), 0, 1.5) * free;
  const grit = clamp(a.clench - L.open * 0.8) * free;
  const gap = Math.max(gapAt * (1 - 0.35 * rubber), grit * 0.42) * (1 - 0.7 * clamp(L.bite));
  const y = MOUTH_Y + 0.002 + 0.0015 * L.shut;
  const l: Pt = [cx - half, y + curve * 0.7 - slant],
    r: Pt = [cx + half, y + curve * 0.7 + slant];
  const sneer = a.sneer * 0.009;
  const part = sm(0, 0.3, gap);
  const hi = y - curve * mix(1.3, curve > 0 ? 0.5 : 1.5, part) + 0.017 * gap + 0.004 * L.wide * gap;
  const lo = y - curve * mix(1.3, curve > 0 ? 1.6 : 0.6, part) - 0.056 * gap - 0.006 * round * gap;
  // Round mouths are round: the corners fill out as the lips purse.
  const c1 = mix(0.26, -0.02, round),
    c2 = mix(0.12, -0.04, round);
  const outline = () => {
    g.beginPath();
    g.moveTo(px(l[0]), py(l[1]));
    g.bezierCurveTo(
      px(mix(l[0], cx, c1)),
      py(hi + Math.max(0, -sneer) + (a.slant < 0 ? sneer : 0)),
      px(mix(r[0], cx, c1)),
      py(hi + (a.slant >= 0 ? sneer : 0)),
      px(r[0]),
      py(r[1]),
    );
    g.bezierCurveTo(px(mix(r[0], cx, c2)), py(lo), px(mix(l[0], cx, c2)), py(lo), px(l[0]), py(l[1]));
    g.closePath();
  };
  if (st.fem) {
    // Lips: the same outline, a size up, in lip colour.
    outline();
    g.strokeStyle = st.old ? '#b4574f' : '#c04a50';
    g.lineWidth = (0.0155 - 0.003 * L.wide + 0.004 * round) * U * (0.85 + 0.15 * free);
    g.stroke();
  }
  outline();
  g.fillStyle = '#3a1119';
  g.fill();
  const inside = sm(0.02, 0.12, gap);
  if (inside > 0.01) {
    g.save();
    outline();
    g.clip();
    g.shadowColor = 'transparent';
    g.globalAlpha = inside;
    // Tongue: low and back, up behind the teeth on L and TH, out when it is stuck out.
    const tg = clamp(L.tongue * 0.9);
    ell(
      cx + 0.002,
      mix(lo + 0.015 * gap, hi - 0.017 * gap - 0.006, tg * 0.6),
      half * mix(0.72, 0.46, tg),
      0.022 * gap + 0.003,
      '#d9636f',
    );
    g.fillStyle = '#fff6e0';
    const th = mix(0.006 + 0.003 * L.wide + 0.004 * L.teeth, 0.014, grit);
    const mid = (hi * 3 + (l[1] + r[1]) / 2) / 4; // where the curve really tops out
    g.fillRect(px(l[0]), py(mid + 0.02), half * 2 * U, (0.02 + th) * U);
    const lowMid = (lo * 3 + (l[1] + r[1]) / 2) / 4;
    const both = Math.max(grit, L.teeth * 0.75 * (1 - round * 0.5));
    if (both > 0.05) {
      const reach = Math.min(
        Math.max(0.004, mid - th - lowMid),
        mix(0.002, 0.024, both) * (1 - 0.65 * sm(0.4, 0.75, gap)),
      );
      g.fillRect(px(l[0]), py(lowMid + reach), half * 2 * U, 0.04 * U);
    }
    if (grit > 0.1) {
      g.globalAlpha = grit * inside * (1 - sm(0.45, 0.7, gap));
      g.strokeStyle = '#a8907a';
      g.lineWidth = 0.0016 * U;
      for (let x = -4; x <= 4; x++) {
        g.beginPath();
        g.moveTo(px(cx + x * 0.011), py(mid + 0.02));
        g.lineTo(px(cx + x * 0.011), py(lowMid - 0.02));
        g.stroke();
      }
      g.beginPath();
      g.moveTo(px(l[0]), py(mid - th));
      g.lineTo(px(r[0]), py(mid - th));
      g.stroke();
    }
    g.globalAlpha = 1;
    g.restore();
  }
  outline();
  g.strokeStyle = INK;
  g.lineWidth = mix(0.0075, 0.006, inside) * U * (1 + 0.15 * L.shut);
  g.stroke();
  if (st.tooth && !talk && inside < 0.4 && a.smile > 0.25 && gone < 0.3) {
    g.fillStyle = '#fffbe8';
    g.strokeStyle = INK;
    g.lineWidth = 0.003 * U;
    g.globalAlpha = sm(0.25, 0.4, a.smile);
    g.beginPath();
    g.roundRect(px(cx - 0.014), py((lo * 3 + (l[1] + r[1]) / 2) / 4 - 0.001), 0.019 * U, 0.021 * U, 3);
    g.fill();
    g.stroke();
    g.globalAlpha = 1;
  }
  if (blood && blood.mouth > 0.02) {
    // Out of the corner that hangs, so it moves with every word.
    const e = a.slant > 0 ? l : r,
      out = Math.sign(e[0] - cx);
    const k = clamp(blood.mouth);
    brush(
      [
        [e[0] - out * 0.004, e[1]],
        [e[0] + out * 0.003, e[1] - 0.02 * k],
        [e[0] + out * 0.001, e[1] - 0.046 * k],
      ],
      0.0085,
      BLOOD,
      0.55,
    );
    ell(e[0] + out * 0.001, e[1] - 0.046 * k, 0.0042, 0.005, BLOOD);
    if (inside > 0.1) {
      g.save();
      outline();
      g.clip();
      g.globalAlpha = 0.55 * k * inside;
      g.fillStyle = BLOOD;
      g.fillRect(px(l[0]), py(hi + 0.02), half * 2 * U, 0.12 * U);
      g.restore();
    }
  }
  // F and V, or a bitten lip: top teeth on the bottom lip.
  const nip = clamp(Math.max(L.bite, a.bite * (1 - talk)));
  if (nip > 0.04) {
    g.globalAlpha = nip;
    g.fillStyle = '#fff6e0';
    g.strokeStyle = INK;
    g.lineWidth = 0.003 * U;
    const ww = half * 0.95,
      yy = (hi * 3 + (l[1] + r[1]) / 2) / 4;
    g.beginPath();
    g.roundRect(px(cx - ww / 2), py(yy), ww * U, 0.0105 * U * (0.5 + 0.5 * nip), 4);
    g.fill();
    g.stroke();
    g.globalAlpha = 1;
  }
  if (a.tongue > 0.05 && !talk) {
    const o = clamp(a.tongue) * sm(0.05, 0.3, gap);
    ell(cx + 0.012, lo + 0.006 - 0.012 * o, 0.0135 * o, 0.017 * o, INK);
    ell(cx + 0.012, lo + 0.0065 - 0.012 * o, 0.011 * o, 0.0145 * o, '#ec7484');
    brush(
      [
        [cx + 0.012, lo + 0.012],
        [cx + 0.0125, lo],
        [cx + 0.012, lo - 0.014],
      ],
      0.002,
      '#b8485a',
      0.3,
      o,
    );
  }
  const dim = Math.max(sm(0.4, 0.8, a.smile), 0.7 * L.wide * talk, 0.6 * L.shut * talk);
  for (const e of [l, r]) {
    const s = Math.sign(e[0] - cx);
    brush(
      [
        [e[0] + s * 0.004, e[1] + 0.009],
        [e[0] + s * 0.009, e[1]],
        [e[0] + s * 0.005, e[1] - 0.008],
      ],
      0.0045,
      INK,
      0.3,
      dim,
    );
  }
  // A lip under it all, so a shut mouth still looks pressed.
  brush(
    [
      [cx - half * 0.35, lo - 0.013],
      [cx, lo - 0.0165],
      [cx + half * 0.35, lo - 0.013],
    ],
    0.004,
    fold,
    0.2,
    0.5 + 0.3 * L.shut,
  );
  if (!spared) rub();
}
