// From packages/sim/src/emsBeside.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class KneelBesideResult
    {
        public Vec3 at;
        public double face;
    }

    public sealed partial class AtHeadResult
    {
        public Vec3 to;
        public double face;
    }

    public sealed partial class LengthsResult
    {
        public List<Vec3> pts;
        public List<Vec3> round;
    }

    public static class EmsBeside
    {
        /// <summary>
        /// Room beside somebody on the floor: where a medic kneels, where the bag goes, and the way round them. In a
        /// small flat the medic came to kneel on the old man's head, with the bag in his side and their face in the
        /// officer's (Eric's report 587).
        /// </summary>
        /// <summary>How far from the middle of them a medic kneels (m).</summary>
        internal const double KNEEL = 0.62;

        /// <summary>What a medic on their knees and an officer looking on need between them (m).</summary>
        internal const double APART = 0.75;

        internal static bool Free(World world, Vec3 p) =>
            EmsCrew.Standable(world, p)
            && world.cars.TrueForAll(c => EmsCrew.Clearance(c, p) > 0.1);

        /// <summary>No officer on their feet right there.</summary>
        public static bool NobodyAt(World world, Vec3 p) =>
            world.officers.TrueForAll(o => o.away == true || o.down != null || SharedMath.Dist2d(o.pos, p) > APART);

        /// <summary>
        /// Where an officer at `from` is seen kneeling while they cuff this suspect. That is not where the rules have them:
        /// the picture brings them right up to the one they cuff, to the side of somebody lying down (`Cuffing.cs`).
        /// </summary>
        public static Vec3 KneelsToCuff(World world, Driver d, Vec3 from)
        {
            var to = EmsCrew.Towards(d.pos, from);
            if (d.state != "prone" && d.state != "down") return EmsCrew.Ahead(d.pos, to, KNEEL);
            var head = HeadOf(world, d);
            var side = head + (V8.Sin(to - head) >= 0 ? 1 : -1) * Math.PI / 2;
            return EmsCrew.Ahead(EmsCrew.Ahead(d.pos, head, CUFF_AT), side, CUFF_BESIDE);
        }

        /// <summary>That far up from the hips, and out from the middle of them (m).</summary>
        internal const double CUFF_AT = 0.5, CUFF_BESIDE = 0.45;

        static double HeadOf(World world, Driver d) => EmsPatient.HeadDir(world, d == world.driver ? "driver" : $"extra{Js.Str(world.extras.IndexOf(d) + 1)}");

        /// <summary>Nobody is putting the cuffs on right there.</summary>
        internal static bool NobodyKneels(World world, Vec3 p) =>
            world.officers.TrueForAll(o =>
            {
                if (o.cuffProg <= 0 || o.down != null) return true;
                var near = new List<Driver>(world.extras) { world.driver }.SortJs((a, b) => SharedMath.Dist2d(a.pos, o.pos) - SharedMath.Dist2d(b.pos, o.pos))[0];
                var at = SharedMath.Dist2d(near.pos, o.pos) < 1.9 ? KneelsToCuff(world, near, o.pos) : o.pos;
                return SharedMath.Dist2d(at, p) > BOTH_KNEEL;
            });

        /// <summary>Two people on their knees over the same one, bent down to them (m).</summary>
        internal const double BOTH_KNEEL = 0.85;

        /// <summary>
        /// Where an officer stands to cuff somebody the medics are at, or are coming to, so that he kneels in none of them: as
        /// near to where he is as he can get. Null: where he is will do. Nowhere: he waits where he is until there is room.
        /// </summary>
        public static Vec3 BesideMedics(World world, Officer o, Driver d)
        {
            var e = world.ems;
            if (e == null) return null;
            var crew = e.medics.FindAll(m => !m.gone && m.seat == null && m.down != true).ConvertAll(m => m.pos);
            var full = new List<Vec3>(crew);
            if (e.plan != null && SharedMath.Dist2d(e.plan.treat, d.pos) < 2) full.Add(e.plan.treat);
            bool Clear(Vec3 p) => full.TrueForAll(q => SharedMath.Dist2d(p, q) > APART && SharedMath.Dist2d(KneelsToCuff(world, d, p), q) > BOTH_KNEEL);
            var head = HeadOf(world, d);
            // Which side of him somebody works on, -1 or 1; 0 past his head or his feet, or nowhere near.
            double SideOf(Vec3 q)
            {
                var (x, z) = (q.x - d.pos.x, q.z - d.pos.z);
                var along = x * V8.Sin(head) + z * V8.Cos(head);
                var off = x * V8.Cos(head) - z * V8.Sin(head);
                return Math.Abs(along) > 1 || Math.Abs(off) < 0.3 || Math.Abs(off) > 1.2 ? 0 : Math.Sign(off);
            }
            var lies = d.state == "prone" || d.state == "down";
            // Shoulder to shoulder with a medic is no room to work in, if the other side is free.
            bool Across(Vec3 p) => !lies || full.TrueForAll(q => SideOf(q) == 0 || SideOf(q) != SideOf(KneelsToCuff(world, d, p)));
            // At his feet a hair decides which side the picture takes: that is no side to start from.
            bool Plain(Vec3 p) => !lies || Math.Abs(V8.Sin(EmsCrew.Towards(d.pos, p) - head)) > 0.5;
            var mid = crew.Exists(q => SideOf(q) != 0) && !Plain(o.pos);
            if (Clear(o.pos) && Across(o.pos) && !mid) return null;
            var spot = new List<double> { 1, -1 }.FlatMap(s => new List<double> { 0.5, 0.1, 0.8 }.ConvertAll(
                    k => EmsCrew.Ahead(EmsCrew.Ahead(d.pos, head, k), head + s * Math.PI / 2, 1)))
                .FindAll(p => Free(world, p) && Clear(p) && Reaches(world, d.pos, p))
                .SortJs((a, b) => (Across(a) ? 0 : 99) - (Across(b) ? 0 : 99) + SharedMath.Dist2d(a, o.pos) - SharedMath.Dist2d(b, o.pos)).At(0);
            if (Clear(o.pos) && (spot == null || !Across(spot))) return null;
            // Round whoever lies there, not over them.
            if (spot != null) return RoundPeople(world, o.pos, new List<Vec3> { spot }).At(0) ?? spot;
            return crew.Exists(q => SharedMath.Dist2d(q, d.pos) < 3) ? new Vec3(o.pos) : null;
        }

        /// <summary>Nothing between somebody working at `q` and the one who lies at `p`, such as a counter.</summary>
        public static bool Reaches(World world, Vec3 p, Vec3 q)
        {
            var far = Math.Max(SharedMath.Dist2d(p, q), 0.01);
            var k = Math.Min(1, 0.45 / far);
            return Nav.Walkable(world.level, q, new Vec3 { x = p.x + (q.x - p.x) * k, y = 0, z = p.z + (q.z - p.z) * k });
        }

        /// <summary>Where an officer with nothing left to do there stands back to; null when no medic is at work with them.</summary>
        public static Vec3 OutOfTheWay(World world, Officer o, Vec3 them)
        {
            var e = world.ems;
            var crew = e?.medics.FindAll(m => !m.gone && m.seat == null && SharedMath.Dist2d(m.pos, them) < 6).ConvertAll(m => m.pos);
            if (crew == null || crew.Count == 0) return null;
            // Not through a medic on the way there either: he would only stand against them.
            bool Clear(Vec3 p) => crew.TrueForAll(q => Js.Range<double>(5, (_, i) => (i + 1) / 5.0).TrueForAll(k =>
                V8.Hypot(o.pos.x + (p.x - o.pos.x) * k - q.x, o.pos.z + (p.z - o.pos.z) * k - q.z) > Math.Min(0.7, SharedMath.Dist2d(o.pos, q) - 0.01)));
            var kept = new List<Vec3>(crew);
            if (e.gurney?.visible == true)
            {
                // The stretcher, and the way he is carried to it.
                var g = e.gurney.pos;
                kept.Add(g);
                kept.Add(new Vec3 { x = (g.x + them.x) / 2, y = g.y, z = (g.z + them.z) / 2 });
            }
            // And where the stretcher is going to stand, with whoever pushes it.
            if (e.plan?.push != null && SharedMath.Dist2d(e.plan.push, them) < 5)
            {
                kept.Add(e.plan.push);
                kept.Add(EmsCrew.Ahead(e.plan.push, e.plan.gurneyYaw, EmsCrew.GURNEY_REACH));
            }
            if (SharedMath.Dist2d(o.pos, them) > 2.3 && kept.TrueForAll(q => SharedMath.Dist2d(o.pos, q) > 1.1)) return new Vec3(o.pos);
            return new List<double> { 2.8, 3.6 }.FlatMap(r => Js.Range<Vec3>(16, (_, i) => EmsCrew.Ahead(them, i * Math.PI / 8, r)))
                .FindAll(p => Free(world, p) && Nav.Walkable(world.level, o.pos, p) && kept.TrueForAll(q => SharedMath.Dist2d(p, q) > 1.3) && Clear(p))
                .SortJs((a, b) => SharedMath.Dist2d(a, o.pos) - SharedMath.Dist2d(b, o.pos)).At(0);
        }

        /// <summary>Level with the chest first, then the belly, the shoulder and the thigh; past the head; past the feet.</summary>
        internal static readonly List<double> ALONG = new List<double> { 0.3, 0.05, 0.5, -0.25, -0.5 };

        public static KneelBesideResult KneelBeside(World world, Vec3 p, double head, double from)
        {
            var near = head + (V8.Sin(from - head) >= 0 ? 1 : -1) * (Math.PI / 2);
            var sides = new List<double> { near, near + Math.PI }.FlatMap(
                side => ALONG.ConvertAll(
                    d => new KneelBesideResult {
                        at = EmsCrew.Ahead(EmsCrew.Ahead(p, side, KNEEL), head, d),
                        face = side + Math.PI,
                    }
                )
            );
            var ends = new List<KneelBesideResult> {
                new KneelBesideResult { at = EmsCrew.Ahead(p, head, 1.38), face = head + Math.PI },
                new KneelBesideResult { at = EmsCrew.Ahead(p, head, -1.3), face = head },
            };
            var all = new List<KneelBesideResult>(sides) { Js.Spread(ends) }.FindAll(s => Free(world, s.at));
            var near1 = all.FindAll(s => Reaches(world, p, s.at));
            if (near1.Count > 0) all = near1;
            return (all.Find(s => NobodyAt(world, s.at) && NobodyKneels(world, s.at)) ?? all.At(0)) ?? sides[0];
        }

        /// <summary>Above the head, or, with an officer there, at one shoulder.</summary>
        public static AtHeadResult AtHead(World world, Vec3 p, double head, Vec3 treat)
        {
            var above = new AtHeadResult { to = EmsCrew.Ahead(p, head, 1.38), face = head + Math.PI };
            if (NobodyAt(world, above.to) && Free(world, above.to) && Reaches(world, p, above.to)) return above;
            Vec3 Side(double x) => EmsCrew.SideStep(EmsCrew.Ahead(p, head, 0.5), head, x);
            var spots = new List<Vec3> { Side(KNEEL), Side(-KNEEL) }.SortJs(
                (a, b) => SharedMath.Dist2d(a, treat) - SharedMath.Dist2d(b, treat)
            );
            var to = spots.Find(q => Free(world, q) && NobodyAt(world, q) && Reaches(world, p, q));
            // The other side of a counter is no place to work from: in beside the other medic, then.
            if (to == null && !Reaches(world, p, above.to)) to = EmsCrew.Ahead(treat, head, -0.75);
            return to != null
                ? new AtHeadResult {
                    to = to,
                    face = V8.Atan2(p.x + V8.Sin(head) * 0.7 - to.x, p.z + V8.Cos(head) * 0.7 - to.z),
                }
                : above;
        }

        /// <summary>Points all over somebody lying down, their arms included.</summary>
        internal static List<XZ> BodyPoints(World world, string id)
        {
            var rd = EmsPatient.SuspectOf(world, id)?.ragdoll ?? world.bodies?[id]?.rd;
            if (rd != null)
                return Js.Range<XZ>(
                    (double)rd.pos.Length / 3,
                    (_, i) => new XZ { x = rd.pos[(int)(i * 3)], z = rd.pos[(int)(i * 3 + 2)] }
                );
            var who = (ICivilianOrDriver)EmsPatient.SuspectOf(world, id) ?? EmsPatient.CivOf(world, id);
            if (who == null) return CotPath.LyingAbout(world);
            var s = SkeletonRules.ForwardKinematics(who.pose, who.pos, who.yaw);
            var hips = s.hips.p;
            var neck = s.neck.p;
            // The rig stops at the neck: the head is a hand and a half further on.
            var top = new XZ { x = neck.x + (neck.x - hips.x) * 0.55, z = neck.z + (neck.z - hips.z) * 0.55 };
            var lines = new List<List<XZ>> {
                new List<XZ> { hips, neck },
                new List<XZ> { neck, top },
                new List<XZ> { s.shoulderL.p, s.elbowL.p },
                new List<XZ> { s.elbowL.p, s.handL.p },
                new List<XZ> { s.shoulderR.p, s.elbowR.p },
                new List<XZ> { s.elbowR.p, s.handR.p },
                new List<XZ> { s.hipL.p, s.kneeL.p },
                new List<XZ> { s.kneeL.p, s.footL.p },
                new List<XZ> { s.hipR.p, s.kneeR.p },
                new List<XZ> { s.kneeR.p, s.footR.p },
            };
            return lines.FlatMap(
                pair =>
                {
                    var a = pair.At(0);
                    var b = pair.At(1);
                    return new List<double> { 0, 0.5, 1 }.ConvertAll(
                        k => new XZ { x = a.x + (b.x - a.x) * k, z = a.z + (b.z - a.z) * k }
                    );
                }
            );
        }

        /// <summary>Where the open bag goes: within the medic's reach, on bare floor.</summary>
        public static Vec3 BagSpot(World world, Medic m, string id)
        {
            var them = BodyPoints(world, id);
            double Room(Vec3 q) =>
                Js.Min(
                    new List<double> { Js.Spread(them.ConvertAll(
                        b => V8.Hypot(b.x - q.x, b.z - q.z) - 0.42
                    )), Js.Spread(world.officers.ConvertAll(
                        o => o.away == true ? 9 : SharedMath.Dist2d(o.pos, q) - 0.4
                    )), EmsCrew.Standable(world, q) ? 9 : -0.2 }
                );
            Vec3 At(double x, double z) => EmsCrew.SideStep(EmsCrew.Ahead(m.pos, m.yaw, z), m.yaw, x);
            var spots = new List<Vec3> {
                At(0.55, -0.1),
                At(-0.55, -0.1),
                At(0.6, -0.4),
                At(-0.6, -0.4),
                At(0.25, -0.7),
                At(-0.25, -0.7),
                At(0, -0.85),
            };
            return spots.Find(q => Room(q) >= 0) ?? spots.Reduce((a, b) => Room(b) > Room(a) ? b : a);
        }

        /// <summary>Everybody on the ground: points along the middle of them, and the corners to go round them by.</summary>
        internal static List<LengthsResult> Lengths(World world)
        {
            var ids = new List<string> {
                Js.Spread(new List<Driver> {
                    world.driver,
                    Js.Spread(world.extras),
                }.Map((_, i) => Js.Truthy(i) ? $"extra{Js.Str(i)}" : "driver")),
                Js.Spread(world.civilians.ConvertAll(c => c.id)),
            };
            return ids.FlatMap(
                id =>
                {
                    var away = Js.Let(world.ems?.taken?.Contains(id), out var t1) == true ? t1 : world.ems?.held == true ? world.ems.patient == id : (bool?)null;
                    if (away == true || !EmsPatient.Lying(world, id)) return new List<LengthsResult>();
                    var p = EmsPatient.PatientPos(world, id);
                    var head = EmsPatient.HeadDir(world, id);
                    var pts = new List<double> {
                        -0.75,
                        -0.5,
                        -0.25,
                        0,
                        0.25,
                        0.5,
                        0.75,
                    }.ConvertAll(d => EmsCrew.Ahead(p, head, d));
                    var round = new List<double> { 1.2, 0.3, -0.4, -1.2 }.FlatMap(
                        d => new List<double> { KNEEL, -KNEEL }.ConvertAll(
                            x => EmsCrew.SideStep(EmsCrew.Ahead(p, head, d), head, x)
                        )
                    );
                    return new List<LengthsResult> { new LengthsResult { pts = pts, round = round } };
                }
            );
        }

        internal static double OffLine(Vec3 p, Vec3 a, Vec3 b)
        {
            var dx = b.x - a.x;
            var dz = b.z - a.z;
            var k = Math.Max(0, Math.Min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / Js.Or(dx * dx + dz * dz, 1)));
            return V8.Hypot(p.x - a.x - dx * k, p.z - a.z - dz * k);
        }

        /// <summary>The same way, but round whoever lies across it, if there is room to.</summary>
        public static List<Vec3> RoundPeople(World world, Vec3 from, List<Vec3> way)
        {
            var path = new List<Vec3> { from, Js.Spread(way) };
            foreach (var item in Lengths(world))
            {
                var pts = item.pts;
                var round = item.round;
                bool Over(Vec3 a, Vec3 b) => pts.Exists(p => OffLine(p, a, b) < EmsCrew.RADIUS);
                double first = path.IndexWhere((b, i) => i > 0 && Over(path[(int)(i - 1)], b));
                if (first < 0) continue;
                // From the last corner clear of them to the first one clear of them again.
                var i1 = first - 1;
                while (i1 > 0 && Over(path[(int)i1], path[(int)i1])) i1--;
                double j = path.Count - 1;
                while (j > first && !Over(path[(int)(j - 1)], path[(int)j])) j--;
                while (j < path.Count - 1 && Over(path[(int)j], path[(int)j])) j++;
                var via = Corners(world, path[(int)i1], path[(int)j], round, Over);
                if (via != null)
                    path = new List<Vec3>(path.Slice(0, i1 + 1)) { Js.Spread(via), Js.Spread(path.Slice(j)) };
            }
            return path.Slice(1);
        }

        /// <summary>The shortest way from `a` to `b` by some of these corners.</summary>
        internal static List<Vec3> Corners(World world, Vec3 a, Vec3 b, List<Vec3> round, Func<Vec3, Vec3, bool> over)
        {
            var nodes = new List<Vec3> { a, Js.Spread(round.FindAll(q => EmsCrew.Standable(world, q))), b };
            // An officer stood in the only gap: it is a step over their legs, then.
            bool InWay(Vec3 p, Vec3 q) => world.officers.Exists(o => o.away != true && OffLine(o.pos, p, q) < 0.5);
            var cost = nodes.Map((_, i) => Js.Truthy(i) ? double.PositiveInfinity : 0);
            var by = nodes.ConvertAll(_1 => (double)-1);
            var left = new JsSet<double>(nodes.Places());
            while (left.Count != 0)
            {
                var i = new List<double>(left).Reduce((x, y) => cost[(int)y] < cost[(int)x] ? y : x);
                left.Delete(i);
                if (cost.At(i) == double.PositiveInfinity) return null;
                if (i == nodes.Count - 1) break;
                foreach (var k in left)
                {
                    var p = nodes[(int)i];
                    var q = nodes[(int)k];
                    var c = cost[(int)i] + SharedMath.Dist2d(p, q);
                    if (c >= cost[(int)k] || over(p, q) || InWay(p, q) || !Nav.Walkable(world.level, p, q)) continue;
                    cost.Put(k, c);
                    by.Put(k, i);
                }
            }
            var @out = new List<Vec3>();
            for (double k = by.FromEnd(1).Value; k > 0; k = by[(int)k]) @out.Insert(0, new Vec3(nodes[(int)k]));
            return @out;
        }
    }
}
