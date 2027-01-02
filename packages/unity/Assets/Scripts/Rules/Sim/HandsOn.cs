// From packages/sim/src/handsOn.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Hands
    {
        /// <summary>How fast a shove and a punch send them off (m/s): about 1 m and 0.4 m before they stop.</summary>
        public double shove;
        public double punch;
        /// <summary>They fight for their balance this long after a shove: shove them again in that time and over they go.</summary>
        public double wobble;
        /// <summary>Flat on their back before they start to get up (s).</summary>
        public double @out;
        /// <summary>How hard they go over backwards (m/s).</summary>
        public double over;
        /// <summary>A punch on somebody still off balance floors them this often.</summary>
        public double floors;
    }

    public sealed partial class Blind2
    {
        /// <summary>Seconds before they can see again.</summary>
        public double secs;
        /// <summary>How fast they blunder about (m/s).</summary>
        public double pace;
        /// <summary>One in so many falls over their own feet on the way.</summary>
        public double trips;
        /// <summary>An officer's aim is off for this long, and their feet wander this fast.</summary>
        public double officer;
        public double sway;
    }

    public static class HandsOn
    {
        /// <summary>
        /// Hands and pepper spray, the same for everybody who is not a suspect: bystanders, passers-by, medics,
        /// firefighters, the K9 handler and partners (Eric, Dec 23: "why don't some systems translate across
        /// characters"). Whoever `onFoot` finds can be pushed, punched and sprayed, so a new kind of person needs
        /// nothing here but a case in `knockOver`.
        ///
        ///  - a shove sends them stumbling; shoved again before they have caught their balance, over they go;
        ///  - a punch rocks them, and a second one on the trot may floor them;
        ///  - spray: hands over their eyes, wandering off blind, into walls, over their own feet.
        ///
        /// What it does to the game's own suspects is in `fists.ts` and `driver/fight.ts`.
        /// </summary>
        public static readonly Hands HANDS = new Hands {
            shove = 3.4,
            punch = 1.5,
            wobble = 1.7,
            @out = 2.4,
            over = 2.6,
            floors = 0.5,
        };

        public static readonly Blind2 BLIND = new Blind2 {
            secs = 4.5,
            pace = 1.15,
            trips = 0.6,
            officer = 4,
            sway = 0.45,
        };

        /// <summary>Away from whoever did it.</summary>
        internal static XZ AwayFrom(Vec3 from, Vec3 p)
        {
            var dx = p.x - from.x;
            var dz = p.z - from.z;
            var l = V8.Hypot(dx, dz);
            return l < 1e-3 ? new XZ { x = 0, z = 1 } : new XZ { x = dx / l, z = dz / l };
        }

        /// <summary>The bystander behind an `onFoot`, if that is what they are.</summary>
        internal static Civilian CivOf(World world, OnFoot p) => p.kind == "civ" ? world.civilians.At(p.i) : null;

        /// <summary>On their knees or cowering: nothing to stumble on.</summary>
        internal static bool Low(World world, OnFoot p)
        {
            var c = CivOf(world, p);
            return c?.state == "kneel" || c?.state == "cower";
        }

        /// <summary>Flat on their back as a limp body, unhurt: they get up again. A rioter is out of the round.</summary>
        public static void KnockOver(World world, OnFoot p, XZ dir, double? speedGiven = null)
        {
            double speed = speedGiven ?? HANDS.over;
            if (world.reels != null) world.reels.Remove(p.id);
            var vel = new Vec3 { x = dir.x * speed, y = 0.9, z = dir.z * speed };
            var c = CivOf(world, p);
            Bodies.DropPerson(
                world,
                p.id,
                "takedown",
                new Drop {
                    thrown = new BlowThrown { vel = vel, at = RagdollBody.P.neck },
                    up = c != null && Protest.StaysDown(world) ? (object)false : HANDS.@out,
                }
            );
            Floored(world, p, HANDS.@out);
        }

        /// <summary>Off their feet, whoever they are: they stop what they were doing and lie there for `secs`.</summary>
        public static void Floored(World world, OnFoot p, double secs)
        {
            var c = CivOf(world, p);
            switch (p.kind)
            {
                case "civ":
                    c.path = new List<Vec3>();
                    c.goal = null;
                    c.phoneOut = false;
                    CiviliansAi.SetState(world, c, "down");
                    return;
                case "walker":
                    world.walkers[(int)p.i].down = true;
                    return;
                case "medic":
                {
                    var m = world.ems.medics[(int)p.i];
                    Ems.LetGoOfAll(world, m);
                    m.down = true;
                    m.pose = SkeletonRules.POSES["down"].Slice();
                    m.blend = SkeletonRules.POSES["down"].Slice();
                    return;
                }
                case "fire":
                    FireCrewRules.FellOver(world, p.i, secs);
                    return;
                case "handler":
                    world.k9.handler.down = true;
                    return;
                case "officer":
                    OfficerDown.OfficerFalls(world, world.officers[(int)p.i], null, secs + 1);
                    return;
            }
        }

        /// <summary>An officer shoves somebody who is not a suspect.</summary>
        public static void ShoveAway(World world, Officer by, OnFoot p)
        {
            var dir = AwayFrom(by.pos, p.pos);
            if (CarHit.Reeling(world, p.id) || Low(world, p))
            {
                KnockOver(world, p, dir);
                return;
            }
            CarHit.Reel(world, p.id, dir, HANDS.shove, HANDS.wobble);
            OffBalance(world, p, HANDS.wobble);
        }

        /// <summary>An officer's fist lands on somebody who is not a suspect. True when it floors them.</summary>
        public static bool Punched(World world, Officer by, OnFoot p)
        {
            var dir = AwayFrom(by.pos, p.pos);
            if (Low(world, p) || CarHit.Reeling(world, p.id) && world.rng.Next() < HANDS.floors)
            {
                KnockOver(world, p, dir);
                if (p.kind != "officer")
                    world.events.Add(
                        new SimEvent {
                            t = world.t,
                            type = "civilianHit",
                            id = p.id,
                            zone = "head",
                            dead = false,
                            by = "officer",
                            weapon = "fist",
                        }
                    );
                return true;
            }
            CarHit.Reel(world, p.id, dir, HANDS.punch);
            OffBalance(world, p);
            var c = CivOf(world, p);
            if (c != null) CiviliansAi.CivSay(world, c, CiviliansAi.StungLine(world, c, "fist"), true);
            return false;
        }

        internal static void OffBalance(World world, OnFoot p, double? secsGiven = null)
        {
            double secs = secsGiven ?? CarHit.CAR_HIT.reel;
            var c = CivOf(world, p);
            if (c != null) c.stagger = secs;
            if (p.kind != "officer") return;
            Fists.OfficerFistsOf(world.officers[(int)p.i]).reel = CarHit.CAR_HIT.reel;
            world.events.Add(new SimEvent { t = world.t, type = "officerStagger", oi = p.i > 0 ? p.i : (double?)null });
        }

        /// <summary>A round from a partner that leaves them standing: it knocks them off their stride.</summary>
        public static void Rocked(World world, double oi, Vec3 from)
        {
            var p = CarHit.OnFoot(world).Find(q => q.kind == "officer" && q.i == oi);
            if (p == null) return;
            CarHit.Reel(world, p.id, AwayFrom(from, p.pos), HANDS.punch);
            OffBalance(world, p);
        }

        /// <summary>Pepper spray in the face. False when it has nobody to blind this way (a rioter just drops).</summary>
        public static bool SprayPerson(World world, string id, string by, Vec3 from)
        {
            var p = CarHit.OnFoot(world).Find(q => q.id == id);
            var c = p != null ? CivOf(world, p) : null;
            if (p == null || c?.fighter != null || Low(world, p)) return false;
            var again = world.reels?[id]?.blind;
            var dir = AwayFrom(from, p.pos);
            var way = V8.Atan2(dir.x, dir.z) + (Woozy.Luck(id, world.t, 1) - 0.5) * 1.6;
            var secs = p.kind == "officer" ? BLIND.officer : BLIND.secs;
            (world.reels ??= new Table<Reel>())[id] = new Reel {
                at = again != null && CarHit.Reeling(world, id) ? world.reels[id].at : world.t,
                until = world.t + secs,
                vx = 0,
                vz = 0,
                secs = secs,
                blind = new ReelBlind {
                    way = way,
                    x = p.pos.x,
                    z = p.pos.z,
                    trips = Woozy.Luck(id, world.t, 2) < BLIND.trips ? true : (bool?)null,
                },
            };
            if (p.kind == "officer")
            {
                Fists.OfficerFistsOf(world.officers[(int)p.i]).reel = BLIND.officer;
                double oi = world.officers.IndexOf(world.officer);
                world.events.Add(
                    new SimEvent {
                        t = world.t,
                        type = "officerHit",
                        hp = world.officers[(int)p.i].hp,
                        by = "spray",
                        at = new XZ { x = Js.Round(from.x * 100) / 100, z = Js.Round(from.z * 100) / 100 },
                        ff = oi,
                        oi = p.i > 0 ? p.i : (double?)null,
                    }
                );
                return true;
            }
            world.events.Add(
                new SimEvent {
                    t = world.t,
                    type = "civilianHit",
                    id = id,
                    zone = "head",
                    dead = false,
                    by = by,
                    weapon = "spray",
                }
            );
            if (c != null)
            {
                c.path = new List<Vec3>();
                c.goal = null;
                c.phoneOut = false;
                c.stagger = BLIND.secs;
                CiviliansAi.SetState(world, c, "idle");
                CiviliansAi.CivSay(world, c, CiviliansAi.StungLine(world, c, "spray"), true);
            }
            return true;
        }

        public static bool Blinded(World world, string id) =>
            world.reels?[id]?.blind != null
            && CarHit.Reeling(world, id);

        /// <summary>
        /// One tick of everybody with a face full of pepper spray, after whatever they had meant to do this tick:
        /// wherever that took them, they are blundering about instead.
        /// </summary>
        public static void StepBlind(World world)
        {
            if (world.reels == null) return;
            JsMap<string, OnFoot> up = null;
            foreach (var (id, r) in world.reels.Entries())
            {
                var b = r.blind;
                if (b == null) continue;
                up ??= new JsMap<string, OnFoot>(CarHit.OnFoot(world).ConvertAll(q => (q.id, q)));
                var p = up.Get(id);
                if (p == null || world.t >= r.until)
                {
                    world.reels.Remove(id);
                    if (p != null) CarHit.SeesAgain(world, p);
                    continue;
                }
                var s = world.t - r.at;
                var officer = p.kind == "officer";
                var way = b.way + V8.Sin(s * 1.9 + b.way * 3) * 1.1 + V8.Sin(s * 0.8 + b.way) * 0.9;
                // In fits and starts.
                var pace = (officer ? BLIND.sway : BLIND.pace) * (0.55 + 0.45 * V8.Sin(s * 3.1 + b.way * 5));
                if (!officer && V8.Hypot(p.pos.x - b.x, p.pos.z - b.z) < 1)
                {
                    p.pos.x = b.x;
                    p.pos.z = b.z;
                }
                var was = new XZ { x = p.pos.x, z = p.pos.z };
                var dir = new XZ { x = V8.Sin(way), z = V8.Cos(way) };
                p.pos.x += dir.x * pace * Types.DT;
                p.pos.z += dir.z * pace * Types.DT;
                Player.Collide(p.pos, CarHit.CAR_HIT.person, StopCar.GeometryNow(world).solids, world.level.bounds);
                VehicleRules.CollideCars(world, p.pos, CarHit.CAR_HIT.person);
                b.x = p.pos.x;
                b.z = p.pos.z;
                if (officer) continue;
                FaceWay(world, p, way);
                var got = (p.pos.x - was.x) * dir.x + (p.pos.z - was.z) * dir.z;
                // Straight into something: they bounce off it onto their back. Or over their own feet, forwards.
                if (pace > 0.5 && s > 0.4 && got < pace * Types.DT * 0.2)
                    KnockOver(world, p, new XZ { x = -dir.x, z = -dir.z }, 1.8);
                else if (pace > 0.3 && s > 0.4 && Blunders(world, p, dir)) KnockOver(world, p, dir, 1.6);
                else if (b.trips == true && s > r.secs * 0.5) KnockOver(world, p, dir, 2);
            }
            if (world.reels.Keys().Count == 0) world.reels = null;
        }

        /// <summary>Blind, and straight into somebody else: down they go together.</summary>
        static bool Blunders(World world, OnFoot p, XZ dir)
        {
            foreach (var q in CarHit.OnFoot(world))
            {
                if (q.id == p.id || Blinded(world, q.id)) continue;
                double dx = q.pos.x - p.pos.x, dz = q.pos.z - p.pos.z, l = V8.Hypot(dx, dz);
                if (l < 0.75 && dx * dir.x + dz * dir.z > l * 0.5 && Tumble.Into(world, q, dir, 1.9)) return true;
            }
            return false;
        }

        internal static void FaceWay(World world, OnFoot p, double yaw)
        {
            var who = p.kind == "civ"
                ? (IWho)world.civilians.At(p.i)
                : (IWho)(p.kind == "walker"
                    ? (IAny3)world.walkers.At(p.i)
                    : (IAny3)(p.kind == "medic"
                        ? (IFireManOrK9UnitHandlerOrMedic)world.ems?.medics.At(p.i)
                        : (IFireManOrK9UnitHandlerOrMedic)(p.kind == "fire"
                            ? (IFireManOrK9UnitHandler)world.fireCrew?.men.At(p.i)
                            : p.id == Others.HANDLER ? world.k9?.handler : null)));
            if (who != null) who.yaw = yaw;
        }
    }
}
