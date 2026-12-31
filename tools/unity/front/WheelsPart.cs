using System;
using System.Linq;
using PaidLeave.Front;

/// What the wheels and the lines under the crosshair look like (parts/wheels.mjs).
static class WheelsPart
{
    public static string Run(string text)
    {
        var q = Json.Parse(text);
        T[] Facts<T>(string name, Func<Json, T> read) => q["facts"][name].Items.Select(read).ToArray();
        var (wheels, quicks, gears) = (Facts("wheel", WheelFacts.Read), Facts("quick", QuickFacts.Read), Facts("gear", GearFacts.Read));
        return Json.List(q["series"].Items.Select(steps =>
        {
            var wheel = new Wheel();
            return Json.List(steps.Items.Select(s =>
            {
                int At(string when, int i) => (int)s[when].Items[i].Number;
                var (w, quick) = (wheels[At("now", 0)], quicks[At("now", 1)]);
                Scale.SetTextScale(s["size"].Number);
                foreach (var a in s["does"].Items.Select(x => x.Items))
                {
                    double N(int i) => a[i].Number;
                    switch (a[0].Text)
                    {
                        case "update": wheel.Update(w, quick, N(1)); break;
                        case "show": wheel.Show(); break;
                        case "select": wheel.Select(w, (int)N(1)); break;
                        case "move": wheel.Move(N(1), N(2)); break;
                        case "scroll": wheel.Quick.Scroll((int)N(1)); break;
                        case "gear": wheel.Gear.Show(); wheel.Gear.Move(N(1), N(2)); break;
                        default: throw new ArgumentException(a[0].Text);
                    }
                }
                (w, quick) = (wheels[At("late", 0)], quicks[At("late", 1)]);
                var (gear, key, bottom) = (gears[At("late", 2)], s["key"].Text, s["bottom"].Number);
                var faces = s["faces"].Items.Select(HudTold.Box).ToList();
                return Json.Object(("page", wheel.Page), ("sel", wheel.Quick.Sel),
                    ("wheel", HudTold.Draw(p => Wheel.DrawWheel(p, w, wheel))), ("tip", HudTold.Draw(p => Wheel.DrawWheelTip(p, w, wheel, key, bottom))),
                    ("gear", HudTold.Draw(p => GearWheel.DrawGear(p, gear, wheel.Gear, key))), ("gearTip", HudTold.Draw(p => GearWheel.DrawGearTip(p, key, bottom))),
                    ("quick", HudTold.Draw(p => Quick.DrawQuick(p, quick, wheel.Quick, bottom, key, s["up"].IsTrue, faces, s["leftTaken"].IsTrue))), ("spot", wheel.Quick.Spot));
            }));
        })).ToString();
    }
}
