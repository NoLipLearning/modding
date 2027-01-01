using System;

namespace PaidLeave.Three
{
    /// Something that others remember things about (`Beside`).
    public abstract class Remembered
    {
        internal sealed class Note { public object by, what; public Note next; }
        internal Note notes;
    }

    /// What is remembered of a shape, a list or a paint by somebody else, for as long as it is there itself. Kept on the thing, so that both go together
    /// under any garbage collector: the framework's `ConditionalWeakTable` leans on one that understands such pairs, and Unity's is another.
    public sealed class Beside<K, V> where K : Remembered where V : class
    {
        public bool TryGetValue(K of, out V v)
        {
            lock (of)
                for (var n = of.notes; n != null; n = n.next)
                    if (n.by == this) { v = (V)n.what; return true; }
            v = null;
            return false;
        }
        public V Get(K of) => TryGetValue(of, out var v) ? v : null;
        public void Set(K of, V v)
        {
            lock (of)
            {
                for (var n = of.notes; n != null; n = n.next)
                    if (n.by == this) { n.what = v; return; }
                of.notes = new Remembered.Note { by = this, what = v, next = of.notes };
            }
        }
        public V GetValue(K of, Func<K, V> make)
        {
            if (!TryGetValue(of, out var v)) Set(of, v = make(of));
            return v;
        }
        public V GetOrCreateValue(K of) => GetValue(of, _ => Activator.CreateInstance<V>());
    }
}
