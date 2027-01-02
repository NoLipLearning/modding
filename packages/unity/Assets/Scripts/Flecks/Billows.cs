using System;
using System.Collections.Generic;
using System.Numerics;

namespace PaidLeave
{
    /// Smoke, steam, flames and water in the air. For the eye only, like Flecks.cs, and no Unity types either: checked by
    /// tools/unity/flecks. The game's own code (render/smokePuffs.ts, flames.ts, water/waterDrops.ts) goes on deciding where a
    /// puff rises, what burns and where the hose points; this moves it and says how every lump of it lies.
    ///
    /// Same shapes, colours and speeds as in the browser. What is new: smoke does not go through walls and ceilings but spreads
    /// along them, it rolls as it rises, a fire lights it from below, and thrown water stops at what it hits.
    public sealed class Billows
    {
        public const float SmokeTick = 1 / 30f, WaterTick = 1 / 60f, Gravity = 9.8f;
        /// Numbers in one puff or drop as bridge/billows.ts sends it: place, speed, then for a puff its first and last size, seconds
        /// to live and colour; for a drop how fat, seconds until it hits something, and 1 for spray.
        public const int PuffNumbers = 12, DropNumbers = 9;
        /// The shapes, as BillowsUnity makes them.
        public const int Cloud = 0, Lick = 1, Ball = 2, Torn = 3, InAir = 4, Shapes = 5;

        /// One lump as the shader takes it: three rows of where it lies, its colour and what it is (0 smoke, 1 fire, 2 torn lumps, 3 water),
        /// then its seed, its age and how much a fire below lights it.
        public struct Lump { public Vector4 x, y, z, color, more; }

        struct Puff { public Vector3 at, v, color; public float r0, r1, age, life, flat, side; public bool buried; }
        struct Drop { public Vector3 at, v; public float r, left, age; public bool spray; }
        /// Water going through: a straight length of it, and how wide.
        struct Cut { public Vector3 a, b; public float r; }

        sealed class Pool
        {
            public Puff[] puffs; public Drop[] drops;
            public int many; public float left; public bool seen;
        }
        sealed class Fire { public Vector4[] seats; public float reach; }
        struct Burning { public Fire fire; public float t, size; public Matrix4x4 to; public int cut, cuts; }

        /// A muzzle flame: where, along which way, how long it gets, how many tongues to the sides, and how old it is.
        struct Muzzle { public Vector3 at, way; public float size, life, age, seed; public int tongues; public bool wide, shown; }

        readonly Flecks place;
        readonly List<Muzzle> muzzles = new();
        readonly List<Pool> pools = new();
        readonly List<Fire> fires = new();
        readonly List<Burning> burning = new();
        readonly List<Vector4> warm = new();
        /// Every water that goes through a fire in this picture; `wetFrom` on is what the next fires stand in.
        Cut[] wets = new Cut[64], now = new Cut[64];
        int wet, wetFrom;
        public readonly Lump[][] Lumps = { new Lump[256], new Lump[256], new Lump[256], new Lump[256], new Lump[256] };
        public readonly int[] Many = new int[Shapes];

        /// `place`: what stands fast here is known there.
        public Billows(Flecks place) => (this.place, Gobs) = (place, new Gobs(place));
        /// The torn lumps lie among the rest here only to be drawn with it: solid, in hard steps of light, as the water is.
        public readonly Gobs Gobs;
        bool gobsSeen;
        public void SeenGobs() => gobsSeen = true;

        public int Smoke(int max) { pools.Add(new Pool { puffs = new Puff[max] }); return pools.Count - 1; }
        public int Water(int max) { pools.Add(new Pool { drops = new Drop[max] }); return pools.Count - 1; }
        /// Four numbers a seat: where, and how high it burns.
        public int Seats(float[] f)
        {
            var to = new Fire { seats = new Vector4[f.Length / 4] };
            for (var i = 0; i < to.seats.Length; i++)
            {
                to.seats[i] = new(f[i * 4], f[i * 4 + 1], f[i * 4 + 2], f[i * 4 + 3]);
                to.reach = MathF.Max(to.reach, MathF.Sqrt(f[i * 4] * f[i * 4] + f[i * 4 + 2] * f[i * 4 + 2]));
            }
            fires.Add(to);
            return fires.Count - 1;
        }
        public void Clear(int pool) => (pools[pool].many, pools[pool].left) = (0, 0);
        public int Count(int pool) => pools[pool].many;

