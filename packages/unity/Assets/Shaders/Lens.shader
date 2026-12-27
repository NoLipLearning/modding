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
            float _PdDistort, _PdBlock, _PdRoll, _PdDamage, _PdGrainK, _PdFlash, _PdRecon, _PdFade, _PdSat, _PdTrip, _PdWetK, _PdDust;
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
            struct Seen { float4 positionCS : SV_POSITION; float2 texcoord : TEXCOORD0; nointerpolation float bright : TEXCOORD1; };
            // How bright the view is, the middle counting most: the camera opens or closes to suit it.
            Seen Look(Attributes i)
            {
                Varyings v = Vert(i);
                float sum = 0, all = 0;
                for (int y = 0; y < 3; y++) for (int x = 0; x < 5; x++)
                {
                    float3 c = 0;
                    for (int k = 0; k < 36; k++) c += min(Scene((float2(x, y) + (float2(k % 6, k / 6) + 0.5) / 6) / float2(5, 3)), 8);
                    float w = 1.6 - length(float2((x - 2) / 2.5, (y - 1) / 1.5));
                    sum += log(dot(c / 36, float3(0.2126, 0.7152, 0.0722)) + 0.002) * w;
                    all += w;
                }
                Seen o;
                o.positionCS = v.positionCS;
                o.texcoord = v.texcoord;
                o.bright = clamp(0.105 / exp(sum / all), 0.35, 4);
                return o;
            }
            float4 Frag(Seen i) : SV_Target
            {
                float a = _ScreenParams.x / _ScreenParams.y;
                _PdRes = _ScreenParams;
                float2 screen = i.texcoord, uv = screen;
                float beads = 0;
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
                c *= 1 + _PdFlash * 2.5;
                c *= i.bright;
                // People stay below white however far the camera has opened, with their colour kept (bodyLight.ts).
                float person = 1 - saturate(SAMPLE_TEXTURE2D_X_LOD(_BlitTexture, sampler_LinearClamp, g, 0).a);
                float top = max(c.r, max(c.g, c.b));
                if (top > 0.4) c *= lerp(1, (0.75 - 0.35 * exp((0.4 - top) / 0.35)) / top, person);
                // Half the film's own fade to white, half the true colour: skin stays skin.
                top = max(max(c.r, max(c.g, c.b)), 1e-4);
                c = lerp(Film(c), c * Film(top).r / top, 0.5);
                float l = dot(c, float3(0.2126, 0.7152, 0.0722));
                c = lerp(l.xxx, c, lerp(_PdSat, 0.3, _PdRecon));
                c = pow(max(c * lerp(float3(0.97, 1.02, 0.99), float3(0.78, 0.9, 1.12), _PdRecon), 0), 1 / 2.2);
                c = (c - 0.5) * 1.08 + 0.5;
                if (_PdTrip > 0) c = PdTripColour(c, screen, l, _PdTrip);
                if (_PdSmokeCol.w > 0) // flames show through it
                    c = lerp(c, _PdSmokeCol.rgb, PdSmoke(g, LinearEyeDepth(SampleSceneDepth(g), _ZBufferParams)) * (1 - 0.7 * smoothstep(0.5, 0.85, c.r - c.b) * smoothstep(0.8, 1, c.r)));
                c += (Hash(i.positionCS.xy + frac(_PdTime * 7) * 91) - 0.5) * _PdGrainK * (1.15 - l);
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
    }
}
