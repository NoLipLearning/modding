using System;
using PaidLeave.Three;

namespace PaidLeave.Town
{
    /// The light a shot throws on everything near it. The flame itself is the effects' own (`Flecks/Billows.cs`).
    public sealed class FlashLights
    {
        readonly PointLight[] lights = { new PointLight(0xffc070, 0, 14, 2), new PointLight(0xffc070, 0, 14, 2) };

        public FlashLights(Object3D scene) { foreach (var l in lights) scene.Add(l); }

        /// Muzzle flash at a world position; `which` 0 = officer, 1 = driver.
        public void Flash(Vector3 pos, int which)
        {
            lights[which].position.Copy(pos);
            lights[which].intensity = 25;
        }

        public void Update(double dt)
        {
            foreach (var l in lights) l.intensity = Math.Max(0, l.intensity - dt * 330);
        }
    }
}