        /// Behind what is in `to` already; nothing is made anew for it, as this runs in every picture.
        static int Cuts(ReadOnlySpan<float> f, ref Cut[] to, int at)
        {
            var n = f.Length / 7;
            if (at + n > to.Length) Array.Resize(ref to, Math.Max(at + n, to.Length * 2));
            for (var i = 0; i < n; i++) to[at + i] = new Cut { a = new(f[i * 7], f[i * 7 + 1], f[i * 7 + 2]), b = new(f[i * 7 + 3], f[i * 7 + 4], f[i * 7 + 5]), r = f[i * 7 + 6] };
            return n;
        }

        /// How much of the water a place gets, and which way is out of it (waterCuts.ts).
        static float Wet(ReadOnlySpan<Cut> cuts, Vector3 p, float wide, out Vector3 away)
        {
            var most = 0f;
            away = default;
            foreach (var c in cuts)
            {
                var d = c.b - c.a;
                var l = d.LengthSquared();
                var o = p - c.a - d * Math.Clamp(Vector3.Dot(p - c.a, d) / (l > 0 ? l : 1), 0, 1);
                var k = 1 - o.Length() / (c.r * wide);
                if (k <= most) continue;
                var flat = MathF.Sqrt(o.X * o.X + o.Z * o.Z);
                (most, away) = (k, new Vector3(o.X, 0, o.Z) / (flat > 0 ? flat : 1));
            }
            return most;
        }

        // ---- Smoke ----

        public int StepSmoke(int pool, float dt, ReadOnlySpan<float> fresh, ReadOnlySpan<float> water)
        {
            var p = pools[pool];
            for (var i = 0; i + PuffNumbers <= fresh.Length && p.many < p.puffs.Length; i += PuffNumbers)
            {
                var f = fresh.Slice(i, PuffNumbers);
                p.puffs[p.many++] = new Puff
                {
                    at = new(f[0], f[1], f[2]), v = new(f[3], f[4], f[5]), r0 = f[6], r1 = f[7], life = f[8], color = new(f[9], f[10], f[11]),
                    // Which way it goes when there is no more up: its size to come is as good a die as any.
                    side = f[7] * 611 + f[0] * 37 + f[2] * 53,
                    // Born in a wall or behind it, it stays there: pushed out, it would come into the room next door.
                    buried = place.Within(new(f[0], f[1], f[2])),
                };
            }
            if (p.many == 0) { p.left = 0; return 0; }
            ReadOnlySpan<Cut> cuts = now.AsSpan(0, Cuts(water, ref now, 0));
            for (p.left += MathF.Min(dt, 0.6f); p.left >= SmokeTick - 1e-5f; p.left -= SmokeTick)
                for (var i = 0; i < p.many; i++)
                {
                    ref var a = ref p.puffs[i];
                    // What gathers under a ceiling thins out sooner, or it would fill the room.
                    a.age += SmokeTick * (1 + 0.6f * a.flat);
                    if (cuts.Length > 0 && Wet(cuts, a.at, 2.1f, out var away) is var wet && wet > 0)
                    {
                        // Shouldered out of the way, and gone sooner for it.
                        a.v += away * (wet * 26 * SmokeTick);
                        a.age = MathF.Max(a.age, MathF.Min(a.life * 0.8f, a.age + wet * 14 * SmokeTick));
                    }
                    if (a.age >= a.life) { p.puffs[i--] = p.puffs[--p.many]; continue; }
                    // It loses its push quickly and then only drifts.
                    var to = a.at + (a.v + new Vector3(0.18f, 0.05f, 0)) * SmokeTick;
                    a.v *= MathF.Exp(-0.9f * SmokeTick);
                    var under = false;
                    // Not through a wall, however fast; and what comes near one is held off by about half its size.
                    if (a.buried)
                    {
                        a.at = to;
                        a.buried = place.Within(to);
                        continue;
                    }
                    if (place.Stopped(a.at, to, out var hit, out var n)) { (to, under) = (hit + n * 0.01f, n.Y < -0.5f); a.v = Along(ref a, n); }
                    var off = place.Held(to, Size(a, 0) * 0.5f);
                    if (off != Vector3.Zero)
                    {
                        var far = off.Length();
                        n = off / far;
                        // Eased out, never thrown: it may have been born with its side in the wall.
                        to += n * MathF.Min(far, 1.2f * SmokeTick);
                        under |= n.Y < -0.5f;
                        if (Vector3.Dot(a.v, n) < 0) a.v = Along(ref a, n);
                    }
                    a.flat += ((under ? 1 : 0) - a.flat) * MathF.Min(1, 5 * SmokeTick);
                    a.at = to;
                }
            return p.many;

            // Along the wall; under a ceiling its push turns into spreading out.
            static Vector3 Along(ref Puff a, Vector3 n)
            {
                var into = Vector3.Dot(a.v, n);
                var v = a.v - n * into;
                return n.Y < -0.5f ? v + new Vector3(MathF.Cos(a.side), 0, MathF.Sin(a.side)) * (-into * 0.6f) : v;
            }
        }

