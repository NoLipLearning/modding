using System;
using System.Collections.Generic;
using PaidLeave.Items;
using PaidLeave.People;
using PaidLeave.Three;
using PaidLeave.Town;

namespace PaidLeave.Views
{
    using FrameEms = PaidLeave.Sim.FrameEms;
    using FrameEmsOn = PaidLeave.Sim.FrameEmsOn;
    using Side = PaidLeave.Three.Side;

    /// Draws what the ambulance crew has put down and put on people (the things themselves are with `Items.Medic`).
    public sealed class MedicKit
    {
        const double H = Math.PI / 2;
        const double SheetW = 1.6, SheetL = 2.1, SheetNX = 36, SheetNZ = 46;
        /// How much the neck is drawn bigger (`CHUNK.neck` in the sculptor).
        const double NeckChunk = 2;

        /// Where a bandage goes for each part of the body (`HIT_PARTS`): the joint, how far down it, how big round.
        static readonly (Joint joint, double y, double rx, double rz, double h)[] WRAPS =
        {
            (Joint.Neck, 0.42, 0.255, 0.26, 0.1),
            (Joint.Spine, 0.2, 0.225, 0.19, 0.17),
            (Joint.Hips, 0.02, 0.23, 0.19, 0.14),
            (Joint.ShoulderL, -0.12, 0.085, 0.085, 0.12),
            (Joint.ElbowL, -0.1, 0.078, 0.078, 0.12),
            (Joint.ShoulderR, -0.12, 0.085, 0.085, 0.12),
            (Joint.ElbowR, -0.1, 0.078, 0.078, 0.12),
            (Joint.HipL, -0.14, 0.125, 0.125, 0.13),
            (Joint.KneeL, -0.08, 0.11, 0.11, 0.12),
            (Joint.HipR, -0.14, 0.125, 0.125, 0.13),
            (Joint.KneeR, -0.08, 0.11, 0.11, 0.12),
        };
        /// Every part of a body the sheet hangs from: the joint, a point in its space, and how thick it is there.
        static readonly (Joint joint, double y, double r)[] LUMPS =
        {
            (Joint.Neck, 0.34, 0.45),
            (Joint.Neck, 0.05, 0.2),
            (Joint.Spine, 0.32, 0.27),
            (Joint.Spine, 0.1, 0.26),
            (Joint.Hips, 0, 0.3),
            (Joint.HipL, -0.12, 0.27),
            (Joint.HipR, -0.12, 0.27),
            (Joint.KneeL, 0, 0.25),
            (Joint.KneeR, 0, 0.25),
            (Joint.KneeL, -0.2, 0.2),
            (Joint.KneeR, -0.2, 0.2),
            (Joint.KneeL, -0.36, 0.23),
            (Joint.KneeR, -0.36, 0.23),
            (Joint.ShoulderL, -0.1, 0.17),
            (Joint.ShoulderR, -0.1, 0.17),
            (Joint.ElbowL, 0, 0.16),
            (Joint.ElbowR, 0, 0.16),
            (Joint.ElbowL, -0.2, 0.2),
            (Joint.ElbowR, -0.2, 0.2),
            (Joint.ElbowL, -0.4, 0.25),
            (Joint.ElbowR, -0.4, 0.25),
        };

        sealed class Sheet { public Mesh mesh; public double x, z; }

        readonly Object3D scene;
        readonly Func<string, IPerson> body;
        readonly Func<double, double, double> ground;
        Group open, shocker;
        /// What is on the patient now, and what it was made for.
        readonly List<Group> parts = new List<Group>();
        bool worn;
        string wornId;
        bool wornMask, wornPads;
        double? wornBandage;
        readonly Dictionary<string, Sheet> sheets = new Dictionary<string, Sheet>();
        readonly List<string> lifted = new List<string>();
        readonly Vector3 at = new Vector3();
        static Material sheetMat;

        /// `body` finds the body with a patient's id (null: none); `ground` how high the floor is (null: the level's).
        public MedicKit(Object3D scene, Func<string, IPerson> body, Func<double, double, double> ground = null)
        {
            this.scene = scene;
            this.body = body;
            this.ground = ground ?? Terrain.GroundY;
        }

