import os, random, re, sys
from font5x7 import F, bits

COLS = 57
CW = 7
CANVAS_W = COLS * CW
GX0 = 1
GW = 5

PAL = [
    (0.0, 0.0, 0.0),
    (0.898, 0.478, 0.373),   # 1 keyword orange
    (0.898, 0.784, 0.514),   # 2 identifier yellow
    (0.643, 0.804, 0.522),   # 3 string green
    (0.78, 0.80, 0.84),      # 4 grey
    (0.50, 0.82, 0.72),      # 5 mint
    (0.42, 0.72, 0.68),      # 6 comment teal
    (0.22, 0.44, 0.40),      # 7 garland dim
    (0.78, 0.95, 0.58),      # 8 garland bright lime
    (1.0, 0.82, 0.38),       # 9 gold
    (0.96, 0.60, 0.20),      # 10 orange star
    (0.92, 0.93, 0.95),      # 11 white
    (0.75, 1.0, 0.75),       # 12 cursor
    (0.96, 0.42, 0.42),      # 13 red/pink accent
    (0.87, 0.55, 0.40),      # 14 punctuation salmon
    (0.45, 0.85, 0.82),      # 15 cyan
]


def glsl_float(x):
    s = f"{x:.4f}".rstrip("0").rstrip(".")
    if s in ("", "-0"):
        return "0.0"
    return s if "." in s else s + ".0"


def font_arrays():
    lo = [0] * 127
    hi = [0] * 127
    for ch in F:
        v = bits(ch)
        code = ord(ch)
        lo[code] = v & ((1 << 25) - 1)
        hi[code] = v >> 25
    return lo, hi


class Layout:
    def __init__(self, ch, rows, glyph_y0, glyph_h, top_extra=0):
        self.ch = ch
        self.rows = rows
        self.glyph_y0 = glyph_y0
        self.glyph_h = glyph_h
        self.grid = [[(0, 0)] * COLS for _ in range(rows)]
        self.big = []
        self.H = rows * ch
        self.panel_cx = CANVAS_W / 2.0
        self.panel_cy = self.H / 2.0
        self.panel_hw = CANVAS_W / 2.0 + 14.0
        self.panel_hh = self.H / 2.0 + 12.0

    def put(self, row, text, colors, centercol=None):
        if centercol is None:
            centercol = COLS / 2.0
        if isinstance(colors, int):
            colors = [colors] * len(text)
        start = int(round(centercol - len(text) / 2.0))
        for i, ch in enumerate(text):
            c = start + i
            if 0 <= c < COLS and 0 <= row < self.rows:
                self.grid[row][c] = (ord(ch), colors[i])

    def put_tokens(self, row, parts):
        text = " ".join(t for t, _ in parts)
        cols = []
        for i, (t, col) in enumerate(parts):
            if i:
                cols.append(0)
            cols.extend([col] * len(t))
        self.put(row, text, cols)

    def put_raw(self, row, toks, centercol=None):
        text = "".join(c for c, _ in toks)
        self.put(row, text, [col for _, col in toks], centercol)


def tokenize_js(line):
    token_re = re.compile(r'("(?:[^"\\]|\\.)*")|(//.*$)|(\s+)|([A-Za-z_$][A-Za-z0-9_$]*)|(\d+)|(.)')
    out = []
    after_decl = False
    for m in token_re.finditer(line):
        s = m.group(0)
        if m.group(1):
            col = 3
        elif m.group(2):
            for j, ch in enumerate(s):
                out.append((ch, 6 if j < 2 else 2))
            continue
        elif m.group(3):
            out.extend((ch, 0) for ch in s)
            continue
        elif m.group(4):
            if s in ("let", "const"):
                col = 1
                after_decl = True
            elif after_decl:
                col = 1
                after_decl = False
            else:
                col = 2
        elif m.group(5):
            col = 5
        else:
            col = 14
        out.extend((ch, col) for ch in s)
    return out


STAR = [
    ".....#.....",
    "....###....",
    "....###....",
    "###########",
    "###########",
    ".#########.",
    "..#######..",
    "..#######..",
    ".###.#.###.",
    ".##.....##.",
    "...........",
]

