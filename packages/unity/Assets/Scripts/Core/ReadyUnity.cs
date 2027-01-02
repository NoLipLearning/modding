using System;
using System.IO;
using Unity.Jobs;
using UnityEngine;
using UnityEngine.Experimental.Rendering;

namespace PaidLeave.Core
{
    /// Has the graphics card make what it will need a little at a time from the first picture on, so that the first shot, fire or siren does
    /// not stop the game. Which things those are was written down by a game that was played with `--trace-states=<file>` in a build made with `--development`; that file goes in
    /// packages/unity/states under the name of the computer and its graphics, as `Name` has it. Without one for this computer nothing is done.
    /// `--ready-at-once` makes all of it before the first picture and says how long that took: no list can save more than that.
    /// Never `Shader.WarmupAllShaders`: it crashes Unity with Direct3D 12 now and then. `--cold` leaves it out, to compare.
    public sealed class ReadyUnity : IDisposable
    {
        /// States for each picture.
        const int Some = 8;
        readonly string trace;
        GraphicsStateCollection all;
        JobHandle going;
        bool asked;
        /// What became of it, for the speed test.
        public string Said { get; private set; } = "STATES no list";

        static string Name => $"{Application.platform}-{SystemInfo.graphicsDeviceType}.graphicsstate";

        public ReadyUnity(string trace, bool cold, bool atOnce)
        {
            this.trace = trace;
            if (trace != null)
            {
                // What an earlier game wrote there stays in it.
                all = new GraphicsStateCollection();
                if (File.Exists(trace)) all.LoadFromFile(trace);
                if (!Debug.isDebugBuild || !all.BeginTrace()) Debug.LogWarning("STATES nothing will be written down: this needs a build made with --development, and a graphics card that can do it");
                return;
            }
            var file = Path.Combine(Rules.Files, "states", Name);
            if (cold || !SystemInfo.supportsParallelPSOCreation || !File.Exists(file)) return;
            all = new GraphicsStateCollection();
            if (all.LoadFromFile(file) && all.totalGraphicsStateCount > 0)
            {
                Said = "STATES not all ready yet";
                if (!atOnce) return;
                var from = System.Diagnostics.Stopwatch.StartNew();
                all.WarmUp().Complete();
                Debug.Log(Said = FormattableString.Invariant($"STATES {all.completedWarmupCount} of {all.totalGraphicsStateCount} made at once in {from.Elapsed.TotalMilliseconds:0} ms"));
                Drop();
                return;
            }
            Debug.LogWarning("STATES can't be read: " + file);
            Drop();
        }

        /// Once for each picture.
        public void Turn()
        {
            if (trace != null || all == null || asked && !going.IsCompleted) return;
            if (asked) going.Complete();
            if (all.isWarmedUp || asked && all.completedWarmupCount >= all.totalGraphicsStateCount)
            {
                Debug.Log(Said = $"STATES {all.totalGraphicsStateCount} ready after {Time.realtimeSinceStartup:0.0} s");
                Drop();
                return;
            }
            going = all.WarmUpProgressively(Some);
            asked = true;
        }

        void Drop()
        {
            if (asked) going.Complete();
            if (all) UnityEngine.Object.Destroy(all);
            (all, asked) = (null, false);
        }

        public void Dispose()
        {
            if (trace != null && all)
            {
                all.EndTrace();
                Debug.Log($"STATES {all.totalGraphicsStateCount} of {all.variantCount} variants, {(all.SaveToFile(trace) ? "written to" : "NOT written to")} {trace}");
            }
            Drop();
        }
    }
}
