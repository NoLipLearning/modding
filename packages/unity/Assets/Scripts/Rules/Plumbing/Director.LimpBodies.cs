// From packages/director/src/limpBodies.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class ListAll : ICopy, IListAll
    {
        public ListAll() { }
        public ListAll(ListAll o)
        {
            if (o == null) return;
            body = o.body;
            ragdoll = o.ragdoll;
        }
        public ListAll(IListAll o)
        {
            if (o == null) return;
            body = o.body;
            ragdoll = o.ragdoll;
        }
        public object Copy() => new ListAll(this);
        List<double> IListAll.body { get => body; set => body = value; }
        List<double> IListAll.ragdoll { get => ragdoll; set => ragdoll = value; }
    }
    [OneOf(typeof(ListAll))]
    public interface IListAll : ICopy
    {
        List<double> body { get; set; }
        List<double> ragdoll { get; set; }
    }
}
