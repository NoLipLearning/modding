/** What stands on the picture itself: hud/fpvMarks.ts, waypoint.ts, offFaces.ts, hitDir.ts, crosshair.ts, outline.ts. */
import { dice, old } from '../old.mjs';
import { calls, camera, near, pilot, sheet, shifts } from '../hud.mjs';

export async function ask() {
  const o = await old({
    files: {
      sim: 'sim/src/index.ts', content: 'client/src/content.ts', scale: 'client/src/hud/scale.ts', fpv: 'client/src/hud/fpvMarks.ts', way: 'client/src/hud/waypoint.ts',
      faces: 'client/src/hud/offFaces.ts', hit: 'client/src/hud/hitDir.ts', cross: 'client/src/hud/crosshair.ts', out: 'client/src/hud/outline.ts',
      fpvFacts: 'unity/bridge/front/fpvMarks.ts', wayFacts: 'unity/bridge/front/waypoint.ts', crossFacts: 'unity/bridge/front/crosshair.ts', outFacts: 'unity/bridge/front/outline.ts',
    },
  }); // prettier-ignore
  const { sim, content, scale, way, out, cross } = o;
  const d = dice(5);
  const on = sheet(o.canvas);
  const [steps, seen] = [[], []];
  // Told as it is now: the world goes on.
  const add = (how, tell, want) => (steps.push(JSON.stringify([how, ...tell])), seen.push(want));
  const between = (a, b) => a + d.next() * (b - a);

  // ---- What is under the crosshair: real calls, looked at from close by and turned at things ----
  const kinds = {};
  const look = (w) => {
    const eye = sim.eyeOf(w.officer);
    const cam = [eye.x, eye.y, eye.z, w.officer.yaw, w.officer.pitch, between(300, 700)];
    const t = out.useTarget(w);
    kinds[t?.kind] = (kinds[t?.kind] ?? 0) + 1;
    const box = t && out.screenBox(t, camera(cam));
    add('target', [o.outFacts.outlineFacts(w), cam, w.t], { t, box, all: box ? on((ctx) => out.drawOutline(ctx, box, w.t)) : null });
  }; // prettier-ignore
  const around = (w) => {
    look(w);
    const me = w.officer;
    const was = { pos: me.pos, yaw: me.yaw, pitch: me.pitch, seated: me.seated };
    const people = [...sim.allSuspects(w), ...w.civilians].map((p) => p.pos);
    const doors = (w.level.doors ?? []).map((x) => ({ ...x.hinge, y: 0 }));
    // Where somebody stands who gets in, and what they look at then.
    const cars = w.cars.flatMap((c) =>
      sim.doorsOf(c).map((p) => ({
        ...sim.carPoint(c, p),
        by: sim.carPoint(c, { x: p.x * 1.4, z: p.z + between(-0.5, 0.5) }),
      })),
    );
    const gun = { ...w.groundGun };
    for (let i = 0; i < 7; i++) {
      const at = d.pick(
        [people, doors, cars, [w.groundGun.pos]].filter((l) => l.length).flatMap((l) => [d.pick(l)]),
      );
      const [turn, far] = [between(-Math.PI, Math.PI), between(0.7, i % 2 ? 2 : 8)];
      me.pos = at.by ?? { x: at.x + Math.sin(turn) * far, y: 0, z: at.z + Math.cos(turn) * far };
      me.yaw = (at.by ? Math.atan2(at.by.x - at.x, at.by.z - at.z) : turn) + between(-0.3, 0.3);
      me.pitch = -Math.atan2(at === w.groundGun.pos ? 1.3 : 0.4, far) + between(-0.1, 0.1);
      if (at === w.groundGun.pos) w.groundGun.visible = true;
      look(w);
      w.groundGun.visible = gun.visible;
    }
    Object.assign(me, was);
    // ---- The crosshair, with whatever they hold ----
    const now = {
      weapon: me.weapon,
      longGun: me.longGun,
      vel: me.vel,
      aimBlend: me.aimBlend,
      recoil: me.recoil,
    };
    for (let i = 0; i < 6; i++) {
      if (i) {
        Object.assign(me, { weapon: i - 1, vel: { x: between(-4, 4), y: 0, z: between(-1, 1) }, aimBlend: between(-0.1, 1.1), recoil: d.next() });
        if (i === 5) me.longGun = { id: d.pick(['shotgun', 'shotgun', 'rifle']), mag: 3, spare: 5 };
      } // prettier-ignore
      const lens = d.int(5) ? { fov: between(40, 100), fx: d.next() } : undefined;
      add('cross', [o.crossFacts.crosshairFacts(w), lens ?? null], {
        gap: cross.crosshairGap(w), ring: lens ? cross.shotgunRing(w, lens) : 0, all: on((ctx) => cross.drawCrosshair(ctx, w, lens)),
      }); // prettier-ignore
    }
    Object.assign(me, now);
  };
  const CALLS = [
    'traffic-stop',
    'domestic-3b',
    'bar-fight',
    'gas-station-armed',
    'park-streaker',
    'motel-noise',
    'grill-incident',
    'cartel-shootout',
  ];
  for (const w of calls(sim, content, CALLS, { seconds: 24, every: 3, officers: 2 })) {
    around(w);
    goal(w, null);
  }

  // ---- Where to go ----
  function goal(w, shift) {
    const lost = d.pick([0, 29, 30, 60]);
    if (!w.opts.patrol && !d.int(3)) w.mission.nudge = { ...w.mission.nudge, level: d.int(4) };
    const [wp, help] = [way.waypointFor(w, shift), way.helpWaypoint(w, shift, lost)];
    const eye = sim.eyeOf(w.officer);
    const cam = [eye.x, eye.y, eye.z, w.officer.yaw + between(-1, 1), 0, 500];
    const [side, dist] = [d.pick([-1, 1]), d.pick([between(0, 200), between(900, 3000)])];
    const it = wp ?? help;
    const at = it && camera(cam)({ ...it.pos, y: 1.8 });
    const spot = way.waypointScreen(at, !d.int(3), side);
    const size = d.pick([1, 1.25, 1.5]);
    scale.setTextScale(size);
    const say = (x) => x && { ...x, pos: { ...x.pos, y: x.pos.y ?? 0 } };
    add('goal', [o.wayFacts.waypointFacts(w, shift), lost, cam, side, dist, !!(at && spot.edge), size], {
      wp: say(wp), help: say(help), lost: way.isLost(w, shift), spot, all: it ? on((ctx) => way.drawWaypoint(ctx, it, spot, side, dist)) : null,
    }); // prettier-ignore
    if (it) labels[shift && wp && !sim.pendingCall(shift) ? 'SIGHT' : it.label.split(' ')[0]] = 1;
  }
  // The runs above gave calls on their own; these are shifts, with a chase, sights and people to stop.
  const SHIFTS = [
    { seed: 3, spike: 'always', length: 900, driverMode: 'random', seconds: 78 },
    { seed: 5, sightAt: 2, seconds: 12 },
    {
      seed: 11,
      early: true,
      driverMode: 'random',
      twists: 'random',
      names: ['Unit 12', 'Unit 2'],
      seconds: 84,
    },
  ];
  for (const s of shifts(sim, content, SHIFTS, { every: 1.5 })) {
    goal(sim.shiftWorld(s), s);
    if (!s.call) continue;
    goal(s.patrol, s);
    // Patrol cars stand about on a shift's calls only.
    around(s.call);
  }
  for (const k of ['person', 'door', 'carDoor', 'gun', 'undefined']) if (!(kinds[k] > 4)) throw new Error(`not enough seen of ${k}: ${JSON.stringify(kinds)}`); // prettier-ignore
  for (const k of ['SCENE', 'HERE', 'SPIKES', 'SIGHT']) if (!labels[k]) throw new Error(`no marker said ${k}: ${Object.keys(labels)}`); // prettier-ignore
  for (let i = 0; i < 150; i++) {
    const text = Array.from({ length: 1 + d.int(8) }, () => d.pick(['Quarry', 'Road,', 'Paid', 'Leave', 'Featherstonehaugh', 'of', 'the', 'Donut', 'Emporium-and-Bail-Bonds-Annex'])).join(' '); // prettier-ignore
    add('short', [text], way.shortPlace(text));
  }

  // ---- Hits, faces ----
  for (let i = 0; i < 150; i++) {
    const me = { pos: { x: between(-20, 20), y: 0, z: between(-20, 20) }, yaw: between(-7, 7) };
    const marks = Array.from({ length: d.int(4) }, () => ({
      x: between(-20, 20),
      z: between(-20, 20),
      age: between(0, 1.7),
    }));
    add('hit', [me.pos, me.yaw, marks], {
      angles: marks.map((m) => o.hit.hitAngle(me, m)),
      all: on((ctx) => o.hit.drawHitDir(ctx, me, marks)),
    });

    const cam = [0, 1.4, 0, between(-1, 1), between(-0.3, 0.3), 500];
    const heads = Array.from({ length: d.int(5) }, () => {
      const [x, z, a, b] = [between(-3, 3), between(-6, 1), between(-3, 3), between(-1, 1)];
      const [s, c, u, v] = [Math.sin(a), Math.cos(a), Math.sin(b), Math.cos(b)];
      return {
        visible: !!d.int(6),
        x,
        z,
        head: [c, 0, -s, 0, s * u, v, c * u, 0, s * v, -u, c * v, 0, x, between(0.3, 1.6), z, 1],
      };
    });
    const bodies = heads.map((h) => ({ root: { visible: h.visible, position: { x: h.x, z: h.z } }, head: { updateWorldMatrix() {}, matrixWorld: { elements: h.head } } })); // prettier-ignore
    const boxes = o.faces.facesOnScreen([null, ...bodies], { x: cam[0], y: cam[1], z: cam[2] }, camera(cam));
    const spots = Array.from({ length: 1 + d.int(6) }, () => ({ x: between(0, 1100), y: between(0, 600) }));
    const [w, h, last] = [between(50, 600), between(20, 300), d.int(8)];
    const more = [...boxes, ...Array.from({ length: d.int(6) }, () => { const [x, y] = [between(0, 1200), between(0, 700)]; return { x0: x, y0: y, x1: x + between(10, 300), y1: y + between(10, 300) }; })]; // prettier-ignore
    add('faces', [heads, cam, spots, w, h, more, last], {
      boxes,
      spot: o.faces.clearSpot(spots, w, h, more, last),
    });
  }

  // ---- The names over the shoplifters, flown by one officer and by three ----
  const inc = content.ALL_REAL.find((x) => x.fpv);
  let [names, mates] = [0, 0];
  for (const [seed, crew] of [
    [3, 1],
    [8, 3],
  ]) {
    // prettier-ignore
    const w = sim.createWorld(content.levelById(inc.level), inc, { seed, driverMode: 'asHappened' });
    for (let i = 1; i < crew; i++) sim.addOfficer(w, i === 1 ? 'Unit 2' : undefined);
    for (let n = 0; n < 30 * 85 && w.fpv?.phase !== 'done'; n++) {
      sim.stepAll(w, w.officers.map((_, i) => (i ? { ...sim.emptyInput(w, i), ...pick(pilot(sim, w, false)), fire: false, jump: n % 90 < 40 } : pilot(sim, w, seed === 8)))); // prettier-ignore
      const f = w.frames.at(-1)?.fpv;
      if (!f || n % (f.phase === 'fly' ? 9 : 120)) continue;
      const me = d.int(crew);
      const own = sim.fpvOf(f, me);
      const cam = [own.pos.x, own.pos.y, own.pos.z, own.yaw, own.pitch, 420];
      const got = [o.fpv.fpvMarks(w, own, camera(cam)), o.fpv.fpvMates(w, f, me, camera(cam))];
      names += got[0].length;
      mates += got[1].length;
      add('fpv', [o.fpvFacts.fpvMarksFacts(w, f, me), cam], got);
    }
  }
  if (names < 100 || mates < 5) throw new Error(`only ${names} names and ${mates} mates over the lot`);
  return { text: `[${steps.join(',')}]`, check: near(seen) };
}
const labels = {};
const pick = ({ yaw, pitch, move }) => ({ yaw: yaw + 0.4, pitch, move });
