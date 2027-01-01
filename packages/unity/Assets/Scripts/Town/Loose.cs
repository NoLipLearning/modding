using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;

namespace PaidLeave.Town
{
    /// What other systems of the Unity version take over from the plain drawing here; whatever is not set is drawn as it is.
    public static class Loose
    {
        /// A level file by its name, loaded: the police station's rooms are painted from its plan.
        public static Func<string, Level> level;
        /// A piece of furniture that can be knocked: what it is made of goes in here.
        public static Func<Piece, Object3D, Batch> piece;
        /// The small things standing on it.
        public static Func<Piece, Object3D, Batch> onTop;
        /// Something by the road that gives way to a car ("bin", "mailbox", "planter"): what it is made of goes in here.
        public static Func<string, BatchFrame, Object3D, Batch> street;
        /// Rolling fire (Effects/), in place of the lumps here.
        public static Func<string, List<Seat>, FlameBody> fire;
        /// The cars that stand about as part of a place, made by the car models (Cars/Models): put into the group they are given.
        public static Func<CarParams, Object3D, CarView> car;
        /// An ambulance, with its doors on hinges if so asked.
        public static Func<Object3D, bool, CarView> ambulance;
        public static Action<Object3D> gurney;
    }
}
