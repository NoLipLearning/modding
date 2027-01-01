using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using PaidLeave.Town;
using static PaidLeave.Town.Materials;
using V = System.Numerics.Vector3;
using Q = System.Numerics.Quaternion;

namespace PaidLeave.CarPaint
{
    using Mesh = PaidLeave.Three.Mesh;

    /// The big pieces a hard crash takes off a car, with `Smash.On`: its hood, its trunk lid, its light bar, the fire engine's ladders.
    /// First they come loose (a hood stands up and flaps), then they fly, and lie about until the call is over. For the eye only, and worked
    /// out of the dents and of how the car moved, so everybody in a co-op call sees the same pieces go the same way; where one comes to
    /// lie may differ by a little. Bumpers, hubcaps and doors are older and have their own place (Cars/Cars.cs).
    public sealed class LoosePanels
    {
        const int HOOD = 0, TRUNK = 1, BAR = 2, LADDER = 3, KINDS = 4;
        /// How much of a hit each takes before it lets go a little, and before it flies (a dent's depth, 0 to 1).
        static readonly double[] GIVES = { 0.38, 0.38, 0.5, 0.45 }, FLIES = { 0.72, 0.72, 0.72, 0.62 };
        /// The metal is drawn bent a few pictures after the hit: then the piece goes, as bent as the car is.
        const double WAITS = 0.07;
        const double STEP = 1.0 / 90;
        /// A hood that stands up is blown off from here on (m/s).
        const double WIND = 13;

        sealed class Part
        {
            public int kind;
            /// What it has been through, and when something is due to come of it.
            public double strain, due = double.PositiveInfinity;
            /// 0 where it belongs, 1 loose but on the car, 2 off it, 3 gone: it came off before anybody here saw the car.
            public int state;
            public Group thing;
            /// Its middle on the car, and its hinge from there (z). How far up it stands, how fast, and how far it stays up.
            public V mid, half;
            public double hinge, open, rate, rest;
            public V at, v, w;
            public Q turn;
            /// How long it has been still, how long it has lain on something, and how long up on a car (little hops and all).
            public double quiet, tired, perched;
            public bool still;
            /// Since when it lies down for good (s, 0: not yet), how fast it tips over, its own metal, and what lies near it on the road.
            public double lays;
            public float tips;
            public List<V> metal;
            public List<(Object3D thing, V mid, V half)> near;
        }
        sealed class Wreck
        {
            public CarView view;
            public FrameCars car;
            public readonly Part[] parts = new Part[KINDS];
            public V at, v, before;
            public Q turn;
            public double t = double.NaN, half, wide;
            public int seed;
        }

        readonly Object3D root;
        readonly Func<World> world;
        readonly Dictionary<Group, Wreck> wrecks = new Dictionary<Group, Wreck>();
        /// Is the new metal of this car still on its way?
        public Func<Object3D, bool> bending = _ => false;
        double clock = double.NaN;
        /// Cutting one out of a car takes a moment: one in a picture.
        bool made;

        public LoosePanels(Object3D root, Func<World> world) => (this.root, this.world) = (root, world);

        static V Of(Vector3 v) => new V((float)v.x, (float)v.y, (float)v.z);
        static V Turned(V v, Q q) => V.Transform(v, q);
        /// Always the same for the same car and piece: -1 to 1.
        static float Any(int seed, int n)
        {
            var s = Math.Sin(seed * 12.9898 + n * 78.233) * 43758.5453;
            return (float)((s - Math.Floor(s)) * 2 - 1);
        }

        static bool Has(FrameCars c, int kind) => c.hirail != true && c.wreck == null && (kind switch
        {
            HOOD => c.engine != true,
            TRUNK => c.ambulance != true && c.suv != true,
            BAR => c.engine == true || c.police && c.ambulance != true,
            _ => c.engine == true,
        });

        /// New dents. `old`: the car was like that before it came into the picture, so its pieces are gone and lie nowhere.
        public void Hit(CarView view, FrameCars c, List<VehicleDents> dents, double t, bool old)
        {
            if (!wrecks.TryGetValue(view.group, out var w)) wrecks[view.group] = w = new Wreck { view = view, car = c };
            var van = c.ambulance == true;
            w.half = (c.engine == true ? FireCrewRules.ENGINE_HALF : van ? VehicleRules.AMBULANCE_HALF : VehicleRules.CAR_HALF).z;
            w.wide = (c.engine == true ? FireCrewRules.ENGINE_HALF : van ? VehicleRules.AMBULANCE_HALF : VehicleRules.CAR_HALF).x;
            foreach (var d in dents)
            {
                // (A heavy one is dented less by the same speed.)
                var deep = Math.Min(1, d.deep / (van ? 0.7 : 1));
                bool front = d.z > w.half * 0.62, rear = d.z < -w.half * 0.62;
                w.seed = (int)Math.Round(d.x * 31 + d.z * 17 + deep * 101) + (int)(c.color ?? 7) % 97;
                for (var k = 0; k < KINDS; k++)
                {
                    if (!Has(c, k)) continue;
                    var p = w.parts[k] ??= new Part { kind = k };
                    p.strain += deep * (k switch
                    {
                        HOOD => front ? 1 : rear ? 0 : d.z > 0.6 ? 0.7 : 0.15,
                        TRUNK => rear ? 1 : front ? 0 : d.z < -0.6 ? 0.6 : 0.1,
                        _ => front ? 1 : 0.85,
                    });
                    if (p.strain < GIVES[k] || p.state > 1) continue;
                    if (!old) p.due = Math.Min(p.due, t + WAITS);
                    else if (p.strain >= FLIES[k] && Make(w, p)) (p.state, p.thing.visible) = (3, false);
                }
            }
        }

