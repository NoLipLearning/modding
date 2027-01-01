using PaidLeave.People;
using PaidLeave.Three;

namespace PaidLeave.Views
{
    /// The soft dark patches under everybody's feet (`createUnderfoot`). People/Poses/Underfoot.cs says where each lies.
    public sealed class UnderfootView
    {
        readonly Object3D scene;
        readonly InstancedMesh mesh;
        readonly LaidPatch[] patches = new LaidPatch[Underfoot.MOST];
        readonly Color dark = new Color();
        readonly Matrix4 lay = new Matrix4();
        readonly Vector3 eye = new Vector3();

        public UnderfootView(Object3D scene)
        {
            this.scene = scene;
            var flat = new PlaneGeometry();
            flat.ApplyMatrix4(new Matrix4().MakeRotationX(-System.Math.PI / 2));
            mesh = new InstancedMesh(flat, new MeshBasicMaterial
            {
                map = Underfoot.SoftSpot(), transparent = true, depthWrite = false, fog = false, toneMapped = false,
                polygonOffset = true, polygonOffsetFactor = -2, polygonOffsetUnits = -2,
                // What is there already, darkened by the patch.
                shade = true,
            }, Underfoot.MOST) { name = "underfoot", frustumCulled = false, renderOrder = -1, count = 0 };
            mesh.SetColorAt(0, dark);
            scene.Add(mesh);
        }

        /// Just before the picture is drawn, once everybody stands where they are going to be.
        public void Draw(Object3D camera)
        {
            eye.SetFromMatrixPosition(camera.matrixWorld);
            var n = Underfoot.Lay(scene, eye, patches);
            for (var i = 0; i < n; i++)
            {
                var p = patches[i];
                mesh.SetMatrixAt(i, lay.Compose(p.at, p.turn, p.size));
                mesh.SetColorAt(i, dark.SetScalar(p.dark));
            }
            mesh.count = n;
            // Without this whoever draws takes it for standing still, and the patches stay where somebody stood a moment ago.
            mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
        }
    }
}
