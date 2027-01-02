// The new game's half of the comparison (compare.sh runs it): poses the same people as old.ts and says where they differ.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using Newtonsoft.Json.Linq;
using PaidLeave.People;
using PaidLeave.Sculpting;
using PaidLeave.Three;
using Sim = PaidLeave.Sim;

public static class Program
{
    /// A body with nothing in its hands, as in old.ts.
    sealed class Bare : IBodyParts
    {
        static readonly Vector3[] none = new Vector3[0];
        public Variant Shape { get; set; }
        public double Depth(Joint part, Vector3 at) => 1;
        public void SetAnkle(int side, Quaternion q) { }
        public Hung Hanging() => null;
        public IReadOnlyList<Vector3> PropCorners() => none;
        public IReadOnlyList<Vector3> Ends() => none;
        public string Held => null;
        public bool Settled => true;
        public bool HardHead => false;
        public bool Cuffed => false;
        public IReadOnlyList<Vector3> HeadOutline() => none;
        public double Crown() => 0;
        public void ShowPen(bool on) { }
    }

    static double[] Nums(JToken a) => a.Select(v => (double)v).ToArray();
    static double? Maybe(JToken v) => v == null || v.Type == JTokenType.Null ? (double?)null : (double)v;

    static LifeInput Read(JObject f)
    {
        var i = new LifeInput
        {
            t = (double)f["t"], x = (double)f["x"], z = (double)f["z"], yaw = (double)f["yaw"], eyes = Maybe(f["eyes"]),
            armsHeld = (bool?)f["armsHeld"] ?? false, tased = Maybe(f["tased"]), limp = (string)f["limp"], hurtArms = (string)f["hurtArms"],
            voice = (int?)f["voice"] ?? 0, folded = (string)f["folded"], reel = f["reel"]?.Select(Maybe).ToArray(),
        };
        if (f["lookAt"] is JObject l) i.lookAt = new Seen { x = (double)l["x"], z = (double)l["z"], y = Maybe(l["y"]), head = Maybe(l["head"]) };
        if (f["stride"] is JObject s) i.stride = new Sim.Stride { phase = (double)s["phase"], amt = (double)s["amt"], limp = (string)s["limp"], loose = Maybe(s["loose"]) };
        if (f["listener"] is JObject h) (i.listeningSince, i.personality) = (Maybe(h["since"]), (string)h["personality"]);
        if (f["acting"] is JObject a)
        {
            i.acting = true;
            if (a["take"] is JObject t) (i.take, i.takeAt) = ((string)t["kind"], (double)t["at"]);
        }
        return i;
    }

    static Sim.Skeleton Skeleton(JToken rows)
    {
        var j = rows.Select(r => Nums(r)).Select(n => new Sim.Joint { p = new Sim.Vec3 { x = n[0], y = n[1], z = n[2] }, R = n.Skip(3).ToList() }).ToArray();
        return new Sim.Skeleton
        {
            root = j[0], hips = j[1], spine = j[2], neck = j[3], shoulderL = j[4], elbowL = j[5], handL = j[6], shoulderR = j[7], elbowR = j[8], handR = j[9],
            hipL = j[10], kneeL = j[11], hipR = j[12], kneeR = j[13],
        };
    }

    public static int Main(string[] args)
    {
        Poser h = null;
        var (name, frame, bad, all) = ("", 0, 0, 0);
        double worst = 0, hands = 0;
        string where = "";
        void Done()
        {
            if (name == "") return;
            all++;
            if (worst > 1e-6) bad++;
            Console.WriteLine($"{(worst > 1e-6 ? "DIFFERS" : "same   ")} {name}: at most {worst:0.0000000} {where}; hands {hands:0.00}");
        }
        foreach (var line in File.ReadLines(args[0]))
        {
            var o = JObject.Parse(line);
            var op = (string)o["op"];
            if (op == "level")
            {
                var level = Sim.SharedLevel.LoadLevel(Sim.Json.Read(File.ReadAllText($"{args[1]}/content/levels/{o["name"]}.json")));
                Hills.Set(level);
                OffWalls.SetWalls(level);
                continue;
            }
            if (op == "new")
            {
                Done();
                (name, frame, worst, hands, where) = ((string)o["name"], 0, 0, 0, "");
                h = new Poser(new Bones(), new Bare { Shape = Variant.Read(o["look"].ToString()) });
                h.Bones.gun.visible = h.Bones.knife.visible = false;
                continue;
            }
            if (op == "jolt")
            {
                var a = Nums(o["a"]);
                h.Jolt(a[0], a[1], a[2], a[3], a[4], a[5]);
                continue;
            }
            var root = h.Bones.root;
            if (op == "skel") h.ApplySkeleton(Skeleton(o["s"]), (double)o["t"]);
            else
            {
                var at = Nums(o["root"]);
                root.position.Set(at[0], at[1], at[2]);
                root.rotation.Set(0, at[3], 0);
                h.ApplyLivePose(Nums(o["pose"]), Read((JObject)o["f"]));
            }
            root.UpdateMatrixWorld(true);
            var j = 0;
            foreach (var to in o["to"])
            {
                var (want, got) = (Nums(to), h.Bones.All[j].matrixWorld.elements);
                for (var k = 0; k < 16; k++)
                {
                    var off = Math.Abs(want[k] - got[k]);
                    if (double.IsNaN(got[k]) || double.IsNaN(off)) off = double.PositiveInfinity;
                    // Hands turn and bend here as they did not in the old game (`Palms`): told apart, and no fault.
                    if (Bones.Names[j].StartsWith("hand")) { hands = Math.Max(hands, off); continue; }
                    if (off <= worst) continue;
                    if (worst <= 1e-6 && off > 1e-6) where = $"(first in picture {frame}, {Bones.Names[j]})";
                    worst = off;
                }
                j++;
            }
            frame++;
        }
        Done();
        Console.WriteLine($"{all - bad} of {all} the same");
        return bad == 0 ? 0 : 1;
    }
}
