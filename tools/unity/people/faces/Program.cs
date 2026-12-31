using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using Microsoft.ClearScript;
using Microsoft.ClearScript.JavaScript;
using Microsoft.ClearScript.V8;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using PaidLeave;
using PaidLeave.People;
using PaidLeave.Three;
using Mesh = PaidLeave.Three.Mesh;

/// See compare.mjs. One of Unity's JavaScript engines plays the browser's faces; the C# does what was written down, and everything is compared.
public static class Program
{
    // ---- what came out -----------------------------------------------------------------------------------
    static readonly List<(string name, double[] data, string[] words)> found = new List<(string, double[], string[])>();
    static void Keep(string name, params double[] a) => found.Add((name, a, null));
    static void Says(string name, params string[] s) => found.Add(("\"" + name, null, s.Select(x => x ?? "~").ToArray()));
    static double Is(bool on) => on ? 1 : 0;
    static double[] List(Vector3 v) => new[] { v.x, v.y, v.z };
    static double[] Wide(float[] a) => a == null ? new double[0] : Array.ConvertAll(a, x => (double)x);

    // ---- what was written down ---------------------------------------------------------------------------
    static double[] Nums(JToken t) => t == null || t.Type == JTokenType.Null ? null : t.Select(x => (double)x).ToArray();
    static double? Maybe(JToken t) => t == null || t.Type == JTokenType.Null ? (double?)null : (double)t;
    static bool Yes(JToken t) => t != null && t.Type != JTokenType.Null && (bool)t;
    static bool None(JToken t) => t == null || t.Type == JTokenType.Null;
    static double Num(JToken t, double or = 0) => Maybe(t) ?? or;

    // ---- faces -------------------------------------------------------------------------------------------
    static readonly List<LipTrack> lines = new List<LipTrack>();
    static double[] Frame(FaceFrame f) => f.v.Concat(f.lip.v).Concat(new[] { f.shake, f.t, f.talk }).ToArray();
    static FaceActor actor;
    static FaceFrame lastFrame;
    static readonly FaceCue cue = new FaceCue();
    static Page canvas;
    static Performance look;
    static void Drawn(string name, Page p)
    {
        Keep(name, p.orders.ToArray());
        p.orders.Clear();
    }
    static FaceStyle Style(JToken s) => new FaceStyle
    {
        fem = Yes(s["fem"]), old = None(s["old"]) ? (bool?)null : (bool)s["old"], dark = Yes(s["dark"]), tooth = Yes(s["tooth"]), brow = (string)s["brow"], browW = Maybe(s["browW"]),
    };
    static T Beat<T>(JToken c) where T : ExpressionBeat, new() => new T
    {
        name = (string)c["name"], from = (double)c["from"], until = (double)c["until"], release = Maybe(c["release"]), level = Maybe(c["level"]), finish = (string)c["finish"], held = Yes(c["held"]),
    };
    static ExpressionCue Cue(JToken c)
    {
        if (None(c)) return null;
        var to = Beat<ExpressionCue>(c);
        if (!None(c["previous"])) to.previous = Beat<ExpressionBeat>(c["previous"]);
        return to;
    }

