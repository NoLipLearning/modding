using System.Collections.Generic;
using static PaidLeave.People.FacePart;

namespace PaidLeave.People
{
    /// The lists behind a face that acts (faceActing.ts).
    static class FaceLists
    {
        static double[] Each(double usual, params (int key, double v)[] own)
        {
            var all = new double[FaceKey.Count];
            for (var i = 0; i < all.Length; i++) all[i] = usual;
            foreach (var (key, v) in own) all[key] = v;
            return all;
        }

        /// What the game's own numbers for an expression do not say.
        public static readonly Dictionary<string, FacePart> Extra = new Dictionary<string, FacePart>
        {
            ["terrified"] = Of(white: 1, pupil: 0.55, open: 0.4, pop: 0.8, sweat: 1, tremble: 0.6, st: 1.05, pitch: -0.12),
            ["panicked"] = Of(white: 1, pupil: 0.6, open: 0.22, pop: 0.6, sweat: 1, tremble: 0.4),
            ["trembling"] = Of(tremble: 1, sweat: 0.6, pucker: 0.1),
            ["frozen"] = Of(white: 1, pupil: 0.42, pop: 0.5, open: 0.06, st: 1.03),
            ["furious"] = Of(nose: 1, clench: 0.8, sq: 0.35, sneer: 0.3, st: 0.97, blush: 0.6, lean: 0.12, puffL: 0.2, puffR: 0.2),
            ["irritated"] = Of(nose: 0.35, sq: 0.3, slant: 0.5),
            ["resentful"] = Of(sq: 0.2, pucker: 0.25, gx: -0.4),
            ["offended"] = Of(open: 0.15, pop: 0.2, nose: 0.2, st: 1.03),
            ["guilty"] = Of(gx: 0.5, gy: -0.6, bite: 0.7, sweat: 0.5),
            ["evasive"] = Of(gx: -0.95, white: 0.7, pucker: 0.15),
            ["innocent"] = Of(white: 0.75, pupil: 1.15, pucker: 0.15, roll: 0.13),
            ["forcedSmile"] = Of(white: 0.5, clench: 1, sq: 0.1, tremble: 0.25, sweat: 0.4),
            ["sarcastic"] = Of(sq: 0.25, sneer: 0.35, gx: 0.3),
            ["laughing"] = Of(sq: 1, open: 0.62, tear: 0.35, pitch: -0.2, st: 1.03, blush: 0.4),
            ["goofy"] = Of(white: 0.9, tongue: 1, open: 0.35, sq: 0.4),
            ["eyeRoll"] = Of(white: 1, gy: 1, gx: 0.35, pupil: 0.75),
            ["tearful"] = Of(tear: 1, tremble: 0.5, pupil: 1.2, white: 0.25),
            ["devastated"] = Of(tear: 0.8, tremble: 0.35, sq: 0.35, open: 0.12),
            ["disappointed"] = Of(gy: -0.35, puffL: 0.25, puffR: 0.25),
            ["ashamed"] = Of(gy: -0.8, gx: -0.3, bite: 0.6, blush: 0.7),
            ["flirty"] = Of(sq: 0.4, blush: 0.5, gx: 0.2, bite: 0.25),
            ["impressed"] = Of(white: 0.6, pucker: 0.5, open: 0.25),
            ["judgmental"] = Of(gx: 0.6, nose: 0.4, sneer: 0.3, pucker: 0.3),
            ["embarrassed"] = Of(blush: 1, gx: -0.5, gy: -0.3, clench: 0.25),
            ["disbelief"] = Of(white: 0.45, open: 0.1, pop: 0.2),
            ["sheepish"] = Of(blush: 0.8, gy: -0.5, sq: 0.3),
            ["smug"] = Of(sq: 0.55, gx: 0.15),
            ["alarmed"] = Of(white: 1, pupil: 0.62, open: 0.3, pop: 0.9, st: 1.06),
            ["amused"] = Of(sq: 0.75, open: 0.14, blush: 0.25),
            ["sideeye"] = Of(white: 1, gx: -1, pupil: 0.8, pucker: 0.2),
            ["pleading"] = Of(white: 0.45, pupil: 1.3, tremble: 0.2, roll: 0.14),
            ["disgusted"] = Of(nose: 1, sq: 0.6, sneer: 0.9, tongue: 0.3, open: 0.1),
            ["confused"] = Of(gx: 0.3, gy: 0.45, pucker: 0.25, slant: -0.5),
            ["exhausted"] = Of(gy: -0.5, puffL: 0.3, puffR: 0.3, open: 0.07),
            ["relieved"] = Of(sq: 0.5, open: 0.12, puffL: 0.2, puffR: 0.2),
            ["yelling"] = Of(open: 0.65, nose: 0.6, sq: 0.25, blush: 0.6, lean: 0.14, st: 1.03, clench: 0.25),
            ["defiant"] = Of(pucker: 0.2, sneer: 0.25, st: 1.02),
            ["hurt"] = Of(clench: 1, sq: 1, nose: 0.8, open: 0.12, tear: 0.3, st: 0.95),
            ["listening"] = Of(pupil: 1.12, lean: 0.06),
            ["suspicious"] = Of(sq: 0.45, pucker: 0.3, lean: 0.12, side: 0.4, nose: 0.15),
            ["skeptical"] = Of(side: 0.9, pucker: 0.2, gx: 0.15, sq: 0.15),
            ["nervousLaugh"] = Of(sweat: 1, open: 0.3, sq: 0.5, tremble: 0.3, white: 0.3, blush: 0.3),
            ["caught"] = Of(white: 1, pupil: 0.5, clench: 0.7, sweat: 0.8, wide: 0.86, st: 1.04, pop: 0.6),
            ["scheming"] = Of(sq: 0.7, gx: 0.45, sneer: 0.3, open: 0.12, clench: 0.6, lean: 0.08),
            ["bragging"] = Of(sq: 0.5, open: 0.14, st: 1.04, puffL: 0.15, puffR: 0.15),
            ["bored"] = Of(gx: 0.55, gy: 0.35, puffL: 0.25, puffR: 0.1, side: 0.3),
            ["spacedOut"] = Of(cross: -0.6, open: 0.2, pupil: 1.25, white: 0.35),
            ["proud"] = Of(sq: 0.55, puffL: 0.2, puffR: 0.2, st: 1.05, blush: 0.25),
            ["jealous"] = Of(gx: 0.85, pucker: 0.55, nose: 0.25, side: -0.4),
            ["gagging"] = Of(tongue: 1, open: 0.42, puffL: 0.35, puffR: 0.35, nose: 0.6, sweat: 0.5, tear: 0.4, sq: 0.4),
            ["wincing"] = Of(clench: 1, nose: 0.6, sq: 0.7, st: 0.96, wide: 1.25),
            ["sulking"] = Of(pucker: 0.6, puffL: 0.5, puffR: 0.5, gx: -0.6, gy: -0.3, blush: 0.25),
            ["begging"] = Of(white: 0.5, pupil: 1.45, tear: 0.6, open: 0.2, clench: 0.25, lean: 0.14, tremble: 0.4),
            ["stunned"] = Of(white: 0.9, pupil: 0.7, open: 0.55, wide: 0.82, st: 1.05),
            ["chokingUp"] = Of(tear: 0.75, tremble: 0.7, bite: 0.4, gy: 0.4, pupil: 1.2, blush: 0.35, snot: 0.4),
            ["fuming"] = Of(vein: 1, blush: 1, clench: 0.35, puffL: 0.5, puffR: 0.5, nose: 0.6, tremble: 0.5, st: 0.97, white: 0.4, pupil: 0.65),
            ["fakeCrying"] = Of(open: 0.5, wide: 1.2, sq: 0.5, tear: 0.2),
            ["whispering"] = Of(side: 1, gx: 0.6, lean: 0.18, pucker: 0.45, sq: 0.2, open: 0.12),
            ["shushing"] = Of(pucker: 1, white: 0.4, lean: 0.12, open: 0.24, wide: 0.7),
            ["mockShock"] = Of(white: 0.9, open: 0.6, pucker: 0.5, pupil: 0.8, st: 1.06, pop: 0.4),
            ["remembering"] = Of(gx: 0.55, gy: 0.9, side: 0.6, tongue: 0.5, open: 0.14, white: 0.4),
            ["lightbulb"] = Of(white: 0.8, open: 0.42, pupil: 1.1, sq: 0.35, st: 1.07, pop: 0.5),
            ["sniffling"] = Of(snot: 1, nose: 0.4, tear: 0.4, blush: 0.4, pucker: 0.15, gy: -0.3),
            ["starstruck"] = Of(star: 1, white: 1, open: 0.5, sq: 0.45, blush: 0.5, st: 1.05),
            ["lovestruck"] = Of(heart: 1, white: 1, sq: 0.35, blush: 0.9, open: 0.16),
            ["scoffing"] = Of(sneer: 0.9, side: 0.9, gx: -0.6, gy: 0.4, puffL: 0.45, open: 0.14, nose: 0.4),
            ["snarling"] = Of(clench: 1, sneer: 1, nose: 1, sq: 0.5, open: 0.18, lean: 0.16, blush: 0.4),
            ["dreading"] = Of(white: 0.8, pupil: 0.65, sweat: 1, clench: 0.55, wide: 1.1, tremble: 0.3),
            ["hopeful"] = Of(pupil: 1.35, white: 0.4, clench: 0.2, blush: 0.2),
            ["grateful"] = Of(sq: 0.7, tear: 0.35, blush: 0.4, pucker: 0.1),
            ["bargaining"] = Of(sq: 0.35, open: 0.12, gx: -0.2, clench: 0.5, lean: 0.08),
            ["stubborn"] = Of(pucker: 0.4, puffL: 0.25, puffR: 0.25, nose: 0.3, sq: 0.2),
            ["bitingBack"] = Of(bite: 0.6, puffL: 0.8, puffR: 0.8, sq: 0.8, blush: 0.7, tear: 0.3),
            ["resigned"] = Of(gy: -0.6, puffL: 0.2, puffR: 0.2, st: 0.98),
            ["delirious"] = Of(cross: 1.3, tongue: 0.9, open: 0.34, white: 0.8, blush: 0.5, sweat: 0.5),
            ["manic"] = Of(white: 1, pupil: 0.5, clench: 0.8, open: 0.25, sq: 0.3, sweat: 0.4, st: 1.04, lean: 0.1),
            ["wailing"] = Of(open: 1, wide: 1.15, tear: 1, snot: 1, sq: 0.7, nose: 0.4, blush: 0.6, tremble: 0.4),
        };
        /// The moods the game keeps a person in when no line asks for an expression.
        public static readonly Dictionary<string, FacePart> Moods = new Dictionary<string, FacePart>
        {
            ["nervous"] = Of(tl: 0.55, tr: 0.55, bl: 0.4, br: 0.4, white: 0.4, pupil: 0.85, smile: -0.35, wide: 0.82, pucker: 0.12, bite: 0.25, sweat: 0.9, tremble: 0.35),
            ["drunk"] = Of(el: 0.52, er: 0.42, bl: 0.35, br: -0.15, smile: 0.45, slant: 0.7, pupil: 1.12, roll: 0.07, blush: 0.8, drunk: 1),
            ["hostile"] = Of(bl: -0.75, br: -0.75, tl: -0.75, tr: -0.75, el: 0.8, er: 0.8, sq: 0.3, nose: 0.65, smile: -0.5, clench: 0.2, sneer: 0.25, lean: 0.05),
            ["pain"] = Of(),
            ["out"] = Of(gone: 1, open: 0.24, smile: -0.25, wide: 0.9, slant: 0.25, el: 0.42, er: 0.34, gy: 0.9, white: 0.8),
        };
        /// The same mood worn another way: which one somebody wears is theirs for good.
        public static readonly Dictionary<string, FacePart> Others = new Dictionary<string, FacePart>
        {
            // People-watching: brows up, lips pursed on a tune.
            ["calm"] = Of(bl: 0.3, br: 0.3, pucker: 0.45, smile: 0.2, side: 0.35),
            // The brave smile that fools nobody.
            ["nervous"] = Of(tl: 0.8, tr: 0.8, bl: 0.5, br: 0.3, white: 0.55, pupil: 0.8, smile: 0.35, clench: 0.75, wide: 1.15, sweat: 1, tremble: 0.3),
            // The weepy drunk: everybody is his best friend and it is all so sad.
            ["drunk"] = Of(el: 0.62, er: 0.55, bl: 0.2, br: 0.25, tl: 0.9, tr: 0.9, smile: -0.35, slant: -0.5, pupil: 1.35, tear: 0.6, snot: 0.6, blush: 0.9, drunk: 1, roll: -0.08),
            // Cold: nothing moves but the eyes.
            ["hostile"] = Of(bl: -0.6, br: -0.45, tl: -0.4, tr: -0.35, el: 0.6, er: 0.62, sq: 0.35, smile: -0.3, wide: 0.86, slant: 0.5, pupil: 0.75, white: 0.3, pitch: 0.12),
            // Furious about it: teeth, veins, brows right down.
            ["pain"] = Of(bl: -0.8, br: -0.8, tl: -0.3, tr: -0.3, sq: 0.6, nose: 0.8, clench: 1, vein: 0.8, wide: 1.2, smile: 0.2, blush: 0.6),
            // Eyes rolled up, mouth hanging to one side.
            ["out"] = Of(gone: 1, open: 0.32, smile: -0.1, wide: 0.85, slant: -0.6, side: 0.6, el: 0.3, er: 0.42, gy: 0.9, white: 0.8),
        };
        /// Being hurt is not one face held: teeth, then a groan, then eyes to the sky.
        public static readonly FacePart[] Hurts =
        {
            Of(),
            Of(smile: -0.5, open: 0.5, clench: 0.1, bl: 0.4, br: 0.4, tl: 0.9, tr: 0.9),
            Of(smile: -0.8, el: 0.75, er: 0.75, white: 0.6, pupil: 0.7, sq: 0.2, gy: 0.7, open: 0.3, clench: 0.3, tl: 1, tr: 1),
            Of(el: 0.06, er: 0.06, pucker: 0.6, clench: 0, puffL: 0.7, puffR: 0.7),
            // The howl; the hiss, with one eye to see how bad it is; biting it back; gone grey and dizzy.
            Of(open: 0.85, clench: 0, wide: 1.1, tl: 1.1, tr: 1.1, bl: 0.3, br: 0.3, pitch: -0.2, tear: 0.7),
            Of(el: 0.7, er: 0.04, clench: 1, smile: -0.6, wide: 1.25, slant: 0.8, white: 0.5, bl: 0.6, br: -0.6, pitch: 0.12, gy: -0.7),
            Of(bite: 1, clench: 0, open: 0, wide: 0.85, tremble: 0.8, vein: 1, blush: 0.8),
            Of(el: 0.45, er: 0.38, cross: 0.6, clench: 0, open: 0.25, sweat: 1, sq: 0.1, tl: 0.6, tr: 0.6, nose: 0.2),
        };
        /// Two for older people, then the eight for everybody else.
        public static readonly FacePart[] RestingOld =
        {
            Of(el: 0.62, er: 0.66, smile: 0.4, wide: 1.12, bl: 0.35, br: 0.3, tl: 0.35, tr: 0.35, sq: 0.35),
            Of(el: 0.76, er: 0.72, smile: -0.12, wide: 0.92, bl: 0.12, slant: 0.1),
        };
        public static readonly FacePart[] Resting =
        {
            Of(smile: 0.55, wide: 1.2, slant: 0.75, bl: 0.3, br: 0.08),
            Of(el: 1.1, er: 0.66, bl: 0.7, br: -0.25, smile: 0.35, slant: -0.5, open: 0.2, tongue: 0.9),
            Of(el: 0.5, er: 0.44, bl: -0.25, br: -0.2, smile: -0.05, slant: 0.55, gy: -0.15),
            Of(smile: 1, wide: 1.25, open: 0.42, sq: 0.45, bl: 0.4, br: 0.4),
            Of(el: 0.8, er: 0.8, side: -0.8, pucker: 0.5, bl: -0.1, br: 0.45, smile: -0.1),
            Of(open: 0.24, wide: 0.82, smile: -0.1, bl: 0.5, br: 0.5, white: 0.35, cross: 0.3),
            Of(smile: -0.55, wide: 1.1, el: 0.7, er: 0.72, tl: 0.4, tr: 0.4, puffL: 0.35, puffR: 0.35),
            Of(smile: 0.5, wide: 0.9, clench: 0.8, open: 0.1, tl: 0.5, tr: 0.5, bl: 0.5, br: 0.5, el: 1, er: 1),
        };

