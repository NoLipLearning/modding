using System;
using System.Collections.Generic;
using System.Linq;
using System.Runtime.CompilerServices;
using PaidLeave.Sim;
using F = PaidLeave.Front;

namespace PaidLeave.Core
{
    using Player = PaidLeave.Sim.Player;
    using Stride = PaidLeave.Sim.Stride;
    /// What the display, the wheels and the hints (Assets/Scripts/Front) have to know of the call, straight from the rules. Until now
    /// packages/unity/bridge/front/*.ts worked this out in TypeScript and sent it over as a text.
    public static class PlayFacts
    {
        /// A number for a thing the display has to know again: the same for as long as it is the same thing (id.ts).
        sealed class Number { public int Is; }
        static readonly ConditionalWeakTable<object, Number> ids = new ConditionalWeakTable<object, Number>();
        static int last;
        public static int IdOf(object thing) => ids.GetValue(thing, _ => new Number { Is = ++last }).Is;

        public static F.Vec3 At(Vec3 p) => p == null ? default : new F.Vec3(p.x, p.y, p.z);
        static Vec3 P(double x, double y, double z) => new Vec3 { x = x, y = y, z = z };

        // ---- hands.ts, wheel.ts, quick.ts, gearWheel.ts ----

        /// What the keys ask of the call (Front/Hands.cs): the long gun, the trunk behind the officer, and whether Space is the handbrake.
        public static F.HandsFacts Hands(World w)
        {
            var o = w.officer;
            var car = Spikes.TrunkCar(w, o);
            return new F.HandsFacts
            {
                Weapon = (int)o.weapon, LongGun = o.longGun?.id, Trunk = car == null ? null : LongGuns.GunsIn(car, w.equipment).Select(g => g.id).ToArray(),
                Rolling = o.seated == true && w.cars.Exists(c => Math.Abs(c.speed) > 2 && V8.Hypot(c.pos.x - o.pos.x, c.pos.z - o.pos.z) < 2),
            };
        }

        static readonly F.WheelLine[] NoLines = Array.Empty<F.WheelLine>();
        /// What the order wheel can hold right now: every page of it.
        public static F.WheelFacts Wheel(World w)
        {
            F.WheelLine Line(string id) => new F.WheelLine
            {
                Id = id, Label = Menu.LineLabel(w, id), Text = Menu.LineText(w, id), On = Menu.IsAsk(id) || Menu.CommandEnabled(w, id), Said = Menu.LineSaid(w, id),
            };
            F.WheelLine[] All(List<string> of) => of.Select(Line).ToArray();
            var radio = All(Menu.RadioFor(w));
            // Between calls the radio is the whole wheel.
            if (w.opts.patrol == true) return new F.WheelFacts { Patrol = true, Orders = NoLines, Story = NoLines, Talk = NoLines, Restrain = NoLines, Radio = radio };
            return new F.WheelFacts
            {
                Orders = All(Menu.AvailableOrders(w)), Story = All(Menu.StoryLines(w)), Talk = All(Menu.TalkFor(w)), Restrain = All(Menu.RESTRAIN), Radio = radio,
            };
        }

        /// The lines under the crosshair, best first. `was`: the ids on the screen now, which come along under `Also` when they are no longer
        /// offered, as they read now.
        public static F.QuickFacts Quick(World w, IReadOnlyList<string> was = null)
        {
            // In the horde nobody is there to talk to: the call's own man is out of sight.
            if (w.horde != null) return new F.QuickFacts { Lines = Array.Empty<F.QuickLine>(), Also = Array.Empty<F.QuickLine>() };
            var lines = Menu.QuickLines(w);
            var fresh = Menu.FollowUps(w);
            F.QuickLine Line(string id) =>
                new F.QuickLine { Id = id, Label = Menu.LineLabel(w, id), Loud = !Menu.IsAsk(id) && Commands.LouderNext(w, id), Fresh = fresh.Contains(id) };
            return new F.QuickFacts
            {
                Lines = lines.Select(Line).ToArray(), Also = was == null ? Array.Empty<F.QuickLine>() : was.Where(id => !lines.Contains(id)).Select(Line).ToArray(),
                Scene = SceneRules.SceneOffers(w).Count > 0, Swarm = SwarmRules.SwarmUp(w),
            };
        }

