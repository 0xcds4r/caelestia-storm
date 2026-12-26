from PIL import Image, ImageDraw, ImageFont, ImageFilter
import os, sys

W, H = 1080, 1350
FONT_PATH = "/usr/share/fonts/TTF/JetBrainsMonoNLNerdFontMono-Bold.ttf"
if not os.path.exists(FONT_PATH):
    FONT_PATH = "/usr/share/fonts/TTF/JetBrainsMonoNerdFontMono-Bold.ttf"
FONT_SIZE = 40

C = {
    'w': (0xf3, 0xef, 0xe0),
    'g': (0x4b, 0xe3, 0xa0),
    'r': (0xff, 0x5c, 0x6c),
    'y': (0xff, 0xd9, 0x66),
    'c': (0x6f, 0xd6, 0xe8),
}


def parse_line(s):
    import re
    out = []
    for m in re.finditer(r"\{(\w) ([^}]*)\}|([^{]+)", s):
        if m.group(1):
            out.append((m.group(2), m.group(1)))
        else:
            out.append((m.group(3), 'w'))
    return out


def draw_text_layer(size, lines, prompt, prompt_xy):
    """lines: list of (y, [(text, colorchar), ...]); returns RGBA image."""
    font = ImageFont.truetype(FONT_PATH, FONT_SIZE)
    adv = font.getlength("M")
    sharp = Image.new("RGBA", size, (0, 0, 0, 0))
    glow = Image.new("RGBA", size, (0, 0, 0, 0))
    ds = ImageDraw.Draw(sharp)
    dg = ImageDraw.Draw(glow)

    def put(y, parts, is_prompt=False):
        total = sum(font.getlength(t) for t, _ in parts)
        x = 540 - total / 2.0 if not is_prompt else prompt_xy[0]
        for t, c in parts:
            col = C[c] if c in C else (0xf3, 0xef, 0xe0)
            if c == 'w':
                dg.text((x, y), t, font=font, fill=col + (90,), anchor="lm")
                ds.text((x, y), t, font=font, fill=col + (255,), anchor="lm")
            else:
                dg.text((x, y), t, font=font, fill=col + (220,), anchor="lm")
                ds.text((x, y), t, font=font, fill=col + (255,), anchor="lm")
            x += font.getlength(t)
        return x

    for y, parts in lines:
        put(y, parts)
    put(prompt_xy[1], prompt, is_prompt=True)

    glow_small = glow.filter(ImageFilter.GaussianBlur(3))
    glow_big = glow.filter(ImageFilter.GaussianBlur(14))
    out = Image.new("RGBA", size, (0, 0, 0, 0))
    out = Image.alpha_composite(out, glow_big)
    out = Image.alpha_composite(out, glow_small)
    out = Image.alpha_composite(out, sharp)
    return out, adv


LINUX_LINES = [
    "{g su}", "cd {r ~}", "{y whoami}", "echo {g $USER}", "{r tree} ~/gifts",
    "ls {y /dev/snow}", "{g chmod} +x {r sled.sh}", "ssh {r santa}@lapland",
    "git {y switch} -c {g xmas}", "{g tar} -czf {r gifts.tgz} toys/",
    "grep {r nice} /var/log/kids", "{y find} /home -name {g '*.wish'}",
    "rsync {g gifts/} santa:{r /sleigh/}", "{r sudo} systemctl start {y rudolph}",
    "journalctl {y -fu} santa{g .service}", "{g 0 0 25 12 *} /usr/bin/{r deliver-gifts}",
]

SYSTEMD_LINES = [
    [("halt", 'g')],
    [("sync", 'r')],
    [("poweroff", 'y')],
    [("systemctl", 'w'), ("stop", 'g'), ("ssh", 'w')],
    [("systemctl", 'w'), ("stop", 'g'), ("cron", 'r')],
    [("ip", 'w'), ("link", 'y'), ("set", 'w'), ("eth0", 'g'), ("down", 'w')],
    [("nmcli", 'y'), ("networking", 'w'), ("off", 'g')],
    [("systemctl", 'g'), ("stop", 'w'), ("nginx", 'r')],
    [("systemctl", 'w'), ("stop", 'y'), ("mysql", 'w')],
    [("systemctl", 'y'), ("stop", 'g'), ("docker", 'g')],
    [("systemctl", 'w'), ("disable", 'r'), ("sshd", 'r')],
    [("systemctl", 'g'), ("stop", 'y'), ("postfix", 'g')],
    [("systemctl", 'w'), ("stop", 'y'), ("backup.timer", 'r')],
    [("systemctl", 'y'), ("stop", 'w'), ("NetworkManager", 'r')],
    [("systemctl", 'g'), ("stop", 'y'), ("systemd-networkd", 'g')],
    [("systemctl", 'w'), ("isolate", 'w'), ("poweroff.target", 'r')],
    [("0", 'w'), ("0", 'w'), ("25", 'r'), ("12", 'r'), ("*", 'w'), ("/usr/bin/alerts", 'w'), (">>", 'y'), ("/dev/null", 'g')],
]


def spaced(parts, y):
    txt = " ".join(t for t, _ in parts)
    out = []
    for i, (t, c) in enumerate(parts):
        if i:
            out.append((" ", 'w'))
        out.append((t, c))
    return (y, out)


def main(outdir):
    os.makedirs(outdir, exist_ok=True)
    # linux
    lines = [(196 + i * 54, parse_line(s)) for i, s in enumerate(LINUX_LINES)]
    prompt_parts = [("$ ", 'w'), ("cat christmas.txt", 'w')]
    txt, adv = draw_text_layer((W, H), lines, prompt_parts, (314, 1244))
    txt.save(os.path.join(outdir, "linux.png"))
    print("linux advance", adv)

    # systemd
    lines = [(176 + i * 48, spaced(parts, 0)[1]) for i, parts in enumerate(SYSTEMD_LINES)]
    prompt_parts = [("$ ", 'w'), ('echo "Merry Christmas"', 'w')]
    txt, adv = draw_text_layer((W, H), lines, prompt_parts, (276, 1170))
    txt.save(os.path.join(outdir, "systemd.png"))
    print("systemd advance", adv)

    # previews on dark bg
    for name in ("linux", "systemd"):
        im = Image.open(os.path.join(outdir, f"{name}.png"))
        bg = Image.new("RGBA", (W, H), (2, 8, 16, 255))
        if os.path.exists('/tmp/opencode/tree/peng_full.png'):
            bg = Image.alpha_composite(bg, Image.open('/tmp/opencode/tree/peng_full.png').convert("RGBA"))
        Image.alpha_composite(bg, im).convert("RGB").resize((540, 675)).save(os.path.join(outdir, f"{name}_preview.png"))


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "out")
