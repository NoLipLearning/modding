using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Threading.Tasks;
using Microsoft.ClearScript.JavaScript;

namespace PaidLeave
{
    /// How cars rock on their springs and how a torn bumper hangs, drags and falls off (bridge/cars.ts). For the eye only: where
    /// a car is, how fast it goes and whom it hits stays with the rules. It moves on by the rules' own ticks and never by
    /// pictures, so two players who see the same drive see the same car, whatever their computers manage.
    /// Nothing here is Unity's, so that tools/unity/cars can run it without. As in the browser's game: metres, y up, a car
    /// looks along its +z and has its left at +x; pitch above 0 is nose down, roll above 0 lifts the left.
    public sealed class Cars
    {
        /// One tick of the rules (s), and the small steps it is cut into.
        const float Tick = 1f / 30, Step = Tick / Cuts;
        const int Cuts = 6;
        readonly Dictionary<int, Car> cars = new();
        readonly List<Car> order = new();
        float[] walls = new float[0];
        int ticks;
        double spent, worst;
        float most, high;
        int torn, fell;

        public string Told => $"CARS {ticks} ticks, {(ticks > 0 ? spent / ticks : 0):0.000} ms a tick, worst {worst:0.00}; leaned {most * 57.3f:0.0} degrees at most, wheels up {high * 100:0} cm; bumpers torn {torn}, dropped {fell}";

        static float[] Read(object a) => ((ITypedArray<float>)a).ToArray();

        static bool warm;
        /// The first use of any C# costs a few milliseconds, since it is made ready for the machine only then. So a car nobody
        /// sees crashes beside the game once, and the first real crash does not stutter.
        static void Warm()
        {
            if (warm) return;
            warm = true;
            Task.Run(() =>
            {
                var c = new Cars();
                c.Room(new[] { 0, 1.5f, 2.5f, 6, 1.5f, 0.1f });
                c.Come(0, 0.78, 1.45, -1.45, 0.55, 0.11, 0.95, 2.4, true);
                c.Come(1, 0.78, 1.45, -1.45, 0.55, 0.11, 0.95, 2.4, true);
                var at = new float[16];
                at[8] = 4;
                for (var t = 0; t < 60; t++)
                {
                    at[2] = t < 20 ? (t - 20) * 0.4f : (20 - t) * 0.1f;
                    if (t == 20) c.Hurt(0, 0, 2.4, 0.45, false);
                    if (t == 40) c.Hurt(0, 0, 2.4, 1, false);
                    c.Next(new float[] { 0, 1 }, at);
                }
            });
        }

        /// A new place: the boxes that stand fast there (six numbers each: middle, half sizes). Every car is forgotten.
        public void Room(object boxes) { Warm(); Room(Read(boxes)); }
        public void Room(float[] boxes) { walls = boxes; cars.Clear(); order.Clear(); }

        /// A car comes in: wheels this far out, front and rear axle, weight this high up, how far its springs give under its
        /// own weight, half its width and length, and whether its bumpers can come off.
        public void Come(int id, double track, double front, double rear, double weight, double sag, double wide, double lng, bool bumpers)
        {
            Go(id);
            var c = new Car { id = id, track = (float)track, front = (float)front, rear = (float)rear, weight = (float)weight, sag = (float)sag, wide = (float)wide, lng = (float)lng, bumpers = bumpers };
            cars[id] = c;
            order.Add(c);
        }
        public void Go(int id) { if (cars.Remove(id, out var c)) order.Remove(c); }

        /// A new dent, before the tick it came in: where on the car, how deep (0 to 1). `old`: it was there when the car came.
        public void Hurt(int id, double x, double z, double deep, bool old)
        {
            if (!cars.TryGetValue(id, out var c)) return;
            if (!old) (c.hitX, c.hitDeep) = ((float)x, Math.Max(c.hitDeep, (float)deep));
            var end = z > c.lng - 0.5 ? 1 : z < -(c.lng - 0.5) ? -1 : 0;
            if (end == 0 || !c.bumpers) return;
            var p = c.ends[end > 0 ? 0 : 1] ??= new Part { end = end };
            p.deep += (float)deep;
            if (old) { if (p.deep >= Tears) p.state = 3; return; }
            if (p.state == 0 && p.deep >= Tears) { p.state = 1; torn++; c.Hang(p, (float)x); }
            // It goes at once when the hit was that hard, or when it hung already.
            if (p.state == 1 && p.deep >= Goes) p.off = true;
        }
        const float Tears = 0.35f, Goes = 0.85f, Drags = 45;
        /// How far its loose end gets from the car (m).
        const float Out = 0.95f;

