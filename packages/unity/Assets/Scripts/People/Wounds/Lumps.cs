// Was render/lumps.ts, as the Unity version has it: Gobs.cs moves them (packages/unity/bridge/billows.ts, `elsewhere.gobs`).
using System;
using PaidLeave.Three;
using PaidLeave.Town;

namespace PaidLeave.People
{
    /// Low-poly bits of flesh and clothing flung out of an exit wound. They hit the ground, walls and cars, bounce once and come to rest;
    /// some stick to a wall and slide down it leaving a streak. Picture only.
    public sealed class Lumps
    {
        /// Torn lumps kept (the oldest are reused), and streaks.
        const int Max = 400, MaxStreaks = 60;
        static readonly int[] FLESH = { 0x7a0a0a, 0x5a0404, 0x9a1414, 0x6a0808 };
        const double Low = 0.006;
        /// How big a chunk is, in lumps (0.02 m from its middle to its edge).
        public static readonly (double least, double most) Chunk = (1.7, 2.9);
        /// One lump in this many that hits a wall sticks and slides down it.
        const int StickOneIn = 3;

        readonly FleckChips chips;
        readonly Gobs gobs;
        /// Where the wall that is really drawn is, looking along the way given; null: there is none. The rules' boxes are rougher than it.
        readonly Func<Vector3, Vector3, Vector3> wallAt;
        readonly InstancedMesh mesh, streakMesh, hitMesh;
        readonly float[] down = new float[1 + Gobs.Asks * 580];
        /// For a sliding lump: its streak, how high it stuck, how large it is, and where it is now.
        readonly int[] streakOf = new int[Max];
        readonly double[] stuckY = new double[Max], size = new double[Max];
        readonly Vector3[] at = new Vector3[Max];
        /// Which way each streak's wall faces (along x or z), and where along that axis it is.
        readonly bool[] alongX = new bool[MaxStreaks];
        readonly double[] streakWall = new double[MaxStreaks];
        int head, used, streaks;
        bool moving;
        readonly Matrix4 m = new Matrix4();
        readonly Quaternion q = new Quaternion();
        readonly Vector3 p = new Vector3(), s = new Vector3();

        public Lumps(Object3D scene, FleckChips chips, Func<Vector3, Vector3, Vector3> wallAt)
        {
            (this.chips, this.wallAt) = (chips, wallAt);
            gobs = new Gobs(chips.flecks);
            gobs.Room(Max);
            InstancedMesh Some(BufferGeometry g, ToonOpts o, int n)
            {
                var some = new InstancedMesh(g, Style.ToonUnique(o), n) { count = 0, frustumCulled = false };
                scene.Add(some);
                return some;
            }
            mesh = Some(new DodecahedronGeometry(0.02, 0), new ToonOpts { roughness = 0.45 }, Max);
            mesh.castShadow = mesh.receiveShadow = true;
            var red = new ToonOpts { color = 0x4a0404, raw = true, roughness = 0.3 };
            streakMesh = Some(new BoxGeometry(1, 1, 1), red, MaxStreaks);
            // Where it hit, so that a streak starts at something: without it the line seemed to hang in the air.
            hitMesh = Some(new SphereGeometry(1, 9, 5), red, MaxStreaks);
            Array.Fill(streakOf, -1);
            for (var i = 0; i < Max; i++) at[i] = new Vector3();
        }

