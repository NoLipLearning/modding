// render/humanView.ts: what the posing measures on a body and on held things. Slow: whoever asks keeps the answer until the thing changes.
using System;
using System.Collections.Generic;
using PaidLeave.Three;

namespace PaidLeave.People
{
    public static class HeadShape
    {
        /// How far anyone in a car seat tips their head and back, forward or back (radians).
        public const double Nod = 0.4;

        static List<Vector3> Points(Object3D root, Object3D neck, IEnumerable<Object3D> parts)
        {
            root.UpdateMatrixWorld(true);
            var back = neck.matrixWorld.Clone().Invert();
            var all = new List<Vector3>();
            foreach (var part in parts)
                part.Traverse(x =>
                {
                    var at = (x as Mesh)?.geometry?.GetAttribute("position");
                    if (at == null) return;
                    var to = back.Clone().Multiply(x.matrixWorld);
                    for (var i = 0; i < at.count; i++) all.Add(new Vector3().FromBufferAttribute(at, i).ApplyMatrix4(to));
                });
            return all;
        }

        /// The highest anything on the head gets above the neck joint, however far they nod either way. `parts`: the head and the hats on it.
        public static double Crown(Object3D root, Object3D neck, IEnumerable<Object3D> parts)
        {
            double r = 0;
            foreach (var p in Points(root, neck, parts))
            {
                var lean = Math.Atan2(Math.Abs(p.z), p.y);
                r = Math.Max(r, Math.Sqrt(p.y * p.y + p.z * p.z) * Math.Cos(Math.Max(0, lean - Nod)));
            }
            return r;
        }

        /// The points that stick out furthest, all the way round, from the neck joint.
        public static List<Vector3> Outline(Object3D root, Object3D neck, IEnumerable<Object3D> parts)
        {
            var all = Points(root, neck, parts);
            var far = new List<Vector3>();
            if (all.Count == 0) return far;
            // Side by side in one list: there are thousands, and each is asked about eighty times.
            var flat = new double[all.Count * 3];
            for (var k = 0; k < all.Count; k++) (flat[k * 3], flat[k * 3 + 1], flat[k * 3 + 2]) = (all[k].x, all[k].y, all[k].z);
            for (var i = 0; i < 16; i++)
                for (var j = -2; j <= 2; j++)
                {
                    double a = i / 16.0 * Math.PI * 2, b = j * 0.4;
                    double x = Math.Sin(a) * Math.Cos(b), y = Math.Sin(b), z = Math.Cos(a) * Math.Cos(b);
                    var (at, most) = (0, flat[0] * x + flat[1] * y + flat[2] * z);
                    for (var k = 3; k < flat.Length; k += 3)
                    {
                        var d = flat[k] * x + flat[k + 1] * y + flat[k + 2] * z;
                        if (d > most) (at, most) = (k, d);
                    }
                    var best = all[at / 3];
                    if (!far.Contains(best)) far.Add(best);
                }
            return far;
        }
    }

    public static class HeldShape
    {
        static List<Vector3> Corners(Box3 b)
        {
            var all = new List<Vector3>();
            for (var i = 0; i < 8; i++) all.Add(new Vector3((i & 1) != 0 ? b.max.x : b.min.x, (i & 2) != 0 ? b.max.y : b.min.y, (i & 4) != 0 ? b.max.z : b.min.z));
            return all;
        }

        static bool Empty(Box3 b) => b.max.x < b.min.x || b.max.y < b.min.y || b.max.z < b.min.z;

        /// Corners of a small thing in the hand (a phone, a glass), in the hand's space; none for something large.
        public static List<Vector3> Small(Object3D held, Object3D hand)
        {
            var box = new Box3().MakeEmpty();
            held.UpdateMatrix();
            held.TraverseVisible(o =>
            {
                if (!(o is Mesh mesh) || mesh.geometry == null) return;
                mesh.geometry.ComputeBoundingBox();
                var m = new Matrix4();
                for (Object3D q = mesh; q != hand; q = q.parent)
                {
                    q.UpdateMatrix();
                    m.Premultiply(q.matrix);
                }
                box.Union(mesh.geometry.boundingBox.Clone().ApplyMatrix4(m));
            });
            if (Empty(box) || Math.Max(box.max.x - box.min.x, Math.Max(box.max.y - box.min.y, box.max.z - box.min.z)) > 0.4) return new List<Vector3>();
            return Corners(box);
        }

        /// The ends of whatever is in the fist, gun or bag, in `held`'s space; none for something tiny.
        public static List<Vector3> Ends(Object3D held)
        {
            var box = new Box3().MakeEmpty();
            held.UpdateWorldMatrix(true, true);
            var back = held.matrixWorld.Clone().Invert();
            held.TraverseVisible(o =>
            {
                if (!(o is Mesh mesh) || mesh.geometry == null) return;
                mesh.geometry.ComputeBoundingBox();
                box.Union(mesh.geometry.boundingBox.Clone().ApplyMatrix4(back.Clone().Multiply(mesh.matrixWorld)));
            });
            return Empty(box) || box.min.DistanceTo(box.max) <= 0.12 ? new List<Vector3>() : Corners(box);
        }
    }
}
