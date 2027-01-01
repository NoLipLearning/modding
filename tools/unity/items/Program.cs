using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using PaidLeave.Items;
using PaidLeave.Sculpting;
using PaidLeave.Three;
using PaidLeave.Town;
using Arm = PaidLeave.People.Arm;
using Leg = PaidLeave.People.Leg;
using Mesh = PaidLeave.Three.Mesh;

/// Unity's own held things, clothes, hats and gear, written down for check.mjs in the same words as itemsPage.ts.
public static class Program
{
    static readonly Dictionary<string, List<object>> told = new();
    static List<object> Say(string key, params object[] a)
    {
        if (!told.TryGetValue(key, out var l)) told[key] = l = new List<object>();
        foreach (var x in a)
            switch (x)
            {
                case bool b: l.Add(b ? 1 : 0); break;
                case Vector3 v: l.Add(v.x); l.Add(v.y); l.Add(v.z); break;
                case string s: l.Add(s); break;
                case System.Collections.IEnumerable all: foreach (var y in all) Say(key, y); break;
                default: l.Add(x); break;
            }
        return l;
    }
    static void Shape(List<object> l, BufferGeometry g)
    {
        foreach (var k in g.attributes.Keys.OrderBy(k => k, StringComparer.Ordinal))
        {
            var a = g.attributes[k];
            l.Add(k); l.Add(a.itemSize); l.Add(a.count);
            foreach (var v in a.array) l.Add((double)v);
        }
        l.Add("index"); l.Add(g.index?.count ?? 0);
        if (g.index != null) foreach (var v in g.index.array) l.Add(v);
    }
    static void Paint(List<object> l, Material m)
    {
        var type = m is PersonPaint ? "MeshToonMaterial" : m.GetType().Name;
        l.AddRange(new object[] { type, m.name, m.color.r, m.color.g, m.color.b, m.emissive?.r ?? 0, m.emissive?.g ?? 0, m.emissive?.b ?? 0, m.emissiveIntensity,
            m.opacity, (int)m.side, m.transparent ? 1 : 0, m.vertexColors ? 1 : 0, m.flatShading ? 1 : 0, m.toneMapped ? 1 : 0, m.roughness, m.map != null ? "map" : "" });
    }
    static void Tell(string key, Object3D root)
    {
        root.UpdateMatrixWorld(true);
        var l = Say(key);
        root.Traverse(o =>
        {
            l.AddRange(new object[] { o is Line ? "Line" : o is Mesh ? "Mesh" : "Group", o.name, o.visible ? 1 : 0, o.castShadow ? 1 : 0, o.receiveShadow ? 1 : 0, o.frustumCulled ? 1 : 0, o.children.Count });
            foreach (var v in o.matrixWorld.elements) l.Add(v);
            if (o is Mesh m) { Paint(l, m.material); Shape(l, m.geometry); }
        });
    }
    static object[] Flat((double, double, double) v) => new object[] { v.Item1, v.Item2, v.Item3 };


    static object[] Quat(Quaternion q) => new object[] { q.x, q.y, q.z, q.w };
    static readonly BodyFit FIT = new BodyFit { depth = Out };
    static double Out(Vector3 p) => Math.Sqrt(Math.Pow(p.x / 0.17, 2) + Math.Pow(p.z / 0.13, 2)) * 0.13 - 0.13;

    sealed class Body
    {
        static Group At(Object3D p, double x, double y, double z) { var g = new Group(); g.position.Set(x, y, z); p.Add(g); return g; }
        public readonly Group root = new Group(), hips, spine, neck, held;
        public readonly Arm L, R;
        public readonly Leg LL, RL;
        public Body()
        {
            hips = At(root, 0, 0.95, 0); spine = At(hips, 0, 0.1, 0); neck = At(spine, 0, 0.62, 0);
            Arm A(double s) { var sh = At(spine, 0.22 * s, 0.5, 0); var el = At(sh, 0, -0.28, 0); return new Arm { sh = sh, el = el, hand = At(el, 0, -0.26, 0) }; }
            Leg G(double s) { var hip = At(hips, 0.1 * s, -0.05, 0); return new Leg { hip = hip, knee = At(hip, 0, -0.42, 0) }; }
            (L, R, LL, RL) = (A(1), A(-1), G(1), G(-1));
            root.scale.SetScalar(0.78); root.rotation.y = 0.6; root.position.Set(1, 0, -2);
            held = At(R.hand, 0, 0, 0);
        }
        public Object3D On(string k) => k switch
        {
            "spine" => spine, "neck" => neck, "head" => neck, "hips" => hips, "footL" => LL.knee, "footR" => RL.knee, "handL" => L.hand,
            "thighL" => LL.hip, "thighR" => RL.hip, "shinL" => LL.knee, "shinR" => RL.knee,
            "hipL" => LL.hip, "hipR" => RL.hip, "kneeL" => LL.knee, "kneeR" => RL.knee, _ => throw new Exception(k),
        };
        public Leg[] Legs => new[] { LL, RL };
        public void Bend()
        {
            LL.hip.rotation.Set(-1.1, 0, 0.1); LL.knee.rotation.x = 1.2; RL.hip.rotation.Set(0.3, 0, -0.1); RL.knee.rotation.x = 0.4;
            root.UpdateMatrixWorld(true);
        }
        public Carry Carry(double size = 1) => new Carry(held, On, (f, s) => Say("feet", f?.L ?? "", f?.R ?? "", s), _ => FIT, () => size);
    }

