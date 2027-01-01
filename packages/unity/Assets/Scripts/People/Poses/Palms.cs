// Not from the browser: there a hand sat on its forearm like a plank, thumb up, whatever it was doing.
using System;
using System.Collections.Generic;
using PaidLeave.Three;

namespace PaidLeave.People
{
    /// Which way a palm faces and how the wrist bends for it, for everybody who poses (limp hands: `OffFloor.LimpHand`). A pose of the rules has two
    /// angles for a shoulder and one for an elbow, so by itself every raised hand is a karate chop. Here the forearm turns and the wrist folds: palms
    /// to the front with the hands up or to stop somebody, up in a shrug, down on a lap or the floor, and half turned in between.
    /// Only for the eye: the rules never see it.
    public sealed class Palms
    {
        enum To { Front, Up, Down, Body, Face, Keep }
        /// What a gesture shows. `turn`: how much of the way the forearm turns for it, `fold`: how much of the rest the wrist makes up.
        static readonly Dictionary<string, (To to, double turn, double fold)> SHOWS = new Dictionary<string, (To, double, double)>
        {
            ["stop"] = (To.Front, 1, 0.9), ["whoa"] = (To.Front, 0.9, 0.9), ["pushDoor"] = (To.Front, 1, 0.9), ["startle"] = (To.Front, 0.85, 0.6), ["recoil"] = (To.Front, 0.8, 0.6),
            ["duck"] = (To.Front, 0.8, 0.4), ["flinch"] = (To.Front, 0.9, 0.4), ["wave"] = (To.Front, 0.8, 0.5), ["swear"] = (To.Front, 0.9, 0.2),
            ["shrug"] = (To.Up, 1, 0.8), ["palm"] = (To.Up, 0.8, 0.4), ["openUp"] = (To.Up, 0.8, 0.5), ["give"] = (To.Up, 0.75, 0.3), ["fling"] = (To.Up, 0.7, 0.6), ["count"] = (To.Up, 0.5, 0),
            ["slap"] = (To.Down, 0.9, 0.3), ["sweep"] = (To.Down, 0.9, 0), ["point"] = (To.Down, 0.65, 0), ["outThere"] = (To.Down, 0.65, 0), ["pointDown"] = (To.Down, 0.6, 0),
            ["watch"] = (To.Down, 0.8, 0), ["puff"] = (To.Body, 0.8, 0.5),
            ["self"] = (To.Body, 0.9, 0.5), ["facepalm"] = (To.Face, 0.9, 0.6), ["brow"] = (To.Face, 0.9, 0.5), ["wipeEyes"] = (To.Face, 0.8, 0.4), ["cough"] = (To.Face, 0.8, 0.4),
            ["chop"] = (To.Keep, 0, 0), ["chops"] = (To.Keep, 0, 0), ["thisBig"] = (To.Keep, 0, 0), ["clap"] = (To.Keep, 0, 0), ["rubHands"] = (To.Keep, 0, 0), ["plead"] = (To.Keep, 0, 0),
            ["thumb"] = (To.Keep, 0, 0), ["temple"] = (To.Keep, 0, 0), ["scratch"] = (To.Keep, 0, 0), ["rubNeckOnce"] = (To.Keep, 0, 0), ["write"] = (To.Keep, 0, 0), ["clasp"] = (To.Keep, 0, 0),
            ["radio"] = (To.Keep, 0, 0), ["paper"] = (To.Keep, 0, 0), ["pinch"] = (To.Keep, 0, 0),
        };
        /// The furthest a forearm turns towards palm down and palm up, and a wrist folds towards the palm and the back of the hand (radians).
        const double In = 1.55, Out = 1.4, Fold = 0.8, Back = 1.1;
        /// How quickly a hand gets there (per second), and its top speed (radians a second).
        const double Rate = 11, Fastest = 9;
        /// Closer to the ground than this (m) a hand is about to lean on it.
        const double Low = 0.3;

        readonly double[] turn = new double[2], fold = new double[2];
        double last = -9;
        static readonly Quaternion _q = new Quaternion();
        static readonly Vector3 _fore = new Vector3(), _d = new Vector3(), _at = new Vector3(), _chest = new Vector3(), _ahead = new Vector3(), _up = new Vector3();

        /// What the posing knows of the person. `held`: the right hand has something in it, which sits in the fist as it is. `armed`: both hands are on a weapon.
        public struct Of
        {
            public IReadOnlyList<string> doing;
            public string folded;
            public bool held, armed, sitting, busy, onBack;
        }

        static double Smooth(double x, double from, double to)
        {
            var u = Math.Max(0, Math.Min(1, (x - from) / (to - from)));
            return u * u * (3 - 2 * u);
        }

