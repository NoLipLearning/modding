// From packages/shared/src/schemas.ts and what it uses
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>What every file in `content/` and every message between players must look like.</summary>
    public static partial class Schemas
    {
        static readonly Schema Aabb2Schema = Object(
            ("minX", Number()),
            ("maxX", Number()),
            ("minZ", Number()),
            ("maxZ", Number())
        );

        static readonly Schema Vec3Schema = Object(("x", Number()), ("y", Number()), ("z", Number()));

        static readonly Schema BoxSchema = Object(("center", Vec3Schema), ("half", Vec3Schema), ("tag", Text()));

        static readonly Schema PropSchema = Object(
            ("kind", OneOf(
                "car",
                "house",
                "tree",
                "streetlight",
                "mailbox",
                "trashcan",
                "fence",
                "model",
                "block",
                "decor",
                "prop",
                "set"
            )),
            ("id", Opt(Text())),
            ("pos", Vec3Schema),
            ("rotY", Opt(Number())),
            ("scale", Opt(Number(over: 0))),
            ("params", Opt(Partial(Text(), Any())))
        );

        static readonly Schema XZSchema = Object(("x", Number()), ("z", Number()));

        static readonly Schema ColorSchema = Union(Whole(from: 0, to: 16777215), Text(like: @"^#[0-9a-fA-F]{6}$"));

        static readonly Schema LightSchema = Object(
            ("id", Text()),
            ("kind", OneOf("point", "spot")),
            ("color", ColorSchema),
            ("intensity", Number(from: 0)),
            ("range", Number(over: 0)),
            ("pos", Vec3Schema),
            ("target", Opt(Vec3Schema)),
            ("angle", Opt(Number(over: 0))),
            ("penumbra", Opt(Number(from: 0, to: 1))),
            ("shadow", Opt(Bool())),
            ("strobe", Opt(OneOf("red", "blue"))),
            ("peak", Opt(Number(from: 0))),
            ("nightOnly", Opt(Bool())),
            ("blink", Opt(Bool()))
        );

        static readonly Schema EnvSchema = Object(
            ("background", ColorSchema),
            ("fog", Object(("color", ColorSchema), ("density", Number(from: 0)))),
            ("hemi", Object(("sky", ColorSchema), ("ground", ColorSchema), ("intensity", Number(from: 0)))),
            ("moon", Object(("color", ColorSchema), ("intensity", Number(from: 0)), ("pos", Vec3Schema)))
        );

        static readonly Schema SurfaceSchema = OneOf("grass", "road", "gravel", "concrete", "wood", "carpet", "tile");

        static readonly Schema OpeningSchema = Object(
            ("at", Number(from: 0)),
            ("width", Number(over: 0)),
            ("kind", OneOf("door", "gap", "window")),
            ("sill", Opt(Number(from: 0))),
            ("top", Opt(Number(over: 0)))
        );

        static readonly Schema WallSchema = Check<Wall>(
            Object(
                ("from", XZSchema),
                ("to", XZSchema),
                ("thick", Opt(Number(over: 0))),
                ("height", Opt(Number(over: 0))),
                ("openings", Opt(List(OpeningSchema))),
                ("color", Opt(ColorSchema))
            ),
            w => w.from.x == w.to.x
            || w.from.z == w.to.z,
            "walls must run along X or Z"
        );

        static readonly Schema FurnitureSchema = Object(
            ("kind", OneOf(
                "sofa",
                "armchair",
                "table",
                "chair",
                "bed",
                "counter",
                "fridge",
                "stove",
                "tv",
                "shelf",
                "dresser",
                "toilet",
                "bathtub",
                "sink",
                "coffeeTable",
                "washers"
            )),
            ("pos", Vec3Schema),
            ("rotY", Opt(Number())),
            ("color", Opt(ColorSchema))
        );

        static readonly Schema InteriorSchema = Object(
            ("height", Number(over: 0)),
            ("ceiling", Bool()),
            ("walls", List(WallSchema)),
            ("floors", List(Object(
                ("area", Aabb2Schema),
                ("kind", OneOf("wood", "carpet", "tile", "concrete")),
                ("color", Opt(ColorSchema)),
                ("shell", Opt(Bool()))
            ))),
            ("rooms", List(Object(
                ("id", Text()),
                ("name", Text()),
                ("areas", List(Aabb2Schema, least: 1)),
                ("clearable", Opt(Bool())),
                ("site", Opt(Text())),
                ("own", Opt(Bool()))
            ))),
            ("furniture", List(FurnitureSchema))
        );

        static readonly Schema WHENSchema = List(OneOf("day", "dusk", "night"));

        public static readonly Schema LevelSchema = Object(
            ("version", Opt(OneOf(1))),
            ("id", Text()),
            ("bounds", Aabb2Schema),
            ("solids", List(Aabb2Schema)),
            ("colliders", List(BoxSchema)),
            ("props", List(PropSchema)),
            ("residents", Opt(List(Object(
                ("id", Text()),
                ("at", XZSchema),
                ("yaw", Number()),
                ("seat", Opt(Number(from: 0))),
                ("stand", Opt(XZSchema)),
                ("pose", Opt(Text()))
            )))),
            ("doors", Opt(List(Object(
                ("id", Text()),
                ("hinge", Vec3Schema),
                ("width", Number(over: 0)),
                ("rotY", Number()),
                ("openAngle", Number()),
                ("open", Opt(Bool())),
                ("kind", Opt(OneOf("door", "gate"))),
                ("bars", Opt(Bool())),
                ("locked", Opt(Bool())),
                ("color", Opt(Number()))
            )))),
            ("points", Loose(("playerStart", Vec3Schema))),
            ("sites", Opt(List(Object(
                ("id", Text()),
                ("address", Opt(Text())),
                ("kinds", List(Text(), least: 1)),
                ("district", Opt(Text())),
                ("points", Opt(Partial(Text(), Vec3Schema))),
                ("yaw", Opt(Number())),
                ("adds", Opt(Object(
                    ("props", Opt(List(PropSchema))),
                    ("solids", Opt(List(Aabb2Schema))),
                    ("colliders", Opt(List(BoxSchema))),
                    ("lights", Opt(List(LightSchema)))
                )))
            )))),
            ("env", Opt(EnvSchema)),
            ("surfaces", Opt(List(Object(("kind", SurfaceSchema), ("area", Aabb2Schema), ("name", Opt(Text())))))),
            ("lights", Opt(List(LightSchema))),
            ("ground", Opt(OneOf("route", "plain"))),
            ("roof", Opt(Strict(("area", Aabb2Schema), ("drop", Number(over: 0))))),
            ("terrain", Opt(Check<LevelTerrain>(
                Object(
                    ("at", XZSchema),
                    ("cell", Number(over: 0)),
                    ("heights", List(List(Number(from: 0), least: 2), least: 2))
                ),
                t => t.heights.TrueForAll(r => r.Count == t.heights[0].Count),
                "every row needs the same length"
            ))),
            ("hills", Opt(List(Object(
                ("x", Number()),
                ("z", Number()),
                ("rx", Number(over: 0)),
                ("rz", Number(over: 0)),
                ("h", Number(over: 0))
            )))),
            ("interior", Opt(InteriorSchema)),
            ("place", Opt(List(Object(
                ("id", Text()),
                ("level", Text()),
                ("at", XZSchema),
                ("address", Opt(Text())),
                ("kinds", Opt(List(Text()))),
                ("district", Opt(Text()))
            )))),
            ("districts", Opt(Partial(Text(), Object(("name", Text()), ("radio", List(Text(), least: 1)))))),
            ("routes", Opt(List(Object(
                ("id", Text()),
                ("points", List(XZSchema, least: 2)),
                ("when", Opt(WHENSchema))
            )))),
            ("walks", Opt(List(Object(
                ("id", Text()),
                ("points", List(XZSchema, least: 2)),
                ("when", Opt(WHENSchema))
            )))),
            ("waits", Opt(List(Object(
                ("at", XZSchema),
                ("secs", Tuple(Number(), Number())),
                ("pose", Text()),
                ("when", Opt(WHENSchema))
            )))),
            ("sounds", Opt(List(Object(
                ("id", Text()),
                ("at", XZSchema),
                ("r", Number()),
                ("day", List(Text())),
                ("night", List(Text()))
            )))),
            ("lots", Opt(List(Object(
                ("area", Aabb2Schema),
                ("kind", OneOf("parking", "plaza", "yard")),
                ("facing", Opt(OneOf("n", "s", "e", "w")))
            )))),
            ("buildings", Opt(List(Object(
                ("area", Aabb2Schema),
                ("h", Number()),
                ("facing", OneOf("n", "s", "e", "w")),
                ("wall", Number()),
                ("trim", Opt(Number())),
                ("floors", Opt(Number())),
                ("sign", Opt(Text())),
                ("signGlow", Opt(Number())),
                ("sub", Opt(Text())),
                ("awning", Opt(Tuple(Number(), Number()))),
                ("band", Opt(Tuple(Number(), Number()))),
                ("parapet", Opt(OneOf("flat", "stepped", "false"))),
                ("windows", Opt(OneOf("lit", "dark", "blinds", "boarded", "own"))),
                ("rooms", Opt(Whole(over: 0))),
                ("rollups", Opt(Bool())),
                ("tv", Opt(Number())),
                ("taped", Opt(Number())),
                ("walkway", Opt(Bool())),
                ("hollow", Opt(Bool())),
                ("shell", Opt(Bool())),
                ("open", Opt(List(Whole(over: 0)))),
                ("cut", Opt(Tuple(Number(), Number()))),
                ("door", Opt(Number())),
                ("notes", Opt(List(Object(
                    ("text", Text()),
                    ("at", Number()),
                    ("y", Number()),
                    ("w", Number()),
                    ("h", Number()),
                    ("glow", Opt(Number())),
                    ("side", Opt(OneOf("front", "n", "s", "e", "w"))),
                    ("flicker", Opt(Bool())),
                    ("paint", Opt(Number()))
                ))))
            )))),
            ("landmarks", Opt(List(Object(
                ("kind", Text()),
                ("at", Opt(XZSchema)),
                ("to", Opt(XZSchema)),
                ("rotY", Opt(Number())),
                ("h", Opt(Number())),
                ("color", Opt(Number())),
                ("text", Opt(Text()))
            )))),
            ("edges", Opt(List(Object(
                ("kind", OneOf("water", "rail", "ridge", "hills", "barricade", "boardwalk", "pier", "boat", "wagon")),
                ("area", Opt(Aabb2Schema)),
                ("at", Opt(XZSchema)),
                ("facing", Opt(OneOf("n", "s", "e", "w"))),
                ("text", Opt(Text())),
                ("style", Opt(Text()))
            )))),
            ("spikePoints", Opt(List(Object(
                ("id", Text()),
                ("name", Text()),
                ("at", XZSchema),
                ("path", List(XZSchema, least: 2))
            )))),
            ("crashTargets", Opt(List(Object(
                ("id", Text()),
                ("name", Text()),
                ("at", XZSchema),
                ("into", XZSchema),
                ("depth", Opt(Number())),
                ("line", Opt(Text()))
            ))))
        );

        static readonly Schema PrimSchema = Union(Text(), Number(), Bool());

        static readonly Schema ConditionSchema = Union(
            Strict(
                ("event", OneOf(
                    "radio",
                    "k9",
                    "cmd",
                    "twist",
                    "search",
                    "aggression",
                    "speak",
                    "cutOff",
                    "exit",
                    "reach",
                    "reveal",
                    "beatSkipped",
                    "shot",
                    "carGlass",
                    "taser",
                    "tased",
                    "spray",
                    "trip",
                    "getUp",
                    "grabTry",
                    "dropItem",
                    "drop",
                    "coneHit",
                    "kneel",
                    "fall",
                    "down",
                    "settled",
                    "drip",
                    "bledOut",
                    "flee",
                    "hide",
                    "escaped",
                    "takedown",
                    "cuffed",
                    "secured",
                    "civilian",
                    "civilianHit",
                    "civilianLeft",
                    "brawlHit",
                    "revived",
                    "emsArrived",
                    "emsTreat",
                    "emsShock",
                    "emsTransport",
                    "emsBoom",
                    "emsLeft",
                    "fire",
                    "fireCrew",
                    "yell",
                    "cough",
                    "soaked",
                    "hose",
                    "extinguisher",
                    "door",
                    "doorLocked",
                    "roomCleared",
                    "objective",
                    "trigger",
                    "flag",
                    "end",
                    "camOff",
                    "scene",
                    "aid",
                    "officerHit",
                    "stab",
                    "officerDown",
                    "dryFire",
                    "reload",
                    "carEnter",
                    "carExit",
                    "carLights",
                    "carRadio",
                    "carCrash",
                    "carHit",
                    "carThump",
                    "violation",
                    "pullingOver",
                    "carHonk",
                    "roadRage",
                    "mess",
                    "carSkid",
                    "pulledOver",
                    "stripTaken",
                    "stripStowed",
                    "stripLaid",
                    "spiked",
                    "tyresFixed",
                    "crateDown",
                    "ammoTaken",
                    "cruiserFixed",
                    "crash",
                    "rammed",
                    "pursuit",
                    "tried",
                    "ask",
                    "react",
                    "interrupt",
                    "firm",
                    "again",
                    "unasked",
                    "oneAtATime",
                    "answered",
                    "silence",
                    "tell",
                    "mood",
                    "note",
                    "caught",
                    "accused",
                    "tutorial",
                    "licenseRun",
                    "sobriety",
                    "secret",
                    "found",
                    "duel",
                    "pulled",
                    "trunkOpened",
                    "officerFell",
                    "officerUp",
                    "longGun",
                    "beanbag",
                    "longGunSeen",
                    "limbOff",
                    "bandaged",
                    "shove",
                    "punch",
                    "officerStagger",
                    "jump",
                    "beat",
                    "hordeProp",
                    "grab",
                    "heat",
                    "intervene",
                    "shooter",
                    "wildcard",
                    "mantle",
                    "land",
                    "hordeSpawn",
                    "hordeWave",
                    "hordeCleared",
                    "hordeWindup",
                    "hordeShot",
                    "suit",
                    "riotGear",
                    "witnessCall",
                    "streetCuffs",
                    "critterHit",
                    "k9Hit",
                    "critterBite",
                    "critterWave",
                    "critterOn",
                    "critterOff",
                    "heave",
                    "splat",
                    "wiped",
                    "critterFood",
                    "critterSupply",
                    "crittersCleared",
                    "swarmWave",
                    "swarmHit",
                    "swarmBoom",
                    "swarmHurt",
                    "swarmClear",
                    "swarmSupply",
                    "swarmUnplug",
                    "swarmEnd",
                    "fpvSwipe",
                    "fpvBump",
                    "fpvSwat",
                    "fpvNet",
                    "fpvBonk",
                    "fpvPop",
                    "fpvPhase"
                )),
                ("where", Opt(Partial(Text(), PrimSchema))),
                ("count", Opt(Whole(from: 1)))
            ),
            Strict(("after", Number(from: 0))),
            Strict(("state", List(Text(), least: 1))),
            Strict(("near", Text()), ("radius", Number(over: 0)), ("who", Opt(OneOf("driver")))),
            Strict(("flag", Text())),
            Strict(("all", List(Later(() => ConditionSchema), least: 1))),
            Strict(("any", List(Later(() => ConditionSchema), least: 1))),
            Strict(("not", Later(() => ConditionSchema)))
        );

        static readonly Schema TutorialStepSchema = Object(
            ("id", Text()),
            ("caption", Text()),
            ("say", Text()),
            ("done", ConditionSchema),
            ("hold", Opt(Number(from: 0)))
        );

        static readonly Schema CaseWhenSchema = Object(
            ("cuffed", Opt(Bool())),
            ("dead", Opt(Bool())),
            ("fled", Opt(Bool())),
            ("officerDown", Opt(Bool())),
            ("injured", Opt(Bool())),
            ("shotsMax", Opt(Whole(from: 0))),
            ("shotsMin", Opt(Whole(from: 0))),
            ("outcome", Opt(List(Text()))),
            ("gradeAtLeast", Opt(OneOf("S", "A", "B", "C", "D", "F"))),
            ("gradeAtMost", Opt(OneOf("S", "A", "B", "C", "D", "F"))),
            ("civilians", Opt(List(Object(("id", Text()), ("is", List(Text(), least: 1)))))),
            ("extras", Opt(List(Object(("label", Text()), ("is", List(Text(), least: 1)))))),
            ("objectives", Opt(List(Object(("id", Text()), ("is", OneOf("done", "failed", "open")))))),
            ("flag", Opt(Text()))
        );

        static readonly Schema EndingSchema = Object(
            ("id", Text()),
            ("name", Text()),
            ("text", Text()),
            ("when", CaseWhenSchema)
        );

        static readonly Schema CaseSchema = Object(
            ("rank", Whole(from: 0)),
            ("title", Text()),
            ("slot", Whole(from: 1)),
            ("teaser", Text()),
            ("blurb", Text()),
            ("endings", List(EndingSchema, least: 3))
        );

        static readonly Schema OffSchema = Strict(("x", Opt(Number())), ("y", Opt(Number())), ("z", Opt(Number())));

        static readonly Schema PieceSchema = Strict(
            ("id", Opt(Text())),
            ("kind", Text()),
            ("at", Text()),
            ("off", Opt(OffSchema)),
            ("rotY", Opt(Number())),
            ("scale", Opt(Number(over: 0))),
            ("gone", Opt(OneOf(true))),
            ("solid", Opt(Strict(("w", Number()), ("h", Number()), ("d", Number())))),
            ("params", Opt(Partial(Text(), Any()))),
            ("sites", Opt(List(Text(), least: 1))),
            ("version", Opt(Text()))
        );

        static readonly Schema DoingSchema = OneOf(
            "stand",
            "sit",
            "sitFloor",
            "crouch",
            "lie",
            "lean",
            "squat",
            "kneelOne",
            "sitCross",
            "slouch",
            "sitForward",
            "leanOver",
            "free",
            "foldArms",
            "hipHands",
            "call",
            "drink",
            "holdNose",
            "holdArm",
            "handsBack",
            "carry",
            "hover",
            "photo",
            "clasped",
            "oneHip",
            "hugSelf",
            "thinking",
            "onHead",
            "coverFace",
            "coverEars",
            "holdBelly",
            "rubNeck",
            "shadeEyes",
            "thumbsBelt",
            "wring",
            "oneUp",
            "bothUp",
            "signing"
        );

        static readonly Schema ArmsSchema = OneOf(
            "free",
            "foldArms",
            "hipHands",
            "call",
            "drink",
            "holdNose",
            "holdArm",
            "handsBack",
            "carry",
            "hover",
            "photo",
            "clasped",
            "oneHip",
            "hugSelf",
            "thinking",
            "onHead",
            "coverFace",
            "coverEars",
            "holdBelly",
            "rubNeck",
            "shadeEyes",
            "thumbsBelt",
            "wring",
            "oneUp",
            "bothUp",
            "signing"
        );

        static readonly Schema PersonSchema = Strict(
            ("at", Opt(Text())),
            ("off", Opt(OffSchema)),
            ("do", Opt(DoingSchema)),
            ("arms", Opt(ArmsSchema)),
            ("h", Opt(Number(over: 0))),
            ("to", Opt(Text())),
            ("hold", Opt(Text())),
            ("wear", Opt(List(Text()))),
            ("shy", Opt(Bool())),
            ("hidesBack", Opt(Bool())),
            ("limp", Opt(OneOf("L", "R", "LR"))),
            ("sites", Opt(List(Text(), least: 1))),
            ("versions", Opt(Partial(Text(), Object(
                ("hold", Opt(Text())),
                ("wear", Opt(List(Text()))),
                ("do", Opt(DoingSchema)),
                ("arms", Opt(ArmsSchema))
            ))))
        );

        static readonly Schema StageSchema = Strict(
            ("pieces", Opt(List(PieceSchema))),
            ("people", Opt(Partial(Text(), PersonSchema))),
            ("car", Opt(Partial(Text(), Any())))
        );

        static readonly Schema CrewSchema = Strict(
            ("pull", Opt(Partial(Text(), Strict(("label", Text(most: 40)), ("off", Text()), ("back", Text()))))),
            ("until", Opt(Text())),
            ("strangers", Opt(List(Text(), most: 3))),
            ("finds", Opt(List(Strict(
                ("id", Text()),
                ("piece", Text()),
                ("label", Text(most: 40)),
                ("text", Text()),
                ("stays", Opt(OneOf(true))),
                ("reach", Opt(Number()))
            )))),
            ("sneaks", Opt(List(Strict(
                ("who", Text()),
                ("after", Opt(Text())),
                ("caught", List(Text(), least: 1)),
                ("gone", Opt(Strict(("who", Text()), ("text", Text()))))
            ))))
        );

        static readonly Schema RangeSchema = Tuple(Number(), Number());

        static readonly Schema ShooterStyleSchema = OneOf("rusher", "holdout");

        static readonly Schema TemperSchema = OneOf("calm", "nervous", "drunk", "hostile");

        static readonly Schema HexSchema = Whole(from: 0, to: 16777215);

        static readonly Schema IntentSchema = OneOf("fight", "comply", "flee");

        static readonly Schema BigGunSchema = OneOf("shotgun", "rifle", "lmg");

        static readonly Schema TwistIdSchema = OneOf(
            "waistband",
            "pullAway",
            "boltPatdown",
            "fakeSurrender",
            "stall",
            "liesCar",
            "grandson",
            "jumpsOut"
        );

        static readonly Schema CivBehaviorSchema = OneOf("calm", "panic", "freeze", "film", "refuse");

        static readonly Schema CivilianSchema = Object(
            ("id", Text()),
            ("name", Text()),
            ("sex", Opt(OneOf("m", "f"))),
            ("start", Text()),
            ("exit", Text()),
            ("odds", Check<Table<double?>>(
                Partial(CivBehaviorSchema, Number(from: 0)),
                o => Math.Abs(o.Values().Reduce(0d, (a, b) => a + b.Value) - 1) < 1e-6,
                "odds must sum to 1"
            )),
            ("asHappened", CivBehaviorSchema),
            ("look", Opt(Object(
                ("skin", HexSchema),
                ("top", HexSchema),
                ("bottom", HexSchema),
                ("hair", HexSchema),
                ("outfit", Opt(OneOf(
                    "tee",
                    "apron",
                    "bartender",
                    "tank",
                    "jogger",
                    "polo",
                    "hoodie",
                    "robe",
                    "suit",
                    "hivis",
                    "biker",
                    "cardigan",
                    "western",
                    "workwear",
                    "sweatshirt",
                    "quilted",
                    "turnout",
                    "medic",
                    "judge"
                ))),
                ("build", Opt(OneOf("slim", "average", "heavy", "stocky"))),
                ("hat", Opt(OneOf(
                    "cap",
                    "visor",
                    "beanie",
                    "hardhat",
                    "headlamp",
                    "fireHelmet",
                    "chiefHelmet",
                    "santa",
                    "skiMask"
                ))),
                ("glasses", Opt(Bool())),
                ("hairdo", Opt(OneOf("short", "long", "buzz", "bald", "bun", "curly", "set", "crop", "bob"))),
                ("old", Opt(Bool())),
                ("barefoot", Opt(Bool())),
                ("vest", Opt(Bool())),
                ("sex", Opt(OneOf("m", "f")))
            ))),
            ("twist", Opt(TwistIdSchema)),
            ("until", Opt(Text())),
            ("say", Opt(List(Text(), least: 1))),
            ("chance", Opt(Number(from: 0, to: 1))),
            ("gag", Opt(Text())),
            ("brawls", Opt(OneOf("bigFish", "foldingChair", "trafficCone"))),
            ("cap", Opt(Text(like: @"^hat:.*")))
        );

        static readonly Schema ObjectiveSchema = Object(
            ("id", Text()),
            ("text", Text()),
            ("mate", Opt(Text())),
            ("nudge", Opt(Text())),
            ("done", ConditionSchema),
            ("failed", Opt(ConditionSchema)),
            ("optional", Opt(Bool())),
            ("now", Opt(Text()))
        );

        static readonly Schema DoSchema = OneOf(
            "stand",
            "sit",
            "sitFloor",
            "crouch",
            "lie",
            "lean",
            "squat",
            "kneelOne",
            "sitCross",
            "slouch",
            "sitForward",
            "leanOver",
            "free",
            "foldArms",
            "hipHands",
            "call",
            "drink",
            "holdNose",
            "holdArm",
            "handsBack",
            "carry",
            "hover",
            "photo",
            "clasped",
            "oneHip",
            "hugSelf",
            "thinking",
            "onHead",
            "coverFace",
            "coverEars",
            "holdBelly",
            "rubNeck",
            "shadeEyes",
            "thumbsBelt",
            "wring",
            "oneUp",
            "bothUp",
            "signing",
            "point",
            "shove",
            "pat",
            "wave",
            "keys",
            "tryHandle",
            "knock",
            "salute",
            "offer",
            "fanFace",
            "dustOff",
            "throwHands",
            "sill",
            "dig",
            "papers",
            "readPaper",
            "palms",
            "leanOut",
            "wheel",
            "sign",
            "pullDoor",
            "seatOut",
            "pulledOut",
            "elbow",
            "kick",
            "zapped",
            "wristHeld",
            "pullFree",
            "rollOver",
            "cuffedSit",
            "lifted",
            "cuffedStand",
            "lift",
            "backSeat",
            "backSeatAway",
            "squareUp",
            "backOff",
            "begKneel",
            "sob",
            "laughBent",
            "outOfBreath",
            "dance",
            "stagger",
            "tantrum",
            "retch",
            "shiver",
            "peek",
            "shadowBox",
            "preach",
            "flex",
            "tieShoe",
            "sitDown",
            "getUp",
            "fallBack",
            "hugKnees",
            "cuffedKneel",
            "cuffedSulk",
            "handsOnWheel",
            "headOnWheel",
            "wheelDrum",
            "climbOut",
            "tumbleOut",
            "walk",
            "look"
        );

        static readonly Schema PersonActSchema = Check<PersonAct>(
            Check<PersonAct>(
                Strict(
                    ("who", Text()),
                    ("do", Opt(DoSchema)),
                    ("arms", Opt(ArmsSchema)),
                    ("to", Opt(Text())),
                    ("stop", Opt(Number(from: 0))),
                    ("then", Opt(DoingSchema)),
                    ("wary", Opt(OneOf(true))),
                    ("pace", Opt(Number(over: 0, to: 4))),
                    ("limp", Opt(OneOf(true))),
                    ("stagger", Opt(Number(from: 0, to: 1))),
                    ("twitch", Opt(Number(from: 0, to: 1))),
                    ("h", Opt(Number(over: 0))),
                    ("secs", Opt(Number(over: 0))),
                    ("hold", Opt(OrNone(Text()))),
                    ("put", Opt(OneOf(true))),
                    ("wear", Opt(Text())),
                    ("unwear", Opt(Text())),
                    ("face", Opt(OrNone(OneOf(
                        "disbelief",
                        "sheepish",
                        "smug",
                        "alarmed",
                        "deadpan",
                        "amused",
                        "sideeye",
                        "pleading",
                        "disgusted",
                        "confused",
                        "exhausted",
                        "relieved",
                        "terrified",
                        "panicked",
                        "trembling",
                        "frozen",
                        "furious",
                        "irritated",
                        "resentful",
                        "offended",
                        "guilty",
                        "evasive",
                        "innocent",
                        "forcedSmile",
                        "sarcastic",
                        "laughing",
                        "goofy",
                        "eyeRoll",
                        "tearful",
                        "devastated",
                        "disappointed",
                        "ashamed",
                        "flirty",
                        "impressed",
                        "judgmental",
                        "embarrassed",
                        "yelling",
                        "defiant",
                        "hurt",
                        "listening",
                        "suspicious",
                        "skeptical",
                        "nervousLaugh",
                        "caught",
                        "scheming",
                        "bragging",
                        "bored",
                        "spacedOut",
                        "proud",
                        "jealous",
                        "gagging",
                        "wincing",
                        "sulking",
                        "begging",
                        "stunned",
                        "chokingUp",
                        "fuming",
                        "fakeCrying",
                        "whispering",
                        "shushing",
                        "mockShock",
                        "remembering",
                        "lightbulb",
                        "sniffling",
                        "starstruck",
                        "lovestruck",
                        "scoffing",
                        "snarling",
                        "dreading",
                        "hopeful",
                        "grateful",
                        "bargaining",
                        "stubborn",
                        "bitingBack",
                        "resigned",
                        "delirious",
                        "manic",
                        "wailing"
                    ))))
                ),
                a => Js.Truthy(a.@do)
                || Js.Truthy(a.arms)
                || a.hold != null
                || a.put == true
                || Js.Truthy(a.wear)
                || Js.Truthy(a.unwear)
                || a.face != null
                || a.twitch != null,
                "this act does nothing"
            ),
            a => a.@do != "walk"
            && a.@do != "look"
            || Js.Truthy(a.to),
            "walk and look need a \"to\""
        );

        static readonly Schema PieceActSchema = Strict(("piece", Text()), ("set", Text()));

        static readonly Schema ActSchema = Union(PersonActSchema, PieceActSchema);

        static readonly Schema ActionSchema = Union(
            Strict(("radio", Text())),
            Strict(("say", Object(("who", OneOf("dispatch", "officer", "driver")), ("text", Text())))),
            Strict(("flag", Text())),
            Strict(("end", Number(from: 0)), ("reason", Text())),
            Strict(("unlock", Text())),
            Strict(("lift", Text())),
            Strict(("send", Text())),
            Strict(("act", ActSchema))
        );

        static readonly Schema TriggerSchema = Object(
            ("id", Text()),
            ("when", ConditionSchema),
            ("do", List(ActionSchema, least: 1))
        );

        static readonly Schema GradingSchema = Object(
            ("procedure", Opt(Strict(("explain", Opt(Bool())), ("weapons", Opt(Bool())), ("search", Opt(Bool()))))),
            ("wording", Opt(Partial(OneOf(
                "explained",
                "notExplained",
                "weapons",
                "searched",
                "notSearched",
                "resolved"
            ), Text()))),
            ("goodEndings", Opt(List(OneOf("cuffed", "aided", "ems", "talked", "warned", "ticketed"), least: 1))),
            ("extras", Opt(List(Strict(
                ("event", OneOf(
                    "radio",
                    "k9",
                    "cmd",
                    "twist",
                    "search",
                    "aggression",
                    "speak",
                    "cutOff",
                    "exit",
                    "reach",
                    "reveal",
                    "beatSkipped",
                    "shot",
                    "carGlass",
                    "taser",
                    "tased",
                    "spray",
                    "trip",
                    "getUp",
                    "grabTry",
                    "dropItem",
                    "drop",
                    "coneHit",
                    "kneel",
                    "fall",
                    "down",
                    "settled",
                    "drip",
                    "bledOut",
                    "flee",
                    "hide",
                    "escaped",
                    "takedown",
                    "cuffed",
                    "secured",
                    "civilian",
                    "civilianHit",
                    "civilianLeft",
                    "brawlHit",
                    "revived",
                    "emsArrived",
                    "emsTreat",
                    "emsShock",
                    "emsTransport",
                    "emsBoom",
                    "emsLeft",
                    "fire",
                    "fireCrew",
                    "yell",
                    "cough",
                    "soaked",
                    "hose",
                    "extinguisher",
                    "door",
                    "doorLocked",
                    "roomCleared",
                    "objective",
                    "trigger",
                    "flag",
                    "end",
                    "camOff",
                    "scene",
                    "aid",
                    "officerHit",
                    "stab",
                    "officerDown",
                    "dryFire",
                    "reload",
                    "carEnter",
                    "carExit",
                    "carLights",
                    "carRadio",
                    "carCrash",
                    "carHit",
                    "carThump",
                    "violation",
                    "pullingOver",
                    "carHonk",
                    "roadRage",
                    "mess",
                    "carSkid",
                    "pulledOver",
                    "stripTaken",
                    "stripStowed",
                    "stripLaid",
                    "spiked",
                    "tyresFixed",
                    "crateDown",
                    "ammoTaken",
                    "cruiserFixed",
                    "crash",
                    "rammed",
                    "pursuit",
                    "tried",
                    "ask",
                    "react",
                    "interrupt",
                    "firm",
                    "again",
                    "unasked",
                    "oneAtATime",
                    "answered",
                    "silence",
                    "tell",
                    "mood",
                    "note",
                    "caught",
                    "accused",
                    "tutorial",
                    "licenseRun",
                    "sobriety",
                    "secret",
                    "found",
                    "duel",
                    "pulled",
                    "trunkOpened",
                    "officerFell",
                    "officerUp",
                    "longGun",
                    "beanbag",
                    "longGunSeen",
                    "limbOff",
                    "bandaged",
                    "shove",
                    "punch",
                    "officerStagger",
                    "jump",
                    "beat",
                    "hordeProp",
                    "grab",
                    "heat",
                    "intervene",
                    "shooter",
                    "wildcard",
                    "mantle",
                    "land",
                    "hordeSpawn",
                    "hordeWave",
                    "hordeCleared",
                    "hordeWindup",
                    "hordeShot",
                    "suit",
                    "riotGear",
                    "witnessCall",
                    "streetCuffs",
                    "critterHit",
                    "k9Hit",
                    "critterBite",
                    "critterWave",
                    "critterOn",
                    "critterOff",
                    "heave",
                    "splat",
                    "wiped",
                    "critterFood",
                    "critterSupply",
                    "crittersCleared",
                    "swarmWave",
                    "swarmHit",
                    "swarmBoom",
                    "swarmHurt",
                    "swarmClear",
                    "swarmSupply",
                    "swarmUnplug",
                    "swarmEnd",
                    "fpvSwipe",
                    "fpvBump",
                    "fpvSwat",
                    "fpvNet",
                    "fpvBonk",
                    "fpvPop",
                    "fpvPhase"
                )),
                ("where", Opt(Partial(Text(), PrimSchema))),
                ("absent", Opt(Bool())),
                ("text", Text()),
                ("pts", Whole(from: -50, to: 50))
            ))))
        );

        static readonly Schema VarValuesSchema = List(Text(), least: 1);

        static readonly Schema OddsSchema = Strict(("fight", Number()), ("comply", Number()), ("flee", Number()));

        static readonly Schema CastSchema = Strict(
            ("id", Opt(Text())),
            ("asHappened", Opt(Bool())),
            ("weight", Opt(OddsSchema)),
            ("vars", Partial(Text(), VarValuesSchema)),
            ("lies", Opt(Partial(Text(), OddsSchema)))
        );

        static readonly Schema LinesSchema = List(Text(least: 1), least: 1);

        static readonly Schema FactSchema = Strict(
            ("id", Text(like: @"^[a-zA-Z0-9_-]+$")),
            ("label", Text()),
            ("truth", Union(Text(), LinesSchema)),
            ("lie", Opt(LinesSchema)),
            ("lieOdds", Opt(OddsSchema)),
            ("evidence", Opt(Partial(OneOf(
                "license",
                "plate",
                "search",
                "near",
                "witness",
                "dispatch",
                "tests"
            ), Text()))),
            ("callout", Opt(Text())),
            ("confess", Opt(LinesSchema))
        );

        static readonly Schema QuestionSchema = Strict(
            ("id", Text(like: @"^[a-zA-Z0-9_-]+$")),
            ("label", Text()),
            ("text", Text()),
            ("fact", Opt(Text())),
            ("truth", LinesSchema),
            ("lie", Opt(LinesSchema)),
            ("opens", Opt(List(Text()))),
            ("needs", Opt(List(Text()))),
            ("gives", Opt(OneOf("license", "plate", "search", "near", "witness", "dispatch", "tests")))
        );

        public static readonly Schema StorySchema = Strict(
            ("vars", Opt(Partial(Text(), VarValuesSchema))),
            ("byType", Opt(Partial(Text(), Partial(Text(), VarValuesSchema)))),
            ("known", Opt(List(OneOf("license", "plate", "search", "near", "witness", "dispatch", "tests")))),
            ("cast", Opt(List(CastSchema))),
            ("facts", Default(List(FactSchema), "[]")),
            ("questions", Default(List(QuestionSchema), "[]")),
            ("common", Opt(List(Text()))),
            ("witnesses", Opt(Partial(Text(), LinesSchema)))
        );

        static readonly Schema IfSchema = Union(Text(), List(Text(), least: 1));

        static readonly Schema WordsSchema = Union(Text(least: 1), List(Text(least: 1), least: 1));

        static readonly Schema LineBeatSchema = Check<LineBeat>(
            Strict(
                ("do", Opt(OneOf(
                    "nod",
                    "nods",
                    "shake",
                    "chinUp",
                    "lookDown",
                    "lookAway",
                    "headBack",
                    "leanIn",
                    "drawBack",
                    "sag",
                    "shrug",
                    "palm",
                    "fling",
                    "chop",
                    "chops",
                    "point",
                    "self",
                    "thumb",
                    "outThere",
                    "wave",
                    "stop",
                    "slap",
                    "brow",
                    "give",
                    "doubleTake",
                    "scan",
                    "lookUp",
                    "noNo",
                    "slowNod",
                    "cock",
                    "recoil",
                    "bounce",
                    "shift",
                    "puff",
                    "laugh",
                    "flinch",
                    "startle",
                    "duck",
                    "pushDoor",
                    "twist",
                    "openUp",
                    "whoa",
                    "plead",
                    "rubHands",
                    "scratch",
                    "temple",
                    "facepalm",
                    "swear",
                    "sweep",
                    "roll",
                    "thisBig",
                    "pinch",
                    "pointDown",
                    "clap",
                    "fistShake",
                    "count",
                    "wipeEyes",
                    "cough",
                    "watch",
                    "rubNeckOnce",
                    "beckon",
                    "write",
                    "radio",
                    "paper"
                ))),
                ("hands", Opt(OneOf(
                    "point",
                    "pointHip",
                    "pointDown",
                    "pointAway",
                    "thumbBack",
                    "stop",
                    "stopBoth",
                    "handsUp",
                    "turnRound",
                    "keyTwist",
                    "wheel",
                    "dropIt",
                    "crossWrists",
                    "beckon",
                    "crook",
                    "shoo",
                    "easyNow",
                    "palm",
                    "shrug",
                    "fling",
                    "chop",
                    "chops",
                    "self",
                    "slap",
                    "count",
                    "wag",
                    "watching",
                    "hello",
                    "thumbsUp",
                    "okay",
                    "followFinger",
                    "knock",
                    "radio",
                    "handOut",
                    "license",
                    "notebook",
                    "ticket",
                    "watch",
                    "gloves",
                    "knuckles",
                    "dustOff",
                    "plant",
                    "plantTip"
                ))),
                ("face", Opt(OrNone(OneOf(
                    "disbelief",
                    "sheepish",
                    "smug",
                    "alarmed",
                    "deadpan",
                    "amused",
                    "sideeye",
                    "pleading",
                    "disgusted",
                    "confused",
                    "exhausted",
                    "relieved",
                    "terrified",
                    "panicked",
                    "trembling",
                    "frozen",
                    "furious",
                    "irritated",
                    "resentful",
                    "offended",
                    "guilty",
                    "evasive",
                    "innocent",
                    "forcedSmile",
                    "sarcastic",
                    "laughing",
                    "goofy",
                    "eyeRoll",
                    "tearful",
                    "devastated",
                    "disappointed",
                    "ashamed",
                    "flirty",
                    "impressed",
                    "judgmental",
                    "embarrassed",
                    "yelling",
                    "defiant",
                    "hurt",
                    "listening",
                    "suspicious",
                    "skeptical",
                    "nervousLaugh",
                    "caught",
                    "scheming",
                    "bragging",
                    "bored",
                    "spacedOut",
                    "proud",
                    "jealous",
                    "gagging",
                    "wincing",
                    "sulking",
                    "begging",
                    "stunned",
                    "chokingUp",
                    "fuming",
                    "fakeCrying",
                    "whispering",
                    "shushing",
                    "mockShock",
                    "remembering",
                    "lightbulb",
                    "sniffling",
                    "starstruck",
                    "lovestruck",
                    "scoffing",
                    "snarling",
                    "dreading",
                    "hopeful",
                    "grateful",
                    "bargaining",
                    "stubborn",
                    "bitingBack",
                    "resigned",
                    "delirious",
                    "manic",
                    "wailing"
                )))),
                ("on", Opt(Text(least: 1))),
                ("late", Opt(Number(from: 0, to: 5))),
                ("who", Opt(Text())),
                ("hand", Opt(OneOf("left", "right")))
            ),
            b => b.@do != null
            || b.face != null
            || b.hands != null,
            "a beat does something or pulls a face"
        );

        static readonly Schema ActingSchema = Check<string>(
            Text(),
            t => SharedStage.ReadActing(t) != null,
            "acting: not a face or gesture"
        );

        static readonly Schema AtSchema = Object(("x", Number()), ("y", Number()), ("z", Number()));

        static readonly Schema SceneStepSchema = Union(
            Strict(
                ("who", Text()),
                ("say", WordsSchema),
                ("gap", Opt(Number(from: 0))),
                ("over", Opt(Number(from: 0.2, to: 4))),
                ("take", Opt(Whole(from: 2, to: 9))),
                ("loud", Opt(Number(from: 0.2, to: 4))),
                ("beats", Opt(List(LineBeatSchema))),
                ("acting", Opt(ActingSchema)),
                ("if", Opt(IfSchema))
            ),
            Strict(("wait", Number(over: 0)), ("if", Opt(IfSchema))),
            Strict(("until", IfSchema), ("max", Opt(Number(over: 0))), ("if", Opt(IfSchema))),
            Strict(("drive", Text()), ("by", Opt(Text())), ("if", Opt(IfSchema))),
            Strict(("pass", OneOf(true)), ("if", Opt(IfSchema))),
            Strict(("window", Number(from: 0, to: 1)), ("if", Opt(IfSchema))),
            Strict(("siren", Bool()), ("if", Opt(IfSchema))),
            Strict(
                ("do", OneOf(
                    "exit",
                    "pull",
                    "handsUp",
                    "giveUp",
                    "kneel",
                    "layDown",
                    "load",
                    "run",
                    "reach",
                    "gone",
                    "wake",
                    "aid",
                    "disarm",
                    "attack",
                    "getUp",
                    "shootout",
                    "blown",
                    "slip"
                )),
                ("who", Opt(Text(like: @"^extra[1-3]$"))),
                ("if", Opt(IfSchema))
            ),
            Strict(("pose", OneOf("chest", "phone", "reachOver", "eat", "none")), ("if", Opt(IfSchema))),
            Strict(("cam", OneOf("off", "on")), ("later", Opt(Text())), ("if", Opt(IfSchema))),
            Strict(
                ("place", Partial(Text(), Text())),
                ("look", Opt(Text())),
                ("clock", Opt(Text(like: @"^\d\d:\d\d:\d\d$"))),
                ("if", Opt(IfSchema))
            ),
            Strict(("prop", Text()), ("to", AtSchema), ("if", Opt(IfSchema))),
            Strict(("sound", OneOf("phone", "carDoor", "crinkle", "squish")), ("if", Opt(IfSchema))),
            Strict(("splat", OneOf("dye", "sugar")), ("at", Text()), ("range", Number(over: 0)), ("if", Opt(IfSchema))),
            Strict(("flag", Text()), ("in", Opt(Number(over: 0))), ("if", Opt(IfSchema))),
            Strict(("act", ActSchema), ("if", Opt(IfSchema)))
        );

        static readonly Schema SceneChoiceSchema = Strict(
            ("label", Text(least: 1, most: 52)),
            ("say", Opt(Text())),
            ("beats", Opt(List(LineBeatSchema))),
            ("acting", Opt(ActingSchema)),
            ("cmd", Opt(Text())),
            ("use", Opt(OneOf(true))),
            ("at", Opt(Text())),
            ("once", Opt(OneOf(true))),
            ("loser", Opt(OneOf(true))),
            ("together", Opt(List(Text(), most: 3))),
            ("next", Text()),
            ("if", Opt(IfSchema))
        );

        static readonly Schema SceneNodeSchema = Strict(
            ("id", Text(like: @"^[\w-]{1,40}$")),
            ("steps", List(SceneStepSchema)),
            ("fork", Opt(Strict(
                ("choices", List(SceneChoiceSchema, least: 1, most: 8)),
                ("silence", Opt(Strict(("after", Number(over: 0)), ("next", Text())))),
                ("duel", Opt(Strict(("tie", Text()))))
            ))),
            ("next", Opt(Text())),
            ("branch", Opt(List(Strict(("next", Text()), ("if", Opt(IfSchema))), least: 2))),
            ("random", Opt(List(Text(), least: 2))),
            ("end", Opt(Number(from: 0))),
            ("reason", Opt(OneOf("cleared", "warned", "ticketed"))),
            ("done", Opt(OneOf(true)))
        );

        static readonly Schema Lines2Schema = List(Text(least: 1), least: 1);

        static readonly Schema SceneSchema = Faults<SceneScript>(
            Strict(
                ("id", Text()),
                ("with", Opt(Text())),
                ("anyway", Opt(OneOf(true))),
                ("within", Opt(Number(over: 0))),
                ("if", Opt(IfSchema)),
                ("beside", Opt(IfSchema)),
                ("when", Opt(ConditionSchema)),
                ("first", Opt(OneOf(true))),
                ("acted", Opt(OneOf(true))),
                ("talk", Opt(Number(from: 0.2, to: 1))),
                ("start", Text()),
                ("nodes", List(SceneNodeSchema, least: 1)),
                ("orders", Opt(Partial(Text(), Text()))),
                ("away", Opt(Strict(("dist", Number(over: 0)), ("lines", Lines2Schema)))),
                ("close", Opt(Strict(("dist", Number(over: 0)), ("lines", Lines2Schema)))),
                ("broken", Opt(Partial(OneOf(
                    "gun",
                    "shot",
                    "tased",
                    "hit",
                    "cuffed",
                    "order",
                    "ran",
                    "weapon",
                    "any"
                ), Lines2Schema))),
                ("ignores", Opt(List(OneOf("gun", "shot", "tased", "hit", "cuffed", "order", "ran", "weapon")))),
                ("stubborn", Opt(OneOf(true))),
                ("props", Opt(Partial(Text(), Strict(("kind", OneOf("cake")), ("at", AtSchema)))))
            ),
            SharedSchemas.ScriptFaults
        );

        public static readonly Schema IncidentSchema = Faults<IIncident>(
            Object(
                ("id", Text()),
                ("from", Opt(Text())),
                ("walkOns", Opt(Bool())),
                ("title", Text()),
                ("mission", Whole(over: 0)),
                ("tutorial", Opt(List(TutorialStepSchema, least: 1))),
                ("case", Opt(CaseSchema)),
                ("endings", Opt(List(EndingSchema, least: 3))),
                ("when", Opt(WHENSchema)),
                ("longGun", Opt(OneOf("warranted", "unwarranted"))),
                ("shootout", Opt(Union(Bool(), OneOf("later")))),
                ("site", Object(("kind", Text()))),
                ("stage", Opt(StageSchema)),
                ("crew", Opt(CrewSchema)),
                ("stopCar", Opt(Strict(
                    ("routes", Partial(Text(), Union(
                        List(XZSchema, least: 2),
                        Strict(("ahead", Number(over: 0)), ("top", Number(over: 0)), ("away", Opt(OneOf(true))))
                    ))),
                    ("half", Opt(XZSchema))
                ))),
                ("passing", Opt(Strict(
                    ("from", XZSchema),
                    ("to", XZSchema),
                    ("top", Number(over: 0)),
                    ("clear", Number(over: 0))
                ))),
                ("unitCar", Opt(Strict(("yaw", Number())))),
                ("critters", Opt(Strict(
                    ("count", Whole(from: 1, to: 150)),
                    ("up", Whole(from: 1, to: 70)),
                    ("spots", List(Object(
                        ("x", Number()),
                        ("z", Number()),
                        ("r", Number(over: 0)),
                        ("n", Whole(from: 1))
                    ), least: 1)),
                    ("from", List(XZSchema, least: 1)),
                    ("big", Opt(Whole(from: 0))),
                    ("carYaw", Opt(Number()))
                ))),
                ("swarm", Opt(Strict(
                    ("open", Number(from: 0)),
                    ("targets", List(Strict(
                        ("id", Text()),
                        ("kind", OneOf("generator", "chiller", "tank")),
                        ("at", Vec3Schema)
                    ), least: 1)),
                    ("from", List(XZSchema, least: 1)),
                    ("waves", List(Strict(
                        ("racer", Whole(from: 0)),
                        ("bomber", Opt(Whole(from: 0))),
                        ("boss", Opt(Whole(from: 0))),
                        ("up", Whole(from: 1, to: 16)),
                        ("from", List(Whole(from: 0), least: 1))
                    ), least: 1))
                ))),
                ("fpv", Opt(Strict(
                    ("open", Strict(
                        ("title", Text()),
                        ("sub", Text()),
                        ("lines", List(Strict(
                            ("at", Number()),
                            ("who", OneOf("officer", "dispatch")),
                            ("text", Text())
                        )))
                    )),
                    ("tour", List(Strict(
                        ("at", Number()),
                        ("who", OneOf("officer", "dispatch", "driver", "extra1")),
                        ("text", Text())
                    ))),
                    ("swipe", Strict(("driver", List(Text(), least: 1)), ("extra1", List(Text(), least: 1)))),
                    ("hide", Strict(("driver", List(Text(), least: 1)), ("extra1", List(Text(), least: 1)))),
                    ("swat", Strict(("driver", List(Text(), least: 1)), ("extra1", List(Text(), least: 1)))),
                    ("netted", Strict(("driver", List(Text(), least: 1)), ("extra1", List(Text(), least: 1)))),
                    ("help", Strict(("driver", List(Text(), least: 1)), ("extra1", List(Text(), least: 1)))),
                    ("haul", Strict(("driver", List(Text(), least: 1)), ("extra1", List(Text(), least: 1)))),
                    ("unwind", Strict(("driver", List(Text(), least: 1)), ("extra1", List(Text(), least: 1)))),
                    ("legs", Strict(("driver", List(Text(), least: 1)), ("extra1", List(Text(), least: 1)))),
                    ("boot", Strict(("driver", List(Text(), least: 1)), ("extra1", List(Text(), least: 1)))),
                    ("hood", Strict(("driver", List(Text(), least: 1)), ("extra1", List(Text(), least: 1)))),
                    ("hug", Strict(("driver", List(Text(), least: 1)), ("extra1", List(Text(), least: 1)))),
                    ("statue", Strict(("driver", List(Text(), least: 1)), ("extra1", List(Text(), least: 1)))),
                    ("shield", Strict(("driver", List(Text(), least: 1)), ("extra1", List(Text(), least: 1)))),
                    ("up", Strict(("driver", List(Text(), least: 1)), ("extra1", List(Text(), least: 1)))),
                    ("sneak", Strict(("driver", List(Text(), least: 1)), ("extra1", List(Text(), least: 1)))),
                    ("split", Strict(("driver", List(Text(), least: 1)), ("extra1", List(Text(), least: 1)))),
                    ("clash", List(Text(), least: 1)),
                    ("net", List(Text(), least: 1)),
                    ("crash", List(Text(), least: 1)),
                    ("spare", List(Text(), least: 1)),
                    ("done", Strict(("dropped", List(Text())), ("battery", List(Text())), ("netted", List(Text())))),
                    ("loot", Strict(("driver", List(Text(), least: 1)), ("extra1", List(Text(), least: 1))))
                ))),
                ("place", Opt(Text())),
                ("clock", Opt(Text(like: @"^\d{1,2}:\d{2}(:\d{2})?$"))),
                ("level", Text()),
                ("env", Opt(EnvSchema)),
                ("briefing", Object(
                    ("rows", List(Object(("k", Text()), ("v", Text())), least: 1)),
                    ("caption", Text())
                )),
                ("roles", Object(
                    ("driver", Object(
                        ("exitAfter", RangeSchema),
                        ("staysInCar", Opt(Bool())),
                        ("seat", Opt(Text())),
                        ("onFoot", Opt(Bool())),
                        ("label", Opt(Text())),
                        ("fleeTo", Opt(Text())),
                        ("boltFor", Opt(Number(over: 0))),
                        ("onSight", Opt(Bool())),
                        ("escapeRadio", Opt(Text())),
                        ("startsDown", Opt(Bool())),
                        ("slumped", Opt(Bool())),
                        ("brawlWith", Opt(Text())),
                        ("style", Opt(ShooterStyleSchema)),
                        ("temper", Opt(TemperSchema)),
                        ("look", Opt(Object(
                            ("skin", Opt(HexSchema)),
                            ("top", Opt(HexSchema)),
                            ("bottom", Opt(HexSchema)),
                            ("hair", Opt(HexSchema)),
                            ("outfit", Opt(Opt(OneOf(
                                "tee",
                                "apron",
                                "bartender",
                                "tank",
                                "jogger",
                                "polo",
                                "hoodie",
                                "robe",
                                "suit",
                                "hivis",
                                "biker",
                                "cardigan",
                                "western",
                                "workwear",
                                "sweatshirt",
                                "quilted",
                                "turnout",
                                "medic",
                                "judge"
                            )))),
                            ("build", Opt(Opt(OneOf("slim", "average", "heavy", "stocky")))),
                            ("hat", Opt(Opt(OneOf(
                                "cap",
                                "visor",
                                "beanie",
                                "hardhat",
                                "headlamp",
                                "fireHelmet",
                                "chiefHelmet",
                                "santa",
                                "skiMask"
                            )))),
                            ("glasses", Opt(Opt(Bool()))),
                            ("hairdo", Opt(Opt(OneOf(
                                "short",
                                "long",
                                "buzz",
                                "bald",
                                "bun",
                                "curly",
                                "set",
                                "crop",
                                "bob"
                            )))),
                            ("old", Opt(Opt(Bool()))),
                            ("barefoot", Opt(Opt(Bool()))),
                            ("vest", Opt(Opt(Bool()))),
                            ("sex", Opt(Opt(OneOf("m", "f"))))
                        )))
                    )),
                    ("extras", Opt(List(Object(
                        ("start", Text()),
                        ("label", Text()),
                        ("intents", Opt(Check<IncidentRolesExtrasIntents>(
                            Object(("fight", Number(from: 0)), ("comply", Number(from: 0)), ("flee", Number(from: 0))),
                            o => Math.Abs(o.fight + o.comply + o.flee - 1) < 1e-6,
                            "intent odds must sum to 1"
                        ))),
                        ("asHappened", Opt(IntentSchema)),
                        ("unarmed", Opt(Bool())),
                        ("gun", Opt(BigGunSchema)),
                        ("style", Opt(ShooterStyleSchema)),
                        ("temper", Opt(TemperSchema)),
                        ("fleeTo", Opt(Text())),
                        ("look", Opt(Object(
                            ("skin", Number()),
                            ("top", Number()),
                            ("bottom", Number()),
                            ("hair", Number()),
                            ("outfit", Opt(OneOf(
                                "tee",
                                "apron",
                                "bartender",
                                "tank",
                                "jogger",
                                "polo",
                                "hoodie",
                                "robe",
                                "suit",
                                "hivis",
                                "biker",
                                "cardigan",
                                "western",
                                "workwear",
                                "sweatshirt",
                                "quilted",
                                "turnout",
                                "medic",
                                "judge"
                            ))),
                            ("build", Opt(OneOf("slim", "average", "heavy", "stocky"))),
                            ("hat", Opt(OneOf(
                                "cap",
                                "visor",
                                "beanie",
                                "hardhat",
                                "headlamp",
                                "fireHelmet",
                                "chiefHelmet",
                                "santa",
                                "skiMask"
                            ))),
                            ("glasses", Opt(Bool())),
                            ("hairdo", Opt(OneOf(
                                "short",
                                "long",
                                "buzz",
                                "bald",
                                "bun",
                                "curly",
                                "set",
                                "crop",
                                "bob"
                            ))),
                            ("old", Opt(Bool())),
                            ("barefoot", Opt(Bool())),
                            ("vest", Opt(Bool())),
                            ("sex", Opt(OneOf("m", "f")))
                        )))
                    ), most: 3))),
                    ("officer", Opt(Object(("start", Opt(Text())))))
                )),
                ("intents", Check<IncidentRolesExtrasIntents>(
                    Object(("fight", Number(from: 0)), ("comply", Number(from: 0)), ("flee", Number(from: 0))),
                    o => Math.Abs(o.fight + o.comply + o.flee - 1) < 1e-6,
                    "intent odds must sum to 1"
                )),
                ("asHappened", Object(("intent", IntentSchema), ("twists", Opt(List(TwistIdSchema))))),
                ("twists", Opt(List(Object(
                    ("id", TwistIdSchema),
                    ("odds", Number(from: 0, to: 1)),
                    ("intents", List(IntentSchema))
                )))),
                ("maxTwists", Opt(Whole(from: 0))),
                ("lockedDoors", Opt(List(Text()))),
                ("stickyDoors", Opt(List(Text()))),
                ("waysOut", Opt(List(Text(), least: 2))),
                ("beats", List(Object(
                    ("id", OneOf("reach")),
                    ("after", RangeSchema),
                    ("requires", Object(("states", List(Text())), ("maxCompliance", Number())))
                ))),
                ("reachItem", Object(
                    ("fight", OneOf("gun", "knife", "phone")),
                    ("comply", OneOf("phone")),
                    ("flee", OneOf("phone"))
                )),
                ("dispatch", List(Object(("at", Number()), ("text", Text())))),
                ("commandText", Opt(Partial(Text(), Text()))),
                ("radioText", Opt(Partial(OneOf("plate", "plateLie"), Text()))),
                ("lines", Opt(Partial(OneOf(
                    "agit",
                    "gunOut",
                    "reach",
                    "recording",
                    "stall",
                    "refuse",
                    "yelled",
                    "calmOk",
                    "calmMeh",
                    "explainOk",
                    "explainNo"
                ), List(Text(), least: 1)))),
                ("pain", Opt(Partial(Text(), Partial(OneOf(
                    "shot",
                    "hit",
                    "tased",
                    "sprayed",
                    "held",
                    "running",
                    "charging",
                    "givesUp",
                    "scared"
                ), List(Text(), least: 1))))),
                ("talk", Opt(List(OneOf(
                    "license",
                    "weapons",
                    "whose",
                    "calm",
                    "explain",
                    "arrest",
                    "warn",
                    "ticket",
                    "sobriety"
                ), least: 1))),
                ("radio", Opt(List(OneOf(
                    "backup",
                    "plate",
                    "ems",
                    "shotsFired",
                    "runLicense",
                    "laptop",
                    "k9",
                    "ammo",
                    "repair"
                ), least: 1))),
                ("civilians", Opt(List(CivilianSchema))),
                ("objectives", Opt(List(ObjectiveSchema))),
                ("triggers", Opt(List(TriggerSchema))),
                ("grading", Opt(GradingSchema)),
                ("story", Opt(StorySchema)),
                ("personalities", Opt(Bool())),
                ("scenes", Opt(List(SceneSchema, least: 1))),
                ("trip", Opt(Strict(
                    ("range", Number(over: 0)),
                    ("after_s", Number(from: 0)),
                    ("throw", List(Strict(("say", Strict(("who", OneOf("driver")), ("text", Text())))), least: 1)),
                    ("after", Opt(List(Strict(
                        ("at", Number(from: 0)),
                        ("say", Strict(("who", OneOf("driver", "officer")), ("text", Text())))
                    ))))
                ))),
                ("real", Opt(Object(("blurb", Text()), ("basis", Text()), ("practice", Opt(OneOf(true)))))),
                ("serious", Opt(Strict(
                    ("noun", Text(least: 1)),
                    ("fates", Strict(
                        ("dead", Text(least: 1)),
                        ("hurt", Text(least: 1)),
                        ("held", Text(least: 1)),
                        ("free", Text(least: 1))
                    )),
                    ("cover", Strict(
                        ("dead", Text(least: 1)),
                        ("hurt", Text(least: 1)),
                        ("held", Text(least: 1)),
                        ("free", Text(least: 1)),
                        ("bystander", Text(least: 1))
                    )),
                    ("news", Strict(
                        ("dead", Tuple(Text(least: 1), Text(least: 1))),
                        ("hurt", Tuple(Text(least: 1), Text(least: 1))),
                        ("held", Tuple(Text(least: 1), Text(least: 1))),
                        ("free", Tuple(Text(least: 1), Text(least: 1)))
                    ))
                ))),
                ("intro", Text())
            ),
            SharedSchemas.IncidentFaults
        );

        public static readonly Schema SituationSchema = Loose(
            ("id", Text()),
            ("base", Text()),
            ("mission", Whole(over: 0))
        );

        static readonly Schema WalkOnSchema = Object(
            ("id", Text()),
            ("name", Text()),
            ("sex", Opt(OneOf("m", "f"))),
            ("odds", Check<Table<double?>>(
                Partial(CivBehaviorSchema, Number(from: 0)),
                o => Math.Abs(o.Values().Reduce(0d, (a, b) => a + b.Value) - 1) < 1e-6,
                "odds must sum to 1"
            )),
            ("asHappened", CivBehaviorSchema),
            ("look", Opt(Object(
                ("skin", HexSchema),
                ("top", HexSchema),
                ("bottom", HexSchema),
                ("hair", HexSchema),
                ("outfit", Opt(OneOf(
                    "tee",
                    "apron",
                    "bartender",
                    "tank",
                    "jogger",
                    "polo",
                    "hoodie",
                    "robe",
                    "suit",
                    "hivis",
                    "biker",
                    "cardigan",
                    "western",
                    "workwear",
                    "sweatshirt",
                    "quilted",
                    "turnout",
                    "medic",
                    "judge"
                ))),
                ("build", Opt(OneOf("slim", "average", "heavy", "stocky"))),
                ("hat", Opt(OneOf(
                    "cap",
                    "visor",
                    "beanie",
                    "hardhat",
                    "headlamp",
                    "fireHelmet",
                    "chiefHelmet",
                    "santa",
                    "skiMask"
                ))),
                ("glasses", Opt(Bool())),
                ("hairdo", Opt(OneOf("short", "long", "buzz", "bald", "bun", "curly", "set", "crop", "bob"))),
                ("old", Opt(Bool())),
                ("barefoot", Opt(Bool())),
                ("vest", Opt(Bool())),
                ("sex", Opt(OneOf("m", "f")))
            ))),
            ("until", Opt(Text())),
            ("say", Opt(List(Text(), least: 1))),
            ("chance", Number(from: 0, to: 1)),
            ("gag", Text()),
            ("brawls", Opt(OneOf("bigFish", "foldingChair", "trafficCone"))),
            ("cap", Opt(Text(like: @"^hat:.*"))),
            ("scenes", Opt(List(SceneSchema)))
        );

        public static readonly Schema WalkOnPoolSchema = Object(("walkOns", List(WalkOnSchema, least: 1)));

        static readonly Schema ByMoodSchema = Strict(
            ("calm", LinesSchema),
            ("nervous", LinesSchema),
            ("drunk", LinesSchema),
            ("hostile", LinesSchema)
        );

        public static readonly Schema CommonDialogueSchema = Strict(
            ("questions", List(QuestionSchema)),
            ("lines", Strict(
                ("hesitate", LinesSchema),
                ("overshare", LinesSchema),
                ("accuseLiar", LinesSchema),
                ("accuseHonest", LinesSchema),
                ("accuseDenies", LinesSchema),
                ("caughtRun", LinesSchema),
                ("caughtAngry", LinesSchema)
            )),
            ("reactions", Strict(
                ("calm", LinesSchema),
                ("nervous", LinesSchema),
                ("drunk", LinesSchema),
                ("hostile", LinesSchema),
                ("officer", LinesSchema)
            )),
            ("chat", Strict(
                ("officer", Strict(
                    ("insult", LinesSchema),
                    ("thanks", LinesSchema),
                    ("sorry", LinesSchema),
                    ("small", LinesSchema)
                )),
                ("reply", Strict(
                    ("insult", ByMoodSchema),
                    ("thanks", ByMoodSchema),
                    ("sorry", ByMoodSchema),
                    ("small", ByMoodSchema)
                ))
            )),
            ("interruptions", Strict(
                ("calm", LinesSchema),
                ("nervous", LinesSchema),
                ("drunk", LinesSchema),
                ("hostile", LinesSchema)
            )),
            ("lostPlace", LinesSchema),
            ("buttIn", Strict(("hostile", LinesSchema), ("drunk", LinesSchema))),
            ("silence", Strict(
                ("liar", LinesSchema),
                ("calm", LinesSchema),
                ("nervous", LinesSchema),
                ("drunk", LinesSchema),
                ("hostile", LinesSchema)
            )),
            ("prompts", Strict(
                ("calm", LinesSchema),
                ("nervous", LinesSchema),
                ("drunk", LinesSchema),
                ("hostile", LinesSchema)
            )),
            ("cuffed", ByMoodSchema),
            ("cuffing", ByMoodSchema),
            ("waiting", ByMoodSchema),
            ("comments", Strict(
                ("drawn", ByMoodSchema),
                ("backup", ByMoodSchema),
                ("searchClean", ByMoodSchema),
                ("goodCop", ByMoodSchema)
            )),
            ("oneAtATime", ByMoodSchema),
            ("alreadyAsked", ByMoodSchema),
            ("accuse", Strict(("label", Text()), ("text", Text()))),
            ("witness", Strict(("label", Text()), ("text", Text())))
        );

        static readonly Schema MoodOffsetsSchema = Strict(
            ("fear", Opt(Number())),
            ("anger", Opt(Number())),
            ("panic", Opt(Number())),
            ("deception", Opt(Number()))
        );

        static readonly Schema Lines3Schema = List(Text(least: 1), least: 1);

        static readonly Schema BackAnswerSchema = Strict(
            ("label", Text(least: 1, most: 24)),
            ("say", Text(least: 1)),
            ("reply", Opt(Text(least: 1))),
            ("anger", Opt(Number())),
            ("panic", Opt(Number())),
            ("fear", Opt(Number()))
        );

        static readonly Schema QuestionBackSchema = Strict(
            ("ask", Text(least: 1)),
            ("answers", List(BackAnswerSchema, least: 2, most: 3))
        );

        static readonly Schema PersonalitySchema = Strict(
            ("id", Text(like: @"^[a-zA-Z0-9_-]+$")),
            ("name", Text()),
            ("vibe", Text()),
            ("weight", Default(Strict(
                ("base", Opt(Number())),
                ("intent", Opt(Object(("fight", Opt(Number())), ("comply", Opt(Number())), ("flee", Opt(Number()))))),
                ("record", Opt(Partial(Text(), Number())))
            ), "{}")),
            ("mood", Default(MoodOffsetsSchema, "{}")),
            ("lieOdds", Default(Number(), "1")),
            ("seatTells", Default(List(OneOf("grip", "glance", "drift", "film", "eat", "clock")), "[]")),
            ("tellEvery", Opt(Tuple(Number(), Number()))),
            ("refuseLicense", Default(Whole(), "0")),
            ("foldsOnRecord", Default(Bool(), "false")),
            ("lines", Default(Partial(OneOf(
                "greet",
                "whyPrefix",
                "whySuffix",
                "licenseOk",
                "licenseRefuse",
                "licenseRelent",
                "explain",
                "explainAgain",
                "recordBad",
                "recordClean",
                "warn",
                "warnBad",
                "ticket",
                "out",
                "arrest",
                "idle",
                "chatInsult",
                "chatThanks",
                "chatSorry",
                "chatSmall"
            ), Lines3Schema), "{}")),
            ("unasked", Opt(Lines3Schema)),
            ("questionsBack", Opt(List(QuestionBackSchema)))
        );

        public static readonly Schema PersonalitiesFileSchema = Strict(
            ("personalities", List(PersonalitySchema, least: 1))
        );

        static readonly Schema HookSchema = Strict(
            ("id", Text(like: @"^[a-zA-Z0-9_-]+$")),
            ("name", Text()),
            ("small", Lines3Schema),
            ("unasked", Lines3Schema)
        );

        public static readonly Schema HooksFileSchema = Strict(("hooks", List(HookSchema)));

        static readonly Schema UnitSchema = Number(from: -1, to: 1);

        static readonly Schema AngleSchema = Number(from: -1000, to: 1000);

        static readonly Schema OneSchema = Opt(OneOf(1));

        public static readonly Schema WireInputSchema = Strict(
            ("mx", Opt(UnitSchema)),
            ("mz", Opt(UnitSchema)),
            ("y", AngleSchema),
            ("p", AngleSchema),
            ("s", OneSchema),
            ("c", OneSchema),
            ("a", OneSchema),
            ("f", OneSchema),
            ("w", Opt(Union(OneOf(0), OneOf(1), OneOf(2), OneOf(3), OneOf(4)))),
            ("r", OneSchema),
            ("fl", OneSchema),
            ("cmd", Opt(Check<string>(Text(), id => Commands.COMMAND_TEXT.Has(id), "Invalid input"))),
            ("ak", Opt(Text(like: @"^[a-zA-Z0-9_:~-]{1,48}$"))),
            ("i", OneSchema),
            ("aid", OneSchema),
            ("cl", OneSchema),
            ("ln", Opt(UnitSchema)),
            ("pk", OneSchema),
            ("ans", OneSchema),
            ("sr", OneSchema),
            ("k", OneSchema),
            ("tg", Opt(OneOf("beanbag", "shotgun", "rifle", "return"))),
            ("bd", OneSchema),
            ("fm", OneSchema),
            ("crd", OneSchema),
            ("sv", OneSchema),
            ("jp", OneSchema),
            ("q", Opt(Whole(from: 0)))
        );

        static readonly Schema NameSchema = Check<string>(
            Clean(Text(), s => s.Replace1(Js.Re(@"[^\p{L}\p{N} ._-]", "gu"), "").Trim().Slice(0, 16)),
            s => s.Length > 0,
            "Invalid input"
        );

        static readonly Schema MissionSchema = Strict(
            ("incidentId", Text(most: 64)),
            ("levelId", Opt(Text(most: 64))),
            ("seed", Opt(Whole(from: 0, to: 4294967295))),
            ("driverMode", Opt(OneOf("random", "asHappened", "comply", "flee", "fight"))),
            ("ragdoll", Opt(OneOf("realistic", "floppy", "ridiculous"))),
            ("act", Opt(Object(("spot", Text(most: 40)), ("role", Text(most: 40))))),
            ("horde", Opt(Bool())),
            ("protest", Opt(Bool())),
            ("shift", Opt(Strict(
                ("length", Opt(Number(from: 60, to: 14400))),
                ("mods", Opt(List(OneOf(
                    "fullMoon",
                    "heatwave",
                    "rain",
                    "rookie",
                    "fog",
                    "viral",
                    "taser5",
                    "budget",
                    "surplus",
                    "donut",
                    "manual",
                    "audit"
                ), most: 12))),
                ("pursuitRun", Opt(Bool())),
                ("freeRoam", Opt(Bool()))
            )))
        );

        static readonly Schema KeySchema = Opt(Text(least: 8, most: 64));

        public static readonly Schema ClientMsgSchema = By(
            "t",
            Object(
                ("t", OneOf("host")),
                ("v", Number()),
                ("name", NameSchema),
                ("mission", MissionSchema),
                ("key", KeySchema),
                ("again", Opt(Object(
                    ("code", Text(like: @"^[A-HJ-NP-Z2-9]{4}$")),
                    ("names", List(Text(most: 40), most: 8))
                )))
            ),
            Object(
                ("t", OneOf("join")),
                ("v", Number()),
                ("code", Text(most: 8)),
                ("name", NameSchema),
                ("key", KeySchema)
            ),
            Object(("t", OneOf("start")), ("mission", Opt(MissionSchema))),
            Object(("t", OneOf("input")), ("input", WireInputSchema)),
            Object(("t", OneOf("resync"))),
            Object(("t", OneOf("stop"))),
            Object(("t", OneOf("seat")), ("on", Bool())),
            Object(
                ("t", OneOf("watch")),
                ("state", Strict(
                    ("on", Bool()),
                    ("t", Number(from: 0, to: 36000)),
                    ("paused", Bool()),
                    ("n", Opt(Whole(from: 0, to: 999))),
                    ("phase", Opt(OneOf("intro", "play", "outro"))),
                    ("dispatch", Opt(Bool())),
                    ("holdIndex", Opt(Whole(from: -1, to: 999))),
                    ("elapsed", Opt(Number(from: 0, to: 36000))),
                    ("directorCam", Opt(Whole(from: 0, to: 31))),
                    ("seekId", Opt(Whole(from: 0, to: 2147483647)))
                ))
            ),
            Object(("t", OneOf("signal")), ("to", Text(most: 32)), ("data", Any())),
            Object(("t", OneOf("ping")), ("at", Number()), ("ms", Opt(Number(from: 0, to: 60000))))
        );
    }
}