PENGUIN = [
    "......33333....",
    ".....3333333...",
    "....333333333..",
    "...33333333333.",
    ".2222222222222.",
    "...111111111...",
    "..111212121111.",
    "..112222222111.",
    "..1122222221444",
    "..1112222211444",
    "..111222221111.",
    "...112222211...",
    "....1111111....",
    ".....11.11.....",
    "....44...44....",
    "...444...444...",
]
PENG_COL = {'.': 0, '1': 1, '2': 2, '3': 3, '4': 4, '5': 5}


def check_bitmaps():
    for row in STAR:
        assert len(row) == 11
    for i, row in enumerate(PENGUIN):
        assert len(row) == 15, (i, len(row), row)


def emit_shader(mode, L, extra_consts="", extra_helpers="", main_body=""):
    check_bitmaps()
    lo, hi = font_arrays()
    # --- cell table: only non-empty cells, binary search ---
    cells = []
    for r in range(L.rows):
        for c in range(COLS):
            code, col = L.grid[r][c]
            if code > 32:
                cells.append((r * COLS + c, code, col))
    cells.sort()

    def bs(items, depth=0):
        ind = "    " * depth
        if not items:
            return ind + "return vec2(0.0, 0.0);"
        if len(items) == 1:
            idx, code, col = items[0]
            return ind + f"if (idx == {idx}) return vec2({code}.0, {col}.0);\n" + ind + "return vec2(0.0, 0.0);"
        mid = len(items) // 2
        return (ind + f"if (idx < {items[mid][0]}) {{\n" + bs(items[:mid], depth + 1) + "\n" + ind + "} else {\n"
                + bs(items[mid:], depth + 1) + "\n" + ind + "}")

    cell_func = "vec2 cellData(int idx) {\n" + bs(cells, 1) + "\n}"

    pal_items = "\n".join(
        f"    if (k == {i}) return vec3({', '.join(glsl_float(v) for v in c)});"
        for i, c in enumerate(PAL) if i > 0)
    pal_func = "vec3 pal(int k) {\n" + pal_items + "\n    return vec3(0.0);\n}"

    font_items = "\n".join(
        f"    if (ch == {ord(ch)}) return vec2({lo[ord(ch)]}.0, {hi[ord(ch)]}.0);" for ch in F)
    font_func = "vec2 fontMask(int ch) {\n" + font_items + "\n    return vec2(0.0);\n}"

    star_rows = [int(r.replace("#", "1").replace(".", "0"), 2) for r in STAR]
    star_func = "float starRow(int iy) {\n" + "\n".join(
        f"    if (iy == {i}) return {v}.0;" for i, v in enumerate(star_rows)) + "\n    return 0.0;\n}"

    peng_cols = [PENG_COL[ch] for row in PENGUIN for ch in row]
    peng_items = []
    for i, v in enumerate(peng_cols):
        if v > 0:
            peng_items.append(f"    if (idx == {i}) return {v}.0;")
    peng_func = "float pengData(int idx) {\n" + "\n".join(peng_items) + "\n    return 0.0;\n}"

    big_ch = [ord(c) for c, _ in L.big]
    big_col = [col for _, col in L.big]
    big_items = "\n".join(
        f"    if (gi == {i}) return vec2({big_ch[i]}.0, {big_col[i]}.0);" for i in range(len(big_ch)))
    big_func = "vec2 bigData(int gi) {\n" + big_items + "\n    return vec2(0.0);\n}"

    big_block = "" if not L.big else """
    {
        vec2 q = vp - vec2(180.0, 60.0);
        if (q.x >= 0.0 && q.x < 39.0 && q.y >= 0.0 && q.y < 14.0) {
            int gi = int(q.x / 13.0);
            float lx = q.x - float(gi) * 13.0;
            int gx = int(lx * 0.5);
            int gy = int(q.y * 0.5);
            if (gi < 3 && lx < 10.0) {
                vec2 bd = bigData(gi);
                if (glyphBit(int(bd.x), gx, gy) > 0.5) {
                    rgb = pal(int(bd.y));
                    alpha = 1.0;
                }
            }
        }
    }
"""
    subs = {
        "@COLS@": str(COLS),
        "@ROWS@": str(L.rows),
        "@CW@": glsl_float(CW),
        "@CH@": glsl_float(L.ch),
        "@GY0@": glsl_float(L.glyph_y0),
        "@GH@": glsl_float(L.glyph_h),
        "@GX0@": glsl_float(GX0),
        "@GW@": glsl_float(GW),
        "@CANVAS_W@": glsl_float(CANVAS_W),
        "@CANVAS_H@": glsl_float(L.H),
        "@PCX@": glsl_float(L.panel_cx),
        "@PCY@": glsl_float(L.panel_cy),
        "@PHW@": glsl_float(L.panel_hw),
        "@PHH@": glsl_float(L.panel_hh),
        "@PAL_FUNC@": pal_func,
        "@FONT_FUNC@": font_func,
        "@STAR_FUNC@": star_func,
        "@PENG_FUNC@": peng_func,
        "@BIG_FUNC@": big_func,
        "@CELL_FUNC@": cell_func,
        "@PENG_ROWS@": str(len(PENGUIN)),
        "@PENG_COLS@": str(len(PENGUIN[0])),
        "@EXTRA_CONSTS@": extra_consts,
        "@EXTRA_HELPERS@": extra_helpers,
        "@BIG_BLOCK@": big_block,
        "@MAIN_BODY@": main_body,
    }
    tpl = TEMPLATE
    for k in sorted(subs.keys(), key=len, reverse=True):
        tpl = tpl.replace(k, subs[k])
    return tpl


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

