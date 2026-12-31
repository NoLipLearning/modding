// From packages/sim/src/raycast.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class RayHit : ICopy, IBodyHitOrRayHitOrRayHit2, IDripTag, IBodyHitOrRayHit, IShape20
    {
        public RayHit() { }
        public RayHit(RayHit o)
        {
            if (o == null) return;
            kind = o.kind;
            id = o.id;
            zone = o.zone;
            part = o.part;
            local = o.local;
            p = o.p;
            n = o.n;
            dist = o.dist;
        }
        public object Copy() => new RayHit(this);
        public RayHit Assign(MeetBodyResult o)
        {
            if (o == null) return this;
            zone = o.zone;
            part = o.part;
            local = o.local;
            p = o.p;
            n = o.n;
            dist = o.dist;
            return this;
        }
        string IBodyHitOrRayHitOrRayHit2.kind { get => kind; set => kind = value; }
        object IBodyHitOrRayHitOrRayHit2.part { get => part; set => part = (double)value; }
        Vec3 IBodyHitOrRayHitOrRayHit2.p { get => p; set => p = value; }
        Vec3 IBodyHitOrRayHitOrRayHit2.n { get => n; set => n = value; }
        double IBodyHitOrRayHitOrRayHit2.dist { get => dist; set => dist = value; }
        double? IDripTag.si { get => default; set => Js.NoField("RayHit", "si"); }
        string IBodyHitOrRayHit.kind { get => kind; set => kind = value; }
        string IBodyHitOrRayHit.zone { get => zone; set => zone = value; }
        double IBodyHitOrRayHit.part { get => part; set => part = value; }
        Vec3 IBodyHitOrRayHit.local { get => local; set => local = value; }
        Vec3 IBodyHitOrRayHit.p { get => p; set => p = value; }
        Vec3 IBodyHitOrRayHit.n { get => n; set => n = value; }
        double IBodyHitOrRayHit.dist { get => dist; set => dist = value; }
        double? IShape20.part { get => part; set => part = value.Value; }
    }

    public sealed partial class RayHit2 : ICopy, IBodyHitOrRayHitOrRayHit2, IDripTag, IShape20
    {
        public RayHit2() { }
        public RayHit2(RayHit2 o)
        {
            if (o == null) return;
            kind = o.kind;
            p = o.p;
            n = o.n;
            dist = o.dist;
            tag = o.tag;
            part = o.part;
            pane = o.pane;
        }
        public object Copy() => new RayHit2(this);
        string IBodyHitOrRayHitOrRayHit2.kind { get => kind; set => kind = value; }
        object IBodyHitOrRayHitOrRayHit2.part { get => part; set => part = (string)value; }
        Vec3 IBodyHitOrRayHitOrRayHit2.p { get => p; set => p = value; }
        Vec3 IBodyHitOrRayHitOrRayHit2.n { get => n; set => n = value; }
        double IBodyHitOrRayHitOrRayHit2.dist { get => dist; set => dist = value; }
        double? IDripTag.si { get => default; set => Js.NoField("RayHit2", "si"); }
        double? IShape20.part { get => default; set => Js.NoField("RayHit2", "part"); }
    }

    public sealed partial class RayBoxResult : ICopy
    {
        public RayBoxResult() { }
        public RayBoxResult(RayBoxResult o)
        {
            if (o == null) return;
            t = o.t;
            n = o.n;
        }
        public object Copy() => new RayBoxResult(this);
    }

    public sealed partial class RaycastPlace : ICopy, ICarGlassPlace, IGeometryNowWorld, IBrokenInWorld, IStopCarW, IParkedCarWorld, IRaycastPlace
    {
        public RaycastPlace() { }
        public RaycastPlace(RaycastPlace o)
        {
            if (o == null) return;
            site = o.site;
            doors = o.doors;
            level = o.level;
            cars = o.cars;
            glass = o.glass;
        }
        public RaycastPlace(IRaycastPlace o)
        {
            if (o == null) return;
            site = o.site;
            doors = o.doors;
            level = o.level;
            cars = o.cars;
            glass = o.glass;
        }
        public object Copy() => new RaycastPlace(this);
        Level ICarGlassPlace.level { get => level; set => level = value; }
        List<Vehicle> ICarGlassPlace.cars { get => cars; set => cars = value; }
        Table<double?> ICarGlassPlace.glass { get => glass; set => glass = value; }
        Site IGeometryNowWorld.site { get => site; set => site = value; }
        Level IGeometryNowWorld.level { get => level; set => level = value; }
        List<Vehicle> IGeometryNowWorld.cars { get => cars; set => cars = value; }
        Table<double?> IBrokenInWorld.glass { get => glass; set => glass = value; }
        List<Vehicle> IStopCarW.cars { get => cars; set => cars = value; }
        Site IParkedCarWorld.site { get => site; set => site = value; }
        Level IParkedCarWorld.level { get => level; set => level = value; }
        Site IRaycastPlace.site { get => site; set => site = value; }
        List<DoorState> IRaycastPlace.doors { get => doors; set => doors = value; }
        Level IRaycastPlace.level { get => level; set => level = value; }
        List<Vehicle> IRaycastPlace.cars { get => cars; set => cars = value; }
        Table<double?> IRaycastPlace.glass { get => glass; set => glass = value; }
    }
    [OneOf(typeof(RaycastPlace))]
    public interface IRaycastPlace : ICopy, ICarGlassPlace, IGeometryNowWorld, IBrokenInWorld, IStopCarW, IParkedCarWorld
    {
        new Site site { get; set; }
        List<DoorState> doors { get; set; }
        new Level level { get; set; }
        new List<Vehicle> cars { get; set; }
        new Table<double?> glass { get; set; }
    }

    public sealed partial class Met : ICopy
    {
        public Met() { }
        public Met(Met o)
        {
            if (o == null) return;
            v = o.v;
            t = o.t;
        }
        public object Copy() => new Met(this);
    }

    public sealed partial class MeetBodyResult : ICopy
    {
        public MeetBodyResult() { }
        public MeetBodyResult(MeetBodyResult o)
        {
            if (o == null) return;
            zone = o.zone;
            part = o.part;
            local = o.local;
            p = o.p;
            n = o.n;
            dist = o.dist;
        }
        public object Copy() => new MeetBodyResult(this);
    }

    public sealed partial class RaycastOpts : ICopy
    {
        public RaycastOpts() { }
        public RaycastOpts(RaycastOpts o)
        {
            if (o == null) return;
            driver = o.driver;
            civilians = o.civilians;
            shooter = o.shooter;
            critters = o.critters;
            glass = o.glass;
        }
        public object Copy() => new RaycastOpts(this);
    }
}
