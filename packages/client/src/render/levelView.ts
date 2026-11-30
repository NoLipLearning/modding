import * as THREE from 'three';
import { STYLE_LIGHT, toonUnique } from './style';
import type { Level, LevelEnv } from '@ci/shared';
import { loadCityModel } from './assets';
import { buildCar, type CarParams, type CarView } from './car';
import { buildInterior } from './interiorView';
import { buildWorldDetail } from './worldDetail';
import { mesh, noiseTex, std } from './materials';

export type LevelView = {
  scene: THREE.Scene;
  /** Everything this level added to the scene. */
  root: THREE.Group;
  /** Light-bar strobe, flickering TV windows. `t` is mission (or replay) time in seconds. */
  strobe(t: number): void;
  /** The suspect's car door, when the level has a sedan. */
  sedanDoor: THREE.Group | null;
  groundGun: THREE.Mesh;
  /** One hinge group per `level.doors` entry; rotation.y = rotY + swing angle. */
  doors: THREE.Group[];
  setShadowMapSize(size: number): void;
  /** The size last passed to `setShadowMapSize`. */
  shadowMapSize: number;
  /** Takes the level out of the scene (and stops pending model loads from adding to it). */
  dispose(): void;
};

/** The original night look, for levels that don't set `env`. */
const DEFAULT_ENV: LevelEnv = {
  background: 0x020307,
  fog: { color: 0x05070c, density: 0.028 },
  hemi: { sky: 0x1c2638, ground: 0x060606, intensity: 1.1 },
  moon: { color: 0x6c7fa8, intensity: 0.38, pos: { x: -30, y: 40, z: -20 } },
};

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
type Window = [number, number, number, boolean];

/**
 * Builds the visible world from the level file. Light intensities are physical units (three r155+),
 * tuned so the scene matches the prototype's look after auto-exposure.
 */
