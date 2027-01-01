using System.Collections.Generic;
using PaidLeave.Three;
using PaidLeave.Town;

namespace PaidLeave.Items
{
    /// One out-of-sight sample of every kind of paint that turns up in the middle of a call (warmKit.ts), so that it is ready before it is first seen.
    /// Getting one ready at the moment of the first shot froze the picture ("lag spikes when shooting").
    public static class WarmKit
    {
        /// `extra`: whole things to have ready too. The browser's kit makes a wounded person, the ambulance and its stretcher itself; here they are not
        /// built from these parts, so whoever makes them hands them over.
        public static Group Create(params Object3D[] extra)
        {
            var kit = new Group { name = "warmKit", visible = false };
            void Sample(Material mat)
            {
                var m = new Mesh(new TorusGeometry(0.01, 0.004, 4, 6), mat);
                m.castShadow = m.receiveShadow = true;
                kit.Add(m);
            }
            // Plain paint: a radio, a phone, whatever is held.
            Sample(Style.Toon(0x2d394e));
            var coat = (MeshToonMaterial)Style.Toon(0xffffff).Clone();
            // A copy of a toon paint loses its flat facets in the browser.
            coat.flatShading = false;
            coat.vertexColors = true;
            // Sleeves and coats.
            Sample(Cloths.Hanging(Cloths.BodyLit(coat), "twill"));
            // Cloth seen from both sides: a blanket.
            var sheet = PartKits.Paint(0x5f7f9f);
            sheet.side = Three.Side.Double;
            Sample(sheet);
            kit.Add(extra);
            return kit;
        }
    }
}
