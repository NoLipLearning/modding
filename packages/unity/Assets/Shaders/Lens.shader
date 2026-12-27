// The chest camera's lens: fisheye, coloured edges, grain, dark corners (from bodycamPass.ts).
Shader "PaidLeave/Lens"
{
    Properties { _Bend ("Bend", Float) = 0.34 _Grain ("Grain", Float) = 0.055 _Saturation ("Saturation", Float) = 0.86 _Zap ("Zap", Float) = 0 }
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
            float _Bend, _Grain, _Saturation, _Zap, _Plain;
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
                // The film's sheet of words has no lens in front of it.
                if (_Plain > 0.5) return SAMPLE_TEXTURE2D_X_LOD(_BlitTexture, sampler_LinearClamp, i.texcoord, 0);
                float a = _ScreenParams.x / _ScreenParams.y;
                float2 uv = i.texcoord, g = Barrel(uv, _Bend, a);
                float s = 0.035 + _Zap * 0.08;
                float3 c = float3(Scene(Barrel(uv, _Bend * (1 + s), a)).r, Scene(g).g, Scene(Barrel(uv, _Bend * (1 - s), a)).b);
                c *= i.bright;
                // People stay below white however far the camera has opened, with their colour kept (bodyLight.ts).
                float person = 1 - saturate(SAMPLE_TEXTURE2D_X_LOD(_BlitTexture, sampler_LinearClamp, g, 0).a);
                float top = max(c.r, max(c.g, c.b));
                if (top > 0.4) c *= lerp(1, (0.75 - 0.35 * exp((0.4 - top) / 0.35)) / top, person);
                // Half the film's own fade to white, half the true colour: skin stays skin.
                top = max(max(c.r, max(c.g, c.b)), 1e-4);
                c = lerp(Film(c), c * Film(top).r / top, 0.5);
                float l = dot(c, float3(0.2126, 0.7152, 0.0722));
                c = lerp(l.xxx, c, _Saturation);
                c = pow(max(c * float3(0.97, 1.02, 0.99), 0), 1 / 2.2);
                c = (c - 0.5) * 1.08 + 0.5;
                c += (Hash(i.positionCS.xy + frac(_Time.y * 7) * 91) - 0.5) * _Grain * (1.15 - l);
                c *= lerp(1, smoothstep(0.95, 0.28, length((uv - 0.5) * float2(1.1, 1))), 0.85);
                if (any(g < 0) || any(g > 1)) c = 0;
                return float4(SRGBToLinear(saturate(c)), 1);
            }
            ENDHLSL
        }
    }
}
