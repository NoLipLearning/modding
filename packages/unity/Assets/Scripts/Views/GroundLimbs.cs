using System;
using System.Collections.Generic;
using PaidLeave.People;
using PaidLeave.Three;
using PaidLeave.Town;

namespace PaidLeave.Views
{
    using Look = PaidLeave.Sculpting.Look;
    using SkeletonRules = PaidLeave.Sim.SkeletonRules;
    using XZ = PaidLeave.Sim.XZ;

    /// The sculptor of bodies, as far as a lone limb needs it (`createSculptBody`).
    public interface ILimbSculpt
    {
        /// Hangs the sculpted meshes of somebody who looks like this on these joints only, and gives back the meshes.
        IReadOnlyList<Mesh> Make(Look look, IReadOnlyList<(Joint joint, Object3D at)> pivots);
    }

    /// Limbs lying on the ground: the very same limb, the same shoe, sleeve and skin, as the one they had.
    public sealed class GroundLimbs
    {
        /// Which limb came off, where it landed, and whose it was.
        public sealed class Lying { public string limb; public XZ at; public double ry; public Look look; }

        public readonly Group group = new Group();
        readonly ILimbSculpt sculpt;
        readonly MeshStandardMaterial poolMat = new MeshStandardMaterial { color = new Color(0x4a0606), roughness = 0.25, transparent = true, opacity = 0.85 };
        readonly List<BufferGeometry> own = new List<BufferGeometry>();
        /// What is shown now.
        readonly List<(string limb, double x, double z)> shown = new List<(string, double, double)>();

        public GroundLimbs(Object3D scene, ILimbSculpt sculpt)
        {
            this.sculpt = sculpt;
            scene.Add(group);
        }

        bool Same(IReadOnlyList<Lying> list)
        {
            if (list.Count != shown.Count) return false;
            for (var i = 0; i < list.Count; i++)
                if (list[i].limb != shown[i].limb || list[i].at.x != shown[i].x || list[i].at.z != shown[i].z) return false;
            return true;
        }

        /// Shows exactly these limbs (rebuilt only when the list changes).
        public void Apply(IReadOnlyList<Lying> list)
        {
            if (Same(list)) return;
            shown.Clear();
            foreach (var l in list) shown.Add((l.limb, l.at.x, l.at.z));
            group.Clear();
            foreach (var g in own) g.Dispose();
            own.Clear();
            foreach (var l in list)
            {
                var right = !l.limb.EndsWith("L", StringComparison.Ordinal);
                var kind = l.limb.Substring(0, l.limb.Length - 1);
                // How wide the torn end is, and how far the pool spreads.
                var (wide, spread) = kind == "hand" ? (0.12, 0.19) : kind == "leg" ? (0.235, 0.31) : (0.18, 0.27);
                var limb = new Group();
                var joint = new Group();
                limb.Add(joint);
                var hand = new Group();
                if (kind == "arm") hand.position.y = -SkeletonRules.RIG.foreArm;
                var pivots = kind == "leg"
                    ? new[] { (right ? Joint.KneeR : Joint.KneeL, (Object3D)joint) }
                    : kind == "hand"
                        ? new[] { (right ? Joint.HandR : Joint.HandL, (Object3D)joint) }
                        : new[] { (right ? Joint.ElbowR : Joint.ElbowL, (Object3D)joint), (right ? Joint.HandR : Joint.HandL, hand) };
                var meshes = sculpt.Make(l.look, pivots);
                if (kind == "arm") joint.Add(hand);
                foreach (var m in meshes) own.Add(m.geometry);
                var end = Stump.StumpMesh(wide);
                end.rotation.x = Math.PI; // the torn end points away from the limb
                joint.Add(end);
                limb.scale.SetScalar(SkeletonRules.BODY_SCALE);
                // On its side, the toe of the shoe along the ground.
                limb.rotation.order = "YXZ";
                limb.rotation.x = 0;
                limb.rotation.y = l.ry;
                limb.rotation.z = Math.PI / 2;
                limb.UpdateMatrixWorld(true);
                var box = new Box3();
                box.MakeEmpty();
                var v = new Vector3();
                foreach (var m in meshes) Expand(box, m, v);
                double midX = (box.min.x + box.max.x) / 2, midZ = (box.min.z + box.max.z) / 2;
                limb.position.Set(l.at.x - midX, Terrain.GroundY(l.at.x, l.at.z) + 0.006 - box.min.y, l.at.z - midZ);
                var disc = new CircleGeometry(spread, 20);
                own.Add(disc);
                var pool = new Mesh(disc, poolMat);
                pool.rotation.x = -Math.PI / 2;
                double px = limb.position.x, pz = limb.position.z;
                Terrain.LayOnHill(pool.quaternion, px, pz);
                pool.position.Set(px, Terrain.GroundY(px, pz) + 0.012, pz);
                group.Add(limb, pool);
            }
        }

        /// `expandByObject` corner by corner, with what hangs from it.
        static void Expand(Box3 box, Object3D o, Vector3 v)
        {
            if (o is Mesh m && m.geometry?.GetAttribute("position") is { } p)
                for (var i = 0; i < p.count; i++) box.ExpandByPoint(v.Set(p.GetX(i), p.GetY(i), p.GetZ(i)).ApplyMatrix4(m.matrixWorld));
            foreach (var c in o.children) Expand(box, c, v);
        }
    }
}
