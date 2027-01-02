// client/src/render/taserWires.ts
using System;
using System.Collections.Generic;
using PaidLeave.Replay;
using PaidLeave.Three;

namespace PaidLeave.Views
{
    using Line = PaidLeave.Three.Line;
    using Vector3 = PaidLeave.Three.Vector3;

    /// One joined wire, for the checks.
    public struct WireLook
    {
        public int oi;
        /// The probes are in a suspect.
        public bool attached;
        /// The gun end is still on the taser.
        public bool held;
        public bool live;
        public V3 a, b;
    }

    /// Taser wires in the world: two thin strands from the front of the taser to the probes, for every
    /// officer on the call. They stay joined for as long as the sim says they are, sag and twitch, and
    /// are left on the ground afterwards.
    public sealed class TaserWires : ITaserWires
    {
        const int N = WirePath.Count;
        readonly WirePath path = new WirePath();
        internal Action<WirePath> Clip;
        const double FLY_TIME = 0.07;
        const double LIE_FOR = 30;
        const int MAX_LYING = 4;
        /// A cartridge holds about this much wire: walk further than this from a stuck probe and it pulls off the gun.
        const double WIRE_LENGTH = 11;

        sealed class Wire
        {
            public int oi;
            public readonly Vector3 a = new Vector3(), b = new Vector3(), dest = new Vector3();
            public double fly;
            public bool hit, air, held, attached, live;
            public double groundA, groundB, seed;
            /// How far it has come down from the wall or door it ends on, 0 to 1.
            public double down;
            /// Seconds left lying on the ground, once joined to nothing.
            public double lie;
            public Line[] strands;
            public Line spark;
        }

        readonly Object3D scene;
        readonly LineBasicMaterial wireMat = new LineBasicMaterial { color = new Color(0xd8d8c0) };
        readonly LineBasicMaterial sparkMat = new LineBasicMaterial { color = new Color(0xa8dcff), toneMapped = false };
        readonly List<Wire> wires = new List<Wire>();
        /// The wires as they were when this picture began.
        readonly List<Wire> step = new List<Wire>();
        readonly Vector3 side = new Vector3(), tmp = new Vector3();
        readonly Random random = new Random();
        double clock, passed;

        public TaserWires(Object3D scene) => this.scene = scene;

        Line MakeLine(int n, Material mat)
        {
            var g = new BufferGeometry();
            g.SetAttribute("position", new BufferAttribute(new float[n * 3], 3));
            var l = new Line(g, mat) { frustumCulled = false };
            scene.Add(l);
            return l;
        }
        void Drop3(Line l)
        {
            scene.Remove(l);
            l.geometry.Dispose();
        }
        void Remove(Wire wr)
        {
            Drop3(wr.strands[0]);
            Drop3(wr.strands[1]);
            Drop3(wr.spark);
            // One that is gone already takes the last one off the list with it, as in the browser.
            var i = wires.IndexOf(wr);
            if (i < 0) i = wires.Count - 1;
            if (i >= 0) wires.RemoveAt(i);
        }
        static bool Joined(Wire wr) => wr.held || wr.attached || wr.fly < 1;

        /// Lets go of everything: the wire is litter from now on.
        void Drop(Wire wr)
        {
            wr.held = wr.attached = wr.live = false;
            wr.fly = 1;
            if (wr.lie <= 0) wr.lie = LIE_FOR;
            var litter = 0;
            Wire oldest = null;
            foreach (var k in wires)
            {
                if (Joined(k)) continue;
                litter++;
                if (oldest == null || k.lie < oldest.lie) oldest = k;
            }
            if (litter > MAX_LYING) Remove(oldest);
        }

        static void Fall(Vector3 p, double ground, double dt) => p.y = Math.Max(ground + 0.008, p.y - dt * 4);

