// From packages/shared/src/math.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public partial class Vec3 : XZ, IVec3OrXZ, ISimEventAtOrVec3OrXZ, IStagePieceOff, INoiseAt, IShape17
    {
        public Vec3() { }
        public Vec3(Vec3 o)
        {
            if (o == null) return;
            x = o.x;
            y = o.y;
            z = o.z;
        }
        public Vec3(XZ o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
        }
        public Vec3(INoiseAt o)
        {
            if (o == null) return;
            x = o.x;
            y = o.y ?? default;
            z = o.z;
        }
        public override object Copy() => new Vec3(this);
        public Vec3 Assign(Vec3 o)
        {
            if (o == null) return this;
            x = o.x;
            y = o.y;
            z = o.z;
            return this;
        }
        public Vec3 Assign(XZ o)
        {
            if (o == null) return this;
            x = o.x;
            z = o.z;
            return this;
        }
        double IVec3OrXZ.x { get => x; set => x = value; }
        double IVec3OrXZ.z { get => z; set => z = value; }
        double ISimEventAtOrVec3OrXZ.x { get => x; set => x = value; }
        double ISimEventAtOrVec3OrXZ.z { get => z; set => z = value; }
        double? IStagePieceOff.x { get => x; set => x = value.Value; }
        double? IStagePieceOff.y { get => y; set => y = value.Value; }
        double? IStagePieceOff.z { get => z; set => z = value.Value; }
        double INoiseAt.x { get => x; set => x = value; }
        double? INoiseAt.y { get => y; set => y = value.Value; }
        double INoiseAt.z { get => z; set => z = value; }
        double? IShape17.x { get => x; set => x = value.Value; }
        double? IShape17.z { get => z; set => z = value.Value; }
        public double? this[string k]
        {
            get
            {
                switch (k)
                {
                    case "x": return x;
                    case "y": return y;
                    case "z": return z;
                    default: return null;
                }
            }
            set
            {
                switch (k)
                {
                    case "x": x = value.Value; break;
                    case "y": y = value.Value; break;
                    case "z": z = value.Value; break;
                    default: throw new Exception("no field " + k + " on Vec3");
                }
            }
        }
    }

    [OneOf(typeof(Vec3), typeof(Spot), typeof(Fire), typeof(FireManAim), typeof(HeaveRulesSpot), typeof(XZ), typeof(Critter), typeof(StandSpot), typeof(MedicSeat), typeof(Cell), typeof(Best3), typeof(FireWaysFoam), typeof(Sheet), typeof(FlatResult), typeof(Kerbside), typeof(CotSpot), typeof(StageBodyHears))]
    public interface IVec3OrXZ : ICopy, ISimEventAtOrVec3OrXZ, INoiseAt, IShape17
    {
        new double x { get; set; }
        new double z { get; set; }
    }

    [OneOf(typeof(XZ), typeof(Vec3), typeof(Spot), typeof(Fire), typeof(FireManAim), typeof(HeaveRulesSpot), typeof(Critter), typeof(StandSpot), typeof(MedicSeat), typeof(Cell), typeof(Best3), typeof(FireWaysFoam), typeof(Sheet), typeof(FlatResult), typeof(Kerbside), typeof(CotSpot), typeof(StageBodyHears), typeof(SimEventAt))]
    public interface ISimEventAtOrVec3OrXZ : ICopy, INoiseAt
    {
        new double x { get; set; }
        new double z { get; set; }
    }
}
