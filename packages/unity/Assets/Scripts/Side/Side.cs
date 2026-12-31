using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Threading;
using Microsoft.ClearScript;
using Microsoft.ClearScript.JavaScript;
using Microsoft.ClearScript.V8;

namespace PaidLeave
{
    /// The browser game's workers that make bodies ahead, in an engine of their own beside the game, so no picture waits for them
    /// (bridge/side.ts asks, bridge/sideWork.ts does it). JavaScript finds it as `hosts.side`. Knows nothing about Unity.
    public sealed class Side : IDisposable
    {
        readonly BlockingCollection<(int id, string kind, string job)> jobs = new();
        readonly ConcurrentQueue<(int id, string json, byte[] numbers)> done = new();
        readonly ConcurrentDictionary<int, bool> over = new();
        readonly Thread thread;
        volatile V8ScriptEngine engine;
        volatile bool closing;
        byte[] numbers = Array.Empty<byte>();
        /// Kinds of work that C# does itself instead of the second engine: the job, whether anybody still waits for it, and where each finished
        /// thing goes. They have a thread of their own, so neither waits for the other.
        public readonly Dictionary<string, Action<string, Func<bool>, Action<string, byte[]>>> Own = new();
        readonly BlockingCollection<(int id, string kind, string job)> ownJobs = new();
        Thread ownThread;
        /// What went wrong last, if anything did: the game then makes its bodies itself.
        public string Fault { get; private set; } = "";

        /// `code`: generated/side.js. The engine only starts with the first job.
        public Side(string code)
        {
            thread = new Thread(() =>
            {
                try
                {
                    foreach (var (id, kind, job) in jobs.GetConsumingEnumerable())
                    {
                        if (over.ContainsKey(id)) continue;
                        if (engine == null)
                        {
                            engine = new V8ScriptEngine();
                            engine.AddHostObject("back", new Back(this));
                            engine.Execute("side.js", code);
                        }
                        try { ((ScriptObject)engine.Global.GetProperty("side")).InvokeMethod("work", id, kind, job); }
                        catch (Exception e) when (!closing)
                        {
                            Fault = $"{kind}: {e.Message}";
                            done.Enqueue((id, "", null));
                        }
                    }
                }
                catch (Exception e) { if (!closing) Fault = e.Message; }
                finally { engine?.Dispose(); }
            }) { IsBackground = true, Name = "Side", Priority = ThreadPriority.BelowNormal };
            thread.Start();
        }

        public void Ask(int id, string kind, string job)
        {
            if (!Own.ContainsKey(kind)) { jobs.Add((id, kind, job)); return; }
            ownJobs.Add((id, kind, job));
            if (ownThread != null) return;
            ownThread = new Thread(DoOwn) { IsBackground = true, Name = "Side (C#)", Priority = ThreadPriority.BelowNormal };
            ownThread.Start();
        }
        void DoOwn()
        {
            foreach (var (id, kind, job) in ownJobs.GetConsumingEnumerable())
            {
                bool Wanted() => !closing && !over.ContainsKey(id);
                if (!Wanted()) continue;
                try { Own[kind](job, Wanted, (json, numbers) => done.Enqueue((id, json, numbers))); }
                catch (Exception e)
                {
                    if (closing) return;
                    Fault = $"{kind}: {e.Message}";
                    done.Enqueue((id, "", null));
                }
            }
        }
        /// Nobody waits for this one any more.
        public void Stop(int id) => over[id] = true;

        /// The next thing that is ready: who asked and a tab, then what it is. Empty: nothing yet; no words after the tab: it went wrong.
        public string Next()
        {
            while (done.TryDequeue(out var d))
            {
                if (over.ContainsKey(d.id)) continue;
                numbers = d.numbers ?? Array.Empty<byte>();
                return $"{d.id}\t{d.json}";
            }
            return "";
        }
        /// How many bytes of numbers belong to it, and the bytes.
        public int Size => numbers.Length;
        public void Fill(ITypedArray<byte> to)
        {
            to.WriteBytes(numbers, 0, (ulong)numbers.Length, 0);
            numbers = Array.Empty<byte>();
        }

        public void Dispose()
        {
            closing = true;
            jobs.CompleteAdding();
            ownJobs.CompleteAdding();
            engine?.Interrupt();
            thread.Join(2000);
            ownThread?.Join(2000);
        }

        /// What the other engine sees of this.
        public sealed class Back
        {
            readonly Side side;
            internal Back(Side side) => this.side = side;
            public bool Wanted(int id) => !side.closing && !side.over.ContainsKey(id);
            public void Done(int id, string json, ITypedArray<byte> numbers) => side.done.Enqueue((id, json, numbers.GetBytes()));
        }
    }
}
