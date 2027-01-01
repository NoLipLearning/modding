/* global game */
// The on-screen display on a traffic stop: strip and captions, both wheels, the Tab list, the notebook, the pause menu over it and away again.
(() => {
  const host = () => game.test.app().host, key = (c, d) => (game.test.hands.key(c, d), '');
  const steps = [], then = (s, f) => steps.push([s, f]), take = (n, s = 0.5) => then(s, () => `take ${n}`);
  const hold = (c, n) => { then(0.1, () => key(c, true)); take(n, 0.6); then(0.1, () => key(c, false)); then(0.6, () => ''); };
  const tap = (c) => { then(0.1, () => key(c, true)); then(0.1, () => key(c, false)); };
  then(0.2, () => (host().start({ mission: 'traffic-stop', seed: 3, driverMode: 'comply', twists: 'none', time: 'day' }), ''));
  take('01-start', 1.5); take('02-later', 3);
  hold('KeyT', '03-orders'); hold('KeyB', '04-gear');
  tap('Tab'); take('05-tab'); tap('Tab'); take('06-tab-away');
  tap('KeyJ'); take('07-notebook'); tap('KeyJ'); take('08-notebook-away');
  tap('Escape'); take('09-pause'); tap('Escape'); take('10-back', 1); take('11-last', 3);
  then(0.2, () => 'done');
  let at, n = 0;
  globalThis.story = (now) => {
    at ??= now;
    if (now - at < steps[n][0]) return '';
    at = now;
    return steps[n++][1]();
  };
})();
