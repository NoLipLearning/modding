/** What the parts of the display share: a sheet to draw on, worlds of the real rules, and a comparison that forgives the last digit. */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { drawing } from './old.mjs';

/**
 * `check` for a part: words to the letter, numbers to a ten-millionth of a dot. V8 and C# work out sines and angles with
 * different code, so the sixteenth digit can differ; that is all this forgives, also for the numbers inside `rgba(...)`.
 */
export const near = (want) => (got) => differ(JSON.parse(JSON.stringify(want)), got);
const close = (a, b) => Math.abs(a - b) <= Math.max(1e-7, Math.abs(a) * 1e-12);
const NUMBER = /-?\d+(?:\.\d+)?(?:e[+-]\d+)?/g;
const alike = (a, b) => {
  if (a.replace(NUMBER, '#') !== b.replace(NUMBER, '#')) return false;
  const [x, y] = [a.match(NUMBER) ?? [], b.match(NUMBER) ?? []];
  return x.every((v, i) => v === y[i] || (/[.e]/.test(v + y[i]) && close(Number(v), Number(y[i]))));
};
function differ(a, b, at = '') {
  if (a === b) return null;
  if (typeof a === 'number' && typeof b === 'number' && close(a, b)) return null;
  if (typeof a === 'string' && typeof b === 'string' && alike(a, b)) return null;
  if (a && b && typeof a === 'object' && typeof b === 'object' && Array.isArray(a) === Array.isArray(b)) {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const d = k in a && k in b ? differ(a[k], b[k], `${at}.${k}`) : `${at}.${k}: ${JSON.stringify(a[k] ?? b[k]).slice(0, 200)} only in the ${k in a ? 'old' : 'new'} one`; // prettier-ignore
      if (d) return d;
    }
    return null;
  }
  return `${at}: old ${JSON.stringify(a)?.slice(0, 200)}, new ${JSON.stringify(b)?.slice(0, 200)}`;
}

/** The display's own canvas. `draw(f)` gives what `f(ctx)` put on it, on a clean one. C#: `HudPart.Draw`. */
export function sheet({ Canvas, ORDERS }) {
  const c = new Canvas();
  const ctx = c.getContext('2d');
  return (f) => {
    c.width = 1280;
    c.height = 720;
    f(ctx);
    return drawing(c, ORDERS);
  };
}

export const file = (name) =>
  JSON.parse(readFileSync(fileURLToPath(new URL(`../../../${name}`, import.meta.url)), 'utf8'));

/** Someone who swoops at the two shoplifters in turn and nets them (client/src/preview/fpv.ts `pilot`). */
export function pilot(sim, w, net) {
  const f = w.fpv;
  const idle = sim.emptyInput(w);
  if (!f || f.phase !== 'fly') return { ...idle, fire: w.t > 1.6 && w.tick % 2 === 0 };
  const netting = net && f.ammo > 0;
  const i = f.runners[0].net ? 1 : f.runners[1].net ? 0 : net ? 0 : Math.floor(w.t / 5) % 2;
  const d = i ? w.extras[0] : w.driver;
  const [dx, dz] = [d.pos.x - f.pos.x, d.pos.z - f.pos.z];
  const far = Math.hypot(dx, dz);
  return {
    ...idle,
    yaw: far < 1.6 ? f.yaw : Math.atan2(-dx, -dz),
    pitch: Math.atan2(d.pos.y + (netting ? 0.8 : 1.75) - f.pos.y, Math.max(far, 2)),
    move: { x: 0, z: netting ? (far > 7 ? 1 : far < 4 ? -0.6 : 0) : 1 },
    jump: netting && f.pos.y < 2.5,
    fire: netting && far < 9 && w.tick % 40 === 0,
  };
}