const int COLS = @COLS@;
const int ROWS = @ROWS@;
const float CW = @CW@;
const float CHH = @CH@;
const float GLYPH_Y0 = @GY0@;
const float GLYPH_H = @GH@;
const float GLYPH_X0 = @GX0@;
const float GLYPH_W = @GW@;
const vec2 CANVAS = vec2(@CANVAS_W@, @CANVAS_H@);
const vec2 PANEL_C = vec2(@PCX@, @PCY@);
const vec2 PANEL_H = vec2(@PHW@, @PHH@);
const int PENG_ROWS = @PENG_ROWS@;
const int PENG_COLS = @PENG_COLS@;

float hash11(float n) {
    return fract(sin(n * 127.1) * 43758.5453);
}
float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 345.45));
    p += dot(p, p + 34.345);
    return fract(p.x * p.y);
}
@PAL_FUNC@
@FONT_FUNC@
@STAR_FUNC@
@PENG_FUNC@
@BIG_FUNC@
@CELL_FUNC@
vec3 pengColor(int ci) {
    if (ci == 1) return vec3(0.10, 0.13, 0.18);
    if (ci == 2) return vec3(0.96, 0.96, 0.94);
    if (ci == 3) return vec3(0.92, 0.20, 0.22);
    if (ci == 4) return vec3(1.0, 0.62, 0.18);
    if (ci == 5) return vec3(1.0, 0.85, 0.36);
    return vec3(0.0);
}
float glyphBit(int ch, int gx, int gy) {
    if (ch < 32 || ch >= 127 || gx < 0 || gx > 4 || gy < 0 || gy > 6)
        return 0.0;
    vec2 m = fontMask(ch);
    float mask = gy < 5 ? m.x : m.y;
    float pos = gy < 5 ? float(gy * 5 + gx) : float((gy - 5) * 5 + gx);
    return mod(floor(mask / exp2(pos)), 2.0);
}
@EXTRA_CONSTS@

