// From packages/sim/src/woozy.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Woozy2
    {
        /// <summary>This share of them sways, and this share of those goes down once more.</summary>
        public double some;
        public double again;
        /// <summary>Seconds till they are up far enough to sway, and how long they do.</summary>
        public double wait;
        public double secs;
        /// <summary>The crews shake it off quicker: there is a fire, or somebody hurt.</summary>
        public double onDuty;
    }

    public static class Woozy
    {
        /// <summary>
        /// Getting up again: some are steady, some sway for a moment with their arms out, and a few sit straight back
        /// down (Eric, Dec 24: "some people, not all, wobble when getting up"). No dice: who it is follows from who
        /// they are and when, so both players see the same.
        /// </summary>
        public static readonly Woozy2 WOOZY = new Woozy2 {
            some = 0.42,
            again = 0.25,
            wait = 1.25,
            secs = 1.9,
            onDuty = 1,
        };

        /// <summary>Between 0 and 1, and the same on every machine: no dice.</summary>
        public static double Luck(string id, double t, double salt)
        {
            var h = Js.Xor32(Js.Imul(Js.Round(t * 30) + 1, 2654435761d), salt);
            foreach (var ch in Js.Chars(id)) h = Js.Imul(Js.Xor32(h, ch.CodeAt(0)), 16777619);
            return Js.Ushr(Js.Xor32(h, Js.Ushr(h, 15)), 0) / 4294967296d;
        }

        /// <summary>
        /// Room to sway that way, and to sit down in. With a post in front of them they trod on the spot against it, as
        /// if they ran at it, and fell over it again (C# only, Jan 2).
        /// </summary>
        static bool Open(World world, Vec3 pos, double way)
        {
            foreach (var far in new[] { 0.35, 0.7 })
            {
                var at = new Vec3(pos) { x = pos.x + V8.Sin(way) * far, z = pos.z + V8.Cos(way) * far };
                var (x, z) = (at.x, at.z);
                Player.Collide(at, CarHit.CAR_HIT.person, StopCar.GeometryNow(world).solids, world.level.bounds);
                VehicleRules.CollideCars(world, at, CarHit.CAR_HIT.person);
                if (V8.Hypot(at.x - x, at.z - z) > 0.01) return false;
            }
            return true;
        }

        /// <summary>They have just got their feet under them. `mayFall`: there is time for another go. True when they sway.</summary>
        public static bool Woozy_(World world, string id, bool mayFall)
        {
            if (world.horde != null || (world.reels?[id]?.until ?? -1) > world.t || Luck(id, world.t, 11) >= WOOZY.some)
                return false;
            var way = Luck(id, world.t, 12) * Math.PI * 2;
            if (Mayhem.Apart && (Bodies.PersonAt(world, id)?.who?.pos ?? CarHit.OnFoot(world).Find(q => q.id == id)?.pos) is { } pos)
            {
                var (turn, open) = (0, false);
                for (; turn < 8 && !open; turn++) open = Open(world, pos, way + turn * Math.PI / 4);
                if (!open) return false;
                way += (turn - 1) * Math.PI / 4;
            }
            var at = world.t + WOOZY.wait;
            var secs = Js.Re(@"^(fire|medic):", "").IsMatch(id) ? WOOZY.onDuty : WOOZY.secs;
            (world.reels ??= new Table<Reel>())[id] = new Reel {
                at = at,
                until = at + secs,
                secs = secs,
                vx = V8.Sin(way) * 0.55,
                vz = V8.Cos(way) * 0.55,
                sway = true,
                again = mayFall && Luck(id, world.t, 13) < WOOZY.again ? true : (bool?)null,
            };
            return true;
        }

        /// <summary>On their feet and swaying: whatever has them kneel or cower can wait.</summary>
        public static bool Swaying(World world, string id)
        {
            var r = world.reels?[id];
            return r?.sway == true && r.until > world.t;
        }
    }
}
