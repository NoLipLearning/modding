using System;
using System.Linq;
using PaidLeave.Front;
using UnityEngine;

namespace PaidLeave.Core
{
    /// The whole screen or a window, as the settings have it (FullScreenUi.cs). Unity keeps how its window was last time, and that wins over what
    /// the build asks for: Eric's Mac stayed in a window. So the game says it itself as it starts.
    public sealed class WindowUnity
    {
        /// How long a change may take before what the screen says counts as the player's own doing (a Mac slides into it).
        const float Settles = 4;
        float asked;

        /// Null for who started the game with a size of their own (`-screen-width`, `-screen-fullscreen`): a test.
        public static WindowUnity Begin()
        {
            if (Application.isEditor || Environment.GetCommandLineArgs().Any(a => a.StartsWith("-screen-") || a == "-batchmode")) return null;
            var w = new WindowUnity();
            if (Screen.fullScreen != FullScreenUi.Wanted) w.Go(FullScreenUi.Wanted);
            return w;
        }
        public void Go(bool full)
        {
            asked = Time.realtimeSinceStartup;
            // What a game may fill: on a Mac with a notch that is less than the display has (3024x1900 of 3024x1964), and more would be squashed into it.
            var (w, h) = (Screen.currentResolution.width, Screen.currentResolution.height);
            if (full) Screen.SetResolution(w, h, FullScreenMode.FullScreenWindow);
            else Screen.SetResolution(w * 4 / 5, h * 4 / 5, FullScreenMode.Windowed);
        }
        /// Once a picture.
        public void Turn()
        {
            if (Screen.fullScreen != FullScreenUi.Wanted && Time.realtimeSinceStartup > asked + Settles) FullScreenUi.Turned(Screen.fullScreen);
        }
    }
}
