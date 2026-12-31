using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using PaidLeave.Town;
using static PaidLeave.Town.BodyFits;
using static PaidLeave.Town.ItemModels;
using static PaidLeave.Town.Materials;
using static PaidLeave.Town.PartKits;
using static PaidLeave.Town.Style;
using static PaidLeave.Town.WeaponModels;

using static PaidLeave.Items.Bits;
using Js = PaidLeave.Town.Js;

namespace PaidLeave.Items
{
    /// As `render/bagClear.ts`.
    public static class Bags
    {
        /// The parts a bag can get into, and how far from its joint each one reaches (rig units).
        public static readonly (string, double)[] PARTS = new (string, double)[] { ("spine", 0.75), ("hips", 0.5), ("hipL", 0.6), ("hipR", 0.6), ("kneeL", 0.6), ("kneeR", 0.6) };

        /// Daylight between the bag and the body, and between the bag and the ground (m).
        public const double GAP = 0.012;
        public const double FLOOR = 0.04;
        /// More of it in front, where the knees come up.
        public const double KNEES = 0.035;
        /// How far a hugged bag may press into the clothes (m).
        public const double SINK = 0.01;
        /// The furthest a bag is held away (m), and what is left of the arm's own swing with a bag in the hand.
        public const double MOST = 0.62;
        public const double SWING = 0.3;
        /// How straight an arm with a bag on it is.
        public const double STRAIGHT = 0.97;
        /// How fast the bag goes out, comes back in, and goes round to the front (per second).
        public const int OUT = 24;
        public const double IN = 0.8;
        public const int ROUND = 5;
        /// Points closer together than this on the bag count as one (m).
        public const double GRAIN = 0.04;

        public sealed class BagHold
        {
            public double t = -1;
            public double @out;
            public double front;
            public Carrier carrier;
        }

                public static readonly Vector3 UP = new Vector3(0, 1, 0);
        public static readonly Vector3 _p = new Vector3();
        public static readonly Vector3 _a = new Vector3();
        public static readonly Vector3 _b = new Vector3();
        public static readonly Vector3 _c = new Vector3();
        public static readonly Vector3 _at = new Vector3();
        public static readonly Vector3 _to = new Vector3();
        public static readonly Vector3 _hips = new Vector3();
        public static readonly Vector3 _s = new Vector3();
        public static readonly Vector3 _dir = new Vector3();
        public static readonly Vector3 _right = new Vector3();
        public static readonly Quaternion _q = new Quaternion();
        public static readonly Quaternion _turn = new Quaternion();
        public static readonly Vector3 _scale = new Vector3();

        static double WorldScale(Object3D o)
        {
            o.matrixWorld.Decompose(new Vector3(), new Quaternion(), _scale);
            return _scale.x;
        }

        /// Points all over a thing, in the space of `spot`: below the fist when it hangs from it (`top`), not its handles.
        public static List<Vector3> ShellOf(Object3D spot, double top = double.PositiveInfinity)
        {
            var seen = new JsMap<string, Vector3>();
            void Add(Vector3 p)
            {
                if (p.y > top)
                    return;
                var key = $"{Math.Floor(p.x / GRAIN + 0.5)} {Math.Floor(p.y / GRAIN + 0.5)} {Math.Floor(p.z / GRAIN + 0.5)}";
                var old = seen.Get(key);
                // The outermost of the ones that share a spot.
                if (old == null || p.x * p.x + p.z * p.z > old.x * old.x + old.z * old.z)
                    seen.Set(key, p.Clone());
            }
            void Into(Object3D o, Matrix4 m)
            {
                foreach (var c in o.children)
                {
                    c.UpdateMatrix();
                    var at = m.Clone().Multiply(c.matrix);
                    if (c is Mesh mesh)
                    {
                        var pos = mesh.geometry.GetAttribute("position");
                        var index = mesh.geometry.index;
                        double n = index?.count ?? pos.count;
                        Vector3 Corner(int i, Vector3 v) => v.FromBufferAttribute(pos, index != null ? index.GetX(i) : i).ApplyMatrix4(at);
                        for (var i = 0; i + 2 < n; i += 3)
                        {
                            Corner(i, _a);
                            Corner(i + 1, _b);
                            Corner(i + 2, _c);
                            double @long = Js.Max(_a.DistanceTo(_b), _b.DistanceTo(_c), _c.DistanceTo(_a));
                            double k = Math.Min(16, Math.Ceiling(@long / GRAIN));
                            for (var u = 0; u <= k; u++)
                                for (var v = 0; u + v <= k; v++)
                                    Add(_p.Copy(_a).MultiplyScalar(1 - (u + v) / k).AddScaledVector(_b, u / k).AddScaledVector(_c, v / k));
                        }
                    }
                    Into(c, at);
                }
            }
            Into(spot, new Matrix4());
            return Js.Cat<Vector3>(seen.Values());
        }

