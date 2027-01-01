using System;
using System.IO;

namespace PaidLeave.Core
{
    /// Unity keeps what the graphics card made for one game (Direct3D 12 pipelines) in a file, and adds to it with every later one. Nothing ever
    /// takes the old ones out. A file that had grown to 26 MB over many versions crashed the game each time it closed, inside Direct3D, and
    /// stayed as it was, so the next one crashed too. Unity has no documented switch for it. So each new build begins without the file, and so does a game that finds it
    /// too large. Unity has read it by the time any C# runs, so this is for the next start. Knows nothing of Unity.
    public static class Prepared
    {
        public const string Name = "dx12_pso_cache_lib.bin", Stamp = "dx12_pso_cache_lib.build";
        /// One build's own is 0.4 MB after the menus.
        public const long Most = 8 << 20;

        /// `folder`: the game's own in Temp. `build`: this build's own number. What was done, for the log; null if nothing had to be.
        public static string Clear(string folder, string build)
        {
            try
            {
                var (file, stamp) = (Path.Combine(folder, Name), Path.Combine(folder, Stamp));
                var here = new FileInfo(file);
                var size = here.Exists ? here.Length : 0;
                var same = File.Exists(stamp) && File.ReadAllText(stamp) == build;
                if (same && size <= Most) return null;
                // Just this one file. Only when it is gone is that written down, or the next start would not try again.
                if (here.Exists) File.Delete(file);
                Directory.CreateDirectory(folder);
                File.WriteAllText(stamp, build);
                return size == 0 ? null : $"PREPARED let go of {size / 1048576.0:0.00} MB of pipelines from {(same ? "this build, it was too much" : "another build")}";
            }
            catch (Exception e) when (e is IOException || e is UnauthorizedAccessException) { return "PREPARED the old pipelines stay for now: " + e.Message; }
        }
    }
}
