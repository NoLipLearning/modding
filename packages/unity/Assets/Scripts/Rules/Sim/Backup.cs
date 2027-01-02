// From packages/sim/src/backup.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>A backup unit dispatched to this call.</summary>
    public sealed partial class BackupCall
    {
        /// <summary>When it was called.</summary>
        public double calledAt;
        /// <summary>When it should be on scene.</summary>
        public double dueAt;
        /// <summary>In the world yet (driving in or walking in).</summary>
        public bool spawned;
        /// <summary>The road in, worked out once when called (null: he walks in). Missing until planned.</summary>
        public Lane lane;
        public bool? laneKnown;
    }

    /// <summary>What the backup officer is up to (kept on his `Officer`, so snapshots carry it).</summary>
    public sealed partial class BackupBrain
    {
        public string phase;
        /// <summary>Where the car stops, on the way in.</summary>
        public Vec3 stop;
        /// <summary>Route around walls to `goal`, and when it was planned.</summary>
        public List<Vec3> path;
        public Vec3 goal;
        public double pathAt;
        /// <summary>Which side of the suspect he covers from: 1 or -1 (stays put so he doesn't zig-zag).</summary>
        public double side;
        public double nextCmdAt;
        /// <summary>His last order and how many times he has given it in a row (he gives up after two).</summary>
        public string lastOrder;
        public double orderCount;
        /// <summary>You have given the suspect an order yourself: he follows your lead and backs you up.</summary>
        public bool youOrdered;
        /// <summary>When he last gave an order himself, to tell yours apart.</summary>
        public double ownCmdAt;
        /// <summary>What he has remarked on so far (see `copBarks.ts`).</summary>
        public CopBarks barks;
        public double spawnedAt;
        public double onSceneAt;
        public bool fireToggle;
        /// <summary>Where he means to cover from, and when that was worked out.</summary>
        public Vec3 cover;
        public double coverAt;
    }

    /// <summary>Where the backup car drives in from and where it stops.</summary>
    public sealed partial class Lane
    {
        public Vec3 start;
        public Vec3 stop;
        public double yaw;
        public double length;
    }

    public sealed partial class Spots
    {
        public Vec3 p;
        public double d;
    }

    public sealed partial class Tries
    {
        public Vec3 p;
        public double side;
    }

    public static class Backup
    {
        /// <summary>
        /// Backup: calling for it on the radio sends Unit 14, an AI officer. He drives up in a patrol car
        /// with the lights on (or walks in where no car fits, like an apartment hallway), then helps on
        /// scene: he covers the suspect, gives orders when you go quiet, cuffs a suspect who is down or
        /// kneeling while you cover, tackles one who runs past him, and shoots only at a deadly threat.
        ///
        /// He is an ordinary officer in `world.officers` whose input comes from `backupInput` instead of a
        /// player, so every rule (moving, shooting, cuffing, orders, being shot) is the same for him. It is
        /// worked out inside the tick from the world alone, so co-op players all see the same backup.
        /// </summary>
        /// <summary>Call sign of the backup unit.</summary>
        public const string BACKUP_NAME = "Unit 14";

        /// <summary>Id of the backup's patrol car in `world.cars`.</summary>
        public const string BACKUP_CAR = "backup";

        /// <summary>Seconds from the radio call to backup pulling up.</summary>
        public const double BACKUP_ETA = 12;

        internal const double DRIVE_SPEED = 13;

        internal const double BRAKE_DECEL = 5;

        internal static bool IsAi(Officer o) => o.ai != null;

        /// <summary>Officers played by people (the backup officer doesn't count).</summary>
        public static List<Officer> HumanOfficers(World w) => w.officers.FindAll(o => !IsAi(o));

        /// <summary>The player backup covers: the first one still on the call and on their feet (not always seat 1).</summary>
        public static Officer LeadOfficer(World w)
        {
            var humans = HumanOfficers(w);
            return ((humans.Find(
                o => o.away != true
                && o.alive
                && o.down == null
            ) ?? humans.Find(o => o.away != true && o.alive)) ?? humans.Find(o => o.away != true)) ?? w.officers[0];
        }

        /// <summary>Backup is turned away once a call already has this many officers (matches `MAX_OFFICERS`).</summary>
        public const double MAX_BACKUP_OFFICERS = 5;

        /// <summary>The radio call: send backup (or say it's already coming). `quiet`: dispatch has said it another way.</summary>
        public static void RequestBackup(World world, double maxOfficers, bool quiet = false)
        {
            if (Modifiers.HasMod(world.opts.mods, "budget"))
            {
                // Budget Cuts: the radio call goes out, and nothing comes of it.
                if (!quiet)
                    MissionRules.Radio(world, "Unit 12, copy. Budget cuts: Unit 14 is a rumour. You are the backup.");
                return;
            }
            if (quiet && (world.backup != null || world.officers.Count >= maxOfficers)) return;
            if (world.backup != null)
            {
                var left = Math.Max(5, Js.Round((world.backup.dueAt - world.t) / 5) * 5);
                MissionRules.Radio(
                    world,
                    world.backup.spawned
                    && world.officers.Exists(o => o.ai != null && o.ai.phase == "onFoot")
                        ? $"Unit 12, {BACKUP_NAME} is on scene with you."
                        : $"Copy, Unit 12. {BACKUP_NAME} is still en route, about {Js.Str(left)} seconds out."
                );
                return;
            }
            if (world.officers.Count >= maxOfficers)
            {
                MissionRules.Radio(world, "Copy, Unit 12. No units available right now. Hold what you have.");
                return;
            }
            world.backup = new BackupCall { calledAt = world.t, dueAt = world.t + BACKUP_ETA, spawned = false };
            if (quiet) return;
            DialogueFloor.ForgetPlanned(world);
            MissionRules.Radio(world, TimeLeft(world, $"Copy, Unit 12. {BACKUP_NAME} is en route to you, about twenty seconds out."));
        }

        static readonly Regex HOW_FAR = Js.Re(@"^Copy, Unit 12\. (Unit 14|Medic 7) is (still en route|en route to you), about \w+ seconds out\.$", "");

        /// <summary>
        /// Dispatch's "about twenty seconds out" with the time that is really left: the line may have waited, and Unit 14 stood there a second
        /// later. Asked as the rules start it, and by the sound as it is heard. Any other line stays as it is.
        /// </summary>
        public static string TimeLeft(World w, string text)
        {
            var m = text == null ? null : HOW_FAR.Match(text);
            if (m?.Success != true) return text;
            var who = m.Groups[1].Value;
            var due = who == BACKUP_NAME ? w.backup?.dueAt : w.ems?.dueAt;
            if (due == null) return text;
            // (As good as there: "about 5 seconds out", and it was there in one.)
            if (who == BACKUP_NAME && due.Value - w.t < 2.5) return "Unit 12, Unit 14 is on scene with you.";
            var left = Math.Max(5, Js.Round((due.Value - w.t) / 5) * 5);
            return who == BACKUP_NAME && left >= 20 ? text : $"Copy, Unit 12. {who} is still en route, about {Js.Str(left)} seconds out.";
        }

        /// <summary>The scene's anchor: the player's own patrol car if there is one, else where the call started.</summary>
        internal static Vec3 AnchorOf(World world)
        {
            var car = world.cars.Find(c => c.police && c.ai == null && c.id != BACKUP_CAR);
            if (car != null) return new Vec3(car.pos);
            var p = Points.PointAt(world, "patrolCar") ?? world.level.props.Find(x => x.id == "patrol")?.pos;
            if (p != null) return new Vec3(p);
            var start = Points.PointAt(world, world.incident.roles.officer?.start ?? "playerStart");
            return start != null ? new Vec3(start) : new Vec3(world.officers[0].pos);
        }

        internal static double? AnchorYaw(World world)
        {
            var car = world.cars.Find(c => c.police && c.ai == null && c.id != BACKUP_CAR);
            if (car != null) return car.yaw;
            var prop = world.level.props.Find(x => x.id == "patrol");
            return prop != null ? prop.rotY ?? 0 : (double?)null;
        }

        internal static List<Vec3> People(World world)
        {
            var @out = world.officers.ConvertAll(o => o.pos);
            if (!world.driver.escaped) @out.Add(world.driver.pos);
            foreach (var c in world.civilians) if (c.state != "gone") @out.Add(c.pos);
            return @out;
        }

        /// <summary>Distance from p to the segment a-b, on the ground.</summary>
        internal static double SegDist(Vec3 p, Vec3 a, Vec3 b)
        {
            var dx = b.x - a.x;
            var dz = b.z - a.z;
            var l2 = dx * dx + dz * dz;
            var t = Js.Truthy(l2) ? Math.Max(0, Math.Min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l2)) : 0;
            return V8.Hypot(p.x - (a.x + dx * t), p.z - (a.z + dz * t));
        }

        /// <summary>
        /// A straight run in for the backup car: it stops near the scene (ideally behind your car, facing
        /// the same way) after driving at least 25 m on clear ground, without passing anyone. Null when
        /// no car fits (small interior maps), so backup walks in instead.
        /// </summary>
        public static Lane PlanLane(World world, Vec3 near = null, XZ half = null)
        {
            // Given `near` (the patient, for the ambulance), park close to it instead of behind your car.
            var anchor = near != null ? new Vec3(near) { y = 0 } : AnchorOf(world);
            var ay = near != null ? (double?)null : AnchorYaw(world);
            var yaws = new List<double> { 0, Math.PI / 2, Math.PI, -Math.PI / 2 };
            if (ay != null) yaws.Insert(0, ay.Value);
            var who = People(world);
            var d = world.driver.pos;
            var probe = VehicleRules.NewCar("probe", anchor, 0);
            if (half != null) probe.half = half;
            var nose = half != null ? half.z - 2.4 : 0;
            var big = half != null && nose > 1;
            bool Fits(Vec3 p, double yaw)
            {
                probe.pos = new Vec3(p);
                probe.yaw = yaw;
                return !VehicleRules.CarBlocked(world, probe) && !RoadworkRules.InWorks(world.roadwork, p, 3);
            }
            Best best = null;
            foreach (var yaw in yaws.Each())
            {
                var fx = V8.Sin(yaw);
                var fz = V8.Cos(yaw);
                foreach (var back in near != null
                    ? (big
                        ? new List<double> { 7, 9, 11, 14 }.ConvertAll(b => b + nose)
                        : half != null ? new List<double> { 5.5, 7, 9, 12, 20, 28 } : new List<double> { 5, 7, 9, 12 })
                    : new List<double> { 8, 11, 14, 18 })
                {
                    foreach (var side in new List<double> { 0, 2.5, -2.5, 4.5, -4.5 })
                    {
                        var stop = new Vec3 {
                            x = anchor.x - fx * back + fz * side,
                            y = 0,
                            z = anchor.z - fz * back - fx * side,
                        };
                        if (!Fits(stop, yaw)) continue;
                        // Don't park closer to the suspect than your own car is, or on top of anyone.
                        if (near == null && SharedMath.Dist2d(stop, d) < Math.Min(8, SharedMath.Dist2d(anchor, d)))
                            continue;
                        if (who.Exists(p => SharedMath.Dist2d(p, stop) < 3.5 + nose)) continue;
                        double length = 0;
                        for (int l = 1; l <= 70; l++)
                        {
                            if (!Fits(new Vec3 { x = stop.x - fx * l, y = 0, z = stop.z - fz * l }, yaw)) break;
                            length = l;
                        }
                        if (length < 25) continue;
                        var start = new Vec3 { x = stop.x - fx * length, y = 0, z = stop.z - fz * length };
                        if (who.Exists(p => SegDist(p, start, stop) < 2.6)) continue;
                        var score = Math.Min(length, 55) * 0.1 - Math.Abs(
                            back - (big ? 9 + nose : near != null ? 6 : 10)
                        ) * 0.3 - Math.Abs(side) * 0.4 + (ay != null && yaw == ay ? 3 : 0);
                        if (best != null && score <= best.score) continue;
                        var walk = near != null
                            ? WayRound(
                                world,
                                new Vec3(stop) {
                                    x = stop.x - fx * (2.4 + nose + 1),
                                    z = stop.z - fz * (2.4 + nose + 1),
                                },
                                anchor
                            )
                            : 0;
                        var shut = Js.Let(walk >= 100, out var t1) ? t1 : near != null
                        && half != null ? !RoomPast(world, stop, yaw, half) : (bool?)null;
                        var all = score - (shut == true ? 30 : walk * 0.15);
                        if (best == null || all > best.score)
                            best = new Best { start = start, stop = stop, yaw = yaw, length = length, score = all };
                    }
                }
            }
            if (best == null) return null;
            var lane = new Lane(best);
            return lane;
        }

        /// <summary>How far (along the walk) from the scene help appears when it comes in on foot.</summary>
        public const double WALK_IN_NEAR = 12;

        /// <summary>
        /// Where help walks in from when no car fits. Given `toward` (the scene), it is a spot on the way in
        /// from the building's entrance, about WALK_IN_NEAR metres short of the scene: playtesters saw medics
        /// appear at the far door and spend ages walking, which felt slow rather than urgent. Without a path
        /// it falls back to the way in itself, else where you came in.
        /// </summary>
        public static Vec3 WalkInPoint(World world, Vec3 toward = null)
        {
            Vec3 door = null;
            foreach (var name in new List<string> { "hallExit", "streetExit" })
                if (door == null && Points.PointAt(world, name) != null) door = new Vec3(Points.PointAt(world, name));
            if (door == null) return OutOfSight(world, toward ?? AnchorOf(world)) ?? AnchorOf(world);
            if (toward == null) return door;
            var path = Nav.FindPath(world.level, door, toward);
            if (!Js.Truthy(path?.Count)) return door;
            var pts = new List<Vec3> { door, Js.Spread(path) };
            // Never past a shut door: the crew should knock (or wait at a locked one), not appear inside.
            for (int i = 1; i < pts.Count; i++)
            {
                var cut = Doors.ShutDoorCrossing(world, pts[i - 1], pts[i]);
                if (cut == null) continue;
                var a = pts[i - 1];
                var b = pts[i];
                var d = SharedMath.Dist2d(a, b);
                var f = d > 0 ? Math.Max(0, cut.Value - 1.2 / d) : 0;
                pts = new List<Vec3>(pts.Slice(0, i)) {
                    new Vec3 { x = a.x + (b.x - a.x) * f, y = 0, z = a.z + (b.z - a.z) * f },
                };
                break;
            }
            // Walk back from the scene end of the path until WALK_IN_NEAR metres have been covered, and on from there until
            // nobody sees them turn up: in the data center they came out of thin air five metres off.
            Vec3 near = null;
            double gone = 0;
            var next = WALK_IN_NEAR;
            for (int i = pts.Count - 1; i > 0; i--)
            {
                var a = pts[i];
                var b = pts[i - 1];
                var d = SharedMath.Dist2d(a, b);
                for (; next <= gone + d; next += 1)
                {
                    var f = (next - gone) / d;
                    var p = new Vec3 { x = a.x + (b.x - a.x) * f, y = 0, z = a.z + (b.z - a.z) * f };
                    near ??= p;
                    if (!InSight(world, p, 25)) return p;
                }
                gone += d;
            }
            // In view all the way: through the door, then, unless that is a very long walk.
            return near != null && gone > WALK_IN_NEAR * 3 ? near : door;
        }

        /// <summary>A place with no way in on the map: the nearest spot to come from (or leave by) that nobody is looking at.</summary>
        internal static Vec3 OutOfSight(World world, Vec3 by)
        {
            var b = world.level.bounds;
            var spots = new List<Spots>();
            for (double x = by.x - 27; x <= by.x + 27; x += 3)
            {
                for (double z = by.z - 27; z <= by.z + 27; z += 3)
                {
                    var p = new Vec3 { x = x, y = 0, z = z };
                    var d = SharedMath.Dist2d(p, by);
                    if (d < WALK_IN_NEAR || x < b.minX + 1 || x > b.maxX - 1 || z < b.minZ + 1 || z > b.maxZ - 1)
                        continue;
                    if (Nav.Walkable(world.level, p, p)) spots.Add(new Spots { p = p, d = d });
                }
            }
            spots.SortJs((m, n) => m.d - n.d);
            double looks = 0;
            foreach (var item in spots.Each())
            {
                var p = item.p;
                if (InSight(world, p, 60)) continue;
                if (++looks > 8) return null;
                if (Js.Truthy(Nav.FindPath(world.level, p, by)?.Count)) return p;
            }
            return null;
        }

        /// <summary>Any officer can see something as tall as an ambulance there (`within`: this near to where they look, rad).</summary>
        public static bool InSight(World world, Vec3 p, double far, double? withinGiven = null)
        {
            double within = withinGiven ?? Math.PI;
            return world.officers.Exists(
                o => o.alive
                && o.away != true
                && SharedMath.Dist2d(o.pos, p) < far
                && Math.Abs(SharedMath.WrapAngle(V8.Atan2(o.pos.x - p.x, o.pos.z - p.z) - o.yaw)) < within
                && new List<double> { 0.8, 2 }.Exists(
                    y => Raycast.LineOfSight(world, Player.EyeOf(o), new Vec3 { x = p.x, y = p.y + y, z = p.z })
                )
            );
        }

        /// <summary>Room beside it, on one side or the other, for a stretcher from its back doors to the front.</summary>
        internal static bool RoomPast(World world, Vec3 stop, double yaw, XZ half)
        {
            var s = V8.Sin(yaw);
            var c = V8.Cos(yaw);
            return new List<double> { 1, -1 }.Exists(
                side =>
                {
                    for (double z = -half.z; z <= half.z; z += 0.5)
                    {
                        foreach (var @out in new List<double> { 0.3, 0.8 })
                        {
                            var x = side * (half.x + @out);
                            var p = new XZ { x = stop.x + x * c + z * s, z = stop.z - x * s + z * c };
                            if (!Nav.Walkable(world.level, p, p)) return false;
                        }
                    }
                    return true;
                }
            );
        }

        /// <summary>How much further it is on foot than straight across: a rail or a wall in between, up to all the way round.</summary>
        internal static double WayRound(World world, Vec3 from, Vec3 to)
        {
            var way = Nav.FindPath(world.level, from, to);
            if (!Js.Truthy(way?.Count)) return 100;
            double far = 0;
            var at = from;
            foreach (var p in way.Each())
            {
                far += SharedMath.Dist2d(at, p);
                at = p;
            }
            // The way ends as near as it can get.
            far += SharedMath.Dist2d(at, to) > 1.5 ? 100 : 0;
            return Math.Max(0, far - SharedMath.Dist2d(from, to) - 3);
        }

        internal static BackupBrain NewBrain(World world, string phase)
        {
            return new BackupBrain {
                phase = phase,
                path = new List<Vec3>(),
                goal = null,
                pathAt = -99,
                side = 1,
                nextCmdAt = world.t + 3,
                lastOrder = null,
                orderCount = 0,
                youOrdered = false,
                ownCmdAt = -99,
                spawnedAt = world.t,
                onSceneAt = -1,
                fireToggle = false,
                cover = null,
                coverAt = -99,
            };
        }

        /// <summary>
        /// Brings the backup unit in when it's due: the car appears down the road just long enough before
        /// the ETA to drive up, or the officer appears at the way in. `makeOfficer` builds a fresh officer
        /// at a point; `seat` is called with the new officer's index once he is in `world.officers`.
        /// </summary>
        public static void UpdateBackupArrival(World world, Func<Vec3, Officer> makeOfficer)
        {
            var b = world.backup;
            if (b == null || b.spawned || world.mission.ended) return;
            if (b.laneKnown != true)
            {
                b.lane = PlanLane(world);
                b.laneKnown = true;
            }
            var lane = b.lane;
            var travel = lane != null ? lane.length / (DRIVE_SPEED * 0.8) + 2 : 0;
            if (world.t < b.dueAt - travel) return;
            b.spawned = true;
            if (lane != null)
            {
                var car = VehicleRules.NewCar(BACKUP_CAR, lane.start, lane.yaw);
                car.lights = true;
                car.siren = true;
                var o = makeOfficer(car.pos);
                o.name = BACKUP_NAME;
                o.ai = new BackupBrain(NewBrain(world, "driving")) { stop = lane.stop };
                o.brain = BrainTraits.MakeBrain(world.seed, "backup", BrainHints.BACKUP_HINT);
                o.seated = true;
                world.officers.Add(o);
                car.seats.Put(0, world.officers.Count - 1);
                world.cars.Add(car);
            }
            else
            {
                var o = makeOfficer(WalkInPoint(world, AnchorOf(world)));
                o.name = BACKUP_NAME;
                o.ai = NewBrain(world, "onFoot");
                o.brain = BrainTraits.MakeBrain(world.seed, "backup", BrainHints.BACKUP_HINT);
                o.fl = true;
                world.officers.Add(o);
            }
        }

        internal static PlayerInput Idle(Officer o)
        {
            return new PlayerInput {
                move = new XZ { x = 0, z = 0 },
                yaw = o.yaw,
                pitch = o.pitch,
                sprint = false,
                crouchToggle = false,
                aim = false,
                fire = false,
                reload = false,
                flashlightToggle = false,
                interact = false,
                aid = false,
                clear = false,
            };
        }

        internal static double YawTo(Vec3 from, Vec3 to) => V8.Atan2(-(to.x - from.x), -(to.z - from.z));

        /// <summary>A press of the use key: down on one tick, up on the next.</summary>
        internal static void Press(Officer o, PlayerInput input)
        {
            input.interact = !o.lastInteract;
        }

        internal static PlayerInput Drive(World world, Officer o, BackupBrain brain, Vehicle car)
        {
            var input = Idle(o);
            if (car == null || brain.stop == null)
            {
                brain.phase = "exiting";
                return input;
            }
            var fx = V8.Sin(car.yaw);
            var fz = V8.Cos(car.yaw);
            var left = (brain.stop.x - car.pos.x) * fx + (brain.stop.z - car.pos.z) * fz;
            var want = left > 0.3 ? Math.Min(DRIVE_SPEED, Math.Sqrt(2 * BRAKE_DECEL * left)) : 0;
            input.move.z = Math.Max(-1, Math.Min(1, (want - car.speed) * 0.7));
            if (want == 0 && car.speed > 0.2) input.move.z = -1;
            input.yaw = car.yaw + Math.PI;
            // Stopped (or stuck behind something for a while): out of the car.
            var stuck = world.t - brain.spawnedAt > 25;
            if (left <= 0.3 && Math.Abs(car.speed) < 0.3 || stuck)
            {
                input.move.z = 0;
                car.siren = false;
                brain.phase = "exiting";
            }
            return input;
        }

        /// <summary>Where to stand to cover the suspect: off to one side of you, so you're never in his line of fire.</summary>
        internal static Vec3 CoverSpot(World world, BackupBrain brain)
        {
            if (brain.cover != null && world.t - brain.coverAt < 1) return brain.cover;
            brain.coverAt = world.t;
            brain.cover = PickCover(world, brain);
            return brain.cover;
        }

        internal static Vec3 PickCover(World world, BackupBrain brain)
        {
            var d = world.driver.pos;
            var me = LeadOfficer(world);
            var toMe = V8.Atan2(me.pos.x - d.x, me.pos.z - d.z);
            var r = Math.Max(4, Math.Min(7, SharedMath.Dist2d(me.pos, d)));
            var eye = new Vec3 { x = d.x, y = world.driver.state == "in_car" ? 1 : 1.3, z = d.z };
            var tries = new List<Tries>();
            foreach (var a in new List<double> { 0.9, 0.6, 1.3 })
                foreach (var side in new List<double> { brain.side, -brain.side })
                    foreach (var rr in new List<double> { r, r - 1.5 })
                        tries.Add(
                            new Tries {
                                p = new Vec3 {
                                    x = d.x + V8.Sin(toMe + side * a) * rr,
                                    y = 0,
                                    z = d.z + V8.Cos(toMe + side * a) * rr,
                                },
                                side = side,
                            }
                        );
            // Somewhere he can stand, clear of you, that sees the suspect; else just somewhere clear of you.
            bool Stand(Vec3 p) => Nav.Walkable(world.level, p, p) && SharedMath.Dist2d(p, me.pos) > 2;
            var pick = tries.Find(
                x => Stand(x.p)
                && Raycast.LineOfSight(world, Raycast.Above(world, x.p, 1.35), eye)
            ) ?? tries.Find(x => Stand(x.p));
            if (pick == null) return new Vec3(world.officers.Find(o => o.ai != null).pos);
            brain.side = pick.side;
            return pick.p;
        }

        /// <summary>Walks toward `goal` (around walls) while facing `face`.</summary>
        internal static void MoveTo(
            World world,
            Officer o,
            BackupBrain brain,
            PlayerInput input,
            Vec3 goal,
            double stopAt
        )
        {
            var far = SharedMath.Dist2d(o.pos, goal);
            if (far <= stopAt)
            {
                brain.path = new List<Vec3>();
                return;
            }
            var moved = brain.goal == null || SharedMath.Dist2d(brain.goal, goal) > 1;
            if (moved || world.t - brain.pathAt > 1.5 || brain.path.Count == 0)
            {
                brain.goal = new Vec3(goal);
                brain.pathAt = world.t;
                brain.path = Nav.Walkable(world.level, o.pos, goal)
                    ? new List<Vec3> { new Vec3(goal) }
                    : Nav.FindPath(world.level, o.pos, goal) ?? new List<Vec3> { new Vec3(goal) };
            }
            while (brain.path.Count > 1 && SharedMath.Dist2d(o.pos, brain.path[0]) < 0.5) brain.path.Shift();
            var next = brain.path[0];
            // Round the edge of an open car door, not through it.
            next = PersonalSpace.RoundDoorEdge(world, o.pos, next) ?? next;
            // A shut door in his way: he opens it. A locked one stays shut.
            if (Doors.ShutDoorCrossing(world, o.pos, next) != null) WalkRules.OpenDoors(world, o.pos);
            var dx = next.x - o.pos.x;
            var dz = next.z - o.pos.z;
            var l = Js.Or(V8.Hypot(dx, dz), 1);
            var sy = V8.Sin(input.yaw);
            var cy = V8.Cos(input.yaw);
            // World direction into the officer's own frame: forward (-sin, -cos), right (cos, -sin).
            input.move.z = (dx * -sy + dz * -cy) / l;
            input.move.x = (dx * cy + dz * -sy) / l;
            // Hurry when far and not covering with the gun up.
            input.sprint = far > 9 && !input.aim && input.move.z > 0.7;
        }

        /// <summary>An order to give right now, if the suspect needs one.</summary>
        internal static string OrderFor(World world)
        {
            var d = world.driver;
            switch (d.state)
            {
                case "armed":
                    return "drop";
                case "standing":
                case "holding":
                case "reaching":
                    return "hands";
                case "hands_up":
                    return d.handsBehind ? null : "knees";
                case "kneeling":
                    return d.handsBehind ? null : "behind";
                case "flee":
                    return "stop";
                default:
                    return null;
            }
        }

        internal static bool DriverShotRecently(World world, double s)
        {
            for (int k = world.events.Count - 1; k >= 0; k--)
            {
                var e = world.events[k];
                if (world.t - e.t > s) return false;
                if (e.type == "shot" && Js.Same(e.by, "driver")) return true;
            }
            return false;
        }

        /// <summary>True when nothing but the suspect is in the way of a shot at him.</summary>
        internal static bool ClearShot(World world, Officer o)
        {
            var eye = Player.EyeOf(o);
            var d = world.driver.pos;
            if (!Raycast.LineOfSight(world, eye, Raycast.Above(world, d, SkeletonRules.CHEST_Y))) return false;
            var people = new List<Vec3>(world.officers.FindAll(
                x => x != o
                && x.alive
            ).ConvertAll(x => x.pos)) {
                Js.Spread(world.civilians.FindAll(c => c.state != "gone" && c.state != "down").ConvertAll(c => c.pos)),
            };
            return !people.Exists(
                p => SegDist(p, o.pos, d) < 1
                && SharedMath.Dist2d(p, o.pos) < SharedMath.Dist2d(d, o.pos)
            );
        }

        /// <summary>One tick of the backup officer's thinking: the input he "presses". Run while acting as him.</summary>
        public static PlayerInput BackupInput(World world, Officer o)
        {
            var brain = o.ai;
            if (!o.alive) return Idle(o);
            var car = world.cars.Find(c => c.id == BACKUP_CAR);
            if (brain.phase == "driving") return Drive(world, o, brain, car);
            if (brain.phase == "exiting")
            {
                var input = Idle(o);
                if (o.seated != true)
                {
                    brain.phase = "onFoot";
                    return input;
                }
                if (car != null && Math.Abs(car.speed) > 1)
                {
                    input.move.z = -1;
                    return input;
                }
                Press(o, input);
                return input;
            }

            var input1 = Idle(o);
            var d = world.driver;
            var dist = SharedMath.Dist2d(o.pos, d.pos);
            var me = LeadOfficer(world);
            if (brain.onSceneAt < 0 && (dist < 14 || world.t - brain.spawnedAt > 6))
            {
                brain.onSceneAt = world.t;
                var busy = d.state != "cuffed"
                && d.state != "down"
                && !d.escaped;
                MissionRules.OfficerSay(
                    world,
                    busy ? $"{BACKUP_NAME}, on scene. I've got cover, go ahead." : $"{BACKUP_NAME}, on scene."
                );
            }
            CopBarksRules.CopBarks(world, o, brain);
            // He can't see somebody who is hiding either.
            if (d.escaped || d.hide?.phase == "down")
            {
                MoveTo(world, o, brain, input1, me.pos, 3);
                return input1;
            }
            // A player on the ground comes first, unless somebody is still armed: he gets one of you up, once.
            var fallen = OfficerDown.BackupRescue(world);
            if (fallen != null && !(d.gunOut || d.knifeOut && d.state == "armed"))
            {
                input1.yaw = YawTo(o.pos, fallen.pos);
                if (SharedMath.Dist2d(o.pos, fallen.pos) < OfficerDown.REVIVE_REACH - 0.3) input1.interact = true;
                else MoveTo(world, o, brain, input1, fallen.pos, OfficerDown.REVIVE_REACH - 0.5);
                return input1;
            }
            var chest = new Vec3 {
                x = d.pos.x,
                y = d.state == "prone" || d.state == "down" ? 0.3 : SkeletonRules.CHEST_Y,
                z = d.pos.z,
            };
            var eye = Player.EyeOf(o);
            input1.yaw = YawTo(o.pos, d.pos);
            input1.pitch = V8.Atan2(chest.y - eye.y, Math.Max(0.5, dist));

            // Once they are about to lift him onto the stretcher the medics have him: nobody climbs onto it with cuffs.
            var theirs = Ems.OnGurney(world, "driver") || world.ems is { phase: "load", patient: "driver" } && o.cuffProg <= 0;
            var done = d.state == "cuffed" || d.state == "down" || theirs;
            var watch = DriverHeadedOff.DoorToWatch(world, LeadOfficer(world).pos);
            var hold = StickyDoors.DoorToHold(world) ?? (watch != null ? new DoorToHoldResult { at = watch } : null);
            var threat = d.gunOut || d.knifeOut && d.state == "armed";
            var meCuffing = HumanOfficers(world).Exists(
                x => x.cuffProg > 0
                || x.alive
                && SharedMath.Dist2d(x.pos, d.pos) < 1.6
            );
            var cuffable = d.state == "prone" || d.state == "kneeling" || d.state == "hands_up" && d.handsBehind || d.state == "struggling" || d.state == "tased" && d.t > 1;

            if (threat)
            {
                // Gun up on a deadly threat; shoot only when he is shooting, or a knife is closing on someone.
                input1.weapon = 1;
                input1.aim = true;
                var knifeClose = d.knifeOut
                && world.officers.Exists(x => x.alive && SharedMath.Dist2d(x.pos, d.pos) < 3.5)
                && d.state == "armed";
                // A gun only in his hand leaves you room to talk him into dropping it; once he fires, he's answered.
                var shooting = d.gunOut
                && d.state == "armed"
                && DriverShotRecently(world, 3);
                if ((shooting || knifeClose) && dist < 30 && ClearShot(world, o))
                {
                    if (o.ammo <= 0) input1.reload = true;
                    else
                    {
                        brain.fireToggle = !brain.fireToggle;
                        input1.fire = brain.fireToggle;
                    }
                }
                MoveTo(world, o, brain, input1, CoverSpot(world, brain), 1);
            }
            else if (cuffable && !theirs && !meCuffing && d.t > 1.2)
            {
                // You cover, he cuffs.
                input1.weapon = 0;
                var beside = dist < 3 ? EmsBeside.BesideMedics(world, o, d) : null;
                if (beside != null && o.cuffProg <= 0) MoveTo(world, o, brain, input1, beside, 0.1);
                else if (dist < 1.5 && Interactions.CanCuff(world))
                {
                    input1.interact = true;
                    input1.move = new XZ { x = 0, z = 0 };
                }
                else MoveTo(world, o, brain, input1, d.pos, Interactions.CanCuff(world) ? 1.3 : 0.6);
            }
            else if (d.state == "flee" && DriverHeadedOff.AmbushAt(world, o.pos))
            {
                // He is coming out of this very door: stand still and let him.
                input1.weapon = 0;
            }
            else if (d.state == "flee")
            {
                input1.weapon = 0;
                MoveTo(world, o, brain, input1, d.pos, 0.8);
                input1.sprint = true;
                if (dist < 1.6 && Interactions.CanTakedown(world)) Press(o, input1);
            }
            else if (done)
            {
                input1.weapon = 0;
                // The medics have him: out of their way, or they carry him right through the officer.
                var back = dist < 4.5 ? EmsBeside.OutOfTheWay(world, o, d.pos) : null;
                if (back != null) MoveTo(world, o, brain, input1, back, 0.15);
                else MoveTo(world, o, brain, input1, d.pos, 2.6);
            }
            else if (hold != null)
            {
                // You go in and talk; he has the door.
                input1.weapon = 0;
                MoveTo(world, o, brain, input1, hold.at, 0.35);
            }
            else
            {
                // Cover: pistol out at low ready, from off to your side.
                input1.weapon = 1;
                input1.aim = d.state == "reaching"
                || d.state == "holding"
                || d.state == "exiting";
                MoveTo(world, o, brain, input1, CoverSpot(world, brain), 1);
            }

            // Orders: he follows your lead. Only after you've given orders yourself (so he doesn't shout over
            // a calm talk-down), or at a weapon; only when you've gone quiet; never the same one over and over.
            var yours = d.lastCmd > brain.ownCmdAt + 0.01 ? d.lastCmd : -99;
            if (!brain.youOrdered)
                brain.youOrdered = world.events.Exists(e => e.type == "cmd" && e.group == "order" && !Js.Truthy(e.oi));
            var cmd = OrderFor(world);
            if (cmd != brain.lastOrder) brain.orderCount = 0;
            if (Js.Truthy(cmd)
                && (brain.youOrdered
                || threat)
                && brain.orderCount < 2
                && brain.onSceneAt >= 0
                && world.t >= brain.nextCmdAt
                && world.t - yours > 4
                && world.t >= world.mission.cmdReadyAt
                && dist < 14
                && Raycast.LineOfSight(world, eye, Raycast.Above(world, d.pos, 1.3)))
            {
                brain.nextCmdAt = world.t + 6;
                brain.ownCmdAt = world.t;
                brain.lastOrder = cmd;
                brain.orderCount += 1;
                input1.command = cmd;
            }
            return input1;
        }
    }
}