        /// The car stands where it is drawn.
        public void Placed(CarView view, FrameCars c, double t)
        {
            if (!wrecks.TryGetValue(view.group, out var w))
            {
                // (How fast it was before the hit is all there is to know of one that is whole.)
                wrecks[view.group] = w = new Wreck { view = view };
            }
            w.car = c;
            var (at, g) = (Of(view.group.position), view.group);
            var q = new Quaternion().SetFromEuler(g.rotation);
            var turn = new Q((float)q.x, (float)q.y, (float)q.z, (float)q.w);
            var dt = t - w.t;
            if (dt > 1e-4 && dt < 0.5 && V.Distance(at, w.at) < 40 * dt + 0.5)
            {
                w.before = w.v;
                w.v = (at - w.at) / (float)dt;
            }
            else if (!(Math.Abs(dt) <= 1e-4)) w.v = w.before = default;
            if (!(Math.Abs(dt) <= 1e-4)) (w.t, w.at) = (t, at);
            w.turn = turn;
            foreach (var p in w.parts)
            {
                if (p == null) continue;
                if (t >= p.due && !bending(g) && !(made && p.thing == null))
                {
                    made |= p.thing == null;
                    Goes(w, p, t);
                }
                if (p.state != 1) continue;
                if (p.kind < BAR && Math.Abs(c.speed) > WIND && p.open > 0.2)
                {
                    Flies(w, p, 0.9f);
                    continue;
                }
                Flap(p, Math.Max(0, Math.Min(0.1, dt)), w);
                var (_, where, way) = Sits(w, p);
                Put(p, where, way);
            }
        }

        /// It lets go, a little or for good.
        void Goes(Wreck w, Part p, double t)
        {
            p.due = double.PositiveInfinity;
            if (p.state == 0 && !Make(w, p)) return;
            var flies = p.strain >= FLIES[p.kind];
            if (!flies)
            {
                p.rate = p.state == 0 ? 7 : 5;
                p.rest = p.kind < BAR ? 0.34 + 0.1 * Any(w.seed, p.kind) : 0;
                p.state = 1;
                return;
            }
            p.state = 1;
            Flies(w, p, 0);
        }

        static void Flap(Part p, double dt, Wreck w)
        {
            if (p.kind >= BAR)
            {
                p.open = 1;
                return;
            }
            // On what is left of its hinge: gravity and a bent hinge hold it at `rest`, and it bounces there.
            for (var n = 0; n < 4; n++)
            {
                p.rate += ((p.rest - p.open) * 42 - p.rate * 2.4) * dt / 4;
                p.open += p.rate * dt / 4;
                if (p.open >= 0.03) continue;
                (p.open, p.rate) = (0.03, Math.Abs(p.rate) * 0.4);
            }
            if (p.open > 1.5) (p.open, p.rate) = (1.5, -Math.Abs(p.rate) * 0.3);
        }

        /// Where a piece is that is still on the car.
        static (V hinge, V at, Q turn) Sits(Wreck w, Part p)
        {
            Q own;
            V mid = p.mid, hinge = mid;
            if (p.kind < BAR)
            {
                hinge.Z += (float)p.hinge;
                // (A hood opens at the nose, a trunk at the tail, and neither quite straight any more.)
                own = Q.CreateFromAxisAngle(V.UnitX, (float)(p.open * Math.Sign(p.hinge)) * -1) * Q.CreateFromAxisAngle(V.UnitZ, 0.07f * Any(w.seed, p.kind + 5));
                mid = hinge + Turned(new V(0, 0, (float)-p.hinge), own);
            }
            else own = Q.CreateFromAxisAngle(V.UnitY, 0.22f * Any(w.seed, 8)) * Q.CreateFromAxisAngle(V.UnitZ, 0.1f);
            return (hinge, w.at + Turned(mid, w.turn), w.turn * own);
        }

        void Flies(Wreck w, Part p, float wind)
        {
            var (_, at, turn) = Sits(w, p);
            (p.state, p.at, p.turn, p.still, p.quiet, p.tired, p.perched, p.lays) = (2, at, turn, false, 0, 0, 0, 0);
            V left = Turned(V.UnitX, w.turn), ahead = Turned(V.UnitZ, w.turn);
            // What sat on the car goes on as the car went before the hit.
            var went = w.before.LengthSquared() > w.v.LengthSquared() ? w.before : w.v;
            went.Y = 0;
            float a = Any(w.seed, p.kind), b = Any(w.seed, p.kind + 11);
            switch (p.kind)
            {
                case HOOD:
                    p.v = went * (wind > 0 ? 0.55f : 0.38f) + new V(0, 6.2f + a, 0) + left * b * 1.6f;
                    p.w = left * -(8 + 2 * b) + ahead * a * 2;
                    break;
                case TRUNK:
                    p.v = went * 0.5f + new V(0, 4.8f + a, 0) + left * b * 1.6f - ahead * 1.2f;
                    p.w = left * (7 + 2 * b) + ahead * a * 2;
                    break;
                case BAR:
                    // It skids off the roof and spins flat, like a dropped tray: end over end it stood on its end up there.
                    p.v = went * 0.72f + new V(0, 2.2f + 0.4f * a, 0) + left * (b < 0 ? -1 : 1) * (1.6f + 0.8f * Math.Abs(b));
                    p.w = left * (1.1f + 0.4f * a) + V.UnitY * (b < 0 ? -1 : 1) * (3.5f + 2 * Math.Abs(b));
                    break;
                default:
                    // Like a spear.
                    p.v = went * 0.85f + new V(0, 2.1f, 0) + left * b * 0.5f;
                    p.w = left * 0.7f + V.UnitY * b * 0.9f;
                    break;
            }
            Put(p, p.at, p.turn);
        }

