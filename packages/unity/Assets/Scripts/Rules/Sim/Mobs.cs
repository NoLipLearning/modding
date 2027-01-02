// Written for the C# game: the old one has no crowds like these.
using System;
using System.Collections.Generic;

namespace PaidLeave.Sim
{
    // (Only what is an ICopy is written into a snapshot: Runtime/Json.cs.)

    /// <summary>A crowd somebody asks for, as plain data: from it every computer makes the same people.</summary>
    public sealed partial class MobPlan : ICopy
    {
        public object Copy() => MemberwiseClone();
        public string id;
        /// <summary>How many people, the middle of where they stand and how far from it (m).</summary>
        public double n;
        public XZ at;
        public double r;
        /// <summary>The way they face; left out: whatever there is to see.</summary>
        public double? yaw;
        /// <summary>What there is to see; left out: the officers.</summary>
        public XZ look;
        /// <summary>Only in this room (the level's), or with "" only outside. Left out: anywhere.</summary>
        public string room;
        /// <summary>"gawk" (onlookers), "protest" (they chant and press forward) or "held" (somebody else moves them).</summary>
        public string mood;
        /// <summary>Shown in captions.</summary>
        public string name;
        /// <summary>Where nobody may stand: a doorway, a way through. Doors are kept clear without asking.</summary>
        public List<MobClear> clear;
    }

    public sealed partial class MobClear : ICopy
    {
        public object Copy() => MemberwiseClone();
        public double x;
        public double z;
        public double r;
    }

    /// <summary>What makes a bystander one of a crowd.</summary>
    public sealed partial class Mob : ICopy
    {
        public object Copy() => MemberwiseClone();
        public string plan;
        public string mood;
        /// <summary>Somebody else decides what they do: the crowd only keeps people out of each other.</summary>
        public bool held;
        /// <summary>stand, film, chant; flinch, duck, flee, look (back at it, from a distance), home.</summary>
        public string act;
        /// <summary>Something has happened and they notice at `at`; they do `then` until `until`.</summary>
        public string then;
        public double at;
        public double until;
        public double speed;
        /// <summary>Where they belong, and what they run from or look at.</summary>
        public XZ home;
        public XZ from;
        public XZ look;
        /// <summary>How easily they scare (0 to 1), and their own beat.</summary>
        public double nerve;
        public double beat;
        /// <summary>Running round something: turned by this much (radians), and for how long they have been stuck (s).</summary>
        public double bend;
        /// <summary>Where they were at the end of the last tick, and where they began to count whether they get anywhere.</summary>
        public double lastX, lastZ, markX, markZ;
        /// <summary>Somebody is falling against them: when it reaches them (0: nobody), which way and how hard.</summary>
        public double topple, toppleX, toppleZ, toppleV;
        /// On the way out from among the fallen, until then: no other fright turns them round.
        public double outBy;
        public double stuck;
        /// <summary>Ways tried since they last got anywhere.</summary>
        public double tried;
        /// <summary>Ticks between two people on the ground with no way out.</summary>
        public double wedged;
        /// <summary>What they run from was a shot: they don't come back to where they stood. And the middle of where they stand since (m: `NOOK` round it).</summary>
        public bool shot;
        public XZ nook;
        /// <summary>No second stumble before this.</summary>
        public double sure;
    }

    public sealed partial class MobState : ICopy
    {
        public object Copy() => MemberwiseClone();
        /// <summary>The crowd's own row of dice, and how many of `world.events` it has seen.</summary>
        public double rng;
        public double seen;
        /// <summary>Who tripped over whom so far.</summary>
        public double trips;
    }

    public sealed partial class WorldOpts
    {
        /// <summary>Crowds at this call (Mobs.cs). None: the call as it always was.</summary>
        public List<MobPlan> mobs;
    }

    public sealed partial class Civilian
    {
        /// <summary>One of a crowd (Mobs.cs).</summary>
        public Mob mob;
    }

    public sealed partial class World
    {
        public MobState mobs;
    }

    public sealed partial class Rest2
    {
        public MobState mobs;
    }

    /// <summary>
    /// Big crowds. Everybody in one is a bystander like any other, so a round, a taser, spray, a car and the camera treat
    /// them the same. What is different is the brain: one look at what happened for the whole crowd, and for each person
    /// only what is near them, so that a hundred cost little. Dice come from the crowd's own row, never from `world.rng`.
    /// </summary>
    public static class Mobs
    {
        /// <summary>The most people in all crowds of a call together.</summary>
        public const int MOST = 100;
        /// <summary>The most of them a stumble may have on the ground at once. Whoever is hit still falls.</summary>
        public const int MOST_TRIPPED = 12;

        const string ID = "mob:";
        const double SEED_MIX = 0x3b0b5;
        /// <summary>How much room somebody takes up, and how near a runner has to come to bump into them: with their hands, before their bodies meet (m).</summary>
        const double ROOM = 0.7, BUMP = 0.98, CATCH = 0.62;
        /// <summary>Nobody gets nearer to anybody than this, whatever they want: standing, and when one of the two runs, with arms and legs going (m).</summary>
        const double BODY = 0.5, RUNNING = 0.62;
        /// <summary>A runner's knees and hands go this much further ahead of them (m).</summary>
        const double REACH = 0.3;
        /// <summary>Beside somebody on their knees (m).</summary>
        const double LOW = 0.76;
        /// <summary>And in front of somebody getting up, where their head is, this much further (m).</summary>
        const double HEAD = 0.4;
        /// <summary>And nobody's feet come nearer than this to somebody who lies there, measured from the middle of them (m).</summary>
        const double LIE = 0.6, KNEES = 0.75, NEXT_TO = 0.8;
        /// <summary>Standing in a crowd they are this far apart (m).</summary>
        const double APART = 0.8;
        const double R = 0.28;
        /// <summary>Nobody stands nearer than this to a door, to the officers' start or to what the call is about (m).</summary>
        const double DOOR = 1.9, START = 2.2;

        public static List<MobPlan> Of(IWorldOpts opts) => (opts as WorldOpts)?.mobs;
        public static bool Is(string id) => id.StartsWith(ID, StringComparison.Ordinal);

        /// <summary>Everybody in every crowd: the same call with them added to its bystanders.</summary>
        public static IIncident Incident(IIncident incident, List<MobPlan> plans)
        {
            if (plans == null || plans.Count == 0) return incident;
            var all = (incident.civilians ?? new List<CivilianDef>()).FindAll(c => !Is(c.id));
            var some = all.Count > 0 ? all[0] : null;
            var n = 0;
            foreach (var p in plans)
                for (var k = 0; k < p.n && n < MOST; k++, n++)
                    all.Add(new CivilianDef {
                        id = ID + n,
                        name = p.name ?? (p.mood == "gawk" ? "Onlooker" : "Protester"),
                        start = some?.start ?? "playerStart",
                        exit = some?.exit ?? "playerStart",
                        odds = new Table<double?> { ["calm"] = 1 },
                        asHappened = "calm",
                    });
            var copy = (IIncident)incident.Copy();
            copy.civilians = all;
            return copy;
        }

        /// <summary>The same call with the crowd that is in a recording of it.</summary>
        public static IIncident Filmed(IIncident incident, List<(string id, string name)> there)
        {
            var some = there.FindAll(c => Is(c.id));
            if (some.Count == 0) return incident;
            var of = (incident.civilians ?? new List<CivilianDef>()).FindAll(c => !Is(c.id));
            var copy = (IIncident)incident.Copy();
            copy.civilians = new List<CivilianDef>(of);
            foreach (var (id, name) in some)
                copy.civilians.Add(new CivilianDef { id = id, name = name, start = "playerStart", exit = "playerStart", odds = new Table<double?> { ["calm"] = 1 }, asHappened = "calm" });
            return copy;
        }

        /// <summary>Puts them in place as the call is made. Whoever finds no room is not there.</summary>
        public static void Begin(World world)
        {
            var plans = Of(world.opts);
            if (plans == null || plans.Count == 0) return;
            var rng = RngRules.CreateRng(Js.Ushr(Js.Xor32(world.seed, SEED_MIX), 0));
            var taken = new List<XZ>();
            foreach (var c in world.civilians) taken.Add(c.pos);
            var n = 0;
            foreach (var p in plans)
                for (var k = 0; k < p.n && n < MOST; k++, n++)
                {
                    var at = Spot(world, p, rng, taken);
                    if (at == null) continue;
                    taken.Add(at);
                    world.civilians.Add(Person(world, p, ID + n, at, rng));
                }
            world.mobs = new MobState { rng = rng.State(), seen = world.events.Count };
        }

