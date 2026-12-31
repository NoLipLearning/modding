// From packages/sim/src/swarmShape.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class MeetDroneC : ICopy, IMeetDroneC
    {
        public MeetDroneC() { }
        public MeetDroneC(MeetDroneC o)
        {
            if (o == null) return;
            x = o.x;
            y = o.y;
            z = o.z;
            kind = o.kind;
        }
        public MeetDroneC(IMeetDroneC o)
        {
            if (o == null) return;
            x = o.x;
            y = o.y;
            z = o.z;
            kind = o.kind;
        }
        public object Copy() => new MeetDroneC(this);
        double IMeetDroneC.x { get => x; set => x = value; }
        double IMeetDroneC.y { get => y; set => y = value; }
        double IMeetDroneC.z { get => z; set => z = value; }
        double IMeetDroneC.kind { get => kind; set => kind = value; }
    }
    [OneOf(typeof(MeetDroneC))]
    public interface IMeetDroneC : ICopy
    {
        double x { get; set; }
        double y { get; set; }
        double z { get; set; }
        double kind { get; set; }
    }
}
