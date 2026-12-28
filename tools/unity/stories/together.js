/* global game, how, hosts, location */
// One player of tools/unity/net/together.mjs, in the real Unity game. `how` goes in front of this file:
// { port, code: the room to join (none: opens one), shoot: at his knee once he runs, shove: puts a thing somewhere else, late }.
(() => {
  location.search = `?server=ws://127.0.0.1:${how.port}/ws`;
  // Nobody talks in a check, and nothing goes over the network but the call.
  hosts.voice = new Proxy({}, { get: (_, k) => () => (k === 'Take' ? null : k === 'Ice') });
  const app = () => game.test.app();
  const w = () => app().host.world();
  let asked = false;
  let last = -1;
  let shoved = false;
  let hit = -1;
  let three = -1;
  globalThis.story = () => {
    if (!asked) {
      asked = true;
      game.keysAway();
      if (how.code) app().coop.join(how.code, how.name);
      else app().coop.host(how.name, { incidentId: 'domestic-3b' });
      return 'ASKED';
    }
    if (app().coop.status !== 'playing' || !w()) return '';
    const d = w().driver;
    if (hit < 0 && d.legDrop) hit = d.legDrop.at;
    if (how.shoot) {
      const o = w().officer;
      const e = app().views.driver.pivots.kneeR.matrixWorld.elements;
      const [dx, dz] = [e[12] - o.pos.x, e[14] - o.pos.z];
      game.test.press({
        yaw: Math.atan2(-dx, -dz),
        pitch: Math.atan2(e[13] - 1.38, Math.hypot(dx, dz)),
        weapon: 1,
        aim: hit < 0,
        fire: hit < 0 && d.state === 'flee' && Math.hypot(d.pos.x - 2.6, d.pos.z - 3.5) < 1.35,
      });
    }
    const { t, bodies, things } = game.test.strewn();
    if (how.shove && !shoved && hit > 0 && t > hit + 10) {
      shoved = true;
      hosts.limp.Put(how.shove, 4.5, 0.05, 1.2, 0, 0, 0, 1);
      return 'SHOVED';
    }
    // Everybody stays until the one who comes late has been there for a while.
    if (three < 0 && w().officers.length > 2) three = w().t;
    if (hit > 0 && w().t > hit + 22 && three > 0 && w().t > three + 4) return 'done';
    if ((hit < 0 && !how.late) || t === last) return '';
    last = t;
    const n = (v) => v.map((x) => x.toFixed(4)).join(' ');
    return `TICK ${t.toFixed(3)}|${n(bodies)}|${n(things)}`;
  };
})();
