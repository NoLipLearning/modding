import type { Incident, Level, Site } from './schemas';
import type { Stage, StagePiece } from './stage';

/** The id of the stopped car's prop in a traffic stop's site. */
const CAR_ID = 'sedan';
type Spot = { x: number; y: number; z: number; yaw: number };

/** Where a piece's (or a person's) offset is measured from, and which way the scene faces there. */
function anchor(level: Level, site: Site, at: string): Spot {
  const prop = site.adds?.props?.find((p) => p.id === (at === 'suspectCar' ? CAR_ID : at));
  if (prop) return { ...prop.pos, yaw: prop.rotY ?? 0 };
  const p = site.points?.[at] ?? level.points[at];
  if (!p) throw new Error(`the stage uses "${at}", which place "${site.id}" doesn't have`);
  return { ...p, yaw: site.yaw ?? 0 };
}

function shifted(a: Spot, off: StagePiece['off'] = {}): { x: number; y: number; z: number } {
  const s = Math.sin(a.yaw);
  const c = Math.cos(a.yaw);
  const x = off.x ?? 0;
  const z = off.z ?? 0;
  return { x: a.x + x * c + z * s, y: a.y + (off.y ?? 0), z: a.z - x * s + z * c };
}

/** The start point each person of a call is placed at. */
function startOf(incident: Incident, who: string): string | undefined {
  if (who === 'driver') return incident.roles.driver.seat ?? 'driverSeat';
  const n = /^extra(\d+)$/.exec(who);
  if (n) return incident.roles.extras?.[Number(n[1]) - 1]?.start;
  return incident.civilians?.find((c) => c.id === who)?.start;
}

const KEEP = 3;
/** The last few dressed places, newest first. Few, because each keeps its own walking grid alive. */
const recent: { stage: Stage; site: Site; out: Site }[] = [];

/**
 * The place a call happens at with the call's own `stage` pieces standing in it. The same call at
 * the same place gives the same object back, so the built scene is reused. A call with no stage
 * gets the plain place.
 */
export function dressSite(level: Level, site: Site | null, incident: Incident): Site | null {
  const stage = incident.stage;
  if (!site || !stage) return site;
  const hit = recent.find((r) => r.stage === stage && r.site === site);
  if (hit) return hit.out;
  const here = (x: { sites?: string[] | undefined }) => !x.sites || x.sites.includes(site.id);
  const props = (site.adds?.props ?? []).map((p) =>
    stage.car && p.id === CAR_ID ? { ...p, params: { ...p.params, ...stage.car } } : p,
  );
  const solids = [...(site.adds?.solids ?? [])];
  const colliders = [...(site.adds?.colliders ?? [])];
  (stage.pieces ?? []).forEach((piece, i) => {
    if (!here(piece)) return;
    const a = anchor(level, site, piece.at);
    const pos = shifted(a, piece.off);
    const rotY = a.yaw + (piece.rotY ?? 0);
    const id = piece.id ?? `piece${i}`;
    props.push({
      kind: 'set',
      id,
      pos,
      rotY,
      params: {
        ...piece.params,
        model: piece.kind,
        ...(piece.scale ? { scale: piece.scale } : {}),
        ...(piece.gone ? { gone: true } : {}),
        // Lying in the stopped car: it goes where the car goes.
        ...(piece.at === 'suspectCar' && !piece.off ? { rides: true } : {}),
      },
    });
    if (!piece.solid) return;
    // Collision boxes only lie along the map's axes: turned to the nearest quarter turn.
    const turned = Math.abs(Math.round(rotY / (Math.PI / 2))) % 2 === 1;
    const { w, h, d } = piece.solid;
    const hx = (turned ? d : w) / 2;
    const hz = (turned ? w : d) / 2;
    solids.push({ minX: pos.x - hx, maxX: pos.x + hx, minZ: pos.z - hz, maxZ: pos.z + hz });
    colliders.push({
      center: { x: pos.x, y: pos.y + h / 2, z: pos.z },
      half: { x: hx, y: h / 2, z: hz },
      tag: 'prop',
    });
  });
  const points = { ...site.points };
  for (const [who, p] of Object.entries(stage.people ?? {})) {
    const start = startOf(incident, who);
    if (!start || !here(p) || (!p.at && !p.off)) continue;
    // A bystander gets a spot of their own: several can share a start point, and it may be the way out.
    const suspect = who === 'driver' || /^extra\d+$/.test(who);
    points[suspect ? start : spotOf(who)] = shifted(anchor(level, site, p.at ?? start), p.off);
  }
  const out: Site = { ...site, points, adds: { ...site.adds, props, solids, colliders } };
  recent.unshift({ stage, site, out });
  recent.length = Math.min(recent.length, KEEP);
  return out;
}

/** The point where the stage has put this bystander. */
export const spotOf = (civilian: string): string => `spot:${civilian}`;

/** Everyone a call's stage and acts may name. */
export const stagePeople = (inc: Incident): string[] => [
  'driver',
  ...(inc.roles.extras ?? []).map((_, i) => `extra${i + 1}`),
  ...(inc.civilians ?? []).map((c) => c.id),
];
