// From packages/unity/bridge/clipping.ts
using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;

namespace PaidLeave.People
{
    /// A box something can be in: its middle, half sizes and, if it is turned, how.
    public sealed class ClipSolid
    {
        public Vector3 p, half;
        public Quaternion q;
    }

    /// Metres: in furniture and walls, in the floor, and an arm in his own head or chest.
    public sealed class Clip
    {
        public double room, floor, self;
    }

    /// How deep a body that lies about is in the room or in itself, with the thickness the rules give it, and how to get it out.
    public static class Clipping
    {
        const double SIZE = 1.78 / 1.96;

        /// Nearest distance between two stretches, by looking along both.
        static double Near(Vector3 a, Vector3 b, Vector3 c, Vector3 d)
        {
            var best = double.PositiveInfinity;
            var p = new Vector3();
            var q = new Vector3();
            for (var i = 0; i <= 12; i++)
            {
                p.LerpVectors(a, b, i / 12.0);
                // The nearest point of c to d, which may be one and the same.
                var from = new Vector3().SubVectors(p, c);
                var along = new Vector3().SubVectors(d, c);
                var long2 = along.Dot(along);
                var k = long2 == 0 ? 0 : Math.Max(0, Math.Min(1, along.Dot(from) / long2));
                q.SubVectors(d, c).MultiplyScalar(k).Add(c);
                best = Math.Min(best, p.DistanceTo(q));
            }
            return best;
        }

        public static Clip Of(IReadOnlyList<double> pos, IReadOnlyList<ClipSolid> solids)
        {
            Vector3 At(double i) => new Vector3(pos[(int)i * 3], pos[(int)i * 3 + 1], pos[(int)i * 3 + 2]);
            var spots = new List<(Vector3 p, double r)>();
            for (var i = 0; i < RagdollBody.PARTICLE_RADIUS.Count; i++) spots.Add((At(i), RagdollBody.PARTICLE_RADIUS[i]));
            foreach (var f in RagdollBody.FLESH) spots.Add((At(f.a).MultiplyScalar(f.wa).AddScaledVector(At(f.b), f.wb), f.r));
            var clip = new Clip();
            var l = new Vector3();
            foreach (var (p, r) in spots)
            {
                clip.floor = Math.Max(clip.floor, r - p.y);
                foreach (var s in solids)
                {
                    l.SubVectors(p, s.p);
                    if (s.q != null) l.ApplyQuaternion(s.q.Clone().Invert());
                    double x = Math.Abs(l.x) - s.half.x, y = Math.Abs(l.y) - s.half.y, z = Math.Abs(l.z) - s.half.z;
                    var outside = V8.Hypot(Math.Max(0, x), Math.Max(0, y), Math.Max(0, z)) + Math.Min(0, Math.Max(x, Math.Max(y, z)));
                    clip.room = Math.Max(clip.room, r - outside);
                }
            }
            var P = RagdollBody.P;
            foreach (var (elbow, hand) in new[] { (P.elbowL, P.handL), (P.elbowR, P.handR) })
            {
                Vector3 e = At(elbow), h = At(hand);
                var tip = e.Clone().Lerp(h, RagdollBody.FINGERS);
                // Gaps the rules keep: 0.32 to the head, 0.22 to the trunk where he is thinnest.
                clip.self = Math.Max(
                    clip.self,
                    Math.Max(
                        0.32 * SIZE - Near(h, tip, At(P.head), At(P.head)),
                        0.22 * SIZE - Near(h, tip, At(P.neck).Lerp(At(P.pelvis), 0.15), At(P.pelvis))));
            }
            return clip;
        }

        static readonly Vector3 _p = new Vector3();
        static readonly Quaternion _back = new Quaternion();

        /// The rules let him sink a few centimetres into a table leg or a corner while he crawls. The same body, taken out of what it
        /// is in by the shortest way, and never further than `MOST`: a round has to find him where he is drawn.
        const double MOST = 0.08;

        static readonly List<(int a, int b, double wa, double wb, double r)> SPOTS = Spots();

        static List<(int, int, double, double, double)> Spots()
        {
            var all = new List<(int, int, double, double, double)>();
            for (var i = 0; i < RagdollBody.PARTICLE_RADIUS.Count; i++) all.Add((i, i, 1, 0, RagdollBody.PARTICLE_RADIUS[i]));
            foreach (var f in RagdollBody.FLESH) all.Add(((int)f.a, (int)f.b, f.wa, f.wb, f.r));
            return all;
        }

        public static float[] Freed(IReadOnlyList<double> pos, IReadOnlyList<ClipSolid> solids)
        {
            var o = new float[pos.Count];
            for (var i = 0; i < o.Length; i++) o[i] = (float)pos[i];
            // Only what is near enough to matter.
            var near = new List<ClipSolid>();
            foreach (var s in solids)
            {
                var reach = V8.Hypot(s.half.x, s.half.y, s.half.z) + 1.6;
                if (V8.Hypot(pos[6] - s.p.x, pos[7] - s.p.y, pos[8] - s.p.z) < reach) near.Add(s);
            }
            for (var pass = 0; pass < 3; pass++)
                foreach (var (a, b, wa, wb, r) in SPOTS)
                    foreach (var s in near)
                    {
                        double At(int k) => o[a * 3 + k] * wa + o[b * 3 + k] * wb;
                        _p.Set(At(0) - s.p.x, At(1) - s.p.y, At(2) - s.p.z);
                        if (s.q != null) _p.ApplyQuaternion(_back.Copy(s.q).Invert());
                        double x = _p.x, y = _p.y, z = _p.z;
                        double dx = Math.Abs(x) - s.half.x, dy = Math.Abs(y) - s.half.y, dz = Math.Abs(z) - s.half.z;
                        if (dx >= r || dy >= r || dz >= r) continue;
                        double ox = Math.Max(0, dx), oy = Math.Max(0, dy), oz = Math.Max(0, dz);
                        var far = V8.Hypot(ox, oy, oz);
                        if (far >= r) continue;
                        if (far > 1e-6)
                            _p.Set(ox * Js.Sign(x), oy * Js.Sign(y), oz * Js.Sign(z)).MultiplyScalar((r - far) / far);
                        else if (dy >= dx && dy >= dz) _p.Set(0, Js.Sign(y) * (r - dy), 0);
                        else if (dx >= dz) _p.Set(Js.Sign(x) * (r - dx), 0, 0);
                        else _p.Set(0, 0, Js.Sign(z) * (r - dz));
                        if (s.q != null) _p.ApplyQuaternion(s.q);
                        // Never into the floor.
                        _p.y = Math.Max(0, _p.y);
                        for (var n = 0; n < (a == b ? 1 : 2); n++)
                        {
                            var i = n == 0 ? a : b;
                            o[i * 3] = (float)(o[i * 3] + _p.x);
                            o[i * 3 + 1] = (float)(o[i * 3 + 1] + _p.y);
                            o[i * 3 + 2] = (float)(o[i * 3 + 2] + _p.z);
                        }
                    }
            for (var i = 0; i < o.Length; i += 3)
            {
                double x = o[i] - pos[i], y = o[i + 1] - pos[i + 1], z = o[i + 2] - pos[i + 2];
                var k = Math.Min(1, MOST / Math.Max(1e-6, V8.Hypot(x, y, z)));
                o[i] = (float)(pos[i] + x * k);
                o[i + 1] = (float)(pos[i + 1] + y * k);
                o[i + 2] = (float)(pos[i + 2] + z * k);
            }
            return o;
        }
    }
}
