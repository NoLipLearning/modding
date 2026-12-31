// From packages/shared/src/beatSheet.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class BeatSheetResult : ICopy
    {
        public BeatSheetResult() { }
        public BeatSheetResult(BeatSheetResult o)
        {
            if (o == null) return;
            incident = o.incident;
            notes = o.notes;
            errors = o.errors;
        }
        public object Copy() => new BeatSheetResult(this);
    }

    public sealed partial class Shape : ICopy
    {
        public Shape() { }
        public Shape(Shape o)
        {
            if (o == null) return;
            @event = o.@event;
            where = o.where;
        }
        public object Copy() => new Shape(this);
    }

    public sealed partial class Where : ICopy
    {
        public Where() { }
        public Where(Where o)
        {
            if (o == null) return;
            group = o.group;
        }
        public object Copy() => new Where(this);
    }

    public sealed partial class ShapeWhere : ICopy
    {
        public ShapeWhere() { }
        public ShapeWhere(ShapeWhere o)
        {
            if (o == null) return;
            dead = o.dead;
        }
        public object Copy() => new ShapeWhere(this);
    }

    public sealed partial class SectionsResult : ICopy
    {
        public SectionsResult() { }
        public SectionsResult(SectionsResult o)
        {
            if (o == null) return;
            head = o.head;
            parts = o.parts;
        }
        public object Copy() => new SectionsResult(this);
    }

    public sealed partial class ShapeNot : ICopy
    {
        public ShapeNot() { }
        public ShapeNot(ShapeNot o)
        {
            if (o == null) return;
            @event = o.@event;
        }
        public object Copy() => new ShapeNot(this);
    }

    public sealed partial class Shape4 : ICopy
    {
        public Shape4() { }
        public Shape4(Shape4 o)
        {
            if (o == null) return;
            radio = o.radio;
        }
        public object Copy() => new Shape4(this);
    }

    public sealed partial class Civilians : ICopy
    {
        public Civilians() { }
        public Civilians(Civilians o)
        {
            if (o == null) return;
            id = o.id;
            name = o.name;
            start = o.start;
            exit = o.exit;
            odds = o.odds;
            asHappened = o.asHappened;
        }
        public object Copy() => new Civilians(this);
    }

    public sealed partial class Unfit : ICopy
    {
        public Unfit() { }
        public Unfit(Unfit o)
        {
            if (o == null) return;
            issues = o.issues;
        }
        public object Copy() => new Unfit(this);
    }

    public sealed partial class UnfitIssues : ICopy
    {
        public UnfitIssues() { }
        public UnfitIssues(UnfitIssues o)
        {
            if (o == null) return;
            path = o.path;
            message = o.message;
        }
        public object Copy() => new UnfitIssues(this);
    }
}
