import process from 'node:process';
import { siteLevel } from '@ci/shared';
import { tape, put, pinned } from '../kit.mjs';
import { answers, bullet, callOf, camera, clock, deps, heard, how, log, officer, page, say, saidLater } from '../stand.mjs';
pinned('client/src/video/player.ts');
const { createVideoPlayer } = await import('../../../../packages/client/src/video/player.ts');
const { securityTag } = await import('../../../../packages/client/src/video/fixedCams.ts');

/** Lets every promise that can go on do so. */
const settle = async () => {
  for (let i = 0; i < 6; i++) await null;
};
const DT = 1 / 20;
/** `n` pictures of `dt`; the narrator says how long he takes one picture later. */
const play = (n, dt = DT, every = 1) => ({ do: 'play', n, dt, every });

let busy = 0;
let pictures = 0;
async function run(name, recs, steps, o = {}) {
  Object.assign(how, { own: 'off', blur: false, sound: true, noFilm: false }, o);
  log.length = 0;
  for (const k of Object.keys(answers)) answers[k] = [];
  clock.now = 0;
  for (const k of Object.keys(heard)) delete heard[k];
  saidLater.length = 0;
  camera.position.set(0, 0, 0);
  camera.quaternion.identity();
  camera.rotation.order = 'XYZ';
  camera.fov = 74;
  officer.shown = true;
  const p = createVideoPlayer(deps);
  const film = [];
  const out = [];
  for (const s of steps) {
    log.length = 0;
    const r = recs[s.rec ?? 0];
    if (s.do === 'start') p.start(r.rec, r.review, s.cam ?? 0);
    else if (s.do === 'play') {
      const t0 = Number(process.hrtime.bigint()) / 1e6;
      for (let i = 0; i < s.n; i++) {
        for (const f of saidLater.splice(0)) f();
        await settle();
        clock.now += s.dt;
        p.tick(s.dt);
        if (i % s.every === 0) p.render(s.dt);
      }
      busy += Number(process.hrtime.bigint()) / 1e6 - t0;
      pictures += s.n;
    } else if (s.do === 'key') page.keys({ code: s.code, ctrlKey: !!s.ctrl, preventDefault: () => say('used') });
    else if (s.do === 'pointer') page.pointer();
    else if (s.do === 'press') page.actions[s.name](...(s.args ?? []));
    else if (s.do === 'seek') p.seek(s.t);
    else if (s.do === 'follow') p.followWatch(s.state);
    else if (s.do === 'best') p.playBest(s.parts.map((x) => ({ ...x, ...recs[x.of] })), 0, () => say('done'));
    else if (s.do === 'clip' || s.do === 'reel' || s.do === 'still') {
      const stop = new globalThis.AbortController();
      const opts = { fps: 10, format: s.format, background: s.background, signal: stop.signal, onProgress: (x) => (say('progress', x), x >= s.stopAt && stop.abort()) };
      const job = s.do === 'clip' ? p.makeClip({ start: s.start, end: s.end }, opts)
        : s.do === 'still' ? p.makeStill(s.at, s.format ?? 'vertical')
        : p.makeReel(s.parts.map((x) => ({ ...x, ...recs[x.of] })), { title: 'Night shift: 2 calls', awards: [], lines: [] }, opts); // prettier-ignore
      await job.then((x) => say('made', x), (e) => say('failed', e.name === 'AbortError')); // prettier-ignore
    }
    const { watchState: w, phase, paused, cam, autoCam, angle, t, frozen, damage, maxRunSeconds } = p.info();
    film.push(s);
    out.push({
      log: log.splice(0),
      info: { w, phase, paused, cam, autoCam, angle, t, frozen, damage, maxRunSeconds, shot: p.shot(), showing: p.showing() },
    });
  }
  // The log of a whole video is long: each step's lines are laid beside each other one by one.
  const input = {
    how: { ...how },
    recs: recs.map((r) => ({ rec: r.rec, review: r.review, call: callOf(r.rec, siteLevel, securityTag) })),
    steps,
    answers: { ...answers },
  };
  put(name, input, JSON.parse(JSON.stringify(out)));
}
void bullet;
const start = { do: 'start' };
const key = (code, o) => ({ do: 'key', code, ...o });
const press = (name, ...args) => ({ do: 'press', name, args });