        /// <summary>Thick in the middle and thin at the edge, as crowds are.</summary>
        static Vec3 Spot(World world, MobPlan p, Rng rng, List<XZ> taken)
        {
            for (var go = 0; go < 60; go++)
            {
                var a = rng.Range(0, Math.PI * 2);
                var r = p.r * V8.Pow(rng.Next(), 0.6);
                var at = new Vec3 { x = p.at.x + V8.Sin(a) * r, y = 0, z = p.at.z + V8.Cos(a) * r };
                if (!Nav.Walkable(world.level, at, at) || Blocked(world, p, at) || Gather.Tight(world.level, at)) continue;
                if (taken.Exists(t => Near(t, at, APART))) continue;
                at.y = SharedTerrain.HeightAt(world.level, at.x, at.z);
                return at;
            }
            return null;
        }

        static bool Near(XZ a, XZ b, double r)
        {
            double x = a.x - b.x, z = a.z - b.z;
            return x * x + z * z < r * r;
        }

        static bool Blocked(World world, MobPlan p, XZ at)
        {
            if (p?.room != null && (SharedInterior.RoomAt(world.level, at.x, at.z) ?? "") != p.room) return true;
            if (Gather.InWater(world.level, at)) return true;
            if (p?.room == "" && Gather.OnRoad(world.level, at)) return true;
            if (p?.clear != null) foreach (var c in p.clear) if (V8.Hypot(at.x - c.x, at.z - c.z) < c.r) return true;
            foreach (var o in world.officers) if (Near(o.pos, at, START)) return true;
            if (Near(world.driver.pos, at, START)) return true;
            foreach (var c in world.cars) if (Near(c.pos, at, 3)) return true;
            return AtDoor(world, at);
        }

        static bool AtDoor(World world, XZ at)
        {
            if (world.level.doors == null) return false;
            foreach (var d in world.level.doors) if (Near(d.hinge, at, DOOR)) return true;
            return false;
        }

        static Civilian Person(World world, MobPlan p, string id, Vec3 at, Rng rng)
        {
            var pose = SkeletonRules.POSES["idle"];
            var look = p.look != null ? new XZ { x = p.look.x, z = p.look.z } : new XZ { x = world.officer.pos.x, z = world.officer.pos.z };
            var films = p.mood == "gawk" && rng.Next() < 0.35;
            return new Civilian {
                id = id,
                name = p.name ?? (p.mood == "gawk" ? "Onlooker" : "Protester"),
                behavior = films ? "film" : "calm",
                state = "idle",
                pos = at,
                yaw = p.yaw ?? V8.Atan2(look.x - at.x, look.z - at.z),
                hp = 100,
                pose = pose.Slice(),
                blend = pose.Slice(),
                path = new List<Vec3>(),
                told = new Table<double?>(),
                phoneOut = films,
                mob = new Mob {
                    plan = p.id,
                    mood = p.mood,
                    held = p.mood == "held",
                    act = films ? "film" : p.mood == "protest" ? "chant" : "stand",
                    home = new XZ { x = at.x, z = at.z },
                    look = look,
                    nerve = rng.Next(),
                    beat = rng.Range(0, Math.PI * 2),
                    until = rng.Range(1, 6),
                },
            };
        }

        static bool Up(Civilian c) => c.state != "down" && c.state != "gone";

        /// <summary>Everybody near this spot gets a fright: the nearest first, and it runs through the crowd from there.</summary>
        public static void Scare(World world, double x, double z, double r, string kind = "shot")
        {
            if (world.mobs == null) return;
            var rng = RngRules.CreateRng(world.mobs.rng);
            Hear(world, rng, x, z, r, kind);
            world.mobs.rng = rng.State();
        }

        static void Hear(World world, Rng rng, double x, double z, double r, string kind)
        {
            foreach (var c in world.civilians)
            {
                var m = c.mob;
                if (m == null || m.held || !Up(c) || world.t < m.outBy) continue;
                var d = Math.Sqrt((c.pos.x - x) * (c.pos.x - x) + (c.pos.z - z) * (c.pos.z - z));
                if (d > r) continue;
                // A shot sends nearly everybody off. Anything less, only those right beside it; the others jump, and then look.
                var close = 1 - d / r;
                var scared = kind == "shot" ? 0.45 + close * 0.6 : close * 0.9 - 0.15;
                var roll = rng.Next() * 0.7 + (1 - m.nerve) * 0.3;
                if (m.act == "flee" && roll >= scared) continue;
                m.then = roll < scared ? (kind == "shot" && rng.Next() < 0.18 ? "duck" : "flee") : "flinch";
                m.at = world.t + d / 16 + rng.Range(0.05, 0.4);
                m.from = new XZ { x = x, z = z };
                m.shot = kind == "shot" || m.shot && m.act == "flee";
                m.speed = rng.Range(2.9, 4.4);
                m.bend = 0;
                m.stuck = 0;
            }
        }

        /// <summary>What has happened since the last tick, once for everybody.</summary>
        static void Listen(World world, Rng rng)
        {
            var s = world.mobs;
            for (var i = (int)s.seen; i < world.events.Count; i++)
            {
                var e = world.events[i];
                if (e.type == "shot" && e.from is XZ gun) Hear(world, rng, gun.x, gun.z, 30, "shot");
                else if (e.type == "taser" && e.a is XZ a) Hear(world, rng, a.x, a.z, 9, "taser");
                else if (e.type == "carHit" && e.at is XZ hit) Hear(world, rng, hit.x, hit.z, 12, "car");
                else if (e.type == "civilianHit" && Js.Same(e.weapon, "spray") && world.civilians.Find(q => q.id == e.id) is { } hurt)
                    Hear(world, rng, hurt.pos.x, hurt.pos.z, 4, "spray");
            }
            s.seen = world.events.Count;
        }