        /// The bag, open on the ground beside whoever they are treating: pockets, rolls, bottles, a mess.
        static Group GroundBag()
        {
            var k = new PartKit();
            k.Box(Medic.RED, (0.28, 0.13, 0.46), (0, 0.07, 0));
            k.Box(0x3a0f0c, (0.24, 0.02, 0.42), (0, 0.132, 0));
            // The lid, thrown back.
            k.Box(Medic.RED, (0.26, 0.03, 0.46), (0.25, 0.06, 0), (0, 0, -0.35));
            k.Box(0xe8e6da, (0.2, 0.012, 0.36), (0.24, 0.084, 0), (0, 0, -0.35));
            k.Tube(0xf4f1e6, (0.04, 0.04, 0.06), (-0.07, 0.16, -0.15), (0, 0, 0), 12);
            k.Tube(0xf4f1e6, (0.04, 0.04, 0.06), (0.05, 0.16, -0.13), (0, 0, 0), 12);
            k.Tube(0x5aa0c8, (0.04, 0.04, 0.06), (-0.06, 0.16, 0.0), (0, 0, 0), 12);
            for (var i = 0; i < 3; i++) k.Tube(i == 0 ? 0xe6b422 : i == 1 ? 0x3f9a5c : 0xd8dce2, (0.018, 0.018, 0.09), (0.06, 0.17, 0.02 + i * 0.06), (0, 0, 0), 8);
            k.Box(0x7a4fa8, (0.09, 0.05, 0.12), (-0.06, 0.16, 0.13), (0, 0.4, 0));
            // Wrappers and a glove that missed.
            k.Box(0xf4f1e6, (0.09, 0.004, 0.06), (-0.24, 0.006, 0.16), (0, 0.6, 0));
            k.Box(0xdfe6ea, (0.07, 0.004, 0.05), (-0.28, 0.006, -0.06), (0, -0.4, 0));
            k.Box(0x5a86c8, (0.06, 0.02, 0.09), (-0.2, 0.012, -0.2), (0, 1, 0));
            return k.Build("medic:bag");
        }

        /// The defibrillator beside it: a yellow case, a flat line, and two leads.
        static Group Defib()
        {
            var k = new PartKit();
            k.Box(0xe6b422, (0.3, 0.2, 0.2), (0, 0.1, 0));
            k.Box(0x24262c, (0.31, 0.04, 0.21), (0, 0.03, 0));
            k.Box(0x0c1a16, (0.17, 0.11, 0.012), (-0.045, 0.125, 0.1));
            k.Add(PartKits.Shine(0x50ff80, 2.4), new BoxGeometry(0.15, 0.007, 0.004), (-0.045, 0.12, 0.109));
            k.Add(PartKits.Shine(0xff4030, 2), new CylinderGeometry(0.018, 0.018, 0.012, 12), (0.09, 0.14, 0.103), (H, 0, 0));
            k.Box(0xf6f6f2, (0.05, 0.04, 0.008), (0.09, 0.085, 0.102));
            k.Add(PartKits.Paint(0x24262c), new TorusGeometry(0.075, 0.013, 6, 12, Math.PI), (0, 0.2, 0));
            foreach (var s in new[] { -1, 1 }) k.Tube(0x24262c, (0.006, 0.006, 0.4), (s * 0.05, 0.02, 0.28), (H, s * 0.25, 0), 5);
            return k.Build("medic:defib");
        }

        /// The mask on a patient's face, its bag of oxygen and the strap round the back; in the neck's space.
        public static Group OxygenMask()
        {
            var k = new PartKit();
            k.Add(Medic.Clear(0xc4e8d4, 0.55), new SphereGeometry(0.062, 14, 10).Scale(0.95, 1, 0.8), (0, 0.135, 0.108));
            k.Tube(0x3f9a5c, (0.016, 0.02, 0.035), (0, 0.115, 0.16), (H, 0, 0), 10);
            k.Add(Medic.Clear(0xdff2e6, 0.6), new BoxGeometry(0.06, 0.09, 0.03), (0, 0.055, 0.155));
            k.Add(PartKits.Paint(0x3f9a5c), new TorusGeometry(0.125, 0.006, 5, 20), (0, 0.15, 0), (H, 0, 0));
            var g = k.Build("medic:mask");
            g.scale.SetScalar(NeckChunk);
            return g;
        }

