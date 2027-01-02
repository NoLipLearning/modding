using System;
using System.Collections.Generic;
using static PaidLeave.Animals.Sums;
using static PaidLeave.People.FaceSums;

namespace PaidLeave.People
{
    /// One moment of a face.
    public sealed class FaceFrame : FaceControls
    {
        public MouthPose lip;
        public double shake, t, talk;
    }

    /// What a face is asked for (`Input` in faceActing.ts).
    public sealed class FaceCue
    {
        public string mood = "calm";
        /// 0 to 1.3: how strongly, over the mood underneath.
        public double level = 1;
        /// The mood the expression came out of and goes back to.
        public string under = "calm";
        /// Eyes drawn to somebody on their left or right, above or below (-1 to 1).
        public double look, lookY;
        /// How open the mouth is by loudness alone (0 to 1), while the sounds are still being worked out.
        public double rough;
        /// How badly each side of the face is hurt (0 to 1): the eye swells shut, the cheek hangs.
        public double hurtL, hurtR;
        public LipTrack lips;
        /// Seconds into the recording, by the audio clock; below 0 just before it starts.
        public double at;
        /// Being tased: everything shakes and clenches.
        public bool shock;
        /// Pepper spray: whatever else the face does, the eyes stay shut.
        public bool blind;
        public FaceCue Copy(FaceCue o)
        {
            (mood, level, under, look, lookY, rough, hurtL, hurtR, lips, at, shock, blind) = (o.mood, o.level, o.under, o.look, o.lookY, o.rough, o.hurtL, o.hurtR, o.lips, o.at, o.shock, o.blind);
            return this;
        }
    }

    /// The springs of one face (`createActor` in faceActing.ts). The game's expressions set where the controls are heading, each time a little
    /// differently; the recording moves the mouth and picks the moments the brows and head hit.
    public sealed class FaceActor
    {
        /// How long before a line starts the mouth begins to move, in seconds.
        const double Lead = 0.15;
        /// Swinging about after a knock: springy, on top of whatever the face is doing.
        const double SnapW = 15, SnapBounce = 0.26;
        const double Fine = 1.0 / 240;
        /// One step of its clock (s). Three times as long for a face in a crowd some way off (`Coarse`): what it does in between is too small to see there.
        double Step = Fine;
        public bool Coarse { set => Step = value ? 3 * Fine : Fine; }
        static readonly int[] tinted = { FaceKey.bl, FaceKey.br, FaceKey.tl, FaceKey.tr, FaceKey.nose, FaceKey.sweat, FaceKey.tremble };

        /// A short push on top of the expression: a brow flash, a nod.
        struct Hit
        {
            public double from, len;
            public FacePart c;
            public bool hurt;
        }
        struct Swing { public double pitch, roll, yaw; }

        readonly double seed;
        readonly FacePart resting;
        uint dice;
        readonly FaceControls now = new FaceControls(), mid = new FaceControls();
        readonly double[] v = new double[FaceKey.Count];
        double t;
        string mood = "calm", under = "calm";
        FaceControls want, below, was, wasBelow;
        double drift, turnOver, lookAt, nextBlink, blinkFrom = -9;
        bool twice;
        double slow = 1;
        /// No blinking before this.
        double stare;
        double shock, zap;
        /// How hard the last change of mood hit (0 to 1), and how long the face waited to begin it.
        double size, wait;
        int lead = 1;
        LipTrack saying;
        /// The mood before this one, how much of its fidget was showing, and how much of this one's is.
        string before = "calm";
        double held, living, talk, lastAt;
        /// Since this line's mouth took over from whatever it was doing.
        double into;
        LipTrack lastLips;
        /// How much of the expression each part still shows. It arrives everywhere at once with the level, but leaves in order: the eyes are done
        /// with it first and the mouth is the last to let go.
        readonly double[] shows = new double[FaceKey.Count], showed = new double[FaceKey.Count];
        /// The voice's own push behind the face: up on the loud words, down between them.
        double swell;
        /// Which way each mood is worn, and what the last mood's clock said when it ended.
        readonly Dictionary<string, bool> worn = new Dictionary<string, bool>();
        readonly bool plain;
        double beforeFor;
        /// How each way of talking is showing.
        readonly double[] manner = new double[FaceActing.Manners.Length];
        double glanceX, glanceY;
        readonly double beat;
        /// How much a drunk's sway shows under another face.
        double swaying;
        /// Still coming round from a tasing until then.
        double dazed;
        Swing snap, snapV;
        readonly List<Hit> hits = new List<Hit>();
        readonly MouthPose lip = new MouthPose();
        /// The same mouth once the mood has had its say.
        readonly MouthPose said = new MouthPose();
        bool flip;
        double owed;
        readonly FaceFrame frame;

