import { LEVEL_VERSION, LevelSchema, type Level, type Site, type Surface } from './schemas';

/**
 * Reads a level file of any known version and returns it at the current version.
 * Throws with the zod message if the file is invalid.
 */
export function loadLevel(raw: unknown): Level {
  const obj = { ...(raw as Record<string, unknown>) };
  // Version 0 (no `version` field) has the same shape; it just gains the tag.
  if (obj.version === undefined) obj.version = LEVEL_VERSION;
  return LevelSchema.parse(obj);
}

const round = (v: number) => {
  const r = Math.round(v * 1e6) / 1e6;
  return Object.is(r, -0) ? 0 : r;
};

/**
 * Writes a level the way every tool should: validated, keys in schema order, numbers rounded
 * to 6 decimals, one-space indent. Saving a loaded file gives the same text back, so an editor
 * can round-trip files without noisy diffs.
 */
export function saveLevel(level: Level): string {
  const clean = LevelSchema.parse({ ...level, version: LEVEL_VERSION });
  return `${JSON.stringify(clean, (_k, v: unknown) => (typeof v === 'number' ? round(v) : v), 1)}\n`;
}

/** The ground material at (x, z), for footstep sounds. */
export function surfaceAt(level: Level, x: number, z: number): Surface {
  for (const f of level.interior?.floors ?? []) {
    const a = f.area;
    if (x >= a.minX && x <= a.maxX && z >= a.minZ && z <= a.maxZ) return f.kind;
  }
  for (const s of level.surfaces ?? []) {
    const a = s.area;
    if (x >= a.minX && x <= a.maxX && z >= a.minZ && z <= a.maxZ) return s.kind;
  }
  return 'grass';
}

type XZ = { x: number; z: number };
const moveV = <T extends { x: number; z: number }>(p: T, d: XZ): T => ({ ...p, x: p.x + d.x, z: p.z + d.z });
const moveA = <T extends { minX: number; maxX: number; minZ: number; maxZ: number }>(a: T, d: XZ): T => ({
  ...a,
  minX: a.minX + d.x,
  maxX: a.maxX + d.x,
  minZ: a.minZ + d.z,
  maxZ: a.maxZ + d.z,
});
type Box = Level['colliders'][number];
type Light = NonNullable<Level['lights']>[number];
type Prop = Level['props'][number];
const moveBox = (b: Box, d: XZ): Box => ({ ...b, center: moveV(b.center, d) });
const moveLight = (l: Light, id: string, d: XZ): Light => ({
  ...l,
  id,
  pos: moveV(l.pos, d),
  ...(l.target ? { target: moveV(l.target, d) } : {}),
});
const moveProp = (p: Prop, d: XZ): Prop => ({ ...p, pos: moveV(p.pos, d) });
/** Points that only frame the menu shot of a level; they mean nothing once it is placed elsewhere. */
const MENU_POINTS = new Set(['menuCam', 'menuLook']);

/**
 * Expands a level's `place` list: each placed level's walls, floors, rooms, furniture, doors,
 * collision, props and surfaces are copied in, moved by `at`. Its sites become sites of this
 * level (named by the placement's `id`, or `id:site` when it has several), carrying the placed
 * level's points and lamps, and its rooms only count for clearing during a call at that site.
 * Door ids get the placement's id in front so they stay unique. Placed levels may place others.
 */
