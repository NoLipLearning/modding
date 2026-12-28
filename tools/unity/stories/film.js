/* global console */
/* global game, document */
// The last seconds of a call as a video with a bug report. Run with --live, so that sound and picture keep the clock on the wall.
// Nothing is sent: with --film nothing leaves this computer. The video lands in the check's own folder for downloads.
(() => {
  const host = () => game.test.app().host;
  const steps = [];
  const then = (s, f) => steps.push({ s, f });
  const take = (s, name) => then(s, () => `take ${name}`);
  const note = () => document.getElementById('bugClipNote').textContent;
  const press = (yaw, more = {}) => (game.test.press({ yaw, pitch: -0.05, ...more }), '');

  then(0.2, () => (host().start({ mission: 'traffic-stop', seed: 7, driverMode: 'comply', twists: 'none' }), ''));
  // Something that moves and something that bangs, to hold the two against each other.
  for (let i = 0; i < 24; i++) then(0.5, () => press(Math.sin(i / 3) * 0.6, i % 6 === 4 ? { weapon: 1, fire: true } : { weapon: 1 }));
  take(0.2, '1-playing');
  then(0.2, () => (document.getElementById('bugHint').click(), ''));
  take(1.5, '2-report');
  then(0.1, () => note());
  then(0.1, () => document.querySelector('[data-view=bug] .bugClip + .note').textContent.replace(/\s+/g, ' ').trim());
  then(0.1, () => ((document.getElementById('bugText').value = 'A test'), document.getElementById('bugSend').click(), ''));
  take(3, '3-sent');
  then(0.1, () => document.getElementById('bugStatus').textContent);
  // For --sentry: one crash, told twice, arrives once.
  for (let i = 0; i < 2; i++) then(0.1, () => (console.error(new TypeError('a crash for the check')), ''));
  then(1, () => 'done');

  let at = null;
  let n = 0;
  globalThis.story = (now) => {
    at ??= now;
    if (n >= steps.length || now - at < steps[n].s) return '';
    at = now;
    return String(steps[n++].f() ?? '');
  };
})();
