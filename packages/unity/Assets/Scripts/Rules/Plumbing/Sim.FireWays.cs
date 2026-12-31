// From packages/sim/src/fireWays.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Cell : XZ, IVec3OrXZ, ISimEventAtOrVec3OrXZ, INoiseAt, IShape19
    {
        public Cell() { }
        public Cell(Cell o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
            at = o.at;
            next = o.next;
            of = o.of;
            wet = o.wet;
        }
        public override object Copy() => new Cell(this);
        double IVec3OrXZ.x { get => x; set => x = value; }
        double IVec3OrXZ.z { get => z; set => z = value; }
        double ISimEventAtOrVec3OrXZ.x { get => x; set => x = value; }
        double ISimEventAtOrVec3OrXZ.z { get => z; set => z = value; }
        double INoiseAt.x { get => x; set => x = value; }
        double? INoiseAt.y { get => default; set => Js.NoField("Cell", "y"); }
        double INoiseAt.z { get => z; set => z = value; }
        double? IShape19.x { get => x; set => x = value.Value; }
        double? IShape19.z { get => z; set => z = value.Value; }
    }

    public sealed partial class Tyre : ICopy
    {
        public Tyre() { }
        public Tyre(Tyre o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
            yaw = o.yaw;
            roll = o.roll;
            speed = o.speed;
            from = o.from;
            drop = o.drop;
            of = o.of;
            hit = o.hit;
        }
        public object Copy() => new Tyre(this);
    }

    public sealed partial class Sheet : XZ, IVec3OrXZ, ISimEventAtOrVec3OrXZ, INoiseAt, ICornerOfS, IWideOfS, IShape19
    {
        public Sheet() { }
        public Sheet(Sheet o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
            yaw = o.yaw;
            y = o.y;
            down = o.down;
            open = o.open;
            phase = o.phase;
            since = o.since;
            fire = o.fire;
            path = o.path;
        }
        public override object Copy() => new Sheet(this);
        double IVec3OrXZ.x { get => x; set => x = value; }
        double IVec3OrXZ.z { get => z; set => z = value; }
        double ISimEventAtOrVec3OrXZ.x { get => x; set => x = value; }
        double ISimEventAtOrVec3OrXZ.z { get => z; set => z = value; }
        double INoiseAt.x { get => x; set => x = value; }
        double? INoiseAt.y { get => y; set => y = value.Value; }
        double INoiseAt.z { get => z; set => z = value; }
        double ICornerOfS.x { get => x; set => x = value; }
        double ICornerOfS.z { get => z; set => z = value; }
        double ICornerOfS.yaw { get => yaw; set => yaw = value; }
        double ICornerOfS.open { get => open; set => open = value; }
        double IWideOfS.open { get => open; set => open = value; }
        double? IShape19.x { get => x; set => x = value.Value; }
        double? IShape19.z { get => z; set => z = value.Value; }
    }

    public sealed partial class FireWays : ICopy
    {
        public FireWays() { }
        public FireWays(FireWays o)
        {
            if (o == null) return;
            rng = o.rng;
            cells = o.cells;
            embers = o.embers;
            hats = o.hats;
            tyres = o.tyres;
            trail = o.trail;
            next = o.next;
            left = o.left;
            spare = o.spare;
            foam = o.foam;
            sheet = o.sheet;
        }
        public object Copy() => new FireWays(this);
    }

    public sealed partial class FireWaysHats : ICopy
    {
        public FireWaysHats() { }
        public FireWaysHats(FireWaysHats o)
        {
            if (o == null) return;
            id = o.id;
            until = o.until;
        }
        public object Copy() => new FireWaysHats(this);
    }

    public sealed partial class FireWaysTrail : ICopy
    {
        public FireWaysTrail() { }
        public FireWaysTrail(FireWaysTrail o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
            at = o.at;
        }
        public object Copy() => new FireWaysTrail(this);
    }

    public sealed partial class FireWaysFoam : XZ, IVec3OrXZ, ISimEventAtOrVec3OrXZ, INoiseAt, IShape19
    {
        public FireWaysFoam() { }
        public FireWaysFoam(FireWaysFoam o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
            r = o.r;
            at = o.at;
        }
        public override object Copy() => new FireWaysFoam(this);
        double IVec3OrXZ.x { get => x; set => x = value; }
        double IVec3OrXZ.z { get => z; set => z = value; }
        double ISimEventAtOrVec3OrXZ.x { get => x; set => x = value; }
        double ISimEventAtOrVec3OrXZ.z { get => z; set => z = value; }
        double INoiseAt.x { get => x; set => x = value; }
        double? INoiseAt.y { get => default; set => Js.NoField("FireWaysFoam", "y"); }
        double INoiseAt.z { get => z; set => z = value; }
        double? IShape19.x { get => x; set => x = value.Value; }
        double? IShape19.z { get => z; set => z = value.Value; }
    }

    public sealed partial class Best3 : XZ, IVec3OrXZ, ISimEventAtOrVec3OrXZ, INoiseAt, IShape19
    {
        public Best3() { }
        public Best3(Best3 o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
            d = o.d;
        }
        public override object Copy() => new Best3(this);
        double IVec3OrXZ.x { get => x; set => x = value; }
        double IVec3OrXZ.z { get => z; set => z = value; }
        double ISimEventAtOrVec3OrXZ.x { get => x; set => x = value; }
        double ISimEventAtOrVec3OrXZ.z { get => z; set => z = value; }
        double INoiseAt.x { get => x; set => x = value; }
        double? INoiseAt.y { get => default; set => Js.NoField("Best3", "y"); }
        double INoiseAt.z { get => z; set => z = value; }
        double? IShape19.x { get => x; set => x = value.Value; }
        double? IShape19.z { get => z; set => z = value.Value; }
    }

    public sealed partial class WideOfS : ICopy, IWideOfS
    {
        public WideOfS() { }
        public WideOfS(WideOfS o)
        {
            if (o == null) return;
            open = o.open;
        }
        public WideOfS(IWideOfS o)
        {
            if (o == null) return;
            open = o.open;
        }
        public object Copy() => new WideOfS(this);
        double IWideOfS.open { get => open; set => open = value; }
    }
    [OneOf(typeof(WideOfS))]
    public interface IWideOfS : ICopy
    {
        double open { get; set; }
    }

    public sealed partial class CornerOfS : ICopy, IWideOfS, ICornerOfS
    {
        public CornerOfS() { }
        public CornerOfS(CornerOfS o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
            yaw = o.yaw;
            open = o.open;
        }
        public CornerOfS(ICornerOfS o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
            yaw = o.yaw;
            open = o.open;
        }
        public object Copy() => new CornerOfS(this);
        double IWideOfS.open { get => open; set => open = value; }
        double ICornerOfS.x { get => x; set => x = value; }
        double ICornerOfS.z { get => z; set => z = value; }
        double ICornerOfS.yaw { get => yaw; set => yaw = value; }
        double ICornerOfS.open { get => open; set => open = value; }
    }
    [OneOf(typeof(CornerOfS))]
    public interface ICornerOfS : ICopy, IWideOfS
    {
        double x { get; set; }
        double z { get; set; }
        double yaw { get; set; }
        new double open { get; set; }
    }

    public sealed partial class WaysFrameSheet : ICopy
    {
        public WaysFrameSheet() { }
        public WaysFrameSheet(WaysFrameSheet o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
            yaw = o.yaw;
            y = o.y;
            down = o.down;
            open = o.open;
            phase = o.phase;
        }
        public object Copy() => new WaysFrameSheet(this);
    }

    public sealed partial class WaysFrameEmbers : ICopy
    {
        public WaysFrameEmbers() { }
        public WaysFrameEmbers(WaysFrameEmbers o)
        {
            if (o == null) return;
            x = o.x;
            y = o.y;
            z = o.z;
            n = o.n;
        }
        public object Copy() => new WaysFrameEmbers(this);
    }

    public sealed partial class WaysFrameTyres : ICopy
    {
        public WaysFrameTyres() { }
        public WaysFrameTyres(WaysFrameTyres o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
            yaw = o.yaw;
            roll = o.roll;
            speed = o.speed;
            n = o.n;
        }
        public object Copy() => new WaysFrameTyres(this);
    }

    public sealed partial class WaysFrame : ICopy
    {
        public WaysFrame() { }
        public WaysFrame(WaysFrame o)
        {
            if (o == null) return;
            foamy = o.foamy;
            sheet = o.sheet;
            bits = o.bits;
            embers = o.embers;
            hats = o.hats;
            tyres = o.tyres;
            foam = o.foam;
        }
        public object Copy() => new WaysFrame(this);
    }
}
