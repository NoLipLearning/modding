// From packages/sim/src/skeleton.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Rig : ICopy
    {
        public Rig() { }
        public Rig(Rig o)
        {
            if (o == null) return;
            spineY = o.spineY;
            neckY = o.neckY;
            shoulderX = o.shoulderX;
            shoulderY = o.shoulderY;
            upperArm = o.upperArm;
            foreArm = o.foreArm;
            hipX = o.hipX;
            hipY = o.hipY;
            thigh = o.thigh;
            shin = o.shin;
            footZ = o.footZ;
            headY = o.headY;
        }
        public object Copy() => new Rig(this);
    }

    public sealed partial class Joint : ICopy
    {
        public Joint() { }
        public Joint(Joint o)
        {
            if (o == null) return;
            p = o.p;
            R = o.R;
        }
        public object Copy() => new Joint(this);
    }

    public sealed partial class Skeleton : ICopy
    {
        public Skeleton() { }
        public Skeleton(Skeleton o)
        {
            if (o == null) return;
            handL = o.handL;
            handR = o.handR;
            kneeL = o.kneeL;
            kneeR = o.kneeR;
            root = o.root;
            hips = o.hips;
            spine = o.spine;
            neck = o.neck;
            shoulderL = o.shoulderL;
            elbowL = o.elbowL;
            shoulderR = o.shoulderR;
            elbowR = o.elbowR;
            hipL = o.hipL;
            footL = o.footL;
            hipR = o.hipR;
            footR = o.footR;
        }
        public object Copy() => new Skeleton(this);
        public Joint this[string k]
        {
            get
            {
                switch (k)
                {
                    case "handL": return handL;
                    case "handR": return handR;
                    case "kneeL": return kneeL;
                    case "kneeR": return kneeR;
                    case "root": return root;
                    case "hips": return hips;
                    case "spine": return spine;
                    case "neck": return neck;
                    case "shoulderL": return shoulderL;
                    case "elbowL": return elbowL;
                    case "shoulderR": return shoulderR;
                    case "elbowR": return elbowR;
                    case "hipL": return hipL;
                    case "footL": return footL;
                    case "hipR": return hipR;
                    case "footR": return footR;
                    default: return null;
                }
            }
            set
            {
                switch (k)
                {
                    case "handL": handL = value; break;
                    case "handR": handR = value; break;
                    case "kneeL": kneeL = value; break;
                    case "kneeR": kneeR = value; break;
                    case "root": root = value; break;
                    case "hips": hips = value; break;
                    case "spine": spine = value; break;
                    case "neck": neck = value; break;
                    case "shoulderL": shoulderL = value; break;
                    case "elbowL": elbowL = value; break;
                    case "shoulderR": shoulderR = value; break;
                    case "elbowR": elbowR = value; break;
                    case "hipL": hipL = value; break;
                    case "footL": footL = value; break;
                    case "hipR": hipR = value; break;
                    case "footR": footR = value; break;
                    default: throw new Exception("no field " + k + " on Skeleton");
                }
            }
        }
    }

    public sealed partial class HitVolume : ICopy
    {
        public HitVolume() { }
        public HitVolume(HitVolume o)
        {
            if (o == null) return;
            zone = o.zone;
            part = o.part;
            pivot = o.pivot;
            a = o.a;
            b = o.b;
            r = o.r;
            hand = o.hand;
            rim = o.rim;
        }
        public HitVolume(HitParts o)
        {
            if (o == null) return;
            zone = o.zone;
            pivot = o.pivot;
            a = o.a;
            b = o.b;
            r = o.r;
            hand = o.hand;
            rim = o.rim;
        }
        public object Copy() => new HitVolume(this);
    }

    public sealed partial class Shape21 : ICopy
    {
        public Shape21() { }
        public Shape21(Shape21 o)
        {
            if (o == null) return;
            a = o.a;
            b = o.b;
            r = o.r;
        }
        public object Copy() => new Shape21(this);
    }
}
