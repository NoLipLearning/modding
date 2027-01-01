using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Globalization;
using System.Threading;
using PaidLeave.Sculpting;

namespace PaidLeave.People
{
    /// `clothes`: of these only the clothes, and before anybody else.
    public sealed class ShapeJob { public List<Look> clothes, looks; public bool low; }

    /// Makes shapes beside the game, one job each (a browser's `Worker` with shapeWorker.ts in it).
    public interface IShapeWorker
    {
        /// Gets every part, and null when that was all.
        Action<ShapeAnswer> OnMessage { set; }
        Action OnError { set; }
        void Post(ShapeJob job);
        void Terminate();
        /// Hands on at most so many of the things that are ready, on the caller's thread.
        void Deliver(int most);
    }

    /// The bodies of people who may turn up mid-call, made off the game's own thread, so no picture waits for them (ahead.ts). Ask it from the game's
    /// thread, and call `Deliver` once a picture.
    public static class SculptAhead
    {
        /// Who does the work. Null: nobody can, and a body that is needed is made on the spot.
        public static Func<IShapeWorker> Hire = () => new ShapeThread();

        static IShapeWorker worker;
        /// One broke down: nobody waits for another.
        static bool broken;
        /// Who may turn up later.
        static List<Look> expected = new List<Look>();
        /// Who stands there already, in clothes that are not painted yet, and how fine they were made. They go first.
        static readonly List<(Look look, bool low)> waiting = new List<(Look, bool)>();
        /// Whether the worker is at the clothes of those now.
        static bool painting;
        /// For how long (ms) of the game it has said nothing, and when that was last counted.
        static double silent, countedAt;
        const double TooSilent = 4000;

        static void Over()
        {
            if (worker != null)
            {
                worker.OnMessage = null;
                worker.OnError = null;
                worker.Terminate();
            }
            worker = null;
            painting = false;
        }
        static void StopPainting()
        {
            broken = true;
            expected = new List<Look>();
            waiting.Clear();
            Over();
        }
        static void Next()
        {
            if (worker != null || broken || Hire == null) return;
            waiting.RemoveAll(w => BodyShapes.HasClothes(w.look, w.low));
            // Another quality may be picked while people stand there: theirs stays, so one job for each.
            var low = waiting.Count > 0 ? waiting[0].low : BodyShapes.Low;
            var clothes = new List<Look>();
            foreach (var w in waiting) if (w.low == low) clothes.Add(w.look);
            waiting.RemoveAll(w => w.low == low);
            var looks = clothes.Count > 0 ? new List<Look>() : expected.FindAll(l => !BodyShapes.HasShapes(l));
            if (clothes.Count == 0) expected = looks;
            if (clothes.Count == 0 && looks.Count == 0) return;
            IShapeWorker mine;
            try { mine = worker = Hire(); }
            catch (Exception)
            {
                StopPainting();
                return;
            }
            painting = clothes.Count > 0;
            silent = 0;
            mine.OnMessage = data =>
            {
                silent = 0;
                if (data != null) { BodyShapes.Adopt(data); return; }
                if (worker != mine) return;
                // Made for a quality that is no longer in force: once more.
                if (!painting && low == BodyShapes.Low) expected = expected.FindAll(l => !looks.Contains(l));
                Over();
                Next();
            };
            mine.OnError = () => { if (worker == mine) StopPainting(); };
            try { mine.Post(new ShapeJob { clothes = clothes, looks = looks, low = low }); }
            catch (Exception) { StopPainting(); }
        }

        /// Everything there is to a look, to tell two of them apart.
        static string Same(Look l) => string.Join("|", l.skin.ToString(CultureInfo.InvariantCulture), l.top, l.bottom, l.hair, l.vest, l.gloves, l.strapped, l.barefoot, l.bare, l.old, l.big,
            l.woman, (int)l.outfit, l.outfitName, l.build, l.hat, l.hairdo, (int)l.left, (int)l.right);