        /// What hangs on the officer's belt.
        public static F.GearFacts Gear(World w)
        {
            var o = w.officer;
            var g = o.longGun;
            return new F.GearFacts
            {
                Weapon = (int)o.weapon, Ammo = o.ammo, MagSize = w.equipment.pistol.magSize, Mags = o.mags, Taser = o.taser != 0, TaserSpares = o.taserSpares,
                Light = o.fl, Pepper = o.pepper, LongGun = g == null ? null : LongGuns.LONG_GUN_NAME[g.id], Mag = g?.mag ?? 0, Spare = g?.spare ?? 0,
            };
        }

        // ---- hints.ts ----

        /// What the player has done so far on this call, counted, for the hints that go away once they are learned.
        static Dictionary<string, int> Done(World w)
        {
            var n = new Dictionary<string, int> { ["search"] = 0, ["ammo"] = 0, ["repair"] = 0, ["talk"] = 0, ["reload"] = 0, ["codeFour"] = 0, ["trunk"] = 0 };
            foreach (var e in w.events)
            {
                if ((e.oi ?? 0) != 0) continue;
                if (e.type == "search") n["search"]++;
                if (e.type == "cmd" && (e.id == "ammo" || e.id == "repair")) n[e.id]++;
                else if (e.type == "cmd" || e.type == "ask") n["talk"]++;
                else if (e.type == "reload") n["reload"]++;
                else if (e.type == "end" && e.reason == "cleared") n["codeFour"]++;
                else if (e.type == "stripTaken") n["trunk"]++;
            }
            return n;
        }

        /// What the key hints look at.
        public static F.HintsFacts Hints(World w, bool? inView = null)
        {
            var (o, d) = (w.officer, w.driver);
            var seat = VehicleRules.SeatOf(w, 0);
            var car = seat?.car ?? FleetRules.FleetCar(w);
            return new F.HintsFacts
            {
                World = IdOf(w), T = w.t, Done = Done(w), Alive = o.alive, Ended = w.mission.ended, Patrol = w.opts.patrol == true,
                Clock = w.scene?.clock ?? Town.TimeOfDay.ShownClock(w.incident.clock),
                // The officer.
                Crouch = o.crouch, Light = o.fl, Pace = V8.Hypot(o.vel.x, o.vel.z), Weapon = (int)o.weapon, Ammo = o.ammo, Mags = o.mags, Taser = o.taser,
                TaserSpares = o.taserSpares, ReloadUntil = o.reloadUntil, Strip = o.strip == true,
                // His car.
                Seat = seat == null ? (int?)null : (int)seat.seat, Speed = seat?.car.speed ?? 0, Lights = seat != null && seat.car.lights,
                Broken = car != null && FleetRules.NeedsFix(car), Fleet = w.fleet != null, FleetBusy = w.fleet?.jobs.Count > 0,
                CanRepair = Menu.CommandEnabled(w, "repair"), CanAmmo = Menu.CommandEnabled(w, "ammo"), LowAmmo = FleetRules.LowOnAmmo(w),
                Pursuit = w.pursuit?.phase, Strips = w.strips?.Count > 0,
                // The one he deals with (nobody in the horde: the call's own man is out of sight there).
                State = w.horde != null ? "gone" : d.state, Hp = d.hp, Near = V8.Hypot(d.pos.x - o.pos.x, d.pos.z - o.pos.z),
                Shot = w.events.Exists(e => e.type == "shot" && e.by is string by && by == "driver" && w.t - e.t < 3),
                Searched = w.events.Exists(e => e.type == "search"), Noted = w.events.Exists(e => e.type == "note"), CanClear = Interactions.CanClear(w),
                Watching = SceneRules.SceneHasCall(w) && SceneRules.SceneChoices(w).Count == 0,
                Bystander = CiviliansTarget.CommandTarget(w).kind == "civilian", InView = inView ?? CiviliansTarget.SomeoneInView(w),
            };
        }

