// From packages/sim/src/dialogue/reactions.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Person : ICopy, ICivilianOrDriver, IPerson
    {
        public Person() { }
        public Person(Person o)
        {
            if (o == null) return;
            mood = o.mood;
            reaction = o.reaction;
            brain = o.brain;
        }
        public Person(IPerson o)
        {
            if (o == null) return;
            mood = o.mood;
            reaction = o.reaction;
            brain = o.brain;
        }
        public object Copy() => new Person(this);
        IStageBody ICivilianOrDriver.stage { get => default; set => Js.NoField("Person", "stage"); }
        string ICivilianOrDriver.state { get => default; set => Js.NoField("Person", "state"); }
        double ICivilianOrDriver.t { get => default; set => Js.NoField("Person", "t"); }
        Vec3 ICivilianOrDriver.pos { get => default; set => Js.NoField("Person", "pos"); }
        double ICivilianOrDriver.yaw { get => default; set => Js.NoField("Person", "yaw"); }
        double ICivilianOrDriver.hp { get => default; set => Js.NoField("Person", "hp"); }
        bool ICivilianOrDriver.phoneOut { get => default; set => Js.NoField("Person", "phoneOut"); }
        List<Vec3> ICivilianOrDriver.path { get => default; set => Js.NoField("Person", "path"); }
        double ICivilianOrDriver.speakAt { get => default; set => Js.NoField("Person", "speakAt"); }
        double ICivilianOrDriver.runPhase { get => default; set => Js.NoField("Person", "runPhase"); }
        Stride ICivilianOrDriver.stride { get => default; set => Js.NoField("Person", "stride"); }
        double? ICivilianOrDriver.sway { get => default; set => Js.NoField("Person", "sway"); }
        string ICivilianOrDriver.sore { get => default; set => Js.NoField("Person", "sore"); }
        List<double> ICivilianOrDriver.pose { get => default; set => Js.NoField("Person", "pose"); }
        List<double> ICivilianOrDriver.blend { get => default; set => Js.NoField("Person", "blend"); }
        Brain ICivilianOrDriver.brain { get => brain; set => brain = value; }
        Mood IPerson.mood { get => mood; set => mood = value; }
        IExpressionCue IPerson.reaction { get => reaction; set => reaction = value; }
        Brain IPerson.brain { get => brain; set => brain = value; }
    }
    [OneOf(typeof(Person))]
    public interface IPerson : ICopy
    {
        Mood mood { get; set; }
        IExpressionCue reaction { get; set; }
        Brain brain { get; set; }
    }
}