        static void Put(Part p, V at, Q q)
        {
            p.thing.position.Set(at.X, at.Y, at.Z);
            p.thing.quaternion.Set(q.X, q.Y, q.Z, q.W);
        }

        /// What lies or flies about moves on, once all cars stand where they are.
        public void Step(double t)
        {
            made = false;
            var dt = t - clock;
            if (double.IsNaN(dt) || dt < 0 || dt > 1) { clock = t; return; }
            var steps = (int)(dt / STEP);
            if (steps == 0) return;
            clock += steps * STEP;
            foreach (var w in wrecks.Values)
                foreach (var p in w.parts)
                {
                    if (p == null || p.state != 2) continue;
                    if (p.still)
                    {
                        if (!Woken(p)) continue;
                        (p.still, p.quiet, p.tired, p.perched, p.lays) = (false, 0, 0, 0, 0);
                    }
                    for (var n = 0; n < steps && !p.still; n++) Move(p);
                    Put(p, p.at, p.turn);
                }
        }

        bool Woken(Part p)
        {
            foreach (var w in wrecks.Values)
                if (w.v.LengthSquared() > 1 && V.DistanceSquared(w.at, p.at) < 16) return true;
            return false;
        }

        void Move(Part p)
        {
            const float dt = (float)STEP;
            if (p.lays > 0)
            {
                Lays(p, dt);
                return;
            }
            p.v.Y -= 9.8f * dt;
            // (Sheet metal sails a little.)
            var air = p.kind < BAR ? 0.35f : 0.05f;
            p.v *= 1 - air * dt;
            p.w *= 1 - 0.5f * dt;
            p.at += p.v * dt;
            p.turn = Q.Normalize(new Q(p.w * dt / 2, 0) * p.turn + p.turn);
            bool touched = false, up = false;
            for (var i = 0; i < 8; i++)
            {
                var arm = Turned(new V((i & 1) == 0 ? -p.half.X : p.half.X, (i & 2) == 0 ? -p.half.Y : p.half.Y, (i & 4) == 0 ? -p.half.Z : p.half.Z), p.turn);
                var at = p.at + arm;
                var under = (float)Terrain.GroundY(at.X, at.Z) - at.Y;
                if (under > 0)
                {
                    touched = true;
                    Push(p, arm, V.UnitY, under, default, 0.5f);
                }
                foreach (var w in wrecks.Values) if (OnCar(p, w, arm, p.at + arm))
                    {
                        touched = up = true;
                        // Nothing stays lying on a car, or leaning against one.
                        var off = new V(p.at.X - w.at.X, 0, p.at.Z - w.at.Z);
                        if (off.LengthSquared() > 1e-4f) p.v += V.Normalize(off) * 1.2f * dt;
                    }
            }
            // On its edge or its end it topples: sheet metal and a light bar lie flat.
            var flat = Turned(V.UnitY, p.turn);
            var lies = Math.Abs(flat.Y) > 0.93f;
            if (touched && !lies) p.w += V.Cross(flat.Y < 0 ? -flat : flat, V.UnitY) * 16 * dt;
            Walls(p);
            // (From its first landing on, little hops and all.)
            if (touched || p.tired > 0) p.tired += STEP;
            // Leaning half on a car, half on the road: it stays as it leans.
            if (touched && p.tired > 2.5 && p.v.LengthSquared() < 0.3f)
            {
                (p.still, p.v, p.w) = (true, default, default);
                return;
            }
            if (up || !touched && p.perched > 0 && p.v.LengthSquared() < 1) p.perched += STEP;
            else if (!up) p.perched = 0;
            if (up)
            {
                // A ladder may stay up on the engine, and nothing trembles up there for ever.
                var since = (float)(p.perched - (p.kind == LADDER ? 0.5 : 1.2));
                if (since < 0) return;
                p.v *= 1 - Math.Min(0.5f, 12 * since * dt);
                p.w *= 1 - Math.Min(0.5f, 12 * since * dt);
                p.quiet = p.v.LengthSquared() < 0.05f && p.w.LengthSquared() < 0.25f ? p.quiet + STEP : 0;
                if (p.quiet > 0.2 || since > 1.5f) (p.still, p.v, p.w) = (true, default, default);
            }
            // It has bounced enough: now it lies down.
            else if (touched && p.tired > 0.4 && p.v.LengthSquared() < 2.5f) Lie(p);
        }

