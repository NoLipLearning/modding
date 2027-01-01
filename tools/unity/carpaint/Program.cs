using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using Microsoft.ClearScript;
using Microsoft.ClearScript.JavaScript;
using Microsoft.ClearScript.V8;
using Newtonsoft.Json.Linq;
using PaidLeave.Sim;
using Js = PaidLeave.Town.Js;
using CarView = PaidLeave.CarPaint.CarView;
using PaidLeave;
using PaidLeave.CarPaint;
using PaidLeave.Three;
using PaidLeave.Town;

/// Builds every vehicle both ways, the browser's in a JavaScript engine beside this, and lays the two side by side.
static class Program
{
    static readonly List<float[]> lists = new();
    static readonly List<string> wrong = new();
    static double most;
    static int nodes, meshes, corners, materials, pictures, orders;
    static string now;
    static void Tell(string s) { if (wrong.Count < 60) wrong.Add($"{now}: {s}"); else wrong.Add(null); }
    static void Same(string what, object a, object b) { if (!Equals(a, b)) Tell($"{what}: {b}, not {a}"); }
    static void Near(string what, IReadOnlyList<double> a, IReadOnlyList<double> b, double by = 1e-5)
    {
        if (a.Count != b.Count) { Tell($"{what}: {b.Count} numbers, not {a.Count}"); return; }
        var off = 0.0;
        for (var i = 0; i < a.Count; i++) off = Math.Max(off, Math.Abs(a[i] - b[i]) is var d && double.IsNaN(d) ? 9 : d);
        most = Math.Max(most, off);
        if (off > by) Tell($"{what}: off by {off}");
    }
    static double[] L(JToken t) => t.Select(x => (double)x).ToArray();
    static double[] D(float[] f) => Array.ConvertAll(f, x => (double)x);

    static readonly string[] Orders = (string[])typeof(Page).GetField("Orders", System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Static).GetValue(null);
    static readonly HashSet<string> Wordy = new() { "fillText", "strokeText", "fillStyle", "strokeStyle", "lineCap", "lineJoin", "shadowColor", "globalCompositeOperation", "font", "textAlign", "textBaseline", "filter" };
    static void Picture(string what, JArray a, List<double> o)
    {
        var b = new List<object>();
        for (var i = 0; i < o.Count;)
        {
            var name = Orders[(int)o[i]];
            var n = (int)o[i + 1];
            var l = o.Skip(i + 2).Take(n).Select(x => (object)x).ToArray();
            if (name == "drawImage") l[0] = 0.0;
            else if (Wordy.Contains(name) && n > 0)
            {
                if ((double)l[0] >= 0) l[0] = Page.Words[(int)(double)l[0]];
                else for (var k = 2 - (int)(double)l[0]; k < n; k += 2) l[k] = Page.Words[(int)(double)l[k]];
            }
            b.Add(name);
            b.AddRange(l);
            i += 2 + n;
        }
        orders += b.Count(x => x is string s && Orders.Contains(s));
        if (a.Count != b.Count) { Tell($"{what}: {b.Count} words of orders, not {a.Count}"); return; }
        for (var i = 0; i < b.Count; i++)
            if (a[i].Type == JTokenType.String ? !Equals((string)a[i], b[i]) : !(b[i] is double d && Math.Abs(d - (double)a[i]) < 1e-9)) { Tell($"{what}: order word {i} is {b[i]}, not {a[i]}"); return; }
    }

