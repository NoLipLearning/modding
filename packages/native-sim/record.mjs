import process from 'node:process';
import { CATALOG } from '../sim/test/content.ts';
import { createWorld, emptyInput, step, stateHash } from '../sim/src/world.ts';
import { appendFileSync, writeFileSync, readFileSync, existsSync } from 'node:fs';

// Preserve object aliases, insertion order, holes, RNG closures and non-JSON scalars.
function snapshot(world) {
  const seen = new Map();
  function visit(v, path) {
    if (v === undefined) return { $undefined: true };
    if (Object.is(v, -0)) return { $number: '-0' };
    if (typeof v === 'number' && !Number.isFinite(v)) return { $number: String(v) };
    if (typeof v === 'function') throw Error('Uncaptured function ' + path);
    if (!v || typeof v !== 'object') return v;
    if (seen.has(v)) return { $ref: seen.get(v) };
    seen.set(v, path);
    if (typeof v.next === 'function' && typeof v.state === 'function') return { $rng: v.state() };
    if (v instanceof Map) return { $map: visit([...v], path + '/$map') };
    if (v instanceof Set) return { $set: visit([...v], path + '/$set') };
    if (ArrayBuffer.isView(v)) return { $type: v.constructor.name, data: visit([...v], path + '/data') };
    if (Array.isArray(v)) return Array.from(v, (_, i) =>
      Object.hasOwn(v, i) ? visit(v[i], path + '/' + i) : { $hole: true });
    if (![null, Object.prototype].includes(Object.getPrototypeOf(v))) throw Error('Unsupported ' + path);
    return Object.fromEntries(Object.entries(v).map(([k, x]) =>
      [k, visit(x, path + '/' + k.replaceAll('~', '~0').replaceAll('/', '~1'))]));
  }
  return visit(world, '');
}

const [dir, call = 'traffic-stop', raw = '7', count = '5'] = process.argv.slice(2);
const seed = Number(raw);
if (!Number.isSafeInteger(seed) || !Number.isSafeInteger(+count) || +count < 1) throw Error('Bad arguments');
const incident = CATALOG.incidents.find(x => x.id === call);
if (!incident) throw Error('Unknown call ' + call);
const start = () => createWorld(CATALOG.levels[incident.level], incident, { seed, driverMode: 'random' });
const tape = dir + '/inputs.json';
if (!existsSync(tape)) {
  const idle = emptyInput(start());
  writeFileSync(tape, JSON.stringify({ call, seed, inputs: Array.from({ length: +count },
    (_, i) => ({ ...idle, yaw: idle.yaw + (i % 20) / 100, move: { x: 0, z: i % 12 < 6 ? 1 : 0 } })) }));
}
const data = JSON.parse(readFileSync(tape, 'utf8'));
if (data.seed !== seed || data.call !== call || !data.inputs.length) throw Error('Wrong tape');
const native = existsSync(dir + '/native.json') && JSON.parse(readFileSync(dir + '/native.json', 'utf8'));
const file = dir + (native ? '/candidate.ndjson' : '/reference.ndjson');
const world = start();
const drivers = [world.driver, ...world.extras];
const cast = [...drivers, ...world.civilians];
if (!native) {
  writeFileSync(dir + '/cast.json', JSON.stringify([
    ...drivers.map((d,i)=>({id:i?'extra'+(i-1):'driver',temper:d.temper.start,persona:d.personality?.id})),
    ...world.civilians.map(c=>({id:'civ:'+c.id,behavior:c.behavior}))
  ]));
} else {
  const initial = JSON.parse(readFileSync(dir + '/native-cast.json','utf8'));
  if (cast.length !== initial.length) throw Error('Cast length changed');
  for (const [i,p] of cast.entries()) {
    p.brain.traits = initial[i].traits;
    p.brain.rng = initial[i].rng;
  }
}
writeFileSync(file, '');
for (const [i, input] of [null, ...data.inputs].entries()) {
  if (i) step(world, globalThis.structuredClone(input));
  // Second run supplies dependencies. Apply native fields BEFORE hashing and capturing.
  if (native) {
    const row = native[i];
    world.seed = row.seed;
    world.tick = row.tick;
    world.t = row.t;
    if (i) world.officers[0].yaw = row.yaw;
  }
  appendFileSync(file, JSON.stringify({ call, seed, tick: i, input, state: snapshot(world),
    hash: stateHash(world) }) + '\n');
}