        /// Left to bounce on its corners a bent sheet rocks for ever. So once it has landed it tips onto its flat side, slides clear of what
        /// lies there already, and then it is still.
        void Lie(Part p)
        {
            (p.lays, p.tips) = (STEP, 0.8f);
            p.metal ??= Metal(p.thing, 2000);
            p.near = new List<(Object3D, V, V)>();
            foreach (var o in root.children)
            {
                if (o == p.thing || !o.visible || o.name == null || !o.name.StartsWith("loose", StringComparison.Ordinal)) continue;
                double x = o.position.x - p.at.X, z = o.position.z - p.at.Z;
                if (x * x + z * z > 9) continue;
                V lo = new V(99), hi = new V(-99);
                foreach (var v in Metal(o, 200)) (lo, hi) = (V.Min(lo, v), V.Max(hi, v));
                if (lo.X < hi.X) p.near.Add((o, (lo + hi) / 2, (hi - lo) / 2));
            }
        }

        /// Spots all over a thing, at most about so many of each of its meshes.
        static List<V> Metal(Object3D thing, int most)
        {
            var all = new List<V>();
            foreach (var o in thing.children)
            {
                if (!(o is Mesh m) || m.geometry?.GetAttribute("position") is not { } pos) continue;
                for (int i = 0, by = Math.Max(1, pos.count / most); i < pos.count; i += by) all.Add(new V((float)pos.GetX(i), (float)pos.GetY(i), (float)pos.GetZ(i)));
            }
            return all;
        }

        void Lays(Part p, float dt)
        {
            p.lays += dt;
            p.tired += dt;
            // The side it is nearer to lying on, and the road under it.
            var side = Turned(V.UnitY, p.turn);
            if (side.Y < 0) side = -side;
            float Road(float x, float z) => (float)Terrain.GroundY(x, z);
            const float BY = 0.4f;
            var road = V.Normalize(new V(Road(p.at.X - BY, p.at.Z) - Road(p.at.X + BY, p.at.Z), 2 * BY, Road(p.at.X, p.at.Z - BY) - Road(p.at.X, p.at.Z + BY)));
            var axis = V.Cross(side, road);
            var off = axis.Length();
            if (off > 0.003f)
            {
                // It falls over faster and faster, as a thing on its edge does.
                p.tips += (4 + 16 * off) * dt;
                var left = (float)Math.Atan2(off, V.Dot(side, road));
                p.turn = Q.Normalize(Q.CreateFromAxisAngle(axis / off, Math.Min(left, p.tips * dt)) * p.turn);
            }
            p.w = new V(0, p.w.Y * (1 - 6 * dt), 0);
            p.turn = Q.Normalize(Q.CreateFromAxisAngle(V.UnitY, p.w.Y * dt) * p.turn);
            p.v.X *= 1 - 5 * dt;
            p.v.Z *= 1 - 5 * dt;
            // Clear of a bumper that lies there, and of a car.
            var clear = true;
            foreach (var (o, mid, size) in p.near)
            {
                var turn = new Q((float)o.quaternion.x, (float)o.quaternion.y, (float)o.quaternion.z, (float)o.quaternion.w);
                var at = new V((float)o.position.x, (float)o.position.y, (float)o.position.z) + Turned(mid, turn);
                if (!Within(p.at, p.turn, p.half, at, turn, size, out var way)) continue;
                clear = false;
                p.v += way * 9 * dt;
            }
            // And of boxes, posts and walls: no corner of it stays in one.
            if (world()?.level is { } level)
                foreach (var c in SharedInterior.LevelGeometry(level).colliders)
                {
                    if (c.center.y + c.half.y < p.at.Y + 0.05 || c.center.y - c.half.y > p.at.Y + 0.2) continue;
                    if (Math.Abs(p.at.X - c.center.x) > c.half.x + 1.5 || Math.Abs(p.at.Z - c.center.z) > c.half.z + 1.5) continue;
                    if (!Within(p.at, p.turn, p.half, new V((float)c.center.x, 0, (float)c.center.z), Q.Identity, new V((float)c.half.x, (float)c.half.y, (float)c.half.z), out var way)) continue;
                    clear = false;
                    p.v += way * 9 * dt;
                }
            p.at.X += p.v.X * dt;
            p.at.Z += p.v.Z * dt;
            var lowest = float.NegativeInfinity;
            foreach (var spot in p.metal)
            {
                var arm = Turned(spot, p.turn);
                lowest = Math.Max(lowest, Road(p.at.X + arm.X, p.at.Z + arm.Z) - arm.Y);
            }
            foreach (var w in wrecks.Values)
                for (var i = 0; i < 8; i++)
                {
                    var arm = Turned(new V((i & 1) == 0 ? -p.half.X : p.half.X, (i & 2) == 0 ? -p.half.Y : p.half.Y, (i & 4) == 0 ? -p.half.Z : p.half.Z), p.turn);
                    if (!OnCar(p, w, arm, p.at + arm)) continue;
                    var away = new V(p.at.X - w.at.X, 0, p.at.Z - w.at.Z);
                    if (away.LengthSquared() > 1e-4f) p.v += V.Normalize(away) * 2 * dt;
                    clear = false;
                }
            // (It came down on a car after all: that is another matter.)
            if (!clear && p.at.Y > lowest + 0.3f && p.lays > 0.3)
            {
                (p.lays, p.perched) = (0, 1);
                return;
            }
            Walls(p);
            // Down onto the road, and never into it.
            p.v.Y -= 9.8f * dt;
            p.at.Y += p.v.Y * dt;
            var down = p.at.Y <= lowest + 0.002f;
            if (down) (p.at.Y, p.v.Y) = (Math.Min(lowest, p.at.Y + 1.5f * dt), 0);
            var settled = down && p.at.Y > lowest - 0.003f && off <= 0.02f && clear && p.v.X * p.v.X + p.v.Z * p.v.Z < 0.01f;
            if (!settled && p.lays < 2.5) return;
            p.at.Y = lowest;
            (p.still, p.v, p.w, p.near) = (true, default, default, null);
        }

