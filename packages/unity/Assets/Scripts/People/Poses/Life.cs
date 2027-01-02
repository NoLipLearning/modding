// render/life.ts
using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using SimGait = PaidLeave.Sim.Gait;

namespace PaidLeave.People
{
    /// Makes people move like people, on screen only (the rules' pose stays the truth for hits): poses ease in and out, the stride
    /// goes round, they breathe, talk with their head, look at things, and wobble from a hit.
    public sealed class Life
    {
        const int N = PoseKey.Count;
        /// How quickly each number of a pose follows.
        static readonly double[] OMEGA = { 8, 8, 10, 10, 12, 12, 13, 13, 14, 13, 13, 14, 9, 9, 9, 9 };
        /// A body that has locked up snaps to the pose: no easing about.
        const double LOCKED = 38;
        /// A blow lands when it lands: eased like any other move, the fist got there after his head had already gone back.
        const double STRIKE = 60;
        public bool Striking;
        /// A spring alone is always late: aimed a little ahead, along the way the joint is already going, it wins most of that back.
        const double AHEAD = 0.75;
        /// A pose that changes faster than this (radians a second) is a cut or a shock: no aiming ahead.
        const double TOO_FAST = 11;
        /// They brace against losing this much speed at once (m/s), and with all their weight at so much more.
        const double BRACE_FROM = 1.3, BRACE_MORE = 2.6;
        /// How briskly a head turns (per second).
        const double LOOK = 10;
        /// How long a hit's wobble lasts (seconds).
        const double JOLT_FOR = 1.4;

        struct Jolt { public double t, k, dx, dz; }

        /// An arm with nobody in charge of it: a loose weight on a hinge, driven by how the body moves and turns.
        sealed class Flailing
        {
            double ang, vel, wide, wideV, yaw, turn, vf;
            /// How far forward (minus) or back it has swung, and how far out from the body.
            public (double swung, double wide) Step(double dt, in LifeInput f, Gait g, double off, double held)
            {
                if (dt <= 0) return (ang, wide);
                var fwd = g.vx * Math.Sin(f.yaw) + g.vz * Math.Cos(f.yaw);
                var push = Math.Max(-14, Math.Min(14, (fwd - vf) / dt));
                var spin = Math.Max(-9, Math.Min(9, SharedMath.WrapAngle(f.yaw - yaw) / dt));
                vf = fwd;
                yaw = f.yaw;
                turn += (spin - turn) * (1 - Math.Exp(-12 * dt));
                var free = 1 - 0.8 * held;
                var stride = g.moving ? Math.Sin(g.phase + off - 0.6) * (4 + 9 * g.run) : 0;
                var reel = f.reel != null ? Math.Sin(f.t * 8 + off) * 26 * (f.reel[1] ?? 0) : 0;
                var n = Math.Max(1, (int)Math.Ceiling(dt * 120));
                var h = dt / n;
                for (var i = 0; i < n; i++)
                {
                    vel += ((push * 1.7 + stride + reel) * free - 34 * ang - (1.9 + 7 * held) * vel) * h;
                    wideV += ((Math.Abs(turn) * 5 + Math.Abs(reel) * 0.5) * free - 30 * wide - 2.4 * wideV) * h;
                    ang = Math.Max(-1.3, Math.Min(0.9, ang + vel * h));
                    wide += wideV * h;
                    if (wide < -0.03) (wide, wideV) = (-0.03, -wideV * 0.3);
                }
                return (ang, wide);
            }
        }

        /// A hit's wobble at `s` seconds after it: a quick knock, then a few dying swings.
        static double Swing(double s, double w, double lag) => s < lag ? 0 : Math.Exp(-4.2 * (s - lag)) * Math.Sin(w * (s - lag));

        readonly double seed, ph;
        readonly List<Jolt> jolts = new List<Jolt>();
        readonly double[] pos = new double[N], vel = new double[N], goal = new double[N], pace = new double[N];
        readonly List<double> @out = new List<double>(new double[N]), still = new List<double>(new double[N]);
        readonly List<double?> reeling = new List<double?> { 0, 0, null };
        double loud, stress, lastT, lastX, lastZ, speed;
        bool ready;
        /// How much they are on the move, and which way and how fast they went a moment ago.
        double going, slowX, slowZ;
        /// Weight thrown against a stop or a turn back, 0 to 1.
        double braced;
        /// How far round the head is, how fast it goes, and the shoulders coming after it.
        double look, lookV, chest;
        /// How fast the whole body turns (rad/s).
        double round, lastYaw;
        /// How much the head goes ahead of the turn.
        double leads = 1;
        /// How far each arm has gone limp, left and right.
        readonly double[] slack = new double[2];
        readonly Flailing[] flail = { new Flailing(), new Flailing() };
        /// How far the good hand has got hold of the hurt arm.
        double grab, tilt;

