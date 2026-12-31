// Was render/groundLimbs.ts. Where each limb lies; the meshes are the caller's.
using System;
using System.Collections.Generic;
using System.Text;
using PaidLeave.Sculpting;
using PaidLeave.Sim;
using PaidLeave.Three;
using Look = PaidLeave.Sculpting.Look;

namespace PaidLeave.People
{
    /// A limb as the rules list it, with what its owner looked like.
    public sealed class Lying
    {
        public string limb;
        public XZ at;
        public double ry;
        public Look look;
    }

    /// One limb to build and where it goes. The limb's own group is at `position`, turned by `turn` and `scale` large,
    /// with one joint in it: the knee for a leg, the hand for a hand, the elbow for an arm (whose hand hangs `handY` below it).
    /// The torn end (`wide` across) is on that joint, turned by `endX`. The pool is a disc of `pool` radius.
    public sealed class LaidLimb
    {
        public Lying from;
        /// "L" or "R"; "hand", "arm" or "leg".
        public string side, kind;
        public double wide, pool;
        public double scale, handY, endX;
        public readonly Vector3 position = new Vector3(), poolAt = new Vector3();
        public readonly Quaternion turn = new Quaternion(), poolTurn = new Quaternion();
    }

    /// Limbs lying on the ground (plan 08, step L8). The rules say which limb came off and where it
    /// landed (`Driver.lost`, carried in every frame), so both co-op players, a late joiner and the
    /// incident video all show the same forearm in the same gutter. It is the very same limb: the same
    /// shoe, sleeve and skin, sculpted like the one they had.
    public sealed class GroundLimbs
    {
        /// The pool of blood.
        public const int PoolColor = 0x4a0606;
        public const double PoolRoughness = 0.25, PoolOpacity = 0.85;
        public const int PoolSegments = 20;

        /// How wide the torn end is, and how far the pool spreads.
        static readonly Dictionary<string, (double wide, double pool)> TORN = new Dictionary<string, (double, double)>
        {
            ["hand"] = (0.12, 0.19),
            ["arm"] = (0.18, 0.27),
            ["leg"] = (0.235, 0.31),
        };

        string key = "";
        readonly List<LaidLimb> limbs = new List<LaidLimb>();
        public IReadOnlyList<LaidLimb> Limbs => limbs;

        /// Shows exactly these limbs. True when the list changed, and so `Limbs` was worked out afresh. `bounds` answers the box
        /// round a limb's body meshes (not its torn end) as turned and scaled, standing at the origin.
        public bool Apply(IReadOnlyList<Lying> list, Func<LaidLimb, Box3> bounds)
        {
            var s = new StringBuilder();
            foreach (var l in list)
            {
                if (s.Length > 0) s.Append('|');
                s.Append(l.limb).Append('@').Append(Js.Str(l.at.x)).Append(',').Append(Js.Str(l.at.z));
            }
            var k = s.ToString();
            if (k == key) return false;
            key = k;
            limbs.Clear();
            foreach (var l in list)
            {
                var side = l.limb.EndsWith("L", StringComparison.Ordinal) ? "L" : "R";
                var kind = l.limb.Substring(0, Math.Max(0, l.limb.Length - 1));
                var torn = TORN.TryGetValue(kind, out var found) ? found : TORN["arm"];
                var limb = new LaidLimb
                {
                    from = l,
                    side = side,
                    kind = kind,
                    wide = torn.wide,
                    pool = torn.pool,
                    handY = kind == "arm" ? -Rig.ForeArm : 0,
                    endX = Math.PI, // the torn end points away from the limb
                    scale = Rig.Scale,
                };
                // On its side, the toe of the shoe along the ground.
                limb.turn.SetFromEuler(new Euler(0, l.ry, Math.PI / 2, "YXZ"));
                var box = bounds(limb);
                var mid = box.GetCenter(new Vector3());
                limb.position.Set(l.at.x - mid.x, Hills.Y(l.at.x, l.at.z) + 0.006 - box.min.y, l.at.z - mid.z);
                limb.poolTurn.SetFromEuler(new Euler(-Math.PI / 2, 0, 0));
                double px = limb.position.x, pz = limb.position.z;
                Hills.Lay(limb.poolTurn, px, pz);
                limb.poolAt.Set(px, Hills.Y(px, pz) + 0.012, pz);
                limbs.Add(limb);
            }
            return true;
        }
    }
}
