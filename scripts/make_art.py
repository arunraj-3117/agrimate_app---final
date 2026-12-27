"""Draws the nine page backgrounds (original SVG art)."""
import math, random
from pathlib import Path

W, H = 1600, 1000
OUT = Path(__file__).resolve().parent.parent / "frontend/public/backgrounds"


def el(tag, **a):
    return f"<{tag} " + " ".join(f'{k.replace("_", "-")}="{v}"' for k, v in a.items()) + "/>"


def sky(top, bottom, sun=(1250, 170)):
    s = (f'<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{top}"/>'
         f'<stop offset="1" stop-color="{bottom}"/></linearGradient><radialGradient id="g"><stop offset="0" stop-color="#fff8d6"/>'
         f'<stop offset="1" stop-color="#fff8d6" stop-opacity="0"/></radialGradient></defs>')
    s += el("rect", width=W, height=H, fill="url(#s)")
    s += el("circle", cx=sun[0], cy=sun[1], r=230, fill="url(#g)") + el("circle", cx=sun[0], cy=sun[1], r=55, fill="#fff3bd")
    return s


def clouds(r, n=6):
    s = ""
    for _ in range(n):
        x, y = r.randint(0, W), r.randint(60, 330)
        for dx, dy, rad in [(0, 0, 46), (48, -18, 58), (105, 0, 44), (55, 14, 50)]:
            s += el("circle", cx=x + dx, cy=y + dy, r=rad, fill="#fff", opacity=.45)
    return s


def hill(y, amp, color, r):
    p = r.random() * 6
    pts = " ".join(f"L{x},{y + math.sin(x / 260 + p) * amp + math.sin(x / 91 + p) * amp * .3:.0f}" for x in range(0, W + 50, 50))
    return el("path", d=f"M0,{H} {pts} L{W},{H}Z", fill=color)


def tree(x, y, s, r):
    out = el("rect", x=x - 6 * s, y=y - 40 * s, width=12 * s, height=60 * s, fill="#5b4630")
    for _ in range(14):
        out += el("circle", cx=x + r.randint(-45, 45) * s, cy=y - 75 * s + r.randint(-35, 30) * s,
                  r=r.randint(24, 40) * s, fill=r.choice(["#2f6b2f", "#3f8236", "#4f9440"]))
    return out


def leaf(x, y, size, angle, color):
    return (f'<g transform="translate({x:.0f},{y:.0f}) rotate({angle:.0f}) scale({size / 100:.2f})">'
            f'<path d="M0,0 C25,-45 75,-45 100,0 C75,45 25,45 0,0Z" fill="{color}"/>'
            f'<path d="M4,0 H88" stroke="#d8efb8" stroke-width="3" opacity=".6"/></g>')


def rows(horizon, r, colors=("#4f8f2f", "#8a6a3f"), x0=0, x1=W, vx=800):
    """Crop rows running towards a vanishing point."""
    s = el("rect", x=x0, y=horizon, width=x1 - x0, height=H - horizon, fill=colors[1])
    for i in range(-9, 10):
        bx = vx + i * 270
        s += el("path", d=f"M{vx + i * 6},{horizon} L{bx - 85},{H} L{bx + 85},{H}Z", fill=colors[0])
        for k in range(22):
            t = ((k + r.random() * .5) / 22) ** 1.7
            x, y, size = vx + i * 6 + (bx - vx - i * 6) * t, horizon + (H - horizon) * t, 6 + 50 * t
            for a in (-150, -110, -70, -30):
                s += leaf(x, y, size, a + r.randint(-12, 12), r.choice(["#63a83a", "#7cbc45", "#4a8c30"]))
    return f'<clipPath id="c{x0}"><rect x="{x0}" y="{horizon}" width="{x1 - x0}" height="{H - horizon}"/></clipPath><g clip-path="url(#c{x0})">{s}</g>'


