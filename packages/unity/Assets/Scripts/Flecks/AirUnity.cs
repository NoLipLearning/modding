using System;
using System.Collections.Generic;
using PaidLeave.Town;
using PaidLeave.Views;

namespace PaidLeave
{
    /// Hands the C# views their smoke, water, fire, rain and spray (Air.cs), drawn by FlecksUnity and WaterUnity as they draw it for the
    /// script engine. One for the whole game; `Loose.fire` is set for as long as it lives.
    public sealed class AirUnity : IDisposable
    {
        readonly WaterUnity water;
        readonly bool own;
        public Air Air { get; }

        /// `place`: tells `Flecks` what stands fast here (`FleckChips.Place`). `water`: the one that draws already; null: one is made, and
        /// `Draw` has to be called after the stage in every picture.
        public AirUnity(FlecksUnity flecks, Action place, WaterUnity water = null)
        {
            own = water == null;
            this.water = water ??= new WaterUnity();
            Air = new Air(flecks.Billows.Core, flecks.Core, place, (grid, lift, color) => new Sheet(water.Hang(grid, lift, (float)color.r, (float)color.g, (float)color.b), lift));
            Loose.fire = Air.Fire;
        }

        /// What `Core/Views.cs` may borrow of it. The same one also draws the spray: `new SprayMist(scene, camera, Air)`.
        public void Lend(Core.ViewsLent to) => (to.air, to.haze, to.wrecks, to.flame, to.rain) = (Air, Air.Haze, Air, Air, Air);

        public void Draw() { if (own) water.Draw(); }

        /// In the scene it only says that it is in the picture, and where.
        sealed class Sheet : IWaterSheet
        {
            readonly WaterHost.Pool pool;
            readonly double lift;
            readonly Three.Mesh mesh = new Three.Mesh { name = "water", frustumCulled = false, visible = false };
            public Three.Object3D Mesh => mesh;
            public Sheet(WaterHost.Pool pool, double lift)
            {
                (this.pool, this.lift) = (pool, lift);
                mesh.onBeforeRender = () =>
                {
                    pool.seen = true;
                    Array.Copy(mesh.matrixWorld.elements, pool.at, 16);
                };
            }
            public void Draw()
            {
                mesh.visible = !pool.grid.Dry;
                if (!mesh.visible) return;
                mesh.position.Set(pool.grid.X0, lift, pool.grid.Z0);
                pool.surface.Draw();
                pool.fresh = true;
            }
        }

        public void Dispose()
        {
            if (Loose.fire == (Func<string, List<Seat>, FlameBody>)Air.Fire) Loose.fire = null;
            if (own) water.Dispose();
        }
    }
}
