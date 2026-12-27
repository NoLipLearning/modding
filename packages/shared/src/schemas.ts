import { isPhoneVoice, sceneSchema } from './scene';
import { ActSchema, StageSchema } from './stage';
import { z } from 'zod';
import { StorySchema } from './dialogue';
import { SIM_EVENT_TYPES, type SimEventType } from './events';
import { BUILDS, HAIRDOS, HATS, OUTFITS, SEXES } from './outfits';

const Vec3S = z.object({ x: z.number(), y: z.number(), z: z.number() });
const Aabb2S = z.object({ minX: z.number(), maxX: z.number(), minZ: z.number(), maxZ: z.number() });
const BoxS = z.object({ center: Vec3S, half: Vec3S, tag: z.string() });
const PropS = z.object({
  /**
   * `model` places a glTF from the city kit by name: `params.model` (see client `render/assets.ts`).
   * `block` is a plain greybox box, `params` { w, h, d, color, glow? }, standing on `pos`.
   * `set` is a piece of one call's scene (`params.model`: see client `render/setKit.ts`), put there by its `stage`.
   * `decor` is street/yard dressing from `decorateLevel` (`params.type`: bin, pole, sign, hedge, ...).
   */
  kind: z.enum([
    'car',
    'house',
    'tree',
    'streetlight',
    'mailbox',
    'trashcan',
    'fence',
    'model',
    'block',
    'decor',
    'prop',
    'set',
  ]),
  id: z.string().optional(),
  pos: Vec3S,
  rotY: z.number().optional(),
  scale: z.number().positive().optional(),
  params: z.record(z.string(), z.unknown()).optional(),
});

/** A color as `#rrggbb` or a number (0xrrggbb). */
const ColorS = z.union([z.number().int().min(0).max(0xffffff), z.string().regex(/^#[0-9a-fA-F]{6}$/)]);
export type Color = z.infer<typeof ColorS>;
/** Sky, fog and ambient light for a level. Defaults match the original night look. */
const EnvS = z.object({
  background: ColorS,
  fog: z.object({ color: ColorS, density: z.number().min(0) }),
  hemi: z.object({ sky: ColorS, ground: ColorS, intensity: z.number().min(0) }),
  moon: z.object({ color: ColorS, intensity: z.number().min(0), pos: Vec3S }),
});
export type LevelEnv = z.infer<typeof EnvS>;
/** A placed light. `strobe` lights are driven by the patrol car's light bar (`peak` is their on intensity). */
const LightS = z.object({
  id: z.string(),
  kind: z.enum(['point', 'spot']),
  color: ColorS,
  intensity: z.number().min(0),
  range: z.number().positive(),
  pos: Vec3S,
  target: Vec3S.optional(),
  angle: z.number().positive().optional(),
  penumbra: z.number().min(0).max(1).optional(),
  shadow: z.boolean().optional(),
  strobe: z.enum(['red', 'blue']).optional(),
  peak: z.number().min(0).optional(),
  /** Street and shop lights: off by day, dimmer at dusk. */
  nightOnly: z.boolean().optional(),
  /** Blinks once every 1.6 s (a mast light). */
  blink: z.boolean().optional(),
});
export type LevelLight = z.infer<typeof LightS>;

/** The moments `pain` in a call has lines for (`held`: fighting or pinned on the ground). */
export const PAIN_KINDS = [
  'shot',
  'hit',
  'tased',
  'sprayed',
  'held',
  'running',
  'charging',
  'givesUp',
  'scared',
] as const;
export type PainKind = (typeof PAIN_KINDS)[number];

export const SurfaceS = z.enum(['grass', 'road', 'gravel', 'concrete', 'wood', 'carpet', 'tile']);
export type Surface = z.infer<typeof SurfaceS>;

const XZ = z.object({ x: z.number(), z: z.number() });
/** Times of day a street-life piece runs at (any time when left out). */
const WHEN = z.array(z.enum(['day', 'dusk', 'night']));
/**
 * A gap in a wall, `at` metres from the wall's `from` end. Doors and gaps leave the wall open up
 * to `top`; windows keep it closed to walking but let sight and bullets through between `sill` and `top`.
 */
const OpeningS = z.object({
  at: z.number().min(0),
  width: z.number().positive(),
  kind: z.enum(['door', 'gap', 'window']),
  sill: z.number().min(0).optional(),
  top: z.number().positive().optional(),
});
/** A straight wall, along X or along Z (from and to share one coordinate). */
const WallS = z
  .object({
    from: XZ,
    to: XZ,
    thick: z.number().positive().optional(),
    height: z.number().positive().optional(),
    openings: z.array(OpeningS).optional(),
    color: ColorS.optional(),
  })
  .refine((w) => w.from.x === w.to.x || w.from.z === w.to.z, 'walls must run along X or Z');
export const FURNITURE_KINDS = [
  'sofa',
  'armchair',
  'table',
  'chair',
  'bed',
  'counter',
  'fridge',
  'stove',
  'tv',
  'shelf',
  'dresser',
  'toilet',
  'bathtub',
  'sink',
  'coffeeTable',
  'washers',
] as const;
const FurnitureS = z.object({
  kind: z.enum(FURNITURE_KINDS),
  pos: Vec3S,
  /** Turns in quarter turns only (0, ±π/2, π); anything else is rounded to the nearest. */
  rotY: z.number().optional(),
  color: ColorS.optional(),
});
/** Rooms, walls, floors and furniture of a building's inside (Phase 2 interior kit). */
const InteriorS = z.object({
  /** Ceiling height for walls that don't set their own. */
  height: z.number().positive(),
  ceiling: z.boolean(),
  walls: z.array(WallS),
  floors: z.array(
    z.object({
      area: Aabb2S,
      kind: z.enum(['wood', 'carpet', 'tile', 'concrete']),
      color: ColorS.optional(),
      /** The inside of a shop or house whose outside its own kit draws (made by `openUp`): no extra cornice or roof deck. */
      shell: z.boolean().optional(),
    }),
  ),
  /** Named areas for room clearing; a room can be several boxes (an L-shaped hall). */
  rooms: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      areas: z.array(Aabb2S).min(1),
      /** False for places the officer passes through but doesn't clear (a building hallway). */
      clearable: z.boolean().optional(),
      /** Only counts for room clearing while a call runs at this site (a placed building's rooms). */
      site: z.string().optional(),
      /** Dressed from floor to ceiling by its own piece (the police station): no posters, rugs or lamps added. */
      own: z.boolean().optional(),
    }),
  ),
  furniture: z.array(FurnitureS),
});
export type Interior = z.infer<typeof InteriorS>;
export type Wall = z.infer<typeof WallS>;
export type Furniture = z.infer<typeof FurnitureS>;
export type FurnitureKind = (typeof FURNITURE_KINDS)[number];

/** Current level file version. Older files are upgraded by `loadLevel`. */
export const LEVEL_VERSION = 1;

