/* global game, document */
// Play a short recording through the incident player.
(() => {
  let start;
  let opened = false;
  let playing;
  globalThis.story = (now) => {
    const host = game.test.app().host;
    if (start === undefined) {
      start = now;
      host.start({ mission: 'traffic-stop', seed: 7, driverMode: 'comply', twists: 'none' });
      game.keysAway();
      return '';
    }
    const t = now - start;
    if (t > 45) throw new Error('The incident player did not complete the preview');
    if (host.mode() === 'play') {
      game.test.press({ yaw: Math.sin(t * 1.2) * 0.38, pitch: -0.06, weapon: 1, fire: t > 4 && t < 4.06 });
      if (t > 9 && !host.world().mission.ended) {
        const w = host.world();
        w.mission.ended = true;
        w.mission.endAt = w.t;
      }
    } else if (!opened && document.getElementById('watchBtn')) {
      opened = true;
      document.getElementById('watchBtn').click();
    } else if (host.mode() === 'video') {
      if (playing === undefined) {
        playing = now;
        return 'Replay started';
      }
      if (now - playing > 17) return 'done';
    }
    return '';
  };
})();
