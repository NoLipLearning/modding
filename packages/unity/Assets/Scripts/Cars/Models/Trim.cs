using System;
using PaidLeave.Shapes;
using static PaidLeave.Shapes.Kit;
using static PaidLeave.Models.Body;

namespace PaidLeave.Models
{
    /// What makes a townsperson's car more than a box: badges, dash, seats, wheel.
    public static class Trim
    {
        /// Part of the fleet's one sheet of small pictures (badges, dials, vents, wheel spokes; 512 across): from (u, v), `w` by `h`.
        public static void Face(Kit k, Solid s, double x, double y, double z, double angle, double u, double v, double w, double h)
        {
            for (var i = 0; i < s.Count; i++)
            {
                s.Uv[i * 2] = (float)((u + w * s.Uv[i * 2]) / 512);
                s.Uv[i * 2 + 1] = (float)(1 - (v + h * (1 - s.Uv[i * 2 + 1])) / 512);
            }
            k.Put("details", s, Place.Y(angle, x, y, z));
        }
        public static void WheelFace(Kit k, string type, double s, double z)
        {
            var u = type == "sedan" ? 0 : type == "hatch" ? 170 : 340;
            Face(k, Solid.Circle(0.22, 16), s * 0.962, 0.34, z, (s * Math.PI) / 2, u + 3, 4, 162, 162);
        }
        /// The middle of an ordinary car's steering wheel: well under the chin and within reach of the hands.
        static readonly (double x, double y, double z) WHEEL = (0.42, 0.89, 0.46);

