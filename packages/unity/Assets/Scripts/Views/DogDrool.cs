using System;
using PaidLeave.Three;

namespace PaidLeave.Views
{
    /// The K9 smelling food: his tongue hangs out, and drool runs from both corners of his mouth, stretches and drips. It hangs on his
    /// head joint, and only two materials and three shapes are made, once.
    public sealed class DogDrool : IDisposable
    {
        public readonly Group root = new Group();
        readonly Material pink = new MeshLambertMaterial { color = new Color(0xc9606c) };
        readonly Material wet = new MeshLambertMaterial { color = new Color(0xdfeaf0), transparent = true, opacity = 0.75 };
        readonly BufferGeometry lick = new SphereGeometry(1, 10, 8);
        // Its top is at the origin, so making it longer stretches it down.
        readonly BufferGeometry thread = new CylinderGeometry(0.0022, 0.0034, 1, 5).Translate(0, -0.5, 0);
        readonly BufferGeometry bead = new SphereGeometry(0.0075, 6, 5);
        readonly Mesh tongue;
        /// Corners of the mouth, from the head joint.
        static readonly double[] CornerX = { 0.036, -0.036 };
        const double CornerY = -0.052, CornerZ = 0.195;
        readonly Mesh[] strands = new Mesh[2], drops = new Mesh[2];

        public DogDrool()
        {
            root.visible = false;
            tongue = new Mesh(lick, pink);
            tongue.scale.Set(0.018, 0.038, 0.008);
            tongue.position.Set(0, -0.076, 0.238);
            tongue.rotation.x = -0.25;
            root.Add(tongue);
            for (var n = 0; n < 2; n++)
            {
                strands[n] = new Mesh(thread, wet);
                drops[n] = new Mesh(bead, wet);
                strands[n].position.Set(CornerX[n], CornerY, CornerZ);
                drops[n].position.Set(CornerX[n], CornerY, CornerZ);
                root.Add(strands[n], drops[n]);
            }
        }

        /// The numbers `DogBody` worked out: from `d[i]` on.
        public void Put(double[] d, int i)
        {
            root.visible = d[i] == 1;
            if (!root.visible) return;
            tongue.scale.y = d[i + 1];
            for (var n = 0; n < 2; n++)
            {
                var k = i + 2 + n * 3;
                strands[n].scale.y = d[k];
                drops[n].visible = d[k + 1] == 1;
                drops[n].position.y = CornerY - d[k + 2];
            }
        }

        public void Dispose()
        {
            root.RemoveFromParent();
            pink.Dispose();
            wet.Dispose();
            lick.Dispose();
            thread.Dispose();
            bead.Dispose();
        }
    }
}
