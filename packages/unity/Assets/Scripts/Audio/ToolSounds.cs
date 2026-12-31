using System;
using System.Collections.Generic;

namespace PaidLeave.GameSound
{
    /// The small sounds of the tools in your hands. Each has a name, and plays the recording of that name when there is one.
    /// Today's game: audio/toolSounds.ts.
    public sealed class ToolSounds
    {
        /// How a case rings on each ground: length, pitch from and to, loudness.
        static readonly Dictionary<string, (double, double, double, double)> Cases = new Dictionary<string, (double, double, double, double)>
        {
            ["grass"] = (0.03, 2400, 900, 0.03),
            ["road"] = (0.05, 6800, 4200, 0.09),
            ["concrete"] = (0.06, 7400, 4600, 0.1),
            ["gravel"] = (0.04, 5200, 2600, 0.07),
            ["wood"] = (0.05, 3800, 1800, 0.08),
            ["carpet"] = (0.03, 1800, 700, 0.025),
            ["tile"] = (0.07, 8200, 5200, 0.11),
        };
        readonly Engine all;
        Sfx S => all.Sfx;
        public ToolSounds(Engine all) => this.all = all;

        void Play(string name, double loud, V3? at, Action<Node> made)
        {
            S.Note(name);
            var d = S.Out(at);
            if (!all.Samples.Play(name.Replace(':', '_'), d, loud)) made(d);
        }
        /// The recorded reload has the magazine and the slide in it already: the made-up clicks would double it.
        bool Covered => all.Samples.Has("reload");

        /// A tool leaves the belt: cloth and a snap. `at` places a partner's.
        public void Draw(V3? at = null) => Play("tool:draw", 0.6, at, d =>
        {
            S.Hit(d, 0.09, 1800, 600, 0.08, Pass.Band, 1.2);
            S.Hit(d, 0.02, 3600, 2400, 0.1, Pass.High, 1, 0.07);
        });
        public void Holster(V3? at = null) => Play("tool:holster", 0.6, at, d =>
        {
            S.Hit(d, 0.11, 900, 400, 0.08, Pass.Band, 1.2);
            S.Beep(d, 240, 0.04, 0.06, Wave.Triangle, 150, 0.08);
        });
        /// The slide stays back on the last round.
        public void SlideLock() => Play("tool:slideLock", 0.6, null, d => S.Hit(d, 0.025, 4200, 2600, 0.14, Pass.Band, 3));
        public void Slide() => Play("tool:slide", 0.7, null, d =>
        {
            if (Covered) return;
            S.Hit(d, 0.03, 3200, 1800, 0.16, Pass.Band, 2.5);
            S.Beep(d, 520, 0.03, 0.08, Wave.Square, 300, 0.02);
        });
        /// The magazine, or the taser's spent cartridge, comes out; a fresh one clicks home.
        public void MagOut() => Play("tool:magOut", 0.7, null, d => { if (!Covered) S.Beep(d, 900, 0.04, 0.12, Wave.Square); });
        public void MagIn() => Play("tool:magIn", 0.7, null, d => { if (!Covered) S.Beep(d, 600, 0.05, 0.16, Wave.Square); });
        /// A spent case lands.
        public void Casing(string surface, V3? at = null)
        {
            var (dur, f0, f1, loud) = Cases[surface];
            Play("tool:casing:" + surface, 0.5, at, d =>
            {
                S.Hit(d, dur, f0, f1, loud, Pass.Band, 6);
                S.Hit(d, dur * 0.7, f0 * 0.9, f1, loud * 0.5, Pass.Band, 6, 0.09);
            });
        }
        /// The arc snaps across the front of the taser.
        public void TaserArc() => Play("tool:taserArc", 0.5, null, d => { for (var i = 0; i < 3; i++) S.Hit(d, 0.03, 4200, 3000, 0.12, Pass.Band, 5, i * 0.04); });
        /// One tick of the taser's clock.
        public void TaserTick() => Play("tool:taserTick", 0.4, null, d => S.Hit(d, 0.02, 3800, 3000, 0.07, Pass.Band, 6));
        /// Spent wires drop to the ground.
        public void Wire(V3? at = null) => Play("tool:wire", 0.5, at, d => S.Hit(d, 0.12, 5200, 1600, 0.04, Pass.Band, 2));
        /// The spray's thumb guard flips up or down.
        public void Guard() => Play("tool:guard", 0.6, null, d => S.Beep(d, 1400, 0.02, 0.08, Wave.Square, 900));
    }

    /// What the hands on the screen are doing, read once a picture.
    public struct ToolState
    {
        /// 0 nothing, 1 pistol, 2 taser, 3 spray.
        public int weapon;
        /// How far the reload is, 0 to 1; 0: not reloading.
        public double reload;
        /// The pistol's magazine is empty; the spray's guard is up; the taser's arc shows.
        public bool empty, guard, arc;
        /// Seconds left of the taser's cycle.
        public double left;
        /// Cases that have hit the ground so far, and spent pairs of wires that lie on it.
        public int landed, lying;
        /// The ground under the officer.
        public string surface;
    }

    /// Turns the state of the tools into their sounds at the moment each thing is seen to happen: the draw as the hand moves, the
    /// magazine as it seats, the case as it lands. Today: `createToolCues` and chestCues.ts.
    public sealed class ToolCues
    {
        readonly ToolSounds sounds;
        ToolState? before;
        bool lockedAtStart;
        public ToolCues(ToolSounds sounds) => this.sounds = sounds;

        /// Forgets the last picture, so the next one makes no sound.
        public void Reset() => before = null;

        /// `quiet`: only remembers (a pause, a jump in the video). What it played, by name.
        public List<string> Update(ToolState s, bool quiet = false)
        {
            var said = new List<string>();
            var was = before;
            before = s;
            if (!(was is { } p) || quiet) return said;
            void Say(string name, Action play) { said.Add(name); play(); }
            if (s.weapon != p.weapon)
            {
                if (s.weapon == 0) Say("holster", () => sounds.Holster());
                else Say("draw", () => sounds.Draw());
            }
            if (s.weapon == 1 && p.weapon == 1 && s.empty && !p.empty && s.reload <= 0) Say("slideLock", sounds.SlideLock);
            if (s.reload > 0 && p.reload <= 0) lockedAtStart = p.empty;
            if ((s.weapon == 1 || s.weapon == 2) && s.weapon == p.weapon && s.reload > p.reload)
            {
                bool Passed(double mark) => p.reload < mark && s.reload >= mark;
                if (Passed(s.weapon == 1 ? 0.14 : 0.1)) Say("magOut", sounds.MagOut);
                if (Passed(0.66)) Say("magIn", sounds.MagIn);
                if (s.weapon == 1 && Passed(0.82) && lockedAtStart) Say("slide", sounds.Slide);
            }
            if (s.weapon == 3 && p.weapon == 3 && s.guard != p.guard) Say("guard", sounds.Guard);
            if (s.weapon == 2 && s.arc && !p.arc) Say("taserArc", sounds.TaserArc);
            // The clock ticks four times a second while it runs.
            if (s.weapon == 2 && s.left > 0 && p.left > 0 && Math.Floor(s.left * 4) != Math.Floor(p.left * 4)) Say("taserTick", sounds.TaserTick);
            for (var i = p.landed; i < s.landed && i < p.landed + 3; i++) Say("casing", () => sounds.Casing(s.surface));
            if (s.lying > p.lying) Say("wire", () => sounds.Wire());
            return said;
        }
    }
}
