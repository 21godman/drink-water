#!/usr/bin/env python3
"""
零第三方相依的精準邊界 Flood-Fill 透明去背工具（專為純白底手繪插畫設計）。
- 只從外圍邊界連通去除純白／近白背景，完整保留插畫輪廓內的白色肚皮與高光。
- 針對邊界抗鋸齒像素進行柔和 Alpha 混合與去白邊（de-fringe）。
- 自動裁切多餘透明邊界並等比置中輸出至正方形 RGBA PNG。

用法:
  python3 scripts/remove-bg.py <input.jpg_or_png> <output.png> [size=640]

需要 macOS 內建的 sips 轉檔。App 使用 WebP，去背後再轉一次：
  cwebp -q 82 <output.png> -o <output.webp>
"""

import collections
import os
import shutil
import struct
import subprocess
import sys
import tempfile
import zlib


def read_png_rgba(path: str):
    with open(path, "rb") as f:
        sig = f.read(8)
        if sig != b"\x89PNG\r\n\x1a\n":
            raise ValueError("Not a PNG file")

        width = height = bit_depth = color_type = None
        idat = bytearray()
        while True:
            hdr = f.read(8)
            if len(hdr) < 8:
                break
            length, ctype = struct.unpack(">I4s", hdr)
            data = f.read(length)
            f.read(4)  # CRC
            if ctype == b"IHDR":
                width, height, bit_depth, color_type, _, _, _ = struct.unpack(">IIBBBBB", data)
            elif ctype == b"IDAT":
                idat.extend(data)
            elif ctype == b"IEND":
                break

    if bit_depth != 8 or color_type not in (2, 6):
        raise ValueError(f"Unsupported PNG format: bit_depth={bit_depth}, color_type={color_type}")

    bpp = 3 if color_type == 2 else 4
    raw = zlib.decompress(bytes(idat))
    stride = width * bpp
    recon = bytearray(height * stride)

    pos = 0
    for y in range(height):
        flt = raw[pos]
        pos += 1
        row_start = y * stride
        prev_start = (y - 1) * stride
        for x in range(stride):
            v = raw[pos]
            pos += 1
            a = recon[row_start + x - bpp] if x >= bpp else 0
            b = recon[prev_start + x] if y > 0 else 0
            c = recon[prev_start + x - bpp] if (y > 0 and x >= bpp) else 0
            if flt == 0:
                recon[row_start + x] = v
            elif flt == 1:
                recon[row_start + x] = (v + a) & 0xFF
            elif flt == 2:
                recon[row_start + x] = (v + b) & 0xFF
            elif flt == 3:
                recon[row_start + x] = (v + ((a + b) >> 1)) & 0xFF
            elif flt == 4:
                p = a + b - c
                pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
                pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                recon[row_start + x] = (v + pr) & 0xFF
            else:
                raise ValueError(f"Unknown PNG filter {flt}")

    rgba = bytearray(width * height * 4)
    if bpp == 4:
        rgba[:] = recon
    else:
        for i in range(width * height):
            rgba[i * 4] = recon[i * 3]
            rgba[i * 4 + 1] = recon[i * 3 + 1]
            rgba[i * 4 + 2] = recon[i * 3 + 2]
            rgba[i * 4 + 3] = 255
    return width, height, rgba


