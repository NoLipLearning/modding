using UnityEngine;

namespace PaidLeave
{
    /// The night's own light and haze, handed to the paint (Paint.shader). Also in the editor, so the street looks right there.
    [ExecuteAlways]
    public sealed class Look : MonoBehaviour
    {
        /// Plain light values, already times their strength; haze.w is how thick it is.
        public Vector4 sky, ground, haze;

        void OnEnable()
        {
            Shader.SetGlobalVector("_HemiSky", sky);
            Shader.SetGlobalVector("_HemiGround", ground);
            Shader.SetGlobalVector("_Haze", haze);
        }
        void OnValidate() => OnEnable();
    }
}
