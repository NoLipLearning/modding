// client/src/render/sprayMist.ts
using System;
using System.Collections.Generic;
using PaidLeave.Replay;
using PaidLeave.Sim;
using PaidLeave.Three;

namespace PaidLeave.Views
{
    using Vector3 = PaidLeave.Three.Vector3;
    using Mesh = PaidLeave.Three.Mesh;
    using Points = PaidLeave.Three.Points;

    /// One cloud still in the air, for the checks.
    public struct MistLook
    {
        /// Furthest any drop gets from where the burst started, and the widest angle off its line, once it has spread.
        public double reach, width, age;
    }

    /// Spray and powder drawn by somebody else, in place of the dots (`elsewhere.mist`). `color`: 0xrrggbb; `seed`: the same for everybody.
    public interface IMistElsewhere
    {
        void Burst(uint seed, V3 nozzle, V3 eye, V3 dir, double range, double cone, int color, double thick, bool powder);
        void Update(double dt);
        void Clear();
        /// A stream of something wet (Flecks/Squirts.cs); gives the number `Aim` wants.
        int Squirt(uint seed, V3 nozzle, V3 eye, V3 to, bool hit, double flow, double wide, int color, double floor);
        /// Whoever holds it has moved.
        void Aim(int which, V3 nozzle, V3 to, bool hit);
    }

    /// Pepper spray in the air: each burst is a cone of mist that reaches exactly as far and as wide
    /// as the sim's own cone, slides with a little wind and hangs for a second. Walk into one and the
    /// edges of the view sting.
    public sealed class SprayMist : ISprayMist
    {
        const int DROPS = 72;
        const int PEPPER = 0x8f5326;
        /// Seconds for the burst to reach the end of its cone, then how long the cloud hangs before it is gone.
        const double FLY = 0.32;
        public const double MIST_LIFE = 1.9;
        const double FADE_FROM = 0.8;
        /// The first half metre in front of the can is a jet, not a cloud: you cannot sting yourself by standing still.
        const double JET = 0.6;
        /// What comes out of a fire extinguisher: pale, dry, and gone sooner than spray.
        public const int DRY = 0xeef0ee;
        /// A little wind: the cloud slides this way as it hangs (metres a second).
        static readonly Vector3 WIND = new Vector3(0.2, 0.05, 0.1);

        sealed class Cloud
        {
            public double age, range, cone;
            public readonly Vector3 nozzle = new Vector3(), eye = new Vector3(), dir = new Vector3();
            /// Where each drop ends up, relative to the eye.
            public readonly float[] to = new float[DROPS * 3];
            /// The dots; none where somebody else draws the cloud.
            public Points points;
            /// The grill man's powder: thicker, and it doesn't sting.
            public bool powder;
            /// How solid powder is: many puffs on top of each other have to be thin ones.
            public double thick;
        }

        readonly Object3D scene;
        readonly IMistElsewhere other;
        readonly List<Cloud> bursts = new List<Cloud>();
        /// The sting: orange heat crawling in from the edges of the view, drawn straight onto the screen.
        readonly Mesh overlay;
        readonly ArtMaterial overlayPaint;
        double sting;
        readonly Vector3 tmp = new Vector3(), side = new Vector3(), up = new Vector3();

        static CanvasTexture dot;
        /// A soft round dot.
        static CanvasTexture DotTexture()
        {
            if (dot != null) return dot;
            var c = new Page();
            c.width = c.height = 32;
            var g = c.GetContext();
            var grad = g.CreateRadialGradient(16, 16, 0, 16, 16, 16);
            grad.AddColorStop(0, "rgba(255,255,255,1)");
            grad.AddColorStop(0.5, "rgba(255,255,255,0.45)");
            grad.AddColorStop(1, "rgba(255,255,255,0)");
            g.fillStyle = grad;
            g.FillRect(0, 0, 32, 32);
            return dot = new CanvasTexture(c);
        }

        static PointsMaterial MistMaterial() => new PointsMaterial
        {
            color = new Color((double)PEPPER),
            map = DotTexture(),
            size = 0.16,
            transparent = true,
            opacity = 0,
            depthWrite = false,
        };

        public SprayMist(Object3D scene, Object3D camera = null, IMistElsewhere elsewhere = null)
        {
            this.scene = scene;
            other = elsewhere;
            // One unseen drop that is always in the scene, so the mist's shader is built with the rest at load.
            if (other == null)
            {
                var warmGeo = new BufferGeometry();
                warmGeo.SetAttribute("position", new BufferAttribute(new float[3], 3));
                scene.Add(new Points(warmGeo, MistMaterial()) { frustumCulled = false });
            }
            overlayPaint = new ArtMaterial(3) { transparent = true, depthTest = false, depthWrite = false };
            overlay = new Mesh(new PlaneGeometry(1, 1), overlayPaint) { frustumCulled = false, renderOrder = 999, visible = false };
            camera?.Add(overlay);
        }

