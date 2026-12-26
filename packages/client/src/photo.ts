import * as THREE from 'three';
import type { GameRenderer } from './render/renderer';
import type { WorldViews } from './views';

/**
 * Test only (`window.__ci.photo`, `?test=1`): pictures of the world as it stands from any spot, and the
 * flicker test. The camera is a copy, so the game goes on from where it was. See docs/testing.md.
 */
type P3 = { x: number; y: number; z: number };
export type View = { from: P3; at: P3; fov?: number };

/** The size the flicker test draws at. */
const ALL = new THREE.Layers();
const [FW, FH] = [960, 540];
/** Squares the flicker test counts in, pixels. */
const TILE = 12;

export type Flicker = {
  /** Tiles with a patch that flips, worst first: the share of it that did, and where it is on screen. */
  tiles: { x: number; y: number; share: number; what: string[]; at: P3 }[];
  /** The share of the whole picture that flips in patches. */
  share: number;
  /** The share that changes with no move at all: anything here and the test itself is at fault. */
  still: number;
};

export function photoTools(renderer: GameRenderer, views: WorldViews) {
  const { gl } = renderer;
  const camera = ({ from, at, fov }: View) => {
    const cam = new THREE.PerspectiveCamera(fov ?? 60, 16 / 9, 0.03, 400);
    cam.position.set(from.x, from.y, from.z);
    cam.lookAt(at.x, at.y, at.z);
    cam.updateMatrixWorld(true);
    return cam;
  };
  /** Hides the hands and the tool in them, not the lamps on them: one lamp fewer and every surface is built again. */
  const handsAway = () => {
    const hid: THREE.Object3D[] = [];
    views.camera.traverse((o) => {
      if (!(o as THREE.Mesh).isMesh || !o.layers.test(ALL)) return;
      o.layers.disableAll();
      hid.push(o);
    });
    return () => hid.forEach((o) => o.layers.enable(0));
  };
  const nameOf = (o: THREE.Object3D): string => {
    const names: string[] = [];
    for (let a: THREE.Object3D | null = o; a && names.length < 4; a = a.parent)
      if (a.name) names.push(a.name);
    const m = (o as THREE.Mesh).material as THREE.MeshToonMaterial | undefined;
    const colour = m && !Array.isArray(m) && m.color ? m.color.getHexString() : '?';
    return `${names.join('<') || o.type}#${colour}/${(o as THREE.Mesh).geometry?.type ?? ''}`;
  };
  return {
    /** The world as it is drawn, to try something out on it. */
    scene: views.scene,
    /** The first of these views with nothing in front of what it looks at, or the one that gets nearest. */
    clearView(list: View[]): View {
      const ray = new THREE.Raycaster();
      let best: [number, View] = [-1, list[0]!];
      for (const v of list) {
        const [from, at] = [v.from, v.at].map((p) => new THREE.Vector3(p.x, p.y, p.z)) as [THREE.Vector3, THREE.Vector3]; // prettier-ignore
        const far = from.distanceTo(at);
        // Looked for from the other end: inside a wall there is nothing in front of the camera.
        const way = from.clone().sub(at).normalize();
        ray.set(at.clone().addScaledVector(way, 0.9), way);
        ray.far = far - 0.6;
        // A partner's name tag (a sprite) turns to the camera, so the ray has to know where that is.
        ray.camera = camera(v);
        const hit = ray
          .intersectObjects(views.scene.children, true)
          .find((h) => (h.object as THREE.Mesh).isMesh && shown(h.object));
        if (!hit) return v;
        if (hit.distance / far > best[0]) best = [hit.distance / far, v];
      }
      return best[1];
    },
    /** Draws the world from `view` onto the game's picture, the exposure settled as it would be there. */
    async photo(view: View, settle = 4): Promise<void> {
      const cam = camera(view);
      const back = handsAway();
      const look = { damage: 0, angVel: 0, rollShutter: 0, flash: 0, recon: true, fade: 0 };
      const { exposure } = renderer;
      renderer.resetExposure();
      for (let i = 0; i < settle; i++) {
        for (let k = 0; k < (i ? 4 : 1); k++)
          if (i === 0 || k === 3) renderer.render(views.scene, cam, look, 2);
        await new Promise((r) => setTimeout(r, 30));
      }
      renderer.exposure = exposure;
      back();
    },
    /** The film tool (tools/film): on, the game runs as ever but paints nothing, to get to a late moment fast. */
    blind(on: boolean): void {
      renderer.blind = on;
    },
    /** Paints the world from `view` with the brightness going on from the last picture, as the game does. */
    shoot(view: View, dt: number): void {
      const back = handsAway();
      const look = { damage: 0, angVel: 0, rollShutter: 0, flash: 0, recon: false, fade: 0 };
      renderer.render(views.scene, camera(view), look, dt);
      back();
    },
    /** The brightness as it would be after a long look from `view` (the bodycam's own if none is given). */
    async settle(view?: View): Promise<void> {
      const cam = view ? camera(view) : views.camera;
      const look = { damage: 0, angVel: 0, rollShutter: 0, flash: 0, recon: false, fade: 0 };
      renderer.resetExposure();
      for (let i = 0; i < 6; i++) {
        // It measures every fourth picture; the reading comes back a moment later.
        renderer.render(views.scene, cam, look, 2);
        if (i % 4 === 0) await new Promise((r) => setTimeout(r, 60));
      }
    },
    /** Draws one frozen moment twice, the camera a millimetre to the side, and lists the patches that change. */
    flicker(view: View, shift = 0.001): Flicker {
      const cam = camera(view);
      const back = handsAway();
      const rt = new THREE.WebGLRenderTarget(FW, FH, { type: THREE.HalfFloatType });
      rt.depthTexture = new THREE.DepthTexture(FW, FH, THREE.UnsignedIntType);
      const take = () => {
        gl.setRenderTarget(rt);
        gl.render(views.scene, cam);
        const buf = new Uint16Array(FW * FH * 4);
        gl.readRenderTargetPixels(rt, 0, 0, FW, FH, buf);
        const out = new Float32Array(FW * FH * 3);
        for (let i = 0; i < FW * FH; i++)
          for (let c = 0; c < 3; c++) out[i * 3 + c] = THREE.DataUtils.fromHalfFloat(buf[i * 4 + c]!);
        return out;
      };
      const right = new THREE.Vector3(1, 0.6, 0).normalize().applyQuaternion(cam.quaternion);
      take(); // the first builds what is new to this target
      const a = take();
      const eyes = cam.position.clone();
      const flips = new Uint8Array(FW * FH);
      let still = 0;
      // The first without a move: what flips then is the test's own noise.
      for (const k of [0, 1, -1]) {
        cam.position.copy(eyes).addScaledVector(right, shift * k);
        cam.updateMatrixWorld(true);
        const b = take();
        for (let i = 0; i < FW * FH; i++) {
          // As the eye has it: a change against how bright it is there.
          let d = 0;
          let l = 0.02;
          for (let c = 0; c < 3; c++) {
            d += Math.abs(a[i * 3 + c]! - b[i * 3 + c]!);
            l += a[i * 3 + c]! + b[i * 3 + c]!;
          }
          if (d / l <= 0.12) continue;
          if (k) flips[i] = 1;
          else still++;
        }
      }
      gl.setRenderTarget(null);
      rt.dispose();
      const tiles: Flicker['tiles'] = [];
      const ray = new THREE.Raycaster();
      let area = 0;
      cam.position.copy(eyes);
      cam.updateMatrixWorld(true);
      for (let ty = 0; ty + TILE <= FH; ty += TILE)
        for (let tx = 0; tx + TILE <= FW; tx += TILE) {
          let n = 0;
          for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) n += flips[(ty + y) * FW + tx + x]!;
          const share = n / (TILE * TILE);
          // An edge that crosses a tile flips one line of it; a patch flips far more.
          if (share < 0.2) continue;
          area += n;
          tiles.push({ x: tx + TILE / 2, y: FH - ty - TILE / 2, share, what: [], at: { x: 0, y: 0, z: 0 } });
        }
      tiles.sort((p, q) => q.share - p.share);
      for (const t of tiles.slice(0, 12)) {
        ray.setFromCamera(new THREE.Vector2((t.x / FW) * 2 - 1, 1 - (t.y / FH) * 2), cam);
        const hits = ray
          .intersectObjects(views.scene.children, true)
          .filter((h) => (h.object as THREE.Mesh).isMesh && shown(h.object));
        const first = hits[0];
        if (!first) continue;
        t.at = { x: first.point.x, y: first.point.y, z: first.point.z };
        t.what = hits
          .filter((h) => h.distance < first.distance + 0.05)
          .slice(0, 4)
          .map((h) => `${nameOf(h.object)}@${h.distance.toFixed(4)}`);
      }
      back();
      return { tiles, share: area / (FW * FH), still: still / (FW * FH) };
    },
  };
}

const shown = (o: THREE.Object3D): boolean => {
  for (let a: THREE.Object3D | null = o; a; a = a.parent) if (!a.visible) return false;
  return true;
};
