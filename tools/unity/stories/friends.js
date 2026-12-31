/* global game, room, server, document, window, hosts, KeyboardEvent */
// Two games, one call, and a bug video. tools/unity/stories/coop.sh runs a server on this computer and two copies of the finished game, and puts
// `room` (null for the host, else the code) and `server` in front of this file.
(() => {
  const extra = () => game.test.app().host.extra;
  const host = () => game.test.app().host;
  const guest = room !== null;
  const steps = [];
  const then = (s, f, until) => steps.push({ s, f, until });
  const take = (s, name) => then(s, () => `take ${name}`);
  const say = (x) => JSON.stringify(x);
  const where = () =>
    host()
      .world()
      .officers.map((o) => [o.pos.x, o.pos.z].map((v) => +v.toFixed(2)));
  // The page Unity has knows no events of its own.
  const event = (type, more) =>
    globalThis.hosts ? { type, repeat: false, ...more } : new KeyboardEvent(type, { bubbles: true, ...more });
  const click = (id) => (document.getElementById(id).click(), '');

  then(0.5, () => {
    if (globalThis.hosts) globalThis.location.search = `?server=${server}`;
    document.querySelector('#menu .home [data-go=coop]').click();
    const name = document.getElementById('coopName');
    name.value = guest ? 'Sam' : 'Eric';
    name.dispatchEvent(event('input'));
    if (guest) document.getElementById('joinCode').value = room;
    return '';
  });
  then(0.5, () => click(guest ? 'joinBtn' : 'hostBtn'));
  then(
    0,
    () => say({ code: extra().coop().code }),
    () => /^[A-Z]{4}$/.test(extra().coop().code),
  );
  then(
    0,
    () => say({ players: extra().coop().players }),
    () => extra().coop().players.length === 2,
  );
  take(1, '1-lobby');
  if (!guest) then(1.5, () => click('coopStart'));
  then(
    0,
    () => say({ me: extra().coop().me, at: where() }),
    () => host().mode() === 'play' && host().world().officers.length === 2,
  );
  take(2, '2-start');
  // Both microphones hum half of every second (Assets/Scripts/Mic/MicHum.cs), so whoever is linked hears something.
  const voice = () => extra().voice();
  const tell = () => {
    const s = {
      ...voice(),
      frames,
      slowest: Math.round(slow * 1000),
      heard: globalThis.hosts ? hosts.voice.Heard() : window.heard,
    };
    slow = frames = 0;
    return say(s);
  };
  then(5, tell);
  then(0, tell, () => voice().peers.some((p) => p.state === 'connected' && p.audio));
  then(2, tell);
  // Sam talks on the radio while the host is being filmed, and the host reports a bug: Sam's hum is in the host's sound.wav
  // and must not be in the video (tools/unity/stories/tones.py).
  const key = (type, code) => (document.body.dispatchEvent(event(type, { code })), '');
  then(0.1, () => (guest ? key('keydown', 'KeyN') : ''));
  then(14, tell);
  take(0.1, '3-radio');
  then(0.2, () => (guest ? '' : click('bugHint')));
  then(2, () => (guest ? '' : document.getElementById('bugClipNote').textContent));
  then(0.1, () => (guest ? '' : ((document.getElementById('bugText').value = 'A test'), click('bugSend'))));
  then(3, () => (guest ? key('keyup', 'KeyN') : document.getElementById('bugStatus').textContent));
  // The host leaves last: the guest still has pictures to take.
  then(guest ? 0.5 : 3, () => 'done');

  let at = null;
  let n = 0;
  let last = 0;
  let slow = 0;
  let frames = 0;
  globalThis.story = (now) => {
    [slow, frames, last] = [Math.max(slow, last && now - last), frames + 1, now];
    at ??= now;
    if (n >= steps.length) return '';
    if (now - at < steps[n].s || steps[n].until?.() === false) return '';
    at = now;
    return String(steps[n++].f() ?? '');
  };
})();