        /// Swells fast, hangs, then shrinks away to nothing instead of fading.
        static float Size(in Puff a, float more)
        {
            var k = MathF.Min(1, (a.age + more) / a.life);
            return (a.r0 + (a.r1 - a.r0) * (1 - MathF.Pow(1 - k, 2.5f))) * MathF.Min(1, (1 - k) * 3.2f) * MathF.Min(1, k * 14);
        }

        // ---- Water ----

        /// Drops go on until they come down; `landed` gets four numbers for each that is not only spray: where, and how fat.
        public int StepWater(int pool, float dt, ReadOnlySpan<float> fresh, List<float> landed)
        {
            var p = pools[pool];
            for (var i = 0; i + DropNumbers <= fresh.Length && p.many < p.drops.Length; i += DropNumbers)
            {
                var f = fresh.Slice(i, DropNumbers);
                var v = new Vector3(f[3], f[4], f[5]);
                // Thrown now, and the clock here is a little behind.
                p.drops[p.many++] = new Drop { at = new Vector3(f[0], f[1], f[2]) - v * p.left, v = v, r = f[6], left = f[7] + p.left, age = -p.left, spray = f[8] > 0 };
            }
            if (p.many == 0) { p.left = 0; return 0; }
            for (p.left += MathF.Min(dt, 0.25f); p.left >= WaterTick - 1e-5f; p.left -= WaterTick)
                for (var i = 0; i < p.many; i++)
                {
                    ref var a = ref p.drops[i];
                    // Where a hose hits is the rules' to say, and they gave it its time. Anything else stops at what it meets.
                    var ruled = !a.spray && a.left < 8 - a.age;
                    a.left -= WaterTick;
                    a.age += WaterTick;
                    a.v.Y -= Gravity * WaterTick;
                    var to = a.at + a.v * WaterTick;
                    var stopped = false;
                    if (!ruled && (stopped = place.Stopped(a.at, to, out var hit, out var n))) to = hit + n * 0.01f;
                    a.at = to;
                    if (a.left > 0 && to.Y > 0 && !stopped) continue;
                    if (!a.spray) { landed.Add(to.X); landed.Add(MathF.Max(0, to.Y)); landed.Add(to.Z); landed.Add(a.r); }
                    p.drops[i--] = p.drops[--p.many];
                }
            return p.many;
        }

        // ---- Clouds that are worked out from the time alone (render/boomFx.ts, crashFx.ts), so a replay can jump about in them ----

        /// Numbers in one lump as bridge/billows.ts sends it: where it comes from and where it would be if nothing stood in the way, its
        /// size, its colour, 1 if it is fire, which way it is turned, and how old it is.
        public const int HazeNumbers = 13;
        struct Haze { public Vector3 at, color; public float r, turn, age, flat; public bool hot; }
        readonly List<Haze> hazes = new();

