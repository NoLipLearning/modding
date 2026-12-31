// From packages/sim/src/fuel.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class FuelRules
    {
        internal static readonly Table<string> FUEL = new Table<string> {
            ["pump"] = "pump",
            ["car"] = "car",
            ["trashcan"] = "bin",
            ["bin"] = "bin",
            ["wood"] = "wood",
            ["bench"] = "wood",
            ["fence"] = "wood",
            ["wagon"] = "wood",
            ["tree"] = "tree",
            ["furniture:stove"] = "stove",
            ["furniture:counter"] = "soft",
            ["furniture:sofa"] = "soft",
            ["furniture:armchair"] = "soft",
            ["furniture:chair"] = "soft",
            ["furniture:bed"] = "soft",
            ["furniture:dresser"] = "soft",
            ["furniture:shelf"] = "soft",
            ["furniture:table"] = "soft",
        };

        public static string FuelOf(string tag) =>
            Js.Truthy(Js.Let(Js.Truthy(tag) ? FUEL[tag] : null, out var t1)) ? t1 : null;

        /// <summary>How far across each burns (metres, middle to edge).</summary>
        public static readonly Table<double?> FUEL_SIZE = new Table<double?> {
            ["pump"] = 1.25,
            ["car"] = 1.35,
            ["bin"] = 0.55,
            ["stove"] = 0.7,
            ["soft"] = 0.8,
            ["wood"] = 0.75,
            ["tree"] = 0.9,
        };

        /// <summary>Everything solid, the insides of buildings too (the level's own list leaves those out).</summary>
        public static List<Box> Solids(World world) => StopCar.GeometryNow(world).colliders;

        /// <summary>Where on a thing the fire sits: a car in its middle, a long fence at the end the fire came from.</summary>
        public static Vec3 SeatOn(Box b, string kind, XZ from)
        {
            double Near(double v, double mid, double half) => Math.Max(mid - half, Math.Min(mid + half, v));
            var top = b.center.y + b.half.y;
            var y = kind == "pump"
            || kind == "tree"
            || kind == "wood"
                ? 0
                : kind == "car" ? 0.75 : Math.Min(1, top * 0.9);
            if (kind == "car" || kind == "bin") return new Vec3 { x = b.center.x, y = y, z = b.center.z };
            return new Vec3 { x = Near(from.x, b.center.x, b.half.x), y = y, z = Near(from.z, b.center.z, b.half.z) };
        }

        public static bool GroundBurns(World world, XZ p) =>
            Js.Re(@"grass|wood|carpet", "").IsMatch(SharedLevel.SurfaceAt(world.level, p.x, p.z));

        /// <summary>A wall (not just a chair) stands between two places, `y` metres up.</summary>
        public static bool Walled(World world, XZ a, XZ b, double y = 0.5)
        {
            var x0 = Math.Min(a.x, b.x);
            var x1 = Math.Max(a.x, b.x);
            var z0 = Math.Min(a.z, b.z);
            var z1 = Math.Max(a.z, b.z);
            var near = Solids(world).FindAll(
                s => s.center.x + s.half.x >= x0
                && s.center.x - s.half.x <= x1
                && s.center.z + s.half.z >= z0
                && s.center.z - s.half.z <= z1
                && Math.Abs(s.center.y - y) <= s.half.y
                && Js.Re(@"^(wall|house|building)$", "").IsMatch(s.tag ?? "")
            );
            if (near.Count == 0) return false;
            var n = Math.Max(1, Math.Ceiling(V8.Hypot(b.x - a.x, b.z - a.z) / 0.08));
            for (int k = 0; k <= n; k++)
            {
                var p = new Vec3 { x = a.x + (b.x - a.x) * k / n, y = y, z = a.z + (b.z - a.z) * k / n };
                if (near.Exists(s => RaycastTags.PointInBox(p, s, 0))) return true;
            }
            return false;
        }
    }
}