export function buildLevelView(level: Level, maxAniso: number, scene: THREE.Scene): LevelView {
  const env = level.env ?? DEFAULT_ENV;
  scene.background = new THREE.Color(env.background);
  scene.fog = new THREE.FogExp2(
    new THREE.Color(env.fog.color).getHex(),
    env.fog.density * (env.moon.intensity >= 1.5 ? 1 : STYLE_LIGHT.fogDensity),
  );
  // Everything the level adds lives under one group, so switching levels removes it in one go.
  const root = new THREE.Group();
  root.name = `level:${level.id}`;
  scene.add(root);
  let disposed = false;
  // The chunky style reads a brighter purple-blue night than the levels were authored for.
  const dayLevel = env.moon.intensity >= 1.5;
  const sky = new THREE.Color(env.hemi.sky);
  if (!dayLevel) sky.lerp(new THREE.Color(STYLE_LIGHT.hemiSky), STYLE_LIGHT.hemiSkyMix);
  root.add(
    new THREE.HemisphereLight(
      sky,
      env.hemi.ground,
      env.hemi.intensity * (dayLevel ? 1 : STYLE_LIGHT.hemiIntensity),
    ),
  );
  const moon = new THREE.DirectionalLight(env.moon.color, env.moon.intensity);
  moon.position.set(env.moon.pos.x, env.moon.pos.y, env.moon.pos.z);
  root.add(moon);
  // A strong "moon" is the sun: a daytime sky. Streetlights are off and the sun casts shadows.
  const day = env.moon.intensity >= 1.5;
  if (day) {
    moon.castShadow = true;
    const cam = moon.shadow.camera;
    cam.left = cam.bottom = -70;
    cam.right = cam.top = 70;
    cam.near = 1;
    cam.far = 260;
    moon.shadow.mapSize.set(2048, 2048);
    moon.shadow.bias = -0.0006;
    root.add(moon.target);
  }

  if ((level.ground ?? 'route') === 'route') {
    const grassMap = noiseTex(28, 36, 22, 26, 256, 0, maxAniso);
    grassMap.repeat.set(60, 60);
    mesh(
      new THREE.PlaneGeometry(320, 320),
      toonUnique({ map: grassMap, roughness: 1, color: 0x9aa08f }),
      V(0, -0.01, 30),
      root,
      false,
    ).rotation.x = -Math.PI / 2;
    const roadMap = noiseTex(44, 44, 46, 34, 512, 40, maxAniso);
    roadMap.repeat.set(2, 50);
    mesh(
      new THREE.PlaneGeometry(8.4, 260),
      toonUnique({ map: roadMap, roughness: 0.92, color: 0xb8b8b8 }),
      V(0, 0, 30),
      root,
      false,
    ).rotation.x = -Math.PI / 2;
    const gravelMap = noiseTex(58, 54, 48, 60, 256, 0, maxAniso);
    gravelMap.repeat.set(2, 80);
    const gravel = toonUnique({ map: gravelMap, roughness: 1, color: 0x9a958c });
    for (const sx of [-1, 1])
      mesh(new THREE.PlaneGeometry(2.6, 260), gravel, V(sx * 5.5, 0.002, 30), root, false).rotation.x =
        -Math.PI / 2;
    const lift = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
    const paintY = std(0xc9a12a, 0.55, 0, lift);
    const paintW = std(0xcfd2d6, 0.6, 0, lift);
    for (let z = -95; z < 160; z += 6)
      mesh(new THREE.PlaneGeometry(0.12, 3), paintY, V(0, 0.006, z), root, false).rotation.x = -Math.PI / 2;
    for (const ex of [-4.05, 4.05])
      mesh(new THREE.PlaneGeometry(0.12, 260), paintW, V(ex, 0.006, 30), root, false).rotation.x =
        -Math.PI / 2;
  } else {
    // A plain dark lot around a building, sized to the level.
    const b = level.bounds;
    const size = Math.max(200, b.maxX - b.minX + 60, b.maxZ - b.minZ + 60);
    const lot = noiseTex(40, 42, 36, 18, 256, 8, maxAniso);
    lot.repeat.set(size / 5, size / 5);
    mesh(
      new THREE.PlaneGeometry(size, size),
      toonUnique({ map: lot, roughness: 1, color: 0x8a8a82 }),
      V((level.bounds.minX + level.bounds.maxX) / 2, -0.01, (level.bounds.minZ + level.bounds.maxZ) / 2),
      root,
      false,
    ).rotation.x = -Math.PI / 2;
    buildStreets(level, root, maxAniso);
  }
  const interior = buildInterior(level, root, maxAniso);

  const flickers: THREE.MeshToonMaterial[] = [];
  const shadowLights: (THREE.SpotLight | THREE.PointLight)[] = [];
  let patrol: CarView | null = null;
  let sedan: CarView | null = null;
  const trunk = std(0x2a2017, 1);
  const leaf = std(0x1a2414, 1);
  const pole = std(0x3a3d42, 0.6, 0.5);
  const fence = std(0x3a3128, 0.95);

  for (const p of level.props) {
    const { x, y, z } = p.pos;
    const prm = (p.params ?? {}) as Record<string, unknown>;
    switch (p.kind) {
      case 'streetlight': {
        // The arm points +x unless `params.dir` is -1.
        const dir = prm.dir === -1 ? -1 : 1;
        mesh(new THREE.CylinderGeometry(0.09, 0.13, 7, 10), pole, V(x, 3.5, z), root);
        mesh(new THREE.BoxGeometry(2.4, 0.1, 0.12), pole, V(x + dir * 1.2, 6.9, z), root);
        mesh(
          new THREE.BoxGeometry(0.6, 0.14, 0.3),
          toonUnique({
            color: 0x221a10,
            emissive: 0xffa448,
            emissiveIntensity: day ? 0 : 6,
          }),
          V(x + dir * 2.3, 6.82, z),
          root,
          false,
        );
        if (day) break;
        const L = new THREE.PointLight(0xff9e45, 190, 26, 2);
        L.position.set(x + dir * 2.3, 6.5, z);
        root.add(L);
        break;
      }
      case 'house': {
        // An enterable house placed from its own level file draws its own walls.
        if (prm.inside) break;
        const w = prm.w as number;
        const d = prm.d as number;
        const g = new THREE.Group();
        g.position.set(x, y, z);
        root.add(g);
        mesh(new THREE.BoxGeometry(w, 3.4, d), std(prm.color as number, 0.9), V(0, 1.7, 0), g);
        const roof = mesh(
          new THREE.ConeGeometry((Math.hypot(w, d) / 2) * 1.02, 2.2, 4),
          std(0x2a2522, 0.9),
          V(0, 4.5, 0),
          g,
        );
        roof.rotation.y = Math.PI / 4;
        roof.scale.set(1, 1, d / w);
        for (const [wz, wy, c, flick] of prm.windows as Window[]) {
          const m = toonUnique({
            color: 0x111111,
            emissive: c,
            emissiveIntensity: flick ? 1.5 : 2.2,
          });
          mesh(new THREE.PlaneGeometry(1.1, 1.0), m, V(w / 2 + 0.01, wy, wz), g, false).rotation.y =
            Math.PI / 2;
          if (flick) flickers.push(m);
        }
        mesh(new THREE.BoxGeometry(0.06, 2.1, 1.0), std(0x3a2a20, 0.7), V(w / 2 + 0.02, 1.05, -1), g);
        break;
      }
      case 'tree': {
        const s = prm.s as number;
        mesh(new THREE.CylinderGeometry(0.12 * s, 0.18 * s, 2.2 * s, 7), trunk, V(x, 1.1 * s, z), root);
        for (let i = 0; i < 3; i++)
          mesh(
            new THREE.ConeGeometry((1.6 - i * 0.4) * s, 2.2 * s, 9),
            leaf,
            V(x, (2.4 + i * 1.1) * s, z),
            root,
          );
        break;
      }
      case 'mailbox':
        mesh(new THREE.BoxGeometry(0.25, 0.25, 0.5), std(0x222222, 0.5, 0.6), V(x, 1.05, z), root);
        mesh(new THREE.CylinderGeometry(0.04, 0.04, 1, 6), std(0x444444, 0.8), V(x, 0.5, z), root);
        break;
      case 'trashcan':
        mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.95, 14), std(0x1f3a2a, 0.6), V(x, 0.48, z), root);
        break;
      case 'fence': {
        const from = prm.from as number;
        const to = prm.to as number;
        for (let fz = from; fz < to; fz += 3)
          mesh(new THREE.BoxGeometry(0.1, 1.1, 0.1), fence, V(x, 0.55, fz), root);
        for (const fy of [0.4, 0.9])
          mesh(new THREE.BoxGeometry(0.05, 0.08, to - from), fence, V(x, fy, (from + to) / 2), root);
        break;
      }
      case 'model': {
        // City-kit glTF; loads in the background and is simply absent if the packs aren't imported.
        const name = String(prm.model);
        void loadCityModel(name, maxAniso).then((m) => {
          if (!m || disposed) return;
          m.position.set(x, y, z);
          m.rotation.y = p.rotY ?? 0;
          if (p.scale) m.scale.multiplyScalar(p.scale);
          root.add(m);
        });
        break;
      }
      case 'block': {
        // A greybox box standing on pos (canopies, pumps, signs); `glow` makes it a lit panel.
        const [w, h, d] = [prm.w, prm.h, prm.d].map((v) => Number(v) || 1) as [number, number, number];
        const m = std(Number(prm.color ?? 0x777777), 0.8);
        if (prm.glow) {
          m.emissive.set(Number(prm.glow));
          m.emissiveIntensity = 1.6;
        }
        mesh(new THREE.BoxGeometry(w, h, d), m, V(x, y + h / 2, z), root).rotation.y = p.rotY ?? 0;
        break;
      }
      case 'car': {
        const view = buildCar(p.pos, prm as unknown as CarParams, root);
        view.group.rotation.y = p.rotY ?? 0;
        if (p.id === 'patrol') patrol = view;
        if (p.id === 'sedan') sedan = view;
        break;
      }
    }
  }
  const detail = buildWorldDetail(level, root, maxAniso);
  const strobes: { light: THREE.Light; color: 'red' | 'blue'; peak: number }[] = [];
  for (const l of level.lights ?? []) {
    const light =
      l.kind === 'spot'
        ? new THREE.SpotLight(l.color, l.intensity, l.range, l.angle ?? 0.5, l.penumbra ?? 0.5, 2)
        : new THREE.PointLight(l.color, l.intensity, l.range, 2);
    light.name = l.id;
    light.position.set(l.pos.x, l.pos.y, l.pos.z);
    root.add(light);
    if (light instanceof THREE.SpotLight) {
      const tg = l.target ?? { x: l.pos.x, y: 0, z: l.pos.z };
      light.target.position.set(tg.x, tg.y, tg.z);
      root.add(light.target);
    }
    if (l.shadow && (light instanceof THREE.SpotLight || light instanceof THREE.PointLight)) {
      light.castShadow = true;
      light.shadow.bias = -0.0004;
      shadowLights.push(light);
    }
    if (l.strobe) strobes.push({ light, color: l.strobe, peak: l.peak ?? 80 });
  }

  const groundGun = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.035, 0.03), std(0x101114, 0.45, 0.6));
  groundGun.visible = false;
  groundGun.castShadow = true;
  root.add(groundGun);
  const lightMats = (patrol as CarView | null)?.lightMats ?? null;
  const doors = (level.doors ?? []).map((d) => {
    const g = new THREE.Group();
    g.position.set(d.hinge.x, 0, d.hinge.z);
    g.rotation.y = d.rotY + (d.open ? d.openAngle : 0);
    if (d.kind === 'gate') {
      for (const fy of [0.4, 0.9])
        mesh(new THREE.BoxGeometry(d.width, 0.07, 0.05), fence, V(d.width / 2, fy, 0), g);
      for (let k = 0; k <= 3; k++)
        mesh(new THREE.BoxGeometry(0.06, 1.05, 0.06), fence, V((d.width * k) / 3, 0.53, 0), g);
    } else {
      mesh(new THREE.BoxGeometry(d.width, 2.05, 0.05), std(0x4a3524, 0.7), V(d.width / 2, 1.03, 0), g);
    }
    root.add(g);
    return g;
  });

  return {
    scene,
    root,
    sedanDoor: (sedan as CarView | null)?.door ?? null,
    groundGun,
    doors,
    strobe(t) {
      const ph = (t * 1.6) % 1;
      const on = Math.sin(t * 44) > -0.2;
      const r = ph < 0.5 && on ? 1 : 0;
      const b = ph >= 0.5 && on ? 1 : 0;
      for (const st of strobes) st.light.intensity = (st.color === 'red' ? r : b) * st.peak;
      if (lightMats) {
        lightMats.red.emissiveIntensity = r * 9;
        lightMats.blue.emissiveIntensity = b * 11;
      }
      detail.update(t);
      interior.update(t);
      flickers.forEach(
        (m, i) => (m.emissiveIntensity = 1.2 + Math.sin(t * 7 + i) * 0.6 + Math.sin(t * 23) * 0.4),
      );
    },
    dispose() {
      disposed = true;
      scene.remove(root);
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        if (o instanceof THREE.SpotLight || o instanceof THREE.PointLight) o.shadow.map?.dispose();
      });
    },
    shadowMapSize: 1024,
    setShadowMapSize(size) {
      this.shadowMapSize = size;
      for (const l of shadowLights) {
        l.shadow.mapSize.set(size, size);
        l.shadow.map?.dispose();
        l.shadow.map = null;
      }
    },
  };
}

