using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using PaidLeave.Replay;
using PaidLeave.Core;
using PaidLeave.Three;
using Index = System.Index;
using Object3D = PaidLeave.Three.Object3D;

/// A plain picture of what stands in the scene, without Unity: each triangle in its own colour, lit from one side, no textures. Enough to see
/// what hangs in the air or blocks the view. ORBIT=<folder> with ALONE=calls:bar-fight keeps one of the circling camera every 0.7 s, and beside it
/// a list of the things that fill the picture; what is at a few places of it (of 960 by 540) with ORBIT_AT="300,200 420,60".
static class Orbit
{
    const int W = 960, H = 540;
    static int n;
    static double since = 1;
    /// ORBIT_EVERY=0.12: seconds between two pictures.
    static readonly double every = double.Parse(Environment.GetEnvironmentVariable("ORBIT_EVERY") ?? "0.7", System.Globalization.CultureInfo.InvariantCulture);
    static readonly Vector3 was = new Vector3();
    static readonly Dictionary<Object3D, int> went = new Dictionary<Object3D, int>();
    static HashSet<Object3D> gone = new HashSet<Object3D>();
    /// Says which pieces of the town go and come back more than once in one circle of the camera.
    static void Blinks(IViews views)
    {
        var at = new Vector3().SetFromMatrixPosition(views.camera.matrixWorld);
        var fresh = at.DistanceTo(was) > 1;
        was.Copy(at);
        if (fresh) went.Clear();
        var now = new HashSet<Object3D>();
        views.level.root.Traverse(o => { if (o is Mesh && !o.visible) now.Add(o); });
        foreach (var o in now)
        {
            if (fresh || gone.Contains(o)) continue;
            went[o] = went.GetValueOrDefault(o) + 1;
            if (went[o] != 2) continue;
            var b = new Box3().SetFromObject(o);
            Console.WriteLine($"     blinks: '{o.name}' in '{o.parent?.name}' x {b.min.x:0.0}..{b.max.x:0.0} y {b.min.y:0.0}..{b.max.y:0.0} z {b.min.z:0.0}..{b.max.z:0.0}");
        }
        gone = now;
    }
    public static void Look(IViews views, double dt, string folder, string call)
    {
        Blinks(views);
        since += dt;
        if (since < every) return;
        since = 0;
        Take(views.scene, views.camera, $"{folder}/{call}-{n++:00}");
        if (Environment.GetEnvironmentVariable("ORBIT_ROUND") is { } places && n == 1) foreach (var place in places.Split(' ')) Round(views, place, folder);
    }

    /// ORBIT_ROUND="set:courtRoom 18,-130": the same view in a place no call is in: round the middle of the thing with that name, or round that spot.
    /// Six from where that camera flies, without what the cutaway hides, and one with everything.
    static void Round(IViews views, string place, string folder)
    {
        var mid = new Vector3();
        if (place.Contains(','))
        {
            var at = place.Split(',').Select(double.Parse).ToArray();
            mid.Set(at[0], 0, at[1]);
        }
        else
        {
            Object3D found = null;
            views.level.root.Traverse(o => { if (o.name == place) found ??= o; });
            if (found == null) { Console.WriteLine($"     note: nothing is called {place}"); return; }
            new Box3().SetFromObject(found).GetCenter(mid);
            mid.y = 0;
        }
        var street = new ThingThree(views.level.root);
        for (var i = 0; i < 7; i++)
        {
            var eye = new PerspectiveCamera(50, 16.0 / 9, 0.05, 400);
            var round = i * Math.PI / 3;
            eye.position.Set(mid.x + Math.Sin(round) * 4.6, 2.3, mid.z + Math.Cos(round) * 4.6);
            // (`LookAt` turns the back of a camera to the spot.)
            eye.LookAt(new Vector3(2 * eye.position.x - mid.x, 2 * eye.position.y - 0.9, 2 * eye.position.z - mid.z));
            eye.UpdateMatrixWorld(true);
            var cut = new Cutaway(street);
            if (i < 6) cut.Clear(new V3(eye.position.x, eye.position.y, eye.position.z), new[] { -1.0, 0, 1 }.SelectMany(x => new[] { 0.5, 1.2 }.Select(y => new V3(mid.x + x, y, mid.z + x / 2))).ToArray());
            street.Settle();
            // The video that is playing has its own walls out of the way.
            var away = new List<Object3D>();
            if (i == 6) views.level.root.Traverse(o => { if (!o.visible && (o.name == "hung" || o.name.Contains(" wall") || o.name.Contains(" furniture") || o.name == "streetProps" || o.name == "sheet")) away.Add(o); });
            foreach (var o in away) o.visible = true;
            Take(views.scene, eye, $"{folder}/{place.Replace(':', '-')}-{i}");
            foreach (var o in away) o.visible = false;
            cut.Restore();
            street.ShowAll();
        }
    }

