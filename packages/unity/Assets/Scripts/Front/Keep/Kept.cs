using System;
using System.Collections.Generic;

namespace PaidLeave.Front
{
    /// The browser's `localStorage`: here Store/Store.cs keeps it as files, under the very same names, so the old menus and these
    /// read each other's saves. Until somebody sets `Get` and the others, only for as long as the game runs.
    public static class Kept
    {
        static readonly Dictionary<string, string> here = new Dictionary<string, string>();
        /// Null: there is none by this name.
        public static Func<string, string> Get = n => here.TryGetValue(n, out var s) ? s : null;
        public static Action<string, string> Set = (n, s) => here[n] = s;
        public static Action<string> Remove = n => here.Remove(n);

        public static void Use(Store store) => (Get, Set, Remove) = (store.Get, store.Set, store.Remove);
        /// Forgets everything that was kept only in here (for the checks).
        public static void Forget() => here.Clear();
    }
}
