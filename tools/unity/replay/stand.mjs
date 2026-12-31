/* eslint @typescript-eslint/no-unused-vars: off, no-setter-return: off -- fields are taken out by name so the rest can be written down */
// The old video player (client/src/video/player.ts) with everything around it stood in for: every call it makes to the
// pictures, the sound and the page is written down in `log`. Cameras, plans and rules run as they are; what the rules
// answer is kept in `answers`, because the C# side has no rules of its own here.
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import * as sim from '@ci/sim';
import * as director from '@ci/director';
import { CATALOG } from './kit.mjs';

export const log = [];
export const answers = { plans: [], headlines: [], muck: [], sees: [], sec: [] };
export const clock = { now: 0 };
/** Setting switches of a run. */
export const how = { own: 'off', blur: false, sound: true, noFilm: false };
export const saidLater = [];
export const say = (name, ...args) => void log.push([name, ...args.map(plain)]);
const tell = (name) => (...args) => say(name, ...args); // prettier-ignore

/** Plain numbers and words out of whatever is handed over; an event is its kind and time. */
export function plain(v) {
  if (v === undefined || v === null || typeof v === 'function') return null;
  if (typeof v !== 'object') return v;
  if (v.isVector3) return [v.x, v.y, v.z];
  if (typeof v.type === 'string' && typeof v.t === 'number') return `${v.type}@${v.t}`;
  if (Array.isArray(v)) return v.map(plain);
  const keys = Object.keys(v);
  if (keys.length && keys.every((k) => 'xyz'.includes(k))) return [v.x, v.y ?? 0, v.z];
  return Object.fromEntries(keys.filter((k) => v[k] !== undefined && typeof v[k] !== 'function').map((k) => [k, plain(v[k])]));
}
const xyz = (p) => [p.x, p.y, p.z];
const odd = (s) => [...String(s)].reduce((n, c) => n + c.charCodeAt(0), 0) % 2 === 1;

globalThis.performance = { now: () => clock.now * 1000 };
export const heard = {};
globalThis.localStorage = { getItem: (k) => heard[k] ?? null, setItem: (k, v) => void (heard[k] = v) };
export const page = { keys: null, pointer: null, actions: null };
globalThis.window = {
  addEventListener: (n, f) => void (n === 'keydown' ? (page.keys = f) : (page.pointer = f)),
};
globalThis.document = {
  createElement: () => ({ getContext: () => ({ drawImage() {} }), toBlob: (f) => f('picture') }),
};
globalThis.requestAnimationFrame = (f) => void (say('breathe', true), f());
globalThis.MessageChannel = class {
  port1 = {};
  port2 = { postMessage: () => (say('breathe', false), this.port1.onmessage()) };
};

const sfx = {
  shot: tell('shot'), boom: tell('boom'), taser: tell('taser'), spray: tell('spray'), extinguisher: tell('extinguisher'),
  punch: tell('punch'), radio: tell('radio'), crash: tell('crash'), carCrash: tell('carCrash'), carGlass: tell('carGlass'),
  thud: tell('thud'), kick: tell('kick'), voice: (_n, at) => say('squeal', at), stickyDoor: tell('stickyDoor'),
  door: tell('door'), cuff: tell('cuff'), camOff: tell('camOff'), tasedScream: tell('tasedScream'), tyre: tell('tyre'),
  strip: tell('strip'), whiz: tell('whiz'),
}; // prettier-ignore
/** How many arguments each takes, so one left out is written as null. */
const wants = { shot: 1, boom: 1, punch: 1, thud: 1, kick: 1, cuff: 1, carGlass: 1, carCrash: 2, tasedScream: 2 };
for (const [k, n] of Object.entries(wants)) sfx[k] = (...a) => say(k, ...Array.from({ length: n }, (_, i) => a[i]));