        /// Do two things on the road lie in each other, seen from above? Then which way is out, the shortest.
        static bool Within(V a, Q aTurn, V aHalf, V b, Q bTurn, V bHalf, out V way)
        {
            way = default;
            var least = float.PositiveInfinity;
            var ways = new V[6];
            for (var i = 0; i < 3; i++)
            {
                var one = i == 0 ? V.UnitX : i == 1 ? V.UnitY : V.UnitZ;
                (ways[i], ways[i + 3]) = (Turned(one, aTurn), Turned(one, bTurn));
            }
            foreach (var w in ways)
            {
                var n = new V(w.X, 0, w.Z);
                if (n.LengthSquared() < 0.04f) continue;
                n = V.Normalize(n);
                float Reach(int from, V half) => half.X * Math.Abs(V.Dot(ways[from], n)) + half.Y * Math.Abs(V.Dot(ways[from + 1], n)) + half.Z * Math.Abs(V.Dot(ways[from + 2], n));
                var gap = V.Dot(a - b, n);
                var into = Reach(0, aHalf) + Reach(3, bHalf) + 0.02f - Math.Abs(gap);
                if (into <= 0) return false;
                if (into < least) (least, way) = (into, gap < 0 ? -n : n);
            }
            return true;
        }

        /// A corner that is in a car comes out of it, over the top or at the side, and goes along with it. (What lies flat it drives over.)
        static bool OnCar(Part p, Wreck w, V arm, V at)
        {
            if (w.half == 0) w.half = (w.car.engine == true ? FireCrewRules.ENGINE_HALF : w.car.ambulance == true ? VehicleRules.AMBULANCE_HALF : VehicleRules.CAR_HALF).z;
            if (w.wide == 0) w.wide = (w.car.engine == true ? FireCrewRules.ENGINE_HALF : w.car.ambulance == true ? VehicleRules.AMBULANCE_HALF : VehicleRules.CAR_HALF).x;
            var to = at - w.at;
            if (to.LengthSquared() > 20) return false;
            var l = Turned(to, Q.Conjugate(w.turn));
            bool engine = w.car.engine == true, van = w.car.ambulance == true;
            var top = engine ? (l.Z > 1.4f ? 2.42f : 1.95f) : van ? (l.Z > 2 ? 1.3f : l.Z > 1.3f ? 2.2f : 2.5f) : l.Z > 0.95f || l.Z < (w.car.suv == true ? -2.3f : -1.6f) ? 0.95f : 1.8f;
            float x = (float)w.wide - 0.05f - Math.Abs(l.X), z = (float)w.half - 0.1f - Math.Abs(l.Z), y = top - l.Y;
            if (x <= 0 || z <= 0 || y <= 0 || l.Y < 0.28f) return false;
            V n;
            float deep;
            if (y < 0.5f || y < x && y < z) (n, deep) = (Turned(V.UnitY, w.turn), y);
            else if (x < z) (n, deep) = (Turned(new V(Math.Sign(l.X), 0, 0), w.turn), x);
            else (n, deep) = (Turned(new V(0, 0, Math.Sign(l.Z)), w.turn), z);
            Push(p, arm, n, Math.Min(deep, 0.25f), w.v, 0.35f);
            return true;
        }

        static void Push(Part p, V arm, V n, float deep, V with, float rubs)
        {
            p.at += n * deep * 0.4f;
            var size = p.half.LengthSquared() / 3 + 0.01f;
            float Gives(V way) => 1 / (1 + V.Cross(arm, way).LengthSquared() / size);
            void Kick(V j)
            {
                p.v += j;
                p.w += V.Cross(arm, j) / size;
            }
            var v = p.v + V.Cross(p.w, arm) - with;
            var into = V.Dot(v, n);
            if (into >= 0) return;
            var hard = -into * (into < -1 ? 1.28f : 1) * Gives(n);
            Kick(n * hard);
            v = p.v + V.Cross(p.w, arm) - with;
            var slip = v - n * V.Dot(v, n);
            var fast = slip.Length();
            if (fast < 1e-3f) return;
            slip /= fast;
            Kick(slip * -Math.Min(rubs * hard, fast * Gives(slip)));
        }

