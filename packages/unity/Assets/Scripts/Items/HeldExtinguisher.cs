using System;
using System.Collections.Generic;
using PaidLeave.Three;
using PaidLeave.Town;

namespace PaidLeave.Items
{
    /// The fire extinguisher in the officer's own hands (heldExtinguisher.ts): the bottle hanging from the left fist, the horn in the right one, and
    /// the short black hose between them. While it sprays, all of it buzzes.
    public sealed class HeldExtinguisher
    {
        public readonly Group group = new Group();
        readonly Group horn;

        public HeldExtinguisher(Object3D arms)
        {
            group.visible = false;
            var bottle = Carried.BuildHold("extinguisher");
            bottle.position.Set(-0.2, -0.27, -0.56).DivideScalar(Sleeve.ARMS_SCALE);
            bottle.rotation.Set(0.12, 0.5, -0.12);
            horn = new PartKit()
                .Tube(0x14161a, (0.068, 0.022, 0.26), (0, 0, -0.07), (-Math.PI / 2, 0, 0), 12)
                .Tube(0x14161a, (0.022, 0.022, 0.22), (0, 0, 0.16), (-Math.PI / 2, 0, 0), 10)
                .Build("held:horn");
            // Where the powder leaves it, seen from the camera (m).
            horn.position.Set(0.15, -0.17, -0.76).DivideScalar(Sleeve.ARMS_SCALE);
            horn.position.z += 0.2;
            var line = new CatmullRomCurve3(new List<Vector3>
            {
                horn.position.Clone().Add(new Vector3(0, 0, 0.26)),
                horn.position.Clone().Add(new Vector3(-0.05, -0.16, 0.3)),
                bottle.position.Clone().Add(new Vector3(0.18, -0.12, 0.08)),
                bottle.position.Clone().Add(new Vector3(0.03, 0.05, 0.02)),
            });
            var hose = new Mesh(new TubeGeometry(line, 18, 0.014, 8), new MeshStandardMaterial { color = 0x14161a, roughness = 0.7 });
            group.Add(bottle, horn, hose);
            group.Traverse(o => o.frustumCulled = false);
            arms.Add(group);
        }

        /// How far it buzzes out of its place. The hands go with it: this much is added to the "extinguisher" gesture held at 0.6 of the way.
        public static (double x, double y) Shake(bool on, double t) => on ? (Math.Sin(t * 47) * 0.003, Math.Sin(t * 61 + 1) * 0.003) : (0, 0);

        public void Set(bool on, double t)
        {
            group.visible = true;
            var (x, y) = Shake(on, t);
            group.position.Set(x, y, 0);
        }
        /// The mouth of the horn in the world.
        public Vector3 Mouth() => horn.LocalToWorld(new Vector3(0, 0, -0.2));
    }
}
