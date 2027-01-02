// From packages/sim/src/world.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class WorldRules
    {
        internal static string RollIntent(World world)
        {
            var mode = world.opts.driverMode;
            if (mode == "asHappened") return world.incident.asHappened.intent;
            if (mode != "random") return mode;
            var r = world.rng.Next();
            var part1 = Modifiers.ModIntentOdds(world.incident.intents, world.opts.mods);
            var fight = part1.fight;
            var comply = part1.comply;
            return r < fight ? "fight" : r < fight + comply ? "comply" : "flee";
        }

        public static Officer NewOfficer(Equipment eq, Vec3 start)
        {
            return new Officer {
                pos = new Vec3(start),
                vel = new Vec3 { x = 0, y = 0, z = 0 },
                yaw = Math.PI,
                pitch = 0,
                crouch = false,
                hp = 100,
                alive = true,
                weapon = 0,
                ammo = eq.pistol.magSize,
                mags = eq.pistol.mags,
                taser = 1,
                taserSpares = eq.taser.spareCartridges,
                pepper = eq.pepper.charges,
                aimBlend = 0,
                recoil = 0,
                nextShot = 0,
                reloadUntil = 0,
                reloadDoneAt = 0,
                taserDoneAt = 0,
                fl = true,
                cuffProg = 0,
                taserLink = -1,
                deathT = 0,
                lastFire = false,
                lastInteract = false,
                kickReadyAt = 0,
                autoCuff = false,
                lean = 0,
            };
        }

        internal static Driver NewDriver(Vec3 seat, bool onFoot)
        {
            var pose = onFoot ? SkeletonRules.POSES["idle"] : SkeletonRules.POSES["sit"];
            return new Driver {
                state = onFoot ? "standing" : "in_car",
                t = 0,
                pos = new Vec3(seat),
                yaw = 0,
                hp = 100,
                intent = "comply",
                compliance = 20,
                lastCmd = -99,
                cmdCount = new Table<double?>(),
                beatAt = 0,
                beatDone = false,
                beatExt = 0,
                lastBeatCompliance = 0,
                gunOut = false,
                knifeOut = false,
                phoneOut = false,
                fireCd = 0,
                path = new List<Vec3>(),
                pathAt = 0,
                firstShot = 1,
                wounded = false,
                legHits = 0,
                wounds = Js.Filled<double>(11, default).Fill(0),
                bleed = 0,
                dripAt = null,
                drips = 0,
                bleedClock = 0,
                staggerUntil = 0,
                fledOnce = false,
                escaped = false,
                speakAt = 0,
                exitAt = 25,
                aided = false,
                runPhase = 0,
                flinch = 0,
                deadLogged = false,
                bledOut = false,
                pose = pose.Slice(),
                blend = pose.Slice(),
                doorAngle = 0,
                ragdoll = null,
                ragdolled = false,
                rise = 0,
                tasedCount = 0,
                settledLogged = false,
                prevPose = pose.Slice(),
                prevPos = new Vec3(seat),
                prevYaw = 0,
                mood = new Mood(DriverMood.MOOD_START["comply"]),
                temper = DriverTemper.NewTemper(),
                stayKneel = false,
                facingAway = false,
                walkBack = false,
                story = null,
                personality = null,
                askedQ = new List<string>(),
                followQ = new List<string>(),
                followQUntil = 0,
                tell = null,
                pending = null,
                handsBehind = false,
                waistGun = false,
                drawAt = 0,
                surrenderAt = 0,
                stallOuts = 0,
                jumpMode = 0,
                jumpDelay = 4,
                atWindowAt = -1,
                liedAboutCar = false,
                slump = null,
                reviveAt = 0,
                brawl = null,
                brawlSeenAt = -1,
                punchT = 0,
            };
        }

        /// <summary>A role's spawn point by name; unknown names are a content error.</summary>
        internal static Vec3 RolePoint(IParkedCarWorld w, string name, string fallback)
        {
            var p = Points.PointAt((IGeometryNowWorld)w, name ?? fallback);
            if (p == null) throw new Exception($"level {w.level.id} has no point \"{(name ?? fallback)}\"");
            return p;
        }

        /// <summary>Sites in this level that fit the incident's kind, in file order.</summary>
        public static List<Site> MatchingSites(Level level, IIncident incident)
        {
            var fits = (level.sites ?? new List<Site>()).FindAll(s => s.kinds.Contains(incident.site.kind));
            // A story call is written for one place: it keeps the first site of its kind (the original).
            return incident.@case != null ? fits.Slice(0, 1) : fits;
        }

        /// <summary>
        /// Where the call happens. A level without sites hosts the call on its own points; otherwise the
        /// named site (or the first that fits) must be tagged with the incident's kind.
        /// </summary>
        internal static Site PickSite(Level level, IIncident incident, double seed, string id = null)
        {
            if (!Js.Truthy(level.sites?.Count))
            {
                if (Js.Truthy(id)) throw new Exception($"level {level.id} has no sites (asked for \"{id}\")");
                return null;
            }
            var fits = MatchingSites(level, incident);
            // Each run of a call that fits several places happens at one of them, picked by the seed (without
            // touching the run's dice, so everything else about a seed stays the same).
            var site = Js.Truthy(id)
                ? fits.Find(s => s.id == id)
                : fits.At(Js.Ushr(Js.Imul(Js.Xor32(seed, 0x5bd1e995), 2654435761d), 0) % fits.Count);
            if (site == null)
                throw new Exception($"level {level.id} has no {(Js.Truthy(id) ? $"site \"{id}\" for" : "site for")} kind \"{incident.site.kind}\"");
            return site;
        }

        public static World CreateWorld(Level level, IIncident incident, IWorldOpts opts)
        {
            var equipment = opts.equipment ?? EquipmentRules.DEFAULT_EQUIPMENT;
            // The call's own pieces stand at the place it happens (see shared stage.ts).
            var site = opts.patrol == true
                ? null
                : SharedStageSite.DressSite(
                    level,
                    opts.siteDef ?? PickSite(level, incident, opts.seed, opts.site),
                    incident
                );
            // The site's own cars, lamps and rooms join the shared map for this call.
            var onSite = SharedLevel.SiteLevel(level, site);
            // A story mission can bring its own sky (a daytime call on the night map).
            var lv = SharedTimeOfDay.OwnSky(incident.env, incident.clock)
            && opts.patrol != true
            && opts.inShift != true
                ? new Level(onSite) { env = incident.env }
                : onSite;
            var at = new ParkedCarWorld { level = lv, site = site };
            if (opts is WorldOpts { crowds: true, mobs: null } mine && opts.patrol != true)
                mine.mobs = Gather.Plans(lv, incident, opts, RolePoint(at, incident.roles.officer?.start, "playerStart"), RolePoint(at, incident.roles.driver.seat, "driverSeat"));
            incident = Hours.At(Mobs.Incident(incident, Mobs.Of(opts)), opts.time);
            // The walking grid for this call's level, built now while the call loads rather than the first
            // time someone walks somewhere (which stalled a frame mid-call).
            Nav.Ahead(lv);
            var locks = incident.lockedDoors ?? new List<string>();
            var sticks = incident.stickyDoors ?? new List<string>();
            var onFoot = incident.roles.driver.onFoot == true;
            var world = new World {
                t = 0,
                tick = 0,
                seed = opts.seed,
                time = Js.Truthy(opts.time) ? opts.time : null,
                rng = RngRules.CreateRng(opts.seed),
                rngFx = RngRules.CreateRng(Js.Ushr(Js.Xor32(opts.seed, 0x5bd1e995), 0)),
                level = lv,
                site = site,
                incident = incident,
                opts = opts,
                equipment = equipment,
                cars = new List<Vehicle>(),
                walkers = new List<Walker>(),
                intent0 = "comply",
                slump0 = null,
                officer = NewOfficer(
                    equipment,
                    RolePoint(at, opts.patrol == true ? null : incident.roles.officer?.start, "playerStart")
                ),
                officers = new List<Officer>(),
                driver = NewDriver(
                    opts.patrol == true
                        ? new Vec3 { x = 0, y = -50, z = 0 }
                        : RolePoint(at, incident.roles.driver.seat, "driverSeat"),
                    onFoot
                ),
                extras = new List<Driver>(),
                si = 0,
                oiTag = 0,
                floor = DialogueFloor.NewFloor(),
                groundGun = new GroundGun { visible = false, pos = new Vec3 { x = 0, y = 0, z = 0 }, ry = 0 },
                events = new List<SimEvent>(),
                mission = new Mission {
                    ended = false,
                    endAt = 0,
                    firstForce = null,
                    cmdTotal = 0,
                    cmdReadyAt = 0,
                    dispatchIdx = 0,
                    endReason = "",
                    objectives = (incident.objectives ?? new List<Objective>()).ConvertAll(_1 => "active"),
                    triggersFired = (incident.triggers ?? new List<Trigger>()).ConvertAll(_2 => false),
                    flags = new List<string>(),
                    finalized = false,
                    tut = incident.tutorial != null ? new MissionTut { step = 0, at = -1, x = 0, z = 0, yaw = 0 } : null,
                },
                frames = new List<TypesFrame>(),
                twists = new List<string>(),
                doors = (lv.doors ?? new List<Door>()).ConvertAll(
                    d => new DoorState {
                        open = d.open == true,
                        angle = d.open == true ? d.openAngle : 0,
                        peek = false,
                        locked = (d.locked == true
                        || locks.Exists(id => d.id == id || d.id.Ends($":{id}")))
                        && d.open != true,
                        fast = false,
                        sticky = sticks.Exists(id => d.id == id || d.id.Ends($":{id}")) ? true : (bool?)null,
                    }
                ),
                rooms = Rooms.InitRooms(lv),
                civilians = new List<Civilian>(),
                twistsFired = new List<string>(),
                proc = new Procedure {
                    explained = false,
                    askedWeapons = false,
                    searchedAt = -1,
                    deescalated = 0,
                    aggression = 0,
                    emsCalled = false,
                    backupCalled = false,
                    lastAggroAt = -99,
                    aimAggroT = 0,
                    lastOrder = "",
                    lastOrderAt = -99,
                    orderStreak = 0,
                    asked = new List<string>(),
                    followUps = new List<string>(),
                    followUntil = -99,
                    licenseRun = null,
                    sobrietyRun = null,
                    sobrietyDone = false,
                },
            };
            world.officers.Add(world.officer);
            if (Js.Truthy(incident.scenes?.Count) && opts.patrol != true && opts.horde != true)
                world.scene = SceneRules.NewScene();
            var d1 = world.driver;
            // At a patrol-map site, arrive facing the call (the suspect) instead of a fixed direction.
            if (site != null && opts.patrol != true)
            {
                var o = world.officer;
                // On a doorstep that would be the wall beside the door, so there it is the door.
                var look = Doors.ShutDoorAt(world, o.pos, 2) ?? d1.pos;
                o.yaw = V8.Atan2(o.pos.x - look.x, o.pos.z - look.z);
            }
            // A real call that happened in daylight: nobody walks up with the flashlight on.
            if (incident.real != null && incident.when != null && !incident.when.Contains("night"))
                world.officer.fl = false;
            if (site?.yaw != null) d1.yaw = site.yaw.Value;
            d1.intent = RollIntent(world);
            world.intent0 = d1.intent;
            var e0 = incident.roles.driver.exitAfter[0];
            var e1 = incident.roles.driver.exitAfter[1];
            d1.exitAt = world.rng.Range(e0, e1);
            // A driver who stays seated ignores the timer (an explicit exitAt still works).
            if (incident.roles.driver.staysInCar == true) d1.exitAt = 1000000000;
            d1.firstShot = world.rng.Range(0.7, 1.2);
            d1.mood = Modifiers.ModMood(new Mood(DriverMood.MOOD_START[d1.intent]), opts.mods);
            if (incident.roles.driver.startsDown == true)
            {
                // A welfare call: he's already on the floor, hurt, and stays there until helped.
                d1.state = "down";
                d1.wounded = true;
                d1.pose = SkeletonRules.POSES["down"].Slice();
                d1.blend = SkeletonRules.POSES["down"].Slice();
                d1.prevPose = SkeletonRules.POSES["down"].Slice();
            }
            if (incident.roles.driver.slumped == true)
            {
                // Someone written as a drunk has only had a few, whatever he does next.
                var drunk = d1.intent == "comply"
                || incident.roles.driver.temper == "drunk";
                d1.slump = drunk ? "drunk" : d1.intent == "flee" ? "overdose" : "startled";
                d1.pose = SkeletonRules.POSES["slump"].Slice();
                d1.blend = SkeletonRules.POSES["slump"].Slice();
                d1.prevPose = SkeletonRules.POSES["slump"].Slice();
                world.slump0 = d1.slump;
                if (d1.slump == "overdose") d1.exitAt = 1000000000;
            }
            if (onFoot)
            {
                // No car to step out of: the real call's beats start counting from the first second.
                var beat = incident.beats.Find(b => b.id == "reach");
                if (beat != null && incident.roles.driver.onSight != true)
                    d1.beatAt = world.rng.Range(beat.after[0], beat.after[1]);
            }
            if (opts.patrol == true)
            {
                // Nobody to deal with between calls: the placeholder suspect waits out of sight, under the map.
                d1.exitAt = 1000000000;
                d1.escaped = true;
                world.mission.objectives = new List<string>();
                world.mission.triggersFired = new List<bool>();
                if (opts.act != null)
                {
                    world.act = new ActState {
                        yes = new List<double>(),
                        held = new List<double>(),
                        left = ActScene.ACT_S,
                    };
                    ActScene.PlaceActor(world, 0);
                }
                return world;
            }
            world.twists = DriverTwists.RollTwists(world);
            DriverTwists.ApplyTwists(world);
            DriverWildcards.RollWildcard(world);
            world.civilians = CiviliansAi.CreateCivilians(world);
            var foe = incident.roles.driver.brawlWith;
            if (Js.Truthy(foe) && world.civilians.Exists(c => c.id == foe))
            {
                // A fight in progress: the reach beat waits until the officer breaks it up.
                d1.brawl = foe;
                d1.beatAt = 0;
            }
            world.extras = CreateExtras(world, at);
            DriverShootout.StartShootout(world);
            d1.story = DialogueStory.RollStory(world, d1, 0);
            DriverPersonality.ApplyPersonalityMood(d1);
            DriverTemper.RollTemper(world, d1, 0);
            d1.brain = BrainAttach.DriverBrain(world, d1, "driver");
            // The story is the main suspect's: a lookout or second suspect has none of their own yet.
            StopCar.PlaceStopCar(world);
            CrittersRules.PlaceCritters(world);
            SwarmRules.PlaceSwarm(world);
            StageRules.StartStage(world);
            DriverPile.StartPile(world);
            FpvRules.PlaceFpv(world);
            Mobs.Begin(world);
            if (opts.horde == true) Horde.StartHorde(world);
            return world;
        }

        /// <summary>
        /// The call's extra suspects, on foot at their own points. Their dice come from their own stream,
        /// so adding one to a call doesn't reshuffle how the main suspect's call plays out at the start.
        /// </summary>
        internal static List<Driver> CreateExtras(World world, IParkedCarWorld at)
        {
            var defs = world.incident.roles.extras ?? new List<IncidentRolesExtras>();
            var rng = RngRules.CreateRng(Js.Ushr(Js.Xor32(world.seed, 0x2c1b3c6d), 0));
            var beat = world.incident.beats.Find(b => b.id == "reach");
            return defs.Map(
                (def, i) =>
                {
                    var d = NewDriver(RolePoint(at, def.start, "driverSeat"), true);
                    d.extra = new DriverExtra {
                        label = def.label,
                        unarmed = def.unarmed == true,
                        fleeTo = Js.Truthy(def.fleeTo) ? def.fleeTo : null,
                        style = Js.Truthy(def.style) ? def.style : null,
                        gun = Js.Truthy(def.gun) ? def.gun : null,
                    };
                    var mode = world.opts.driverMode;
                    var odds = def.intents ?? world.incident.intents;
                    var r = rng.Next();
                    d.intent = mode == "asHappened"
                        ? def.asHappened ?? world.incident.asHappened.intent
                        : mode != "random"
                            ? mode
                            : r < odds.fight ? "fight" : r < odds.fight + odds.comply ? "comply" : "flee";
                    d.exitAt = 1000000000;
                    d.firstShot = rng.Range(0.7, 1.2);
                    d.mood = Modifiers.ModMood(new Mood(DriverMood.MOOD_START[d.intent]), world.opts.mods);
                    DriverTemper.RollTemper(world, d, i + 1);
                    d.brain = BrainAttach.DriverBrain(world, d, $"extra{Js.Str(i)}");
                    d.yaw = world.driver.yaw;
                    if (beat != null && world.incident.roles.driver.onSight != true)
                        d.beatAt = rng.Range(beat.after[0], beat.after[1]);
                    return d;
                }
            );
        }

        /// <summary>A do-nothing input for officer `i` (default: the host): keeps the current view.</summary>
        public static PlayerInput EmptyInput(World world, double i = 0)
        {
            return IdleInput(world.officers.At(i) ?? world.officer);
        }

        /// <summary>Most officers on one call.</summary>
        public const double MAX_OFFICERS = 5;

        /// <summary>
        /// Where the n-th officer (0 = host) starts: beside the start point, stepping sideways and back
        /// until the spot is clear of walls and cars.
        /// </summary>
        internal static Vec3 SpawnPoint(World world, double n)
        {
            // Hard up against his car there is no straight walk from where he stands: measured from beside him then.
            var @base = Nav.ClearSpot(world.level, world.officers[0].pos);
            var yaw = world.officers[0].yaw;
            var rx = V8.Cos(yaw);
            var rz = -V8.Sin(yaw);
            var bx = V8.Sin(yaw);
            var bz = V8.Cos(yaw);
            var tries = new List<List<double>>();
            foreach (var back in new List<double> { 0, 1, 2, 3 })
                foreach (var side in new List<double> { n, -n, n + 1, -(n + 1) })
                    tries.Add(new List<double> { side * 0.9, back * 0.9 });
            // In a room there may be no space that far to the side: behind the others will do.
            foreach (var back in new List<double> { 1, 2, 3 })
                foreach (var side in new List<double> { 0, 1, -1, 2, -2 })
                    tries.Add(new List<double> { side * 0.9, back * 0.9 });
            var solids = SharedInterior.LevelGeometry(world.level).solids;
            var bounds = world.level.bounds;
            var m = Player.OFFICER_RADIUS + 0.05;
            foreach (var item in tries.Each())
            {
                var side = item[0];
                var back = item[1];
                var p = new Vec3 {
                    x = @base.x + rx * side + bx * back,
                    y = @base.y,
                    z = @base.z + rz * side + bz * back,
                };
                var inside = p.x > bounds.minX + m && p.x < bounds.maxX - m && p.z > bounds.minZ + m && p.z < bounds.maxZ - m;
                var hit = solids.Exists(
                    s => p.x > s.minX - m
                    && p.x < s.maxX + m
                    && p.z > s.minZ - m
                    && p.z < s.maxZ + m
                );
                var near = world.officers.Exists(o => V8.Hypot(o.pos.x - p.x, o.pos.z - p.z) < 0.7);
                if (inside && !hit && !near && Nav.Walkable(world.level, @base, p)) return p;
            }
            return new Vec3(@base);
        }

        /// <summary>Adds another officer to the call (a co-op player joining). Returns its index.</summary>
        public static double AddOfficer(World world, string name = null)
        {
            if (world.officers.Count >= MAX_OFFICERS)
                throw new Exception($"a call holds at most {Js.Str(MAX_OFFICERS)} officers");
            var o = NewOfficer(world.equipment, SpawnPoint(world, world.officers.Count));
            o.yaw = world.officers[0].yaw;
            // Players come before the AI backup officer, so a player's number matches on every world.
            double at = world.officers.FindIndex(x => x.ai != null);
            if (at < 0) at = world.officers.Count;
            o.name = name ?? $"Unit {Js.Str(at + 1)}";
            world.officers.Splice(at, 0, new List<Officer> { o });
            foreach (var car in world.cars) car.seats = car.seats.ConvertAll(s => s >= at ? s + 1 : s);
            ActScene.PlaceActor(world, at);
            CrewRules.BringStrangers(world);
            return at;
        }

        /// <summary>
        /// Takes an officer off the call (a player left). Their body stays if they were down; otherwise
        /// they simply leave. The host (index 0) can't be removed.
        /// </summary>
        public static void RemoveOfficer(World world, double i)
        {
            if (i <= 0 || i >= world.officers.Count) throw new Exception($"no officer {Js.Str(i)} to remove");
            world.officers.Splice(i, 1);
            world.fpv?.wing.Splice(i - 1, 1);
            world.officer = world.officers[0];
        }

        /// <summary>
        /// A co-op player dropped out (`away`) or came back. While away their officer stands idle, is ignored
        /// by the suspect and cannot be hurt.
        /// </summary>
        public static void SetOfficerAway(World world, double oi, bool away)
        {
            var o = world.officers.At(oi);
            if (o == null || o.ai != null) return;
            if (away) o.away = true;
            else o.away = null;
        }

        /// <summary>The officer the suspect and bystanders react to: the nearest one still standing.</summary>
        public static double FocusOfficer(World world)
        {
            var d = world.driver.pos;
            double best = 0;
            var bestD = double.PositiveInfinity;
            world.officers.ForAll(
                (o, i) =>
                {
                    if (!o.alive || o.away == true) return;
                    var dist = V8.Hypot(o.pos.x - d.x, o.pos.z - d.z);
                    if (dist < bestD)
                    {
                        bestD = dist;
                        best = i;
                    }
                }
            );
            if (BankCrew.Active(world))
            {
                var contact = BankCrew.Contact(world, out _);
                if (contact >= 0) return contact;
            }
            return best;
        }

        /// <summary>Runs `fn` acting as officer `i`, tagging the events it makes with that officer (if `tag`).</summary>
        internal static void AsOfficer(World world, double i, Action fn, bool tag = true)
        {
            double from = world.events.Count;
            world.officer = world.officers[(int)i];
            world.oiTag = tag ? i : 0;
            try
            {
                fn();
            }
            finally
            {
                world.officer = world.officers[0];
                world.oiTag = 0;
            }
            if (tag && i > 0) for (double k = from; k < world.events.Count; k++) world.events[(int)k].oi = i;
        }

        /// <summary>Advances the simulation by exactly one fixed tick (1/30 s).</summary>
        public static void Step(World world, PlayerInput input)
        {
            StepAll(world, new List<PlayerInput> { input });
        }

        /// <summary>The full moon's, the rain's and the cameras' dispatch warnings and the rookie partner's remarks, on a call.</summary>
        internal static void UpdateModLines(World world)
        {
            var mods = world.opts.mods;
            if (!Js.Truthy(mods?.Count)) return;
            var moon = Modifiers.MoonLine(mods, world.seed, world.t, Types.DT);
            if (Js.Truthy(moon))
                DialogueFloor.Say(world, new Line { type = "radio", text = moon }, new SayOpts { aside = true });
            var weather = Modifiers.WeatherLine(
                mods,
                world.seed,
                world.t,
                Types.DT,
                (world.time ?? "night") == "night"
            );
            if (Js.Truthy(weather))
                DialogueFloor.Say(world, new Line { type = "radio", text = weather }, new SayOpts { aside = true });
            var quip = Modifiers.PartnerQuip(mods, world.seed, world.t, Types.DT, 41);
            if (Js.Truthy(quip))
                DialogueFloor.Say(
                    world,
                    new Line { type = "radio", text = quip, from = Modifiers.PARTNER.ToUpperInvariant() },
                    new SayOpts { aside = true }
                );
        }

        /// <summary>Dispatch's word about the part of town the call landed in (district flavour), once.</summary>
        internal static void UpdateDistrictLine(World world)
        {
            if (world.incident.tutorial != null || world.mission.ended) return;
            var line = Districts.DistrictLine(world.level, world.site, world.seed, world.t, Types.DT);
            if (Js.Truthy(line))
                DialogueFloor.Say(world, new Line { type = "radio", text = line }, new SayOpts { aside = true });
        }

        /// <summary>
        /// One tick with every officer's input (same order as `world.officers`; a missing input stands
        /// still). Each officer moves and acts in turn, then the suspect and bystanders react to whoever
        /// is nearest. With one officer this is exactly `step`.
        /// </summary>
        public static void StepAll(World world, List<PlayerInput> inputs)
        {
            // A co-op client may be viewing as another officer between ticks; the tick itself never is.
            world.officer = world.officers[0];
            world.t += Types.DT;
            world.tick += 1;
            StickyDoors.UpdateStickyDoors(world);
            Doors.UpdateDoors(world);
            Backup.UpdateBackupArrival(world, at => NewOfficer(world.equipment, at));
            if (FpvRules.FpvFlying(world))
            {
                // They have the goggles on: their keys fly the drones and they stand where they are.
                var idle = world.officers.ConvertAll(o => IdleInput(o));
                FpvRules.UpdateFpv(world, idle.Map((x, i) => inputs.At(i) ?? x));
                inputs = idle;
            }
            // The picture is still outside, coming in: nobody walks off meanwhile.
            if (world.swarm?.phase == "open") inputs = world.officers.ConvertAll(o => IdleInput(o));
            world.officers.ForAll(
                (o, i) =>
                {
                    AsOfficer(
                        world,
                        i,
                        () =>
                        {
                            // The backup officer thinks for himself; everyone else is a player.
                            // Plan 13: a grab for the gun takes over the officer's hands (and the use key) while it lasts.
                            var keyed = o.ai != null
                                ? Backup.BackupInput(world, o)
                                : ActScene.ActInput(world, i, inputs.At(i) ?? IdleInput(o));
                            var input = ExtinguisherRules.HoldExtinguisher(
                                world,
                                HoseHoldRules.HoldHose(world, Scuffle.Update(world, i, Grab.UpdateGrab(world, i, keyed)))
                            );
                            input = Protest.Hands(world, input);
                            var seated = VehicleRules.UpdateSeated(world, input);
                            if (!seated) Player.UpdateOfficerMovement(world, input);
                            OfficerWounds.UpdateWounds(world, input);
                            Combat.UpdateReload(world, input.reload);
                            Beanbag.UpdateLongGunLoad(world, input.reload);
                            // Both hands are on the bandage.
                            if (input.fire && !seated && !OfficerWounds.Bandaging(o)) Combat.OfficerFire(world);
                            // Plan 13: fists (fire with nothing drawn) and the shove.
                            if (!OfficerWounds.Bandaging(o))
                                Fists.UpdateOfficerFists(
                                    world,
                                    seated ? new PlayerInput(input) { fire = false, shove = false } : input
                                );
                            if (world.opts.patrol == true && StreetWork.Press(world, input.ask)) input = new PlayerInput(input) { ask = null };
                            // A talk key pressed while he is still mid-line is kept and said when he finishes.
                            var pressed = world.opts.patrol == true
                                ? (ITalkKeysPressed)new Tag()
                                : DialogueFloor.TalkKeys(
                                    world,
                                    i,
                                    new TalkKeysPressed {
                                        command = Js.Truthy(input.command) ? input.command : null,
                                        spokenAsk = input.spokenAsk == true
                                        && Js.Truthy(input.ask)
                                        && world.officers.Every((o1, k) => k == i || o1.ai != null)
                                            ? true
                                            : (bool?)null,
                                        ask = Js.Truthy(input.ask) ? input.ask : null,
                                        firm = input.firm == true ? true : (bool?)null,
                                    },
                                    c => Commands.COMMANDS[c].group != "talk"
                                );
                            var keys = SceneRules.SceneKeys(world, pressed);
                            if (Js.Truthy(keys.ask) && keys.spokenAsk == true) world.floor.spokenAsk = keys.ask;
                            // A stale menu choice must not clear a partner's pending answer.
                            if (keys.ask?.Starts("check:") == true)
                            {
                                if (!Js.Truthy(Suspects.TargetSuspect(world))) DialogueTalk.TalkInput(world, keys.ask);
                                keys.ask = null;
                            }
                            // Talking to the person: two officers at once confuse them, and how each talks is noticed.
                            var cmdGroup = Js.Truthy(keys.command) ? Commands.COMMANDS[keys.command].group : null;
                            if (keys.ask != null || cmdGroup == "talk") DialogueDelivery.TwoAtOnce(world, i);
                            if (keys.ask != null || cmdGroup == "talk" || cmdGroup == "order")
                                DialogueDelivery.NoteTone(world, i, keys.firm == true);
                            if (Js.Truthy(keys.command))
                                Suspects.AsSuspect(
                                    world,
                                    Suspects.TargetSuspect(world),
                                    () => Commands.IssueCommand(world, keys.command, keys.firm == true)
                                );
                            // Between calls the radio still reaches fleet services and the ambulance, and nobody else.
                            if (world.opts.patrol == true
                                && Js.Truthy(input.command)
                                && Menu.RadioFor(world).Contains(input.command))
                                Commands.IssueCommand(world, input.command);
                            if (Js.Truthy(keys.ask))
                                Suspects.AsSuspect(
                                    world,
                                    Suspects.TargetSuspect(world),
                                    () => DialogueTalk.TalkInput(world, keys.ask, keys.firm == true)
                                );
                            if (keys.spokenAsk == true) world.floor.spokenAsk = null;
                            // Plan 13 step 11: in the horde arena the use key picks up things to swing.
                            if (world.horde != null && (Protest.PutOn(world, input.interact && !o.lastInteract) || Horde.HordePickUp(world, input.interact && !o.lastInteract)))
                                o.lastInteract = input.interact;
                            else
                                Suspects.AsSuspect(
                                    world,
                                    Suspects.NearestSuspect(world),
                                    () => Interactions.UpdateInteractions(world, input)
                                );
                            Secrets.UpdateSecrets(world);
                        }
                    );
                }
            );
            OfficerDown.UpdateDowned(world);
            Tutorial.UpdateTutorial(world, inputs.At(0));
            Traffic.UpdateTraffic(world);
            PursuitRules.UpdatePursuit(world);
            VehicleRules.UpdateCars(world);
            RoadworkRules.UpdateRoadwork(world);
            StopCar.UpdateStopCar(world);
            Passing.UpdatePassing(world);
            PursuitTraffic.ShoveFromChase(world);
            CarHit.UpdateCarHits(world);
            Spikes.UpdateSpikes(world);
            FleetRules.UpdateFleet(world);
            TownJokes.UpdateTownJokes(world);
            MessRules.UpdateMess(world);
            PursuitTries.UpdateTries(world);
            Traffic.UpdateWalkers(world);
            if ((world.opts as WorldOpts)?.crowds == true)
            {
                Gather.Follow(world);
                Gather.Apart(world);
            }
            Fires.UpdateFires(world);
            FireCrewRules.UpdateFireCrew(world);
            SmokeRules.UpdateSmoke(world);
            if (world.opts.patrol == true)
            {
                EmsBoom.UpdateBooms(world);
                Ems.UpdateEms(world);
                if (world.ems != null) StandOnHills(world);
                ActScene.UpdateAct(world);
                // Nothing to record between calls; keep the last few frames so the view can draw them.
                DialogueFloor.UpdateFloor(world);
                DialogueGestures.SayActs(world);
                OthersActing.ActOthers(world);
                JoltsRules.UpdateJolts(world);
                StageRules.SettleFaces(world);
                // Walkers on patrol remember what they saw the officer do (they keep their distance later).
                BrainAttach.FeedBrains(world);
                Bleed.UpdateBleed(world);
                HandsOn.StepBlind(world);
                Coughs.Step(world);
                Bodies.StepBodies(world);
                Tumble.StepTumble(world);
                Recorder.RecordFrame(world);
                if (world.frames.Count > 8) world.frames.Splice(0, world.frames.Count - 8);
                return;
            }
            MissionRules.UpdateDispatch(world);
            MissionRules.UpdateCamOff(world);
            UpdateModLines(world);
            UpdateDistrictLine(world);
            AsOfficer(
                world,
                FocusOfficer(world),
                () =>
                {
                    LongGunPeople.UpdateLongGunPeople(world);
                    DriverMood.UpdateMood(world);
                    DriverTwists.UpdateTwists(world);
                    DriverAi.UpdateDriver(
                        world,
                        new DriverHooks { fire = Combat.DriverFire, stab = Combat.DriverStab }
                    );
                    if (world.incident.real == null && !SceneRules.SceneHeld(world))
                        DriverWildcards.UpdateWildcard(world, Types.DT);
                    DriverWildcards.DashArrive(world);
                    DialogueTalk.UpdateDialogue(world);
                    StopRules.UpdateStop(world);
                    CiviliansAi.UpdateCivilians(world);
                    Horde.UpdateHorde(world);
                    Mobs.Update(world);
                    Heat.UpdateHeat(world);
                },
                false
            );
            // Each extra suspect thinks in turn, reacting to whichever officer is nearest them.
            world.extras.ForAll(
                (_x, k) =>
                {
                    Suspects.AsSuspect(
                        world,
                        k + 1,
                        () =>
                        {
                            AsOfficer(
                                world,
                                FocusOfficer(world),
                                () =>
                                {
                                    DriverMood.UpdateMood(world);
                                    DriverAi.UpdateDriver(
                                        world,
                                        new DriverHooks { fire = Combat.DriverFire, stab = Combat.DriverStab }
                                    );
                                    DialogueTalk.UpdateDialogue(world);
                                },
                                false
                            );
                        }
                    );
                }
            );
            Trip.UpdateTrip(world);
            EmsBoom.UpdateBooms(world);
            Ems.UpdateEms(world);
            K9.PlanK9(world, world.opts.k9 == true);
            K9FindRules.UpdateToss(world);
            K9TrackRules.UpdateHide(world);
            K9.UpdateK9(world);
            CrittersRules.UpdateCritters(world);
            SwarmRules.UpdateSwarm(world);
            world.officers.ForAll(
                (o, i) =>
                {
                    if (o.ai == null) AsOfficer(world, i, () => Rooms.UpdateRooms(world));
                }
            );
            SceneRules.UpdateScene(world);
            CrewRules.UpdateCrew(world);
            MuckRules.UpdateMuck(world);
            DriverShootout.UpdateBreakOut(world);
            DialogueGestures.DoLineActs(world);
            OthersActing.ActOthers(world);
            JoltsRules.UpdateJolts(world);
            StageRules.SettleFaces(world);
            if (world.incident.real == null) DialogueAttention.UpdateAttention(world);
            MissionRules.UpdateMission(world);
            if (!Protest.On(world)) Nudge.UpdateNudge(world, inputs);
            ShotsFiredRules.UpdateShotsFired(world);
            ClosingRules.UpdateClosing(world);
            DialogueFloor.UpdateFloor(world);
            DialogueBeats.UpdateReactions(world);
            DialogueInterrupt.UpdateInterruptions(world);
            DialogueSilence.UpdateSilence(world);
            DialogueUnasked.UpdateUnasked(world);
            HandsOn.StepBlind(world);
            Coughs.Step(world);
            Bleed.UpdateBleed(world);
            BrainAttach.FeedBrains(world);
            Bodies.StepBodies(world);
            Tumble.StepTumble(world);
            FpvRules.StandBeside(world);
            PersonalSpace.StandClear(world);
            StandOnHills(world);
            Recorder.RecordFrame(world);
        }

        /// <summary>On a level with hills, whoever was moved this tick stands on the slope rather than at 0.</summary>
        internal static void StandOnHills(World world)
        {
            if (!SharedTerrain.Hilly(world.level)) return;
            void Lift(Vec3 pos)
            {
                // Parked out of sight below the map: left there.
                if (pos.y > -50) pos.y = SharedTerrain.HeightAt(world.level, pos.x, pos.z);
            }
            foreach (var d in new List<Driver> { world.driver, Js.Spread(world.extras) })
                if (d.ragdoll == null && d.state != "in_car" && d.state != "exiting") Lift(d.pos);
            foreach (var p in new List<IWho>(world.civilians.ConvertAll<IWho>(x1 => x1)) {
                Js.Spread(world.walkers.ConvertAll<IWho>(x2 => x2)),
                Js.Spread((world.ems?.medics ?? new List<Medic>()).ConvertAll<IWho>(x3 => x3)),
                Js.Spread((world.fireCrew?.men ?? new List<FireMan>()).ConvertAll<IWho>(x4 => x4)),
                Js.Spread(world.k9 != null ? new List<IWho> { world.k9.handler } : new List<IWho>()),
            })
                // (Somebody flying about in a balloon is the one who doesn't stand.)
                if (!((p as Civilian)?.suit?.act == "fly")) Lift(p.pos);
            // On the medics' stretcher: that much above the slope. In the ambulance: out of sight.
            var e = world.ems;
            foreach (var id in e != null
                ? new List<string>(e.taken) {
                    Js.Spread(e.held && Js.Truthy(e.patient) ? new List<string> { e.patient } : new List<string>()),
                }
                : new List<string>())
            {
                var p = (ICivilianOrDriver)EmsPatient.SuspectOf(world, id) ?? EmsPatient.CivOf(world, id);
                if (p != null) p.pos.y = e.held && id == e.patient ? p.pos.y + e.lifted : EmsPatient.HIDDEN_Y;
            }
        }

        internal static PlayerInput IdleInput(Officer o)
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

        /// <summary>
        /// Points `world.officer` at officer `i` until the next tick, so the HUD, menus and hints read as
        /// that player. A co-op client calls it after each tick with its own officer.
        /// </summary>
        public static void ViewAs(World world, double i)
        {
            world.officer = world.officers.At(i) ?? world.officers[0];
        }

        /// <summary>
        /// Where officer `i` will be once the server has run `inputs` (sent, not yet stepped): a copy of
        /// the officer moved through them, so a co-op player's own movement shows at once. The world is
        /// left as it was.
        /// </summary>
        public static Officer PredictOfficer(World world, double i, List<PlayerInput> inputs)
        {
            var real = world.officers[(int)i];
            var ghost = new Officer(real) { pos = new Vec3(real.pos), vel = new Vec3(real.vel) };
            // The jump keeps its own clock: guessed on the real one, the press was used up before the server's tick came.
            if (real.jump != null)
            {
                ghost.jump = Js.Make(new OfficerJump(real.jump), o1 =>
                {
                    if (real.jump.mantle != null) {
                        o1.mantle = new OfficerJumpMantle(real.jump.mantle);
                    }
                });
            }
            var was = world.officer;
            // A guess makes no sounds and leaves nothing in the record.
            var events = world.events;
            world.events = new List<SimEvent>();
            world.officers.Put(i, ghost);
            world.officer = ghost;
            try
            {
                foreach (var input in inputs.Each()) Player.UpdateOfficerMovement(world, input);
            }
            finally
            {
                world.officers.Put(i, real);
                world.officer = was;
                world.events = events;
            }
            return ghost;
        }

        /// <summary>True once the mission has ended and its closing delay has passed.</summary>
        public static bool IsFinished(World world)
        {
            return world.mission.ended && world.t >= world.mission.endAt;
        }

        /// <summary>Short FNV-1a hash of the observable state, for determinism checks.</summary>
        public static string StateHash(World world)
        {
            var o = world.officers.At(0) ?? world.officer;
            var d = world.driver;
            var parts = Js.Laid(new List<object> {
                world.tick,
                o.pos.x,
                o.pos.z,
                o.yaw,
                o.hp,
                d.state,
                d.pos.x,
                d.pos.z,
                d.intent,
                d.exitAt,
                d.compliance,
                (double)world.events.Count,
                (double)world.floor.waiting.Count,
                world.floor.freeAt.talk,
                world.floor.freeAt.radio,
                world.floor.dropped + world.floor.cuts,
                Js.Spread(world.act != null
                    ? new List<object> { (double)world.act.yes.Count, world.act.left }
                    : new List<object>()),
                Js.Spread(world.scene != null
                    ? new List<object> {
                        world.scene.on,
                        (double)world.scene.done.Count,
                        world.scene.node,
                        world.scene.step,
                        world.scene.at,
                        world.scene.other?.on ?? -1,
                        world.scene.other?.node ?? "",
                    }
                    : new List<object>()),
                Js.Spread(world.trip != null
                    ? new List<object> {
                        world.trip.near,
                        world.trip.windAt ?? -1,
                        world.trip.oi ?? -1,
                        world.trip.threwAt ?? -1,
                        world.trip.hitAt ?? -1,
                        world.trip.said,
                    }
                    : new List<object>()),
                Js.Spread(world.k9 != null
                    ? new List<object> {
                        world.k9.phase,
                        world.k9.dog.mode,
                        world.k9.dog.pos.x,
                        world.k9.dog.pos.z,
                        world.k9.petBy ?? -1,
                        world.k9.hp ?? 100,
                    }
                    : new List<object>()),
                Js.Spread(world.ems != null
                    ? Js.Laid(new List<object> {
                        world.ems.phase,
                        world.ems.part,
                        world.ems.patient,
                        world.ems.gurney.pos.x,
                        world.ems.gurney.pos.z,
                        Js.Spread(world.ems.medics.FlatMap(m => new List<object> { m.act, m.pos.x, m.pos.z, m.yaw })),
                    })
                    : new List<object>()),
                Js.Spread(world.doors.FlatMap(
                    x => x.sticky == true
                        ? new List<double> { x.open ? 1 : 0, x.wedgeUntil ?? -1, x.letGo ?? -1 }
                        : new List<double>()
                ).ConvertAll<object>(x1 => x1)),
                Js.Spread(world.officers.FlatMap(
                    x => x.ext != null ? new List<double> { x.ext.left, x.ext.next } : new List<double>()
                ).ConvertAll<object>(x2 => x2)),
                Js.Spread((world.fires ?? new List<Fire>()).FlatMap(
                    f => new List<double> { f.x, f.z, f.heat, f.outAt ?? -1 }
                ).ConvertAll<object>(x3 => x3)),
                Js.Spread((world.fireLines ?? new List<FireLine>()).FlatMap(
                    l => new List<double> { l.id, Js.Spread(l.lit) }
                ).ConvertAll<object>(x4 => x4)),
                Js.Spread(world.fireWays != null
                    ? FireWaysRules.WaysHash(world.fireWays)?.ConvertAll<object>(x5 => x5)
                    : new List<object>()),
                Js.Spread(world.fireCrew != null
                    ? Js.Laid(new List<object>(world.officers.ConvertAll(
                        x => x.hose?.load ?? -1
                    ).ConvertAll<object>(x6 => x6)) {
                        Js.Spread((world.fireCrew.loose ?? new List<LooseHose>()).FlatMap(
                            l => new List<double> { l.man, l.x, l.z, l.yaw }
                        ).ConvertAll<object>(x7 => x7)),
                        world.fireCrew.phase,
                        Js.Spread(world.fireCrew.men.FlatMap(m => new List<object> { m.act, m.pos.x, m.pos.z, m.yaw })),
                    })
                    : new List<object>()),
                d.ragdoll != null ? d.ragdoll.pos[6] : -1,
                d.ragdoll != null ? d.ragdoll.pos[7] : -1,
                d.ragdoll != null ? d.ragdoll.pos[8] : -1,
                Js.Spread(world.officers.Slice(1).FlatMap(
                    x => new List<double> { x.pos.x, x.pos.z, x.yaw, x.hp }
                ).ConvertAll<object>(x8 => x8)),
                Js.Spread(world.extras.FlatMap(x => new List<object> { x.state, x.pos.x, x.pos.z, x.intent })),
                Js.Spread(world.cars.FlatMap(
                    c => new List<double> {
                        c.pos.x,
                        c.pos.z,
                        c.yaw,
                        c.speed,
                        c.flats ?? 0,
                        c.wear ?? 0,
                        c.glass ?? 0,
                        c.drift ?? 0,
                    }
                ).ConvertAll<object>(x9 => x9)),
                Js.Spread((world.glass ?? new Table<double?>()).Entries().ConvertAll(
                    x => Js.List<object>(x.Item1, x.Item2)
                ).Flat()),
                Js.Spread((world.fleet?.jobs ?? new List<FleetJob>()).FlatMap(
                    j => new List<object> { j.kind, j.phase, j.pos.x, j.pos.y, j.pos.z }
                )),
                Js.Spread(world.fleet?.crate != null
                    ? new List<object> {
                        world.fleet.crate.pos.x,
                        world.fleet.crate.pos.z,
                        (double)world.fleet.crate.got.Count,
                    }
                    : new List<object>()),
                Js.Spread(world.walkers.FlatMap(
                    w => new List<object> { w.pos.x, w.pos.z, w.life?.phase ?? "", w.life?.goal?.dest ?? -1 }
                )),
                Js.Spread(world.fpv != null
                    ? FpvRules.FpvHash(world.fpv)?.ConvertAll<object>(x10 => x10)
                    : new List<object>()),
                Js.Spread(world.swarm != null ? SwarmRules.SwarmHash(world.swarm) : new List<object>()),
                Js.Spread(world.critters != null
                    ? Js.Laid(new List<object> {
                        world.critters.rng,
                        world.critters.killed,
                        Js.Spread(world.critters.list.FlatMap(c => new List<object> { c.x, c.z, c.st, c.hp })),
                    })
                    : new List<object>()),
                (double)(world.strips?.Count ?? 0),
                world.pursuit?.phase ?? "",
                (double)(world.crashes?.Count ?? 0),
                Js.Spread((world.roadwork?.bits ?? new List<WorksBit>()).FlatMap(
                    b => Js.Truthy(b.tip) ? new List<double> { b.x, b.z, b.yaw } : new List<double>()
                ).ConvertAll<object>(x11 => x11)),
                Js.Spread(world.cars.FlatMap(
                    c => c.pit != null ? new List<double> { c.pit.deep, c.pit.pull } : new List<double>()
                ).ConvertAll<object>(x12 => x12)),
                Js.Spread(world.mess != null
                    ? Js.Laid(new List<object> {
                        (double)world.mess.slid.Count,
                        Js.Spread(world.mess.knocked.FlatMap(
                            k => new List<double> { k.x, k.z, k.at }
                        ).ConvertAll<object>(x13 => x13)),
                    })
                    : new List<object>()),
                (double)(world.tries?.Count ?? 0),
                Js.Spread(world.officers.ConvertAll(
                    x => (x.down != null ? x.down.prog + 1 : 0) + (x.away == true ? 10 : 0)
                ).ConvertAll<object>(x14 => x14)),
                Js.Spread(world.officers.ConvertAll(
                    x => $"{Js.Str(x.weapon)}{(x.longGun?.id ?? "")}{Js.Str((object)x.longGun?.mag ?? "")}"
                ).ConvertAll<object>(x15 => x15)),
                Js.Spread(world.cars.ConvertAll(c => (double)(c.guns?.Count ?? -1)).ConvertAll<object>(x16 => x16)),
                Js.Spread((world.pieces ?? new Table<PieceState>()).Entries().ConvertAll(
                    pair => $"{pair.Item1}:{pair.Item2.set}"
                ).ConvertAll<object>(x17 => x17)),
                Js.Spread(world.officers.ConvertAll(
                    x => x.wound != null ? $"{Js.Str(x.wound.bleed)}:{Js.Str(x.wound.bandage)}" : ""
                ).ConvertAll<object>(x18 => x18)),
            }).ConvertAll(v => v is double ? Js.ToFixed((double)v, 4) : (string)v);
            var h = 2166136261d;
            foreach (var ch in Js.Chars(parts.Join("|")))
            {
                h = Js.Xor32(h, ch.CodeAt(0));
                h = Js.Ushr(Js.Imul(h, 0x01000193), 0);
            }
            return Js.ToRadix(h, 16);
        }
    }
}
