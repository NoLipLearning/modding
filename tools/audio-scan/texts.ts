/**
 * Finds the words of the lines `report.py` could only name by key (scripts and code are not in lines.json):
 *   npx tsx tools/audio-scan/texts.ts DIR && python3 tools/audio-scan/report.py DIR DIR/texts.json
 */
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { lineKey } from '../../packages/shared/src/voice';
const DIR = process.argv[2]!;
const want = new Set<string>(
  (JSON.parse(readFileSync(`${DIR}/redo.json`, 'utf8')) as { text: string; key: string }[])
    .filter((r) => r.text === r.key)
    .map((r) => r.key.replace(/-t\d+$/, '')),
);
const got: Record<string, string> = {};
const eat = (s: string) => {
  const k = lineKey(s);
  if (want.has(k)) got[k] = s;
};
const walk = (d: string) => {
  for (const f of readdirSync(d)) {
    const p = `${d}/${f}`;
    if (f === 'node_modules' || f === 'dist') continue;
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.json$/.test(f)) {
      const go = (x: unknown) => {
        if (typeof x === 'string') eat(x);
        else if (x && typeof x === 'object') Object.values(x).forEach(go);
      };
      go(JSON.parse(readFileSync(p, 'utf8')));
    } else if (/\.(ts|md)$/.test(f))
      for (const m of readFileSync(p, 'utf8').matchAll(/(['"`])((?:\\.|(?!\1).)*)\1/g))
        eat(m[2]!.replace(/\\(.)/g, '$1'));
  }
};
walk('content');
walk('packages/sim/src');
walk('packages/shared/src');
writeFileSync(`${DIR}/texts.json`, JSON.stringify(got, null, 1));
console.log(want.size, Object.keys(got).length, [...want].filter((k) => !got[k]).slice(0, 12));
