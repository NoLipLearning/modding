using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.SignKit;
using static PaidLeave.Town.Style;

namespace PaidLeave.Town
{
    public static partial class PumpKit
    {
        /// Unlit: under the canopy lamps the toon look turns black rubber white.
        internal static MeshBasicMaterial hoseMat = null;
        /// What makes a green box a fuel pump: an island, a screen, a nozzle on its hose, and a number on
        /// each side, because callers and customers name pumps by number ("pump three"). The box itself is
        /// the level's `block` prop (1 x 1.6 x 0.7), which is also what stops people and bullets.
        /// `text` is the numbers of its two sides: the one facing world +z first.
        public static void FuelPump(Batch b, XZ at, string text, Extras ex)
        {
            var all_ = text.Cut(" ");
            var front = all_.MaybeAt(0) ?? "";
            var back = all_.MaybeAt(1) ?? "";
            var flat = new BatchFrame { x = at.x, y = 0, z = at.z, ry = 0 };
            var steel = Toon(0x9aa0aa);
            var black = Toon(0x1a1b22);
            hoseMat ??= new MeshBasicMaterial { color = 0x14151a };
            b.Box(Toon(0x8d8a84), 1.9, 0.1, 1.1, 0, 0.05, 0, flat);
            b.Box(Toon(0xe8c21a), 1.94, 0.05, 1.14, 0, 0.03, 0, flat);
            // The topper that carries the numbers, on two posts.
            foreach (var x in new List<double> { -0.36, 0.36 })
                b.Box(steel, 0.05, 0.3, 0.05, x, 1.74, 0, flat);
            b.Box(black, 0.96, 0.42, 0.16, 0, 2.08, 0, flat);
            foreach (var (n, ry) in new List<(string, double)> { (front, -Math.PI / 2), (back, Math.PI / 2) })
            {
                // Local +x points out of this side.
                var f = new BatchFrame { x = at.x, y = 0, z = at.z, ry = ry };
                b.Box(Toon(0xe6e8ec), 0.03, 0.62, 0.84, 0.36, 1.18, 0, f);
                b.Box(black, 0.03, 0.2, 0.42, 0.375, 1.34, -0.14, f);
                for (var i = 0; i < 3; i++)
                    b.Box(Toon(new List<double> { 0x2f9a4a, 0x2a62b8, 0xc4202a }[i]), 0.03, 0.09, 0.1, 0.38, 1.02, -0.3 + i * 0.16, f);
                // The nozzle in its cradle, and the hose looping down and back up.
                b.Box(hoseMat, 0.09, 0.26, 0.12, 0.39, 1.06, 0.3, f);
                b.Box(steel, 0.05, 0.05, 0.16, 0.44, 1.2, 0.27, f);
                var hose = new CatmullRomCurve3(new List<Vector3> { new Vector3(0.42, 0.96, 0.3), new Vector3(0.5, 0.5, 0.34), new Vector3(0.47, 0.3, 0.46),
                    new Vector3(0.4, 0.62, 0.52), new Vector3(0.3, 1.5, 0.5) });
                b.Add(hoseMat, new TubeGeometry(hose, 14, 0.022, 6), 0, 0, 0, new AddOptions { frame = f });
                void Label(Texture map, double w, double h, double @out, double y, double across)
                {
                    var m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial { map = map, transparent = true, depthWrite = false });
                    double s = Math.Sin(ry);
                    m.position.Set(at.x + across * s, y, at.z - @out * s);
                    m.rotation.y = ry + Math.PI / 2;
                    ex.add(m);
                }
                Label(SignTexture(n, 0xffe070, 2.2), 0.92, 0.42, 0.085, 2.08, 0);
                Label(SignTexture("$3.89", 0xffb040, 2.1), 0.4, 0.19, 0.392, 1.34, -0.14);
            }
        }
    }
}