        public FaceActor(double seed, FacePart resting = null)
        {
            this.seed = seed;
            this.resting = resting ?? new FacePart();
            dice = Whole(seed * 7919 + 17);
            if (dice == 0) dice = 1;
            want = below = was = wasBelow = FaceActing.Aim("calm", this.resting);
            nextBlink = 0.8 + Rnd() * 2;
            for (var k = 0; k < shows.Length; k++) shows[k] = showed[k] = 1;
            plain = !Said(FaceKey.open) && !Said(FaceKey.clench) && !Said(FaceKey.pucker);
            beat = Rnd() * 5;
            frame = new FaceFrame { lip = said };
        }
        bool Said(int key) => resting.Has(key) && resting.v[key] != 0;

        double Rnd()
        {
            unchecked
            {
                dice = (dice ^ (dice >> 15)) * (1 | dice) + 0x6d2b79f5;
                var q = (dice ^ (dice >> 7)) * (61 | dice);
                q ^= q >> 14;
                return q % 100000 / 100000.0;
            }
        }
        double Near(double k) => (Rnd() * 2 - 1) * k;
        bool OtherWay(string m)
        {
            if (FaceActing.Pin.other is { } pinned) return pinned;
            if (worn.TryGetValue(m, out var w)) return w;
            return worn[m] = m == "calm" ? plain && Rnd() < 0.4 : Rnd() < 0.5;
        }
        void Push(double after, double len, FacePart c) => hits.Add(new Hit { from = t + after, len = len, c = c });
        double Gap(int k) => want.v[k] - now.v[k];
        double Back(int k, double most) => Clamp(-0.45 * Gap(k), -most, most);

        /// Winding up for a new face: a little of the opposite first, then past it, then into it.
        void WindUp()
        {
            size = Clamp(
                (Abs(Gap(FaceKey.bl) + Gap(FaceKey.br)) * 0.5 +
                    Abs(Gap(FaceKey.tl) + Gap(FaceKey.tr)) * 0.4 +
                    Abs(Gap(FaceKey.el) + Gap(FaceKey.er)) +
                    Abs(Gap(FaceKey.smile)) * 0.7 +
                    Abs(Gap(FaceKey.open)) * 1.2) /
                2.2);
            lead = Rnd() < 0.5 ? 1 : -1;
            if (mood == "calm") size *= 0.45; // calming down is a sigh, not a jump
            if (mood == "out")
            {
                // The lights go out: one surprised look, eyes up, and then the lids and the jaw let go.
                wait = 0.16;
                Push(0, 0.3, FacePart.Of(el: 0.35, er: 0.35, bl: 0.7, br: 0.7, white: 0.8, gy: 0.9, st: 0.03));
                return;
            }
            if (FaceLists.Jumpy.Contains(mood))
            {
                wait = 0.085;
                Push(-0.02, 0.17, FacePart.Of(el: -0.95, er: -0.95, bl: -0.6, br: -0.6, sq: 0.7, st: -0.09, pitch: 0.12));
                Push(0.12, 0.3, FacePart.Of(el: 0.16, er: 0.16, bl: 0.45, br: 0.45, st: 0.1, pitch: -0.1, open: 0.18));
                // Nobody blinks away the thing that scared them.
                nextBlink = Max(nextBlink, stare = t + 1.6);
                return;
            }
            wait = 0.05 * size;
            Push(-0.01, 0.17, FacePart.Of(
                bl: Back(FaceKey.bl, 0.4),
                br: Back(FaceKey.br, 0.4),
                smile: Back(FaceKey.smile, 0.3),
                pitch: Back(FaceKey.pitch, 0.1) + 0.05 * size,
                st: -0.055 * size));
            Push(0.13 + wait, 0.3, FacePart.Of(st: 0.06 * size, bl: 0.22 * Gap(FaceKey.bl), br: 0.22 * Gap(FaceKey.br)));
            // A big change is covered by a blink, as people do; a small one just slides.
            if (size > 0.3 && t - blinkFrom > 0.6) blinkFrom = t + 0.01;
            nextBlink = Max(nextBlink, t + 0.9);
        }

