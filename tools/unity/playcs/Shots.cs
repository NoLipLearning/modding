// Pictures of a scene without Unity: every triangle near the middle of it as it stands, written down for shots.mjs to draw.
using System;
using System.Collections.Generic;
using System.IO;
using PaidLeave.Three;

static class Shots
{
    /// `middle`: nothing further from it than `far` is written.
    public static void Write(string file, Object3D scene, Object3D camera, double fov, Vector3 middle, double far)
    {
        scene.UpdateMatrixWorld(true);
        camera.UpdateWorldMatrix(true, false);
        using var to = new BinaryWriter(File.Create(file));
        foreach (var e in camera.matrixWorld.elements) to.Write((float)e);
        to.Write((float)fov);
        var (a, v) = (new Vector3[3], new Vector3());
        for (var i = 0; i < 3; i++) a[i] = new Vector3();
        void Shape(Mesh m, Matrix4 world, Color tint)
        {
            var g = m.geometry?.instead ?? m.geometry;
            var p = g?.GetAttribute("position");
            if (p == null) return;
            var c = g.GetAttribute("color");
            var paint = m.All()[0];
            if (paint == null || paint.transparent && paint.opacity < 0.5 || paint is ShaderMaterial) return;
            var flat = paint.color ?? new Color(0x888888);
            var index = g.index;
            var n = index != null ? index.count : p.count;
            var skin = m as SkinnedMesh;
            Matrix4[] bones = null;
            if (skin?.skeleton != null)
            {
                var back = skin.Unbind();
                bones = new Matrix4[skin.skeleton.bones.Count];
                for (var i = 0; i < bones.Length; i++) bones[i] = back.Clone().Multiply(skin.skeleton.bones[i].matrixWorld).Multiply(skin.skeleton.boneInverses[i]).Multiply(skin.bindMatrix);
            }
            BufferAttribute si = bones == null ? null : g.GetAttribute("skinIndex"), sw = bones == null ? null : g.GetAttribute("skinWeight");
            var sum = new Vector3();
            for (var i = 0; i + 2 < n; i += 3)
            {
                var near = false;
                for (var k = 0; k < 3; k++)
                {
                    var j = index != null ? (int)index.GetX(i + k) : i + k;
                    v.Set(p.GetX(j), p.GetY(j), p.GetZ(j));
                    if (bones != null)
                    {
                        sum.Set(0, 0, 0);
                        for (var b = 0; b < 4; b++)
                        {
                            var w = sw.array[j * 4 + b];
                            if (w > 0) sum.AddScaledVector(a[k].Copy(v).ApplyMatrix4(bones[(int)si.array[j * 4 + b]]), w);
                        }
                        v.Copy(sum);
                    }
                    a[k].Copy(v).ApplyMatrix4(world);
                    near |= Math.Abs(a[k].x - middle.x) < far && Math.Abs(a[k].z - middle.z) < far;
                }
                if (!near) continue;
                for (var k = 0; k < 3; k++)
                {
                    var j = index != null ? (int)index.GetX(i + k) : i + k;
                    to.Write((float)a[k].x); to.Write((float)a[k].y); to.Write((float)a[k].z);
                    var (r, gr, bl) = c != null && paint.vertexColors ? (c.GetX(j), c.GetY(j), c.GetZ(j)) : (1, 1, 1);
                    to.Write((float)(r * flat.r * tint.r)); to.Write((float)(gr * flat.g * tint.g)); to.Write((float)(bl * flat.b * tint.b));
                }
            }
        }
        var white = new Color(0xffffff);
        void Go(Object3D o)
        {
            if (!o.visible) return;
            if (o is InstancedMesh many)
            {
                var m = new Matrix4();
                for (var i = 0; i < many.count; i++)
                {
                    many.GetMatrixAt(i, m);
                    var tint = many.instanceColor == null ? white : new Color().SetRGB(many.instanceColor.GetX(i), many.instanceColor.GetY(i), many.instanceColor.GetZ(i));
                    Shape(many, many.matrixWorld.Clone().Multiply(m), tint);
                }
            }
            else if (o is Mesh mesh && !(o is Line || o is LineSegments || o is Points)) Shape(mesh, mesh.matrixWorld, white);
            foreach (var x in o.children) Go(x);
        }
        Go(scene);
    }
}
