// From packages/sim/src/limbs.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class BodyHit : ICopy, IBodyHitOrRayHitOrRayHit2, IDripTag, IBodyHitOrRayHit, IShape19
    {
        public BodyHit() { }
        public BodyHit(BodyHit o)
        {
            if (o == null) return;
            kind = o.kind;
            zone = o.zone;
            part = o.part;
            local = o.local;
            p = o.p;
            n = o.n;
            dist = o.dist;
            si = o.si;
        }
        public object Copy() => new BodyHit(this);
        public BodyHit Assign(MeetBodyResult o)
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
        double? IDripTag.si { get => si; set => si = value; }
        string IBodyHitOrRayHit.kind { get => kind; set => kind = value; }
        string IBodyHitOrRayHit.zone { get => zone; set => zone = value; }
        double IBodyHitOrRayHit.part { get => part; set => part = value; }
        Vec3 IBodyHitOrRayHit.local { get => local; set => local = value; }
        Vec3 IBodyHitOrRayHit.p { get => p; set => p = value; }
        Vec3 IBodyHitOrRayHit.n { get => n; set => n = value; }
        double IBodyHitOrRayHit.dist { get => dist; set => dist = value; }
        double? IShape19.part { get => part; set => part = value.Value; }
    }

    [OneOf(typeof(BodyHit), typeof(RayHit), typeof(RayHit2))]
    public interface IBodyHitOrRayHitOrRayHit2 : ICopy, IDripTag, IShape19
    {
        string kind { get; set; }
        new object part { get; set; }
        Vec3 p { get; set; }
        Vec3 n { get; set; }
        double dist { get; set; }
    }

    [OneOf(typeof(BodyHit), typeof(RayHit))]
    public interface IBodyHitOrRayHit : ICopy, IBodyHitOrRayHitOrRayHit2, IDripTag, IShape19
    {
        new string kind { get; set; }
        string zone { get; set; }
        new double part { get; set; }
        Vec3 local { get; set; }
        new Vec3 p { get; set; }
        new Vec3 n { get; set; }
        new double dist { get; set; }
    }

    public sealed partial class LimbFromResult : ICopy
    {
        public LimbFromResult() { }
        public LimbFromResult(LimbFromResult o)
        {
            if (o == null) return;
            limb = o.limb;
            part = o.part;
        }
        public object Copy() => new LimbFromResult(this);
    }
}
