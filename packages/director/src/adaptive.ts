import { buildPlan, type VideoPlan, type Freeze } from './plan';
import { feet } from './narration';

// Timings are derived only from the recorded action, never a local narrator's
// speaking rate, language, device capability or history of recently heard lines.
export function adaptReplay(base: VideoPlan): VideoPlan {
  const freezes: Freeze[] = [];
  const slow: VideoPlan['slow'] = [];
  const voiceovers = [...(base.voiceovers ?? [])];
  const paired = base.freezes.filter((f) => f.orbit).map((f) => f.t);
  const reveal = (f: Freeze) => /^(KNIFE|HANDGUN|UNKNOWN OBJECT)$/.test(f.label);
  const atShot = (t: number) => paired.some((s) => Math.abs(t - s) < 0.001);
  for (const f of base.freezes) {
    if (!f.orbit && atShot(f.t)) continue;
    const last = freezes.at(-1);
    const reach = / REACHES/.test(f.label);
    const nearReveal = reach && base.freezes.some((g) => reveal(g) && g.t >= f.t && g.t - f.t < 2.5);
    // Keep the action and its on-screen marker, without a second narration stop.
    if (
      nearReveal ||
      (/ STRUCK$/.test(f.label) &&
        !f.label.startsWith('OFFICER') &&
        paired.some((t) => f.t >= t && f.t - t < 2))
    )
      continue;
    if (last && !f.orbit && !reveal(f) && f.t - last.t < 1.45) {
      voiceovers.push({ t: f.t, text: f.text });
      continue;
    }
    const routine = f.label === 'DRIVER EXITS VEHICLE';
    if (routine) {
      voiceovers.push({ t: f.t, text: f.text });
      continue;
    }
    let hold = 1.95,
      lead = 0.42,
      text = f.text;
    if (f.orbit) {
      const shot = base.freezes.find((g) => g.t === f.t && !g.orbit);
      const warning = shot?.text.includes('no weapon is visible');
      text = f.orbit.shot
        ? 'First round fired. Here is the same moment from another angle.'
        : warning
          ? 'No weapon is visible at this moment.'
          : 'First shot. About ' + feet(f.orbit.dist) + ' feet apart.';
      hold = 5.5;
      lead = 0.55;
    } else if (reveal(f)) {
      hold = f.label === 'UNKNOWN OBJECT' ? 2.25 : 1.65;
      lead = 0.67;
      text =
        f.label === 'UNKNOWN OBJECT'
          ? 'Later identified as a phone.'
          : f.label === 'KNIFE'
            ? 'Knife visible.'
            : 'Handgun visible.';
    } else if (f.label === 'TASER DEPLOYED') {
      text = 'Taser deployed.';
      hold = 1.8;
      lead = 0.5;
    } else if (reach) {
      hold = 1.4;
      lead = 0.3;
    }
    freezes.push({ ...f, hold, text });
    let a = Math.max(0, f.t - lead, last?.t ?? 0);
    for (const [, b] of base.skips) if (b <= f.t) a = Math.max(a, b);
    if (a < f.t) slow.push([a, f.t]);
  }
  // Avoid cutting away for a few frames just as the weapon comes into view.
  const dashCuts = base.dashCuts
    .map(([a, b], i): [number, number] => {
      if (i !== 0) return [a, b];
      const key = freezes.find((f) => f.t >= a && f.t <= b + 1.2);
      return key ? [a, Math.min(b, a + 2.4, Math.max(a, key.t - 0.85))] : [a, b];
    })
    .filter(([a, b]) => b - a >= 1.1);
  return {
    ...base,
    freezes,
    slow,
    dashCuts,
    voiceovers: voiceovers.sort((a, b) => a.t - b.t),
  };
}
export function buildAdaptivePlan(...args: Parameters<typeof buildPlan>): VideoPlan {
  return keepPursuits(adaptReplay(buildPlan(...args)), args[0].events);
}

// The quiet-time filter cannot tell a foot pursuit from an empty road.
// Reclaim skipped stretches, accelerating only the uneventful middle.
export function keepPursuits(base: VideoPlan, events: readonly { type: string; t: number }[]): VideoPlan {
  let start: number | undefined;
  let skips = base.skips;
  const pursuit: [number, number][] = [];
  const close = (end: number) => {
    if (start === undefined) return;
    const from = start;
    start = undefined;
    skips = skips.flatMap(([a, b]): [number, number][] => {
      if (a >= end || b <= from) return [[a, b]];
      const rest: [number, number][] = [];
      if (a < from) rest.push([a, from]);
      if (b > end) rest.push([end, b]);
      return rest;
    });
    pursuit.push([from, end]);
  };
  for (const e of events) {
    if (e.type === 'flee') start ??= e.t;
    if (['escaped', 'caught', 'cuffed', 'down', 'tased', 'takedown', 'kneel', 'hide'].includes(e.type))
      close(e.t);
  }
  close(base.duration);
  return { ...base, skips, pursuit };
}
