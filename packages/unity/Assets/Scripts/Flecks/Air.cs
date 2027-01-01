using System;
using System.Collections.Generic;
using System.Diagnostics;
using PaidLeave.Sim;
using PaidLeave.Three;
using PaidLeave.Town;
using PaidLeave.Views;
using F3 = System.Numerics.Vector3;

namespace PaidLeave
{
    using Vector3 = PaidLeave.Three.Vector3;
    using Mesh = PaidLeave.Three.Mesh;
    using Color = PaidLeave.Three.Color;
    using V3 = PaidLeave.Replay.V3;

    /// Smoke, steam, water, fire, rain, spray and muzzle flames for the views in C# (Core/Views.cs), moved by Billows.cs and Flecks.cs
    /// and drawn by FlecksUnity.cs: what bridge/billows.ts is for the browser's views. Each thing hangs in the scene as an empty mesh;
    /// when the scene is gone through for a picture and it is in it, it says so to whoever draws.
    public sealed class Air : IAirFx, IWreckGround, IMuzzleFlame, IRainElsewhere, IMistElsewhere
    {
        const int Hazes = 160;
        readonly Billows billows;
        readonly Flecks flecks;
        /// Tells `flecks` what stands fast here, if that is another place than before (`FleckChips.Place`).
        readonly Action place;
        readonly Func<WaterGrid, double, Color, IWaterSheet> water;
        readonly Stopwatch clock = Stopwatch.StartNew();
        /// The water the last fire of this picture stood in: said once for all the fires it goes through.
        List<Cut> through;

        /// `water`: draws the sheet of water on the ground; null: the plain one.
        public Air(Billows billows, Flecks flecks, Action place, Func<WaterGrid, double, Color, IWaterSheet> water = null)
        {
            (this.billows, this.flecks, this.place, this.water) = (billows, flecks, place, water);
            Mesh = Stand("muzzle", _ => { if (flames > 0) billows.SeenMuzzles(); });
        }

        /// Before the scene is gone through for a new picture.
        public void Begin() => through = null;

        /// Nothing to draw, but it knows when it would have been.
        static Mesh Stand(string name, Action<Mesh> seen)
        {
            var mesh = new Mesh { name = name, frustumCulled = false };
            mesh.onBeforeRender = () => seen(mesh);
            return mesh;
        }
        static F3 F(Vector3 v) => new F3((float)v.x, (float)v.y, (float)v.z);
        static F3 F(V3 v) => new F3((float)v.x, (float)v.y, (float)v.z);

        static float[] Numbers(List<Cut> cuts, ref float[] to, out int n)
        {
            n = (cuts?.Count ?? 0) * 7;
            if (to.Length < n) to = new float[n * 2];
            for (var i = 0; i < n; i += 7)
            {
                var c = cuts[i / 7];
                (to[i], to[i + 1], to[i + 2], to[i + 3], to[i + 4], to[i + 5], to[i + 6]) = ((float)c.ax, (float)c.ay, (float)c.az, (float)c.bx, (float)c.by, (float)c.bz, (float)c.r);
            }
            return to;
        }
        float[] wet = new float[70];
        void Through(List<Cut> cuts)
        {
            through = cuts;
            Numbers(cuts, ref wet, out var n);
            billows.Through(wet.AsSpan(0, n));
        }

        /// What came in since the last step.
        sealed class Inbox
        {
            public readonly float[] all;
            readonly int wide, max;
            public int many;
            public Inbox(int max, int wide) => (this.max, this.wide, all) = (max, wide, new float[max * wide]);
            /// Room for one more.
            public Span<float> Next() => all.AsSpan(many++ * wide, wide);
            public ReadOnlySpan<float> Take() { var n = many; many = 0; return all.AsSpan(0, n * wide); }
        }

        // ---- Smoke ----

