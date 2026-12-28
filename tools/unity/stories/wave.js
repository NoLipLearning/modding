/* global game */
// The horde's counter and the radio both want the top of the screen: they must not be drawn over each other.
(() => {
  const steps = [
    [0.2, () => (game.test.app().host.start({ horde: true, seed: 12, driverMode: 'comply' }), '')],
    [1.5, () => 'take 1'],
    [1.5, () => 'take 2'],
    [2, () => 'take 3'],
    [0.3, () => 'done'],
  ];
  let at = null;
  let n = 0;
  globalThis.story = (now) => {
    at ??= now;
    if (n >= steps.length || now - at < steps[n][0]) return '';
    at = now;
    return steps[n++][1]();
  };
})();