    // ---- heads, kits, things -----------------------------------------------------------------------------
    sealed class Torn : ITorn
    {
        public IReadOnlyList<double[]> shapes { get; set; }
        public double mouth { get; set; }
        public double eyeL { get; set; }
        public double eyeR { get; set; }
    }
    sealed class Head { public BufferGeometry geometry; public float[] slots; public Torn torn; public int whole; }
    static readonly List<Head> heads = new List<Head>();
    static float[] Floats(JToken t) => t.Select(x => (float)(double)x).ToArray();
    static Dictionary<object, int> seen = new Dictionary<object, int>(ReferenceEqualityComparer.Instance);
    static int IdOf(object o)
    {
        if (o == null) return -1;
        if (!seen.TryGetValue(o, out var i)) seen[o] = i = seen.Count;
        return i;
    }
    static IEnumerable<double> Four(Vector4 v) => new[] { v.x, v.y, v.z, v.w };
    static void Paint(Material m)
    {
        var p = m as PersonPaint;
        double id = IdOf(m), from = IdOf(FaceBend.Unbent(m)), map = IdOf(m.map);
        var e = m.emissive == null ? new[] { -1.0, -1, -1 } : new[] { m.emissive.r, m.emissive.g, m.emissive.b };
        var eyes = p?.eyes == null ? new[] { 0.0 } : new[] { 1, p.eyes.x, p.eyes.y };
        Keep("paint", new[]
        {
            id, from, m.color.r, m.color.g, m.color.b, m.opacity, Is(m.transparent), Is(m.depthWrite), Is(m.polygonOffset), m.polygonOffsetFactor, m.polygonOffsetUnits, (int)m.side,
            Is(m.flatShading), Is(m.vertexColors), map, Is(m.gradientMap != null),
        }.Concat(e).Concat(new[] { Is(p?.body ?? false) }).Concat(eyes).ToArray());
        if (p?.body ?? false) Keep("body light", PersonPaint.BodyLight);
        if (m.map != null) Keep("picture", m.map.anisotropy, Is(m.map.generateMipmaps), Is(m.map.minFilter == Filter.Linear), Is(m.map.srgb), m.map.source.version);
        var b = p?.bend ?? (m.userData.TryGetValue("bend", out var kept) ? (PersonPaint.Bend)kept : null);
        if (b != null) Keep("bend in the paint", Four(b.a).Concat(Four(b.b)).Concat(Four(b.c)).Concat(b.toHead.elements).Concat(b.fromHead.elements).ToArray());
        if (m.map?.source.canvas is { } c && c.orders.Count > 0) Drawn("drawing", c);
    }
    static void Paints(Mesh m)
    {
        Keep("paints on it", m.materials?.Count ?? 1, Is(m.materials != null));
        if (m.materials != null) foreach (var x in m.materials) Paint(x);
        else Paint(m.material);
    }

    static FaceKit kit;
    static readonly Mesh[] on = new Mesh[2];
    static int body, now, first;
    static FaceHead HeadOf(Mesh m, int id, int whole) => new FaceHead { mesh = m, slots = heads[id].slots, whole = heads[whole].geometry, wholeSlots = heads[whole].slots };
    static void ShowKit()
    {
        var m = kit.meshes[0];
        Keep("kit", Array.IndexOf(on, m.parent), IdOf(m.geometry), Is(m.castShadow), Is(m.receiveShadow), kit.meshes.Length);
        Paints(m);
        var t = kit.torn;
        Keep("torn", t == null ? new double[0] : new[] { t.mouth, t.eyeL, t.eyeR }.Concat(t.shapes.SelectMany(s => s)).ToArray());
    }
    static void ShowSkin()
    {
        foreach (var k in new[] { "position", "uv", "normal" }) Keep("wrapped " + k, Wide(kit.meshes[0].geometry.GetAttribute(k)?.array));
    }

    static List<Object3D> things = new List<Object3D>();
    static List<Material> stuff = new List<Material>();
    static FaceBend[] bends;
    static Object3D scene = new Group();
    static void Place(Object3D o, double[] at)
    {
        o.position.Set(at[0], at[1], at[2]);
        o.quaternion.Set(at[3], at[4], at[5], at[6]);
        o.scale.Set(at[7], at[8], at[9]);
    }
    static HeadBend Bend(double[] b) => new HeadBend { jaw = b[0], st = b[1], sq = b[2], brow = b[3], wob = b[4], t = b[5], puffL = b[6], puffR = b[7], pucker = b[8], lean = b[9], sway = b[10], flap = b[11] };
    static double[] BendList(HeadBend b) => new[] { b.jaw, b.st, b.sq, b.brow, b.wob, b.t, b.puffL, b.puffR, b.pucker, b.lean, b.sway, b.flap };
    static void AllPaints()
    {
        foreach (var o in things) if (o is Mesh m) Paints(m);
        Keep("ever bent", FaceBend.BentMade);
    }