        /// How quick each part is: eyes lead, brows and mouth follow, the heavy head comes last.
        public static readonly double[] QuickW = Each(15, (FaceKey.bl, 19), (FaceKey.br, 19), (FaceKey.tl, 18), (FaceKey.tr, 18), (FaceKey.smile, 15), (FaceKey.open, 16), (FaceKey.sq, 17), (FaceKey.puffL, 14),
            (FaceKey.puffR, 14), (FaceKey.gx, 42), (FaceKey.gy, 42), (FaceKey.el, 28), (FaceKey.er, 28), (FaceKey.pitch, 9.5), (FaceKey.yaw, 8.5), (FaceKey.roll, 8),
            (FaceKey.lean, 7), (FaceKey.st, 18), (FaceKey.pop, 20), (FaceKey.tear, 2), (FaceKey.sweat, 3), (FaceKey.blush, 2.5), (FaceKey.tremble, 6), (FaceKey.drunk, 4),
            (FaceKey.star, 16), (FaceKey.heart, 14), (FaceKey.cross, 12), (FaceKey.vein, 5), (FaceKey.snot, 2), (FaceKey.gone, 11));
        public static readonly double[] QuickBounce = Each(0.7, (FaceKey.bl, 0.5), (FaceKey.br, 0.5), (FaceKey.tl, 0.6), (FaceKey.tr, 0.6), (FaceKey.smile, 0.55), (FaceKey.open, 0.55), (FaceKey.sq, 0.6), (FaceKey.puffL, 0.35),
            (FaceKey.puffR, 0.35), (FaceKey.gx, 0.95), (FaceKey.gy, 0.95), (FaceKey.el, 0.7), (FaceKey.er, 0.7), (FaceKey.pitch, 0.72), (FaceKey.yaw, 0.76), (FaceKey.roll, 0.7),
            (FaceKey.lean, 0.8), (FaceKey.st, 0.28), (FaceKey.pop, 0.42), (FaceKey.tear, 1), (FaceKey.sweat, 1), (FaceKey.blush, 1), (FaceKey.tremble, 1), (FaceKey.drunk, 1),
            (FaceKey.star, 0.4), (FaceKey.heart, 0.35), (FaceKey.cross, 0.6), (FaceKey.vein, 0.8), (FaceKey.snot, 1), (FaceKey.gone, 1));
        public static readonly double[] QuickEase = Each(0.035, (FaceKey.bl, 0.018), (FaceKey.br, 0.018), (FaceKey.tl, 0.02), (FaceKey.tr, 0.02), (FaceKey.smile, 0.03), (FaceKey.open, 0.03), (FaceKey.sq, 0.025), (FaceKey.puffL, 0.03),
            (FaceKey.puffR, 0.03), (FaceKey.gx, 0.004), (FaceKey.gy, 0.004), (FaceKey.el, 0.012), (FaceKey.er, 0.012), (FaceKey.pitch, 0.07), (FaceKey.yaw, 0.07),
            (FaceKey.roll, 0.08), (FaceKey.lean, 0.08), (FaceKey.st, 0.02), (FaceKey.pop, 0.02), (FaceKey.tear, 0.2), (FaceKey.sweat, 0.2), (FaceKey.blush, 0.2),
            (FaceKey.tremble, 0.05), (FaceKey.drunk, 0.1), (FaceKey.star, 0.02), (FaceKey.heart, 0.02), (FaceKey.cross, 0.05), (FaceKey.vein, 0.1), (FaceKey.snot, 0.2),
            (FaceKey.gone, 0.12));
        /// A new expression crosses the face in this order (seconds): the eyes go first, the brows follow, then the mouth, and the heavy head
        /// arrives last. Everything at once is what makes a face look switched.
        public static readonly double[] Late = Each(0.095, (FaceKey.gx, 0), (FaceKey.gy, 0), (FaceKey.white, 0.02), (FaceKey.pupil, 0.02), (FaceKey.el, 0.025), (FaceKey.er, 0.025), (FaceKey.bl, 0.055), (FaceKey.br, 0.055),
            (FaceKey.tl, 0.055), (FaceKey.tr, 0.055), (FaceKey.pitch, 0.12), (FaceKey.yaw, 0.12), (FaceKey.roll, 0.14), (FaceKey.lean, 0.15), (FaceKey.tongue, 0.18),
            (FaceKey.tear, 0.3), (FaceKey.sweat, 0.2));
        /// How long each part hangs on to a face that is fading (seconds): a smile outlives the eyes that meant it.
        public static readonly double[] Linger = Each(0.13, (FaceKey.gx, 0.03), (FaceKey.gy, 0.03), (FaceKey.white, 0.05), (FaceKey.pupil, 0.05), (FaceKey.el, 0.05), (FaceKey.er, 0.05), (FaceKey.smile, 0.3), (FaceKey.slant, 0.3),
            (FaceKey.side, 0.3), (FaceKey.wide, 0.3), (FaceKey.sq, 0.22), (FaceKey.pucker, 0.22), (FaceKey.blush, 0.6), (FaceKey.tear, 0.6), (FaceKey.pitch, 0.24), (FaceKey.yaw, 0.2),
            (FaceKey.roll, 0.28));
        /// What the voice leans on (1): louder is more of it.
        public static readonly double[] Swells = Each(0, (FaceKey.bl, 1), (FaceKey.br, 1), (FaceKey.tl, 1), (FaceKey.tr, 1), (FaceKey.smile, 1), (FaceKey.nose, 1), (FaceKey.sneer, 1), (FaceKey.sq, 1), (FaceKey.puffL, 1),
            (FaceKey.puffR, 1));
        /// The ones that hit like a cold bucket: the face scrunches shut first, then flies open.
        public static readonly HashSet<string> Jumpy = new HashSet<string> { "terrified", "alarmed", "panicked", "frozen", "offended", "disbelief", "impressed", "caught", "stunned", "mockShock", "lightbulb", "starstruck", "gagging" };
        /// Blinks by mood: how often against the usual, and how slowly.
        public static readonly Dictionary<string, (double often, double slow)> Blinks = new Dictionary<string, (double, double)>
        {
            ["nervous"] = (2.1, 0.8),
            ["panicked"] = (2.4, 0.75),
            ["trembling"] = (2.2, 0.8),
            ["terrified"] = (0.45, 0.8),
            ["frozen"] = (0.15, 1),
            ["furious"] = (0.4, 0.9),
            ["hostile"] = (0.5, 0.95),
            ["yelling"] = (0.6, 0.85),
            ["drunk"] = (1.1, 2.6),
            ["exhausted"] = (1.1, 2.4),
            ["tearful"] = (1.9, 1.3),
            ["smug"] = (0.7, 1.9),
            ["judgmental"] = (0.6, 1.9),
            ["sideeye"] = (0.4, 1.6),
            ["flirty"] = (1.6, 1.2),
            ["innocent"] = (2.2, 0.9),
            ["caught"] = (0.3, 0.8),
            ["stunned"] = (0.5, 1.8),
            ["spacedOut"] = (0.35, 2.6),
            ["bored"] = (0.8, 2.6),
            ["suspicious"] = (0.4, 1.6),
            ["skeptical"] = (0.6, 1.5),
            ["fuming"] = (0.4, 0.8),
            ["snarling"] = (0.3, 0.9),
            ["begging"] = (1.8, 0.9),
            ["chokingUp"] = (2.6, 1.2),
            ["sniffling"] = (2, 1.2),
            ["nervousLaugh"] = (2, 0.8),
            ["dreading"] = (1.6, 0.9),
            ["hopeful"] = (1.8, 0.9),
            ["manic"] = (0.25, 0.6),
            ["starstruck"] = (0.3, 0.8),
            ["lovestruck"] = (0.6, 2.4),
            ["resigned"] = (0.9, 2.4),
            ["delirious"] = (1.2, 2.2),
            ["listening"] = (1.2, 1),
        };
        public readonly struct Knock
        {
            public readonly double from, len;
            public readonly FacePart c;
            public Knock(double from, double len, FacePart c) { this.from = from; this.len = len; this.c = c; }
        }
        /// What a knock does to a face, one of three ways: when, how long, what.
        public static readonly Knock[][] Knocks =
        {
            // Screwed up tight, and then the eyes come up wide: what was THAT?
            new[]
            {
                new Knock(-0.05, 0.36, Of(sq: 1, nose: 0.8, el: -0.8, er: -0.8, bl: -0.7, br: -0.7, open: 0.5, clench: 0.5)),
                new Knock(0.27, 0.5, Of(el: 0.3, er: 0.3, white: 0.7, pupil: -0.35, bl: 0.6, br: 0.6)),
            },
            // The wind goes out of them: eyes bulging, cheeks blown out, a round mouth with nothing in it.
            new[]
            {
                new Knock(-0.05, 0.3, Of(white: 1, pupil: -0.4, el: 0.35, er: 0.35, puffL: 1, puffR: 1, bl: 0.7, br: 0.7, pop: 1)),
                new Knock(0.16, 0.75, Of(open: 0.7, pucker: 0.8, clench: -1, white: 0.6, tl: 0.7, tr: 0.7)),
            },
            // Rung like a bell: one eye shut, the mouth knocked sideways, and the other eye a moment finding its way back.
            new[]
            {
                new Knock(-0.05, 0.42, Of(el: -1, sq: 0.5, side: 1.3, slant: 1.2, open: 0.35, bl: -0.8, br: 0.5, white: 0.5)),
                new Knock(0.3, 0.8, Of(cross: 0.9, white: 0.6, el: -0.2, open: 0.2, clench: -0.6, br: 0.5)),
            },
        };

