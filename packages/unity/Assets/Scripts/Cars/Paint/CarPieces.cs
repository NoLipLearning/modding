using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.Materials;

namespace PaidLeave.CarPaint
{
    using Mesh = PaidLeave.Three.Mesh;

    /// The scene's own chips, which are thrown somewhere else (`elsewhere.bits`): null means nobody draws them.
    public static class CarBits
    {
        public delegate void Thrower(Vector3 from, Vector3 to, int many, int seed, int[] colors, bool outside, double speed, double size, bool flat, string what);
        public static Thrower Throw;
    }

    /// Where the parts of a vehicle are that can come off, in its own space (x to its left, z to its front): told to `Cars.Shape`.
    public sealed class Pieces
    {
        /// The middles of the wheels: how high up, how far out their caps are and how big (m), and where along it (front, rear).
        public double hub, face, cap;
        public double[] wheel;
        /// What a hubcap is made of.
        public HashSet<string> shell;
        /// Its bumpers, front and rear: the middle, and half the size.
        public double[][] beam, bar;
        /// A front door on the left: its hinge, its middle from there, half its size.
        public double[] hinge, middle, leaf;
        /// Its rims, and its tyres: how far out their middles are and how wide a mark they leave (front, rear).
        public double rim;
        public double[] @out, tread;
        /// What a tyre is made of.
        public HashSet<string> tyre;
        internal Pieces With(Action<Pieces> change)
        {
            var p = (Pieces)MemberwiseClone();
            change(p);
            return p;
        }
    }

    /// What comes off a car, cut out of the car as it is drawn (and dented) by then: its bumpers, hubcaps and front doors (carPieces.ts).
    public static class CarPieces
    {
        static readonly Pieces CAR = new Pieces
        {
            hub = 0.34,
            face = 0.985,
            cap = 0.22,
            wheel = new[] { 1.45, -1.45 },
            shell = new HashSet<string> { "details", "trim", "chrome" },
            beam = new[] { new[] { 0, 0.44, 2.3 }, new[] { 0, 0.44, -2.3 } },
            bar = new[] { new[] { 0.9, 0.11, 0.13 }, new[] { 0.9, 0.11, 0.13 } },
            hinge = new[] { 0.93, 0.62, 0.85 },
            middle = new[] { -0.005, 0.23, -0.575 },
            leaf = new[] { 0.05, 0.49, 0.58 },
            rim = 0.22,
            @out = new[] { 0.86, 0.86 },
            tread = new[] { 0.2, 0.2 },
            tyre = new HashSet<string> { "rubber" },
        };
        /// In front its push bar, behind the strip under the tailgate; a black star with a bright middle on each wheel.
        static readonly Pieces SUV = CAR.With(p =>
        {
            p.hub = 0.36;
            p.cap = 0.2;
            p.shell = new HashSet<string> { "dark", "rim" };
            p.beam = new[] { new[] { 0, 0.67, 2.46 }, new[] { 0, 0.45, -2.36 } };
            p.bar = new[] { new[] { 0.4, 0.25, 0.04 }, new[] { 0.75, 0.08, 0.04 } };
            // (Its window goes up higher.)
            p.middle = new[] { -0.005, 0.45, -0.575 };
            p.leaf = new[] { 0.05, 0.71, 0.58 };
            p.rim = 0.24;
            p.@out = new[] { 0.84, 0.84 };
        });
        /// Behind, the step.
        static readonly Pieces AMBULANCE = new Pieces
        {
            hub = 0.4,
            face = 1.045,
            cap = 0.25,
            wheel = new[] { 2, -1.72 },
            shell = new HashSet<string> { "dark", "chrome" },
            beam = new[] { new[] { 0, 0.52, 2.89 }, new[] { 0, 0.37, -2.87 } },
            bar = new[] { new[] { 1, 0.12, 0.07 }, new[] { 1, 0.04, 0.1 } },
            hinge = new[] { 0.98, 1.34, 1.47 },
            middle = new[] { -0.03, 0, -0.385 },
            leaf = new[] { 0.05, 0.7, 0.385 },
            rim = 0.27,
            @out = new[] { 0.9, 0.85 },
            tread = new[] { 0.24, 0.34 },
            tyre = new HashSet<string> { "rubber", "trim" },
        };
        /// In front the tray with the hose in it. Its doors stay shut: they are painted on.
        static readonly Pieces ENGINE = AMBULANCE.With(p =>
        {
            p.hub = 0.5;
            p.face = 1.125;
            p.cap = 0.31;
            p.wheel = new[] { 2.2, -1.95 };
            p.beam = new[] { new[] { 0, 0.62, 3.5 }, new[] { 0, 0.45, -3.44 } };
            p.bar = new[] { new[] { 1.12, 0.15, 0.13 }, new[] { 1.1, 0.06, 0.17 } };
            p.rim = 0.34;
            p.@out = new[] { 0.95, 0.86 };
            p.tread = new[] { 0.3, 0.48 };
        });
        /// The edge of a bare rim stands so far out from the painted one (m): that is what it runs on.
        public const double LIP = 0.012;
        public static Pieces Of(FrameCars c) => c.engine == true ? ENGINE : c.ambulance == true ? AMBULANCE : c.suv == true ? SUV : CAR;
        public static float[] Sizes(Pieces p)
        {
            var all = new List<double> { p.hub, p.face, p.cap };
            all.AddRange(p.wheel);
            all.AddRange(p.beam[0]); all.AddRange(p.bar[0]); all.AddRange(p.beam[1]); all.AddRange(p.bar[1]);
            all.AddRange(p.hinge); all.AddRange(p.middle); all.AddRange(p.leaf);
            all.Add(p.rim + LIP); all.AddRange(p.tread); all.AddRange(p.@out);
            return all.ConvertAll(v => (float)v).ToArray();
        }
        /// What a mesh of a car is made of: an ambulance and a fire engine have it in its name.
        public static string Stuff(Object3D o)
        {
            if (o.userData.TryGetValue("part", out var part) && part is string s) return s;
            var names = o.name.Split(':');
            return names.Length > 1 ? names[1] : "";
        }

