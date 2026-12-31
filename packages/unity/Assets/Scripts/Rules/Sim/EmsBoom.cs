// From packages/sim/src/emsBoom.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class EmsBoom
    {
        /// <summary>
        /// Now and then an ambulance that drives off with somebody blows up (Eric, Dec 26: "a 5% chance anytime the
        /// ambulance drives away with a patient their ambulance just explodes"). Nobody did anything. Whether it does is
        /// settled as it pulls away, out of the call's own seed, so co-op players and the incident video see the same
        /// one. Everybody near it goes flying and gets up again, the crew included, who then walk; what is left of it
        /// burns, and the fire department comes for that by itself. Never in a call that is played straight.
        /// </summary>
        public const double BOOM = 0.05;

        /// <summary>How far the bang throws people (m).</summary>
        public const double BLAST = 9;

        /// <summary>
        /// Well down the road from where it was parked (Eric, Dec 26: "make sure it explodes a little further down the
        /// road"). A road that ends first, or something in its way for this long (s): where it is by then, if that is far
        /// enough at all. Somebody in its way where it was parked: it waits for them, fuse and all.
        /// </summary>
        public const double AWAY = 28;

        internal const double AWAY_OFFICER = 34;

        internal const double ANYWAY = 16;

        public const double LEAST = 14;

        /// <summary>An officer inside it comes out of it with at least this much health.</summary>
        internal const double FLOOR_HP = 12;

        /// <summary>The wreck is towed once nobody is looking and it is out, after this long (s).</summary>
        internal const double TOW_S = 40;

        /// <summary>The bang gets a moment to itself before dispatch says it (s).</summary>
        internal const double BEAT = 0.8;

        /// <summary>Whether the one that was called at `n` goes up, for this chance of it.</summary>
        public static bool BlowsUp(double seed, double n, double chance) =>
            RngRules.CreateRng(Js.Ushr(Js.Xor32(seed, Js.Imul(n + 1, 2654435761d)), 0)).Next() < chance;

        internal static readonly List<string> RADIO = new List<string> {
            "Units be advised, Medic 7 just blew up. No, nobody touched it.",
            "Twelve, was that Medic 7? Copy. I will let billing know.",
            "All units, Medic 7 is out of service. Very out of service.",
        };

        internal static readonly List<string> WALKING = new List<string> {
            "I am fine. I told them it was making a noise.",
            "That is the second one this month.",
            "Yeah, no, we will walk.",
        };

        /// <summary>Off it goes with somebody in the back: lights the fuse, or doesn't.</summary>
        public static void RollBoom(World world, EmsCall e, Vehicle car)
        {
            if (world.incident.serious != null || !Js.Truthy(e.patient)) return;
            var n = Js.Round(e.calledAt * 30);
            if (!BlowsUp(world.seed, n, world.opts.boom ?? BOOM)) return;
            var rng = RngRules.CreateRng(Js.Ushr(Js.Xor32(world.seed, Js.Imul(n + 7, 2246822507d)), 0));
            car.fuse = new VehicleFuse {
                at = world.t + rng.Range(3, 4.4),
                from = new XZ { x = car.pos.x, z = car.pos.z },
                call = e.calledAt,
                patient = e.patient,
                say = Math.Floor(rng.Next() * RADIO.Count),
            };
        }

        /// <summary>One tick of every ambulance that is about to blow up, or has.</summary>
        public static void UpdateBooms(World world)
        {
            foreach (var car in world.cars.Slice())
            {
                if (car.wreck != null)
                {
                    var age = world.t - car.wreck.Value;
                    if (Js.Truthy(car.news) && age >= BEAT)
                    {
                        // Whatever dispatch was in the middle of can wait: this is the news.
                        DialogueFloor.Say(
                            world,
                            new Line { type = "radio", text = car.news, urgent = true },
                            new SayOpts { how = "cut" }
                        );
                        car.news = null;
                    }
                    var lit = world.fires?.Exists(f => f.on == car.id && Fires.Burning(f));
                    if (age > TOW_S && lit != true && !Backup.InSight(world, car.pos, 90))
                        world.cars.Splice(world.cars.IndexOf(car), 1);
                    continue;
                }
                var f1 = car.fuse;
                if (f1 == null || world.t < f1.at) continue;
                var officer = car.seats[0] >= 0;
                var gone = V8.Hypot(car.pos.x - f1.from.x, car.pos.z - f1.from.z);
                if (gone > (officer ? AWAY_OFFICER : AWAY)) GoUp(world, car);
                else if (!officer && (f1.end == true || world.t > f1.at + ANYWAY))
                {
                    if (gone > LEAST) GoUp(world, car);
                    else if (f1.end == true) car.fuse = null;
                }
            }
            var e = world.ems;
            if (e?.blown == null || e.blown.said == true || e.phase == "gone") return;
            if (world.t < e.blown.at + 1.5 || e.medics.Exists(m => m.down == true || m.gone)) return;
            e.blown.said = true;
            EmsCare.MedicSay(world, WALKING[(int)e.blown.say]);
        }

        internal static void GoUp(World world, Vehicle car)
        {
            var f = car.fuse;
            car.fuse = null;
            car.wreck = world.t;
            car.id = $"wreck:{Js.Str(Js.Round(world.t * 30))}";
            car.speed = 0;
            car.lights = car.siren = false;
            car.crewed = null;
            car.loading = null;
            foreach (var leaf in new List<double> { 0, 1, 2, 3 }) EmsDoors.Swing(car, leaf, 0);
            var at = new Vec3 { x = car.pos.x, y = 1.2, z = car.pos.z };
            world.events.Add(new SimEvent { t = world.t, type = "emsBoom", at = new Vec3(at), patient = f.patient });
            void Clear(Vec3 p) =>
                Player.Collide(
                    p,
                    0.3,
                    ColliderGrid.SolidsNearPoint(StopCar.GeometryNow(world).solids, p.x, p.z, 0.4),
                    world.level.bounds
                );
            // An officer who drove it, or came along: out through the door.
            car.seats.ForAll(
                (oi, seat) =>
                {
                    var o = world.officers.At(oi);
                    if (o == null) return;
                    VehicleRules.OutOf(world, car, seat);
                    Clear(o.pos);
                    o.hp = Math.Max(Math.Min(o.hp, FLOOR_HP), o.hp - 35);
                }
            );
            car.input = null;
            var e = world.ems;
            if (e != null && e.calledAt == f.call)
            {
                var spots = new List<Vec3> {
                    VehicleRules.CarPoint(car, new XZ { x = -0.6, z = -3.5 }),
                    VehicleRules.CarPoint(car, new XZ { x = 1.6, z = 1 }),
                };
                spots.ForAll(Clear);
                Ems.ThrownOut(world, e, spots);
                e.blown = new EmsCallBlown { at = world.t, say = f.say };
            }
            foreach (var p in CarHit.OnFoot(world))
            {
                var d = SharedMath.Dist2d(p.pos, car.pos);
                if (d > BLAST) continue;
                var dir = d > 0.01
                    ? new XZ { x = (p.pos.x - car.pos.x) / d, z = (p.pos.z - car.pos.z) / d }
                    : new XZ { x = 1, z = 0 };
                CarHit.BowlOver(world, p, dir, 9 - 5 * d / BLAST, "blast");
            }
            var k = world.k9;
            if (k != null && k.down == null && k.phase != "waiting" && k.phase != "gone")
            {
                var dx = k.dog.pos.x - car.pos.x;
                var dz = k.dog.pos.z - car.pos.z;
                var d = Js.Or(V8.Hypot(dx, dz), 1);
                if (d < BLAST)
                    K9Hurt.HurtDog(
                        world,
                        "beanbag",
                        "body",
                        new Vec3 { x = dx / d, y = 0.5, z = dz / d },
                        null,
                        "driver",
                        2
                    );
            }
            foreach (var c in world.critters?.list ?? new List<Critter>())
            {
                var d = Js.Or(V8.Hypot(c.x - car.pos.x, c.z - car.pos.z), 1);
                if (d < BLAST && c.st != "down")
                    CrittersRules.HurtCritter(
                        world,
                        c.id,
                        "punch",
                        new Vec3 { x = (c.x - car.pos.x) / d, y = 0.5, z = (c.z - car.pos.z) / d },
                        null,
                        0
                    );
            }
            var lit = Fires.LightFire(
                world,
                new LightFireF { x = car.pos.x, y = 2.1, z = car.pos.z, size = 0.9, cause = "car" }
            );
            if (lit != null) lit.on = car.id;
            car.news = RADIO[(int)f.say];
        }
    }
}
