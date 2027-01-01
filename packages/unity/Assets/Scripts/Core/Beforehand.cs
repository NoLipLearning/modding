using System;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Threading;

namespace PaidLeave.Core
{
    /// C# is only made into what the processor runs when it is first needed: the first order, the first question and the first punch each stopped the
    /// game for a moment (up to 147 ms on the PC). Here all of the rules are made ready beside the game while it starts. Nothing of them is run,
    /// but tables that never change may be filled: they know nothing of Unity. A native build has nothing to make.
    public static class Beforehand
    {
        /// How many pieces were made ready.
        public static int Made;
        public static bool Done;
        static Thread busy;

        public static void Begin()
        {
#if !ENABLE_IL2CPP
            if (busy != null) return;
            busy = new Thread(Rules) { IsBackground = true, Name = "rules beforehand", Priority = ThreadPriority.BelowNormal };
            busy.Start();
#endif
        }

        static void Rules()
        {
            const BindingFlags all = BindingFlags.DeclaredOnly | BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.Instance | BindingFlags.Static;
            foreach (var type in typeof(PaidLeave.Sim.WorldRules).Assembly.GetTypes())
            {
                // Also what the compiler made inside a class: its namespace is the class's own.
                if (type.ContainsGenericParameters || type.IsInterface || type.Namespace != "PaidLeave.Sim") continue;
                foreach (var m in type.GetMethods(all)) Make(m);
                foreach (var m in type.GetConstructors(all)) if (!m.IsStatic) Make(m);
            }
            Done = true;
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
