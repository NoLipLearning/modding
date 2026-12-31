// From packages/sim/src/review.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Review : ICopy
    {
        public Review() { }
        public Review(Review o)
        {
            if (o == null) return;
            callId = o.callId;
            news = o.news;
            seed = o.seed;
            mods = o.mods;
            bystander = o.bystander;
            clock = o.clock;
            moodPath = o.moodPath;
            score = o.score;
            grade = o.grade;
            items = o.items;
            outcome = o.outcome;
            verdict = o.verdict;
            truth = o.truth;
            duration = o.duration;
            cmds = o.cmds;
            shots = o.shots;
            pestShots = o.pestShots;
            hits = o.hits;
            dead = o.dead;
            injured = o.injured;
            fled = o.fled;
            officerDown = o.officerDown;
            cuffed = o.cuffed;
            unjustified = o.unjustified;
            tased = o.tased;
            sprayed = o.sprayed;
            driverShots = o.driverShots;
            objectives = o.objectives;
            flags = o.flags;
            civilians = o.civilians;
            civiliansHitByOfficer = o.civiliansHitByOfficer;
            officers = o.officers;
            you = o.you;
            extras = o.extras;
            ia = o.ia;
        }
        public Review(CoverStoryR o)
        {
            if (o == null) return;
            callId = o.callId;
            news = o.news;
            seed = o.seed;
            mods = o.mods;
            bystander = o.bystander;
            clock = o.clock;
            moodPath = o.moodPath;
            score = o.score;
            grade = o.grade;
            items = o.items;
            outcome = o.outcome;
            verdict = o.verdict;
            truth = o.truth;
            duration = o.duration;
            cmds = o.cmds;
            shots = o.shots;
            pestShots = o.pestShots;
            hits = o.hits;
            dead = o.dead;
            injured = o.injured;
            fled = o.fled;
            officerDown = o.officerDown;
            cuffed = o.cuffed;
            unjustified = o.unjustified;
            tased = o.tased;
            sprayed = o.sprayed;
            driverShots = o.driverShots;
            objectives = o.objectives;
            flags = o.flags;
            civilians = o.civilians;
            civiliansHitByOfficer = o.civiliansHitByOfficer;
            officers = o.officers;
            you = o.you;
            extras = o.extras;
        }
        public object Copy() => new Review(this);
    }

    public sealed partial class ReviewVerdict : ICopy
    {
        public ReviewVerdict() { }
        public ReviewVerdict(ReviewVerdict o)
        {
            if (o == null) return;
            text = o.text;
            tone = o.tone;
        }
        public object Copy() => new ReviewVerdict(this);
    }

    public sealed partial class ReviewObjectives : ICopy
    {
        public ReviewObjectives() { }
        public ReviewObjectives(ReviewObjectives o)
        {
            if (o == null) return;
            id = o.id;
            text = o.text;
            status = o.status;
        }
        public object Copy() => new ReviewObjectives(this);
    }

    public sealed partial class ReviewCivilians : ICopy
    {
        public ReviewCivilians() { }
        public ReviewCivilians(ReviewCivilians o)
        {
            if (o == null) return;
            id = o.id;
            name = o.name;
            outcome = o.outcome;
        }
        public object Copy() => new ReviewCivilians(this);
    }

    public sealed partial class ExtraReview : ICopy
    {
        public ExtraReview() { }
        public ExtraReview(ExtraReview o)
        {
            if (o == null) return;
            label = o.label;
            outcome = o.outcome;
        }
        public object Copy() => new ExtraReview(this);
    }

    public sealed partial class OfficerReview : ICopy
    {
        public OfficerReview() { }
        public OfficerReview(OfficerReview o)
        {
            if (o == null) return;
            name = o.name;
            cmds = o.cmds;
            shots = o.shots;
            hits = o.hits;
            unjustified = o.unjustified;
            tasers = o.tasers;
            civilianHits = o.civilianHits;
            down = o.down;
            friendly = o.friendly;
        }
        public object Copy() => new OfficerReview(this);
    }

    public sealed partial class StopItemsS : ICopy
    {
        public StopItemsS() { }
        public StopItemsS(StopItemsS o)
        {
            if (o == null) return;
            cuffed = o.cuffed;
            ending = o.ending;
            said = o.said;
            intent = o.intent;
        }
        public object Copy() => new StopItemsS(this);
    }

    public sealed partial class BadTurnResult : ICopy
    {
        public BadTurnResult() { }
        public BadTurnResult(BadTurnResult o)
        {
            if (o == null) return;
            t = o.t;
            did = o.did;
        }
        public object Copy() => new BadTurnResult(this);
    }
}
