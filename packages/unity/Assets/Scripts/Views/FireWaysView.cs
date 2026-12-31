using System;
using System.Collections.Generic;
using PaidLeave.Items;
using PaidLeave.Sim;
using PaidLeave.Three;
using PaidLeave.Town;
using static PaidLeave.Town.Style;

namespace PaidLeave.Views
{
    using Js = PaidLeave.Town.Js;
    using Side = PaidLeave.Three.Side;
    using Loose = PaidLeave.Sim.Loose;

    /// Burning tyres, embers and hats, foam, the picnic blanket and the gun on the roof. Burning ground is drawn with
    /// the lines of fire (`FireTrail`).
    public sealed class FireWaysView
    {
        const int FOAM = 700;
        const int EMBER = 160;
        const int N = 14;

        static double Rnd(double i, double k)
        {
            var v = V8.Sin(i * 91.7 + k * 233.1) * 43758.5453;
            return v - Math.Floor(v);
        }

        readonly ILicks cs;
        readonly InstancedMesh foam, flame;
        readonly Group[] tyres = new Group[8];
        readonly PlaneGeometry cloth;
        readonly Mesh sheet;
        readonly Group gun;
        readonly Matrix4 mat = new Matrix4();
        readonly Vector3 at = new Vector3(), s = new Vector3(), ahead = new Vector3();
        readonly Quaternion q = new Quaternion();
        readonly Euler e = new Euler();
        readonly Color tint = new Color();
        readonly Loose stream = new Loose();
        int balls, licked;
        double now;

        /// `licks`: draws the burning things' flames in place of the lumps here.
        public FireWaysView(Object3D scene, ILicks licks = null)
        {
            foam = new InstancedMesh(new IcosahedronGeometry(1, 2), Toon(0xf6f8fb, new ToonOpts { smooth = true, emissive = 0x3c4046 }), FOAM);
            flame = new InstancedMesh(Flamess.Lump(), new MeshBasicMaterial { color = 0xffffff, toneMapped = false }, EMBER);
            var white = new float[EMBER * 3];
            Array.Fill(white, 1f);
            flame.instanceColor = new BufferAttribute(white, 3);
            cs = licks;
            if (cs != null) scene.Add(cs.Mesh);
            for (var i = 0; i < tyres.Length; i++)
            {
                var g = new Group();
                var m = new Mesh(new TorusGeometry(0.27, 0.115, 10, 20).RotateY(Math.PI / 2), Toon(0x1d1c1e));
                m.castShadow = true;
                g.Add(m);
                scene.Add(g);
                tyres[i] = g;
            }
            foreach (var m in new[] { foam, flame })
            {
                m.frustumCulled = false;
                m.count = 0;
                scene.Add(m);
            }
            foam.castShadow = foam.receiveShadow = true;
            // The blanket: a cloth of N by N squares, silver on top.
            cloth = new PlaneGeometry(1, 1, N, N);
            var c2 = new Page();
            c2.width = c2.height = 256;
            var g2 = c2.GetContext();
            g2.fillStyle = "#f4ece0";
            g2.FillRect(0, 0, 256, 256);
            g2.fillStyle = "rgba(205,40,35,0.55)";
            for (var k = 0; k < 256; k += 64)
            {
                g2.FillRect(k, 0, 32, 256);
                g2.FillRect(0, k, 256, 32);
            }
            var check = new CanvasTexture(c2);
            check.srgb = true;
            sheet = new Mesh(cloth, Toon(0xffffff, new ToonOpts { side = Side.Double, map = check }));
            sheet.castShadow = true;
            sheet.frustumCulled = false;
            sheet.visible = false;
            gun = Carried.BuildHold("fireNozzle");
            gun.scale.SetScalar(3);
            gun.rotation.order = "YXZ";
            gun.visible = false;
            scene.Add(sheet, gun);
        }