        // ---- hud.ts, crosshair.ts, notebook.ts, objectives.ts, shift.ts, tutorial.ts ----

        /// Whether what the person you face is doing can be seen: never "KNIFE" through a wall. (A bystander you face always is.)
        static bool FacingInSight(World w)
        {
            if (CiviliansTarget.CommandTarget(w).kind == "civilian") return true;
            var d = Suspects.AllSuspects(w).At(Suspects.TargetSuspect(w));
            return d != null && SightRules.SeesSuspect(w, d);
        }
        static F.HudFacts.No No(OfficerRefused r) => r == null ? null : new F.HudFacts.No { T = r.t, Why = r.why };

        /// The time the camera's stamp counts from in this world. In a shift it is the shift's own, so it never jumps when a call begins or ends; past midnight
        /// its hours go on (24, 25) and the date with them (`CamDay`). The incident video shows the same by day and at dusk (`Recorder.ShiftClock`);
        /// by night it keeps the call's own, which the narrator reads out.
        public static string Stamp(World w, Shift shift)
        {
            if (w.scene?.clock != null || shift == null) return w.scene?.clock ?? Town.TimeOfDay.ShownClock(w.incident.clock);
            var s = Math.Round(1000 * Math.Max(0, Sim.ShiftRules.DayClock(shift) - w.t)) / 1000;
            return FormattableString.Invariant($"{Math.Floor(s / 3600):00}:{Math.Floor(s / 60) % 60:00}:{s % 60:00.000}");
        }

        /// The world as the display shows it, once a picture. `cues`: the setting for body language is on.
        public static F.HudFacts Hud(World w, Shift shift, bool cues)
        {
            var o = w.officer;
            var (roles, fpv, car) = (w.incident.roles, w.incident.fpv, Spikes.TrunkCar(w, o));
            return new F.HudFacts
            {
                T = w.t, Clock = Stamp(w, shift), Later = w.scene?.later, Name = o.name, Alive = o.alive, Seated = o.seated == true,
                Hp = o.hp, DeathT = o.deathT, Weapon = (int)o.weapon, Ammo = o.ammo, MagSize = w.equipment.pistol.magSize, Mags = o.mags, Taser = o.taser != 0,
                TaserSpares = o.taserSpares, Pepper = o.pepper,
                Gun = o.longGun == null ? null : new F.HudFacts.LongGun { Id = o.longGun.id, Loading = Js.Truthy(o.longGun.loadAt), Mag = o.longGun.mag, Spare = o.longGun.spare },
                HandsFull = LongGuns.HandsFull(o), ReloadUntil = o.reloadUntil, CuffProg = o.cuffProg, Bleed = o.wound?.bleed ?? 0, Bandage = o.wound?.bandage ?? 0,
                BandageS = OfficerWounds.BANDAGE_S, Pos = At(o.pos), Yaw = o.yaw,
                Down = o.down == null ? null : new F.HudFacts.Fallen { Until = o.down.until, Prog = o.down.prog, Soon = o.down.tased == true || o.down.winded == true },
                Refused = No(o.refused), MissionRefused = No(w.mission.refused), Ended = w.mission.ended, Patrol = w.opts.patrol == true,
                Choosing = SceneRules.SceneOffers(w).Count > 0, Talking = SceneRules.SceneHasCall(w), InView = CiviliansTarget.SomeoneInView(w), Use = Interactions.UseHint(w),
                Trunk = car == null ? null : LongGuns.GunsIn(car, w.equipment).ConvertAll(g => g.id), Aid = Interactions.CanAid(w) ? Bleed.AidSecondsLeft(w.driver) : (double?)null,
                CanBandage = OfficerWounds.CanBandage(o), CanClear = w.opts.patrol != true && (w.horde == null || Protest.On(w) && w.opts.inShift == true) && Interactions.CanClear(w), Cues = cues && FacingInSight(w) ? Menu.VisibleCues(w) : new List<string>(),
                One = roles.driver.label, Two = roles.extras?.At(0)?.label, FpvTitle = fpv?.open.title, FpvSub = fpv?.open.sub, Aim = Crosshair(w),
                Objectives = Objectives(w), Tutorial = Tutorial(w), Notebook = Notebook(w), Shift = shift == null ? null : ShiftNow(shift),
            };
        }

