// Was bridge/tug.ts.
using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using TypesFrame = PaidLeave.Sim.TypesFrame;

namespace PaidLeave.People
{
    /// The fight over the officer's gun: his two hands on it, and both of them hauling. Where the gun goes and what it does to the
    /// two bodies is worked out in `PaidLeave.Tug`, laid on the game's own bodies here. For the eye only: the rules say who is
    /// winning (`world.grab`) and who ends up with it. Nothing turns itself on: `Install` hangs it on the hooks.
    public sealed class Pull
    {
        const int OUT = 16;
        const double ARM = (Rig.UpperArm + Rig.ForeArm) * Rig.Scale - 0.012;
        /// How thick the thing in his fists is, as in grips.ts, and where on it each hand closes: along the barrel and up (m).
        const double ROUND = 0.03;
        /// No further than this does he step in to get at it (m).
        const double STEP_IN = 0.1;
        /// Both pull it to the middle between them, and out to where the other one gets at it (m). In the player's own view: to his left.
        const double MIDDLE = 0.85, FORTH = 0.09, LEFT = 0.06;

        /// Where the jointed hand sits on the wrist, and how much larger the hand's own units are than a held thing's (grips.ts).
        const double HAND_AT_Y = -0.02 * Rig.HandSize, HAND_AT_Z = 0.01 * Rig.HandSize, HAND = 2.15 * Rig.HandSize, PALM = 0.0155;
        const double UPPER = Rig.UpperArm * Rig.Scale, FORE = Rig.ForeArm * Rig.Scale;

        readonly Func<World> world;
        readonly PaidLeave.Tug host = new PaidLeave.Tug();

        List<TypesFrame> film;
        double at = -1;
        double before = -1;
        int oi = -1;
        double heard = -1;
        float[] a = new float[OUT], b = new float[OUT];
        readonly float[] @out = new float[OUT];
        /// The man whose hands are on it, as posed in this picture.
        IPosed man;
        bool manFree;
        /// How far he has stepped in, and where the gun was last seen.
        double near;
        readonly Vector3 gunP = new Vector3(), gunWay = new Vector3(0, 0, 1);
        bool gunSeen;

        readonly float[] own = new float[OUT];
        static readonly Quaternion _q = new Quaternion(), _p = new Quaternion(), _qi = new Quaternion();
        static readonly Euler _e = new Euler();
        static readonly Matrix4 _m = new Matrix4();
        static readonly Vector3 _x = new Vector3(), _y = new Vector3(), _z = new Vector3(), _v = new Vector3(), _c = new Vector3();
        static readonly Vector3 _o = new Vector3(), _a = new Vector3(), _u = new Vector3();
        static readonly Vector3 UP = new Vector3(0, 1, 0);
        /// The front of the slide of a pistol in somebody's fist (worldTools.ts).
        static readonly Matrix4 FRONT = new Matrix4().MakeTranslation(0, 0.075, -0.1);

        public Pull(Func<World> world) => this.world = world;

        void Clear()
        {
            host.Clear();
            at = before = -1;
            oi = -1;
            near = 0;
            gunSeen = false;
            Array.Clear(a, 0, OUT);
            Array.Clear(b, 0, OUT);
        }