    // ---- eyes --------------------------------------------------------------------------------------------
    static Attention eyes;
    static void Looks(GazeLook? l)
    {
        if (l is { } k) Keep("looks", 1, k.x, k.z, k.y ?? double.NaN, k.head, Is(k.now));
        else Keep("looks", 0);
        Says("looks at", l?.who);
    }
    static GazeEvent Event(JToken e) => new GazeEvent
    {
        type = (string)e["type"], t = (double)e["t"], dur = Maybe(e["dur"]), oi = (int?)e["oi"], si = (int?)e["si"], man = (string)e["man"], who = (string)e["who"], civ = (string)e["civ"],
        id = (string)e["id"], text = (string)e["text"], words = (string)e["words"], x = Num(e["from"]?["x"]), z = Num(e["from"]?["z"]),
    };

    // ---- somebody ----------------------------------------------------------------------------------------
    sealed class One { public Object3D neck; public Mesh skull; public int head; public FaceKit kit; public FaceRig rig; public FaceHead face; }
    static List<One> people = new List<One>();
    static readonly FaceDriver driver = new FaceDriver();
    static readonly Object3D camera = new Object3D();
    static Slosh slosh;

    static void Do(JObject o)
    {
        int I(string k) => (int)o[k];
        double D(string k) => (double)o[k];
        switch ((string)o["op"])
        {
            case "lists":
                foreach (var k in ExpressionStyles.Expressions)
                {
                    Says("expression", k, ExpressionStyles.Accents.TryGetValue(k, out var a) ? a : null);
                    Keep("motion", ExpressionStyles.Motion[k]);
                    Keep("shape", ExpressionStyles.Shape[k]);
                }
                Keep("lips", Enumerable.Range(0, 5).Select(FaceMouth.Wide).Concat(Enumerable.Range(0, 5).Select(FaceMouth.Tall)).ToArray());
                break;
            case "mood":
                var mood = (string)o["mood"];
                foreach (var other in new[] { false, true })
                    for (var q = -1; q < 10; q++) Keep("aim", FaceActing.Aim(mood, q < 0 ? null : FaceActing.Resting(q & 7, q > 7), other).v);
                var (often, slow) = FaceActing.Blinks(mood);
                Keep("blinks", often, slow);
                var how = FaceActing.MannerOf(mood);
                Says("manner", how < 0 ? null : FaceActing.Manners[how]);
                break;
            case "resting": Keep("resting", (double[])FaceActing.Resting(I("q"), Yes(o["old"])).v.Clone()); break;
            case "colour":
                var colour = new Color(I("hex"));
                var hsl = colour.GetHSL();
                Keep("colour", colour.r, colour.g, colour.b, hsl.h, hsl.s, hsl.l);
                break;
            case "line":
                var line = new LipTrack { n = I("n") };
                for (var k = 0; k < MouthKey.Count; k++) line.sounds[k] = Floats(o["sounds"][k]);
                foreach (var b in o["beats"]) line.beats.Add(new LipBeat { t = (double)b[0], k = (double)b[1] });
                lines.Add(line);
                break;
            case "read": Keep("mouth read", lines[I("line")].sounds.Select(s => FaceMouth.Read(s, D("t"))).ToArray()); break;
            case "say as":
                var lip = new MouthPose();
                var said = new FaceControls();
                Nums(o["lip"]).CopyTo(lip.v, 0);
                Nums(o["controls"]).CopyTo(said.v, 0);
                FaceActing.SayAs(lip, said, I("how"), D("k"), D("t"));
                Keep("said", lip.v.Concat(said.v).ToArray());
                break;

            case "canvas":
                if (!Yes(o["again"])) canvas = new Page();
                (canvas.width, canvas.height) = (D("w"), D("h"));
                break;
            case "pin":
                FaceActing.Pin.other = None(o["other"]) ? (bool?)null : (bool)o["other"];
                FaceActing.Pin.hurt = (int?)o["hurt"];
                FaceActing.Pin.flinch = (int?)o["flinch"];
                break;
            case "actor": actor = Yes(o["plain"]) ? new FaceActor(D("seed")) : new FaceActor(D("seed"), FaceActing.Resting(I("q"), Yes(o["old"]))); break;
            case "flinch":
                if (Yes(o["way"])) actor.Flinch(D("k"), D("x"), D("z"));
                else actor.Flinch(D("k"));
                break;
            case "forget": actor.Forget(); break;
            case "act":
                var i = o["input"];
                cue.Copy(new FaceCue
                {
                    mood = (string)i["mood"], level = Num(i["level"], 1), under = (string)i["under"] ?? "calm", look = Num(i["look"]), lookY = Num(i["lookY"]), rough = Num(i["rough"]),
                    hurtL = Num(i["hurtL"]), hurtR = Num(i["hurtR"]), at = Num(i["at"]), shock = Yes(i["shock"]), blind = Yes(i["blind"]), lips = I("line") < 0 ? null : lines[I("line")],
                });
                lastFrame = actor.Update(D("dt"), cue);
                Keep("face", Frame(lastFrame));
                Keep("since", actor.Since);
                break;
            case "draw":
                var f = lastFrame;
                if (!None(o["frame"]))
                {
                    var n = Nums(o["frame"]);
                    f = new FaceFrame { lip = new MouthPose() };
                    Array.Copy(n, 0, f.v, 0, 41);
                    Array.Copy(n, 41, f.lip.v, 0, 9);
                    (f.shake, f.t, f.talk) = (n[50], n[51], n[52]);
                }
                if (None(o["blood"])) FaceDraw.DrawFace(canvas.GetContext(), f, Style(o["style"]), D("rubber"));
                else
                {
                    var b = o["blood"];
                    var runs = b["runs"].Select(w => new Bleed { x = (double)w["x"], y = (double)w["y"], age = (double)w["age"], dx = (double)w["dx"], dy = (double)w["dy"], k = (double)w["k"], r = (double)w["r"] }).ToList();
                    var hole = (int)b["torn"] < 0 ? null : heads[(int)b["torn"]].torn;
                    if (hole != null) hole = new Torn { shapes = hole.shapes, mouth = hole.mouth, eyeL = (double)b["eyes"][0], eyeR = (double)b["eyes"][1] };
                    FaceDraw.DrawFace(canvas.GetContext(), f, Style(o["style"]), D("rubber"), runs, (double)b["mouth"], hole, (bool)b["big"]);
                }
                Drawn("drawn face", canvas);
                break;

            case "look":
                look = Expressions.PerformanceAt(Cue(o["cue"]), D("t"), (string)o["face"]);
                Says("expression now", look?.name, look?.gesture, look?.key);
                if (look is { } p) Keep("expression numbers", new[] { p.strength, p.turn, p.pulse, p.phase, p.rapid, p.twitch, p.pitch, p.yaw, p.roll, p.full, Is(p.held) }.Concat(p.values).ToArray());
                break;
            case "nod":
                var nod = new Object3D();
                nod.rotation.Set(0.1, 0.2, 0.3);
                Expressions.Act(nod, look);
                Keep("neck", nod.rotation.x, nod.rotation.y, nod.rotation.z, nod.quaternion.x, nod.quaternion.y, nod.quaternion.z, nod.quaternion.w);
                break;
            case "draw expression":
                Expressions.DrawPerformance(canvas.GetContext(), look, I("opening"), I("eyes"), Yes(o["dark"]), Yes(o["old"]));
                Drawn("drawn expression", canvas);
                break;

            case "head":
                var g = new BufferGeometry();
                g.SetAttribute("position", new BufferAttribute(Floats(o["position"]), 3));
                g.SetAttribute("normal", new BufferAttribute(Floats(o["normal"]), 3));
                g.SetIndex(o["index"].Select(x => (int)x).ToList());
                var torn = o["torn"];
                heads.Add(new Head
                {
                    geometry = g, slots = Floats(o["slots"]), whole = I("whole"),
                    torn = None(torn) ? null : new Torn { shapes = torn["shapes"].Select(Nums).ToList(), mouth = (double)torn["mouth"], eyeL = (double)torn["eyeL"], eyeR = (double)torn["eyeR"] },
                });
                break;
            case "kit":
                (on[0], on[1]) = (new Mesh(), new Mesh());
                (now, body, first) = (I("head"), 0, I("head"));
                on[0].geometry = heads[now].geometry;
                kit = new FaceKit(() => HeadOf(on[body], now, first), I("skin"), I("quirk"), Yes(o["fem"]), Yes(o["old"]), Yes(o["living"]));
                ShowKit();
                ShowSkin();
                break;
            case "wear":
                kit.Set((string)o["face"], I("amount"), I("motion"), Expressions.PerformanceAt(Cue(o["cue"]), D("t")));
                break;
            case "skin": kit.SetSkin(I("hex")); break;
            case "old": kit.SetOld(Yes(o["yes"])); break;
            case "fem": kit.SetFem(Yes(o["yes"])); break;
            case "no more expression": kit.DisposePerformance(); break;
            case "kit seen": ShowKit(); break;
            case "carved":
                (body, now) = (I("body"), I("head"));
                on[body].geometry = heads[now].geometry;
                kit.Sync();
                ShowKit();
                ShowSkin();
                break;

            case "nothing there": (things, stuff, people, scene) = (new List<Object3D>(), new List<Material>(), new List<One>(), new Group()); break;
            case "material":
                var kind = (string)o["kind"];
                var m = kind == "toon" ? new MeshToonMaterial() : kind == "basic" ? new MeshBasicMaterial() : (Material)new MeshLambertMaterial();
                m.color.SetHex(D("color"));
                (m.transparent, m.opacity, m.side, m.vertexColors, m.flatShading) = (Yes(o["transparent"]), D("opacity"), (Side)I("side"), Yes(o["vertexColors"]), kind != "basic" && Yes(o["flatShading"]));
                stuff.Add(m);
                break;
            case "thing":
                var mats = o["mats"].Select(x => stuff[(int)x]).ToList();
                var t = (string)o["kind"] switch
                {
                    "group" => new Group(),
                    "lines" => new LineSegments(new BufferGeometry(), null),
                    "line" => new Line(new BufferGeometry(), null),
                    "points" => new Points(new BufferGeometry(), null),
                    _ => (Object3D)new Mesh(new BufferGeometry()),
                };
                if (t is Mesh made) Repaint(made, mats, Yes(o["many"]));
                if (!None(o["stiff"])) t.userData["stiff"] = (bool)o["stiff"];
                if (I("on") >= 0) things[I("on")].Add(t);
                Place(t, Nums(o["at"]));
                things.Add(t);
                break;
            case "repaint": Repaint((Mesh)things[I("o")], o["mats"].Select(x => stuff[(int)x]).ToList(), Yes(o["many"])); break;
            case "off": things[I("o")].RemoveFromParent(); break;
            case "onto": things[I("on")].Add(things[I("o")]); break;
            case "move": Place(things[I("o")], Nums(o["at"])); break;
            case "all paints": AllPaints(); break;
            case "bends": bends = new[] { new FaceBend(), new FaceBend() }; break;
            case "dress":
                bends[I("w")].Dress(things[I("neck")], things[I("head")], Yes(o["refit"]));
                Keep("worn", bends[I("w")].WornCount);
                break;
            case "set bend": bends[I("w")].Set(Bend(Nums(o["b"]))); break;
            case "undress":
                bends[I("w")].Undress();
                Keep("worn", bends[I("w")].WornCount);
                break;
            case "bend point":
                var at = Nums(o["p"]);
                Keep("bent point", List(FaceBend.BendPoint(Bend(Nums(o["b"])), new Vector3(at[0], at[1], at[2]))));
                break;

            case "names":
                var names = Attention.NamesIn((string)o["text"]);
                Keep("names at", names.Select(x => x.at).ToArray());
                Says("names", names.Select(x => x.who).ToArray());
                break;
            case "attention": eyes = new Attention(); break;
            case "clear": eyes.Clear(); break;
            case "happens":
                var e = Event(o["event"]);
                eyes.Note(e);
                Says("speaker", Attention.SpeakerKey(e));
                break;
            case "see":
                var all = new GazePeople();
                foreach (var x in o["all"])
                {
                    var q = x[1];
                    all.Set((string)x[0], new GazePerson
                    {
                        x = (double)q["x"], z = (double)q["z"], y = (double)q["y"], sex = (string)q["sex"], @out = Yes(q["out"]), armed = Yes(q["armed"]), aim = Maybe(q["aim"]),
                        side = (string)q["side"] == "officer" ? GazeSide.Officer : (string)q["side"] == "suspect" ? GazeSide.Suspect : GazeSide.Other,
                    });
                }
                eyes.See(all);
                break;
            case "hears": Looks(eyes.Hears((string)o["k"], D("t"), D("s"))); break;
            case "passing": Looks(eyes.Passing((string)o["k"], D("t"), D("s"))); break;
            case "looks":
                var given = Yes(o["unsaid"]) ? default : None(o["given"]) ? GazeGiven.Nothing : GazeGiven.Spot((double)o["given"]["x"], (double)o["given"]["z"]);
                Looks(eyes.Look((string)o["k"], D("t"), D("s"), given, Yes(o["attends"])));
                break;

            case "slosh": slosh = new Slosh(); break;
            case "knock": slosh.Knock((double)o["k"][0], (double)o["k"][1], (double)o["k"][2]); break;
            case "settle": slosh.Reset(); break;
            case "drag":
                slosh.Step(D("dt"), (double)o["at"][0], (double)o["at"][1], (double)o["at"][2], D("bounce"));
                Keep("slosh", List(slosh.off));
                break;

            case "draw every": Keep("draw every", FaceRig.DrawEvery(D("d"), Yes(o["front"]))); break;
            case "viewer near": Keep("viewer near", Is(FaceRig.ViewerNear(new Vector3((double)o["p"][0], (double)o["p"][1], (double)o["p"][2])))); break;
            case "driven": FaceRig.Motion = Yes(o["driven"]) ? driver : null; break;
            case "hour": var lit = D("lit"); BodyLight.LitLevel = () => lit; break;
            case "camera":
                Place(camera, Nums(o["at"]).Concat(Nums(o["turn"])).Concat(new[] { 1.0, 1, 1 }).ToArray());
                FaceRig.LookFrom(camera, I("seed"), D("t"));
                break;
            case "somebody": Somebody(o); break;
            case "dress as": people[I("i")].rig.DressAs(I("skin"), Yes(o["fem"]), Yes(o["old"])); break;
            case "rig dress": people[I("i")].rig.Dress(Yes(o["refit"])); break;
            case "pose":
                Place(things[I("root")], Nums(o["at"]));
                Place(things[I("neck")], Nums(o["to"]));
                break;
            case "wound": people[I("i")].rig.Wound(D("x"), D("y"), D("z"), D("t"), D("hole")); break;
            case "hole":
                var hurt = people[I("i")];
                hurt.head = I("head");
                hurt.skull.geometry = heads[hurt.head].geometry;
                hurt.face.slots = heads[hurt.head].slots;
                hurt.kit.Sync();
                break;
            case "hit":
                if (D("x") != 0) people[I("i")].rig.Flinch(D("much"), D("x"), D("z"));
                else people[I("i")].rig.Flinch(D("much"));
                break;
            case "cough": people[I("i")].rig.Cough(D("t")); break;
            case "heal": people[I("i")].rig.Heal(); break;
            case "release":
                people[I("i")].rig.Release();
                people[I("i")].rig.Dress();
                break;
            case "rig step":
                var z = o["input"];
                var s = z["speaking"];
                var gaze = z["gaze"];
                people[I("i")].rig.Step(D("t"), new FaceInput
                {
                    face = (string)z["face"], eyes = (int)Num(z["eyes"]), opening = Num(z["opening"]), neck = None(z["neck"]) || (bool)z["neck"], shock = Yes(z["shock"]), blind = Yes(z["blind"]),
                    performance = Expressions.PerformanceAt(Cue(o["cue"]), D("t")),
                    speaking = None(s) ? null : new Speaking { at = (double)s["at"], rough = (double)s["rough"], track = (int)s["line"] < 0 ? null : lines[(int)s["line"]] },
                    gaze = None(gaze) ? (GazeLook?)null : new GazeLook { x = (double)gaze["x"], z = (double)gaze["z"], y = Maybe(gaze["y"]) },
                });
                break;
            case "finish":
                driver.Finish(o["people"].Select(x => (int)x < 0 ? null : things[(int)x]).ToList());
                foreach (var x in things) if (x.parent == null) scene.Add(x);
                scene.UpdateMatrixWorld();
                break;
            case "seen":
                var one = people[I("i")];
                var (r, turn) = (one.neck.rotation, one.neck.quaternion);
                Keep("neck on a person", r.x, r.y, r.z, turn.x, turn.y, turn.z, turn.w);
                Keep("face on a person", one.rig.frame == null ? new double[0] : Frame(one.rig.frame));
                Keep("bend of a person", BendList(one.rig.shown));
                Keep("holes in a person", one.rig.hurts.SelectMany(h => new[] { h.x, h.y, h.z, h.t, h.k, h.r }).ToArray());
                Keep("a spot on a person", List(one.rig.Bent(new Vector3(0.05, 0.1, 0.15))));
                Paints(one.kit.meshes[0]);
                break;
            case "crowd": Keep("faces drawn", FaceRig.FacesDrawn); break;
            case "words": Says("words of the pictures", Page.Words.ToArray()); break;
            default: throw new Exception("no such thing to do: " + o["op"]);
        }
    }
    static void Repaint(Mesh m, List<Material> mats, bool many) => (m.material, m.materials) = many ? (null, mats) : (mats[0], (List<Material>)null);
    static void Somebody(JObject o)
    {
        var skull = (Mesh)things[(int)o["skull"]];
        var id = (int)o["look"];
        var c = new One { neck = things[(int)o["neck"]], skull = skull, head = id, face = HeadOf(skull, id, id) };
        skull.geometry = heads[id].geometry;
        var quirk = (int)o["quirk"];
        c.kit = new FaceKit(() => c.face, (int)o["skin"], quirk & 3, (bool)o["fem"], (bool)o["old"], true);
        Func<ITorn> torn = null;
        if (people.Count != 4) torn = () => c.kit.torn;
        c.rig = new FaceRig((double)o["seed"], quirk, c.neck, things[(int)o["root"]], () => skull, c.kit.meshes[0], torn);
        people.Add(c);
    }

