// From packages/sim/src/mission.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class MissionRulesTally
    {
        public List<SimEvent> events;
        public double seen;
        public double n;
    }

    public static class MissionRules
    {
        /// <summary>Seconds the officer takes to switch the bodycam off when a call is cleared or the suspect gets away.</summary>
        public const double CAM_OFF_SECONDS = 2.4;

        /// <summary>How far into that sequence the button is pressed (the picture cuts out just after).</summary>
        public const double CAM_OFF_PRESS = 1.6;

        /// <summary>Cleared and escaped calls end with the officer switching the bodycam off; a downed officer's camera keeps rolling.</summary>
        public static bool HasCamOff(string reason)
        {
            return reason == "cleared" || reason == "escaped" || reason == "warned" || reason == "ticketed";
        }

        /// <summary>Ends the call after `delay` seconds and logs why. Only the first call counts.</summary>
        public static void EndMission(World world, double delay, string reason = "ended")
        {
            if (world.mission.ended) return;
            // The horde arena ends only when the officer goes down.
            // (As a call in a shift the march can be closed with Code 4, like any other.)
            if (reason == "cleared" && Protest.On(world) && world.opts.inShift == true) reason = "hordeOver";
            if (world.opts.horde == true && reason != "hordeOver") return;
            // Between calls there is no call to end: the camera went off and the picture stayed black until the next one.
            if (world.opts.patrol == true && HasCamOff(reason)) return;
            world.mission.ended = true;
            world.mission.endAt = world.t + (HasCamOff(reason) ? Math.Max(delay, CAM_OFF_SECONDS) : delay);
            world.mission.endReason = reason;
            world.events.Add(new SimEvent { t = world.t, type = "end", reason = reason });
        }

        /// <summary>Logs the moment the officer's thumb presses the bodycam button, once, on the tick it passes.</summary>
        public static void UpdateCamOff(World world)
        {
            var m = world.mission;
            if (!m.ended || !HasCamOff(m.endReason)) return;
            var at = m.endAt - CAM_OFF_SECONDS + CAM_OFF_PRESS;
            if (world.t >= at && world.t - Types.DT < at)
                world.events.Add(new SimEvent { t = world.t, type = "camOff" });
        }

        /// <summary>`{address}` in a script line becomes the street address of the call's site.</summary>
        public static string FillLine(World world, string text) =>
            SharedDialogue.FillText(
                text.Replace1("{address}", world.site?.address ?? "your location"),
                Suspects.MainSuspect(world).story?.vars ?? new Table<string>()
            );

        /// <summary>
        /// The current officer says what he is doing out loud ("I'm putting you in handcuffs."). It is a
        /// remark: said if there is room for it in the next few seconds, and let go if the scene has moved
        /// on. `must` is for news the player needs (a gun found, a record back): that waits its turn.
        /// </summary>
        public static bool OfficerSay(World w, string text, bool must = false) =>
            DialogueFloor.Say(
                w,
                new Line { type = "speak", who = "officer", text = text },
                new SayOpts { how = must ? "wait" : "remark" }
            );

        public static void Radio(World world, string text, bool aside = false)
        {
            DialogueFloor.Say(
                world,
                new Line { type = "radio", text = FillLine(world, text) },
                aside ? new SayOpts { aside = aside } : new SayOpts()
            );
        }

        /// <summary>A scripted dispatch line that is news the officer needs, not colour: it is never let go.</summary>
        internal static readonly Regex NEWS = Js.Re(@"Unit 14|E\.T\.A\.|caution|weapon|armed|gun|knife|violent", "i");

        /// <summary>On a shift call dispatch has already said where you are going: the briefing starts at once.</summary>
        internal const double SHIFT_BRIEFING_AT = 0.5;

        /// <summary>Plays the incident's scheduled dispatch lines.</summary>
        public static void UpdateDispatch(World world)
        {
            var next = world.incident.dispatch.At(world.mission.dispatchIdx);
            var at = next != null
            && world.opts.inShift == true
            && world.mission.dispatchIdx == 0
                ? Math.Min(next.at, SHIFT_BRIEFING_AT)
                : next?.at;
            if (next != null && world.t >= at.Value)
            {
                world.mission.dispatchIdx += 1;
                // Heard on the drive: it goes on the record (the incident video opens with it), not on the air.
                // Nor is it news to an officer who is already talking to the man, or already done with him.
                if (world.mission.dispatchIdx == 1
                    && (world.opts.briefed == true
                    || SceneRules.SceneBegun(world)
                    || world.mission.ended))
                {
                    world.events.Add(
                        new SimEvent { t = world.t, type = "radio", text = FillLine(world, next.text), heard = true }
                    );
                    return;
                }
                // Once you've called backup yourself, the script's own "Unit 14 is on the way" line is old news.
                if ((world.backup != null
                    || Modifiers.HasMod(world.opts.mods, "budget"))
                    && Js.Re(@"Unit 14", "").IsMatch(next.text))
                    return;
                // The briefing is news. The later lines are mostly the caller's running jokes: they wait for a
                // quiet moment and are let go if there is none, or once he is cuffed, hurt or gone.
                var aside = world.mission.dispatchIdx > 1
                && !NEWS.IsMatch(next.text);
                if (aside && !Suspects.Unresolved(Suspects.MainSuspect(world))) return;
                if (world.mission.dispatchIdx == 1)
                    DialogueFloor.Say(
                        world,
                        new Line { type = "radio", text = FillLine(world, next.text) },
                        new SayOpts { briefing = true }
                    );
                else Radio(world, next.text, aside);
            }
        }

        internal static bool EventMatches(SimEvent e, Condition c)
        {
            if (e.type != c.@event) return false;
            // Events about an extra suspect count only for conditions that name that suspect (`si`).
            if (Js.Truthy(e.si) && c.where?["si"] == null) return false;
            if (c.where == null) return true;
            var rec = Js.ToTable<object>(e);
            return c.where.Entries().TrueForAll(pair => Js.Same(rec[pair.Item1], pair.Item2));
        }

        internal static readonly Condition TALKED = new Condition {
            @event = "speak",
            where = new Table<object> { ["who"] = "officer", ["to"] = "driver" },
        };

        /// <summary>The call's own talk was had to the end and nobody was hurt, armed or running when it closed.</summary>
        internal static bool SettledByTalk(World world)
        {
            var d = Suspects.MainSuspect(world);
            return world.scene?.done.Exists(x => x.how == "over") == true && d.hp > 0 && !d.escaped && !d.gunOut && !d.knifeOut && !new List<string> {
                "armed",
                "flee",
                "struggling",
                "down",
            }.Contains(d.state) && !world.scene.rough;
        }

        /// <summary>Per world, per condition: how far through `world.events` we have counted, and the matches so far.</summary>
        internal static readonly WeakMap<World, JsMap<object, MissionRulesTally>> tallies = new WeakMap<World, JsMap<object, MissionRulesTally>>();

        internal static double EventCount(World world, Condition c)
        {
            var byCond = tallies.Get(world);
            if (byCond == null) tallies.Set(world, byCond = new JsMap<object, MissionRulesTally>());
            var t = byCond.Get(c);
            // A new events list (a restored or reset world) or a shorter one: count again from the start.
            if (t == null || t.events != world.events || t.seen > world.events.Count)
                byCond.Set(c, t = new MissionRulesTally { events = world.events, seen = 0, n = 0 });
            var ev = world.events;
            for (; t.seen < ev.Count; t.seen++) if (EventMatches(ev[(int)t.seen], c)) t.n++;
            return t.n;
        }

        /// <summary>Evaluates a scenario condition against the current world. Pure: never changes the world.</summary>
        public static bool CheckCondition(World world, Condition c)
        {
            if (c.@event != null)
            {
                // Counted as events arrive, not from the start each tick: a long run (the horde, an hour-long
                // shift) piles up thousands of events, and rescanning them all for every trigger every tick made
                // the game slower minute by minute.
                var need = c.count ?? 1;
                return EventCount(world, c) >= need;
            }
            if (c.after != null) return world.t >= c.after.Value;
            if (c.state != null) return c.state.Contains(world.driver.state);
            if (c.near != null)
            {
                var p = Points.PointAt(world, c.near) ?? StageRules.PlaceOf(world, c.near);
                if (p == null) return false;
                if (Js.Truthy(c.who))
                    return V8.Hypot(world.driver.pos.x - p.x, world.driver.pos.z - p.z) <= c.radius.Value;
                // Any officer on the call counts (a solo call has just the one).
                // Any player on the call counts (a solo call has just the one); the AI backup doesn't.
                return (world.officers.Count != 0
                    ? world.officers.FindAll(o => o.ai == null && o.away != true)
                    : new List<Officer> { world.officer }).Exists(
                    o => V8.Hypot(o.pos.x - p.x, o.pos.z - p.z) <= c.radius.Value
                );
            }
            if (c.flag != null) return world.mission.flags.Contains(c.flag);
            if (c.all != null) return c.all.TrueForAll(x => CheckCondition(world, x));
            if (c.any != null) return c.any.Exists(x => CheckCondition(world, x));
            return !CheckCondition(world, c.not);
        }

        internal static void RunAction(World world, SharedSchemasAction a)
        {
            if (a.radio != null)
            {
                // "Unit 14 is two minutes out", with Unit 14 standing there or twenty seconds away by dispatch's own word.
                if (world.backup == null || !Js.Re(@"\b(unit 14|fourteen|backup)('s| is)\b.*\bminutes? out\b", "i").IsMatch(a.radio))
                    Radio(world, a.radio);
            }
            else if (a.send != null)
            {
                var c = world.civilians.Find(x => x.id == a.send);
                if (c != null) c.sent = true;
            }
            else if (a.say != null)
                DialogueFloor.Say(world, new Line { type = "speak", who = a.say.who, text = a.say.text });
            else if (a.flag != null)
            {
                if (!world.mission.flags.Contains(a.flag)) world.mission.flags.Add(a.flag);
                world.events.Add(new SimEvent { t = world.t, type = "flag", name = a.flag });
            }
            else if (a.unlock != null) Doors.UnlockDoor(world, a.unlock);
            else if (a.lift != null) Doors.LiftDoor(world, a.lift);
            else if (a.act != null) StageRules.RunAct(world, a.act);
            else EndMission(world, a.end.Value, a.reason);
        }

        internal static void SetObjective(World world, double i, string status)
        {
            var ob = world.incident.objectives[(int)i];
            world.mission.objectives.Put(i, status);
            world.events.Add(
                new SimEvent { t = world.t, type = "objective", id = ob.id, status = status, text = ob.text }
            );
        }

        /// <summary>
        /// Runs the scenario's data: fires triggers whose condition first holds, then settles objectives.
        /// When the call ends, required objectives still open count as failed.
        /// </summary>
        /// <summary>Puts a flag up, once, and says so.</summary>
        public static void RaiseFlag(World world, string flag)
        {
            if (!world.mission.flags.Contains(flag)) world.mission.flags.Add(flag);
            world.events.Add(new SimEvent { t = world.t, type = "flag", name = flag });
        }

        public static void UpdateMission(World world)
        {
            var m = world.mission;
            if (m.finalized) return;
            if (m.due?.Exists(x => world.t >= x.at) == true)
            {
                foreach (var x in m.due.Each()) if (world.t >= x.at) RaiseFlag(world, x.flag);
                m.due = m.due.FindAll(x => world.t < x.at);
            }
            (world.incident.triggers ?? new List<Trigger>()).ForAll(
                (tr, i) =>
                {
                    if (m.triggersFired.At(i) == true || !CheckCondition(world, tr.when)) return;
                    m.triggersFired.Put(i, true);
                    world.events.Add(new SimEvent { t = world.t, type = "trigger", id = tr.id });
                    foreach (var a in tr.@do.Each()) RunAction(world, a);
                }
            );
            var obs = world.incident.objectives ?? new List<Objective>();
            obs.ForAll(
                (ob, i) =>
                {
                    if (m.objectives.At(i) != "active") return;
                    // Talking to him in a scene is making contact, however the call's own condition words it.
                    if ((ob.id == "contact" || ob.id == "talk") && CheckCondition(world, TALKED))
                    {
                        SetObjective(world, i, "done");
                        return;
                    }
                    if (ob.failed != null && CheckCondition(world, ob.failed)) SetObjective(world, i, "failed");
                    else if (CheckCondition(world, ob.done)) SetObjective(world, i, "done");
                }
            );
            if (m.ended)
            {
                m.finalized = true;
                // Settled by talking: whoever was not sent home or taken in did not need to be. That is no failure.
                if (SettledByTalk(world)) return;
                // Somebody who had to be got away from him is away from him once he is in handcuffs and nobody was hit.
                bool Unneeded(Objective ob) =>
                    ob.done.@event != null
                    && ob.done.@event == "civilianLeft"
                    && !Suspects.Unresolved(Suspects.MainSuspect(world))
                    && !world.events.Exists(e => e.type == "civilianHit");
                obs.ForAll(
                    (ob, i) =>
                    {
                        if (m.objectives.At(i) == "active" && ob.optional != true)
                            SetObjective(world, i, Unneeded(ob) ? "done" : "failed");
                    }
                );
            }
        }
    }
}