        // Who is where, by square metre. Filled anew every tick, so it holds nothing from one call to the next.
        sealed class Floor
        {
            const int SIZE = 512;
            readonly int[] head = new int[SIZE];
            int[] next = new int[128];
            public readonly List<Civilian> all = new List<Civilian>();
            /// Whoever lies there, from head to feet: two lines each, by way of the hips.
            public readonly List<(double ax, double az, double bx, double bz)> lying = new List<(double, double, double, double)>();
            /// Where those who are still falling come down.
            public readonly List<(double ax, double az, double bx, double bz)> landing = new List<(double, double, double, double)>();
            static int Key(int x, int z) => (x * 73856093 ^ z * 19349663) & (SIZE - 1);
            public void Fill(World world)
            {
                all.Clear();
                lying.Clear();
                landing.Clear();
                Array.Fill(head, -1);
                if (world.driver.ragdoll != null) Lies(world.driver.ragdoll);
                foreach (var d in world.extras) if (d.ragdoll != null) Lies(d.ragdoll);
                foreach (var c in world.civilians)
                {
                    if (c.state == "gone" || c.pos.y < -1) continue;
                    var i = all.Count;
                    all.Add(c);
                    if (i == next.Length) Array.Resize(ref next, i * 2);
                    var k = Key((int)Math.Floor(c.pos.x), (int)Math.Floor(c.pos.z));
                    (next[i], head[k]) = (head[k], i);
                    if (c.state == "down" && world.bodies?[c.id]?.rd is { } rd) Lies(rd);
                }
            }
            public void Lies(Ragdoll rd)
            {
                var p = rd.pos;
                int head = (int)RagdollBody.P.head * 3, hips = (int)RagdollBody.P.pelvis * 3, l = (int)RagdollBody.P.footL * 3, r = (int)RagdollBody.P.footR * 3;
                lying.Add((p[head], p[head + 2], p[hips], p[hips + 2]));
                lying.Add((p[hips], p[hips + 2], (p[l] + p[r]) / 2, (p[l + 2] + p[r + 2]) / 2));
                if (rd.sleeping) return;
                var on = 0.4 / (Types.DT / RagdollBody.SUBSTEPS);
                double x = (p[hips] - rd.prev[hips]) * on, z = (p[hips + 2] - rd.prev[hips + 2]) * on;
                if (x * x + z * z > 0.04) landing.Add((p[head] + x, p[head + 2] + z, (p[l] + p[r]) / 2 + x, (p[l + 2] + p[r + 2]) / 2 + z));
            }
            /// How far from here to the nearest of them, and the way out. 9 when nobody is near.
            public double Lying(double px, double pz, out double ox, out double oz) => Least(lying, px, pz, out ox, out oz);
            /// Nobody lies there, comes down there or is on their knees there.
            public bool Free(double x, double z)
            {
                foreach (var c in all)
                    if (Kneels(c))
                        if ((c.pos.x - x) * (c.pos.x - x) + (c.pos.z - z) * (c.pos.z - z) < 0.49) return false;
                return Clear(x, z);
            }
            bool Clear(double x, double z) => Least(lying, x, z, out _, out _) > 0.55 && Least(landing, x, z, out _, out _) > 0.55;
            /// How far from here to one of those lines.
            public double To(int i, double px, double pz)
            {
                var (ax, az, bx, bz) = lying[i];
                double dx = bx - ax, dz = bz - az, k = Math.Max(0, Math.Min(1, ((px - ax) * dx + (pz - az) * dz) / Math.Max(1e-6, dx * dx + dz * dz)));
                return Math.Sqrt((px - ax - dx * k) * (px - ax - dx * k) + (pz - az - dz * k) * (pz - az - dz * k));
            }
            static double Least(List<(double ax, double az, double bx, double bz)> lying, double px, double pz, out double ox, out double oz)
            {
                var least = 9.0;
                (ox, oz) = (0, 0);
                foreach (var (ax, az, bx, bz) in lying)
                {
                    if (ax - px > 3 || px - ax > 3 || az - pz > 3 || pz - az > 3) continue;
                    double dx = bx - ax, dz = bz - az, k = Math.Max(0, Math.Min(1, ((px - ax) * dx + (pz - az) * dz) / Math.Max(1e-6, dx * dx + dz * dz)));
                    double x = px - ax - dx * k, z = pz - az - dz * k, d = Math.Sqrt(x * x + z * z);
                    if (d < least) (least, ox, oz) = (d, x, z);
                }
                return least;
            }
            /// Everybody within a metre, by their number in `all`. Two squares may share a drawer, so the caller measures.
            public void Beside(XZ p, List<int> to)
            {
                to.Clear();
                int x = (int)Math.Floor(p.x), z = (int)Math.Floor(p.z);
                for (var i = x - 1; i <= x + 1; i++)
                    for (var j = z - 1; j <= z + 1; j++)
                        for (var n = head[Key(i, j)]; n >= 0; n = next[n])
                            if (Near(all[n].pos, p, 1) && !to.Contains(n)) to.Add(n);
            }
        }
        [ThreadStatic] static Floor floor;
        [ThreadStatic] static List<int> beside;
        [ThreadStatic] static List<(Civilian c, double yaw, double speed, double want, bool reeling)> shown;

        /// <summary>One tick for every crowd, after the other bystanders have had theirs.</summary>
        public static void Update(World world)
        {
            var s = world.mobs;
            if (s == null) return;
            var rng = RngRules.CreateRng(s.rng);
            Listen(world, rng);
            floor ??= new Floor();
            beside ??= new List<int>();
            shown ??= new List<(Civilian, double, double, double, bool)>();
            floor.Fill(world);
            var down = 0;
            Civilian fallen = null;
            foreach (var c in floor.all)
                if (c.state == "down")
                {
                    down++;
                    if (c.hp > 0) fallen = c;
                }
            var solids = StopCar.GeometryNow(world).solids;
            foreach (var c in world.civilians)
            {
                var m = c.mob;
                if (m == null)
                {
                    // The call's own bystanders go their own way (Crowd.cs), but where there is a crowd they don't walk through the fallen either.
                    if (Stands(world, c) && OffLying(world, c)) Settle(world, c, solids);
                    continue;
                }
                if (c.state == "gone") continue;
                if (!m.held) c.t += Types.DT;
                if (Ems.OnGurney(world, c.id))
                {
                    c.stride = null;
                    continue;
                }
                if (c.state == "down")
                {
                    if (!m.held) Show(c, SkeletonRules.POSES["down"], c.yaw, 0, 9);
                    Turns(world, c);
                    continue;
                }
                double x = c.pos.x, z = c.pos.z;
                var reeling = CarHit.Reeling(world, c.id);
                var own = !m.held && !reeling;
                if (own) Think(world, c, rng, fallen);
                var (vx, vz) = own ? Want(world, c) : (0, 0);
                // Nobody runs into a heap of them: round all of it, before they are in it.
                if (own && m.act == "flee" && world.t >= m.outBy && Heap(c, vx, vz) && Out(world, c, solids)) (vx, vz) = Want(world, c);
                // The ones who scare easily run blind into whoever stands there. Everybody sees who lies there, just not always in time.
                if (own && m.act == "flee") Round(c, m.nerve < 0.45, ref vx, ref vz);
                var want = Math.Sqrt(vx * vx + vz * vz);
                Press(world, c, rng, ref vx, ref vz, ref down);
                // Somebody next to them took them along.
                if (c.state == "down") continue;
                if (own && m.act == "flee") Behind(world, c, ref vx, ref vz);
                if (vx != 0 || vz != 0)
                {
                    c.pos.x += vx * Types.DT;
                    c.pos.z += vz * Types.DT;
                    Gather.RoundThings(world.level, c.pos);
                    Settle(world, c, solids);
                }
                if (OffLying(world, c))
                {
                    Settle(world, c, solids);
                    // Out of the one and into the next, or the wall: no way through here. They crouch until somebody has got up.
                    if (own && Runs(c) && world.rising?[c.id] == null && floor.Lying(c.pos.x, c.pos.z, out _, out _) < LIE - 0.08 && ++m.wedged > 4)
                    {
                        m.wedged = 0;
                        if (!Out(world, c, solids)) Act(c, "duck", world.t + 0.8 + m.nerve);
                    }
                }
                else m.wedged = 0;
                if (m.held) continue;
                double gx = (c.pos.x - x) / Types.DT, gz = (c.pos.z - z) / Types.DT;
                var push = reeling && world.going != null ? world.going[c.id] : null;
                var speed = push != null ? Math.Sqrt(push.vx * push.vx + push.vz * push.vz) : Math.Sqrt(gx * gx + gz * gz);
                var moves = own && speed > 0.7 && (m.act == "flee" || m.act == "home");
                var to = m.act == "flee" || m.act == "home" ? null : m.act == "flinch" || m.act == "duck" ? m.from : m.look;
                var yaw = moves ? V8.Atan2(gx, gz) : to != null && !reeling ? V8.Atan2(to.x - c.pos.x, to.z - c.pos.z) : c.yaw;
                shown.Add((c, yaw, speed, own ? want : 0, reeling));
            }
            Part(world, solids);
            Untangle(world, solids);
            // The legs go as fast as they got anywhere in the end, after everybody has been kept out of everybody.
            foreach (var (c, yaw, speed, want, reeling) in shown)
            {
                if (c.state == "down" || c.state == "gone") continue;
                // From where the last tick left them: others may have put them back since.
                var m = c.mob;
                var got = Math.Sqrt((c.pos.x - m.lastX) * (c.pos.x - m.lastX) + (c.pos.z - m.lastZ) * (c.pos.z - m.lastZ)) / Types.DT;
                (m.lastX, m.lastZ) = (c.pos.x, c.pos.z);
                // Still getting up they aren't stuck, and their legs don't run.
                var rises = world.rising?[c.id] != null;
                // Nobody crouches among those who lie there while there is a way out.
                if (m.act == "duck" && !rises && !reeling && c.state == "idle" && floor.Lying(c.pos.x, c.pos.z, out _, out _) < NEXT_TO && world.t >= m.outBy) Out(world, c, solids);
                Stuck(world, c, rises ? 0 : want, solids);
                Show(c, Pose(world, c, reeling), yaw, rises ? 0 : Math.Min(speed, got), c.mob.act == "flinch" || c.mob.act == "duck" ? 14 : 7);
            }
            shown.Clear();
            s.rng = rng.State();
        }

