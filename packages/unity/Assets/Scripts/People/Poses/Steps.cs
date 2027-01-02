// render/steps.ts
using System;
using PaidLeave.Sim;
using PaidLeave.Three;

namespace PaidLeave.People
{
    /// Feet that stand on the ground. A foot that is down stays exactly where it landed, whatever the body above it does;
    /// the leg bends to reach it. Then it lifts, swings through and lands where the body is going to be. It works for any
    /// way of moving because it only looks at where the body is and how fast it goes. On screen only, like `Life`.
    ///  - on the move, the stride's phase says which foot is down (the sim's own phase when it has one, so the legs that
    ///    are drawn are where the legs that get hit are);
    ///  - standing, a foot takes one step when the body has drifted or turned too far from it;
    ///  - kneeling, sitting and lying the pose has the legs, and the feet only keep out of the floor.
    public sealed class Steps
    {
        /// Sole to ankle, and knee to ankle (rig units): where the foot bends (`ANKLE_Y` in sculpt/body.ts).
        public const double ANKLE_H = 0.0856;
        public const double SHIN = 0.205;
        static readonly double THIGH = SkeletonRules.RIG.thigh;
        static readonly double REACH = (THIGH + SHIN) * 0.998;
        /// People are drawn this much higher than their pose while they stand: their shoes used to be in the floor.
        const double RAISE = 0.026;
        /// The ball of the foot in front of the ankle, and the back of the heel behind it.
        const double BALL = 0.2;
        const double HEEL = -0.1;
        const double TIP = 0.27;
        /// A standing foot is moved when it is this far (metres) or this much turned from where it belongs.
        const double OFF = 0.07;
        const double TURNED = 0.42;
        /// A foot is never further off to the side of its hip than this (share of the leg): past it, it is dragged along.
        const double SPLITS = 0.95;
        const double TOE_OUT = 0.13;
        /// Going up or down by itself this fast (m/s), not with the slope: a hop, and in the air the feet come along.
        const double HOP = 0.35;
        /// A foot in the air goes no faster than this (m/s) and so much more per m/s of the body: turning back, it leapt.
        const double SWING = 5, SWING_BY_SPEED = 2.2;
        /// How a foot hangs when nothing holds it.
        const double HANG = 0.2;
        /// A foot in the air is never nearer than this under the hip, and gently kept from getting there (rig units).
        const double TUCK = 0.11;

        public sealed class Foot
        {
            /// Where it stands or is over: the spot under the ankle (world), and which way it points.
            public double x, z, yaw;
            /// In the air: how far through (0 to 1), and where it came from.
            public double s = -1, fx, fz, fyaw, pitch0;
            /// How long this one step takes when it isn't part of a stride.
            public double dur = 0.3;
            public double pitch;
            /// 1 while the ground has it, 0 while the pose does.
            public double hold;
            /// Extra bend of the knee while the foot turns over.
            public double kick;
            /// How far ahead of where it belongs the step in progress lands.
            public double far;
            /// How far out to the side it lands (someone who can barely stay up).
            public double wide;
        }

        sealed class Rest { public double y, z, pitch, hold; }
        struct Goal { public double x, y, z, fy; }

        static double Clamp01(double v) => Math.Max(0, Math.Min(1, v));
        static double Smooth(double v)
        {
            var x = Clamp01(v);
            return x * x * (3 - 2 * x);
        }
        static double Mix(double a, double b, double k) => a + (b - a) * k;

        static readonly Vector3 _h = new Vector3(), _a = new Vector3(), _k = new Vector3(), _d = new Vector3(), _pole = new Vector3();
        static readonly Vector3 _side = new Vector3(), _x = new Vector3(), _y = new Vector3(), _z = new Vector3();
        static readonly Matrix4 _m = new Matrix4();
        static readonly Quaternion _q = new Quaternion(), _q2 = new Quaternion(), _was = new Quaternion(), _from = new Quaternion(), _hq = new Quaternion();
        static readonly Euler _e = new Euler();
        static readonly Vector3 X = new Vector3(1, 0, 0);

        /// Where the ankle is over a foot on the ground turned up by `pitch` (heel up when positive).
        static (double up, double forward) AnkleOver(double pitch)
        {
            var p = pitch >= 0 ? BALL : HEEL;
            var c = Math.Cos(pitch);
            var s = Math.Sin(pitch);
            return (ANKLE_H * c + p * s, p + ANKLE_H * s - p * c);
        }