        /// The same expression, played another way: stronger here, lopsided there, sometimes mirrored.
        FaceControls Take(string mood, bool flip)
        {
            var o = FaceActing.Aim(mood, resting, OtherWay(mood));
            if (mood == "pain") o.Put(FaceLists.Hurts[FaceActing.Pin.hurt ?? (int)Floor(Rnd() * FaceLists.Hurts.Length)]);
            if (mood == "out")
            {
                if (Rnd() < 0.5) { o.tongue = 1; o.open = 0.34; }
                return o;
            }
            var s = mood == "calm" ? 1 : 0.88 + Rnd() * 0.24;
            var rest = FaceControls.Rest.v;
            for (var k = 0; k < rest.Length; k++) o.v[k] = rest[k] + (o.v[k] - rest[k]) * s;
            if (flip)
            {
                (o.bl, o.br, o.tl, o.tr, o.el, o.er, o.puffL, o.puffR) = (o.br, o.bl, o.tr, o.tl, o.er, o.el, o.puffR, o.puffL);
                o.slant *= -1;
                o.side *= -1;
                o.yaw *= -1;
                o.roll *= -1;
                o.gx *= -1;
            }
            var loose = mood == "calm" ? 0.55 : 1;
            o.bl += Near(0.16) * loose;
            o.br += Near(0.16) * loose;
            o.tl += Near(0.1);
            o.tr += Near(0.1);
            o.el *= 1 + Near(0.06);
            o.er *= 1 + Near(0.06);
            o.smile += Near(0.1);
            o.slant += Near(0.22);
            o.wide *= 1 + Near(0.05);
            o.pitch += Near(0.03);
            // Nobody with nothing to do keeps finding a new way to hold their head.
            var settled = mood == "calm" ? 0.3 : 1;
            o.yaw += Near(0.07) * settled;
            o.roll += Near(0.055) * settled;
            o.sq += Rnd() * 0.12 * loose;
            return o;
        }

        /// Who they are does not go away while they pull a face: a drunk is still drunk, a wreck still sweats.
        void Tint()
        {
            foreach (var k in tinted) want.v[k] += 0.22 * (below.v[k] - FaceControls.Rest.v[k]);
            if (under != "drunk") return;
            want.drunk = below.drunk;
            want.blush = Max(want.blush, below.blush);
            want.el *= 0.78;
            want.er *= 0.7;
            want.slant += 0.4 * below.slant;
            want.roll += below.roll;
        }

        void Nod(double k)
        {
            // Not the same nod every time.
            var way = (int)Floor(Rnd() * 6);
            var side = Rnd() < 0.5;
            FacePart c;
            switch (way)
            {
                case 0: c = FacePart.Of(pitch: 0.13, bl: 0.35, br: 0.35); break;
                case 1: c = FacePart.Of(bl: 0.85, br: 0.85, el: 0.12, er: 0.12); break;
                case 2:
                    c = FacePart.Of(roll: side ? 0.07 : -0.07);
                    c[side ? FaceKey.bl : FaceKey.br] = 0.95;
                    break;
                case 3: c = FacePart.Of(pitch: 0.1, lean: 0.08, bl: -0.35, br: -0.35); break;
                case 4: c = FacePart.Of(yaw: side ? 0.1 : -0.1, pitch: 0.05, bl: 0.3, br: 0.3); break;
                default: c = FacePart.Of(pitch: -0.09, bl: 0.6, br: 0.6); break;
            }
            for (var q = 0; q < c.v.Length; q++) c.v[q] *= k;
            c[FaceKey.st] = 0.034 * k;
            hits.Add(new Hit { from = t - 0.05, len = 0.34 + Rnd() * 0.16, c = c });
        }

