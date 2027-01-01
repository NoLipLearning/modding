// What the engine was busy with in every slow picture of a run of play.dll with SLOW=<ms> WHY=<file>.
//   node tools/unity/play/why.mjs <file> [how many names]
// Each name comes with its line in generated/play.js and its share of that picture, with everything it calls.
import { readFileSync } from 'node:fs';

const { slow, profile } = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const many = Number(process.argv[3] ?? 25);
const nodes = new Map(profile.nodes.map((n) => [n.id, n]));
for (const n of profile.nodes) for (const c of n.children ?? []) nodes.get(c).up = n;
let t = profile.startTime;
const times = profile.timestamps ?? profile.timeDeltas.map((d) => (t += d));
for (const [picture, from, ms] of slow) {
  const share = new Map();
  let all = 0;
  profile.samples.forEach((s, i) => {
    const at = (times[i] - profile.startTime) / 1000;
    if (at < from || at > from + ms) return;
    all++;
    const names = new Set();
    for (let n = nodes.get(s); n?.up; n = n.up) names.add(`${n.callFrame.functionName}:${n.callFrame.lineNumber + 1}`); // prettier-ignore
    for (const n of names) share.set(n, (share.get(n) ?? 0) + 1);
  });
  const top = [...share].sort((a, b) => b[1] - a[1]).slice(0, many);
  console.log(`\npicture ${picture}, ${ms.toFixed(0)} ms: ${top.map(([n, c]) => `${n} ${((100 * c) / all).toFixed(0)}%`).join(', ')}`); // prettier-ignore
}