export const LevelSchema = z.object({
  version: z.literal(LEVEL_VERSION).optional(),
  id: z.string(),
  bounds: Aabb2S,
  solids: z.array(Aabb2S),
  colliders: z.array(BoxS),
  props: z.array(PropS),
  /**
   * People who belong here (the judge, the men in the cells): there on patrol, never during a call. What each one
   * looks like and says is in the sim's `residents.ts`, by `id`. `seat`: they sit, on something this much higher
   * than a chair; `stand`: where they get up to, clear of the furniture, when something happens.
   */
  residents: z
    .array(
      z.object({
        id: z.string(),
        at: XZ,
        yaw: z.number(),
        seat: z.number().min(0).optional(),
        stand: XZ.optional(),
        pose: z.string().optional(),
      }),
    )
    .optional(),
  /** Hinged doors and gates: closed along +X from the hinge when rotY is 0 (axis-aligned only). */
  doors: z
    .array(
      z.object({
        id: z.string(),
        hinge: Vec3S,
        width: z.number().positive(),
        rotY: z.number(),
        openAngle: z.number(),
        open: z.boolean().optional(),
        kind: z.enum(['door', 'gate']).optional(),
        /** A gate drawn as a cell door: steel bars from the floor to over your head. */
        bars: z.boolean().optional(),
        /** Locked doors don't open with X; a kick breaks them open. */
        locked: z.boolean().optional(),
        /** What it is painted (left out: dark wood). */
        color: z.number().optional(),
      }),
    )
    .optional(),
  /** Named spots. Only `playerStart` is required; incidents name the others they use. */
  points: z.object({ playerStart: Vec3S }).catchall(Vec3S),
  /**
   * Incident sites: places a call can happen, tagged with the kinds of incident they fit.
   * A site's `points` override the level's points of the same name while a call runs there.
   */
  sites: z
    .array(
      z.object({
        id: z.string(),
        /** A believable street address or landmark, as dispatch says it on the radio. */
        address: z.string().optional(),
        kinds: z.array(z.string()).min(1),
        /** The part of town it is in (a key of the level's `districts`), for flavour lines and pacing. */
        district: z.string().optional(),
        points: z.record(z.string(), Vec3S).optional(),
        /** Which way the scene faces (a stopped car's heading); people in it start turned this way. */
        yaw: z.number().optional(),
        /**
         * Things that are only there while a call runs at this site: the suspect's car and your
         * patrol car behind it, their collision, the light bar, a placed building's lamps.
         */
        adds: z
          .object({
            props: z.array(PropS),
            solids: z.array(Aabb2S),
            colliders: z.array(BoxS),
            lights: z.array(LightS),
          })
          .partial()
          .optional(),
      }),
    )
    .optional(),
  env: EnvS.optional(),
  /** Ground materials for footsteps; first area that contains the point wins, else grass. */
  surfaces: z.array(z.object({ kind: SurfaceS, area: Aabb2S, name: z.string().optional() })).optional(),
  lights: z.array(LightS).optional(),
  /** What's drawn under everything: the original roadside scene (default) or a plain lot. */
  ground: z.enum(['route', 'plain']).optional(),
  /**
   * The level is the flat roof of a building: 0 is the roof, and everything outside `area` is `drop` metres
   * lower. Shots, wrecks and things thrown over the edge go all the way down; a parapet keeps people on it.
   */
  roof: z.object({ area: Aabb2S, drop: z.number().positive() }).strict().optional(),
  /**
   * Hills: heights (m, 0 or more) on a square grid from the corner `at`, one row per step along z. People, bodies,
   * shots and the drawn ground all follow it. Left out, the level is flat. Cars and paths ignore it.
   */
  terrain: z
    .object({
      at: XZ,
      cell: z.number().positive(),
      heights: z.array(z.array(z.number().min(0)).min(2)).min(2),
    })
    .refine(
      (t) => t.heights.every((r) => r.length === t.heights[0]!.length),
      'every row needs the same length',
    )
    .optional(),
  /**
   * Little grassy hills on ground that is otherwise flat: a smooth hump `h` metres high at `x`, `z`, `rx` by `rz`
   * metres from its middle to its foot. They work like `terrain` for people, bodies, shots and cars, and add up where
   * they overlap. Keep streets, doors, props and the places people start off them.
   */
  hills: z
    .array(
      z.object({
        x: z.number(),
        z: z.number(),
        rx: z.number().positive(),
        rz: z.number().positive(),
        h: z.number().positive(),
      }),
    )
    .optional(),
  interior: InteriorS.optional(),
  /**
   * Buildings copied in from other level files, moved by `at`: their walls, rooms, furniture,
   * doors, collision and lamps, with each of their sites becoming a site here named by `id`.
   * Expanded when the content catalog is built (see `placeBuildings`).
   */
  place: z
    .array(
      z.object({
        id: z.string(),
        level: z.string(),
        at: XZ,
        address: z.string().optional(),
        /** Site kinds for this copy instead of the placed level's own (two motel rooms, two kinds). */
        kinds: z.array(z.string()).optional(),
        /** The part of town this copy is in. */
        district: z.string().optional(),
      }),
    )
    .optional(),
  /**
   * Parts of town, by key: a name, and radio lines dispatch may add to a call there (Elm Heights
   * threatens to call the HOA, Birch Flats has seen worse).
   */
  districts: z
    .record(z.string(), z.object({ name: z.string(), radio: z.array(z.string()).min(1) }))
    .optional(),
  /** Loops that ambient traffic drives, in its lane, point to point (patrol map). */
  routes: z.array(z.object({ id: z.string(), points: z.array(XZ).min(2), when: WHEN.optional() })).optional(),
  /** Loops that pedestrians walk, along the sidewalks (patrol map). */
  walks: z.array(z.object({ id: z.string(), points: z.array(XZ).min(2), when: WHEN.optional() })).optional(),
  /**
   * Spots on a walk where a passer-by stops for `secs` [min, max] seconds (a bus stop, a shop
   * window). `pose` names the look for the client; `when` limits it to times of day.
   */
  waits: z
    .array(
      z.object({ at: XZ, secs: z.tuple([z.number(), z.number()]), pose: z.string(), when: WHEN.optional() }),
    )
    .optional(),
  /**
   * Ambient sound zones (client only): within `r` metres of `at` the named loops play, one set by
   * day and one by night. Loop names are the ones the client synthesises (hum, crickets, water...).
   */
  sounds: z
    .array(
      z.object({
        id: z.string(),
        at: XZ,
        r: z.number(),
        day: z.array(z.string()),
        night: z.array(z.string()),
      }),
    )
    .optional(),
  /**
   * Painted ground, drawn only (no collision): parking bays in rows along the `facing` edge, a
   * plaza's paving, a yard. Houses get their own lawn, driveway and path without one.
   */
  lots: z
    .array(
      z.object({
        area: Aabb2S,
        kind: z.enum(['parking', 'plaza', 'yard']),
        /** The edge the bays back onto (parking): north is +z, east is +x. */
        facing: z.enum(['n', 's', 'e', 'w']).optional(),
      }),
    )
    .optional(),
  /**
   * Shopfront buildings that are not walked into: a solid box (its collision is added when the
   * level is decorated) dressed with a wall colour, trim, windows, a door, an awning, a parapet and
   * a lit sign on the `facing` side. `notes` are small boards along the front (offset from centre).
   */
  buildings: z
    .array(
      z.object({
        area: Aabb2S,
        h: z.number(),
        facing: z.enum(['n', 's', 'e', 'w']),
        wall: z.number(),
        trim: z.number().optional(),
        floors: z.number().optional(),
        sign: z.string().optional(),
        signGlow: z.number().optional(),
        sub: z.string().optional(),
        awning: z.tuple([z.number(), z.number()]).optional(),
        /** A painted band of diagonal stripes in two colours along the top of the front. */
        band: z.tuple([z.number(), z.number()]).optional(),
        parapet: z.enum(['flat', 'stepped', 'false']).optional(),
        /** `own`: no ground floor glass painted on; the place built into it has real windows. */
        windows: z.enum(['lit', 'dark', 'blinds', 'boarded', 'own']).optional(),
        /** Split the front into this many rooms, each with its own door (motel) or roll-up door. */
        rooms: z.number().int().positive().optional(),
        rollups: z.boolean().optional(),
        /** Room numbers (from 1): the one with a flickering TV, and the one with tape across the door. */
        tv: z.number().optional(),
        taped: z.number().optional(),
        /** A covered walkway on posts along the front. */
        walkway: z.boolean().optional(),
        /**
         * A building you can walk into: a placed interior (\`place\`) fills its footprint, so the
         * shell is not a solid block and the walls you see are the interior's own.
         */
        hollow: z.boolean().optional(),
        /** Its walk-in inside was made by `openUp` (walls with real door and window holes), not placed. */
        shell: z.boolean().optional(),
        /**
         * Rooms (numbered from 1, like the painted numbers) you can walk into: a placed interior fills
         * each one, so that room has no solid block, painted door or window; the rest stay solid.
         */
        open: z.array(z.number().int().positive()).optional(),
        /**
         * A slice of the building you can walk into, from one world x to another (n/s fronts) or z
         * (e/w fronts), across its whole depth: a placed interior fills it (the station lobby).
         */
        cut: z.tuple([z.number(), z.number()]).optional(),
        /** Where the door is along the front, as a world x (n/s fronts) or z (e/w fronts). Default: the middle. */
        door: z.number().optional(),
        notes: z
          .array(
            z.object({
              text: z.string(),
              at: z.number(),
              y: z.number(),
              w: z.number(),
              h: z.number(),
              glow: z.number().optional(),
              /** Which wall: the front (default) or a compass side. */
              side: z.enum(['front', 'n', 's', 'e', 'w']).optional(),
              flicker: z.boolean().optional(),
              /** Painted straight on the wall in this colour (no board, no glow): window lettering, ghost signs. */
              paint: z.number().optional(),
            }),
          )
          .optional(),
      }),
    )
    .optional(),
  /** One-off set pieces, drawn only (a radio mast, a giant donut, transformers, fences, clutter). */
  landmarks: z
    .array(
      z.object({
        kind: z.string(),
        at: XZ.optional(),
        to: XZ.optional(),
        rotY: z.number().optional(),
        h: z.number().optional(),
        color: z.number().optional(),
        text: z.string().optional(),
      }),
    )
    .optional(),
  /**
   * Why the map stops, drawn only: water, a rail bed with crossings, a tree ridge, bare rolling
   * hills (they rise away from the side they are `facing`), road-end
   * barricades, a boardwalk, a pier and boats. Anything that should block someone goes in `solids`
   * and `colliders` like everything else; past `bounds` nothing needs to.
   */
  edges: z
    .array(
      z.object({
        kind: z.enum(['water', 'rail', 'ridge', 'hills', 'barricade', 'boardwalk', 'pier', 'boat', 'wagon']),
        area: Aabb2S.optional(),
        at: XZ.optional(),
        /** The way it faces (barricade boards, boats): north is +z, east is +x. */
        facing: z.enum(['n', 's', 'e', 'w']).optional(),
        text: z.string().optional(),
        /** barricade: `closed` (boards and blinkers) or `blocks` (concrete); boat: `fishing`, `row`, `sunk`. */
        style: z.string().optional(),
      }),
    )
    .optional(),
  /**
   * Places to lay a spike strip for a pursuit (see sim `pursuit.ts`). `name` is what the radio
   * calls the spot, `at` is where the strip goes, and `path` is the way the runner comes: down the
   * middle of the road from where it enters the map, through `at`, and on to where it ends up if
   * nobody stops it.
   */
  spikePoints: z
    .array(z.object({ id: z.string(), name: z.string(), at: XZ, path: z.array(XZ).min(2) }))
    .optional(),
  /**
   * Fronts a pursued car can end up in: the point on the wall, the direction into it, how far in the
   * nose goes (m, 1 if missing), and what Unit 14 says about it.
   */
  crashTargets: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        at: XZ,
        into: XZ,
        depth: z.number().optional(),
        line: z.string().optional(),
      }),
    )
    .optional(),
});

