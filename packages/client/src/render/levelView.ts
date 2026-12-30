import { nativeDoor } from './doorOff';
import { cellDoor } from './jailKit';
import { parkedKey, type Frame } from '@ci/sim';
import { fir } from './raccoonPlace';
import { createSpareLamps, type SpareLamps } from './spareLamps';
import { buildSet, type SetView } from './setKit';
import * as THREE from 'three';
import { dryGround, groundY, hillGeometry, knollGeometry, setTerrain } from './terrain';
import { setWalls } from './offWalls';
import { buildSky, DAY_SKY, DUSK_SKY, skyFor } from './sky';
import { lampLevel, litLevel, renderTime } from './timeOfDay';
import { dimLit, flatShadows } from './dayLook';
import { buildMarket } from './marketKit';
import { buildGround } from './groundKit';
import { buildEdges, type EdgeView } from './edgeKit';
import { buildShops, type ShopView } from './shopKit';
import { buildPark, type ParkView } from './parkKit';
import { startSoundZones } from '../audio/soundZones';
import { signFaces, signTexture, stripeTexture } from './signKit';
import { STYLE_LIGHT, toonUnique, type NightLook } from './style';
import { TOWN_ENVS, type BigGun, type Level, type LevelEnv } from '@ci/shared';
import { loadCityModel, loadStreetProp } from './assets';
import { glueProps, roomUpClose, ROOMS, upClose } from './streetProps';
import { buildCar, type CarParams, type CarView } from './car';
import { buildInterior } from './interiorView';
import { buildWorldDetail } from './worldDetail';
import { GROUND_ORDER, mesh, noiseTex, std } from './materials';
import { Batch, BUILT_UP } from './batch';
import { buildItem } from './itemModels';
import { lyingLongGun } from './worldLongGuns';
import { Scatter, addBin, addMailbox, addTree, dressKnolls } from './streetKit';
import { lineRun, setWorldAniso, slabTex } from './worldTex';

