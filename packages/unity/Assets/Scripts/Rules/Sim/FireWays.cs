// From packages/sim/src/fireWays.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Cell
    {
        public double at;
        public double next;
        public double of;
        public bool? wet;
    }

    public sealed partial class Tyre
    {
        public double x;
        public double z;
        public double yaw;
        public double roll;
        public double speed;
        public double from;
        /// <summary>When it next leaves something burning behind it, and the fire it came off.</summary>
        public double drop;
        public double of;
        /// <summary>Who it has been through already.</summary>
        public List<string> hit;
    }

    public sealed partial class Sheet
    {
        public double yaw;
        /// <summary>How high they have it, how flat it lies (0 to 1) and how far they have it open (0 to 1).</summary>
        public double y;
        public double down;
        public double open;
        public string phase;
        public double since;
        public double fire;
        /// <summary>The way there.</summary>
        public List<Vec3> path;
    }

    public sealed partial class FireWays
    {
        public double rng;
        /// <summary>Ground that is burning (or has), by square.</summary>
        public Table<Cell> cells;
        public List<FireWaysEmbers> embers;
        /// <summary>Somebody with their hat alight, and until when.</summary>
        public List<FireWaysHats> hats;
        public List<Tyre> tyres;
        /// <summary>Bits that burn where they fell for a few seconds and are gone.</summary>
        public List<FireWaysTrail> trail;
        /// <summary>When each fire next lets go of something, and how many tyres it has left.</summary>
        public Table<double?> next;
        public Table<double?> left;
        /// <summary>Not knocked over again by any of this before then, by id.</summary>
        public Table<double?> spare;
        public List<FireWaysFoam> foam;
        public Sheet sheet;
    }

    public sealed partial class FireWaysHats
    {
        public string id;
        public double until;
    }

    public sealed partial class FireWaysTrail
    {
        public double x;
        public double z;
        public double at;
    }

    public sealed partial class FireWaysFoam
    {
        public double r;
        public double at;
    }

    public sealed partial class Best3
    {
        public double d;
    }

    public sealed partial class WideOfS
    {
        public double open;
    }

    public sealed partial class CornerOfS
    {
        public double x;
        public double z;
        public double yaw;
        public double open;
    }

    public sealed partial class WaysFrameSheet
    {
        public double x;
        public double z;
        public double yaw;
        public double y;
        public double down;
        public double open;
        public string phase;
    }

    public sealed partial class WaysFrameEmbers
    {
        public double x;
        public double y;
        public double z;
        public double n;
    }

    public sealed partial class WaysFrameTyres
    {
        public double x;
        public double z;
        public double yaw;
        public double roll;
        public double speed;
        public double n;
    }

    public sealed partial class WaysFrame
    {
        public bool? foamy;
        public WaysFrameSheet sheet;
        public List<double> bits;
        public List<WaysFrameEmbers> embers;
        public List<JoltsOpened> hats;
        public List<WaysFrameTyres> tyres;
        public List<double> foam;
    }

    public static class FireWaysRules
    {
        public static FireWays WaysOf(World world) =>
            world.fireWays ??= new FireWays {
                rng = Js.Ushr(Js.Xor32(world.seed, 0x3f1e7a1d), 0),
                cells = new Table<Cell>(),
                embers = new List<FireWaysEmbers>(),
                hats = new List<FireWaysHats>(),
                tyres = new List<Tyre>(),
                trail = new List<FireWaysTrail>(),
                next = new Table<double?>(),
                left = new Table<double?>(),
                spare = new Table<double?>(),
                foam = new List<FireWaysFoam>(),
            };

        /// <summary>Rolls the fires' own dice.</summary>
        public static T Dice<T>(World world, Func<Rng, T> roll)
        {
            var w = WaysOf(world);
            var rng = RngRules.CreateRng(w.rng);
            var @out = roll(rng);
            w.rng = rng.State();
            return @out;
        }

        public static void Dice(World world, Action<Rng> roll) =>
            Dice(world, a1 => { roll(a1); return true; });

        internal static readonly List<string> SPIT = new List<string> { "bin", "tree", "wood", "stove", "soft" };

        /// <summary>What this one does. A scene's own fire does nothing of its own: that is the scene's to tell.</summary>
        public static string SpreadOf(World world, Fire f)
        {
            if (Js.Truthy(f.piece) || Js.Truthy(f.on)) return null;
            if (f.cause == "car") return "tyres";
            if (f.cause == "pump") return "wall";
            if (f.cause == "ground") return FuelRules.GroundBurns(world, f) ? "wall" : null;
            return SPIT.Contains(f.cause) ? "embers" : null;
        }

        public const double CELL = 0.62;

        /// <summary>How long a square burns (s), how many burn at once, and how many ever do.</summary>
        internal const double CELL_BURN = 6;

        internal const double CELLS_LIT = 100;

        internal const double CELLS_EVER = 240;

        /// <summary>A burning pump leaves petrol this far round it; grass carries fire this far from where it caught (m).</summary>
        internal const double POOL = 3.7;

        internal const double GRASS = 6.5;

        internal const double TRAIL_S = 5.5;

        internal const double TYRES = 4;

        internal const double TYRE_V = 5.4;

        public const double TYRE_R = 0.385;

        /// <summary>From this fast it takes their legs; slower they hop out of the way.</summary>
        internal const double BOWLS = 2.4;

        internal const double SPARE_S = 8;

        /// <summary>Clear floor: nothing standing there, and no car parked on it.</summary>
        public static bool Clear(World world, XZ p, double room = 0.3)
        {
            if (!EmsCrew.Standable(world, new Vec3 { x = p.x, y = 0, z = p.z })) return false;
            return !world.cars.Exists(
                c =>
                {
                    var s = V8.Sin(c.yaw);
                    var k = V8.Cos(c.yaw);
                    var dx = p.x - c.pos.x;
                    var dz = p.z - c.pos.z;
                    var half = c.half ?? new XZ { x = 0.95, z = 2.35 };
                    return Math.Abs(dx * k - dz * s) < half.x + room
                    && Math.Abs(dx * s + dz * k) < half.z + room;
                }
            );
        }

        public static void UpdateWays(World world)
        {
            var live = (world.fires ?? new List<Fire>()).FindAll(
                f => Fires.Burning(f)
                && Js.Truthy(SpreadOf(world, f))
            );
            if (world.fireWays == null && live.Count == 0) return;
            var w = WaysOf(world);
            var keen = live.FindAll(f => world.t - f.litAt > 2.5 && f.heat > 0.4 && !Fires.Tamed(world, f));
            Dice(
                world,
                rng =>
                {
                    Carpet(world, w, keen, rng);
                    Embers(world, w, keen, rng);
                    Tyres(world, w, keen, rng);
                    Slips(world, w, rng);
                }
            );
            w.trail = w.trail.FindAll(b => world.t - b.at < TRAIL_S);
            var c = world.fireCrew;
            var on = c?.phase == "work" || c?.phase == "soak";
            // It goes down by itself once nobody is adding to it.
            if (!on) foreach (var f in w.foam) if (world.t - f.at > 6) f.r -= Types.DT * 0.11;
            w.foam = w.foam.FindAll(f => f.r > 0.12);
            if (live.Count != 0
                || on
                || w.sheet != null
                || w.foam.Count != 0
                || w.tyres.Count != 0
                || w.embers.Count != 0)
                return;
            if (w.trail.Count != 0 || w.hats.Count != 0 || w.cells.Values().Exists(x => Lit(world, x))) return;
            world.fireWays = null;
        }

        // ---------------------------------------------------------------- a wall of flame
        internal static bool Lit(World world, Cell c) => c.wet != true && world.t - c.at < CELL_BURN;

        internal static void Carpet(World world, FireWays w, List<Fire> keen, Rng rng)
        {
            var all = w.cells.Values();
            var from = keen.FindAll(f => SpreadOf(world, f) == "wall");
            if (from.Count == 0 && all.Count == 0) return;
            double burningNow = all.FindAll(c => Lit(world, c)).Count;
            double ever = all.Count;
            void CatchFire(Fire f, double x, double z, XZ by)
            {
                var i = Js.Round(x / CELL);
                var j = Js.Round(z / CELL);
                var k = $"{Js.Str(i)},{Js.Str(j)}";
                if (w.cells[k] != null || burningNow >= CELLS_LIT || ever >= CELLS_EVER) return;
                var p = new XZ { x = i * CELL, z = j * CELL };
                var grass = FuelRules.GroundBurns(world, p);
                var d = V8.Hypot(p.x - f.x, p.z - f.z);
                // Petrol runs further one way than another.
                var pool = f.cause == "pump" ? POOL + V8.Sin(V8.Atan2(p.x - f.x, p.z - f.z) * 3 + f.id) * 0.7 : 0;
                if (d > pool && !(grass && d < Math.Min(GRASS, 1.6 + f.size * 3.4))) return;
                if (!EmsCrew.Standable(world, new Vec3(p) { y = 0 }) || FuelRules.Walled(world, by, p, 0.4)) return;
                w.cells[k] = new Cell {
                    x = p.x + rng.Range(-0.16, 0.16),
                    z = p.z + rng.Range(-0.16, 0.16),
                    at = world.t,
                    next = world.t + rng.Range(0.9, 2.7),
                    of = f.id,
                };
                burningNow++;
                ever++;
            }
            foreach (var f in from.Each())
                if (world.t - f.litAt < 7 || rng.Next() < 0.004)
                    for (double a = 0; a < 6.3; a += 0.7)
                        CatchFire(f, f.x + V8.Sin(a) * f.size * 0.9, f.z + V8.Cos(a) * f.size * 0.9, f);
            foreach (var c in all.Each())
            {
                if (c.wet == true || c.next < 0 || world.t < c.next) continue;
                c.next = -1;
                var f = from.Find(x => x.id == c.of);
                if (f == null) continue;
                foreach (var item in new List<List<double>> {
                    new List<double> { 1, 0 },
                    new List<double> { -1, 0 },
                    new List<double> { 0, 1 },
                    new List<double> { 0, -1 },
                })
                {
                    var dx = item[0];
                    var dz = item[1];
                    if (rng.Next() < 0.86) CatchFire(f, c.x + dx * CELL, c.z + dz * CELL, c);
                }
            }
        }

        /// <summary>The nearest bit of burning ground to somebody with a hose, that he can see.</summary>
        public static Vec3 EdgeOf(World world, Vec3 p)
        {
            Best3 best = null;
            foreach (var c in (world.fireWays?.cells ?? new Table<Cell>()).Values())
            {
                var d = V8.Hypot(c.x - p.x, c.z - p.z);
                if (Lit(world, c) && d > 1.4 && d < 11 && (best == null || d < best.d))
                    best = new Best3 { x = c.x, z = c.z, d = d };
            }
            return best != null
            && !FuelRules.Walled(world, p, best, 0.9)
                ? new Vec3 { x = best.x, y = 0, z = best.z }
                : null;
        }

        // ---------------------------------------------------------------- embers
        internal static bool Indoors(Fire f) => f.cause == "stove" || f.cause == "soft";

        internal static void Embers(World world, FireWays w, List<Fire> keen, Rng rng)
        {
            foreach (var f in keen.Each())
            {
                if (SpreadOf(world, f) != "embers" || world.t < (w.next[f.id] ??= world.t + rng.Range(0.3, 2)))
                    continue;
                w.next[f.id] = world.t + rng.Range(1.3, 2.9);
                var reach = Indoors(f) ? new List<double> { 1.6, 3.2 } : new List<double> { 2.8, 7 };
                var near = CarHit.OnFoot(world).FindAll(
                    p =>
                    {
                        var d = V8.Hypot(p.pos.x - f.x, p.pos.z - f.z);
                        return d > 1.2
                        && d < reach[1]
                        && !FuelRules.Walled(world, f, p.pos);
                    }
                );
                var crew = near.FindAll(p => p.kind == "fire");
                var luck = rng.Next();
                var at = luck < 0.3
                && crew.Count != 0
                    ? rng.Pick(crew)
                    : luck < 0.38 && near.Count != 0 ? rng.Pick(near) : null;
                for (int n = 0; n < 8; n++)
                {
                    var to = at != null
                    && n == 0
                        ? new Vec3(at.pos) { y = 1.3 }
                        : EmsCrew.Ahead(
                            new Vec3 { x = f.x, y = 0, z = f.z },
                            rng.Range(0, 6.28),
                            rng.Range(reach[0], reach[1])
                        );
                    if ((n != 0
                        || at == null)
                        && (!EmsCrew.Standable(world, new Vec3(to) { y = 0 })
                        || FuelRules.Walled(world, f, to)))
                        continue;
                    var from = new Vec3 { x = f.x, y = Math.Max(0.6, f.y) + 0.5, z = f.z };
                    var d = V8.Hypot(to.x - f.x, to.z - f.z);
                    // Under the ceiling, or well up into the sky.
                    var j = Water.AimJet(
                        from,
                        to,
                        Math.Sqrt(9.8 * d) * (Indoors(f) ? 1.02 : rng.Range(1.08, 1.2)) + 0.3,
                        true
                    );
                    w.embers.Add(new FireWaysEmbers(j) { from = world.t, t = Water.JetTime(j, to.y), of = f.id });
                    break;
                }
            }
            if (w.embers.Count != 0)
            {
                var people = CarHit.OnFoot(world);
                w.embers = w.embers.FindAll(
                    e =>
                    {
                        if (world.t - e.from < e.t) return true;
                        Land(world, w, e, people, rng);
                        return false;
                    }
                );
            }
            w.hats = w.hats.FindAll(h => world.t < h.until);
        }

        internal static void Land(World world, FireWays w, FireWaysEmbers e, List<OnFoot> people, Rng rng)
        {
            var p = Water.JetAt(e, e.t);
            var who = people.Find(q => V8.Hypot(q.pos.x - p.x, q.pos.z - p.z) < 0.6);
            if (who != null)
            {
                if (w.hats.Exists(h => h.id == who.id)) return;
                // One of theirs goes round in circles with it (`fireCrew.ts`). Anybody else beats it out on the spot.
                w.hats.Add(new FireWaysHats { id = who.id, until = world.t + (who.kind == "fire" ? 4.5 : 1.7) });
                if (who.kind == "fire") return;
                var way = rng.Range(0, 6.28);
                CarHit.Reel(world, who.id, new XZ { x = V8.Sin(way), z = V8.Cos(way) }, 1.2, 1.5);
                CarHit.Startle(world, who);
                return;
            }
            var f = world.fires?.Find(x => x.id == e.of);
            if (f != null && Fires.Burning(f) && !Fires.Tamed(world, f) && FuelRules.GroundBurns(world, p))
                if (Fires.Sprout(
                        world,
                        f,
                        new FireWatchWants { x = p.x, y = 0, z = p.z, size = rng.Range(0.42, 0.62), cause = "ground" }
                    ) != null)
                    return;
            // Nothing here for it: it burns a few seconds where it fell.
            for (int n = 0; n < 3; n++)
                w.trail.Add(
                    new FireWaysTrail { x = p.x + rng.Range(-0.2, 0.2), z = p.z + rng.Range(-0.2, 0.2), at = world.t }
                );
        }

        // ---------------------------------------------------------------- tyres
        internal static void Tyres(World world, FireWays w, List<Fire> keen, Rng rng)
        {
            foreach (var f in keen.Each())
            {
                if (SpreadOf(world, f) != "tyres") continue;
                var next = w.next[f.id] ??= world.t + rng.Range(1.5, 4);
                var left = w.left[f.id] ??= TYRES;
                if (world.t < next || !Js.Truthy(left)) continue;
                // The last ones wait for somebody to bowl over.
                var people = CarHit.OnFoot(world).FindAll(
                    p =>
                    {
                        var d = V8.Hypot(p.pos.x - f.x, p.pos.z - f.z);
                        return d > 2.2
                        && d < 11
                        && !FuelRules.Walled(world, f, p.pos);
                    }
                );
                if (left < TYRES && people.Count == 0) continue;
                var off = Roll(world, f, people, rng);
                w.next[f.id] = world.t + (off != null ? rng.Range(4, 7.5) : 1);
                if (off == null) continue;
                w.left[f.id] = left - 1;
                w.tyres.Add(off);
            }
            if (w.tyres.Count == 0) return;
            var people1 = CarHit.OnFoot(world);
            w.tyres = w.tyres.FindAll(o => Rolls(world, w, o, people1, rng));
        }

        /// <summary>One comes off, at somebody if it can. Null when it is hemmed in.</summary>
        internal static Tyre Roll(World world, Fire f, List<OnFoot> people, Rng rng)
        {
            var c = new Vec3 { x = f.x, y = 0, z = f.z };
            for (int n = 0; n < 10; n++)
            {
                var yaw = n < 5
                && people.Count != 0
                    ? EmsCrew.Towards(c, rng.Pick(people).pos) + rng.Range(-0.08, 0.08)
                    : rng.Range(0, 6.28);
                // From the first clear ground outside the car.
                for (double d = 0.8; d < 3.6; d += 0.2)
                {
                    var p = EmsCrew.Ahead(c, yaw, d);
                    if (!Clear(world, p, 0.1)) continue;
                    if (FuelRules.Walled(world, c, p, 0.3) || !Clear(world, EmsCrew.Ahead(p, yaw, 1.2), 0.1)) break;
                    return new Tyre {
                        x = p.x,
                        z = p.z,
                        yaw = yaw,
                        roll = 0,
                        speed = TYRE_V,
                        from = world.t,
                        drop = 0,
                        of = f.id,
                        hit = new List<string>(),
                    };
                }
            }
            return null;
        }

        internal static bool Rolls(World world, FireWays w, Tyre o, List<OnFoot> people, Rng rng)
        {
            var age = world.t - o.from;
            o.speed = Math.Max(0, o.speed - Types.DT * 0.85);
            // It wobbles, and curls round as it slows down.
            o.yaw += (V8.Sin(age * 5) * 0.32 + age * 0.12) * Types.DT;
            var p = EmsCrew.Ahead(new Vec3 { x = o.x, y = 0, z = o.z }, o.yaw, o.speed * Types.DT);
            // Off a wall or somebody's bumper, and away again.
            if (!Clear(world, p, 0.1))
            {
                o.yaw += Math.PI * rng.Range(0.65, 1);
                o.speed *= 0.75;
            }
            else
            {
                o.x = p.x;
                o.z = p.z;
            }
            o.roll += o.speed * Types.DT / TYRE_R;
            if (world.t >= o.drop)
            {
                o.drop = world.t + 0.42 / Math.Max(1, o.speed);
                w.trail.Add(new FireWaysTrail { x = o.x, z = o.z, at = world.t });
            }
            var dir = new XZ { x = V8.Sin(o.yaw), z = V8.Cos(o.yaw) };
            if (o.speed > 0.7)
            {
                foreach (var q in people.Each())
                {
                    if (o.hit.Contains(q.id) || V8.Hypot(q.pos.x - o.x, q.pos.z - o.z) > 0.6) continue;
                    o.hit.Add(q.id);
                    if (o.speed < BOWLS || (w.spare[q.id] ?? 0) > world.t)
                    {
                        CarHit.Reel(world, q.id, dir, 1.6);
                        CarHit.Startle(world, q);
                        continue;
                    }
                    w.spare[q.id] = world.t + SPARE_S;
                    CarHit.BowlOver(world, q, dir, o.speed + 0.6, "tyre");
                    o.speed *= 0.85;
                    o.yaw += rng.Range(-0.5, 0.5);
                }
                Animals(world, o, dir);
            }
            if (o.speed > 0.15) return true;
            // It falls over and burns where it lies.
            var f = world.fires?.Find(x => x.id == o.of);
            if (f != null && !Fires.Tamed(world, f))
                Fires.Sprout(world, f, new FireWatchWants { x = o.x, y = 0, z = o.z, size = 0.5, cause = "ground" });
            return false;
        }

        /// <summary>The dog and the raccoons go flying as well, and get up again.</summary>
        internal static void Animals(World world, Tyre o, XZ dir)
        {
            var way = new Vec3 { x = dir.x, y = 0.4, z = dir.z };
            foreach (var c in world.critters?.list ?? new List<Critter>())
            {
                var id = $"critter:{Js.Str(c.id)}";
                if (!CrittersRules.Alive(c) || o.hit.Contains(id) || V8.Hypot(c.x - o.x, c.z - o.z) > 0.55) continue;
                o.hit.Add(id);
                CrittersRules.HurtCritter(world, c.id, "punch", way, null, 0);
            }
            var k = world.k9;
            if (k == null || k.down != null || k.phase == "waiting" || k.phase == "gone" || o.hit.Contains("k9"))
                return;
            if (V8.Hypot(k.dog.pos.x - o.x, k.dog.pos.z - o.z) > 0.6) return;
            o.hit.Add("k9");
            K9Hurt.HurtDog(world, "punch", "body", way, null, "driver", 2);
        }

        // ---------------------------------------------------------------- water on it
        public static void DouseWays(World world, double x, double z, double r = 1.05)
        {
            var w = world.fireWays;
            if (w == null) return;
            foreach (var c in w.cells.Values()) if (V8.Hypot(c.x - x, c.z - z) < r) c.wet = true;
            w.trail = w.trail.FindAll(b => V8.Hypot(b.x - x, b.z - z) > r * 0.7);
        }

        // ---------------------------------------------------------------- foam
        internal const double FOAM = 70;

        /// <summary>Foam landing: it piles up, slides outward, and what is under it goes out. Never through a wall.</summary>
        public static void FoamAt(World world, double x, double z)
        {
            var w = WaysOf(world);
            var best = w.foam.Find(f => V8.Hypot(f.x - x, f.z - z) < 0.75);
            if (best == null)
            {
                if (w.foam.Count < FOAM && EmsCrew.Standable(world, new Vec3 { x = x, y = 0, z = z }))
                    w.foam.Add(new FireWaysFoam { x = x, z = z, r = 0.35, at = world.t });
                return;
            }
            best.at = world.t;
            best.r = Math.Min(1.35, best.r + Types.DT * 2.6);
            if (best.r < 0.95 || w.foam.Count >= FOAM) return;
            Dice(
                world,
                rng =>
                {
                    if (rng.Next() > 0.35) return;
                    var p = EmsCrew.Ahead(new Vec3 { x = best.x, y = 0, z = best.z }, rng.Range(0, 6.28), 0.95);
                    if (!EmsCrew.Standable(world, p) || FuelRules.Walled(world, best, p, 0.3)) return;
                    if (!w.foam.Exists(f => V8.Hypot(f.x - p.x, f.z - p.z) < 0.7))
                        w.foam.Add(new FireWaysFoam { x = p.x, z = p.z, r = 0.35, at = world.t });
                }
            );
        }

        /// <summary>Anybody running through it: feet out in front, flat on their back.</summary>
        internal static void Slips(World world, FireWays w, Rng rng)
        {
            if (w.foam.Count == 0) return;
            foreach (var p in CarHit.OnFoot(world))
            {
                var g = world.going?[p.id];
                var v = g != null ? V8.Hypot(g.vx, g.vz) : 0;
                if (v < 2 || (w.spare[p.id] ?? 0) > world.t) continue;
                if (!w.foam.Exists(f => f.r > 0.6 && V8.Hypot(f.x - p.pos.x, f.z - p.pos.z) < f.r * 0.8)) continue;
                if (rng.Next() > 0.9 * Types.DT) continue;
                w.spare[p.id] = world.t + SPARE_S;
                CarHit.BowlOver(world, p, new XZ { x = g.vx / v, z = g.vz / v }, 4.4, "foam");
            }
        }

        // ---------------------------------------------------------------- the picnic blanket
        /// <summary>Which of them has a hold of it, and the bit of it each has.</summary>
        public static readonly List<double> BLANKET_MEN = new List<double> { 1, 2, 3, 4, 6, 7 };

        public const double SHEET_HALF = 2.1;

        internal static readonly List<List<double>> CORNERS = new List<List<double>> {
            new List<double> { -1, 1 },
            new List<double> { 0, 1 },
            new List<double> { 1, 1 },
            new List<double> { 1, -1 },
            new List<double> { 0, -1 },
            new List<double> { -1, -1 },
        };

        public static double WideOf(IWideOfS s) => SHEET_HALF * (0.32 + 0.68 * s.open);

        public static Vec3 CornerOf(ICornerOfS s, double n, double @out = 1)
        {
            var part1 = CORNERS[(int)n];
            var a = part1[0];
            var b = part1[1];
            var sn = V8.Sin(s.yaw);
            var cs = V8.Cos(s.yaw);
            var u = a * WideOf((IWideOfS)s) * @out;
            var v = b * WideOf((IWideOfS)s) * @out;
            return new Vec3 { x = s.x + u * cs + v * sn, y = 0, z = s.z - u * sn + v * cs };
        }

        /// <summary>Room to lay it out flat over this one, coming at it along `yaw`, with somebody on every corner.</summary>
        internal static bool Lies(World world, Fire f, double yaw)
        {
            var lain = new CornerOfS { x = f.x, z = f.z, yaw = yaw, open = 1 };
            return CORNERS.Every(
                (_, n) =>
                {
                    var p = CornerOf(lain, n);
                    return Clear(world, p)
                    && !FuelRules.Walled(world, f, p);
                }
            );
        }

        /// <summary>
        /// The way to carry it from where they are to over the fire: folded, round whatever is parked there, to a few
        /// metres off, and the last of it straight and wide open. Null when it would never fit over this one.
        /// </summary>
        public static List<Vec3> SheetWay(World world, XZ from, Fire f)
        {
            if (f.size > 1.05 || f.y > 0.95 || Indoors(f)) return null;
            var at = new Vec3 { x = f.x, y = 0, z = f.z };
            var a = new Vec3 { x = from.x, y = 0, z = from.z };
            // Nothing tall under it: a tree, a wall.
            var tall = FuelRules.Solids(world).Exists(
                b => Math.Abs(b.center.x - f.x) < SHEET_HALF * 0.75 + b.half.x
                && Math.Abs(b.center.z - f.z) < SHEET_HALF * 0.75 + b.half.z
                && b.center.y - b.half.y < 1.4
                && b.center.y + b.half.y > 1.3
            );
            if (tall) return null;
            var home = EmsCrew.Towards(at, a);
            foreach (var off in new List<double> { 0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3, 1.9, -1.9, 2.6, -2.6, 3.1 })
            {
                var p = EmsCrew.Ahead(at, home + off, 4.6);
                if (!Clear(world, p, 0.7) || FuelRules.Walled(world, p, f)) continue;
                var yaw = EmsCrew.Towards(p, at);
                var open = new List<double> { 3.9, 3.2, 2.5 }.TrueForAll(
                    d => new List<double> { -1.2, 0, 1.2 }.TrueForAll(
                        k => Clear(world, EmsCrew.Ahead(EmsCrew.Ahead(at, yaw + Math.PI, d), yaw + Math.PI / 2, k), 0.1)
                    )
                );
                if (!open || !Lies(world, f, yaw)) continue;
                if (V8.Hypot(p.x - a.x, p.z - a.z) < 1) return new List<Vec3> { p, at };
                if (Nav.FindPath(world.level, a, p) == null) continue;
                return new List<Vec3> { Js.Spread(EmsCrew.WayTo(world, a, p)), p, at };
            }
            return null;
        }

        /// <summary>Carries it, drops it, and has them jump on it. False when there is nothing left it would fit over.</summary>
        public static bool UpdateSheet(World world, Vec3 @base, List<Fire> live, bool ready, Action<Vec3> thrown)
        {
            var w = WaysOf(world);
            var s = w.sheet ??= new Sheet {
                x = @base.x,
                z = @base.z,
                yaw = 0,
                y = 1,
                down = 0,
                open = 0,
                phase = "go",
                since = world.t,
                fire = -1,
                path = new List<Vec3>(),
            };
            var f = live.Find(x => x.id == s.fire);
            void Go(string p)
            {
                s.phase = p;
                s.since = world.t;
            }
            var age = world.t - s.since;
            if (s.phase == "go")
            {
                s.y += (1 - s.y) * 0.06;
                s.down = Math.Max(0, s.down - Types.DT * 3);
                if (!ready || live.Count == 0) return true;
                if (f == null)
                {
                    var near = new List<Fire>(live).SortJs(
                        (a, b) => V8.Hypot(a.x - s.x, a.z - s.z) - V8.Hypot(b.x - s.x, b.z - s.z)
                    );
                    foreach (var next in near.Each())
                    {
                        var way = SheetWay(world, s, next);
                        if (way == null) continue;
                        s.fire = next.id;
                        s.path = way;
                        return true;
                    }
                    return false;
                }
                var to = s.path.At(0) ?? new Vec3 { x = f.x, y = 0, z = f.z };
                var d = V8.Hypot(to.x - s.x, to.z - s.z);
                var last = s.path.Count <= 1;
                var yaw = V8.Atan2(to.x - s.x, to.z - s.z);
                if (d > (last ? 1.5 : 0.3)) s.yaw += V8.Atan2(V8.Sin(yaw - s.yaw), V8.Cos(yaw - s.yaw)) * 0.1;
                // They stop to get it open, and then it is up over their heads and in.
                s.open = last ? Math.Min(1, s.open + Types.DT * 1.1) : Math.Max(0, s.open - Types.DT * 1.5);
                if (last && s.open < 0.75) return true;
                if (last) s.y += (1.75 - s.y) * 0.1;
                var step = (last ? 2.7 : 3.5) * Types.DT;
                if (d > step)
                {
                    s.x += (to.x - s.x) / d * step;
                    s.z += (to.z - s.z) / d * step;
                    return true;
                }
                s.x = to.x;
                s.z = to.z;
                if (!last) s.path.Shift();
                else if (s.open >= 1) Go("over");
            }
            else if (s.phase == "over")
            {
                s.y += (0.2 - s.y) * 0.12;
                s.down = Math.Min(1, s.down + Types.DT * 2.4);
                if (age > 0.6) Go("stomp");
            }
            else if (s.phase == "stomp")
            {
                s.down = 1;
                DouseWays(world, s.x, s.z, SHEET_HALF);
                if (f == null)
                {
                    // Out, and they are still at it. For ever, if it was the last one.
                    if (live.Count != 0) Go("go");
                    return true;
                }
                f.steam = 0.6;
                f.heat = Math.Max(0.03, f.heat - Types.DT * 0.2);
                // Once, it throws the lot of them off.
                if (f.flared != true && age > 1.8)
                {
                    f.flared = true;
                    f.heat = 1.4;
                    thrown(new Vec3 { x = s.x, y = 0, z = s.z });
                    s.y = 2.6;
                    Go("up");
                }
                else if (age > 3.4) Fires.Douse(world, f.x, f.z, 9);
            }
            else
            {
                // Sailing back down.
                s.down = 0;
                s.y += (0.25 - s.y) * 0.025;
                if (age > 3.4) Go("go");
            }
            return true;
        }

        // ---------------------------------------------------------------- the picture
        internal static WaysFrameSheet SheetNow(Sheet arg) =>
            new WaysFrameSheet {
                x = arg.x,
                z = arg.z,
                yaw = arg.yaw,
                y = arg.y,
                down = arg.down,
                open = arg.open,
                phase = arg.phase,
            };

        internal static double R2(double v) => Js.Round(v * 100) / 100;

        public static WaysFrame WaysFrame(World world)
        {
            var w = world.fireWays;
            var t = world.t;
            var bits = new List<double>();
            foreach (var c in w.cells.Values())
            {
                if (!Lit(world, c)) continue;
                var age = t - c.at;
                var h = (age < 1.4 ? 1.15 : 0.75) * Math.Min(1, 0.2 + age / 0.4) * Math.Min(1, (CELL_BURN - age) / 1.6);
                bits.Add(R2(c.x));
                bits.Add(R2(c.z));
                bits.Add(R2(h));
            }
            foreach (var b in w.trail.Each())
            {
                bits.Add(R2(b.x));
                bits.Add(R2(b.z));
                bits.Add(R2(0.75 * Math.Min(1, (TRAIL_S - (t - b.at)) / 2)));
            }
            var people = w.hats.Count != 0 ? CarHit.OnFoot(world) : new List<OnFoot>();
            return new WaysFrame {
                bits = bits,
                embers = w.embers.ConvertAll(
                    e =>
                    {
                        var p = Water.JetAt(e, t - e.from);
                        return new WaysFrameEmbers { x = R2(p.x), y = R2(p.y), z = R2(p.z), n = Js.Round(e.from * 30) };
                    }
                ),
                hats = w.hats.FlatMap(
                    h =>
                    {
                        var p = people.Find(q => q.id == h.id);
                        return p != null
                            ? new List<JoltsOpened> { new JoltsOpened { id = h.id, x = R2(p.pos.x), z = R2(p.pos.z) } }
                            : new List<JoltsOpened>();
                    }
                ),
                tyres = w.tyres.ConvertAll(
                    o => new WaysFrameTyres {
                        x = R2(o.x),
                        z = R2(o.z),
                        yaw = R2(o.yaw),
                        roll = R2(o.roll),
                        speed = R2(o.speed),
                        n = Js.Round(o.from * 30),
                    }
                ),
                foam = w.foam.FlatMap(f => new List<double> { R2(f.x), R2(f.z), R2(f.r) }),
                sheet = w.sheet != null ? SheetNow(w.sheet) : null,
                foamy = world.fireCrew?.fight == "foam" ? true : (bool?)null,
            };
        }

        /// <summary>For the check that every co-op player has the same fire.</summary>
        public static List<double> WaysHash(FireWays w) =>
            new List<double> {
                w.rng,
                w.cells.Keys().Count,
                Js.Spread(w.tyres.FlatMap(o => new List<double> { o.x, o.z })),
                Js.Spread(w.embers.ConvertAll(e => e.t)),
                Js.Spread(w.foam.ConvertAll(f => f.r)),
                w.sheet?.x ?? -1,
                w.sheet?.down ?? -1,
            };
    }
}
