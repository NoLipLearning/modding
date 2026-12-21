// Paid Leave Voice Studio launcher. Build-Voice-Studio.cmd turns this into "Paid Leave Voice Studio.exe"
// with the C# compiler that comes with Windows. It starts studio.py with your VoxCPM2 install, without a
// console window, and the studio opens its own app window. Clicking it again just brings the window back.
using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;

static class Launcher
{
    [STAThread]
    static void Main()
    {
        string here = AppDomain.CurrentDomain.BaseDirectory;
        string repo = Path.GetFullPath(Path.Combine(here, "..", ".."));
        string studio = Path.Combine(repo, "tools", "voice-studio", "studio.py");
        string vox = Environment.GetEnvironmentVariable("PD_VOX");
        if (string.IsNullOrEmpty(vox)) vox = @"D:\PaidLeaveVoices\Vox2";
        string py = Path.Combine(vox, "env", "Scripts", "pythonw.exe");
        if (!File.Exists(py)) py = Path.Combine(vox, "env", "Scripts", "python.exe");
        if (!File.Exists(py))
        {
            MessageBox.Show("Cannot find the VoxCPM2 install at\n" + vox + "\n\nIf it moved, set PD_VOX to the new Vox2 folder " +
                "(Start > \"Edit environment variables for your account\"), then try again.", "Paid Leave Voice Studio");
            return;
        }
        if (!File.Exists(studio))
        {
            MessageBox.Show("This program must stay in the game folder (tools\\voice-studio).\nMissing: " + studio,
                "Paid Leave Voice Studio");
            return;
        }
        Run("git", "pull --ff-only --quiet", repo, 20000);  // the latest studio and line list (skipped if offline)
        var p = new ProcessStartInfo(py, "\"" + studio + "\"");
        p.WorkingDirectory = repo;
        p.UseShellExecute = false;
        p.CreateNoWindow = true;
        p.EnvironmentVariables["PYTHONUTF8"] = "1";
        p.EnvironmentVariables["PD_VOX"] = vox;
        Process.Start(p);
    }

    static void Run(string exe, string args, string dir, int ms)
    {
        try
        {
            var p = new ProcessStartInfo(exe, args);
            p.WorkingDirectory = dir;
            p.UseShellExecute = false;
            p.CreateNoWindow = true;
            var proc = Process.Start(p);
            if (!proc.WaitForExit(ms)) proc.Kill();
        }
        catch (Exception) { }
    }
}
