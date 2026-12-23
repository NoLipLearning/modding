// PREVIEW ONLY: the rubber head running live beside today's face, moved by the recording as it plays.
import * as THREE from 'three';
import { POSES, type Expression } from '@ci/sim';
import { lipTrack, type LipTrack, type SoundModel } from '../audio/lipSync';
import { MouthTrack } from '../audio/mouthTrack';
import { act, performanceAt } from '../render/expression';
import { createActor, EXPRESSIONS, type ActorFrame } from '../render/faceActing';
import { createBend } from '../render/faceBend';
import { drawFace, type FaceStyle } from '../render/faceDraw';
import { createHumanView, type HumanColors } from '../render/humanView';
import data from './live-data.json';

type Mood = Expression | 'calm';
type Line = {
  who: string;
  text: string;
  trim: number[];
  audio: string;
  cues: [number, Mood, number][];
  after: Mood;
  shock?: [number, number];
};
const lines = data.lines as unknown as Line[];
const model = data.model as unknown as SoundModel;
const dict = data.dict as unknown as Record<string, string>;
const LOOKS: Record<string, { look: HumanColors; face: FaceStyle }> = {
  man: {
    look: {
      skin: 0xd9a47c,
      top: 0x3f6b57,
      bottom: 0x39424f,
      hair: 0x4a2f1c,
      outfit: 'polo',
      build: 'average',
      hairdo: 'short',
    },
    face: {},
  },
  vendor: {
    look: {
      skin: 0xc98e66,
      top: 0x8c3b2e,
      bottom: 0x3c3f46,
      hair: 0x2a1d16,
      outfit: 'apron',
      build: 'heavy',
      hairdo: 'buzz',
    },
    face: { browW: 0.017 },
  },
  clerk: {
    look: {
      skin: 0x7a4a30,
      top: 0xc9862f,
      bottom: 0x30384a,
      hair: 0x1c1310,
      outfit: 'tee',
      build: 'slim',
      sex: 'f',
      hairdo: 'curly',
    },
    face: { fem: true, dark: true, browW: 0.011 },
  },
  cop: { look: { skin: 0xd9a47c, top: 0x1d2b4f, bottom: 0x1a2440, hair: 0x3a2a1c, vest: true }, face: {} },
  dobbins: {
    look: {
      skin: 14923158,
      top: 7633004,
      bottom: 5720126,
      hair: 14999768,
      build: 'heavy',
      outfit: 'cardigan',
      hairdo: 'set',
      old: true,
      sex: 'f',
    },
    face: { fem: true, old: true, brow: '#6d5f57', browW: 0.0105 },
  },
};
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

// ---- the people: each one twice, today's and the new -------------------------------------------
function stage() {
  const s = new THREE.Scene();
  s.background = new THREE.Color(0x54697b);
  s.add(new THREE.HemisphereLight(0xeaf2ff, 0x5a5650, 1.5));
  const sun = new THREE.DirectionalLight(0xfff0d8, 2.4);
  sun.position.set(2.2, 3.6, 4);
  const rim = new THREE.DirectionalLight(0x9fc4ff, 1.3);
  rim.position.set(-3, 2.4, -2);
  s.add(sun, rim);
  return s;
}
function person(id: string, n: number) {
  const { look, face } = LOOKS[id]!;
  const A = stage(),
    B = stage();
  const today = createHumanView(look, A),
    v = createHumanView(look, B);
  today.applyPose(POSES.idle);
  v.applyPose(POSES.idle);
  v.update(0);
  B.updateMatrixWorld(true);
  const head = v.head;
  const drawn = v.bodyMeshes.find((m) => m.parent === head && (m.material as THREE.Material).transparent)!;
  const cv = document.createElement('canvas');
  cv.width = 800;
  cv.height = 960;
  const g = cv.getContext('2d')!;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  const m = (drawn.material as THREE.MeshToonMaterial).clone();
  m.map = tex;
  m.opacity = 1;
  drawn.material = m;
  const worn: THREE.Mesh[] = [];
  v.pivots.neck!.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) worn.push(o as THREE.Mesh);
  });
  const bend = createBend();
  bend.wear(worn, head);
  const at = head.getWorldPosition(new THREE.Vector3());
  const size = head.getWorldScale(new THREE.Vector3()).y;
  const actor = createActor(n + 3);
  return {
    A,
    B,
    today,
    v,
    bend,
    actor,
    g,
    tex,
    face,
    cy: at.y + 0.15 * size,
    last: null as ActorFrame | null,
  };
}
const people = new Map<string, ReturnType<typeof person>>();
const get = (id: string) => {
  if (!people.has(id)) people.set(id, person(id, people.size));
  return people.get(id)!;
};

