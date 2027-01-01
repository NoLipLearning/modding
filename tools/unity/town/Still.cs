using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Text.Json;
using PaidLeave.Core;
using PaidLeave.Three;
using PaidLeave.Town;
using Json = PaidLeave.Sim.Json;
using Level = PaidLeave.Sim.Level;

/// The C# side of still.mjs.
public static class Still
{
    sealed class Nobody : ISceneHost
    {
        public void Shape(int id, int kind, float[] at, float[] n, float[] uv, float[] c, int cSize, int[] index, float[] bone, float[] weight, float[] rest) { }
        public void Dress(int id, float[] edge, float[] cloth, float[] paint, float[] mask) { }
        public void Parts(int id, (int start, int count)[] parts) { }
        public void Paint(int id, PaintLook p) { }
        public void Picture(int id, int w, int h, double[] orders, IReadOnlyList<string> words, PictureLook how) { }
        public void Dots(int id, byte[] data) { }
        public void Image(int id, byte[] data) { }
        public void Let(Left what, int id) { }
        public void Fur(int id, IReadOnlyDictionary<string, double[]> coat, float[] table, int wide, int high) { }
        public void Sky(IReadOnlyDictionary<string, object> numbers) { }
        public void Sky(Color plain) { }
    }

    static StillTown Build(JsonElement asked)
    {
        TimeOfDay.SetRenderTime(asked[1].GetString());
        var look = asked[2].GetString();
        return new StillTown(Json.Read<Level>(asked[0].GetString()), asked[3].GetDouble(), look == null ? null : Json.Read<NightLook>(look), asked[4].GetBoolean());
    }

    /// Writes down what stands still in every place that was asked for.
    public static void Pieces(string dir, string call)
    {
        var (all, extras) = (new List<object>(), 0);
        foreach (var asked in JsonDocument.Parse(File.ReadAllText($"{dir}/{call}.asked.json")).RootElement.EnumerateArray())
        {
            var town = Build(asked);
            all.Add(new { still = town.pieces.SelectMany(p => new[] { p.index, p.inner, p.meshes, p.corners, p.sum }).ToArray(), town.live.what });
            // What every call here brings has to go in and come out again.
            var at = town.live.view;
            foreach (var site in town.level.sites ?? new List<PaidLeave.Sim.Site>())
            {
                if (site.adds == null) continue;
                var look = asked[2].GetString();
                var extra = new LiveTown(new LevelView(town.level, 8, at.scene, look == null ? null : Json.Read<NightLook>(look), new Additions { props = site.adds.props ?? new List<PaidLeave.Sim.Prop>(), lights = site.adds.lights ?? new List<PaidLeave.Sim.Light>(), parent = at.root, lamps = at.lamps }));
                extra.view.Update(1);
                extra.view.ApplyPieces(null, 1);
                extra.view.Dispose();
                extras++;
            }
        }
        Console.WriteLine($"{call}: {extras} calls put their things into the place and took them out again");
        File.WriteAllText($"{dir}/{call}.pieces.json", JsonSerializer.Serialize(all));
    }

    static double V(double n) => Math.Floor(n * 100 + 0.5) / 100;
    static double[] Line(Mesh m, out string paint)
    {
        var at = m.geometry.attributes.position;
        var all = new List<double> { at.count, m is InstancedMesh i ? i.count : 1, m.castShadow ? 1 : 0, m.renderOrder };
        paint = string.Join(" ", m.All().Select(q => string.Join("/", new[] { q.color.r, q.color.g, q.color.b }.Concat(q.emissive == null ? new double[0] : new[] { q.emissive.r, q.emissive.g, q.emissive.b }.Select(x => x * q.emissiveIntensity)).Append(q.opacity).Select(x => V(x).ToString()))));
        foreach (var k in new[] { 0, at.count - 1 })
        {
            var p = new Vector3(at.GetX(k), at.GetY(k), at.GetZ(k)).ApplyMatrix4(m.matrixWorld);
            all.AddRange(new[] { p.x, p.y, p.z });
        }
        return all.ToArray();
    }