        /// One tick of the rules: eight numbers a car (x, y, z, yaw, nose up, left up, how high the ground is `Ahead` metres in
        /// front of its middle and as far behind), in the order of `ids`.
        public void Next(object ids, object at) => Next(Read(ids), Read(at));
        public void Next(float[] ids, float[] at)
        {
            var from = Stopwatch.GetTimestamp();
            for (var i = 0; i < ids.Length; i++)
                if (cars.TryGetValue((int)ids[i], out var c)) c.To(at, i * 8);
            foreach (var c in order) Near(c);
            for (var s = 1; s <= Cuts; s++)
            {
                var k = s / (float)Cuts;
                foreach (var c in order) c.Rock(k);
                foreach (var c in order)
                    foreach (var p in c.ends)
                        if (p != null && p.state is 1 or 2) Move(c, p);
            }
            foreach (var c in order)
            {
                most = Math.Max(most, Math.Max(Math.Abs(c.now.pitch), Math.Abs(c.now.roll)));
                high = Math.Max(high, c.Up());
                (c.hitX, c.hitDeep) = (0, 0);
            }
            var ms = (Stopwatch.GetTimestamp() - from) * 1000.0 / Stopwatch.Frequency;
            ticks++;
            spent += ms;
            worst = Math.Max(worst, ms);
        }

        /// How a car sits, `k` of the way from the last tick but one to the last: heave, pitch, roll, then for the front and the
        /// rear bumper 0 (on), 1 (hangs), 2 (lies loose) or 3 (gone), its place and its turn. 19 numbers.
        public const int Size = 19;
        readonly float[] hand = new float[Size];
        public void Sits(int id, double k, object to)
        {
            Array.Clear(hand, 0, Size);
            Sits(id, (float)k, hand);
            ((ITypedArray<float>)to).Write(hand, 0, Size, 0);
        }
        public void Sits(int id, float k, float[] o)
        {
            if (!cars.TryGetValue(id, out var c)) return;
            o[0] = c.was.heave + (c.now.heave - c.was.heave) * k;
            o[1] = c.was.pitch + (c.now.pitch - c.was.pitch) * k;
            o[2] = c.was.roll + (c.now.roll - c.was.roll) * k;
            for (var e = 0; e < 2; e++)
            {
                var (p, n) = (c.ends[e], 3 + e * 8);
                if (p == null) continue;
                o[n] = p.state;
                var at = p.wasAt + (p.at - p.wasAt) * k;
                (o[n + 1], o[n + 2], o[n + 3]) = (at.x, at.y, at.z);
                var q = Turn.Mix(p.wasTurn, p.turn, k);
                (o[n + 4], o[n + 5], o[n + 6], o[n + 7]) = (q.x, q.y, q.z, q.w);
            }
        }
        /// Where a bumper sat on its car when it tore (car's own space): what its shape is measured from.
        public double Seat(int id, int end) => cars.TryGetValue(id, out var c) && c.ends[end > 0 ? 0 : 1] is { } p ? p.seat.z : 0;
        public const float High = 0.44f, Ahead = 3.2f;

        // ---- the body on its four springs ----

        struct Lean { public float heave, pitch, roll; }

        sealed class Car
        {
            public int id;
            public float track, front, rear, weight, sag, wide, lng, hitX, hitDeep;
            public bool bumpers;
            public readonly Part[] ends = new Part[2];
            public Lean now, was;
            Lean speed;
            /// Where the rules have it: this tick, the last one, and in between for the small step at hand.
            Place to, from;
            public Place at;
            V3 went;
            public V3 v;
            /// How its speed changed in the last tick: along (x) and to its left (z).
            V3 pull;
            float rise, tipped, leaned, hopP, hopR, pushP, pushR, pushY;
            int seen;
            public readonly List<int> near = new();