        /// An end that a wall or a shut door cut off hangs from the taser and trails on the floor, once the current is out of it.
        void Hang(Wire wr, int k)
        {
            const double past = 0.4;
            var p = path.points;
            int end = 3 * (N - 1);
            double fx = p[end] - p[0], fz = p[end + 2] - p[2], far = Math.Sqrt(fx * fx + fz * fz);
            if (far > 1e-4) (fx, fz) = (fx / far, fz / far);
            double top = p[1], floor = wr.groundA + 0.008, drop = Math.Max(0, top - floor), reach = Math.Min(0.16, far * 0.6), sgn = k == 0 ? -1 : 1;
            double x0 = p[0], z0 = p[2], t = wr.down * wr.down * (3 - 2 * wr.down);
            for (var i = 1; i < N; i++)
            {
                double l = (drop + past) * i / (N - 1), lies = Math.Max(0, l - drop);
                double ahead = reach * (1 - Math.Exp(-l / 0.14)), aside = sgn * (0.02 * Math.Min(1, l) + lies * 0.7) + Math.Sin(l * 9 + wr.seed + k) * 0.012;
                double x = x0 + fx * ahead + side.x * aside, y = Math.Max(floor, top - l * l / (l + 0.1)), z = z0 + fz * ahead + side.z * aside;
                path.Set(i, p[3 * i] + (x - p[3 * i]) * t, p[3 * i + 1] + (y - p[3 * i + 1]) * t, p[3 * i + 2] + (z - p[3 * i + 2]) * t);
            }
        }

        void Draw(Wire wr)
        {
            side.Set(wr.b.z - wr.a.z, 0, wr.a.x - wr.b.x);
            if (side.LengthSq() < 1e-6) side.Set(1, 0, 0);
            side.Normalize();
            var dist = wr.a.DistanceTo(wr.b);
            var flying = wr.fly < 1;
            // Taut while it flies and while the current runs; otherwise it hangs, more the closer you stand.
            var slack = flying || wr.live ? 0.02 : 0.1 + Math.Max(0, WIRE_LENGTH - dist) * 0.03;
            bool blocked = false;
            var onGround = !wr.held && !wr.attached && !flying;
            for (var k = 0; k < 2; k++)
            {
                var pos = wr.strands[k].geometry.attributes.position;
                var sgn = k == 0 ? -1 : 1;
                for (var i = 0; i < N; i++)
                {
                    var s = (double)i / (N - 1);
                    var mid = Math.Sin(Math.PI * s);
                    tmp.LerpVectors(wr.a, wr.b, s);
                    // The strands leave the two bays side by side; in a body the lower probe lands below the upper.
                    tmp.AddScaledVector(side, sgn * (0.011 + (wr.attached ? 0 : 0.03 * s)));
                    if (wr.attached && k == 1) tmp.y -= 0.13 * s * s;
                    var ground = wr.groundA + (wr.groundB - wr.groundA) * s + 0.008;
                    if (onGround)
                    {
                        tmp.y = Math.Max(ground, tmp.y - mid);
                        tmp.AddScaledVector(side, Math.Sin(s * 9 + wr.seed + k) * 0.06 * mid);
                    }
                    else
                    {
                        tmp.y -= slack * mid * mid * (1 + 0.15 * k);
                        if (wr.live)
                        {
                            tmp.y += Math.Sin(clock * 70 + i * 1.7 + k) * 0.012 * mid;
                            tmp.AddScaledVector(side, Math.Sin(clock * 83 + i * 2.3 + k * 2) * 0.01 * mid);
                        }
                        if (i > 0 && i < N - 1) tmp.y = Math.Max(ground, tmp.y);
                    }
                    path.Set(i, tmp.x, tmp.y, tmp.z);
                }
                Clip?.Invoke(path);
                blocked |= path.blocked;
                if (k == 0) wr.down = path.blocked && wr.held && !wr.live && !flying ? Math.Min(1, wr.down + passed / 0.35) : 0;
                if (path.blocked && wr.down > 0)
                {
                    Hang(wr, k);
                    Clip?.Invoke(path);
                }
                for (int i = 0; i < N; i++)
                    pos.SetXYZ(i, path.points[3 * i], path.points[3 * i + 1], path.points[3 * i + 2]);
                pos.needsUpdate = true;
            }
            // A small blue spark jumps between the two probes while the current runs.
            var on = wr.live && wr.attached && Math.Floor(clock * 38) % 2 == 0;
            // Keep consuming the usual spark jitter even when hidden.
            wr.spark.visible = on && !blocked;
            if (on)
            {
                var pos = wr.spark.geometry.attributes.position;
                for (var i = 0; i < 4; i++)
                {
                    var s = i / 3.0;
                    var j = i == 0 || i == 3 ? 0 : 0.03;
                    var x = wr.b.x + (random.NextDouble() - 0.5) * j;
                    var y = wr.b.y - 0.13 * s + (random.NextDouble() - 0.5) * j;
                    var z = wr.b.z + (random.NextDouble() - 0.5) * j;
                    pos.SetXYZ(i, x, y, z);
                }
                pos.needsUpdate = true;
            }
        }

