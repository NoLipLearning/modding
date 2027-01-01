using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using Newtonsoft.Json;
using PaidLeave.Three;
using Mesh = PaidLeave.Three.Mesh;

/// Writes a C# scene down as it stands, for show.mjs to draw in a browser: every visible shape with its corners in the world.
public static class Scene
{
    static double[] Rgb(Color c) => c == null ? null : new[] { c.r, c.g, c.b };
    static string B64(float[] a) { var b = new byte[a.Length * 4]; Buffer.BlockCopy(a, 0, b, 0, b.Length); return Convert.ToBase64String(b); }
    static string B64(int[] a) { var b = new byte[a.Length * 4]; Buffer.BlockCopy(a, 0, b, 0, b.Length); return Convert.ToBase64String(b); }

    static void World(Mesh m, float[] p, float[] n)
    {
        var (at, normal) = (m.geometry.GetAttribute("position"), m.geometry.GetAttribute("normal"));
        var sk = m as SkinnedMesh;
        BufferAttribute si = m.geometry.GetAttribute("skinIndex"), sw = m.geometry.GetAttribute("skinWeight");
        Matrix4[] bones = null;
        Matrix4 back = null;
        if (sk?.skeleton != null && si != null)
        {
            back = sk.Unbind().Clone();
            bones = sk.skeleton.bones.Select((b, i) => b.matrixWorld.Clone().Multiply(sk.skeleton.boneInverses[i])).ToArray();
        }
        var v = new Vector3(); var q = new Vector3(); var sum = new Vector3();
        for (var i = 0; i < at.count; i++)
            foreach (var way in new[] { 0, 1 })
            {
                var list = way == 0 ? at : normal;
                if (list == null) continue;
                v.FromBufferAttribute(list, i);
                void Turn(Vector3 w, Matrix4 by) { if (way == 0) w.ApplyMatrix4(by); else { var e = by.elements; double x = w.x, y = w.y, z = w.z; w.Set(e[0] * x + e[4] * y + e[8] * z, e[1] * x + e[5] * y + e[9] * z, e[2] * x + e[6] * y + e[10] * z); } }
                if (bones != null)
                {
                    Turn(v, sk.bindMatrix);
                    sum.Set(0, 0, 0);
                    for (var k = 0; k < 4; k++)
                    {
                        double w = sw.array[i * 4 + k];
                        if (w == 0) continue;
                        q.Copy(v); Turn(q, bones[(int)si.array[i * 4 + k]]);
                        sum.AddScaledVector(q, w);
                    }
                    v.Copy(sum); Turn(v, back);
                }
                Turn(v, m.matrixWorld);
                if (way == 1) v.Normalize();
                var to = way == 0 ? p : n;
                (to[i * 3], to[i * 3 + 1], to[i * 3 + 2]) = ((float)v.x, (float)v.y, (float)v.z);
            }
    }

    public static void Write(Object3D root, double[] eye, double[] to, double fov, int w, int h, string file)
    {
        root.UpdateMatrixWorld(true);
        var meshes = new List<object>();
        var pages = new Dictionary<int, object>();
        root.TraverseVisible(o =>
        {
            if (!(o is Mesh m) || m is Points || m is Line || m is LineSegments || m.geometry?.GetAttribute("position") == null) return;
            var g = m.geometry;
            var count = g.GetAttribute("position").count;
            var (p, n) = (new float[count * 3], new float[count * 3]);
            World(m, p, n);
            var mats = m.All();
            var parts = m.materials != null ? g.groups.Select(x => (x.start, x.count, x.materialIndex)).ToList() : new List<(int start, int count, int)> { (0, int.MaxValue, 0) };
            foreach (var (start, many, which) in parts)
            {
                var mat = mats[which];
                if (mat == null || !mat.visible) continue;
                var index = g.index?.array ?? Enumerable.Range(0, count).ToArray();
                var last = (int)Math.Min((long)start + many, Math.Min(index.Length, g.drawCount));
                var page = mat.map?.source?.canvas;
                if (page != null && !pages.ContainsKey(page.id)) pages[page.id] = new { w = page.width, h = page.height, orders = page.orders };
                meshes.Add(new
                {
                    p = B64(p), n = g.GetAttribute("normal") != null ? B64(n) : null, i = B64(index.Skip(start).Take(last - start).ToArray()),
                    c = mat.vertexColors && g.GetAttribute("color") != null ? B64(g.GetAttribute("color").array) : null, cs = g.GetAttribute("color")?.itemSize ?? 3,
                    uv = page != null ? B64(g.GetAttribute("uv").array) : null, page = page?.id, rep = new[] { mat.map?.repeat.x ?? 1, mat.map?.repeat.y ?? 1 },
                    color = Rgb(mat.color), glow = Rgb(mat.emissive), lit = mat.emissiveIntensity, self = mat.self, op = mat.transparent ? mat.opacity : 1, clear = mat.transparent,
                    side = (int)mat.side, flat = mat.flatShading, basic = mat is MeshBasicMaterial, body = (mat as PersonPaint)?.body == true, shadow = m.castShadow, order = m.renderOrder,
                });
            }
        });
        File.WriteAllText(file, JsonConvert.SerializeObject(new { eye, to, fov, w, h, meshes, pages, words = Page.Words, names = Enum.GetNames(typeof(Page).GetNestedType("Do", System.Reflection.BindingFlags.NonPublic)) }));
    }
}
