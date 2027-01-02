using System;
using System.Collections.Generic;
using PaidLeave.Three;
using PaidLeave.Sim;

namespace PaidLeave.Items
{
    using Mesh = PaidLeave.Three.Mesh;

    /// A blow-up suit that nobody is in any more, and the plain shapes for one a long way off. Like the good ones each is made once and shared.
    public static partial class Inflatable
    {
        /// "limp:cow" and "limp:cow:3" among the things on the ground.
        public const string LIMP = "limp:";
        /// Shapes are made plain while this is on.
        static bool rough;
        /// And without their own eyes: flat on the road they get larger ones.
        static bool blind;

        static Shell Rough(string kind, string part)
        {
            rough = true;
            try { return Sewn(kind, part); }
            finally { rough = false; }
        }

        /// Small things on a suit that nobody sees from there.
        static void Plain(Piece p, bool far)
        {
            p.far = far;
            if (p.glass == null) return;
            // (The frame and the glow in it stay.)
            for (var i = 2; i < p.works.children.Count; i++) p.works.children[i].visible = !far;
            p.works.parent.children[1].visible = !far;
            for (var i = 0; i < 2; i++) p.glass.children[i].visible = !far;
        }

        /// Its shapes are everybody's: not to be thrown away with it.
        public static bool Shares(Object3D g) => g.name.StartsWith("wear:suit:", StringComparison.Ordinal) || g.name.StartsWith(LIMP, StringComparison.Ordinal);

        static (string kind, int state) Read(string item)
        {
            var p = item.Split(':');
            return (p[1], p.Length > 2 && int.TryParse(p[2], out var n) ? n % TINTS.Length : 0);
        }

        static readonly Dictionary<string, BufferGeometry> flats = new Dictionary<string, BufferGeometry>(), wholes = new Dictionary<string, BufferGeometry>();

        /// An empty suit on its back in the road, face up. Its middle is the spot it lies on; its head points away (-z).
        public static Group Limp(string item)
        {
            var (kind, state) = Read(item);
            if (!CUTS.ContainsKey(kind)) return null;
            if (!flats.TryGetValue(kind, out var shape)) flats[kind] = shape = Flat(kind);
            var g = new Group { name = item };
            g.Add(new Mesh(shape, Vinyl(state)) { castShadow = false, receiveShadow = true });
            return g;
        }