export function placeBuildings(level: Level, levels: Record<string, Level>, depth = 0): Level {
  if (!level.place?.length) return level;
  if (depth > 4) throw new Error(`level ${level.id} places buildings more than 4 deep (a loop?)`);
  const out: Level = {
    ...level,
    solids: [...level.solids],
    colliders: [...level.colliders],
    props: [...level.props],
    doors: [...(level.doors ?? [])],
    sites: [...(level.sites ?? [])],
    surfaces: [...(level.surfaces ?? [])],
  };
  delete out.place;
  for (const pl of level.place) {
    const raw = levels[pl.level];
    if (!raw) throw new Error(`level ${level.id} places "${pl.level}", which doesn't exist`);
    const src = placeBuildings(raw, levels, depth + 1);
    const d = pl.at;
    const srcSites = src.sites ?? [];
    const siteIds = srcSites.map((s) => (srcSites.length === 1 ? pl.id : `${pl.id}:${s.id}`));
    for (const id of siteIds)
      if (out.sites!.some((s) => s.id === id)) throw new Error(`level ${level.id} has two sites "${id}"`);
    if (src.interior) {
      const inside = src.interior;
      const mine = out.interior ?? {
        height: inside.height,
        ceiling: inside.ceiling,
        walls: [],
        floors: [],
        rooms: [],
        furniture: [],
      };
      out.interior = {
        ...mine,
        ceiling: mine.ceiling || inside.ceiling,
        walls: [
          ...mine.walls,
          ...inside.walls.map((w) => ({
            ...w,
            from: moveV(w.from, d),
            to: moveV(w.to, d),
            height: w.height ?? inside.height,
          })),
        ],
        floors: [...mine.floors, ...inside.floors.map((f) => ({ ...f, area: moveA(f.area, d) }))],
        rooms: [
          ...mine.rooms,
          ...inside.rooms.map((r) => ({
            ...r,
            areas: r.areas.map((a) => moveA(a, d)),
            ...(siteIds[0] ? { site: r.site ?? siteIds[0] } : {}),
          })),
        ],
        furniture: [...mine.furniture, ...inside.furniture.map((f) => ({ ...f, pos: moveV(f.pos, d) }))],
      };
    }
    out.solids.push(...src.solids.map((a) => moveA(a, d)));
    out.colliders.push(...src.colliders.map((b) => moveBox(b, d)));
    out.props.push(...src.props.map((p) => moveProp(p, d)));
    out.doors!.push(
      ...(src.doors ?? []).map((dr) => ({ ...dr, id: `${pl.id}:${dr.id}`, hinge: moveV(dr.hinge, d) })),
    );
    if (src.residents)
      out.residents = [
        ...(out.residents ?? []),
        ...src.residents.map((r) => ({
          ...r,
          at: moveV(r.at, d),
          ...(r.stand ? { stand: moveV(r.stand, d) } : {}),
        })),
      ];
    out.surfaces!.unshift(...(src.surfaces ?? []).map((s) => ({ ...s, area: moveA(s.area, d) })));
    const points: Record<string, Level['points']['playerStart']> = {};
    for (const [k, p] of Object.entries(src.points)) if (!MENU_POINTS.has(k)) points[k] = moveV(p, d);
    const lamps = (src.lights ?? []).map((l) => moveLight(l, `${pl.id}:${l.id}`, d));
    srcSites.forEach((s, i) => {
      const a = s.adds ?? {};
      out.sites!.push({
        id: siteIds[i]!,
        ...((pl.address ?? s.address) ? { address: (pl.address ?? s.address)! } : {}),
        kinds: pl.kinds ?? s.kinds,
        ...((pl.district ?? s.district) ? { district: (pl.district ?? s.district)! } : {}),
        points: {
          ...points,
          ...Object.fromEntries(Object.entries(s.points ?? {}).map(([k, p]) => [k, moveV(p, d)])),
        },
        adds: {
          props: (a.props ?? []).map((p) => moveProp(p, d)),
          solids: (a.solids ?? []).map((x) => moveA(x, d)),
          colliders: (a.colliders ?? []).map((b) => moveBox(b, d)),
          lights: [
            ...(i === 0 ? lamps : []),
            ...(a.lights ?? []).map((l) => moveLight(l, `${pl.id}:${l.id}`, d)),
          ],
        },
      });
    });
  }
  return out;
}

const siteCache = new WeakMap<object, Level>();
const unfiltered = new WeakMap<object, NonNullable<Level['interior']>['rooms']>();
/**
 * Every room in the level's buildings, including those `siteLevel` left out because they belong
 * to another site. For looks only (dressing rooms the officer can walk into on any call).
 */
export function everyRoom(level: Level): NonNullable<Level['interior']>['rooms'] {
  if (!level.interior) return [];
  return unfiltered.get(level.interior) ?? level.interior.rooms;
}
/**
 * The level as a call at `site` sees it: the site's own props, collision and lamps added, and
 * only the rooms that belong to no site or to this one. With no site, the shared level alone.
 * The result is cached, so it can be compared by identity and its geometry is built once.
 */
export function siteLevel(level: Level, site: Site | null): Level {
  const tagged = level.interior?.rooms.some((r) => r.site !== undefined) ?? false;
  const a = site?.adds;
  if (!tagged && !a) return level;
  const key: object = site ?? level;
  const hit = siteCache.get(key);
  if (hit) return hit;
  const out: Level = {
    ...level,
    props: [...level.props, ...(a?.props ?? [])],
    solids: [...level.solids, ...(a?.solids ?? [])],
    colliders: [...level.colliders, ...(a?.colliders ?? [])],
    lights: [...(level.lights ?? []), ...(a?.lights ?? [])],
    ...(level.interior
      ? {
          interior: {
            ...level.interior,
            rooms: level.interior.rooms.filter((r) => r.site === undefined || r.site === site?.id),
          },
        }
      : {}),
  };
  if (out.interior && level.interior) unfiltered.set(out.interior, level.interior.rooms);
  siteCache.set(key, out);
  // The town itself is drawn exactly as on patrol: which rooms count on a call is for the rules only (`everyRoom`).
  if (site)
    siteExtras.set(out, { base: siteLevel(level, null), props: a?.props ?? [], lights: a?.lights ?? [] });
  return out;
}

