/* eslint-disable no-undef -- runs in the engine Unity uses (Net.cs) */
// Plays a call that check.mjs recorded: everything the server sent to one Unity player, without a server. Every thirtieth
// tick carries the server's own hash, and net/coop.ts asks for help when its own differs. Nobody helps here: it is counted.
globalThis.again = (text) => {
  const one = JSON.parse(text);
  const came = ['o', ...one.sent.map((m) => `m${m}`)];
  hosts.net = {
    Open: () => 1,
    Send() {},
    Close() {},
    Take: () => came.shift() ?? null,
    Random: (n) => '00'.repeat(n),
    Waited: 0,
  };
  coop.leave();
  coop.join('AAAA', 'Again');
  const was = JSON.parse(coop.state()).resyncs;
  globalThis.clockAgain ??= 0;
  // The first picture hears the room, the start and everything after it.
  for (let i = 0; i < 20; i++) {
    globalThis.clockAgain += 1 / 30;
    if (coop.on()) play.frame(clockAgain, 1 / 30);
    else coop.wait(clockAgain);
  }
  const { resyncs, text: said } = JSON.parse(coop.state());
  const [hash, whole] = [coop.hash(), coop.whole()];
  // Where the two texts part, to see what it is.
  let at = 0;
  while (at < whole.length && whole[at] === one.whole[at]) at++;
  const same = hash === one.hash && whole === one.whole && resyncs === was;
  return `${same ? 'ok  ' : 'BAD '} ${one.id}: ${hash}, recorded ${one.hash}, out of step ${resyncs - was} times${same ? '' : `; ${said}; ${whole.slice(at - 60, at + 40)} / ${one.whole.slice(at - 60, at + 40)}`}`;
};