        /// Officer `oi` fired from `from` at `to`. A hit sticks in the suspect; a miss sticks where it
        /// landed, or falls when it ran out of wire in the air (`air`).
        public void Fired(int oi, V3 from, V3 to, bool hit, bool air, double ground)
        {
            Wire old = null;
            foreach (var w in wires)
                if (w.oi == oi && Joined(w)) { old = w; break; }
            // Another cycle down wires that are already in him: nothing new flies.
            if (old != null && old.attached && hit) return;
            if (old != null) Drop(old);
            var wr = new Wire { oi = oi, hit = hit, air = air, held = true, groundA = ground, groundB = ground, seed = wires.Count * 2.4 + oi };
            wr.a.Set(from.x, from.y, from.z);
            wr.b.Set(from.x, from.y, from.z);
            wr.dest.Set(to.x, to.y, to.z);
            wr.strands = new[] { MakeLine(N, wireMat), MakeLine(N, wireMat) };
            wr.spark = MakeLine(4, sparkMat);
            wires.Add(wr);
        }

        /// Call each frame with where each officer's wires end.
        public void Update(double dt, Func<int, WireEnds> ends)
        {
            clock += dt;
            passed = dt;
            step.Clear();
            step.AddRange(wires);
            foreach (var wr in step)
            {
                if (!Joined(wr))
                {
                    Fall(wr.a, wr.groundA, dt);
                    Fall(wr.b, wr.groundB, dt);
                    wr.lie -= dt;
                    if (wr.lie <= 0) Remove(wr);
                    else Draw(wr);
                    continue;
                }
                var e = ends(wr.oi);
                // The gun end: on the taser while it is in the hand with the spent cartridge on, else falling.
                if (wr.held && e.muzzle is V3 muzzle)
                {
                    wr.a.Set(muzzle.x, muzzle.y, muzzle.z);
                    wr.groundA = e.ground;
                }
                else
                {
                    wr.held = false;
                    Fall(wr.a, wr.groundA, dt);
                }
                // The probe end: flying out, then in the suspect, or where a miss landed.
                if (wr.fly < 1)
                {
                    wr.fly = Math.Min(1, wr.fly + dt / FLY_TIME);
                    if (wr.hit && e.target is V3 t) tmp.Set(t.x, t.y, t.z);
                    else tmp.Copy(wr.dest);
                    wr.b.LerpVectors(wr.a, tmp, wr.fly);
                    if (wr.fly >= 1) wr.attached = wr.hit && e.target != null;
                }
                else if (wr.attached)
                {
                    if (e.target is V3 t) wr.b.Set(t.x, t.y, t.z);
                    else wr.attached = false;
                }
                else if (wr.air || wr.hit) Fall(wr.b, wr.groundB, dt);
                wr.live = wr.attached && e.live;
                if (wr.held && !wr.attached && wr.a.DistanceTo(wr.b) > WIRE_LENGTH) wr.held = false;
                if (!Joined(wr)) Drop(wr);
                Draw(wr);
            }
        }

        /// Officer `oi` has wires that are still in a suspect.
        public bool Attached(int oi)
        {
            foreach (var wr in wires)
                if (wr.oi == oi && wr.attached) return true;
            return false;
        }

        /// The wires still joined to a taser or a suspect.
        public List<WireLook> Look()
        {
            var all = new List<WireLook>();
            foreach (var wr in wires)
                if (Joined(wr))
                    all.Add(new WireLook
                    {
                        oi = wr.oi, attached = wr.attached, held = wr.held, live = wr.live,
                        a = new V3(wr.a.x, wr.a.y, wr.a.z), b = new V3(wr.b.x, wr.b.y, wr.b.z),
                    });
            return all;
        }

        /// Wires lying on the ground, joined to nothing.
        public int Lying
        {
            get
            {
                var n = 0;
                foreach (var wr in wires)
                    if (!Joined(wr)) n++;
                return n;
            }
        }

        public void Clear()
        {
            step.Clear();
            step.AddRange(wires);
            foreach (var wr in step) Remove(wr);
        }
    }
}
