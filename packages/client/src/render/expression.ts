import type { ExpressionCue, Face } from '@ci/sim';
import { LIP_H, LIP_W, mouthShape } from '../audio/mouthTrack';
import type { Eyes } from './attention';
import { shape, motion, accents } from './expressionStyles';

function smooth(v: number) {
  const x = Math.max(0, Math.min(1, v));
  return x * x * (3 - 2 * x);
}
const unit = (x: number) => Math.round(x * 16) / 16;
function sample(cue: ExpressionCue, t: number, carry = false) {
  const { name, from, until, finish } = cue;
  const d = Math.max(0.001, until - from),
    a = t - from;
  const rollOff =
    cue.release === undefined
      ? smooth((until - t) / Math.min(0.25, d * 0.24))
      : smooth((cue.release - t) / 0.85);
  const strength =
    (carry ? smooth(a / Math.min(motion[name][3], d * 0.36)) : 1) *
    rollOff *
    (cue.level === undefined ? 1 : 0.45 + 0.11 * cue.level);
  const turn = smooth((a / d - 0.36) * 4.6);
  const change = finish && Object.hasOwn(shape, finish) ? turn : 0;
  const next = change ? finish! : name;
  const lerp = (x: number, y: number) => x + (y - x) * change;
  const m = motion[name],
    n = motion[next];
  const effective = change > 0.5 ? next : name;
  const [pitch, yaw, roll] = [lerp(m[0], n[0]), lerp(m[1], n[1]), lerp(m[2], n[2])];
  const beat = Math.sin(Math.PI * turn);
  const angle = lerp(m[4], n[4]);
  const extra =
    effective === 'panicked'
      ? 0.035 * Math.sin(a * 12)
      : effective === 'trembling'
        ? 0.022 * Math.sin(a * 25)
        : effective === 'laughing'
          ? 0.089 * Math.sin(a * 18)
          : effective === 'amused'
            ? 0.055 * Math.sin(a * 17) * turn
            : effective === 'pleading'
              ? 0.065 * Math.sin(a * 8)
              : effective === 'alarmed'
                ? 0.14 * Math.sin(a * 11) * Math.exp(-a * 2)
                : 0;
  const shake =
    effective === 'disbelief'
      ? Math.sin(a * 8) * 0.105 * turn
      : effective === 'panicked'
        ? 0.11 * Math.sin(a * 12)
        : 0;
  const gesture = accents[effective];
  const phase = unit(Math.min(1, Math.max(0, a / d)));
  const pulse = unit(Math.sin(phase * Math.PI));
  const rapid =
    gesture === 'rapidBlink'
      ? Math.max(0, 1 - Math.min(Math.abs(phase - 0.25), Math.abs(phase - 0.5)) * 14)
      : 0;
  const twitch = gesture === 'tremble' ? Math.round(Math.sin(a * 28) * 3) : 0;
  const values = shape[name].map((v, i) => lerp(v, shape[next][i]!));
  return {
    name: effective,
    strength,
    turn,
    values,
    pulse,
    phase,
    rapid,
    twitch,
    gesture,
    pitch:
      strength *
      (pitch + extra + angle * (effective === 'sheepish' || effective === 'relieved' ? turn : beat)),
    yaw: strength * (yaw * (1 - 0.66 * turn) + shake),
    roll: strength * (roll + (effective === 'confused' ? angle * turn : 0)),
  };
}
export function performanceAt(cue: ExpressionCue | undefined, t: number, face?: Face) {
  if (
    !cue ||
    face === 'pain' ||
    face === 'out' ||
    !Object.hasOwn(motion, cue.name) ||
    t < cue.from ||
    t >= (cue.release ?? cue.until)
  )
    return;
  const k = smooth(
    (t - cue.from) / Math.min(motion[cue.name][3], Math.max(0.001, cue.until - cue.from) * 0.36),
  );
  const a = sample(cue, t);
  const b =
    cue.previous && k < 1 && Object.hasOwn(motion, cue.previous.name)
      ? sample(cue.previous, t, true)
      : undefined;
  const mix = (x: number, y = 0) => k * x + (1 - k) * y;
  const strength = mix(a.strength, b?.strength);
  // Interpolate the features, not whole pictures. Mouth motion stays tied to the current audio.
  const values = b
    ? a.values.map((v, i) => mix(v * a.strength, b.values[i]! * b.strength) / Math.max(0.0001, strength))
    : a.values;
  const style = b && k < 0.5 ? b : a;
  return {
    ...style,
    held: cue.held,
    /** The strength without its slow start: the live face winds up and arrives in its own time. */
    full: style.strength,
    values,
    strength: unit(strength),
    turn: unit(style.turn),
    pitch: mix(a.pitch, b?.pitch),
    yaw: mix(a.yaw, b?.yaw),
    roll: mix(a.roll, b?.roll),
    key: [
      cue.name,
      cue.finish,
      cue.level,
      b?.name,
      b?.phase,
      b?.strength,
      unit(k),
      unit(strength),
      unit(a.turn),
      a.phase,
      a.twitch,
    ].join('/'),
  };
}
export type Performance = NonNullable<ReturnType<typeof performanceAt>>;
export function act(neck: { rotation: { x: number; y: number; z: number } } | undefined, p?: Performance) {
  if (!neck || !p) return;
  neck.rotation.x += p.pitch;
  neck.rotation.y += p.yaw;
  neck.rotation.z += p.roll;
}
const ink = '#211415';
export function drawPerformance(
  g: CanvasRenderingContext2D,
  p: Performance,
  opening: number,
  eyes: Eyes,
  dark: boolean,
  /** Thinner, paler brows and lids that have come down over the eyes. */
  old = false,
) {
  const { name, strength: k, turn, gesture: move, pulse, phase } = p;
  const [l, r, bl, br, sl, sr, w, curve, slant] = p.values as typeof shape.disbelief;
  const mix = (a: number, b: number) => a + (b - a) * k;
  g.save();
  g.clearRect(0, 0, 320, 384);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  if (dark) {
    g.shadowColor = 'rgba(255,226,195,.62)';
    g.shadowOffsetY = 3;
  }
  function oval(x: number, y: number, rx: number, ry: number, color: string) {
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(x, y, rx, ry, 0, 0, 7);
    g.fill();
  }
  function arc(
    x: number,
    y: number,
    cx: number,
    cy: number,
    u: number,
    v: number,
    width: number,
    color = ink,
  ) {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(cx, cy, u, v);
    g.stroke();
  }
  const grin = name === 'amused' ? 0.2 + 0.8 * turn : 1;
  const wide = [
    'alarmed',
    'terrified',
    'panicked',
    'frozen',
    'innocent',
    'impressed',
    'forcedSmile',
    'eyeRoll',
    'goofy',
  ].includes(name);
  const sweet = ['pleading', 'tearful', 'innocent'].includes(name);
  const happy =
    name === 'laughing' || (name === 'amused' && turn > 0.26) || (name === 'relieved' && turn < 0.56);
  const red = ['sheepish', 'embarrassed', 'flirty', 'furious', 'amused', 'relieved', 'laughing'].includes(
    name,
  );
  for (const side of [-1, 1]) {
    const x = 160 + side * 97;
    if (red || move === 'puff') {
      const y = 226;
      g.globalAlpha = k * (name === 'embarrassed' ? 0.92 : name === 'sheepish' ? 0.75 : 0.4) * grin;
      const blush = g.createRadialGradient(x, y, 1, x, y, 52);
      blush.addColorStop(0, '#ef5146');
      blush.addColorStop(1, 'rgba(222,71,48,0)');
      g.fillStyle = blush;
      g.fillRect(x - 52, y - 52, 104, 104);
      if (name === 'sheepish' || name === 'embarrassed')
        for (let j = -1; j <= 1; j++)
          arc(x + j * 14 - 3, y + 9, x + j * 14, y, x + j * 14 + 4, y - 7, 5, '#a03c36');
      g.globalAlpha = 1;
    }
    const lift = k * ((side < 0 ? bl : br) + (move === 'brow' ? 9 * pulse : 0)),
      slope = k * (side < 0 ? sl : sr);
    const by = 92 - lift * (lift > 0 ? 0.55 : 1),
      flat = name === 'deadpan' || name === 'sideeye' || name === 'judgmental';
    arc(
      x - side * 38,
      by - slope,
      x,
      by - (flat ? 0 : 17),
      x + side * 35,
      by + slope,
      (flat ? 12 : name === 'furious' ? 19 : 14) * (old ? 0.75 : 1),
      old ? '#6d5f57' : ink,
    );
    const gaze =
      name === 'sideeye'
        ? 19 * (1 - 1.6 * turn) * k
        : name === 'sheepish'
          ? -12 * k * (1 - turn)
          : name === 'confused'
            ? 10 * k * (1 - 2 * turn)
            : move === 'dart'
              ? 17 * k * (phase < 0.3 ? -1 : phase < 0.66 ? 1 : -0.6)
              : move === 'roll'
                ? 14 * Math.sin(phase * 6.28)
                : eyes < 2
                  ? eyes * 9
                  : 0;
    const ex = x + gaze,
      ey =
        149 +
        (['sheepish', 'ashamed', 'guilty', 'embarrassed'].includes(name)
          ? 14 * k * (1 - turn)
          : name === 'exhausted'
            ? 8 * k
            : 0);
    const op =
      mix(0.88, side < 0 ? l : r) *
      (old && !wide ? 0.72 : 1) *
      (eyes === 3 ? 0 : eyes === 2 ? 0.45 : 1) *
      (1 - p.rapid) *
      (move === 'squint' ? 1 - 0.55 * pulse : 1);
    if ((happy && k > 0.45) || op < 0.13 || (name === 'flirty' && side > 0 && phase > 0.31 && phase < 0.63))
      arc(ex - 28, ey + 6, ex, ey + (happy || name === 'flirty' ? -29 : 11), ex + 28, ey + 6, 11);
    else {
      const radius =
        name === 'sideeye'
          ? mix(26, 17)
          : sweet
            ? mix(26, 35)
            : wide
              ? mix(26, name === 'frozen' ? 10 : name === 'goofy' && side < 0 ? 31 : 18)
              : old
                ? 21
                : 26;
      g.globalAlpha = k;
      if (wide) oval(x, ey, 40, Math.min(49, 46 * op), '#fff6dd');
      if (name === 'sideeye') oval(x, ey, 41, op * 44, '#fff6dd');
      g.globalAlpha = 1;
      const cy = ey - (move === 'roll' ? pulse * 23 : 0);
      oval(
        ex,
        cy,
        radius,
        op * (name === 'frozen' ? 10 : move === 'roll' ? 18 : wide && !sweet ? 21 : 35),
        ink,
      );
      if (op > 0.41 && name !== 'frozen')
        oval(ex - 7, cy - 10 * op, sweet ? 11 : 6, sweet ? 11 : 6, '#fffaf3');
      if (sweet) oval(ex + 12, cy + 12, 5, 5, '#fff');
      if (old && !wide && name !== 'sideeye')
        arc(ex - 31 * side, ey - op * 29, ex, ey - op * 41, ex + 38 * side, ey - op * 12, 6);
      if (name === 'sideeye') arc(x - 42, ey - op * 28, x, ey - op * 32, x + 42, ey - op * 28, 9);
      else if (flat || name === 'exhausted' || name === 'irritated')
        arc(ex - 31, ey - op * 24, ex, ey - op * 24, ex + 31, ey - op * 24, 8);
    }
    if (['exhausted', 'alarmed', 'pleading', 'disgusted', 'devastated', 'terrified'].includes(name)) {
      g.globalAlpha = k * 0.72;
      const bag = name === 'exhausted' || name === 'devastated' ? 29 : name === 'disgusted' ? 25 : 55;
      arc(x - 23, ey + bag, x, ey + bag + (name === 'disgusted' ? -15 : 12), x + 22, ey + bag, 5, '#743734');
      if (name === 'exhausted')
        arc(x - 14, ey + bag + 14, x, ey + bag + 20, x + 14, ey + bag + 13, 4, '#743734');
      g.globalAlpha = 1;
    }
    g.globalAlpha = k;
    if (name === 'tearful' || (name === 'laughing' && side > 0) || (name === 'devastated' && side < 0)) {
      const y = name === 'tearful' ? 184 : 165;
      arc(x - 23, y, x, y + 9, x + 23, y, 9, '#83cff4');
      arc(x + side * 21, y + 3, x + side * 26, y + 17, x + side * 20, y + 24 + phase * 44, 8, '#83cff4');
      oval(x + side * 20, y + 24 + phase * 44, 8, 10, '#bdeaff');
    }
    if (
      (name === 'panicked' || name === 'terrified' || name === 'guilty' || name === 'trembling') &&
      side > 0
    ) {
      const cy = 106 + phase * 83;
      oval(300, cy, 9, 17, '#86cdee');
      oval(298, cy - 6, 3, 6, '#ffffff');
    }
    if (move === 'puff' || move === 'suppress')
      arc(x + side * 12, 252, x + side * (29 + pulse * 17), 272, x + side * 12, 292, 5, '#9b513b');
    g.globalAlpha = 1;
  }
  if (name === 'disgusted' || move === 'nose' || name === 'furious') {
    g.globalAlpha = k;
    arc(139, 207, 160, 198 - 6 * pulse, 181, 207, 6, '#743734');
    arc(144, 221, 160, 213, 176, 221, 5, '#743734');
    g.globalAlpha = 1;
  }
  if (move === 'swallow') arc(144, 364 - 9 * pulse, 160, 371 - 9 * pulse, 176, 364 - 9 * pulse, 4, '#854932');
  const mid = 160 + (name === 'sideeye' ? -16 * k : name === 'disgusted' ? 10 * k : 0);
  const { open: step, lips } = mouthShape(opening);
  const half = mix(49, w) * (LIP_W[lips] ?? 1) * (move === 'suppress' && phase < 0.4 ? 0.72 : 1),
    smile = curve * k * grin,
    skew = (slant + (move === 'smirk' ? -9 * pulse : 0)) * k,
    y = 328 - smile * 0.34 + p.twitch;
  const gap =
    step * 12 * (LIP_H[lips] ?? 1) +
    k *
      (name === 'alarmed' || name === 'terrified'
        ? 30
        : name === 'yelling'
          ? 34
          : name === 'frozen'
            ? 12
            : move === 'clench'
              ? 21
              : name === 'disgusted'
                ? 15
                : name === 'amused'
                  ? 20 * turn
                  : name === 'laughing'
                    ? 40
                    : name === 'goofy' || name === 'panicked' || name === 'impressed'
                      ? 24
                      : 0);
  const high = y + smile - gap * 0.72,
    low = Math.min(396, y + smile + gap * 1.06);
  if (gap < 1) {
    if (move === 'tremble') {
      g.strokeStyle = ink;
      g.lineWidth = 8;
      g.beginPath();
      g.moveTo(mid - half, y);
      for (let j = 1; j <= 6; j++) g.lineTo(mid - half + (j * half) / 3, y + (j % 2 ? 4 : -5) + p.twitch);
      g.stroke();
    } else arc(mid - half, y - skew, mid, y + smile, mid + half, y + skew, 9);
    if (move === 'bite') arc(mid - 15, y - 4, mid, y + 13 + pulse * 6, mid + 15, y - 4, 9, '#fff4df');
  } else {
    g.save();
    g.beginPath();
    g.moveTo(mid - half, y - skew);
    g.bezierCurveTo(mid - half * 0.74, high, mid + half * 0.74, high, mid + half, y + skew);
    g.bezierCurveTo(mid + half * 0.74, low, mid - half * 0.74, low, mid - half, y - skew);
    g.closePath();
    g.fillStyle = move === 'clench' && !opening ? '#fff4de' : '#431722';
    g.fill();
    g.strokeStyle = ink;
    g.lineWidth = 7;
    g.stroke();
    g.clip();
    g.shadowColor = 'transparent';
    if (move === 'clench' && !opening) {
      for (let x = mid - 45; x < mid + 55; x += 19) arc(x, 277, x, 328, x, 383, 2, '#946f5c');
      arc(mid - half, y - skew, mid, y + smile, mid + half, y + skew, 3);
    } else {
      if (!['alarmed', 'confused', 'pleading', 'terrified', 'frozen', 'panicked', 'impressed'].includes(name))
        arc(
          mid - half,
          y - skew + 3,
          mid,
          high * 1.48 - y * 0.48 + 6,
          mid + half,
          y + skew + 3,
          name === 'disgusted' ? 17 : 10,
          '#fff3d8',
        );
      if (gap > 21) oval(mid + 3, y + (low - y) * 0.73 + 5, half * 0.64, gap * 0.28, '#e26977');
    }
    g.restore();
    if (name === 'goofy') {
      oval(mid + 23, 352, 18, 19, ink);
      oval(mid + 23, 351, 15, 16, '#f2798d');
    }
  }
  g.restore();
}
