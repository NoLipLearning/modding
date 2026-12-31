// From packages/sim/src/extinguisher.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Extinguisher
    {
        /// <summary>Something has to be burning this near for anybody to think of it (m).</summary>
        public double near;
        /// <summary>How far the powder goes, and how wide (m, rad either side).</summary>
        public double range;
        public double cone;
        /// <summary>Seconds of powder in one, and between two puffs.</summary>
        public double holds;
        public double every;
        /// <summary>How much of a fire's heat it takes away in a second.</summary>
        public double cools;
        /// <summary>In the face only from this near (m), and nobody again for this long (s).</summary>
        public double face;
        public double spare;
    }

    /// <summary>An officer with one in their hands.</summary>
    public sealed partial class ExtinguisherRulesExtinguisher
    {
        public double left;
        /// <summary>The use key is still down from taking it.</summary>
        public bool held;
        /// <summary>Powder coming out, and when the next puff is due.</summary>
        public bool? on;
        public double next;
        /// <summary>Who had it in the face, and when.</summary>
        public Table<double?> got;
    }

    public sealed partial class AlightP
    {
        public IAlightPStage stage;
    }

    public sealed partial class AlightPStage
    {
        public List<string> wear;
    }

    public sealed partial class Shape13
    {
        public XZ move;
        public double yaw;
        public double pitch;
        public bool sprint;
        public bool crouchToggle;
        public bool aim;
        public bool fire;
        public bool reload;
        public bool flashlightToggle;
        public string command;
        /// <summary>A question from the call's story (docs/dialogue.md), "accuse", or "callout:&lt;fact&gt;".</summary>
        public string ask;
        /// <summary>Solo microphone question already spoken by the player. No recording or words in this input.</summary>
        public bool? spokenAsk;
        /// <summary>The talk key was held a moment longer: the line is said firmly.</summary>
        public bool? firm;
        public bool interact;
        public bool aid;
        public bool clear;
        /// <summary>Hold to lean: -1 left, 1 right.</summary>
        public double? lean;
        /// <summary>Crack a closed door open a little (or close a cracked one).</summary>
        public bool? peek;
        /// <summary>Kick the door in front of you open (breaks locks, startles whoever is inside).</summary>
        public bool? kick;
        /// <summary>Answer the radio: take the call dispatch is offering (patrol shift).</summary>
        public bool? answer;
        /// <summary>In a patrol car: switch the siren (a held light key).</summary>
        public bool? siren;
        /// <summary>In a patrol car, either seat: switch the car radio on or off (plan S6).</summary>
        public bool? carRadio;
        /// <summary>The notebook is open (only the ride-along tutorial reads it; it is not sent over the wire).</summary>
        public bool? notes;
        /// <summary>Held: skip the ride-along's current step (it does the step for you). Solo ride-along only.</summary>
        public bool? skipStep;
        /// <summary>Held: bandage your own wound (see `officerWounds.ts`).</summary>
        public bool? bandage;
        /// <summary>Plan 13: shove whoever is right in front of you (a held key; acts on the press).</summary>
        public bool? shove;
        /// <summary>Plan 13 step 4: jump (held; acts on the press). Climbs a low ledge right in front.</summary>
        public bool? jump;
    }

    public static class ExtinguisherRules
    {
        /// <summary>
        /// The fire extinguisher in every cruiser's trunk (Dec 26): something for the third officer to run for while
        /// one moves the truck and one sees to the man. It is there whenever something is burning, in any call. It
        /// puts out whatever is alight, people too, and anybody else who gets the powder in the face is blind for a
        /// while, partners included. It empties. Worked out in the tick from what the players press.
        /// </summary>
        public static readonly Extinguisher EXTINGUISHER = new Extinguisher {
            near = 60,
            range = 5,
            cone = 0.24,
            holds = 12,
            every = 0.2,
            cools = 0.24,
            face = 2.8,
            spare = 6,
        };

        internal static readonly List<string> FLAMES = new List<string> { "flames", "flamesLow" };

        internal static List<ICivilianOrDriver> People(World w) =>
            new List<ICivilianOrDriver> {
                w.driver,
                Js.Spread(w.extras.ConvertAll<ICivilianOrDriver>(x1 => x1)),
                Js.Spread(w.civilians.ConvertAll<ICivilianOrDriver>(x2 => x2)),
            };

        /// <summary>Somebody on fire.</summary>
        public static bool Alight(IAlightP p) => p.stage?.wear?.Exists(x => FLAMES.Contains(x)) == true;

        /// <summary>Something, or somebody, is burning near enough to run for it.</summary>
        internal static bool Wanted(World w)
        {
            var o = w.officer.pos;
            bool Near(XZ p) => V8.Hypot(p.x - o.x, p.z - o.z) < EXTINGUISHER.near;
            return w.fires?.Exists(f => Fires.Burning(f) && Near(f)) == true || People(
                w
            ).Exists(p => Alight((IAlightP)p) && Near(p.pos));
        }

        internal static bool CanTake(World w)
        {
            var o = w.officer;
            return o.ext == null && o.hose == null && o.strip != true && o.carry == null && o.ai == null && Spikes.TrunkCar(
                w
            ) != null && Wanted(w);
        }

        /// <summary>The use key at an open trunk.</summary>
        public static bool TakeExtinguisher(World world)
        {
            if (!CanTake(world)) return false;
            var o = world.officer;
            Spikes.TrunkCar(world).trunkAt = world.t;
            o.ext = new ExtinguisherRulesExtinguisher { left = EXTINGUISHER.holds, held = true, next = 0 };
            o.weapon = 0;
            world.events.Add(new SimEvent { t = world.t, type = "extinguisher", phase = "take" });
            return true;
        }

        internal static void Drop(World world, Officer o)
        {
            o.ext = null;
            world.events.Add(new SimEvent { t = world.t, type = "extinguisher", phase = "drop" });
        }

        /// <summary>For the hint bar.</summary>
        public static string ExtinguisherHint(World w)
        {
            var e = w.officer.ext;
            if (e == null) return CanTake(w) ? "F  Take the fire extinguisher" : null;
            if (e.left <= 0) return "It is empty.   F  Drop it";
            var n = Math.Ceiling(e.left / EXTINGUISHER.holds * 10);
            return $"FIRE  Spray  {"■".Repeat(n)}{"□".Repeat(10 - n)}   F  Put it down";
        }

        /// <summary>Before the officer acts: fire sprays it, use puts it down, and both hands are full meanwhile.</summary>
        public static PlayerInput HoldExtinguisher(World world, PlayerInput input)
        {
            var o = world.officer;
            var e = o.ext;
            if (e == null) return input;
            if (!o.alive || o.away == true || o.seated == true)
            {
                Drop(world, o);
                return input;
            }
            if (input.interact && !e.held)
            {
                Drop(world, o);
                o.lastInteract = true;
                return input;
            }
            e.held = input.interact;
            if (input.fire && e.left > 0) e.on = true;
            else e.on = null;
            o.weapon = 0;
            if (e.on == true)
            {
                var had = e.left;
                e.left = Math.Max(0, e.left - Types.DT);
                Cool(world);
                if (world.t >= e.next) Puff(world, o, e);
                if (had > 0 && e.left <= 0)
                    world.events.Add(new SimEvent { t = world.t, type = "extinguisher", phase = "empty" });
            }
            var rest = new Shape13(input);
            return new PlayerInput(rest) {
                aim = false,
                fire = false,
                reload = false,
                interact = false,
                aid = false,
                shove = false,
                kick = false,
                peek = false,
            };
        }

        /// <summary>How far off `p` is, if the powder reaches it (`wide`: how big it is), or -1.</summary>
        internal static double Reached(World world, Vec3 p, double wide = 0)
        {
            var eye = Player.EyeOf(world.officer);
            var f = Combat.OfficerForward(world);
            var to = new Vec3 { x = p.x - eye.x, y = p.y - eye.y, z = p.z - eye.z };
            var d = V8.Hypot(to.x, to.y, to.z);
            if (d < 0.01 || d > EXTINGUISHER.range + wide) return -1;
            var off = V8.Acos(Math.Max(-1, Math.Min(1, (to.x * f.x + to.y * f.y + to.z * f.z) / d)));
            return off <= EXTINGUISHER.cone + V8.Atan2(wide, d) ? d : -1;
        }

        /// <summary>The powder on whatever burns.</summary>
        internal static void Cool(World world)
        {
            foreach (var f in world.fires ?? new List<Fire>())
            {
                if (!Fires.Burning(f) || Reached(world, new Vec3 { x = f.x, y = f.y + 0.3, z = f.z }, f.size) < 0)
                    continue;
                if (Js.Truthy(f.piece)) CoolPiece(world, f);
                else Fires.Douse(world, f.x, f.z, EXTINGUISHER.cools * Types.DT);
            }
            foreach (var p in People(world))
            {
                if (!Alight((IAlightP)p) || Reached(world, new Vec3 { x = p.pos.x, y = 0.5, z = p.pos.z }, 0.7) < 0)
                    continue;
                var who = p == world.driver ? "driver" : p is Civilian ? Js.Str(((Civilian)p).id) : null;
                if (!Js.Truthy(who)) continue;
                foreach (var x in FLAMES.Each()) StageRules.RunAct(world, new PersonAct { who = who, unwear = x });
                StageRules.RunAct(world, new PersonAct { who = who, wear = "smoulder" });
                MissionRules.RaiseFlag(world, $"{who}Doused");
            }
        }

        /// <summary>A scene's own fire: its script would put it out in the end, but it need not wait for that.</summary>
        internal static void CoolPiece(World world, Fire f)
        {
            var was = f.heat;
            f.heat -= EXTINGUISHER.cools * Types.DT;
            f.steam = Math.Max(f.steam, 0.2);
            if (f.heat <= 0.02)
            {
                StageRules.RunAct(world, new Act { piece = f.piece, set = "out" });
                Fires.PutOut(world, f);
                MissionRules.RaiseFlag(world, "fireOut");
                MissionRules.RaiseFlag(world, "foughtFire");
            }
            else if (was > 0.55 && f.heat <= 0.55) StageRules.RunAct(world, new Act { piece = f.piece, set = "low" });
        }

        /// <summary>One puff of it: the cloud everybody sees, and whoever is standing in the way.</summary>
        internal static void Puff(World world, Officer o, ExtinguisherRulesExtinguisher e)
        {
            e.next = world.t + EXTINGUISHER.every;
            var eye = Player.EyeOf(o);
            var f = Combat.OfficerForward(world);
            // (A cloud stops at the ground.)
            var r = f.y < -0.05 ? Math.Min(EXTINGUISHER.range, (eye.y - o.pos.y) / -f.y) : EXTINGUISHER.range;
            var b = new Vec3 { x = eye.x + f.x * r, y = eye.y + f.y * r, z = eye.z + f.z * r };
            world.events.Add(new SimEvent { t = world.t, type = "extinguisher", phase = "puff", a = eye, b = b });
            CrittersRules.ScareCritters(
                world,
                CrittersRules.CrittersInFront(world, o, EXTINGUISHER.face, 0.5),
                o.pos,
                7
            );
            foreach (var p in CarHit.OnFoot(world))
            {
                if (p.kind == "officer" && world.officers.At(p.i) == o) continue;
                if (world.t - (e.got?[p.id] ?? -1000000000) < EXTINGUISHER.spare) continue;
                var head = new Vec3 { x = p.pos.x, y = p.pos.y + SkeletonRules.HEAD_Y, z = p.pos.z };
                var d = Reached(world, head, 0.15);
                if (d < 0 || d > EXTINGUISHER.face || !Raycast.LineOfSight(world, eye, head)) continue;
                (e.got ??= new Table<double?>())[p.id] = world.t;
                if (p.kind != "suspect") HandsOn.SprayPerson(world, p.id, "officer", o.pos);
                else if (!Js.Truthy(Suspects.SuspectAt(world, p.i).stage?.wear?.Count))
                    Suspects.AsSuspect(world, p.i, () => DriverFight.SprayBlinds(world));
            }
        }
    }
}