def tractor(x, y, s=1.0):
    g = (el("rect", x=0, y=-62, width=150, height=45, rx=8, fill="#2f7d32") + el("rect", x=105, y=-78, width=8, height=20, fill="#333")
         + el("path", d="M10,-62 L22,-140 H88 L98,-62Z", fill="#2f7d32") + el("path", d="M26,-70 L34,-128 H78 L84,-70Z", fill="#cfe8ef")
         + el("rect", x=14, y=-148, width=84, height=10, rx=4, fill="#1f5b23"))
    for cx, rad in ((30, 46), (138, 29)):
        g += el("circle", cx=cx, cy=-12, r=rad, fill="#222") + el("circle", cx=cx, cy=-12, r=rad * .45, fill="#e9b824")
    return f'<g transform="translate({x},{y}) scale({s})">{g}</g>'


def farmer(x, y, s=1.0, extra=""):
    g = (el("path", d="M-22,0 L-12,-95 H16 L28,0 H8 L2,-60 L-4,0Z", fill="#f1ead8")
         + el("path", d="M-28,-175 Q2,-195 32,-175 L22,-90 H-18Z", fill="#2e6f8e")
         + el("circle", cx=2, cy=-208, r=23, fill="#a8704a") + el("path", d="M-25,-222 Q2,-262 30,-222Z", fill="#d9772b")
         + el("path", d="M-26,-165 L-52,-105 M30,-165 L55,-120", stroke="#a8704a", stroke_width=13, stroke_linecap="round", fill="none") + extra)
    return f'<g transform="translate({x},{y}) scale({s})">{g}</g>'


def card(x, y, w, h, angle, inner):
    return (f'<g transform="translate({x},{y}) rotate({angle})">' + el("rect", width=w, height=h, rx=14, fill="#fffdf6")
            + inner + "</g>")


def landscape(r, top="#8ecdf0", bottom="#e8f6e4", horizon=520, sun=(1250, 170)):
    s = sky(top, bottom, sun) + clouds(r) + hill(horizon - 90, 40, "#9cc7a0", r) + hill(horizon - 40, 28, "#6fae6a", r)
    for x in range(40, W, 115):
        s += tree(x + r.randint(-30, 30), horizon - 5, r.uniform(.45, .7), r)
    return s