        /// One lump of this picture. It cannot get through a wall: it goes along it, and under a ceiling it spreads.
        public void Lie(ReadOnlySpan<float> f)
        {
            Vector3 from = new(f[0], f[1], f[2]), to = new(f[3], f[4], f[5]);
            var h = new Haze { at = to, r = f[6], color = new(f[7], f[8], f[9]), hot = f[10] > 0, turn = f[11], age = f[12] };
            // Something that blew up inside a wall is left as it is: there is no saying which side it belongs to.
            if (!place.Within(from))
            {
                h.at = from;
                for (var i = 0; i < 4; i++)
                {
                    if (!place.StoppedFar(h.at, to, out var hit, out var n)) { h.at = to; break; }
                    h.at = hit + n * 0.01f;
                    var on = to - hit;
                    var into = Vector3.Dot(on, n);
                    on -= n * into;
                    if (n.Y < -0.5f) (on, h.flat) = (on + new Vector3(MathF.Cos(h.turn), 0, MathF.Sin(h.turn)) * MathF.Min(2.5f, -into * 0.5f), MathF.Min(1, -into));
                    to = h.at + on;
                }
                // Held off by about half its size, but not so far that it gets into the next thing.
                for (var i = 0; i < 2; i++)
                {
                    var off = place.Held(h.at, h.r * 0.5f);
                    if (off == Vector3.Zero) break;
                    h.at = place.StoppedFar(h.at, h.at + off, out var hit, out var n) ? hit + n * 0.01f : h.at + off;
                }
            }
            hazes.Add(h);
        }

        void Show(in Haze a, Vector3 eye)
        {
            var r = a.r * MathF.Min(1, MathF.Max(0, Vector3.Distance(a.at, eye) - 1.3f) / (a.r * 2.4f + 0.3f));
            if (r < 0.002f) return;
            var q = Quaternion.CreateFromAxisAngle(Vector3.UnitY, a.turn + a.age * 0.25f);
            var size = new Vector3(1 + 0.2f * a.flat, 0.86f - 0.3f * a.flat, 1 + 0.2f * a.flat) * r;
            Put(Cloud, a.at, Vector3.Transform(Vector3.UnitX, q) * size, Vector3.Transform(Vector3.UnitY, q) * size, Vector3.Transform(Vector3.UnitZ, q) * size, a.color, a.hot ? 1 : 0, a.turn % 6.28f, a.age, a.hot ? 0 : Heat(a.at));
        }

        /// How much the fires of this picture light smoke that hangs there.
        float Heat(Vector3 at)
        {
            var heat = 0f;
            foreach (var w in warm)
            {
                float x = at.X - w.X, y = at.Y - w.Y, z = at.Z - w.Z, far = x * x + z * z + y * y * 0.4f, wide = w.W * 2.6f + 0.6f;
                if (far < wide * wide) heat = MathF.Max(heat, 1 - MathF.Sqrt(far) / wide);
            }
            return heat;
        }
        /// For the checks: where they lie in this picture.
        public List<Vector4> Lying() => hazes.ConvertAll(h => new Vector4(h.at, h.r));

        // ---- One picture ----

        /// This pool is in the picture; what nobody calls in is not drawn (its room may be hidden).
        public void Seen(int pool) => pools[pool].seen = true;
        /// The water through every fire that comes after this, seven numbers each.
        public void Through(ReadOnlySpan<float> water)
        {
            wetFrom = wet;
            wet += Cuts(water, ref wets, wet);
        }
        /// A fire in this picture: `to` is sixteen numbers, a column at a time, as three.js keeps them.
        public void Burn(int seats, float t, float size, ReadOnlySpan<float> to) => burning.Add(new Burning
        {
            fire = fires[seats], t = t, size = size, cut = wetFrom, cuts = wet - wetFrom,
            to = new Matrix4x4(to[0], to[1], to[2], 0, to[4], to[5], to[6], 0, to[8], to[9], to[10], 0, to[12], to[13], to[14], 1),
        });

        /// Fills Lumps and Many as Unity wants them (left and right swapped). `eye` in the numbers of the rules.
        public int Draw(Vector3 eye)
        {
            Array.Clear(Many, 0, Shapes);
            warm.Clear();
            foreach (var b in burning) Flames(b);
            burning.Clear();
            foreach (var l in low) Put(Lick, l);
            low.Clear();
            warm.AddRange(running);
            running.Clear();
            wet = wetFrom = 0;
            if (muzzlesSeen) for (var i = 0; i < muzzles.Count; i++) { var m = muzzles[i]; Blast(m); m.shown = true; muzzles[i] = m; }
            muzzlesSeen = false;
            if (gobsSeen) for (var i = 0; i < Gobs.Count; i++) if (Gobs.Lies(i, out var at, out var x, out var y, out var z, out var color)) Put(Torn, at, x, y, z, color, 2, 0, 0, 0);
            gobsSeen = false;
            foreach (var h in hazes) if (h.hot) warm.Add(new(h.at, h.r));
            foreach (var h in hazes) Show(h, eye);
            hazes.Clear();
            foreach (var p in pools)
            {
                if (!p.seen) continue;
                p.seen = false;
                for (var i = 0; i < p.many; i++) if (p.puffs != null) Show(p.puffs[i], p.left, eye); else Show(p.drops[i], p.left, eye);
            }
            return Many[Cloud] + Many[Lick] + Many[Ball] + Many[Torn] + Many[InAir];
        }