            const float G = 9.8f;
            /// Over this (m/s²) a change of speed is a knock, not driving.
            const float Knock = 40;
            /// Springs give this much (m) before they meet the rubber stop.
            const float Stop = 0.045f;
            /// How hard a body is to tip and to roll, by its weight (m²).
            float Ip => 1.7f * (lng / 2.4f) * (lng / 2.4f);
            float Ir => 0.4f * (track / 0.8f) * (track / 0.8f);

            public void To(float[] a, int i)
            {
                var p = new Place { x = a[i], y = a[i + 1], z = a[i + 2], yaw = a[i + 3], nose = a[i + 4], left = a[i + 5], ahead = a[i + 6], behind = a[i + 7] }.Known();
                was = now;
                foreach (var e in ends) if (e != null) (e.wasAt, e.wasTurn) = (e.at, e.turn);
                (hopP, hopR, pushP, pushR, pushY) = (0, 0, 0, 0, 0);
                var (dx, dz) = (p.x - to.x, p.z - to.z);
                if (seen == 0 || dx * dx + dz * dz > 16)
                {
                    // New, or put somewhere else.
                    (from, to, at, seen, went, v) = (p, p, p, 1, default, default);
                    (rise, tipped, leaned, speed, now, was, pull) = (0, 0, 0, default, default, default, default);
                    foreach (var e in ends) if (e?.state == 1) e.state = 3;
                    return;
                }
                (from, to) = (to, p);
                from.yaw = p.yaw - Around(p.yaw - from.yaw);
                v = new V3(dx / Tick, (p.y - from.y) / Tick, dz / Tick);
                var (up, tip, lean) = (v.y, (p.nose - from.nose) / Tick, (p.left - from.left) / Tick);
                if (seen > 1)
                {
                    var (s, c) = (MathF.Sin(p.yaw), MathF.Cos(p.yaw));
                    var d = v - went;
                    var (along, side) = (d.x * s + d.z * c, d.x * c - d.z * s);
                    var (a1, a2) = (along - pull.x, side - pull.z);
                    pull = new V3(along, 0, side);
                    // (Going round and round fast pulls that hard too, but evenly.)
                    if (Math.Min(pull.Long, MathF.Sqrt(a1 * a1 + a2 * a2)) / Tick > Knock)
                    {
                        // A crash. The nose goes down and the tail comes up, or the other way round when it was hit from behind;
                        // the corner that took it goes down more.
                        hopP = Within(-along * 0.15f, 2.1f);
                        hopR = Within(side * 0.1f, 1.2f) - Within(hitX, 1) * hitDeep * 0.8f;
                    }
                    else
                    {
                        // Braking and bends push at the middle of its weight, which is above the wheels. A bit more than real: it is to
                        // be seen from across the street. In a bend no more than the tyres would hold.
                        pushP = Within(-along / Tick, 20) * weight * 1.6f / Ip;
                        pushR = Within(side / Tick, 0.85f * G * track / weight) * weight * 0.8f / Ir;
                        if (hitDeep > 0)
                        {
                            // Somebody else drove into it and it hardly moved: it still rocks.
                            hopR = -Within(hitX, 1) * hitDeep * 1.4f;
                        }
                    }
                    // Over the top of a hill the road drops away from under it, at the foot it comes up.
                    pushY = -Within((up - rise) / Tick, 14);
                    pushP += Within((tip - tipped) / Tick, 9);
                    pushR -= Within((lean - leaned) / Tick, 9);
                }
                (rise, tipped, leaned, went) = (up, tip, lean, v);
                seen = 2;
                speed.pitch += hopP;
                speed.roll += hopR;
            }

