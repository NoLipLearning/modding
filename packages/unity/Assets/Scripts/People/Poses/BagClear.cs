// From render/bagClear.ts (and `hangs` of render/heldMotion.ts)
using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;

namespace PaidLeave.People
{
    /// How the body stands to what it carries, in world space: the way it faces, and the way from the body out to the bag (or null).
    public sealed class Carrier { public Vector3 forward, away; }

    public sealed class BagHold
    {
        public double t = -1, @out, front;
        public Carrier carrier;
    }

    /// Keeps a carried bag out of the person carrying it. People hold a full bag a little away from themselves and hardly
    /// swing that arm, and so they do here: the bag is slid out from the body until all of it is clear, and the shoulder
    /// and elbow follow the hand. Next to a wall or in a doorway it comes round to the front instead. Works for any thing
    /// that hangs from the fist, on any body, and for the grocery bag hugged to the chest.
    public static class BagClear
    {
        /// The parts a bag can get into, and how far from its joint each one reaches (rig units).
        static readonly (Joint joint, double reach)[] Parts =
        {
            (Joint.Spine, 0.75),
            (Joint.Hips, 0.5),
            (Joint.HipL, 0.6),
            (Joint.HipR, 0.6),
            (Joint.KneeL, 0.6),
            (Joint.KneeR, 0.6),
        };
        /// Daylight between the bag and the body, and between the bag and the ground (m).
        const double Gap = 0.012;
        const double Floor = 0.04;
        /// More of it in front, where the knees come up.
        const double Knees = 0.035;
        /// How far a hugged bag may press into the clothes (m).
        const double Sink = 0.01;
        /// The furthest a bag is held away (m), and what is left of the arm's own swing with a bag in the hand.
        const double Most = 0.62;
        const double Swing = 0.3;
        /// How straight an arm with a bag on it is.
        const double Straight = 0.97;
        /// How fast the bag goes out, comes back in, and goes round to the front (per second).
        const double Out = 24;
        const double In = 0.8;
        const double Round = 5;
        /// Points closer together than this on the bag count as one (m).
        const double Grain = 0.04;

        static readonly Vector3 UP = new Vector3(0, 1, 0);
        static readonly Vector3 _p = new Vector3();
        static readonly Vector3 _a = new Vector3();
        static readonly Vector3 _b = new Vector3();
        static readonly Vector3 _c = new Vector3();
        static readonly Vector3 _at = new Vector3();
        static readonly Vector3 _to = new Vector3();
        static readonly Vector3 _hips = new Vector3();
        static readonly Vector3 _s = new Vector3();
        static readonly Vector3 _dir = new Vector3();
        static readonly Vector3 _right = new Vector3();
        static readonly Quaternion _q = new Quaternion();
        static readonly Quaternion _turn = new Quaternion();
        static readonly Vector3 _scale = new Vector3();

        static readonly (Joint joint, Matrix4 into, double far)[] near = new (Joint, Matrix4, double)[Parts.Length];

        static readonly Vector3 _along = new Vector3();
        static readonly Vector3 _side = new Vector3();
        static readonly Quaternion _hq = new Quaternion();
        static readonly Matrix4 _hm = new Matrix4();

        /// How a bag hangs from the fist (world space): `up` is up the handles, and the handles lie the way the fist
        /// does, but never far off the way the body faces, so it keeps its flat side to the leg. `rest` is how it sits in the hand.
        public static Quaternion Hangs(Object3D hand, Quaternion rest, Vector3 up, Vector3 forward, Quaternion @out)
        {
            hand.GetWorldQuaternion(_hq);
            _along.Set(1, 0, 0).ApplyQuaternion(rest).ApplyQuaternion(_hq);
            _along.AddScaledVector(up, -_along.Dot(up));
            if (forward != null)
            {
                double s = _along.Dot(forward) < 0 ? -1 : 1;
                _along.AddScaledVector(forward, 3 * s);
            }
            else if (_along.LengthSq() < 0.02) _along.Set(0, 0, 1).ApplyQuaternion(rest).ApplyQuaternion(_hq);
            _along.AddScaledVector(up, -_along.Dot(up)).Normalize();
            return @out.SetFromRotationMatrix(_hm.MakeBasis(_along, up, _side.CrossVectors(_along, up)));
        }

