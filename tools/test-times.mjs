// `npm run test:times`: how long each test file takes, longest first, for tools/test-order.ts.
// Reads the report(s) vitest wrote with `--reporter=json --outputFile=<file>`:
//   npm run test:all -- --reporter=json --outputFile=/tmp/all.json && npm run test:times -- /tmp/all.json
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = join(dirname(fileURLToPath(import.meta.url)), 'test-times.json');
const times = {};
for (const file of process.argv.slice(2))
  for (const t of JSON.parse(readFileSync(file, 'utf8')).testResults)
    times[relative(process.cwd(), t.name).replaceAll('\\', '/')] =
      Math.round((t.endTime - t.startTime) / 100) / 10;
if (!Object.keys(times).length) throw new Error('give me at least one vitest json report');
const sorted = Object.entries(times).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
writeFileSync(out, JSON.stringify(Object.fromEntries(sorted), null, 2) + '\n');
console.log(
  `${sorted.length} files, ${Math.round(sorted.reduce((s, [, t]) => s + t, 0))} s of work. Slowest:`,
);
for (const [name, t] of sorted.slice(0, 15)) console.log(`${String(t).padStart(7)} s  ${name}`);
