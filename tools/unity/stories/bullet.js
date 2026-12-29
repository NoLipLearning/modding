/* global game, document */
// A recorded torso hit for the replay camera. The game resolves the shot.
(() => {
  let start;
  let opened = false;
  let playing;
  globalThis.story = (now) => {
    const host = game.test.app().host;
    if (start === undefined) {
      start = now;
      host.start({ mission: 'traffic-stop', seed: 3, driverMode: 'comply', twists: 'none' });
      host.world().officer.pos = { x: -2.6, y: 0, z: 4.5 };
      host.world().driver.exitAt = 0;
      game.keysAway();
      return '';
    }
    const t = now - start;
    if (t > 45) throw new Error('The incident player did not complete the preview');
    if (host.mode() === 'play') {
      const { officer, driver } = host.world();
      const dx = driver.pos.x - officer.pos.x,
        dz = driver.pos.z - officer.pos.z;
      game.test.press({
        yaw: Math.atan2(-dx, -dz),
        pitch: Math.atan2(0.92 - 1.38, Math.hypot(dx, dz)),
        weapon: 1,
        aim: true,
        fire: t > 4 && t < 4.06,
      });
      if (t > 9 && !host.world().mission.ended) {
        const w = host.world();
        if (!w.events.some((e) => e.type === 'shot' && e.hit?.kind === 'driver' && e.hit.zone === 'torso'))
          throw new Error('No recorded torso hit');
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
      if (now - playing > 20) return 'done';
    }
    return '';
  };
})();
