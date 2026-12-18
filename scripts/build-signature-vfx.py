#!/usr/bin/env python3
"""
레전더리 고유 연출용 이펙트 그림 만들기 (2026-12-19).

오픈소스(전부 CC0) 이펙트 원본을 우리 게임 색(검정·숯 바탕 + 금 강조 + 카드별 포인트 색 하나)으로
다시 칠해서 public/vendor/vfx/ 에 WebP로 저장한다. 원본 파일은 저장소에 넣지 않는다(용량·재배포 정리).

원본 받는 곳 (모두 CC0):
  - Unity Labs Paris 연기·폭발 플립북  https://unity.com/blog/engine-platform/free-vfx-image-sequences-flipbooks
  - Effekseer 공식 샘플 그림            https://github.com/effekseer/Effekseer (Release/Sample/*/Texture, 데이터는 CC0)
  - Effekseer ResourceData 샘플 그림     https://github.com/effekseer/ResourceData
  - OpenGameArt 'RPG VFX pack' (System G6) https://opengameart.org/content/rpg-vfx-pack

사용법:  python3 scripts/build-signature-vfx.py <원본 폴더> <출력 폴더>
원본 폴더 구조: unitylabs/x/<이름>/<이름>_CxR.tga, effekseer-sample-tex/<세트>/Texture/*.png,
               resdata/<세트>/Texture/*.png, oga/x/rpg_vfx_pack/<n>_frames/*.png
"""
import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

SRC = Path(sys.argv[1])
OUT = Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)
manifest: dict[str, dict] = {}


def load(path: str) -> Image.Image:
    return Image.open(SRC / path).convert('RGBA')


def ramp(stops):
    """[(0~1, (r,g,b)), ...] → 256단계 색표"""
    xs = np.array([s[0] for s in stops], dtype=np.float32)
    lut = np.zeros((256, 3), dtype=np.float32)
    t = np.linspace(0, 1, 256)
    for ch in range(3):
        lut[:, ch] = np.interp(t, xs, [s[1][ch] for s in stops])
    return lut.astype(np.uint8)


def grade(im: Image.Image, stops, gamma=1.0, use_alpha_as_lum=False) -> Image.Image:
    """밝기(또는 알파)를 기준으로 우리 색표로 다시 칠한다(그라데이션 맵). 알파는 그대로."""
    a = np.asarray(im).astype(np.float32)
    if use_alpha_as_lum:
        lum = a[..., 3] / 255
    else:
        lum = (0.2126 * a[..., 0] + 0.7152 * a[..., 1] + 0.0722 * a[..., 2]) / 255
    lum = np.clip(lum, 0, 1) ** gamma
    lut = ramp(stops)
    rgb = lut[(lum * 255).astype(np.uint8)]
    out = np.dstack([rgb, a[..., 3].astype(np.uint8)])
    return Image.fromarray(out, 'RGBA')


def additive_from_alpha(im: Image.Image, stops, gamma=1.0) -> Image.Image:
    """흰 알파 그림 → 검은 바탕 위 색 그림(더하기 합성용). 검정은 화면에 아무것도 더하지 않는다."""
    a = np.asarray(im).astype(np.float32)
    k = (a[..., 3] / 255) * ((0.2126 * a[..., 0] + 0.7152 * a[..., 1] + 0.0722 * a[..., 2]) / 255)
    k = np.clip(k, 0, 1) ** gamma
    lut = ramp(stops).astype(np.float32)
    rgb = lut[(k * 255).astype(np.uint8)] * k[..., None]
    return Image.fromarray(np.dstack([rgb, np.full(k.shape, 255, np.float32)]).astype(np.uint8), 'RGBA')


