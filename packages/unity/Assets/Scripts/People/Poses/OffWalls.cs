// From render/offWalls.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;
using PaidLeave.Sim;
using PaidLeave.Three;

namespace PaidLeave.People
{
    /// How the thing in somebody's fist was tipped last time.
    public sealed class Tip
    {
        public double t = -1;
        public readonly Quaternion q = new Quaternion();
        public double angle;
    }

    /// Keeps people's arms and guns out of walls, counters and cars. The boxes are the ones the rules use, so a hand
    /// stops where a bullet does, and the panes of the windows, which a bullet goes through but arms don't.
    public static class OffWalls
    {
        static readonly Regex Seats = new Regex("^(streetprop|bench|furniture:(chair|bed|sofa|bench|toilet))$");
        /// How far over a car's box the shoulders of the people in it are, at most (m). On its bonnet is higher.
        const double Seated = 0.36;
        /// And over a chair or a bench, which can be lower than its back (m).
        const double OnSeat = 0.75;
        /// Half how thick a pane counts as (m): as deep as the wall round it, because a palm may sink in a little and glass hides nothing.
        const double Pane = 0.06;
        /// Further than an arm and a long gun reach (m).
        const double Near = 1.5;
        /// The level's boxes by the square (m) somebody near them stands in: a town has thousands.
        const double Square = 6;
        static int Key(double x, double z) => (int)(Math.Floor(x / Square) * 4096 + Math.Floor(z / Square));
        static Dictionary<int, List<Solid>> walls = new Dictionary<int, List<Solid>>();
        /// The boxes of the call's own car where it was parked, and whether they count in this picture.
        static HashSet<Solid> parked = new HashSet<Solid>();
        static bool driven;
        static List<Solid> cars = new List<Solid>();
        /// The same cars in the shape they are drawn in, for whatever lands on one.
        static List<CarSolid> metal = new List<CarSolid>();
        public static IReadOnlyList<CarSolid> CarsNow() => metal;

        /// All the boxes by their squares.
        public static IReadOnlyDictionary<int, List<Solid>> WallsNow() => walls;

        /// Called when a level's view is built.
        public static void SetWalls(Level level)
        {
            walls = new Dictionary<int, List<Solid>>();
            parked = new HashSet<Solid>();
            driven = false;
            cars = new List<Solid>();
            metal = new List<CarSolid>();
            var own = level.props.Find(p => p.id == PaidLeave.Sim.Points.STOP_CAR)?.pos;
            var geometry = SharedInterior.LevelGeometry(level);
            void Add(Solid s)
            {
                int At(double v) => (int)Math.Floor(v / Square);
                for (var i = At(s.x - s.hx - Near); i <= At(s.x + s.hx + Near); i++)
                    for (var j = At(s.z - s.hz - Near); j <= At(s.z + s.hz + Near); j++)
                    {
                        var k = i * 4096 + j;
                        if (walls.TryGetValue(k, out var here)) here.Add(s);
                        else walls[k] = new List<Solid> { s };
                    }
            }
            foreach (var c in geometry.colliders)
            {
                var s = new Solid { x = c.center.x, y = c.center.y, z = c.center.z, hx = c.half.x, hy = c.half.y, hz = c.half.z, sin = 0, cos = 1, car = c.tag == "car", seat = Seats.IsMatch(c.tag ?? ""), light = PaidLeave.Sim.Mayhem.On && PaidLeave.Sim.Mayhem.Light(level, c) };
                if (own != null && c.tag == "car" && V8.Hypot(s.x - own.x, s.z - own.z) < 0.6) parked.Add(s);
                Add(s);
            }
            // Only windows have a pane: a doorway has none, so arms go out through an open door.
            foreach (var g in geometry.glass)
                Add(new Solid { x = g.center.x, y = g.center.y, z = g.center.z, hx = Math.Max(Pane, g.half.x), hy = g.half.y, hz = Math.Max(Pane, g.half.z), sin = 0, cos = 1, glass = true });
        }

