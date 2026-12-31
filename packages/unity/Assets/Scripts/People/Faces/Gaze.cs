using System;
using System.Collections.Generic;
using System.Text;
using System.Text.RegularExpressions;
using static PaidLeave.Animals.Sums;
using static PaidLeave.People.FaceSums;

namespace PaidLeave.People
{
    public enum GazeSide { Officer, Suspect, Other }

    /// Somebody there (`Person` in gaze.ts).
    public sealed class GazePerson
    {
        /// `y`: how high their eyes are.
        public double x, z, y;
        public GazeSide side;
        /// "m", "f", or null: nobody says.
        public string sex;
        /// Dead or out cold: may be looked at, looks at nobody.
        public bool @out;
        /// Pointing a gun.
        public bool armed;
        /// Which way an officer's gun points.
        public double? aim;
    }

    /// Everybody there, in the order they were first put in: s0 the suspect, s1 the next, c:id a bystander, o0 an officer, f and m the crews.
    public sealed class GazePeople
    {
        readonly List<string> keys = new List<string>();
        readonly List<GazePerson> people = new List<GazePerson>();
        readonly Dictionary<string, int> at = new Dictionary<string, int>();
        public int Count => keys.Count;
        public string Key(int i) => keys[i];
        public GazePerson At(int i) => people[i];
        public GazePerson Get(string key) => key != null && at.TryGetValue(key, out var i) ? people[i] : null;
        public void Set(string key, GazePerson p)
        {
            if (at.TryGetValue(key, out var i)) { people[i] = p; return; }
            at[key] = keys.Count;
            keys.Add(key);
            people.Add(p);
        }
        public void Clear() { keys.Clear(); people.Clear(); at.Clear(); }
    }

    /// Where somebody looks.
    public struct GazeLook
    {
        public double x, z;
        public double? y;
        /// How far the head goes along with the eyes: 1 turns to face them, less is a glance.
        public double head;
        /// The person it is, if it is one.
        public string who;
        /// Worth breaking off anything for.
        public bool now;
    }

    /// What the rules have somebody looking at: nobody said (the officer), nothing at all, or a spot.
    public struct GazeGiven
    {
        internal enum Kind { Unsaid, Nothing, Spot }
        internal Kind kind;
        internal double x, z;
        public static GazeGiven Nothing => new GazeGiven { kind = Kind.Nothing };
        public static GazeGiven Spot(double x, double z) => new GazeGiven { kind = Kind.Spot, x = x, z = z };
    }

    /// The parts of a `SimEvent` that turn heads.
    public struct GazeEvent
    {
        public string type;
        public double t;
        public double? dur;
        public int? oi, si;
        public string man, who, civ, id, text, words;
        /// `from` of a shot.
        public double x, z;
    }

    /// Where everybody's eyes are, moment to moment (`createAttention` in gaze.ts): they glance at the one they are talking about, look up when they
    /// are talked about, check how the others take it, and look towards a bang. Only drawn, never fed back.
    public sealed class Attention
    {
        enum Name { M, F, Any, Officer }
        struct Named { public double at; public Name who; }
        sealed class Talk
        {
            public string key, text;
            public double from, until;
            public readonly List<Named> names = new List<Named>();
            /// Whoever spoke before them, and when that ended: who they are answering.
            public string to;
            public double toUntil;
        }

        /// Who an event's speaker is on the page, or null.
        public static string SpeakerKey(in GazeEvent e)
        {
            if (e.type == "ask" || e.type == "cmd") return "o" + (e.oi ?? 0);
            if (e.type == "yell") return "f" + e.man;
            if (e.type != "speak" && e.type != "cutOff") return null;
            return e.who switch
            {
                "officer" => "o" + (e.oi ?? 0),
                "driver" => "s" + (e.si ?? 0),
                "civilian" => "c:" + e.civ,
                "medic" => "m",
                _ => null,
            };
        }

