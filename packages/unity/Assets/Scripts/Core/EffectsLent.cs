// Was packages/unity/bridge/billows.ts and `elsewhereDrawn` in render/water/waterSurface.ts.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using PaidLeave.CarPaint;
using PaidLeave.People;
using PaidLeave.Sim;
using PaidLeave.Three;
using PaidLeave.Town;
using PaidLeave.Views;

namespace PaidLeave.Core
{
    using Color = PaidLeave.Three.Color;
    using Cut = PaidLeave.Town.Cut;
    using F3 = System.Numerics.Vector3;
    using Level = PaidLeave.Sim.Level;
    using Mesh = PaidLeave.Three.Mesh;
    using TownLoose = PaidLeave.Town.Loose;
    using V3 = PaidLeave.Replay.V3;
    using Vector3 = PaidLeave.Three.Vector3;

    /// Smoke, fire, water in the air and on the ground, rain and the flame out of a gun, for the views in C#: what they say goes straight to
    /// Flecks.cs, Billows.cs and WaterSurface.cs. Nothing of it is drawn by the scene. What hangs there has no shape; when the scene comes
    /// past it, it is really in the picture, and only then it is told to who draws. One of these for one `Views`. Knows nothing about Unity.
    public sealed class EffectsLent
    {
        /// A sheet of water, for who draws it (WaterUnity.cs).
        public sealed class Sheet
        {
            public WaterGrid grid;
            public WaterSurface surface;
            /// Red, green and blue, in light and not as on the screen.
            public float[] color;
            /// The surface is not what was drawn last; it is in this picture.
            public bool fresh, seen;
            /// Where it lies: sixteen numbers, a column at a time.
            public double[] at;
        }

        /// Goes into `new Views(...)`.
        public ViewsLent Lent { get; }
        /// Pepper spray and powder, for `new SprayMist(...)`.
        public IMistElsewhere Mist { get; }
        /// What flies off when something is hit. `new Gore(...)` takes it as it is, and is the one that moves it on.
        public readonly Flecks Flecks;
        /// What stands fast in the level on show, with its ceilings: `new Gore(...)` takes `() => effects.Solids`.
        public IReadOnlyList<Box> Solids { get; private set; } = Array.Empty<Box>();
        /// Every sheet of water there is.
        public readonly List<Sheet> Sheets = new List<Sheet>();

        readonly Billows billows;
        readonly FleckChips chips;
        /// The water of the last fire, and room for the numbers of some: seven for each.
        List<Cut> through;
        float[] wet = new float[7 * 32];

        /// The two that FlecksUnity.cs draws; `billows` has to stand in the same place (`new Billows(flecks)`).
        public EffectsLent(Flecks flecks, Billows billows)
        {
            (Flecks, this.billows) = (flecks, billows);
            chips = new FleckChips(flecks, () => Solids);
            Mist = new Sprayed(this);
            Lent = new ViewsLent { level = SetLevel, haze = new Hazes(this), wrecks = new Wrecks(this), flame = new Muzzle(this), rain = new Raining(this), air = new Air(this), chips = chips };
        }

        /// Burning people and ground fires (Town/Flamess.cs) and what falls off a car (CarBits) come here too. Once, before the first level is built.
        public void Install()
        {
            TownLoose.fire = Fire;
            CarBits.Throw = Bits;
        }

        /// The level on show is another: before anything moves in it.
        public void SetLevel(Level level) => Solids = Ceilings.SolidsOf(level);

        /// The picture is drawn: whatever is seen from now on is for the next one. After who draws Flecks and Billows, every picture.
        public void Drawn() => (through, hazed) = (null, -1);

        // ---- What they share ----

        static readonly BufferGeometry none = new BufferGeometry();
        static readonly Material unseen = new MeshBasicMaterial { visible = false };
        /// Nothing to draw, but it knows when it would have been.
        static Mesh Stand(string name, Action seen) => new Mesh(none, unseen) { name = name, frustumCulled = false, onBeforeRender = seen };

