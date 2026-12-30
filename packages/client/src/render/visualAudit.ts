/** Opt-in inspection of draw poses. Never changes the simulation or pose. */
import * as T from 'three';
import { heightAt, levelGeometry, type Level } from '@ci/shared';
import type { Frame } from '@ci/sim';
import { flockTables } from './raccoonRig';

type Body = {
  root: T.Object3D;
  pivots: Partial<Record<'kneeL' | 'kneeR' | 'neck' | 'spine' | 'hips', T.Object3D>>;
};
type View = {
  scene: T.Scene;
  camera: T.Camera;
  driver: Body;
  extras: Body[];
  civilians: Body[];
  teammates: (Body | null)[];
  level: { groundGun: T.Object3D; groundKnife: T.Object3D; groundBig: Record<string, T.Object3D> };
};
type State = { level: Level; tick: number; frames: Frame[] };
type Issue = {
  subject: string;
  kind: 'sunk' | 'floating' | 'wall' | 'invalid';
  cm: number;
  xyz: number[];
  since: number;
  samples: number;
};
type Track = { issue: Issue; id: number };
type Visit = (v: T.Vector3) => void;

function visible(o: T.Object3D) {
  for (let p: T.Object3D | null = o; p; p = p.parent) if (!p.visible) return false;
  return true;
}

// Read posed skin vertices, not the unposed bounding box. A raised toe
// or one swinging leg should not be mistaken for a floating character.
function vertices(root: T.Object3D, visit: Visit) {
  if (!visible(root)) return;
  const p = new T.Vector3();
  root.traverseVisible((o) => {
    const m = o as T.Mesh;
    if (
      !m.isMesh ||
      (m as T.InstancedMesh).isInstancedMesh ||
      m.geometry instanceof T.InstancedBufferGeometry
    )
      return;
    if (!Array.isArray(m.material) && (!m.material.visible || m.material.opacity === 0)) return;
    const g = m.geometry,
      pos = g.getAttribute('position');
    if (!pos) return;
    const { start, count } = g.drawRange;
    const end = Math.min(start + count, g.index?.count ?? pos.count);
    for (let i = start; i < end; i++) {
      m.getVertexPosition(g.index ? g.index.getX(i) : i, p);
      visit(p.applyMatrix4(m.matrixWorld));
    }
  });
}

// The raccoons share a draw call. Each active row has separate world matrices.
// Mirror the four-weight shader, omitting missing tails and scattered parts.
function raccoons(mesh: T.Mesh, inspect: (row: number, each: (visit: Visit) => void) => void) {
  const table = flockTables.get(mesh);
  if (!table) return;
  const { data, width, mood } = table;
  const g = mesh.geometry as T.InstancedBufferGeometry;
  const { iRow, position, bone, boneW, kind } = g.attributes;
  if (!iRow || !position || !bone || !boneW || !kind) return;
  const p = new T.Vector3();
  for (let n = 0; n < g.instanceCount; n++) {
    const row = iRow.getX(n),
      base = row * width * 4;
    const gone = data[base + mood * 4 + 2]!;
    if (gone >= 2) continue;
    inspect(row, (visit) => {
      for (let i = 0; i < position.count; i++) {
        if (gone === 1 && kind.getX(i) === 2) continue;
        const x = position.getX(i),
          y = position.getY(i),
          z = position.getZ(i);
        p.set(0, 0, 0);
        for (let k = 0; k < 4; k++) {
          const w = boneW.getComponent(i, k);
          if (!w) continue;
          let j = base + bone.getComponent(i, k) * 12;
          for (let axis = 0; axis < 3; axis++, j += 4)
            p.setComponent(
              axis,
              p.getComponent(axis) + w * (data[j]! * x + data[j + 1]! * y + data[j + 2]! * z + data[j + 3]!),
            );
        }
        visit(p.applyMatrix4(mesh.matrixWorld));
      }
    });
  }
}

