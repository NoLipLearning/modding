// From packages/sim/src/othersActing.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Cue : ICopy
    {
        public Cue() { }
        public Cue(Cue o)
        {
            if (o == null) return;
            key = o.key;
            faces = o.faces;
            first = o.first;
            idle = o.idle;
            hands = o.hands;
            every = o.every;
            gaze = o.gaze;
        }
        public Cue(LifeEntry o)
        {
            if (o == null) return;
            faces = o.faces;
            first = o.first;
            idle = o.idle;
            every = o.every;
            gaze = o.gaze;
        }
        public object Copy() => new Cue(this);
        public Cue Assign(Cue o)
        {
            if (o == null) return this;
            if (o.key != null) key = o.key;
            if (o.faces != null) faces = o.faces;
            if (o.first != null) first = o.first;
            if (o.idle != null) idle = o.idle;
            if (o.hands != null) hands = o.hands;
            if (o.every != null) every = o.every;
            if (o.gaze != null) gaze = o.gaze;
            return this;
        }
    }

    public sealed partial class OtherFrame : ICopy
    {
        public OtherFrame() { }
        public OtherFrame(OtherFrame o)
        {
            if (o == null) return;
            hands = o.hands;
            beats = o.beats;
            gaze = o.gaze;
            expression = o.expression;
        }
        public object Copy() => new OtherFrame(this);
    }
}