        void Put(int shape, Vector3 at, Vector3 x, Vector3 y, Vector3 z, Vector3 color, float what, float seed, float age, float heat) => Put(shape, Made(at, x, y, z, color, what, seed, age, heat));
        void Put(int shape, in Lump l)
        {
            if (Many[shape] == Lumps[shape].Length) Array.Resize(ref Lumps[shape], Many[shape] * 2);
            Lumps[shape][Many[shape]++] = l;
        }
        static Lump Made(Vector3 at, Vector3 x, Vector3 y, Vector3 z, Vector3 color, float what, float seed, float age, float heat) => new()
        {
            x = new(x.X, -y.X, -z.X, -at.X), y = new(-x.Y, y.Y, z.Y, at.Y), z = new(-x.Z, y.Z, z.Z, at.Z),
            color = new(color, what), more = new(seed, age, heat, 0),
        };

        void Show(in Puff a, float left, Vector3 eye)
        {
            var at = a.at + (a.v + new Vector3(0.18f, 0.05f, 0)) * left;
            var r = Size(a, left);
            // One that would swallow the camera shrinks out of its way.
            r *= MathF.Min(1, MathF.Max(0, Vector3.Distance(at, eye) - 1.3f) / (r * 2.4f + 0.3f));
            if (r < 0.002f) return;
            var age = a.age + left;
            // Each turned its own way, and rolling over the way it goes, slower as it gets old.
            // Only a little: from below, all its balls would show at once.
            var roll = 0.3f * (1 - MathF.Exp(-0.5f * age));
            var q = Quaternion.CreateFromAxisAngle(new Vector3(MathF.Cos(a.side), 0, MathF.Sin(a.side)), roll) * Quaternion.CreateFromAxisAngle(Vector3.UnitY, a.r1 * 97 + age * 0.25f);
            // Pressed flat under a ceiling.
            var size = new Vector3(1 + 0.2f * a.flat, 0.86f - 0.3f * a.flat, 1 + 0.2f * a.flat) * r;
            Put(Cloud, at, Vector3.Transform(Vector3.UnitX, q) * size, Vector3.Transform(Vector3.UnitY, q) * size, Vector3.Transform(Vector3.UnitZ, q) * size, a.color, 0, a.side % 6.28f, age, Heat(at));
        }

        void Show(in Drop a, float left, Vector3 eye)
        {
            var (age, v) = (MathF.Max(0, a.age + left), a.v - Vector3.UnitY * (Gravity * left));
            var at = a.at + a.v * left;
            if (at.Y < 0) return;
            // Thin and tight as it leaves, fatter as the air breaks it up; one right in front of the camera is drawn small.
            var near = MathF.Min(1, 0.12f + Vector3.Distance(at, eye) * 0.3f);
            var r = near * a.r * (a.spray ? 1 : MathF.Min(1, 0.45f + age * 1.1f));
            var fast = v.Length();
            var z = fast > 1e-3f ? v / fast : Vector3.UnitZ;
            var x = Vector3.Normalize(MathF.Abs(z.Y) < 0.95f ? Vector3.Cross(Vector3.UnitY, z) : Vector3.Cross(Vector3.UnitX, z));
            // Drawn out along the way it is going, so a stream has no gaps in it.
            Put(InAir, at, x * r, Vector3.Cross(z, x) * r, z * (r + near * a.r * fast * MathF.Max(0.2f, 0.34f - age * 0.3f)), Water_, 3, 0, age, 0);
        }

        // ---- Fire: a function of the time alone, as in flames.ts ----

