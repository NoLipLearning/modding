// From packages/sim/src/carHit.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class CarHit2
    {
        /// <summary>Metres a second: below `tap` nothing happens, from `hit` they fly (about 9 mph).</summary>
        public double tap;
        public double hit;
        /// <summary>Clipped by the side of a car going past instead of its nose.</summary>
        public double sideHit;
        /// <summary>From this fast, one in so many is thrown clear of the car instead of going over it.</summary>
        public double launchFrom;
        public double launch;
        /// <summary>This fast kills.</summary>
        public double kill;
        /// <summary>Half a person's width.</summary>
        public double person;
        /// <summary>How long a stumble lasts.</summary>
        public double reel;
        /// <summary>How long they limp once they are up.</summary>
        public double limp;
        /// <summary>Seconds on the ground before getting up.</summary>
        public double @out;
        /// <summary>A car never takes an officer below this.</summary>
        public double officerFloor;
    }

    /// <summary>Somebody knocked off balance: carried along at (vx, vz) and dying down until `until`.</summary>
    public sealed partial class Reel
    {
        public double at;
        public double until;
        public double vx;
        public double vz;
        /// <summary>How long the whole stumble is (s).</summary>
        public double secs;
        /// <summary>Swaying on their feet after a fall: nobody kneels or cowers till it is over (see `woozy.ts`).</summary>
        public bool? sway;
        /// <summary>Just up from the ground and about to go down once more (see `tumble.ts`).</summary>
        public bool? again;
        /// <summary>Pepper spray: blundering about with their hands over their eyes (see `handsOn.ts`).</summary>
        public ReelBlind blind;
    }

    public sealed partial class ReelBlind
    {
        public double way;
        public double x;
        public double z;
        public bool? trips;
    }

    public sealed partial class OnFoot
    {
        public string id;
        public string kind;
        public double i;
        public Vec3 pos;
    }

    public static class CarHit
    {
        /// <summary>
        /// Cars and people (Eric, Dec 23: "ragdoll from a car hit, stumble from a car tap"). The same for everybody:
        /// suspects, bystanders, passers-by, medics, firefighters, officers and the K9 handler.
        ///
        ///  - barely moving (under `tap`): people are solid, the car stops against them;
        ///  - a tap: they stumble out of the way, arms going, and stay on their feet;
        ///  - a hit: they go limp and fly, over the hood if it was fast enough, and get up again if they lived;
        ///  - whoever is limp meets the car's own shape: over the hood, off the windshield, down the side (`limpCars.ts`).
        /// </summary>
        public static readonly CarHit2 CAR_HIT = new CarHit2 {
            tap = 0.3,
            hit = 4,
            sideHit = 10,
            launchFrom = 5.5,
            launch = 0.12,
            kill = 16,
            person = 0.3,
            reel = 0.9,
            limp = 25,
            @out = 3.2,
            officerFloor = 12,
        };

        internal static readonly double H = RagdollBody.TICK / RagdollBody.SUBSTEPS;

        internal static bool OnFeet(Driver d) =>
            d.ragdoll == null
            && d.state is not ("in_car" or "exiting" or "prone" or "down");

        /// <summary>Everybody standing out in the open, by the id a round finds them by (`suspect:0` and `officer:0` too).</summary>
        public static List<OnFoot> OnFoot(World world)
        {
            var @out = new List<OnFoot>(world.extras.Count + world.civilians.Count + world.walkers.Count + 12);
            void Add(string kind, double i, string id, Vec3 pos)
            {
                if (pos.y - SharedTerrain.HeightAt(world.level, pos.x, pos.z) < 0.9) @out.Add(new OnFoot { kind = kind, i = i, id = id, pos = pos });
            }
            if (world.opts.patrol != true)
            {
                if (OnFeet(world.driver)) Add("suspect", 0, "suspect:0", world.driver.pos);
                for (var i = 0; i < world.extras.Count; i++)
                    if (OnFeet(world.extras[i])) Add("suspect", i + 1, $"suspect:{Js.Str(i + 1)}", world.extras[i].pos);
            }
            for (var i = 0; i < world.civilians.Count; i++)
            {
                var c = world.civilians[i];
                if (c.state != "gone" && c.state != "down") Add("civ", i, c.id, c.pos);
            }
            for (var i = 0; i < world.walkers.Count; i++)
            {
                var w = world.walkers[i];
                if (w.down != true && !StreetStop.OffStreet(w)) Add("walker", i, Raycast.WalkerId(i), w.pos);
            }
            for (var i = 0; i < (world.ems?.medics.Count ?? 0); i++)
            {
                var m = world.ems.medics[i];
                if (!m.gone && m.down != true && m.seat == null) Add("medic", i, $"medic:{Js.Str(i)}", m.pos);
            }
            for (var i = 0; i < (world.fireCrew?.men.Count ?? 0); i++)
            {
                var m = world.fireCrew.men[i];
                if (!m.gone && m.act != "down" && m.act != "fallen" && m.act != "tased") Add("fire", i, $"fire:{Js.Str(i)}", m.pos);
            }
            for (var i = 0; i < world.officers.Count; i++)
            {
                var o = world.officers[i];
                if (o.alive && o.seated != true && o.away != true) Add("officer", i, $"officer:{Js.Str(i)}", o.pos);
            }
            if (world.k9 != null
                && world.k9.handler.down != true
                && world.k9.phase != "gone"
                && world.k9.phase != "waiting")
                Add("handler", 0, Others.HANDLER, world.k9.handler.pos);
            return @out;
        }

        /// <summary>Whose own crew walks round it: they are never in its way.</summary>
        internal static bool CrewOf(Vehicle car, string kind) =>
            car.ambulance == true
            && kind == "medic"
            || car.engine == true
            && kind == "fire";

        /// <summary>
        /// What a car that has just moved does to whoever is in its way. Returns true when it must not go there:
        /// it was only creeping, or they have a wall behind them.
        /// </summary>
        public static bool StrikePeople(World world, Vehicle car)
        {
            var v = Math.Abs(car.speed);
            if (v < 1e-3) return false;
            var way = Js.Sign(car.speed);
            var s = V8.Sin(car.yaw);
            var c = V8.Cos(car.yaw);
            var half = car.half ?? VehicleRules.CAR_HALF;
            var player = (car.seats.At(0) ?? -1) >= 0 && !Js.Truthy(car.by);
            var r = CAR_HIT.person;
            var stop = false;
            foreach (var p in OnFoot(world))
            {
                if (CrewOf(car, p.kind)) continue;
                var dx = p.pos.x - car.pos.x;
                var dz = p.pos.z - car.pos.z;
                var lx = dx * c - dz * s;
                var lz = (dx * s + dz * c) * way;
                // How far in past the nose, and past the nearer side.
                var nose = half.z + r - lz;
                var flank = half.x + r - Math.Abs(lx);
                if (nose <= 0 || flank <= 0 || lz < -half.z) continue;
                var front = nose <= v * Types.DT + 0.45;
                double side = lx < 0 ? -1 : 1;
                // Beside it already and it is hardly moving: they walked up to it.
                if (!front && v < 2) continue;
                if (v < CAR_HIT.tap || Js.Truthy(car.by))
                {
                    if (front) stop = true;
                    continue;
                }
                var dir = front ? new XZ { x = s * way, z = c * way } : new XZ { x = c * side, z = -s * side };
                // Out of the metal first, so nobody is ever inside a car.
                var @out = (front ? nose : flank) + 0.02;
                var was = new XZ { x = p.pos.x, z = p.pos.z };
                p.pos.x += dir.x * @out;
                p.pos.z += dir.z * @out;
                Player.Collide(p.pos, r, StopCar.GeometryNow(world).solids, world.level.bounds);
                var got = (p.pos.x - was.x) * dir.x + (p.pos.z - was.z) * dir.z;
                if (v >= (front ? CAR_HIT.hit : CAR_HIT.sideHit))
                {
                    ThrowPerson(world, car, p, front, side, v, dir, front ? Math.Min(1, Math.Abs(lx) / half.x) : 1);
                    if (player) car.speed *= 0.88;
                    else if (car.rail == null) car.speed *= 0.3;
                    continue;
                }
                // A wall behind them: the car can't push them through it.
                if (front && got < @out - 0.05) stop = true;
                var fresh = !((world.reels?[p.id]?.until ?? -1) > world.t);
                Reel(world, p.id, dir, front ? v + 0.8 : 2);
                if (!fresh) continue;
                if (front && car.rail == null) car.speed *= player ? 0.6 : 0;
                Startle(world, p);
                Note(world, car, p, "tap", v, dir, false);
            }
            return stop;
        }

        internal static void Note(
            World world,
            ISceneCastIncCivilians car,
            OnFoot p,
            string kind,
            double speed,
            XZ dir,
            bool dead
        )
        {
            double Round(double n) => Js.Round(n * 100) / 100;
            world.events.Add(
                new SimEvent {
                    t = world.t,
                    type = "carHit",
                    who = p.id,
                    car = car.id,
                    kind = kind,
                    speed = Round(speed),
                    at = new Vec3 { x = Round(p.pos.x), y = Round(p.pos.y), z = Round(p.pos.z) },
                    dir = new XZ { x = Round(dir.x), z = Round(dir.z) },
                    dead = dead ? dead : (bool?)null,
                    oi = p.kind == "officer" && p.i > 0 ? p.i : (double?)null,
                    si = p.kind == "suspect" && p.i > 0 ? p.i : (double?)null,
                }
            );
        }

        /// <summary>Knocks somebody off balance. For a car's tap, and for anything else that shoves people.</summary>
        public static void Reel(World world, string id, XZ dir, double speed, double? secsGiven = null)
        {
            double secs = secsGiven ?? CAR_HIT.reel;
            var old = world.reels?[id];
            // Blind already: a push makes no odds to somebody who is all over the place.
            if (old?.blind != null && old.until > world.t) return;
            var at = old != null && old.until > world.t ? old.at : world.t;
            (world.reels ??= new Table<Reel>())[id] = new Reel {
                at = at,
                until = world.t + secs,
                secs = secs,
                vx = dir.x * speed,
                vz = dir.z * speed,
            };
        }

        /// <summary>Reeling now: whatever they were up to waits.</summary>
        public static bool Reeling(World world, string id) => (world.reels?[id]?.until ?? -1) > world.t;

        /// <summary>What a tap does to whatever they were in the middle of.</summary>
        public static void Startle(World world, OnFoot p)
        {
            if (p.kind == "civ") world.civilians[(int)p.i].stagger = CAR_HIT.reel;
            else if (p.kind == "suspect")
            {
                Suspects.AsSuspect(
                    world,
                    p.i,
                    () =>
                    {
                        var d = world.driver;
                        d.flinch = Math.Max(d.flinch, 0.5);
                        d.fireCd = Math.Max(d.fireCd, CAR_HIT.reel);
                    }
                );
            }
            else if (p.kind == "officer")
            {
                Fists.OfficerFistsOf(world.officers[(int)p.i]).reel = CAR_HIT.reel;
                world.events.Add(
                    new SimEvent { t = world.t, type = "officerStagger", oi = p.i > 0 ? p.i : (double?)null }
                );
            }
        }

        /// <summary>Steady again, or their eyes clear, and the first thing they see is you.</summary>
        public static void SeesAgain(World world, OnFoot p)
        {
            if (p.kind == "civ")
            {
                // Somebody who came to fight is not put off by a nudge.
                var c = world.civilians[(int)p.i];
                if (c.fighter == null) CiviliansAi.CivUp(world, c);
                return;
            }
            if (p.kind != "walker") return;
            var x = world.officer.pos.x;
            var z = world.officer.pos.z;
            world.walkers[(int)p.i].react = new Reaction {
                mode = "flee",
                delay = 0,
                t = 5,
                then = 5,
                speed = 3.2,
                from = new XZ { x = x, z = z },
            };
        }

        /// <summary>Everyone who is stumbling is carried along, slower and slower. Walls and cars still stop them.</summary>
        internal static void StepReels(World world)
        {
            if (world.reels == null) return;
            var up = new JsMap<string, OnFoot>(OnFoot(world).ConvertAll(p => (p.id, p)));
            foreach (var (id, r) in world.reels.Entries())
            {
                if (r.blind != null) continue;
                var p = up.Get(id);
                if (p == null || world.t >= r.until)
                {
                    world.reels.Remove(id);
                    if (p != null) SeesAgain(world, p);
                    continue;
                }
                // Still getting their feet under them.
                if (world.t < r.at) continue;
                p.pos.x += r.vx * Types.DT;
                p.pos.z += r.vz * Types.DT;
                Player.Collide(p.pos, CAR_HIT.person, StopCar.GeometryNow(world).solids, world.level.bounds);
                VehicleRules.CollideCars(world, p.pos, CAR_HIT.person);
                var k = V8.Exp(-3.2 * Types.DT);
                r.vx *= k;
                r.vz *= k;
            }
            if (world.reels.Keys().Count == 0) world.reels = null;
        }

        /// <summary>A real hit: the legs go out from under them and the rest follows, higher the faster it was.</summary>
        internal static void ThrowPerson(
            World world,
            Vehicle car,
            OnFoot p,
            bool front,
            double side,
            double v,
            XZ dir,
            double off
        )
        {
            var hard = front ? v : v * 0.5;
            var vel = new Vec3 { x = dir.x, y = 0.5, z = dir.z };
            // The leg nearer the middle of the car is the one it takes.
            var at = side > 0 ? RagdollBody.P.kneeR : RagdollBody.P.kneeL;
            var dmg = Math.Min(200, V8.Pow(hard / CAR_HIT.kill, 2) * 100);
            if (world.reels != null) world.reels.Remove(p.id);
            var by = (car.seats.At(0) ?? -1) >= 0 ? "officer" : "driver";
            var dead = false;
            switch (p.kind)
            {
                case "suspect":
                    dead = ThrowSuspect(world, p.i, at, dmg);
                    break;
                case "officer":
                    ThrowOfficer(world, p.i, vel, at, dmg, car);
                    break;
                default:
                    dead = p.kind == "civ" ? world.civilians[(int)p.i].hp - dmg <= 0 : dmg >= 100;
                    Combat.HitCivilian(
                        world,
                        p.id,
                        "leg",
                        dmg,
                        by,
                        "car",
                        new Blow { part = 7, dir = vel, thrown = new BlowThrown { vel = vel, at = at }, dead = dead }
                    );
                    if (p.kind == "civ" && !dead) world.civilians[(int)p.i].sore = side > 0 ? "R" : "L";
                    break;
            }
            var rd = p.kind == "suspect"
                ? (Js.Truthy(p.i) ? world.extras[(int)(p.i - 1)] : world.driver).ragdoll
                : world.bodies?[p.id]?.rd;
            if (rd != null) Sweep(world, rd, dir, side, hard, off);
            if (!dead && p.kind != "suspect" && p.kind != "civ")
                (world.limps ??= new Table<WorldLimps>())[p.id] = new WorldLimps {
                    leg = side > 0 ? "R" : "L",
                    until = world.t + CAR_HIT.@out + CAR_HIT.limp,
                };
            Note(world, car, p, "hit", v, dir, dead);
        }

        /// <summary>
        /// What the bumper does to a body: it takes the legs, and the rest of them is still where it was. So they fold
        /// down onto the hood, and the car itself does the rest (`limpCars.ts`): windshield, roof, and off. Now and
        /// then the bumper catches them just right and throws them clear, and a corner spins them away to the side.
        /// </summary>
        internal static void Sweep(
            World world,
            Ragdoll rd,
            XZ dir,
            double side,
            double hard,
            double off,
            bool thrown = false,
            bool passed = false
        )
        {
            var rng = world.rngFx;
            var corner = off > 0.7;
            var clear = thrown || !corner && hard > CAR_HIT.launchFrom && rng.Next() < Mayhem.Launch;
            var go = clear ? Mayhem.Clear(rng, hard) : hard * (corner ? rng.Range(0.4, 0.6) : rng.Range(0.25, 0.5));
            var up = clear ? 2.4 + hard * rng.Range(0.2, 0.32) : rng.Range(1.9, 2.7) + hard * 0.06;
            if (clear && Mayhem.On) up = 1.8 + (up - 2.4) * 0.75;
            if (clear && !thrown) up += Mayhem.High(rng);
            // Knocked over by somebody who flies: never faster than that one came.
            if (passed) (go, up) = (hard * rng.Range(0.85, 1.05), 1.7 + hard * rng.Range(0.1, 0.2));
            // Off a corner they go out to the side they were standing on.
            var @out = corner ? side * hard * rng.Range(0.1, 0.28) : rng.Range(-0.8, 0.8);
            // The usual speed limit on a limp body would take the turn out of them: a car is faster than that.
            rd.style = Mayhem.Thrown(rd.style);
            var v = new List<double> { dir.x * go + dir.z * @out, Math.Min(Mayhem.Up, up), dir.z * go - dir.x * @out };
            for (int o = 0; o < rd.pos.Length; o++) rd.prev[o] = rd.pos[o] - v[(int)((double)o % 3)] * H;
            var over = Math.Min(11, 3 + hard * 0.5) * rng.Range(0.8, 1.2);
            // Into the air without a turn they come down standing up.
            if (Mayhem.On && thrown && !passed) over = Math.Max(over, 8.5);
            // Feet first from under them, the head back toward the car; thrown clear, either way over.
            double way = clear && rng.Next() < 0.5 ? 1 : -1;
            var twist = side * (corner ? rng.Range(3, 8) : rng.Range(-2, 4));
            // Not everybody the same half turn, head first into the door and onto his head.
            if (Mayhem.On && thrown && !passed) Mayhem.Turn(rng, ref over, ref twist);
            RagdollForces.Cartwheel(
                rd,
                dir.x * way,
                dir.z * way,
                over,
                twist
            );
            foreach (var hand in new List<double> {
                RagdollBody.P.handL,
                RagdollBody.P.handR,
                RagdollBody.P.footL,
                RagdollBody.P.footR,
            })
                RagdollForces.ApplyImpulse(
                    rd,
                    hand,
                    new Vec3 { x = rng.Range(-1, 1), y = rng.Range(0, 1), z = rng.Range(-1, 1) },
                    rng.Range(1, 3.5)
                );
        }

        /// <summary>
        /// Bowled over by something that is not a car: a burning tyre, a water cannon, wet foam underfoot. The same
        /// fall as a car hit for everybody, and nobody is hurt by it: they all get up again.
        /// </summary>
        public static void BowlOver(World world, OnFoot p, XZ dir, double speed, string by)
        {
            var vel = new Vec3 { x = dir.x, y = 0.4, z = dir.z };
            double side = world.rngFx.Next() < 0.5 ? 1 : -1;
            var at = side > 0 ? RagdollBody.P.kneeR : RagdollBody.P.kneeL;
            if (world.reels != null) world.reels.Remove(p.id);
            if (p.kind == "suspect")
            {
                var d = Js.Truthy(p.i) ? world.extras[(int)(p.i - 1)] : world.driver;
                ThrowSuspect(world, p.i, at, Math.Max(0, Math.Min(2, d.hp - 1)));
            }
            else if (p.kind == "officer")
            {
                Bodies.DropPerson(world, p.id, "fall", new Drop { thrown = new BlowThrown { vel = vel, at = at } });
                OfficerDown.OfficerFalls(world, world.officers[(int)p.i], null, BOWLED_S);
            }
            else
            {
                var dmg = p.kind == "civ" ? Math.Max(0, Math.Min(2, world.civilians[(int)p.i].hp - 1)) : 2;
                Combat.HitCivilian(
                    world,
                    p.id,
                    "leg",
                    dmg,
                    "driver",
                    "car",
                    new Blow { part = 7, dir = vel, thrown = new BlowThrown { vel = vel, at = at }, dead = false }
                );
            }
            var rd = p.kind == "suspect"
                ? (Js.Truthy(p.i) ? world.extras[(int)(p.i - 1)] : world.driver).ragdoll
                : world.bodies?[p.id]?.rd;
            if (rd != null) Sweep(world, rd, dir, side, speed, 0.3, by == "blast" || by == "body", by == "body");
            Note(world, new SceneCastIncCivilians { id = by }, p, "hit", speed, dir, false);
        }

        /// <summary>An officer is back up sooner than after a car (s).</summary>
        internal const double BOWLED_S = 2.2;

        /// <summary>Returns true when it killed him.</summary>
        internal static bool ThrowSuspect(World world, double i, double at, double dmg)
        {
            return Suspects.AsSuspect(
                world,
                i,
                () =>
                {
                    var d = world.driver;
                    d.hp -= dmg;
                    d.flinch = 0.3;
                    d.phoneOut = false;
                    if (dmg > 12) d.sore ??= at == RagdollBody.P.kneeR ? "R" : "L";
                    if (d.hp < 50) d.wounded = true;
                    DriverActions.DropGun(world);
                    var ragdoll = RagdollControl.StartRagdoll(world, "fall");
                    var pos = new Vec3 { x = d.pos.x, y = d.pos.y + 0.9, z = d.pos.z };
                    if (d.hp <= 0)
                    {
                        d.deadLogged = true;
                        DriverActions.SetState(world, "down");
                        world.events.Add(
                            new SimEvent {
                                t = world.t,
                                type = "down",
                                pos = pos,
                                dead = true,
                                ragdoll = ragdoll,
                                bleed = d.bleed,
                            }
                        );
                        return true;
                    }
                    DriverActions.DriverSay(
                        world,
                        DriverYelps.Yelp(
                            world,
                            DriverYelps.PainOf(world, "shot", DriverYelps.SHOT_YELPS["leg"]),
                            d.legHits
                        ),
                        true
                    );
                    if (d.state != "cuffed")
                    {
                        DriverActions.SetState(world, "prone");
                        d.floored = world.t + CAR_HIT.@out;
                    }
                    world.events.Add(new SimEvent { t = world.t, type = "fall", pos = pos, ragdoll = ragdoll, by = "car" });
                    return false;
                }
            );
        }

        internal static void ThrowOfficer(World world, double i, Vec3 vel, double at, double dmg, Vehicle car)
        {
            var o = world.officers[(int)i];
            o.hp = Math.Max(Math.Min(o.hp, CAR_HIT.officerFloor), o.hp - dmg * 0.6);
            if (car.rail != null) PursuitTries.NoteTry(world, "inRoad");
            var tag = i > 0 ? new Tag { oi = i } : new Tag();
            var ff = car.seats.At(0) ?? -1;
            world.events.Add(
                Js.Make(new SimEvent {
                    t = world.t,
                    type = "officerHit",
                    hp = o.hp,
                    by = "car",
                    at = new XZ { x = Js.Round(car.pos.x * 100) / 100, z = Js.Round(car.pos.z * 100) / 100 },
                    ff = ff >= 0 && ff != i ? ff : (double?)null,
                }, o1 =>
                {
                    o1.Assign(tag);
                })
            );
            Bodies.DropPerson(
                world,
                $"officer:{Js.Str(i)}",
                "fall",
                new Drop { thrown = new BlowThrown { vel = vel, at = at } }
            );
            OfficerDown.OfficerFalls(world, o, null, CAR_HIT.@out);
        }

        /// <summary>A suspect who still has somewhere to be fights his way back up, limping.</summary>
        internal static void GetUps(World world)
        {
            new List<Driver> { world.driver, Js.Spread(world.extras) }.ForAll(
                (d, i) =>
                {
                    if (d.floored == null
                        || world.t < d.floored.Value
                        || d.ragdoll != null
                        && LimpCars.OnCar(d.ragdoll))
                        return;
                    d.floored = null;
                    if (d.state != "prone" || d.intent == "comply" || d.hp <= 25) return;
                    Suspects.AsSuspect(
                        world,
                        i,
                        () =>
                        {
                            DriverActions.SetState(world, "struggling");
                            world.driver.rise = 0;
                        }
                    );
                }
            );
        }

        /// <summary>One tick, once every car has moved. `updateCars` has already dealt with the cars that are driven.</summary>
        public static void UpdateCarHits(World world)
        {
            foreach (var car in world.cars.Each()) if (car.rail != null) StrikePeople(world, car);
            Mayhem.Cars(world);
            StepReels(world);
            foreach (var (id, l) in (world.limps ?? new Table<WorldLimps>()).Entries())
                if (world.t >= l.until) world.limps.Remove(id);
            GetUps(world);
            // An officer is not back on their feet while they are still on somebody's hood.
            world.officers.ForAll(
                (o, i) =>
                {
                    var rd = world.bodies?[$"officer:{Js.Str(i)}"]?.rd;
                    if (o.down?.winded == true && rd != null && LimpCars.OnCar(rd))
                        o.down.until = Math.Max(o.down.until, world.t + LimpCars.OFF_CAR_S);
                }
            );
            foreach (var (id, b) in (world.bodies ?? new Table<Fallen>()).Entries())
                LimpCars.LimpNearCars(world, id, b.rd, b.upAt == null && !id.Starts("officer:"));
            new List<Driver> { world.driver, Js.Spread(world.extras) }.ForAll(
                (d, i) =>
                {
                    if (d.ragdoll != null) LimpCars.LimpNearCars(world, $"suspect:{Js.Str(i)}", d.ragdoll, d.hp <= 0);
                }
            );
        }

        /// <summary>For the picture: how long each has been reeling, and how much of it is left (1 to 0).</summary>
        public static ReelFrameResult ReelFrame(World world)
        {
            var limps = (world.limps ?? new Table<WorldLimps>()).Entries().ConvertAll(
                pair => new List<string> { pair.Item1, pair.Item2.leg }
            );
            world.officers.ForAll(
                (o, i) =>
                {
                    if (OfficerWounds.Limping(o)) limps.Add(new List<string> { $"officer:{Js.Str(i)}", "R" });
                }
            );
            var arms = new Table<string>(world.arms);
            // Suspects have a wound record of their own. (`woundPose.ts` hangs the arm; this is for how it swings.)
            new List<Driver> { world.driver, Js.Spread(world.extras) }.ForAll(
                (d, i) =>
                {
                    if (d.hp <= 0 || d.bleed <= 0) return;
                    var on = new List<string> { "L", "R" }.FindAll(side => DriverWoundPose.ArmHurt(d, side)).Join("");
                    if (Js.Truthy(on)) arms[$"suspect:{Js.Str(i)}"] = on;
                }
            );
            // An officer's good hand is the one the gun goes in.
            world.officers.ForAll(
                (o, i) =>
                {
                    if (OfficerWounds.Shaky(o)) arms[$"officer:{Js.Str(i)}"] = "L";
                }
            );
            return Js.Make(new ReelFrameResult {
                limps = limps.Count != 0 ? new Table<string>(limps.ConvertAll(pair => (pair[0], pair[1]))) : null,
                arms = arms.Keys().Count != 0 ? arms : null,
            }, o1 =>
            {
                o1.Assign(ReelsNow(world));
            });
        }

        internal static ReelsNowResult ReelsNow(World world)
        {
            if (world.reels == null) return new ReelsNowResult();
            double Cm(double n) => Js.Round(n * 1000) / 1000;
            return new ReelsNowResult {
                reels = new Table<List<double?>>(world.reels.Entries().ConvertAll(
                    pair => (
                        pair.Item1,
                        new List<double?> {
                            Cm(world.t - pair.Item2.at),
                            Cm(Math.Min(1, Math.Max(0, (pair.Item2.until - world.t) / pair.Item2.secs))),
                            Js.Spread(pair.Item2.blind != null ? new List<double?> { 1 } : new List<double?>()),
                        }
                    )
                )),
            };
        }
    }
}