/**
 * Roads, sidewalks and gravel from the level's `surfaces`, for levels on a plain lot (the patrol
 * map). Roads get a dashed yellow centre line along their long side.
 */
function buildStreets(level: Level, root: THREE.Group, maxAniso: number): void {
  const roadMap = noiseTex(44, 44, 46, 34, 512, 40, maxAniso);
  const walkMap = noiseTex(70, 70, 68, 20, 256, 10, maxAniso);
  const gravelMap = noiseTex(58, 54, 48, 60, 256, 0, maxAniso);
  const look = {
    road: { map: roadMap, color: 0xb8b8b8, y: 0.004 },
    concrete: { map: walkMap, color: 0x8c8c88, y: 0.008 },
    gravel: { map: gravelMap, color: 0x9a958c, y: 0.006 },
  } as const;
  const paint = std(0xc9a12a, 0.55, 0, {
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  for (const s of level.surfaces ?? []) {
    if (s.kind !== 'road' && s.kind !== 'concrete' && s.kind !== 'gravel') continue;
    const a = s.area;
    const w = a.maxX - a.minX;
    const d = a.maxZ - a.minZ;
    const L = look[s.kind];
    const map = L.map.clone();
    map.repeat.set(Math.max(1, w / 4), Math.max(1, d / 4));
    map.needsUpdate = true;
    const cx = (a.minX + a.maxX) / 2;
    const cz = (a.minZ + a.maxZ) / 2;
    mesh(
      new THREE.PlaneGeometry(w, d),
      toonUnique({ map, roughness: 0.95, color: L.color }),
      V(cx, L.y, cz),
      root,
      false,
    ).rotation.x = -Math.PI / 2;
    if (s.kind !== 'road') continue;
    const alongZ = d >= w;
    const len = alongZ ? d : w;
    for (let k = 3; k < len - 3; k += 6) {
      const m = mesh(
        new THREE.PlaneGeometry(0.12, 3),
        paint,
        alongZ ? V(cx, 0.01, a.minZ + k) : V(a.minX + k, 0.01, cz),
        root,
        false,
      );
      m.rotation.x = -Math.PI / 2;
      if (!alongZ) m.rotation.z = Math.PI / 2;
    }
  }
}
