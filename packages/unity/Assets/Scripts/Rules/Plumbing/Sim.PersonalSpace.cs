// From packages/sim/src/personalSpace.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Placed : ICopy, IPlaced
    {
        public Placed() { }
        public Placed(Placed o)
        {
            if (o == null) return;
            pos = o.pos;
            yaw = o.yaw;
            path = o.path;
            stage = o.stage;
        }
        public Placed(IPlaced o)
        {
            if (o == null) return;
            pos = o.pos;
            yaw = o.yaw;
            path = o.path;
            stage = o.stage;
        }
        public object Copy() => new Placed(this);
        Vec3 IPlaced.pos { get => pos; set => pos = value; }
        double IPlaced.yaw { get => yaw; set => yaw = value; }
        List<Vec3> IPlaced.path { get => path; set => path = value; }
        IPlacedStage IPlaced.stage { get => stage; set => stage = value; }
    }
    [OneOf(typeof(Placed))]
    public interface IPlaced : ICopy
    {
        Vec3 pos { get; set; }
        double yaw { get; set; }
        List<Vec3> path { get; set; }
        IPlacedStage stage { get; set; }
    }

    public sealed partial class PlacedStage : ICopy, IPlacedStage
    {
        public PlacedStage() { }
        public PlacedStage(PlacedStage o)
        {
            if (o == null) return;
            body = o.body;
            move = o.move;
        }
        public PlacedStage(IPlacedStage o)
        {
            if (o == null) return;
            body = o.body;
            move = o.move;
        }
        public object Copy() => new PlacedStage(this);
        string IPlacedStage.body { get => body; set => body = value; }
        object IPlacedStage.move { get => move; set => move = value; }
    }
    [OneOf(typeof(PlacedStage))]
    public interface IPlacedStage : ICopy
    {
        string body { get; set; }
        object move { get; set; }
    }

    public sealed partial class Upright : ICopy
    {
        public Upright() { }
        public Upright(Upright o)
        {
            if (o == null) return;
            id = o.id;
            pos = o.pos;
            @fixed = o.@fixed;
        }
        public object Copy() => new Upright(this);
    }

    public sealed partial class CarDoor : ICopy
    {
        public CarDoor() { }
        public CarDoor(CarDoor o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
            w = o.w;
            open = o.open;
        }
        public object Copy() => new CarDoor(this);
    }
}
