using System;
using System.Collections.Generic;
using System.Runtime.CompilerServices;
using PaidLeave.Three;
using static PaidLeave.Animals.Sums;
using static PaidLeave.People.FaceSums;

namespace PaidLeave.People
{
    /// How far a head is out of shape (`Bend` in faceBend.ts).
    public sealed class HeadBend
    {
        public double jaw, st = 1, sq, brow, wob, t, puffL, puffR, pucker, lean;
        /// The top of the head left behind to one side (and, `lean`, front to back).
        public double sway;
        /// Cheeks and jowls left behind, up or down.
        public double flap;
    }

    /// The rubber head: the same squash, stretch, jaw swing and cheeks for everything on it (skin, hair, beard, hat, glasses, the drawn face). The
    /// shader does the bending from the numbers in `PersonPaint.Bend`; a material that isn't toon keeps them in `userData["bend"]`.
    public sealed class FaceBend
    {
        public const double MouthY = 0.072;

        /// One bent material, with the numbers it reads.
        sealed class Bent
        {
            public Material mat, from;
            public PersonPaint.Bend bend;
        }
        /// Bent copies nobody is wearing just now, by the material they copy: handed on rather than thrown away.
        static readonly ConditionalWeakTable<Material, List<Bent>> spare = new ConditionalWeakTable<Material, List<Bent>>();
        static readonly ConditionalWeakTable<Material, Material> straight = new ConditionalWeakTable<Material, Material>();
        /// The material a bent one was made from (any other: itself). Change that one, and the bend goes on top of it.
        public static Material Unbent(Material m) => straight.TryGetValue(m, out var from) ? from : m;
        /// For tests: how many bent materials have ever been made.
        public static int BentMade { get; private set; }

        static Bent Make(Material src)
        {
            if (spare.TryGetValue(src, out var free) && free.Count > 0)
            {
                var had = free[free.Count - 1];
                free.RemoveAt(free.Count - 1);
                return had;
            }
            BentMade++;
            var bend = new PersonPaint.Bend();
            // As the browser's start out: a fourth number nobody gives is 1.
            bend.a.Set(0, 1, 0, 0);
            bend.b.Set(0, 0, 0, 1);
            bend.c.Set(0, 0, 0, 1);
            Material mat;
            if (src is MeshToonMaterial)
            {
                var paint = BodyPaints.Copy(src);
                paint.bend = bend;
                // three.js leaves this one out when it copies a toon material.
                paint.flatShading = false;
                mat = paint;
            }
            else
            {
                mat = src.Clone();
                mat.userData["bend"] = bend;
            }
            straight.Add(mat, src);
            return new Bent { mat = mat, from = src, bend = bend };
        }

        /// The same bend as the shader's, for the few places that need to know where a spot on the head has gone.
        public static Vector3 BendPoint(HeadBend b, Vector3 p)
        {
            double x = p.x, y = p.y;
            var ax = Abs(x);
            var s = x < 0 ? -1 : 1;
            double Bump(double px, double cy, double cx, double r) => Exp(-(Square(px - cx) + Square(y - cy)) / (r * r));
            var front = Ease(-0.05, 0.05, p.z);
            var wj = (1 - Ease(MouthY - 0.02, MouthY + 0.012, y)) * front * Ease(-0.075, -0.015, y);
            p.y -= b.jaw * wj;
            p.z -= b.jaw * 0.28 * wj;
            p.x *= 1 - 0.8 * b.jaw * wj;
            var c = Bump(ax, 0.115, 0.066, 0.046) * front;
            var puff = x < 0 ? b.puffR : b.puffL;
            p.y += b.sq * 0.011 * c;
            p.z += (b.sq * 0.012 + puff * 0.016) * c;
            p.x += (s * (b.sq * 0.007 + puff * 0.024) + b.sway * 0.6) * c;
            p.y += b.flap * c;
            p.z += b.brow * 0.006 * Exp(-Square((y - 0.235) / 0.026)) * front * (1 - Ease(0.03, 0.1, ax));
            p.z += b.pucker * 0.014 * Bump(x, MouthY, 0, 0.035) * front;
            var up = Ease(-0.05, 0.03, y);
            var th = 1 + (1 / Sqrt(b.st) - 1) * up;
            p.y += p.y * (b.st - 1) * up;
            p.x = p.x * th + b.wob * Sin(y * 42 - b.t % 100 * 70) * up;
            p.x += b.sway * Square(Max(0, y)) * 4;
            p.z = p.z * th + b.lean * Square(Max(0, y)) * 4;
            return p;
        }

