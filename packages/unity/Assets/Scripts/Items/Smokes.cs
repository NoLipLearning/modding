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
    /// As `render/smokes.ts`.
    public static class Smokes
    {
        /// A lit cigarette, a size up so it reads next to these mitts: filter at the origin, the ember out along +z.
        public static Group Cigarette()
        {
            var g = new Group();
            foreach (var (hex, r, @long, at) in new (int, double, double, double)[] { (0xd9a05a, 0.0105, 0.035, 0), (0xf4f1e8, 0.01, 0.085, 0.06), (0xff6a1a, 0.0108, 0.014, 0.109) })
            {
                var m = new Mesh(new CylinderGeometry(r, r, @long, 7), Toon(hex));
                m.rotation.x = Math.PI / 2;
                m.position.z = at;
                g.Add(m);
            }
            return g;
        }
    }
}