        static readonly (Regex, Name)[] words =
        {
            (Word(@"\b(he|him|his|he's|he'd|this guy|that guy|this man|that man|this idiot)\b"), Name.M),
            (Word(@"\b(she|her|hers|she's|she'd|this woman|that woman|this lady|that lady)\b"), Name.F),
            (Word(@"\b(they|them|these two|those two|you two)\b"), Name.Any),
            (Word(@"\bofficers?\b"), Name.Officer),
        };
        static Regex Word(string s) => new Regex(s, RegexOptions.ECMAScript);
        /// Small letters for the plain 26 only, as the browser's `i` compares them.
        static string Small(string s)
        {
            var to = new StringBuilder(s);
            for (var i = 0; i < to.Length; i++) if (to[i] >= 'A' && to[i] <= 'Z') to[i] = (char)(to[i] + 32);
            return to.ToString();
        }
        static void NamesIn(string text, List<Named> to)
        {
            to.Clear();
            var small = Small(text);
            foreach (var (re, who) in words)
                for (var m = re.Match(small); m.Success; m = m.NextMatch())
                {
                    var n = new Named { at = m.Index / Max(1, text.Length), who = who };
                    var i = to.Count;
                    while (i > 0 && to[i - 1].at > n.at) i--;
                    to.Insert(i, n);
                }
        }
        /// The words of a line that somebody present may be meant by ("m", "f", "any", "officer"), and when each is said (0 to 1).
        public static List<(double at, string who)> NamesIn(string text)
        {
            var all = new List<Named>();
            NamesIn(text, all);
            var to = new List<(double, string)>();
            foreach (var n in all) to.Add((n.at, n.who == Name.M ? "m" : n.who == Name.F ? "f" : n.who == Name.Any ? "any" : "officer"));
            return to;
        }

        /// A steady number from 0 to 1 for one person and one stretch of time.
        static double Chance(double seed, double n)
        {
            unchecked
            {
                var h = Whole(seed + 1) * 0x9e3779b1 ^ Whole(n + 7) * 0x85ebca6b;
                h = (h ^ (h >> 13)) * 0xc2b2ae35;
                return (h ^ (h >> 16)) / 4294967296.0;
            }
        }

        /// Too far away to be with somebody; as far as heads and eyes follow anybody; as far as a shot turns heads.
        const double Near = 9, Reach = 14, Heard = 40;
        /// How long a glance at the person being talked about lasts, and how far apart two of them are.
        const double Glance = 0.8, Apart = 1.9, Bang = 1.5, HoldFor = 0.4;
        /// After the last word: how long people stay with whoever said it. An answer comes within `Answers` of what it answers.
        const double Stay = 2.5, Answers = 8;
        /// With nothing being said: how often they look at the officer, and at each other (the rest of the time, about them).
        const double AtOfficer = 0.45, AtOthers = 0.4;
        /// How near an officer's gun has to point to hold their eyes while somebody else talks.
        const double AtMe = 0.4;

        struct Shooting { public double t, last, x, z, moved; }
        struct Held { public GazeLook look; public double since; }

        GazePeople people = new GazePeople();
        Talk talk, spare = new Talk();
        /// Shooting: when it began (heads turn once, not at every shot), the last shot, and where from since when.
        Shooting? bang;
        /// The latest moment asked about: a jump back means the replay was wound back.
        double clock;
        /// Which officer each person is with, so they don't flick between two standing side by side.
        readonly Dictionary<string, string> withOfficer = new Dictionary<string, string>(), withGun = new Dictionary<string, string>();
        /// What each person is looking at and since when: no look is shorter than it takes to see it.
        readonly Dictionary<string, Held> held = new Dictionary<string, Held>();
        readonly List<GazePerson> others = new List<GazePerson>();

        static double Far(GazePerson a, double x, double z) => Hypot(a.x - x, a.z - z);
        static double Far(GazePerson a, GazePerson b) => Far(a, b.x, b.z);
        GazeLook At(GazePerson p, double head, bool now = false)
        {
            string who = null;
            for (var i = 0; i < people.Count; i++) if (people.At(i) == p) who = people.Key(i);
            return new GazeLook { x = p.x, z = p.z, y = p.y, head = head, who = who, now = now };
        }