        /// Has these people's bodies sculpted on the side, for when they turn up (`sculptAhead`). Where nobody can, or it is not done in time, nothing
        /// changes: a body that is needed is made on the spot.
        public static void Expect(IReadOnlyList<Look> looks)
        {
            if (broken || Hire == null) return;
            // The very same ones as before stay: whether a job is done is told by them.
            var byLook = new Dictionary<string, Look>();
            foreach (var l in expected) byLook[Same(l)] = l;
            var unique = new List<Look>();
            for (var i = 0; i < looks.Count; i++)
            {
                var key = Same(looks[i]);
                if (!byLook.TryGetValue(key, out var l)) byLook[key] = l = looks[i];
                if (!unique.Contains(l)) unique.Add(l);
            }
            foreach (var l in expected) if (!unique.Contains(l)) unique.Add(l);
            // Older looks can be made when they are needed.
            if (unique.Count > 64) unique.RemoveRange(64, unique.Count - 64);
            expected = unique;
            Next();
        }

        /// Somebody walked in whom nobody expected: the parts of their clothes come one after another.
        public static bool Paint(Look look, bool low)
        {
            // Nothing more can come for one whose clothes are all here.
            if (broken || Hire == null || BodyShapes.HasClothes(look, low)) return false;
            var now = BodyShapes.Now();
            // A long stop of the game itself is not the worker's silence.
            silent += Math.Min(100, now - countedAt);
            countedAt = now;
            if (worker != null && silent > TooSilent)
            {
                StopPainting();
                return false;
            }
            var at = waiting.FindIndex(w => w.look == look);
            if (at < 0) waiting.Add((look, low));
            else waiting[at] = (look, low);
            // Those who may turn up later can wait; what is made of them stays.
            if (worker != null && !painting) Over();
            Next();
            return !broken;
        }

        /// Somebody is being made right now.
        public static bool Busy => worker != null;
        /// Once a picture: takes in what has been made. Without this nothing ever arrives.
        public static void Deliver(int most = 1) => worker?.Deliver(most);

        internal static void Reset()
        {
            Over();
            (broken, silent, countedAt) = (false, 0, 0);
            expected = new List<Look>();
            waiting.Clear();
        }
    }

    /// A thread that does one job and is gone.
    public sealed class ShapeThread : IShapeWorker
    {
        public Action<ShapeAnswer> OnMessage { private get; set; }
        public Action OnError { private get; set; }
        readonly ConcurrentQueue<(ShapeAnswer answer, bool failed)> ready = new ConcurrentQueue<(ShapeAnswer, bool)>();
        volatile bool stop;

        public void Post(ShapeJob job)
        {
            // Copies: the game may dress somebody anew meanwhile.
            var own = new ShapeJob { clothes = job.clothes.ConvertAll(BodyShapes.Copy), looks = job.looks.ConvertAll(BodyShapes.Copy), low = job.low };
            new Thread(() => Work(own)) { IsBackground = true, Priority = ThreadPriority.BelowNormal, Name = "bodies" }.Start();
        }
        void Work(ShapeJob job)
        {
            try
            {
                foreach (var a in Make(job))
                {
                    if (stop) return;
                    ready.Enqueue((a, false));
                }
            }
            catch (Exception) { ready.Enqueue((null, true)); }
        }
        /// What the worker file does with a job (shapeWorker.ts): its parts, and null at the end.
        public static IEnumerable<ShapeAnswer> Make(ShapeJob job)
        {
            foreach (var a in BodyShapes.ClothesOf(job.clothes, job.low)) yield return a;
            var sent = new HashSet<string>();
            foreach (var look in job.looks)
                foreach (var a in BodyShapes.ShapesOf(look, job.low))
                    if (sent.Add(a.key + a.tileKey)) yield return a;
            yield return null; // that was all
        }
        public void Terminate() => stop = true;
        public void Deliver(int most)
        {
            for (; most > 0 && !stop && ready.TryDequeue(out var next); most--)
                if (next.failed) OnError?.Invoke();
                else OnMessage?.Invoke(next.answer);
        }
    }
}
