/* global document, KeyboardEvent */
/**
 * What `tape.mjs` records. Each `play` runs inside the page: `ci` is the test hook, `tape.run(seconds, each)`
 * moves the game and the tape on together, `lib` holds the game's own sound and rules modules.
 */
const call = (start, seconds, seed, bot = 'rookie') => ({
  max: seconds + 10,
  play: `async ({ ci, tape, lib }) => {
    ci.start(${JSON.stringify(start)});
    ${
      bot === 'rookie'
        ? `ci.autopilot(${seed}); await tape.run(${seconds}, () => ci.advance(1 / 30));`
        : `const bot = lib.sim.chaosBot(${seed}); await tape.run(${seconds}, () => ci.input(bot(ci.world(), 0)));`
    }
    return {};
  }`,
});

/** One of every event the rules can send, as it comes from you, from a partner and from a suspect. */
async function everyEvent({ ci, tape }) {
  ci.start({ mission: 'bar-fight', seed: 4, driverMode: 'comply', officers: ['Mate'], car: true });
  ci.advance(1);
  const w = ci.world();
  await tape.run(1);
  ci.freeze(true);
  const o = w.officer.pos;
  const at = { x: o.x + 3, y: 1, z: o.z };
  const far = { x: o.x + 25, y: 1, z: o.z };
  const v = { x: 1, y: 0, z: 0 };
  const civ = w.civilians.find((c) => c.state !== 'gone').id;
  const door = w.level.doors?.[0]?.id ?? 'x';
  const car = w.cars[0]?.id ?? 'unit';
  const hitS = { kind: 'driver', zone: 'torso', part: 1, local: v, p: at, n: v };
  const hitW = { kind: 'world', p: at, n: v, tag: 'wall' };
  const shot = (by, hit, more = {}) => ({
    type: 'shot',
    by,
    weapon: 'pistol',
    from: at,
    dir: v,
    justified: true,
    reason: '',
    state: 'standing',
    hit,
    ...more,
  });
  const hurt = (id, dead, weapon) => ({
    type: 'civilianHit',
    id,
    zone: 'torso',
    dead,
    by: 'officer',
    weapon,
  });
  const list = {
    'shot at a wall': shot('officer', hitW),
    'shot hits suspect': shot('officer', hitS),
    shotgun: shot('officer', hitW, { gun: 'shotgun' }),
    'suspect shoots': shot('driver', null),
    taser: { type: 'taser', hit: true, a: at, b: at },
    tased: { type: 'tased' },
    spray: { type: 'spray', hit: true, a: at, b: at },
    beanbag: { type: 'beanbag', a: at, b: at, hit: true, down: true },
    dryFire: { type: 'dryFire' },
    reload: { type: 'reload', weapon: 'pistol' },
    cuffed: { type: 'cuffed' },
    secured: { type: 'secured' },
    search: { type: 'search', found: null },
    takedown: { type: 'takedown', ok: true },
    'suspect falls': { type: 'fall', pos: at, ragdoll: true },
    'suspect down alive': { type: 'down', pos: at, dead: false, ragdoll: true },
    'suspect down dead': { type: 'down', pos: at, dead: true, ragdoll: true },
    'suspect settled': { type: 'settled', pos: at },
    kneel: { type: 'kneel' },
    drop: { type: 'drop', pos: at, ry: 0, item: 'gun' },
    dropItem: { type: 'dropItem' },
    getUp: { type: 'getUp', pos: at },
    grabTry: { type: 'grabTry', pos: at },
    flee: { type: 'flee' },
    'bystander shot': hurt(civ, false, 'pistol'),
    'bystander killed': hurt(civ, true, 'pistol'),
    'bystander tased': hurt(civ, false, 'taser'),
    'bystander sprayed': hurt(civ, false, 'spray'),
    'bystander punched': hurt(civ, false, 'fist'),
    'medic shot': hurt('medic:0', false, 'pistol'),
    'medic killed': hurt('medic:0', true, 'pistol'),
    'firefighter shot': hurt('fire:0', false, 'pistol'),
    'firefighter killed': hurt('fire:0', true, 'pistol'),
    'walker shot': hurt('walker:0', false, 'pistol'),
    'walker killed': hurt('walker:0', true, 'pistol'),
    brawlHit: { type: 'brawlHit', by: 'driver', id: civ },
    emsArrived: { type: 'emsArrived' },
    emsTransport: { type: 'emsTransport', patient: 'driver' },
    emsLeft: { type: 'emsLeft' },
    revived: { type: 'revived' },
    'fire lit': { type: 'fire', phase: 'lit', at, cause: 'x' },
    'fire out': { type: 'fire', phase: 'out', at, cause: 'x' },
    'fire crew here': { type: 'fireCrew', phase: 'arrived' },
    'water on': { type: 'fireCrew', phase: 'water' },
    yell: { type: 'yell', man: 1, at, words: 'Water!', dur: 1 },
    cough: { type: 'cough', who: 'driver', at, dur: 1 },
    soaked: { type: 'soaked', at, dir: v },
    'door open': { type: 'door', id: door, open: true },
    'door kicked': { type: 'door', id: door, open: true, how: 'kick' },
    doorLocked: { type: 'doorLocked', id: door },
    camOff: { type: 'camOff' },
    phone: { type: 'scene', cue: 'sound', id: 'phone' },
    aid: { type: 'aid' },
    'officerHit gun': { type: 'officerHit', hp: 50, by: 'gun' },
    officerFell: { type: 'officerFell' },
    officerUp: { type: 'officerUp', by: 1 },
    officerDown: { type: 'officerDown' },
    officerStagger: { type: 'officerStagger' },
    bandaged: { type: 'bandaged' },
    'stab hits': { type: 'stab', hit: true },
    'stab misses': { type: 'stab', hit: false },
    carEnter: { type: 'carEnter' },
    carExit: { type: 'carExit' },
    carLights: { type: 'carLights', lights: true, siren: true },
    carCrash: { type: 'carCrash', speed: 9, car, at: far },
    'car tap': { type: 'carHit', who: civ, car, kind: 'tap', speed: 1, at, dir: v },
    'car hits person': { type: 'carHit', who: civ, car, kind: 'hit', speed: 9, at, dir: v },
    'car kills person': { type: 'carHit', who: civ, car, kind: 'hit', speed: 15, at, dir: v, dead: true },
    carThump: { type: 'carThump', who: civ, speed: 8, at },
    carHonk: { type: 'carHonk', id: car },
    stripTaken: { type: 'stripTaken', from: 'car' },
    stripStowed: { type: 'stripStowed' },
    stripLaid: { type: 'stripLaid', a: at, b: at },
    trunkOpened: { type: 'trunkOpened' },
    spiked: { type: 'spiked', id: car, tyres: 1, pos: at, speed: 9 },
    tyresFixed: { type: 'tyresFixed', id: car },
    crateDown: { type: 'crateDown', at },
    ammoTaken: { type: 'ammoTaken' },
    cruiserFixed: { type: 'cruiserFixed', id: car, at },
    crash: { type: 'crash', id: car, target: 'x', name: 'x', pos: at, yaw: 0, speed: 20 },
    'longGun taken': { type: 'longGun', gun: 'shotgun', how: 'taken' },
    'longGun returned': { type: 'longGun', gun: 'shotgun', how: 'returned' },
    limbOff: { type: 'limbOff', limb: 'armL', pos: at },
    'shove hits': { type: 'shove', hit: 1 },
    'shove misses': { type: 'shove', hit: 0 },
    'punch lands': { type: 'punch', by: 'officer', hand: 'R', phase: 'land', hit: true, target: 'driver' },
    'punch misses': { type: 'punch', by: 'officer', hand: 'R', phase: 'land', hit: false },
    'suspect winds up': { type: 'punch', by: 'driver', hand: 'R', phase: 'windup', hit: false },
    'suspect punch misses': { type: 'punch', by: 'driver', hand: 'R', phase: 'land', hit: false },
    jump: { type: 'jump' },
    mantle: { type: 'mantle' },
    'land soft': { type: 'land', hard: false },
    'land hard': { type: 'land', hard: true },
    'grab yank': { type: 'grab', phase: 'yank' },
    'grab bang': { type: 'grab', phase: 'bang', dir: v },
    'shooter gives up': { type: 'shooter', phase: 'surrender' },
    'shooter reloads': { type: 'shooter', phase: 'reloading' },
    'chair picked up': { type: 'hordeProp', id: 'x', kind: 'chair', phase: 'pick' },
    'chair broken': { type: 'hordeProp', id: 'x', kind: 'chair', phase: 'break' },
    'bottle broken': { type: 'hordeProp', id: 'x', kind: 'bottle', phase: 'break' },
    hordeShot: { type: 'hordeShot', id: civ, hit: false },
    hordeWave: { type: 'hordeWave', wave: 2, cleared: false },
    tell: { type: 'tell', who: 'driver', kind: 'shoot', dur: 0.7 },
    'gun mood': { type: 'mood', from: 'calm', to: 'nervous', why: 'gun', text: 'x' },
    'k9 arrived': { type: 'k9', result: 'arrived' },
    'k9 grab': { type: 'k9', result: 'grab' },
    'k9 found': { type: 'k9', result: 'found' },
    k9Hit: { type: 'k9Hit', by: 'gun', from: 'officer', dead: false, part: 'body', p: at, dir: v },
    critterHit: { type: 'critterHit', n: 0, by: 'gun', dead: true, p: at, dir: v, size: 1 },
    critterBite: { type: 'critterBite', hp: 90, at },
    critterFood: { type: 'critterFood', at },
    critterSupply: { type: 'critterSupply' },
    critterWave: { type: 'critterWave', n: 1, left: 30 },
    crittersCleared: { type: 'crittersCleared', killed: 1, bites: 0 },
    'powder in the face': { type: 'trip', phase: 'hit', at, oi: 0 },
  };
  const got = [];
  for (const mate of [false, true])
    for (const [name, e] of Object.entries(list)) {
      // One event at a time, with nothing left over from the last one.
      await tape.run(0.9);
      const l = ci.sound.ledger().length;
      const s = tape.starts.length;
      const from = tape.now();
      const h = w.driver.hp;
      if (/dead/.test(name)) w.driver.hp = 0;
      w.events.push({ t: w.t, ...e, ...(mate ? { oi: 1 } : {}) });
      await tape.run(0.6);
      w.driver.hp = h;
      got.push({
        name,
        mate,
        from,
        sounds: ci.sound
          .ledger()
          .slice(l)
          .map((x) => ({ name: x.speaker, side: x.side })),
        sources: tape.starts
          .slice(s)
          .filter((x) => !x.loop)
          .map((x) => x.url + (x.hz ? '@' + Math.round(x.hz) : '')),
      });
    }
  return got;
}

