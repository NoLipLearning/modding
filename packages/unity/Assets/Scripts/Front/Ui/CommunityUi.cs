using System;
using System.Collections.Generic;

namespace PaidLeave.Front
{
    /// Calls that players made (ui/community.ts), listed under the call list: a good one has a Play button, a broken one says why it was
    /// left out. They never count for rank, bests or the Daily.
    public static class CommunityUi
    {
        /// `calls`: what `checkCallFiles` of the rules says of the files in the calls folder, `{ file, ok, incident }` or
        /// `{ file, ok: false, reason }`, after the good ones went into the catalogue. Null: there is no such folder, and nothing shows.
        public static void Bind(El root, IReadOnlyList<Json> calls, Action<string> play, Action openCallsFolder)
        {
            if (root == null || calls == null) return;
            var list = Doc.El("ul", "communityList");
            foreach (var c in calls)
            {
                var li = Doc.El("li");
                if (c["ok"].IsTrue)
                {
                    var b = Doc.El("button", "btn2", "Play");
                    b.On("click", () => play(c["incident"]["id"].Text));
                    li.Append(b, Doc.El("span", "", $" {c["incident"]["title"].Text}"));
                }
                else li.Append(Doc.El("span", "bad", $"{c["file"].Text}: skipped. {c["reason"].Text}"));
                list.Append(li);
            }
            var open = Doc.El("button", "btn2", "Open the calls folder");
            open.On("click", () => openCallsFolder?.Invoke());
            root.ReplaceChildren(Doc.El("h3", "", "Community calls"), Doc.El("p", "note", calls.Count > 0
                ? "Calls from your calls folder. They are just for fun: no rank, no bests, no Daily."
                : "Drop call files (.json) into your calls folder and restart the game to play them here."), list, open);
            root.Hidden = false;
        }
    }
}
