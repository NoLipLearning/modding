// client/src/views.ts, render/fireDepartment.ts and render/officerActs.ts: how everybody but the suspects and bystanders is posed
using System;
using System.Collections.Generic;
using PaidLeave.Sim;

namespace PaidLeave.People
{
    /// What an officer is seen doing with their arms, read from the same events their own hands play from.
    public sealed class OfficerAct
    {
        /// windup, hook, shove, reach, jump, point, palm or show.
        public string kind;
        /// L or R.
        public string hand;
        public double t;
        /// One of a run of punches (Combo.cs): the fists stay up in between. `run`: they were up already.
        public bool fists, run;
        /// Which of them (jab, cross, haymaker).
        public string blow;
        /// What is in that hand meanwhile.
        public string holds;
        /// The piece of riot gear they are putting on.
        public string piece;

        static readonly HashSet<string> points = new HashSet<string>(
            "point pointHip pointDown pointAway thumbBack outThere thumb stop stopBoth handsUp turnRound wag watching beckon crook shoo dropIt hello".Split(' '));
        static readonly HashSet<string> palms = new HashSet<string>(
            "palm shrug fling chop chops give paper handOut easyNow count self okay thumbsUp crossWrists ticket keyTwist wheel".Split(' '));
        static readonly HashSet<string> handsOn = new HashSet<string>
        {
            "search", "pulled", "critterOff", "heave", "wiped", "cuffed", "aid", "bandaged", "licenseRun", "trunkOpened", "stripLaid", "stripTaken", "mantle", "officerUp",
        };

        /// The act a named gesture (`hands`, or else `do`, of a "beat" event) starts, or null.
        public static OfficerAct OfBeat(string hands, string does, double t)
        {
            // Something held up for him to see: long enough for him to see it.
            var name = hands ?? does ?? "";
            var kind = points.Contains(name) ? "point" : palms.Contains(name) ? "palm" : null;
            if (hands == "plant" || hands == "plantTip") return new OfficerAct { kind = "show", hand = "R", t = t, holds = "deskPlant" };
            return kind == null ? null : new OfficerAct { kind = kind, hand = "L", t = t };
        }

        /// The act an officer's own punch starts. `hand`: L or R.
        public static OfficerAct OfPunch(bool windup, string hand, double t, string blow = null) =>
            new OfficerAct { kind = blow == "jab" || blow == "cross" ? windup ? "guard" : blow : windup ? "windup" : "hook", hand = hand, t = t, fists = blow != null, blow = blow };

        /// The act any other kind of event starts for the officer it names, or null. Getting up by yourself is none; `petting`: a dog that was petted.
        public static OfficerAct Of(string type, double t, bool bySelf = false, bool petting = false, string piece = null)
        {
            if (type == "officerUp" && bySelf) return null;
            if (type == "riotGear") return Sim.Protest.SuitUp && SuitUpMoves.Has(piece) ? new OfficerAct { kind = "wear", hand = "L", t = t, piece = piece } : null;
            if (type == "shove" || type == "jump") return new OfficerAct { kind = type, hand = "R", t = t };
            return handsOn.Contains(type) || type == "k9" && petting ? new OfficerAct { kind = "reach", hand = "R", t = t } : null;
        }

        static List<double> With(string pose, params (int at, double v)[] set)
        {
            var p = new List<double>(SkeletonRules.POSES[pose]);
            foreach (var (at, v) in set) p[at] = v;
            return p;
        }
        static readonly List<double> SHOVE = With("offAim", (8, -0.15), (11, -0.15), (6, -1.6), (9, -1.6));
        static readonly List<double> JUMP = With("offLow", (6, -1.9), (9, -1.9), (7, 0.6), (10, -0.6));
        static readonly List<double> POINT = With("offLow", (6, -1.35), (7, 0), (8, -0.25));
        static readonly List<double> PALM = With("offLow", (6, -0.75), (7, 0.35), (8, -1.0));
        /// The right arm out ahead, for what it holds.
        static readonly List<double> SHOW = With("offLow", (9, -0.95), (10, -0.25), (11, -0.6));

        public double Long
        {
            get
            {
                switch (kind)
                {
                    case "wear": return SuitUpMoves.Long(piece);
                    case "windup": return 0.6;
                    case "hook": return 0.45;
                    case "guard": return 0.5;
                    case "jab": case "cross": return 0.95;
                    case "shove": return 0.5;
                    case "reach": return 1.1;
                    case "jump": return 0.45;
                    case "point": return 0.95;
                    case "palm": return 1.1;
                    default: return 3.6;
                }
            }
        }