        static F3 F(Vector3 v) => new F3((float)v.x, (float)v.y, (float)v.z);
        static F3 F(V3 v) => new F3((float)v.x, (float)v.y, (float)v.z);
        static void Write(Span<float> to, int at, F3 v) => (to[at], to[at + 1], to[at + 2]) = (v.X, v.Y, v.Z);
        readonly Color c = new Color();
        F3 Light(double hex) { c.SetHex(hex); return new F3((float)c.r, (float)c.g, (float)c.b); }

        /// Tells them what stands fast here, if they do not know yet.
        void Place() => chips.Place();

        /// The water, as numbers.
        ReadOnlySpan<float> Water(List<Cut> cuts)
        {
            if (cuts == null || cuts.Count == 0) return default;
            if (wet.Length < cuts.Count * 7) Array.Resize(ref wet, cuts.Count * 14);
            var n = 0;
            foreach (var k in cuts)
            {
                (wet[n], wet[n + 1], wet[n + 2]) = ((float)k.ax, (float)k.ay, (float)k.az);
                (wet[n + 3], wet[n + 4], wet[n + 5], wet[n + 6]) = ((float)k.bx, (float)k.by, (float)k.bz, (float)k.r);
                n += 7;
            }
            return wet.AsSpan(0, n);
        }
        /// What the next fire stands in: told once for all the fires the same water goes through.
        void Through(List<Cut> cuts)
        {
            if (cuts != null && cuts.Count == 0) cuts = null;
            if (through == cuts) return;
            through = cuts;
            billows.Through(Water(cuts));
        }

        // ---- Smoke, thrown water, running fire, embers and water on the ground ----

        sealed class Air : IAirFx
        {
            readonly EffectsLent of;
            public Air(EffectsLent of) => this.of = of;
            public IPuffs Puffs(int max) => new Smoke(of, max);
            public IDrops Drops(int max, Action<double, double, double, double> landed) => new Thrown(of, max, landed);
            public IRunningFire Running() => new Trail(of);
            public ILicks Licks() => new Embers(of);
            public IWaterSheet Water(WaterGrid grid, double lift, Color color) => new Lying(of, grid, lift, color);
        }

        /// What came in since the last step, so there is one call a picture and not one for each.
        sealed class Inbox
        {
            readonly float[] all;
            readonly int wide;
            public int many;
            public Inbox(int max, int wide) => (all, this.wide) = (new float[max * wide], wide);
            public Span<float> Next() => all.AsSpan(many++ * wide, wide);
            public ReadOnlySpan<float> All => all.AsSpan(0, many * wide);
        }

        sealed class Smoke : IPuffs
        {
            readonly EffectsLent of;
            readonly int pool, max;
            readonly Inbox box;
            int n;
            public Object3D Mesh { get; }
            public Smoke(EffectsLent of, int max)
            {
                (this.of, this.max, pool, box) = (of, max, of.billows.Smoke(max), new Inbox(max, Billows.PuffNumbers));
                Mesh = Stand("smokePuffs", () => { if (n > 0) of.billows.Seen(pool); });
            }
            public void Add(double x, double y, double z, double up = 0.6, double vx = 0, double vz = 0, double r = 0.25, double grow = 1.4, double life = 6, double color = 0xd8dadc)
            {
                if (Count() >= max) return;
                var f = box.Next();
                (f[0], f[1], f[2], f[3], f[4], f[5]) = ((float)x, (float)y, (float)z, (float)vx, (float)up, (float)vz);
                (f[6], f[7], f[8]) = ((float)r, (float)grow, (float)life);
                Write(f, 9, of.Light(color));
            }
            public void Update(double dt, Vector3 eye = null, List<Cut> cuts = null)
            {
                if (Count() == 0) return;
                of.Place();
                n = of.billows.StepSmoke(pool, (float)dt, box.All, of.Water(cuts));
                box.many = 0;
            }
            public void Clear()
            {
                n = box.many = 0;
                of.billows.Clear(pool);
            }
            public int Count() => n + box.many;
        }

