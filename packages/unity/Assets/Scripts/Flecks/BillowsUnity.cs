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
        readonly Billows billows;
        readonly Material paint;
        readonly Mesh[] shapes;
        readonly List<MaterialPropertyBlock> blocks = new();
        readonly Vector4[][] rows = { new Vector4[Batch], new Vector4[Batch], new Vector4[Batch], new Vector4[Batch], new Vector4[Batch] };
        static readonly int[] Rows = { Shader.PropertyToID("_RowX"), Shader.PropertyToID("_RowY"), Shader.PropertyToID("_RowZ"), Shader.PropertyToID("_Tint"), Shader.PropertyToID("_More") };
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
            billows = new Billows(place);
            paint = new Material(Shader.Find("PaidLeave/Billow")) { name = "Billows" };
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
        public void Seen(int pool) => billows.Seen(pool);
        public void Burn(int seats, double t, double size, object to, object water) => billows.Burn(seats, (float)t, (float)size, Read(to), Read(water));
        public int StepSmoke(int pool, double dt, object fresh, object water)
        {
            var from = Stopwatch.GetTimestamp();
            var n = billows.StepSmoke(pool, (float)dt, Read(fresh), Read(water));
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
        public void SeenMuzzles() => billows.SeenMuzzles();
        /// `into`: first how many came down, then four numbers for each.
        public int StepWater(int pool, double dt, object fresh, object into)
        {
            var from = Stopwatch.GetTimestamp();
            landed.Clear();
            landed.Add(0);
            var n = billows.StepWater(pool, (float)dt, Read(fresh), landed);
            var to = (ITypedArray<float>)into;
            var many = Math.Min(landed.Count - 1, (int)to.Length - 1) / 4;
            landed[0] = many;
            to.Write(landed.ToArray(), 0, (ulong)(many * 4 + 1), 0);
            time += (Stopwatch.GetTimestamp() - from) * 1000d / Stopwatch.Frequency;
            return n;
        }

        // ---- One picture ----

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
                        rows[0][k] = As(l.x); rows[1][k] = As(l.y); rows[2][k] = As(l.z); rows[3][k] = As(l.color); rows[4][k] = As(l.more);
                    }
                    if (block == blocks.Count) blocks.Add(new MaterialPropertyBlock());
                    var b = blocks[block++];
                    for (var r = 0; r < rows.Length; r++) b.SetVectorArray(Rows[r], rows[r]);
                    Graphics.RenderMesh(new RenderParams(paint) { matProps = b, shadowCastingMode = ShadowCastingMode.Off, receiveShadows = true, worldBounds = Anywhere }, shapes[s], 0, Matrix4x4.identity);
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
        }
    }
}