    static void Compare(string json, Object3D root)
    {
        var t = JObject.Parse(json);
        root.UpdateMatrixWorld(true);
        // Which of theirs is which of ours: the same thing shared by the same parts.
        var (mats, geos, pics) = (new Dictionary<int, Material>(), new Dictionary<int, BufferGeometry>(), new Dictionary<int, PaidLeave.Three.Source>());
        bool First<T>(string what, Dictionary<int, T> all, int i, T x) where T : class
        {
            if (all.TryGetValue(i, out var had)) { if (had != x) Tell($"{what}: another one than before"); return false; }
            if (all.ContainsValue(x)) Tell($"{what}: shared, and should not be");
            all[i] = x;
            return true;
        }
        void Tex(string what, JToken a, Texture b)
        {
            if (a.Type == JTokenType.Null || b == null) { Same(what, a.Type == JTokenType.Null, b == null); return; }
            Same(what + " colours", (bool)a["srgb"], b.srgb);
            Same(what + " sharpness", (double)a["sharp"], b.anisotropy);
            Same(what + " flip", (bool)a["flip"], b.flipY);
            Same(what + " edge", (bool)a["wrap"], b.wrapS == Wrap.Clamp);
            b.UpdateMatrix();
            Near(what + " place", L(a["at"]), b.matrix.elements);
            var i = (int)a["pic"];
            if (!First(what, pics, i, b.source)) return;
            pictures++;
            Same(what + " size", ((double)t["P"][i]["w"], (double)t["P"][i]["h"]), ((double)b.source.width, (double)b.source.height));
            Picture(what, (JArray)t["P"][i]["orders"], b.source.canvas.orders);
        }
        var at = 0;
        void Walk(Object3D o, string path)
        {
            var n = t["N"][at++];
            var where = $"{path}/{o.name}{(o.userData.TryGetValue("part", out var q) ? $"[{q}]" : "")}";
            nodes++;
            Same(where + " kind", (string)n["type"], o is Mesh ? "Mesh" : "Group");
            Same(where + " name", (string)n["name"], o.name);
            Same(where + " seen", (bool)n["visible"], o.visible);
            Same(where + " casts", (bool)n["cast"], o.castShadow);
            Same(where + " takes shadow", (bool)n["get"], o.receiveShadow);
            Same(where + " order", (double)n["order"], o.renderOrder);
            Same(where + " turning order", (string)n["turn"], o.rotation.order);
            Near(where + " place", L(n["at"]), o.matrix.elements);
            Near(where + " place in the world", L(n["world"]), o.matrixWorld.elements);
            string Data(object d) => d switch { Dictionary<string, object> m => "{" + string.Join(",", m.OrderBy(p => p.Key, StringComparer.Ordinal).Select(p => p.Key + ":" + Data(p.Value))) + "}", JObject j => Data(j.Properties().ToDictionary(p => p.Name, p => (object)p.Value)), JValue v => Data(v.Value), bool b => b ? "yes" : "no", string s => s, null => "", _ => Js.Str(Convert.ToDouble(d)) };
            Same(where + " notes", Data(n["data"]), Data(o.userData));
            if (o is Mesh me && n["geo"] != null)
            {
                meshes++;
                var g = me.geometry;
                if (First(where + " shape", geos, (int)n["geo"], g))
                {
                    var a = t["G"][(int)n["geo"]];
                    corners += g.attributes.position.count;
                    Near(where + " corners", D(lists[(int)a["at"]]), D(g.attributes.position.array));
                    Near(where + " normals", D(lists[(int)a["out"]]), D(g.attributes.normal.array));
                    Near(where + " picture places", D(lists[(int)a["uv"]]), D(g.attributes.uv.array));
                    var i = a["index"].Type == JTokenType.Null ? null : a["index"].Select(x => (int)x).ToArray();
                    Same(where + " triangles", i == null ? "" : string.Join(",", i), g.index == null ? "" : string.Join(",", g.index.array));
                }
                var m = me.material;
                if (First(where + " material", mats, (int)n["mat"], m))
                {
                    materials++;
                    var a = t["M"][(int)n["mat"]];
                    Same(where + " material", (string)a["type"], m.GetType().Name);
                    Near(where + " colour", L(a["color"]), new[] { m.color.r, m.color.g, m.color.b }, 1e-6);
                    if (a["emissive"].Type != JTokenType.Null) Near(where + " glow", L(a["emissive"]), new[] { m.emissive.r, m.emissive.g, m.emissive.b }, 1e-6);
                    else Same(where + " glow", null, m.emissive);
                    if (a["ramp"].Type != JTokenType.Null) Same(where + " ramp", string.Join(",", L(a["ramp"])), string.Join(",", m.gradientMap.source.data));
                    foreach (var (name, mine) in new (string, double)[] { ("k", m.emissiveIntensity), ("opacity", m.opacity), ("side", (int)m.side), ("blending", (int)m.blending), ("alphaTest", m.alphaTest), ("factor", m.polygonOffsetFactor), ("units", m.polygonOffsetUnits) })
                        Same($"{where} {name}", (double)a[name], mine);
                    foreach (var (name, mine) in new (string, bool)[] { ("transparent", m.transparent), ("depthWrite", m.depthWrite), ("depthTest", m.depthTest), ("vertexColors", m.vertexColors), ("flat", m.flatShading), ("visible", m.visible), ("offset", m.polygonOffset), ("fog", m.fog), ("own", m.self != null) })
                        Same($"{where} {name}", (bool)a[name], mine);
                    Tex(where + " picture", a["map"], m.map);
                    Tex(where + " light picture", a["emissiveMap"], m.emissiveMap);
                }
            }
            if ((int)n["children"] != o.children.Count) throw new Exception($"{now}: {where} has {o.children.Count} parts, not {n["children"]}");
            for (var i = 0; i < o.children.Count; i++) Walk(o.children[i], $"{path}/{i}");
        }
        Walk(root, "");
    }

