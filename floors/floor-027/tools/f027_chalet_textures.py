"""Seamless procedural PBR texture generator for Floor 27 Alpine chalets.

Outputs 512x512 (or specified size) PNG sets into <outdir>:
  chalet_stone_{base,normal,orm}.png     dressed Nordic blue-grey ashlar stone
  chalet_plaster_{base,normal,orm}.png   warm snow-ivory troweled lime stucco
  chalet_timber_{base,normal,orm}.png    dark aged alpine cedar planks / beams
  chalet_slate_{base,normal,orm}.png     overlapping dark slate roof shingles
  chalet_snow_{base,normal,orm}.png      soft wind-rippled snow with cool troughs
  chalet_window_{base,normal,orm,emi}.png glowing deep hearth-amber mullion glass

Usage:
  python floors/floor-027/tools/f027_chalet_textures.py <outdir> [size]
"""
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw


def _tile_noise(n, freq, seed):
    rng = np.random.default_rng(seed)
    g = rng.random((freq, freq)).astype(np.float32)
    yy = np.linspace(0, freq, n, endpoint=False)
    xx = np.linspace(0, freq, n, endpoint=False)
    xi = np.floor(xx).astype(np.int32)
    yi = np.floor(yy).astype(np.int32)
    xf = xx - xi
    yf = yy - yi
    u = xf * xf * (3 - 2 * xf)
    v = yf * yf * (3 - 2 * yf)
    x0 = xi % freq
    x1 = (xi + 1) % freq
    y0 = yi % freq
    y1 = (yi + 1) % freq
    a = g[y0[:, None], x0[None, :]]
    b = g[y0[:, None], x1[None, :]]
    c = g[y1[:, None], x0[None, :]]
    d = g[y1[:, None], x1[None, :]]
    return (a * (1 - u[None, :]) + b * u[None, :]) * (1 - v[:, None]) + (c * (1 - u[None, :]) + d * u[None, :]) * v[:, None]


def fbm(n, freqs, weights, seed):
    out = np.zeros((n, n), dtype=np.float32)
    wsum = sum(weights)
    for i, (f, w) in enumerate(zip(freqs, weights)):
        out += _tile_noise(n, f, seed + i * 17) * (w / wsum)
    return out


def normal_from_height(h, strength=2.6):
    dx = (np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)) * strength
    dy = (np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)) * strength
    nz = np.ones_like(h)
    ln = np.sqrt(dx * dx + dy * dy + nz * nz)
    n = np.stack([-dx / ln, dy / ln, nz / ln], axis=-1)
    return np.clip((n * 0.5 + 0.5) * 255.0, 0, 255).astype(np.uint8)


def save_pbr(outdir, name, rgb, height, rough, ao=None, metal=None, nstrength=2.6, emi=None):
    os.makedirs(outdir, exist_ok=True)
    n = height.shape[0]
    if ao is None:
        ao = np.ones((n, n), dtype=np.float32)
    if metal is None:
        metal = np.zeros((n, n), dtype=np.float32)
    Image.fromarray(np.clip(rgb * 255.0, 0, 255).astype(np.uint8), "RGB").save(os.path.join(outdir, f"{name}_base.png"))
    Image.fromarray(normal_from_height(height, nstrength), "RGB").save(os.path.join(outdir, f"{name}_normal.png"))
    orm = np.stack([ao, rough, metal], axis=-1)
    Image.fromarray(np.clip(orm * 255.0, 0, 255).astype(np.uint8), "RGB").save(os.path.join(outdir, f"{name}_orm.png"))
    if emi is not None:
        Image.fromarray(np.clip(emi * 255.0, 0, 255).astype(np.uint8), "RGB").save(os.path.join(outdir, f"{name}_emi.png"))


