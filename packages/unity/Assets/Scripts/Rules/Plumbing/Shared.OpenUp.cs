// From packages/shared/src/openUp.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Interior : ICopy
    {
        public Interior() { }
        public Interior(Interior o)
        {
            if (o == null) return;
            height = o.height;
            ceiling = o.ceiling;
            walls = o.walls;
            floors = o.floors;
            rooms = o.rooms;
            furniture = o.furniture;
        }
        public object Copy() => new Interior(this);
    }

    public sealed partial class Wall : ICopy
    {
        public Wall() { }
        public Wall(Wall o)
        {
            if (o == null) return;
            from = o.from;
            to = o.to;
            thick = o.thick;
            height = o.height;
            openings = o.openings;
            color = o.color;
        }
        public object Copy() => new Wall(this);
    }

    public sealed partial class Opening : ICopy
    {
        public Opening() { }
        public Opening(Opening o)
        {
            if (o == null) return;
            at = o.at;
            width = o.width;
            kind = o.kind;
            sill = o.sill;
            top = o.top;
        }
        public object Copy() => new Opening(this);
    }

    public sealed partial class Floor : ICopy
    {
        public Floor() { }
        public Floor(Floor o)
        {
            if (o == null) return;
            area = o.area;
            kind = o.kind;
            color = o.color;
            shell = o.shell;
        }
        public object Copy() => new Floor(this);
    }

    public sealed partial class Room : ICopy
    {
        public Room() { }
        public Room(Room o)
        {
            if (o == null) return;
            id = o.id;
            name = o.name;
            areas = o.areas;
            clearable = o.clearable;
            site = o.site;
            own = o.own;
        }
        public object Copy() => new Room(this);
    }

    public sealed partial class Furn : ICopy
    {
        public Furn() { }
        public Furn(Furn o)
        {
            if (o == null) return;
            kind = o.kind;
            pos = o.pos;
            rotY = o.rotY;
            color = o.color;
        }
        public object Copy() => new Furn(this);
    }

    public sealed partial class Door : ICopy
    {
        public Door() { }
        public Door(Door o)
        {
            if (o == null) return;
            id = o.id;
            hinge = o.hinge;
            width = o.width;
            rotY = o.rotY;
            openAngle = o.openAngle;
            open = o.open;
            kind = o.kind;
            bars = o.bars;
            locked = o.locked;
            color = o.color;
        }
        public object Copy() => new Door(this);
    }

    public sealed partial class Out : ICopy
    {
        public Out() { }
        public Out(Out o)
        {
            if (o == null) return;
            walls = o.walls;
            floors = o.floors;
            rooms = o.rooms;
            furniture = o.furniture;
            doors = o.doors;
        }
        public object Copy() => new Out(this);
    }

    public sealed partial class ShopWin : ICopy
    {
        public ShopWin() { }
        public ShopWin(ShopWin o)
        {
            if (o == null) return;
            w = o.w;
            sill = o.sill;
            top = o.top;
        }
        public object Copy() => new ShopWin(this);
    }

    public sealed partial class Inner : ICopy
    {
        public Inner() { }
        public Inner(Inner o)
        {
            if (o == null) return;
            x0 = o.x0;
            x1 = o.x1;
            z0 = o.z0;
            z1 = o.z1;
        }
        public object Copy() => new Inner(this);
    }

    public sealed partial class HouseParams : ICopy
    {
        public HouseParams() { }
        public HouseParams(HouseParams o)
        {
            if (o == null) return;
            w = o.w;
            d = o.d;
            inside = o.inside;
            open = o.open;
        }
        public object Copy() => new HouseParams(this);
    }
}