        /// <summary>After everybody has moved: whoever is still inside somebody else goes half the way out, and so does the other.</summary>
        static void Part(World world, List<IAabb> solids)
        {
            for (var round = 0; round < 3; round++)
            {
                var any = false;
                for (var i = 0; i < floor.all.Count; i++)
                {
                    var c = floor.all[i];
                    if (!Stands(world, c)) continue;
                    floor.Beside(c.pos, beside);
                    foreach (var n in beside)
                    {
                        var o = floor.all[n];
                        // Each pair once; those who aren't of the crowd stay where they are.
                        if (n == i || c.mob == null || o.mob != null && n < i || !Stands(world, o)) continue;
                        double x = c.pos.x - o.pos.x, z = c.pos.z - o.pos.z, d = Math.Sqrt(x * x + z * z);
                        if (d < 0.01) (x, z, d) = (V8.Sin(c.mob.beat) * 0.01, V8.Cos(c.mob.beat) * 0.01, 0.01);
                        var (room, mine) = Room(world, c, o, x, z, d);
                        if (d >= room - 1e-4) continue;
                        // Twenty centimetres a tick at most.
                        var k = Math.Min(Runs(c) || Runs(o) || d < BODY ? 0.2 : 0.03, room - d) / d;
                        if (o.mob == null) mine = 1;
                        // On all fours they shuffle aside; the others step back for them.
                        bool low = world.rising?[c.id] != null, other = world.rising?[o.id] != null;
                        if (low || other) k = Math.Min(k, 0.05 / d);
                        if (low && other && round > 0) continue;
                        Aside(world, c, x * k * mine, z * k * mine, solids);
                        if (o.mob != null) Aside(world, o, -x * k * (1 - mine), -z * k * (1 - mine), solids);
                        any = true;
                    }
                }
                if (!any) return;
                // Out of each other's way, but not onto somebody who lies there.
                if (floor.lying.Count > 0) foreach (var c in floor.all) if (c.mob != null && world.rising?[c.id] == null && Stands(world, c) && OffLying(world, c)) Settle(world, c, solids);
            }
        }
        /// <summary>One after the other: nobody starts getting up where their head would meet that of somebody who is doing so already.</summary>
        static void Turns(World world, Civilian c)
        {
            // They make up their mind twice: as they are first drawn moving (Ragdolls.EARLY), and as they push themselves up.
            const double EARLY = 1.3, FRONT = 0.75, CLOSE = 0.7;
            if (!(world.bodies?[c.id] is { upAt: { } at } mine) || mine.rd == null || world.t >= at) return;
            var last = world.t >= at - Types.DT * 1.5;
            if (!last && (world.t < at - EARLY - Types.DT * 1.5 || world.t >= at - EARLY)) return;
            static (double x, double z, double tx, double tz) On(Ragdoll rd)
            {
                int hips = (int)RagdollBody.P.pelvis * 3;
                var way = Bodies.HeadWay(rd);
                return (rd.pos[hips], rd.pos[hips + 2], V8.Sin(way) * FRONT, V8.Cos(way) * FRONT);
            }
            var (x, z, tx, tz) = On(mine.rd);
            foreach (var o in world.civilians)
            {
                if (o == c || !Near(o.pos, c.pos, 3)) continue;
                double ox, oz, ux, uz;
                if (world.rising?[o.id] != null) (ox, oz, ux, uz) = (o.pos.x, o.pos.z, V8.Sin(o.yaw) * FRONT, V8.Cos(o.yaw) * FRONT);
                else if (o.state == "down" && world.bodies[o.id] is { upAt: { } up } b && b.rd != null && world.t >= up - (last ? 0 : EARLY)) (ox, oz, ux, uz) = On(b.rd);
                else continue;
                for (var i = 0; i <= 3; i++)
                    for (var j = 0; j <= 3; j++)
                    {
                        double dx = x + tx * i / 3 - ox - ux * j / 3, dz = z + tz * i / 3 - oz - uz * j / 3;
                        if (dx * dx + dz * dz > CLOSE * CLOSE) continue;
                        mine.upAt = at + 0.4;
                        return;
                    }
            }
        }
        /// <summary>Two of them landing in the same place roll off each other, as long as they haven't come to rest.</summary>
        static void Untangle(World world, List<IAabb> solids)
        {
            const double WIDE = 0.5, ROLL = 0.04;
            static (double x, double z) On(double[] p, int k)
            {
                // Five spots from head to feet.
                int head = (int)RagdollBody.P.head * 3, hips = (int)RagdollBody.P.pelvis * 3, l = (int)RagdollBody.P.footL * 3, r = (int)RagdollBody.P.footR * 3;
                double fx = (p[l] + p[r]) / 2, fz = (p[l + 2] + p[r + 2]) / 2;
                return k == 0 ? (p[head], p[head + 2]) : k == 1 ? ((p[head] + p[hips]) / 2, (p[head + 2] + p[hips + 2]) / 2) : k == 2 ? (p[hips], p[hips + 2]) : k == 3 ? ((p[hips] + fx) / 2, (p[hips + 2] + fz) / 2) : (fx, fz);
            }
            void Shift(Ragdoll rd, double x, double z)
            {
                int hips = (int)RagdollBody.P.pelvis * 3, head = (int)RagdollBody.P.head * 3;
                foreach (var k in new ReadOnlySpan<int>(new[] { hips, head, (int)RagdollBody.P.footL * 3, (int)RagdollBody.P.footR * 3 }))
                {
                    var at = new Vec3 { x = rd.pos[k] + x, y = 0, z = rd.pos[k + 2] + z };
                    var (ax, az) = (at.x, at.z);
                    Player.Collide(at, 0.35, solids, world.level.bounds);
                    if (at.x != ax || at.z != az) return;
                }
                foreach (var a in new[] { rd.pos, rd.prev, rd.lastTick })
                    for (var i = 0; a != null && i < a.Length; i += 3) (a[i], a[i + 2]) = (a[i] + x, a[i + 2] + z);
            }
            for (var i = 0; i < floor.all.Count; i++)
            {
                var c = floor.all[i];
                if (c.mob?.held == true || c.state != "down" || !(world.bodies?[c.id]?.rd is { } a)) continue;
                for (var j = i + 1; j < floor.all.Count; j++)
                {
                    var o = floor.all[j];
                    if (o.mob?.held == true || o.state != "down" || !Near(o.pos, c.pos, 2.6) || !(world.bodies[o.id]?.rd is { } b) || a.sleeping && b.sleeping) continue;
                    double least = WIDE, x = 0, z = 0;
                    for (var k = 0; k < 5; k++)
                        for (var n = 0; n < 5; n++)
                        {
                            var (p, q) = (On(a.pos, k), On(b.pos, n));
                            double dx = p.x - q.x, dz = p.z - q.z, d = Math.Sqrt(dx * dx + dz * dz);
                            if (d < least) (least, x, z) = (d, dx, dz);
                        }
                    if (least >= WIDE) continue;
                    // Across each other: apart by their hips.
                    if (least < 0.1) (x, z) = (On(a.pos, 2).x - On(b.pos, 2).x, On(a.pos, 2).z - On(b.pos, 2).z);
                    var l = Math.Sqrt(x * x + z * z);
                    if (l < 0.01) (x, z, l) = (V8.Sin(c.mob?.beat ?? 0), V8.Cos(c.mob?.beat ?? 0), 1);
                    var by = Math.Min(ROLL, WIDE - least) / l;
                    if (!a.sleeping) Shift(a, x * by * (b.sleeping ? 1 : 0.5), z * by * (b.sleeping ? 1 : 0.5));
                    if (!b.sleeping) Shift(b, -x * by * (a.sleeping ? 1 : 0.5), -z * by * (a.sleeping ? 1 : 0.5));
                }
            }
        }

