// From packages/sim/src/k9Track.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>
    /// Runners who hide, and the K9 who finds them (Eric's K9 plan). Somebody who has run out of sight may
    /// duck down behind a car or a shed instead of running off the map. Whoever walks up on them finds them;
    /// the dog follows where they really went, nose down, and sits and barks at the spot until an officer
    /// comes. Nobody hides for good: left alone long enough they run for it again and get away as before.
    /// Only on ordinary calls with a dog there, or one who can be radioed for. All dice are made from the
    /// call's seed, never the call's own stream.
    /// </summary>
    public sealed partial class Hide
    {
        /// <summary>On the way there, down behind it, or done with hiding (once per call).</summary>
        public string phase;
        public Vec3 at;
        /// <summary>When this phase began.</summary>
        public double since;
        /// <summary>An officer has said they lost him.</summary>
        public bool? told;
        /// <summary>The dog is sitting there: he is going nowhere.</summary>
        public bool? held;
    }

    public sealed partial class K9Track
    {
        public double who;
        public string leg;
        public double since;
        /// <summary>The next place on the trail, and since when he has been trying to get to it.</summary>
        public double i;
        public double stepAt;
        /// <summary>Places in a row he could not get to (a locked door in the way).</summary>
        public double stuck;
        /// <summary>Seconds he has stood waiting for the officer to catch up.</summary>
        public double waited;
        public double barks;
        public double barkAt;
    }

    public sealed partial class Near4
    {
        public Vec3 p;
        public double m;
    }

    public static class K9TrackRules
    {
        public const double HIDE_CHANCE = 0.6;

        /// <summary>Out of every officer's sight this long, and this far from the nearest one.</summary>
        internal const double UNSEEN_S = 1.2;

        internal const double FAR_M = 11;

        /// <summary>How far off he looks for something to get behind, and how close to an officer it may be.</summary>
        internal const double REACH_M = 18;

        internal const double CLEAR_OF_OFFICER_M = 9;

        /// <summary>Head height when he is down.</summary>
        internal const double LOW_Y = 0.9;

        /// <summary>An officer this close who can see him has found him; right on top of him, sight does not matter.</summary>
        internal const double FOUND_M = 8;

        /// <summary>Further off, only an officer looking his way spots him: this far, and this near the middle of the view.</summary>
        internal const double SPOT_M = 18;

        internal const double SPOT_RAD = 0.45;

        internal const double ON_TOP_M = 2.2;

        /// <summary>Nobody comes: he runs for it after this long (the dog's work stops the clock, up to the longest).</summary>
        public const double HIDE_S = 75;

        internal const double HIDE_MAX_S = 200;

        /// <summary>The dog is called off him: he waits at least this long before he dares to move.</summary>
        internal const double DARE_S = 25;

        /// <summary>A trail point every metre or so.</summary>
        internal const double TRAIL_M = 1;

        internal const double TRAIL_MAX = 200;

        /// <summary>Nose down, and still a pace somebody can jog behind.</summary>
        public const double TRACK_SPEED = 3;

        /// <summary>The officer is this far behind: he stops and looks round for them, but not for ever.</summary>
        internal const double LEAD_M = 11;

        internal const double WAIT_S = 25;

        internal const double POINT_S = 5;

        internal const double TRACK_S = 90;

        /// <summary>Where he sits: this far from them.</summary>
        internal const double SIT_M = 1.4;

        internal const double BARK_EVERY_S = 3.5;

        internal const double BARK_S = 1.1;

        /// <summary>After this many barks he only does it now and then.</summary>
        internal const double BARKS = 10;

        internal const double BARK_LATER_S = 10;

        public static readonly List<string> LOST_LINES = new List<string> {
            "Where'd he go? Where'd he go?",
            "I lost him. He was right there.",
            "Dispatch, I lost him. He's around here somewhere.",
        };

        public const string OFFER_LINE = "Copy, Twelve. You can ask for the K9. He finds people. Mostly people with food.";

        public static readonly List<string> SCENT_LINES = new List<string> {
            "K9 Unit 9: Biscuit's got a scent. Just follow the dog.",
            "K9 Unit 9: nose is down, he's working. Stay behind him.",
        };

        public static readonly List<string> THERE_LINES = new List<string> {
            "K9 Unit 9: Biscuit says right there. Behind that.",
            "K9 Unit 9: he's sitting. That means somebody's in there.",
        };

        public static readonly List<string> DOG_FOUND_LINES = new List<string> {
            "No. No, no. Go home. Go home!",
            "Shh! Shh! Good dog. Shut up!",
            "Whose dog is this? Whose dog is this?",
        };

        public static readonly List<string> FOUND_HIDING_LINES = new List<string> {
            "Okay! Okay. You got me.",
            "I wasn't hiding. I'm just tired.",
            "How long were you gonna let me squat here?",
        };

        internal static Rng Dice(World world, double salt) =>
            RngRules.CreateRng(Js.Ushr(Js.Xor32(world.seed, salt), 0));

        /// <summary>A dog is on this call, or can still be asked for.</summary>
        internal static bool DogAbout(World world) =>
            world.k9 != null ? world.k9.phase != "gone" : K9FindRules.CanCallDog(world);

        /// <summary>Down behind something, and nobody has found him yet.</summary>
        public static bool IsHiding(Driver d) => d.hide?.phase == "down";

        /// <summary>Any officer within `far` who can see a spot, crouch high.</summary>
        internal static bool SeenAt(World world, Vec3 p, double far, double? yGiven = null)
        {
            double y = yGiven ?? LOW_Y;
            return world.officers.Exists(
                o => o.alive
                && o.away != true
                && SharedMath.Dist2d(o.pos, p) < far
                && Raycast.LineOfSight(world, Player.EyeOf(o), new Vec3 { x = p.x, y = y, z = p.z })
            );
        }

        /// <summary>An officer further off who has him in plain view, and is looking at him.</summary>
        internal static bool Spotted(World world, Vec3 p) =>
            world.officers.Exists(
                o =>
                {
                    if (!o.alive || o.away == true || SharedMath.Dist2d(o.pos, p) >= SPOT_M) return false;
                    var off = V8.Atan2(o.pos.x - p.x, o.pos.z - p.z) - o.yaw;
                    if (Math.Abs(V8.Atan2(V8.Sin(off), V8.Cos(off))) > SPOT_RAD) return false;
                    return Raycast.LineOfSight(world, Player.EyeOf(o), new Vec3 { x = p.x, y = LOW_Y, z = p.z });
                }
            );

        internal static double Nearest(World world, Vec3 p) =>
            Js.Min(world.officers.FindAll(o => o.alive && o.away != true).ConvertAll(o => SharedMath.Dist2d(o.pos, p)));

        /// <summary>The nearest thing outdoors he can get behind that no officer can see, or nothing.</summary>
        internal static Vec3 PickSpot(World world, Driver d)
        {
            var level = world.level;
            var near = DriverShootout.CoverPoints(level).ConvertAll(
                p => new Near4 { p = p, m = SharedMath.Dist2d(p, d.pos) }
            ).FindAll(
                arg => arg.m > 2.5
                && arg.m < REACH_M
                && Nearest(world, arg.p) > CLEAR_OF_OFFICER_M
                && !Js.Truthy(SharedInterior.RoomAt(level, arg.p.x, arg.p.z))
                && Nav.Walkable(level, arg.p, arg.p)
            ).SortJs(
                (a, b) => Js.Truthy(Js.Let(Js.Truthy(Js.Let(a.m - b.m, out var t1)) ? t1 : a.p.x - b.p.x, out var t2)) ? t2 : a.p.z - b.p.z
            );
            double tries = 0;
            foreach (var item in near.Each())
            {
                var p = item.p;
                if (SeenAt(world, p, double.PositiveInfinity)) continue;
                if (++tries > 6) return null;
                var path = Nav.FindPath(level, d.pos, p);
                if (path == null) continue;
                double m = 0;
                path.ForAll((q, i) => m += SharedMath.Dist2d(q, Js.Truthy(i) ? path[(int)(i - 1)] : d.pos));
                if (m < REACH_M * 1.4) return new Vec3 { x = p.x, y = 0, z = p.z };
            }
            return null;
        }

        /// <summary>
        /// Only where the call says which way they run. Without that they run straight down a stretch of open
        /// road and through whatever is on it (driver/ai.ts), which is no way to start from behind a shed.
        /// </summary>
        internal static bool HasWayOut(World world, Driver d)
        {
            var to = d.extra != null ? d.extra.fleeTo : world.incident.roles.driver.fleeTo;
            return Js.Truthy(to) && Points.PointAt(world, to) != null;
        }

        /// <summary>On his own two feet, nothing in his hands or his waistband, and not in the middle of something else.</summary>
        internal static bool Fit(Driver d) =>
            d.state == "flee"
            && !d.escaped
            && d.hp > 0
            && !d.gunOut
            && !d.knifeOut
            && !d.waistGun
            && d.reachGun != true
            && d.dashTo == null
            && d.ragdoll == null
            && !Js.Truthy(d.legHits)
            && !Js.Truthy(d.bleed)
            && d.fight?.blind == null;

        /// <summary>The dog is after him and close: no point in hiding.</summary>
        internal static bool DogOnHim(World world, double si, Driver d) =>
            world.k9?.chase?.who == si
            && SharedMath.Dist2d(world.k9.dog.pos, d.pos) < 12;

        internal static void OfficerSays(World world, string text)
        {
            double oi = world.officers.IndexOf(Backup.LeadOfficer(world));
            DialogueFloor.Say(
                world,
                new Line { type = "speak", who = "officer", text = text, oi = oi > 0 ? oi : (double?)null },
                new SayOpts { how = "remark" }
            );
        }

        /// <summary>Said by whoever is hiding; call it inside their turn.</summary>
        internal static bool HiderSays(World world, string text) =>
            DialogueFloor.Say(
                world,
                new Line { type = "speak", who = "driver", text = text },
                new SayOpts { how = "remark" }
            );

        /// <summary>Once a tick: where every runner has been, and the ones who hide.</summary>
        public static void UpdateHide(World world)
        {
            if (!K9FindRules.OrdinaryCall(world)) return;
            var dog = DogAbout(world);
            for (int si = 0; si <= world.extras.Count; si++)
            {
                var d = Suspects.SuspectAt(world, si);
                if (d.state == "flee" && !d.escaped && dog)
                {
                    var last = d.trail?.FromEnd(1);
                    if (last == null || SharedMath.Dist2d(last, d.pos) >= TRAIL_M && d.trail.Count < TRAIL_MAX)
                        d.trail = new List<Vec3>(d.trail ?? new List<Vec3>()) {
                            new Vec3 { x = d.pos.x, y = 0, z = d.pos.z },
                        };
                }
                if (d.hide?.phase == "over") continue;
                if (d.hide != null) Suspects.AsSuspect(world, si, () => Hiding(world, si));
                else if (dog && Fit(d)) MaybeHide(world, si, d);
                else d.unseen = null;
            }
        }

        /// <summary>He is going to give up and pull a gun, or has a second one: that is for when somebody is there.</summary>
        internal static bool Surprise(World world, double si) =>
            si == 0
            && (world.wildcard?.id == "fakeQuit"
            || world.wildcard?.id == "secondGun");

        internal static void MaybeHide(World world, double si, Driver d)
        {
            if (world.mission.ended
                || Js.Truthy(world.incident.shootout)
                || Js.Truthy(world.incident.roles.driver.boltFor))
                return;
            if (!HasWayOut(world, d) || Surprise(world, si)) return;
            if (Dice(world, 0x41de + si * 7919).Next() >= HIDE_CHANCE) return;
            if (Nearest(world, d.pos) < FAR_M || SeenAt(world, d.pos, double.PositiveInfinity, 1.4))
            {
                d.unseen = null;
                return;
            }
            d.unseen = (d.unseen ?? 0) + Types.DT;
            if (d.unseen.Value < UNSEEN_S
                || SceneRules.ScenePlaying(world)
                || K9FindRules.Armed(world)
                || DogOnHim(world, si, d))
                return;
            // Looking for a spot is not cheap: a few times a second is plenty.
            if (world.tick % 8 != 0) return;
            var at = PickSpot(world, d);
            if (at == null) return;
            d.unseen = null;
            d.hide = new Hide { phase = "run", at = at, since = world.t };
            d.path = new List<Vec3>();
        }

        internal static void Over(World world)
        {
            var h = world.driver.hide;
            h.phase = "over";
            h.since = world.t;
            world.driver.path = new List<Vec3>();
        }

        /// <summary>One tick of somebody hiding (in their turn).</summary>
        internal static void Hiding(World world, double si)
        {
            var d = world.driver;
            var h = d.hide;
            if (h.phase == "run")
            {
                if (!Fit(d))
                {
                    Over(world);
                    return;
                }
                var there = SharedMath.Dist2d(d.pos, h.at) < 0.6;
                if (!there && world.t - h.since < 15) return;
                if (!there || world.mission.ended || SeenAt(world, d.pos, 25) || DogOnHim(world, si, d))
                {
                    Over(world);
                    return;
                }
                d.trail?.Add(new Vec3 { x = d.pos.x, y = 0, z = d.pos.z });
                d.stayKneel = true;
                d.handsBehind = false;
                DriverActions.SetState(world, "kneeling");
                // Locked to something heavy, he can't get down.
                if (d.state != "kneeling")
                {
                    Over(world);
                    return;
                }
                h.phase = "down";
                h.since = world.t;
                world.events.Add(new SimEvent { t = world.t, type = "hide" });
                return;
            }
            // Shot, tased, cuffed, a gun came out: that is somebody else's business now.
            if (d.state != "kneeling" || d.hp <= 0 || d.gunOut || d.knifeOut)
            {
                Over(world);
                return;
            }
            var rng = Dice(world, 0xf0d1 + si * 7919);
            if (Nearest(world, d.pos) < ON_TOP_M || SeenAt(world, d.pos, FOUND_M) || Spotted(world, d.pos))
            {
                // Found: he stays on his knees, ready for the cuffs.
                Over(world);
                d.compliance = Math.Max(d.compliance, 70);
                HiderSays(world, rng.Pick(FOUND_HIDING_LINES));
                return;
            }
            if (h.told != true && world.t - h.since > 1.5 && !world.mission.ended)
            {
                h.told = true;
                OfficerSays(world, Suspects.AboutSuspectText(world, rng.Pick(LOST_LINES)));
                if (K9FindRules.CanCallDog(world)) MissionRules.Radio(world, OFFER_LINE);
            }
            if (h.held == true) return;
            var k = world.k9;
            var dogWorking = k != null && (k.track?.who == si || k.asked == true && (k.phase == "waiting" || k.toOfficer == true));
            var wait = world.t - h.since;
            if (wait < HIDE_S || dogWorking && wait < HIDE_MAX_S) return;
            // Nobody is coming: off he goes, and this time he keeps going.
            Over(world);
            d.stayKneel = false;
            DriverActions.SetState(world, "flee");
            world.events.Add(new SimEvent { t = world.t, type = "flee" });
        }

        /// <summary>Called off for something else (a runner, gunfire): he may pick the trail up again later.</summary>
        public static void DropTrack(World world)
        {
            var k = world.k9;
            if (k?.track == null) return;
            // Without the dog sitting on them, they are free to run for it again.
            var h = Suspects.SuspectAt(world, k.track.who)?.hide;
            if (h != null)
            {
                h.held = null;
                h.since = Math.Max(h.since, world.t - HIDE_S + DARE_S);
            }
            k.track = null;
            k.path = new List<Vec3>();
        }

        internal static void Finish(World world, string mode)
        {
            var k = world.k9;
            k.track = null;
            k.path = new List<Vec3>();
            k.phase = "result";
            k.since = world.t;
            k.dog.mode = mode;
        }

        /// <summary>Where on the trail he picks it up: the place nearest to him, the later one if he has crossed it twice.</summary>
        internal static double JoinTrail(Vec3 dog, List<Vec3> trail)
        {
            double best = 0;
            var bestM = double.PositiveInfinity;
            trail.ForAll(
                (p, i) =>
                {
                    var m = SharedMath.Dist2d(p, dog);
                    if (m <= bestM) (best, bestM) = (i, m);
                }
            );
            return best;
        }

        internal static bool Begin(World world)
        {
            var k = world.k9;
            if (k.phase == "waiting" || k.phase == "gone" || k.toOfficer == true || world.mission.ended) return false;
            if (!K9FindRules.OrdinaryCall(world) || K9FindRules.Armed(world)) return false;
            double who = Suspects.AllSuspects(world).IndexWhere(
                (d, si) => IsHiding(d)
                && k.tracked?.Contains(si) != true
            );
            var d1 = who < 0 ? null : Suspects.SuspectAt(world, who);
            // He gives the officers a moment to work it out for themselves.
            if (d1 == null || world.t - d1.hide.since < 4 || Nav.FindPath(world.level, k.dog.pos, d1.pos) == null)
                return false;
            k.track = new K9Track {
                who = who,
                leg = "trail",
                since = world.t,
                i = JoinTrail(k.dog.pos, d1.trail ?? new List<Vec3>()),
                stepAt = world.t,
                stuck = 0,
                waited = 0,
                barks = 0,
                barkAt = 0,
            };
            k.calm = null;
            K9FindRules.DropFind(world);
            k.phase = "result";
            k.path = new List<Vec3>();
            if (!world.events.Exists(e => e.type == "k9" && e.result == "track"))
            {
                var rng = Dice(world, 0x5ce17);
                MissionRules.Radio(world, rng.Pick(SCENT_LINES));
            }
            world.events.Add(
                new SimEvent { t = world.t, type = "k9", result = "track", si = Js.Truthy(who) ? who : (double?)null }
            );
            return true;
        }

        internal static void Face(K9Unit k, Vec3 p)
        {
            if (SharedMath.Dist2d(k.dog.pos, p) > 0.05) k.dog.yaw = V8.Atan2(p.x - k.dog.pos.x, p.z - k.dog.pos.z);
        }

        /// <summary>Runs the tracking. True while the dog is busy with it (the rest of his visit waits).</summary>
        public static bool UpdateTrack(World world)
        {
            var k = world.k9;
            if (k.track == null && !Begin(world)) return false;
            var tr = k.track;
            var d = Suspects.SuspectAt(world, tr.who);
            if (d == null || !IsHiding(d) || world.mission.ended)
            {
                Finish(world, tr.leg == "there" ? "play" : "stand");
                return true;
            }
            // Somebody has a gun or a knife out: he stays exactly where he is.
            if (K9FindRules.Armed(world))
            {
                tr.since += Types.DT;
                tr.stepAt += Types.DT;
                k.dog.mode = "stand";
                return true;
            }
            if (tr.leg == "trail") Trail(world, tr, d);
            else Guard(world, tr, d);
            return true;
        }

        internal static void Trail(World world, K9Track tr, Driver d)
        {
            var k = world.k9;
            if (world.t - tr.since > TRACK_S || tr.stuck >= 3)
            {
                k.tracked = new List<double>(k.tracked ?? new List<double>()) { tr.who };
                Finish(world, "stand");
                return;
            }
            var o = Backup.LeadOfficer(world);
            if (tr.waited < WAIT_S && o.alive && SharedMath.Dist2d(o.pos, k.dog.pos) > LEAD_M)
            {
                // Too far ahead: he looks round for whoever is meant to be following.
                tr.waited += Types.DT;
                tr.since += Types.DT;
                tr.stepAt += Types.DT;
                k.dog.mode = "stand";
                Face(k, o.pos);
                return;
            }
            var pts = d.trail ?? new List<Vec3>();
            var p = pts.At(tr.i);
            // Nose down once he is on it.
            k.dog.mode = p != null && SharedMath.Dist2d(k.dog.pos, p) > 2.5 ? "walk" : "sniff";
            if (p != null && SharedMath.Dist2d(k.dog.pos, d.pos) > SIT_M)
            {
                var there = K9FindRules.GoTo(world, p, 0.5, TRACK_SPEED);
                if (there || world.t - tr.stepAt > POINT_S)
                {
                    tr.stuck = there ? 0 : tr.stuck + 1;
                    tr.i++;
                    tr.stepAt = world.t;
                    k.path = new List<Vec3>();
                }
                return;
            }
            if (!K9FindRules.GoTo(world, d.pos, SIT_M, TRACK_SPEED) && world.t - tr.stepAt < POINT_S * 2) return;
            // As near as he can get is not near enough: he has lost it.
            if (SharedMath.Dist2d(k.dog.pos, d.pos) > SIT_M * 2)
            {
                k.tracked = new List<double>(k.tracked ?? new List<double>()) { tr.who };
                Finish(world, "stand");
                return;
            }
            tr.leg = "there";
            tr.since = world.t;
            k.path = new List<Vec3>();
            d.hide.held = true;
            var rng = Dice(world, 0x7e4e + tr.who);
            world.events.Add(
                new SimEvent {
                    t = world.t,
                    type = "k9",
                    result = "found",
                    si = Js.Truthy(tr.who) ? tr.who : (double?)null,
                }
            );
            MissionRules.Radio(world, rng.Pick(THERE_LINES));
            Suspects.AsSuspect(world, tr.who, () => HiderSays(world, rng.Pick(DOG_FOUND_LINES)));
        }

        /// <summary>Sat at the hiding place, barking, until an officer comes.</summary>
        internal static void Guard(World world, K9Track tr, Driver d)
        {
            var k = world.k9;
            Face(k, d.pos);
            if (world.t >= tr.barkAt)
            {
                tr.barks++;
                tr.barkAt = world.t + (tr.barks < BARKS ? BARK_EVERY_S : BARK_LATER_S);
                tr.since = world.t;
                world.events.Add(new SimEvent { t = world.t, type = "k9", result = "bark" });
            }
            k.dog.mode = world.t - tr.since < BARK_S ? "bark" : "sit";
        }
    }
}
