using System;
using System.Collections.Generic;
using System.IO;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.Experimental.Rendering;
using UnityEngine.Video;

namespace PaidLeave
{
    /// The films in the menus: behind the title screen and on the cards of the Real Calls. The page says which ones play and is
    /// left open where they are; here Unity plays them and lays them behind it. build/films.mjs makes files that Unity can play.
    public sealed class FilmsUnity : IDisposable
    {
        static readonly int Film = Shader.PropertyToID("_Film"), At = Shader.PropertyToID("_At"), Seen = Shader.PropertyToID("_Seen"),
            Part = Shader.PropertyToID("_Part"), Light = Shader.PropertyToID("_Light");

        sealed class Roll { public VideoPlayer player; public bool plays, told; }

        readonly MenuSheet sheet;
        readonly Action<int, string> tell;
        readonly GameObject room = new("Films in the menus");
        readonly Dictionary<int, Roll> rolls = new();
        // What the players say comes at any moment; the game hears it when it is its turn.
        readonly Queue<(int, string)> news = new();
        readonly Material lay;
        RenderTexture both;
        string where;
        JArray places = new();

        public FilmsUnity(MenuSheet sheet, Action<int, string> tell, bool rolls = true)
        {
            (this.sheet, this.tell) = (sheet, tell);
            UnityEngine.Object.DontDestroyOnLoad(room);
            var shader = Resources.Load<Shader>("Films");
            if (shader == null || !rolls) return;
            lay = new Material(shader);
            sheet.Rolls = true;
            sheet.Rolling = Rolling;
        }

        void Rolling(string all)
        {
            var gone = new HashSet<int>(rolls.Keys);
            foreach (var f in JArray.Parse(all))
            {
                var id = (int)f["roll"];
                gone.Remove(id);
                if (!rolls.TryGetValue(id, out var r)) rolls[id] = r = Open(id, (string)f["file"]);
                if (r.player == null) continue;
                r.player.isLooping = (bool)f["loop"];
                if (r.player.audioOutputMode == VideoAudioOutputMode.Direct) r.player.SetDirectAudioMute(0, (bool?)f["muted"] ?? true);
                var plays = (bool)f["plays"];
                if (plays == r.plays) continue;
                (r.plays, r.told) = (plays, false);
                if (plays) r.player.Play();
                else r.player.Pause();
            }
            foreach (var id in gone)
            {
                UnityEngine.Object.Destroy(rolls[id].player);
                rolls.Remove(id);
            }
        }

        Roll Open(int id, string file)
        {
            var path = Path.Combine(Rules.Files, file.StartsWith("./") ? file[2..] : file);
            if (!File.Exists(path))
            {
                news.Enqueue((id, "error"));
                return new Roll();
            }
            var p = room.AddComponent<VideoPlayer>();
            p.playOnAwake = false;
            p.source = VideoSource.Url;
            p.url = path;
            p.renderMode = VideoRenderMode.APIOnly;
            // Only the player's own clips have a sound; those of the menus are silent.
            p.audioOutputMode = Path.IsPathRooted(file) ? VideoAudioOutputMode.Direct : VideoAudioOutputMode.None;
            if (p.audioOutputMode == VideoAudioOutputMode.Direct) p.SetDirectAudioMute(0, true);
            p.errorReceived += (_, why) =>
            {
                Debug.LogWarning($"{file}: {why}");
                news.Enqueue((id, "error"));
            };
            p.loopPointReached += _ => { if (!p.isLooping) news.Enqueue((id, "ended")); };
            p.Prepare();
            return new Roll { player = p };
        }

        /// Once a picture: tells the game what became of its films.
        public void Turn()
        {
            foreach (var (id, r) in rolls)
                if (r.plays && !r.told && r.player.isPlaying && r.player.frame >= 0 && r.player.texture != null)
                {
                    r.told = true;
                    news.Enqueue((id, "playing"));
                }
            while (news.TryDequeue(out var n)) tell(n.Item1, n.Item2);
        }

        /// This picture of the page with the films behind it; the picture itself when there is none in it.
        public Texture Under(Texture2D page)
        {
            if (where != sheet.Where) places = JArray.Parse(where = sheet.Where);
            if (places.Count == 0) return page;
            if (both == null || both.width != page.width || both.height != page.height)
            {
                if (both != null) both.Release();
                // Its colours are kept as they are shown, like those of the page.
                both = new RenderTexture(page.width, page.height, 0, RenderTextureFormat.ARGB32, RenderTextureReadWrite.Linear);
            }
            var was = RenderTexture.active;
            RenderTexture.active = both;
            GL.Clear(false, true, Color.clear);
            foreach (var p in places)
            {
                if (!rolls.TryGetValue((int)p[0], out var r) || r.player == null || r.player.texture is not { } film) continue;
                Vector4 Four(int i) => new((float)p[i], (float)p[i + 1], (float)p[i + 2], (float)p[i + 3]);
                var at = Four(1);
                // As large as it takes to fill its place, from the middle: `object-fit: cover`.
                var wide = film.width / (float)film.height / (at.z * page.width / (at.w * page.height));
                lay.SetVector(Part, wide > 1 ? new Vector4(1 / wide, 1) : new Vector4(1, wide));
                lay.SetVector(At, at);
                lay.SetVector(Seen, Four(5));
                // A film that Unity turns into light when it is read has to be turned back.
                lay.SetFloat(Light, QualitySettings.activeColorSpace == ColorSpace.Linear && GraphicsFormatUtility.IsSRGBFormat(film.graphicsFormat) ? 1 : 0);
                lay.SetTexture(Film, film);
                Graphics.Blit(film, both, lay, 0);
            }
            Graphics.Blit(page, both, lay, 1);
            RenderTexture.active = was;
            return both;
        }

        public void Dispose()
        {
            // Stopped first: a film that still plays writes its next picture to the graphics card.
            foreach (var r in rolls.Values) if (r.player != null) r.player.Stop();
            rolls.Clear();
            UnityEngine.Object.Destroy(room);
            if (lay != null) UnityEngine.Object.Destroy(lay);
            if (both == null) return;
            both.Release();
            UnityEngine.Object.Destroy(both);
        }
    }
}