        List<double> Target()
        {
            switch (kind)
            {
                case "windup": return SkeletonRules.POSES[hand == "R" ? "hookWindR" : "hookWindL"];
                case "hook": return SkeletonRules.POSES[hand == "R" ? "hookR" : "hookL"];
                case "guard": case "jab": case "cross": return SkeletonRules.POSES[kind];
                case "shove": return SHOVE;
                case "jump": return JUMP;
                case "point": return POINT;
                case "palm": return PALM;
                case "show": return SHOW;
                default: return SkeletonRules.POSES["reach"];
            }
        }

        const double OUT = 0.04;

        /// The base pose with the act blended in: in fast, held, out over the last fifth. Changes `pose`.
        public static List<double> Lay(List<double> pose, OfficerAct act, double now)
        {
            if (act == null) return pose;
            double k = now - act.t, len = act.Long;
            if (k < 0 || k > len) return pose;
            var w = Math.Min(1, Math.Min(k / (act.kind == "wear" ? 0.14 : 0.08), (len - k) / (len * 0.2)));
            var to = act.kind == "wear" ? SuitUpMoves.At(act.piece, k) : act.Target();
            if (act.fists)
            {
                // Out, there for a blink, and back to the guard, which stays up for the next one.
                var guard = SkeletonRules.POSES["guard"];
                var up = act.run ? 1 : Math.Min(1, k / 0.08);
                up = Math.Min(up, (len - k) / (act.kind == "windup" || act.kind == "guard" ? 0.05 : 0.2));
                // The fist sets off just before it lands, so that it is there when his head goes back.
                var go = SharedMath.Clamp((k - Sim.Combo.Like(act.blow).windup + OUT) / OUT, 0, 1);
                var hook = act.blow == "haymaker";
                var home = hook ? SkeletonRules.POSES[act.hand == "R" ? "hookR" : "hookL"] : SkeletonRules.POSES[act.blow];
                var back = act.kind == "windup" ? to : guard;
                double cocked = act.kind == "windup" ? Math.Min(1, k / 0.14) : 0;
                var hit = act.kind == "windup" || act.kind == "guard" ? go : hook ? 1 : 1 - SharedMath.Clamp((k - 0.1) / 0.14, 0, 1);
                for (var i = 0; i < pose.Count; i++)
                {
                    if (i >= to.Count) break;
                    var at = guard[i] + (back[i] - guard[i]) * cocked;
                    pose[i] += (at + (home[i] - at) * hit - pose[i]) * up;
                }
                return pose;
            }
            for (var i = 0; i < pose.Count; i++) if (i < to.Count) pose[i] += (to[i] - pose[i]) * w;
            return pose;
        }
    }

    /// One passer-by's way from one pose to the next. One of these for each walker's body.
    public sealed class WalkerPosing
    {
        List<double> blend;
        string was, now;
        double at = -9;

        /// `gap`: seconds since the last picture, at most a tenth.
        public void Pose(IPosed h, FrameWalkers w, TypesFrame f, int i, double gap, string face, FramePosing.Extra x)
        {
            var root = h.Bones.root;
            // Up on the stretcher, or gone with it.
            root.position.Set(w.pos.x, Hills.Y(w.pos.x, w.pos.z) + (w.ride ?? w.up ?? 0), w.pos.z);
            root.rotation.Set(0, w.yaw, 0);
            var pose = w.ride is { } ride && ride != 0 ? w.cuffs == true ? EmsPose.Bound(EmsPose.ON_COT) : EmsPose.ON_COT : SkeletonRules.POSES["down"];
            if (w.down == true || w.body != null)
            {
                blend = null;
                now = null;
            }
            else
            {
                var want = string.IsNullOrEmpty(w.pose) ? null : SkeletonRules.POSES[w.pose];
                want ??= SkeletonRules.POSES["idle"];
                var way = w.pose == "seated" ? "sit" : w.pose != null && w.pose.StartsWith("lean", StringComparison.Ordinal) ? "lean" : "stand";
                if (now == null) (was, now, at) = (way, way, -9);
                if (now != way || f.t < at) (was, now, at) = (now, way, f.t);
                var since = f.t - at;
                // About a quarter of a second to the wanted pose, longer down onto a bench or off a wall; the first picture takes it at once.
                var k = blend != null && gap > 0 ? 1 - Math.Exp(-(since < 0.8 ? 6 : 14) * gap) : 1;
                var next = new List<double>(want.Count);
                for (var j = 0; j < want.Count; j++)
                {
                    var from = blend != null && j < blend.Count ? blend[j] : want[j];
                    next.Add(from + (want[j] - from) * k);
                }
                blend = next;
                pose = new List<double>(next);
                StageRules.OnTheWay(was, now, since, pose, string.IsNullOrEmpty(w.pose) || w.pose == "seated");
            }
            var other = new FramePosing.Other { pose = pose, limp = w.body, x = w.pos.x, z = w.pos.z, yaw = w.yaw, holding = w.down != true && w.pose == "holdPhone", face = face };
            FramePosing.Others(h, Sim.Others.WalkerWho(i), f, 401 + i, other, x);
        }
    }

