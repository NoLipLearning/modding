// Smoke, flames and thrown water (Billows.cs): solid cartoon lumps, in the three steps of light and the haze of Paint.shader, and with
// its ink line, which the lens draws from the depth. Up to 64 lumps in one go; which one a corner belongs to is in its uv.
Shader "PaidLeave/Billow"
{
    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" "RenderType"="Opaque" "Queue"="Geometry" }
        HLSLINCLUDE
        #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
        // Three rows of where each lies; its colour and what it is (0 smoke, 1 fire, 2 water); its seed, its age, how much a fire lights it.
        float4 _RowX[64], _RowY[64], _RowZ[64], _Tint[64], _More[64];
        struct In { float3 at : POSITION; float3 n : NORMAL; float2 uv : TEXCOORD0; };
        struct Mid { float4 cs : SV_POSITION; float3 ws : TEXCOORD0; float3 n : TEXCOORD1; float4 c : TEXCOORD2; float heat : TEXCOORD3; };
        Mid Put(In i)
        {
            Mid o;
            int k = (int)(i.uv.x + 0.5);
            float4 m = _More[k];
            o.c = _Tint[k];
            o.heat = m.z;
            // Every ball of a cloud swells and shrinks in its own time, so it rolls; a flame ripples upwards.
            float3 p = i.at;
            if (o.c.w < 0.5) p += i.n * 0.055 * sin(m.x + i.uv.y * 2.4 + m.y * 1.6);
            else if (o.c.w < 1.5) p += i.n * 0.035 * sin(i.at.y * 9 - m.y * 9 + m.x);
            float3 x = float3(_RowX[k].x, _RowY[k].x, _RowZ[k].x), y = float3(_RowX[k].y, _RowY[k].y, _RowZ[k].y), z = float3(_RowX[k].z, _RowY[k].z, _RowZ[k].z);
            o.ws = x * p.x + y * p.y + z * p.z + float3(_RowX[k].w, _RowY[k].w, _RowZ[k].w);
            // Right for a lump that is wider than it is high, too.
            o.n = cross(y, z) * i.n.x + cross(z, x) * i.n.y + cross(x, y) * i.n.z;
            o.cs = TransformWorldToHClip(o.ws);
            return o;
        }
        ENDHLSL
        Pass
        {
            Tags { "LightMode"="UniversalForward" }
            Cull Back ZWrite On
            HLSLPROGRAM
            #pragma target 4.5
            #pragma vertex Put
            #pragma fragment Paint
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE
            #pragma multi_compile _ _ADDITIONAL_LIGHTS
            #pragma multi_compile _ _CLUSTER_LIGHT_LOOP
            #pragma multi_compile_fragment _ _ADDITIONAL_LIGHT_SHADOWS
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
                float d = distance(_WorldSpaceCameraPos, i.ws);
                float f = 1 - exp(-_Haze.a * _Haze.a * d * d);
                if (i.c.w > 0.5 && i.c.w < 1.5) return float4(lerp(i.c.rgb, _Haze.rgb, f), 1);
                float3 n = normalize(i.n + float3(0, 1e-9, 0));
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
                float3 lit = i.c.rgb * sum / PI;
                if (i.c.w < 0.5)
                {
                    // Smoke's own faint light (0x2c2e32), and the fire under it in two steps.
                    lit += float3(0.0252, 0.0273, 0.0319);
                    float below = saturate(i.heat) * saturate(0.55 - n.y * 0.6);
                    lit += float3(1, 0.24, 0.03) * (below > 0.45 ? 0.19 : (below > 0.16 ? 0.065 : 0));
                }
                return float4(lerp(lit, _Haze.rgb, f), 1);
            }
            ENDHLSL
        }
        Pass
        {
            Name "DepthOnly" Tags { "LightMode"="DepthOnly" }
            Cull Back ZWrite On ColorMask R
            HLSLPROGRAM
            #pragma target 4.5
            #pragma vertex Put
            #pragma fragment Deep
            float Deep(Mid i) : SV_Target { return i.cs.z; }
            ENDHLSL
        }
    }
}
