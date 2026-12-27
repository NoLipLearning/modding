using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;

namespace PaidLeave
{
    /// The computer's own window to pick a file with, on a Mac and on Windows. Unity has none in a finished game.
    public static class FilePicker
    {
        public static string Downloads() => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), "Downloads");

        /// The path of the file, or null. Waits for the player, so never call it from Unity's own thread.
        public static string Ask() =>
            RuntimeInformation.IsOSPlatform(OSPlatform.OSX) ? Mac() :
            RuntimeInformation.IsOSPlatform(OSPlatform.Windows) ? Windows() : null;

        static string Mac()
        {
            var how = new ProcessStartInfo("/usr/bin/osascript") { RedirectStandardOutput = true, UseShellExecute = false, CreateNoWindow = true };
            foreach (var line in new[] { "activate", "POSIX path of (choose file with prompt \"Pick a save from Paid Leave PD\" of type {\"json\", \"public.json\"})" })
            {
                how.ArgumentList.Add("-e");
                how.ArgumentList.Add(line);
            }
            using var p = Process.Start(how);
            var path = p.StandardOutput.ReadToEnd().Trim();
            p.WaitForExit();
            return p.ExitCode == 0 && path != "" ? path : null;
        }

        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
        struct OpenFileName
        {
            public int size;
            public IntPtr owner, instance;
            public string filter, customFilter;
            public int maxCustomFilter, filterIndex;
            public IntPtr file;
            public int maxFile;
            public string fileTitle;
            public int maxFileTitle;
            public string initialDir, title;
            public int flags;
            public short fileOffset, fileExtension;
            public string defExt;
            public IntPtr custData, hook;
            public string templateName;
            public IntPtr reserved;
            public int reserved2, flagsEx;
        }
        [DllImport("comdlg32.dll", CharSet = CharSet.Unicode, EntryPoint = "GetOpenFileNameW")]
        static extern bool GetOpenFileName(ref OpenFileName how);
        [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();

        static string Windows()
        {
            string path = null;
            // Such a window needs a thread of the old kind.
            var t = new Thread(() =>
            {
                const int room = 2048, thereMustBeOne = 0x1000 | 0x800, stayInThisFolder = 0x8;
                var text = Marshal.AllocHGlobal(room * 2);
                Marshal.WriteInt16(text, 0);
                var how = new OpenFileName
                {
                    size = Marshal.SizeOf<OpenFileName>(), owner = GetForegroundWindow(), filter = "Saves\0*.json\0\0", filterIndex = 1,
                    file = text, maxFile = room, initialDir = Downloads(), title = "Pick a save from Paid Leave PD", flags = thereMustBeOne | stayInThisFolder,
                };
                if (GetOpenFileName(ref how)) path = Marshal.PtrToStringUni(text);
                Marshal.FreeHGlobal(text);
            });
            t.SetApartmentState(ApartmentState.STA);
            t.Start();
            t.Join();
            return path;
        }
    }
}
