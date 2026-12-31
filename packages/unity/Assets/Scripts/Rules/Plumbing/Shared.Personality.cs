// From packages/shared/src/personality.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class QuestionBack : ICopy
    {
        public QuestionBack() { }
        public QuestionBack(QuestionBack o)
        {
            if (o == null) return;
            ask = o.ask;
            answers = o.answers;
        }
        public object Copy() => new QuestionBack(this);
    }

    public sealed partial class PersonalityDef : ICopy
    {
        public PersonalityDef() { }
        public PersonalityDef(PersonalityDef o)
        {
            if (o == null) return;
            id = o.id;
            name = o.name;
            vibe = o.vibe;
            weight = o.weight;
            mood = o.mood;
            lieOdds = o.lieOdds;
            seatTells = o.seatTells;
            refuseLicense = o.refuseLicense;
            foldsOnRecord = o.foldsOnRecord;
            lines = o.lines;
            tellEvery = o.tellEvery;
            unasked = o.unasked;
            questionsBack = o.questionsBack;
        }
        public object Copy() => new PersonalityDef(this);
    }

    public sealed partial class HookDef : ICopy
    {
        public HookDef() { }
        public HookDef(HookDef o)
        {
            if (o == null) return;
            id = o.id;
            name = o.name;
            small = o.small;
            unasked = o.unasked;
        }
        public object Copy() => new HookDef(this);
    }
}
