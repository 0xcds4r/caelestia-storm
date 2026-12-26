import os, sys

TEMPLATE = r"""#version 310 es
precision highp float;

layout(location = 0) in highp vec2 qt_TexCoord0;
layout(location = 0) out vec4 fragColor;

layout(std140, binding = 0) uniform buf {
    mat4 qt_Matrix;
    float qt_Opacity;
    highp vec2 resolution;
    float time;
    float zoom;
    float glow;
    float panel;
} ubuf;

layout(binding = 1) uniform sampler2D tx;
layout(binding = 2) uniform sampler2D pg;

const vec2 CANVAS = vec2(1080.0, 1350.0);
const vec2 PANEL_C = vec2(540.0, 675.0);
const vec2 PANEL_H = vec2(566.0, 701.0);

float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 345.45));
    p += dot(p, p + 34.345);
    return fract(p.x * p.y);
}

float segmentDist(vec2 p, vec2 a, vec2 b) {
    vec2 ab = b - a;
    float t = clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0);
    return length(p - (a + ab * t));
}


float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float fbm2(vec2 p) {
    float v = 0.0;
    float amp = 0.5;
    for (int i = 0; i < 4; ++i) {
        v += amp * vnoise(p);
        p = p * 2.07 + vec2(17.3, 9.1);
        amp *= 0.5;
    }
    return v;
}
// aurora curtains: bright green lower rim fading up through teal into violet
vec3 aurora(vec2 vp, float t) {
    vec2 uv = vp / CANVAS;
    float x = uv.x;
    float y = uv.y;
    float tt = t * 0.04;

    vec3 total = vec3(0.0);
    for (int i = 0; i < 2; ++i) {
        float fi = float(i);
        float bottom = (i == 0 ? 0.27 : 0.14)
            + 0.050 * sin(x * (4.4 + fi * 1.2) + tt * (2.4 + fi) + fi * 1.7)
            + 0.028 * sin(x * (9.8 - fi * 2.0) - tt * 3.4 + fi * 0.6)
            + 0.014 * sin(x * 19.0 + tt * 4.6 + fi * 2.3)
            + 0.020 * sin(tt * 1.1 + fi * 2.0);
        float dy = y - bottom;
        float above = exp(min(dy, 0.0) / (0.085 - fi * 0.02));
        float rim = exp(-dy * dy / 0.00012);
        float below = exp(-max(dy, 0.0) / 0.016);
        // vertical rays with slow lateral drift and dense, uneven spacing
        float ray = fbm2(vec2(x * (34.0 + fi * 9.0) + tt * (1.6 + fi), t * 0.10 + fi * 3.1));
        ray = pow(clamp(ray * 1.7, 0.0, 1.0), 2.2);
        // large-scale patches: gaps between curtains
        float patches = fbm2(vec2(x * 4.2 - tt * 1.4 + fi * 5.0, t * 0.05 + fi * 2.0));
        patches = smoothstep(0.34, 0.72, patches);
        float curtain = (above * 0.50 + rim * 0.50 + below * 0.06) * (0.15 + 1.05 * ray) * (0.25 + 0.75 * patches);
        curtain *= smoothstep(0.70, 0.30, y) * smoothstep(0.0, 0.05, y + 0.02);

        float h = clamp(-dy / 0.20, 0.0, 1.0);
        vec3 cLow = vec3(0.22, 1.0, 0.52);
        vec3 cMid = vec3(0.08, 0.66, 0.56);
        vec3 cHigh = vec3(0.40, 0.28, 0.86);
        vec3 col = mix(cLow, cMid, smoothstep(0.0, 0.30, h));
        col = mix(col, cHigh, smoothstep(0.35, 1.0, h));
        total += col * curtain * (i == 0 ? 0.55 : 0.30);
    }
    return total;
}

void main() {
    highp vec2 res = max(ubuf.resolution, vec2(1.0, 1.0));
    highp vec2 frag = qt_TexCoord0 * res;
    float k = min(res.y * 0.96 / CANVAS.y, res.x * 0.80 / (PANEL_H.x * 2.0)) * ubuf.zoom;
    vec2 vp = (frag - res * 0.5) / k + vec2(540.0, 675.0);
    float t = ubuf.time;

    // full-screen dark backdrop (the whole desktop)
    float panelA = ubuf.panel;

    // twinkling background stars across the whole desktop
    vec3 halo = vec3(0.0);
    {
        for (int l = 0; l < 2; ++l) {
            float sc = l == 0 ? 37.0 : 61.0;
            vec2 g = vp / sc + float(l) * 13.7;
            vec2 id = floor(g);
            vec2 f = fract(g) - 0.5;
            float h = hash21(id + float(l) * 5.3);
            if (h > 0.52) {
                vec2 off = (vec2(hash21(id + 1.7), hash21(id + 8.1)) - 0.5) * 0.7;
                float d = max(abs(f.x - off.x), abs(f.y - off.y)) * sc;
                float sz = l == 0 ? 1.5 : 1.1;
                float star = 1.0 - smoothstep(sz * 0.6, sz * 1.4, d);
                float tw = 0.15 + 0.2 * (1.0 + sin(t * 1.5 + h * 40.0));
                halo += vec3(0.624, 0.769, 0.847) * star * tw;
            }
        }
    }

    // texture with text, penguin and the prompt
    vec2 uv = vp / CANVAS;
    vec4 tex = texture(tx, uv);

    // typing prompt: reveal characters over an 8 s loop
    float shownChars = floor(mod(t, 8.0) * 7.0);
    shownChars = min(shownChars, float(@CMD_LEN@));
    float visibleChars = 2.0 + shownChars;
    float promptEnd = @PROMPT_X@ + visibleChars * 24.0 + 3.0;
    if (vp.y > @PROMPT_Y@ - 28.0 && vp.y < @PROMPT_Y@ + 28.0 && vp.x > promptEnd)
        tex.a = 0.0;

    vec4 textC = vec4(tex.rgb * tex.a, tex.a);

    // live penguin: bobbing, swaying, breathing, blinking and glowing
    vec4 peng = vec4(0.0);
    vec2 pengOrig = vp;
    {
        vec2 pivot = vec2(540.0, 86.0);
        float bob = 7.0 * sin(t * 1.6);
        float sway = 0.045 * sin(t * 1.15 + 0.6);
        float breathe = 1.0 + 0.018 * sin(t * 2.1);
        vec2 d = vp - (pivot + vec2(0.0, bob));
        float cs = cos(-sway), sn = sin(-sway);
        d = vec2(d.x * cs - d.y * sn, d.x * sn + d.y * cs) / breathe;
        pengOrig = pivot + d;
        vec4 p4 = texture(pg, pengOrig / CANVAS);
        peng = vec4(p4.rgb * p4.a, p4.a);

        // blink: close the eye for a moment every ~4.5 s
        float bt = mod(t, 4.5);
        float blink = exp(-pow((bt - 0.45) / 0.07, 2.0));
        vec2 ep = (pengOrig - vec2(550.0, 53.0)) / vec2(4.6, 1.3);
        float lid = (1.0 - smoothstep(0.75, 1.05, length(ep))) * clamp(blink * 1.3, 0.0, 1.0);
        peng = vec4(vec3(0.063, 0.082, 0.110) * lid, lid) + peng * (1.0 - lid);

        // warm halo pulse (like shadowBlur = 35 + 12*sin(t*3))
        float gd = length(pengOrig - pivot);
        vec3 gc = vec3(1.0, 0.72, 0.19);
        halo += gc * (exp(-gd * gd / 7000.0) * 0.30 + exp(-gd * gd / 26000.0) * 0.20) * (0.72 + 0.28 * sin(t * 3.0)) * ubuf.glow * 1.4;
    }

    // text only; the penguin is composited above the garland so the beam passes behind it
    vec4 content = textC;

    // spiral garland (port of termel.html)
    vec3 garland = vec3(0.0);
    {
        float kk = clamp((vp.y - 190.0) / 860.0, 0.0, 1.0);
        float r = 25.0 + 440.0 * pow(kk, 0.95);
        float phi = kk * 14.0 * 6.2831853 - t * 0.9;
        float xc = 540.0 + r * sin(phi);
        float zc = cos(phi);
        float dx = vp.x - xc;
        float drdy = 440.0 * 0.95 * pow(max(kk, 0.0005), -0.05) / 860.0;
        float slope = drdy * sin(phi) + r * cos(phi) * 14.0 * 6.2831853 / 860.0;
        float dist = abs(dx) / sqrt(1.0 + slope * slope);
        float front = step(0.0, zc);
        float w = mix(2.4, 3.6, front);
        float line = exp(-dist * dist / (w * w * 0.5));
        vec3 lc = mix(vec3(0.078, 0.345, 0.310), vec3(0.184, 0.682, 0.596), front);
        garland += lc * line * mix(0.55, 1.0, front);
    }

    // yellow bulbs sliding along the spiral
    for (int m = 0; m < 83; ++m) {
        float idx = 10.0 + 17.0 * float(m);
        float kk = mod((idx + t * 22.0) / 1400.0, 1.0);
        float r = 25.0 + 440.0 * pow(kk, 0.95);
        float a = kk * 14.0 * 6.2831853 - t * 0.9;
        vec2 bp = vec2(540.0 + r * sin(a), 190.0 + 860.0 * kk + r * 0.055 * cos(a));
        float zc = cos(a);
        float front = step(0.0, zc);
        float rad = mix(3.0, 4.0, front);
        float d = length(vp - bp);
        float core = exp(-d * d / (rad * rad * 0.9));
        float glowD = exp(-d * d / (rad * rad * 9.0));
        float alpha = mix(0.35, 0.6 + 0.4 * sin(t * 5.0 + idx), front);
        garland += vec3(1.0, 0.851, 0.4) * (core * 1.2 + glowD * 0.35) * alpha * mix(0.6, 1.0, front);
    }

    // terminal cursor box (pot)
    {
        vec2 p = vp - vec2(540.0, @BOX_CY@);
        float bx = @BOX_HX@, by = @BOX_HY@;
        float sd = abs(max(abs(p.x) - bx, abs(p.y) - by));
        float line = 1.0 - smoothstep(1.3, 2.8, sd);
        if (p.y < 0.0 && abs(p.x) < bx - 2.5) line = 0.0;
        vec3 pc = vec3(0.725, 0.467, 0.290);
        content = vec4(pc * line, line) + content * (1.0 - line);

        float ds = segmentDist(vp, vec2(@SLASH_AX@, @SLASH_AY@), vec2(@SLASH_BX@, @SLASH_BY@));
        float slash = exp(-ds * ds / 22.0);
        float pulse = 0.65 + 0.35 * sin(t * 4.0);
        vec3 sc = vec3(1.0, 0.361, 0.424);
        float sa = clamp(slash * 1.4, 0.0, 1.0) * pulse;
        content = vec4(sc * sa, sa) + content * (1.0 - sa);
        garland += sc * exp(-ds * ds / 160.0) * 0.35 * pulse * ubuf.glow;
    }

    // blinking cursor after the typed command
    {
        float on = step(0.5, fract(t * 1.0));
        float cx = @PROMPT_X@ + visibleChars * 24.0 + 2.5;
        float bar = step(abs(vp.x - cx), 2.5) * step(abs(vp.y - @PROMPT_Y@), 21.0) * on;
        content = vec4(vec3(0.953, 0.937, 0.878) * bar, bar) + content * (1.0 - bar);
    }

    // compose
    vec3 col = vec3(0.008, 0.031, 0.063) * panelA + aurora(vp, t) * panelA * (0.55 + 0.45 * ubuf.glow);
    float alpha = panelA;
    col = content.rgb + col * (1.0 - content.a);
    alpha = content.a + alpha * (1.0 - content.a);
    col += garland * (0.55 + 0.6 * ubuf.glow);
    col += halo;

    // penguin on top of the garland beam and glow halo
    col = peng.rgb + col * (1.0 - peng.a);
    alpha = peng.a + alpha * (1.0 - peng.a);

    fragColor = vec4(col, alpha) * ubuf.qt_Opacity;
}
"""


def build(name, params):
    s = TEMPLATE
    for k, v in params.items():
        s = s.replace(f"@{k}@", str(v) if "." in str(v) else str(v) + ".0")
    return s


LINUX = dict(
    CMD_LEN=17,
    PROMPT_X=314,
    PROMPT_Y=1244,
    BOX_CY=1117,
    BOX_HX=57,
    BOX_HY=51,
    SLASH_AX=525, SLASH_AY=1150,
    SLASH_BX=555, SLASH_BY=1078,
)
SYSTEMD = dict(
    CMD_LEN=20,
    PROMPT_X=276,
    PROMPT_Y=1170,
    BOX_CY=1048,
    BOX_HX=50,
    BOX_HY=44,
    SLASH_AX=528, SLASH_AY=1078,
    SLASH_BX=552, SLASH_BY=1018,
)

if __name__ == "__main__":
    outdir = sys.argv[1] if len(sys.argv) > 1 else "out"
    os.makedirs(outdir, exist_ok=True)
    for name, params in (("linux", LINUX), ("systemd", SYSTEMD)):
        s = build(name, params)
        p = os.path.join(outdir, f"{name}.frag")
        open(p, "w").write(s)
        print("wrote", p, len(s))
