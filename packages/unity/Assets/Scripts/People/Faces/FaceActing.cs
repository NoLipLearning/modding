using System;
using PaidLeave.Animals;
using static PaidLeave.Animals.Sums;
using static PaidLeave.People.FaceSums;

namespace PaidLeave.People
{
    /// A face that acts: every feature is its own control, so any expression can slide into any other at any moment. What a mood is, how it
    /// talks and what it does with itself while it is held (faceActing.ts). `FaceActor` puts them on springs.
    /// A mood is an expression (`ExpressionStyles`) or one of the six faces: calm, nervous, drunk, hostile, pain, out.
    public static class FaceActing
    {
        /// For previews and checks: settle what is otherwise left to chance.
        public static class Pin { public static bool? other; public static int? hurt, flinch; }
        static readonly FacePart nothing = new FacePart();

        /// One of eight dumb resting faces, a different one from person to person; older people have two of their own.
        public static FacePart Resting(int quirk, bool old) => old ? FaceLists.RestingOld[(quirk & 1) != 0 ? 0 : 1] : FaceLists.Resting[quirk & 7];

        /// Where the controls are heading in a mood. `other`: the mood's second way of being worn.
        public static FaceControls Aim(string name, FacePart rest = null, bool other = false) => AimInto(new FaceControls(), name, rest, other);
        public static FaceControls AimInto(FaceControls to, string name, FacePart rest = null, bool other = false)
        {
            to.ToRest();
            if (name == "calm")
            {
                to.Put(rest ?? nothing);
                return other ? to.Put(FaceLists.Others["calm"]) : to;
            }
            if (name == "pain")
            {
                AimInto(to, "hurt");
                return other ? to.Put(FaceLists.Others["pain"]) : to;
            }
            if (FaceLists.Moods.TryGetValue(name, out var mood)) return to.Put(other ? FaceLists.Others[name] : mood);
            var s = ExpressionStyles.Shape[name];
            var m = ExpressionStyles.Motion[name];
            to.er = Clamp(s[0], 0, 1.3);
            to.el = Clamp(s[1], 0, 1.3);
            to.br = s[2] / 22;
            to.bl = s[3] / 22;
            to.tr = s[4] / 21;
            to.tl = s[5] / 21;
            to.wide = 1 + (s[6] / 49 - 1) * 0.7;
            to.smile = s[7] / 32;
            to.slant = s[8] / 15;
            to.pitch = m[0];
            to.yaw = m[1];
            to.roll = m[2];
            return FaceLists.Extra.TryGetValue(name, out var extra) ? to.Put(extra) : to;
        }

        /// Blinks by mood: how often against the usual, and how slowly.
        public static (double often, double slow) Blinks(string mood) => FaceLists.Blinks.TryGetValue(mood, out var b) ? b : (1, 1);

        /// Ways of talking. The recording says which sounds; the mood says how they come out: through the teeth, round a grin, thick with drink,
        /// between sobs, out of one corner, at the top of the voice, into the chest.
        public static readonly string[] Manners = { "gritted", "grinning", "slurred", "sobbing", "sideways", "shouting", "mumbling" };
        /// Which of them a mood has, or -1.
        public static int MannerOf(string mood) => FaceLists.Talk.TryGetValue(mood, out var m) ? m : -1;

