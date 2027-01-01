// From packages/sim/src/swarm.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Drone
    {
        public double id;
        public double kind;
        public double x;
        public double y;
        public double z;
        public double vx;
        public double vy;
        public double vz;
        public double hp;
        public string st;
        /// <summary>When this state started, and when it is up.</summary>
        public double at;
        public double until;
        /// <summary>Where it is off to.</summary>
        public double tx;
        public double ty;
        public double tz;
        /// <summary>What it is after: a target's number, or -1 - the officer's number.</summary>
        public double on;
        public double passes;
        public double dropAt;
    }

    public sealed partial class Swarm
    {
        public double rng;
        public double next;
        public string phase;
        /// <summary>When this phase started.</summary>
        public double at;
        /// <summary>The wave that is up, or the last one that was (0: none yet).</summary>
        public double n;
        public double of;
        public List<Drone> list;
        /// <summary>Still to come this wave, by kind, and how many of the wave are not dealt with yet.</summary>
        public List<double> waiting;
        public double left;
        public double spawnAt;
        public double gate;
        public double hp;
        /// <summary>How often each target has been hit.</summary>
        public List<double> hits;
        public double killed;
        public List<double> killedBy;
        public double divesAt;
        /// <summary>When each officer was last knocked about, and last took something from the crate.</summary>
        public List<double> hurtAt;
        public List<double> supplyAt;
        public bool? gens;
        public bool? deluge;
        public bool? unplug;
        /// <summary>When somebody set off to pull the plug.</summary>
        public double? walkAt;
    }

    public sealed partial class SwarmFrame
    {
        public string phase;
        public double at;
        public double n;
        public double of;
        public double left;
        public double hp;
        public List<double> hits;
        public List<double> list;
        /// <summary>Generators running, water on, unplugged.</summary>
        public bool? gens;
        public bool? deluge;
        public bool? unplug;
    }

    public static class SwarmRules
    {
        /// <summary>
        /// Drones after a building (`swarm` in an incident file). They come in waves: racers scream low over the
        /// officer's head, climb, hang for a moment with a red light on (the tell) and dive at a generator, a chiller, a
        /// water tank or the officer. Bombers hover over something and drop things on it, and the big one does both.
        ///
        /// Every drone flies itself into something in the end, so a wave is always over sooner or later, whether
        /// anybody shoots or not. What gets through comes off the building's uptime (`hp`). They roll their own dice.
        /// </summary>
        public const double RACER = 0;

        public const double BOMBER = 1;

        public const double BOSS = 2;

        public const double BOMB = 3;

        /// <summary>The states by number, as the picture gets them.</summary>
        public static readonly List<string> DRONE_STATES = new List<string> {
            "in",
            "pass",
            "out",
            "aim",
            "dive",
            "hover",
            "fall",
            "leave",
        };

        internal static readonly List<double> SPEED = new List<double> { 23, 9, 7, 0 };

        internal const double DIVE = 30;

        internal static readonly List<double> ACCEL = new List<double> { 60, 14, 9, 0 };

        internal static readonly List<double> HP = new List<double> { 1, 6, 34, 1 };

        /// <summary>What the building gets back once a wave is over.</summary>
        internal const double MEND = 8;

        /// <summary>Off the building's hundred when one gets through.</summary>
        internal static readonly List<double> COST = new List<double> { 3, 7, 12, 4 };

        /// <summary>The first wave takes its time, so there is somebody to point the green triangles at.</summary>
        internal const double FIRST_IN = 13;

        /// <summary>How long one hangs there with its light on before it dives (s).</summary>
        internal const double AIM_S = 0.85;

        /// <summary>The next wave comes by itself after this long, talk or no talk (s).</summary>
        internal const double TALK_S = 75;

        internal const double BREAK_S = 45;

        internal const double G = 13;

        internal const double BLAST = 4;

        internal const double HURT = 13;

        internal const double HURT_GAP = 3.5;

        internal const double FLAT_S = 1.8;

        internal const double CRATE_REACH = 2.6;

        /// <summary>With the water on they fly this much slower.</summary>
        internal const double WET = 0.7;

        /// <summary>It is a really long building (s).</summary>
        internal const double WALK_S = 11;

        internal static double Cm(double v) => Js.Round(v * 100) / 100;

        public static string DroneName(double kind) =>
            new List<string> { "RACER", "BOMBER", "HEAVY", "PACKAGE" }.At(kind) ?? "";

        /// <summary>Drones are up right now: nobody grades a round that is fired at the sky.</summary>
        public static bool SwarmUp(World w) => w.swarm?.phase == "wave" || Js.Truthy(w.swarm?.list.Count);

        public static void PlaceSwarm(World world)
        {
            var def = world.incident.swarm;
            if (def == null) return;
            world.swarm = new Swarm {
                rng = RngRules.CreateRng(Js.Ushr(Js.Xor32(world.seed, 0x5d20e5), 0)).State(),
                next = 0,
                phase = "open",
                at = 0,
                n = 0,
                of = def.waves.Count,
                list = new List<Drone>(),
                waiting = new List<double> { 0, 0, 0 },
                left = 0,
                spawnAt = 0,
                gate = 0,
                hp = 100,
                hits = def.targets.ConvertAll(_1 => 0d),
                killed = 0,
                killedBy = new List<double>(),
                divesAt = 0,
                hurtAt = new List<double>(),
                supplyAt = new List<double>(),
            };
        }

        internal static bool Has(World w, string f) => w.mission.flags.Contains(f);

        /// <summary>Takes a flag down again, so the script can put it up another time.</summary>
        internal static bool Take(World w, string f)
        {
            double i = w.mission.flags.IndexOf(f);
            if (i < 0) return false;
            w.mission.flags.Splice(i, 1);
            return true;
        }

        internal static bool Fair(Officer o) => o.alive && o.away != true && o.ai == null;

        internal static void Go(Drone c, string st, double t, double dur = 99)
        {
            c.st = st;
            c.at = t;
            c.until = t + dur;
        }

        internal static void AimAt(Drone c, double x, double y, double z)
        {
            c.tx = x;
            c.ty = y;
            c.tz = z;
        }

        internal static void StartWave(World world, Swarm k)
        {
            var def = world.incident.swarm;
            var wave = def.waves[(int)k.n];
            // More players, more drones.
            var crowd = 1 + 0.5 * (world.officers.FindAll(o => o.ai == null && o.away != true).Count - 1);
            double Many(double n = 0) => Js.Round(n * crowd);
            k.n += 1;
            k.phase = "wave";
            k.at = world.t;
            k.waiting = new List<double> { Many(wave.racer), Many(wave.bomber ?? 0), wave.boss ?? 0 };
            k.left = k.waiting[0] + k.waiting[1] + k.waiting[2];
            k.spawnAt = world.t + (k.n > 1 ? 0.6 : 0);
            k.gate = 0;
            k.divesAt = world.t + (k.n > 1 ? 4 : 11);
            StopCar.Raise(world, "swarmOn");
            Take(world, "ready");
            world.events.Add(new SimEvent { t = world.t, type = "swarmWave", n = k.n, of = k.of, left = k.left });
        }

        internal static void Spawn(World world, Swarm k, Rng rng)
        {
            var def = world.incident.swarm;
            var wave = def.waves[(int)(k.n - 1)];
            if (world.t < k.spawnAt || !(Js.Truthy(k.waiting[0]) || Js.Truthy(k.waiting[1]) || Js.Truthy(k.waiting[2])))
                return;
            double up = k.list.FindAll(c => c.st != "fall" && c.kind != BOMB).Count;
            var gate = def.from[(int)wave.from[(int)(k.gate % wave.from.Count)]];
            var first = k.n == 1 && !Js.Truthy(k.gate);
            var room = Math.Min(wave.up - up, first ? 6 : 4);
            if (room <= 0) return;
            var far = Js.Or(V8.Hypot(gate.x, gate.z), 1);
            // Side by side, square to the way in.
            var sx = -gate.z / far;
            var sz = gate.x / far;
            double i = 0;
            foreach (var kind in new List<double> { BOSS, BOMBER, RACER })
            {
                while (room > 0
                && k.waiting[(int)kind] > 0
                && !(kind == BOMBER
                && i > 0))
                {
                    var wide = (Js.Truthy(i % 2) ? 1 : -1) * Math.Ceiling(i / 2) * 5.5;
                    var c = new Drone {
                        id = k.next++,
                        kind = kind,
                        x = gate.x + sx * wide,
                        y = 15 + rng.Range(-3, 5) + (Js.Truthy(kind) ? 3 : 0),
                        z = gate.z + sz * wide,
                        vx = -gate.x / far * 8,
                        vy = 0,
                        vz = -gate.z / far * 8,
                        hp = HP[(int)kind],
                        st = "in",
                        at = world.t,
                        until = world.t + 30,
                        tx = 0,
                        ty = 0,
                        tz = 0,
                        on = 0,
                        passes = 0,
                        dropAt = 0,
                    };
                    AimAt(c, c.x * 0.3, Js.Truthy(kind) ? 13 : 11 + rng.Range(-2, 3), c.z * 0.3);
                    k.list.Add(c);
                    k.waiting[(int)kind] -= 1;
                    room--;
                    i++;
                }
            }
            k.gate++;
            k.spawnAt = world.t + (k.n == 1 ? 5 : 2.6);
        }

        /// <summary>Low over somebody's head, or across the middle when nobody is up.</summary>
        internal static void OverHead(World world, Swarm k, Rng rng, Drone c)
        {
            var all = world.officers.FindAll(Fair);
            var o = all.Count != 0 ? rng.Pick(all) : world.officers[0];
            c.passes += 1;
            AimAt(c, o.pos.x + rng.Range(-2.6, 2.6), o.pos.y + rng.Range(2.7, 4.6), o.pos.z + rng.Range(-2.6, 2.6));
            Go(c, "pass", world.t, 7);
        }

        /// <summary>Up on the spot with its light on: this is the one that is about to go for something.</summary>
        internal static void Pick(World world, Swarm k, Rng rng, Drone c)
        {
            var def = world.incident.swarm;
            var cops = world.officers.FlatMap(
                (o, i) => Fair(o) && world.t - (k.hurtAt.At(i) ?? -99) > 9 ? new List<double> { i } : new List<double>()
            );
            var other = k.list.Exists(x => x != c && x.on < 0 && (x.st == "aim" || x.st == "dive"));
            if (c.kind == RACER && k.n > 1 && cops.Count != 0 && !other && rng.Next() < 0.3) c.on = -1 - rng.Pick(cops);
            else
            {
                // Whatever has been hit least, more or less.
                var least = Js.Min(k.hits);
                c.on = rng.Pick(def.targets.Map((_, i) => i).FindAll(i => k.hits[(int)i] <= least + 1));
            }
            k.divesAt = world.t + Math.Max(0.5, 2.6 - k.n * 0.4) * rng.Range(0.7, 1.4);
            Go(c, "aim", world.t, AIM_S);
        }

        internal static Vec3 Spot(World world, double on)
        {
            if (on >= 0) return world.incident.swarm.targets[(int)on].at;
            var o = world.officers.At(-1 - on) ?? world.officers[0];
            return new Vec3 { x = o.pos.x, y = o.pos.y + 1, z = o.pos.z };
        }

        /// <summary>Out past the edge the way it was going, up, and round for another go.</summary>
        internal static void Outside(Drone c, Rng rng, double t)
        {
            var v = Js.Or(V8.Hypot(c.vx, c.vz), 1);
            var a = rng.Range(-0.5, 0.5);
            var ux = c.vx / v;
            var uz = c.vz / v;
            var r = rng.Range(30, 44);
            AimAt(
                c,
                c.x * 0.3 + (ux * V8.Cos(a) - uz * V8.Sin(a)) * r,
                rng.Range(9, 15),
                c.z * 0.3 + (uz * V8.Cos(a) + ux * V8.Sin(a)) * r
            );
            Go(c, "out", t, 4);
        }

        /// <summary>Gone: nothing of it is left in the air.</summary>
        internal static void Lose(Swarm k, Drone c)
        {
            k.list.Splice(k.list.IndexOf(c), 1);
        }

        internal static void Boom(World world, Swarm k, Drone c, string what, string target = null)
        {
            world.events.Add(
                new SimEvent {
                    t = world.t,
                    type = "swarmBoom",
                    at = new Vec3 { x = Cm(c.x), y = Cm(c.y), z = Cm(c.z) },
                    what = what,
                    kind = c.kind,
                    hp = k.hp,
                    target = Js.Truthy(target) ? target : null,
                }
            );
        }

        /// <summary>Everybody close to where it went off is knocked flat, and up again in a moment.</summary>
        internal static void Shake(World world, Swarm k, Drone c, double reach)
        {
            world.officers.ForAll(
                (o, i) =>
                {
                    if (!o.alive || o.away == true || o.seated == true) return;
                    var d = V8.Hypot(o.pos.x - c.x, o.pos.y + 0.9 - c.y, o.pos.z - c.z);
                    if (d > reach || world.t - (k.hurtAt.At(i) ?? -99) < HURT_GAP) return;
                    k.hurtAt.Put(i, world.t);
                    o.hp -= HURT * (1 - 0.5 * d / reach);
                    world.events.Add(
                        new SimEvent {
                            t = world.t,
                            type = "swarmHurt",
                            hp = o.hp,
                            at = new XZ { x = Cm(c.x), z = Cm(c.z) },
                            oi = i > 0 ? i : (double?)null,
                        }
                    );
                    var from = new Vec3 { x = c.x, y = c.y, z = c.z };
                    if (o.hp <= 0) OfficerDown.OfficerFalls(world, o, from);
                    else if (d < reach * 0.75) OfficerDown.OfficerFalls(world, o, from, FLAT_S);
                }
            );
        }

        /// <summary>It got where it was going.</summary>
        internal static void Land(World world, Swarm k, Drone c)
        {
            var def = world.incident.swarm;
            // Whatever is right there takes it, meant or not.
            double hit = -1;
            var best = c.kind == BOMB ? 3.4 : 2.6;
            def.targets.ForAll(
                (t, i) =>
                {
                    var d = V8.Hypot(t.at.x - c.x, (t.at.y - c.y) * 0.6, t.at.z - c.z);
                    if (d < best) (best, hit) = (d, i);
                }
            );
            if (hit >= 0)
            {
                k.hits[(int)hit] += 1;
                k.hp = Math.Max(0, k.hp - COST[(int)c.kind]);
            }
            var t1 = def.targets.At(hit);
            Boom(world, k, c, t1 != null ? t1.kind : c.on < 0 && c.kind != BOMB ? "officer" : "ground", t1?.id);
            if (c.kind != BOMB) k.left -= 1;
            Lose(k, c);
            Shake(world, k, c, c.kind == BOSS ? 6 : 2.4);
        }

        /// <summary>Somebody hit one.</summary>
        public static void HurtDrone(
            World world,
            double id,
            Vec3 dir,
            Vec3 p = null,
            double dmg = 1,
            double? oiGiven = null
        )
        {
            double oi = oiGiven ?? Math.Max(0d, world.officers.IndexOf(world.officer));
            var k = world.swarm;
            var c = k?.list.Find(x => x.id == id);
            if (k == null || c == null) return;
            var was = c.st == "fall";
            c.hp -= dmg;
            var dead = !was && c.hp <= 0;
            world.events.Add(
                new SimEvent {
                    t = world.t,
                    type = "swarmHit",
                    drone = id,
                    kind = c.kind,
                    dead = dead,
                    p = p ?? new Vec3 { x = c.x, y = c.y, z = c.z },
                    dir = new Vec3 { x = dir.x, y = dir.y, z = dir.z },
                    oi = oi > 0 ? oi : (double?)null,
                }
            );
            c.vx += dir.x * (c.kind == RACER ? 6 : 1.5);
            c.vz += dir.z * (c.kind == RACER ? 6 : 1.5);
            if (!dead) return;
            if (c.kind != BOMB)
            {
                k.killed += 1;
                k.killedBy.Put(oi, (k.killedBy.At(oi) ?? 0) + 1);
                k.left -= 1;
            }
            // Some go off where they are and take their friends with them; the rest come down in a spin.
            if (c.kind == BOMB || c.kind != BOSS && c.id % 3 == 0)
            {
                Burst(world, k, c, dir, oi);
                return;
            }
            Go(c, "fall", world.t, 12);
            c.vy = Math.Min(c.vy, 0) + (c.kind == RACER ? 3 : 0);
        }

        internal static void Burst(World world, Swarm k, Drone c, Vec3 dir, double oi)
        {
            Boom(world, k, c, "air");
            Lose(k, c);
            var near = k.list.FindAll(x => x.st != "fall" && V8.Hypot(x.x - c.x, x.y - c.y, x.z - c.z) < BLAST);
            foreach (var x in near.Each()) if (k.list.Contains(x)) HurtDrone(world, x.id, dir, null, 2, oi);
        }

        /// <summary>The first box of the level this point is in, or just over.</summary>
        internal static double Under(World world, Drone c, double room)
        {
            double top = -99;
            foreach (var b in world.level.colliders)
                if (Math.Abs(c.x - b.center.x) < b.half.x + room
                    && Math.Abs(c.z - b.center.z) < b.half.z + room
                    && c.y > b.center.y - b.half.y - room)
                    top = Math.Max(top, b.center.y + b.half.y);
            return top;
        }

        /// <summary>One step toward where it is off to.</summary>
        internal static double Fly(World world, Swarm k, Drone c, double speed, double accel)
        {
            var dx = c.tx - c.x;
            var dy = c.ty - c.y;
            var dz = c.tz - c.z;
            var d = Js.Or(V8.Hypot(dx, dy, dz), 1);
            (dx, dy, dz) = (dx / d, dy / d, dz / d);
            if (c.st != "dive")
            {
                // They never fly quite straight.
                var s = V8.Sin(world.t * (2.6 + c.id % 5 * 0.4) + c.id * 2.1) * (Js.Truthy(c.kind) ? 0.1 : 0.34);
                (dx, dz) = (dx - dz * s, dz + dx * s);
                dy += V8.Sin(world.t * 3.1 + c.id) * 0.08;
                // Over the top of anything in the way.
                var top = Under(world, c, 1.4);
                if (c.y < top + 1.2) dy = Math.Max(dy, 0.9);
            }
            // Not through each other.
            foreach (var o in k.list)
            {
                if (o == c || o.kind == BOMB || o.st == "fall") continue;
                var ox = c.x - o.x;
                var oy = c.y - o.y;
                var oz = c.z - o.z;
                var gap = V8.Hypot(ox, oy, oz);
                var want = 1.2 + SwarmShape.DRONE_SIZE[(int)c.kind] + SwarmShape.DRONE_SIZE[(int)o.kind];
                if (gap < want && gap > 0.01)
                {
                    var push = (want - gap) / want / gap;
                    dx += ox * push;
                    dy += oy * push;
                    dz += oz * push;
                }
            }
            var v = c.st == "aim" || c.st == "hover" ? Math.Min(speed, d * 2.5) : speed;
            var ax = dx * v - c.vx;
            var ay = dy * v - c.vy;
            var az = dz * v - c.vz;
            var a = Js.Or(V8.Hypot(ax, ay, az), 1);
            var f = Math.Min(1, accel * Types.DT / a);
            c.vx += ax * f;
            c.vy += ay * f;
            c.vz += az * f;
            c.x += c.vx * Types.DT;
            c.y += c.vy * Types.DT;
            c.z += c.vz * Types.DT;
            if (c.st != "dive")
            {
                var top = Under(world, c, 0.3);
                if (c.y < top + 0.5) c.y = top + 0.5;
                if (c.y < 1.9 && SharedTerrain.HeightAt(world.level, c.x, c.z) == 0) c.y = 1.9;
            }
            return V8.Hypot(c.tx - c.x, c.ty - c.y, c.tz - c.z);
        }

        internal static void Think(World world, Swarm k, Rng rng, Drone c)
        {
            var t = world.t;
            var wet = k.deluge == true ? WET : 1;
            var speed = SPEED[(int)c.kind] * wet;
            var accel = ACCEL[(int)c.kind];
            if (c.st == "fall" || c.kind == BOMB)
            {
                c.vy -= G * Types.DT;
                c.x += c.vx * Types.DT;
                c.y += c.vy * Types.DT;
                c.z += c.vz * Types.DT;
                if (c.y > Math.Max(Under(world, c, 0), SharedTerrain.HeightAt(world.level, c.x, c.z)) + 0.15
                    && t < c.until)
                    return;
                if (c.kind == BOMB)
                {
                    Land(world, k, c);
                    return;
                }
                Boom(world, k, c, "scrap");
                Lose(k, c);
                if (c.kind == BOSS) Shake(world, k, c, 5);
                return;
            }
            if (c.st == "leave")
            {
                Fly(world, k, c, speed, accel);
                if (t > c.until) Lose(k, c);
                return;
            }
            if (c.st == "in")
            {
                var slow = k.n == 1 && c.id < 6 && t < k.at + 9 ? FIRST_IN : speed;
                if (Fly(world, k, c, slow, accel) > 5) return;
                if (c.kind == RACER)
                {
                    OverHead(world, k, rng, c);
                    return;
                }
                Pick(world, k, rng, c);
                c.dropAt = t + 3;
                Go(c, "hover", t, c.kind == BOSS ? 44 : 22);
                return;
            }
            if (c.st == "pass")
            {
                if (Fly(world, k, c, speed, accel) > 2.2 && t < c.until) return;
                Outside(c, rng, t);
                return;
            }
            if (c.st == "out")
            {
                if (Fly(world, k, c, speed, accel) > 5 && t < c.until) return;
                if (t >= k.divesAt || c.passes > 4)
                {
                    Pick(world, k, rng, c);
                    var p = Spot(world, c.on);
                    var far = Js.Or(V8.Hypot(c.x - p.x, c.z - p.z), 1);
                    AimAt(c, p.x + (c.x - p.x) / far * 17, Math.Max(12, p.y + 7), p.z + (c.z - p.z) / far * 17);
                    Go(c, "aim", t, 2.2);
                    return;
                }
                OverHead(world, k, rng, c);
                return;
            }
            if (c.st == "aim")
            {
                var near = Fly(world, k, c, speed, accel);
                // It has to be there before it starts to hang there.
                if (near > 4 && t < c.until) return;
                if (near <= 4 && c.passes >= 0)
                {
                    c.passes = -1;
                    Go(c, "aim", t, AIM_S);
                    return;
                }
                if (t < c.until) return;
                var p = Spot(world, c.on);
                AimAt(c, p.x, p.y, p.z);
                Go(c, "dive", t, 5);
                return;
            }
            if (c.st == "hover")
            {
                var p = Spot(world, c.on);
                AimAt(c, p.x, Math.Max(11, p.y + 6.5), p.z);
                var near = Fly(world, k, c, speed, accel);
                if (t > c.until)
                {
                    AimAt(c, p.x, p.y, p.z);
                    Go(c, "dive", t, 6);
                    return;
                }
                if (t < c.dropAt || V8.Hypot(c.tx - c.x, c.tz - c.z) > 2 || near > 5) return;
                c.dropAt = t + (c.kind == BOSS ? 3.4 : 4.2);
                k.list.Add(
                    new Drone(c) {
                        id = k.next++,
                        kind = BOMB,
                        y = c.y - SwarmShape.DRONE_SIZE[(int)c.kind],
                        vx = 0,
                        vy = -1,
                        vz = 0,
                        hp = 1,
                        at = t,
                        until = t + 8,
                    }
                );
                // On to the next thing.
                double n = world.incident.swarm.targets.Count;
                c.on = Math.Floor(rng.Next() * n) % n;
                return;
            }
            // Down it goes. It can still follow somebody running, but not in the last moment: stepping aside works.
            var o = c.on < 0 ? world.officers.At(-1 - c.on) : null;
            if (o != null && Fair(o) && V8.Hypot(o.pos.x - c.x, o.pos.z - c.z) > 13)
            {
                var p = Spot(world, c.on);
                AimAt(c, p.x, p.y, p.z);
            }
            var near1 = Fly(world, k, c, (Js.Truthy(c.kind) ? speed * 1.8 : DIVE) * wet, Js.Truthy(c.kind) ? 24 : 75);
            var floor = Math.Max(Under(world, c, 0), SharedTerrain.HeightAt(world.level, c.x, c.z));
            if (near1 < 1.1 || c.y < floor + 0.35 || t > c.until) Land(world, k, c);
        }

        /// <summary>At the ammo crate, and for everybody between waves: full pockets, and a bandage.</summary>
        internal static bool Fill(World world, Swarm k, Officer o, double i, double heal)
        {
            var eq = world.equipment;
            var gun = o.longGun != null ? LongGuns.FreshGun(o.longGun.id, eq) : null;
            var needs = o.mags < eq.pistol.mags || gun != null && o.longGun.spare < gun.spare || heal > 0 && o.hp < 100;
            if (!needs) return false;
            o.mags = Math.Max(o.mags, eq.pistol.mags);
            if (gun != null) o.longGun.spare = Math.Max(o.longGun.spare, gun.spare);
            var sore = heal > 0 && o.hp < 100;
            if (sore) o.hp = Math.Min(100, o.hp + heal);
            world.events.Add(
                new SimEvent {
                    t = world.t,
                    type = "swarmSupply",
                    heal = sore ? true : (bool?)null,
                    oi = i > 0 ? i : (double?)null,
                }
            );
            return true;
        }

        internal static void Arm(World world, string id)
        {
            foreach (var o in world.officers.Each())
            {
                if (o.ai != null || o.away == true) continue;
                o.longGun = LongGuns.FreshGun(id, world.equipment);
                if (o.alive) o.weapon = 4;
                o.reloadUntil = 0;
            }
        }

        /// <summary>What the script asked for since the last tick.</summary>
        internal static void Orders(World world, Swarm k)
        {
            if (Take(world, "giveRifle")) Arm(world, "rifle");
            if (Take(world, "giveShotgun")) Arm(world, "shotgun");
            if (k.gens != true && (Has(world, "gens") || Has(world, "townPower")))
            {
                k.gens = true;
                k.hp = Math.Min(100, k.hp + (Has(world, "townPower") ? 30 : 15));
            }
            if (k.walkAt == null && Has(world, "unplug")) k.walkAt = world.t;
            if (k.deluge != true && Has(world, "deluge")) k.deluge = true;
            if (k.deluge == true && !Has(world, "deluge")) k.deluge = null;
        }

        /// <summary>Half of them forget what they were doing.</summary>
        internal static void Unplug(World world, Swarm k)
        {
            k.unplug = true;
            var some = k.list.FindAll(c => c.kind == RACER && c.st != "fall");
            var gone = Math.Ceiling(k.waiting[0] / 2);
            k.waiting[0] -= gone;
            k.left -= gone + some.Count;
            foreach (var c in some.Each())
            {
                Go(c, "fall", world.t, 12);
                c.vy = 2 + c.id % 3;
            }
            world.events.Add(new SimEvent { t = world.t, type = "swarmUnplug", n = some.Count + gone });
        }

        public static void UpdateSwarm(World world)
        {
            var k = world.swarm;
            var def = world.incident.swarm;
            if (k == null || def == null) return;
            var t = world.t;
            var rng = RngRules.CreateRng(0);
            rng.SetState(k.rng);
            Orders(world, k);
            void Next(string phase)
            {
                k.phase = phase;
                k.at = t;
            }
            if (k.phase == "open" && t >= def.open)
            {
                Next("talk");
                StopCar.Raise(world, "arrived");
            }
            else if (k.phase == "talk" || k.phase == "break")
            {
                if (Take(world, "ready") || t - k.at > (k.phase == "talk" ? TALK_S : BREAK_S)) StartWave(world, k);
            }
            else if (k.phase == "wave")
            {
                if (k.walkAt != null && k.unplug != true && k.n == k.of && t > Math.Max(k.walkAt.Value, k.at) + WALK_S)
                    Unplug(world, k);
                Spawn(world, k, rng);
            }
            foreach (var c in new List<Drone>(k.list)) if (k.list.Contains(c)) Think(world, k, rng, c);
            var crate = Points.PointAt(world, "ammoCrate");
            if (crate != null && k.phase != "open")
            {
                world.officers.ForAll(
                    (o, i) =>
                    {
                        if (!Fair(o) || t < (k.supplyAt.At(i) ?? 0)) return;
                        if (V8.Hypot(o.pos.x - crate.x, o.pos.z - crate.z) > CRATE_REACH) return;
                        if (Fill(world, k, o, i, 6)) k.supplyAt.Put(i, t + 1.2);
                    }
                );
            }
            if (k.phase == "wave" && k.hp <= 0)
            {
                Next("down");
                Take(world, "swarmOn");
                foreach (var c in k.list.Each())
                {
                    if (c.st == "fall" || c.kind == BOMB) continue;
                    // They got what they came for.
                    AimAt(c, c.x * 5, 40, c.z * 5 - 60);
                    Go(c, "leave", t, 7);
                }
                StopCar.Raise(world, "dataDown");
                world.events.Add(new SimEvent { t = t, type = "swarmEnd", held = false, killed = k.killed, hp = 0 });
            }
            else if (k.phase == "wave" && k.left <= 0 && !k.list.Exists(c => c.kind == BOMB))
            {
                Take(world, "swarmOn");
                Take(world, "deluge");
                // Said after the wave had already come by itself: it must not start the next one too.
                Take(world, "ready");
                k.deluge = null;
                k.hp = Math.Min(100, k.hp + MEND);
                StopCar.Raise(world, $"clear{Js.Str(k.n)}");
                world.events.Add(new SimEvent { t = t, type = "swarmClear", n = k.n });
                world.officers.ForAll(
                    (o, i) =>
                    {
                        if (Fair(o)) Fill(world, k, o, i, 35);
                    }
                );
                var over = k.n >= k.of;
                Next(over ? "done" : "break");
                if (over)
                {
                    StopCar.Raise(world, "swarmDone");
                    world.events.Add(
                        new SimEvent { t = t, type = "swarmEnd", held = true, killed = k.killed, hp = k.hp }
                    );
                }
            }
            k.rng = rng.State();
        }

        public static List<object> SwarmHash(Swarm k) =>
            Js.Laid(new List<object> {
                k.rng,
                k.phase,
                k.n,
                k.left,
                k.hp,
                k.killed,
                Js.Spread(k.list.FlatMap(c => new List<object> { c.id, c.st, c.x, c.y, c.z, c.hp })),
            });

        /// <summary>Each drone in the picture: id, kind, x, y, z, its speed three ways, what it is doing, and what it is after.</summary>
        public const double SWARM_STRIDE = 10;

        public static SwarmFrame SwarmFrame(Swarm k)
        {
            return new SwarmFrame {
                phase = k.phase,
                at = k.at,
                n = k.n,
                of = k.of,
                left = k.left,
                hp = k.hp,
                hits = new List<double>(k.hits),
                list = k.list.FlatMap(
                    c => new List<double> {
                        c.id,
                        c.kind,
                        Cm(c.x),
                        Cm(c.y),
                        Cm(c.z),
                        Cm(c.vx),
                        Cm(c.vy),
                        Cm(c.vz),
                        DRONE_STATES.IndexOf(c.st),
                        c.on,
                    }
                ),
                gens = k.gens == true ? true : (bool?)null,
                deluge = k.deluge == true ? true : (bool?)null,
                unplug = k.unplug == true ? true : (bool?)null,
            };
        }

        /// <summary>Between two frames: everything that is in both glides from one to the other.</summary>
        public static SwarmFrame SwarmBetween(SwarmFrame a, SwarmFrame b, double u)
        {
            if (b == null || u <= 0 || a.list.Count == 0) return a;
            var list = a.list.Slice();
            var N = SWARM_STRIDE;
            for (double i = 0, j = 0; i < list.Count; i += N)
            {
                while (j < b.list.Count && b.list[(int)j] < list[(int)i]) j += N;
                if (b.list.At(j) != list.At(i)) continue;
                for (int q = 2; q < 8; q++) list[(int)(i + q)] += (b.list[(int)(j + q)] - a.list[(int)(i + q)]) * u;
            }
            return new SwarmFrame(a) { list = list };
        }
    }
}
