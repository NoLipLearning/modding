import { emptyInput, restore, snapshot, step, type World } from '../src/index';
import { DOING, HAPPENS } from './pairs';

/** The first place where two things differ, as a path, or null. */
function diff(a: unknown, b: unknown, path = ''): string | null {
  if (Object.is(a, b) || (typeof a === 'number' && a === b)) return null;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object')
    return `${path}: ${JSON.stringify(a)?.slice(0, 40)} vs ${JSON.stringify(b)?.slice(0, 40)}`;
  const [x, y] = [a as Record<string, unknown>, b as Record<string, unknown>];
  for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) {
    if (x[k] === undefined && y[k] === undefined) continue;
    const d = diff(x[k], y[k], `${path}.${k}`);
    if (d) return d;
  }
  return null;
}
const state = (w: World): Record<string, unknown> => ({ ...JSON.parse(snapshot(w).state), frames: 0 });

/**
 * A partner joins (gets a snapshot) in the middle of Y happening to somebody doing X: both games then get the
 * same keys for `seconds`, and must stay the same in every field. Returns the first difference, or null.
 */
export function twin(x: string, y: string, wait = 0, seconds = 8): string | null {
  const s = DOING[x]!();
  HAPPENS[y]!(s);
  const a = s.w;
  for (let k = 0; k < wait; k++) step(a, emptyInput(a));
  const b = restore(a.level, a.incident, snapshot(a));
  let d = diff(state(a), state(b));
  for (let k = 0; k < seconds * 30 && !d; k++) {
    const keys = {
      ...emptyInput(a),
      ...(k % 50 === 10 ? { command: 'hands' as const } : {}),
      interact: k > 120,
    };
    step(a, keys);
    step(b, { ...keys });
    if (k % 10 === 9) d = diff(state(a), state(b));
  }
  return d;
}
