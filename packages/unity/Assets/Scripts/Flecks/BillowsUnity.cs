using System;
using System.Collections.Generic;
using System.Diagnostics;
using Microsoft.ClearScript.JavaScript;
using UnityEngine;
using UnityEngine.Rendering;
using V3 = System.Numerics.Vector3;

namespace PaidLeave
{
    /// Draws Billows.cs: up to 64 lumps of one shape in one go, instead of one by one. FlecksUnity owns it, and bridge/billows.ts
    /// calls it as `hosts.flecks.Billows`.
    public sealed class BillowsUnity : IDisposable
    {
        const int Batch = 64;
        public readonly Billows billows;
        readonly Flecks place;
        readonly Material paint, wet;
        readonly Mesh[] shapes;
        readonly List<MaterialPropertyBlock> blocks = new();
        readonly Vector4[] rows = new Vector4[Batch * 5];
        static readonly int Rows = Shader.PropertyToID("_Lumps");
        /// Shared with bridge/billows.ts for as long as the game runs. Handing over a new list in every picture left thousands of
        /// them a second for the garbage collector, and it stops the game to clear them.
        ITypedArray<float> given, back, shown;
        float[] fresh = Array.Empty<float>(), picture = Array.Empty<float>(), down = Array.Empty<float>();
        static readonly Bounds Anywhere = new(Vector3.zero, Vector3.one * 2000);
        readonly List<float> landed = new();
        double time, spent, worst;
        int busy, most;
        public string Told => $"BILLOWS {busy} pictures with smoke, fire or water, {(busy > 0 ? spent / busy : 0):0.000} ms each, worst {worst:0.00}, at most {most} lumps";

        /// Not with --old-flash: then a shot only lights up what is around it, as in the browser.
        public bool Muzzles { get; }

        public BillowsUnity(Flecks place, bool muzzles = true)
        {
            Muzzles = muzzles;
            this.place = place;
            billows = new Billows(place);
            paint = new Material(Shader.Find("PaidLeave/Billow")) { name = "Billows" };
            // Water in the air is seen through, and leaves no depth: so the lens draws no ink round every drop of it.
            wet = new Material(paint) { name = "Water in the air", renderQueue = (int)RenderQueue.Transparent - 50 };
            wet.SetFloat("_Src", (float)BlendMode.SrcAlpha);
            wet.SetFloat("_Dst", (float)BlendMode.OneMinusSrcAlpha);
            wet.SetFloat("_ZWrite", 0);
            shapes = Array.ConvertAll(BillowShapes.All(), s => Many(s.at, s.n, s.ball, s.ix));
        }

        /// The shape 64 times over, each corner with the number of its lump.
        static Mesh Many(V3[] at, V3[] n, float[] ball, int[] ix)
        {
            var (v, m, uv, all) = (new Vector3[at.Length * Batch], new Vector3[at.Length * Batch], new Vector2[at.Length * Batch], new int[ix.Length * Batch]);
            for (var k = 0; k < Batch; k++)
            {
                for (var i = 0; i < at.Length; i++)
                    (v[k * at.Length + i], m[k * at.Length + i], uv[k * at.Length + i]) = (new(at[i].X, at[i].Y, at[i].Z), new(n[i].X, n[i].Y, n[i].Z), new(k, ball[i]));
                for (var i = 0; i < ix.Length; i++) all[k * ix.Length + i] = ix[i] + k * at.Length;
            }
            var to = new Mesh { name = "Billows", indexFormat = IndexFormat.UInt32, vertices = v, normals = m, uv = uv };
            to.SetTriangles(all, 0, false);
            to.bounds = Anywhere;
            to.UploadMeshData(true);
            return to;
        }

        // ---- What bridge/billows.ts calls ----