/** What goes on sounding when it should not: everything steady at once, then paused, going again, and left. */
async function leaks({ ci, tape }) {
  const marks = [];
  const mark = async (name, seconds, each) => {
    const from = tape.now();
    await tape.run(seconds, each);
    marks.push({ name, from, to: tape.now() });
  };
  const esc = () =>
    document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true }));
  ci.start({ mission: 'noise-complaint', seed: 4, driverMode: 'comply', car: true });
  ci.advance(1);
  await tape.run(3);
  const w = ci.world();
  await mark('quiet call', 2);
  if (w.cars[0]) Object.assign(w.cars[0], { siren: true, lights: true });
  const o = w.officer.pos;
  w.events.push({
    t: w.t,
    type: 'crash',
    id: 'x',
    target: 'x',
    name: 'x',
    pos: { x: o.x + 4, y: 0, z: o.z },
    yaw: 0,
    speed: 20,
  });
  await mark('siren, alarm, music', 3);
  esc();
  await tape.run(0.6);
  await mark('paused', 2);
  esc();
  await tape.run(0.4);
  await mark('going again', 2);
  esc();
  await tape.run(0.4);
  const quit = document.getElementById('pauseQuit') ?? document.getElementById('pauseEnd');
  quit?.click();
  document.getElementById('pauseYes')?.click();
  await tape.run(0.8);
  await mark('left: ' + ci.mode(), 3);
  ci.start({ mission: 'bar-fight', seed: 4, driverMode: 'comply' });
  await tape.run(1.5);
  await mark('next call', 3);
  return marks;
}