        sealed class Thrown : IDrops
        {
            readonly EffectsLent of;
            readonly int pool, max;
            readonly Inbox box;
            readonly Action<double, double, double, double> landed;
            readonly List<float> down = new List<float>();
            int n, salt = 1;
            public Object3D Mesh { get; }
            public Thrown(EffectsLent of, int max, Action<double, double, double, double> landed)
            {
                (this.of, this.max, this.landed) = (of, max, landed);
                (pool, box) = (of.billows.Water(max), new Inbox(max, Billows.DropNumbers));
                Mesh = Stand("waterDrops", () => { if (n > 0) of.billows.Seen(pool); });
            }
            double Rnd() => (salt = (int)(salt * 16807L % 2147483647)) / 2147483647.0;
            void Put(double x, double y, double z, double vx, double vy, double vz, double r, double until, float spray)
            {
                if (Count() >= max) return;
                var f = box.Next();
                (f[0], f[1], f[2], f[3], f[4], f[5]) = ((float)x, (float)y, (float)z, (float)vx, (float)vy, (float)vz);
                (f[6], f[7], f[8]) = ((float)r, (float)until, spray);
            }
            public void Throw(double x, double y, double z, double vx, double vy, double vz, double r, double until = 9) => Put(x, y, z, vx, vy, vz, r, until, 0);
            public void Burst(double x, double y, double z, int count, double speed, double r = 0.03)
            {
                for (var i = 0; i < count; i++)
                {
                    var w = Rnd() * Math.PI * 2;
                    var far = speed * (0.25 + 0.75 * Rnd());
                    var up = speed * (0.5 + Rnd());
                    Put(x, Math.Max(0.03, y), z, Math.Cos(w) * far, up, Math.Sin(w) * far, r * (0.5 + Rnd()), 1.2, 1);
                }
            }
            public void Update(double dt, Vector3 eye = null)
            {
                if (Count() == 0) return;
                of.Place();
                down.Clear();
                n = of.billows.StepWater(pool, (float)dt, box.All, down);
                box.many = 0;
                // Each may throw up new ones: those go with the next picture.
                if (landed != null) for (var i = 0; i + 3 < down.Count; i += 4) landed(down[i], down[i + 1], down[i + 2], down[i + 3]);
            }
            public void Clear()
            {
                n = box.many = 0;
                of.billows.Clear(pool);
            }
            public int Count() => n + box.many;
        }

        sealed class Trail : IRunningFire
        {
            readonly float[] all = new float[220 * 4];
            int n;
            double t;
            List<Cut> cuts;
            public Object3D Mesh { get; }
            public Trail(EffectsLent of) => Mesh = Stand("fireTrail", () =>
            {
                if (n == 0) return;
                of.Through(cuts);
                of.billows.Trail((float)t, all.AsSpan(0, n));
            });
            public void Start(double t, List<Cut> cuts) => (n, this.t, this.cuts) = (0, t, cuts);
            public void Bit(double x, double y, double z, double high)
            {
                if (n + 4 > all.Length) return;
                (all[n], all[n + 1], all[n + 2], all[n + 3]) = ((float)x, (float)y, (float)z, (float)high);
                n += 4;
            }
        }

        sealed class Embers : ILicks
        {
            readonly float[] all = new float[32 * 6];
            int n;
            double t;
            public Object3D Mesh { get; }
            public Embers(EffectsLent of) => Mesh = Stand("licks", () => { if (n > 0) of.billows.Licks((float)t, all.AsSpan(0, n)); });
            public void Start(double t) => (n, this.t) = (0, t);
            public void Lick(double x, double y, double z, double big, double i, double tall)
            {
                if (n + 6 > all.Length) return;
                (all[n], all[n + 1], all[n + 2]) = ((float)x, (float)y, (float)z);
                (all[n + 3], all[n + 4], all[n + 5]) = ((float)big, (float)i, (float)tall);
                n += 6;
            }
        }