        /// <summary>Nobody walks through somebody on the ground: out to the side of them, as fast as they came.</summary>
        static bool OffLying(World world, Civilian c)
        {
            if (floor.lying.Count == 0) return false;
            var d = floor.Lying(c.pos.x, c.pos.z, out var x, out var z);
            // On their knees they take up more room, and shuffle back from a head that lands in their lap.
            var knees = Kneels(c);
            var room = knees ? KNEES : LIE;
            if (d >= room) return false;
            if (d < 0.01) (x, z, d) = (V8.Sin(c.mob?.beat ?? 0), V8.Cos(c.mob?.beat ?? 0), 1);
            // On hands and knees, still getting up: they shuffle aside, and get up there.
            var up = world.rising?[c.id];
            var k = Math.Min(up != null || knees && d > LIE ? 0.025 : 0.16, room - d) / d;
            c.pos.x += x * k;
            c.pos.z += z * k;
            if (up != null) (up.x, up.z) = (up.x + x * k, up.z + z * k);
            return true;
        }
        static bool Stands(World world, Civilian c) => Up(c) && !Ems.OnGurney(world, c.id);
        /// <summary>On their knees: one of the crowd, or one of the call's own people.</summary>
        static bool Kneels(Civilian c) => c.state is "kneel" or "cower" || c.mob?.act == "duck" && c.state != "down";
        static bool Runs(Civilian c) => c.mob?.act == "flee";
        /// <summary>How far these two have to be from each other, and how much of it is up to the first. (x, z) goes from the second to the first, `d` long.</summary>
        static (double room, double mine) Room(World world, Civilian c, Civilian o, double x, double z, double d)
        {
            static double Ahead(Civilian c, double x, double z) => Runs(c) ? Math.Max(0, x * V8.Sin(c.yaw) + z * V8.Cos(c.yaw)) : 0;
            bool low = Kneels(c), other = Kneels(o), rises = world.rising?[c.id] != null, also = world.rising?[o.id] != null;
            if (rises || also)
            {
                // Somebody getting up has their head well in front of them. The others make room.
                double Head(Civilian p, double tx, double tz) => Math.Max(0, tx * V8.Sin(p.yaw) + tz * V8.Cos(p.yaw)) * HEAD;
                return (LOW + (rises ? Head(c, -x / d, -z / d) : 0) + (also ? Head(o, x / d, z / d) : 0), rises == also ? 0.5 : rises ? 0 : 1);
            }
            // Hands on their head, elbows out; and whoever is on their feet steps aside.
            var wide = low || other ? LOW : 0;
            var half = low == other ? 0.5 : low ? 0 : 1;
            if (!Runs(c) && !Runs(o)) return (Math.Max(BODY, wide), half);
            double a = Ahead(c, -x / d, -z / d), b = Ahead(o, x / d, z / d);
            // Whoever has the other in front of them keeps back.
            return (Math.Max(wide, RUNNING + REACH * Math.Max(a, b)), low != other ? half : Math.Max(0, Math.Min(1, 0.5 + (a - b) * 0.8)));
        }
        static void Aside(World world, Civilian c, double x, double z, List<IAabb> solids)
        {
            double ax = c.pos.x, az = c.pos.z;
            (c.pos.x, c.pos.z) = (ax + x, az + z);
            Settle(world, c, solids);
            // Whoever is getting up is held on their spot: that goes along.
            if (world.rising?[c.id] is { } up) (up.x, up.z) = (up.x + c.pos.x - ax, up.z + c.pos.z - az);
        }
        static void Settle(World world, Civilian c, List<IAabb> solids)
        {
            Player.Collide(c.pos, R, solids, world.level.bounds);
            Doors.CollideDoors(world, c.pos, R);
            VehicleRules.CollideCars(world, c.pos, R);
            c.pos.y = SharedTerrain.HeightAt(world.level, c.pos.x, c.pos.z);
        }

        static void Act(Civilian c, string act, double until)
        {
            var m = c.mob;
            m.act = act;
            m.until = until;
            c.phoneOut = act == "film" || act == "look" && c.behavior == "film";
            c.scared = act == "flee" || act == "duck";
        }

        static void Think(World world, Civilian c, Rng rng, Civilian fallen)
        {
            var m = c.mob;
            var t = world.t;
            if (c.state == "handsUp" || c.state == "kneel")
            {
                // Nobody has looked at them for a while: that was that.
                if (c.t < 20) return;
                (c.state, c.t) = ("idle", 0);
            }
            if (m.then != null && t >= m.at)
            {
                var then = m.then;
                m.then = null;
                Act(c, then, t + (then == "flee" ? rng.Range(2.2, 4.2) : then == "duck" ? rng.Range(1.2, 2.4) : rng.Range(0.45, 0.9)));
                return;
            }
            if (t < m.until) return;
            switch (m.act)
            {
                case "duck":
                    Act(c, "flee", t + rng.Range(2, 4));
                    return;
                case "flee":
                    // Far enough: turn round, and is that thing still recording?
                    m.look = m.from;
                    Act(c, "look", t + rng.Range(3, 8));
                    return;
                case "look":
                    if (m.shot && m.mood == "gawk") Elsewhere(world, c, rng);
                    m.shot = false;
                    Act(c, "home", t + 12);
                    return;
                case "home":
                    // Could not get there, and not in the road or before a door: another try.
                    if (m.nook != null && Blocked(world, Of(world.opts)?.Find(p => p.id == m.plan), c.pos))
                    {
                        Elsewhere(world, c, rng);
                        Act(c, "home", t + 6);
                        return;
                    }
                    // Could not get back: this will do.
                    m.home = new XZ { x = c.pos.x, z = c.pos.z };
                    break;
            }
            // What is there to see? Somebody on the ground beats everything.
            XZ see = world.officer.pos;
            if (fallen != null && fallen != c && Near(fallen.pos, c.pos, 14)) see = fallen.pos;
            else if (world.opts.patrol != true && Near(world.driver.pos, c.pos, 25) && rng.Next() < 0.5) see = world.driver.pos;
            m.look = new XZ { x = see.x, z = see.z };
            if (m.mood == "gawk" && Idles(world, c, rng, fallen != null)) return;
            var films = c.behavior == "film" || fallen != null && rng.Next() < 0.25;
            Act(c, films ? "film" : m.mood == "protest" && rng.Next() < 0.7 ? "chant" : "stand", t + rng.Range(2, 6));
        }

        const double NOOK = 2.2;
        /// <summary>
        /// After a shot nobody stands where they stood. Two in five stay about where they ran to; the others come part of the way back, a few steps
        /// further off than before, and best of all to where a car or the corner of a house is between them and it.
        /// </summary>
        static void Elsewhere(World world, Civilian c, Rng rng)
        {
            var m = c.mob;
            var plan = Of(world.opts)?.Find(p => p.id == m.plan);
            double bx = c.pos.x - m.from.x, bz = c.pos.z - m.from.z, here = Math.Sqrt(bx * bx + bz * bz);
            var was = V8.Hypot(m.home.x - m.from.x, m.home.z - m.from.z);
            var stays = rng.Next() < 0.4;
            var geo = SharedInterior.LevelGeometry(world.level);
            XZ best = null;
            var score = -1e9;
            for (var k = 0; k < 18; k++)
            {
                double x, z;
                if (stays || here < was + 2)
                {
                    // Round about here. The first try is right here.
                    double a = rng.Range(0, Math.PI * 2), r = k == 0 ? 0 : rng.Range(0.5, 4 + k * 0.4);
                    (x, z) = (c.pos.x + V8.Sin(a) * r, c.pos.z + V8.Cos(a) * r);
                }
                else
                {
                    double a = V8.Atan2(bx, bz) + rng.Range(-0.6, 0.6), r = rng.Range(was + 2, Math.Max(was + 4, here));
                    (x, z) = (m.from.x + V8.Sin(a) * r, m.from.z + V8.Cos(a) * r);
                }
                var at = new Vec3 { x = x, y = 0, z = z };
                if (!Nav.Walkable(world.level, c.pos, at) || Blocked(world, plan, at) || Gather.Tight(world.level, at)) continue;
                // Not on the spot of anybody who stands, lies or is on their way there.
                var free = Near(m.home, at, 2.5) ? 0 : 1;
                foreach (var o in floor.all)
                    if (o != c && (Near(o.pos, at, APART) || o.mob != null && Near(o.mob.home, at, APART))) { free = -1; break; }
                if (free < 0) continue;
                var good = free * 3 - 0.08 * V8.Hypot(x - c.pos.x, z - c.pos.z);
                // Something to hide behind, that they can look past.
                var corner = 0.0;
                foreach (var car in world.cars)
                {
                    double cx = car.pos.x - m.from.x, cz = car.pos.z - m.from.z, l = Math.Max(0.1, Math.Sqrt(cx * cx + cz * cz));
                    double on = ((x - car.pos.x) * cx + (z - car.pos.z) * cz) / l, side = Math.Abs((x - car.pos.x) * cz - (z - car.pos.z) * cx) / l;
                    if (on > 1 && on < 5 && side < 2) { good += 2; break; }
                }
                foreach (var s in ColliderGrid.SolidsNearPoint(geo.solids, x, z, 2.2))
                    if (x > s.minX - 2.2 && x < s.maxX + 2.2 && z > s.minZ - 2.2 && z < s.maxZ + 2.2)
                    {
                        // Right up against it whoever falls next falls into it.
                        if (x > s.minX - 1.2 && x < s.maxX + 1.2 && z > s.minZ - 1.2 && z < s.maxZ + 1.2) { corner = -1.5; break; }
                        corner = 1.5;
                    }
                good += corner;
                if (good > score) (score, best) = (good, new XZ { x = x, z = z });
            }
            if (best == null) return;
            (m.home, m.nook) = (best, new XZ { x = best.x, z = best.z });
        }