def save(key: str, im: Image.Image, cols=1, rows=1, frames=None, blend='normal', max_side=1024, quality=84):
    w, h = im.size
    s = min(1.0, max_side / max(w, h))
    if s < 1:
        im = im.resize((round(w * s), round(h * s)), Image.LANCZOS)
    name = f'{key}.webp'
    if blend == 'add':
        # 더하기 그림: 검은 바탕 그림을 '밝기 = 투명도'로 바꾼다(투명한 캔버스 위에서도 검은 네모가 안 생기게)
        arr = np.asarray(im.convert('RGBA')).astype(np.float32)
        rgb = arr[..., :3] * (arr[..., 3:4] / 255)
        alpha = rgb.max(axis=2)
        safe = np.maximum(alpha, 1)[..., None]
        out = np.dstack([np.clip(rgb * 255 / safe, 0, 255), alpha])
        im = Image.fromarray(out.astype(np.uint8), 'RGBA')
    im.save(OUT / name, 'WEBP', quality=quality, method=6)
    manifest[key] = {'file': name, 'cols': cols, 'rows': rows, 'frames': frames or cols * rows, 'blend': blend}
    print(f'{key:18s} {im.size} {cols}x{rows} {blend} {(OUT / name).stat().st_size // 1024}KB')


def crop_grid(im: Image.Image, cols: int, rows: int, frames: int, keep_cols: int):
    """칸이 너무 많은 플립북을 다시 묶는다(프레임 수 줄이기)."""
    w, h = im.size
    fw, fh = w // cols, h // rows
    step = max(1, frames // (keep_cols * math.ceil(frames / (keep_cols * keep_cols))))
    picks = list(range(0, frames, step))
    kc = keep_cols
    kr = math.ceil(len(picks) / kc)
    out = Image.new('RGBA', (fw * kc, fh * kr), (0, 0, 0, 0))
    for i, f in enumerate(picks):
        tile = im.crop(((f % cols) * fw, (f // cols) * fh, (f % cols + 1) * fw, (f // cols + 1) * fh))
        out.paste(tile, ((i % kc) * fw, (i // kc) * fh))
    return out, kc, kr, len(picks)


# ── 우리 색 ────────────────────────────────────────────────
BLACK = (6, 4, 6)
GOLD = (201, 162, 74)
GOLD_HI = (240, 214, 150)
WARM_WHITE = (255, 244, 222)
VIOLET_DEEP = (34, 12, 46)
VIOLET = (110, 52, 160)
VIOLET_HI = (206, 160, 240)
EMBER = (232, 120, 44)
BLOOD_DEEP = (22, 3, 6)
BLOOD = (92, 8, 14)
BLOOD_MID = (150, 20, 24)
BLOOD_HI = (214, 74, 58)
EMBER_HI = (255, 196, 120)

# ── 연기·폭발 (Unity Labs) ─────────────────────────────────
smoke = load('unitylabs/x/WispySmoke01/WispySmoke01_8x8.tga')
save('smoke-violet', grade(smoke, [(0, BLACK), (0.45, VIOLET_DEEP), (0.8, (70, 34, 92)), (1, (120, 86, 150))]), 8, 8, blend='normal')
save('smoke-blood', grade(smoke, [(0, BLACK), (0.45, BLOOD_DEEP), (0.8, (64, 10, 14)), (1, (120, 40, 36))]), 8, 8, blend='normal')
save('smoke-char', grade(smoke, [(0, (40, 34, 30)), (0.5, (92, 82, 72)), (1, (170, 158, 142))]), 8, 8, blend='normal')

blast = load('unitylabs/x/Explosion02HD/Explosion02HD_5x5.tga')
save('blast-blood', grade(load('unitylabs/x/Explosion01-nofire/Explosion01-nofire_5x5.tga'), [(0, BLACK), (0.35, BLOOD_DEEP), (0.45, (58, 5, 10)), (0.8, (112, 12, 18)), (1, (168, 34, 30))], gamma=0.85), 5, 5, blend='normal')
save('blast-ember', grade(blast, [(0, BLACK), (0.3, (40, 18, 10)), (0.6, EMBER), (0.85, EMBER_HI), (1, WARM_WHITE)], gamma=0.9), 5, 5, blend='normal')

dust = load('unitylabs/x/DiscSmoke01/DiscSmoke01_16x4.tga')
dust8, dc, dr, dn = crop_grid(dust, 16, 4, 64, 8)
save('dust-ring', grade(dust8, [(0, BLACK), (0.5, (52, 44, 38)), (1, (150, 136, 120))]), dc, dr, dn, blend='normal')

# ── Effekseer 그림 (모두 흰 알파 그림 → 우리 색으로) ─────────
E = 'effekseer-sample-tex'
save('shock-gold', additive_from_alpha(load(f'{E}/01_Pierre02/Texture/Shockwave.png'), [(0, (0, 0, 0)), (0.6, GOLD), (1, GOLD_HI)]), blend='add', max_side=256)
save('shock-blood', additive_from_alpha(load(f'{E}/01_Pierre02/Texture/Shockwave.png'), [(0, (0, 0, 0)), (0.6, BLOOD_MID), (1, BLOOD_HI)]), blend='add', max_side=256)
save('shock-violet', additive_from_alpha(load(f'{E}/01_Pierre02/Texture/Shockwave.png'), [(0, (0, 0, 0)), (0.6, VIOLET), (1, VIOLET_HI)]), blend='add', max_side=256)
save('speedlines', additive_from_alpha(load(f'{E}/01_Pierre02/Texture/IntensiveLine.png'), [(0, (0, 0, 0)), (0.7, (200, 190, 170)), (1, WARM_WHITE)]), blend='add', max_side=1024)
save('thunder-blood', additive_from_alpha(load(f'{E}/01_Pierre02/Texture/Thunder_Thin.png'), [(0, (0, 0, 0)), (0.4, BLOOD), (0.8, BLOOD_HI), (1, (255, 200, 170))]), blend='add', max_side=512)
save('star-gold', additive_from_alpha(load(f'{E}/01_Pierre02/Texture/Star.png'), [(0, (0, 0, 0)), (0.5, GOLD), (1, WARM_WHITE)]), blend='add', max_side=256)
save('spark-gold', additive_from_alpha(load(f'{E}/01_NextSoft01/Texture/Spark001.png'), [(0, (0, 0, 0)), (0.5, GOLD), (1, WARM_WHITE)]), blend='add', max_side=128)

# 깨진 파편: 흰 모양 → 흑요석(검보라) 면 + 금빛 테두리
glass = load(f'{E}/01_Pierre02/Texture/Glass.png')
ga = np.asarray(glass)[..., 3]
inner = np.asarray(Image.fromarray(ga).filter(ImageFilter.MinFilter(5)))
edge = np.clip(ga.astype(int) - inner.astype(int), 0, 255).astype(np.float32) / 255
face = np.zeros((*ga.shape, 4), np.float32)
face[..., 0:3] = np.array((22, 12, 28), np.float32)
face[..., 0:3] += edge[..., None] * (np.array(GOLD_HI, np.float32) - np.array((22, 12, 28), np.float32))
face[..., 3] = ga
save('shards-obsidian', Image.fromarray(face.astype(np.uint8), 'RGBA'), 2, 2, blend='normal', max_side=512)

feather = load(f'{E}/01_Pierre02/Texture/Feather.png')
save('feather-dark', grade(feather, [(0, (6, 3, 8)), (0.5, (26, 12, 34)), (0.85, (70, 40, 96)), (1, (190, 160, 220))], gamma=1.4), 2, 2, blend='normal', max_side=512)

R = 'resdata'
save('flash-white', additive_from_alpha(load(f'{R}/03_Hanmado01/Texture/ef_common_flashlight01_t.png'), [(0, (0, 0, 0)), (0.6, (220, 200, 170)), (1, WARM_WHITE)]), blend='add', max_side=256)

# ── OpenGameArt RPG VFX (System G6) ─────────────────────────
O = 'oga/x/rpg_vfx_pack'
chaos = load(f'{O}/16_frames/vfx_sequence_x16_chaos.png')  # 8x2
save('burst-violet', grade(chaos, [(0, (0, 0, 0)), (0.3, VIOLET_DEEP), (0.65, VIOLET), (1, WARM_WHITE)]), 8, 2, blend='add')
save('burst-blood', grade(chaos, [(0, (0, 0, 0)), (0.3, BLOOD_DEEP), (0.7, (110, 14, 18)), (1, (190, 70, 54))]), 8, 2, blend='add')

# ── 벨모르트 등장용(검붉은) ──
save('spike-blood', additive_from_alpha(load(f'{E}/01_Pierre02/Texture/Burst_1.png'), [(0, (0, 0, 0)), (0.5, BLOOD), (0.85, BLOOD_MID), (1, (226, 96, 72))]), blend='add', max_side=256)
air = load(f'{O}/16_frames/vfx_sequence_x16_impact_air_1.png')  # 8x2
save('airburst-blood', grade(air, [(0, (0, 0, 0)), (0.35, BLOOD_DEEP), (0.7, BLOOD_MID), (1, (240, 170, 140))]), 8, 2, blend='add')
aura = load(f'{O}/64_frames/vfx_sequence_x64_chaos.png')  # 8x8
save('aura-blood', grade(aura, [(0, (0, 0, 0)), (0.35, BLOOD_DEEP), (0.7, BLOOD), (1, BLOOD_HI)]), 8, 8, blend='add')
ring = load(f'{O}/32_frames/vfx_sequence_x32_chaos_2.png')  # 8x4
save('ring-blood', grade(ring, [(0, (0, 0, 0)), (0.35, BLOOD_DEEP), (0.7, BLOOD_MID), (1, (236, 120, 96))]), 8, 4, blend='add')
save('plume-blood', grade(dust8, [(0, BLACK), (0.45, BLOOD_DEEP), (0.8, (82, 12, 16)), (1, (150, 50, 44))]), dc, dr, dn, blend='normal')

# ── 레전더리 2~8번 등장용 (2026-12-19) ──
STEEL_DEEP = (8, 14, 18)
STEEL = (64, 104, 122)
STEEL_HI = (196, 228, 236)
PALE = (236, 232, 222)
tornado = load(f'{O}/64_frames/vfx_sequence_x64_tornado.png')  # 8x8
save('tornado-violet', grade(tornado, [(0, (0, 0, 0)), (0.3, VIOLET_DEEP), (0.7, VIOLET), (1, VIOLET_HI)]), 8, 8, blend='add')
save('aura-violet', grade(aura, [(0, (0, 0, 0)), (0.35, VIOLET_DEEP), (0.7, VIOLET), (1, VIOLET_HI)]), 8, 8, blend='add')
save('ring-violet', grade(ring, [(0, (0, 0, 0)), (0.35, VIOLET_DEEP), (0.7, VIOLET), (1, VIOLET_HI)]), 8, 4, blend='add')
save('plume-violet', grade(dust8, [(0, BLACK), (0.45, VIOLET_DEEP), (0.8, (58, 28, 80)), (1, (120, 86, 150))]), dc, dr, dn, blend='normal')
halo_ring = load(f'{O}/32_frames/vfx_sequence_x32_divine.png')  # 8x4
save('halo-ring-gold', grade(halo_ring, [(0, (0, 0, 0)), (0.35, (60, 30, 8)), (0.7, GOLD), (1, GOLD_HI)]), 8, 4, blend='add')
divine64 = load(f'{O}/64_frames/vfx_sequence_x64_divine.png')  # 8x8
save('aura-gold', grade(divine64, [(0, (0, 0, 0)), (0.35, (50, 26, 6)), (0.7, (176, 120, 46)), (1, GOLD_HI)]), 8, 8, blend='add')
save('spike-gold', additive_from_alpha(load(f'{E}/01_Pierre02/Texture/Burst_1.png'), [(0, (0, 0, 0)), (0.5, (120, 70, 20)), (0.85, GOLD), (1, GOLD_HI)]), blend='add', max_side=256)
save('airburst-ember', grade(air, [(0, (0, 0, 0)), (0.35, (40, 16, 4)), (0.7, EMBER), (1, EMBER_HI)]), 8, 2, blend='add')
save('plume-ember', grade(dust8, [(0, BLACK), (0.45, (34, 20, 12)), (0.8, (96, 60, 34)), (1, (176, 136, 96))]), dc, dr, dn, blend='normal')
save('pillar-gold', additive_from_alpha(load(f'{E}/01_NextSoft01/Texture/Line01.png'), [(0, (0, 0, 0)), (0.5, (120, 70, 20)), (0.85, GOLD), (1, WARM_WHITE)]), blend='add', max_side=256)
save('smoke-ink', grade(smoke, [(0, (0, 0, 0)), (0.5, (8, 7, 8)), (0.85, (26, 22, 20)), (1, (60, 52, 44))]), 8, 8, blend='normal')
save('spark-steel', additive_from_alpha(load(f'{E}/01_NextSoft01/Texture/Spark001.png'), [(0, (0, 0, 0)), (0.5, STEEL), (1, STEEL_HI)]), blend='add', max_side=128)

save('shock-steel', additive_from_alpha(load(f'{E}/01_Pierre02/Texture/Shockwave.png'), [(0, (0, 0, 0)), (0.6, STEEL), (1, STEEL_HI)]), blend='add', max_side=256)
save('thunder-steel', additive_from_alpha(load(f'{E}/01_Pierre02/Texture/Thunder_Thin.png'), [(0, (0, 0, 0)), (0.4, STEEL), (0.8, STEEL_HI), (1, WARM_WHITE)]), blend='add', max_side=512)
save('smoke-steel', grade(smoke, [(0, BLACK), (0.45, STEEL_DEEP), (0.8, (30, 46, 54)), (1, (90, 116, 126))]), 8, 8, blend='normal')
save('rain-violet', additive_from_alpha(load(f'{E}/01_NextSoft01/Texture/Line01.png'), [(0, (0, 0, 0)), (0.5, VIOLET), (1, VIOLET_HI)]), blend='add', max_side=256)
water = load(f'{O}/16_frames/vfx_sequence_x16_impact_water_1.png')  # 8x2
save('splash-violet', grade(water, [(0, (0, 0, 0)), (0.3, VIOLET_DEEP), (0.7, VIOLET), (1, VIOLET_HI)]), 8, 2, blend='add')
save('fog-violet', grade(load(f'{E}/01_NextSoft01/Texture/Fog001.png'), [(0, (12, 4, 18)), (0.5, (52, 22, 74)), (1, (110, 70, 140))], use_alpha_as_lum=False), blend='normal', max_side=128)
ring_air = load(f'{O}/32_frames/vfx_sequence_x32_air_3.png')  # 8x4
save('ring-steel', grade(ring_air, [(0, (0, 0, 0)), (0.4, STEEL_DEEP), (0.8, STEEL), (1, STEEL_HI)]), 8, 4, blend='add')
save('ring-pale', grade(ring_air, [(0, (0, 0, 0)), (0.4, (70, 66, 60)), (0.8, PALE), (1, WARM_WHITE)]), 8, 4, blend='add')
save('dust-pale', grade(dust8, [(0, (30, 28, 26)), (0.5, (120, 114, 104)), (1, (226, 220, 206))]), dc, dr, dn, blend='normal')
save('shock-pale', additive_from_alpha(load(f'{E}/01_Pierre02/Texture/Shockwave.png'), [(0, (0, 0, 0)), (0.6, (150, 144, 132)), (1, WARM_WHITE)]), blend='add', max_side=256)

# 무지개 불티: 같은 불티 그림을 6색으로 칠해 한 줄(프레임 번호 = 색)
spk = load(f'{E}/01_NextSoft01/Texture/Spark001.png')
RAIN = [(224, 84, 74), (232, 145, 58), (233, 200, 74), (95, 180, 106), (74, 143, 214), (125, 91, 196)]
tiles = [additive_from_alpha(spk, [(0, (0, 0, 0)), (0.55, col), (0.9, tuple(min(255, int(v * 1.35 + 30)) for v in col)), (1, (255, 240, 220))]) for col in RAIN]
sw, sh = tiles[0].size
strip = Image.new('RGBA', (sw * 6, sh), (0, 0, 0, 255))
for i, t in enumerate(tiles):
    strip.paste(t, (i * sw, 0))
save('spark-rainbow', strip, 6, 1, blend='add', max_side=768)

(OUT / 'manifest.json').write_text(json.dumps(manifest, indent=1, ensure_ascii=False))
print('done', len(manifest))