        enum Want { Threat, Meant, Spot, Bystander }
        static bool Threat(GazePerson p, GazePerson me) => p.armed && !p.@out && p.side != me.side;
        string Nearest(string key, Want want, Name name = Name.Any, double x = 0, double z = 0, string but = null)
        {
            var me = people.Get(key);
            string best = null;
            var d = Near;
            for (var i = 0; i < people.Count; i++)
            {
                var k = people.Key(i);
                var p = people.At(i);
                if (k == key || p.@out) continue;
                var ok = want switch
                {
                    Want.Threat => Threat(p, me),
                    Want.Meant => p.side != GazeSide.Officer && (name == Name.Any || p.sex == (name == Name.M ? "m" : "f")),
                    Want.Spot => Far(p, x, z) < 0.6,
                    _ => k != but && p.side != GazeSide.Officer,
                };
                if (!ok) continue;
                var m = Far(me, p);
                if (m < d) (best, d) = (k, m);
            }
            return best;
        }
        string OfficerFor(string key)
        {
            var me = people.Get(key);
            // Whoever is nearest, with a metre's grace for the one they had.
            withOfficer.TryGetValue(key, out var had);
            string best = null;
            var d = Reach;
            for (var i = 0; i < people.Count; i++)
            {
                var k = people.Key(i);
                var p = people.At(i);
                if (p.side != GazeSide.Officer || p.@out || k == key) continue;
                var m = Far(me, p) - (k == had ? 1 : 0);
                if (m < d) (best, d) = (k, m);
            }
            if (best != null) withOfficer[key] = best;
            return best;
        }
        /// The drawn gun they watch: the nearest, with a metre's grace for the one they had.
        string GunFor(string key)
        {
            var me = people.Get(key);
            var gun = Nearest(key, Want.Threat);
            withGun.TryGetValue(key, out var had);
            var was = people.Get(had);
            if (gun != null && was != null && Threat(was, me) && Far(me, was) < Far(me, people.Get(gun)) + 1) gun = had;
            if (gun != null) withGun[key] = gun;
            else withGun.Remove(key);
            return gun;
        }
        /// Towards the shooting: a far shot becomes a spot the same way, near enough for a neck to turn to.
        static GazeLook Towards(GazePerson me, double x, double z)
        {
            var k = Min(1, Near / Max(0.01, Far(me, x, z)));
            return new GazeLook { x = me.x + (x - me.x) * k, z = me.z + (z - me.z) * k, head = 1, now = true };
        }
        /// After winding back, what they were at later says nothing about now.
        void Wound(double t)
        {
            if (t < clock - 0.5)
            {
                withOfficer.Clear();
                withGun.Clear();
                held.Clear();
            }
            clock = t;
        }
        /// No look is shorter than it takes to see it, unless something worth breaking off for turns up.
        GazeLook? Hold(string key, double t, GazeLook? look)
        {
            var had = held.TryGetValue(key, out var was);
            var same = had && look is { } l && was.look.who == l.who && (l.who != null || was.look.x == l.x);
            if (had && look is { now: false } && !same && t >= was.since && t < was.since + HoldFor)
            {
                var p = people.Get(was.look.who);
                if (p != null && !p.@out) return At(p, was.look.head);
            }
            if (look == null) held.Remove(key);
            else if (!same || t < was.since) held[key] = new Held { look = look.Value, since = t };
            return look;
        }
        /// Who a word means, when `key` says it.
        string Meant(string key, Name who)
        {
            // They walked off (or were taken away) with the line still in the air.
            if (people.Get(key) == null) return null;
            return who == Name.Officer ? OfficerFor(key) : Nearest(key, Want.Meant, who);
        }
        /// The person `line`'s speaker is glancing at now, for a word he has just said.
        string PointedAt(Talk line, double t, double hold)
        {
            var len = line.until - line.from;
            double last = -9;
            foreach (var n in line.names)
            {
                var when = line.from + n.at * len;
                if (when - last < Apart) continue;
                last = when;
                // The eyes get there just before the word does.
                if (t >= when - 0.12 && t < when + hold) return Meant(line.key, n.who);
            }
            return null;
        }
        /// Near enough to somebody else's line, and their head has had time to come round.
        bool CanHear(GazePerson me, Talk line, double t)
        {
            var p = people.Get(line.key);
            return p != null && !p.@out && t >= line.from && Far(me, p) < Reach;
        }
        /// An officer's gun, pointed well past `me`.
        static bool Elsewhere(GazePerson gun, GazePerson me)
        {
            if (gun.side != GazeSide.Officer || gun.aim == null) return false;
            var a = Atan2(me.x - gun.x, me.z - gun.z) - gun.aim.Value;
            return Abs(Atan2(Sin(a), Cos(a))) > AtMe;
        }
        /// Picks one of `others`, or nobody.
        GazePerson Pick(double chance)
        {
            var i = (int)Math.Floor(chance * others.Count);
            return i < others.Count ? others[i] : null;
        }
        /// Nothing is being said: a while at the officer, a while at somebody else, a while at nothing much.
        GazeLook? About(string key, double t, double seed, string officer)
        {
            var me = people.Get(key);
            var every = 2.6 + 1.4 * Chance(seed, 2);
            var n = Math.Floor(t / every + Chance(seed, 4));
            var dice = Chance(seed, n + 11);
            var you = people.Get(officer);
            others.Clear();
            for (var i = 0; i < people.Count; i++)
            {
                var x = people.At(i);
                if (people.Key(i) != key && x.side != GazeSide.Officer && !x.@out && Far(me, x) < 7) others.Add(x);
            }
            if (you != null && dice < AtOfficer) return At(you, 1);
            var pick = Pick(Chance(seed, n + 29));
            if (pick != null && dice < AtOfficer + AtOthers) return At(pick, 0.8);
            if (you == null) return pick != null ? At(pick, 0.8) : (GazeLook?)null;
            // Alone with the officer, most of the time it is still the officer.
            if (pick == null && dice < 0.7) return At(you, 1);
            // Off to one side of them, at eye height.
            var way = Atan2(you.x - me.x, you.z - me.z) + (dice * 1000 % 1 < 0.5 ? -1 : 1) * (0.5 + 0.5 * Chance(seed, n + 47));
            return new GazeLook { x = me.x + Sin(way) * 5, z = me.z + Cos(way) * 5, y = me.y - 0.25, head = 0.7 };
        }
        static double Tenths(double t) => Math.Floor(t * 10 + 0.5);

