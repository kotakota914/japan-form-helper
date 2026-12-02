"""アイコン(PNG)を作り直すスクリプト。

絵柄は、幅の広い「Ａ」と幅の狭い「A」。同じ文字の全角と半角を並べて、
文字の幅を変換する拡張であることを表している。

使い方:  python3 tools/make_icons.py
外部ライブラリは使わず、Python に最初から入っている機能だけで PNG を書き出す。
"""
import math
import struct
import zlib
from pathlib import Path

BACKGROUND = (200, 55, 45)  # 朱色
FOREGROUND = (255, 255, 255)  # 白
SUPERSAMPLE = 4  # 1ピクセルを 4x4 に分けて計算し、ふちをなめらかにする

# (画像の一辺, 周囲の透明な余白)。
# Chrome ウェブストアの規定で、128px のアイコンは絵の部分を 96px にして
# 周囲に 16px ずつ透明な余白を取る。小さいサイズは余白なしで全面に描く。
SIZES = [(16, 0), (48, 0), (128, 16)]


def in_rounded_rect(x, y, left, top, right, bottom, radius):
    """点 (x, y) が、角を丸めた四角形の中にあるかどうか。"""
    if not (left <= x <= right and top <= y <= bottom):
        return False
    # 角の丸みの中心にいちばん近い点を求め、そこからの距離が半径以内なら内側。
    cx = min(max(x, left + radius), right - radius)
    cy = min(max(y, top + radius), bottom - radius)
    return math.hypot(x - cx, y - cy) <= radius


def distance_to_segment(px, py, ax, ay, bx, by):
    """点 (px, py) から線分 (ax, ay)-(bx, by) までの距離。文字の線を描くのに使う。"""
    dx, dy = bx - ax, by - ay
    t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
    return math.hypot(px - (ax + t * dx), py - (ay + t * dy))


def in_letter_a(x, y, left, right, thickness):
    """left から right までの幅で描いた「A」の線の上にあるかどうか。"""
    top, bottom = 0.27, 0.73
    center = (left + right) / 2
    bar_y = top + (bottom - top) * 0.66  # 横棒の高さ
    # 横棒の両端は、左右の斜めの線の上にある点。
    bar_left = center + (left - center) * 0.66
    bar_right = center + (right - center) * 0.66
    strokes = [
        (center, top, left, bottom),  # 左の斜めの線
        (center, top, right, bottom),  # 右の斜めの線
        (bar_left, bar_y, bar_right, bar_y),  # 横棒
    ]
    return any(distance_to_segment(x, y, *stroke) <= thickness / 2 for stroke in strokes)


def color_at(x, y):
    """絵の中の位置 (x, y)(どちらも 0〜1)の色を (赤, 緑, 青, 不透明度) で返す。"""
    if not in_rounded_rect(x, y, 0, 0, 1, 1, 0.22):
        return (0, 0, 0, 0)  # 角の外側は透明
    full_width = in_letter_a(x, y, 0.13, 0.55, 0.09)  # 全角の「Ａ」
    half_width = in_letter_a(x, y, 0.66, 0.87, 0.09)  # 半角の「A」
    return (*FOREGROUND, 255) if (full_width or half_width) else (*BACKGROUND, 255)


def render(size, padding=0):
    """size x size ピクセル分の色データを作る。"""
    art = size - 2 * padding  # 絵の部分の一辺
    rows = []
    for py in range(size):
        row = bytearray([0])  # PNG では各行の先頭に「フィルタ種別」を置く(0 = なし)
        for px in range(size):
            total = [0, 0, 0, 0]
            for sy in range(SUPERSAMPLE):
                for sx in range(SUPERSAMPLE):
                    x = (px + (sx + 0.5) / SUPERSAMPLE - padding) / art
                    y = (py + (sy + 0.5) / SUPERSAMPLE - padding) / art
                    r, g, b, a = color_at(x, y)
                    total[0] += r * a
                    total[1] += g * a
                    total[2] += b * a
                    total[3] += a
            alpha = total[3] // (SUPERSAMPLE * SUPERSAMPLE)
            rgb = [total[i] // total[3] if total[3] else 0 for i in range(3)]
            row += bytes([*rgb, alpha])
        rows.append(bytes(row))
    return b"".join(rows)


def chunk(kind, data):
    """PNG ファイルを構成する1区画(長さ + 種類 + 中身 + 検査用の値)。"""
    body = kind + data
    return struct.pack(">I", len(data)) + body + struct.pack(">I", zlib.crc32(body))


def write_png(path, size, padding=0):
    png = b"\x89PNG\r\n\x1a\n"
    png += chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0))
    png += chunk(b"IDAT", zlib.compress(render(size, padding), 9))
    png += chunk(b"IEND", b"")
    Path(path).write_bytes(png)


if __name__ == "__main__":
    icons = Path(__file__).resolve().parent.parent / "icons"
    for size, padding in SIZES:
        write_png(icons / f"icon{size}.png", size, padding)
        print(f"icons/icon{size}.png を書き出しました")
