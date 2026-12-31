// From packages/shared/src/stageSite.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Spot : Vec3, IVec3OrXZ, ISimEventAtOrVec3OrXZ, IStagePieceOff, INoiseAt, IShape19
    {
        public Spot() { }
        public Spot(Spot o)
        {
            if (o == null) return;
            x = o.x;
            y = o.y;
            z = o.z;
            yaw = o.yaw;
        }
        public Spot(Vec3 o)
        {
            if (o == null) return;
            x = o.x;
            y = o.y;
            z = o.z;
        }
        public override object Copy() => new Spot(this);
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
        double? IShape19.x { get => x; set => x = value.Value; }
        double? IShape19.z { get => z; set => z = value.Value; }
    }

    public sealed partial class Recent : ICopy
    {
        public Recent() { }
        public Recent(Recent o)
        {
            if (o == null) return;
            stage = o.stage;
            site = o.site;
            @out = o.@out;
        }
        public object Copy() => new Recent(this);
    }

    public sealed partial class HereX : ICopy, IHereX
    {
        public HereX() { }
        public HereX(HereX o)
        {
            if (o == null) return;
            sites = o.sites;
        }
        public HereX(IHereX o)
        {
            if (o == null) return;
            sites = o.sites;
        }
        public object Copy() => new HereX(this);
        List<string> IHereX.sites { get => sites; set => sites = value; }
    }
    [OneOf(typeof(HereX))]
    public interface IHereX : ICopy
    {
        List<string> sites { get; set; }
    }
}
