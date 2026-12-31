using System;
using System.Diagnostics;
using UnityEngine;
using UnityEngine.Rendering;

namespace PaidLeave
{
    /// Draws the water on the ground (WaterHost.cs): one glossy sheet for each, with the round lumpy edge the browser gives it. Through the
    /// stage it had no edge at all: every cell of the square was water, however dry.
    public sealed class WaterUnity : WaterHost, IDisposable
    {
        sealed class Sheet { public Mesh mesh; public Texture2D depths; public Material paint; }
        Sheet[] sheets = Array.Empty<Sheet>();
        Vector3[] at = Array.Empty<Vector3>(), n = Array.Empty<Vector3>();
        static readonly Bounds Anywhere = new(Vector3.zero, Vector3.one * 2000);
        const MeshUpdateFlags Quiet = MeshUpdateFlags.DontRecalculateBounds | MeshUpdateFlags.DontValidateIndices;
        double spent, worst;
        int busy;
        public string Told => $"WATER {pools.Count} pools, {busy} new surfaces, {(busy > 0 ? spent / busy : 0):0.000} ms each, worst {worst:0.00}";

        Sheet Make(Pool p)
        {
            var s = p.surface;
            var size = s.Depths.Length;
            var mesh = new Mesh { name = "Water", bounds = Anywhere };
            mesh.MarkDynamic();
            mesh.vertices = new Vector3[size];
            // Left and right are swapped in Unity: so is which side of a triangle is its front.
            var uv = new Vector2[size];
            for (var i = 0; i < size; i++) uv[i] = new(s.CellAt[2 * i], s.CellAt[2 * i + 1]);
            mesh.uv = uv;
            var ix = (int[])s.Indices.Clone();
            for (var i = 0; i < ix.Length; i += 3) (ix[i + 1], ix[i + 2]) = (ix[i + 2], ix[i + 1]);
            mesh.SetTriangles(ix, 0, false);
            mesh.bounds = Anywhere;
            var depths = new Texture2D(p.grid.N, p.grid.N, TextureFormat.RHalf, false, true) { name = "Water depths", filterMode = FilterMode.Bilinear, wrapMode = TextureWrapMode.Clamp };
            var paint = new Material(Shader.Find("PaidLeave/Water")) { name = "Water" };
            paint.SetVector("_Colour", new Vector4(p.color[0], p.color[1], p.color[2], 1));
            paint.SetTexture("_PdDepths", depths);
            paint.SetFloat("_Cells", p.grid.N);
            return new Sheet { mesh = mesh, depths = depths, paint = paint };
        }

        /// After the stage, which says what is in the picture.
        public void Draw()
        {
            if (sheets.Length < pools.Count) Array.Resize(ref sheets, pools.Count);
            for (var i = 0; i < pools.Count; i++)
            {
                var p = pools[i];
                if (!p.seen) continue;
                p.seen = false;
                if (p.surface == null || !p.surface.Visible) continue;
                var sheet = sheets[i] ??= Make(p);
                if (p.fresh)
                {
                    var from = Stopwatch.GetTimestamp();
                    p.fresh = false;
                    var (s, size) = (p.surface, p.surface.Depths.Length);
                    if (at.Length < size) (at, n) = (new Vector3[size], new Vector3[size]);
                    for (var c = 0; c < size; c++)
                    {
                        at[c] = new(-s.Position[3 * c], s.Position[3 * c + 1], s.Position[3 * c + 2]);
                        n[c] = new(-s.Normal[3 * c], s.Normal[3 * c + 1], s.Normal[3 * c + 2]);
                    }
                    sheet.mesh.SetVertices(at, 0, size, Quiet);
                    sheet.mesh.SetNormals(n, 0, size, Quiet);
                    sheet.depths.SetPixelData(s.Depths, 0);
                    sheet.depths.Apply(false);
                    var ms = (Stopwatch.GetTimestamp() - from) * 1000d / Stopwatch.Frequency;
                    busy++;
                    spent += ms;
                    worst = Math.Max(worst, ms);
                }
                var m = Matrix4x4.identity;
                for (var k = 0; k < 16; k++) m[k] = (float)p.at[k];
                // The same place seen in Unity's mirror: the first row and the first column change sign.
                for (var k = 1; k < 4; k++) (m[0, k], m[k, 0]) = (-m[0, k], -m[k, 0]);
                Graphics.RenderMesh(new RenderParams(sheet.paint) { shadowCastingMode = ShadowCastingMode.Off, receiveShadows = true, worldBounds = Anywhere }, sheet.mesh, 0, m);
            }
        }

        public void Dispose()
        {
            foreach (var s in sheets)
                if (s != null) foreach (var x in new UnityEngine.Object[] { s.mesh, s.depths, s.paint }) UnityEngine.Object.Destroy(x);
        }
    }
}