        public readonly Gait gait = new Gait();
        /// The good hand has hold of the hurt arm (`holdL`, `holdR` or null; `FoldArms` lays it there).
        public string Clutch { get; private set; }

        public Life(int seed)
        {
            this.seed = seed;
            ph = seed % 997 * 0.37;
            gait.phase = seed % 2 * Math.PI;
        }

        /// Forget the motion so far (the next picture snaps to the pose): after a fall or a jump in time.
        public void Reset() => ready = false;

        /// A hit at time `t` of strength `k` (1 is a pistol round), pushing the body along (world). The same hit given twice counts once.
        public void Hit(double t, double k, double dx, double dz)
        {
            foreach (var j in jolts) if (j.t == t && j.k == k) return;
            var l = Math.Sqrt(dx * dx + dz * dz);
            if (l == 0) l = 1;
            jolts.Add(new Jolt { t = t, k = k, dx = dx / l, dz = dz / l });
            if (jolts.Count > 8) jolts.RemoveAt(0);
        }

        static double At(IReadOnlyList<double> p, int i) => i < p.Count ? p[i] : 0;

        /// The pose to draw now, from the rules' pose. `weighed`: the body's own weight is `IMover`'s work, so no wobble, lean or lurch here.
        /// The list is used again for the next picture.
        public IReadOnlyList<double> Apply(IReadOnlyList<double> posed, in LifeInput f, bool weighed = false)
        {
            Clutch = null;
            var pose = posed;
            if (f.stride != null)
            {
                // The rules' own leg and arm swing comes out again: `Steps` plants the feet in the same step.
                for (var i = 0; i < N; i++) still[i] = At(posed, i);
                SimGait.Swing(still, f.stride, -1);
                pose = still;
            }
            double P(int i) => At(pose, i);
            var o = @out;
            var dt = f.t - lastT;
            gait.t = f.t;
            gait.fresh = false;
            if (!ready || dt < 0 || dt > 0.5)
            {
                for (var i = 0; i < N; i++)
                {
                    pos[i] = P(i);
                    vel[i] = 0;
                    goal[i] = pos[i];
                    pace[i] = 0;
                }
                loud = stress = 0;
                ready = true;
                lastT = f.t;
                lastX = f.x;
                lastZ = f.z;
                speed = slowX = slowZ = going = braced = 0;
                gait.fresh = true;
                gait.moving = false;
                gait.vx = gait.vz = gait.speed = gait.run = 0;
                look = lookV = chest = round = tilt = 0;
                lastYaw = f.yaw;
                return pose;
            }
            lastT = f.t;
            if (dt > 0)
            {
                double vx = (f.x - lastX) / dt, vz = (f.z - lastZ) / dt;
                var cap = Math.Min(1, 7 / Math.Max(7, Hypot(vx, vz)));
                var k = 1 - Math.Exp(-14 * dt);
                gait.vx += (vx * cap - gait.vx) * k;
                gait.vz += (vz * cap - gait.vz) * k;
                speed = Hypot(gait.vx, gait.vz);
            }
            lastX = f.x;
            lastZ = f.z;

            // Critically damped springs, stepped with the exact solution: a plain step went unstable when a picture covered a lot of time.
            var locked = f.tased is { } shock && shock < TasedRules.TASED.cycle;
            for (var i = 0; i < N; i++)
            {
                var w = locked ? LOCKED : Striking && i != PoseKey.HipsY && i != PoseKey.HipsX ? STRIKE : OMEGA[i];
                var now = P(i);
                if (dt > 0)
                {
                    var going = (now - goal[i]) / dt;
                    var move = dt < 0.1 && Math.Abs(going) < TOO_FAST ? going : 0;
                    pace[i] += (move - pace[i]) * (1 - Math.Exp(-45 * dt));
                    goal[i] = now;
                }
                var target = now + AHEAD * 2 * pace[i] / w;
                var x = pos[i] - target;
                var e = Math.Exp(-w * dt);
                var j = vel[i] + w * x;
                pos[i] = target + (x + j * dt) * e;
                vel[i] = (vel[i] - w * j * dt) * e;
                o[i] = pos[i];
            }

            // The stride: a phase that goes round with the ground covered. The legs themselves are `Steps`.
            gait.speed = speed;
            var was = gait.moving;
            gait.moving = speed > (was ? 0.2 : 0.32);
            if (gait.moving)
            {
                if (!was) gait.phase = f.stride != null ? f.stride.phase : SimGait.SetOff(gait.phase);
                else gait.phase += dt * SimGait.StrideRate(speed);
                // In step with the legs that get hit.
                if (f.stride != null) gait.phase += SharedMath.WrapAngle(f.stride.phase - gait.phase) * (was ? 1 - Math.Exp(-9 * dt) : 1);
            }
            gait.run = Math.Min(1, Math.Max(0, (speed - 2) / 1.7));
            gait.limp = f.stride?.limp ?? f.limp;
            gait.loose = f.stride?.loose ?? 0;
            this.going += ((gait.moving ? 1 : 0) - this.going) * (1 - Math.Exp(-8 * dt));

            var upright = !locked && P(0) > 0.8 && Math.Abs(P(1)) < 0.3;
            var kneels = !locked && P(0) > 0.45 && Math.Abs(P(1)) < 0.3;
            if (!locked && P(0) > 0.3 && Math.Abs(P(1)) < 0.6 && this.going > 0.02) Walk(pose, f, dt, weighed);
            // Stopping dead or turning back at a run, they sink into their knees over a planted foot, arms out.
            var against = -(slowX * (gait.vx - slowX) + slowZ * (gait.vz - slowZ)) / Math.Max(0.5, Hypot(slowX, slowZ));
            var brace = upright && !weighed ? Math.Min(1, Math.Max(0, (against - BRACE_FROM) / BRACE_MORE)) : 0;
            braced += (brace - braced) * (1 - Math.Exp(-(brace > braced ? 20 : 7) * dt));
            if (braced > 0.01)
            {
                o[0] -= 0.1 * braced;
                o[4] += 0.1 * braced;
                // Unless they are in cuffs, up, or at work.
                if (!f.armsHeld && Math.Max(Math.Abs(P(6)), Math.Abs(P(9))) < 0.42)
                {
                    o[7] += 0.45 * braced;
                    o[10] -= 0.45 * braced;
                }
            }
            var late = 1 - Math.Exp(-4 * dt);
            slowX += (gait.vx - slowX) * late;
            slowZ += (gait.vz - slowZ) * late;
            if (upright && this.going < 0.98) Breathe(pose, f.t);
            Talk(f, dt, P(0));
            if (f.listeningSince is { } since && speed < 0.35 && P(0) > 0.45 && !f.armsHeld)
            {
                var nods = Attention.ListenNod(f.t - since, f.personality);
                o[4] += nods;
                o[2] += nods * 0.18;
            }
            Watch(f, dt, !locked && P(0) > 0.45, upright);

            if (f.limp != null && upright && !(weighed && gait.moving)) SimGait.LimpPose(o, f.limp, gait.moving ? gait.phase : (double?)null);
            Hurt(pose, f, dt, upright, kneels, weighed);
            var blind = f.reel != null && f.reel.Count > 2 && (f.reel[2] ?? 0) != 0;
            if (f.reel != null && (!weighed || blind))
            {
                reeling[0] = f.reel[0];
                reeling[1] = f.reel[1];
                reeling[2] = blind ? 1 : (double?)null;
                Unsteady.ReelPose(o, seed, f.t, reeling);
            }
            if (locked) TasedRules.TasedShake(o, seed, f.tased.Value);
            if (!weighed) Wobble(f, upright);
            return o;
        }

