/* global game, document */
// A clip to share, made from the report after a call: tall, wide, and the picture that is saved when the video fails.
// Run with --live; everything lands in the check's own folder for downloads.
(() => {
  const host = () => game.test.app().host;
  const steps = [];
  const then = (s, f) => steps.push({ s, f });
  const take = (s, name) => then(s, () => `take ${name}`);
  const press = (yaw, more = {}) => (game.test.press({ yaw, pitch: -0.05, ...more }), '');
  const wait = (f, name = '') => steps.push({ s: 0.1, until: f, f: () => name });
  const $ = (id) => document.getElementById(id);
  const click = (id) => ($(id) ? ($(id).click(), '') : `no ${id}`);
  const said = () => $('clipDone')?.textContent ?? $('clipUi')?.textContent ?? '';
  const over = () => !!$('clipBack');

  then(0.2, () => (host().start({ mission: 'traffic-stop', seed: 7, driverMode: 'comply', twists: 'none' }), ''));
  for (let i = 0; i < 16; i++) then(0.5, () => press(Math.sin(i / 3) * 0.6, i % 6 === 4 ? { weapon: 1, fire: true } : { weapon: 1 }));
  then(0.1, () => {
    const m = host().world().mission;
    [m.ended, m.endAt] = [true, host().world().t];
    return '';
  });
  wait(() => document.querySelector('.btn.share'));
  take(2, '1-report');
  // The same clip loops under the headline as soon as it is made.
  wait(() => $('autoReplay'));
  take(2.5, '1-replay');
  // Tall, as it comes; then wide; then the one that goes wrong.
  for (const [k, make] of ['tall', 'wide', 'picture'].entries()) {
    if (k === 1) then(0.2, () => click('clipFormatBtn'));
    if (k === 2) then(0.1, () => (host().extra.clipFail?.(true) ?? game.test.app().host.clipFail?.(true), ''));
    then(0.3, () => (document.querySelector('.btn.share').click(), ''));
    if (k < 2) take(1, `${k * 2 + 2}-making`);
    wait(over);
    if (k === 2) {
      take(0.2, '6-failed');
      then(0.1, () => click('clipStill'));
      wait(() => /Picture saved|No picture/.test($('clipUi').textContent));
    }
    then(0.1, () => `${make}: ${said()}`);
    take(0.2, `${k * 2 + 3}-saved`);
    then(0.1, () => click('clipBack'));
  }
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