        /// A number from where and which way it was sprayed: the same on every player's computer, and in the video.
        static uint SeedOf(V3 eye, Vector3 d)
        {
            var h = 17;
            void Mix(double v) => h = unchecked((int)(long)((double)unchecked(h * 31) + Math.Floor(v * 100 + 0.5)));
            Mix(eye.x);
            Mix(eye.y);
            Mix(eye.z);
            Mix(d.x * 9);
            Mix(d.y * 9);
            Mix(d.z * 9);
            return unchecked((uint)h);
        }

        static Points Dots(int? powder)
        {
            var geo = new BufferGeometry();
            geo.SetAttribute("position", new BufferAttribute(new float[DROPS * 3], 3));
            var look = MistMaterial();
            if (powder is int colour) look.color.SetHex(colour);
            return new Points(geo, look) { frustumCulled = false };
        }

        /// Where the cloud's cone starts now (it slides with the wind).
        static Vector3 Apex(Cloud b, Vector3 to) => to.Copy(b.eye).AddScaledVector(WIND, Math.Max(0, b.age - FLY));
        static double Strength(Cloud b) => b.age < FLY ? b.age / FLY : 1 - Math.Max(0, (b.age - FADE_FROM) / (MIST_LIFE - FADE_FROM));

        /// 0..1: how far inside this burst's cloud a point is.
        double Inside(Cloud b, V3 p)
        {
            Apex(b, side);
            tmp.Set(p.x - side.x, p.y - side.y, p.z - side.z);
            var d = tmp.Length();
            if (d < JET || d > b.range) return 0;
            return tmp.Dot(b.dir) / d >= Math.Cos(b.cone) ? Strength(b) : 0;
        }

        void Remove(Cloud b)
        {
            if (b.points == null) return;
            scene.Remove(b.points);
            b.points.geometry.Dispose();
            b.points.material.Dispose();
        }

        sealed class Run { public Stream s; public double left; public int which; }
        readonly List<Run> runs = new List<Run>();
        /// A stream of something wet. Pepper stings where its cloud used to hang: a fine mist of it always stays in the air, too thin to see.
        public void Squirt(Stream s, double range = 0, double cone = 0)
        {
            var way = s.to - s.eye;
            if (other == null) { if (range > 0) Fired(s.nozzle, s.eye, way, range, cone); return; }
            if (range > 0) Fired(s.nozzle, s.eye, way, range, cone, null, 0);
            var d = new Vector3(way.x, way.y, way.z).Normalize();
            var run = new Run { s = s, left = s.flow, which = other.Squirt(SeedOf(s.eye, d), s.nozzle, s.eye, s.to, s.hit, s.flow, s.wide, s.color, s.floor) };
            if (s.held != null) runs.Add(run);
        }
        /// Streams that somebody is still pressing out: they come from where the can is now.
        void Hold(double dt)
        {
            for (var i = runs.Count - 1; i >= 0; i--)
            {
                var r = runs[i];
                if ((r.left -= dt) <= 0) { runs.RemoveAt(i); continue; }
                var now = r.s.held();
                // On somebody it stays on them; into the air it goes along with the hand.
                other.Aim(r.which, now, r.s.onto != null ? r.s.onto(now) : r.s.hit ? r.s.to : r.s.to + (now - r.s.nozzle), r.s.hit);
            }
        }

        void Draw(Cloud b)
        {
            if (b.points == null) return;
            var pos = b.points.geometry.attributes.position;
            var k = Math.Min(1, b.age / FLY);
            var gone = 1 - (1 - k) * (1 - k);
            Apex(b, side);
            for (var i = 0; i < DROPS; i++)
            {
                // Out of the nozzle, opening into the cone the sim sprays (which starts at the eye).
                tmp.Set(b.to[i * 3], b.to[i * 3 + 1], b.to[i * 3 + 2]).Add(side);
                tmp.LerpVectors(b.nozzle, tmp, gone);
                pos.SetXYZ(i, tmp.x, tmp.y, tmp.z);
            }
            pos.needsUpdate = true;
            var m = b.points.material;
            m.opacity = (b.powder ? b.thick : 0.2) * Strength(b);
            m.size = 0.16 + 0.34 * gone;
        }

