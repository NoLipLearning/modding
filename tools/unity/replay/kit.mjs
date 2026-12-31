// What the parts share: recordings of real calls out of the rules, played by the chaos bot, and the file the cases go to.
import process from 'node:process';
import { createHash } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, writeFileSync, writeSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { URL, fileURLToPath } from 'node:url';
import { buildCatalog } from '@ci/shared';
import { contentFolder } from '../../../packages/sim/test/content.ts';
import { createWorld, stepAll, chaosBot, toRecording, computeReview, addOfficer } from '@ci/sim';
import { buildAdaptivePlan } from '@ci/director';

/** Every call of the game, the real ones too. */
const CATALOG = buildCatalog(contentFolder('levels'), contentFolder('incidents'));
CATALOG.incidents = [...CATALOG.incidents, ...buildCatalog(contentFolder('levels'), contentFolder('real')).incidents];
export const REFERENCE = 'f796a634cb80666fb106ec8de1d876f34fde5483';
const root = fileURLToPath(new URL('../../../', import.meta.url));
/** Stops when an old file is no longer what it is on reference/typescript. Paths from packages/. */
export function pinned(...files) {
  for (const f of files) {
    const path = 'packages/' + f;
    const want = execFileSync('git', ['rev-parse', `${REFERENCE}:${path}`], { cwd: root }).toString().trim();
    const now = readFileSync(root + path, 'utf8').replaceAll('\r\n', '\n');
    const got = createHash('sha1').update(`blob ${globalThis.Buffer.byteLength(now)}\0${now}`).digest('hex');
    if (got !== want) throw Error(`${path} is not what it is on reference/typescript`);
  }
}

const out = process.argv[2];
const file = out ? openSync(out, 'w') : null;
/** One case: what goes in, and what the old code makes of it. */
export function put(name, input, output) {
  writeSync(file, JSON.stringify({ name, in: input, out: output }) + '\n');
}
process.on('exit', () => file !== null && closeSync(file));

const made = root + 'artifact/replay-tapes/';
/** A finished call as the video gets it: { rec, plan, review }. Kept in artifact/ after the first time. */
export function tape(call, seed, { ticks = 1200, officers = 1 } = {}) {
  mkdirSync(made, { recursive: true });
  const name = `${made}${call}-${seed}-${ticks}-${officers}.json`;
  if (!existsSync(name)) {
    const incident = CATALOG.incidents.find((x) => x.id === call);
    if (!incident) throw Error('No call ' + call);
    const world = createWorld(CATALOG.levels[incident.level], incident, { seed, driverMode: 'random' });
    for (let i = 1; i < officers; i++) addOfficer(world, 'Officer ' + (i + 1));
    const bots = world.officers.map((_, i) => chaosBot(seed + i));
    for (let i = 0; i < ticks; i++) {
      const inputs = bots.map((b, k) => b(world, k));
      stepAll(world, inputs);
    }
    const rec = toRecording(world);
    const review = computeReview(rec);
    writeFileSync(name, JSON.stringify({ rec, review, plan: buildAdaptivePlan(rec, review, incident.intro, { level: CATALOG.levels[incident.level] }) }));
  }
  return JSON.parse(readFileSync(name, 'utf8'));
}
/** Calls that between them have cars, animals, medics, bystanders, several suspects and fire. */
export const CALLS = ['traffic-stop', 'bank-heist', 'alley-prowler'];
export const SEEDS = [1, 7, 11];
export { CATALOG };
