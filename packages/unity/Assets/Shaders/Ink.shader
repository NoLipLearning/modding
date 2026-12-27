// Thin ink lines where one thing stands in front of another (from bodycamPass.ts).
Shader "PaidLeave/Ink"
{
    Properties { _Ink ("Ink", Color) = (0.078, 0.102, 0.18, 1) _Thick ("Thick", Float) = 1 }
    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" }
        Pass
        {
            ZTest Always ZWrite Off Cull Off Blend SrcAlpha OneMinusSrcAlpha, Zero One
            HLSLPROGRAM
            #pragma vertex Vert
            #pragma fragment Frag
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.core/Runtime/Utilities/Blit.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/DeclareDepthTexture.hlsl"
            float4 _Ink; float _Thick;
            float Far(float2 uv) { return LinearEyeDepth(SampleSceneDepth(uv), _ZBufferParams); }
            float4 Frag(Varyings i) : SV_Target
            {
                float2 uv = i.texcoord, t = _Thick * max(1, _ScreenParams.y / 1080) / _ScreenParams.xy;
                float c = Far(uv), l = Far(uv - float2(t.x, 0)), r = Far(uv + float2(t.x, 0)), u = Far(uv + float2(0, t.y)), d = Far(uv - float2(0, t.y));
                float zn = min(min(min(c, l), min(r, u)), d);
                float e = max(-(l + r - 2 * c), -(u + d - 2 * c)) / zn;
                return float4(_Ink.rgb, smoothstep(0.07, 0.14, e) * (1 - smoothstep(45, 110, zn)) * 0.85);
            }
            ENDHLSL
        }
    }
}