        /// What the officer aims with.
        static F.CrosshairFacts Crosshair(World w)
        {
            var o = w.officer;
            return new F.CrosshairFacts
            {
                Weapon = (int)o.weapon, VelX = o.vel.x, VelZ = o.vel.z, Aim = o.aimBlend, Recoil = o.recoil,
                Cone = o.weapon == 4 && o.longGun?.id == "shotgun" ? Shotgun.ShotgunStats(w).cone : 0,
            };
        }

        /// What the officer wrote down.
        static F.NotebookFacts Notebook(World w) => new F.NotebookFacts
        {
            Seems = DriverTemper.SeemsNote(w), Vibe = DriverPersonality.VibeNote(w),
            List = DialogueStory.NotedFacts(w.driver.story).ConvertAll(f => new F.NotebookFacts.Fact
            {
                Label = f.label, Claim = f.claim, Said = f.said, Caught = f.caught, Bad = DialogueStory.Contradicted(f),
                Found = f.ev.ConvertAll(e => (SharedDialogue.EVIDENCE_LABEL[e.src], e.text)),
            }),
        };

        /// What there is to do on a call, as this player reads it (`w.officer`): the drone pilot's partner has their own words.
        static F.ObjectivesFacts Objectives(World w)
        {
            var mate = w.officer != w.officers.At(0);
            var list = new List<F.ObjectivesFacts.Objective>();
            if (w.incident.objectives != null && w.horde == null)
                foreach (var o in w.incident.objectives)
                    list.Add(new F.ObjectivesFacts.Objective
                    {
                        Text = mate && Js.Truthy(o.mate) ? o.mate : o.text, State = w.mission.objectives.At(list.Count) ?? "active", Optional = o.optional == true,
                        Now = Js.Truthy(o.now), Due = Js.Truthy(o.now) && w.mission.flags.Contains(o.now),
                    });
            return new F.ObjectivesFacts { World = IdOf(w), T = w.t, Nudge = w.mission.nudge?.level ?? 0, Crew = w.officers.Count > 1, List = list };
        }

        /// The step of the ride-along that is up now, or null.
        public static F.TutorialFacts Tutorial(World w)
        {
            var steps = w.incident.tutorial;
            var n = w.mission.tut?.step;
            var s = n == null ? null : steps?.At(n.Value);
            return s == null ? null : new F.TutorialFacts { N = n.Value, Total = steps.Count, Id = s.id, Caption = s.caption, Skips = w.incident.id == "ride-along" };
        }

