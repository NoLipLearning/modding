// From packages/sim/src/recorder.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Recording
    {
        public double seed;
        public string incidentId;
        /// <summary>The call this one was built from by the call generator (missing for ordinary calls).</summary>
        public string from;
        /// <summary>Level and site the call ran in (missing in older recordings, which are all route9).</summary>
        public string levelId;
        public string siteId;
        /// <summary>The site itself when it was made on the spot (an on-view stop), since the level doesn't list it.</summary>
        public Site site;
        public List<TypesFrame> frames;
        public List<SimEvent> events;
        public double duration;
        /// <summary>The driver's intent as rolled at the start (it can change mid-call, e.g. after surrendering).</summary>
        public string intent;
        public bool aided;
        /// <summary>Twists rolled for this run (empty for older recordings).</summary>
        public List<string> twists;
        /// <summary>The scenario's objectives (missing in older recordings). Their outcomes are in `events`.</summary>
        public List<RecordingObjectives> objectives;
        /// <summary>The call's civilians, same order as each frame's `civilians` (missing in older recordings).</summary>
        public List<IRecordingCivilians> civilians;
        /// <summary>What a suspect who means to fight reaches for, and what the review calls him (missing in older recordings: gun, Driver).</summary>
        public string weapon;
        public string suspect;
        /// <summary>A serious call's own words for the review, the paper and the video (missing otherwise).</summary>
        public IncidentSerious serious;
        /// <summary>The main suspect is a woman, so the review and the video say "she" (missing for a man).</summary>
        public string suspectSex;
        /// <summary>The other suspects' sexes in order, when one of them is a woman.</summary>
        public List<string> extraSexes;
        /// <summary>Slumped-driver calls: how the driver was found (missing otherwise).</summary>
        public string slump;
        /// <summary>The driver needed first aid when found (a welfare call or an overdose).</summary>
        public bool? needsAid;
        /// <summary>Whether a long gun fit the call (plan L6), and what dispatch called it, for the review.</summary>
        public string longGun;
        /// <summary>A pursuit's aftermath: the building the car ended up in (plan K5), for the review.</summary>
        public string crashedInto;
        public string callKind;
        /// <summary>The call's own grading rules (missing: the traffic-stop rubric).</summary>
        public Grading grading;
        /// <summary>Shift modifiers in force (missing: none).</summary>
        public List<string> mods;
        /// <summary>Call start time, "HH:MM:SS" (missing: the default 02:14:07).</summary>
        public string clock;
        /// <summary>Officer names on a co-op call, host first; frame `others` follow this order after the host.</summary>
        public List<string> officers;
        /// <summary>How the main suspect read when the call started (missing in older recordings).</summary>
        public string temper;
        /// <summary>Traffic stop: who the driver really was, for the review (missing on other calls).</summary>
        public RecordingStop stop;
        /// <summary>Extra suspects (same order as each frame's `extras`): name, intent, and how each ended up.</summary>
        public List<RecordingExtras> extras;
    }

    public sealed partial class RecordingObjectives
    {
        public string id;
        public string text;
        public bool? optional;
    }

    public sealed partial class RecordingCivilians
    {
        public string id;
        public string name;
    }

    public sealed partial class RecordingStop
    {
        public string record;
        public string reason;
        public bool lied;
        public string personality;
    }

    public sealed partial class RecordingExtras
    {
        public string label;
        public string intent;
        public string state;
        public bool escaped;
        public bool dead;
        public IRecorderLook look;
    }

    public sealed partial class RecorderLook
    {
        public double skin;
        public double top;
        public double bottom;
        public double hair;
    }

    public sealed partial class FrameBudget
    {
        /// <summary>Thin the recording this often (ticks).</summary>
        public double every;
        /// <summary>Younger than this (s): every frame kept.</summary>
        public double fullFor;
        /// <summary>Then one frame per this many seconds, until `coarseAfter`.</summary>
        public double midGap;
        public double coarseAfter;
        public double coarseGap;
        /// <summary>Seconds either side of a key moment kept at `midGap`.</summary>
        public double keyPad;
        /// <summary>
        /// The horde never plays an incident video (a results line, then the title screen), so it keeps only
        /// this many seconds: enough to draw the view and catch a co-op partner up. Its recording used to
        /// grow about 4 MB a minute for ten minutes, and the browser got slower and slower cleaning up after
        /// it (Eric, Dec 19: "horde becomes increasingly laggy each wave").
        /// </summary>
        public double hordeKeep;
    }

    public sealed partial class BeforeHit
    {
        public double t;
        public FrameAtShot state;
    }

    public static class Recorder
    {
        internal static OfficerFrame OfficerFrame(World world, Officer o)
        {
            return Js.Make(new OfficerFrame {
                pos = new Vec3(o.pos),
                vel = new Vec3(o.vel),
                yaw = o.yaw,
                pitch = o.pitch,
                crouch = o.crouch,
                weapon = o.alive ? o.weapon : 0,
                aimBlend = o.aimBlend,
                recoil = o.recoil,
                fl = o.fl,
                alive = o.alive,
                hp = o.hp,
                lean = o.lean,
                seated = o.seated == true ? true : (bool?)null,
                perch = o.seated == true && Js.Truthy(o.perch) ? o.perch : (double?)null,
                lying = o.down != null ? true : (bool?)null,
                wear = o.gear?.Count > 0 ? o.gear : null,
            }, o1 =>
            {
                o1.Assign(Bodies.BodyFrame(world, $"officer:{Js.Str(world.officers.IndexOf(o))}"));
                if (o.longGun != null) {
                    o1.lg = o.longGun.id;
                }
                if (o.ext != null) {
                    o1.bottle = true;
                }
            });
        }

        /// <summary>The main suspect fell before the call began (a welfare check).</summary>
        internal static bool StartedDown(World w) => !Js.Truthy(w.si) && w.incident.roles.driver.startsDown == true;

        internal static SightRulesBody SuspectFrame(World w, Driver d, bool startedDown = false)
        {
            var t = w.t;
            // Hit at the wheel he slumps in the seat for a moment before he falls out of it.
            var slumps = d.fallOut != null && d.ragdoll == null;
            var seat = d.state == "in_car"
            || d.state == "exiting"
            || d.loaded == true
            || slumps
                ? StopCar.SeatHeading(w, d)
                : (double?)null;
            return Js.Make(new SightRulesBody {
                pos = new Vec3(d.pos),
                yaw = d.yaw,
                pose = d.pose.Slice(),
                stride = d.stride != null && d.ragdoll == null ? new Stride(d.stride) : null,
                gunOut = d.gunOut,
                big = d.gunOut && Js.Truthy(d.big) ? d.big : null,
                knifeOut = d.knifeOut,
                phoneOut = d.phoneOut,
                cuffs = d.state == "cuffed" ? true : (bool?)null,
                doorAngle = d.doorAngle,
                inCar = d.state == "in_car" || d.loaded == true || slumps ? true : (bool?)null,
                seatYaw = seat != null ? seat : (double?)null,
                ragdoll = d.ragdoll != null ? d.ragdoll.pos.AsList() : null,
                pantsDown = d.pantsDown == true ? true : (bool?)null,
            }, o1 =>
            {
                if (d.zapped != null && d.state == "in_car") {
                    o1.Assign(TasedRules.TasedFrame(d.zapped, t));
                }
                if (Js.Truthy(d.lost?.Count)) {
                    o1.lost = d.lost.ConvertAll(l => new LostLimb(l) { at = new XZ(l.at) });
                }
                o1.face = Faces.FaceOf(d, startedDown);
                if (d.reaction != null && !Js.Truthy(d.slump) && d.hp > 0 && t < (d.reaction.release ?? d.reaction.until)) {
                    o1.expression = d.reaction;
                }
                if (d.personality != null) {
                    o1.personality = d.personality.id;
                }
                o1.Assign(d.hp > 0 ? StageFrame(d.stage, t) : StageFrame(d.stage, double.PositiveInfinity));
                if (d.state == "standing" && w.handsNo != null) o1.folded = HandsUp.Folded(w, HandsUp.IdOf(w, d)) ?? o1.folded;
            });
        }

        /// <summary>
        /// The recording's memory budget. Every tick used to be kept for the whole call: about 3 MB a minute
        /// on a call and 9 MB a minute in the horde, without end. Now the last minute stays at full rate (the
        /// live view and the newest moments), older stretches thin out (10 a second, then 1 a second after
        /// ten minutes), and the seconds around a shot, a hit or a crash keep 10 a second however old they
        /// are. The video blends between kept frames, so thinned stretches still play smoothly.
        /// </summary>
        public static readonly FrameBudget FRAME_BUDGET = new FrameBudget {
            every = 300,
            fullFor = 60,
            midGap = 0.1,
            coarseAfter = 600,
            coarseGap = 1,
            keyPad = 2,
            hordeKeep = 15,
        };

        /// <summary>Horde: drops every frame older than `FRAME_BUDGET.hordeKeep` seconds.</summary>
        public static void TrimHordeFrames(World world)
        {
            var fr = world.frames;
            var from = world.t - FRAME_BUDGET.hordeKeep;
            double i = 0;
            while (i < fr.Count - 2 && fr[(int)i].t < from) i++;
            if (i > 0) fr.Splice(0, i);
        }

        /// <summary>Moments the incident video and the best-moment replay cut to.</summary>
        internal static readonly JsSet<string> KEY_EVENTS = new JsSet<string>(new List<string> {
            "shot",
            "hordeShot",
            "officerHit",
            "civilianHit",
            "brawlHit",
            "carHit",
            "punch",
            "stab",
            "swing",
            "tased",
            "takedown",
            "limbOff",
            "dead",
            "officerDown",
            "officerFell",
            "carCrash",
            "crash",
            "cuffed",
            "grab",
            "scuffle",
            "emsBoom",
        });

        /// <summary>Arms that a pose alone can't show (foldArms.ts in the client).</summary>
        internal static string FoldedAs(IStageBody s)
        {
            if (StageRules.HugsBag(s)) return "hugBag";
            if (s.once != null || s.move != null) return null;
            return s.arms == "foldArms"
            || s.arms == "hugSelf"
            || s.arms == "signing"
            || s.arms == "call"
                ? s.arms
                : null;
        }

        /// <summary>A phone at the ear lies along the cheek, not up out of the fist, and a bag in the arm stands up.</summary>
        internal static string HeldAs(IStageBody s, double t)
        {
            var @as = t == double.PositiveInfinity ? null : FoldedAs(s);
            if (@as == "call" && s.hold == "phone") return "phoneEar";
            return @as == "hugBag" ? "foodBagArm" : s.hold;
        }

        /// <summary>What someone holds, wears and looks at because the call's stage says so.</summary>
        internal static StageFrame StageFrame(IStageBody s, double t) =>
            Js.Make(new StageFrame {
                hold = Js.Truthy(s?.hold) ? HeldAs(s, t) : null,
                wear = Js.Truthy(s?.wear?.Count) ? s.wear : null,
                gaze = s?.gaze != null ? s.gaze : null,
                attends = s?.attends == true && s.bang != true ? true : (bool?)null,
            }, o1 =>
            {
                if (s?.fingers != null
                && s.beats != null
                && t != double.PositiveInfinity) {
                    o1.fingers = s.fingers;
                } else {
                    if (s?.move?.name == "flex"
                    && t != double.PositiveInfinity) {
                        o1.fingers = new List<string> { "fistShake", "fistShake" };
                    }
                }
                if (s != null
                && t != double.PositiveInfinity
                && Js.Truthy(FoldedAs(s))) {
                    o1.folded = FoldedAs(s);
                }
                if (s?.face != null
                && t < (s.face.release ?? s.face.until)) {
                    o1.expression = s.face;
                }
            });

        /// <summary>Someone drew, dropped or swapped something between these two frames: the video must keep both.</summary>
        internal static bool? ChangedHands(TypesFrame a, TypesFrame b)
        {
            bool Tool(OfficerFrame x, OfficerFrame y = null) =>
                x.weapon != y?.weapon
                || x.lg != y.lg
                || x.bottle != y.bottle
                || x.seated != y.seated
                || x.alive != y.alive;
            bool Held(SightRulesBody x, SightRulesBody y = null) =>
                x.gunOut != y?.gunOut
                || x.knifeOut != y.knifeOut
                || x.phoneOut != y.phoneOut
                || x.hold != y.hold;
            return Js.Let(Js.Let(Tool(a.officer, b.officer) || Held(a.driver, b.driver) || a.groundGun.visible != b.groundGun.visible || a.groundGun.item != b.groundGun.item || a.groundGun.big != b.groundGun.big || a.pieces != b.pieces || a.litter != b.litter || a.civilians?.Some(
                (x, i) => x.hold != b.civilians?.At(i)?.hold
                || x.wear != b.civilians?.At(i)?.wear
            ) == true || a.others?.Count != b.others?.Count || a.extras?.Count != b.extras?.Count, out var t1) ? t1 : a.others?.Some(
                (x, i) => Tool(x, b.others?.At(i))
            ), out var t2) == true ? t2 : a.extras?.Some((x, i) => Held(x, b.extras?.At(i)));
        }

        /// <summary>Drops frames the budget no longer needs (see `FRAME_BUDGET`). Same input, same result, so co-op stays in step.</summary>
        public static void ThinFrames(World world)
        {
            var fr = world.frames;
            var B = FRAME_BUDGET;
            var fullFrom = world.t - B.fullFor;
            if (fr.Count < 3 || fr[1].t >= fullFrom) return;
            var keys = new List<double>();
            foreach (var e in world.events) if (KEY_EVENTS.Has(e.type)) keys.Add(e.t);
            keys.SortJs((a, b) => a - b);
            double k = 0;
            var @out = new List<TypesFrame> { fr[0] };
            var last = fr[0].t;
            for (int i = 1; i < fr.Count; i++)
            {
                var f = fr[i];
                if (f.t >= fullFrom)
                {
                    @out.Add(f);
                    continue;
                }
                while (k < keys.Count && keys[(int)k] < f.t - B.keyPad) k++;
                var nearKey = k < keys.Count
                && keys[(int)k] <= f.t + B.keyPad;
                var gap = nearKey || world.t - f.t < B.coarseAfter ? B.midGap : B.coarseGap;
                // A hair under the gap, so a frame every 3 ticks counts as 0.1 s apart despite rounding.
                if (f.atShot != null
                    || ChangedHands(f, fr[i - 1]) == true
                    || fr.At(i + 1) != null
                    && ChangedHands(f, fr[i + 1]) == true
                    || f.t - last >= gap - 1e-6)
                {
                    @out.Add(f);
                    last = f.t;
                }
            }
            if (@out.Count < fr.Count)
            {
                fr.SetLength(0);
                foreach (var f in @out) fr.Add(f);
            }
        }

        internal static readonly WeakMap<World, BeforeHit> beforeHit = new WeakMap<World, BeforeHit>();

        // Called while the shot's target is the active suspect.
        public static void RememberShot(World world, double si)
        {
            if (beforeHit.Get(world)?.t == world.t) return;
            beforeHit.Set(
                world,
                new BeforeHit {
                    t = world.t,
                    state = new FrameAtShot {
                        si = si,
                        driver = SuspectFrame(world, world.driver, StartedDown(world)),
                        groundGun = new GroundGun(world.groundGun) { pos = new Vec3(world.groundGun.pos) },
                    },
                }
            );
        }

        public static void RecordFrame(World world)
        {
            var shot = beforeHit.Get(world);
            beforeHit.Delete(world);
            if (world.tick > 0 && world.tick % FRAME_BUDGET.every == 0)
            {
                if (world.horde != null) TrimHordeFrames(world);
                else ThinFrames(world);
            }
            var o = world.officers.At(0) ?? world.officer;
            var driver = SuspectFrame(world, world.driver, StartedDown(world));
            var line = world.floor.now.talk;
            var extras = world.extras.ConvertAll(d => SuspectFrame(world, d));
            if (line?.conv == true && line.until > world.t && line.who.Starts("officer:"))
            {
                var i = line.listenerIndex ?? 0;
                var person = Js.Truthy(i) ? world.extras.At(i - 1) : world.driver;
                var heard = Js.Truthy(i) ? extras.At(i - 1) : driver;
                if (heard != null && person != null && !Js.Truthy(person.slump) && person.hp > 0)
                    heard.listening = new BodyListening {
                        since = line.from,
                        officer = Js.Or(Js.Num(line.who.Slice(8)), 0),
                    };
            }
            var others = OthersActing.OthersFrame(world);
            var frame = Js.Make(new TypesFrame { atShot = shot?.t == world.t ? shot.state : null, t = world.t }, o1 =>
            {
                o1.Assign(CarHit.ReelFrame(world));
                o1.officer = OfficerFrame(world, o);
                if (world.officers.Count > 1) {
                    o1.others = world.officers.Slice(1).ConvertAll(o1 => OfficerFrame(world, o1));
                }
                o1.driver = driver;
                if (extras.Count != 0) {
                    o1.extras = extras;
                }
                o1.groundGun = new GroundGun(world.groundGun) { pos = new Vec3(world.groundGun.pos) };
                o1.doors = world.doors.ConvertAll(d => d.angle);
                if (world.doors.Exists(d => Js.Truthy(d.wedgeUntil) && d.open)) {
                    o1.wedged = world.doors.FlatMap(
                        (d, i) => Js.Truthy(d.wedgeUntil) && d.open ? new List<double> { i } : new List<double>()
                    );
                }
                if (world.doors.Exists(d => d.off != null)) {
                    o1.lifted = world.doors.FlatMap(
                        (d, i) => d.off == null
                            ? new List<FrameLifted>()
                            : new List<FrameLifted> {
                                new FrameLifted { i = i, k = d.off.Value, side = d.offSide ?? 1 },
                            }
                    );
                }
                if (world.cars.Count != 0) {
                    o1.cars = world.cars.ConvertAll(
                        c => new FrameCars {
                            pos = new Vec3(c.pos),
                            yaw = c.yaw,
                            lights = c.lights,
                            siren = c.siren,
                            speed = c.speed,
                            police = c.police,
                            color = c.color != null ? c.color : (double?)null,
                            ambulance = c.ambulance == true ? true : (bool?)null,
                            engine = c.engine == true ? true : (bool?)null,
                            flats = Js.Truthy(c.flats) ? c.flats : (double?)null,
                            wear = Js.Truthy(c.wear) ? c.wear : (double?)null,
                            dents = c.dents != null ? c.dents : null,
                            drift = Js.Truthy(c.drift) ? c.drift : (double?)null,
                            hand = c.input?.handbrake == true ? true : (bool?)null,
                            blink = Js.Truthy(c.blink) ? c.blink : (double?)null,
                            mud = c.mud == true ? true : (bool?)null,
                            pit = c.pit != null ? c.pit.end * c.pit.deep : (double?)null,
                            glass = Js.Truthy(c.glass) ? c.glass : (double?)null,
                            stopped = c.window != null ? true : (bool?)null,
                            window = c.window != null ? c.window : (double?)null,
                            hirail = c.hirail == true ? true : (bool?)null,
                            suv = c.suv == true ? true : (bool?)null,
                            rear = c.ambulance == true
                            && Js.Truthy(c.rear)
                                ? c.rear
                                : c.suv == true ? c.rear ?? 0 : (double?)null,
                            leaves = c.leaves != null ? c.leaves : null,
                            wreck = c.wreck != null ? c.wreck : (double?)null,
                            trunkAt = c.trunkAt != null ? c.trunkAt : (double?)null,
                            strips = c.police && c.ambulance != true ? Spikes.StripsIn(c) : (double?)null,
                        }
                    );
                }
                if (world.glass != null) {
                    o1.glass = new Table<double?>(world.glass);
                }
                if (world.fleet != null) {
                    o1.fleet = FleetRules.FleetFrame(world);
                }
                if (Js.Truthy(world.strips?.Count)) {
                    o1.strips = world.strips.ConvertAll(s => new FrameStrips { a = new XZ(s.a), b = new XZ(s.b) });
                }
                if (world.pursuit?.ram != null) {
                    o1.ram = new FrameRam {
                        x = world.pursuit.ram.x,
                        z = world.pursuit.ram.z,
                        age = world.t - world.pursuit.ram.t,
                        car = world.cars.FindIndex(c => c.id == world.pursuit.ram.into),
                    };
                }
                if (world.roadwork != null) {
                    o1.roadwork = RoadworkRules.WorksFrame(world.roadwork);
                }
                if (Js.Truthy(world.mess?.knocked.Count)) {
                    o1.mess = MessRules.MessFrame(world);
                }
                if (Js.Truthy(world.crashes?.Count)) {
                    o1.crashes = world.crashes.ConvertAll(
                        c => new FrameCrashes { x = c.at.x, z = c.at.z, yaw = c.yaw, age = world.t - c.t }
                    );
                }
                if (world.walkers.Count != 0) {
                    o1.walkers = world.walkers.Map(
                        (w, i) =>
                        {
                            var pose = ((((RisingRules.RisingName(
                                world,
                                $"walker:{Js.Str(i)}"
                            ) ?? StreetStop.StopPose(w, world)) ?? Crowd.CrowdPose(w, world)) ?? Residents.PostPose(world.level, w)) ?? RoadworkRules.WorkPose(
                                w
                            )) ?? BrainLife.LifePose(w);
                            return Js.Make(new FrameWalkers {
                                pos = new Vec3(w.pos),
                                yaw = w.yaw,
                                phase = w.phase,
                                down = w.down == true ? true : (bool?)null,
                                job = w.job != null ? w.job : (double?)null,
                                pose = Js.Truthy(pose) ? pose : null,
                                cuffs = StreetStop.InCuffs(w) ? true : (bool?)null,
                                ride = w.ride != null ? w.ride : (double?)null,
                                who = w.post != null ? w.post.id : null,
                                up = Js.Truthy(w.up) ? w.up : (double?)null,
                            }, o2 =>
                            {
                                o2.Assign(Bodies.BodyFrame(world, $"walker:{Js.Str(i)}"));
                            });
                        }
                    );
                }
                o1.civilians = world.civilians.ConvertAll(
                    c => Js.Make(new FrameCivilians {
                        pos = new Vec3(c.pos),
                        yaw = c.yaw,
                        pose = c.pose.Slice(),
                        stride = c.stride != null ? new Stride(c.stride) : null,
                        phone = c.phoneOut,
                        gone = c.state == "gone",
                    }, o3 =>
                    {
                        o3.Assign(Bodies.BodyFrame(world, c.id));
                        o3.Assign(StageFrame(c.stage, world.t));
                        if ((c.state == "idle" || c.state == "argue") && world.handsNo != null) o3.folded = HandsUp.Folded(world, c.id) ?? o3.folded;
                        Protest.Frame(world, c, o3);
                    })
                );
                if (world.pieces != null) {
                    o1.pieces = world.pieces;
                }
                if (world.litter != null) {
                    o1.litter = world.litter;
                }
                if (world.swarm != null) {
                    o1.swarm = SwarmRules.SwarmFrame(world.swarm);
                }
                if (world.critters != null) {
                    o1.critters = CrittersRules.CritterFrame(world);
                }
                if (world.fpv != null && world.fpv.phase != "done") {
                    o1.fpv = FpvRules.FpvFrame(world);
                }
                if (world.k9 != null && world.k9.phase != "waiting" && world.k9.phase != "gone") {
                    o1.k9 = new FrameK9 {
                        dog = new FrameK9Dog {
                            pos = new Vec3(world.k9.dog.pos),
                            yaw = world.k9.dog.yaw,
                            mode = world.k9.dog.mode,
                            up = Js.Truthy(world.k9.down?.y) ? world.k9.down.y : (double?)null,
                            item = world.k9.donut?.took != null
                                ? "donut"
                                : Js.Truthy(world.k9.find?.item) && world.k9.chase == null ? world.k9.find.item : null,
                        },
                        handler = Js.Make(new FrameK9Handler {
                            pos = new Vec3(world.k9.handler.pos),
                            yaw = world.k9.handler.yaw,
                            down = world.k9.handler.down == true ? true : (bool?)null,
                            item = world.k9.donut != null && world.k9.donut.took == null ? "donut" : null,
                            pose = Js.Truthy(RisingRules.RisingName(world, Others.HANDLER))
                                ? RisingRules.RisingName(world, Others.HANDLER)
                                : null,
                        }, o4 =>
                        {
                            o4.Assign(Bodies.BodyFrame(world, Others.HANDLER));
                        }),
                    };
                }
                if (Js.Truthy(world.fires?.Count)) {
                    o1.fires = FireCrewRules.FireFrame(world);
                }
                if (world.fireWays != null) {
                    o1.fireWays = FireWaysRules.WaysFrame(world);
                }
                if (Js.Truthy(world.fireLines?.Count)) {
                    o1.fireLines = FireLines.LineFrame(world);
                }
                if (world.fireCrew != null && (world.fireCrew.phase != "gone" || world.fireCrew.men.Exists(
                    m => !m.gone
                    && m.act == "down"
                ))) {
                    o1.fireCrew = FireCrewRules.CrewFrame(world, world.fireCrew);
                }
                if (others != null) {
                    o1.acting = others;
                }
                if (world.ems != null && world.ems.medics.Count != 0) {
                    o1.ems = Ems.EmsFrame(world, world.ems);
                }
            });
            ShownRules.EaseShown(world, frame);
            world.frames.Add(frame);
        }

        public static Recording ToRecording(World world)
        {
            var last = world.frames.At(world.frames.Count - 1);
            return new Recording {
                seed = world.seed,
                incidentId = world.incident.id,
                from = Js.Truthy(world.incident.from) ? world.incident.from : null,
                levelId = world.level.id,
                siteId = world.site != null ? world.site.id : null,
                site = world.site != null
                && (world.opts.siteDef != null
                || world.incident.stage != null)
                    ? world.site
                    : null,
                frames = world.frames,
                events = world.events,
                duration = last != null ? last.t : 0,
                intent = world.intent0,
                aided = world.driver.aided,
                twists = new List<string>(world.twists),
                objectives = (world.incident.objectives ?? new List<Objective>()).ConvertAll(
                    arg => new RecordingObjectives { id = arg.id, text = arg.text, optional = arg.optional }
                ),
                civilians = world.civilians.ConvertAll(
                    arg => (IRecordingCivilians)new RecordingCivilians { id = arg.id, name = arg.name }
                ),
                weapon = world.incident.reachItem.fight,
                suspect = (world.incident.serious?.noun ?? world.incident.roles.driver.label) ?? "Driver",
                serious = world.incident.serious != null ? world.incident.serious : null,
                suspectSex = world.incident.roles.driver.look?.sex == "f" ? "f" : null,
                extraSexes = world.incident.roles.extras?.Exists(e => e.look?.sex == "f") == true
                    ? world.incident.roles.extras.ConvertAll(e => e.look?.sex ?? "m")
                    : null,
                slump = Js.Truthy(world.slump0) ? world.slump0 : null,
                needsAid = world.incident.roles.driver.startsDown == true
                || world.slump0 == "overdose"
                    ? true
                    : (bool?)null,
                grading = world.incident.grading != null ? world.incident.grading : null,
                crashedInto = Js.Truthy(world.opts.storyVars?["crash"]) ? world.opts.storyVars["crash"] : null,
                longGun = Js.Let(Js.Truthy(world.incident.longGun), out var when1) ? world.incident.longGun : null,
                callKind = when1 ? Pacing.CallKind(world.incident) : null,
                temper = world.driver.temper.start,
                stop = StopInfo(world) != null ? StopInfo(world) : null,
                clock = ShiftClock(world),
                mods = Js.Truthy(world.opts.mods?.Count) ? new List<string>(world.opts.mods) : null,
                officers = world.officers.Count > 1 ? world.officers.Map((o, i) => OfficerName(o, i)) : null,
                extras = world.extras.Count != 0
                    ? world.extras.Map(
                        (d, i) =>
                        {
                            var look = world.incident.roles.extras?.At(i)?.look;
                            return new RecordingExtras {
                                label = d.extra?.label ?? "Suspect",
                                intent = d.intent,
                                state = d.state,
                                escaped = d.escaped,
                                dead = d.hp <= 0,
                                look = look != null ? (IRecorderLook)look : null,
                            };
                        }
                    )
                    : null,
            };
        }

        /// <summary>The bodycam clock the officer saw: in a shift by day or at dusk the shift's own, which only counts on; else the call's own, which the narrator reads out.</summary>
        internal static string ShiftClock(World world)
        {
            if (!Js.Truthy(world.time) || world.time == "night") return Js.Truthy(world.incident.clock) ? world.incident.clock : null;
            if (!((world.opts as WorldOpts)?.startClock is { } start)) return SharedTimeOfDay.ClockAt(world.time, world.incident.clock ?? "02:14:07");
            var s = Math.Floor(Math.Round(start * 1000) / 1000) % 86400;
            return FormattableString.Invariant($"{Math.Floor(s / 3600):00}:{Math.Floor(s / 60) % 60:00}:{s % 60:00}");
        }

        internal static RecordingStop StopInfo(World world)
        {
            var story = world.driver.story;
            var record = story?.vars["record"];
            if (story == null || !Js.Truthy(record)) return null;
            return new RecordingStop {
                record = record,
                reason = story.vars["reason"] ?? "",
                lied = story.facts.Exists(f => f.lying && f.id != "reason"),
                personality = DriverPersonality.DefOf(world.driver) != null
                    ? DriverPersonality.DefOf(world.driver).name
                    : null,
            };
        }

        /// <summary>An officer's call sign: its name, or "Unit N" by position.</summary>
        public static string OfficerName(Officer o, double i)
        {
            return o.name ?? $"Unit {Js.Str(i + 1)}";
        }
    }
}
