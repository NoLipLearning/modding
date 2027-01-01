using System;
using System.Collections.Generic;
using PaidLeave.Sculpting;
using PaidLeave.Three;

namespace PaidLeave.People
{
    using Mesh = PaidLeave.Three.Mesh;

    /// Makes everybody (`IPeople`): whole people, lone limbs, and their shapes ahead of time. Whoever starts the game asks `Poser.On` first and hands
    /// one of these to `Core.Views`; until then nobody is made with it.
    public sealed class PeopleMaker : IPeople
    {
        /// Gives a new body its weight (`Mover` in render/moves.ts); null: they move as before.
        public Func<IMover> weight;
        /// A hole in a hat is cut underneath the bend its wearer's face gives it.
        static PeopleMaker() => LooseCloth.Unbent = FaceBend.Unbent;

        public void Begin(PerspectiveCamera camera, double seed, double t)
        {
            PaidLeave.People.SculptAhead.Deliver();
            FaceRig.LookFrom(camera, (int)seed, t);
        }
        public IPerson Make(Look look, Object3D parent)
        {
            var p = new Person(look, parent);
            p.Poser.mover = weight?.Invoke();
            return p;
        }
        public IReadOnlyList<Mesh> Limb(Look look, IReadOnlyList<(Joint joint, Object3D at)> pivots)
        {
            Object3D On(Joint j)
            {
                foreach (var (joint, at) in pivots) if (joint == j) return at;
                return null;
            }
            return new SculptBody(look, On).meshes;
        }
        public bool Prebuild(Look look) => BodyShapes.Prebuild(look);
        public void SculptAhead(IReadOnlyList<Look> looks) => PaidLeave.People.SculptAhead.Expect(looks);
    }
}
