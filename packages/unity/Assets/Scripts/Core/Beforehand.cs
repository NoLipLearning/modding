using System;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Threading;

namespace PaidLeave.Core
{
    /// C# is only made into what the processor runs when it is first needed: the first order, the first question and the first punch each stopped the
    /// game for a moment (up to 147 ms on the PC), and so did the first word on the radio (70 ms). Here the play, the sound and all of the rules are
    /// made ready beside the game while it starts. Nothing of them is run, but tables that never change may be filled, so only files that know
    /// nothing of Unity may be in here: a table that asks Unity for something from this thread would be broken for good. A native build has nothing to make.
    public static class Beforehand
    {
        /// How many pieces were made ready.
        public static int Made;
        public static bool Done;
        /// How long it took, in seconds.
        public static double Took;
        static Thread busy;

        public static void Begin()
        {
#if !ENABLE_IL2CPP
            if (busy != null) return;
            busy = new Thread(All) { IsBackground = true, Name = "made beforehand", Priority = ThreadPriority.BelowNormal };
            busy.Start();
#endif
        }

        static void All()
        {
            var watch = System.Diagnostics.Stopwatch.StartNew();
            // What a call needs in its first seconds comes first, the many rules after it.
            Those(typeof(Play).Assembly, t => t.Namespace == "PaidLeave.GameSound" || t.Namespace == "PaidLeave.Core" && Outer(t).Name.StartsWith("Play", StringComparison.Ordinal));
            Those(typeof(PaidLeave.Sim.WorldRules).Assembly, t => t.Namespace == "PaidLeave.Sim");
            Those(typeof(Play).Assembly, t => Array.IndexOf(Drawn, t.Namespace) >= 0);
            (Took, Done) = (watch.Elapsed.TotalSeconds, true);
        }
        /// All that draws the play: the first shot, the first wound and the first spray came with theirs (up to 158 ms on the PC).
        static readonly string[] Drawn = { "PaidLeave.Three", "PaidLeave.Views", "PaidLeave.People", "PaidLeave.Items", "PaidLeave.Sculpting", "PaidLeave.Shapes", "PaidLeave.Models", "PaidLeave.Animals", "PaidLeave.CarPaint", "PaidLeave.Town", "PaidLeave.Talk", "PaidLeave.Front" };
        static Type Outer(Type t) { while (t.DeclaringType != null) t = t.DeclaringType; return t; }

        static void Those(Assembly from, Func<Type, bool> wanted)
        {
            const BindingFlags all = BindingFlags.DeclaredOnly | BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.Instance | BindingFlags.Static;
            foreach (var type in from.GetTypes())
            {
                // Also what the compiler made inside a class: its namespace is the class's own.
                if (type.ContainsGenericParameters || type.IsInterface || !wanted(type)) continue;
                foreach (var m in type.GetMethods(all)) Make(m);
                foreach (var m in type.GetConstructors(all)) if (!m.IsStatic) Make(m);
            }
        }

        static void Make(MethodBase m)
        {
            if (m.IsAbstract || m.ContainsGenericParameters || m.GetMethodBody() == null) return;
            // One that can't be made now is made when it is needed, as ever.
            try
            {
                RuntimeHelpers.PrepareMethod(m.MethodHandle);
                // Unity's Mono does it for this.
                m.MethodHandle.GetFunctionPointer();
                Made++;
            }
            catch (Exception) { }
        }
    }
}