        /// Points all over a thing, in the space of `spot`: below the fist when it hangs from it (`top`), not its handles.
        public static List<Vector3> ShellOf(Object3D spot, double top = double.PositiveInfinity)
        {
            var seen = new Dictionary<(double, double, double), int>();
            var points = new List<Vector3>();
            void Add(Vector3 p)
            {
                if (p.y > top) return;
                // (The + 0 makes -0 and 0 the same place.)
                var key = (Js.Round(p.x / Grain) + 0.0, Js.Round(p.y / Grain) + 0.0, Js.Round(p.z / Grain) + 0.0);
                // The outermost of the ones that share a spot.
                if (!seen.TryGetValue(key, out var i))
                {
                    seen[key] = points.Count;
                    points.Add(p.Clone());
                }
                else if (p.x * p.x + p.z * p.z > points[i].x * points[i].x + points[i].z * points[i].z) points[i] = p.Clone();
            }
            void Into(Object3D o, Matrix4 m)
            {
                foreach (var c in o.children)
                {
                    c.UpdateMatrix();
                    var at = m.Clone().Multiply(c.matrix);
                    // Lines and points are no surface.
                    if (c is PaidLeave.Three.Mesh mesh && !(c is PaidLeave.Three.Line || c is LineSegments || c is PaidLeave.Three.Points))
                    {
                        var pos = mesh.geometry.GetAttribute("position");
                        var index = mesh.geometry.index;
                        var n = index?.count ?? pos.count;
                        void Corner(int i, Vector3 v) => v.FromBufferAttribute(pos, index != null ? index.GetX(i) : i).ApplyMatrix4(at);
                        for (var i = 0; i + 2 < n; i += 3)
                        {
                            Corner(i, _a);
                            Corner(i + 1, _b);
                            Corner(i + 2, _c);
                            var longest = Math.Max(_a.DistanceTo(_b), Math.Max(_b.DistanceTo(_c), _c.DistanceTo(_a)));
                            var k = Math.Min(16, Math.Ceiling(longest / Grain));
                            for (var u = 0; u <= k; u++)
                                for (var v = 0; u + v <= k; v++)
                                    Add(_p.Copy(_a).MultiplyScalar(1 - (u + v) / k).AddScaledVector(_b, u / k).AddScaledVector(_c, v / k));
                        }
                    }
                    Into(c, at);
                }
            }
            Into(spot, new Matrix4());
            return points;
        }

        /// The lowest a thing reaches below the fist when it is turned by `q` (its own units, never above it).
        static double BottomOf(IReadOnlyList<Vector3> shell, Quaternion q)
        {
            var y = 0.0;
            for (var i = 0; i < shell.Count; i++) y = Math.Min(y, _c.Copy(shell[i]).ApplyQuaternion(q).y);
            return y;
        }

        /// The side of a thing that faces back along `dir`, turned by `q` and `size` times as big: whatever it is slid
        /// clear of along `dir`, that side is the last to come out.
        static List<Vector3> NearSide(IReadOnlyList<Vector3> shell, Quaternion q, double size, Vector3 dir)
        {
            _a.CrossVectors(UP, dir).Normalize();
            _b.CrossVectors(dir, _a);
            var seen = new Dictionary<double, int>();
            var best = new List<Vector3>();
            var far = new List<double>();
            for (var i = 0; i < shell.Count; i++)
            {
                _c.Copy(shell[i]).MultiplyScalar(size).ApplyQuaternion(q);
                var key = Js.Round(_c.Dot(_a) / Grain) * 1000 + Js.Round(_c.Dot(_b) / Grain) + 0.0;
                var d = _c.Dot(dir);
                if (!seen.TryGetValue(key, out var at))
                {
                    seen[key] = best.Count;
                    best.Add(_c.Clone());
                    far.Add(d);
                }
                else if (d < far[at])
                {
                    far[at] = d;
                    best[at].Copy(_c);
                }
            }
            return best;
        }

