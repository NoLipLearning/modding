using System;
using System.Collections.Generic;
using PaidLeave.Three;
using PaidLeave.Town;
using static PaidLeave.Town.BodyFits;
using static PaidLeave.Town.ItemModels;
using static PaidLeave.Town.Materials;
using static PaidLeave.Town.PartKits;
using static PaidLeave.Town.Style;
using static PaidLeave.Town.WeaponModels;

using static PaidLeave.Items.Bits;

namespace PaidLeave.Items
{
    /// As `render/apron.ts`.
    public static class Apron
    {
        /// The skirt of an apron: how long it is, and how far under the hips its middle hangs.
        public static readonly (double @long, double y) FLAP = (0.42, -0.16);
        /// How far the cloth keeps from the knee joint and from the bone of the shin: a trouser leg and a bit.
        public const double KNEE_OUT = 0.2;
        public static readonly (double @out, double down) SHIN = (0.18, 0.2);
        public static readonly Vector3 FORWARD = new Vector3(0, 0, 1);
        static readonly Vector3 joint = new Vector3();
        static readonly Vector3 spot = new Vector3();
        static readonly Quaternion turn = new Quaternion();

        /// An apron of one's own: every other person's keeps its shape. `rest` is how it hangs on somebody standing.
        public static BufferGeometry OwnFlap(BufferGeometry panel)
        {
            var g = panel.Clone();
            g.SetAttribute("rest", panel.GetAttribute("position").Clone());
            return g;
        }

        static readonly double[] now = new double[8];
        /// Lays the apron over the legs: down from the waist, over a knee or a shin that is out in front of it, and
        /// straight down from there (they used to come through the cloth). Each half follows its own leg.
        public static void DrapeFlap(Mesh flap, People.Leg[] legs, double near = 0.002)
        {
            double top = FLAP.y + FLAP.@long / 2;
            // For each leg the corners the cloth goes over: how far out, how far down.
            var lay = now;
            for (var l = 0; l < 2; l++)
            {
                var (hip, knee) = (legs[l].hip, legs[l].knee);
                joint.Copy(knee.position).ApplyQuaternion(hip.quaternion).Add(hip.position);
                // A bent knee points between where the thigh faces and where the shin does.
                spot.Copy(FORWARD).ApplyQuaternion(knee.quaternion).Add(FORWARD).ApplyQuaternion(hip.quaternion);
                spot.SetLength(KNEE_OUT).Add(joint);
                double @out = Math.Max(0, spot.z - flap.position.z);
                double down = @out != 0 ? top - spot.y : 0;
                turn.MultiplyQuaternions(hip.quaternion, knee.quaternion);
                spot.Set(0, -SHIN.down, SHIN.@out).ApplyQuaternion(turn).Add(joint);
                double low = spot.z - flap.position.z;
                (lay[l * 4], lay[l * 4 + 1]) = (@out, down);
                (lay[l * 4 + 2], lay[l * 4 + 3]) = low > @out ? (low, top - spot.y) : (@out, down);
            }
            var was = flap.userData.TryGetValue("lay", out var old) ? (double[])old : null;
            var same = true;
            for (var i = 0; i < 8; i++) same &= Math.Abs(lay[i] - (was?[i] ?? 0)) < near;
            if (same) return;
            if (was == null) flap.userData["lay"] = was = new double[8];
            lay.CopyTo(was, 0);
            var g = flap.geometry;
            var p = g.GetAttribute("position"); var rest = g.GetAttribute("rest");
            for (var i = 0; i < p.count; i++)
            {
                double x = rest.GetX(i), y = rest.GetY(i);
                double left = Smooth(x, -0.05, 0.05);
                double dz = 0, down = 0;
                for (var half = 0; half < 2; half++)
                {
                    var (leg, share) = half == 0 ? (0, left) : (4, 1 - left);
                    // This much cloth hangs between the waist and here: it is used up from corner to corner.
                    double cloth = FLAP.@long / 2 - y;
                    double z = 0, d = 0;
                    for (var c = leg; c <= leg + 2; c += 2)
                    {
                        double sz = lay[c] - z, sd = lay[c + 1] - d;
                        double far = Js.Hypot(sz, sd);
                        if (far < 1e-3)
                            continue;
                        double k = Math.Min(1, cloth / far);
                        z += sz * k;
                        d += sd * k;
                        cloth -= far * k;
                    }
                    dz += share * z;
                    down += share * (d + cloth);
                }
                // Laid flat over a lap it was a stiff board: it falls at both sides of the thighs and sinks between them.
                double flat = Math.Min(1, dz / 0.3);
                double side = Math.Max(0, Math.Abs(x) - 0.11);
                double gap = Math.Max(0, 1 - Math.Abs(x) / 0.09);
                double sag = flat * (side * 1.1 + 0.022 * gap * gap * (3 - 2 * gap));
                p.SetXYZ(i, x * (1 - 0.6 * flat * (side / 0.17)), FLAP.@long / 2 - down - sag, rest.GetZ(i) + dz);
            }
            p.needsUpdate = true;
            g.ComputeVertexNormals();
            g.ComputeBoundingSphere();
        }
    }
}