        /// Half a car's width and length, and how high it is solid: up to the windows, which can be open.
        static (double, double, double) SizeOf(FrameCars c) =>
            c.engine == true ? (1.2, 3.4, 2.4)
            : c.ambulance == true ? (0.98, 2.35, 2.3)
            : c.hirail == true ? (0.9, 2.85, 0.95)
            : (0.88, 2.28, 0.86);

        /// The cars where they are in this picture.
        public static void SetCarsAt(IReadOnlyList<FrameCars> list)
        {
            // The call's stopped car is in the level too, where it was parked: one that can drive is where it is now.
            driven = false;
            metal = new List<CarSolid>();
            cars = new List<Solid>();
            if (list == null) return;
            for (var i = 0; i < list.Count; i++)
            {
                var c = list[i];
                if (c.stopped == true) driven = true;
                var car = new CarSolidCar { pos = c.pos, yaw = c.yaw, suv = c.suv, ambulance = c.ambulance, engine = c.engine, speed = c.speed };
                if (c.hirail == true) car.half = new XZ { x = 0.92, z = 2.95 };
                metal.Add(RagdollCarSolid.CarSolid(car));
                var (hx, hz, top) = SizeOf(c);
                var open = c.engine == true || c.ambulance == true;
                cars.Add(new Solid { x = c.pos.x, y = c.pos.y + top / 2 + 0.1, z = c.pos.z, hx = hx, hy = top / 2 - 0.1, hz = hz, sin = Math.Sin(c.yaw), cos = Math.Cos(c.yaw), open = open, car = true });
            }
        }

        /// The level's boxes round a spot, without the cars and the window panes.
        public static IReadOnlyList<Solid> WallsBy(double x, double z) =>
            walls.TryGetValue(Key(x, z), out var here) ? here.FindAll(s => !s.car && !s.glass) : new List<Solid>();

        /// Chairs, tables and bins that were knocked away: no longer where the level has them (`gone`, their middles there), but here.
        static List<Solid> flung = new List<Solid>();
        static HashSet<(double, double)> gone = new HashSet<(double, double)>();
        public static void SetFlung(List<Solid> now, HashSet<(double, double)> from) => (flung, gone) = (now, from);

        public static List<Solid> SolidsBy(Vector3 p)
        {
            bool By(Solid s)
            {
                var r = s.sin != 0 || s.open ? Math.Max(s.hx, s.hz) : 0;
                return Math.Abs(p.x - s.x) < (r != 0 ? r : s.hx) + Near &&
                    Math.Abs(p.z - s.z) < (r != 0 ? r : s.hz) + Near &&
                    Math.Abs(p.y - s.y) < s.hy + Near;
            }
            var found = new List<Solid>();
            if (walls.TryGetValue(Key(p.x, p.z), out var here))
                foreach (var s in here)
                    if (By(s) && !(driven && parked.Contains(s)) && !(s.light && gone.Contains((s.x, s.z)))) found.Add(s);
            foreach (var s in cars)
                if (By(s)) found.Add(s);
            foreach (var s in flung)
                // Nobody bends out of himself.
                if (s.whose != null && V8.Hypot(V8.Hypot(p.x - s.whose.x, p.z - s.whose.z), p.y - s.whose.y) < 0.15) continue;
                else if (V8.Hypot(V8.Hypot(p.x - s.x, p.z - s.z), p.y - s.y) < Near + V8.Hypot(V8.Hypot(s.hx, s.hz), s.hy)) found.Add(s);
            return found;
        }

        /// Chest, belly, head and arms of everybody on their feet, as they were drawn last, and when: other people's hands keep out of them.
        static readonly Dictionary<object, (double t, Solid[] parts)> standing = new Dictionary<object, (double, Solid[])>();
        static readonly List<object> left = new List<object>();
        static double swept;
        static readonly Vector3 _half = new Vector3();

