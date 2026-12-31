// From packages/sim/src/pursuitStyles.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class PursuitStylesSpot : ICopy
    {
        public PursuitStylesSpot() { }
        public PursuitStylesSpot(PursuitStylesSpot o)
        {
            if (o == null) return;
            s = o.s;
            v = o.v;
            side = o.side;
            lean = o.lean;
        }
        public object Copy() => new PursuitStylesSpot(this);
    }

    public sealed partial class Seg : ICopy
    {
        public Seg() { }
        public Seg(Seg o)
        {
            if (o == null) return;
            dur = o.dur;
            a = o.a;
            v0 = o.v0;
        }
        public object Copy() => new Seg(this);
    }

    public sealed partial class Track : ICopy
    {
        public Track() { }
        public Track(Track o)
        {
            if (o == null) return;
            late = o.late;
            a = o.a;
            stop = o.stop;
            side = o.side;
            knock = o.knock;
        }
        public object Copy() => new Track(this);
    }

    public sealed partial class TrackStop : ICopy
    {
        public TrackStop() { }
        public TrackStop(TrackStop o)
        {
            if (o == null) return;
            s = o.s;
            at = o.at;
            go = o.go;
            segs = o.segs;
            on = o.on;
            b = o.b;
        }
        public object Copy() => new TrackStop(this);
    }

    public sealed partial class TrackKnock : ICopy
    {
        public TrackKnock() { }
        public TrackKnock(TrackKnock o)
        {
            if (o == null) return;
            at = o.at;
            yaw = o.yaw;
        }
        public object Copy() => new TrackKnock(this);
    }

    public sealed partial class Plan : ICopy
    {
        public Plan() { }
        public Plan(Plan o)
        {
            if (o == null) return;
            style = o.style;
            tAt = o.tAt;
            runner = o.runner;
            units = o.units;
            cues = o.cues;
            grass = o.grass;
        }
        public object Copy() => new Plan(this);
    }

    public sealed partial class PlanCues : ICopy
    {
        public PlanCues() { }
        public PlanCues(PlanCues o)
        {
            if (o == null) return;
            say1 = o.say1;
            say2 = o.say2;
            hit = o.hit;
            hitSpeed = o.hitSpeed;
            blink = o.blink;
        }
        public object Copy() => new PlanCues(this);
    }

    public sealed partial class LimitedSlow : ICopy
    {
        public LimitedSlow() { }
        public LimitedSlow(LimitedSlow o)
        {
            if (o == null) return;
            from = o.from;
            to = o.to;
            v = o.v;
        }
        public object Copy() => new LimitedSlow(this);
    }

    public sealed partial class MovesResult : ICopy
    {
        public MovesResult() { }
        public MovesResult(MovesResult o)
        {
            if (o == null) return;
            ds = o.ds;
            v = o.v;
        }
        public object Copy() => new MovesResult(this);
    }

    public sealed partial class Off : ICopy
    {
        public Off() { }
        public Off(Off o)
        {
            if (o == null) return;
            side = o.side;
            lean = o.lean;
        }
        public object Copy() => new Off(this);
    }

    public sealed partial class Lawn : ICopy, ILawn
    {
        public Lawn() { }
        public Lawn(Lawn o)
        {
            if (o == null) return;
            sides = o.sides;
            over = o.over;
            hold = o.hold;
            v = o.v;
            clear = o.clear;
        }
        public Lawn(ILawn o)
        {
            if (o == null) return;
            sides = o.sides;
            over = o.over;
            hold = o.hold;
            v = o.v;
            clear = o.clear;
        }
        public object Copy() => new Lawn(this);
        List<double> ILawn.sides { get => sides; set => sides = value; }
        double ILawn.over { get => over; set => over = value; }
        List<double> ILawn.hold { get => hold; set => hold = value; }
        double ILawn.v { get => v; set => v = value; }
        double ILawn.clear { get => clear; set => clear = value; }
    }
    [OneOf(typeof(Lawn))]
    public interface ILawn : ICopy
    {
        List<double> sides { get; set; }
        double over { get; set; }
        List<double> hold { get; set; }
        double v { get; set; }
        double clear { get; set; }
    }

    public sealed partial class Lot : ICopy, ILawn
    {
        public Lot() { }
        public Lot(Lot o)
        {
            if (o == null) return;
            sides = o.sides;
            over = o.over;
            hold = o.hold;
            v = o.v;
            clear = o.clear;
            wide = o.wide;
            end = o.end;
        }
        public object Copy() => new Lot(this);
        List<double> ILawn.sides { get => sides; set => sides = value; }
        double ILawn.over { get => over; set => over = value; }
        List<double> ILawn.hold { get => hold; set => hold = value; }
        double ILawn.v { get => v; set => v = value; }
        double ILawn.clear { get => clear; set => clear = value; }
    }

    public sealed partial class PursuitStylesLawn : ICopy
    {
        public PursuitStylesLawn() { }
        public PursuitStylesLawn(PursuitStylesLawn o)
        {
            if (o == null) return;
            from = o.from;
            to = o.to;
            side = o.side;
            over = o.over;
        }
        public object Copy() => new PursuitStylesLawn(this);
    }

    public sealed partial class PursuitStylesShape : ICopy
    {
        public PursuitStylesShape() { }
        public PursuitStylesShape(PursuitStylesShape o)
        {
            if (o == null) return;
            w = o.w;
            d = o.d;
            h = o.h;
        }
        public object Copy() => new PursuitStylesShape(this);
    }

    public sealed partial class Wrong : ICopy
    {
        public Wrong() { }
        public Wrong(Wrong o)
        {
            if (o == null) return;
            side = o.side;
            over = o.over;
            least = o.least;
            most = o.most;
        }
        public object Copy() => new Wrong(this);
    }

    public sealed partial class Hide2 : ICopy
    {
        public Hide2() { }
        public Hide2(Hide2 o)
        {
            if (o == null) return;
            kerb = o.kerb;
            past = o.past;
            @out = o.@out;
        }
        public object Copy() => new Hide2(this);
    }

    public sealed partial class Ram : ICopy
    {
        public Ram() { }
        public Ram(Ram o)
        {
            if (o == null) return;
            run = o.run;
            a = o.a;
            keep = o.keep;
            give = o.give;
        }
        public object Copy() => new Ram(this);
    }
}