        /// Worked out once a tick of the call, and shown in between, like everything else that has to be the same for both players.
        float[] Go(World w, TypesFrame f)
        {
            var frames = w.frames;
            if (frames.Count < 2 || f.t < w.t - 0.2) return null;
            if (!ReferenceEquals(frames, film) || f.t < before - 0.05)
            {
                film = frames;
                Clear();
                heard = f.t - 0.1;
            }
            var g = w.grab;
            var now = frames[frames.Count - 1].t;
            if (g != null) oi = (int)g.oi;
            if (oi < 0)
            {
                heard = now;
                return null;
            }
            if (now > at + 1e-4)
            {
                for (var i = w.events.Count - 1; i >= 0 && w.events[i].t > heard + 1e-4; i--)
                {
                    var e = w.events[i];
                    if (e.type == "grab" && e.phase == "yank") host.Yanked(e.t, Math.Floor(e.t * 30 + 0.5) % 2 != 0 ? 1 : -1);
                }
                heard = now;
                (a, b) = (b, a);
                var phase = g == null ? 0 : g.phase == "tell" ? 1 : 2;
                host.Step(now, phase, (float)(phase == 1 ? Math.Max(0, g.at + (g.len ?? 0.6) - now) : 0), (float)(g?.bar ?? 0), b);
                before = at < 0 ? now - 1.0 / 30 : at;
                at = now;
                if (phase == 0 && b[13] == 0)
                {
                    Clear();
                    return null;
                }
            }
            var u = Math.Min(1, Math.Max(0, (f.t - before) / (at - before)));
            for (var i = 0; i < OUT; i++) @out[i] = (float)(a[i] + ((double)b[i] - a[i]) * u);
            return @out;
        }

        static void Lean(Bones h, float[] o, int i)
        {
            h.spine.quaternion.Multiply(_q.SetFromEuler(_e.Set(o[i], o[i + 1], o[i + 2], "YXZ")));
            h.root.UpdateMatrixWorld(true);
        }

        /// Where his wrist is, and how it is turned, for a fist closed at `c`: his fingers go `fingers`, his thumb `thumb`.
        static Quaternion Wrist(string s, double hand, Vector3 c, Vector3 thumb, Vector3 fingers)
        {
            _z.Copy(thumb).Normalize();
            _y.Copy(fingers).AddScaledVector(_z, -fingers.Dot(_z)).Normalize().Negate();
            _x.CrossVectors(_y, _z);
            _p.SetFromRotationMatrix(_m.MakeBasis(_x, _y, _z));
            // The middle of a bar that thick in front of the palm (`spotOf` in grips.ts).
            const double radius = (ROUND * Rig.HeldSize) / HAND;
            var y = Math.Max(0.066, radius + 0.044);
            var z = PALM + radius;
            _v.Set(z * HAND, -y * HAND, 0 * HAND);
            if (s == "L") _v.x *= -1;
            _v.Add(_x.Set(0, HAND_AT_Y, HAND_AT_Z))
                .MultiplyScalar(hand * Rig.Scale)
                .ApplyQuaternion(_p);
            c.Sub(_v);
            return _p;
        }

