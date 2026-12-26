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

const int COLS = 57;
const int ROWS = 36;
const float CW = 7.0;
const float CHH = 17.0;
const float GLYPH_Y0 = 3.0;
const float GLYPH_H = 13.0;
const float GLYPH_X0 = 1.0;
const float GLYPH_W = 5.0;
const vec2 CANVAS = vec2(399.0, 612.0);
const vec2 PANEL_C = vec2(199.5, 306.0);
const vec2 PANEL_H = vec2(213.5, 318.0);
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
    if (gi == 0) return vec2(60.0, 2.0);
    if (gi == 1) return vec2(47.0, 3.0);
    if (gi == 2) return vec2(62.0, 2.0);
    return vec2(0.0);
}
vec2 cellData(int idx) {
    if (idx < 1226) {
        if (idx < 982) {
            if (idx < 765) {
                if (idx < 543) {
                    if (idx < 427) {
                        if (idx < 315) {
                            if (idx < 313) {
                                if (idx < 311) {
                                    if (idx == 310) return vec2(47.0, 6.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 311) return vec2(47.0, 6.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 314) {
                                    if (idx == 313) return vec2(88.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 314) return vec2(109.0, 2.0);
                                    return vec2(0.0, 0.0);
                                }
                            }
                        } else {
                            if (idx < 423) {
                                if (idx < 316) {
                                    if (idx == 315) return vec2(97.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 316) return vec2(115.0, 2.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 424) {
                                    if (idx == 423) return vec2(108.0, 1.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 425) {
                                        if (idx == 424) return vec2(101.0, 1.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 425) return vec2(116.0, 1.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    } else {
                        if (idx < 536) {
                            if (idx < 431) {
                                if (idx < 429) {
                                    if (idx == 427) return vec2(110.0, 1.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 429) return vec2(61.0, 14.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 432) {
                                    if (idx == 431) return vec2(53.0, 5.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 535) {
                                        if (idx == 432) return vec2(59.0, 14.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 535) return vec2(108.0, 1.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 539) {
                                if (idx < 537) {
                                    if (idx == 536) return vec2(101.0, 1.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 537) return vec2(116.0, 1.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 540) {
                                    if (idx == 539) return vec2(116.0, 1.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 541) {
                                        if (idx == 540) return vec2(105.0, 1.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 541) return vec2(112.0, 1.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    }
                } else {
                    if (idx < 654) {
                        if (idx < 648) {
                            if (idx < 546) {
                                if (idx < 545) {
                                    if (idx == 543) return vec2(61.0, 14.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 545) return vec2(34.0, 3.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 547) {
                                    if (idx == 546) return vec2(42.0, 3.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 548) {
                                        if (idx == 547) return vec2(34.0, 3.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 548) return vec2(59.0, 14.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 650) {
                                if (idx < 649) {
                                    if (idx == 648) return vec2(108.0, 1.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 649) return vec2(101.0, 1.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 652) {
                                    if (idx == 650) return vec2(116.0, 1.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 653) {
                                        if (idx == 652) return vec2(108.0, 1.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 653) return vec2(101.0, 1.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    } else {
                        if (idx < 661) {
                            if (idx < 657) {
                                if (idx < 655) {
                                    if (idx == 654) return vec2(97.0, 1.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 655) return vec2(102.0, 1.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 659) {
                                    if (idx == 657) return vec2(61.0, 14.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 660) {
                                        if (idx == 659) return vec2(34.0, 3.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 660) return vec2(94.0, 3.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 761) {
                                if (idx < 662) {
                                    if (idx == 661) return vec2(34.0, 3.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 662) return vec2(59.0, 14.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 762) {
                                    if (idx == 761) return vec2(108.0, 1.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 763) {
                                        if (idx == 762) return vec2(101.0, 1.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 763) return vec2(116.0, 1.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    }
                }
            } else {
                if (idx < 878) {
                    if (idx < 777) {
                        if (idx < 771) {
                            if (idx < 767) {
                                if (idx < 766) {
                                    if (idx == 765) return vec2(116.0, 1.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 766) return vec2(114.0, 1.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 768) {
                                    if (idx == 767) return vec2(117.0, 1.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 769) {
                                        if (idx == 768) return vec2(110.0, 1.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 769) return vec2(107.0, 1.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 774) {
                                if (idx < 773) {
                                    if (idx == 771) return vec2(61.0, 14.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 773) return vec2(34.0, 3.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 775) {
                                    if (idx == 774) return vec2(124.0, 3.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 776) {
                                        if (idx == 775) return vec2(124.0, 3.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 776) return vec2(124.0, 3.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    } else {
                        if (idx < 871) {
                            if (idx < 868) {
                                if (idx < 778) {
                                    if (idx == 777) return vec2(34.0, 3.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 778) return vec2(59.0, 14.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 869) {
                                    if (idx == 868) return vec2(99.0, 1.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 870) {
                                        if (idx == 869) return vec2(111.0, 1.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 870) return vec2(110.0, 1.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 874) {
                                if (idx < 872) {
                                    if (idx == 871) return vec2(115.0, 1.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 872) return vec2(116.0, 1.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 875) {
                                    if (idx == 874) return vec2(112.0, 1.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 876) {
                                        if (idx == 875) return vec2(97.0, 1.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 876) return vec2(100.0, 1.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    }
                } else {
                    if (idx < 892) {
                        if (idx < 887) {
                            if (idx < 882) {
                                if (idx < 880) {
                                    if (idx == 878) return vec2(61.0, 14.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 880) return vec2(105.0, 2.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 883) {
                                    if (idx == 882) return vec2(61.0, 14.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 885) {
                                        if (idx == 883) return vec2(62.0, 14.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 885) return vec2(34.0, 3.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 889) {
                                if (idx < 888) {
                                    if (idx == 887) return vec2(34.0, 3.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 888) return vec2(46.0, 14.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 890) {
                                    if (idx == 889) return vec2(114.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 891) {
                                        if (idx == 890) return vec2(101.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 891) return vec2(112.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    } else {
                        if (idx < 897) {
                            if (idx < 894) {
                                if (idx < 893) {
                                    if (idx == 892) return vec2(101.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 893) return vec2(97.0, 2.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 895) {
                                    if (idx == 894) return vec2(116.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 896) {
                                        if (idx == 895) return vec2(40.0, 14.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 896) return vec2(105.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 979) {
                                if (idx < 898) {
                                    if (idx == 897) return vec2(41.0, 14.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 898) return vec2(59.0, 14.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 980) {
                                    if (idx == 979) return vec2(99.0, 1.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 981) {
                                        if (idx == 980) return vec2(111.0, 1.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 981) return vec2(110.0, 1.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    }
                }
            }
        } else {
            if (idx < 1106) {
                if (idx < 1007) {
                    if (idx < 997) {
                        if (idx < 989) {
                            if (idx < 985) {
                                if (idx < 983) {
                                    if (idx == 982) return vec2(115.0, 1.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 983) return vec2(116.0, 1.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 986) {
                                    if (idx == 985) return vec2(114.0, 1.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 987) {
                                        if (idx == 986) return vec2(111.0, 1.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 987) return vec2(119.0, 1.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 993) {
                                if (idx < 991) {
                                    if (idx == 989) return vec2(61.0, 14.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 991) return vec2(105.0, 2.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 994) {
                                    if (idx == 993) return vec2(61.0, 14.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 996) {
                                        if (idx == 994) return vec2(62.0, 14.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 996) return vec2(108.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    } else {
                        if (idx < 1002) {
                            if (idx < 999) {
                                if (idx < 998) {
                                    if (idx == 997) return vec2(101.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 998) return vec2(97.0, 2.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1000) {
                                    if (idx == 999) return vec2(102.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1001) {
                                        if (idx == 1000) return vec2(46.0, 14.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1001) return vec2(114.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 1004) {
                                if (idx < 1003) {
                                    if (idx == 1002) return vec2(101.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1003) return vec2(112.0, 2.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1005) {
                                    if (idx == 1004) return vec2(101.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1006) {
                                        if (idx == 1005) return vec2(97.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1006) return vec2(116.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    }
                } else {
                    if (idx < 1093) {
                        if (idx < 1012) {
                            if (idx < 1009) {
                                if (idx < 1008) {
                                    if (idx == 1007) return vec2(40.0, 14.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1008) return vec2(50.0, 5.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1010) {
                                    if (idx == 1009) return vec2(42.0, 14.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1011) {
                                        if (idx == 1010) return vec2(105.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1011) return vec2(43.0, 14.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 1014) {
                                if (idx < 1013) {
                                    if (idx == 1012) return vec2(49.0, 5.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1013) return vec2(41.0, 14.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1091) {
                                    if (idx == 1014) return vec2(59.0, 14.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1092) {
                                        if (idx == 1091) return vec2(99.0, 1.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1092) return vec2(111.0, 1.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    } else {
                        if (idx < 1099) {
                            if (idx < 1095) {
                                if (idx < 1094) {
                                    if (idx == 1093) return vec2(110.0, 1.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1094) return vec2(115.0, 1.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1097) {
                                    if (idx == 1095) return vec2(116.0, 1.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1098) {
                                        if (idx == 1097) return vec2(103.0, 1.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1098) return vec2(114.0, 1.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 1102) {
                                if (idx < 1100) {
                                    if (idx == 1099) return vec2(111.0, 1.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1100) return vec2(119.0, 1.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1104) {
                                    if (idx == 1102) return vec2(61.0, 14.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1105) {
                                        if (idx == 1104) return vec2(40.0, 14.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1105) return vec2(95.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    }
                }
            } else {
                if (idx < 1130) {
                    if (idx < 1118) {
                        if (idx < 1113) {
                            if (idx < 1108) {
                                if (idx < 1107) {
                                    if (idx == 1106) return vec2(44.0, 14.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1107) return vec2(105.0, 2.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1110) {
                                    if (idx == 1108) return vec2(41.0, 14.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1111) {
                                        if (idx == 1110) return vec2(61.0, 14.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1111) return vec2(62.0, 14.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 1115) {
                                if (idx < 1114) {
                                    if (idx == 1113) return vec2(112.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1114) return vec2(97.0, 2.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1116) {
                                    if (idx == 1115) return vec2(100.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1117) {
                                        if (idx == 1116) return vec2(40.0, 14.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1117) return vec2(110.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    } else {
                        if (idx < 1125) {
                            if (idx < 1120) {
                                if (idx < 1119) {
                                    if (idx == 1118) return vec2(45.0, 14.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1119) return vec2(105.0, 2.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1122) {
                                    if (idx == 1120) return vec2(41.0, 14.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1124) {
                                        if (idx == 1122) return vec2(43.0, 14.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1124) return vec2(114.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 1127) {
                                if (idx < 1126) {
                                    if (idx == 1125) return vec2(111.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1126) return vec2(119.0, 2.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1128) {
                                    if (idx == 1127) return vec2(40.0, 14.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1129) {
                                        if (idx == 1128) return vec2(105.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1129) return vec2(41.0, 14.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    }
                } else {
                    if (idx < 1215) {
                        if (idx < 1208) {
                            if (idx < 1205) {
                                if (idx < 1204) {
                                    if (idx == 1130) return vec2(59.0, 14.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1204) return vec2(99.0, 1.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1206) {
                                    if (idx == 1205) return vec2(111.0, 1.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1207) {
                                        if (idx == 1206) return vec2(110.0, 1.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1207) return vec2(115.0, 1.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 1211) {
                                if (idx < 1210) {
                                    if (idx == 1208) return vec2(116.0, 1.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1210) return vec2(116.0, 1.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1212) {
                                    if (idx == 1211) return vec2(114.0, 1.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1213) {
                                        if (idx == 1212) return vec2(101.0, 1.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1213) return vec2(101.0, 1.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    } else {
                        if (idx < 1221) {
                            if (idx < 1218) {
                                if (idx < 1217) {
                                    if (idx == 1215) return vec2(61.0, 14.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1217) return vec2(65.0, 2.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1219) {
                                    if (idx == 1218) return vec2(114.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1220) {
                                        if (idx == 1219) return vec2(114.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1220) return vec2(97.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 1223) {
                                if (idx < 1222) {
                                    if (idx == 1221) return vec2(121.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1222) return vec2(46.0, 14.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1224) {
                                    if (idx == 1223) return vec2(102.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1225) {
                                        if (idx == 1224) return vec2(114.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1225) return vec2(111.0, 2.0);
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
        if (idx < 1441) {
            if (idx < 1337) {
                if (idx < 1314) {
                    if (idx < 1235) {
                        if (idx < 1230) {
                            if (idx < 1228) {
                                if (idx < 1227) {
                                    if (idx == 1226) return vec2(109.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1227) return vec2(40.0, 14.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1229) {
                                    if (idx == 1228) return vec2(123.0, 14.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1229) return vec2(108.0, 2.0);
                                    return vec2(0.0, 0.0);
                                }
                            }
                        } else {
                            if (idx < 1232) {
                                if (idx < 1231) {
                                    if (idx == 1230) return vec2(101.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1231) return vec2(110.0, 2.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1233) {
                                    if (idx == 1232) return vec2(103.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1234) {
                                        if (idx == 1233) return vec2(116.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1234) return vec2(104.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    } else {
                        if (idx < 1242) {
                            if (idx < 1238) {
                                if (idx < 1237) {
                                    if (idx == 1235) return vec2(58.0, 14.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1237) return vec2(110.0, 2.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1239) {
                                    if (idx == 1238) return vec2(125.0, 14.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1241) {
                                        if (idx == 1239) return vec2(44.0, 14.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1241) return vec2(103.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 1244) {
                                if (idx < 1243) {
                                    if (idx == 1242) return vec2(114.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1243) return vec2(111.0, 2.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1245) {
                                    if (idx == 1244) return vec2(119.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1246) {
                                        if (idx == 1245) return vec2(41.0, 14.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1246) return vec2(59.0, 14.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    }
                } else {
                    if (idx < 1327) {
                        if (idx < 1320) {
                            if (idx < 1316) {
                                if (idx < 1315) {
                                    if (idx == 1314) return vec2(99.0, 1.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1315) return vec2(111.0, 1.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1317) {
                                    if (idx == 1316) return vec2(110.0, 1.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1318) {
                                        if (idx == 1317) return vec2(115.0, 1.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1318) return vec2(116.0, 1.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 1322) {
                                if (idx < 1321) {
                                    if (idx == 1320) return vec2(112.0, 1.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1321) return vec2(105.0, 1.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1323) {
                                    if (idx == 1322) return vec2(110.0, 1.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1325) {
                                        if (idx == 1323) return vec2(101.0, 1.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1325) return vec2(61.0, 14.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    } else {
                        if (idx < 1332) {
                            if (idx < 1329) {
                                if (idx < 1328) {
                                    if (idx == 1327) return vec2(91.0, 14.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1328) return vec2(112.0, 2.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1330) {
                                    if (idx == 1329) return vec2(97.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1331) {
                                        if (idx == 1330) return vec2(100.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1331) return vec2(40.0, 14.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 1334) {
                                if (idx < 1333) {
                                    if (idx == 1332) return vec2(110.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1333) return vec2(41.0, 14.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1335) {
                                    if (idx == 1334) return vec2(43.0, 14.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1336) {
                                        if (idx == 1335) return vec2(116.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1336) return vec2(105.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    }
                }
            } else {
                if (idx < 1359) {
                    if (idx < 1349) {
                        if (idx < 1343) {
                            if (idx < 1340) {
                                if (idx < 1338) {
                                    if (idx == 1337) return vec2(112.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1338) return vec2(44.0, 14.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1341) {
                                    if (idx == 1340) return vec2(46.0, 14.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1342) {
                                        if (idx == 1341) return vec2(46.0, 14.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1342) return vec2(46.0, 14.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 1345) {
                                if (idx < 1344) {
                                    if (idx == 1343) return vec2(116.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1344) return vec2(114.0, 2.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1346) {
                                    if (idx == 1345) return vec2(101.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1347) {
                                        if (idx == 1346) return vec2(101.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1347) return vec2(44.0, 14.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    } else {
                        if (idx < 1354) {
                            if (idx < 1351) {
                                if (idx < 1350) {
                                    if (idx == 1349) return vec2(112.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1350) return vec2(97.0, 2.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1352) {
                                    if (idx == 1351) return vec2(100.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1353) {
                                        if (idx == 1352) return vec2(40.0, 14.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1353) return vec2(110.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 1356) {
                                if (idx < 1355) {
                                    if (idx == 1354) return vec2(45.0, 14.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1355) return vec2(49.0, 5.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1357) {
                                    if (idx == 1356) return vec2(41.0, 14.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1358) {
                                        if (idx == 1357) return vec2(43.0, 14.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1358) return vec2(116.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    }
                } else {
                    if (idx < 1431) {
                        if (idx < 1364) {
                            if (idx < 1361) {
                                if (idx < 1360) {
                                    if (idx == 1359) return vec2(114.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1360) return vec2(117.0, 2.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1362) {
                                    if (idx == 1361) return vec2(110.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1363) {
                                        if (idx == 1362) return vec2(107.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1363) return vec2(93.0, 14.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 1428) {
                                if (idx < 1427) {
                                    if (idx == 1364) return vec2(59.0, 14.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1427) return vec2(99.0, 2.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1429) {
                                    if (idx == 1428) return vec2(111.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1430) {
                                        if (idx == 1429) return vec2(110.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1430) return vec2(115.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    } else {
                        if (idx < 1436) {
                            if (idx < 1433) {
                                if (idx < 1432) {
                                    if (idx == 1431) return vec2(111.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1432) return vec2(108.0, 2.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1434) {
                                    if (idx == 1433) return vec2(101.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1435) {
                                        if (idx == 1434) return vec2(46.0, 14.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1435) return vec2(108.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 1438) {
                                if (idx < 1437) {
                                    if (idx == 1436) return vec2(111.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1437) return vec2(103.0, 2.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1439) {
                                    if (idx == 1438) return vec2(40.0, 14.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1440) {
                                        if (idx == 1439) return vec2(112.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1440) return vec2(105.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    }
                }
            }
        } else {
            if (idx < 1623) {
                if (idx < 1463) {
                    if (idx < 1451) {
                        if (idx < 1446) {
                            if (idx < 1443) {
                                if (idx < 1442) {
                                    if (idx == 1441) return vec2(110.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1442) return vec2(101.0, 2.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1444) {
                                    if (idx == 1443) return vec2(46.0, 14.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1445) {
                                        if (idx == 1444) return vec2(106.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1445) return vec2(111.0, 2.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 1448) {
                                if (idx < 1447) {
                                    if (idx == 1446) return vec2(105.0, 2.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1447) return vec2(110.0, 2.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1449) {
                                    if (idx == 1448) return vec2(40.0, 14.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1450) {
                                        if (idx == 1449) return vec2(34.0, 3.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1450) return vec2(92.0, 3.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    } else {
                        if (idx < 1458) {
                            if (idx < 1453) {
                                if (idx < 1452) {
                                    if (idx == 1451) return vec2(110.0, 3.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1452) return vec2(34.0, 3.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1455) {
                                    if (idx == 1453) return vec2(41.0, 14.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1457) {
                                        if (idx == 1455) return vec2(43.0, 14.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1457) return vec2(34.0, 3.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 1460) {
                                if (idx < 1459) {
                                    if (idx == 1458) return vec2(92.0, 3.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1459) return vec2(110.0, 3.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1461) {
                                    if (idx == 1460) return vec2(77.0, 3.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1462) {
                                        if (idx == 1461) return vec2(101.0, 3.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1462) return vec2(114.0, 3.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    }
                } else {
                    if (idx < 1474) {
                        if (idx < 1469) {
                            if (idx < 1466) {
                                if (idx < 1464) {
                                    if (idx == 1463) return vec2(114.0, 3.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1464) return vec2(121.0, 3.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1467) {
                                    if (idx == 1466) return vec2(67.0, 3.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1468) {
                                        if (idx == 1467) return vec2(104.0, 3.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1468) return vec2(114.0, 3.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 1471) {
                                if (idx < 1470) {
                                    if (idx == 1469) return vec2(105.0, 3.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1470) return vec2(115.0, 3.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1472) {
                                    if (idx == 1471) return vec2(116.0, 3.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1473) {
                                        if (idx == 1472) return vec2(109.0, 3.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1473) return vec2(97.0, 3.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    } else {
                        if (idx < 1510) {
                            if (idx < 1476) {
                                if (idx < 1475) {
                                    if (idx == 1474) return vec2(115.0, 3.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1475) return vec2(33.0, 3.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1477) {
                                    if (idx == 1476) return vec2(34.0, 3.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1478) {
                                        if (idx == 1477) return vec2(41.0, 14.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1478) return vec2(59.0, 14.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 1567) {
                                if (idx < 1566) {
                                    if (idx == 1510) return vec2(42.0, 9.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1566) return vec2(94.0, 3.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1568) {
                                    if (idx == 1567) return vec2(94.0, 3.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1622) {
                                        if (idx == 1568) return vec2(94.0, 3.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1622) return vec2(94.0, 3.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    }
                }
            } else {
                if (idx < 1794) {
                    if (idx < 1684) {
                        if (idx < 1679) {
                            if (idx < 1625) {
                                if (idx < 1624) {
                                    if (idx == 1623) return vec2(94.0, 3.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1624) return vec2(94.0, 3.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1626) {
                                    if (idx == 1625) return vec2(94.0, 3.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1678) {
                                        if (idx == 1626) return vec2(94.0, 3.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1678) return vec2(94.0, 3.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 1681) {
                                if (idx < 1680) {
                                    if (idx == 1679) return vec2(94.0, 3.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1680) return vec2(94.0, 3.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1682) {
                                    if (idx == 1681) return vec2(94.0, 3.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1683) {
                                        if (idx == 1682) return vec2(94.0, 3.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1683) return vec2(94.0, 3.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    } else {
                        if (idx < 1738) {
                            if (idx < 1735) {
                                if (idx < 1734) {
                                    if (idx == 1684) return vec2(94.0, 3.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1734) return vec2(94.0, 3.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1736) {
                                    if (idx == 1735) return vec2(94.0, 3.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1737) {
                                        if (idx == 1736) return vec2(94.0, 3.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1737) return vec2(94.0, 3.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 1740) {
                                if (idx < 1739) {
                                    if (idx == 1738) return vec2(94.0, 3.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1739) return vec2(94.0, 3.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1741) {
                                    if (idx == 1740) return vec2(94.0, 3.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1742) {
                                        if (idx == 1741) return vec2(94.0, 3.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1742) return vec2(94.0, 3.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    }
                } else {
                    if (idx < 1908) {
                        if (idx < 1902) {
                            if (idx < 1796) {
                                if (idx < 1795) {
                                    if (idx == 1794) return vec2(124.0, 1.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1795) return vec2(124.0, 1.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1899) {
                                    if (idx == 1796) return vec2(124.0, 1.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1901) {
                                        if (idx == 1899) return vec2(62.0, 3.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1901) return vec2(77.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 1904) {
                                if (idx < 1903) {
                                    if (idx == 1902) return vec2(101.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1903) return vec2(114.0, 11.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1905) {
                                    if (idx == 1904) return vec2(114.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1907) {
                                        if (idx == 1905) return vec2(121.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1907) return vec2(67.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        }
                    } else {
                        if (idx < 1913) {
                            if (idx < 1910) {
                                if (idx < 1909) {
                                    if (idx == 1908) return vec2(104.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1909) return vec2(114.0, 11.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1911) {
                                    if (idx == 1910) return vec2(105.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1912) {
                                        if (idx == 1911) return vec2(115.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1912) return vec2(116.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    }
                                }
                            }
                        } else {
                            if (idx < 1915) {
                                if (idx < 1914) {
                                    if (idx == 1913) return vec2(109.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx == 1914) return vec2(97.0, 11.0);
                                    return vec2(0.0, 0.0);
                                }
                            } else {
                                if (idx < 1916) {
                                    if (idx == 1915) return vec2(115.0, 11.0);
                                    return vec2(0.0, 0.0);
                                } else {
                                    if (idx < 1918) {
                                        if (idx == 1916) return vec2(33.0, 11.0);
                                        return vec2(0.0, 0.0);
                                    } else {
                                        if (idx == 1918) return vec2(95.0, 12.0);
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


vec4 sampleText(vec2 vp) {
    vec3 rgb = vec3(0.0);
    float alpha = 0.0;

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


    vec4 col = vec4(0.0);
    col.rgb = vec3(0.008, 0.031, 0.063) * panelA + aurora(vp, ubuf.time) * panelA * (0.55 + 0.45 * ubuf.glow);
    col.a = panelA;
    col.rgb = content.rgb + col.rgb * (1.0 - content.a);
    col.a = content.a + col.a * (1.0 - content.a);
    col.rgb += halo;
    fragColor = col * ubuf.qt_Opacity;
}