        static double Hypot(double a, double b) => Math.Sqrt(a * a + b * b);

        void Walk(IReadOnlyList<double> pose, in LifeInput f, double dt, bool weighed)
        {
            var o = @out;
            var run = gait.run;
            var k = going * Math.Min(1, 0.35 + speed / 1.6);
            var s = Math.Sin(gait.phase);
            // Each arm goes with the other side's leg, unless it has something to do.
            var arm = (0.4 + run * 0.4) * k * (f.armsHeld ? 0 : 1);
            for (var i = 0; i < 2; i++)
            {
                int sh = 6 + i * 3, side = 7 + i * 3, el = i == 1 ? 11 : 8;
                var idle = 1 - 0.8 * Math.Min(1, Math.Max(0, (Math.Abs(At(pose, sh)) - 0.3) / 0.5));
                var swings = (i == 1 ? s : -s) * arm * idle;
                o[sh] += swings;
                if (f.armsHeld) continue;
                // Elbows: a relaxed bend walking, a tight pump running (kept if the pose bends them more).
                var bend = -(0.25 + run * 1.05) * k * idle;
                o[el] = Math.Min(o[el], bend + At(pose, el) * 0.3) + Math.Min(0, swings) * 0.35;
                o[side] += (i == 1 ? -0.06 : 0.06) * k * idle;
            }
            // Running, the whole body leaves the ground and comes down again.
            o[0] -= Math.Cos(2 * gait.phase) * 0.035 * run * k + 0.05 * run * k;
            // The shoulders turn against the hips (`Steps` turns those).
            o[3] -= s * (0.19 + run * 0.05) * k;
            o[5] += s * 0.09 * k;
            o[2] += (0.04 + run * (At(pose, 2) > 0.2 ? 0.05 : 0.2)) * k;
            // Leans into speeding up and against slowing down, the more so when they turn right back.
            var lean = (gait.vx - slowX) * Math.Sin(f.yaw) + (gait.vz - slowZ) * Math.Cos(f.yaw);
            o[2] += dt > 0 && !weighed ? Math.Max(-0.26, Math.Min(0.16, lean * 0.16)) : 0;
        }