const Range = z.tuple([z.number(), z.number()]);
export const TALK_IDS = [
  'license',
  'weapons',
  'whose',
  'calm',
  'explain',
  'arrest',
  'warn',
  'ticket',
  'sobriety',
] as const;
/** Talk lines only a traffic stop offers, unless a call lists them in its own `talk`. */
export const STOP_TALK_IDS = ['warn', 'ticket', 'sobriety'] as const;
export const RADIO_IDS = [
  'backup',
  'plate',
  'ems',
  'shotsFired',
  'runLicense',
  'laptop',
  'k9',
  'ammo',
  'repair',
] as const;
/** Radio lines only a traffic stop offers, unless a call lists them in its own `radio`. */
export const STOP_RADIO_IDS = ['runLicense', 'laptop'] as const;
const Intent = z.enum(['fight', 'comply', 'flee']);
const TemperS = z.enum(['calm', 'nervous', 'drunk', 'hostile']);

/**
 * What a case ending needs, all of it at once (an empty one matches anything). Read off the finished
 * call's review: how it ended, the numbers, how the civilians and extra suspects came out.
 */
export const CaseWhenSchema = z.object({
  cuffed: z.boolean().optional(),
  dead: z.boolean().optional(),
  fled: z.boolean().optional(),
  officerDown: z.boolean().optional(),
  injured: z.boolean().optional(),
  shotsMax: z.number().int().min(0).optional(),
  shotsMin: z.number().int().min(0).optional(),
  /** The review's outcome line starts with one of these. */
  outcome: z.array(z.string()).optional(),
  /** Best grade this ending still accepts ("B" accepts S, A and B), and worst grade it accepts. */
  gradeAtLeast: z.enum(['S', 'A', 'B', 'C', 'D', 'F']).optional(),
  gradeAtMost: z.enum(['S', 'A', 'B', 'C', 'D', 'F']).optional(),
  /** Civilians by id and how they must have come out. */
  civilians: z.array(z.object({ id: z.string(), is: z.array(z.string()).min(1) })).optional(),
  /** Extra suspects by label and how they must have ended. */
  extras: z.array(z.object({ label: z.string(), is: z.array(z.string()).min(1) })).optional(),
  /** Objectives by id and their final state. */
  objectives: z.array(z.object({ id: z.string(), is: z.enum(['done', 'failed', 'open']) })).optional(),
  /** A flag the call raised (a scene script's `flag` step, or a trigger's). */
  flag: z.string().optional(),
});
export type CaseWhen = z.infer<typeof CaseWhenSchema>;

/**
 * A story call on the Paid Leave PD case board. The incident is an ordinary call (its own site,
 * people and lines) plus this: the rank that opens it, the teaser shown while it is locked, and its
 * endings. The first ending whose `when` fits the finished call is the one found.
 */
/** A named ending of a call: the first one whose `when` fits the finished call is the one found. */
export const EndingSchema = z.object({
  id: z.string(),
  name: z.string(),
  text: z.string(),
  when: CaseWhenSchema,
});
export type Ending = z.infer<typeof EndingSchema>;

export const CaseSchema = z.object({
  /** Index into the rank ladder (0 = open from the start). */
  rank: z.number().int().min(0),
  /** Shown on the board, and its position on it (1-6). */
  title: z.string(),
  slot: z.number().int().min(1),
  /** One line while locked: a carrot, not a spoiler. */
  teaser: z.string(),
  /** The case file once open. */
  blurb: z.string(),
  endings: z.array(EndingSchema).min(3),
});
export type CaseDef = z.infer<typeof CaseSchema>;
const TwistIdS = z.enum([
  'waistband',
  'pullAway',
  'boltPatdown',
  'fakeSurrender',
  'stall',
  'liesCar',
  'grandson',
  'jumpsOut',
]);