        /// Throws `n` lumps out of `from` along `dir`. All randomness comes from `seed`, so a replay gives the same lumps; with `fly` false
        /// (seeking) they are placed where they would have come to rest. `area` is the colour of the clothes or skin that was hit.
        /// `chunks`: pieces as big as a plum instead, which tumble slower and leave a streak on a wall more often.
        public void Throw(Vector3 from, Vector3 dir, int n, uint seed, int area, bool fly, bool chunks = false)
        {
            double R() => Sculpting.Sums.Next(ref seed);
            if (n > 0) chips.Place();
            var floor = n > 0 ? FleckChips.Heights(from.x, from.z, 13) : null;
            var c = new Color();
            var f = new float[Gobs.Numbers];
            for (var k = 0; k < n; k++)
            {
                var i = head++ % Max;
                used = Math.Min(Max, used + 1);
                var speed = 0.8 + R() * 2.6;
                var vx = dir.x * speed + (R() - 0.5) * 1.6;
                var vy = dir.y * speed + 0.4 + R() * 1.8;
                var vz = dir.z * speed + (R() - 0.5) * 1.6;
                var x = from.x + (R() - 0.5) * 0.04;
                var y = Math.Max(Terrain.GroundY(from.x, from.z) + Low, from.y + (R() - 0.5) * 0.04);
                var z = from.z + (R() - 0.5) * 0.04;
                // Mostly chunks, with the odd big one.
                var big = chunks ? Chunk.least + R() * (Chunk.most - Chunk.least) : (0.5 + R() * 0.9) * (R() < 0.2 ? 1.8 : 1);
                size[i] = big;
                (f[0], f[1], f[2], f[3], f[4], f[5], f[6]) = (i, (float)x, (float)y, (float)z, (float)vx, (float)vy, (float)vz);
                f[13] = (float)big;
                f[14] = (float)(big * (0.55 + R() * 0.35));
                f[15] = (float)(big * (0.9 + R() * 0.5));
                for (var j = 7; j < 10; j++) f[j] = (float)(R() * 6.28);
                for (var j = 10; j < 13; j++) f[j] = (float)((R() - 0.5) * (chunks ? 9 : 14));
                c.SetHex(R() < 0.62 ? FLESH[(int)Math.Floor(R() * FLESH.Length)] : area);
                c.MultiplyScalar(0.8 + R() * 0.3);
                (f[16], f[17], f[18]) = ((float)c.r, (float)c.g, (float)c.b);
                f[19] = Math.Floor(R() * (chunks ? 2 : StickOneIn)) == 0 ? 1 : 0;
                streakOf[i] = -1;
                gobs.Throw(f, floor);
                moving = true;
                if (!fly) Step(1, i);
            }
            Draw();
        }

        /// The little orange sack of a beanbag round, off whatever stopped it: back a little way, and down.
        public void Bag(Vector3 from, Vector3 dir, uint seed, bool fly)
        {
            double R() => Sculpting.Sums.Next(ref seed);
            chips.Place();
            var i = head++ % Max;
            used = Math.Min(Max, used + 1);
            size[i] = 3.2;
            streakOf[i] = -1;
            var (back, side) = (1 + R() * 1.2, (R() - 0.5) * 1.6);
            gobs.Throw(new[]
            {
                i, (float)(from.x - dir.x * 0.08), (float)from.y, (float)(from.z - dir.z * 0.08),
                (float)(-dir.x * back - dir.z * side), (float)(1.2 + R()), (float)(-dir.z * back + dir.x * side),
                (float)(R() * 6.28), (float)(R() * 6.28), (float)(R() * 6.28), (float)((R() - 0.5) * 24), (float)((R() - 0.5) * 24), (float)((R() - 0.5) * 24),
                3.2f, 1.7f, 2.8f, 0.96f, 0.3f, 0.02f, 0,
            }, FleckChips.Heights(from.x, from.z, 13));
            moving = true;
            if (!fly) Step(1, i);
            Draw();
        }