        GazeLook? Choose(string key, double t, double seed, GazeGiven given, bool attends)
        {
            var me = people.Get(key);
            if (given.kind == GazeGiven.Kind.Nothing || me == null || me.@out) return null;
            var spot = given.kind == GazeGiven.Kind.Spot;
            if (spot && !attends)
            {
                // Something a scene wants looked at. If it is a person, their eyes.
                for (var i = 0; i < people.Count; i++)
                {
                    var p = people.At(i);
                    if (p != me && Far(p, given.x, given.z) < 0.35) return At(p, 1, true);
                }
                return new GazeLook { x = given.x, z = given.z, head = 1, now = true };
            }
            // Everybody looks round at a bang, not all at once.
            var late = 0.14 + 0.2 * Chance(seed, 1);
            if (bang is { } b && t > b.t + late && t < b.last + Bang && Far(me, b.x, b.z) > 0.8 && Far(me, b.x, b.z) < Heard) return Towards(me, b.x, b.z);

            string main = null;
            if (spot) main = Nearest(key, Want.Spot, x: given.x, z: given.z);
            var line = talk != null && t >= talk.from - 0.15 && t < talk.until + Stay ? talk : null;
            // With two officers there: the one who is talking.
            var boss = line != null ? people.Get(line.key) : null;
            if (main == null && boss?.side == GazeSide.Officer && Far(me, boss) < Reach) withOfficer[key] = main = line.key;
            // Somebody else is talking: at them, and the one talking at whoever they answer. Never just at the officer.
            if (main == null && line != null && line.key != key) main = CanHear(me, line, t - late) ? line.key : null;
            if (main == null && line != null && line.key == key && line.to != null && line.from - line.toUntil < Answers)
            {
                var p = people.Get(line.to);
                if (p != null && !p.@out && p.side != GazeSide.Officer && Far(me, p) < Near) main = line.to;
            }
            var listens = main != null;
            main ??= OfficerFor(key);
            var gun = GunFor(key);
            // Nobody takes their eyes off a gun that is out, but an officer's that points at somebody else can wait.
            if (gun != null && !(listens && line != null && t < line.until && Elsewhere(people.Get(gun), me))) return At(people.Get(gun), 1, true);
            var to = people.Get(main);
            GazeLook? GlanceAt(string k, double head = 0.55) => k != null && k != key && k != main && people.Get(k) is { } p ? At(p, head) : (GazeLook?)null;
            var stay = to != null ? At(to, 1) : (GazeLook?)null;

            if (line != null && line.key == key)
            {
                // Talking: at whoever they talk about on the word, and once in a long line at how it is going down.
                if (t > line.until + 0.9 && !listens) return About(key, t, seed, main);
                if (GlanceAt(t < line.until ? PointedAt(line, t, Glance) : null, 0.7) is { } g) return g;
                var len = line.until - line.from;
                var p = t - line.from - len * (0.55 + 0.2 * Chance(seed, Tenths(line.from)));
                if (len > 3.2 && p > 0 && p < 0.6) return GlanceAt(Nearest(key, Want.Bystander, but: main)) ?? stay;
                return stay;
            }
            if (line != null)
            {
                // Talked about: up go the eyes, to the one who said it.
                if (PointedAt(line, t - late, 1.3) == key) return At(people.Get(line.key) ?? to ?? me, 1);
                // Somebody else is being talked about: a look to see how they take it.
                var them = GlanceAt(PointedAt(line, t - late - 0.25, 0.9));
                if (them != null && Chance(seed, Tenths(line.from) + 3) < 0.7) return them;
            }
            if (line == null) return About(key, t, seed, main);
            // Now and then, a look round at the others.
            var every = 3.6 + 1.6 * Chance(seed, 2);
            var n = Math.Floor(t / every + Chance(seed, 4));
            var into = (t / every + Chance(seed, 4) - n) * every;
            if (into < 0.7 && Chance(seed, n + 11) < 0.75)
            {
                others.Clear();
                for (var i = 0; i < people.Count; i++)
                {
                    var k = people.Key(i);
                    var x = people.At(i);
                    if (k != key && k != main && !x.@out && Far(me, x) < 7) others.Add(x);
                }
                if (Pick(Chance(seed, n + 29)) is { } pick) return At(pick, 0.55);
            }
            return stay;
        }

