namespace PaidLeave.Front
{
    /// The case board, the Real Calls and their sources, and the two co-op buttons beside them.
    public sealed partial class Menus
    {
        partial void BindBoards()
        {
            Press("spikeCoopBtn", () => HostCoop(SpikeStrip));
            Press("swarmCoopBtn", () => HostCoop("data-center"));
            CasesUi.Deps Board(System.Collections.Generic.IReadOnlyList<Json> of, string how) => new CasesUi.Deps
            {
                Cases = of, Save = () => save, Play = id => Start(Json.Object(("mission", id), ("driverMode", how), ("twists", how))), HostCoop = HostCoop,
            };
            var caseBoard = CasesUi.Bind(Doc.ById("caseBoard"), Board(all.Cases, "random"));
            caseBoard.Refresh();
            var realCalls = RealCallsUi.Bind(Doc.ById("realGrid"), Board(all.Real, "asHappened"));
            realCalls.Refresh();
            RealSourcesUi.Show(Doc.ById("devRealSources"), all.Real);
            WhenSaveShows(() =>
            {
                caseBoard.Refresh();
                realCalls.Refresh();
            });
        }
    }
}
