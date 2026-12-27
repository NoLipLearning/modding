// Takes the street, the cars and the people out of the browser game as 3D files. `node export.mjs`, with the game served on PORT.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(here, '../generated');
mkdirSync(out, { recursive: true });
const seeds = (process.env.SEEDS ?? '7,8,11,12').split(',').map(Number);
const b = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const save = (n, d) => (
  writeFileSync(`${out}/${n}.glb`, Buffer.from(d, 'base64')),
  console.log(n, (d.length * 0.75) >> 10, 'KB')
);
// One page per job: a person (with his car) for each seed, and the place itself.
const open = async (seed, taser) => {
  const p = await b.newPage({ viewport: { width: 320, height: 180 } });
  p.on('pageerror', (e) => console.log('page', seed, e.message));
  await p.goto(`http://localhost:${process.env.PORT ?? 5199}/?test=1`, { timeout: 60000 });
  await p.waitForFunction(() => window.__ci?.start, null, { timeout: 60000 });
  await p.evaluate((seed) => void __ci.start({ mission: 'traffic-stop', seed }), seed);
  await p.waitForFunction(
    () =>
      __ci.scene.children.some((c) => c.name === 'level:route9') &&
      __ci.scene.children.some((c) => c.userData.person && c.visible),
    null,
    { timeout: 60000 },
  );
  if (taser) {
    await p.waitForTimeout(2500);
    await p.keyboard.press('2');
    await p.waitForTimeout(5000);
  } else await p.waitForTimeout(2500);
  // Nothing is drawn from here on: the exporter gets the whole processor.
  await p.evaluate(() => void (window.requestAnimationFrame = () => 0));
  return (fn, ...args) =>
    p.evaluate(
      async ([src, fn, args]) => {
        const x = await import(/* @vite-ignore */ src);
        const s = __ci.scene;
        if (fn === 'person') return x.person(s.children.find((c) => c.userData.person && c.visible));
        if (fn === 'inHand') return x.inHand(s.children.find((c) => c.type === 'PerspectiveCamera'));
        return x[fn](s, ...args);
      },
      [`/@fs${here}/sceneExport.ts`, fn, args],
    );
};
const jobs = (process.env.JOBS ?? 'people,street').split(',');
const work = [];
if (jobs.includes('people'))
  for (const seed of seeds)
    work.push(async () => {
      const run = await open(seed);
      save(`person_${seed}`, await run('person'));
      if (seed === seeds[0]) save('car', await run('car', -4.6, 7));
    });
if (jobs.includes('street'))
  work.push(async () => {
    const run = await open(seeds[0], true);
    save('taser', await run('inHand'));
    save('patrol', await run('car', -4.4, -3));
    const st = await run('street', [
      [-4.4, -3],
      [-4.6, 7],
    ]);
    save('street', st.glb);
    writeFileSync(`${out}/lights.json`, JSON.stringify({ lamps: st.lamps, fog: st.fog }));
  });
await Promise.all(work.map((w) => w()));
await b.close();
