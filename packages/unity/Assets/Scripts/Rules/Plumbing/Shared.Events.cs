// From packages/shared/src/events.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Hit : ICopy
    {
        public Hit() { }
        public Hit(Hit o)
        {
            if (o == null) return;
            kind = o.kind;
            zone = o.zone;
            part = o.part;
            local = o.local;
            p = o.p;
            n = o.n;
            si = o.si;
            tag = o.tag;
            id = o.id;
        }
        public object Copy() => new Hit(this);
    }

    public sealed partial class SimEvent : ICopy, ILine, ISpoken, IDripTag, IShape10OrSimEvent, ISceneSilencesLine, ISpeakerOfE, IKeepPursuitsEvents, IFirstSeenE
    {
        public SimEvent() { }
        public SimEvent(SimEvent o)
        {
            if (o == null) return;
            t = o.t;
            type = o.type;
            oi = o.oi;
            si = o.si;
            text = o.text;
            from = o.from;
            heard = o.heard;
            urgent = o.urgent;
            dur = o.dur;
            wait = o.wait;
            rate = o.rate;
            take = o.take;
            loud = o.loud;
            id = o.id;
            group = o.group;
            mood = o.mood;
            found = o.found;
            finds = o.finds;
            reason = o.reason;
            who = o.who;
            civ = o.civ;
            tag = o.tag;
            checkin = o.checkin;
            to = o.to;
            continuation = o.continuation;
            over = o.over;
            radio = o.radio;
            item = o.item;
            by = o.by;
            weapon = o.weapon;
            gun = o.gun;
            dir = o.dir;
            justified = o.justified;
            state = o.state;
            critter = o.critter;
            hit = o.hit;
            pellets = o.pellets;
            pane = o.pane;
            p = o.p;
            n = o.n;
            a = o.a;
            b = o.b;
            phase = o.phase;
            at = o.at;
            pos = o.pos;
            ry = o.ry;
            big = o.big;
            ragdoll = o.ragdoll;
            dead = o.dead;
            bleed = o.bleed;
            size = o.size;
            after = o.after;
            car = o.car;
            ok = o.ok;
            behavior = o.behavior;
            zone = o.zone;
            intervener = o.intervener;
            again = o.again;
            patient = o.patient;
            outcome = o.outcome;
            got = o.got;
            cause = o.cause;
            man = o.man;
            words = o.words;
            open = o.open;
            how = o.how;
            name = o.name;
            status = o.status;
            cue = o.cue;
            yaw = o.yaw;
            later = o.later;
            clock = o.clock;
            left = o.left;
            hp = o.hp;
            ff = o.ff;
            lights = o.lights;
            siren = o.siren;
            on = o.on;
            speed = o.speed;
            kind = o.kind;
            what = o.what;
            tyres = o.tyres;
            police = o.police;
            target = o.target;
            into = o.into;
            point = o.point;
            backup = o.backup;
            self = o.self;
            winded = o.winded;
            spoken = o.spoken;
            why = o.why;
            about = o.about;
            q = o.q;
            overshare = o.overshare;
            fact = o.fact;
            src = o.src;
            label = o.label;
            honest = o.honest;
            result = o.result;
            pass = o.pass;
            shown = o.shown;
            still = o.still;
            loser = o.loser;
            down = o.down;
            warranted = o.warranted;
            limb = o.limb;
            compliant = o.compliant;
            hand = o.hand;
            @do = o.@do;
            hands = o.hands;
            hard = o.hard;
            special = o.special;
            wave = o.wave;
            cleared = o.cleared;
            walker = o.walker;
            burst = o.burst;
            part = o.part;
            body = o.body;
            of = o.of;
            @for = o.@for;
            heal = o.heal;
            killed = o.killed;
            bites = o.bites;
            drone = o.drone;
            held = o.held;
            dist = o.dist;
            fell = o.fell;
        }
        public SimEvent(ILine o)
        {
            if (o == null) return;
            type = o.type;
            oi = o.oi;
            si = o.si;
            text = o.text;
            from = o.from;
            heard = o.heard;
            urgent = o.urgent;
            dur = o.dur;
            wait = o.wait;
            rate = o.rate;
            take = o.take;
            loud = o.loud;
            id = o.id;
            group = o.group;
            who = o.who;
            civ = o.civ;
            tag = o.tag;
            checkin = o.checkin;
            to = o.to;
            continuation = o.continuation;
            over = o.over;
            spoken = o.spoken;
        }
        public SimEvent(FireCrewRulesShape o)
        {
            if (o == null) return;
            t = o.t;
            type = o.type;
            dir = o.dir;
            at = o.at;
        }
        public object Copy() => new SimEvent(this);
        public SimEvent Assign(IDripTag o)
        {
            if (o == null) return this;
            if (o.si != null) si = o.si;
            return this;
        }
        public SimEvent Assign(Tag o)
        {
            if (o == null) return this;
            if (o.oi != null) oi = o.oi;
            return this;
        }
        public SimEvent Assign(IIv o)
        {
            if (o == null) return this;
            if (o.intervener != null) intervener = o.intervener;
            return this;
        }
        public SimEvent Assign(IBig o)
        {
            if (o == null) return this;
            if (o.big != null) big = o.big;
            return this;
        }
        string ILine.type { get => type; set => type = value; }
        double? ILine.take { get => take; set => take = value; }
        double? ILine.loud { get => loud; set => loud = value; }
        double? ILine.wait { get => wait; set => wait = value; }
        string ILine.text { get => text; set => text = value; }
        string ILine.from { get => (string)from; set => from = value; }
        double? ILine.oi { get => oi; set => oi = value; }
        double? ILine.si { get => si; set => si = value; }
        bool? ILine.heard { get => heard; set => heard = value; }
        bool? ILine.urgent { get => urgent; set => urgent = value; }
        double? ILine.dur { get => dur; set => dur = value; }
        double? ILine.rate { get => rate; set => rate = value; }
        string ILine.id { get => id; set => id = value; }
        string ILine.group { get => group; set => group = value; }
        string ILine.who { get => (string)who; set => who = value; }
        string ILine.to { get => (string)to; set => to = value; }
        bool? ILine.over { get => over; set => over = value; }
        string ILine.tag { get => tag; set => tag = value; }
        string ILine.civ { get => civ; set => civ = value; }
        bool? ILine.checkin { get => checkin; set => checkin = value; }
        double? ILine.continuation { get => continuation; set => continuation = value; }
        bool? ILine.spoken { get => spoken; set => spoken = value; }
        string ISpoken.type { get => type; set => type = value; }
        string ISpoken.who { get => (string)who; set => who = value; }
        string ISpoken.civ { get => civ; set => civ = value; }
        double? ISpoken.si { get => si; set => si = value; }
        string ISpoken.id { get => id; set => id = value; }
        string ISpoken.text { get => text; set => text = value; }
        double? ISpoken.dur { get => dur; set => dur = value; }
        double? ISpoken.oi { get => oi; set => oi = value; }
        double? IDripTag.si { get => si; set => si = value; }
        double IShape10OrSimEvent.t { get => t; set => t = value; }
        string ISceneSilencesLine.type { get => type; set => type = value; }
        string ISceneSilencesLine.who { get => (string)who; set => who = value; }
        string ISceneSilencesLine.group { get => group; set => group = value; }
        string ISceneSilencesLine.civ { get => civ; set => civ = value; }
        double? ISceneSilencesLine.si { get => si; set => si = value; }
        string ISpeakerOfE.who { get => (string)who; set => who = value; }
        string ISpeakerOfE.civ { get => civ; set => civ = value; }
        double? ISpeakerOfE.si { get => si; set => si = value; }
        string IKeepPursuitsEvents.type { get => type; set => type = value; }
        double IKeepPursuitsEvents.t { get => t; set => t = value; }
        double IFirstSeenE.t { get => t; set => t = value; }
        double? IFirstSeenE.si { get => si; set => si = value; }
        public object this[string k]
        {
            get
            {
                switch (k)
                {
                    case "t": return t;
                    case "type": return type;
                    case "oi": return oi;
                    case "si": return si;
                    case "text": return text;
                    case "from": return from;
                    case "heard": return heard;
                    case "urgent": return urgent;
                    case "dur": return dur;
                    case "wait": return wait;
                    case "rate": return rate;
                    case "take": return take;
                    case "loud": return loud;
                    case "id": return id;
                    case "group": return group;
                    case "mood": return mood;
                    case "found": return found;
                    case "finds": return finds;
                    case "reason": return reason;
                    case "who": return who;
                    case "civ": return civ;
                    case "tag": return tag;
                    case "checkin": return checkin;
                    case "to": return to;
                    case "continuation": return continuation;
                    case "over": return over;
                    case "radio": return radio;
                    case "item": return item;
                    case "by": return by;
                    case "weapon": return weapon;
                    case "gun": return gun;
                    case "dir": return dir;
                    case "justified": return justified;
                    case "state": return state;
                    case "critter": return critter;
                    case "hit": return hit;
                    case "pellets": return pellets;
                    case "pane": return pane;
                    case "p": return p;
                    case "n": return n;
                    case "a": return a;
                    case "b": return b;
                    case "phase": return phase;
                    case "at": return at;
                    case "pos": return pos;
                    case "ry": return ry;
                    case "big": return big;
                    case "ragdoll": return ragdoll;
                    case "dead": return dead;
                    case "bleed": return bleed;
                    case "size": return size;
                    case "after": return after;
                    case "car": return car;
                    case "ok": return ok;
                    case "behavior": return behavior;
                    case "zone": return zone;
                    case "intervener": return intervener;
                    case "again": return again;
                    case "patient": return patient;
                    case "outcome": return outcome;
                    case "got": return got;
                    case "cause": return cause;
                    case "man": return man;
                    case "words": return words;
                    case "open": return open;
                    case "how": return how;
                    case "name": return name;
                    case "status": return status;
                    case "cue": return cue;
                    case "yaw": return yaw;
                    case "later": return later;
                    case "clock": return clock;
                    case "left": return left;
                    case "hp": return hp;
                    case "ff": return ff;
                    case "lights": return lights;
                    case "siren": return siren;
                    case "on": return on;
                    case "speed": return speed;
                    case "kind": return kind;
                    case "what": return what;
                    case "tyres": return tyres;
                    case "police": return police;
                    case "target": return target;
                    case "into": return into;
                    case "point": return point;
                    case "backup": return backup;
                    case "self": return self;
                    case "winded": return winded;
                    case "spoken": return spoken;
                    case "why": return why;
                    case "about": return about;
                    case "q": return q;
                    case "overshare": return overshare;
                    case "fact": return fact;
                    case "src": return src;
                    case "label": return label;
                    case "honest": return honest;
                    case "result": return result;
                    case "pass": return pass;
                    case "shown": return shown;
                    case "still": return still;
                    case "loser": return loser;
                    case "down": return down;
                    case "warranted": return warranted;
                    case "limb": return limb;
                    case "compliant": return compliant;
                    case "hand": return hand;
                    case "do": return @do;
                    case "hands": return hands;
                    case "hard": return hard;
                    case "special": return special;
                    case "wave": return wave;
                    case "cleared": return cleared;
                    case "walker": return walker;
                    case "burst": return burst;
                    case "part": return part;
                    case "body": return body;
                    case "of": return of;
                    case "for": return @for;
                    case "heal": return heal;
                    case "killed": return killed;
                    case "bites": return bites;
                    case "drone": return drone;
                    case "held": return held;
                    case "dist": return dist;
                    case "fell": return fell;
                    default: return null;
                }
            }
            set
            {
                switch (k)
                {
                    case "t": t = (double)value; break;
                    case "type": type = (string)value; break;
                    case "oi": oi = (double?)value; break;
                    case "si": si = (double?)value; break;
                    case "text": text = (string)value; break;
                    case "from": from = value; break;
                    case "heard": heard = (bool?)value; break;
                    case "urgent": urgent = (bool?)value; break;
                    case "dur": dur = (double?)value; break;
                    case "wait": wait = (double?)value; break;
                    case "rate": rate = (double?)value; break;
                    case "take": take = (double?)value; break;
                    case "loud": loud = (double?)value; break;
                    case "id": id = (string)value; break;
                    case "group": group = (string)value; break;
                    case "mood": mood = (string)value; break;
                    case "found": found = (string)value; break;
                    case "finds": finds = (List<IPersonnelEntry>)value; break;
                    case "reason": reason = (string)value; break;
                    case "who": who = value; break;
                    case "civ": civ = (string)value; break;
                    case "tag": tag = (string)value; break;
                    case "checkin": checkin = (bool?)value; break;
                    case "to": to = value; break;
                    case "continuation": continuation = (double?)value; break;
                    case "over": over = (bool?)value; break;
                    case "radio": radio = (bool?)value; break;
                    case "item": item = (string)value; break;
                    case "by": by = value; break;
                    case "weapon": weapon = (string)value; break;
                    case "gun": gun = (string)value; break;
                    case "dir": dir = (IVec3OrXZ)value; break;
                    case "justified": justified = (bool?)value; break;
                    case "state": state = (string)value; break;
                    case "critter": critter = (bool?)value; break;
                    case "hit": hit = value; break;
                    case "pellets": pellets = (List<SimEventPellets>)value; break;
                    case "pane": pane = (string)value; break;
                    case "p": p = (Vec3)value; break;
                    case "n": n = value; break;
                    case "a": a = value; break;
                    case "b": b = (Vec3)value; break;
                    case "phase": phase = (string)value; break;
                    case "at": at = (ISimEventAtOrVec3OrXZ)value; break;
                    case "pos": pos = (Vec3)value; break;
                    case "ry": ry = (double?)value; break;
                    case "big": big = (string)value; break;
                    case "ragdoll": ragdoll = (bool?)value; break;
                    case "dead": dead = (bool?)value; break;
                    case "bleed": bleed = (double?)value; break;
                    case "size": size = (double?)value; break;
                    case "after": after = (double?)value; break;
                    case "car": car = value; break;
                    case "ok": ok = (bool?)value; break;
                    case "behavior": behavior = (string)value; break;
                    case "zone": zone = (string)value; break;
                    case "intervener": intervener = (string)value; break;
                    case "again": again = (bool?)value; break;
                    case "patient": patient = (string)value; break;
                    case "outcome": outcome = (string)value; break;
                    case "got": got = (List<string>)value; break;
                    case "cause": cause = (string)value; break;
                    case "man": man = (double?)value; break;
                    case "words": words = (string)value; break;
                    case "open": open = (bool?)value; break;
                    case "how": how = (string)value; break;
                    case "name": name = (string)value; break;
                    case "status": status = (string)value; break;
                    case "cue": cue = (string)value; break;
                    case "yaw": yaw = (double?)value; break;
                    case "later": later = (string)value; break;
                    case "clock": clock = (string)value; break;
                    case "left": left = (double?)value; break;
                    case "hp": hp = (double?)value; break;
                    case "ff": ff = (double?)value; break;
                    case "lights": lights = (bool?)value; break;
                    case "siren": siren = (bool?)value; break;
                    case "on": on = (bool?)value; break;
                    case "speed": speed = (double?)value; break;
                    case "kind": kind = value; break;
                    case "what": what = (string)value; break;
                    case "tyres": tyres = (double?)value; break;
                    case "police": police = (bool?)value; break;
                    case "target": target = (string)value; break;
                    case "into": into = (string)value; break;
                    case "point": point = (string)value; break;
                    case "backup": backup = (bool?)value; break;
                    case "self": self = (bool?)value; break;
                    case "winded": winded = (bool?)value; break;
                    case "spoken": spoken = (bool?)value; break;
                    case "why": why = (string)value; break;
                    case "about": about = (string)value; break;
                    case "q": q = (double?)value; break;
                    case "overshare": overshare = (bool?)value; break;
                    case "fact": fact = (string)value; break;
                    case "src": src = (string)value; break;
                    case "label": label = (string)value; break;
                    case "honest": honest = (bool?)value; break;
                    case "result": result = (string)value; break;
                    case "pass": pass = (bool?)value; break;
                    case "shown": shown = (List<double>)value; break;
                    case "still": still = (List<double>)value; break;
                    case "loser": loser = (double?)value; break;
                    case "down": down = (bool?)value; break;
                    case "warranted": warranted = (bool?)value; break;
                    case "limb": limb = (string)value; break;
                    case "compliant": compliant = value; break;
                    case "hand": hand = (string)value; break;
                    case "do": @do = (string)value; break;
                    case "hands": hands = (string)value; break;
                    case "hard": hard = (bool?)value; break;
                    case "special": special = (string)value; break;
                    case "wave": wave = (double?)value; break;
                    case "cleared": cleared = (bool?)value; break;
                    case "walker": walker = (double?)value; break;
                    case "burst": burst = (bool?)value; break;
                    case "part": part = (string)value; break;
                    case "body": body = (bool?)value; break;
                    case "of": of = (double?)value; break;
                    case "for": @for = (double?)value; break;
                    case "heal": heal = (bool?)value; break;
                    case "killed": killed = (double?)value; break;
                    case "bites": bites = (double?)value; break;
                    case "drone": drone = (double?)value; break;
                    case "held": held = (bool?)value; break;
                    case "dist": dist = (double?)value; break;
                    case "fell": fell = (bool?)value; break;
                    default: throw new Exception("no field " + k + " on SimEvent");
                }
            }
        }
    }

    [OneOf(typeof(SimEvent), typeof(Shape10))]
    public interface IShape10OrSimEvent : ICopy
    {
        double t { get; set; }
    }

    public sealed partial class SimEventPellets : ICopy
    {
        public SimEventPellets() { }
        public SimEventPellets(SimEventPellets o)
        {
            if (o == null) return;
            dir = o.dir;
            hit = o.hit;
        }
        public object Copy() => new SimEventPellets(this);
    }

    public sealed partial class SimEventAt : ICopy, ISimEventAtOrVec3OrXZ, INoiseAt
    {
        public SimEventAt() { }
        public SimEventAt(SimEventAt o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
            r = o.r;
        }
        public object Copy() => new SimEventAt(this);
        double ISimEventAtOrVec3OrXZ.x { get => x; set => x = value; }
        double ISimEventAtOrVec3OrXZ.z { get => z; set => z = value; }
        double INoiseAt.x { get => x; set => x = value; }
        double? INoiseAt.y { get => default; set => Js.NoField("SimEventAt", "y"); }
        double INoiseAt.z { get => z; set => z = value; }
    }
}
