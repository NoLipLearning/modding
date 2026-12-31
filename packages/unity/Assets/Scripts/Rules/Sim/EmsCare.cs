// From packages/sim/src/emsCare.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>
    /// What each of the two medics does for a patient, as two short lists of steps: who goes where, does what,
    /// for how long, and what they wait for. The first (0) is in charge of the patient; the second (1) drives,
    /// brings the stretcher and helps. `ems.ts` runs the lists side by side.
    /// </summary>
    public sealed partial class Step
    {
        /// <summary>Go here first.</summary>
        public string go;
        public string act;
        /// <summary>For at least this long (s).</summary>
        public double s;
        /// <summary>And until this has happened (see `EmsCall.done`).</summary>
        public string until;
        /// <summary>Said as they start.</summary>
        public string say;
        /// <summary>Happens as they start, or once they finish: `EFFECTS`, or just a mark for the other to wait for.</summary>
        public string starts;
        public string ends;
    }

    public static class EmsCare
    {
        /// <summary>The mattress above the wheels (m): legs folded, and at pushing height.</summary>
        public const double DECK_LOW = 0.34;

        public const double DECK_HIGH = 0.74;

        public static AtHeadResult SpotAt(World world, Vec3 p, Stations s, string spot)
        {
            if (spot == "by")
            {
                Vec3 At(double x, double z) => EmsCrew.Ahead(EmsCrew.SideStep(s.treat, s.treatFace, x), s.treatFace, z);
                var spots = new List<Vec3> {
                    At(1.05, -0.35),
                    At(-1.05, -0.35),
                    At(0.6, -1.1),
                    At(-0.6, -1.1),
                    At(0, -1.3),
                };
                var to = spots.Find(
                    q => EmsCrew.Standable(world, q)
                    && world.cars.TrueForAll(c => EmsCrew.Clearance(c, q) > 0.4)
                ) ?? spots[4];
                return new AtHeadResult { to = to, face = V8.Atan2(p.x - to.x, p.z - to.z) };
            }
            if (spot == "push") return new AtHeadResult { to = s.push, face = s.gurneyYaw };
            if (spot == "treat") return new AtHeadResult { to = s.treat, face = s.treatFace };
            if (spot == "head") return EmsBeside.AtHead(world, p, s.head, s.treat);
            // For compressions: out from under the nose of whoever is at the head.
            if (spot == "chest")
                return new AtHeadResult { to = EmsCrew.Ahead(s.treat, s.head, -0.2), face = s.treatFace };
            return new AtHeadResult { to = EmsCrew.Ahead(s.treat, s.head, -0.75), face = s.treatFace };
        }

        public static void MedicSay(World world, string text)
        {
            DialogueFloor.Say(world, new Line { type = "speak", who = "medic", text = text });
        }

        /// <summary>Where they are hurt the most (see `HIT_PARTS`); the chest, for anybody whose wounds aren't kept.</summary>
        internal static double Worst(World world, string id)
        {
            var w = EmsPatient.SuspectOf(world, id)?.wounds ?? new List<double>();
            var most = Js.Max(new List<double> { 0, Js.Spread(w) });
            return most > 0 ? w.IndexOf(most) : 1;
        }

        /// <summary>Things a step does to the world. Anything else in `starts` or `ends` is only remembered.</summary>
        internal static readonly Table<Action<World, EmsCall, Medic, string>> EFFECTS = new Table<Action<World, EmsCall, Medic, string>> {
            ["kit"] = (world, e, m, id) =>
            {
                var at = EmsBeside.BagSpot(world, m, id);
                e.kit = new FrameEmsKit { x = at.x, z = at.z, yaw = m.yaw };
                m.bag = null;
            },
            ["gurney"] = (_world, e, _1, _2) => e.grip = false,
            ["pads"] = (_world, e, _3, _4) =>
            {
                if (e.kit != null) e.kit.defib = true;
            },
            ["charged"] = (_world, e, _m, id) =>
            {
                e.on = new FrameEmsOn(e.on) { id = id, pads = true };
            },
            ["bandage"] = (world, e, _m, id) =>
            {
                e.on = new FrameEmsOn(e.on) { id = id, bandage = Worst(world, id) };
            },
            ["mask"] = (_world, e, _m, id) =>
            {
                e.on = new FrameEmsOn(e.on) { id = id, mask = true };
            },
            ["cover"] = (_world, e, _m, id) => e.covered.Add(id),
            ["three"] = (world, _e, _m, id) => EmsShock.CountDown(world, id, 3),
            ["two"] = (world, _e, _m, id) => EmsShock.CountDown(world, id, 2),
            ["clear"] = (world, _e, _m, id) => EmsShock.CountDown(world, id, 1),
            ["shock"] = (world, e, _m, id) => EmsShock.ShockPatient(world, e, id),
            ["narcan"] = (world, _e, _m, id) =>
            {
                var d = EmsPatient.SuspectOf(world, id);
                if (d != null && d.reviveAt <= 0) d.reviveAt = world.t + 3;
            },
            ["steady"] = (world, _e, _m, id) =>
            {
                var c = EmsPatient.CivOf(world, id);
                if (c != null && c.state != "gone") c.stagger = 0;
            },
            ["onFeet"] = (world, _e, _m, id) =>
            {
                var o = EmsPatient.OfficerOf(world, id);
                if (o?.down != null) OfficerDown.Revive(world, o);
            },
        };

        internal static void Happen(World world, EmsCall e, Medic m, string what)
        {
            if (!Js.Truthy(what)) return;
            if (Js.Truthy(e.patient)) EFFECTS[what]?.Invoke(world, e, m, e.patient);
            if (!e.done.Contains(what)) e.done.Add(what);
        }

        /// <summary>What the crew makes of them.</summary>
        public static string Assess(World world, string id)
        {
            if (EmsPatient.DeadNow(world, id)) return "dead";
            if (EmsPatient.OfficerOf(world, id) != null) return "release";
            var c = EmsPatient.CivOf(world, id);
            if (c != null) return c.state == "down" ? "transport" : "release";
            var d = EmsPatient.SuspectOf(world, id);
            if (d == null) return "transport";
            if (d.state == "in_car") return d.slump == "overdose" ? "narcan" : "fine";
            var hurt = d.wounded || d.hp < 100 || d.slump == "overdose" || id == "driver" && world.incident.roles.driver.startsDown == true;
            return hurt ? "transport" : "fine";
        }

        /// <summary>Bleeding (rather than ill).</summary>
        internal static bool Bleeding(World world, string id)
        {
            var d = EmsPatient.SuspectOf(world, id);
            return d != null ? d.wounded || d.hp < 100 : true;
        }

        /// <summary>Nobody does CPR on that: hit in the head, or not the first body they have been to.</summary>
        internal static bool BeyondHelp(World world, EmsCall e, string id)
        {
            if (e.seen.Count != 0) return true;
            var d = EmsPatient.SuspectOf(world, id);
            if (d != null) return (d.wounds.At(0) ?? 0) > 0;
            return world.events.Exists(x => x.type == "civilianHit" && x.id == id && x.zone == "head");
        }

        internal static readonly List<string> OFFICER = new List<string> {
            "Officer down! I've got you. Stay with me. You're not dying on my shift, I get off at six.",
            "Okay, officer, that's a scratch. A big one. Up you get.",
        };

        /// <summary>Both lists for this patient.</summary>
        public static List<List<Step>> CarePlan(World world, EmsCall e, string id, string outcome)
        {
            var says = SharedPronouns.AboutPerson(world.rng.Pick(EmsCrew.TREAT[outcome]), EmsPatient.SexOf(world, id));
            if (EmsPatient.OfficerOf(world, id) != null)
                return new List<List<Step>> {
                    new List<Step> {
                        new Step {
                            go = "treat",
                            act = "check",
                            s = 1.2,
                            starts = "kit",
                            say = world.rng.Pick(OFFICER),
                        },
                        new Step { act = "press", s = 1.8 },
                        new Step { act = "wrap", s = 2, ends = "onFeet" },
                    },
                    new List<Step> { new Step { go = "legs", act = "legs", s = 0.5, until = "treated" } },
                };
            if (outcome == "transport")
            {
                var wound = Bleeding(world, id);
                return new List<List<Step>> {
                    new List<Step> {
                        new Step { go = "treat", act = "check", s = 1.4, starts = "kit", say = says },
                        Js.Spread(wound
                            ? new List<Step> {
                                new Step { act = "press", s = 1.8 },
                                new Step { act = "wrap", s = 2.1, ends = "bandage" },
                            }
                            : new List<Step> { new Step { act = "comfort", s = 1.4 } }),
                        new Step { go = "head", act = "mask", s = 1.4, ends = "mask" },
                    },
                    new List<Step> {
                        new Step { go = "push", act = "lower", s = 1, ends = "gurney" },
                        new Step { go = "legs", act = "legs", s = 1, until = "treated" },
                    },
                };
            }
            if (outcome == "dead")
            {
                if (BeyondHelp(world, e, id))
                    return new List<List<Step>> {
                        new List<Step> {
                            new Step { go = "treat", act = "check", s = 2, starts = "kit", say = says, ends = "called" },
                        },
                        new List<Step> {
                            new Step { go = "head", act = "comfort", s = 0.4, until = "called" },
                            new Step { act = "sheet", s = 1.7, ends = "cover" },
                        },
                    };
                return new List<List<Step>> {
                    new List<Step> {
                        new Step {
                            go = "chest",
                            act = "check",
                            s = 1.4,
                            starts = "kit",
                            say = "Not breathing. Starting compressions.",
                        },
                        new Step { act = "cpr", s = 3.4, until = "charged" },
                        new Step { act = "pads", s = EmsShock.SHOCK.beat, starts = "three" },
                        new Step { act = "pads", s = EmsShock.SHOCK.beat, starts = "two" },
                        new Step { act = "clear", s = 0.95, starts = "clear" },
                        new Step { act = "clear", s = 1.1, starts = "shock" },
                        new Step { act = "cpr", s = 3.2 },
                        new Step { act = "check", s = 1.8, say = says, ends = "called" },
                    },
                    new List<Step> {
                        new Step { go = "head", act = "pads", s = 1.8, starts = "pads", ends = "charged" },
                        Js.Spread(EmsShock.Dozes(world, e)
                            ? new List<Step> { new Step { act = "mask", s = 0.1, until = "shock" } }
                            : new List<Step> {
                                new Step { act = "mask", s = 0.1, until = "two" },
                                new Step { act = "clear", s = 0.4, until = "shock" },
                            }),
                        new Step { act = "mask", s = 0.5, until = "called" },
                        new Step { act = "sheet", s = 1.7, ends = "cover" },
                    },
                };
            }
            // No stretcher needed: the clipboard is.
            var partner = new List<Step> { new Step { go = "by", act = "notes", s = 0.5, until = "treated" } };
            if (outcome == "narcan")
                return new List<List<Step>> {
                    new List<Step> {
                        new Step { go = "treat", act = "pulse", s = 1, say = says },
                        new Step { act = "narcan", s = 1.3, starts = "narcan" },
                        new Step { act = "bag", s = 2.6 },
                        new Step { act = "light", s = 1.2 },
                    },
                    partner,
                };
            var down = EmsPatient.Lying(world, id);
            if (outcome == "release")
                return new List<List<Step>> {
                    new List<Step> {
                        new Step { go = "treat", act = down ? "check" : "light", s = 1.7, say = says },
                        new Step { act = down ? "wrap" : "dab", s = 2.2, ends = "steady" },
                        new Step { act = down ? "comfort" : "pulse", s = 1.4 },
                    },
                    partner,
                };
            return new List<List<Step>> {
                new List<Step> {
                    new Step { go = "treat", act = down ? "check" : "light", s = 1.8, say = says },
                    new Step { act = down ? "check" : "pulse", s = 1.6 },
                    new Step { act = "shrug", s = 1.4 },
                },
                partner,
            };
        }

        /// <summary>A wait that never ends isn't one: the other one is stuck behind something.</summary>
        internal const double PATIENCE = 22;

        /// <summary>One tick of a medic's list. True once there is nothing left on it.</summary>
        public static bool Work(World world, EmsCall e, Medic m)
        {
            var step = m.todo.At(0);
            if (step == null) return true;
            if (m.busy != true)
            {
                // Hands free for this: the stretcher stays where it is.
                if (e.grip && m == e.medics.At(1) && step.go != "push") e.grip = false;
                if (Js.Truthy(step.go) && e.plan != null)
                {
                    var part1 = SpotAt(world, e.plannedAt ?? EmsPatient.PatientPos(world, e.patient), e.plan, step.go);
                    var to = part1.to;
                    var face = part1.face;
                    if (!EmsCrew.GoTo(world, m, to, face)) return false;
                    // Turned to it, too: nobody kneels down sideways.
                    if (Math.Abs(V8.Sin((m.yaw - face) / 2)) > 0.12) return false;
                }
                m.busy = true;
                m.act = step.act;
                m.since = world.t;
                if (Js.Truthy(step.say)) MedicSay(world, step.say);
                if (step.act == "notes") TownJokes.JudgeParking(world);
                Happen(world, e, m, step.starts);
            }
            EmsCrew.Doing(world, m, step.act);
            var been = world.t - m.since;
            if (step.act == "lower" && e.grip)
            {
                var k = EmsPose.Ease(been / step.s);
                e.gurney.deck = DECK_HIGH + (DECK_LOW - DECK_HIGH) * k;
            }
            if (been < step.s) return false;
            if (Js.Truthy(step.until) && !e.done.Contains(step.until) && been < PATIENCE) return false;
            Happen(world, e, m, step.ends);
            m.todo.Shift();
            m.busy = false;
            return m.todo.Count == 0;
        }

        /// <summary>Off with the gurney again: to its handles, and hold of them.</summary>
        public static bool TakeGurney(World world, EmsCall e, Medic b)
        {
            if (e.grip) return true;
            var g = e.gurney;
            if (!EmsCrew.GoTo(world, b, EmsCrew.Ahead(g.pos, g.yaw, -EmsCrew.CotReach(g.tilt ?? 0)), g.yaw, 8))
                return false;
            if (Math.Abs(V8.Sin((b.yaw - g.yaw) / 2)) > 0.1) return false;
            // If something kept them from the handles, the gurney comes to them.
            if (SharedMath.Dist2d(b.pos, EmsCrew.Ahead(g.pos, g.yaw, -EmsCrew.CotReach(g.tilt ?? 0))) > 0.3)
                b.yaw = g.yaw;
            e.grip = true;
            return true;
        }
    }
}