    /// Whether the C#'s picture is what was left out of the old one. False if not.
    public static bool Held(string dir, string call)
    {
        var held = JsonDocument.Parse(File.ReadAllText($"{dir}/{call}.held.json")).RootElement;
        var asked = JsonDocument.Parse(File.ReadAllText($"{dir}/{call}.asked.json")).RootElement;
        var town = Build(asked[held.GetProperty("place").GetInt32()]);
        var scene = new SceneList(new Nobody());
        scene.roots.Add(town.group);
        scene.roots.Add(town.live.view.root);
        var good = true;
        var (n, meshes) = (0, 0);
        var eye = new PerspectiveCamera();
        var (stillN, alive, covered, away) = (0, new List<Object3D>(), new List<Object3D>(), new int[0]);
        PaidLeave.Sim.Table<PaidLeave.Sim.PieceState> acts = null;
        void Cover() { covered.Clear(); foreach (var i in away) if (alive[i].visible) { alive[i].visible = false; covered.Add(alive[i]); } }
        foreach (var picture in held.GetProperty("pictures").EnumerateArray())
        {
            foreach (var line in picture.GetProperty("said").EnumerateArray())
            {
                // The same as TownHost.Frame.
                if (line[0].GetString() == "frame")
                {
                    var now = JsonDocument.Parse(line[1].GetString()).RootElement.EnumerateArray().Select(x => x.ValueKind == JsonValueKind.Null ? double.NaN : x.GetDouble()).ToArray();
                    foreach (var o in covered) o.visible = true;
                    if (line[2].ValueKind == JsonValueKind.String) acts = Json.Read<PaidLeave.Sim.Table<PaidLeave.Sim.PieceState>>(line[2].GetString());
                    if (!double.IsNaN(now[0])) { town.live.view.Update(now[0]); town.live.view.ShiftAt(double.IsNaN(now[2]) ? (double?)null : now[2]); }
                    if (!double.IsNaN(now[1])) town.live.view.ApplyPieces(acts, now[1]);
                    Cover();
                    continue;
                }
                if (line[0].GetString() == "move")
                {
                    var rows = line.EnumerateArray().Skip(1).Select(x => x.GetDouble()).ToArray();
                    foreach (var o in covered) o.visible = true;
                    town.live.Move(rows, rows.Length / LiveTown.Row);
                    Cover();
                    continue;
                }
                var numbers = line.EnumerateArray().Skip(1).Select(x => x.GetInt32());
                if (line[0].GetString() == "take") stillN += town.Take(numbers);
                else if (line[0].GetString() == "live") alive.AddRange(town.live.Take(numbers));
                else if (line[0].GetString() == "wedge") town.live.Wedge(line[1].GetInt32(), line[2].GetInt32() == 1);
                else if (line[0].GetString() == "hide")
                {
                    town.Hide(numbers.Where(i => i < stillN));
                    foreach (var o in covered) o.visible = true;
                    away = numbers.Where(i => i >= stillN).Select(i => i - stillN).ToArray();
                    Cover();
                }
                else town.group.visible = numbers.First() == 1;
            }
            var at = picture.GetProperty("eye").EnumerateArray().Select(x => x.GetDouble()).ToArray();
            (eye.matrixWorld.elements[12], eye.matrixWorld.elements[13], eye.matrixWorld.elements[14]) = (at[0], at[1], at[2]);
            scene.Collect(eye);
            var ours = new List<(double[] at, string paint)>();
            foreach (var root in scene.roots) root.TraverseVisible(o => { if (o is Mesh m && m.All().First().color != null && !(o is Points || o is Sprite || o is PaidLeave.Three.Line)) ours.Add((Line(m, out var p), p)); });
            var theirs = picture.GetProperty("held").EnumerateArray().Select(x => JsonDocument.Parse(x.GetString()).RootElement).ToList();
            var missing = new List<string>();
            foreach (var t in theirs)
            {
                var paint = t[4].GetString();
                var place = t.EnumerateArray().Where((_, i) => i != 4).Select(x => x.GetDouble()).ToArray();
                // Rounded halves may fall either way, so the paint's numbers are held side by side too.
                bool Paint(string p) { var (a, b) = (p.Split('/', ' '), paint.Split('/', ' ')); return a.Length == b.Length && !a.Where((x, i) => Math.Abs(double.Parse(x) - double.Parse(b[i])) > 0.011).Any(); }
                var i = ours.FindIndex(o => !o.at.Where((x, k) => Math.Abs(x - place[k]) > 0.011).Any() && Paint(o.paint));
                if (i >= 0) ours.RemoveAt(i); else missing.Add(t.ToString());
            }
            n++;
            meshes = theirs.Count;
            if (missing.Count + ours.Count == 0) continue;
            good = false;
            Console.WriteLine($"{call}, picture {n}: {missing.Count} meshes are nowhere, first {missing.FirstOrDefault()}; {ours.Count} too many, first {(ours.Count > 0 ? string.Join(",", ours[0].at) + " " + ours[0].paint : "")}");
        }
        var took = new List<double>();
        for (var i = 0; i < 60; i++)
        {
            var from = Stopwatch.GetTimestamp();
            scene.Collect(eye);
            took.Add((Stopwatch.GetTimestamp() - from) * 1000d / Stopwatch.Frequency);
        }
        Console.WriteLine($"{call}: {(good ? "the same" : "DIFFERENT")}, {meshes} meshes held by Unity, one picture of them in {took.Skip(30).OrderBy(x => x).ElementAt(15):0.000} ms");
        return good;
    }
}