    public static void Take(Scene scene, PerspectiveCamera cam, string to, PaidLeave.Flecks flecks = null, PaidLeave.Billows billows = null)
    {
        var top = new ThingThree(scene);
        top.UpdateWorld();
        var see = new Matrix4().Copy(cam.matrixWorld).Invert();
        var tall = 1 / Math.Tan(cam.fov * Math.PI / 360);
        var (far, dots, whose) = (new double[W * H], new byte[W * H * 4], new int[W * H]);
        Array.Fill(far, double.PositiveInfinity);
        Array.Fill(whose, -1);
        for (var i = 0; i < dots.Length; i++) dots[i] = (byte)(i % 4 == 3 ? 255 : 60);
        var things = new List<ThingThree>();
        foreach (var glass in new[] { false, true })
            foreach (var o in top.Everything().Cast<ThingThree>())
            {
                if (o.shape == null || !o.Shown || o.at is not Mesh mesh) continue;
                // Only what is there at this distance.
                var paints = mesh.All();
                if (paints.All(m => m == null || !m.visible || !m.colorWrite)) continue;
                if (paints[0].transparent != glass || glass && paints[0].opacity < 0.05) continue;
                things.Add(o);
                var g = o.shape;
                var colours = mesh.geometry.attributes["color"];
                var end = g.count == SceneShape.All ? g.Corners : Math.Min(g.Corners, g.start + g.count);
                for (var copy = 0; copy < (o.copies == null ? 1 : o.copies.Length / 16); copy++)
                {
                    var world = new Matrix4();
                    Array.Copy(o.world, world.elements, 16);
                    if (o.copies != null) { var own = new Matrix4(); for (var i = 0; i < 16; i++) own.elements[i] = o.copies[copy * 16 + i]; world.Multiply(own); }
                    for (var i = g.start; i + 2 < end; i += 3)
                    {
                        int Corner(int k) => g.index == null ? i + k : g.index[i + k];
                        Vector3 At(int k)
                        {
                            var c = Corner(k);
                            return (o.posed != null ? new Vector3(o.posed[c * 3], o.posed[c * 3 + 1], o.posed[c * 3 + 2]) : new Vector3(g.positions[c * 3], g.positions[c * 3 + 1], g.positions[c * 3 + 2])).ApplyMatrix4(world);
                        }
                        var paint = paints[0];
                        if (o.several) foreach (var part in g.groups) if (i >= part.start && i < part.start + part.count && part.material < paints.Count) paint = paints[part.material];
                        if (paint == null || !paint.visible) continue;
                        double[] c = paint.color == null ? new[] { 0.5, 0.5, 0.5 } : new[] { paint.color.r, paint.color.g, paint.color.b };
                        if (colours != null && paint.vertexColors) c = new[] { c[0] * colours.array[Corner(0) * colours.itemSize], c[1] * colours.array[Corner(0) * colours.itemSize + 1], c[2] * colours.array[Corner(0) * colours.itemSize + 2] };
                        Fill(At(0), At(1), At(2), c, paint.side, glass ? 0.45 : 1, things.Count - 1);
                    }
                }
            }

        if (flecks != null) Loose();

        // What Unity draws beside the scene: chips and glass, sparks, dust (Flecks.cs), and lumps of smoke and steam (Billows.cs). No soft edges.
        void Loose()
        {
            const int P = PaidLeave.Flecks.PieceNumbers, A = PaidLeave.Flecks.AirNumbers;
            static Vector3 From(float[] m, int i) => new Vector3(-m[i], m[i + 1], m[i + 2]);
            var n = flecks.DrawPieces();
            flecks.Changed = true;
            for (var i = 0; i + 2 < n; i += 3) Fill(From(flecks.PieceMesh, i * P), From(flecks.PieceMesh, (i + 1) * P), From(flecks.PieceMesh, (i + 2) * P), new double[] { flecks.PieceMesh[i * P + 6], flecks.PieceMesh[i * P + 7], flecks.PieceMesh[i * P + 8] }, PaidLeave.Three.Side.Double, 1, -1);
            var e = cam.matrixWorld.elements;
            System.Numerics.Vector3 Mirrored(int k) => new((float)-e[k], (float)e[k + 1], (float)e[k + 2]);
            scene.Traverse(o => { if (o.name == "radiatorSteam" || o.name == "haze" || o.name == "tyreSmoke") o.onBeforeRender?.Invoke(); });
            billows?.Draw(new((float)e[12], (float)e[13], (float)e[14]));
            var ball = new IcosahedronGeometry(1, 1).GetAttribute("position");
            for (var k = 0; billows != null && k < billows.Many[PaidLeave.Billows.Cloud]; k++)
            {
                var l = billows.Lumps[PaidLeave.Billows.Cloud][k];
                Vector3 Of(int i)
                {
                    var v = new System.Numerics.Vector4((float)ball.GetX(i), (float)ball.GetY(i), (float)ball.GetZ(i), 1);
                    return new Vector3(-System.Numerics.Vector4.Dot(l.x, v), System.Numerics.Vector4.Dot(l.y, v), System.Numerics.Vector4.Dot(l.z, v));
                }
                for (var i = 0; i + 2 < ball.count; i += 3) Fill(Of(i), Of(i + 1), Of(i + 2), new double[] { l.color.X, l.color.Y, l.color.Z }, PaidLeave.Three.Side.Double, 1, -1);
            }
            n = flecks.DrawAir(Mirrored(12), Mirrored(0), Mirrored(4));
            var m = flecks.AirMesh;
            for (var i = 0; i + 3 < n; i += 4)
            {
                var c = new[] { From(m, i * A), From(m, (i + 1) * A), From(m, (i + 2) * A), From(m, (i + 3) * A) };
                var colour = new double[] { m[i * A + 3], m[i * A + 4], m[i * A + 5] };
                if (m[i * A + 10] > 0)
                {
                    // A puff: three discs in one another.
                    var mid = new Vector3().Copy(c[0]).Add(c[2]).MultiplyScalar(0.5);
                    Vector3 x = new Vector3().Copy(c[3]).Sub(c[0]).MultiplyScalar(0.5), y = new Vector3().Copy(c[1]).Sub(c[0]).MultiplyScalar(0.5);
                    Vector3 Rim(double w, double r) => new Vector3().Copy(mid).AddScaledVector(x, Math.Cos(w) * r).AddScaledVector(y, Math.Sin(w) * r);
                    for (var r = 0.9; r > 0.2; r -= 0.3)
                        for (var j = 0; j < 10; j++) Fill(mid, Rim(j * Math.PI / 5, r), Rim((j + 1) * Math.PI / 5, r), colour, PaidLeave.Three.Side.Double, 0.3 * m[i * A + 6], -1);
                    continue;
                }
                // (At least a dot wide, as the glow round it makes it in the game.)
                if (m[i * A + 10] == 0)
                {
                    var side = new Vector3().Copy(c[1]).Sub(c[0]);
                    var far = new Vector3().Copy(c[0]).Sub(cam.position).Length();
                    side.MultiplyScalar(Math.Max(0, far * 0.0035 / Math.Max(1e-6, side.Length()) - 1) / 2);
                    c[0].Sub(side); c[1].Add(side); c[2].Add(side); c[3].Sub(side);
                }
                Fill(c[0], c[1], c[2], colour, PaidLeave.Three.Side.Double, 0.999, -1);
                Fill(c[0], c[2], c[3], colour, PaidLeave.Three.Side.Double, 0.999, -1);
            }
        }

        void Fill(Vector3 a, Vector3 b, Vector3 c, double[] colour, PaidLeave.Three.Side side, double solid, int who)
        {
            var way = new Vector3().Copy(b).Sub(a).Cross(new Vector3().Copy(c).Sub(a));
            if (way.Length() < 1e-12) return;
            way.Normalize();
            var light = 0.55 + 0.45 * Math.Abs(way.x * 0.3 + way.y * 0.8 + way.z * 0.5);
            // Cut off what is behind the lens.
            var all = new List<double[]>();
            var e = see.elements;
            double[] Clip(Vector3 p) => new[] { (e[0] * p.x + e[4] * p.y + e[8] * p.z + e[12]) * tall * H / W, (e[1] * p.x + e[5] * p.y + e[9] * p.z + e[13]) * tall, -(e[2] * p.x + e[6] * p.y + e[10] * p.z + e[14]) };
            var (q, near) = (new[] { Clip(a), Clip(b), Clip(c) }, 0.03);
            for (var i = 0; i < 3; i++)
            {
                var (u, v) = (q[i], q[(i + 1) % 3]);
                if (u[2] >= near) all.Add(u);
                if (u[2] >= near == v[2] >= near) continue;
                var k = (near - u[2]) / (v[2] - u[2]);
                all.Add(u.Select((x, j) => x + (v[j] - x) * k).ToArray());
            }
            for (var i = 1; i + 1 < all.Count; i++) Three(all[0], all[i], all[i + 1]);
            void Three(double[] p, double[] r, double[] s)
            {
                (double x, double y, double w) On(double[] t) => ((t[0] / t[2] + 1) / 2 * W, (1 - t[1] / t[2]) / 2 * H, 1 / t[2]);
                var (A, B, C) = (On(p), On(r), On(s));
                var area = (B.x - A.x) * (C.y - A.y) - (C.x - A.x) * (B.y - A.y);
                if (Math.Abs(area) < 1e-9 || side == PaidLeave.Three.Side.Front && area > 0 || side == PaidLeave.Three.Side.Back && area < 0) return;
                int x0 = (int)Math.Max(0, Math.Min(A.x, Math.Min(B.x, C.x))), x1 = (int)Math.Min(W - 1, Math.Max(A.x, Math.Max(B.x, C.x)));
                int y0 = (int)Math.Max(0, Math.Min(A.y, Math.Min(B.y, C.y))), y1 = (int)Math.Min(H - 1, Math.Max(A.y, Math.Max(B.y, C.y)));
                for (var y = y0; y <= y1; y++)
                    for (var x = x0; x <= x1; x++)
                    {
                        var (X, Y) = (x + 0.5, y + 0.5);
                        var v = ((X - A.x) * (C.y - A.y) - (C.x - A.x) * (Y - A.y)) / area;
                        var t = ((B.x - A.x) * (Y - A.y) - (X - A.x) * (B.y - A.y)) / area;
                        if (v < 0 || t < 0 || v + t > 1) continue;
                        var depth = 1 / (A.w * (1 - v - t) + B.w * v + C.w * t);
                        var i = y * W + x;
                        if (depth >= far[i]) continue;
                        if (solid == 1) far[i] = depth;
                        whose[i] = who;
                        for (var j = 0; j < 3; j++) dots[i * 4 + j] = (byte)(dots[i * 4 + j] * (1 - solid) + solid * 255 * Math.Min(1, Math.Pow(Math.Max(0, colour[j]) * light, 1 / 2.2)));
                    }
            }
        }

        var close = far.Count(x => x < 1.2) * 100.0 / far.Length;
        if (close > 20) Console.WriteLine($"     close: {close:0}% of {System.IO.Path.GetFileName(to)} is less than 1.2 m away, '{things[whose.Where((w, i) => w >= 0 && far[i] < 1.2).GroupBy(w => w).OrderByDescending(x => x.Count()).First().Key].name}'");
        using var image = SkiaSharp.SKImage.FromPixelCopy(new SkiaSharp.SKImageInfo(W, H, SkiaSharp.SKColorType.Rgba8888, SkiaSharp.SKAlphaType.Premul), dots, W * 4);
        using var png = image.Encode(SkiaSharp.SKEncodedImageFormat.Png, 100);
        File.WriteAllBytes(to + ".png", png.ToArray());
        string Tell(ThingThree o)
        {
            var b = o.shape.Bounds.Moved(o.world);
            var above = "";
            for (var p = o.parent; p != null; p = p.parent) above += "<" + p.name;
            return $"'{o.name}{above}' {o.type} {o.colour} x {b.min.x:0.0}..{b.max.x:0.0} y {b.min.y:0.00}..{b.max.y:0.00} z {b.min.z:0.0}..{b.max.z:0.0} corners {o.shape.Corners} copies {o.copies?.Length / 16}";
        }
        var asked = (Environment.GetEnvironmentVariable("ORBIT_AT") ?? "").Split(' ', StringSplitOptions.RemoveEmptyEntries);
        var kinds = top.Everything().Where(o => o.IsMesh).GroupBy(o => o.name).OrderByDescending(x => x.Count()).Take(12).Select(x => $"{x.Count()} '{x.Key}'");
        File.WriteAllLines(to + ".txt", new[] { "meshes: " + string.Join(", ", kinds) }.Concat(asked.Select(at => (at, who: whose[int.Parse(at.Split(',')[1]) * W + int.Parse(at.Split(',')[0])])).Select(x => $"at {x.at}: {(x.who < 0 ? "nothing" : Tell(things[x.who]))}"))
            .Concat(whose.Where(i => i >= 0).GroupBy(i => i).OrderByDescending(x => x.Count()).Take(60).Select(x => $"{x.Count() * 100.0 / (W * H):0.0}% {Tell(things[x.Key])}")));
    }
}
