// From packages/sim/src/emsShock.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Shock
    {
        /// <summary>This near any part of him is touching (m): standing on him, over him or right up against him.</summary>
        public double touch;
        /// <summary>Seconds between the numbers.</summary>
        public double beat;
        /// <summary>How long he shakes himself.</summary>
        public double patient;
        /// <summary>One in so many partners is not listening.</summary>
        public double dozy;
    }

    public sealed partial class Count
    {
        public List<string> three;
        public List<string> two;
        public List<string> twoYou;
        public List<string> one;
    }

    public static class EmsShock
    {
        /// <summary>
        /// The medic's countdown (Eric, Dec 25: "three, two, one, and everybody gets their hands off"). Only for a
        /// heart that has stopped, which is at most once a call. Whoever is still up against the patient when it goes
        /// off gets the same as he does: they lock up and shake like under the taser (`ragdoll/tase.ts`) and go over.
        /// Mostly that is an officer who was told, now and then it is the medic's own partner.
        /// </summary>
        public static readonly Shock SHOCK = new Shock { touch = 0.45, beat = 1.05, patient = 0.9, dozy = 0.22 };

        /// <summary>What the medic says at each number; with somebody too close, it is said to them.</summary>
        internal static readonly Count COUNT = new Count {
            three = new List<string> { "Okay. Three.", "Charged. Three.", "Here we go. Three." },
            two = new List<string> { "Two." },
            twoYou = new List<string> {
                "Two. Hands off! Hands off!",
                "Two. Officer, hands!",
                "Two. Back up, back up.",
            },
            one = new List<string> { "One. Clear!" },
        };

        internal static readonly List<string> TOLD = new List<string> {
            "I said clear!",
            "I counted! I counted down!",
            "Three, two, one! What do you people want?",
        };

        internal static readonly List<string> TOLD_PARTNER = new List<string> {
            "Aw, come on, man!",
            "Again? Again?",
            "I was counting, dude!",
        };

        /// <summary>The patient's body, whoever it is.</summary>
        internal static Ragdoll BodyOf(World world, string id) =>
            EmsPatient.SuspectOf(world, id)?.ragdoll ?? world.bodies?[id]?.rd;

        internal static readonly List<double> PARTS = new List<double> {
            RagdollBody.P.head,
            RagdollBody.P.neck,
            RagdollBody.P.pelvis,
            RagdollBody.P.handL,
            RagdollBody.P.handR,
            RagdollBody.P.kneeL,
            RagdollBody.P.kneeR,
            RagdollBody.P.footL,
            RagdollBody.P.footR,
        };

        /// <summary>Everybody on their feet who is up against the patient. The crew at work are kneeling beside him, not on him.</summary>
        public static List<OnFoot> Touching(World world, string id)
        {
            var rd = BodyOf(world, id);
            if (rd == null) return new List<OnFoot>();
            return CarHit.OnFoot(world).FindAll(
                p => p.kind != "medic"
                && p.id != id
                && PARTS.Exists(
                    k => V8.Hypot(rd.pos[(int)(k * 3)] - p.pos.x, rd.pos[(int)(k * 3 + 2)] - p.pos.z) < SHOCK.touch
                )
            );
        }

        internal static Rng Pick(World world, double n) =>
            RngRules.CreateRng(Js.Ushr(Js.Xor32(world.seed, Js.Imul(n, 2654435761d)), 0));

        /// <summary>Whether the second medic has missed it, this time.</summary>
        public static bool Dozes(World world, EmsCall e) => e.medics.Count > 1 && Pick(world, 77).Next() < SHOCK.dozy;

        /// <summary>Three, two, one: `n` is the number. It is said over anybody: he has to be heard.</summary>
        public static void CountDown(World world, string id, double n)
        {
            var rng = Pick(world, 80 + n);
            var near = n == 2 && Touching(world, id).Exists(p => p.kind == "officer");
            var text = rng.Pick(n == 3 ? COUNT.three : n == 1 ? COUNT.one : near ? COUNT.twoYou : COUNT.two);
            DialogueFloor.Say(
                world,
                new Line { type = "speak", who = "medic", text = text },
                new SayOpts { how = "cut" }
            );
        }

        /// <summary>It goes off.</summary>
        public static void ShockPatient(World world, EmsCall e, string id)
        {
            if (e.done.Contains("shock")) return;
            var rd = BodyOf(world, id);
            if (rd == null) return;
            var at = new Vec3 {
                x = rd.pos[(int)(RagdollBody.P.neck * 3)],
                y = rd.pos[(int)(RagdollBody.P.neck * 3 + 1)],
                z = rd.pos[(int)(RagdollBody.P.neck * 3 + 2)],
            };
            var got = Touching(world, id);
            var mate = Dozes(world, e) ? CarHit.OnFoot(world).Find(p => p.id == "medic:1") : null;
            if (mate != null && V8.Hypot(mate.pos.x - at.x, mate.pos.z - at.z) < 1.8) got.Add(mate);
            // Him first: a short one, and no leaping off the ground.
            RagdollTase.Shock(
                world,
                rd,
                new Shocked { id = id, yaw = 0, pose = SkeletonRules.POSES["down"], vx = 0, vz = 0, lying = true }
            );
            if (rd.tased != null) rd.tased.zap = world.t - TasedRules.TASED.cycle + SHOCK.patient;
            world.events.Add(new SimEvent { t = world.t, type = "emsShock", at = at, got = got.ConvertAll(p => p.id) });
            foreach (var p in got.Each()) Zap(world, p);
            if (got.Count != 0)
                DialogueFloor.Say(
                    world,
                    new Line {
                        type = "speak",
                        who = "medic",
                        text = Pick(world, 90).Pick(mate != null && got.Count == 1 ? TOLD_PARTNER : TOLD),
                    },
                    new SayOpts { how = "wait" }
                );
        }

        /// <summary>The same for everybody: rigid, shaking, over, and up again when it has worn off.</summary>
        internal static void Zap(World world, OnFoot p)
        {
            if (world.reels != null) world.reels.Remove(p.id);
            if (p.kind == "suspect")
            {
                Suspects.AsSuspect(world, p.i, () => Combat.Tase(world));
                return;
            }
            if (p.kind == "officer")
            {
                var o = world.officers[(int)p.i];
                Bodies.DropPerson(world, Others.OfficerWho(p.i), "tase");
                o.alive = false;
                o.down = new OfficerDown2 {
                    at = world.t,
                    until = world.t + TasedRules.TASED.cycle,
                    prog = 0,
                    heldAt = -1,
                    tased = true,
                };
                world.events.Add(
                    new SimEvent { t = world.t, type = "officerFell", oi = Js.Truthy(p.i) ? p.i : (double?)null }
                );
                return;
            }
            Bodies.DropPerson(world, p.id, "tase", new Drop { up = true });
            HandsOn.Floored(world, p, TasedRules.TASED.cycle);
        }
    }
}
