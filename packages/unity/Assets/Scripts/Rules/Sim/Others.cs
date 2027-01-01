// From packages/sim/src/others.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>
    /// Everybody who is not a suspect or a bystander: the ambulance crew, the fire department, the dog's
    /// handler, people walking by, and the officers themselves as anybody else sees them. Each has its own state (`Medic`, `FireMan`, ...), so their faces and
    /// gestures are kept here, by name, in the same `StageBody` a suspect has. Everything that pulls a face
    /// or does a beat (`stage.ts`) finds them through this file. A new kind of person needs a line in
    /// `othersIn` and what they feel in `othersActing.ts`, and has the lot.
    /// </summary>
    public sealed partial class OtherBody
    {
        public string body;
        public string arms;
        /// <summary>Still at it. Cleared when something stronger ends it (what they wear stays on).</summary>
        public bool busy;
        /// <summary>What their body did until when, while it is on its way to what it does now.</summary>
        public StageBodyWas was;
        /// <summary>Seat height (m).</summary>
        public double? h;
        /// <summary>Who or what they are turned to.</summary>
        public string to;
        public StageBodyOnce once;
        public StageBodyWalk walk;
        public StageBodyLook look;
        /// <summary>A whole-body move (acting.ts), since when, and the heading they had then.</summary>
        public StageBodyMove move;
        /// <summary>The face the script asked for.</summary>
        public IExpressionCue face;
        /// <summary>That face came with a line and fades after it; `base` is the one the script had set before it.</summary>
        public StageBodyPassing passing;
        /// <summary>Watching whoever is talking (dialogue/attention.ts), not something the stage has them look at.</summary>
        public bool? attends;
        /// <summary>And it is a noise they look for (`jolts.ts`).</summary>
        public bool? bang;
        /// <summary>Where that is, for the shoulders (`turnToTalk`); `says`: they are the one talking, and to whom.</summary>
        public StageBodyHears hears;
        /// <summary>Small gestures on the words being said, and since when (beats.ts).</summary>
        public List<Doing> beats;
        /// <summary>The gesture each hand is making right now (left, right), for the fingers.</summary>
        public List<string> fingers;
        public bool? shy;
        public bool? hidesBack;
        /// <summary>How much they twitch (unsteady.ts), until told otherwise.</summary>
        public double? twitch;
        public string hold;
        public List<string> wear;
        /// <summary>Where the eyes go this tick instead of the officer (null: straight ahead).</summary>
        public XZ gaze;
        /// <summary>What they are in the middle of, since when, and how many faces into it they are.</summary>
        public string key;
        public double? since;
        public double? turn;
        /// <summary>The hands that are free to talk with just now.</summary>
        public string hands;
        /// <summary>An officer's health when last looked at: less now, and it hurts.</summary>
        public double? hp;
        /// <summary>A face waiting for the one before it to be seen.</summary>
        public OtherBodyNext next;
    }

    public sealed partial class OtherBodyNext
    {
        public string name;
        public double until;
    }

    public sealed partial class Other
    {
        public string who;
        public Vec3 pos;
        public bool up;
    }

    public static class Others
    {
        public static string MedicWho(double i) => $"medic:{Js.Str(i)}";

        public static string FireWho(double i) => $"fire:{Js.Str(i)}";

        public static string WalkerWho(double i) => $"walker:{Js.Str(i)}";

        public static string OfficerWho(double i) => $"officer:{Js.Str(i)}";

        /// <summary>The dog's handler: one name for hits, falls, faces and gestures alike.</summary>
        public const string HANDLER = "k9:handler";

        /// <summary>All of them who are out where they can be seen.</summary>
        public static List<Other> OthersIn(World world)
        {
            var k = world.k9;
            var crew = world.fireCrew;
            return new List<Other>((world.ems?.medics ?? new List<Medic>()).FlatMap(
                (m, i) => m.gone
                    ? new List<Other>()
                    : new List<Other> { new Other { who = MedicWho(i), pos = m.pos, up = m.down != true } }
            )) {
                Js.Spread((crew != null
                && crew.phase != "gone"
                    ? crew.men
                    : new List<FireMan>()).FlatMap(
                    (m, i) => m.gone
                        ? new List<Other>()
                        : new List<Other> {
                            new Other { who = FireWho(i), pos = m.pos, up = m.act != "down" && m.act != "tased" },
                        }
                )),
                Js.Spread(k != null
                && k.phase != "waiting"
                && k.phase != "gone"
                    ? new List<Other> { new Other { who = HANDLER, pos = k.handler.pos, up = k.handler.down != true } }
                    : new List<Other>()),
                Js.Spread(world.walkers.Map(
                    (w, i) => new Other {
                        who = WalkerWho(i),
                        pos = w.pos,
                        up = w.down != true
                        && !StreetStop.OffStreet(w),
                    }
                )),
                Js.Spread(world.officers.Map(
                    (o, i) => new Other { who = OfficerWho(i), pos = o.pos, up = o.alive && o.down == null }
                )),
            };
        }

        internal static readonly Regex KNOWN = Js.Re(@"^(medic:|fire:|walker:|officer:|k9:handler$)", "");

        public static Other OtherOf(World world, string who) =>
            KNOWN.IsMatch(who) ? OthersIn(world).Find(o => o.who == who) : null;

        /// <summary>Their face and gestures, or undefined for somebody who is not here, is down, or is in a Real Call (the video acts there).</summary>
        public static OtherBody OtherBody(World world, string who)
        {
            if (world.incident.real != null || OtherOf(world, who)?.up != true) return null;
            var all = world.acting ??= new Table<OtherBody>();
            return all[who] ??= new OtherBody { body = "stand", arms = "free", busy = false };
        }

        /// <summary>The medic who does the talking: the first one still up.</summary>
        public static string TalkingMedic(World world) =>
            MedicWho(Math.Max(0, world.ems?.medics.FindIndex(m => !m.gone && m.down != true) ?? 0));
    }
}