export type SiteExtras = { base: Level; props: Level['props']; lights: NonNullable<Level['lights']> };
const siteExtras = new WeakMap<Level, SiteExtras>();
/**
 * For a level made by `siteLevel` for a call: the patrol map it was made from and the few things the
 * site adds. The screen uses it to keep the town it has already built and add only the call's cars
 * and lamps, instead of rebuilding everything (which froze the game for a moment on arrival). Null for any other level.
 */
export const siteExtrasOf = (level: Level): SiteExtras | null => siteExtras.get(level) ?? null;

/** The plate a car in traffic wears; its body type and seats are picked from it. */
export const trafficPlate = (color?: number): string => `KX-${((color ?? 0) % 9000) + 1000}`;

/**
 * A staged site whose stopped car is the one that was really driving: its own paint and body, not
 * the template's. It keeps the template's plate, which is the one dispatch reads out.
 */
export function withStoppedCar(site: Site, color?: number): Site {
  if (color === undefined || !site.adds?.props) return site;
  const props = site.adds.props.map((p) => {
    if (p.kind !== 'car' || p.id !== 'sedan') return p;
    const { type: _type, ...params } = p.params ?? {};
    return { ...p, params: { ...params, color, was: trafficPlate(color) } };
  });
  return { ...site, adds: { ...site.adds, props } };
}

/**
 * A copy of a site's scene moved and turned so its `anchor` point (say the stopped car) lands on
 * `at`, facing `yaw` (0 faces +z, the way the template is laid out). Used to stage a traffic stop
 * wherever a car pulls over. Collision boxes are turned to the nearest quarter turn.
 */
export function moveSite(template: Site, anchor: string, at: XZ, yaw: number, id: string): Site {
  const a = template.points?.[anchor];
  if (!a) throw new Error(`site ${template.id} has no point "${anchor}"`);
  const s = Math.sin(yaw);
  const c = Math.cos(yaw);
  const tp = <T extends { x: number; z: number }>(p: T): T => {
    const lx = p.x - a.x;
    const lz = p.z - a.z;
    return { ...p, x: at.x + lx * c + lz * s, z: at.z - lx * s + lz * c };
  };
  const quarter = ((Math.round(yaw / (Math.PI / 2)) % 4) + 4) % 4;
  const turnBox = (b: { minX: number; maxX: number; minZ: number; maxZ: number }) => {
    const center = tp({ x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2 });
    const [hx, hz] =
      quarter % 2
        ? [(b.maxZ - b.minZ) / 2, (b.maxX - b.minX) / 2]
        : [(b.maxX - b.minX) / 2, (b.maxZ - b.minZ) / 2];
    return { minX: center.x - hx, maxX: center.x + hx, minZ: center.z - hz, maxZ: center.z + hz };
  };
  const ad = template.adds ?? {};
  return {
    id,
    kinds: template.kinds,
    yaw,
    points: Object.fromEntries(Object.entries(template.points ?? {}).map(([k, p]) => [k, tp(p)])),
    adds: {
      props: (ad.props ?? []).map((p) => ({ ...p, pos: tp(p.pos), rotY: (p.rotY ?? 0) + yaw })),
      solids: (ad.solids ?? []).map(turnBox),
      colliders: (ad.colliders ?? []).map((b) => {
        const box = turnBox({
          minX: b.center.x - b.half.x,
          maxX: b.center.x + b.half.x,
          minZ: b.center.z - b.half.z,
          maxZ: b.center.z + b.half.z,
        });
        return {
          ...b,
          center: { ...b.center, x: (box.minX + box.maxX) / 2, z: (box.minZ + box.maxZ) / 2 },
          half: { ...b.half, x: (box.maxX - box.minX) / 2, z: (box.maxZ - box.minZ) / 2 },
        };
      }),
      lights: (ad.lights ?? []).map((l) => ({
        ...l,
        pos: tp(l.pos),
        ...(l.target ? { target: tp(l.target) } : {}),
      })),
    },
  };
}