        sealed class Lying : IWaterSheet
        {
            readonly Sheet sheet;
            readonly double lift;
            public Object3D Mesh { get; }
            public Lying(EffectsLent of, WaterGrid grid, double lift, Color color)
            {
                this.lift = lift;
                Mesh = Stand("water", () => sheet.seen = true);
                Mesh.visible = false;
                sheet = new Sheet { grid = grid, surface = new WaterSurface(grid, lift), color = new[] { (float)color.r, (float)color.g, (float)color.b }, at = Mesh.matrixWorld.elements };
                of.Sheets.Add(sheet);
            }
            public void Draw()
            {
                Mesh.visible = !sheet.grid.Dry;
                if (!Mesh.visible) return;
                Mesh.position.Set(sheet.grid.X0, lift, sheet.grid.Z0);
                sheet.surface.Draw();
                sheet.fresh = true;
            }
        }

        // ---- Explosions, crashes and rammed cars ----

        /// Whose turn it is to say its haze.
        int hazed = -1;
        /// Three views say their haze through this one. Each asks for its `Mesh` once, when it is made, and calls `Start` once a picture, in the
        /// same order: so each has a list of its own, which shows when its own mesh does.
        sealed class Hazes : IHaze
        {
            sealed class Lumps { public readonly float[] all = new float[Billows.HazeNumbers * 160]; public int n; }
            readonly EffectsLent of;
            readonly List<Lumps> lists = new List<Lumps>();
            Lumps now;
            public Hazes(EffectsLent of) => this.of = of;
            public Object3D Mesh
            {
                get
                {
                    var l = new Lumps();
                    lists.Add(l);
                    return Stand("haze", () =>
                    {
                        if (l.n == 0) return;
                        of.Place();
                        for (var i = 0; i < l.n; i += Billows.HazeNumbers) of.billows.Lie(l.all.AsSpan(i, Billows.HazeNumbers));
                    });
                }
            }
            public void Start()
            {
                if (lists.Count == 0) return;
                of.hazed = (of.hazed + 1) % lists.Count;
                now = lists[of.hazed];
                now.n = 0;
            }
            public void Put(Vector3 from, Vector3 at, double r, int color, bool hot, double turn, double age)
            {
                if (now == null || r < 0.002 || now.n + Billows.HazeNumbers > now.all.Length) return;
                var f = now.all.AsSpan(now.n, Billows.HazeNumbers);
                Write(f, 0, F(from));
                Write(f, 3, F(at));
                f[6] = (float)r;
                Write(f, 7, of.Light(color));
                (f[10], f[11], f[12]) = (hot ? 1 : 0, (float)turn, (float)age);
                now.n += Billows.HazeNumbers;
            }
        }

        sealed class Wrecks : IWreckGround
        {
            readonly EffectsLent of;
            public Wrecks(EffectsLent of) => this.of = of;
            public double Free(Vector3 a, Vector3 b)
            {
                of.Place();
                F3 p = F(a), q = F(b);
                return of.Flecks.StoppedFar(p, q, out var at, out _) ? F3.Distance(p, at) / Math.Max(1e-4f, F3.Distance(p, q)) : 1;
            }
            public ILandings Flights(double x, double z, float[] thrown)
            {
                of.Place();
                var all = new float[thrown.Length / Flecks.ThrownNumbers * Landings.Wide];
                of.Flecks.Flights(thrown, FleckChips.Heights(x, z, 41), all);
                return new Landings(all);
            }
        }
        /// For each thing when it came down, and then its places, 30 a second.
        sealed class Landings : ILandings
        {
            public const int Wide = 1 + Flecks.FlightTicks * 3;
            readonly float[] all;
            public Landings(float[] all) => this.all = all;
            public double Down(int i) => all[i * Wide];
            public double Place(int i, double age, Vector3 to)
            {
                var k = Math.Min(Flecks.FlightTicks - 1, Math.Max(0, age * 30));
                var whole = (int)k;
                var f = k - whole;
                int a = i * Wide + 1 + whole * 3, b = i * Wide + 1 + Math.Min(Flecks.FlightTicks - 1, whole + 1) * 3;
                double Between(int j) => all[a + j] + ((double)all[b + j] - all[a + j]) * f;
                to.Set(Between(0), Between(1), Between(2));
                return Math.Min(age, all[i * Wide]);
            }
        }

        // ---- The flame out of a gun, rain, spray ----