        /// How far out the step that starts now lands (metres): most a little, now and then one a long way.
        static double WideStep(double phase, int i)
        {
            var n = V8.Sin(Math.Floor(phase / Math.PI + 0.5) * 12.9898 + i * 4.1) * 43758.5453;
            var luck = n - Math.Floor(n);
            return luck > 0.72 ? 0.24 : 0.14 * luck;
        }

        readonly Foot[] feet = { new Foot(), new Foot() };
        /// How each foot sits on its shin.
        readonly Quaternion[] ankles = { new Quaternion(), new Quaternion() };
        readonly Rest[] rest = { new Rest(), new Rest() };
        readonly Goal[] goal = new Goal[2];
        bool ready;
        double last, lastPhase, lx, lz, lh, lyaw, drop, going;

        public Quaternion[] Ankles => ankles;
        /// For tests and the measuring page: where each foot is.
        public Foot[] Feet => feet;

        public void Reset() => ready = false;

        /// Bends a foot only as far as it takes to keep it out of the floor, the way it was already going, and no
        /// faster than `most` radians: a foot turns, it doesn't snap round.
        void Clear(int i, Quaternion was, double ankleY, double pitch, double most)
        {
            var a = ankles[i];
            var now = BendOf(a);
            var old = BendOf(was);
            var to = Under(ankleY, pitch, now) >= 0 ? now : ToeRoom(ankleY, pitch, old);
            a.Multiply(_q2.SetFromAxisAngle(X, to - now));
            var far = a.AngleTo(was);
            if (far > most) a.Copy(_from.Copy(was).Slerp(a, most / far));
        }
        static double BendOf(Quaternion q) => 2 * Math.Atan2(q.x, q.w);

        /// Where the pose alone would put the feet. Call it when the pose is set, before anything sways the hips.
        public void Pose(Object3D hips, Leg[] legs)
        {
            var a = hips.rotation.x;
            var hy = hips.position.y + Math.Cos(a) * SkeletonRules.RIG.hipY;
            var hz = Math.Sin(a) * SkeletonRules.RIG.hipY;
            var seated = true;
            foreach (var g in legs) if (!(g.hip.rotation.x < -1.05)) seated = false;
            for (var i = 0; i < legs.Length; i++)
            {
                var l = legs[i];
                var b = a + l.hip.rotation.x;
                var c = b + l.knee.rotation.x;
                var r = rest[i];
                r.y = hy - Math.Cos(b) * THIGH - Math.Cos(c) * SHIN;
                r.z = hz - Math.Sin(b) * THIGH - Math.Sin(c) * SHIN;
                r.pitch = c;
                // The right leg lets go of the ground first: people go down on one knee, then the other.
                var from = i != 0 ? 0.6 : 0.85;
                r.hold = seated
                    ? 0
                    : (1 - Smooth((Math.Abs(c) - from) / 0.4)) * (1 - Smooth((r.y + 0.03 - ANKLE_H - 0.07) / 0.1));
            }
        }

        (double x, double z) Home(int i, double dx, double dz, Gait g, double rx, double rz, double cy, double sy)
        {
            var side = (i != 0 ? -1 : 1) * (SkeletonRules.RIG.hipX - 0.012 * g.run) * SkeletonRules.BODY_SCALE;
            var fz = rest[i].z * SkeletonRules.BODY_SCALE;
            return (rx + side * cy + fz * sy + dx, rz - side * sy + fz * cy + dz);
        }

        static void Lift(Foot f, double dur)
        {
            f.s = 0;
            f.far = 0;
            f.fx = f.x;
            f.fz = f.z;
            f.fyaw = f.yaw;
            f.pitch0 = f.pitch;
            f.dur = dur;
        }

        double ToeOut(int i, double yaw) => yaw + (i != 0 ? -1 : 1) * TOE_OUT * (1 - 0.6 * going);

        static Vector3 HipAt(Object3D hips, int i, Vector3 to) =>
            to.Set((i != 0 ? -1 : 1) * SkeletonRules.RIG.hipX, SkeletonRules.RIG.hipY, 0).ApplyQuaternion(_hq).Add(hips.position);