            public void Rock(float k)
            {
                at = Place.Mix(from, to, k).Known();
                if (seen < 2) return;
                var (y, p, r) = (pushY, pushP, pushR);
                // Each corner has a spring worth a quarter of the weight at rest. It pushes and never pulls: a tail that is
                // thrown up leaves the ground, and its wheels hang.
                var stiff = G / (4 * sag);
                var damp = 2 * 0.3f * MathF.Sqrt(G / sag) / 4;
                for (var i = 0; i < 4; i++)
                {
                    var (x, z) = ((i & 1) == 0 ? track : -track, i < 2 ? front : rear);
                    var give = -(now.heave - now.pitch * z + now.roll * x);
                    var going = -(speed.heave - speed.pitch * z + speed.roll * x);
                    if (give < -sag) continue;
                    var f = stiff * give + damp * going;
                    // (Rubber: it stops a car and hardly throws it back.)
                    if (give > Stop) f += (give - Stop) * (going > 0 ? 1500 : 150) + Math.Max(0, going) * 14;
                    f = Math.Max(f, -G / 4);
                    y += f;
                    p -= f * z / Ip;
                    r += f * x / Ir;
                    // The bar between the wheels of one axle: it leans less than it dips.
                    r -= now.roll * x * x * stiff * 0.5f / Ir;
                }
                // Wheels off the ground carry nothing: that quarter of the weight pulls it down again.
                for (var i = 0; i < 4; i++)
                {
                    var (x, z) = ((i & 1) == 0 ? track : -track, i < 2 ? front : rear);
                    if (-(now.heave - now.pitch * z + now.roll * x) >= -sag) continue;
                    y -= G / 4;
                    p += G / 4 * z / Ip;
                    r -= G / 4 * x / Ir;
                }
                speed.heave += y * Step;
                speed.pitch += p * Step;
                speed.roll += r * Step;
                now.heave += speed.heave * Step;
                now.pitch += speed.pitch * Step;
                now.roll += speed.roll * Step;
            }

            /// How far its highest wheel is off the ground.
            public float Up()
            {
                var most = 0f;
                for (var i = 0; i < 4; i++)
                    most = Math.Max(most, now.heave - now.pitch * (i < 2 ? front : rear) + now.roll * ((i & 1) == 0 ? track : -track) - sag);
                return most;
            }

            /// A spot on the body, in the world. (It tips about the middles of its wheels, as it is drawn.)
            public V3 Spot(V3 p) => at.Out(Turned(p)) + new V3(0, now.heave, 0);
            V3 Turned(V3 p)
            {
                var q = Body();
                var o = q.Of(p);
                return o - new V3(0, 0, MathF.Sin(now.pitch) * Hub);
            }
            public const float Hub = 0.34f;
            Turn Body() => Turn.About(new V3(1, 0, 0), now.pitch) * Turn.About(new V3(0, 0, 1), now.roll);
            public Turn Facing() => at.Facing() * Body();

            public void Hang(Part p, float x)
            {
                p.seat = new V3(0, High, p.end * (lng - 0.1f - 0.28f * Math.Min(1, p.deep)));
                // It lets go where it was hit.
                p.side = x > 0.05f ? -1 : 1;
                p.held = new V3(p.side * 0.74f, 0.03f, 0);
                p.fresh = true;
            }

            static float Around(float a) => MathF.Atan2(MathF.Sin(a), MathF.Cos(a));
        }

        static float Within(float v, float most) => Math.Max(-most, Math.Min(most, v));

        /// Where a car is and how the ground under it tilts it.
        struct Place
        {
            public float x, y, z, yaw, nose, left, ahead, behind;
            /// Worked out once for a small step: a hanging bumper asks for them hundreds of times.
            Turn facing;
            float sin, cos, up, tilt;
            public Place Known()
            {
                facing = Turn.About(new V3(0, 1, 0), yaw) * Turn.About(new V3(1, 0, 0), -nose) * Turn.About(new V3(0, 0, 1), left);
                (sin, cos, up, tilt) = (MathF.Sin(yaw), MathF.Cos(yaw), MathF.Tan(nose), MathF.Tan(left));
                return this;
            }
            public static Place Mix(Place a, Place b, float k) => new()
            {
                x = a.x + (b.x - a.x) * k, y = a.y + (b.y - a.y) * k, z = a.z + (b.z - a.z) * k,
                yaw = a.yaw + (b.yaw - a.yaw) * k, nose = a.nose + (b.nose - a.nose) * k, left = a.left + (b.left - a.left) * k,
                ahead = a.ahead + (b.ahead - a.ahead) * k, behind = a.behind + (b.behind - a.behind) * k,
            };
            public Turn Facing() => facing;
            public V3 Out(V3 p) => new V3(x, y, z) + Facing().Of(p);
            public V3 In(V3 p) => Facing().Back(p - new V3(x, y, z));
            /// How high the ground is there: flat between the axles, then on to where it was measured. It can fall away there.
            public float Ground(V3 p)
            {
                var (dx, dz) = (p.x - x, p.z - z);
                var (l, side) = (dx * sin + dz * cos, (dx * cos - dz * sin) * tilt);
                var (axle, tan) = (1.45f, up);
                if (Math.Abs(l) <= axle) return y + l * tan + side;
                var from = y + Math.Sign(l) * axle * tan;
                return from + ((l > 0 ? ahead : behind) - from) * Math.Min(1.5f, (Math.Abs(l) - axle) / (Ahead - axle)) + side;
            }
        }

