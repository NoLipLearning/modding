using System;

namespace PaidLeave.Front
{
    /// The card over the footage while a share clip renders, and the result line after.
    public sealed class ClipUi
    {
        public sealed class More
        {
            /// "Copy headline", "Share..." (the computer's own way to share) and "Save a picture instead", each only when it is there.
            public Action Copy, Share, Still;
            public string Title;
        }

        /// Copies text to the clipboard; true when it worked. The answer comes a moment later, as the old one's.
        public static void CopyText(string text, Action<bool> then)
        {
            var ok = false;
            try
            {
                if (Doc.Host != null)
                {
                    Doc.Host.Copy(text);
                    ok = true;
                }
            }
            catch (Exception) { /* then it is not copied, and the button says so */ }
            Clock.Soon(() => then(ok));
        }

        readonly El root = Doc.El("div");
        El bar, label;
        Action<Happening> escHandler;
        public ClipUi()
        {
            root.Id = "clipUi";
            root.SetAttribute("role", "status");
            root.Hidden = true;
            Doc.Body.Append(root);
        }
        public bool Visible => !root.Hidden;

        void ClearEsc()
        {
            if (escHandler != null) Doc.Off("keydown", escHandler);
            escHandler = null;
        }
        void OnKey(Action f)
        {
            ClearEsc();
            escHandler = e =>
            {
                if (e.Code != "Escape" && e.Code != "Enter") return;
                e.PreventDefault();
                e.StopPropagation();
                f();
            };
            Doc.On("keydown", escHandler);
        }
        static El Button(string cls, string id, string text, Action press)
        {
            var b = Doc.El("button", cls, text);
            b.Type = "button";
            b.Id = id;
            b.On("click", press);
            return b;
        }

        /// Rendering: a progress bar and Cancel.
        public void Progress(double p, Action onCancel)
        {
            if (bar == null || label == null || !root.Contains(bar))
            {
                var card = Doc.El("div", "clipCard");
                card.Append(Doc.El("div", "eyebrow", "Share clip"), Doc.El("h2", "", "Rendering your clip"));
                var track = Doc.El("div", "clipTrack");
                bar = Doc.El("div", "clipBar");
                track.Append(bar);
                label = Doc.El("div", "clipLabel");
                var cancel = Button("btn2", "clipCancel", "Cancel", onCancel);
                card.Append(track, label, cancel);
                root.ReplaceChildren(card);
                OnKey(onCancel);
                cancel.Focus();
            }
            var pct = Js.Str(Js.Round(Math.Min(1, Math.Max(0, p)) * 100));
            bar.Style["width"] = pct + "%";
            label.TextContent = pct + "% · Esc to cancel";
            root.Hidden = false;
        }
        /// Finished or failed: a message and a way back.
        public void Done(string message, bool ok, Action onClose, More more = null)
        {
            more ??= new More();
            bar = label = null;
            var card = Doc.El("div", "clipCard");
            card.Id = "clipDone";
            card.Data["ok"] = Js.Str(ok);
            card.Append(Doc.El("div", "eyebrow", "Share clip"), Doc.El("h2", "", more.Title ?? (ok ? "Clip saved" : "No clip")));
            card.Append(Doc.El("p", "clipMsg", message));
            var row = Doc.El("div", "actions");
            var back = Button("btn", "clipBack", "Back", onClose);
            row.Append(back);
            if (more.Share != null) row.Prepend(Button("btn", "clipShare", "Share...", more.Share));
            if (more.Still != null) row.Prepend(Button("btn", "clipStill", "Save a picture instead", more.Still));
            if (more.Copy != null) row.Append(Button("btn2", "clipCopy", "Copy headline", more.Copy));
            card.Append(row);
            root.ReplaceChildren(card);
            root.Hidden = false;
            OnKey(onClose);
            back.Focus();
        }
        public void Hide()
        {
            ClearEsc();
            bar = label = null;
            root.Hidden = true;
            root.ReplaceChildren();
        }
    }
}