        /// <summary>Onlookers don't just stand there: a word with whoever is next to them, or a few steps for a better view.</summary>
        static bool Idles(World world, Civilian c, Rng rng, bool trouble)
        {
            var m = c.mob;
            var roll = rng.Next();
            if (roll < (trouble ? 0.15 : 0.4))
            {
                Civilian by = null;
                foreach (var o in floor.all)
                    if (o != c && o.mob != null && Up(o) && Near(o.pos, c.pos, 2.2) && (by == null || Near(o.pos, c.pos, V8.Hypot(by.pos.x - c.pos.x, by.pos.z - c.pos.z)))) by = o;
                if (by == null) return false;
                m.look = new XZ { x = by.pos.x, z = by.pos.z };
                Act(c, "chat", world.t + rng.Range(2, 4.5));
                // And they turn to listen, if they are only standing there.
                if (by.mob.act == "stand" && by.mob.then == null)
                {
                    by.mob.look = new XZ { x = c.pos.x, z = c.pos.z };
                    Act(by, "listen", m.until + 0.4);
                }
                return true;
            }
            if (roll > 0.72) return false;
            var a = rng.Range(0, Math.PI * 2);
            var r = rng.Range(0.8, 2);
            var at = new Vec3 { x = m.home.x + V8.Sin(a) * r, y = 0, z = m.home.z + V8.Cos(a) * r };
            var plan = Of(world.opts)?.Find(p => p.id == m.plan);
            // Never out of their own corner: where nobody may stand at the start, nobody goes later.
            if (plan == null || !Near(m.nook ?? plan.at, at, m.nook != null ? NOOK : plan.r) || Blocked(world, plan, at) || Gather.Tight(world.level, at) || !Nav.Walkable(world.level, c.pos, at)) return false;
            foreach (var o in floor.all) if (o != c && Near(o.pos, at, APART)) return false;
            m.home = new XZ { x = at.x, z = at.z };
            Act(c, "home", world.t + 6);
            return true;
        }

        /// <summary>Which way they want to go, and how fast (m/s).</summary>
        static (double, double) Want(World world, Civilian c)
        {
            var m = c.mob;
            if (c.state == "handsUp" || c.state == "kneel" || m.act == "duck") return (0, 0);
            double x, z, v;
            if (m.act == "flee" || m.act == "flinch")
            {
                (x, z) = (c.pos.x - m.from.x, c.pos.z - m.from.z);
                v = m.act == "flee" ? m.speed : 0.9;
            }
            else if (m.act == "look") return (0, 0);
            else
            {
                (x, z) = (m.home.x - c.pos.x, m.home.z - c.pos.z);
                if (m.mood == "protest" && m.act != "home")
                {
                    // They surge, a row at a time, toward whoever they are shouting at.
                    double lx = m.look.x - m.home.x, lz = m.look.z - m.home.z, far = Math.Sqrt(lx * lx + lz * lz);
                    var k = far < 1.5 ? 0 : 0.9 * Math.Max(0, V8.Sin(world.t * 0.9 - far * 0.35)) / far;
                    x += lx * k;
                    z += lz * k;
                }
                var off = Math.Sqrt(x * x + z * z);
                if (off < (m.act == "home" ? 0.4 : 0.25))
                {
                    if (m.act == "home") m.until = world.t;
                    return (0, 0);
                }
                v = m.act == "home" && off > 2 ? 1.5 : Math.Min(1.1, off * 1.5);
            }
            var l = Math.Sqrt(x * x + z * z);
            if (l < 0.01) return (0, 0);
            if (c.sore != null) v *= Gait.LIMP_PACE;
            (x, z) = (x / l, z / l);
            if (m.bend != 0)
            {
                double s = V8.Sin(m.bend), k = V8.Cos(m.bend);
                (x, z) = (x * k + z * s, z * k - x * s);
            }
            return (x * v, z * v);
        }

        /// <summary>A runner sees whoever stands in the way and goes round, as far as there is time. In the thick of it there isn't.</summary>
        static void Round(Civilian c, bool looks, ref double vx, ref double vz)
        {
            const double SEES = 2.4, WIDE = 0.75;
            var v = Math.Sqrt(vx * vx + vz * vz);
            if (v < 1) return;
            double fx = vx / v, fz = vz / v, turn = 0;
            foreach (var (ax, az, bx, bz) in floor.lying)
            {
                // The end of them that is nearer to the way they run: round that one.
                double sa = (ax - c.pos.x) * fz - (az - c.pos.z) * fx, sb = (bx - c.pos.x) * fz - (bz - c.pos.z) * fx;
                double on = ((ax + bx) / 2 - c.pos.x) * fx + ((az + bz) / 2 - c.pos.z) * fz;
                double lo = Math.Min(sa, sb) - LIE, hi = Math.Max(sa, sb) + LIE;
                if (on < 0 || on > SEES || lo > 0 || hi < 0) continue;
                turn += (hi < -lo ? 1 : -1) * (1 - on / SEES) * 1.6;
            }
            foreach (var o in floor.all)
            {
                double x = o.pos.x - c.pos.x, z = o.pos.z - c.pos.z;
                if (x > SEES || x < -SEES || z > SEES || z < -SEES || o == c) continue;
                // Somebody on their knees is seen by everybody.
                if (o.state == "down" || !looks && !Kneels(o)) continue;
                double on = x * fx + z * fz, side = x * fz - z * fx;
                // Whoever runs along with them as fast is no obstacle; somebody slower is overtaken.
                if (Runs(o) && (on > 1.5 || o.mob.speed * (V8.Sin(o.yaw) * fx + V8.Cos(o.yaw) * fz) > v - 0.2)) continue;
                if (on < 0.2 || on > SEES || Math.Abs(side) > WIDE) continue;
                var way = Math.Abs(side) < 0.05 ? (c.mob.beat > Math.PI ? 1 : -1) : side > 0 ? -1 : 1;
                turn += way * (1 - on / SEES) * (1 - Math.Abs(side) / WIDE) * 1.6;
            }
            if (turn == 0) return;
            turn = Math.Max(-0.9, Math.Min(0.9, turn));
            double gx = fx + fz * turn, gz = fz - fx * turn, l = Math.Sqrt(gx * gx + gz * gz);
            (vx, vz) = (gx / l * v, gz / l * v);
        }

        /// <summary>A third of a second of running and hardly anywhere, or only to and fro: try another way.</summary>
        static void Stuck(World world, Civilian c, double want, List<IAabb> solids)
        {
            var m = c.mob;
            // (Whoever limps away is slow, and wants to get on all the same.)
            var least = m.act == "flee" ? 0.5 : 1;
            if (want < least || m.stuck == 0) (m.markX, m.markZ, m.stuck) = (c.pos.x, c.pos.z, 0);
            if (want < least) return;
            m.stuck += Types.DT;
            if (m.stuck < 0.3) return;
            double x = c.pos.x - m.markX, z = c.pos.z - m.markZ, far = want * m.stuck * 0.4;
            m.stuck = 0;
            if (x * x + z * z > far * far)
            {
                m.tried = 0;
                return;
            }
            if (m.act == "flee")
            {
                // A wall, a post or the end of the town: the nearest way that is open. Not the same one twice, and not for ever.
                var was = m.bend;
                if (++m.tried < 4 && Out(world, c, solids) && Math.Abs(m.bend - was) > 0.1) return;
                if (m.tried < 3) return;
                // No way on: down they go, with their back to it, and they stay there for a bit.
                (m.bend, m.tried) = (0, 0);
                m.outBy = world.t + 1.5;
                Act(c, "duck", world.t + 1 + m.nerve * 1.5);
                return;
            }
            // Along the wall, to their own side; then further round.
            m.bend += m.beat > Math.PI ? 0.9 : -0.9;
            if (Math.Abs(m.bend) >= 1.5) m.bend = 0;
        }