def make_stone(outdir, n):
    rows, cols = 6, 4
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32) / n
    ry = yy * rows
    row = np.floor(ry).astype(np.int32)
    fy = ry - row
    rx = xx * cols + (row % 2) * 0.5
    col = np.floor(rx).astype(np.int32)
    fx = rx - col
    rng = np.random.default_rng(101)
    tone = rng.random((rows, cols)).astype(np.float32)[row % rows, col % cols]
    jitter = fbm(n, [8, 16, 32], [0.5, 0.3, 0.2], 21)
    mortar_y = np.minimum(fy, 1.0 - fy)
    mortar_x = np.minimum(fx, 1.0 - fx)
    edge = np.minimum(mortar_y * 1.1, mortar_x * 1.35) + (jitter - 0.5) * 0.045
    brick = np.clip((edge - 0.04) / 0.055, 0, 1)
    grain = fbm(n, [12, 24, 48], [0.4, 0.35, 0.25], 37)
    h = np.clip(0.15 + brick * (0.68 + 0.14 * grain) + (tone - 0.5) * 0.12 * brick, 0, 1)
    c0 = np.array([0.23, 0.28, 0.34], dtype=np.float32)
    c1 = np.array([0.39, 0.45, 0.52], dtype=np.float32)
    mortar_c = np.array([0.14, 0.18, 0.22], dtype=np.float32)
    mix = np.clip(tone * 0.65 + grain * 0.35, 0, 1)[..., None]
    stone_rgb = c0 * (1 - mix) + c1 * mix
    # slight frost dust near top edges
    frost = np.clip((0.18 - fy) / 0.18, 0, 1) * np.clip(jitter - 0.35, 0, 1) * brick * 0.55
    stone_rgb = stone_rgb * (1 - frost[..., None]) + np.array([0.76, 0.84, 0.92]) * frost[..., None]
    rgb = mortar_c * (1 - brick[..., None]) + stone_rgb * brick[..., None]
    rough = np.clip(0.88 - 0.18 * brick + (grain - 0.5) * 0.12, 0.58, 0.96)
    ao = np.clip(0.55 + 0.45 * brick, 0.45, 1.0)
    save_pbr(outdir, "chalet_stone", rgb, h, rough, ao=ao, nstrength=3.6)


def make_plaster(outdir, n):
    broad = fbm(n, [4, 8, 16], [0.5, 0.3, 0.2], 51)
    fine = fbm(n, [24, 48], [0.55, 0.45], 63)
    yy = np.linspace(0, 1, n, dtype=np.float32)[:, None]
    damp = np.clip((yy - 0.65) / 0.35, 0, 1) * 0.18
    c0 = np.array([0.66, 0.69, 0.72], dtype=np.float32)
    c1 = np.array([0.82, 0.83, 0.81], dtype=np.float32)
    t = np.clip(broad * 0.7 + fine * 0.3, 0, 1)[..., None]
    rgb = (c0 * (1 - t) + c1 * t) * (1 - damp[..., None])
    h = np.clip(0.45 + (broad - 0.5) * 0.32 + (fine - 0.5) * 0.18, 0, 1)
    rough = np.clip(0.84 + (fine - 0.5) * 0.12, 0.72, 0.95)
    ao = np.clip(0.88 + 0.12 * broad - damp * 0.35, 0.65, 1.0)
    save_pbr(outdir, "chalet_plaster", rgb, h, rough, ao=ao, nstrength=1.5)


def make_timber(outdir, n):
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32) / n
    planks = 6
    py = yy * planks
    row = np.floor(py).astype(np.int32)
    fy = py - row
    seam = np.clip(np.minimum(fy, 1.0 - fy) / 0.055, 0, 1)
    rng = np.random.default_rng(77)
    ptone = rng.random(planks).astype(np.float32)[row % planks]
    # stretched horizontal wood grain
    warp = _tile_noise(n, 6, 81) * 0.08
    grain_x = np.sin((yy * 56.0 + warp * 18.0 + ptone * 6.0) * math.pi) * 0.5 + 0.5
    fine = fbm(n, [16, 32], [0.5, 0.5], 91)
    g = np.clip(grain_x * 0.55 + fine * 0.45, 0, 1)
    c0 = np.array([0.16, 0.10, 0.06], dtype=np.float32)
    c1 = np.array([0.33, 0.21, 0.12], dtype=np.float32)
    t = np.clip(g * 0.6 + ptone * 0.4, 0, 1)[..., None]
    rgb = (c0 * (1 - t) + c1 * t) * (0.48 + 0.52 * seam[..., None])
    h = np.clip((0.35 + g * 0.45) * (0.25 + 0.75 * seam), 0, 1)
    rough = np.clip(0.76 + (1 - g) * 0.14 - seam * 0.04, 0.62, 0.94)
    ao = np.clip(0.45 + 0.55 * seam, 0.4, 1.0)
    save_pbr(outdir, "chalet_timber", rgb, h, rough, ao=ao, nstrength=2.8)


