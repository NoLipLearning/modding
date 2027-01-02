// From packages/sim/src/tumble.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Domino
    {
        public double most;
        /// <summary>How long after the first the last can go (s).</summary>
        public double secs;
        /// <summary>How near (m), and how fast somebody has to come (m/s).</summary>
        public double reach;
        /// <summary>Stumbling, arms going round: a little further.</summary>
        public double arms;
        public double fast;
        /// <summary>Only on the way down, this long (s).</summary>
        public double falling;
    }

    public sealed partial class Mover
    {
        public string id;
        public double x;
        public double z;
        public double vx;
        public double vz;
        public double r;
    }

    public static class Tumble
    {
        /// <summary>
        /// One shove drops a crowd (Eric's yes, Dec 25): whoever goes over takes the ones standing right behind them
        /// along, six at the most. The people being dealt with (suspects) and the officers are only knocked off balance:
        /// nobody loses a call to a falling bystander. In a horde round it would be a cheat, so there it does nothing.
        /// </summary>
        public static readonly Domino DOMINO = new Domino {
            most = 6,
            secs = 4,
            reach = 0.5,
            arms = 0.65,
            fast = 0.9,
            falling = 0.9,
        };

        internal static readonly double H = RagdollBody.TICK / RagdollBody.SUBSTEPS;

        internal static string KindOf(string id) => id.Starts("suspect") ? "driver" : id;

        internal static void Falling(World world, string id, Ragdoll rd, List<Mover> @out)
        {
            if (rd.brace == null || world.t - rd.brace.Value > DOMINO.falling) return;
            foreach (var i in new List<double> { RagdollBody.P.neck, RagdollBody.P.pelvis })
            {
                var o = i * 3;
                var x = rd.pos[(int)o];
                var y = rd.pos[(int)(o + 1)];
                var z = rd.pos[(int)(o + 2)];
                // Already on the ground: they roll against somebody's shins.
                if (y - SharedTerrain.HeightAt(world.level, x, z) < 0.22) continue;
                @out.Add(
                    new Mover {
                        id = id,
                        x = x,
                        z = z,
                        vx = (x - rd.prev[(int)o]) / H,
                        vz = (z - rd.prev[(int)(o + 2)]) / H,
                        r = DOMINO.reach,
                    }
                );
            }
        }

        /// <summary>One tick, after every body and every stumble has moved.</summary>
        public static void StepTumble(World world)
        {
            Mayhem.Bodies(world);
            AgainDown(world);
            if (Protest.StaysDown(world) || world.bodies == null && world.reels == null && world.driver.ragdoll == null)
                return;
            var movers = new List<Mover>();
            foreach (var (id, b) in (world.bodies ?? new Table<Fallen>()).Entries()) Falling(world, id, b.rd, movers);
            new List<Driver> { world.driver, Js.Spread(world.extras) }.ForAll(
                (d, i) =>
                {
                    if (d.ragdoll != null) Falling(world, $"suspect:{Js.Str(i)}", d.ragdoll, movers);
                }
            );
            List<OnFoot> up = null;
            // Sent stumbling by a shove, not yet over.
            foreach (var (id, r) in (world.reels ?? new Table<Reel>()).Entries())
            {
                if (r.blind == null && world.t >= r.at && V8.Hypot(r.vx, r.vz) > 1.2)
                {
                    var p = (up ??= CarHit.OnFoot(world)).Find(q => q.id == id);
                    if (p != null)
                        movers.Add(
                            new Mover { id = id, x = p.pos.x, z = p.pos.z, vx = r.vx, vz = r.vz, r = DOMINO.arms }
                        );
                }
            }
            // (Everybody lies still or only staggers a little: nobody to look for.)
            if (!movers.Exists(m => V8.Hypot(m.vx, m.vz) >= DOMINO.fast)) return;
            up ??= CarHit.OnFoot(world);
            var over = new JsSet<string>();
            foreach (var m in movers.Each())
            {
                var v = V8.Hypot(m.vx, m.vz);
                if (v < DOMINO.fast) continue;
                var dir = new XZ { x = m.vx / v, z = m.vz / v };
                foreach (var p in up.Each())
                {
                    if (p.id == m.id || over.Has(p.id) || KindOf(p.id) == KindOf(m.id)) continue;
                    var dx = p.pos.x - m.x;
                    var dz = p.pos.z - m.z;
                    var l = V8.Hypot(dx, dz);
                    // In their way, not beside or behind them.
                    if (l > m.r || dx * dir.x + dz * dir.z < l * 0.4) continue;
                    if (!Into(world, p, dir, v)) continue;
                    over.Add(p.id);
                    // Whoever was only stumbling goes down with them.
                    var first = up.Find(q => q.id == m.id);
                    if (first != null && Soft(first) && !over.Has(first.id) && world.reels?[first.id] != null)
                    {
                        HandsOn.KnockOver(world, first, dir, 1.6);
                        over.Add(first.id);
                    }
                }
            }
        }

        /// <summary>Somebody who may be knocked over by a bystander.</summary>
        internal static bool Soft(OnFoot p) => p.kind != "suspect" && p.kind != "officer";

        internal static bool Into(World world, OnFoot p, XZ dir, double v)
        {
            if ((world.reels?[p.id]?.until ?? -1) > world.t && !Soft(p)) return false;
            if (!Soft(p))
            {
                CarHit.Reel(world, p.id, dir, 1.3);
                CarHit.Startle(world, p);
                return true;
            }
            // The first counts as well.
            var run = world.domino != null
            && world.t < world.domino.until
                ? world.domino
                : new WorldDomino { n = 1, until = world.t + DOMINO.secs };
            if (run.n >= DOMINO.most) return false;
            world.domino = new WorldDomino(run) { n = run.n + 1 };
            // Never dead straight back: a row of them ends up in a heap, not in a line.
            var lean = (Js.Truthy(run.n % 2) ? 1 : -1) * 0.22;
            HandsOn.KnockOver(
                world,
                p,
                new XZ { x = dir.x + dir.z * lean, z = dir.z - dir.x * lean },
                Math.Min(2.6, Math.Max(1.9, v))
            );
            return true;
        }

        /// <summary>Nearly up, and there they go again: back onto the seat of their pants.</summary>
        internal static void AgainDown(World world)
        {
            foreach (var (id, r) in (world.reels ?? new Table<Reel>()).Entries())
            {
                if (r.again != true || world.t < r.until - r.secs * 0.45) continue;
                r.again = null;
                var p = CarHit.OnFoot(world).Find(q => q.id == id);
                var v = Js.Or(V8.Hypot(r.vx, r.vz), 1);
                if (p != null && Soft(p)) HandsOn.KnockOver(world, p, new XZ { x = r.vx / v, z = r.vz / v }, 1.1);
            }
        }
    }
}
