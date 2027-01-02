// Was render/underfoot.ts. The drawing itself is the caller's: here are the patches and where each is laid.
using System;
using System.Collections.Generic;
using PaidLeave.Three;

namespace PaidLeave.People
{
    using Filter = PaidLeave.Three.Filter;
    public struct Patch
    {
        public double x, z, yaw, @long, wide, dark;
    }

    /// One patch as it is drawn: a flat square of one metre, `size` as large, darkening what is there by `dark`.
    public struct LaidPatch
    {
        public Vector3 at, size;
        public Quaternion turn;
        public double dark;
    }

    public sealed class Feet
    {
        public IReadOnlyList<Object3D> knees;
        public Object3D hips, neck;
    }

    /// The soft dark patch where somebody touches the ground: under each shoe, a knee that is down, a body that is
    /// lying there. The sun's shadow map only starts a hand's width away from what throws it (`shadow.bias` in
    /// `levelView.ts`), and at night or on low graphics there is none, so a man on his knees seemed to float.
    public static class Underfoot
    {
        public const int MOST = 144;
        /// Nobody further off than this (m) gets one: it is a few pixels there.
        public const double FAR = 30;
        public const double DARK = 0.85;
        /// Just over the planks of the pier (`PLANKS` in edgeKit.ts).
        public const double OVER = 0.018;

        /// Marks somebody as standing on the ground, for `PatchesUnder`.
        public static void Plant(Object3D root, Feet feet) => root.userData["feet"] = feet;

        /// 1 when it touches the ground, 0 from `gone` metres up.
        static double Near(double h, double touch, double gone) =>
            h < -0.3 ? 0 : Math.Max(0, Math.Min(1, (gone - h) / (gone - touch)));

        static readonly Vector3 a = new Vector3(), b = new Vector3();
        /// One patch along the line from `a` to `b`, only as long as the part of it that is down.
        static Patch? Between(double downA, double downB, double pad, double wide)
        {
            var dark = Math.Max(downA, downB);
            if (dark < 0.05) return null;
            var share = downB / (downA + downB);
            double dx = b.x - a.x, dz = b.z - a.z;
            var both = Math.Min(downA, downB) / dark;
            return new Patch
            {
                x = a.x + dx * share,
                z = a.z + dz * share,
                yaw = PaidLeave.Sim.V8.Atan2(dx, dz),
                @long = PaidLeave.Sim.V8.Hypot(dx, dz) * both + pad * 2,
                wide = wide * 2,
                dark = dark,
            };
        }

        /// Where this person touches the ground, as they are drawn now (world matrices up to date). Adds to `into`.
        public static void PatchesUnder(Object3D root, List<Patch> into)
        {
            if (!(root.userData.TryGetValue("feet", out var v) && v is Feet f)) return;
            foreach (var knee in f.knees)
            {
                a.SetFromMatrixPosition(knee.matrixWorld);
                // The middle of the shoe, a little in front of the ankle.
                b.Set(0, -Rig.Shin, 0.05).ApplyMatrix4(knee.matrixWorld);
                var downA = Near(a.y - Hills.Y(a.x, a.z), 0.14, 0.32);
                var downB = Near(b.y - Hills.Y(b.x, b.z), 0.14, 0.4);
                if (Between(downA, downB, 0.32, 0.28) is { } p) into.Add(p);
            }
            a.SetFromMatrixPosition(f.hips.matrixWorld);
            b.SetFromMatrixPosition(f.neck.matrixWorld);
            var lying = Math.Min(Near(a.y - Hills.Y(a.x, a.z), 0.3, 0.5), Near(b.y - Hills.Y(b.x, b.z), 0.3, 0.5));
            if (Between(lying, lying, 0.35, 0.45) is { } body) into.Add(body);
        }