def make_slate(outdir, n):
    rows, cols = 8, 6
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32) / n
    ry = yy * rows
    row = np.floor(ry).astype(np.int32)
    fy = ry - row
    rx = xx * cols + (row % 2) * 0.5
    col = np.floor(rx).astype(np.int32)
    fx = rx - col
    rng = np.random.default_rng(131)
    tone = rng.random((rows, cols)).astype(np.float32)[row % rows, col % cols]
    gap_x = np.clip(np.minimum(fx, 1.0 - fx) / 0.05, 0, 1)
    lip = np.clip(fy / 0.12, 0, 1)
    grain = fbm(n, [12, 24, 48], [0.45, 0.35, 0.2], 141)
    h = np.clip((0.28 + 0.55 * (1.0 - fy * 0.72) + grain * 0.14) * (0.35 + 0.65 * gap_x) * (0.4 + 0.6 * lip), 0, 1)
    c0 = np.array([0.14, 0.20, 0.27], dtype=np.float32)
    c1 = np.array([0.26, 0.34, 0.43], dtype=np.float32)
    t = np.clip(tone * 0.65 + grain * 0.35, 0, 1)[..., None]
    rgb = (c0 * (1 - t) + c1 * t) * (0.55 + 0.45 * lip[..., None]) * (0.65 + 0.35 * gap_x[..., None])
    rough = np.clip(0.58 + (grain - 0.5) * 0.18 + (1 - gap_x) * 0.18, 0.42, 0.88)
    ao = np.clip(0.5 + 0.5 * lip * gap_x, 0.45, 1.0)
    save_pbr(outdir, "chalet_slate", rgb, h, rough, ao=ao, nstrength=3.4)


def make_snow(outdir, n):
    broad = fbm(n, [3, 6, 12], [0.5, 0.3, 0.2], 211)
    fine = fbm(n, [24, 48], [0.55, 0.45], 223)
    c0 = np.array([0.74, 0.82, 0.91], dtype=np.float32)
    c1 = np.array([0.94, 0.96, 0.99], dtype=np.float32)
    t = np.clip(broad * 0.72 + fine * 0.28, 0, 1)[..., None]
    rgb = c0 * (1 - t) + c1 * t
    h = np.clip(0.35 + broad * 0.48 + fine * 0.17, 0, 1)
    rough = np.clip(0.84 + (fine - 0.5) * 0.1, 0.76, 0.95)
    save_pbr(outdir, "chalet_snow", rgb, h, rough, nstrength=1.4)


def make_window(outdir, n):
    img = Image.new("RGB", (n, n), (32, 20, 12))
    draw = ImageDraw.Draw(img)
    pad = int(n * 0.08)
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32) / n
    dx = (xx - 0.5) * 1.6
    dy = (yy - 0.58) * 1.5
    rad = np.clip(1.0 - np.sqrt(dx * dx + dy * dy), 0, 1)
    inner = np.zeros((n, n, 3), dtype=np.float32)
    inner[..., 0] = 0.78 + 0.22 * rad
    inner[..., 1] = 0.30 + 0.48 * (rad ** 1.2)
    inner[..., 2] = 0.06 + 0.20 * (rad ** 1.5)
    # faint warm curtain gradient at upper sides
    curt = np.clip((0.36 - np.abs(xx - 0.5)) / -0.18, 0, 1) * np.clip(1.0 - yy * 0.65, 0, 1) * 0.35
    inner *= (1.0 - curt[..., None])
    glass = Image.fromarray(np.clip(inner * 255, 0, 255).astype(np.uint8), "RGB")
    img.paste(glass.crop((pad, pad, n - pad, n - pad)), (pad, pad))
    # dark cedar frame + cross mullions
    bar = max(4, int(n * 0.055))
    draw.rectangle([0, 0, n - 1, n - 1], outline=(34, 21, 13), width=pad)
    draw.rectangle([n // 2 - bar // 2, pad, n // 2 + bar // 2, n - pad], fill=(34, 21, 13))
    draw.rectangle([pad, n // 2 - bar // 2, n - pad, n // 2 + bar // 2], fill=(34, 21, 13))
    rgb = np.asarray(img, dtype=np.float32) / 255.0
    emi_mask = ((xx > pad / n) & (xx < 1 - pad / n) & (yy > pad / n) & (yy < 1 - pad / n) &
                (np.abs(xx - 0.5) > (bar / 2) / n) & (np.abs(yy - 0.5) > (bar / 2) / n)).astype(np.float32)
    emi = rgb * emi_mask[..., None] * 1.15
    h = 0.65 - emi_mask * 0.35
    rough = 0.26 * emi_mask + 0.78 * (1 - emi_mask)
    save_pbr(outdir, "chalet_window", rgb, h, rough, nstrength=2.2, emi=emi)


def main():
    outdir = sys.argv[1] if len(sys.argv) > 1 else "tmp_chalet_tex"
    size = int(sys.argv[2]) if len(sys.argv) > 2 else 512
    make_stone(outdir, size)
    make_plaster(outdir, size)
    make_timber(outdir, size)
    make_slate(outdir, size)
    make_snow(outdir, size)
    make_window(outdir, size)
    print(f"Generated chalet PBR textures ({size}x{size}) in {outdir}")


if __name__ == "__main__":
    main()
