using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.GameSound
{
    /// The voice recordings that are read in, as many as fit; the one not used for longest goes first. The actors' own takes have
    /// room of their own, so they never push out the everyday voices. Today's game: audio/workingSet.ts.
    public sealed class ClipCache
    {
        sealed class Held { public string Id; public Clip Clip; public long Bytes; }
        readonly LinkedList<Held> order = new LinkedList<Held>();
        readonly Dictionary<string, LinkedListNode<Held>> by = new Dictionary<string, LinkedListNode<Held>>();
        readonly long[] used = new long[2], limits;
        public ClipCache(long everyday = 48 * 1024 * 1024, long actors = 24 * 1024 * 1024) => limits = new[] { everyday, actors };

        public int Count => by.Count;
        public long Used => used[0] + used[1];
        static int Group(string id) => id.StartsWith("cast/", System.StringComparison.Ordinal) ? 1 : 0;
        public bool Has(string id) => by.ContainsKey(id);
        public Clip Get(string id)
        {
            if (!by.TryGetValue(id, out var n)) return null;
            order.Remove(n);
            order.AddLast(n);
            return n.Value.Clip;
        }
        void Remove(LinkedListNode<Held> n)
        {
            used[Group(n.Value.Id)] -= n.Value.Bytes;
            by.Remove(n.Value.Id);
            order.Remove(n);
        }
        public void Set(string id, Clip clip)
        {
            var group = Group(id);
            var bytes = (long)clip.Length * clip.Channels * 4;
            if (by.TryGetValue(id, out var old)) Remove(old);
            if (bytes > limits[group]) return;
            used[group] += bytes;
            for (var n = order.First; n != null && used[group] > limits[group];)
            {
                var next = n.Next;
                if (Group(n.Value.Id) == group) Remove(n);
                n = next;
            }
            by[id] = order.AddLast(new Held { Id = id, Clip = clip, Bytes = bytes });
        }

        /// What is read first: the orders that get repeated (the ones with more takes), then whatever comes next.
        public static List<string> Startup(IReadOnlyDictionary<string, string> index, int limit = 24) =>
            index.Keys.Where(id => index.ContainsKey(VoiceCast.TakeKey(id, 2))).Concat(index.Keys).Distinct().Take(limit).ToList();
        /// The officer's own lines, then the speakers in turns: one line of each.
        public static List<string> Turns(IEnumerable<string> ids)
        {
            var by = new List<(string who, List<string> ids)>();
            foreach (var id in ids)
            {
                var who = id.Split('/')[0];
                var i = by.FindIndex(l => l.who == who);
                if (i < 0) { i = by.Count; by.Add((who, new List<string>())); }
                by[i].ids.Add(id);
            }
            var list = by.Where(l => l.who == "officer").SelectMany(l => l.ids).ToList();
            by.RemoveAll(l => l.who == "officer");
            for (var i = 0; by.Any(l => i < l.ids.Count); i++) foreach (var l in by) if (i < l.ids.Count) list.Add(l.ids[i]);
            return list;
        }
    }
}
