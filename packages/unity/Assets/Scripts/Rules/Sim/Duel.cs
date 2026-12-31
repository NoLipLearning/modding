// From packages/sim/src/duel.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Duel
    {
        /// <summary>Somebody who doesn't pick in this long has his fist out, which is a rock (s).</summary>
        public double wait;
        /// <summary>The hands are looked at this long before anything else happens (s).</summary>
        public double show;
        /// <summary>After this many draws in a row one of them simply lost.</summary>
        public double draws;
    }

    public sealed partial class DuelRulesDuel
    {
        /// <summary>The officers still in it, and what they have picked.</summary>
        public List<double> still;
        public Table<double?> picks;
        public double since;
        public double draws;
        /// <summary>How many times they have shown their hands, so that nobody says the same thing twice.</summary>
        public double round;
    }

    public static class DuelRules
    {
        /// <summary>
        /// Rock, paper, scissors between the officers on a call (`duel` on a scene's fork, docs/scenes.md): somebody has to
        /// do it, and it is settled the way it would be. Everybody picks unseen. With three or four the losing hands play on
        /// until one of them is left. Friends decide it between them, so nothing here is luck until they keep drawing.
        /// </summary>
        public static readonly Duel DUEL = new Duel { wait = 12, show = 2.6, draws = 4 };

        internal static List<double> Here(World w) =>
            CrewRules.OnDuty(w).ConvertAll(o => (double)w.officers.IndexOf(o));

        /// <summary>There is somebody to play against.</summary>
        public static bool CanDuel(World w) => CrewRules.CrewSize(w) > 1 && Here(w).Count > 1;

        public static DuelRulesDuel OpenDuel(World w)
        {
            var s = w.scene;
            s.duel ??= new DuelRulesDuel {
                still = Here(w),
                picks = new Table<double?>(),
                since = w.t,
                draws = 0,
                round = 0,
            };
            if (s.duel.since < 0) s.duel.since = w.t;
            return s.duel;
        }

        /// <summary>This officer has a hand to pick.</summary>
        public static bool MayPick(World w, double oi)
        {
            var d = w.scene?.duel;
            return d == null || d.still.Contains(oi) && d.picks[oi] == null;
        }

        /// <summary>The hands that lost: rock (0) to paper (1), paper to scissors (2), scissors to rock. None when it is a draw.</summary>
        public static double? Losing(List<double> hands)
        {
            var kinds = new List<double>(new JsSet<double>(hands));
            if (kinds.Count != 2) return null;
            var a = kinds[0];
            var b = kinds[1];
            return (a + 1) % 3 == b ? a : b;
        }

        /// <summary>Once everybody has picked: shows the hands. `lost` when one is left, `tie` when they go again.</summary>
        public static string SettleDuel(World world)
        {
            var d = OpenDuel(world);
            var on = Here(world);
            // Somebody left in the middle of it: the others carry on.
            d.still = d.still.FindAll(i => on.Contains(i));
            if (d.still.Count == 0) d.still = on;
            var late = world.t - d.since > DUEL.wait;
            if (d.still.Count > 1 && !late && d.still.Exists(i => d.picks[i] == null)) return null;
            var hands = world.officers.Map((_o, i) => d.still.Contains(i) ? d.picks[i] ?? 0 : -1);
            var worst = Losing(d.still.ConvertAll(i => hands[(int)i]));
            if (worst == null) d.draws++;
            else
            {
                d.still = d.still.FindAll(i => hands.At(i) == worst);
                d.draws = 0;
            }
            // Nobody is playing: one of them simply lost.
            if (d.picks.Keys().Count == 0) d.draws = DUEL.draws;
            if (d.draws >= DUEL.draws)
                d.still = new List<double> {
                    d.still[(int)(Modifiers.HashSeed(
                        $"duel:{Js.Str(world.seed)}:{Js.Str(world.tick)}"
                    ) % d.still.Count)],
                };
            d.picks = new Table<double?>();
            d.round++;
            d.since = -1;
            var loser = d.still.Count == 1 ? d.still[0] : (double?)null;
            var still = new List<double>(d.still);
            world.events.Add(
                new SimEvent {
                    t = world.t,
                    type = "duel",
                    shown = hands,
                    still = still,
                    loser = loser == null ? (double?)null : loser,
                }
            );
            if (loser == null) return "tie";
            world.scene.duel = null;
            world.scene.loser = loser;
            return "lost";
        }

        /// <summary>The officer who has to do it, while he is there to do it.</summary>
        public static double? LostDuel(World w)
        {
            var oi = w.scene?.loser;
            return oi != null && Here(w).Contains(oi.Value) ? oi : (double?)null;
        }
    }
}
