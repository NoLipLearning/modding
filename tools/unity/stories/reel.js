/* global game, document */
// The best moments of a shift as one video, from the shift report. Run with --live; it lands in the check's own folder for downloads.
(() => {
  const host = () => game.test.app().host;
  const shift = () => host().extra.shift();
  const steps = [];
  const then = (s, f) => steps.push({ s, f });
  const take = (s, name) => then(s, () => `take ${name}`);
  const wait = (f) => steps.push({ s: 0.1, until: f, f: () => '' });
  const press = (yaw, more = {}) => (game.test.press({ yaw, pitch: -0.05, ...more }), '');
  const $ = (id) => document.getElementById(id);

  then(0.2, () => {
    host().start({ shift: { length: 600 }, seed: 11, driverMode: 'comply', twists: 'none', firstShift: false, time: 'night' });
    shift().nextOnViewAt = 1e9;
    shift().nextCallAt = shift().t + 1;
    return '';
  });
  wait(() => shift().calls[0]);
  then(1, () => (game.test.hands.key('KeyY', true), ''));
  then(0.1, () => (game.test.hands.key('KeyY', false), ''));
  then(0.5, () => {
    const c = shift().calls[0];
    [shift().patrol.officer.pos.x, shift().patrol.officer.pos.z] = [c.at.x, c.at.z];
    return '';
  });
  wait(() => shift().call);
  for (let i = 0; i < 16; i++) then(0.5, () => press(Math.sin(i / 3) * 0.6, i % 6 === 4 ? { weapon: 1, fire: true } : { weapon: 1 }));
  then(0.1, () => {
    const w = shift().call;
    [w.mission.ended, w.mission.endAt] = [true, w.t];
    return '';
  });
  wait(() => !shift().call);
  then(0.5, () => {
    shift().nextCallAt = 1e9;
    shift().length = shift().t + 0.1;
    return '';
  });
  steps.push({ s: 2, until: () => $('reelBtn'), f: () => 'take 1-report' });
  then(0.3, () => ($('reelBtn').click(), ''));
  take(1.5, '2-making');
  wait(() => $('clipBack'));
  then(0.1, () => $('clipUi').textContent);
  take(0.2, '3-saved');
  then(0.5, () => 'done');

  let at = null;
  let n = 0;
  globalThis.story = (now) => {
    at ??= now;
    if (n >= steps.length || now - at < steps[n].s || (steps[n].until && !steps[n].until())) return '';
    at = now;
    return String(steps[n++].f() ?? '');
  };
})();
