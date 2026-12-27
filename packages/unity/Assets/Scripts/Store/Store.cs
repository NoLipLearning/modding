using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using System.Threading;

namespace PaidLeave
{
    /// The browser's `localStorage`, as files: one per name, in one folder (bridge/store.ts asks). No Unity types.
    /// A file is never written over. The new one is written beside it, waited for until it is really on the disk, and then
    /// takes its place, while the one before stays as `.old`. So whenever the plug is pulled, a whole file is left.
    /// What was read and written stays in memory, and the disk is used on a thread of its own: the game never waits for it.
    public sealed class Store : IDisposable
    {
        const string End = ".txt", Old = ".old", New = ".new";
        /// Every file ends with this. One without it was cut off, or is full of zeros, as a crash can leave it.
        const char Mark = '\n';
        static readonly UTF8Encoding Strict = new(false, true);

        readonly string folder;
        readonly SortedDictionary<string, string> all = new(StringComparer.Ordinal);
        /// Still to be written, the newest per name; null: to be removed.
        readonly Dictionary<string, string> going = new();
        readonly FileStream mine;
        readonly Thread writer;
        bool writing, closing;

        /// What went wrong with the disk last, or null. The game plays on; it tries again every two seconds.
        public string Trouble { get; private set; }
        /// Another copy of the game has this folder: this one reads it, and keeps what it writes to itself.
        public bool Shared => mine == null;
        public string Folder => folder;

        public Store(string folder)
        {
            this.folder = folder;
            try
            {
                Directory.CreateDirectory(folder);
                mine = new FileStream(Path.Combine(folder, "in-use"), FileMode.OpenOrCreate, FileAccess.ReadWrite, FileShare.None);
            }
            catch (Exception e) when (e is IOException || e is UnauthorizedAccessException) { Trouble = e.Message; }
            try
            {
                foreach (var f in Directory.GetFiles(folder))
                {
                    if (!f.EndsWith(End) && !f.EndsWith(End + Old)) continue;
                    var at = f.EndsWith(Old) ? f.Substring(0, f.Length - Old.Length) : f;
                    var name = Uri.UnescapeDataString(Path.GetFileName(at.Substring(0, at.Length - End.Length)));
                    if (!all.ContainsKey(name) && (Read(at) ?? Read(at + Old)) is string s) all[name] = s;
                }
            }
            catch (Exception e) when (e is IOException || e is UnauthorizedAccessException) { Trouble = e.Message; }
            if (mine == null) return;
            writer = new Thread(Write) { IsBackground = true, Name = "saves" };
            writer.Start();
        }

        public string Get(string name) => all.TryGetValue(name, out var s) ? s : null;
        public int Count => all.Count;
        public string Name(int i) => i >= 0 && i < all.Count ? all.Keys.ElementAt(i) : null;

        public void Set(string name, string text)
        {
            if (Get(name) == text) return;
            all[name] = text;
            Go(name, text);
        }
        public void Remove(string name)
        {
            if (all.Remove(name)) Go(name, null);
        }
        void Go(string name, string text)
        {
            if (mine == null) return;
            lock (going)
            {
                going[name] = text;
                Monitor.PulseAll(going);
            }
        }

        /// Waits until everything is on the disk. False when it did not get there in time.
        public bool Flush(int ms = 3000)
        {
            var until = DateTime.UtcNow.AddMilliseconds(ms);
            lock (going)
            {
                while (writer != null && (going.Count > 0 || writing))
                {
                    var left = (int)(until - DateTime.UtcNow).TotalMilliseconds;
                    if (left <= 0) return false;
                    Monitor.Wait(going, left);
                }
            }
            return true;
        }

        public void Dispose()
        {
            Flush();
            lock (going)
            {
                closing = true;
                Monitor.PulseAll(going);
            }
            writer?.Join(1000);
            mine?.Dispose();
        }

        // ---- The disk ----
        void Write()
        {
            for (;;)
            {
                string name, text;
                lock (going)
                {
                    while (going.Count == 0 && !closing) Monitor.Wait(going);
                    if (closing) return;
                    name = going.Keys.First();
                    text = going[name];
                    going.Remove(name);
                    writing = true;
                }
                string wrong = null;
                try { Put(PathOf(name), text); }
                catch (Exception e) when (e is IOException || e is UnauthorizedAccessException) { wrong = e.Message; }
                lock (going)
                {
                    writing = false;
                    Trouble = wrong;
                    // Full, or something else has the file open: once more in a moment, unless there is a newer one by then.
                    if (wrong != null && !going.ContainsKey(name)) going[name] = text;
                    Monitor.PulseAll(going);
                    if (wrong != null && !closing) Monitor.Wait(going, 2000);
                }
            }
        }

        static void Put(string at, string text)
        {
            if (text == null)
            {
                // The one before goes first, or it would come back.
                File.Delete(at + Old);
                File.Delete(at);
                return;
            }
            using (var f = new FileStream(at + New, FileMode.Create, FileAccess.Write, FileShare.None))
            {
                var bytes = Strict.GetBytes(text + Mark);
                f.Write(bytes, 0, bytes.Length);
                f.Flush(true);
            }
            // A file that is broken must not push out the good one before it.
            if (Read(at) == null) File.Delete(at);
            if (File.Exists(at)) File.Replace(at + New, at, at + Old);
            else File.Move(at + New, at);
        }

        /// What is in a file, or null when it is not there or not whole.
        static string Read(string at)
        {
            try
            {
                var s = Strict.GetString(File.ReadAllBytes(at));
                return s.Length > 0 && s[s.Length - 1] == Mark && s.IndexOf('\0') < 0 ? s.Substring(0, s.Length - 1) : null;
            }
            catch (Exception e) when (e is IOException || e is UnauthorizedAccessException || e is ArgumentException) { return null; }
        }

        /// Capitals are written as numbers: `A` and `a` are the same file on a Mac and on Windows.
        string PathOf(string name)
        {
            var s = new StringBuilder();
            foreach (var b in Encoding.UTF8.GetBytes(name))
                if (b >= 'a' && b <= 'z' || b >= '0' && b <= '9' || b == '-' || b == '_' || b == '.') s.Append((char)b);
                else s.Append('%').Append(b.ToString("X2"));
            return Path.Combine(folder, s + End);
        }
    }
}
