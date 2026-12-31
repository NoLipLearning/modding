// Was packages/unity/bridge/flecks.ts, and `Chips` in render/chips.ts.
using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using PaidLeave.Town;
using F3 = System.Numerics.Vector3;

namespace PaidLeave.People
{
    using Vector3 = PaidLeave.Three.Vector3;
    using Js = PaidLeave.Town.Js;

    /// What a round landed on, in the order of the numbers at the top of Flecks.cs.
    public enum Surface { Wall, Wood, Prop, Plant, Ground, Paint, Metal, Tyre, Glass }

    /// A drop that came down: where, which way that side looks, how large a mark, which way along the floor it flew and how fast.
    public struct Landed { public Vector3 at, n; public double size, way, fast; }

    /// What flies off when something is hit: chips, dust and blood in the air.
    public interface IChips
    {
        /// `fly` false (seeking): everything lies where it would have ended up. `pane`: the six corners of a window that comes down.
        void Throw(Vector3 at, Vector3 n, int many, uint seed, IReadOnlyList<int> colours, bool fly, double speed, double size, Surface what, IReadOnlyList<Vector3> pane = null);
        void Puff(Vector3 at, Vector3 n, int many, uint seed, int colour);
        void Blood(Vector3 at, Vector3 way, int many, double speed, uint seed);
        /// What came down since this was last asked.
        IReadOnlyList<Landed> Landed();
        void Update(double dt);
        void Reset();
        int Count { get; }
    }

    /// The chips of Flecks.cs, which FlecksUnity.cs draws. `Room` is where they fly: what stands fast there is told to it here.
    public sealed class FleckChips : IChips
    {
        const int Side = 9;
        public readonly Flecks flecks;
        readonly Func<IReadOnlyList<Box>> solids;
        readonly F3 red;
        readonly List<Landed> down = new List<Landed>();
        IReadOnlyList<Box> placed;

        public FleckChips(Flecks flecks, Func<IReadOnlyList<Box>> solids)
        {
            (this.flecks, this.solids) = (flecks, solids);
            red = Light((int)Liquid.LIQUID.blood.air);
            flecks.Reset();
        }

        static F3 Light(int hex) { var c = new Color((double)hex); return new F3((float)c.r, (float)c.g, (float)c.b); }
        static F3 F(Vector3 v) => new F3((float)v.x, (float)v.y, (float)v.z);

        /// The ground round a place, `side` heights a side and a metre apart; null where it is flat.
        public static float[] Heights(double x, double z, int side)
        {
            double x0 = Js.Round(x) - (side - 1) / 2.0, z0 = Js.Round(z) - (side - 1) / 2.0;
            var to = new float[4 + side * side];
            (to[0], to[1], to[2], to[3]) = ((float)x0, (float)z0, 1, side);
            var flat = true;
            for (var j = 0; j < side; j++)
                for (var i = 0; i < side; i++)
                    if ((to[4 + j * side + i] = (float)Terrain.GroundY(x0 + i, z0 + j)) != 0) flat = false;
            return flat ? null : to;
        }

        /// Tells `Flecks` what stands fast, if that is another list than before.
        public void Place()
        {
            var now = solids();
            if (now == placed) return;
            placed = now;
            var f = new float[now.Count * 6];
            for (var i = 0; i < now.Count; i++)
            {
                var (c, h) = (now[i].center, now[i].half);
                (f[i * 6], f[i * 6 + 1], f[i * 6 + 2], f[i * 6 + 3], f[i * 6 + 4], f[i * 6 + 5]) = ((float)c.x, (float)c.y, (float)c.z, (float)h.x, (float)h.y, (float)h.z);
            }
            flecks.Place(f);
        }

        public void Throw(Vector3 at, Vector3 n, int many, uint seed, IReadOnlyList<int> colours, bool fly, double speed, double size, Surface what, IReadOnlyList<Vector3> pane = null)
        {
            Place();
            var c = new float[colours.Count * 3];
            for (var i = 0; i < colours.Count; i++) Light(colours[i]).CopyTo(c, i * 3);
            float[] p = null;
            if (pane != null)
            {
                p = new float[pane.Count * 3];
                for (var i = 0; i < pane.Count; i++) F(pane[i]).CopyTo(p, i * 3);
            }
            flecks.Hit(seed, F(at), F(n), many, (float)speed, (float)size, fly, (int)what, c, p, Heights(at.x, at.z, Side));
        }
        public void Puff(Vector3 at, Vector3 n, int many, uint seed, int colour) => flecks.Dust(seed, F(at), F(n), many, Light(colour));
        public void Blood(Vector3 at, Vector3 way, int many, double speed, uint seed)
        {
            Place();
            flecks.Blood(seed, F(at), F(way), many, (float)speed, red, Heights(at.x, at.z, Side));
        }
        public IReadOnlyList<Landed> Landed()
        {
            down.Clear();
            var l = flecks.Landed();
            for (var i = 0; i + 7 < l.Length; i += 8)
            {
                double flew = l[i + 7];
                down.Add(new Landed { at = new Vector3(l[i], l[i + 1], l[i + 2]), n = new Vector3(l[i + 3], l[i + 4], l[i + 5]), size = l[i + 6], way = flew % 10, fast = Math.Floor(flew / 10) });
            }
            return down;
        }
        public void Update(double dt) { if (dt > 0) flecks.Step((float)dt); }
        public void Reset() => flecks.Reset();
        public int Count => flecks.Count;
    }
}
