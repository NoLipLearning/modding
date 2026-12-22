import { addOfficer } from '../src/world';
import { expect, test } from 'vitest';
import { makeWorld } from './helpers';
import { recordFrame, thinFrames } from '../src/recorder';
test('old calls retain exact changes of possession, brief draws and shot frames', () => {
  const w = makeWorld({ seed: 3 });
  w.frames = [];
  for (let i = 0; i < 90; i++) {
    w.t = i / 30;
    w.officer.weapon = i === 7 ? 2 : 1;
    w.driver.gunOut = i < 8;
    w.groundGun.visible = i >= 8;
    recordFrame(w);
  }
  w.t = 600;
  thinFrames(w);
  expect(w.frames.find((f) => f.t === 7 / 30)?.officer.weapon).toBe(2);
  expect(w.frames.find((f) => f.t === 8 / 30)?.groundGun.visible).toBe(true);
});

test('a single tick swap on a partner or a second suspect survives repeated thinning', () => {
  const w = makeWorld({ seed: 9 });
  const mate = w.officers[addOfficer(w)]!;
  w.extras.push({ ...w.driver });
  w.frames = [];
  for (let i = 0; i < 120; i++) {
    w.t = i / 30;
    mate.weapon = i === 17 ? 4 : 0;
    w.extras[0]!.knifeOut = i === 41;
    w.driver.phoneOut = i === 71;
    recordFrame(w);
  }
  for (const t of [100, 380, 700]) {
    w.t = t;
    thinFrames(w);
  }
  expect(w.frames.find((f) => f.t === 17 / 30)?.others?.[0]?.weapon).toBe(4);
  expect(w.frames.find((f) => f.t === 41 / 30)?.extras?.[0]?.knifeOut).toBe(true);
  expect(w.frames.find((f) => f.t === 71 / 30)?.driver.phoneOut).toBe(true);
});