        /// The lowest a thing reaches below the fist when it is turned by `q` (its own units, never above it).
        public static double BottomOf(List<Vector3> shell, Quaternion q)
        {
            double y = 0;
            foreach (var p in shell)
                y = Math.Min(y, _c.Copy(p).ApplyQuaternion(q).y);
            return y;
        }

        sealed class Near { public Vector3 p; public double d; }
        /// The side of a thing that faces back along `dir`, turned by `q` and `size` times as big: whatever it is slid
        /// clear of along `dir`, that side is the last to come out.
        public static List<Vector3> NearSide(List<Vector3> shell, Quaternion q, double size, Vector3 dir)
        {
            _a.CrossVectors(UP, dir).Normalize();
            _b.CrossVectors(dir, _a);
            var best = new JsMap<double, Near>();
            foreach (var s in shell)
            {
                _c.Copy(s).MultiplyScalar(size).ApplyQuaternion(q);
                double key = Math.Floor(_c.Dot(_a) / GRAIN + 0.5) * 1000 + Math.Floor(_c.Dot(_b) / GRAIN + 0.5);
                double d = _c.Dot(dir);
                var old = best.Get(key);
                if (old == null)
                    best.Set(key, new Near { p = _c.Clone(), d = d });
                else if (d < old.d)
                {
                    old.d = d;
                    old.p.Copy(_c);
                }
            }
            return best.Values().Map(b => b.p);
        }

