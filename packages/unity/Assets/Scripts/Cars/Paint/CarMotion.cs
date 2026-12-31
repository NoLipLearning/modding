using System;
using System.Collections.Generic;
using PaidLeave.Three;

namespace PaidLeave.CarPaint
{
    using Mesh = PaidLeave.Three.Mesh;

    /// Car body motion (carMotion.ts), drawn only: the body dips its nose under braking, squats under throttle, leans out of turns and bobs
    /// after a hit. Used where the real springs (Cars/Cars.cs) are not.
    public sealed class CarMotion
    {
        const double K = 60, C = 10, PER = 0.004, MAX_PITCH = 0.07, MAX_ROLL = 0.087, HIT_ACC = 40, SMOOTH = 14;
        public double pitch, roll, heave, vp, vr, vh;
        /// Smoothed accelerations (m/s²): along the car and sideways (toward its left).
        public double along, lat;
        (double t, double speed, double yaw)? last;

        static double Clamp(double x, double m) => Math.Max(-m, Math.Min(m, x));
        internal static double Wrap(double a) => Math.Atan2(Math.Sin(a), Math.Cos(a));

        /// Moves the springs on to time `t` from the car's speed and heading now.
        public CarMotion Step(double speed, double yaw, double t)
        {
            var was = last;
            last = (t, speed, yaw);
            if (!(was is { } b)) return this;
            var raw = t - b.t;
            // Time went backwards (a replay rewound) or jumped: start again from rest.
            if (raw < 0 || raw > 0.5)
            {
                pitch = roll = heave = vp = vr = vh = along = lat = 0;
                return this;
            }
            if (raw == 0) return this;
            double dt = Math.Min(raw, 0.1), dv = speed - b.speed, acc = dv / raw, blend = 1 - Math.Exp(-SMOOTH * dt);
            if (Math.Abs(acc) > HIT_ACC)
            {
                // A crash: the nose dives (or kicks up when hit from behind) and the body drops and bounces.
                vp += Clamp(-dv * 0.06, 0.9);
                vh -= Math.Min(0.5, Math.Abs(dv) * 0.03);
            }
            else along += (acc - along) * blend;
            lat += (speed * (Wrap(yaw - b.yaw) / raw) - lat) * blend;
            double tp = Clamp(-along * PER, MAX_PITCH), tr = Clamp(lat * PER, MAX_ROLL);
            var n = Math.Ceiling(dt / (1.0 / 120));
            var h = dt / n;
            for (var i = 0; i < n; i++)
            {
                vp += (K * (tp - pitch) - C * vp) * h;
                vr += (K * (tr - roll) - C * vr) * h;
                vh += (K * -heave - C * vh) * h;
                pitch += vp * h;
                roll += vr * h;
                heave += vh * h;
            }
            pitch = Clamp(pitch, MAX_PITCH * 1.5);
            roll = Clamp(roll, MAX_ROLL * 1.5);
            heave = Clamp(heave, 0.08);
            return this;
        }

        /// The tyres would be screaming: a hard stop or a fast turn.
        public bool Skidding(double speed) =>
            (along * Math.Sign(speed) < -11 && Math.Abs(speed) > 6) || (Math.Abs(lat) > 18 && Math.Abs(speed) > 8);
    }

    /// The loose things on a patrol car's dashboard (dashStuff.ts): they slide across in a corner, bunch up at the end and slide back.
    public sealed class DashSlide
    {
        sealed class Thing { public double x, v, r, grip, turn, tip, y, vy; }
        const double END = 0.7, G = 9.8, TOP = 1.06, LANE = 0.8;
        readonly Thing[] things = Array.ConvertAll(new[] { (-0.5, 0.075, 7.0), (-0.08, 0.04, 5.0), (0.06, 0.055, 3.5), (0.18, 0.055, 4.0) }, a => new Thing { x = a.Item1, r = a.Item2, grip = a.Item3 });
        readonly List<Group> shapes;
        double? last;
        double drop;

        /// `shapes`: a ticket, a coffee and two donuts (`CarView.dash`).
        public DashSlide(List<Group> shapes) { this.shapes = shapes; Place(); }

