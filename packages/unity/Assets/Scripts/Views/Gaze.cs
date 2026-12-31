using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;
using PaidLeave.Sim;
using PaidLeave.Town;

namespace PaidLeave.Views
{
    using Js = PaidLeave.Town.Js;
    using Seen = PaidLeave.People.Seen;

    /// Somebody who can look or be looked at, this picture.
    public sealed class GazePerson
    {
        public double x, z;
        /// How high their eyes are.
        public double y;
        /// "officer", "suspect" or "other".
        public string side;
        /// "m", "f" or null.
        public string sex;
        /// Dead or out cold: may be looked at, looks at nobody.
        public bool @out;
        /// Pointing a gun.
        public bool armed;
        /// Which way an officer's gun points.
        public double? aim;
    }

    /// Where everybody's eyes are, moment to moment (render/gaze.ts). Only drawn, never fed back: worked out from the clock and
    /// the lines, so a replay looks the same as the call did. A `Seen` that comes back is reused for that person the next time.
    public sealed class Gaze
    {
        /// Hand this to `Look` when the sim says they look at nothing (null in the old frame). C# null means left out: the officer.
        public static readonly XZ Nothing = new XZ();

        /// A look, by value. `has` false: none.
        struct Glance
        {
            public bool has, now;
            public double x, z, head;
            public double? y;
            public string who;
        }
        sealed class Talk
        {
            public string key;
            public double from, until;
            public List<(double at, string who)> names;
            /// Whoever spoke before them, and when that ended: who they are answering.
            public string toKey;
            public double toUntil;
        }
        sealed class Bang { public double t, last, x, z, moved; }
        enum Want { Threat, Near, Meant, NotOfficer }

