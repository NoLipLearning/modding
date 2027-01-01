using System;
using System.Collections.Generic;
using PaidLeave.People;
using PaidLeave.Sim;
using PaidLeave.Three;
using PaidLeave.Town;
using PaidLeave.Views;
using Js = PaidLeave.Town.Js;

namespace PaidLeave.CarPaint
{
    using Terrain = PaidLeave.Town.Terrain;

    /// With `Smash.On`: what flies, breaks and steams when cars crash. Sparks, flakes of paint and dust where a new dent comes, windows that go
    /// with a hard hit, sparks under a bent car that slides on, and steam out of a radiator. For the eye only. All of it follows from the
    /// dents and the place of the car in the frame, and the dice from those, so both players of a co-op call and the film see the same.
    public sealed class SmashFx
    {
        /// How hard a hit has to be (0: 4 m/s, 1: 20 m/s) for dust and sparks, for a window beside it, for the windscreen to go (from 0.3 it
        /// is cracked: Lamps.cs), for a radiator, and for metal to hang down on the road.
        const double SHOWS = 0.12, SIDE = 0.25, BOTH = 0.5, BACK = 0.35, SCREEN = 0.8, BOILS = 0.5, DRAGS = 0.35;
        /// Steam and scraping go by these ticks of the call (s), however many pictures there are.
        const double PUFF = 1.0 / 15, SCRAPE = 1.0 / 12;
        /// So many lumps of steam there are for all the cars.
        public const int Most = 120;

        static readonly int[] METAL = { 0x15181d, 0xc7ccd3, 0x33373d }, GLASS = { 0xe8f4f6, 0xbfd8dc, 0x9cc0c4 }, NONE = { 0xffffff };
        static readonly int[] VAN = { 0xf2f4f6, 0xe4e6e8, 0xc8501c }, ENGINE = { 0xb81f18, 0xb81f18, 0xf1efe6 }, SUV = { 0x151922, 0x2a2f3a };

        /// What is known of one car as it is drawn.
        public sealed class Wreck
        {
            /// Windows gone by its dents, one bit each (`CarPanes.Pane`).
            public int broken;
            /// Dents already looked at, and the first of those that came in this picture (-1: none); whether somebody watches it happen.
            internal int dents, fresh = -1, went;
            internal bool seen;
            /// The last picture, and when it was last hit (long ago, if nobody saw it).
            internal double t = double.NaN, at = double.NegativeInfinity;
            /// How hard its radiator was hit, its worst dent, and the last ticks that were done.
            internal double boils, worst;
            internal VehicleDents drags;
            internal long puffed, scraped;
            internal int[] paint;
        }

        readonly IChips chips;
        readonly IPuffs puffs;
        readonly Vector3 p = new Vector3(), q = new Vector3(), way = new Vector3();
        double was = -1;
        /// For the checks: how often there were sparks, windows, scrapes and steam.
        public int Bursts, Panes, Scrapes, Puffed;

        public SmashFx(Object3D scene, IChips chips, IPuffs steam)
        {
            (this.chips, puffs) = (chips, steam);
            if (steam == null) return;
            steam.Mesh.name = "radiatorSteam";
            scene.Add(steam.Mesh);
        }

        // ---- What a dent means ----

        static XZ Half(FrameCars c) => c.engine == true ? FireCrewRules.ENGINE_HALF : c.ambulance == true ? VehicleRules.AMBULANCE_HALF : VehicleRules.CAR_HALF;
        /// How hard the hit was. (The same one goes less deep into a tall car.)
        static double Hard(FrameCars c, VehicleDents d) => Math.Min(1, d.deep / (c.ambulance == true ? 0.7 : 1));
        /// 1 in front, -1 behind, 0 in the side.
        static int End(FrameCars c, VehicleDents d) => Math.Abs(d.z) > Half(c).z - 0.05 ? Math.Sign(d.z) : 0;
        static int Bit(CarPanes.Pane p) => 1 << (int)p;

        /// The windows one dent takes along.
        static int Breaks(FrameCars c, VehicleDents d)
        {
            var (hard, end) = (Hard(c, d), End(c, d));
            int front = Bit(d.x > 0 ? CarPanes.Pane.Driver : CarPanes.Pane.Passenger), rear = Bit(d.x > 0 ? CarPanes.Pane.RearLeft : CarPanes.Pane.RearRight);
            var corner = Math.Abs(d.x) > 0.5;
            if (end > 0) return hard < SCREEN ? 0 : Bit(CarPanes.Pane.Front) | (corner ? front : 0);
            if (end < 0) return hard < BACK ? 0 : Bit(CarPanes.Pane.Back) | (corner && hard >= SCREEN ? rear : 0);
            if (hard < SIDE || Math.Abs(d.z) > 1.9) return 0;
            // (Between the two doors is a post, a little behind the middle.)
            return hard >= BOTH && Math.Abs(d.z + 0.3) < 1.3 ? front | rear : d.z > -0.3 ? front : rear;
        }

        // ---- One car in one picture ----

