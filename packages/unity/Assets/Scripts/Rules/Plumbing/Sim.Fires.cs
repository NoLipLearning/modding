// From packages/sim/src/fires.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Fire : Vec3, IVec3OrXZ, ISimEventAtOrVec3OrXZ, IStagePieceOff, INoiseAt, IShape19
    {
        public Fire() { }
        public Fire(Fire o)
        {
            if (o == null) return;
            id = o.id;
            x = o.x;
            y = o.y;
            z = o.z;
            size = o.size;
            heat = o.heat;
            steam = o.steam;
            litAt = o.litAt;
            outAt = o.outAt;
            cause = o.cause;
            piece = o.piece;
            flared = o.flared;
            called = o.called;
            root = o.root;
            creepAt = o.creepAt;
            on = o.on;
        }
        public Fire(ILightFireF o)
        {
            if (o == null) return;
            x = o.x;
            y = o.y;
            z = o.z;
            size = o.size;
            cause = o.cause;
            piece = o.piece;
        }
        public override object Copy() => new Fire(this);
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

    public sealed partial class FireWatch : ICopy
    {
        public FireWatch() { }
        public FireWatch(FireWatch o)
        {
            if (o == null) return;
            seen = o.seen;
            hits = o.hits;
            next = o.next;
            born = o.born;
            wants = o.wants;
        }
        public object Copy() => new FireWatch(this);
    }

    public sealed partial class Things : ICopy
    {
        public Things() { }
        public Things(Things o)
        {
            if (o == null) return;
            kind = o.kind;
            at = o.at;
            gap = o.gap;
        }
        public object Copy() => new Things(this);
    }
}