def scene(name):
    r = random.Random(name)
    if name == "chat":
        s = landscape(r) + rows(520, r) + tractor(1320, 640, 1.15) + tree(1540, 610, 2.1, r)
        for i in range(16):
            s += leaf(-20 + r.randint(0, 90), -10 + i * 14, r.randint(70, 150), r.randint(-20, 70), r.choice(["#3f8a2e", "#69aa39"]))
    elif name == "knowledge":
        s = landscape(r, "#bfe0e8", "#f3f0dc", 560) + rows(560, r)
        for x, y, a in ((150, 620, -9), (640, 700, 4), (1120, 610, 11)):
            inner = "".join(el("rect", x=30, y=110 + i * 28, width=r.randint(150, 240), height=9, rx=4, fill="#b9c4a8") for i in range(8))
            inner += el("rect", x=30, y=30, width=150, height=18, rx=6, fill="#2f6b2f") + leaf(195, 75, 85, -45, "#63a83a")
            s += card(x, y, 300, 380, a, inner)
    elif name == "memory":
        s = landscape(r, "#f4c98a", "#fdf0cf", 540, (420, 330)) + rows(540, r, ("#6f9a2c", "#7a5a34")) + farmer(1240, 940, 2.1)
    elif name == "scheduler":
        s = landscape(r, "#9fd4ee", "#eef7df", 500) + rows(500, r, ("#5d9433", "#96693d"), vx=500)
        inner = el("rect", width=420, height=80, rx=14, fill="#2f7d32")
        for i in range(28):
            x, y = 24 + (i % 7) * 55, 105 + (i // 7) * 55
            inner += el("rect", x=x, y=y, width=42, height=42, rx=8, fill="#cde8b5" if i in (3, 11, 19, 24) else "#ecefe4")
            if i in (3, 11, 19, 24):
                inner += leaf(x + 10, y + 30, 28, -45, "#2f7d32")
        s += card(1080, 560, 420, 345, 5, inner)
    elif name == "compare":
        s = landscape(r, "#a9d8f2", "#f2f5dc", 480)
        for x0, x1, c in ((0, 533, ("#d9b23f", "#b58a2e")), (533, 1066, ("#4f8f2f", "#8a6a3f")), (1066, 1600, ("#86b83c", "#5f4a30"))):
            s += rows(480, r, c, x0, x1, (x0 + x1) // 2)
        s += el("path", d="M533,480V1000M1066,480V1000", stroke="#f1e6c8", stroke_width=14)
    elif name == "growth":
        s = landscape(r, "#b5e2f0", "#f4f8e2", 620) + el("rect", y=720, width=W, height=280, fill="#6f4e30")
        for i, x in enumerate((180, 470, 770, 1090, 1420)):
            h = 30 + i * 85
            s += el("ellipse", cx=x, cy=735, rx=100, ry=24, fill="#59391f")
            s += el("path", d=f"M{x},735 q-14,-{h / 2} 0,-{h}", stroke="#3f7f2c", stroke_width=6 + i * 3, fill="none")
            for k in range(i + 1):
                y = 735 - h * (k + 1) / (i + 1)
                s += leaf(x - 4, y, 40 + i * 14, -28, "#5ea637") + leaf(x - 4, y, 40 + i * 14, -152, "#4b9130")
            if i == 4:
                for dx, dy in ((-45, 150), (40, 230), (-30, 290), (50, 100)):
                    s += el("circle", cx=x + dx, cy=735 - dy, r=22, fill="#d8432f")
            s += el("path", d=f"M{x},750 q-20,45 -40,70 M{x},750 q15,50 35,85 M{x},750 v100", stroke="#e8d3a8", stroke_width=3, fill="none")
    elif name == "safety":
        sprayer = (el("rect", x=-52, y=-180, width=34, height=80, rx=10, fill="#e9b824") + el("rect", x=-15, y=-212, width=36, height=20, rx=6, fill="#eef")
                   + el("path", d="M55,-120 L135,-90", stroke="#444", stroke_width=6))
        s = landscape(r, "#b8d9d0", "#f8efd0", 520) + rows(520, r) + farmer(1180, 900, 1.8, sprayer)
        for _ in range(90):
            t = r.random()
            s += el("circle", cx=1425 + t * 170, cy=738 + t * 80 + r.uniform(-60, 60) * t, r=r.uniform(2, 6), fill="#fff", opacity=.7)
        s += el("path", d="M170,620 l110,42 v80 q-10,100 -110,150 q-100,-50 -110,-150 v-80Z", fill="#2f7d32", stroke="#fff", stroke_width=10)
        s += el("path", d="M120,755 l36,36 l70,-75", stroke="#fff", stroke_width=20, fill="none", stroke_linecap="round")
    elif name == "diary":
        book = el("rect", x=-7, y=-132, width=44, height=34, rx=3, fill="#fff") + el("path", d="M0,-122h28M0,-112h28", stroke="#999", stroke_width=3)
        s = landscape(r, "#f2b880", "#fcebc8", 560, (1100, 360)) + rows(560, r, ("#57862c", "#80603a"), vx=1000) + farmer(300, 950, 2.0, book)
    else:  # plant
        s = sky("#1f5130", "#7fae5a", (1300, 120))
        for _ in range(130):
            x, y = r.choice([r.randint(-100, 450), r.randint(1150, 1700), r.randint(-100, 1700)]), r.randint(250, 1100)
            s += leaf(x, y, r.randint(120, 330), r.randint(-170, -10), r.choice(["#2f6f2a", "#418a31", "#5ca23a", "#77b848"]))
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMid slice">{s}</svg>'


OUT.mkdir(parents=True, exist_ok=True)
for n in ("chat", "knowledge", "memory", "scheduler", "compare", "growth", "safety", "diary", "plant"):
    (OUT / f"{n}.svg").write_text(scene(n))
