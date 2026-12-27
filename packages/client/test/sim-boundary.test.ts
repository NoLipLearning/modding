import { describe, expect, test } from 'vitest';

/**
 * Co-op readiness: the client only reads sim state. It may create a world and step it with
 * inputs; everything else it uses from the sim must be read-only. That way a host can own the
 * sim and every player's screen is just a view of it.
 */
const SOURCES = import.meta.glob<string>('../src/**/*.ts', { query: '?raw', import: 'default', eager: true });

/**
 * Sim values the client may use: constants, pure queries, and the ways in (create and step a solo
 * call; on a co-op call, build the server's world and step it with the server's ticks).
 */
const ALLOWED = new Set([
  // Read-only: writes a pose down as a list of joint angles.
  'pose',
  // Read-only: what is all over the lens, read from the events.
  'muckAt',
  // Read-only: the shotgun's numbers, for the ring that shows its spread.
  'shotgunStats',
  // Read-only: where the hydrants and fruit stands are, and how long a broken one runs.
  'kerbsides',
  'MESS',
  'STAND_HALF',
  // Read-only: acting out a scene (places, roles, who is who, whether everybody said yes).
  'ACT_ROLES',
  'ACT_S',
  'ACT_SPOTS',
  'actRole',
  'actRolling',
  'actSpot',
  'actWaiting',
  // Read-only: where each car's windows are, which body a car is drawn with, and the name a parked car's glass goes by.
  'GLAZING',
  'PANES',
  'carTypeFor',
  'hash',
  'parkedKey',
  // Read-only: the cruiser a repair is for, whether it needs one, how worn is worn, and who is nearly out of ammo.
  'fleetCar',
  'needsFix',
  'WEAR_SMOKE',
  'WEAR_BAD',
  'lowOnAmmo',
  // Read-only: what the AI partner is called (he has his own voice in the video).
  'BACKUP_NAME',
  // Read-only: how big hands are, and the arms of somebody at a steering wheel.
  'HAND_SIZE',
  'AT_WHEEL',
  // Read-only: how many firefighters there are, their sexes and poses, the engine's size, and where a jet of water is.
  'FIRE_CREW',
  'FIRE_SEX',
  'crewPose',
  // Read-only: the pose of somebody belted onto the stretcher, and where a car's doors are.
  'ON_COT',
  'doorsOf',
  // Read-only: how far a fire's smoke reaches.
  'smokeReach',
  'THROW_AT',
  'ENGINE_HALF',
  'AMBULANCE_HALF',
  'jetAt',
  'GRAVITY',
  // Read-only: is the grill call's powder working (warped colours and big heads).
  'tripping',
  // Read-only: is a real call's scene playing, and which choices are open (to hide key hints while people talk).
  'sceneHasCall',
  // Read-only: a car's metal, a push out of it for a point the client owns, and the fastest an animal is thrown up.
  'ballOnCar',
  'carSolid',
  'UP_MOST',
  // Read-only: how many raccoons are left, and how their numbers are packed in a frame.
  'crittersLeft',
  // Read-only: what a drone costs, when the first flight may be skipped, and the drone between two frames.
  'FPV_PRICE',
  'FPV_SKIP_AFTER',
  // Read-only: how long its battery lasts, when the opening may be skipped, and the pilot's moves with his goggles.
  'FPV_BATTERY_S',
  'FPV_OPEN_SKIP',
  'FPV_GOGGLES_ON',
  // Read-only: which body each bystander is drawn on when strangers walk in later.
  'inPictureOrder',
  // Read-only: how the drones of a swarm are packed in a frame, their names, and whether a wave is up.
  'SWARM_STRIDE',
  'swarmBetween',
  'swarmUp',
  'droneName',
  'fpvPilotPose',
  'fpvBetween',
  // Read-only: which officers fly a drone, and the chase as one of them sees it.
  'fpvOf',
  'fpvPilot',
  // Read-only: is the drone up.
  'fpvFlying',
  'CRITTER_POSE',
  'CRITTER_STRIDE',
  // Read-only: which passer-by voice a walker talks with (their slot name).
  'streetSlot',
  'sceneAhead',
  'sceneChoices',
  'choicesFor',
  'CLING',
  // Read-only: the same choices, a little early (over the last line before them).
  'sceneOffers',
  // Read-only: where a named point is (preview/talk.ts stands the camera by it).
  'pointAt',
  // The Spike Strip mission's list of endings (read-only text, for the end report).
  'CHASE_ENDINGS',
  // Read-only: the check-in wheel's topic and choices, the back-answers on offer, and which voice says a line.
  'conversationTopic',
  'conversationTurns',
  'backAnswers',
  'voiceOf',
  // Test only (?test=1, solo): the first-hour bot turns a world into inputs. When it is stuck it
  // plays the friend who takes the mouse and moves the officer, so it never runs on a co-op call.
  'rookieBot',
  // Pure: the pose of someone sitting, pointing and so on, for the picture sheet (preview/stage.ts).
  'onTheWay',
  'posed',
  // Pure: how a medic holds themselves, for the same sheet; and the names of a pose's angles (a constant list).
  'medicPose',
  'POSE_KEYS',
  // Pure: lays a talking gesture on a pose the sheet made itself, and how long that gesture takes.
  'layBeat',
  // Pure: gestures over a pose, and the names of medics, firefighters, the handler, passers-by and officers in a frame.
  'layGestures',
  'medicWho',
  'fireWho',
  'walkerWho',
  'officerWho',
  // Read-only: which hands go with which order.
  'ORDER_HANDS',
  'HANDLER',
  'beatInfo',
  // Body proportions (constants and a pure function), so the drawn body matches the hit zones.
  'RIG',
  'hipHeight',
  // Pure: how long a step is, how long a foot stays down, and the swing of a stride on a list of pose
  // angles the view owns (gait.ts), so the drawn feet keep step with the legs the rules hit.
  'strideLength',
  'groundShare',
  'strideRate',
  'setOff',
  'swing',
  // Pure: the stumble of somebody knocked off balance, laid on a pose (unsteady.ts).
  'reelPose',
  // Pure: a limp laid on a pose (gait.ts).
  'hangArm',
  'limpPose',
  // Pure: the taser's stiff fall as a pose, and the shaking laid over it (tased.ts).
  'TASED',
  'tasedShake',
  // Plan 13: punch and shove timing constants, read by the chest camera to draw the fists.
  'PUNCH',
  'SHOVE',
  // Plan 13: builds the horde arena's list of rioter slots for the call (pure, no world).
  'hordeCivilians',
  // Pure and cached: the walking grid of a level, worked out during the drive so arriving is smooth.
  'navGrid',
  // Pure: the way around a wall, so a voice in the next room is heard through the doorway.
  'findPath',
  // Pure: how a line's own words ask to be said (a shout, a stumble).
  'inflection',
  'PERSONAS',
  // Read-only: the long-gun names, what a trunk holds, which gun H takes, and whether both hands are full.
  'LONG_GUN_NAME',
  // Read-only: the on-view moment showing now (its waypoint).
  'sightNow',
  'gunsIn',
  'nextTrunkGun',
  'trunkCar',
  'handsFull',
  'slingFirst',
  // Read-only: where a carried spike strip would land (the ghost outline).
  'stripGhost',
  // Read-only: the footage notes for things tried around the chase (the shift report lists them).
  'tryNotes',
  // Read-only: the end-of-shift awards on a crew shift (plan O9).
  'shiftAwards',
  // A number: how long the trunk lid stays up, so the car model lowers it in step with the sim.
  'PIT_TILT',
  'TRUNK_OPEN_S',
  'pursuitInfo',
  // Read-only: where the suspect's hit capsules are and where shots leave from (test hooks).
  'driverSkeleton',
  // Read-only: whether a scene has switched the camera off (now, or at a moment of the recording),
  // and which things it has put out and where.
  'sceneDark',
  'darkAt',
  'laterAt',
  'sceneProps',
  'propAt',
  // Read-only: where a suspect's body is and whose taser wires are in it, to draw the wires.
  'suspectSkeleton',
  'taserLinkOf',
  'DEFAULT_EQUIPMENT',
  'hitVolumes',
  'officerEye',
  // Pure: the case board (unlocks, endings, the player's own stamp). No world involved.
  'caseUnlocked',
  'callEnding',
  'caseEnding',
  'stampCase',
  'endingsFound',
  'endingsText',
  'casesOf',
  // Read-only: the quick lines under the crosshair (look and speak).
  'quickLines',
  'followUps',
  'louderNext',
  // Read-only: the suspect's story lines (questions, call-outs) and the notebook.
  'isAsk',
  'lineLabel',
  'micLineEnabled',
  'lineSaid',
  'lineText',
  'storyLines',
  'notedFacts',
  'vibeNote',
  'seemsNote',
  'contradicted',
  'callLooks',
  'rollLook',
  'streetLook',
  'workLook',
  // Read-only: what the people in the courthouse and the jail look like.
  'RESIDENTS',
  'lightSkin',
  'walkerId',
  'walkerIndex',
  // Read-only: a teammate's or the backup officer's call sign.
  'officerName',
  'createWorld',
  'step',
  'stepAll',
  // A Patrol Shift: made and stepped like a call, plus read-only views of where it stands.
  'createShift',
  'stepShift',
  'shiftWorld',
  'pendingCall',
  'OFFER_FOR',
  'SIGN_OFF_S',
  'restore',
  // Setting up a test call with extra officers (debug start option), before the first step.
  'addOfficer',
  // A drivable car for a test run (debug start option), before the first step.
  'newCar',
  // Traffic and pedestrians for a test run (debug start option), before the first step.
  'spawnAmbient',
  // Which seat you are in, to turn the view with the car you drive (read only).
  'seatOf',
  'seatYaw',
  'applyTick',
  // A co-op shift: stepped from the server's ticks, rebuilt from its snapshot.
  'applyShiftTick',
  'restoreShift',
  'viewAs',
  'predictOfficer',
  'toWire',
  'fromWire',
  'NET_VERSION',
  'TAKEN_OVER',
  'LONG_SHIFT_LENGTH',
  'stationAt',
  'emptyInput',
  'isFinished',
  'computeReview',
  // Read-only career maths over a finished review: XP, ranks and personnel-file entries.
  'RANKS',
  'baseXp',
  'personnelEntries',
  'rankIndex',
  'reviewXp',
  'xpProgress',
  // Read-only: the driver personalities, for the developer menu's traffic stop overrides.
  'PERSONALITIES',
  // Read-only: shift modifiers (names, the daily's seed and roll, XP lines, the rookie's call sign).
  'MODIFIERS',
  'modById',
  'modNames',
  'cleanMods',
  'dailySeed',
  'dailyMods',
  'modCallXp',
  'DAILY_BONUS_XP',
  'PARTNER',
  'toRecording',
  'driverSkeletonFromFrame',
  // Pure: the joints of a limp body, from the numbers in a frame.
  'ragdollSkeleton',
  // Pure: how somebody who is tased goes over and shakes, from the seconds in a frame.
  'TASED',
  'tasedShake',
  // Read-only: which suspect an event is about, for its caption, sound and wounds.
  'suspectAt',
  // Read-only: is a wall or closed door between the ears and a sound.
  'raycast',
  'availableOrders',
  'canAid',
  // Read-only: where the fire hose's nozzle is in the officer's hands and how it swings (Dec 25).
  'EXTINGUISHER',
  'NOZZLE',
  'nozzleFight',
  // Read-only: the wounded officer's bandage prompt and ring (plan O2).
  'BANDAGE_S',
  'cuffTantrum',
  'canBandage',
  'aidSecondsLeft',
  'canClear',
  'commandEnabled',
  'talkFor',
  'targetName',
  'radioFor',
  'radioAt',
  'RADIO_ADS',
  'RADIO_SONGS',
  'smartDefault',
  'useHint',
  'visibleCues',
  'commandTarget',
  'HEAD_Y',
  'someoneInView',
  // Read-only: what you are looking at that you can use (the glow outline).
  'allSuspects',
  'canSecure',
  'CAR_DOORS',
  'carPoint',
  'doorSegment',
  'eyeOf',
  'lineOfSight',
  // Read-only: what the officer, or a camera in the video, can really see (nothing points through walls).
  'clearView',
  'seesSuspect',
  'cameraSees',
  'clearAt',
  'targetSuspect',
  'nearestDoor',
  'reachableSeat',
  'CAM_OFF_PRESS',
  'CAM_OFF_SECONDS',
  'hasCamOff',
  'COMMANDS',
  // Pure: the review's news headline, derived from a finished review.
  'headlineFor',
  'PAPER_MOTTO',
  'DT',
  'HIT_PARTS',
  'BODY_SCALE',
  // Read-only: how high an ordinary car's roof is.
  'CAR_ROOF',
  'CAR_SEAT',
  // Read-only: the name of the call's stopped car.
  'STOP_CAR',
  'LEAN_OFFSET',
  'POSES',
  'cotLift',
  'RADIO',
  'RESTRAIN',
  'TALK',
]);

