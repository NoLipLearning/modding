namespace PaidLeave.People
{
    // Rig.cs notes its feet for what lies on the ground; faces have nothing to do with that (People/Poses/Underfoot.cs).
    public sealed class Feet { public PaidLeave.Three.Object3D[] knees; public PaidLeave.Three.Object3D hips, neck; }
    public static class Underfoot { public static void Plant(PaidLeave.Three.Object3D root, Feet feet) { } }
}
