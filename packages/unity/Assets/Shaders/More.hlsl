#ifndef PD_MORE_INCLUDED
#define PD_MORE_INCLUDED
// The shader code of today's browser game that Paint.shader does not have yet, sum for sum, as plain functions.
// Everything here starts with Pd (functions) or _Pd (what C# hands over), so it can be included anywhere.
// `node tools/unity/shaders/check.mjs` holds the looks against the browser's own code, pixel by pixel. Not in that check: the
// one-line sums (things that shine, PdThickWall, point sizes, PdClothCorner, PdMetres). Not yet compiled by Unity itself.
//
// READ FIRST
// - Places on a thing ("at", "skin", "rest") are in today's numbers: left and right swapped back, x = -x, the way
//   Paint.shader does it for `skin`. So are the numbers in the arrays (wounds, bones, smoke, water).
// - Colours go in and out linear, except where it says "display".
// - Order on a person's clothes and skin, after picture x tint x corner colour:
//     PdEdge, PdCloth, PdStain (only up to 8 stains on that part), then PdDots, then PdShine, then the light.
//   Loose cloth: its holes (Paint.shader), then PdHanging.
//
// EVERY MATERIAL WITH SHADER CODE OF ITS OWN (packages/client/src/render/)
//  file                    what it does on screen                              here / where it is
//  sculpt/fabric.ts        clothes: painted seams and pockets, weave, folds    PdCloth, PdShine
//                          the same weave on robes, aprons, coats, sleeves     PdHanging
//  sculpt/clothDetail.ts   blood soaking into cloth and running down it        PdStain
//  sculpt/dots.ts          small bullet holes on arms, legs and hips           PdDots
//  sculpt/edges.ts         sharp hairline, collar, vest and shoe edges         PdEdge
//  sculpt/body.ts          right light on a shoe when the ankle bends          PdTurnNormal
//  raccoonRig.ts           raccoons: bones from a picture, fur, face, wounds   PdRaccoonBones, PdRaccoonGone, PdRaccoon
//  water/waterSurface.ts   lumpy round edge of the water on the ground         PdWaterEdge
//  dyeSmoke.ts             pink puffs from the bank's dye pack                 PdDyeLeft, PdDyePuff
//  flames.ts               orange glow on the ground under a fire              PdFireGlow
//  sprayMist.ts            burning orange edges when you are pepper sprayed    PdSting
//  gore.ts                 blood drops stay small right by the camera          PdDropWidth (cut round: Paint.shader _Round)
//  streetProps.ts          lamps and screens that shine; litter that glows     PdLampGlow, PdLitterGlow
//  partKit.ts              small models with a little light of their own       PdBakedGlow
//  stationKit.ts           station things that shine in their own colour       PdSelfLit
//  libraryPlace.ts         library lamps, light kept in the corners            PdLibraryGlow
//  interiorView.ts         walls a hand thicker in the shadow only             PdThickWall
//  bodycamPass.ts          the lens. Lens.shader has the bend, colour split, brightness, grade, grain and dark corners,
//                          Ink.shader the ink lines. Still missing there: smoke, hose water on the glass, blood on the
//                          glass, dye and sugar on the glass, the powder trip, glow round lights, jerky blocks, roll,
//                          damage, flash, the replay's look, fade         PdBodycam (all of it), or its parts by name
//  lensDrops.ts            blood drops on the lens                             PdLensBlood
//  handSculpt.ts           hands shine in their corner colours                 Paint.shader _Self (stage.ts selfLight)
//  faceBend.ts, clothHoles.ts, dogFall.ts                                      Paint.shader
//  bodyLight.ts            soft light on people                                Paint.shader (always night there: see PdBodyLight)
//                          faces never burn out                                Lens.shader (PdRollOff is the browser's own)
//  faceKit.ts              eyes that look aside, blink and pop                 Paint.shader _Eyes
//  sky.ts                  sky, stars, clouds, moon and sun, far tree line     Sky.shader
//  batch.ts                no shader code, it only passes other materials on
//  preview/k9Film.ts, preview/k9Dogs.ts                                        preview pages, not in the game
//
// WHAT stage.ts HAS TO SEND FOR THESE, AND DOES NOT YET
// - Corner data: pdCloth4 and pdPaint (cloth), pdEdge (edges), pdMask (stain), cellAt (water), glow (litter, library),
//   look (dye smoke), bone, boneW, kind, iRow (raccoons).
// - Materials with `uniforms` of their own (sting, dye smoke, fire glow) are skipped: `if (own) return 0`.
// - `self` is 0.18 for everything that adds light in its corner colours. Real numbers: street lamps 1.2, partKit 0.18,
//   stationKit whatever `selfLit` was called with. Litter and library take theirs from `glow`, not from the colour.

static const float PD_PI2 = 6.2831853;

// ============================================================ clothes (sculpt/fabric.ts)
Texture2D _PdPicture; // uPaint: this person's own painted clothes
SamplerState sampler_PdPicture;

// Per part (spine, hips, shoulders, elbows, hips of the legs, knees; left then right).
static const float4 PD_BOX[10] = {
    float4(-0.3, 0.6, -0.12, 0.76), float4(-0.27, 0.54, -0.18, 0.3),
    float4(-0.11, 0.22, -0.34, 0.45), float4(-0.11, 0.22, -0.34, 0.45),
    float4(-0.1, 0.2, -0.33, 0.43), float4(-0.1, 0.2, -0.33, 0.43),
    float4(-0.12, 0.24, -0.5, 0.62), float4(-0.12, 0.24, -0.5, 0.62),
    float4(-0.1, 0.2, -0.53, 0.62), float4(-0.1, 0.2, -0.53, 0.62)
};
static const float4 PD_RECT[10] = {
    float4(0, 0, 0.5, 0.50435), float4(0, 0.50435, 0.5, 0.2087),
    float4(0, 0.71304, 0.25, 0.28696), float4(0, 0.71304, 0.25, 0.28696),
    float4(0.25, 0.71304, 0.25, 0.28696), float4(0.25, 0.71304, 0.25, 0.28696),
    float4(0.5, 0.71304, 0.25, 0.28696), float4(0.5, 0.71304, 0.25, 0.28696),
    float4(0.75, 0.71304, 0.25, 0.28696), float4(0.75, 0.71304, 0.25, 0.28696)
};

