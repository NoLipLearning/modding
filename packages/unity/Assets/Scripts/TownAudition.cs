#if UNITY_EDITOR
using UnityEngine;

namespace PaidLeave
{
    // Add to a separate object in an empty Play Mode scene with a listener.
    [DisallowMultipleComponent, RequireComponent(typeof(AudioSource))]
    public sealed class TownAudition : MonoBehaviour
    {
        [Tooltip("Folder containing town.json and the browser PCM files")]
        public string folder;
        public string run = "walk";
        public bool useBrowser;
        volatile bool browser;
        AudioClip audition;
        AudioSource speaker;

        void Update() => browser = useBrowser;

        [ContextMenu("Play town comparison")]
        public void Play()
        {
            if (!Application.isPlaying || FindFirstObjectByType<Game>() != null)
            {
                Debug.LogWarning("Use a separate Play Mode scene without the game for the town comparison.");
                return;
            }
            Stop();
            var track = new TownTrack(folder,run);
            browser = useBrowser;
            speaker = GetComponent<AudioSource>();
            if (speaker.clip != null || speaker.isPlaying)
            {
                Debug.LogWarning("Town comparison needs its own empty AudioSource.");
                return;
            }
            audition = AudioClip.Create("Town " + run, track.Length, 1, TownTrack.Rate, true,
                data => track.Read(data,browser));
            speaker.loop = false;
            speaker.spatialBlend = 0;
            speaker.clip = audition;
            speaker.Play();
        }

        void OnDisable() => Stop();

        [ContextMenu("Stop town comparison")]
        public void Stop()
        {
            if (audition == null) return;
            if (speaker != null && speaker.clip == audition)
            {
                speaker.Stop();
                speaker.clip = null;
            }
            Destroy(audition);
            audition = null;
        }
    }
}
#endif