        // ---- the bumper ----

        sealed class Part
        {
            public int end, side, state;
            public float deep, dragged, still;
            public bool off, fresh;
            public V3 seat, held, at, wasAt, v, w;
            public Turn turn = Turn.None, wasTurn = Turn.None;
            /// How easily it turns, about the world's own axes, as it lies in this small step.
            V3 ex, ey, ez;
            public void Lies()
            {
                var (a, b, c) = (turn.Of(new V3(1, 0, 0)), turn.Of(new V3(0, 1, 0)), turn.Of(new V3(0, 0, 1)));
                var (u, v, w) = (a * (1 / Heavy.x), b * (1 / Heavy.y), c * (1 / Heavy.z));
                ex = u * a.x + v * b.x + w * c.x;
                ey = u * a.y + v * b.y + w * c.y;
                ez = u * a.z + v * b.z + w * c.z;
            }
            public V3 Eased(V3 t) => new(ex.Dot(t), ey.Dot(t), ez.Dot(t));
            /// The ground where it came off.
            public Place ground;
        }
        /// Half its size, and how hard it is to turn, by its weight.
        static readonly V3 Half = new(0.9f, 0.11f, 0.13f);
        static readonly V3 Heavy = new((Half.y * Half.y + Half.z * Half.z) / 3 + 0.012f, (Half.x * Half.x + Half.z * Half.z) / 3, (Half.x * Half.x + Half.y * Half.y) / 3);

        /// The walls a bumper of this car could reach.
        void Near(Car c)
        {
            c.near.Clear();
            foreach (var p in c.ends)
            {
                if (p == null || p.state is not (1 or 2)) continue;
                var at = p.fresh ? c.Spot(p.seat) : p.at;
                for (var i = 0; i + 5 < walls.Length; i += 6)
                    if (Math.Abs(walls[i] - at.x) < walls[i + 3] + 2.2f && Math.Abs(walls[i + 2] - at.z) < walls[i + 5] + 2.2f && !c.near.Contains(i)) c.near.Add(i);
            }
        }

        void Move(Car c, Part p)
        {
            if (p.fresh)
            {
                (p.at, p.turn, p.v, p.w, p.fresh) = (c.Spot(p.seat), c.Facing(), c.v, default, false);
                (p.wasAt, p.wasTurn) = (p.at, p.turn);
            }
            if (p.state == 1)
            {
                p.dragged += MathF.Sqrt(c.v.x * c.v.x + c.v.z * c.v.z) * Step;
                if (p.off || p.dragged > Drags) Fall(c, p);
            }
            if (p.state == 2 && p.still > 0.4f && !Coming(p)) return;

            p.v.y -= 9.8f * Step;
            var calm = 1 - (p.state == 1 ? 2.5f : 0.4f) * Step;
            p.w *= calm;
            var ground = p.state == 1 ? c.at : p.ground;
            // Which of its corners could touch something in this small step: most hang in the air.
            p.Lies();
            touching = 0;
            for (var i = 0; i < 12; i++)
            {
                var arm = p.turn.Of(new V3(i < 4 ? -Half.x : i < 8 ? Half.x : 0, (i & 1) == 0 ? -Half.y : Half.y, (i & 2) == 0 ? -Half.z : Half.z));
                if (Close(c, p, p.at + arm, ground)) arms[touching++] = arm;
            }
            // A few rounds, since a push at one end moves the other.
            for (var n = 0; n < 4; n++)
            {
                if (p.state == 1) Hold(c, p);
                for (var i = 0; i < touching; i++)
                {
                    var arm = arms[i];
                    var at = p.at + arm;
                    var under = ground.Ground(at) - at.y;
                    if (under > 0) Push(p, arm, new V3(0, 1, 0), under, default);
                    foreach (var w in c.near) Wall(p, arm, at, w);
                    if (p.state == 1)
                    {
                        // It hangs in front of the car (or behind it), never in under the wheels.
                        var z = c.at.In(at).z * p.end;
                        var face = Math.Min(1.95f, Math.Abs(p.seat.z) - 0.14f);
                        if (z < face) Push(p, arm, c.at.Facing().Of(new V3(0, 0, p.end)), face - z, c.v);
                        // Nor does it swing out straight ahead when the car backs off: the last bracket only bends so far.
                        else if (z > face + Out) Push(p, arm, c.at.Facing().Of(new V3(0, 0, -p.end)), z - face - Out, c.v);
                    }
                    else foreach (var o in order) Bump(o, p, arm, at, o == c);
                }
            }
            p.at += p.v * Step;
            p.turn = p.turn.On(p.w, Step);
            p.still = p.state == 2 && p.v.Long < 0.12f && p.w.Long < 0.25f ? p.still + Step : 0;
        }

