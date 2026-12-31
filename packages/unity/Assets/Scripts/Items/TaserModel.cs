using System;
using PaidLeave.Three;
using PaidLeave.Town;
using static PaidLeave.Town.WeaponModels;

namespace PaidLeave.Items
{
    using Line = PaidLeave.Three.Line;
    using Filter = PaidLeave.Three.Filter;
    /// What the taser in the hand is doing, from the rules.
    public struct TaserState
    {
        /// A live cartridge is on the front, and the spent cartridge's wires are still in somebody.
        public bool armed, linked;
        /// Seconds the current five-second cycle still has to run (0 = not running).
        public double left;
    }

    /// The taser in the officer's own hand (`createTaserRig` in taserModel.ts): bright yellow and black, a cartridge with two probe bays on the
    /// front, electrodes the arc jumps between, and a readout on the back that counts the cycle down. Gun space as the pistol.
    public sealed class TaserRig
    {
        public readonly Group group = new Group();
        public readonly Vector3 muzzle = V(0, 0.02, -0.16);
        /// Where the left hand holds a fresh cartridge, in gun space.
        public readonly Vector3 carry = V(0, 0, 0);

        const int ARC_N = 6;
        readonly float[] arcPos = new float[ARC_N * 3];
        readonly BufferGeometry arcGeo;
        readonly Line arc;
        readonly Mesh spark, screen;
        readonly Group cartridge, doors;
        double fireT, clock;
        string text = "";

        public string Readout => text;
        public bool Arcing => arc.visible;
        public bool Doors => doors.visible;

        static double Smooth(double a, double b, double x) => Bits.Smooth(x, a, b);
        static double Lerp(double a, double b, double t) => a + (b - a) * t;

        /// What the readout on the back says.
        public static string ReadoutText(TaserState s, double reload)
        {
            if (reload > 0) return "LOAD";
            if (s.left > 0) return Js.Fixed(s.left, 1);
            if (s.linked) return "0.0";
            return s.armed ? "RDY" : "---";
        }

        /// The small screen on the back: big digits a player can read at a glance.
        readonly Page page = new Page();
        CanvasTexture tex;
        (string, bool) shown = ("", false);
        Mesh MakeScreen()
        {
            page.width = 64;
            page.height = 32;
            tex = new CanvasTexture(page) { magFilter = Filter.Nearest, srgb = true };
            return new Mesh(new PlaneGeometry(0.034, 0.017), new MeshBasicMaterial { toneMapped = false, map = tex }) { frustumCulled = false };
        }
        void Show(string words, bool hot)
        {
            if (shown == (words, hot)) return;
            shown = (words, hot);
            // A new sheet every time, or the orders of a whole shift would pile up on it.
            page.width = 64;
            var g = page.GetContext();
            g.fillStyle = "#07100b";
            g.FillRect(0, 0, 64, 32);
            g.fillStyle = hot ? "#ffe14a" : "#6dff8a";
            g.font = "bold 26px monospace";
            g.textAlign = "center";
            g.textBaseline = "middle";
            g.FillText(words, 32, 17, 60);
            tex.needsUpdate = true;
        }