        /// His hands go to the gun, as it is drawn in this picture.
        void Clamp(float[] o)
        {
            if (man == null || !manFree || !gunSeen) return;
            var h = man.Bones;
            double k = o[12];
            if (man is IPerson person) person.Clench = k > 0.6;
            // On his way in, and hanging on it.
            // Square to it, whichever side it is on.
            var yaw = h.root.rotation.y;
            _v.SubVectors(gunP, h.root.position);
            var off = _v.x * V8.Cos(yaw) - _v.z * V8.Sin(yaw);
            var ahead = Math.Max(0.2, _v.x * V8.Sin(yaw) + _v.z * V8.Cos(yaw));
            h.spine.quaternion.Multiply(_q.SetFromEuler(_e.Set(o[6], o[7] + Math.Max(-0.5, Math.Min(0.5, V8.Atan2(off, ahead))) * 0.8 * k, o[8], "YXZ")));
            h.root.UpdateMatrixWorld(true);
            if (k == 0) return;
            var side = new Vector3().CrossVectors(UP, gunWay).Normalize();
            // Towards the officer. The barrel wanders; the hands turn with it.
            var back = gunWay.Clone().Negate();
            var goals = new (string s, Vector3 c, Quaternion q)[2];
            for (var i = 0; i < 2; i++)
            {
                var s = i == 0 ? "L" : "R";
                var along = i == 0 ? -0.015 : -0.035;
                var high = i == 0 ? 0.016 : -0.045;
                var c = _c.Copy(gunP).AddScaledVector(gunWay, along).AddScaledVector(UP, high).Clone();
                // The left one comes over the top of it, the right one from underneath, both in from the side.
                var fingers = side.Clone().MultiplyScalar(i == 0 ? 1 : -1).AddScaledVector(back, 0.55);
                var thumb = i == 0 ? gunWay.Clone() : back.Clone();
                var q = Wrist(s, man is IPerson whole ? whole.HandSize : 1, c, thumb.AddScaledVector(UP, i == 0 ? 0.25 : 0.1), fingers).Clone();
                goals[i] = (s, c, q);
            }
            // Too far off: he steps in, he doesn't grow.
            double shortBy = 0;
            for (var i = 0; i < 2; i++)
            {
                var g = goals[i];
                h.arms[i].sh.GetWorldPosition(_v);
                double dx = g.c.x - _v.x, dz = g.c.z - _v.z, dy = g.c.y - _v.y;
                shortBy = Math.Max(shortBy, V8.Hypot(dx, dz) - Math.Sqrt(Math.Max(0.01, ARM * ARM - dy * dy)));
            }
            near = Math.Max(near * 0.94, Math.Min(STEP_IN, shortBy));
            _v.Copy(back)
                .SetY(0)
                .Normalize()
                .MultiplyScalar(near * k);
            h.root.position.Add(_v);
            h.root.UpdateMatrixWorld(true);
            for (var i = 0; i < 2; i++)
            {
                var g = goals[i];
                Reach(h, i, g.c, k);
                var hand = h.arms[i].hand;
                h.arms[i].el.UpdateWorldMatrix(true, false);
                hand.quaternion.Slerp(h.arms[i].el.GetWorldQuaternion(_q).Invert().Multiply(g.q), k);
            }
            h.root.UpdateMatrixWorld(true);
        }

        /// A partner's own arm (0 left, 1 right), bent so that his hand is on it (`reach` in grip.ts).
        static void Reach(Bones h, int s, Vector3 to, double k)
        {
            var chest = h.spine;
            chest.UpdateWorldMatrix(true, true);
            chest.GetWorldPosition(_o);
            _qi.Copy(chest.GetWorldQuaternion(_q)).Invert();
            var S = h.arms[s].sh.position.Clone().MultiplyScalar(Rig.Scale);
            var W = to.Clone().Sub(_o).ApplyQuaternion(_qi);
            var way = W.Clone().Sub(S);
            var d = Math.Min(UPPER + FORE - 0.004, Math.Max(0.12, way.Length()));
            way.Normalize();
            var along = (UPPER * UPPER - FORE * FORE + d * d) / (2 * d);
            var pole = new Vector3(s == 0 ? 0.7 : -0.7, -1, -0.2);
            pole.AddScaledVector(way, -pole.Dot(way)).Normalize();
            var E = S.Clone().AddScaledVector(way, along).AddScaledVector(pole, Math.Sqrt(Math.Max(0, UPPER * UPPER - along * along)));
            Aim(h, s, E, S.AddScaledVector(way, d), k);
        }

        /// Points a man's arm: the elbow and the wrist, both in the space of his chest (m). `k`: how much of it.
        static void Aim(Bones h, int s, Vector3 elbow, Vector3 wrist, double k)
        {
            var sh = h.arms[s].sh;
            var el = h.arms[s].el;
            _a.Copy(sh.position).MultiplyScalar(Rig.Scale);
            // The shoulder's turn and the elbow's bend for that upper arm and forearm (`solve` in foldArms.ts).
            _u.Set(elbow.x - _a.x, elbow.y - _a.y, elbow.z - _a.z).Normalize();
            var f = new Vector3(wrist.x - elbow.x, wrist.y - elbow.y, wrist.z - elbow.z).Normalize();
            var bend = -_u.AngleTo(f);
            // The forearm bends towards +z of the upper arm, which hangs along -y.
            _z.Copy(f).AddScaledVector(_u, -f.Dot(_u)).Normalize();
            _u.Negate();
            _x.CrossVectors(_u, _z);
            var turn = new Quaternion().SetFromRotationMatrix(_m.MakeBasis(_x, _u, _z));
            sh.quaternion.Slerp(turn, k);
            // A loose body's elbow turns any way; a posed one only bends.
            el.quaternion.Slerp(_q.SetFromAxisAngle(_a.Set(1, 0, 0), bend), k);
        }

