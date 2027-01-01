using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;

namespace PaidLeave.Replay
{
    /// The calls, levels and lines on this computer, as packages/unity/build/content.mjs lays them down (in Unity: `Rules.Files` + "/content").
    public sealed class GameContent
    {
        public readonly CallBook Book;
        /// One number for the rules and the content, for the co-op server (`RoomUnity`).
        public readonly string Number;

        /// Once, before anything else of the rules is used.
        public GameContent(string folder)
        {
            Sim.Content.Read = path => File.ReadAllText(Path.Combine(folder, path));
            List<string> All(string part) => Directory.GetFiles(Path.Combine(folder, part), "*.json").OrderBy(f => Path.GetFileName(f), StringComparer.Ordinal).Select(File.ReadAllText).ToList();
            Book = CallBook.Read(All("levels"), All("incidents"), All("real"));
            Number = File.ReadAllText(Path.Combine(folder, "rules.txt")).Trim();
        }
    }
}