        /// Breathing and a slow shift of weight from foot to foot.
        void Breathe(IReadOnlyList<double> pose, double t)
        {
            var o = @out;
            var rest = 1 - going;
            var b = Math.Sin(t * 1.7 + ph) * rest;
            // Stands on one leg for a while, then the other; the free knee goes slack.
            var lean = Math.Tanh(3 * Math.Sin(t * 0.31 + ph)) * rest * (Math.Abs(At(pose, 12) - At(pose, 14)) < 0.25 ? 0.13 : 0);
            var (hip, knee) = lean > 0 ? (12, 13) : (14, 15);
            o[hip] -= Math.Abs(lean) / 2;
            o[knee] += Math.Abs(lean);
            o[2] += b * 0.012;
            o[7] += b * 0.015;
            o[10] -= b * 0.015;
            o[3] += Math.Sin(t * 0.37 + ph) * 0.05 * rest;
            o[4] += Math.Sin(t * 0.53 + ph * 2) * 0.03 * rest;
            o[8] += Math.Sin(t * 0.8 + ph) * 0.04 * rest;
            o[11] += Math.Sin(t * 0.9 + ph * 3) * 0.04 * rest;
        }

        /// Quick to rise with the voice, slow to fall, so the head dips on stresses and rests in pauses.
        void Talk(in LifeInput f, double dt, double up)
        {
            var o = @out;
            var v = Math.Min(1, f.voice / 3.0);
            loud += (v - loud) * (1 - Math.Exp(-(v > loud ? 22 : 7) * dt));
            stress += (loud - stress) * (1 - Math.Exp(-2.2 * dt));
            if (loud <= 0.01) return;
            var beat = loud - stress;
            o[4] += beat * 0.17;
            o[2] += beat * 0.05;
            o[5] += stress * 0.09 * Math.Sin(f.t * 1.9 + ph);
            if (up > 0.45 && !f.armsHeld)
            {
                o[8] -= Math.Max(0, beat) * 0.14;
                o[11] -= Math.Max(0, beat) * 0.2;
            }
        }