        /// The faces of a shape whose middle passes `takes`, as a shape of their own; null if there are none.
        public static BufferGeometry Cut(BufferGeometry geo, Func<double, double, double, bool> takes)
        {
            var all = geo.index != null ? geo.ToNonIndexed() : geo;
            var pos = all.GetAttribute("position");
            var mine = new List<int>();
            for (var i = 0; i + 2 < pos.count; i += 3)
            {
                var x = (pos.GetX(i) + pos.GetX(i + 1) + pos.GetX(i + 2)) / 3;
                var y = (pos.GetY(i) + pos.GetY(i + 1) + pos.GetY(i + 2)) / 3;
                var z = (pos.GetZ(i) + pos.GetZ(i + 1) + pos.GetZ(i + 2)) / 3;
                if (takes(x, y, z)) { mine.Add(i); mine.Add(i + 1); mine.Add(i + 2); }
            }
            if (mine.Count == 0) return null;
            var shape = new BufferGeometry();
            foreach (var (name, a) in all.attributes)
            {
                var to = new float[mine.Count * a.itemSize];
                for (var i = 0; i < mine.Count; i++)
                    for (var c = 0; c < a.itemSize; c++) to[i * a.itemSize + c] = (float)a.GetComponent(mine[i], c);
                shape.SetAttribute(name, new BufferAttribute(to, a.itemSize));
            }
            return shape;
        }
        /// The half of a shape that is in front (`end` 1) or behind (-1), or on the left (1) or right (-1) by `x`; null if there is none.
        public static BufferGeometry Half(BufferGeometry geo, int end, char by = 'z') => Cut(geo, (x, _, z) => (by == 'x' ? x : z) * end > 0);

        /// Takes the bumper off the car, bent as it is by now, as a thing of its own.
        static Group Loosen(Object3D group, int end, double high, double seat)
        {
            var @out = new Group { name = "loose bumper" };
            foreach (var o in group.children.ToArray())
            {
                if (!(o is Mesh m)) continue;
                var part = m.userData.TryGetValue("part", out var named) ? named as string : null;
                var mine = (m.userData.TryGetValue("bumper", out var bumper) && PaidLeave.Town.Js.Truthy(bumper)) || part == "bumper";
                if (!(mine || (end > 0 && (part == "push" || part == "frontPlate")))) continue;
                m.UpdateMatrix();
                var own = m.geometry.Clone().ApplyMatrix4(m.matrix);
                var goes = Half(own, end)?.Translate(0, -high, -seat);
                if (goes == null) continue;
                var piece = new Mesh(goes, m.material) { materials = m.materials };
                piece.castShadow = m.castShadow;
                piece.receiveShadow = m.receiveShadow;
                @out.Add(piece);
                var stays = Half(own, -end);
                if (stays != null)
                {
                    // (What it was may be shared with other cars: those keep it.)
                    m.geometry = stays;
                    m.position.Set(0, 0, 0);
                    m.rotation.Set(0, 0, 0);
                }
                else m.visible = false;
            }
            group.parent.Add(@out);
            return @out;
        }

