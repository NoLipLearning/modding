// From packages/sim/src/crowd.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Reaction
    {
        public bool? indirect;
        /// <summary>A nearby friend broke the initial freeze. Follow after a short beat.</summary>
        public bool? followFriend;
        /// <summary>What set it off, so they can say something about it (see `streetTalk.ts`).</summary>
        public string why;
        /// <summary>What they are doing once `delay` has run out.</summary>
        public string mode;
        /// <summary>Seconds before they notice (they carry on walking meanwhile).</summary>
        public double delay;
        /// <summary>Seconds left in this mode.</summary>
        public double t;
        /// <summary>After a duck: seconds they will then run for.</summary>
        public double then;
        /// <summary>Running speed (m/s).</summary>
        public double speed;
        /// <summary>Running round something in the way: heading turned by this many radians, and ticks stuck.</summary>
        public double? bend;
        public double? stuck;
        /// <summary>Where the noise came from.</summary>
        public XZ from;
        /// <summary>Where they were on their walk when it started: after calming down they go back there, round walls.</summary>
        public XZ home;
    }

    public sealed partial class CrowdState
    {
        /// <summary>State of the crowd's own random stream (`createRng`).</summary>
        public double rng;
        /// <summary>How many of `world.events` have been looked at.</summary>
        public double at;
    }

    public sealed partial class Near2
    {
        public Walker w;
        public double d;
    }

    public static class Crowd
    {
        /// <summary>
        /// Plan 16 N5: bystanders on the patrol map react to noise. A gunshot (or a taser) makes people
        /// within earshot duck, run from it, freeze, or stand off and film on a phone, then calm down and
        /// go back to their walk. Cars nearby speed away. Pose and movement only (what they
        /// say about it is in `streetTalk.ts`), and nobody here reads traits or personality.
        ///
        /// Randomness comes from this file's own stream (`world.crowd.rng`, a plain number so snapshots and
        /// co-op twins carry it), never `world.rng`, so nothing else in a run shifts.
        /// </summary>
        /// <summary>How far a gunshot and a taser are noticed (m).</summary>
        public const double SHOT_RANGE = 30;

        public const double TASE_RANGE = 14;

        /// <summary>How far a fistfight or a scuffle is noticed (m): close enough to see it, not the whole street.</summary>
        public const double FIGHT_RANGE = 14;

        /// <summary>Most a returning walker will spend finding the way back to the walk (s) before giving up.</summary>
        internal const double RETURN_FOR = 14;

        /// <summary>How fast they hurry back (m/s).</summary>
        internal const double RETURN_SPEED = 3;

        /// <summary>Most walkers reacting at once (frame rate, and a crowd you can read).</summary>
        public const double REACT_CAP = 12;

        /// <summary>Word travels this fast (m/s) plus a short personal pause, so a crowd reacts in a ripple.</summary>
        internal const double WORD_SPEED = 60;

        /// <summary>A phone-filmer stays at least this far from the shooter (m); nearer than this they run.</summary>
        public const double FILM_MIN = 8;

        /// <summary>Cars this close to a shot (m) put their foot down for a while.</summary>
        internal const double CAR_RANGE = 35;

        public const double CAR_SCARE_SPEED = 1.7;

        internal const double SEED_MIX = 0xc20d1d;

        /// <summary>The pose name the picture should use for a walker right now (undefined: walk or run as normal).</summary>
        public static string CrowdPose(Walker w, World world = null)
        {
            var r = w.react;
            // Just out of the handcuffs.
            if (r != null && r.mode == "return" && r.delay > 0 && w.down != true) return r.delay % 0.5 > 0.25 ? "rubWrists" : "rubWrists2";
            if (r == null || r.delay > 0 || w.down == true) return null;
            return r.mode == "duck" ? "kneel" : r.mode == "freeze" ? HandsUp.StreetPose(world, $"walker:{Js.Str(world?.walkers.IndexOf(w) ?? 0)}", 0) : r.mode == "film" ? "holdPhone" : null;
        }

        /// <summary>Looks at the events since last tick and starts reactions. Cheap on a quiet tick.</summary>
        public static void NoteNoise(World world)
        {
            var events = world.events;
            var from = world.crowd?.at ?? 0;
            if (from >= events.Count) return;
            var rng = RngRules.CreateRng(world.crowd?.rng ?? Js.Ushr(Js.Xor32(world.seed, SEED_MIX), 0));
            for (double i = from; i < events.Count; i++)
            {
                var e = events[(int)i];
                if (e.type == "shot") Hear(world, rng, (XZ)e.from, SHOT_RANGE, "shot");
                else if (e.type == "taser") Hear(world, rng, (XZ)e.a, TASE_RANGE, "taser");
                // Somebody thrown through the air by a car: nobody stands by as if nothing happened.
                else if (Mayhem.On && e.type == "carHit" && Js.Same(e.kind, "hit") && !Js.Same(e.car, "body"))
                    Hear(world, rng, new XZ { x = ((Vec3)e.at).x, z = ((Vec3)e.at).z }, FIGHT_RANGE, "fight");
                else if (e.type == "punch" && e.phase == "land")
                {
                    // The punch has no position of its own: it is where whoever threw it stands.
                    var at = FighterAt(world, e);
                    if (at != null) Hear(world, rng, at, FIGHT_RANGE, "fight");
                }
            }
            world.crowd = new CrowdState { rng = rng.State(), at = events.Count };
        }

        /// <summary>Something to look at that made no noise of its own (a pump on fire): people near back off, or film it.</summary>
        public static void Startle(World world, XZ at, double? rangeGiven = null)
        {
            double range = rangeGiven ?? SHOT_RANGE;
            var rng = RngRules.CreateRng(world.crowd?.rng ?? Js.Ushr(Js.Xor32(world.seed, SEED_MIX), 0));
            Hear(world, rng, at, range, "fight");
            world.crowd = new CrowdState { rng = rng.State(), at = world.crowd?.at ?? world.events.Count };
        }

        /// <summary>Where a punch was thrown from: the officer's spot, the rioter's, or the suspect's.</summary>
        internal static XZ FighterAt(World world, SimEvent e)
        {
            if (Js.Same(e.by, "officer")) return world.officers.At(e.oi ?? 0)?.pos;
            var civ = Js.Truthy(e.from) ? world.civilians.Find(c => Js.Same(c.id, e.from)) : null;
            if (civ != null) return civ.pos;
            return Js.Truthy(e.from) ? null : world.driver.pos;
        }

        internal static void Hear(World world, Rng rng, XZ at, double range, string kind)
        {
            var loud = kind == "shot";
            Residents.PostsHear(world, at, kind);
            var near = new List<Near2>();
            foreach (var w in world.walkers)
            {
                if (w.down == true || w.post != null || w.stop != null) continue;
                var d = V8.Hypot(w.pos.x - at.x, w.pos.z - at.z);
                if (d <= range) near.Add(new Near2 { w = w, d = d });
            }
            near.SortJs((a, b) => a.d - b.d);
            double busy = world.walkers.FindAll(
                w => w.post == null
                && w.react != null
                && w.react.mode != "return"
                && w.down != true
            ).Count;
            foreach (var item in near.Each())
            {
                var w = item.w;
                var d = item.d;
                var r = w.react;
                // Someone walking back to the walk is startled all over again (and still remembers the way home).
                if (r != null && r.mode != "return")
                {
                    // Already reacting: a second bang spooks a filmer or a frozen person into running.
                    r.from = new XZ { x = at.x, z = at.z };
                    if (loud && (r.mode == "film" || r.mode == "freeze"))
                    {
                        r.mode = "flee";
                        r.t = 4 + rng.Next() * 3;
                        r.delay = Math.Max(r.delay, 0);
                    }
                    else if (r.mode == "flee") r.t = Math.Max(r.t, 3);
                    continue;
                }
                if (busy >= REACT_CAP) break;
                busy++;
                var roll = rng.Next();
                var pause = rng.Next() * 0.5;
                var dur = rng.Next();
                var flee = 4 + rng.Next() * 3;
                var speed = 3.4 + rng.Next() * 1;
                string mode = null;
                if (kind == "fight")
                    mode = d < 4
                        ? "flee"
                        : roll < 0.25 ? "flee" : roll < 0.45 ? "freeze" : d > FILM_MIN ? "film" : "flee";
                else if (d < 6) mode = roll < 0.4 ? "duck" : "flee";
                else if (!loud) mode = roll < 0.5 ? "freeze" : roll < 0.75 || d <= FILM_MIN ? "flee" : "film";
                else
                    mode = roll < 0.3
                        ? "duck"
                        : roll < 0.6 ? "flee" : roll < 0.78 ? "freeze" : d > FILM_MIN ? "film" : "flee";
                var t = mode == "duck"
                    ? 1.2 + dur
                    : mode == "freeze" ? 2.5 + dur * 2.5 : mode == "film" ? 6 + dur * 4 : flee;
                w.react = new Reaction {
                    mode = mode,
                    delay = d / WORD_SPEED + pause,
                    t = t,
                    then = flee,
                    speed = speed,
                    from = new XZ { x = at.x, z = at.z },
                    why = kind,
                    home = r?.home != null ? r.home : null,
                };
                w.waitT = null;
                w.pose = null;
            }
            if (!loud) return;
            // Capture the pair before lifeDisturbed releases it. No extra crowd slots or RNG draws.
            foreach (var item in near)
            {
                var w = item.w;
                var mate = w.life?.mate;
                if (mate == null) continue;
                var f = world.walkers.At(mate.Value);
                var leader = f?.life?.follow;
                if (f == null
                    || f.down == true
                    || leader == null
                    || world.walkers.At(leader.Value) != w
                    || f.life?.phase != "tag"
                    || V8.Hypot(w.pos.x - f.pos.x, w.pos.z - f.pos.z) > 3.5)
                    continue;
                var a = w.react;
                var b = f.react;
                if (a == null
                    || b == null
                    || a.delay <= 0
                    || b.delay <= 0
                    || a.from.x != at.x
                    || a.from.z != at.z
                    || b.from.x != at.x
                    || b.from.z != at.z)
                    continue;
                var part1 = a.mode == "flee" ? new List<object> { a, b } : new List<object> { b, a };
                var runner = part1[0];
                var friend = part1[1];
                if (((Reaction)runner).mode != "flee" || ((Reaction)friend).mode != "freeze") continue;
                ((Reaction)friend).followFriend = true;
                ((Reaction)friend).t = Math.Min(((Reaction)friend).t, 0.55);
                ((Reaction)runner).delay = Math.Max(((Reaction)runner).delay, ((Reaction)friend).delay + 0.3);
                ((Reaction)friend).speed = ((Reaction)runner).speed;
                ((Reaction)friend).then = ((Reaction)runner).t;
                var other = Js.Same(runner, a) ? f : w;
                var helper = Js.Same(runner, a) ? w : f;
                helper.yaw = V8.Atan2(other.pos.x - helper.pos.x, other.pos.z - helper.pos.z);
            }
            // Only direct witnesses can start a ripple. No per-frame searches or random draws.
            var remaining = Math.Min(2, REACT_CAP - busy);
            foreach (var item in near.Each())
            {
                var w = item.w;
                var d = item.d;
                if (remaining <= 0) break;
                var r = w.react;
                if (d < range - 2.6 || r?.mode != "flee" || r.indirect == true) continue;
                foreach (var other in world.walkers.Each())
                {
                    if (other.down == true || other.react != null || other.post != null || other.stop != null) continue;
                    var a = w.pos;
                    var b = other.pos;
                    if (V8.Hypot(a.x - b.x, a.z - b.z) > 2.6 || V8.Hypot(b.x - at.x, b.z - at.z) <= range) continue;
                    if (Mayhem.Left(world).solids.Exists(
                            s => Math.Max(a.x, b.x) >= s.minX
                            && Math.Min(a.x, b.x) <= s.maxX
                            && Math.Max(a.z, b.z) >= s.minZ
                            && Math.Min(a.z, b.z) <= s.maxZ
                        ))
                        continue;
                    other.react = new Reaction {
                        mode = "flee",
                        indirect = true,
                        from = new XZ { x = at.x, z = at.z },
                        delay = Math.Max(0, r.delay) + 0.35,
                        speed = r.speed,
                        t = 3,
                        then = 3,
                    };
                    other.waitT = null;
                    other.pose = null;
                    if (--remaining == 0) break;
                }
            }
            foreach (var c in world.cars.Each())
            {
                var ai = c.ai;
                if (ai == null || ai.mode != "drive") continue;
                if (V8.Hypot(c.pos.x - at.x, c.pos.z - at.z) > CAR_RANGE) continue;
                ai.scareT = 6 + rng.Next() * 3;
            }
        }

        /// <summary>
        /// One tick for a reacting walker. Returns true when they have taken over this tick (the normal
        /// walk must not move them); false when they are not reacting, have not noticed yet, or have calmed.
        /// </summary>
        public static bool ReactStep(World world, Walker w)
        {
            var r = w.react;
            if (r == null) return false;
            if (w.down == true)
            {
                w.react = null;
                return false;
            }
            if (r.delay > 0)
            {
                r.delay -= Types.DT;
                // Just out of the handcuffs: they stand and rub their wrists first.
                return r.mode == "return";
            }
            r.home ??= new XZ { x = w.pos.x, z = w.pos.z };
            r.t -= Types.DT;
            if (r.t <= 0)
            {
                if (r.mode == "duck" || r.mode == "freeze" && r.followFriend == true)
                {
                    r.followFriend = null;
                    r.mode = "flee";
                    r.t = r.then;
                }
                else if (r.mode != "return")
                {
                    // Calmed down. If they ran off, they go back to where they were on the walk (round the
                    // buildings), not in a straight line through them.
                    if (V8.Hypot(r.home.x - w.pos.x, r.home.z - w.pos.z) > 1)
                    {
                        r.mode = "return";
                        r.t = RETURN_FOR;
                        r.bend = null;
                        r.stuck = null;
                    }
                    else
                    {
                        w.react = null;
                        return false;
                    }
                }
                else
                {
                    // Could not find the way back in time: carry on from here.
                    w.react = null;
                    return false;
                }
            }
            if (r.mode == "flee" || r.mode == "return")
            {
                double dx = default;
                double dz = default;
                var speed = r.speed;
                if (r.mode == "return")
                {
                    dx = r.home.x - w.pos.x;
                    dz = r.home.z - w.pos.z;
                    var d = V8.Hypot(dx, dz);
                    if (d < 0.6)
                    {
                        w.react = null;
                        return false;
                    }
                    dx /= d;
                    dz /= d;
                    // A brisk walk back (a hurry, not a sprint), easing off for the last couple of metres.
                    speed = Math.Min(RETURN_SPEED, Math.Max(0.8, d * 1.5));
                }
                else
                {
                    dx = w.pos.x - r.from.x;
                    dz = w.pos.z - r.from.z;
                    var d = V8.Hypot(dx, dz);
                    // Standing on the spot of the noise: pick the way the walker already faces.
                    if (d < 0.01)
                    {
                        dx = V8.Sin(w.yaw);
                        dz = V8.Cos(w.yaw);
                    }
                    else
                    {
                        dx /= d;
                        dz /= d;
                    }
                }
                if (Js.Truthy(r.bend))
                {
                    var c = V8.Cos(r.bend.Value);
                    var sn = V8.Sin(r.bend.Value);
                    (dx, dz) = (dx * c - dz * sn, dx * sn + dz * c);
                }
                var x0 = w.pos.x;
                var z0 = w.pos.z;
                w.pos.x += dx * speed * Types.DT;
                w.pos.z += dz * speed * Types.DT;
                var solids = Mayhem.Left(world).solids;
                WalkRules.OpenDoors(world, w.pos);
                Player.Collide(w.pos, 0.35, solids, world.level.bounds);
                Doors.CollideDoors(world, w.pos, 0.3);
                // A wall in the way: after a moment, turn off to one side (the same way every run) and keep going.
                if (V8.Hypot(w.pos.x - x0, w.pos.z - z0) < speed * Types.DT * 0.5)
                {
                    r.stuck = (r.stuck ?? 0) + 1;
                    if (r.stuck.Value >= 6)
                    {
                        r.stuck = 0;
                        r.bend = Js.Truthy(r.bend)
                            ? -r.bend.Value
                            : Js.Truthy(Js.And32(Math.Floor(w.pos.x * 7 + w.pos.z * 13), 1)) ? 1.3 : -1.3;
                    }
                }
                else r.stuck = 0;
                w.yaw = SharedMath.WrapAngle(
                    w.yaw + SharedMath.WrapAngle(V8.Atan2(dx, dz) - w.yaw) * Math.Min(1, 10 * Types.DT)
                );
                w.phase += Types.DT * (r.mode == "flee" ? 11 : 7);
            }
            else if (r.mode == "film")
            {
                // Face the trouble and hold the phone up.
                var to = V8.Atan2(r.from.x - w.pos.x, r.from.z - w.pos.z);
                w.yaw = SharedMath.WrapAngle(w.yaw + SharedMath.WrapAngle(to - w.yaw) * Math.Min(1, 6 * Types.DT));
            }
            return true;
        }
    }
}
