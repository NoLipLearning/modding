using System;

namespace Unity.IL2CPP.CompilerServices
{
    /// Unity's own switch for the native build, which it does not give out as part of its API: it looks for it by this very name
    /// (docs.unity3d.com/Manual/il2cpp-runtime-checks.html). Without the check a wrong index writes anywhere at all, so this is only for sums
    /// over lists whose length is known, which the checks outside Unity have run through with the check on.
    enum Option { NullChecks = 1, ArrayBoundsChecks = 2, DivideByZeroChecks = 3 }

    [AttributeUsage(AttributeTargets.Class | AttributeTargets.Struct | AttributeTargets.Method | AttributeTargets.Property, Inherited = false, AllowMultiple = true)]
    sealed class Il2CppSetOptionAttribute : Attribute
    {
        public Option Option { get; }
        public object Value { get; }
        public Il2CppSetOptionAttribute(Option option, object value) => (Option, Value) = (option, value);
    }
}