export const fakes = {
  'audio/boomSound': { boomSound: tell('emsBoom') },
  'audio/voiceTone': { tellSexes() {} },
  'audio/pieceMusic': {
    createPieceMusic: () => ({
      stop: () => say('musicStop'),
      update: (p, _pieces, ear) => say('music', p ? p.id : null, ear),
    }),
    musicPiece: (props = []) => {
      const p = props.find((x) => x.params?.model === 'speaker');
      return p?.id ? { id: p.id, pos: p.pos } : undefined;
    },
  },
  'audio/fleetSound': { createFleetSound: () => ({ event: tell('fleetEvent'), update: (f) => say('fleet', f.t) }) },
  'audio/fpvSound': {
    createFpvSound: () => ({ event: tell('fpvEvent'), update: (f, own) => say('fpv', f.t, own) }),
  },
  'audio/swarmSound': {
    createSwarmSound: () => ({ event: tell('swarmEvent'), update: (f, ear) => say('swarm', f.t, ear) }),
  },
  'audio/carAudio': { carSounds: (f, held) => say('cars', f.t, held) },
  'audio/bodyFalls': { createBodyFalls: () => ({ update: (f) => say('falls', f.t) }) },
  'audio/fallSurface': { fallSound: () => null },
  'audio/fistSound': { fistSound: (e, a, b) => say('fist', e, a, b) },
  'audio/smallSounds': { lastBreath: tell('lastBreath'), smallSound: (e, at) => say('small', e, at) },
  'audio/voicePick': { voicePick: (id) => id },
  'audio/fireSound': {
    WET_S: 4.5,
    yellerName: (man) => (man === 0 ? 'FIRE CAPTAIN' : 'FIREFIGHTER'),
    createFireSound: () => ({ event: tell('fireEvent'), update: (f) => say('fires', f.t) }),
  },
  'audio/pieceSounds': { createPieceSounds: () => ({ update: (_p, _q, t) => say('pieces', t) }) },
  'audio/raccoonSounds': { raccoonChatter: (_c, t) => say('chatter', t), raccoonEvent: tell('animal') },
  'audio/sceneSound': { sceneSound: tell('sceneSound') },
  'audio/speech': {
    say: (text, who, urgent) => {
      say(who === 'dispatch' ? 'dispatch' : 'narrate', text, ...(who === 'dispatch' ? [] : [urgent]));
      // Every fifth line has nobody to speak it.
      return new Promise((r) => saidLater.push(() => r(text.length % 5 ? { seconds: text.length / 14 } : null)));
    },
    sayMic: (text) => say('sayOwn', text, false),
    stopSpeech: () => say('stopSpeech'),
  },
  'audio/clips': {
    actorReaction: (slot, _kind, at) => (say('scream', slot, at), odd(slot)),
    playPcm: (_s, _r, _v, text) => say('sayOwn', text, true),
    resetReactions: () => say('resetReactions'),
  },
  'mic/store': {
    replayVoice: () => how.own,
    voiceFor: (id, t) => (how.own !== 'off' && Math.floor(t) % 2 ? { clip: { samples: id, rate: 1 } } : undefined),
  },
  'audio/sfx': {
    gameAudioStream: () => null,
    setListener: (at, ahead, up) => say('listener', at, ahead, up),
    setSilenced: tell('silenced'),
    sfx,
  },
  'audio/clipTape': {
    createClipTape: (s) => {
      say('tape', s);
      if (!how.sound) return null;
      return {
        to: async (at) => say('tape.to', at),
        run: (f) => (say('tape.run'), f()),
        settled: async () => say('tape.settled'),
        footage: tell('tape.footage'),
        finish: async () => (say('tape.finish'), 'track'),
        cancel: () => say('tape.cancel'),
      };
    },
  },
  content: {
    incidentById: (id) => CATALOG.incidents.find((x) => x.id === id) ?? CATALOG.incidents[0],
    levelById: (id) => CATALOG.levels[id ?? 'route9'],
  },
  'hud/draw': {
    speakerName: (who, civ, suspect = 'Driver') =>
      who === 'civilian' ? (civ ?? 'BYSTANDER').toUpperCase() : who === 'medic' ? 'MEDIC' : suspect.toUpperCase(),
  },
  views: { woundedBody: () => ({}) },
  'ui/videoControls': {
    createVideoControls: (a) => {
      page.actions = a;
      return {
        show: () => say('buttons', true),
        hide: () => say('buttons', false),
        setTimeline: (d) => say('timeline', d),
        setMarks: (a, b) => say('marks', a, b),
        update: tell('update'),
      };
    },
  },
  'render/smokeEye': { smokeSeen: () => null },
  'video/export': {
    canExport: () => true,
    createExporter: () => {
      let on = false;
      return {
        get active() {
          return on;
        },
        start: () => (say('record', true), (on = true)),
        stop: () => (say('record', false), (on = false)),
      };
    },
  },
  'video/clipEncoder': {
    createClipEncoder: async (_c, fps) => {
      say('film', fps);
      if (how.noFilm) return null;
      return {
        takesSound: true,
        frame: async (i) => say('film.frame', i),
        finish: async (track) => (say('film.finish', track ?? null), { blob: 'file', ext: 'mp4' }),
        cancel: () => say('film.cancel'),
      };
    },
  },
  'video/chestReplay': {
    createChestReplay: () => ({
      setLevel() {},
      reset: () => say('tools.reset'),
      event: (e, live, cam) => say('tools.event', e, live, cam),
      pose: (fo, cam, t, x, y, dt) => say('tools.pose', fo.pos, cam, t, x, y, dt),
      update: (f, cam, t, dt, first) => say('tools.update', f.t, cam, t, dt, first),
      look: () => null,
    }),
  },
  'video/replayVoices': {
    createReplayVoices: (d) => {
      let rec;
      let last = 0;
      return {
        load: (r) => ((rec = r), (last = 0), say('voices.load')),
        heardAt: (e) => (e.type === 'radio' && Math.floor(e.t) % 2 ? e.t + 0.4 : undefined),
        update: (t, on, steady, under) => {
          say('voices', t, on, steady, under);
          // Asks after everybody who said something since the last time.
          for (const e of rec.events)
            if (e.t > last && e.t <= t && ['speak', 'cmd', 'ask', 'radio'].includes(e.type)) {
              const p = d.place({ e, voice: e.type === 'cmd' ? 'officer' : 'x' });
              say('place', e, d.skip(e), p.at, p.volume);
            }
          last = t;
        },
        stop: () => say('voices.stop'),
      };
    },
  },
  'video/cutaway': {
    CUTAWAY_EVERY: 0.12,
    createCutaway: () => ({
      clear: (eye, focus) => say('clear', eye, focus),
      again: () => say('again'),
      restore: () => say('restore'),
    }),
  },
  'video/vertical': {
    verticalSize: () => ({ w: 1, h: 1 }),
    drawVertical: (_x, _s, o) => say('upright', o.title, o.footer),
  },
  'video/clipCards': {
    TITLE_S: 1.8,
    END_S: 3,
    drawClipTitle: (_x, c, p) => say('titleCard', c.title, c.caption, c.clock, c.at, c.faceBlur, p),
    drawClipEnd: (_x, c, p) => say('endCard', c.headline.headline, c.grade, c.score, c.outcome, c.faceBlur, p),
    drawReelCard: (_x, c, p, total) => say('reelCard', c.n, c.of, c.title, c.grade, c.label, !!c.skip, p, total),
    drawAwardsCard: (_x, c, p, total) => say('awardsCard', c.title, p, total),
  },
  'video/overlay': {
    FACE_OBSCURED: "The driver's face has been obscured.",
    drawVideoOverlay: (_ctx, s) => {
      const { plan: _p, review: _r, camera: _c, spot, frozen, fpv, bullet, camOff, captions, suspect: _s, officerChest: _o, ...rest } = s;
      say('overlay', {
        ...rest,
        frozen: frozen && [frozen.label, frozen.t, frozen.target ?? null],
        fpv: fpv ? xyz(fpv.pos) : null,
        bullet: bullet ? bullet.flight : null,
        camOff: camOff ? camOff.black : null,
        captions: captions.map((c) => [c.who, c.text, c.until]),
        spots: [spot('chest'), spot('hand', 1)],
      });
      return false;
    },
  },
};
/** What the rules answer, one after the other. */
const kept = {
  '@ci/sim': {
    ...sim,
    headlineFor: (r) => (answers.headlines.push(sim.headlineFor(r)), answers.headlines.at(-1)),
    muckAt: (...a) => (answers.muck.push(sim.muckAt(...a)), answers.muck.at(-1)),
    cameraSees: (...a) => (answers.sees.push(sim.cameraSees(...a)), answers.sees.at(-1)),
  },
  '@ci/director': {
    ...director,
    buildAdaptivePlan: (r, rv, intro, o) => {
      const p = director.buildAdaptivePlan(r, rv, intro, o);
      answers.plans.push(p);
      say('plan', intro, o.avoid.length);
      return p;
    },
  },
};
globalThis.standIns = { ...fakes, ...kept };

