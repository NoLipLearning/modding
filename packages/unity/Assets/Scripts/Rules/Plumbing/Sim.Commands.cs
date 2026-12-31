// From packages/sim/src/commands.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class CommandInfo : ICopy
    {
        public CommandInfo() { }
        public CommandInfo(CommandInfo o)
        {
            if (o == null) return;
            group = o.group;
            label = o.label;
            text = o.text;
        }
        public object Copy() => new CommandInfo(this);
    }
}
