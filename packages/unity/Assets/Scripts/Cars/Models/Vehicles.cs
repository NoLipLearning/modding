using System;
using System.Collections.Generic;
using PaidLeave.Shapes;
using static PaidLeave.Shapes.Kit;

namespace PaidLeave.Models
{
    /// Every vehicle there is, by name. A car with ` police` behind it is the patrol's. What has a hinge is made about that hinge.
    public static class Vehicles
    {
        static readonly string[] Cars = { "sedan", "hatch", "pickup", "workTruck", "patrolSuv" };
        public static List<string> Names()
        {
            var all = new List<string>();
            foreach (var c in Cars)
                foreach (var p in new[] { "", " police" }) { all.Add($"car {c}{p}"); all.Add($"door {c}{p}"); }
            all.AddRange(new[]
            {
                "rear door patrolSuv", "ambulance", "ambulance back 1", "ambulance back -1", "ambulance cab 1", "ambulance cab -1",
                "fire engine", "gurney base", "gurney bed", "gurney drip", "gurney belts", "gurney leg",
            });
            return all;
        }

        /// The shapes of `name`, one a material, and its wheels; null if there is no such thing.
        public static Built Make(string name, out List<Axle> axles)
        {
            axles = null;
            var word = name.Split(' ');
            var police = word[word.Length - 1] == "police";
            if (word[0] == "car") return Traffic.Whole(word[1], police, out axles);
            if (word[0] == "door") return Traffic.Door(word[1], police, 1, V(0, 0, 0));
            var k = new Kit();
            switch (name)
            {
                case "rear door patrolSuv": Suv.SuvRearDoor(k, -1, V(0, 0, 0)); break;
                case "ambulance": Ambulance.AmbulanceParts(k); break;
                case "ambulance back 1": Ambulance.BackDoor(k, 1); break;
                case "ambulance back -1": Ambulance.BackDoor(k, -1); break;
                case "ambulance cab 1": Ambulance.CabDoor(k, 1); break;
                case "ambulance cab -1": Ambulance.CabDoor(k, -1); break;
                case "fire engine": Engine.EngineParts(k); break;
                case "gurney base": Gurney.Base(k); break;
                case "gurney bed": Gurney.Bed(k); break;
                case "gurney drip": Gurney.Drip(k); break;
                case "gurney belts": Gurney.Belts(k); break;
                case "gurney leg": Gurney.Leg(k); break;
                default: return null;
            }
            axles = k.Axles;
            return k.Build();
        }
    }
}