        void Ball(double x, double y, double z, double r, double flat = 1)
        {
            if (balls < FOAM) foam.SetMatrixAt(balls++, mat.Compose(at.Set(x, y, z), q.Identity(), s.Set(r, r * flat, r)));
        }

        void Lick(double x, double y, double z, double big, double i, double tall = 1)
        {
            if (cs != null)
            {
                cs.Lick(x, y, z, big, i, tall);
                return;
            }
            for (var k = 0; k < 5 && licked < EMBER; k++)
            {
                var u = (now * 1.9 + Rnd(i * 5 + k, 1)) % 1;
                var r = big * (0.55 + 0.4 * Rnd(i * 5 + k, 2)) * Math.Pow(1 - u, 0.7);
                at.Set(
                    x + (Rnd(i * 5 + k, 3) - 0.5) * big * 0.5,
                    y + u * big * tall,
                    z + (Rnd(i * 5 + k, 4) - 0.5) * big * 0.5);
                mat.Compose(at, q.SetFromEuler(e.Set(0, k, 0)), s.Set(r, r * (1 + u), r));
                flame.SetMatrixAt(licked, mat);
                var c = Math.Min(Flamess.HOT.Count - 1.001, 0.8 + u * 4);
                flame.SetColorAt(licked++, tint.Copy(Flamess.HOT[(int)Math.Floor(c)]));
            }
        }

        void Hide()
        {
            foam.visible = flame.visible = sheet.visible = gun.visible = false;
            foreach (var g in tyres) g.visible = false;
        }

        /// `eye`: whose own hat is not drawn, a hand's breadth over the lens.
        public void Draw(TypesFrame f, Vector3 eye)
        {
            var w = f.fireWays;
            cs?.Start(f.t);
            if (w == null)
            {
                Hide();
                return;
            }
            foam.visible = flame.visible = true;
            var t = now = f.t;
            balls = 0;
            var heaps = w.foam;
            for (var i = 0; i < heaps.Count; i += 3)
            {
                double x = heaps[i], z = heaps[i + 1], r = heaps[i + 2];
                var y = Terrain.GroundY(x, z);
                var wob = 1 + 0.03 * Math.Sin(t * 2 + i);
                Ball(x, y + r * 0.12, z, r * 0.75 * wob, 0.8);
                for (var k = 0; k < 4; k++)
                {
                    var a = k * 1.57 + Rnd(i, 9) * 6;
                    Ball(
                        x + Math.Cos(a) * r * 0.42,
                        y + r * (0.15 + 0.3 * Rnd(i, k)),
                        z + Math.Sin(a) * r * 0.42,
                        r * (0.34 + 0.2 * Rnd(i, k + 5)) * wob);
                }
            }
            var jets = f.fireCrew?.jets;
            if (w.foamy == true && jets != null)
                for (var n = 0; n < jets.Count; n++)
                {
                    var j = jets[n];
                    if (j.man >= 6) continue;
                    for (var k = 0; k < 26; k++)
                    {
                        var u = (((k + t * 26) / 26) % 1) * j.t;
                        stream.x = j.x; stream.y = j.y; stream.z = j.z;
                        stream.vx = j.vx; stream.vy = j.vy; stream.vz = j.vz;
                        var p = Water.JetAt(stream, u);
                        var r = 0.07 + (u / j.t) * 0.2 * (0.6 + 0.6 * Rnd(k, 1));
                        p.y += Terrain.GroundY(j.x, j.z);
                        Ball(p.x + (Rnd(k, 2) - 0.5) * r, p.y + (Rnd(k, 3) - 0.5) * r, p.z + (Rnd(k, 4) - 0.5) * r, r);
                    }
                }
            foam.count = balls;
            foam.instanceMatrix.needsUpdate = true;

            licked = 0;
            for (var i = 0; i < w.embers.Count; i++)
            {
                var x = w.embers[i];
                Lick(x.x, x.y + Terrain.GroundY(x.x, x.z), x.z, 0.5, x.n % 97);
            }
            for (var i = 0; i < w.hats.Count; i++)
            {
                var h = w.hats[i];
                if (Js.Hypot(h.x - eye.x, h.z - eye.z) > 0.5) Lick(h.x, 1.45 + Terrain.GroundY(h.x, h.z), h.z, 0.85, 100 + i);
            }
            for (var i = 0; i < tyres.Length; i++)
            {
                var g = tyres[i];
                var o = i < w.tyres.Count ? w.tyres[i] : null;
                g.visible = o != null;
                if (o == null) continue;
                var y = Terrain.GroundY(o.x, o.z);
                g.position.Set(o.x, y + (0.385 + Math.Abs(Math.Sin(o.roll * 0.7)) * 0.1 * Math.Min(1, o.speed / 3)), o.z);
                g.rotation.order = "YXZ";
                g.rotation.Set(0, o.yaw, Math.Sin(t * 5) * 0.12 + Math.Max(0, 1 - o.speed) * 1.3);
                var ring = g.children[0];
                ring.rotation.Set(o.roll, ring.rotation.y, ring.rotation.z);
                Lick(o.x, y + 0.5, o.z, 0.75, 40 + i, 1.3);
                Lick(o.x - Math.Sin(o.yaw) * 0.35, y + 0.35, o.z - Math.Cos(o.yaw) * 0.35, 0.6, 50 + i);
            }
            flame.count = licked;
            flame.instanceMatrix.needsUpdate = flame.instanceColor.needsUpdate = true;

            var b = w.sheet;
            sheet.visible = b != null;
            if (b != null) Blanket(f, b, t);
            FrameFireCrewJets roof = null;
            if (jets != null)
                for (var i = 0; i < jets.Count && roof == null; i++)
                    if (jets[i].man == 21) roof = jets[i];
            gun.visible = roof != null;
            if (roof != null)
            {
                gun.position.Set(roof.x, roof.y + Terrain.GroundY(roof.x, roof.z), roof.z);
                gun.rotation.Set(-Math.Atan2(roof.vy, Js.Hypot(roof.vx, roof.vz)), Math.Atan2(roof.vx, roof.vz), 0);
                gun.position.AddScaledVector(ahead.Set(0, 0, 1).ApplyQuaternion(gun.quaternion), -0.7);
            }
        }

