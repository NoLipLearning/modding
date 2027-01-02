// Water on the ground (WaterUnity.cs): one smooth wet film, see-through so the road shows, in the three steps of light and the haze of Paint.shader, cut to a round lumpy
// edge by how deep it is there (water/waterSurface.ts).
Shader "PaidLeave/Water"
{
    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" "RenderType"="Transparent" "Queue"="Transparent-100" }
        HLSLINCLUDE
        #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
        CBUFFER_START(UnityPerMaterial)
            float4 _Colour;
            float _Cells;
        CBUFFER_END
        Texture2D _PdDepths; // how deep each cell is, one number a cell
        SamplerState sampler_PdDepths;
        struct In { float3 at : POSITION; float3 n : NORMAL; float2 uv : TEXCOORD0; };
        struct Mid { float4 cs : SV_POSITION; float3 ws : TEXCOORD0; float3 n : TEXCOORD1; float2 cell : TEXCOORD2; };
        // As in More.hlsl: a smooth curve through 4 x 4 cells in four reads.
        float Depth(float2 p, float n)
        {
            float2 i = floor(p - 0.5) + 0.5, f = p - i, g = 1 - f;
            float2 a = g * g * g / 6, b = (4 - 6 * f * f + 3 * f * f * f) / 6, c = (4 - 6 * g * g + 3 * g * g * g) / 6, d = f * f * f / 6;
            float2 lo = (i - 1 + b / (a + b)) / n, hi = (i + 1 + d / (c + d)) / n, k = c + d;
            return lerp(
                lerp(_PdDepths.SampleLevel(sampler_PdDepths, lo, 0).r, _PdDepths.SampleLevel(sampler_PdDepths, float2(hi.x, lo.y), 0).r, k.x),
                lerp(_PdDepths.SampleLevel(sampler_PdDepths, float2(lo.x, hi.y), 0).r, _PdDepths.SampleLevel(sampler_PdDepths, hi, 0).r, k.x), k.y);
        }
        // How much of it there is: nothing at the edge, all of it a little way in.
        float Cut(float2 cell)
        {
            float lobes = 1 + 0.22 * sin(cell.x * 1.9 + sin(cell.y * 1.3)) + 0.22 * sin(cell.y * 2.1 + sin(cell.x * 1.1));
            float deep = Depth(cell, _Cells) - 0.0042 * lobes;
            clip(deep);
            return smoothstep(0, 0.0035, deep);
        }
        Mid Put(In i)
        {
            Mid o;
            o.ws = TransformObjectToWorld(i.at);
            o.cs = TransformWorldToHClip(o.ws);
            // It counts as a hair nearer than what it lies on, as in Paint.shader.
            float3 see = _WorldSpaceCameraPos - o.ws;
            float4 c = TransformWorldToHClip(o.ws + see * 2 * (0.0006 + 0.0012 / max(length(see), 0.3)));
            o.cs.z = c.z / c.w * o.cs.w;
            o.n = TransformObjectToWorldNormal(i.n);
            o.cell = i.uv;
            return o;
        }
        ENDHLSL
        Pass
        {
            Tags { "LightMode"="UniversalForward" }
            Cull Back Blend SrcAlpha OneMinusSrcAlpha ZWrite Off
            HLSLPROGRAM
            #pragma target 4.5
            #pragma vertex Put
            #pragma fragment Paint
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE
            #pragma multi_compile _ _ADDITIONAL_LIGHTS
            #pragma multi_compile _ _CLUSTER_LIGHT_LOOP
            #pragma multi_compile_fragment _ _ADDITIONAL_LIGHT_SHADOWS
            #pragma multi_compile_fragment _ _SHADOWS_SOFT _SHADOWS_SOFT_LOW _SHADOWS_SOFT_MEDIUM _SHADOWS_SOFT_HIGH
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"
            float4 _HemiSky, _HemiGround, _Haze, _TorchAt; // as in Paint.shader
            float3 Lamp(Light l, float3 n)
            {
                float x = dot(n, l.direction) * 0.5 + 0.5;
                float s = x < 0.3333 ? 0.0863 : (x < 0.6667 ? 0.549 : 0.8235);
                return l.color * (s * l.distanceAttenuation * l.shadowAttenuation);
            }
            float4 Paint(Mid i) : SV_Target
            {
                float much = Cut(i.cell);
                float d = distance(_WorldSpaceCameraPos, i.ws);
                float f = 1 - exp(-_Haze.a * _Haze.a * d * d);
                float3 n = normalize(i.n);
                float3 sum = lerp(_HemiGround.rgb, _HemiSky.rgb, n.y * 0.5 + 0.5);
                #if defined(_MAIN_LIGHT_SHADOWS) || defined(_MAIN_LIGHT_SHADOWS_CASCADE)
                sum += Lamp(GetMainLight(TransformWorldToShadowCoord(i.ws)), n);
                #else
                sum += Lamp(GetMainLight(), n);
                #endif
                #if defined(_ADDITIONAL_LIGHTS)
                InputData inputData = (InputData)0;
                inputData.positionWS = i.ws;
                inputData.normalizedScreenSpaceUV = GetNormalizedScreenSpaceUV(i.cs);
                uint many = GetAdditionalLightsCount();
                float away = distance(_TorchAt.xyz, i.ws);
                LIGHT_LOOP_BEGIN(many)
                    Light l = GetAdditionalLight(lightIndex, i.ws, half4(1, 1, 1, 1));
                    #if USE_CLUSTER_LIGHT_LOOP
                    // The flashlight, as in Paint.shader.
                    float4 cone = _AdditionalLightsAttenuation[lightIndex];
                    l.distanceAttenuation *= 3 - 2 * saturate(dot(_AdditionalLightsSpotDir[lightIndex].xyz, l.direction) * cone.z + cone.w);
                    float3 gap = _AdditionalLightsPosition[lightIndex].xyz - _TorchAt.xyz;
                    if (dot(gap, gap) < 0.0004) l.distanceAttenuation *= pow(max(away, 0.1), _TorchAt.w);
                    #endif
                    sum += Lamp(l, n);
                LIGHT_LOOP_END
                #endif
                // Looking down you see the wet road, along it the sky.
                float sky = pow(1 - saturate(dot(n, normalize(_WorldSpaceCameraPos - i.ws))), 3);
                float3 c = lerp(_Colour.rgb * 2.2 * sum, _HemiSky.rgb * 0.8, sky) / PI;
                return float4(lerp(c, _Haze.rgb, f), much * lerp(0.34, 0.6, sky));
            }
            ENDHLSL
        }
    }
}