        /// A burst from `nozzle` (where the can is drawn) that fills the sim's own cone: from `eye` along
        /// `dir`, `range` metres long and `cone` radians either side. `powder`: a handful of something in
        /// this colour instead.
        public void Fired(V3 nozzle, V3 eye, V3 dir, double range, double cone, int? powder = null, double? thick = null)
        {
            var solid = thick ?? 0.42;
            var b = new Cloud { range = range, cone = cone, powder = powder != null, thick = solid };
            var d = b.dir.Set(dir.x, dir.y, dir.z).Normalize();
            side.Set(d.z, 0, -d.x);
            if (side.LengthSq() < 1e-6) side.Set(1, 0, 0);
            side.Normalize();
            up.CrossVectors(side, d);
            // The dice come from the burst, so everybody on the call sees the same cloud.
            var seed = SeedOf(eye, d);
            var dice = new Rng(seed);
            for (var i = 0; i < DROPS; i++)
            {
                // The first ring of drops marks the very edge and end of the cone; the rest fill it.
                var rim = i < 10;
                var r = range * (rim ? 1 : 0.2 + 0.8 * Math.Sqrt(dice.Next()));
                var a = cone * (rim ? 1 : Math.Sqrt(dice.Next())) * 0.999;
                var turn = rim ? i / 10.0 * Math.PI * 2 : dice.Next() * Math.PI * 2;
                tmp.Copy(d)
                    .MultiplyScalar(Math.Cos(a))
                    .AddScaledVector(side, Math.Sin(a) * Math.Cos(turn))
                    .AddScaledVector(up, Math.Sin(a) * Math.Sin(turn))
                    .MultiplyScalar(r * 0.999);
                (b.to[i * 3], b.to[i * 3 + 1], b.to[i * 3 + 2]) = ((float)tmp.x, (float)tmp.y, (float)tmp.z);
            }
            b.points = other != null ? null : Dots(powder);
            if (b.points != null) scene.Add(b.points);
            // (Fewer and softer puffs there: each has to be thicker than a dot.)
            if (solid > 0) other?.Burst(seed, nozzle, eye, new V3(d.x, d.y, d.z), range, cone, powder ?? PEPPER, powder == null ? 0.3 : Math.Min(0.7, solid * 1.6), powder != null);
            b.nozzle.Set(nozzle.x, nozzle.y, nozzle.z);
            b.eye.Set(eye.x, eye.y, eye.z);
            bursts.Add(b);
            Draw(b);
        }

        /// Call each frame with where the camera is.
        public void Update(double dt, V3 camera)
        {
            Hold(dt);
            other?.Update(dt);
            double now = 0;
            for (var i = 0; i < bursts.Count; i++)
            {
                var b = bursts[i];
                // Powder is on you at once and then settles; spray hangs.
                b.age += b.powder && b.age > FLY ? dt * 2 : dt;
                if (b.age >= MIST_LIFE)
                {
                    Remove(b);
                    bursts.RemoveAt(i--);
                    continue;
                }
                Draw(b);
                if (!b.powder) now = Math.Max(now, Inside(b, camera));
            }
            // It comes on at once and eases off over about half a second once you are out.
            sting = now > sting ? now : Math.Max(now, sting - dt * 2);
            overlay.visible = sting > 0.004;
            overlayPaint.sting = sting;
        }

        /// How hard the camera is being stung: 0 outside every cloud, up to 1 deep in a fresh one.
        public double Sting() => sting;

        /// The clouds still hanging in the air.
        public List<MistLook> Look()
        {
            var all = new List<MistLook>();
            foreach (var b in bursts)
            {
                double reach = 0, width = 0;
                for (var i = 0; i < DROPS; i++)
                {
                    tmp.Set(b.to[i * 3], b.to[i * 3 + 1], b.to[i * 3 + 2]);
                    var d = tmp.Length();
                    reach = Math.Max(reach, d);
                    width = Math.Max(width, Math.Acos(Math.Min(1, tmp.Dot(b.dir) / d)));
                }
                all.Add(new MistLook { reach = reach, width = width, age = b.age });
            }
            return all;
        }

        public void Clear()
        {
            foreach (var b in bursts) Remove(b);
            bursts.Clear();
            runs.Clear();
            other?.Clear();
            sting = 0;
            overlay.visible = false;
        }

        /// A puff from a fire extinguisher (`extinguisher` event), out to where it ends.
        public static void PuffFromEvent(ISprayMist mist, V3 nozzle, SimEvent e)
        {
            if (!(e.a is Vec3 a) || e.b == null) return;
            var eye = new V3(a.x, a.y, a.z);
            var dir = new V3(e.b.x, e.b.y, e.b.z) - eye;
            mist.Fired(nozzle, eye, dir, dir.Length(), ExtinguisherRules.EXTINGUISHER.cone, DRY, 0.1);
        }
    }
}