    /// One firefighter's way from one thing they do to the next. One of these for each body.
    public sealed class FirefighterPosing
    {
        /// From one thing to the next in a quarter of a second, and how long a cough lasts.
        const double CHANGE_S = 0.25, COUGH_S = 1.7;
        string act;
        List<double> from, shown;
        double at;

        /// `coughed`: seconds since they began to cough (below 0: not). `sore`: the face of somebody hurt before, or null; `loud`: they are yelling; `holds`: something is in their hand.
        public void Pose(IPosed h, FrameFireCrewMen m, TypesFrame f, double coughed, bool loud, string sore, Seen heard, FramePosing.Extra x, bool holds = false)
        {
            var root = h.Bones.root;
            var i = (int)m.i;
            var who = Sim.Others.FireWho(m.i);
            root.position.Set(m.x, Hills.Y(m.x, m.z) + (m.ride ?? 0), m.z);
            root.rotation.Set(0, m.yaw, 0);
            var rides = m.ride is { } r && r != 0;
            var pose = new List<double>(rides ? EmsPose.ON_COT : FireCrewPose.CrewPose(m.act, m.@for, m.i));
            if (act == null) (act, from, at, shown) = (m.act, pose, -9, pose);
            if (act != m.act)
            {
                var fresh = m.@for < 0.5 && m.body == null && !rides && f.t >= at;
                (act, from, at) = (m.act, shown, fresh ? f.t - m.@for : -9);
            }
            var into = (f.t - at) / CHANGE_S;
            if (into >= 0 && into < 1)
            {
                var k = into * into * (3 - 2 * into);
                for (var n = 0; n < pose.Count; n++) pose[n] = from[n] + (pose[n] - from[n]) * k;
            }
            shown = new List<double>(pose);
            var choking = coughed >= 0 && coughed < COUGH_S;
            // A Real Call: the rules leave faces and gestures to the video, so only the cough and the yell show.
            var plain = f.acting?[who] == null;
            if (choking && plain) Beats.LayBeat(pose, "cough", coughed, new Lay { arms = m.act == "stand" ? "both" : "none", size = 1.25 });
            var face = m.act == "down" ? sore ?? "out" : m.body != null || plain && (m.act == "panic" || loud || choking) ? "pain" : sore;
            x.eyes = 1.4;
            x.look = null;
            FramePosing.Others(h, who, f, 501 + i, new FramePosing.Other
            {
                pose = pose, limp = m.body, x = m.x, z = m.z, yaw = m.yaw, face = face, armsHeld = m.act != "stand" && m.act != "run", carries = holds,
                heard = m.act == "stand" || m.act == "walk" ? heard : null,
            }, x);
            root.position.y += m.y ?? 0;
        }
    }

    public static class CrewPosing
    {
        /// Hands on the patient or the gurney. Then their eyes are on it too, unless they are the one talking.
        public static bool Busy(FrameEmsMedics m)
        {
            var idle = SkeletonRules.POSES["idle"];
            bool Away(int n) => Math.Abs((n < m.pose.Count ? m.pose[n] : 0) - idle[n]) > 0.3;
            return m.down != true && (Away(PoseKey.ShLx) || Away(PoseKey.ShRx));
        }