        /// A door that was hit is bent, and its lettering is a sheet of four corners that bent another way: half of it went into the
        /// door. Here it is laid on the door again, whatever shape that has by now.
        static void Letter(Mesh sheet, Mesh panel, int side)
        {
            var door = panel.geometry.index != null ? panel.geometry.ToNonIndexed() : panel.geometry;
            var pos = door.GetAttribute("position");
            var tri = new[] { new Vector3(), new Vector3(), new Vector3() };
            var at = new Vector3();
            panel.UpdateMatrix();
            // How far out the door is at that height and place along the car.
            double Out(double y, double z)
            {
                var most = 0.0;
                for (var i = 0; i + 2 < pos.count; i += 3)
                {
                    for (var k = 0; k < 3; k++) tri[k].FromBufferAttribute(pos, i + k).ApplyMatrix4(panel.matrix);
                    Vector3 a = tri[0], b = tri[1], c = tri[2];
                    var whole = (b.y - a.y) * (c.z - a.z) - (c.y - a.y) * (b.z - a.z);
                    if (Math.Abs(whole) < 1e-4) continue;
                    var u = ((y - a.y) * (c.z - a.z) - (c.y - a.y) * (z - a.z)) / whole;
                    var v = ((b.y - a.y) * (z - a.z) - (y - a.y) * (b.z - a.z)) / whole;
                    if (u < -0.02 || v < -0.02 || u + v > 1.02) continue;
                    most = Math.Max(most, side * (a.x + (b.x - a.x) * u + (c.x - a.x) * v));
                }
                return most;
            }
            // (Its size is what it was built with: a dent only moves its corners.)
            var wide = sheet.userData.TryGetValue("w", out var w) ? Convert.ToDouble(w) : 1.02;
            var high = sheet.userData.TryGetValue("h", out var h) ? Convert.ToDouble(h) : 0.51;
            var flat = new PlaneGeometry(wide, high, 16, 8);
            sheet.UpdateMatrix();
            var back = sheet.matrix.Clone().Invert();
            var p = flat.GetAttribute("position");
            for (var i = 0; i < p.count; i++)
            {
                at.FromBufferAttribute(p, i).ApplyMatrix4(sheet.matrix);
                var x = Out(at.y, at.z);
                if (x != 0 && !double.IsNaN(x)) at.x = side * (x + 0.008);
                at.ApplyMatrix4(back);
                p.SetXYZ(i, at.x, at.y, at.z);
            }
            flat.ComputeVertexNormals();
            sheet.geometry = flat;
        }
        /// Takes a front door off the car, with its window, mirror and lettering.
        static Group Unhang(Object3D group, int side, Pieces pieces)
        {
            var (hinge, middle) = (pieces.hinge, pieces.middle);
            var @out = new Group { name = "loose door" };
            // An ambulance has its cab doors on hinges of their own.
            var own = group.children.Find(o => o.name == "ambulanceCabDoor" && o.position.x * side > 0);
            if (own != null) foreach (var o in own.children) o.position.Add(own.position);
            var mine = own != null ? new List<Object3D>(own.children)
                : group.children.FindAll(o => o.userData.TryGetValue("door", out var d) && Convert.ToDouble(d) == side);
            var panel = mine.Find(o => Stuff(o) == "door" || Stuff(o) == "white") as Mesh;
            // (Of what belongs to a door only the lettering is no part of the body.)
            foreach (var o in mine) if (panel != null && Stuff(o) == "" && o is Mesh sheet) Letter(sheet, panel, side);
            foreach (var o in mine)
            {
                // (The same thing goes on hanging in there: its window can still be shot out.)
                o.position.x -= side * (hinge[0] + middle[0]);
                o.position.y -= hinge[1] + middle[1];
                o.position.z -= hinge[2] + middle[2];
                @out.Add(o);
            }
            group.parent.Add(@out);
            return @out;
        }

