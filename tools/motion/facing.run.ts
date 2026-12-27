/* eslint-disable @typescript-eslint/no-explicit-any -- a probe that reads every kind of person alike */
import { test } from 'vitest';
import { appendFileSync } from 'node:fs';
import { createWorld } from '@ci/sim';
import { CATALOG } from '../../packages/sim/test/content';
import { speakerNow } from '../../packages/sim/src/dialogue/attention';
import { personOf } from '../../packages/sim/src/stage';
import { timesOf } from './watchdog';
import { player } from './players';

/** Who talks with their back to the one they talk to, and who stands in whom: rules only, no drawing. OUT, SHARD=0/4, SEED, BOT. */
const env = process.env;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
test('facing', () => {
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
    const sum = new Map<string, { s: number; from: number }>();
    const add = (key: string) => {
      const e = sum.get(key) ?? { s: 0, from: w.t };
      e.s += 1 / 30;
      sum.set(key, e);
    };
    let was = new Map<string, { x: number; z: number }>();
    let talked = 0;
    for (let i = 0; i < 90 * 30 && !w.mission.ended; i++) {
      bot(w);
      const who = speakerNow(w);
      const p = who && who !== 'officer' ? personOf(w, who) : undefined;
      const now = new Map<string, { x: number; z: number }>();
      if (p && w.t > (w.floor.now.talk?.from ?? 0) + 1) {
        const b = was.get(who!);
        const still = b && Math.hypot(p.pos.x - b.x, p.pos.z - b.z) * 30 < 0.3;
        const to = w.floor.heard?.before;
        const other = to && to !== 'officer' && to !== who ? personOf(w, to)?.pos : undefined;
        const off = (q: { x: number; z: number }) =>
          Math.abs(wrap(Math.atan2(q.x - p.pos.x, q.z - p.pos.z) - p.yaw));
        const d = p as any;
        if (still && p.hp > 0 && !['in_car', 'down', 'prone', 'gone'].includes(p.state) && !d.ragdoll) {
          talked++;
          const best = Math.min(off(w.officer.pos), other ? off(other) : 9);
          const far = Math.hypot(p.pos.x - w.officer.pos.x, p.pos.z - w.officer.pos.z);
          if (best > 1.3 && far < 9)
            add(
              `back ${who} ${p.state} body:${p.stage?.busy ? p.stage.body : '-'} to:${p.stage?.once?.to ?? p.stage?.to ?? '-'} move:${p.stage?.move?.name ?? '-'} ${d.facingAway ? 'AWAY' : ''} ${d.brawl ? 'brawl' : ''} ${p.stage?.hidesBack ? 'hides' : ''} ${p.stage?.walk ? 'walk' : ''} off:${best > 1.9 ? 'back' : 'side'} spk:${to ?? '-'} "${(w.floor.now.talk as any)?.text ?? ''}"`,
            );
        }
      }
      for (const [id, q] of [
        ['driver', w.driver],
        ...w.extras.map((e, j) => [`extra${j + 1}`, e]),
        ...w.civilians.map((c) => [c.id, c]),
      ] as any)
        now.set(id, { ...q.pos });
      was = now;
      const here: { id: string; p: any; act: string }[] = [];
      const lying = (s: string) => ['down', 'prone', 'cuffed', 'in_car', 'gone'].includes(s);
      for (const [id, q] of [
        ['driver', w.driver],
        ...w.extras.map((e, j) => [`extra${j + 1}`, e]),
        ...w.civilians.map((c) => [c.id, c]),
      ] as any)
        if (q.pos.y > -1 && !lying(q.state) && !q.ragdoll && !q.loaded && !w.bodies?.[id])
          here.push({ id, p: q.pos, act: `${q.state}${q.path?.length ? '>' + q.goal : ''}` });
      w.ems?.medics.forEach((m, j) => {
        if (!m.gone && !m.seat && !m.down && !m.up)
          here.push({ id: `medic${j}`, p: m.pos, act: `${w.ems!.phase}/${m.act}` });
      });
      w.fireCrew?.men.forEach((m) => {
        if (!m.gone && !m.up && m.ride === undefined && !['down', 'fallen'].includes(m.act))
          here.push({ id: `fire${m.i}`, p: m.pos, act: m.act });
      });
      here.forEach((a, x) => {
        for (const b of here.slice(x + 1))
          if (Math.hypot(a.p.x - b.p.x, a.p.z - b.p.z) < 0.3 && Math.abs(a.p.y - b.p.y) < 1)
            add(`same ${a.id}(${a.act}) ${b.id}(${b.act})`);
      });
    }
    for (const [key, e] of sum)
      appendFileSync(env.OUT!, `${inc.id}\t${e.s.toFixed(2)}\t@${e.from.toFixed(1)}\t${key}\n`);
    appendFileSync(env.OUT!, `${inc.id}\ttalked ${(talked / 30).toFixed(1)}\n`);
  });
});