        /// Before its panels are bent: its windows go while they still have their shape. `stays`: it is the car that was here a picture ago.
        internal void Before(FrameCars c, CarView v, Wreck w, bool stays, double t)
        {
            var many = c.dents?.Count ?? 0;
            var before = w.t;
            w.t = t;
            w.fresh = -1;
            if (many == w.dents) return;
            // (Nobody saw it: it came like this, or the film jumped.)
            w.seen = stays && t - before >= 0 && t - before < 0.5;
            var broken = w.broken;
            for (var i = w.dents; i < many; i++)
            {
                var d = c.dents[i];
                var hard = Hard(c, d);
                w.broken |= Breaks(c, d);
                if (End(c, d) > 0 && hard >= BOILS) w.boils = Math.Max(w.boils, hard);
                if (hard > w.worst) (w.worst, w.drags) = (hard, d);
            }
            if (stays) w.fresh = w.dents;
            if (w.seen) w.at = t;
            w.dents = many;
            (w.puffed, w.scraped) = (Tick(t, PUFF), Tick(t, SCRAPE));
            w.went = w.broken & ~broken & ~(int)(c.glass ?? 0);
            v.setGlass?.Invoke((int)(c.glass ?? 0) | w.broken);
            // (The springs may be a tick ahead, and have drawn cracks on a windscreen that goes now.)
            if ((w.went & Bit(CarPanes.Pane.Front)) != 0 && v.pane != null)
                foreach (var o in v.group.children) if (o.name == "cracks") o.visible = false;
        }
        static long Tick(double t, double every) => (long)Math.Floor(t / every + 1e-6);

        /// When it is in its place.
        internal void After(FrameCars c, CarView v, Wreck w, double t)
        {
            if (w.dents == 0) return;
            if (w.fresh >= 0) Crash(c, v, w);
            if (w.boils > 0 && puffs != null) Steams(c, v.group, w, t);
            if (w.worst >= DRAGS) Drags(c, v.group, w, t);
        }

        /// The same for the same dent in the same car.
        static uint Seed(FrameCars c, VehicleDents d, int n) =>
            unchecked((uint)((int)Js.Round(d.x * 100) * 7919 + (int)Js.Round(d.z * 100) * 104729 + (int)Js.Round(d.deep * 100) * 1299709 + (int)(c.color ?? 77) * 31 + n * 15485863));
        /// 0 to 1.
        static double Dice(long n, int salt)
        {
            var v = Math.Sin(n % 100003 * 12.9898 + salt * 78.233) * 43758.5453;
            return v - Math.Floor(v);
        }

        int[] Paint(FrameCars c, Wreck w)
        {
            if (w.paint != null) return w.paint;
            if (c.ambulance == true) return w.paint = c.engine == true ? ENGINE : VAN;
            if (c.suv == true) return w.paint = SUV;
            if (!c.police) return w.paint = new[] { (int)(c.color ?? 0x6e7378) };
            var l = PaidLeave.Front.Locker.LiveryOf(PaintedCars.CurrentLivery);
            return w.paint = new[] { l.Paint, l.Door };
        }

        void Crash(FrameCars c, CarView v, Wreck w)
        {
            var g = v.group;
            g.UpdateMatrixWorld(true);
            var paint = Paint(c, w);
            for (var i = w.fresh; i < w.dents; i++)
            {
                var d = c.dents[i];
                var hard = Hard(c, d);
                if (hard < SHOWS) continue;
                Bursts++;
                var end = End(c, d);
                double high = c.ambulance == true ? 0.75 : 0.58, side = Math.Sign(d.x), fast = 2 + 1.8 * hard;
                // Along the metal and up, to both sides of where it was hit: outwards is what it ran into.
                var fans = 2 + (int)Math.Round(4 * hard);
                for (var k = 0; k < fans; k++)
                {
                    var a = (k + 0.5) / fans * 2 - 1;
                    double x = d.x, z = d.z;
                    if (end != 0) x = Math.Max(-0.95, Math.Min(0.95, x + a * 0.5)); else z += a * 0.6;
                    var up = 0.3 + 0.5 * (1 - Math.Abs(a));
                    Toward(g, end != 0 ? a : side * 0.1, up, end != 0 ? end * 0.1 : a);
                    g.LocalToWorld(p.Set(x, high + 0.12 * (k % 3 - 1), z));
                    chips.Throw(p, way, 1 + (int)(2 * hard), Seed(c, d, k), METAL, w.seen, fast, 0.9 + 0.5 * hard, Surface.Metal);
                    if (k % 2 == 0) chips.Throw(p, way, 4 + (int)(6 * hard), Seed(c, d, 20 + k), paint, w.seen, fast, 0.9 + 0.8 * hard, Surface.Paint);
                }
                if (!w.seen) continue;
                for (var k = -1; k <= 1; k += 2)
                {
                    Toward(g, end != 0 ? k : side * 0.3, 0.5, end != 0 ? end * 0.3 : k);
                    g.LocalToWorld(p.Set(end != 0 ? d.x * 0.5 + k * 0.5 : d.x, 0, end != 0 ? d.z : d.z + k * 0.6));
                    p.y = Terrain.GroundY(p.x, p.z) + 0.15;
                    chips.Puff(p, way, 1 + (int)(3 * hard), Seed(c, d, 40 + k), 0x968c7d);
                }
            }
            for (var n = 0; n < 6; n++)
            {
                if ((w.went >> n & 1) == 0) continue;
                var d = c.dents[w.dents - 1];
                var pane = (CarPanes.Pane)n;
                var screen = pane == CarPanes.Pane.Front;
                var corners = v.pane?.Invoke(n);
                if (corners == null && !(screen && c.engine == true)) continue;
                Panes++;
                if (screen || pane == CarPanes.Pane.Back) Toward(g, 0, 0.5, screen ? 1 : -1);
                else Toward(g, pane == CarPanes.Pane.Driver || pane == CarPanes.Pane.RearLeft ? 1 : -1, 0.3, 0);
                // (The engine's windows are painted on: only its cracked windscreen drops some.)
                if (corners == null) g.LocalToWorld(p.Set(0, 1.6, Half(c).z - 0.1)); else p.Copy(corners[0]);
                chips.Throw(p, way, screen ? 20 : 13, Seed(c, d, 60 + n), GLASS, w.seen, 1.6 + Hard(c, d), 0.95, Surface.Glass, corners);
            }
            w.went = 0;
        }
        /// A way on the car, as one in the world.
        void Toward(Object3D g, double x, double y, double z)
        {
            g.LocalToWorld(q.Set(0, 0, 0));
            g.LocalToWorld(way.Set(x, y, z)).Sub(q).Normalize();
        }

