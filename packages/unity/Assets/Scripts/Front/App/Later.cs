using System;
using System.Collections.Generic;

namespace PaidLeave.Front
{
    /// Something that comes once, now or in a while: what a promise is to the old menus. Whoever asks hears it as soon as whoever is
    /// at work is done, also when it was there already.
    sealed class Later<T>
    {
        readonly List<Action<T>> waiting = new List<Action<T>>();
        bool here;
        T what;

        public Later(Action<Action<T>> ask) => ask(Give);
        void Give(T v)
        {
            if (here) return;
            (here, what) = (true, v);
            foreach (var f in waiting) Clock.Soon(() => f(v));
            waiting.Clear();
        }
        public void Then(Action<T> f)
        {
            if (here) Clock.Soon(() => f(what));
            else waiting.Add(f);
        }
    }
}