        public void Clear()
        {
            talk = null;
            bang = null;
            withOfficer.Clear();
            withGun.Clear();
            held.Clear();
            clock = 0;
        }
        /// Something happened: a shot, a line, a line cut off.
        public void Note(in GazeEvent e)
        {
            var from = e.type == "hordeShot" ? people.Get("c:" + e.id) : null;
            if (e.type == "shot" || from != null)
            {
                double x = from?.x ?? e.x, z = from?.z ?? e.z;
                if (!(bang is { } b) || e.t < b.last || e.t > b.last + Bang) bang = new Shooting { t = e.t, last = e.t, x = x, z = z, moved = e.t };
                else
                {
                    b.last = e.t;
                    // Two people shooting at each other: heads go from one to the other, not at every shot.
                    if (e.t > b.moved + 1) (b.x, b.z, b.moved) = (x, z, e.t);
                    bang = b;
                }
            }
            var key = SpeakerKey(e);
            if (key == null) return;
            if (e.type == "cutOff")
            {
                // The sim doesn't say which suspect was cut off; only one of them talks at a time.
                if (talk != null && (talk.key == key || (e.who == "driver" && talk.key[0] == 's'))) talk.until = Min(talk.until, e.t);
                return;
            }
            var yell = e.type == "yell";
            var line = spare;
            // `t` is when it is really said.
            line.from = e.t;
            line.until = e.t + (e.dur ?? Max(0.8, (yell ? 12 : e.text.Length) * 0.06));
            line.text = yell ? e.words ?? "" : e.text;
            if (talk != null && talk.key != key) (line.to, line.toUntil) = (talk.key, talk.until);
            else (line.to, line.toUntil) = (talk?.to, talk?.toUntil ?? 0);
            line.key = key;
            NamesIn(line.text, line.names);
            spare = talk ?? new Talk();
            talk = line;
        }
        /// Everybody there, once a picture, before anybody is asked where they look.
        public void See(GazePeople all) => people = all;
        /// Where `key` looks at `t`. `attends`: what is given is only who they are listening to, so they may glance away from it.
        public GazeLook? Look(string key, double t, double seed, GazeGiven given = default, bool attends = false)
        {
            Wound(t);
            return Hold(key, t, Choose(key, t, seed, given, attends));
        }
        /// Whoever else is talking near `key`, for somebody busy watching something (a firefighter, the fire).
        public GazeLook? Hears(string key, double t, double seed)
        {
            var me = people.Get(key);
            if (me == null || me.@out || talk == null || talk.key == key || t >= talk.until + 0.6) return null;
            return CanHear(me, talk, t - 0.14 - 0.2 * Chance(seed, 1)) ? At(people.Get(talk.key), 1) : (GazeLook?)null;
        }
        /// Somebody walking by: a look at whoever is talking or shouting, then back to where they are going.
        public GazeLook? Passing(string key, double t, double seed)
        {
            var me = people.Get(key);
            Wound(t);
            if (me == null || me.@out) return null;
            if (bang is { } b && t > b.t + 0.2 && t < b.last + 4 && Far(me, b.x, b.z) < Heard) return Hold(key, t, Towards(me, b.x, b.z));
            var line = talk != null && t >= talk.from + 0.3 && t < talk.until + 0.5 ? people.Get(talk.key) : null;
            if (line != null && line != me && Far(me, line) < 8) return Hold(key, t, At(line, 0.8));
            var near = OfficerFor(key);
            if (near == null || Far(me, people.Get(near)) > 5) return Hold(key, t, null);
            return Hold(key, t, (t / 2.6 + Chance(seed, 5)) % 1 < 0.6 ? At(people.Get(near), 0.7) : (GazeLook?)null);
        }
    }
}
