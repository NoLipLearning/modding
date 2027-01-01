using System;
using System.Collections.Generic;
using System.Globalization;
using System.Text;
using PaidLeave.Three;

/// The same shapes as shapes.mjs, one to a line.
static class ShapeCheck
{
    public static void Run()
    {
        static Vector2 V(double x, double y) => new Vector2(x, y);
        var star = new Shape(new List<Vector2> { V(0, 0), V(2, 0.2), V(1.5, 1.5), V(0.2, 1) });
        star.holes.Add(new Path().Absarc(1, 0.7, 0.3, 0, Math.PI * 2, false));
        var bend = new Shape().MoveTo(0, 0).LineTo(1, 0).QuadraticCurveTo(1.5, 0.5, 1, 1).BezierCurveTo(0.8, 1.4, 0.3, 1.4, 0, 1).ClosePath();
        var oval = new Shape().Absellipse(0, 0, 0.86, 1, Math.PI, 0, true);
        var wire = new CatmullRomCurve3(new List<Vector3> { new Vector3(0, 0, 0), new Vector3(1, 0.4, 0), new Vector3(1.2, 1, 0.8), new Vector3(0, 2, 1) });
        var ring = new CatmullRomCurve3(wire.points, true);
        var all = new BufferGeometry[]
        {
            new BoxGeometry(1, 2, 3), new BoxGeometry(1, 2, 3, 2, 3, 4), new PlaneGeometry(2, 3, 3, 2),
            new CylinderGeometry(0.5, 1, 2, 7), new CylinderGeometry(0.5, 1, 2, 9, 3, true, 0.3, 2), new ConeGeometry(1, 2, 6, 2),
            new SphereGeometry(1, 9, 7), new SphereGeometry(2, 8, 5, 0.1, 3, 0.2, 1), new SphereGeometry(1, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2),
            new TorusGeometry(1, 0.2, 6, 12), new TorusGeometry(1, 0.2, 6, 12, Math.PI), new CircleGeometry(1, 9), new CircleGeometry(2, 9, 0.2, 2),
            new RingGeometry(0.4, 1, 9, 2), new LatheGeometry(new List<Vector2> { V(0, 0), V(1, 0.2), V(0.6, 1), V(0, 1.2) }, 8), new CapsuleGeometry(0.3, 1, 4, 8),
            new IcosahedronGeometry(1), new IcosahedronGeometry(1.5, 2), new DodecahedronGeometry(1), new DodecahedronGeometry(1, 1),
            new TetrahedronGeometry(1), new OctahedronGeometry(1, 1), new TubeGeometry(wire, 12, 0.1, 6), new TubeGeometry(ring, 12, 0.1, 6, true),
            new ShapeGeometry(star), new ShapeGeometry(bend, 5), new ShapeGeometry(oval, 8),
            new ExtrudeGeometry(star, new ExtrudeOptions { depth = 0.3, bevelEnabled = false }), new ExtrudeGeometry(bend, new ExtrudeOptions { depth = 1, bevelThickness = 0.1, bevelSize = 0.05, bevelSegments = 2, curveSegments = 6 }),
            new BoxGeometry(1, 2, 3).ToNonIndexed().RotateX(0.4).RotateY(1).Scale(1, 2, 0.5).Translate(1, 2, 3),
            new RoundedBoxGeometry(1, 2, 3, 1, 0.2), new RoundedBoxGeometry(0.4, 0.3, 0.2, 3, 0.5),
        };
        foreach (var g in all)
        {
            var b = new StringBuilder();
            if (g.index != null) foreach (var i in g.index.array) b.Append(i).Append(' ');
            foreach (var a in new[] { g.attributes.position, g.attributes.normal, g.attributes.uv }) foreach (var v in a.array) b.Append(v.ToString("R", CultureInfo.InvariantCulture)).Append(' ');
            Console.WriteLine(b.ToString().Trim());
        }
    }
}