        public void Install()
        {
            var body = Holds.body;
            Holds.body = (id, h, f, free, cuffed) =>
            {
                body?.Invoke(id, h, f, free, cuffed);
                if (id != 0) return;
                (man, manFree) = (h, free);
                if (h is IPerson person) person.Clench = false;
            };
            // The player's own: whoever draws it takes the gun once it is where `Tug` has it.
            Holds.pull = (who, f) =>
            {
                var w = world();
                var o = w != null ? Go(w, f) : null;
                if (o == null || oi != who) return null;
                Array.Copy(o, own, OUT);
                own[0] = (float)(own[0] + FORTH * o[12]);
                own[2] = (float)(own[2] - LEFT * o[12]);
                return own;
            };
            Holds.grabbed = front =>
            {
                gunP.SetFromMatrixPosition(_m.Copy(front));
                gunWay.Set(0, 0, -1).TransformDirection(front);
                gunSeen = true;
                Clamp(@out);
            };
            // Somebody else's: his own arms take the gun along, and then it is grabbed where it is.
            Holds.hauled = (who, view, f, armed) =>
            {
                var w = world();
                var o = w != null ? Go(w, f) : null;
                if (o == null || oi != who || man == null) return;
                if (armed)
                {
                    var h = view.Bones;
                    Lean(h, o, 9);
                    var yaw = h.root.rotation.y;
                    double sin = V8.Sin(yaw), cos = V8.Cos(yaw);
                    var mid = h.gun.GetWorldPosition(new Vector3()).Sub(h.root.position);
                    // How far to his right the gun is, away from the line between them.
                    var right = -(mid.x * cos - mid.z * sin);
                    double forth = o[0] + FORTH * o[12], aside = o[2] - right * MIDDLE * o[12];
                    for (var s = 0; s < 2; s++)
                    {
                        var hand = h.arms[s].hand;
                        var p = hand.GetWorldPosition(new Vector3());
                        // To the officer's right is away from his own left (+x of his chest).
                        p.x += sin * forth - cos * aside;
                        p.z += cos * forth + sin * aside;
                        p.y += o[1];
                        hand.GetWorldQuaternion(_p);
                        var turned = _p.Clone().Premultiply(_q.SetFromAxisAngle(_v.Set(sin, 0, cos), o[3]));
                        Reach(h, s, p, 1);
                        h.arms[s].el.UpdateWorldMatrix(true, false);
                        hand.quaternion.Copy(h.arms[s].el.GetWorldQuaternion(_q).Invert().Multiply(turned));
                    }
                    h.root.UpdateMatrixWorld(true);
                    _m.Copy(h.gun.matrixWorld).Multiply(FRONT);
                    gunP.SetFromMatrixPosition(_m);
                    gunWay.Set(0, 0, -1).TransformDirection(_m);
                    gunSeen = true;
                }
                Clamp(o);
            };
        }

        /// For the checks: who is fighting over his gun, what `Tug` says of it, and how far off it his two wrists are (m).
        public (int oi, float[] @out, double near, double[] off)? Tugged()
        {
            if (oi < 0) return null;
            var off = new double[2];
            for (var s = 0; s < 2; s++)
                off[s] = gunSeen && man != null ? man.Bones.arms[s].hand.GetWorldPosition(_v).DistanceTo(gunP) : -1;
            return (oi, (float[])@out.Clone(), near, off);
        }
    }
}
