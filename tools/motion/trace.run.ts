import { test } from 'vitest';
import { buildCatalog } from '@ci/shared';
import { createWorld } from '@ci/sim';
import { CATALOG, contentFolder } from '../../packages/sim/test/content';
import { createWorldViews } from '../../packages/client/src/views';
import { fakeBrowser, watchCall, timesOf } from './watchdog';
import { player } from './players';

/** One call again, picture by picture: CALL=traffic-stop WHO=suspect FROM=60 TO=61 [BOT, SEED]. */
const env = process.env;
test('trace', async () => {
  fakeBrowser();
  const views = createWorldViews(CATALOG.levels['route9']!, 1);
  await new Promise((r) => setTimeout(r, 300));
  const real = buildCatalog(contentFolder('levels'), contentFolder('real')).incidents;
  const inc = [...CATALOG.incidents, ...real].find((c) => c.id === env.CALL)!;
  const seed = Number(env.SEED ?? 2);
  const times = timesOf(inc.when);
  const world = createWorld(CATALOG.levels[inc.level]!, inc, {
    seed, time: times[seed % times.length]!, driverMode: 'random', twists: 'random',
  }); // prettier-ignore
  const [from, to] = [Number(env.FROM ?? 0), Number(env.TO ?? 1)];
  const deg = (r: number) => Math.round((r * 180) / Math.PI);
  watchCall({
    call: inc.id, world, views, seconds: to + 0.1, step: player(env.BOT ?? 'rookie', seed, world),
    onPicture: (f, all) => {
      if (f.t < from || f.t > to) return;
      const s = all.find((x) => x.id === (env.WHO ?? 'suspect'));
      if (!s) return console.log(f.t.toFixed(3), 'not there');
      const p = s.h.pivots;
      const i = env.WHO?.startsWith('extra') ? f.extras![Number(env.WHO.slice(5)) - 1]! : f.driver;
      const w = env.WHO?.startsWith('extra') ? world.extras[Number(env.WHO.slice(5)) - 1]! : world.driver;
      const medic = f.ems?.medics.find((m, n) => `medic:${m.i ?? n}` === env.WHO);
      const c = world.civilians.find((x) => x.id === env.WHO) ?? medic;
      process.stdout.write(
        [
          f.t.toFixed(3), s.limp ? 'LIMP' : '', medic ? (world.ems?.medics.find((m, n) => `medic:${m.i ?? n}` === env.WHO)?.act ?? '') : c && 'state' in c ? c.state : w.state, `at ${s.pos.x.toFixed(2)},${s.h.root.position.y.toFixed(2)},${s.pos.z.toFixed(2)}`,
          `yaw ${deg(s.h.root.rotation.y)} simyaw ${deg(c?.yaw ?? i.yaw)} spineY ${deg(p.spine!.rotation.y)} neckY ${deg(p.neck!.rotation.y)}`,
          ...(['shoulderL', 'elbowL', 'shoulderR', 'elbowR'] as const).map((k) => `${k} ${deg(p[k]!.rotation.x)}/${deg(p[k]!.rotation.y)}/${deg(p[k]!.rotation.z)}`),
          ...(['hipL', 'kneeL', 'hipR', 'kneeR'] as const).map((k) => `${k} ${deg(p[k]!.rotation.x)}/${deg(p[k]!.rotation.y)}/${deg(p[k]!.rotation.z)}`),
          `pose ${(c?.pose ?? i.pose).slice(0, 16).map((v) => v.toFixed(2)).join(' ')}`,
        ].join(' | ') + '\n',
      );
    },
  }); // prettier-ignore
});
