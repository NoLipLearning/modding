// Lays the films in the menus behind the page (Assets/Scripts/Menus/FilmsUnity.cs). It lies in a folder named Resources so
// that Unity takes it along into the finished game: no scene or material mentions it.
Shader "Hidden/PaidLeave/Films"
{
    Properties { _MainTex ("Page", 2D) = "black" {} }
    HLSLINCLUDE
    #include "UnityCG.cginc"
    sampler2D _MainTex, _Film;
    float4 _At, _Seen; // left, top, width and height, in parts of the page and from its top
    float2 _Part;      // how much of the film's width and height fits
    float _Light;
    ENDHLSL
    SubShader
    {
        Cull Off ZWrite Off ZTest Always
        // One film. The page is painted from the top down, so its top is at 0; that of a film is at 1.
        Pass
        {
            HLSLPROGRAM
            #pragma vertex vert_img
            #pragma fragment frag
            float4 frag(v2f_img i) : SV_Target
            {
                float2 seen = (i.uv - _Seen.xy) / _Seen.zw, at = (i.uv - _At.xy) / _At.zw;
                if (any(seen < 0) || any(seen > 1)) discard;
                at = (at - 0.5) * _Part + 0.5;
                float3 c = tex2Dlod(_Film, float4(at.x, 1 - at.y, 0, 0)).rgb;
                if (_Light > 0) c = LinearToGammaSpace(c);
                return float4(c, 1);
            }
            ENDHLSL
        }
        // The page over them. What it says is already times how much it covers.
        Pass
        {
            Blend One OneMinusSrcAlpha
            HLSLPROGRAM
            #pragma vertex vert_img
            #pragma fragment frag
            float4 frag(v2f_img i) : SV_Target { return tex2D(_MainTex, i.uv); }
            ENDHLSL
        }
    }
}
