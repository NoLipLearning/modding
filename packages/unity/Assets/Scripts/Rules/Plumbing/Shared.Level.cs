// From packages/shared/src/level.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public partial class XZ : ICopy, IVec3OrXZ, ISimEventAtOrVec3OrXZ, INoiseAt, IShape19
    {
        public XZ() { }
        public XZ(XZ o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
        }
        public virtual object Copy() => new XZ(this);
        double IVec3OrXZ.x { get => x; set => x = value; }
        double IVec3OrXZ.z { get => z; set => z = value; }
        double ISimEventAtOrVec3OrXZ.x { get => x; set => x = value; }
        double ISimEventAtOrVec3OrXZ.z { get => z; set => z = value; }
        double INoiseAt.x { get => x; set => x = value; }
        double? INoiseAt.y { get => default; set => Js.NoField("XZ", "y"); }
        double INoiseAt.z { get => z; set => z = value; }
        double? IShape19.x { get => x; set => x = value.Value; }
        double? IShape19.z { get => z; set => z = value.Value; }
        public double? this[string k]
        {
            get
            {
                switch (k)
                {
                    case "x": return x;
                    case "z": return z;
                    default: return null;
                }
            }
            set
            {
                switch (k)
                {
                    case "x": x = value.Value; break;
                    case "z": z = value.Value; break;
                    default: throw new Exception("no field " + k + " on XZ");
                }
            }
        }
    }

    public sealed partial class Light : ICopy
    {
        public Light() { }
        public Light(Light o)
        {
            if (o == null) return;
            id = o.id;
            kind = o.kind;
            color = o.color;
            intensity = o.intensity;
            range = o.range;
            pos = o.pos;
            target = o.target;
            angle = o.angle;
            penumbra = o.penumbra;
            shadow = o.shadow;
            strobe = o.strobe;
            peak = o.peak;
            nightOnly = o.nightOnly;
            blink = o.blink;
        }
        public object Copy() => new Light(this);
    }

    public sealed partial class Prop : ICopy, IPropOrStagePiece
    {
        public Prop() { }
        public Prop(Prop o)
        {
            if (o == null) return;
            kind = o.kind;
            pos = o.pos;
            id = o.id;
            rotY = o.rotY;
            scale = o.scale;
            @params = o.@params;
        }
        public object Copy() => new Prop(this);
        string IPropOrStagePiece.kind { get => kind; set => kind = value; }
        string IPropOrStagePiece.id { get => id; set => id = value; }
        double? IPropOrStagePiece.rotY { get => rotY; set => rotY = value; }
        double? IPropOrStagePiece.scale { get => scale; set => scale = value; }
        Table<object> IPropOrStagePiece.@params { get => @params; set => @params = value; }
    }

    public sealed partial class SiteExtras : ICopy
    {
        public SiteExtras() { }
        public SiteExtras(SiteExtras o)
        {
            if (o == null) return;
            @base = o.@base;
            props = o.props;
            lights = o.lights;
        }
        public object Copy() => new SiteExtras(this);
    }
}
