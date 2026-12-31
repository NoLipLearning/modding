// From packages/sim/src/fpvPoses.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class FpvPoseAt : ICopy, IShapeArg
    {
        public FpvPoseAt() { }
        public FpvPoseAt(FpvPoseAt o)
        {
            if (o == null) return;
            up = o.up;
            side = o.side;
            bag = o.bag;
            panic = o.panic;
            v = o.v;
        }
        public object Copy() => new FpvPoseAt(this);
        double IShapeArg.up { get => up; set => up = value; }
        double IShapeArg.side { get => side; set => side = value; }
        double IShapeArg.panic { get => panic; set => panic = value; }
        double? IShapeArg.v { get => v; set => v = value; }
    }

    public sealed partial class ShapeArg : ICopy, IShapeArg
    {
        public ShapeArg() { }
        public ShapeArg(ShapeArg o)
        {
            if (o == null) return;
            up = o.up;
            side = o.side;
            panic = o.panic;
            v = o.v;
        }
        public ShapeArg(IShapeArg o)
        {
            if (o == null) return;
            up = o.up;
            side = o.side;
            panic = o.panic;
            v = o.v;
        }
        public object Copy() => new ShapeArg(this);
        double IShapeArg.up { get => up; set => up = value; }
        double IShapeArg.side { get => side; set => side = value; }
        double IShapeArg.panic { get => panic; set => panic = value; }
        double? IShapeArg.v { get => v; set => v = value; }
    }
    [OneOf(typeof(ShapeArg))]
    public interface IShapeArg : ICopy
    {
        double up { get; set; }
        double side { get; set; }
        double panic { get; set; }
        double? v { get; set; }
    }
}
