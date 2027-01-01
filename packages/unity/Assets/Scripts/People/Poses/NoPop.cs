// render/noPop.ts
using System;
using System.Collections.Generic;
using PaidLeave.Three;

namespace PaidLeave.People
{
    /// No joint is anywhere else from one picture to the next. Whatever has the arms changes hands all the time (a stride,
    /// a bag, a door handle, a wall in the way), and now and then the new owner wants them somewhere else at once. A jump
    /// like that is taken out of the picture and let back in over a moment. Moving, however fast, is left alone, so nothing lags.
    public sealed class NoPop
    {
        /// A joint that wants to go faster than this (rad/s), and at least this far (rad), jumps.
        const double JUMP = 22;
        const double LEAST = 0.24;
        /// How long it then gets for it: the further, the longer (s).
        const double SECS_MIN = 0.14, SECS_MAX = 0.3;

        sealed class One
        {
            /// Where the joint was last told to be, how far off that it was drawn, and what is left of that.
            public readonly Quaternion want = new Quaternion(), off = new Quaternion();
            public double from = -9, secs = 1;
        }
        static readonly Quaternion _q = new Quaternion(), _none = new Quaternion(), _shown = new Quaternion();

        readonly IReadOnlyList<Object3D> joints;
        readonly One[] all;
        double last = -9;

        public NoPop(IReadOnlyList<Object3D> joints)
        {
            this.joints = joints;
            all = new One[joints.Count];
            for (var i = 0; i < all.Length; i++) all[i] = new One();
        }

        static Quaternion Left(One o, double t)
        {
            var u = (t - o.from) / o.secs;
            if (u < 0 || u >= 1) return _q.Identity();
            return _q.Copy(o.off).Slerp(_none, u * u * (3 - 2 * u));
        }

        /// Something else has the joints for a while (a ragdoll): only noted, so that what comes next starts there.
        public void Follow(double t)
        {
            last = t;
            for (var i = 0; i < joints.Count; i++)
            {
                all[i].from = -9;
                all[i].want.Copy(joints[i].quaternion);
            }
        }

        /// Once per picture, when the joints are where the pose and everything after it wants them.
        public void Apply(double t)
        {
            var dt = t - last;
            var cut = dt < 0 || dt > 0.1;
            for (var i = 0; i < joints.Count; i++)
            {
                var j = joints[i];
                var o = all[i];
                if (cut) o.from = -9;
                else if (dt > 0)
                {
                    var jump = j.quaternion.AngleTo(o.want);
                    if (jump > Math.Max(LEAST, JUMP * dt))
                    {
                        // Shown last picture: what was wanted then, and what was left over.
                        var shown = _shown.Copy(Left(o, last)).Multiply(o.want);
                        o.off.Copy(shown).Multiply(_q.Copy(j.quaternion).Invert());
                        o.from = last;
                        o.secs = Math.Min(SECS_MAX, SECS_MIN + 0.07 * jump);
                    }
                }
                o.want.Copy(j.quaternion);
                j.quaternion.Premultiply(Left(o, t));
            }
            last = t;
        }
    }

    /// A limp arm says where its elbow and hand are; which way round it is turned is worked out from how it bends, and
    /// that can go half way round in a picture or two as a straight arm starts to bend. Fading from standing to limp
    /// across that swung the forearm through the air on its own. The turn is made to take a moment; the elbow and the
    /// hand stay exactly where the ragdoll has them.
    public sealed class TwistEase
    {
        /// How fast a limp arm may turn about its own length (rad/s).
        const double TWIST = 11;
        static readonly Vector3 Y = new Vector3(0, 1, 0);
        static readonly Quaternion _u = new Quaternion(), _f = new Quaternion(), _r = new Quaternion(), _t = new Quaternion();

        readonly IReadOnlyList<Arm> arms;
        readonly Quaternion[][] was;
        double last = -9;

        public TwistEase(IReadOnlyList<Arm> arms)
        {
            this.arms = arms;
            was = new Quaternion[arms.Count][];
            for (var i = 0; i < was.Length; i++) was[i] = new[] { new Quaternion(), new Quaternion() };
        }

        static void Ease(Quaternion q, Quaternion from, double most)
        {
            // What is left between them, about the bone itself.
            _r.Copy(from).Invert().Multiply(q);
            var a = 2 * Math.Atan2(_r.y, _r.w);
            if (a > Math.PI) a -= 2 * Math.PI;
            if (a < -Math.PI) a += 2 * Math.PI;
            if (Math.Abs(a) > most) q.Multiply(_t.SetFromAxisAngle(Y, Math.Sign(a) * most - a));
            from.Copy(q);
        }

        public void Apply(double t)
        {
            var dt = t - last;
            // A jump in time, or asked again about the same moment: exactly what the ragdoll says.
            var cut = dt <= 0 || dt > 0.1;
            last = t;
            for (var i = 0; i < arms.Count; i++)
            {
                var sh = arms[i].sh;
                var el = arms[i].el;
                var u = was[i][0];
                var f = was[i][1];
                _u.Copy(sh.quaternion);
                _f.Copy(_u).Multiply(el.quaternion);
                Ease(_u, u, cut ? 9 : TWIST * dt);
                Ease(_f, f, cut ? 9 : TWIST * dt);
                sh.quaternion.Copy(_u);
                el.quaternion.Copy(_u.Invert().Multiply(_f));
            }
        }
    }
}
