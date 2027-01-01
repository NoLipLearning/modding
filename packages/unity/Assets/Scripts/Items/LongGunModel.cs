using System.Collections.Generic;
using PaidLeave.Three;
using PaidLeave.Town;
using static PaidLeave.Town.WeaponModels;

namespace PaidLeave.Items
{
    /// The long guns in the officer's own hands (`buildLongGuns` in longGunModel.ts): the same ones everybody else carries (`LongGuns`), moved so that
    /// their grip is where the pistol's is, and lit a little from inside like the other tools in view. The left hand goes under the front.
    public sealed class LongGunParts
    {
        /// From the grip of the guns in other people's hands to the one in his.
        static readonly double SHIFT_Y = WeaponModels.GRIP.y + 0.1, SHIFT_Z = WeaponModels.GRIP.z - 0.03;
        /// The middle of what the left hand holds, the pump or the rifle's fore-end, and how thick it is.
        public static readonly (double x, double y, double z) FORE_END = (0, SHIFT_Y - 0.042, SHIFT_Z - 0.27);
        public const double FORE_END_R = 0.033;

        public readonly Group group = new Group();
        public readonly Vector3 muzzle = new Vector3(0, -0.01, -0.52);
        readonly List<(string id, Group g)> models = new List<(string, Group)>();

        public LongGunParts()
        {
            group.position.Set(0, SHIFT_Y, SHIFT_Z);
            foreach (var id in new[] { "beanbag", "shotgun", "rifle" })
            {
                var g = LongGuns.BuildWorldLongGun(id);
                g.Traverse(o =>
                {
                    if (!(o is Mesh m)) return;
                    var hex = m.material.color.GetHex();
                    // Lit from inside, light wood comes out as orange as the beanbag gun, and the two must never be mixed up.
                    if (hex == 0x9a5a2c) hex = 0x4e2f1a;
                    m.material = Style.Toon(hex, new ToonOpts { raw = true, emissive = hex, emissiveIntensity = 0.32 });
                    m.frustumCulled = false;
                });
                models.Add((id, g));
                group.Add(g);
            }
            Look(null);
        }
        /// Which one is out (null: the shotgun).
        public void Look(string id) { foreach (var (k, g) in models) g.visible = k == (id ?? "shotgun"); }
    }
}
