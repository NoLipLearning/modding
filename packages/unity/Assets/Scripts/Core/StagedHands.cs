using System;
using PaidLeave.Sim;

namespace PaidLeave.Core
{
    /// Hands-on moments put in place for a short film, seen through the officer's own camera: `--csharp --film=<folder>
    /// --call=chaos:hands:tackle` and the others, with and without `--old-cuffs`. Two seconds in it starts, and it is over by the ninth.
    public static class StagedHands
    {
        /// tackle: he grabs him, hangs on and throws him. slip: he hangs on too slowly and is left holding air, and off he runs. punches: a jab, a straight
        /// right, a haymaker. off: the cuffs come off somebody in the street. kneel: the cuffs go on a man on his knees. up: told to put his hands up.
        public static readonly string[] Names = { "tackle", "slip", "punches", "off", "kneel", "up" };

        public static void Begin(Play play, string name)
        {
            if (Array.IndexOf(Names, name) < 0) throw new ArgumentException($"No such scene: hands:{name}. There is {string.Join(", ", Names)}.");
            var w = play.World;
            var (o, d) = (w.officer, w.driver);
            play.NoLines = play.NoRadio = true;
            Walker him = null;
            if (name == "off")
            {
                him = new Walker { pos = new Vec3 { x = 0, y = 0, z = 21 }, yaw = 0, walk = "", next = 0, speed = 1.2 };
                w.walkers.Add(him);
                // As on patrol: people in the street can be stopped.
                w.opts.freeRoam = true;
            }
            var told = 0;

            play.TestInput = i =>
            {
                play.Input.ShowHelp = false;
                if (w.t < 1.5)
                {
                    o.pos = new Vec3 { x = 0, y = SharedTerrain.HeightAt(w.level, 0, 20), z = 20 };
                    // For the cuffs in the street the suspect of the call is out of the way.
                    d.pos = him != null ? new Vec3 { x = 0, y = o.pos.y, z = 45 } : new Vec3 { x = 0, y = o.pos.y, z = name == "up" ? 22 : 20.95 };
                    (d.yaw, d.intent, d.compliance, d.state, d.t) = (Math.PI, name switch { "up" or "kneel" => "comply", "slip" => "flee", _ => "fight" }, name == "kneel" ? 95 : 20, name == "kneel" ? "kneeling" : "standing", 0);
                    d.stayKneel = name == "kneel";
                    if (name == "kneel") w.scuffled = null;
                }
                if (him != null && o.cuffProg == 0 && w.t < 2)
                {
                    (him.pos.x, him.pos.z, him.yaw) = (0, 21, Math.PI);
                    him.stop = new Stop { phase = "cuffed", by = 0, since = w.t, mood = "hands", from = new XZ { x = 0, z = 21 } };
                }
                var at = him?.pos ?? d.pos;
                double dx = at.x - o.pos.x, dz = at.z - o.pos.z;
                // The view goes along by itself while he has hold of him (ScuffleLook).
                if (w.scuffle == null) (i.yaw, i.pitch) = (V8.Hypot(dx, dz) < 0.2 ? Math.PI : V8.Atan2(-dx, -dz), d.ragdoll != null ? -V8.Atan2(1.1, Math.Max(0.9, V8.Hypot(dx, dz))) : name == "kneel" && d.state == "cuffed" ? -0.75 : name is "punches" or "up" ? -0.1 : -0.35);
                if (w.t < 2) return;
                switch (name)
                {
                    case "tackle":
                    case "slip":
                        var fast = name == "tackle" ? 4 : 1;
                        var over = w.events.Exists(e => e.type == "takedown");
                        i.interact = w.scuffle == null ? !over && w.t < 2.1 : (int)(w.t * fast * 2) % 2 == 0;
                        i.shove = name == "tackle" && w.scuffle != null && w.t > 3.4 && w.scuffle.bar >= Scuffle.THROW;
                        break;
                    case "punches":
                        // He stays up for the first two, so that there is a third.
                        if (o.fist?.blow != "haymaker") Fists.DriverFists(d).stagger = 0;
                        if (w.t > 7 || w.events.Exists(e => e.type == "punch" && e.hit is true && e.kind as string == "haymaker")) break;
                        // He backs off; the officer goes after him.
                        if (V8.Hypot(dx, dz) > 1.05) i.move = new XZ { x = 0, z = 1 };
                        i.fire = (int)(w.t * 10) % 2 == 0 && V8.Hypot(dx, dz) < 1.5;
                        break;
                    case "up":
                        if (told < 3 && w.t > 2 + told * 2.2)
                        {
                            told++;
                            Commands.IssueCommand(w, "hands");
                        }
                        break;
                    default:
                        i.interact = him != null ? him.stop != null : d.state != "cuffed";
                        break;
                }
            };
        }
    }
}
