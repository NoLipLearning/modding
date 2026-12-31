// From packages/sim/src/driver/mood.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class DriverMood
    {
        /// <summary>Starting mood for each intent: a fighter is angry, a runner is scared.</summary>
        public static readonly Table<Mood> MOOD_START = new Table<Mood> {
            ["comply"] = new Mood { fear = 40, anger = 15, panic = 12, deception = 10 },
            ["fight"] = new Mood { fear = 20, anger = 45, panic = 20, deception = 70 },
            ["flee"] = new Mood { fear = 55, anger = 20, panic = 35, deception = 60 },
        };

        /// <summary>States where he is already doing what he's told, so a gun in his face is over the top.</summary>
        public static readonly List<string> SUBMITTING = new List<string> { "hands_up", "kneeling", "prone", "cuffed" };

        public static void Bump(World world, string k, double by)
        {
            var m = world.driver.mood;
            m[k] = SharedMath.Clamp(m[k].Value + by, 0, 100);
        }

        /// <summary>Multiplier on how much an order moves compliance: calm suspects listen, angry or panicked ones don't.</summary>
        public static double MoodFactor(World world)
        {
            var m = world.driver.mood;
            return SharedMath.Clamp(1.15 - (m.anger + m.panic) / 220, 0.55, 1.2) * DriverTemper.TemperListen(
                world.driver
            );
        }

        /// <summary>Over-aggression: penalised in the review, and it winds the suspect up.</summary>
        public static void Aggression(World world, string reason)
        {
            var p = world.proc;
            Bump(world, "anger", 9);
            Bump(world, "panic", 7);
            if (world.t - p.lastAggroAt < 3) return;
            p.lastAggroAt = world.t;
            p.aggression += 1;
            world.events.Add(new SimEvent { t = world.t, type = "aggression", reason = reason });
        }

        /// <summary>Mood drifts every tick: guns pointed at a submitting suspect, crowding, and time all count.</summary>
        public static void UpdateMood(World world)
        {
            var d = world.driver;
            var o = world.officer;
            var p = world.proc;
            if (!o.alive || d.state == "down" || d.ragdolled || SwarmRules.SwarmUp(world)) return;
            if (DriverActions.AimedAtDriver(world) && SUBMITTING.Contains(d.state))
            {
                p.aimAggroT += Types.DT;
                Bump(world, "panic", 3 * Types.DT);
                Bump(world, "anger", 2 * Types.DT);
                if (p.aimAggroT > 4)
                {
                    p.aimAggroT = 0;
                    Aggression(world, "kept a gun pointed at a suspect who was complying");
                }
            }
            else
            {
                p.aimAggroT = Math.Max(0, p.aimAggroT - Types.DT);
                if (DriverActions.AimedAtDriver(world)) DriverTemper.GunInTheFace(world);
            }
            if (d.state != "in_car" && SharedMath.Dist2d(o.pos, d.pos) < 0.9 && !SUBMITTING.Contains(d.state))
            {
                Bump(world, "anger", 6 * Types.DT);
            }
            // Left alone, people settle a little.
            if (world.t - d.lastCmd > 6)
            {
                Bump(world, "panic", -0.8 * Types.DT);
                Bump(world, "anger", -0.5 * Types.DT);
            }
            var flip = DriverTemper.UpdateTemper(world, DriverActions.AimedAtDriver(world));
            if (flip != null)
            {
                world.events.Add(
                    new SimEvent {
                        t = world.t,
                        type = "mood",
                        from = flip.from,
                        to = flip.flip.to,
                        why = flip.flip.why,
                        text = flip.text,
                    }
                );
            }
            CheckFlip(world);
        }

        /// <summary>High panic or anger can change what he does (the "going sideways" rule).</summary>
        internal static void CheckFlip(World world)
        {
            var d = world.driver;
            var m = d.mood;
            if (d.state == "cuffed" || d.state == "tased" || d.state == "struggling" || d.state == "flee") return;
            if (d.intent == "comply" && m.panic > 85)
            {
                d.intent = "flee";
                d.fledOnce = false;
                world.events.Add(
                    new SimEvent { t = world.t, type = "twist", id = "panic", text = "The driver panics." }
                );
                DriverActions.DriverSay(world, "I can't do this, man! I can't!", true);
            }
            else if (d.intent == "flee" && m.anger > 88 && d.waistGun)
            {
                d.intent = "fight";
                world.events.Add(
                    new SimEvent { t = world.t, type = "twist", id = "anger", text = "The driver becomes combative." }
                );
                if (!Js.Truthy(d.drawAt) || d.drawAt > world.t + 1.5) d.drawAt = world.t + 1.5;
            }
        }
    }
}