        /// The soft spot every patch is drawn with: linear filtering, both ways.
        public static DataTexture SoftSpot()
        {
            const int n = 32;
            var px = new byte[n * n * 4];
            for (var i = 0; i < n * n; i++)
            {
                var r = PaidLeave.Sim.V8.Hypot(((i % n) + 0.5) / n - 0.5, (i / n + 0.5) / n - 0.5) * 2;
                var v = Math.Max(0, 1 - r);
                var shade = (byte)Math.Floor(255 * Math.Min(1, v * 1.5) + 0.5);
                for (var k = i * 4; k < i * 4 + 4; k++) px[k] = shade;
            }
            var t = new DataTexture(px, n, n);
            t.minFilter = t.magFilter = Filter.Linear;
            t.needsUpdate = true;
            return t;
        }

        static readonly Vector3 at = new Vector3(), UP = new Vector3(0, 1, 0);
        static readonly List<Patch> under = new List<Patch>();

        /// The furniture that can be knocked over, standing or toppled: whoever has it adds a patch for each that is near `eye`.
        /// Indoors there is no sun, and a chair on its side seemed to lie a little above the floor.
        public static Action<Vector3, List<Patch>> things;

        /// The patch under a box: `half` its size, `turn` and `mid` as it lies now. Null: it is up in the air, or on a table.
        public static Patch? Under(Vector3 mid, Quaternion turn, Vector3 half)
        {
            a.Set(half.x, 0, 0).ApplyQuaternion(turn);
            b.Set(0, half.y, 0).ApplyQuaternion(turn);
            at.Set(0, 0, half.z).ApplyQuaternion(turn);
            var dark = 0.6 * Near(mid.y - Math.Abs(a.y) - Math.Abs(b.y) - Math.Abs(at.y) - Hills.Y(mid.x, mid.z), 0.06, 0.4);
            if (dark < 0.05) return null;
            // Along whichever side reaches furthest over the floor.
            var along = a;
            if (b.x * b.x + b.z * b.z > along.x * along.x + along.z * along.z) along = b;
            if (at.x * at.x + at.z * at.z > along.x * along.x + along.z * along.z) along = at;
            var l = Math.Max(1e-6, PaidLeave.Sim.V8.Hypot(along.x, along.z));
            double dx = along.x / l, dz = along.z / l;
            double Far(double x, double z) => Math.Abs(a.x * x + a.z * z) + Math.Abs(b.x * x + b.z * z) + Math.Abs(at.x * x + at.z * z);
            // (The spot fades out towards its edge: a little wider than the thing itself.)
            return new Patch { x = mid.x, z = mid.z, yaw = PaidLeave.Sim.V8.Atan2(dx, dz), @long = Far(dx, dz) * 2 + 0.25, wide = Far(dz, -dx) * 2 + 0.25, dark = dark };
        }

        /// The patches of everybody standing in `scene` itself, seen from `eye`, laid on the ground. `into` is filled
        /// afresh with at most `MOST`; its vectors are used again from picture to picture.
        public static int Lay(Object3D scene, Vector3 eye, LaidPatch[] into)
        {
            var n = 0;
            foreach (var o in scene.children)
            {
                if (!o.userData.ContainsKey("feet") || !o.visible || at.SetFromMatrixPosition(o.matrixWorld).DistanceTo(eye) > FAR)
                    continue;
                under.Clear();
                PatchesUnder(o, under);
                Put();
            }
            under.Clear();
            things?.Invoke(eye, under);
            Put();
            return n;

            void Put()
            {
                foreach (var p in under)
                {
                    if (n == MOST) break;
                    ref var l = ref into[n++];
                    l.turn ??= new Quaternion();
                    l.at ??= new Vector3();
                    l.size ??= new Vector3();
                    l.turn.SetFromAxisAngle(UP, p.yaw);
                    Hills.Lay(l.turn, p.x, p.z);
                    l.at.Set(p.x, Hills.Y(p.x, p.z) + OVER, p.z);
                    l.size.Set(p.wide, 1, p.@long);
                    l.dark = p.dark * DARK;
                }
            }
        }
    }
}
