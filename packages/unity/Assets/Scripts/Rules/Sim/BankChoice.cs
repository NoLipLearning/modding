namespace PaidLeave.Sim
{
    internal static class BankChoice
    {
        internal static bool Fighting(string state, bool drawn, double hp, bool fallen) =>
            state == "armed" && drawn && hp > 0 && !fallen;

        // Negative indices mean neither teammate saw an officer in that sector.
        internal static int Select(bool leader, int front, int rear) =>
            front < 0 ? rear : rear < 0 || leader ? front : rear;

        internal static bool Front(double frontDistance, double rearDistance) =>
            frontDistance <= rearDistance;
    }
}