        public IPuffs Puffs(int max) => new Smoke(this, max);
        sealed class Smoke : IPuffs
        {
            readonly Air air;
            readonly int max, pool;
            readonly Inbox box;
            readonly Color c = new Color();
            float[] cut = new float[70];
            int n;
            public Object3D Mesh { get; }
            public Smoke(Air air, int max)
            {
                (this.air, this.max, pool, box) = (air, max, air.billows.Smoke(max), new Inbox(max, Billows.PuffNumbers));
                Mesh = Stand("smokePuffs", _ => { if (n > 0) air.billows.Seen(pool); });
            }
            public void Add(double x, double y, double z, double up, double vx, double vz, double r, double grow, double life, double color)
            {
                if (n + box.many >= max) return;
                c.Set(color);
                var f = box.Next();
                (f[0], f[1], f[2], f[3], f[4], f[5]) = ((float)x, (float)y, (float)z, (float)vx, (float)up, (float)vz);
                (f[6], f[7], f[8], f[9], f[10], f[11]) = ((float)r, (float)grow, (float)life, (float)c.r, (float)c.g, (float)c.b);
            }
            public void Update(double dt, Vector3 eye, List<Cut> cuts)
            {
                if (n == 0 && box.many == 0) return;
                air.place();
                Numbers(cuts, ref cut, out var w);
                n = air.billows.StepSmoke(pool, (float)dt, box.Take(), cut.AsSpan(0, w));
            }
            public void Clear() { n = box.many = 0; air.billows.Clear(pool); }
            public int Count() => n + box.many;
        }

        // ---- Water in the air ----

        public IDrops Drops(int max, Action<double, double, double, double> landed) => new Thrown(this, max, landed);
        sealed class Thrown : IDrops
        {
            readonly Air air;
            readonly int max, pool;
            readonly Inbox box;
            readonly Action<double, double, double, double> landed;
            readonly List<float> down = new List<float>();
            int n, salt = 1;
            public Object3D Mesh { get; }
            public Thrown(Air air, int max, Action<double, double, double, double> landed)
            {
                (this.air, this.max, this.landed, pool, box) = (air, max, landed, air.billows.Water(max), new Inbox(max, Billows.DropNumbers));
                Mesh = Stand("waterDrops", _ => { if (n > 0) air.billows.Seen(pool); });
            }
            void Put(double x, double y, double z, double vx, double vy, double vz, double r, double until, double spray)
            {
                if (n + box.many >= max) return;
                var f = box.Next();
                (f[0], f[1], f[2], f[3], f[4], f[5]) = ((float)x, (float)y, (float)z, (float)vx, (float)vy, (float)vz);
                (f[6], f[7], f[8]) = ((float)r, (float)until, (float)spray);
            }
            double Rnd() => (salt = (int)(salt * 16807L % 2147483647)) / 2147483647.0;
            public void Throw(double x, double y, double z, double vx, double vy, double vz, double r, double until) => Put(x, y, z, vx, vy, vz, r, until, 0);
            public void Burst(double x, double y, double z, int many, double speed, double r)
            {
                for (var i = 0; i < many; i++)
                {
                    var w = Rnd() * Math.PI * 2;
                    var away = speed * (0.25 + 0.75 * Rnd());
                    var up = speed * (0.5 + Rnd());
                    Put(x, Math.Max(0.03, y), z, Math.Cos(w) * away, up, Math.Sin(w) * away, r * (0.5 + Rnd()), 1.2, 1);
                }
            }
            public void Update(double dt, Vector3 eye)
            {
                if (n == 0 && box.many == 0) return;
                air.place();
                down.Clear();
                n = air.billows.StepWater(pool, (float)dt, box.Take(), down);
                // Each may throw up new ones: those go with the next picture.
                for (var i = 0; i + 3 < down.Count; i += 4) landed?.Invoke(down[i], down[i + 1], down[i + 2], down[i + 3]);
            }
            public void Clear() { n = box.many = 0; air.billows.Clear(pool); }
            public int Count() => n + box.many;
        }