        /// What is bent now, in the order it was put on.
        sealed class Worn { public Mesh mesh; public Bent[] list; }
        readonly List<Worn> worn = new List<Worn>();
        readonly Dictionary<Mesh, Worn> byMesh = new Dictionary<Mesh, Worn>();
        readonly Matrix4 inverse = new Matrix4();
        bool framed;

        static int Count(Mesh m) => m.materials != null ? m.materials.Count : 1;
        static Material On(Mesh m, int i) => m.materials != null ? (i < m.materials.Count ? m.materials[i] : null) : i == 0 ? m.material : null;
        static bool Wears(Mesh m, Bent[] list)
        {
            for (var i = 0; i < list.Length; i++) if (!ReferenceEquals(On(m, i), list[i].mat)) return false;
            return true;
        }

        /// Off again. It stays in `worn`; whoever calls takes it out.
        static void Off(Worn w)
        {
            var m = w.mesh;
            // Whoever changed the material since keeps their change.
            if (Wears(m, w.list))
            {
                if (m.materials != null)
                {
                    var plain = new List<Material>(w.list.Length);
                    foreach (var k in w.list) plain.Add(k.from);
                    m.materials = plain;
                }
                else m.material = w.list[0].from;
            }
            foreach (var k in w.list) spare.GetOrCreateValue(k.from).Add(k);
        }
        static void Fit(Mesh m, Bent[] list, Matrix4 inv)
        {
            m.UpdateWorldMatrix(true, false);
            foreach (var k in list)
            {
                k.bend.toHead.Copy(inv).Multiply(m.matrixWorld);
                k.bend.fromHead.Copy(k.bend.toHead).Invert();
            }
        }
        Matrix4 Frame(Object3D head)
        {
            if (!framed)
            {
                head.UpdateWorldMatrix(true, false);
                inverse.Copy(head.matrixWorld).Invert();
                framed = true;
            }
            return inverse;
        }

        /// Everything hanging off `neck` bends with the head from now on: skin, hair, beard, hat, glasses, whatever a wound is made of. What has left
        /// it since (a hat shot off) goes back to its own stiff self. Called every picture; costs nothing when nothing came or went.
        public void Dress(Object3D neck, Object3D head, bool refit = false)
        {
            framed = false;
            var kept = 0;
            for (var i = 0; i < worn.Count; i++)
            {
                var w = worn[i];
                Object3D o = w.mesh;
                while (o != null && o != neck) o = o.parent;
                if (o == null)
                {
                    Off(w);
                    byMesh.Remove(w.mesh);
                    continue;
                }
                if (refit) Fit(w.mesh, w.list, Frame(head));
                worn[kept++] = w;
            }
            worn.RemoveRange(kept, worn.Count - kept);
            Walk(neck, head);
        }
        void Walk(Object3D o, Object3D head)
        {
            if (o is Mesh m && !(o is LineSegments || o is Line || o is Points) && !Stiff(o)) PutOn(m, head);
            for (var i = 0; i < o.children.Count; i++) Walk(o.children[i], head);
        }
        static bool Stiff(Object3D o) => o.userData.TryGetValue("stiff", out var v) && !(v is null || v is false);
        void PutOn(Mesh m, Object3D head)
        {
            var on = Count(m);
            if (byMesh.TryGetValue(m, out var had))
            {
                if (had.list.Length == on && Wears(m, had.list)) return;
                Off(had);
                worn.Remove(had);
                byMesh.Remove(m);
            }
            on = Count(m);
            var now = new Bent[on];
            for (var i = 0; i < on; i++) now[i] = Make(On(m, i));
            var w = new Worn { mesh = m, list = now };
            worn.Add(w);
            byMesh[m] = w;
            if (m.materials != null)
            {
                var bent = new List<Material>(on);
                foreach (var k in now) bent.Add(k.mat);
                m.materials = bent;
            }
            else m.material = now[0].mat;
            Fit(m, now, Frame(head));
        }

        public void Set(HeadBend b)
        {
            foreach (var w in worn)
                foreach (var k in w.list)
                {
                    k.bend.a.Set(b.jaw, b.st, b.sq, b.brow);
                    k.bend.b.Set(b.wob, b.t % 100, b.puffL, b.puffR);
                    k.bend.c.Set(b.pucker, b.lean, b.sway, b.flap);
                }
        }
        /// Hands every bent material back for the next body.
        public void Undress()
        {
            foreach (var w in worn) Off(w);
            worn.Clear();
            byMesh.Clear();
        }
        public int WornCount => worn.Count;
        /// For checks: what is bent, in order.
        public Mesh WornAt(int i) => worn[i].mesh;
    }
}