def write_png_rgba(path: str, width: int, height: int, rgba: bytes):
    raw = bytearray()
    stride = width * 4
    for y in range(height):
        raw.append(0)  # filter type None
        raw.extend(rgba[y * stride : (y + 1) * stride])

    def chunk(ctype: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(ctype + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + ctype + data + struct.pack(">I", crc)

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    idat = zlib.compress(bytes(raw), level=6)
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    with open(path, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n")
        f.write(chunk(b"IHDR", ihdr))
        f.write(chunk(b"IDAT", idat))
        f.write(chunk(b"IEND", b""))


def is_bg_pixel(r: int, g: int, b: int) -> bool:
    # 嚴格純白／近純白背景（高亮度＋極低彩度），避免滲入奶油白貓毛與淺色輪廓內
    mx = max(r, g, b)
    mn = min(r, g, b)
    sat = mx - mn
    lum = (r * 299 + g * 587 + b * 114) // 1000
    return lum >= 247 and sat <= 10


def remove_background_flood_fill(width: int, height: int, rgba: bytearray):
    total = width * height
    visited = bytearray(total)
    q = collections.deque()

    def try_push(x: int, y: int):
        idx = y * width + x
        if visited[idx]:
            return
        r = rgba[idx * 4]
        g = rgba[idx * 4 + 1]
        b = rgba[idx * 4 + 2]
        if is_bg_pixel(r, g, b):
            visited[idx] = 1
            q.append((x, y))

    # 從四周邊界播種
    for x in range(width):
        try_push(x, 0)
        try_push(x, height - 1)
    for y in range(height):
        try_push(0, y)
        try_push(width - 1, y)

    while q:
        x, y = q.popleft()
        idx = y * width + x
        rgba[idx * 4 + 3] = 0
        if x > 0:
            try_push(x - 1, y)
        if x + 1 < width:
            try_push(x + 1, y)
        if y > 0:
            try_push(x, y - 1)
        if y + 1 < height:
            try_push(x, y + 1)

    # 柔和抗鋸齒邊界羽化＋去除殘留白邊光暈（2 pass 僅針對鄰接透明區的淺色像素）
    for _ in range(2):
        updates = []
        for y in range(1, height - 1):
            for x in range(1, width - 1):
                idx = y * width + x
                if rgba[idx * 4 + 3] == 0:
                    continue
                n_trans = 0
                for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                    if rgba[(ny * width + nx) * 4 + 3] < 32:
                        n_trans += 1
                if n_trans == 0:
                    continue
                r = rgba[idx * 4]
                g = rgba[idx * 4 + 1]
                b = rgba[idx * 4 + 2]
                mx = max(r, g, b)
                mn = min(r, g, b)
                lum = (r * 299 + g * 587 + b * 114) // 1000
                sat = mx - mn
                if lum >= 232 and sat <= 18:
                    # 幾乎是白邊雜訊
                    new_a = max(0, int((248 - lum) / 16 * 140))
                    updates.append((idx, r, g, b, min(rgba[idx * 4 + 3], new_a)))
                elif lum >= 190 and sat <= 36:
                    # 半透明抗鋸齒邊緣：微微壓低白底影響
                    alpha_f = max(0.35, min(1.0, (245 - lum) / 60))
                    new_r = max(0, min(255, int((r - 255 * (1 - alpha_f)) / alpha_f)))
                    new_g = max(0, min(255, int((g - 255 * (1 - alpha_f)) / alpha_f)))
                    new_b = max(0, min(255, int((b - 255 * (1 - alpha_f)) / alpha_f)))
                    updates.append((idx, new_r, new_g, new_b, int(rgba[idx * 4 + 3] * alpha_f)))
        for idx, nr, ng, nb, na in updates:
            rgba[idx * 4] = nr
            rgba[idx * 4 + 1] = ng
            rgba[idx * 4 + 2] = nb
            rgba[idx * 4 + 3] = na


def crop_and_fit(width: int, height: int, rgba: bytearray, target: int) -> bytearray:
    min_x, max_x = width, -1
    min_y, max_y = height, -1
    for y in range(height):
        row = y * width * 4
        for x in range(width):
            if rgba[row + x * 4 + 3] > 20:
                if x < min_x:
                    min_x = x
                if x > max_x:
                    max_x = x
                if y < min_y:
                    min_y = y
                if y > max_y:
                    max_y = y

    if max_x < min_x or max_y < min_y:
        raise ValueError("Image became completely transparent!")

    cw = max_x - min_x + 1
    ch = max_y - min_y + 1
    pad = int(target * 0.06)
    avail = target - pad * 2
    scale = min(avail / cw, avail / ch)
    dw = max(1, int(round(cw * scale)))
    dh = max(1, int(round(ch * scale)))
    ox = (target - dw) // 2
    oy = (target - dh) // 2

    out = bytearray(target * target * 4)
    # 雙線性縮放（premultiplied alpha 避免縮放時產生黑邊/白邊）
    for dy in range(dh):
        sy = min_y + (dy + 0.5) / scale - 0.5
        y0 = max(0, min(height - 1, int(sy)))
        y1 = max(0, min(height - 1, y0 + 1))
        wy = max(0.0, min(1.0, sy - y0))
        for dx in range(dw):
            sx = min_x + (dx + 0.5) / scale - 0.5
            x0 = max(0, min(width - 1, int(sx)))
            x1 = max(0, min(width - 1, x0 + 1))
            wx = max(0.0, min(1.0, sx - x0))

            pr = pg = pb = pa = 0.0
            for (px, py, w) in (
                (x0, y0, (1 - wx) * (1 - wy)),
                (x1, y0, wx * (1 - wy)),
                (x0, y1, (1 - wx) * wy),
                (x1, y1, wx * wy),
            ):
                si = (py * width + px) * 4
                a = rgba[si + 3] / 255.0
                pr += rgba[si] * a * w
                pg += rgba[si + 1] * a * w
                pb += rgba[si + 2] * a * w
                pa += a * w

            di = ((oy + dy) * target + (ox + dx)) * 4
            if pa > 1e-4:
                out[di] = max(0, min(255, int(round(pr / pa))))
                out[di + 1] = max(0, min(255, int(round(pg / pa))))
                out[di + 2] = max(0, min(255, int(round(pb / pa))))
                out[di + 3] = max(0, min(255, int(round(pa * 255))))
    return out


def main():
    if len(sys.argv) < 3:
        print("Usage: python3 scripts/remove-bg.py <input> <output.png> [size=640]", file=sys.stderr)
        sys.exit(1)

    in_path = sys.argv[1]
    out_path = sys.argv[2]
    size = int(sys.argv[3]) if len(sys.argv) >= 4 else 640
    if size < 1:
        print("size must be at least 1", file=sys.stderr)
        sys.exit(1)
    if shutil.which("sips") is None:
        print("This script needs the macOS 'sips' tool", file=sys.stderr)
        sys.exit(1)

    with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as tmp:
        tmp_png = tmp.name

    try:
        subprocess.run(
            ["sips", "-s", "format", "png", in_path, "--out", tmp_png],
            check=True,
            stdout=subprocess.DEVNULL,
        )
        w, h, rgba = read_png_rgba(tmp_png)
        remove_background_flood_fill(w, h, rgba)
        out_rgba = crop_and_fit(w, h, rgba, size)
        write_png_rgba(out_path, size, size, out_rgba)
        print(f"OK {out_path} ({size}x{size}, source {w}x{h})")
    finally:
        if os.path.exists(tmp_png):
            os.remove(tmp_png)


if __name__ == "__main__":
    main()
