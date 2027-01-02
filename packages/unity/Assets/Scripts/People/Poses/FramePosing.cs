// client/src/views.ts and render/otherPeople.ts: what a body is told about the person it shows, from the rules' picture of this moment
using System;
using System.Collections.Generic;
using PaidLeave.Sim;

namespace PaidLeave.People
{
    /// Poses everybody from a `TypesFrame`. Faces, clothes and hands are somebody else's work: they read the same frame.
    public static class FramePosing
    {
        /// The furthest a head turns (radians).
        public const double NECK = 1.3;

        /// What the sound and the eyes add. `voice` is 0 (silent) to 3, `eyes` how high their own eyes are.
        public struct Extra
        {
            public int voice;
            public Seen look;
            public double? eyes;
            /// A call made after a real video: its moves are the video's, so the body adds none of its own.
            public bool real;
            /// Another body for the same moment, from physics that isn't the rules' own (`Ragdolls`), or null.
            public Skeleton elsewhere;
        }

        /// Everybody is too busy watching a weapon to act with their whole body.
        public static bool WeaponOut(TypesFrame f)
        {
            if (f.officer.weapon > 0 || Armed(f.driver)) return true;
            if (f.others != null) foreach (var o in f.others) if (o.weapon > 0) return true;
            if (f.extras != null) foreach (var d in f.extras) if (Armed(d)) return true;
            return false;
        }
        static bool Armed(SightRulesBody d) => d != null && (d.gunOut || d.knifeOut == true);

        /// The arms somebody was shot in. The right one keeps hold of whatever is in it.
        public static void HurtArms(ref LifeInput i, TypesFrame f, string who, bool holding)
        {
            var a = who == null ? null : f.arms?[who];
            var at = holding && a != null ? a.IndexOf('R') : -1;
            var hangs = at >= 0 ? a.Remove(at, 1) : a;
            if (string.IsNullOrEmpty(hangs)) return;
            i.hurtArms = hangs;
            i.handsFull = holding;
        }

        /// Stumbling, for anybody a car (or anything else) knocked off balance, and limping after.
        public static void Reeled(ref LifeInput i, TypesFrame f, string who)
        {
            if (who == null) return;
            i.reel = f.reels?[who];
            i.limp = f.limps?[who];
        }

        static void Acting(ref LifeInput i, TypesFrame f, IExpressionCue e, bool holding, bool hurt)
        {
            (i.acting, i.actingOff, i.actingHolds) = (true, hurt || WeaponOut(f), holding);
            if (!string.IsNullOrEmpty(e?.take)) (i.take, i.takeAt) = (e.take, e.from);
        }

        /// Pepper spray in the eyes.
        public static bool Blind(TypesFrame f, string who) => f.reels?[who] is { } r && r.Count > 2 && (r[2] ?? 0) != 0;

        static bool Hurting(string face) => face == "pain" || face == "out";
        static double P(List<double> p, int i) => i < p.Count ? p[i] : 0;

        /// A suspect paying attention to an officer, with nothing better to do.
        public static bool Attentive(SightRulesBody d) =>
            d.ragdoll == null && !d.gunOut && d.knifeOut != true && !d.phoneOut && P(d.pose, 0) > 0.45 && !Hurting(d.face);

        /// Suspect `n` (0 is the main one). `shocked`: seconds since a taser got them, below 0 for never.
        public static void Suspect(IPosed h, SightRulesBody d, TypesFrame f, int n, double seed, double shocked, Extra x)
        {
            var who = "suspect:" + n;
            var root = h.Bones.root;
            if (d.ragdoll != null)
            {
                var limp = d.ragdoll;
                Skeleton skel;
                if (shocked >= 0 && shocked < TasedRules.TASED.cycle && limp.Count == 45) skel = RagdollSkeleton.RagdollSkeleton_(Shaken(limp, shocked, seed + n));
                else skel = x.elsewhere ?? Raycast.DriverSkeletonFromFrame(d);
                h.ApplySkeleton(skel, f.t);
                h.FitRoof(f.t, false);
                return;
            }
            root.position.Set(d.pos.x, d.pos.y, d.pos.z);
            // Seated with the legs out in front only the head turns to the window, or the turn would swing the legs out through the door.
            // Getting out, the body comes round with the head as the legs unfold.
            var inSeat = d.inCar == true || d.seatYaw != null;
            var folded = SharedMath.Clamp((Math.Min(-P(d.pose, 12), -P(d.pose, 14)) - 0.35) / 0.85, 0, 1);
            var turned = inSeat ? SharedMath.WrapAngle(d.yaw - (d.seatYaw ?? 0)) * 0.8 * folded * folded * (3 - 2 * folded) : 0;
            root.rotation.Set(0, d.yaw - turned, 0);
            var i = new LifeInput
            {
                t = f.t, who = who, x = d.pos.x, z = d.pos.z, yaw = d.yaw, voice = x.voice, lookAt = x.look, eyes = x.eyes,
                fingers = d.fingers, folded = d.folded, stride = d.stride, tased = d.tased?.@for,
                // Cuffed behind the back in a scripted scene: walking must not swing the arms.
                armsHeld = P(d.pose, 6) > 0.58 && P(d.pose, 9) > 0.58,
                listeningSince = d.listening != null && Attentive(d) ? d.listening.since : (double?)null, personality = d.personality,
            };
            if (!x.real) Acting(ref i, f, d.expression, !string.IsNullOrEmpty(d.hold) || d.phoneOut, Hurting(d.face));
            Reeled(ref i, f, who);
            HurtArms(ref i, f, who, d.gunOut || d.knifeOut == true || d.phoneOut || !string.IsNullOrEmpty(d.hold));
            h.ApplyLivePose(d.pose, i);
            var neck = h.Bones.neck;
            if (turned != 0) neck.rotation.y += turned;
            // With a gun out of the window the arms go where that takes them.
            h.FitRoof(f.t, d.inCar == true, d.gunOut ? (SeatRoom.Seat?)null : n == 0 && d.cuffs != true ? SeatRoom.Seat.Driver : SeatRoom.Seat.Any, d.seatYaw ?? 0);
            // All of that together can ask for more than a neck has.
            neck.rotation.y = SharedMath.Clamp(neck.rotation.y, -NECK, NECK);
        }