/**
 * A mission condition, as data. Checked every tick against the world and its event log.
 * `event` matches a logged event by type, optionally by its fields (`where`) and how many times (`count`).
 */
export type Condition =
  | { event: SimEventType; where?: Record<string, string | number | boolean>; count?: number }
  | { after: number }
  | { state: string[] }
  /** A player is within `radius` metres of a point; with `who`, the main suspect is. */
  | { near: string; radius: number; who?: 'driver' }
  | { flag: string }
  | { all: Condition[] }
  | { any: Condition[] }
  | { not: Condition };
const Prim = z.union([z.string(), z.number(), z.boolean()]);
export const ConditionSchema: z.ZodType<Condition> = z.lazy(() =>
  z.union([
    z
      .object({
        event: z.enum(SIM_EVENT_TYPES),
        where: z.record(z.string(), Prim).optional(),
        count: z.number().int().min(1).optional(),
      })
      .strict(),
    z.object({ after: z.number().min(0) }).strict(),
    z.object({ state: z.array(z.string()).min(1) }).strict(),
    z
      .object({ near: z.string(), radius: z.number().positive(), who: z.literal('driver').optional() })
      .strict(),
    z.object({ flag: z.string() }).strict(),
    z.object({ all: z.array(ConditionSchema).min(1) }).strict(),
    z.object({ any: z.array(ConditionSchema).min(1) }).strict(),
    z.object({ not: ConditionSchema }).strict(),
  ]),
);
/** What a trigger does when its condition first holds. */
export const ActionSchema = z.union([
  z.object({ radio: z.string() }).strict(),
  z.object({ say: z.object({ who: z.enum(['dispatch', 'officer', 'driver']), text: z.string() }) }).strict(),
  z.object({ flag: z.string() }).strict(),
  z.object({ end: z.number().min(0), reason: z.string() }).strict(),
  /** Unlocks and opens a door (by id, building prefix not needed): a door talked open. */
  z.object({ unlock: z.string() }).strict(),
  /** The same door, clean off its hinges: they are left holding it, and it ends up against the wall. */
  z.object({ lift: z.string() }).strict(),
  /** This bystander walks out of the call, as if told to leave. */
  z.object({ send: z.string() }).strict(),
  /** Someone does something, or a piece of the scene changes (see stage.ts). */
  z.object({ act: ActSchema }).strict(),
]);
export type Action = z.infer<typeof ActionSchema>;
export const SceneSchema = sceneSchema(ConditionSchema);
export type SceneScript = z.infer<typeof SceneSchema>;
export const ObjectiveSchema = z.object({
  id: z.string(),
  text: z.string(),
  /** What it says to everybody but the first officer, when only he has the controls (the drone). */
  mate: z.string().optional(),
  /** What dispatch says when the player is stuck on it, in plain words (defaults to `text`). */
  nudge: z.string().optional(),
  done: ConditionSchema,
  failed: ConditionSchema.optional(),
  /** Optional objectives are shown but never count as failed when the call ends. */
  optional: z.boolean().optional(),
  /** Kept off the list until this flag is up, and then the one to do now, before any other. */
  now: z.string().optional(),
});
export type Objective = z.infer<typeof ObjectiveSchema>;
export const TriggerSchema = z.object({
  id: z.string(),
  when: ConditionSchema,
  do: z.array(ActionSchema).min(1),
});
export type Trigger = z.infer<typeof TriggerSchema>;

export const CIVILIAN_BEHAVIORS = ['calm', 'panic', 'freeze', 'film', 'refuse'] as const;
const CivBehaviorS = z.enum(CIVILIAN_BEHAVIORS);
export type CivilianBehavior = z.infer<typeof CivBehaviorS>;
const HexS = z.number().int().min(0).max(0xffffff);
/** The long guns a suspect can bring: a shotgun, a rifle, and a belt-fed one. */
export const BIG_GUNS = ['shotgun', 'rifle', 'lmg'] as const;
const BigGunS = z.enum(BIG_GUNS);
export type BigGun = z.infer<typeof BigGunS>;
/** What a person wears (plan C8): all optional, rolled from the seed when a call does not say. */
const WearS = {
  outfit: z.enum(OUTFITS).optional(),
  build: z.enum(BUILDS).optional(),
  hat: z.enum(HATS).optional(),
  glasses: z.boolean().optional(),
  hairdo: z.enum(HAIRDOS).optional(),
  /** Lines round the eyes and mouth. */
  old: z.boolean().optional(),
  /** No shoes on. Flip-flops go on top with `wear`. */
  barefoot: z.boolean().optional(),
  /** In our uniform: another officer who is only there to talk (an acting part, not a partner). */
  vest: z.boolean().optional(),
  /** Man or woman; missing on a bystander: rolled from the seed. */
  sex: z.enum(SEXES).optional(),
};
/**
 * A bystander, victim or witness. How they act is rolled from `odds` (or pinned to `asHappened`):
 * calm (does what you say), panic (runs for the exit when things get loud), freeze (hands up, stays
 * put), film (records you, slow to leave), refuse (argues, won't leave until told several times).
 */
export const CivilianSchema = z.object({
  id: z.string(),
  /** Shown in captions and the review ("Neighbor", "Caller"). */
  name: z.string(),
  /** Man or woman, when the call's words say so ("Troy's Mom"); otherwise rolled from the seed. */
  sex: z.enum(SEXES).optional(),
  /** Level point they start at, and the one they walk to when told to leave. */
  start: z.string(),
  exit: z.string(),
  odds: z
    .partialRecord(CivBehaviorS, z.number().min(0))
    .refine((o) => Math.abs(Object.values(o).reduce((a, b) => a + b, 0) - 1) < 1e-6, 'odds must sum to 1'),
  asHappened: CivBehaviorS,
  look: z.object({ skin: HexS, top: HexS, bottom: HexS, hair: HexS, ...WearS }).optional(),
  /** Only there when this twist was rolled for the run (default: always there). */
  twist: TwistIdS.optional(),
  /** Not at the call yet, and too far off to be scared by any of it, until this flag is up. */
  until: z.string().optional(),
  /** What they say when idle, instead of the stock lines for their behavior. */
  say: z.array(z.string()).min(1).optional(),
  /**
   * A comic walk-on: turns up with this chance (0-1) on a run that rolls twists, decided from the
   * seed alone. `gag` is the line the call's log gives when they arrive. List these last, so a
   * call without them keeps every other civilian in the same place.
   */
  chance: z.number().min(0).max(1).optional(),
  gag: z.string().optional(),
  /** In the pile round a `brawlWith` fight, swinging this (see `driver/pile.ts`), with this on their head. */
  brawls: z.enum(['bigFish', 'foldingChair', 'trafficCone']).optional(),
  cap: z.string().startsWith('hat:').optional(),
});
export type CivilianDef = z.infer<typeof CivilianSchema>;

/** Ways a call can end well, for the "resolved without force" bonus (see `GradingSchema`). */
export const GOOD_ENDINGS = ['cuffed', 'aided', 'ems', 'talked', 'warned', 'ticketed'] as const;
/** The review lines whose wording a call can replace. */
export const GRADING_WORDS = [
  'explained',
  'notExplained',
  'weapons',
  'searched',
  'notSearched',
  'resolved',
] as const;
/**
 * How the review grades this call; the traffic-stop rubric applies to anything left out.
 * A procedure item set to false is neither rewarded nor penalised.
 */
