#version 310 es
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

const int COLS = 45;
const int ROWS = 42;
const float CW = 9.0;
const float CHH = 14.0;
const float GLYPH_Y0 = 2.0;
const float GLYPH_H = 10.0;
const float GLYPH_X0 = 1.0;
const float GLYPH_W = 7.0;
const vec2 CANVAS = vec2(405.0, 588.0);
const vec2 PANEL_C = vec2(202.5, 294.0);
const vec2 PANEL_H = vec2(216.5, 306.0);
const int PENG_ROWS = 16;
const int PENG_COLS = 15;

float hash11(float n) {
    return fract(sin(n * 127.1) * 43758.5453);
}
float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 345.45));
    p += dot(p, p + 34.345);
    return fract(p.x * p.y);
}
vec3 pal(int k) {
    if (k == 1) return vec3(0.898, 0.478, 0.373);
    if (k == 2) return vec3(0.898, 0.784, 0.514);
    if (k == 3) return vec3(0.643, 0.804, 0.522);
    if (k == 4) return vec3(0.78, 0.8, 0.84);
    if (k == 5) return vec3(0.5, 0.82, 0.72);
    if (k == 6) return vec3(0.42, 0.72, 0.68);
    if (k == 7) return vec3(0.22, 0.44, 0.4);
    if (k == 8) return vec3(0.78, 0.95, 0.58);
    if (k == 9) return vec3(1.0, 0.82, 0.38);
    if (k == 10) return vec3(0.96, 0.6, 0.2);
    if (k == 11) return vec3(0.92, 0.93, 0.95);
    if (k == 12) return vec3(0.75, 1.0, 0.75);
    if (k == 13) return vec3(0.96, 0.42, 0.42);
    if (k == 14) return vec3(0.87, 0.55, 0.4);
    if (k == 15) return vec3(0.45, 0.85, 0.82);
    return vec3(0.0);
}
vec2 fontMask(int ch) {
    if (ch == 32) return vec2(0.0, 0.0);
    if (ch == 33) return vec2(4329604.0, 128.0);
    if (ch == 34) return vec2(10570.0, 0.0);
    if (ch == 40) return vec2(2164872.0, 260.0);
    if (ch == 41) return vec2(8659074.0, 68.0);
    if (ch == 42) return vec2(22500480.0, 4.0);
    if (ch == 43) return vec2(5214336.0, 4.0);
    if (ch == 44) return vec2(4194304.0, 68.0);
    if (ch == 45) return vec2(1015808.0, 0.0);
    if (ch == 46) return vec2(0.0, 198.0);
    if (ch == 47) return vec2(2236688.0, 34.0);
    if (ch == 48) return vec2(20637230.0, 465.0);
    if (ch == 49) return vec2(4329668.0, 452.0);
    if (ch == 50) return vec2(4473390.0, 994.0);
    if (ch == 51) return vec2(17187374.0, 465.0);
    if (ch == 52) return vec2(32811400.0, 264.0);
    if (ch == 53) return vec2(17316927.0, 465.0);
    if (ch == 54) return vec2(18318412.0, 465.0);
    if (ch == 55) return vec2(2236959.0, 66.0);
    if (ch == 56) return vec2(18302510.0, 465.0);
    if (ch == 57) return vec2(17778222.0, 200.0);
    if (ch == 58) return vec2(6297792.0, 6.0);
    if (ch == 59) return vec2(6297792.0, 70.0);
    if (ch == 60) return vec2(2132104.0, 260.0);
    if (ch == 61) return vec2(32537600.0, 0.0);
    if (ch == 62) return vec2(8921218.0, 68.0);
    if (ch == 91) return vec2(2164814.0, 450.0);
    if (ch == 92) return vec2(8521793.0, 520.0);
    if (ch == 93) return vec2(8659214.0, 456.0);
    if (ch == 94) return vec2(17732.0, 0.0);
    if (ch == 95) return vec2(0.0, 992.0);
    if (ch == 123) return vec2(4264088.0, 772.0);
    if (ch == 124) return vec2(4329604.0, 132.0);
    if (ch == 125) return vec2(4460675.0, 100.0);
    if (ch == 36) return vec2(21436356.0, 143.0);
    if (ch == 97) return vec2(31995904.0, 977.0);
    if (ch == 98) return vec2(18398241.0, 497.0);
    if (ch == 99) return vec2(1095680.0, 465.0);
    if (ch == 100) return vec2(18414096.0, 977.0);
    if (ch == 101) return vec2(33077248.0, 449.0);
    if (ch == 102) return vec2(2329164.0, 66.0);
    if (ch == 103) return vec2(32032704.0, 464.0);
    if (ch == 104) return vec2(18461729.0, 561.0);
    if (ch == 105) return vec2(4331524.0, 452.0);
    if (ch == 106) return vec2(8663048.0, 201.0);
    if (ch == 107) return vec2(3318817.0, 293.0);
    if (ch == 108) return vec2(4329606.0, 452.0);
    if (ch == 109) return vec2(22719488.0, 561.0);
    if (ch == 110) return vec2(18461696.0, 561.0);
    if (ch == 111) return vec2(18397184.0, 465.0);
    if (ch == 112) return vec2(16303584.0, 33.0);
    if (ch == 113) return vec2(32032704.0, 528.0);
    if (ch == 114) return vec2(1684480.0, 33.0);
    if (ch == 115) return vec2(14743552.0, 496.0);
    if (ch == 116) return vec2(2169922.0, 402.0);
    if (ch == 117) return vec2(18400256.0, 729.0);
    if (ch == 118) return vec2(18400256.0, 138.0);
    if (ch == 119) return vec2(22594560.0, 341.0);
    if (ch == 120) return vec2(4539392.0, 554.0);
    if (ch == 121) return vec2(32032288.0, 464.0);
    if (ch == 65) return vec2(18859566.0, 561.0);
    if (ch == 67) return vec2(1082926.0, 465.0);
    if (ch == 77) return vec2(18536305.0, 561.0);
    if (ch == 78) return vec2(18667121.0, 561.0);
    if (ch == 88) return vec2(10627633.0, 561.0);
    return vec2(0.0);
}
float starRow(int iy) {
    if (iy == 0) return 32.0;
    if (iy == 1) return 112.0;
    if (iy == 2) return 112.0;
    if (iy == 3) return 2047.0;
    if (iy == 4) return 2047.0;
    if (iy == 5) return 1022.0;
    if (iy == 6) return 508.0;
    if (iy == 7) return 508.0;
    if (iy == 8) return 942.0;
    if (iy == 9) return 774.0;
    if (iy == 10) return 0.0;
    return 0.0;
}
float pengData(int idx) {
    if (idx == 6) return 3.0;
    if (idx == 7) return 3.0;
    if (idx == 8) return 3.0;
    if (idx == 9) return 3.0;
    if (idx == 10) return 3.0;
    if (idx == 20) return 3.0;
    if (idx == 21) return 3.0;
    if (idx == 22) return 3.0;
    if (idx == 23) return 3.0;
    if (idx == 24) return 3.0;
    if (idx == 25) return 3.0;
    if (idx == 26) return 3.0;
    if (idx == 34) return 3.0;
    if (idx == 35) return 3.0;
    if (idx == 36) return 3.0;
    if (idx == 37) return 3.0;
    if (idx == 38) return 3.0;
    if (idx == 39) return 3.0;
    if (idx == 40) return 3.0;
    if (idx == 41) return 3.0;
    if (idx == 42) return 3.0;
    if (idx == 48) return 3.0;
    if (idx == 49) return 3.0;
    if (idx == 50) return 3.0;
    if (idx == 51) return 3.0;
    if (idx == 52) return 3.0;
    if (idx == 53) return 3.0;
    if (idx == 54) return 3.0;
    if (idx == 55) return 3.0;
    if (idx == 56) return 3.0;
    if (idx == 57) return 3.0;
    if (idx == 58) return 3.0;
    if (idx == 61) return 2.0;
    if (idx == 62) return 2.0;
    if (idx == 63) return 2.0;
    if (idx == 64) return 2.0;
    if (idx == 65) return 2.0;
    if (idx == 66) return 2.0;
    if (idx == 67) return 2.0;
    if (idx == 68) return 2.0;
    if (idx == 69) return 2.0;
    if (idx == 70) return 2.0;
    if (idx == 71) return 2.0;
    if (idx == 72) return 2.0;
    if (idx == 73) return 2.0;
    if (idx == 78) return 1.0;
    if (idx == 79) return 1.0;
    if (idx == 80) return 1.0;
    if (idx == 81) return 1.0;
    if (idx == 82) return 1.0;
    if (idx == 83) return 1.0;
    if (idx == 84) return 1.0;
    if (idx == 85) return 1.0;
    if (idx == 86) return 1.0;
    if (idx == 92) return 1.0;
    if (idx == 93) return 1.0;
    if (idx == 94) return 1.0;
    if (idx == 95) return 2.0;
    if (idx == 96) return 1.0;
    if (idx == 97) return 2.0;
    if (idx == 98) return 1.0;
    if (idx == 99) return 2.0;
    if (idx == 100) return 1.0;
    if (idx == 101) return 1.0;
    if (idx == 102) return 1.0;
    if (idx == 103) return 1.0;
    if (idx == 107) return 1.0;
    if (idx == 108) return 1.0;
    if (idx == 109) return 2.0;
    if (idx == 110) return 2.0;
    if (idx == 111) return 2.0;
    if (idx == 112) return 2.0;
    if (idx == 113) return 2.0;
    if (idx == 114) return 2.0;
    if (idx == 115) return 2.0;
    if (idx == 116) return 1.0;
    if (idx == 117) return 1.0;
    if (idx == 118) return 1.0;
    if (idx == 122) return 1.0;
    if (idx == 123) return 1.0;
    if (idx == 124) return 2.0;
    if (idx == 125) return 2.0;
    if (idx == 126) return 2.0;
    if (idx == 127) return 2.0;
    if (idx == 128) return 2.0;
    if (idx == 129) return 2.0;
    if (idx == 130) return 2.0;
    if (idx == 131) return 1.0;
    if (idx == 132) return 4.0;
    if (idx == 133) return 4.0;
    if (idx == 134) return 4.0;
    if (idx == 137) return 1.0;
    if (idx == 138) return 1.0;
    if (idx == 139) return 1.0;
    if (idx == 140) return 2.0;
    if (idx == 141) return 2.0;
    if (idx == 142) return 2.0;
    if (idx == 143) return 2.0;
    if (idx == 144) return 2.0;
    if (idx == 145) return 1.0;
    if (idx == 146) return 1.0;
    if (idx == 147) return 4.0;
    if (idx == 148) return 4.0;
    if (idx == 149) return 4.0;
    if (idx == 152) return 1.0;
    if (idx == 153) return 1.0;
    if (idx == 154) return 1.0;
    if (idx == 155) return 2.0;
    if (idx == 156) return 2.0;
    if (idx == 157) return 2.0;
    if (idx == 158) return 2.0;
    if (idx == 159) return 2.0;
    if (idx == 160) return 1.0;
    if (idx == 161) return 1.0;
    if (idx == 162) return 1.0;
    if (idx == 163) return 1.0;
    if (idx == 168) return 1.0;
    if (idx == 169) return 1.0;
    if (idx == 170) return 2.0;
    if (idx == 171) return 2.0;
    if (idx == 172) return 2.0;
    if (idx == 173) return 2.0;
    if (idx == 174) return 2.0;
    if (idx == 175) return 1.0;
    if (idx == 176) return 1.0;
    if (idx == 184) return 1.0;
    if (idx == 185) return 1.0;
    if (idx == 186) return 1.0;
    if (idx == 187) return 1.0;
    if (idx == 188) return 1.0;
    if (idx == 189) return 1.0;
    if (idx == 190) return 1.0;
    if (idx == 200) return 1.0;
    if (idx == 201) return 1.0;
    if (idx == 203) return 1.0;
    if (idx == 204) return 1.0;
    if (idx == 214) return 4.0;
    if (idx == 215) return 4.0;
    if (idx == 219) return 4.0;
    if (idx == 220) return 4.0;
    if (idx == 228) return 4.0;
    if (idx == 229) return 4.0;
    if (idx == 230) return 4.0;
    if (idx == 234) return 4.0;
    if (idx == 235) return 4.0;
    if (idx == 236) return 4.0;
    return 0.0;
}
vec2 bigData(int gi) {

    return vec2(0.0);
}
vec2 cellData(int idx) {
    if (idx < 1243) {
        if (idx < 869) {
            if (idx < 610) {
                if (idx < 514) {
                    if (idx < 425) {
                        if (idx < 336) {
                            if (idx < 247) {
                                if (idx < 246) {
                                    if (idx == 245) return vec2(104.0, 3.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 246) return vec2(97.0, 3.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 248) {
                                    if (idx == 247) return vec2(108.0, 3.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 335) {
                                        if (idx == 248) return vec2(116.0, 3.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 335) return vec2(115.0, 13.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 338) {
                                if (idx < 337) {
                                    if (idx == 336) return vec2(121.0, 13.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 337) return vec2(110.0, 13.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 423) {
                                    if (idx == 338) return vec2(99.0, 13.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 424) {
                                        if (idx == 423) return vec2(112.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 424) return vec2(111.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    } else {
                        if (idx < 430) {
                            if (idx < 427) {
                                if (idx < 426) {
                                    if (idx == 425) return vec2(119.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 426) return vec2(101.0, 2.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 428) {
                                    if (idx == 427) return vec2(114.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 429) {
                                        if (idx == 428) return vec2(111.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 429) return vec2(102.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 511) {
                                if (idx < 509) {
                                    if (idx == 430) return vec2(102.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 510) {
                                        if (idx == 509) return vec2(115.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 510) return vec2(121.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            } else {
                                if (idx < 512) {
                                    if (idx == 511) return vec2(115.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 513) {
                                        if (idx == 512) return vec2(116.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 513) return vec2(101.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    }
                } else {
                    if (idx < 598) {
                        if (idx < 520) {
                            if (idx < 516) {
                                if (idx < 515) {
                                    if (idx == 514) return vec2(109.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 515) return vec2(99.0, 11.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 517) {
                                    if (idx == 516) return vec2(116.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 519) {
                                        if (idx == 517) return vec2(108.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 519) return vec2(115.0, 15.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 524) {
                                if (idx < 521) {
                                    if (idx == 520) return vec2(116.0, 15.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 522) {
                                        if (idx == 521) return vec2(111.0, 15.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 522) return vec2(112.0, 15.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            } else {
                                if (idx < 525) {
                                    if (idx == 524) return vec2(115.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 526) {
                                        if (idx == 525) return vec2(115.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 526) return vec2(104.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    } else {
                        if (idx < 603) {
                            if (idx < 600) {
                                if (idx < 599) {
                                    if (idx == 598) return vec2(115.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 599) return vec2(121.0, 11.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 601) {
                                    if (idx == 600) return vec2(115.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 602) {
                                        if (idx == 601) return vec2(116.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 602) return vec2(101.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 606) {
                                if (idx < 604) {
                                    if (idx == 603) return vec2(109.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 605) {
                                        if (idx == 604) return vec2(99.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 605) return vec2(116.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            } else {
                                if (idx < 608) {
                                    if (idx == 606) return vec2(108.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 609) {
                                        if (idx == 608) return vec2(115.0, 15.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 609) return vec2(116.0, 15.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    }
                }
            } else {
                if (idx < 706) {
                    if (idx < 692) {
                        if (idx < 616) {
                            if (idx < 613) {
                                if (idx < 611) {
                                    if (idx == 610) return vec2(111.0, 15.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 611) return vec2(112.0, 15.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 614) {
                                    if (idx == 613) return vec2(99.0, 13.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 615) {
                                        if (idx == 614) return vec2(114.0, 13.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 615) return vec2(111.0, 13.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 688) {
                                if (idx < 687) {
                                    if (idx == 616) return vec2(110.0, 13.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 687) return vec2(105.0, 11.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 690) {
                                    if (idx == 688) return vec2(112.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 691) {
                                        if (idx == 690) return vec2(108.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 691) return vec2(105.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    } else {
                        if (idx < 699) {
                            if (idx < 695) {
                                if (idx < 693) {
                                    if (idx == 692) return vec2(110.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 693) return vec2(107.0, 2.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 696) {
                                    if (idx == 695) return vec2(115.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 697) {
                                        if (idx == 696) return vec2(101.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 697) return vec2(116.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 702) {
                                if (idx < 700) {
                                    if (idx == 699) return vec2(101.0, 3.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 701) {
                                        if (idx == 700) return vec2(116.0, 3.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 701) return vec2(104.0, 3.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            } else {
                                if (idx < 704) {
                                    if (idx == 702) return vec2(48.0, 3.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 705) {
                                        if (idx == 704) return vec2(100.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 705) return vec2(111.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    }
                } else {
                    if (idx < 787) {
                        if (idx < 780) {
                            if (idx < 777) {
                                if (idx < 707) {
                                    if (idx == 706) return vec2(119.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 707) return vec2(110.0, 11.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 778) {
                                    if (idx == 777) return vec2(110.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 779) {
                                        if (idx == 778) return vec2(109.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 779) return vec2(99.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 784) {
                                if (idx < 781) {
                                    if (idx == 780) return vec2(108.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 783) {
                                        if (idx == 781) return vec2(105.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 783) return vec2(110.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            } else {
                                if (idx < 785) {
                                    if (idx == 784) return vec2(101.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 786) {
                                        if (idx == 785) return vec2(116.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 786) return vec2(119.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    } else {
                        if (idx < 792) {
                            if (idx < 789) {
                                if (idx < 788) {
                                    if (idx == 787) return vec2(111.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 788) return vec2(114.0, 11.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 790) {
                                    if (idx == 789) return vec2(107.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 791) {
                                        if (idx == 790) return vec2(105.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 791) return vec2(110.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 796) {
                                if (idx < 794) {
                                    if (idx == 792) return vec2(103.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 795) {
                                        if (idx == 794) return vec2(111.0, 15.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 795) return vec2(102.0, 15.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            } else {
                                if (idx < 867) {
                                    if (idx == 796) return vec2(102.0, 15.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 868) {
                                        if (idx == 867) return vec2(115.0, 15.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 868) return vec2(121.0, 15.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    }
                }
            }
        } else {
            if (idx < 1057) {
                if (idx < 962) {
                    if (idx < 880) {
                        if (idx < 874) {
                            if (idx < 871) {
                                if (idx < 870) {
                                    if (idx == 869) return vec2(115.0, 15.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 870) return vec2(116.0, 15.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 872) {
                                    if (idx == 871) return vec2(101.0, 15.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 873) {
                                        if (idx == 872) return vec2(109.0, 15.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 873) return vec2(99.0, 15.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 877) {
                                if (idx < 875) {
                                    if (idx == 874) return vec2(116.0, 15.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 875) return vec2(108.0, 15.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 878) {
                                    if (idx == 877) return vec2(115.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 879) {
                                        if (idx == 878) return vec2(116.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 879) return vec2(111.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    } else {
                        if (idx < 886) {
                            if (idx < 883) {
                                if (idx < 882) {
                                    if (idx == 880) return vec2(112.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 882) return vec2(110.0, 13.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 884) {
                                    if (idx == 883) return vec2(103.0, 13.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 885) {
                                        if (idx == 884) return vec2(105.0, 13.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 885) return vec2(110.0, 13.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 959) {
                                if (idx < 957) {
                                    if (idx == 886) return vec2(120.0, 13.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 958) {
                                        if (idx == 957) return vec2(115.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 958) return vec2(121.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            } else {
                                if (idx < 960) {
                                    if (idx == 959) return vec2(115.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 961) {
                                        if (idx == 960) return vec2(116.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 961) return vec2(101.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    }
                } else {
                    if (idx < 975) {
                        if (idx < 968) {
                            if (idx < 964) {
                                if (idx < 963) {
                                    if (idx == 962) return vec2(109.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 963) return vec2(99.0, 11.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 965) {
                                    if (idx == 964) return vec2(116.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 967) {
                                        if (idx == 965) return vec2(108.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 967) return vec2(115.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 972) {
                                if (idx < 969) {
                                    if (idx == 968) return vec2(116.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 970) {
                                        if (idx == 969) return vec2(111.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 970) return vec2(112.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            } else {
                                if (idx < 973) {
                                    if (idx == 972) return vec2(109.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 974) {
                                        if (idx == 973) return vec2(121.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 974) return vec2(115.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    } else {
                        if (idx < 1050) {
                            if (idx < 1047) {
                                if (idx < 976) {
                                    if (idx == 975) return vec2(113.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 976) return vec2(108.0, 11.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1048) {
                                    if (idx == 1047) return vec2(115.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1049) {
                                        if (idx == 1048) return vec2(121.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1049) return vec2(115.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 1053) {
                                if (idx < 1051) {
                                    if (idx == 1050) return vec2(116.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1052) {
                                        if (idx == 1051) return vec2(101.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1052) return vec2(109.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            } else {
                                if (idx < 1054) {
                                    if (idx == 1053) return vec2(99.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1055) {
                                        if (idx == 1054) return vec2(116.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1055) return vec2(108.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    }
                }
            } else {
                if (idx < 1150) {
                    if (idx < 1138) {
                        if (idx < 1063) {
                            if (idx < 1059) {
                                if (idx < 1058) {
                                    if (idx == 1057) return vec2(115.0, 15.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1058) return vec2(116.0, 15.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1060) {
                                    if (idx == 1059) return vec2(111.0, 15.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1062) {
                                        if (idx == 1060) return vec2(112.0, 15.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1062) return vec2(100.0, 3.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 1066) {
                                if (idx < 1064) {
                                    if (idx == 1063) return vec2(111.0, 3.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1065) {
                                        if (idx == 1064) return vec2(99.0, 3.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1065) return vec2(107.0, 3.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            } else {
                                if (idx < 1067) {
                                    if (idx == 1066) return vec2(101.0, 3.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1137) {
                                        if (idx == 1067) return vec2(114.0, 3.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1137) return vec2(115.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    } else {
                        if (idx < 1143) {
                            if (idx < 1140) {
                                if (idx < 1139) {
                                    if (idx == 1138) return vec2(121.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1139) return vec2(115.0, 11.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1141) {
                                    if (idx == 1140) return vec2(116.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1142) {
                                        if (idx == 1141) return vec2(101.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1142) return vec2(109.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 1147) {
                                if (idx < 1144) {
                                    if (idx == 1143) return vec2(99.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1145) {
                                        if (idx == 1144) return vec2(116.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1145) return vec2(108.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            } else {
                                if (idx < 1148) {
                                    if (idx == 1147) return vec2(100.0, 13.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1149) {
                                        if (idx == 1148) return vec2(105.0, 13.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1149) return vec2(115.0, 13.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    }
                } else {
                    if (idx < 1230) {
                        if (idx < 1156) {
                            if (idx < 1152) {
                                if (idx < 1151) {
                                    if (idx == 1150) return vec2(97.0, 13.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1151) return vec2(98.0, 13.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1153) {
                                    if (idx == 1152) return vec2(108.0, 13.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1155) {
                                        if (idx == 1153) return vec2(101.0, 13.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1155) return vec2(115.0, 13.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 1227) {
                                if (idx < 1157) {
                                    if (idx == 1156) return vec2(115.0, 13.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1158) {
                                        if (idx == 1157) return vec2(104.0, 13.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1158) return vec2(100.0, 13.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            } else {
                                if (idx < 1228) {
                                    if (idx == 1227) return vec2(115.0, 15.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1229) {
                                        if (idx == 1228) return vec2(121.0, 15.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1229) return vec2(115.0, 15.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    } else {
                        if (idx < 1235) {
                            if (idx < 1232) {
                                if (idx < 1231) {
                                    if (idx == 1230) return vec2(116.0, 15.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1231) return vec2(101.0, 15.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1233) {
                                    if (idx == 1232) return vec2(109.0, 15.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1234) {
                                        if (idx == 1233) return vec2(99.0, 15.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1234) return vec2(116.0, 15.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 1239) {
                                if (idx < 1237) {
                                    if (idx == 1235) return vec2(108.0, 15.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1238) {
                                        if (idx == 1237) return vec2(115.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1238) return vec2(116.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            } else {
                                if (idx < 1240) {
                                    if (idx == 1239) return vec2(111.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1242) {
                                        if (idx == 1240) return vec2(112.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1242) return vec2(112.0, 3.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    } else {
        if (idx < 1522) {
            if (idx < 1416) {
                if (idx < 1331) {
                    if (idx < 1318) {
                        if (idx < 1248) {
                            if (idx < 1245) {
                                if (idx < 1244) {
                                    if (idx == 1243) return vec2(111.0, 3.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1244) return vec2(115.0, 3.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1246) {
                                    if (idx == 1245) return vec2(116.0, 3.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1247) {
                                        if (idx == 1246) return vec2(102.0, 3.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1247) return vec2(105.0, 3.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 1315) {
                                if (idx < 1314) {
                                    if (idx == 1248) return vec2(120.0, 3.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1314) return vec2(115.0, 11.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1316) {
                                    if (idx == 1315) return vec2(121.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1317) {
                                        if (idx == 1316) return vec2(115.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1317) return vec2(116.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    } else {
                        if (idx < 1324) {
                            if (idx < 1320) {
                                if (idx < 1319) {
                                    if (idx == 1318) return vec2(101.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1319) return vec2(109.0, 11.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1321) {
                                    if (idx == 1320) return vec2(99.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1322) {
                                        if (idx == 1321) return vec2(116.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1322) return vec2(108.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 1327) {
                                if (idx < 1325) {
                                    if (idx == 1324) return vec2(115.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1326) {
                                        if (idx == 1325) return vec2(116.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1326) return vec2(111.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            } else {
                                if (idx < 1329) {
                                    if (idx == 1327) return vec2(112.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1330) {
                                        if (idx == 1329) return vec2(98.0, 13.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1330) return vec2(97.0, 13.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    }
                } else {
                    if (idx < 1404) {
                        if (idx < 1336) {
                            if (idx < 1333) {
                                if (idx < 1332) {
                                    if (idx == 1331) return vec2(99.0, 13.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1332) return vec2(107.0, 13.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1334) {
                                    if (idx == 1333) return vec2(117.0, 13.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1335) {
                                        if (idx == 1334) return vec2(112.0, 13.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1335) return vec2(46.0, 13.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 1339) {
                                if (idx < 1337) {
                                    if (idx == 1336) return vec2(116.0, 13.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1338) {
                                        if (idx == 1337) return vec2(105.0, 13.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1338) return vec2(109.0, 13.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            } else {
                                if (idx < 1340) {
                                    if (idx == 1339) return vec2(101.0, 13.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1403) {
                                        if (idx == 1340) return vec2(114.0, 13.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1403) return vec2(115.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    } else {
                        if (idx < 1409) {
                            if (idx < 1406) {
                                if (idx < 1405) {
                                    if (idx == 1404) return vec2(121.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1405) return vec2(115.0, 2.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1407) {
                                    if (idx == 1406) return vec2(116.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1408) {
                                        if (idx == 1407) return vec2(101.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1408) return vec2(109.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 1413) {
                                if (idx < 1410) {
                                    if (idx == 1409) return vec2(99.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1411) {
                                        if (idx == 1410) return vec2(116.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1411) return vec2(108.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            } else {
                                if (idx < 1414) {
                                    if (idx == 1413) return vec2(115.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1415) {
                                        if (idx == 1414) return vec2(116.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1415) return vec2(111.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    }
                }
            } else {
                if (idx < 1498) {
                    if (idx < 1427) {
                        if (idx < 1422) {
                            if (idx < 1419) {
                                if (idx < 1418) {
                                    if (idx == 1416) return vec2(112.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1418) return vec2(78.0, 13.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1420) {
                                    if (idx == 1419) return vec2(101.0, 13.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1421) {
                                        if (idx == 1420) return vec2(116.0, 13.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1421) return vec2(119.0, 13.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 1424) {
                                if (idx < 1423) {
                                    if (idx == 1422) return vec2(111.0, 13.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1423) return vec2(114.0, 13.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1425) {
                                    if (idx == 1424) return vec2(107.0, 13.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1426) {
                                        if (idx == 1425) return vec2(77.0, 13.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1426) return vec2(97.0, 13.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    } else {
                        if (idx < 1492) {
                            if (idx < 1429) {
                                if (idx < 1428) {
                                    if (idx == 1427) return vec2(110.0, 13.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1428) return vec2(97.0, 13.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1430) {
                                    if (idx == 1429) return vec2(103.0, 13.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1431) {
                                        if (idx == 1430) return vec2(101.0, 13.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1431) return vec2(114.0, 13.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 1495) {
                                if (idx < 1493) {
                                    if (idx == 1492) return vec2(115.0, 15.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1494) {
                                        if (idx == 1493) return vec2(121.0, 15.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1494) return vec2(115.0, 15.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            } else {
                                if (idx < 1496) {
                                    if (idx == 1495) return vec2(116.0, 15.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1497) {
                                        if (idx == 1496) return vec2(101.0, 15.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1497) return vec2(109.0, 15.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    }
                } else {
                    if (idx < 1511) {
                        if (idx < 1504) {
                            if (idx < 1500) {
                                if (idx < 1499) {
                                    if (idx == 1498) return vec2(99.0, 15.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1499) return vec2(116.0, 15.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1502) {
                                    if (idx == 1500) return vec2(108.0, 15.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1503) {
                                        if (idx == 1502) return vec2(115.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1503) return vec2(116.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 1508) {
                                if (idx < 1505) {
                                    if (idx == 1504) return vec2(111.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1507) {
                                        if (idx == 1505) return vec2(112.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1507) return vec2(115.0, 3.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            } else {
                                if (idx < 1509) {
                                    if (idx == 1508) return vec2(121.0, 3.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1510) {
                                        if (idx == 1509) return vec2(115.0, 3.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1510) return vec2(116.0, 3.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    } else {
                        if (idx < 1516) {
                            if (idx < 1513) {
                                if (idx < 1512) {
                                    if (idx == 1511) return vec2(101.0, 3.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1512) return vec2(109.0, 3.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1514) {
                                    if (idx == 1513) return vec2(100.0, 3.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1515) {
                                        if (idx == 1514) return vec2(45.0, 3.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1515) return vec2(110.0, 3.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 1519) {
                                if (idx < 1517) {
                                    if (idx == 1516) return vec2(101.0, 3.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1518) {
                                        if (idx == 1517) return vec2(116.0, 3.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1518) return vec2(119.0, 3.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            } else {
                                if (idx < 1520) {
                                    if (idx == 1519) return vec2(111.0, 3.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1521) {
                                        if (idx == 1520) return vec2(114.0, 3.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1521) return vec2(107.0, 3.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    }
                }
            }
        } else {
            if (idx < 1683) {
                if (idx < 1603) {
                    if (idx < 1591) {
                        if (idx < 1585) {
                            if (idx < 1582) {
                                if (idx < 1581) {
                                    if (idx == 1522) return vec2(100.0, 3.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1581) return vec2(115.0, 11.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1583) {
                                    if (idx == 1582) return vec2(121.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1584) {
                                        if (idx == 1583) return vec2(115.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1584) return vec2(116.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 1587) {
                                if (idx < 1586) {
                                    if (idx == 1585) return vec2(101.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1586) return vec2(109.0, 11.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1588) {
                                    if (idx == 1587) return vec2(99.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1589) {
                                        if (idx == 1588) return vec2(116.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1589) return vec2(108.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    } else {
                        if (idx < 1596) {
                            if (idx < 1593) {
                                if (idx < 1592) {
                                    if (idx == 1591) return vec2(105.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1592) return vec2(115.0, 11.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1594) {
                                    if (idx == 1593) return vec2(111.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1595) {
                                        if (idx == 1594) return vec2(108.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1595) return vec2(97.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 1600) {
                                if (idx < 1597) {
                                    if (idx == 1596) return vec2(116.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1599) {
                                        if (idx == 1597) return vec2(101.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1599) return vec2(112.0, 13.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            } else {
                                if (idx < 1601) {
                                    if (idx == 1600) return vec2(111.0, 13.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1602) {
                                        if (idx == 1601) return vec2(119.0, 13.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1602) return vec2(101.0, 13.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    }
                } else {
                    if (idx < 1667) {
                        if (idx < 1608) {
                            if (idx < 1605) {
                                if (idx < 1604) {
                                    if (idx == 1603) return vec2(114.0, 13.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1604) return vec2(111.0, 13.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1606) {
                                    if (idx == 1605) return vec2(102.0, 13.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1607) {
                                        if (idx == 1606) return vec2(102.0, 13.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1607) return vec2(46.0, 13.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 1611) {
                                if (idx < 1609) {
                                    if (idx == 1608) return vec2(116.0, 13.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1610) {
                                        if (idx == 1609) return vec2(97.0, 13.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1610) return vec2(114.0, 13.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            } else {
                                if (idx < 1612) {
                                    if (idx == 1611) return vec2(103.0, 13.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1613) {
                                        if (idx == 1612) return vec2(101.0, 13.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1613) return vec2(116.0, 13.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    } else {
                        if (idx < 1675) {
                            if (idx < 1671) {
                                if (idx < 1669) {
                                    if (idx == 1667) return vec2(48.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1669) return vec2(48.0, 11.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1672) {
                                    if (idx == 1671) return vec2(50.0, 13.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1674) {
                                        if (idx == 1672) return vec2(53.0, 13.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1674) return vec2(49.0, 13.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 1680) {
                                if (idx < 1677) {
                                    if (idx == 1675) return vec2(50.0, 13.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1679) {
                                        if (idx == 1677) return vec2(42.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1679) return vec2(47.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            } else {
                                if (idx < 1681) {
                                    if (idx == 1680) return vec2(117.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1682) {
                                        if (idx == 1681) return vec2(115.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1682) return vec2(114.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    }
                }
            } else {
                if (idx < 1810) {
                    if (idx < 1695) {
                        if (idx < 1688) {
                            if (idx < 1685) {
                                if (idx < 1684) {
                                    if (idx == 1683) return vec2(47.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1684) return vec2(98.0, 11.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1686) {
                                    if (idx == 1685) return vec2(105.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1687) {
                                        if (idx == 1686) return vec2(110.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1687) return vec2(47.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 1691) {
                                if (idx < 1689) {
                                    if (idx == 1688) return vec2(97.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1690) {
                                        if (idx == 1689) return vec2(108.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1690) return vec2(101.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            } else {
                                if (idx < 1692) {
                                    if (idx == 1691) return vec2(114.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1693) {
                                        if (idx == 1692) return vec2(116.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1693) return vec2(115.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    } else {
                        if (idx < 1701) {
                            if (idx < 1698) {
                                if (idx < 1696) {
                                    if (idx == 1695) return vec2(62.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1696) return vec2(62.0, 2.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1699) {
                                    if (idx == 1698) return vec2(47.0, 15.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1700) {
                                        if (idx == 1699) return vec2(100.0, 15.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1700) return vec2(101.0, 15.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 1704) {
                                if (idx < 1702) {
                                    if (idx == 1701) return vec2(118.0, 15.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1703) {
                                        if (idx == 1702) return vec2(47.0, 15.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1703) return vec2(110.0, 15.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            } else {
                                if (idx < 1705) {
                                    if (idx == 1704) return vec2(117.0, 15.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1706) {
                                        if (idx == 1705) return vec2(108.0, 15.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1706) return vec2(108.0, 15.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    }
                } else {
                    if (idx < 1824) {
                        if (idx < 1817) {
                            if (idx < 1813) {
                                if (idx < 1812) {
                                    if (idx == 1810) return vec2(36.0, 3.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1812) return vec2(101.0, 11.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1814) {
                                    if (idx == 1813) return vec2(99.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1815) {
                                        if (idx == 1814) return vec2(104.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1815) return vec2(111.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 1820) {
                                if (idx < 1818) {
                                    if (idx == 1817) return vec2(34.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1819) {
                                        if (idx == 1818) return vec2(77.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1819) return vec2(101.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            } else {
                                if (idx < 1821) {
                                    if (idx == 1820) return vec2(114.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1822) {
                                        if (idx == 1821) return vec2(114.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1822) return vec2(121.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    } else {
                        if (idx < 1829) {
                            if (idx < 1826) {
                                if (idx < 1825) {
                                    if (idx == 1824) return vec2(67.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1825) return vec2(104.0, 11.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1827) {
                                    if (idx == 1826) return vec2(114.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1828) {
                                        if (idx == 1827) return vec2(105.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1828) return vec2(115.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 1832) {
                                if (idx < 1830) {
                                    if (idx == 1829) return vec2(116.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1831) {
                                        if (idx == 1830) return vec2(109.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1831) return vec2(97.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            } else {
                                if (idx < 1833) {
                                    if (idx == 1832) return vec2(115.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1834) {
                                        if (idx == 1833) return vec2(34.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1834) return vec2(124.0, 12.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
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
vec4 ringData(int i) {
    if (i == 0) return vec4(91.0, 44.0, 13.0, 15.0);
    if (i == 1) return vec4(147.0, 62.0, 9.0, 2.0);
    if (i == 2) return vec4(203.0, 80.0, 13.0, 13.0);
    if (i == 3) return vec4(259.0, 98.0, 9.0, 5.0);
    if (i == 4) return vec4(315.0, 116.0, 13.0, 9.0);
    if (i == 5) return vec4(371.0, 134.0, 9.0, 15.0);
    if (i == 6) return vec4(427.0, 152.0, 13.0, 2.0);
    if (i == 7) return vec4(483.0, 170.0, 9.0, 13.0);
    if (i == 8) return vec4(511.0, 188.0, 13.0, 5.0);
    return vec4(0.0);
}

vec4 sampleText(vec2 vp) {
    vec3 rgb = vec3(0.0);
    float alpha = 0.0;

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


void main() {
    highp vec2 res = max(ubuf.resolution, vec2(1.0, 1.0));
    highp vec2 frag = qt_TexCoord0 * res;
    float k = min(res.y * 0.94 / CANVAS.y, res.x * 0.72 / (PANEL_H.x * 2.0)) * ubuf.zoom;
    vec2 vp = (frag - res * 0.5) / k + vec2(CANVAS.x * 0.5, CANVAS.y * 0.5);

    float panelA = 0.0;
    {
        vec2 q = abs(vp - PANEL_C) - PANEL_H + vec2(22.0);
        float sd = length(max(q, vec2(0.0))) + min(max(q.x, q.y), 0.0) - 22.0;
        panelA = (1.0 - smoothstep(-1.2, 1.2, sd)) * ubuf.panel;
    }

    vec4 content = vec4(0.0);
    vec3 halo = vec3(0.0);
    vec4 tx = sampleText(vp);
    content = tx;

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

    consoleBox(vp, vec2(CANVAS.x * 0.5, 531.0), vec2(15.0, 21.0), vec3(1.0, 0.7, 0.3), content, halo);

    {
        vec2 q = abs(vp - PANEL_C) - PANEL_H + vec2(22.0);
        float sd = length(max(q, vec2(0.0))) + min(max(q.x, q.y), 0.0) - 22.0;
        float border = smoothstep(-2.2, -0.6, sd) * (1.0 - smoothstep(-0.6, 1.2, sd));
        halo += vec3(0.16, 0.25, 0.22) * border * ubuf.panel * 0.5;
    }

    vec4 col = vec4(0.0);
    col.rgb = vec3(0.028, 0.038, 0.038) * panelA;
    col.a = panelA;
    col.rgb = content.rgb + col.rgb * (1.0 - content.a);
    col.a = content.a + col.a * (1.0 - content.a);
    col.rgb += halo;
    fragColor = col * ubuf.qt_Opacity;
}