    public static void Main(string[] args)
    {
        Held(); Worn(); Looks(args[1]); People(args[2]);
        File.WriteAllText(args[0], JsonConvert.SerializeObject(told));
    }

    static void Held()
    {
        Say("kinds", Carried.HOLD_KINDS.OrderBy(k => k, StringComparer.Ordinal), Carried.WEAR_KINDS.OrderBy(k => k, StringComparer.Ordinal));
        foreach (var kind in Carried.HOLD_KINDS)
        {
            var b = new Body();
            var c = b.Carry(kind.Length % 2 != 0 ? 0.85 : 1);
            b.R.sh.rotation.Set(-0.5, 0, 0.1); b.R.el.rotation.x = -0.7; b.L.sh.rotation.Set(-0.9, 0, 0.3); b.L.el.rotation.x = -0.9;
            c.Hold(kind);
            c.Update(1);
            Tell("hold " + kind, b.held);
            if (c.InBoth is { } both)
            {
                Say("both " + kind, SecondHand.Take(b.L, both.kind, both.spot, 1));
                foreach (var j in new[] { b.L.sh, b.L.el, b.L.hand }) Say("both " + kind, Quat(j.quaternion));
            }
            if (!(c.Hanging is { } hung)) continue;
            var was = new Bags.BagHold();
            Say("hung " + kind, hung.Shell.Count, hung.Hugged, hung.Shell);
            for (var i = 0; i < 8; i++)
            {
                b.R.sh.rotation.Set(-0.5 + i * 0.05, 0, 0.1); b.R.el.rotation.Set(-0.7, 0, 0); b.R.hand.rotation.Set(0, 0, 0);
                b.root.position.x += 0.02;
                Bags.ClearBag(b.R, hung.spot, hung.Shell, b.On, b.root, (_, p) => Out(p), (_, _) => 0, i > 5 ? p => p.x - 1.2 : null, hung.rest, was, 1 + i / 30.0, i * 0.02, hung.Hugged);
                c.Update(1 + i / 30.0, was.carrier);
                Say("hung " + kind, was.@out, was.front, Quat(b.R.sh.quaternion), Quat(b.R.el.quaternion), Quat(hung.spot.quaternion));
            }
        }
        Tell("pen", Carried.PenInLeft(1));
        {
            var b = new Body();
            var c = b.Carry();
            foreach (var (t, kind, phone) in new (double, string, bool)[] { (0, null, false), (0.03, "donut", false), (0.09, "donut", false), (0.3, "phone", false), (0.4, "phoneEar", false), (0.55, "phoneEar", false), (0.8, "phoneUp", false), (1.2, "papers", true), (1.3, "papers", true), (1.5, "papers", false), (1.6, null, false), (1.65, null, false), (4, "pen", false) })
            {
                c.Hold(kind); c.Phone(phone); c.Update(t);
                Say("taking", c.Kind ?? "", c.Settled, b.held.children.Count);
                foreach (var g in b.held.children)
                {
                    var s = g.GetObjectByName("spot") ?? g.children[0];
                    Say("taking", s.position, Quat(s.quaternion), s.scale.x);
                }
            }
            var floor = new Group();
            new LitterView(floor).Apply(Carried.HOLD_KINDS.OrderBy(k => k, StringComparer.Ordinal).Select((item, i) => new Litter { item = item, x = i, y = 0.1, z = -i, ry = i * 0.3 }).ToList());
            foreach (var g in floor.children) Say("litter", g.position, Quat(g.quaternion), g.scale);
        }
    }

    static void Worn()
    {
        foreach (var kind in Carried.WEAR_KINDS)
        {
            var b = new Body();
            var c = b.Carry();
            Js.Seed(1);
            c.Wear(new List<string> { kind });
            c.Update(1.3);
            b.Bend();
            var laid = new List<Mesh>();
            b.hips.Traverse(o => { if (o.name == Skirt.LAID) laid.Add((Mesh)o); });
            foreach (var m in laid) Skirt.DrapeSkirt(m, b.Legs);
            Tell("wear " + kind, b.root);
        }
    }

