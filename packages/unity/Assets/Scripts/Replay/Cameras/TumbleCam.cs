using System;

namespace PaidLeave.Replay
{
    /// The bodycam of an officer who has been thrown (client/src/render/tumbleCam.ts): it is on their chest, so it goes where
    /// the chest goes, over and over, until the body stops. Then the picture settles back into whatever the camera on the
    /// ground was showing.
    public sealed class TumbleCam
    {
        static readonly Quat About = new Quat(0, Math.Sin(Math.PI / 2), 0, Math.Cos(Math.PI / 2));
        readonly Func<double, double, double> groundY;
        V3 last;
        /// How much of the picture is the chest's: 1 in the air, 0 at rest.
        double k, at = -1;

        /// `groundY`: how high the ground is at x, z (render/terrain.ts).
        public TumbleCam(Func<double, double, double> groundY) { this.groundY = groundY; }

        /// `body`: the officer's limp body, null while they stand. `fx` is the comfort setting: 0 only follows, without turning.
        public void Apply(Lens cam, double[] body, double t, double fx = 1)
        {
            if (body == null)
            {
                k = 0;
                at = -1;
                return;
            }
            var spine = FromRulesCameras.Spine(body);
            var chest = spine.p;
            var turn = Turn(spine);
            var dt = t - at;
            if (at < 0 || dt < 0 || dt > 0.5) k = 1;
            else if (dt > 0)
            {
                var speed = (chest - last).Length() / dt;
                var want = Math.Min(1, Math.Max(0, (speed - 0.25) / 1.5));
                k += (want - k) * (1 - Math.Exp(-(want > k ? 14 : 3) * dt));
            }
            if (dt > 0 || at < 0) last = chest;
            at = t;
            turn *= About;
            // On the front of the vest, and never under the road.
            var o = turn * new V3(0, 0.1, -0.2) + chest;
            o.y = Math.Max(groundY(o.x, o.z) + 0.16, o.y);
            cam.pos = V3.Lerp(cam.pos, o, Math.Max(k, 0));
            cam.turn = Quat.Slerp(cam.turn, turn, k * Math.Min(1, fx));
        }

        static Quat Turn(FromRulesCameras.Chest s)
        {
            var det = V3.Dot(s.x, V3.Cross(s.y, s.z));
            if (det == 0) return Quat.None;
            var sx = s.x.Length();
            if (det < 0) sx = -sx;
            return Quat.Axes(s.x * (1 / sx), s.y * (1 / s.y.Length()), s.z * (1 / s.z.Length()));
        }
    }
}
