using System;
using System.Collections.Generic;
using PaidLeave.Three;
using static PaidLeave.Town.WeaponModels;

namespace PaidLeave.Items
{
    /// The officer's arms in first person: where the shoulder and elbow are, and the sleeve over them (handSleeve.ts).
    public static class Sleeve
    {
        /// The arms are the officer's real ones: the same shoulders, bones and sleeves the people of the game have (`People.Rig`), under a
        /// camera at the height the rules put it. Moves are keyed in arm's lengths of a bigger person; `ARMS_SCALE` brings the lot, hand and
        /// all, down to the officer's size. Scaled about the lens, so a hand stays where it was keyed on the screen.
        public const double ARMS_SCALE = 0.62;
        const double REAL = People.Rig.Scale / ARMS_SCALE;
        /// Middle of the lens above the ground, standing (`eyeOf` in the rules), and how far ahead of the body it is.
        const double LENS_Y = 1.35, LENS_AHEAD = 0.1;
        /// The right shoulder in camera space, camera level.
        public static readonly (double x, double y, double z) SHOULDER =
            (People.Rig.ShoulderX * REAL, (People.Rig.HipHeight(0.97) + People.Rig.SpineY + People.Rig.ShoulderY) * REAL - LENS_Y / ARMS_SCALE, LENS_AHEAD / ARMS_SCALE);
        public const double UPPER = People.Rig.UpperArm * REAL, FORE = People.Rig.ForeArm * REAL;
        /// Reaching out leans him into it: the shoulder comes forward by up to this much.
        const double SHRUG = 0.12 / ARMS_SCALE;
        /// How much of a look down (or up) is the neck, not the chest: the shoulders stay with the chest.
        const double NECK = 0.6;
        static readonly Vector3 X_AXIS = new Vector3(1, 0, 0), UP = new Vector3(0, 1, 0);
        static readonly Vector3 reach = new Vector3(), pole = new Vector3(), hang = new Vector3();

        /// Where the elbow `E` and shoulder `S` are (camera space, before `ARMS_SCALE`) for a wrist at `W`; `flip` -1 is the left arm. `back`
        /// is the way the hand points back up its own arm; `pitch` how far the camera looks up. A hand on a tool points straight along its
        /// arm, which says nothing about the elbow: null, down and out.
        public static void SolveArm(int flip, Vector3 W, Vector3 back, double pitch, Vector3 S, Vector3 E)
        {
            S.Set(SHOULDER.x * flip, SHOULDER.y, SHOULDER.z).ApplyAxisAngle(X_AXIS, -pitch * NECK);
            reach.SubVectors(W, S);
            var d = reach.Length();
            reach.DivideScalar(d == 0 ? 1 : d);
            var roll = Math.Min(SHRUG, Math.Max(0, d - (UPPER + FORE) * 0.9));
            S.AddScaledVector(reach, roll);
            d -= roll;
            double grow = Math.Max(1, d * 1.04 / (UPPER + FORE)), a = UPPER * grow, b = FORE * grow;
            double along = (a * a - b * b + d * d) / (d == 0 ? 1 : 2 * d), off = Math.Sqrt(Math.Max(0, a * a - along * along));
            // The elbow hangs out and down, and behind the hand where it can, so the wrist never folds back on itself. Never up above it,
            // though: an elbow in the air looks broken.
            if (back != null)
            {
                hang.Copy(back).SetY(Math.Min(back.y, -0.1));
                pole.Set(0.55 * flip, -1, 0.25).AddScaledVector(hang, 0.9);
            }
            else pole.Set(flip, -1, 0);
            pole.AddScaledVector(reach, -pole.Dot(reach)).Normalize();
            E.Copy(S).AddScaledVector(reach, along).AddScaledVector(pole, off);
        }

        /// Turns a profile (height and width, bottom to top) into a sleeve; `fold` pushes the cloth in and out.
        static BufferGeometry Cloth((double y, double r)[] profile, Func<double, double, double> fold)
        {
            const int N = 20;
            var pos = new List<double>();
            var index = new List<int>();
            for (var i = 0; i < profile.Length; i++)
                for (var j = 0; j <= N; j++)
                {
                    var (y, r) = profile[i];
                    double a = (double)(j % N) / N * (Math.PI * 2), k = r * (1 + fold(y, a));
                    pos.Add(Math.Cos(a) * k);
                    pos.Add(y);
                    pos.Add(Math.Sin(a) * k);
                    if (i == profile.Length - 1 || j == N) continue;
                    var p = i * (N + 1) + j;
                    index.AddRange(new[] { p, p + N + 1, p + 1, p + 1, p + N + 1, p + N + 2 });
                }
            var g = new BufferGeometry();
            g.SetAttribute("position", new Float32BufferAttribute(pos, 3));
            g.SetIndex(index);
            g.ComputeVertexNormals();
            return g;
        }

