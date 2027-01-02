namespace PaidLeave.People
{
    // Rig.cs notes its feet for what lies on the ground; faces have nothing to do with that (People/Poses/Underfoot.cs).
    public sealed class Feet { public PaidLeave.Three.Object3D[] knees; public PaidLeave.Three.Object3D hips, neck; }
    public static class Underfoot { public static void Plant(PaidLeave.Three.Object3D root, Feet feet) { } }
    // IPosed.cs names the seat somebody sits in; only their arms need it (People/Poses/SeatRoom.cs).
    public sealed class SeatRoom { public enum Seat { Any, Driver, Beside } }
}
