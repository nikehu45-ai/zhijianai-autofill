"""生成职简插件图标:橙色渐变圆形 + 白色闪电(纯 zlib 手写 PNG,无第三方依赖)。"""
import struct, zlib, os

OUT = os.path.join(os.path.dirname(__file__), "icons")
C1 = (255, 154, 77)   # #ff9a4d
C2 = (242, 98, 42)    # #f2622a
WHITE = (255, 255, 255, 255)
TRANSPARENT = (0, 0, 0, 0)

# 闪电多边形(归一化坐标)
BOLT = [
    (0.55, 0.104), (0.233, 0.55), (0.417, 0.55),
    (0.367, 0.896), (0.683, 0.45), (0.50, 0.45),
]


def in_circle(x, y, size):
    cx = cy = size / 2
    r = size / 2
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r


def in_poly(px, py, poly):
    inside = False
    n = len(poly)
    j = n - 1
    for i in range(n):
        xi, yi = poly[i]
        xj, yj = poly[j]
        if (yi > py) != (yj > py):
            xint = (xj - xi) * (py - yi) / (yj - yi) + xi
            if px < xint:
                inside = not inside
        j = i
    return inside


def on_bolt(x, y, size):
    return in_poly(x / size, y / size, BOLT)


def gradient(x, y, size):
    t = max(0.0, min(1.0, (x + y) / (2 * size)))  # 135deg 对角渐变
    return tuple(int(C1[k] + (C2[k] - C1[k]) * t) for k in range(3)) + (255,)


def make_png(size):
    rows = []
    for y in range(size):
        row = bytearray([0])
        for x in range(size):
            px, py = x + 0.5, y + 0.5
            if in_circle(px, py, size):
                row += bytes(WHITE if on_bolt(px, py, size) else gradient(px, py, size))
            else:
                row += bytes(TRANSPARENT)
        rows.append(bytes(row))
    raw = b"".join(rows)

    def chunk(tag, data):
        return (struct.pack(">I", len(data)) + tag + data
                + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF))

    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr)
            + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b""))


os.makedirs(OUT, exist_ok=True)
for s in (16, 48, 128):
    with open(os.path.join(OUT, f"icon{s}.png"), "wb") as f:
        f.write(make_png(s))
print("icons written:", os.listdir(OUT))
