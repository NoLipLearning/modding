import type { Vec3 } from './math';
import type { MuckKind } from './scene';
import type { BeatName, HandName } from './stage';
import type { BigGun, CivilianBehavior, RADIO_IDS, TALK_IDS } from './schemas';

export type Zone = 'head' | 'torso' | 'arm' | 'leg';
export type Hit =
  | { kind: 'driver'; zone: Zone; part: number; local: Vec3; p: Vec3; n: Vec3; si?: number }
  /** `tag` names what the round hit (a collider tag, `door:<id>` or `ground`); absent in older recordings. */
  | { kind: 'world'; p: Vec3; n: Vec3; tag?: string }
  /** `part` and `local` (as for the driver) say where on the body; absent in older recordings. */
  | { kind: 'civilian'; id: string; zone: Zone; p: Vec3; n: Vec3; part?: number; local?: Vec3 }
  | { kind: 'officer' }
  | null;

export type Who = 'dispatch' | 'officer' | 'driver' | 'civilian' | 'medic';
/** Orders the officer can shout. */
export type OrderId =
  | 'out'
  | 'engine'
  | 'wheel'
  | 'hands'
  | 'stop'
  | 'turn'
  | 'walkback'
  | 'knees'
  | 'ground'
  | 'drop'
  | 'behind'
  | 'comeHere'
  | 'leave'
  | 'getBack';
/** Questions and talk. */
export type TalkId = (typeof TALK_IDS)[number];
export type RestrainId = 'search' | 'cuff';
export type RadioId = (typeof RADIO_IDS)[number];
export type CommandId = OrderId | TalkId | RestrainId | RadioId;
export type CommandGroup = 'order' | 'talk' | 'restrain' | 'radio';

/** What a wind-up (see the `tell` event) is the warning for. */
export type DangerKind = 'draw' | 'fire' | 'swing' | 'charge' | 'grab' | 'bolt';

/** How a person reads at a glance: calm, nervous, drunk or hostile (see `driver/temper.ts`). */
export type Temper = 'calm' | 'nervous' | 'drunk' | 'hostile';

/** Ways a call can go sideways (rolled secretly at the start). */
export type TwistId =
  'waistband' | 'pullAway' | 'boltPatdown' | 'fakeSurrender' | 'stall' | 'liesCar' | 'grandson' | 'jumpsOut';

/**
 * `oi`: which officer did it on a co-op call (index into the officers; missing means the first).
 * `si`: which suspect it was about on a call with more than one (1 = the first extra; missing means the main one).
 */
type E<T extends string, D = object> = { t: number; type: T; oi?: number; si?: number } & D;
/**
 * On every spoken line: `dur` is how long it takes to say, in seconds (from the length table), and
 * `wait` how long it waited for the floor before it could start (left out when it did not wait).
 */
/** `rate` is how fast the line is delivered when not as recorded (panic, drink); `dur` already allows for it. */
/**
 * `take`: which recording of the line, when it is said more than once (the first plays if that one isn't
 * recorded). `loud`: how loud it is said (1 = as recorded), when the scene says so; otherwise its words tell.
 */
type Spoken = { dur?: number; wait?: number; rate?: number; take?: number; loud?: number };

/** Where an animal was hit. Legs: 0 left front, 1 right front, 2 left hind, 3 right hind. */
export type AnimalPart = 'head' | 'body' | 'tail' | 'leg0' | 'leg1' | 'leg2' | 'leg3';

