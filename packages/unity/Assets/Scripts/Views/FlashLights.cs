using System;
using PaidLeave.Three;

namespace PaidLeave.Views
{
    /// The flame out of a gun, drawn by somebody else (`elsewhere.muzzle`). Without it a shot only lights up what is around it.
    public interface IMuzzleFlame
    {
        Object3D Mesh { get; }
        /// Where the barrel ends, which way, which gun (null: a pistol, else "shotgun" or "rifle"), and when.
        void Shot(Vector3 at, double dx, double dy, double dz, string gun, double t);
        void Update(double dt);
    }

    /// The light of a muzzle flash (render/lights.ts).
    public sealed class FlashLights
    {
        readonly PointLight[] lights =
        {
            new PointLight(new Color(0xffc070), 0, 14, 2),
            new PointLight(new Color(0xffc070), 0, 14, 2),
        };
        readonly IMuzzleFlame flame;

        public FlashLights(Object3D scene, IMuzzleFlame flame = null)
        {
            scene.Add(lights[0], lights[1]);
            this.flame = flame;
            if (flame != null) scene.Add(flame.Mesh);
        }

        /// A flash at a world position; `soft` 0: the officer's own, 1: somebody else's. `e`: the round that was fired, for its
        /// flame (a shot, a beanbag, a shot in a fight for the gun), or null.
        public void Flash(Vector3 at, double soft, Sim.SimEvent e)
        {
            if (flame != null && e != null)
            {
                // A beanbag round leaves the shotgun with the shotgun's flame.
                if (e.type == "beanbag")
                {
                    var a = (Sim.Vec3)e.a;
                    flame.Shot(at, e.b.x - a.x, e.b.y - a.y, e.b.z - a.z, "shotgun", e.t);
                }
                else if (e.dir != null) flame.Shot(at, e.dir.x, e.dir is Sim.Vec3 d ? d.y : 0, e.dir.z, e.gun, e.t);
            }
            var light = lights[soft > 0 ? 1 : 0];
            light.position.Set(at.x, at.y, at.z);
            light.intensity = 25;
        }

        public void Update(double dt)
        {
            flame?.Update(dt);
            foreach (var l in lights) l.intensity = Math.Max(0, l.intensity - dt * 330);
        }
    }
}