export const GradingSchema = z.object({
  procedure: z
    .object({
      explain: z.boolean().optional(),
      weapons: z.boolean().optional(),
      search: z.boolean().optional(),
    })
    .strict()
    .optional(),
  /** Replacement review lines (default: the traffic-stop wording). */
  wording: z.partialRecord(z.enum(GRADING_WORDS), z.string()).optional(),
  /**
   * Endings that earn the no-force bonus, when no round was fired (default: cuffed). cuffed; aided
   * (first aid given); ems (E.M.S. called); talked (the call was cleared with no force, no escape
   * and nobody hurt); warned / ticketed (a traffic stop let off with a warning or a citation).
   */
  goodEndings: z.array(z.enum(GOOD_ENDINGS)).min(1).optional(),
  /** Extra review lines: points when the event happened (or, with `absent`, when it never did). */
  extras: z
    .array(
      z
        .object({
          event: z.enum(SIM_EVENT_TYPES),
          where: z.record(z.string(), Prim).optional(),
          absent: z.boolean().optional(),
          text: z.string(),
          pts: z.number().int().min(-50).max(50),
        })
        .strict(),
    )
    .optional(),
});
export type Grading = z.infer<typeof GradingSchema>;

/**
 * One step of the ride-along tutorial: the Sergeant says `say` (also the caption's long form) and the
 * HUD shows `caption` until `done` holds. `{talk}`-style words in the text become the player's own keys
 * (talk, light, notes, use, codeFour, reload, and `{move}` for the four walking keys).
 */
export const TutorialStepSchema = z.object({
  id: z.string(),
  /** Short instruction on screen. */
  caption: z.string(),
  /** What the Sergeant says out loud. */
  say: z.string(),
  done: ConditionSchema,
  /** Seconds the step stays up before it can finish (default 1.5), so it is read. */
  hold: z.number().min(0).optional(),
});
export type TutorialStep = z.infer<typeof TutorialStepSchema>;

/** Shootout personalities: the default hides and peeks; a rusher charges; a holdout never gives ground. */
export const SHOOTER_STYLES = ['rusher', 'holdout'] as const;
const ShooterStyleS = z.enum(SHOOTER_STYLES);

/** What there is to do for more officers than the talk keeps busy (sim `crew.ts`, docs/scenes.md). */
export const CrewSchema = z
  .object({
    /**
     * A fight that takes every officer there is: each has to pull somebody out of it ("driver" or a bystander's
     * id) and stay with him. `label`: on the use key; `off`: what he says to that; `back`: when he is let go of.
     */
    pull: z
      .record(z.string(), z.object({ label: z.string().max(40), off: z.string(), back: z.string() }).strict())
      .optional(),
    /**
     * The flag that says the case is settled: until then the suspect waits between the talks, as long as
     * somebody (with two officers or more) stays anywhere near him.
     */
    until: z.string().optional(),
    /** Who is sure to walk in with the third officer, the fourth...: a bystander's id, or `any` shared walk-on. */
    strangers: z.array(z.string()).max(3).optional(),
    /** Pieces of the stage an officer can pick up: raises the flag `id`, which a scene's choice asks for. */
    finds: z
      .array(
        z
          .object({
            id: z.string(),
            piece: z.string(),
            label: z.string().max(40),
            text: z.string(),
            /** Only looked at: it stays where it is. */
            stays: z.literal(true).optional(),
            /** For something wide: how near its middle is near enough (m). */
            reach: z.number().optional(),
          })
          .strict(),
      )
      .optional(),
    /**
     * People who try to walk out, one at a time, with three officers or more. `caught`: what they say each time
     * somebody is in the way (after the last they stay). `gone`: what is said when one gets out.
     */
    sneaks: z
      .array(
        z
          .object({
            who: z.string(),
            /** Not before this flag (the robbery is over, the smoke is up). */
            after: z.string().optional(),
            caught: z.array(z.string()).min(1),
            gone: z.object({ who: z.string(), text: z.string() }).strict().optional(),
          })
          .strict(),
      )
      .optional(),
  })
  .strict();

