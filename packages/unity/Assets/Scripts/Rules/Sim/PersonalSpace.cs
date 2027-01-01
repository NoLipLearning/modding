// From packages/sim/src/personalSpace.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Placed
    {
        public Vec3 pos;
        public double yaw;
        public List<Vec3> path;
        public IPlacedStage stage;
    }

    public sealed partial class PlacedStage
    {
        public string body;
        public object move;
    }

    public sealed partial class Upright
    {
        public string id;
        public Vec3 pos;
        public bool? @fixed;
    }

    public sealed partial class CarDoor
    {
        public double x;
        public double z;
        public double w;
        public double open;
    }

    public static class PersonalSpace
    {
        /// <summary>Two people with these big heads stand at least this far apart (m), or they are inside each other.</summary>
        public const double ELBOW_ROOM = 0.7;

        /// <summary>
        /// Where somebody new can stand: at `p`, or, when somebody already does, the nearest spot next to them. (Two
        /// walk-ons on one call used to be put on the very same spot, one inside the other: Eric, Dec 24.)
        /// </summary>
        public static Vec3 FreeSpot(World world, Vec3 p, List<Vec3> taken)
        {
            bool Free(Vec3 q) => taken.TrueForAll(o => V8.Hypot(o.x - q.x, o.z - q.z) >= ELBOW_ROOM);
            if (Free(p)) return new Vec3(p);
            foreach (var far in new List<double> { 0.85, 1.2, 1.7 })
            {
                for (int i = 0; i < 12; i++)
                {
                    var a = i * Math.PI / 6;
                    var q = new Vec3(p) { x = p.x + V8.Sin(a) * far, z = p.z + V8.Cos(a) * far };
                    if (Free(q) && Nav.Walkable(world.level, p, q)) return q;
                }
            }
            return new Vec3(p);
        }

        /// <summary>How fast they make room for each other (m/s): a quick step aside.</summary>
        internal const double ASIDE = 2;

        /// <summary>Two people on their feet who got too close each step aside, unless there is a wall there.</summary>
        public static void MakeRoom(World world, Vec3 a, Vec3 b, double? roomGiven = null)
        {
            double room = roomGiven ?? ELBOW_ROOM;
            var dx = b.x - a.x;
            var dz = b.z - a.z;
            var d = V8.Hypot(dx, dz);
            if (d >= room) return;
            if (d < 0.01) (dx, dz, d) = (1, 0, 1);
            var step = Math.Min((room - V8.Hypot(b.x - a.x, b.z - a.z)) / 2, ASIDE * Types.DT);
            foreach (var (p, k) in new List<(Vec3, double)> { (a, -step / d), (b, step / d) })
            {
                var to = new Vec3 { x = p.x + dx * k, y = p.y, z = p.z + dz * k };
                if (Nav.Walkable(world.level, p, to))
                {
                    p.x = to.x;
                    p.z = to.z;
                }
            }
        }

        /// <summary>How much room somebody takes up on the floor (m), and how far from the hips a lying body still is one.</summary>
        internal const double BODY = 0.26;

        internal const double LYING = 0.55;

        /// <summary>Sitting, lying or leaning on it because the call has them there.</summary>
        internal static readonly List<string> ON_IT = new List<string> {
            "sit",
            "slouch",
            "sitForward",
            "sitCross",
            "lean",
            "leanOver",
            "lie",
            "sitFloor",
        };

        internal static bool Inside(IAabb s, double x, double z, double r) =>
            x > s.minX - r
            && x < s.maxX + r
            && z > s.minZ - r
            && z < s.maxZ + r;

        /// <summary>The way out of the furniture somebody is standing in: the side they face, if there is room for them there.</summary>
        internal static XZ WayOut(List<IAabb> solids, Vec3 p, double yaw)
        {
            var s = solids.Find(b => Inside(b, p.x, p.z, 0));
            if (s == null) return null;
            var r = BODY + 0.02;
            XZ best = null;
            var least = double.PositiveInfinity;
            foreach (var item in new List<List<double>> {
                new List<double> { s.minX - r, p.z },
                new List<double> { s.maxX + r, p.z },
                new List<double> { p.x, s.minZ - r },
                new List<double> { p.x, s.maxZ + r },
            })
            {
                var x = item[0];
                var z = item[1];
                if (solids.Exists(b => Inside(b, x, z, BODY))) continue;
                var far = V8.Hypot(x - p.x, z - p.z);
                var cost = far - 0.6 * (((x - p.x) * V8.Sin(yaw) + (z - p.z) * V8.Cos(yaw)) / Js.Or(far, 1));
                if (cost < least) (least, best) = (cost, new XZ { x = x, z = z });
            }
            return best;
        }

        /// <summary>People stand outside the edges a player is kept in: on a neighbour's side of a wall, say.</summary>
        public static readonly IAabb ANYWHERE = new Aabb {
            minX = -double.PositiveInfinity,
            maxX = double.PositiveInfinity,
            minZ = -double.PositiveInfinity,
            maxZ = double.PositiveInfinity,
        };

        /// <summary>
        /// Nobody stands, kneels or lies in a wall, a table or the sofa they just got up from: whoever does takes a
        /// quick step out of it (Eric, Dec 24). Walking people already go round things; this is for the ones who are
        /// put somewhere, get up, or go down where they are. Straight there on the first tick of a call.
        /// </summary>
        internal static void StepOut(World world, IPlaced p, bool lying)
        {
            if (p.pos.y < -1 || Js.Truthy(p.stage?.move)) return;
            var near = ColliderGrid.SolidsNearPoint(StopCar.GeometryNow(world).solids, p.pos.x, p.pos.z, 1.2);
            if (near.Count == 0) return;
            var to = WayOut(near, p.pos, p.yaw);
            if (to == null)
            {
                // Beside it, but too close; a body on the floor is long.
                var sx = V8.Sin(p.yaw) * LYING;
                var cx = V8.Cos(p.yaw) * LYING;
                to = new XZ { x = p.pos.x, z = p.pos.z };
                foreach (var k in lying ? new List<double> { 0, 1, -1 } : new List<double> { 0 })
                {
                    var at = new Vec3 { x = p.pos.x + sx * k, y = 0, z = p.pos.z + cx * k };
                    var @out = new Vec3(at);
                    Player.Collide(@out, BODY, near, ANYWHERE);
                    to.x += @out.x - at.x;
                    to.z += @out.z - at.z;
                }
                // Out of one thing and into the next: better left where they are.
                if (near.Exists(b => Inside(b, to.x, to.z, BODY - 0.02))) return;
            }
            var dx = to.x - p.pos.x;
            var dz = to.z - p.pos.z;
            var d = V8.Hypot(dx, dz);
            if (d < 0.005) return;
            var k1 = world.tick <= 1 ? 1 : Math.Min(1, ASIDE * Types.DT / d);
            p.pos.x += dx * k1;
            p.pos.z += dz * k1;
        }

        /// <summary>
        /// Standing about and able to step aside, or scared on the floor and able to shuffle (Dec 26: a man on his knees
        /// in the bar's back door was walked through); and how much room (m) they give: seen coming, so early.
        /// </summary>
        internal static readonly List<string> ON_FEET = new List<string> {
            "idle",
            "handsUp",
            "film",
            "argue",
            "cower",
            "kneel",
        };

        internal const double BY = 1;

        /// <summary>
        /// Whoever stands about in a doorway steps aside for the ones on their way out: in the bar fight two patrons
        /// left through the lawyer who had just walked in by that door (Dec 24). Only the one standing moves.
        /// </summary>
        internal static void LetBy(World world)
        {
            var here = world.civilians.FindAll(
                // (The crowd's own rules keep its people apart, here and below: Mobs.cs.)
                c => c.mob == null
                && c.state != "gone"
                && c.state != "down"
                && world.bodies?[c.id] == null
            );
            foreach (var c in here.Each())
            {
                if (c.path.Count != 0
                    || c.fighter != null
                    || c.stage?.move != null
                    || !ON_FEET.Contains(c.state)
                    || Ems.OnGurney(world, c.id))
                    continue;
                if (ON_IT.Contains(c.stage?.body ?? "")) continue;
                foreach (var o in here.Each())
                    if (o.path.Count != 0 && (o.goal == "leave" || o.goal == "flee") && Math.Abs(o.pos.y - c.pos.y) < 1)
                        StepAside(world, c.pos, o.pos, o.path[0]);
            }
        }

        /// <summary>
        /// Out of the line somebody walks, to the side they are already on: pushed straight away from them they only
        /// went ahead of them through the door, slower, and were walked through. No room either side: straight away.
        /// </summary>
        internal static void StepAside(World world, Vec3 p, Vec3 from, Vec3 to)
        {
            var dx = to.x - from.x;
            var dz = to.z - from.z;
            var l = V8.Hypot(dx, dz);
            var px = p.x - from.x;
            var pz = p.z - from.z;
            if (V8.Hypot(px, pz) >= BY) return;
            var off = l > 0.01 ? (px * dz - pz * dx) / l : BY;
            if (l > 0.01 && Math.Abs(off) < ELBOW_ROOM && px * dx + pz * dz > 0)
            {
                foreach (var side in off < 0 ? new List<double> { -1, 1 } : new List<double> { 1, -1 })
                {
                    var k = side * ASIDE * Types.DT / l;
                    var q = new Vec3 { x = p.x + dz * k, y = p.y, z = p.z - dx * k };
                    if (!Nav.Walkable(world.level, p, q)) continue;
                    p.x = q.x;
                    p.z = q.z;
                    return;
                }
            }
            MakeRoom(world, p, new Vec3(from), BY);
        }

        /// <summary>Nearer than this (m) and two people on their feet are in each other.</summary>
        internal const double IN_EACH_OTHER = 0.5;

        /// <summary>How fast they get round each other (m/s), and how long (s) they try before one squeezes past after all.</summary>
        internal const double ROUND = 1.6;

        internal const double SQUEEZE_S = 2.5;

        /// <summary>Everybody on their feet who can step aside, and (`fixed`) those with their hands full, to be walked round.</summary>
        internal static List<Upright> Upright(World world)
        {
            var @out = new List<Upright>();
            bool Near(Vec3 p) => p.y > -1;
            new List<Driver> { world.driver, Js.Spread(world.extras) }.ForAll(
                (d, i) =>
                {
                    var id = Js.Truthy(i) ? $"extra{Js.Str(i)}" : "driver";
                    if (d.ragdoll != null
                        || d.loaded == true
                        || d.hp <= 0
                        || Js.Truthy(d.brawl)
                        || d.stage?.move != null
                        || Ems.OnGurney(world, id))
                        return;
                    if (!new List<string> { "standing", "hands_up", "kneeling", "flee" }.Contains(d.state)
                        || !Near(d.pos))
                        return;
                    var put = Js.Let(d.state == "kneeling", out var t1) ? t1 : d.stage?.busy == true ? ON_IT.Contains(
                        d.stage.body
                    ) : (bool?)null;
                    @out.Add(new Upright { id = id, pos = d.pos, @fixed = put == true ? true : (bool?)null });
                }
            );
            foreach (var c in world.civilians.Each())
            {
                if (c.state == "gone"
                    || c.state == "down"
                    || c.fighter != null
                    || c.mob != null
                    || c.stage?.move != null
                    || !Near(c.pos))
                    continue;
                if (world.bodies?[c.id] != null || Ems.OnGurney(world, c.id)) continue;
                var put = c.state == "idle"
                && ON_IT.Contains(c.stage?.body ?? "");
                @out.Add(new Upright { id = c.id, pos = c.pos, @fixed = put ? true : (bool?)null });
            }
            world.ems?.medics.ForAll(
                (m, i) =>
                {
                    if (m.gone
                        || m.seat != null
                        || Js.Truthy(m.up)
                        || m.down == true
                        || m.hop != null
                        || world.ems.lift != null)
                        return;
                    var full = m.busy == true
                    || i == 1
                    && world.ems.grip;
                    @out.Add(
                        new Upright { id = $"medic:{Js.Str(i)}", pos = m.pos, @fixed = full ? true : (bool?)null }
                    );
                }
            );
            return @out;
        }

        /// <summary>
        /// Nobody walks into anybody: what of their step goes into the other one is turned into a step round them,
        /// and two who are in each other already part. Where there is no room to get round (a narrow hallway), one
        /// waits, and squeezes past in the end. The same for suspects, bystanders and medics (the animation test).
        /// </summary>
        internal static void KeepApart(World world)
        {
            var here = Upright(world);
            var was = world.stood ?? new Table<XZ>();
            var tight = new Table<double?>();
            here.ForAll(
                (a, n) =>
                {
                    foreach (var b in here.Slice(n + 1))
                    {
                        var dx = b.pos.x - a.pos.x;
                        var dz = b.pos.z - a.pos.z;
                        var d = V8.Hypot(dx, dz);
                        if (d >= IN_EACH_OTHER || d < 0.001 || Math.Abs(a.pos.y - b.pos.y) > 1) continue;
                        var key = $"{a.id} {b.id}";
                        var since = tight[key] = world.tight?[key] ?? world.t;
                        var ux = dx / d;
                        var uz = dz / d;
                        if (world.t - since.Value < SQUEEZE_S)
                        {
                            foreach (var (p, k) in new List<(Upright, double)> { (a, 1d), (b, (double)-1) })
                            {
                                var from = was[p.id];
                                if (from == null || p.@fixed == true) continue;
                                var vx = p.pos.x - from.x;
                                var vz = p.pos.z - from.z;
                                var into = (vx * ux + vz * uz) * k;
                                // Somewhere else all at once: put there, not walked.
                                if (into <= 0 || V8.Hypot(vx, vz) > 0.4) continue;
                                var back = new Vec3(p.pos) { x = p.pos.x - ux * k * into, z = p.pos.z - uz * k * into };
                                // Round them, on the side they are already going to; dead ahead, both keep right.
                                double side = (vx * uz - vz * ux) * k < -0.002 ? -1 : 1;
                                var step = Math.Min(into, ROUND * Types.DT);
                                var to = new List<double> { side, -side }.ConvertAll(
                                    s => new Vec3(back) {
                                        x = back.x + uz * k * s * step,
                                        z = back.z - ux * k * s * step,
                                    }
                                ).Find(q => Nav.Walkable(world.level, back, q));
                                var at = to ?? back;
                                if (at == back && !Nav.Walkable(world.level, from, back)) continue;
                                p.pos.x = at.x;
                                p.pos.z = at.z;
                            }
                        }
                        if (a.@fixed == true && b.@fixed == true) continue;
                        // Whoever has their hands full stays put: the other one makes all the room.
                        if (a.@fixed == true) MakeRoom(world, b.pos, new Vec3(a.pos), IN_EACH_OTHER);
                        else if (b.@fixed == true) MakeRoom(world, a.pos, new Vec3(b.pos), IN_EACH_OTHER);
                        else MakeRoom(world, a.pos, b.pos, IN_EACH_OTHER);
                    }
                }
            );
            if (tight.Keys().Count != 0) world.tight = tight;
            else world.tight = null;
            world.stood = new Table<XZ>(here.ConvertAll(p => (p.id, new XZ { x = p.pos.x, z = p.pos.z })));
        }

        /// <summary>The stopped car's front door: its hinge, how long it is, and from which angle it is open (car.ts draws it).</summary>
        internal static readonly CarDoor CAR_DOOR = new CarDoor { x = 0.93, z = 0.85, w = 1.15, open = -0.3 };

        /// <summary>How near (m) to the open door somebody may stand.</summary>
        internal const double BY_DOOR = 0.08;

        /// <summary>From the hinge to the edge of that door while it stands open.</summary>
        public static List<Vec3> OpenCarDoor(World world)
        {
            var a = world.driver.doorAngle;
            if (a > CAR_DOOR.open) return null;
            var still = Points.ParkedCar(world);
            var car = StopCar.StopCar_(world) ?? (still != null ? new Vehicle {
                pos = still.pos,
                yaw = still.rotY ?? 0,
            } : null);
            if (car == null) return null;
            Vec3 At(double x, double z) => VehicleRules.CarPoint(car, new XZ { x = x, z = z });
            var x1 = CAR_DOOR.x - V8.Sin(a) * CAR_DOOR.w;
            var z1 = CAR_DOOR.z - V8.Cos(a) * CAR_DOOR.w;
            return new List<Vec3> { At(CAR_DOOR.x, CAR_DOOR.z), At(x1, z1) };
        }

        /// <summary>
        /// On their way to the other side of the open door: along it to its free edge, and round that. True when they
        /// were in its way. Straight off it alone, they walked against it until somebody shut it.
        /// </summary>
        internal static bool RoundCarDoor(World world, IPlaced p, List<Vec3> pair)
        {
            var to = p.path?.At(0);
            if (to == null) return false;
            var l = V8.Hypot(pair[1].x - pair[0].x, pair[1].z - pair[0].z);
            var ex = (pair[1].x - pair[0].x) / l;
            var ez = (pair[1].z - pair[0].z) / l;
            // How far along the door from its hinge, and how far off it.
            List<double> At(Vec3 q)
            {
                var x = q.x - pair[0].x;
                var z = q.z - pair[0].z;
                return new List<double> { x * ex + z * ez, x * ez - z * ex };
            }
            var part1 = At(p.pos);
            var u = part1[0];
            var off = part1[1];
            var part2 = At(to);
            var u1 = part2[0];
            var off1 = part2[1];
            if (off * off1 >= 0) return false;
            var through = u + (u1 - u) * off / (off - off1);
            if (Math.Abs(off) > BODY + 0.02 || u < -BODY || through < 0 || through > l + BODY) return false;
            double side = off < 0 ? -1 : 1;
            // Out along the door while beside it, then across past its edge.
            var part3 = u < l + BODY
                ? new List<object> { 1d, u < l ? BODY - Math.Abs(off) : 0 }
                : new List<object> { 0d, (double)-1 };
            var along = part3[0];
            var across = part3[1];
            var k = ASIDE * Types.DT;
            var n = (double)across < 0 ? -k : Math.Min(k, (double)across);
            var q1 = new Vec3(p.pos) {
                x = p.pos.x + ex * (double)along * k + ez * n * side,
                z = p.pos.z + ez * (double)along * k - ex * n * side,
            };
            if (ColliderGrid.SolidsNearPoint(
                    StopCar.GeometryNow(world).solids,
                    q1.x,
                    q1.z,
                    1
                ).Exists(s => Inside(s, q1.x, q1.z, BODY)))
                return false;
            p.pos.x = q1.x;
            p.pos.z = q1.z;
            return true;
        }

        /// <summary>Out of that door, and nobody lies down through it: a quick step to the side of it they are on.</summary>
        internal static void OffCarDoor(World world, IPlaced p, bool lying)
        {
            var door = OpenCarDoor(world);
            if (door == null || Js.Truthy(p.stage?.move)) return;
            if (!lying && RoundCarDoor(world, p, door)) return;
            var a = door[0];
            var b = door[1];
            var lx = b.x - a.x;
            var lz = b.z - a.z;
            var l2 = lx * lx + lz * lz;
            if (V8.Hypot(p.pos.x - a.x, p.pos.z - a.z) > 2.5) return;
            // Which side of the panel most of them is on.
            var l = Math.Sqrt(l2);
            var nx = lz / l;
            var nz = -lx / l;
            double side = (p.pos.x - a.x) * nx + (p.pos.z - a.z) * nz < 0 ? -1 : 1;
            // On their feet they may stand right by it, as whoever just got out does.
            var room = lying ? BODY : BY_DOOR;
            double deep = 0;
            foreach (var k in lying ? new List<double> { 0, 0.5, 1, -0.5, -1 } : new List<double> { 0 })
            {
                var x = p.pos.x + V8.Sin(p.yaw) * LYING * k - a.x;
                var z = p.pos.z + V8.Cos(p.yaw) * LYING * k - a.z;
                var t = (x * lx + z * lz) / l2;
                if (t < -0.15 || t > 1.15) continue;
                deep = Math.Max(deep, room - (x * nx + z * nz) * side);
            }
            if (deep <= 0) return;
            var far = Math.Min(deep, ASIDE * Types.DT) * side;
            var near = ColliderGrid.SolidsNearPoint(StopCar.GeometryNow(world).solids, p.pos.x, p.pos.z, 1);
            // Straight off it; the car in the way there: along the car, or away from it.
            foreach (var item in new List<List<double>> {
                new List<double> { nx, nz },
                new List<double> { nx - lx / l, nz - lz / l },
                new List<double> { nx + lx / l, nz + lz / l },
            })
            {
                var x = item[0];
                var z = item[1];
                var to = new Vec3(p.pos) { x = p.pos.x + x * far, z = p.pos.z + z * far };
                if (near.Exists(s => Inside(s, to.x, to.z, BODY))) continue;
                p.pos.x = to.x;
                p.pos.z = to.z;
                return;
            }
        }

        internal static readonly List<string> FLOORED = new List<string> { "prone", "cuffed" };

        public static void StandClear(World world)
        {
            LetBy(world);
            if (world.incident.real == null) KeepApart(world);
            foreach (var m in world.ems?.medics ?? new List<Medic>())
                if (m.path.Count != 0
                    && !m.gone
                    && m.seat == null
                    && !Js.Truthy(m.up)
                    && m.down != true
                    && m.hop == null)
                    OffCarDoor(world, m, false);
            foreach (var c in world.civilians.Each())
            {
                if (c.fighter != null
                    || c.mob != null
                    || c.state == "gone"
                    || c.state == "down"
                    || world.bodies?[c.id] != null
                    || Ems.OnGurney(world, c.id))
                    continue;
                if (c.path.Count != 0)
                {
                    OffCarDoor(world, c, false);
                    continue;
                }
                if (c.state == "idle" && ON_IT.Contains(c.stage?.body ?? "")) continue;
                StepOut(world, c, false);
                OffCarDoor(world, c, false);
            }
            foreach (var (k, d) in new List<Driver> { world.driver, Js.Spread(world.extras) }.Entries())
            {
                if (Ems.OnGurney(world, Js.Truthy(k) ? $"extra{Js.Str(k)}" : "driver")) continue;
                if (d.ragdoll != null
                    || d.loaded == true
                    || d.state == "in_car"
                    || d.state == "exiting"
                    || d.state == "down")
                    continue;
                if (d.state == "standing" && ON_IT.Contains(d.stage?.body ?? "")) continue;
                var flat = FLOORED.Contains(d.state)
                && d.onFeet != true;
                StepOut(world, d, flat);
                // Reaching in, the door is right where they want to be.
                if (d.state != "reaching") OffCarDoor(world, d, flat);
            }
        }
    }
}
