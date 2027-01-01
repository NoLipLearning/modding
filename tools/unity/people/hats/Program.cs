using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.People;
using PaidLeave.Three;
using PaidLeave.Sculpting;
using Mesh = PaidLeave.Three.Mesh;

/// Does hair or skin show through a hat? Draws every hat on every hairdo, on a resting, a cross and a stretched face, from many sides, and counts the spots
/// of the head that have hat right above and right below them. Not the visor and the head lamp, which are open on top, nor the bobble of the Santa hat. `dotnet run --project tools/unity/people/hats -c Release`; `cap` as an argument: only that one.
static class Program
{
    const double Dot = 0.0025;
    const int N = 200;
    static readonly string[] HATS = { "cap", "beanie", "hardhat", "fireHelmet", "chiefHelmet", "santa" };
    static readonly string[] HAIRDOS = { "short", "long", "buzz", "bald", "bun", "curly", "set", "crop", "bob" };
    static readonly (string name, HeadBend bend)[] FACES =
    {
        ("resting", new HeadBend()), ("cross", new HeadBend { brow = 1 }), ("stretched", new HeadBend { st = 1.25, brow = 1.3 }), ("squashed", new HeadBend { st = 0.8, brow = 1 }),
        ("nodding", new HeadBend { lean = 0.25, st = 0.9 }), ("swung", new HeadBend { lean = -0.25, sway = 0.2, st = 1.1 }),
    };

    static List<Vector3> Corners(Mesh m, Matrix4 toHead, HeadBend bend)
    {
        var (p, index, list) = (m.geometry.GetAttribute("position"), m.geometry.index, new List<Vector3>());
        m.UpdateWorldMatrix(true, false);
        var to = new Matrix4().Copy(toHead).Multiply(m.matrixWorld);
        var all = new Vector3[p.count];
        for (var i = 0; i < p.count; i++) all[i] = FaceBend.BendPoint(bend, new Vector3().FromBufferAttribute(p, i).ApplyMatrix4(to));
        var n = Math.Min(index != null ? index.count : p.count, m.geometry.drawCount);
        for (var i = 0; i < n; i++) list.Add(all[index != null ? (int)index.GetX(i) : i]);
        return list;
    }
    static void Draw(List<Vector3> t, double az, double up, double[] deep, byte[] what, byte me)
    {
        double ca = Math.Cos(az), sa = Math.Sin(az), cu = Math.Cos(up), su = Math.Sin(up);
        (double x, double y, double z) See(Vector3 v)
        {
            double x = v.x * ca - v.z * sa, z = v.x * sa + v.z * ca, y = v.y - 0.25;
            return (x / Dot + N / 2 + 0.31, (y * cu - z * su) / Dot + N / 2 + 0.17, y * su + z * cu);
        }
        for (var i = 0; i + 2 < t.Count; i += 3)
        {
            var (a, b, c) = (See(t[i]), See(t[i + 1]), See(t[i + 2]));
            var area = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
            if (area <= 1e-12) continue; // seen from behind
            int x0 = (int)Math.Max(0, Math.Ceiling(Math.Min(a.x, Math.Min(b.x, c.x)))), x1 = (int)Math.Min(N - 1, Math.Floor(Math.Max(a.x, Math.Max(b.x, c.x))));
            int y0 = (int)Math.Max(0, Math.Ceiling(Math.Min(a.y, Math.Min(b.y, c.y)))), y1 = (int)Math.Min(N - 1, Math.Floor(Math.Max(a.y, Math.Max(b.y, c.y))));
            for (var y = y0; y <= y1; y++)
                for (var x = x0; x <= x1; x++)
                {
                    double u = ((b.x - x) * (c.y - y) - (b.y - y) * (c.x - x)) / area, v = ((c.x - x) * (a.y - y) - (c.y - y) * (a.x - x)) / area, w = 1 - u - v;
                    if (u < 0 || v < 0 || w < 0) continue;
                    var z = u * a.z + v * b.z + w * c.z;
                    if (z > deep[y * N + x]) { deep[y * N + x] = z; what[y * N + x] = me; }
                }
        }
    }

    static int Main(string[] args)
    {
        var people = new PeopleMaker();
        int bad = 0, looked = 0;
        foreach (var hat in HATS)
        {
            if (args.Length > 0 && !args.Contains(hat)) continue;
            var worst = new SortedDictionary<string, int>();
            foreach (var sex in new[] { "m", "f" })
                foreach (var hairdo in HAIRDOS)
                    foreach (var big in new[] { false, true })
                    {
                        var h = (Person)people.Make(Look.Read($"{{\"skin\":14263420,\"top\":{5925514 + (big ? 40 * hairdo.Length : 0)},\"bottom\":2766160,\"hair\":2105376,\"sex\":\"{sex}\",\"hat\":\"{hat}\",\"hairdo\":\"{hairdo}\",\"big\":{(big ? "true" : "false")}}}"), new Group());
                        h.Bones.root.UpdateMatrixWorld(true);
                        var head = h.Body.head;
                        var back = head.matrixWorld.Clone().Invert();
                        var on = new List<Mesh>();
                        foreach (var o in h.Dressed.Hats) o.Traverse(m => { if (m is Mesh k && !(hat == "santa" && m.position.x > 0.03)) on.Add(k); });
                        foreach (var (name, bend) in FACES)
                        {
                            var skull = Corners(head, back, bend);
                            var felt = on.SelectMany(m => Corners(m, back, bend)).ToList();
                            foreach (var az in new[] { 0.0, 0.6, -0.6, 1.57, 3.14 })
                                foreach (var up in new[] { 0.2, 0.35, 0.7, 1.05 })
                                {
                                    var deep = Enumerable.Repeat(-1e9, N * N).ToArray();
                                    var what = new byte[N * N];
                                    Draw(skull, az, up, deep, what, 1);
                                    Draw(felt, az, up, deep, what, 2);
                                    looked++;
                                    var through = 0;
                                    for (var x = 0; x < N; x++)
                                        for (int y = 0, last = -1; y < N; y++)
                                            if (what[y * N + x] == 2)
                                            {
                                                // A gap in a column of hat.
                                                if (last >= 0 && y - last > 1 && y - last < 16) for (var k = last + 1; k < y; k++) through += what[k * N + x] == 1 ? 1 : 0;
                                                last = y;
                                            }
                                    if (through < 4) continue;
                                    var key = $"{name}{(big ? ", big head" : "")}";
                                    worst[key] = Math.Max(worst.TryGetValue(key, out var was) ? was : 0, through);
                                    if (args.Contains("-v")) Console.WriteLine($"  {hat} {sex} {hairdo} {key} from {az} {up}: {through}");
                                }
                        }
                    }
            if (worst.Count > 0) bad++;
            Console.WriteLine($"{hat}: {(worst.Count == 0 ? "nothing shows through" : string.Join("; ", worst.Select(w => $"{w.Key}: {w.Value} dots")))}");
        }
        Console.WriteLine($"{looked} pictures");
        return bad > 0 ? 1 : 0;
    }
}
