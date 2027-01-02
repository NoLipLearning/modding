using System;
using System.Collections.Generic;
using System.Linq;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

namespace PaidLeave
{
    /// Bug reports that the server has not taken yet, beside the saves: what somebody wrote must not be gone because the server was busy or the
    /// line was down (Eric's seventh report in ten minutes, Jan 2). No Unity types.
    public sealed class Outbox
    {
        const string Name = "ci-reports-waiting";
        /// More than anybody writes in a day without a line.
        const int Most = 100;

        readonly Store store;
        readonly List<JObject> all;

        public Outbox(Store store)
        {
            this.store = store;
            try { all = JArray.Parse(store.Get(Name) ?? "[]").OfType<JObject>().Where(o => o["id"]?.Type == JTokenType.String && o["body"]?.Type == JTokenType.String).ToList(); }
            catch (JsonException) { all = new List<JObject>(); }
        }

        public int Count => all.Count;
        /// Keeps a report, and gives the name it is kept under.
        public string Put(string body)
        {
            if (all.Count >= Most) all.RemoveAt(0);
            var id = Guid.NewGuid().ToString("N");
            all.Add(new JObject { ["id"] = id, ["at"] = DateTime.UtcNow.ToString("yyyy-MM-dd HH:mm") + " UTC", ["body"] = body });
            Save();
            return id;
        }
        /// The server has it, or will never take it.
        public void Done(string id)
        {
            if (all.RemoveAll(o => (string)o["id"] == id) > 0) Save();
        }
        /// The one that has waited longest and that nobody is sending (`busy`), and what to send: it says when it was written.
        public (string id, string body)? Next(Func<string, bool> busy)
        {
            foreach (var o in all)
            {
                var id = (string)o["id"];
                if (busy(id)) continue;
                try
                {
                    // (Not read as dates and written back differently.)
                    var r = JsonConvert.DeserializeObject<JObject>((string)o["body"], new JsonSerializerSettings { DateParseHandling = DateParseHandling.None });
                    if (r["context"] is not JObject c) r["context"] = c = new JObject();
                    c["sentLater"] = "written " + (string)o["at"];
                    return (id, r.ToString(Formatting.None));
                }
                catch (JsonException) { return (id, (string)o["body"]); }
            }
            return null;
        }
        void Save()
        {
            if (all.Count == 0) store.Remove(Name);
            else store.Set(Name, new JArray(all).ToString(Formatting.None));
        }
    }
}
