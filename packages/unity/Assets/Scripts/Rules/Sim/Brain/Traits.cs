// From packages/sim/src/brain/traits.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>What a person has noticed lately (the last `MEMORY_KEEP` things).</summary>
    public sealed partial class BrainEvent
    {
        public string kind;
        public double t;
        public string who;
    }

    public sealed partial class Brain
    {
        /// <summary>0..1 each. 0.5 is "average"; the dice and the person's temper and personality move it.</summary>
        public Table<double?> traits;
        /// <summary>This person's own dice (a `createRng` state), so nothing here moves any shared stream.</summary>
        public double rng;
        public BrainMemory2 memory;
    }

    public sealed partial class BrainMemory2
    {
        public List<BrainEvent> events;
    }

    public static class BrainTraits
    {
        /// <summary>
        /// Plan 16, step N1: the shared NPC brain. Every person (suspect, civilian, ambient walker, backup
        /// officer, the K9) gets one when they are made. It is plain JSON on the person, so a co-op snapshot
        /// carries it. Nothing reads it for behavior yet; later steps build on it.
        ///
        /// The brain rolls its dice from its OWN stream, seeded from the world seed and the person's id. It
        /// never touches `world.rng`, so adding a brain can never reshuffle traffic, calls or stories.
        /// </summary>
        public static readonly List<string> TRAITS = new List<string> {
            "bold",
            "rude",
            "chatty",
            "nervous",
            "dumb",
            "weird",
        };

        /// <summary>Mixed into every brain stream so it never lines up with another system's `seed ^ salt`.</summary>
        internal const double SALT = 0x6b7a1e3d;

        /// <summary>How far the dice may move a hinted trait. Small, so a nervous person is always nervous.</summary>
        public const double SPREAD = 0.15;

        /// <summary>FNV-1a of a string, for turning a person's id into a number.</summary>
        public static double HashId(string id)
        {
            var h = 2166136261d;
            for (int i = 0; i < id.Length; i++)
            {
                h = Js.Xor32(h, id.CodeAt(i));
                h = Js.Ushr(Js.Imul(h, 0x01000193), 0);
            }
            return Js.Ushr(h, 0);
        }

        internal static double Round3(double v) => Js.Round(v * 1000) / 1000;

        /// <summary>
        /// Makes a person's brain. `hint` says where each trait should sit (from the personality and temper
        /// the person already has); a trait with no hint is a free roll over the whole range. All six dice
        /// are always drawn in the same order, so a hint on one trait never changes another.
        /// </summary>
        public static Brain MakeBrain(double seed, string personId, Table<double?> hint = null)
        {
            var rng = RngRules.CreateRng(Js.Ushr(Js.Xor32(Js.Xor32(seed, HashId(personId)), SALT), 0));
            var traits = new Table<double?>();
            foreach (var name in TRAITS.Each())
            {
                var r = rng.Next();
                var center = hint?[name];
                traits[name] = Round3(
                    center == null ? r : SharedMath.Clamp(center.Value + (r - 0.5) * 2 * SPREAD, 0, 1)
                );
            }
            return new Brain {
                traits = traits,
                rng = rng.State(),
                memory = new BrainMemory2 { events = new List<BrainEvent>() },
            };
        }

        /// <summary>How strongly the person has this trait (0..1).</summary>
        public static double Trait(Brain brain, string name) => brain.traits[name].Value;
    }
}