        readonly V3[] arms = new V3[12];
        int touching;
        /// Is that spot of a bumper within a few centimetres of anything it could meet?
        bool Close(Car c, Part p, V3 at, in Place ground)
        {
            const float By = 0.08f;
            if (ground.Ground(at) - at.y > -By) return true;
            foreach (var i in c.near)
                if (Math.Abs(at.x - walls[i]) < walls[i + 3] + By && Math.Abs(at.y - walls[i + 1]) < walls[i + 4] + By && Math.Abs(at.z - walls[i + 2]) < walls[i + 5] + By) return true;
            if (p.state == 1)
            {
                var z = c.at.In(at).z * p.end - Math.Min(1.95f, Math.Abs(p.seat.z) - 0.14f);
                return z < By || z > Out - By;
            }
            foreach (var o in order)
            {
                var (dx, dz, far) = (at.x - o.at.x, at.z - o.at.z, o.lng + 1);
                if (dx * dx + dz * dz < far * far) return true;
            }
            return false;
        }

        void Fall(Car c, Part p)
        {
            (p.state, p.ground) = (2, c.at);
            fell++;
            if (!p.off) return;
            // Knocked off: up, away from the car and to the side that let go first, turning over.
            var away = c.at.Facing().Of(new V3(-p.side * 1.5f, 0, p.end * 0.8f));
            p.v = c.v * 0.3f + away + new V3(0, 2.6f, 0);
            p.w = c.at.Facing().Of(new V3(p.end * 5, p.side * 2.2f, -p.side * 1.6f));
        }

        /// A car that moves is about to reach it.
        bool Coming(Part p)
        {
            foreach (var c in order)
                if (c.v.Long > 0.05f && (new V3(c.at.x, p.at.y, c.at.z) - p.at).Long < c.lng + 1.6f) return true;
            return false;
        }

        /// The last bolt: that spot of the bumper stays on that spot of the car.
        void Hold(Car c, Part p)
        {
            var arm = p.turn.Of(p.held);
            var to = c.Spot(p.seat + p.held);
            var off = to - (p.at + arm);
            var need = c.v + off * (0.25f / Step) - (p.v + p.w.Cross(arm));
            // One axis at a time; the rounds do the rest.
            for (var i = 0; i < 3; i++)
            {
                var n = new V3(i == 0 ? 1 : 0, i == 1 ? 1 : 0, i == 2 ? 1 : 0);
                Kick(p, arm, n, (i == 0 ? need.x : i == 1 ? need.y : need.z) / Give(p, arm, n) * 0.8f);
            }
            p.at += off * 0.2f;
        }

        void Wall(Part p, V3 arm, V3 at, int i)
        {
            var (dx, dy, dz) = (at.x - walls[i], at.y - walls[i + 1], at.z - walls[i + 2]);
            var (x, y, z) = (walls[i + 3] - Math.Abs(dx), walls[i + 4] - Math.Abs(dy), walls[i + 5] - Math.Abs(dz));
            if (x <= 0 || y <= 0 || z <= 0) return;
            if (y < x && y < z) Push(p, arm, new V3(0, Math.Sign(dy), 0), y, default);
            else if (x < z) Push(p, arm, new V3(Math.Sign(dx), 0, 0), x, default);
            else Push(p, arm, new V3(0, 0, Math.Sign(dz)), z, default);
        }

