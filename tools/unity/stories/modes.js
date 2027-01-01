/* global game */
// Free roam by day and by night, then the horde: --story=tools/unity/stories/modes.js --film=<folder>
(() => {
  const host = () => game.test.app().host;
  const steps = [];
  const then = (s, f) => steps.push([s, f]);
  const take = (s, name) => then(s, () => `take ${name}`);
  const press = (yaw, p = {}) => then(0.1, () => (game.test.press({ yaw, pitch: -0.05, ...p }), ''));
  const tell = () => then(0.1, () => { const w = host().world(); return JSON.stringify({ mode: host().mode(), people: w.civilians?.length, cars: w.cars?.length, at: w.officer.pos, hp: w.officer.health }); }); // prettier-ignore
  for (const time of ['day', 'night']) {
    then(0.3, () => (host().start({ shift: { freeRoam: true }, seed: 11, driverMode: 'comply', twists: 'none', firstShift: false, time }), '')); // prettier-ignore
    take(1, `${time}-1`);
    then(0.1, () => { const o = host().world().officer; [o.pos.x, o.pos.z] = [6.5, -80]; return ''; }); // prettier-ignore
    press(0);
    take(1.5, `${time}-2`);
    press(Math.PI, { move: { x: 0, z: 1 } });
    take(3, `${time}-3`);
    press(Math.PI / 2);
    take(1, `${time}-4`);
    tell();
  }
  then(0.3, () => (host().start({ horde: true, seed: 7, driverMode: 'comply' }), ''));
  press(0);
  for (const [i, s] of [2, 6, 8, 10].entries()) take(s, `horde-${i + 1}`);
  tell();
  then(0.5, () => 'done');
  let at = null;
  let n = 0;
  globalThis.story = (now) => {
    at ??= now;
    if (n >= steps.length || now - at < steps[n][0]) return '';
    at = now;
    return String(steps[n++][1]() ?? '');
  };
})();