        void Step(double dt, int one = -1)
        {
            if (!moving) return;
            // Whoever waits at a wall goes on as soon as it knows what the wall is like, still in this step.
            for (var again = 0; again < 20; again++, dt = 0)
            {
                gobs.Step((float)dt, down, one);
                moving = gobs.Moving > 0 || one >= 0;
                var asked = false;
                for (var k = 1; k < 1 + down[0] * Gobs.Asks; k += Gobs.Asks)
                {
                    var i = (int)down[k];
                    if (down[k + 1] == Gobs.Slid) { at[i].y = down[k + 3]; Streak(i); continue; }
                    asked = true;
                    at[i].Set(down[k + 2], down[k + 3], down[k + 4]);
                    var stuck = Sticks(i, new Vector3(down[k + 5], 0, down[k + 6]));
                    gobs.Answer(i, stuck, stuck ? (float)at[i].x : 0, stuck ? (float)at[i].z : 0);
                }
                if (!asked) break;
            }
        }

        /// Whether lump `i` sticks to the wall it just hit; if so it sits on it from now on, at the head of a streak.
        bool Sticks(int i, Vector3 into)
        {
            var wall = streaks < MaxStreaks ? wallAt(at[i].Clone(), into.Clone()) : null;
            if (wall == null) return false;
            var x = into.x != 0;
            streakWall[streaks] = x ? wall.x : wall.z;
            // The lump itself sits on that wall too.
            if (x) at[i].x = wall.x - into.x * 0.012; else at[i].z = wall.z - into.z * 0.012;
            var wide = 0.034 * size[i];
            hitMesh.SetMatrixAt(streaks, m.Compose(p.Set(x ? wall.x : at[i].x, at[i].y, x ? at[i].z : wall.z), q.Identity(), x ? s.Set(0.004, wide * 1.15, wide) : s.Set(wide, wide * 1.15, 0.004)));
            hitMesh.instanceMatrix.needsUpdate = true;
            hitMesh.count = streaks + 1;
            stuckY[i] = at[i].y;
            streakOf[i] = streaks;
            alongX[streaks] = x;
            // Nothing to see of it before the lump has slid.
            streakMesh.SetMatrixAt(streaks, m.MakeScale(0, 0, 0));
            streakMesh.count = ++streaks;
            return true;
        }

        void Streak(int i)
        {
            var k = streakOf[i];
            if (k < 0) return;
            var len = Math.Max(0.01, stuckY[i] - at[i].y);
            var wide = 0.016 * size[i];
            if (alongX[k]) m.Compose(p.Set(streakWall[k], at[i].y + len / 2, at[i].z), q.Identity(), s.Set(0.004, len, wide));
            else m.Compose(p.Set(at[i].x, at[i].y + len / 2, streakWall[k]), q.Identity(), s.Set(wide, len, 0.004));
            streakMesh.SetMatrixAt(k, m);
            streakMesh.instanceMatrix.needsUpdate = true;
        }

        void Draw()
        {
            mesh.count = used;
            var c = new Color();
            for (var i = 0; i < used; i++)
            {
                gobs.Lies(i, out var o, out var x, out var y, out var z, out var colour);
                m.Set(x.X, y.X, z.X, o.X, x.Y, y.Y, z.Y, o.Y, x.Z, y.Z, z.Z, o.Z, 0, 0, 0, 1);
                mesh.SetMatrixAt(i, m);
                mesh.SetColorAt(i, c.SetRGB(colour.X, colour.Y, colour.Z));
            }
            mesh.instanceMatrix.needsUpdate = true;
            if (mesh.instanceColor != null) mesh.instanceColor.needsUpdate = true;
        }

        public void Update(double dt)
        {
            if (dt <= 0 || !moving) return;
            Step(dt);
            Draw();
        }
        public void Reset()
        {
            (head, used, streaks, moving) = (0, 0, 0, false);
            Array.Fill(streakOf, -1);
            mesh.count = streakMesh.count = hitMesh.count = 0;
            gobs.Clear();
        }
        public int Count => used;
        public int Streaks => streaks;
        /// Where lump `i` is and whether it is still moving (tests).
        public (Vector3 at, bool moving) Where(int i) { var (o, going) = gobs.Where(i); return (new Vector3(o.X, o.Y, o.Z), going); }
    }
}
