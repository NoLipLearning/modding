// From packages/sim/src/pursuitTries.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class TriesEntry
    {
        public string radio;
        public string from;
        public string review;
    }

    public static class PursuitTries
    {
        public static readonly Table<TriesEntry> TRIES = new Table<TriesEntry> {
            ["roadblock"] = new TriesEntry {
                from = "UNIT 14",
                radio = "Unit 12, your car was in the road. He has moved it for you.",
                review = "Parked a patrol car in front of a pursuit. The pursuit parked it somewhere else.",
            },
            ["inRoad"] = new TriesEntry {
                from = "UNIT 14",
                radio = "Unit 12, get out of the road! The strip stops the van. You do not.",
                review = "Stood in the road in front of a fleeing vehicle. Policy calls this \"being the strip\".",
            },
            ["ownStrip"] = new TriesEntry { review = "Drove over own spike strip. Fleet services has opened a file." },
            ["leftStrip"] = new TriesEntry {
                radio = "Unit 12, transit has a number 9 bus on its rims on your spike strip. They would like their tyres back. You may have the strip.",
                review = "Left a spike strip in the road. A bus found it.",
            },
        };

        /// <summary>Seconds after the chase is over (or after it was thrown, with no chase) before a strip counts as left behind.</summary>
        public const double LEFT_AFTER = 60;

        public const double LEFT_AFTER_IDLE = 120;

        /// <summary>Nobody is "leaving" a strip they are standing next to (m).</summary>
        internal const double LEFT_FAR = 25;

        /// <summary>A chase car this fast knocks whoever is in front of it aside (m/s).</summary>
        internal const double KNOCK_SPEED = 3;

        /// <summary>Notes a thing the player tried, once. True the first time.</summary>
        public static bool NoteTry(World world, string key)
        {
            var list = world.tries ??= new List<string>();
            if (list.Contains(key)) return false;
            list.Add(key);
            var t = TRIES[key];
            world.events.Add(new SimEvent { t = world.t, type = "tried", what = key });
            if (Js.Truthy(t.radio))
                world.events.Add(
                    new SimEvent {
                        t = world.t,
                        type = "radio",
                        text = t.radio,
                        from = Js.Truthy(t.from) ? (object)t.from : null,
                    }
                );
            return true;
        }

        /// <summary>The footage notes for everything tried so far, in the order it happened.</summary>
        public static List<string> TryNotes(World world) =>
            (world.tries ?? new List<string>()).ConvertAll(k => TRIES[k].review);

        internal static bool OwnCar(Vehicle c) => c.police && c.ai == null && c.ambulance != true && c.rail == null;

        /// <summary>Whether this is the unit's own patrol car (not traffic, not the chase, not the ambulance).</summary>
        public static readonly Func<Vehicle, bool> isOwnCar = OwnCar;

        /// <summary>
        /// An officer on foot who is still inside a moving chase car is put out at its side. (The hit itself is in
        /// `carHit.ts`: a fall, as for everybody. It used to depend on the tick which of the two they got.)
        /// </summary>
        internal static bool KnockAside(Vehicle car, Officer o)
        {
            var rx = V8.Cos(car.yaw);
            var rz = -V8.Sin(car.yaw);
            var dx = o.pos.x - car.pos.x;
            var dz = o.pos.z - car.pos.z;
            var side = dx * rx + dz * rz;
            var along = dx * -rz + dz * rx;
            var half = VehicleRules.CAR_HALF.x + 0.35;
            if (Math.Abs(side) >= half || along < -VehicleRules.CAR_HALF.z || along > VehicleRules.CAR_HALF.z)
                return false;
            var push = (half + 0.1 - Math.Abs(side)) * (side < 0 ? -1 : 1);
            o.pos.x += rx * push;
            o.pos.z += rz * push;
            return true;
        }

        public static void UpdateTries(World world)
        {
            var chase = world.cars.FindAll(c => c.rail != null && c.speed > KNOCK_SPEED);
            foreach (var car in chase.Each())
                foreach (var o in world.officers.Each())
                    if (o.alive && o.seated != true && KnockAside(car, o)) NoteTry(world, "inRoad");

            if (world.cars.Exists(c => OwnCar(c) && Js.Truthy(c.flats))) NoteTry(world, "ownStrip");

            var strips = world.strips ?? new List<Strip>();
            if (strips.Count == 0 || world.tries?.Contains("leftStrip") == true) return;
            var p = world.pursuit;
            if (p != null && p.phase != "over") return;
            foreach (var s in strips.Each())
            {
                var since = p?.overAt != null ? Math.Max(p.overAt.Value, s.t) + LEFT_AFTER : s.t + LEFT_AFTER_IDLE;
                if (world.t < since) continue;
                var mx = (s.a.x + s.b.x) / 2;
                var mz = (s.a.z + s.b.z) / 2;
                if (world.officers.Exists(o => o.alive && V8.Hypot(o.pos.x - mx, o.pos.z - mz) < LEFT_FAR)) continue;
                NoteTry(world, "leftStrip");
                return;
            }
        }
    }
}
