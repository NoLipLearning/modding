using System;
using System.Collections.Generic;
using PaidLeave.Items;
using PaidLeave.Three;
using PaidLeave.Town;

namespace PaidLeave.Views
{
    using Rng = PaidLeave.Sim.Rng;

    /// What is left where a limb was: a ragged knob of meat with the bone sticking out of it. The same on the person and on the end of
    /// the limb lying in the road. One unit across, pointing down (-y).
    public static class Stump
    {
        static BufferGeometry shape;
        static Material mat;

        static BufferGeometry Build()
        {
            var r = new Rng(77);
            var parts = new List<BufferGeometry>();
            void Add(BufferGeometry g, int hex)
            {
                var n = g.index != null ? g.ToNonIndexed() : g;
                n.DeleteAttribute("uv");
                var c = new Color((double)hex);
                var paint = new float[n.GetAttribute("position").count * 3];
                for (var i = 0; i < paint.Length; i += 3) c.ToArray(paint, i);
                n.SetAttribute("color", new BufferAttribute(paint, 3));
                parts.Add(n);
            }
            int[] meat = { 0x8c0f12, 0xb01a1c, 0x6e0a0d, 0xc22a26 };
            Add(new DodecahedronGeometry(0.46, 1).Scale(1, 0.5, 1), meat[0]);
            for (var i = 0; i < 9; i++)
            {
                var a = i / 9.0 * Math.PI * 2 + r.Next() * 0.4;
                var s = 0.12 + r.Next() * 0.1;
                var high = 1.1 + r.Next() * 1.1;
                var turn = r.Next() * 6;
                var low = -0.06 - r.Next() * 0.14;
                Add(new DodecahedronGeometry(s).Scale(1, high, 1).RotateY(turn).Translate(Math.Cos(a) * 0.36, low, Math.Sin(a) * 0.36), meat[i % 4]);
            }
            Add(new CylinderGeometry(0.13, 0.15, 0.62, 7).RotateZ(0.12).Translate(0.02, -0.3, 0), 0xe9e2d2);
            Add(new ConeGeometry(0.075, 0.2, 5).RotateX(Math.PI).Translate(0.12, -0.68, 0.03), 0xe9e2d2);
            Add(new CylinderGeometry(0.07, 0.07, 0.02, 6).RotateZ(0.12).Translate(0.055, -0.615, 0), 0x5a0a0c);
            return BufferGeometry.Merge(parts);
        }

        public static Mesh StumpMesh(double width)
        {
            if (shape == null) shape = Build();
            if (mat == null) mat = Cloths.OwnLit(Style.ToonUnique(new ToonOpts { vertexColors = true, raw = true }));
            var m = new Mesh(shape, mat);
            m.scale.SetScalar(width);
            m.castShadow = true;
            m.name = "stump";
            return m;
        }
    }
}