        void Tick(FaceCue input)
        {
            t += Step;
            var at = input.at;
            var speaking = input.lips != null && at > 0 && at < input.lips.n / 100.0;
            talk += ((speaking || input.rough != 0 ? 1 : 0) - talk) * 0.02 * (Step / Fine);
            swell += (talk * (0.55 * Min(1, lip.loud) - 0.16) - swell) * 0.025 * (Step / Fine);
            if (input.mood != mood || input.under != under || (t > drift && mood != "out"))
            {
                var fresh = input.mood != mood;
                var mood0 = mood;
                mood = input.mood;
                under = input.under;
                if (fresh)
                {
                    flip = Rnd() < 0.5;
                    var kept = 0;
                    for (var i = 0; i < hits.Count; i++)
                    {
                        var h = hits[i];
                        if (h.hurt && (mood != "out" || (h.from <= t && h.len < 1))) hits[kept++] = h;
                    }
                    hits.RemoveRange(kept, hits.Count - kept);
                    before = mood0;
                    beforeFor = t - turnOver;
                    held = living;
                    living = 0;
                    turnOver = t;
                    was = want;
                    wasBelow = below;
                    // A faded one must not flare up again.
                    shows.CopyTo(showed, 0);
                }
                want = Take(mood, flip);
                if (input.blind)
                {
                    want.el = want.er = 0.04;
                    want.white = 0;
                }
                below = mood == under ? want : Take(under, false);
                if (mood != under && under != "calm" && mood != "out") Tint();
                if (fresh) WindUp();
                drift = t + (mood == "calm" ? 3 + Rnd() * 4 : 0.9 + Rnd() * 1.5);
            }
            if (speaking)
            {
                var beats = input.lips.beats;
                for (var i = 0; i < beats.Count; i++) if (beats[i].t > lastAt && beats[i].t <= at) Nod(0.45 + 0.75 * beats[i].k);
            }
            lastAt = speaking ? at : 0;
            if (mood != "out")
            {
                var line = input.lips != null && at < input.lips.n / 100.0 ? input.lips : null;
                if (line != null && line != saying) Push(0, 0.32, FacePart.Of(pitch: -0.05, st: 0.03, bl: 0.3, br: 0.3)); // a breath in
                else if (line == null && saying != null)
                {
                    // The point made: the chin settles, and as often as not a blink.
                    Push(0, 0.5, FacePart.Of(pitch: 0.06, st: -0.02));
                    if (Rnd() < 0.6 && t - blinkFrom > 1) blinkFrom = t + 0.08;
                }
                saying = line;
            }
            // Eyes flick, rest, flick back; they stay put more while making a point.
            if (t > lookAt)
            {
                var away = Rnd() < (talk > 0.5 ? 0.2 : 0.28);
                // Watching somebody is a round trip: one of their eyes, the other, their mouth.
                var spot = (int)Floor(Rnd() * 3);
                glanceX = away ? Near(0.75) : (spot - 1) * 0.13 + Near(0.04);
                glanceY = away ? Near(0.4) : (spot == 1 ? -0.17 : 0.04) + Near(0.03);
                lookAt = t + (away ? 0.35 + Rnd() * 0.7 : 0.35 + Rnd() * 1.1);
                if (away && Rnd() < 0.4 && t > Max(stare, blinkFrom + 1)) blinkFrom = t;
            }
            if (t > nextBlink && t > blinkFrom + 0.27 * slow)
            {
                blinkFrom = t;
                twice = !twice && Rnd() < 0.18;
                var (often, slowly) = FaceActing.Blinks(mood);
                slow = slowly;
                nextBlink = t + (twice ? 0.3 * slow : (1.6 + Rnd() * 3.4) / often);
            }
            double level = input.level, look = input.look;
            var still = mood == "out" ? 0 : 1;
            if (zap > 0.6 && !input.shock && mood != "out" && t > dazed)
            {
                // The current stops and nobody is home yet: eyes crossed, tongue forgotten, one last twitch.
                dazed = t + 4;
                hits.Add(new Hit { from = t + 0.1, len = 2.8, hurt = true, c = FacePart.Of(cross: 0.8, el: -0.35, er: -0.2, open: 0.3, tongue: 0.9, clench: -1, side: 0.5, roll: 0.12) });
                hits.Add(new Hit { from = t + 1.7, len = 0.16, hurt = true, c = FacePart.Of(yaw: 0.16, er: -0.8, slant: 1.2, st: 0.04) });
            }
            shock += ((input.shock ? 1 : 0) - shock) * (input.shock ? 0.06 : 0.018) * (Step / Fine);
            zap += ((input.shock ? 1 : 0) - zap) * (input.shock ? 0.08 : 0.02) * (Step / Fine);
            Settle(ref snap.pitch, ref snapV.pitch);
            Settle(ref snap.roll, ref snapV.roll);
            Settle(ref snap.yaw, ref snapV.yaw);
            var s = t - turnOver;
            double l = input.hurtL, r = input.hurtR;
            for (var k = 0; k < FaceKey.Count; k++)
            {
                // One side of the face is always a hair ahead of the other.
                var side = k == FaceKey.bl || k == FaceKey.el || k == FaceKey.tl ? 1 : k == FaceKey.br || k == FaceKey.er || k == FaceKey.tr ? -1 : 0;
                var go = s > wait + FaceLists.Late[k] + (side == -lead ? 0.028 : 0) + (k == FaceKey.gone ? 0.3 : 0);
                double w0 = go ? want.v[k] : was.v[k], b0 = go ? below.v[k] : wasBelow.v[k];
                if (level >= shows[k]) shows[k] = level;
                else shows[k] += (level - shows[k]) * (Step / FaceLists.Linger[k]);
                var push = FaceLists.Swells[k] != 0 ? 1 + swell : 1;
                var to = b0 + (w0 - b0) * (go ? shows[k] : showed[k]) * push;
                if (k == FaceKey.gx) to = Clamp(to + (look * 0.9 + glanceX) * still * (Abs(want.gx) > 0.5 ? 0.3 : 1), -1.1, 1.1);
                if (k == FaceKey.gy) to = Clamp(to + (input.lookY * 0.9 + glanceY) * still * (Abs(want.gy) > 0.5 ? 0.3 : 1), -1.1, 1.1);
                if (mood == "eyeRoll" && s < 0.85)
                {
                    // All the way round the top, not straight to it.
                    if (k == FaceKey.gx) to = -Cos(Pi * s / 0.85) * lead;
                    if (k == FaceKey.gy) to = Sin(Pi * s / 0.85) * 1.1;
                }
                // The head goes a little way after the eyes, and the chin dips on the way over.
                if (k == FaceKey.yaw) to += (mood == "calm" && saying == null ? 0.02 : 0.11) * glanceX * still;
                if (k == FaceKey.pitch) to += (0.035 * Abs(glanceX) - 0.07 * glanceY) * still;
                if (still != 0 && (l != 0 || r != 0))
                    switch (k)
                    {
                        case FaceKey.el: to *= 1 - 0.75 * l; break;
                        case FaceKey.er: to *= 1 - 0.75 * r; break;
                        case FaceKey.bl: to -= 0.5 * l; break;
                        case FaceKey.br: to -= 0.5 * r; break;
                        case FaceKey.puffL: to += 0.6 * l; break;
                        case FaceKey.puffR: to += 0.6 * r; break;
                        case FaceKey.slant: to += 0.9 * (r - l); break; // the hurt corner hangs
                    }
                for (var i = 0; i < hits.Count; i++)
                {
                    var h = hits[i];
                    var a = (t - h.from) / h.len;
                    if (a > 0 && a < 1 && h.c.Has(k)) to += h.c.v[k] * Square(Sin(Pi * a)) * 1.35;
                }
                double w = FaceLists.QuickW[k], z = FaceLists.QuickBounce[k], ease = FaceLists.QuickEase[k];
                // Two steps: the aim itself is eased, so nothing ever starts with a jerk.
                mid.v[k] += (to - mid.v[k]) * (Step / (ease + Step));
                v[k] += (w * w * (mid.v[k] - now.v[k]) - 2 * z * w * v[k]) * Step;
                now.v[k] += v[k] * Step;
            }
            var left = 0;
            for (var i = 0; i < hits.Count; i++) if (t < hits[i].from + hits[i].len) hits[left++] = hits[i];
            if (left < hits.Count) hits.RemoveRange(left, hits.Count - left);
        }
        void Settle(ref double at, ref double speed)
        {
            speed += (-SnapW * SnapW * at - 2 * SnapBounce * SnapW * speed) * Step;
            at += speed * Step;
        }

