using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Threading.Tasks;
using Microsoft.ClearScript.JavaScript;

namespace PaidLeave
{
    /// How cars rock on their springs, how a torn bumper hangs, drags and falls off, how hubcaps pop off and roll away and how
    /// doors swing and tear off (bridge/cars.ts). For the eye only: where
    /// a car is, how fast it goes and whom it hits stays with the rules. It moves on by the rules' own ticks and never by
    /// pictures, so two players who see the same drive see the same car, whatever their computers manage.
    /// Nothing here is Unity's, so that tools/unity/cars can run it without. As in the browser's game: metres, y up, a car
    /// looks along its +z and has its left at +x; pitch above 0 is nose down, roll above 0 lifts the left.
    public sealed partial class Cars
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
        int torn, fell, popped, swung, ripped;

        public string Told => $"CARS {ticks} ticks, {(ticks > 0 ? spent / ticks : 0):0.000} ms a tick, worst {worst:0.00}; leaned {most * 57.3f:0.0} degrees at most, wheels up {high * 100:0} cm; bumpers torn {torn}, dropped {fell}; hubcaps off {popped}, doors open {swung}, off {ripped}";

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
                c.Kerbs(new[] { -9f, 9, -4, -3.8f });
                c.Come(0, 0.78, 1.45, -1.45, 0.55, 0.11, 0.95, 2.4, 7);
                c.Come(1, 0.78, 1.45, -1.45, 0.55, 0.11, 0.95, 2.4, 7);
                var at = new float[16];
                at[8] = 4;
                for (var t = 0; t < 60; t++)
                {
                    at[2] = t < 20 ? (t - 20) * 0.4f : (20 - t) * 0.1f;
                    if (t == 20) c.Hurt(0, 0, 2.4, 0.45, false);
                    if (t == 40) c.Hurt(0, 0, 2.4, 1, false);
                    if (t == 5) c.Tyres(0, 9, 1);
                    if (t == 30) c.Hurt(1, 0.95, 0.4, 0.5, false);
                    if (t == 45) c.Hurt(1, 0.95, 0.4, 0.5, false);
                    c.Next(new float[] { 0, 1 }, at);
                }
            });
        }

        /// A new place: the boxes that stand fast there (six numbers each: middle, half sizes). Every car is forgotten.
        public void Room(object boxes) { Warm(); Room(Read(boxes)); }
        public void Room(float[] boxes) { walls = boxes; cars.Clear(); order.Clear(); fresh.Clear(); laid.Clear(); }

        /// A car comes in: wheels this far out, front and rear axle, weight this high up, how far its springs give under its
        /// own weight, half its width and length, and what can come off it (1 the bumpers, 2 the hubcaps, 4 the front doors, added up).
        public void Come(int id, double track, double front, double rear, double weight, double sag, double wide, double lng, int loose)
        {
            Go(id);
            var c = new Car { id = id, track = (float)track, front = (float)front, rear = (float)rear, weight = (float)weight, sag = (float)sag, wide = (float)wide, lng = (float)lng, loose = loose };
            cars[id] = c;
            order.Add(c);
        }
        public void Go(int id) { if (cars.Remove(id, out var c)) order.Remove(c); }

        /// Where its parts are and how big, if it is not an ordinary car (carPieces.ts has the same list and says what is what).
        public void Shape(int id, object sizes) => Shape(id, Read(sizes));
        public void Shape(int id, float[] sizes) { if (cars.TryGetValue(id, out var c)) c.shape = new Shapes(sizes); }
        sealed class Shapes
        {
            /// How high the middles of the wheels are, how far out their caps, and how big those are.
            public readonly float hub, face, cap;
            /// The wheels (front, rear) along the car; the bumpers' middles and half their sizes.
            public readonly float[] wheel;
            public readonly V3[] beam, bar;
            /// A front door on the left: its hinge, its middle from there, half its size.
            public readonly V3 hinge, middle, leaf;
            /// The rims, and how wide the tyres are and how far out (front, rear).
            public readonly float rim;
            public readonly float[] wide, far;
            public float Long => -2 * middle.z;
            public Shapes(float[] n)
            {
                V3 At(int i) => new(n[i], n[i + 1], n[i + 2]);
                (hub, face, cap, wheel) = (n[0], n[1], n[2], new[] { n[3], n[4] });
                (beam, bar) = (new[] { At(5), At(11) }, new[] { At(8), At(14) });
                (hinge, middle, leaf) = (At(17), At(20), At(23));
                (rim, wide, far) = (n[26], new[] { n[27], n[28] }, new[] { n[29], n[30] });
            }
            /// How near the wheels a bumper gets that hangs there.
            public float Nearest(int end) => Math.Abs(wheel[end > 0 ? 0 : 1]) + hub + 0.16f;
        }
        static readonly Shapes Plain = new(new[] {
            0.34f, 0.985f, 0.22f, 1.45f, -1.45f,
            0, 0.44f, 2.3f, 0.9f, 0.11f, 0.13f, 0, 0.44f, -2.3f, 0.9f, 0.11f, 0.13f,
            0.93f, 0.62f, 0.85f, -0.005f, 0.23f, -0.575f, 0.05f, 0.49f, 0.58f,
            0.22f, 0.2f, 0.2f, 0.86f, 0.86f });

        /// A new dent, before the tick it came in: where on the car, how deep (0 to 1). `old`: it was there when the car came.
        public void Hurt(int id, double x, double z, double deep, bool old)
        {
            if (!cars.TryGetValue(id, out var c)) return;
            if (!old) (c.hitX, c.hitDeep) = ((float)x, Math.Max(c.hitDeep, (float)deep));
            var end = z > c.lng - 0.5 ? 1 : z < -(c.lng - 0.5) ? -1 : 0;
            var side = x < 0 ? -1 : 1;
            Lamps(c, end, (float)x, (float)z, (float)deep);
            if (end != 0) Bumper(c, end, (float)x, (float)deep, old);
            // The wheel next to it loses its cap; the hardest hits on an end take both.
            if (deep >= Pops)
            {
                var axle = end != 0 ? end : z > 0 ? 1 : -1;
                if (end != 0 || Math.Abs(z - c.shape.wheel[axle > 0 ? 0 : 1]) < 0.9)
                    foreach (var s in new[] { 1, -1 })
                        if (s == side || (end != 0 && deep >= Goes)) Cap(c, axle, s, old);
            }
            // A hit in the side breaks the latch of the front door there, and so does a very hard one from the front.
            var hinge = c.shape.hinge.z;
            if (end == 0 ? z > hinge - c.shape.Long - 0.4f && z < hinge + 0.45f : end > 0 && deep >= Springs) Door(c, side, end == 0 ? (float)deep : 0.4f, old);
        }
        void Bumper(Car c, int end, float x, float deep, bool old)
        {
            if ((c.loose & 1) == 0) return;
            var p = c.parts[end > 0 ? 0 : 1] ??= new Part { end = end, half = c.shape.bar[end > 0 ? 0 : 1] };
            p.deep += deep;
            if (p.state == 0 && p.deep >= Tears)
            {
                c.Hang(p, x);
                p.state = old ? 3 : 1;
                if (!old) torn++;
            }
            // It goes at once when the hit was that hard, or when it hung already.
            if (p.state == 1 && p.deep >= (Drops ? Tears : Goes)) p.off = true;
        }
        void Cap(Car c, int end, int side, bool old)
        {
            var i = 2 + (end > 0 ? 0 : 2) + (side > 0 ? 0 : 1);
            if ((c.loose & 2) == 0 || c.parts[i] != null) return;
            c.parts[i] = new Part { kind = 1, end = end, side = side, half = new V3(0.012f, c.shape.cap, c.shape.cap), seat = new V3(side * c.shape.face, c.shape.hub, c.shape.wheel[end > 0 ? 0 : 1]), state = old ? 3 : 1, off = true, fresh = true };
            if (!old) popped++;
        }
        void Door(Car c, int side, float deep, bool old)
        {
            var i = side > 0 ? 6 : 7;
            if ((c.loose & 4) == 0) return;
            var p = c.parts[i] ??= new Part { kind = 2, side = side, half = c.shape.leaf, seat = new V3(side * c.shape.hinge.x, c.shape.hinge.y, c.shape.hinge.z) };
            p.deep += deep;
            if (p.state == 0 && p.deep >= Tears)
            {
                (p.state, p.fresh, p.swing) = (old ? 3 : 1, true, 2.5f + 3 * deep);
                if (!old) swung++;
            }
            if (p.state == 1 && p.deep >= Rips) p.off = true;
        }
        /// How deep a hit pops a hubcap, springs a door from the front, and takes the door right off.
        const float Pops = 0.3f, Springs = 0.7f, Rips = 0.7f;
        const float Tears = 0.35f, Goes = 0.85f, Drags = 45;
        /// How far its loose end gets from the car (m).
        const float Out = 0.95f;

        /// One tick of the rules: eight numbers a car (x, y, z, yaw, nose up, left up, how high the ground is `Ahead` metres in
        /// front of its middle and as far behind), in the order of `ids`. Says whether anything lies loose and still moves: only
        /// then is `Loose` worth asking.
        public bool Next(object ids, object at) => Next(Read(ids), Read(at));
        public bool Next(float[] ids, float[] at)
        {
            these = ids;
            var from = Stopwatch.GetTimestamp();
            for (var i = 0; i < ids.Length; i++)
                if (cars.TryGetValue((int)ids[i], out var c)) c.To(at, i * 8);
            laid.AddRange(fresh);
            if (laid.Count > 2400) laid.RemoveRange(0, laid.Count - 2400);
            fresh.Clear();
            foreach (var c in order) { Near(c); Kerbed(c); }
            for (var s = 1; s <= Cuts; s++)
            {
                var k = s / (float)Cuts;
                foreach (var c in order) { c.Goes(k); Turn4(c, k); c.Rock(); }
                foreach (var c in order)
                    foreach (var p in c.parts)
                        if (p?.state is 1 or 2) Move(c, p);
            }
            foreach (var c in order)
            {
                most = Math.Max(most, Math.Max(Math.Abs(c.now.pitch), Math.Abs(c.now.roll)));
                high = Math.Max(high, c.Up());
                (c.hitX, c.hitDeep) = (0, 0);
                Slides(c);
                Brakes(c);
                c.dash.Step(c.Pulled, c.crash ? c.Knocked : 0);
            }
            var ms = (Stopwatch.GetTimestamp() - from) * 1000.0 / Stopwatch.Frequency;
            ticks++;
            spent += ms;
            worst = Math.Max(worst, ms);
            foreach (var c in order)
                foreach (var p in c.parts)
                    if (p?.state == 2 && p.still <= Still) return true;
            return false;
        }
        float[] these = Array.Empty<float>(), all = Array.Empty<float>();

        /// All that a picture needs in one call, as every call from the rules' JavaScript costs time of its own: 1 if rubber was laid
        /// (`Marks` has it), then for every car of the last `Next`, in that order, what `Sits` says.
        public void Picture(double k, object to) { var n = Picture((float)k); ((ITypedArray<float>)to).Write(all, 0, (ulong)n, 0); }
        public float[] Look(float k) { var n = Picture(k); return new ArraySegment<float>(all, 0, n).ToArray(); }
        int Picture(float k)
        {
            var n = 1 + these.Length * Size;
            if (all.Length < n) all = new float[n];
            Array.Clear(all, 0, n);
            all[0] = laid.Count > 0 ? 1 : 0;
            for (var i = 0; i < these.Length; i++) Sits((int)these[i], k, all, 1 + i * Size);
            return n;
        }

        /// How a car sits, `k` of the way from the last tick but one to the last: heave, pitch, roll, then eight numbers for each
        /// part that can come off: 0 (on), 1 (hangs), 2 (lies loose) or 3 (gone), its place and its turn. They are the front and
        /// the rear bumper, the caps of the front left, front right, rear left and rear right wheel, the left and the right door.
        /// A door that hangs has how far it is open (rad) in place of its place.
        public const int Parts = 8, Size = DashAt + Things * Thing;
        readonly float[] hand = new float[Size];
        public void Sits(int id, double k, object to)
        {
            Array.Clear(hand, 0, Size);
            Sits(id, (float)k, hand);
            ((ITypedArray<float>)to).Write(hand, 0, Size, 0);
        }
        public void Sits(int id, float k, float[] o, int a = 0)
        {
            if (!cars.TryGetValue(id, out var c)) return;
            o[a] = c.was.heave + (c.now.heave - c.was.heave) * k;
            o[a + 1] = c.was.pitch + (c.now.pitch - c.was.pitch) * k;
            o[a + 2] = c.was.roll + (c.now.roll - c.was.roll) * k;
            for (var e = 0; e < Parts; e++)
            {
                var (p, n) = (c.parts[e], a + 3 + e * 8);
                if (p == null) continue;
                o[n] = p.state;
                if (p.kind == 2 && p.state == 1) { o[n + 1] = p.wasOpen + (p.open - p.wasOpen) * k; continue; }
                var at = p.wasAt + (p.at - p.wasAt) * k;
                (o[n + 1], o[n + 2], o[n + 3]) = (at.x, at.y, at.z);
                var q = Turn.Mix(p.wasTurn, p.turn, k);
                (o[n + 4], o[n + 5], o[n + 6], o[n + 7]) = (q.x, q.y, q.z, q.w);
            }
            for (var i = 0; i < 4; i++)
            {
                var (w, n) = (c.wheels[i], a + 3 + Parts * 8 + i * Wheel);
                (o[n], o[n + 1], o[n + 2], o[n + 3]) = (w.was + (w.Road - w.was) * k, w.wasDrop + (w.drop - w.wasDrop) * k, w.flat ? Math.Max(w.ran, 0.001f) : 0, w.slide);
            }
            (o[a + LampsAt], o[a + LampsAt + 1], o[a + LampsAt + 2], o[a + LampsAt + 3]) = (c.lit.broken, c.lit.crack, c.lit.from, c.lit.brakes ? 1 : 0);
            c.dash.Say(k, o, a + DashAt);
        }
        /// Where a bumper sat on its car when it tore (car's own space): what its shape is measured from.
        public double Seat(int id, int end) => cars.TryGetValue(id, out var c) && c.parts[end > 0 ? 0 : 1] is { } p ? p.seat.z : 0;
        public const float Ahead = 3.2f;

        /// Where the things are that lie loose and still move (x, z of each): how the ground is there, `Under` wants to know
        /// next, before the tick (its height, and how much it rises to the +x and to the +z of it).
        public int Loose(object to)
        {
            asked.Clear();
            foreach (var c in order)
                foreach (var p in c.parts)
                    if (p?.state == 2 && p.still <= Still && asked.Count < 32) asked.Add(p);
            for (var i = 0; i < asked.Count; i++) (spots[i * 2], spots[i * 2 + 1]) = (asked[i].at.x, asked[i].at.z);
            if (to is List<float> list) list.AddRange(new ArraySegment<float>(spots, 0, asked.Count * 2));
            else if (asked.Count > 0) ((ITypedArray<float>)to).Write(spots, 0, (ulong)asked.Count * 2, 0);
            return asked.Count;
        }
        public void Under(object ground) => Under(Read(ground));
        public void Under(float[] g)
        {
            for (var i = 0; i < asked.Count; i++) asked[i].flat = new Flat { x = asked[i].at.x, z = asked[i].at.z, y = g[i * 3], dx = g[i * 3 + 1], dz = g[i * 3 + 2] };
            asked.Clear();
        }
        readonly List<Part> asked = new();
        readonly float[] spots = new float[64];
        /// This long without moving (s), and it is left alone.
        const float Still = 0.4f;

        /// What came off a car and where it is, for a friend's computer that was not there (twelve numbers a part, then how far
        /// each wheel went on its flat tyre), and the same back in there.
        public const int Kept = 12, All = Parts * Kept + 4;
        readonly float[] keep = new float[All];
        public void Keep(int id, object to) { Keep(id, keep); ((ITypedArray<float>)to).Write(keep, 0, (ulong)keep.Length, 0); }
        public void Keep(int id, float[] o)
        {
            Array.Clear(o, 0, o.Length);
            if (!cars.TryGetValue(id, out var c)) return;
            for (var i = 0; i < Parts; i++)
                if (c.parts[i] is { } p)
                    new[] { p.state, p.side, p.deep, p.dragged, p.open, p.at.x, p.at.y, p.at.z, p.turn.x, p.turn.y, p.turn.z, p.turn.w }.CopyTo(o, i * Kept);
            for (var i = 0; i < 4; i++) o[Parts * Kept + i] = c.wheels[i].ran;
        }
        public void Put(int id, object from) => Put(id, Read(from));
        public void Put(int id, float[] o)
        {
            if (!cars.TryGetValue(id, out var c)) return;
            // (Whoever saw more of it is right: nobody counts a way that was not driven.)
            for (var i = 0; i < 4; i++)
                if (c.wheels[i].flat) c.wheels[i].ran = Math.Max(c.wheels[i].ran, o[Parts * Kept + i]);
            for (var i = 0; i < Parts; i++)
            {
                var n = i * Kept;
                var state = (int)o[n];
                if (state is < 1 or > 3) continue;
                var (end, side) = (i is 0 or 2 or 3 ? 1 : -1, i % 2 == 0 ? 1 : -1);
                if (c.parts[i] == null)
                {
                    if (i < 2) Bumper(c, end, 0, o[n + 2], true);
                    else if (i < 6) Cap(c, end, side, true);
                    else Door(c, side, o[n + 2], true);
                }
                if (c.parts[i] is not { } p) continue;
                var turn = new Turn { x = o[n + 8], y = o[n + 9], z = o[n + 10], w = o[n + 11] };
                var size = turn.x * turn.x + turn.y * turn.y + turn.z * turn.z + turn.w * turn.w;
                if (size is < 0.9f or > 1.1f) turn = Turn.None;
                if (i < 2 && p.side != (int)o[n + 1]) (p.side, p.held) = (o[n + 1] < 0 ? -1 : 1, new V3((o[n + 1] < 0 ? -Bolt : Bolt) * p.half.x, 0.03f, 0));
                (p.state, p.deep, p.dragged, p.open, p.wasOpen, p.swing) = (state, o[n + 2], o[n + 3], o[n + 4], o[n + 4], 0);
                (p.at, p.turn, p.v, p.w, p.fresh, p.off, p.still) = (new V3(o[n + 5], o[n + 6], o[n + 7]), turn, default, default, false, false, 1);
                (p.wasAt, p.wasTurn) = (p.at, p.turn);
                // (What hangs has gone on with the car since: it drops from its seat again.)
                p.fresh = state == 1;
                // It lies there: so that is where the ground is.
                var low = 0f;
                for (var k = 0; k < 12; k++) if (p.Corner(k, out var arm)) low = Math.Min(low, arm.y);
                p.flat = new Flat { x = p.at.x, y = p.at.y + low, z = p.at.z };
            }
        }

        // ---- the body on its four springs ----

        /// How far in a bumper sits after the hardest hit (m): as far as the metal behind it went, which is further with `--crumple`.
        public static float Sinks = 0.28f;
        /// With `--crumple` a bumper that tears falls off: one that hung on by a bolt in front of a folded nose leaned on nothing.
        public static bool Drops;

        struct Lean { public float heave, pitch, roll; }

        sealed class Car
        {
            public int id;
            public float track, front, rear, weight, sag, wide, lng, hitX, hitDeep;
            public int loose;
            public Shapes shape = Plain;
            public readonly Part[] parts = new Part[Parts];
            public Lean now, was;
            Lean speed;
            /// Where the rules have it: this tick, the last one, and in between for the small step at hand.
            Place to, from;
            public Place at;
            V3 went;
            public V3 v;
            /// How its speed changed in the last tick: along (x) and to its left (z).
            V3 pull;
            /// What a door feels of it (m/s², the car's own space), and whether it was a crash.
            public V3 felt;
            public bool crash;
            /// How fast it went a tick ago: what pops off in a crash still does.
            public V3 before;
            float rise, tipped, leaned, hopP, hopR, pushP, pushR, pushY;
            int seen;
            public readonly List<int> near = new(), kerbs = new();
            public readonly Wheeled[] wheels = new Wheeled[4];
            public int slides;
            public Lit lit;
            public readonly Dash dash = new();
            /// It came in with this tick, or was put somewhere else.
            public bool Fresh => seen < 2;
            /// How hard it brakes, and how hard it is pushed sideways (m/s²).
            public float Brakes => -pull.x * Math.Sign(v.Along(MathF.Sin(to.yaw), MathF.Cos(to.yaw))) / Tick;
            public float Pulled => Within(pull.z / Tick, 25);
            /// How much its speed changed in this tick (m/s).
            public float Knocked => pull.Long;
            public float Sideways => Math.Abs(pull.z) / Tick;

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
                for (var w = 0; w < 4; w++) (wheels[w].was, wheels[w].wasDrop) = (wheels[w].Road, wheels[w].drop);
                foreach (var e in parts) if (e != null) (e.wasAt, e.wasTurn, e.wasOpen) = (e.at, e.turn, e.open);
                (felt, crash, before) = (default, false, went);
                (hopP, hopR, pushP, pushR, pushY) = (0, 0, 0, 0, 0);
                var (dx, dz) = (p.x - to.x, p.z - to.z);
                if (seen == 0 || dx * dx + dz * dz > 16)
                {
                    // New, or put somewhere else.
                    (from, to, at, seen, went, v) = (p, p, p, 1, default, default);
                    (rise, tipped, leaned, speed, now, was, pull) = (0, 0, 0, default, default, default, default);
                    foreach (var e in parts) if (e?.state == 1) e.state = 3;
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
                    felt = new V3(-Within(side / Tick, 90), 0, -Within(along / Tick, 90));
                    // (Going round and round fast pulls that hard too, but evenly.)
                    if (Math.Min(pull.Long, MathF.Sqrt(a1 * a1 + a2 * a2)) / Tick > Knock)
                    {
                        crash = true;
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
                        // (The tick that takes it up to the wall: the next one stops it, and that is the kick.)
                        if (hitDeep > 0 && along * before.Along(s, c) < 0) pushP *= 0.3f;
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

            public void Goes(float k) => at = Place.Mix(from, to, k).Known();
            /// How far the spring of a wheel is pushed in: a flat tyre lets it out.
            float Give(int i, float x, float z) => wheels[i].drop - (now.heave - now.pitch * z + now.roll * x);

            public void Rock()
            {
                if (seen < 2) return;
                var (y, p, r) = (pushY, pushP, pushR);
                // Each corner has a spring worth a quarter of the weight at rest. It pushes and never pulls: a tail that is
                // thrown up leaves the ground, and its wheels hang.
                var stiff = G / (4 * sag);
                var damp = 2 * 0.3f * MathF.Sqrt(G / sag) / 4;
                for (var i = 0; i < 4; i++)
                {
                    var (x, z) = ((i & 1) == 0 ? track : -track, i < 2 ? front : rear);
                    var give = Give(i, x, z);
                    wheels[i].load = 0;
                    var going = -(speed.heave - speed.pitch * z + speed.roll * x);
                    if (give < -sag) continue;
                    var f = stiff * give + damp * going;
                    // (Rubber: it stops a car and hardly throws it back.)
                    if (give > Stop) f += (give - Stop) * (going > 0 ? 1500 : 150) + Math.Max(0, going) * 14;
                    // A kerb kicks. (More than real: it is to be seen from across the street.)
                    if (wheels[i].hop > 0) f += Math.Min(wheels[i].hop, 0.05f) * 66 + Math.Max(0, wheels[i].fast) * 1.2f;
                    f = Math.Max(f, -G / 4);
                    wheels[i].load = 1 + f * 4 / G;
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
                    if (Give(i, x, z) >= -sag) continue;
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
                    most = Math.Max(most, -Give(i, (i & 1) == 0 ? track : -track, i < 2 ? front : rear) - sag);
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
                var rest = shape.beam[p.end > 0 ? 0 : 1];
                p.seat = rest - new V3(0, 0, p.end * Sinks * Math.Min(1, p.deep));
                // It lets go where it was hit.
                p.side = x > 0.05f ? -1 : 1;
                p.held = new V3(p.side * Bolt * p.half.x, 0.03f, 0);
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

        // ---- what comes off ----

        /// The ground under a loose thing: how high it is there, and how it slopes.
        struct Flat
        {
            public float x, y, z, dx, dz;
            public float At(V3 p) => y + (p.x - x) * dx + (p.z - z) * dz;
            /// As the car it came from had it.
            public static Flat Under(in Place c, V3 p)
            {
                var y = c.Ground(p);
                return new Flat { x = p.x, y = y, z = p.z, dx = (c.Ground(p + new V3(0.2f, 0, 0)) - y) * 5, dz = (c.Ground(p + new V3(0, 0, 0.2f)) - y) * 5 };
            }
        }

        sealed class Part
        {
            /// 0 a bumper, 1 a hubcap (it looks along its x), 2 a door.
            public int kind;
            public int end, side, state;
            public float deep, dragged, still, open, wasOpen, swing;
            public bool off, fresh;
            public V3 seat, held, at, wasAt, v, w;
            /// The ground under it, once it lies loose.
            public Flat flat;
            public Turn turn = Turn.None, wasTurn = Turn.None;
            /// Half its size, and how hard it is to turn, by its weight.
            public V3 half;
            V3 Heavy => kind == 1
                ? new(half.y * half.y / 2, half.y * half.y / 4, half.y * half.y / 4)
                : new((half.y * half.y + half.z * half.z) / 3 + (kind == 0 ? 0.012f : 0), (half.x * half.x + half.z * half.z) / 3, (half.x * half.x + half.y * half.y) / 3);
            /// How easily it turns, about the world's own axes, as it lies in this small step.
            V3 ex, ey, ez;
            public void Lies()
            {
                var heavy = Heavy;
                var (a, b, c) = (turn.Of(new V3(1, 0, 0)), turn.Of(new V3(0, 1, 0)), turn.Of(new V3(0, 0, 1)));
                var (u, v, w) = (a * (1 / heavy.x), b * (1 / heavy.y), c * (1 / heavy.z));
                ex = u * a.x + v * b.x + w * c.x;
                ey = u * a.y + v * b.y + w * c.y;
                ez = u * a.z + v * b.z + w * c.z;
            }
            public V3 Swings()
            {
                var (h, l) = (Heavy, turn.Back(w));
                return turn.Of(new V3(l.x * h.x, l.y * h.y, l.z * h.z));
            }
            /// Twelve spots on it that can touch things: the corners and the middle of a long thing, the edge of a round one.
            public bool Corner(int i, out V3 arm)
            {
                if (kind != 1)
                {
                    arm = turn.Of(new V3(i < 4 ? -half.x : i < 8 ? half.x : 0, (i & 1) == 0 ? -half.y : half.y, (i & 2) == 0 ? -half.z : half.z));
                    return true;
                }
                if (i < 10)
                {
                    var (s, c) = (MathF.Sin(i * MathF.PI / 5), MathF.Cos(i * MathF.PI / 5));
                    // (A little inside the edge: it rolls on its lowest spot, not from corner to corner.)
                    arm = turn.Of(new V3((i & 1) == 0 ? half.x : -half.x, c * half.y * 0.95f, s * half.y * 0.95f));
                    return true;
                }
                // The lowest spot of either face, wherever that is now.
                var axis = turn.Of(new V3(i == 10 ? 1 : -1, 0, 0));
                var down = new V3(0, -1, 0) - axis * -axis.y;
                var far = down.Long;
                arm = axis * half.x + down * (half.y / Math.Max(far, 1e-3f));
                return far > 0.05f;
            }
            public V3 Eased(V3 t) => new(ex.Dot(t), ey.Dot(t), ez.Dot(t));
        }
        /// How far along a bumper its last bolt is, from its middle to its end.
        const float Bolt = 0.82f;

        /// The walls a bumper of this car could reach.
        void Near(Car c)
        {
            c.near.Clear();
            foreach (var p in c.parts)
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
            if (p.state == 1 && p.kind == 1) Pop(c, p);
            if (p.state == 1 && p.kind == 2)
            {
                Swing(c, p);
                return;
            }
            if (p.state == 1)
            {
                p.dragged += MathF.Sqrt(c.v.x * c.v.x + c.v.z * c.v.z) * Step;
                if (p.off || p.dragged > Drags) Fall(c, p);
            }
            if (p.state == 2 && p.still > Still && !Coming(p)) return;

            p.v.y -= 9.8f * Step;
            var calm = 1 - (p.state == 1 ? 2.5f : p.kind == 1 ? 0.9f : 0.4f) * Step;
            p.w *= calm;
            // Which of its corners could touch something in this small step: most hang in the air.
            p.Lies();
            touching = 0;
            for (var i = 0; i < 12; i++)
            {
                if (!p.Corner(i, out var arm)) continue;
                if (Close(c, p, p.at + arm)) arms[touching++] = arm;
            }
            // A few rounds, since a push at one end moves the other.
            for (var n = 0; n < 4; n++)
            {
                if (p.state == 1) Hold(c, p);
                for (var i = 0; i < touching; i++)
                {
                    var arm = arms[i];
                    var at = p.at + arm;
                    var under = Ground(c, p, at) - at.y;
                    if (under > 0) Push(p, arm, new V3(0, 1, 0), under, default);
                    foreach (var w in c.near) Wall(p, arm, at, w);
                    if (p.state == 1)
                    {
                        // It hangs in front of the car (or behind it), never in under the wheels.
                        var z = c.at.In(at).z * p.end;
                        var face = Math.Min(c.shape.Nearest(p.end), Math.Abs(p.seat.z) - 0.14f);
                        if (z < face) Push(p, arm, c.at.Facing().Of(new V3(0, 0, p.end)), face - z, c.v);
                        // Nor does it swing out straight ahead when the car backs off: the last bracket only bends so far.
                        else if (z > face + Out) Push(p, arm, c.at.Facing().Of(new V3(0, 0, -p.end)), z - face - Out, c.v);
                    }
                    else foreach (var o in order) Bump(o, p, arm, at, o == c);
                }
            }
            // A bent one doesn't come to stand like an arch: it topples onto its flat side.
            if (Drops && p.state == 2 && p.kind == 0 && touching > 0)
            {
                var up = p.turn.Of(new V3(0, 1, 0));
                if (up.y < 0) up *= -1;
                if (up.y < 0.97f) p.w += up.Cross(new V3(0, 1, 0)) * (14 * Step);
            }
            p.at += p.v * Step;
            if (p.kind == 0) p.turn = p.turn.On(p.w, Step);
            else
            {
                // What spins keeps its swing as it tips, so a cap rolls on its edge, wobbles and lies down.
                var swing = p.Swings();
                p.turn = p.turn.On(p.w, Step);
                p.Lies();
                p.w = p.Eased(swing);
            }
            p.still = p.state == 2 && p.v.Long < 0.12f && p.w.Long < 0.25f ? p.still + Step : 0;
        }

        readonly V3[] arms = new V3[12];
        int touching;
        /// Is that spot of a bumper within a few centimetres of anything it could meet?
        bool Close(Car c, Part p, V3 at)
        {
            const float By = 0.08f;
            if (Ground(c, p, at) - at.y > -By) return true;
            foreach (var i in c.near)
                if (Math.Abs(at.x - walls[i]) < walls[i + 3] + By && Math.Abs(at.y - walls[i + 1]) < walls[i + 4] + By && Math.Abs(at.z - walls[i + 2]) < walls[i + 5] + By) return true;
            if (p.state == 1)
            {
                var z = c.at.In(at).z * p.end - Math.Min(c.shape.Nearest(p.end), Math.Abs(p.seat.z) - 0.14f);
                return z < By || z > Out - By;
            }
            foreach (var o in order)
            {
                var (dx, dz, far) = (at.x - o.at.x, at.z - o.at.z, o.lng + 1);
                if (dx * dx + dz * dz < far * far) return true;
            }
            return false;
        }

        float Ground(Car c, Part p, V3 at) => p.state == 1 ? c.at.Ground(at) : p.flat.At(at) + (p.kind == 1 ? Ridge(at) : 0);

        void Fall(Car c, Part p)
        {
            (p.state, p.flat) = (2, Flat.Under(c.at, p.at));
            fell++;
            if (!p.off) return;
            // Knocked off: up, away from the car and to the side that let go first, turning over.
            var away = c.at.Facing().Of(new V3(-p.side * 1.5f, 0, p.end * 0.8f));
            p.v = c.v * 0.3f + away + new V3(0, 2.6f, 0);
            p.w = c.at.Facing().Of(new V3(p.end * 5, p.side * 2.2f, -p.side * 1.6f));
        }

        /// A hubcap jumps off: on the way the car was going, a little out to its side, and turning as the wheel did.
        void Pop(Car c, Part p)
        {
            (p.state, p.flat) = (2, Flat.Under(c.at, p.at));
            var face = c.at.Facing();
            var out_ = face.Of(new V3(p.side, 0, 0));
            var on = c.before.Long > c.v.Long ? c.before : c.v;
            var along = face.Back(on).z;
            p.at += out_ * 0.03f;
            p.v = on * 0.8f + out_ * 1.3f + new V3(0, 1.1f, 0);
            p.w = face.Of(new V3(along * 0.8f / p.half.y, p.side * 0.5f, -p.side * 0.7f));
        }

        /// A door on its hinges with no latch: what the car does throws it open and shut.
        void Swing(Car c, Part p)
        {
            // (With the latch broken it never hangs quite in line with its hinges.)
            var (s, o) = (MathF.Sin(p.open + 0.08f), MathF.Cos(p.open + 0.08f));
            var g = c.Facing().Back(new V3(0, -9.8f, 0));
            var felt = c.felt + g;
            var fast = c.at.Facing().Back(c.v).z;
            // Its weight sits half a door from the hinge, and the wind pushes it shut (or open, going backwards).
            var push = (p.side * o * felt.x + s * felt.z) * 1.5f / c.shape.Long - 0.03f * fast * Math.Abs(fast) * s;
            p.swing += push * Step;
            // The hinges are stiff.
            p.swing -= Math.Sign(p.swing) * Math.Min(Math.Abs(p.swing), (0.2f + 0.9f * Math.Abs(p.swing)) * Step);
            p.open += p.swing * Step;
            if (p.open < 0) (p.open, p.swing) = (0, Math.Abs(p.swing) * 0.3f);
            if (p.open > Wide) (p.open, p.swing) = (Wide, -Math.Abs(p.swing) * 0.35f);
            Leaves(c, p);
            // In the way of something: that shuts it, or takes it along.
            for (var n = 0; n < 24 && p.open > 0.05f && Meets(c, p); n++)
            {
                if (c.v.Long > 4) p.off = true;
                p.open = Math.Max(0, p.open - 0.05f);
                p.swing = Math.Min(p.swing, -0.3f);
                Leaves(c, p);
            }
            // A crash with the door wide open is more than hinges take.
            if (c.crash && p.open > 0.4f) p.off = true;
            if (!p.off) return;
            (p.state, p.flat) = (2, Flat.Under(c.at, p.at));
            ripped++;
            var face = c.at.Facing();
            p.v = (c.crash ? c.before * 0.5f : c.v * 0.6f) + face.Of(new V3(p.side * 1.8f, 2.4f, 0));
            p.w = face.Of(new V3(1.2f, -p.side * 3.5f, -p.side * 2.2f));
        }
        /// How far a door opens (rad).
        const float Wide = 1.15f;
        static void Leaves(Car c, Part p)
        {
            var turn = Turn.About(new V3(0, 1, 0), -p.side * p.open);
            p.at = c.Spot(p.seat + turn.Of(new V3(p.side * c.shape.middle.x, c.shape.middle.y, c.shape.middle.z)));
            p.turn = c.Facing() * turn;
        }
        bool Meets(Car c, Part p)
        {
            for (var i = 0; i < 4; i++)
            {
                var at = p.at + p.turn.Of(new V3(p.side * 0.03f, i < 2 ? 0.09f - p.half.y : p.half.y - 0.29f, (i & 1) == 0 ? 0.02f - p.half.z : -0.1f));
                foreach (var w in c.near)
                    if (Math.Abs(at.x - walls[w]) < walls[w + 3] && Math.Abs(at.y - walls[w + 1]) < walls[w + 4] && Math.Abs(at.z - walls[w + 2]) < walls[w + 5]) return true;
                foreach (var o in order)
                {
                    if (o == c || Math.Abs(at.x - o.at.x) + Math.Abs(at.z - o.at.z) > o.lng + o.wide) continue;
                    var l = o.at.In(at);
                    if (Math.Abs(l.x) < o.wide && Math.Abs(l.z) < o.lng - 0.1f && l.y is > 0 and < 1.3f) return true;
                }
            }
            return false;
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
            var lng = own && l.z * p.end > 0 ? Math.Min(c.shape.Nearest(p.end), Math.Abs(p.seat.z) - 0.14f) : c.lng - 0.1f;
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
            /// How much of it goes the way a car looks whose turn has this sine and cosine.
            public float Along(float sin, float cos) => x * sin + z * cos;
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