        /// Moves the arm so that what hangs from its fist is clear of the body and the ground. `depth` is how far
        /// outside a part of the body a spot is (its joint's space), `wall` how deep a spot is in a wall (world space).
        public static void ClearBag(People.Arm arm, Object3D spot, List<Vector3> shell, Func<string, Object3D> piv, Object3D root, Func<string, Vector3, double> depth, Func<double, double, double> floor, Func<Vector3, double> wall, Quaternion rest, BagHold was, double t, double raised, bool hugged = false)
        {
            double dt = t - was.t;
            was.t = t;
            // The first picture, or a jump in the replay: straight there.
            var cut = dt < 0 || dt > 0.5;
            root.UpdateWorldMatrix(true, true);
            var forward = (was.carrier?.forward ?? new Vector3()).SetFromMatrixColumn(root.matrixWorld, 2);
            forward.SetY(0).Normalize();
            var away = was.carrier?.away ?? new Vector3();
            was.carrier = new Carrier { forward = forward, away = away };
            _right.CrossVectors(UP, forward).MultiplyScalar(Js.Or(Math.Sign(arm.sh.position.x), -1));
            var (shoulder, elbow) = (arm.sh, arm.el);
            _s.SetFromMatrixPosition(shoulder.matrixWorld);
            Vector3 Fist() => _at.SetFromMatrixPosition(spot.matrixWorld);
            Fist();
            var hips = _hips.SetFromMatrixPosition(piv("hips").matrixWorld);
            double side = _p.Copy(_at).Sub(hips).Dot(_right);
            double ahead = _p.Dot(forward);
            // Beside the leg: the arm hardly swings with a bag on it. Held up in front, it stays as posed.
            double low = hugged ? 0 : 1 - raised;
            ahead *= 1 - low * (1 - SWING);
            // Which way is out: to the side of the leg, or forward from the belly.
            double own = hugged ? 1 : Math.Atan2(Math.Max(0, ahead - 0.12) * 2, Math.Max(0.05, side)) / (Math.PI / 2);
            // And it hangs all but straight, at one height whatever the legs are doing.
            var elbowAt = _a.SetFromMatrixPosition(elbow.matrixWorld);
            double @long = (elbowAt.DistanceTo(_s) + elbowAt.DistanceTo(_at)) * STRAIGHT;
            double across = Math.Min(@long * 0.95, Math.Abs(side + was.@out) - Math.Abs(_p.Copy(_s).Sub(hips).Dot(_right)));
            double height = _at.y + (_s.y - Math.Sqrt(@long * @long - across * across) - _at.y) * low;
            var quat = hugged ? spot.GetWorldQuaternion(_q) : HeldMotion.Hangs(spot.parent, rest, UP, forward, _q);
            double gap = hugged ? -SINK : 0;
            double daylight = hugged ? 0 : GAP + KNEES * was.front;
            double size = WorldScale(spot.parent);
            double lowest = BottomOf(shell, quat) * size;
            var parts = PARTS.FlatMap(t0 =>
            {
                var (name, reach) = t0;
                var o = piv(name);
                if (o == null)
                    return new List<(string, Matrix4, double)>();
                var into = o.matrixWorld.Clone().Invert();
                return new List<(string, Matrix4, double)> { (name, into, reach + 0.05) };
            });
            /// How far a bag at `at` has to go before it can be clear of the body (m).
            double InBody(Vector3 at, List<Vector3> points)
            {
                double d = -1;
                foreach (var (name, into, far) in parts)
                    foreach (var p in points)
                    {
                        _p.Copy(p).Add(at).ApplyMatrix4(into);
                        if (_p.LengthSq() < far * far)
                            d = Math.Max(d, gap - depth(name, _p) * People.Rig.Scale);
                    }
                return d;
            }
            /// Where the fist goes with the bag `front` of the way round to the front, and how far out it had to be moved.
            double Place(double front, double least, Vector3 @out)
            {
                double turn = Math.Min(1, Math.Max(own, front)) * (Math.PI / 2);
                _dir.Copy(_right).MultiplyScalar(Math.Cos(turn)).AddScaledVector(forward, Math.Sin(turn));
                double round = Math.Max(0, front - own);
                @out.Copy(hips).SetY(height).AddScaledVector(_right, side * (1 - round * 0.7)).AddScaledVector(forward, ahead);
                var points = NearSide(shell, quat, size, _dir);
                // On from where it was a moment ago: that will nearly always do.
                double gone = Math.Max(0, least - daylight);
                @out.AddScaledVector(_dir, gone);
                for (var i = 0; i < 40 && gone < MOST; i++)
                {
                    double d = InBody(@out, points);
                    if (d <= 0.001)
                        break;
                    // Along the way out it is at least this much further.
                    double step = Math.Min(Math.Max(d, 0.004), MOST - gone);
                    gone += step;
                    @out.AddScaledVector(_dir, step);
                }
                // The body's own measure goes flat just off the skin, so the daylight comes on top of touching.
                @out.AddScaledVector(_dir, daylight);
                return gone + daylight;
            }
            double InWall(Vector3 at)
            {
                double d = 0;
                if (wall == null)
                    return d;
                // The side away from the body gets to the wall first.
                var outer = NearSide(shell, quat, size, _dir.Negate());
                _dir.Negate();
                foreach (var p in outer)
                    d = Math.Max(d, wall(_p.Copy(p).Add(at)));
                return d;
            }
            // No room beside them: round to the front, and back again once there is.
            double want = 0;
            if (wall != null)
            {
                Place(0, 0, _to);
                double beside = InWall(_to);
                if (beside > (was.front > 0.5 ? 0.0 : 0.02))
                {
                    Place(1, 0, _to);
                    if (InWall(_to) < beside - 0.02)
                        want = 1;
                }
            }
            was.front = cut ? want : was.front + (want - was.front) * (1 - Math.Exp(-ROUND * dt));
            double held = cut ? 0 : was.@out * Math.Exp(-IN * dt);
            double need = Place(was.front, held, _to);
            was.@out = cut || need < held ? Math.Max(need, held) : held + (need - held) * (1 - Math.Exp(-OUT * dt));
            if (was.@out < need)
                _to.AddScaledVector(_dir, was.@out - need);
            away.Copy(_dir);
            if (!hugged)
                _to.y = Math.Max(_to.y, floor(_to.x, _to.z) + FLOOR - lowest);
            // The arm follows: the elbow opens or bends, the shoulder turns. The fist is not quite in line with the
            // forearm, so it is put right again from where it ended up.
            for (var i = 0; i < 3; i++)
            {
                _s.SetFromMatrixPosition(shoulder.matrixWorld);
                var joint = _a.SetFromMatrixPosition(elbow.matrixWorld);
                double upper = joint.DistanceTo(_s);
                double fore = joint.DistanceTo(Fist());
                if (_at.DistanceTo(_to) < 0.003)
                    break;
                _b.Copy(_to).Sub(_s);
                // Too far for a straight arm: the hand comes up, so the bag still goes all the way out.
                double most = upper + fore - 0.004;
                double flat = Math.Min(most - 0.01, Js.Hypot(_b.x, _b.z));
                if (_b.Length() > most)
                    _b.y = -Math.Sqrt(most * most - flat * flat);
                double reach = Math.Max(Math.Abs(upper - fore) + 0.02, Math.Min(most, _b.Length()));
                double now = _at.DistanceTo(_s);
                double BendOf(double d) =>
                    Math.Acos(Math.Max(-1, Math.Min(1, (d * d - upper * upper - fore * fore) / (2 * upper * fore))));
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