        /// Walls, poles and what else stands about: by its middle, as wide as half of it is.
        void Walls(Part p)
        {
            var level = world()?.level;
            if (level == null || p.v.X * p.v.X + p.v.Z * p.v.Z < 0.04f) return;
            var r = Math.Min(p.half.X, p.half.Z) * 0.8f;
            foreach (var c in SharedInterior.LevelGeometry(level).colliders)
            {
                float x = (float)(c.half.x + r) - Math.Abs(p.at.X - (float)c.center.x), z = (float)(c.half.z + r) - Math.Abs(p.at.Z - (float)c.center.z);
                if (x <= 0 || z <= 0 || p.at.Y > c.center.y + c.half.y) continue;
                if (x < z)
                {
                    var s = Math.Sign(p.at.X - (float)c.center.x);
                    p.at.X += s * x;
                    if (p.v.X * s < 0) p.v.X *= -0.35f;
                }
                else
                {
                    var s = Math.Sign(p.at.Z - (float)c.center.z);
                    p.at.Z += s * z;
                    if (p.v.Z * s < 0) p.v.Z *= -0.35f;
                }
                p.w *= 0.8f;
            }
        }

        // ---- Taking it off the car ----

        /// Hoods and trunk lids: from, to (x, z), and how high up they may be.
        static (double x, double back, double front, double low, double high)? Sheet(FrameCars c, int kind) =>
            kind == TRUNK ? (0.72, -2.24, -1.7, 0.45, 1.12)
            : c.ambulance == true ? (0.8, 2.14, 2.8, 0.7, 1.6)
            : c.suv == true ? (0.7, 1.45, 2.3, 0.6, 1.4) : (0.68, 1.12, 2.08, 0.5, 1.25);

        static readonly Material under = Std(0x24262a), block = Std(0x6b6f75), black = Std(0x15171a), red = Std(0xb3261e), yellow = Std(0xd9a514);

        bool Make(Wreck w, Part p)
        {
            if (p.thing != null) return true;
            var thing = new Group { name = "loose panel" };
            var made = p.kind < BAR ? Panel(w, p, thing) : Roof(w, p, thing);
            if (!made)
            {
                // (This kind of car has none there.)
                p.state = 3;
                p.thing = null;
                return false;
            }
            root.Add(p.thing = thing);
            return true;
        }

        const int ACROSS = 8, ALONG = 8;