        static bool Sore(Gait g, int i) => g.limp != null && g.limp.IndexOf(i != 0 ? 'R' : 'L') >= 0;

        /// Moves the legs (and lowers the hips to what they can reach). The root and hips are already placed.
        public void Apply(Object3D root, Object3D hips, Leg[] legs, Gait g)
        {
            var yaw = root.rotation.y;
            var sy = Math.Sin(yaw);
            var cy = Math.Cos(yaw);
            double rx = root.position.x, rz = root.position.z;
            var dt = g.t - last;
            var jumped = V8.Hypot(rx - lx, rz - lz) > 0.6 + g.speed * Math.Max(0, dt) * 2;
            var fresh = !ready || g.fresh || dt < 0 || dt > 0.5 || jumped;
            if (fresh) dt = 0;
            // Stepping down out of the ambulance: feet nailed to the spot under the seat pulled the legs into splits.
            var high = root.position.y - Hills.Y(rx, rz);
            if (!fresh && dt > 0 && Math.Abs(high - lh) > HOP * dt)
            {
                double s0 = Math.Sin(yaw - lyaw), c0 = Math.Cos(yaw - lyaw);
                foreach (var f in feet)
                {
                    double ox = f.x - lx, oz = f.z - lz;
                    f.x = rx + ox * c0 + oz * s0;
                    f.z = rz - ox * s0 + oz * c0;
                    f.yaw = SharedMath.WrapAngle(f.yaw + yaw - lyaw);
                }
            }
            lh = high;
            lyaw = yaw;
            ready = true;
            last = g.t;
            lx = rx;
            lz = rz;
            var dPhase = fresh ? 0 : Math.Max(0, g.phase - lastPhase);
            lastPhase = g.phase;
            going += ((g.moving ? 1 : 0) - going) * (1 - Math.Exp(-9 * dt));

            // How far one foot travels while it is down, and where it lands in front of where it belongs.
            var share = PaidLeave.Sim.Gait.GroundShare(g.speed);
            var across = g.speed > 0.05 ? Math.Abs(g.vx * cy - g.vz * sy) / g.speed : 0;
            // 1 going the way they face, -1 backing off: only a step forwards rolls from heel to toe.
            var facing = g.speed > 0.05 ? (g.vx * sy + g.vz * cy) / g.speed : 1;
            var roll = Mix(1, Math.Max(0, facing), going);
            var travel = PaidLeave.Sim.Gait.StrideLength(g.speed) * share * (1 - 0.35 * across);
            double ux = g.speed > 0.05 ? g.vx / g.speed : 0, uz = g.speed > 0.05 ? g.vz / g.speed : 0;
            var rate = (2 * Math.PI * g.speed) / PaidLeave.Sim.Gait.StrideLength(g.speed);

            for (var i = 0; i < feet.Length; i++)
            {
                var f = feet[i];
                var r = rest[i];
                var other = feet[1 - i];
                if (fresh)
                {
                    var back = g.moving ? 0.5 * travel * Math.Sin(g.phase + i * Math.PI) : 0;
                    (f.x, f.z) = Home(i, -ux * back, -uz * back, g, rx, rz, cy, sy);
                    f.yaw = ToeOut(i, yaw);
                    f.s = -1;
                    f.pitch = 0;
                    f.hold = r.hold;
                    continue;
                }
                // Up off the knees the foot comes to the ground gently; going down it is let go the same way.
                f.hold += Math.Max(-7 * dt, Math.Min((g.moving ? 12 : 5) * dt, r.hold - f.hold));
                if (f.hold < 0.02)
                {
                    (f.x, f.z) = Home(i, 0, 0, g, rx, rz, cy, sy);
                    f.yaw = ToeOut(i, yaw);
                    f.s = -1;
                    f.pitch = 0;
                    continue;
                }
                var sore = Sore(g, i) ? 0.65 : 1;
                var down = Math.PI * share * sore;
                // -pi to pi, 0 when it is down right under them.
                var at = SharedMath.WrapAngle(g.phase + i * Math.PI);
                var swing = 2 * (Math.PI - down);
                // How much of the swing is still to go.
                var left = at > down ? 2 * Math.PI - down - at : at < -down ? -down - at : 0;
                if (g.moving && f.s < 0 && left > 0.3 * swing)
                {
                    // Never both feet off the ground at a walk.
                    if (g.run > 0.1 || other.s < 0 || other.s > 0.85) Lift(f, 0);
                }
                else if (!g.moving && f.s < 0 && other.s < 0)
                {
                    var (hx, hz) = Home(i, 0, 0, g, rx, rz, cy, sy);
                    var (ox, oz) = Home(1 - i, 0, 0, g, rx, rz, cy, sy);
                    var off0 = Math.Max(
                        V8.Hypot(hx - f.x, hz - f.z) / OFF,
                        Math.Abs(SharedMath.WrapAngle(ToeOut(i, yaw) - f.yaw)) / TURNED);
                    var its = Math.Max(
                        V8.Hypot(ox - other.x, oz - other.z) / OFF,
                        Math.Abs(SharedMath.WrapAngle(ToeOut(1 - i, yaw) - other.yaw)) / TURNED);
                    if (off0 > 1 && off0 >= its) Lift(f, 0.3 - 0.08 * Clamp01(off0 - 1.5));
                }
                if (f.s >= 0)
                {
                    var before = f.s;
                    if (g.moving && left > 0) f.s += (1 - f.s) * Math.Min(1, dPhase / (left + dPhase));
                    else f.s += dt / (f.dur != 0 ? f.dur : Math.Max(0.12, (0.3 * swing) / Math.Max(4, rate)));
                    var more = g.moving && left > 0 ? left / Math.Max(rate, 0.5) : Math.Max(0, 1 - f.s) * (f.dur != 0 ? f.dur : 0.2);
                    // Someone who stops with a foot in the air still puts it down about where it was going.
                    f.far = g.moving ? 0.5 * travel * sore : f.far * Math.Exp(-6 * dt);
                    if (before == 0) f.wide = g.loose != 0 && g.moving ? g.loose * WideStep(g.phase, i) : 0;
                    var ahead = f.far + g.speed * more;
                    var (hx, hz) = Home(i, ux * ahead, uz * ahead, g, rx, rz, cy, sy);
                    // Going sideways the feet meet, they don't cross.
                    var o = (hx - rx - ux * g.speed * more) * cy - (hz - rz - uz * g.speed * more) * sy;
                    var min = 0.055 * SkeletonRules.BODY_SCALE;
                    var push = i != 0 ? Math.Min(0, -min - o) : Math.Max(0, min - o);
                    var outward = push + (i != 0 ? -1 : 1) * f.wide;
                    hx += outward * cy;
                    hz -= outward * sy;
                    // Toward where it lands from wherever it is now: the landing spot may still move.
                    var was = Smooth(before);
                    var now = Smooth(f.s);
                    var part = was < 1 ? (now - was) / (1 - was) : 1;
                    var leap = V8.Hypot(hx - f.x, hz - f.z) * part;
                    var go = part * Math.Min(1, ((SWING + SWING_BY_SPEED * g.speed) * dt) / Math.Max(leap, 1e-6));
                    f.x += (hx - f.x) * go;
                    f.z += (hz - f.z) * go;
                    f.yaw += SharedMath.WrapAngle(ToeOut(i, yaw) - f.yaw) * part;
                    if (f.s >= 0.999) f.s = -1;
                }
                // The foot itself: heel up as it pushes off, toes up as it comes down.
                double want = 0;
                if (f.s >= 0)
                {
                    var kick = Mix(0.35 + 0.35 * going * roll - 0.1 * (1 - roll), 1.15, g.run * roll) * sore;
                    var land = going * Mix(-0.3, -0.05, g.run) * sore * Mix(-0.5, 1, roll);
                    want = f.s < 0.35
                        ? Mix(f.pitch0, Math.Max(kick, f.pitch0), Smooth(f.s / 0.35))
                        : Mix(Math.Max(kick, f.pitch0), land, Smooth((f.s - 0.35) / 0.5));
                    f.pitch = want;
                }
                else
                {
                    if (g.moving && at > 0)
                        want = Mix(0.55, 0.7, g.run) *
                            Smooth((at / down - 0.35) / 0.65) *
                            sore *
                            Mix(0.3, 1, roll) *
                            Clamp01(g.speed / 0.9);
                    f.pitch += (want - f.pitch) * (1 - Math.Exp(-(want > f.pitch ? 30 : 22) * dt));
                }
                // Turned back in the middle of a stride, the foot stayed where it was and the leg went out level.
                var px = rx + (i != 0 ? -1 : 1) * SkeletonRules.RIG.hipX * SkeletonRules.BODY_SCALE * cy;
                var pz = rz - (i != 0 ? -1 : 1) * SkeletonRules.RIG.hipX * SkeletonRules.BODY_SCALE * sy;
                var off = V8.Hypot(f.x - px, f.z - pz);
                // In line with where they are going it is a long stride, which a runner's is.
                var along = Math.Abs((f.x - px) * ux + (f.z - pz) * uz) / Math.Max(off, 1e-6);
                var most = (SPLITS + 0.5 * Smooth((along - 0.88) / 0.1)) * REACH * SkeletonRules.BODY_SCALE;
                if (off > most)
                {
                    f.x = px + ((f.x - px) * most) / off;
                    f.z = pz + ((f.z - pz) * most) / off;
                }
            }

            // The hips ride over the foot that carries them, and give a little at the waist.
            var s = Math.Sin(g.phase) * going;
            var c = Math.Cos(g.phase) * going;
            var up = Math.Max(feet[0].hold, feet[1].hold);
            var loose = g.loose;
            hips.position.x += c * (0.012 * (1 - 0.5 * g.run) + 0.05 * loose) * up;
            hips.position.y += RAISE * up;
            hips.rotation.y += s * 0.1 * up;
            hips.rotation.z += c * (Mix(0.045, 0.025, g.run) + 0.13 * loose) * up;
            _hq.SetFromEuler(hips.rotation);

            // Where each ankle goes, in the root's own space (rig units).
            for (var i = 0; i < feet.Length; i++)
            {
                var f = feet[i];
                var wx = (f.x - rx) / SkeletonRules.BODY_SCALE;
                var wz = (f.z - rz) / SkeletonRules.BODY_SCALE;
                var (h, z) = AnkleOver(f.pitch);
                var fy = SharedMath.WrapAngle(f.yaw - yaw);
                var arc = f.s >= 0 ? Math.Sin(Math.PI * Math.Pow(f.s, 0.8)) : 0;
                var sore = Sore(g, i) ? 0.5 : 1;
                var lifted = arc * Mix(0.035 + 0.02 * going, 0.1, g.run) * sore;
                goal[i] = new Goal
                {
                    x = wx * cy - wz * sy + z * Math.Sin(fy),
                    // In the air the whole shoe clears the ground, toes and all.
                    y = Math.Max(h, Mix(h, ANKLE_H * Math.Cos(f.pitch) + TIP * Math.Max(0, Math.Sin(f.pitch)), arc)) + lifted,
                    z = wx * sy + wz * cy + z * Math.Cos(fy),
                    fy = fy,
                };
            }
            // Down to what the standing legs can reach: at once when they need it, and slowly up again.
            double need = 0;
            for (var i = 0; i < feet.Length; i++)
            {
                var f = feet[i];
                if (f.s >= 0 || f.hold < 0.5) continue;
                HipAt(hips, i, _h);
                var far = V8.Hypot(goal[i].x - _h.x, goal[i].z - _h.z);
                var most = goal[i].y + Math.Sqrt(Math.Max(0.01, REACH * REACH - far * far));
                need = Math.Max(need, (_h.y - most) * Smooth((f.hold - 0.5) * 2));
            }
            need = Math.Min(0.14, need);
            // While walking they stay nearly that low and the knees give instead, or the head would bob.
            var rise = Mix(14, Mix(0.8, 9, Math.Pow(g.run, 3)), going * (1 - loose));
            drop = fresh || need > drop ? need : drop + (need - drop) * (1 - Math.Exp(-rise * dt));
            hips.position.y -= drop;

            for (var i = 0; i < feet.Length; i++)
            {
                var f = feet[i];
                var leg = legs[i];
                var w = Smooth(f.hold);
                var to = goal[i];
                var ankle = ankles[i];
                _was.Copy(ankle);
                HipAt(hips, i, _h);
                if (w > 0)
                {
                    // The knee points where the foot does (half way: the hip takes the rest).
                    _q.Copy(_hq).Multiply(leg.hip.quaternion);
                    _k.Set(0, -THIGH, 0).ApplyQuaternion(_q).Add(_h);
                    _q2.SetFromAxisAngle(X, leg.knee.rotation.x);
                    _a.Set(0, -SHIN, 0).ApplyQuaternion(_q2.Premultiply(_q)).Add(_k);
                    _pole.Set(0, 0, 1).ApplyQuaternion(_q);
                    _d.Set(Math.Sin(to.fy * 0.6), 0.15, Math.Cos(to.fy * 0.6));
                    _side.Set(1, 0, 0).ApplyQuaternion(_q);
                    _pole.Lerp(_d, w);
                    _side.Lerp(_d.Set(Math.Cos(to.fy * 0.6), 0, -Math.Sin(to.fy * 0.6)), w);
                    _a.Lerp(_d.Set(to.x, to.y, to.z), w);
                    // A foot swinging through stays below the hip it hangs from: level with it (a runner bent low) the
                    // leg had no way to point, and spun round.
                    var room = _h.y - TUCK - _a.y;
                    if (f.s >= 0 && room < TUCK) _a.y = _h.y - TUCK - TUCK * Math.Exp(room / TUCK - 1);
                    _d.SubVectors(_a, _h);
                    var len = _d.Length();
                    if (len > REACH)
                    {
                        _d.MultiplyScalar(REACH / len);
                        len = REACH;
                    }
                    len = Math.Max(0.08, len);
                    _y.Copy(_d).Normalize();
                    // Bend plane: across it is the axis the knee turns on. With the heel up behind them the foot is right
                    // opposite where the knee points, which says nothing about sideways: there the hip's own axis has it
                    // (without that a runner's thigh went out sideways and over the top).
                    _x.CrossVectors(_pole, _y).DivideScalar(_pole.Length());
                    _side.AddScaledVector(_y, -_side.Dot(_y)).Normalize();
                    var sure = Smooth((_x.Dot(_side) - 0.2) / 0.4);
                    _x.Normalize()
                        .MultiplyScalar(sure)
                        .AddScaledVector(_side, 1 - sure)
                        .Normalize();
                    var cosHip = (len * len + THIGH * THIGH - SHIN * SHIN) / (2 * len * THIGH);
                    var cosKnee = (len * len - THIGH * THIGH - SHIN * SHIN) / (2 * THIGH * SHIN);
                    var hipTurn = Math.Acos(Math.Max(-1, Math.Min(1, cosHip)));
                    var bend = Math.Acos(Math.Max(-1, Math.Min(1, cosKnee)));
                    _y.Negate().ApplyAxisAngle(_x, -hipTurn); // up the thigh
                    _z.CrossVectors(_x, _y);
                    _q.SetFromRotationMatrix(_m.MakeBasis(_x, _y, _z));
                    leg.hip.quaternion.Copy(_q2.Copy(_hq).Invert().Multiply(_q));
                    leg.knee.rotation.Set(bend, 0, 0);
                    _q.Multiply(_q2.SetFromAxisAngle(X, bend)); // the shin
                    _q2.SetFromEuler(_e.Set(f.pitch, to.fy, 0, "YXZ"));
                    ankle.Copy(_q.Invert().Multiply(_q2));
                }
                // Fast enough for a sprint, too slow to be seen snapping when the ground takes a foot back.
                var far = ankle.AngleTo(_was);
                if (!fresh && far > 30 * dt) ankle.Copy(_from.Copy(_was).Slerp(ankle, (30 * dt) / far));
                if (w >= 1)
                {
                    // Back on the ground: what is left of the shin coming up goes back down.
                    f.kick = f.kick < 0.01 ? 0 : f.kick * Math.Exp(-16 * dt);
                    leg.knee.rotation.x += f.kick;
                }
                else
                {
                    // The pose has this leg: the toes point away from the floor instead of going through it.
                    _q.Copy(_hq).Multiply(leg.hip.quaternion);
                    _k.Set(0, -THIGH, 0).ApplyQuaternion(_q).Add(_h);
                    _q.Multiply(_q2.SetFromAxisAngle(X, leg.knee.rotation.x));
                    _a.Set(0, -SHIN, 0).ApplyQuaternion(_q).Add(_k);
                    _y.Set(0, 1, 0).ApplyQuaternion(_q);
                    // Toward hanging loose, as far as the ground has let go of it: a foot turns, it doesn't snap round.
                    if (w <= 0) ankle.Identity();
                    ankle.Slerp(_q2.SetFromAxisAngle(X, HANG), 1 - w);
                    if (!fresh) ankle.Copy(_from.Copy(_was).Slerp(ankle, 1 - Math.Exp(-16 * dt)));
                    var pitch = Math.Atan2(-_z.Set(0, 0, 1).ApplyQuaternion(_q).y, _y.y);
                    Clear(i, _was, _a.y, pitch, fresh ? 9 : 17 * dt);
                    // On its way from the ground to lying behind the knee (or back) the foot has to turn over, and there
                    // is no room for that under the ankle: the shin comes up off the floor to let it through.
                    var passing = w > 0 ? 0.9 * (1 - w) * Smooth((rest[i].pitch - 0.4) / 0.5) : 0;
                    var more = Math.Max(passing, HeelUp(_a.y, pitch, 2 * Math.Atan2(ankle.x, ankle.w)));
                    f.kick = more > f.kick
                        ? Math.Min(more, f.kick + 13 * dt)
                        : f.kick + (more - f.kick) * (1 - Math.Exp(-10 * dt));
                    leg.knee.rotation.x += f.kick;
                }
            }
        }

