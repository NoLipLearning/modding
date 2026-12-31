// From packages/sim/src/driver/pull.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Pull
    {
        /// <summary>Close enough to grab somebody, and how close to stay to keep him (m).</summary>
        public double grab;
        public double stay;
        /// <summary>Left alone this long, he is off again (s).</summary>
        public double loose;
        /// <summary>How far from the middle of the fight they are dragged, and how fast (m, m/s).</summary>
        public double @out;
        public double speed;
        /// <summary>How far past an officer he is taken (m).</summary>
        public double room;
        /// <summary>Everybody has to have somebody for this long (s).</summary>
        public double calm;
        /// <summary>This close to the fight the key only ever pulls (m).</summary>
        public double busy;
        public double rest;
        /// <summary>Somebody isn't helping: it blows over by itself this long after the first officer came in (s).</summary>
        public double tired;
    }

    public sealed partial class DriverPullHeld
    {
        /// <summary>Which officer has him, and since when nobody has been near him.</summary>
        public double oi;
        public double? alone;
        public XZ at;
        /// <summary>Where he was fighting; `back` once he is on his way there again.</summary>
        public XZ from;
        public bool? back;
    }

    public sealed partial class DriverPullPull
    {
        public Table<DriverPullHeld> held;
        /// <summary>Who has had his say about being dragged off, and about being let go.</summary>
        public List<string> said;
        /// <summary>Since when there has been enough of them pulled out.</summary>
        public double since;
        /// <summary>When it was over.</summary>
        public double? over;
    }

    public sealed partial class PullCountResult
    {
        public double have;
        public double need;
        public bool other;
    }

    public static class DriverPull
    {
        /// <summary>
        /// Breaking up a fight together (Eric, Dec 26: "make sure the officers have to all help and break it up first").
        /// With two or more officers a brawl does not stop because one of them walked up: each has to pull a man out of it
        /// (`crew.pull` in the call, the use key) and stay with him, or he goes straight back in. It is over once every
        /// officer who is here has a man at the same time, from both ends of the pile. Alone, `brawl.ts` is as it was.
        /// </summary>
        public static readonly Pull PULL = new Pull {
            grab = 2,
            stay = 2.6,
            loose = 1.5,
            @out = 2.7,
            speed = 2.2,
            room = 0.9,
            calm = 1,
            busy = 3.2,
            rest = 2.5,
            tired = 60,
        };

        internal static Civilian Civ(World w, string id) => w.civilians.Find(c => c.id == id);

        internal static Vec3 PosOf(World w, string id) => id == "driver" ? w.driver.pos : Civ(w, id)?.pos;

        /// <summary>This fight takes the whole crew to break up.</summary>
        public static bool TakesAll(World w) =>
            Js.Truthy(w.driver.brawl)
            && w.incident.crew?.pull != null
            && w.horde == null
            && CrewRules.OnDuty(w).Count > 1;

        /// <summary>Dragged out of the fight right now.</summary>
        public static bool IsHeld(World w, string id)
        {
            var h = w.pull?.held[id];
            return h != null && h.back != true;
        }

        /// <summary>The two fights in the pile: the two it started with, and everybody else.</summary>
        internal static List<List<string>> Sides(World w) =>
            new List<List<string>> {
                new List<string> { "driver", w.driver.brawl },
                (w.pile?.spots ?? new Table<XZ>()).Keys(),
            };

        internal static bool InIt(World w, string id)
        {
            if (id == "driver") return w.driver.state == "standing";
            var c = Civ(w, id);
            return c != null && CiviliansAi.CivActive(c) && !c.scared && c.state != "walk";
        }

        /// <summary>On his feet, so there is something to pull.</summary>
        internal static bool Upright(World w, string id) =>
            InIt(w, id)
            && Civ(w, id)?.state != "down"
            && w.bodies?[id] == null
            && w.reels?[id] == null;

        /// <summary>How many are pulled out, how many it takes, and whether one of the two fights has nobody on it.</summary>
        public static PullCountResult PullCount(World w)
        {
            var all = Sides(w).ConvertAll(s => s.FindAll(id => InIt(w, id)));
            double have = all.Flat().FindAll(id => IsHeld(w, id)).Count;
            var need = Math.Min((double)CrewRules.OnDuty(w).Count, all.Flat().Count);
            return new PullCountResult {
                have = have,
                need = need,
                other = all.Exists(s => s.Count > 1 && !s.Exists(id => IsHeld(w, id))),
            };
        }

        /// <summary>Which man this officer already has.</summary>
        internal static string Mine(World w)
        {
            double oi = w.officers.IndexOf(w.officer);
            return (w.pull?.held ?? new Table<DriverPullHeld>()).Entries().First(
                pair => pair.Item2.oi == oi
                && pair.Item2.back != true
            )?.Item1;
        }

        /// <summary>Who the officer could pull out of it from here.</summary>
        public static string PullHere(World w)
        {
            if (!w.officer.alive || !TakesAll(w) || Js.Truthy(Mine(w))) return null;
            var o = w.officer;
            double Near(string id) => SharedMath.Dist2d(PosOf(w, id), o.pos);
            // They stand close together: whoever is most in front of the officer, not just the nearest.
            double Off(string id)
            {
                var at = PosOf(w, id);
                return Math.Abs(
                    SharedMath.WrapAngle(V8.Atan2(o.pos.x - at.x, o.pos.z - at.z) - o.yaw)
                ) + Near(id) * 0.3;
            }
            return Sides(w).Flat().FindAll(
                id => w.incident.crew.pull[id] != null
                && !IsHeld(w, id)
                && Upright(w, id)
                && Near(id) < PULL.grab
            ).SortJs((a, b) => Off(a) - Off(b)).At(0);
        }

        internal static bool NearFight(World w, double r) =>
            Sides(w).Flat().Exists(id => SharedMath.Dist2d(PosOf(w, id), w.officer.pos) < r);

        /// <summary>What the use key does in the middle of this, or what is still to be done.</summary>
        public static string PullHint(World w)
        {
            if (!TakesAll(w) || !w.officer.alive) return null;
            var id = PullHere(w);
            if (Js.Truthy(id)) return $"F  {w.incident.crew.pull[id].label}";
            var part1 = PullCount(w);
            var have = part1.have;
            var need = part1.need;
            var other = part1.other;
            if (!Js.Truthy(Mine(w)))
                return NearFight(w, PULL.busy * 2)
                    ? $"Grab one of them! {Js.Str(have)} of {Js.Str(need)} pulled apart"
                    : null;
            return have >= need
            && other
                ? "Stay with him! Nobody has the other fight"
                : $"Stay with him! {Js.Str(have)} of {Js.Str(need)} pulled apart";
        }

        /// <summary>Out he comes, past the officer's shoulder, on the side with the room.</summary>
        internal static XZ SpotFor(World w, string id)
        {
            var at = PosOf(w, id);
            var foe = Civ(w, w.driver.brawl).pos;
            var mid = new XZ { x = (foe.x + w.driver.pos.x) / 2, z = (foe.z + w.driver.pos.z) / 2 };
            var o = w.officer.pos;
            var way = V8.Atan2(o.x - mid.x, o.z - mid.z);
            var solids = StopCar.GeometryNow(w).solids;
            // Not on top of somebody else who was pulled out, and not through an officer on the way: that is a face in the camera.
            var taken = w.pull.held.Entries().FlatMap(
                pair => pair.Item1 != id && pair.Item2.back != true ? new List<XZ> { pair.Item2.at } : new List<XZ>()
            );
            double ByWay(Vec3 q, Vec3 to)
            {
                var dx = to.x - at.x;
                var dz = to.z - at.z;
                var k = ((q.x - at.x) * dx + (q.z - at.z) * dz) / Js.Or(dx * dx + dz * dz, 1);
                var c = Math.Max(0, Math.Min(1, k));
                return V8.Hypot(at.x + dx * c - q.x, at.z + dz * c - q.z);
            }
            var tries = new List<double> { 0.9, -0.9, 1.3, -1.3, 0.5, -0.5, 1.8, -1.8 }.ConvertAll(
                turn =>
                {
                    var want = new Vec3 {
                        x = mid.x + V8.Sin(way + turn) * PULL.@out,
                        y = at.y,
                        z = mid.z + V8.Cos(way + turn) * PULL.@out,
                    };
                    var p = new Vec3(want);
                    Player.Collide(p, 0.3, solids, PersonalSpace.ANYWHERE);
                    double crowd = taken.Exists(t => V8.Hypot(t.x - p.x, t.z - p.z) < 0.9) ? 2 : 0;
                    double through = w.officers.FindAll(x => ByWay(x.pos, p) < PULL.room).Count;
                    return new Spots2 {
                        p = p,
                        cost = SharedMath.Dist2d(p, want) + crowd + through + Math.Abs(Math.Abs(turn) - 0.9) * 0.1,
                    };
                }
            );
            var p1 = tries.SortJs((a, b) => a.cost - b.cost)[0].p;
            return new XZ { x = p1.x, z = p1.z };
        }

        internal static void SayOnce(World world, string id, string which)
        {
            var p = world.pull;
            var key = $"{id}:{which}";
            if (p.said.Contains(key)) return;
            p.said.Add(key);
            var text = world.incident.crew.pull[id][which];
            var c = Civ(world, id);
            if (id == "driver") DriverActions.DriverSay(world, text, true);
            else if (c != null) CiviliansAi.CivSay(world, c, text, true);
        }

        /// <summary>The use key: this one comes with me. With somebody in hand already, it does nothing else.</summary>
        public static bool TakePull(World world)
        {
            var id = PullHere(world);
            // Nor for a moment after it is over: a finger still on the key would throw a man who has just calmed down.
            // And with nobody free to grab, one more officer pressing it must not throw a man on the floor and end it for all.
            if (!Js.Truthy(id))
                return TakesAll(world)
                && NearFight(world, PULL.busy)
                || world.t - (world.pull?.over ?? -99) < PULL.rest;
            var p = world.pull ??= new DriverPullPull {
                held = new Table<DriverPullHeld>(),
                said = new List<string>(),
                since = -1,
            };
            var at = PosOf(world, id);
            var from = p.held[id]?.from ?? new XZ { x = at.x, z = at.z };
            p.held[id] = new DriverPullHeld {
                oi = world.officers.IndexOf(world.officer),
                at = SpotFor(world, id),
                from = from,
            };
            world.events.Add(new SimEvent { t = world.t, type = "pulled", id = id });
            SayOnce(world, id, "off");
            return true;
        }

        /// <summary>Once a tick: who is let go of, and whether that is all of them apart.</summary>
        public static void UpdatePull(World world)
        {
            // Tased, shot at or on the floor: that ends it for everybody, whoever has hold of whom.
            bool Loud(SimEvent e) => e.type == "shot" || e.type == "tased" || e.type == "takedown";
            if (TakesAll(world) && (world.driver.state != "standing" || world.events.Exists(Loud)))
                DriverBrawl.EndBrawl(world);
            var p = world.pull;
            if (p == null || p.over != null) return;
            if (!Js.Truthy(world.driver.brawl))
            {
                p.over = world.t;
                p.held = new Table<DriverPullHeld>();
                return;
            }
            var crew = CrewRules.OnDuty(world);
            foreach (var (id, h) in p.held.Entries())
            {
                var at = PosOf(world, id);
                if (at == null || !InIt(world, id))
                {
                    p.held.Remove(id);
                    continue;
                }
                if (h.back == true)
                {
                    if (V8.Hypot(at.x - h.from.x, at.z - h.from.z) < 0.25) p.held.Remove(id);
                    continue;
                }
                var o = world.officers.At(h.oi);
                if (o != null && crew.Contains(o) && SharedMath.Dist2d(o.pos, at) < PULL.stay)
                {
                    h.alone = null;
                    continue;
                }
                h.alone ??= world.t;
                if (world.t - h.alone.Value < PULL.loose) continue;
                h.back = true;
                SayOnce(world, id, "back");
            }
            var part1 = PullCount(world);
            var have = part1.have;
            var need = part1.need;
            var other = part1.other;
            if (have < need || other) p.since = -1;
            else if (p.since < 0) p.since = world.t;
        }

        /// <summary>Whether the crew has it broken up (or it has run out of steam).</summary>
        public static bool PulledApart(World w) =>
            w.pull != null
            && w.pull.since >= 0
            && w.t - w.pull.since >= PULL.calm
            || w.driver.brawlSeenAt >= 0
            && w.t - w.driver.brawlSeenAt > PULL.tired;

        /// <summary>Where somebody pulled out of the fight is going: to the officer's side, or back into it.</summary>
        public static XZ PulledTo(World w, string id)
        {
            var h = Js.Truthy(w.driver.brawl) ? w.pull?.held[id] : null;
            return h != null ? (h.back == true ? h.from : h.at) : null;
        }
    }
}