        /// A Patrol Shift as its officer needs it.
        static F.ShiftFacts ShiftNow(Shift s)
        {
            var o = ShiftRules.ShiftWorld(s).officer;
            var c = ShiftRules.PendingCall(s);
            var scene = s.call == null ? null : s.calls.Find(x => x.state == "onScene");
            var way = c?.state == "enRoute" ? c : null;
            var offered = c?.state == "offered";
            return new F.ShiftFacts
            {
                T = s.t, Length = s.length, Offered = offered, OfferedAt = offered ? c.offeredAt : 0, Ride = s.opts.tutorial != null, Home = s.home != null, OnCall = s.call != null,
                ByeAt = s.bye?.at, FreeRoam = s.opts.freeRoam == true, Seated = o.seated == true, Name = o.name,
                Scene = scene == null ? null : new F.ShiftFacts.Call { Kind = scene.kind, Address = scene.address, At = At(scene.at) },
                // Fog of Paperwork: until they are on scene, the terminal shows what dispatch said.
                Way = way == null ? null : new F.ShiftFacts.Call { Kind = way.told?.kind ?? way.kind, Address = way.told?.address ?? way.address, At = At(way.at) },
                Pos = At(o.pos), Station = s.home == null ? default : At(ShiftShape.StationAt(s)), Mods = s.opts.mods ?? new List<string>(),
            };
        }

        // ---- waypoint.ts, outline.ts ----

        /// Where there is to go.
        public static F.WaypointFacts Waypoint(World w, Shift shift)
        {
            var c = shift == null ? null : ShiftRules.PendingCall(shift);
            var here = shift != null && ShiftRules.ShiftWorld(shift) == w;
            var call = c?.state == "enRoute" ? new F.WaypointFacts.Goal { At = At(c.at), Label = c.address } : null;
            var chase = call != null && here ? PursuitRules.PursuitInfo(w) : null;
            var sight = shift != null && here && c == null ? Sights.SightNow(shift) : null;
            return new F.WaypointFacts
            {
                Call = call, Here = here, Chase = chase?.phase == "coming" || chase?.phase == "chase" ? new F.WaypointFacts.Goal { At = At(chase.at), Left = chase.left } : null,
                Sight = sight == null ? null : new F.WaypointFacts.Goal { At = At(sight.pos), Label = sight.sight.label }, Patrol = w.opts.patrol == true, Alive = w.officer.alive,
                Seated = w.officer.seated == true, Ended = w.mission.ended, Nudge = w.mission.nudge?.level ?? 0, Pos = At(w.officer.pos), Driver = At(w.driver.pos),
                // A co-op resync keeps the recording when it swaps the world for the server's copy.
                Recording = IdOf(w.frames),
            };
        }

        /// Further off nobody gets an outline, so whether they are in sight is not looked at (metres).
        const double RANGE = 9;
        static bool Low(string state) => state == "prone" || state == "down" || state == "tased" || state == "struggling";
        /// A point a hand's width nearer the eye, so the thing itself does not count as being in its own way.
        static Vec3 Toward(Vec3 p, Vec3 eye)
        {
            var k = Math.Min(0.5, 0.15 / Js.Or(V8.Hypot(eye.x - p.x, eye.y - p.y, eye.z - p.z), 1));
            return P(p.x + (eye.x - p.x) * k, p.y + (eye.y - p.y) * k, p.z + (eye.z - p.z) * k);
        }

        /// What is close enough to use or talk to, and in sight. Null when nothing can be used: out, sitting in a car, or on patrol.
        public static F.OutlineFacts Outline(World w)
        {
            var o = w.officer;
            if (!o.alive || o.seated == true || w.opts.patrol == true) return null;
            var eye = Sim.Player.EyeOf(o);
            double Far(Vec3 p) => V8.Hypot(p.x - o.pos.x, p.z - o.pos.z);
            var suspects = new List<F.OutlineFacts.Person>();
            var i = -1;
            foreach (var d in Suspects.AllSuspects(w))
            {
                i++;
                var dist = Far(d.pos);
                if (d.escaped || dist > RANGE) continue;
                suspects.Add(new F.OutlineFacts.Person
                {
                    Id = i > 0 ? "extra" + i : "driver", Pose = Low(d.state) ? "low" : d.state == "in_car" ? "car" : d.state == "kneeling" ? "kneeling" : "up",
                    Pos = At(d.pos), Dist = dist, Hill = SharedTerrain.HeightAt(w.level, d.pos.x, d.pos.z), Seen = SightRules.SeesSuspect(w, d),
                });
            }
            var civilians = new List<F.OutlineFacts.Person>();
            foreach (var c in w.civilians)
            {
                var dist = Far(c.pos);
                if (c.state == "gone" || dist > RANGE) continue;
                var down = c.state == "down";
                bool See(double y) => SightRules.ClearView(w, eye, P(c.pos.x, y, c.pos.z));
                civilians.Add(new F.OutlineFacts.Person
                {
                    Id = c.id, Pose = down ? "low" : "up", Pos = At(c.pos), Dist = dist, Seen = down ? See(0.3) : See(0.95) || See(SkeletonRules.HEAD_Y),
                });
            }
            return new F.OutlineFacts { Eye = At(eye), Yaw = o.yaw, Pitch = o.pitch, Suspects = suspects, Civilians = civilians, Door = Door(w, eye), CarDoor = CarDoor(w, eye), Gun = Gun(w, eye) };
        }

