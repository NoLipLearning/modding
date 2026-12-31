using System;
using System.Collections.Generic;

namespace PaidLeave.Replay
{
    /// Plays a tool's sound by its name ("tool:magOut", "tool:casing:road"; Made/MadeSounds.cs has them), this loud.
    public interface IToolSounds { void Tool(string name, double volume); }

    /// What the cues watch, read once a frame.
    public struct CueState
    {
        /// 0 nothing, 1 pistol, 2 taser, 3 spray.
        public int weapon;
        /// Reload progress 0..1 (0 = not reloading), and seconds left of the taser's cycle.
        public double reload, left;
        /// The pistol's magazine is empty; the spray's guard is up; the taser's arc is showing.
        public bool empty, guard, arc;
        /// Cases that have hit the ground so far, and spent wire pairs lying on it.
        public int landed, lying;
        /// The ground under the officer.
        public string surface;
    }

    /// Turns the state of the tools into their sounds, at the moment each thing is seen to happen (`createToolCues` in client/src/audio/toolSounds.ts).
    public sealed class ToolCues
    {
        readonly IToolSounds sounds;
        CueState? prev;
        bool lockedAtStart;
        public ToolCues(IToolSounds sounds) => this.sounds = sounds;

        /// Forgets the last frame, so the next one makes no sound.
        public void Reset() => prev = null;

        /// Plays whatever changed since the last frame. `quiet` only remembers (a pause, a seek in the video).
        public void Update(CueState s, bool quiet = false)
        {
            var was = prev;
            prev = s;
            if (!(was is CueState p) || quiet) return;
            if (s.weapon != p.weapon) sounds.Tool(s.weapon == 0 ? "tool:holster" : "tool:draw", 0.6);
            if (s.weapon == 1 && p.weapon == 1 && s.empty && !p.empty && s.reload <= 0) sounds.Tool("tool:slideLock", 0.6);
            if (s.reload > 0 && p.reload <= 0) lockedAtStart = p.empty;
            if ((s.weapon == 1 || s.weapon == 2) && s.weapon == p.weapon && s.reload > p.reload)
            {
                // How far into the reload each stage is heard.
                bool Crossed(double mark) => p.reload < mark && s.reload >= mark;
                if (Crossed(s.weapon == 1 ? 0.14 : 0.1)) sounds.Tool("tool:magOut", 0.7);
                if (Crossed(0.66)) sounds.Tool("tool:magIn", 0.7);
                if (Crossed(s.weapon == 1 ? 0.82 : 2) && lockedAtStart) sounds.Tool("tool:slide", 0.7);
            }
            if (s.weapon == 3 && p.weapon == 3 && s.guard != p.guard) sounds.Tool("tool:guard", 0.6);
            if (s.weapon == 2 && s.arc && !p.arc) sounds.Tool("tool:taserArc", 0.5);
            // The cycle clock ticks four times a second while it runs.
            if (s.weapon == 2 && s.left > 0 && p.left > 0 && Math.Floor(s.left * 4) != Math.Floor(p.left * 4)) sounds.Tool("tool:taserTick", 0.4);
            for (var i = p.landed; i < s.landed && i < p.landed + 3; i++) sounds.Tool("tool:casing:" + s.surface, 0.5);
            if (s.lying > p.lying) sounds.Tool("tool:wire", 0.5);
        }
    }

    /// The sounds of your own tools, read off what the hands on screen are doing (client/src/chestCues.ts).
    public sealed class ChestCues
    {
        readonly IChestRig chest;
        readonly ToolCues cues;
        public ChestCues(IChestRig chest, IToolSounds sounds) => (this.chest, cues) = (chest, new ToolCues(sounds));
        /// Call once a frame, after the hands are posed; `s` without `guard`, `arc` and `landed`. `quiet` remembers without playing (pause, seek).
        public void Update(CueState s, bool quiet)
        {
            s.guard = chest.SprayGuard > 0.5;
            s.arc = chest.TaserArc;
            s.landed = chest.PistolLanded;
            cues.Update(s, quiet);
        }
        public void Reset() => cues.Reset();
    }
}
