// The new game's half (compare.sh runs it): does the same to the same people as old.ts and says what on them differs.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using Newtonsoft.Json.Linq;
using PaidLeave.People;
using PaidLeave.Sculpting;
using PaidLeave.Three;
using Mesh = PaidLeave.Three.Mesh;

public static class Program
{
    const double ENOUGH = 1e-5;
    static double[] Nums(JToken a) => a.Select(v => (double)v).ToArray();
    static Vector3 Spot(JToken a) { var n = Nums(a); return new Vector3(n[0], n[1], n[2]); }

    sealed class Seen1 { public string path; public double[] mid, at; public int count, color; }
    static List<Seen1> Look(Object3D root)
    {
        var all = new List<Seen1>();
        void Walk(Object3D o, bool seen, string path)
        {
            var on = seen && o.visible;
            if (o is Mesh m && on)
            {
                var a = m.geometry.GetAttribute("position");
                var mid = new double[3];
                for (var i = 0; i < a.count; i++) { mid[0] += a.GetX(i) / a.count; mid[1] += a.GetY(i) / a.count; mid[2] += a.GetZ(i) / a.count; }
                all.Add(new Seen1 { path = path, count = a.count, mid = mid, at = m.matrixWorld.elements.Select(x => (double)x).ToArray(), color = m.material.color?.GetHex() ?? -1 });
            }
            for (var i = 0; i < o.children.Count; i++) Walk(o.children[i], on, $"{path}/{i}");
        }
        Walk(root, true, "");
        return all;
    }

