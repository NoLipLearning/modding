/** The camera's stamps, the captions, the radio and the drone's picture: hud/draw.ts, hud/scale.ts, hud/fpvHud.ts, audio/captionTime.ts. */
import { dice, drawing, old } from '../old.mjs';
import { near, pilot, sheet } from '../hud.mjs';

const WORDS = 'Unit twelve, forty-one Orchard Lane, the caller says he has locked himself in the house. Threatened his sister! He owns a handgun; she is out front, and Supercalifragilistic-expialidocious-McAllister-Featherstonehaugh is waiting: "hurry" — now… really? Yes'.split(' '); // prettier-ignore
const WHO = [
  'DRIVER',
  'SUSPECT',
  'DISPATCH',
  'YOU',
  'NOTICE',
  'SGT. DOZER',
  'MAN AT THE GRILL',
  "THE CAPTAIN'S FATHER-IN-LAW, RETIRED",
  'ANNA',
];

export async function ask() {
  const { canvas, web, draw, scale, fpv, time, sim, content, facts } = await old({
    files: {
      draw: 'client/src/hud/draw.ts', scale: 'client/src/hud/scale.ts', fpv: 'client/src/hud/fpvHud.ts', time: 'client/src/audio/captionTime.ts',
      sim: 'sim/src/index.ts', content: 'client/src/content.ts', facts: 'unity/bridge/front/fpvHud.ts',
    },
  }); // prettier-ignore
  void web;
  const d = dice(11);
  const on = sheet(canvas);
  const randoms = Array.from({ length: 2000 }, d.next);
  let next = 0;
  const { random } = Math;
  Math.random = () => randoms[next++];
  // The dashcam's small picture, whose canvas nobody hands out.
  const make = globalThis.document.createElement;
  let low = null;
  globalThis.document.createElement = (...a) => (low = make.call(globalThis.document, ...a));

  const some = (n) => Array.from({ length: n }, () => d.pick(WORDS)).join(' ');
  const clock = () => d.pick([undefined, '09:58', '23:59:30', '2:05:09', 'soon', '14:00:00']);
  const captions = (now) =>
    Array.from({ length: d.int(6) }, () => ({
      who: d.pick(WHO), text: some(d.pick([0, 1, 4, 12, 30, 45])), until: now + d.next() * 6 - 1,
      ...(d.int(2) ? { from: now - d.next() * 5, spoken: now + d.next() * 6 - 3 } : {}),
    })); // prettier-ignore
  const ways = {
    bodycam: () => [
      d.next() * 9000,
      clock(),
      d.pick([undefined, 'OFFICER MCALLISTER-FEATHERSTONEHAUGH', 'ED']),
      !!d.int(3),
    ],
    dashcam: () => [d.next() * 90000, clock(), d.pick([undefined, 'UNIT 4'])],
    dogcam: () => [d.next() * 100, clock()],
    security: () => [d.next() * 100, clock(), d.pick(['QUIK STOP', ''])],
    static: () => [],
    low: () => [],
    off: () => [d.pick([undefined, '', '10:02 AM, Quarry Road', '10:02 AM', 'LATER, Quarry Road, Harlow'])],
    captions: () => {
      const now = d.next() * 50;
      return [captions(now), now, d.pick([680, 560]), d.pick([18, 22, 30, 27, 45]), !!d.int(3), d.pick([undefined, 'Space', 'Caps Lock'])]; // prettier-ignore
    },
    tip: () => [some(8), d.pick([210, 190, 340, 100]), d.pick([680, 600, 500])],
    wrap: () => [some(d.int(40)), d.pick([60, 300, 820]), d.pick([16, 22, 33.5])],
  };
  const DRAWS = {
    bodycam: draw.drawBodycamOverlay, dashcam: draw.drawDashcamOverlay, dogcam: draw.drawDogcamOverlay, security: draw.drawSecurityOverlay,
    static: draw.drawStatic, low: draw.lowRes, off: draw.drawCameraOff, captions: draw.drawCaptions, tip: draw.wheelTip, wrap: draw.wrapLines,
    fpv: (ctx, f, t, play, help) => fpv.drawFpvHud(ctx, f, t, play, help), keys: fpv.drawFpvKeys,
  }; // prettier-ignore
  const [steps, seen] = [[], []];
  const doOne = (how, a, tell = a) => {
    const size = d.pick([1, 1, 1.25, 1.5, 1.375]);
    scale.setTextScale(size);
    steps.push([how, size, ...tell.map((x) => x ?? null)]);
    let gave = null;
    const all = on((ctx) => (gave = DRAWS[how](ctx, ...a)));
    // A sheet's own number is a different one in each game.
    for (const o of all) if (o[0] === 'drawImage') o[1] = 'low';
    seen.push({ all, gave: gave ?? null, strip: draw.radioStrip(), stamp: draw.stampScale() });
  };
  for (let i = 0; i < 700; i++) {
    const how = i < 40 ? Object.keys(ways)[i % 10] : d.pick(['captions', 'captions', 'captions', 'bodycam', 'off', 'tip', 'wrap', 'dashcam', 'security', 'dogcam']); // prettier-ignore
    doOne(how, ways[how]());
  }

  // Two real flights, a few pictures a second, with what a player could be told about them.
  const inc = content.ALL_REAL.find((x) => x.fpv);
  const level = content.levelById(inc.level);
  const marks = () =>
    Array.from({ length: d.int(3) }, () => ({
      name: d.pick(['TINA', 'THE OTHER ONE WITH THE HAT']), bag: d.int(9), x: d.next() * 1280, y: 264 + d.next() * 300, dist: d.next() * 40,
      ...(d.int(3) ? {} : { edge: d.pick([-1, 1]) }), ...(d.int(4) ? {} : { netted: true }),
    })); // prettier-ignore
  const help = () => ({
    marks: marks(), mates: d.int(3) ? [] : [{ name: 'UNIT 2', x: 300, y: 400 }], names: ['ROSE', 'DEB'], up: 'SPACE', go: d.pick(['W', 'Caps Lock']),
    ...(d.int(5) ? { title: 'BUZZ OFF', sub: 'Two shoplifters. One drone. $4,200 each.' } : {}),
  }); // prettier-ignore
  const phases = new Set();
  for (const seed of [3, 8]) {
    const w = sim.createWorld(level, inc, { seed, driverMode: 'asHappened' });
    for (let n = 0; n < 30 * 175 && w.fpv?.phase !== 'done'; n++) {
      sim.step(w, pilot(sim, w, seed === 8));
      const f = w.frames.at(-1)?.fpv;
      if (!f || n % 14) continue;
      // Storms of snow are many hundred orders each: only some of them.
      const calm = f.dead || f.snow > 0.3 ? (d.int(6) ? { ...f, dead: undefined, snow: 0.05 } : f) : f;
      const own = d.int(3) ? calm : { ...calm, combo: d.int(8), ammo: d.int(5), battery: d.next() * 0.3, lost: d.int(400), swipes: d.int(7), apart: d.int(2) ? true : undefined, ...(d.int(4) ? {} : { why: d.pick(['netted', 'dropped', 'battery']) }) }; // prettier-ignore
      phases.add(
        own.phase + (own.dead ? ' dead' : '') + (own.netted ? ' netted' : '') + (own.close ? ' close' : ''),
      );
      const h = d.int(6) ? help() : undefined;
      const a = [w.t, !!d.int(5), h];
      doOne('fpv', [own, ...a], [facts.fpvFacts(own), ...a]);
    }
  }
  for (const p of ['open', 'tour', 'fly', 'fall']) if (![...phases].some((x) => x.startsWith(p))) throw new Error(`no flight was in ${p}`); // prettier-ignore
  if (![...phases].some((x) => x.includes('netted'))) throw new Error('nobody was netted');
  for (let i = 0; i < 40; i++) doOne('keys', [d.next() * 27 - 1, 'W A S D', 'SPACE']);

  const texts = Array.from({ length: 200 }, () => some(d.int(30)));
  const said = texts.map((t, i) => [
    time.estimateCaptionSeconds(t), time.speechSafetyCap(t), time.clipCaptionSeconds(i), time.phrasesOf(t), time.captionShown(t, i / 20, 9), time.captionLive(i, i + 0.19 + (i % 2) * 0.02),
  ]); // prettier-ignore
  const names = ['civilian', 'medic', 'driver', 'dispatch', 'officer'].flatMap((x) => [draw.speakerName(x), draw.speakerName(x, 'Nana', 'Bear')]); // prettier-ignore
  const lowDrawing = drawing(low, canvas.ORDERS);
  for (const o of lowDrawing) if (o[0] === 'drawImage') o[1] = 'big';
  Math.random = random;
  globalThis.document.createElement = make;
  return {
    text: JSON.stringify({ randoms, steps, texts }),
    check: near({ seen, said, names, low: lowDrawing }),
  };
}