float PdHash3(float3 p) { p = frac(p * float3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return frac((p.x + p.y) * p.z); }
float PdNoise3(float3 p)
{
    float3 i = floor(p), u = frac(p); u = u * u * u * (u * (u * 6 - 15) + 10);
    return lerp(
        lerp(lerp(PdHash3(i), PdHash3(i + float3(1, 0, 0)), u.x), lerp(PdHash3(i + float3(0, 1, 0)), PdHash3(i + float3(1, 1, 0)), u.x), u.y),
        lerp(lerp(PdHash3(i + float3(0, 0, 1)), PdHash3(i + float3(1, 0, 1)), u.x), lerp(PdHash3(i + float3(0, 1, 1)), PdHash3(i + float3(1, 1, 1)), u.x), u.y), u.z);
}
// 1 while a pattern of this many turns a pixel can be seen, 0 once it would only flicker.
float PdSeen(float2 turns) { float2 w = fwidth(turns); return 1 - smoothstep(0.22, 0.5, max(w.x, w.y)); }
// The weave: how much lighter or darker the cloth is here. k: cotton, denim, wool, shine. m: metres along the surface.
float PdWeave(float4 k, float2 m, float3 at)
{
    float soft = PdNoise3(at * 26) - 0.5;
    float grain = (PdNoise3(at * 210) - 0.5) * PdSeen(m * 210);
    float2 d = float2((m.x + m.y) * 120, 0);
    float twill = (abs(frac(d.x) - 0.5) * 2 - 0.5) * PdSeen(d);
    float2 s = m * float2(84, 100);
    float knit = (abs(frac(s.y + abs(frac(s.x) - 0.5)) - 0.5) * 2 - 0.5) * PdSeen(s);
    return k.x * (grain * 0.13 + soft * 0.05) + k.y * (twill * 0.13 + grain * 0.15 + soft * 0.17)
        + k.z * (knit * 0.15 + grain * 0.12 + soft * 0.07) + k.w * soft * 0.08;
}
// How creased the cloth is at height y of a part: most by the joints, where it bunches.
float PdCrease(int part, float y)
{
    if (part == 0) return 0.15 + 0.6 * smoothstep(0.3, 0.08, y);
    if (part == 1) return 0.55;
    if (part < 4) return 0.2 + 0.8 * smoothstep(-0.1, -0.28, y);
    if (part < 6) return 0.3 + 0.7 * smoothstep(-0.14, -0.01, y);
    if (part < 8) return 0.35 + 0.65 * max(smoothstep(-0.12, 0.02, y), smoothstep(-0.26, -0.42, y));
    return 0.3 + 0.7 * max(smoothstep(-0.12, 0, y), smoothstep(-0.2, -0.31, y));
}
// Vertex side: what PdCloth wants as `paint`, out of the corner data pdPaint as sent (0 to 255 each).
float3 PdClothCorner(float4 pdPaint) { return float3(pdPaint.x, pdPaint.y / 255 * (1 - pdPaint.w / 255), pdPaint.z / 255); }
// Vertex side: metres on the thing as drawn. `size`: how long the three columns of its matrix are.
float3 PdMetres(float3 at, float4x4 toWorld)
{
    float3x3 m = (float3x3)toWorld;
    return at * float3(length(mul(m, float3(1, 0, 0))), length(mul(m, float3(0, 1, 0))), length(mul(m, float3(0, 0, 1))));
}
// at, n: place and normal on the part as sculpted. m: PdMetres. kind: pdCloth4 (0 to 1 each). paint: PdClothCorner.
float3 PdCloth(float3 c, float3 at, float3 n, float3 m, float4 kind, float3 paint)
{
    int part = clamp((int)(paint.x + 0.5), 0, 9);
    float4 box = PD_BOX[part], r = PD_RECT[part];
    float side = part > 1 && (part & 1) == 1 ? -1 : 1;
    float2 uv = float2((at.x - box.x) / box.y, (at.y - box.z) / box.w), along = m.xy;
    float flat_ = 1;
    if (part < 2)
    {
        if (n.z < 0) r.x += r.z; // the back has a picture of its own
        flat_ = smoothstep(0.12, 0.4, abs(n.z));
        along.x += m.z * 0.8;
    }
    else
    {
        float a = atan2(at.x * side, at.z);
        uv.x = clamp(a / PD_PI2 + 0.5, 0.018, 0.982);
        along.x = a * 0.09;
    }
    float2 gx = ddx(uv), gy = ddy(uv);
    gx.x -= floor(gx.x + 0.5); gy.x -= floor(gy.x + 0.5);
    uv = clamp(uv, 0.004, 0.996);
    float4 made = _PdPicture.SampleGrad(sampler_PdPicture, r.xy + uv * r.zw, gx * r.zw, gy * r.zw);
    c = lerp(c, made.rgb, made.a * smoothstep(0.4, 0.95, paint.y) * flat_);
    float amt = saturate(kind.x + kind.y + kind.z + kind.w * 0.6);
    float3 worn = c * (1 + PdWeave(kind, along, m));
    float ribs = along.x * 95;
    worn *= 1 - 0.2 * paint.z * step(0.5, frac(ribs)) * PdSeen(float2(ribs, 0));
    // Folds run round a limb and slant; on the trunk they hang.
    float3 q = part == 0 ? float3(m.x * 4.5, m.y * 15 + m.x * 7, m.z * 4.5) : m * float3(6, 19, 6);
    q.y += 1.6 * PdNoise3(m * 7 + part * 3.7);
    q += part * 9.1;
    // Lit from above, in steps like everything else: a pale top to each fold and a dark underside.
    float slope = (PdNoise3(q) - PdNoise3(q + float3(0, 0.3, 0))) * PdCrease(part, at.y) * amt;
    float soft = fwidth(slope) + 0.004;
    worn *= 1 + 0.11 * smoothstep(0.07 - soft, 0.07 + soft, slope)
        - 0.13 * smoothstep(0.07 - soft, 0.07 + soft, -slope) - 0.13 * smoothstep(0.15 - soft, 0.15 + soft, -slope);
    return amt > 0.01 ? worn : c;
}
// Leather, nylon, tape. nView and eyeView: the normal and the way to the camera, both as the camera sees them
// (mul((float3x3)UNITY_MATRIX_V, ...)). shine: pdCloth4.w.
float3 PdShine(float3 c, float shine, float3 nView, float3 eyeView)
{
    float gl = dot(nView, normalize(float3(-0.3, 0.75, 0) + normalize(eyeView)));
    return shine > 0.01 ? c + (c * 0.55 + 0.035) * shine * smoothstep(0.9, 0.925, gl) : c;
}
// Cloth that hangs free of the body. kind (uKind): cotton (1,0,0,0), twill (0.5,0.45,0,0), wool (0,0,1,0). m: PdMetres.
float3 PdHanging(float3 c, float4 kind, float3 m) { return c * (1 + PdWeave(kind, float2(m.x + m.z * 0.8, m.y), m)); }

// ============================================================ sharp edges (sculpt/edges.ts)
// edge: the corner data pdEdge: the other colour minus this one, and how much of it there is.
float3 PdEdge(float3 c, float4 edge)
{
    float w = max(fwidth(edge.a) * 0.75, 0.01);
    return max(c + edge.rgb * (smoothstep(0.5 - w, 0.5 + w, edge.a) - edge.a), 0);
}

// ============================================================ blood in cloth (sculpt/clothDetail.ts)
float4 _PdStainAt[8];  // pdCenters: place on the part, and how far it has soaked (0 to 1; under 0: not yet)
float _PdStainSize[8]; // pdSize
float _PdStainN;       // pdCount
float4 _PdStainDown;   // pdDown: which way is down for this part; w: pdWidth (1 as it is now)
float PdHash2(float2 p)
{
    float3 q = frac(p.xyx * float3(0.1031, 0.11369, 0.13787));
    q += dot(q, q.yzx + 19.19);
    return frac((q.x + q.y) * q.z);
}
float PdNoise2(float2 p)
{
    float2 i = floor(p), u = frac(p); u = u * u * (3 - 2 * u);
    return lerp(lerp(PdHash2(i), PdHash2(i + float2(1, 0)), u.x), lerp(PdHash2(i + float2(0, 1)), PdHash2(i + float2(1, 1)), u.x), u.y);
}
// at: place on the part as sculpted. mask: the corner data pdMask (1 on cloth, 0 on skin).
float3 PdStain(float3 c, float3 at, float mask)
{
    float2 uv = at.xy + at.z * float2(0.73, 0.47);
    float coarse = PdNoise2(uv * 63) - 0.5, grain = PdNoise2(uv * 267) - 0.5;
    float core = 0, wick = 0, wet = 0, rim = 0, glint = 0;
    float3 down = _PdStainDown.xyz, axis = abs(down.x) < 0.8 ? float3(1, 0, 0) : float3(0, 1, 0);
    float3 across = normalize(axis - down * dot(axis, down));
    for (int j = 0; j < 8; j++)
    {
        float4 mark = _PdStainAt[j];
        if (j >= (int)_PdStainN || mark.w < 0) continue;
        float3 delta = (at - mark.xyz) / _PdStainSize[j];
        float along = dot(delta, down), x = dot(delta, across), depth = abs(dot(delta, cross(down, across)));
        if (depth > 0.16 || along < -0.16 || along > 0.46 || abs(x) > 0.21) continue;
        float age = sqrt(mark.w), seed = PdHash2(mark.xy * 87 + mark.z * 27);
        float d = length(float3(x, along * (along > 0 ? 0.86 : 1.25), depth));
        float ragged = coarse * 0.017 + grain * 0.007 + 0.008 * sin(55 * x + 21 * along + seed * 10);
        core = max(core, 1 - smoothstep(0.027, 0.055, d + ragged * 0.55));
        float radius = (0.055 + age * (0.048 + 0.021 * seed)) * _PdStainDown.w, edge = d + ragged;
        wick = max(wick, 1 - smoothstep(radius * 0.8, radius * 1.22, edge));
        wet = max(wet, 1 - smoothstep(radius * 0.61, radius * 0.99, edge));
        rim = max(rim, 1 - smoothstep(0.042, 0.065, edge));
        if (along < 0.012 || depth > 0.105) continue;
        // Three runs toward the ground.
        float zfade = 1 - smoothstep(0.055, 0.105, depth);
        float drift = 0.008 * sin(23 * along + seed * 25) + 0.003 * sin(61 * along + seed * 11);
        for (int k = 0; k < 3; k++)
        {
            float lane = k - 1.0, phase = frac(seed + k * 0.327);
            float span = (0.03 + age * (0.264 + 0.052 * seed)) * (1 - abs(lane) * (0.22 + 0.52 * phase));
            if (along > span + 0.016) continue;
            float rel = saturate(along / span);
            float lateral = x - (lane * (0.036 + 0.023 * phase) + drift * (1 - 0.35 * lane) + 0.003 * sin(along * 41 + phase * 14));
            float width = (0.009 - 0.004 * abs(lane)) * (1 - 0.55 * rel) * (1 + 0.22 * sin(73 * along + phase * 9));
            float tip = length(float2(lateral, (along - span) * 0.63)) - 0.009 * (1 - abs(lane) * 0.45);
            float uneven = min(tip, max(abs(lateral) - width, along - span)) + 0.003 * coarse + 0.0018 * grain;
            wick = max(wick, (1 - smoothstep(0.001, 0.014, uneven)) * zfade);
            wet = max(wet, (1 - smoothstep(-0.002, 0.003, uneven)) * zfade);
            glint = max(glint, (1 - smoothstep(0, 0.0016, abs(lateral + 0.52 * width))) * smoothstep(0.25, 0.8, rel) * zfade * (1 - smoothstep(span - 0.004, span, along)));
        }
    }
    mask = smoothstep(0.03, 0.73, mask);
    float3 dye = lerp(c, c * float3(0.26, 0.06, 0.08) + float3(0.042, 0.001, 0.004), wick * mask);
    float3 wine = lerp(float3(0.145, 0.004, 0.009), float3(0.034, 0.001, 0.003), rim) * (1 + 0.22 * coarse + 0.18 * grain);
    c = lerp(dye, wine, wet * mask * 0.98) + float3(0.18, 0.026, 0.017) * glint * wet * mask;
    return lerp(c, float3(0.009, 0.0004, 0.001), core * (0.85 - 0.12 * grain));
}

// ============================================================ small bullet holes (sculpt/dots.ts)
float4 _PdDotAt[8]; // dotAt: place, and how big (metres)
float _PdDotAge[8]; // dotAge: 0 to 1 over 8 seconds; under 0: not yet
float _PdDotN;      // dotN
float4 _PdDotDown;  // dotDown
float PdDotHash(float3 p) { p = frac(p * 0.1031); p += dot(p, p.zyx + 31.32); return frac((p.x + p.y) * p.z); }
float PdDotNoise(float3 p)
{
    float3 i = floor(p), f = frac(p); f = f * f * (3 - 2 * f);
    return lerp(
        lerp(lerp(PdDotHash(i), PdDotHash(i + float3(1, 0, 0)), f.x), lerp(PdDotHash(i + float3(0, 1, 0)), PdDotHash(i + float3(1, 1, 0)), f.x), f.y),
        lerp(lerp(PdDotHash(i + float3(0, 0, 1)), PdDotHash(i + float3(1, 0, 1)), f.x), lerp(PdDotHash(i + float3(0, 1, 1)), PdDotHash(i + float3(1, 1, 1)), f.x), f.y), f.z);
}
// at: place on the part x the part's own scale (dotScale) x 0.90816 (BODY_SCALE).
float3 PdDots(float3 c, float3 at)
{
    float hole = 0, ring = 0, soak = 0;
    float rag = PdDotNoise(at * 170) - 0.5, wide = PdDotNoise(at * 60) - 0.5;
    for (int i = 0; i < 8; i++)
    {
        if (i >= (int)_PdDotN || _PdDotAge[i] < 0) continue;
        float r = _PdDotAt[i].w, old = sqrt(_PdDotAge[i]);
        float3 q = at - _PdDotAt[i].xyz;
        float d = length(q);
        if (d > 0.4) continue;
        float e = d / r + rag * 0.5;
        hole = max(hole, 1 - smoothstep(0.62, 0.8, e));
        ring = max(ring, 1 - smoothstep(1.15, 1.45, e));
        soak = max(soak, 1 - smoothstep(0.85, 1.1, (d / r + wide * 1.1) / (1.5 + 0.9 * old)));
        // One run of blood, thinner as it goes.
        float along = dot(q, _PdDotDown.xyz), far = r * (1.5 + 7 * old);
        if (along > 0 && along < far)
        {
            float off = length(q - _PdDotDown.xyz * along) + wide * 0.006;
            soak = max(soak, 1 - smoothstep(0.75, 1, off / (r * 0.42 * (1 - 0.6 * along / far))));
        }
    }
    c = lerp(c, float3(0.13, 0.006, 0.008), soak * 0.92);
    c = lerp(c, float3(0.27, 0.012, 0.012), ring);
    return lerp(c, float3(0.012, 0.001, 0.001), hole);
}

// ============================================================ the ankle (sculpt/body.ts)
// Vertex side. A normal turned by bones that also stretch: the leg is drawn much wider than high, and a shoe bent by
// 6 degrees was lit as if it were bent by 45. m: the bones' matrices, mixed. Paint.shader's Shape has `to += mul(m, n)`.
float3 PdTurnNormal(float3x3 m, float3 n)
{
    float3x3 c = float3x3(cross(m[1], m[2]), cross(m[2], m[0]), cross(m[0], m[1]));
    return normalize(mul(c, n)) * (dot(m[0], c[0]) < 0 ? -1 : 1);
}

// ============================================================ raccoons (raccoonRig.ts)
Texture2D<float4> _PdBones; // bones: 102 wide, a row for each raccoon. 32 x 3 for the bones, its mood, then 5 wounds
float4 _PdHeadC;   // headC
float4 _PdHeadK;   // headK: x how big the head is, y the eyes
float4 _PdEyeL, _PdEyeR; // eyeL, eyeR
float4 _PdFur;     // x tail0, y sock, z bodyY

float3x4 PdRaccoonBone(float b, int row)
{
    int x = (int)(b + 0.5) * 3;
    return float3x4(_PdBones.Load(int3(x, row, 0)), _PdBones.Load(int3(x + 1, row, 0)), _PdBones.Load(int3(x + 2, row, 0)));
}
// Vertex side: moves a corner. row: iRow + 0.5, cut to a whole number. Turn the normal with (float3x3) of it and make it one long.
float3x4 PdRaccoonBones(float4 bone, float4 weight, int row)
{
    return PdRaccoonBone(bone.x, row) * weight.x + PdRaccoonBone(bone.y, row) * weight.y
        + PdRaccoonBone(bone.z, row) * weight.z + PdRaccoonBone(bone.w, row) * weight.w;
}
float4 PdRaccoonMood(int row) { return _PdBones.Load(int3(96, row, 0)); }
// Vertex side: a tail or a body that has been blown off shrinks to a point far below, which draws nothing.
float3 PdRaccoonGone(float3 at, float kind, float4 mood)
{
    int k = (int)(kind + 0.5);
    return (k == 2 && (mood.z == 1 || mood.z == 3)) || (k == 0 && mood.z > 1.5) ? float3(0, -9, 0) : at;
}
float PdEl(float2 p, float2 c, float2 r, float a) { p -= c; float s = sin(a), q = cos(a); return length(float2(q * p.x + s * p.y, -s * p.x + q * p.y) / r); }
float PdIn1(float d) { float w = max(fwidth(d), 0.02); return smoothstep(1 + w, 1 - w, d); }
float PdOver(float a) { float w = max(fwidth(a), 0.0006); return smoothstep(-w, w, a); }
float PdWetAt(float3 p, float3 c, float r) { float d = length(p - c) / r; d += 0.16 * sin(p.x * 95 + p.y * 70) * sin(p.z * 88 + p.y * 50); return PdIn1(d); }
float3 PdFur(float3 rest, float3 restN, float kind, float4 mood, out float glow)
{
    glow = 0;
    int k = (int)(kind + 0.5);
    float3 grey = float3(0.265, 0.232, 0.2), back = float3(0.15, 0.128, 0.112), pale = float3(0.78, 0.72, 0.61), mask = float3(0.03, 0.026, 0.025);
    float3 c = mask * 1.7; // 3: the paws
    float3 p = (rest - _PdHeadC.xyz) / _PdHeadK.x;
    if (k == 0) // the body
    {
        float ax = abs(rest.x), yy = rest.y - _PdFur.z;
        c = lerp(grey, back, PdIn1(length(float2(ax / 0.088, (yy - 0.115) / 0.075))));
        c = lerp(c, pale * 0.86, PdIn1(length(float2(ax / 0.078, (yy + 0.105) / 0.085))) * step(kind, 0.3));
        c = lerp(c, pale * 0.86, PdIn1(length(float2(rest.x / 0.056, (rest.y - _PdHeadC.y + 0.085) / 0.075))) * step(_PdHeadC.z - 0.09, rest.z) * step(0, restN.z));
        c = lerp(c, mask * 1.7, PdOver(_PdFur.y - rest.y) * PdOver((kind - 0.2) * 0.05));
    }
    else if (k == 1) // the head: brows, muzzle, mask, stripe, mouth
    {
        float ax = abs(p.x), m = mood.x, front = PdOver(p.z + 0.004);
        float2 q = float2(ax, p.y);
        c = lerp(grey, back, PdOver((p.y - 0.05) * 0.6) * PdOver(0.03 - p.z));
        c = lerp(c, pale, PdIn1(PdEl(q, float2(0.05, 0.041 - 0.004 * m), float2(0.053, 0.0155), -0.3 + 0.42 * m)) * front);
        c = lerp(c, pale, PdIn1(PdEl(q, float2(0.05, -0.052), float2(0.077, 0.034), 0.12)) * PdOver(p.z + 0.02));
        c = lerp(c, pale, PdIn1(length(float2(ax / 0.036, (p.y + 0.032) / 0.034))) * PdOver(p.z - 0.05));
        c = lerp(c, mask, PdIn1(PdEl(q, float2(0.057, -0.003), float2(0.049, 0.0285), -0.3 + 0.72 * m)) * front * PdOver(max(ax - 0.021, 0.074 - p.z)));
        c = lerp(c, back * 0.62, PdIn1(length(float2(ax / 0.0115, (p.y - 0.034) / 0.05))) * front * PdOver(p.y + 0.0145));
        float my = -0.047 + 0.02 * smoothstep(0.004, 0.044, ax);
        float mouth = smoothstep(0.0021, 0.0011, abs(p.y - my)) * step(ax, 0.036) * step(0.03, p.z);
        mouth = max(mouth, smoothstep(0.0016, 0.0008, ax) * step(my, p.y) * step(p.y, -0.026) * step(0.07, p.z));
        c = lerp(c, mask, mouth * (1 - mood.w) * 0.85);
        float gum = PdOver((-restN.y - 0.62) * 0.05) * PdIn1(length(float2(ax / 0.027, (p.z - 0.07) / 0.05))) * step(p.y, -0.034);
        c = lerp(c, float3(0.045, 0.024, 0.024), gum * mood.w);
    }
    else if (k == 8) c = lerp(pale, float3(0.42, 0.1, 0.11), PdOver((restN.y - 0.35) * 0.05) * mood.w); // the jaw and tongue
    else if (k == 7) c = lerp(lerp(back, float3(0.33, 0.2, 0.175), PdOver((restN.z - 0.35) * 0.05)), pale, PdOver((rest.y - _PdHeadC.y) / _PdHeadK.x - 0.095)); // the ears
    else if (k == 2) // the tail's rings
    {
        float z = (_PdFur.x - rest.z) / 0.056;
        c = lerp(mask * 1.6, grey * 1.15, PdOver((abs(frac(z * 0.62 + 0.08) - 0.5) - 0.24) * 0.06));
        c = lerp(c, mask * 1.6, PdOver((z - 5.75) * 0.05));
    }
    else if (k == 5) c = float3(0.9, 0.86, 0.74); // teeth
    else if (k == 6) { glow = 0.35 * PdIn1(length(float2(p.x / 0.0055, (p.y + 0.011) / 0.0026))); c = float3(0.014, 0.012, 0.013); } // the nose
    else if (k != 3) // the eyes and the light in them
    {
        float2 r = (rest.xy - (rest.x < 0 ? _PdEyeL.xy : _PdEyeR.xy)) / _PdHeadK.y;
        glow = PdIn1(length((r - float2(-0.3, 0.36)) / 0.25)) + 0.35 * PdIn1(length((r - float2(0.28, -0.34)) / 0.12));
        c = float3(0.011, 0.008, 0.007);
    }
    return c;
}
// The animal, then the blood. rest, restN: the corner before the bones moved it. glow: add it to the light it gives off.
float3 PdRaccoon(float3 rest, float3 restN, float kind, float4 mood, int row, out float glow)
{
    float3 c = PdFur(rest, restN, kind, mood, glow);
    int k = (int)(kind + 0.5);
    float3 red = float3(0.33, 0.012, 0.016), deep = float3(0.1, 0.004, 0.006);
    // No leaving this loop early: how soft an edge is has to be worked out for every pixel alike.
    [unroll] for (int i = 0; i < 5; i++)
    {
        float4 h = _PdBones.Load(int3(97 + i, row, 0));
        h.w = max(h.w, 1e-4);
        float on = k != 4 && i + 0.5 <= mood.y ? 1 : 0;
        float a = PdWetAt(rest, h.xyz, h.w) * on;
        c = lerp(c, red, a); glow *= 1 - a;
        c = lerp(c, deep, PdIn1(length(rest - h.xyz) / min(0.02, h.w * 0.42)) * on);
    }
    if (k == 4 && (mood.y > 0.5 || mood.z > 1.5)) glow *= 0.4;
    float neck = PdWetAt((rest - _PdHeadC.xyz) / _PdHeadK.x, float3(0, -0.045, -0.1), 0.085);
    float stump = PdWetAt(rest, float3(0, _PdFur.z + 0.05, _PdFur.x + 0.02), 0.085);
    float legs = PdOver((rest.y - 0.036) * 0.05);
    if (mood.z > 1.5) // blown apart: red where the parts came off
    {
        if (k == 1) { c = lerp(c, red, neck); glow *= 1 - neck; }
        if (k == 2) c = lerp(c, red, stump);
        if (k == 3) c = lerp(c, red, legs);
    }
    return c;
}

// ============================================================ water on the ground (water/waterSurface.ts)
Texture2D _PdDepths; // uDepths: how deep each cell is, one number a cell, 64 x 64; smooth, not repeating
SamplerState sampler_PdDepths;
// A smooth curve through 4 x 4 cells in four reads. p: the corner data cellAt. n: how many cells across.
float PdWaterDepth(float2 p, float n)
{
    float2 i = floor(p - 0.5) + 0.5, f = p - i, g = 1 - f;
    float2 a = g * g * g / 6, b = (4 - 6 * f * f + 3 * f * f * f) / 6, c = (4 - 6 * g * g + 3 * g * g * g) / 6, d = f * f * f / 6;
    float2 lo = (i - 1 + b / (a + b)) / n, hi = (i + 1 + d / (c + d)) / n, k = c + d;
    return lerp(
        lerp(_PdDepths.SampleLevel(sampler_PdDepths, lo, 0).r, _PdDepths.SampleLevel(sampler_PdDepths, float2(hi.x, lo.y), 0).r, k.x),
        lerp(_PdDepths.SampleLevel(sampler_PdDepths, float2(lo.x, hi.y), 0).r, _PdDepths.SampleLevel(sampler_PdDepths, hi, 0).r, k.x), k.y);
}
// clip() this. The colour is the plain smooth liquid: water 0x0e394f, blood 0x3a0000, dye 0xc4187a (liquid.ts).
float PdWaterEdge(float2 cell, float n)
{
    float lobes = 1 + 0.22 * sin(cell.x * 1.9 + sin(cell.y * 1.3)) + 0.22 * sin(cell.y * 2.1 + sin(cell.x * 1.1));
    return PdWaterDepth(cell, n) - 0.0042 * lobes;
}

// ============================================================ dye smoke, fire glow, pepper spray, drops
// The browser draws these puffs as points. As a card that faces the camera: `look.x` metres to each side, never taller
// than the screen. look: the corner data (size, how much is left, a number of its own). away: metres in front of the camera.
// Drawn see-through, without writing depth.
float PdDyeLeft(float left, float away) { return left * smoothstep(0.3, 1.3, away); }
float PdDyeHalf(float size, float away, float projection11) { return min(size, max(0.1, away) / projection11); }
// uv: 0 to 1 on the card, up is 1. left: PdDyeLeft. dark (0.34, 0.008, 0.1), light (0.95, 0.07, 0.34). Leave out a < 0.004.
float4 PdDyePuff(float2 uv, float left, float own, float3 dark, float3 light)
{
    float2 c = float2(uv.x * 2 - 1, 1 - uv.y * 2);
    float a = atan2(c.y, c.x);
    float edge = 0.8 + 0.09 * sin(a * 5 + own * 40) + 0.06 * sin(a * 9 - own * 71); // lumpy, no two alike
    float body = 1 - smoothstep(edge * 0.35, edge, length(c));
    return float4(lerp(dark, light, saturate(0.5 - c.y * 0.45 + (own - 0.5) * 0.9)), body * left);
}
// Added up (Blend SrcAlpha One), without writing depth.
float4 PdFireGlow(float2 uv)
{
    float k = max(0, 1 - length(uv - 0.5) * 2);
    return float4(1, 0.16, 0.012, k * k * 0.7);
}
// Over the whole view, before the lens, on top of everything. sting: 0 to 1 (uniform sting), t: seconds.
float4 PdSting(float2 uv, float sting, float t)
{
    float2 c = (uv - 0.5) * float2(1, 0.9);
    float edge = smoothstep(0.36, 0.7, length(c));
    float n = sin(uv.y * 37 + t * 9) * sin(uv.x * 29 - t * 7) * 0.5 + 0.5;
    return float4(0.8, 0.27, 0.05, sting * edge * (0.4 + 0.3 * n));
}
// How wide (metres) a point of `size` is at `away`, so that it covers what it covers in the browser, whose points do not
// know the camera's angle. The second one is for blood drops, which never cover more than 3.5% of the screen's height.
float PdPointWidth(float size, float away, float projection11) { return size / projection11; }
float PdDropWidth(float size, float away, float projection11) { return min(size, 0.07 * away) / projection11; }

// ============================================================ things that shine by themselves
// `glow`: _Glow, the material's own. corner: the corner colour. All are added after the light, as Paint.shader does.
float3 PdLampGlow(float3 glow, float3 corner) { return glow + corner * 1.2; }           // streetProps lamps and screens
float3 PdBakedGlow(float3 glow, float3 corner) { return glow + corner * 0.18; }         // partKit
float3 PdSelfLit(float3 glow, float3 colour, float k) { return glow + colour * k; }     // stationKit: corner colour, or the tint without corners
float3 PdLitterGlow(float3 glow, float3 own) { return glow * own; }                     // streetProps litter; own: corner data `glow`
float3 PdLibraryGlow(float3 glow, float3 own) { return glow + own; }                    // libraryPlace; own: corner data `glow`

// Shadow pass only: a wall is 12 cm thick and daylight came through it in stripes.
float3 PdThickWall(float3 at, float3 n) { return at + n * 0.08; }

// ============================================================ people (bodyLight.ts)
// Paint.shader has 0.32 written in, which is right at night. By day it is 0.1: lerp(0.1, 0.32, how dark it is (litLevel)).
// n and toEye as the camera sees them, away in metres. Add it to the light.
float3 PdBodyLight(float3 c, float3 nView, float3 toEyeView, float strength)
{
    float d = dot(normalize(nView), normalize(float3(-0.55, 0.5, 0.15) + toEyeView));
    float s = 0.35 + 0.4 * smoothstep(0.05, 0.09, d) + 0.25 * smoothstep(0.55, 0.59, d);
    return c * float3(1, 0.93, 0.84) * strength * s * (1 - smoothstep(2.5, 9, length(toEyeView)));
}
// Rolled off below white, colour kept. cam: how far the bodycam has opened (its exposure).
float3 PdRollOff(float3 lit, float cam)
{
    float top = max(lit.r, max(lit.g, lit.b)) * cam;
    return top > 0.4 ? lit * ((0.75 - 0.35 * exp((0.4 - top) / 0.35)) / top) : lit;
}

// ============================================================ the lens (bodycamPass.ts, lensDrops.ts)
float4 _PdRes;           // uRes: the picture's width and height in pixels
float _PdTime;           // uTime: seconds
float4 _PdDrops[6];      // uDrops: x, y (0 to 1, up is 1), how big, seconds on the glass (under 0: none)
float4 _PdMuck;          // uMuck: colour (display), and how much is left. dye (0.87,0.07,0.47), sugar (0.96,0.95,0.92)
float4 _PdSmokeLens;     // uSmokeLens: tangents of half the view's angles, across and up
float4x4 _PdSmokeEye;    // uSmokeEye: the camera's place and turn, today's numbers
float4 _PdSmokeBanks[4]; // uSmokeBanks: x, z, how far, how thick
float4 _PdCutFrom[12];   // uCutFrom: where each length of hose water starts, and how wide it cuts (0: none)
float4 _PdCutTo[12];     // uCutTo

float PdGrain(float2 p) { p = frac(p * float2(123.34, 456.21)); p += dot(p, p + 45.32); return frac(p.x * p.y); }
float PdSoft(float2 p)
{
    float2 i = floor(p), f = frac(p); f = f * f * (3 - 2 * f);
    return lerp(lerp(PdGrain(i), PdGrain(i + float2(1, 0)), f.x), lerp(PdGrain(i + float2(0, 1)), PdGrain(i + float2(1, 1)), f.x), f.y);
}
float2 PdBarrel(float2 uv, float k)
{
    float2 p = uv - 0.5; float a = _PdRes.x / _PdRes.y;
    p.x *= a; p *= (1 + k * dot(p, p)) / (1 + k * 0.5); p.x /= a;
    return p + 0.5;
}
// Blood on the glass, 0 to 1: c = lerp(c, float3(0.36, 0.015, 0.02) * (0.45 + 0.8 * light), PdLensBlood(uv) * 0.88) in display colours.
float PdLensBlood(float2 uv)
{
    float m = 0, a = _PdRes.x / _PdRes.y;
    for (int i = 0; i < 6; i++)
    {
        float4 d = _PdDrops[i];
        if (d.w < 0) continue;
        float run = d.z * 9 * (1 - exp(-d.w * 0.3)), hy = d.y - run;
        float2 p = float2((uv.x - d.x) * a, uv.y - hy);
        float blob = smoothstep(d.z, d.z * 0.45, length(p * float2(1, 0.8)));
        float ty = saturate((uv.y - hy) / max(run, 1e-4));
        float trail = step(hy, uv.y) * step(uv.y, d.y + d.z * 0.5) * smoothstep(d.z * 0.5 * (1 - ty * 0.65), 0, abs(p.x));
        m = max(m, max(blob, trail * 0.5) * (1 - smoothstep(6, 9, d.w)));
    }
    return m;
}
// Something wet all over the glass: big blobs, small drops between, and runs coming down off them.
float PdMuckAt(float2 p)
{
    float h = 0;
    for (int o = 0; o < 3; o++)
    {
        float g = o == 0 ? 1.6 : o == 1 ? 3.7 : 8.5;
        float2 q = p * g + o * 17.3 + float2(PdSoft(p * g * 2.1), PdSoft(p * g * 2.1 + 31)) * 0.45, c = floor(q);
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++)
        {
            float2 k = c + float2(x, y);
            float r = PdGrain(k + 3.1);
            if (r < (o == 0 ? 0.12 : 0.45)) continue;
            float2 d = q - k - float2(PdGrain(k), PdGrain(k + 9.7)) * 0.7 - 0.15;
            float size = (o == 0 ? 0.62 : 0.36) * (0.55 + 0.6 * r);
            h = max(h, 1 - length(d) / size);
            if (o < 2) h = max(h, (1 - abs(d.x + 0.03 * sin(q.y * 9)) / (size * 0.16)) * step(d.y, 0) * smoothstep(-1.25 * r, -0.9 * r, d.y) * 0.7);
        }
    }
    return h;
}
// x: how much of the picture is lost, y: its light. It clears from the thin places first.
float2 PdMuck(float2 uv)
{
    float2 p = float2(uv.x * _PdRes.x / _PdRes.y, uv.y);
    float gone = 1 - _PdMuck.w, h = PdMuckAt(p), lit = (PdMuckAt(p + float2(-0.006, 0.008)) - h) * -6;
    return float2(smoothstep(gone * 0.9, gone * 0.9 + 0.12, h), clamp(0.62 + 0.3 * h + lit, 0.3, 1.25));
}
// The same for powder (sugar): soft drifts with a grain in them, loose specks round the edges, and no shine.
float2 PdPowder(float2 uv)
{
    float2 p = float2(uv.x * _PdRes.x / _PdRes.y, uv.y);
    float gone = 1 - _PdMuck.w;
    float drift = PdSoft(p * 2.6 + 4) * 0.5 + PdSoft(p * 6.3 + 11) * 0.3 + PdSoft(p * 17) * 0.2;
    float grain = PdSoft(p * 150), fine = PdSoft(p * 320 + 7);
    float a = smoothstep(-0.06, 0.2, drift + 0.12 * (1 - uv.y) - 0.36 - gone * 0.7 + (grain - 0.5) * 0.22);
    float speck = step(0.83 + gone * 0.17, PdSoft(p * 70 + 40)) * step(0.25, drift);
    return float2(max(a, speck * 0.9), 0.8 + 0.12 * grain + 0.1 * fine + 0.1 * drift);
}
// Fire smoke lying over the ground, 0 to 0.93, slit open where a hose goes through. away: metres in front of the camera (Ink.shader's Far).
float PdSmoke(float2 uv, float away)
{
    float3 v = float3((uv * 2 - 1) * _PdSmokeLens.xy, -1);
    float3 dir = mul((float3x3)_PdSmokeEye, v), eye = mul(_PdSmokeEye, float4(0, 0, 0, 1)).xyz;
    float far = min(away, 90), sum = 0;
    for (int i = 0; i < 4; i++)
    {
        float4 b = _PdSmokeBanks[i];
        if (b.z <= 0) continue;
        float3 size = float3(b.z, min(5.5, b.z * 0.7), b.z), o = (eye - float3(b.x, 0, b.y)) / size, d = dir / size;
        float dd = dot(d, d), od = dot(o, d), oo = dot(o, o), q = od * od - dd * (oo - 1);
        if (q <= 0) continue;
        q = sqrt(q);
        float t0 = max(0, (-od - q) / dd), t1 = min(far, (-od + q) / dd);
        if (t1 <= t0) continue;
        sum += ((1 - oo) * (t1 - t0) - od * (t1 * t1 - t0 * t0) - dd * (t1 * t1 * t1 - t0 * t0 * t0) / 3) * length(dir) * b.w;
    }
    float2 s = uv * float2(_PdRes.x / _PdRes.y, 1) * 3;
    float roll = sin(s.x * 1.3 + _PdTime * 0.35 + sin(s.y * 1.7 - _PdTime * 0.22) * 1.4) * 0.5 + sin(s.y * 2.3 - _PdTime * 0.3 + sin(s.x * 2.1 + _PdTime * 0.17)) * 0.5;
    float k = 1 - exp(-sum * (0.36 + 0.08 * roll));
    k = min(0.93, lerp(k, floor(k * 7 + 0.5) / 7, 0.5));
    float3 rd = normalize(dir); float seen = far * length(dir) + 1.5, open = 0;
    for (int j = 0; j < 12; j++)
    {
        float4 a = _PdCutFrom[j];
        if (a.w <= 0) continue;
        float3 ba = _PdCutTo[j].xyz - a.xyz, oa = eye - a.xyz;
        float bb = dot(ba, ba), bd = dot(ba, rd), bo = dot(ba, oa), od = dot(oa, rd), w = bb - bd * bd;
        float s1 = saturate(w > 1e-4 ? (bo - bd * od) / w : 0), t1 = max(0, s1 * bd - od);
        if (t1 > seen) continue;
        s1 = saturate((bo + t1 * bd) / max(bb, 1e-4));
        open = max(open, 1 - smoothstep(0.35, 1.25, length(oa + rd * t1 - ba * s1) / a.w + 0.16 * roll));
    }
    return k * (1 - 0.88 * open);
}
// The powder trip: the picture breathes and swims. Before everything else. trip: uTrip.
float2 PdSwim(float2 uv, float trip)
{
    float2 p = uv - 0.5; float r = length(p);
    p *= 1 - 0.05 * trip * (1 + sin(_PdTime * 1.1 - r * 7)) * smoothstep(0, 0.35, r + 0.1);
    float a = 0.05 * trip * sin(_PdTime * 0.7 + r * 5), c = cos(a), s = sin(a);
    p = float2(c * p.x + s * p.y, c * p.y - s * p.x);
    p += trip * float2(sin(uv.y * 8 + _PdTime * 1.5) + 0.5 * sin(uv.y * 19 - _PdTime * 2.1), cos(uv.x * 7 + _PdTime * 1.2) + 0.5 * cos(uv.x * 17 + _PdTime * 1.9)) * 0.0075;
    return p + 0.5;
}
// Hosed: water sheeting down the glass, then beads that bend what is behind them. Moves uv; beads: add beads * 0.22 * min(1, wet * 2) at the end.
float2 PdWet(float2 uv, float2 screen, float wet, out float beads)
{
    float run = sin(screen.x * 34 + sin(screen.y * 9 + _PdTime * 5) * 1.6) * sin(screen.x * 13 - _PdTime * 1.3);
    uv.x += run * 0.02 * wet * wet;
    uv.y += (0.5 + 0.5 * run) * 0.035 * wet * wet;
    float2 cell = float2(_PdRes.x / _PdRes.y, 1) * 9, id = floor(screen * cell), q = frac(screen * cell) - 0.5;
    q -= float2(PdGrain(id + 3) - 0.5, PdGrain(id + 17) - 0.5) * 0.5;
    float rad = 0.34 * smoothstep(1 - wet * 1.1, 1.6 - wet * 1.1, PdGrain(id + 41) + 0.25);
    float in0 = 1 - smoothstep(rad * 0.75, rad + 0.001, length(q));
    beads = 0;
    if (rad > 0.02) { uv -= q * in0 * 0.16; beads = in0 * smoothstep(0, 0.34, -(q.x * 0.5 - q.y * 0.8) / max(rad, 0.05) * 0.34); }
    return uv;
}
// Jerky blocks when the camera is swung round fast. block: uBlock, 0 to 0.55.
float2 PdBlocks(float2 uv, float block)
{
    float2 blk = floor(uv * _PdRes.xy / 8);
    return lerp(uv, (blk + 0.5) * 8 / _PdRes.xy, block * step(0.62, PdGrain(blk + floor(_PdTime * 24))) * 0.7);
}
float3 PdHue(float3 c, float a) { float3 k = 0.57735; return c * cos(a) + cross(k, c) * sin(a) + k * dot(k, c) * (1 - cos(a)); }
// Every colour slides round the wheel. c in display colours; light: how light it was before the grade.
float3 PdTripColour(float3 c, float2 screen, float light, float trip)
{
    float2 w = screen - 0.5;
    float turn = _PdTime * 0.7 + light * 3 + length(w) * 7 + 1.1 * sin(w.x * 8 + _PdTime * 0.6) + 1.1 * cos(w.y * 9 - _PdTime * 0.5);
    float grey = dot(c, float3(0.299, 0.587, 0.114));
    float3 v = (lerp(grey.xxx, c, 1.6) - 0.42) * 1.12 + 0.42;
    v = lerp(v, grey * (0.45 + 1.05 * (0.5 + 0.5 * cos(turn + float3(0, 2.1, 4.2)))), 0.4);
    return lerp(c, saturate(PdHue(v, 1.15 * sin(turn * 0.8))), min(0.85, trip));
}
// Glow round bright things. b1, b2: the view blurred (PdBodycam reads them from smaller copies of it). cut: uBloomCut: 0 night, 0.15 dusk, 0.45 day.
float3 PdBloom(float3 b1, float3 b2, float cut)
{
    float l1 = dot(b1, float3(0.299, 0.587, 0.114)), l2 = dot(b2, float3(0.299, 0.587, 0.114));
    return b1 * (max(l1 - 0.5 - cut, 0) / max(l1, 1e-3)) * 0.3 + b2 * (max(l2 - 0.4 - cut, 0) / max(l2, 1e-3)) * 0.32;
}
// Hurt: dark red closing in from the edges. c in display colours.
float3 PdDamage(float3 c, float2 screen, float damage) { return lerp(c, float3(0.32, 0, 0), saturate(damage) * smoothstep(0.2, 0.75, length(screen - 0.5)) * 0.85); }
float PdInk(float c, float l, float r, float u, float d)
{
    float zn = min(min(min(c, l), min(r, u)), d);
    return smoothstep(0.07, 0.14, max(-(l + r - 2 * c), -(u + d - 2 * c)) / zn) * (1 - smoothstep(45, 110, zn));
}

