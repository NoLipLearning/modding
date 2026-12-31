// From packages/sim/src/dialogue/takes.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class DialogueTakes
    {
        internal static readonly Table<string> TAKES = new Table<string> {
            ["stunned"] = "jump",
            ["mockShock"] = "jump",
            ["offended"] = "jump",
            ["alarmed"] = "jump",
            ["disbelief"] = "jump",
            ["disgusted"] = "jump",
            ["caught"] = "freeze",
            ["frozen"] = "freeze",
        };

        /// <summary>Seconds from one to the next, whoever does it.</summary>
        public const double TAKE_GAP = 12;

        /// <summary>How long everyone else keeps their hands still, so that it is seen.</summary>
        public const double TAKE_HOLD = 1.7;

        /// <summary>Nobody's shock is a joke here.</summary>
        public static readonly List<string> NO_JOKE = new List<string> {
            "person-in-crisis",
            "slumped-driver",
            "welfare-check",
        };

        internal static bool Drawn(World w) =>
            w.officer.weapon > 0
            || (w.officers ?? new List<Officer>()).Exists(o => o.weapon > 0)
            || new List<Driver> { w.driver, Js.Spread(w.extras) }.Exists(d => d.gunOut || d.knifeOut);

        /// <summary>`who` has just pulled this face at what somebody else said: gives it a take, if there is room for one.</summary>
        public static void BigTake(World world, string who, string name)
        {
            // The dry calls are played straight: there they go stiff, nobody jumps.
            var kind = Js.Truthy(TAKES[name])
            && Laughs.ToneOf((IToneOfInc)world.incident) == "dry"
                ? "freeze"
                : TAKES[name];
            var s = world.scene;
            if (!Js.Truthy(kind) || s == null || NO_JOKE.Contains(world.incident.id) || world.incident.real != null)
                return;
            if (s.took != null && world.t - s.took.t < TAKE_GAP) return;
            var face = StageRules.PersonOf(world, who)?.stage?.face;
            // Only with a face that begins now: the body and the face go together.
            if (face?.from != world.t || face.name != name) return;
            if (Drawn(world) || !DialogueGestures.CanAct(world, who)) return;
            face.take = kind;
            s.took = new SceneStateTook { t = world.t, who = who };
        }

        /// <summary>Somebody's take is being held: everyone but the one talking leaves their hands where they are.</summary>
        public static bool HoldStill(World world) =>
            world.scene?.took != null
            && world.t - world.scene.took.t < TAKE_HOLD;
    }
}
