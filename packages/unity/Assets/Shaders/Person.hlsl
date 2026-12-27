// How clothes, hair edges and blood soaking in are drawn on people, in the browser game's own formulas
// (render/sculpt/fabric.ts, edges.ts, clothDetail.ts, dots.ts). Space is the browser's: left and right as there.
#ifndef PAID_LEAVE_PERSON
#define PAID_LEAVE_PERSON
TEXTURE2D(_Cloth); SAMPLER(sampler_Cloth);
float _Clothed, _MarkN, _MarkKind;
float4 _MarkDown, _MarkSize, _Marks[8], _MarkAges[8];
static const float4 CL_BOX[10] = { float4(-0.3, 0.6, -0.12, 0.76), float4(-0.27, 0.54, -0.18, 0.3), float4(-0.11, 0.22, -0.34, 0.45), float4(-0.11, 0.22, -0.34, 0.45), float4(-0.1, 0.2, -0.33, 0.43), float4(-0.1, 0.2, -0.33, 0.43), float4(-0.12, 0.24, -0.5, 0.62), float4(-0.12, 0.24, -0.5, 0.62), float4(-0.1, 0.2, -0.53, 0.62), float4(-0.1, 0.2, -0.53, 0.62) };
static const float4 CL_RECT[10] = { float4(0, 0, 0.5, 0.50435), float4(0, 0.50435, 0.5, 0.2087), float4(0, 0.71304, 0.25, 0.28696), float4(0, 0.71304, 0.25, 0.28696), float4(0.25, 0.71304, 0.25, 0.28696), float4(0.25, 0.71304, 0.25, 0.28696), float4(0.5, 0.71304, 0.25, 0.28696), float4(0.5, 0.71304, 0.25, 0.28696), float4(0.75, 0.71304, 0.25, 0.28696), float4(0.75, 0.71304, 0.25, 0.28696) };
float clHash(float3 p) { p = frac(p * float3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return frac((p.x + p.y) * p.z); }
float clNoise(float3 p)
{
    float3 i = floor(p), u = frac(p); u = u * u * u * (u * (u * 6 - 15) + 10);
    return lerp(lerp(lerp(clHash(i), clHash(i + float3(1, 0, 0)), u.x), lerp(clHash(i + float3(0, 1, 0)), clHash(i + float3(1, 1, 0)), u.x), u.y),
        lerp(lerp(clHash(i + float3(0, 0, 1)), clHash(i + float3(1, 0, 1)), u.x), lerp(clHash(i + float3(0, 1, 1)), clHash(i + float3(1, 1, 1)), u.x), u.y), u.z);
}
float clSeen(float2 turns) { float2 w = fwidth(turns); return 1 - smoothstep(.22, .5, max(w.x, w.y)); }
float clWeave(float4 k, float2 m, float3 at)
{
    float soft = clNoise(at * 26) - .5;
    float grain = (clNoise(at * 210) - .5) * clSeen(m * 210);
    float2 d = float2((m.x + m.y) * 120, 0);
    float twill = (abs(frac(d.x) - .5) * 2 - .5) * clSeen(d);
    float2 s = m * float2(84, 100);
    float knit = (abs(frac(s.y + abs(frac(s.x) - .5)) - .5) * 2 - .5) * clSeen(s);
    return k.x * (grain * .13 + soft * .05) + k.y * (twill * .13 + grain * .15 + soft * .17) + k.z * (knit * .15 + grain * .12 + soft * .07) + k.w * soft * .08;
}
float clCrease(int part, float y)
{
    if (part == 0) return .15 + .6 * (1 - smoothstep(.08, .3, y));
    if (part == 1) return .55;
    if (part < 4) return .2 + .8 * (1 - smoothstep(-.28, -.1, y));
    if (part < 6) return .3 + .7 * smoothstep(-.14, -.01, y);
    if (part < 8) return .35 + .65 * max(smoothstep(-.12, .02, y), 1 - smoothstep(-.42, -.26, y));
    return .3 + .7 * max(smoothstep(-.12, .0, y), 1 - smoothstep(-.31, -.2, y));
}
// `at`, `n` on the part as sculpted; `m` the same in metres; `kind` its four fabrics; `paint` which picture, how much, how ribbed.
void Cloth(inout float3 c, float3 at, float3 n, float3 m, float4 kind, float3 paint)
{
    int part = clamp((int)(paint.x + .5), 0, 9);
    float4 box = CL_BOX[part], r = CL_RECT[part];
    float side = part > 1 && (part & 1) == 1 ? -1 : 1;
    float2 uv = float2((at.x - box.x) / box.y, (at.y - box.z) / box.w), along = m.xy;
    float level = 1;
    if (part < 2)
    {
        if (n.z < 0) r.x += r.z;
        level = smoothstep(.12, .4, abs(n.z));
        along.x += m.z * .8;
    }
    else
    {
        float a = atan2(at.x * side, at.z);
        uv.x = clamp(a / 6.2831853 + .5, .018, .982);
        along.x = a * .09;
    }
    float2 gx = ddx(uv), gy = ddy(uv);
    gx.x -= floor(gx.x + .5); gy.x -= floor(gy.x + .5);
    uv = clamp(uv, .004, .996);
    float4 made = SAMPLE_TEXTURE2D_GRAD(_Cloth, sampler_Cloth, r.xy + uv * r.zw, gx * r.zw, gy * r.zw);
    c = lerp(c, made.rgb, made.a * smoothstep(.4, .95, paint.y) * level);
    float amt = saturate(kind.x + kind.y + kind.z + kind.w * .6);
    c *= 1 + clWeave(kind, along, m) * step(.01, amt);
    float ribs = along.x * 95;
    c *= 1 - .2 * paint.z * step(.5, frac(ribs)) * clSeen(float2(ribs, 0));
    float3 q = part == 0 ? float3(m.x * 4.5, m.y * 15 + m.x * 7, m.z * 4.5) : m * float3(6, 19, 6);
    q.y += 1.6 * clNoise(m * 7 + part * 3.7);
    q += part * 9.1;
    float slope = (clNoise(q) - clNoise(q + float3(0, .3, 0))) * clCrease(part, at.y) * amt;
    float soft = fwidth(slope) + .004;
    c *= 1 + .11 * smoothstep(.07 - soft, .07 + soft, slope) - .13 * smoothstep(.07 - soft, .07 + soft, -slope) - .13 * smoothstep(.15 - soft, .15 + soft, -slope);
}
void Edge(inout float3 c, float4 e)
{
    float w = max(fwidth(e.a) * .75, .01);
    c = max(c + e.rgb * (smoothstep(.5 - w, .5 + w, e.a) - e.a), 0);
}
float pdHash(float2 p) { float3 q = frac(p.xyx * float3(.1031, .11369, .13787)); q += dot(q, q.yzx + 19.19); return frac((q.x + q.y) * q.z); }
float pdNoise(float2 p)
{
    float2 i = floor(p), u = frac(p); u = u * u * (3 - 2 * u);
    return lerp(lerp(pdHash(i), pdHash(i + float2(1, 0)), u.x), lerp(pdHash(i + float2(0, 1)), pdHash(i + 1), u.x), u.y);
}
// Blood soaking into cloth and running down it.
void Soak(inout float3 c, float3 here, float cloth)
{
    float2 uv = here.xy + here.z * float2(.73, .47);
    float coarse = pdNoise(uv * 63) - .5, grain = pdNoise(uv * 267) - .5;
    float core = 0, wick = 0, wet = 0, rim = 0, glint = 0, wide = _MarkSize.x;
    float3 down = _MarkDown.xyz, axis = abs(down.x) < .8 ? float3(1, 0, 0) : float3(0, 1, 0);
    float3 across = normalize(axis - down * dot(axis, down));
    for (int j = 0; j < (int)_MarkN; j++)
    {
        float4 mark = _Marks[j];
        if (mark.w < 0) continue;
        float3 delta = (here - mark.xyz) / _MarkAges[j].x;
        float along = dot(delta, down), x = dot(delta, across), depth = abs(dot(delta, cross(down, across)));
        if (depth > .16 || along < -.16 || along > .46 || abs(x) > .21) continue;
        float age = sqrt(mark.w), seed = pdHash(mark.xy * 87 + mark.z * 27);
        float d = length(float3(x, along * (along > 0 ? .86 : 1.25), depth));
        float ragged = coarse * .017 + grain * .007 + .008 * sin(55 * x + 21 * along + seed * 10);
        core = max(core, 1 - smoothstep(.027, .055, d + ragged * .55));
        float radius = (.055 + age * (.048 + .021 * seed)) * wide, edge = d + ragged;
        wick = max(wick, 1 - smoothstep(radius * .8, radius * 1.22, edge));
        wet = max(wet, 1 - smoothstep(radius * .61, radius * .99, edge));
        rim = max(rim, 1 - smoothstep(.042, .065, edge));
        if (along < .012 || depth > .105) continue;
        float zfade = 1 - smoothstep(.055, .105, depth), drift = .008 * sin(23 * along + seed * 25) + .003 * sin(61 * along + seed * 11);
        for (int k = 0; k < 3; k++)
        {
            float lane = k - 1.0, phase = frac(seed + k * .327);
            float span = (.03 + age * (.264 + .052 * seed)) * (1 - abs(lane) * (.22 + .52 * phase));
            if (along > span + .016) continue;
            float rel = saturate(along / span);
            float offset = lane * (.036 + .023 * phase) + drift * (1 - .35 * lane) + .003 * sin(along * 41 + phase * 14);
            float lateral = x - offset, width = (.009 - .004 * abs(lane)) * (1 - .55 * rel) * (1 + .22 * sin(73 * along + phase * 9));
            float tip = length(float2(lateral, (along - span) * .63)) - .009 * (1 - abs(lane) * .45);
            float uneven = min(tip, max(abs(lateral) - width, along - span)) + .003 * coarse + .0018 * grain;
            wick = max(wick, (1 - smoothstep(.001, .014, uneven)) * zfade);
            wet = max(wet, (1 - smoothstep(-.002, .003, uneven)) * zfade);
            glint = max(glint, (1 - smoothstep(0, .0016, abs(lateral + .52 * width))) * smoothstep(.25, .8, rel) * zfade * (1 - smoothstep(span - .004, span, along)));
        }
    }
    float mask = smoothstep(.03, .73, cloth);
    float3 dye = lerp(c, c * float3(.26, .06, .08) + float3(.042, .001, .004), wick * mask);
    float3 wine = lerp(float3(.145, .004, .009), float3(.034, .001, .003), rim) * (1 + .22 * coarse + .18 * grain);
    c = lerp(dye, wine, wet * mask * .98) + float3(.18, .026, .017) * glint * wet * mask;
    c = lerp(c, float3(.009, .0004, .001), core * (.85 - .12 * grain));
}
float dotRnd(float3 p) { p = frac(p * .1031); p += dot(p, p.zyx + 31.32); return frac((p.x + p.y) * p.z); }
float dotNoise(float3 p)
{
    float3 i = floor(p), f = frac(p); f = f * f * (3 - 2 * f);
    return lerp(lerp(lerp(dotRnd(i), dotRnd(i + float3(1, 0, 0)), f.x), lerp(dotRnd(i + float3(0, 1, 0)), dotRnd(i + float3(1, 1, 0)), f.x), f.y),
        lerp(lerp(dotRnd(i + float3(0, 0, 1)), dotRnd(i + float3(1, 0, 1)), f.x), lerp(dotRnd(i + float3(0, 1, 1)), dotRnd(i + 1), f.x), f.y), f.z);
}
// Small holes on arms, legs and hips.
void Dots(inout float3 c, float3 here)
{
    float hole = 0, ring = 0, soak = 0, rag = dotNoise(here * 170) - .5, wide = dotNoise(here * 60) - .5;
    for (int i = 0; i < (int)_MarkN; i++)
    {
        float age = _MarkAges[i].x;
        if (age < 0) continue;
        float r = _Marks[i].w, old = sqrt(age);
        float3 q = here - _Marks[i].xyz;
        float d = length(q);
        if (d > .4) continue;
        float e = d / r + rag * .5;
        hole = max(hole, 1 - smoothstep(.62, .8, e));
        ring = max(ring, 1 - smoothstep(1.15, 1.45, e));
        soak = max(soak, 1 - smoothstep(.85, 1.1, (d / r + wide * 1.1) / (1.5 + .9 * old)));
        float along = dot(q, _MarkDown.xyz), far = r * (1.5 + 7 * old);
        if (along > 0 && along < far)
        {
            float off = length(q - _MarkDown.xyz * along) + wide * .006;
            soak = max(soak, 1 - smoothstep(.75, 1, off / (r * .42 * (1 - .6 * along / far))));
        }
    }
    c = lerp(c, float3(.13, .006, .008), soak * .92);
    c = lerp(c, float3(.27, .012, .012), ring);
    c = lerp(c, float3(.012, .001, .001), hole);
}
#endif