        /// From joint to joint: how far along it, and half how wide and deep an everyday body is there (rig units).
        static readonly (Joint on, string name, double from, double to, double wide, double deep)[] Parts =
        {
            (Joint.Spine, "spine", -0.05, 0.42, 0.17, 0.12), (Joint.Neck, "neck", 0.08, 0.5, 0.2, 0.2), (Joint.Hips, "hips", -0.12, 0.08, 0.16, 0.12),
            (Joint.ShoulderL, "shoulderL", 0.02, -0.3, 0.06, 0.06), (Joint.ElbowL, "elbowL", 0, -0.24, 0.05, 0.05), (Joint.HandL, "handL", 0, -0.24, 0.045, 0.045),
            (Joint.ShoulderR, "shoulderR", 0.02, -0.3, 0.06, 0.06), (Joint.ElbowR, "elbowR", 0, -0.24, 0.05, 0.05), (Joint.HandR, "handR", 0, -0.24, 0.045, 0.045),
        };

        /// The same for this very body: a big man's belly and sleeves are twice an everyday one's.
        public static (double x, double z, double wide, double deep)[] Girth(IBodyParts body)
        {
            var all = new (double, double, double, double)[Parts.Length];
            var at = new Vector3();
            for (var i = 0; i < Parts.Length; i++)
            {
                var (_, name, from, to, wide, deep) = Parts[i];
                // How far it is to the skin to each side, at the thickest spot.
                double Far(double dx, double dz)
                {
                    var most = 0.0;
                    for (var k = 1; k < 5; k++)
                    {
                        var far = 0.0;
                        while (far < 0.6 && body.Depth(name, at.Set(dx * (far + 0.015), from + (to - from) * k / 5, dz * (far + 0.015))) < 0) far += 0.015;
                        most = Math.Max(most, far);
                    }
                    return most;
                }
                double l = Far(-1, 0), r = Far(1, 0), b = Far(0, -1), f = Far(0, 1);
                all[i] = l + r < 0.03 || b + f < 0.03 ? (0, 0, wide, deep) : ((r - l) / 2, (f - b) / 2, (l + r) / 2, (b + f) / 2);
            }
            return all;
        }

        /// He stands like this now.
        public static void Stands(object who, Bones b, (double x, double z, double wide, double deep)[] girth, double t)
        {
            if (!standing.TryGetValue(who, out var s))
            {
                s.parts = new Solid[Parts.Length];
                for (var i = 0; i < Parts.Length; i++) s.parts[i] = new Solid { turn = new Quaternion() };
            }
            b.spine.UpdateWorldMatrix(true, true);
            for (var i = 0; i < Parts.Length; i++)
            {
                var (on, _, from, to, _, _) = Parts[i];
                var (mx, mz, wide, deep) = girth[i];
                var x = s.parts[i];
                b[on].matrixWorld.Decompose(_p, x.turn, _half);
                _p.Set(mx, (from + to) / 2, mz).ApplyMatrix4(b[on].matrixWorld);
                (x.x, x.y, x.z) = (_p.x, _p.y, _p.z);
                (x.hx, x.hy, x.hz) = (wide * _half.x, Math.Abs(from - to) / 2 * _half.y, deep * _half.z);
            }
            standing[who] = (t, s.parts);
            if (Math.Abs(t - swept) < 1) return;
            swept = t;
            left.Clear();
            foreach (var (k, v) in standing) if (Math.Abs(v.t - t) > 1) left.Add(k);
            foreach (var k in left) standing.Remove(k);
        }

        /// Adds whoever stands within reach of `p`, but not `who` himself.
        public static void OthersBy(Vector3 p, object who, double t, List<Solid> to)
        {
            foreach (var (k, v) in standing)
            {
                if (k == who || Math.Abs(v.t - t) > 0.1) continue;
                var chest = v.parts[0];
                if (Math.Abs(chest.x - p.x) > Near || Math.Abs(chest.z - p.z) > Near || Math.Abs(chest.y - p.y) > Near) continue;
                to.AddRange(v.parts);
            }
        }