        public IWaterSheet Water(WaterGrid grid, double lift, Color color) => water?.Invoke(grid, lift, color);

        // ---- Smoke and fire worked out from the time alone ----

        /// One for each that has its own (a wreck, a wall that was driven through).
        public IHaze Haze() => new Clouds(this);
        sealed class Clouds : IHaze
        {
            readonly float[] all = new float[Billows.HazeNumbers * Hazes];
            readonly Color c = new Color();
            int n;
            public Object3D Mesh { get; }
            public Clouds(Air air) => Mesh = Stand("haze", _ =>
            {
                if (n == 0) return;
                air.place();
                for (var i = 0; i < n; i += Billows.HazeNumbers) air.billows.Lie(all.AsSpan(i, Billows.HazeNumbers));
            });
            public void Start() => n = 0;
            public void Put(Vector3 from, Vector3 at, double r, int color, bool hot, double turn, double age)
            {
                if (r < 0.002 || n + Billows.HazeNumbers > all.Length) return;
                c.SetHex(color);
                var f = all.AsSpan(n, Billows.HazeNumbers);
                n += Billows.HazeNumbers;
                (f[0], f[1], f[2], f[3], f[4], f[5], f[6]) = ((float)from.x, (float)from.y, (float)from.z, (float)at.x, (float)at.y, (float)at.z, (float)r);
                (f[7], f[8], f[9], f[10], f[11], f[12]) = ((float)c.r, (float)c.g, (float)c.b, hot ? 1 : 0, (float)turn, (float)age);
            }
        }

        // ---- Fire ----

        sealed class Said
        {
            public readonly float[] all;
            public int n;
            public double t;
            public Said(int most) => all = new float[most];
            public bool Full(int more) => n + more > all.Length;
        }
        public IRunningFire Running() => new Trail(this);
        sealed class Trail : IRunningFire
        {
            readonly Said s = new Said(220 * 4);
            List<Cut> cuts;
            public Object3D Mesh { get; }
            public Trail(Air air) => Mesh = Stand("fireTrail", _ =>
            {
                if (s.n == 0) return;
                air.Through(cuts);
                air.billows.Trail((float)s.t, s.all.AsSpan(0, s.n));
            });
            public void Start(double t, List<Cut> cuts) => (s.n, s.t, this.cuts) = (0, t, cuts);
            public void Bit(double x, double y, double z, double high)
            {
                if (s.Full(4)) return;
                (s.all[s.n], s.all[s.n + 1], s.all[s.n + 2], s.all[s.n + 3]) = ((float)x, (float)y, (float)z, (float)high);
                s.n += 4;
            }
        }
        public ILicks Licks() => new Little(this);
        sealed class Little : ILicks
        {
            static readonly List<Cut> dry = new List<Cut>();
            readonly Said s = new Said(32 * 6);
            public Object3D Mesh { get; }
            public Little(Air air) => Mesh = Stand("licks", _ =>
            {
                if (s.n == 0) return;
                air.Through(dry);
                air.billows.Licks((float)s.t, s.all.AsSpan(0, s.n));
            });
            public void Start(double t) => (s.n, s.t) = (0, t);
            public void Lick(double x, double y, double z, double big, double i, double tall)
            {
                if (s.Full(6)) return;
                var f = s.all.AsSpan(s.n, 6);
                s.n += 6;
                (f[0], f[1], f[2], f[3], f[4], f[5]) = ((float)x, (float)y, (float)z, (float)big, (float)i, (float)tall);
            }
        }