        const double MIDDLE = 0.55;
        static BufferGeometry Flat(string kind)
        {
            var c = CUTS[kind];
            var s = new Shell();
            // Lying cloth keeps the width of what it went round, and the head has flopped to one side.
            double Bent(double y) => 0.3 * Math.Pow(Math.Max(0, y - 0.55), 2);
            double Fold(double x, double y) => 0.5 * Math.Sin(x * 17 + y * 6) + 0.3 * Math.Sin(y * 23 - x * 9) + 0.2 * Math.Sin(x * 31 + y * 29);
            double Down(double y) => c.ring || y <= NAPE ? y : NAPE + (y - NAPE) / TALL;
            Vector3 Lay(Vector3 p)
            {
                double front = c.ring ? RING_T : Math.Max(0.05, On(c, Math.Min(Math.Abs(p.x), Wide(c, Down(p.y)) * 0.9), Down(p.y)).z);
                double n = Math.Max(0, Math.Min(1, p.z / front)), fold = Fold(p.x, p.y);
                var up = p.z <= 0 ? 0.005 : 0.012 + 0.05 * Math.Sqrt(n) * (1 + 0.45 * fold) + Math.Max(0, p.z - front) * 0.35;
                return new Vector3(p.x * 1.18 + Bent(p.y) + 0.02 * Math.Sin(p.y * 15), up, MIDDLE - p.y + 0.012 * fold);
            }
            void Take(Shell from, Func<Vector3, Vector3> to)
            {
                var first = s.at.Count;
                foreach (var p in from.at) s.at.Add(to(p));
                s.paint.AddRange(from.paint);
                foreach (var f in from.faces) s.faces.Add(first + f);
            }
            {
                foreach (var side in new[] { -1, 1 })
                {
                    // Sleeves thrown out, trousers crumpled under.
                    s.Ball(c.arm, side * 0.66, 0.012, 0.42, 0.3, 0.032, 0.14, (0, side * -0.55, 0));
                    s.Ball(c.arm, side * 0.92, 0.01, 0.64, 0.17, 0.028, 0.11, (0, side * -0.9, 0));
                    if (c.hand != null)
                    {
                        var hand = new Shell { limb = true };
                        c.hand(hand, side);
                        Take(hand, p => new Vector3(side * 0.9 + p.x * 1.1 + side * (-p.y - 0.2) * 0.5, 0.008 + Math.Max(0, p.z + 0.1) * 0.22, 0.52 - p.y * 0.85));
                    }
                    s.Ball(c.ring ? c.arm : c.main, side * 0.2, 0.012, 1.08, 0.18, 0.034, 0.27, (0, side * 0.22, 0));
                    s.Ball(c.foot, side * 0.3, 0.014, 1.4, 0.15, 0.045, 0.21, (0, side * 0.7, 0));
                }
                rough = blind = true;
                try { Take(TrunkOf(c, 36, 34), Lay); }
                finally { rough = blind = false; }
                // Nobody home: the dark of the inside through the window.
                if (!c.ring) s.Ball(INSIDE, Bent(FACE_UP), 0.012, MIDDLE - FACE_UP, FACE_RX * 1.24, 0.012, FACE_RY * TALL * 1.04);
                // The face it had looks up from the road, or a red one is only a stain: two eyes as large as plates, over the window. (A frog has its own.)
                if (!c.ring && kind != "frog")
                    foreach (var side in new[] { -1, 1 })
                    {
                        double ex = Bent(1.2) + side * 0.2, ez = MIDDLE - 1.2 + side * 0.03;
                        s.Ball(WHITE, ex, 0.085, ez, 0.135, 0.05, 0.15);
                        s.Ball(BLACK, ex + side * 0.03, 0.125, ez + 0.03, 0.06, 0.022, 0.07);
                    }
                // The fan fell out, next to it.
                var fan = c.ring ? 1.12 : 0.8;
                s.Add(new CylinderGeometry(FAN_R, FAN_R, 0.05, 16, 1), 0x202026, new Vector3(fan, 0.026, -0.12));
                s.Add(new CylinderGeometry(FAN_R * 0.8, FAN_R * 0.8, 0.01, 16, 1), 0x4a4b54, new Vector3(fan, 0.052, -0.12));
                foreach (var turn in new[] { 0.3, 0.3 + Math.PI / 2 }) s.Add(new BoxGeometry(FAN_R * 1.6, 0.008, 0.035), 0x202026, new Vector3(fan, 0.06, -0.12), (0, turn, 0));
            }
            // Nothing below the road.
            foreach (var p in s.at) p.y = Math.Max(0.004, p.y);
            s.raw = true;
            return s.At(1);
        }

        /// How high the spine's joint is in somebody standing (m, before `Rig.Scale`).
        const double SPINE = 0.65;
        /// A whole suit with somebody in it, tight and standing, as one plain shape with its feet at 0: for a crowd too far away to have bodies.
        /// Everybody in the same kind shares the shape, everybody in the same state the paint.
        public static Mesh Whole(string kind, int state)
        {
            if (!wholes.TryGetValue(kind, out var shape))
            {
                var c = CUTS[kind];
                var s = new Shell { raw = true };
                rough = true;
                try
                {
                    var trunk = TrunkOf(c, 18, 16);
                    foreach (var p in trunk.at) s.at.Add(new Vector3(p.x, p.y + SPINE, p.z));
                    s.paint.AddRange(trunk.paint);
                    s.faces.AddRange(trunk.faces);
                    s.raw = false;
                    s.tall = 1;
                    void Blob(int hex, double x, double y, double z, double rx, double ry, double rz, double tilt = 0) => s.Ball(hex, x, y, z, rx, ry, rz, (0, 0, tilt));
                    foreach (var side in new[] { -1, 1 })
                    {
                        Blob(c.arm, side * 0.56, 1.2, 0.03, 0.15, 0.36, 0.15, side * 0.85);
                        Blob(c.ring ? c.arm : c.main, side * 0.16, 0.42, 0, 0.17, 0.36, 0.17);
                        Blob(c.foot, side * 0.17, 0.11, 0.07, 0.19, 0.12, 0.32);
                    }
                    Blob(INSIDE, 0, SPINE + (c.ring ? RING_Y : FACE_UP), GlassZ(c) - 0.05, FACE_RX, FACE_RY * (c.ring ? 1 : TALL), 0.04);
                }
                finally { rough = false; }
                s.raw = true;
                wholes[kind] = shape = s.At(1);
            }
            return new Mesh(shape, Vinyl(state % TINTS.Length)) { castShadow = false, receiveShadow = false };
        }
    }
}