        static float[] Read(object a) => (a as ITypedArray<float>)?.ToArray();
        public int Smoke(int max) => billows.Smoke(max);
        public int Water(int max) => billows.Water(max);
        public int Seats(object seats) => billows.Seats(Read(seats));
        public void Clear(int pool) => billows.Clear(pool);
        /// `given`: what is new, before each step. `back`: what came down. `shown`: what is in the picture, first how many numbers.
        public void Share(object given, object back, object shown)
        {
            (this.given, this.back, this.shown) = ((ITypedArray<float>)given, (ITypedArray<float>)back, (ITypedArray<float>)shown);
            (fresh, down, picture) = (new float[this.given.Length], new float[this.back.Length], new float[this.shown.Length]);
        }
        public int StepSmoke(int pool, double dt, int many, int water)
        {
            var from = Stopwatch.GetTimestamp();
            if (many + water > 0) given.Read(0, (ulong)(many + water), fresh, 0);
            var n = billows.StepSmoke(pool, (float)dt, fresh.AsSpan(0, many), fresh.AsSpan(many, water));
            time += (Stopwatch.GetTimestamp() - from) * 1000d / Stopwatch.Frequency;
            return n;
        }
        /// `about`: where (3), which way (3), which gun, the dice.
        public void Shot(object about)
        {
            var f = Read(about);
            billows.Shot(new(f[0], f[1], f[2]), new(f[3], f[4], f[5]), (int)f[6], f[7]);
        }
        public int StepShots(double dt) => billows.StepShots((float)dt);
        /// `back`: first how many came down, then four numbers for each.
        public int StepWater(int pool, double dt, int many)
        {
            var from = Stopwatch.GetTimestamp();
            landed.Clear();
            if (many > 0) given.Read(0, (ulong)many, fresh, 0);
            var n = billows.StepWater(pool, (float)dt, fresh.AsSpan(0, many), landed);
            var came = Math.Min(landed.Count, down.Length - 1) / 4;
            down[0] = came;
            landed.CopyTo(0, down, 1, came * 4);
            back.Write(down, 0, (ulong)(came * 4 + 1), 0);
            time += (Stopwatch.GetTimestamp() - from) * 1000d / Stopwatch.Frequency;
            return n;
        }

        /// `thrown`: seven numbers a thing (Flecks.Flights). `into`: the script's own list, filled once for a wreck and then kept there.
        public void Flights(object thrown, object floor, object into)
        {
            var to = (ITypedArray<float>)into;
            var all = new float[to.Length];
            place.Flights(Read(thrown), Read(floor), all);
            to.Write(all, 0, to.Length, 0);
        }
        /// Pepper spray and powder: twelve numbers, as Flecks.Spray takes them, and how thick.
        public void Spray(double seed, object about)
        {
            var f = Read(about);
            place.Spray((uint)seed, new(f[0], f[1], f[2]), new(f[3], f[4], f[5]), new(f[6], f[7], f[8]), f[9], f[10], new(f[11], f[12], f[13]), f[14], f[15] > 0);
        }
        public void StepSpray(double dt) => place.StepSpray((float)dt);
        public void ClearSpray() => place.ClearSpray();

        // Torn lumps (Gobs.cs): `Gob` takes the numbers in `given`, and the asks go into `back`.
        public void Gobs(int max) => billows.Gobs.Room(max);
        public void ClearGobs() => billows.Gobs.Clear();
        public void Gob(object floor)
        {
            given.Read(0, PaidLeave.Gobs.Numbers, fresh, 0);
            billows.Gobs.Throw(fresh.AsSpan(0, PaidLeave.Gobs.Numbers), Read(floor));
        }
        /// `one`: only that lump, all of its way; -1 for all of them. Says how many still move.
        public int StepGobs(double dt, int one)
        {
            var from = Stopwatch.GetTimestamp();
            billows.Gobs.Step((float)dt, down, one);
            back.Write(down, 0, (ulong)(1 + (int)down[0] * PaidLeave.Gobs.Asks), 0);
            time += (Stopwatch.GetTimestamp() - from) * 1000d / Stopwatch.Frequency;
            return billows.Gobs.Moving;
        }
        public void AnswerGob(int i, bool sticks, double x, double z) => billows.Gobs.Answer(i, sticks, (float)x, (float)z);

