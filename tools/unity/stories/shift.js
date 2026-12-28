/* global game, document */
// A patrol shift from the first radio line to the report and its video: get in the car, drive, take a call, end it.
// Run by the finished Unity game: --story=tools/unity/stories/shift.js --film=<folder>
(() => {
  const app = () => game.test.app();
  const host = () => app().host;
  const shift = () => host().extra.shift();
  const look = (yaw, pitch = -0.05) => ({ yaw, pitch });
  const steps = [];
  /** Waits `s` seconds, then does `f`; what it returns ("take x") goes to Unity. */
  const then = (s, f) => steps.push({ s, f });
  const take = (s, name) => then(s, () => `take ${name}`);
  const say = (x) => JSON.stringify(x);

  then(0.2, () => {
    host().start({ shift: { length: 600 }, seed: 11, driverMode: 'comply', twists: 'none', firstShift: false, time: 'night' });
    const s = shift();
    s.nextOnViewAt = 1e9;
    s.nextCallAt = s.t + 4;
    return '';
  });
  take(1, '01-start');
  then(0.1, () => {
    const o = host().world().officer;
    const c = host().world().cars[0];
    [o.pos.x, o.pos.z] = [4.45, -93.15];
    game.test.press({ ...look(Math.PI), interact: true });
    return say({ car: c.pos, yaw: c.yaw });
  });
  then(0.1, () => (game.test.press({ ...look(Math.PI), flashlightToggle: true }), ''));
  then(0.1, () => (game.test.press(look(Math.PI)), say({ seated: host().world().officer.seated })));
  take(0.5, '02-in-the-car');
  then(0.1, () => (game.test.press({ ...look(Math.PI), move: { x: 0, z: 1 } }), ''));
  take(2, '03-driving');
  take(1.5, '04-offer');
  then(0.1, () => (game.test.hands.key('KeyY', true), ''));
  then(0.1, () => (game.test.hands.key('KeyY', false), say({ call: shift().calls[0]?.state, speed: host().world().cars[0].speed, z: host().world().cars[0].pos.z })));
  take(1.5, '05-on-the-way');
  then(0.1, () => (game.test.press({ ...look(Math.PI), move: { x: 0, z: -1 } }), ''));
  take(0.7, '06-braking');
  steps.push({ s: 0, until: () => Math.abs(host().world().cars[0].speed) < 0.3, f: () => (game.test.press(look(Math.PI)), '') });
  then(1.2, () => (game.test.press({ ...look(Math.PI), interact: true }), ''));
  then(0.1, () => (game.test.press(look(Math.PI)), say({ seated: host().world().officer.seated })));
  take(0.6, '07-out');
  then(0.1, () => {
    const s = shift();
    const c = s.calls[0];
    [s.patrol.officer.pos.x, s.patrol.officer.pos.z] = [c.at.x, c.at.z];
    return '';
  });
  take(1.5, '08-on-scene');
  then(0.1, () => say({ call: shift().calls[0].state, id: host().world().incident.id }));
  take(6, '09-the-call');
  then(0.1, () => {
    const w = shift().call;
    w.mission.ended = true;
    w.mission.endAt = w.t;
    return '';
  });
  take(1.5, '10-back');
  then(0.1, () => {
    const s = shift();
    s.nextCallAt = 1e9;
    s.length = s.t + 0.1;
    return say({ call: s.calls[0].state, grade: s.calls[0].result?.grade });
  });
  take(2.5, '11-report');
  then(0.1, () => {
    const b = [...document.querySelectorAll('#shiftCalls li button')].find((x) => x.textContent.includes('Video'));
    b?.click();
    return say({ mode: host().mode(), video: !!b });
  });
  take(3, '12-video');
  take(6, '13-video');
  take(6, '14-video');
  take(8, '15-video');
  then(0.5, () => 'done');

  let at = null;
  let n = 0;
  globalThis.story = (now) => {
    at ??= now;
    if (n >= steps.length) return '';
    if (now - at < steps[n].s || steps[n].until?.() === false) return '';
    at = now;
    return String(steps[n++].f() ?? '');
  };
})();
