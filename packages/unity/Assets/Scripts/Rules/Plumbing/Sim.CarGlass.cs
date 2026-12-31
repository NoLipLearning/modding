// From packages/sim/src/carGlass.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class End : ICopy
    {
        public End() { }
        public End(End o)
        {
            if (o == null) return;
            lo = o.lo;
            hi = o.hi;
        }
        public object Copy() => new End(this);
    }

    public sealed partial class Glazing : ICopy
    {
        public Glazing() { }
        public Glazing(Glazing o)
        {
            if (o == null) return;
            line = o.line;
            low = o.low;
            sill = o.sill;
            eave = o.eave;
            front = o.front;
            back = o.back;
            door = o.door;
            rear = o.rear;
        }
        public object Copy() => new Glazing(this);
    }

    public sealed partial class Drawn : ICopy
    {
        public Drawn() { }
        public Drawn(Drawn o)
        {
            if (o == null) return;
            color = o.color;
            police = o.police;
            plate = o.plate;
            was = o.was;
            type = o.type;
        }
        public object Copy() => new Drawn(this);
    }

    public sealed partial class CarGlassPlace : ICopy, IBrokenInWorld, ICarGlassPlace
    {
        public CarGlassPlace() { }
        public CarGlassPlace(CarGlassPlace o)
        {
            if (o == null) return;
            level = o.level;
            cars = o.cars;
            glass = o.glass;
        }
        public CarGlassPlace(ICarGlassPlace o)
        {
            if (o == null) return;
            level = o.level;
            cars = o.cars;
            glass = o.glass;
        }
        public object Copy() => new CarGlassPlace(this);
        Table<double?> IBrokenInWorld.glass { get => glass; set => glass = value; }
        Level ICarGlassPlace.level { get => level; set => level = value; }
        List<Vehicle> ICarGlassPlace.cars { get => cars; set => cars = value; }
        Table<double?> ICarGlassPlace.glass { get => glass; set => glass = value; }
    }
    [OneOf(typeof(CarGlassPlace))]
    public interface ICarGlassPlace : ICopy, IBrokenInWorld
    {
        Level level { get; set; }
        List<Vehicle> cars { get; set; }
        new Table<double?> glass { get; set; }
    }

    public sealed partial class Target : ICopy, IBrokenInC
    {
        public Target() { }
        public Target(Target o)
        {
            if (o == null) return;
            key = o.key;
            shape = o.shape;
            pos = o.pos;
            yaw = o.yaw;
            nose = o.nose;
            left = o.left;
            vehicle = o.vehicle;
        }
        public object Copy() => new Target(this);
        string IBrokenInC.key { get => key; set => key = value; }
        Vehicle IBrokenInC.vehicle { get => vehicle; set => vehicle = value; }
    }

    public sealed partial class Body : ICopy
    {
        public Body() { }
        public Body(Body o)
        {
            if (o == null) return;
            i = o.i;
            x = o.x;
            z = o.z;
        }
        public object Copy() => new Body(this);
    }

    public sealed partial class Parked : ICopy
    {
        public Parked() { }
        public Parked(Parked o)
        {
            if (o == null) return;
            props = o.props;
            stop = o.stop;
            body = o.body;
            here = o.here;
            gone = o.gone;
            left = o.left;
            mine = o.mine;
        }
        public object Copy() => new Parked(this);
    }

    public sealed partial class ParkedHere : ICopy
    {
        public ParkedHere() { }
        public ParkedHere(ParkedHere o)
        {
            if (o == null) return;
            p = o.p;
            own = o.own;
            car = o.car;
        }
        public object Copy() => new ParkedHere(this);
    }

    public sealed partial class CarsNowResult : ICopy
    {
        public CarsNowResult() { }
        public CarsNowResult(CarsNowResult o)
        {
            if (o == null) return;
            cars = o.cars;
            mine = o.mine;
        }
        public object Copy() => new CarsNowResult(this);
    }

    public sealed partial class PaneHit : ICopy, IThroughCarsResultMetal
    {
        public PaneHit() { }
        public PaneHit(PaneHit o)
        {
            if (o == null) return;
            car = o.car;
            pane = o.pane;
            p = o.p;
            n = o.n;
            dist = o.dist;
        }
        public object Copy() => new PaneHit(this);
        double IThroughCarsResultMetal.dist { get => dist; set => dist = value; }
        Vec3 IThroughCarsResultMetal.n { get => n; set => n = value; }
    }

    public sealed partial class Meets : ICopy
    {
        public Meets() { }
        public Meets(Meets o)
        {
            if (o == null) return;
            dist = o.dist;
            n = o.n;
            pane = o.pane;
        }
        public object Copy() => new Meets(this);
    }

    public sealed partial class FrameOfResult : ICopy
    {
        public FrameOfResult() { }
        public FrameOfResult(FrameOfResult o)
        {
            if (o == null) return;
            into = o.into;
            @out = o.@out;
        }
        public object Copy() => new FrameOfResult(this);
    }

    public sealed partial class ThroughCarsResult : ICopy
    {
        public ThroughCarsResult() { }
        public ThroughCarsResult(ThroughCarsResult o)
        {
            if (o == null) return;
            metal = o.metal;
            panes = o.panes;
            mine = o.mine;
        }
        public object Copy() => new ThroughCarsResult(this);
    }

    public sealed partial class ThroughCarsResultMetal : ICopy, IThroughCarsResultMetal
    {
        public ThroughCarsResultMetal() { }
        public ThroughCarsResultMetal(ThroughCarsResultMetal o)
        {
            if (o == null) return;
            dist = o.dist;
            n = o.n;
        }
        public ThroughCarsResultMetal(IThroughCarsResultMetal o)
        {
            if (o == null) return;
            dist = o.dist;
            n = o.n;
        }
        public object Copy() => new ThroughCarsResultMetal(this);
        double IThroughCarsResultMetal.dist { get => dist; set => dist = value; }
        Vec3 IThroughCarsResultMetal.n { get => n; set => n = value; }
    }
    [OneOf(typeof(ThroughCarsResultMetal))]
    public interface IThroughCarsResultMetal : ICopy
    {
        double dist { get; set; }
        Vec3 n { get; set; }
    }
}
