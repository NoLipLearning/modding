// From packages/sim/src/brain/life.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class LifeState : ICopy
    {
        public LifeState() { }
        public LifeState(LifeState o)
        {
            if (o == null) return;
            rng = o.rng;
            needs = o.needs;
            phase = o.phase;
            think = o.think;
            goal = o.goal;
            act = o.act;
            t = o.t;
            home = o.home;
            wall = o.wall;
            leans = o.leans;
            chatWith = o.chatWith;
            chatCool = o.chatCool;
            goalCool = o.goalCool;
            waryCool = o.waryCool;
            nervous = o.nervous;
            last = o.last;
            visits = o.visits;
            weak = o.weak;
            look = o.look;
            gawk = o.gawk;
            gossipCool = o.gossipCool;
            pairCool = o.pairCool;
            reportCool = o.reportCool;
            reported = o.reported;
            mate = o.mate;
            waitUntil = o.waitUntil;
            waitAgain = o.waitAgain;
            follow = o.follow;
            pairLeft = o.pairLeft;
        }
        public object Copy() => new LifeState(this);
        public object this[string k]
        {
            get
            {
                switch (k)
                {
                    case "rng": return rng;
                    case "needs": return needs;
                    case "phase": return phase;
                    case "think": return think;
                    case "goal": return goal;
                    case "act": return act;
                    case "t": return t;
                    case "home": return home;
                    case "wall": return wall;
                    case "leans": return leans;
                    case "chatWith": return chatWith;
                    case "chatCool": return chatCool;
                    case "goalCool": return goalCool;
                    case "waryCool": return waryCool;
                    case "nervous": return nervous;
                    case "last": return last;
                    case "visits": return visits;
                    case "weak": return weak;
                    case "look": return look;
                    case "gawk": return gawk;
                    case "gossipCool": return gossipCool;
                    case "pairCool": return pairCool;
                    case "reportCool": return reportCool;
                    case "reported": return reported;
                    case "mate": return mate;
                    case "waitUntil": return waitUntil;
                    case "waitAgain": return waitAgain;
                    case "follow": return follow;
                    case "pairLeft": return pairLeft;
                    default: return null;
                }
            }
            set
            {
                switch (k)
                {
                    case "rng": rng = (double)value; break;
                    case "needs": needs = (Table<double?>)value; break;
                    case "phase": phase = (string)value; break;
                    case "think": think = (double)value; break;
                    case "goal": goal = (LifeStateGoal)value; break;
                    case "act": act = (string)value; break;
                    case "t": t = (double)value; break;
                    case "home": home = (XZ)value; break;
                    case "wall": wall = (bool?)value; break;
                    case "leans": leans = (bool?)value; break;
                    case "chatWith": chatWith = (double?)value; break;
                    case "chatCool": chatCool = (double)value; break;
                    case "goalCool": goalCool = (double)value; break;
                    case "waryCool": waryCool = (double)value; break;
                    case "nervous": nervous = (bool?)value; break;
                    case "last": last = (double?)value; break;
                    case "visits": visits = (double)value; break;
                    case "weak": weak = (bool?)value; break;
                    case "look": look = (XZ)value; break;
                    case "gawk": gawk = (XZ)value; break;
                    case "gossipCool": gossipCool = (double?)value; break;
                    case "pairCool": pairCool = (double?)value; break;
                    case "reportCool": reportCool = (double?)value; break;
                    case "reported": reported = (double?)value; break;
                    case "mate": mate = (double?)value; break;
                    case "waitUntil": waitUntil = (double?)value; break;
                    case "waitAgain": waitAgain = (double?)value; break;
                    case "follow": follow = (double?)value; break;
                    case "pairLeft": pairLeft = (double?)value; break;
                    default: throw new Exception("no field " + k + " on LifeState");
                }
            }
        }
    }

    public sealed partial class LifeStateGoal : ICopy
    {
        public LifeStateGoal() { }
        public LifeStateGoal(LifeStateGoal o)
        {
            if (o == null) return;
            dest = o.dest;
            need = o.need;
            left = o.left;
        }
        public object Copy() => new LifeStateGoal(this);
    }

    public sealed partial class Place : ICopy
    {
        public Place() { }
        public Place(Place o)
        {
            if (o == null) return;
            id = o.id;
            kind = o.kind;
            spot = o.spot;
            look = o.look;
            needs = o.needs;
            acts = o.acts;
            dwell = o.dwell;
            wall = o.wall;
            through = o.through;
        }
        public Place(AddP o)
        {
            if (o == null) return;
            kind = o.kind;
            spot = o.spot;
            look = o.look;
            needs = o.needs;
            acts = o.acts;
            dwell = o.dwell;
            wall = o.wall;
            through = o.through;
        }
        public object Copy() => new Place(this);
    }

    public sealed partial class PlaceWall : ICopy
    {
        public PlaceWall() { }
        public PlaceWall(PlaceWall o)
        {
            if (o == null) return;
            at = o.at;
            look = o.look;
        }
        public object Copy() => new PlaceWall(this);
    }

    public sealed partial class Cand : ICopy
    {
        public Cand() { }
        public Cand(Cand o)
        {
            if (o == null) return;
            place = o.place;
            anchor = o.anchor;
            spur = o.spur;
        }
        public object Copy() => new Cand(this);
    }

    public sealed partial class Places : ICopy
    {
        public Places() { }
        public Places(Places o)
        {
            if (o == null) return;
            all = o.all;
            byWalk = o.byWalk;
        }
        public object Copy() => new Places(this);
    }

    public sealed partial class NearestOnResult : ICopy
    {
        public NearestOnResult() { }
        public NearestOnResult(NearestOnResult o)
        {
            if (o == null) return;
            at = o.at;
            d = o.d;
        }
        public object Copy() => new NearestOnResult(this);
    }

    public sealed partial class Walk : ICopy
    {
        public Walk() { }
        public Walk(Walk o)
        {
            if (o == null) return;
            id = o.id;
            points = o.points;
            when = o.when;
        }
        public object Copy() => new Walk(this);
    }

    public sealed partial class SeatOfResult : ICopy
    {
        public SeatOfResult() { }
        public SeatOfResult(SeatOfResult o)
        {
            if (o == null) return;
            spot = o.spot;
            look = o.look;
        }
        public object Copy() => new SeatOfResult(this);
    }

    public sealed partial class BrainLifeShape : ICopy
    {
        public BrainLifeShape() { }
        public BrainLifeShape(BrainLifeShape o)
        {
            if (o == null) return;
            w = o.w;
        }
        public object Copy() => new BrainLifeShape(this);
    }

    public sealed partial class NearestOfficerResult : ICopy
    {
        public NearestOfficerResult() { }
        public NearestOfficerResult(NearestOfficerResult o)
        {
            if (o == null) return;
            pos = o.pos;
            d = o.d;
        }
        public object Copy() => new NearestOfficerResult(this);
    }
}