export function createVisualAudit() {
  let active = new WeakSet<State>();
  let previous = new Map<string, Track>();
  let time = -1;
  return (views: View, w: State | null) => {
    if (!w) {
      active = new WeakSet();
      previous.clear();
      return null;
    }
    const { tick, level } = w;
    if (active.has(w) && time === tick) return null;
    if (!active.has(w) || tick < time || tick - time > 4) {
      previous.clear();
      active = new WeakSet();
    }
    active.add(w);
    time = tick;
    const next = new Map<string, Track>(),
      issues: Issue[] = [];
    const f = w.frames.at(-1);
    let inspected = 0,
      clipChecks = 0;
    const walls = levelGeometry(level).colliders.filter((b) => b.tag === 'wall');
    const point = new T.Vector3();
    const report = (subject: string, id: number, kind: Issue['kind'], distance: number, p: T.Vector3) => {
      const key = subject + '/' + kind;
      if (next.has(key)) return;
      const old = previous.get(key);
      // Give an airborne object time to land. Its clearance must settle first.
      const stable = kind !== 'floating' || Math.abs((old?.issue.cm ?? 0) - distance * 100) < 3;
      const prior = stable && old?.id === id ? old.issue : undefined;
      const issue = {
        subject,
        kind,
        cm: Math.round(100 * distance),
        xyz: p.toArray().map((n) => (Number.isFinite(n) ? +n.toFixed(3) : 0)),
        since: prior?.since ?? tick,
        samples: (prior?.samples ?? 0) + 1,
      };
      next.set(key, { issue, id });
      if (kind === 'invalid' || (issue.samples >= 3 && tick - issue.since >= 4)) issues.push(issue);
    };
    const clip = (name: string, o: T.Object3D) => {
      clipChecks++;
      const p = o.getWorldPosition(point);
      if (!Number.isFinite(p.x + p.y + p.z)) {
        report(name, o.id, 'invalid', 0, p);
        return;
      }
      for (const { center: c, half: h } of walls) {
        const depth = Math.min(
          h.x - Math.abs(p.x - c.x),
          h.y - Math.abs(p.y - c.y),
          h.z - Math.abs(p.z - c.z),
        );
        if (depth > 0.015) {
          report(name, o.id, 'wall', depth, p);
          break;
        }
      }
    };
    const contact = (
      name: string,
      id: number,
      each: (visit: Visit) => void,
      below: number,
      above: number,
    ) => {
      let min = Infinity;
      const low = new T.Vector3();
      each((p) => {
        if (!Number.isFinite(p.x + p.y + p.z)) {
          report(name, id, 'invalid', 0, p);
          return;
        }

        const d = p.y - heightAt(level, p.x, p.z);
        if (d < min) {
          min = d;
          low.copy(p);
        }
      });
      if (min === Infinity) return;
      inspected++;
      if (min < -below) report(name, id, 'sunk', -min, low);
      else if (min > above) {
        // A horizontal surface can support the subject above the terrain.
        const supported = levelGeometry(level).colliders.some(
          ({ center: c, half: h }) =>
            Math.abs(c.x - low.x) <= h.x + 0.02 &&
            Math.abs(c.z - low.z) <= h.z + 0.02 &&
            Math.abs(low.y - c.y - h.y) < 0.06,
        );
        if (!supported) report(name, id, 'floating', min, low);
      }
    };
    const person = (name: string, h: Body, skip = false) => {
      if (skip || !visible(h.root)) return;
      for (const k of ['neck', 'spine', 'hips'] as const) {
        const joint = h.pivots[k];
        if (joint && visible(joint)) clip(name + '.' + k, joint);
      }
      contact(
        name,
        h.root.id,
        (visit) => {
          for (const leg of [h.pivots.kneeL, h.pivots.kneeR]) if (leg) vertices(leg, visit);
        },
        0.075,
        0.14,
      );
    };
    const suspect = (name: string, h: Body, d?: Frame['driver']) =>
      person(name, h, !!(d?.inCar || d?.seatYaw !== undefined || d?.ragdoll || d?.lost?.length));
    clip('camera', views.camera);
    suspect('driver', views.driver, f?.driver);
    views.extras.forEach((h, i) => suspect('extra-' + i, h, f?.extras?.[i]));
    views.civilians.forEach((h, i) => person('civilian-' + i, h, !!f?.civilians?.[i]?.body));
    views.teammates.forEach((h, i) => {
      const o = i === 0 ? f?.officer : f?.others?.[i - 1];
      if (h) person('officer-' + i, h, !!(o?.seated || o?.lying || o?.perch));
    });
    const l = views.level;
    if (f?.groundGun.visible)
      for (const [name, o] of Object.entries({ pistol: l.groundGun, knife: l.groundKnife, ...l.groundBig }))
        if (visible(o)) contact(name, o.id, (visit) => vertices(o, visit), 0.045, 0.09);
    views.scene.traverseVisible((o) => {
      if (o.name === 'k9' && !f?.k9?.dog.up) contact('K9', o.id, (visit) => vertices(o, visit), 0.07, 0.16);
      if (o.name === 'raccoons')
        raccoons(o as T.Mesh, (row, each) =>
          contact('raccoon-' + o.id + '-' + row, o.id, each, 0.055, Infinity),
        );
    });
    previous = next;
    return { tick, level: level.id, inspected, clipChecks, issues };
  };
}
