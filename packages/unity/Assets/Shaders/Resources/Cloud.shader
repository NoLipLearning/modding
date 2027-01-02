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
            #pragma multi_compile _ _ADDITIONAL_LIGHTS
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
                // A puddle lies over the edge of a sidewalk too: nearer to the eye along its own line of sight, so it stays where it is in the picture.
                if (i.uv.w < -3.5) o.cs = TransformWorldToHClip(o.ws + normalize(_WorldSpaceCameraPos - o.ws) * 0.14);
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
            // LIQUID (tools/unity/playcs/march.mjs draws with these very lines: plain arithmetic only, no textures, no Unity.)
            // Something wet that isn't blood. `size`: -2 a piece of a stream, -3 a drop of it, -4 a puddle. `c.a`: how far the stream has come (0..1), or how wet
            // the puddle still is. Gives its colour and how much it hides; `bend`: how the surface leans there, across and along; `shine`: a bright glint.
            float4 Liquid(float size, float2 uv, float seed, float4 c, out float2 bend, out float shine)
            {
                float2 q = float2(uv.x, uv.y * 2 - 1);
                bend = float2(0, 0);
                shine = 0;
                if (size > -2.5)
                {
                    // Threads that run along with the water, and holes the air tears in it on its way.
                    float far = c.a;
                    float wave = (Lumps(float2(q.x * 0.9, seed * 31)) - 0.5) * (0.25 + 0.7 * far);
                    float y = q.y * 2.2 + wave;
                    float thread = Lumps(float2(q.x * 0.55, y * 2.4 + seed * 17)), fine = Lumps(float2(q.x * 1.7, y * 5 + seed * 53));
                    float rim = 0.75 + (thread - 0.5) * (0.35 + 1.5 * far) + (fine - 0.5) * 0.7 * far;
                    float in_ = smoothstep(0, 0.22 + 0.2 * far, rim - abs(y));
                    float torn = lerp(1, smoothstep(0.3, 0.52, thread * 0.55 + fine * 0.45 + 0.28 * (1 - far)), smoothstep(0.15, 0.7, far));
                    float water = in_ * torn;
                    float mist = smoothstep(1, 0.1, abs(q.y)) * 0.16 * far;
                    bend = float2(clamp(y, -1, 1) * 0.8 + (fine - 0.5) * 1.4, (thread - 0.5) * 0.8);
                    shine = water * (smoothstep(0.66, 0.78, fine) * 0.3 + smoothstep(0.13, 0.03, abs(y + 0.3)) * 0.35 * (1 - far));
                    // Light comes through where it is thin.
                    float thin = 1 - saturate((rim - abs(y)) * 1.1);
                    return float4(c.rgb * lerp(0.72, 1.3, thin), saturate(water * lerp(0.92, 0.78, far) + mist));
                }
                if (size > -3.5)
                {
                    q.x = uv.x * 2 - 1;
                    float r = length(q);
                    bend = float2(q.y, q.x) * 0.9;
                    shine = smoothstep(0.3, 0.16, length(q - float2(0.25, 0.35))) * 0.8;
                    // Darker in the middle, and bright along its edge.
                    return float4(c.rgb * lerp(0.7, 1.6, smoothstep(0.3, 0.9, r)), smoothstep(1, 0.8, r) * 0.82);
                }
                q.x = uv.x * 2 - 1;
                // Flat, with fingers it has run out into.
                float turn = Lumps(q * 1.9 + seed * 41) * 0.62 + Lumps(q * 5 + seed * 23) * 0.2;
                float edge = 0.98 - turn * 0.62 - length(q);
                float wet = smoothstep(0, 0.035, edge);
                float2 at = q * 3.2 + seed * 67;
                bend = (float2(Lumps(at + float2(0.25, 0)), Lumps(at + float2(0, 0.25))) - Lumps(at)) * 0.5;
                float side = smoothstep(0.1, 0.02, edge);
                shine = wet * side * 0.03;
                return float4(c.rgb * lerp(0.3, 0.62, side), wet * lerp(0.62, 0.8, side) * c.a);
            }
            // END LIQUID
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
                if (size < -1.5)
                {
                    float2 bend;
                    float shine;
                    float4 wet = Liquid(size, i.uv.xy, i.uv.z, i.c, bend, shine);
                    clip(wet.a - 0.004);
                    float3 toEye = normalize(_WorldSpaceCameraPos - i.ws), px = ddx(i.ws), py = ddy(i.ws), n;
                    float back = 0;
                    if (size < -3.5)
                    {
                        float3 flat_ = normalize(cross(px, py));
                        if (dot(flat_, toEye) < 0) flat_ = -flat_;
                        n = normalize(flat_ + float3(bend.x, 0, bend.y));
                        // The lower one looks over it, the more of the sky lies in it.
                        back = pow(1 - saturate(dot(n, toEye)), 4) * 0.5;
                        shine += smoothstep(0.93, 0.97, dot(reflect(-toEye, n), _MainLightPosition.xyz)) * 0.9;
                    }
                    else
                    {
                        float3 over = normalize(px * ddx(i.uv.y) + py * ddy(i.uv.y) + float3(0, 1e-4, 0));
                        n = normalize(toEye * 0.7 + over * bend.x + cross(over, toEye) * bend.y);
                    }
                    float3 light = lerp(_HemiGround.rgb, _HemiSky.rgb, n.y * 0.5 + 0.5) + Every(i.ws, n, GetNormalizedScreenSpaceUV(i.cs));
                    float3 look = wet.rgb * light / PI + shine * float3(1, 0.93, 0.82) * light / PI + back * _HemiSky.rgb / PI;
                    return float4(lerp(look, _Haze.rgb, f) * wet.a, wet.a);
                }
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
                    // A dark edge, as the lens draws round solid things.
                    float ink = 1 - 0.7 * smoothstep(0.66, 0.8, max(abs(q.y) / max(w, 0.01), -x));
                    return float4(lerp((i.c.rgb * ink + glint * float3(1, 0.8, 0.8)) * sum / PI, _Haze.rgb, f), 1);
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