        /// The surface as it is drawn, bent and all, is lifted off as a sheet of its own; where it was there is a dark hole with an engine in it.
        bool Panel(Wreck w, Part p, Group thing)
        {
            var (wide, back, front, low, high) = Sheet(w.car, p.kind).Value;
            var tris = new List<(Vector3 a, Vector3 b, Vector3 c)>();
            Material paint = null;
            foreach (var o in w.view.group.children)
            {
                if (!(o is Mesh m) || !m.visible) continue;
                var part = CarPieces.Stuff(m);
                var glass = part.StartsWith("glass", StringComparison.Ordinal);
                if (!glass && part != "paint" && part != "body" && part != "white") continue;
                if (!glass) paint ??= m.material;
                m.UpdateMatrix();
                var pos = m.geometry.GetAttribute("position");
                var index = m.geometry.index;
                var many = index?.count ?? pos.count;
                for (var i = 0; i + 2 < many; i += 3)
                {
                    Vector3 At(int k) => new Vector3().FromBufferAttribute(pos, index != null ? (int)index.GetX(i + k) : i + k).ApplyMatrix4(m.matrix);
                    Vector3 a = At(0), b = At(1), c = At(2);
                    if (Math.Max(a.z, Math.Max(b.z, c.z)) < back || Math.Min(a.z, Math.Min(b.z, c.z)) > front) continue;
                    if (Math.Max(a.x, Math.Max(b.x, c.x)) < -wide || Math.Min(a.x, Math.Min(b.x, c.x)) > wide) continue;
                    var top = Math.Max(a.y, Math.Max(b.y, c.y));
                    if (top < low) continue;
                    // (Glass or a tailgate over there: a hatchback or a pickup, and no lid.)
                    if (p.kind == TRUNK && top > high + 0.12 && Math.Abs(a.x + b.x + c.x) / 3 < 0.6 && (a.z + b.z + c.z) / 3 > back - 0.15) return false;
                    if (glass || top > high + 0.3) continue;
                    tris.Add((a, b, c));
                }
            }
            if (tris.Count == 0 || paint == null) return false;
            var y = new double[ACROSS + 1, ALONG + 1];
            double X(int i) => -wide + 2 * wide * i / ACROSS;
            double Z(int k) => back + (front - back) * k / ALONG;
            var known = 0;
            var sum = 0.0;
            for (var i = 0; i <= ACROSS; i++)
                for (var k = 0; k <= ALONG; k++)
                {
                    var best = double.NaN;
                    foreach (var (a, b, c) in tris)
                    {
                        var whole = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z);
                        if (Math.Abs(whole) < 1e-7) continue;
                        double x = X(i), z = Z(k);
                        var u = ((x - a.x) * (c.z - a.z) - (c.x - a.x) * (z - a.z)) / whole;
                        var v = ((b.x - a.x) * (z - a.z) - (x - a.x) * (b.z - a.z)) / whole;
                        if (u < -0.001 || v < -0.001 || u + v > 1.001) continue;
                        var h = a.y + (b.y - a.y) * u + (c.y - a.y) * v;
                        if (h >= low && h <= high + 0.3 && !(h <= best)) best = h;
                    }
                    y[i, k] = best;
                    if (double.IsNaN(best)) continue;
                    known++;
                    sum += best;
                }
            if (known < (ACROSS + 1) * (ALONG + 1) / 4) return false;
            // Where the nose has been pushed in there is nothing under it any more: it ends there.
            var last = ALONG;
            var first = 0;
            bool Row(int k)
            {
                var n = 0;
                for (var i = 0; i <= ACROSS; i++) if (!double.IsNaN(y[i, k])) n++;
                return n > ACROSS / 2;
            }
            while (last > 2 && !Row(last)) last--;
            while (first < last - 2 && !Row(first)) first++;
            for (var k = first; k <= last; k++)
                for (var i = 0; i <= ACROSS; i++)
                {
                    if (!double.IsNaN(y[i, k])) continue;
                    for (var d = 1; d <= ACROSS && double.IsNaN(y[i, k]); d++)
                        y[i, k] = i - d >= 0 && !double.IsNaN(y[i - d, k]) ? y[i - d, k] : i + d <= ACROSS ? y[i + d, k] : double.NaN;
                    if (double.IsNaN(y[i, k])) y[i, k] = sum / known;
                }
            sum = 0;
            for (var k = first; k <= last; k++) for (var i = 0; i <= ACROSS; i++) sum += y[i, k];
            var mean = sum / ((last - first + 1) * (ACROSS + 1));
            double z0 = Z(first), z1 = Z(last);
            // Buckled, but not so much that it stands on what hangs down: lying flat is lying flat.
            double low1 = double.PositiveInfinity, high1 = double.NegativeInfinity;
            for (var k = first; k <= last; k++) for (var i = 0; i <= ACROSS; i++) (low1, high1) = (Math.Min(low1, y[i, k]), Math.Max(high1, y[i, k]));
            var less = Math.Min(1, 0.26 / Math.Max(1e-3, high1 - low1));
            p.mid = new V(0, (float)mean, (float)((z0 + z1) / 2));
            p.half = new V((float)wide, (float)Math.Max(0.05, Math.Min(mean - low1, high1 - mean) * less * 0.8), (float)((z1 - z0) / 2));
            p.hinge = (p.kind == HOOD ? -1 : 1) * (z1 - z0) / 2;
            // The sheet: its shape from the car, and a crease across it that stands out of it.
            double Crease(int k) => 0.07 * Math.Max(0, 1 - Math.Abs(k - (first + last) / 2.0) / 2);
            var grid = new Vector3[ACROSS + 1, last - first + 1];
            var hole = new Vector3[ACROSS + 1, last - first + 1];
            for (var i = 0; i <= ACROSS; i++)
                for (var k = first; k <= last; k++)
                {
                    grid[i, k - first] = new Vector3(X(i), (y[i, k] - mean) * less + 0.012 + Crease(k), Z(k) - p.mid.Z);
                    hole[i, k - first] = new Vector3(X(i) * 0.94, y[i, k] + 0.012, z0 + (Z(k) - z0) * 0.96 + (z1 - z0) * 0.02);
                }
            Add(thing, Cloth(grid, 0, false), paint);
            Add(thing, Cloth(grid, -0.022, true), under);
            if (w.view.lid != null && p.kind == TRUNK)
            {
                w.view.lid.visible = false;
                return true;
            }
            var bay = new Group { name = "open bay" };
            bay.userData["noDent"] = true;
            Add(bay, Cloth(hole, 0, false), black);
            double High(double x, double z)
            {
                var i = Math.Max(0, Math.Min(ACROSS, (int)Math.Round((x + wide) / (2 * wide) * ACROSS)));
                var k = Math.Max(first, Math.Min(last, (int)Math.Round((z - back) / (front - back) * ALONG)));
                return y[i, k];
            }
            void Box(double wx, double wy, double wz, double x, double at, Material m)
            {
                var z = z0 + (z1 - z0) * at;
                var g = new BoxGeometry(wx, wy, Math.Min(wz, (z1 - z0) * 0.5));
                g.Translate(x, High(x, z) + wy / 2 - 0.02, z);
                Add(bay, g, m);
            }
            if (p.kind == HOOD)
            {
                Box(0.5, 0.09, 0.44, 0, 0.45, block);
                Box(0.34, 0.05, 0.3, 0, 0.45, under);
                var lid = new CylinderGeometry(0.12, 0.12, 0.07, 12);
                lid.Translate(0, High(0, z0 + (z1 - z0) * 0.45) + 0.08, z0 + (z1 - z0) * 0.45);
                Add(bay, lid, red);
                Box(0.24, 0.09, 0.17, 0.43, 0.35, under);
                Box(0.03, 0.03, 0.03, 0.37, 0.35, red);
                Box(0.17, 0.08, 0.2, -0.45, 0.4, yellow);
                Box(0.9, 0.05, 0.05, 0, 0.85, block);
            }
            else
            {
                Box(0.4, 0.1, 0.24, 0.35, 0.5, red);
                Box(0.3, 0.07, 0.3, -0.35, 0.45, block);
            }
            w.view.group.Add(bay);
            return true;
        }

        static void Add(Group to, BufferGeometry g, Material m)
        {
            var o = new Mesh(g, m) { castShadow = true, receiveShadow = true };
            o.userData["noDent"] = true;
            o.userData["ownShape"] = true;
            to.Add(o);
        }