vec4 sampleText(vec2 vp) {
    vec3 rgb = vec3(0.0);
    float alpha = 0.0;
@BIG_BLOCK@
    {
        vec2 cell = floor(vp / vec2(CW, CHH));
        if (cell.x >= 0.0 && cell.x < float(COLS) && cell.y >= 0.0 && cell.y < float(ROWS)) {
            int c = int(cell.x);
            int r = int(cell.y);
            int idx = r * COLS + c;
            vec2 cd = cellData(idx);
            if (cd.x > 32.0) {
                vec2 local = vp - cell * vec2(CW, CHH);
                int lx = int(local.x);
                int ly = int(local.y);
                if (float(lx) >= GLYPH_X0 && float(lx) < GLYPH_X0 + GLYPH_W && float(ly) >= GLYPH_Y0 && float(ly) < GLYPH_Y0 + GLYPH_H) {
                    int gx = int((float(lx) - GLYPH_X0) * 5.0 / GLYPH_W);
                    int gy = int((float(ly) - GLYPH_Y0) * 7.0 / GLYPH_H);
                    if (glyphBit(int(cd.x), gx, gy) > 0.5) {
                        int ci = int(cd.y);
                        vec3 c3 = pal(ci);
                        float br = 1.0;
                        if (ci == 8) {
                            float ph = hash21(vec2(float(idx), 7.0)) * 6.2831;
                            br = 0.35 + 0.65 * (0.5 + 0.5 * sin(ubuf.time * 3.2 + ph * 3.0));
                        } else if (ci == 7) {
                            br = 0.78 + 0.22 * sin(ubuf.time * 1.4 + hash21(vec2(float(idx), 3.0)) * 6.2831);
                        } else if (ci == 12) {
                            br = step(fract(ubuf.time * 1.1), 0.55);
                        } else if (ci == 13) {
                            float ph = hash21(vec2(float(idx), 7.0)) * 6.2831;
                            br = 0.72 + 0.28 * (0.5 + 0.5 * sin(ubuf.time * 4.0 + ph * 3.0));
                        } else if (ci == 9) {
                            br = 0.80 + 0.20 * sin(ubuf.time * 2.6 + float(idx));
                        }
                        rgb = c3 * br;
                        alpha = 1.0;
                    }
                }
            }
        }
    }
    return vec4(rgb * alpha, alpha);
}

vec4 pixelStar(vec2 vp, vec2 centre, float px) {
    vec2 q = (vp - centre) / px + vec2(5.5, 5.5);
    int ix = int(floor(q.x));
    int iy = int(floor(q.y));
    vec4 outC = vec4(0.0);
    if (ix >= 0 && ix < 11 && iy >= 0 && iy < 11) {
        if (mod(floor(starRow(iy) / exp2(float(10 - ix))), 2.0) > 0.5) {
            float d = length(vp - centre);
            vec3 gold = vec3(1.0, 0.80, 0.30);
            vec3 hot = vec3(1.0, 0.96, 0.72);
            vec3 c = mix(hot, gold, smoothstep(0.0, 26.0, d));
            float pulse = 0.84 + 0.16 * sin(ubuf.time * 2.2);
            outC = vec4(c * pulse, 1.0);
        }
    }
    return outC;
}
@EXTRA_HELPERS@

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
    float k = min(res.y * 0.94 / CANVAS.y, res.x * 0.72 / (PANEL_H.x * 2.0)) * ubuf.zoom;
    vec2 vp = (frag - res * 0.5) / k + vec2(CANVAS.x * 0.5, CANVAS.y * 0.5);

    float panelA = ubuf.panel;

    vec4 content = vec4(0.0);
    vec3 halo = vec3(0.0);
    vec4 tx = sampleText(vp);
    content = tx;
