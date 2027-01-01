// From packages/sim/src/bleed.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>Somebody who is not a suspect, losing blood: how fast, where the last drop fell, and how many so far.</summary>
    public sealed partial class Bleeding
    {
        public double rate;
        public double n;
        public XZ at;
    }

    public sealed partial class DripTag
    {
        public double? si;
    }

    public static class Bleed
    {
        /// <summary>
        /// The wound record: how much damage each hit area has taken and how fast the person is bleeding.
        /// A wounded person on the move leaves a trail of drops, which the rules place (not the picture), so
        /// both co-op players and the replay see the same trail and a runner can be tracked by it.
        /// No dice are rolled here.
        /// </summary>
        /// <summary>How much one wound adds to the bleed rate, by where it is.</summary>
        public static readonly Table<double?> BLEED_PER_WOUND = new Table<double?> {
            ["head"] = 1.2,
            ["torso"] = 1,
            ["leg"] = 0.6,
            ["arm"] = 0.4,
        };

        public const double BLEED_MAX = 4;

        /// <summary>First aid leaves this much of the bleeding.</summary>
        public const double AID_BLEED = 0.2;

        /// <summary>
        /// The aid clock: how long a wounded person lasts on the ground with nobody helping, at a bleed rate
        /// of 1, and the shortest it can ever be. Forgiving on purpose: there is time to cuff and then help.
        /// </summary>
        public const double BLEED_OUT_S = 110;

        public const double BLEED_OUT_MIN = 40;

        /// <summary>Seconds on the ground before this bleed rate kills, with no aid.</summary>
        public static double BleedOutSeconds(double bleed) =>
            Math.Max(BLEED_OUT_MIN, BLEED_OUT_S / Math.Max(0.5, bleed));

        /// <summary>Seconds left on a downed person's aid clock (0 when it is not running).</summary>
        public static double AidSecondsLeft(Driver d) =>
            d.bleed > 0
            && d.state == "down"
            && d.hp > 0
            && !d.aided
                ? (1 - d.bleedClock) * BleedOutSeconds(d.bleed)
                : 0;

        /// <summary>Metres between drops at a bleed rate of 1, and the closest they ever fall.</summary>
        public const double DRIP_EVERY = 1.1;

        public const double DRIP_MIN = 0.35;

        /// <summary>A trail stops being added to after this many drops (the picture keeps a limited number anyway).</summary>
        public const double DRIP_LIMIT = 400;

        /// <summary>Everybody else leaves a shorter one.</summary>
        internal const double OTHER_DRIPS = 120;

        /// <summary>Metres between drops at this bleed rate.</summary>
        public static double DripSpacing(double bleed) => Math.Max(DRIP_MIN, DRIP_EVERY / Math.Max(0.4, bleed));

        /// <summary>Records a wound on `d`. `part` is the hit area (see `HIT_PARTS`); a hit with none still bleeds.</summary>
        public static void NoteWound(Driver d, string zone, double? part, double damage)
        {
            if (part != null && part.Value >= 0 && part.Value < d.wounds.Count)
                d.wounds.Put(part.Value, d.wounds[(int)part.Value] + damage);
            d.bleed = Math.Min(BLEED_MAX, d.bleed + BLEED_PER_WOUND[zone].Value);
        }

        /// <summary>
        /// Does somebody who is not a suspect get to their feet again after this? From everything but a round, always.
        /// From a first pistol round in an arm or a leg too: they lie there a moment, then limp off, bleeding.
        /// </summary>
        public static bool GetsUp(World world, string id, string zone, string weapon, bool dead, Blow blow = null)
        {
            if (dead) return false;
            if (weapon != "pistol") return true;
            if (Protest.StaysDown(world) || world.bleeds?[id] != null) return false;
            return (zone == "leg" || zone == "arm") && (blow?.weapon ?? "pistol") == "pistol";
        }

        /// <summary>Records a round in somebody who is not a suspect: they bleed, limp on a hit leg, and a hit arm hangs.</summary>
        public static void NoteRound(World world, string id, string zone, double? part = null)
        {
            var b = (world.bleeds ??= new Table<Bleeding>())[id] ??= new Bleeding { rate = 0, n = 0 };
            b.rate = Math.Min(BLEED_MAX, b.rate + BLEED_PER_WOUND[zone].Value);
            if (zone == "arm")
            {
                var arm = part != null && part.Value >= 5 ? "R" : "L";
                var was = world.arms?[id];
                (world.arms ??= new Table<string>())[id] = Js.Truthy(was) && was != arm ? "LR" : arm;
            }
            if (zone != "leg") return;
            var leg = part != null && part.Value >= 9 ? "R" : "L";
            var c = world.civilians.Find(x => x.id == id);
            if (c != null) c.sore = leg;
            else
                (world.limps ??= new Table<WorldLimps>())[id] = new WorldLimps { leg = leg, until = world.t + 1000000 };
        }

        /// <summary>A cheap fixed scatter so the drops do not fall in a ruled line.</summary>
        internal static double Scatter(double n, double salt) =>
            Js.Ushr(Js.Xor32(Js.Imul(n + 1, 2654435761d), Js.Imul(salt, 40503)), 8) % 1000 / 1000 - 0.5;

        public static void UpdateBleed(World world)
        {
            Suspects.AllSuspects(world).ForAll(
                (d, si) =>
                {
                    if (d.bleed <= 0 || d.escaped || d.drips >= DRIP_LIMIT) return;
                    if (d.dripAt == null)
                    {
                        d.dripAt = new XZ { x = d.pos.x, z = d.pos.z };
                        return;
                    }
                    var moved = V8.Hypot(d.pos.x - d.dripAt.x, d.pos.z - d.dripAt.z);
                    if (moved < DripSpacing(d.bleed)) return;
                    d.dripAt = new XZ { x = d.pos.x, z = d.pos.z };
                    d.drips += 1;
                    Drip(
                        world,
                        d.pos,
                        d.bleed,
                        d.drips,
                        Js.Truthy(si) ? (IDripTag)new DripTag { si = si } : new DripTag()
                    );
                }
            );
            BleedOthers(world);
        }

        internal static void Drip(World world, XZ pos, double bleed, double n, IDripTag tag)
        {
            world.events.Add(
                Js.Make(new SimEvent {
                    t = world.t,
                    type = "drip",
                    pos = new Vec3 { x = pos.x + Scatter(n, 1) * 0.3, y = 0, z = pos.z + Scatter(n, 2) * 0.3 },
                    size = 0.04 + 0.02 * Math.Min(3, bleed) + (Scatter(n, 3) + 0.5) * 0.03,
                    n = n,
                }, o1 =>
                {
                    o1.Assign(tag);
                })
            );
        }

        /// <summary>The same trail behind everybody else who is hurt and on their feet: officers and the dog included.</summary>
        internal static void BleedOthers(World world)
        {
            var officers = world.officers.Exists(o => (o.wound?.bleed ?? 0) > 0);
            var lame = world.k9?.lame ?? 0;
            if (world.bleeds == null && !officers && !Js.Truthy(lame)) return;
            void Step(string id, XZ pos, double rate)
            {
                var b = (world.bleeds ??= new Table<Bleeding>())[id] ??= new Bleeding { rate = rate, n = 0 };
                b.rate = rate;
                if (rate <= 0 || b.n >= OTHER_DRIPS) return;
                // The first one falls where they stand; after that, as far apart as they bleed slowly.
                var moved = b.at != null ? V8.Hypot(pos.x - b.at.x, pos.z - b.at.z) : DripSpacing(rate);
                if (moved < DripSpacing(rate)) return;
                b.at = new XZ { x = pos.x, z = pos.z };
                // Not a jump from one place to another.
                if (moved > 3) return;
                b.n += 1;
                Drip(world, pos, rate, b.n, new DripTag());
            }
            foreach (var p in CarHit.OnFoot(world))
            {
                if (p.kind == "officer")
                {
                    var bleed = world.officers[(int)p.i].wound?.bleed ?? 0;
                    if (bleed > 0) Step(p.id, p.pos, bleed);
                }
                else if (p.kind != "suspect" && world.bleeds?[p.id] != null) Step(p.id, p.pos, world.bleeds[p.id].rate);
            }
            var k = world.k9;
            if (k != null && Js.Truthy(lame) && k.down == null) Step(K9Hurt.K9_TAG, k.dog.pos, 0.6 * lame);
        }
    }
}