        /// The same sounds said in a mood. What makes a sound readable (lips shut on M, teeth on F) is left alone.
        public static void SayAs(MouthPose l, FaceControls o, int how, double k, double t)
        {
            var on = k * Min(1, 2.5 * l.jaw + 2 * l.open + 1.5 * l.loud);
            void To(int key, double v) => l.v[key] += (v - l.v[key]) * k;
            switch (how)
            {
                case 0: // gritted
                    To(MouthKey.teeth, Max(l.teeth, 0.85 * Min(1, 2 * l.open + 2 * l.jaw)));
                    To(MouthKey.jaw, l.jaw * 0.4);
                    To(MouthKey.open, l.open * 0.75);
                    To(MouthKey.wide, Min(1, l.wide + 0.35 * l.open));
                    To(MouthKey.round, l.round * 0.7);
                    break;
                case 1: // grinning
                    To(MouthKey.wide, Min(1.15, l.wide + 0.45 * (l.open + l.jaw)));
                    To(MouthKey.round, l.round * 0.55);
                    To(MouthKey.teeth, Min(1, l.teeth + 0.3 * l.open));
                    o.smile += on * 0.25;
                    o.sq += on * 0.2;
                    break;
                case 2: // slurred
                    To(MouthKey.jaw, Min(1.2, l.jaw * 1.15 + 0.12 * l.loud));
                    To(MouthKey.round, Min(1, l.round + 0.25 * l.open));
                    To(MouthKey.teeth, l.teeth * 0.4);
                    To(MouthKey.tongue, Max(l.tongue, 0.35 * l.open));
                    o.slant += on * 0.7 * Sin(t * 2.3);
                    o.side += on * 0.4 * Sin(t * 1.7 + 1);
                    break;
                case 3: // sobbing
                    To(MouthKey.wide, Min(1.1, l.wide + 0.3 * l.open));
                    To(MouthKey.open, Min(1.1, l.open * 1.1));
                    o.smile -= on * (0.3 + 0.12 * Sin(t * 33));
                    o.slant += on * 0.35 * Sin(t * 27);
                    break;
                case 4: // sideways
                {
                    double w = (o.slant != 0 ? o.slant : o.side) < 0 ? -1 : 1;
                    To(MouthKey.jaw, l.jaw * 0.75);
                    To(MouthKey.wide, l.wide * 0.8);
                    o.side += on * 0.75 * w;
                    o.slant += on * 0.6 * w;
                    break;
                }
                case 5: // shouting
                    To(MouthKey.jaw, Min(1.3, l.jaw * 1.35 + 0.1 * l.open));
                    To(MouthKey.open, Min(1.25, l.open * 1.25));
                    To(MouthKey.wide, Min(1.1, l.wide + 0.2 * l.open));
                    o.sq += on * 0.2;
                    o.pitch -= on * 0.05;
                    o.lean += on * 0.05;
                    break;
                case 6: // mumbling
                    To(MouthKey.jaw, l.jaw * 0.5);
                    To(MouthKey.open, l.open * 0.7);
                    To(MouthKey.wide, l.wide * 0.6);
                    To(MouthKey.teeth, l.teeth * 0.6);
                    o.pitch += on * 0.03;
                    break;
            }
        }