        /// How much room there is in front of somebody's chest (`spine`) until the next person (m).
        public static double RoomAhead(Object3D spine, object who, double t)
        {
            var room = 9.0;
            _back.SetFromRotationMatrix(spine.matrixWorld).Invert();
            _s.Set(0, 0.25, 0).ApplyMatrix4(spine.matrixWorld);
            foreach (var (k, v) in standing)
            {
                if (k == who || Math.Abs(v.t - t) > 0.1 || Math.Abs(v.parts[0].x - _s.x) > Near || Math.Abs(v.parts[0].z - _s.z) > Near) continue;
                for (var i = 0; i < v.parts.Length; i++)
                {
                    var s = v.parts[i];
                    // His hands move about too much to go by, and his head is above.
                    if (i == 1 || i == 5 || i == 8) continue;
                    var thick = Math.Max(s.hx, s.hz);
                    _p.Set(s.x - _s.x, s.y - _s.y, s.z - _s.z).ApplyQuaternion(_back);
                    if (_p.z > 0 && Math.Abs(_p.x) < 0.24 + thick && Math.Abs(_p.y) < 0.2 + s.hy) room = Math.Min(room, _p.z - thick);
                }
            }
            return room;
        }

        static readonly Vector3 _p = new Vector3();
        static readonly Vector3 _s = new Vector3();
        static readonly Quaternion _back = new Quaternion();
        static Vector3 Into(Solid s, Vector3 w, Vector3 @out)
        {
            var dx = w.x - s.x;
            var dz = w.z - s.z;
            if (s.turn != null) return @out.Set(dx, w.y - s.y, dz).ApplyQuaternion(_back.Copy(s.turn).Invert());
            return @out.Set(dx * s.cos - dz * s.sin, w.y - s.y, dx * s.sin + dz * s.cos);
        }
        static double Part(Vector3 v, int k) => k == 0 ? v.x : k == 1 ? v.y : v.z;
        static double Half(Solid s, int k) => k == 0 ? s.hx : k == 1 ? s.hy : s.hz;

        /// How deep a point `w` is in any of them (m), and in `n` the way out. `from` is the shoulder: an arm goes back
        /// out of the side it came in by, and somebody whose shoulder is inside (in a car seat) is left alone.
        public static double DeepIn(IReadOnlyList<Solid> near, Vector3 w, Vector3 from, double r, Vector3 n)
        {
            var deep = 0.0;
            for (var i = 0; i < near.Count; i++)
            {
                var s = near[i];
                Into(s, w, _p);
                Into(s, from, _s);
                if ((s.car || s.seat) && Math.Abs(_s.x) < s.hx && Math.Abs(_s.z) < s.hz)
                {
                    if (_s.y < s.hy + (s.seat ? OnSeat : Seated)) continue;
                }
                var best = 0.0;
                var axis = -1;
                // The side the line from the shoulder goes in by. A gun can be right through a thin wall and out of the back.
                for (var k = 0; k < 3; k++)
                {
                    var at = Part(_s, k);
                    double side = at < 0 ? -1 : 1;
                    var start = side * at - Half(s, k);
                    var past = Half(s, k) + r - side * Part(_p, k);
                    if (start < 0 || past <= 0 || (k == 1 && at < 0 && s.turn == null)) continue;
                    var u = Math.Min(1, start / Math.Max(1e-6, start + past - r));
                    var hits = true;
                    for (var o = 0; o < 3 && hits; o++)
                        hits = o == k || Math.Abs(Part(_s, o) + (Part(_p, o) - Part(_s, o)) * u) <= Half(s, o) + r;
                    if (!hits) continue;
                    if (s.open && k == 2) break;
                    best = past;
                    axis = k;
                    break;
                }
                if (axis < 0 || best <= deep) continue;
                deep = best;
                var to = Part(_s, axis);
                double sign = to > 0 ? 1 : to < 0 ? -1 : 0;
                if (s.turn != null) n.Set(axis == 0 ? sign : 0, axis == 1 ? sign : 0, axis == 2 ? sign : 0).ApplyQuaternion(s.turn);
                else if (axis == 1) n.Set(0, sign, 0);
                else if (axis == 0) n.Set(sign * s.cos, 0, -sign * s.sin);
                else n.Set(sign * s.sin, 0, sign * s.cos);
            }
            return deep;
        }