    static object Mine(JObject s)
    {
        var root = new Group();
        string what = (string)s["what"];
        if (what == "preview")
        {
            var c = new Page { width = 320, height = 140 };
            CarPictures.DrawLiveryPreview(c, PaidLeave.Front.Locker.LiveryOf((string)s["id"]));
            return c.orders;
        }
        if (what == "body")
        {
            var b = PaintedCars.Body((string)s["type"], (bool)s["police"]);
            foreach (var set in new[] { b.body, b.door, b.rearDoor ?? new Table<BufferGeometry>() })
                foreach (var (k, geo) in set) root.Add(new Mesh(geo, new MeshBasicMaterial()) { name = k });
            foreach (var a in b.axles)
            {
                var o = new Group { name = a.key };
                o.position.Set(0, a.r, a.z);
                o.Add(new Group().Add(new Group()));
                root.Add(o);
            }
            return root;
        }
        if (what == "gurney")
        {
            var g = PaintedCars.Gurney(root);
            if (s["set"] is JArray l) g.set((double)l[0], (bool)l[1], (bool)l[2]);
            return root;
        }
        PaintedCars.SetLivery((string)s["livery"] ?? "classic");
        CarView v = null;
        if (what == "car") v = PaintedCars.Car(s["look"].ToObject<CarLook>(), root, s["pos"] is { } p ? new Vector3((double)p["x"], (double)p["y"], (double)p["z"]) : null);
        if (what == "ambulance") v = PaintedCars.Ambulance(root, (bool?)s["plain"] == true);
        if (what == "fireEngine") v = PaintedCars.FireEngine(root);
        if (what == "railTruck") v = PaintedCars.RailTruck(root);
        if (what == "road")
        {
            v = PaintedCars.OnTheRoad((string)s["kind"], (double?)s["car"]["color"] ?? 0x6e7378, root);
            v.group.rotation.order = "YXZ";
            // (The browser's is running already: its beacon turns.)
            if (v.beacon != null) v.beacon.emissiveIntensity = 0.4;
            if (s["car"]["blink"] is { } side) foreach (var m in PaintedCars.Blinkers(v.group)) m.visible = Convert.ToDouble(m.userData["side"]) == (double)side;
        }
        if ((bool?)s["burn"] == true) PaintedCars.Burn(v.group);
        if (s["glass"] is { } broken) v.setGlass((int)broken);
        if (s["window"] is { } shut) v.setWindow((double)shut);
        if (s["doors"] is { } open) { var d = (double)open; v.openBack(d, d / 2); v.openCab(d, d / 3); }
        return root;
    }

