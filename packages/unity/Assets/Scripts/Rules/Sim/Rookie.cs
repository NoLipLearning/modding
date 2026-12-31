// From packages/sim/src/rookie.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>
    /// The fresh-eyes rookie (first-hour plan, W1): plays the way a careful new player does, at a
    /// human pace. It reads each new prompt before acting (about four words a second), answers the radio,
    /// walks to the patrol car, drives to the call, gets out, works the suspect with the plain orders,
    /// cuffs when it can and calls Code 4. It is not good at the game on purpose; it is a measuring tool.
    ///
    /// Its choices come only from what the sim shows and its own seeded random stream, so the same seed
    /// always plays the same way. `stuck` lists the places it needed over a minute to find a next step.
    /// </summary>
    public sealed partial class Rookie
    {
        public Func<Shift, World, PlayerInput> input;
        /// <summary>Where it had no next step for over a minute: when (its own clock), where and what it was doing.</summary>
        public List<RookieStuck> stuck;
        /// <summary>Its own clock (seconds since it started), across calls and shifts.</summary>
        public Func<double> clock;
    }

    public sealed partial class RookieStuck
    {
        public double t;
        public double x;
        public double z;
        public string what;
    }

    /// <summary>
    /// How a kind of new player behaves (friends-beta plan, B6). `wps` is words a second a prompt is read
    /// at, `react` the pause before acting on it, `listenWps` how fast a spoken line is waited out (a high
    /// number means it does not wait for the sergeant to finish). `wander` is the chance a second of
    /// stopping to look around for a few seconds, the way someone who has never played a shooter does.
    /// </summary>
    public sealed partial class Persona
    {
        public string name;
        public double wps;
        public double react;
        public double listenWps;
        public double wander;
    }

    public sealed partial class Personas
    {
        public Persona rookie;
        /// <summary>Has never played a shooter: reads slowly, hesitates, stops to look around.</summary>
        public Persona green;
        /// <summary>Skims everything and acts at once; does not wait for anyone to finish talking.</summary>
        public Persona impatient;
        /// <summary>Reads every word and waits for every line.</summary>
        public Persona reader;
    }

    public sealed partial class RookieRulesShape
    {
        public double x0;
        public double z0;
        public double nx;
        public double nz;
        public byte[] ok;
    }

    public static class RookieRules
    {
        /// <summary>The plain rookie (the first-hour run) and the three AI playtesters.</summary>
        public static readonly Personas PERSONAS = new Personas {
            rookie = new Persona { name = "rookie", wps = 4, react = 0.8, listenWps = 2.7, wander = 0 },
            green = new Persona { name = "green", wps = 3, react = 2, listenWps = 2.4, wander = 0.05 },
            impatient = new Persona { name = "impatient", wps = 10, react = 0.25, listenWps = 12, wander = 0 },
            reader = new Persona { name = "reader", wps = 2.2, react = 1.4, listenWps = 2.2, wander = 0 },
        };

        /// <summary>No progress for this long counts as a stuck point.</summary>
        internal const double STUCK_S = 60;

        /// <summary>On a call this long with nothing left to try, it calls Code 4 anyway.</summary>
        internal const double GIVE_UP_S = 150;

        internal static double Words(string s) => s.SplitBy(Js.Re(@"\s+", "")).FindAll(x => Js.Truthy(x)).Count;

        internal static double Dist2d(XZ a, XZ b) => V8.Hypot(a.x - b.x, a.z - b.z);

        internal static double YawTo(XZ from, XZ to) => V8.Atan2(-(to.x - from.x), -(to.z - from.z));

        public static Rookie RookieBot(double seed, Persona persona = null)
        {
            persona ??= PERSONAS.rookie;
            var rng = RngRules.CreateRng(Js.Ushr(Js.Xor32(seed, 0x20091e5f), 0));
            var WPS = persona.wps;
            var REACT = persona.react;
            var LISTEN_WPS = persona.listenWps;
            // Looking around: until when (its own clock), and which way it turns meanwhile.
            double wanderUntil = -1;
            double wanderTurn = 0;
            var wanderRng = RngRules.CreateRng(Js.Ushr(Js.Xor32(seed, 0x5a173c1d), 0));
            double clock = 0;
            var stuck = new List<RookieStuck>();
            // Reading: the prompt being read, and when the rookie is done with it.
            var reading = "";
            double readUntil = 0;
            // Walking and driving: the path to the current goal.
            var path = new List<Vec3>();
            Vec3 pathGoal = null;
            double pathAt = -99;
            // On foot: where it was a tick ago, and how long it has not moved while trying to.
            var lastPos = new XZ { x = 0, z = 0 };
            double stall = 0;
            // Driving: stuck behind something (seconds), and backing out until.
            double wedged = 0;
            double reverseUntil = -1;
            double reverseSteer = 0;
            // Passing a stopped car: which side (m, + is to the right), until when.
            double passSide = 0;
            double passUntil = -1;
            // Talking: the last order given, and when; what it has already done on this call.
            double lastCmd = -99;
            string lastCmdId = null;
            var done = new JsSet<string>();
            World callWorld = null;
            // The call it gave up driving to and walks to instead.
            double walkingIn = -1;
            double onSceneAt = 0;
            // Progress: a signature of what is going on, and when it last changed.
            var sig = "";
            double sigAt = 0;
            var sigPos = new XZ { x = 0, z = 0 };
            var stuckLogged = false;

            // True once the rookie has read `text` (keyed by `key`): a new key starts the reading pause.
            bool Read(string key, string text, double? wpsGiven = null)
            {
                double wps = wpsGiven ?? WPS;
                if (key != reading)
                {
                    reading = key;
                    readUntil = clock + REACT + Words(text) / wps + rng.Range(0, 0.6);
                }
                return clock >= readUntil;
            }

            // A use-key press: down on one tick, up on the next.
            // (At most one a second: a press every other tick would open a door and shut it again.)
            double lastPress = -99;
            void Press(World w, PlayerInput input)
            {
                if (clock - lastPress < 1 || w.officer.lastInteract) return;
                input.interact = true;
                lastPress = clock;
            }

            // Gives an order (or asks a story question, `ask:`), at most one every `gap` seconds.
            bool Say(PlayerInput input, string id, double gap = 3)
            {
                if (clock - lastCmd < gap) return false;
                if (id.Starts("ask:")) input.ask = id.Slice(4);
                else input.command = id;
                lastCmd = clock;
                lastCmdId = id;
                return true;
            }

            // Walks the officer toward `goal` around walls, facing where it goes; true once within `stopAt`.
            bool WalkTo(World w, PlayerInput input, Vec3 goal, double stopAt, bool face = true)
            {
                var o = w.officer;
                var far = Dist2d(o.pos, goal);
                if (far <= stopAt) return true;
                if (pathGoal == null || Dist2d(pathGoal, goal) > 1 || clock - pathAt > 1.5 || path.Count == 0)
                {
                    pathGoal = new Vec3(goal);
                    pathAt = clock;
                    path = Nav.Walkable(w.level, o.pos, goal)
                        ? new List<Vec3> { new Vec3(goal) }
                        : Nav.FindPath(w.level, o.pos, goal) ?? new List<Vec3> { new Vec3(goal) };
                }
                while (path.Count > 1 && Dist2d(o.pos, path[0]) < 0.6) path.Shift();
                var next = path[0];
                // Facing the way it walks (or, when stuck, the way it wants to go: a door there gets tried).
                if (face || stall > 1) input.yaw = YawTo(o.pos, next);
                var dx = next.x - o.pos.x;
                var dz = next.z - o.pos.z;
                var l = Js.Or(V8.Hypot(dx, dz), 1);
                var sy = V8.Sin(input.yaw);
                var cy = V8.Cos(input.yaw);
                input.move.z = (dx * -sy + dz * -cy) / l;
                input.move.x = (dx * cy + dz * -sy) / l;
                input.sprint = far > 12;
                // Not getting anywhere: probably a closed door. Try the handle, then (much later) kick it.
                var moved = Dist2d(o.pos, lastPos);
                lastPos = new XZ { x = o.pos.x, z = o.pos.z };
                stall = moved < 0.01 ? stall + Types.DT : Math.Max(0, stall - Types.DT * 0.5);
                // (Not beside the car: there the handle is the car door, and it would just get back in.)
                // Only a shut door: pressing beside one already open (snagged on its frame) would shut it again,
                // and the rookie then stood at the 3B back door for a minute opening and shutting it.
                var di = Doors.NearestDoor(w);
                if (stall > 1.2 && VehicleRules.ReachableSeat(w) == null && di >= 0 && !w.doors[(int)di].open)
                    Press(w, input);
                // Something not on the map (a car) in the way: step back and sideways round it.
                if (stall > 2.5)
                {
                    double side = Js.Truthy(Math.Floor(stall / 3) % 2) ? 1 : -1;
                    input.move.z = -0.5;
                    input.move.x = side;
                }
                if (stall > 8 && Math.Floor(stall * 2) % 4 == 0) input.kick = true;
                if (stall > 12)
                {
                    stall = 0;
                    path = new List<Vec3>();
                }
                return false;
            }

            // Up to him with the cuffs. With a shut door or a wall between them it keeps walking, round and in.
            void CuffHim(World w, PlayerInput input)
            {
                if (WalkTo(w, input, w.driver.pos, Interactions.CanCuff(w) ? 1.5 : 0.7, false)) input.interact = true;
                else if (stall > 1.2
                    && Math.Floor(clock * 2) % 2 == 0
                    && w.doors.At(Doors.NearestDoor(w))?.locked == true)
                    input.kick = true;
            }

            // Drives the car toward `goal` along a walking path (good enough for a rookie), backing out when wedged.
            bool DriveTo(World w, PlayerInput input, Vehicle car, Vec3 goal)
            {
                if (pathGoal == null || Dist2d(pathGoal, goal) > 1 || clock - pathAt > 4 || path.Count == 0)
                {
                    pathGoal = new Vec3(goal);
                    pathAt = clock;
                    path = KeepRight(RoadPath(w.level, car.pos, goal));
                }
                while (path.Count > 1 && Dist2d(car.pos, path[0]) < 6) path.Shift();
                var end = path.At(-1) ?? goal;
                var next = path.At(0) ?? goal;
                // A car stopped in the way: pull out and pass it on whichever side has road.
                var fx = V8.Sin(car.yaw);
                var fz = V8.Cos(car.yaw);
                var blocker = w.cars.Find(
                    x =>
                    {
                        if (x == car) return false;
                        var ax = (x.pos.x - car.pos.x) * fx + (x.pos.z - car.pos.z) * fz;
                        var lat = (x.pos.x - car.pos.x) * fz - (x.pos.z - car.pos.z) * fx;
                        return ax > 1
                        && ax < 10
                        && Math.Abs(lat) < 2.4
                        && Math.Abs(x.speed) < 2;
                    }
                );
                if (blocker != null && clock > passUntil)
                {
                    var g = RoadGrid(w.level);
                    bool Road(double x, double z)
                    {
                        var i = Math.Floor((x - g.x0) / CELL);
                        var j = Math.Floor((z - g.z0) / CELL);
                        return i >= 0
                        && j >= 0
                        && i < g.nx
                        && j < g.nz
                        && Js.Truthy(g.ok.At(i + j * g.nx));
                    }
                    var side = new List<double> { 3.5, -3.5 }.First(
                        sd => Road(blocker.pos.x + fz * sd, blocker.pos.z - fx * sd)
                    ) ?? 3.5;
                    passSide = side;
                    passUntil = clock + 4;
                }
                if (clock < passUntil)
                    next = new Vec3 {
                        x = car.pos.x + fx * 8 + fz * passSide,
                        y = 0,
                        z = car.pos.z + fz * 8 - fx * passSide,
                    };
                var err = SharedMath.WrapAngle(V8.Atan2(next.x - car.pos.x, next.z - car.pos.z) - car.yaw);
                input.yaw = car.yaw + Math.PI;
                if (clock < reverseUntil)
                {
                    input.move.z = -1;
                    input.move.x = reverseSteer;
                    return false;
                }
                var left = Dist2d(car.pos, end);
                var want = Math.Min(11, left * 0.8) * (Math.Abs(err) > 0.7 ? 0.45 : 1);
                input.move.z = Math.Max(-1, Math.Min(1, (want - car.speed) * 0.5));
                input.move.x = Math.Max(-1, Math.Min(1, -err * 1.6));
                wedged = input.move.z > 0.3 && Math.Abs(car.speed) < 0.4 ? wedged + Types.DT : 0;
                if (wedged > 2.5)
                {
                    wedged = 0;
                    reverseUntil = clock + 1.6;
                    reverseSteer = -input.move.x;
                    path = new List<Vec3>();
                }
                return left < 3 && Math.Abs(car.speed) < 0.5;
            }

            // One step of the ride-along: do whatever the current step's condition asks.
            Shift curShift = null;
            void TutorialStep(World w, PlayerInput input)
            {
                var tut = w.mission.tut;
                var step = w.incident.tutorial.At(tut.step);
                // The sergeant says each step out loud: a new player listens to him before acting.
                if (step == null || !Read($"tut:{Js.Str(tut.step)}", step.say ?? step.caption, LISTEN_WPS)) return;
                DoCondition(w, input, step.done);
            }

            // The first condition not yet met, done the plain way.
            void DoCondition(World w, PlayerInput input, Condition c)
            {
                if (c.all != null)
                {
                    object next = c.all.Find(x => !Met(w, (Condition)x));
                    if (Js.Truthy(next)) DoCondition(w, input, (Condition)next);
                    return;
                }
                if (c.any != null)
                {
                    DoCondition(w, input, (Condition)c.any[0]);
                    return;
                }
                var o = w.officer;
                if (c.flag != null)
                {
                    // The ride-along's patrol steps (plan W3): walk to the car, get in, lights, answer, drive.
                    var car = w.cars.Find(x => x.ai == null && x.police);
                    if ((c.flag == "did:nearCar"
                        || c.flag == "did:seated")
                        && car != null
                        && VehicleRules.SeatOf(w, 0) == null)
                    {
                        if (WalkTo(w, input, VehicleRules.CarPoint(car, VehicleRules.DOORS[0]), 0.7)
                            && c.flag == "did:seated")
                            Press(w, input);
                    }
                    else if (c.flag == "did:lights")
                        input.flashlightToggle = !done.Has("lights")
                        && Js.Then(done.Add("lights"), true);
                    else if (c.flag == "shift:answered") input.answer = true;
                    else if (c.flag == "shift:onScene" && curShift != null) Patrol(curShift, w, input);
                    else if (c.flag == "did:moved") input.move.z = 1;
                    else if (c.flag == "did:looked") input.yaw = o.yaw + 0.05;
                    else if (c.flag == "did:light")
                        input.flashlightToggle = !done.Has("light")
                        && Js.Then(done.Add("light"), true);
                    else if (c.flag == "did:notes") input.notes = true;
                    else if (c.flag == "did:pistol") input.weapon = 1;
                    else if (c.flag == "did:taser") input.weapon = 2;
                    else if (c.flag == "did:holster") input.weapon = 0;
                    return;
                }
                var d = Suspects.MainSuspect(w);
                if (c.near != null)
                {
                    var p = Points.PointAt(w, c.near);
                    if (p != null) WalkTo(w, input, p, c.radius.Value * 0.6);
                    return;
                }
                if (c.state != null)
                {
                    input.yaw = YawTo(o.pos, d.pos);
                    if (c.state.Contains("kneeling")) Say(input, "knees");
                    return;
                }
                if (c.@event != null)
                {
                    input.yaw = YawTo(o.pos, d.pos);
                    var id = Js.FromTable<ISceneCastIncCivilians>(c.where)?.id;
                    if (c.@event == "cmd" || c.@event == "ask" && !Js.Truthy(id)) Say(input, "engine");
                    else if (c.@event == "ask") Say(input, $"ask:{id}");
                    else if (c.@event == "exit") Say(input, "out");
                    else if (c.@event == "cuffed")
                    {
                        CuffHim(w, input);
                    }
                    else if (c.@event == "search")
                    {
                        if (WalkTo(w, input, d.pos, 1.4, false)) Say(input, "search");
                    }
                    else if (c.@event == "end") input.clear = true;
                }
            }

            bool Met(World w, Condition c)
            {
                if (c.flag != null) return w.mission.flags.Contains(c.flag);
                if (c.all != null) return c.all.TrueForAll(x => Met(w, (Condition)x));
                if (c.any != null) return c.any.Exists(x => Met(w, (Condition)x));
                return false;
            }

            // Patrol: answer the radio, get in the car, drive to the call.
            void Patrol(Shift shift, World w, PlayerInput input)
            {
                var c = ShiftRules.PendingCall(shift);
                var seat = VehicleRules.SeatOf(w, 0);
                if (c?.state == "offered")
                {
                    var line = shift.radio.At(-1)?.text ?? c.kind;
                    if (Read($"offer:{Js.Str(c.n)}", line)) input.answer = true;
                    return;
                }
                if (c?.state != "enRoute") return;
                var car = w.cars.Find(x => x.id == "unit") ?? w.cars.At(0);
                if (seat == null && c.pursuit == true && car != null && SpikeStep(w, input, car, c.siteId)) return;
                if (seat == null)
                {
                    if (car == null || walkingIn == c.n)
                    {
                        WalkTo(w, input, c.at, 2);
                        return;
                    }
                    var door = VehicleRules.CarPoint(car, VehicleRules.DOORS[0]);
                    if (WalkTo(w, input, door, 0.7)) Press(w, input);
                    return;
                }
                // At the end of the road and still not there: park, get out and walk the rest.
                if (DriveTo(w, input, seat.car, c.at) || walkingIn == c.n)
                {
                    walkingIn = c.n;
                    Press(w, input);
                }
            }

            // The spike-strip pursuit, once out of the car (plan K7): the trunk, then the side of the road at
            // the marker, face across, throw, step back. False when there is nothing to do here (drive first).
            bool SpikeStep(World w, PlayerInput input, Vehicle car, string pointId)
            {
                var point = PursuitRail.SpikePoints(w.level).Find(x => x.id == pointId);
                if (point == null || w.pursuit == null || w.pursuit.phase == "over") return false;
                var o = w.officer;
                // Across the road: square to the runner's path where it passes the point.
                double best = 0;
                var bestD = double.PositiveInfinity;
                for (int i = 0; i + 1 < point.path.Count; i++)
                {
                    var a = point.path[i];
                    var b = point.path[i + 1];
                    var d = Dist2d(a, point.at) + Dist2d(b, point.at) - Dist2d(a, b);
                    if (d < bestD)
                    {
                        bestD = d;
                        best = i;
                    }
                }
                var a1 = point.path[(int)best];
                var b1 = point.path[(int)(best + 1)];
                var l = Js.Or(Dist2d(a1, b1), 1);
                var nx = -(b1.z - a1.z) / l;
                var nz = (b1.x - a1.x) / l;
                // Throw from whichever side of the road the officer is on.
                if ((o.pos.x - point.at.x) * nx + (o.pos.z - point.at.z) * nz > 0)
                {
                    nx = -nx;
                    nz = -nz;
                }
                var back = 0.7 + Spikes.STRIP_LEN / 2;
                var stand = new Vec3 { x = point.at.x - nx * back, y = 0, z = point.at.z - nz * back };
                if (Js.Truthy(w.strips?.Count))
                {
                    // Laid: off the road and watch.
                    WalkTo(w, input, new Vec3 { x = stand.x - nx * 3, y = 0, z = stand.z - nz * 3 }, 0.8);
                    input.yaw = YawTo(o.pos, point.at);
                    return true;
                }
                if (o.strip == true)
                {
                    if (!WalkTo(w, input, stand, 0.5)) return true;
                    input.yaw = V8.Atan2(-nx, -nz);
                    if (Read($"throw:{pointId}", "Throw the spike strip across the road")
                        && Math.Abs(SharedMath.WrapAngle(o.yaw - input.yaw)) < 0.05)
                        Press(w, input);
                    return true;
                }
                if (WalkTo(w, input, VehicleRules.CarPoint(car, Spikes.TRUNK), 0.6)) Press(w, input);
                return true;
            }

            // On a call: out of the car, then the plain procedure for whatever state the suspect is in.
            void OnCall(World w, PlayerInput input)
            {
                if (w != callWorld)
                {
                    callWorld = w;
                    onSceneAt = clock;
                    done.Clear();
                    lastCmd = -99;
                    lastCmdId = null;
                    path = new List<Vec3>();
                }
                var o = w.officer;
                var seat = VehicleRules.SeatOf(w, 0);
                if (seat != null)
                {
                    if (Math.Abs(seat.car.speed) > 0.5) input.move.z = -1;
                    else if (Read($"arrive:{w.incident.id}", w.incident.title)) Press(w, input);
                    return;
                }
                var d = Suspects.MainSuspect(w);
                var dist = Dist2d(o.pos, d.pos);
                input.yaw = YawTo(o.pos, d.pos);
                input.pitch = V8.Atan2(1.2 - 1.38, Math.Max(dist, 0.5));
                var left = clock - onSceneAt;
                if (left > GIVE_UP_S
                    && Interactions.CanClear(w)
                    || d.escaped
                    || d.state == "down"
                    || d.state == "cuffed"
                    && done.Has("search"))
                {
                    if (d.state == "down" && !done.Has("ems"))
                    {
                        if (Say(input, "ems")) done.Add("ems");
                        return;
                    }
                    if (clock - lastCmd > 3) input.clear = true;
                    return;
                }
                switch (d.state)
                {
                    case "armed":
                        input.weapon = 2;
                        input.aim = true;
                        if (dist < 9) input.move.z = -0.6;
                        Say(input, "drop");
                        if (clock - onSceneAt > 25 && dist < 7 && rng.Next() < 0.02) input.fire = true;
                        return;
                    case "in_car":
                        if (!WalkTo(w, input, d.pos, 2.2, false)) return;
                        input.yaw = YawTo(o.pos, d.pos);
                        // Someone out cold at the wheel: the screen offers "Render aid".
                        if (Interactions.CanAid(w))
                        {
                            if (Read($"aid:{w.incident.id}", "Render aid")) input.aid = true;
                            return;
                        }
                        if (!done.Has("license"))
                        {
                            if (Say(input, "ask:license")) done.Add("license");
                        }
                        else if (!done.Has("warn"))
                        {
                            if (Say(input, "warn", 8)) done.Add("warn");
                        }
                        else if (clock - onSceneAt > 60 && !Interactions.CanClear(w))
                        {
                            // A warning didn't settle it (he has a warrant, or won't play along): out of the car.
                            Say(input, "out", 8);
                        }
                        else if (clock - lastCmd > 6) input.clear = true;
                        return;
                    case "standing":
                    case "holding":
                    case "reaching":
                    case "exiting":
                    case "rising":
                        input.weapon = 0;
                        WalkTo(w, input, d.pos, 4, false);
                        Say(input, lastCmdId == "hands" ? "knees" : "hands", 3.5);
                        return;
                    case "flee":
                        WalkTo(w, input, d.pos, 2, false);
                        Say(input, "stop");
                        return;
                    case "hands_up":
                        // Told once that he can't kneel, a new player walks up and cuffs him as he is.
                        if (d.handsBehind || lastCmdId == "knees" && StageRules.Tied(d))
                        {
                            CuffHim(w, input);
                        }
                        else Say(input, "knees");
                        return;
                    case "kneeling":
                    case "prone":
                    case "tased":
                    case "struggling":
                        if (!d.handsBehind && d.state == "kneeling" && !done.Has("behind"))
                        {
                            if (Say(input, "behind")) done.Add("behind");
                            return;
                        }
                        CuffHim(w, input);
                        return;
                    case "cuffed":
                        if (WalkTo(w, input, d.pos, 1.4, false) && Say(input, "search")) done.Add("search");
                        return;
                }
            }

            // A stuck point is where a new player would ask a friend "what do I do?". The friend takes the
            // mouse: on foot on a call, the officer is put beside the suspect; in the car, beside the call.
            // Each one is listed in `stuck`, so the report counts the help given.
            void HelpOut(Shift shift, World w)
            {
                var o = w.officer;
                var c = shift != null ? ShiftRules.PendingCall(shift) : null;
                var to = shift != null
                && shift.call == null
                    ? c?.at
                    : w.opts.patrol == true ? null : Suspects.MainSuspect(w).pos;
                if (to == null) return;
                var seat = VehicleRules.SeatOf(w, 0);
                if (seat != null)
                {
                    seat.car.pos = new Vec3 { x = to.x + 4, y = 0, z = to.z };
                    seat.car.speed = 0;
                }
                else
                {
                    o.pos = new Vec3 { x = to.x + 1.2, y = 0, z = to.z };
                }
                path = new List<Vec3>();
                stall = 0;
            }

            void Track(Shift shift, World w)
            {
                var d = w.incident != null && w.opts.patrol != true ? Suspects.MainSuspect(w).state : "";
                var s = new List<object> {
                    shift?.calls.Count ?? 0,
                    shift != null ? ShiftRules.PendingCall(shift)?.state ?? "" : "",
                    shift?.call != null ? "call" : "patrol",
                    (object)w.mission.tut?.step ?? "",
                    d,
                }.Join("|");
                // Progress is a new step, or getting 8 m from where the last progress was (pacing on the spot,
                // or in and out of the car, is not).
                var o = w.officer.pos;
                if (s != sig || Dist2d(o, sigPos) > 8)
                {
                    sig = s;
                    sigAt = clock;
                    sigPos = new XZ { x = o.x, z = o.z };
                    stuckLogged = false;
                }
                else if (!stuckLogged
                    && clock - sigAt > STUCK_S
                    && Js.Truthy(
                        shift != null ? (object)((IShiftCallOrWorld)ShiftRules.PendingCall(shift) ?? shift.call) : true
                    ))
                {
                    stuckLogged = true;
                    stuck.Add(new RookieStuck { t = clock, x = o.x, z = o.z, what = Js.Or(reading, s) });
                    HelpOut(shift, w);
                    sigAt = clock;
                    stuckLogged = false;
                }
            }

            return new Rookie {
                stuck = stuck,
                clock = () => clock,
                input = (shift, w) =>
                {
                    clock += Types.DT;
                    var input = WorldRules.EmptyInput(w);
                    Track(shift, w);
                    if (!w.officer.alive) return input;
                    curShift = shift;
                    // The green player stops now and then to look around (its own stream, so the plain rookie's
                    // choices stay exactly as they were).
                    if (persona.wander > 0 && VehicleRules.SeatOf(w, 0) == null)
                    {
                        if (clock < wanderUntil)
                        {
                            input.yaw = w.officer.yaw + wanderTurn * Types.DT;
                            return input;
                        }
                        if (wanderRng.Next() < persona.wander * Types.DT)
                        {
                            wanderUntil = clock + 2 + wanderRng.Next() * 4;
                            wanderTurn = (wanderRng.Next() - 0.5) * 2;
                        }
                    }
                    var tutOn = w.mission.tut != null
                    && w.incident.tutorial != null ? (Js.Let(w.opts.patrol != true, out var t1) ? t1 : w.opts.rideAlong) : (bool?)null;
                    if (tutOn == true && w.incident.tutorial.At(w.mission.tut.step) != null) TutorialStep(w, input);
                    else if (shift != null && shift.call == null) Patrol(shift, w, input);
                    else OnCall(w, input);
                    return input;
                },
            };
        }

        /// <summary>
        /// Moves a driving path over to the right-hand side of the road (the way traffic runs), so the rookie
        /// does not meet the town's cars head on. The last point, the place it is going, stays where it is.
        /// </summary>
        internal static List<Vec3> KeepRight(List<Vec3> path, double by = 1.6)
        {
            XZ Unit(Vec3 a, Vec3 b)
            {
                var dx = b.x - a.x;
                var dz = b.z - a.z;
                var l = Js.Or(V8.Hypot(dx, dz), 1);
                // The right-hand side of a car heading (dx, dz) is (-dz, dx).
                return new XZ { x = -dz / l, z = dx / l };
            }
            return path.Map(
                (p, i) =>
                {
                    var next = path.At(i + 1);
                    if (next == null) return p;
                    var n2 = Unit(p, next);
                    var prev = path.At(i - 1);
                    var n1 = prev != null ? Unit(prev, p) : n2;
                    var sx = n1.x + n2.x;
                    var sz = n1.z + n2.z;
                    var sl = Js.Or(V8.Hypot(sx, sz), 1);
                    var n = new XZ { x = sx / sl, z = sz / sl };
                    // At a corner the bisector needs to be longer to keep the same distance from both legs.
                    var k = by / Math.Max(0.6, n.x * n2.x + n.z * n2.z);
                    return new Vec3(p) { x = p.x + n.x * k, z = p.z + n.z * k };
                }
            );
        }

        /// <summary>Road cells (2 m) a car can use, per level: inside a road strip (cells by the kerb cost more).</summary>
        internal const double CELL = 2;

        internal static readonly WeakMap<object, RookieRulesShape> roadGrids = new WeakMap<object, RookieRulesShape>();

        internal static RookieRulesShape RoadGrid(Level level)
        {
            var had = roadGrids.Get(level);
            if (had != null) return had;
            var b = level.bounds;
            var x0 = b.minX;
            var z0 = b.minZ;
            var nx = Math.Ceiling((b.maxX - b.minX) / CELL);
            var nz = Math.Ceiling((b.maxZ - b.minZ) / CELL);
            var ok = new byte[(int)(nx * nz)];
            foreach (var s in level.surfaces ?? new List<LevelSurfaces>())
            {
                if (s.kind != "road") continue;
                var a = s.area;
                for (int i = 0; i < nx; i++)
                {
                    for (int j = 0; j < nz; j++)
                    {
                        var x = x0 + (i + 0.5) * CELL;
                        var z = z0 + (j + 0.5) * CELL;
                        if (x > a.minX && x < a.maxX && z > a.minZ && z < a.maxZ) ok[(int)(i + j * nx)] = (byte)1;
                    }
                }
            }
            var g = new RookieRulesShape { x0 = x0, z0 = z0, nx = nx, nz = nz, ok = ok };
            roadGrids.Set(level, g);
            return g;
        }

        /// <summary>
        /// The way along the roads from `from` to the road spot nearest `to` (cell centres, with straight
        /// runs merged). Off the road map entirely, it is just the straight line.
        /// </summary>
        public static List<Vec3> RoadPath(Level level, Vec3 from, Vec3 to)
        {
            var g = RoadGrid(level);
            double CellOf(XZ p)
            {
                var i = Math.Floor((p.x - g.x0) / CELL);
                var j = Math.Floor((p.z - g.z0) / CELL);
                return i >= 0 && j >= 0 && i < g.nx && j < g.nz ? i + j * g.nx : -1;
            }
            Vec3 Centre(double c) =>
                new Vec3 { x = g.x0 + (c % g.nx + 0.5) * CELL, y = 0, z = g.z0 + (Math.Floor(c / g.nx) + 0.5) * CELL };
            double Nearest(XZ p)
            {
                double best = -1;
                var bd = double.PositiveInfinity;
                for (int c = 0; c < g.ok.Length; c++)
                {
                    if (!Js.Truthy(g.ok.At(c))) continue;
                    var q = Centre(c);
                    var d = V8.Pow(q.x - p.x, 2) + V8.Pow(q.z - p.z, 2);
                    if (d < bd)
                    {
                        bd = d;
                        best = c;
                    }
                }
                return best;
            }
            var start = Js.Truthy(g.ok.At(CellOf(from))) ? CellOf(from) : Nearest(from);
            var goal = Nearest(to);
            if (start < 0 || goal < 0) return new List<Vec3> { new Vec3(to) };
            // A cell next to a non-road cell is by the kerb: keep to the middle of the road.
            bool Kerb(double c)
            {
                var ci = c % g.nx;
                var cj = Math.Floor(c / g.nx);
                for (int di = -1; di <= 1; di++)
                {
                    for (int dj = -1; dj <= 1; dj++)
                    {
                        var i = ci + di;
                        var j = cj + dj;
                        if (i < 0 || j < 0 || i >= g.nx || j >= g.nz || !Js.Truthy(g.ok.At(i + j * g.nx))) return true;
                    }
                }
                return false;
            }
            // Plain A* over the road cells, 8 neighbours.
            var cost = new double[g.ok.Length].Fill(double.PositiveInfinity);
            var prev = new int[g.ok.Length].Fill(-1);
            var open = new List<double> { start };
            cost[(int)start] = 0;
            double H(double c)
            {
                var a = Centre(c);
                var b = Centre(goal);
                return V8.Hypot(a.x - b.x, a.z - b.z);
            }
            while (open.Count != 0)
            {
                double k = 0;
                for (int n = 1; n < open.Count; n++)
                    if (cost[(int)open[n]] + H(open[n]) < cost[(int)open[(int)k]] + H(open[(int)k])) k = n;
                var c = open.Splice(k, 1)[0];
                if (c == goal) break;
                var ci = c % g.nx;
                var cj = Math.Floor(c / g.nx);
                for (int di = -1; di <= 1; di++)
                {
                    for (int dj = -1; dj <= 1; dj++)
                    {
                        if (di == 0 && dj == 0) continue;
                        var i = ci + di;
                        var j = cj + dj;
                        if (i < 0 || j < 0 || i >= g.nx || j >= g.nz) continue;
                        var n = i + j * g.nx;
                        if (!Js.Truthy(g.ok.At(n))) continue;
                        var nc = cost[(int)c] + (di != 0 && dj != 0 ? 1.414 : 1) * CELL * (Kerb(n) ? 4 : 1);
                        if (nc < cost[(int)n])
                        {
                            if (cost.At(n) == double.PositiveInfinity) open.Add(n);
                            cost[(int)n] = nc;
                            prev[(int)n] = (int)c;
                        }
                    }
                }
            }
            if (prev[(int)goal] < 0 && goal != start) return new List<Vec3> { new Vec3(to) };
            var cells = new List<double>();
            for (double c = goal; c >= 0; c = prev[(int)c])
            {
                cells.Add(c);
                if (c == start) break;
            }
            cells.Reversed();
            // Keep only the corners.
            var @out = new List<Vec3>();
            for (int n = 0; n < cells.Count; n++)
            {
                var a = cells.At(n - 1);
                var b = cells[n];
                var c = cells.At(n + 1);
                if (a == null || c == null || b - a.Value != c.Value - b) @out.Add(Centre(b));
            }
            return @out;
        }
    }
}