        public static void Medic(IPosed h, FrameEmsMedics m, TypesFrame f, int i, string face, FramePosing.Extra x)
        {
            h.Bones.root.position.Set(m.pos.x, Hills.Y(m.pos.x, m.pos.z) + (m.up ?? 0), m.pos.z);
            h.Bones.root.rotation.Set(0, m.yaw, 0);
            x.eyes = 1.4;
            FramePosing.Others(h, Sim.Others.MedicWho(i), f, 301 + i, new FramePosing.Other
            {
                pose = m.pose, limp = m.body, x = m.pos.x, z = m.pos.z, yaw = m.yaw, armsHeld = Busy(m), carries = !string.IsNullOrEmpty(m.item), face = face,
            }, x);
        }

        /// The dog's handler.
        public static void Handler(IPosed h, FrameK9Handler m, TypesFrame f, string face, FramePosing.Extra x)
        {
            h.Bones.root.position.Set(m.pos.x, Hills.Y(m.pos.x, m.pos.z), m.pos.z);
            h.Bones.root.rotation.Set(0, m.yaw, 0);
            var down = m.down == true;
            x.eyes = 1.4;
            FramePosing.Others(h, Sim.Others.HANDLER, f, 351, new FramePosing.Other
            {
                pose = SkeletonRules.POSES[down ? "down" : !string.IsNullOrEmpty(m.pose) ? m.pose : !string.IsNullOrEmpty(m.item) ? "snack" : "idle"],
                limp = m.body, x = m.pos.x, z = m.pos.z, yaw = m.yaw, carries = !down && !string.IsNullOrEmpty(m.item), face = face,
            }, x);
        }

        /// Somebody driving past sits this far to the left of and ahead of the middle of the car.
        const double SEAT_X = 0.42, SEAT_Z = 0.15;

        /// `y`: how high the car stands there.
        public static void Motorist(IPosed h, FrameCars c, double y, double t)
        {
            double s = Math.Sin(c.yaw), k = Math.Cos(c.yaw);
            // The man in the rail truck lifts a hand as he goes by.
            h.ApplyPose(SkeletonRules.POSES[c.hirail == true ? "sitHand" : "sit"]);
            h.Bones.root.position.Set(c.pos.x + SEAT_X * k + SEAT_Z * s, y, c.pos.z - SEAT_X * s + SEAT_Z * k);
            h.Bones.root.rotation.Set(0, c.yaw, 0);
            // His hand is out of the window.
            h.FitRoof(t, true, c.hirail == true ? (SeatRoom.Seat?)null : SeatRoom.Seat.Driver, c.yaw);
        }
    }

    /// The officers as anybody else sees them: how they stand and what their arms do. One of these for the whole scene.
    public sealed class OfficerPosing
    {
        readonly LiftCrew lifting = new LiftCrew();
        readonly Dictionary<int, OfficerAct> acts = new Dictionary<int, OfficerAct>();
        readonly Dictionary<int, XZ> stood = new Dictionary<int, XZ>();

        /// Every event as it happens: who begins to lift something.
        public void Note(SimEvent e) => lifting.Note(e, i => stood.TryGetValue(i, out var at) ? at : null);
        /// What officer `i` begins to do with their arms.
        public void Act(int i, OfficerAct act) 
        {
            if (act == null) return;
            act.run = act.fists && acts.TryGetValue(i, out var last) && last.fists && act.t - last.t < last.Long;
            acts[i] = act;
        }

        /// Which way the last one posed on foot faces.
        public double Yaw { get; private set; }

        public static bool Up(OfficerFrame o) => o.alive && o.lying != true;

        /// What they hold up for somebody to see, or null.
        /// What they have hold of but not on yet, or null.
        public string NotYet(int i, double t) => acts.TryGetValue(i, out var arm) && arm.kind == "wear" && t >= arm.t && t - arm.t < SuitUpMoves.ON ? arm.piece : null;
        public string Shown(int i, OfficerFrame o, double t) =>
            Up(o) && acts.TryGetValue(i, out var arm) && arm.holds != null && t - arm.t < arm.Long ? arm.holds : null;