        static readonly Vector3 _tip = new Vector3();
        static readonly Vector3 _grip = new Vector3();
        static readonly Vector3 _n = new Vector3();
        static readonly Vector3 _far = new Vector3();
        static readonly Vector3 _axis = new Vector3();
        static readonly Quaternion _hand = new Quaternion();
        /// How fast it tips (per second), and the most it may turn (radians a second): a gun swings up, it doesn't snap.
        const double TipRate = 13;
        const double TipFastest = 7;
        /// The furthest something in a fist is tipped, and in how many steps.
        const double TipMost = 1.6;
        const int Steps = 16;

        /// Tips what is in the fist (`held`, whose space `corners` are in) until it is out of the wall and out of the
        /// ground: a long gun held close to a wall goes muzzle up, and a big thing by the leg swings clear of the floor.
        public static void TipUp(Object3D held, IReadOnlyList<Vector3> corners, IReadOnlyList<Solid> near, Vector3 from, Func<double, double, double> floor, Tip was, double t)
        {
            was.angle = TipTo(held, corners, near, from, floor, was.angle);
            var dt = t - was.t;
            was.t = t;
            // The first picture, or a jump in the replay: straight there.
            if (dt < 0 || dt > 0.5)
            {
                was.q.Copy(held.quaternion);
                return;
            }
            var far = was.q.AngleTo(held.quaternion);
            if (far > 1e-6)
                was.q.Slerp(held.quaternion, Math.Min(1 - Math.Exp(-TipRate * dt), TipFastest * dt / far));
            held.quaternion.Copy(was.q);
        }

        /// Tips it all the way, and says how far that was. `last` is how far it was tipped a moment ago.
        static double TipTo(Object3D held, IReadOnlyList<Vector3> corners, IReadOnlyList<Solid> near, Vector3 from, Func<double, double, double> floor, double last)
        {
            held.quaternion.Identity();
            if (corners.Count == 0) return 0;
            held.UpdateWorldMatrix(true, false);
            _grip.SetFromMatrixPosition(held.matrixWorld);
            var far = 0.0;
            double Deep()
            {
                var d = 0.0;
                for (var i = 0; i < corners.Count; i++)
                {
                    _tip.Copy(corners[i]).ApplyMatrix4(held.matrixWorld);
                    d = Math.Max(d, Math.Max(floor(_tip.x, _tip.z) - _tip.y, DeepIn(near, _tip, from, 0, _n)));
                }
                return d;
            }
            var least = Deep();
            // Tipped already: it stays up until there is really room.
            if (least < (last != 0 ? 0.005 : 0.03)) return 0;
            for (var i = 0; i < corners.Count; i++)
            {
                _tip.Copy(corners[i]).ApplyMatrix4(held.matrixWorld).Sub(_grip);
                if (_tip.LengthSq() > far)
                {
                    far = _tip.LengthSq();
                    _far.Copy(_tip);
                }
            }
            // Round the level line across the way it points: its far end rises.
            _axis.Set(-_far.z, 0, _far.x);
            if (_axis.LengthSq() < 1e-6) return 0;
            _axis.Normalize();
            held.parent.GetWorldQuaternion(_hand);
            _axis.ApplyQuaternion(_hand.Invert());
            double At(double angle)
            {
                held.quaternion.SetFromAxisAngle(_axis, angle);
                held.UpdateWorldMatrix(false, false);
                return Deep();
            }
            var best = 0.0;
            // What did a moment ago still does, unless another way is clearly better: or it goes back and forth.
            if (last != 0)
            {
                var d = At(last);
                if (d < least) { least = d - 0.01; best = last; }
            }
            for (var i = 1; i <= Steps && least > 0.02; i++)
            {
                var angle = (double)i / Steps * TipMost;
                var d = At(angle);
                if (d < least - 0.004) { least = d; best = angle; }
            }
            held.quaternion.SetFromAxisAngle(_axis, best);
            return best;
        }
    }
}