        /// <summary>Two or more of them lie in the next few steps, and one of them right in the way.</summary>
        static bool Heap(Civilian c, double vx, double vz)
        {
            const double AHEAD = 1.3;
            var v = Math.Sqrt(vx * vx + vz * vz);
            // (Two lines each.)
            if (v < 1 || floor.lying.Count < 4) return false;
            double x = vx / v, z = vz / v;
            var blocked = false;
            for (var far = 0.3; !blocked && far <= AHEAD; far += 0.25) blocked = floor.Lying(c.pos.x + x * far, c.pos.z + z * far, out _, out _) < LIE - 0.1;
            if (!blocked) return false;
            var n = 0;
            for (var i = 0; i + 1 < floor.lying.Count; i += 2)
                if (Math.Min(floor.To(i, c.pos.x + x * AHEAD, c.pos.z + z * AHEAD), floor.To(i + 1, c.pos.x + x * AHEAD, c.pos.z + z * AHEAD)) < 1.1) n++;
            return n > 1;
        }

        static readonly List<IAabb> none = new List<IAabb>();
        /// <summary>In among the fallen, or stuck: the way out that is least out of their way, and they run there. False: there is none.</summary>
        static bool Out(World world, Civilian c, List<IAabb> solids)
        {
            var m = c.mob;
            double ax = c.pos.x - m.from.x, az = c.pos.z - m.from.z, l = Math.Sqrt(ax * ax + az * az);
            if (l < 0.01) return false;
            (ax, az) = (ax / l, az / l);
            var at = new Vec3();
            bool Open(double x, double z)
            {
                foreach (var b in solids) if (x > b.minX - R && x < b.maxX + R && z > b.minZ - R && z < b.maxZ + R) return false;
                // What only pushes them aside: the end of the town, posts, signs and branches, cars and closed doors.
                (at.x, at.y, at.z) = (x, c.pos.y, z);
                Player.Collide(at, R, none, world.level.bounds);
                Gather.RoundThings(world.level, at);
                VehicleRules.CollideCars(world, at, R);
                Doors.CollideDoors(world, at, R);
                if (Math.Abs(at.x - x) + Math.Abs(at.z - z) > 0.03) return false;
                return floor.Lying(x, z, out _, out _) > LIE - 0.1;
            }
            for (var i = 0; i < 16; i++)
            {
                var turn = (i + 1) / 2 * (Math.PI / 8) * (i % 2 == 0 ? 1 : -1) * (m.beat > Math.PI ? 1 : -1);
                double s = V8.Sin(turn), k = V8.Cos(turn), x = ax * k + az * s, z = az * k - ax * s;
                var open = true;
                for (var far = 0.35; open && far < 2; far += 0.3) open = Open(c.pos.x + x * far, c.pos.z + z * far);
                if (!open) continue;
                m.bend = turn;
                m.then = null;
                m.outBy = world.t + 0.9;
                Act(c, "flee", world.t + 1.2 + m.nerve);
                return true;
            }
            return false;
        }

        /// <summary>People keep out of each other. A runner bumps whoever stands there, and trips over whoever lies there.</summary>
        static void Press(World world, Civilian c, Rng rng, ref double vx, ref double vz, ref int down)
        {
            var m = c.mob;
            // The next domino.
            if (m.topple > 0 && world.t >= m.topple)
            {
                m.topple = 0;
                if (down < MOST_TRIPPED) Trip(world, c, m.toppleX, m.toppleZ, m.toppleV, ref down);
                if (c.state == "down") return;
            }
            floor.Beside(c.pos, beside);
            var v = Math.Sqrt(vx * vx + vz * vz);
            double px = 0, pz = 0;
            foreach (var n in beside)
            {
                var o = floor.all[n];
                if (o == c || o.state == "gone") continue;
                double x = c.pos.x - o.pos.x, z = c.pos.z - o.pos.z;
                var d = Math.Sqrt(x * x + z * z);
                var ahead = v > 2 && -(x * vx + z * vz) > 0.3 * d * v;
                if (o.state == "down") continue;
                if (ahead && d < BUMP && o.mob != null && !o.mob.held && world.t >= m.sure)
                {
                    m.sure = world.t + 0.8;
                    var roll = rng.Next();
                    if (roll < 0.45 && down < MOST_TRIPPED) Trip(world, o, vx / v, vz / v, v, ref down);
                    else if (roll < 0.75)
                    {
                        CarHit.Reel(world, o.id, new XZ { x = vx / v, z = vz / v }, 1.4);
                        o.stagger = CarHit.CAR_HIT.reel;
                    }
                    (vx, vz) = (vx * 0.5, vz * 0.5);
                    // Now and then it is the runner who goes down.
                    if (roll > 0.7 && down < MOST_TRIPPED)
                    {
                        Trip(world, c, vx / v, vz / v, v, ref down);
                        if (c.state == "down") return;
                    }
                }
                if (d >= ROOM) continue;
                // On top of each other: each to their own side.
                if (d < 0.01) (x, z, d) = (V8.Sin(m.beat), V8.Cos(m.beat), 1);
                var k = (ROOM - Math.Min(d, ROOM)) / ROOM * 3.2 / d;
                px += x * k;
                pz += z * k;
            }
            // A foot caught on somebody who lies there.
            if (v > 2 && world.t >= m.sure && floor.lying.Count > 0 && floor.Lying(c.pos.x, c.pos.z, out var lx, out var lz) < CATCH && lx * vx + lz * vz < 0)
            {
                m.sure = world.t + 1.5;
                if (down < MOST_TRIPPED) Trip(world, c, vx / v, vz / v, v, ref down);
                if (c.state == "down") return;
            }
            void Off(Vec3 o, double room, ref double ax, ref double az)
            {
                if (!Near(o, c.pos, room)) return;
                double x = c.pos.x - o.x, z = c.pos.z - o.z, d = Math.Max(0.05, Math.Sqrt(x * x + z * z));
                ax += x / d * (room - d) * 5;
                az += z / d * (room - d) * 5;
            }
            if (world.driver.ragdoll == null) Off(world.driver.pos, 0.7, ref px, ref pz);
            foreach (var d in world.extras) if (d.ragdoll == null) Off(d.pos, 0.7, ref px, ref pz);
            foreach (var o in world.officers)
            {
                if (!o.alive || o.seated == true || o.away == true || !Near(o.pos, c.pos, 0.95)) continue;
                double x = c.pos.x - o.pos.x, z = c.pos.z - o.pos.z, d = Math.Max(0.05, Math.Sqrt(x * x + z * z));
                // An officer coming through is let through, to the side they are on.
                double ox = o.vel.x, oz = o.vel.z, going = Math.Sqrt(ox * ox + oz * oz);
                if (going > 0.5)
                {
                    double side = (x * oz - z * ox) < 0 ? -1 : 1;
                    (x, z) = (x / d + oz / going * side * 1.5, z / d - ox / going * side * 1.5);
                    d = Math.Max(0.05, Math.Sqrt(x * x + z * z));
                }
                var k = (0.95 - Math.Min(0.95, V8.Hypot(c.pos.x - o.pos.x, c.pos.z - o.pos.z))) * 5 / d;
                px += x * k;
                pz += z * k;
            }
            var p = Math.Sqrt(px * px + pz * pz);
            if (p < 0.12) return;
            var most = Math.Min(1, 2.2 / p);
            vx += px * most;
            vz += pz * most;
        }