// ---- sound ------------------------------------------------------------------------------------
let ctx: AudioContext | null = null;
const bufs = new Map<Line, Promise<{ buf: AudioBuffer; lips: LipTrack }>>();
const bytes = (b: string) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0)).buffer;
let slowest = 0;
function load(l: Line) {
  let p = bufs.get(l);
  if (!p) {
    p = ctx!.decodeAudioData(bytes(l.audio)).then((buf) => {
      const a = performance.now();
      const lips = lipTrack(buf.getChannelData(0), buf.sampleRate, l.text, model, dict);
      slowest = Math.max(slowest, performance.now() - a);
      return { buf, lips };
    });
    bufs.set(l, p);
  }
  return p;
}
const old = new MouthTrack();
let playing: {
  line: Line;
  lips: LipTrack;
  src: AudioBufferSourceNode;
  began: number;
  from: number;
  len: number;
  rate: number;
  oldFrom: number;
} | null = null;
let queue: Line[] = [];
let mood: Mood = 'calm',
  held = 0;
/** What is coming out of the speakers right now: the audio clock, smoothed, less the time it takes to be heard. */
let smooth = 0,
  smoothAt = 0;
function heard() {
  const c = ctx!;
  const now = performance.now() / 1000;
  let s = c.currentTime - (c.outputLatency || c.baseLatency || 0);
  const guess = smooth + (now - smoothAt);
  if (Math.abs(guess - s) < 0.08) s = guess + (s - guess) * 0.08;
  smooth = s;
  smoothAt = now;
  return s;
}
async function play(l: Line) {
  ctx ??= new AudioContext();
  void ctx.resume();
  stop();
  who = l.who;
  mark(l);
  const { buf, lips } = await load(l);
  const rate = $<HTMLInputElement>('slow').checked ? 0.4 : 1;
  const from = Math.max(0, l.trim[0]! - 0.03),
    len = Math.min(buf.duration - from, l.trim[1]! + 0.1);
  const src = ctx.createBufferSource(),
    gain = ctx.createGain();
  src.buffer = buf;
  src.playbackRate.value = rate;
  gain.gain.value = l.trim[2]!;
  src.connect(gain).connect(ctx.destination);
  const began = ctx.currentTime + 0.35; // a breath: the face gets there first
  old.start(
    'x',
    () => (playing ? Math.max(0, heard() - playing.began) : 0),
    buf.getChannelData(0),
    buf.sampleRate,
    from,
    len,
    rate,
    l.text,
  );
  src.start(began, from, len);
  playing = { line: l, lips, src, began, from, len, rate, oldFrom: 0 };
  $('said').textContent = l.text;
}
function stop() {
  playing?.src.stop();
  playing = null;
  old.clear();
}
let who = 'man';

// ---- the picture ------------------------------------------------------------------------------
const box = $('box');
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: location.hash === '#shoot' });
r.setScissorTest(true);
box.prepend(r.domElement);
const cam = new THREE.PerspectiveCamera(27.5, 1, 0.05, 50);
let W = 0,
  H = 0;
