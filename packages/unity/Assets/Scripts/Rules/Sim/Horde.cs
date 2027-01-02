// From packages/sim/src/horde.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Horde2
    {
        /// <summary>Bodies in the pool (the client draws one person per slot).</summary>
        public double pool;
        /// <summary>Most fighters up at once.</summary>
        public double aliveCap;
        /// <summary>Most fighters lying on the floor; past this the oldest is cleared away.</summary>
        public double bodyCap;
        /// <summary>People with a fist or a knife allowed to swing at once, and with a gun allowed to shoot.</summary>
        public double meleeSlots;
        public double shooterSlots;
        public List<double> ring;
        public double breather;
        /// <summary>The fight stays inside this far of where it started (an invisible police line).</summary>
        public double fence;
        public double spawnNear;
        public double spawnFar;
        public double run;
        public double walk;
        public double knifeWindup;
        public List<double> knifeDamage;
        public double gunAim;
        public double gunHit;
        public double gunRange;
        public List<double> gunDamage;
    }

    public sealed partial class Roles
    {
        /// <summary>Leader: a bit more hp, and a short first wait before his first swing.</summary>
        public double leaderHp;
        public double leaderCd;
        /// <summary>Circler: aims for this many degrees off the officer's facing, at this distance.</summary>
        public double flankAngle;
        public double flankRadius;
        /// <summary>He counts as round the side once he is more than this many degrees off the officer's facing.</summary>
        public double flankedAngle;
        /// <summary>...and gives up circling after this long (he must not hang about forever).</summary>
        public double flankGiveUp;
        /// <summary>Followers tighten the ring by this much while a leader is up and fighting.</summary>
        public double followTighten;
        /// <summary>Runner: panics when a rioter this close goes down, and flees this long.</summary>
        public double scareRadius;
        public double fleeFor;
        public double fleeRun;
    }

    public sealed partial class Fighter
    {
        /// <summary>Plan 16 N6: his role (absent = attacker, e.g. a heat-call fighter).</summary>
        public string role;
        /// <summary>Circler: which side he goes round (+1 or -1), and whether he has got round yet.</summary>
        public double? flankSide;
        public bool? flanked;
        /// <summary>Circler: the compass angle round the officer he is heading for, fixed when he sets off (so a turning officer does not make him double back).</summary>
        public double? flankA;
        /// <summary>When he was made (circlers give up circling after a while).</summary>
        public double? bornAt;
        /// <summary>Runner: flees until this time (-1 or absent: not scared).</summary>
        public double? fleeUntil;
        public string weapon;
        /// <summary>Plan 13 step 11: a horde special (a tough guy, a wedding guest).</summary>
        public string special;
        /// <summary>Holds an attack slot this tick.</summary>
        public bool slot;
        public double windAt;
        public string hand;
        public XZ from;
        public double cd;
        public double follow;
        public bool missed;
        /// <summary>Ring side he strafes toward (+1 or -1) and when he next changes his mind.</summary>
        public double strafe;
        public double strafeAt;
        public double downAt;
        public double pathAt;
        /// <summary>Co-op: which officer he is after (the nearest one standing; re-picked when that one drops).</summary>
        public double? target;
    }

    public sealed partial class HordeState
    {
        public double wave;
        /// <summary>Fighters still to come this wave.</summary>
        public double toSpawn;
        /// <summary>Next wave starts at this time (the breather); -1 while a wave is on.</summary>
        public double nextWaveAt;
        public double downed;
        /// <summary>Co-op: how many each officer put on the floor (by officer index; missing in older saves).</summary>
        public List<double> downedBy;
        public XZ center;
        /// <summary>Fist hits that landed on the officer this run (the first two cannot put him down).</summary>
        public double landed;
        /// <summary>Plan 13 step 11: things lying about to pick up and swing (each officer's held one is `Officer.carry`).</summary>
        public List<HordeProp> props;
        /// <summary>Plan 16 N6: the horde's own role stream (state of a seeded rng; never `world.rng`), and this wave's roles still to hand out.</summary>
        public double? roleRng;
        public List<string> rolePlan;
    }

    public sealed partial class HordeProp
    {
        public string id;
        public string kind;
        public Vec3 pos;
        public bool gone;
    }

    public sealed partial class PropKindsEntry
    {
        public double mult;
        public double hits;
        public double reach;
        public double down;
    }

    public sealed partial class Specials
    {
        public double toughEvery;
        public double weddingEvery;
        public double shootoutEvery;
        public double toughHp;
    }

    public sealed partial class HordeShape
    {
        public List<IRecordingCivilians> civilians;
    }

    public static class Horde
    {
        /// <summary>
        /// Plan 13, step 2: "Mandatory Overtime", the hidden horde arena. Paid Leave PD needs you to work a
        /// riot, unpaid. Waves of townspeople come at you; wave 1 is fists, then knives, then pistols.
        ///
        /// Fighters are bystanders (`Civilian`) with a `fighter` brain: light, already drawn by the client,
        /// already hit by bullets. A fixed pool of bodies is reused: a fighter on the floor too long (past
        /// the body cap) is cleared away and comes back later as someone new, so nothing grows without end.
        ///
        /// The crowd rule (the "battle circle"): only a few attack at once. The rest hold a ring round the
        /// officer, strafe and taunt until a slot frees up. Anyone winding up behind him shouts first.
        /// </summary>
        public static readonly Horde2 HORDE = new Horde2 {
            pool = 22,
            aliveCap = 12,
            bodyCap = 10,
            meleeSlots = 2,
            shooterSlots = 1,
            ring = new List<double> { 3, 4.5 },
            breather = 6,
            fence = 24,
            spawnNear = 10,
            spawnFar = 30,
            run = 3.4,
            walk = 1.6,
            knifeWindup = 0.6,
            knifeDamage = new List<double> { 18, 28 },
            gunAim = 0.8,
            gunHit = 0.3,
            gunRange = 14,
            gunDamage = new List<double> { 10, 18 },
        };

        /// <summary>With big crowds (Gather.cs): twice as many come and are up at once. As few as ever swing at the same time.</summary>
        static readonly (double pool, double alive, double bodies, double wave) BIG = (44, 26, 14, 2);
        /// <summary>Between a street as before and a big one, by how much of the crowd the computer can hold.</summary>
        static double More(World world, double usual, double big) => usual + Math.Round((big - usual) * Gather.Of(world));
        static double Wave(World world, double n) => n + Math.Round(n * (BIG.wave - 1) * Gather.Of(world));

        /// <summary>
        /// Role weights per wave, the one table (index = wave - 1, the last row is used from then on).
        /// The leader is not rolled: each wave has exactly one, and at least one circler is guaranteed.
        /// </summary>
        public static readonly List<Table<double?>> ROLE_WEIGHTS = new List<Table<double?>> {
            new Table<double?> { ["attacker"] = 5, ["circler"] = 3, ["runner"] = 0 },
            new Table<double?> { ["attacker"] = 4, ["circler"] = 3, ["runner"] = 1 },
            new Table<double?> { ["attacker"] = 4, ["circler"] = 3, ["runner"] = 2 },
        };

        public static readonly Roles ROLES = new Roles {
            leaderHp = 130,
            leaderCd = 0.2,
            flankAngle = 110,
            flankRadius = 3.6,
            flankedAngle = 75,
            flankGiveUp = 8,
            followTighten = 1.2,
            scareRadius = 7,
            fleeFor = 4,
            fleeRun = 14,
        };

        /// <summary>Rolls one wave's roles: the leader first, a guaranteed circler somewhere, the rest by weight.</summary>
        public static List<string> PlanRoles(Rng stream, double wave, double size)
        {
            var row = ROLE_WEIGHTS[(int)(Math.Min(wave, ROLE_WEIGHTS.Count) - 1)];
            var kinds = row.Keys();
            var total = kinds.Reduce(0d, (a, k) => a + row[k].Value);
            var rest = new List<string>();
            for (int i = 0; i < Math.Max(0, size - 2); i++)
            {
                var r = stream.Next() * total;
                var pick = "attacker";
                foreach (var k in kinds)
                {
                    if (r < row[k].Value)
                    {
                        pick = k;
                        break;
                    }
                    r -= row[k].Value;
                }
                rest.Add(pick);
            }
            rest.Splice(Math.Floor(stream.Next() * (rest.Count + 1)), 0, new List<string> { "circler" });
            return new List<string> { "leader", Js.Spread(rest) }.Slice(0, Math.Max(1, size));
        }

        /// <summary>Officers still in the fight.</summary>
        internal static List<Officer> Standing(World world) => world.officers.FindAll(o => o.alive && o.away != true);

        /// <summary>The nearest standing officer to a spot (the first officer when nobody is standing).</summary>
        internal static Officer NearestOfficer(World world, Vec3 at)
        {
            var best = world.officers[0];
            var bd = double.PositiveInfinity;
            foreach (var o in Standing(world))
            {
                var d = SharedMath.Dist2d(o.pos, at);
                if (d < bd)
                {
                    bd = d;
                    best = o;
                }
            }
            return best;
        }

        /// <summary>The officer this fighter is after: his pick while that one stands, else the nearest.</summary>
        internal static Officer TargetOf(World world, Civilian c)
        {
            var f = c.fighter;
            var cur = f?.target != null ? world.officers.At(f.target.Value) : null;
            if (cur != null && cur.alive && cur.away != true) return cur;
            var o = NearestOfficer(world, c.pos);
            if (f != null) f.target = world.officers.IndexOf(o);
            return o;
        }

        public static readonly Table<PropKindsEntry> PROP_KINDS = new Table<PropKindsEntry> {
            ["bottle"] = new PropKindsEntry { mult = 2.5, hits = 1, reach = 1.2, down = 0.6 },
            ["chair"] = new PropKindsEntry { mult = 2, hits = 3, reach = 1.3, down = 0.5 },
            ["cue"] = new PropKindsEntry { mult = 1.6, hits = 4, reach = 1.7, down = 0.35 },
        };

        /// <summary>Special waves: a tough guy every third wave, a wedding party every fourth, a shootout every fifth.</summary>
        public static readonly Specials SPECIALS = new Specials {
            toughEvery = 3,
            weddingEvery = 4,
            shootoutEvery = 5,
            toughHp = 260,
        };

        public static readonly List<string> HORDE_TAUNTS = new List<string> {
            "Overtime this, pig!",
            "My HOA won't save you!",
            "I pay your salary!",
            "This is a peaceful riot!",
            "Get him!",
            "You can't arrest all of us!",
            "Is this paid leave?!",
        };

        internal static readonly List<string> BEHIND = new List<string> {
            "HEY!",
            "Over here!",
            "Behind you, officer!",
        };

        /// <summary>The horde's pool of bystander slots, made from one of the call's own (give these to the incident).</summary>
        public static List<T> HordeCivilians<T>(T template, double? pool = null) where T : IRecordingCivilians
        {
            return Js.Range<T>(
                pool ?? HORDE.pool,
                (_, i) => Js.Make(Js.Copy(template), o1 =>
                {
                    o1.id = $"h{Js.Str(i)}";
                    o1.name = "Rioter";
                })
            );
        }

        /// <summary>The call the horde runs on (the bar fight's corner of town).</summary>
        public const string HORDE_INCIDENT = "bar-fight";

        /// <summary>That call with its bystanders swapped for the rioter pool (solo start, co-op server and restore).</summary>
        public static I HordeIncident<I>(I incident, bool big = false) where I : IHordeShape
        {
            return Js.Make(Js.Copy(incident), o1 =>
            {
                o1.civilians = HordeCivilians(incident.civilians[0], big ? BIG.pool : (double?)null);
            });
        }

        /// <summary>Turns a freshly made world into the arena: suspect out of the way, everyone off stage.</summary>
        public static void StartHorde(World world)
        {
            var o = world.officer;
            var d = world.driver;
            d.state = "cuffed";
            d.brawl = null;
            d.pos = new Vec3 { x = o.pos.x, y = -200, z = o.pos.z };
            d.beatAt = 1000000000;
            world.extras.SetLength(0);
            foreach (var c in world.civilians)
            {
                c.state = "gone";
                c.pos = new Vec3 { x = o.pos.x, y = -200, z = o.pos.z };
            }
            // The bar fight's own radio call is not for this one.
            world.mission.dispatchIdx = world.incident.dispatch.Count;
            world.horde = new HordeState {
                wave = 0,
                toSpawn = 0,
                nextWaveAt = world.t + 3,
                downed = 0,
                downedBy = world.officers.ConvertAll(_1 => 0d),
                center = new XZ { x = o.pos.x, z = o.pos.z },
                landed = 0,
                props = new List<HordeProp>(),
                roleRng = RngRules.CreateRng(Js.Ushr(Js.Xor32(world.seed, 0x40de5), 0)).State(),
                rolePlan = new List<string>(),
            };
            if (Protest.Asked(world.opts)) Protest.Start(world);
            else LayProps(world);
        }

        /// <summary>Six things to pick up, scattered round the arena.</summary>
        internal static void LayProps(World world)
        {
            var h = world.horde;
            var kinds = new List<string> { "bottle", "bottle", "chair", "chair", "cue", "bottle" };
            h.props = kinds.Map(
                (kind, i) =>
                {
                    var a = i / kinds.Count * Math.PI * 2 + world.rng.Range(-0.3, 0.3);
                    var r = world.rng.Range(3, 8);
                    return new HordeProp {
                        id = $"p{Js.Str(i)}",
                        kind = kind,
                        pos = new Vec3 { x = h.center.x + V8.Sin(a) * r, y = 0, z = h.center.z + V8.Cos(a) * r },
                        gone = false,
                    };
                }
            );
        }

        /// <summary>The use key near a prop with nothing drawn picks it up (or swaps).</summary>
        public static bool HordePickUp(World world, bool interact)
        {
            var h = world.horde;
            var o = world.officer;
            if (h?.props == null || !interact || o.weapon != 0) return false;
            var near = h.props.Find(p => !p.gone && SharedMath.Dist2d(p.pos, o.pos) < 1.3);
            if (near == null) return false;
            if (o.carry != null)
            {
                var held = h.props.Find(p => p.id == o.carry.id);
                if (held != null)
                {
                    held.gone = false;
                    held.pos = new Vec3(o.pos);
                }
            }
            near.gone = true;
            o.carry = new OfficerCarry { id = near.id, hits = 0 };
            world.events.Add(
                new SimEvent { t = world.t, type = "hordeProp", id = near.id, kind = near.kind, phase = "pick" }
            );
            return true;
        }

        /// <summary>The held thing, if any.</summary>
        public static HordeProp Carried(World world)
        {
            var h = world.horde;
            var c = world.officer.carry;
            if (c == null || h?.props == null) return null;
            return h.props.Find(p => p.id == c.id);
        }

        /// <summary>A swing with the held thing landed: wear it, maybe break it.</summary>
        public static void CarryHit(World world)
        {
            var h = world.horde;
            var p = Carried(world);
            var o = world.officer;
            if (p == null || o.carry == null) return;
            o.carry.hits++;
            if (o.carry.hits >= PROP_KINDS[p.kind].hits)
            {
                world.events.Add(
                    new SimEvent { t = world.t, type = "hordeProp", id = p.id, kind = p.kind, phase = "break" }
                );
                o.carry = null;
                // A new one turns up somewhere else in the arena a little later.
                var a = world.rng.Range(0, Math.PI * 2);
                var r = world.rng.Range(4, 9);
                p.pos = new Vec3 { x = h.center.x + V8.Sin(a) * r, y = 0, z = h.center.z + V8.Cos(a) * r };
                p.gone = false;
            }
        }

        internal static double WaveSize(double wave) => 4 + 3 * wave;

        internal static string RollWeapon(World world, double wave)
        {
            var r = world.rng.Next();
            if (wave >= 5 && r < 0.2) return "pistol";
            if (wave >= 3 && r < 0.45) return "knife";
            return "fist";
        }

        /// <summary>Somewhere to come from: a named point of the level, not too near and not too far.</summary>
        internal static Vec3 SpawnPoint(World world)
        {
            var h = world.horde;
            var pts = world.level.points.Values().FindAll(
                p =>
                {
                    var dc = V8.Hypot(p.x - h.center.x, p.z - h.center.z);
                    var doff = Js.Min(
                        new List<double> { Js.Spread(Standing(world).ConvertAll(
                            o => SharedMath.Dist2d(p, o.pos)
                        )), double.PositiveInfinity }
                    );
                    return dc < HORDE.fence - 2
                    && doff > HORDE.spawnNear
                    && doff < HORDE.spawnFar
                    && Math.Abs(p.y) < 0.5;
                }
            );
            if (pts.Count != 0)
            {
                var p = world.rng.Pick(pts);
                return new Vec3 { x = p.x + world.rng.Range(-0.8, 0.8), y = 0, z = p.z + world.rng.Range(-0.8, 0.8) };
            }
            var a = world.rng.Range(0, Math.PI * 2);
            return new Vec3 { x = h.center.x + V8.Sin(a) * 14, y = 0, z = h.center.z + V8.Cos(a) * 14 };
        }

        internal static void Spawn(World world, Civilian c)
        {
            var h = world.horde;
            c.state = "idle";
            c.t = 0;
            c.hp = 100;
            c.pos = SpawnPoint(world);
            var near = NearestOfficer(world, c.pos);
            c.yaw = V8.Atan2(near.pos.x - c.pos.x, near.pos.z - c.pos.z);
            c.path = new List<Vec3>();
            c.goal = null;
            c.scared = false;
            c.phoneOut = false;
            c.stagger = 0;
            c.pose = SkeletonRules.POSES["agitated"].Slice();
            c.blend = SkeletonRules.POSES["agitated"].Slice();
            var shootout = h.wave >= SPECIALS.shootoutEvery && h.wave % SPECIALS.shootoutEvery == 0;
            var tough = h.wave % SPECIALS.toughEvery == 0 && h.toSpawn == Wave(world, WaveSize(h.wave));
            var wedding = h.wave % SPECIALS.weddingEvery == 0;
            var role = h.rolePlan?.Shift() ?? "attacker";
            if (tough) c.hp = SPECIALS.toughHp;
            else if (role == "leader") c.hp = ROLES.leaderHp;
            c.fighter = new Fighter {
                role = role,
                flankSide = role == "circler" ? ((h.toSpawn + h.wave) % 2 == 0 ? 1 : -1) : (double?)null,
                flanked = role == "circler" ? false : (bool?)null,
                bornAt = role == "circler" ? world.t : (double?)null,
                fleeUntil = role == "runner" ? -1 : (double?)null,
                special = tough ? "tough" : wedding ? "wedding" : null,
                weapon = shootout ? "pistol" : tough ? "fist" : RollWeapon(world, h.wave),
                slot = false,
                windAt = -1,
                hand = "R",
                from = new XZ { x = 0, z = 0 },
                cd = world.rng.Range(0.5, 1.5),
                follow = 0,
                missed = false,
                strafe = world.rng.Next() < 0.5 ? 1 : -1,
                strafeAt = 0,
                downAt = -1,
                pathAt = 0,
            };
            if (role == "leader") c.fighter.cd = Math.Min(c.fighter.cd, ROLES.leaderCd);
            h.toSpawn--;
            world.events.Add(
                new SimEvent {
                    t = world.t,
                    type = "hordeSpawn",
                    id = c.id,
                    weapon = c.fighter.weapon,
                    special = Js.Truthy(c.fighter.special) ? c.fighter.special : null,
                }
            );
            if (tough)
                CiviliansAi.CivSay(
                    world,
                    c,
                    world.rng.Pick(new List<string> { "I don't feel pain!", "Hit me! I dare you!" }),
                    true
                );
            else if (wedding && world.rng.Next() < 0.3)
                CiviliansAi.CivSay(
                    world,
                    c,
                    world.rng.Pick(new List<string> { "I object!", "Speak now, pig!", "Open bar, boys!" }),
                    true
                );
        }

        /// <summary>
        /// Which officer put this fighter down: the last officer hit on him in the past few seconds
        /// (events an officer makes carry their index, `oi`, the host's left out). -1 when nobody did
        /// (he went down some other way).
        /// </summary>
        internal static double DownedByWhom(World world, string id)
        {
            var ev = world.events;
            for (int i = ev.Count - 1; i >= 0; i--)
            {
                var e = ev[i];
                if (e.t < world.t - 3) break;
                if (e.type == "civilianHit" && e.id == id && Js.Same(e.by, "officer")) return e.oi ?? 0;
            }
            return -1;
        }

        /// <summary>One tick of the arena (runs instead of the bystanders' own brains).</summary>
        public static void UpdateHorde(World world)
        {
            var h = world.horde;
            if (h == null) return;
            // Over once nobody is left standing (in co-op a partner can still get you up).
            if (!world.officers.Exists(o => o.alive || OfficerDown.UpSoon(o)))
            {
                MissionRules.EndMission(world, 3, "hordeOver");
                return;
            }
            // The police line: the officers stay in the arena.
            foreach (var o in world.officers)
            {
                var ox = o.pos.x - h.center.x;
                var oz = o.pos.z - h.center.z;
                var ol = V8.Hypot(ox, oz);
                // (In a shift they come from outside, and a car may leave: the line only holds whoever walks up to it.)
                if (ol > HORDE.fence && (h.protest == null || world.opts.inShift != true || o.seated != true && ol < HORDE.fence + 1))
                {
                    o.pos.x = h.center.x + ox / ol * HORDE.fence;
                    o.pos.z = h.center.z + oz / ol * HORDE.fence;
                }
            }
            if (h.protest != null)
            {
                Protest.Update(world);
                return;
            }
            var fighters = world.civilians.FindAll(c => c.fighter != null || c.state == "gone");
            var up = fighters.FindAll(c => c.fighter != null && c.state != "down" && c.state != "gone");
            // Waves.
            if (h.toSpawn <= 0 && up.Count == 0 && h.nextWaveAt < 0)
            {
                h.nextWaveAt = world.t + HORDE.breather;
                world.events.Add(new SimEvent { t = world.t, type = "hordeWave", wave = h.wave, cleared = true });
            }
            if (h.nextWaveAt >= 0 && world.t >= h.nextWaveAt)
            {
                h.wave++;
                h.toSpawn = Wave(world, WaveSize(h.wave));
                h.nextWaveAt = -1;
                var stream = RngRules.CreateRng(h.roleRng ?? 0);
                h.rolePlan = PlanRoles(stream, h.wave, h.toSpawn);
                h.roleRng = stream.State();
                Refill(world);
                world.events.Add(new SimEvent { t = world.t, type = "hordeWave", wave = h.wave, cleared = false });
                if (h.wave % SPECIALS.weddingEvery == 0)
                    world.events.Add(
                        new SimEvent {
                            t = world.t,
                            type = "radio",
                            text = "Dispatch: be advised, a wedding reception just let out. All of it.",
                        }
                    );
                else if (h.wave >= SPECIALS.shootoutEvery && h.wave % SPECIALS.shootoutEvery == 0)
                    world.events.Add(
                        new SimEvent {
                            t = world.t,
                            type = "radio",
                            text = "Dispatch: shots fired, multiple armed subjects. Find cover.",
                        }
                    );
            }
            foreach (var c in world.civilians.Each())
            {
                if (c.fighter != null && c.state == "down" && c.fighter.downAt < 0)
                {
                    c.fighter.downAt = world.t;
                    h.downed++;
                    var by = DownedByWhom(world, c.id);
                    if (by >= 0)
                    {
                        h.downedBy ??= world.officers.ConvertAll(_1 => 0d);
                        h.downedBy.Put(by, (h.downedBy.At(by) ?? 0) + 1);
                    }
                    ScareRunners(world, c);
                }
            }
            // Bodies: past the cap, the oldest is cleared away (and its slot can come back as someone new).
            var down = world.civilians.FindAll(
                c => c.fighter != null
                && c.state == "down"
            ).SortJs((a, b) => a.fighter.downAt - b.fighter.downAt);
            for (int i = 0; i < down.Count - More(world, HORDE.bodyCap, BIG.bodies); i++) ClearBody(world, down[i]);
            if (h.toSpawn > 0 && up.Count < More(world, HORDE.aliveCap, BIG.alive) && world.tick % 10 == 0)
            {
                var free = world.civilians.Find(c => c.state == "gone");
                if (free != null) Spawn(world, free);
            }
            AssignSlots(world, up);
            foreach (var c in world.civilians.Each())
            {
                if (c.fighter == null) continue;
                c.t += Types.DT;
                if (c.state == "gone") continue;
                if (c.state == "down") LieDown(world, c);
                else TickFighter(world, c);
            }
            Spread(world);
        }

        const double CHAIR_ROOM = 0.58;
        static readonly List<HordeProp> NO_PROPS = new List<HordeProp>();
        /// <summary>
        /// They all run for the same officer, and the ring sends several to the same spot: whoever is on their feet
        /// makes room for the next one, so a mob is never two people standing in one place (Eric, Dec 24).
        /// </summary>
        internal static void Spread(World world)
        {
            var up = world.civilians.FindAll(c => c.fighter != null && c.state != "down" && c.state != "gone");
            up.ForAll(
                (a, i) =>
                {
                    foreach (var b in up.Slice(i + 1))
                        if (SharedMath.Dist2d(a.pos, b.pos) < PersonalSpace.ELBOW_ROOM)
                            PersonalSpace.MakeRoom(world, a.pos, b.pos);
                }
            );
            // Nor through a chair that waits to be picked up, the cart or a tree.
            foreach (var c in up)
            {
                double x = c.pos.x, z = c.pos.z;
                foreach (var p in world.horde?.props ?? NO_PROPS)
                {
                    if (p.kind != "chair" || p.gone) continue;
                    double px = c.pos.x - p.pos.x, pz = c.pos.z - p.pos.z, d = Math.Sqrt(px * px + pz * pz);
                    if (d >= CHAIR_ROOM || d < 1e-4) continue;
                    var k = Math.Min(CHAIR_ROOM - d, 0.16) / d;
                    (c.pos.x, c.pos.z) = (c.pos.x + px * k, c.pos.z + pz * k);
                }
                Gather.RoundThings(world.level, c.pos);
                if (c.pos.x != x || c.pos.z != z) Player.Collide(c.pos, 0.28, StopCar.GeometryNow(world).solids, world.level.bounds);
            }
        }

        /// <summary>
        /// A fighter who was hit goes to the ground and stays there. Nothing else poses a downed fighter
        /// (the bystander code skips fighters and `tickFighter` skips the downed), so without this he froze
        /// on his feet, as if nothing had happened (playtest Dec 13).
        /// </summary>
        internal static void LieDown(World world, Civilian c)
        {
            for (int i = 0; i < SkeletonRules.POSES["down"].Count; i++)
                c.blend.Put(
                    i,
                    SharedMath.Damp(c.blend.At(i) ?? 0, SkeletonRules.POSES["down"].At(i) ?? 0, 9, Types.DT)
                );
            c.pose = c.blend.Slice();
            c.stride = null;
        }

        /// <summary>A rioter went down: every runner close by panics and flees for a few seconds.</summary>
        internal static void ScareRunners(World world, Civilian downed)
        {
            foreach (var r in world.civilians.Each())
            {
                var f = r.fighter;
                if (f == null || f.role != "runner" || r == downed || r.state == "down" || r.state == "gone") continue;
                if (SharedMath.Dist2d(r.pos, downed.pos) > ROLES.scareRadius) continue;
                f.fleeUntil = world.t + ROLES.fleeFor;
                f.windAt = -1;
                f.slot = false;
            }
        }

        internal static bool Fleeing(World world, Fighter f) => (f.fleeUntil ?? -1) > world.t;

        /// <summary>A circler who has not yet got round to the officer's side or back may not attack.</summary>
        internal static bool Circling(Fighter f) => f.role == "circler" && f.flanked != true;

        /// <summary>Angle (radians, 0..pi) between where the officer looks and where this rioter stands.</summary>
        public static double OffFacing(Officer o, Vec3 at)
        {
            var to = V8.Atan2(-(at.x - o.pos.x), -(at.z - o.pos.z));
            return Math.Abs(SharedMath.WrapAngle(to - o.yaw));
        }

        internal static void ClearBody(World world, Civilian c)
        {
            Bodies.ClearPerson(world, c.id);
            c.state = "gone";
            c.pos = new Vec3 { x = c.pos.x, y = -200, z = c.pos.z };
            c.fighter = null;
            c.suit = null;
            world.events.Add(new SimEvent { t = world.t, type = "hordeCleared", id = c.id });
        }

        /// <summary>New wave: a full magazine and the belt topped up (the trunk is the department's, not yours).</summary>
        internal static void Refill(World world)
        {
            foreach (var o in world.officers)
            {
                o.ammo = world.equipment.pistol.magSize;
                o.mags = world.equipment.pistol.mags;
                o.taser = 1;
                o.taserSpares = Math.Max(o.taserSpares, 2);
                o.pepper = Math.Max(o.pepper, 3);
            }
        }

        /// <summary>The battle circle: slots go to the nearest fighters, preferring those the officer can see.</summary>
        internal static void AssignSlots(World world, List<Civilian> up)
        {
            var n = Math.Max(1d, Standing(world).Count);
            double Score(Civilian c)
            {
                var d = SharedMath.Dist2d(TargetOf(world, c).pos, c.pos);
                // The leader comes first.
                return d + (InView(world, c) ? 0 : 6) - (c.fighter.role == "leader" ? 5 : 0);
            }
            bool Busy(Civilian c) => c.fighter.windAt >= 0 || c.fighter.follow > 0;
            foreach (var kind in new List<string> { "melee", "gun" })
            {
                // Each officer standing gets their own share of attackers.
                var cap = (kind == "melee" ? HORDE.meleeSlots : HORDE.shooterSlots) * n;
                bool Can(Civilian c) => !Fleeing(world, c.fighter) && !Circling(c.fighter);
                up.FindAll(c => !Can(c)).ForAll(c => c.fighter.slot = false);
                var want = up.FindAll(c => Can(c) && c.fighter.weapon == "pistol" == (kind == "gun"));
                // Whoever is mid-swing keeps the slot until it's done.
                var keep = want.FindAll(Busy);
                var rest = want.FindAll(c => !Busy(c)).SortJs((a, b) => Score(a) - Score(b));
                want.ForAll(c => c.fighter.slot = false);
                new List<Civilian>(keep) { Js.Spread(rest) }.Slice(
                    0,
                    Math.Max(cap, keep.Count)
                ).ForAll(c => c.fighter.slot = true);
            }
        }

        /// <summary>Within about 100 degrees of where the officer looks.</summary>
        internal static bool InView(World world, Civilian c)
        {
            var o = TargetOf(world, c);
            var to = V8.Atan2(-(c.pos.x - o.pos.x), -(c.pos.z - o.pos.z));
            return Math.Abs(SharedMath.WrapAngle(to - o.yaw)) < 50 * Math.PI / 180;
        }

        internal static double MoveTo(World world, Civilian c, Vec3 to, double speed)
        {
            var f = c.fighter;
            if (world.t >= f.pathAt || c.path.Count == 0)
            {
                c.path = Nav.FindPath(world.level, c.pos, to) ?? new List<Vec3> { new Vec3(to) };
                f.pathAt = world.t + 0.5;
            }
            var yaw = WalkRules.WalkStep(world, c.pos, c.path, speed, 0.3).yaw;
            if (c.stride == null) c.runPhase = Gait.SetOff(c.runPhase);
            c.runPhase += Types.DT * Gait.StrideRate(speed);
            return yaw;
        }

        public static void TickFighter(World world, Civilian c)
        {
            var f = c.fighter;
            var o = world.horde != null ? TargetOf(world, c) : world.officer;
            var dist = SharedMath.Dist2d(c.pos, o.pos);
            var face = V8.Atan2(o.pos.x - c.pos.x, o.pos.z - c.pos.z);
            f.cd = Math.Max(0, f.cd - Types.DT);
            f.follow = Math.Max(0, f.follow - Types.DT);
            c.stagger = Math.Max(0, c.stagger - Types.DT);
            var pose = SkeletonRules.POSES["agitated"];
            var yaw = face;
            double moving = 0;
            var melee = f.weapon != "pistol";
            if (f.follow > 0)
            {
                double s = f.hand == "R" ? 1 : -1;
                var spin = f.missed ? s * 1.6 * (1 - f.follow / Fists.HOOK.missFollow) : 0;
                pose = f.weapon == "knife"
                    ? SkeletonRules.POSES["punch"]
                    : f.hand == "R" ? SkeletonRules.POSES["hookR"] : SkeletonRules.POSES["hookL"];
                yaw = face + s * 0.5 + spin;
            }
            else if (c.stagger > 0)
            {
                f.windAt = -1;
                pose = SkeletonRules.POSES["shoved"];
            }
            else if (f.windAt >= 0)
            {
                var windup = f.weapon == "fist"
                    ? Fists.HOOK.windup
                    : f.weapon == "knife" ? HORDE.knifeWindup : HORDE.gunAim;
                if (world.t - f.windAt >= windup - 1e-6) Release(world, c, dist);
                pose = f.weapon == "pistol"
                    ? SkeletonRules.POSES["aim"]
                    : f.hand == "R" ? SkeletonRules.POSES["hookWindR"] : SkeletonRules.POSES["hookWindL"];
                if (f.weapon != "pistol") yaw = face - (f.hand == "R" ? 0.6 : -0.6);
            }
            else if (Fleeing(world, f))
            {
                // Runner: panic. Away from the officer, inside the police line.
                var a = V8.Atan2(c.pos.x - o.pos.x, c.pos.z - o.pos.z);
                var h = world.horde;
                var tx = c.pos.x + V8.Sin(a) * ROLES.fleeRun;
                var tz = c.pos.z + V8.Cos(a) * ROLES.fleeRun;
                if (h != null)
                {
                    var dx = tx - h.center.x;
                    var dz = tz - h.center.z;
                    var l = V8.Hypot(dx, dz);
                    if (l > HORDE.fence - 2)
                    {
                        tx = h.center.x + dx / l * (HORDE.fence - 2);
                        tz = h.center.z + dz / l * (HORDE.fence - 2);
                    }
                }
                f.slot = false;
                yaw = MoveTo(world, c, new Vec3 { x = tx, y = 0, z = tz }, HORDE.run);
                moving = HORDE.run;
                pose = SkeletonRules.POSES["run"];
            }
            else if (Circling(f))
            {
                // Circler: get round to the officer's side or back, then become a plain attacker.
                var off = OffFacing(o, c.pos);
                // Picked once, from where the officer faces as he sets off; the officer turning to look at him
                // later must not swing the target across the ring (he used to double back and jitter).
                f.flankA ??= o.yaw + (f.flankSide ?? 1) * (ROLES.flankAngle * Math.PI / 180);
                var b = f.flankA;
                var want = new Vec3 {
                    x = o.pos.x - V8.Sin(b.Value) * ROLES.flankRadius,
                    y = 0,
                    z = o.pos.z - V8.Cos(b.Value) * ROLES.flankRadius,
                };
                if (off > ROLES.flankedAngle * Math.PI / 180
                    && dist < 8
                    || SharedMath.Dist2d(c.pos, want) < 1
                    || world.t - (f.bornAt ?? world.t) > ROLES.flankGiveUp)
                    f.flanked = true;
                else
                {
                    yaw = MoveTo(world, c, want, HORDE.run);
                    moving = HORDE.run;
                    pose = SkeletonRules.POSES["run"];
                }
            }
            else if (melee && f.slot)
            {
                if (dist > Fists.HOOK.reach * 0.9)
                {
                    yaw = MoveTo(world, c, o.pos, HORDE.run);
                    moving = HORDE.run;
                    pose = SkeletonRules.POSES["run"];
                }
                else if (f.cd <= 0) WindUp(world, c);
            }
            else if (!melee
                && f.slot
                && dist < HORDE.gunRange
                && f.cd <= 0
                && Raycast.LineOfSight(world, new Vec3(c.pos) { y = 1.5 }, new Vec3(o.pos) { y = 1.4 }))
            {
                WindUp(world, c);
            }
            else
            {
                // Waiting for a turn: hold the ring, strafe round it, shout.
                var r0 = HORDE.ring[0];
                var r1 = HORDE.ring[1];
                // The ring tightens while a leader is on his feet near the fight: a steady test (not "holds a
                // slot this tick", which flips as slots are handed round and made the followers shuffle in and out).
                var lead = world.civilians.Exists(
                    x => x.fighter?.role == "leader"
                    && x.state != "down"
                    && x.state != "gone"
                    && !Fleeing(world, x.fighter)
                    && SharedMath.Dist2d(x.pos, o.pos) < 12
                );
                var ring = f.weapon == "pistol"
                    ? 9
                    : (r0 + r1) / 2 - (lead && f.role != "leader" ? ROLES.followTighten : 0);
                if (world.t >= f.strafeAt)
                {
                    f.strafe = world.rng.Next() < 0.5 ? 1 : -1;
                    f.strafeAt = world.t + world.rng.Range(1.5, 3.5);
                }
                var a = V8.Atan2(c.pos.x - o.pos.x, c.pos.z - o.pos.z) + f.strafe * 0.35;
                var want = new Vec3 { x = o.pos.x + V8.Sin(a) * ring, y = 0, z = o.pos.z + V8.Cos(a) * ring };
                if (SharedMath.Dist2d(c.pos, want) > 0.6)
                {
                    var fast = dist > ring + 3;
                    MoveTo(world, c, want, fast ? HORDE.run : HORDE.walk);
                    moving = fast ? HORDE.run : HORDE.walk;
                    pose = fast ? SkeletonRules.POSES["run"] : SkeletonRules.POSES["agitated"];
                }
                if (world.rng.Next() < Types.DT * 0.06)
                    CiviliansAi.CivSay(
                        world,
                        c,
                        world.rng.Pick(
                            world.rng.Next() < 0.6
                                ? Cast.CastFor(world.seed, c.id)?.taunt ?? HORDE_TAUNTS
                                : HORDE_TAUNTS
                        )
                    );
            }
            // Turn and pose, with a walking leg swing when moving.
            c.yaw = SharedMath.WrapAngle(c.yaw + SharedMath.WrapAngle(yaw - c.yaw) * (1 - V8.Exp(-10 * Types.DT)));
            for (int i = 0; i < pose.Count; i++)
                c.blend.Put(i, SharedMath.Damp(c.blend.At(i) ?? 0, pose.At(i) ?? 0, 14, Types.DT));
            var @out = c.blend.Slice();
            c.stride = null;
            if (Js.Truthy(moving))
            {
                c.stride = new Stride { phase = c.runPhase, amt = Gait.StrideAmount(moving) };
                Gait.Swing(@out, c.stride);
            }
            c.pose = @out;
        }

        internal static void WindUp(World world, Civilian c)
        {
            var f = c.fighter;
            var o = world.horde != null ? TargetOf(world, c) : world.officer;
            f.windAt = world.t;
            f.hand = world.rng.Next() < 0.5 ? "L" : "R";
            f.from = new XZ { x = o.pos.x, z = o.pos.z };
            world.events.Add(new SimEvent { t = world.t, type = "hordeWindup", id = c.id, weapon = f.weapon });
            // Plan 16 N3: the same warning every danger gets, so the video and the QA can see it.
            Tells.CivilianTell(
                world,
                c.id,
                f.weapon == "pistol" ? "fire" : "swing",
                f.weapon == "fist" ? Fists.HOOK.windup : f.weapon == "knife" ? HORDE.knifeWindup : HORDE.gunAim
            );
            // Nobody hits you from behind without a sound first.
            if (!InView(world, c)) CiviliansAi.CivSay(world, c, world.rng.Pick(BEHIND), true);
            else if (world.rng.Next() < 0.3)
                CiviliansAi.CivSay(
                    world,
                    c,
                    world.rng.Pick(
                        world.rng.Next() < 0.6 ? Cast.CastFor(world.seed, c.id)?.taunt ?? HORDE_TAUNTS : HORDE_TAUNTS
                    )
                );
        }

        internal static void Release(World world, Civilian c, double dist)
        {
            var f = c.fighter;
            var o = world.horde != null ? TargetOf(world, c) : world.officer;
            f.windAt = -1;
            var c0 = Fists.HOOK.cd[0];
            var c1 = Fists.HOOK.cd[1];
            if (f.weapon == "pistol")
            {
                var seen = Raycast.LineOfSight(world, new Vec3(c.pos) { y = 1.5 }, new Vec3(o.pos) { y = 1.4 });
                var hit = seen
                && dist < HORDE.gunRange
                && world.rng.Next() < HORDE.gunHit * (1 - dist / (HORDE.gunRange * 1.5));
                f.cd = world.rng.Range(1.2, 2.4);
                world.events.Add(new SimEvent { t = world.t, type = "hordeShot", id = c.id, hit = hit });
                if (hit) HurtOfficer(world, c, "gun", HORDE.gunDamage, o);
                return;
            }
            var moved = V8.Hypot(o.pos.x - f.from.x, o.pos.z - f.from.z);
            var reach = f.weapon == "knife" ? 1.25 : Fists.HOOK.reach;
            var hit1 = o.alive && o.away != true && dist <= reach && moved <= Fists.HOOK.dodge && world.rng.Next() < Fists.HOOK.hit;
            f.missed = !hit1;
            f.follow = hit1 ? Fists.HOOK.follow : Fists.HOOK.missFollow;
            f.cd = world.rng.Range(c0, c1) + f.follow;
            world.events.Add(
                new SimEvent {
                    t = world.t,
                    type = "punch",
                    by = "driver",
                    hand = f.hand,
                    phase = "land",
                    hit = hit1,
                    target = hit1 ? "officer" : null,
                    from = c.id,
                }
            );
            if (hit1)
                HurtOfficer(
                    world,
                    c,
                    f.weapon == "knife" ? "knife" : "fist",
                    f.weapon == "knife" ? HORDE.knifeDamage : Fists.HOOK.damage,
                    o
                );
        }

        internal static void HurtOfficer(World world, Civilian c, string by, List<double> range, Officer o = null)
        {
            o ??= world.officer;
            var h = (IHeatStateOrHordeState)world.horde ?? (world.heat ??= new HeatState {
                n = 0,
                interveners = 0,
                landed = 0,
                rolled = 0,
            });
            var dmg = world.rng.Range(range[0], range[1]);
            if (by == "fist") h.landed++;
            o.hp = by == "fist" && h.landed <= 2 ? Math.Max(1, o.hp - dmg) : o.hp - dmg;
            if (by == "fist") Fists.OfficerFistsOf(o).reel = Fists.HOOK.reel;
            double oi = world.officers.IndexOf(o);
            var at = new XZ { x = Js.Round(c.pos.x * 100) / 100, z = Js.Round(c.pos.z * 100) / 100 };
            world.events.Add(
                new SimEvent {
                    t = world.t,
                    type = "officerHit",
                    hp = o.hp,
                    by = by,
                    at = at,
                    oi = oi > 0 ? oi : (double?)null,
                }
            );
            if (by == "fist")
                world.events.Add(
                    new SimEvent { t = world.t, type = "officerStagger", oi = oi > 0 ? oi : (double?)null }
                );
            if (o.hp <= 0 && o.alive) OfficerDown.OfficerFalls(world, o, c.pos);
        }
    }
}
