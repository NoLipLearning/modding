using System;
using System.Collections.Generic;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

namespace PaidLeave.Replay
{
    // What the video and online play read of the rules' own data, loaded from the JSON the rules write. Only the
    // fields that are read here have a name; `rest` keeps every other one, so nothing is lost on the way through.
    // The rules' own C# types take over from these once they exist (job B1).
    // A field that is not there stays null, exactly as `undefined` in the old code: ask for null, not for 0.

    public abstract class Piece
    {
        [JsonExtensionData] public IDictionary<string, JToken> rest;
        /// A copy that shares what is inside it, like `{ ...a }`. `rest` is shared too: treat it as read-only.
        protected T Copy<T>() where T : Piece => (T)MemberwiseClone();
        /// A field without a name of its own here; null when it is not there.
        public JToken Other(string name) => rest != null && rest.TryGetValue(name, out var v) ? v : null;
        public double? OtherNumber(string name) => (double?)Other(name);
        public string OtherText(string name) => (string)Other(name);
    }

    /// One moment of a recording (`Frame` in sim/src/types.ts).
    public sealed class Frame : Piece
    {
        public Shot atShot;
        public double t;
        public Officer officer;
        public List<Car> cars;
        public Dictionary<string, double> glass;
        public JToken strips;
        public Fleet fleet;
        public List<Crash> crashes;
        public JToken roadwork;
        public List<Mess> mess;
        public Ram ram;
        public JToken reels, limps, arms;
        public List<Walker> walkers;
        public Suspect driver;
        public JToken groundGun;
        public List<double> doors;
        public JToken wedged, lifted;
        public List<Officer> others;
        public List<Civilian> civilians;
        public JToken pieces, litter;
        public List<Suspect> extras;
        public JToken acting;
        public K9 k9;
        public JToken critters, swarm, fpv;
        public Ems ems;
        public JToken fires, fireLines, fireWays;
        public FireCrew fireCrew;
        public Frame With(Action<Frame> change) { var c = Copy<Frame>(); change(c); return c; }

        public sealed class Shot : Piece { public int si; public Suspect driver; public JToken groundGun; }
    }

    public sealed class Officer : Piece
    {
        public V3 pos, vel;
        public double yaw, pitch;
        public bool crouch;
        public int weapon;
        public double aimBlend, recoil;
        public bool fl, alive;
        public double hp;
        public double? lean;
        public bool? seated;
        public double? perch;
        public bool? lying;
        public double[] body;
        public string lg;
        public bool? bottle;
        public Officer With(Action<Officer> change) { var c = Copy<Officer>(); change(c); return c; }
    }

    public sealed class Car : Piece
    {
        public V3 pos;
        public double yaw;
        public bool lights, siren;
        public double? speed;
        public bool? police, ambulance, engine;
        public Car With(Action<Car> change) { var c = Copy<Car>(); change(c); return c; }
    }

    /// The step somebody is in the middle of (sim/src/gait.ts).
    public sealed class Stride : Piece
    {
        public double phase, amt;
        public Stride With(Action<Stride> change) { var c = Copy<Stride>(); change(c); return c; }
    }

    public sealed class Suspect : Piece
    {
        public V3 pos;
        public double yaw;
        public double[] pose;
        public bool gunOut;
        public bool? knifeOut;
        public bool phoneOut;
        public double doorAngle;
        public bool? inCar;
        public double? seatYaw;
        public Stride stride;
        [JsonProperty(NullValueHandling = NullValueHandling.Include)] public double[] ragdoll;
        public string personality;
        public Suspect With(Action<Suspect> change) { var c = Copy<Suspect>(); change(c); return c; }
    }

    public sealed class Walker : Piece
    {
        public V3 pos;
        public double yaw, phase;
        public bool? down;
        public string pose;
        public bool? cuffs;
        public int? job;
        public double? ride;
        public string who;
        public double? up;
        public double[] body;
        public Walker With(Action<Walker> change) { var c = Copy<Walker>(); change(c); return c; }
    }

    public sealed class Civilian : Piece
    {
        public V3 pos;
        public double yaw;
        public double[] pose;
        public bool phone, gone;
        public double[] body;
        public Stride stride;
        public Civilian With(Action<Civilian> change) { var c = Copy<Civilian>(); change(c); return c; }
    }

    public sealed class Crash : Piece
    {
        public double x, z, yaw, age;
        public Crash With(Action<Crash> change) { var c = Copy<Crash>(); change(c); return c; }
    }
    public sealed class Mess : Piece
    {
        public double age;
        public Mess With(Action<Mess> change) { var c = Copy<Mess>(); change(c); return c; }
    }
    public sealed class Ram : Piece
    {
        public double x, z, age;
        public int car;
        public Ram With(Action<Ram> change) { var c = Copy<Ram>(); change(c); return c; }
    }

    public sealed class Fleet : Piece
    {
        public List<Drone> drones;
        public Fleet With(Action<Fleet> change) { var c = Copy<Fleet>(); change(c); return c; }
        public sealed class Drone : Piece
        {
            public string kind;
            public V3 pos;
            public double yaw;
            public Drone With(Action<Drone> change) { var c = Copy<Drone>(); change(c); return c; }
        }
    }

