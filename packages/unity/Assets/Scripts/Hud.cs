using System.Linq;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UI;

namespace PaidLeave
{
    /// The words over the picture: who is saying what, what you can say, what the job is.
    public sealed class Hud : MonoBehaviour
    {
        public Text Help;
        Text who, words, goals, hint, stamp, end, talk;
        Image dot;
        GameObject title;
        float until, now;
        Font bold, text;

        static Color Rgb(float r, float g, float b, float a = 1) => new(r, g, b, a);

        static RectTransform Box(string name, Transform on, float l, float t, float r, float b)
        {
            var x = new GameObject(name, typeof(RectTransform)).GetComponent<RectTransform>();
            x.SetParent(on, false);
            x.anchorMin = new(l, 1 - b);
            x.anchorMax = new(r, 1 - t);
            x.offsetMin = x.offsetMax = Vector2.zero;
            return x;
        }

        Text Put(string name, Transform on, Font font, int size, Color c, float l, float t, float r, float b, TextAnchor h)
        {
            var x = Box(name, on, l, t, r, b).gameObject.AddComponent<Text>();
            x.font = font;
            x.fontSize = size;
            x.color = c;
            x.alignment = h;
            x.raycastTarget = false;
            x.verticalOverflow = VerticalWrapMode.Overflow;
            foreach (var by in new[] { 1.5f, 2.5f })
            {
                var o = x.gameObject.AddComponent<Outline>();
                o.effectColor = Rgb(0.02f, 0.03f, 0.08f, 0.8f);
                o.effectDistance = new(by, by);
            }
            return x;
        }

        void Awake()
        {
            bold = Resources.Load<Font>("fonts/bold");
            text = Resources.Load<Font>("fonts/text");
            var canvas = gameObject.AddComponent<Canvas>();
            canvas.renderMode = RenderMode.ScreenSpaceOverlay;
            var scale = gameObject.AddComponent<CanvasScaler>();
            scale.uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize;
            scale.referenceResolution = new(1280, 720);
            scale.matchWidthOrHeight = 1;
            var white = Rgb(0.96f, 0.97f, 1);
            var gold = Rgb(1, 0.8f, 0.3f);
            var me = transform;
            // Top left, over the sky: lower down they covered his shoes, his face on the ground and the taser hand.
            who = Put("who", me, bold, 19, gold, 0.055f, 0.06f, 0.5f, 0.095f, TextAnchor.UpperLeft);
            words = Put("words", me, text, 25, white, 0.055f, 0.095f, 0.5f, 0.24f, TextAnchor.UpperLeft);
            goals = Put("goals", me, bold, 19, white, 0.66f, 0.13f, 0.945f, 0.4f, TextAnchor.UpperRight);
            stamp = Put("stamp", me, bold, 19, white, 0.6f, 0.05f, 0.945f, 0.12f, TextAnchor.UpperRight);
            hint = Put("hint", me, bold, 23, gold, 0.25f, 0.62f, 0.75f, 0.68f, TextAnchor.UpperCenter);
            talk = Put("talk", me, bold, 22, white, 0.055f, 0.6f, 0.36f, 0.76f, TextAnchor.UpperLeft);
            end = Put("end", me, bold, 40, white, 0.15f, 0.3f, 0.85f, 0.6f, TextAnchor.MiddleCenter);
            Help = Put("help", me, bold, 19, white, 0.055f, 0.26f, 0.45f, 0.56f, TextAnchor.UpperLeft);
            Help.text = "WASD  walk     Mouse  look     Shift  run\nT  say the marked line     Wheel  pick another\n2  taser     3  put it away     Left mouse  fire\nF (hold)  handcuff     L  flashlight     C  crouch\nTab  hide this     Esc  let go of the mouse";
            var d = Box("dot", me, 0.5f, 0.5f, 0.5f, 0.5f);
            d.sizeDelta = new(4, 4);
            dot = d.gameObject.AddComponent<Image>();
            dot.color = Rgb(1, 0.35f, 0.3f);
            var cover = Box("title", me, 0, 0, 1, 1);
            cover.gameObject.AddComponent<Image>().color = Rgb(0.03f, 0.04f, 0.09f, 0.82f);
            title = cover.gameObject;
            Put("name", cover, bold, 96, Color.white, 0, 0.2f, 1, 0.55f, TextAnchor.MiddleCenter).text = "PAID LEAVE PD";
            Put("sub", cover, text, 28, Color.white, 0, 0.58f, 1, 0.8f, TextAnchor.UpperCenter).text = "Desktop test in Unity: one traffic stop\n\nPress any key";
            title.SetActive(false);
        }

        /// For the film, which has no window: the words go on a sheet of their own.
        public void On(Camera sheet)
        {
            var c = GetComponent<Canvas>();
            c.renderMode = RenderMode.ScreenSpaceCamera;
            c.worldCamera = sheet;
            c.planeDistance = 1;
            foreach (var t in GetComponentsInChildren<Transform>(true)) t.gameObject.layer = 5;
        }

        public void Title(bool on) => title.SetActive(on);
        public void Clear() { until = 0; who.text = words.text = ""; }
        public void Caption(string name, string line, float seconds) { who.text = name.ToUpperInvariant(); words.text = line; until = now + seconds; }

        public void Show(JObject v, int pick)
        {
            var lines = v["lines"].ToArray();
            var at = lines.Length == 0 ? 0 : (pick % lines.Length + lines.Length) % lines.Length;
            Set(talk, string.Join("\n", lines.Select((l, i) => i == at ? $"<color=#ffcc4d>[T] {l["label"]}</color>" : $"<color=#c9d2ea>      {l["label"]}</color>")));
            Set(goals, string.Join("\n", v["goals"].Select(g => ((string)g[1] == "done" ? "DONE  " : (string)g[1] == "failed" ? "MISSED  " : "") + g[0])));
            var t = 2 * 3600 + 14 * 60 + (int)(double)v["t"];
            Set(stamp, $"2026-11-25  {t / 3600:00}:{t / 60 % 60:00}:{t % 60:00}   REC\nUNIT 12");
            Set(hint, (bool)v["cuff"] ? "Hold F to handcuff" : "");
            dot.enabled = (int)v["weapon"] == 2;
        }

        static void Set(Text x, string s) { if (x.text != s) x.text = s; }

        public void Tell(float clock, float endedAt, bool playing)
        {
            now = clock;
            if (clock > until) { Set(who, ""); Set(words, ""); }
            Set(end, endedAt >= 0 ? "Stop over\nPress N for the next driver" : "");
            if (!playing) Help.enabled = false;
        }
    }
}
