// From packages/sim/src/cases.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class CaseStamp : ICopy
    {
        public CaseStamp() { }
        public CaseStamp(CaseStamp o)
        {
            if (o == null) return;
            grade = o.grade;
            score = o.score;
            endings = o.endings;
            plays = o.plays;
        }
        public object Copy() => new CaseStamp(this);
    }
}
