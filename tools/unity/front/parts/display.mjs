/**
 * The whole display as it goes over in the game: play.ts hands bridge/front/display.ts what it hands the old one, and PlayDisplay.cs
 * draws it from that one text. With the real wheels, lines, hints and drones on it. Also says how long either takes.
 */
import { performance as clock } from 'node:perf_hooks';
import { camera, near, pilot } from '../hud.mjs';
import { dice, drawing, old } from '../old.mjs';
import { call, RULES, toTrunk } from '../worlds.mjs';

const CALLS = ['traffic-stop', 'shift', 'real-eighty-dollar-ticket', 'bar-fight', 'domestic-3b', 'data-center', 'horde', 'shift', 'drone']; // prettier-ignore

export async function ask() {
  const at = (n) => `client/src/hud/${n}.ts`;
  const o = await old({
    files: {
      ...RULES, hud: at('hud'), draw: at('draw'), wheels: at('wheel'), hints: at('hints'), swarm: at('swarmHud'), marks: at('fpvMarks'), way: at('waypoint'), outline: at('outline'), scale: at('scale'),
      keys: 'client/src/keys.ts', rank: 'client/src/cosmetics.ts', display: 'unity/bridge/front/display.ts', out: 'unity/bridge/hud.ts',
    },
  }); // prettier-ignore
  const { sim, content, display } = o;
  const d = dice(97);
  const between = (a, b) => a + d.next() * (b - a);
  const maybe = (n, v) => (d.int(n) ? undefined : v());
  const [steps, seen] = [[], []];
  const came = new Set();
  let [took, facts] = [0, 0];
  // Unity's side: keeps what it is told, and says that the radio's strip ends where the old one would have. The old one goes nowhere.
  const strip = () => o.draw.radioStrip()?.bottom ?? -1;
  const host = {
    Stamp: 0,
    Draw: (text) => (steps.push(['draw', text]), host.Stamp++, strip()),
    Show: (fresh) => void steps.push(['show', fresh]),
    Hang: (id, size) => void steps.push(['hang', id, size]),
    Reads: () => 'read',
  };
  globalThis.hosts = { display: host, hud: { Wide: (font, t) => t.length * Number(/([\d.]+)px/.exec(font)?.[1] ?? 10) * 0.5, Picture() {} } }; // prettier-ignore
  const { random } = Math;
  const box = () => { const [x, y] = [between(0, 1100), between(0, 600)]; return { x0: x, y0: y, x1: x + between(20, 200), y1: y + between(20, 200) }; }; // prettier-ignore
  for (const [n, kind] of CALLS.entries()) {
    const flying = kind === 'drone';
    const id = flying ? content.ALL_REAL.find((i) => i.fpv).id : kind;
    const play = call({ sim, content }, id, kind.startsWith('real') ? 5 : n + 3);
    if (kind.startsWith('real')) for (let k = 0; k < 2020; k++) play.step();
    const drones = play.world()?.swarm;
    if (drones) Object.assign(drones, { phase: 'talk', at: -99 });
    const wheel = o.wheels.createWheel();
    const uses = {};
    const hints = o.hints.createHints({ enabled: () => true, uses: (id) => uses[id] ?? 0, use: (id) => void (uses[id] = (uses[id] ?? 0) + 1) }); // prettier-ignore
    const map = o.keys.resolveKeys(n % 2 ? { talk: 'Backquote', use: 'KeyP', wheel: 'CapsLock' } : {});
    let captions = [];

    for (let p = 0; p < 90; p++) {
      const more = d.int(9);
      for (let k = more; k > 0; k--) play.step(flying ? pilot(sim, play.world(), false) : undefined);
      const w = play.world();
      if (!w) break;
      const [me, shift] = [w.officer, play.shift];
      if (!d.int(9)) toTrunk(sim, w);
      const f = w.frames.at(-1);
      // As the keys and the mouse have it: the wheel as it was a picture ago, while the call went on.
      if (!d.int(5)) d.pick([() => wheel.show(), () => wheel.gear.show(), () => wheel.close(), () => wheel.gear.close()])(); // prettier-ignore
      if (wheel.open) wheel.move(between(-90, 90), between(-90, 90));
      if (wheel.gear.open) wheel.gear.move(between(-90, 90), between(-90, 90));
      wheel.update(w, 1 / 60 + more / 30);
      if (!d.int(5)) wheel.quick.scroll(1);
      if (!d.int(6)) play.step();
      captions = captions.filter((c) => c.until > w.t);
      if (!d.int(4)) captions = [...captions.slice(-2), { who: d.pick(['DISPATCH', 'YOU', 'DRIVER']), text: d.pick(['Unit twelve, start heading that way.', 'Show me your hands!', 'I did not do nothing, officer, ask anybody on this street, ask my cousin']), from: w.t, until: w.t + between(1, 6) }]; // prettier-ignore
      const eye = sim.eyeOf(me);
      const look = camera([eye.x, eye.y, eye.z, me.yaw, 0, 500]);
      const sky = f?.swarm && o.swarm.swarmHud(w, f, { position: eye }, me.yaw, look, 0.6);
      const drone = f?.fpv && sim.fpvOf(f.fpv, 0);
      const wp = o.way.waypointFor(w, shift);
      const target = o.outline.useTarget(w);
      const paused = !d.int(15);
      const s = {
        lens: { fov: between(60, 100), fx: 0.6 },
        ...(sky && !paused ? { swarm: sky } : {}),
        ...(d.int(40) ? {} : { flyIn: true }),
        ...(drone ? { fpv: { f: drone, since: drone.phase === 'fly' ? w.t - drone.at : -1, marks: o.marks.fpvMarks(w, drone, look), mates: o.marks.fpvMates(w, f.fpv, 0, look) } } : {}),
        hint: hints.update(w, 0.4, { keys: map, notesOpen: false, busy: false }),
        outline: target ? o.outline.screenBox(target, look) : null,
        faces: wheel.quick.lines.length ? Array.from({ length: d.int(3) }, box) : [],
        waypoint: wp && { wp, spot: { x: between(60, 1200), y: between(60, 600), edge: !d.int(2) }, side: d.pick([-1, 1]), dist: between(0, 900) },
        captions, hits: maybe(5, () => [{ x: between(-9, 9), z: between(-9, 9), age: between(0, 1) }]) ?? [],
        showHelp: !d.int(8), showNotes: !d.int(8), cueHints: !!d.int(3), paused,
        ...(d.int(30) ? {} : { camOff: { black: !d.int(3), glitch: !d.int(3), rec: !d.int(2) } }),
        dark: !d.int(50), ...(d.int(12) ? {} : { watching: 'Unit 2' }), wheel, ...(shift ? { shift } : {}),
        captionPx: d.pick([18, 22, 33]), keys: map,
        ...(d.int(4) ? {} : { mic: { thinking: !d.int(4), holding: !d.int(2), level: d.next(), text: 'step out', what: false, quiet: false, reported: false, menu: d.int(2) ? null : { labels: ['Hands!', 'Never mind'], sel: 1 }, chip: null } }),
      }; // prettier-ignore
      o.rank.setRankNow(d.pick([0, 0, 2, 9]));
      o.scale.setTextScale(d.pick([1, 1, 1, 1.25, 1.5]));
      const noise = (does) => {
        let chance = 1;
        Math.random = () => (chance = (chance * 16807) % 2147483647) / 2147483647;
        const got = does();
        Math.random = random;
        return got;
      };
      const spot = wheel.quick.spot;
      const from = clock.now();
      // On the game's own canvas, emptied the way the game does it: what was set for one picture still holds in the next.
      o.out.clear();
      noise(() => o.hud.drawPlayHud(o.out.ctx, w, s));
      const mid = clock.now();
      const all = drawing(o.web.screen, o.canvas.ORDERS);
      // The same list, from the place it had.
      const after = wheel.quick.spot;
      wheel.quick.spot = spot;
      // Now and then something else has the sheet in between: a video, the title screen.
      const others = !d.int(12);
      o.out.clear();
      if (others) o.out.hand();
      const begin = clock.now();
      display.drawPlayHud(o.out.ctx, w, s);
      facts += clock.now() - begin;
      took += mid - from;
      wheel.quick.spot = after;
      if (display.reads() !== 'read') throw new Error('it was not drawn in C#');
      if ((display.radioStrip()?.bottom ?? -1) !== strip()) throw new Error('the strip got lost');
      // While something of the page is up it hangs under that, or it goes onto the screen by itself.
      const menu = !d.int(3);
      if (menu) o.web.screen.give(7, 1.5);
      else o.out.hand();
      const last = steps.at(-1);
      if (last[0] !== (menu ? 'hang' : 'show') || (others && !menu && !last[1])) throw new Error(`it went over as ${last}`); // prettier-ignore
      seen.push({ all, strip: strip(), ...(menu ? { id: 7, size: 1.5 } : {}) });
      if (others) came.add('others');
      if (menu) came.add('menu');
      for (const [k, is] of Object.entries({ paused, wheel: wheel.open, gear: wheel.gear.open, hint: s.hint, swarm: s.swarm, fpv: s.fpv, outline: s.outline, waypoint: s.waypoint, strip: strip() > 0, quick: wheel.quick.lines.length > 1, shift })) if (is) came.add(k); // prettier-ignore
    }
  }
  for (const x of [
    'wheel',
    'gear',
    'hint',
    'swarm',
    'fpv',
    'outline',
    'waypoint',
    'strip',
    'quick',
    'shift',
    'others',
    'menu',
  ])
    if (!came.has(x)) throw new Error(`never came to "${x}"; it did to ${[...came].sort().join(', ')}`);
  const each = (x) => (x / seen.length).toFixed(2);
  console.log(`display: the old one takes ${each(took)} ms a picture in Node; saying it all for C# ${each(facts)} ms, ${Math.round(steps.reduce((a, [how, t]) => a + (how === 'draw' ? t.length : 0), 0) / seen.length / 100) / 10} KB`); // prettier-ignore
  return { text: JSON.stringify(steps), check: near(seen) };
}
