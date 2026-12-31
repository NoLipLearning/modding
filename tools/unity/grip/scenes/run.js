/* global ci, console */
// Somebody at a run (film.mjs traffic-stop --view side --js): straight, round a bend, right back on himself, and stopping dead.
let n = 0;
let at = null;
ci.crew((w) => {
  n++;
  const d = w.driver;
  if (!at) {
    at = { x: w.officer.pos.x + 7, z: w.officer.pos.z + 6, yaw: Math.PI, v: 0 };
    w.officer.weapon = 0;
  }
  Object.assign(d, { state: 'standing', compliance: 60, t: 0 });
  const t = n / 30;
  const want = t < 1 || t > 6.4 ? 0 : 4.6;
  at.v += Math.max(-1.2, Math.min(0.35, want - at.v));
  // From 2 s round a bend of 2 m for three quarters of a turn, then straight on; at 4.6 s about turn.
  if (t > 2 && t < 4.05) at.yaw += at.v / 2 / 30;
  if (Math.abs(t - 5) < 0.017) at.yaw += Math.PI;
  at.x += (Math.sin(at.yaw) * at.v) / 30;
  at.z += (Math.cos(at.yaw) * at.v) / 30;
  Object.assign(d.pos, { x: at.x, y: 0, z: at.z });
  d.yaw = at.yaw;
  const him = globalThis.weighed?.().get?.(1);
  if (n % 6 === 0 && him) console.error(t.toFixed(1), Array.from(him).slice(0, 6).map((v) => v.toFixed(2)).join(' ')); // prettier-ignore
  return { yaw: Math.atan2(-(at.x - w.officer.pos.x), -(at.z - w.officer.pos.z)), pitch: -0.1 };
});
