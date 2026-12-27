/* eslint-disable @typescript-eslint/no-explicit-any -- a probe that reads every kind of person alike */
import { test } from 'vitest';
import { appendFileSync } from 'node:fs';
import { createWorld } from '@ci/sim';
import { CATALOG } from '../../packages/sim/test/content';
import { timesOf } from './watchdog';
import { player } from './players';

/** Who turns back, stops or sets off all in one tick, as it is drawn (the recorded frames). OUT, SHARD=0/4, SEED, BOT. */
const env = process.env;
test('turns', () => {
  const [n, of] = (env.SHARD ?? '0/1').split('/').map(Number) as [number, number];
  const seed = Number(env.SEED ?? 2);
  CATALOG.incidents.forEach((inc, k) => {
    if (k % of !== n) return;
    const times = timesOf(inc.when);
    const w = createWorld(CATALOG.levels[inc.level]!, inc, {
      seed,
      time: times[seed % times.length]!,
      driverMode: 'random',
      twists: 'random',
    });
    const bot = player(env.BOT ?? 'chaos', seed, w);
    const was = new Map<string, { x: number; z: number; vx: number; vz: number; t: number }>();
    for (let i = 0; i < 90 * 30 && !w.mission.ended; i++) {
      bot(w);
      const f = w.frames.at(-1);
      if (!f) continue;
      const here: [string, any, string][] = [];
      [f.driver, ...(f.extras ?? [])].forEach((d, j) => {
        const s = (j ? w.extras[j - 1] : w.driver)!;
        if (!s.ragdoll && !['in_car', 'exiting', 'down', 'prone', 'tased'].includes(s.state) && !s.loaded)
          here.push([`suspect${j}`, d.pos, s.state]);
      });
      f.civilians?.forEach(
        (c: any, j) =>
          !c.body && !c.gone && here.push(['civ', c.pos, `${w.civilians[j]!.id}:${w.civilians[j]!.state}`]),
      );
      f.walkers?.forEach(
        (p: any, j) =>
          !p.body &&
          p.ride === undefined &&
          here.push([`walker${j}`, p.pos, w.walkers[j]?.react?.mode ?? 'walk']),
      );
      f.ems?.medics.forEach((m: any, j) => !m.body && !m.up && here.push([`medic${j}`, m.pos, w.ems!.phase]));
      f.fireCrew?.men.forEach(
        (m: any) =>
          !m.body && m.ride === undefined && here.push([`fire${m.i}`, m, w.fireCrew!.men[m.i]!.act]),
      );
      if (f.k9 && !(f.k9.handler as any).body) here.push(['handler', f.k9.handler.pos, w.k9!.phase]);
      for (const [id0, p, act] of here) {
        const id = id0 === 'civ' ? act.split(':')[0]! : id0;
        const b = was.get(id);
        const now = { x: p.x, z: p.z, vx: 0, vz: 0, t: f.t };
        was.set(id, now);
        if (!b || f.t - b.t > 0.05 || f.t <= b.t) continue;
        now.vx = (p.x - b.x) / (f.t - b.t);
        now.vz = (p.z - b.z) / (f.t - b.t);
        const [s0, s1] = [Math.hypot(b.vx, b.vz), Math.hypot(now.vx, now.vz)];
        const dv = Math.hypot(now.vx - b.vx, now.vz - b.vz);
        if (dv < 1.2 || s1 > 12 || s0 > 12) continue;
        const cos = (now.vx * b.vx + now.vz * b.vz) / Math.max(1e-6, s0 * s1);
        const kind = s0 < 0.4 ? 'start' : s1 < 0.4 ? 'stop' : cos < 0 ? 'back' : 'swerve';
        appendFileSync(
          env.OUT!,
          `${inc.id}\t${kind}\t${id}\t${act}\t@${f.t.toFixed(2)}\t${s0.toFixed(1)}>${s1.toFixed(1)}\tdv${dv.toFixed(1)}\n`,
        );
      }
    }
  });
});
