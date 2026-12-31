import { Buffer } from 'node:buffer';
import { performance } from 'node:perf_hooks';
import { pinned, stats } from './frozen.mjs';
pinned({
  "packages/client/src/render/water/waterGrid.ts": "cdf561e7dc67010de483c7bac7a7a0b9ec964f114d452a8962a7e9725e4d5a26",
  "packages/client/src/render/water/waterSurface.ts": "c323ebd255ac0001461870ab1b18d2c7e3c2f53bb28ea86196add343f9c66880",
  "packages/client/src/render/lensDrops.ts": "06fe2e917c824e9c662279fa2d86c16437defd0c2ab02facbdf2024008d31e78",
  "packages/client/src/render/liquid.ts": "f752d8cfe9b8e5b9feda835818f3e0ff5d2c56e8ac9dd64e8bb7a724e1b7c1c0",
  "packages/client/src/render/viewPass.ts": "d15cd648dfc2120cee4d5620db6d1ae3bd3ce70bed383294c3f32444a030ee64",
  "packages/client/src/render/sculpt/sdf.ts": "b7a47fd1787379c289fbd972c02983e6dfc53ff7504c669a0419d4872c1208b0",
  "packages/client/src/render/style.ts": "3a26593d48fb9a6b60abc29ef441a27fa4e5888df4d70856bffbdb267ab3380a"
});
const { WaterGrid } = await import('../../../packages/client/src/render/water/waterGrid.ts');
const { createWaterSurface } = await import('../../../packages/client/src/render/water/waterSurface.ts');
const { createLensDrops } = await import('../../../packages/client/src/render/lensDrops.ts');
let elapsed = 0;
for (const seed of [1, 7, 11]) {
  const g = new WaterGrid({ n: 16 });
  const surf = createWaterSurface(g);
  const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' };
  surf.mesh.material.onBeforeCompile(shader);
  const geo = surf.mesh.geometry;
  const lens = createLensDrops(() => 1);
  g.place(0, 0, (x,z) => x*.03+z*.01, x => x > .7 && x < .8);
  for (let i = 0; i < 310; i++) {
    const start = performance.now();
    if (i < 20) g.add(0, 0, seed, .4);
    if (i === 14) g.push(0, 0, 2);
    if (i === 4 || i === 10 || i === 13) lens.hit(.15, seed+i);
    const dt = i === 6 ? .5 : 1/30;
    g.update(dt);
    surf.draw();
    lens.update(dt);
    elapsed += performance.now()-start;
    for (const field of [g.depth, g.rush, geo.attributes.position.array, geo.attributes.normal.array,
      shader.uniforms.uDepths.value.image.data, lens.data, geo.attributes.cellAt.array,
      new Int32Array(geo.index.array), new Float64Array([+surf.mesh.visible, ...surf.mesh.position.toArray()])]) {
      process.stdout.write(Buffer.from(new Uint8Array(field.buffer)));
    }
  }
}
stats(elapsed);
