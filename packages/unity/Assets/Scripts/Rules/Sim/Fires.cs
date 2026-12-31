// From packages/sim/src/fires.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>
    /// Fires: anything in a call that is alight. Shooting (or tasing) a petrol pump sets it off, a parked car
    /// goes up after a few rounds, a bin or a cooker after two; a scene's own `groundFire` counts as one too, so the
    /// fire department (`fireCrew.ts`) comes to every kind. A fire catches, burns until water puts it out,
    /// and then smokes for a good while. Left alone it spreads, but only to
    /// what would burn (`fuel.ts`), running there in a line of flame if there is a gap (`fireLines.ts`), and what
    /// has been put out beside it can catch again. It is all in the world, so co-op players see the same fire.
    /// </summary>
    public sealed partial class Fire
    {
        public double id;
        /// <summary>How far across what is burning is (metres, middle to edge).</summary>
        public double size;
        /// <summary>0 out, 1 burning well, above that a flare-up.</summary>
        public double heat;
        /// <summary>Water turning to steam on it just now, 0 to 1.</summary>
        public double steam;
        public double litAt;
        public double? outAt;
        public string cause;
        /// <summary>The scene's piece this is (it draws its own flames, and the script puts it out).</summary>
        public string piece;
        /// <summary>It has had its one flare-up.</summary>
        public bool? flared;
        /// <summary>The fire department has been told.</summary>
        public bool? called;
        /// <summary>The fire this one crept from (the first of them all).</summary>
        public double? root;
        /// <summary>When it next tries to spread.</summary>
        public double? creepAt;
        /// <summary>What it is burning on, when that can drive away: a car's id.</summary>
        public string on;
    }

    /// <summary>What the fires keep an eye on: events read so far, and rounds taken by each thing that can burn.</summary>
    public sealed partial class FireWatch
    {
        public double seen;
        public Table<double?> hits;
        public double next;
        public Table<double?> born;
        /// <summary>What each line of fire is going to light, by the line's id.</summary>
        public Table<FireWatchWants> wants;
    }

    public sealed partial class Things
    {
        public string kind;
        public Vec3 at;
        public double gap;
    }

    public static class Fires
    {
        /// <summary>Rounds it takes: a pump goes at once.</summary>
        public static readonly Table<double?> TO_LIGHT = new Table<double?> {
            ["pump"] = 1,
            ["car"] = 5,
            ["bin"] = 2,
            ["stove"] = 2,
        };

        /// <summary>Two fires nearer than this are one.</summary>
        internal const double SAME = 2.2;

        internal const double MAX_FIRES = 8;

        /// <summary>As many as this burn at once from one start, and as many as this ever do.</summary>
        internal const double AT_ONCE = 5;

        internal const double EVER = 11;

        /// <summary>It creeps no further than this from where it started (metres).</summary>
        internal const double CREEP_REACH = 9;

        /// <summary>Heat alone sets off what is this near; further than that it has to run there.</summary>
        internal const double HEAT_REACH = 1.7;

        internal const double LINE_REACH = 6;

        /// <summary>Further than this and it would burn out on the way (metres).</summary>
        internal const double LONGEST = 26;

        /// <summary>Heat it gets back every second that nobody has water on it.</summary>
        internal const double REGROW = 0.05;

        /// <summary>How long to burn up from nothing (s).</summary>
        internal const double CATCH_S = 2.5;

        /// <summary>A taser's wires this near a pump are near enough for the fumes.</summary>
        internal const double FUMES = 1.1;

        /// <summary>The smoke rolls out this fast, hangs this long once the fire is out, and takes this long to thin.</summary>
        internal const double ROLL_S = 14;

        internal const double HANG_S = 34;

        public const double THIN_S = 14;

        /// <summary>
        /// How far the smoke of a fire reaches along the ground (metres), 0 when there is none left: out over the
        /// road while it burns, and half as far again over everybody once they have drowned it. The rules (who
        /// coughs) and the picture both ask this, so whoever looks like they are in it is in it.
        /// </summary>
        public static double SmokeReach(double size, double age, double? @out = null)
        {
            var before = (5.5 + size * 2.8) * Math.Min(1, (age - (@out ?? 0)) / ROLL_S);
            if (@out == null) return before;
            if (@out.Value > HANG_S + THIN_S) return 0;
            return before * (1 + 0.55 * Math.Min(1, @out.Value / 7)) * Math.Min(
                1,
                (HANG_S + THIN_S - @out.Value) / THIN_S
            );
        }

        /// <summary>How deep in the smoke somebody standing at `x, z` is: 0 clear of it, 1 in the thick of it.</summary>
        public static double SmokeAt(World world, double x, double z)
        {
            double deep = 0;
            foreach (var f in world.fires ?? new List<Fire>())
            {
                var @out = f.outAt == null ? (double?)null : world.t - f.outAt.Value;
                var r = SmokeReach(f.size, world.t - f.litAt, @out);
                if (r > 0) deep = Math.Max(deep, Math.Min(1, (1 - V8.Hypot(f.x - x, f.z - z) / r) * 2.5));
            }
            return deep;
        }

        public static bool Burning(Fire f) => f.outAt == null;

        public static Fire LightFire(World world, ILightFireF f)
        {
            var fires = world.fires ??= new List<Fire>();
            var near = fires.Find(o => Burning(o) && V8.Hypot(o.x - f.x, o.z - f.z) < SAME);
            if (near != null) return null;
            if (fires.Count >= MAX_FIRES)
            {
                double old = fires.FindIndex(o => !Burning(o));
                if (old < 0) return null;
                fires.Splice(old, 1);
            }
            var w = WatchOf(world);
            var fire = new Fire(f) { id = w.next++, heat = 0.15, steam = 0, litAt = world.t };
            fires.Add(fire);
            world.events.Add(
                new SimEvent {
                    t = world.t,
                    type = "fire",
                    phase = "lit",
                    at = new Vec3 { x = f.x, y = f.y, z = f.z },
                    cause = f.cause,
                }
            );
            return fire;
        }

        /// <summary>Water (or foam) landing at `x, z`: `much` is how much of a fire's heat it takes, dead on.</summary>
        public static void Douse(World world, double x, double z, double much)
        {
            FireLines.DouseLines(world, x, z, much);
            FireWaysRules.DouseWays(world, x, z);
            foreach (var f in world.fires ?? new List<Fire>())
            {
                var off = V8.Hypot(f.x - x, f.z - z) - f.size;
                if (off > 0.7 || !Burning(f)) continue;
                var k = off <= 0 ? 1 : 1 - off / 0.7;
                f.steam = Math.Min(1, f.steam + much * k * 5);
                if (Js.Truthy(f.piece)) continue;
                f.heat -= much * k;
                if (f.heat <= 0.02) PutOut(world, f);
            }
        }

        /// <summary>Alight again, from its own embers or the fire next to it.</summary>
        internal static void Relight(World world, Fire f)
        {
            f.outAt = null;
            f.heat = 0.3;
            world.events.Add(
                new SimEvent {
                    t = world.t,
                    type = "fire",
                    phase = "flare",
                    at = new Vec3 { x = f.x, y = f.y, z = f.z },
                    cause = f.cause,
                }
            );
        }

        /// <summary>All the fires that came from the same start as `f`.</summary>
        public static List<Fire> Family(World world, Fire f)
        {
            var root = f.root ?? f.id;
            return (world.fires ?? new List<Fire>()).FindAll(o => (o.root ?? o.id) == root);
        }

        /// <summary>Something `f` threw catches where it landed. Null when there is enough alight from the one start already.</summary>
        public static Fire Sprout(World world, Fire f, FireWatchWants at)
        {
            var root = f.root ?? f.id;
            var kin = Family(world, f);
            var born = WatchOf(world).born ??= new Table<double?>();
            var running = (world.fireLines ?? new List<FireLine>()).FindAll(
                l => l.root == root
                && !Js.Truthy(l.end)
                && !Js.Same(l.to, "engine")
            );
            if (kin.FindAll(Burning).Count + running.Count >= AT_ONCE || (born[root] ?? 0) >= EVER) return null;
            var lit = LightFire(world, at);
            if (lit == null) return null;
            lit.root = root;
            if (kin.Find(o => o.id == root)?.called == true) lit.called = true;
            born[root] = (born[root] ?? 0) + 1;
            return lit;
        }

        /// <summary>It leaks petrol, which burns on anything.</summary>
        internal static bool Leaks(Fire f) => f.cause == "pump" || f.cause == "car" || f.cause == "piece";

        /// <summary>Every bit of the way there would burn.</summary>
        internal static bool BurnsAlong(World world, Vec3 a, Vec3 b)
        {
            var n = Math.Ceiling(V8.Hypot(b.x - a.x, b.z - a.z) / 0.5);
            for (int k = 0; k <= n; k++)
                if (!FuelRules.GroundBurns(
                        world,
                        new XZ { x = a.x + (b.x - a.x) * k / n, z = a.z + (b.z - a.z) * k / n }
                    ))
                    return false;
            return true;
        }

        /// <summary>Starts a line of fire running from `f`. Null when there is no way there for it.</summary>
        public static bool RunLine(World world, Fire f, Vec3 to, object then, bool sure = false)
        {
            var from = new Vec3 { x = f.x, y = 0, z = f.z };
            // Under the cars and all: it is on the ground, and they are not.
            var corners = Js.Same(then, "engine") ? Nav.FindPath(world.level, from, to) : new List<Vec3> { to };
            if (corners == null) return false;
            var id = WatchOf(world).next++;
            var way = FireLines.Lay(from, corners, id);
            if ((double)way.Count / 2 > LONGEST / FireLines.BIT) return false;
            XZ last = from;
            for (int k = 0; k < way.Count; k += 2)
            {
                var p = new XZ { x = way[k], z = way[k + 1] };
                if (FuelRules.Walled(world, last, p, 0.4)) return false;
                last = p;
            }
            // It starts at the edge of the fire, not under it.
            var skip = Math.Min((double)way.Count / 2 - 3, Math.Floor(f.size * 0.6 / FireLines.BIT));
            if (skip < 0) return false;
            (world.fireLines ??= new List<FireLine>()).Add(
                new FireLine {
                    id = id,
                    root = f.root ?? f.id,
                    way = way.Slice(skip * 2),
                    lit = new List<double>(),
                    next = world.t,
                    tough = Js.Same(then, "engine") ? 0.4 : 0.1,
                    to = then,
                    sure = sure ? true : (bool?)null,
                }
            );
            return true;
        }

        /// <summary>One fire having a go at whatever is next to it.</summary>
        internal static void Creep(World world, Fire f)
        {
            var kin = Family(world, f);
            var root = f.root ?? f.id;
            var from = kin.Find(o => o.id == root) ?? f;
            var w = WatchOf(world);
            var born = w.born ??= new Table<double?>();
            var running = (world.fireLines ?? new List<FireLine>()).FindAll(
                l => l.root == root
                && !Js.Truthy(l.end)
                && !Js.Same(l.to, "engine")
            );
            if (kin.FindAll(Burning).Count + running.Count >= AT_ONCE || (born[root] ?? 0) >= EVER) return;
            double Count() => (born[root] = (born[root] ?? 0) + 1).Value;
            bool Free(XZ p) =>
                !kin.Exists(o => V8.Hypot(o.x - p.x, o.z - p.z) < SAME)
                && !running.Exists(l => V8.Hypot(l.way.FromEnd(2).Value - p.x, l.way.FromEnd(1).Value - p.z) < SAME)
                && V8.Hypot(from.x - p.x, from.z - p.z) < CREEP_REACH;
            var here = new Vec3 { x = f.x, y = 0, z = f.z };
            // The nearest thing that burns, if it can get to it: by its heat, or by running over petrol or grass.
            var things = FuelRules.Solids(world).FlatMap(
                b =>
                {
                    var kind = FuelRules.FuelOf(b.tag);
                    if (!Js.Truthy(kind) || Math.Abs(b.center.x - f.x) > LINE_REACH + b.half.x)
                        return new List<Things>();
                    if (Math.Abs(b.center.z - f.z) > LINE_REACH + b.half.z || b.center.y - b.half.y > 1)
                        return new List<Things>();
                    var at = FuelRules.SeatOn(b, kind, f);
                    var gap = V8.Hypot(at.x - f.x, at.z - f.z) - f.size - (kind == "car" ? 1 : 0);
                    return Free(at)
                    && gap < LINE_REACH
                        ? new List<Things> { new Things { kind = kind, at = at, gap = gap } }
                        : new List<Things>();
                }
            ).SortJs((a, b) => a.gap - b.gap);
            foreach (var item in things.Slice(0, 6))
            {
                var kind = item.kind;
                var at = item.at;
                var gap = item.gap;
                if (FuelRules.Walled(world, here, at)) continue;
                var next = new FireWatchWants(at) { size = FuelRules.FUEL_SIZE[kind].Value * 0.85, cause = kind };
                if (gap <= HEAT_REACH)
                {
                    var lit = LightFire(world, next);
                    if (lit == null) continue;
                    lit.root = root;
                    if (from.called == true) lit.called = true;
                    Count();
                    return;
                }
                if (!Leaks(f) && !BurnsAlong(world, here, at)) continue;
                var id = w.next;
                if (!RunLine(world, f, at, id)) continue;
                (w.wants ??= new Table<FireWatchWants>())[id] = next;
                Count();
                return;
            }
            // Something they had put out, close by, catches again.
            var again = kin.Find(
                o => !Burning(o)
                && !Js.Truthy(o.piece)
                && world.t - o.outAt.Value > 3
                && V8.Hypot(o.x - f.x, o.z - f.z) < 4.2
                && !FuelRules.Walled(world, f, o)
            );
            if (again != null)
            {
                Count();
                Relight(world, again);
                return;
            }
            // Or it goes over the grass, or wherever its petrol has run.
            var people = new List<Vec3>(world.officers.ConvertAll(o => o.pos)) {
                world.driver.pos,
                Js.Spread(world.civilians.ConvertAll(c => c.pos)),
                Js.Spread((world.fireCrew?.men ?? new List<FireMan>()).FindAll(m => !m.gone).ConvertAll(m => m.pos)),
            };
            for (int n = 0; n < 8; n++)
            {
                var p = EmsCrew.Ahead(here, world.rng.Range(0, Math.PI * 2), world.rng.Range(2.3, 3.3));
                if (!Free(p) || !EmsCrew.Standable(world, p) || FuelRules.Walled(world, here, p)) continue;
                if (!BurnsAlong(world, here, p) && !Leaks(f)) continue;
                // Not under anybody's feet.
                if (people.Exists(q => V8.Hypot(q.x - p.x, q.z - p.z) < 1.2)) continue;
                var lit = LightFire(world, new LightFireF(p) { size = world.rng.Range(0.5, 0.85), cause = "ground" });
                if (lit == null) return;
                lit.root = root;
                if (from.called == true) lit.called = true;
                Count();
                return;
            }
        }

        public static void PutOut(World world, Fire f)
        {
            if (!Burning(f)) return;
            f.heat = 0;
            f.outAt = world.t;
            world.events.Add(
                new SimEvent {
                    t = world.t,
                    type = "fire",
                    phase = "out",
                    at = new Vec3 { x = f.x, y = f.y, z = f.z },
                    cause = f.cause,
                }
            );
        }

        /// <summary>Somebody has made it worse.</summary>
        public static void FlareUp(World world, Fire f)
        {
            f.heat = 1.5;
            f.flared = true;
            world.events.Add(
                new SimEvent {
                    t = world.t,
                    type = "fire",
                    phase = "flare",
                    at = new Vec3 { x = f.x, y = f.y, z = f.z },
                    cause = f.cause,
                }
            );
        }

        internal static FireWatch WatchOf(World world) =>
            world.fireWatch ??= new FireWatch { seen = 0, hits = new Table<double?>(), next = 1 };

        public static void UpdateFires(World world)
        {
            var w = WatchOf(world);
            // The log can be trimmed or wound back under us.
            if (w.seen > world.events.Count) w.seen = world.events.Count;
            for (; w.seen < world.events.Count; w.seen++)
            {
                var e = world.events[(int)w.seen];
                if (e.type == "shot" && ((Hit)e.hit)?.kind == "world")
                    Struck(
                        world,
                        ((Hit)e.hit).p,
                        ((Hit)e.hit).n,
                        ((Hit)e.hit).tag,
                        e.gun == "shotgun" ? 3 : Js.Truthy(e.gun) ? 2 : 1
                    );
                else if (e.type == "taser")
                {
                    var pump = FuelRules.Solids(world).Find(
                        c => c.tag == "pump"
                        && RaycastTags.PointInBox(e.b, c, FUMES)
                    );
                    if (pump != null)
                        Struck(
                            world,
                            e.b,
                            new Vec3 { x = ((Vec3)e.a).x - e.b.x, y = 0, z = ((Vec3)e.a).z - e.b.z },
                            "pump",
                            1
                        );
                }
            }
            Scripted(world);
            FireWaysRules.UpdateWays(world);
            FireLines.UpdateLines(
                world,
                l =>
                {
                    if (Js.Same(l.to, "engine")) return;
                    var want = w.wants?[Js.Str(l.to)];
                    w.wants.Remove(Js.Str(l.to));
                    var lit = want != null ? LightFire(world, want) : null;
                    if (lit == null) return;
                    lit.root = l.root;
                    lit.called = true;
                }
            );
            foreach (var f in new List<Fire>(world.fires ?? new List<Fire>()))
            {
                f.steam = Math.Max(0, f.steam - Types.DT * 0.8);
                if (!Burning(f) || Js.Truthy(f.piece)) continue;
                // It burns up to its full height, and a flare-up settles back down to it.
                if (f.heat > 1) f.heat -= Types.DT * 0.25;
                else if (world.t - f.litAt < CATCH_S) f.heat += Math.Min(Types.DT / CATCH_S, 1 - f.heat);
                else if (f.cause == "ground" && Tamed(world, f) && !FuelRules.GroundBurns(world, f))
                {
                    f.heat -= Types.DT * 0.06;
                    if (f.heat <= 0.02) PutOut(world, f);
                }
                else if (f.steam < 0.05) f.heat = Math.Min(1, f.heat + Types.DT * REGROW);
                if (Js.Truthy(f.on))
                {
                    // It goes where its car goes.
                    var car = world.cars.Find(c => c.id == f.on);
                    if (car == null) PutOut(world, f);
                    else
                    {
                        f.x = car.pos.x - V8.Sin(car.yaw) * 1.6;
                        f.z = car.pos.z - V8.Cos(car.yaw) * 1.6;
                    }
                    continue;
                }
                // Burning well with no water on it, it reaches for the next thing. Not once they have the measure of it.
                f.creepAt ??= world.t + world.rng.Range(8, 11);
                if (world.t < f.creepAt.Value) continue;
                f.creepAt = world.t + world.rng.Range(6, 10);
                if (f.heat > 0.6 && f.steam < 0.3 && !Tamed(world, f)) Creep(world, f);
            }
        }

        /// <summary>They have been at it long enough: it has nothing left to spread with.</summary>
        public static bool Tamed(World world, Fire f)
        {
            var c = world.fireCrew;
            return c?.beaten == true && world.fires?.Exists(
                o => o.id == c.fire
                && (o.root ?? o.id) == (f.root ?? f.id)
            ) == true;
        }

        internal static void Struck(World world, Vec3 p, Vec3 n, string tag, double rounds)
        {
            // This lot are not coming to a call that isn't a comedy.
            if (world.incident.serious != null || world.level.terrain != null) return;
            var kind = FuelRules.FuelOf(tag);
            var takes = Js.Truthy(kind) ? TO_LIGHT[kind] : (double?)null;
            if (!Js.Truthy(kind) || !Js.Truthy(takes)) return;
            // A call with a petrol fire of its own lights it itself, when its story gets there.
            if (kind == "pump"
                && world.site?.adds?.props?.Exists(q => Js.Same(q.@params?["model"], "groundFire")) == true)
                return;
            var box = FuelRules.Solids(world).Find(
                c => c.tag == tag
                && RaycastTags.PointInBox(p, c, kind == "pump" ? FUMES : 0.08)
            );
            if (box == null) return;
            var w = WatchOf(world);
            var key = $"{kind}:{Js.ToFixed(box.center.x, 1)}:{Js.ToFixed(box.center.z, 1)}";
            var hits = w.hits[key] = (w.hits[key] ?? 0) + rounds;
            if (hits.Value < takes.Value || hits.Value - rounds >= takes.Value) return;
            // A pump burns at its foot, on the side it was hit; the rest burn where they stand.
            var l = Js.Or(V8.Hypot(n.x, n.z), 1);
            var @out = kind == "pump" ? 0.7 : 0;
            var at = kind == "pump" ? new Vec3 { x = p.x, y = 0, z = p.z } : FuelRules.SeatOn(box, kind, p);
            LightFire(
                world,
                new LightFireF {
                    x = at.x + n.x / l * @out,
                    y = at.y,
                    z = at.z + n.z / l * @out,
                    size = FuelRules.FUEL_SIZE[kind].Value,
                    cause = kind,
                }
            );
        }

        /// <summary>The scene's own burning petrol: lit and put out by its script, and a fire like any other to the crew.</summary>
        internal static void Scripted(World world)
        {
            if (world.pieces == null) return;
            foreach (var p in world.site?.adds?.props ?? new List<Prop>())
            {
                if (!Js.Same(p.@params?["model"], "groundFire") || !Js.Truthy(p.id)) continue;
                var s = world.pieces[p.id];
                if (s == null || s.set == "gone") continue;
                var f = world.fires?.Find(x => x.piece == p.id);
                if (s.set == "out")
                {
                    if (f != null) PutOut(world, f);
                }
                else if (f == null)
                {
                    var w = p.@params["w"] is double ? (double)p.@params["w"] : 1.6;
                    var lit = LightFire(
                        world,
                        new LightFireF { x = p.pos.x, y = 0, z = p.pos.z, size = w / 2, cause = "piece", piece = p.id }
                    );
                    if (lit != null) lit.heat = 1;
                }
            }
        }
    }
}
