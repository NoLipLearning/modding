using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.Batches;
using static PaidLeave.Town.SignKit;
using static PaidLeave.Town.Style;
using static PaidLeave.Town.TimeOfDay;
using static PaidLeave.Town.WorldTex;

namespace PaidLeave.Town
{
    public sealed class ParkView
    {
        /// Ducks paddle by day, the water tower light blinks, the bus shelter ad changes. `t` is seconds.
        public Action<double> update;
        /// Changes the church sign as a shift goes on (0 to 1); `undefined`: its own text.
        public Action<double?> shiftAt;
    }

    public static partial class ParkKit
    {
        /// The church has had a day too (Eric, Dec 25): a message for the start, the middle and the end of a shift.
        public static readonly List<string> SIGN_NEWS = new List<string> { "THOU SHALT\nNOT STEAL", "WHO TOOK\nTHE BELL", "BELL IS BACK\nWE SAW YOU\nDALE" };
        /// Which text is up: 0 its own, 1 to 3 the news.
        public static double SignAt(double? k) => k == null ? 0 : 1 + Math.Min(2, Math.Max(0, Math.Floor(k.Value * 3)));
        /// The park, the plaza, the church and the water tower: one-off set pieces from the `landmarks`
        /// list (kinds this file knows; the shop kit draws the rest). Drawn only; their collision is in
        /// the level's solids.
        public static ParkView BuildPark(Level level, Object3D root, Batch into = null)
        {
            // Drawn into the caller's batch when given (it flushes), else into our own.
            var b = into ?? new Batch();
            var extra = new List<Object3D>();
            double lit = LitLevel();
            var dark = Toon(0x2a2d33);
            var steel = Toon(0x8f949c);
            var wood = Toon(0x7a5a3a);
            var white = Toon(0xf4f1ea);
            var bronze = Toon(0x5a7a62);
            var stone = Toon(0x9a9a96);
            var blinks = new List<MeshToonMaterial>();
            var ducks = new List<Duck>();
            var ads = new List<Ad>();
            // A plane facing out of the frame (local +x) at local (x, y, z), for letters or a lit face.
            Mesh Face(Material mat, double w, double h, BatchFrame f, double x, double y, double z)
            {
                var m = new Mesh(new PlaneGeometry(w, h), mat);
                double c = Math.Cos(f.ry);
                double s = Math.Sin(f.ry);
                m.position.Set(f.x + x * c + z * s, f.y + y, f.z - x * s + z * c);
                m.rotation.y = f.ry + Math.PI / 2;
                extra.Push(m);
                m.name = Hung.Sheet;
                return m;
            }
            Mesh Board(string text, double glow, double w, double h, BatchFrame f, double x, double y, double z)
            {
                b.Box(dark, 0.12, h, w, x, y, z, f);
                return Face(new MeshBasicMaterial { map = SignTexture(text, glow, w / h), fog = true }, w, h, f, x + 0.065, y, z);
            }
            Mesh Paint(string text, double color, double w, double h, BatchFrame f, double x, double y,
                double z) => Face(new MeshLambertMaterial { map = PaintTexture(text, color, w / h), transparent = true, depthWrite = false }, w, h, f, x, y, z);
            // Each church sign: its own text, then the shift's three.
            var signs = new List<List<Mesh>>();
            var tmp = new Object3D();
            foreach (var lm in level.landmarks ?? new List<LevelLandmarks>())
                Landmark(lm);
            void Landmark(LevelLandmarks lm)
            {
                var at = lm.at ?? new XZ { x = 0, z = 0 };
                var f = new BatchFrame { x = at.x, y = 0, z = at.z, ry = lm.rotY ?? 0 };
                switch (lm.kind)
                {
                    case "pond":
                    Pond(lm);
                    break;
                    case "gazebo":
                    {
                        // An octagon on a low deck: posts, a rail, a pointed roof, two benches inside.
                        double r = 2.5;
                        b.Add(white, new CylinderGeometry(r + 0.2, r + 0.3, 0.3, 8), 0, 0.15, 0, new AddOptions { frame = f, ry = Math.PI / 8 });
                        for (var i = 0; i < 8; i++)
                        {
                            double a = ((double)i / 8) * Math.PI * 2;
                            b.Box(white, 0.16, 2.6, 0.16, Math.Cos(a) * r, 1.6, Math.Sin(a) * r, f);
                            if (i == 2)
                                continue;
                            double a2 = a + Math.PI / 8;
                            double rr = r * Math.Cos(Math.PI / 8);
                            b.Box(white, 0.08, 0.08, 2 * r * Math.Sin(Math.PI / 8), Math.Cos(a2) * rr, 1.15, Math.Sin(a2) * rr, f, -a2);
                        }
                        b.Add(Toon(0x5a5a60), new ConeGeometry(r + 0.6, 1.8, 8), 0, 3.8, 0, new AddOptions { frame = f, ry = Math.PI / 8 });
                        foreach (var z in new List<double> { -1.2, 1.2 })
                            b.Box(wood, 2.4, 0.08, 0.45, 0, 0.75, z, f);
                        // Carved into one post.
                        Paint("E.B. WAS HERE", 0x3a2a1a, 0.5, 0.12, Js.With(f.Copy(), it => { it.ry = f.ry; }), r + 0.09, 1.3, 0);
                        break;
                    }
                    case "playground":
                    {
                        // A slide, a swing frame with two swings, and a spring horse in a police hat.
                        var red = Toon(0xd04030);
                        var yellow = Toon(0xe8c030);
                        var blue = Toon(0x3a6ad0);
                        b.Box(steel, 0.08, 2, 0.08, 0, 1, -0.4, f);
                        b.Box(steel, 0.08, 2, 0.08, 0, 1, 0.4, f);
                        b.Box(red, 0.9, 0.08, 0.9, 0, 2, 0, f);
                        for (var i = 0; i < 6; i++)
                            b.Box(steel, 0.06, 0.06, 0.8, -0.3 - i * 0.12, 0.3 + i * 0.3, 0, f);
                        b.Add(yellow, new BoxGeometry(3.2, 0.06, 0.6), 1.6, 1.0, 0, new AddOptions { frame = f, rz = -0.62 });
                        // Swings, 4 m along.
                        foreach (var x in new List<double> { -1.2, 1.2 })
                        {
                            b.Add(blue, new BoxGeometry(0.08, 2.6, 0.08), x, 1.25, 3.2, new AddOptions { frame = f, rx = 0.3 });
                            b.Add(blue, new BoxGeometry(0.08, 2.6, 0.08), x, 1.25, 4.8, new AddOptions { frame = f, rx = -0.3 });
                        }
                        b.Box(blue, 2.6, 0.1, 0.1, 0, 2.5, 4, f);
                        foreach (var x in new List<double> { -0.5, 0.5 })
                        {
                            foreach (var dz in new List<double> { -0.2, 0.2 })
                                b.Box(steel, 0.02, 1.9, 0.02, x, 1.5, 4 + dz, f);
                            b.Box(dark, 0.45, 0.05, 0.2, x, 0.55, 4, f);
                        }
                        // The horse.
                        var brown = Toon(0x8a5a2a);
                        b.Add(steel, new CylinderGeometry(0.08, 0.08, 0.4, 6), 2, 0.2, -2.2, new AddOptions { frame = f });
                        b.Box(brown, 0.8, 0.35, 0.3, 2, 0.6, -2.2, f);
                        b.Box(brown, 0.25, 0.4, 0.22, 2.4, 0.9, -2.2, f);
                        b.Box(dark, 0.32, 0.08, 0.3, 2.42, 1.14, -2.2, f);
                        b.Box(Toon(0x1e2a4a), 0.22, 0.12, 0.24, 2.42, 1.22, -2.2, f);
                        break;
                    }
                    case "statue":
                    {
                        // The founder, asleep in a recliner, on a plinth.
                        b.Box(stone, 2.2, 1.3, 2.6, 0, 0.65, 0, f);
                        b.Box(stone, 2.5, 0.12, 2.9, 0, 1.36, 0, f);
                        b.Box(bronze, 1.1, 0.5, 1.6, 0, 1.67, 0, f);
                        b.Add(bronze, new BoxGeometry(0.3, 1.1, 1.6), -0.7, 2.25, 0, new AddOptions { frame = f, rz = -0.5 });
                        b.Add(bronze, new BoxGeometry(0.9, 0.2, 1.4), 0.95, 1.75, 0, new AddOptions { frame = f, rz = 0.15 });
                        foreach (var z in new List<double> { -0.7, 0.7 })
                            b.Box(bronze, 1.0, 0.35, 0.22, -0.1, 2.05, z, f);
                        b.Add(bronze, new BoxGeometry(0.9, 0.42, 0.7), -0.25, 2.15, 0, new AddOptions { frame = f, rz = -0.45 });
                        b.Add(bronze, new SphereGeometry(0.42, 10, 8), -0.05, 2.25, 0, new AddOptions { frame = f });
                        b.Add(bronze, new SphereGeometry(0.22, 10, 8), -0.72, 2.72, 0, new AddOptions { frame = f });
                        foreach (var z in new List<double> { -0.18, 0.18 })
                            b.Box(bronze, 1.2, 0.16, 0.18, 0.75, 1.95, z, f);
                        // The plaque goes on the long side, where the founder is seen in profile.
                        Board("IN HONOUR OF\nTHIRTY YEARS OF PAID LEAVE", 0xe8d8a0, 1.9, 0.5, Js.With(f.Copy(), it => { it.ry = f.ry + Math.PI / 2; }), 1.3, 0.8, 0);
                        break;
                    }
                    case "busshelter":
                    {
                        // Posts, a roof, a glass back, a bench, a lit ad that changes and a timetable.
                        var glass = ToonUnique(new ToonOpts { color = 0x9ab8c8, transparent = true, opacity = 0.35, depthWrite = false });
                        glass.userData["sheet"] = true;
                        foreach (var z in new List<double> { -1.6, 1.6 })
                        {
                            foreach (var x in new List<double> { -0.7, 0.7 })
                                b.Box(steel, 0.08, 2.4, 0.08, x, 1.2, z, f);
                        }
                        b.Box(steel, 1.7, 0.1, 3.5, 0, 2.45, 0, f);
                        b.Box(glass, 0.04, 1.9, 3.2, -0.7, 1.2, 0, f);
                        b.Box(wood, 0.4, 0.06, 2.4, -0.45, 0.48, 0, f);
                        // The ad panel stands at one end, facing the pavement.
                        var adF = Js.With(f.Copy(), it => { it.ry = f.ry; });
                        b.Box(dark, 0.16, 1.7, 1.2, 0, 1.15, 1.75, adF);
                        var maps = (lm.text ?? "").Cut("|").Map<string, Texture>(t => SignTexture(t, 0xffffff, 1.1 / 1.5));
                        var mat = new MeshBasicMaterial { map = maps[0], fog = true };
                        Face(mat, 1.1, 1.5, adF, 0.09, 1.15, 1.75);
                        if (maps.Count > 1)
                            ads.Push(new Ad { mat = mat, maps = maps });
                        Board("BUS 14\nNEXT BUS:\nEVENTUALLY", 0xf0e8d0, 0.6, 0.6, f, -0.66, 1.5, -1.0);
                        break;
                    }
                    case "hotdog":
                    {
                        b.Box(Toon(0xe8e4d8), 1.0, 0.9, 1.8, 0, 0.75, 0, f);
                        b.Box(Toon(0xd04030), 1.02, 0.18, 1.82, 0, 0.95, 0, f);
                        foreach (var z in new List<double> { -0.6, 0.6 })
                            b.Add(dark, new CylinderGeometry(0.22, 0.22, 0.08, 10), 0.52, 0.22, z, new AddOptions { frame = f, rz = Math.PI / 2 });
                        b.Add(steel, new CylinderGeometry(0.03, 0.03, 1.6, 5), 0, 1.9, 0, new AddOptions { frame = f });
                        b.Add(Toon(0xe8c030), new ConeGeometry(1.2, 0.5, 8), 0, 2.7, 0, new AddOptions { frame = f });
                        Board("HOT DOGS · PROBABLY", 0xffc040, 1.6, 0.3, f, 0.52, 1.35, 0);
                        break;
                    }
                    case "parklamp":
                    {
                        b.Add(dark, new CylinderGeometry(0.06, 0.09, 3.4, 6), 0, 1.7, 0, new AddOptions { frame = f });
                        b.Add(ToonUnique(new ToonOpts { color = 0x302a20, emissive = 0xffe2a8, emissiveIntensity = 0.4 + 2.2 * lit, raw = true }),
                            new SphereGeometry(0.24, 10, 8), 0, 3.55, 0, new AddOptions { frame = f });
                        break;
                    }
                    case "watertower":
                    WaterTower(lm, f);
                    break;
                    case "church":
                    Church(lm);
                    break;
                    case "gravestone":
                    {
                        double h = lm.h ?? 0.9;
                        b.Box(stone, 0.18, h, 0.7, 0, h / 2, 0, f);
                        b.Add(stone, new CylinderGeometry(0.35, 0.35, 0.18, 10, 1, false, 0, Math.PI), 0, h, 0, new AddOptions { frame = f, rz = Math.PI / 2, ry = Math.PI / 2 });
                        if (Js.Truthy(lm.text))
                            Paint(lm.text, 0x2a2a2a, 0.62, 0.36, f, 0.1, h * 0.6, 0);
                        break;
                    }
                    case "manholeParty":
                    {
                        // The lid is off, the light is on, and somebody down there has a balloon.
                        b.Add(ToonUnique(new ToonOpts { color = 0xffb13a, emissive = 0xff9a20, emissiveIntensity = 0.9, raw = true }), new CircleGeometry(0.44, 22), 0,
                            0.03, 0, new AddOptions { frame = f, rx = -Math.PI / 2 });
                        b.Add(dark, new TorusGeometry(0.46, 0.05, 6, 22), 0, 0.03, 0, new AddOptions { frame = f, rx = Math.PI / 2 });
                        b.Add(steel, new CylinderGeometry(0.46, 0.46, 0.06, 20), 0.95, 0.06, 0.25, new AddOptions { frame = f });
                        b.Add(white, new CylinderGeometry(0.008, 0.008, 1.75, 4), 0, 0.9, 0, new AddOptions { frame = f });
                        b.Add(Toon(0xe0342c), new SphereGeometry(0.3, 14, 10).Scale(1, 1.18, 1), 0, 2.1, 0, new AddOptions { frame = f });
                        break;
                    }
                    case "googly":
                    {
                        // Somebody has been round with a bag of eyes.
                        foreach (var (i, z) in new List<double> { -0.075, 0.075 }.Entries())
                        {
                            b.Add(white, new SphereGeometry(0.075, 10, 8), 0.2, 0.62, z, new AddOptions { frame = f });
                            b.Add(dark, new SphereGeometry(0.035, 8, 6), 0.255, i != 0 ? 0.6 : 0.645, z + (i != 0 ? 0.02 : -0.015), new AddOptions { frame = f });
                        }
                        break;
                    }
                    case "bottleNote":
                    {
                        var glass = ToonUnique(new ToonOpts { color = 0x4a9a6a, transparent = true, opacity = 0.6, raw = true });
                        var lie = new AddOptions { frame = f, rx = Math.PI / 2 };
                        b.Add(glass, new CylinderGeometry(0.06, 0.06, 0.26, 10), 0, 0.085, 0, lie);
                        b.Add(glass, new CylinderGeometry(0.025, 0.045, 0.12, 8), 0, 0.085, 0.19, lie);
                        b.Add(white, new CylinderGeometry(0.03, 0.03, 0.2, 8), 0, 0.085, 0, lie);
                        b.Add(wood, new CylinderGeometry(0.025, 0.025, 0.05, 8), 0, 0.085, 0.27, lie);
                        break;
                    }
                    case "lettersign":
                    {
                        // A church notice board: white face, black letters, on a brick base.
                        var lines = (lm.text ?? "").Cut("\n");
                        double w = Math.Max(2.2, Js.Max(lines.Map(l => (double)l.Length)) * 0.19);
                        b.Box(Toon(0x8a3a2a), 0.4, 0.7, w + 0.4, 0, 0.35, 0, f);
                        b.Box(white, 0.18, 1.0, w + 0.2, 0, 1.2, 0, f);
                        var own = Paint(lm.text ?? "", 0x111111, w, 0.85, f, 0.1, 1.2, 0);
                        signs.Push(Js.Cat<Mesh>(new List<Mesh> { own }, SIGN_NEWS.Map(t => Paint(t, 0x111111, w, 0.85, f, 0.1, 1.2, 0))));
                        foreach (var m in signs.At(-1).Sub(1))
                            m.visible = false;
                        break;
                    }
                }
            }
            void Pond(LevelLandmarks lm)
            {
                // An irregular pond from three overlapping flat ovals, a stone rim and six ducks.
                var at = lm.at;
                var to = lm.to ?? at;
                double cx = (at.x + to.x) / 2;
                double cz = (at.z + to.z) / 2;
                double hx = Math.Abs(to.x - at.x) / 2;
                double hz = Math.Abs(to.z - at.z) / 2;
                var water = Toon(0x3a7a9a);
                var mud = Toon(0x5a5040);
                var lobes = new List<Lobe> { new Lobe { x = 0, z = 0, sx = hx, sz = hz * 0.7 },
                    new Lobe { x = -hx * 0.25, z = hz * 0.45, sx = hx * 0.7, sz = hz * 0.5 }, new Lobe { x = hx * 0.3, z = -hz * 0.4, sx = hx * 0.65, sz = hz * 0.55 } };
                foreach (var l in lobes)
                {
                    var rim = new CylinderGeometry(1, 1, 0.06, 20);
                    rim.Scale(l.sx + 0.35, 1, l.sz + 0.35);
                    b.Add(mud, rim, cx + l.x, 0.025, cz + l.z);
                    var g = new CylinderGeometry(1, 1, 0.04, 20);
                    g.Scale(l.sx, 1, l.sz);
                    b.Add(water, g, cx + l.x, 0.05, cz + l.z);
                }
                double n = 6;
                var bodyGeo = new SphereGeometry(0.22, 8, 6).Scale(1.4, 0.8, 1);
                var headGeo = new SphereGeometry(0.11, 8, 6);
                var body = new InstancedMesh(bodyGeo, Toon(0x8a6a3a), n);
                var head = new InstancedMesh(headGeo, Toon(0x2a6a3a), n);
                var spots = new List<ParkKitSpot>();
                for (var i = 0; i < n; i++)
                    spots.Push(new ParkKitSpot { cx = cx, cz = cz, rx = hx * (0.25 + 0.1 * (i % 3)), rz = hz * (0.3 + 0.08 * (i % 4)), a = (i / n) * Math.PI * 2,
                        speed = 0.05 + 0.015 * (i % 3) });
                ducks.Push(new Duck { body = body, head = head, spots = spots });
                PlaceDucks(0);
                extra.Push(body, head);
            }
            void PlaceDucks(double t)
            {
                // By day they paddle round slowly; by night they sit still where they are.
                double swim = lit < 0.5 ? t : 0;
                foreach (var d in ducks)
                {
                    d.spots.ForEach((s, i) =>
                        {
                            double a = s.a + swim * s.speed;
                            double x = s.cx + Math.Cos(a) * s.rx;
                            double z = s.cz + Math.Sin(a) * s.rz;
                            double yaw = Math.Atan2(-Math.Sin(a) * s.rx, Math.Cos(a) * s.rz) + Math.PI / 2;
                            tmp.position.Set(x, 0.14, z);
                            tmp.rotation.Set(0, yaw, 0);
                            tmp.UpdateMatrix();
                            d.body.SetMatrixAt(i, tmp.matrix);
                            tmp.position.Set(x + Math.Cos(yaw) * 0.26, 0.32, z - Math.Sin(yaw) * 0.26);
                            tmp.UpdateMatrix();
                            d.head.SetMatrixAt(i, tmp.matrix);
                    });
                    d.body.instanceMatrix.needsUpdate = true;
                    d.head.instanceMatrix.needsUpdate = true;
                }
            }
            void WaterTower(LevelLandmarks lm, BatchFrame f)
            {
                // Four splayed legs with cross braces, a white tank with the town name, a red light on top.
                double h = lm.h ?? 17;
                double tankH = 5;
                double legTop = h - tankH - 0.6;
                double r = 3.6;
                foreach (var (sx, sz) in new List<(double, double)> { (1, 1), (1, -1), (-1, 1), (-1, -1) })
                {
                    double lean = 0.06;
                    b.Add(steel, new CylinderGeometry(0.16, 0.2, legTop, 6), sx * 2.6 * 1.15, legTop / 2, sz * 2.6 * 1.15, new AddOptions { frame = f, rx = -sz * lean, rz = sx * lean });
                }
                foreach (var y in new List<double> { legTop * 0.35, legTop * 0.7 })
                {
                    foreach (var (x, z, ry) in new List<(double, double, double)> { (0, 3.0, 0), (0, -3.0, 0), (3.0, 0, Math.PI / 2), (-3.0, 0, Math.PI / 2) })
                        b.Box(steel, 6, 0.1, 0.1, x, y, z, f, ry);
                }
                b.Add(steel, new CylinderGeometry(0.4, 0.4, legTop, 8), 0, legTop / 2, 0, new AddOptions { frame = f });
                b.Add(white, new CylinderGeometry(r, r, tankH, 20), 0, legTop + 0.6 + tankH / 2, 0, new AddOptions { frame = f });
                b.Add(white, new CylinderGeometry(r * 0.9, r * 0.6, 0.6, 20), 0, legTop + 0.3, 0, new AddOptions { frame = f });
                b.Add(Toon(0xb8bcc2), new ConeGeometry(r + 0.15, 1.6, 20), 0, h + 0.8, 0, new AddOptions { frame = f });
                b.Add(steel, new TorusGeometry(r + 0.4, 0.05, 4, 24), 0, legTop + 0.7, 0, new AddOptions { frame = f, rx = Math.PI / 2 });
                // The name on the town side, the graffiti under it.
                var tf = Js.With(f.Copy(), it => { it.ry = f.ry; });
                Paint("MILLBROOK", 0x2a4a8a, 5.2, 1.3, tf, r + 0.02, legTop + 0.6 + tankH * 0.62, 0);
                if (Js.Truthy(lm.text))
                    Paint(lm.text, 0xc03050, 4.4, 0.6, tf, r + 0.03, legTop + 0.6 + tankH * 0.25, 0);
                var red = ToonUnique(new ToonOpts { color = 0x300808, emissive = 0xff2020, emissiveIntensity = 2, raw = true });
                blinks.Push(red);
                b.Add(red, new SphereGeometry(0.2, 8, 6), 0, h + 1.7, 0, new AddOptions { frame = f });
            }
            void Church(LevelLandmarks lm)
            {
                // White board walls, a grey gable roof along the length, a steeple at the front end with a red
                // door under it, and tall coloured windows down both sides.
                var at = lm.at;
                var to = lm.to ?? at;
                double x0 = Math.Min(at.x, to.x);
                double x1 = Math.Max(at.x, to.x);
                double z0 = Math.Min(at.z, to.z);
                double z1 = Math.Max(at.z, to.z);
                double W = x1 - x0;
                double D = z1 - z0;
                double cx = (x0 + x1) / 2;
                double wallH = lm.h ?? 6;
                double cz = (z0 + z1) / 2;
                // Made of what the houses are made of: lap siding on a stone footing, corner boards, shingles.
                var boards = Toon(0xf4f1ea, new ToonOpts { map = SidingTex() });
                var roof = Toon(0x5a5a60, new ToonOpts { map = ShingleTex() });
                var trim = Toon(0xd9d3c4);
                b.Mbox(stone, W + 0.2, 0.42, D + 0.2, cx, 0.21, cz);
                b.Mbox(boards, W, wallH, D, cx, wallH / 2, cz);
                foreach (var x in new List<double> { x0, x1 })
                {
                    foreach (var z in new List<double> { z0, z1 })
                        b.Box(trim, 0.2, wallH, 0.2, x, wallH / 2, z);
                }
                // Gable roof: two slopes from the ridge out over the eaves, with a pale board along every edge.
                double tan = Math.Tan(0.62);
                double @out = W / 2 + 0.55;
                double top = wallH + (tan * W) / 2 + 0.18;
                var (zA, zB, thick) = (z0 - 0.45, z1 + 0.45, 0.2);
                Vector3 P(double p, double z, double down = 0) => new Vector3(cx + p, top - Math.Abs(p) * tan - down, z);
                void Face4(Material m, List<Vector3> c, Vector3 n) => b.Add(m, QuadGeo(c[0], c[1], c[2], c[3], n), 0, 0, 0);
                foreach (var s in new List<double> { -1, 1 })
                {
                    Face4(roof, new List<Vector3> { P(0, zA), P(0, zB), P(s * @out, zB), P(s * @out, zA) }, new Vector3(0, 1, 0));
                    Face4(dark, new List<Vector3> { P(0, zA, thick), P(0, zB, thick), P(s * @out, zB, thick), P(s * @out, zA, thick) }, new Vector3(0, -1, 0));
                    Face4(trim, new List<Vector3> { P(s * @out, zA), P(s * @out, zB), P(s * @out, zB, thick), P(s * @out, zA, thick) }, new Vector3(s, 0, 0));
                    foreach (var (z, n) in new List<(double, double)> { (zA, -1), (zB, 1) })
                        Face4(trim, new List<Vector3> { P(0, z), P(s * @out, z), P(s * @out, z, thick), P(0, z, thick) }, new Vector3(0, 0, n));
                }
                b.Add(dark, new BoxGeometry(0.24, 0.24, zB - zA).RotateZ(Math.PI / 4), cx, top, cz);
                foreach (var (z, n) in new List<(double, double)> { (z0, -1), (z1, 1) })
                    b.Add(boards, TriGeo(new Vector3(x0, wallH, z), new Vector3(x1, wallH, z), new Vector3(cx, wallH + (tan * W) / 2, z), new Vector3(0, 0, n),
                        new Vector3(0, 1, 0)), 0, 0, 0);
                // Steeple on the front (low z) end: tower, belfry, spire.
                double sz = z0 + 1.6;
                double towerH = Js.Truthy(lm.h) ? lm.h.Value + 4 : 10;
                b.Mbox(stone, 3.4, 0.42, 3.4, cx, 0.21, sz);
                b.Mbox(boards, 3.2, towerH, 3.2, cx, towerH / 2, sz);
                foreach (var dx in new List<double> { -1.6, 1.6 })
                {
                    foreach (var dz in new List<double> { -1.6, 1.6 })
                        b.Box(trim, 0.18, towerH, 0.18, cx + dx, towerH / 2, sz + dz);
                }
                b.Box(trim, 3.5, 0.22, 3.5, cx, towerH - 0.05, sz);
                foreach (var (dx, dz) in new List<(double, double)> { (1.3, 1.3), (1.3, -1.3), (-1.3, 1.3), (-1.3, -1.3) })
                    b.Box(white, 0.3, 2.2, 0.3, cx + dx, towerH + 1.1, sz + dz);
                b.Box(trim, 3.5, 0.2, 3.5, cx, towerH + 2.3, sz);
                b.Add(roof, new ConeGeometry(2.0, 5.5, 4), cx, towerH + 2.4 + 2.75, sz, new AddOptions { ry = Math.PI / 4 });
                b.Add(Toon(0xc8a040), new SphereGeometry(0.4, 8, 6), cx, towerH + 1.2, sz);
                // The red double door in its frame, on the front, with two steps up to it.
                var red = Toon(0x8a2a2a);
                double door = z0 - 0.06;
                b.Box(trim, 2.0, 2.85, 0.1, cx, 1.42, door + 0.02);
                b.Box(red, 1.6, 2.6, 0.12, cx, 1.3, door);
                b.Box(dark, 0.03, 2.6, 0.14, cx, 1.3, door);
                foreach (var s in new List<double> { -1, 1 })
                {
                    foreach (var (y, h) in new List<(double, double)> { (0.65, 0.8), (1.8, 1.1) })
                        b.Box(Toon(0x641c1c), 0.5, h, 0.15, cx + s * 0.4, y, door);
                    b.Box(Toon(0xd2a64a), 0.06, 0.26, 0.2, cx + s * 0.09, 1.2, door);
                }
                b.Box(stone, 2.8, 0.14, 1.3, cx, 0.07, z0 - 0.65);
                b.Box(stone, 2.4, 0.14, 0.8, cx, 0.21, z0 - 0.4);
                // Tall windows down both long sides, faintly lit at night.
                var glass = ToonUnique(new ToonOpts { color = 0x3a2a4a, emissive = 0xc890ff, emissiveIntensity = 0.15 + 0.9 * lit, raw = true });
                for (double z = z0 + 5; z < z1 - 1.5; z += 3.5)
                {
                    foreach (var (x, n) in new List<(double, double)> { (x0, -1), (x1, 1) })
                    {
                        // A pointed arch, a pale frame round it, a sill and thin bars.
                        b.Box(trim, 0.1, 2.76, 1.24, x + n * 0.02, 2.75, z);
                        b.Add(trim, new CylinderGeometry(0.62, 0.62, 0.1, 3, 1).RotateZ(Math.PI / 2), x + n * 0.02, 4.42, z);
                        b.Box(glass, 0.08, 2.6, 1.0, x + n * 0.05, 2.8, z);
                        b.Add(glass, new CylinderGeometry(0.47, 0.47, 0.08, 3, 1).RotateZ(Math.PI / 2), x + n * 0.05, 4.32, z);
                        foreach (var y in new List<double> { 2.1, 2.9, 3.7 })
                            b.Box(trim, 0.05, 0.05, 1.0, x + n * 0.09, y, z);
                        b.Box(trim, 0.05, 2.6, 0.05, x + n * 0.09, 2.8, z);
                        b.Box(trim, 0.26, 0.1, 1.4, x + n * 0.1, 1.42, z);
                    }
                }
            }
            if (into == null)
                b.Flush(root, true);
            foreach (var m in extra)
                root.Add(m);
            return new ParkView { shiftAt = k =>
                {
                    double n = SignAt(k);
                    foreach (var s in signs)
                        s.ForEach((m, i) => m.visible = i == n);
                }, update = t =>
                {
                    foreach (var m in blinks)
                        m.emissiveIntensity = (t % 2 < 1 ? 3 : 0.1) * (0.2 + lit);
                    if (lit < 0.5)
                        PlaceDucks(t);
                    foreach (var a in ads)
                    {
                        var map = a.maps[(int)(Math.Floor(t / 7) % a.maps.Count)];
                        if (a.mat.map != map)
                        {
                            a.mat.map = map;
                            a.mat.needsUpdate = true;
                        }
                    }
                } };
        }
    }

    public sealed class ParkKitSpot
    {
        public double cx;
        public double cz;
        public double rx;
        public double rz;
        public double a;
        public double speed;
    }

    public sealed class Duck
    {
        public InstancedMesh body;
        public InstancedMesh head;
        public List<ParkKitSpot> spots;
    }

    public sealed class Ad
    {
        public MeshBasicMaterial mat;
        public List<Texture> maps;
    }

    public sealed class Lobe
    {
        public double x;
        public double z;
        public double sx;
        public double sz;
    }

}