        /// Moves the arm so that what hangs from its fist is clear of the body and the ground. `body.Depth` says how far outside
        /// a part of the body a spot is (its joint's space), `wall` how deep a spot is in a wall (world space).
        /// `raised` is how far the pose has the arm up in front, 0 (it hangs) to 1. A `hugged` thing is held to the chest
        /// in one arm instead: it rests on the body, whichever way the arm turns it.
        public static void ClearBag(Arm arm, Hung hung, Bones piv, IBodyParts body, Func<Vector3, double> wall, BagHold was, double t, double raised)
        {
            var spot = hung.spot;
            var shell = hung.shell;
            var rest = hung.rest;
            var hugged = hung.hugged;
            var root = piv.root;
            var dt = t - was.t;
            was.t = t;
            // The first picture, or a jump in the replay: straight there.
            var cut = dt < 0 || dt > 0.5;
            root.UpdateWorldMatrix(true, true);
            var forward = (was.carrier?.forward ?? new Vector3()).SetFromMatrixColumn(root.matrixWorld, 2);
            forward.y = 0;
            forward.Normalize();
            var away = was.carrier?.away ?? new Vector3();
            if (was.carrier == null) was.carrier = new Carrier();
            was.carrier.forward = forward;
            was.carrier.away = away;
            Object3D shoulder = arm.sh, elbow = arm.el;
            _right.CrossVectors(UP, forward).MultiplyScalar(shoulder.position.x > 0 ? 1 : -1);

            _s.SetFromMatrixPosition(shoulder.matrixWorld);
            Vector3 Fist() => _at.SetFromMatrixPosition(spot.matrixWorld);
            Fist();
            var hips = _hips.SetFromMatrixPosition(piv.hips.matrixWorld);
            var side = _p.Copy(_at).Sub(hips).Dot(_right);
            var ahead = _p.Dot(forward);
            // Beside the leg: the arm hardly swings with a bag on it. Held up in front, it stays as posed.
            var low = hugged ? 0 : 1 - raised;
            ahead *= 1 - low * (1 - Swing);
            // Which way is out: to the side of the leg, or forward from the belly.
            var own = hugged ? 1 : Math.Atan2(Math.Max(0, ahead - 0.12) * 2, Math.Max(0.05, side)) / (Math.PI / 2);

            // And it hangs all but straight, at one height whatever the legs are doing.
            var elbowAt = _a.SetFromMatrixPosition(elbow.matrixWorld);
            var length = (elbowAt.DistanceTo(_s) + elbowAt.DistanceTo(_at)) * Straight;
            var across = Math.Min(length * 0.95, Math.Abs(side + was.@out) - Math.Abs(_p.Copy(_s).Sub(hips).Dot(_right)));
            var height = _at.y + (_s.y - Math.Sqrt(length * length - across * across) - _at.y) * low;

            var quat = hugged ? spot.GetWorldQuaternion(_q) : Hangs(spot.parent, rest, UP, forward, _q);
            var gap = hugged ? -Sink : 0;
            var daylight = hugged ? 0 : Gap + Knees * was.front;
            spot.parent.UpdateWorldMatrix(true, false);
            spot.parent.matrixWorld.Decompose(new Vector3(), new Quaternion(), _scale);
            var size = _scale.x;
            var lowest = BottomOf(shell, quat) * size;
            for (var i = 0; i < Parts.Length; i++)
            {
                var (joint, reach) = Parts[i];
                near[i] = (joint, (near[i].into ?? new Matrix4()).Copy(piv[joint].matrixWorld).Invert(), reach + 0.05);
            }
            // How far a bag at `at` has to go before it can be clear of the body (m).
            double InBody(Vector3 at, List<Vector3> points)
            {
                double d = -1, ox = at.x, oy = at.y, oz = at.z;
                foreach (var (part, into, far) in near)
                {
                    var e = into.elements;
                    double e0 = e[0], e1 = e[1], e2 = e[2], e4 = e[4], e5 = e[5], e6 = e[6], e8 = e[8], e9 = e[9], e10 = e[10], e12 = e[12], e13 = e[13], e14 = e[14], most = far * far;
                    for (var i = 0; i < points.Count; i++)
                    {
                        var p = points[i];
                        double x = p.x + ox, y = p.y + oy, z = p.z + oz;
                        double px = e0 * x + e4 * y + e8 * z + e12, py = e1 * x + e5 * y + e9 * z + e13, pz = e2 * x + e6 * y + e10 * z + e14;
                        if (px * px + py * py + pz * pz < most) d = Math.Max(d, gap - body.Depth(part, _p.Set(px, py, pz)) * Rig.Scale);
                    }
                }
                return d;
            }
            // Where the fist goes with the bag `front` of the way round to the front, and how far out it had to be moved.
            double Place(double front, double least, Vector3 @out)
            {
                var turn = Math.Min(1, Math.Max(own, front)) * (Math.PI / 2);
                _dir.Copy(_right).MultiplyScalar(Math.Cos(turn)).AddScaledVector(forward, Math.Sin(turn));
                var round = Math.Max(0, front - own);
                @out.Copy(hips);
                @out.y = height;
                @out.AddScaledVector(_right, side * (1 - round * 0.7)).AddScaledVector(forward, ahead);
                var points = NearSide(shell, quat, size, _dir);
                // On from where it was a moment ago: that will nearly always do.
                var gone = Math.Max(0, least - daylight);
                @out.AddScaledVector(_dir, gone);
                for (var i = 0; i < 40 && gone < Most; i++)
                {
                    var d = InBody(@out, points);
                    if (d <= 0.001) break;
                    // Along the way out it is at least this much further.
                    var step = Math.Min(Math.Max(d, 0.004), Most - gone);
                    gone += step;
                    @out.AddScaledVector(_dir, step);
                }
                // The body's own measure goes flat just off the skin, so the daylight comes on top of touching.
                @out.AddScaledVector(_dir, daylight);
                return gone + daylight;
            }
            double InWall(Vector3 at)
            {
                var d = 0.0;
                if (wall == null) return d;
                // The side away from the body gets to the wall first.
                var outer = NearSide(shell, quat, size, _dir.Negate());
                _dir.Negate();
                for (var i = 0; i < outer.Count; i++) d = Math.Max(d, wall(_p.Copy(outer[i]).Add(at)));
                return d;
            }

            // No room beside them: round to the front, and back again once there is.
            double want = 0;
            if (wall != null)
            {
                Place(0, 0, _to);
                var beside = InWall(_to);
                if (beside > (was.front > 0.5 ? 0.0 : 0.02))
                {
                    Place(1, 0, _to);
                    if (InWall(_to) < beside - 0.02) want = 1;
                }
            }
            was.front = cut ? want : was.front + (want - was.front) * (1 - Math.Exp(-Round * dt));
            var held = cut ? 0 : was.@out * Math.Exp(-In * dt);
            var need = Place(was.front, held, _to);
            was.@out = cut || need < held ? Math.Max(need, held) : held + (need - held) * (1 - Math.Exp(-Out * dt));
            if (was.@out < need) _to.AddScaledVector(_dir, was.@out - need);
            away.Copy(_dir);
            if (!hugged) _to.y = Math.Max(_to.y, Hills.Y(_to.x, _to.z) + Floor - lowest);

            // The arm follows: the elbow opens or bends, the shoulder turns. The fist is not quite in line with the
            // forearm, so it is put right again from where it ended up.
            for (var i = 0; i < 3; i++)
            {
                _s.SetFromMatrixPosition(shoulder.matrixWorld);
                var joint = _a.SetFromMatrixPosition(elbow.matrixWorld);
                var upper = joint.DistanceTo(_s);
                var fore = joint.DistanceTo(Fist());
                if (_at.DistanceTo(_to) < 0.003) break;
                _b.Copy(_to).Sub(_s);
                // Too far for a straight arm: the hand comes up, so the bag still goes all the way out.
                var most = upper + fore - 0.004;
                var flat = Math.Min(most - 0.01, V8.Hypot(_b.x, _b.z));
                if (_b.Length() > most) _b.y = -Math.Sqrt(most * most - flat * flat);
                var reach = Math.Max(Math.Abs(upper - fore) + 0.02, Math.Min(most, _b.Length()));
                var now = _at.DistanceTo(_s);
                double BendOf(double d) => Math.Acos(Math.Max(-1, Math.Min(1, (d * d - upper * upper - fore * fore) / (2 * upper * fore))));
                elbow.rotation.x = Math.Min(0, elbow.rotation.x - (BendOf(reach) - BendOf(now)));
                shoulder.UpdateWorldMatrix(false, true);
                var from = Fist().Sub(_s).Normalize();
                // In the chest's space, where the shoulder turns.
                _turn.SetFromUnitVectors(from, _b.Normalize());
                shoulder.parent.GetWorldQuaternion(_q);
                shoulder.quaternion.Premultiply(_turn.Premultiply(_q.Clone().Invert()).Multiply(_q));
                shoulder.UpdateWorldMatrix(false, true);
            }
        }
    }
}
