using System;
using PaidLeave.Three;

namespace PaidLeave.People
{
    /// A limp arm lies on its own thigh or belly, not in it: a fall knows the joints, not how thick the flesh round them is. The whole arm turns about its
    /// shoulder, out the nearest way. Cuffed hands are left alone: they are held together, and mostly lain on.
    public sealed class OffSelf
    {
        /// How far a hand may sink into a thigh or a belly (rig units), how far an arm turns for it, and how fast (radians, a second).
        const double Soft = 0.02, Most = 0.5, Fast = 2.5;
        static readonly Joint[] Flesh = { Joint.Spine, Joint.Hips, Joint.HipL, Joint.HipR, Joint.KneeL, Joint.KneeR };
        static readonly double[] Along = { -0.05, -0.11, -0.18, -0.25 };
        static readonly Vector3 _at = new Vector3(), _way = new Vector3(), _from = new Vector3(), _axis = new Vector3(), _in = new Vector3(), _low = new Vector3(), _out = new Vector3();
        static readonly Quaternion _q = new Quaternion(), _up = new Quaternion(), _all = new Quaternion(), _none = new Quaternion();
        readonly Quaternion[] turned = { new Quaternion(), new Quaternion() };
        double last = -9;

        public void Clear(Bones b, IBodyParts body, double t)
        {
            var dt = t - last;
            last = t;
            b.hips.UpdateWorldMatrix(true, true);
            for (var s = 0; s < 2; s++)
            {
                var arm = b.arms[s];
                _all.Identity();
                _from.SetFromMatrixPosition(arm.sh.matrixWorld);
                for (var round = 0; round < 4 && !body.Cuffed; round++)
                {
                    var deep = Soft;
                    foreach (var y in Along)
                    {
                        _at.Set(0, y * Rig.HandSize, 0).ApplyMatrix4(arm.hand.matrixWorld).Sub(_from).ApplyQuaternion(_all);
                        foreach (var j in Flesh)
                        {
                            var part = b[j];
                            double At(double x, double yy, double z) => -body.Depth(j, _way.Set(_in.x + x, _in.y + yy, _in.z + z));
                            _in.Copy(_at).Add(_from);
                            part.WorldToLocal(_in);
                            var d = At(0, 0, 0);
                            if (d <= deep) continue;
                            const double e = 0.02;
                            double x = At(-e, 0, 0) - At(e, 0, 0), up = At(0, -e, 0) - At(0, e, 0), z = At(0, 0, -e) - At(0, 0, e);
                            if (x * x + up * up + z * z < 1e-12) continue;
                            deep = d;
                            _low.Copy(_at);
                            _out.Set(x, up, z).TransformDirection(part.matrixWorld);
                        }
                    }
                    if (deep <= Soft) break;
                    _axis.CrossVectors(_low, _out);
                    var lever = _axis.Length();
                    // Straight back into the shoulder: no turn gets it out.
                    if (lever < 0.05) break;
                    _all.Premultiply(_q.SetFromAxisAngle(_axis.Normalize(), Math.Min(0.25, (deep - Soft + 0.004) * Rig.Scale / lever)));
                }
                // Kept in the shoulder's own space, so that it goes along with a body that turns.
                arm.sh.parent.GetWorldQuaternion(_up);
                _q.Copy(_up).Invert().Multiply(_all).Multiply(_up);
                var far = _q.AngleTo(_none);
                if (far > Most) _q.Copy(_none.Clone().Slerp(_q, Most / far));
                var gap = turned[s].AngleTo(_q);
                if (dt < 0 || dt > 0.2) turned[s].Copy(_q);
                else if (gap > 1e-6) turned[s].Slerp(_q, Math.Min(1, Fast * dt / gap));
                arm.sh.quaternion.Premultiply(turned[s]);
            }
        }
    }
}