const only = process.env.ONLY;
const want = (n) => !only || n.includes(only);
const whole = [
  ['traffic-stop', 1], ['traffic-stop', 7], ['bank-heist', 1], ['bar-fight', 7], ['grill-incident', 1],
  ['welfare-check', 1], ['data-center', 1], ['cartel-shootout', 1], ['birch-produce', 11],
]; // prettier-ignore
for (const [call, seed] of whole) {
  const name = `${call} ${seed} whole`;
  if (want(name)) await run(name, [tape(call, seed)], [start, play(90), key('ArrowRight'), play(60), key('ArrowRight'), play(700), press('camera', '1'), play(60), key('ArrowRight'), play(200), press('next'), play(60), { do: 'seek', t: 1e9 }, play(20), key('Escape')], { own: seed === 7 ? 'real' : 'off' }); // prettier-ignore
}
for (const seed of [1, 7, 11]) {
  const name = `two officers ${seed}`;
  if (want(name)) await run(name, [tape('traffic-stop', seed, { officers: 2 })], [{ ...start, cam: 1 }, key('ArrowRight'), key('ArrowRight'), play(400), key('Digit1'), play(40), key('Digit2'), key('Digit5'), play(40), press('camera', 'auto'), play(200), press('seekFraction', 0.7), play(100)], { own: 'game' }); // prettier-ignore
}
if (want('buttons')) {
  const r = tape('traffic-stop', 11);
  await run('buttons', [r], [
    key('Space'), start, press('togglePlay'), play(3), press('togglePlay'), press('next'), press('next'), play(30), press('markIn'), play(40), press('markOut'), press('share'),
    press('seekTo', 3), press('markOut'), press('back'), press('markIn'), press('share'), press('seekFraction', 0.5), key('KeyC'), key('KeyC', { ctrl: true }), press('markIn'), key('ArrowLeft'),
    press('toggleRecord'), play(4), press('toggleRecord'), press('camera', 'dash'), play(20), press('camera', 'auto'), press('camera', 'nothing'), play(5), press('again'), play(10), press('exit'), key('Space'),
  ], { blur: true }); // prettier-ignore
}
if (want('together')) {
  // A second player follows a host whose clock is a little off, jumps, waits and freezes.
  const r = tape('bank-heist', 7);
  const { plan } = r;
  const h = plan.freezes.findIndex((f) => f.orbit);
  const at = h < 0 ? 0 : h;
  const f = plan.freezes[at];
  const s = (o) => ({ do: 'follow', state: { on: true, t: 0, paused: false, seekId: 1, directorCam: 0, phase: 'play', dispatch: false, holdIndex: -1, elapsed: 0, ...o } });
  await run('together', [r], [
    start, s({ phase: 'intro', elapsed: 1.5 }), play(4), s({ phase: 'intro', dispatch: true, elapsed: 3 }), play(4), s({ phase: 'intro', dispatch: true, elapsed: 3.1 }), play(4), s({ t: 2 }), play(5), s({ t: 2.3 }), play(5), s({ t: 2.3, paused: true }), play(5),
    s({ t: 8, seekId: 2 }), play(5), s({ t: f.t, holdIndex: at, elapsed: 0.1, seekId: 2 }), play(12), s({ t: f.t, holdIndex: at, elapsed: 1.7, seekId: 2 }), play(12), s({ t: f.t, holdIndex: at, elapsed: 0.9, seekId: 2 }), play(12),
    s({ t: f.t, holdIndex: -1, seekId: 2 }), play(5), s({ phase: 'outro', t: plan.duration, elapsed: 1 }), play(5), s({ phase: 'what' }), s({ t: null }), s({ on: false }), play(2),
  ]); // prettier-ignore
}
const two = () => [tape('traffic-stop', 7), tape('bar-fight', 7), tape('traffic-stop', 7, { officers: 2 })];
const parts = (rs) => rs.map((r, i) => ({ of: i, start: 5, end: 8 + i, label: 'Moment ' + i, ...(i === 1 ? { slow: [6, 7] } : {}), ...(i === 2 ? { cam: 1 } : {}) }));
if (want('best moments')) {
  const rs = two();
  await run('best moments', rs, [{ do: 'best', parts: [] }, { do: 'best', parts: parts(rs) }, key('Space'), play(300), { do: 'best', parts: parts(rs) }, play(10), key('Enter'), play(20), key('KeyA'), { do: 'pointer' }, play(2)]); // prettier-ignore
}
if (want('files')) {
  const rs = two();
  await run('files', rs, [
    { do: 'clip', start: 1, end: 2 }, start, key('ArrowRight'), key('ArrowRight'), play(10), { do: 'clip', start: 4, end: 7.5 }, play(3), { do: 'clip', start: 4, end: 7, format: 'vertical', background: true }, { do: 'clip', start: 9, end: 2, stopAt: 0.5 }, play(3),
    { do: 'still', at: 6 }, { do: 'still', at: 1e9, format: 'landscape' }, press('again'), { do: 'still', at: 6 }, { do: 'reel', parts: parts(rs), format: 'vertical' }, { do: 'reel', parts: [] }, start, { do: 'reel', parts: parts(rs), stopAt: 0.3 },
  ]); // prettier-ignore
  await run('files without sound', rs, [start, { do: 'clip', start: 4, end: 6 }], { sound: false });
  await run('files that cannot be', rs, [start, { do: 'clip', start: 4, end: 6 }, play(3)], { noFilm: true });
}