@MAIN_BODY@

    vec4 col = vec4(0.0);
    col.rgb = vec3(0.008, 0.031, 0.063) * panelA + aurora(vp, ubuf.time) * panelA * (0.55 + 0.45 * ubuf.glow);
    col.a = panelA;
    col.rgb = content.rgb + col.rgb * (1.0 - content.a);
    col.a = content.a + col.a * (1.0 - content.a);
    col.rgb += halo;
    fragColor = col * ubuf.qt_Opacity;
}
"""


# ---------------------------------------------------------------------------------------------
# Tree 1: JavaScript code tree (lisa_aiish)

def build_code():
    global COLS, CW, CANVAS_W, GX0, GW
    COLS, CW, GX0, GW = 57, 7, 1, 5
    CANVAS_W = COLS * CW
    rng = random.Random(20261225)
    L = Layout(ch=17, rows=36, glyph_y0=3, glyph_h=13)
    L.big = [("<", 2), ("/", 3), (">", 2)]
    L.put(5, "// Xmas", [6, 6, 0, 2, 2, 2, 2])
    code = [
        (7, 'let n = 5;'),
        (9, 'let tip = "*";'),
        (11, 'let leaf = "^";'),
        (13, 'let trunk = "|||";'),
        (15, 'const pad = i => " ".repeat(i);'),
        (17, 'const row = i => leaf.repeat(2*i+1);'),
        (19, 'const grow = (_,i) => pad(n-i) + row(i);'),
        (21, 'const tree = Array.from({length: n}, grow);'),
        (23, 'const pine = [pad(n)+tip, ...tree, pad(n-1)+trunk];'),
        (25, 'console.log(pine.join("\\n") + "\\nMerry Christmas!");'),
    ]
    for row, text in code:
        L.put_raw(row, tokenize_js(text))
    L.put(26, "*", [9])
    for i, ln in enumerate([3, 5, 7, 9]):
        L.put(27 + i, "^" * ln, 3)
    L.put(31, "|||", 1)
    prompt = "> Merry Christmas! _"
    cols = [3, 0] + [11] * len("Merry Christmas!") + [0, 12]
    L.put(33, prompt, cols)

    GARLAND_HELPER = """
    vec4 garlandText(vec2 vp) {
        vec2 cell = floor(vp / vec2(CW, CHH));
        if (cell.x < 0.0 || cell.x >= float(COLS) || cell.y < 0.0 || cell.y >= float(ROWS))
            return vec4(0.0);
        int r = int(cell.y);
        int k = -1;
        if (r == 8) k = 0;
        else if (r == 10) k = 1;
        else if (r == 12) k = 2;
        else if (r == 14) k = 3;
        else if (r == 16) k = 4;
        else if (r == 18) k = 5;
        else if (r == 20) k = 6;
        else if (r == 22) k = 7;
        else if (r == 24) k = 8;
        if (k < 0)
            return vec4(0.0);
        int c = int(cell.x);
        int hw = 11 + k * 2;
        int start = int(float(COLS) * 0.5 - float(hw) + 0.5);
        if (c < start || c >= start + hw * 2)
            return vec4(0.0);
        float h1 = hash21(vec2(float(c), float(r)) + vec2(11.0, 3.0));
        float h2 = hash21(vec2(float(c), float(r)) + vec2(41.0, 7.0));
        float chf = h1 < 0.30 ? 48.0 : (h1 < 0.60 ? 49.0 : (h1 < 0.82 ? 45.0 : 46.0));
        int ci = 7;
        float br = 0.78 + 0.22 * sin(ubuf.time * 1.4 + h2 * 6.2831);
        if (h2 > 0.915) {
            ci = 8;
            br = 0.35 + 0.65 * (0.5 + 0.5 * sin(ubuf.time * 3.2 + h1 * 18.85));
        } else if (h2 > 0.89) {
            ci = 9;
            br = 0.80 + 0.20 * sin(ubuf.time * 2.6 + h1 * 6.0);
        }
        vec2 local = vp - cell * vec2(CW, CHH);
        int lx = int(local.x);
        int ly = int(local.y);
        if (lx >= 1 && lx <= 5 && float(ly) >= GLYPH_Y0 && float(ly) < GLYPH_Y0 + GLYPH_H) {
            int gx = lx - 1;
            int gy = int((float(ly) - GLYPH_Y0) * 7.0 / GLYPH_H);
            if (glyphBit(int(chf), gx, gy) > 0.5)
                return vec4(pal(ci) * br, 1.0);
        }
        return vec4(0.0);
    }
    """


    main_body = """
    {
        vec4 gtx = garlandText(vp);
        content = gtx + content * (1.0 - gtx.a);
    }
    {
        vec4 st = pixelStar(vp, vec2(199.5, 31.0), 3.6);
        content = st + content * (1.0 - st.a);
        float d = length((vp - vec2(199.5, 31.0)) * vec2(0.85, 1.0));
        float pulse = 0.75 + 0.25 * sin(ubuf.time * 2.0);
        halo += vec3(1.0, 0.78, 0.32) * (exp(-d * d / 520.0) * 0.55 + exp(-d / 34.0) * 0.16) * ubuf.glow * pulse * 1.6;
        float dx = abs(vp.x - 199.5);
        float dy = abs(vp.y - 31.0);
        halo += vec3(1.0, 0.88, 0.55) * (exp(-dx / 90.0) * exp(-dy / 3.5) * 0.30 + exp(-dy / 90.0) * exp(-dx / 3.5) * 0.30) * ubuf.glow * pulse;
    }
    {
        vec4 st2 = pixelStar(vp, vec2(199.5, 450.5), 1.45);
        content = st2 + content * (1.0 - st2.a);
        float d = length(vp - vec2(199.5, 450.5));
        halo += vec3(1.0, 0.80, 0.34) * exp(-d * d / 80.0) * 0.45 * ubuf.glow * (0.8 + 0.2 * sin(ubuf.time * 2.4 + 1.0));
    }