export const IncidentSchema = z
  .object({
    id: z.string(),
    /** Set by the call generator: the call this one was built from (see generator.ts). */
    from: z.string().optional(),
    /** false keeps the shared walk-on bystanders off this call. */
    walkOns: z.boolean().optional(),
    title: z.string(),
    /** Order on the mission select (Mission 01, 02...). */
    mission: z.number().int().positive(),
    /** Scripted steps that teach the controls (the ride-along). Such a call is kept out of the call list and patrol shifts. */
    tutorial: z.array(TutorialStepSchema).min(1).optional(),
    /** A story call for the case board: kept off the call list, patrol shifts and the co-op list of ordinary calls. */
    case: CaseSchema.optional(),
    /**
     * Named endings of an everyday call, found the same way as a case's: the first that fits. The
     * review shows the one found and how many of them the player has found, so a call played again
     * has something new to chase. Not inherited by calls built on this one.
     */
    endings: z.array(EndingSchema).min(3).optional(),
    /**
     * The shift times this call fits (its narration names a time, its lines say "tonight"). A patrol
     * shift only sends it then; left out, any time.
     */
    when: WHEN.optional(),
    /**
     * Whether a long gun from the trunk fits this call (plan 08, step L6): `warranted` for a reported
     * gun, shots fired or a barricade. On an `unwarranted` call, bringing one costs points and spooks people.
     */
    longGun: z.enum(['warranted', 'unwarranted']).optional(),
    /**
     * Plan 13 step 7: armed suspects with guns fight from cover (see `driver/shootout.ts`). `later`: nobody
     * starts it, but the first gun drawn or fired sets off everyone who came to fight.
     */
    shootout: z.union([z.boolean(), z.literal('later')]).optional(),
    /** The kind of place the call needs; any level site tagged with it can host the call. */
    site: z.object({ kind: z.string() }),
    /** How the scene is dressed and what people are doing in it (see stage.ts). Not inherited by calls built on this one. */
    stage: StageSchema.optional(),
    /** Jobs for a third and a fourth officer. Not inherited. */
    crew: CrewSchema.optional(),
    /**
     * The stopped car can leave (see sim `stopCar.ts`): it and the patrol car behind it are real cars on
     * this call. `routes`: the ways a scene can send it (`{ "drive": "name" }`), as points along the road
     * from where it is parked, or `ahead`: straight on for that many metres at up to `top` m/s, wherever it
     * was stopped (with `away` he is gone after 45 m, and so is the call). With only `ahead` routes the
     * cars stay part of the scenery until it moves. `half`: half its width and length, if it isn't a sedan.
     */
    stopCar: z
      .object({
        routes: z.record(
          z.string(),
          z.union([
            z.array(XZ).min(2),
            z
              .object({
                ahead: z.number().positive(),
                top: z.number().positive(),
                away: z.literal(true).optional(),
              })
              .strict(),
          ]),
        ),
        half: XZ.optional(),
      })
      .strict()
      .optional(),
    /**
     * Something that comes through once when a scene says so (`{ "pass": true }`): the rail truck. It goes
     * in a straight line at `top` m/s and stops for anyone in its way. Flag `passed` after `clear` metres.
     */
    passing: z
      .object({ from: XZ, to: XZ, top: z.number().positive(), clear: z.number().positive() })
      .strict()
      .optional(),
    /**
     * The officer's patrol car is a real car at the level's `patrolCar` point, standing at `yaw` with its
     * lights on: somebody in cuffs can be put in the back of it (`{ "do": "load" }`).
     */
    unitCar: z.object({ yaw: z.number() }).strict().optional(),
    /**
     * Raccoons (see sim `critters.ts`): `count` in the whole call, `up` at most at once. They sit round the
     * `spots` until the call raises the flag `flood` or one is hurt, then more run in at `from`. The flag
     * `kibble` drops food by the main person; `goHome` sends them off for good. `raccoonsDone` is raised
     * when the last one is dead. `big`: how many are old males with no tail. `carYaw`: how the patrol car
     * stands at the level's `patrolCar` point.
     */
    critters: z
      .object({
        count: z.number().int().min(1).max(150),
        up: z.number().int().min(1).max(70),
        spots: z.array(XZ.extend({ r: z.number().positive(), n: z.number().int().min(1) })).min(1),
        from: z.array(XZ).min(1),
        big: z.number().int().min(0).optional(),
        carYaw: z.number().optional(),
      })
      .strict()
      .optional(),
    /**
     * Waves of drones after a building (see sim `swarm.ts`). `targets` are what they fly into, `from` where they
     * come from, `waves` how many of each kind and how many are up at once. The camera flies in for `open` seconds,
     * then the flag `arrived` goes up. The flag `ready` starts the next wave (it comes by itself after a while).
     * Raised: `swarmOn` while a wave is up, `clear1`, `clear2`..., `swarmDone` after the last, `dataDown` when the
     * building has had enough. Listened to: `giveRifle`, `giveShotgun`, `gens`, `townPower`, `deluge`, `unplug`.
     */
    swarm: z
      .object({
        open: z.number().min(0),
        targets: z
          .array(
            z
              .object({
                id: z.string(),
                kind: z.enum(['generator', 'chiller', 'tank']),
                at: Vec3S,
              })
              .strict(),
          )
          .min(1),
        from: z.array(XZ).min(1),
        waves: z
          .array(
            z
              .object({
                racer: z.number().int().min(0),
                bomber: z.number().int().min(0).optional(),
                boss: z.number().int().min(0).optional(),
                up: z.number().int().min(1).max(16),
                from: z.array(z.number().int().min(0)).min(1),
              })
              .strict(),
          )
          .min(1),
      })
      .strict()
      .optional(),
    /**
     * The officer starts at his car and puts the drone goggles on (see sim `fpv.ts`; `open`: the words on the screen
     * and what is said meanwhile): a set flight round two runners, then the
     * player flies it (in co-op every officer has one, and it gets harder). The runners are the main suspect and the first extra, both on foot and unarmed.
     * `tour`: lines at set seconds of the first flight. The rest are said when their moment comes, in any
     * order. `loot`: what each has in the bag, a piece falls out at every close pass. Flags raised:
     * `fpvFly` (your turn), `fpvDone` (goggles off), `droneLost`, `drones3`, `allDropped`, `bothNetted`, `batteryDead`.
     */
    fpv: z
      .object({
        open: z
          .object({
            title: z.string(),
            sub: z.string(),
            lines: z.array(
              z.object({ at: z.number(), who: z.enum(['officer', 'dispatch']), text: z.string() }).strict(),
            ),
          })
          .strict(),
        tour: z.array(
          z
            .object({
              at: z.number(),
              who: z.enum(['officer', 'dispatch', 'driver', 'extra1']),
              text: z.string(),
            })
            .strict(),
        ),
        swipe: z.object({ driver: z.array(z.string()).min(1), extra1: z.array(z.string()).min(1) }).strict(),
        hide: z.object({ driver: z.array(z.string()).min(1), extra1: z.array(z.string()).min(1) }).strict(),
        swat: z.object({ driver: z.array(z.string()).min(1), extra1: z.array(z.string()).min(1) }).strict(),
        netted: z.object({ driver: z.array(z.string()).min(1), extra1: z.array(z.string()).min(1) }).strict(),
        help: z.object({ driver: z.array(z.string()).min(1), extra1: z.array(z.string()).min(1) }).strict(),
        haul: z.object({ driver: z.array(z.string()).min(1), extra1: z.array(z.string()).min(1) }).strict(),
        unwind: z.object({ driver: z.array(z.string()).min(1), extra1: z.array(z.string()).min(1) }).strict(),
        legs: z.object({ driver: z.array(z.string()).min(1), extra1: z.array(z.string()).min(1) }).strict(),
        boot: z.object({ driver: z.array(z.string()).min(1), extra1: z.array(z.string()).min(1) }).strict(),
        hood: z.object({ driver: z.array(z.string()).min(1), extra1: z.array(z.string()).min(1) }).strict(),
        hug: z.object({ driver: z.array(z.string()).min(1), extra1: z.array(z.string()).min(1) }).strict(),
        statue: z.object({ driver: z.array(z.string()).min(1), extra1: z.array(z.string()).min(1) }).strict(),
        shield: z.object({ driver: z.array(z.string()).min(1), extra1: z.array(z.string()).min(1) }).strict(),
        up: z.object({ driver: z.array(z.string()).min(1), extra1: z.array(z.string()).min(1) }).strict(),
        sneak: z.object({ driver: z.array(z.string()).min(1), extra1: z.array(z.string()).min(1) }).strict(),
        /** Co-op: they run different ways. */
        split: z.object({ driver: z.array(z.string()).min(1), extra1: z.array(z.string()).min(1) }).strict(),
        /** Co-op: an officer whose drone just met another officer's. */
        clash: z.array(z.string()).min(1),
        net: z.array(z.string()).min(1),
        crash: z.array(z.string()).min(1),
        spare: z.array(z.string()).min(1),
        done: z
          .object({ dropped: z.array(z.string()), battery: z.array(z.string()), netted: z.array(z.string()) })
          .strict(),
        loot: z.object({ driver: z.array(z.string()).min(1), extra1: z.array(z.string()).min(1) }).strict(),
      })
      .strict()
      .optional(),
    /** Where the call is, as the officer says it on the radio ("Route 9", "Alder Court 3B"). */
    place: z.string().optional(),
    /** Local time the call starts, "HH:MM:SS", for the camera clock and narration (default 02:14:07). */
    clock: z
      .string()
      .regex(/^\d{1,2}:\d{2}(:\d{2})?$/)
      .optional(),
    /** The hand-built level the story mission plays in. */
    level: z.string(),
    /**
     * Sky, fog and light for the story mission when it isn't the level's own (a daytime call on a
     * night map). Patrol Shift calls keep the shift's sky.
     */
    env: EnvS.optional(),
    /** The briefing card: call details rows, and the one-line caption on the incident video's title card. */
    briefing: z.object({
      rows: z.array(z.object({ k: z.string(), v: z.string() })).min(1),
      caption: z.string(),
    }),
    roles: z.object({
      /**
       * The call's main suspect. `seat`: point they start at (default `driverSeat`).
       * `onFoot`: starts standing at that point instead of sitting in a car (no exit, no car orders).
       */
      driver: z.object({
        exitAfter: Range,
        /** The driver stays seated until ordered out (or a twist makes them): the exit timer and walking up don't. */
        staysInCar: z.boolean().optional(),
        seat: z.string().optional(),
        onFoot: z.boolean().optional(),
        /** Caption and review name for the suspect (default "Driver"). */
        label: z.string().optional(),
        /** Level point a fleeing suspect runs for, around walls; reaching it is an escape. */
        fleeTo: z.string().optional(),
        /** A short bolt: after running this many metres he stops, out of breath, hands up (the ride-along). */
        boltFor: z.number().positive().optional(),
        /** On-foot suspects only: the call's beats start when he first sees the officer, not at the start. */
        onSight: z.boolean().optional(),
        /** Dispatch line when the suspect gets away. */
        escapeRadio: z.string().optional(),
        /** Starts hurt on the floor at his point (an on-foot role): he needs first aid and E.M.S. */
        startsDown: z.boolean().optional(),
        /** Starts slumped at the wheel; by intent: flee = overdose, comply = drunk, fight = startled. */
        slumped: z.boolean().optional(),
        /** On foot: already fighting this civilian when the call starts, until the officer breaks it up. */
        brawlWith: z.string().optional(),
        /** How he fights a shootout (see `driver/shootout.ts`): `rusher` charges, `holdout` never leaves cover. */
        style: ShooterStyleS.optional(),
        /** How he reads when the call starts (a story call sets it; otherwise it is rolled). */
        temper: TemperS.optional(),
        /** What the call says about how he looks (the dispatcher's "grey hoodie"); the rest is rolled fresh each run. */
        look: z
          .object({ skin: HexS, top: HexS, bottom: HexS, hair: HexS, ...WearS })
          .partial()
          .optional(),
      }),
      /**
       * More suspects on the same call, each on foot at their own level point. They use the main
       * suspect's lines and AI; orders go to whichever one the officer is facing. `intents`: their own
       * odds (default the call's); `unarmed`: reaches for a phone, never a weapon.
       */
      extras: z
        .array(
          z.object({
            start: z.string(),
            label: z.string(),
            intents: z
              .object({ fight: z.number().min(0), comply: z.number().min(0), flee: z.number().min(0) })
              .refine((o) => Math.abs(o.fight + o.comply + o.flee - 1) < 1e-6, 'intent odds must sum to 1')
              .optional(),
            asHappened: Intent.optional(),
            unarmed: z.boolean().optional(),
            /** The big gun he brought. With `hold` in his stage he has it out from the start. */
            gun: BigGunS.optional(),
            /** How he fights a shootout: `rusher` charges in the open, `holdout` digs in and never advances. */
            style: ShooterStyleS.optional(),
            temper: TemperS.optional(),
            /** Level point he runs for when fleeing (default the main suspect's). */
            fleeTo: z.string().optional(),
            look: z
              .object({ skin: z.number(), top: z.number(), bottom: z.number(), hair: z.number(), ...WearS })
              .optional(),
          }),
        )
        .max(3)
        .optional(),
      /** `start`: level point the officer starts at (default `playerStart`). */
      officer: z.object({ start: z.string().optional() }).optional(),
    }),
    intents: z
      .object({ fight: z.number().min(0), comply: z.number().min(0), flee: z.number().min(0) })
      .refine((o) => Math.abs(o.fight + o.comply + o.flee - 1) < 1e-6, 'intent odds must sum to 1'),
    asHappened: z.object({ intent: Intent, twists: z.array(TwistIdS).optional() }),
    /** Ways the call can go sideways; up to `maxTwists` are rolled secretly at the start. */
    twists: z
      .array(z.object({ id: TwistIdS, odds: z.number().min(0).max(1), intents: z.array(Intent) }))
      .optional(),
    maxTwists: z.number().int().min(0).optional(),
    /** Doors (by id, building prefix not needed) that start locked while this call runs. */
    lockedDoors: z.array(z.string()).optional(),
    /** Doors that swing shut again unless somebody holds them or puts a wedge under them. */
    stickyDoors: z.array(z.string()).optional(),
    /** The doors he can run out of: he takes the one the officer he knows about is not at (`headedOff.ts`). */
    waysOut: z.array(z.string()).min(2).optional(),
    beats: z.array(
      z.object({
        id: z.literal('reach'),
        after: Range,
        requires: z.object({ states: z.array(z.string()), maxCompliance: z.number() }),
      }),
    ),
    reachItem: z.object({
      fight: z.enum(['gun', 'knife', 'phone']),
      comply: z.literal('phone'),
      flee: z.literal('phone'),
    }),
    dispatch: z.array(z.object({ at: z.number(), text: z.string() })),
    /** Questions and radio calls offered on the wheel for this call (default: all). */
    /** What the officer says for a wheel command on this call, by command id (others keep their usual words). */
    commandText: z.record(z.string(), z.string()).optional(),
    /** What dispatch says back for a radio call, where this call has its own answer (plate, plateLie). */
    radioText: z.partialRecord(z.enum(['plate', 'plateLie']), z.string()).optional(),
    /** The suspect's lines for this call, by moment (any left out use the traffic-stop lines on the traffic stop, plain ones elsewhere). */
    lines: z
      .partialRecord(
        z.enum([
          'agit',
          'gunOut',
          'reach',
          'recording',
          'stall',
          'refuse',
          'yelled',
          'calmOk',
          'calmMeh',
          'explainOk',
          'explainNo',
        ]),
        z.array(z.string()).min(1),
      )
      .optional(),
    /**
     * What each person yells when force is used on them, by their id in the call ('driver', 'extra1' or a
     * bystander's), or 'type:nervous' for a driver of that personality. Anyone or anything left out uses
     * the shared yelps. Not inherited.
     */
    pain: z.record(z.string(), z.partialRecord(z.enum(PAIN_KINDS), z.array(z.string()).min(1))).optional(),
    talk: z.array(z.enum(TALK_IDS)).min(1).optional(),
    radio: z.array(z.enum(RADIO_IDS)).min(1).optional(),
    /** Other people at the call. */
    civilians: z.array(CivilianSchema).optional(),
    /** What the officer is asked to do; shown on the HUD and graded on the review. */
    objectives: z.array(ObjectiveSchema).optional(),
    /** Scripted reactions: when the condition first holds, run the actions once. */
    triggers: z.array(TriggerSchema).optional(),
    /** How the review grades this call (default: the traffic-stop rubric). */
    grading: GradingSchema.optional(),
    /** The suspect's story and this call's own questions (see docs/dialogue.md). */
    story: StorySchema.optional(),
    /** The driver gets a rolled personality (content/dialogue/personalities.json), a traffic stop for now. */
    personalities: z.boolean().optional(),
    /**
     * Conversations that play in order, with choices (see scene.ts and docs/scenes.md). Each plays once,
     * one at a time, the first in the list whose moment has come. Not inherited by calls built on this one.
     */
    scenes: z.array(SceneSchema).min(1).optional(),
    /**
     * The suspect throws a fistful of powder in the officer's face and the rest of the call is a trip:
     * warped colours, everyone with a big head (sim/src/trip.ts). He does it to an officer within `range`
     * metres and in plain view for `after_s` seconds, saying one of `throw`; `after` is what gets said
     * once it has landed, `at` seconds later. Not inherited by calls built on this one.
     */
    trip: z
      .object({
        range: z.number().positive(),
        after_s: z.number().nonnegative(),
        throw: z
          .array(
            z.object({ say: z.object({ who: z.literal('driver'), text: z.string() }).strict() }).strict(),
          )
          .min(1),
        after: z
          .array(
            z
              .object({
                at: z.number().nonnegative(),
                say: z.object({ who: z.enum(['driver', 'officer']), text: z.string() }).strict(),
              })
              .strict(),
          )
          .optional(),
      })
      .strict()
      .optional(),
    /** Real Calls only (content/real): the card on their own screen. */
    real: z
      .object({
        /** One or two plain sentences. */
        blurb: z.string(),
        /** What it was rebuilt from, in general words: never a name, a place or a link to a person. */
        basis: z.string(),
        /** Made up to try the machinery, not rebuilt from a video. */
        practice: z.literal(true).optional(),
      })
      .optional(),
    /**
     * A call that is not a comedy: what the review, the video and the paper say in place of the stock
     * jokes, by how the main suspect ended up (dead, hurt, in custody, or none of those).
     */
    serious: z
      .object({
        /** What the video and the review call him ("man" reads as "the man"). */
        noun: z.string().min(1),
        /** What became of him. */
        fates: z
          .object({
            dead: z.string().min(1),
            hurt: z.string().min(1),
            held: z.string().min(1),
            free: z.string().min(1),
          })
          .strict(),
        /** The department's version; `bystander`: somebody else was hit. */
        cover: z
          .object({
            dead: z.string().min(1),
            hurt: z.string().min(1),
            held: z.string().min(1),
            free: z.string().min(1),
            bystander: z.string().min(1),
          })
          .strict(),
        /** The paper: a headline and the line under it. */
        news: z
          .object({
            dead: z.tuple([z.string().min(1), z.string().min(1)]),
            hurt: z.tuple([z.string().min(1), z.string().min(1)]),
            held: z.tuple([z.string().min(1), z.string().min(1)]),
            free: z.tuple([z.string().min(1), z.string().min(1)]),
          })
          .strict(),
      })
      .strict()
      .optional(),
    intro: z.string(),
  })
  .superRefine((inc, ctx) => {
    const has = (id: string) => !!inc.civilians?.some((c) => c.id === id);
    const missing = [
      ...(inc.crew?.strangers ?? []).filter((id) => id !== 'any' && !has(id)),
      ...(inc.crew?.sneaks ?? [])
        .flatMap((s) => [s.who, ...(s.gone ? [s.gone.who] : [])])
        .filter((id) => !has(id)),
      ...(inc.crew?.finds ?? [])
        .map((f) => f.piece)
        .filter((p) => !inc.stage?.pieces?.some((x) => x.id === p)),
    ];
    for (const id of missing)
      ctx.addIssue({ code: 'custom', message: `crew: there is no "${id}" on this call` });
    const people = sceneCast(inc);
    for (const s of inc.scenes ?? []) {
      const names = [
        s.with,
        ...s.nodes.flatMap((n) => n.steps.flatMap((st) => ('say' in st ? [st.who] : []))),
      ];
      for (const who of new Set(names))
        if (who !== undefined && !people.includes(who) && !(isPhoneVoice(who) && who !== s.with))
          ctx.addIssue({ code: 'custom', message: `scene ${s.id}: nobody here is called "${who}"` });
    }
  });

