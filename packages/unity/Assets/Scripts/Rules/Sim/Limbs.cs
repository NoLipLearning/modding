// From packages/sim/src/limbs.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class BodyHit
    {
        public string kind;
        public string zone;
        public double part;
        public Vec3 local;
        public Vec3 p;
        public Vec3 n;
        public double dist;
        public double? si;
    }

    public sealed partial class LimbFromResult
    {
        public string limb;
        public double part;
    }

    public static class Limbs
    {
        /// <summary>
        /// Limbs (plan 08, step L8). A shotgun blast from very close that lands two or more pellets on a
        /// forearm or a lower leg takes it off: the hand when the pattern is at the wrist end, else the
        /// forearm at the elbow, or the leg at the knee. The rules own it (not the picture), so both co-op
        /// players, a late joiner and the incident video all see the same limb gone and lying in the same
        /// place. Nothing here rolls dice.
        /// </summary>
        /// <summary>Pellets that must land on the one part.</summary>
        public const double LIMB_PELLETS = 2;

        /// <summary>Hits past this share of the forearm's length are on the hand.</summary>
        internal const double HAND_FROM = 0.62;

        /// <summary>How far the limb is thrown.</summary>
        internal const double THROW_M = 1.5;

        /// <summary>The hit areas a limb can be taken from: forearms (4, 6) and lower legs (8, 10).</summary>
        internal static readonly Table<string> SIDE = new Table<string> {
            ["4"] = "L",
            ["6"] = "R",
            ["8"] = "L",
            ["10"] = "R",
        };

        /// <summary>The limb these pellet hits (all on one suspect) take off, if any.</summary>
        public static LimbFromResult LimbFrom(List<BodyHit> hits, double maxDist)
        {
            foreach (var part in new List<double> { 8, 10, 4, 6 })
            {
                var on = hits.FindAll(h => h.part == part && h.dist <= maxDist);
                if (on.Count < LIMB_PELLETS) continue;
                var side = SIDE[part];
                if (part >= 8) return new LimbFromResult { limb = $"leg{side}", part = part };
                var len = Math.Abs(SkeletonRules.HIT_PARTS[(int)part].b.y) * SkeletonRules.BODY_SCALE;
                var along = on.Reduce(0d, (s, h) => s + -h.local.y) / on.Count / len;
                return new LimbFromResult { limb = along >= HAND_FROM ? $"hand{side}" : $"arm{side}", part = part };
            }
            return null;
        }

        /// <summary>Is this hit area gone (so a round passes through where it was)?</summary>
        public static bool PartLost(Driver d, double part, bool hand = false)
        {
            var side = SIDE[part];
            if (!Js.Truthy(side) || d.lost == null) return false;
            var want = part >= 8 ? $"leg{side}" : $"arm{side}";
            return d.lost.Exists(l => l.limb == want || hand && l.limb == $"hand{side}");
        }

        public static bool HasLost(Driver d, string limb) => d.lost?.Exists(l => l.limb == limb) == true;

        /// <summary>
        /// Takes `limb` off `world.driver`. Returns false when it is already gone. The person drops what
        /// they hold, bleeds hard and cannot stay on their feet (the caller's damage puts them down).
        /// </summary>
        public static bool TakeLimb(World world, string limb, double part, Vec3 from, Vec3 dir)
        {
            var d = world.driver;
            var side = limb.Ends("L") ? "L" : "R";
            if (HasLost(d, limb) || limb == $"hand{side}" && HasLost(d, $"arm{side}")) return false;
            d.lost ??= new List<LostLimb>();
            // A forearm takes its hand with it.
            if (limb == $"arm{side}") d.lost = d.lost.FindAll(l => l.limb != $"hand{side}");
            // Where it lands: thrown along the shot, stopped short of a wall.
            var flat = Js.Or(V8.Hypot(dir.x, dir.z), 1);
            var fx = dir.x / flat;
            var fz = dir.z / flat;
            var start = new Vec3 {
                x = from.x,
                y = SharedTerrain.HeightAt(world.level, from.x, from.z) + 0.3,
                z = from.z,
            };
            var wall = Raycast.Raycast_(
                world,
                start,
                new Vec3 { x = fx, y = 0, z = fz },
                THROW_M + 0.2,
                new RaycastOpts { driver = false, civilians = false }
            );
            var far = Math.Max(0.2, (wall != null ? wall.dist : THROW_M + 0.2) - 0.2);
            double R3(double v) => Js.Round(v * 1000) / 1000;
            d.lost.Add(
                new LostLimb {
                    limb = limb,
                    at = new XZ { x = R3(from.x + fx * far), z = R3(from.z + fz * far) },
                    ry = R3((world.t * 7.3 + from.x * 3.1) % (Math.PI * 2)),
                }
            );
            DriverActions.DropGun(world);
            d.phoneOut = false;
            d.wounded = true;
            d.wounds.Put(part, (d.wounds.At(part) ?? 0) + 100);
            d.bleed = Bleed.BLEED_MAX;
            if (limb.Starts("leg")) d.legHits += 2;
            // Nobody stays standing through this.
            d.hp = Math.Min(d.hp, 45);
            world.events.Add(new SimEvent { t = world.t, type = "limbOff", limb = limb, pos = new Vec3(from) });
            return true;
        }
    }
}
