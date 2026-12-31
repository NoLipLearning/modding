// From packages/sim/src/pursuitStyles.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class PursuitStylesSpot
    {
        public double s;
        public double v;
        public double side;
        public double lean;
    }

    public sealed partial class Seg
    {
        public double dur;
        public double a;
        public double? v0;
    }

    /// <summary>One car's way: along `a` to a stop, some short moves from there, then on along `b`.</summary>
    public sealed partial class Track
    {
        public double late;
        public Rail a;
        public TrackStop stop;
        /// <summary>Metres off the middle of the road (its left is positive) at `s`, before and after the stop.</summary>
        public Func<double, bool, double> side;
        /// <summary>Knocked askew: from when, how far round.</summary>
        public TrackKnock knock;
    }

    public sealed partial class TrackStop
    {
        public double s;
        public double at;
        public double go;
        public List<Seg> segs;
        public double on;
        public Rail b;
    }

    public sealed partial class TrackKnock
    {
        public double at;
        public double yaw;
    }

    public sealed partial class Plan
    {
        public string style;
        /// <summary>Seconds from coming onto the map to the spike point.</summary>
        public double tAt;
        public Track runner;
        public List<Track> units;
        /// <summary>When something in the scene happens (seconds from coming onto the map).</summary>
        public PlanCues cues;
        /// <summary>The stretch he is on the grass for.</summary>
        public List<double> grass;
    }

    public sealed partial class PlanCues
    {
        public double say1;
        public double say2;
        public double? hit;
        public double? hitSpeed;
        public List<double> blink;
    }

    public sealed partial class LimitedSlow
    {
        public double from;
        public double to;
        public double v;
    }

    public sealed partial class MovesResult
    {
        public double ds;
        public double v;
    }

    public sealed partial class Off
    {
        public double side;
        public double lean;
    }

    public sealed partial class Lawn
    {
        public List<double> sides;
        public double over;
        public List<double> hold;
        public double v;
        public double clear;
    }

    public sealed partial class Lot
    {
        public List<double> sides;
        public double over;
        public List<double> hold;
        public double v;
        public double clear;
        public double wide;
        /// <summary>How soon before the strip he is back on the road (m; a lawn needs more, it is faster).</summary>
        public double end;
    }

    public sealed partial class PursuitStylesLawn
    {
        public double from;
        public double to;
        public double side;
        public double over;
    }

    public sealed partial class PursuitStylesShape
    {
        public double? w;
        public double? d;
        public double? h;
    }

    public sealed partial class Wrong
    {
        public double side;
        public double over;
        public double least;
        public double most;
    }

    public sealed partial class Hide2
    {
        public double kerb;
        public double past;
        public double @out;
    }

    public sealed partial class Ram
    {
        public double run;
        public double a;
        public double keep;
        public double give;
    }

    public static class PursuitStyles
    {
        /// <summary>Seconds each patrol car runs behind the one in front, and their distance when stopped (m).</summary>
        public const double GAP_S = 1.3;

        public const double STOP_GAP = 7.5;

        internal static double Smooth(double k)
        {
            var u = Math.Max(0, Math.Min(1, k));
            return u * u * (3 - 2 * u);
        }

        internal static double None() => 0;

        /// <summary>Up from 0 to `side` over `s0`..`s1`.</summary>
        internal static double Over(double s, double s0, double s1, double from, double to) =>
            from + (to - from) * Smooth((s - s0) / (s1 - s0));

        internal const double BRAKE = 9;

        internal const double ACCEL = 5;

        /// <summary>The same road with a stop in it (or slower through a stretch).</summary>
        internal static Rail Limited(Rail rail, double? stop = null, LimitedSlow slow = null)
        {
            double n = rail.v.Length;
            var v = Js.F64(rail.v);
            if (slow != null)
                for (double i = Math.Floor(slow.from / PursuitRail.DS); i <= Math.Ceiling(
                    slow.to / PursuitRail.DS
                ); i++)
                    v[(int)i] = Math.Min(v[(int)i], slow.v);
            if (stop != null) v[(int)Js.Round(stop.Value / PursuitRail.DS)] = 0;
            for (double i = n - 2; i >= 0; i--)
                v[(int)i] = Math.Min(v[(int)i], Math.Sqrt(V8.Pow(v[(int)(i + 1)], 2) + 2 * BRAKE * PursuitRail.DS));
            for (int i = 1; i < n; i++)
                v[i] = Math.Min(v[i], Math.Sqrt(V8.Pow(v[i - 1], 2) + 2 * ACCEL * PursuitRail.DS));
            var t = new double[(int)n];
            for (int i = 1; i < n; i++) t[i] = t[i - 1] + PursuitRail.DS / Math.Max(0.6, (v[i - 1] + v[i]) / 2);
            return new Rail(rail) { v = v, t = t, tAt = t[(int)Js.Round(rail.sAt / PursuitRail.DS)] };
        }

        internal static double TimeAt(Rail rail, double s) => rail.t[(int)Js.Round(s / PursuitRail.DS)];

        /// <summary>To the nearest point of the timetable, so a stop is a stop.</summary>
        internal static double Snap(double s) => Js.Round(s / PursuitRail.DS) * PursuitRail.DS;

        /// <summary>How far the short moves take it, and how fast it is going, `t` seconds into them.</summary>
        internal static MovesResult Moves(List<Seg> segs, double t)
        {
            double ds = 0;
            double v = 0;
            var left = t;
            foreach (var g in segs)
            {
                if (left <= 0) break;
                if (g.v0 != null) v = g.v0.Value;
                var d = Math.Min(left, g.dur);
                ds += v * d + 0.5 * g.a * d * d;
                v += g.a * d;
                left -= g.dur;
            }
            return new MovesResult { ds = ds, v = left > 0 ? 0 : v };
        }

        /// <summary>A track that stops at `s`, does its moves from `late + arrival`, and is off again at `go`.</summary>
        internal static Track Stopping(
            Rail rail,
            double late,
            double s,
            List<Seg> segs,
            double go,
            Func<double, bool, double> side = null
        )
        {
            side ??= (a1, a2) => None();
            var at = Snap(s);
            var a = Limited(rail, at);
            var on = Snap(at + Moves(segs, 99).ds);
            return new Track {
                late = late,
                a = a,
                side = side,
                stop = new TrackStop {
                    s = at,
                    at = late + TimeAt(a, at),
                    go = go,
                    segs = segs,
                    on = on,
                    b = Limited(rail, on),
                },
            };
        }

        internal static double Arrival(Rail rail, double s) => TimeAt(Limited(rail, Snap(s)), Snap(s));

        /// <summary>Where a car is on its track `tau` seconds after the runner came onto the map.</summary>
        public static PursuitStylesSpot SpotAt(Track track, double tau)
        {
            var st = track.stop;
            double s = default;
            double v = 0;
            var after = false;
            if (st == null || tau < st.at) s = PursuitRail.SAtTime(track.a, tau - track.late);
            else if (tau >= st.go)
            {
                after = true;
                s = PursuitRail.SAtTime(st.b, TimeAt(st.b, st.on) + tau - st.go);
            }
            else
            {
                // The moves end on `on` to the nearest half metre: ease the odd bit in.
                var m = Moves(st.segs, tau - st.at);
                var all = Moves(st.segs, 99).ds;
                s = st.s + (Js.Truthy(all) ? m.ds / all * (st.on - st.s) : 0);
                v = m.v;
                after = tau > (st.at + st.go) / 2;
            }
            var side = track.side(s, after);
            var slope = track.side(s + 0.5, after) - track.side(s - 0.5, after);
            var lean = V8.Atan(slope);
            if (track.knock != null && tau >= track.knock.at)
            {
                var k = track.knock;
                var back = after && st != null ? Smooth((s - st.on) / 9) : 0;
                lean += k.yaw * Smooth((tau - k.at) / 0.4) * (1 - back);
            }
            return new PursuitStylesSpot { s = s, v = v, side = side, lean = lean };
        }

        /// <summary>How far off the middle it is at `s`, and how it is turned for that, once under way again.</summary>
        public static Off SideAt(Track track, double s)
        {
            return new Off {
                side = track.side(s, true),
                lean = V8.Atan(track.side(s + 0.5, true) - track.side(s - 0.5, true)),
            };
        }

        /// <summary>Where that is in the world.</summary>
        public static CotSpot PlaceOf(Rail rail, PursuitStylesSpot at)
        {
            var p = PursuitRail.PoseAt(rail, at.s);
            return new CotSpot {
                x = p.x + V8.Cos(p.yaw) * at.side,
                z = p.z - V8.Sin(p.yaw) * at.side,
                yaw = p.yaw + at.lean,
            };
        }

        /// <summary>The last corner before the strip (m along the road).</summary>
        internal static double CornerBefore(Rail rail) =>
            Js.Max(new List<double> { 0, Js.Spread(rail.legs.ConvertAll(l => l.s).FindAll(s => s < rail.sAt - 5)) });

        /// <summary>Where the road he is on runs into another one, the last time before `upTo` (m along).</summary>
        internal static double? CrossingBefore(Level level, Rail rail, double upTo)
        {
            var roads = (level.surfaces ?? new List<LevelSurfaces>()).FindAll(
                r => r.kind == "road"
            ).ConvertAll(r => r.area);
            double Inside(double s)
            {
                var p = PursuitRail.PoseAt(rail, s);
                return (double)roads.FindAll(
                    a => p.x >= a.minX
                    && p.x <= a.maxX
                    && p.z >= a.minZ
                    && p.z <= a.maxZ
                ).Count;
            }
            for (double s = upTo; s > CornerBefore(rail) + 18; s -= 1) if (Inside(s) > Inside(s - 1)) return s;
            return null;
        }

        /// <summary>On the grass at its widest (m off the middle), how long it takes to get over, and how fast.</summary>
        internal static readonly ILawn LAWN = new Lawn {
            sides = new List<double> { 9.5, 8.5, 11, -9.5, -8.5, -11 },
            over = 17,
            hold = new List<double> { 16, 12, 8, 4 },
            v = 14,
            clear = 1.5,
        };

        /// <summary>The same through a parking lot: further in, slower, and tighter past what stands there.</summary>
        internal static readonly Lot LOT = new Lot {
            sides = new List<double> { 13, 12, 15, -12, -13, -15, -11 },
            over = 11,
            hold = new List<double> { 20, 12, 6 },
            v = 9,
            clear = 0.6,
            wide = 6,
            end = 6,
        };

        internal static readonly Table<WeakMap<Rail, PursuitStylesLawn>> lawns = new Table<WeakMap<Rail, PursuitStylesLawn>> {
            ["grass"] = new WeakMap<Rail, PursuitStylesLawn>(),
            ["lot"] = new WeakMap<Rail, PursuitStylesLawn>(),
        };

        /// <summary>A lawn (or a parking lot) beside the road before the strip with nothing in the way, all the way over and back.</summary>
        public static PursuitStylesLawn LawnFor(Level level, Rail rail, string on = "grass")
        {
            var had = lawns[on].Get(rail);
            if (had != null) return had;
            // (Walls of the places people walk into are not in the level's own list, only in its geometry.)
            var boxes = new List<IAabb>(SharedInterior.LevelGeometry(level).solids) {
                Js.Spread((level.buildings ?? new List<Building>()).ConvertAll(b => b.area)),
            };
            var things = level.props.FlatMap(
                p =>
                {
                    var q = Js.FromTable<PursuitStylesShape>(p.@params ?? new Table<object>());
                    if (p.pos.y > 2.2 || (q.h ?? 1) < 0.06) return new List<Keep>();
                    return new List<Keep> {
                        new Keep { x = p.pos.x, z = p.pos.z, r = Math.Max(q.w ?? 0.8, q.d ?? 0.8) / 2 },
                    };
                }
            );
            var paved = (level.surfaces ?? new List<LevelSurfaces>()).ConvertAll(s => s.area);
            Func<IAabb, bool> Within(XZ p) => a => p.x > a.minX && p.x < a.maxX && p.z > a.minZ && p.z < a.maxZ;
            // (Pavements are as good as concrete, but nobody parks on one. Paving with trees is a square,
            // with benches and a statue: he only cuts across that when there is no parking lot on his way.)
            var wide = (level.surfaces ?? new List<LevelSurfaces>()).FindAll(
                s => s.kind == "concrete"
                || s.kind == "gravel"
            ).ConvertAll(s => s.area).FindAll(a => Math.Min(a.maxX - a.minX, a.maxZ - a.minZ) > LOT.wide);
            bool Square(IAabb a) => level.props.Exists(q => q.kind == "tree" && Within(q.pos)(a));
            var grounds = on == "lot"
                ? new List<List<IAabb>> { wide.FindAll(a => !Square(a)), wide.FindAll(Square) }
                : new List<List<object>> { new List<object>() }.ConvertAll(x1 => x1.ConvertAll(x2 => (IAabb)x2));
            var part3 = on == "lot" ? (ILawn)LOT : LAWN;
            var sides = part3.sides;
            var ease = part3.over;
            var holds = part3.hold;
            var clear = part3.clear;
            var pad = VehicleRules.CAR_HALF.x + clear;
            bool Free(double x, double z) =>
                boxes.TrueForAll(
                    b =>
                    {
                        var dx = Math.Max(Math.Max(b.minX - x, 0), x - b.maxX);
                        var dz = Math.Max(Math.Max(b.minZ - z, 0), z - b.maxZ);
                        // (Round a corner of something, a lot is tight enough to count the real distance.)
                        return on == "lot" ? V8.Hypot(dx, dz) > pad : dx > pad || dz > pad;
                    }
                )
                && things.TrueForAll(o => V8.Hypot(x - o.x, z - o.z) > o.r + pad);
            PursuitStylesLawn best = null;
            foreach (var parks in grounds.Each())
            {
                foreach (var hold in holds.Each())
                {
                    for (double to = rail.sAt - (on == "lot" ? LOT.end : 14); to > CornerBefore(
                        rail
                    ) + hold + ease * 2 + 4; to -= 2)
                    {
                        foreach (var side in sides.Each())
                        {
                            var l = new PursuitStylesLawn {
                                from = to - hold - ease * 2,
                                to = to,
                                side = side,
                                over = ease,
                            };
                            double grass = 0;
                            var ok = true;
                            for (double s = l.from; ok
                            && s <= l.to; s += 1)
                            {
                                var p = PlaceOf(
                                    rail,
                                    new PursuitStylesSpot { s = s, v = 0, side = LawnSide(l, s), lean = 0 }
                                );
                                var off = Math.Abs(LawnSide(l, s));
                                if (off > 2.5 && !Free(p.x, p.z)) ok = false;
                                if (off > 2.5
                                    && (on == "lot"
                                        ? parks.Exists(x => Within(p)(x))
                                        : !paved.Exists(x => Within(p)(x))))
                                    grass += 1;
                            }
                            if (ok && grass >= (on == "lot" ? 8 : 10))
                            {
                                best = l;
                                goto lookEnd;
                            }
                        }
                    }
                }
            }
            lookEnd:;
            lawns[on].Set(rail, best);
            return best;
        }

        internal static double LawnSide(PursuitStylesLawn l, double s) =>
            s < (l.from + l.to) / 2
                ? Over(s, l.from, l.from + l.over, 0, l.side)
                : Over(s, l.to - l.over, l.to, l.side, 0);

        /// <summary>Every way into town crosses the railway in its first stretch (m from the start).</summary>
        internal const double RAILWAY = 26;

        /// <summary>On the wrong side: how far off the middle, how long getting there takes, and for how long (m).</summary>
        internal static readonly Wrong WRONG = new Wrong { side = 1.75, over = 14, least = 45, most = 110 };

        internal static readonly Hide2 HIDE = new Hide2 { kerb = 2.9, past = -0.95, @out = 1.35 };

        /// <summary>The rammer: bumper to bumper before he backs up (m), how hard he reverses, and what it does.</summary>
        internal static readonly Ram RAM = new Ram { run = 7.2, a = 6.5, keep = 0.375, give = 0.625 };

        internal static Plan Build(Level level, Rail rail, string style, double units)
        {
            double Late(double i) => GAP_S * (i + 1);
            List<Track> Plain(Rail r) =>
                Js.Range<Track>(units, (_x, i) => new Track { late = Late(i), a = r, side = (a1, a2) => None() });
            var straight = CornerBefore(rail);

            if (style == "plain")
                return new Plan {
                    style = style,
                    tAt = rail.tAt,
                    runner = new Track { late = 0, a = rail, side = (a3, a4) => None() },
                    units = Plain(rail),
                    cues = new PlanCues { say1 = double.PositiveInfinity, say2 = double.PositiveInfinity },
                };

            if (style == "wrong")
            {
                // (Too short a stretch after the last corner: he does it before the corner.)
                var late = rail.sAt - 12 - straight - 6 >= WRONG.least;
                var to = late ? rail.sAt - 12 : straight - 12;
                var turn = Js.Max(
                    new List<double> { 0, Js.Spread(rail.legs.ConvertAll(l => l.s).FindAll(s => s < to)) }
                );
                // (Past the railway first: the gate across that lane is always down.)
                var from = Math.Max(turn + (turn > 0 ? 12 : RAILWAY), to - WRONG.most);
                if (to - from < WRONG.least) return null;
                double Side(double s) =>
                    s < to - WRONG.over
                        ? Over(s, from, from + WRONG.over, 0, WRONG.side)
                        : Over(s, to - WRONG.over, to, WRONG.side, 0);
                return new Plan {
                    style = style,
                    tAt = rail.tAt,
                    runner = new Track { late = 0, a = rail, side = (a5, a6) => Side(a5) },
                    units = Plain(rail),
                    cues = new PlanCues {
                        say1 = TimeAt(rail, Snap(from + WRONG.over * 0.6)),
                        say2 = TimeAt(rail, Snap(to)) + 0.3,
                    },
                };
            }

            if (style == "lawn" || style == "lot")
            {
                var l = LawnFor(level, rail, (style == "lot" ? "lot" : "grass") ?? "grass");
                if (l == null) return null;
                var slow = Limited(
                    rail,
                    null,
                    new LimitedSlow { from = l.from, to = l.to, v = style == "lot" ? LOT.v : LAWN.v }
                );
                double Side(double s) => LawnSide(l, s);
                var t = TimeAt(slow, Snap(l.from));
                return new Plan {
                    style = style,
                    tAt = slow.tAt,
                    runner = new Track { late = 0, a = slow, side = (a7, a8) => Side(a7) },
                    units = Plain(slow).Map((u, i) => Js.Truthy(i) ? u : new Track(u) { side = (a9, a10) => Side(a9) }),
                    cues = new PlanCues { say1 = t + 0.8, say2 = t + 4.5 },
                    grass = style == "lawn" ? new List<double> { Snap(l.from + l.over * 0.6), l.to - 5 } : null,
                };
            }

            if (style == "polite")
            {
                var x = CrossingBefore(level, rail, rail.sAt - 14);
                if (x == null) return null;
                var h = x.Value - VehicleRules.CAR_HALF.z - 1.2;
                var at = Arrival(rail, h);
                var go = at + 3.6;
                var runner = Stopping(rail, 0, h, new List<Seg>(), go);
                return new Plan {
                    style = style,
                    tAt = go + runner.stop.b.tAt - TimeAt(runner.stop.b, runner.stop.on),
                    runner = runner,
                    units = Js.Range<Track>(
                        units,
                        (_x, i) => Stopping(rail, Late(i), h - STOP_GAP * (i + 1), new List<Seg>(), go + 0.75 * (i + 1))
                    ),
                    cues = new PlanCues {
                        say1 = at + 0.7,
                        say2 = at + 6.5,
                        blink = new List<double> { at - 1.6, go + 0.8 },
                    },
                };
            }

            if (style == "rammer")
            {
                // (Too short a stretch after the last corner: he does it before the corner.)
                var near = Math.Max(straight + 20, rail.sAt - 46);
                var h = near <= rail.sAt - 22 ? near : straight - 16;
                if (h < 60 && Js.Truthy(straight)) return null;
                var at = Arrival(rail, h);
                var lead = h - VehicleRules.CAR_HALF.z * 2 - RAM.run;
                var wait = 0.75;
                var back = Math.Sqrt(2 * RAM.run / RAM.a);
                var v = RAM.a * back;
                var hit = at + wait + back;
                var go = hit + 1.35;
                var runner = Stopping(
                    rail,
                    0,
                    h,
                    new List<Seg> {
                        new Seg { dur = wait, a = 0 },
                        new Seg { dur = back, a = -RAM.a },
                        new Seg { dur = v * RAM.keep / 8, a = 8, v0 = -v * RAM.keep },
                    },
                    go
                );
                var first = Arrival(rail, lead) + GAP_S;
                var shoved = v * RAM.give / 9;
                var cop = Stopping(
                    rail,
                    GAP_S,
                    lead,
                    new List<Seg> {
                        new Seg { dur = hit - first, a = 0 },
                        new Seg { dur = shoved, a = 9, v0 = -v * RAM.give },
                    },
                    go + 1.5
                );
                cop.knock = new TrackKnock { at = hit, yaw = 0.34 };
                return new Plan {
                    style = style,
                    tAt = go + runner.stop.b.tAt - TimeAt(runner.stop.b, runner.stop.on),
                    runner = runner,
                    units = Js.Range<Track>(
                        units,
                        (_x, i) => Js.Truthy(i)
                            ? Stopping(rail, Late(i), lead - 1.5 - 9 * i, new List<Seg>(), go + 1.5 + 0.8 * i)
                            : cop
                    ),
                    cues = new PlanCues { say1 = at + 0.5, say2 = hit + 0.9, hit = hit, hitSpeed = v },
                };
            }

            // The hider.
            var h1 = rail.sAt - 44 - 7.5 * (units - 2);
            if (h1 < straight + 34) return null;
            double Halt(double i) => h1 + 12 + STOP_GAP * (units - 1 - i);
            var there = Js.Range<double>(units, (_x, i) => Late(i) + Arrival(rail, Halt(i)));
            var go1 = Js.Max(there) + 1.9;
            var runner1 = Stopping(
                rail,
                0,
                h1,
                new List<Seg>(),
                go1,
                (s, after) => after
                    ? (s < h1 + 14
                        ? Over(s, h1, h1 + 9, HIDE.kerb, HIDE.@out)
                        : Over(s, Halt(0) + 6, Halt(0) + 18, HIDE.@out, 0))
                    : Over(s, h1 - 26, h1 - 7, 0, HIDE.kerb)
            );
            // Each is off again once he has gone by the one in front of all of them.
            var b = runner1.stop.b;
            var by = go1 + TimeAt(b, Snap(Halt(0) + 9)) - TimeAt(b, runner1.stop.on);
            return new Plan {
                style = style,
                tAt = go1 + b.tAt - TimeAt(b, runner1.stop.on),
                runner = runner1,
                units = Js.Range<Track>(
                    units,
                    (_x, i) => Stopping(
                        rail,
                        Late(i),
                        Halt(i),
                        new List<Seg>(),
                        by + 0.8 * i,
                        (s, after) => after
                            ? Over(s, Halt(i) + 1, Halt(i) + 13, HIDE.past, 0)
                            : Over(s, h1 - 38, h1 - 18, 0, HIDE.past)
                    )
                ),
                cues = new PlanCues { say1 = Js.Max(there) - 0.4, say2 = go1 + 1.2 },
            };
        }

        internal static readonly WeakMap<Rail, JsMap<string, Plan>> plans = new WeakMap<Rail, JsMap<string, Plan>>();

        public static Plan PlanOf(Level level, SpikePoint point, string style, double units)
        {
            var rail = PursuitRail.RailOf(level, point);
            var mine = plans.Get(rail);
            if (mine == null) plans.Set(rail, mine = new JsMap<string, Plan>());
            var key = $"{style}:{Js.Str(units)}";
            var plan = mine.Get(key);
            if (plan == null) mine.Set(key, plan = Build(level, rail, style, units));
            return plan;
        }

        internal static readonly List<string> STYLES = new List<string>(new List<string> {
            "hider",
            "rammer",
            "lot",
            "polite",
            "wrong",
            "lawn",
        }) { Js.Spread(new List<string> { "hider", "rammer", "wrong", "polite", "lot", "lawn", "plain" }) };

        /// <summary>The style a chase with this seed has: the first of its own order that fits this road.</summary>
        public static string StyleFor(Level level, SpikePoint point, double seed, double units)
        {
            var from = PursuitLines.Pick(seed, 31, STYLES.Count);
            for (int i = 0; i < 7; i++)
            {
                var s = STYLES[(int)((from + i) % STYLES.Count)];
                if (PlanOf(level, point, s, units) != null) return s;
            }
            return "plain";
        }
    }
}
