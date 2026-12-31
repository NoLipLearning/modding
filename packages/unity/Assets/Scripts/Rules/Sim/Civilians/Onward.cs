// From packages/sim/src/civilians/onward.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Spots2
    {
        public Vec3 p;
        public double cost;
    }

    public static class CiviliansOnward
    {
        /// <summary>
        /// Where somebody goes who has left the call. The way out of most calls is only the pavement by the door,
        /// often a few steps from the officer: gone the moment they got there, they vanished in plain sight. They
        /// walk on until nobody can see them.
        /// </summary>
        /// <summary>Further off than this nobody misses them.</summary>
        internal const double FAR = 45;

        /// <summary>They give up on finding a corner to go round after this long (s).</summary>
        internal const double MOST = 60;

        /// <summary>This long without getting any nearer (a door swung into the way, a car parked in it) and they try another way (s).</summary>
        internal const double HELD = 2;

        /// <summary>On the way out of sight and not getting on, or at it for too long.</summary>
        public static bool HeldUp(World world, Civilian c)
        {
            double to = 0;
            c.path.Reduce(c.pos, (a, b) => Js.Then(to += SharedMath.Dist2d(a, b), b));
            if (c.leaving == null || to < c.leaving.best - 0.1)
                c.leaving = new CivilianLeaving { best = to, at = world.t };
            return world.t - c.leaving.at > HELD || world.t - (c.left ?? world.t) > MOST;
        }

        internal static bool Watched(World world, Vec3 p) =>
            world.officers.Exists(
                o => o.alive
                && o.away != true
                && SharedMath.Dist2d(o.pos, p) < FAR
                && new List<double> { 0.5, 1.5 }.Exists(
                    y => Raycast.LineOfSight(world, Player.EyeOf(o), new Vec3 { x = p.x, y = p.y + y, z = p.z })
                )
            );

        /// <summary>The path to the next spot out of sight, or null when they are out of sight already (or there is no way).</summary>
        public static List<Vec3> Onward(World world, Civilian c)
        {
            var level = world.level;
            // Indoors the way out is chosen round a corner. A Real Call goes as it went.
            if (world.incident.real != null
                || Js.Truthy(SharedInterior.RoomAt(level, c.pos.x, c.pos.z))
                || world.t - (c.left ?? world.t) > MOST)
                return null;
            if (!Watched(world, c.pos)) return null;
            var b = level.bounds;
            double Near(Vec3 p) => Js.Min(world.officers.ConvertAll(o => o.alive ? SharedMath.Dist2d(o.pos, p) : 99));
            var spots = new List<Spots2>();
            foreach (var r in new List<double> { 8, 14, 22, 32, 44 })
            {
                for (int k = 0; k < 16; k++)
                {
                    var a = k * Math.PI / 8;
                    var p = new Vec3 { x = c.pos.x + V8.Sin(a) * r, y = 0, z = c.pos.z + V8.Cos(a) * r };
                    if (p.x < b.minX + 1 || p.x > b.maxX - 1 || p.z < b.minZ + 1 || p.z > b.maxZ - 1) continue;
                    if (Js.Truthy(SharedInterior.RoomAt(level, p.x, p.z)) || !Nav.Walkable(level, p, p)) continue;
                    // Away from the officer rather than past them.
                    spots.Add(new Spots2 { p = p, cost = r + 3 * Math.Max(0, Near(c.pos) + 4 - Near(p)) });
                }
            }
            spots.SortJs((s, t) => s.cost - t.cost);
            double tries = 0;
            foreach (var item in spots.Each())
            {
                var p = item.p;
                if (Watched(world, p)) continue;
                var path = Nav.FindPath(level, c.pos, p);
                if (path != null && path.Count < 8) return path;
                if (++tries >= 4) break;
            }
            // Nothing to go behind: straight away from everybody, as far as it goes.
            var open = spots.ConvertAll(s => s.p).SortJs((p, q) => Near(q) - Near(p));
            foreach (var p in open.Slice(0, 3))
            {
                var path = Near(p) > Near(c.pos) + 3 ? Nav.FindPath(level, c.pos, p) : null;
                if (path != null) return path;
            }
            return null;
        }
    }
}
