using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using PaidLeave.Town;

namespace PaidLeave.Views
{
    /// Fleet services' drone, the crate of ammo it brings, the sparks while it welds, and the smoke from
    /// the hood of a cruiser that needs it. It is all in the frame (`fleet`, and `wear` on each car), so
    /// co-op players and the incident video see the same thing. No lights here: one joining the scene would
    /// make every material rebuild its shader.
    public sealed class FleetView
    {
        const int MAX_DRONES = 2;
        const int SPARKS = 26;
        const double WHITE = 0xe9ebee;
        const double DARK = 0x1c2028;
        const double ORANGE = 0xf08a1c;
        const double ARM = 0.52;
        /// Drops of a second: how often a worn hood lets out a puff.
        const double PUFF_EVERY = 0.16;

        static Group CrateModel()
        {
            var k = new PartKit();
            k.Box(0x2e3a1a, (0.62, 0.34, 0.42), (0, 0.19, 0));
            foreach (var at in new[] { -0.24, 0.24 }) k.Box(0x1a2010, (0.06, 0.37, 0.45), (at, 0.19, 0));
            k.Box(0x3a4822, (0.66, 0.06, 0.46), (0, 0.39, 0));
            foreach (var at in new[] { -0.34, 0.34 }) k.Box(0x1a2010, (0.04, 0.05, 0.2), (at, 0.26, 0));
            var g = k.Bake("ammoCrate");
            var c = new Page();
            c.width = 256;
            c.height = 128;
            var x = c.GetContext();
            x.fillStyle = "#e8c63a";
            x.FillRect(0, 0, 256, 128);
            x.fillStyle = "#1b1d18";
            x.textAlign = "center";
            x.font = "900 82px \"Barlow Condensed\",Impact,sans-serif";
            x.FillText("AMMO", 128, 78);
            x.font = "700 21px \"Barlow Condensed\",Impact,sans-serif";
            x.FillText("PLEASE RETURN CRATE", 128, 110);
            var map = new CanvasTexture(c);
            map.srgb = true;
            var mat = Style.ToonUnique(new ToonOpts { map = map, raw = true });
            foreach (var side in new[] { 1, -1 })
            {
                var m = new Mesh(new PlaneGeometry(0.41, 0.205), mat);
                m.position.Set(0, 0.2, 0.232 * side);
                if (side < 0) m.rotation.y = Math.PI;
                g.Add(m);
            }
            return g;
        }

        sealed class Drone
        {
            public Object3D root, cargo, arm;
            public readonly List<Object3D> rotors = new List<Object3D>();
            public Material red, blue;
            public bool hasLast;
            public double lastX, lastZ, lastT;
            public double tilt;
        }

        static Drone DroneModel(Group crate)
        {
            var k = new PartKit();
            // A fat little body with a police stripe, four arms, landing legs and one big round eye.
            k.Box(WHITE, (0.46, 0.2, 0.62), (0, 0, 0));
            k.Box(DARK, (0.48, 0.07, 0.64), (0, -0.03, 0));
            k.Box(ORANGE, (0.3, 0.05, 0.4), (0, 0.12, 0));
            k.Tube(DARK, (0.12, 0.12, 0.1), (0, -0.02, 0.34), (Math.PI / 2, 0, 0), 14);
            k.Tube(0x8fd4ff, (0.075, 0.075, 0.03), (0, -0.02, 0.4), (Math.PI / 2, 0, 0), 14);
            for (var sx = -1; sx <= 1; sx += 2)
                for (var sz = -1; sz <= 1; sz += 2)
                {
                    k.Box(DARK, (0.5, 0.06, 0.08), (sx * 0.36, 0.05, sz * 0.36), (0, -sx * sz * (Math.PI / 4), 0));
                    k.Tube(ORANGE, (0.07, 0.085, 0.14), (sx * ARM, 0.1, sz * ARM));
                }
            for (var sx = -1; sx <= 1; sx += 2)
            {
                k.Box(DARK, (0.03, 0.2, 0.03), (sx * 0.2, -0.18, 0.18));
                k.Box(DARK, (0.03, 0.2, 0.03), (sx * 0.2, -0.18, -0.18));
                k.Box(DARK, (0.04, 0.03, 0.56), (sx * 0.2, -0.28, 0));
            }
            var root = k.Bake("fleetDrone");
            var d = new Drone { root = root };
            for (var sx = -1; sx <= 1; sx += 2)
                for (var sz = -1; sz <= 1; sz += 2)
                {
                    var r = new PartKit()
                        .Box(DARK, (0.56, 0.015, 0.07), (0, 0, 0))
                        .Box(DARK, (0.07, 0.015, 0.56), (0, 0, 0))
                        .Bake("rotor");
                    r.position.Set(sx * ARM, 0.19, sz * ARM);
                    root.Add(r);
                    d.rotors.Add(r);
                }
            Material Lamp(double x, double hex)
            {
                var mat = Style.ToonUnique(new ToonOpts { color = hex, emissive = hex, emissiveIntensity = 1 });
                var m = new Mesh(new BoxGeometry(0.13, 0.07, 0.1), mat);
                m.position.Set(x, 0.18, 0);
                root.Add(m);
                return mat;
            }
            d.red = Lamp(-0.08, 0xff2014);
            d.blue = Lamp(0.08, 0x2a50ff);
            var cargo = crate.Clone();
            cargo.position.y = -0.72;
            root.Add(cargo);
            // The welder: an arm down to the hood with a hot tip.
            var arm = new PartKit()
                .Box(ORANGE, (0.07, 0.42, 0.07), (0, -0.3, 0.12), (0.35, 0, 0))
                .Box(DARK, (0.05, 0.36, 0.05), (0, -0.64, 0.12), (-0.3, 0, 0))
                .Bake("welder");
            root.Add(arm);
            root.visible = false;
            d.cargo = cargo;
            d.arm = arm;
            return d;
        }