        /// Sets both hands on their forearms. The arms are where they will be; `was` is how each hand was drawn last, for whoever gets up again (`k` under 1).
        public void Apply(Bones b, in Of o, double t, IReadOnlyList<Quaternion> was, double k)
        {
            var dt = t - last;
            last = t;
            var cut = dt < 0 || dt > 0.5;
            b.spine.UpdateWorldMatrix(true, true);
            for (var i = 0; i < 2; i++)
            {
                var (to, bend) = Aim(b, i, o);
                if (cut) (turn[i], fold[i]) = (to, bend);
                else
                {
                    double Go(double from, double want) => from + Math.Max(-Fastest * dt, Math.Min(Fastest * dt, (want - from) * (1 - Math.Exp(-Rate * dt))));
                    (turn[i], fold[i]) = (Go(turn[i], to), Go(fold[i], bend));
                }
                // `turn` is towards palm down; about the arm itself that is the other way round for the left one.
                OffFloor.Lay(b.arms[i].hand.quaternion, i, i == 0 ? -turn[i] : turn[i], fold[i]);
                if (k < 1) b.arms[i].hand.quaternion.Slerp(was[i], 1 - k);
            }
        }

        /// How far the forearm turns (palm down and in is up from 0) and the wrist folds (towards the palm is up from 0).
        (double turn, double fold) Aim(Bones b, int i, in Of o)
        {
            if (o.armed || i == 1 && o.held) return (0, 0);
            var arm = b.arms[i];
            arm.el.GetWorldQuaternion(_q);
            _fore.Set(0, -1, 0).ApplyQuaternion(_q);
            _at.Set(0, -Rig.ForeArm, 0).ApplyMatrix4(arm.el.matrixWorld);
            _chest.SetFromMatrixPosition(b.spine.matrixWorld);
            _ahead.Set(0, 0, 1).TransformDirection(b.spine.matrixWorld);
            _up.Set(0, 1, 0).TransformDirection(b.spine.matrixWorld);
            var _ = _q.Invert();
            var does = o.doing != null && i < o.doing.Count ? o.doing[i] : null;

            (double turn, double fold) Show(To to, double much, double wrist)
            {
                switch (to)
                {
                    case To.Front: _d.Copy(_ahead).SetY(0); if (_d.LengthSq() < 0.1) _d.Copy(_ahead); break;
                    case To.Up: _d.Set(0, 1, 0); break;
                    case To.Down: _d.Set(0, -1, 0); break;
                    case To.Body: _d.Copy(_chest).AddScaledVector(_up, 0.25).Sub(_at); break;
                    case To.Face: _d.SetFromMatrixPosition(b.neck.matrixWorld).AddScaledVector(_up, 0.2).Sub(_at); break;
                    default: return (0, 0);
                }
                _d.Normalize();
                var along = Math.Asin(Math.Max(-1, Math.Min(1, _d.Dot(_fore))));
                _d.ApplyQuaternion(_q);
                var palm = i == 0 ? -1 : 1;
                var flat = Math.Sqrt(_d.x * _d.x + _d.z * _d.z);
                var turned = flat < 1e-3 ? 0 : Math.Atan2(-_d.z, palm * _d.x);
                // Nearly the long way round either way: the way an arm does it.
                if (to == To.Up ? turned > 2.2 : turned < -2.2) turned += to == To.Up ? -2 * Math.PI : 2 * Math.PI;
                turned = Math.Max(-Out, Math.Min(In, turned));
                // With the arm pointing that way itself there is little to turn for: the wrist does it.
                if (to != To.Front && to != To.Down) turned *= Smooth(flat, 0.1, 0.4);
                else if (flat < 0.4) turned += (In - turned) * (1 - Smooth(flat, 0.1, 0.4));
                return (turned * much, Math.Max(-Back, Math.Min(Fold, -along * wrist)));
            }

            if (does != null && SHOWS.TryGetValue(does, out var show)) return Show(show.to, show.turn, show.fold);
            if (does != null) return (0.3, 0);
            // On the other arm, on the chest, at the ear: `FoldArms` has the hand there already.
            if (o.folded != null && FoldArms.SOLVED.TryGetValue(o.folded, out var ways) && ways[i] != null) return (0, 0);
            // Behind the back, in cuffs or not: whoever has them there says how they hang.
            var behind = Smooth(-(_at.Clone().Sub(_chest).Dot(_ahead)), 0.12, 0.2);
            // Hanging or level, the thumbs point ahead and a little in; up, it is for whoever stands there to see.
            var rise = _fore.y;
            var rest = 0.3;
            var bent = 0.12 * Smooth(-rise, 0.5, 0.95);
            var high = Smooth(rise, 0.05, 0.55);
            if (high > 0)
            {
                var (t1, f1) = Show(To.Front, 0.95, 0.35);
                (rest, bent) = (rest + (t1 - rest) * high, bent + (f1 - bent) * high);
            }
            // On a lap, a patient, the floor: flat on it. Somebody on his back has nothing to lean on.
            var floor = _at.y - Hills.Y(_at.x, _at.z);
            var lean = o.onBack ? 0 : Math.Max(Smooth(Low - floor, 0, 0.12), o.sitting || o.busy ? 1 : 0) * (1 - high);
            if (lean > 0)
            {
                var (t2, f2) = Show(To.Down, 0.95, floor < Low || o.sitting ? 0.85 : 0.4);
                (rest, bent) = (rest + (t2 - rest) * lean, bent + (f2 - bent) * lean);
            }
            return (rest * (1 - behind), bent * (1 - behind));
        }
    }
}
