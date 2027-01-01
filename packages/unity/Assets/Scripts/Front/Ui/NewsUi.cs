using System;

namespace PaidLeave.Front
{
    /// The fake local-news clipping: masthead, headline, one-line subhead. `h`: what `headlineFor` gives.
    public static class NewsUi
    {
        const string Motto = "All the news that fits the press release";
        /// audio/sfx.ts `sfx.cardSlam` and `sfx.cardStamp`: whoever has the sound puts them here.
        public static Action CardSlam = () => { }, CardStamp = () => { };

        public static El Card(Json h)
        {
            var card = Doc.El("div", "news");
            card.Id = "newsCard";
            card.Data["bucket"] = h["bucket"].Text;
            var mast = Doc.El("div", "newsMast");
            mast.Append(Doc.El("span", "newsPaper", h["paper"].Text), Doc.El("span", "newsMotto", Motto));
            card.Append(mast, Doc.El("div", "newsHead", h["headline"].Text), Doc.El("div", "newsSub", h["sub"].Text));
            // The slam: it drops in, thuds, then a stamp lands.
            card.ClassList.Add("slam");
            card.Append(Doc.El("div", "newsStamp", "FILED"));
            Clock.SetTimeout(() => CardSlam(), 260);
            Clock.SetTimeout(() => CardStamp(), 700);
            return card;
        }
        /// A single quoted headline, for a row of the shift report.
        public static El Line(Json h)
        {
            var d = Doc.El("div", "newsLine", h["headline"].Text);
            d.Data["bucket"] = h["bucket"].Text;
            return d;
        }
    }
}
