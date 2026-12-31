using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.Front
{
    /// What plays behind the menu (ui/backdrop.ts): other officers' cameras, cut together with a burst of static. Where a film will not
    /// play, the 3D behind it shows.
    public sealed class BackdropUi
    {
        public static readonly (string file, string unit, string place)[] Films =
        {
            ("raccoons", "Unit 9", "Hatchery Lane · Church service"),
            ("funeral", "Unit 7", "Sunset Trailer Court · Loss of steak"),
            ("dance", "Unit 3", "The Anchor · Bar fight, ongoing"),
            ("chase", "Unit 12", "Church Road · High-speed pursuit"),
        };
        /// The first opens the night; after that everything once in a random order, and never one twice running.
        public static Func<int> CreateOrder(int count)
        {
            var left = new List<int>();
            var last = -1;
            return () =>
            {
                if (last < 0)
                {
                    left = Enumerable.Range(1, count - 1).ToList();
                    return last = 0;
                }
                if (left.Count == 0) left = Enumerable.Range(0, count).ToList();
                var may = left.Count > 1 || left[0] != last ? left.Where(x => x != last).ToList() : left;
                var next = may[(int)Math.Floor(Clock.Random() * may.Count)];
                left.Remove(next);
                return last = next;
            };
        }

        const double StaticMs = 320;
        readonly bool enabled;
        readonly El root, tag;
        readonly Film[] videos;
        readonly Art snow;
        readonly Func<int> pick = CreateOrder(Films.Length);
        readonly Dictionary<Film, int> queued = new Dictionary<Film, int>();
        bool on;
        int front, failed, snowing;

        /// A film covers the 3D, so that need not be drawn.
        public bool Covering { get; private set; }

        public static BackdropUi Bind(bool enabled) => new BackdropUi(enabled);
        BackdropUi(bool enabled)
        {
            this.enabled = enabled;
            (root, tag) = (Doc.ById("backdrop"), Doc.ById("liveTag"));
            videos = root.QuerySelectorAll("video").Cast<Film>().ToArray();
            snow = (Art)root.QuerySelector("canvas");
            for (var k = 0; k < videos.Length; k++)
            {
                var (v, i) = (videos[k], k);
                v.Muted = true;
                v.On("ended", () => { if (on && i == front) CutTo(1 - i); });
                v.On("error", () =>
                {
                    if (string.IsNullOrEmpty(v.GetAttribute("src"))) return;
                    // One bad file is passed over; when none of them load, it stops asking.
                    if (++failed >= Films.Length)
                    {
                        Uncover();
                        return;
                    }
                    Load(v);
                    if (on && i == front) CutTo(i);
                });
            }
        }

        /// Plays while the menu is up, stops when it is not.
        public void Show(bool next)
        {
            if (next == on) return;
            on = next;
            if (!on || !enabled || failed >= Films.Length)
            {
                Uncover();
                return;
            }
            if (!queued.ContainsKey(videos[front])) Load(videos[front]);
            CutTo(front);
        }

        void Load(Film v)
        {
            queued[v] = pick();
            v.Preload = "auto";
            v.Src = $"./menu/{Films[queued[v]].file}.webm";
        }
        void Uncover()
        {
            Covering = false;
            root.Hidden = tag.Hidden = true;
            foreach (var v in videos) v.Pause();
        }
        void Burst()
        {
            Clock.Clear(snowing);
            var from = Clock.Now;
            snow.ClassList.Add("on");
            void Draw()
            {
                if (Clock.Now - from > StaticMs)
                {
                    Clock.Clear(snowing);
                    snow.ClassList.Remove("on");
                    return;
                }
                var (w, h) = ((int)snow.Width, (int)snow.Height);
                var dots = new byte[w * h * 4];
                var band = Clock.Random() * h;
                for (var i = 0; i < dots.Length; i += 4)
                {
                    var c = Clock.Random() * (Math.Abs(i / 4 / w - band) < 7 ? 255 : 150);
                    dots[i] = dots[i + 1] = dots[i + 2] = (byte)Math.Round(c);
                    dots[i + 3] = 255;
                }
                snow.PutDots(w, h, dots);
            }
            Draw();
            snowing = Clock.SetInterval(Draw, 40);
        }
        /// Cuts to the film that waits in `videos[i]`, and gets the one after it ready.
        void CutTo(int i)
        {
            var v = videos[i];
            v.Play(() =>
            {
                if (!on)
                {
                    v.Pause();
                    return;
                }
                (front, failed) = (i, 0);
                var film = Films[queued[v]];
                root.Hidden = tag.Hidden = false;
                root.Data["film"] = film.file;
                for (var k = 0; k < videos.Length; k++) videos[k].ClassList.Toggle("on", k == i);
                Doc.ById("liveUnit").TextContent = film.unit;
                Doc.ById("livePlace").TextContent = film.place;
                if (Covering) Burst();
                Covering = true;
                var other = videos[1 - i];
                other.Pause();
                Load(other);
            },
            // Refused or broken off: the 3D takes over.
            _ => { if (on) Uncover(); });
        }
    }
}