// What seldom happens in a call: a drone for a camera, a shop's security camera, and a bodycam that is switched off and on again later.
const cams = [press('camera', '1'), play(20), key('ArrowRight'), play(20), key('ArrowRight'), play(20), key('ArrowRight'), play(20), press('camera', 'auto'), play(20)];
const at = (t, n) => [{ do: 'seek', t }, play(n)];
if (want('drone')) await run('drone', [tape('real-drone-shoplifters', 7)], [start, press('next'), play(250), ...cams, press('next'), play(40)]); // prettier-ignore
if (want('drones of two')) await run('drones of two', [tape('real-drone-shoplifters', 7, { officers: 2 })], [{ ...start, cam: 1 }, press('next'), play(200), ...cams]); // prettier-ignore
if (want('shop')) await run('shop', [tape('donut-heist', 1)], [start, press('next'), play(5), ...at(23.5, 100), key('ArrowRight'), key('ArrowRight'), play(10)]); // prettier-ignore
if (want('dog and jumps')) {
  const r = tape('traffic-stop', 7, { ticks: 3000 });
  await run('dog and jumps', [r], [start, press('next'), play(5), ...r.plan.skips.flatMap(([a]) => at(a - 0.5, 60)), ...at(r.plan.dogCut[0] - 0.5, 80), press('camera', 'dash'), play(5), start, press('next'), play(5)]); // prettier-ignore
}
if (want('switched off')) {
  const r = tape('bar-fight', 7);
  const mark = (t, cue, o = {}) => ({ t, type: 'scene', cue, ...o });
  const events = [...r.rec.events, mark(6, 'camOff'), mark(9, 'camOn'), mark(15, 'camOff', { later: '40 MINUTES LATER' }), mark(18, 'camOn')].sort((a, b) => a.t - b.t);
  await run('switched off', [{ ...r, rec: { ...r.rec, events } }], [start, press('next'), play(520), { do: 'seek', t: 7 }, play(10), { do: 'clip', start: 5, end: 10 }], { own: 'real' }); // prettier-ignore
}
if (process.env.TIME) console.log(`old: ${pictures} pictures, ${Math.round((busy * 1000) / pictures)} microseconds each, its writing down included`);