        public static void Civilian(Kit k, string type)
        {
            var truck = type == "pickup";
            /// The face of the tail lamps (carShapes.ts).
            var back = truck ? -2.385 : -2.36;
            Face(k, Solid.Plane(0.85, 0.17), 0, 0.676, 2.395, 0, truck ? 256 : 0, 403, 256, 109);
            foreach (var s in Sides)
            {
                k.Box("chrome", 0.33, 0.013, 0.015, s * 0.62, 0.802, 2.36);
                k.Box("dark", 0.015, 0.117, 0.012, s * 0.617, 0.742, 2.362);
                k.Box("dark", 0.3, 0.087, 0.018, s * 0.55, 0.46, 2.405);
                k.Box("chrome", 0.21, 0.016, 0.01, s * 0.55, 0.463, 2.418);
                k.Box("clear", 0.132, 0.044, 0.01, s * 0.504, 0.8, back - 0.002);
                k.Box("dark", 0.012, 0.117, 0.01, s * 0.657, 0.84, back - 0.003);
                k.Box("trim", 0.64, 0.015, 0.021, s * 0.393, 1.001, 1.013, 0, s * 0.095);
                if (truck) k.Box("trim", 0.154, 0.056, 1.84, s * 0.988, 0.338, -0.06);
                if (type == "hatch")
                {
                    k.Box("trim", 0.045, 0.055, 2.1, s * 0.57, CAR_ROOF + 0.027, -0.56);
                    k.Box("trim", 1.32, 0.045, 0.064, 0, CAR_ROOF + 0.07, s * 0.62 - 0.56);
                }
            }
            // The front footwell ends before either wheel arch. Leave the back bench on the rear shelf.
            // Only ever seen from inside, so flat sheets: front wall, sides, pedals, shelf, step, floor.
            void sheet(double w, double h, double x, double y, double z, double rx, double ry = 0) =>
                k.Put("lining", Solid.Plane(w, h), Place.Set(x, y, z, rx, ry, 0));
            sheet(1.72, 0.53, 0, 0.575, 0.84, 0, Math.PI);
            foreach (var s in Sides) sheet(0.96, 0.2, s * 0.868, 0.415, 0.38, 0, (-s * Math.PI) / 2);
            foreach (var p in PEDALS) sheet(0.1, 0.13, 0.42 + p.x, p.y + 0.007, 0.14 + p.z, Math.PI + p.tilt);
            sheet(1.86, 0.82, 0, 0.4275, -0.33, -Math.PI / 2);
            sheet(1.86, 0.11, 0, 0.375, FOOTWELL.back + 0.005, 0);
            sheet(1.77, 0.8, 0, FOOTWELL.top, 0.46, -Math.PI / 2);
            k.Box("lining", 1.47, 0.38, 0.12, 0, 1.15, -1.24, -0.15);
            k.Box("fabric", 1.45, 0.07, 0.51, 0, 0.994, -0.94);
            // Its face stays a hand's width ahead of the wheel, or the fingers sink into it.
            k.Box("lining", 1.54, 0.25, 0.21, 0, 0.937, 0.775);
            k.Box("fabric", 1.48, 0.028, 0.022, 0, 0.954, 0.665);
            k.Box("lining", 0.42, 0.13, 0.12, 0.4, 1.09, 0.76);
            Face(k, Solid.Plane(0.35, 0.12), 0.4, 1.088, 0.698, Math.PI, 0, 170, 256, 132);
            k.Box("lining", 0.31, 0.225, 0.2, 0, 1.01, 0.58);
            Face(k, Solid.Plane(0.274, 0.131), 0, 1.041, 0.479, Math.PI, 256, 170, 256, 132);
            Face(k, Solid.Plane(0.234, 0.071), 0, 0.937, 0.479, Math.PI, 256, 302, 256, 95);
            foreach (var x in new double[] { -0.57, -0.257, 0.683 })
                Face(k, Solid.Plane(0.147, 0.058), x, 1.015, 0.666, Math.PI, 0, 302, 256, 95);
            foreach (var s in Sides)
            {
                var x = s * 0.4;
                k.Box("lining", 0.061, 0.448, 0.067, s * 0.806, 0.75, -0.3);
                k.Box("lining", 0.5, 0.18, 0.51, x, CAR_SEAT - 0.1, 0.09);
                k.Box("fabric", 0.35, 0.03, 0.445, x, CAR_SEAT - 0.012, 0.1);
                k.Box("lining", 0.49, 0.74, 0.132, x, 0.83, -0.18, -0.12);
                k.Box("fabric", 0.329, 0.62, 0.048, x, 0.84, -0.1, -0.12);
                for (var j = 0; j < 4; j++)
                {
                    var y = 0.72 + 0.09 * j;
                    k.Put("lining", Solid.Plane(0.286, 0.005), Place.Y(Math.PI, x, y, -0.072 - (y - 0.84) * 0.121));
                }
                k.Box("lining", 0.264, 0.16, 0.1, x, 1.27, -0.25);
                k.Box("lining", 0.235, 0.11, 0.102, s * 0.45, 1.368, -1.283);
                k.Box("buckle", 0.044, 0.065, 0.06, s * 0.125, CAR_SEAT + 0.03, -0.02);
                k.Box("lining", 0.39, 0.022, 0.155, x, CAR_ROOF - 0.08, 0.58);
            }
            k.Box("lining", 0.228, 0.44, 0.807, 0, 0.644, 0.057);
            k.Box("fabric", 0.203, 0.058, 0.249, 0, 0.89, -0.196);
            k.Box("chrome", 0.14, 0.015, 0.2, 0, 0.87, 0.244);
            k.Box("lining", 0.033, 0.146, 0.033, 0, 0.94, 0.244);
            k.Box("lining", 0.066, 0.05, 0.08, 0, 1.024, 0.244);
            k.Cyl("lining", 0.046, 0.009, 10, 0, 0.868, 0.051, 0, 0, 0);
            k.Put("lining", Solid.Torus(0.17, 0.018, 5, 16), Place.X(0.42, WHEEL.x, WHEEL.y, WHEEL.z));
            k.Box("lining", 0.32, 0.03, 0.028, WHEEL.x, WHEEL.y, WHEEL.z);
            k.Box("lining", 0.128, 0.086, 0.088, WHEEL.x, WHEEL.y, WHEEL.z, 0.39);
            k.Box("chrome", 0.035, 0.035, 0.014, WHEEL.x, WHEEL.y + 0.017, WHEEL.z - 0.045, 0.39, 0, 0.785);
            k.Box("lining", 0.064, 0.064, 0.24, WHEEL.x, WHEEL.y - 0.047, WHEEL.z + 0.11, 0.39);
            k.Box("lining", 0.244, 0.074, 0.035, 0, CAR_ROOF - 0.19, 0.69);
            k.Box("chrome", 0.21, 0.052, 0.007, 0, CAR_ROOF - 0.19, 0.67);
        }
    }
}
