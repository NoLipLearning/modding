// From packages/sim/src/grab.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Grab2
    {
        public double near;
        /// <summary>Seconds that close before he may try, and the chance he does when it is allowed.</summary>
        public double dwell;
        public double chance;
        public double tell;
        /// <summary>The tug: where the bar starts, how fast he wins it back between yanks, what a tap gives you.</summary>
        public double start;
        public double drain;
        public double tap;
        /// <summary>His yanks: seconds between them (a random pick in this range) and how much each takes.</summary>
        public List<double> yankEvery;
        public double yank;
        /// <summary>A tap this soon after a yank braces against it: it counts `counter` instead of `tap`.</summary>
        public double counterWindow;
        public double counter;
        /// <summary>A shove (U) mid-tug: how much it wins back, and how long before another one helps.</summary>
        public double shove;
        public double shoveCooldown;
        /// <summary>The pistol may go off on a yank (into the ground between you): the chance, and at most how often.</summary>
        public double bangChance;
        public double bangsMax;
    }

    public sealed partial class GrabState
    {
        public string phase;
        public double at;
        /// <summary>How long the tell lasts (from his temper; plan 16 N3). Missing in older snapshots: `GRAB.tell`.</summary>
        public double? len;
        public double bar;
        public double tool;
        public double oi;
        /// <summary>The use key was held last tick (taps count on the press).</summary>
        public bool held;
        /// <summary>When his next yank lands and when the last one did (absent in older snapshots).</summary>
        public double? nextYank;
        public double? lastYank;
        /// <summary>The shove key was held last tick, and when a shove last counted.</summary>
        public bool? shoveHeld;
        public double? shoveAt;
        /// <summary>How many times the pistol has gone off in this tug.</summary>
        public double? bangs;
    }

    public static class Grab
    {
        /// <summary>
        /// Plan 13 step 9: the gun grab. Stand too close to a fighty, unrestrained suspect with a pistol or
        /// taser out and he may lunge for it. The lunge is the tell (both hands up, a step in, 0.6 s): a shove
        /// cancels it. Then a tug of war: tap the use key to win it. Rare: at most once a call.
        ///
        /// Eric (Dec 18): "the fight for the gun needs to be better". The tug used to be a steady drain you
        /// out-tapped in about a second. Now he yanks in surges you can feel (and answer: a tap right after a
        /// yank counts double), a shove buys a big chunk once in a while, the pistol can go off into the
        /// pavement between you, and if anyone knocks him down mid-tug you keep it.
        /// </summary>
        public static readonly Grab2 GRAB = new Grab2 {
            near = 1.1,
            dwell = 0.7,
            chance = 0.6,
            tell = 0.6,
            start = 0.5,
            drain = 0.04,
            tap = 0.045,
            yankEvery = new List<double> { 0.6, 1.1 },
            yank = 0.12,
            counterWindow = 0.25,
            counter = 0.1,
            shove = 0.2,
            shoveCooldown = 1.2,
            bangChance = 0.3,
            bangsMax = 2,
        };

        /// <summary>Seconds into the tug before his first yank.</summary>
        internal const double FIRST_YANK = 0.35;

        internal static readonly List<string> YANK_LINES = new List<string> {
            "Let GO!",
            "It's MINE!",
            "Gimme gimme gimme!",
            "I pay your salary!",
            "Leggo my Glock!",
        };

        internal static readonly List<string> BANG_LINES = new List<string> {
            "WHO SHOT?!",
            "My EARS!",
            "That one's on you!",
            "Did I just shoot the road?!",
        };

        internal static readonly List<string> FIGHTY = new List<string> { "standing", "holding" };

        /// <summary>
        /// Before the officer acts: may start a grab, runs the tell and the tug. Returns the input the
        /// officer still gets (during a tug: no moving, no shooting, no use key for anything else).
        /// </summary>
        public static PlayerInput UpdateGrab(World world, double oi, PlayerInput input)
        {
            var o = world.officer;
            var d = world.driver;
            var g = world.grab;
            if (g != null && g.oi == oi) return Tick(world, g, input);
            if (g != null
                || world.grabDone == true
                || world.horde != null
                || !o.alive
                || o.away == true
                || o.down != null)
                return input;
            var tool = o.weapon == 1 || o.weapon == 2 ? o.weapon : 0;
            var fighty = FIGHTY.Contains(d.state) && !d.gunOut && !d.knifeOut && d.ragdoll == null && (d.intent == "fight" || d.mood.anger >= 60) && d.flinch <= 0 && (d.fist?.stagger ?? 0) <= 0;
            var close = world.grabClose ??= new List<double>();
            close.Put(
                oi,
                Js.Truthy(tool)
                && fighty
                && SharedMath.Dist2d(o.pos, d.pos) <= GRAB.near
                    ? (close.At(oi) ?? 0) + Types.DT
                    : 0
            );
            if (close[(int)oi] < GRAB.dwell) return input;
            close.Put(oi, 0);
            if (world.rng.Next() >= GRAB.chance)
            {
                // Not this time; he won't keep trying every tick.
                close.Put(oi, -2);
                return input;
            }
            world.grab = new GrabState {
                phase = "tell",
                at = world.t,
                bar = GRAB.start,
                tool = tool,
                oi = oi,
                held = input.interact,
                len = Tells.WindupSeconds(d),
            };
            world.events.Add(
                new SimEvent { t = world.t, type = "grab", phase = "tell", oi = Js.Truthy(oi) ? oi : (double?)null }
            );
            Tells.TellNow(world, "grab", world.grab.len.Value);
            DriverActions.DriverSay(
                world,
                world.rng.Pick(new List<string> { "Gimme that!", "That's mine now!", "Give it here!" }),
                true
            );
            return input;
        }

        internal static PlayerInput Tick(World world, GrabState g, PlayerInput input)
        {
            var o = world.officer;
            var d = world.driver;
            var tag = Js.Truthy(g.oi) ? new Tag { oi = g.oi } : new Tag();
            if (g.phase == "tell")
            {
                // A shove in the tell (or him going down) stops it.
                if (input.shove == true
                    || d.state != "standing"
                    && d.state != "holding"
                    || d.ragdoll != null
                    || !o.alive)
                {
                    End(world, "cancel");
                    return input;
                }
                if (world.t - g.at >= (g.len ?? GRAB.tell) - 1e-6)
                {
                    g.phase = "struggle";
                    g.at = world.t;
                    world.events.Add(
                        Js.Make(new SimEvent { t = world.t, type = "grab", phase = "struggle" }, o1 =>
                        {
                            o1.Assign(tag);
                        })
                    );
                }
                g.held = input.interact;
                g.shoveHeld = input.shove == true;
                return new PlayerInput(input) { interact = false };
            }
            if (!o.alive)
            {
                End(world, "cancel");
                return input;
            }
            // He went down mid-tug (a partner's taser, a dog, a punch from behind): the gun stays yours.
            if (d.state != "standing" && d.state != "holding" || d.ragdoll != null)
            {
                End(world, "freed");
                return input;
            }
            // The tug of war.
            var press = input.interact && !g.held;
            g.held = input.interact;
            var shovePress = input.shove == true && g.shoveHeld != true;
            g.shoveHeld = input.shove == true;
            // The first yank comes quickly, so the rhythm is felt at once.
            g.nextYank ??= g.at + FIRST_YANK;
            if (world.t >= g.nextYank.Value - 1e-6) Yank(world, g);
            var braced = g.lastYank != null && world.t - g.lastYank.Value <= GRAB.counterWindow;
            g.bar += (press ? (braced ? GRAB.counter : GRAB.tap) : 0) - GRAB.drain * Types.DT;
            if (shovePress && world.t - (g.shoveAt ?? -1000000000) >= GRAB.shoveCooldown)
            {
                g.shoveAt = world.t;
                g.bar += GRAB.shove;
                DriverActions.DriverSay(
                    world,
                    world.rng.Pick(new List<string> { "Oof!", "Hey! No shoving!", "Rude!" }),
                    true
                );
            }
            if (g.bar >= 1)
            {
                End(world, "win");
                var f = Fists.DriverFists(d);
                f.stagger = 0.9;
                d.flinch = Math.Max(d.flinch, 0.9);
                Fists.PushBack(world, d.pos, o, 1);
                DriverMood.Bump(world, "anger", 10);
                DriverActions.DriverSay(
                    world,
                    world.rng.Pick(new List<string> { "Argh!", "Fine! Keep it!", "I had it! I HAD it!" }),
                    true
                );
            }
            else if (g.bar <= 0)
            {
                End(world, "lose");
                if (g.tool == 1)
                {
                    // He has the pistol: armed, and the normal tell runs before he can fire it.
                    o.weapon = 0;
                    o.disarmed = true;
                    d.gunOut = true;
                    d.intent = "fight";
                    DriverActions.SetState(world, "armed");
                    d.fireCd = d.firstShot + 0.6;
                    world.events.Add(new SimEvent { t = world.t, type = "reveal", item = "gun" });
                    DriverActions.DriverSay(world, "Who's got the gun now?!", true);
                }
                else
                {
                    // The taser: he flings it away.
                    o.weapon = 0;
                    o.taser = 0;
                    o.taserSpares = 0;
                    DriverActions.DriverSay(world, "Not today, pal!", true);
                }
            }
            return new PlayerInput(input) {
                move = new XZ { x = 0, z = 0 },
                fire = false,
                aim = false,
                interact = false,
                sprint = false,
                shove = false,
            };
        }

        /// <summary>One of his yanks: the bar drops, the view jerks, and the pistol may go off into the ground.</summary>
        internal static void Yank(World world, GrabState g)
        {
            var o = world.officer;
            var d = world.driver;
            var tag = Js.Truthy(g.oi) ? new Tag { oi = g.oi } : new Tag();
            g.lastYank = world.t;
            g.nextYank = world.t + world.rng.Range(GRAB.yankEvery[0], GRAB.yankEvery[1]);
            g.bar -= GRAB.yank;
            world.events.Add(
                Js.Make(new SimEvent { t = world.t, type = "grab", phase = "yank" }, o1 =>
                {
                    o1.Assign(tag);
                })
            );
            if (g.tool == 1 && o.ammo > 0 && (g.bangs ?? 0) < GRAB.bangsMax && world.rng.Next() < GRAB.bangChance)
            {
                // Down and to one side, into the pavement between your feet and his: loud, harmless, a round gone.
                g.bangs = (g.bangs ?? 0) + 1;
                o.ammo -= 1;
                var a = V8.Atan2(d.pos.x - o.pos.x, d.pos.z - o.pos.z) + world.rng.Range(-0.9, 0.9);
                var dir = new Vec3 { x = V8.Sin(a) * 0.45, y = -0.89, z = V8.Cos(a) * 0.45 };
                world.events.Add(
                    Js.Make(new SimEvent { t = world.t, type = "grab", phase = "bang", dir = dir }, o2 =>
                    {
                        o2.Assign(tag);
                    })
                );
                DriverActions.DriverSay(world, world.rng.Pick(BANG_LINES), true);
            }
            else if (world.rng.Next() < 0.4) DriverActions.DriverSay(world, world.rng.Pick(YANK_LINES), true);
        }

        internal static void End(World world, string phase)
        {
            var g = world.grab;
            world.events.Add(
                new SimEvent { t = world.t, type = "grab", phase = phase, oi = Js.Truthy(g.oi) ? g.oi : (double?)null }
            );
            world.grab = null;
            world.grabDone = true;
        }
    }
}
