using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using PaidLeave.Town;

namespace PaidLeave.Views
{
    /// The splashes on the ground (render/bloodSplats.ts, without the comic look's ink and shine). Each shape is one instanced
    /// mesh, so the whole floor of splashes costs a handful of draw calls. The oldest splash is reused once `max` are down.
    public sealed class BloodSplats
    {
        static readonly Matrix4 HIDDEN = new Matrix4().MakeScale(0, 0, 0);

        readonly int max, blobs;
        readonly InstancedMesh[] blood;
        /// Which shape each slot is drawn with (-1: empty).
        readonly sbyte[] shapeOf;
        int head, used;
        readonly Matrix4 m = new Matrix4();
        readonly Euler e = new Euler();
        readonly Quaternion q = new Quaternion();
        readonly Vector3 p = new Vector3(), sc = new Vector3();

        /// `blobs`: round splash shapes (one is picked for each) and `streak`.
        public BloodSplats(Object3D scene, int max, IReadOnlyList<BufferGeometry> blobs, BufferGeometry streak, Material blood)
        {
            this.max = max;
            this.blobs = blobs.Count;
            this.blood = new InstancedMesh[blobs.Count + 1];
            for (var k = 0; k <= blobs.Count; k++)
            {
                var mesh = new InstancedMesh(k < blobs.Count ? blobs[k] : streak, blood, max);
                for (var i = 0; i < max; i++) mesh.SetMatrixAt(i, HIDDEN);
                // Only slots in use are drawn: with no blood down, a splash shape costs nothing at all.
                mesh.count = 0;
                mesh.frustumCulled = false;
                mesh.receiveShadow = true;
                scene.Add(mesh);
                this.blood[k] = mesh;
            }
            shapeOf = new sbyte[max];
            Array.Fill(shapeOf, (sbyte)-1);
        }

        void Put(InstancedMesh mesh, int i, Matrix4 mat)
        {
            mesh.SetMatrixAt(i, mat);
            if (mat != HIDDEN) mesh.count = Math.Max(mesh.count, i + 1);
            mesh.instanceMatrix.needsUpdate = true;
        }

        /// A splash `s` metres across. `turn` and `stretch` make a streak pointing the way it flew.
        public void Add(double x, double z, double s, double? turn = null, double stretch = 1)
        {
            var i = head++ % max;
            used = Math.Min(max, used + 1);
            // Its own dice, from where it is and how many came before: the same in the video (GroundEffects.cs).
            var f = V8.Sin(x * 12.9898 + z * 78.233 + head * 31.23) * 43758.5453;
            f -= Math.Floor(f);
            var shape = turn == null ? (int)Math.Floor(f * blobs) : blood.Length - 1;
            int old = shapeOf[i];
            if (old >= 0 && old != shape) Put(blood[old], i, HIDDEN);
            shapeOf[i] = (sbyte)shape;
            e.Set(-Math.PI / 2, 0, turn ?? f * 2 * Math.PI);
            m.Compose(
                p.Set(x, Terrain.GroundY(x, z) + (.008 + f * .003), z),
                Terrain.LayOnHill(q.SetFromEuler(e), x, z),
                sc.Set(s * (turn == null ? 1 + f * .6 : stretch), s, 1));
            Put(blood[shape], i, m);
        }

        public void Reset()
        {
            for (var i = 0; i < max; i++)
            {
                int k = shapeOf[i];
                if (k < 0) continue;
                Put(blood[k], i, HIDDEN);
            }
            foreach (var mesh in blood) mesh.count = 0;
            Array.Fill(shapeOf, (sbyte)-1);
            head = 0;
            used = 0;
        }

        /// Splashes on show.
        public int Count() => used;
        /// Draw calls the splashes cost (tests).
        public IReadOnlyList<InstancedMesh> Meshes() => blood;
    }
}