        /// Both pads on the chest: under one collarbone and on the ribs across from it. In the spine's space.
        static Group ChestPads() => Medic.Pad(Medic.Pad(new PartKit(), (-0.09, 0.34, 0.205), 0.35), (0.12, 0.13, 0.2), -0.3).Build("medic:pads");

        /// Turns of white bandage, coming through red on one side.
        static Group Bandage(int w)
        {
            var (_, y, rx, rz, h) = WRAPS[w];
            var k = new PartKit();
            for (var i = 0; i < 3; i++)
                k.Add(
                    PartKits.Paint(i % 2 != 0 ? 0xe6e1d2 : 0xf6f3e8, 0.15),
                    new CylinderGeometry(1, 1, h * 0.42, 18).Scale(rx * (1 + (i % 2) * 0.02), 1, rz * (1 + (i % 2) * 0.02)),
                    (0, y + (i - 1) * h * 0.3, 0),
                    (0.05 * (i - 1), 0, 0.07 * (1 - i)));
            k.Add(PartKits.Paint(0x8a1410, 0.1), new CircleGeometry(h * 0.24, 10).Scale(1.2, 0.9, 1), (rx * 0.2, y, rz * 1.03));
            return k.Build("medic:bandage");
        }

        static Material Linen()
        {
            if (sheetMat != null) return sheetMat;
            var c = new Page();
            c.width = c.height = 256;
            var x = c.GetContext();
            x.fillStyle = "#f1efe8";
            x.FillRect(0, 0, 256, 256);
            // It has come through, about where it would.
            x.fillStyle = "#7a0f0c";
            foreach (var (px, py, r) in new[] { (138, 104, 17), (150, 113, 11), (126, 112, 9), (160, 96, 5) })
            {
                x.BeginPath();
                x.Ellipse(px, py, r, r * 0.75, 0.4, 0, 7);
                x.Fill();
            }
            var map = new CanvasTexture(c) { srgb = true };
            return (sheetMat = Style.ToonUnique(new ToonOpts { map = map, side = Side.Double }));
        }

        /// A sheet laid over somebody as they lie: it hangs from what is under it and pools on the ground round them.
        Mesh Drape(IPerson h)
        {
            h.Bones.root.UpdateWorldMatrix(true, true);
            var p = new Vector3();
            var lumps = new (double x, double y, double z, double r)[LUMPS.Length];
            for (var i = 0; i < LUMPS.Length; i++)
            {
                var (joint, ly, r) = LUMPS[i];
                h.Bones[joint].LocalToWorld(p.Set(0, ly, 0));
                lumps[i] = (p.x, p.y, p.z, r);
            }
            var (head, hip) = (lumps[0], lumps[4]);
            var yaw = Math.Atan2(head.x - hip.x, head.z - hip.z);
            // Pulled right up over the face, whatever that leaves showing at the other end.
            double s = Math.Sin(yaw), c = Math.Cos(yaw);
            double midX = head.x - s * (SheetL / 2 - 0.62), midZ = head.z - c * (SheetL / 2 - 0.62);
            var geo = new PlaneGeometry(SheetW, SheetL, SheetNX, SheetNZ).RotateX(-H).RotateY(Math.PI);
            var corners = geo.GetAttribute("position");
            var floorAt = ground(midX, midZ);
            for (var i = 0; i < corners.count; i++)
            {
                double lx = corners.GetX(i), lz = corners.GetZ(i);
                var wx = midX + lx * c + lz * s;
                var wz = midZ - lx * s + lz * c;
                var floor = ground(wx, wz) - floorAt + 0.014;
                var y = floor;
                foreach (var l in lumps)
                {
                    double dx = wx - l.x, dz = wz - l.z;
                    var d = Math.Sqrt(dx * dx + dz * dz);
                    var near = Math.Min(d, l.r * 0.8);
                    var top = l.y - floorAt + Math.Sqrt(Math.Max(0, l.r * l.r - near * near)) + 0.02;
                    var k = Math.Max(0, Math.Min(1, 1 - (d - l.r * 0.75) / (l.r * 0.4 + 0.16)));
                    y = Math.Max(y, floor + (top - floor) * k * k * (3 - 2 * k));
                }
                var low = Math.Max(0, 1 - (y - floor) * 7);
                y += low * 0.018 * (1 + Math.Sin(lx * 23 + lz * 9) * Math.Sin(lz * 17 - lx * 5));
                corners.SetY(i, y);
                corners.SetX(i, lx + low * 0.02 * Math.Sin(lz * 13));
            }
            geo.ComputeVertexNormals();
            var m = new Mesh(geo, Linen()) { name = "medic:sheet" };
            m.position.Set(midX, floorAt, midZ);
            m.rotation.y = yaw;
            m.castShadow = m.receiveShadow = true;
            return m;
        }