        static readonly double[] HIGH = { 1, 1.8 }, ALONG = { 0.15, 0.5, 0.85 };
        static F.OutlineFacts.Thing Door(World w, Vec3 eye)
        {
            var i = (int)PaidLeave.Sim.Doors.NearestDoor(w);
            if (i < 0) return null;
            var def = w.level.doors[i];
            var ends = PaidLeave.Sim.Doors.DoorSegment(def, w.doors[i].angle);
            var (a, b) = (ends[0], ends[1]);
            // One in the next wall along is in reach too, so it has to be in sight; its top half counts, as a counter can stand in front.
            var seen = false;
            foreach (var y in HIGH)
                foreach (var k in ALONG)
                    seen = seen || SightRules.ClearView(w, eye, Toward(P(a.x + (b.x - a.x) * k, y, a.z + (b.z - a.z) * k), eye));
            if (!seen) return null;
            return new F.OutlineFacts.Thing
            {
                Id = def.id, At = new F.Vec3((a.x + b.x) / 2, 1, (a.z + b.z) / 2),
                Box = new List<F.Vec3> { new F.Vec3(a.x, 0.05, a.z), new F.Vec3(a.x, 2.1, a.z), new F.Vec3(b.x, 0.05, b.z), new F.Vec3(b.x, 2.1, b.z) },
            };
        }
        static F.OutlineFacts.Thing CarDoor(World w, Vec3 eye)
        {
            var seat = VehicleRules.ReachableSeat(w);
            if (seat == null) return null;
            var d = VehicleRules.DoorsOf(seat.car)[(int)seat.seat];
            var x = Js.Sign(d.x) * 0.95;
            Vec3 On(double z, double y) => VehicleRules.CarPoint(seat.car, new XZ { x = x, z = z }, y);
            var at = On(d.z, 0.8);
            if (!SightRules.ClearView(w, eye, Toward(at, eye))) return null;
            return new F.OutlineFacts.Thing
            {
                Id = seat.car.id, At = At(at), Box = new List<F.Vec3> { At(On(d.z - 0.9, 0.35)), At(On(d.z - 0.9, 1.25)), At(On(d.z + 0.6, 0.35)), At(On(d.z + 0.6, 1.25)) },
            };
        }
        static F.OutlineFacts.Thing Gun(World w, Vec3 eye)
        {
            if (!Interactions.CanSecure(w)) return null;
            var at = w.groundGun.pos;
            return SightRules.ClearView(w, eye, Toward(P(at.x, at.y + 0.1, at.z), eye)) ? new F.OutlineFacts.Thing { Id = "groundGun", At = At(at) } : null;
        }

        // ---- fpvHud.ts, fpvMarks.ts, swarmHud.ts ----