        static readonly Tasers shaker = new Tasers();
        /// The shaking of a body that lies on the ground with the taser still going.
        static List<double> Shaken(List<double> limp, double s, double seed)
        {
            var a = new double[97];
            a[0] = s;
            a[1] = seed;
            for (var i = 0; i < 45; i++) a[i + 2] = limp[i];
            shaker.Compute(2, a);
            return new List<double>(new ArraySegment<double>(a, 0, 45));
        }

        /// A bystander the call placed. `hurt`: the face they wear is pain (or worse), whatever the script says.
        public static void Civilian(IPosed h, FrameCivilians c, TypesFrame f, string id, bool hurt, Extra x)
        {
            var root = h.Bones.root;
            root.visible = !c.gone;
            if (c.gone) return;
            root.position.Set(c.pos.x, c.pos.y, c.pos.z);
            root.rotation.Set(0, c.yaw, 0);
            if (c.body != null)
            {
                h.ApplySkeleton(x.elsewhere ?? RagdollSkeleton.RagdollSkeleton_(c.body), f.t);
                return;
            }
            var i = new LifeInput
            {
                t = f.t, who = id, x = c.pos.x, z = c.pos.z, yaw = c.yaw, voice = x.voice, lookAt = x.look, eyes = x.eyes,
                fingers = c.fingers, folded = c.folded, stride = c.stride,
            };
            if (!x.real) Acting(ref i, f, c.expression, !string.IsNullOrEmpty(c.hold) || c.phone, hurt);
            Reeled(ref i, f, id);
            HurtArms(ref i, f, id, !string.IsNullOrEmpty(c.hold) || c.phone);
            h.ApplyLivePose(c.pose, i);
        }

        /// Anybody who isn't a suspect or a bystander: a medic, a firefighter, the dog's handler, somebody walking by.
        public struct Other
        {
            public List<double> pose;
            /// Knocked down: the limp body they fell as, in place of the pose.
            public List<double> limp;
            public double x, z, yaw;
            public bool armsHeld, holding, carries;
            /// Hurt or out cold: no acting.
            public string face;
            /// Both hands closed round something of their own.
            public bool clasp;
            /// Somebody talking near them, who comes before what they are watching.
            public Seen heard;
        }

        static readonly string[] clasped = { "clasp", "clasp" };

        /// `who` is their name in the frame's `acting`. The caller has put the root where it belongs.
        public static void Others(IPosed h, string who, TypesFrame f, double seed, in Other p, Extra x)
        {
            var face = p.face ?? (Blind(f, who) ? "pain" : null);
            var a = face != null ? null : f.acting?[who];
            var pose = new List<double>(p.pose);
            IReadOnlyList<string> fingers = a?.beats == null ? null : Beats.LayGestures(pose, a.beats, f.t, new LayGesturesHow { arms = a.hands ?? "both", seed = seed });
            if (p.clasp) fingers = clasped;
            var gaze = a?.gaze;
            var eyes = face != null ? null : p.heard ?? (gaze != null ? new Seen { x = gaze.x, z = gaze.z } : x.look);
            if (p.limp != null)
            {
                h.ApplySkeleton(x.elsewhere ?? RagdollSkeleton.RagdollSkeleton_(p.limp), f.t);
                return;
            }
            var i = new LifeInput
            {
                t = f.t, who = who, x = p.x, z = p.z, yaw = p.yaw, lookAt = eyes, voice = a != null ? x.voice : 0, eyes = x.eyes, armsHeld = p.armsHeld, fingers = fingers,
            };
            if (a != null) Acting(ref i, f, null, p.holding, false);
            Reeled(ref i, f, who);
            HurtArms(ref i, f, who, p.holding || p.carries);
            h.ApplyLivePose(pose, i);
        }

        /// How an officer on foot stands: gun low or aimed, and down on bent knees when they crouch.
        public static List<double> Officer(OfficerFrame o)
        {
            var low = SkeletonRules.POSES["offLow"];
            var aim = SkeletonRules.POSES["offAim"];
            var pose = new List<double>(low.Count);
            for (var k = 0; k < low.Count; k++) pose.Add(low[k] + ((k < aim.Count ? aim[k] : low[k]) - low[k]) * o.aimBlend);
            if (!o.crouch) return pose;
            pose[2] += 0.3;
            pose[4] += -0.25;
            pose[6] += -0.3;
            pose[9] += -0.3;
            pose[0] = 0.4;
            return pose;
        }
    }
}
