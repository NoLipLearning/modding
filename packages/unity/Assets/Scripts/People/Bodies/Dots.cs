using System;
using System.Collections.Generic;
using PaidLeave.Sculpting;
using PaidLeave.Three;
using J = PaidLeave.Animals.Sums;

namespace PaidLeave.People
{
    /// Handgun holes on arms, legs and hips (dots.ts): those parts are sculpted too coarsely to dig a small hole, so the shader draws it.
    public sealed class Dots
    {
        const int Max = 8;
        /// Holes nearer than this are one hole (metres).
        const double Same = 0.03;
        /// How long the blood takes to soak out and run (seconds).
        const double Spread = 8;

        public readonly PersonPaint material;
        readonly PersonPaint.Marks marks;
        readonly Vector3 scale, p = new Vector3();
        // (These two are lists of small floats in the original, and a moment is compared with what is left of it there.)
        readonly float[] born = new float[Max];
        int next;

        /// `scale` is the mesh's own, followed as it changes: a big head's body is scaled after this.
        public Dots(PersonPaint material, Vector3 scale)
        {
            this.material = material;
            this.scale = scale;
            material.person = true;
            material.marks = marks = new PersonPaint.Marks { kind = 2, at = new Vector4[Max], more = new double[Max] };
            for (var i = 0; i < Max; i++) (marks.at[i], marks.more[i]) = (new Vector4(), -1);
            marks.down.Set(0, -1, 0);
            Follow();
        }
        /// The size it is drawn at now. Called just before each picture.
        public void Follow() => marks.scale.Copy(scale);

        /// `spot` on the part as sculpted, `r` in metres.
        public void Add(Vector3 spot, double r, double t)
        {
            Follow();
            p.Set(spot.x, spot.y, spot.z).Multiply(scale).MultiplyScalar(Rig.Scale);
            for (var i = 0; i < marks.count; i++)
            {
                var o = marks.at[i];
                if (J.Hypot(o.x - p.x, o.y - p.y, o.z - p.z) > Same) continue;
                o.w = Math.Max(o.w, r);
                return;
            }
            var n = next++ % Max;
            marks.at[n].Set(p.x, p.y, p.z, r);
            born[n] = (float)t;
            marks.more[n] = 0;
            marks.count = Math.Min(Max, next);
        }
        public void Update(double t, Vector3 down)
        {
            Follow();
            marks.down.Copy(down);
            for (var i = 0; i < marks.count; i++) marks.more[i] = t < born[i] - 0.01 ? -1 : (float)Math.Min(1, (t - born[i]) / Spread);
        }
        public int Count => marks.count;
    }

    /// Blood soaking through the cloth of a trunk, thread by thread, drawn by the shader (clothDetail.ts). A trunk with more wounds than the shader
    /// draws keeps the blood in its corners.
    public sealed class ClothDetail
    {
        public const int Max = 8;
        const double SoakSeconds = 10;
        public static bool Supports(int count) => count > 0 && count <= Max && Sculpting.Gore.Shown.Soaks;

        public readonly PersonPaint material;
        readonly PersonPaint.Marks marks;
        public ClothDetail(PersonPaint of)
        {
            material = (PersonPaint)of.Clone();
            material.marks = marks = new PersonPaint.Marks { kind = 1, width = Sculpting.Gore.Shown.stain, at = new Vector4[Max], more = new double[Max] };
            for (var i = 0; i < Max; i++) (marks.at[i], marks.more[i]) = (new Vector4(0, 0, 0, -1), 1);
            marks.down.Set(0, -1, 0);
        }
        public void Update(List<Soak> soaks, double t, Vector3 down)
        {
            marks.down.Copy(down);
            marks.count = Math.Min(soaks.Count, Max);
            for (var i = 0; i < marks.count; i++)
            {
                var s = soaks[i];
                marks.more[i] = (float)s.size;
                marks.at[i].Set(s.x, s.y, s.z, t < s.t0 ? -1 : Math.Min(1, (t - s.t0) / SoakSeconds));
            }
        }
    }
}