"""
    return emit_shader("code", L, extra_helpers=GARLAND_HELPER, main_body=main_body)


# ---------------------------------------------------------------------------------------------
# Trees 2 & 3: penguin + glowing garlands (sysxplore)

RING_BODY = """
    // glowing garland rings
    for (int i = 0; i < 9; ++i) {
        vec4 rd = ringData(i);
        vec2 c = vec2(CANVAS.x * 0.5, rd.x);
        vec2 p = vp - c;
        float rx = rd.y;
        float ry = rd.z;
        vec2 e = p / vec2(rx, ry);
        float len = length(e);
        float ang = atan(e.y, e.x);
        float dist = abs(len - 1.0) * min(rx, ry);
        float line = exp(-dist * dist / 1.6);
        float front = smoothstep(0.15, -0.25, e.y);
        float wave = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(ang * 3.0 - ubuf.time * 2.6 + float(i) * 1.7), 2.0);
        vec3 rc = pal(int(rd.w));
        float a = line * (0.28 + 0.62 * front) * wave;
        halo += rc * a * (0.55 + 0.65 * ubuf.glow) * 0.85;
        // bulbs around the ring
        float seg = floor((ang + 3.14159265) / 6.2831853 * 14.0 + 0.5);
        float bulbAng = seg / 14.0 * 6.2831853 - 3.14159265;
        vec2 bp = c + vec2(cos(bulbAng) * rx, sin(bulbAng) * ry);
        float bd = length(vp - bp);
        float blink = 0.55 + 0.45 * sin(ubuf.time * 3.0 + seg * 2.3 + float(i));
        vec3 bc = (seg == 0.0 || seg == 7.0 || seg == 14.0) ? rc : pal(9);
        float bulb = exp(-bd * bd / 2.6) * 1.1 + exp(-bd * bd / 22.0) * 0.35;
        halo += bc * bulb * blink * (0.55 + 0.6 * ubuf.glow) * (0.35 + 0.65 * front);
    }

    // pixel penguin in a santa hat
    {
        vec2 p = (vp - vec2(CANVAS.x * 0.5 - 25.5, 2.0)) / 3.4;
        int ix = int(floor(p.x));
        int iy = int(floor(p.y));
        if (ix >= 0 && ix < 15 && iy >= 0 && iy < 16) {
            int ci = int(pengData(iy * 15 + ix) + 0.5);
            if (ci > 0) {
                vec4 pg = vec4(pengColor(ci), 1.0);
                content = pg + content * (1.0 - pg.a);
            }
        }
        float gd = length(vp - vec2(CANVAS.x * 0.5, 30.0));
        halo += vec3(0.75, 0.85, 1.0) * exp(-gd * gd / 700.0) * 0.16 * ubuf.glow;
    }

    // sparse snow inside the panel
    {
        if (vp.x > PANEL_C.x - PANEL_H.x && vp.x < PANEL_C.x + PANEL_H.x && vp.y > PANEL_C.y - PANEL_H.y && vp.y < PANEL_C.y + PANEL_H.y) {
            for (int l = 0; l < 2; ++l) {
                float sc = l == 0 ? 23.0 : 37.0;
                vec2 g = (vp + vec2(float(l) * 11.0, ubuf.time * (l == 0 ? 5.0 : 2.5))) / sc;
                vec2 id = floor(g);
                vec2 f = fract(g) - 0.5;
                float h = hash21(id + float(l) * 17.0);
                if (h > 0.62) {
                    vec2 off = (vec2(hash21(id + 3.1), hash21(id + 9.4)) - 0.5) * 0.7;
                    float d = length(f - off);
                    float tw = 0.45 + 0.55 * sin(ubuf.time * 1.8 + h * 40.0);
                    float dotA = exp(-d * d * sc * sc / 2.2) * tw;
                    halo += vec3(0.75, 0.85, 0.95) * dotA * 0.75 * (0.4 + 0.6 * ubuf.panel);
                }
            }
        }
    }