        /// A unit-long piece of sleeve, `a` wide where it starts and `b` where it ends (see `SpanLimb`). The cloth bunches up in slanted
        /// folds at its start and its end, as much as `foldStart` and `foldEnd` say.
        public static Mesh LimbMesh(double a, double b, double foldStart, double foldEnd)
        {
            var profile = new (double, double)[40];
            for (var i = 0; i < profile.Length; i++)
            {
                var t = (double)i / (profile.Length - 1);
                profile[i] = (t, a + (b - a) * t);
            }
            var g = Cloth(profile, (t, ang) =>
            {
                double s = t / 0.3, e = (1 - t) / 0.3, near = foldStart * Math.Exp(-(s * s)) + foldEnd * Math.Exp(-(e * e));
                // Slanted ridges with sharp valleys, never quite the same all the way round.
                var w = Math.Sin(t * 17 + Math.Sin(ang + 0.6) * 0.8);
                return near * (Math.Abs(w) - 0.6);
            });
            return new Mesh(g, Mats().sleeve) { frustumCulled = false };
        }

        static readonly (double, double)[] CUFF = { (0.1, 0.8), (0.0, 0.88), (0.0, 0.98), (0.06, 1.05), (0.14, 1.04), (0.18, 1.0), (0.82, 1.08), (0.86, 1.13), (0.96, 1.14), (1.0, 1.02), (0.98, 0.8) };
        /// The cuff: `r` wide at the hand, along +y toward the elbow; the button, if any, is on the -z side.
        public static Group CuffMesh(double r, double tall, bool buttoned)
        {
            var M = Mats();
            var to = new Group();
            // A rolled edge at the hand that turns inward, so the opening has a thickness; a seam at the top.
            to.Add(new Mesh(Cloth(Array.ConvertAll(CUFF, q => (q.Item1 * tall, q.Item2 * r)), (y, a) => 0), M.cuff));
            // The bunched cloth in its far end, which also fills the gap when the wrist is bent.
            var bunch = new Mesh(new SphereGeometry(r * 0.97, 16, 12), M.sleeve);
            bunch.position.y = tall * 0.84;
            to.Add(bunch);
            if (buttoned)
            {
                to.Add(new Mesh(new BoxGeometry(r * 0.5, tall * 0.6, r * 0.12).Translate(0, tall * 0.5, -r * 1.03), M.cuff));
                to.Add(new Mesh(new CylinderGeometry(r * 0.13, r * 0.15, r * 0.1, 10).RotateX(Math.PI / 2).Translate(0, tall * 0.5, -r * 1.12), M.steel));
            }
            to.Traverse(o => o.frustumCulled = false);
            return to;
        }

        /// The elbow of a sleeve.
        public static Mesh ElbowMesh(double r) => new Mesh(new SphereGeometry(r, 16, 12), Mats().sleeve) { frustumCulled = false };

        static readonly Vector3 cx = new Vector3(), cy = new Vector3(), cz = new Vector3(), run = new Vector3();
        static readonly Matrix4 basis = new Matrix4();
        /// Puts the cuff at the wrist `W`: between the way the hand points back (`back`) and the forearm, the way cloth goes round a bent
        /// wrist. `side` is the hand's own x axis; `over` how far it comes down over the hand.
        public static void PlaceCuff(Object3D cuff, Vector3 W, Vector3 E, Vector3 back, Vector3 side, double over)
        {
            cy.SubVectors(E, W).Normalize().AddScaledVector(back, 0.6).Normalize();
            // The hand points along its own +y and the cuff runs the other way, so x turns with it.
            cx.Copy(side).Negate();
            cx.AddScaledVector(cy, -cx.Dot(cy)).Normalize();
            cz.CrossVectors(cx, cy);
            cuff.quaternion.SetFromRotationMatrix(basis.MakeBasis(cx, cy, cz));
            cuff.position.Copy(W).AddScaledVector(cy, -over);
        }

        /// Stretches a limb from `a` to `b`.
        public static void SpanLimb(Mesh m, Vector3 a, Vector3 b)
        {
            run.SubVectors(b, a);
            var l = run.Length();
            if (l == 0) l = 1e-6;
            m.position.Copy(a);
            m.scale.Set(1, l, 1);
            m.quaternion.SetFromUnitVectors(UP, run.DivideScalar(l));
        }
    }
}
