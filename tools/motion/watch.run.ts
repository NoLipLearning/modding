import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { test } from 'vitest';
import { buildCatalog } from '@ci/shared';
import { createWorld } from '@ci/sim';
import { player } from './players';
import { CATALOG, contentFolder } from '../../packages/sim/test/content';
import { createWorldViews } from '../../packages/client/src/views';
import { fakeBrowser, watchCall, timesOf, type Fault } from './watchdog';

/**
 *   CALLS=traffic-stop,bank-heist  which calls (default: all)      BOT=rookie|chaos|coop   who plays
 *   SECONDS=90                     how much of each                SEED=2                  OUT=<dir>
 *   SHARD=0/4                      every fourth call
 */
const env = process.env;
const real = buildCatalog(contentFolder('levels'), contentFolder('real')).incidents;
const [shard, shards] = (env.SHARD ?? '0/1').split('/').map(Number) as [number, number];
const want = env.CALLS?.split(',');
const calls = [...CATALOG.incidents, ...real].filter((c, i) =>
  want ? want.includes(c.id) : i % shards === shard,
);
const seconds = Number(env.SECONDS ?? 90);
const seed = Number(env.SEED ?? 2);
const bot = env.BOT ?? 'rookie';
const out = env.OUT ?? 'motion-out';

test('watch', async () => {
  fakeBrowser();
  mkdirSync(out, { recursive: true });
  const views = createWorldViews(CATALOG.levels['route9']!, 1);
  await new Promise((r) => setTimeout(r, 300));
  const file = `${out}/${bot}-${seed}-${want ? 'some' : shard}.jsonl`;
  writeFileSync(file, '');
  for (const inc of calls) {
    const t0 = Date.now();
    const times = timesOf(inc.when);
    const world = createWorld(CATALOG.levels[inc.level]!, inc, {
      seed,
      time: times[seed % times.length]!,
      driverMode: 'random',
      twists: 'random',
      ...(env.SITE ? { site: env.SITE } : {}),
    });
    let r: { faults: Fault[]; pictures: number; bodies: number; ended: boolean };
    try {
      r = watchCall({ call: inc.id, world, views, step: player(bot, seed, world), seconds });
    } catch (e) {
      process.stdout.write(`${inc.id} CRASH ${(e as Error).stack}\n`);
      continue;
    }
    for (const f of r.faults) appendFileSync(file, JSON.stringify({ ...f, seed, bot }) + '\n');
    process.stdout.write(
      `${inc.id} ${r.pictures} pictures ${r.bodies} bodies ${r.faults.length} faults ended=${r.ended} ${Math.round((Date.now() - t0) / 1000)}s\n`,
    );
  }
});