        void Lift(string id)
        {
            if (!sheets.TryGetValue(id, out var s)) return;
            s.mesh.RemoveFromParent();
            s.mesh.geometry.Dispose();
            sheets.Remove(id);
        }

        void Hang(IPerson h, Joint joint, Group g)
        {
            h.Bones[joint].Add(g);
            parts.Add(g);
        }

        public void Apply(FrameEms e)
        {
            if (e != null && open == null)
            {
                // Made as they pull up, not as they kneel down.
                open = GroundBag();
                shocker = Defib();
                scene.Add(open, shocker);
            }
            if (open != null)
            {
                open.visible = e?.kit != null;
                shocker.visible = e?.kit?.defib == true;
                if (e?.kit != null)
                {
                    double x = e.kit.x, z = e.kit.z, yaw = e.kit.yaw;
                    open.position.Set(x, ground(x, z), z);
                    open.rotation.y = yaw;
                    double dx = x + Math.Sin(yaw) * 0.42, dz = z + Math.Cos(yaw) * 0.42;
                    shocker.position.Set(dx, ground(dx, dz), dz);
                    shocker.rotation.y = yaw + 2.4;
                }
            }
            Wear(e?.on);
            var ids = e?.covered;
            lifted.Clear();
            foreach (var id in sheets.Keys)
                if (ids == null || !ids.Contains(id)) lifted.Add(id);
            foreach (var id in lifted) Lift(id);
            if (ids == null) return;
            foreach (var id in ids)
            {
                var b = body(id);
                if (b == null || !b.Bones.root.visible)
                {
                    Lift(id);
                    continue;
                }
                b.Bones.hips.GetWorldPosition(at);
                // Still settling, or somebody has kicked them.
                if (sheets.TryGetValue(id, out var s) && Math.Sqrt((s.x - at.x) * (s.x - at.x) + (s.z - at.z) * (s.z - at.z)) < 0.04) continue;
                double ax = at.x, az = at.z;
                Lift(id);
                var mesh = Drape(b);
                scene.Add(mesh);
                sheets[id] = new Sheet { mesh = mesh, x = ax, z = az };
            }
        }

        void Wear(FrameEmsOn on)
        {
            var h = on != null ? body(on.id) : null;
            bool mask = h != null && on.mask == true, pads = h != null && on.pads == true;
            // The old key spelled out: a missing mask and one that is off read differently, but hang the same.
            var same = h == null
                ? !worn
                : worn && wornId == on.id && wornMask == mask && wornPads == pads && wornBandage == on.bandage;
            if (same) return;
            foreach (var g in parts) PartKits.DropModel(g);
            parts.Clear();
            worn = false;
            if (h == null) return;
            if (mask) Hang(h, Joint.Neck, OxygenMask());
            if (pads) Hang(h, Joint.Spine, ChestPads());
            if (on.bandage is { } w && w >= 0 && w < WRAPS.Length && w == Math.Floor(w)) Hang(h, WRAPS[(int)w].joint, Bandage((int)w));
            (worn, wornId, wornMask, wornPads, wornBandage) = (true, on.id, mask, pads, on.bandage);
        }
    }
}