        /// While a fallen body has the legs: loose ankles, clear of the floor (`y` and `pitch` of each shin).
        public void Loose(int i, double ankleY, double pitch, double k)
        {
            _was.Copy(ankles[i]);
            ankles[i].Slerp(_q2.SetFromAxisAngle(X, HANG), k);
            Clear(i, _was, ankleY, pitch, k);
        }

        /// How far the shin of somebody who falls on his front comes up (radians of the knee) to let the foot turn over
        /// under it. With no room there the foot went round sideways instead, square to the leg.
        readonly double[] through = new double[2];
        public double Through(int i, double ankleY, double pitch, double dt)
        {
            var need = pitch > 0.4 && pitch < 2.2 ? Math.Min(0.9, HeelUp(ankleY, pitch, BendOf(ankles[i]))) : 0;
            // A video that jumps to another moment: at once where it belongs (minutes back in time `Exp` has no end).
            if (dt < 0 || dt > 0.2) return through[i] = need;
            var was = through[i];
            return through[i] = need > was ? Math.Min(need, was + 13 * dt) : was + (need - was) * (1 - Math.Exp(-10 * dt));
        }

        /// How far the lowest of the toes and the heel is above the floor, bent this much (toes down is positive).
        static double Under(double ankleY, double pitch, double bend)
        {
            var s = Math.Sin(pitch + bend);
            return ankleY - ANKLE_H * Math.Cos(pitch + bend) - Math.Max(TIP * s, HEEL * s);
        }