        /// <summary>No faster toward somebody in front than they get out of the way: a runner slides off to the side, or has to wait.</summary>
        static void Behind(World world, Civilian c, ref double vx, ref double vz)
        {
            floor.Beside(c.pos, beside);
            foreach (var n in beside)
            {
                var o = floor.all[n];
                if (o == c || !Stands(world, o)) continue;
                double x = o.pos.x - c.pos.x, z = o.pos.z - c.pos.z, d = Math.Max(0.05, Math.Sqrt(x * x + z * z));
                (x, z) = (x / d, z / d);
                var on = vx * x + vz * z;
                if (on <= 0) continue;
                var (room, _) = Room(world, c, o, -x * d, -z * d, d);
                var theirs = Runs(o) ? Math.Max(0, o.mob.speed * (V8.Sin(o.yaw) * x + V8.Cos(o.yaw) * z)) : 0;
                var over = on - theirs - Math.Max(0, d - room) * 6;
                if (over <= 0) continue;
                vx -= x * over;
                vz -= z * over;
            }
        }

        static readonly double[] LANDS = { 0, 0.7, -0.7, 1.4, -1.4 };
        static void Trip(World world, Civilian c, double x, double z, double v, ref int down)
        {
            // They land where nobody lies yet: straight on, or to the side they can. No room at all: they keep their feet.
            // Never toward a wall or a window: to somebody who falls, glass is nothing.
            bool Wall(double ax, double az, double off = 0.45)
            {
                foreach (var b in StopCar.GeometryNow(world).solids) if (ax > b.minX - off && ax < b.maxX + off && az > b.minZ - off && az < b.maxZ + off) return true;
                for (var i = 0; i < (world.level.doors?.Count ?? 0); i++)
                {
                    var door = world.level.doors[i];
                    if (world.doors[i].off != null || Math.Abs(ax - door.hinge.x) > 2 || Math.Abs(az - door.hinge.z) > 2) continue;
                    var panel = Doors.DoorSegment(door, world.doors[i].angle);
                    var near = Doors.ClosestOnSegment(new Vec3 { x = ax, y = 0, z = az }, panel[0], panel[1]);
                    if ((near.x - ax) * (near.x - ax) + (near.z - az) * (near.z - az) < 0.2) return true;
                }
                return false;
            }
            // Right beside one they only stumble: whichever way they go down, their head would go through.
            if (Wall(c.pos.x, c.pos.z, 0.75)) return;
            var found = false;
            // No room to fly: then a shorter fall.
            for (var room = 3.0; !found && room > 1.9; room -= 1) foreach (var turn in LANDS)
            {
                double s = V8.Sin(turn), k = V8.Cos(turn), dx = x * k + z * s, dz = z * k - x * s;
                var free = true;
                // Falling people fly on for a metre or two.
                for (var far = 0.7; free && far < room + 0.7; far += 0.45) free = (far >= room || floor.Free(c.pos.x + dx * far, c.pos.z + dz * far)) && !Wall(c.pos.x + dx * far, c.pos.z + dz * far);
                if (!free) continue;
                (x, z, found) = (dx, dz, true);
                if (room < 3) v = Math.Min(v, 2);
                break;
            }
            if (!found) return;
            var i = world.civilians.IndexOf(c);
            down++;
            world.mobs.trips++;
            HandsOn.KnockOver(world, new OnFoot { kind = "civ", i = i, id = c.id, pos = c.pos }, new XZ { x = x, z = z }, Math.Min(3.2, v * 0.8));
            // Where they will lie, for the next one who trips this very tick.
            floor.landing.Add((c.pos.x + x * 0.8, c.pos.z + z * 0.8, c.pos.x + x * 2.6, c.pos.z + z * 2.6));
            // Whoever stands right there is taken along, most of the time.
            foreach (var o in floor.all)
            {
                if (o == c || o.mob == null || o.mob.held || o.mob.topple > 0 || !Up(o) || Kneels(o)) continue;
                double ox = o.pos.x - c.pos.x, oz = o.pos.z - c.pos.z, on = ox * x + oz * z, side = Math.Abs(ox * z - oz * x);
                if (on < 0.2 || on > 2.2 || side > 0.8 || o.mob.beat * 10 % 1 > 0.75) continue;
                (o.mob.topple, o.mob.toppleX, o.mob.toppleZ, o.mob.toppleV) = (world.t + 0.1 + on * 0.12, x, z, Math.Max(2, v * 0.9));
            }
        }

        static List<double> Pose(World world, Civilian c, bool reeling)
        {
            var poses = SkeletonRules.POSES;
            if (reeling) return poses[HandsOn.Blinded(world, c.id) ? "idle" : "shoved"];
            if (c.state == "handsUp" || c.state == "kneel") return poses[c.state];
            switch (c.mob.act)
            {
                case "flee": return poses["run"];
                case "duck": return CiviliansAi.COWER;
                case "flinch": return poses["shoved"];
                case "film": return poses["holdPhone"];
                case "chat": return poses["converse"];
                case "look": return poses[c.phoneOut ? "holdPhone" : "idle"];
                // Fists go up and down, not all at once.
                case "chant": return poses[V8.Sin(world.t * 5 + c.mob.beat) > -0.2 ? "agitated" : "idle"];
                default: return poses["idle"];
            }
        }

        /// <summary>Eases them into a pose, turned that way, with the legs going as fast as they really move.</summary>
        public static void Show(Civilian c, List<double> to, double yaw, double speed, double ease)
        {
            c.yaw = SharedMath.WrapAngle(c.yaw + SharedMath.WrapAngle(yaw - c.yaw) * (1 - V8.Exp(-6 * Types.DT)));
            var k = 1 - V8.Exp(-ease * Types.DT);
            for (var i = 0; i < to.Count; i++) c.blend[i] += (to[i] - c.blend[i]) * k;
            var pose = c.blend.Slice();
            c.stagger = Math.Max(0, c.stagger - Types.DT);
            var stepping = c.stride != null;
            c.stride = null;
            if (c.state != "down" && speed > Gait.WALK_FROM && speed < 12 && c.blend[0] > 0.75)
            {
                if (!stepping) c.runPhase = Gait.SetOff(c.runPhase);
                c.runPhase += Types.DT * Gait.StrideRate(speed);
                c.stride = new Stride { phase = c.runPhase, amt = c.mob != null ? Math.Min(0.66, Gait.StrideAmount(speed)) : Gait.StrideAmount(speed), limp = c.sore, held = c.phoneOut ? "LR" : null };
                Gait.Swing(pose, c.stride);
            }
            c.pose = pose;
        }

        /// <summary>Back on their feet: away from here, or straight back to whoever moves them.</summary>
        public static void GotUp(World world, Civilian c)
        {
            (c.state, c.t) = ("idle", 0);
            var m = c.mob;
            if (m.held) return;
            m.from = new XZ { x = world.officer.pos.x, z = world.officer.pos.z };
            m.then = null;
            // Slow enough not to bowl the next one over, or it would never end.
            m.speed = 1.9;
            Act(c, "flee", world.t + 2 + m.nerve * 2);
        }

        /// <summary>An officer's order. "Get back" goes for whoever stands beside them as well. False: nothing of the crowd's.</summary>
        public static bool Order(World world, Civilian c, string id)
        {
            if (c.mob.held) return true;
            var o = world.officer.pos;
            if (id == "comeHere")
            {
                var me = c.mob;
                double ax = c.pos.x - o.x, az = c.pos.z - o.z, l = Math.Max(0.1, Math.Sqrt(ax * ax + az * az));
                me.home = new XZ { x = o.x + ax / l * 1.3, z = o.z + az / l * 1.3 };
                c.state = "idle";
                Act(c, "home", world.t + 8);
                return true;
            }
            if (id != "leave" && id != "getBack") return false;
            foreach (var x in world.civilians)
            {
                var m = x.mob;
                if (m == null || m.held || !Up(x) || x != c && !Near(x.pos, c.pos, 2.5)) continue;
                double dx = x.pos.x - o.x, dz = x.pos.z - o.z, d = Math.Max(0.1, Math.Sqrt(dx * dx + dz * dz));
                m.home = new XZ { x = x.pos.x + dx / d * 4, z = x.pos.z + dz / d * 4 };
                x.state = "idle";
                Act(x, "home", world.t + 4);
            }
            return true;
        }
    }
}