        /// No car drives through it: it gets shoved along.
        void Bump(Car c, Part p, V3 arm, V3 at, bool own)
        {
            var (dx, dz) = (at.x - c.at.x, at.z - c.at.z);
            if (dx * dx + dz * dz > (c.lng + 1) * (c.lng + 1)) return;
            var l = c.at.In(at);
            var lng = own && l.z * p.end > 0 ? Math.Min(1.95f, Math.Abs(p.seat.z) - 0.14f) : c.lng - 0.1f;
            var (x, z) = (c.wide - Math.Abs(l.x), lng - Math.Abs(l.z));
            if (x <= 0 || z <= 0 || l.y > 1.1f) return;
            p.still = 0;
            Push(p, arm, c.at.Facing().Of(x < z ? new V3(Math.Sign(l.x), 0, 0) : new V3(0, 0, Math.Sign(l.z))), Math.Min(x, z), c.v);
        }

        static float Give(Part p, V3 arm, V3 n)
        {
            var t = arm.Cross(n);
            return 1 + t.Dot(p.Eased(t));
        }
        static void Kick(Part p, V3 arm, V3 n, float j)
        {
            p.v += n * j;
            p.w += p.Eased(arm.Cross(n * j));
        }
        /// That corner is `deep` inside something that moves at `with`: out along `n`, with a little bounce, and it scrapes.
        static void Push(Part p, V3 arm, V3 n, float deep, V3 with)
        {
            p.at += n * Math.Max(0, deep - 0.002f) * 0.2f;
            var v = p.v + p.w.Cross(arm) - with;
            var into = v.Dot(n);
            if (into >= 0) return;
            var j = -into * (into < -0.8f ? 1.25f : 1) / Give(p, arm, n);
            Kick(p, arm, n, j);
            var slide = v - n * into;
            var fast = slide.Long;
            if (fast < 1e-4f) return;
            slide *= 1 / fast;
            Kick(p, arm, slide, -Math.Min(fast / Give(p, arm, slide), j * 0.45f));
        }

        // ---- small sums ----

        public struct V3
        {
            public float x, y, z;
            public V3(float x, float y, float z) => (this.x, this.y, this.z) = (x, y, z);
            public static V3 operator +(V3 a, V3 b) => new(a.x + b.x, a.y + b.y, a.z + b.z);
            public static V3 operator -(V3 a, V3 b) => new(a.x - b.x, a.y - b.y, a.z - b.z);
            public static V3 operator *(V3 a, float k) => new(a.x * k, a.y * k, a.z * k);
            public float Dot(V3 b) => x * b.x + y * b.y + z * b.z;
            public V3 Cross(V3 b) => new(y * b.z - z * b.y, z * b.x - x * b.z, x * b.y - y * b.x);
            public float Long => MathF.Sqrt(x * x + y * y + z * z);
        }

        public struct Turn
        {
            public float x, y, z, w;
            public static readonly Turn None = new() { w = 1 };
            public static Turn About(V3 axis, float a)
            {
                var s = MathF.Sin(a / 2);
                return new Turn { x = axis.x * s, y = axis.y * s, z = axis.z * s, w = MathF.Cos(a / 2) };
            }
            public static Turn operator *(Turn a, Turn b) => new()
            {
                x = a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
                y = a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
                z = a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
                w = a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
            };
            public V3 Of(V3 v)
            {
                var u = new V3(x, y, z);
                var t = u.Cross(v) * 2;
                return v + t * w + u.Cross(t);
            }
            public V3 Back(V3 v) => new Turn { x = -x, y = -y, z = -z, w = w }.Of(v);
            Turn Whole()
            {
                var k = 1 / MathF.Sqrt(x * x + y * y + z * z + w * w);
                return new Turn { x = x * k, y = y * k, z = z * k, w = w * k };
            }
            public Turn On(V3 spin, float dt)
            {
                var d = new Turn { x = spin.x * dt / 2, y = spin.y * dt / 2, z = spin.z * dt / 2 } * this;
                return new Turn { x = x + d.x, y = y + d.y, z = z + d.z, w = w + d.w }.Whole();
            }
            public static Turn Mix(Turn a, Turn b, float k)
            {
                var s = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w < 0 ? -1 : 1;
                return new Turn { x = a.x + (b.x * s - a.x) * k, y = a.y + (b.y * s - a.y) * k, z = a.z + (b.z * s - a.z) * k, w = a.w + (b.w * s - a.w) * k }.Whole();
            }
        }
    }
}