export type LevelView = {
  scene: THREE.Scene;
  /** Everything this level added to the scene. */
  root: THREE.Group;
  /** Light-bar strobe, flickering TV windows. `t` is mission (or replay) time in seconds. */
  strobe(t: number): void;
  /** The church sign, by how far the shift is (0 to 1); `undefined` outside a shift. */
  shiftAt(k: number | undefined): void;
  /** The suspect's car door, when the level has a sedan. */
  sedanDoor: THREE.Group | null;
  /** Puts that car where it has driven to, with its window as far up as it is (a call where it can leave). */
  placeStopCar(c: { pos: THREE.Vector3Like; yaw: number; window?: number; glass?: number }): void;
  /** Takes out the windows shot out of the parked cars (`Frame.glass`). */
  breakGlass(broken: Frame['glass']): void;
  /** A dropped pistol and a dropped knife (the sim drops `y = 0.02`); `views` shows whichever fell. */
  groundGun: THREE.Group;
  /** The same for each long gun a suspect can drop. */
  groundBig: Record<BigGun, THREE.Group>;
  groundKnife: THREE.Group;
  /** One hinge group per `level.doors` entry; rotation.y = rotY + swing angle. */
  doors: THREE.Group[];
  /** Moves the call's own pieces (see `setKit.ts`): what acts have changed, and the time. */
  applyPieces(state: Frame['pieces'], t: number): void;
  /** Dark lamps kept for the calls on this map; null for a call's own additions. */
  lamps: SpareLamps | null;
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

/**
 * The grass under everything, drawn a touch further off than it is: it lies only a centimetre below the
 * road, and on squares this big the depth is not worked out finely enough to keep that apart, so the road
 * came out green in blocks.
 */
const UNDER = { polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 4 } as const;

/** Lays a sheet of the level's own ground flat; it is drawn before the layers on it and everything else. */
const lay = (sheet: THREE.Mesh): void => {
  sheet.rotation.x = -Math.PI / 2;
  sheet.renderOrder = GROUND_ORDER;
};

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/**
 * Builds the visible world from the level file. Light intensities are physical units (three r155+),
 * tuned so the scene matches the prototype's look after auto-exposure.
 */
export function buildLevelView(
  level: Level,
  maxAniso: number,
  scene: THREE.Scene,
  look?: NightLook | null,
  /**
   * Build only these additions (a call site's cars and lamps) as a child of an already-built
   * level's `parent`, leaving the sky, ground, buildings and rooms alone.
   */
  only?: {
    props: Level['props'];
    lights: NonNullable<Level['lights']>;
    parent: THREE.Group;
    lamps?: SpareLamps | null;
  },
): LevelView {
  setWorldAniso(maxAniso);
  setTerrain(level);
  setWalls(level);
  // A shift set at day or dusk swaps in the town's daytime sky and light; otherwise the level's own
  // (night for the town, the story calls' own skies, where a strong "moon" is the sun).
  const time = renderTime();
  const env = time && time !== 'night' ? TOWN_ENVS[time] : (level.env ?? DEFAULT_ENV);
  const sunUp = time ? time !== 'night' : env.moon.intensity >= 1.5;
  // Streetlights, signs and windows: off by day, on at dusk and night.
  const day = time ? time === 'day' : env.moon.intensity >= 1.5;
  // A shift modifier can change the night's colours (never a daytime sky's).
  const tint = sunUp ? null : (look ?? null);
  if (!only) scene.background = new THREE.Color(tint ? tint.background : env.background);
  const fogColor = new THREE.Color(env.fog.color);
  if (tint) fogColor.lerp(new THREE.Color(tint.fog), tint.fogMix);
  // A night level (or a shift's day or dusk) gets the sky dome, and its haze is the sky's horizon colour.
  const skyColors = time === 'day' ? DAY_SKY : time === 'dusk' ? DUSK_SKY : sunUp ? null : skyFor(tint);
  const nightSky = skyColors && !only ? buildSky(skyColors, env.moon.pos) : null;
  if (nightSky) {
    fogColor.copy(nightSky.fog);
    scene.background = nightSky.fog.clone();
  }
  if (!only)
    scene.fog = new THREE.FogExp2(
      fogColor.getHex(),
      env.fog.density * (sunUp ? 1 : STYLE_LIGHT.fogDensity) * (tint?.fogGain ?? 1),
    );
  // Everything the level adds lives under one group, so switching levels removes it in one go.
  const root = new THREE.Group();
  root.name = `level:${level.id}`;
  (only?.parent ?? scene).add(root);
  if (nightSky) root.add(nightSky.mesh);
  let disposed = false;
  // The chunky style reads a brighter purple-blue night than the levels were authored for.
  const sky = new THREE.Color(env.hemi.sky);
  if (!sunUp) sky.lerp(new THREE.Color(STYLE_LIGHT.hemiSky), STYLE_LIGHT.hemiSkyMix);
  if (tint) sky.lerp(new THREE.Color(tint.sky), tint.skyMix);
  if (!only)
    root.add(
      new THREE.HemisphereLight(
        sky,
        env.hemi.ground,
        env.hemi.intensity * (sunUp ? 1 : STYLE_LIGHT.hemiIntensity) * (tint?.hemiGain ?? 1),
      ),
    );
  const moon = new THREE.DirectionalLight(
    tint ? new THREE.Color(tint.moon) : env.moon.color,
    env.moon.intensity * (tint?.moonGain ?? 1),
  );
  moon.position.set(env.moon.pos.x, env.moon.pos.y, env.moon.pos.z);
  if (!only) root.add(moon);
  // The sun casts shadows (long ones at dusk).
  const sunDir = new THREE.Vector3(env.moon.pos.x, env.moon.pos.y, env.moon.pos.z).normalize();
  if (sunUp && !only) {
    moon.castShadow = true;
    const cam = moon.shadow.camera;
    // A shift's sun follows the camera with a tighter box; a story call's covers its whole scene.
    const reach = time ? 50 : 70;
    cam.left = cam.bottom = -reach;
    cam.right = cam.top = reach;
    cam.near = 1;
    cam.far = 260;
    moon.shadow.mapSize.set(2048, 2048);
    // Less than this brings the shadow a little nearer to the feet, and dotted stripes on every sunlit wall.
    moon.shadow.bias = -0.0006;
    // (Walls the sun only grazes, like the side of an ambulance, still got ragged light patches without this.)
    moon.shadow.normalBias = 0.06;
    root.add(moon.target);
  }

  let edges: EdgeView | null = null;
  let shops: ShopView | null = null;
  let park: ParkView | null = null;
  // One batch for every set-piece kit, so pieces that share a material draw in one call.
  const props = new Batch();
  // Ambient sound zones (patrol map only): the nearest few play, by day or by night.
  const sounds = level.sounds?.length && !only ? startSoundZones(level, () => litLevel() < 0.5) : null;
  let lastT = 0;
  if (only) {
    // Additions only: the ground, streets and buildings are the parent level's.
  } else if ((level.ground ?? 'route') === 'route') {
    const grassMap = noiseTex(28, 36, 22, 26, 256, 0, maxAniso);
    grassMap.repeat.set(60, 60);
    lay(
      mesh(
        new THREE.PlaneGeometry(320, 320),
        toonUnique({ map: grassMap, roughness: 1, color: 0x9aa08f, ...UNDER }),
        V(0, -0.01, 30),
        root,
        false,
      ),
    );
    const roadMap = noiseTex(44, 44, 46, 34, 512, 40, maxAniso);
    roadMap.repeat.set(2, 50);
    lay(
      mesh(
        new THREE.PlaneGeometry(8.4, 260),
        toonUnique({ map: roadMap, roughness: 0.92, color: 0xb8b8b8 }),
        V(0, 0, 30),
        root,
        false,
      ),
    );
    const gravelMap = noiseTex(58, 54, 48, 60, 256, 0, maxAniso);
    gravelMap.repeat.set(2, 80);
    const gravel = toonUnique({ map: gravelMap, roughness: 1, color: 0x9a958c });
    for (const sx of [-1, 1])
      lay(mesh(new THREE.PlaneGeometry(2.6, 260), gravel, V(sx * 5.5, 0.002, 30), root, false));
    // Painted lines are textured strips: mip-mapping fades them with distance instead of aliasing.
    const line = (dash: boolean, hex: number, x: number, z0: number, z1: number) => {
      const len = z1 - z0;
      const m = mesh(
        new THREE.PlaneGeometry(0.5, len),
        toonUnique({
          map: lineRun(dash, len),
          color: hex,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        }),
        V(x, 0.006, (z0 + z1) / 2),
        root,
        false,
      );
      m.rotation.x = -Math.PI / 2;
    };
    line(true, 0xc9a12a, 0, -95, 160);
    for (const ex of [-4.05, 4.05]) line(false, 0xcfd2d6, ex, -100, 160);
  } else {
    // A plain dark lot around a building, sized to the level.
    const b = level.bounds;
    const size = Math.max(200, b.maxX - b.minX + 60, b.maxZ - b.minZ + 60);
    const lot = noiseTex(40, 42, 36, 18, 256, 8, maxAniso);
    lot.repeat.set(size / 5, size / 5);
    // Hill country is all leaf litter lying on this: lower and in smaller squares there, or it shows
    // through the leaves in big dark patches.
    const under = level.terrain ? { y: -0.05, n: 40 } : { y: -0.01 - (level.roof?.drop ?? 0), n: 1 };
    lay(
      mesh(
        dryGround(level, size, under.n),
        toonUnique({ map: lot, roughness: 1, color: 0x6f9a68, ...UNDER }),
        V((level.bounds.minX + level.bounds.maxX) / 2, under.y, (level.bounds.minZ + level.bounds.maxZ) / 2),
        root,
        false,
      ),
    );
    const hill = hillGeometry(level);
    if (hill) {
      const land = mesh(
        hill,
        toonUnique({ color: 0xffffff, raw: true, vertexColors: true }),
        V(0, 0, 0),
        root,
        false,
      );
      land.receiveShadow = true;
    }
    const centre = { x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2 };
    if (level.hills?.length) {
      const grass = toonUnique({ map: lot, roughness: 1, color: 0x6f9a68, vertexColors: true });
      // A mesh for each quarter of town, so the hills behind you are not drawn.
      for (const east of [false, true])
        for (const south of [false, true]) {
          const part = level.hills.filter((h) => h.x > centre.x === east && h.z > centre.z === south);
          const knolls = knollGeometry(level, { ...centre, size }, part);
          if (knolls) mesh(knolls, grass, V(0, 0, 0), root, false);
        }
      dressKnolls(level, props);
    }
    buildStreets(level, root, maxAniso);
    edges = buildEdges(level, root, props);
    shops = buildShops(level, root, props);
    buildMarket(level, props);
    park = buildPark(level, root, props);
  }
  const interior = only ? null : buildInterior(level, root, maxAniso);

  const flickers: THREE.MeshToonMaterial[] = [];
  /** Streetlamps on their way out: they stutter and drop out now and then. */
  const failing: { light: THREE.PointLight; head: THREE.MeshToonMaterial; peak: number; seed: number }[] = [];
  const shadowLights: (THREE.SpotLight | THREE.PointLight)[] = [];
  let patrol: CarView | null = null;
  let sedan: CarView | null = null;
  const parked = new Map<string, CarView>();
  /** Whether the stopped car is one of the moving ones here: its windows then come with its place. */
  let driven = false;
  const pieces: { id: string; view: SetView; hidden: boolean }[] = [];
  /** Things lying in the stopped car. */
  const riders: THREE.Group[] = [];
  /** The call has a barrier that moves: the town's own is hidden near it. */
  let movingArm = false;
  /** Street props on their way: glued together once the last one is here. */
  const loose: Promise<THREE.Group | null>[] = [];
  const scatter = new Scatter();
  const hash2 = (a: number, b: number) => {
    const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return v - Math.floor(v);
  };
  const pole = std(0x3a3d42, 0.6, 0.5);
  const fence = std(0x3a3128, 0.95);

  const fakePool = new THREE.MeshBasicMaterial({
    color: 0xffa860,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  for (const p of only?.props ?? level.props) {
    const { x, y, z } = p.pos;
    const prm = (p.params ?? {}) as Record<string, unknown>;
    switch (p.kind) {
      case 'streetlight': {
        // The arm points +x unless `params.dir` is -1.
        // `color` tints the lamp by district, `flicker` makes it stutter, `dead` leaves it dark.
        const dir = prm.dir === -1 ? -1 : 1;
        const tint = typeof prm.color === 'number' ? prm.color : 0xffd6a0;
        props.add(pole, new THREE.CylinderGeometry(0.09, 0.13, 7, 10), x, 3.5, z);
        props.box(pole, 2.4, 0.1, 0.12, x + dir * 1.2, 6.9, z);
        const head = toonUnique({
          color: 0x221a10,
          emissive: tint,
          emissiveIntensity: day || prm.dead ? 0 : 3.2,
        });
        mesh(new THREE.BoxGeometry(0.6, 0.14, 0.3), head, V(x + dir * 2.3, 6.82, z), root, false);
        if (day || prm.dead) break;
        if (prm.fake) {
          // A back-street lamp: no real light (they cost), just a warm pool on the ground.
          const pool = new THREE.Mesh(new THREE.CircleGeometry(5, 20), fakePool);
          pool.rotation.x = -Math.PI / 2;
          pool.position.set(x + dir * 2.3, 0.04, z);
          pool.renderOrder = 2;
          root.add(pool);
          break;
        }
        const L = new THREE.PointLight(typeof prm.color === 'number' ? prm.color : 0xffa860, 320, 30, 2);
        L.position.set(x + dir * 2.3, 6.5, z);
        root.add(L);
        if (prm.flicker) failing.push({ light: L, head, peak: 320, seed: hash2(x, z) * 10 });
        break;
      }
      case 'house':
        // Houses are built (walls, roof, windows, porch) by the world-detail pass.
        break;
      case 'tree':
        // `h` makes it a tall fir that many metres high; without it, a yard tree of size `s`.
        if (typeof prm.h === 'number') fir(props, x, z, prm.h, hash2(x, z) * 100, !!prm.low);
        else addTree(props, x, z, prm.s as number, hash2(x, z), groundY(x, z));
        break;
      case 'mailbox':
        addMailbox(props, { x, y: 0, z, ry: x < 0 ? Math.PI / 2 : -Math.PI / 2 }, 0x2a3a5a);
        break;
      case 'trashcan':
        addBin(props, { x, y: 0, z, ry: x < 0 ? Math.PI / 2 : -Math.PI / 2 }, 0x1f4a32);
        break;
      case 'fence':
        scatter.fence(
          { x, y: 0, z: 0, ry: 0 },
          prm.from as number,
          prm.to as number,
          hash2(x, 3) < 0.5 ? 0xe8e4d8 : 0xb8c8d8,
          props,
        );
        break;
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
      case 'prop': {
        // One of our Blender street props (bench, bus stop, traffic light...): `params.model` names it.
        const name = String(prm.model);
        // These come apart when they are hit: `messView.ts` draws them.
        if (name === 'hydrant' || name === 'fruit_stand') break;
        loose.push(
          loadStreetProp(name, maxAniso).then((m) => {
            if (!m) return null;
            m.position.set(x, y, z);
            m.rotation.y = p.rotY ?? 0;
            if (p.scale) m.scale.multiplyScalar(p.scale);
            return m;
          }),
        );
        break;
      }
      case 'block': {
        // A greybox box standing on pos (canopies, pumps, signs); `glow` makes it a lit panel.
        const [w, h, d] = [prm.w, prm.h, prm.d].map((v) => Number(v) || 1) as [number, number, number];
        // A lit panel has its own material: `std` shares one per colour, so lighting that up lit the back
        // and edges of every other sign in town (the storage yard's was a blank white board).
        const color = Number(prm.color ?? 0x777777);
        const m = prm.glow
          ? toonUnique({ color, emissive: Number(prm.glow), emissiveIntensity: 1.6 })
          : std(color, 0.8);
        let mats: THREE.Material | THREE.Material[] = m;
        if (typeof prm.text === 'string') {
          // A lit sign: the lettering on its two big faces, unlit so it reads at night.
          const across = Math.max(w, d);
          const tex = signTexture(prm.text, Number(prm.glow ?? 0xffd060), across / h);
          mats = signFaces(w, h, d, new THREE.MeshBasicMaterial({ map: tex, fog: true }), std(0x1a1b22, 0.8));
        } else if (Array.isArray(prm.stripes)) {
          // Awning canvas: stripes across the width, on every face.
          const [a, b] = prm.stripes.map(Number) as [number, number];
          const tex = stripeTexture(a, b, Math.max(4, Math.round(Math.max(w, d) / 0.6)));
          mats = toonUnique({ map: tex, color: 0xffffff, raw: true });
        }
        const blk = mesh(new THREE.BoxGeometry(w, h, d), mats as THREE.Material, V(x, y + h / 2, z), root);
        blk.rotation.set(Number(prm.tiltX ?? 0), p.rotY ?? 0, Number(prm.tilt ?? 0));
        break;
      }
      case 'set': {
        const piece = buildSet(String(prm.model), prm);
        if (!piece) break;
        piece.group.position.set(x, y, z);
        piece.group.rotation.y = p.rotY ?? 0;
        root.add(piece.group);
        piece.group.scale.setScalar(Number(prm.scale ?? 1));
        piece.group.visible = !prm.gone;
        if (p.id) pieces.push({ id: p.id, view: piece, hidden: !!prm.gone });
        if (ROOMS.has(String(prm.model))) root.add(roomUpClose(piece.group));
        if (prm.rides) riders.push(piece.group);
        if (prm.model === 'crossingArm') movingArm = true;
        break;
      }
      case 'car': {
        const view = buildCar(p.pos, prm as unknown as CarParams, root);
        view.group.rotation.y = p.rotY ?? 0;
        parked.set(parkedKey(p.pos), view);
        if (p.id === 'patrol') patrol = view;
        if (p.id === 'sedan') sedan = view;
        break;
      }
    }
  }
  scatter.flush(root);
  if (loose.length)
    void Promise.all(loose).then((all) => {
      if (!disposed)
        glueProps(
          all.filter((m) => m !== null),
          root,
        );
    });
  const detail = only ? null : buildWorldDetail(level, root, maxAniso, props);
  props.flush(root, true, level.interior ? BUILT_UP : undefined);
  let armHidden = false;
  const townArms = (shown: boolean) => {
    armHidden = !shown;
    scene.traverse((o) => {
      if (o.name === 'laneArm' && Math.abs(o.position.z + 82) < 6) o.visible = shown;
    });
  };
  const strobes: { light: THREE.Light; color: 'red' | 'blue'; peak: number }[] = [];
  const litNow = litLevel();
  const lamps = only ? null : createSpareLamps(level, root);
  const borrowed: (THREE.SpotLight | THREE.PointLight)[] = [];
  const blinkers: { light: THREE.Light; peak: number }[] = [];
  for (const l of only?.lights ?? level.lights ?? []) {
    if (l.nightOnly && litNow === 0) continue;
    const spare = only?.lamps?.take(l);
    if (spare) borrowed.push(spare);
    const light =
      spare ??
      (l.kind === 'spot'
        ? new THREE.SpotLight(l.color, l.intensity, l.range, l.angle ?? 0.5, l.penumbra ?? 0.5, 2)
        : new THREE.PointLight(l.color, l.intensity, l.range, 2));
    light.name = l.id;
    light.position.set(l.pos.x, l.pos.y, l.pos.z);
    if (!spare) root.add(light);
    if (light instanceof THREE.SpotLight) {
      const tg = l.target ?? { x: l.pos.x, y: 0, z: l.pos.z };
      light.target.position.set(tg.x, tg.y, tg.z);
      if (!spare) root.add(light.target);
    }
    if (l.shadow && (light instanceof THREE.SpotLight || light instanceof THREE.PointLight)) {
      light.castShadow = true;
      light.shadow.bias = -0.0004;
      shadowLights.push(light);
    }
    if (l.nightOnly) light.intensity *= litNow;
    // The patrol car's own lamp: at full strength in sunlight it burns a face out to plain white.
    if (l.id.endsWith('takedown')) light.intensity *= lampLevel();
    if (l.strobe) strobes.push({ light, color: l.strobe, peak: l.peak ?? 80 });
    if (l.blink) blinkers.push({ light, peak: light.intensity });
  }

  // A point light's shadow re-renders the whole scene six times, and the map-wide merged meshes
  // reach into every face: two indoor lamps cost more than the rest of the frame. Their shadows are
  // mostly walls and furniture, so they redraw a few times a second near the lamp (people's shadows
  // still move) and not at all once the camera is well away. The last map is kept either way, so no
  // shader changes and no hitch.
  const prevBefore = scene.onBeforeRender;
  const camPos = new THREE.Vector3();
  const lightPos = new THREE.Vector3();
  const lastDrawn = new Map<THREE.Light, number>();
  scene.onBeforeRender = function (renderer, sc, camera, ...rest) {
    prevBefore.call(this, renderer, sc, camera, ...rest);
    camera.getWorldPosition(camPos);
    // The sun's shadow covers the 50 m around the camera, moving in whole shadow-map texels so the
    // edges don't crawl as you walk.
    if (sunUp && time && !only) {
      const step = 100 / moon.shadow.mapSize.x;
      const cx = Math.round(camPos.x / step) * step;
      const cz = Math.round(camPos.z / step) * step;
      moon.target.position.set(cx, 0, cz);
      moon.position.set(cx + sunDir.x * 120, sunDir.y * 120, cz + sunDir.z * 120);
      moon.target.updateMatrixWorld();
    }
    const now = performance.now();
    for (const l of shadowLights) {
      if (!(l instanceof THREE.PointLight)) continue;
      l.shadow.autoUpdate = false;
      const dist = camPos.distanceTo(l.getWorldPosition(lightPos));
      const last = lastDrawn.get(l);
      if (shadowDue(dist, l.distance, last === undefined ? null : now - last)) {
        l.shadow.needsUpdate = true;
        lastDrawn.set(l, now);
      }
    }
  };

  const dropped = (kind: 'pistol' | 'knife' | BigGun) => {
    const g = new THREE.Group();
    const long = kind !== 'pistol' && kind !== 'knife';
    const m = long ? lyingLongGun(kind, `dropped:${kind}`) : buildItem(kind);
    // As big as it was in his hands.
    if (long) m.scale.setScalar(1.7);
    m.position.y = -0.02;
    g.add(m);
    g.visible = false;
    root.add(g);
    return g;
  };
  const groundGun = dropped('pistol');
  const groundKnife = dropped('knife');
  const groundBig = { shotgun: dropped('shotgun'), rifle: dropped('rifle'), lmg: dropped('lmg') };
  const lightMats = (patrol as CarView | null)?.lightMats ?? null;
  const lit = litLevel();
  dimLit(root, lit, new Set<THREE.Material>(lightMats ? [lightMats.red, lightMats.blue] : []));
  // No shadow map (Low): flat shapes on the ground away from the sun instead.
  const flat = sunUp && !only ? flatShadows(level, env.moon.pos) : null;
  if (flat) {
    flat.visible = false;
    root.add(flat);
  }
  const doors = (only ? [] : (level.doors ?? [])).map((d) => {
    const g = new THREE.Group();
    const angle = d.open ? d.openAngle : 0;
    if (!nativeDoor(g, d, angle, undefined, true)) {
      g.position.set(d.hinge.x, 0, d.hinge.z);
      g.rotation.y = d.rotY + angle;
    }
    if (d.bars) g.add(upClose(cellDoor(d.width)));
    else if (d.kind === 'gate') {
      for (const fy of [0.4, 0.9])
        mesh(new THREE.BoxGeometry(d.width, 0.07, 0.05), fence, V(d.width / 2, fy, 0), g);
      for (let k = 0; k <= 3; k++)
        mesh(new THREE.BoxGeometry(0.06, 1.05, 0.06), fence, V((d.width * k) / 3, 0.53, 0), g);
    } else {
      mesh(
        new THREE.BoxGeometry(d.width, 2.05, 0.05),
        std(d.color ?? 0x4a3524, 0.7),
        V(d.width / 2, 1.03, 0),
        g,
      );
      // The wedge an officer kicks under one that won't stay open: out of sight until then.
      const wedge = mesh(
        new THREE.BoxGeometry(0.09, 0.06, 0.34),
        std(0xf08a24, 0.8),
        V(d.width - 0.16, 0.035, 0),
        g,
      );
      wedge.name = 'wedge';
      wedge.visible = false;
    }
    root.add(g);
    return g;
  });

  return {
    scene,
    root,
    lamps,
    sedanDoor: (sedan as CarView | null)?.door ?? null,
    placeStopCar(c) {
      const car = sedan as CarView | null;
      driven = true;
      car?.group.position.set(c.pos.x, c.pos.y, c.pos.z);
      if (car) car.group.rotation.y = c.yaw;
      car?.setWindow?.(c.window ?? 0);
      car?.setGlass?.(c.glass ?? 0);
      for (const r of riders) {
        r.position.set(c.pos.x, c.pos.y, c.pos.z);
        r.rotation.y = c.yaw;
      }
    },
    breakGlass(broken) {
      for (const [at, view] of parked) if (view !== sedan || !driven) view.setGlass?.(broken?.[at] ?? 0);
    },
    groundGun,
    groundBig,
    groundKnife,
    doors,
    applyPieces(state, t) {
      if (movingArm && !armHidden) townArms(false);
      for (const p of pieces) {
        const s = state?.[p.id];
        p.view.group.visible = s ? s.set !== 'gone' : !p.hidden;
        p.view.update?.(s?.set, s ? t - s.t : t, t);
      }
    },
    shiftAt: (k) => park?.shiftAt(k),
    strobe(t) {
      const ph = (t * 1.6) % 1;
      const on = Math.sin(t * 44) > -0.2;
      const r = ph < 0.5 && on ? 1 : 0;
      const b = ph >= 0.5 && on ? 1 : 0;
      for (const st of strobes) st.light.intensity = (st.color === 'red' ? r : b) * st.peak;
      for (const bl of blinkers) bl.light.intensity = t % 1.6 < 0.8 ? bl.peak : 0;
      if (lightMats) {
        lightMats.red.emissiveIntensity = r * 9;
        lightMats.blue.emissiveIntensity = b * 11;
      }
      detail?.update(t);
      interior?.update(t);
      edges?.update(t);
      shops?.update(t);
      park?.update(t);
      for (const f of failing) {
        const k = t + f.seed;
        const on = Math.sin(k * 0.7) > -0.75 && Math.sin(k * 31) + Math.sin(k * 17) > -1.1;
        f.light.intensity = on ? f.peak : 0;
        f.head.emissiveIntensity = on ? 3.2 : 0.1;
      }
      sounds?.update(Math.max(0, t - lastT));
      lastT = t;
      flickers.forEach(
        (m, i) => (m.emissiveIntensity = (1.2 + Math.sin(t * 7 + i) * 0.6 + Math.sin(t * 23) * 0.4) * lit),
      );
    },
    dispose() {
      disposed = true;
      if (movingArm) townArms(true);
      sounds?.dispose();
      scene.onBeforeRender = prevBefore;
      for (const l of borrowed) only?.lamps?.giveBack(l);
      root.removeFromParent();
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        // Pictures too (signs, painted walls), or every place visited stays on the graphics card
        // (plan W15). A picture another place shares is simply sent again when it is next drawn.
        // The materials themselves stay: freeing one throws away its built shader.
        for (const mat of m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : [])
          for (const v of Object.values(mat))
            if ((v as THREE.Texture | null)?.isTexture) (v as THREE.Texture).dispose();
        if (o instanceof THREE.SpotLight || o instanceof THREE.PointLight) o.shadow.map?.dispose();
      });
    },
    shadowMapSize: 1024,
    setShadowMapSize(size) {
      this.shadowMapSize = size;
      if (flat) flat.visible = size === 0;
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
/** How much brighter the asphalt is by day (dusk gets part of it). */
const DAY_ROAD = 3.5;

function buildStreets(level: Level, root: THREE.Group, maxAniso: number): void {
  const roadMap = noiseTex(44, 44, 46, 34, 512, 40, maxAniso);
  const walkMap = noiseTex(70, 70, 68, 20, 256, 10, maxAniso);
  const gravelMap = noiseTex(58, 54, 48, 60, 256, 0, maxAniso);
  const look = {
    road: { map: roadMap, color: 0xb8b8b8, y: 0.004 },
    concrete: { map: walkMap, color: 0x8c8c88, y: 0.008 },
    gravel: { map: gravelMap, color: 0x9a958c, y: 0.006 },
  } as const;
  for (const s of level.surfaces ?? []) {
    if (s.kind !== 'road' && s.kind !== 'concrete' && s.kind !== 'gravel') continue;
    const a = s.area;
    const w = a.maxX - a.minX;
    const d = a.maxZ - a.minZ;
    const L = look[s.kind];
    const slabs = s.kind === 'concrete';
    const map = (slabs ? slabTex() : L.map).clone();
    if (slabs) map.repeat.set(w / 1.5, d / 1.5);
    else map.repeat.set(Math.max(1, w / 4), Math.max(1, d / 4));
    map.needsUpdate = true;
    const cx = (a.minX + a.maxX) / 2;
    const cz = (a.minZ + a.maxZ) / 2;
    lay(
      mesh(
        new THREE.PlaneGeometry(w, d),
        toonUnique({
          map,
          roughness: 0.95,
          // Asphalt is built for lamplight; in sunlight the same dark mix reads as black, so it greys up by day.
          color: slabs
            ? 0x96948e
            : new THREE.Color(L.color).multiplyScalar(
                s.kind === 'road' ? 1 + (1 - litLevel()) * DAY_ROAD : 1,
              ),
        }),
        V(cx, L.y, cz),
        root,
        false,
      ),
    );
    if (s.kind !== 'road') continue;
    // Back lanes (under 7 m) and unnamed joining pieces get no centre line.
    if (!s.name || Math.min(w, d) < 7) continue;
    const alongZ = d >= w;
    const len = alongZ ? d : w;
    // One strip with a dash texture (mip-mapped, so it fades with distance rather than flickering).
    const run = len - 6;
    const strip = mesh(
      new THREE.PlaneGeometry(0.5, run),
      toonUnique({
        map: lineRun(true, run),
        color: 0xc9a12a,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
      alongZ ? V(cx, 0.01, cz) : V(cx, 0.01, cz),
      root,
      false,
    );
    strip.rotation.x = -Math.PI / 2;
    if (!alongZ) strip.rotation.z = Math.PI / 2;
  }
  buildGround(level, root);
}

/** How often (ms) an indoor lamp redraws its shadow while the camera is near it. */
export const LAMP_SHADOW_MS = 125;

/**
 * Whether an indoor lamp's shadow map should redraw this frame: always the first time, every
 * `LAMP_SHADOW_MS` while the camera is within the lamp's range (plus a margin), never when farther.
 */
export function shadowDue(dist: number, range: number, sinceMs: number | null): boolean {
  if (sinceMs === null) return true;
  const reach = (range > 0 ? range : 20) + 6;
  return dist < reach && sinceMs >= LAMP_SHADOW_MS;
}