        /// Out from under the hood, wherever the car has got to: a lot at first, a thin plume for the rest of the call.
        void Steams(FrameCars c, Object3D g, Wreck w, double t)
        {
            var now = Tick(t, PUFF);
            if (now < w.puffed || now - w.puffed > 15) w.puffed = now;
            double s = Math.Sin(c.yaw), o = Math.Cos(c.yaw), half = Half(c).z;
            while (w.puffed < now)
            {
                var n = ++w.puffed;
                var since = n * PUFF - w.at;
                // (A moment until it boils out.)
                if (since < 0.15 || n % ((since < 3 ? 1 : since < 6 ? 2 : 4) * (c.engine == true ? 3 : 1)) != 0) continue;
                var fierce = Math.Max(0, 1 - since / 6) * w.boils;
                double x = (Dice(n, 1) - 0.5) * 1.1, z = c.engine == true ? half + 0.12 - 0.3 * w.boils + Dice(n, 2) * 0.2 : half - 0.65 - 0.3 * w.boils - Dice(n, 2) * 0.3;
                var high = c.engine == true ? 0.95 : c.ambulance == true ? 1.2 : 0.98;
                puffs.Add(c.pos.x + s * z + o * x, g.position.y + high, c.pos.z + o * z - s * x, 0.55 + 1.3 * fierce + 0.25 * Dice(n, 3),
                    (Dice(n, 4) - 0.5) * (0.3 + 0.8 * fierce), (Dice(n, 5) - 0.5) * (0.3 + 0.8 * fierce),
                    0.06 + 0.06 * fierce, 0.2 + 0.24 * fierce + 0.08 * Dice(n, 6), 1.5 + 0.7 * Dice(n, 7), 0xd2d7da);
                Puffed++;
            }
        }

        /// What hangs down grinds over the road for as long as it slides, and for the first seconds however it goes on.
        void Drags(FrameCars c, Object3D g, Wreck w, double t)
        {
            var now = Tick(t, SCRAPE);
            if (now == w.scraped) return;
            w.scraped = now;
            var fast = Math.Abs(c.speed);
            if (fast < 2 || t - w.at > 4 && Math.Abs(c.drift ?? 0) < 0.14 || c.wreck != null) return;
            var d = w.drags;
            double s = Math.Sin(c.yaw), o = Math.Cos(c.yaw), x = d.x * 0.85 + (Dice(now, 8) - 0.5) * 0.5, z = d.z * 0.93;
            var goes = c.yaw + (c.drift ?? 0) + (c.speed < 0 ? Math.PI : 0);
            p.Set(c.pos.x + s * z + o * x, 0, c.pos.z + o * z - s * x);
            p.y = Terrain.GroundY(p.x, p.z) + 0.03;
            way.Set(-Math.Sin(goes), 0.5, -Math.Cos(goes)).Normalize();
            chips.Throw(p, way, 0, Seed(c, d, (int)(now % 9973)), NONE, true, 1, 1, Surface.Metal);
            Scrapes++;
        }

        /// After all the cars.
        internal void Apply(double t)
        {
            var dt = t - was;
            was = t;
            if (puffs == null) return;
            // A replay jumped or went back.
            if (dt < 0 || dt > 0.5) puffs.Clear();
            else if (puffs.Count() != 0) puffs.Update(dt);
        }
        internal void Clear()
        {
            was = -1;
            puffs?.Clear();
        }
    }
}
