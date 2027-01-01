// From packages/sim/src/dialogue/attention.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class DialogueAttention
    {
        /// <summary>
        /// What people do while others talk (docs/staging.md, "Acting"): they look at whoever is speaking, a
        /// speaker looks at whoever they are answering, and someone waiting for the officer's answer waits
        /// like a person. No dice: the same for every player.
        /// </summary>
        internal const double HEAR_M = 9;

        /// <summary>Heads turn one after another, not like a tennis crowd (seconds after the line starts).</summary>
        internal const double TURN_S = 0.18;

        /// <summary>After the last word they stay with whoever said it, in case there is more, not straight back to the officer.</summary>
        internal const double STAY_S = 2.5;

        internal static List<string> Everyone(World w) =>
            new List<string> {
                "driver",
                Js.Spread(w.extras.Map((_, i) => $"extra{Js.Str(i + 1)}")),
                Js.Spread(w.civilians.ConvertAll(c => c.id)),
            };

        /// <summary>Free to look about: up or seated, and in nobody's fight.</summary>
        internal static bool Free(ICivilianOrDriver p)
        {
            if (p.hp <= 0) return false;
            if (p is Driver)
                return new List<string> { "in_car", "standing", "hands_up", "kneeling", "cuffed" }.Contains(p.state)
                && ((Driver)p).ragdoll == null
                && !Js.Truthy(((Driver)p).slump)
                && !((Driver)p).gunOut
                && !((Driver)p).knifeOut
                && !p.phoneOut;
            return new List<string> { "idle", "argue", "film", "cower" }.Contains(p.state) && !((Civilian)p).scared;
        }

        /// <summary>Who is saying the line now, by the names scripts use (`officer`, `driver`, `extra1`, a bystander's id).</summary>
        public static string SpeakerNow(World world)
        {
            var n = world.floor.now.talk;
            if (n == null || n.until <= world.t) return null;
            var part1 = n.who.SplitBy(":");
            var kind = part1.At(0);
            var civ = part1.At(1);
            var si = part1.At(2);
            if (kind == "civilian") return civ;
            if (kind == "driver") return Js.Truthy(si) && si != "0" ? $"extra{si}" : "driver";
            if (kind == "medic") return Others.TalkingMedic(world);
            return "officer";
        }

        /// <summary>The officer they answer: whoever spoke to them last, or the nearest one when that one is gone.</summary>
        internal static Vec3 OfficerBy(World world, Vec3 at)
        {
            var here = world.officers.FindAll(o => o.alive && o.away != true);
            var asked = world.officers.At(world.floor.react.askedBy);
            if (asked != null && here.Contains(asked)) return asked.pos;
            return here.ConvertAll(o => o.pos).SortJs(
                (a, b) => SharedMath.Dist2d(a, at) - SharedMath.Dist2d(b, at)
            ).At(0);
        }

        /// <summary>Once a tick, after everyone has moved: who looks at whom.</summary>
        public static void UpdateAttention(World world)
        {
            var now = SpeakerNow(world);
            var f = world.floor;
            if (Js.Truthy(now) && now != f.heard?.who)
                f.heard = new FloorHeard { who = now, before = f.heard != null ? f.heard.who : null };
            if (Js.Truthy(now)) f.heard.until = f.now.talk.until;
            var who = now ?? (f.heard != null && world.t < (f.heard.until ?? 0) + STAY_S ? f.heard.who : null);
            var since = world.t - (f.now.talk?.from ?? 0);
            var said = Js.Truthy(who)
            && who != "officer"
                ? (ICivilianOrDriverOrOther)StageRules.PersonOf(world, who) ?? Others.OtherOf(world, who)
                : null;
            Everyone(world).ForAll(
                (id, i) =>
                {
                    var p = StageRules.PersonOf(world, id);
                    if (p == null) return;
                    var s = p.stage;
                    if (s?.attends == true)
                    {
                        s.gaze = null;
                        s.attends = null;
                        s.bang = null;
                    }
                    if (s != null) s.hears = null;
                    // Something banged, broke or fell over there: that first, whoever is talking.
                    var noise = JoltsRules.JoltLook(world, id);
                    if (noise != null
                        && s?.gaze == null
                        && !(s?.look != null
                        || s?.shy == true
                        || s?.move != null)
                        && Free(p))
                    {
                        var body = p.stage ??= new StageBody { body = "stand", arms = "free", busy = false };
                        body.gaze = noise;
                        body.attends = body.bang = true;
                        // His shoulders stay where the officer has them: which way a suspect stands is a rule, not a look.
                        // And in the middle of an answer it is a glance, not somebody turning their back on the officer.
                        var o = id == who && f.heard?.before == "officer" ? OfficerBy(world, p.pos) : null;
                        if (o != null && SharedMath.Dist2d(o, p.pos) < HEAR_M)
                            body.hears = new StageBodyHears { x = o.x, z = o.z, says = true };
                        else if (!(p is Driver)) body.hears = new StageBodyHears(noise);
                        return;
                    }
                    // Talking to the officer, on their feet: they turn to them, whatever the scene had them facing.
                    var o1 = OfficerBy(world, p.pos);
                    if (id == who
                        && f.heard?.before == "officer"
                        && s != null
                        && !(Js.Truthy(s.once?.to)
                        || s.look != null
                        || s.shy == true
                        || s.move != null
                        || s.walk != null
                        || StageRules.SETTLED.Contains(s.body))
                        && Free(p)
                        && o1 != null
                        && SharedMath.Dist2d(o1, p.pos) < HEAR_M)
                    {
                        s.gaze = null;
                        s.hears = new StageBodyHears { x = o1.x, z = o1.z, says = true };
                        return;
                    }
                    // What the scene has them look at (or not look at) comes first.
                    if (s?.gaze != null
                        || s?.look != null
                        || s?.shy == true
                        || s?.move != null
                        || s?.walk != null
                        || !Free(p))
                        return;
                    Vec3 at = null;
                    if (id == who)
                    {
                        var to = f.heard?.before;
                        if (Js.Truthy(to) && to != "officer" && to != id)
                            at = ((ICivilianOrDriverOrOther)StageRules.PersonOf(
                                world,
                                to
                            ) ?? Others.OtherOf(world, to))?.pos;
                    }
                    else if (said != null && since > TURN_S * (1 + i % 3)) at = said.pos;
                    if (at == null || SharedMath.Dist2d(at, p.pos) > HEAR_M || SharedMath.Dist2d(at, p.pos) < 0.2)
                        return;
                    var body1 = p.stage ??= new StageBody { body = "stand", arms = "free", busy = false };
                    body1.gaze = new XZ { x = at.x, z = at.z };
                    body1.attends = true;
                    body1.hears = new StageBodyHears(body1.gaze);
                }
            );
        }

        /// <summary>Waiting for the officer to say something, by how he came to the call.</summary>
        internal static readonly Table<List<List<string>>> WAITS = new Table<List<List<string>>> {
            ["nervous"] = new List<List<string>> {
                new List<string> { "listening", "nod" },
                new List<string> { "dreading", "lookDown" },
                new List<string> { "hopeful", "leanIn" },
                new List<string> { "guilty", "lookAway" },
            },
            ["hostile"] = new List<List<string>> {
                new List<string> { "stubborn", "chinUp" },
                new List<string> { "irritated", "shrug" },
                new List<string> { "fuming", "lookAway" },
                new List<string> { "scoffing", "headBack" },
            },
            ["drunk"] = new List<List<string>> {
                new List<string> { "confused", "leanIn" },
                new List<string> { "spacedOut", "lookDown" },
                new List<string> { "remembering", "lookAway" },
                new List<string> { "hopeful", "nods" },
            },
            ["calm"] = new List<List<string>> {
                new List<string> { "listening", "nod" },
                new List<string> { "skeptical", "chinUp" },
                new List<string> { "bored", "lookAway" },
                new List<string> { "hopeful", "shrug" },
            },
        };

        internal const double WAIT_FIRST = 3.2;

        internal const double WAIT_EVERY = 5;

        /// <summary>A choice has been open since `since`: whoever it is put to does something about the silence.</summary>
        public static void WhileWaiting(World world, string who, double since, bool can)
        {
            // Counted in ticks: in seconds, rounding skipped the moment in half the calls.
            var ticks = Js.Round((world.t - since - WAIT_FIRST) * 30);
            if (ticks < 0 || Js.Truthy(ticks % (WAIT_EVERY * 30))) return;
            var n = ticks / (WAIT_EVERY * 30);
            var p = StageRules.PersonOf(world, who);
            // Somebody lying there wide awake waits too, with the face alone.
            if (p == null
                || !(Free(p)
                || p is Driver
                && p.state == "down"
                && p.hp > 0
                && !Js.Truthy(((Driver)p).slump)))
                return;
            var kind = p is Driver ? ((Driver)p).temper.kind : "calm";
            var list = WAITS[kind] ?? WAITS["calm"];
            var part1 = list[(int)(n % list.Count)];
            var face = part1[0];
            var beat = part1[1];
            StageRules.FaceUntil(world, who, face, world.t + 3);
            if (can) StageRules.ActBeat(world, who, new ActBeatB { @do = beat });
        }

        /// <summary>Everyone near when the talk is cut short by what somebody did.</summary>
        internal static readonly Table<List<string>> SHOCK = new Table<List<string>> {
            ["gun"] = new List<string> { "alarmed", "alarmed" },
            ["shot"] = new List<string> { "terrified", "terrified" },
            ["tased"] = new List<string> { "hurt", "wincing" },
            ["hit"] = new List<string> { "offended", "stunned" },
            ["cuffed"] = new List<string> { "resigned", "wincing" },
            ["weapon"] = new List<string> { "defiant", "panicked" },
            ["ran"] = new List<string> { "panicked", "stunned" },
        };

        public static void FaceTrouble(World world, string cause)
        {
            var faces = SHOCK[cause];
            if (faces == null) return;
            foreach (var id in Everyone(world))
            {
                var p = StageRules.PersonOf(world, id);
                if (p != null && p.hp > 0 && SharedMath.Dist2d(p.pos, world.officer.pos) < 15)
                    StageRules.FaceUntil(world, id, faces[id == "driver" ? 0 : 1], world.t + 3);
            }
        }
    }
}
