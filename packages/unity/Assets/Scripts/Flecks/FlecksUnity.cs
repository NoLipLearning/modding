using System;
using System.Diagnostics;
using Microsoft.ClearScript.JavaScript;
using UnityEngine;
using UnityEngine.Rendering;
using V3 = System.Numerics.Vector3;

namespace PaidLeave
{
    /// Draws Flecks.cs: all the pieces in one go and everything in the air in another, instead of one by one. The game's own
    /// drawing code calls it as `hosts.flecks` (bridge/flecks.ts); --old-flecks leaves it out, to compare.
    public sealed class FlecksUnity : IDisposable
    {
        readonly Flecks flecks = new();
        /// What is drawn here, for blood and wounds without TypeScript between (`flecks` of People/Wounds/Gore.cs). One of the two fills it, never both.
        public Flecks Flecks => flecks;
        readonly Mesh pieces, air;
        readonly Material solid, cloud;
        static readonly Bounds Anywhere = new(Vector3.zero, Vector3.one * 2000);
        int corners, pictures, busy;
        double spent, worst, time;
        /// Smoke, fire and water: bridge/billows.ts. Null with --old-billows.
        public BillowsUnity Billows { get; }
        public string Told => (Billows == null ? "" : Billows.Told + "\n") + $"FLECKS {flecks.Count} pieces, {busy} of {pictures} pictures with something moving, {(busy > 0 ? spent / busy : 0):0.000} ms each, worst {worst:0.00}";

