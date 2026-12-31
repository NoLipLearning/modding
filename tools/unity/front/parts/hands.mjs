/** Keys and mouse: input.ts with the wheels it opens (hud/wheel.ts, hud/gear.ts, hud/quick.ts), hour-long fiddling on real calls. */
/* global document, window */
import { near } from '../hud.mjs';
import { dice, old } from '../old.mjs';
import { call, RULES, table, toTrunk } from '../worlds.mjs';

const CALLS = [
  'traffic-stop',
  'shift',
  'real-raccoon-flood',
  'bar-fight',
  'horde',
  'shift',
  'domestic-3b',
  'traffic-stop',
  'shift',
  'data-center',
];
const OTHER = ['Tab', 'Escape', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Backspace', 'Enter', 'ControlLeft', 'ShiftRight', 'KeyP', 'F5', ...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `Digit${n}`)]; // prettier-ignore

export async function ask() {
  const bridge = (n) => `unity/bridge/front/${n}.ts`;
  const { web, dom, input, wheels, keys, locker, sim, content, wheelF, quickF, handsF } = await old({
    page: true,
    files: {
      ...RULES, input: 'client/src/input.ts', wheels: 'client/src/hud/wheel.ts', keys: 'client/src/keys.ts', locker: 'client/src/cosmetics.ts',
      wheelF: bridge('wheel'), quickF: bridge('quick'), handsF: bridge('hands'),
    },
  }); // prettier-ignore
  const d = dice(29);
  const facts = { wheel: table(), quick: table(), hands: table() };
  const field = document.createElement('textarea');
  dom.body.append(field);
  const [series, seen] = [[], []];
  const came = new Set();
  let now = 0;
  let own = null; // what is asked of the hands that play now; the ones before hear everything too, as nobody can take ears off a page
  for (let n = 0; n < 40; n++) {
    let map = keys.DEFAULT_KEYS;
    if (n % 3) {
      let mine = {};
      for (let k = d.int(6); k >= 0; k--) mine = keys.rebind(mine, d.pick(keys.ACTIONS)[0], d.pick(['KeyI', 'KeyP', 'CapsLock', 'AltLeft', 'KeyF', 'KeyW', 'KeyT', 'KeyC', 'Digit9', 'ControlLeft', 'ShiftRight'])); // prettier-ignore
      map = keys.resolveKeys(mine);
    }
    const how = { keys: map, invertY: !!d.int(2), aimToggle: !!d.int(2), sens: d.pick([1, 0.35, 2.7]), rank: d.pick(n % 4 !== 1 ? [0, 1, 2, 4, 8] : [0, 2, 8, 8]), hook: n % 7 === 3 }; // prettier-ignore
    locker.setRankNow(how.rank);
    const play = call({ sim, content }, CALLS[n % CALLS.length], n + 1);
    for (let k = d.int(150); k > 0; k--) play.step();
    const posed = n % 4 === 1; // at a trunk, or at the wheel
    const pose = () => {
      const w = play.world();
      const o = w.officer;
      const gun = d.pick([undefined, undefined, 'beanbag', 'shotgun', 'rifle']);
      o.longGun = gun && { id: gun, mag: 5, spare: 5 };
      o.weapon = d.pick(gun ? [0, 4] : [0, 1]);
      if (d.int(4)) return void ((o.seated = false), toTrunk(sim, w));
      const car = w.cars[0];
      if (!car) return;
      o.pos = { ...car.pos };
      car.speed = d.pick([0, 8]);
      o.seated = true;
    };
    const [skips, steps, answers] = [[], [], []];
    let there = false;
    const world = () => (there ? play.world() : null);
    const wheel = wheels.createWheel();
    if (how.hook) wheel.quick.onScrollHook = (dir) => dir > 0;
    const mine = {};
    const only = (f) => (...a) => own === mine ? f(...a) : undefined; // prettier-ignore
    // Ears of this series only.
    const [hear, hearHere, hearDoc] = [
      window.addEventListener,
      web.screen.addEventListener,
      document.addEventListener,
    ];
    window.addEventListener = (t, f) => hear.call(window, t, only(f));
    web.screen.addEventListener = (t, f) => hearHere.call(web.screen, t, only(f));
    document.addEventListener = (t, f) => hearDoc.call(document, t, only(f));
    const hands = input.createInput(web.screen, () => how.sens, {
      wheel, world,
      smart: () => (world() ? wheel.quick.take(world()) : null),
      skip: () => (skips.push(!!d.int(2)), skips.at(-1)),
    }, () => how); // prettier-ignore
    [window.addEventListener, web.screen.addEventListener, document.addEventListener] = [
      hear,
      hearHere,
      hearDoc,
    ];
    if (web.held()) web.hands.loose();
    own = mine;

    let was = [];
    const look = () => {
      const w = world();
      const q = w ? quickF.quickFacts(w, was) : null;
      was = q ? q.lines.map((l) => l.id) : [];
      steps.push(['facts', facts.wheel.put(w && wheelF.wheelFacts(w)), facts.quick.put(q), facts.hands.put(w && handsF.handsFacts(w))]); // prettier-ignore
    };
    const usual = [...Object.values(map), ...OTHER];
    const down = new Set();
    const key = (code, on, repeat = false, typing = false) => {
      steps.push(['key', code, on, repeat, typing]);
      const says = { key: '', code, repeat, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false };
      const usually = (typing ? field : dom.body).tell(on ? 'keydown' : 'keyup', says);
      answers.push(usually);
      if (on) down.add(code);
      else down.delete(code);
    };
    const button = (b, on) => (steps.push(['button', b, on]), web.hands.button(b, on));
    const move = (x, y) => (steps.push(['move', x, y]), web.hands.move(x, y));
    const HOW = {
      press: () => key(d.pick(usual), true, !d.int(12), !d.int(15)),
      talk: () => (down.has(map.talk) ? key(map.talk, false) : key(map.talk, true)),
      gear: () => (down.has(map.gear) ? key(map.gear, false) : key(map.gear, true)),
      light: () => (down.has(map.light) ? key(map.light, false) : key(map.light, true)),
      digit: () => key(`Digit${1 + d.int(9)}`, true),
      gun: () => key(map.longGun, true),
      let: () => down.size && key(d.pick([...down]), false),
      tap: () => ((c) => (key(c, true), key(c, false)))(d.pick(usual)),
      button: () => button(d.int(3), !!d.int(2)),
      move: () => move(d.int(5) ? (d.next() - 0.5) * 60 : 0, d.int(5) ? (d.next() - 0.5) * 60 : 0),
      far: () => move((d.next() - 0.5) * 700, (d.next() - 0.5) * 700),
      // The wheel remembers its page for a quarter of a minute.
      wait: () => d.int(2) || (now += 10 + d.next() * 6),
      scroll: () =>
        ((by) => (steps.push(['scroll', by]), web.hands.scroll(by)))(d.pick([120, -120, 3.5, -1, 0])),
    };
    const RARE = {
      away: () => (steps.push(['away']), web.hands.away()),
      loose: () => (steps.push(['loose']), web.hands.loose()),
      pause: () => (steps.push(['pause']), hands.pause()),
      resume: () => (steps.push(['resume']), hands.resume()),
      begin: () => ((yaw) => (steps.push(['begin', yaw]), hands.begin(yaw)))(d.next() * 6 - 3),
      end: () => (steps.push(['end']), hands.end()),
      gone: () => ((there = !there), look()),
      kick: () =>
        ((a, b) => (steps.push(['kick', a, b]), hands.kick(a, b)))(d.next() * 0.1, d.next() * 0.1 - 0.05),
      face: () => ((a, b) => (steps.push(['face', a, b]), b === null ? hands.face(a) : hands.face(a, b)))(d.next() * 6, d.pick([null, 0.4])), // prettier-ignore
      say: () => ((id, spoken) => (steps.push(['say', id, spoken]), hands.say(id, spoken)))(d.pick(['stop', 'ask:accuse', 'ask:', 'license']), !!d.int(2)), // prettier-ignore
      radio: () => (steps.push(['radio']), hands.answerRadio()),
      help: () => ((on) => (steps.push(['help', on]), (hands.showHelp = on)))(!!d.int(2)),
      let: HOW.let,
    };
    // For a while at a time he does one kind of thing, or keeps still with what he holds.
    const MOODS = [Object.keys(HOW), ['talk', 'move'], ['talk', 'move', 'digit', 'button', 'wait'], ['gear', 'move', 'digit'], ['light'], ['gun', 'scroll', 'talk'], ['press', 'tap', 'let'], ['far', 'button', 'talk']]; // prettier-ignore
    let mood = MOODS[0];
    let rate = 3;
    const all = [];
    for (let p = 0; p < 300; p++) {
      if (!d.int(12)) [mood, rate] = [posed && d.int(2) ? ['gun'] : d.pick(MOODS), d.pick([1, 3, 3, 9])];
      if (p === 3) {
        there = true;
        if (posed) pose();
        look();
        RARE.begin();
      }
      // Nobody stays on the pause screen, or without a call, for the rest of the day.
      if (p > 3 && !d.int(8) && hands.paused) RARE.resume();
      if (p > 3 && !d.int(8) && !there) RARE.gone();
      if (p > 3 && !d.int(150)) RARE.begin();
      for (let k = d.int(rate) ? 0 : 1 + d.int(3); k > 0; k--)
        (d.int(40) ? HOW[d.pick(mood)] : RARE[d.pick(Object.keys(RARE))])();
      const dt = d.pick([1 / 60, 1 / 60, 1 / 30, 0.09, 0.26]);
      now += dt;
      web.ring(now);
      steps.push(['picture', now, dt]);
      if (!hands.paused) hands.tick(dt);
      const made = [];
      for (let k = d.int(3); k > 0; k--) {
        steps.push(['tick']);
        const i = hands.build();
        made.push(i);
        for (const [name, v] of Object.entries(i))
          if (name === 'ask' || name === 'command') came.add(name);
          else if (v !== false && typeof v !== 'object' && name !== 'yaw' && name !== 'pitch')
            came.add(`${name} ${v}`);
        if (!posed && there && d.int(3)) {
          const rest = { ...i };
          for (const k of ['yaw', 'pitch', 'move']) delete rest[k];
          play.step(rest.command in sim.COMMANDS || rest.ask ? rest : {});
        }
      }
      if (posed && there && !d.int(6)) pose();
      look();
      const horn = !d.int(3) && (steps.push(['horn']), hands.takeHorn());
      all.push({ made, horn, paused: hands.paused, help: hands.showHelp, notes: hands.showNotes, held: web.held(), ...wheel.snapshot(), touched: wheel.touched, pointed: wheel.gear.hover }); // prettier-ignore
      if (wheel.open) came.add(`open ${wheel.page}`);
      if (wheel.gear.open) came.add('gear');
    }
    series.push({ ...how, skips, steps });
    seen.push({ all, answers, left: 0 });
  }
  // A series in which nothing ever happened would prove nothing.
  for (const x of [
    'weapon 0',
    'weapon 1',
    'weapon 2',
    'weapon 3',
    'weapon 4',
    'trunkGun beanbag',
    'trunkGun shotgun',
    'trunkGun rifle',
    'trunkGun return',
    'ask',
    'command',
    'firm true',
    'spokenAsk true',
    'siren true',
    'jump true',
    'skipStep true',
    'notes true',
    'open top',
    'open talk',
    'open restrain',
    'open radio',
    'gear',
  ])
    // prettier-ignore
    if (!came.has(x)) throw new Error(`no series came to "${x}"; it did to ${[...came].sort().join(', ')}`);
  return {
    text: JSON.stringify({
      facts: Object.fromEntries(Object.entries(facts).map(([k, t]) => [k, t.list])),
      series,
    }),
    check: near(seen),
  };
}