    static IEnumerable<string> All()
    {
        foreach (var type in new[] { "sedan", "hatch", "pickup", "workTruck", "patrolSuv" })
            foreach (var police in new[] { "false", "true" }) yield return $"{{what:'body',type:'{type}',police:{police}}}";
        foreach (var type in new[] { "sedan", "hatch", "pickup", "workTruck" })
        {
            yield return $"{{what:'car',look:{{color:{0x335577},type:'{type}',plate:'KPL-4410'}}}}";
            yield return $"{{what:'car',look:{{color:{0xa02020},type:'{type}',plate:'AB-1',was:'KX-77',door:true,tailOn:true}},pos:{{x:3,y:1,z:-2}},glass:63}}";
        }
        yield return "{what:'car',look:{color:255,type:'workTruck',plate:'W-1',door:true},window:0.6,glass:4}";
        // (What lies about in them, their seats and what is in the bed follow from the plate: between them these have everything.)
        for (var i = 0; i < 24; i++) yield return $"{{what:'car',look:{{color:{i * 70001},plate:'AB-{i * 137}'}},glass:{i * 5 % 64}}}";
        yield return "{what:'car',look:{color:16777215}}";
        foreach (var l in new[] { "classic", "retro", "gold", "unmarked", "nonsense" })
        {
            yield return $"{{what:'car',livery:'{l}',look:{{color:1777204,police:true,door:true,plate:'HC-0012'}}}}";
            yield return $"{{what:'preview',id:'{l}'}}";
        }
        yield return "{what:'car',look:{color:1777204,police:true,plate:'PD',headOn:true},glass:21}";
        yield return "{what:'car',look:{color:1777204,police:true,plate:'PD',type:'patrolSuv'},glass:42}";
        yield return "{what:'car',look:{color:1777204,police:true,plate:'HC-0907',type:'patrolSuv',door:true,tailOn:true},glass:63}";
        yield return "{what:'ambulance'}";
        yield return "{what:'ambulance',plain:true,doors:1.2,glass:5}";
        yield return "{what:'ambulance',burn:true}";
        yield return "{what:'fireEngine'}";
        yield return "{what:'railTruck'}";
        yield return "{what:'gurney'}";
        yield return "{what:'gurney',set:[0.35,true,true]}";
        yield return "{what:'road',kind:'car',car:{color:5597999}}";
        yield return "{what:'road',kind:'police',car:{police:true,blink:1,strips:2}}";
        yield return "{what:'road',kind:'suv',car:{police:true,suv:true,blink:-1}}";
        yield return "{what:'road',kind:'ambulance',car:{ambulance:true}}";
        yield return "{what:'road',kind:'fireEngine',car:{ambulance:true,engine:true}}";
        yield return "{what:'road',kind:'railTruck',car:{hirail:true}}";
    }

    static int Main(string[] args)
    {
        if (args[0] == "drive") return Drive.Run() + Drive.Coop();
        using var js = new V8ScriptEngine();
        js.Execute("globalThis.hosts = {}; globalThis.host = { Log() {}, Bytes() { return null; } };");
        var hosts = (ScriptObject)js.Global.GetProperty("hosts");
        hosts.SetProperty("vehicles", new VehicleHost());
        hosts.SetProperty("Floats", new Func<object, int>(a => { lists.Add(((ITypedArray<float>)a).ToArray()); return lists.Count - 1; }));
        js.Execute(File.ReadAllText(args[0]));
        if (args.Length > 1)
        {
            if (args[1] == "springs") { hosts.SetProperty("cars", new Cars()); hosts.SetProperty("crumple", new Crumple()); }
            return Drive.Compare(js, lists, args[1] == "springs") > 0 ? 1 : 0;
        }
        var n = 0;
        foreach (var said in All())
        {
            var s = JObject.Parse(said);
            now = said;
            lists.Clear();
            var t = (string)js.Invoke("build", s.ToString());
            var before = wrong.Count;
            try
            {
                if (Mine(s) is Object3D o) Compare(t, o);
                else Picture("preview", JArray.Parse(t), (List<double>)Mine(s));
            }
            catch (Exception e) { Tell(e.Message); }
            n++;
            if (wrong.Count > before) Console.WriteLine($"{wrong.Count - before} wrong in {said}");
        }
        foreach (var w in wrong) if (w != null) Console.WriteLine(w);
        Console.WriteLine($"{n} vehicles and pictures: {nodes} things, {meshes} meshes, {corners} corners, {materials} materials, {pictures} pictures with {orders} orders; the most any number is off: {most}");
        Console.WriteLine(wrong.Count == 0 ? "All the same." : $"{wrong.Count} wrong");
        return wrong.Count == 0 ? 0 : 1;
    }
}