        /// A sheet over a grid of points, seen from above, or from below.
        static BufferGeometry Cloth(Vector3[,] at, double up, bool below)
        {
            int nx = at.GetLength(0), nz = at.GetLength(1);
            var pos = new List<double>();
            void Put(Vector3 v) { pos.Add(v.x); pos.Add(v.y + up); pos.Add(v.z); }
            for (var i = 0; i + 1 < nx; i++)
                for (var k = 0; k + 1 < nz; k++)
                {
                    Vector3 a = at[i, k], b = at[i, k + 1], c = at[i + 1, k + 1], d = at[i + 1, k];
                    foreach (var v in below ? new[] { a, c, b, a, d, c } : new[] { a, b, c, a, c, d }) Put(v);
                }
            var g = new BufferGeometry();
            g.SetAttribute("position", new Float32BufferAttribute(pos, 3));
            g.ComputeVertexNormals();
            return g;
        }

        /// What stands on the roof is cut out of the car by where it is.
        bool Roof(Wreck w, Part p, Group thing)
        {
            Func<double, double, double, bool> mine;
            if (p.kind == LADDER) (mine, p.mid) = ((x, y, z) => y > 2.29 && x < -0.45 && z < 0.5 && z > -3.4, new V(-0.76f, 2.38f, -1.45f));
            else if (w.car.engine == true) (mine, p.mid) = ((x, y, z) => y > 2.43 && z > 2.57 && z < 2.94, new V(0, 2.55f, 2.75f));
            else
            {
                // (The SUV's roof is a little higher, and bends with a hit.)
                var top = w.car.suv == true ? 1.82 : 1.78;
                (mine, p.mid) = ((x, y, z) => y > top - 0.03 && z > -0.42 && z < 0.02 && Math.Abs(x) < 0.72, new V(0, (float)top + 0.08f, -0.2f));
            }
            double lx = 9, ly = 9, lz = 9, hx = -9, hy = -9, hz = -9;
            foreach (var o in w.view.group.children.ToArray())
            {
                if (!(o is Mesh m) || !m.visible || m.userData.ContainsKey("noDent")) continue;
                var part = CarPieces.Stuff(m);
                // (The roof itself, and what is round it, stays.)
                if (part == "paint" || part == "lining" || part.StartsWith("glass", StringComparison.Ordinal)) continue;
                m.UpdateMatrix();
                var own = m.geometry.Clone().ApplyMatrix4(m.matrix);
                var goes = CarPieces.Cut(own, mine);
                if (goes == null) { own.Dispose(); continue; }
                var pos = goes.GetAttribute("position");
                for (var i = 0; i < pos.count; i++)
                {
                    (lx, hx) = (Math.Min(lx, pos.GetX(i)), Math.Max(hx, pos.GetX(i)));
                    (ly, hy) = (Math.Min(ly, pos.GetY(i)), Math.Max(hy, pos.GetY(i)));
                    (lz, hz) = (Math.Min(lz, pos.GetZ(i)), Math.Max(hz, pos.GetZ(i)));
                }
                goes.Translate(-p.mid.X, -p.mid.Y, -p.mid.Z);
                var piece = new Mesh(goes, m.material) { materials = m.materials, castShadow = true, receiveShadow = true };
                thing.Add(piece);
                var stays = CarPieces.Cut(own, (x, y, z) => !mine(x, y, z));
                own.Dispose();
                if (stays == null) { m.visible = false; continue; }
                if (m.userData.ContainsKey("ownShape")) m.geometry.Dispose();
                m.geometry = stays;
                m.userData["ownShape"] = true;
                m.position.Set(0, 0, 0);
                m.rotation.Set(0, 0, 0);
            }
            if (thing.children.Count == 0) return false;
            p.half = new V((float)(hx - lx) / 2, (float)(hy - ly) / 2, (float)(hz - lz) / 2);
            return true;
        }

        /// Is the trunk of this car open to the sky?
        public bool Open(Group car) => wrecks.TryGetValue(car, out var w) && w.parts[TRUNK]?.thing != null;

        /// For checks: how many pieces are loose on their car, and how many are off it.
        public (int loose, int off) Count()
        {
            var (loose, off) = (0, 0);
            foreach (var w in wrecks.Values) foreach (var p in w.parts) if (p != null) (loose, off) = (loose + (p.state == 1 ? 1 : 0), off + (p.state == 2 ? 1 : 0));
            return (loose, off);
        }

        /// For checks: the pieces off their car that do not lie still yet, and how they stand.
        public IEnumerable<string> Restless()
        {
            foreach (var w in wrecks.Values) foreach (var p in w.parts)
                    if (p != null && p.state == 2 && !p.still)
                        yield return $"{(p.kind == HOOD ? "hood" : p.kind == TRUNK ? "trunk lid" : p.kind == BAR ? "light bar" : "part")} at {p.at.X:0.00} {p.at.Y:0.00} {p.at.Z:0.00}, up {Turned(V.UnitY, p.turn).Y:0.00}, turns {p.w.Length():0.0}, moves {p.v.Length():0.0}";
        }

        /// The car is gone, or is built anew: its pieces go with it.
        public void Forget(Group car)
        {
            if (!wrecks.TryGetValue(car, out var w)) return;
            wrecks.Remove(car);
            foreach (var p in w.parts)
            {
                if (p?.thing == null) continue;
                root.Remove(p.thing);
                p.thing.Traverse(o => (o as Mesh)?.geometry?.Dispose());
            }
        }
    }
}
