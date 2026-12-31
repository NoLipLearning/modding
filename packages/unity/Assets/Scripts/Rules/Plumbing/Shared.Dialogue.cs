// From packages/shared/src/dialogue.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class FactDef : ICopy
    {
        public FactDef() { }
        public FactDef(FactDef o)
        {
            if (o == null) return;
            id = o.id;
            label = o.label;
            truth = o.truth;
            lie = o.lie;
            lieOdds = o.lieOdds;
            evidence = o.evidence;
            callout = o.callout;
            confess = o.confess;
        }
        public object Copy() => new FactDef(this);
    }

    public sealed partial class QuestionDef : ICopy
    {
        public QuestionDef() { }
        public QuestionDef(QuestionDef o)
        {
            if (o == null) return;
            id = o.id;
            label = o.label;
            text = o.text;
            truth = o.truth;
            fact = o.fact;
            lie = o.lie;
            opens = o.opens;
            needs = o.needs;
            gives = o.gives;
        }
        public object Copy() => new QuestionDef(this);
    }

    public sealed partial class StoryDef : ICopy
    {
        public StoryDef() { }
        public StoryDef(StoryDef o)
        {
            if (o == null) return;
            facts = o.facts;
            questions = o.questions;
            vars = o.vars;
            byType = o.byType;
            known = o.known;
            cast = o.cast;
            common = o.common;
            witnesses = o.witnesses;
        }
        public object Copy() => new StoryDef(this);
    }

    public sealed partial class CommonDialogue : ICopy
    {
        public CommonDialogue() { }
        public CommonDialogue(CommonDialogue o)
        {
            if (o == null) return;
            questions = o.questions;
            lines = o.lines;
            reactions = o.reactions;
            chat = o.chat;
            interruptions = o.interruptions;
            lostPlace = o.lostPlace;
            buttIn = o.buttIn;
            silence = o.silence;
            prompts = o.prompts;
            cuffed = o.cuffed;
            cuffing = o.cuffing;
            waiting = o.waiting;
            comments = o.comments;
            oneAtATime = o.oneAtATime;
            alreadyAsked = o.alreadyAsked;
            accuse = o.accuse;
            witness = o.witness;
        }
        public object Copy() => new CommonDialogue(this);
    }
}
