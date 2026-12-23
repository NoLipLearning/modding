import { test } from 'vitest';
import { writeFileSync } from 'node:fs';
import { createWorld, emptyInput, step } from '../src/index';
import { hitCivilian } from '../src/combat';
import { NEIGHBOURS } from '../src/ragdoll/body';
import { CATALOG } from '../test/content';
test('x', () => {
  const out: unknown[] = [];
  for (const [weapon, dmg, part, zone] of [['shotgun', 90, 1, 'torso'], ['pistol', 34, 1, 'torso'], ['pistol', 100, 0, 'head'], ['beanbag', 0, 1, 'torso']] as const)
    for (let n = 0; n < 6; n++) {
      const w = createWorld(CATALOG.levels['neighborhood']!, CATALOG.incidents.find((i) => i.id === 'motel-noise')!, { seed: 3 + n * 7, driverMode: 'comply', twists: 'none' } as never);
      const c = w.civilians[0]!;
      for (let i = 0; i < 30; i++) step(w, emptyInput(w));
      c.pos.x = 0; c.pos.z = -45; c.yaw = Math.PI; w.officer.pos.x = 0; w.officer.pos.z = -48;
      c.path = []; step(w, emptyInput(w)); c.pos.x = 0; c.pos.z = -45; c.yaw = Math.PI;
      hitCivilian(w, c.id, zone, dmg, 'officer', weapon === 'beanbag' ? weapon : 'pistol', { part, dir: { x: 0, y: 0, z: 1 }, weapon });
      const fs: number[][] = [];
      for (let i = 0; i < 240; i++) { const b = w.bodies?.[c.id]; if (b) fs.push(Array.from(b.rd.pos)); step(w, emptyInput(w)); }
      out.push({ name: `${weapon} ${zone} ${n}`, fs });
    }
  writeFileSync('/tmp/zz.json', JSON.stringify({ out, nb: NEIGHBOURS }));
});