/** Everyone who can speak in a call's scenes. */
export const sceneCast = (inc: {
  civilians?: { id: string }[] | undefined;
  roles: { extras?: unknown[] | undefined };
}): string[] => [
  'officer',
  'driver',
  'dispatch',
  'unit14',
  ...(inc.roles.extras ?? []).map((_, i) => `extra${i + 1}`),
  ...(inc.civilians ?? []).map((c) => c.id),
];

export const RagdollStyleSchema = z.object({
  impulse: z.number(),
  gravity: z.number(),
  damping: z.number(),
  limitLoose: z.number(),
  bounce: z.number(),
  spin: z.number(),
  twitch: z.number(),
  stiffDuration: z.number(),
  maxSpeed: z.number(),
  /** Chance (0-1) that a hit gets an over-the-top reaction. */
  dramaChance: z.number().min(0).max(1),
  /** Impulse multiplier for an over-the-top reaction. */
  dramaBoost: z.number().min(1),
});

export const RagdollStylesSchema = z.object({
  realistic: RagdollStyleSchema,
  floppy: RagdollStyleSchema,
  ridiculous: RagdollStyleSchema,
});

const Pair = z.tuple([z.number(), z.number()]);
/** Weapon and equipment numbers, as data (content/equipment/*.json). */
export const EquipmentSchema = z.object({
  pistol: z.object({
    magSize: z.number().int().positive(),
    mags: z.number().int().min(0),
    fireInterval: z.number().positive(),
    reloadTime: z.number().positive(),
    reloadReadyAt: z.number().positive(),
    spreadHip: z.number().min(0),
    spreadAim: z.number().min(0),
    spreadMove: z.number().min(0),
    range: z.number().positive(),
    damage: z.object({ head: z.number(), torso: z.number(), arm: z.number(), leg: z.number() }),
  }),
  taser: z.object({
    spareCartridges: z.number().int().min(0),
    range: z.number().positive(),
    fireInterval: z.number().positive(),
    reloadTime: z.number().positive(),
    reloadReadyAt: z.number().positive(),
    tasedFor: z.number().positive(),
  }),
  /** Pepper spray: a short cone, a few bursts, and it settles a suspect down (see combat.ts). */
  pepper: z.object({
    charges: z.number().int().min(1),
    range: z.number().positive(),
    /** Half-angle of the cone, in radians. */
    cone: z.number().positive(),
    fireInterval: z.number().positive(),
  }),
  /**
   * Long guns from the cruiser's trunk (plan 08, part L). Numbers only for now: step L1 writes them
   * down, L3 to L5 make the guns use them. Optional so older equipment files still load.
   */
  beanbag: z
    .object({
      shells: z.number().int().positive(),
      spareShells: z.number().int().min(0),
      /** Pump between shots. */
      fireInterval: z.number().positive(),
      /** One shell loads in this long. */
      shellTime: z.number().positive(),
      spread: z.number().min(0),
      range: z.number().positive(),
      /** A torso hit inside this distance puts a standing person on the ground; past it, a stagger. */
      knockDownRange: z.number().positive(),
      /** Seconds on the ground after a knock-down. */
      downFor: z.number().positive(),
      /** A head hit is a serious injury (graded as one); body hits never do damage. */
      headDamage: z.number().min(0),
    })
    .optional(),
  shotgun: z
    .object({
      shells: z.number().int().positive(),
      spareShells: z.number().int().min(0),
      fireInterval: z.number().positive(),
      shellTime: z.number().positive(),
      pellets: z.number().int().positive(),
      /** Half-angle of the pellet cone, in radians. */
      cone: z.number().positive(),
      range: z.number().positive(),
      /** Per pellet. */
      damage: z.object({ head: z.number(), torso: z.number(), arm: z.number(), leg: z.number() }),
      /** Full damage inside the first distance, falling to `farScale` at the second. */
      falloff: z.tuple([z.number().positive(), z.number().positive()]),
      farScale: z.number().min(0).max(1),
      /** Limbs can come off inside this distance (step L8). */
      limbRange: z.number().positive(),
    })
    .optional(),
  rifle: z
    .object({
      magSize: z.number().int().positive(),
      mags: z.number().int().min(0),
      fireInterval: z.number().positive(),
      reloadTime: z.number().positive(),
      reloadReadyAt: z.number().positive(),
      spreadHip: z.number().min(0),
      spreadAim: z.number().min(0),
      spreadMove: z.number().min(0),
      range: z.number().positive(),
      damage: z.object({ head: z.number(), torso: z.number(), arm: z.number(), leg: z.number() }),
      /** Goes through thin things: what it passes, how many, and how much damage is left after each. */
      pierce: z.object({
        tags: z.array(z.string()).min(1),
        max: z.number().int().min(0),
        keep: z.number().min(0).max(1),
      }),
    })
    .optional(),
  suspectPistol: z.object({
    damage: Pair,
    fireInterval: Pair,
    baseHit: z.number(),
    hitFalloff: z.number(),
    movingPenalty: z.number(),
    crouchPenalty: z.number(),
    hitRange: Pair,
  }),
});
export type Equipment = z.infer<typeof EquipmentSchema>;

export type RagdollStyle = z.infer<typeof RagdollStyleSchema>;
export type RagdollStyleName = keyof z.infer<typeof RagdollStylesSchema>;
export type Aabb2 = z.infer<typeof Aabb2S>;
export type Box = z.infer<typeof BoxS>;
export type Prop = z.infer<typeof PropS>;
export type Level = z.infer<typeof LevelSchema>;
export type Incident = z.infer<typeof IncidentSchema>;
export type Site = NonNullable<Level['sites']>[number];
export type Intent = z.infer<typeof Intent>;
