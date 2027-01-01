using System;
using System.Collections.Generic;
using PaidLeave.Three;

namespace PaidLeave.CarPaint
{
    /// Which drawn window of a car is which window of the rules, so that a broken one can be taken out (`CarPanes`).
    static class CarWindows
    {
        /// Whether a car part is a window (each has its own copy of its shape, so it can be taken out).
        public static bool IsGlass(string part) => part == "glass" || part == "glassDoor" || part == "tint" || part == "tint2";

        /// The windows of the rules (sim: `GLAZING` in carGlass.ts), each corner (ahead of the middle, height).
        sealed class Glazing { public double[] sill, eave; public double[][] front, back, door, rear; }
        static double[][] L(params double[] n)
        {
            var l = new double[n.Length / 2][];
            for (var i = 0; i < l.Length; i++) l[i] = new[] { n[i * 2], n[i * 2 + 1] };
            return l;
        }
        static Glazing Car(double ft, double rb, double rt)
        {
            const double fb = 0.95, gy = Models.Body.CAR_ROOF - 0.05;
            return new Glazing
            {
                sill = new[] { 0.97, 0.8 }, eave = new[] { gy, 0.71 }, front = L(fb, 0.97, ft, gy), back = L(rb, 0.97, rt, gy),
                door = L(fb, 0.97, ft, gy, -0.3, gy, -0.3, 0.97), rear = L(-0.3, 0.97, -0.3, gy, rt, gy, rb, 0.97),
            };
        }
        static Glazing Of(string type) => type switch
        {
            "hatch" => Car(0.7, -2.08, -1.88),
            "pickup" => Car(0.72, -1.5, -1.45),
            "patrolSuv" => new Glazing
            {
                sill = new[] { 0.96, 0.84 }, eave = new[] { 1.77, 0.73 }, front = L(1.4, 1.03, 0.6, 1.7), back = L(-2.27, 0.96, -2.12, 1.71),
                door = L(0.95, 0.97, 0.62, 1.77, -0.3, 1.77, -0.3, 0.97), rear = L(-0.36, 0.96, -0.36, 1.69, -1.29, 1.69, -1.29, 0.96),
            },
            "workTruck" => new Glazing
            {
                sill = new[] { 1.12, 0.945 }, eave = new[] { 1.84, 0.8 }, front = L(1.21, 1.17, 0.66, 1.9), back = L(-1.29, 1.16, -1.2, 1.85),
                door = L(1.02, 1.12, 0.6, 1.82, -0.23, 1.82, -0.23, 1.12), rear = L(-0.34, 1.12, -0.34, 1.84, -1.1, 1.84, -1.18, 1.12),
            },
            "ambulance" => new Glazing
            {
                sill = new[] { 1.36, 0.95 }, eave = new[] { 1.98, 0.95 }, front = L(2.062, 1.43, 1.662, 2),
                door = L(1.39, 1.36, 1.39, 1.98, 0.78, 1.98, 0.78, 1.36),
            },
            _ => Car(0.7, -1.62, -1.28),
        };

        /// Takes the broken windows out of a drawn car (one bit each, see `CarPanes.Pane`), and puts them back. Ask for it while the doors
        /// are shut: later one may be swinging, and its window is not where it was.
        public static Action<int> Setter(Object3D group, string type)
        {
            var g = Of(type);
            var mids = new List<(CarPanes.Pane, ShotPoint)>
            {
                (CarPanes.Pane.Driver, CarPanes.SideCentre(g.door, g.sill, g.eave, 1)), (CarPanes.Pane.Passenger, CarPanes.SideCentre(g.door, g.sill, g.eave, -1)),
                (CarPanes.Pane.Front, CarPanes.EndCentre(g.front[0], g.front[1])),
            };
            if (g.rear != null)
            {
                mids.Add((CarPanes.Pane.RearLeft, CarPanes.SideCentre(g.rear, g.sill, g.eave, 1)));
                mids.Add((CarPanes.Pane.RearRight, CarPanes.SideCentre(g.rear, g.sill, g.eave, -1)));
            }
            if (g.back != null) mids.Add((CarPanes.Pane.Back, CarPanes.EndCentre(g.back[0], g.back[1])));

            // Each window by its mesh, not by its corners: a dent gives the mesh a shape of its own, and the window is broken in that one.
            var panes = new List<(int bit, PaidLeave.Three.Mesh mesh, int from, float[] whole)>();
            var shown = 0;
            // The light on the windscreen goes with it.
            var glints = new List<Object3D>();
            group.UpdateMatrixWorld(true);
            var inv = group.matrixWorld.Clone().Invert();
            group.Traverse(o =>
            {
                var part = o.userData.TryGetValue("part", out var p) ? p as string : null;
                if (part == "glint") glints.Add(o);
                if (!(o is Mesh mesh) || !IsGlass(part)) return;
                var pos = mesh.geometry.attributes.position;
                // Where it hangs when it is shut and wound up.
                var at = mesh.position.Clone();
                mesh.position.Set(0, 0, 0);
                mesh.UpdateMatrixWorld(true);
                var m = new Matrix4().MultiplyMatrices(inv, mesh.matrixWorld);
                for (var from = 0; from + 6 <= pos.count; from += 6)
                {
                    // The middle of its four corners: two of them are in both triangles.
                    var seen = new HashSet<(double, double, double)>();
                    var mid = new Vector3();
                    for (var i = 0; i < 6; i++)
                    {
                        var v = new Vector3().FromBufferAttribute(pos, from + i).ApplyMatrix4(m);
                        if (seen.Add((Math.Round(v.x * 1000), Math.Round(v.y * 1000), Math.Round(v.z * 1000)))) mid.Add(v);
                    }
                    mid.MultiplyScalar(1.0 / seen.Count);
                    foreach (var (pane, c) in mids)
                        if (c.Plus(new ShotPoint(-mid.x, -mid.y, -mid.z)).Length <= 0.09) panes.Add((1 << (int)pane, mesh, from, new ArraySegment<float>(pos.array, from * 3, 18).ToArray()));
                }
                mesh.position.Copy(at);
                mesh.UpdateMatrixWorld(true);
            });
            return broken =>
            {
                if (broken == shown) return;
                foreach (var (bit, mesh, from, whole) in panes)
                {
                    if (((shown ^ broken) & bit) == 0) continue;
                    var pos = mesh.geometry.attributes.position;
                    for (var i = 0; i < 6; i++) Array.Copy(whole, (broken & bit) == 0 ? i * 3 : 0, pos.array, (from + i) * 3, 3);
                    pos.needsUpdate = true;
                }
                shown = broken;
                foreach (var o in glints) o.visible = (shown & 1) == 0;
            };
        }
    }
}
