// Was render/liftCrew.ts.
using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Sim;
using Door = PaidLeave.Sim.Door;

namespace PaidLeave.People
{
    /// Where an officer is drawn while he has hold, and how much (0 to 1) of it is this.
    public struct Placed
    {
        public double x, z, yaw, w;
    }

    /// Hands that really have hold of it, when it takes the whole crew (sim `heave.ts`). An officer can press the key from up to
    /// three metres off, so a partner used to lift a door by waving in front of himself. Each one is drawn stepped up to
    /// it now, side by side, both arms on it for as long as they hold, and along with it when it moves. Only
    /// drawing: where they are in the game, and what you see through your own camera, stays as it was.
    public sealed class LiftCrew
    {
        /// Longest a hold lasts without the others, how long they still have it once it goes, and the step up to it (s).
        public static class HOLD
        {
            public const double wait = 14.5, after = 2, door = 9, step = 0.35, far = 1.5, gap = 0.56, person = 0.86, rim = 0.2, shoved = 1.35, shove = 1.3, apart = 0.66;
        }

        static readonly List<double> LIFT = SkeletonRules.Pose(new Table<double?>
        {
            ["shLx"] = -1.25,
            ["shLz"] = -0.06,
            ["elL"] = -0.12,
            ["shRx"] = -1.25,
            ["shRz"] = 0.06,
            ["elR"] = -0.12,
            ["spineX"] = 0.12,
        });
        static double Clamp01(double k) => Math.Max(0, Math.Min(1, k));
        static bool IsLegs(int i) => i > 11;

        struct Grip { public double t, x, z; }

        bool there;
        double atX, atZ;
        double? atR;
        double done = double.PositiveInfinity;
        double landed = double.PositiveInfinity;
        /// By officer, in the order they took hold.
        readonly List<(int oi, Grip h)> on = new List<(int, Grip)>();

        void Clear()
        {
            there = false;
            done = double.PositiveInfinity;
            landed = double.PositiveInfinity;
            on.Clear();
        }

        int Find(int oi)
        {
            for (var i = 0; i < on.Count; i++) if (on[i].oi == oi) return i;
            return -1;
        }

        public void Note(SimEvent e, Func<int, XZ> where)
        {
            if (e.type != "heave" || e.at == null) return;
            if (!there || (e.n is double first && first == 1) || e.t > done || V8.Hypot(atX - e.at.x, atZ - e.at.z) > 1) Clear();
            there = true;
            (atX, atZ, atR) = (e.at.x, e.at.z, (e.at as SimEventAt)?.r);
            var oi = (int)(e.oi ?? 0);
            var from = where(oi);
            if (from != null)
            {
                var grip = new Grip { t = e.t, x = from.x, z = from.z };
                var i = Find(oi);
                if (i < 0) on.Add((oi, grip)); else on[i] = (oi, grip);
            }
            if (Js.Num(e.n) >= e.of) done = e.t;
        }

