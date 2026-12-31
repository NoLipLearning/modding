// From packages/shared/src/decor.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Box : ICopy, ILevelGeometryGlass
    {
        public Box() { }
        public Box(Box o)
        {
            if (o == null) return;
            center = o.center;
            half = o.half;
            tag = o.tag;
        }
        public object Copy() => new Box(this);
        Vec3 ILevelGeometryGlass.center { get => center; set => center = value; }
        Vec3 ILevelGeometryGlass.half { get => half; set => half = value; }
    }

    public sealed partial class Aabb : ICopy, IAabb
    {
        public Aabb() { }
        public Aabb(Aabb o)
        {
            if (o == null) return;
            minX = o.minX;
            maxX = o.maxX;
            minZ = o.minZ;
            maxZ = o.maxZ;
        }
        public Aabb(IAabb o)
        {
            if (o == null) return;
            minX = o.minX;
            maxX = o.maxX;
            minZ = o.minZ;
            maxZ = o.maxZ;
        }
        public object Copy() => new Aabb(this);
        double IAabb.minX { get => minX; set => minX = value; }
        double IAabb.maxX { get => maxX; set => maxX = value; }
        double IAabb.minZ { get => minZ; set => minZ = value; }
        double IAabb.maxZ { get => maxZ; set => maxZ = value; }
    }
    [OneOf(typeof(Aabb))]
    public interface IAabb : ICopy
    {
        double minX { get; set; }
        double maxX { get; set; }
        double minZ { get; set; }
        double maxZ { get; set; }
    }

    public sealed partial class Building : ICopy
    {
        public Building() { }
        public Building(Building o)
        {
            if (o == null) return;
            area = o.area;
            h = o.h;
            facing = o.facing;
            wall = o.wall;
            trim = o.trim;
            floors = o.floors;
            sign = o.sign;
            signGlow = o.signGlow;
            sub = o.sub;
            awning = o.awning;
            band = o.band;
            parapet = o.parapet;
            windows = o.windows;
            rooms = o.rooms;
            rollups = o.rollups;
            tv = o.tv;
            taped = o.taped;
            walkway = o.walkway;
            hollow = o.hollow;
            shell = o.shell;
            open = o.open;
            cut = o.cut;
            door = o.door;
            notes = o.notes;
        }
        public object Copy() => new Building(this);
    }

    public sealed partial class Parts : ICopy
    {
        public Parts() { }
        public Parts(Parts o)
        {
            if (o == null) return;
            area = o.area;
            h = o.h;
        }
        public object Copy() => new Parts(this);
    }

    public sealed partial class Keep : ICopy
    {
        public Keep() { }
        public Keep(Keep o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
            r = o.r;
        }
        public object Copy() => new Keep(this);
    }

    public sealed partial class Prm : ICopy
    {
        public Prm() { }
        public Prm(Prm o)
        {
            if (o == null) return;
            w = o.w;
            d = o.d;
        }
        public object Copy() => new Prm(this);
    }
}