        void Blanket(TypesFrame f, WaysFrameSheet b, double t)
        {
            var p = cloth.attributes["position"];
            var under = false;
            if (f.fires != null)
                for (var i = 0; i < f.fires.Count && !under; i++)
                {
                    var x = f.fires[i];
                    under = x.@out == null && Js.Hypot(x.x - b.x, x.z - b.z) < 1.2;
                }
            double sn = Math.Sin(b.yaw), cn = Math.Cos(b.yaw);
            var wide = 2.1 * (0.32 + 0.68 * b.open);
            for (var i = 0; i < p.count; i++)
            {
                var u = ((i % (N + 1)) / (double)N) * 2 - 1;
                var v = ((i / (N + 1)) / (double)N) * 2 - 1;
                var mid = (1 - u * u) * (1 - v * v);
                var held = b.y - 0.5 * mid + Math.Sin(t * 7 + u * 4 + v * 3) * 0.06 * (1 - b.down) + (b.phase == "up" ? mid * 0.9 : 0);
                var lump = under ? 0.55 : 0.12;
                var lain = 0.04 + mid * mid * lump * (1 + 0.35 * Math.Sin(t * 13 + u * 5) * Math.Cos(t * 9 + v * 6)) + 0.03 * Math.Sin(u * 13 + v * 7);
                var y = held + (Math.Max(0.03, lain) - held) * b.down;
                double x = u * wide * (1 - 0.05 * mid), z = v * wide;
                double px = b.x + x * cn + z * sn, pz = b.z - x * sn + z * cn;
                p.SetXYZ(i, px, y + Terrain.GroundY(px, pz), pz);
            }
            p.needsUpdate = true;
            cloth.ComputeVertexNormals();
        }
    }
}
