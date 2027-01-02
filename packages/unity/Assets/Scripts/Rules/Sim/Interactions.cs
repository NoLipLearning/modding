// From packages/sim/src/interactions.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class Interactions
    {
        internal static readonly Table<double?> TAKEDOWN_CHANCE = new Table<double?> {
            ["hands_up"] = 0.85,
            ["rising"] = 0.9,
            ["flee"] = 0.7,
            ["standing"] = 0.45,
            ["holding"] = 0.5,
            ["armed"] = 0.3,
        };

        internal static double DistDriver(World w) => SharedMath.Dist2d(w.officer.pos, w.driver.pos);

        /// <summary>
        /// Nothing between the acting officer and the suspect that hands can't go through: no shut door, and no wall.
        /// (The last 20 cm don't count: a man slumped against a wall has his middle a little way into it.)
        /// </summary>
        internal static bool HandsReach(World w)
        {
            var o = w.officer.pos;
            var d = w.driver.pos;
            if (Doors.ShutDoorCrossing(w, o, d) != null) return false;
            var k = Math.Max(0, 1 - 0.2 / Math.Max(0.2, SharedMath.Dist2d(o, d)));
            var y = OVER_CARS;
            var near = new Vec3 { x = o.x + (d.x - o.x) * k, y = o.y + y, z = o.z + (d.z - o.z) * k };
            return !Raycast.WallBetween(w, new Vec3 { x = o.x, y = o.y + y, z = o.z }, near);
        }

        /// <summary>Higher than a car's roof and any furniture, lower than any wall (m).</summary>
        internal const double OVER_CARS = 1.7;

        public static bool CanCuff(World w)
        {
            var s = w.driver.state;
            return w.officer.alive && DistDriver(w) < 1.9 && !ExtinguisherRules.Alight(w.driver) && (s == "prone" || s == "kneeling" || s == "hands_up" && (StageRules.Tied(
                w.driver
            ) || w.driver.handsBehind) || s == "struggling" || s == "tased" && w.driver.t > 1 || s == "down" && DriverWildcards.PlayingDead(
                w
            )) && HandsReach(w);
        }

        public static bool CanTakedown(World w) =>
            w.officer.alive
            && DistDriver(w) < 1.7
            && TAKEDOWN_CHANCE[w.driver.state] != null
            && HandsReach(w);

        public static bool CanSecure(World w) =>
            w.officer.alive
            && w.groundGun.visible
            && SharedMath.Dist2d(w.officer.pos, w.groundGun.pos) < 1.6;

        public static bool CanAid(World w) =>
            w.officer.alive
            && !w.driver.aided
            && DistDriver(w) < 2.2
            && (w.driver.wounded
            || w.driver.slump == "overdose")
            && (w.driver.state == "down"
            || w.driver.state == "prone"
            || w.driver.state == "cuffed"
            || w.driver.state == "in_car"
            && w.driver.slump == "overdose")
            && Doors.ShutDoorCrossing(w, w.officer.pos, w.driver.pos) == null;

        /// <summary>
        /// Code 4 is allowed once the main suspect is cuffed, down, gone or helped, and no extra suspect is
        /// still a danger (armed, running, or hiding). An extra who just stands there doesn't hold the call open.
        /// </summary>
        public static bool CanClear(World w) =>
            w.opts.patrol != true
            && !w.mission.ended
            && w.officer.alive
            && !Protest.Marching(w)
            && !SceneRules.SceneHasCall(w)
            && !ClosingRules.HurtUnsaid(w)
            && (!Suspects.Unresolved(Suspects.MainSuspect(w))
            || ClosingRules.MayLeave(w))
            && !Suspects.ExtraSuspects(w).Exists(
                x => Suspects.Unresolved(x)
                && (x.gunOut
                || x.knifeOut
                || x.state == "armed"
                || x.state == "flee"
                || x.hide?.phase == "down")
            );

        internal static void Takedown(World world)
        {
            var d = world.driver;
            var chance = Fists.TakedownBonus(d, TAKEDOWN_CHANCE[d.state] ?? 0);
            var wasRising = d.state == "rising";
            Combat.NoteForce(world, "takedown");
            // Whoever can be grabbed is wrestled down, and may slip out of it. One with a weapon in his hand is rushed.
            if (Scuffle.Tackle(world, chance)) return;
            if (world.rng.Next() < chance)
            {
                DriverActions.DropGun(world);
                d.phoneOut = false;
                RagdollControl.StartRagdoll(world, "takedown");
                // Taken back down mid-way up, he keeps fighting from the ground.
                if (wasRising)
                {
                    DriverActions.SetState(world, "struggling");
                    d.rise = 0;
                }
                else DriverActions.SetState(world, "prone");
                world.events.Add(new SimEvent { t = world.t, type = "takedown", ok = true });
                DriverActions.DriverSay(world, "Get off me!", true);
            }
            else
            {
                world.events.Add(new SimEvent { t = world.t, type = "takedown", ok = false });
                var o = world.officer;
                var ax = o.pos.x - d.pos.x;
                var az = o.pos.z - d.pos.z;
                var l = Js.Or(V8.Hypot(ax, az), 1);
                o.vel.x += ax / l * 4;
                o.vel.z += az / l * 4;
                d.compliance = Math.Max(0, d.compliance - 10);
                DriverActions.DriverSay(world, "Don't touch me!", true);
            }
        }

        /// <summary>Twist: he yanks free mid-cuffing, then runs (if he wanted to) or squares up.</summary>
        internal static void PullAway(World world)
        {
            var d = world.driver;
            var o = world.officer;
            o.cuffProg = 0;
            o.autoCuff = false;
            DriverTwists.FireTwist(world, "pullAway");
            DriverMood.Bump(world, "anger", 20);
            d.handsBehind = false;
            d.stayKneel = false;
            if (d.intent == "flee" && !d.fledOnce && !d.ragdolled)
            {
                d.fledOnce = true;
                DriverActions.SetState(world, "flee");
                world.events.Add(new SimEvent { t = world.t, type = "flee" });
            }
            else
            {
                d.compliance = Math.Max(0, d.compliance - 35);
                if (!d.ragdolled) DriverActions.SetState(world, "standing");
            }
            DriverActions.DriverSay(world, "Get off me, man!", true);
        }

        /// <summary>What the use key (F) does right now, for the hint bar; null if nothing.</summary>
        public static string UseHint(World w)
        {
            return Suspects.AsSuspect(w, Suspects.NearestSuspect(w), () => UseHintNow(w));
        }

        /// <summary>Only the main suspect grabs for a gun, whoever is standing closest.</summary>
        internal static string GrabText(World w, string text) =>
            SharedPronouns.AboutPerson(text, w.incident.roles.driver.look?.sex);

        internal static string UseHintNow(World w)
        {
            // Plan 13: a grab for your gun beats every other prompt.
            var g = w.grab;
            if (g != null && g.oi == w.officers.IndexOf(w.officer))
            {
                if (g.phase == "tell") return GrabText(w, "He is going for your gun! Shove him (U)");
                var n = Js.Round(Math.Max(0, Math.Min(1, g.bar)) * 10);
                var bar = $"{"■".Repeat(n)}{"□".Repeat(10 - n)}";
                // Dec 18: a tap right after his yank counts double, and a shove helps now and then.
                if (g.lastYank != null && w.t - g.lastYank.Value <= Grab.GRAB.counterWindow)
                    return GrabText(w, $"He YANKS! Tap F now! {bar}");
                var shove = w.t - (g.shoveAt ?? -1000000000) >= Grab.GRAB.shoveCooldown ? " · U shove" : "";
                return $"Tap F! Hold on to it {bar}{shove}";
            }
            if (Scuffle.Mine(w)) return Suspects.AboutSuspectText(w, Scuffle.Hint(w));
            if (w.officer.seated == true) return VehicleRules.CarHint(w);
            if (w.officer.hose != null) return HoseHoldRules.HoseHint(w);
            if (w.officer.ext != null) return ExtinguisherRules.ExtinguisherHint(w);
            var up = OfficerDown.ReviveHint(w);
            if (Js.Truthy(up)) return up;
            if (w.critters != null && CrittersRules.OnMate(w) != null) return "F  Pull the raccoon off your partner!";
            if (w.critters != null && CrittersRules.Clinging(w, w.officers.IndexOf(w.officer)) != null)
                return "There's a raccoon on you! Get your partner!";
            if (MuckRules.MuckyMate(w) != null) return "F  Wipe your partner's camera";
            if (w.officer.muck != null && CrewRules.OnDuty(w).Count > 1)
                return "You can't see! Get a partner to wipe it off";
            // A long gun in hand takes both hands: say so instead of offering what can't be done.
            if (LongGuns.HandsFull(w.officer) && TwoHandedJob(w)) return LongGuns.SlingFirst(w.officer);
            if (CanCuff(w) && w.driver.state == "struggling")
                return w.officer.cuffProg > 0
                    ? Suspects.AboutSuspectText(w, "Pinning him… keep holding F")
                    : Suspects.AboutSuspectText(w, "He's fighting to get up! Hold F to pin and cuff");
            if (CanCuff(w)) return w.officer.cuffProg > 0 ? "Handcuffing…" : "Hold F to handcuff";
            if (CanSecure(w)) return "F  Secure weapon";
            var duel = SceneRules.DuelHint(w) ?? SceneRules.HoldHint(w);
            if (Js.Truthy(duel)) return duel;
            var hands = SceneRules.SceneUse(w);
            if (hands != null) return SceneRules.HeaveHint(w, hands.choice) ?? $"F  {hands.choice.label}";
            if (SceneRules.HandsOnHim(w)) return null;
            var pull = DriverPull.PullHint(w);
            if (Js.Truthy(pull)) return pull;
            var found = CrewRules.FindHere(w);
            if (found != null) return $"F  {found.label}";
            if (CanTakedown(w)) return w.driver.state == "flee" && Scuffle.On ? "F  Grab him!" : "F  Take down";
            var hose = HoseHoldRules.HoseHint(w);
            if (Js.Truthy(hose)) return hose;
            var ext = ExtinguisherRules.ExtinguisherHint(w);
            if (Js.Truthy(ext)) return ext;
            if (K9Chase.CanSendDog(w)) return $"F  Send {K9.DOG_NAME}";
            if (K9.CanPet(w)) return $"F  Pet {K9.DOG_NAME}";
            var spikes = Spikes.SpikeHint(w);
            if (Js.Truthy(spikes)) return spikes;
            var person = StreetStop.StopHint(w);
            if (Js.Truthy(person)) return person;
            var car = VehicleRules.CarHint(w);
            if (Js.Truthy(car)) return car;
            var i = w.officer.alive ? Doors.NearestDoor(w) : -1;
            if (i >= 0)
            {
                var def = w.level.doors[(int)i];
                var st = w.doors[(int)i];
                if (def.kind == "gate") return $"F  {(st.open ? "Close" : "Open")} gate";
                if (StickyDoors.IsSticky(w, i))
                {
                    var left = StickyDoors.WedgeLeft(w, i);
                    if (st.open && left > 0)
                        return $"F  Kick the wedge back in{(left < StickyDoors.SLIPPING_S ? " (slipping)" : "")}";
                    if (st.open) return "Holding the door   F  Kick a wedge under it";
                    return "F  Open door (it won't stay open)   G  Peek   V  Kick";
                }
                if (st.open) return "F  Close door";
                if (st.locked) return "Locked   V  Kick";
                return $"F  Open door   G  {(st.peek ? "Close" : "Peek")}   V  Kick";
            }
            return null;
        }

        public static void UpdateInteractions(World world, PlayerInput input)
        {
            var o = world.officer;
            var pressed = input.interact && !o.lastInteract;
            o.lastInteract = input.interact;
            if (o.seated == true)
            {
                if (pressed) VehicleRules.UseCar(world);
                return;
            }
            // His hands are full of somebody who fights the handcuffs.
            if (Scuffle.Mine(world)) return;
            // A partner on the ground comes before anything else the key could do.
            if (OfficerDown.UpdateOfficerDown(world, input))
            {
                o.cuffProg = 0;
                return;
            }
            if (pressed && world.critters != null && CrittersRules.PullOff(world)) return;
            if (pressed && MuckRules.WipeMate(world)) return;
            if (Js.Truthy(input.trunkGun) && o.alive) LongGuns.TrunkGun(world, input.trunkGun);
            if (world.opts.freeRoam == true
                && StreetStop.UseStop(world, input.interact, pressed, VehicleRules.ReachableSeat(world) != null))
                return;
            // With a long gun in hand, the use key can't cuff, search, help or take anyone down.
            var busy = LongGuns.HandsFull(o) && TwoHandedJob(world);
            if (busy && (pressed || input.aid && CanAid(world))) LongGuns.RefuseTwoHands(world);
            if (busy)
            {
                o.cuffProg = 0;
                o.autoCuff = false;
            }
            else if (pressed && CanSecure(world))
            {
                world.groundGun.visible = false;
                world.events.Add(new SimEvent { t = world.t, type = "secured" });
                MissionRules.OfficerSay(world, "Weapon secured.");
            }
            else if (pressed && !CanCuff(world) && SceneRules.UseScene(world))
            {
            }
            else if (pressed && !CanCuff(world) && SceneRules.HandsOnHim(world))
            {
            }
            else if (pressed && !CanCuff(world) && DriverPull.TakePull(world))
            {
            }
            else if (pressed && !CanCuff(world) && CrewRules.TakeFind(world))
            {
            }
            else if (pressed && CanTakedown(world) && !(world.driver.state == "hands_up" && CanCuff(world)))
            {
                // (A man standing there with his hands behind his back is cuffed, not thrown on the ground.)
                Takedown(world);
            }
            else if (pressed && !CanCuff(world) && HoseHoldRules.TakeHose(world))
            {
            }
            else if (pressed && !CanCuff(world) && ExtinguisherRules.TakeExtinguisher(world))
            {
            }
            else if (pressed && !CanCuff(world) && K9Chase.CanSendDog(world))
            {
                K9Chase.SendDog(world);
            }
            else if (pressed && !CanCuff(world) && K9.CanPet(world))
            {
                K9.PetDog(world);
            }
            else if (pressed && !CanCuff(world) && Secrets.SecretToUse(world) != null)
            {
                Secrets.UseSecret(world, Secrets.SecretToUse(world));
            }
            else if (pressed && !CanCuff(world) && Spikes.UseSpikes(world))
            {
            }
            else if (pressed && VehicleRules.ReachableSeat(world) != null)
            {
                VehicleRules.UseCar(world);
            }
            else if (pressed && !CanCuff(world) && Doors.NearestDoor(world) >= 0)
            {
                var i = Doors.NearestDoor(world);
                if (world.doors[(int)i].open && StickyDoors.IsSticky(world, i)) StickyDoors.WedgeDoor(world, i);
                else Doors.ToggleDoor(world, i);
            }
            if (input.peek == true && o.alive && Doors.NearestDoor(world) >= 0)
                Doors.PeekDoor(world, Doors.NearestDoor(world));
            if (input.kick == true)
            {
                var k = Doors.KickableDoor(world);
                if (k >= 0 && Doors.KickDoor(world, k) && !Doors.NewKick) Rooms.StartleFromKick(world, k);
            }
            if (!CanCuff(world)) o.autoCuff = false;
            if ((input.interact || o.autoCuff) && CanCuff(world) && !busy)
            {
                // A suspect fighting on the ground takes longer to get the cuffs on.
                // On his knees with his hands up, he brings them behind his back as he is taken by the wrists: an officer bent over him
                // can't fetch them from beside his head.
                var knees = world.opts.handsOn == true && world.driver.state == "kneeling";
                if (knees) world.driver.handsBehind = true;
                var cuffS = world.driver.state == "struggling" ? 2.6 : knees ? 1.4 : world.driver.handsBehind ? 1.1 : 1.6;
                o.cuffProg += Types.DT / cuffS;
                if (Scuffle.Starts(world)) return;
                if (o.cuffProg > 0.55 && DriverTwists.HasTwist(world, "pullAway"))
                {
                    PullAway(world);
                    return;
                }
                if (o.cuffProg >= 1)
                {
                    InCustody(world, world.driver.state == "hands_up");
                }
            }
            else
            {
                o.cuffProg = 0;
            }
            // Render aid has its own key (Eric, Dec 18: aid and handcuff on one button made no sense).
            if (input.aid && CanAid(world) && !busy)
            {
                var od = world.driver.slump == "overdose";
                var care = world.incident.roles.driver.startsDown == true ? world.incident.roles.driver.startsDown : world.incident.roles.driver.slumped;
                DriverSlump.GiveAid(
                    world,
                    od
                        ? "Dispatch, Unit 12, possible overdose, he's barely breathing. Giving Narcan now. Start E.M.S."
                        : care == true
                            ? "Dispatch, Unit 12, patient needs medical help. Start E.M.S. I am giving first aid."
                            : "Dispatch, Unit 12, suspect is injured. Start E.M.S. I'm applying pressure."
                );
            }
            if (input.clear && CanClear(world))
            {
                ClosingRules.LeaveIt(world);
                MissionRules.EndMission(world, 2.4, "cleared");
            }
            else if (input.clear && world.opts.patrol != true && !world.mission.ended && world.officer.alive)
                world.mission.refused = new OfficerRefused { t = world.t, why = ClearRefusal(world) };
        }

        /// <summary>The cuffs are on him.</summary>
        internal static void InCustody(World world, bool onFeet)
        {
            world.officer.cuffProg = 0;
            world.officer.autoCuff = false;
            world.driver.onFeet = onFeet;
            DriverActions.SetState(world, "cuffed");
            world.events.Add(new SimEvent { t = world.t, type = "cuffed" });
            // A man who has just had the whole talk has said his piece about it.
            if (!SceneRules.TalkedOut(world)) DriverActions.CuffWords(world);
            MissionRules.OfficerSay(
                world,
                $"Dispatch, {(world.officer.ai != null ? world.officer.name ?? "Unit 14" : "Unit 12")}, one in custody."
            );
        }

        /// <summary>Something the use key would do right now that needs both hands.</summary>
        internal static bool TwoHandedJob(World w)
        {
            return CanCuff(w) || CanSecure(w) || CanTakedown(w) || CanAid(w);
        }

        /// <summary>Why Code 4 can't be called yet, in plain words (plan W5: a call can always be ended).</summary>
        public static string ClearRefusal(World w)
        {
            if (Protest.Marching(w)) return "Not yet: the street's still full of balloons";
            var d = Suspects.MainSuspect(w);
            if (Suspects.Unresolved(d))
            {
                if (d.state == "flee") return "Not yet: the suspect is still running";
                if (d.gunOut || d.knifeOut || d.state == "armed") return "Not yet: the suspect is still armed";
                return "Not yet: the suspect isn't cuffed, helped or gone";
            }
            return "Not yet: someone else here is still a danger";
        }
    }
}
