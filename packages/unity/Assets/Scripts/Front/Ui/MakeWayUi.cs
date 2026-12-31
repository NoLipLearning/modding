using System;

namespace PaidLeave.Front
{
    public static class MakeWayUi
    {
        /// A co-op call starts under whatever is still on this player's screen: a video, a report, a card.
        public static void MakeWay(bool watching, Action exitVideo, Action hideReview, Action hideCard)
        {
            // The video first: closing it puts the report back.
            if (watching) exitVideo();
            hideReview();
            hideCard();
        }
    }
}
