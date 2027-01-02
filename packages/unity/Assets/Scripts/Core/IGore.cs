namespace PaidLeave.Core
{
    using IPerson = PaidLeave.People.IPerson;
    using Object3D = PaidLeave.Three.Object3D;
    using SimEvent = PaidLeave.Sim.SimEvent;

    /// Blood, wounds, bullet marks and what flies off, of the live game and of the video (`Gore` in client/src/render/gore.ts).
    public interface IGore
    {
        /// Everything clean again.
        void Reset();
        /// This body comes back as somebody new, so its wounds go.
        void Mend(IPerson h);
        /// What one event of the rules leaves behind, on `h` or round them. `particles` false: only what stays (the video jumps ahead).
        void ApplyEvent(SimEvent e, IPerson h, bool particles = true);
        void Update(double dt);
        /// The video jumped over `dt` seconds: the pools of blood are as wide as if they had been watched.
        void Skip(double dt);
        /// The marks there are to see.
        int Count();
        /// True while first aid plays: the officer's hands are busy.
        bool Aiding();
        /// Blood on the lens of the bodycam, for the lens pass.
        float[] Lens { get; }
    }
}