    public sealed class K9 : Piece
    {
        public Dog dog;
        public Handler handler;
        public K9 With(Action<K9> change) { var c = Copy<K9>(); change(c); return c; }
        public sealed class Dog : Piece { public V3 pos; public double yaw; public string mode, item; public double? up; }
        public sealed class Handler : Piece
        {
            public V3 pos;
            public double yaw;
            public bool? down;
            public double[] body;
            public Handler With(Action<Handler> change) { var c = Copy<Handler>(); change(c); return c; }
        }
    }

    public sealed class Ems : Piece
    {
        public List<Medic> medics;
        [JsonProperty(NullValueHandling = NullValueHandling.Include)] public Gurney gurney;
        public Ems With(Action<Ems> change) { var c = Copy<Ems>(); change(c); return c; }
        public sealed class Medic : Piece
        {
            public V3 pos;
            public double yaw;
            public double[] pose;
            public int? i;
            public string item;
            public double? up;
            public bool? down;
            public double[] body;
            public Medic With(Action<Medic> change) { var c = Copy<Medic>(); change(c); return c; }
        }
        public sealed class Gurney : Piece { public V3 pos; public double yaw; public double? up, tilt; public double deck; public bool? load; }
    }

    public sealed class FireCrew : Piece
    {
        public int crew;
        public List<Man> men;
        public JToken jets;
        public List<Hose> held;
        public FireCrew With(Action<FireCrew> change) { var c = Copy<FireCrew>(); change(c); return c; }
        public sealed class Man : Piece
        {
            public int i;
            public double x, z, yaw;
            public string act;
            [JsonProperty("for")] public double since;
            public double? y;
            public double[] body;
            public Man With(Action<Man> change) { var c = Copy<Man>(); change(c); return c; }
        }
        public sealed class Hose : Piece
        {
            public int man;
            public int? oi;
            public double x, z, yaw;
            public double? load;
            public Hose With(Action<Hose> change) { var c = Copy<Hose>(); change(c); return c; }
        }
    }

    /// Something that happened (`SimEvent` in shared/src/events.ts). `type` says what; the other names belong to several
    /// kinds, and what only one or two kinds have is asked for with `Other`.
    public sealed class Ev : Piece
    {
        public double t;
        public string type;
        public int? oi, si;
        public string id, text, civ, tag;
        /// Words in most kinds, an officer's number in a few. What stands in the recording stays as it is, so that it can be
        /// handed back to the rules unchanged.
        [JsonIgnore] public string who => OtherText("who");
        [JsonIgnore] public string by => OtherText("by");
        public double? dur, wait, rate;
        public V3? pos;
        public Ev With(Action<Ev> change) { var c = Copy<Ev>(); change(c); return c; }
    }

    public sealed class Recording : Piece
    {
        public double seed;
        public string incidentId, from, levelId, siteId;
        public JToken site;
        public List<Frame> frames;
        public List<Ev> events;
        public double duration;
        public List<Person> civilians;
        public string suspect, clock;
        public List<string> officers;
        public List<Extra> extras;
        public sealed class Person : Piece { public string id, name; }
        public sealed class Extra : Piece { public string label, state; }
    }

    /// What the director made of a recording (`VideoPlan` in director/src/plan.ts).
    public sealed class Plan : Piece
    {
        public double duration;
        public Radio dispatch;
        public List<Ring> highlights;
        public List<double[]> skips, pursuit, slow, dashCuts, secCuts;
        public List<List<CamCut>> camCuts;
        public double[] dogCut;
        public Card intro, outro;
        public List<Freeze> freezes;
        public List<Line> voiceovers;
        public List<double[]> windows;
        public List<string> summary, press;
        public Paper news;
        public List<Bang> shots;
        public string clock;
        public List<Jump> clockJumps;
        /// From when to when which officer's bodycam shows it best.
        public sealed class CamCut : Piece { public double from, to; public int cam; }
        public sealed class Radio : Piece { public List<Said> lines; public double hold; }
        public sealed class Said : Piece { public double at; public string text; }
        public sealed class Card : Piece { public string text; public double hold; }
        public sealed class Line : Piece { public double t; public string text; }
        public sealed class Paper : Piece { public string paper, headline, sub; }
        public sealed class Bang : Piece { public double t; public string by; }
        public sealed class Jump : Piece { public double t; public string clock; }
        public sealed class Ring : Piece { public double t, dur; public string target; public int? si; public string color, label; }
    }

    public sealed class Freeze : Piece
    {
        public double t, hold;
        public string target;
        public int? si;
        public string color, label, text;
        public Orbit orbit;
        public Freeze With(Action<Freeze> change) { var c = Copy<Freeze>(); change(c); return c; }
        public sealed class Orbit : Piece { public double dist; public Ev shot; }
    }

    /// The host's video, shared with the room (`WatchState` in sim/src/net.ts).
    public sealed class WatchState : Piece
    {
        public bool on;
        public double t;
        public bool paused;
        public int? n;
        public string phase;
        public bool? dispatch;
        public int? holdIndex;
        public double? elapsed;
        public int? directorCam, seekId;
    }

    public static class Json
    {
        /// As JavaScript writes it: what is not there is left out. No dates are made out of texts that look like one.
        public static readonly JsonSerializerSettings How = new JsonSerializerSettings
        {
            NullValueHandling = NullValueHandling.Ignore, DateParseHandling = DateParseHandling.None, FloatParseHandling = FloatParseHandling.Double,
        };
        public static T Read<T>(string text) => JsonConvert.DeserializeObject<T>(text, How);
        public static string Write(object o) => JsonConvert.SerializeObject(o, How);
    }
}