        /// The same few numbers in every picture, so they are worked out once.
        static readonly float[] Known = Table();
        const int KnownLumps = 512, KnownDice = 12;
        static float[] Table()
        {
            var to = new float[KnownLumps * KnownDice];
            for (var i = 0; i < to.Length; i++) to[i] = Roll(i / KnownDice, i % KnownDice);
            return to;
        }
        static float Rnd(int i, int k) => i < KnownLumps && k < KnownDice ? Known[i * KnownDice + k] : Roll(i, k);
        static float Roll(int i, int k) { var v = Math.Sin(i * 91.7 + k * 233.1) * 43758.5453; return (float)(v - Math.Floor(v)); }
        static float Cycle(float v) => v - MathF.Floor(v);
        static Vector3 Light(int hex)
        {
            static float L(int c) => c / 255f is var v && v <= 0.04045f ? v / 12.92f : MathF.Pow((v + 0.055f) / 1.055f, 2.4f);
            return new(L(hex >> 16 & 255), L(hex >> 8 & 255), L(hex & 255));
        }
        static readonly Vector3[] Hot = { Light(0xfff3b0), Light(0xffc933), Light(0xff8a12), Light(0xf0480a), Light(0xa81c06) };
        static readonly Vector3 Ember = Light(0xffb52e), Water_ = Light(0xb9dff0);

        // ---- A fire that runs along the ground, and burning hats, tyres and embers: the same fat balls, low and close together ----

        /// `f`: for each bit where it is (3, on the ground) and how high it burns, as fireTrail.ts has it. In the water of the last `Through`.
        public void Trail(float t, ReadOnlySpan<float> f)
        {
            const int each = 5;
            var cuts = wets.AsSpan(wetFrom, wet - wetFrom);
            for (var b = 0; b + 4 <= f.Length; b += 4)
            {
                var (x, floor, z, h) = (f[b], f[b + 1], f[b + 2], f[b + 3]);
                for (var j = 0; j < each; j++)
                {
                    // Its own number for each place, so a flame stays itself while others go out beside it.
                    var i = (int)Math.Floor(x * 41.0 + z * 97.0 + 0.5) * each + j;
                    var k = Cycle(t * (0.9f + Roll(i, 1) * 0.6f) + Roll(i, 2));
                    var at = new Vector3(x + (Roll(i, 3) - 0.5f) * 0.5f + MathF.Sin(t * 3 + i) * 0.07f * k, 0.06f + k * h * 0.95f, z + (Roll(i, 4) - 0.5f) * 0.5f + MathF.Cos(t * 2.6f + i) * 0.07f * k);
                    var dry = cuts.Length > 0 ? 1 - MathF.Min(1, Wet(cuts, at, 1, out _) * 1.8f) : 1;
                    var r = h * (0.46f + 0.3f * Roll(i, 5)) * MathF.Min(1, 0.45f + k * 3) * MathF.Pow(1 - k, 0.7f) * dry;
                    at.Y += floor;
                    var c = MathF.Min(Hot.Length - 1.001f, (0.3f + k * 1.5f) * 3.3f);
                    Fat(at, r, 1.05f + 1.1f * k, i, MathF.Sin(t * 2 + i) * 0.25f * k, Vector3.Lerp(Hot[(int)c], Hot[(int)c + 1], MathF.Floor(c % 1 * 2 + 0.5f) / 2), Roll(i, 6) * 6.28f, t + j);
                }
                if ((b >> 2) % 3 == 0) running.Add(new(x, floor + 0.3f, z, 0.6f * h));
            }
        }
        /// `f`: for each where it is (3), how large, its number, and how much higher than wide (fireWaysView.ts).
        public void Licks(float t, ReadOnlySpan<float> f)
        {
            for (var b = 0; b + 6 <= f.Length; b += 6)
                for (var k = 0; k < 5; k++)
                {
                    var (big, i) = (f[b + 3], (int)f[b + 4] * 5 + k);
                    var u = Cycle(t * 1.9f + Roll(i, 1));
                    var r = big * (0.55f + 0.4f * Roll(i, 2)) * MathF.Pow(1 - u, 0.7f);
                    var at = new Vector3(f[b] + (Roll(i, 3) - 0.5f) * big * 0.5f, f[b + 1] + u * big * f[b + 5], f[b + 2] + (Roll(i, 4) - 0.5f) * big * 0.5f);
                    Fat(at, r, 1 + u, k, 0, Hot[(int)MathF.Min(Hot.Length - 1.001f, 0.8f + u * 4)], Roll(i, 6) * 6.28f, t + k);
                }
        }
        readonly List<Vector4> running = new();
        readonly List<Lump> low = new();
        void Fat(Vector3 at, float r, float high, float turn, float lean, Vector3 tint, float seed, float age)
        {
            if (r < 0.002f) return;
            var (cz, sz, cy, sy) = (MathF.Cos(lean) * r, MathF.Sin(lean) * r, MathF.Cos(turn), MathF.Sin(turn));
            low.Add(Made(at, new(cz * cy, sz, -cz * sy), new Vector3(-sz * cy, cz, sz * sy) * high, new(sy * r, 0, cy * r), tint, 1, seed, age, 0));
        }

