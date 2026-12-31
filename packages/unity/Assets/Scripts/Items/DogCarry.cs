using System;
using PaidLeave.Three;
using PaidLeave.Town;

namespace PaidLeave.Items
{
    /// The thing the K9 is carrying (`dog.item` in the rules), held crosswise in his teeth (dogCarry.ts).
    public sealed class DogCarry
    {
        readonly Object3D scene;
        string shown;
        Group held;
        public DogCarry(Object3D scene) => this.scene = scene;

        /// `mouth`: where his teeth are in the world, or null while he has no model or is out of sight. `yaw`: which way he faces.
        public void Show(string item, Vector3 mouth, double yaw)
        {
            if (item != shown)
            {
                if (held != null) PartKits.DropModel(held);
                held = null;
                shown = item;
                var model = string.IsNullOrEmpty(item) ? null : Carried.BuildHold(item);
                if (model != null)
                {
                    var box = new Box3().SetFromObject(model);
                    var size = box.GetSize(new Vector3());
                    model.position.Sub(box.GetCenter(new Vector3()));
                    var turned = new Group();
                    turned.Add(model);
                    if (size.z > size.x) turned.rotation.y = Math.PI / 2;
                    held = new Group();
                    held.Add(turned);
                    scene.Add(held);
                }
            }
            if (held == null) return;
            held.visible = mouth != null;
            if (mouth != null) held.position.Copy(mouth);
            held.rotation.y = yaw;
        }
    }
}