        static readonly (Regex re, string who)[] NAMES =
        {
            (Words(@"\b(he|him|his|he's|he'd|this guy|that guy|this man|that man|this idiot)\b"), "m"),
            (Words(@"\b(she|her|hers|she's|she'd|this woman|that woman|this lady|that lady)\b"), "f"),
            (Words(@"\b(they|them|these two|those two|you two)\b"), "any"),
            (Words(@"\bofficers?\b"), "officer"),
        };
        static Regex Words(string pattern) => new Regex(pattern, RegexOptions.ECMAScript | RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

        /// Too far away to be with somebody.
        const double NEAR = 9;
        /// As far as heads and eyes follow anybody, and as far as a shot turns heads.
        const double REACH = 14, HEARD = 40;
        /// How long a glance at the person being talked about lasts, and how far apart two of them are.
        const double GLANCE = 0.8, APART = 1.9, BANG = 1.5, HOLD = 0.4;
        /// After the last word: how long people stay with whoever said it.
        const double STAY = 2.5;
        /// An answer comes within this long of what it answers.
        const double ANSWERS = 8;
        /// With nothing being said: how often they look at the officer, and at each other.
        const double AT_OFFICER = 0.45, AT_OTHERS = 0.4;
        /// How near an officer's gun has to point to hold their eyes while somebody else talks.
        const double AT_ME = 0.4;

        Dictionary<string, GazePerson> people = new Dictionary<string, GazePerson>();
        Talk talk;
        /// Shooting: when it began (heads turn once, not at every shot), the last shot, and where from since when.
        Bang bang;
        /// The latest moment asked about: a jump back means the replay was wound back.
        double clock;
        /// Which officer each person is with, so they don't flick between two standing side by side.
        readonly Dictionary<string, string> withOfficer = new Dictionary<string, string>();
        readonly Dictionary<string, string> withGun = new Dictionary<string, string>();
        /// What each person is looking at and since when: no look is shorter than it takes to see it.
        readonly Dictionary<string, (Glance look, double since)> held = new Dictionary<string, (Glance, double)>();
        readonly List<GazePerson> others = new List<GazePerson>();
        readonly Dictionary<string, Seen> looked = new Dictionary<string, Seen>(), passed = new Dictionary<string, Seen>(), heardBy = new Dictionary<string, Seen>();

        /// Who `who` is on the page: s0 the suspect, s1 the next, c:id a bystander, o0 an officer.
        public static string SpeakerKey(SimEvent e)
        {
            if (e.type == "ask" || e.type == "cmd") return "o" + Js.Str(e.oi ?? 0);
            if (e.type == "yell") return "f" + Js.Str(e.man);
            if (e.type != "speak" && e.type != "cutOff") return null;
            switch (e.who as string)
            {
                case "officer": return "o" + Js.Str(e.oi ?? 0);
                case "driver": return "s" + Js.Str(e.si ?? 0);
                case "civilian": return "c:" + (e.civ ?? "");
                case "medic": return "m";
                default: return null;
            }
        }

        /// The words of a line that somebody present may be meant by, and when each is said (0 to 1).
        public static List<(double at, string who)> NamesIn(string text)
        {
            var all = new List<(double at, string who)>();
            foreach (var (re, who) in NAMES)
                foreach (Match m in re.Matches(text))
                {
                    var at = m.Index / Math.Max(1.0, text.Length);
                    var i = all.Count;
                    while (i > 0 && all[i - 1].at > at) i--;
                    all.Insert(i, (at, who));
                }
            return all;
        }

        /// A steady number from 0 to 1 for one person and one stretch of time.
        static double Chance(double seed, double n)
        {
            var h = Js.Imul(seed + 1, 0x9e3779b1) ^ Js.Imul(n + 7, 0x85ebca6b);
            h = Js.Imul(h ^ (int)((uint)h >> 13), 0xc2b2ae35);
            return (uint)(h ^ (int)((uint)h >> 16)) / 4294967296.0;
        }

        static double Far(GazePerson a, double x, double z) => Js.Hypot(a.x - x, a.z - z);
        static double Far(GazePerson a, GazePerson b) => Far(a, b.x, b.z);
        GazePerson Get(string key) => key != null && people.TryGetValue(key, out var p) ? p : null;

        Glance At(GazePerson p, double head)
        {
            string who = null;
            foreach (var kv in people) if (kv.Value == p) who = kv.Key;
            return new Glance { has = true, x = p.x, z = p.z, y = p.y, head = head, who = who };
        }

        /// The nearest who is wanted. `side`: the asker's; `sex`: who a word means; `x`, `z`: a spot; `not`: somebody left out.
        string Nearest(string key, Want want, string side = null, string sex = null, double x = 0, double z = 0, string not = null)
        {
            var me = people[key];
            string best = null;
            var d = NEAR;
            foreach (var kv in people)
            {
                var k = kv.Key;
                var p = kv.Value;
                if (k == key || p.@out) continue;
                var ok = want == Want.Threat ? p.armed && !p.@out && p.side != side
                    : want == Want.Near ? Far(p, x, z) < 0.6
                    : want == Want.Meant ? p.side != "officer" && (sex == "any" || p.sex == sex)
                    : k != not && p.side != "officer";
                if (!ok) continue;
                var m = Far(me, p);
                if (m < d) { best = k; d = m; }
            }
            return best;
        }

        string OfficerFor(string key)
        {
            var me = people[key];
            // Whoever is talking to them, else whoever is nearest, with a metre's grace for the one they had.
            withOfficer.TryGetValue(key, out var had);
            string best = null;
            var d = REACH;
            foreach (var kv in people)
            {
                var k = kv.Key;
                var p = kv.Value;
                if (p.side != "officer" || p.@out || k == key) continue;
                var m = Far(me, p) - (k == had ? 1 : 0);
                if (m < d) { best = k; d = m; }
            }
            if (best != null) withOfficer[key] = best;
            return best;
        }

        /// The drawn gun they watch: the nearest, with a metre's grace for the one they had.
        string GunFor(string key)
        {
            var me = people[key];
            var gun = Nearest(key, Want.Threat, me.side);
            withGun.TryGetValue(key, out var had);
            var was = Get(had);
            if (gun != null && was != null && was.armed && !was.@out && was.side != me.side && Far(me, was) < Far(me, people[gun]) + 1) gun = had;
            if (gun != null) withGun[key] = gun;
            else withGun.Remove(key);
            return gun;
        }

        /// Towards the shooting: a far shot becomes a spot the same way, near enough for a neck to turn to.
        static Glance Towards(GazePerson me, double x, double z)
        {
            var k = Math.Min(1, NEAR / Math.Max(0.01, Far(me, x, z)));
            return new Glance { has = true, x = me.x + (x - me.x) * k, z = me.z + (z - me.z) * k, head = 1, now = true };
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
        Glance Hold(string key, double t, Glance look)
        {
            var had = held.TryGetValue(key, out var was);
            var same = had && look.has && was.look.who == look.who && (look.who != null || was.look.x == look.x);
            if (had && look.has && !same && !look.now && t >= was.since && t < was.since + HOLD)
            {
                var p = Get(was.look.who);
                if (p != null && !p.@out) return At(p, was.look.head);
            }
            if (!look.has) held.Remove(key);
            else if (!same || t < was.since) held[key] = (look, t);
            return look;
        }

        /// Who a word means, when `key` says it.
        string Meant(string key, string who)
        {
            // They walked off (or were taken away) with the line still in the air.
            if (!people.ContainsKey(key)) return null;
            if (who == "officer") return OfficerFor(key);
            return Nearest(key, Want.Meant, sex: who);
        }

        /// The person `line`'s speaker is glancing at now, for a word he has just said.
        string PointedAt(Talk line, double t, double hold)
        {
            var len = line.until - line.from;
            double last = -9;
            foreach (var n in line.names)
            {
                var when = line.from + n.at * len;
                if (when - last < APART) continue;
                last = when;
                // The eyes get there just before the word does.
                if (t >= when - 0.12 && t < when + hold) return Meant(line.key, n.who);
            }
            return null;
        }

        /// Near enough to somebody else's line, and their head has had time to come round.
        bool CanHear(GazePerson me, Talk line, double t)
        {
            var p = Get(line.key);
            return p != null && !p.@out && t >= line.from && Far(me, p) < REACH;
        }

        /// An officer's gun, pointed well past `me`.
        static bool Elsewhere(GazePerson gun, GazePerson me)
        {
            if (gun.side != "officer" || gun.aim == null) return false;
            var a = Math.Atan2(me.x - gun.x, me.z - gun.z) - gun.aim.Value;
            return Math.Abs(Math.Atan2(Math.Sin(a), Math.Cos(a))) > AT_ME;
        }

        /// Everybody else within reach of a look, into `others`.
        void Others(string key, string not)
        {
            var me = people[key];
            others.Clear();
            foreach (var kv in people)
                if (kv.Key != key && kv.Key != not && !kv.Value.@out && Far(me, kv.Value) < 7) others.Add(kv.Value);
        }

        GazePerson Pick(double dice)
        {
            var i = (int)Math.Floor(dice * others.Count);
            return i >= 0 && i < others.Count ? others[i] : null;
        }

        /// Nothing is being said: a while at the officer, a while at somebody else, a while at nothing much.
        Glance About(string key, double t, double seed, string officer)
        {
            var me = people[key];
            var every = 2.6 + 1.4 * Chance(seed, 2);
            var n = Math.Floor(t / every + Chance(seed, 4));
            var dice = Chance(seed, n + 11);
            var you = Get(officer);
            Others(key, null);
            for (var i = others.Count - 1; i >= 0; i--) if (others[i].side == "officer") others.RemoveAt(i);
            if (you != null && dice < AT_OFFICER) return At(you, 1);
            var pick = Pick(Chance(seed, n + 29));
            if (pick != null && dice < AT_OFFICER + AT_OTHERS) return At(pick, 0.8);
            if (you == null) return pick != null ? At(pick, 0.8) : default;
            // Alone with the officer, most of the time it is still the officer.
            if (pick == null && dice < 0.7) return At(you, 1);
            // Off to one side of them, at eye height.
            var way = Math.Atan2(you.x - me.x, you.z - me.z) +
                (dice * 1000 % 1 < 0.5 ? -1 : 1) * (0.5 + 0.5 * Chance(seed, n + 47));
            return new Glance { has = true, x = me.x + Math.Sin(way) * 5, z = me.z + Math.Cos(way) * 5, y = me.y - 0.25, head = 0.7 };
        }

        /// A look at `k`, unless it is themself, the one they are with anyway, or nobody.
        Glance GlanceAt(string key, string main, string k, double head = 0.55) =>
            k != null && k != key && k != main && people.ContainsKey(k) ? At(people[k], head) : default;

        Glance Choose(string key, double t, double seed, XZ given, bool attends)
        {
            var me = Get(key);
            if (given == Nothing || me == null || me.@out) return default;
            if (given != null && !attends)
            {
                // Something a scene wants looked at. If it is a person, their eyes.
                foreach (var kv in people)
                    if (kv.Value != me && Far(kv.Value, given.x, given.z) < 0.35)
                    {
                        var seen = At(kv.Value, 1);
                        seen.now = true;
                        return seen;
                    }
                return new Glance { has = true, x = given.x, z = given.z, head = 1, now = true };
            }
            // Everybody looks round at a bang, not all at once.
            var late = 0.14 + 0.2 * Chance(seed, 1);
            if (bang != null && t > bang.t + late && t < bang.last + BANG && Far(me, bang.x, bang.z) > 0.8 && Far(me, bang.x, bang.z) < HEARD)
                return Towards(me, bang.x, bang.z);

            string main = null;
            if (given != null) main = Nearest(key, Want.Near, x: given.x, z: given.z);
            var line = talk != null && t >= talk.from - 0.15 && t < talk.until + STAY ? talk : null;
            // With two officers there: the one who is talking.
            var boss = line != null ? Get(line.key) : null;
            if (main == null && boss != null && boss.side == "officer" && Far(me, boss) < REACH) withOfficer[key] = main = line.key;
            // Somebody else is talking: at them, and the one talking at whoever they answer. Never just at the officer.
            if (main == null && line != null && line.key != key) main = CanHear(me, line, t - late) ? line.key : null;
            if (main == null && line != null && line.key == key && line.toKey != null && line.from - line.toUntil < ANSWERS)
            {
                var p = Get(line.toKey);
                if (p != null && !p.@out && p.side != "officer" && Far(me, p) < NEAR) main = line.toKey;
            }
            var listens = main != null;
            main ??= OfficerFor(key);
            var gun = GunFor(key);
            // Nobody takes their eyes off a gun that is out, but an officer's that points at somebody else can wait.
            if (gun != null && !(listens && line != null && t < line.until && Elsewhere(people[gun], me)))
            {
                var seen = At(people[gun], 1);
                seen.now = true;
                return seen;
            }
            var to = Get(main);
            var stay = to != null ? At(to, 1) : default;

            if (line != null && line.key == key)
            {
                // Talking: at whoever they talk about on the word, and once in a long line at how it is going down.
                if (t > line.until + 0.9 && !listens) return About(key, t, seed, main);
                var g = GlanceAt(key, main, t < line.until ? PointedAt(line, t, GLANCE) : null, 0.7);
                if (g.has) return g;
                var len = line.until - line.from;
                var since = t - line.from - len * (0.55 + 0.2 * Chance(seed, Js.Round(line.from * 10)));
                if (len > 3.2 && since > 0 && since < 0.6)
                {
                    var check = GlanceAt(key, main, Nearest(key, Want.NotOfficer, not: main));
                    return check.has ? check : stay;
                }
                return stay;
            }
            if (line != null)
            {
                // Talked about: up go the eyes, to the one who said it.
                if (PointedAt(line, t - late, 1.3) == key) return At(Get(line.key) ?? to ?? me, 1);
                // Somebody else is being talked about: a look to see how they take it.
                var them = GlanceAt(key, main, PointedAt(line, t - late - 0.25, 0.9));
                if (them.has && Chance(seed, Js.Round(line.from * 10) + 3) < 0.7) return them;
            }
            if (line == null) return About(key, t, seed, main);
            // Now and then, a look round at the others.
            var every = 3.6 + 1.6 * Chance(seed, 2);
            var n = Math.Floor(t / every + Chance(seed, 4));
            var at = (t / every + Chance(seed, 4) - n) * every;
            if (at < 0.7 && Chance(seed, n + 11) < 0.75)
            {
                Others(key, main);
                var pick = Pick(Chance(seed, n + 29));
                if (pick != null) return At(pick, 0.55);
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

        public void Note(SimEvent e)
        {
            var shot = false;
            double x = 0, z = 0;
            if (e.type == "shot" && e.from is IVec3OrXZ from) { x = from.x; z = from.z; shot = true; }
            else if (e.type == "hordeShot" && Get("c:" + e.id) is GazePerson who) { x = who.x; z = who.z; shot = true; }
            if (shot)
            {
                if (bang == null || e.t < bang.last || e.t > bang.last + BANG)
                    bang = new Bang { t = e.t, last = e.t, x = x, z = z, moved = e.t };
                else
                {
                    bang.last = e.t;
                    // Two people shooting at each other: heads go from one to the other, not at every shot.
                    if (e.t > bang.moved + 1) { bang.x = x; bang.z = z; bang.moved = e.t; }
                }
            }
            var key = SpeakerKey(e);
            if (key == null) return;
            if (e.type == "cutOff")
            {
                // The sim doesn't say which suspect was cut off; only one of them talks at a time.
                if (talk != null && (talk.key == key || (e.who as string == "driver" && talk.key[0] == 's')))
                    talk.until = Math.Min(talk.until, e.t);
            }
            else if (e.type == "speak" || e.type == "ask" || e.type == "cmd" || e.type == "yell")
            {
                // `t` is when it is really said; `wait` is how long it had waited by then.
                var start = e.t;
                var until = start + (e.dur ?? Math.Max(0.8, (e.type == "yell" ? 12 : e.text.Length) * 0.06));
                var text = e.type == "yell" ? e.words ?? "" : e.text;
                var next = new Talk { key = key, from = start, until = until, names = NamesIn(text) };
                if (talk != null && talk.key != key) { next.toKey = talk.key; next.toUntil = talk.until; }
                else if (talk != null) { next.toKey = talk.toKey; next.toUntil = talk.toUntil; }
                talk = next;
            }
        }

        /// Everybody there, once a picture, before anybody is asked where they look.
        public void See(Dictionary<string, GazePerson> all) => people = all;

        static Seen Give(Dictionary<string, Seen> kept, string key, Glance g)
        {
            if (!g.has) return null;
            if (!kept.TryGetValue(key, out var s)) kept[key] = s = new Seen();
            s.x = g.x;
            s.z = g.z;
            s.y = g.y;
            s.head = g.head;
            return s;
        }

        /// Where `key` looks at `t`. `gaze`: what the sim has them looking at (null: the officer; `Nothing`: nothing).
        /// `attends`: it is only who they are listening to, so they may glance away from it.
        public Seen Look(string key, double t, double seed, XZ gaze = null, bool attends = false)
        {
            Wound(t);
            return Give(looked, key, Hold(key, t, Choose(key, t, seed, gaze, attends)));
        }

        /// Whoever else is talking near `key`, for somebody busy watching something (a firefighter, the fire).
        public Seen Hears(string key, double t, double seed)
        {
            var me = Get(key);
            if (me == null || me.@out || talk == null || talk.key == key || t >= talk.until + 0.6) return null;
            return CanHear(me, talk, t - 0.14 - 0.2 * Chance(seed, 1)) ? Give(heardBy, key, At(people[talk.key], 1)) : null;
        }

        /// Somebody walking by: a look at whoever is talking or shouting, then back to where they are going.
        public Seen Passing(string key, double t, double seed)
        {
            var me = Get(key);
            Wound(t);
            if (me == null || me.@out) return null;
            var loud = bang != null && t > bang.t + 0.2 && t < bang.last + 4 ? bang : null;
            if (loud != null && Far(me, loud.x, loud.z) < HEARD) return Give(passed, key, Hold(key, t, Towards(me, loud.x, loud.z)));
            var line = talk != null && t >= talk.from + 0.3 && t < talk.until + 0.5 ? Get(talk.key) : null;
            if (line != null && line != me && Far(me, line) < 8) return Give(passed, key, Hold(key, t, At(line, 0.8)));
            var near = OfficerFor(key);
            if (near == null || Far(me, people[near]) > 5) return Give(passed, key, Hold(key, t, default));
            return Give(passed, key, Hold(key, t, (t / 2.6 + Chance(seed, 5)) % 1 < 0.6 ? At(people[near], 0.7) : default));
        }
    }
}