        void Flames(in Burning b)
        {
            const int each = 8, embers = 18;
            var (t, size, to, seats) = (b.t, b.size, b.to, b.fire.seats);
            if (size <= 0.01f) return;
            Vector3 tx = new(to.M11, to.M12, to.M13), ty = new(to.M21, to.M22, to.M23), tz = new(to.M31, to.M32, to.M33);
            var cuts = wets.AsSpan(b.cut, b.cuts);
            for (var i = 0; i < seats.Length * each; i++)
            {
                var p = seats[i % seats.Length];
                var k = Cycle(t * (0.75f + Rnd(i, 1) * 0.5f) + Rnd(i, 2));
                var h = p.W * size;
                var pull = 1 - 0.65f * k;
                var r = h * (0.36f + 0.3f * Rnd(i, 5)) * MathF.Min(1, 0.45f + k * 3.2f) * MathF.Pow(1 - k, 0.75f);
                var at = new Vector3(p.X * pull + MathF.Sin(t * 3.1f + i) * 0.1f * k, p.Y + 0.1f * h + k * h * 1.75f, p.Z * pull + MathF.Cos(t * 2.7f + i * 1.7f) * 0.1f * k);
                var high = 1.05f + 1.1f * k;
                var lie = Vector3.Transform(at, to);
                if (cuts.Length > 0 && Wet(cuts, lie, 1.35f, out var away) is var wet && wet > 0)
                {
                    // Water through it: what is in the way goes out, and the rest is thrown to either side.
                    r *= MathF.Max(0, 1 - wet * 2.2f);
                    at.Y *= 1 - 0.5f * wet;
                    lie = Vector3.Transform(at, to) + away * (wet * 0.55f);
                }
                if (r < 0.002f) continue;
                // Leaning a little to its side, and each turned its own way.
                var lean = MathF.Sin(t * 2 + i) * 0.25f * k;
                var (cz, sz, cy, sy) = (MathF.Cos(lean) * r, MathF.Sin(lean) * r, MathF.Cos(i), MathF.Sin(i));
                var f = MathF.Min(Hot.Length - 1.001f, (0.2f + k * 1.25f + MathF.Sqrt(p.X * p.X + p.Z * p.Z) * 0.22f) * 3.4f);
                var tint = Vector3.Lerp(Hot[(int)f], Hot[(int)f + 1], MathF.Floor(f % 1 * 2 + 0.5f) / 2);
                Put(Lick, lie, Way(cz * cy, sz, -cz * sy), Way(-sz * cy * high, cz * high, sz * sy * high), Way(sy * r, 0, cy * r), tint, 1, Rnd(i, 3) * 6.28f, t + i, 0);
            }
            var reach = b.fire.reach;
            for (var i = 0; i < embers; i++)
            {
                var k = Cycle(t * (0.35f + Rnd(i, 7) * 0.4f) + Rnd(i, 8));
                var (a, d) = (Rnd(i, 9) * 6.3f + k * 2, reach * (0.2f + 0.7f * Rnd(i, 10)) + k * 0.3f);
                var at = new Vector3(MathF.Cos(a) * d, 0.3f + k * (1.6f + Rnd(i, 11) * 1.6f) * MathF.Min(1.3f, size), MathF.Sin(a) * d);
                var r = 0.028f * (1 - k) * MathF.Min(1, size) * MathF.Min(1, k * 10);
                if (r < 0.001f) continue;
                Put(Ball, Vector3.Transform(at, to), Vector3.UnitX * r * 0.6f, Vector3.UnitY * r * 1.2f, Vector3.UnitZ * r * 0.6f, Ember, 1, 0, 0, 0);
            }
            var wide = reach * (tx.Length() + tz.Length()) * 0.5f;
            warm.Add(new(Vector3.Transform(new Vector3(0, 0.5f * size, 0), to), MathF.Max(0.3f, wide) * MathF.Min(1.3f, size)));

            Vector3 Way(float x, float y, float z) => tx * x + ty * y + tz * z;
        }

