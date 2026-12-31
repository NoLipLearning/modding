// From packages/sim/src/driver/personality.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class PersonalityState : ICopy
    {
        public PersonalityState() { }
        public PersonalityState(PersonalityState o)
        {
            if (o == null) return;
            id = o.id;
            rng = o.rng;
            greeted = o.greeted;
            refusals = o.refusals;
            explains = o.explains;
            seatTell = o.seatTell;
            nextTell = o.nextTell;
            nextIdle = o.nextIdle;
            calmUntil = o.calmUntil;
            hook = o.hook;
            recent = o.recent;
        }
        public object Copy() => new PersonalityState(this);
    }

    public sealed partial class PersonalityStateSeatTell : ICopy
    {
        public PersonalityStateSeatTell() { }
        public PersonalityStateSeatTell(PersonalityStateSeatTell o)
        {
            if (o == null) return;
            kind = o.kind;
            until = o.until;
        }
        public object Copy() => new PersonalityStateSeatTell(this);
    }
}