        /// The same few fires again and again: everybody who burns burns alike.
        readonly Dictionary<string, int> known = new Dictionary<string, int>();
        /// Rolling flames on these seats (`Town.Loose.fire`).
        public FlameBody Fire(string name, List<Seat> seats)
        {
            var flat = new float[seats.Count * 4];
            for (var i = 0; i < seats.Count; i++)
                (flat[i * 4], flat[i * 4 + 1], flat[i * 4 + 2], flat[i * 4 + 3]) = ((float)seats[i].x, (float)seats[i].y, (float)seats[i].z, (float)seats[i].h);
            var key = string.Join(",", flat);
            if (!known.TryGetValue(key, out var id)) known[key] = id = billows.Seats(flat);
            var (t, size, cuts) = (0.0, 0.0, new List<Cut>());
            var to = new float[16];
            return new FlameBody
            {
                mesh = Stand($"{name}:lumps", o =>
                {
                    if (size <= 0.01) return;
                    if (through != cuts) Through(cuts);
                    for (var i = 0; i < 16; i++) to[i] = (float)o.matrixWorld.elements[i];
                    billows.Burn(id, (float)t, (float)size, to);
                }),
                draw = (now, big, water, _) => (t, size, cuts) = (now, big, water),
            };
        }

        // ---- Out of a gun ----

        int flames;
        public Object3D Mesh { get; }
        public void Shot(Vector3 at, double dx, double dy, double dz, string gun, double t)
        {
            place();
            flames = 1;
            billows.Shot(F(at), new F3((float)dx, (float)dy, (float)dz), gun == "rifle" ? 1 : gun == "shotgun" ? 2 : 0, (float)(t * 7.31 % 6.28));
        }
        public void Update(double dt) { if (flames > 0) flames = billows.StepShots((float)dt); }

        // ---- Rain and spray ----

        public Object3D Rain() => Stand("rain", _ =>
        {
            place();
            flecks.Rain((float)(clock.Elapsed.TotalSeconds % 3600));
        });

        double left;
        readonly Color tint = new Color();
        void IMistElsewhere.Burst(uint seed, V3 nozzle, V3 eye, V3 dir, double range, double cone, int color, double thick, bool powder)
        {
            place();
            tint.SetHex(color);
            left = 4;
            flecks.Spray(seed, F(nozzle), F(eye), F(dir), (float)range, (float)cone, new F3((float)tint.r, (float)tint.g, (float)tint.b), (float)thick, powder);
        }
        void IMistElsewhere.Update(double dt)
        {
            if (left <= 0) return;
            left -= dt;
            flecks.StepSpray((float)dt);
        }
        void IMistElsewhere.Clear() { left = 0; flecks.ClearSpray(); }

        // ---- What is thrown off a wreck ----

        public double Free(Vector3 a, Vector3 b)
        {
            place();
            return flecks.StoppedFar(F(a), F(b), out var at, out _) ? F3.Distance(F(a), at) / Math.Max(1e-4f, F3.Distance(F(a), F(b))) : 1;
        }
        public ILandings Flights(double x, double z, float[] thrown)
        {
            place();
            var all = new float[thrown.Length / Flecks.ThrownNumbers * Flight.Wide];
            flecks.Flights(thrown, People.FleckChips.Heights(x, z, 41), all);
            return new Flight { all = all };
        }
        sealed class Flight : ILandings
        {
            public const int Wide = 1 + Flecks.FlightTicks * 3;
            public float[] all;
            public double Down(int i) => all[i * Wide];
            public double Place(int i, double age, Vector3 to)
            {
                var o = i * Wide + 1;
                var k = Math.Min(Flecks.FlightTicks - 1, Math.Max(0, age * 30));
                int a = o + (int)k * 3, b = o + Math.Min(Flecks.FlightTicks - 1, (int)k + 1) * 3;
                var f = k % 1;
                to.Set(all[a] + (all[b] - (double)all[a]) * f, all[a + 1] + (all[b + 1] - (double)all[a + 1]) * f, all[a + 2] + (all[b + 2] - (double)all[a + 2]) * f);
                return Math.Min(age, all[i * Wide]);
            }
        }
    }
}