"""


def add_console_box_and_prompt(L, prompt_row, box_row, slash_colors, prompt_parts, cursor=True):
    # terminal cursor box: two rows tall, drawn procedurally in shader; prompt on grid
    text = " ".join(t for t, _ in prompt_parts)
    cols = []
    for i, (t, col) in enumerate(prompt_parts):
        if i:
            cols.append(0)
        cols.extend([col] * len(t))
    if cursor:
        text += "|"
        cols.extend([12])
    L.put(prompt_row, text, cols)


def ring_defs(rows, rxs):
    # (y pixel, rx, ry, colour)
    out = []
    for r, rx in zip(rows, rxs):
        y = r * 14 + 7
        out.append((int(y), int(rx), 9 if len(out) % 2 else 13, [15, 2, 13, 5, 9][len(out) % 5]))
    return out


def common_rings_body(rings):
    out = ["vec4 ringData(int i) {"]
    for i, (y, rx, ry, col) in enumerate(rings):
        out.append(f"    if (i == {i}) return vec4({y}.0, {rx}.0, {ry}.0, {col}.0);")
    out.append("    return vec4(0.0);")
    out.append("}")
    return "\n".join(out)


CONSOLE_HELPERS = """
// animated terminal cursor: a thin rounded box with a diagonal glowing bar inside
void consoleBox(vec2 vp, vec2 centre, vec2 halfSize, vec3 tint, inout vec4 content, inout vec3 halo) {
    vec2 p = vp - centre;
    vec2 q = abs(p) - halfSize + vec2(2.5);
    float sd = length(max(q, vec2(0.0))) + min(max(q.x, q.y), 0.0) - 2.5;
    float line = smoothstep(1.25, -0.4, abs(sd));
    vec3 col = vec3(0.72, 0.52, 0.22);
    content = vec4(col * line, line) + content * (1.0 - line);

    // diagonal slash (oscillates a little)
    float slide = sin(ubuf.time * 1.4) * 2.2;
    float x = p.x - slide - p.y * 0.22;
    float slash = exp(-x * x / 2.2) * step(abs(p.y), halfSize.y - 2.0) * step(abs(p.x), halfSize.x - 2.0);
    float flick = 0.75 + 0.25 * sin(ubuf.time * 6.0);
    vec3 sc = mix(vec3(0.95, 0.35, 0.25), vec3(1.0, 0.82, 0.35), smoothstep(-halfSize.y, halfSize.y, p.y));
    float a = slash * flick;
    content = vec4(sc * a, a) + content * (1.0 - a);
    halo += sc * exp(-x * x / 26.0) * 0.25 * ubuf.glow * flick;
}
"""


def build_sysadmin():
    global COLS, CW, CANVAS_W, GX0, GW
    COLS, CW, GX0, GW = 45, 9, 1, 7
    CANVAS_W = COLS * CW
    L = Layout(ch=14, rows=42, glyph_y0=2, glyph_h=10)
    lines = [
        (5, [("halt", 3)]),
        (7, [("sync", 13)]),
        (9, [("poweroff", 2)]),
        (11, [("systemctl", 11), ("stop", 15), ("ssh", 11)]),
        (13, [("systemctl", 11), ("stop", 15), ("cron", 13)]),
        (15, [("ip", 11), ("link", 2), ("set", 11), ("eth0", 3), ("down", 11)]),
        (17, [("nmcli", 2), ("networking", 11), ("off", 15)]),
        (19, [("systemctl", 15), ("stop", 11), ("nginx", 13)]),
        (21, [("systemctl", 11), ("stop", 2), ("mysql", 11)]),
        (23, [("systemctl", 2), ("stop", 15), ("docker", 3)]),
        (25, [("systemctl", 11), ("disable", 13), ("sshd", 13)]),
        (27, [("systemctl", 15), ("stop", 2), ("postfix", 3)]),
        (29, [("systemctl", 11), ("stop", 2), ("backup.timer", 13)]),
        (31, [("systemctl", 2), ("stop", 11), ("NetworkManager", 13)]),
        (33, [("systemctl", 15), ("stop", 2), ("systemd-networkd", 3)]),
        (35, [("systemctl", 11), ("isolate", 11), ("poweroff.target", 13)]),
        (37, [("0", 11), ("0", 11), ("25", 13), ("12", 13), ("*", 11), ("/usr/bin/alerts", 11), (">>", 2), ("/dev/null", 15)]),
    ]
    for row, parts in lines:
        L.put_tokens(row, parts)
    rings = ring_defs([6, 10, 14, 18, 22, 26, 30, 34, 36],
                      [44, 62, 80, 98, 116, 134, 152, 170, 188])
    prompt_parts = [("$", 3), ("echo", 11), ('"Merry Christmas"', 11)]
    # prompt at row 40 (y=567), cursor box above it at y=530
    add_console_box_and_prompt(L, 40, 38, None, prompt_parts, cursor=True)

    main_body = RING_BODY + """
    consoleBox(vp, vec2(CANVAS.x * 0.5, 531.0), vec2(15.0, 21.0), vec3(1.0, 0.7, 0.3), content, halo);
