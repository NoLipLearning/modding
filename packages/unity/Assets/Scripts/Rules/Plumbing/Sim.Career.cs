// From packages/sim/src/career.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Rank : ICopy
    {
        public Rank() { }
        public Rank(Rank o)
        {
            if (o == null) return;
            title = o.title;
            xp = o.xp;
            blurb = o.blurb;
        }
        public object Copy() => new Rank(this);
    }

    public sealed partial class XpProgress : ICopy
    {
        public XpProgress() { }
        public XpProgress(XpProgress o)
        {
            if (o == null) return;
            rank = o.rank;
            title = o.title;
            into = o.into;
            span = o.span;
            frac = o.frac;
            toNext = o.toNext;
        }
        public object Copy() => new XpProgress(this);
    }

    public sealed partial class ReviewXpResult : ICopy
    {
        public ReviewXpResult() { }
        public ReviewXpResult(ReviewXpResult o)
        {
            if (o == null) return;
            total = o.total;
            parts = o.parts;
        }
        public object Copy() => new ReviewXpResult(this);
    }

    public sealed partial class PersonnelEntry : ICopy, IPersonnelEntry
    {
        public PersonnelEntry() { }
        public PersonnelEntry(PersonnelEntry o)
        {
            if (o == null) return;
            kind = o.kind;
            text = o.text;
        }
        public PersonnelEntry(IPersonnelEntry o)
        {
            if (o == null) return;
            kind = o.kind;
            text = o.text;
        }
        public object Copy() => new PersonnelEntry(this);
        string IPersonnelEntry.kind { get => kind; set => kind = value; }
        string IPersonnelEntry.text { get => text; set => text = value; }
    }
    [OneOf(typeof(PersonnelEntry))]
    public interface IPersonnelEntry : ICopy
    {
        string kind { get; set; }
        string text { get; set; }
    }
}