        static readonly Material steel = Std(0x2a2d31);
        static readonly Material nut = Std(0x9a9da1);
        /// What a wheel looks like with no cap: a dark dish with five nuts. In the wheel's own place on the car.
        static Mesh[] Bare(int side, double z, Pieces p)
        {
            double cap = p.cap, face = p.face, hub = p.hub;
            var dish = new CylinderGeometry(cap * 0.97, cap * 0.97, 0.02, 16).RotateZ(Math.PI / 2);
            var nuts = new List<double>();
            var normals = new List<double>();
            for (var i = 0; i < 5; i++)
            {
                var g = new CylinderGeometry(cap * 0.082, cap * 0.082, 0.03, 6)
                    .RotateZ(Math.PI / 2)
                    .ToNonIndexed();
                var a = (i * Math.PI * 2) / 5;
                g.Translate(0, Math.Cos(a) * cap * 0.39, Math.Sin(a) * cap * 0.39);
                foreach (var v in g.GetAttribute("position").array) nuts.Add(v);
                foreach (var v in g.GetAttribute("normal").array) normals.Add(v);
                g.Dispose();
            }
            var bolts = new BufferGeometry();
            bolts.SetAttribute("position", new Float32BufferAttribute(nuts, 3));
            bolts.SetAttribute("normal", new Float32BufferAttribute(normals, 3));
            return new[]
            {
                new Mesh(dish.Translate(side * face, hub, z), steel),
                new Mesh(bolts.Translate(side * (face + 0.013), hub, z), nut),
            };
        }
        /// Takes the cap off one wheel: it turned with the wheel, and the wheel turns on without it.
        static Group Uncap(Object3D group, int end, int side, Pieces p)
        {
            var @out = new Group { name = "loose hubcap" };
            var back = new Mesh(new CylinderGeometry(p.cap, p.cap, 0.012, 16).RotateZ(Math.PI / 2), steel);
            back.position.x = -side * 0.008;
            @out.Add(back);
            var road = group.GetObjectByName(end > 0 ? "road:F" : "road:B");
            var pivot = road != null && road.children.Count > 0 ? road.children[0] : null;
            if (pivot != null)
            {
                var z = pivot.position.z;
                var parts = pivot.children[0];
                foreach (var o in parts.children.ToArray())
                {
                    var m = o as Mesh;
                    if (m != null && Stuff(m) == "rim" && !p.shell.Contains("rim")) back.material = m.material;
                    if (m == null || !p.shell.Contains(Stuff(m))) continue;
                    var goes = Half(m.geometry, side, 'x')?.Translate(-side * p.face, -p.hub, -z);
                    if (goes != null) @out.Add(new Mesh(goes, m.material) { materials = m.materials });
                    // (Shared with other cars, so this wheel pair gets a shape of its own.)
                    var none = new BufferGeometry().SetAttribute("position", new Float32BufferAttribute(new float[0], 3));
                    m.geometry = Half(m.geometry, -side, 'x') ?? none;
                }
                // Front wheels that have steered are two of their own (wheels.ts).
                var own = road.children.Find(g => g.name == $"steer:{side}");
                var at = own != null && own.children.Count > 0 ? own.children[0].position : null;
                if (own != null) foreach (var m in own.children) if (p.shell.Contains(Stuff(m))) m.visible = false;
                foreach (var m in Bare(side, z, p))
                {
                    m.userData["noDent"] = true;
                    parts.Add(m);
                    if (own == null || at == null) continue;
                    var too = new Mesh(m.geometry, m.material);
                    too.position.Copy(at);
                    own.Add(too);
                }
            }
            foreach (var o in @out.children) o.castShadow = true;
            group.parent.Add(@out);
            return @out;
        }
        /// Part `e` of `Cars.Sits`, as a thing of its own.
        public static Group TakeOff(Object3D group, int e, Pieces p, Func<int, double> seat)
        {
            var side = e % 2 != 0 ? -1 : 1;
            if (e < 2) return Loosen(group, side, p.beam[e][1], seat(side));
            return e < 6 ? Uncap(group, e < 4 ? 1 : -1, side, p) : Unhang(group, side, p);
        }
    }
}
