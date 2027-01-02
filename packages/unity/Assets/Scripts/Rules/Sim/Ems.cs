// From packages/sim/src/ems.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class EmsCall
    {
        public double calledAt;
        public double dueAt;
        public string phase;
        /// <summary>When the current phase began.</summary>
        public double since;
        /// <summary>The road in, worked out once (null: the crew walks in). Missing until planned.</summary>
        public Lane lane;
        public bool? laneKnown;
        /// <summary>0 is in charge of the patient; 1 drives, and has the stretcher.</summary>
        public List<Medic> medics;
        /// <summary>`up`: how far its wheels are off the ground. `deck`: how high the mattress is above them. `tilt`: stood on its foot end this far, till `stay` at least.</summary>
        public EmsCallGurney gurney;
        /// <summary>Medic 1 has hold of the stretcher: it goes where they go.</summary>
        public bool grip;
        /// <summary>Who they are seeing to: 'driver' (the main suspect), 'extra1', a civilian's id, 'walker:3'...</summary>
        public string patient;
        public string outcome;
        /// <summary>The patient is in their hands or on the stretcher: they move them, and nothing else does.</summary>
        public bool held;
        /// <summary>How far off the ground they hold them (m).</summary>
        public double lifted;
        /// <summary>Everyone they are done with, and everyone an ambulance has taken off this call.</summary>
        public List<string> seen;
        public List<string> taken;
        /// <summary>The dead, under a sheet.</summary>
        public List<string> covered;
        /// <summary>What has happened with this patient so far (see `Step.until`).</summary>
        public List<string> done;
        /// <summary>The open bag on the ground, and what is on the patient.</summary>
        public FrameEmsKit kit;
        public FrameEmsOn on;
        /// <summary>Where the crew goes back to: behind the ambulance, or the way they walked in.</summary>
        public Vec3 @base;
        /// <summary>Waiting back for the scene to be made safe (and told dispatch so).</summary>
        public bool staged;
        /// <summary>Times the first one could not get by, and went again.</summary>
        public double? squeezed;
        /// <summary>Where the patient was when they planned their way over, and where each of them goes.</summary>
        public Vec3 plannedAt;
        /// <summary>When the medic last had to pick another place to kneel.</summary>
        public double? replanned;
        public Stations plan;
        /// <summary>How far medic 1 is with the back of the ambulance, or both are with the lift, and since when.</summary>
        public double part;
        public double partAt;
        /// <summary>Where the patient and the two of them were as they took hold.</summary>
        /// <summary>`was`: how the patient lay until then, if that has to be straightened out.</summary>
        public EmsCallLift lift;
        /// <summary>Medic 1 has the stretcher out.</summary>
        public bool @out;
        /// <summary>Which side medic 1 steps out to, clear of the back of the ambulance, for the other one to get in.</summary>
        public double? clear;
        /// <summary>Told the officer the door is locked.</summary>
        public bool knocked;
        /// <summary>Held up by a locked door just now.</summary>
        public bool barred;
        /// <summary>Dispatch has been asked for another one while this one was pulling away.</summary>
        public bool? again;
        /// <summary>Somebody else has been driving their ambulance about since then; and they have given up on it.</summary>
        public double? strayAt;
        public bool? onFoot;
        /// <summary>Where they walk out, once they are on their way there.</summary>
        public Vec3 exit;
        /// <summary>Their ambulance blew up under them (see `emsBoom.ts`): when, and which line they have about it.</summary>
        public EmsCallBlown blown;
    }

    public sealed partial class EmsCallGurney
    {
        public Vec3 pos;
        public double yaw;
        public bool visible;
        public double up;
        public double deck;
        public double? tilt;
        public double? stay;
        public bool? said;
    }

    public sealed partial class EmsCallLift
    {
        public Vec3 from;
        public Vec3 a;
        public Vec3 b;
        public IEmsCallLiftWas was;
    }

    public sealed partial class EmsCallLiftWas
    {
        public double yaw;
        public List<double> pose;
    }

    public sealed partial class EmsCallBlown
    {
        public double at;
        public double say;
        public bool? said;
    }

    public static class Ems
    {
        public const string MEDIC_NAME = "Medic 7";

        /// <summary>Id of the ambulance in `world.cars`.</summary>
        public const string AMBULANCE = "ambulance";

        /// <summary>Seconds from the radio call to the ambulance pulling up.</summary>
        public const double EMS_ETA = 14;

        internal const double DRIVE_SPEED = 11;

        internal const double BRAKE_DECEL = 5;

        /// <summary>The most people one ambulance sees to before it leaves.</summary>
        internal const double MOST = 4;

        /// <summary>The radio call: send an ambulance (or say it's already coming).</summary>
        public static void RequestEms(World world, bool quiet = false)
        {
            var e = world.ems;
            if (quiet)
            {
                if (e == null) SendOne(world);
                return;
            }
            if (e != null)
            {
                if (e.phase == "enRoute" || e.phase == "driving")
                {
                    var left = Math.Max(5, Js.Round((e.dueAt - world.t) / 5) * 5);
                    MissionRules.Radio(
                        world,
                        $"Copy, Unit 12. {MEDIC_NAME} is still en route, about {Js.Str(left)} seconds out."
                    );
                }
                else if (e.blown != null && e.phase != "gone" && e.again != true)
                {
                    MissionRules.Radio(
                        world,
                        "Copy, Unit 12. Sending the other ambulance. There are two. There were two."
                    );
                    e.again = true;
                }
                else if (e.again == true) MissionRules.Radio(world, "Copy, Unit 12. Another unit is already starting.");
                else if (e.phase == "leaving" || e.phase == "gone")
                    MissionRules.Radio(world, $"Copy, Unit 12. {MEDIC_NAME} has cleared. Starting another unit.");
                else MissionRules.Radio(world, $"Unit 12, {MEDIC_NAME} is on scene with you.");
                // This one drives off first: it is still in the road.
                if (e.phase == "leaving") e.again = true;
                if (e.phase != "gone") return;
            }
            SendOne(world);
            if (e == null) MissionRules.Radio(world, $"Copy, Unit 12. {MEDIC_NAME} is en route to you.");
        }

        internal static void SendOne(World world)
        {
            var e = world.ems;
            world.ems = new EmsCall {
                calledAt = world.t,
                dueAt = world.t + EMS_ETA,
                phase = "enRoute",
                since = world.t,
                medics = new List<Medic>(),
                gurney = new EmsCallGurney {
                    pos = new Vec3 { x = 0, y = 0, z = 0 },
                    yaw = 0,
                    visible = false,
                    up = 0,
                    deck = EmsCare.DECK_LOW,
                },
                grip = false,
                patient = null,
                outcome = null,
                held = false,
                lifted = 0,
                seen = e?.seen ?? new List<string>(),
                taken = e?.taken ?? new List<string>(),
                covered = e?.covered ?? new List<string>(),
                done = new List<string>(),
                @base = new Vec3 { x = 0, y = 0, z = 0 },
                staged = false,
                plannedAt = null,
                plan = null,
                part = 0,
                partAt = world.t,
                lift = null,
                @out = false,
                knocked = false,
            };
        }

        /// <summary>One tick of the ambulance and its crew.</summary>
        public static void UpdateEms(World world)
        {
            var e = world.ems;
            if (e == null || e.phase == "gone") return;
            var theirs = world.cars.Find(c => c.id == AMBULANCE);
            if (theirs?.loading == true)
            {
                if (theirs.seats[0] >= 0 && Js.Truthy(theirs.input?.throttle) && !e.done.Contains("whoa"))
                {
                    e.done.Add("whoa");
                    EmsCare.MedicSay(world, "Whoa, whoa, whoa! The doors are open!");
                }
                theirs.loading = null;
            }
            if (theirs != null) EmsDoors.LetFall(theirs, e.medics);
            // Shoved, punched, clipped by a car or sprayed: whatever they had hold of, they let go of it.
            var off = e.medics.Filter(
                (m, i) => !m.gone
                && m.seat == null
                && m.down != true
                && CarHit.Reeling(world, $"medic:{Js.Str(i)}")
            );
            foreach (var m in off.Each()) LetGoOfAll(world, m);
            if (e.medics.Exists(m => m.down == true))
            {
                HelpPartner(world, e, theirs);
                return;
            }
            if (off.Count != 0)
            {
                // The other one waits until they are steady again; nothing is loaded or driven off meanwhile.
                EmsVan.RollOut(e, theirs);
                if (e.held && Js.Truthy(e.patient) && e.gurney.visible) OnCot(world, e);
                foreach (var m in e.medics.Each())
                {
                    if (m.seat != null) EmsVan.Ride(world, theirs, m);
                    else if (!m.gone && !EmsVan.Hopping(world, m)) EmsCrew.Animate(world, m, false);
                }
                return;
            }
            if (e.onFoot != true && theirs != null) Stolen(world, e, theirs);
            var car = e.onFoot == true ? null : theirs;
            var a = e.medics.At(0);
            var b = e.medics.At(1);
            var stood = a != null ? new Vec3(a.pos) : null;
            switch (e.phase)
            {
                case "enRoute":
                    Arrive(world, e);
                    break;
                case "driving":
                    Drive(world, e, car);
                    break;
                case "approach":
                    Approach(world, e, car);
                    break;
                case "treat":
                    Treat(world, e);
                    break;
                case "load":
                    Load(world, e, car);
                    break;
                case "wheel":
                    Wheel(world, e, car);
                    break;
                case "board":
                    if (car == null) WalkOff(world, e);
                    else if (EmsVan.LoadUp(world, e, car, a, b)) SetOff(world, e, car);
                    break;
                case "leaving":
                    Leave(world, e, car);
                    break;
            }
            // Off this call once the doors are shut on them, and not before: on the stretcher and off the call at once,
            // they were lifted twice on a level with hills, and floated along 74 cm above it (Eric, Dec 24).
            if (e.done.Contains("took") && Js.Truthy(e.patient) && !e.taken.Contains(e.patient)) e.taken.Add(e.patient);
            var was = e.medics.At(1) != null ? new StandUpWas {
                pos = new Vec3(e.medics[1].pos),
                yaw = e.medics[1].yaw,
            } : null;
            var were = e.medics.ConvertAll(m => new Vec3(m.pos));
            foreach (var m in e.medics.Each())
            {
                if (EmsVan.Hopping(world, m)) continue;
                else if (m.seat != null) EmsVan.Ride(world, car, m);
                else if (!m.gone && m.busy != true) EmsCrew.Animate(world, m, e.grip && m == e.medics.At(1));
                else if (!m.gone && m.todo.Count != 0)
                    EmsCrew.Settle(m, EmsPose.OverCuffs(world, e, m, EmsPose.MedicPose(m.act, world.t - m.since)), m.act == "cpr" ? 18 : 10);
            }
            var pusher = e.medics.At(1);
            var go = pusher != null && e.phase == "wheel" && e.grip && EmsCrew.PressOn(world, pusher);
            if (pusher != null
                && was != null
                && !go
                && e.grip
                && e.@out
                && pusher.busy != true
                && pusher.seat == null
                && !pusher.gone
                && e.phase != "board"
                && !(pusher.cot?.way != null
                && pusher.cot.goal == pusher.goal))
                EmsCrew.SteerCot(world, pusher, was, e.gurney.tilt ?? 0);
            if (pusher != null && was != null && e.gurney.visible) CotPath.StandUp(world, pusher, was);
            if (Js.Truthy(e.gurney.tilt) && e.held && e.gurney.said != true)
            {
                e.gurney.said = true;
                EmsCare.MedicSay(world, CotPath.STAND_UP_LINE);
            }
            if (pusher != null) EmsVan.Follow(e, pusher, car);
            // Their partner is in the way of it as it swings: they hold it there until they have stepped clear.
            // Nor is it pushed into the partner's back: from there it is near enough (Eric, Dec 24: they stood in each other).
            double Nose(Vec3 p) => SharedMath.Dist2d(p, e.medics[0].pos);
            // Only for one in front of them: side by side, both waited for the other and nobody got anywhere.
            bool Front(Vec3 p, double yaw)
            {
                var o = e.medics[0].pos;
                return (o.x - p.x) * V8.Sin(yaw) + (o.z - p.z) * V8.Cos(yaw) > 0.7 * Nose(p);
            }
            var into = was != null && Nose(e.medics[1].pos) < 0.6 && Nose(e.medics[1].pos) < Nose(was.pos) && Front(
                was.pos,
                was.yaw
            );
            if (was != null
                && !go
                && e.grip
                && (e.medics[1].goal?.moved.stuck ?? 0) < 3
                && world.t - (e.medics[1].goal?.at ?? world.t) < WAIT_PAST_S
                && !e.medics[0].gone
                && e.medics[0].seat == null
                && (into
                || e.phase != "load"
                && e.phase != "board"
                && EmsCrew.InGurney(e.medics[0].pos, e.gurney)))
            {
                e.medics[1].Assign(was);
                // In a narrow aisle neither gets by: back a little with it, to let them out.
                var back = EmsCrew.Ahead(was.pos, was.yaw, -0.8 * Types.DT);
                var roomy = EmsCrew.Standable(world, back)
                && world.cars.TrueForAll(q => EmsCrew.Clearance(q, back) > 0.25);
                if (!into
                    && roomy
                    && EmsCrew.CotIn(world, EmsCrew.Ahead(back, was.yaw, EmsCrew.GURNEY_REACH), was.yaw) < 0.02)
                    e.medics[1].pos = back;
                EmsVan.Follow(e, e.medics[1], car);
            }
            // Both sent to the same corner of a tight room, they stood inside each other (Eric, Dec 24).
            var m0 = e.medics.At(0);
            var m1 = e.medics.At(1);
            if (m0 != null
                && m1 != null
                && !e.grip
                && e.lift == null
                && new List<Medic> { m0, m1 }.TrueForAll(
                    m => !m.gone
                    && m.seat == null
                    && m.down != true
                    && !Js.Truthy(m.up)
                    && m.busy != true
                ))
                PersonalSpace.MakeRoom(world, m0.pos, m1.pos, 0.6);
            // One close behind the other, against a rail or a wall: the second one round, or back.
            // (Only the free one while the other has the stretcher: that one goes where it goes.)
            if (m0 != null
                && m1 != null
                && !go
                && e.lift == null
                && new List<Medic> { m0, m1 }.TrueForAll(
                    m => !m.gone
                    && m.seat == null
                    && m.down != true
                    && !Js.Truthy(m.up)
                    && m.busy != true
                ))
                EmsCrew.StepRound(world, m0.pos, m1.pos, PASSING);
            // Nor does the free one walk on into the one with the stretcher: a step behind, till there is room.
            if (m0 != null
                && m1 != null
                && stood != null
                && !go
                && e.grip
                && e.lift == null
                && m0.seat == null
                && m0.busy != true)
            {
                var near = SharedMath.Dist2d(m0.pos, m1.pos);
                if (near < 0.55 && near < SharedMath.Dist2d(stood, m1.pos) && !Front(m1.pos, m1.yaw))
                    m0.pos.Assign(stood);
            }
            if (e.held && Js.Truthy(e.patient) && e.lift == null && e.gurney.visible) OnCot(world, e);
            OffPatient(world, e);
            if (!go) RoundPeople(world, e);
            // Nobody walks through the stretcher (Eric, Dec 23: "why is the medic in the bed").
            if (e.gurney.visible)
            {
                e.medics.ForAll(
                    (m, i) =>
                    {
                        if (m.gone || m.seat != null || m.busy == true || i == 1 && e.grip) return;
                        if (m.act != "walk" && m.act != "stand" && m.act != "drip") return;
                        EmsCrew.BesideGurney(world, m, e.gurney);
                        // On top of their own walking it would be a leap.
                        var dx = m.pos.x - were[(int)i].x;
                        var dz = m.pos.z - were[(int)i].z;
                        var over = V8.Hypot(dx, dz) / (QUICK_STEP * Types.DT);
                        if (over > 1 && m.hop == null)
                            m.pos = new Vec3 { x = were[(int)i].x + dx / over, y = 0, z = were[(int)i].z + dz / over };
                        // No room to get out of its way: he waits rather than walk on into it.
                        if (i == 0
                            && stood != null
                            && EmsCrew.CotDepth(m.pos, e.gurney) > Math.Max(0, EmsCrew.CotDepth(stood, e.gurney)))
                            m.pos.Assign(stood);
                        VehicleRules.CollideCars(world, m.pos, 0.2);
                    }
                );
            }
        }

        /// <summary>
        /// Seconds the stretcher waits for the other medic to get out from in front of it. Shuffling back and forth
        /// counts as getting somewhere, so looks alone never ran out: they stood there for good between two posts.
        /// </summary>
        internal const double WAIT_PAST_S = 12;

        /// <summary>Round whoever is standing in the way, not through them. The patient is theirs to get close to.</summary>
        internal const double PASSING = 0.45;

        internal static void RoundPeople(World world, EmsCall e)
        {
            var people = CarHit.OnFoot(world).FindAll(p => p.kind != "medic");
            var patient = Js.Truthy(e.patient) ? EmsPatient.PatientPos(world, e.patient) : null;
            foreach (var m in e.medics.Each())
            {
                if (m.gone || m.seat != null || Js.Truthy(m.up) || m.down == true || m.busy == true) continue;
                foreach (var p in people.Each()) if (p.pos != patient) EmsCrew.StepRound(world, m.pos, p.pos, PASSING);
            }
        }

        /// <summary>Beside whoever is on the ground, never on top of them: sent somewhere they could not get to, they were.</summary>
        internal const double BESIDE = 0.5;

        internal static void OffPatient(World world, EmsCall e)
        {
            if (e.held
                || !Js.Truthy(e.patient)
                || e.phase != "treat"
                && e.phase != "approach"
                || !EmsPatient.Lying(world, e.patient))
                return;
            var p = EmsPatient.PatientPos(world, e.patient);
            foreach (var m in e.medics.Each())
            {
                if (m.gone || m.seat != null || Js.Truthy(m.up) || m.down == true || m.busy == true) continue;
                var d = SharedMath.Dist2d(m.pos, p);
                if (d >= BESIDE) continue;
                var yaw = d > 0.01 ? EmsCrew.Towards(p, m.pos) : e.gurney.yaw;
                var by = new List<double> {
                    0,
                    0.7,
                    -0.7,
                    1.4,
                    -1.4,
                    2.1,
                    -2.1,
                    Math.PI,
                }.ConvertAll(r => EmsCrew.Ahead(p, yaw + r, BESIDE + 0.05));
                var to = by.Find(
                    q => EmsCrew.Standable(world, q)
                    && world.cars.TrueForAll(c => EmsCrew.Clearance(c, q) > 0.2)
                );
                if (to == null) continue;
                var far = SharedMath.Dist2d(m.pos, to);
                var k = Math.Min(1, 2 * Types.DT / Math.Max(far, 0.001));
                m.pos.x += (to.x - m.pos.x) * k;
                m.pos.z += (to.z - m.pos.z) * k;
            }
        }

        /// <summary>Whoever is on the stretcher goes where it goes.</summary>
        internal static void OnCot(World world, EmsCall e)
        {
            var g = e.gurney;
            var a = g.tilt ?? 0;
            if (!Js.Truthy(a))
            {
                EmsPatient.LayOn(
                    world,
                    e.patient,
                    g.pos,
                    g.up + g.deck,
                    SharedMath.WrapAngle(g.yaw + Math.PI),
                    EmsPatient.Lying(world, e.patient, EmsPose.ON_COT)
                );
                return;
            }
            // Stood up with it: turned about its foot wheels, belts and all.
            var pose = EmsPatient.Lying(world, e.patient, EmsPose.ON_COT).Slice();
            pose[1] += a;
            var r = g.deck + SkeletonRules.HipHeight(EmsPose.ON_COT[0]) * SkeletonRules.BODY_SCALE;
            var at = EmsCrew.Ahead(g.pos, g.yaw, (0.22 - r) * V8.Sin(a));
            var up = EmsCrew.CotLift(g.deck, a) + r * V8.Cos(a) - SkeletonRules.HipHeight(
                EmsPose.ON_COT[0]
            ) * SkeletonRules.BODY_SCALE;
            EmsPatient.LayOn(world, e.patient, at, up, SharedMath.WrapAngle(g.yaw + Math.PI), pose);
        }

        internal static void SetPhase(World world, EmsCall e, string phase, double part = 0)
        {
            e.phase = phase;
            e.since = world.t;
            e.part = part;
            e.partAt = world.t;
        }

        // ---------------------------------------------------------------- arriving
        /// <summary>The road in for the ambulance. A backup car still driving up counts as parked where it is going to stop.</summary>
        internal static Lane PlanIn(World world, Vec3 target)
        {
            var car = world.cars.Find(c => c.id == Backup.BACKUP_CAR);
            var stop = world.officers.Find(o => o.ai?.phase == "driving")?.ai?.stop;
            var at = car?.pos;
            if (car != null && stop != null) car.pos = new Vec3(stop);
            var lane = Backup.PlanLane(
                world,
                target,
                VehicleRules.AMBULANCE_HALF
            ) ?? Backup.PlanLane(world, null, VehicleRules.AMBULANCE_HALF);
            if (car != null && at != null) car.pos = at;
            return lane;
        }

        internal static void Arrive(World world, EmsCall e)
        {
            if (world.mission.ended) return;
            var target = EmsPatient.PatientPos(world, EmsPatient.PickPatient(world, e.seen));
            // Pull up as near the patient as a straight run allows (playtest: the crew parked 20 m off and
            // took ages on foot); else behind your car, like backup.
            if (e.laneKnown != true)
            {
                e.lane = PlanIn(world, target);
                e.laneKnown = true;
            }
            var travel = e.lane != null ? e.lane.length / (DRIVE_SPEED * 0.8) + 2 : 0;
            if (world.t < e.dueAt - travel) return;
            // Sent with the first shot, before anybody was hurt or backup had parked: looked at again as it sets off.
            if (e.lane != null && world.t - e.calledAt > 1) e.lane = PlanIn(world, target) ?? e.lane;
            var lane = e.lane;
            // One an officer drove off in keeps its place in the world, under another name.
            var old = world.cars.Find(c => c.id == AMBULANCE);
            if (old != null) old.id = $"{AMBULANCE}:{Js.Str(Js.Round(e.calledAt * 30))}";
            if (lane != null)
            {
                var car = VehicleRules.NewCar(AMBULANCE, lane.start, lane.yaw, false);
                car.ambulance = true;
                car.crewed = true;
                car.half = new XZ(VehicleRules.AMBULANCE_HALF);
                car.lights = true;
                car.siren = true;
                car.color = 0xeeeeea;
                world.cars.Add(car);
                e.medics = new List<Medic> { EmsCrew.NewMedic(car.pos, car.yaw), EmsCrew.NewMedic(car.pos, car.yaw) };
                EmsVan.Seat(world, car, e.medics[0], "side");
                EmsVan.Seat(world, car, e.medics[1], "wheel");
                foreach (var m in e.medics.Each())
                {
                    m.hop = null;
                    EmsVan.Ride(world, car, m);
                }
                SetPhase(world, e, "driving");
                return;
            }
            // No road to the door: the crew walks in from the way into the building, pushing the stretcher.
            var at = Backup.WalkInPoint(world, target);
            e.@base = new Vec3(at);
            // Facing the way they are going, with room in front for the stretcher.
            var first = Nav.FindPath(world.level, at, target)?.Find(p => SharedMath.Dist2d(at, p) > 0.8) ?? target;
            var go = EmsCrew.Towards(at, first);
            var turns = Js.Range<double>(
                17,
                (_, i) => (Js.Truthy(i % 2) ? 1 : -1) * Math.Ceiling(i / 2) * (Math.PI / 8)
            );
            var yaw = go + (turns.First(
                r => EmsPatient.CotFits(world, EmsCrew.Ahead(at, go + r, EmsCrew.GURNEY_REACH), go + r)
            ) ?? 0);
            // The one who treats goes in front: in a hallway there is no getting past the stretcher.
            var front = EmsCrew.Ahead(at, yaw, EmsCrew.GURNEY_REACH + 1.35);
            e.medics = new List<Medic> {
                EmsCrew.NewMedic(Nav.Walkable(world.level, at, front) ? front : EmsCrew.SideStep(at, yaw, 0.8), yaw),
                EmsCrew.NewMedic(at, yaw),
            };
            e.gurney = new EmsCallGurney {
                pos = EmsCrew.Ahead(at, yaw, EmsCrew.GURNEY_REACH),
                yaw = yaw,
                visible = true,
                up = 0,
                deck = EmsCare.DECK_HIGH,
            };
            e.grip = true;
            e.@out = true;
            OnScene(world, e);
        }

        internal static void Drive(World world, EmsCall e, Vehicle car)
        {
            var lane = e.lane;
            if (car == null || lane == null)
            {
                SetPhase(world, e, "gone");
                return;
            }
            var fx = V8.Sin(car.yaw);
            var fz = V8.Cos(car.yaw);
            var left = (lane.stop.x - car.pos.x) * fx + (lane.stop.z - car.pos.z) * fz;
            // Anyone who walks into the road ahead: it brakes and waits for them, like any other car.
            var body = EmsPatient.ClearOfBodies(world, car, 1) - 0.6;
            var room = Math.Min(Math.Min(left, body), VehicleRules.ClearOfPeople(world, car, 1) - 1);
            var want = room > 0.3 ? Math.Min(DRIVE_SPEED, Math.Sqrt(2 * BRAKE_DECEL * room)) : 0;
            var throttle = Math.Max(-1, Math.Min(1, (want - car.speed) * 0.7));
            if (want == 0 && car.speed > 0.2) throttle = -1;
            var stopped = Math.Min(left, body) <= 0.3 && Math.Abs(car.speed) < 0.3 || world.t - e.since > 25;
            car.input = new VehicleInput { throttle = stopped ? 0 : throttle, steer = 0 };
            if (!stopped) return;
            car.siren = false;
            car.speed = 0;
            car.crewed = null;
            e.@base = VehicleRules.CarPoint(car, new XZ { x = 0, z = EmsVan.AT_BACK });
            EmsVan.GetOut(world, car, e.medics[0], -1);
            EmsVan.GetOut(world, car, e.medics[1], 1);
            OnScene(world, e);
        }

        internal static void OnScene(World world, EmsCall e)
        {
            e.medics[0].bag = true;
            world.events.Add(new SimEvent { t = world.t, type = "emsArrived" });
            var who = EmsPatient.PickPatient(world, e.seen) ?? "driver";
            EmsCare.MedicSay(
                world,
                SharedPronouns.AboutPerson(world.rng.Pick(EmsCrew.ARRIVE), EmsPatient.SexOf(world, who))
            );
            SetPhase(world, e, "approach");
        }

        // ---------------------------------------------------------------- going over
        /// <summary>Medic 1, until there is something else for them to do: the stretcher out, and hold of it.</summary>
        internal static bool Fetch(World world, EmsCall e, Vehicle car)
        {
            var b = e.medics[1];
            // (Left where it is, when there was no getting by it.)
            if (e.@out) return Js.Truthy(e.squeezed) || EmsCare.TakeGurney(world, e, b);
            // Somebody has driven off in it with the stretcher inside.
            if (car == null || EmsVan.IsMoving(car)) return false;
            if (!EmsVan.Unload(world, e, car, b)) return false;
            e.@out = true;
            return true;
        }

        /// <summary>
        /// The one with the stretcher lets the other one by first, where it is going to stand in their way: in a small flat
        /// it was parked across the only way through, and the one who treats ran against it for twelve seconds.
        /// </summary>
        static bool AfterYou(World world, EmsCall e, Medic a, Medic b)
        {
            var far = SharedMath.Dist2d(b.pos, e.plan.push);
            if (a.path.Count == 0 || far < 0.7 || far > 3.5 || (a.goal?.moved.stuck ?? 0) > 1) return false;
            var cot = EmsCrew.Ahead(e.plan.push, e.plan.gurneyYaw, EmsCrew.GURNEY_REACH);
            var from = a.pos;
            foreach (var to in a.path)
            {
                if (EmsBeside.OffLine(cot, from, to) < 1 || EmsBeside.OffLine(e.plan.push, from, to) < 0.7) return true;
                from = to;
            }
            return false;
        }

        internal static void Approach(World world, EmsCall e, Vehicle car)
        {
            var a = e.medics.At(0);
            var b = e.medics.At(1);
            NoticeTheft(world, e, car);
            var ready = Fetch(world, e, car);
            if (!EmsPatient.SceneSafe(world))
            {
                // Stand off down the street until the officer has the scene under control.
                if (!e.staged)
                {
                    e.staged = true;
                    MissionRules.Radio(
                        world,
                        $"Unit 12, {MEDIC_NAME} is staging nearby. Advise when the scene is secure."
                    );
                }
                var p = EmsPatient.PatientPos(world, e.patient ?? EmsPatient.PickPatient(world, e.seen));
                e.plannedAt ??= new Vec3(p);
                var from = e.plannedAt;
                var far = SharedMath.Dist2d(e.@base, from) > 12
                    ? e.@base
                    : EmsCrew.Ahead(from, EmsCrew.Towards(from, e.@base), 12);
                EmsCrew.GoTo(
                    world,
                    a,
                    EmsCrew.SideStep(far, EmsCrew.Towards(far, from), 1.1),
                    EmsCrew.Towards(far, from)
                );
                if (ready) EmsCrew.GoTo(world, b, far, EmsCrew.Towards(far, from));
                return;
            }
            if (e.staged)
            {
                e.staged = false;
                e.plannedAt = null;
                e.since = world.t;
                EmsCare.MedicSay(world, "Okay, we are coming in.");
            }
            e.patient ??= EmsPatient.PickPatient(world, e.seen) ?? (world.opts.patrol == true ? null : "driver");
            // Called out on patrol, and nobody is hurt (any more).
            if (!Js.Truthy(e.patient))
            {
                if (e.seen.Count == 0) EmsCare.MedicSay(world, "Walking it off. Okay. Less paperwork.");
                Onward(world, e);
                return;
            }
            // Up again before anybody got to them, or never standing still: they are not chased round the block.
            if ((e.@out || e.part == 0) && (EmsPatient.UpAgain(world, e.patient) || world.t - e.since > 90))
            {
                if (e.seen.Count == 0) EmsCare.MedicSay(world, "Walking it off. Okay. Less paperwork.");
                Onward(world, e);
                return;
            }
            var p1 = EmsPatient.PatientPos(world, e.patient);
            // Or an officer has knelt down in the medic's place meanwhile: another one, a second at the soonest after the last.
            var taken = e.plan != null && !EmsBeside.NobodyKneels(world, e.plan.treat) && world.t - (e.replanned ?? -9) > 1;
            if (taken) e.replanned = world.t;
            if (e.plan == null || e.plannedAt == null || taken || SharedMath.Dist2d(e.plannedAt, p1) > 0.4)
            {
                e.plannedAt = new Vec3(p1);
                e.plan = EmsPatient.Stations(world, e);
            }
            var there = EmsCrew.GoTo(world, a, e.plan.treat, e.plan.treatFace, 40);
            if (ready && Js.Truthy(e.squeezed))
                EmsCrew.GoTo(world, b, EmsCrew.Ahead(e.plan.treat, e.plan.head, -0.75), e.plan.treatFace, 40);
            else if (ready && AfterYou(world, e, a, b)) (b.path, b.goal) = (new List<Vec3>(), null);
            else if (ready) EmsCrew.GoTo(world, b, e.plan.push, e.plan.gurneyYaw, 40);
            // A locked door in the way: they wait for the officer to open it.
            double locked = world.doors.IndexWhere(
                (st, i) => st.locked
                && e.medics.Exists(m => !Doors.DoorFar(world.level.doors[(int)i], m.pos, 1.2) && Doors.DoorDistance(world, i, m.pos) < 1.2)
            );
            if (locked >= 0)
            {
                foreach (var m in e.medics)
                {
                    if (m.goal != null) m.goal.at = world.t;
                    // (Standing there, not running on the spot against it.)
                    if (m.path.Count != 0 && Doors.DoorDistance(world, locked, m.pos) < 0.9 && Doors.ShutDoorCrossing(world, m.pos, m.path[0]) != null) m.path = new List<Vec3>();
                }
                e.barred = true;
                if (!e.knocked)
                {
                    e.knocked = true;
                    EmsCare.MedicSay(world, "Door's locked, officer. Can you get it open?");
                }
                return;
            }
            // It is open: on they go, by a fresh look at the way.
            if (e.barred)
            {
                e.barred = false;
                foreach (var m in e.medics) if (m.path.Count == 0) m.goal = null;
                return;
            }
            if (!there) return;
            // Pinned beside the stretcher in a narrow hallway: it is left there, and in they go. (Sent with every shot now,
            // they came to more hallways, and looked people over from four metres off. Dec 26.)
            if (SharedMath.Dist2d(a.pos, e.plan.treat) > 1 && (e.squeezed ?? 0) < 2 && e.@out)
            {
                e.squeezed = (e.squeezed ?? 0) + 1;
                e.grip = false;
                a.goal = null;
                return;
            }
            // The first one there starts: the stretcher can catch up.
            e.squeezed = null;
            SetPhaseOnly(world, e, "treat");
            e.outcome = EmsCare.Assess(world, e.patient);
            e.done = new List<string>();
            e.on = null;
            var part1 = EmsCare.CarePlan(world, e, e.patient, e.outcome);
            a.todo = part1[0];
            b.todo = part1[1];
            world.events.Add(new SimEvent { t = world.t, type = "emsTreat", patient = e.patient, outcome = e.outcome });
        }

        /// <summary>Like `setPhase`, with medic 1 still in the middle of something at the back of the ambulance.</summary>
        internal static void SetPhaseOnly(World world, EmsCall e, string phase)
        {
            e.phase = phase;
            e.since = world.t;
        }

        /// <summary>An officer has got in and driven off with it.</summary>
        internal static void NoticeTheft(World world, EmsCall e, Vehicle car)
        {
            if (car == null || car.seats[0] < 0 || !EmsVan.IsMoving(car) || e.done.Contains("theft")) return;
            e.done.Add("theft");
            EmsCare.MedicSay(world, "Hey! That's our ambulance!");
        }

        // ---------------------------------------------------------------- treating
        /// <summary>They got up, or were moved: nobody treats an empty patch of ground.</summary>
        internal static bool LostThem(World world, EmsCall e) =>
            EmsPatient.UpAgain(world, e.patient)
            || e.outcome == "transport"
            && EmsPatient.CivOf(world, e.patient) != null
            && !EmsPatient.Lying(world, e.patient)
            || e.plannedAt != null
            && SharedMath.Dist2d(e.plannedAt, EmsPatient.PatientPos(world, e.patient)) > 3;

        /// <summary>After them, if they are lying somewhere else now; else on to the next.</summary>
        internal static void LetGo(World world, EmsCall e)
        {
            if (EmsPatient.UpAgain(world, e.patient) || !EmsPatient.Lying(world, e.patient))
            {
                Onward(world, e);
                return;
            }
            foreach (var m in e.medics.Each()) FinishUp(m);
            PackUp(e, e.medics[0]);
            e.plan = null;
            e.plannedAt = null;
            SetPhaseOnly(world, e, "approach");
        }

        internal static void Treat(World world, EmsCall e)
        {
            var a = e.medics.At(0);
            var b = e.medics.At(1);
            var car = world.cars.Find(c => c.id == AMBULANCE);
            NoticeTheft(world, e, car);
            // (With the stretcher half out of the back, that is seen to first.)
            if (LostThem(world, e))
            {
                FinishUp(a);
                if (e.@out || e.part == 0) LetGo(world, e);
                else if (Fetch(world, e, car)) LetGo(world, e);
                return;
            }
            if (EmsCare.Work(world, e, a) && !e.done.Contains("treated")) e.done.Add("treated");
            // Medic 1 gets the stretcher out first, unless it turns out nobody needs it.
            var idle = false;
            if (e.@out || e.outcome != "transport" && e.part == 0 || Fetch(world, e, car))
                idle = EmsCare.Work(world, e, b);
            else if (world.t - e.since > 45) b.todo = new List<Step>();
            if (!e.done.Contains("treated") || !idle && b.todo.Count != 0) return;
            if (e.outcome == "transport" && e.@out)
            {
                SetPhase(world, e, "load");
                return;
            }
            Onward(world, e);
        }

        internal static void FinishUp(Medic m)
        {
            m.todo = new List<Step>();
            m.busy = false;
        }

        /// <summary>Done with this one. Anybody else?</summary>
        internal static void Onward(World world, EmsCall e)
        {
            var car = world.cars.Find(c => c.id == AMBULANCE);
            var a = e.medics.At(0);
            var b = e.medics.At(1);
            PackUp(e, a);
            FinishUp(a);
            FinishUp(b);
            // An officer who is back on their feet can go down again.
            if (Js.Truthy(e.patient)
                && !(EmsPatient.OfficerOf(world, e.patient) != null
                && EmsPatient.UpAgain(world, e.patient)))
                e.seen.Add(e.patient);
            var next = e.seen.Count < MOST ? EmsPatient.PickPatient(world, e.seen) : null;
            if (Js.Truthy(next) && !e.held)
            {
                e.patient = next;
                e.outcome = null;
                e.plan = null;
                e.plannedAt = null;
                SetPhase(world, e, "approach");
                return;
            }
            SetPhase(world, e, "wheel");
            // The stretcher never came out: straight to their own doors.
            if (car != null && !e.@out && !EmsVan.IsMoving(car)) SetPhase(world, e, "board", 3);
        }

        internal static void PackUp(EmsCall e, Medic a)
        {
            e.kit = null;
            a.bag = true;
        }

        // ---------------------------------------------------------------- onto the stretcher
        /// <summary>Nobody on the crew sidesteps faster than this (m/s).</summary>
        internal const double QUICK_STEP = 3.6;

        /// <summary>Seconds: take hold, up, across, down.</summary>
        internal const double HOLD_S = 0.8;

        internal const double UP_S = 0.75;

        internal const double ACROSS_S = 1;

        internal const double DOWN_S = 0.55;

        internal const double HELD_AT = 0.62;

        /// <summary>The fastest either of them steps with somebody in their hands (m/s).</summary>
        internal const double LIFT_STEP = 4.5;

        internal static void Load(World world, EmsCall e, Vehicle car)
        {
            var a = e.medics.At(0);
            var b = e.medics.At(1);
            var t = world.t - e.partAt;
            var plan = e.plan;
            var g = e.gurney;
            void Next()
            {
                e.part++;
                e.partAt = world.t;
            }
            switch (e.part)
            {
                case 0:
                {
                    if (LostThem(world, e))
                    {
                        LetGo(world, e);
                        return;
                    }
                    // One at the shoulders, one at the knees: side by side across from the stretcher, or, where there is
                    // no room for that, at either end.
                    var p = e.plannedAt;
                    var ends = SharedMath.Dist2d(plan.treat, g.pos) < SharedMath.Dist2d(p, g.pos);
                    var spots = ends
                        ? new List<Vec3> { EmsCrew.Ahead(p, plan.head, 1.15), EmsCrew.Ahead(p, plan.head, -1.15) }
                        : new List<Vec3> {
                            EmsCrew.Ahead(plan.treat, plan.head, 0.05),
                            EmsCrew.Ahead(plan.treat, plan.head, -0.72),
                        };
                    var faces = ends
                        ? new List<double> { plan.head + Math.PI, plan.head }
                        : new List<double> { plan.treatFace, plan.treatFace };
                    // (Each to the end they are nearer to: in a small flat the two of them changed places through one doorway,
                    // and got in each other's way there for five seconds.)
                    if (SharedMath.Dist2d(a.pos, spots[1]) + SharedMath.Dist2d(b.pos, spots[0]) + 0.5
                        < SharedMath.Dist2d(a.pos, spots[0]) + SharedMath.Dist2d(b.pos, spots[1]))
                    {
                        spots.Reverse();
                        faces.Reverse();
                    }
                    var set = new List<Medic> { a, b }.Map(
                        (m, i) => EmsCrew.GoTo(world, m, spots[(int)i], faces[(int)i], 5)
                        && Math.Abs(SharedMath.WrapAngle(m.yaw - faces[(int)i])) < 0.25
                    );
                    if (!set.TrueForAll(x => x)) return;
                    // Cuffs going on right now: they wait for that, and do not lift him out of the officer's hands.
                    if (t < 8 && world.officers.Exists(o => o.cuffProg > 0 && SharedMath.Dist2d(o.pos, p) < 1.9)) return;
                    PackUp(e, a);
                    var from = new Vec3(EmsPatient.PatientPos(world, e.patient));
                    // Off the ground and straightened out.
                    var d = EmsPatient.SuspectOf(world, e.patient);
                    var flat = (ICivilianOrDriver)EmsPatient.SuspectOf(
                        world,
                        e.patient
                    ) ?? EmsPatient.CivOf(world, e.patient);
                    var limp = d?.ragdoll != null || world.bodies?[e.patient]?.rd != null;
                    if (d != null) d.ragdoll = null;
                    else Bodies.ClearPerson(world, e.patient);
                    e.held = true;
                    e.lift = new EmsCallLift {
                        from = new Vec3(from) { y = 0 },
                        a = new Vec3(a.pos),
                        b = new Vec3(b.pos),
                        was = flat != null
                        && !limp
                        && flat.pose[1] < 0.4
                            ? new EmsCallLiftWas { yaw = flat.yaw, pose = flat.pose.Slice() }
                            : null,
                    };
                    EmsCare.MedicSay(world, "On the cot. On three. One, two, three.");
                    Next();
                    return;
                }
                case 1:
                {
                    var l = e.lift;
                    var up = EmsPose.Ease((t - HOLD_S) / UP_S);
                    var over = EmsPose.Ease((t - HOLD_S - UP_S) / ACROSS_S);
                    var down = EmsPose.Ease((t - HOLD_S - UP_S - ACROSS_S) / DOWN_S);
                    var dx = (g.pos.x - l.from.x) * over;
                    var dz = (g.pos.z - l.from.z) * over;
                    var h = HELD_AT * up + (g.deck - HELD_AT) * down;
                    var cot = SharedMath.WrapAngle(g.yaw + Math.PI);
                    var held = EmsPatient.Lying(world, e.patient, EmsPose.Mix(EmsPose.ON_COT, EmsPose.CARRIED, up * (1 - down)));
                    // Sat up or lying crooked until now: they are straightened out while the two take hold.
                    var set = l.was != null ? EmsPose.Ease(t / HOLD_S) : 1;
                    var yaw = l.was != null
                        ? SharedMath.WrapAngle(l.was.yaw + SharedMath.WrapAngle(cot - l.was.yaw) * set)
                        : cot;
                    var pose = l.was != null && set < 1 ? EmsPose.Mix(l.was.pose, held, set) : held;
                    EmsPatient.LayOn(
                        world,
                        e.patient,
                        new Vec3 { x = l.from.x + dx, y = 0, z = l.from.z + dz },
                        h,
                        yaw,
                        pose
                    );
                    foreach (var (m, at) in new List<(Medic, Vec3)> { (a, l.a), (b, l.b) })
                    {
                        m.busy = true;
                        EmsCrew.Doing(world, m, "lift");
                        // To the edge of the stretcher with them, never into it, whichever way round it stands.
                        var side = EmsCrew.BesideCot(
                            new Vec3 { x = at.x + g.pos.x - l.from.x, y = 0, z = at.z + g.pos.z - l.from.z },
                            g
                        );
                        var had = new Vec3(m.pos);
                        m.pos = new Vec3 { x = at.x + dx + side.x * over, y = 0, z = at.z + dz + side.z * over };
                        // Backed up against a wall with them: along it, not into it.
                        Player.Collide(
                            m.pos,
                            0.28,
                            ColliderGrid.SolidsNearPoint(StopCar.GeometryNow(world).solids, m.pos.x, m.pos.z, 0.4),
                            world.level.bounds
                        );
                        // (Past the post of a doorway in a few steps, not from one side of it to the other at once.)
                        var hop = SharedMath.Dist2d(had, m.pos) / (LIFT_STEP * Types.DT);
                        if (hop > 1) m.pos = new Vec3 { x = had.x + (m.pos.x - had.x) / hop, y = 0, z = had.z + (m.pos.z - had.z) / hop };
                        EmsCrew.Settle(m, EmsPose.LiftPose(up), 14);
                    }
                    if (t < HOLD_S + UP_S + ACROSS_S + DOWN_S + 0.1) return;
                    e.lift = null;
                    a.busy = b.busy = false;
                    EmsCrew.Doing(world, a, "strap");
                    Next();
                    return;
                }
                default:
                {
                    // Straps; and round to the handles to pump it up to pushing height.
                    if (!EmsCare.TakeGurney(world, e, b)) return;
                    if (e.part == 2)
                    {
                        EmsCrew.Doing(world, b, "lower");
                        Next();
                        return;
                    }
                    g.deck = EmsCare.DECK_LOW + (EmsCare.DECK_HIGH - EmsCare.DECK_LOW) * EmsPose.Ease((t - 0.25) / 0.7);
                    if (t < 1.1) return;
                    EmsCrew.Doing(world, b, "push");
                    e.seen.Add(e.patient);
                    SetPhase(world, e, "wheel");
                    break;
                }
            }
        }

        // ---------------------------------------------------------------- and away
        /// <summary>Back to the ambulance (or out the way they came), with or without somebody.</summary>
        internal static void Wheel(World world, EmsCall e, Vehicle car)
        {
            var a = e.medics.At(0);
            var b = e.medics.At(1);
            NoticeTheft(world, e, car);
            // Wherever it is by now.
            if (car != null && !EmsVan.IsMoving(car))
                e.@base = VehicleRules.CarPoint(car, new XZ { x = 0, z = EmsVan.AT_BACK });
            var has = e.@out ? EmsCare.TakeGurney(world, e, b) : true;
            if (e.done.Contains("back"))
            {
            }
            else if (e.held)
            {
                EmsCrew.Doing(world, a, "drip");
                EmsVan.Alongside(world, e, a, b);
            }
            else if (car != null)
                EmsCrew.GoTo(world, a, VehicleRules.CarPoint(car, new XZ { x = -1.75, z = 1.3 }), car.yaw);
            else EmsVan.Alongside(world, e, a, b);
            if (!has) return;
            var there = EmsCrew.GoTo(world, b, e.@base, car != null ? car.yaw : (double?)null, 45);
            if (car != null && EmsVan.IsMoving(car)) return;
            if (car != null && SharedMath.Dist2d(b.pos, e.@base) > 1.5)
            {
                // Something in the way of the last few steps: near enough. Any further off, they give up on it.
                if (world.t - e.since < 90)
                {
                    // Got stuck on the way and stopped there: another go at it, rather than stand about with them.
                    if (there && b.goal != null && world.t - b.goal.moved.t > 2) b.goal = null;
                    return;
                }
                if (SharedMath.Dist2d(b.pos, e.@base) > 6) GiveUp(world, e);
                if (e.onFoot == true) return;
            }
            if (!there || Math.Abs(SharedMath.WrapAngle(b.yaw - (b.face ?? b.yaw))) > 0.12) return;
            if (car == null)
            {
                SetPhase(world, e, "board");
                return;
            }
            if (!e.done.Contains("back")) e.done.Add("back");
            // Without the stretcher ever having come out there is nothing to put away.
            // The other one waits beside the stretcher, on the side they came up on.
            var left = (a.pos.x - car.pos.x) * V8.Cos(car.yaw) - (a.pos.z - car.pos.z) * V8.Sin(car.yaw) > 0;
            if (e.held
                && !EmsCrew.GoTo(
                    world,
                    a,
                    VehicleRules.CarPoint(car, new XZ(EmsVan.ASIDE) { x = left ? EmsVan.ASIDE.x : -EmsVan.ASIDE.x }),
                    car.yaw,
                    3
                ))
                return;
            SetPhase(world, e, "board");
            if (!e.@out) e.part = 3;
        }

        /// <summary>Those who walked in walk out again with him: all the way to the door, not to where they were first seen.</summary>
        internal static void WalkOff(World world, EmsCall e)
        {
            if (world.t - e.since < 0.6) return;
            // From an ambulance that isn't there any more, it is the way they would have come without one.
            var @out = e.onFoot == true ? e.@base : (e.exit ??= Backup.WalkInPoint(world));
            var a = e.medics.At(0);
            var b = e.medics.At(1);
            // Held up on the way (by each other, in a narrow hall), they have another go at it.
            var late = world.t - e.since > 45;
            // With nobody to be held up by, as near as they can get is near enough: they tried for 45 s from 1.7 m away.
            var alone = e.medics.Exists(m => m.gone || m.seat != null);
            bool There(Medic m)
            {
                if (!EmsCrew.GoTo(world, m, @out, null, 40)) return late;
                if (SharedMath.Dist2d(m.pos, @out) > (alone ? 2.5 : 1)) m.goal = null;
                return late || m.goal != null;
            }
            var outA = !a.gone && a.seat == null && There(a);
            var outB = !b.gone && b.seat == null && There(b);
            // Somebody stands looking at that spot: on to the way in, or they vanish in front of them.
            if (e.onFoot == true && e.exit == null && (outA || outB) && !late && Backup.InSight(world, @out, 15))
            {
                e.exit = e.@base = Backup.WalkInPoint(world);
                foreach (var m in e.medics.Each()) m.goal = null;
                return;
            }
            if (outA) a.gone = true;
            if (!b.gone && b.seat == null && !outB) return;
            // Out with the stretcher and whoever is on it first: in a narrow hall the other one can't get past it.
            if (e.gurney.visible)
            {
                EmsVan.TookThem(world, e);
                e.gurney.visible = false;
                b.gone = true;
            }
            if (!a.gone && a.seat == null && !late) return;
            foreach (var m in e.medics) m.gone = true;
            Finish(world, e);
        }

        /// <summary>How long they put up with somebody else driving it about (s).</summary>
        internal const double STRAY_S = 20;

        /// <summary>Keeps an eye on it while they pack up to go.</summary>
        internal static void Stolen(World world, EmsCall e, Vehicle car)
        {
            if (e.phase != "wheel" && e.phase != "board") return;
            var on = e.medics.Find(m => m.seat == null && !m.gone);
            if (on != null && car.seats[0] >= 0 && (EmsVan.IsMoving(car) || SharedMath.Dist2d(car.pos, on.pos) > 15))
                e.strayAt ??= world.t;
            else e.strayAt = null;
            var stuck = e.phase == "board" && e.part >= 3 && world.t - e.partAt > 45;
            if (stuck || e.strayAt != null && world.t - e.strayAt.Value > STRAY_S) GiveUp(world, e);
        }

        /// <summary>On foot from here, the way they would have come without one.</summary>
        internal static void GiveUp(World world, EmsCall e)
        {
            var m = e.medics.Find(x => x.seat == null && !x.gone);
            if (m == null) return;
            e.onFoot = true;
            // Whoever is sat in it already goes where it goes.
            foreach (var x in e.medics)
            {
                if (x.seat != null) x.gone = true;
                x.busy = false;
            }
            e.@base = new Vec3(Backup.WalkInPoint(world, m.pos));
            e.done = e.done.FindAll(x => x != "back");
            SetPhase(world, e, e.@out && e.gurney.visible ? "wheel" : "board");
            MissionRules.Radio(
                world,
                $"All units, {MEDIC_NAME} reports their ambulance stolen. By police. They are walking."
            );
        }

        internal static void SetOff(World world, EmsCall e, Vehicle car)
        {
            var took = e.done.Contains("took");
            if (took) EmsBoom.RollBoom(world, e, car);
            if (car.seats[0] >= 0)
            {
                // The officer is driving: it is a car like any other from here, with two people in the back seat of it.
                foreach (var m in e.medics) m.gone = true;
                Finish(world, e);
                return;
            }
            // Nobody gets a lift to the hospital by accident.
            if (car.seats[1] >= 0)
            {
                EmsCare.MedicSay(world, "Out, officer. This is not a taxi. A taxi is cheaper.");
                VehicleRules.OutOf(world, car, 1);
            }
            car.crewed = true;
            car.siren = took;
            // On down the road, or back the way it came in; and over nobody, whichever way that is.
            var on = EmsPatient.ClearOfBodies(world, car, 1);
            var back = EmsPatient.ClearOfBodies(world, car, -1);
            e.part = (on > 45 || on > back) && EmsVan.RoadAhead(world, car, 45) >= 45 ? 1 : 0;
            e.phase = "leaving";
            e.since = world.t;
        }

        internal static void Leave(World world, EmsCall e, Vehicle car)
        {
            if (car == null || e.lane == null)
            {
                foreach (var m in e.medics) m.gone = true;
                Finish(world, e);
                return;
            }
            if (world.t - e.since < 1) return;
            // On down the road if it is clear, or back out the way it came: that was clear on the way in.
            double dir = Js.Truthy(e.part) ? 1 : -1;
            var gone = SharedMath.Dist2d(car.pos, e.lane.stop);
            var room = Math.Min(VehicleRules.ClearOfPeople(world, car, dir), EmsPatient.ClearOfBodies(world, car, dir));
            var wait = room < 1 + car.speed * car.speed / (2 * BRAKE_DECEL);
            car.input = new VehicleInput {
                throttle = wait ? (Math.Abs(car.speed) > 0.2 ? -Js.Sign(car.speed) : 0) : dir,
                steer = 0,
            };
            var far = Js.Truthy(e.part) ? 44 : e.lane.length - 0.5;
            var been = world.t - e.since;
            if (gone < far && been < 22) return;
            // As far as this road goes, and it still has to blow up: here, then, and not once it is out of the game.
            if (car.fuse != null)
            {
                car.fuse.end = true;
                return;
            }
            // Not taken off the road in front of somebody: on it goes while there is road and they can see it, and at
            // the end of the road it stands there until they look away.
            if (been < 45 && e.again != true && Backup.InSight(world, car.pos, 90))
            {
                var stop = 3 + car.speed * car.speed / (2 * BRAKE_DECEL);
                if (wait || EmsVan.RoadAhead(world, car, stop, dir) >= stop - 1) return;
                car.input.throttle = Math.Abs(car.speed) > 0.2 ? -Js.Sign(car.speed) : 0;
                if (Backup.InSight(world, car.pos, 90, 1)) return;
            }
            world.cars.Splice(world.cars.IndexOf(car), 1);
            foreach (var m in e.medics) m.gone = true;
            Finish(world, e);
        }

        /// <summary>
        /// Out of an ambulance that has just blown up, one at each of these spots. On foot from here, when they are back
        /// on their feet, and the call goes on until they have left.
        /// </summary>
        public static void ThrownOut(World world, EmsCall e, List<Vec3> spots)
        {
            e.medics.ForAll(
                (m, i) =>
                {
                    m.pos = new Vec3(spots[(int)i]) { y = 0 };
                    m.seat = null;
                    m.up = null;
                    m.hop = null;
                    m.@out = null;
                    m.door = null;
                    m.climbFrom = null;
                    m.goal = null;
                    m.path = new List<Vec3>();
                    m.busy = m.gone = false;
                }
            );
            e.gurney.visible = false;
            e.grip = false;
            e.onFoot = true;
            e.@base = new Vec3(Backup.WalkInPoint(world, spots.At(0)));
            SetPhase(world, e, "board");
        }

        /// <summary>A call starts: an ambulance at work between calls has its patient aboard by the time anyone looks again.</summary>
        public static void EndPatrolEms(World world)
        {
            var e = world.ems;
            if (e == null) return;
            if (e.held && Js.Truthy(e.patient)) EmsPatient.TakeAway(world, e.patient, new Vec3(e.gurney.pos));
            // One that an officer is sitting in is theirs now.
            world.cars = world.cars.FindAll(c => c.id != AMBULANCE || c.crewed != true && c.seats.Exists(s => s >= 0));
            world.ems = null;
        }

        internal static void Finish(World world, EmsCall e)
        {
            SetPhase(world, e, "gone");
            world.events.Add(new SimEvent { t = world.t, type = "emsLeft" });
            if (e.again == true) SendOne(world);
        }

        /// <summary>True while the crew has this patient in hand, or has taken them (whatever else moves them leaves them alone).</summary>
        public static bool OnGurney(World world, string id)
        {
            var e = world.ems;
            return e != null && (e.held && e.patient == id || e.taken?.Contains(id) == true);
        }

        // ---------------------------------------------------------------- what the screen gets
        internal static double Cm(double v) => Js.Round(v * 100) / 100;

        public static FrameEms EmsFrame(World world, EmsCall e)
        {
            var grip = e.grip;
            return new FrameEms {
                medics = e.medics.FlatMap(
                    (m, i) =>
                    {
                        if (m.gone) return new List<FrameEmsMedics>();
                        var item = m.down == true ? null : EmsPose.MedicHolds(m.act, m.bag == true);
                        return new List<FrameEmsMedics> {
                            Js.Make(new FrameEmsMedics {
                                i = i,
                                pos = new Vec3(m.pos),
                                yaw = m.yaw,
                                pose = m.pose.Slice(),
                                item = Js.Truthy(item) && !(grip && i == 1) ? item : null,
                                up = Js.Truthy(m.up) ? Cm(m.up.Value) : (double?)null,
                                down = m.down == true ? true : (bool?)null,
                            }, o1 =>
                            {
                                o1.Assign(Bodies.BodyFrame(world, $"medic:{Js.Str(i)}"));
                            }),
                        };
                    }
                ),
                gurney = e.gurney.visible
                    ? new FrameEmsGurney {
                        pos = new Vec3(e.gurney.pos),
                        yaw = e.gurney.yaw,
                        up = Js.Truthy(e.gurney.up) ? Cm(e.gurney.up) : (double?)null,
                        tilt = Js.Truthy(e.gurney.tilt) ? Cm(e.gurney.tilt.Value) : (double?)null,
                        deck = Cm(e.gurney.deck),
                        load = e.held && e.lift == null ? true : (bool?)null,
                    }
                    : null,
                kit = e.kit != null ? new FrameEmsKit(e.kit) : null,
                on = e.on != null ? new FrameEmsOn(e.on) : null,
                covered = Js.Truthy(e.covered?.Count) ? e.covered.Slice() : null,
            };
        }

        // ---------------------------------------------------------------- friendly fire
        /// <summary>One of them is down: the other one sees to them, and the rest of the call waits.</summary>
        internal static void HelpPartner(World world, EmsCall e, Vehicle car)
        {
            EmsVan.RollOut(e, car);
            if (e.held && Js.Truthy(e.patient) && e.gurney.visible) OnCot(world, e);
            var hurt = e.medics.Find(m => m.down == true && !m.gone);
            var m1 = e.medics.Find(x => x.down != true && !x.gone);
            if (hurt == null || m1 == null) return;
            // Halfway out of it already: that first.
            if (EmsVan.Hopping(world, m1)) return;
            // Straight back out of the ambulance.
            if (car != null && (m1.seat != null || Js.Truthy(m1.up)))
            {
                m1.seat = null;
                m1.hop = null;
                m1.@out = null;
                m1.door = null;
                m1.climbFrom = null;
                m1.pos = VehicleRules.CarPoint(car, EmsVan.ASIDE);
            }
            m1.up = null;
            m1.busy = false;
            // The stretcher stays where it is: still "in hand" afterwards, it jumped to them, ambulance or not.
            e.grip = false;
            var side = EmsCrew.Ahead(hurt.pos, hurt.yaw + Math.PI / 2, 0.62);
            if (EmsCrew.GoTo(world, m1, side, hurt.yaw - Math.PI / 2, 12)) EmsCrew.Doing(world, m1, "press");
            EmsCrew.Animate(world, m1, false);
        }

        internal static readonly List<string> MEDIC_SHOT = new List<string> {
            "You shot my partner! I'm a paramedic! It says it on my back!",
            "Are you kidding me? We're the AMBULANCE!",
            "Officer, I am filing a complaint, right after I stop the bleeding. Which is mine.",
        };

        /// <summary>
        /// Friendly fire on the ambulance crew (playtest, Dec 10: "you should be able to shoot everyone").
        /// The medic drops where he stands and the crew stops work for the rest of the call: shooting the
        /// people who were saving someone is a real cost, not a free gag. The review counts it as a
        /// bystander hit through the `civilianHit` event.
        /// </summary>
        public static void ShootMedic(
            World world,
            double i,
            string zone,
            double dmg,
            string by,
            string weapon,
            Blow blow = null
        )
        {
            var e = world.ems;
            var m = e?.medics.At(i);
            if (e == null || m == null || m.gone) return;
            var dead = blow?.dead ?? dmg >= 60;
            if (m.down == true)
            {
                Bodies.HitAgain(
                    world,
                    $"medic:{Js.Str(i)}",
                    zone,
                    weapon,
                    new HitAgainArg { blow = blow, by = by, dead = dead }
                );
                return;
            }
            var first = !e.medics.Exists(x => x.down == true);
            var van = m.seat != null ? world.cars.Find(c => c.id == AMBULANCE) : null;
            if (van != null)
            {
                // Hit in the cab: it stops, the door opens and they fall out of it.
                double side = m.seat.x > 0 ? 1 : -1;
                EmsVan.GetOut(world, van, m, side);
                // No stepping down for them: they come out limp.
                m.Assign(m.@out != null ? new StandUpWas { pos = new Vec3(m.@out.pos), yaw = m.@out.yaw } : null);
                m.hop = null;
                m.@out = null;
                m.up = null;
                m.door = null;
                EmsDoors.Swing(van, side > 0 ? 2 : 3, EmsDoors.CAB_OPEN);
                van.speed = 0;
                van.input = new VehicleInput { throttle = 0, steer = 0 };
                if (e.phase == "driving")
                {
                    // This is as far as the ambulance gets: the other one gets out here too.
                    var mate = e.medics.Find(x => x != m);
                    if (mate?.seat != null) EmsVan.GetOut(world, van, mate, side == 1 ? -1 : 1);
                    van.crewed = null;
                    van.siren = false;
                    e.@base = VehicleRules.CarPoint(van, new XZ { x = 0, z = EmsVan.AT_BACK });
                    world.events.Add(new SimEvent { t = world.t, type = "emsArrived" });
                    SetPhase(world, e, "approach");
                }
                else if (e.phase == "leaving")
                {
                    // They all get back in before it goes: it used to reverse off empty with the other one dragged beside it.
                    van.crewed = null;
                    van.fuse = null;
                    SetPhase(world, e, "board");
                    e.part = 3;
                }
            }
            // Knocked down and still in one piece: up again, and back to work.
            var up = Bleed.GetsUp(world, $"medic:{Js.Str(i)}", zone, weapon, dead, blow);
            Bodies.DropPerson(
                world,
                $"medic:{Js.Str(i)}",
                Bodies.FALLS[weapon],
                new Drop { zone = zone, blow = blow, dead = dead, up = up }
            );
            m.down = true;
            // (Up again, they start over on whatever they had in hand.)
            if (!up) m.todo = new List<Step>();
            LetGoOfAll(world, m);
            m.pose = SkeletonRules.POSES["down"].Slice();
            m.blend = SkeletonRules.POSES["down"].Slice();
            world.events.Add(
                new SimEvent {
                    t = world.t,
                    type = "civilianHit",
                    id = $"medic:{Js.Str(i)}",
                    zone = zone,
                    dead = dead,
                    by = by,
                    weapon = weapon,
                }
            );
            if (!first || up && weapon != "pistol") return;
            var other = e.medics.Find(x => x.down != true && !x.gone);
            if (other != null)
            {
                if (!up)
                {
                    other.path = new List<Vec3>();
                    other.todo = new List<Step>();
                    other.goal = null;
                }
                EmsCare.MedicSay(world, world.rng.Pick(MEDIC_SHOT));
            }
            if (by == "officer")
                MissionRules.Radio(world, $"All units, {MEDIC_NAME} reports a crew member shot. By police. Again.");
        }

        /// <summary>
        /// A medic knocked off balance or off their feet has hold of nothing any more: not the stretcher, not the
        /// patient, not the back step of the ambulance. Steady again, they start over on what they were doing.
        /// </summary>
        public static void LetGoOfAll(World world, Medic m)
        {
            var e = world.ems;
            var car = world.cars.Find(c => c.id == AMBULANCE);
            // Stepping out of it: they land beside their own door. Up in the back: behind it.
            if (Js.Truthy(m.up) && car != null && m.down != true)
                m.pos = m.@out != null ? new Vec3(m.@out.pos) : VehicleRules.CarPoint(car, EmsVan.ASIDE);
            m.up = null;
            m.hop = null;
            m.@out = null;
            m.door = null;
            m.climbFrom = null;
            m.goal = null;
            m.path = new List<Vec3>();
            m.busy = false;
            if (m == e.medics.At(1)) e.grip = false;
            DropPatient(world, e);
        }

        /// <summary>Shot in the middle of a lift: whoever they were lifting goes down with a bump.</summary>
        internal static void DropPatient(World world, EmsCall e)
        {
            if (e.lift == null || !Js.Truthy(e.patient)) return;
            var p = EmsPatient.PatientPos(world, e.patient);
            EmsPatient.LayOn(
                world,
                e.patient,
                new Vec3 { x = p.x, y = 0, z = p.z },
                0,
                SharedMath.WrapAngle(e.gurney.yaw + Math.PI),
                EmsPatient.Lying(world, e.patient, EmsPose.ON_COT)
            );
            e.lift = null;
            e.held = false;
            // From the top, if they both get up again.
            e.plannedAt = new Vec3(p);
            e.part = 0;
        }
    }
}