// The whole of it in the browser's order. Say these before the #include to have it (Lens.shader's own Scene will do for the first):
//   #define PD_SCENE(uv) the view there, linear     #define PD_AWAY(uv) metres in front of the camera there
//   #define PD_BLUR(uv, bias) the view there from smaller copies of it: _T.SampleBias(sampler_T, uv, bias), needs a view with mip maps
// The answer is in display colours: SRGBToLinear() it on the way out, as Lens.shader does.
#if defined(PD_SCENE) && defined(PD_BLUR) && defined(PD_AWAY)
float4 _PdTexel;      // uTexel: one over the view's width and height
float4 _PdOutlineCol; // uOutlineCol (display), w: uOutline (1 on)
float4 _PdSmokeCol;   // uSmokeCol (display: 0.71, 0.72, 0.73, x 0.44 at night, 0.72 at dusk), w: uSmoke (1 when there is any)
float _PdExposure, _PdDistort, _PdBlock, _PdRoll, _PdDamage, _PdGrainK, _PdFlash, _PdRecon, _PdFade; // uExposure ... uGrain, uFlash, uRecon, uFade
float _PdBloomK, _PdBloomCut, _PdMip, _PdSat, _PdTrip, _PdWetK, _PdDust; // uBloom, uBloomCut, uMip, uSat, uTrip, uWet, uDust (1 when it is sugar)
float3 PdAces(float3 x) { return saturate((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14)); }
// screen: 0 to 1, up is 1. pixel: which pixel it is.
float3 PdBodycam(float2 screen, float2 pixel)
{
    float2 uv = screen; float beads = 0;
    if (_PdTrip > 0) uv = PdSwim(uv, _PdTrip);
    uv.x += _PdRoll * (uv.y - 0.5);
    if (_PdWetK > 0) uv = PdWet(uv, screen, _PdWetK, beads);
    uv = PdBlocks(uv, _PdBlock);
    float2 g = PdBarrel(uv, _PdDistort);
    float split = 0.035 + 0.09 * _PdTrip;
    float3 c = float3(PD_SCENE(PdBarrel(uv, _PdDistort * (1 + split))).r, PD_SCENE(g).g, PD_SCENE(PdBarrel(uv, _PdDistort * (1 - split))).b);
    if (_PdTrip > 0) // two ghosts of the scene drifting round it
    {
        float2 o = float2(cos(_PdTime * 0.9), sin(_PdTime * 1.1)) * 0.014 * _PdTrip;
        c = lerp(c, (PD_SCENE(g + o) + PD_SCENE(g - o)) * 0.5, min(0.45, 0.4 * _PdTrip));
    }
    c += PdBloom(PD_BLUR(g, 3.2 + _PdMip), PD_BLUR(g, 4.8 + _PdMip), _PdBloomCut) * _PdBloomK;
    c = PdAces(c * _PdExposure * (1 + _PdFlash * 2.5));
    float l = dot(c, float3(0.2126, 0.7152, 0.0722));
    c = lerp(l.xxx, c, lerp(_PdSat, 0.3, _PdRecon));
    c *= lerp(float3(0.97, 1.02, 0.99), float3(0.78, 0.9, 1.12), _PdRecon);
    c = pow(max(c, 0), 1 / 2.2);
    c = (c - 0.5) * 1.08 + 0.5;
    if (_PdTrip > 0) c = PdTripColour(c, screen, l, _PdTrip);
    float2 t = _PdTexel.xy;
    float away = PD_AWAY(g);
    c = lerp(c, _PdOutlineCol.rgb, PdInk(away, PD_AWAY(g - float2(t.x, 0)), PD_AWAY(g + float2(t.x, 0)), PD_AWAY(g + float2(0, t.y)), PD_AWAY(g - float2(0, t.y))) * _PdOutlineCol.w);
    if (_PdSmokeCol.w > 0) // flames show through it
        c = lerp(c, _PdSmokeCol.rgb, PdSmoke(g, away) * (1 - 0.7 * smoothstep(0.5, 0.85, c.r - c.b) * smoothstep(0.8, 1, c.r)));
    c += (PdGrain(pixel + frac(_PdTime * 7) * 91) - 0.5) * _PdGrainK * (1.15 - l);
    c = floor(c * 60) / 60;
    c *= lerp(1, smoothstep(0.95, 0.28, length((screen - 0.5) * float2(1.1, 1))), lerp(0.85, 0.25, _PdRecon));
    if (g.x < 0 || g.x > 1 || g.y < 0 || g.y > 1) c = 0;
    c = PdDamage(c, screen, _PdDamage);
    c += beads * 0.22 * min(1, _PdWetK * 2);
    c = lerp(c, float3(0.36, 0.015, 0.02) * (0.45 + 0.8 * l), PdLensBlood(screen) * 0.88 * (1 - _PdRecon));
    if (_PdMuck.w > 0)
    {
        float2 m = _PdDust > 0.5 ? PdPowder(screen) : PdMuck(screen);
        c = lerp(c, _PdMuck.rgb * m.y, m.x * 0.97 * (1 - _PdRecon));
    }
    return saturate(c * (1 - _PdFade));
}
#endif
#endif
