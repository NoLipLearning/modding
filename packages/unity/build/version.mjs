/**
 * One number for the game's rules: the same as long as every rule, call and level is. A comment or the way a line is
 * broken up does not change it. Unity says it when it opens the line to a co-op server (`/ws?rules=…`, bridge/line.ts), because a
 * downloaded game does not get new rules by itself as the browser's does. Today's server does not look at it; what it would
 * need is in docs/unity-net.md.
 */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

const CONTENT = ['equipment/default.json', 'physics/ragdoll.json'];
export function rules(root, buildSync) {
  const { outputFiles } = buildSync({
    stdin: { contents: "export * from '@ci/sim'; export * from '@ci/shared';", resolveDir: root },
    bundle: true,
    write: false,
    minify: true,
    legalComments: 'none',
    charset: 'ascii',
    logLevel: 'error',
    logOverride: { 'empty-import-meta': 'silent' },
    format: 'esm',
    platform: 'neutral',
    mainFields: ['module', 'main'],
    alias: {
      '@ci/shared': `${root}/packages/shared/src/index.ts`,
      '@ci/sim': `${root}/packages/sim/src/index.ts`,
    },
    nodePaths: [`${root}/node_modules`],
  });
  const all = createHash('sha256').update(outputFiles[0].contents);
  const folders = ['levels', 'incidents', 'real'].flatMap((d) =>
    readdirSync(resolve(root, 'content', d))
      .filter((f) => f.endsWith('.json'))
      .sort()
      .map((f) => `${d}/${f}`),
  );
  for (const f of [...CONTENT, ...folders])
    all.update(f).update(JSON.stringify(JSON.parse(readFileSync(resolve(root, 'content', f), 'utf8'))));
  return all.digest('hex').slice(0, 12);
}