        /// The head (and a little of the chest) turns to watch.
        void Watch(in LifeInput f, double dt, bool can, bool upright)
        {
            var o = @out;
            double want = 0, nod = 0;
            if (f.lookAt != null && can)
            {
                double dx = f.lookAt.x - f.x, dz = f.lookAt.z - f.z;
                if (dx * dx + dz * dz < 14 * 14)
                {
                    var rel = SharedMath.WrapAngle(Math.Atan2(dx, dz) - f.yaw);
                    var head = f.lookAt.head ?? 1;
                    if (Math.Abs(rel) < 2.2) want = Math.Max(-1.1, Math.Min(1.1, rel)) * head;
                    // Down at somebody on the ground, up at somebody standing over them.
                    if (Math.Abs(rel) < 1.6 && f.lookAt.y is { } y && f.eyes is { } eyes)
                        nod = Math.Max(-0.4, Math.Min(0.5, 0.7 * Math.Atan2(eyes - y, Hypot(dx, dz)))) * head;
                }
            }
            if (dt > 0)
            {
                var spin = Math.Max(-9, Math.Min(9, SharedMath.WrapAngle(f.yaw - lastYaw) / dt));
                round += (spin - round) * (1 - Math.Exp(-12 * dt));
                lastYaw = f.yaw;
                // Sets off gently, gets there, and the shoulders come along behind.
                var e = Math.Exp(-LOOK * dt);
                var x = look - want;
                var j = lookV + LOOK * x;
                look = want + (x + j * dt) * e;
                lookV = (lookV - LOOK * j * dt) * e;
                chest += (look - chest) * (1 - Math.Exp(-6 * dt));
            }
            tilt += (nod - tilt) * (1 - Math.Exp(-5 * dt));
            o[4] += tilt;
            // Nobody swings their eyes round level: the chin dips on the way.
            o[4] += Math.Min(0.12, Math.Abs(lookV) * 0.03);
            o[5] += look * 0.75;
            o[3] += chest * 0.25;
            // Turning round with nothing to look at, the head goes first and the body follows.
            leads += ((f.lookAt == null && upright ? 1 : 0) - leads) * (1 - Math.Exp(-8 * dt));
            o[5] += Math.Max(-0.4, Math.Min(0.4, round * 0.07)) * leads;
        }

        /// Arms that were shot in hang, and a good hand with nothing to do holds the hurt one.
        void Hurt(IReadOnlyList<double> pose, in LifeInput f, double dt, bool upright, bool kneels, bool weighed)
        {
            var o = @out;
            for (var i = 0; i < 2; i++)
            {
                var side = i == 1 ? "R" : "L";
                var hangs = f.hurtArms != null && f.hurtArms.Contains(side) && (upright || kneels) && !f.armsHeld;
                slack[i] += ((hangs ? 1 : 0) - slack[i]) * (1 - Math.Exp(-7 * dt));
                if (slack[i] < 0.01) continue;
                SimGait.HangArm(o, side, slack[i]);
                if (weighed) continue;
                // Dead weight: it is thrown about by whatever the body does.
                var (swung, wide) = flail[i].Step(dt, f, gait, Math.PI * (i == 1 ? 0 : 1), grab);
                var at = i == 1 ? 9 : 6;
                o[at] += swung * slack[i];
                o[at + 1] += (i == 1 ? -wide : wide) * slack[i];
                o[at + 2] -= Math.Max(0, -swung) * 0.9 * slack[i];
            }
            var good = f.hurtArms == "L" ? 9 : 6;
            // Swinging along at a walk is nothing to do; pointing, or up over their head, is.
            var idle = At(pose, good) > -1.15;
            var holds = !string.IsNullOrEmpty(f.hurtArms) && f.hurtArms != "LR" && upright && idle && !f.armsHeld;
            Clutch = holds && !f.handsFull && f.reel == null ? good == 9 ? "holdL" : "holdR" : null;
            grab += ((Clutch != null ? 1 : 0) - grab) * (1 - Math.Exp(-6 * dt));
            if (grab <= 0.01) return;
            o[2] += 0.16 * grab;
            o[4] += 0.14 * grab;
            o[5] += (good == 9 ? 0.3 : -0.3) * grab;
        }

        /// Hits: knocked the way the blow went, the head snapping a beat behind the chest.
        void Wobble(in LifeInput f, bool upright)
        {
            var o = @out;
            double sy = Math.Sin(f.yaw), cy = Math.Cos(f.yaw);
            foreach (var j in jolts)
            {
                var s = f.t - j.t;
                if (s < 0 || s > JOLT_FOR) continue;
                var fb = (j.dx * sy + j.dz * cy) * j.k;
                var side = (j.dx * cy - j.dz * sy) * j.k;
                var a = Swing(s, 15, 0);
                var b = Swing(s, 13, 0.05);
                o[2] += fb * a * 0.45;
                o[1] += fb * a * 0.12;
                o[4] += fb * b * 0.7;
                o[3] += side * a * 0.4;
                o[5] += side * b * 0.5;
                // Arms fling out, and the knees give a little.
                var fling = Math.Abs(a) * j.k;
                o[7] += fling * 0.5;
                o[10] -= fling * 0.5;
                o[6] -= fling * 0.3;
                o[9] -= fling * 0.3;
                if (upright) o[0] -= fling * 0.06;
            }
        }
    }
}
