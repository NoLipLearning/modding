// A raccoon: bones out of a table with a row for each animal, and a coat worked out from where a point sits on it at
// rest. Word for word raccoonRig.ts, with left and right as they are there.
Texture2D<float4> _FurBones;
float3 _FurHeadC, _FurEyeL, _FurEyeR;
float4 _FurHeadK;
float _FurRow, _FurTail0, _FurSock, _FurBodyY;
#define FUR_MOOD 96
#define FUR_WOUNDS 5
float3x4 FurBone(float b)
{
    int x = (int)(b + 0.5) * 3, y = (int)(_FurRow + 0.5);
    return float3x4(_FurBones.Load(int3(x, y, 0)), _FurBones.Load(int3(x + 1, y, 0)), _FurBones.Load(int3(x + 2, y, 0)));
}
float4 FurMood() { return _FurBones.Load(int3(FUR_MOOD, (int)(_FurRow + 0.5), 0)); }
/// `p` and `n` come in and go out mirrored, as Unity has everything.
void FurShape(inout float3 p, inout float3 n, float4 bone, float4 weight, float kind)
{
    float3x4 m = FurBone(bone.x) * weight.x + FurBone(bone.y) * weight.y + FurBone(bone.z) * weight.z + FurBone(bone.w) * weight.w;
    p = mul(m, float4(-p.x, p.yz, 1)); n = normalize(mul((float3x3)m, float3(-n.x, n.yz)));
    int k = (int)(kind + 0.5);
    float gone = FurMood().z;
    if (k == 2 && (gone == 1 || gone == 3) || k == 0 && gone > 1.5) p = float3(0, -9, 0);
    p.x = -p.x; n.x = -n.x;
}
float FurEl(float2 p, float2 c, float2 r, float a) { p -= c; float s = sin(a), q = cos(a); return length(float2(q * p.x + s * p.y, -s * p.x + q * p.y) / r); }
float FurIn(float d) { float w = max(fwidth(d), 0.02); return 1 - smoothstep(1 - w, 1 + w, d); }
float FurOver(float a) { float w = max(fwidth(a), 0.0006); return smoothstep(-w, w, a); }
float FurWet(float3 p, float3 c, float r) { float d = length(p - c) / r; d += 0.16 * sin(p.x * 95 + p.y * 70) * sin(p.z * 88 + p.y * 50); return FurIn(d); }
float3 FurCoat(float3 at, float3 n, int k, float4 mood, out float glow)
{
    glow = 0;
    const float3 grey = float3(0.265, 0.232, 0.2), back = float3(0.15, 0.128, 0.112), pale = float3(0.78, 0.72, 0.61), mask = float3(0.03, 0.026, 0.025);
    if (k == 0)
    {
        float ax = abs(at.x), yy = at.y - _FurBodyY;
        float3 c = lerp(grey, back, FurIn(length(float2(ax / 0.088, (yy - 0.115) / 0.075))));
        c = lerp(c, pale * 0.86, FurIn(length(float2(ax / 0.078, (yy + 0.105) / 0.085))));
        c = lerp(c, pale * 0.86, FurIn(length(float2(at.x / 0.056, (at.y - _FurHeadC.y + 0.085) / 0.075))) * step(_FurHeadC.z - 0.09, at.z) * step(0, n.z));
        return c;
    }
    if (k == 3) return mask * 1.7;
    if (k == 1)
    {
        float3 p = (at - _FurHeadC) / _FurHeadK.x;
        float ax = abs(p.x), m = mood.x, front = FurOver(p.z + 0.004);
        float2 q = float2(ax, p.y);
        float3 c = lerp(grey, back, FurOver((p.y - 0.05) * 0.6) * FurOver(0.03 - p.z));
        c = lerp(c, pale, FurIn(FurEl(q, float2(0.05, 0.041 - 0.004 * m), float2(0.053, 0.0155), -0.3 + 0.42 * m)) * front);
        c = lerp(c, pale, FurIn(FurEl(q, float2(0.05, -0.052), float2(0.077, 0.034), 0.12)) * FurOver(p.z + 0.02));
        c = lerp(c, pale, FurIn(length(float2(ax / 0.036, (p.y + 0.032) / 0.034))) * FurOver(p.z - 0.05));
        c = lerp(c, mask, FurIn(FurEl(q, float2(0.057, -0.003), float2(0.049, 0.0285), -0.3 + 0.72 * m)) * front * FurOver(max(ax - 0.021, 0.074 - p.z)));
        c = lerp(c, back * 0.62, FurIn(length(float2(ax / 0.0115, (p.y - 0.034) / 0.05))) * front * FurOver(p.y + 0.0145));
        float my = -0.047 + 0.02 * smoothstep(0.004, 0.044, ax);
        float line1 = (1 - smoothstep(0.0011, 0.0021, abs(p.y - my))) * step(ax, 0.036) * step(0.03, p.z);
        line1 = max(line1, (1 - smoothstep(0.0008, 0.0016, ax)) * step(my, p.y) * step(p.y, -0.026) * step(0.07, p.z));
        c = lerp(c, mask, line1 * (1 - mood.w) * 0.85);
        float gum = FurOver((-n.y - 0.62) * 0.05) * FurIn(length(float2(ax / 0.027, (p.z - 0.07) / 0.05))) * step(p.y, -0.034);
        return lerp(c, float3(0.045, 0.024, 0.024), gum * mood.w);
    }
    if (k == 8) return lerp(pale, float3(0.42, 0.1, 0.11), FurOver((n.y - 0.35) * 0.05) * mood.w);
    if (k == 7)
    {
        float rim = FurOver((at.y - _FurHeadC.y) / _FurHeadK.x - 0.095);
        return lerp(lerp(back, float3(0.33, 0.2, 0.175), FurOver((n.z - 0.35) * 0.05)), pale, rim);
    }
    if (k == 2)
    {
        float z = (_FurTail0 - at.z) / 0.056;
        float3 c = lerp(mask * 1.6, grey * 1.15, FurOver((abs(frac(z * 0.62 + 0.08) - 0.5) - 0.24) * 0.06));
        return lerp(c, mask * 1.6, FurOver((z - 5.75) * 0.05));
    }
    if (k == 5) return float3(0.9, 0.86, 0.74);
    if (k == 6)
    {
        float3 p = (at - _FurHeadC) / _FurHeadK.x;
        glow = 0.35 * FurIn(length(float2(p.x / 0.0055, (p.y + 0.011) / 0.0026)));
        return float3(0.014, 0.012, 0.013);
    }
    float3 e = at.x < 0 ? _FurEyeL : _FurEyeR;
    float2 r = (at.xy - e.xy) / _FurHeadK.y;
    glow = FurIn(length((r - float2(-0.3, 0.36)) / 0.25)) + 0.35 * FurIn(length((r - float2(0.28, -0.34)) / 0.12));
    return float3(0.011, 0.008, 0.007);
}
/// The animal, then the blood.
float3 FurPaint(float3 at, float3 n, float kind, out float glow)
{
    float4 mood = FurMood();
    int k = (int)(kind + 0.5);
    float3 c = FurCoat(at, n, k, mood, glow);
    if (k == 0) c = lerp(c, float3(0.03, 0.026, 0.025) * 1.7, FurOver(_FurSock - at.y) * FurOver((kind - 0.2) * 0.05));
    const float3 red = float3(0.33, 0.012, 0.016), deep = float3(0.1, 0.004, 0.006);
    if (k != 4)
        for (int i = 0; i < FUR_WOUNDS; i++)
        {
            float on = i + 0.5 > mood.y ? 0 : 1;
            float4 h = _FurBones.Load(int3(FUR_MOOD + 1 + i, (int)(_FurRow + 0.5), 0));
            float a = FurWet(at, h.xyz, max(h.w, 1e-4)) * on;
            c = lerp(c, red, a);
            glow *= 1 - a;
            c = lerp(c, deep, FurIn(length(at - h.xyz) / max(min(0.02, h.w * 0.42), 1e-4)) * on);
        }
    if (k == 4 && (mood.y > 0.5 || mood.z > 1.5)) glow *= 0.4;
    if (mood.z > 1.5)
    {
        if (k == 1) { float a = FurWet((at - _FurHeadC) / _FurHeadK.x, float3(0, -0.045, -0.1), 0.085); c = lerp(c, red, a); glow *= 1 - a; }
        if (k == 2) c = lerp(c, red, FurWet(at, float3(0, _FurBodyY + 0.05, _FurTail0 + 0.02), 0.085));
        if (k == 3) c = lerp(c, red, FurOver((at.y - 0.036) * 0.05));
    }
    return c;
}