        /// Where officer `oi`, standing at `pos`, is drawn meanwhile. `shoved`: when a piece of the scene last changed:
        /// something wide goes when the talk gets there, like a door.
        public Placed? Place(int oi, XZ pos, double t, IReadOnlyList<Door> doors = null, IReadOnlyList<FrameLifted> moving = null, double shoved = double.NegativeInfinity)
        {
            var hi = Find(oi);
            if (!there || hi < 0 || t < on[hi].h.t) return null;
            var h = on[hi].h;
            var di = -1;
            for (var i = 0; i < (doors?.Count ?? 0); i++)
            {
                var (mx, mz) = Middle(doors[i]);
                if (V8.Hypot(mx - atX, mz - atZ) < 1.3) { di = i; break; }
            }
            // A door comes off when the talk gets there: they have it until it stands.
            double? moved = null;
            for (var i = 0; i < (moving?.Count ?? 0); i++)
                if (moving[i].i == di) { moved = moving[i].k; break; }
            if (moved != null && moved.Value >= 1 && landed == double.PositiveInfinity) landed = t;
            var went = atR != null && shoved >= done ? shoved : double.PositiveInfinity;
            var letGo =
                atR != null
                    ? Math.Min(went + HOLD.shove, done + HOLD.door)
                    : di < 0
                        ? done + HOLD.after
                        : Math.Min(landed + HOLD.step, done + HOLD.door);
            var end = Math.Min(letGo, Math.Max(h.t + HOLD.wait, moved == null ? 0 : t + HOLD.step));
            var w = Math.Min(Math.Min(1, (t - h.t) / HOLD.step), (end - t) / HOLD.step);
            if (w <= 0 || V8.Hypot(pos.x - h.x, pos.z - h.z) > 1) return null;
            double x, z, toX, toZ;
            if (di >= 0)
            {
                var d = doors[di];
                var (mx, mz) = Middle(d);
                double alongX = V8.Cos(d.rotY), alongZ = -V8.Sin(d.rotY);
                double outX = V8.Sin(d.rotY), outZ = V8.Cos(d.rotY);
                double Rel(Grip p) => (p.x - mx) * alongX + (p.z - mz) * alongZ;
                var across = (h.x - mx) * outX + (h.z - mz) * outZ;
                double side = across < 0 ? -1 : 1;
                var row = on.Select(m => (m.oi, at: Rel(m.h))).OrderBy(m => m.at).ToList();
                var n = row.FindIndex(m => m.oi == oi) - (row.Count - 1) / 2.0;
                // It goes along the wall when it is off, and they go with it.
                var k = moved ?? 0;
                var gone = Math.Max(0, Math.Min(1, (k - 0.3) / 0.55)) * d.width;
                var a = n * HOLD.apart + gone;
                var off = side * (HOLD.gap + 0.1 * Math.Min(1, k * 3));
                x = mx + alongX * a + outX * off;
                z = mz + alongZ * a + outZ * off;
                (toX, toZ) = (x - outX * side, z - outZ * side);
            }
            else
            {
                var dir = V8.Atan2(h.x - atX, h.z - atZ);
                var far = V8.Hypot(h.x - atX, h.z - atZ);
                // Two on the same side of somebody would stand in each other: they make room.
                double turn = 0;
                foreach (var (i, v) in on)
                {
                    if (i == oi) continue;
                    var other = V8.Atan2(v.x - atX, v.z - atZ);
                    var gap = V8.Atan2(V8.Sin(dir - other), V8.Cos(dir - other));
                    var need = 0.95 - Math.Abs(gap);
                    if (need > 0) turn += (need / 2) * (gap != 0 || oi - i > 0 ? (gap != 0 ? Math.Sign(gap) : 1) : -1);
                }
                // Something wide is taken hold of at its edge, and shoved together once they all have it.
                var edge = atR == null ? HOLD.person : atR.Value + HOLD.rim;
                var near = atR == null ? edge : edge + (HOLD.shoved - edge) * Clamp01((t - went) / 0.7);
                var r = far > edge + HOLD.far ? far : near;
                x = atX + V8.Sin(dir + turn) * r;
                z = atZ + V8.Cos(dir + turn) * r;
                (toX, toZ) = (atX, atZ);
            }
            var step = V8.Hypot(x - pos.x, z - pos.z);
            var s = step > HOLD.far ? HOLD.far / step : 1;
            return new Placed
            {
                x = pos.x + (x - pos.x) * s * w,
                z = pos.z + (z - pos.z) * s * w,
                yaw = V8.Atan2(toX - x, toZ - z),
                w = w,
            };
        }

        /// When any piece of the scene last changed (s).
        public static double LastMoved(Table<PieceState> pieces)
        {
            var last = double.NegativeInfinity;
            if (pieces != null)
                foreach (var (_, p) in pieces) last = Math.Max(last, p.t);
            return last;
        }

        static (double x, double z) Middle(Door d) =>
            (d.hinge.x + (V8.Cos(d.rotY) * d.width) / 2, d.hinge.z - (V8.Sin(d.rotY) * d.width) / 2);

        /// Both arms on it, straining; the legs stay as they were.
        public static double[] LiftPose(IReadOnlyList<double> @base, double w, double t, int oi)
        {
            var strain = 0.035 * V8.Sin(t * 23 + oi * 2);
            var from = @base.Count > 0 ? @base : SkeletonRules.POSES["idle"];
            var to = new double[from.Count];
            for (var i = 0; i < to.Length; i++)
            {
                var v = from[i];
                to[i] = IsLegs(i) ? v : v + ((i < LIFT.Count ? LIFT[i] : v) + (i > 5 ? strain : 0) - v) * w;
            }
            return to;
        }
    }
}