        /// `h` already stands where the officer is. In a car seat: call `Update` on them as well, and nothing else here moves them.
        public void Pose(IPosed h, int i, OfficerFrame o, TypesFrame f, IReadOnlyList<Door> doors, FramePosing.Extra x)
        {
            var root = h.Bones.root;
            if (o.seated == true)
            {
                // Only whoever is on the left has a wheel to hold.
                var turn = root.rotation.y;
                var across = 0.0;
                if (f.cars != null)
                    foreach (var c in f.cars)
                    {
                        double dx = o.pos.x - c.pos.x, dz = o.pos.z - c.pos.z;
                        if (Math.Sqrt(dx * dx + dz * dz) >= 1.7) continue;
                        across = dx * Math.Cos(turn) - dz * Math.Sin(turn);
                        break;
                    }
                h.ApplyPose(SkeletonRules.POSES[across < 0 ? "ride" : "sit"]);
                h.FitRoof(f.t, true, across < 0 ? SeatRoom.Seat.Beside : SeatRoom.Seat.Driver, turn);
                return;
            }
            var who = Sim.Others.OfficerWho(i);
            var up = Up(o);
            stood[i] = new XZ { x = o.pos.x, z = o.pos.z };
            var has = up && o.weapon == 0 ? lifting.Place(i, stood[i], f.t, doors, f.lifted, LiftCrew.LastMoved(f.pieces)) : null;
            // Has hold of somebody, to put the cuffs on: drawn right behind them, bent down to their hands.
            var on = up && has == null ? Holds.At(i, f) : null;
            if (has is { } p) (root.position.x, root.position.z) = (p.x, p.z);
            else if (on is { } q) (root.position.x, root.position.z) = (q.x, q.z);
            var flying = up && f.fpv != null && FpvRules.FpvPilot(f.fpv, i) ? f.fpv : null;
            var hose = false;
            if (up && f.fireCrew?.held != null)
                foreach (var held in f.fireCrew.held) hose |= held.oi == i;
            var bottle = up && o.bottle == true;
            acts.TryGetValue(i, out var arm);
            // Their own gesture says it better than the plain arm for "pointing" and "open hand".
            if (arm != null && f.acting?[who] != null && (arm.kind == "point" || arm.kind == "palm")) arm = null;
            List<double> pose;
            if (flying != null) pose = FpvPoses.FpvPilotPose(flying.phase == "open" ? f.t - flying.at : 99, f.t);
            else if (hose) pose = FireCrewPose.CrewPose("hose", f.t, i);
            else if (bottle) pose = FireCrewPose.CrewPose("extinguish", f.t, i);
            else if (!up) pose = SkeletonRules.POSES["down"];
            else if (has is { } lift) pose = new List<double>(LiftCrew.LiftPose(FramePosing.Officer(o), lift.w, f.t, i));
            else if (on is { } hold) pose = Holds.BentTo(FramePosing.Officer(new OfficerFrame(o) { aimBlend = 0, crouch = false }), hold);
            else pose = OfficerAct.Lay(FramePosing.Officer(o), arm, f.t);
            // A riot shield is held up in front, unless that arm is needed for something else.
            var guard = up && has == null && on == null && flying == null && !hose && !bottle && arm == null && o.weapon != 4 && o.wear?.Contains("riotShield") == true;
            if (guard) pose = new List<double>(pose) { [PoseKey.ShLx] = -0.75, [PoseKey.ShLz] = 0.25, [PoseKey.ElL] = -1.0 };
            // The big can is worked from the chest, not along the eye: both hands stay below the gas mask.
            if (up && o.weapon == 3 && has == null && on == null && arm == null && Items.RiotGear.HasFogger(o.wear))
                pose = new List<double>(pose) { [PoseKey.ShRx] = pose[PoseKey.ShRx] + 0.5 * o.aimBlend, [PoseKey.ElR] = pose[PoseKey.ElR] - 0.12 * o.aimBlend, [PoseKey.ShLx] = pose[PoseKey.ShLx] + (guard ? 0 : 0.42 * o.aimBlend) };
            x.eyes = null;
            Yaw = has is { } l ? o.yaw + Math.PI + SharedMath.WrapAngle(l.yaw - o.yaw - Math.PI) * l.w : (on?.yaw ?? o.yaw) + Math.PI;
            FramePosing.Others(h, who, f, 501 + i, new FramePosing.Other
            {
                pose = pose, limp = o.body, x = has?.x ?? on?.x ?? o.pos.x, z = has?.z ?? on?.z ?? o.pos.z,
                yaw = Yaw,
                armsHeld = up && (guard || o.weapon != 0 || hose || bottle || has != null || on != null),
                clasp = flying != null, face = up ? null : o.lying == true ? "pain" : "out",
            }, x);
            if (on != null) Holds.Mate(i, h);
            else if (up) Holds.Hauled(i, h, f, o.weapon == 1 || o.weapon == 2);
        }
    }
}
