// From packages/sim/src/officerWounds.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class OfficerWound
    {
        /// <summary>Hits taken in each place this call.</summary>
        public double arm;
        public double leg;
        public double torso;
        /// <summary>Health lost per second while it bleeds (0 once bandaged).</summary>
        public double bleed;
        /// <summary>Seconds the bandage key has been held so far (0 when not bandaging).</summary>
        public double bandage;
    }

    public static class OfficerWounds
    {
        /// <summary>Health per second each hit bleeds, by where it landed.</summary>
        public static readonly Table<double?> BLEED = new Table<double?> {
            ["arm"] = 0.25,
            ["leg"] = 0.35,
            ["torso"] = 0.6,
        };

        /// <summary>No faster than this, however many holes.</summary>
        public const double BLEED_MAX = 1.2;

        /// <summary>Seconds of holding the bandage key to stop the bleeding.</summary>
        public const double BANDAGE_S = 5;

        /// <summary>Walking speed with a leg hit (no sprinting either), and while bandaging.</summary>
        public const double LIMP = 0.62;

        public const double BANDAGING_SPEED = 0.35;

        /// <summary>How much wider the aim wanders with an arm hit.</summary>
        public const double SHAKY_AIM = 1.8;

        /// <summary>Where a hit lands: gunfire anywhere (the vest makes torso hits no likelier), a knife mostly the arms you raise.</summary>
        public static string HitZone(World world, double oi, string by)
        {
            var h = Js.Xor32(
                Js.Xor32(Js.Imul(world.tick + 1, 2654435761d), Js.Imul(oi + 7, 2246822507d)),
                world.events.Count
            );
            h = Js.Ushr(Js.Imul(Js.Xor32(h, Js.Ushr(h, 15)), 0x2c1b3c6d), 0);
            var u = h % 1000 / 1000;
            if (by == "knife") return u < 0.6 ? "arm" : "torso";
            return u < 0.34 ? "arm" : u < 0.66 ? "leg" : "torso";
        }

        /// <summary>Marks a hit on the officer and starts (or worsens) the bleed.</summary>
        public static void WoundOfficer(Officer o, string zone)
        {
            var w = o.wound ??= new OfficerWound { arm = 0, leg = 0, torso = 0, bleed = 0, bandage = 0 };
            w[zone] += 1;
            w.bleed = Math.Min(BLEED_MAX, w.bleed + BLEED[zone].Value);
            w.bandage = 0;
        }

        public static bool Limping(Officer o) => (o.wound?.leg ?? 0) > 0;

        public static bool Shaky(Officer o) => (o.wound?.arm ?? 0) > 0;

        public static bool Bleeding(Officer o) => (o.wound?.bleed ?? 0) > 0;

        public static bool Bandaging(Officer o) => (o.wound?.bandage ?? 0) > 0;

        /// <summary>Walking speed factor from wounds (1 when unhurt).</summary>
        public static double WoundSpeed(Officer o)
        {
            return Bandaging(o) ? BANDAGING_SPEED : Limping(o) ? LIMP : 1;
        }

        /// <summary>Can bandage now: up, on foot, bleeding, nothing two-handed going on.</summary>
        public static bool CanBandage(Officer o)
        {
            return o.alive && o.down == null && o.seated != true && o.away != true && Bleeding(o) && o.cuffProg <= 0;
        }

        /// <summary>Each tick for the officer in `world.officer`: the bleed, and the bandage key.</summary>
        public static void UpdateWounds(World world, PlayerInput input)
        {
            var o = world.officer;
            var w = o.wound;
            if (w == null) return;
            if (!o.alive || o.down != null || o.away == true)
            {
                // Knocked down halfway through: the bandage has to be started again.
                w.bandage = 0;
                return;
            }
            if (input.bandage == true && CanBandage(o))
            {
                w.bandage += Types.DT;
                if (w.bandage >= BANDAGE_S - 1e-9)
                {
                    w.bleed = 0;
                    w.bandage = 0;
                    double oi = world.officers.IndexOf(o);
                    world.events.Add(new SimEvent { t = world.t, type = "bandaged", oi = oi > 0 ? oi : (double?)null });
                }
            }
            else w.bandage = 0;
            if (w.bleed > 0)
            {
                o.hp -= w.bleed * Types.DT;
                if (o.hp <= 0) OfficerDown.OfficerFalls(world, o);
            }
        }
    }
}