    public static int Main(string[] args)
    {
        // The old game's officers have thinner arms.
        PaidLeave.Sculpting.Anatomy.OfficerArms = PaidLeave.Sculpting.Anatomy.OwnArms = 1;
        int bad = 0, all = 0;
        var who = "";
        void Say(string what, List<string> faults)
        {
            all++;
            if (faults.Count > 0) bad++;
            Console.WriteLine($"{(faults.Count > 0 ? "DIFFERS" : "same   ")} {who} {what}");
            foreach (var f in faults.Take(12)) Console.WriteLine("          " + f);
            if (faults.Count > 12) Console.WriteLine($"          and {faults.Count - 12} more");
        }
        double Off(double[] a, double[] b) => a.Length != b.Length ? 1e9 : a.Length == 0 ? 0 : a.Zip(b, (x, y) => Math.Abs(x - y)).Max();

        var people = new PeopleMaker();
        var camera = new PerspectiveCamera(70, 1.6, 0.05, 200);
        camera.position.Set(0.5, 1.5, 3);
        camera.UpdateMatrixWorld(true);
        IPerson h = null;
        foreach (var line in File.ReadLines(args[0]))
        {
            var o = JObject.Parse(line);
            switch ((string)o["op"])
            {
                case "new":
                    who = $"person {o["n"]}";
                    h = people.Make(PaidLeave.Sculpting.Look.Read((JObject)o["look"]), new Group());
                    h.Bones.gun.visible = (bool)o["gun"];
                    h.Bones.knife.visible = false;
                    break;
                case "frame":
                {
                    var t = (double)o["t"];
                    people.Begin(camera, 1, t);
                    var at = new Seen { x = 1, z = 3, y = 1.3 };
                    h.Bones.root.position.Set(0, 0, 0);
                    h.Bones.root.rotation.Set(0, 0.2, 0);
                    h.ApplyLivePose(Nums(o["p"]), new LifeInput { t = t, x = 0, z = 0, yaw = 0.2, lookAt = at, eyes = 1.4, voice = 0 });
                    h.Bones.root.UpdateMatrixWorld(true);
                    h.SetFace(new FaceInput { mood = (string)o["face"], opening = 1, eyes = 0, t = t, gaze = at });
                    h.Update(t);
                    break;
                }
                case "hold": h.Dressed.carry.Hold((string)o["kind"]); break;
                case "wear": h.Dressed.carry.Wear(o["kinds"].Select(k => (string)k).ToList()); break;
                case "carve":
                    h.SetClock((double)o["t"]);
                    h.Carve(Bones.Named((string)o["part"]), Spot(o["at"]), (double)o["radius"], (uint)o["seed"]);
                    break;
                case "jolt": h.Jolt((double)o["t"], 1, 0.5, 0.6, 1, 0.1); break;
                case "big": h.SetBig((bool)o["on"]); break;
                case "pants": h.SetPants((bool)o["on"]); break;
                case "bare": h.SetBare((bool)o["on"]); break;
                case "lost": h.SetLost(o["limbs"].Select(l => new PaidLeave.Sim.LostLimb { limb = (string)l }).ToList()); break;
                case "cuffs": h.Dressed.SetCuffs((bool)o["on"]); break;
                case "look": h.SetLook(PaidLeave.Sculpting.Look.Read((JObject)o["look"])); break;
                case "heal": h.Heal(); break;
                case "ask":
                {
                    var (part, at, dir) = (Bones.Named((string)o["part"]), Spot(o["at"]), Spot(o["dir"]));
                    var (enter, exit) = h.Probe(part, at, dir, 1.2);
                    double[] V(Vector3 v) => v == null ? new double[0] : new[] { v.x, v.y, v.z };
                    var faults = new List<string>();
                    if (Off(V(enter), Nums(o["enter"])) > ENOUGH) faults.Add($"goes in at {string.Join(" ", V(enter))}, was {o["enter"].ToString(Newtonsoft.Json.Formatting.None)}");
                    if (Off(V(exit), Nums(o["exit"])) > ENOUGH) faults.Add($"comes out at {string.Join(" ", V(exit))}, was {o["exit"].ToString(Newtonsoft.Json.Formatting.None)}");
                    if (enter != null && (string)o["hit"] is string hit)
                    {
                        var got = h.PartHit(part, enter, dir);
                        if (got != Bones.Named(hit)) faults.Add($"hits {got}, was {hit}");
                        var colour = h.ColorAt(part, enter);
                        if (colour != (int?)o["color"]) faults.Add($"colour {colour:x}, was {(int?)o["color"]:x}");
                    }
                    Say($"shot at the {o["part"]}", faults);
                    break;
                }
                case "show":
                {
                    h.Bones.root.UpdateMatrixWorld(true);
                    var now = Look(h.Bones.root);
                    var faults = new List<string>();
                    var was = o["all"].Select(m => new Seen1 { path = (string)m["path"], count = (int)m["count"], mid = Nums(m["mid"]), at = Nums(m["at"]), color = (int)m["color"] }).ToList();
                    if (now.Count != was.Count) faults.Add($"{now.Count} things on them, was {was.Count}");
                    var by = now.ToDictionary(m => m.path);
                    // What hangs on one joint may hang there in another order: that shows nowhere.
                    foreach (var w in was.Where(w => !by.ContainsKey(w.path)))
                    {
                        var moved = now.FirstOrDefault(n => by.ContainsKey(n.path) && !was.Any(x => x.path == n.path) && n.count == w.count && n.color == w.color && Off(n.at, w.at) < ENOUGH);
                        if (moved == null) continue;
                        by.Remove(moved.path);
                        by[moved.path = w.path] = moved;
                    }
                    foreach (var w in was)
                    {
                        if (!by.Remove(w.path, out var n)) { faults.Add($"{w.path}: missing ({w.count} points, {w.color:x})"); continue; }
                        if (n.count != w.count) faults.Add($"{w.path}: {n.count} points, was {w.count}");
                        else if (Off(n.mid, w.mid) > ENOUGH) faults.Add($"{w.path}: shape off by {Off(n.mid, w.mid):0.000000} ({w.count} points)");
                        if (Off(n.at, w.at) > ENOUGH) faults.Add($"{w.path}: place off by {Off(n.at, w.at):0.000000} ({w.count} points)");
                        if (n.color != w.color) faults.Add($"{w.path}: colour {n.color:x}, was {w.color:x}");
                    }
                    foreach (var n in by.Values) faults.Add($"{n.path}: new ({n.count} points, {n.color:x})");
                    Say($"{o["name"]} ({was.Count} things)", faults);
                    break;
                }
            }
        }
        Console.WriteLine($"{all - bad} of {all} the same");
        return bad > 0 ? 1 : 0;
    }
}
