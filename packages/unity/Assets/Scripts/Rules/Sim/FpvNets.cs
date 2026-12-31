// From packages/sim/src/fpvNets.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>
    /// The net launcher under the drone. A net flies where the camera points and opens in the air. Whoever it lands on
    /// mostly runs on in it and has it off over their head a few seconds later. Now and then it takes them off their feet:
    /// a loose fall, thrashing about under it, and the other one comes back to pull them out. Both at once wins it. Nets come back by flying close: every third pass loads one.
    /// </summary>
    public sealed partial class NetShot
    {
        public Vec3 pos;
        public Vec3 vel;
        public double at;
    }

    public static class FpvNets
    {
        public const double NET_MAX = 4;

        public const double NET_START = 1;

        /// <summary>Close passes it takes to load another: one more with two officers, two more from three up.</summary>
        internal const double NET_EVERY = 3;

        public static double NetEvery(double wing) => NET_EVERY + Math.Min(2, wing);

        /// <summary>Seconds somebody needs to get out from under one alone.</summary>
        internal const double ALONE_S = 10;

        /// <summary>How often it takes somebody down. The rest of the time they keep running.</summary>
        internal const double FALLS = 0.25;

        /// <summary>The other one is this long gone before it sinks in, and comes back (seconds after the catch).</summary>
        internal static readonly double MISSED_S = FpvNetActs.TANGLE_S + 1.3;

        /// <summary>Each drone past the first takes this much off the time they run on in one.</summary>
        internal const double NET_HURRY = 0.15;

        internal const double SPEED = 21;

        internal const double OPEN_S = 0.22;

        internal const double EVERY_S = 0.7;

        /// <summary>How long one takes to come down once it is off somebody.</summary>
        internal const double SHED_S = 1.3;

        /// <summary>0 (a bundle) to 1 (all of it, 1.2 m to each side).</summary>
        public static double NetOpen(World world, NetShot n) => SharedMath.Clamp((world.t - n.at) / OPEN_S, 0, 1);

        /// <summary>Where it goes: where the camera points, with a helping hand toward a runner who is nearly in the middle.</summary>
        internal static Vec3 AimOf(World world, Fpv f)
        {
            var c = V8.Cos(f.pitch);
            var dir = new Vec3 { x = -V8.Sin(f.yaw) * c, y = V8.Sin(f.pitch), z = -V8.Cos(f.yaw) * c };
            var best = 0.955;
            var to = dir;
            foreach (var i in new List<double> { 0, 1 })
            {
                var d = FpvRules.Who(world, i);
                if (f.runners[(int)i].@out || Js.Truthy(f.runners[(int)i].net)) continue;
                var far = V8.Hypot(d.pos.x - f.pos.x, d.pos.z - f.pos.z);
                if (far > 24) continue;
                var t = far / SPEED;
                // Ahead of them by as long as it flies, and up a little for the drop.
                var p = new Vec3 {
                    x = d.pos.x + (d.pos.x - d.prevPos.x) / Types.DT * t - f.pos.x,
                    y = d.pos.y + 0.9 + 2 * t * t - f.pos.y,
                    z = d.pos.z + (d.pos.z - d.prevPos.z) / Types.DT * t - f.pos.z,
                };
                var l = Js.Or(V8.Hypot(p.x, p.y, p.z), 1);
                var dot = (p.x * dir.x + p.y * dir.y + p.z * dir.z) / l;
                if (dot > best) (best, to) = (dot, new Vec3 { x = p.x / l, y = p.y / l, z = p.z / l });
            }
            return to;
        }

        internal static void Shoot(World world, Fpv f)
        {
            var dir = AimOf(world, f);
            f.ammo--;
            f.shotAt = world.t;
            f.nets.Add(
                new NetShot {
                    pos = new Vec3 {
                        x = f.pos.x + dir.x * 0.3,
                        y = f.pos.y + dir.y * 0.3 - 0.1,
                        z = f.pos.z + dir.z * 0.3,
                    },
                    vel = new Vec3 { x = dir.x * SPEED, y = dir.y * SPEED, z = dir.z * SPEED },
                    at = world.t,
                }
            );
            // It kicks: the nose comes up and it is pushed back.
            f.vel.x -= dir.x * 2.4;
            f.vel.z -= dir.z * 2.4;
            f.tilt.f -= 0.35;
            world.events.Add(new SimEvent { t = world.t, type = "fpvNet", at = new Vec3(f.pos), left = f.ammo });
        }

        /// <summary>With more drones after them they have less time to stand about in one.</summary>
        internal static double Hurry(World world) => 1 - NET_HURRY * FpvRules.Wingmen(world);

        internal static void Caught(World world, Fpv f, double i)
        {
            var r = f.runners[(int)i];
            var other = f.runners[(int)(1 - i)];
            r.net = world.t;
            r.pulls = 0;
            r.fit = Math.Floor(FpvDice.Roll(f) * 4);
            f.caught++;
            f.score += 250;
            r.panic = 1;
            FpvRules.Drop(world, i);
            FpvRules.Drop(world, i);
            world.events.Add(
                new SimEvent {
                    t = world.t,
                    type = "fpvNet",
                    at = new Vec3(FpvRules.Who(world, i).pos),
                    left = f.ammo,
                    si = i,
                }
            );
            // Somebody halfway up again goes back down under it.
            if (r.mode == "fallen")
            {
                if (FpvRules.Who(world, i).state != "prone") FpvRules.Trip(world, i);
            }
            else if (Js.Truthy(other.net) || other.@out || FpvDice.Roll(f) < FALLS)
                FpvRules.Mode(world, r, "tangle", ALONE_S);
            else FpvRules.Mode(world, r, "netrun", (FpvNetActs.NETRUN_S + FpvDice.Roll(f)) * Hurry(world));
            if (!FpvNetActs.RunsInNet(r.mode)) r.until = world.t + ALONE_S;
            FpvRules.Yell(world, i, "netted", true);
            if (Js.Truthy(other.net) || other.@out)
            {
                // That is both of them: the one still running in theirs goes down as well.
                if (FpvNetActs.RunsInNet(other.mode)) FpvRules.Mode(world, other, "tangle", ALONE_S);
                FpvRules.Finish(world, f, "netted");
                return;
            }
            other.goal = null;
            var lines = world.incident.fpv.net;
            DialogueFloor.Say(
                world,
                new Line { type = "speak", who = "officer", text = lines[(int)((f.caught - 1) % lines.Count)] },
                new SayOpts { how = "remark" }
            );
        }

        /// <summary>The net on `i` comes off: `by` themselves (-1), or it goes with whoever pulled at it, over their head (`on`).</summary>
        public static void FreeNet(World world, double i, double by = -1, bool on = false)
        {
            var f = world.fpv;
            var r = f.runners[(int)i];
            if (!Js.Truthy(r.net)) return;
            var ran = FpvNetActs.RunsInNet(r.mode);
            if (r.mode == "tangle" || ran) FpvRules.Mode(world, r, "run", 0);
            DropShed(world, f);
            var at = FpvRules.Who(world, i).pos;
            r.net = 0;
            r.until = world.t;
            r.safe = world.t + 2;
            // Thrown off to one side, back over the shoulder of somebody running, or past whoever pulled.
            var a = ran ? FpvRules.Who(world, i).yaw + Math.PI : FpvDice.Roll(f) * 6.28;
            var far = ran ? 0.6 : 0.9;
            var to = new Vec3 { x = at.x + V8.Sin(a) * far, y = 0, z = at.z + V8.Cos(a) * far };
            if (by >= 0)
            {
                var h = FpvRules.Who(world, by).pos;
                var l = Js.Or(SharedMath.Dist2d(h, at), 1);
                to = new Vec3 { x = h.x + (h.x - at.x) / l * 1.3, y = 0, z = h.z + (h.z - at.z) / l * 1.3 };
            }
            to.y = SharedTerrain.HeightAt(world.level, to.x, to.z);
            f.shed = new FpvShed {
                at = world.t,
                until = world.t + (on ? FpvNetActs.HOOD_S : SHED_S),
                from = i,
                by = by,
                on = on,
                to = to,
            };
        }

        /// <summary>The one that was coming off lies on the ground now.</summary>
        internal static void DropShed(World world, Fpv f)
        {
            if (f.shed == null) return;
            LeaveNet(world, f.shed.to);
            f.shed = null;
        }

        /// <summary>Nets on their way off, and people blundering about in one on their feet.</summary>
        internal static void Wear(World world, Fpv f)
        {
            foreach (var i in new List<double> { 0, 1 })
            {
                var r = f.runners[(int)i];
                if (r.mode != "tangle" || !Js.Truthy(r.net) || world.t - r.at < FpvNetActs.TANGLE_S) continue;
                var until = r.until;
                FpvRules.Trip(world, i, "over");
                r.until = until;
            }
            var s = f.shed;
            if (s == null) return;
            if (s.on && s.by >= 0)
            {
                // It comes off the second one when they have had enough, or when they go over in it.
                var r = f.runners[(int)s.by];
                if (r.mode == "hood" && !r.@out && world.t < s.until) return;
                var at = FpvRules.Who(world, s.by);
                var a = at.yaw + Math.PI;
                s.to = new Vec3 { x = at.pos.x + V8.Sin(a) * 0.9, y = at.pos.y, z = at.pos.z + V8.Cos(a) * 0.9 };
                s.on = false;
                s.at = world.t;
                s.until = world.t + SHED_S;
                s.from = s.by;
                s.by = -1;
                if (r.mode == "hood") FpvRules.Mode(world, r, "run", 0);
            }
            else if (world.t >= s.until) DropShed(world, f);
        }

        internal static void LeaveNet(World world, Vec3 at)
        {
            world.litter = new List<Litter>(world.litter ?? new List<Litter>()) {
                new Litter {
                    item = "droneNet",
                    pos = new Vec3 { x = at.x, y = SharedTerrain.HeightAt(world.level, at.x, at.z) + 0.01, z = at.z },
                    ry = FpvDice.Roll(world.fpv) * 6.28,
                },
            };
        }

        /// <summary>One tick of a drone's launcher.</summary>
        public static void ShootNet(World world, Fpv f, PlayerInput input)
        {
            if (input.fire && !f.fireHeld && f.phase == "fly" && !Js.Truthy(f.spareAt))
            {
                if (f.ammo > 0 && world.t - f.shotAt > EVERY_S) Shoot(world, f);
                else if (f.ammo <= 0)
                    world.events.Add(new SimEvent { t = world.t, type = "fpvNet", at = new Vec3(f.pos), left = -1 });
            }
            f.fireHeld = input.fire;
        }

        /// <summary>One tick of the nets in the air and whoever lies under one.</summary>
        public static void UpdateNets(World world, Fpv f)
        {
            f.nets = f.nets.FindAll(
                n =>
                {
                    n.vel.y -= 5 * Types.DT;
                    n.pos = new Vec3 {
                        x = n.pos.x + n.vel.x * Types.DT,
                        y = n.pos.y + n.vel.y * Types.DT,
                        z = n.pos.z + n.vel.z * Types.DT,
                    };
                    var r = 0.3 + 0.85 * NetOpen(world, n);
                    foreach (var i in new List<double> { 0, 1 })
                    {
                        var d = FpvRules.Who(world, i);
                        var w = f.runners[(int)i];
                        if (w.@out || Js.Truthy(w.net) || f.phase != "fly") continue;
                        var high = w.mode == "fallen" ? 0.4 : 1.4;
                        if (SharedMath.Dist2d(n.pos, d.pos) < r * 0.8 + 0.2
                            && n.pos.y > d.pos.y - 0.2
                            && n.pos.y < d.pos.y + high + r * 0.6)
                        {
                            Caught(world, f, i);
                            return false;
                        }
                    }
                    // Against something solid it goes limp and drops.
                    if (Js.Truthy(n.vel.x) || Js.Truthy(n.vel.z))
                    {
                        foreach (var c in StopCar.GeometryNow(world).colliders)
                        {
                            if (Math.Abs(n.pos.x - c.center.x) < c.half.x + 0.1
                                && Math.Abs(n.pos.y - c.center.y) < c.half.y + 0.1
                                && Math.Abs(n.pos.z - c.center.z) < c.half.z + 0.1)
                            {
                                // Back out to the side it came from.
                                n.pos.x -= n.vel.x * Types.DT * 1.5;
                                n.pos.z -= n.vel.z * Types.DT * 1.5;
                                n.vel = new Vec3 { x = 0, y = 0, z = 0 };
                                break;
                            }
                        }
                    }
                    if (n.pos.y > SharedTerrain.HeightAt(world.level, n.pos.x, n.pos.z) + 0.05) return true;
                    LeaveNet(world, n.pos);
                    return false;
                }
            );
            Wear(world, f);
            foreach (var i in new List<double> { 0, 1 })
            {
                var r = f.runners[(int)i];
                if (!Js.Truthy(r.net) || !r.@out && world.t < r.until) continue;
                if (r.mode == "netrun" && !r.@out) FpvRules.Mode(world, r, "peel", FpvNetActs.PEEL_S);
                else FreeNet(world, i);
            }
        }

        /// <summary>The one still on their feet goes back for the other. True while that is what they are doing.</summary>
        public static bool Rescue(World world, double i)
        {
            var f = world.fpv;
            var r = f.runners[(int)i];
            var other = f.runners[(int)(1 - i)];
            if (!Js.Truthy(other.net) || f.phase != "fly" || other.mode != "fallen" || world.t - other.net < MISSED_S)
            {
                if (r.mode == "help") FpvRules.Mode(world, r, "run", 0);
                return false;
            }
            var at = FpvRules.Who(world, 1 - i).pos;
            var d = FpvRules.Who(world, i);
            if (r.mode == "help")
            {
                var j = 1 - i;
                // Halfway through every try the one inside has a complaint.
                if (world.t - r.at >= 0.8 && world.t - r.at - Types.DT < 0.8)
                    FpvRules.Yell(world, j, FpvNetActs.RESCUES[(int)r.v], true);
                if (world.t < r.until) return true;
                if (++other.pulls < FpvNetActs.TRIES)
                {
                    FpvRules.Mode(world, r, "help", FpvNetActs.TRY_S);
                    FpvRules.Yell(world, i, "help", true);
                    return true;
                }
                // It comes away all at once: over their own head, or they go over backward with it.
                var hood = FpvDice.Roll(f) < 0.5;
                world.events.Add(new SimEvent { t = world.t, type = "fpvPop", at = new Vec3(at), si = i });
                FreeNet(world, j, i, hood);
                if (hood)
                {
                    FpvRules.Mode(world, r, "hood", FpvNetActs.HOOD_S);
                    FpvRules.Yell(world, i, "hood", true);
                }
                else
                {
                    var l = Js.Or(SharedMath.Dist2d(d.pos, at), 1);
                    FpvRules.Trip(
                        world,
                        i,
                        "flop",
                        new Vec3 { x = (d.pos.x - at.x) / l, y = 0.5, z = (d.pos.z - at.z) / l }
                    );
                }
                return true;
            }
            if (r.mode != "run") return false;
            r.goal = new Vec3(at);
            if (SharedMath.Dist2d(d.pos, at) < 1.05)
            {
                FpvRules.Mode(world, r, "help", FpvNetActs.TRY_S);
                r.goal = null;
                FpvRules.Yell(world, i, "help", true);
            }
            return true;
        }
    }
}
