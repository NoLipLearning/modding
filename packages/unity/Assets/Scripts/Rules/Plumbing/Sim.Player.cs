// From packages/sim/src/player.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Speed2 : ICopy
    {
        public Speed2() { }
        public Speed2(Speed2 o)
        {
            if (o == null) return;
            crouch = o.crouch;
            sprint = o.sprint;
            aim = o.aim;
            walk = o.walk;
        }
        public object Copy() => new Speed2(this);
    }

    public sealed partial class DropPushIntoWallO : ICopy, IDropPushIntoWallO
    {
        public DropPushIntoWallO() { }
        public DropPushIntoWallO(DropPushIntoWallO o)
        {
            if (o == null) return;
            pos = o.pos;
            vel = o.vel;
        }
        public DropPushIntoWallO(IDropPushIntoWallO o)
        {
            if (o == null) return;
            pos = o.pos;
            vel = o.vel;
        }
        public object Copy() => new DropPushIntoWallO(this);
        Vec3 IDropPushIntoWallO.pos { get => pos; set => pos = value; }
        Vec3 IDropPushIntoWallO.vel { get => vel; set => vel = value; }
    }
    [OneOf(typeof(DropPushIntoWallO))]
    public interface IDropPushIntoWallO : ICopy
    {
        Vec3 pos { get; set; }
        Vec3 vel { get; set; }
    }
}
