using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using Newtonsoft.Json;
using PaidLeave.Items;
using PaidLeave.Three;
using PaidLeave.Town;
using Mesh = PaidLeave.Three.Mesh;

/// Unity's own hands and held things, written down for check.mjs in the same words as handsPage.ts.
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

    public static void Main(string[] args)
    {
        // The old game's officers have thinner arms.
        PaidLeave.Sculpting.Anatomy.OfficerArms = PaidLeave.Sculpting.Anatomy.OwnArms = 1;
        Sums(); Hands(); Tools(); Held();
        File.WriteAllText(args[0], JsonConvert.SerializeObject(told));
    }

    static void Sums()
    {
        var curve = new[] { new double[] { 0, 0, 1, 3 }, new[] { 0.2, 1, 1, -2 }, new[] { 0.5, 0.4, 2, -2 }, new[] { 0.5, 0.4, 2, 0 }, new[] { 1.1, 3, 5, 1 } };
        var m = HandMath.Slopes(curve);
        Say("math", (object)m);
        foreach (var (hz, damp) in new[] { (3, 0.7), (5.5, 0.4) })
        {
            var s = HandMath.MakeSpring(hz, damp);
            Say("math", s.lag, s.step, s.w);
            foreach (var t in new[] { -0.1, 0, 0.1, 0.33, 0.7, 1.5 })
            {
                var to = new double[3];
                HandMath.Follow(curve, m, t, s, 0.03, 0, 3, to);
                Say("math", to);
            }
        }
        foreach (var t in new[] { 0, 0.4, 12.345, 3600.7, 98765.4 }) foreach (var salt in new[] { 0, 1, 7, 9999 }) Say("math", HandMath.Roll(t, salt));
    }

    static void Hands()
    {
        foreach (var (k, p) in HandPoses.POSES) Say("pose " + k, p);
        foreach (var (k, g) in Grips.GRIPS) Say("grip " + k, Fingers.FingersFor(g), Fingers.OtherFingers(g));
        foreach (var (k, s) in HandSculpt.HAND_SHAPES)
        {
            foreach (var b in HandSculpt.BonesOf(s)) Say("bones " + k, Flat(b.a), Flat(b.b), b.ra, b.rb, b.slot);
            foreach (var left in new[] { false, true })
            {
                var side = left ? "L" : "R";
                var g = HandSculpt.HandGeometry(s, left);
                Shape(Say($"sculpted {k} {side}"), g);
                Say($"sculpted {k} {side}", g.userData["slot"]);
                foreach (var h in HandRig.StillHand(s, left))
                {
                    Shape(Say($"still {k} {side}"), h);
                    Say($"still {k} {side}", h.userData["slot"]);
                }
            }
        }
        foreach (var left in new[] { false, true })
        {
            var side = left ? "L" : "R";
            var p = HandRig.PalmMesh(left);
            Say("palm " + side, p.position, p.normal, p.slot, p.index);
            var d = HandRig.DigitsLayout(left);
            Say("layout " + side, d.verts, d.index, d.nails);
            foreach (var name in new[] { "splay", "fist", "loose" })
            {
                float[] pos = new float[d.verts * 3], nor = new float[d.verts * 3];
                HandRig.DrawDigits(HandPoses.POSES[name], left ? -1 : 1, pos, nor);
                for (var i = 0; i < 60; i++)
                {
                    var from = new Vector3((i % 10 - 4.5) * 0.02, 0.06 + i / 10 * 0.025, -0.5);
                    var hit = HandRig.DigitHit(pos, from, new Vector3(0.02, 0.01, 1).Normalize());
                    var key = $"shot {name} {side}";
                    Say(key, hit?.digit ?? -1, hit?.row ?? -1);
                    if (hit is not { } at || i % 7 != 0) continue;
                    float[] a = (float[])pos.Clone(), b = (float[])nor.Clone();
                    HandRig.CutDigit(a, b, at);
                    Say(key, a, b, Enumerable.Range(0, d.verts).Select(k => HandRig.StumpRed(k, at)));
                }
            }
            var h = new JointedHand(left);
            Tell($"arm {side} new", h.group);
            var f = left ? -1 : 1;
            var turns = new[] { new Euler(-1.2, 0.2, 0.4), new Euler(0.3, 1.9 * f, -0.4), new Euler(-2, -0.7, 2.2) };
            for (var i = 0; i < 3; i++)
            {
                h.Pose(0.2 * f - i * 0.05, -0.2 + i * 0.1, -0.4 - i * 0.35, new Quaternion().SetFromEuler(turns[i]), HandPoses.POSES[new[] { "open", "fist", "point" }[i]], i * 0.4 - 0.3);
                Tell($"arm {side} {i}", h.group);
            }
            h.SetLook(new HandLook { skin = 0x70442c, glove = 0x223344, guard = 0xffaa00 });
            Tell($"arm {side} look", h.group);
        }
        Say("sleeve", Flat(Sleeve.SHOULDER), Sleeve.UPPER, Sleeve.FORE);
        foreach (var pitch in new[] { -0.8, 0, 0.5 })
            foreach (var flip in new[] { 1, -1 })
            {
                Vector3 s = new Vector3(), e = new Vector3();
                Sleeve.SolveArm(flip, new Vector3(0.1 * flip, -0.3, -0.7), null, pitch, s, e);
                Say("sleeve", s, e);
            }
    }

    static void Tools()
    {
        var taser = new TaserRig();
        Tell("taser new", taser.group);
        Js.Seed(1);
        void Step(string name, bool armed, bool linked, double left, double reload, double dt)
        {
            var (buzz, carryW) = taser.Update(new TaserState { armed = armed, linked = linked, left = left }, reload, dt);
            Say("taser " + name, buzz, carryW, taser.carry, taser.muzzle, taser.Readout, taser.Arcing, taser.Doors);
            Tell("taser " + name, taser.group);
            var page = taser.group.children.OfType<Mesh>().First(m => m.material.map != null).material.map.source.canvas;
            Screen("screen " + name, page.orders);
        }
        Step("ready", true, false, 0, 0, 0.016);
        taser.Fired();
        for (var i = 0; i < 6; i++) Step("cycle " + i, false, true, 4.96 - i * 0.05, 0, 0.0171);
        Step("spent", false, false, 0, 0, 0.5);
        Step("linked", false, true, 0, 0, 0.5);
        foreach (var r in new[] { 0.05, 0.12, 0.2, 0.3, 0.4, 0.47, 0.6, 0.7, 0.8, 0.95 }) Step("load " + Js.Str(r), false, false, 0, r, 0.016);

        var spray = new SprayRig();
        Tell("spray new", spray.group);
        Say("spray new", spray.muzzle);
        var steps = new[] { (5, 0, 0.016), (5, 0.6, 0.05), (4, 0.6, 0.1), (2, 0.1, 0.03), (0, 0, 0.03), (3, 0, 1), (3, 0, 0), (1, 1, 0) };
        for (var i = 0; i < steps.Length; i++)
        {
            if (i == 2 || i == 4) spray.Pressed();
            spray.Update(steps[i].Item1, steps[i].Item2, steps[i].Item3);
            Say("spray " + i, spray.Guard, spray.Lit, spray.Press);
            Tell("spray " + i, spray.group);
        }

        var fist = new Group();
        fist.position.Set(1, 2, 3);
        fist.rotation.Set(0.2, 0.4, -0.3);
        var mate = new MateTools(fist);
        Tell("mate new", fist);
        var sets = new (int, double, double, bool, string)[] { (1, 0.7, 1, false, null), (2, 0.7, 1.1, false, null), (2, 0, 1.2, false, null), (3, 0, 1.3, false, null), (3, 0, 2, false, null),
            (4, 0.3, 2.1, false, "rifle"), (4, 0, 2.2, true, "lmg"), (4, 0, 2.3, false, "beanbag"), (4, 0, 2.4, false, null), (0, 0, 2.5, false, null), (1, 1, 3, false, null), (1, 0.4, 2.9, false, null), (7, 0, 4, false, null) };
        for (var i = 0; i < sets.Length; i++)
        {
            var (w, r, t, rec, gun) = sets[i];
            mate.Set(w, r, t, rec, gun);
            Say("mate " + i, mate.Tool, mate.Rise, mate.Kick, mate.Long ?? "", mate.Tip());
            Tell("mate " + i, fist);
        }

        var guns = new LongGunParts();
        Say("long", Flat(LongGunParts.FORE_END), LongGunParts.FORE_END_R, guns.muzzle);
        foreach (var id in new[] { null, "beanbag", "rifle" }) { guns.Look(id); Tell("long " + id, guns.group); }
    }
    static readonly string[] Orders = (string[])typeof(Page).GetField("Orders", System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Static).GetValue(null);
    static void Screen(string key, List<double> o)
    {
        var all = new List<object[]>();
        for (var i = 0; i < o.Count; i += 2 + (int)o[i + 1])
        {
            var n = Orders[(int)o[i]];
            var a = o.Skip(i + 2).Take((int)o[i + 1]).Cast<object>().ToArray();
            if (n.Contains("Text") || n.Contains("Style") || n.Contains("font") || n.Contains("text")) a[0] = Page.Words[(int)(double)a[0]];
            all.Add(a.Prepend(n).ToArray());
        }
        Say(key, all.Skip(all.Count - 7));
    }

    static void Held()
    {
        var arms = new Group();
        arms.scale.SetScalar(0.62);
        var ext = new HeldExtinguisher(arms);
        var noz = new HeldNozzle(arms);
        Tell("fire new", arms);
        foreach (var (on, t) in new[] { (false, 1), (true, 1.37), (true, 22.2) })
        {
            var key = "fire " + Js.Str(t);
            ext.Set(on, t);
            noz.Set(t / 30, on, t);
            Say(key, ext.Mouth());
            var (x, y) = HeldExtinguisher.Shake(on, t);
            Say(key, x, y, x, y);
            // Where the two hands of the "hose" gesture are, as the browser says (see check.mjs).
            foreach (var z in Hose) { var (hx, hy) = noz.HandShift(t / 30, on, t, z); Say(key, z, hx, hy); }
            Tell(key, arms);
        }

        var body = new Group();
        body.scale.SetScalar(0.9);
        body.rotation.y = 0.7;
        body.position.Set(3, 0, -2);
        var elbows = new[] { 1, -1 }.Select(s =>
        {
            var e = new Group();
            e.position.Set(0.3 * s, 0.8, 0);
            body.Add(e);
            return (Object3D)e;
        }).ToArray();
        var cuffs = new WornCuffs(body, elbows, 0.17);
        var sets = new (bool, (char, bool)?)[] { (false, null), (true, ('L', false)), (true, ('R', false)), (true, ('R', true)), (true, null), (true, null), (false, null) };
        for (var i = 0; i < sets.Length; i++)
        {
            elbows[0].rotation.Set(0.5, 0.1 * i, i == 5 ? 1.5 : -1);
            elbows[1].rotation.Set(0.6, -0.1 * i, i == 5 ? -1.5 : 0.9);
            cuffs.Set(sets[i].Item1, sets[i].Item2);
            cuffs.Update();
            Tell("cuffs " + i, body);
        }

        People();

        var yard = new Group();
        var teeth = new DogCarry(yard);
        double yaw = 0;
        foreach (var item in new[] { null, "donut", "rifle", "flipFlop", "lostShoe", "nothing", "pizzaBox" })
        {
            teeth.Show(item, new Vector3(1, 0.4, 2), yaw += 0.4);
            Tell("dog " + (item ?? "undefined"), yard);
        }
        teeth.Show("pizzaBox", null, yaw);
        Tell("dog hidden", yard);
        Tell("warm", WarmKit.Create(new Group()));
    }
    static void People()
    {
        var both = new Group();
        var joints = new[] { new Group(), new Group() };
        joints[0].position.x = 1;
        both.Add(joints[0], joints[1]);
        var mitts = new Mesh[2];
        for (var s = 0; s < 2; s++)
        {
            var geo = new BoxGeometry(0.1, 0.1, 0.1);
            var c = new List<double>();
            for (var i = 0; i < geo.attributes.position.count; i++) c.AddRange(i < 5 ? new[] { 0.4, 0.01, 0.01 } : s == 0 ? new[] { 0.7, 0.45, 0.3 } : new[] { 0.02, 0.02, 0.03 });
            geo.SetAttribute("color", new Float32BufferAttribute(c, 3));
            mitts[s] = new Mesh(geo, new MeshToonMaterial { vertexColors = true });
            mitts[s].scale.SetScalar(s == 0 ? 2.2 : 2.6);
            joints[s].Add(mitts[s]);
        }
        var fem = false;
        var h = new PersonHands(joints[0], joints[1], left => mitts[left ? 0 : 1], () => fem);
        var uses = new[]
        {
            new PersonHands.Use { bent = (0, 1) },
            new PersonHands.Use { bent = (1, 1), doing = ("point", "count") },
            new PersonHands.Use { bent = (1, 1), doing = ("nodding", null), hold = "donut" },
            new PersonHands.Use { bent = (1, 1), hold = "pizzaBox", both = true },
            new PersonHands.Use { bent = (1, 1), hold = "nobody knows" },
            new PersonHands.Use { bent = (0, 0), wheel = (true, false) },
        };
        for (var i = 0; i < uses.Length; i++)
        {
            h.Step(1 + i * 0.1, true, uses[i]);
            Tell("people " + i, both);
        }
        h.Wound(true, new Vector3(0, -0.1, 0.02), 0.01);
        foreach (var left in new[] { true, false })
            foreach (var y in new[] { -0.05, -0.12, -0.16, -0.2 }) Say("people shot", h.Shot(left, new Vector3(-0.5, y, 0.01), new Vector3(1, 0, 0)));
        h.Step(3, true, uses[1]);
        Tell("people hurt", both);
        fem = true;
        h.Heal();
        h.Dress();
        h.Step(4, true, uses[0]);
        Tell("people healed", both);
        h.Step(5, false, uses[0]);
        Tell("people far", both);
    }
    public static double[] Hose = Environment.GetEnvironmentVariable("HOSE").Split(',').Select(v => double.Parse(v, System.Globalization.CultureInfo.InvariantCulture)).ToArray();
}