        void Place()
        {
            for (var i = 0; i < things.Length; i++)
            {
                var o = things[i];
                shapes[i].position.Set(o.x, TOP + o.y, LANE);
                // Tipped about the car's length; a flat sheet stays flat.
                shapes[i].rotation.Set(0, i == 0 ? 0.3 + o.turn * 0.15 : o.turn, i == 1 ? -o.tip : 0, "ZYX");
            }
        }
        /// Where they are when somebody else works it out (`ICarSprings.Dash`).
        public void Put(float[] all)
        {
            for (var i = 0; i < things.Length; i++) (things[i].x, things[i].y, things[i].turn, things[i].tip) = (all[i * 4], all[i * 4 + 1], all[i * 4 + 2], all[i * 4 + 3]);
            Place();
        }
        public void Update(CarMotion m, double t)
        {
            var dt = last == null ? 0 : t - last.Value;
            last = t;
            if (dt <= 0 || dt > 0.5) return;
            // The body's bounce dropping suddenly is a hit.
            Step(m.lat, dt, Math.Max(0, drop - m.vh) * 3);
            drop = m.vh;
            Place();
        }

        /// Moves them on by `dt` in a car that pulls `lat` m/s² toward its left; `bump` is how hard it was hit (m/s).
        void Step(double lat, double dt, double bump)
        {
            var n = Math.Max(1, Math.Ceiling(dt / (1.0 / 120)));
            var h = dt / n;
            if (bump > 0.4) foreach (var o in things) o.vy = Math.Max(o.vy, Math.Min(1.1, bump * (0.5 + o.r * 4)));
            for (var i = 0; i < n; i++)
            {
                foreach (var o in things)
                {
                    // They keep going straight while the car turns under them.
                    var push = -lat;
                    if (o.y <= 0)
                    {
                        if (Math.Abs(o.v) < 0.02 && Math.Abs(push) < o.grip) o.v = 0;
                        else
                        {
                            o.v += push * h;
                            o.v -= Math.Sign(o.v) * Math.Min(Math.Abs(o.v), o.grip * 0.7 * h);
                        }
                    }
                    o.v = Math.Max(-1.6, Math.Min(1.6, o.v));
                    o.x += o.v * h;
                    o.turn += o.v / o.r * h * 0.5;
                    o.vy -= G * h;
                    o.y += o.vy * h;
                    if (o.y < 0) (o.y, o.vy) = (0, o.vy < -0.4 ? -o.vy * 0.3 : 0);
                    o.tip += (Math.Max(-0.14, Math.Min(0.14, push * 0.012)) - o.tip) * Math.Min(1, 9 * h);
                    var end = END - o.r;
                    if (Math.Abs(o.x) <= end) continue;
                    o.x = Math.Sign(o.x) * end;
                    if (o.v * o.x > 0) o.v *= -0.3;
                }
                // Nothing slides through its neighbour: they always stay in the same order.
                for (var k = 0; k < things.Length; k++)
                    for (var j = 0; j + 1 < things.Length; j++)
                    {
                        Thing a = things[j], b = things[j + 1];
                        var over = a.x + a.r + b.r - b.x;
                        if (over <= 0) continue;
                        a.x -= over / 2;
                        b.x += over / 2;
                        if (a.v > b.v) (a.v, b.v) = (b.v * 0.7, a.v * 0.7);
                        a.x = Math.Max(a.x, a.r - END);
                        b.x = Math.Min(b.x, END - b.r);
                    }
            }
        }
    }

    /// The wheels of a car that turn as it drives, and steer (wheels.ts).
    public sealed class AxleTurn
    {
        /// Anything further than this between two pictures (m) is a car put somewhere else, not one that drove.
        const double JUMP = 4;
        /// Front wheels turned less than this (rad) look straight; the most they turn: any further and they come out through the wings.
        const double STEERS = 0.03, LOCK = 0.42;
        readonly List<Object3D> pivots = new List<Object3D>();
        readonly Object3D front;
        Group[] sides;

        public AxleTurn(Object3D car)
        {
            car.Traverse(o => { if (o.name != null && o.name.StartsWith("axle:", StringComparison.Ordinal)) pivots.Add(o); });
            foreach (var p in pivots) if (front == null || p.position.z > front.position.z) front = p;
        }

