import process from 'node:process';
import { createRng } from '../sim/src/rng.ts';
import { writeFileSync } from 'node:fs';
const r = createRng(13);
const values = new Float64Array(100000 * 10);
const edges = [0,-0,1,-1,Math.PI/2,Math.PI,Number.MAX_VALUE,Number.MIN_VALUE,709,-745,1e-300,1e300];
for (let i=0;i<values.length;i+=10) {
  const x = edges[i/10] ?? r.range(-1,1) * (i%30 ? 720 : 2**r.range(-1022,1023));
  const y = edges[i/10] === undefined ? r.range(-100,100) : -x;
  const z = r.range(-100,100);
  values.set([x,y,z,Math.sin(x),Math.cos(x),Math.tan(x),Math.atan2(y,x),Math.exp(x),Math.hypot(x,y),Math.hypot(x,y,z)],i);
}
writeFileSync(process.argv[2], values);
const results = [];
for (const seed of [0,1,7,2147483648,4294967295]) {
  const rng = createRng(seed);
  let t=0;
  for (let i=0;i<20000;i++) {
    t+=1/30;
    results.push(rng.next(),rng.range(-8,3),rng.pick([2,8,11]),rng.state(),t);
  }
}
writeFileSync(process.argv[2]+'.rng',new Float64Array(results));
