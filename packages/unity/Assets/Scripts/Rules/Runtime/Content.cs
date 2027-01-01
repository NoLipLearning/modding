using System;
using System.Collections.Generic;

namespace PaidLeave.Sim
{
    /// <summary>The calls, levels and lines in `content/`. The game says how to read a file there.</summary>
    public static class Content
    {
        /// <summary>Gives the text of a file, by its path inside `content/`.</summary>
        public static Func<string, string> Read = path => throw new Exception($"nobody said how to read content/{path}");

        static readonly Dictionary<string, object> read = new Dictionary<string, object>();

        /// <summary>A JSON file as names, lists, text and numbers.</summary>
        public static object Raw(string path)
        {
            lock (read)
            {
                if (!read.TryGetValue(path, out var x)) read[path] = x = Json.Read(Read(path));
                return x;
            }
        }

        public static T Load<T>(string path) => Json.To<T>(Raw(path));
    }
}