export type SimEvent =
  /** `heard`: dispatch said it on the drive over; it is on the record but not played again at the scene. */
  /** `urgent`: it cuts in on whatever dispatch was saying. */
  | E<'radio', { text: string; from?: string; heard?: boolean; urgent?: true } & Spoken>
  | E<'cmd', { id: CommandId; text: string; group?: CommandGroup } & Spoken>
  /** A line said firmly (the talk key held a moment longer), and the mood it landed on. */
  | E<'firm', { mood: 'calm' | 'nervous' | 'drunk' | 'hostile' }>
  /** The officer asked something already answered, and was told so. */
  | E<'again', { mood: 'calm' | 'nervous' | 'drunk' | 'hostile' }>
  | E<'twist', { id: TwistId | 'panic' | 'anger' | 'gag'; text: string }>
  /** `finds`: everything the pat-down turned up, for the on-screen list (missing in older recordings). */
  | E<
      'search',
      { found: 'gun' | null; finds?: { kind: 'gun' | 'knife' | 'drugs' | 'cash' | 'junk'; text: string }[] }
    >
  | E<'aggression', { reason: string }>
  /** `civ`: which civilian is talking when `who` is 'civilian'. */
  /** `tag`: how they sound, on a suspect's first few lines in a mood ("slurring"): plan W10. */
  | E<
      'speak',
      {
        who: Who;
        text: string;
        civ?: string;
        tag?: string;
        checkin?: boolean;
        /** The officer, talking in a scene with the main suspect (not to a bystander, or to the room). */
        to?: 'driver';
        continuation?: number;
        /** Said while somebody else at the scene is still talking: both are heard. */
        over?: boolean;
      } & Spoken
    >
  /** The line `who` was saying stopped mid-word: somebody cut in. `radio` when it was a radio line. */
  | E<'cutOff', { who: Who; civ?: string; radio?: boolean }>
  | E<'exit'>
  | E<'reach'>
  | E<'reveal', { item: 'gun' | 'knife' | 'phone' }>
  | E<'beatSkipped'>
  | E<
      'shot',
      {
        by: 'officer' | 'driver';
        weapon: 'pistol';
        /** Fired from a long gun (missing: the pistol). */
        gun?: 'shotgun' | 'rifle';
        from: Vec3;
        dir: Vec3;
        justified: boolean;
        reason: string;
        state: string;
        /** Fired at raccoons: nobody grades it. */
        critter?: true;
        hit: Hit;
        /**
         * A shotgun's other pellets (where each went and what it struck; `dir` and `hit` above are the
         * main one), or what a rifle round struck after going through the first thing.
         */
        pellets?: { dir: Vec3; hit: Hit }[];
      }
    >
  /** A car's window came down: which one, where it was hit, and the way it faces there. */
  | E<'carGlass', { pane: string; p: Vec3; n: Vec3 }>
  | E<'taser', { hit: boolean; a: Vec3; b: Vec3; critter?: true }>
  | E<'tased'>
  /**
   * The powder on a call with a `trip` (sim/src/trip.ts): it leaves his hand (`at`, thrown at `to`), then
   * bursts in officer `oi`'s face (`at`).
   */
  | E<'trip', { phase: 'throw' | 'hit'; at: Vec3; to?: Vec3; oi: number }>
  /** A burst of pepper spray; `hit` when it reached a suspect (or a bystander). */
  | E<'spray', { hit: boolean; a: Vec3; b: Vec3 }>
  /** A tased suspect fought his way back up off the ground. */
  | E<'getUp', { pos: Vec3 }>
  /** A disarmed suspect went back for the weapon lying on the ground. */
  | E<'grabTry', { pos: Vec3 }>
  | E<'dropItem'>
  | E<'drop', { pos: Vec3; ry: number; item?: 'gun' | 'knife'; big?: BigGun }>
  /** One of the barriers or cones at the roadworks went over. */
  | E<'coneHit', { pos: Vec3 }>
  | E<'kneel'>
  | E<'fall', { pos: Vec3; ragdoll: boolean }>
  | E<'down', { pos: Vec3; dead: boolean; ragdoll: boolean; bleed?: number }>
  | E<'settled', { pos: Vec3; bleed?: number }>
  /** A drop of blood on the ground behind a wounded person on the move (`n` counts them). */
  | E<'drip', { pos: Vec3; size: number; n: number }>
  /** `after`: seconds on the ground before the bleeding killed them (the aid clock ran out). */
  | E<'bledOut', { after?: number }>
  /** `car`: in the car, not on foot. */
  | E<'flee', { car?: true }>
  /** A runner nobody can see got down behind something (k9Track.ts). */
  | E<'hide'>
  | E<'escaped', { car?: true }>
  | E<'takedown', { ok: boolean }>
  | E<'cuffed'>
  | E<'secured'>
  | E<'civilian', { id: string; behavior: CivilianBehavior }>
  | E<
      'civilianHit',
      {
        id: string;
        zone: Zone;
        dead: boolean;
        by: 'officer' | 'driver';
        weapon: 'pistol' | 'taser' | 'spray' | 'beanbag' | 'fist' | 'car';
        /** Plan 13: a bystander who had joined the fight (armed or not). */
        intervener?: 'armed' | 'unarmed';
        /** Finished off where they already lay: their first hit is an event of its own. */
        again?: true;
      }
    >
  | E<'civilianLeft', { id: string }>
  /** A punch in a fight the officer walked in on (a bar fight): who threw it, who took it. */
  | E<'brawlHit', { by: string; id: string }>
  /** An overdose brought round (Narcan): he comes to. */
  | E<'revived'>
  /** The ambulance is on scene (it pulled up, or its medics walked in). */
  | E<'emsArrived'>
  /**
   * The medics have seen their patient (`patient`: 'driver' or a civilian's id) and what they made
   * of it: taking him to hospital, patched up and left, brought round with Narcan, beyond help, or
   * nothing wrong with him.
   */
  | E<'emsTreat', { patient: string; outcome: 'transport' | 'release' | 'narcan' | 'dead' | 'fine' }>
  /** The defibrillator went off, and who still had a hand on the patient (their names for hits and falls). */
  | E<'emsShock', { at: Vec3; got: string[] }>
  /** The patient is on the gurney and in the ambulance. */
  | E<'emsTransport', { patient: string }>
  /** It had not got far when it blew up, all by itself, with this patient aboard. */
  | E<'emsBoom', { at: Vec3; patient: string }>
  /** The ambulance has gone. */
  | E<'emsLeft'>
  /** Something caught fire, flared up again (somebody threw the wrong bucket) or went out. */
  | E<'fire', { phase: 'lit' | 'flare' | 'out'; at: Vec3; cause: string }>
  /** The fire department: here, water on, water off, gone. */
  | E<'fireCrew', { phase: 'arrived' | 'water' | 'off' | 'left' }>
  /**
   * A firefighter yelling. It takes nobody's turn to talk and several go at once: `man` is which one and
   * `words` what (missing: a plain scream).
   */
  | E<'yell', { man: number; at: Vec3; words?: string; dur: number }>
  /**
   * Smoke in the lungs: `who` is `officer`, `driver`, `extra1`, a bystander's id or `fire:3` (one of the
   * crew). It is only a cough: nobody is hurt by it and it takes nobody's turn to talk.
   */
  | E<'cough', { who: string; at: Vec3; dur: number; oi?: number }>
  /** A hose hit somebody: officer `oi`, or firefighter `man`. */
  | E<'soaked', { man?: number; at: Vec3; dir: Vec3 }>
  /** An officer took a fire hose, gave it back or dropped it; or it dragged them off, or threw them over. */
  | E<'hose', { phase: 'take' | 'back' | 'dropped' | 'drag' | 'flung'; man: number }>
  /** An officer with the fire extinguisher from the trunk (sim `extinguisher.ts`); a `puff` of it goes from `a` to `b`. */
  | E<'extinguisher', { phase: 'take' | 'drop' | 'empty' } | { phase: 'puff'; a: Vec3; b: Vec3 }>
  /** `slam`, `wedge` and `creak` are a door that will not stay open by itself. */
  | E<'door', { id: string; open: boolean; how?: 'peek' | 'kick' | 'slam' | 'wedge' | 'creak' }>
  | E<'doorLocked', { id: string }>
  | E<'roomCleared', { id: string; name: string }>
  | E<'objective', { id: string; status: 'done' | 'failed'; text: string }>
  | E<'trigger', { id: string }>
  | E<'flag', { name: string }>
  | E<'end', { reason: string }>
  | E<'camOff'>
  /**
   * A scene script's stage directions (see scene.ts): the bodycam goes dark mid-call or comes back,
   * a prop moves, a phone rings. The picture, the sound and the incident video all read these.
   */
  | E<
      'scene',
      {
        cue: 'camOff' | 'camOn' | 'prop' | 'sound' | 'place';
        id?: string;
        at?: { x: number; y: number; z: number };
        /** `place`: the officers were put somewhere else, looking this way. */
        yaw?: number;
        /** `camOff`: the call skips ahead, to this time and place. */
        later?: string;
        /** `place`: and the bodycam's clock says this from here on. */
        clock?: string;
      }
    >
  /** `left`: seconds that were left on the aid clock when first aid stopped the bleeding. */
  | E<'aid', { left?: number }>
  | E<
      'officerHit',
      {
        hp: number;
        by?: 'gun' | 'knife' | 'fist' | 'taser' | 'car' | 'spray' | 'beanbag';
        at?: { x: number; z: number };
        zone?: 'arm' | 'leg' | 'torso';
        /** Friendly fire: the partner (officer index) who fired the round (plan O9). */
        ff?: number;
      }
    >
  | E<'stab', { hit: boolean }>
  | E<'officerDown'>
  | E<'dryFire'>
  | E<'reload', { weapon: 'pistol' | 'taser' }>
  | E<'carEnter'>
  | E<'carExit'>
  | E<'carLights', { lights: boolean; siren: boolean }>
  | E<'carRadio', { on: boolean }>
  /** A car ran into something solid. `car`, `at`: which one and where (missing in older recordings). */
  | E<'carCrash', { speed: number; car?: string; at?: Vec3 }>
  /** A car met somebody on foot (see sim `carHit.ts`): a tap makes them stumble, a hit throws them. `who` is a person's id. */
  | E<
      'carHit',
      {
        who: string;
        car: string;
        kind: 'tap' | 'hit';
        speed: number;
        at: { x: number; y: number; z: number };
        dir: { x: number; z: number };
        dead?: boolean;
      }
    >
  /** Somebody who was thrown lands on a car: the hood, the windshield, the roof. `speed` is how hard. */
  | E<'carThump', { who: string; speed: number; at: { x: number; y: number; z: number }; dead?: boolean }>
  | E<'violation', { id: string }>
  | E<'pullingOver', { id: string }>
  /** Plan 16 N7: an ambient driver leans on the horn (blocked), and a rare, minor road-rage outburst. */
  | E<'carHonk', { id: string }>
  | E<'roadRage', { id: string }>
  /** A car went into a hydrant or a fruit stand, and one in traffic slides on what came out (see `mess.ts`). */
  | E<'mess', { what: 'hydrant' | 'stand'; at: Vec3 }>
  | E<'carSkid', { id: string; at: Vec3 }>
  | E<'pulledOver', { id: string }>
  /** Spike strips: taken from a car or picked up off the road, put back, and thrown out (`a` to `b`). */
  | E<'stripTaken', { from: 'car' | 'road'; at?: Vec3 }>
  | E<'stripStowed'>
  | E<'stripLaid', { a: Vec3; b: Vec3 }>
  /** The trunk lid came up with nothing to take out (the strips are gone). */
  | E<'trunkOpened'>
  /** A car rolled over a strip. `tyres`: its flat tyres now, one bit each (FL, FR, RL, RR). */
  | E<'spiked', { id: string; tyres: number; pos: Vec3; speed: number; police?: boolean }>
  | E<'tyresFixed', { id: string }>
  /** Fleet services' drone (sim/fleet.ts): put a crate of ammo down, somebody filled up from it, fixed a cruiser. */
  | E<'crateDown', { at: Vec3 }>
  | E<'ammoTaken'>
  | E<'cruiserFixed', { id: string; at: Vec3 }>
  /** A pursued car went into a building front. `name`: what it hit. */
  | E<'crash', { id: string; target: string; name: string; pos: Vec3; yaw: number; speed: number }>
  /** A runaway backed into the patrol car behind him, tail first. `speed`: how hard (m/s). */
  | E<'rammed', { id: string; into: string; pos: Vec3; speed: number }>
  /** A pursuit moved on: asked for, on the map, tyres gone or got past, and finished. */
  | E<
      'pursuit',
      {
        phase: 'coming' | 'chase' | 'spiked' | 'missed' | 'over';
        point: string;
        outcome?: 'spiked' | 'missed';
      }
    >
  /** The player tried something around the chase or the strips (roadblock, standing in the road...): noted once each. */
  | E<'tried', { what: 'roadblock' | 'inRoad' | 'ownStrip' | 'leftStrip' }>
  /** An officer's health ran out: they are down and can be got back up (`officerDown` now means out for the call). */
  | E<'officerFell'>
  /** A downed officer is back on their feet. `by`: the officer who did it; `backup`: it was Unit 14. */
  | E<
      'officerUp',
      {
        by: number;
        backup?: boolean;
        /** Nobody on the team did it: up on their own, or the ambulance crew (`by` is themself). */
        self?: boolean;
        /** Only tased or winded: they were never hurt. */
        winded?: true;
      }
    >
  /** The officer asks a story question, calls out a lie ("callout:<fact>") or asks "are you lying?" ("accuse"). */
  | E<'ask', { id: string; text: string; spoken?: boolean } & Spoken>
  /**
   * A person's temperament flipped (calm to nervous, hostile to calm...). `why` is what moved it:
   * a gun in the face, rough handling, talking, or just time.
   */
  | E<'mood', { from: Temper; to: Temper; why: 'gun' | 'rough' | 'talk' | 'time'; text: string }>
  /** The suspect gives something away while answering. */
  /**
   * A short reaction that does not take the floor ("Uh huh.", a scoff, the officer's "Okay."): said
   * under whoever is speaking, never delaying or cutting a line.
   */
  | E<'react', { who: 'driver' | 'officer'; text: string; dur: number }>
  /**
   * Someone cut in on someone else's conversation line: the officer asking over an answer (`mood`
   * is how the person takes it), or the person cutting into a long line of the officer's.
   */
  /**
   * The person started something (dialogue step 6): a line nobody asked for, a question for the
   * officer (`n` is which one), or a remark on what the officer just did.
   */
  | E<'unasked', { kind: 'line' | 'question' | 'comment'; about?: string; n?: number }>
  /** Two officers asked at once (`by` asked second): the person says "One at a time!" and answers that one. */
  | E<'oneAtATime', { by: number }>
  /** The officer answered a question the person asked. */
  | E<'answered', { q: number; a: number }>
  | E<'interrupt', { by: 'officer' | 'driver'; mood: 'calm' | 'nervous' | 'drunk' | 'hostile' }>
  /**
   * The officer said nothing and the person did something about it: `move` after a few seconds of
   * silence in a conversation (`overshare` when a liar fills it), `prompt` after a long wait.
   */
  | E<
      'silence',
      { kind: 'move' | 'prompt'; mood: 'calm' | 'nervous' | 'drunk' | 'hostile'; overshare?: boolean }
    >
  | E<'tell', { kind: 'hesitate' | 'eyes' | 'fidget' | 'overshare' | 'bailed' }>
  /** Evidence about a fact of the suspect's story turned up. */
  | E<
      'note',
      {
        fact: string;
        src: 'license' | 'plate' | 'search' | 'near' | 'witness' | 'dispatch' | 'tests';
        text: string;
      }
    >
  /** A lie found out, and how the suspect took it. */
  | E<'caught', { fact: string; label: string; how: 'confess' | 'run' | 'angry' }>
  /** "Are you lying to me?" (`honest`: they weren't). */
  | E<'accused', { honest: boolean }>
  /** The ride-along tutorial moved on to step `n` (`id`); `text` is what the Sergeant says. */
  | E<'tutorial', { id: string; n: number; text: string }>
  /** The license was run (`how`: on the patrol car's laptop or by radio) and the answer came back. */
  | E<'licenseRun', { how: 'laptop' | 'radio'; result: string }>
  /** The field sobriety tests were done; `pass` is whether the driver passed. */
  | E<'sobriety', { pass: boolean }>
  /** A town secret went off here (`who` answered with `text`); changes nothing in play. */
  | E<'secret', { id: string; who: string; text: string }>
  /** An officer picked something up that the ones talking can use (sim `crew.ts`). */
  | E<'found', { id: string; text: string }>
  /**
   * Rock, paper, scissors between the officers (sim `duel.ts`): what each of them held out (0, 1, 2; -1: not in
   * it any more), who still is, and who lost once it is settled.
   */
  | E<'duel', { shown: number[]; still: number[]; loser?: number }>
  /** An officer dragged somebody out of a fight that takes the whole crew (sim `driver/pull.ts`). */
  | E<'pulled', { id: string }>
  /** A long gun taken from a patrol car's trunk or put back (plan 08, step L2). */
  | E<'longGun', { gun: 'beanbag' | 'shotgun' | 'rifle'; how: 'taken' | 'returned' }>
  /**
   * A beanbag round (plan 08, step L3). Less-lethal, graded like the taser: `down` when it knocked a
   * suspect flat, `zone` when it hit a suspect (a head hit is a serious injury).
   */
  | E<'beanbag', { a: Vec3; b: Vec3; hit: boolean; down: boolean; zone?: Zone; critter?: true }>
  /** The suspect saw a long gun (plan 08, step L6), on a call that did or didn't warrant one. */
  | E<'longGunSeen', { gun: 'beanbag' | 'shotgun' | 'rifle'; warranted: boolean }>
  /** A close shotgun blast took a limb off (plan 08, step L8). */
  | E<'limbOff', { limb: 'handL' | 'armL' | 'handR' | 'armR' | 'legL' | 'legR'; pos: Vec3 }>
  /** An officer stopped their own bleeding (plan O2). */
  | E<'bandaged'>
  /** Plan 13: the officer shoved; `hit` is how many people were in the way. */
  | E<'shove', { hit: number; compliant?: number }>
  /**
   * Plan 13: a pitcher's-hook punch. `windup` when the arm goes back (the tell), `land` when it
   * whips round: `hit` whether it connected, `target` who took it ('driver', a civilian id, 'officer').
   * `compliant`: the officer hit someone who was already giving up.
   */
  | E<
      'punch',
      {
        by: 'officer' | 'driver';
        hand: 'L' | 'R';
        phase: 'windup' | 'land';
        hit: boolean;
        target?: string;
        compliant?: boolean;
        down?: boolean;
        from?: string;
      }
    >
  /** Plan 13: a fist landed on the officer; the view reels. */
  | E<'officerStagger'>
  /** Plan 13 step 4: a hop, a climb onto a ledge, a landing from a height. */
  | E<'jump'>
  /** The officer does something with their hands on a word of a scene's line (stage.ts, BEATS and HANDS). */
  | E<'beat', { do?: BeatName; hands?: HandName }>
  /**
   * Plan 13 step 9: a grab for the officer's gun: the lunge (tell), the tug, and how it ended. During
   * the tug he yanks in surges ('yank'), the pistol may go off into the ground between them ('bang',
   * along `dir`), and if he goes down mid-tug (a partner's taser, a dog) the officer keeps it ('freed').
   */
  | E<
      'grab',
      {
        phase: 'tell' | 'struggle' | 'yank' | 'bang' | 'cancel' | 'win' | 'lose' | 'freed';
        dir?: Vec3;
      }
    >
  /** Plan 13 step 8: heat rose (bad shooting in front of people), or a bystander stepped in. */
  | E<'heat', { n: number }>
  | E<'intervene', { id: string; weapon: 'fist' | 'knife' | 'pistol'; phase: 'rush' | 'fetch' | 'back' }>
  /** Plan 13 step 7: a shooter in a shootout changes what he is doing. */
  | E<'shooter', { phase: 'inCover' | 'peek' | 'duck' | 'reloading' | 'surrender' | 'flee' | 'charge' }>
  /** Plan 13 step 6: a wildcard's tell, its firing, or the officer countering it. */
  | E<
      'wildcard',
      {
        id: 'fakeQuit' | 'secondGun' | 'tough' | 'playsDead' | 'friend' | 'runsForWeapon';
        phase: 'tell' | 'fire' | 'countered';
      }
    >
  | E<'mantle'>
  | E<'land', { hard: boolean }>
  /** Plan 13, horde arena: a fighter came on (`weapon` fist, knife or pistol). */
  | E<'hordeSpawn', { id: string; weapon: 'fist' | 'knife' | 'pistol'; special?: 'tough' | 'wedding' }>
  /** Plan 13 step 11: a thing to swing in the arena picked up, or broken over someone. */
  | E<'hordeProp', { id: string; kind: 'bottle' | 'chair' | 'cue'; phase: 'pick' | 'break' }>
  /** A wave began (`cleared` false) or was beaten (`cleared` true). */
  | E<'hordeWave', { wave: number; cleared: boolean }>
  /** A body on the floor was cleared away (the body cap); its slot can come back as someone new. */
  | E<'hordeCleared', { id: string }>
  /** A fighter started his swing or his aim (the tell). */
  | E<'hordeWindup', { id: string; weapon: 'fist' | 'knife' | 'pistol' }>
  /**
   * Plan 16 N3: a wind-up started. Every dangerous act (a shot, a swing, a charge, a grab for the
   * officer's gun, a bolt from the car) is announced by one of these 0.5 to 1.0 s before it happens.
   * `dur` is how long the wind-up lasts; `civ` names the person when `who` is 'civilian' (a rioter).
   */
  | E<'tell', { who: 'driver' | 'civilian'; kind: DangerKind; dur: number; civ?: string }>
  | E<'hordeShot', { id: string; hit: boolean }>
  /** The K9 unit (sim/k9.ts): arrived, its sniff (or a find) alerted or came up clear, somebody petted him, he was sent after a runner, he has him (`si`), he sat down with somebody frightened, he took up the trail of somebody hiding, he found them (`si`), or he barks there. */
  | E<
      'k9',
      {
        result: 'arrived' | 'alert' | 'clear' | 'pet' | 'sent' | 'grab' | 'calm' | 'track' | 'found' | 'bark';
      }
    >
  /**
   * NPC life part 2: a nervous witness of a shooting pulled out a phone, as if calling it in. Only a
   * note in the log (no dialogue, no voice, no new call): `walker` is their index, `at` where they stand.
   */
  | E<'witnessCall', { walker: number; at: Vec3 }>
  /** Free roam: somebody on the street has been handcuffed. */
  | E<'streetCuffs', { walker: number; at: Vec3 }>
  /** Raccoons (see sim `critters.ts`). One was hit; `burst`: there isn't much of it left. */
  | E<
      'critterHit',
      {
        /** Which one. */
        n: number;
        by: 'gun' | 'shotgun' | 'rifle' | 'beanbag' | 'taser' | 'punch' | 'car';
        dead: boolean;
        p: Vec3;
        dir: Vec3;
        size: number;
        burst?: true;
        part?: AnimalPart;
        /** It was dead already: the body jumps, nothing else changes. */
        body?: true;
      }
    >
  /** The K9 was hit (sim `k9Hurt.ts`): by whom, with what, where. `dead`: he is down and stays down. */
  | E<
      'k9Hit',
      {
        by: 'gun' | 'shotgun' | 'rifle' | 'beanbag' | 'taser' | 'punch' | 'car';
        from: 'officer' | 'driver';
        dead: boolean;
        part: AnimalPart;
        p: Vec3;
        dir: Vec3;
        body?: true;
      }
    >
  /** One of them bit an officer. */
  | E<'critterBite', { hp: number; at: { x: number; z: number } }>
  /** The flood starts (`n` 1), then a third and two thirds of the way through it. */
  | E<'critterWave', { n: number; left: number }>
  /** Kibble hits the ground and they all go for it. */
  /** One hangs on to an officer (`oi`); an officer (`oi`) pulls it off another (`who`). */
  | E<'critterOn', object>
  | E<'critterOff', { who: number }>
  /** An officer took hold of somebody it takes everybody to move (sim `heave.ts`): `n` of `of` have. */
  | E<'heave', { n: number; of: number; at?: { x: number; z: number; r?: number } }>
  /** Something all over an officer's (`oi`) bodycam, for so many seconds if nobody wipes it (sim `muck.ts`). */
  | E<'splat', { what: MuckKind; for: number }>
  /** An officer (`oi`) wiped another's (`who`) bodycam clean. */
  | E<'wiped', { who: number }>
  | E<'critterFood', { at: Vec3 }>
  | E<'critterSupply', { heal?: true }>
  | E<'crittersCleared', { killed: number; bites: number }>
  /** Drones after a building (see sim `swarm.ts`): wave `n` of `of` is on its way, `left` of them. */
  | E<'swarmWave', { n: number; of: number; left: number }>
  /** One was hit. `kind`: 0 racer, 1 bomber, 2 the big one, 3 a bomb in the air. */
  | E<'swarmHit', { drone: number; kind: number; dead: boolean; p: Vec3; dir: Vec3 }>
  /** One blew up, or came down as scrap (`what` `ground`). `hp`: what is left of the building's uptime. */
  | E<
      'swarmBoom',
      {
        at: Vec3;
        what: 'generator' | 'chiller' | 'tank' | 'officer' | 'air' | 'ground' | 'scrap';
        kind: number;
        hp: number;
        target?: string;
      }
    >
  | E<'swarmHurt', { hp: number; at: { x: number; z: number } }>
  | E<'swarmClear', { n: number }>
  | E<'swarmSupply', { heal?: true }>
  /** They all lose their guidance at once. */
  | E<'swarmUnplug', { n: number }>
  | E<'swarmEnd', { held: boolean; killed: number; hp: number }>
  /** The drone (see sim `fpv.ts`): a close pass on runner `si`, `dist` metres off, the `n`th of the call. */
  | E<'fpvSwipe', { si: number; dist: number; speed: number; n: number; fell?: true }>
  /** It touched something hard and flew on, or (`dead`) didn't. `by`: what it hit. */
  | E<'fpvBump', { at: Vec3; speed: number; by: string; dead?: true }>
  /** One of them got it with the bag. */
  | E<'fpvSwat', { si: number; at: Vec3 }>
  /** The two of them ran into each other, heads first. */
  | E<'fpvBonk', { at: Vec3 }>
  /** The net came off somebody all at once; `si` pulled. */
  | E<'fpvPop', { at: Vec3; si: number }>
  /** The drone's net launcher: a net off (`left` still loaded; -1 a click with none), or on runner `si`. */
  | E<'fpvNet', { at: Vec3; left: number; si?: number }>
  /** The goggles are on, the player has it now, a spare went up, or the goggles are off. */
  | E<'fpvPhase', { to: 'open' | 'tour' | 'fly' | 'spare' | 'fall' | 'done' }>;

