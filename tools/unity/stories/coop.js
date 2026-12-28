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
  if (!guest) then(1.5, () => click('coopStart'));
  then(0, () => say({ me: extra().coop().me, at: where() }), () => host().mode() === 'play' && host().world().officers.length === 2);
  take(2, '2-start');
  // Sam walks ahead and Eric watches; then Eric walks and Sam watches.
  then(1, () => (guest ? press({ move: { x: 0, z: 1 } }) : ''));
  then(2, () => (guest ? press({}) : ''));
  then(1, () => say({ walked: where(), mates: extra().viewTeammates() }));
  take(0.1, '3-sam-walked');
  then(0.5, () => (guest ? press({ weapon: 2 }) : ''));
  then(1, () => (guest ? press({ weapon: 2, pitch: 0.4, fire: true }) : ''));
  take(0.4, '4-taser');
  then(1, () => (guest ? press({ weapon: 0 }) : press({ move: { x: 0, z: 1 } })));
  then(1.5, () => press({}));
  take(1.5, '5-eric-walked');
  then(0.1, () => say({ end: where(), lag: extra().coop().status }));
  // A bug report goes to the server on this computer, and nowhere else.
  if (!guest) {
    then(0.2, () => click('bugHint'));
    then(1, () => ((document.getElementById('bugText').value = 'A test from the co-op story'), ''));
    take(0.3, '6-bug');
    then(0.1, () => click('bugSend'));
    take(2, '7-bug-sent');
    then(0.1, () => say({ bug: document.getElementById('bugStatus').textContent, now: document.getElementById('bugNow').textContent }));
  }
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