/** One thud at a time, all round the listener, near and far, and wherever there is a wall between. */
async function placement({ ci, tape, lib }) {
  ci.start({ mission: 'bar-fight', seed: 4, driverMode: 'comply' });
  ci.advance(1);
  // Dispatch has its say first.
  await tape.run(9);
  ci.freeze(true);
  const acoustics = await import('/src/audio/acoustics.ts');
  const w = ci.world();
  const o = w.officer.pos;
  const got = [];
  // Facing: the way the sim has it (0 looks along -z).
  const spot = (deg, dist) => {
    const a = (deg * Math.PI) / 180 - w.officer.yaw;
    return { x: o.x + Math.sin(a) * dist, y: 1.5, z: o.z - Math.cos(a) * dist };
  };
  const put = async (deg, dist) => {
    const at = spot(deg, dist);
    await tape.run(0.5);
    const from = tape.now();
    lib.sfx.sfx.kick(at);
    const blocked = acoustics.occlusionAt('probe' + deg + dist, at.x, at.y, at.z);
    await tape.run(0.5);
    got.push({ deg, dist, from, to: tape.now(), blocked, side: ci.sound.ledger().at(-1)?.side });
  };
  for (let deg = 0; deg < 360; deg += 45) await put(deg, 1.2);
  for (const dist of [2, 5, 10, 20, 40]) await put(0, dist);
  for (let deg = 0; deg < 360; deg += 30) await put(deg, 12);
  return got;
}

const mission = (id, seconds, seed, bot) =>
  call({ mission: id, seed, driverMode: 'random' }, seconds, seed, bot);

export const SCENARIOS = {
  everyEvent: { max: 420, play: everyEvent },
  leaks: { max: 60, play: leaks },
  placement: { max: 60, play: placement },
  smoke: call({ seed: 2, driverMode: 'comply' }, 25, 1),
  barFight: mission('bar-fight', 40, 3, 'chaos'),
  bank: mission('bank-heist', 40, 5, 'chaos'),
  cartel: mission('cartel-shootout', 40, 2, 'chaos'),
  noise: mission('noise-complaint', 45, 2),
  crisis: mission('person-in-crisis', 45, 2),
  grill: mission('grill-incident', 45, 3),
  horde: call({ horde: true, seed: 3 }, 40, 3, 'chaos'),
  patrol: call({ shift: { length: 300 }, seed: 5, traffic: true }, 60, 5),
};
