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

    /// The light of a muzzle flash, on what is within a few metres of the gun. (render/lights.ts reached 14 m, as bright by day.)
    /// It is `soft`: the hands that hold the gun are no brighter than what is 2 m away, or they glow like lamps at night.
    public sealed class FlashLights
    {
        /// Shots that come quicker after each other than this (s) don't each flash again: the light stands still, dimmer, until they stop.
        const double REST = 0.5, STEADY = 0.4, REACH = 6;
        sealed class Glow
        {
            public readonly PointLight light = new PointLight(new Color(0xffc070), 0, REACH, 2) { soft = true };
            public double peak, since = 99, moved = 99;
            public bool steady;
        }
        readonly Glow[] glows = { new Glow(), new Glow() };
        readonly IMuzzleFlame flame;

        public FlashLights(Object3D scene, IMuzzleFlame flame = null)
        {
            scene.Add(glows[0].light, glows[1].light);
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
            var g = glows[soft > 0 ? 1 : 0];
            g.steady = g.since < REST;
            g.since = 0;
            // Two people firing at once: it doesn't hop from one to the other with every round.
            if (!g.steady || g.moved > REST || g.light.position.DistanceTo(at) < 1.5)
            {
                if (g.light.position.DistanceTo(at) >= 1.5) g.moved = 0;
                g.light.position.Set(at.x, at.y, at.z);
            }
            g.peak = Flashing.Shot();
            if (!g.steady) g.light.intensity = g.peak;
        }

        public void Update(double dt)
        {
            flame?.Update(dt);
            foreach (var g in glows)
            {
                g.since += dt;
                g.moved += dt;
                var to = g.steady && g.since < REST ? g.peak * STEADY : 0;
                var by = g.peak * dt * (g.steady ? 4 : 13);
                g.light.intensity = to > g.light.intensity ? Math.Min(to, g.light.intensity + by) : Math.Max(to, g.light.intensity - by);
            }
        }
    }
}
