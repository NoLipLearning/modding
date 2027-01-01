// From packages/sim/src/ragdoll/carSolid.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class CarSolid : ICopy
    {
        public CarSolid() { }
        public CarSolid(CarSolid o)
        {
            if (o == null) return;
            x = o.x;
            y = o.y;
            z = o.z;
            yaw = o.yaw;
            speed = o.speed;
            across = o.across;
            low = o.low;
            high = o.high;
            @long = o.@long;
            line = o.line;
        }
        public CarSolid(Vec3 o)
        {
            if (o == null) return;
            x = o.x;
            y = o.y;
            z = o.z;
        }
        public object Copy() => new CarSolid(this);
    }

    public sealed partial class Touch : ICopy
    {
        public Touch() { }
        public Touch(Touch o)
        {
            if (o == null) return;
            depth = o.depth;
            nx = o.nx;
            ny = o.ny;
            nz = o.nz;
        }
        public object Copy() => new Touch(this);
    }

    public sealed partial class Loose : ICopy, ILoose
    {
        public Loose() { }
        public Loose(Loose o)
        {
            if (o == null) return;
            x = o.x;
            y = o.y;
            z = o.z;
            vx = o.vx;
            vy = o.vy;
            vz = o.vz;
        }
        public Loose(ILoose o)
        {
            if (o == null) return;
            x = o.x;
            y = o.y;
            z = o.z;
            vx = o.vx;
            vy = o.vy;
            vz = o.vz;
        }
        public object Copy() => new Loose(this);
        double ILoose.x { get => x; set => x = value; }
        double ILoose.y { get => y; set => y = value; }
        double ILoose.z { get => z; set => z = value; }
        double ILoose.vx { get => vx; set => vx = value; }
        double ILoose.vy { get => vy; set => vy = value; }
        double ILoose.vz { get => vz; set => vz = value; }
    }
    [OneOf(typeof(Loose))]
    public interface ILoose : ICopy
    {
        double x { get; set; }
        double y { get; set; }
        double z { get; set; }
        double vx { get; set; }
        double vy { get; set; }
        double vz { get; set; }
    }
}
