using System;
using System.Collections.Generic;
using PaidLeave.Three;
using J = PaidLeave.Animals.Sums;
using Mesh = PaidLeave.Three.Mesh;
using Dice = PaidLeave.Sculpting.Sums;

namespace PaidLeave.People
{
    /// What is left where a limb was: a ragged knob of meat with the bone sticking out of it (stump.ts). One unit across, pointing down (-y).
    public static class Stumps
    {
        static BufferGeometry shape;
        static PersonPaint paint;

        static BufferGeometry Build()
        {
            uint dice = 77;
            double R() => Dice.Next(ref dice);
            var parts = new List<BufferGeometry>();
            void Add(BufferGeometry g, int hex)
            {
                var n = g.index != null ? g.ToNonIndexed() : g;
                n.DeleteAttribute("uv");
                var c = new Color((double)hex);
                var col = new float[n.GetAttribute("position").count * 3];
                for (var i = 0; i < col.Length; i += 3) (col[i], col[i + 1], col[i + 2]) = ((float)c.r, (float)c.g, (float)c.b);
                n.SetAttribute("color", new BufferAttribute(col, 3));
                parts.Add(n);
            }
            int[] meat = { 0x8c0f12, 0xb01a1c, 0x6e0a0d, 0xc22a26 };
            Add(new DodecahedronGeometry(0.46, 1).Scale(1, 0.5, 1), meat[0]);
            for (var i = 0; i < 9; i++)
            {
                var a = i / 9.0 * Math.PI * 2 + R() * 0.4;
                var s = 0.12 + R() * 0.1;
                var g = new DodecahedronGeometry(s).Scale(1, 1.1 + R() * 1.1, 1).RotateY(R() * 6);
                Add(g.Translate(J.Cos(a) * 0.36, -0.06 - R() * 0.14, J.Sin(a) * 0.36), meat[i % 4]);
            }
            // The bone: snapped off, a little crooked, dark in the middle.
            Add(new CylinderGeometry(0.13, 0.15, 0.62, 7).RotateZ(0.12).Translate(0.02, -0.3, 0), 0xe9e2d2);
            Add(new ConeGeometry(0.075, 0.2, 5).RotateX(Math.PI).Translate(0.12, -0.68, 0.03), 0xe9e2d2);
            Add(new CylinderGeometry(0.07, 0.07, 0.02, 6).RotateZ(0.12).Translate(0.055, -0.615, 0), 0x5a0a0c);
            return BufferGeometry.Merge(parts);
        }

        /// Shape and paint are everybody's: take it off with `RemoveFromParent`.
        public static Mesh Make(double width)
        {
            shape ??= Build();
            paint ??= BodyLight.Lit(new PersonPaint { vertexColors = true, gradientMap = BodyPaints.Gradient, flatShading = true });
            var m = new Mesh(shape, paint) { castShadow = true, name = "stump" };
            m.scale.SetScalar(width);
            return m;
        }
    }
}