        /// The face `dt` seconds later. The same object every time: read it before the next call.
        public FaceFrame Update(double dt, FaceCue input)
        {
            owed = Min(owed + dt, 0.1);
            for (; owed >= Step; owed -= Step) Tick(input);
            var o = frame;
            o.Copy(now);
            (o.shake, o.t, o.talk) = (shock, t, talk);
            var at = input.at;
            var L = input.lips;
            var on = L != null && mood != "out" && at > -Lead && at < L.n / 100.0;
            if (L != lastLips) into = 0;
            lastLips = L;
            into += dt;
            // A line that starts with no warning (or has just been worked out) is joined over a few pictures.
            var join = at <= 0 ? 1 : 1 - Exp(-dt * (30 + 900 * Max(0, into - 0.05)));
            var rough = mood == "out" ? 0 : input.rough;
            // The mouth is in place for the first sound before it is heard, not on it.
            var ready = Clamp((at + Lead) / Lead);
            for (var k = 0; k < MouthKey.Count; k++)
            {
                var to = on ? FaceMouth.Read(L.sounds[k], Max(0, at)) * ready * ready * (3 - 2 * ready) : 0;
                // The track is already smooth and already on time: only the end of a cut-off line needs easing.
                if (on) lip.v[k] += (to - lip.v[k]) * join;
                else if (rough != 0)
                {
                    var guess = k == MouthKey.jaw ? 0.75 * rough : k == MouthKey.open ? 0.85 * rough : k == MouthKey.loud ? rough : 0;
                    lip.v[k] += (guess - lip.v[k]) * (1 - Exp(-dt * 40));
                }
                else lip.v[k] *= Exp(-dt * 18);
            }
            lip.v.CopyTo(said.v, 0);
            var own = FaceActing.MannerOf(mood);
            var how = own >= 0 ? own : FaceActing.MannerOf(under);
            for (var m = 0; m < manner.Length; m++)
            {
                var to = m == how && mood != "out" ? Clamp(own >= 0 ? input.level * 1.2 : 0.6) : 0;
                manner[m] += (to - manner[m]) * (1 - Exp(-dt * 9));
                if (manner[m] > 0.02) FaceActing.SayAs(said, o, m, manner[m] * talk, t);
            }
            // Eyes turned aside show their whites: that is how anybody can tell where they are looking.
            var aside = mood == "out" ? 0 : Clamp((Hypot(o.gx, o.gy) - 0.22) / 0.4);
            o.white = Max(o.white, 0.8 * aside * aside * (3 - 2 * aside));
            // A blink: quick down, shut for a moment, slower up. Slower altogether when drunk or worn out.
            var b = (t - blinkFrom) / slow;
            var shut = mood == "out" || b < 0 || b > 0.27 ? 0
                : b < 0.06 ? Square(Sin(b / 0.06 * (Pi / 2)))
                : b < 0.09 ? 1
                : Square(Cos((b - 0.09) / 0.18 * (Pi / 2)));
            o.el *= 1 - shut;
            o.er *= 1 - shut;
            o.bl -= 0.18 * shut;
            o.br -= 0.18 * shut;
            o.st -= 0.008 * shut;
            o.pitch += snap.pitch;
            o.roll += snap.roll;
            o.yaw += snap.yaw;
            // The dead and the unconscious are quite still.
            if (mood == "out") return o;
            // Never quite still, never in a loop.
            o.yaw += 0.016 * Sin(t * 0.83 + seed) + 0.006 * Sin(t * 1.71) + 0.02 * talk * Sin(t * 2.63);
            o.pitch += 0.011 * Sin(t * 1.13 + seed) + 0.012 * talk * Sin(t * 3.37) - 0.035 * lip.jaw;
            o.roll += 0.012 * Sin(t * 0.67 + 2 * seed) + 0.016 * talk * Sin(t * 1.93);
            o.st += 0.004 * Sin(t * 1.9);
            var tr = o.tremble;
            o.smile += tr * 0.12 * Sin(t * 31) * Sin(t * 5.1);
            o.yaw += tr * 0.008 * Sin(t * 37);
            // The old mood's fidget dies away as the new one's starts, so neither is cut off mid-shake.
            var s = t - turnOver;
            FaceActing.Alive(o, before, held * Clamp(1 - s / 0.22), t + beat, beforeFor + s, OtherWay(before));
            living = input.level * Clamp((s - 0.22) * 3);
            FaceActing.Alive(o, mood, living, t + beat, s, OtherWay(mood));
            swaying += ((under == "drunk" && mood != "drunk" ? 0.6 : 0) - swaying) * (1 - Exp(-dt * 5));
            if (swaying > 0.01) FaceActing.Alive(o, "drunk", swaying, t + beat, t);
            if (shock > 0.01)
            {
                o.roll += shock * 0.04 * Sin(t * 95);
                o.yaw += shock * 0.035 * Sin(t * 81 + 1);
                o.clench = Max(o.clench, shock * 0.7);
                o.gx += shock * 0.3 * Sin(t * 53);
            }
            if (zap > 0.01)
            {
                // 50,000 volts: each eye flutters on its own, the teeth rattle, the cheeks buzz.
                o.el += (0.72 + 0.6 * Sin(t * 43) - o.el) * zap * 0.85;
                o.er += (0.72 + 0.6 * Sin(t * 37 + 2) - o.er) * zap * 0.85;
                o.white = Max(o.white, zap);
                o.pupil += (0.5 - o.pupil) * zap;
                o.bl += zap * (0.9 + 0.5 * Sin(t * 41 + 1));
                o.br += zap * (0.9 + 0.5 * Sin(t * 33));
                o.open += (0.24 + 0.24 * Sin(t * 71) - 0.6 * o.open) * zap;
                o.clench = Max(o.clench, zap);
                o.smile += (-0.25 - o.smile) * zap * 0.8;
                o.wide += 0.3 * zap;
                o.slant += zap * 0.6 * Sin(t * 29);
                o.puffL += zap * 0.4 * Sin(t * 67);
                o.puffR -= zap * 0.4 * Sin(t * 67);
                o.st += zap * 0.035 * Sin(t * 58);
                o.pitch -= 0.12 * zap;
            }
            return o;
        }

