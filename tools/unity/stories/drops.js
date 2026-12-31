/* global game, how */
// A suspect goes down, seen from the side: tased, shot in the chest, punched or taken down. Or somebody walks past, to watch the feet. To film
// once as it is and once with --old-tasers, --old-falls or --old-stride. `how` goes in front: { what: 'taser', 'shot', 'fist', 'down' or 'walk' }.
(() => {
  const host = () => game.test.app().host;
  const w = () => host().world();
  const walk = how.what === 'walk';
  const tool = { taser: 2, shot: 1, fist: 0, down: 0 }[how.what];
  let start = -1;
  let begun = -1;
  let mark = -1;
  let hash = false;
  let eye = null;
  const him = () => (walk ? w().walkers[how.n ?? 3] : w().driver);
  const aside = () => {
    const c = game.test.app().views?.camera;
    if (!c || c.aside) return;
    c.aside = true;
    const own = Object.getPrototypeOf(c).updateMatrixWorld;
    c.updateMatrixWorld = function (force) {
      const kept = [this.position.clone(), this.quaternion.clone()];
      const p = him().pos;
      eye = walk || !eye ? { x: p.x, y: p.y ?? 0, z: p.z } : eye;
      this.position.set(eye.x + (walk ? 2.2 : 3.4), eye.y + 1.1, eye.z + (walk ? 1.6 : 0.4));
      this.lookAt(eye.x, eye.y + 0.6, eye.z);
      own.call(this, force);
      this.position.copy(kept[0]);
      this.quaternion.copy(kept[1]);
      for (const k of this.children) k.visible = false;
    };
  };
  globalThis.story = (now) => {
    if (start < 0) {
      start = now;
      const on = { seed: 2, driverMode: 'comply', twists: 'none', time: 'day' };
      host().start(walk ? { ...on, shift: { length: 3600 } } : { ...on, mission: 'traffic-stop' });
      game.keysAway();
      return '';
    }
    const t = now - start;
    if (t < 0.5) return '';
    if (!him()) return 'nobody there';
    aside();
    const [o, d] = [w().officer, w().driver];
    if (!walk) {
      const far = { fist: 0.9, down: 1.2 }[how.what] ?? 3;
      o.weapon = tool;
      if (t < 2) {
        Object.assign(d.pos, { x: o.pos.x, y: 0, z: o.pos.z - far });
        Object.assign(d, { state: 'standing', yaw: 0, t: 0, gunOut: false, knifeOut: false, compliance: 40 });
      } else if (begun < 0) begun = now;
      const since = begun < 0 ? -1 : now - begun;
      const [dx, dz] = [d.pos.x - o.pos.x, d.pos.z - o.pos.z];
      const again = how.what === 'taser' ? since < 0.1 : since < 3 && since % 0.4 < 0.1;
      game.test.press({
        yaw: Math.atan2(-dx, -dz),
        pitch: -Math.atan2(['fist', 'down'].includes(how.what) ? 0 : 0.35, Math.hypot(dx, dz)),
        [how.what === 'down' ? 'interact' : 'fire']: since >= 0 && again && !d.ragdoll,
      });
    }
    if (t > (walk ? 7 : 8)) return hash ? 'done' : ((hash = true), `HASH ${game.hash()}`);
    const m = Math.floor(t * 2);
    if (m === mark) return '';
    mark = m;
    const f = w().frames.at(-1);
    return walk
      ? ''
      : `${t.toFixed(1)} ${d.state} ${f?.driver.ragdoll ? `limp, hips ${f.driver.ragdoll[7]?.toFixed(2)}` : 'up'}`;
  };
})();
