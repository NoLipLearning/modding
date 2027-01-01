/* global game, room, server, document */
// Two games, one call. tools/unity/stories/coop.sh runs a server on this computer and two copies of the finished game, and puts
// `room` (null for the host, else the code) and `server` in front of this file.
(() => {
  const extra = () => game.test.app().host.extra;
  const host = () => game.test.app().host;
  const guest = room !== null;
  const steps = [];
  const then = (s, f, until) => steps.push({ s, f, until });
  const take = (s, name) => then(s, () => `take ${name}`);
  const say = (x) => JSON.stringify(x);
  const press = (p) => (game.test.press({ yaw: 0, pitch: -0.05, ...p }), '');
  const where = () => host().world().officers.map((o) => [o.pos.x, o.pos.z].map((v) => +v.toFixed(2)));
  const click = (id) => (document.getElementById(id).click(), '');

  then(0.5, () => {
    globalThis.location.search = `?server=${server}`;
    document.querySelector('#menu .home [data-go=coop]').click();
    const name = document.getElementById('coopName');
    name.value = guest ? 'Sam' : 'Eric';
    name.dispatchEvent({ type: 'input' });
    if (guest) document.getElementById('joinCode').value = room;
    return '';
  });
  then(0.5, () => click(guest ? 'joinBtn' : 'hostBtn'));
  then(0, () => say({ code: extra().coop().code }), () => /^[A-Z]{4}$/.test(extra().coop().code));
  then(0, () => say({ players: extra().coop().players }), () => extra().coop().players.length === 2);
  take(1, '1-lobby');
  if (!guest) then(1.5, () => click('coopShift'));
  then(0, () => say({ me: extra().coop().me, at: where() }), () => host().mode() === 'play' && host().world().officers.length === 2);
  take(2, '2-start');
  // Out of the door to the car, as anybody would: the server says where they are. Sam goes first and round the front.
  const mine = () => host().world().officers[extra().coop().me].pos;
  const west = Math.PI / 2;
  const walk = (yaw, there) => {
    then(0.1, () => press({ yaw, move: { x: 0, z: 1 } }));
    then(0, () => press({ yaw }), there);
  };
  if (guest) {
    walk(west, () => mine().x < 6);
    walk(Math.PI, () => mine().z > -89);
    walk(west, () => mine().x < 1.3);
    walk(0, () => mine().z < -92.8);
    then(0.3, () => press({ yaw: -west, interact: true }));
  } else {
    then(3, () => '');
    walk(west, () => mine().x < 4.7);
    then(0.3, () => press({ yaw: west, interact: true }));
  }
  then(0.3, () => press({ yaw: Math.PI }));
  then(0, () => '', () => host().world().officers.every((o) => o.seated));
  then(0.7, () => say({ seated: host().world().officers.map((o) => o.seated), at: where() }));
  take(0.1, '3-seated');
  if (!guest) then(0.2, () => press({ yaw: Math.PI, flashlightToggle: true }));
  then(0.2, () => press({ yaw: Math.PI, move: { x: 0, z: guest ? 0 : 1 } }));
  take(3, '4-driving');
  take(3, '5-driving');
  then(0.1, () => press({ yaw: Math.PI, move: { x: 0, z: guest ? 0 : -1 } }));
  then(2.5, () => press({ yaw: Math.PI }));
  then(1.5, () => say({ end: where(), cars: host().world().cars.map((c) => [c.pos.x, c.pos.z].map((v) => +v.toFixed(1))), lag: extra().coop().status }));
  take(0.1, '6-stopped');
  // The host leaves last: the guest still has pictures to take.
  then(guest ? 0.5 : 3, () => 'done');

  let at = null;
  let n = 0;
  globalThis.story = (now) => {
    at ??= now;
    if (n >= steps.length) return '';
    if (now - at < steps[n].s || steps[n].until?.() === false) return '';
    at = now;
    return String(steps[n++].f() ?? '');
  };
})();