        /// Hit just now, pushed along (`x` to their left, `z` forward): the head snaps that way and swings back, the face screws up and squashes,
        /// and then the eyes come up wide: what was THAT?
        public void Flinch(double k, double x = 0, double z = -1)
        {
            snapV.pitch += 5 * k * z;
            snapV.roll -= 5 * k * x;
            snapV.yaw += 3.2 * k * (x != 0 ? x : Rnd() < 0.5 ? 0.6 : -0.6);
            v[FaceKey.st] -= 2.1 * k;
            foreach (var knock in FaceLists.Knocks[FaceActing.Pin.flinch ?? (int)Floor(Rnd() * FaceLists.Knocks.Length)])
            {
                var c = new FacePart();
                for (var q = 0; q < c.v.Length; q++) c.v[q] = knock.c.v[q] * k;
                hits.Add(new Hit { from = t + knock.from, len = knock.len, hurt = true, c = c });
            }
            nextBlink = Max(nextBlink, stare = t + 0.9);
            shock = Max(shock, Min(1, 0.7 * k));
        }

        /// A new call, or the replay wound back: whatever was done to them has not happened.
        public void Forget()
        {
            hits.Clear();
            dazed = shock = zap = swaying = held = 0;
            snap = snapV = default;
        }

        /// Seconds since the last change of mood (for tests).
        public double Since => t - turnOver;
    }
}