/** What a preview page (never the game) sets up for itself: fire.ts lights the fire it films, others.ts sends for an ambulance. */
const PREVIEW_ONLY: Record<string, string[]> = {
  '../src/preview/fire.ts': ['lightFire', 'doomCrew', 'setFight'],
  '../src/preview/carHit.ts': ['lightFire', 'issueCommand', 'carBlocked'],
  '../src/preview/others.ts': ['stepAll', 'lightFire', 'issueCommand'],
  '../src/preview/medics.ts': ['issueCommand', 'stagePatient'],
  // The staged menu films: poses it makes itself, no world.
  '../src/preview/menuFilm.ts': ['POSE_KEYS', 'pose'],
};
/** Preview pages that stand people and cars somewhere before filming. Never the game's own files. */
const PREVIEW_STAGES = ['../src/preview/fleet.ts', '../src/preview/carHit.ts', '../src/preview/bank.ts'];

function simImports(src: string): string[] {
  const out: string[] = [];
  for (const m of src.matchAll(/import\s*\{([^}]*)\}\s*from\s*'@ci\/sim'/g))
    for (const part of m[1]!.split(',')) {
      const name = part.trim();
      if (name && !name.startsWith('type ')) out.push(name.split(/\s+as\s+/)[0]!);
    }
  return out;
}

describe('sim boundary', () => {
  test('the client source was found', () => {
    expect(Object.keys(SOURCES).length).toBeGreaterThan(20);
  });

  test('the client only uses read-only sim functions (plus create and step)', () => {
    const bad: string[] = [];
    for (const [file, src] of Object.entries(SOURCES))
      for (const name of simImports(src))
        if (!ALLOWED.has(name) && !PREVIEW_ONLY[file]?.includes(name)) bad.push(`${file}: ${name}`);
    expect(bad).toEqual([]);
  });

  test('rendering never writes to the world', () => {
    const write = /\b(w|world|lastWorld)\.[\w.]+(\[[^\]]*\])?\s*(=(?!=)|\+=|-=|\+\+|--)/;
    const bad: string[] = [];
    for (const [file, src] of Object.entries(SOURCES))
      src.split('\n').forEach((line, i) => {
        if (PREVIEW_STAGES.includes(file)) return;
        if (write.test(line)) bad.push(`${file}:${i + 1}: ${line.trim()}`);
      });
    expect(bad).toEqual([]);
  });
});
