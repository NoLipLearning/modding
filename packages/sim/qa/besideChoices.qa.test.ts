import { expect, test } from 'vitest';
import { addOfficer, createWorld, emptyInput, sceneChoices, stepAll } from '../src/index';
import { personOf } from '../src/stage';
import { CATALOG } from '../test/content';

/**
 * A second officer's own talk (`beside`), while the first is busy with the main man: every choice in it comes up,
 * is said and leads on (Dec 26). `everyChoice` plays one officer, who never gets to these.
 */
const talks = CATALOG.incidents.flatMap((c) =>
  (c.scenes ?? []).flatMap((s, at) =>
    s.beside && s.with && s.nodes.some((n) => n.fork) ? [[c.id, s.id, at] as const] : [],
  ),
);
/** Talks with tests of their own, about what each officer can know: `barCase.qa.test.ts` and `coop` in the unit tests. */
const ELSEWHERE = ['bar-fight', 'domestic-3b'];

test.each(talks.filter(([id]) => !ELSEWHERE.includes(id)))('%s, %s: every choice is said', (id, _, at) => {
  const call = CATALOG.incidents.find((c) => c.id === id)!;
  const scene = call.scenes![at]!;
  const left = new Set(scene.nodes.flatMap((n) => (n.fork?.choices ?? []).map((_c, i) => `${n.id}:${i}`)));
  for (let run = 0; left.size && run < 12; run++) {
    const w = createWorld(CATALOG.levels.neighborhood!, call, { seed: run + 2, driverMode: 'comply' });
    addOfficer(w, 'Partner');
    for (const f of [scene.if ?? [], scene.beside!].flat())
      if (/^[a-z]\w+$/i.test(f) && f !== 'apart' && f !== 'coop') w.mission.flags.push(f);
    let quiet = 0;
    for (let n = 0; n < 110 * 30 && quiet < 25 * 30; n++) {
      const who = personOf(w, scene.with!)!.pos;
      for (const o of w.officers) o.hp = 1e6;
      // The first is with the main man, and lets him talk.
      w.officers[0]!.pos = { x: w.driver.pos.x + 1.5, y: 0, z: w.driver.pos.z - 0.3 };
      w.officers[1]!.pos = { x: who.x + 1.2, y: 0, z: who.z };
      const inputs = w.officers.map((_o, i) => emptyInput(w, i));
      const mine = (c: { choice: unknown }) =>
        scene.nodes.some((x) => x.fork?.choices.includes(c.choice as never));
      // Whatever else that person has to say first is answered too.
      const all = sceneChoices({ ...w, officer: w.officers[1]! });
      const open = all.filter(mine);
      const key = (c: (typeof open)[number]) => {
        const node = scene.nodes.find((x) => x.fork?.choices.includes(c.choice));
        return node ? `${node.id}:${node.fork!.choices.indexOf(c.choice)}` : '';
      };
      const pick = open.find((c) => left.has(key(c))) ?? all[run % (all.length || 1)];
      if (pick && n % 15 === 0) {
        inputs[1]!.ask = pick.id;
        left.delete(key(pick));
      }
      // The first officer keeps his own talk going, but not in a hurry.
      const his = sceneChoices(w).filter((c) => !mine(c));
      if (his.length && n % 90 === 45) inputs[0]!.ask = his[(run + n) % his.length]!.id;
      if (open.length) quiet = 1;
      else if (quiet) quiet += 1;
      stepAll(w, inputs);
    }
  }
  expect([...left]).toEqual([]);
});