    // ---- the comparison ----------------------------------------------------------------------------------
    const double Allowed = 1e-6;
    sealed class Tally { public long lists, numbers; public double far; }

    public static int Main(string[] a)
    {
        FaceKit.TornFace = (g, slots) => heads.First(h => h.geometry == g).torn;
        using var js = new V8ScriptEngine();
        js.AddHostObject("host", new Host());
        js.Execute("globalThis.hosts = {}");
        ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("faceMotion", new FaceHost());
        js.Execute("page.js", File.ReadAllText(a[0]));
        var tallies = new SortedDictionary<string, Tally>(StringComparer.Ordinal);
        var (bad, plays) = (0, 0);
        foreach (var play in ((string)js.Script.plays()).Split('|').Where(p => a.Length < 2 || p.Contains(a[1])))
        {
            plays++;
            js.Script.play(play);
            found.Clear();
            seen = new Dictionary<object, int>(ReferenceEqualityComparer.Instance);
            var count = Convert.ToInt32(js.Script.ops());
            var w = Stopwatch.StartNew();
            string broke = null;
            for (var from = 0; from < count && broke == null; from += 2000)
            {
                using var reader = new JsonTextReader(new StringReader((string)js.Script.done(from, from + 2000))) { DateParseHandling = DateParseHandling.None };
                foreach (JObject o in JArray.Load(reader))
                    try { Do(o); }
                    catch (Exception e) { broke = $"{o["op"]}: {e}"; break; }
            }
            var names = JsonConvert.DeserializeObject<string[]>((string)js.Script.names());
            var words = JsonConvert.DeserializeObject<string[]>((string)js.Script.words());
            var sizes = ((ITypedArray<double>)js.Script.sizes()).ToArray();
            var numbers = ((ITypedArray<double>)js.Script.numbers()).ToArray();
            var wrong = new List<string>();
            var wrongs = 0;
            void Wrong(string s) { wrongs++; if (wrong.Count < 8) wrong.Add(s); }
            if (broke != null) Wrong("the C# broke at " + broke);
            if (names.Length != found.Count) Wrong($"{names.Length} lists in the browser, {found.Count} in C#");
            int atN = 0, atW = 0;
            for (var i = 0; i < names.Length; i++)
            {
                var size = (int)sizes[i];
                var text = names[i][0] == '"';
                if (i < found.Count)
                {
                    var (name, data, said) = found[i];
                    if (name != names[i]) { Wrong($"list {i}: {names[i]} in the browser, {name} in C#"); break; }
                    if (!tallies.TryGetValue(name, out var tally)) tallies[name] = tally = new Tally();
                    tally.lists++;
                    tally.numbers += size;
                    var length = text ? said.Length : data.Length;
                    if (length != size) Wrong($"{name} (list {i}): {size} in the browser, {length} in C#");
                    for (var k = 0; k < Math.Min(size, length); k++)
                        if (text)
                        {
                            if (said[k] != words[atW + k]) { Wrong($"{name} (list {i}), {k} of {size}: {words[atW + k]} in the browser, {said[k]} in C#"); break; }
                        }
                        else
                        {
                            double x = numbers[atN + k], y = data[k];
                            var d = x == y || (double.IsNaN(x) && double.IsNaN(y)) ? 0 : Math.Abs(x - y);
                            if (double.IsNaN(d)) d = double.PositiveInfinity;
                            tally.far = Math.Max(tally.far, d);
                            if (d > Allowed) { Wrong($"{name} (list {i}), {k} of {size}: {x:R} in the browser, {y:R} in C#"); break; }
                        }
                }
                if (text) atW += size;
                else atN += size;
            }
            bad += wrongs;
            Console.WriteLine($"{play}: {count} things done, {names.Length} lists, {atN} numbers, {atW} words: {(wrongs == 0 ? "the same" : wrongs + " DIFFERENT")}");
            foreach (var s in wrong) Console.WriteLine("   " + s);
        }
        Console.WriteLine();
        foreach (var (name, t) in tallies) Console.WriteLine(name[0] == '"' ? $"{name.Substring(1)}: {t.numbers} words" : $"{name}: {t.numbers} numbers in {t.lists} lists, at most {t.far:0.0e+0} apart");
        Console.WriteLine(bad == 0 ? $"\nAll {plays} plays the same (every number within {Allowed:0e+0}, every word and list the same)." : $"\n{bad} DIFFERENT.");
        return bad == 0 && plays > 0 ? 0 : 1;
    }
    public sealed class Host
    {
        public void Log(string s) => Console.WriteLine("   says: " + s);
        public object Bytes(string name) => null;
    }
}