        /// A drone's display. `f` as its own pilot has it (`FpvOf`).
        public static F.FpvFacts Drone(FpvFrame f) => new F.FpvFacts
        {
            Phase = f.phase, Why = f.why, At = f.at, Battery = f.battery, Alt = f.pos.y, Roll = f.roll, Snow = f.snow, Speed = f.speed, Dead = f.dead == true, Lost = f.lost,
            Left = f.left, Every = f.every, Full = f.full, Score = f.score, Hits = f.caught, Swipes = f.swipes, Ammo = f.ammo, Combo = f.combo, Best = f.best, Apart = f.apart == true,
            Close = f.close == null ? null : new F.FpvFacts.Pass { At = f.close.at, D = f.close.d, Items = f.close.items, Both = f.close.both == true },
            Netted = f.netted?.ConvertAll(n => new F.FpvFacts.Caught { Si = (int)n.si, At = n.at, Up = n.up == true }),
        };

        /// Who a drone could see. `f`: the whole picture, `me`: which officer flies.
        public static F.FpvMarksFacts DroneMarks(World w, FpvFrame f, int me)
        {
            var own = FpvRules.FpvOf(f, me);
            var facts = new F.FpvMarksFacts
            {
                Flying = f.phase == "fly" && own.dead != true, Pos = At(own.pos), Yaw = own.yaw, Runners = new List<F.FpvMarksFacts.Runner>(), Mates = new List<F.FpvMarksFacts.Mate>(),
            };
            if (!facts.Flying) return facts;
            var roles = w.incident.roles;
            var all = Suspects.AllSuspects(w);
            for (var i = 0; i < all.Count && i < 2; i++)
            {
                var (si, d) = (i, all[i]);
                var down = d.state == "prone" || d.state == "rising";
                bool Sight(double y) => SightRules.ClearView(w, own.pos, P(d.pos.x, d.pos.y + y, d.pos.z));
                facts.Runners.Add(new F.FpvMarksFacts.Runner
                {
                    Name = (si > 0 ? roles.extras?.At(si - 1)?.label : roles.driver.label)?.ToUpperInvariant() ?? "", Bag = own.bags.At(si) ?? 0, Pos = At(d.pos), Down = down,
                    Netted = own.netted != null && own.netted.Exists(n => n.si == si),
                    Seen = w.fpv?.runners.At(si)?.@out != true && (!down && Sight(1.35) || Sight(0.8) || Sight(0.3)),
                });
            }
            void Mate(IFlightFrame n, int i)
            {
                if (i == me || n.dead == true || n.off == true || !SightRules.ClearView(w, own.pos, n.pos)) return;
                facts.Mates.Add(new F.FpvMarksFacts.Mate { Name = w.officers.At(i)?.name ?? "Unit " + (i + 1), Pos = At(n.pos) });
            }
            Mate(f, 0);
            for (var i = 0; i < (f.wing?.Count ?? 0); i++) Mate(f.wing[i], i + 1);
            return facts;
        }

        /// The drones that get a mark on the display: of the first wave every one, later those that dive, and none through a wall.
        public static F.SwarmFacts Sky(World w, TypesFrame f, Vec3 eye)
        {
            var k = f.swarm;
            if (k == null || k.phase == "open") return null;
            var list = new List<F.SwarmFacts.Drone>();
            for (var i = 0; i < k.list.Count; i += (int)SwarmRules.SWARM_STRIDE)
            {
                double kind = k.list[i + 1], st = k.list[i + 8];
                if (st >= 6) continue;
                var hot = st == 3 || st == 4 || kind == 3;
                if (k.n > 1 && !hot) continue;
                var at = P(k.list[i + 2], k.list[i + 3], k.list[i + 4]);
                if (SightRules.ClearView(w, eye, at))
                    list.Add(new F.SwarmFacts.Drone { Id = (int)k.list[i], Kind = (int)kind, At = At(at), Speed = new F.Vec3(k.list[i + 5], k.list[i + 6], k.list[i + 7]), Hot = hot });
            }
            return new F.SwarmFacts { T = f.t, Phase = k.phase, At = k.at, N = k.n, Of = k.of, Left = k.left, Hp = k.hp, List = list.ToArray() };
        }
    }
}