        public TaserRig()
        {
            var M = Mats();
            var G = Glows();
            var b = new Bag();
            // Body and a black grip with the same lean as the pistol's, so the hand fits both.
            b.Box(0.042, 0.05, 0.15, M.yellow, 0, 0.02, -0.03, 0, 0, 0, 0.008);
            b.Box(0.044, 0.012, 0.1, M.black, 0, -0.012, -0.045, 0, 0, 0, 0.004);
            b.Box(0.012, 0.01, 0.07, M.black, 0, 0.047, -0.02, 0, 0, 0, 0.003);
            b.Box(0.031, 0.105, 0.046, M.black, 0, WeaponModels.GRIP.y, WeaponModels.GRIP.z, WeaponModels.GRIP.tilt, 0, 0, 0.007);
            for (var i = 0; i < 5; i++)
                foreach (var s in new[] { -1, 1 })
                {
                    var p = GripSpace(s * 0.016, 0.034 - i * 0.015, 0);
                    b.Box(0.003, 0.008, 0.036, M.yellow, p.x, p.y, p.z, WeaponModels.GRIP.tilt, 0, 0, 0.001);
                }
            // Hazard stripes down both sides, and the safety lever on the left.
            for (var i = 0; i < 3; i++)
                foreach (var s in new[] { -1, 1 })
                    b.Box(0.002, 0.044, 0.01, M.black, s * 0.0212, 0.02, -0.07 + i * 0.022, 0.5, 0, 0, 0.001);
            b.Box(0.006, 0.008, 0.024, M.black, -0.023, 0.03, 0.02, 0.3, 0, 0, 0.002);
            b.Box(0.008, 0.008, 0.052, M.black, 0, -0.04, -0.014, 0, 0, 0, 0.002);
            b.Box(0.008, 0.034, 0.008, M.black, 0, -0.024, -0.04, 0, 0, 0, 0.002);
            b.Box(0.007, 0.022, 0.009, M.black, 0, -0.026, -0.003, 0.35, 0, 0, 0.002);
            b.Box(0.012, 0.01, 0.012, M.black, 0, 0.0535, -0.065, 0, 0, 0, 0.002);
            b.Box(0.04, 0.024, 0.006, M.black, 0, 0.027, 0.045, 0, 0, 0, 0.002);
            // The two electrodes the arc jumps between: rails from the body, above and below the cartridge.
            b.Box(0.006, 0.005, 0.054, M.steel, 0, 0.0505, -0.13, 0, 0, 0, 0.002);
            b.Box(0.006, 0.005, 0.054, M.steel, 0, -0.0105, -0.13, 0, 0, 0, 0.002);
            b.Build(group);
            var lights = new Bag();
            lights.Box(0.01, 0.01, 0.004, G.laser, 0, -0.012, -0.0965, 0, 0, 0, 0.002);
            lights.Build(group);
            screen = MakeScreen();
            screen.position.Set(0, 0.027, 0.0484);
            group.Add(screen);
            // The cartridge: it leaves on a reload and a fresh one, doors shut, goes on.
            cartridge = new Group();
            var c = new Bag();
            c.Box(0.046, 0.054, 0.05, M.black, 0, 0.02, -0.126, 0, 0, 0, 0.007);
            c.Box(0.018, 0.004, 0.052, M.yellow, 0, 0.049, -0.126, 0, 0, 0, 0.001);
            c.Box(0.013, 0.017, 0.003, M.dark, -0.011, 0.02, -0.1515, 0, 0, 0, 0.001);
            c.Box(0.013, 0.017, 0.003, M.dark, 0.011, 0.02, -0.1515, 0, 0, 0, 0.001);
            c.Build(cartridge);
            doors = new Group();
            var dr = new Bag();
            dr.Box(0.015, 0.019, 0.004, M.yellow, -0.011, 0.02, -0.153, 0, 0, 0, 0.002);
            dr.Box(0.015, 0.019, 0.004, M.yellow, 0.011, 0.02, -0.153, 0, 0, 0, 0.002);
            dr.Build(doors);
            cartridge.Add(doors);
            group.Add(cartridge);
            // The arc: a jagged blue line between the electrodes, redrawn every frame it is on.
            arcGeo = new BufferGeometry();
            arcGeo.SetAttribute("position", new BufferAttribute(arcPos, 3));
            arc = new Line(arcGeo, new LineBasicMaterial { color = 0xa8dcff, toneMapped = false });
            arc.frustumCulled = false;
            arc.visible = false;
            spark = new Mesh(new SphereGeometry(0.007, 6, 4), new MeshBasicMaterial { color = 0xd8f0ff, toneMapped = false });
            spark.visible = false;
            group.Add(arc, spark);
        }

        /// The trigger sent a cycle: the arc snaps at once.
        public void Fired() => fireT = 0.3;

        /// Call each frame. `reload` is 0 to 1 (0 = not reloading). Returns how hard it buzzes and how much the left hand carries.
        public (double buzz, double carryW) Update(TaserState state, double reload, double dt)
        {
            clock += dt;
            fireT = Math.Max(0, fireT - dt);
            var r = reload;
            text = ReadoutText(state, r);
            Show(text, state.left > 0);
            // The arc ticks about nineteen times a second for as long as the cycle runs.
            var on = (state.left > 0 || fireT > 0) && r <= 0;
            var tick = on && Math.Floor(clock * 38) % 2 == 0;
            arc.visible = spark.visible = tick;
            if (tick)
            {
                for (var i = 0; i < ARC_N; i++)
                {
                    double s = (double)i / (ARC_N - 1);
                    int edge = i == 0 || i == ARC_N - 1 ? 0 : 1;
                    arcPos[i * 3] = (float)((Js.Random() - 0.5) * 0.014 * edge);
                    arcPos[i * 3 + 1] = (float)Lerp(0.048, -0.008, s);
                    arcPos[i * 3 + 2] = (float)(-0.158 - Js.Random() * 0.008 * edge);
                }
                arcGeo.attributes.position.needsUpdate = true;
                spark.position.Set(arcPos[6], arcPos[7], arcPos[8]);
                spark.scale.SetScalar(0.6 + Js.Random() * 0.9);
            }
            // The reload in stages: the spent cartridge pops off the front and falls away, the left hand
            // brings a fresh one up from the belt, and it is pushed home with its doors shut.
            var p = cartridge.position;
            p.Set(0, 0, 0);
            cartridge.rotation.Set(0, 0, 0);
            cartridge.visible = true;
            doors.visible = state.armed;
            double carryW = 0;
            if (r > 0)
            {
                if (r < 0.34)
                {
                    double fall = Math.Max(0, (r - 0.15) / 0.19);
                    p.z = -Smooth(0.05, 0.15, r) * 0.06 - fall * 0.05;
                    p.y = -fall * fall * 0.3;
                    cartridge.rotation.x = -fall * 1.6;
                    doors.visible = false;
                }
                else if (r < 0.44)
                    cartridge.visible = false;
                else
                {
                    double up = Smooth(0.44, 0.64, r);
                    double seat = Smooth(0.66, 0.74, r);
                    p.Set(Lerp(-0.1, 0, up), Lerp(-0.2, 0, up), Lerp(0.06, -0.055, up) * (1 - seat));
                    doors.visible = true;
                }
                carryW = Smooth(0.4, 0.5, r) * (1 - Smooth(0.76, 0.86, r));
            }
            carry.Set(p.x, p.y - 0.008, p.z - 0.126);
            return (tick ? 1 : on ? 0.4 : 0, carryW);
        }
    }
}
