// From packages/sim/src/driver/legShot.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>
    /// A round in the leg takes somebody off his feet, whatever he was doing, and out of the fight: what he held is
    /// gone, and once he has caught his breath he drags himself away on his arms. Only where `WorldOpts.legShots` asks
    /// for it: today's calls have none of it.
    /// </summary>
    public sealed partial class LegDrop
    {
        public double at;
        /// <summary>Where it hit (`HIT_PARTS`) and which way the round was going, for whoever draws the fall.</summary>
        public double part;
        public XZ dir;
        /// <summary>Away from whoever shot him (a heading).</summary>
        public double way;
        public bool? over;
        /// <summary>He has looked round for the way out.</summary>
        public bool? off;
    }

    public static class DriverLegShot
    {
        /// <summary>Not in a car, not on the ground already, and not in cuffs.</summary>
        public static bool OnHisFeet(string s) =>
            !new List<string> { "in_car", "exiting", "prone", "down", "tased", "struggling", "cuffed" }.Contains(s);

        /// <summary>He lies there this long (s), crawls this long at most, about this fast (m/s).</summary>
        internal const double BREATH = 1.7;

        internal const double CRAWL = 5.5;

        internal const double SPEED = 0.42;

        /// <summary>One pull of the arms (s).</summary>
        internal const double PULL = 1.1;

        /// <summary>How fast he comes round to the way he wants to go (rad/s).</summary>
        internal const double TURN = 0.9;

        public static void LegDrop(World world, double part, Vec3 dir)
        {
            var d = world.driver;
            var o = world.officer.pos;
            d.legDrop = new LegDrop {
                at = world.t,
                part = part,
                dir = new XZ { x = dir.x, z = dir.z },
                way = V8.Atan2(d.pos.x - o.x, d.pos.z - o.z),
            };
        }

        /// <summary>The leg goes with the round, and the rest of him comes down the other way.</summary>
        public const double SWEPT = 0.9;

        /// <summary>Room (m) before he runs into something, that way from where he lies.</summary>
        internal static double Room(List<Box> boxes, Vec3 at, double way)
        {
            double far = 3;
            var dx = V8.Sin(way);
            var dz = V8.Cos(way);
            foreach (var b in boxes)
            {
                if (b.center.y - b.half.y > 0.3 || b.center.y + b.half.y < 0.1) continue;
                var from = 0d;
                var to = far;
                foreach (var item in new List<List<double>> {
                    new List<double> { at.x, dx, b.center.x, b.half.x + 0.28 },
                    new List<double> { at.z, dz, b.center.z, b.half.z + 0.28 },
                })
                {
                    var p = item[0];
                    var d = item[1];
                    var c = item[2];
                    var h = item[3];
                    if (Math.Abs(d) < 1e-6)
                    {
                        if (Math.Abs(p - c) > h) from = double.PositiveInfinity;
                        continue;
                    }
                    var q = (c - h - p) / d;
                    var r = (c + h - p) / d;
                    from = Math.Max(from, Math.Min(q, r));
                    to = Math.Min(to, Math.Max(q, r));
                }
                // What he already lies against is only in the way if he goes further into it.
                var into = dx * (b.center.x - at.x) + dz * (b.center.z - at.z) > 0;
                if (from < to && (from > 0 || into)) far = Math.Min(far, from);
            }
            return far;
        }

        /// <summary>Where there is room to go, and rather away from whoever shot him.</summary>
        internal static double WayOut(World world, double away)
        {
            var best = away;
            var most = -double.PositiveInfinity;
            for (int i = 0; i < 16; i++)
            {
                var way = away + i * Math.PI / 8;
                var good = Room(world.level.colliders, world.driver.pos, way) + V8.Cos(way - away);
                if (good > most + 1e-6) (best, most) = (way, good);
            }
            return best;
        }

        /// <summary>Is he on his way across the floor? An order, the cuffs or somebody's knee on him ends it.</summary>
        public static bool Crawling(World world, bool held)
        {
            var l = world.driver.legDrop;
            if (l == null || l.over == true || world.driver.state != "prone") return false;
            var t = world.t - l.at;
            var told = world.driver.handsBehind || world.proc.lastOrderAt > l.at + BREATH;
            if (held || told || t > BREATH + CRAWL)
            {
                l.over = true;
                return false;
            }
            if (t <= BREATH) return false;
            if (l.off != true)
            {
                l.off = true;
                l.way = WayOut(world, l.way);
            }
            return true;
        }

        /// <summary>The muscles for it: flat on his front, one arm out after the other. The leg that was hit is limp, and drags.</summary>
        public static RagdollDrive CrawlDrive(World world, Ragdoll rd)
        {
            var d = world.driver;
            var l = d.legDrop;
            var t = world.t - l.at - BREATH;
            var pull = t % PULL / PULL;
            var left = Math.Floor(t / PULL) % 2 == 0;
            var off = V8.Atan2(V8.Sin(l.way - d.yaw), V8.Cos(l.way - d.yaw));
            var yaw = d.yaw + Math.Max(-TURN, Math.Min(TURN, off)) * 0.5;
            // Most of the way is made while the arm that is out pulls.
            var ahead = SPEED * (pull > 0.4 ? 0.42 : 0.12);
            // Facing the wrong way he slides off backwards first, and comes round as he goes.
            var x = rd.pos[(int)(RagdollBody.P.pelvis * 3)] + V8.Sin(l.way) * ahead;
            var z = rd.pos[(int)(RagdollBody.P.pelvis * 3 + 2)] + V8.Cos(l.way) * ahead;
            var target = RagdollBody.ParticlesFromSkeleton(
                SkeletonRules.ForwardKinematics(
                    SkeletonRules.POSES["prone"],
                    new Vec3 { x = x, y = SharedTerrain.HeightAt(world.level, x, z), z = z },
                    yaw
                )
            );
            void Reach(double hand, double elbow, double side, double @out)
            {
                void Put(double p, double f, double s)
                {
                    target[(int)(p * 3)] = x + V8.Sin(yaw) * f + V8.Cos(yaw) * s * side;
                    target[(int)(p * 3 + 2)] = z + V8.Cos(yaw) * f - V8.Sin(yaw) * s * side;
                }
                Put(elbow, 0.42 + @out * 0.16, 0.32);
                Put(hand, 0.48 + @out * 0.34, 0.24);
            }
            var out1 = pull < 0.4 ? pull / 0.4 : 1 - (pull - 0.4) / 0.6;
            Reach(RagdollBody.P.handL, RagdollBody.P.elbowL, 1, left ? out1 : 0);
            Reach(RagdollBody.P.handR, RagdollBody.P.elbowR, -1, left ? 0 : out1);
            rd.sleeping = false;
            return new RagdollDrive { target = target, strength = Math.Min(0.8, 0.3 + t * 0.6) };
        }
    }
}
