// From packages/sim/src/hoseHold.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Hose
    {
        /// <summary>How near a nozzle has to be to take it (m).</summary>
        public double reach;
        /// <summary>Seconds of water before it has you: on your feet, and down on one knee.</summary>
        public double stand;
        public double brace;
        /// <summary>Seconds shut before it is as good as new.</summary>
        public double rest;
        /// <summary>How hard it pushes back, at first and at the end (m/s).</summary>
        public List<double> push;
        public double speed;
        /// <summary>The hose is only so long, from the engine (m).</summary>
        public double @long;
        /// <summary>Nearer than this (in seconds of flight) it takes people off their feet; further off they only stumble.</summary>
        public double floors;
        /// <summary>Nobody is floored again for this long (s).</summary>
        public double spare;
        /// <summary>How long it goes on by itself, and how long before anybody dares take hold of it.</summary>
        public double whips;
        public double dare;
        /// <summary>They let you play this long after the fire is out.</summary>
        public double encore;
    }

    public sealed partial class Nozzle
    {
        public double ahead;
        public double right;
        public double down;
    }

    public sealed partial class NozzleFightResult
    {
        public double yaw;
        public double pitch;
    }

    /// <summary>An officer with a nozzle in their hands.</summary>
    public sealed partial class HoseHold
    {
        /// <summary>Whose hose it is.</summary>
        public double man;
        /// <summary>How much it has built up, 0 to 1.</summary>
        public double load;
        /// <summary>Water on.</summary>
        public bool? on;
        /// <summary>The use key is still down from taking it.</summary>
        public bool held;
        /// <summary>Health when they last looked: a hit makes them drop it.</summary>
        public double hp;
        /// <summary>It has them: dragged this way until then.</summary>
        public HoseHoldDrag drag;
    }

    public sealed partial class HoseHoldDrag
    {
        public double until;
        public double yaw;
        public double dir;
    }

    /// <summary>A hose with nobody on it.</summary>
    public sealed partial class LooseHose
    {
        public double man;
        public double x;
        public double z;
        public double yaw;
        public double from;
        public bool wet;
    }

    public sealed partial class HoseHoldRulesShape
    {
        public Vec3 to;
        public double face;
        public double near;
        public string act;
    }

    /// <summary>For the picture: every nozzle that is not in its own man's hands.</summary>
    public sealed partial class HeldHose
    {
        public double man;
        public double x;
        public double z;
        public double yaw;
        public double? oi;
        public double? load;
        public bool? on;
    }

    public sealed partial class HoseFrameResult
    {
        public List<HeldHose> held;
    }

    public static class HoseHoldRules
    {
        /// <summary>
        /// You hold the fire hose (Eric, Dec 25: "the player takes the hose, and the hose takes the player").
        /// With the fire department at work, any officer can take a nozzle off the firefighter who has it, or the
        /// spare one from the side of the engine. It throws water wherever they look: it puts fires out, and it puts
        /// people on their backs, whoever they are, and rolls them down the road. It also pushes. The longer it is
        /// open the harder it pulls, and in the end it has them: over backwards, or right across the road first.
        /// Then it whips about by itself until somebody from the crew catches it.
        ///
        /// All of it is worked out in the tick from what the players press, like the rest of the fire department.
        /// </summary>
        public static readonly Hose HOSE = new Hose {
            reach = 1.9,
            stand = 5,
            brace = 11,
            rest = 1.8,
            push = new List<double> { 0.5, 2.3 },
            speed = 15.5,
            @long = 17,
            floors = 0.75,
            spare = 4,
            whips = 6,
            dare = 2,
            encore = 25,
        };

        /// <summary>The nozzle of the one who holds it: ahead of the lens, to the right of it and under it (m).</summary>
        public static readonly Nozzle NOZZLE = new Nozzle { ahead = 0.53, right = 0.07, down = 0.155 };

        /// <summary>How the nozzle fights whoever holds it: the turn and the tilt it adds to where they look (rad).</summary>
        public static NozzleFightResult NozzleFight(double load, double t) =>
            new NozzleFightResult {
                yaw = (V8.Sin(t * 5.3) * 0.26 + V8.Sin(t * 11.7) * 0.12) * load * load,
                pitch = V8.Sin(t * 7.1) * 0.13 * load * load,
            };

        internal static readonly double PEOPLE = Math.PI;

        /// <summary>Room for one between two people on the same hose (m).</summary>
        internal const double ELBOW = 0.85;

        internal static bool Working(FireCrew c) => c?.phase == "work" || c?.phase == "soak";

        public static Officer HolderOf(World world, double man) => world.officers.Find(o => o.hose?.man == man);

        internal static LooseHose LooseOf(FireCrew c, double man) => c.loose?.Find(l => l.man == man);

        /// <summary>Somebody has this one, or nobody at all does: it is not in its own man's hands.</summary>
        public static bool OffHand(World world, FireCrew c, double man) =>
            HolderOf(world, man) != null
            || LooseOf(c, man) != null;

        internal static Tag OiOf(World world, Officer o)
        {
            double oi = world.officers.IndexOf(o);
            return oi > 0 ? new Tag { oi = oi } : new Tag();
        }

        /// <summary>The nozzle this officer could take now: one out of a firefighter's hands, or the spare one on the engine.</summary>
        public static double? HoseToTake(World world, Officer o = null)
        {
            o ??= world.officer;
            var c = world.fireCrew;
            if (c == null
                || !Working(c)
                || !o.alive
                || o.seated == true
                || o.hose != null
                || o.ext != null
                || o.strip == true
                || o.carry != null
                || o.ai != null)
                return null;
            double? best = null;
            var bestD = HOSE.reach;
            foreach (var i in FireCrewRules.STREAMS.Each())
            {
                var m = c.men.At(i);
                if (m == null || m.gone || OffHand(world, c, i) || m.act != "hose" && m.act != "whip") continue;
                // (The man on the roof with the big gun keeps it.)
                if (Js.Truthy(m.up)) continue;
                var d = V8.Hypot(m.pos.x - o.pos.x, m.pos.z - o.pos.z);
                if (d < bestD) (bestD, best) = (d, i);
            }
            if (best != null) return best;
            var car = world.cars.Find(x => x.id == FireCrewRules.ENGINE);
            if (car == null || world.t - c.since < 2) return null;
            var spare = new List<double> { FireCrewRules.LOOSE, 1, 3 }.First(
                i =>
                {
                    var m = c.men.At(i);
                    return m != null
                    && !OffHand(world, c, i)
                    && m.act != "hose"
                    && m.act != "whip"
                    && !(m.gone
                    && m.outAt > 0);
                }
            );
            if (spare == null) return null;
            var half = car.half ?? new XZ { x = 1.15, z = 3.6 };
            var by = new List<double> { 1, -1 }.ConvertAll(
                s => VehicleRules.CarPoint(car, new XZ { x = s * (half.x + 0.5), z = 0.3 })
            );
            return by.Exists(p => V8.Hypot(p.x - o.pos.x, p.z - o.pos.z) < 1.5) ? spare : (double?)null;
        }

        /// <summary>The use key beside a nozzle.</summary>
        public static bool TakeHose(World world)
        {
            var o = world.officer;
            var man = HoseToTake(world, o);
            if (man == null) return false;
            var c = world.fireCrew;
            o.hose = new HoseHold { man = man.Value, load = 0, held = true, hp = o.hp };
            o.weapon = 0;
            c.men[(int)man.Value].path = new List<Vec3>();
            c.men[(int)man.Value].spin = null;
            world.events.Add(
                Js.Make(new SimEvent { t = world.t, type = "hose", phase = "take", man = man }, o1 =>
                {
                    o1.Assign(OiOf(world, o));
                })
            );
            c.nextYell = world.t + 2;
            Tell(world, c, "lend", man.Value);
            return true;
        }

        /// <summary>Whoever of them has something to say about it: the man himself, the one behind him, or the captain.</summary>
        internal static void Tell(World world, FireCrew c, string when, double man)
        {
            var who = new List<double> { man, man + 1, 0 }.FindAll(
                i => c.men.At(i) != null
                && FireCrewRules.Up(c.men[(int)i])
                && !Js.Truthy(c.men[(int)i].up)
            );
            if (who.Count == 0) return;
            double first = FireWaysRules.Dice(world, rng => rng.Next()) < 0.6 ? 0 : 1;
            var order = new List<double>(who.Slice(first)) { Js.Spread(who.Slice(0, first)) };
            foreach (var i in order.Each()) if (FireCrewRules.Yell(world, c, i, when)) return;
        }

        /// <summary>Out of their hands. `how`: handed back, dropped with the water on, or it tore itself loose.</summary>
        public static void LetGo(World world, Officer o, string how)
        {
            var h = o.hose;
            if (h == null) return;
            o.hose = null;
            var c = world.fireCrew;
            if (c == null) return;
            var m = c.men.At(h.man);
            world.events.Add(
                Js.Make(new SimEvent { t = world.t, type = "hose", phase = how, man = h.man }, o1 =>
                {
                    o1.Assign(OiOf(world, o));
                })
            );
            if (!Working(c)) return;
            var near = m != null && FireCrewRules.Up(m) ? V8.Hypot(
                m.pos.x - o.pos.x,
                m.pos.z - o.pos.z
            ) < 2.6 : (bool?)null;
            if (how == "back" && near == true && c.fight == "hoses")
            {
                Tell(world, c, "back", h.man);
                if (m.spot != null) m.path = new List<Vec3> { new Vec3(m.spot) };
                return;
            }
            (c.loose ??= new List<LooseHose>()).Add(
                new LooseHose {
                    man = h.man,
                    x = o.pos.x - V8.Sin(o.yaw) * 0.5,
                    z = o.pos.z - V8.Cos(o.yaw) * 0.5,
                    yaw = o.yaw + PEOPLE,
                    from = world.t,
                    wet = how != "back",
                }
            );
            if (how == "flung") Tell(world, c, "flung", h.man);
        }

        /// <summary>
        /// Before the officer acts: what the keys do with a nozzle in their hands. Fire opens it, use gives it back,
        /// and nothing else gets done with both hands full.
        /// </summary>
        public static PlayerInput HoldHose(World world, PlayerInput input)
        {
            var o = world.officer;
            var h = o.hose;
            if (h == null) return input;
            // Hit by something, or on the ground, or the water is off: it is out of their hands.
            if (!Working(world.fireCrew) || !o.alive || o.away == true || o.seated == true || o.hp < h.hp - 0.5)
            {
                LetGo(world, o, o.away == true ? "back" : "dropped");
                return input;
            }
            h.hp = o.hp;
            if (input.interact && !h.held && h.drag == null)
            {
                LetGo(world, o, "back");
                o.lastInteract = true;
                return input;
            }
            h.held = input.interact;
            if (input.fire || h.drag != null) h.on = true;
            else h.on = null;
            o.weapon = 0;
            var rest = new Shape15(input);
            return Js.Make(new PlayerInput(rest), o1 =>
            {
                if (h.drag != null) {
                    o1.move = new XZ { x = 0, z = 0 };
                }
                o1.sprint = false;
                o1.aim = false;
                o1.fire = false;
                o1.reload = false;
                o1.interact = false;
                o1.aid = false;
                o1.shove = false;
                o1.kick = false;
                o1.peek = false;
                o1.jump = false;
            });
        }

        /// <summary>For the hint bar.</summary>
        public static string HoseHint(World world)
        {
            var h = world.officer.hose;
            if (h == null) return HoseToTake(world) == null ? null : "F  Take the hose";
            if (h.drag != null) return "It has you!";
            if (h.load < 0.3) return "FIRE  Spray   C  Kneel, to hold it longer   F  Give it back";
            var n = Js.Round(h.load * 10);
            var bar = $"{"■".Repeat(n)}{"□".Repeat(10 - n)}";
            return h.load > 0.65 ? $"It's getting away from you! Let up!  {bar}" : $"It pulls  {bar}";
        }

        /// <summary>How an officer's nozzle points, and the water out of it. `load` shakes it about.</summary>
        internal static ILoose JetOf(World world, Officer o, HoseHold h)
        {
            var eye = Player.EyeOf(o);
            var t = world.t;
            var fight = NozzleFight(h.load, t);
            var yaw = h.drag != null ? h.drag.yaw + PEOPLE : o.yaw + PEOPLE + fight.yaw;
            var pitch = h.drag != null
                ? 0.35 + V8.Sin(t * 9) * 0.3
                : Math.Max(-1.2, Math.Min(1.2, o.pitch + 0.13 + fight.pitch));
            // People face the other way round from officers: right of the lens is this.
            var s = V8.Sin(yaw);
            var k = V8.Cos(yaw);
            var @out = NOZZLE.ahead * V8.Cos(o.pitch);
            return Water.JetFrom(
                new Vec3 {
                    x = eye.x + s * @out - k * NOZZLE.right,
                    y = Math.Max(0.2 + o.pos.y, eye.y - NOZZLE.down + NOZZLE.ahead * V8.Sin(o.pitch)),
                    z = eye.z + k * @out + s * NOZZLE.right,
                },
                yaw,
                pitch,
                HOSE.speed
            );
        }

        /// <summary>One tick of every hose that is not in a firefighter's hands. The water of the rest is `fireCrew.ts`'s.</summary>
        public static void UpdateHoses(World world, FireCrew c)
        {
            if (!Working(c))
            {
                c.loose = null;
                foreach (var o in world.officers.Each()) if (o.hose != null) LetGo(world, o, "back");
                return;
            }
            // The fun is over some time after the fire is.
            if (c.phase == "soak" && world.t - c.since > HOSE.encore)
            {
                foreach (var o in world.officers.Each())
                {
                    if (o.hose != null)
                    {
                        Tell(world, c, "mine", o.hose.man);
                        LetGo(world, o, "back");
                    }
                }
            }
            foreach (var o in world.officers.Each()) if (o.hose != null) Held(world, c, o, o.hose);
            foreach (var l in new List<LooseHose>(c.loose ?? new List<LooseHose>())) Whip(world, c, l);
            if (c.loose != null && c.loose.Count == 0) c.loose = null;
        }

        internal static void Held(World world, FireCrew c, Officer o, HoseHold h)
        {
            // It only reaches so far.
            var car = world.cars.Find(x => x.id == FireCrewRules.ENGINE);
            var from = car?.pos ?? c.@base;
            var d = V8.Hypot(o.pos.x - from.x, o.pos.z - from.z);
            if (d > HOSE.@long + 4)
            {
                LetGo(world, o, "dropped");
                return;
            }
            if (d > HOSE.@long)
            {
                o.pos.x = from.x + (o.pos.x - from.x) / d * HOSE.@long;
                o.pos.z = from.z + (o.pos.z - from.z) / d * HOSE.@long;
                FireCrewRules.Settle(world, o.pos);
            }
            // Nobody stands inside anybody: whoever helps hold it gives way as it comes back at them.
            foreach (var m in c.men.Each())
            {
                var x = m.pos.x - o.pos.x;
                var z = m.pos.z - o.pos.z;
                var near = V8.Hypot(x, z);
                if (m.gone || Js.Truthy(m.up) || !FireCrewRules.Up(m) || near >= ELBOW) continue;
                var k = near < 0.01 ? 1 : ELBOW / near;
                m.pos.x = o.pos.x + (near < 0.01 ? ELBOW : x * k);
                m.pos.z = o.pos.z + z * k;
                FireCrewRules.Settle(world, m.pos);
            }
            if (h.on != true)
            {
                h.load = Math.Max(0, h.load - Types.DT / HOSE.rest);
                return;
            }
            var was = h.load;
            h.load = Math.Min(1, h.load + Types.DT / (o.crouch ? HOSE.brace : HOSE.stand));
            if (was < 0.55 && h.load >= 0.55) Tell(world, c, "lean", h.man);
            var jet = JetOf(world, o, h);
            Spray(world, c, jet, h.man, o);
            var l = Js.Or(V8.Hypot(jet.vx, jet.vz), 1);
            var back = new XZ { x = -jet.vx / l, z = -jet.vz / l };
            if (h.drag != null)
            {
                h.drag.yaw += h.drag.dir * 2.4 * Types.DT;
                Move(world, o, V8.Sin(h.drag.yaw) * 4.4, V8.Cos(h.drag.yaw) * 4.4);
                if (world.t < h.drag.until) return;
                Flung(world, o, new XZ { x = V8.Sin(h.drag.yaw), z = V8.Cos(h.drag.yaw) });
                return;
            }
            var a = HOSE.push[0];
            var b = HOSE.push[1];
            var shove = (a + (b - a) * h.load * h.load) * (o.crouch ? 0.3 : 1);
            Move(world, o, back.x * shove, back.z * shove);
            if (h.load < 1) return;
            // It has them now. Over backwards at once, or across the road first.
            var roll = FireWaysRules.Dice(world, rng => new List<double> { rng.Next(), rng.Next() });
            if (roll[0] < 0.45)
            {
                Flung(world, o, back);
                return;
            }
            h.drag = new HoseHoldDrag {
                until = world.t + 1.1 + roll[1] * 0.7,
                yaw = V8.Atan2(back.x, back.z),
                dir = roll[1] < 0.5 ? 1 : -1,
            };
            world.events.Add(
                Js.Make(new SimEvent { t = world.t, type = "hose", phase = "drag", man = h.man }, o1 =>
                {
                    o1.Assign(OiOf(world, o));
                })
            );
        }

        internal static void Move(World world, Officer o, double vx, double vz)
        {
            o.pos.x += vx * Types.DT;
            o.pos.z += vz * Types.DT;
            FireCrewRules.Settle(world, o.pos);
        }

        internal static void Flung(World world, Officer o, XZ dir)
        {
            LetGo(world, o, "flung");
            var id = $"officer:{Js.Str(world.officers.IndexOf(o))}";
            var p = CarHit.OnFoot(world).Find(q => q.id == id);
            if (p != null) CarHit.BowlOver(world, p, dir, 7, "hose");
        }

        /// <summary>Nobody has hold of it: it thrashes round on the ground until one of them does.</summary>
        internal static void Whip(World world, FireCrew c, LooseHose l)
        {
            var s = world.t - l.from;
            var m = c.men.At(l.man);
            List<LooseHose> Drop() => c.loose = c.loose.FindAll(x => x != l);
            var wanted = c.fight == "hoses" || c.fight == "foam";
            if (s > HOSE.whips || s > 3 && !wanted)
            {
                Drop();
                return;
            }
            if (m != null
                && FireCrewRules.Up(m)
                && wanted
                && s > (l.wet ? HOSE.dare : 0.2)
                && V8.Hypot(m.pos.x - l.x, m.pos.z - l.z) < 1.1)
            {
                Drop();
                m.path = m.spot != null ? new List<Vec3> { new Vec3(m.spot) } : new List<Vec3>();
                return;
            }
            if (!l.wet) return;
            l.yaw += (V8.Sin(s * 3.1 + l.man) * 7 + V8.Sin(s * 7.3) * 5) * Types.DT;
            // It goes backwards, like anything with a jet on the front of it.
            var at = new Vec3 {
                x = l.x - V8.Sin(l.yaw) * 1.6 * Types.DT,
                y = 0,
                z = l.z - V8.Cos(l.yaw) * 1.6 * Types.DT,
            };
            FireCrewRules.Settle(world, at);
            l.x = at.x;
            l.z = at.z;
            var nose = new Vec3 { x = l.x, y = 0.35 + Math.Abs(V8.Sin(s * 8)) * 0.4, z = l.z };
            Spray(world, c, Water.JetFrom(nose, l.yaw, 0.5 + V8.Sin(s * 5) * 0.35, 9.5), l.man);
        }

        internal const double LIMP_TALL = 0.6;

        /// <summary>Water from a hose of ours: what it wets, whom it floors and whom it rolls along.</summary>
        internal static void Spray(World world, FireCrew c, ILoose jet, double man, Officer by = null)
        {
            var part1 = FireCrewRules.UntilWall(world, c, jet);
            var end = part1.end;
            var hit = part1.hit;
            var l = Js.Or(V8.Hypot(jet.vx, jet.vz), 1);
            var dir = new XZ { x = jet.vx / l, z = jet.vz / l };
            // The first one in its way takes it.
            OnFoot first = null;
            foreach (var p in CarHit.OnFoot(world))
            {
                if (p.kind == "officer" && world.officers.At(p.i) == by) continue;
                var near = Water.JetNear(jet, p.pos, FireCrewRules.TALL, end);
                if (near.d > 0.5 || near.t < 0.02) continue;
                end = near.t;
                hit = true;
                first = p;
            }
            var wet = c.doused ??= new Table<double?>();
            if (first != null && (wet[first.id] ?? 0) <= world.t)
            {
                var id = first.id;
                var at = new Vec3(first.pos);
                var e = new FireCrewRulesShape { t = world.t, type = "soaked", at = at, dir = new Vec3(dir) { y = 0 } };
                if (first.kind == "officer")
                {
                    world.events.Add(
                        Js.Make(new SimEvent(e), o2 =>
                        {
                            if (Js.Truthy(first.i)) {
                                o2.oi = first.i;
                            }
                        })
                    );
                }
                else if (first.kind == "fire") world.events.Add(new SimEvent(e) { man = first.i });
                if (first.kind == "suspect" && by != null) Combat.NoteForce(world, "hose");
                if (end < HOSE.floors)
                {
                    wet[id] = world.t + HOSE.spare;
                    CarHit.BowlOver(world, first, dir, 7 - end * 4, "hose");
                    var m = first.kind == "fire" ? c.men.At(first.i) : null;
                    if (m != null && by != null) TellHit(world, c, first.i);
                }
                else
                {
                    wet[id] = world.t + 0.8;
                    CarHit.Reel(world, id, dir, 2.6);
                    CarHit.Startle(world, first);
                }
            }
            // Whoever is down already goes along the road with it.
            var land = Water.JetAt(jet, end);
            void Limp(Ragdoll rd)
            {
                if (rd == null) return;
                var x = rd.pos[(int)(RagdollBody.P.pelvis * 3)];
                var z = rd.pos[(int)(RagdollBody.P.pelvis * 3 + 2)];
                var near = Water.JetNear(jet, new XZ { x = x, z = z }, LIMP_TALL, end);
                var d = Math.Min(near.d, V8.Hypot(land.x - x, land.z - z) - 0.4);
                if (d < 0.6 && near.t > 0.03)
                    RagdollForces.PushBody(rd, new Vec3 { x = dir.x, y = 0.22, z = dir.z }, 0.42);
            }
            foreach (var (id, b) in (world.bodies ?? new Table<Fallen>()).Entries())
                if (by == null || id != $"officer:{Js.Str(world.officers.IndexOf(by))}") Limp(b.rd);
            foreach (var d in new List<Driver> { world.driver, Js.Spread(world.extras) }) Limp(d.ragdoll);
            foreach (var a in world.critters?.list ?? new List<Critter>())
            {
                var id = $"critter:{Js.Str(a.id)}";
                if (!CrittersRules.Alive(a) || (wet[id] ?? 0) > world.t) continue;
                if (Math.Min(Water.JetNear(jet, a, 0.4, end).d, V8.Hypot(land.x - a.x, land.z - a.z)) > 0.6) continue;
                wet[id] = world.t + 1.5;
                CrittersRules.HurtCritter(world, a.id, "punch", new Vec3(dir) { y = 0.4 }, null, 0);
            }
            var dog = world.k9 != null && world.k9.down == null ? world.k9.dog.pos : null;
            if (dog != null && (wet["dog"] ?? 0) <= world.t && Water.JetNear(jet, dog, 0.6, end).d < 0.55)
            {
                wet["dog"] = world.t + HOSE.spare;
                K9Hurt.HurtDog(world, "punch", "body", new Vec3(dir) { y = 0.3 }, null, "officer", 0);
            }
            if (c.fight == "foam") FireWaysRules.FoamAt(world, land.x, land.z);
            // Straight through the flames counts too: people aim at what they see burning, not at the road under it.
            var lit = (world.fires ?? new List<Fire>()).Find(
                f => Fires.Burning(f)
                && Water.JetNear(jet, f, 0.5 + f.size, end).d < f.size * 0.7
            );
            var wets = lit ?? land;
            Fires.Douse(world, wets.x, wets.z, FireCrewRules.HOSE_COOL * Types.DT * (by != null ? 4 : 1));
            c.jets.Add(
                Js.Make(new FrameFireCrewJets(jet) { man = man, t = end }, o3 =>
                {
                    if (hit == true) {
                        o3.hit = hit;
                    }
                    if (by != null) {
                        o3.by = world.officers.IndexOf(by);
                    }
                })
            );
            if (c.said.Contains(-1)) return;
            c.said.Add(-1);
            world.events.Add(new SimEvent { t = world.t, type = "fireCrew", phase = "water" });
        }

        /// <summary>One of their own, on his back, because of the police.</summary>
        internal static void TellHit(World world, FireCrew c, double i)
        {
            if (FireWaysRules.Dice(world, rng => rng.Next()) < 0.5 && c.men.At(0) != null && FireCrewRules.Up(c.men[0]))
                FireCrewRules.Yell(world, c, 0, "police");
            else if (!FireCrewRules.Yell(world, c, i, "police")) FireCrewRules.Yell(world, c, i, null);
        }

        /// <summary>Where the man whose hose it is wants to be: at the elbow of whoever has it, or at the end that got away.</summary>
        public static HoseHoldRulesShape LentTo(World world, FireCrew c, double i)
        {
            var o = HolderOf(world, i);
            var m = c.men[(int)i];
            if (o != null)
            {
                var yaw = o.yaw + PEOPLE;
                // To the left of them and a bit behind, out of the picture's way and the water's.
                Vec3 At(double side) =>
                    new Vec3 {
                        x = o.pos.x + V8.Sin(yaw + side * 2.1) * 1.5,
                        y = 0,
                        z = o.pos.z + V8.Cos(yaw + side * 2.1) * 1.5,
                    };
                var a = At(1);
                var b = At(-1);
                var to = V8.Hypot(a.x - m.pos.x, a.z - m.pos.z) < V8.Hypot(b.x - m.pos.x, b.z - m.pos.z) + 0.4 ? a : b;
                return new HoseHoldRulesShape {
                    to = to,
                    face = EmsCrew.Towards(m.pos, o.pos),
                    near = 0.35,
                    act = o.hose.load > 0.5 ? "wave" : "stand",
                };
            }
            var l = LooseOf(c, i);
            if (l == null) return null;
            var to1 = new Vec3 { x = l.x, y = 0, z = l.z };
            var early = l.wet && world.t - l.from < HOSE.dare;
            return new HoseHoldRulesShape {
                to = to1,
                face = EmsCrew.Towards(m.pos, to1),
                near = early ? 2.6 : 0.5,
                act = early ? "panic" : "stand",
            };
        }

        internal static double Cm(double v) => Js.Round(v * 100) / 100;

        public static HoseFrameResult HoseFrame(World world, FireCrew c)
        {
            var held = world.officers.FlatMap(
                (o, oi) => o.hose != null
                    ? new List<HeldHose> {
                        new HeldHose {
                            man = o.hose.man,
                            x = Cm(o.pos.x),
                            z = Cm(o.pos.z),
                            yaw = Cm(o.yaw + PEOPLE),
                            oi = oi,
                            load = Cm(o.hose.load),
                            on = o.hose.on == true ? true : (bool?)null,
                        },
                    }
                    : new List<HeldHose>()
            );
            foreach (var l in c.loose ?? new List<LooseHose>())
                held.Add(
                    new HeldHose {
                        man = l.man,
                        x = Cm(l.x),
                        z = Cm(l.z),
                        yaw = Cm(l.yaw),
                        on = l.wet ? true : (bool?)null,
                    }
                );
            return held.Count != 0 ? new HoseFrameResult { held = held } : new HoseFrameResult();
        }
    }
}
