// From packages/sim/src/brain/life.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class LifeState
    {
        /// <summary>This walker's own dice (a `createRng` state).</summary>
        public double rng;
        /// <summary>0..1 each: how badly they want to do this next.</summary>
        public Table<double?> needs;
        public string phase;
        /// <summary>Seconds to this walker's next think (about one).</summary>
        public double think;
        /// <summary>Where they are heading (an index into the level's places) and for what, with a give-up timer (s).</summary>
        public LifeStateGoal goal;
        /// <summary>The act they do while stopped, and seconds left in it (idle, chat or a wary hold).</summary>
        public string act;
        public double t;
        /// <summary>Where to return to after stepping off (the point on the walk).</summary>
        public XZ home;
        /// <summary>Smoking against the wall beside the door (`Place.wall`), and up against it by now.</summary>
        public bool? wall;
        public bool? leans;
        /// <summary>The walker they are chatting with.</summary>
        public double? chatWith;
        /// <summary>Seconds before they will chat again / pick another goal / be wary again.</summary>
        public double chatCool;
        public double goalCool;
        public double waryCool;
        /// <summary>Chatty or nervous in this hold: nervous ones back away when you come close.</summary>
        public bool? nervous;
        /// <summary>The last place they went (so they do not go straight back), and how many they have visited.</summary>
        public double? last;
        public double visits;
        /// <summary>Wary of something weaker than a first-hand scare (a rumor, a greeting, a fight): shorter distances.</summary>
        public bool? weak;
        /// <summary>What a wary walker is looking at instead of the officer (where a fight is).</summary>
        public XZ look;
        /// <summary>A fistfight they just noticed, not yet looked at.</summary>
        public XZ gawk;
        /// <summary>Seconds before they will pass on news again / before they will pair up again / phone again.</summary>
        public double? gossipCool;
        public double? pairCool;
        public double? reportCool;
        /// <summary>The time of the shot memory they last decided about phoning over (one decision per shot).</summary>
        public double? reported;
        /// <summary>Walking with a friend: `mate` is the follower the leader walks with, `follow` the leader a follower tags after.</summary>
        public double? mate;
        /// <summary>Look back briefly when a companion falls behind, then give them room to catch up.</summary>
        public double? waitUntil;
        public double? waitAgain;
        public double? follow;
        /// <summary>Seconds this pairing has left (on the follower).</summary>
        public double? pairLeft;
    }

    public sealed partial class LifeStateGoal
    {
        public double dest;
        public string need;
        public double left;
    }

    public sealed partial class Place
    {
        /// <summary>Index in the level's list (what a goal stores).</summary>
        public double id;
        public string kind;
        public XZ spot;
        /// <summary>What they face while there.</summary>
        public XZ look;
        public List<string> needs;
        public List<string> acts;
        public List<double> dwell;
        /// <summary>A bare bit of wall beside it to lean on with a cigarette, on their way in or out.</summary>
        public PlaceWall wall;
        /// <summary>A bench or a stop: they sit or stand ON it, so its own collision does not stop them on the way in.</summary>
        public bool? through;
    }

    public sealed partial class PlaceWall
    {
        public XZ at;
        public XZ look;
    }

    public sealed partial class Cand
    {
        public double place;
        public XZ anchor;
        public double spur;
    }

    public sealed partial class Places
    {
        public List<Place> all;
        public JsMap<string, List<Cand>> byWalk;
    }

    public sealed partial class NearestOnResult
    {
        public XZ at;
        public double d;
    }

    public sealed partial class Walk
    {
        public string id;
        public List<XZ> points;
        public List<string> when;
    }

    public sealed partial class SeatOfResult
    {
        public XZ spot;
        public XZ look;
    }

    public sealed partial class BrainLifeShape
    {
        public double? w;
    }

    public sealed partial class NearestOfficerResult
    {
        public XZ pos;
        public double d;
    }

    public static class BrainLife
    {
        /// <summary>
        /// NPC life, part 1: a day in the life of the people on the sidewalks (patrol map walkers).
        ///
        /// - NEEDS (errand, rest, social, hunger, home) creep up over time. When one gets high enough, the
        ///   walker picks a real place for it from the level: a shop door, a bench, a bus stop, a vending
        ///   machine, a house stoop. They keep walking their loop until they pass the spot, step off to it,
        ///   idle there for a while (sit, phone, smoke, window-shop), step back and carry on.
        /// - CHATS: two walkers who pass close by sometimes stop, face each other for a few seconds, then
        ///   part. Pose and facing only: nothing is said.
        /// - MEMORY OF THE PLAYER: a walker whose brain remembers an officer shooting, tasing, spraying or
        ///   punching nearby keeps their distance (nervous) or stares (bold) for a while. Anyone who
        ///   remembers nothing like that is not affected.
        ///
        /// Part 2 (this file too):
        /// - GOSSIP: a first-hand witness passes a weaker memory (a "rumor") to walkers they chat with or pass
        ///   within 3 m. Rumor holders glance (bold) or keep a shorter distance (nervous). Only first-hand
        ///   witnesses pass it on, one hop, so it cannot snowball.
        /// - FRIENDS: some walkers on the same walk pair up for a while: one leads, the other follows at an
        ///   offset, stops when the leader stops (a shop door, a chat, a bench) and chats while waiting.
        /// - REPORTING: a nervous witness of a shooting sometimes pulls out a phone (the holdPhone pose) as if
        ///   calling it in. The only trace is a `witnessCall` sim event: no words, no voice, no new call.
        /// - GOOD MEMORIES: after the officer helps someone (first aid, Narcan, a medic's treatment) people
        ///   nearby remember it ("aid"). They face you for a moment as you pass, and rumors never make them
        ///   keep away from you.
        /// - MANNERS: walkers step aside for each other and for the officer instead of clipping, and walkers
        ///   close to a fistfight between others turn to look (or back off, if timid).
        ///
        /// Where a level has no usable places (other maps, a walk with nothing near it) nothing here
        /// happens and the old loop is all you get.
        ///
        /// Randomness: each walker's own stream (`life.rng`, a plain number), never `world.rng`. All state
        /// is plain JSON on the walker, so snapshots and co-op twins carry it. Thinking is staggered: each
        /// walker decides about once a second, and the rest of the time only does a distance check or a step.
        /// </summary>
        public static readonly List<string> NEEDS = new List<string> { "errand", "rest", "social", "hunger", "home" };

        // --- tuning ---------------------------------------------------------------------------------
        /// <summary>A need this high makes them go and do something.</summary>
        public const double NEED_GO = 0.65;

        /// <summary>Per-second rise of each need (before a trait nudge): about 3-6 minutes from empty to the line.</summary>
        internal static readonly Table<double?> RISE = new Table<double?> {
            ["errand"] = 1d / 260,
            ["rest"] = 1d / 300,
            ["social"] = 1d / 240,
            ["hunger"] = 1d / 420,
            ["home"] = 1d / 700,
        };

        /// <summary>A place must be this near (m) the walk to be used (a short step off the sidewalk).</summary>
        internal const double SEEK = 13;

        /// <summary>Give up on a place after this long without passing it (s).</summary>
        internal const double GIVE_UP = 420;

        /// <summary>Within this of the point on the walk, they step off to the place (m).</summary>
        internal const double ARRIVE = 0.8;

        /// <summary>Two walkers this close (m) may stop to chat.</summary>
        public const double CHAT_RANGE = 2.6;

        /// <summary>An officer who did something loud is kept this far away (m) by nervous witnesses, stared at from this far by bold ones.</summary>
        public const double KEEP_AWAY = 7;

        public const double STARE_FROM = 10;

        /// <summary>How long a witness remembers (s).</summary>
        public const double WARY_FOR = 120;

        internal static readonly JsSet<string> WARY_KINDS = new JsSet<string>(new List<string> {
            "shot",
            "taser",
            "spray",
            "punch",
        });

        /// <summary>Part 2: how long a rumor lasts (s), and how much shorter the distances it makes people keep.</summary>
        public const double RUMOR_FOR = 75;

        internal const double RUMOR_SCALE = 0.6;

        /// <summary>News passes between walkers this close (m).</summary>
        public const double GOSSIP_RANGE = 3;

        /// <summary>How long people remember being helped (s), and how near you must be for them to face you (m).</summary>
        public const double AID_FOR = 240;

        public const double GREET_FROM = 7;

        /// <summary>A nervous witness may phone for help up to this long after a shot (s), with this chance.</summary>
        internal const double REPORT_WINDOW = 60;

        internal const double REPORT_P = 0.45;

        /// <summary>Walkers this close (m) to a fistfight between others turn to watch it.</summary>
        public const double FIGHT_LOOK = 14;

        /// <summary>Friends: how far apart before they split, and the pair's length (s).</summary>
        internal const double PAIR_SPLIT = 14;

        internal static readonly List<double> PAIR_FOR = new List<double> { 60, 150 };

        /// <summary>Closer than this (m) and walkers give way to each other.</summary>
        internal const double ELBOW = 1;

        internal static readonly Regex FOOD = Js.Re(@"DONUT|BURGER|PIZZA|DINER|CAFE|COFFEE|TACO|DELI|FOOD|GRILL|BAKERY|WINGS|NOODLE", "i");

        /// <summary>Where to stand to use something at `at`: a step toward the walk, clear of its own box.</summary>
        internal static XZ StandOff(XZ at, XZ toward)
        {
            var dx = toward.x - at.x;
            var dz = toward.z - at.z;
            var d = V8.Hypot(dx, dz);
            return d < 0.01 ? at : new XZ { x = at.x + dx / d * 1.1, z = at.z + dz / d * 1.1 };
        }

        /// <summary>Where they lean: this far along from the middle of the door, and their feet this far off the wall (m).</summary>
        internal const double BESIDE = 1.7;

        internal const double OFF_WALL = 0.34;

        internal static readonly WeakMap<Level, Places> cache = new WeakMap<Level, Places>();

        internal static NearestOnResult NearestOn(List<XZ> pts, XZ p)
        {
            var best = new NearestOnResult { at = pts[0], d = double.PositiveInfinity };
            double n = pts.Count;
            for (int i = 0; i < n; i++)
            {
                var a = pts[i];
                var b = pts[(int)((i + 1) % n)];
                var dx = b.x - a.x;
                var dz = b.z - a.z;
                var len2 = dx * dx + dz * dz;
                var k = Js.Truthy(len2) ? Math.Max(0, Math.Min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / len2)) : 0;
                var at = new XZ { x = a.x + dx * k, z = a.z + dz * k };
                var d = V8.Hypot(p.x - at.x, p.z - at.z);
                if (d < best.d) best = new NearestOnResult { at = at, d = d };
            }
            return best;
        }

        /// <summary>Is a walker's body at (x, z) inside a wall or fixture?</summary>
        internal static bool Blocked(double x, double z, List<IAabb> solids)
        {
            var m = 0.25;
            foreach (var s in solids)
                if (x > s.minX - m && x < s.maxX + m && z > s.minZ - m && z < s.maxZ + m) return true;
            return false;
        }

        /// <summary>Can they walk from `a` to `b` in a straight line? (`stop` metres short of `b` are not checked.)</summary>
        internal static bool ClearLine(XZ a, XZ b, List<IAabb> solids, double stop = 0)
        {
            var len = V8.Hypot(b.x - a.x, b.z - a.z);
            var steps = Math.Ceiling(Math.Max(0, len - stop) / 0.4);
            for (int i = 0; i <= steps; i++)
            {
                var k = Js.Truthy(len) ? Math.Min(len - stop, i * 0.4) / len : 0;
                if (Blocked(a.x + (b.x - a.x) * k, a.z + (b.z - a.z) * k, solids)) return false;
            }
            return true;
        }

        internal static readonly WeakMap<Level, List<Walk>> clearWalks = new WeakMap<Level, List<Walk>>();

        /// <summary>
        /// The level's walks, with any stretch that goes through a building or a fence led round it instead (the park
        /// loop ran straight through the restroom's walls: Eric, Dec 24). Worked out once per level.
        /// </summary>
        public static List<Walk> WalksOf(Level level)
        {
            var known = clearWalks.Get(level);
            if (known != null) return known;
            var solids = SharedInterior.LevelGeometry(level).solids;
            bool Clear(XZ a, XZ b)
            {
                var n = Math.Ceiling(V8.Hypot(b.x - a.x, b.z - a.z) / 0.1);
                // Only what lies beside this stretch can be in its way: a big map has thousands of others.
                var x0 = Math.Min(a.x, b.x) - 0.01;
                var x1 = Math.Max(a.x, b.x) + 0.01;
                var z0 = Math.Min(a.z, b.z) - 0.01;
                var z1 = Math.Max(a.z, b.z) + 0.01;
                var near = solids.FindAll(s => x1 > s.minX && x0 < s.maxX && z1 > s.minZ && z0 < s.maxZ);
                if (near.Count == 0) return true;
                for (int k = 0; k <= n; k++)
                {
                    var x = a.x + (b.x - a.x) * k / Js.Or(n, 1);
                    var z = a.z + (b.z - a.z) * k / Js.Or(n, 1);
                    if (near.Exists(s => x > s.minX && x < s.maxX && z > s.minZ && z < s.maxZ)) return false;
                }
                return true;
            }
            var @out = (level.walks ?? new List<Walk>()).ConvertAll(
                w =>
                {
                    var points = w.points.FlatMap(
                        (a, i) =>
                        {
                            var b = w.points[(int)((i + 1) % w.points.Count)];
                            if (Clear(a, b)) return new List<XZ> { a };
                            var way = Nav.FindPath(level, new Vec3(a) { y = 0 }, new Vec3(b) { y = 0 });
                            return way != null
                                ? new List<XZ> {
                                    a,
                                    Js.Spread(way.Slice(0, -1).ConvertAll(p => new XZ { x = p.x, z = p.z })),
                                }
                                : new List<XZ> { a };
                        }
                    );
                    return points.Count == w.points.Count ? w : new Walk(w) { points = points };
                }
            );
            clearWalks.Set(level, @out);
            return @out;
        }

        /// <summary>A seat `back` behind the middle of a prop that faces +z before it is turned, and what somebody on it looks at.</summary>
        internal static SeatOfResult SeatOf(XZ at, double turn, double back)
        {
            XZ On(double d) => new XZ { x = at.x + V8.Sin(turn) * d, z = at.z + V8.Cos(turn) * d };
            return new SeatOfResult { spot = On(back), look = On(6) };
        }

        /// <summary>A picnic table's plank on the side they come from: they face the table, legs under it.</summary>
        internal static SeatOfResult PlankOf(XZ at, double turn, XZ from)
        {
            double side = (from.x - at.x) * V8.Sin(turn) + (from.z - at.z) * V8.Cos(turn) < 0 ? -1 : 1;
            var d = side * PLANK;
            return new SeatOfResult {
                spot = new XZ { x = at.x + V8.Sin(turn) * d, z = at.z + V8.Cos(turn) * d },
                look = at,
            };
        }

        /// <summary>How far a picnic table's seats are from its middle (m).</summary>
        internal const double PLANK = 0.76;

        /// <summary>Every place on the level a walker might go, and which walks pass close enough to use each.</summary>
        public static Places PlacesOf(Level level)
        {
            var hit = cache.Get(level);
            if (hit != null) return hit;
            var all = new List<Place>();
            void Add(AddP p)
            {
                all.Add(new Place(p) { id = all.Count });
            }

            foreach (var b in level.buildings ?? new List<Building>())
            {
                if (b.door == null) continue;
                var a = b.area;
                double off = 1;
                var d = b.door;
                var spot = b.facing == "n"
                    ? new XZ { x = d.Value, z = a.maxZ + off }
                    : b.facing == "s"
                        ? new XZ { x = d.Value, z = a.minZ - off }
                        : b.facing == "e"
                            ? new XZ { x = a.maxX + off, z = d.Value }
                            : new XZ { x = a.minX - off, z = d.Value };
                var look = b.facing == "n"
                    ? new XZ { x = d.Value, z = a.maxZ }
                    : b.facing == "s"
                        ? new XZ { x = d.Value, z = a.minZ }
                        : b.facing == "e" ? new XZ { x = a.maxX, z = d.Value } : new XZ { x = a.minX, z = d.Value };
                var food = FOOD.IsMatch(b.sign ?? "");
                // Beside the door, back to the front of the shop, whichever side has room.
                var @out = new XZ { x = Js.Sign(spot.x - look.x), z = Js.Sign(spot.z - look.z) };
                var part1 = Js.Truthy(@out.x)
                    ? new List<object> { a.minZ, a.maxZ }
                    : new List<object> { a.minX, a.maxX };
                var lo = part1[0];
                var hi = part1[1];
                var wall = new List<double> { BESIDE, -BESIDE }.FindAll(
                    s => d.Value + s > (double)lo + 0.5
                    && d.Value + s < (double)hi - 0.5
                ).ConvertAll(
                    s =>
                    {
                        var at = new XZ {
                            x = look.x + @out.x * OFF_WALL + (Js.Truthy(@out.x) ? 0 : s),
                            z = look.z + @out.z * OFF_WALL + (Js.Truthy(@out.x) ? s : 0),
                        };
                        return new PlaceWall {
                            at = at,
                            look = new XZ { x = at.x + @out.x * 6, z = at.z + @out.z * 6 },
                        };
                    }
                ).Find(s => ClearLine(spot, s.at, SharedInterior.LevelGeometry(level).solids));
                Add(
                    new AddP {
                        wall = wall != null ? wall : null,
                        kind = food ? "food" : "shop",
                        spot = spot,
                        look = look,
                        needs = food ? new List<string> { "hunger", "errand" } : new List<string> { "errand" },
                        acts = food
                            ? new List<string> { "browse", "wait" }
                            : new List<string> { "browse", "browse", "smoke" },
                        dwell = food ? new List<double> { 8, 16 } : new List<double> { 6, 14 },
                    }
                );
            }

            var walkPts = WalksOf(level).FlatMap(w => w.points);
            foreach (var p in level.props.Each())
            {
                var at = new XZ { x = p.pos.x, z = p.pos.z };
                if (p.kind == "house")
                {
                    // On the path up to their front door, clear of the porch and its rails (houseKit.ts), looking at the door.
                    if (walkPts.Count == 0) continue;
                    var w = Js.FromTable<BrainLifeShape>(p.@params);
                    var sin = V8.Sin(p.rotY ?? 0);
                    var cos = V8.Cos(p.rotY ?? 0);
                    XZ By(double x) => new XZ { x = at.x + x * cos - sin, z = at.z - x * sin - cos };
                    var front = (w.w ?? 8) / 2;
                    Add(
                        new AddP {
                            kind = "stoop",
                            spot = By(front + 1.95),
                            look = By(front),
                            needs = new List<string> { "home" },
                            acts = new List<string> { "wait", "phone", "smoke" },
                            dwell = new List<double> { 5, 10 },
                        }
                    );
                    continue;
                }
                if (p.kind != "prop") continue;
                var model = Js.Str((object)p.@params["model"] ?? "");
                var near = walkPts.Count != 0 ? NearestOn(walkPts, at).at : at;
                switch (model)
                {
                    case "bench":
                        Add(
                            Js.Make(new AddP { kind = "bench" }, o2 =>
                            {
                                o2.Assign(SeatOf(at, p.rotY ?? 0, 0));
                                o2.needs = new List<string> { "rest", "social" };
                                o2.acts = new List<string> { "sit" };
                                o2.dwell = new List<double> { 14, 35 };
                                o2.through = true;
                            })
                        );
                        break;
                    case "picnic_table":
                        Add(
                            Js.Make(new AddP { kind = "table" }, o3 =>
                            {
                                o3.Assign(PlankOf(at, p.rotY ?? 0, near));
                                o3.needs = new List<string> { "rest", "social" };
                                o3.acts = new List<string> { "sit" };
                                o3.dwell = new List<double> { 15, 35 };
                                o3.through = true;
                            })
                        );
                        break;
                    case "bus_stop":
                        Add(
                            new AddP {
                                kind = "bus",
                                spot = at,
                                look = near,
                                needs = new List<string> { "rest", "social" },
                                acts = new List<string> { "phone", "phone", "smoke", "wait" },
                                dwell = new List<double> { 10, 25 },
                                through = true,
                            }
                        );
                        // Under its back glass there is a seat.
                        Add(
                            Js.Make(new AddP { kind = "bus" }, o4 =>
                            {
                                o4.Assign(SeatOf(at, p.rotY ?? 0, -0.33));
                                o4.needs = new List<string> { "rest" };
                                o4.acts = new List<string> { "sit" };
                                o4.dwell = new List<double> { 14, 30 };
                                o4.through = true;
                            })
                        );
                        break;
                    case "atm":
                        Add(
                            new AddP {
                                kind = "atm",
                                spot = StandOff(at, near),
                                look = at,
                                needs = new List<string> { "errand" },
                                acts = new List<string> { "browse" },
                                dwell = new List<double> { 5, 9 },
                            }
                        );
                        break;
                    case "vending":
                        Add(
                            new AddP {
                                kind = "vending",
                                spot = StandOff(at, near),
                                look = at,
                                needs = new List<string> { "hunger", "errand" },
                                acts = new List<string> { "browse" },
                                dwell = new List<double> { 5, 9 },
                            }
                        );
                        break;
                    case "payphone":
                        Add(
                            new AddP {
                                kind = "payphone",
                                spot = StandOff(at, near),
                                look = at,
                                needs = new List<string> { "errand", "social" },
                                acts = new List<string> { "phone" },
                                dwell = new List<double> { 8, 18 },
                            }
                        );
                        break;
                    case "news_box":
                        Add(
                            new AddP {
                                kind = "news",
                                spot = StandOff(at, near),
                                look = at,
                                needs = new List<string> { "errand" },
                                acts = new List<string> { "browse" },
                                dwell = new List<double> { 5, 10 },
                            }
                        );
                        break;
                    default:
                        break;
                }
            }

            // Which walks pass near each place, with the point they would step off from. A place that needs a
            // fixture to stand on (a prop) is stepped up to; a bench or a stop is reached up to its edge.
            var solids = SharedInterior.LevelGeometry(level).solids;
            var byWalk = new JsMap<string, List<Cand>>();
            foreach (var w in WalksOf(level))
            {
                var list = new List<Cand>();
                foreach (var p in all.Each())
                {
                    var part5 = NearestOn(w.points, p.spot);
                    var anchor = part5.at;
                    var d = part5.d;
                    if (d > SEEK) continue;
                    // A bench or a stop is sat on: only check the way up to a metre short of it.
                    if (p.through != true && Blocked(p.spot.x, p.spot.z, solids)) continue;
                    if (!ClearLine(anchor, p.spot, solids, p.through == true ? 1 : 0)) continue;
                    list.Add(new Cand { place = p.id, anchor = anchor, spur = d });
                }
                byWalk.Set(w.id, list);
            }
            var out1 = new Places { all = all, byWalk = byWalk };
            cache.Set(level, out1);
            return out1;
        }

        // --- state ----------------------------------------------------------------------------------
        internal const double SALT = 0x4c1fe5;

        /// <summary>A fresh life for walker number `wi`, drawn from its own stream.</summary>
        public static LifeState MakeLife(double seed, double wi)
        {
            var rng = RngRules.CreateRng(
                Js.Ushr(Js.Xor32(Js.Xor32(seed, BrainTraits.HashId($"life{Js.Str(wi)}")), SALT), 0)
            );
            var needs = new Table<double?>();
            foreach (var n in NEEDS.Each()) needs[n] = Js.Round(rng.Next() * 0.8 * 1000) / 1000;
            var think = Js.Round(rng.Next() * 1000) / 1000;
            return new LifeState {
                rng = rng.State(),
                needs = needs,
                phase = "walk",
                think = think,
                t = 0,
                chatCool = Js.Round(rng.Next() * 20 * 1000) / 1000,
                goalCool = Js.Round(rng.Next() * 10 * 1000) / 1000,
                waryCool = 0,
                visits = 0,
            };
        }

        internal static LifeState LifeOf(World world, Walker w, double wi) => w.life ??= MakeLife(world.seed, wi);

        internal static NearestOfficerResult NearestOfficer(World world, XZ p)
        {
            NearestOfficerResult best = null;
            foreach (var o in world.officers)
            {
                if (!o.alive || o.away == true) continue;
                var d = V8.Hypot(o.pos.x - p.x, o.pos.z - p.z);
                if (best == null || d < best.d) best = new NearestOfficerResult { pos = o.pos, d = d };
            }
            return best;
        }

        /// <summary>Does this walker remember an officer doing something loud lately?</summary>
        public static bool IsWitness(World world, Walker w)
        {
            var b = w.brain;
            if (b == null) return false;
            return b.memory.events.Exists(
                e => WARY_KINDS.Has(e.kind)
                && e.who == "officer"
                && world.t - e.t <= WARY_FOR
            );
        }

        /// <summary>Did they only hear about it (from a witness)?</summary>
        public static bool Hearsay(World world, Walker w)
        {
            var b = w.brain;
            return b != null && b.memory.events.Exists(
                e => e.kind == "rumor"
                && e.who == "officer"
                && world.t - e.t <= RUMOR_FOR
            );
        }

        /// <summary>Does this walker remember the officer helping someone lately?</summary>
        public static bool WasHelped(World world, Walker w)
        {
            var b = w.brain;
            return b != null && b.memory.events.Exists(
                e => e.kind == "aid"
                && e.who == "officer"
                && world.t - e.t <= AID_FOR
            );
        }

        /// <summary>The pose name the picture uses for a walker who is stopped for their own reasons (undefined: none).</summary>
        public static string LifePose(Walker w)
        {
            var l = w.life;
            // (Held by an officer they stand up straight.)
            if (l == null || w.down == true || w.react != null || w.stop != null) return null;
            if (l.phase == "wary" && l.act == "greet" && l.t > 0.7) return "greet";
            if (l.phase == "chat" && (l.t + (w.yaw < 0 ? 1.3 : 0)) % 2.6 < 1.1) return "converse";
            if (l.phase == "report") return "holdPhone";
            if (l.phase != "idle") return null;
            if (l.act == "browse") return "browse";
            if (l.act == "smoke" && l.leans == true) return l.t % 5.5 < 1.5 ? "leanDrag" : "leanSmoke";
            // (On the way to the wall: walking.)
            if (l.act == "smoke" && l.wall == true) return null;
            if (l.act == "smoke") return l.t % 5.5 < 1.5 ? "drag" : "smoke";
            if (l.act == "wait" && l.t % 6 < 1.4) return "checkTime";
            return l.act == "sit" ? "seated" : l.act == "phone" ? "holdPhone" : null;
        }

        /// <summary>A fistfight between others broke out at `at`: walkers close by will turn to look (see `think`).</summary>
        public static void NoticeFight(World world, XZ at)
        {
            foreach (var (wi, w) in world.walkers.Entries())
            {
                if (w.down == true || w.react != null || w.post != null || w.job != null) continue;
                if (V8.Hypot(w.pos.x - at.x, w.pos.z - at.z) > FIGHT_LOOK) continue;
                LifeOf(world, w, wi).gawk = new XZ { x = at.x, z = at.z };
            }
        }

        /// <summary>A crowd reaction (shot, taser, fight) breaks up a chat. Called by the walker loop while they react.</summary>
        public static void LifeDisturbed(Walker w)
        {
            var l = w.life;
            if (l == null) return;
            // Off the wall, whatever it was; they settle against it again when it is over.
            l.leans = null;
            if (l.phase == "chat") EndChat(l);
            else if (l.phase == "wary") EndWary(l);
            else if (l.phase == "report")
            {
                l.phase = "walk";
                l.t = 0;
                l.act = null;
            }
            else if (l.phase == "tag")
            {
                // A scare splits up the pair; the leader notices on their own next tick.
                LeaveGroup(l);
                l.phase = "walk";
                l.t = 0;
                l.act = null;
            }
            l.gawk = null;
        }

        internal static void EndWary(LifeState l)
        {
            l.phase = "walk";
            l.t = 0;
            l.act = null;
            l.look = null;
            l.weak = null;
        }

        /// <summary>A follower stops following (the leader finds out by itself).</summary>
        internal static void LeaveGroup(LifeState l)
        {
            if (l.follow == null) return;
            l.follow = null;
            l.pairLeft = null;
            l.pairCool = 60;
        }

        internal static void EndChat(LifeState l)
        {
            l.phase = "walk";
            l.t = 0;
            l.act = null;
            l.chatWith = null;
            var rng = RngRules.CreateRng(l.rng);
            l.chatCool = 40 + rng.Next() * 30;
            l.rng = rng.State();
        }

        internal static void FaceToward(Walker w, double x, double z, double rate)
        {
            var to = V8.Atan2(x - w.pos.x, z - w.pos.z);
            w.yaw = SharedMath.WrapAngle(w.yaw + SharedMath.WrapAngle(to - w.yaw) * Math.Min(1, rate * Types.DT));
        }

        /// <summary>Walks `w` toward (x, z) at `speed`, round walls. Returns the distance left.</summary>
        internal static double StepTo(World world, Walker w, double x, double z, double speed, bool through = false)
        {
            var dx = x - w.pos.x;
            var dz = z - w.pos.z;
            var d = V8.Hypot(dx, dz);
            if (d < 1e-6) return 0;
            var k = Math.Min(1, speed * Types.DT / d);
            w.pos.x += dx * k;
            w.pos.z += dz * k;
            if (!through)
            {
                var solids = SharedInterior.LevelGeometry(world.level).solids;
                Player.Collide(w.pos, 0.3, solids, world.level.bounds);
            }
            FaceToward(w, x, z, 8);
            w.phase += Types.DT * 6;
            return V8.Hypot(x - w.pos.x, z - w.pos.z);
        }

        /// <summary>Is there a car right in their way? (They are put back outside it.)</summary>
        internal static bool CarInWay(World world, Walker w)
        {
            var x = w.pos.x;
            var z = w.pos.z;
            VehicleRules.CollideCars(world, w.pos, 0.25);
            return w.pos.x != x || w.pos.z != z;
        }

        // --- thinking (about once a second per walker) ------------------------------------------------
        internal static void Think(World world, Walker w, double wi, LifeState l)
        {
            var rng = RngRules.CreateRng(l.rng);
            var dt = 0.8 + rng.Next() * 0.4;
            l.think = dt;
            l.chatCool = Math.Max(0, l.chatCool - dt);
            l.goalCool = Math.Max(0, l.goalCool - dt);
            l.waryCool = Math.Max(0, l.waryCool - dt);
            foreach (var k in new List<string> { "gossipCool", "pairCool", "reportCool" })
                if (Js.Truthy(l[k])) l[k] = Math.Max(0, (double)l[k] - dt);
            if (l.gawk != null && w.react != null) l.gawk = null;
            if (l.phase == "tag" && l.pairLeft != null && (l.pairLeft -= dt).Value <= 0)
            {
                LeaveGroup(l);
                l.phase = "walk";
                l.t = 0;
                l.act = null;
            }
            // Anyone who saw it first-hand tells whoever is close.
            if (l.phase != "chat" && IsWitness(world, w)) SpreadNews(world, w, wi, l, rng);

            // Needs creep up. Chatty people want company sooner; nervous ones want to be home sooner.
            var chatty = w.brain != null ? BrainTraits.Trait(w.brain, "chatty") : 0.5;
            var nervous = w.brain != null ? BrainTraits.Trait(w.brain, "nervous") : 0.5;
            foreach (var n in NEEDS)
            {
                var mul = n == "social" ? 0.6 + 0.8 * chatty : n == "home" ? 0.7 + 0.6 * nervous : 1;
                l.needs[n] = Math.Min(1, l.needs[n].Value + RISE[n].Value * mul * dt);
            }

            if (l.phase == "walk" || l.phase == "tag")
            {
                if (l.goal != null)
                {
                    l.goal.left -= dt;
                    if (l.goal.left <= 0)
                    {
                        // Never got there (a reaction, a detour): forget it and carry on.
                        l.needs[l.goal.need] *= 0.6;
                        l.goal = null;
                        l.goalCool = 10;
                    }
                }
                if (w.react == null
                    && !Js.Truthy(w.waitT)
                    && (ReportCheck(world, w, wi, l, rng)
                    || GawkCheck(w, l, rng)
                    || WitnessCheck(world, w, l, rng)))
                {
                    LeaveGroup(l);
                    l.rng = rng.State();
                    return;
                }
                if (l.phase == "walk")
                {
                    if (l.goal == null && l.goalCool <= 0) PickGoal(world, w, wi, l, rng);
                    if (l.chatCool <= 0 && !Js.Truthy(w.waitT) && w.react == null) MaybeChat(world, w, wi, l, rng);
                }
            }
            l.rng = rng.State();
        }

        /// <summary>Picks the strongest need and a place for it on this walker's own walk, if any.</summary>
        internal static void PickGoal(World world, Walker w, double wi, LifeState l, Rng rng)
        {
            string need = null;
            var top = NEED_GO;
            foreach (var n in NEEDS.Each())
            {
                var v = l.needs[n].Value + rng.Next() * 0.05;
                if (v >= top)
                {
                    top = v;
                    need = n;
                }
            }
            if (!Js.Truthy(need)) return;
            var places = PlacesOf(world.level);
            var cands = (places.byWalk.Get(w.walk) ?? new List<Cand>()).FindAll(
                c => places.all[(int)c.place].needs.Contains(need)
            );
            var taken = new JsSet<double>();
            foreach (var (i, o) in world.walkers.Entries())
            {
                if (i != wi && o.life?.goal != null && o.life.phase != "walk") taken.Add(o.life.goal.dest);
            }
            var options = cands.FindAll(c => !taken.Has(c.place) && c.place != l.last);
            if (options.Count == 0)
            {
                // Nowhere to do that here: the want eases off a little so the next one gets its turn.
                l.needs[need] *= 0.7;
                l.goalCool = 5;
                return;
            }
            // Nearer places are likelier; the dice break ties.
            double sum = 0;
            var weights = options.ConvertAll(
                c =>
                {
                    var p = places.all[(int)c.place];
                    var wgt = 1 / (12 + V8.Hypot(p.spot.x - w.pos.x, p.spot.z - w.pos.z));
                    sum += wgt;
                    return wgt;
                }
            );
            var r = rng.Next() * sum;
            var pick = options[options.Count - 1];
            foreach (var (i, c) in options.Entries())
            {
                r -= weights[(int)i];
                if (r <= 0)
                {
                    pick = c;
                    break;
                }
            }
            l.goal = new LifeStateGoal { dest = pick.place, need = need, left = GIVE_UP };
        }

        /// <summary>Two walkers close together, both free, may stop to talk.</summary>
        internal static void MaybeChat(World world, Walker w, double wi, LifeState l, Rng rng)
        {
            foreach (var (oi, o) in world.walkers.Entries())
            {
                if (oi == wi || o.down == true || o.react != null || Js.Truthy(o.waitT) || o.stop != null) continue;
                var ol = o.life;
                if (ol == null || ol.phase != "walk" || ol.chatCool > 0) continue;
                // Friends who are out together chat with each other, not with strangers.
                if (l.mate != null || ol.mate != null) continue;
                if (V8.Hypot(o.pos.x - w.pos.x, o.pos.z - w.pos.z) > CHAT_RANGE) continue;
                var ca = w.brain != null ? BrainTraits.Trait(w.brain, "chatty") : 0.5;
                var cb = o.brain != null ? BrainTraits.Trait(o.brain, "chatty") : 0.5;
                var p = Math.Min(
                    0.8,
                    0.25 + 0.35 * ((ca + cb) / 2) + 0.3 * Math.Max(l.needs["social"].Value, ol.needs["social"].Value)
                );
                if (rng.Next() >= p)
                {
                    // Not this time: neither of them tries again for a few seconds (they may be past each other by then).
                    l.chatCool = ol.chatCool = 5;
                    continue;
                }
                var dur = 4 + rng.Next() * 5;
                foreach (var (xl, other) in new List<(LifeState, double)> { (l, oi), (ol, wi) })
                {
                    xl.phase = "chat";
                    xl.act = "chat";
                    xl.t = dur;
                    xl.chatWith = other;
                    xl.needs["social"] *= 0.2;
                }
                // A long chat is the surest way for news to travel.
                if (IsWitness(world, w)) TellRumor(world, o);
                if (IsWitness(world, o)) TellRumor(world, w);
                return;
            }
        }

        /// <summary>Gives `to` a rumor of what the officer did (unless they saw it, or already heard).</summary>
        internal static void TellRumor(World world, Walker to)
        {
            if (to.brain == null || to.down == true || IsWitness(world, to) || Hearsay(world, to)) return;
            BrainMemory.Noticed(to.brain, "rumor", world.t, "officer");
        }

        /// <summary>A first-hand witness tells walkers within a few metres, now and then.</summary>
        internal static void SpreadNews(World world, Walker w, double wi, LifeState l, Rng rng)
        {
            if (Js.Truthy(l.gossipCool)) return;
            var told = false;
            foreach (var (oi, o) in world.walkers.Entries())
            {
                if (oi == wi || o.down == true || o.brain == null) continue;
                if (Math.Abs(o.pos.x - w.pos.x) > GOSSIP_RANGE || Math.Abs(o.pos.z - w.pos.z) > GOSSIP_RANGE) continue;
                if (V8.Hypot(o.pos.x - w.pos.x, o.pos.z - w.pos.z) > GOSSIP_RANGE) continue;
                if (IsWitness(world, o) || Hearsay(world, o)) continue;
                if (rng.Next() < 0.65)
                {
                    TellRumor(world, o);
                    told = true;
                }
            }
            l.gossipCool = told ? 8 : 1;
        }

        /// <summary>A nervous witness of a shooting sometimes pulls out a phone and "calls it in". Returns true if they start.</summary>
        internal static bool ReportCheck(World world, Walker w, double wi, LifeState l, Rng rng)
        {
            var b = w.brain;
            if (b == null || Js.Truthy(l.reportCool) || BrainTraits.Trait(b, "bold") >= 0.5) return false;
            double? shot = null;
            foreach (var e in b.memory.events)
                if (e.kind == "shot" && world.t - e.t <= REPORT_WINDOW && e.t != l.reported) shot = e.t;
            if (shot == null) return false;
            l.reported = shot;
            if (rng.Next() >= REPORT_P) return false;
            l.phase = "report";
            l.act = "report";
            l.t = 6 + rng.Next() * 5;
            l.reportCool = 120;
            world.events.Add(new SimEvent { t = world.t, type = "witnessCall", walker = wi, at = new Vec3(w.pos) });
            return true;
        }

        /// <summary>A walker who noticed a fistfight nearby turns to watch (timid ones back away from it).</summary>
        internal static bool GawkCheck(Walker w, LifeState l, Rng rng)
        {
            var g = l.gawk;
            if (g == null) return false;
            l.gawk = null;
            l.phase = "wary";
            l.act = "gawk";
            l.look = g;
            l.weak = true;
            l.nervous = (w.brain != null ? BrainTraits.Trait(w.brain, "bold") : 0.5) < 0.35;
            l.t = 3 + rng.Next() * 3;
            l.waryCool = Math.Max(l.waryCool, l.t + 3);
            return true;
        }

        /// <summary>
        /// Remembers an officer's violence: keep your distance, or stare. A rumor does the same, weaker; unless
        /// they remember the officer helping someone, then it does nothing. Someone who was helped faces you
        /// for a moment as you pass. Returns true if they stop to do so.
        /// </summary>
        internal static bool WitnessCheck(World world, Walker w, LifeState l, Rng rng)
        {
            if (l.waryCool > 0) return false;
            var o = NearestOfficer(world, w.pos);
            if (o == null) return false;
            var first = IsWitness(world, w);
            var helped = WasHelped(world, w);
            var rumor = !first && !helped && Hearsay(world, w);
            if (first || rumor)
            {
                var bold = w.brain != null ? BrainTraits.Trait(w.brain, "bold") : 0.5;
                var nervous = bold < 0.5;
                var from = (nervous ? KEEP_AWAY : STARE_FROM) * (first ? 1 : RUMOR_SCALE);
                if (o.d > from) return false;
                l.phase = "wary";
                l.act = "stare";
                l.nervous = nervous;
                if (!first) l.weak = true;
                // A rumor earns a glance or a few steps back, not a long look.
                l.t = first ? (nervous ? 8 + rng.Next() * 5 : 4 + rng.Next() * 4) : 2 + rng.Next() * (nervous ? 3 : 2);
                l.waryCool = l.t + 25;
                return true;
            }
            if (helped && o.d <= GREET_FROM)
            {
                l.phase = "wary";
                l.act = "greet";
                l.nervous = false;
                l.weak = true;
                l.t = 1.5 + rng.Next() * 1.5;
                l.waryCool = l.t + 45;
                return true;
            }
            return false;
        }

        /// <summary>
        /// When a chat ends, two who got on well may set off together (if they are on the same walk and free):
        /// the lower number leads, the other follows. `oi` is who they were talking to.
        /// </summary>
        internal static void MaybeFriends(World world, Walker w, double wi, LifeState l, double oi)
        {
            var o = world.walkers.At(oi);
            var ol = o?.life;
            if (o == null
                || ol == null
                || o.walk != w.walk
                || o.down == true
                || o.react != null
                || Js.Truthy(o.waitT)
                || Js.Truthy(w.waitT))
                return;
            if (Js.Truthy(l.pairCool)
                || Js.Truthy(ol.pairCool)
                || l.goal != null
                || ol.goal != null
                || l.mate != null
                || ol.mate != null)
                return;
            if (l.follow != null || ol.follow != null) return;
            var rng = RngRules.CreateRng(l.rng);
            var ca = w.brain != null ? BrainTraits.Trait(w.brain, "chatty") : 0.5;
            var cb = o.brain != null ? BrainTraits.Trait(o.brain, "chatty") : 0.5;
            var yes = rng.Next() < 0.25 + 0.4 * ((ca + cb) / 2);
            var left = PAIR_FOR[0] + rng.Next() * (PAIR_FOR[1] - PAIR_FOR[0]);
            l.rng = rng.State();
            if (!yes) return;
            var leadIdx = Math.Min(wi, oi);
            var lead = leadIdx == wi ? l : ol;
            var tag = leadIdx == wi ? ol : l;
            lead.mate = Math.Max(wi, oi);
            lead.phase = "walk";
            tag.phase = "tag";
            tag.follow = leadIdx;
            tag.pairLeft = left;
            tag.t = 0;
            ol.chatCool = Math.Max(ol.chatCool, 40);
            lead.act = null;
            tag.act = null;
            lead.chatWith = null;
            tag.chatWith = null;
        }

        /// <summary>Walkers give way: a step to their own side when someone is right in front of them. Staggered, every third tick.</summary>
        internal static void Sidestep(World world, Walker w, double wi, double? skip = null)
        {
            if ((world.tick + wi) % 3 != 0 || world.walkers.Count > 80) return;
            var fx = V8.Sin(w.yaw);
            var fz = V8.Cos(w.yaw);
            // The side each walker steps toward is its own (right-hand) side, so two walkers meeting head on part.
            var rx = fz;
            var rz = -fx;
            double push = 0;
            void Consider(double x, double z, double away)
            {
                var dx = x - w.pos.x;
                var dz = z - w.pos.z;
                if (Math.Abs(dx) > ELBOW + 0.4 || Math.Abs(dz) > ELBOW + 0.4) return;
                var d = V8.Hypot(dx, dz);
                if (d >= ELBOW + 0.2) return;
                if (dx * fx + dz * fz < -0.2) return;
                var side = dx * rx + dz * rz;
                push += (side > 0.02 ? -1 : 1) * away * (1 - d / (ELBOW + 0.2) * 0.5);
            }
            foreach (var (oi, o) in world.walkers.Entries())
            {
                if (oi != wi && oi != skip && o.down != true && !StreetStop.OffStreet(o))
                    Consider(o.pos.x, o.pos.z, 0.1);
            }
            foreach (var o in world.officers.Each()) if (o.alive && o.away != true) Consider(o.pos.x, o.pos.z, 0.14);
            if (!Js.Truthy(push)) return;
            var k = Math.Max(-0.16, Math.Min(0.16, push));
            w.pos.x += rx * k;
            w.pos.z += rz * k;
            Player.Collide(w.pos, 0.3, SharedInterior.LevelGeometry(world.level).solids, world.level.bounds);
        }

        // --- one tick -------------------------------------------------------------------------------
        /// <summary>
        /// One tick of a walker's own life. Returns true when they have taken over this tick (the normal walk
        /// must not move them); false when they are just walking their loop.
        /// </summary>
        public static bool LifeStep(World world, Walker w, double wi)
        {
            var l = LifeOf(world, w, wi);
            l.think -= Types.DT;
            if (l.think <= 0) Think(world, w, wi, l);

            switch (l.phase)
            {
                case "chat":
                {
                    var other = l.chatWith == null ? null : world.walkers.At(l.chatWith.Value);
                    if (other == null
                        || other.down == true
                        || other.react != null
                        || other.life?.chatWith != wi
                        || other.life.phase != "chat")
                    {
                        EndChat(l);
                        return false;
                    }
                    l.t -= Types.DT;
                    FaceToward(w, other.pos.x, other.pos.z, 8);
                    if (l.t <= 0)
                    {
                        var oi = l.chatWith.Value;
                        EndChat(l);
                        MaybeFriends(world, w, wi, l, oi);
                        return l.phase == "tag";
                    }
                    return true;
                }
                case "wary":
                {
                    var o = NearestOfficer(world, w.pos);
                    var tgt = l.look ?? o?.pos;
                    l.t -= Types.DT;
                    // Staring at the officer ends when they are far off; looking at a fight ends with the timer.
                    if (tgt == null || l.t <= 0 || l.look == null && o != null && o.d > STARE_FROM * 1.6)
                    {
                        EndWary(l);
                        return false;
                    }
                    FaceToward(w, tgt.x, tgt.z, 7);
                    // A nervous witness who has you close gives ground, a few steps and no more.
                    var d = V8.Hypot(tgt.x - w.pos.x, tgt.z - w.pos.z);
                    if (l.nervous == true && d < KEEP_AWAY * 0.7 * (l.weak == true ? RUMOR_SCALE : 1))
                    {
                        var dx = w.pos.x - tgt.x;
                        var dz = w.pos.z - tgt.z;
                        var len = Js.Or(V8.Hypot(dx, dz), 1);
                        w.pos.x += dx / len * 1.4 * Types.DT;
                        w.pos.z += dz / len * 1.4 * Types.DT;
                        var solids = SharedInterior.LevelGeometry(world.level).solids;
                        Player.Collide(w.pos, 0.3, solids, world.level.bounds);
                        w.phase += Types.DT * 5;
                    }
                    return true;
                }
                case "report":
                {
                    l.t -= Types.DT;
                    if (l.t <= 0)
                    {
                        l.phase = "walk";
                        l.t = 0;
                        l.act = null;
                        return false;
                    }
                    // Phone to the ear, an eye on the officer if they are near.
                    var o = NearestOfficer(world, w.pos);
                    if (o != null && o.d < 25) FaceToward(w, o.pos.x, o.pos.z, 3);
                    return true;
                }
                case "tag":
                    return TagStep(world, w, wi, l);
                case "spur":
                {
                    var p = PlacesOf(world.level).all.At(l.goal?.dest ?? -1);
                    if (p == null) return Abandon(l);
                    var left = StepTo(world, w, p.spot.x, p.spot.z, w.speed * 0.8, p.through ?? false);
                    // Somebody parked in front of it: some other time.
                    if (CarInWay(world, w)) return Abandon(l);
                    if (left < 0.25)
                    {
                        l.phase = "idle";
                        var rng = RngRules.CreateRng(l.rng);
                        l.act = p.acts[(int)Math.Floor(rng.Next() * p.acts.Count)];
                        l.t = p.dwell[0] + rng.Next() * (p.dwell[1] - p.dwell[0]);
                        l.rng = rng.State();
                        l.leans = null;
                        var solids = SharedInterior.LevelGeometry(world.level).solids;
                        if (l.act == "smoke"
                            && p.wall != null
                            && l.home != null
                            && ClearLine(p.wall.at, l.home, solids))
                            l.wall = true;
                        else l.wall = null;
                    }
                    return true;
                }
                case "idle":
                {
                    var p = PlacesOf(world.level).all.At(l.goal?.dest ?? -1);
                    if (p == null) return Abandon(l);
                    var lean = l.act == "smoke" && l.wall == true ? p.wall : null;
                    var spot = lean?.at ?? p.spot;
                    var off = V8.Hypot(spot.x - w.pos.x, spot.z - w.pos.z);
                    // Pushed off the spot (a car, a scare): step back to it before carrying on with the wait.
                    if (off > (lean != null ? 3 : 1.2))
                    {
                        l.phase = "spur";
                        return true;
                    }
                    l.t -= Types.DT;
                    // Over to the wall first; a cigarette goes down better with something to lean on.
                    if (lean != null && off > 0.06 && l.t > 0)
                    {
                        l.leans = null;
                        StepTo(world, w, spot.x, spot.z, w.speed * 0.6);
                        return true;
                    }
                    var look = lean?.look ?? p.look;
                    FaceToward(w, look.x, look.z, 5);
                    if (lean != null
                        && Math.Abs(SharedMath.WrapAngle(V8.Atan2(look.x - w.pos.x, look.z - w.pos.z) - w.yaw)) < 0.3)
                        l.leans = true;
                    if (l.t <= 0)
                    {
                        // Done: that need is met. Head back to the walk.
                        var g = l.goal;
                        l.needs[g.need] = 0.05;
                        l.visits++;
                        l.last = g.dest;
                        l.goal = null;
                        l.act = null;
                        l.wall = null;
                        l.leans = null;
                        l.phase = "back";
                        l.goalCool = 10 + l.visits % 3 * 6;
                    }
                    return true;
                }
                case "back":
                {
                    var h = l.home;
                    // (A car in the way: the walk goes round it.)
                    if (h == null || StepTo(world, w, h.x, h.z, w.speed * 0.8, true) < 0.3 || CarInWay(world, w))
                    {
                        l.phase = "walk";
                        l.home = null;
                        return false;
                    }
                    return true;
                }
                default:
                {
                    if (l.mate != null)
                    {
                        var f = world.walkers.At(l.mate.Value);
                        if (f == null || f.down == true || f.life?.follow != wi || f.life.phase != "tag")
                        {
                            l.mate = null;
                            l.waitUntil = null;
                            l.waitAgain = null;
                        }
                        else if (f.react == null && w.react == null && !Js.Truthy(w.waitT) && f.walk == w.walk)
                        {
                            var gap = V8.Hypot(f.pos.x - w.pos.x, f.pos.z - w.pos.z);
                            if (gap > 3 && gap < PAIR_SPLIT && world.t >= (l.waitAgain ?? 0))
                            {
                                l.waitUntil = world.t + 1.15;
                                l.waitAgain = world.t + 9;
                            }
                            if (gap > 1.7 && gap < PAIR_SPLIT && world.t < (l.waitUntil ?? 0))
                            {
                                FaceToward(w, f.pos.x, f.pos.z, 6);
                                return true;
                            }
                            l.waitUntil = null;
                        }
                    }
                    var g = l.goal;
                    if (g == null || Js.Truthy(w.waitT))
                    {
                        if (!Js.Truthy(w.waitT)) Sidestep(world, w, wi, l.mate);
                        return false;
                    }
                    var places = PlacesOf(world.level);
                    var c = (places.byWalk.Get(w.walk) ?? new List<Cand>()).Find(x => x.place == g.dest);
                    if (c == null)
                    {
                        l.goal = null;
                        return false;
                    }
                    if (V8.Hypot(c.anchor.x - w.pos.x, c.anchor.z - w.pos.z) <= ARRIVE)
                    {
                        // Somebody got there first: not into their lap.
                        if (world.walkers.Exists(o => o.life?.goal?.dest == g.dest && o.life.phase != "walk"))
                        {
                            l.goal = null;
                            l.goalCool = 10;
                            return false;
                        }
                        l.home = new XZ { x = c.anchor.x, z = c.anchor.z };
                        l.phase = "spur";
                        return true;
                    }
                    Sidestep(world, w, wi, l.mate);
                    return false;
                }
            }
        }

        /// <summary>A follower: keep beside and a little behind the leader, wait when they stop, chat while waiting.</summary>
        internal static bool TagStep(World world, Walker w, double wi, LifeState l)
        {
            var lead = l.follow == null ? null : world.walkers.At(l.follow.Value);
            if (lead == null
                || lead.down == true
                || lead.react != null
                || lead.walk != w.walk
                || lead.life?.mate != wi
                || V8.Hypot(lead.pos.x - w.pos.x, lead.pos.z - w.pos.z) > PAIR_SPLIT)
            {
                LeaveGroup(l);
                l.phase = "walk";
                l.t = 0;
                l.act = null;
                return false;
            }
            var fx = V8.Sin(lead.yaw);
            var fz = V8.Cos(lead.yaw);
            var tx = lead.pos.x + fz * 0.9 - fx * 0.7;
            var tz = lead.pos.z - fx * 0.9 - fz * 0.7;
            var d = V8.Hypot(tx - w.pos.x, tz - w.pos.z);
            var lp = lead.life?.phase;
            var leadMoving = lp == "walk" && !Js.Truthy(lead.waitT);
            if (d > 0.3)
            {
                l.t = 0;
                l.act = null;
                StepTo(world, w, tx, tz, Js.Or(Math.Min(lead.speed * 2.1, lead.speed * (0.9 + d * 0.5)), 1.2));
                Sidestep(world, w, wi, l.follow);
                return true;
            }
            if (leadMoving)
            {
                // Matching strides: same heading, same pace.
                w.yaw = SharedMath.WrapAngle(
                    w.yaw + SharedMath.WrapAngle(lead.yaw - w.yaw) * Math.Min(1, 6 * Types.DT)
                );
                w.pos.x += (tx - w.pos.x) * Math.Min(1, 4 * Types.DT);
                w.pos.z += (tz - w.pos.z) * Math.Min(1, 4 * Types.DT);
                w.phase += Types.DT * 7;
                l.t = 0;
                l.act = null;
                return true;
            }
            // The leader has stopped: so do they, facing them, and after a moment they talk.
            l.t += Types.DT;
            FaceToward(w, lead.pos.x, lead.pos.z, 6);
            if (l.t > 1.5) l.act = "chat";
            return true;
        }

        internal static bool Abandon(LifeState l)
        {
            l.goal = null;
            l.act = null;
            l.phase = "walk";
            return false;
        }
    }
}