        /// How much further the knee bends to bring a foot that is in the floor out of it (0 when that is no help).
        static double HeelUp(double ankleY, double pitch, double bend)
        {
            double best = 0;
            var most = Under(ankleY, pitch, bend);
            for (var k = 0.05; k < 1.3 && most < -0.005; k += 0.05)
            {
                var v = Under(ankleY + SHIN * (Math.Cos(pitch) - Math.Cos(pitch + k)), pitch + k, bend);
                if (v > most + 0.002) (most, best) = (v, k);
            }
            return best;
        }

        /// The bend nearest to `now` that has the whole foot above the floor, or as near as an ankle goes.
        static double ToeRoom(double ankleY, double pitch, double now)
        {
            var from = Math.Max(-0.7, Math.Min(1.5, now));
            var best = from;
            var most = Under(ankleY, pitch, best);
            if (most >= 0) return best;
            for (var d = 0.04; d < 2.2; d += 0.04)
                for (var side = 0; side < 2; side++)
                {
                    var b = side == 0 ? from + d : from - d;
                    if (b > 1.5 || b < -0.7) continue;
                    var v = Under(ankleY, pitch, b);
                    if (v >= 0) return b;
                    if (v > most + 0.002) (most, best) = (v, b);
                }
            return best;
        }
    }
}
