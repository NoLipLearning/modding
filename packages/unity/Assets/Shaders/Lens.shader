// The chest camera's lens: fisheye, coloured edges, grain, dark corners (from bodycamPass.ts).
Shader "PaidLeave/Lens"
{
    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" }
        Pass
        {
            ZTest Always ZWrite Off Cull Off
            HLSLPROGRAM
            #pragma target 4.5
            #pragma vertex Look
            #pragma fragment Frag
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.core/ShaderLibrary/Color.hlsl"
            #include "Packages/com.unity.render-pipelines.core/Runtime/Utilities/Blit.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/DeclareDepthTexture.hlsl"
            #include "Hud.hlsl"
            #include "More.hlsl"
            float _PdDistort, _PdBlock, _PdRoll, _PdDamage, _PdGrainK, _PdFlash, _PdRecon, _PdFade, _PdSat, _PdTrip, _PdWetK, _PdDust, _PdBloomCut, _PdBig, _PdSquare;
            float4 _PdFace;
            Texture2D<float> _PdWas;
            float4 _PdSmokeCol;
            float Hash(float2 p) { p = frac(p * float2(123.34, 456.21)); p += dot(p, p + 45.32); return frac(p.x * p.y); }
            float2 Barrel(float2 uv, float k, float a)
            {
                float2 p = uv - 0.5; p.x *= a;
                p *= (1 + k * dot(p, p)) / (1 + k * 0.5);
                p.x /= a;
                return p + 0.5;
            }
            float3 Scene(float2 uv) { return SAMPLE_TEXTURE2D_X_LOD(_BlitTexture, sampler_LinearClamp, uv, 0).rgb; }
            float3 Film(float3 x) { return saturate((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14)); }
            // The far side of every jump in depth gets a thin line of ink.
            float Far(float2 uv) { return LinearEyeDepth(SampleSceneDepth(uv), _ZBufferParams); }
            float Ink(float2 uv)
            {
                // Never less than a dot of the 3D, which may be drawn smaller than the window.
                float2 t = max(max(1, _ScreenParams.y / 1080) / _ScreenParams.xy, 1 / _ScaledScreenParams.xy);
                float c = Far(uv), l = Far(uv - float2(t.x, 0)), r = Far(uv + float2(t.x, 0)), u = Far(uv + float2(0, t.y)), d = Far(uv - float2(0, t.y));
                float zn = min(min(min(c, l), min(r, u)), d);
                float e = max(-(l + r - 2 * c), -(u + d - 2 * c)) / zn;
                return smoothstep(0.07, 0.14, e) * (1 - smoothstep(45, 110, zn));
            }
            float3 Blur(float2 uv, float lod, float cut, float k)
            {
                float3 b = SAMPLE_TEXTURE2D_X_LOD(_BlitTexture, sampler_TrilinearClamp, uv, lod + _PdBig).rgb;
                float l = dot(b, float3(0.299, 0.587, 0.114));
                return b * (max(l - cut - _PdBloomCut, 0) / max(l, 1e-3)) * k;
            }
            struct Seen { float4 positionCS : SV_POSITION; float2 texcoord : TEXCOORD0; nointerpolation float bright : TEXCOORD1; };
            Seen Look(Attributes i)
            {
                Varyings v = Vert(i);
                Seen o;
                o.positionCS = v.positionCS;
                o.texcoord = v.texcoord;
                o.bright = _PdWas.Load(int3(0, 0, 0)).r;
                return o;
            }
            float4 Frag(Seen i) : SV_Target
            {
                float a = _ScreenParams.x / _ScreenParams.y;
                _PdRes = _ScreenParams;
                float2 screen = i.texcoord, uv = screen;
                float beads = 0;
                if (_PdFace.z > 0 && _HudBox.x > 0)
                {
                    float2 page = ((float2(uv.x, 1 - uv.y) - 0.5) / _HudBox.xy + 0.5) * float2(1280, 720) - _PdFace.xy;
                    if (all(page >= 0) && all(page < _PdFace.zw))
                    {
                        page = (floor(page / _PdSquare) + 0.5) * _PdSquare + _PdFace.xy;
                        uv = (page / float2(1280, 720) - 0.5) * _HudBox.xy + 0.5;
                        uv.y = 1 - uv.y;
                    }
                }
                if (_PdTrip > 0) uv = PdSwim(uv, _PdTrip);
                uv.x += _PdRoll * (uv.y - 0.5);
                if (_PdWetK > 0) uv = PdWet(uv, screen, _PdWetK, beads);
                uv = PdBlocks(uv, _PdBlock);
                float2 g = Barrel(uv, _PdDistort, a);
                float s = 0.035 + 0.09 * _PdTrip;
                float3 c = float3(Scene(Barrel(uv, _PdDistort * (1 + s), a)).r, Scene(g).g, Scene(Barrel(uv, _PdDistort * (1 - s), a)).b);
                if (_PdTrip > 0)
                {
                    float2 o = float2(cos(_PdTime * 0.9), sin(_PdTime * 1.1)) * 0.014 * _PdTrip;
                    c = lerp(c, (Scene(g + o) + Scene(g - o)) * 0.5, min(0.45, 0.4 * _PdTrip));
                }
                // Glow around bright things: two blurred copies of the picture.
                c += Blur(g, 3.2, 0.5, 0.3) + Blur(g, 4.8, 0.4, 0.32);
                c *= 1 + _PdFlash * 2.5;
                c *= i.bright;
                c = Film(c);
                float l = dot(c, float3(0.2126, 0.7152, 0.0722));
                c = lerp(l.xxx, c, lerp(_PdSat, 0.3, _PdRecon));
                c = pow(max(c * lerp(float3(0.97, 1.02, 0.99), float3(0.78, 0.9, 1.12), _PdRecon), 0), 1 / 2.2);
                c = (c - 0.5) * 1.08 + 0.5;
                if (_PdTrip > 0) c = PdTripColour(c, screen, l, _PdTrip);
                c = lerp(c, float3(0.078, 0.102, 0.18), Ink(g));
                if (_PdSmokeCol.w > 0) // flames show through it
                    c = lerp(c, _PdSmokeCol.rgb, PdSmoke(g, LinearEyeDepth(SampleSceneDepth(g), _ZBufferParams)) * (1 - 0.7 * smoothstep(0.5, 0.85, c.r - c.b) * smoothstep(0.8, 1, c.r)));
                c += (Hash(i.positionCS.xy + frac(_PdTime * 7) * 91) - 0.5) * _PdGrainK * (1.15 - l);
                c = floor(c * 60) / 60;
                c *= lerp(1, smoothstep(0.95, 0.28, length((screen - 0.5) * float2(1.1, 1))), lerp(0.85, 0.25, _PdRecon));
                if (any(g < 0) || any(g > 1)) c = 0;
                c = PdDamage(c, screen, _PdDamage);
                c += beads * 0.22 * min(1, _PdWetK * 2);
                c = lerp(c, float3(0.36, 0.015, 0.02) * (0.45 + 0.8 * l), PdLensBlood(screen) * 0.88 * (1 - _PdRecon));
                if (_PdMuck.w > 0)
                {
                    float2 m = _PdDust > 0.5 ? PdPowder(screen) : PdMuck(screen);
                    c = lerp(c, _PdMuck.rgb * m.y, m.x * 0.97 * (1 - _PdRecon));
                }
                return float4(SRGBToLinear(OverPicture(saturate(c * (1 - _PdFade)), screen)), 1);
            }
            ENDHLSL
        }
        // 1: people stay below white however far the camera has opened, with their colour kept (bodyLight.ts).
        Pass
        {
            ZTest Always ZWrite Off Cull Off
            HLSLPROGRAM
            #pragma target 4.5
            #pragma vertex Vert
            #pragma fragment Roll
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.core/Runtime/Utilities/Blit.hlsl"
            Texture2D<float> _PdWas;
            float4 _PdStep;
            float _PdSting, _PdTime;
            float4 Roll(Varyings i) : SV_Target
            {
                float4 c = SAMPLE_TEXTURE2D_X_LOD(_BlitTexture, sampler_LinearClamp, i.texcoord, 0);
                float top = max(c.r, max(c.g, c.b)) * (_PdStep.y > 0.5 ? 1.6 : _PdWas.Load(int3(0, 0, 0)).r);
                if (top > 0.4) c.rgb *= lerp(1, (0.75 - 0.35 * exp((0.4 - top) / 0.35)) / top, 1 - saturate(c.a));
                // Pepper spray in your own eyes: orange heat crawling in from the edges (sprayMist.ts).
                float2 v = i.texcoord;
                float n = sin(v.y * 37 + _PdTime * 9) * sin(v.x * 29 - _PdTime * 7) * 0.5 + 0.5;
                c.rgb = lerp(c.rgb, float3(0.8, 0.27, 0.05), _PdSting * smoothstep(0.36, 0.7, length((v - 0.5) * float2(1, 0.9))) * (0.4 + 0.3 * n));
                return c;
            }
            ENDHLSL
        }
        // 2: the sensor. How bright the view is, the middle counting most; it closes fast and opens slowly.
        Pass
        {
            ZTest Always ZWrite Off Cull Off
            HLSLPROGRAM
            #pragma target 4.5
            #pragma vertex Vert
            #pragma fragment Meter
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.core/Runtime/Utilities/Blit.hlsl"
            Texture2D<float> _PdWas;
            float4 _PdStep;
            float Meter(Varyings i) : SV_Target
            {
                float sum = 0, all = 0;
                for (int y = 0; y < 9; y++) for (int x = 0; x < 16; x++)
                {
                    float3 c = 0;
                    for (int k = 0; k < 16; k++)
                        c += SAMPLE_TEXTURE2D_X_LOD(_BlitTexture, sampler_LinearClamp, (float2(x, y) + 0.5) / float2(16, 9) + (float2(k % 4, k / 4) - 1.5) / float2(64, 36), 0).rgb;
                    float v = round(saturate(sqrt(dot(c / 16, float3(0.2126, 0.7152, 0.0722)) / 8)) * 255) / 255;
                    float w = 1.6 - length(float2((x - 7.5) / 8, (y - 4) / 4.5));
                    sum += log(v * v * 8 + 0.002) * w;
                    all += w;
                }
                float want = clamp(0.11 / exp(sum / all), 0.35, 4), was = _PdStep.y > 0.5 ? 1.6 : _PdWas.Load(int3(0, 0, 0)).r;
                return was + (want - was) * (1 - exp(-(want < was ? 2.8 : 0.75) * _PdStep.x));
            }
            ENDHLSL
        }
    }
}