    static void Looks(string file)
    {
        var i = -1;
        foreach (JObject o in JArray.Parse(File.ReadAllText(file)))
        {
            i++;
            var c = Look.Read(o);
            var b = new Body();
            var at = new Gear.DetailMounts { hips = b.hips, spine = b.spine, neck = b.neck, hands = new List<Object3D> { b.L.hand, b.R.hand }, shoulders = new List<Object3D> { b.L.sh, b.R.sh }, knees = new List<Object3D> { b.LL.knee, b.RL.knee } };
            var key = $"look {i}";
            var gear = Gear.AddHumanDetail(c, at);
            var w = Outfits.AddWear(c, at, (bool?)o["glasses"] ?? false);
            Say(key, gear.Count, w.meshes.Count, w.loose.Select(x => x.what), w.flap != null, w.skirts?.Count ?? 0);
            Tell(key, b.root);
            b.root.Traverse(m => { if (m is Mesh) Say(key, Cloths.IsCloth(m)); });
            b.Bend();
            if (w.flap != null) Apron.DrapeFlap(w.flap, b.Legs);
            foreach (var m in w.skirts ?? new List<Mesh>()) Skirt.DrapeSkirt(m, b.Legs);
            if (w.flap != null || w.skirts?.Count > 0) Tell($"draped {i}", b.root);
            var hat = w.loose.Find(x => x.what == "hat");
            if (hat == null || !(c.vest || o["salt"] != null)) continue;
            Outfits.ShapeHat(hat.obj, (BigKind)(1 + i % 6));
            Tell("big " + key, b.root);
        }
    }

    static readonly Shapes shapes = new();
    /// The same people, dressed by `Dressed` on the people thread's bones.
    static void People(string file)
    {
        var i = -1;
        foreach (JObject o in JArray.Parse(File.ReadAllText(file)))
        {
            i++;
            var (scene, bones, look) = (new Group(), new PaidLeave.People.Bones(), Look.Read(o));
            scene.Add(bones.root);
            var glasses = (bool?)o["glasses"] ?? false;
            var v = Variant.For(look);
            double Depth(string part, Vector3 p)
            {
                var seg = Segment.Named(part);
                var (w, h) = Chunks.Of(seg.kind, v.big);
                // (A slim trunk is drawn narrower, a heavy one wider: `BUILD_WIDTH` of the browser's body.)
                if (seg.kind == Segment.Kind.Spine || seg.kind == Segment.Kind.Hips) w *= Chunks.Width(look.build);
                return shapes.Get(seg, v, false, true).grid.At(p.x / w, p.y / h, p.z / w) * Math.Min(w, h);
            }
            var d = new Dressed(bones, look, glasses, Depth);
            void Remake(Look next, bool g) { look = next; v = Variant.For(next); d.SetLook(next, g, true); }
            d.OnBody = (f, s) => { (look.left, look.right, look.strapped) = (Foot(f?.L), Foot(f?.R), s); Remake(look, glasses); };
            void Told(string name)
            {
                scene.UpdateMatrixWorld(true);
                scene.Traverse(m =>
                {
                    if (!(m is Mesh q)) return;
                    var p = q.geometry.attributes["position"];
                    Say($"person {i} {name}", p.count, p.array.Sum(x => Math.Abs((double)x)), q.matrixWorld.elements);
                });
            }
            bones.root.position.Set(2, 0, 1);
            bones.root.rotation.y = 0.5;
            bones.LL.hip.rotation.x = -0.6;
            bones.R.sh.rotation.x = -0.4;
            d.carry.Wear(o["wear"]?.ToObject<List<string>>());
            d.carry.Hold((string)o["hold"]);
            d.Update(1, false, (_, _) => 0);
            Told("dressed");
            var off = d.KnockOff(1, 1, 0.5, "all");
            for (var k = 1; k <= 30; k++) d.Update(1 + k * 0.05, false, (_, _) => 0);
            Told("knocked " + (off ? "true" : "false"));
            var other = (JObject)o.DeepClone();
            (other["hat"], other["outfit"], other["big"]) = ("beanie", "judge", !((bool?)o["big"] ?? false));
            var then = Look.Read(other);
            (then.left, then.right, then.strapped) = (look.left, look.right, look.strapped);
            Remake(then, glasses);
            d.Update(3, false, (_, _) => 0);
            Told("another look");
        }
    }
    static Footwear Foot(string k) => k == null ? Footwear.none : (Footwear)Enum.Parse(typeof(Footwear), k);
}
