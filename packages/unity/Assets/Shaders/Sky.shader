// The same sky as packages/client/src/render/sky.ts, in Unity's words.
Shader "PaidLeave/Sky"
{
    Properties
    {
        uZenith ("Zenith", Color) = (0,0,0,1) uHorizon ("Horizon", Color) = (0,0,0,1) uGlow ("Glow", Color) = (0,0,0,1) uRidge ("Ridge", Color) = (0,0,0,1)
        uMoon ("Moon", Color) = (1,1,1,1) uCloud ("Cloud", Color) = (1,1,1,1) uMoonDir ("Moon way", Vector) = (0,1,0,0)
        uStars ("Stars", Float) = 1 uMoonGain ("Moon gain", Float) = 1 uSun ("Sun", Float) = 0 uClouds ("Clouds", Float) = 0 uLit ("Lit windows", Float) = 1 uTime ("Time", Float) = 0
    }
    SubShader
    {
        Tags { "Queue"="Background" "RenderType"="Background" "PreviewType"="Skybox" }
        Cull Off ZWrite Off
        Pass
        {
HLSLPROGRAM
#pragma vertex Put
#pragma fragment Frag
#include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
float3 uZenith, uHorizon, uGlow, uRidge, uMoon, uCloud, uMoonDir;
float uStars, uMoonGain, uSun, uClouds, uLit, uTime;
struct Mid { float4 cs : SV_POSITION; float3 d : TEXCOORD0; };
Mid Put(float4 at : POSITION) { Mid o; o.cs = TransformObjectToHClip(at.xyz); o.d = at.xyz; return o; }
float wrap(float a, float b) { return a - b * floor(a / b); }
float Hash(float3 p) { return frac(sin(dot(p, float3(127.1, 311.7, 74.7))) * 43758.5453); }
float hash1(float x) { return frac(sin(x * 91.7) * 43758.5453); }
// Both noises start again after laps cells, so a pattern that goes round the whole sky meets itself without a cut.
float vnoise(float2 p, float laps) {
  float2 i = floor(p); float2 f = frac(p); f = f * f * (3.0 - 2.0 * f);
  float x0 = wrap(i.x, laps), x1 = wrap(i.x + 1.0, laps);
  float a = Hash(float3(x0, i.y, 0.0)), b = Hash(float3(x1, i.y, 0.0));
  float c = Hash(float3(x0, i.y + 1.0, 0.0)), e = Hash(float3(x1, i.y + 1.0, 0.0));
  return lerp(lerp(a, b, f.x), lerp(c, e, f.x), f.y);
}
float noise1(float x, float laps) {
  float i = floor(x); float f = frac(x);
  return lerp(hash1(wrap(i, laps)), hash1(wrap(i + 1.0, laps)), f * f * (3.0 - 2.0 * f));
}
float4 Frag(Mid i) : SV_Target {
  float3 d = normalize(i.d); d.x = -d.x;
  float h = d.y;
  // Which way we look, 0 to 1 all the way round. Only ever multiply it by whole numbers: anything else leaves a cut.
  float turn = atan2(d.z, d.x) / 6.28318530718 + 0.5;
  float3 col = lerp(uHorizon, uZenith, smoothstep(0.0, 0.6, h));
  col += uGlow * exp(-max(h, 0.0) * 9.0) * 0.9;
  // Stars: a few cells of a 3D grid on the sphere hold one; fewer near the hazy horizon.
  float3 p = d * 220.0;
  float3 cell = floor(p);
  float r = Hash(cell);
  if (r > 0.993 && h > 0.06) {
    float s = smoothstep(0.32, 0.0, length(frac(p) - 0.5));
    col += float3(0.85, 0.9, 1.0) * s * uStars * (0.35 + 1.3 * (r - 0.993) / 0.007) * smoothstep(0.06, 0.3, h);
  }
  // Chunky clouds in two flat tones (toon), drifting slowly; thinner near the horizon.
  if (uClouds > 0.0 && h > 0.02) {
    float up = h * 4.5 / (h + 0.3);
    float n = vnoise(float2(turn * 22.0 + uTime * 0.0048, up * 1.6), 22.0) * 0.62
      + vnoise(float2(turn * 59.0 + uTime * 0.0129, up * 4.3) + 7.0, 59.0) * 0.38;
    float m = smoothstep(0.62, 0.65, n) * smoothstep(0.02, 0.14, h) * (1.0 - smoothstep(0.55, 0.85, h));
    float3 cc = uCloud * lerp(0.84, 1.0, step(0.72, n));
    col = lerp(col, cc, m * uClouds);
  }
  // The moon (a disc with a soft halo), or the sun (bigger, with a wide glare).
  float md = dot(d, uMoonDir);
  if (uSun > 0.5)
    col += uMoon * uMoonGain * (smoothstep(0.9988, 0.9992, md) * 2.2 + pow(max(md, 0.0), 160.0) * 0.6 + pow(max(md, 0.0), 8.0) * 0.18);
  else
    col += uMoon * uMoonGain * (smoothstep(0.99955, 0.99975, md) * 1.6 + pow(max(md, 0.0), 400.0) * 0.5 + pow(max(md, 0.0), 24.0) * 0.12);
  // The far tree line, with blocks of buildings, a water tower and lit windows here and there.
  float seg = floor(turn * 239.0);
  float tree = 0.022 + 0.014 * noise1(turn * 57.0, 57.0) + 0.008 * noise1(turn * 195.0, 195.0) + 0.004 * noise1(turn * 609.0, 609.0);
  float b = hash1(seg + 17.0);
  float bldg = b > 0.86 ? 0.026 + 0.034 * hash1(seg + 3.0) : 0.0;
  float ridge = max(tree, bldg);
  float tower = 0.0;
  float ta = frac(turn * 8.0 + 0.2);
  if (abs(ta - 0.5) < 0.004) tower = 0.075;
  if (abs(ta - 0.5) < 0.012 && h > 0.068 && h < 0.09) tower = 0.09;
  ridge = max(ridge, tower);
  if (h < ridge) {
    float3 rc = lerp(uRidge, uHorizon, 0.25);
    if (bldg > tree && h < bldg) {
      float2 w = float2(frac(turn * 1673.0), frac(h * 160.0));
      float lit = step(0.8, Hash(float3(floor(turn * 1673.0), floor(h * 160.0), seg)));
      if (w.x > 0.3 && w.x < 0.7 && w.y > 0.35 && w.y < 0.7) rc += float3(1.0, 0.75, 0.4) * lit * 0.35 * uLit;
    }
    col = rc;
  }
  return float4(col, 1);
  
}

ENDHLSL
        }
    }
}
