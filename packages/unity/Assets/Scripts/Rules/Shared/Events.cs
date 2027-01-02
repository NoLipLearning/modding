// From packages/shared/src/events.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Hit
    {
        public string kind;
        public string zone;
        public double? part;
        public Vec3 local;
        public Vec3 p;
        public Vec3 n;
        public double? si;
        public string tag;
        public string id;
    }

    public sealed partial class SimEvent
    {
        public double t;
        public string type;
        public double? oi;
        public double? si;
        public string text;
        public object from;
        public bool? heard;
        public bool? urgent;
        public double? dur;
        public double? wait;
        public double? rate;
        public double? take;
        public double? loud;
        public string id;
        public string group;
        public string mood;
        public string found;
        public List<IPersonnelEntry> finds;
        public string reason;
        public object who;
        public string civ;
        public string tag;
        public bool? checkin;
        /// <summary>The officer, talking in a scene with the main suspect (not to a bystander, or to the room).</summary>
        public object to;
        public double? continuation;
        /// <summary>Said while somebody else at the scene is still talking: both are heard.</summary>
        public bool? over;
        public bool? radio;
        public string item;
        public object by;
        public string weapon;
        /// <summary>Fired from a long gun (missing: the pistol).</summary>
        public string gun;
        public IVec3OrXZ dir;
        public bool? justified;
        public string state;
        /// <summary>Fired at raccoons: nobody grades it.</summary>
        public bool? critter;
        public object hit;
        /// <summary>
        /// A shotgun's other pellets (where each went and what it struck; `dir` and `hit` above are the
        /// main one), or what a rifle round struck after going through the first thing.
        /// </summary>
        public List<SimEventPellets> pellets;
        public string pane;
        public Vec3 p;
        public object n;
        public object a;
        public Vec3 b;
        public string phase;
        public ISimEventAtOrVec3OrXZ at;
        public Vec3 pos;
        public double? ry;
        public string big;
        public bool? ragdoll;
        public bool? dead;
        public double? bleed;
        public double? size;
        public double? after;
        public object car;
        public bool? ok;
        public string behavior;
        public string zone;
        /// <summary>Plan 13: a bystander who had joined the fight (armed or not).</summary>
        public string intervener;
        /// <summary>Finished off where they already lay: their first hit is an event of its own.</summary>
        public bool? again;
        public string patient;
        public string outcome;
        public List<string> got;
        public string cause;
        public double? man;
        public string words;
        public bool? open;
        public string how;
        public string name;
        public string status;
        public string cue;
        /// <summary>`place`: the officers were put somewhere else, looking this way.</summary>
        public double? yaw;
        /// <summary>`camOff`: the call skips ahead, to this time and place.</summary>
        public string later;
        /// <summary>`place`: and the bodycam's clock says this from here on.</summary>
        public string clock;
        public double? left;
        public double? hp;
        /// <summary>Friendly fire: the partner (officer index) who fired the round (plan O9).</summary>
        public double? ff;
        public bool? lights;
        public bool? siren;
        public bool? on;
        public double? speed;
        public object kind;
        public string what;
        public double? tyres;
        public bool? police;
        public string target;
        public string into;
        public string point;
        public bool? backup;
        /// <summary>Nobody on the team did it: up on their own, or the ambulance crew (`by` is themself).</summary>
        public bool? self;
        /// <summary>Only tased or winded: they were never hurt.</summary>
        public bool? winded;
        public bool? spoken;
        public string why;
        public string about;
        public double? q;
        public bool? overshare;
        public string fact;
        public string src;
        public string label;
        public bool? honest;
        public string result;
        public bool? pass;
        public List<double> shown;
        public List<double> still;
        public double? loser;
        public bool? down;
        public bool? warranted;
        public string limb;
        public object compliant;
        public string hand;
        public string @do;
        public string hands;
        public bool? hard;
        public string special;
        public double? wave;
        public bool? cleared;
        public double? walker;
        public bool? burst;
        public string part;
        /// <summary>It was dead already: the body jumps, nothing else changes.</summary>
        public bool? body;
        public double? of;
        public double? @for;
        public bool? heal;
        public double? killed;
        public double? bites;
        public double? drone;
        public bool? held;
        public double? dist;
        public bool? fell;
    }

    public sealed partial class SimEventPellets
    {
        public Vec3 dir;
        public Hit hit;
    }

    public sealed partial class SimEventAt
    {
        public double x;
        public double z;
        public double? r;
    }

    public static class SharedEvents
    {
        /// <summary>Every event type, for checking scenario data (a type error here means the list is out of date).</summary>
        public static readonly List<string> SIM_EVENT_TYPES = new List<string> {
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
            "scuffle",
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
            "fpvPhase",
            "tell",
        };

        /// <summary>Fails to compile if an event type is missing from SIM_EVENT_TYPES.</summary>
        public const bool SIM_EVENT_TYPES_COMPLETE = true;
    }
}
