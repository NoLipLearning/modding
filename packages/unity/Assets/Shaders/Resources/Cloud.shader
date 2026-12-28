// Everything in the air that Flecks.cs moves: dust and smoke with soft lumpy edges, lit in the three steps of everything else,
// sparks that glow by themselves, and drops of blood. It lies in a folder named Resources so that Unity takes it along into the finished game.
Shader "PaidLeave/Cloud"
{
    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" "RenderType"="Transparent" "Queue"="Transparent" }
        Pass
        {
            Tags { "LightMode"="UniversalForward" }
            // The colour comes out already times how thick it is, so a spark (thickness 0) only adds light.
            // The see-through part of the picture marks people for the lens: leave it alone.
            Cull Off ZWrite Off Blend One OneMinusSrcAlpha, Zero One
            HLSLPROGRAM
            #pragma target 4.5
            #pragma vertex Put
            #pragma fragment Paint
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE
            #pragma multi_compile _ _ADDITIONAL_                float3 sum = 0;
                #if defined(_MAIN_LIGHT_SHADOWS) || defined(_MAIN_LIGHT_SHADOWS_CASCADE)
                sum += Lamp(GetMainLight(TransformWorldToShadowCoord(ws)), n);
                #else
                sum += Lamp(GetMainLight(), n);
                #endif
                #if defined(_ADDITIONAL_LIGHTS)
                InputData inputData = (InputData)0;
                inputData.positionWS = ws;
                inputData.normalizedScreenSpaceUV = screen;
                uint many = GetAdditionalLightsCount();
                float away = distance(_TorchAt.xyz, ws);
                LIGHT_LOOP_BEGIN(many)
                    Light l = GetAdditionalLight(lightIndex, ws, half4(1, 1, 1, 1));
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
            #pragma multi_compile _ _CLUSTER_LIGHT_LOOP
            #pragma multi_compile_fragment _ _ADDITIONAL_LIGHT_SHADOWS
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"
            float4 _HemiSky, _HemiGround, _Haze, _TorchAt; // as in Paint.shader
            struct In { float3 at : POSITION; float4 c : COLOR; float4 uv : TEXCOORD0; float before : TEXCOORD1; };
            struct Mid { float4 cs : SV_POSITION; float3 ws : TEXCOORD0; float4 uv : TEXCOORD1; float before : TEXCOORD2; float4 c : COLOR; };
            Mid Put(In i)
            {
                Mid o;
                o.ws = TransformObjectToWorld(i.at);
                o.cs = TransformWorldToHClip(o.ws);
                o.uv = i.uv;
                o.before = i.before;
                o.c = i.c;
                return o;
            }
            float Dice(float2 p) { p = frac(p * float2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return frac((p.x + p.y) * p.x); }
            float Lumps(float2 p)
            {
                float2 i = floor(p), u = frac(p); u = u * u * (3 - 2 * u);
                return lerp(lerp(Dice(i), Dice(i + float2(1, 0)), u.x), lerp(Dice(i + float2(0, 1)), Dice(i + 1), u.x), u.y);
            }
            // Softer steps than on a solid thing: the light goes some way into a cloud.
            float3 Lamp(Light l, float3 n)
            {
                float x = dot(n, l.direction) * 0.5 + 0.5;
                float s = lerp(lerp(0.2, 0.5, smoothstep(0.25, 0.42, x)), 0.8, smoothstep(0.58, 0.75, x));
                return l.color * (s * l.distanceAttenuation * l.shadowAttenuation);
            }
            // Sun, street lamps and the flashlight together.
            float3 Every(float3 ws, float3 n, float2 screen)
            {
                float3 sum = 0;
                #if defined(_MAIN_LIGHT_SHADOWS) || defined(_MAIN_LIGHT_SHADOWS_CASCADE)
                sum += Lamp(GetMainLight(TransformWorldToShadowCoord(ws)), n);
                #else
                sum += Lamp(GetMainLight(), n);
                #endif
                #if defined(_ADDITIONAL_LIGHTS)
                InputData inputData = (InputData)0;
                inputData.positionWS = ws;
                inputData.normalizedScreenSpaceUV = screen;
                uint many = GetAdditionalLightsCount();
                float away = distance(_TorchAt.xyz, ws);
                LIGHT_LOOP_BEGIN(many)
                    Light l = GetAdditionalLight(lightIndex, ws, half4(1, 1, 1, 1));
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
                return sum;
            }
            float4 Paint(Mid i) : SV_Target
            {
                float2 q = i.uv.xy * 2 - 1;
                float far = distance(_WorldSpaceCameraPos, i.ws);
                float f = 1 - exp(-_Haze.a * _Haze.a * far * far);
                float size = i.uv.w;
                if (size < 0)
                {
                    // Round in front, pulled out to a thin tail; the seed says how many times as long as wide it is.
                    float x = (1 - i.uv.x) * 2 * i.uv.z - 1; // from -1 at the tip, 0 in the middle of the round part
                    float w = x < 0 ? sqrt(saturate(1 - x * x)) : pow(saturate(1 - x / max(2 * i.uv.z - 1, 0.01)), 0.7);
                    clip(w - abs(q.y));
                    float3 dx = ddx(i.ws), dy = ddy(i.ws), toEye = normalize(_WorldSpaceCameraPos - i.ws);
                    float3 over = normalize(dx * ddx(i.uv.y) + dy * ddy(i.uv.y) + float3(0, 1e-4, 0));
                    float3 n = normalize(over * q.y * 0.8 + toEye * 0.6);
                    float3 sum = lerp(_HemiGround.rgb, _HemiSky.rgb, n.y * 0.5 + 0.5) + Every(i.ws, n, GetNormalizedScreenSpaceUV(i.cs));
                    // Wet: one hard glint.
                    float glint = step(length(float2(x + 0.15, q.y - 0.35)), 0.24) * 0.35;
                    return float4(lerp((i.c.rgb + glint * float3(1, 0.8, 0.8)) * sum / PI, _Haze.rgb, f), 1);
                }
                if (size <= 0)
                {
                    float k = (1 - q.y * q.y) * smoothstep(0, 0.35, i.uv.x);
                    return float4(i.c.rgb * k * (1 - f), 0);
                }
                // Which way across and up the puff lies in the world: it is turned on the screen, its light is not.
                float3 dx = ddx(i.ws), dy = ddy(i.ws);
                float3 right = normalize(dx * ddx(i.uv.x) + dy * ddy(i.uv.x)), up = normalize(dx * ddx(i.uv.y) + dy * ddy(i.uv.y));
                float2 at = q * 1.7 + i.uv.z * 61;
                float lump = Lumps(at) * 0.65 + Lumps(at * 2.3 + 9) * 0.35;
                float inside = 1 - smoothstep(0.3, 1, length(q) + (lump - 0.5) * 0.75);
                // Not cut off where it meets the wall it came out of, and not a grey sheet right on the lens. (The picture's own
                // depth cannot be asked here: the lens wants it copied only after everything see-through is drawn.)
                float2 screen = GetNormalizedScreenSpaceUV(i.cs);
                float a = inside * i.c.a * saturate(i.before / (size * 0.6)) * smoothstep(0.12, 0.7, i.cs.w);
                clip(a - 0.003);
                // As round as a ball, with the lumps on it.
                float2 b = q * 0.8 + (float2(Lumps(at + float2(0.2, 0)), Lumps(at + float2(0, 0.2))) - Lumps(at)) * -2;
                float3 toEye = normalize(_WorldSpaceCameraPos - i.ws);
                float3 n = normalize(right * b.x + up * b.y + toEye * sqrt(saturate(1 - dot(b, b))) + float3(0, 1e-4, 0));
                float3 sum = lerp(_HemiGround.rgb, _HemiSky.rgb, n.y * 0.5 + 0.5);
                sum += Every(i.ws, n, screen);
                return float4(lerp(i.c.rgb * sum / PI, _Haze.rgb, f) * a, a);
            }
            ENDHLSL
        }
    }
}
