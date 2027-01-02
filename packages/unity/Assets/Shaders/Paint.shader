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
        _SrcA ("Src mark", Float) = 1
        _DstA ("Dst mark", Float) = 0
        _ZTest ("ZTest", Float) = 4
        _NearF ("Nearer, by slope", Float) = 0
        _NearU ("Nearer", Float) = 0
        _Flat ("Facets", Float) = 0
        _Body ("On a person", Float) = 0
        _Self ("Glows in its own colours", Vector) = (0,0,0,0)
        _Cloth ("Clothes", 2D) = "white" {}
        _Clothed ("Has clothes", Float) = 0
        _Weave ("Weave of hanging cloth", Vector) = (0,0,0,0)
        _Art ("1 firelight, 2 smoke", Float) = 0
        _ArtDark ("Smoke in the shade", Vector) = (0,0,0,0)
        _ArtLight ("Smoke in the light", Vector) = (0,0,0,0)
        _GlowAt ("Glows by corner", Float) = 0
        _LaidU ("Picture across", Vector) = (1,0,0,0)
        _LaidV ("Picture up", Vector) = (0,1,0,0)
        _ShineMap ("Picture of light", 2D) = "white" {}
        _Shines ("Has a picture of light", Float) = 0
        _Eyes ("Eyes", Vector) = (0,1,0,0)
        _Round ("Cut round", Float) = 0
        _Fogged ("In the haze", Float) = 1
    }
    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" "RenderType"="Opaque" "Queue"="Geometry" }
        HLSLINCLUDE
        #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
        // Every number of a paint that is in the list above has to be in here, or Unity sets up each thing it draws one by one (no SRP Batcher).
        CBUFFER_START(UnityPerMaterial)
            float4 _BaseColor, _BaseMap_ST, _Glow;
            float4 _Self, _Weave, _Eyes, _LaidU, _LaidV, _ArtDark, _ArtLight;
            float _Art;
            float _GlowAt, _Shines;
            float _Lit, _Add, _Cutoff, _Flat, _Body, _Round, _Fogged, _DstA, _NearF, _NearU, _Clothed;
        CBUFFER_END
        // What only somebody drawn by the stage has (Stage.cs), in the numbers of today's game (left and right swapped).
        float _Bent, _Boned, _HoleN, _HoleKind;
        float4 _BendA, _BendB, _BendC, _HoleSize, _Holes[24];
        float4x4 _ToHead, _FromHead, _Bones[64];
        #include "Fur.hlsl"
        TEXTURE2D(_BaseMap); SAMPLER(sampler_BaseMap); TEXTURE2D(_ShineMap);
        struct In { float3 at : POSITION; float3 n : NORMAL; float2 uv : TEXCOORD0; float4 bone : TEXCOORD1; float4 weight : TEXCOORD2; float3 rest : TEXCOORD3;
            #if defined(_PERSON)
            float4 edge : TEXCOORD4; float4 cloth : TEXCOORD5; float4 paint : TEXCOORD6; float mask : TEXCOORD7;
            #endif
            float4 c : COLOR; };
        struct Mid { float4 cs : SV_POSITION; float3 ws : TEXCOORD0; float3 n : TEXCOORD1; float2 uv : TEXCOORD2; float3 skin : TEXCOORD3; float3 glow : TEXCOORD10; float3 hang : TEXCOORD11;
            #if defined(_FUR)
            float4 coat : TEXCOORD4; float3 hair : TEXCOORD5;
            #endif
            #if defined(_PERSON)
            float4 here : TEXCOORD4; float4 edge : TEXCOORD5; float4 cloth : TEXCOORD6; float3 paint : TEXCOORD7; float3 grain : TEXCOORD8; float3 made : TEXCOORD9;
            #endif
            float4 c : COLOR; };
        float Bump(float2 p, float2 c, float r) { float2 d = p - c; return exp(-dot(d, d) / (r * r)); }
        // The rubber head (faceBend.ts).
        float3 BendHead(float3 p)
        {
            float jaw = _BendA.x, st = _BendA.y, sq = _BendA.z, brow = _BendA.w, wob = _BendB.x, tm = _BendB.y, pucker = _BendC.x, lean = _BendC.y;
            float x = p.x, y = p.y, ax = abs(p.x), s = p.x < 0 ? -1 : 1;
            float front = smoothstep(-0.05, 0.05, p.z);
            float wj = (1 - smoothstep(0.052, 0.084, y)) * front * smoothstep(-0.075, -0.015, y);
            p.y -= jaw * wj; p.z -= jaw * 0.28 * wj; p.x *= 1 - 0.8 * jaw * wj;
            float c = Bump(float2(ax, y), float2(0.066, 0.115), 0.046) * front, puff = x < 0 ? _BendB.w : _BendB.z;
            p.y += sq * 0.011 * c; p.z += (sq * 0.012 + puff * 0.016) * c; p.x += s * (sq * 0.007 + puff * 0.024) * c; p.y += _BendC.w * c; p.x += _BendC.z * 0.6 * c;
            float b = (y - 0.235) / 0.026;
            p.z += brow * 0.006 * exp(-b * b) * front * (1 - smoothstep(0.03, 0.1, ax));
            p.z += pucker * 0.014 * Bump(float2(x, y), float2(0, 0.072), 0.035) * front;
            float up = smoothstep(-0.05, 0.03, y), th = lerp(1, 1 / sqrt(st), up);
            p.y = lerp(p.y, p.y * st, up); p.x *= th; p.z *= th;
            p.x += wob * sin(y * 42 - tm * 70) * up;
            float h = max(0, y); h *= h * 4;
            p.z += lean * h; p.x += _BendC.z * h;
            return p;
        }
        void Shape(inout float3 p, inout float3 n, float4 _Bone, float4 _Weight)
        {
            p.x = -p.x; n.x = -n.x;
            if (_Boned > 0.5)
            {
                float4 at = 0; float3 to = 0;
                for (int k = 0; k < 4; k++)
                {
                    float4x4 m = _Bones[(int)_Bone[k]];
                    at += mul(m, float4(p, 1)) * _Weight[k];
                    to += mul((float3x3)m, n) * _Weight[k];
                }
                p = at.xyz; n = to;
            }
            if (_Bent > 0.5)
            {
                float3 q = mul(_ToHead, float4(p, 1)).xyz, r = BendHead(q);
                float3 m = normalize(mul((float3x3)_ToHead, n));
                float3 a = normalize(abs(m.y) < 0.9 ? cross(m, float3(0, 1, 0)) : cross(m, float3(1, 0, 0))), b = cross(m, a);
                float3 u = BendHead(q + a * 0.002) - r, v = BendHead(q + b * 0.002) - r;
                n = normalize(mul(transpose((float3x3)_ToHead), cross(u, v)));
                p += mul(_FromHead, float4(r, 1)).xyz - mul(_FromHead, float4(q, 1)).xyz;
            }
            p.x = -p.x; n.x = -n.x;
        }
        // Holes: 1 in loose cloth, which lets you see through (clothHoles.ts), 2 in the dog's coat (dogFall.ts).
        void Holed(float3 skin, inout float3 c)
        {
            float wet = 0;
            for (int i = 0; i < (int)_HoleN; i++)
            {
                float4 h = _Holes[i];
                float3 q = skin - h.xyz;
                if (_HoleKind < 1.5)
                {
                    float a = atan2(q.y, q.x + q.z);
                    float turn = smoothstep(0.2, 0.8, length(float2(q.y, q.x + q.z)) / max(length(q), 1e-4));
                    float hole = h.w * (1 + turn * (0.16 * sin(a * 5 + i * 2.1) + 0.1 * sin(a * 11 + i)));
                    clip(length(q) - hole);
                    q.xz *= 1 + 0.7 * saturate(-q.y / (h.w * 2));
                    q.y += clamp(-q.y, 0, min(h.w * 1.6, 0.05));
                    wet = max(wet, step(length(q), hole + min(h.w * 0.6, 0.016)));
                }
                else if (h.w > 0)
                {
                    float d = length(q) / h.w + 0.16 * sin(skin.x * 95 + skin.y * 70) * sin(skin.z * 88 + skin.y * 50);
                    float w = max(fwidth(d), 0.02);
                    c = lerp(c, float3(0.3, 0.01, 0.014), smoothstep(1 + w, 1 - w, d));
                    c = lerp(c, float3(0.08, 0.003, 0.005), smoothstep(1.1, 0.9, length(q) / min(0.018, h.w * 0.42)));
                }
            }
            c = lerp(c, float3(0.17, 0.004, 0.008), wet);
        }
        Mid Put(In i)
        {
            Mid o;
            o.skin = _HoleKind > 1.5 ? float3(-i.at.x, i.at.yz) : (_HoleSize.w > 0.5 ? i.rest : float3(-i.at.x, i.at.yz)) * _HoleSize.xyz;
            // Metres on the thing as it hangs (fabric.ts, `hanging`).
            float4x4 m = GetObjectToWorldMatrix();
            o.hang = float3(-i.at.x, i.at.yz) * float3(length(m._m00_m10_m20), length(m._m01_m11_m21), length(m._m02_m12_m22));
            #if defined(_PERSON)
            float3 here = float3(-i.at.x, i.at.yz);
            o.here = float4(here, i.mask);
            o.made = float3(-i.n.x, i.n.yz);
            o.grain = here * float3(length(m._m00_m10_m20), length(m._m01_m11_m21), length(m._m02_m12_m22));
            o.edge = i.edge; o.cloth = i.cloth; o.paint = float3(i.paint.x, i.paint.y / 255 * (1 - i.paint.w / 255), i.paint.z / 255);
            #endif
            #if defined(_FUR)
            // Where on the animal at rest, and which part of it.
            o.coat = float4(-i.at.x, i.at.yz, i.rest.x); o.hair = float3(-i.n.x, i.n.yz);
            FurShape(i.at, i.n, i.bone, i.weight, i.rest.x);
            #endif
            if (_Bent + _Boned > 0.5) Shape(i.at, i.n, i.bone, i.weight);
            o.ws = TransformObjectToWorld(i.at);
            o.cs = TransformWorldToHClip(o.ws);
            // Thin things lying on other things (blood on its outline, on the road) count as a hair nearer.
            float nearer = -(_NearF + _NearU);
            if (nearer != 0)
            {
                float3 see = _WorldSpaceCameraPos - o.ws;
                float4 c = TransformWorldToHClip(o.ws + see * clamp(nearer, -4, 4) * (0.0006 + 0.0012 / max(length(see), 0.3)));
                o.cs.z = c.z / c.w * o.cs.w;
            }
            o.n = TransformObjectToWorldNormal(i.n);
            o.uv = float2(dot(_LaidU.xyz, float3(i.uv, 1)), dot(_LaidV.xyz, float3(i.uv, 1)));
            o.glow = i.rest;
            o.c = i.c;
            return o;
        }
        ENDHLSL

        Pass
        {
            Tags { "LightMode"="UniversalForward" }
            Cull [_Cull] Blend [_Src] [_Dst], [_SrcA] [_DstA] ZWrite [_ZWrite] ZTest [_ZTest]
            HLSLPROGRAM
            #pragma target 4.5
            #pragma vertex Put
            #pragma fragment Paint
            #pragma multi_compile_local _ _PERSON _FUR
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE
            #pragma multi_compile _ _ADDITIONAL_LIGHTS
            #pragma multi_compile _ _CLUSTER_LIGHT_LOOP
            #pragma multi_compile_fragment _ _ADDITIONAL_LIGHT_SHADOWS
            #pragma multi_compile_fragment _ _SHADOWS_SOFT _SHADOWS_SOFT_LOW _SHADOWS_SOFT_MEDIUM _SHADOWS_SOFT_HIGH
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"
            #include "Person.hlsl"
            float4 _HemiSky, _HemiGround, _Haze; // haze.a: how thick
            float4 _TorchAt;
            // Where the soft lights are (muzzle flashes, `PointLight.soft`), w 1 when there is one.
            float4 _SoftAt[2];
            float _BodyLight;
            float3 Lamp(Light l, float3 n)
            {
                float x = dot(n, l.direction) * 0.5 + 0.5;
                float s = x < 0.3333 ? 0.0863 : (x < 0.6667 ? 0.549 : 0.8235);
                return l.color * (s * l.distanceAttenuation * l.shadowAttenuation);
            }
            float4 Paint(Mid i, bool front : SV_IsFrontFace) : SV_Target
            {
                float2 uv = i.uv;
                if (_Eyes.z > 0.5)
                {
                    float mid = 0.608333 + step(0.5, uv.x) * 0.016667;
                    float2 rel = float2(abs(uv.x - 0.5) - 0.315, uv.y - mid);
                    uv.x -= _Eyes.x * (1 - smoothstep(0.094, 0.154, abs(rel.x))) * (1 - smoothstep(0.08, 0.11, abs(rel.y)));
                    if (abs(rel.x) < 0.13 && abs(rel.y) < 0.106) uv.y = mid + clamp(rel.y * _Eyes.y, -0.11, 0.11);
                }
                if (_Art > 1.5)
                {
                    // A puff of dye smoke (dyeSmoke.ts): a lumpy edge, no two alike, lit from above.
                    float2 q = float2(i.uv.x, 1 - i.uv.y) * 2 - 1;
                    float a = atan2(q.y, q.x), edge = 0.8 + 0.09 * sin(a * 5 + i.c.r * 40) + 0.06 * sin(a * 9 - i.c.r * 71);
                    float body = 1 - smoothstep(edge * 0.35, edge, length(q));
                    clip(body * i.c.a - 0.004);
                    return float4(lerp(_ArtDark.rgb, _ArtLight.rgb, saturate(0.5 - q.y * 0.45 + (i.c.r - 0.5) * 0.9)), body * i.c.a);
                }
                if (_Art > 0.5) { float k = max(0, 1 - length(i.uv - 0.5) * 2); return float4(1, 0.16, 0.012, k * k * 0.7); } // flames.ts
                float4 t = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, uv) * _BaseColor;
                t.a *= i.c.a;
                clip(t.a - _Cutoff);
                if (_Round > 0.5) clip(0.5 - length(i.uv - 0.5));
                float3 c = t.rgb * i.c.rgb;
                #if defined(_FUR)
                float spark;
                c = FurPaint(i.coat.xyz, i.hair, i.coat.w, spark);
                #endif
                #if defined(_PERSON)
                Edge(c, i.edge);
                if (_Clothed > 0.5) Cloth(c, i.here.xyz, i.made, i.grain, i.cloth, i.paint);
                if (_MarkN > 0.5) { if (_MarkKind < 1.5) Soak(c, i.here.xyz, i.here.w); else Dots(c, i.here.xyz * _MarkSize.xyz); }
                #endif
                if (dot(_Weave, 1) > 0) c *= 1 + clWeave(_Weave, float2(i.hang.x + i.hang.z * 0.8, i.hang.y), i.hang);
                if (_HoleN > 0.5) Holed(i.skin, c);
                float d = distance(_WorldSpaceCameraPos, i.ws);
                float f = (1 - exp(-_Haze.a * _Haze.a * d * d)) * _Fogged;
                // How solid it is; a person is marked with nothing at all, for the lens to keep them from burning out.
                float mark = _Body > 0.5 && _DstA < 0.5 ? 0 : t.a;
                if (_Lit < 0.5) return float4(_Add > 0.5 ? c * (1 - f) : lerp(c, _Haze.rgb, f), mark);
                float3 n = normalize(i.n) * (front ? 1 : -1);
                float3 toEye = normalize(_WorldSpaceCameraPos - i.ws);
                if (_Flat > 0.5) { n = normalize(cross(ddy(i.ws), ddx(i.ws))); n *= dot(n, toEye) < 0 ? -1 : 1; }
                float3 sum = lerp(_HemiGround.rgb, _HemiSky.rgb, n.y * 0.5 + 0.5);
                #if defined(_MAIN_LIGHT_SHADOWS) || defined(_MAIN_LIGHT_SHADOWS_CASCADE)
                float3 from = i.ws + (_Bent > 0.5 ? _MainLightPosition.xyz * 0.45 : 0);
                sum += Lamp(GetMainLight(TransformWorldToShadowCoord(from)), n);
                #else
                sum += Lamp(GetMainLight(), n);
                #endif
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
                    // The edge of a beam is as soft as in the browser: 3t² - 2t³ and not t².
                    float4 cone = _AdditionalLightsAttenuation[lightIndex];
                    l.distanceAttenuation *= 3 - 2 * saturate(dot(_AdditionalLightsSpotDir[lightIndex].xyz, l.direction) * cone.z + cone.w);
                    float3 gap = _AdditionalLightsPosition[lightIndex].xyz - _TorchAt.xyz;
                    if (dot(gap, gap) < 0.0004) l.distanceAttenuation *= pow(max(away, 0.1), _TorchAt.w);
                    // The flash of a gun makes no lamps of the hands around it: nothing gets more of it than at 2 m.
                    for (int soft = 0; soft < 2; soft++)
                    {
                        float3 off = _AdditionalLightsPosition[lightIndex].xyz - _SoftAt[soft].xyz;
                        float3 toFlash = _SoftAt[soft].xyz - i.ws;
                        if (_SoftAt[soft].w > 0.5 && dot(off, off) < 0.0004) { l.distanceAttenuation *= min(1, dot(toFlash, toFlash) / 4); break; }
                    }
                    #endif
                    // Hair and hats do not throw the whole face into their own shadow.
                    if (_Bent > 0.5) l.shadowAttenuation = GetAdditionalLight(lightIndex, i.ws + l.direction * 0.45, half4(1, 1, 1, 1)).shadowAttenuation;
                    sum += Lamp(l, n);
                LIGHT_LOOP_END
                #endif
                float3 own = _Glow.rgb;
                if (_Shines > 0.5) own *= SAMPLE_TEXTURE2D(_ShineMap, sampler_BaseMap, uv).rgb;
                float3 lit = c * sum / PI + own * (_Self.x > 0.5 ? i.c.rgb : 1) * (_Self.y > 0.5 ? i.glow : 1) + i.c.rgb * _Self.z + c * _Self.w + i.glow * _GlowAt;
                #if defined(_FUR)
                lit += spark;
                #endif
                #if defined(_PERSON)
                float gleam = dot(n, normalize(mul(float3(-0.3, 0.75, 0), (float3x3)UNITY_MATRIX_V) + toEye));
                lit += (c * 0.55 + 0.035) * i.cloth.w * smoothstep(0.9, 0.925, gleam) * sum / PI;
                #endif
                if (_Body > 0.5)
                {
                    // The bodycam's own soft light on people, so the face you talk to can be read at night (bodyLight.ts).
                    float x = dot(n, normalize(mul(float3(-0.55, 0.5, 0.15), (float3x3)UNITY_MATRIX_V) + (_WorldSpaceCameraPos - i.ws)));
                    lit += c * float3(1, 0.93, 0.84) * _BodyLight * (0.35 + 0.4 * smoothstep(0.05, 0.09, x) + 0.25 * smoothstep(0.55, 0.59, x)) * (1 - smoothstep(2.5, 9, d));
                }
                return float4(lerp(lit, _Haze.rgb, f), mark);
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
            #pragma multi_compile_local_vertex _ _FUR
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
            #pragma multi_compile_local_vertex _ _FUR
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
