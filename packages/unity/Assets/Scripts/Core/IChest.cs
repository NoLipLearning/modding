namespace PaidLeave.Core
{
    /// The hands and the tool in the bodycam's view, as the video uses them (`ChestRig` in client/src/render/viewmodel.ts). What only the
    /// live game asks for (gestures, punches, the fight for the gun) is on the class itself.
    public interface IChest : PaidLeave.Replay.IChestRig
    {
        /// What they have on, for riot gear seen from inside. Before `Set`.
        void Wearing(System.Collections.Generic.List<string> worn);
        /// The gloved left hand goes to the camera to switch it off. After `Set`.
        void CamOff(double lower, double reach, double press);
        /// The fire hose in both hands (`load`: how hard it fights them), or away with it. After `Set`.
        void Hose(bool held, double load, double t);
        /// The fire extinguisher in both hands; `spraying`: its lever is down. After `Set`.
        void Extinguisher(bool held, bool spraying, double t);
    }
}
