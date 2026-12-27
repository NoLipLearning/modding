/* global window, document */
/** What tools/film/film.mjs runs inside the game's page. Each of these is sent over whole: no outside names. */

/** Starts the call. */
export async function begin({ call, seed, time, mode, site, bot, style, js, clean, crew, twists, chaos }) {
  const ci = window.__ci;
  window.__reseed(7);
  ci.start({
    ...(call === 'patrol' ? { shift: { length: 3600 } } : { mission: call }),
    seed,
    ...(crew > 1 ? { officers: ['Partner', 'Third', 'Fourth'].slice(0, crew - 1) } : {}),
    time,
    twists: twists || 'none',
    ...(mode ? { driverMode: mode } : {}),
    ...(site ? { site, levelId: undefined } : {}),
  });
  ci.freeze(true);
  // The game writes its goals, captions and marks on the finished picture, on this same canvas.
  if (clean) {
    const ink = document.getElementById('screen').getContext('2d');
    for (const k of ['fillText', 'strokeText', 'fillRect', 'strokeRect', 'stroke', 'fill']) ink[k] = () => {};
  }
  const run = (code) => (0, eval)(`async (w, ci) => { ${code} }`)(ci.world(), ci);
  window.__film = { run };
  if (js) await run(js);
  // The bot of the quick checks (chaos.ts), to film exactly what they and tools/motion found.
  if (bot !== null && style === 'chaos') {
    const { chaosBot } = await import(/* @vite-ignore */ chaos);
    ci.crew(chaosBot(bot));
  } else if (bot !== null) ci.autopilot(bot, style);
}

/** The first rule step at which `code` is true, played through without a picture. */
export async function find({ code, at }) {
  const yes = (0, eval)(`(w) => ${code}`);
  for (let n = 0; n < 18000; n++) {
    for (const [t, js] of at) if (t === n) await window.__film.run(js);
    if (yes(window.__ci.world())) return n;
    window.__ci.advance(1 / 30);
  }
  return -1;
}

/**
 * Plays on from rule step `n`, one picture's worth at a time, until there is a picture to hand over (or
 * for sixty steps, so the page is never away for long). Everything runs as if it were drawn; painting is
 * left out up to a little before `first`.
 */
export async function play({ n, steps, start, first, last, lead, at, view, who, dist, up }) {
  const ci = window.__ci;
  const film = window.__film;
  const mix = (a, b, k) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k });
  const person = (w) =>
    who === 'suspect'
      ? w.driver
      : who === 'officer'
        ? w.officer
        : who.startsWith('extra')
          ? w.extras[+who.slice(5) - 1]
          : who.startsWith('medic')
            ? (w.ems?.medics[+who.slice(5) - 1] ?? w.driver)
            : who.startsWith('walker')
              ? w.walkers[+who.slice(6)]
              : (w.civilians.find((c) => c.id === who) ?? w.cars.find((c) => `car:${c.id}` === who));
  for (let left = 60; n <= last && left > 0; left--, n += steps) {
    for (const [t, js] of at) if (t > n - steps && t <= n) await film.run(js);
    if (n > 0) ci.advance(Math.min(n, steps) / 30);
    if (n >= start && !film.asked) {
      film.asked = true;
      const end = ci.world().events.find((e) => e.type === 'end');
      if (end && end.t * 30 < start) return { n, over: end.t };
    }
    const paint = n >= first - lead * steps;
    const keep = n >= first;
    ci.blind(!paint || view !== 'eye');
    // The same chance in every browser, whatever each has painted so far.
    window.__reseed(n + 11);
    window.__tick((steps * 1000) / 30);
    const opening = paint && !film.lit;
    film.lit ||= paint;
    if (opening && view === 'eye') await ci.settle();
    if (view !== 'eye') {
      const p = person(ci.world());
      if (!p) throw new Error(`nobody here is called ${who}`);
      const want = { x: p.pos.x, y: (p.pos.y || 0) + 0.9, z: p.pos.z };
      // Follows them softly, and once a second looks for a spot with nothing in the way.
      film.at = film.at ? mix(film.at, want, Math.min(1, steps * 0.12)) : want;
      if (!film.off || Math.floor(n / 30) !== Math.floor((n - steps) / 30)) {
        film.yaw ??= p.yaw;
        const spot = (turn, d) => {
          const r = film.yaw + (turn * Math.PI) / 180;
          return {
            from: { x: want.x + Math.sin(r) * d, y: want.y + up, z: want.z + Math.cos(r) * d },
            at: want,
          };
        };
        const turns = view === 'front' ? [0, 30, -30, 60, -60] : [90, -90, 60, -60, 120, -120];
        const { from } = ci.clearView([1, 0.65].flatMap((k) => turns.map((t) => spot(t, dist * k))));
        film.off = { x: from.x - want.x, y: from.y - want.y, z: from.z - want.z };
      }
      const go = { x: want.x + film.off.x, y: want.y + film.off.y, z: want.z + film.off.z };
      film.eyes = film.eyes ? mix(film.eyes, go, Math.min(1, steps * 0.08)) : go;
      if (paint) {
        ci.blind(false);
        const shot = { from: film.eyes, at: film.at };
        if (opening) await ci.settle(shot);
        ci.shoot(shot, steps / 30);
      }
    }
    if (keep) return { n, jpg: document.getElementById('screen').toDataURL('image/jpeg', 0.92) };
    // One picture at a time while painting, so the drawing program is not given a pile at once.
    if (paint) return { n };
  }
  return { n: n - steps };
}

/** What happened when, for whoever reads the film's notes. */
export function story() {
  return window.__ci.world().events.map((e) => ({
    t: +e.t.toFixed(2),
    type: e.type,
    ...(e.who ? { who: e.who } : {}),
    ...(e.text ? { text: e.text } : {}),
  }));
}
