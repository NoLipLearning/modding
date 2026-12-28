/* global game, how */
// One round in the leg of an armed man beside a coffee table, the same every time, to film and measure it (docs/unity-port.md).
// `how` goes in front of this file: { rule: does he go down for it (WorldOpts.legShots), from: where the officer stands,
// him: where he stands, knee: 'kneeL' or 'kneeR', run: he runs there first and is shot `near` metres from it,
// cam: seen from here instead (from, to), cuff: his hands go behind his back this long after the shot }.
(() => {
  const host = () => game.test.app().host;
  const w = () => host().world();
  const log = [];
  let start = -1;
  let shot = false;
  let hash = '';
  const deep = { unity: {}, rules: {} };
  const put = () => {
    const [o, d] = [w().officer, w().driver];
    for (const c of w().civilians) c.pos = { x: 12, y: 0, z: 7 };
    Object.assign(o.pos, { x: how.from[0], z: how.from[1] });
    o.hp = 100;
    if (shot) return;
    d.pos = { x: how.him[0], y: 0, z: how.him[1] };
    d.yaw = Math.atan2(o.pos.x - d.pos.x, o.pos.z - d.pos.z) + (how.turn ?? 0);
  };
  const look = (x, y, z, more) => {
    const o = w().officer;
    const [dx, dz] = [x - o.pos.x, z - o.pos.z];
    game.test.press({
      yaw: Math.atan2(-dx, -dz),
      pitch: Math.atan2(y - 1.38, Math.hypot(dx, dz)),
      weapon: 1,
      ...more,
    });
  };
  // From the side: the picture is taken from `how.cam` (from, to), and what the officer holds is left out.
  const aside = () => {
    const c = game.test.app().views.camera;
    if (!how.cam || c.aside) return;
    c.aside = true;
    const own = Object.getPrototypeOf(c).updateMatrixWorld;
    c.updateMatrixWorld = function (force) {
      const [x, y, z, tx, ty, tz] = how.cam;
      const kept = [this.position.clone(), this.quaternion.clone()];
      this.position.set(x, y, z);
      this.lookAt(tx, ty, tz);
      own.call(this, force);
      this.position.copy(kept[0]);
      this.quaternion.copy(kept[1]);
      for (const k of this.children) k.visible = false;
    };
  };
  globalThis.story = (now) => {
    if (start >= 0) aside();
    if (start < 0) {
      host().start({ mission: 'domestic-3b', seed: 5, driverMode: 'fight', twists: 'none', time: 'night' });
      if (how.rule) w().opts.legShots = true;
      start = now;
      game.keysAway();
      return '';
    }
    const t = now - start;
    const d = w().driver;
    if (!shot) {
      if (d.legHits) {
        shot = now;
        return `HIT at ${t.toFixed(2)} part ${w().events.findLast((e) => e.type === 'shot')?.hit?.part} state ${d.state}`;
      }
      const off = how.run && t > 3;
      if (!off) {
        put();
        d.state = 'armed';
        d.t = 1;
      } else {
        // He makes a run for it, gun in hand, straight at what is in the way.
        Object.assign(w().officer.pos, { x: how.from[0], z: how.from[1] });
        if (d.state !== 'flee') d.state = 'flee';
        d.dashTo = { x: how.run[0] - 3, y: 0, z: how.run[1] };
        d.path = [{ x: how.run[0], y: 0, z: how.run[1] }];
        d.pathAt = 1e9;
      }
      d.gunOut = true;
      d.fireCd = 99;
      // At the knee as it is drawn.
      const e = game.test.app().views.driver.pivots[how.knee].matrixWorld.elements;
      look(e[12], e[13], e[14], {
        aim: true,
        fire: how.run
          ? off && Math.hypot(d.pos.x - how.run[0], d.pos.z - how.run[1]) < how.near
          : t > 3 && t < 3.05,
      });
      if (t > 6) return 'done';
      return '';
    }
    put();
    if (d.state === 'armed') d.fireCd = 99;
    const s = now - shot;
    if (how.cuff && s > how.cuff) d.handsBehind = true;
    if (!how.still) look((d.pos.x + how.him[0]) / 2, 0.35, (d.pos.z + how.him[1]) / 2, { aim: s < 1.2 });
    const a = game.test.apart?.();
    if (a) {
      for (const who of ['unity', 'rules']) {
        for (const k in a[who]) deep[who][k] = Math.max(deep[who][k] ?? 0, a[who][k]);
        // For how many pictures he is more than 3 cm into something.
        if (Math.max(a[who].room, a[who].floor, a[who].self) > 0.03)
          deep[who].pictures = (deep[who].pictures ?? 0) + 1;
      }
      const late = s > 2 ? 'after' : 'falling';
      deep[late] = Math.max(deep[late] ?? 0, a.worst);
    }
    const mark = Math.floor(s * 4);
    if (mark !== log.length && s < 9) {
      log.push(mark);
      const cm = (c) =>
        `${(c.room * 100).toFixed(0)}/${(c.floor * 100).toFixed(0)}/${(c.self * 100).toFixed(0)}`;
      return `${s.toFixed(2)} ${d.state} at ${d.pos.x.toFixed(2)} ${d.pos.z.toFixed(2)}${a ? ` apart ${a.hips.toFixed(2)} ${a.worst.toFixed(2)} clip cm ${cm(a.unity)} rules ${cm(a.rules)} each ${a.each.join(' ')}` : ''}`;
    }
    if (s > 9 && !hash)
      return `HASH ${(hash = game.hash())} DEEP ${JSON.stringify(deep, (_, v) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v))} THINGS ${game.test
        .strewn()
        .things.map((v) => v.toFixed(3))
        .join(' ')}`;
    return s > 9.2 ? 'done' : '';
  };
})();