        readonly Group crate;
        readonly Drone[] drones = new Drone[MAX_DRONES];
        readonly IPuffs smoke;
        readonly InstancedMesh sparks;
        double last = -1;
        double puffAt;
        readonly Matrix4 m4 = new Matrix4();
        readonly Quaternion q = new Quaternion();
        readonly Vector3 p = new Vector3(), dir = new Vector3(), s = new Vector3(), FWD = new Vector3(0, 0, 1);
        /// The car a puff comes from, as `CarPoint` takes it.
        readonly Vehicle asCar = new Vehicle();
        readonly XZ local = new XZ();

        /// `puffs`: makes the smoke in place of `SmokePuffs`; null for those.
        public FleetView(Object3D scene, Func<int, IPuffs> puffs = null)
        {
            crate = CrateModel();
            for (var i = 0; i < MAX_DRONES; i++) drones[i] = DroneModel(crate);
            crate.visible = false;
            smoke = puffs?.Invoke(90) ?? new SmokePuffs(90);
            var sparkMat = Style.ToonUnique(new ToonOpts { color = 0xffd27a, emissive = 0xffb43a, emissiveIntensity = 3 });
            sparks = new InstancedMesh(new BoxGeometry(0.03, 0.03, 0.09), sparkMat, SPARKS);
            sparks.frustumCulled = false;
            sparks.visible = false;
            scene.Add(crate, smoke.Mesh, sparks);
            foreach (var d in drones) scene.Add(d.root);
        }

        /// A steady number for spark `i` on its `n`th go, so a replay looks the same.
        static double R01(double i, double n)
        {
            var v = Math.Sin(i * 127.1 + n * 311.7) * 43758.5453;
            return v - Math.Floor(v);
        }

        void Weld(double x, double y, double z, double t)
        {
            for (var i = 0; i < SPARKS; i++)
            {
                var life = 0.35 + (i % 5) * 0.06;
                var n = Math.Floor(t / life + i * 0.37);
                var age = (t / life + i * 0.37) % 1 * life;
                var a = R01(i, n) * Math.PI * 2;
                var out_ = 0.7 + R01(i + 40, n) * 1.9;
                var up = 1.4 + R01(i + 80, n) * 1.8;
                dir.Set(Math.Sin(a) * out_, up - 9 * age, Math.Cos(a) * out_);
                p.Set(x + dir.x * age, y + up * age - 4.5 * age * age, z + dir.z * age);
                q.SetFromUnitVectors(FWD, dir.Normalize());
                // The torch cuts in and out.
                var on = Math.Sin(t * 5.3) > -0.75 ? 1 - age / life : 0;
                m4.Compose(p, q, s.Set(on, on, on * 1.6));
                sparks.SetMatrixAt(i, m4);
            }
            sparks.instanceMatrix.needsUpdate = true;
        }