function fit() {
  W = box.clientWidth;
  H = box.clientHeight;
  r.setPixelRatio(Math.min(2, devicePixelRatio));
  r.setSize(W, H, false);
}
new ResizeObserver(fit).observe(box);
fit();
let near = 1;
let shown: { at: number; mood: Mood } = { at: 0, mood: 'calm' };
let oldCue: { name: Mood; from: number } = { name: 'calm', from: 0 };
let clock = 0;
function frame(dt: number, atOver?: number) {
  clock += dt;
  const p = get(who);
  let at = 0,
    level = 1,
    shock = false,
    m: Mood = mood;
  if (playing) {
    const e = atOver ?? (heard() - playing.began) * playing.rate;
    // A picture takes a moment to reach the screen, so it is drawn for slightly later than now.
    at = playing.from + e + (atOver === undefined ? 0.025 * playing.rate : 0);
    const k = (e + 0.12) / playing.len;
    const cue = playing.line.cues.filter(([a]) => a <= Math.max(0, k)).at(-1)!;
    m = cue[1];
    level = cue[2];
    const z = playing.line.shock;
    shock = !!z && k > z[0] + 0.03 && k < z[1];
    if (e > playing.len + 0.1) {
      mood = playing.line.after;
      held = clock + 2.2;
      playing = null;
      old.clear();
      m = mood;
      level = 1;
    }
  } else if (queue.length && clock > held) {
    const next = queue.shift()!;
    held = 1e9;
    void play(next).then(() => (held = 0));
  } else if (!queue.length && held && clock > held) {
    mood = 'calm';
    held = 0;
    mark(null);
  }
  shown = { at, mood: m };
  const rubber = Number($<HTMLInputElement>('rubber').value) / 100;
  const a = p.actor.update(dt * (playing?.rate ?? 1), { mood: m, level, lips: playing?.lips, at, shock });
  p.last = a;
  // the new face
  p.v.applyPose(POSES.idle);
  const nk = p.v.pivots.neck!.rotation,
    sp = p.v.pivots.spine!.rotation;
  const big = 0.85 + 0.45 * rubber;
  nk.x += a.pitch * big;
  nk.y += a.yaw * big;
  nk.z += a.roll * big;
  sp.x += a.pitch * 0.2 + a.lean * 0.6;
  sp.y += a.yaw * 0.12;
  sp.z += a.roll * 0.15 + a.shake * 0.012 * Math.sin(a.t * 88);
  const L = a.lip;
  const jaw = Math.min(1.35, L.jaw * 0.95 + L.open * 0.12 + a.open * (1 - 0.4 * a.talk) + 0.08 * a.shake);
  p.bend.set({
    jaw: (0.018 + 0.042 * rubber) * jaw * (1 + 0.25 * a.shake * rubber),
    st: 1 + (a.st - 1) * (0.4 + 1.3 * rubber) + 0.05 * rubber * (L.jaw - 0.25 * L.shut),
    sq: a.sq * 0.9 + 0.8 * Math.max(0, a.smile) * (1 - 0.3 * a.talk) + 0.2 * L.wide,
    brow: Math.max(0, -(a.bl + a.br) / 2),
    wob: a.shake * 0.006 * rubber,
    t: a.t,
    puffL: a.puffL + 0.22 * L.round + 0.3 * L.shut * rubber,
    puffR: a.puffR + 0.22 * L.round + 0.3 * L.shut * rubber,
    pucker: Math.min(1, L.round + a.pucker * 0.8),
    lean: 0,
  });
  drawFace(p.g, a, p.face, rubber);
  p.tex.needsUpdate = true;
  // today's face, the way an acted call drives it
  if (m !== oldCue.name) oldCue = { name: m, from: clock };
  p.today.applyPose(POSES.idle);
  const perf =
    m === 'calm' || shock
      ? undefined
      : performanceAt(
          { name: m, from: oldCue.from, until: Math.max(oldCue.from + 2.5, clock + 0.6) } as never,
          clock,
          'nervous',
        );
  const f = shock ? 'pain' : m === 'calm' ? 'calm' : 'nervous';
  act(p.today.pivots.neck, perf);
  const b = clock % 4.1;
  p.today.setFace(
    f as never,
    old.read('x'),
    (b < 0.16 ? (b < 0.045 || b > 0.112 ? 2 : 3) : 0) as never,
    perf,
  );
  if (shock) p.today.pivots.neck!.rotation.z += 0.05 * Math.sin(clock * 60);
  p.today.update(clock);

  near += (($<HTMLInputElement>('far').checked ? 0 : 1) - near) * Math.min(1, dt * 6);
  const half = Math.floor(W / 2);
  const asp = half / H;
  cam.aspect = asp;
  const tall = asp < 0.8 ? 0.8 / asp : 1;
  cam.fov =
    (2 * Math.atan(Math.tan((27.5 * Math.PI) / 360) * Math.min(1.7, tall)) * 180) / Math.PI + (1 - near) * 8;
  cam.position.set(0.45 - 0.15 * (1 - near), p.cy + 0.08 + 0.2 * (1 - near), 2.15 + (1 - near) * 1.5);
  cam.lookAt(0, p.cy + 0.01 - 0.12 * (1 - near), 0);
  cam.updateProjectionMatrix();
  r.setViewport(0, 0, half, H);
  r.setScissor(0, 0, half, H);
  r.render(p.A, cam);
  r.setViewport(half, 0, W - half, H);
  r.setScissor(half + 1, 0, W - half, H);
  r.render(p.B, cam);
}

