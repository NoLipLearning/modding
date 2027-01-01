using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text.RegularExpressions;

namespace PaidLeave.GameSound
{
    /// What kind of space the ears are in.
    public enum Space { Outdoors, Small, Hall }

    /// How a sound reaches the ears: how much of it is left, the low-pass (0: untouched), and where it seems to come from.
    public struct Heard { public double Gain, Cutoff; public V3 At; }

    /// What the sounds have to know of the world that is played in.
    public interface IWorldEars
    {
        /// How a sound at `from` is heard at `ear` (`Hearing.From` works it out for a world that answers `IWalls`).
        Heard Heard(V3 ear, V3 from);
        Space SpaceAt(double x, double z);
    }
    /// A world, as far as sound runs into it.
    public interface IWalls
    {
        /// The tag of the first thing of the level between `a` and `max` metres along `d`; null: nothing, or somebody.
        string Hit(V3 a, V3 d, double max);
        bool DoorOpen(string id);
        /// The way on foot, without its start; null: there is none.
        IReadOnlyList<V3> Path(V3 from, V3 to);
    }

    /// Room acoustics: which space somebody is in, and what a wall or a shut door does to a sound. Today: audio/acoustics.ts.
    public static class Hearing
    {
        /// Rooms with more floor than this (square metres) sound like a hall, or any room named like one.
        const double HallArea = 28;
        static readonly Regex HallName = new Regex("hall|corridor|lobby|warehouse|garage|gym|atrium", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
        public static Space Classify(string roomName, double area) => area >= HallArea || HallName.IsMatch(roomName) ? Space.Hall : Space.Small;

        const double MuffleGain = 0.4, MuffleCutoff = 650;
        /// Farther off than this (metres) nobody works out which doorway a sound came through.
        const double DoorwayReach = 25;
        /// What one corner on the way takes off a sound: a little of its loudness and its top.
        const double CornerGain = 0.85, CornerCutoff = 4200;
        /// Ears and mouths, for checking what stands between two points of the way.
        const double HeadY = 1.45;

        enum Between { Nothing, Wall, Door }
        static Between Look(IWalls w, V3 a, V3 b)
        {
            var d = new V3(b.x - a.x, b.y - a.y, b.z - a.z);
            var dist = V3.Hypot(d.x, d.y, d.z);
            if (dist < 0.5) return Between.Nothing;
            var tag = w.Hit(a, d, dist - 0.05);
            if (tag == null) return Between.Nothing;
            if (tag == "wall") return Between.Wall;
            if (!tag.StartsWith("door:", StringComparison.Ordinal)) return Between.Nothing;
            // The leaf of a door that stands open is in nobody's way: the sound goes round it.
            return w.DoorOpen(tag.Substring(5)) ? Between.Wall : Between.Door;
        }

        /// In the open it is untouched. From another room with a way through, it comes out of the doorway, a little duller for
        /// every corner. With the door shut only the dull part gets through the wall.
        public static Heard From(IWalls w, V3 ear, V3 from)
        {
            if (Look(w, ear, from) == Between.Nothing) return new Heard { Gain = 1, At = from };
            var through = new Heard { Gain = MuffleGain, Cutoff = MuffleCutoff, At = from };
            var straight = V3.FarFlat(from, ear);
            if (straight > DoorwayReach) return through;
            var way = w.Path(from, ear);
            if (way == null) return through;
            var pts = new[] { from }.Concat(way).Select(p => new V3(p.x, HeadY, p.z)).ToArray();
            double far = 0;
            for (var i = 1; i < pts.Length; i++)
            {
                far += V3.FarFlat(pts[i], pts[i - 1]);
                if (Look(w, pts[i - 1], pts[i]) == Between.Door) return through;
            }
            // All the way around the house is no shorter for the ear than the wall itself.
            if (far > straight * 2 + 6) return through;
            // The first point along the way the ears can see: the doorway it comes out of.
            var turn = 1;
            while (turn < pts.Length - 1 && Look(w, ear, pts[turn]) != Between.Nothing) turn++;
            var door = pts[turn];
            var off = V3.FarFlat(door, ear);
            var k = far / (off == 0 ? 1 : off);
            return new Heard
            {
                Gain = Math.Max(MuffleGain * 1.3, Math.Pow(CornerGain, turn)),
                Cutoff = Math.Max(MuffleCutoff * 1.6, CornerCutoff / turn),
                At = new V3(ear.x + (door.x - ear.x) * k, from.y, ear.z + (door.z - ear.z) * k),
            };
        }
    }

    /// Where the ears are, and how each sound gets to them. Every answer is kept for a moment, so one source is only looked at a
    /// few times a second.
    public sealed class Acoustics
    {
        const double Keep = 0.3, SpaceEvery = 0.25;
        readonly Engine all;
        readonly Dictionary<string, (double t, Heard heard)> seen = new Dictionary<string, (double, Heard)>();
        readonly List<Action> following = new List<Action>();
        IWorldEars world;
        double spaceAt = -1;
        public Space Space { get; private set; }
        public V3 Ear { get; private set; } = new V3(0, 1.6, 0);

        public Acoustics(Engine all) => this.all = all;

        /// Keeps a voice that is being said up to date, until what it gives back is called.
        internal Action Follow(Action update) { following.Add(update); return () => following.Remove(update); }

        /// Every picture, with the world and where the camera is.
        public Space Tick(IWorldEars w, V3 pos)
        {
            (world, Ear) = (w, pos);
            var t = all.Wall;
            if (t - spaceAt >= SpaceEvery || t < spaceAt)
            {
                spaceAt = t;
                Space = w.SpaceAt(pos.x, pos.z);
                // Voices still talking: a door that opens, or a step around the corner, is heard mid-sentence.
                for (var i = 0; i < following.Count; i++) following[i]();
            }
            return Space;
        }

        internal Heard At(string key, V3 from)
        {
            if (world == null) return new Heard { Gain = 1, At = from };
            // The place is part of the name: two people of one kind never share an answer.
            key = string.Concat(key, "@", from.x.ToString("F1", CultureInfo.InvariantCulture), ",", from.z.ToString("F1", CultureInfo.InvariantCulture));
            var t = all.Wall;
            if (seen.TryGetValue(key, out var hit) && t - hit.t < Keep) return hit.heard;
            if (seen.Count > 64) seen.Clear();
            var heard = world.Heard(Ear, from);
            seen[key] = (t, heard);
            return heard;
        }

        /// How strongly a shot this far off (metres) rings in the ears: 1 is right beside you.
        internal static double Ring(double dist) => Math.Max(0, Math.Min(1, 1 - dist / 7));
    }
}
