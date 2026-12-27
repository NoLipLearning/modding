// Plays a call with today's untouched rules in plain Node and prints how it ended (`stateHash`).
//   node build/check.mjs                 the fixed script below: any engine that runs the rules must print the same
//   node build/check.mjs proof.json      plays back what was pressed in the engine, and compares
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
const out = resolve(dirname(fileURLToPath(import.meta.url)), '../generated');
const box = vm.createContext({});
vm.runInContext(readFileSync(`${out}/rules.js`, 'utf8'), box);
const { rules } = box;
rules.load(readFileSync(`${out}/content.json`, 'utf8'));
const file = process.argv[2];
if (file) {
  const p = JSON.parse(readFileSync(file, 'utf8'));
  rules.start('traffic-stop', p.seed);
  for (const one of p.log) rules.tick(JSON.stringify(one));
  const same = rules.hash() === p.hash;
  console.log(
    `${p.log.length} ticks, seed ${p.seed}: engine ${p.hash}, today's rules ${rules.hash()}: ${same ? 'THE SAME' : 'DIFFERENT'}`,
  );
  process.exit(same ? 0 : 1);
}
for (const seed of [7, 8, 11, 12]) {
  rules.start('traffic-stop', seed);
  for (let t = 0; t < 1800; t++) rules.tick(JSON.stringify(script(t)));
  console.log(seed, rules.hash());
}
/** 60 seconds: walks up, says "step out" and "show me your hands", draws the taser and uses it every 5 seconds. */
function script(t) {
  const p = { yaw: 3.0, pitch: 0 };
  if (t > 60 && t < 180) p.move = { x: 0, z: 1 };
  if (t === 300) p.line = 'out';
  if (t === 600) p.line = 'hands';
  if (t === 700) p.weapon = 2;
  if (t > 750 && t % 150 === 0) p.fire = true;
  return p;
}
