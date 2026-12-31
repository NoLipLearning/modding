// From packages/sim/src/officerDown.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class DownInfoResult
    {
        public double left;
        public double prog;
    }

    public static class OfficerDown
    {
        /// <summary>
        /// Officer down (officer down and co-op plan, step O3). An officer whose health runs out is not dead:
        /// they are down, on the ground, with a generous clock. A partner holding the use key beside them
        /// gets them back on their feet, wounded. Holding it while walking drags them instead. Alone, Unit 14
        /// (if called) picks you up once a call. If the clock runs out the officer is out for the rest of the
        /// call, and the call ends when no player is left who could still get up.
        ///
        /// No dice anywhere in here.
        /// </summary>
        /// <summary>Seconds on the ground before an officer is out for the call.</summary>
        public const double DOWN_S = 90;

        /// <summary>Seconds of holding the use key to get a partner up.</summary>
        public const double REVIVE_S = 4;

        /// <summary>How close you must be to help (m).</summary>
        public const double REVIVE_REACH = 1.8;

        /// <summary>Health when you get back up.</summary>
        public const double REVIVE_HP = 40;

        /// <summary>A dragged officer trails this far behind whoever is pulling (m).</summary>
        internal const double DRAG_GAP = 0.95;

        public const string BACKUP_REVIVE_LINE = "Unit 14. Up you get. I am not doing your paperwork as well.";

        internal static bool IsDown(Officer o) => o.down != null;

        /// <summary>Flat for a moment, tased or winded: up again on their own, so nothing is over because of it.</summary>
        public static bool UpSoon(Officer o) => o.down?.tased == true || o.down?.winded == true;

        internal static Tag OiTag(World world, Officer o)
        {
            double oi = world.officers.IndexOf(o);
            return oi > 0 ? new Tag { oi = oi } : new Tag();
        }

        /// <summary>What a round or a fist does to an officer it puts down: over backwards, away from it (m/s). No hop: nobody floats.</summary>
        internal const double KNOCK = 2;

        /// <summary>They go limp where they stand, like everybody else. Shot at the wheel, they stay in the seat.</summary>
        internal static void GoesLimp(World world, Officer o, Vec3 from = null)
        {
            var id = $"officer:{Js.Str(world.officers.IndexOf(o))}";
            if (o.seated == true || world.bodies?[id] != null) return;
            var dx = from != null ? o.pos.x - from.x : 0;
            var dz = from != null ? o.pos.z - from.z : 0;
            var far = V8.Hypot(dx, dz);
            var vel = new Vec3 { x = dx / far * KNOCK, y = 0, z = dz / far * KNOCK };
            Bodies.DropPerson(
                world,
                id,
                "fall",
                far > 0.01 ? new Drop { thrown = new BlowThrown { vel = vel, at = RagdollBody.P.neck } } : new Drop()
            );
        }

        /// <summary>
        /// Health has run out: a player goes down (revivable); the AI backup officer is simply out. `from` is where
        /// the blow came from (left out: they just drop, like from blood loss).
        /// </summary>
        public static void OfficerFalls(World world, Officer o, Vec3 from = null, double? winded = null)
        {
            GoesLimp(world, o, from);
            o.alive = false;
            // Knocked flat, not beaten: up again on their own in a few seconds (a car, see `carHit.ts`).
            if (Js.Truthy(winded))
            {
                o.down = new OfficerDown2 {
                    at = world.t,
                    until = world.t + winded.Value,
                    prog = 0,
                    heldAt = -1,
                    winded = true,
                };
                world.events.Add(
                    Js.Make(new SimEvent { t = world.t, type = "officerFell" }, o1 =>
                    {
                        o1.Assign(OiTag(world, o));
                    })
                );
                return;
            }
            if (o.ai != null)
            {
                OfficerOut(world, o);
                return;
            }
            o.down = new OfficerDown2 { at = world.t, until = world.t + DOWN_S, prog = 0, heldAt = -1 };
            world.events.Add(
                Js.Make(new SimEvent { t = world.t, type = "officerFell" }, o2 =>
                {
                    o2.Assign(OiTag(world, o));
                })
            );
        }

        /// <summary>Out for the rest of the call. The call is lost when no player could still get up.</summary>
        internal static void OfficerOut(World world, Officer o)
        {
            o.down = null;
            world.events.Add(
                Js.Make(new SimEvent { t = world.t, type = "officerDown" }, o1 =>
                {
                    o1.Assign(OiTag(world, o));
                })
            );
            // The AI backup officer doesn't keep the call going for players who are all out.
            // Nor does an officer whose player has dropped out.
            if (!world.officers.Exists(x => x.ai == null && x.away != true && (x.alive || x.down != null)))
                MissionRules.EndMission(world, 5, "officerDown");
        }

        /// <summary>`by`: whoever got them up; the ambulance crew when missing.</summary>
        public static void Revive(World world, Officer o, Officer by = null)
        {
            var tased = Js.Let(o.down?.tased, out var t1) == true ? t1 : o.down?.winded;
            o.down = null;
            o.alive = true;
            // Tased or winded, not hurt: they keep their own health.
            if (tased != true) o.hp = REVIVE_HP;
            o.deathT = 0;
            o.revived = (o.revived ?? 0) + 1;
            // Whoever got them up also stopped the bleeding; the limp or the shaky arm stays (plan O2).
            if (o.wound != null)
            {
                o.wound.bleed = 0;
                o.wound.bandage = 0;
            }
            double byIdx = world.officers.IndexOf(by ?? o);
            world.events.Add(
                Js.Make(new SimEvent {
                    t = world.t,
                    type = "officerUp",
                    self = by != null ? (bool?)null : true,
                    by = byIdx,
                    backup = by?.ai != null ? true : (bool?)null,
                    winded = tased == true ? true : (bool?)null,
                }, o2 =>
                {
                    o2.Assign(OiTag(world, o));
                })
            );
            if (by?.ai != null)
            {
                world.backupRevived = true;
                world.events.Add(
                    new SimEvent { t = world.t, type = "radio", text = BACKUP_REVIVE_LINE, from = "UNIT 14" }
                );
            }
        }

        /// <summary>The downed officer this one could help right now (the nearest in reach), or null.</summary>
        public static Officer ReviveTarget(World world, Officer o = null)
        {
            o ??= world.officer;
            if (!o.alive || o.seated == true) return null;
            if (o.ai != null && world.backupRevived == true) return null;
            Officer best = null;
            var bestD = REVIVE_REACH;
            foreach (var x in world.officers.Each())
            {
                if (x == o || !IsDown(x)) continue;
                var d = V8.Hypot(x.pos.x - o.pos.x, x.pos.z - o.pos.z);
                if (d < bestD)
                {
                    best = x;
                    bestD = d;
                }
            }
            return best;
        }

        /// <summary>The downed player the backup officer should go to (he gets one of you up once a call), or null.</summary>
        public static Officer BackupRescue(World world)
        {
            if (world.backupRevived == true) return null;
            return world.officers.Find(x => x.ai == null && IsDown(x));
        }

        /// <summary>For the hint bar: what the use key does about a downed partner, or null.</summary>
        public static string ReviveHint(World world)
        {
            var t = ReviveTarget(world);
            if (t == null) return null;
            var name = t.name ?? "your partner";
            return t.down.prog > 0 ? $"Getting {name} up… keep holding F" : $"Hold F to get {name} up (walk to drag)";
        }

        /// <summary>For the HUD of an officer who is down: seconds left, and how far a partner has got (0 to 1).</summary>
        public static DownInfoResult DownInfo(World world, double oi = 0)
        {
            var d = world.officers.At(oi)?.down;
            return d != null ? new DownInfoResult { left = Math.Max(0, d.until - world.t), prog = d.prog } : null;
        }

        /// <summary>
        /// The acting officer's part, each tick: on the ground they can give up (the Code 4 key); on their
        /// feet, holding use beside a downed partner gets them up, or drags them when walking. Returns true
        /// when the use key was spent on a partner, so it does nothing else this tick.
        /// </summary>
        public static bool UpdateOfficerDown(World world, PlayerInput input)
        {
            var o = world.officer;
            if (o.down != null)
            {
                // Only somebody who is really down can give up. Tased or winded, they are up again in a moment: the
                // key used to end the whole call as "officer down" there.
                if (input.clear && o.down.tased != true && o.down.winded != true) OfficerOut(world, o);
                return false;
            }
            if (!input.interact) return false;
            var t = ReviveTarget(world, o);
            if (t == null) return false;
            var d = t.down;
            d.heldAt = world.tick;
            var walking = V8.Hypot(input.move.x, input.move.z) > 0.2;
            if (walking)
            {
                // Dragged: they trail behind the puller, and the count starts again when you stop.
                d.prog = 0;
                var dx = t.pos.x - o.pos.x;
                var dz = t.pos.z - o.pos.z;
                var far = V8.Hypot(dx, dz);
                if (far > DRAG_GAP)
                {
                    t.pos.x = o.pos.x + dx / far * DRAG_GAP;
                    t.pos.z = o.pos.z + dz / far * DRAG_GAP;
                }
                return true;
            }
            d.prog += Types.DT / REVIVE_S;
            if (d.prog >= 1) Revive(world, t, o);
            return true;
        }

        /// <summary>Once a tick, after everyone has acted: clocks run out, and a let-go revive starts over.</summary>
        public static void UpdateDowned(World world)
        {
            foreach (var o in world.officers.Each())
            {
                var d = o.down;
                if (d == null) continue;
                if (d.heldAt != world.tick) d.prog = 0;
                if ((d.tased == true || d.winded == true) && world.t >= d.until)
                {
                    // The cycle is over, or they have their breath back: up on their own feet, health as it was.
                    o.down = null;
                    o.alive = true;
                    world.events.Add(
                        Js.Make(new SimEvent {
                            t = world.t,
                            type = "officerUp",
                            by = (double)world.officers.IndexOf(o),
                            self = true,
                            winded = true,
                        }, o1 =>
                        {
                            o1.Assign(OiTag(world, o));
                        })
                    );
                }
                else if (world.t >= d.until && !world.mission.ended) OfficerOut(world, o);
            }
        }

        /// <summary>A new call: everyone who went down is back on their feet (medical leave is short, and fully paid).</summary>
        public static void BackOnDuty(Officer o, double fullHp)
        {
            if (o.alive && o.down == null) return;
            o.down = null;
            o.alive = true;
            o.hp = fullHp;
            o.deathT = 0;
        }
    }
}