        public FlecksUnity(Shader paint, bool withBillows = true, bool withMuzzles = true)
        {
            if (withBillows) Billows = new BillowsUnity(flecks, withMuzzles);
            pieces = Made("Pieces", new VertexAttributeDescriptor(VertexAttribute.Position), new VertexAttributeDescriptor(VertexAttribute.Normal), new VertexAttributeDescriptor(VertexAttribute.Color, VertexAttributeFormat.Float32, 4));
            air = Made("In the air", new VertexAttributeDescriptor(VertexAttribute.Position), new VertexAttributeDescriptor(VertexAttribute.Color, VertexAttributeFormat.Float32, 4), new VertexAttributeDescriptor(VertexAttribute.TexCoord0, VertexAttributeFormat.Float32, 4), new VertexAttributeDescriptor(VertexAttribute.TexCoord1, VertexAttributeFormat.Float32, 1));
            const int most = Flecks.Pieces * Flecks.PieceCorners, quads = Flecks.AirQuads;
            var ix = new uint[most];
            for (var i = 0u; i < most; i++) ix[i] = i;
            pieces.SetIndexBufferParams(most, IndexFormat.UInt32);
            pieces.SetIndexBufferData(ix, 0, 0, most);
            ix = new uint[quads * 6];
            for (var i = 0u; i < quads; i++) (ix[i * 6], ix[i * 6 + 1], ix[i * 6 + 2], ix[i * 6 + 3], ix[i * 6 + 4], ix[i * 6 + 5]) = (i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
            air.SetIndexBufferParams(quads * 6, IndexFormat.UInt32);
            air.SetIndexBufferData(ix, 0, 0, quads * 6);

            // Painted like everything else: its own colour in three steps of light, every side flat.
            solid = new Material(paint) { name = "Pieces" };
            solid.SetFloat("_Flat", 1);
            solid.SetFloat("_Cull", 0);
            cloud = new Material(Shader.Find("PaidLeave/Cloud")) { name = "In the air" };

            static Mesh Made(string name, params VertexAttributeDescriptor[] what)
            {
                var m = new Mesh { name = name, bounds = Anywhere };
                m.MarkDynamic();
                m.SetVertexBufferParams(name == "Pieces" ? Flecks.Pieces * Flecks.PieceCorners : Flecks.AirQuads * 4, what);
                return m;
            }
        }

        static float[] Read(object a) => (a as ITypedArray<float>)?.ToArray();
        static V3 At(float[] f, int i) => new(f[i], f[i + 1], f[i + 2]);

        // ---- What bridge/flecks.ts calls ----

        public void Place(object boxes) => flecks.Place(Read(boxes));
        /// `about`: where (3), which way the surface looks (3), how many, how fast, how large, and 1 if it is watched.
        public void Hit(double seed, object about, int what, object colours, object pane, object floor)
        {
            var f = Read(about);
            flecks.Hit((uint)seed, At(f, 0), At(f, 3), (int)f[6], f[7], f[8], f[9] > 0, what, Read(colours), Read(pane), Read(floor));
        }
        public void Dust(double seed, object about)
        {
            var f = Read(about);
            flecks.Dust((uint)seed, At(f, 0), At(f, 3), (int)f[6], At(f, 7));
        }
        /// `about`: where (3), which way (3), how many, how fast, its colour (3).
        public void Blood(double seed, object about, object floor)
        {
            var f = Read(about);
            flecks.Blood((uint)seed, At(f, 0), At(f, 3), (int)f[6], f[7], At(f, 8), Read(floor));
        }
        /// Copies what came down into the script's own list and says how many numbers that is.
        public int Landed(object into)
        {
            var from = flecks.Landed();
            var to = (ITypedArray<float>)into;
            var n = Math.Min(from.Length, (int)to.Length);
            if (n > 0) to.Write(from, 0, (ulong)n, 0);
            return n;
        }
        public void Reset() => flecks.Reset();
        public int Count() => flecks.Count;
        public void Step(double dt)
        {
            var from = Stopwatch.GetTimestamp();
            flecks.Step((float)dt);
            time += (Stopwatch.GetTimestamp() - from) * 1000d / Stopwatch.Frequency;
        }

        // ---- One picture ----

        const MeshUpdateFlags Quiet = MeshUpdateFlags.DontRecalculateBounds | MeshUpdateFlags.DontValidateIndices | MeshUpdateFlags.DontNotifyMeshUsers;

        /// After the stage has put the eye where it belongs.
        public void Draw(Camera eye)
        {
            var from = Stopwatch.GetTimestamp();
            // First what the game's own code put in this picture: the rain lies in the same list as the dust.
            Billows?.Take();
            var moving = flecks.Changed || flecks.Airy;
            if (flecks.Changed)
            {
                corners = flecks.DrawPieces();
                if (corners > 0) pieces.SetVertexBufferData(flecks.PieceMesh, 0, 0, corners * Flecks.PieceNumbers, 0, Quiet);
                pieces.SetSubMesh(0, new SubMeshDescriptor(0, corners) { bounds = Anywhere }, Quiet);
            }
            if (corners > 0) Graphics.RenderMesh(new RenderParams(solid) { shadowCastingMode = ShadowCastingMode.On, receiveShadows = true, worldBounds = Anywhere }, pieces, 0, Matrix4x4.identity);
            if (flecks.Airy)
            {
                static V3 N(Vector3 v) => new(v.x, v.y, v.z);
                var t = eye.transform;
                var n = flecks.DrawAir(N(t.position), N(t.right), N(t.up));
                if (n > 0)
                {
                    air.SetVertexBufferData(flecks.AirMesh, 0, 0, n * Flecks.AirNumbers, 0, Quiet);
                    air.SetSubMesh(0, new SubMeshDescriptor(0, n / 4 * 6) { bounds = Anywhere }, Quiet);
                    Graphics.RenderMesh(new RenderParams(cloud) { shadowCastingMode = ShadowCastingMode.Off, receiveShadows = true, worldBounds = Anywhere }, air, 0, Matrix4x4.identity);
                }
            }
            pictures++;
            time += (Stopwatch.GetTimestamp() - from) * 1000d / Stopwatch.Frequency;
            if (moving) { busy++; spent += time; worst = Math.Max(worst, time); }
            time = 0;
            Billows?.Draw(eye);
        }

        public void Dispose()
        {
            Billows?.Dispose();
            foreach (var x in new UnityEngine.Object[] { pieces, air, solid, cloud }) UnityEngine.Object.Destroy(x);
        }
    }
}