        public void Roll(double metres, double steer)
        {
            foreach (var p in pivots) p.rotation.x = (p.rotation.x + metres / p.position.y) % (Math.PI * 2);
            if (front == null || (sides == null && Math.Abs(steer) < STEERS)) return;
            // Only a car that takes a bend pays for front wheels of their own.
            sides ??= Apart(front);
            foreach (var s in sides) s.rotation.Set(front.rotation.x, steer, 0);
        }

        /// How far the front wheels are turned for a car that drove `metres` and swung round by `swung` (rad). A car that stands keeps its
        /// wheels as they were.
        public static double Steered(double was, double metres, double swung, double length)
        {
            if (Math.Abs(metres) < 0.004) return was;
            var to = Math.Max(-LOCK, Math.Min(LOCK, Math.Atan(length * CarMotion.Wrap(swung) / metres)));
            return was + (to - was) * (1 - Math.Exp(-Math.Abs(metres) / 0.6));
        }
        /// How far a car drove, forwards (or backwards, below zero), since it was at `was`.
        public static double Drove((double x, double z, double yaw)? was, (double x, double z) now, double yaw)
        {
            if (!(was is { } w)) return 0;
            double dx = now.x - w.x, dz = now.z - w.z;
            return Math.Sqrt(dx * dx + dz * dz) > JUMP ? 0 : dx * Math.Sin(yaw) + dz * Math.Cos(yaw);
        }

        /// A pair of wheels built as one shape, as a left and a right one (kept: every car of a type shares them).
        static readonly System.Runtime.CompilerServices.ConditionalWeakTable<BufferGeometry, BufferGeometry[]> halves = new System.Runtime.CompilerServices.ConditionalWeakTable<BufferGeometry, BufferGeometry[]>();
        static BufferGeometry[] Halved(BufferGeometry geo) => halves.GetValue(geo, g =>
        {
            BufferAttribute pos = g.GetAttribute("position");
            var many = g.index?.count ?? pos.count;
            int At(int i) => g.index != null ? g.index.array[i] : i;
            var mine = new[] { new List<int>(), new List<int>() };
            for (var i = 0; i + 2 < many; i += 3)
            {
                int a = At(i), b = At(i + 1), c = At(i + 2);
                mine[pos.GetX(a) + pos.GetX(b) + pos.GetX(c) < 0 ? 0 : 1].AddRange(new[] { a, b, c });
            }
            return Array.ConvertAll(mine, list =>
            {
                var half = new BufferGeometry();
                foreach (var name in new List<string>(g.attributes.Keys))
                {
                    var from = g.attributes[name];
                    var to = new float[list.Count * from.itemSize];
                    for (var i = 0; i < list.Count; i++) Array.Copy(from.array, list[i] * from.itemSize, to, i * from.itemSize, from.itemSize);
                    half.SetAttribute(name, new BufferAttribute(to, from.itemSize, from.normalized));
                }
                return half;
            });
        });

        /// Takes the front axle apart: each wheel turns about its own middle. The pair it was is hidden.
        static Group[] Apart(Object3D pivot)
        {
            var parts = pivot.children[0];
            var meshes = new List<Mesh>();
            var reach = double.NegativeInfinity;
            parts.Traverse(o =>
            {
                if (!(o is Mesh m)) return;
                var at = m.geometry.GetAttribute("position");
                for (var i = 0; i < at.count; i++) reach = Math.Max(reach, at.GetX(i));
                meshes.Add(m);
            });
            var wide = reach - 0.13;
            var sides = new Group[2];
            for (var k = 0; k < 2; k++)
            {
                var side = k == 0 ? -1 : 1;
                var g = sides[k] = new Group { name = $"steer:{side}" };
                g.position.Set(side * wide, pivot.position.y, pivot.position.z);
                g.rotation.order = "YXZ";
                foreach (var m in meshes)
                {
                    var half = Halved(m.geometry)[k];
                    if (half.GetAttribute("position").count == 0) continue;
                    var wheel = new Mesh(half, m.material) { name = m.name, castShadow = m.castShadow, receiveShadow = m.receiveShadow };
                    wheel.position.Set(-side * wide, -pivot.position.y, -pivot.position.z);
                    foreach (var kv in m.userData) wheel.userData[kv.Key] = kv.Value;
                    g.Add(wheel);
                }
                pivot.parent.Add(g);
            }
            parts.visible = false;
            return sides;
        }
    }
}
