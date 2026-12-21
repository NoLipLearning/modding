/**
 * How often each line is actually said, and by whom, for the voice cast sheet (Eric, Dec 21: "do the
 * sounds by NPC by the lines most of them would say the most in game").
 *
 * Plays every call several times with a bot that walks up, gives orders and talks (the same kind of bot as
 * tools/voices.ts), and counts each spoken line under the person who said it. Writes
 * .voices-cache/line-counts.json: { "<speaker slot>": { "<voice>/<key>": count } }. A traffic-stop driver's
 * slot also names his personality ("traffic-stop/driver#stoner"). tools/cast-sheet.py reads it.
 *
 *   npx tsx tools/line-counts.ts [plays per call, default 4]
 *   SHARD=0/4 npx tsx tools/line-counts.ts 4   (x4 side by side), then: npx tsx tools/line-counts.ts --merge 4
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildCatalog, lineKey, speakerSlot, type Incident } from '../packages/shared/src/index';
import { COMMAND_TEXT, createWorld, emptyInput, step, type PlayerInput } from '../packages/sim/src/index';
import { loadContent } from '../packages/server/src/content';

// `--merge n` sums the n shard files into .voices-cache/line-counts.json and stops.
if (process.argv[2] === '--merge') {
  const n = Number(process.argv[3]);
  const sum: Record<string, Record<string, number>> = {};
  let plays = 0;
  for (let i = 0; i < n; i++) {
    const part = JSON.parse(readFileSync(`.voices-cache/line-counts.${i}.json`, 'utf8')) as {
      plays: number;
      counts: Record<string, Record<string, number>>;
    };
    plays = part.plays;
    for (const [slot, lines] of Object.entries(part.counts)) {
      const s = (sum[slot] ??= {});
      for (const [k, c] of Object.entries(lines)) s[k] = (s[k] ?? 0) + c;
    }
  }
  writeFileSync('.voices-cache/line-counts.json', JSON.stringify({ plays, counts: sum }));
  console.log(`merged ${n} shards, ${Object.keys(sum).length} speakers`);
  process.exit(0);
}
const PLAYS = Number(process.argv[2] ?? 4);
/** Seconds of each play (a call's talking is mostly over by two minutes). */
const SECONDS = Number(process.env.SECONDS ?? 120);
const incidents: Incident[] = loadContent().catalog.incidents;
const levels = new Map(
  Object.entries(
    buildCatalog(
      readdirSync('content/levels')
        .filter((f) => f.endsWith('.json'))
        .map((f) => JSON.parse(readFileSync(join('content/levels', f), 'utf8')) as unknown),
      [],
    ).levels,
  ),
);
const counts: Record<string, Record<string, number>> = {};
const bump = (slot: string, voice: string, text: string) => {
  const k = `${voice}/${lineKey(text)}`;
  const s = (counts[slot] ??= {});
  s[k] = (s[k] ?? 0) + 1;
};
const ids = Object.keys(COMMAND_TEXT);
const modes = ['comply', 'fight', 'flee', 'asHappened'] as const;
const start = Date.now();
let calls = 0;
// SHARD=i/n plays every n-th call (run n of these side by side, then `--merge n`).
const [shard, shards] = (process.env.SHARD ?? '0/1').split('/').map(Number) as [number, number];
const todo = incidents.filter(
  (i, n) => (!process.env.ONLY || i.id === process.env.ONLY) && n % shards === shard,
);
for (const inc of todo) {
  const level = levels.get(inc.level);
  if (!level) continue;
  for (let play = 0; play < PLAYS; play++) {
    const seed = 101 + play;
    const w = createWorld(level, inc, {
      seed,
      driverMode: modes[play % modes.length],
      twists: play % 2 ? 'random' : 'none',
    });
    let r = seed * 7919;
    const rnd = () => (r = (Math.imul(r, 1103515245) + 12345) >>> 0) / 4294967296;
    let seen = 0;
    for (let tick = 0; tick < 30 * SECONDS && !w.ended; tick++) {
      const o = w.officer;
      const d = w.driver;
      const dx = d.pos.x - o.pos.x;
      const dz = d.pos.z - o.pos.z;
      const input: PlayerInput = { ...emptyInput(w), yaw: Math.atan2(-dx, -dz), pitch: -0.05 };
      // Orders now and then, and a patient walk up: like a player, not a button masher.
      if (tick % 90 === 0) input.command = ids[Math.floor(rnd() * ids.length)] as PlayerInput['command'];
      if (Math.hypot(dx, dz) > 3.5) input.move = { x: 0, z: 1 };
      if (tick % 240 === 120) input.interact = true;
      step(w, input);
      const pers = w.driver.personality?.id;
      for (const e of w.events.slice(seen)) {
        if (e.type === 'cmd') bump('officer', 'officer', e.text);
        else if (e.type === 'radio')
          bump(e.from ? 'radio:' + e.from : 'dispatch', e.from ? 'civilian' : 'dispatch', e.text);
        else if (e.type === 'speak') {
          let slot = speakerSlot(inc.id, e) ?? e.who;
          if (e.who === 'driver' && pers && !e.si) slot += '#' + pers;
          const voice =
            e.who === 'driver' || e.who === 'civilian' || e.who === 'dispatch' || e.who === 'medic'
              ? e.who
              : 'officer';
          if (e.who === 'officer' || e.who === 'partner') slot = 'officer';
          bump(slot, voice, e.text);
        }
      }
      seen = w.events.length;
    }
    calls++;
  }
  process.stderr.write(`${inc.id}: ${calls} calls played, ${Math.round((Date.now() - start) / 1000)} s\n`);
}
mkdirSync('.voices-cache', { recursive: true });
const out = shards > 1 ? `.voices-cache/line-counts.${shard}.json` : '.voices-cache/line-counts.json';
writeFileSync(out, JSON.stringify({ plays: PLAYS, counts }));
const total = Object.values(counts).reduce((a, s) => a + Object.values(s).reduce((x, y) => x + y, 0), 0);
console.log(`\n${calls} calls, ${total} lines said, ${Object.keys(counts).length} speakers → ${out}`);