        sealed class Muzzle : IMuzzleFlame
        {
            readonly EffectsLent of;
            int n;
            public Object3D Mesh { get; }
            public Muzzle(EffectsLent of)
            {
                this.of = of;
                Mesh = Stand("muzzle", () => { if (n > 0) of.billows.SeenMuzzles(); });
            }
            public void Shot(Vector3 at, double dx, double dy, double dz, string gun, double t)
            {
                of.Place();
                n = 1;
                of.billows.Shot(F(at), new F3((float)dx, (float)dy, (float)dz), gun == "rifle" ? 1 : gun == "shotgun" ? 2 : 0, (float)(t * 7.31 % 6.28));
            }
            public void Update(double dt) { if (n > 0) n = of.billows.StepShots((float)dt); }
        }

        sealed class Raining : IRainElsewhere
        {
            readonly EffectsLent of;
            readonly Stopwatch clock = Stopwatch.StartNew();
            public Raining(EffectsLent of) => this.of = of;
            public Object3D Rain() => Stand("rain", () =>
            {
                of.Place();
                of.Flecks.Rain((float)(clock.Elapsed.TotalSeconds % 3600));
            });
        }

        sealed class Sprayed : IMistElsewhere
        {
            readonly EffectsLent of;
            /// Seconds until the last of it is surely gone.
            double left;
            public Sprayed(EffectsLent of) => this.of = of;
            public void Burst(uint seed, V3 nozzle, V3 eye, V3 dir, double range, double cone, int color, double thick, bool powder)
            {
                of.Place();
                left = Math.Max(left, 4);
                of.Flecks.Spray(seed, F(nozzle), F(eye), F(dir), (float)range, (float)cone, of.Light(color), (float)thick, powder);
            }
            public int Squirt(uint seed, V3 nozzle, V3 eye, V3 to, bool hit, double flow, double wide, int color, double floor)
            {
                of.Place();
                left = flow + 2 + Flecks.Lies;
                return of.Flecks.Squirt(seed, F(nozzle), F(eye), F(to), hit ? 1 : 0, 0.12f, (float)flow, (float)wide, of.Light(color), (float)floor);
            }
            public void Aim(int which, V3 nozzle, V3 to, bool hit) => of.Flecks.Aim(which, F(nozzle), F(to), hit ? 1 : 0, 0.12f);
            public void Update(double dt)
            {
                if (left <= 0) return;
                left -= dt;
                of.Flecks.StepSpray((float)dt);
            }
            public void Clear()
            {
                left = 0;
                of.Flecks.ClearSpray();
            }
        }

        // ---- What burns on its seats, and bits off a car ----

        /// The same few fires again and again: everybody who burns burns alike.
        readonly Dictionary<string, int> fires = new Dictionary<string, int>();
        readonly float[] lies = new float[16];

        FlameBody Fire(string name, List<Seat> seats)
        {
            var f = new float[seats.Count * 4];
            for (var i = 0; i < seats.Count; i++)
                (f[i * 4], f[i * 4 + 1], f[i * 4 + 2], f[i * 4 + 3]) = ((float)seats[i].x, (float)seats[i].y, (float)seats[i].z, (float)seats[i].h);
            var key = string.Join(",", f);
            if (!fires.TryGetValue(key, out var id)) fires[key] = id = billows.Seats(f);
            var (now, big) = (0.0, 0.0);
            List<Cut> water = null;
            Mesh mesh = null;
            mesh = Stand(name + ":lumps", () =>
            {
                if (big <= 0.01) return;
                Through(water);
                var e = mesh.matrixWorld.elements;
                for (var i = 0; i < 16; i++) lies[i] = (float)e[i];
                billows.Burn(id, (float)now, (float)big, lies);
            });
            return new FlameBody { mesh = mesh, draw = (t, size, cuts, _) => (now, big, water) = (t, size, cuts) };
        }

        void Bits(Vector3 from, Vector3 to, int many, int seed, int[] colors, bool outside, double speed, double size, bool flat, string what)
        {
            if (!Enum.TryParse(what, true, out Surface on)) on = flat ? Surface.Glass : Surface.Wall;
            chips.Throw(from, to, many, unchecked((uint)seed), colors, outside, speed, size, on);
        }
    }
}