// ---- the controls -----------------------------------------------------------------------------
const label = (e: string) => {
  const s = e
    .replace(/([A-Z])/g, ' $1')
    .toLowerCase()
    .replace('sideeye', 'side eye');
  return s[0]!.toUpperCase() + s.slice(1);
};
function mark(l: Line | null) {
  $('lines')
    .querySelectorAll('button')
    .forEach((b, i) => b.setAttribute('aria-pressed', String(lines[i] === l)));
  $('moods')
    .querySelectorAll('button')
    .forEach((b) => b.setAttribute('aria-pressed', 'false'));
  if (!l) $('said').textContent = '';
}
for (const l of lines) {
  const b = document.createElement('button');
  b.textContent = l.text;
  b.onclick = () => {
    queue = [];
    void play(l);
  };
  $('lines').append(b);
}
for (const e of ['calm', ...EXPRESSIONS] as Mood[]) {
  const b = document.createElement('button');
  b.textContent = label(e);
  b.onclick = () => {
    queue = [];
    stop();
    mark(null);
    b.setAttribute('aria-pressed', 'true');
    mood = e;
    held = 0;
  };
  $('moods').append(b);
}
$('all').onclick = () => {
  queue = lines.slice(1);
  void play(lines[0]!);
};
const NAMES: Record<string, string> = {
  man: 'Suspect',
  vendor: 'Fruit seller',
  clerk: 'Clerk',
  cop: 'Officer',
  dobbins: 'Ms. Dobbins',
};
for (const id of [...new Set(lines.map((l) => l.who))]) {
  const b = document.createElement('button');
  b.textContent = NAMES[id]!;
  b.onclick = () => {
    queue = [];
    stop();
    mark(null);
    who = id;
  };
  $('who').append(b);
}
let last = 0,
  rate = 60,
  told = 0;
function loop(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000 || 0.016);
  last = now;
  rate += (1 / Math.max(dt, 0.004) - rate) * 0.04;
  if (now > told) {
    told = now + 700;
    $('fps').textContent =
      `${Math.round(rate)} pictures a second${slowest ? ` · matching a line to its sound took ${Math.max(1, Math.round(slowest))} ms` : ''}`;
    $('who')
      .querySelectorAll('button')
      .forEach((b) => b.setAttribute('aria-pressed', String(b.textContent === NAMES[who])));
  }
  frame(dt);
  requestAnimationFrame(loop);
}
if (location.hash === '#shoot') {
  // For making clips and checks: the same code, stepped by hand on the recording's own time.
  Object.assign(window, {
    async cue(i: number) {
      ctx ??= new AudioContext();
      const l = lines[i]!;
      const { buf, lips } = await load(l);
      const from = Math.max(0, l.trim[0]! - 0.03),
        len = Math.min(buf.duration - from, l.trim[1]! + 0.1);
      who = l.who;
      let t = -0.35;
      playing = { line: l, lips, src: { stop() {} } as never, began: 0, from, len, rate: 1, oldFrom: 0 };
      old.start('x', () => Math.max(0, t), buf.getChannelData(0), buf.sampleRate, from, len, 1, l.text);
      Object.assign(window, { go: (dt: number) => (frame(dt, (t += dt)), t) });
      return { from, len, phones: lips.phones, beats: lips.beats, gain: l.trim[2] };
    },
    idle: (m: Mood, w: string, dt: number) => {
      playing = null;
      queue = [];
      held = 0;
      mood = m;
      who = w;
      frame(dt);
    },
    snap: () => r.domElement.toDataURL('image/jpeg', 0.93),
    read: () => JSON.parse(JSON.stringify(get(who).last)),
    shown: () => shown,
    slowest: () => slowest,
  });
} else requestAnimationFrame(loop);
document.title = document.title.trim();
Object.assign(window, { ready: true, lipNow: () => get(who).last?.lip });