registerHooks({
  resolve(spec, ctx, next) {
    const from = ctx.parentURL ?? '';
    if (/client\/src\/(video|camera)\/(player|rig|ride)\.ts/.test(from) || from.includes('client/src/fpvCam') || from.includes('client/src/video/')) {
      if (from.includes('video/player') && kept[spec]) return { url: 'stand:' + spec, shortCircuit: true, format: 'module' };
      const name = spec.startsWith('.') && new globalThis.URL(spec, from).pathname.replace(/^.*client\/src\//, '').replace(/\.ts$/, '');
      if (name && fakes[name]) return { url: 'stand:' + name, shortCircuit: true, format: 'module' };
    }
    return next(spec, ctx);
  },
  load(url, ctx, next) {
    if (!url.startsWith('stand:')) return next(url, ctx);
    const name = url.slice(6);
    const all = Object.keys(globalThis.standIns[name]);
    const source = `const m = globalThis.standIns[${JSON.stringify(name)}];\n` + all.map((k) => `export const ${k} = m.${k};`).join('\n');
    return { format: 'module', source, shortCircuit: true };
  },
});

// ---- The street ----

const point = (x, y, z) => new THREE.Vector3(x, y, z);
/** A body whose hand, head and chest are at places made out of its number. */
const body = (n) => {
  const at = (y) => ({ getWorldPosition: (v) => v.set(n + 0.25, y, -n), localToWorld: (v) => v.set(n + 0.25, y, -n) });
  return { gun: at(1.1), head: at(1.7), pivots: { spine: at(1.3) }, tools: { tip: () => point(n, 1.4, n + 0.5) } };
};
export const officer = { shown: true, root: { position: point(0, 0, 0), rotation: { y: 0 } } };
Object.defineProperty(officer.root, 'visible', { get: () => officer.shown, set: (v) => void (officer.shown = v) });
export const bullet = { shown: false };
let wearer = null;
export const camera = new THREE.PerspectiveCamera(74, 16 / 9, 0.1, 500);
export const deps = {
  views: {
    level: { root: new THREE.Group(), strobe: (t) => say('strobe', t) },
    camera,
    scene: { add: () => {} },
    officer,
    driver: body(0),
    extras: Array.from({ length: 12 }, (_, i) => body(i + 1)),
    // An officer's number is his place in the list, the wearer's own too.
    teammates: Array.from({ length: 4 }, (_, i) => body(20 + i)),
    setTeammates: (names, me) => say('teammates', names, me),
    setLevel() {}, setSpeechScene() {}, setCivilians() {}, setExtras() {},
    setDriverLook: () => say('cast'),
    jolt: tell('jolt'), animalHit: tell('animalHit'), officerAct: tell('officerAct'),
    flashes: { flash: (at, soft, e) => say('flash', at, soft, e), update: (dt) => say('flashes', dt) },
    setBig() {}, wearer: (i) => void (wearer = i),
    applyFrame: (f) => say('people', f.t, wearer),
    applySwarm() {}, sceneProps: { apply() {} }, applyTeammates() {},
    applyFpv: (f, own) => say('applyFpv', f.t, own),
    hideDog: () => say('hideDog'),
    drawOfficer: (_o, i, fo) => say('wearerBody', xyz(officer.root.position), officer.root.rotation.y, i, fo.pos),
  },
  renderer: {
    ctx: {},
    render: (_s, cam, post, dt) => {
      const { smoke: _s2, drops: _d, ...p } = post;
      cam.updateMatrixWorld();
      say('show', xyz(cam.position), cam.quaternion.toArray(), cam.fov, p, dt, officer.shown);
    },
  },
  chest: {
    muzzleWorld: () => point(0.1, 1.2, 0.3),
    camOff: tell('hands.camOff'),
    set: (_a, _b, _c, _d, _e, fl) => say('hands.away', fl),
    hose: (_h, t) => say('hands.hose', t),
    extinguisher: (_o, t) => say('hands.bottle', t),
  },
  gore: {
    applyEvent: (e, _h, live) => say('wound', e, live, e.si, e.hit?.kind),
    reset: () => say('gore.reset'),
    update: (dt) => say('gore', dt),
    lens: null,
  },
  mist: {},
  wires: {},
  screen: { width: 1280, height: 720 },
  faceBlur: () => how.blur,
  onExit: () => say('exit'),
  onShare: (r) => say('share', r.start, r.end),
}; // prettier-ignore

/** What the C# side gets instead of the content and the rules' `siteLevel`. */
export function callOf(rec, siteLevel, securityTag) {
  const incident = fakes.content.incidentById(rec.incidentId);
  const base = fakes.content.levelById(rec.levelId);
  const site = rec.site ?? ((rec.siteId && base.sites?.find((s) => s.id === rec.siteId)) || null);
  const level = siteLevel(base, site);
  return {
    title: incident.title,
    intro: incident.intro,
    caption: incident.briefing.caption,
    securityTag: securityTag(rec.site ?? base.sites?.find((s) => s.id === rec.siteId), rec.levelId ?? ''),
    props: level.props.map((p) => ({ id: p.id, model: p.params?.model, pos: p.pos, rotY: p.rotY })),
    doors: (level.doors ?? []).map((d) => ({ id: d.id, kind: d.kind, hinge: { y: 0, ...d.hinge } })),
  };
}
