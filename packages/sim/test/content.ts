import { readdirSync, readFileSync } from 'node:fs';
import { buildCatalog } from '@ci/shared';

/** Every content file in a folder of content/, parsed. */
export const contentFolder = (name: string): unknown[] => {
  const dir = new URL(`../../../content/${name}/`, import.meta.url);
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')) as unknown);
};

/** The content catalog the game builds: every call, including the ones the call generator makes. */
export const CATALOG = buildCatalog(contentFolder('levels'), contentFolder('incidents'));
export const ALL_INCIDENTS = CATALOG.incidents;
