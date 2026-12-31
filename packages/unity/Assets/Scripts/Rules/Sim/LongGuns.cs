// From packages/sim/src/longGuns.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class LongGuns
    {
        /// <summary>
        /// Long guns from the trunk (plan 08, part L, step L2: carry rules). A patrol car's trunk holds one
        /// of each long gun. An officer at the trunk takes one (one each) and puts it back the same way.
        /// While it is in their hands (weapon 4) they cannot cuff, search, give aid, take someone down or
        /// pick up a dropped gun; switching to anything else slings it on their back and frees the hands.
        /// It goes back in the trunk at the end of every call. Firing comes with each gun's own step.
        ///
        /// No dice in here, so taking a gun never shifts what else happens on a seed.
        /// </summary>
        public static readonly List<string> LONG_GUNS = new List<string> { "beanbag", "shotgun", "rifle" };

        /// <summary>What the department calls each one, for hints and the review.</summary>
        public static readonly Table<string> LONG_GUN_NAME = new Table<string> {
            ["beanbag"] = "beanbag shotgun",
            ["shotgun"] = "shotgun",
            ["rifle"] = "rifle",
        };

        /// <summary>
        /// What the long-gun key asks for at the trunk: with nothing carried, the first gun the officer may
        /// take; carrying one, the next in order (a swap), and after the last, putting it back. Null when
        /// there is nothing to do. Which guns an officer may take is the career locker's call (by rank).
        /// </summary>
        public static string NextTrunkGun(string held, List<string> inCar, Func<string, bool> mayTake)
        {
            var order = LONG_GUNS.FindAll(id => mayTake(id) && inCar.Contains(id));
            if (!Js.Truthy(held)) return order.At(0);
            return order.Find(id => LONG_GUNS.IndexOf(id) > LONG_GUNS.IndexOf(held)) ?? "return";
        }

        /// <summary>A full gun as it sits in the trunk: loaded, with its spare ammunition.</summary>
        public static LongGun FreshGun(string id, Equipment eq)
        {
            if (id == "rifle")
            {
                var r = eq.rifle;
                var mag = r?.magSize ?? 20;
                return new LongGun { id = id, mag = mag, spare = mag * Math.Max(0, (r?.mags ?? 2) - 1) };
            }
            var s = id == "beanbag" ? (IBb)eq.beanbag : eq.shotgun;
            return new LongGun { id = id, mag = s?.shells ?? 5, spare = s?.spareShells ?? 5 };
        }

        /// <summary>The long guns still in a car (a patrol car starts with one of each; missing means untouched).</summary>
        public static List<LongGun> GunsIn(Vehicle car, Equipment eq)
        {
            if (car.guns != null) return car.guns;
            return car.police
            && car.ambulance != true
                ? LONG_GUNS.ConvertAll(id => FreshGun(id, eq))
                : new List<LongGun>();
        }

        /// <summary>True while a long gun is in the officer's hands (not slung): both hands are taken.</summary>
        public static bool HandsFull(Officer o) => o.weapon == 4 && o.longGun != null;

        /// <summary>The plain reason a two-handed job is refused while a long gun is in hand.</summary>
        public static string SlingFirst(Officer o) =>
            $"Sling the {LONG_GUN_NAME[o.longGun?.id ?? "shotgun"]} first (1, 2 or 3)";

        internal static Tag OiOf(World w)
        {
            double i = w.officers.IndexOf(w.officer);
            return i > 0 ? new Tag { oi = i } : new Tag();
        }

        /// <summary>
        /// The long-gun key at the trunk: take `want` (putting back the one you carry first, if any), or
        /// put yours back when `want` is 'return'. False when nothing changed.
        /// </summary>
        public static bool TrunkGun(World world, string want)
        {
            var o = world.officer;
            if (o.strip == true) return false;
            var car = Spikes.TrunkCar(world);
            if (car == null) return false;
            var inside = GunsIn(car, world.equipment);
            if (want != "return" && !inside.Exists(g => g.id == want)) return false;
            if (want == "return" && o.longGun == null) return false;
            var guns = new List<LongGun>(inside);
            if (o.longGun != null)
            {
                guns.Add(o.longGun);
                world.events.Add(
                    Js.Make(new SimEvent { t = world.t, type = "longGun", gun = o.longGun.id, how = "returned" }, o1 =>
                    {
                        o1.Assign(OiOf(world));
                    })
                );
                o.longGun = null;
                if (o.weapon == 4) o.weapon = 0;
            }
            if (want != "return")
            {
                double i = guns.FindIndex(g => g.id == want);
                o.longGun = guns.Splice(i, 1)[0];
                o.weapon = 4;
                world.events.Add(
                    Js.Make(new SimEvent { t = world.t, type = "longGun", gun = want, how = "taken" }, o2 =>
                    {
                        o2.Assign(OiOf(world));
                    })
                );
                LongGunPeople.LongGunRadio(world);
            }
            // Kept in a fixed order so both co-op players see the same trunk.
            car.guns = LONG_GUNS.FlatMap(id => guns.FindAll(g => g.id == id));
            car.trunkAt = world.t;
            return true;
        }

        /// <summary>Remembers that a two-handed job was refused, so the HUD can say why for a few seconds.</summary>
        public static void RefuseTwoHands(World world)
        {
            var o = world.officer;
            o.refused = new OfficerRefused { t = world.t, why = SlingFirst(o) };
        }
    }
}
