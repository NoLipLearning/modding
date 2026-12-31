// From packages/shared/src/interior.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Piece : ICopy
    {
        public Piece() { }
        public Piece(Piece o)
        {
            if (o == null) return;
            kind = o.kind;
            center = o.center;
            half = o.half;
            color = o.color;
            furniture = o.furniture;
            turns = o.turns;
        }
        public object Copy() => new Piece(this);
    }

    public sealed partial class LevelGeometry : ICopy
    {
        public LevelGeometry() { }
        public LevelGeometry(LevelGeometry o)
        {
            if (o == null) return;
            solids = o.solids;
            colliders = o.colliders;
            pieces = o.pieces;
            glass = o.glass;
        }
        public object Copy() => new LevelGeometry(this);
    }

    public sealed partial class LevelGeometryGlass : ICopy, ILevelGeometryGlass
    {
        public LevelGeometryGlass() { }
        public LevelGeometryGlass(LevelGeometryGlass o)
        {
            if (o == null) return;
            center = o.center;
            half = o.half;
        }
        public LevelGeometryGlass(ILevelGeometryGlass o)
        {
            if (o == null) return;
            center = o.center;
            half = o.half;
        }
        public object Copy() => new LevelGeometryGlass(this);
        Vec3 ILevelGeometryGlass.center { get => center; set => center = value; }
        Vec3 ILevelGeometryGlass.half { get => half; set => half = value; }
    }
    [OneOf(typeof(LevelGeometryGlass))]
    public interface ILevelGeometryGlass : ICopy
    {
        Vec3 center { get; set; }
        Vec3 half { get; set; }
    }

    public sealed partial class FurnitureEntry : ICopy
    {
        public FurnitureEntry() { }
        public FurnitureEntry(FurnitureEntry o)
        {
            if (o == null) return;
            w = o.w;
            h = o.h;
            d = o.d;
            color = o.color;
        }
        public object Copy() => new FurnitureEntry(this);
    }
}