"""
    return emit_shader("sysadmin", L, extra_consts=common_rings_body(rings), extra_helpers=CONSOLE_HELPERS, main_body=main_body)


def build_linux():
    global COLS, CW, CANVAS_W, GX0, GW
    COLS, CW, GX0, GW = 45, 9, 1, 7
    CANVAS_W = COLS * CW
    L = Layout(ch=14, rows=42, glyph_y0=2, glyph_h=10)
    lines = [
        (5, [("su", 3)]),
        (7, [("cd", 2), ("~", 3)]),
        (9, [("whoami", 2)]),
        (11, [("echo", 11), ("$USER", 15)]),
        (13, [("tree", 15), ("~/gifts", 2)]),
        (15, [("ls", 11), ("/dev/snow", 3)]),
        (17, [("chmod", 11), ("+x", 15), ("sled.sh", 13)]),
        (19, [("ssh", 11), ("santa@lapland", 13)]),
        (21, [("git", 11), ("switch", 2), ("-c", 4), ("xmas", 3)]),
        (23, [("tar", 15), ("-czf", 11), ("gifts.tgz", 3), ("toys/", 13)]),
        (25, [("grep", 11), ("nice", 13), ("/var/log/kids", 2)]),
        (27, [("find", 11), ("/home", 2), ("-name", 11), ('"*.wish"', 3)]),
        (29, [("rsync", 11), ("gifts/", 3), ("santa:/sleigh/", 15)]),
        (31, [("sudo", 13), ("systemctl", 11), ("start", 15), ("rudolph", 2)]),
        (33, [("journalctl", 11), ("-fu", 2), ("santa.service", 3)]),
        (35, [("0", 11), ("0", 11), ("25", 13), ("12", 13), ("*", 11), ("/usr/bin/deliver-gifts", 13)]),
    ]
    for row, parts in lines:
        L.put_tokens(row, parts)
    rings = ring_defs([6, 10, 14, 18, 22, 26, 30, 34, 36],
                      [36, 52, 70, 88, 106, 124, 144, 164, 184])
    prompt_parts = [("$", 3), ("cat", 11), ("christmas.txt", 11)]
    add_console_box_and_prompt(L, 40, 38, None, prompt_parts, cursor=True)

    main_body = RING_BODY + """
    consoleBox(vp, vec2(CANVAS.x * 0.5, 531.0), vec2(15.0, 21.0), vec3(1.0, 0.7, 0.3), content, halo);
"""
    return emit_shader("linux", L, extra_consts=common_rings_body(rings), extra_helpers=CONSOLE_HELPERS, main_body=main_body)


def main():
    outdir = sys.argv[1] if len(sys.argv) > 1 else "."
    os.makedirs(outdir, exist_ok=True)
    for name, fn in [("code", build_code), ("sysadmin", build_sysadmin), ("linux", build_linux)]:
        s = fn()
        path = os.path.join(outdir, f"{name}.frag")
        with open(path, "w") as f:
            f.write(s)
        print("wrote", path, len(s))


if __name__ == "__main__":
    main()
