using System.Diagnostics;
using PaidLeave.Three;

namespace PaidLeave.Views
{
    /// Rain drawn by somebody else: something to hang in the scene, seen while it rains (`elsewhere.rain`).
    public interface IRainElsewhere { Object3D Rain(); }

    /// Rain Night's falling streaks: a box of short lines that follows the camera and wraps around it (render/rain.ts). Pure
    /// decoration: it reads no game state.
    public sealed class Rain
    {
        const int DROPS = 900;
        /// The box of rain around the camera (m): half-width, height.
        const double HALF = 9, HEIGHT = 10;
        /// Fall speed (m/s), streak length (m) and a little wind drift (m/s).
        const double FALL = 13, STREAK = 0.45, WIND = 1.6;

        /// What hangs in the scene; shown while it rains.
        public readonly Object3D rain;
        readonly float[] corners, pos;
        readonly Object3D camera;
        readonly BufferAttribute places;
        readonly Vector3 c = new Vector3();
        readonly Stopwatch clock;

        public Rain(Object3D scene, Object3D camera, IRainElsewhere elsewhere = null)
        {
            var other = elsewhere?.Rain();
            if (other != null)
            {
                other.visible = false;
                scene.Add(other);
                rain = other;
                return;
            }
            this.camera = camera;
            corners = new float[DROPS * 3];
            uint r = 0x2f6e2b1;
            double Rnd()
            {
                r = unchecked(r * 1103515245u + 12345u);
                return r / 4294967296.0;
            }
            for (var i = 0; i < DROPS; i++)
            {
                corners[i * 3] = (float)(Rnd() * 2 * HALF);
                corners[i * 3 + 1] = (float)(Rnd() * HEIGHT);
                corners[i * 3 + 2] = (float)(Rnd() * 2 * HALF);
            }
            pos = new float[DROPS * 6];
            var geom = new BufferGeometry();
            places = new BufferAttribute(pos, 3);
            geom.SetAttribute("position", places);
            // Drawn wherever the camera is, so never culled by a stale bounding sphere.
            geom.boundingSphere = new Sphere(new Vector3(), 1e6);
            var mat = new LineBasicMaterial { color = new Color(0x9fb4cc), transparent = true, opacity = 0.35, fog = false };
            var lines = new LineSegments(geom, mat) { frustumCulled = false, visible = false, renderOrder = 2 };
            clock = Stopwatch.StartNew();
            lines.onBeforeRender = Fall;
            rain = lines;
            scene.Add(lines);
        }

        static double Wrap(double v, double n) => (v % n + n) % n;

        void Fall()
        {
            var t = clock.Elapsed.TotalSeconds;
            camera.GetWorldPosition(c);
            var fall = t * FALL;
            var drift = t * WIND;
            for (var i = 0; i < DROPS; i++)
            {
                // Each drop keeps its spot in a box that tiles the world, so walking through the rain looks right.
                var x = c.x - HALF + Wrap(corners[i * 3] - c.x + drift, 2 * HALF);
                var z = c.z - HALF + Wrap(corners[i * 3 + 2] - c.z, 2 * HALF);
                var y = c.y - HEIGHT / 2 + Wrap(corners[i * 3 + 1] - fall, HEIGHT);
                var k = i * 6;
                pos[k] = (float)x;
                pos[k + 1] = (float)y;
                pos[k + 2] = (float)z;
                pos[k + 3] = (float)(x - STREAK * (WIND / FALL));
                pos[k + 4] = (float)(y + STREAK);
                pos[k + 5] = (float)z;
            }
            places.needsUpdate = true;
        }
    }
}