        /// How much of the way from the first place to the second is free, from 0 to 1.
        public double Free(double ax, double ay, double az, double bx, double by, double bz)
        {
            V3 a = new((float)ax, (float)ay, (float)az), b = new((float)bx, (float)by, (float)bz);
            return place.StoppedFar(a, b, out var at, out _) ? V3.Distance(a, at) / Math.Max(1e-4f, V3.Distance(a, b)) : 1;
        }

        // ---- One picture ----

        /// What the bridge wrote down since the last picture: 1 a pool that is in it, 2 the flames out of guns, 3 water (how many numbers,
        /// then they), 4 a fire (which seats, its time, its size, and the sixteen numbers of where it lies).
        public void Take()
        {
            if (shown == null) return;
            shown.Read(0, 1, picture, 0);
            var n = (int)picture[0];
            if (n == 0) return;
            shown.Read(1, (ulong)n, picture, 0);
            shown[0] = 0;
            for (var i = 0; i < n;)
                switch ((int)picture[i++])
                {
                    case 1: billows.Seen((int)picture[i++]); break;
                    case 2: billows.SeenMuzzles(); break;
                    case 3: var w = (int)picture[i++]; billows.Through(picture.AsSpan(i, w)); i += w; break;
                    case 4: billows.Burn((int)picture[i], picture[i + 1], picture[i + 2], picture.AsSpan(i + 3, 16)); i += 19; break;
                    // Clouds worked out from the time alone: how many, then their numbers.
                    case 5: for (var many = (int)picture[i++]; many > 0; many--, i += Billows.HazeNumbers) billows.Lie(picture.AsSpan(i, Billows.HazeNumbers)); break;
                    case 6: place.Rain(picture[i++]); break;
                    case 7: billows.SeenGobs(); break;
                    // A fire that runs along the ground, and burning hats, tyres and embers: the time, how many numbers, then they.
                    case 8: { var l = (int)picture[i + 1]; billows.Trail(picture[i], picture.AsSpan(i + 2, l)); i += 2 + l; break; }
                    case 9: { var l = (int)picture[i + 1]; billows.Licks(picture[i], picture.AsSpan(i + 2, l)); i += 2 + l; break; }
                    default: return;
                }
        }

        public void Draw(Camera eye)
        {
            var from = Stopwatch.GetTimestamp();
            var at = eye.transform.position;
            var all = billows.Draw(new V3(-at.x, at.y, at.z));
            var block = 0;
            for (var s = 0; s < Billows.Shapes && all > 0; s++)
                for (var i = 0; i < billows.Many[s]; i += Batch)
                {
                    var n = Math.Min(Batch, billows.Many[s] - i);
                    for (var k = 0; k < Batch; k++)
                    {
                        // The rest of the last batch has no size at all.
                        var l = k < n ? billows.Lumps[s][i + k] : default;
                        var r = k * 5;
                        rows[r] = As(l.x); rows[r + 1] = As(l.y); rows[r + 2] = As(l.z); rows[r + 3] = As(l.color); rows[r + 4] = As(l.more);
                    }
                    if (block == blocks.Count) blocks.Add(new MaterialPropertyBlock());
                    var b = blocks[block++];
                    b.SetVectorArray(Rows, rows);
                    Graphics.RenderMesh(new RenderParams(s == Billows.InAir ? wet : paint) { matProps = b, shadowCastingMode = ShadowCastingMode.Off, receiveShadows = true, worldBounds = Anywhere }, shapes[s], 0, Matrix4x4.identity);
                }
            time += (Stopwatch.GetTimestamp() - from) * 1000d / Stopwatch.Frequency;
            if (all > 0) { busy++; spent += time; worst = Math.Max(worst, time); most = Math.Max(most, all); }
            time = 0;

            static Vector4 As(System.Numerics.Vector4 v) => new(v.X, v.Y, v.Z, v.W);
        }

        public void Dispose()
        {
            foreach (var m in shapes) UnityEngine.Object.Destroy(m);
            UnityEngine.Object.Destroy(paint);
            UnityEngine.Object.Destroy(wet);
        }
    }
}
