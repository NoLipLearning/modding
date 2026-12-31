import { pinned, put, tape } from '../kit.mjs';
import { frameAt, frameIndex, shotFrame } from '../../../../packages/client/src/video/frames.ts';
pinned('client/src/video/frames.ts', 'sim/src/gait.ts');

// Only two frames matter for a moment, so a case is a short stretch of a call.
const calls = [
  ['traffic-stop', 1], ['traffic-stop', 7], ['traffic-stop', 11], ['bank-heist', 1], ['bank-heist', 7], ['bank-heist', 11],
  ['bar-fight', 1], ['bar-fight', 7], ['bar-fight', 11], ['grill-incident', 1], ['welfare-check', 1], ['data-center', 1], ['cartel-shootout', 1],
  ['birch-produce', 1], ['ride-along', 1], ['test-drive', 1],
]; // prettier-ignore
const seen = new Set();
for (const [call, seed] of calls) {
  const { rec } = tape(call, seed);
  for (const f of rec.frames) for (const k of Object.keys(f)) seen.add(k);
  const shots = rec.frames.flatMap((f, i) => (f.atShot ? [i] : [])).slice(0, 5);
  const some = [...Array(30).keys()].map((i) => Math.floor((i * (rec.frames.length - 2)) / 29));
  for (const i of [...shots, ...some]) {
    const frames = rec.frames.slice(Math.max(0, i - 1), i + 3);
    const a = rec.frames[i];
    const b = rec.frames[Math.min(i + 1, rec.frames.length - 1)];
    const ts = [a.t, a.t + (b.t - a.t) * 0.37, b.t + 99];
    put(`${call} ${seed} frame ${i}`, { frames, ts }, ts.map((t) => ({ i: frameIndex(frames, t), f: frameAt(frames, t), s: shotFrame(frameAt(frames, t)) })));
  }
}
console.log('frame fields met: ' + [...seen].sort().join(' '));