        /// Draws the frame. `eye`: where it is seen from, so smoke does not swallow the camera.
        public void Apply(TypesFrame f, Vector3 eye = null)
        {
            var dt = f.t - last;
            // Another world, or a replay that jumped.
            if (dt < 0 || dt > 1)
            {
                smoke.Clear();
                puffAt = f.t;
                dt = 0;
                foreach (var d in drones) d.hasLast = false;
            }
            last = f.t;
            var list = f.fleet?.drones;
            sparks.visible = false;
            for (var i = 0; i < drones.Length; i++)
            {
                var d = drones[i];
                var n = list != null && i < list.Count ? list[i] : null;
                d.root.visible = n != null;
                if (n == null)
                {
                    d.hasLast = false;
                    continue;
                }
                // It noses down into its own speed, and never quite holds still.
                var had = d.hasLast;
                double speed = 0;
                if (had && f.t > d.lastT)
                {
                    double mx = n.pos.x - d.lastX, mz = n.pos.z - d.lastZ;
                    speed = Math.Sqrt(mx * mx + mz * mz) / (f.t - d.lastT);
                }
                d.tilt += (Math.Min(0.42, speed * 0.022) - d.tilt) * Math.Min(1, dt * 6);
                d.root.position.Set(n.pos.x, n.pos.y + Math.Sin(f.t * 3.1 + i) * 0.03, n.pos.z);
                d.root.rotation.Set(d.tilt, n.yaw, Math.Sin(f.t * 2.3 + i) * 0.04, "YXZ");
                for (var k = 0; k < d.rotors.Count; k++) d.rotors[k].rotation.y = f.t * (k % 2 != 0 ? 41 : -41) + k;
                if (!had || f.t > d.lastT)
                {
                    d.hasLast = true;
                    (d.lastX, d.lastZ, d.lastT) = (n.pos.x, n.pos.z, f.t);
                }
                d.cargo.visible = n.crate == true;
                d.arm.visible = n.kind == "repair";
                var flash = f.t * 2.4 % 1 < 0.5;
                d.red.emissiveIntensity = flash ? 5 : 0.2;
                d.blue.emissiveIntensity = flash ? 0.2 : 6;
                if (n.fixing != null)
                {
                    sparks.visible = true;
                    // It works its way across the hood.
                    var x = Math.Sin(n.fixing.Value * 1.3) * 0.35;
                    d.root.position.x += Math.Cos(n.yaw) * x;
                    d.root.position.z -= Math.Sin(n.yaw) * x;
                    Weld(d.root.position.x, n.pos.y - 0.72, d.root.position.z, f.t);
                }
            }
            var c = f.fleet?.crate;
            crate.visible = c != null;
            if (c != null)
            {
                // Dropped the last bit: it lands with a squash.
                var k = Math.Min(1, c.age / 0.28);
                crate.position.Set(c.pos.x, c.pos.y, c.pos.z);
                crate.rotation.y = c.yaw;
                crate.scale.Set(1, k < 1 ? 1 - Math.Sin(k * Math.PI) * 0.18 : 1, 1);
            }
            if (f.t - puffAt >= PUFF_EVERY)
            {
                puffAt = f.t;
                for (var i = 0; f.cars != null && i < f.cars.Count; i++)
                {
                    var car = f.cars[i];
                    var w = car.wear ?? 0;
                    if (w < FleetRules.WEAR_SMOKE) continue;
                    var bad = w >= FleetRules.WEAR_BAD;
                    var n = Math.Floor(f.t / PUFF_EVERY) + i;
                    // Being fixed: it dies down, and the drone at work can be seen.
                    var fixing = false;
                    for (var j = 0; list != null && j < list.Count && !fixing; j++)
                    {
                        var d = list[j];
                        double mx = d.pos.x - car.pos.x, mz = d.pos.z - car.pos.z;
                        fixing = d.fixing != null && Math.Sqrt(mx * mx + mz * mz) < 3;
                    }
                    if ((!bad || fixing) && n % (fixing ? 5 : 3) != 0) continue;
                    asCar.pos = car.pos;
                    asCar.yaw = car.yaw;
                    local.x = (R01(i, n) - 0.5) * 0.9;
                    local.z = 1.95;
                    var at = VehicleRules.CarPoint(asCar, local);
                    smoke.Add(at.x, 0.95, at.z,
                        up: 0.9 + R01(i + 9, n) * 0.5,
                        vx: Math.Sin(car.yaw) * car.speed * 0.45,
                        vz: Math.Cos(car.yaw) * car.speed * 0.45,
                        r: bad ? 0.13 : 0.08,
                        grow: bad ? 0.42 : 0.3,
                        life: bad ? 2.4 : 1.8,
                        color: bad ? 0x3a3836 : 0xb4b6b8);
                }
            }
            smoke.Update(dt, eye);
        }

        /// For tests: what is on show.
        public (int drones, int smoke) Count()
        {
            var shown = 0;
            foreach (var d in drones) if (d.root.visible) shown++;
            return (shown, smoke.Count());
        }
    }
}