        // ---- What comes out of a gun ----

        bool muzzlesSeen;
        public int Muzzles => muzzles.Count;
        public void SeenMuzzles() => muzzlesSeen = true;
        /// `gun`: 0 a pistol, 1 a rifle, 2 a shotgun. The dice come from the shot, so a friend sees the same flame.
        public void Shot(Vector3 at, Vector3 way, int gun, float dice)
        {
            if (way.LengthSquared() < 1e-6f) return;
            way = Vector3.Normalize(way);
            var size = gun == 0 ? 0.3f : gun == 1 ? 0.4f : 0.52f;
            // Held against a wall, the flame is as long as there is room.
            if (place.Stopped(at, at + way * size, out var hit, out _)) size = MathF.Max(0.05f, Vector3.Distance(at, hit) * 0.95f);
            if (muzzles.Count >= 16) muzzles.RemoveAt(0);
            muzzles.Add(new Muzzle { at = at, way = way, size = size, seed = dice, life = gun == 2 ? 0.08f : 0.06f, tongues = gun == 0 ? 5 : gun == 1 ? 4 : 6, wide = gun == 0 });
        }
        /// Gone after a few hundredths of a second, but never before it was in one picture.
        public int StepShots(float dt)
        {
            for (var i = muzzles.Count - 1; i >= 0; i--)
            {
                var m = muzzles[i];
                m.age += dt;
                if (m.age >= m.life && (m.shown || m.age > 0.3f)) muzzles.RemoveAt(i); else muzzles[i] = m;
            }
            return muzzles.Count;
        }

        /// A long tongue ahead with a pale heart, and shorter ones to the sides: a ragged star when seen from the front.
        void Blast(Muzzle m)
        {
            var k = MathF.Min(0.7f, m.age / m.life);
            var grow = MathF.Min(1, 0.7f + k * 1.2f) * (1 - k * k);
            var side = Vector3.Normalize(MathF.Abs(m.way.Y) < 0.95f ? Vector3.Cross(Vector3.UnitY, m.way) : Vector3.Cross(Vector3.UnitX, m.way));
            var up = Vector3.Cross(m.way, side);
            void Tongue(Vector3 way, float from, float length, float wide, Vector3 color, float seed)
            {
                var x = Vector3.Normalize(Vector3.Cross(way, MathF.Abs(Vector3.Dot(way, side)) < 0.9f ? side : up));
                // The shape reaches from -0.5 to 0.875.
                Put(Lick, m.at + way * (from + length * 0.36f), x * wide, way * (length / 1.375f), Vector3.Cross(x, way) * wide, color, 1, seed, m.seed, 0);
            }
            var s = m.size * grow;
            Tongue(m.way, 0, s, s * 0.42f, Hot[1], m.seed);
            // The heart sticks out of it on every side at the barrel, and stays inside further out.
            Tongue(m.way, -0.02f * s, s * 0.62f, s * (m.wide ? 0.62f : 0.46f), Hot[0], m.seed + 2);
            for (var i = 0; i < m.tongues; i++)
            {
                var a = (i + 0.7f * Rnd(i, m.tongues + (int)(m.seed * 9))) / m.tongues * 6.283f + m.seed;
                var out_ = side * MathF.Cos(a) + up * MathF.Sin(a);
                // A pistol is held right in front of the camera and hides what goes straight ahead, so its star is wider.
                var (ahead, far) = m.wide ? (0.4f, 0.42f) : (0.75f, 0.42f);
                Tongue(Vector3.Normalize(out_ + m.way * ahead), 0.04f * s, s * (far + 0.25f * Rnd(i, 4)), s * (m.wide ? 0.2f : 0.17f), i % 2 == 0 ? Hot[2] : Hot[3], m.seed + i);
            }
        }

        /// For the checks: where everything in this pool is, and how large it looks.
        public List<Vector4> All(int pool)
        {
            var p = pools[pool];
            var to = new List<Vector4>();
            for (var i = 0; i < p.many; i++) to.Add(p.puffs != null ? new(p.puffs[i].at, Size(p.puffs[i], 0)) : new(p.drops[i].at, p.drops[i].r));
            return to;
        }
    }
}
