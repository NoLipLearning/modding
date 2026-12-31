// From packages/shared/src/community.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class CommunityCall : ICopy
    {
        public CommunityCall() { }
        public CommunityCall(CommunityCall o)
        {
            if (o == null) return;
            file = o.file;
            ok = o.ok;
            incident = o.incident;
            reason = o.reason;
        }
        public object Copy() => new CommunityCall(this);
    }

    public sealed partial class Shape6 : ICopy
    {
        public Shape6() { }
        public Shape6(Shape6 o)
        {
            if (o == null) return;
            id = o.id;
            title = o.title;
            mission = o.mission;
            site = o.site;
            level = o.level;
            briefing = o.briefing;
            roles = o.roles;
            intents = o.intents;
            asHappened = o.asHappened;
            beats = o.beats;
            reachItem = o.reachItem;
            dispatch = o.dispatch;
            intro = o.intro;
            from = o.from;
            walkOns = o.walkOns;
            tutorial = o.tutorial;
            endings = o.endings;
            when = o.when;
            longGun = o.longGun;
            shootout = o.shootout;
            stage = o.stage;
            crew = o.crew;
            stopCar = o.stopCar;
            passing = o.passing;
            unitCar = o.unitCar;
            critters = o.critters;
            swarm = o.swarm;
            fpv = o.fpv;
            place = o.place;
            clock = o.clock;
            env = o.env;
            twists = o.twists;
            maxTwists = o.maxTwists;
            lockedDoors = o.lockedDoors;
            stickyDoors = o.stickyDoors;
            waysOut = o.waysOut;
            commandText = o.commandText;
            radioText = o.radioText;
            lines = o.lines;
            pain = o.pain;
            talk = o.talk;
            radio = o.radio;
            civilians = o.civilians;
            objectives = o.objectives;
            triggers = o.triggers;
            grading = o.grading;
            story = o.story;
            personalities = o.personalities;
            scenes = o.scenes;
            trip = o.trip;
            real = o.real;
            serious = o.serious;
        }
        public Shape6(IIncident o)
        {
            if (o == null) return;
            id = o.id;
            title = o.title;
            mission = o.mission;
            site = o.site;
            level = o.level;
            briefing = o.briefing;
            roles = o.roles;
            intents = o.intents;
            asHappened = o.asHappened;
            beats = o.beats;
            reachItem = o.reachItem;
            dispatch = o.dispatch;
            intro = o.intro;
            from = o.from;
            walkOns = o.walkOns;
            tutorial = o.tutorial;
            endings = o.endings;
            when = o.when;
            longGun = o.longGun;
            shootout = o.shootout;
            stage = o.stage;
            crew = o.crew;
            stopCar = o.stopCar;
            passing = o.passing;
            unitCar = o.unitCar;
            critters = o.critters;
            swarm = o.swarm;
            fpv = o.fpv;
            place = o.place;
            clock = o.clock;
            env = o.env;
            twists = o.twists;
            maxTwists = o.maxTwists;
            lockedDoors = o.lockedDoors;
            stickyDoors = o.stickyDoors;
            waysOut = o.waysOut;
            commandText = o.commandText;
            radioText = o.radioText;
            lines = o.lines;
            pain = o.pain;
            talk = o.talk;
            radio = o.radio;
            civilians = o.civilians;
            objectives = o.objectives;
            triggers = o.triggers;
            grading = o.grading;
            story = o.story;
            personalities = o.personalities;
            scenes = o.scenes;
            trip = o.trip;
            real = o.real;
            serious = o.serious;
        }
        public object Copy() => new Shape6(this);
    }

    public sealed partial class CheckCallFilesFiles : ICopy
    {
        public CheckCallFilesFiles() { }
        public CheckCallFilesFiles(CheckCallFilesFiles o)
        {
            if (o == null) return;
            file = o.file;
            text = o.text;
        }
        public object Copy() => new CheckCallFilesFiles(this);
    }
}
