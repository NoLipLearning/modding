/** The bridge as Unity runs it, for still.mjs: what of a place it leaves to C#, and what that looks like. */
import '../../../packages/unity/bridge/video';
import { bodies } from '../../../packages/unity/bridge/limp';
import { views } from '../../../packages/unity/bridge/play';
import * as stage from '../../../packages/unity/bridge/stage';
import { missing, told } from '../../../packages/unity/bridge/town';
import type * as THREE from 'three';

const v = (n: number) => Math.round(n * 100) / 100;
/** One line for every mesh that is drawn from here: where its first and last corner are, how many it has, its paint. */
export function lines(top: THREE.Object3D, to: string[]): void {
  top.traverseVisible((o) => {
    const m = o as THREE.InstancedMesh;
    if (!m.isMesh || !(m.material as { color?: unknown }).color && !Array.isArray(m.material)) return;
    const at = m.geometry.attributes.position!;
    const p = top.position.clone();
    const where = [0, at.count - 1].flatMap((i) => p.set(at.getX(i), at.getY(i), at.getZ(i)).applyMatrix4(m.matrixWorld).toArray().map(v)); // prettier-ignore
    const paints = (Array.isArray(m.material) ? m.material : [m.material]) as THREE.MeshToonMaterial[];
    const paint = paints.map((q) => [...q.color.toArray(), ...(q.emissive?.toArray().map((x) => x * q.emissiveIntensity) ?? []), q.opacity].map(v).join('/')); // prettier-ignore
    to.push(JSON.stringify([at.count, m.isInstancedMesh ? m.count : 1, m.castShadow ? 1 : 0, m.renderOrder, paint.join(' '), ...where]));
  });
}
(globalThis as Record<string, unknown>).still = {
  told: () => told() + missing(),
  /** Tables can be knocked about, as in Unity (with `hosts.limp`). No call is shown to it, so nothing ever moves. */
  knock: () => bodies(() => null),
  /** Milliseconds for handing one picture over. */
  hand(clock: () => number): number {
    const from = clock();
    stage.handOver(views!, views!.camera.fov);
    return clock() - from;
  },
  /** Takes some houses and trees away, as a replay's camera does, or puts them back. */
  clear(on: boolean): void {
    let i = 0;
    views!.level.root.traverse((o) => void ((o as THREE.Mesh).isMesh && !(o.parent as THREE.LOD).isLOD && i++ % 7 === 0 && (o.visible = !on || !o.visible))); // prettier-ignore
  },
  eye: () => views!.camera.matrixWorld.elements.slice(12, 15),
  /** What C# is trusted with in this picture. */
  held(): string[] {
    const all: string[] = [];
    // Which version of a tree or a room shows depends a little on where the officer came from: here as if from close by.
    views!.level.root.traverse((o) => { const l = o as THREE.LOD; if (l.isLOD) { for (const v of l.levels) v.object.visible = true; l.update(views!.camera); } }); // prettier-ignore
    const look = (o: THREE.Object3D) => {
      if (!o.visible) return;
      if ((o as { _held?: true })._held) lines(o, all);
      else for (const c of o.children) look(c);
    };
    look(views!.level.root);
    return all;
  },
};