export type SimEventType = SimEvent['type'];

/** Every event type, for checking scenario data (a type error here means the list is out of date). */
export const SIM_EVENT_TYPES = [
  'radio',
  'k9',
  'cmd',
  'twist',
  'search',
  'aggression',
  'speak',
  'cutOff',
  'exit',
  'reach',
  'reveal',
  'beatSkipped',
  'shot',
  'carGlass',
  'taser',
  'tased',
  'spray',
  'trip',
  'getUp',
  'grabTry',
  'dropItem',
  'drop',
  'coneHit',
  'kneel',
  'fall',
  'down',
  'settled',
  'drip',
  'bledOut',
  'flee',
  'hide',
  'escaped',
  'takedown',
  'cuffed',
  'secured',
  'civilian',
  'civilianHit',
  'civilianLeft',
  'brawlHit',
  'revived',
  'emsArrived',
  'emsTreat',
  'emsShock',
  'emsTransport',
  'emsBoom',
  'emsLeft',
  'fire',
  'fireCrew',
  'yell',
  'cough',
  'soaked',
  'hose',
  'extinguisher',
  'door',
  'doorLocked',
  'roomCleared',
  'objective',
  'trigger',
  'flag',
  'end',
  'camOff',
  'scene',
  'aid',
  'officerHit',
  'stab',
  'officerDown',
  'dryFire',
  'reload',
  'carEnter',
  'carExit',
  'carLights',
  'carRadio',
  'carCrash',
  'carHit',
  'carThump',
  'violation',
  'pullingOver',
  'carHonk',
  'roadRage',
  'mess',
  'carSkid',
  'pulledOver',
  'stripTaken',
  'stripStowed',
  'stripLaid',
  'spiked',
  'tyresFixed',
  'crateDown',
  'ammoTaken',
  'cruiserFixed',
  'crash',
  'rammed',
  'pursuit',
  'tried',
  'ask',
  'react',
  'interrupt',
  'firm',
  'again',
  'unasked',
  'oneAtATime',
  'answered',
  'silence',
  'tell',
  'mood',
  'note',
  'caught',
  'accused',
  'tutorial',
  'licenseRun',
  'sobriety',
  'secret',
  'found',
  'duel',
  'pulled',
  'trunkOpened',
  'officerFell',
  'officerUp',
  'longGun',
  'beanbag',
  'longGunSeen',
  'limbOff',
  'bandaged',
  'shove',
  'punch',
  'officerStagger',
  'jump',
  'beat',
  'hordeProp',
  'grab',
  'heat',
  'intervene',
  'shooter',
  'wildcard',
  'mantle',
  'land',
  'hordeSpawn',
  'hordeWave',
  'hordeCleared',
  'hordeWindup',
  'hordeShot',
  'witnessCall',
  'streetCuffs',
  'critterHit',
  'k9Hit',
  'critterBite',
  'critterWave',
  'critterOn',
  'critterOff',
  'heave',
  'splat',
  'wiped',
  'critterFood',
  'critterSupply',
  'crittersCleared',
  'swarmWave',
  'swarmHit',
  'swarmBoom',
  'swarmHurt',
  'swarmClear',
  'swarmSupply',
  'swarmUnplug',
  'swarmEnd',
  'fpvSwipe',
  'fpvBump',
  'fpvSwat',
  'fpvNet',
  'fpvBonk',
  'fpvPop',
  'fpvPhase',
  'tell',
] as const satisfies readonly SimEventType[];
/** Fails to compile if an event type is missing from SIM_EVENT_TYPES. */
export const SIM_EVENT_TYPES_COMPLETE: [Exclude<SimEventType, (typeof SIM_EVENT_TYPES)[number]>] extends [
  never,
]
  ? true
  : false = true;