        static readonly string[][] talks =
        {
            // gritted
            new[] { "furious", "fuming", "snarling", "hostile", "irritated", "resentful", "pain", "hurt", "jealous", "wincing" },
            // grinning
            new[] { "amused", "laughing", "nervousLaugh", "forcedSmile", "bragging", "goofy", "starstruck", "lightbulb", "manic", "relieved", "bargaining", "hopeful" },
            // slurred
            new[] { "drunk", "delirious", "exhausted", "spacedOut", "lovestruck" },
            // sobbing
            new[] { "tearful", "devastated", "chokingUp", "fakeCrying", "wailing", "begging" },
            // sideways
            new[] { "sarcastic", "smug", "whispering", "scheming", "skeptical", "suspicious", "scoffing", "sideeye" },
            // shouting
            new[] { "yelling", "panicked", "terrified", "offended", "alarmed" },
            // mumbling
            new[] { "sheepish", "ashamed", "guilty", "embarrassed", "sulking", "resigned", "bored", "evasive", "deadpan", "bitingBack", "stubborn" },
        };
        /// How each mood talks: its place in `FaceActing.Manners`.
        public static readonly Dictionary<string, int> Talk = Talks();
        static Dictionary<string, int> Talks()
        {
            var to = new Dictionary<string, int>();
            for (var i = 0; i < talks.Length; i++) foreach (var m in talks[i]) to[m] = i;
            return to;
        }
    }
}
