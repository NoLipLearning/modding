// The on-screen display over the finished picture (Assets/Scripts/Hud/HudUnity.cs sends it).
// Call it last in Lens.shader, on the colour as it is shown and before it is turned back into light:
//     c = OverPicture(saturate(c), i.texcoord);
//     return float4(SRGBToLinear(c), 1);
// Mixed any later, in light, every see-through panel would come out paler than in the browser.
#ifndef PAIDLEAVE_HUD
#define PAIDLEAVE_HUD
TEXTURE2D(_HudSheet);
float4 _HudBox; // how much of the screen's width and height it takes; 0 while there is none

float3 OverPicture(float3 shown, float2 uv)
{
    if (_HudBox.x <= 0) return shown;
    float2 at = (uv - 0.5) / _HudBox.xy + 0.5;
    if (any(at < 0) || any(at > 1)) return shown;
    // Painted from the top down.
    float4 h = SAMPLE_TEXTURE2D_LOD(_HudSheet, sampler_LinearClamp, float2(at.x, 1 - at.y), 0);
    return h.rgb + shown * (1 - h.a);
}
#endif