        /// What a held expression does with itself (`k`: how much of it is showing). A face that arrives and then stops is a mask: these breathe,
        /// shake, grind and heave, each in its own rhythm.
        internal static void Alive(FaceControls o, string mood, double k, double t, double s = 9, bool other = false)
        {
            if (k <= 0) return;
            double Wave(double hz, double at = 0) => Sin(t * hz * 6.2832 + at);
            void Shiver(double much)
            {
                var m = much * k * (0.65 + 0.35 * Wave(0.7));
                o.yaw += 0.02 * m * Wave(9.3);
                o.roll += 0.014 * m * Wave(8.1, 1);
                o.open += 0.05 * m * Wave(10.7);
                o.gx += 0.06 * m * Wave(7.3);
            }
            // Chest going: in through the mouth, the head riding on it.
            void Pant(double hz, double much)
            {
                var b = Wave(hz) * much * k;
                o.st += 0.014 * b;
                o.pitch -= 0.03 * b;
                o.open += 0.1 * Max(0, b);
            }
            // A short burst once every `every` seconds, first at `at`, `len` long: 0 to 1 and back.
            double Now(double every, double len, double at = 0)
            {
                var p = ((s - at) % every + every) % every;
                return s < at || p > len ? 0 : Square(Sin(p / len * Pi));
            }
            // Slowly to one side, wait, slowly to the other.
            double Scan(double hz, double at = 0) => Tanh(3 * Wave(hz, at));
            // A swallow: lips shut, chin tucked, back up.
            void Gulp(double g)
            {
                o.open -= k * 0.4 * g;
                o.pitch += k * 0.07 * g;
                o.st -= k * 0.03 * g;
                o.bl += k * 0.3 * g;
                o.br += k * 0.3 * g;
            }
            if (other)
            {
                if (mood == "hostile")
                {
                    // The stare does not breathe, blink or shake; the head tips, slowly.
                    o.roll += k * 0.06 * Wave(0.13);
                    o.slant += k * 0.4 * Now(3.4, 0.5, 1);
                    return;
                }
                if (mood == "calm")
                {
                    // Whistling a tune under the breath.
                    double w = Max(0, Wave(0.11));
                    o.pucker += k * 0.25 * w * Wave(2.1);
                    o.bl += k * 0.25 * w * Max(0, Wave(1.05));
                    return;
                }
                if (mood == "drunk")
                {
                    double h = Now(2.9, 0.22, 1.2);
                    o.st += k * 0.06 * h;
                    o.pitch -= k * 0.12 * h;
                    o.open += k * 0.25 * h;
                }
            }
            switch (mood)
            {
                case "listening":
                {
                    // Mm-hm. Mm-hm.
                    double n = Now(2.7, 0.42, 0.5) + 0.7 * Now(2.7, 0.42, 0.95);
                    o.pitch += k * 0.11 * n;
                    o.bl += k * 0.35 * n;
                    o.br += k * 0.35 * n;
                    o.roll += k * 0.04 * Scan(0.16);
                    break;
                }
                case "suspicious":
                {
                    double w = Scan(0.24);
                    o.gx += k * 0.6 * w;
                    o.yaw += k * 0.05 * w;
                    o.el -= k * 0.12 * Max(0, w);
                    o.er -= k * 0.12 * Max(0, -w);
                    o.side += k * 0.3 * w;
                    break;
                }
                case "skeptical":
                {
                    double w = Now(2.8, 1.1, 0.5);
                    o.br += k * 0.5 * w;
                    o.roll += k * 0.07 * w;
                    o.side += k * 0.35 * Wave(0.36);
                    o.pitch -= k * 0.04 * w;
                    break;
                }
                case "nervousLaugh":
                {
                    // Ha ha. Ha. ...Gulp.
                    double p = (s % 2.4) / 2.4;
                    double run = Clamp(p / 0.06) * Clamp(1 - p / 0.6);
                    double ha = Max(0, Wave(5)) * run;
                    o.open += k * (0.3 * ha - 0.18);
                    o.st += k * 0.03 * ha;
                    o.pitch -= k * 0.05 * ha;
                    o.smile -= k * 0.7 * (1 - run);
                    o.gx += k * 0.8 * (1 - run) * Scan(0.9);
                    Gulp(Now(2.4, 0.4, 1.7));
                    break;
                }
                case "caught":
                {
                    // Nothing moves but the eyes: left, right, for a way out.
                    o.gx += k * 0.95 * (s < 0.5 ? 0 : Tanh(5 * Sin((s - 0.5) * 4.4)));
                    Gulp(Now(2.6, 0.45, 1.5));
                    Shiver(0.25);
                    break;
                }
                case "scheming":
                {
                    double w = Max(0, Wave(2.4)) * Now(2.6, 1.2, 0.4);
                    o.bl += k * 0.9 * w;
                    o.br += k * 0.9 * w;
                    o.gx += k * 0.3 * Scan(0.3);
                    o.smile += k * 0.25 * (0.5 + 0.5 * Wave(0.4));
                    o.pitch += k * 0.03 * Wave(0.4);
                    break;
                }
                case "bragging":
                {
                    double w = Now(1.9, 0.6, 0.3);
                    o.pitch -= k * 0.07 * w;
                    o.bl += k * 0.6 * w;
                    o.br += k * 0.6 * w;
                    o.roll += k * 0.07 * Scan(0.27);
                    o.st += k * 0.02 * w;
                    break;
                }
                case "bored":
                {
                    // The lids go, the head goes after them, and a long breath out through loose lips.
                    double p = (s % 4) / 4;
                    double sink = p < 0.6 ? Square(p / 0.6) : 1 - Min(1, (p - 0.6) / 0.06);
                    double blow = Now(4, 0.9, 2.6);
                    o.el -= k * 0.25 * sink;
                    o.er -= k * 0.25 * sink;
                    o.roll += k * 0.08 * sink;
                    o.puffL += k * 0.7 * blow;
                    o.puffR += k * 0.7 * blow;
                    o.pucker += k * 0.7 * blow;
                    o.open += k * 0.1 * blow * (1 + Wave(13));
                    o.gx -= k * 1.1 * Now(4, 1.3, 1);
                    break;
                }
                case "spacedOut":
                    o.roll += k * 0.06 * Wave(0.14);
                    o.pitch += k * 0.05 * Wave(0.1, 1);
                    o.open += k * 0.1 * Wave(0.18);
                    o.cross += k * 0.3 * Wave(0.12);
                    break;
                case "proud":
                {
                    double w = 0.5 + 0.5 * Wave(0.3);
                    o.st += k * 0.025 * w;
                    o.pitch -= k * 0.04 * w;
                    o.puffL += k * 0.15 * w;
                    o.puffR += k * 0.15 * w;
                    o.pitch += k * 0.08 * Now(3.2, 0.5, 0.9);
                    break;
                }
                case "jealous":
                {
                    double w = Now(2.3, 0.6, 0.7);
                    o.gx -= k * 1.3 * w;
                    o.slant += k * 0.6 * Wave(1.3) * (1 - w);
                    o.nose += k * 0.4 * w;
                    o.roll += k * 0.03 * Wave(0.4);
                    break;
                }
                case "gagging":
                {
                    // It comes up, is held, goes back down.
                    double h = Now(1.5, 0.55, 0.15);
                    o.pitch += k * (0.16 * h - 0.05);
                    o.st += k * (0.05 * h - 0.02);
                    o.puffL += k * 0.6 * h;
                    o.puffR += k * 0.6 * h;
                    o.open += k * 0.3 * Now(1.5, 0.35, 0.45);
                    o.white += k * 0.8 * h;
                    o.el += k * 0.6 * h;
                    o.er += k * 0.6 * h;
                    Shiver(0.4 * h);
                    break;
                }
                case "wincing":
                {
                    // Can't look. Looks. Wishes they had not.
                    double w = Now(1.7, 0.55, 0.7);
                    o.er += k * 0.35 * w;
                    o.yaw += k * 0.09 * (1 - w);
                    o.sq += k * 0.3 * (1 - w);
                    o.clench += k * 0.2;
                    o.st -= k * 0.02 * (1 - w);
                    Shiver(0.3);
                    break;
                }
                case "sulking":
                {
                    double h = Now(2.8, 0.5, 0.9);
                    o.puffL += k * 0.4 * h;
                    o.puffR += k * 0.4 * h;
                    o.st += k * 0.03 * h;
                    o.pitch -= k * 0.05 * h;
                    o.gx += k * 1.1 * Now(3.6, 0.6, 1.9);
                    o.pucker += k * 0.15 * Wave(0.5);
                    break;
                }
                case "begging":
                {
                    double n = Max(0, Wave(2.6));
                    o.pitch += k * 0.06 * n;
                    o.bl += k * 0.3 * n;
                    o.br += k * 0.3 * n;
                    o.roll += k * 0.06 * Scan(0.35);
                    Shiver(0.4);
                    break;
                }
                case "stunned":
                {
                    // The jaw goes on falling long after the news.
                    double w = Clamp((s - 0.4) / 2.2);
                    o.open += k * 0.3 * w;
                    o.yaw += k * 0.05 * Wave(0.7) * w;
                    o.pupil -= k * 0.12 * w;
                    o.st += k * 0.03 * w;
                    break;
                }
                case "chokingUp":
                {
                    // Lips pressed on it, chin going, eyes up so it does not spill.
                    double w = 0.5 + 0.5 * Wave(0.45);
                    o.smile += k * (0.1 * Wave(6.7) - 0.25 * w);
                    o.slant += k * 0.25 * Wave(5.3) * w;
                    o.bl += k * 0.35 * w;
                    o.br += k * 0.35 * w;
                    Gulp(Now(2.5, 0.45, 1));
                    o.st += k * 0.03 * Now(2.5, 0.25, 1.7);
                    break;
                }
                case "fuming":
                {
                    double w = Clamp(s / 2.5);
                    o.yaw += k * w * 0.016 * Wave(12);
                    o.puffL += k * (0.2 + 0.25 * Wave(1.1));
                    o.puffR += k * (0.2 + 0.25 * Wave(1.1));
                    o.nose += k * 0.35 * Max(0, Wave(1.1));
                    o.vein += k * 0.35 * Wave(1.7);
                    // One eye has started to twitch.
                    o.er -= k * 0.35 * Now(1.9, 0.12, 1) + k * 0.35 * Now(1.9, 0.12, 1.16);
                    o.st += k * w * 0.02 * Wave(1.1);
                    break;
                }
                case "fakeCrying":
                {
                    // Boo hoo... is it working?
                    double peek = Now(2.3, 0.75, 1.1);
                    double boo = Max(0, Wave(2.7)) * (1 - peek);
                    o.open += k * (0.35 * boo - 0.35 * peek);
                    o.pitch -= k * 0.06 * boo;
                    o.st += k * 0.03 * boo;
                    o.er += k * 0.95 * peek;
                    o.br += k * 0.6 * peek;
                    o.white += k * 0.6 * peek;
                    break;
                }
                case "whispering":
                {
                    double w = Scan(0.4);
                    o.gx += k * (0.75 * w - 0.6);
                    o.yaw += k * 0.07 * w;
                    o.pitch += k * 0.03 * Wave(0.8);
                    break;
                }
                case "shushing":
                {
                    double w = Now(1.7, 0.95, 0.15);
                    o.pucker += k * 0.3 * w;
                    o.lean += k * 0.1 * w;
                    o.bl += k * 0.5 * w;
                    o.br += k * 0.5 * w;
                    o.st += k * 0.02 * w;
                    o.gx += k * 0.7 * Now(3.4, 0.5, 1.25);
                    break;
                }
                case "mockShock":
                {
                    double w = Now(1.8, 0.8, 0.5);
                    o.bl += k * 0.4 * w;
                    o.br += k * 0.4 * w;
                    o.open += k * 0.18 * w;
                    o.yaw += k * 0.06 * Scan(0.6);
                    o.gx += k * 0.8 * Now(2.6, 0.35, 1.5);
                    break;
                }
                case "remembering":
                {
                    // It was up here somewhere. No, here.
                    double w = Scan(0.32, 1.2);
                    o.gx += k * 0.6 * (w - 0.6);
                    o.yaw += k * 0.05 * w;
                    o.side += k * 0.4 * Wave(0.9);
                    o.tl += k * 0.4 * w;
                    o.tr -= k * 0.4 * w;
                    break;
                }
                case "lightbulb":
                {
                    double w = Exp(-s * 2.2) * Sin(s * 17);
                    o.st += k * 0.05 * w;
                    o.pitch += k * 0.07 * Now(1.4, 0.35, 0.5);
                    o.smile += k * 0.3 * Clamp((s - 0.4) * 2);
                    o.open -= k * 0.2 * Clamp((s - 0.6) * 2);
                    break;
                }
                case "sniffling":
                {
                    double n = Now(2.2, 0.26, 0.6) + Now(2.2, 0.32, 0.95);
                    o.nose += k * 0.8 * n;
                    o.pitch -= k * 0.08 * n;
                    o.st += k * 0.03 * n;
                    o.snot -= k * 0.55 * n;
                    o.sq += k * 0.3 * n;
                    o.smile += k * 0.08 * Wave(5.9);
                    break;
                }
                case "starstruck":
                {
                    double b = Abs(Wave(1.9));
                    o.st += k * 0.035 * b;
                    o.pitch -= k * 0.04 * b;
                    o.star += k * 0.18 * Wave(1.9, 1);
                    o.open += k * 0.12 * b;
                    break;
                }
                case "lovestruck":
                {
                    double b = Pow(Max(0, Wave(1.15)), 3) + 0.6 * Pow(Max(0, Wave(1.15, -0.9)), 3);
                    o.heart += k * 0.3 * b;
                    o.roll += k * 0.08 * Wave(0.22);
                    o.st += k * 0.03 * Now(3.4, 1.4, 0.8);
                    o.pitch -= k * 0.05 * Now(3.4, 1.4, 0.8);
                    break;
                }
                case "scoffing":
                {
                    double p = Now(2.4, 0.3, 0.12);
                    o.puffL += k * 0.6 * p;
                    o.puffR += k * 0.6 * p;
                    o.open += k * 0.12 * Now(2.4, 0.3, 0.3);
                    o.pitch -= k * 0.1 * Now(2.4, 0.7, 0.3);
                    o.yaw += k * 0.08 * Now(2.4, 0.9, 0.3);
                    break;
                }
                case "snarling":
                {
                    double w = 0.5 + 0.5 * Wave(0.9);
                    o.sneer += k * 0.6 * w;
                    o.nose += k * 0.3 * w;
                    o.slant += k * 0.5 * Wave(0.45);
                    o.lean += k * 0.06 * w;
                    o.yaw += k * 0.013 * Wave(10);
                    o.st += k * 0.02 * w;
                    break;
                }
                case "dreading":
                {
                    // No, no, no, not the trunk.
                    double w = 0.4 + 0.6 * Max(0, Wave(0.24));
                    o.yaw += k * 0.07 * w * Wave(1.05);
                    o.gx -= k * 0.4 * w * Wave(1.05);
                    Shiver(0.35);
                    Gulp(Now(3.1, 0.45, 1.4));
                    break;
                }
                case "hopeful":
                {
                    double w = 0.5 + 0.5 * Wave(0.4);
                    o.smile += k * (0.5 * w - 0.15);
                    o.bl += k * 0.3 * w;
                    o.br += k * 0.3 * w;
                    o.clench += k * 0.3 * w;
                    o.pitch -= k * 0.03 * w;
                    o.gx += k * 0.25 * Scan(0.6);
                    break;
                }
                case "grateful":
                {
                    double n = Now(2.5, 0.8, 0.35);
                    o.pitch += k * 0.13 * n;
                    o.el -= k * 0.4 * n;
                    o.er -= k * 0.4 * n;
                    o.bl += k * 0.3 * n;
                    o.br += k * 0.3 * n;
                    break;
                }
                case "bargaining":
                {
                    // On the one hand, on the other.
                    double w = Scan(0.55);
                    o.roll += k * 0.1 * w;
                    o.bl += k * 0.4 * Max(0, w);
                    o.br += k * 0.4 * Max(0, -w);
                    o.slant += k * 0.4 * w;
                    o.gx += k * 0.2 * w;
                    break;
                }
                case "stubborn":
                {
                    double n = Now(2.6, 0.8, 0.5);
                    o.yaw += k * 0.09 * n * Wave(2.6);
                    o.pitch -= k * 0.03 * n;
                    // One eye opens, to see whether anybody minds.
                    o.er += k * 0.4 * Now(3.9, 0.5, 2.2);
                    o.puffL += k * 0.1 * Wave(0.5);
                    break;
                }
                case "bitingBack":
                {
                    // Holding, holding... it gets out through the nose.
                    double p = (s % 2.1) / 2.1;
                    double m = Square(p / 0.92) * Clamp((1 - p) / 0.08);
                    double burst = Now(2.1, 0.3, 1.95);
                    o.puffL += k * (0.5 * m - 0.3 + 0.4 * burst);
                    o.puffR += k * (0.5 * m - 0.3 + 0.4 * burst);
                    o.yaw += k * 0.018 * m * Wave(9);
                    o.st += k * (0.05 * burst + 0.012 * m * Wave(7));
                    o.pitch += k * 0.12 * burst;
                    o.blush += k * 0.3 * m;
                    o.open += k * 0.16 * burst;
                    break;
                }
                case "resigned":
                {
                    // One long breath, and it is all gone out of them.
                    double w = Now(4.2, 1.6, 0.2);
                    o.st += k * (0.04 * w - 0.015);
                    o.pitch += k * (0.06 - 0.12 * w);
                    o.puffL += k * 0.4 * Now(4.2, 0.9, 1.3);
                    o.puffR += k * 0.4 * Now(4.2, 0.9, 1.3);
                    o.yaw += k * 0.05 * Now(4.2, 1.2, 2.6) * Wave(1.2);
                    break;
                }
                case "delirious":
                    o.roll += k * 0.14 * Wave(0.21);
                    o.pitch += k * 0.09 * Wave(0.27, 1);
                    o.yaw += k * 0.09 * Wave(0.17, 2);
                    o.cross += k * 0.6 * Wave(0.5);
                    o.gx += k * 0.35 * Wave(0.42);
                    o.gy += k * 0.4 * Wave(0.42, 1.57);
                    o.smile += k * 0.35 * Wave(0.37);
                    o.slant += k * 0.5 * Wave(0.3);
                    break;
                case "manic":
                {
                    // Everything a size too quick.
                    double jerk = Tanh(6 * Wave(0.9)) * 0.5 + Tanh(6 * Wave(1.43, 1)) * 0.5;
                    o.yaw += k * 0.07 * jerk;
                    o.roll += k * 0.06 * Tanh(6 * Wave(0.7, 2));
                    o.gx += k * 0.35 * jerk;
                    o.er -= k * 0.5 * Now(1.3, 0.11, 0.6) + k * 0.4 * Now(1.3, 0.11, 0.8);
                    o.smile += k * 0.25 * Wave(1.7);
                    o.pupil += k * 0.12 * Wave(3.1);
                    break;
                }
                case "wailing":
                {
                    // Waaaah, a great shuddering breath, waaaah.
                    double p = (s % 2.6) / 2.6;
                    double cry = Clamp(p / 0.08) * Clamp((0.7 - p) / 0.08) * (1 - 0.35 * (p / 0.68));
                    double breath = p < 0.68 ? 0 : Sin(((p - 0.68) / 0.32) * Pi);
                    o.open += k * (0.12 * cry - 0.55 * (1 - cry) + 0.06 * cry * Wave(5.4));
                    o.pitch += k * (0.09 * (1 - cry) - 0.05 * cry);
                    o.st += k * (0.03 * cry * Wave(5.4) + 0.05 * breath * (0.5 + 0.5 * Wave(3.1)));
                    o.slant += k * 0.2 * Wave(4.7);
                    o.yaw += k * 0.02 * cry * Wave(5.4);
                    break;
                }
                case "laughing":
                case "amused":
                {
                    // Ha-ha-ha-ha, running out of air, then a great gasp and off again.
                    double m = k * (mood == "laughing" ? 1 : 0.4);
                    double p = (t % 2.05) / 2.05;
                    double run = p < 0.74 ? (1 - 0.6 * (p / 0.74)) * Min(1, Min(p / 0.07, (0.74 - p) / 0.07)) : 0;
                    double gasp = p < 0.74 ? 0 : Square(Sin(((p - 0.74) / 0.26) * Pi));
                    double ha = Pow(Max(0, Wave(4.7)), 0.8) * run;
                    o.open += m * (0.3 * ha - 0.24 * run + 0.22 * gasp);
                    o.pitch += m * (0.12 * run * (0.4 - ha) + 0.1 * (1 - run) - 0.2 * gasp);
                    o.st += m * (0.045 * ha - 0.025 * run + 0.05 * gasp);
                    o.sq += m * 0.25 * ha;
                    o.roll += m * 0.05 * Wave(0.41);
                    o.el += m * 0.35 * gasp;
                    o.er += m * 0.35 * gasp;
                    o.bl += m * (0.3 * ha + 0.4 * gasp);
                    o.br += m * (0.3 * ha + 0.4 * gasp);
                    break;
                }
                case "furious":
                case "hostile":
                case "yelling":
                case "irritated":
                {
                    // Grinding the teeth, breathing through the nose, shaking with it.
                    double m = k * (mood == "furious" || mood == "yelling" ? 1 : 0.5);
                    double swell = 0.5 + 0.5 * Wave(0.62);
                    double grind = Square(Max(0, Wave(1.15)));
                    o.yaw += m * swell * 0.014 * Wave(11);
                    o.roll += m * swell * 0.009 * Wave(9.4, 1);
                    o.bl -= m * 0.3 * swell;
                    o.br -= m * 0.3 * swell;
                    o.nose += m * 0.3 * swell;
                    o.puffL += m * 0.35 * swell;
                    o.puffR += m * 0.35 * swell;
                    o.slant += m * 0.55 * grind * Wave(0.29);
                    o.clench += m * 0.3 * grind;
                    o.st += m * (0.014 * swell - 0.016 * grind);
                    o.pitch += m * 0.045 * swell;
                    break;
                }
                case "terrified":
                case "panicked":
                    Shiver(1);
                    Pant(mood == "panicked" ? 2.3 : 1.7, 1.2);
                    break;
                case "trembling":
                    Shiver(1.3);
                    break;
                case "nervous":
                    Shiver(0.35);
                    // Chewing it over.
                    o.slant += k * 0.5 * Max(0, Wave(0.45)) * Wave(1.6);
                    break;
                case "frozen":
                    Shiver(0.3);
                    break;
                case "tearful":
                case "devastated":
                {
                    // A sob comes in hitches, then lets go.
                    double p = (t % 2.6) / 2.6;
                    double hitch = p < 0.32 ? Max(0, Sin((p / 0.32) * 3 * Pi * 2)) : 0;
                    double sag = p < 0.32 ? p / 0.32 : Exp(-(p - 0.32) * 5);
                    o.pitch -= k * (0.07 * hitch + 0.06 * sag - 0.05);
                    o.st += k * (0.035 * hitch + 0.015 * sag);
                    o.open += k * 0.14 * hitch;
                    o.smile += k * 0.12 * Wave(6.3) * (0.4 + 0.6 * sag);
                    o.slant += k * 0.2 * Wave(5.1, 1);
                    o.bl += k * 0.3 * sag;
                    o.br += k * 0.3 * sag;
                    break;
                }
                case "drunk":
                {
                    // The head is a boat; the lids sink and are hauled up again.
                    o.roll += k * 0.1 * Wave(0.23);
                    o.pitch += k * 0.07 * Wave(0.31, 1);
                    o.yaw += k * 0.07 * Wave(0.19, 2);
                    double p = (t % 3.7) / 3.7;
                    double sink = p < 0.85 ? Square(p / 0.85) : 1 - (p - 0.85) / 0.15;
                    o.el -= k * 0.3 * sink;
                    o.er -= k * 0.22 * sink;
                    o.bl += k * 0.5 * (1 - sink);
                    o.pitch += k * 0.08 * sink;
                    o.slant += k * 0.3 * Wave(0.4);
                    break;
                }
                case "pain":
                case "hurt":
                {
                    // It comes in waves.
                    double w = 0.5 + 0.5 * Wave(0.68);
                    o.sq += k * 0.35 * w;
                    o.nose += k * 0.3 * w;
                    o.el -= k * 0.2 * w;
                    o.er -= k * 0.2 * w;
                    o.st -= k * 0.03 * w;
                    o.roll += k * 0.05 * Wave(0.34);
                    o.yaw += k * w * 0.012 * Wave(10);
                    Pant(1.36, 0.9);
                    break;
                }
                case "exhausted":
                case "relieved":
                    Pant(mood == "exhausted" ? 0.55 : 0.4, 1.6);
                    break;
                case "smug":
                case "sarcastic":
                case "flirty":
                {
                    // One brow, up and down again: you know what I mean.
                    double w = Pow(Max(0, Wave(0.36)), 3);
                    o.bl += k * 0.75 * w;
                    o.roll += k * 0.05 * w;
                    o.pitch -= k * 0.035 * w;
                    o.slant += k * 0.35 * w;
                    break;
                }
                case "confused":
                case "pleading":
                    o.roll += k * 0.07 * Tanh(2.5 * Wave(0.3));
                    break;
                case "disbelief":
                case "judgmental":
                    o.yaw += k * 0.05 * Wave(0.9) * Max(0, Wave(0.23));
                    // Up, down: the whole outfit is noted.
                    if (mood == "judgmental") o.gy -= k * 1.2 * Now(3, 0.9, 0.8);
                    else o.side += k * 0.4 * Now(2.2, 0.7, 0.9);
                    break;
                case "guilty":
                case "ashamed":
                {
                    // A glance up to see whether they are still being looked at. They are.
                    double up = Now(2.7, 0.55, 0.9);
                    o.gy += k * 0.95 * up;
                    o.pitch -= k * 0.07 * up;
                    o.bl += k * 0.4 * up;
                    o.br += k * 0.4 * up;
                    Gulp(Now(2.7, 0.4, 1.7));
                    break;
                }
                case "sheepish":
                case "embarrassed":
                {
                    double up = Now(2.3, 0.6, 0.7);
                    o.gy += k * 0.6 * up;
                    o.smile += k * 0.35 * up;
                    o.roll += k * 0.06 * Scan(0.28);
                    o.puffL += k * 0.2 * up;
                    o.puffR += k * 0.2 * up;
                    break;
                }
                case "evasive":
                case "sideeye":
                {
                    // Away; a quick look back; away again.
                    double back = Now(2.2, 0.4, 1);
                    o.gx += k * 1.15 * back;
                    o.pucker += k * 0.3 * Max(0, Wave(0.6));
                    o.roll += k * 0.03 * Wave(0.3);
                    break;
                }
                case "innocent":
                {
                    double w = Now(2, 0.9, 0.5);
                    o.bl += k * 0.35 * w;
                    o.br += k * 0.35 * w;
                    o.roll += k * 0.05 * Scan(0.25);
                    o.pucker += k * 0.25 * w;
                    o.pupil += k * 0.1 * w;
                    break;
                }
                case "forcedSmile":
                {
                    // It slips, and is put back.
                    double slip = Now(2.4, 0.7, 1.1);
                    o.smile -= k * 0.75 * slip;
                    o.sq -= k * 0.1 * slip;
                    o.wide += k * 0.12 * Now(2.4, 0.3, 1.8);
                    o.er -= k * 0.3 * Now(2.4, 0.13, 0.7);
                    break;
                }
                case "disappointed":
                case "resentful":
                {
                    double h = Now(3.2, 1.2, 0.5);
                    o.st += k * 0.025 * h;
                    o.pitch += k * (0.03 - 0.06 * h);
                    o.yaw += k * 0.06 * Now(3.2, 1, 1.9) * Wave(1.3);
                    if (mood == "resentful") o.slant += k * 0.5 * Now(1.6, 0.5, 0.4);
                    break;
                }
                case "offended":
                {
                    double h = Now(1.9, 0.6, 0.35);
                    o.st += k * 0.035 * h;
                    o.pitch -= k * 0.06 * h;
                    o.open += k * 0.2 * h;
                    o.bl += k * 0.3 * h;
                    break;
                }
                case "impressed":
                case "alarmed":
                {
                    double n = Now(2, 0.5, 0.6);
                    if (mood == "impressed") o.pitch += k * 0.09 * n;
                    else Shiver(0.5);
                    o.pucker += k * 0.15 * n;
                    o.bl += k * 0.2 * n;
                    o.br += k * 0.2 * n;
                    break;
                }
                case "disgusted":
                {
                    double w = Now(1.8, 0.6, 0.4);
                    o.nose += k * 0.4 * w;
                    o.sneer += k * 0.4 * w;
                    o.tongue += k * 0.7 * w;
                    o.open += k * 0.14 * w;
                    o.yaw += k * 0.06 * w;
                    break;
                }
                case "goofy":
                    o.cross += k * 0.7 * Now(2.6, 1.1, 0.7);
                    o.roll += k * 0.09 * Wave(0.7);
                    o.slant += k * 0.4 * Wave(0.7, 1);
                    break;
                case "defiant":
                {
                    double w = Now(2.6, 0.6, 0.5);
                    o.pitch -= k * 0.06 * w;
                    o.sneer += k * 0.3 * w;
                    o.slant += k * 0.4 * Wave(0.5);
                    break;
                }
                case "eyeRoll":
                case "deadpan":
                    // The slowest blink in the county.
                    o.el -= k * 0.5 * Now(3.3, 0.9, 1.4);
                    o.er -= k * 0.5 * Now(3.3, 0.9, 1.4);
                    break;
                default: break;
            }
        }
    }
}
