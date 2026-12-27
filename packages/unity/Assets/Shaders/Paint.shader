// Flat colours in three steps of light and the night haze: the same sums as today's browser game.
Shader "PaidLeave/Paint"
{
    Properties
    {
        _BaseColor ("Tint", Color) = (1,1,1,1)
        _BaseMap ("Picture", 2D) = "white" {}
        [HDR] _Glow ("Glow", Color) = (0,0,0,1)
        [Toggle] _Lit ("Lit", Float) = 1
        [Toggle] _Add ("Adds up", Float) = 0
        _Cutoff ("Cut", Float) = 0
        _Cull ("Cull", Float) = 2
        _Src ("Src", Float) = 1
        _Dst ("Dst", Float) = 0
        _ZWrite ("ZWrite", Float) = 1
    }
    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" "RenderType"="Opaque" "Queue"="Geometry" }
        HLSLINCLUDE
        #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
        CBUFFER_START(UnityPerMaterial)
            float4 _BaseColor, _BaseMap_ST, _Glow;
            float _Lit, _Add, _Cutoff;
        CBUFFER_END
        TEXTURE2D(_BaseMap); SAMPLER(sampler_BaseMap);
        struct In { float3 at : POSITION; float3 n : NORMAL; float2 uv : TEXCOORD0; float4 c : COLOR; };
        struct Mid { float4 cs : SV_POSITION; float3 ws : TEXCOORD0; float3 n : TEXCOORD1; float2 uv : TEXCOORD2; float4 c : COLOR; };
        Mid Put(In i)
        {
            Mid o;
            o.ws = TransformObjectToWorld(i.at);
            o.cs = TransformWorldToHClip(o.ws);
            o.n = TransformObjectToWorldNormal(i.n);
            o.uv = i.uv;
            o.c = i.c;
            return o;
        }
        ENDHLSL

        Pass
        {
            Tags { "LightMode"="UniversalForward" }
            Cull [_Cull] Blend [_Src] [_Dst] ZWrite [_ZWrite]
            HLSLPROGRAM
            #pragma target 4.5
            #pragma vertex Put
            #pragma fragment Paint
            #pragma multi_compile _ _ADDITIONAL_LIGHTS
            #pragma multi_compile _ _CLUSTER_LIGHT_LOOP
            #pragma multi_compile_fragment _ _ADDITIONAL_LIGHT_SHADOWS
            #pragma multi_compile_fragment _ _SHADOWS_SOFT _SHADOWS_SOFT_LOW _SHADOWS_SOFT_MEDIUM _SHADOWS_SOFT_HIGH
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"
            float4 _HemiSky, _HemiGround, _Haze; // haze.a: how thick
            float4 _TorchAt;
            float3 Lamp(Light l, float3 n)
            {
                float x = dot(n, l.direction) * 0.5 + 0.5;
                float s = x < 0.3333 ? 0.0863 : (x < 0.6667 ? 0.549 : 0.8235);
                return l.color * (s * l.distanceAttenuation * l.shadowAttenuation);
            }
            float4 Paint(Mid i, bool front : SV_IsFrontFace) : SV_Target
            {
                float4 t = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, i.uv) * _BaseColor;
                clip(t.a - _Cutoff);
                float3 c = t.rgb * i.c.rgb;
                float d = distance(_WorldSpaceCameraPos, i.ws);
                float f = 1 - exp(-_Haze.a * _Haze.a * d * d);
                if (_Lit < 0.5) return float4(_Add > 0.5 ? c * (1 - f) : lerp(c, _Haze.rgb, f), t.a);
                float3 n = normalize(i.n) * (front ? 1 : -1);
                float3 sum = lerp(_HemiGround.rgb, _HemiSky.rgb, n.y * 0.5 + 0.5);
                sum += Lamp(GetMainLight(), n);
                #if defined(_ADDITIONAL_LIGHTS)
                InputData inputData = (InputData)0;
                inputData.positionWS = i.ws;
                inputData.normalizedScreenSpaceUV = GetNormalizedScreenSpaceUV(i.cs);
                uint many = GetAdditionalLightsCount();
                // The flashlight dies away slower than a real lamp, as in today's game.
                float away = distance(_TorchAt.xyz, i.ws);
                LIGHT_LOOP_BEGIN(many)
                    Light l = GetAdditionalLight(lightIndex, i.ws, half4(1, 1, 1, 1));
                    #if USE_CLUSTER_LIGHT_LOOP
                    float3 gap = _AdditionalLightsPosition[lightIndex].xyz - _TorchAt.xyz;
                    if (dot(gap, gap) < 0.0004) l.distanceAttenuation *= pow(max(away, 0.1), 0.75);
                    #endif
                    sum += Lamp(l, n);
                LIGHT_LOOP_END
                #endif
                return float4(lerp(c * sum / PI + _Glow.rgb, _Haze.rgb, f), t.a);
            }
            ENDHLSL
        }
        Pass
        {
            Name "DepthOnly" Tags { "LightMode"="DepthOnly" }
            Cull [_Cull] ColorMask R
            HLSLPROGRAM
            #pragma vertex Put
            #pragma fragment Deep
            float Deep(Mid i) : SV_Target { clip(SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, i.uv).a * _BaseColor.a - _Cutoff); return i.cs.z; }
            ENDHLSL
        }
        Pass
        {
            Name "ShadowCaster" Tags { "LightMode"="ShadowCaster" }
            Cull Off ColorMask 0
            HLSLPROGRAM
            #pragma vertex Cast
            #pragma fragment None
            #pragma multi_compile_vertex _ _CASTING_PUNCTUAL_LIGHT_SHADOW
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Shadows.hlsl"
            float3 _LightDirection, _LightPosition;
            Mid Cast(In i)
            {
                Mid o = Put(i);
                #if _CASTING_PUNCTUAL_LIGHT_SHADOW
                float3 l = normalize(_LightPosition - o.ws);
                #else
                float3 l = _LightDirection;
                #endif
                o.cs = ApplyShadowClamping(TransformWorldToHClip(ApplyShadowBias(o.ws, o.n, l)));
                return o;
            }
            float4 None(Mid i) : SV_Target { return 0; }
            ENDHLSL
        }
    }
}
