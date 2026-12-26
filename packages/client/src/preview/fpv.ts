// PREVIEW ONLY: the drone call with the real rules, flown by a script.
// /fpv.html?do=tour|buzz|net|drape&seed=3&cam=drone|side|walk (side: beside runner &on=0|1, walk: over the lot)
// drape: puts a net on runner &on= one second in and keeps the drone out of it, to watch them get out.
// window.frameAt(seconds since the call began) plays on and draws one picture.
import { Vector3 } from 'three';
import { buildCatalog } from '@ci/shared';
import { crewSpots, fpvCamera } from '../fpvCam';
import { drawPlayHud } from '../hud/hud';
import { fpvMarks } from '../hud/fpvMarks';
import { QUALITY } from '../quality';
import { createRenderer } from '../render/renderer';
import { setRenderTime } from '../render/timeOfDay';
import { callLooks, createWorld, emptyInput, step, type PlayerInput, type World } from '@ci/sim';
import { createWorldViews } from '../views';

const q = new URLSearchParams(location.search);
const files = <T>(m: Record<string, T>) => Object.values(m);
const catalog = buildCatalog(
  files(import.meta.glob('../../../../content/levels/*.json', { eager: true, import: 'default' })),
  files(import.meta.glob('../../../../content/real/*.json', { eager: true, import: 'default' })),
);
const inc = catalog.incidents.find((i) => i.id === 'real-drone-shoplifters')!;
setRenderTime('day');
const w = createWorld(catalog.levels[inc.level]!, inc, {
  seed: Number(q.get('seed') ?? 3),
  driverMode: 'asHappened',
});
const views = createWorldViews(w.level, 8);
const looks = callLooks(inc, w.seed);
views.setSpeechScene(inc.id, w.seed);
views.setExtras(looks.extras);
views.setDriverLook(looks.driver);
const screen = document.createElement('canvas');
screen.style.cssText = 'width:100vw;height:100vh;display:block';
document.body.append(screen);
const out = createRenderer(screen, QUALITY.high);
const post = { damage: 0, angVel: 0, rollShutter: 0, fx: 1, flash: 0, recon: false, fade: 0, smoke: null };
const how = q.get('do') ?? 'tour';
const on = Number(q.get('on') ?? 0);
const body = (i: number) => (i ? w.extras[0]! : w.driver);

/** A fair player: swoops at one, then the other, or hangs back and nets them. */
function pilot(w: World): PlayerInput {
  const f = w.fpv;
  if (!f || f.phase !== 'fly')
    return { ...emptyInput(w), fire: how !== 'tour' && w.t > 1.6 && w.tick % 2 === 0 };
  if (how === 'drape') {
    const p = body(on).pos;
    if (!f.caught && w.t > f.at + 1)
      f.nets.push({ pos: { ...p, y: p.y + 1.7 }, vel: { x: 0, y: -3, z: 0 }, at: w.t - 0.4 });
    // `fall=1`: always the catch that takes them down.
    const r = f.runners[on]!;
    if (q.has('fall') && r.mode === 'netrun') Object.assign(r, { mode: 'tangle', until: w.t + 10 });
    return { ...emptyInput(w), jump: f.pos.y < 7, yaw: f.yaw };
  }
  const net = how === 'net' && (f.ammo > 0 || w.t < 4);
  const i = f.runners[0].net ? 1 : f.runners[1].net ? 0 : how === 'net' ? 0 : Math.floor(w.t / 5) % 2;
  const d = body(i);
  const [dx, dz] = [d.pos.x - f.pos.x, d.pos.z - f.pos.z];
  const near = Math.hypot(dx, dz);
  const pitch = Math.atan2(d.pos.y + (net ? 0.8 : 1.75) - f.pos.y, Math.max(near, 2));
  return {
    ...emptyInput(w),
    yaw: near < 1.6 ? f.yaw : Math.atan2(-dx, -dz),
    pitch,
    move: { x: 0, z: net ? (near > 7 ? 1 : near < 4 ? -0.6 : 0) : 1 },
    jump: net && f.pos.y < 2.5,
    fire: net && near < 9 && w.tick % 40 === 0,
  };
}
const say: string[] = [];
const frameAt = (t: number): string => {
  while (w.t < t) {
    const from = w.events.length;
    step(w, pilot(w));
    for (const e of w.events.slice(from)) {
      views.officerAct(e);
      if (e.type === 'speak') say.push(`${w.t.toFixed(1)} ${e.who}${e.si ?? ''}: ${e.text}`);
    }
    views.applyFrame(w.frames.at(-1)!);
    views.applyFpv(w.frames.at(-1)!, -1);
  }
  const f = w.frames.at(-1)!;
  const cam = views.camera;
  cam.aspect = innerWidth / innerHeight;
  const flown = !!f.fpv && (q.get('cam') ?? 'drone') === 'drone';
  const o = views.officer;
  o.root.visible = true;
  o.root.position.set(f.officer.pos.x, f.officer.pos.y, f.officer.pos.z);
  o.root.rotation.y = f.officer.yaw + Math.PI;
  views.drawOfficer(o, 0, f.officer, f, false);
  if (flown) fpvCamera(cam, f.fpv!, f.t, 1, crewSpots(f));
  else {
    const p = body(on).pos;
    const [x, y, z] = (q.get('from') ?? '2.6,1.3,2.6').split(',').map(Number) as [number, number, number];
    if (q.get('cam') === 'walk') cam.position.set(x, y, z);
    else cam.position.set(p.x + x, y, p.z + z);
    cam.fov = Number(q.get('fov') ?? 55);
    cam.updateProjectionMatrix();
    const [lx, ly, lz] = (q.get('look') ?? '0,0.7,0').split(',').map(Number) as [number, number, number];
    if (q.get('cam') === 'walk') cam.lookAt(lx, ly, lz);
    else cam.lookAt(p.x + lx, ly, p.z + lz);
  }
  views.applyFpv(f, flown && f.fpv!.phase !== 'open' ? 0 : -1);
  out.render(views.scene, cam, post, 1 / 30);
  if (flown) {
    cam.updateMatrixWorld();
    const v = new Vector3();
    const project = (p: { x: number; y: number; z: number }) => {
      v.set(p.x, p.y, p.z).project(cam);
      return v.z > 1 ? null : { x: (v.x * 0.5 + 0.5) * 1280, y: (0.5 - v.y * 0.5) * 720 };
    };
    drawPlayHud(out.ctx, w, {
      fpv: {
        f: f.fpv!,
        since: f.fpv!.phase === 'fly' ? f.t - f.fpv!.at : -1,
        marks: fpvMarks(w, f.fpv!, project),
        mates: [],
      },
      captions: [],
      hits: [],
      showHelp: false,
      paused: false,
    });
  }
  return w.fpv!.runners.map((r) => `${r.mode}${r.v}`).join(' ');
};
Object.assign(window, { frameAt, world: w, say });
document.title = 'ready';
