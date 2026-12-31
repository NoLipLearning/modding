namespace PaidLeave.Replay
{
    /// What the video remembers, kept with the other saves (Store/Store.cs).
    public sealed class VideoMemoryUnity : IVideoMemory
    {
        readonly Store store;
        public VideoMemoryUnity(Store store) => this.store = store;
        public string Get(string name) => store.Get(name);
        public void Set(string name, string text) => store.Set(name, text);
    }
}
