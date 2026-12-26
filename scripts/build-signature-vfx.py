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
import os
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

SRC = Path(sys.argv[1])
OUT = Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)
manifest: dict[str, dict] = {}
HD = int(os.environ.get('HD', '1'))
# ONLY=키1,키2 … 로 주면 그 그림만 다시 만들고 나머지는 기존 목록을 그대로 둔다(전부 다시 만들면 몇 분 걸림)
ONLY = {k for k in os.environ.get('ONLY', '').split(',') if k}
if ONLY and (OUT / 'manifest.json').exists():
    manifest.update(json.loads((OUT / 'manifest.json').read_text()))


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
    if ONLY and key not in ONLY:
        return
    w, h = im.size
    # HD=2(2026-12-26): 한 장짜리 그림만 두 배 크기로. 여러 장면 그림은 폰 메모리 때문에 그대로(그리는 쪽이 매끈하게 확대한다)
    if HD > 1 and cols * rows == 1 and not key.startswith(('smoke', 'dust', 'plume', 'glow', 'fog')):
        max_side = max_side * HD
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

# ── 나머지 레전더리·챔피언 등급 (2026-12-19 3차) ──
EMBER_DEEP = (60, 18, 6)
NEON = (232, 70, 176)
NEON_HI = (255, 196, 236)
CYAN = (70, 210, 226)
NECRO_DEEP = (10, 22, 10)
NECRO = (96, 170, 70)
NECRO_HI = (206, 250, 166)
MINT = (110, 220, 180)
fire1 = load(f'{O}/64_frames/vfx_sequence_x64_fire_1.png')  # 8x8 옆으로 날리는 불꽃
save('fire-ember', grade(fire1, [(0, (0, 0, 0)), (0.3, EMBER_DEEP), (0.65, EMBER), (1, EMBER_HI)]), 8, 8, blend='add')
boom = load(f'{O}/32_frames/vfx_sequence_x32_explosion_1.png')  # 8x4 폭발 고리
save('boom-ember', grade(boom, [(0, (0, 0, 0)), (0.3, EMBER_DEEP), (0.65, EMBER), (1, EMBER_HI)]), 8, 4, blend='add')
save('thunder-ember', additive_from_alpha(load(f'{E}/01_Pierre02/Texture/Thunder_Thin.png'), [(0, (0, 0, 0)), (0.4, (120, 40, 10)), (0.8, EMBER), (1, EMBER_HI)]), blend='add', max_side=512)
save('rubble', grade(load(f'{O}/16_frames/vfx_sequence_x16_impact_earth_1.png'), [(0, (10, 8, 6)), (0.5, (60, 44, 32)), (1, (132, 104, 78))]), 8, 2, blend='normal')
soft = load(f'{E}/01_Pierre02/Texture/Particle_Soft.png')
for key, col, hi in [('glow-pale', (200, 196, 180), (255, 252, 240)), ('glow-gold', GOLD, GOLD_HI), ('glow-crimson', BLOOD_MID, BLOOD_HI),
                     ('glow-green', NECRO, NECRO_HI), ('glow-neon', NEON, NEON_HI), ('glow-cyan', CYAN, (210, 250, 255)), ('glow-ember', EMBER, EMBER_HI), ('glow-mint', MINT, (220, 255, 240))]:
    save(key, additive_from_alpha(soft, [(0, (0, 0, 0)), (0.6, col), (1, hi)]), blend='add', max_side=128)
claw = load(f'{E}/01_AndrewFM01/Texture/clockHand.png')
save('claw-ember', additive_from_alpha(claw, [(0, (0, 0, 0)), (0.5, EMBER), (1, EMBER_HI)]), blend='add', max_side=512)
save('claw-neon', additive_from_alpha(claw, [(0, (0, 0, 0)), (0.5, NEON), (0.85, CYAN), (1, (230, 255, 255))]), blend='add', max_side=512)
for key, path, col, hi in [('circle-gold', 'MagicCircle3', GOLD, GOLD_HI), ('circle-crimson', 'MagicCircle5', BLOOD_MID, BLOOD_HI), ('circle-green', 'MagicCircle1', NECRO, NECRO_HI), ('circle-violet', 'MagicCircle4', VIOLET, VIOLET_HI)]:
    save(key, additive_from_alpha(load(f'{E}/01_NextSoft01/Texture/{path}.png'), [(0, (0, 0, 0)), (0.55, col), (1, hi)]), blend='add', max_side=256)
def vignette(im: Image.Image, inner=0.25, outer=0.5) -> Image.Image:
    """네모 그림의 가장자리를 둥글게 지운다(네모난 빛 판이 보이지 않게)."""
    a = np.asarray(im).astype(np.float32)
    h, w = a.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    r = np.hypot((xx - (w - 1) / 2) / w, (yy - (h - 1) / 2) / h)
    k = np.clip((outer - r) / (outer - inner), 0, 1) ** 1.5
    a[..., 3] *= k
    return Image.fromarray(a.astype(np.uint8), 'RGBA')


save('radial-gold', additive_from_alpha(vignette(load(f'{E}/01_NextSoft01/Texture/StanBlade.png')), [(0, (0, 0, 0)), (0.5, (120, 80, 30)), (0.85, GOLD), (1, GOLD_HI)]), blend='add', max_side=256)
save('smoke-green', grade(smoke, [(0, BLACK), (0.45, NECRO_DEEP), (0.8, (40, 70, 34)), (1, (110, 150, 90))]), 8, 8, blend='normal')
spk3 = load(f'{E}/01_NextSoft01/Texture/Spark001.png')
for key, col, hi in [('spark-crimson', BLOOD_MID, BLOOD_HI), ('spark-green', NECRO, NECRO_HI), ('spark-neon', NEON, NEON_HI), ('spark-ember', EMBER, EMBER_HI), ('spark-mint', MINT, (230, 255, 245))]:
    save(key, additive_from_alpha(spk3, [(0, (0, 0, 0)), (0.5, col), (1, hi)]), blend='add', max_side=128)
save('foam-gold', additive_from_alpha(load(f'{E}/01_Pierre02/Texture/Splash.png'), [(0, (0, 0, 0)), (0.5, (150, 100, 30)), (0.85, GOLD), (1, WARM_WHITE)]), 2, 2, blend='add', max_side=512)
save('feather-pale', grade(feather, [(0, (10, 10, 10)), (0.5, (90, 86, 80)), (0.85, (180, 176, 166)), (1, (250, 246, 236))], gamma=1.4), 2, 2, blend='normal', max_side=512)

# 보름달: 가장자리가 또렷한 원반 + 바다 무늬(Effekseer 프랙탈 잡음 그림) + 가장자리 살짝 어둡게. 더하기 합성.
_n = np.asarray(load(f'{E}/01_Pierre02/Texture/FractalNoise_2.png').convert('L').resize((256, 256), Image.LANCZOS)).astype(np.float32) / 255
_y, _x = np.mgrid[0:256, 0:256].astype(np.float32)
_r = np.hypot(_x - 127.5, _y - 127.5) / 256
_mask = np.clip((0.47 - _r) / 0.018, 0, 1)
_tone = (0.72 + 0.28 * np.clip((_n - 0.25) * 1.6, 0, 1)) * (1 - 0.9 * _r ** 2)
_rgb = np.dstack([_tone * 236, _tone * 230, _tone * 210]) * _mask[..., None]
save('moon-pale', Image.fromarray(np.dstack([_rgb, np.full(_mask.shape, 255.0)]).astype(np.uint8), 'RGBA'), blend='add', max_side=256)

# ── 화려함 보강(2026-12-19 대표님: '심심하고 작다'): 색마다 폭발 고리·연기 폭발·바람 터짐·기운 플립북을 갖춘다 ──
FAM = {
    'gold': [(0, (0, 0, 0)), (0.3, (60, 34, 8)), (0.65, GOLD), (1, (255, 240, 200))],
    'green': [(0, (0, 0, 0)), (0.3, NECRO_DEEP), (0.65, NECRO), (1, NECRO_HI)],
    'neon': [(0, (0, 0, 0)), (0.3, (50, 8, 40)), (0.6, NEON), (0.85, (150, 120, 230)), (1, NEON_HI)],
    'steel': [(0, (0, 0, 0)), (0.3, STEEL_DEEP), (0.65, STEEL), (1, STEEL_HI)],
    'pale': [(0, (0, 0, 0)), (0.3, (40, 38, 34)), (0.65, (180, 176, 166)), (1, (255, 250, 240))],
    'mint': [(0, (0, 0, 0)), (0.3, (8, 40, 30)), (0.65, MINT), (1, (230, 255, 245))],
    'ember': [(0, (0, 0, 0)), (0.3, EMBER_DEEP), (0.65, EMBER), (1, EMBER_HI)],
    'violet': [(0, (0, 0, 0)), (0.3, VIOLET_DEEP), (0.65, VIOLET), (1, VIOLET_HI)],
}
for fam, stops in FAM.items():
    if fam not in ('violet',):
        save(f'burst-{fam}', grade(chaos, stops), 8, 2, blend='add')
    if fam not in ('ember',):
        save(f'airburst-{fam}', grade(air, stops), 8, 2, blend='add')
    if fam not in ('ember',):
        save(f'boom-{fam}', grade(boom, stops), 8, 4, blend='add')
    if fam not in ('violet',):
        save(f'aura-{fam}' if fam != 'gold' else 'aura-chaos-gold', grade(aura, stops), 8, 8, blend='add')


# ── 카드마다 다른 모양(2026-12-19 대표님: '빛 이펙트를 똑같이 계속 써먹는다') ──
# 같은 빛 덩어리를 색만 바꿔 쓰지 않도록, 카드 상징 모양 그림을 따로 갖춘다.
from PIL import ImageDraw


def boost(im: Image.Image, gain=2.2) -> Image.Image:
    a = np.asarray(im).astype(np.float32)
    a[..., 3] = np.clip(a[..., 3] * gain, 0, 255)
    return Image.fromarray(a.astype(np.uint8), 'RGBA')


def ss(draw_fn, size, k=4, mode='RGBA'):
    big = Image.new(mode, (size * k, size * k), (0, 0, 0, 0))
    draw_fn(ImageDraw.Draw(big), size * k)
    return big.resize((size, size), Image.LANCZOS)


# 베기 궤적(16칸): 원본이 아주 흐려서 밝기를 올린다
sw = load(f'{O}/8_frames/vfx_sequence_x8_swing_set_1.png').crop((0, 0, 1024, 256))
swl = np.asarray(sw).astype(np.float32)
lum = (swl[..., :3].max(axis=2) / 255) * (swl[..., 3] / 255)
lum = np.clip(lum / max(lum.max(), 1e-3), 0, 1) ** 0.7
sw_white = Image.fromarray(np.dstack([np.full(lum.shape + (3,), 255, np.float32), lum * 255]).astype(np.uint8), 'RGBA')
for key, col, hi in [('swing-gold', GOLD, WARM_WHITE), ('swing-ember', EMBER, EMBER_HI), ('swing-neon', NEON, (220, 250, 255)),
                     ('swing-steel', STEEL, STEEL_HI), ('swing-crimson', BLOOD_MID, BLOOD_HI), ('swing-pale', (170, 166, 156), WARM_WHITE)]:
    save(key, additive_from_alpha(sw_white, [(0, (0, 0, 0)), (0.45, col), (0.85, hi), (1, (255, 255, 255))]), 8, 2, blend='add', max_side=1024)

# 날카로운 빛살 섬광(총구·폭죽·별 계급장)
hitim = load('resdata/03_Hanmado01/Texture/hit.png')
for key, col, hi in [('flare-gold', GOLD, WARM_WHITE), ('flare-pale', (190, 186, 176), WARM_WHITE), ('flare-neon', NEON, NEON_HI), ('flare-cyan', CYAN, (230, 255, 255)),
                     ('flare-green', NECRO, NECRO_HI), ('flare-crimson', BLOOD_MID, BLOOD_HI), ('flare-mint', MINT, (235, 255, 248))]:
    hk = np.asarray(hitim).astype(np.float32)
    lumh = hk[..., :3].max(axis=2) * (hk[..., 3] / 255)
    white = Image.fromarray(np.dstack([np.full(lumh.shape + (3,), 255, np.float32), lumh]).astype(np.uint8), 'RGBA')
    save(key, additive_from_alpha(white, [(0, (0, 0, 0)), (0.5, col), (0.9, hi), (1, (255, 255, 255))]), blend='add', max_side=256)

# 반짝(네 갈래 빛)
kira = load(f'{E}/01_Pierre02/Texture/Star.png')
for key, col, hi in [('twinkle-gold', GOLD, WARM_WHITE), ('twinkle-mint', MINT, (240, 255, 250)), ('twinkle-neon', NEON, NEON_HI), ('twinkle-pale', (200, 196, 186), WARM_WHITE)]:
    save(key, additive_from_alpha(kira, [(0, (0, 0, 0)), (0.5, col), (1, hi)]), blend='add', max_side=128)

# 검(리온): 칼날은 금빛, 손잡이는 검정
def blade(d, S):
    # 가로로 긴 칼: 칼끝(오른쪽) → 칼날 → 코등이 → 손잡이
    H = S / 4
    cy = H / 2
    d.polygon([(S * .30, cy - H * .16), (S * .93, cy - H * .10), (S * .995, cy), (S * .93, cy + H * .10), (S * .30, cy + H * .16)], fill=(240, 214, 150, 255))
    d.polygon([(S * .30, cy - H * .05), (S * .95, cy - H * .02), (S * .95, cy + H * .02), (S * .30, cy + H * .05)], fill=(255, 250, 236, 255))
    d.rounded_rectangle((S * .26, cy - H * .42, S * .30, cy + H * .42), radius=H * .05, fill=(201, 162, 74, 255))
    d.rounded_rectangle((S * .06, cy - H * .09, S * .26, cy + H * .09), radius=H * .05, fill=(30, 20, 12, 255))
    d.ellipse((S * .02, cy - H * .14, S * .08, cy + H * .14), fill=(201, 162, 74, 255))
big = Image.new('RGBA', (2048, 512), (0, 0, 0, 0))
blade(ImageDraw.Draw(big), 2048)
bl_ = big.resize((512, 128), Image.LANCZOS)
gl_ = bl_.filter(ImageFilter.GaussianBlur(5))
ga_ = np.asarray(gl_).astype(np.float32); ga_[..., :3] = np.array(GOLD_HI, np.float32); ga_[..., 3] *= .9
save('sword-gold', Image.alpha_composite(Image.fromarray(ga_.astype(np.uint8), 'RGBA'), bl_), blend='normal', max_side=512)

# 해골(좀비)
skull = load(f'{E}/01_NextSoft01/Texture/t0007.png').resize((128, 128), Image.LANCZOS)
save('skull-green', additive_from_alpha(skull, [(0, (0, 0, 0)), (0.5, NECRO), (1, NECRO_HI)]), blend='add', max_side=128)

# 소용돌이
wind = load(f'{E}/01_AndrewFM01/Texture/Wind01.png')
wa = np.asarray(wind).astype(np.float32)
wind_white = Image.fromarray(np.dstack([np.full(wa.shape[:2] + (3,), 255, np.float32), wa[..., :3].max(axis=2)]).astype(np.uint8), 'RGBA')
for key, col, hi in [('swirl-green', NECRO, NECRO_HI), ('swirl-gold', GOLD, WARM_WHITE), ('swirl-neon', NEON, NEON_HI), ('swirl-crimson', BLOOD_MID, BLOOD_HI)]:
    save(key, additive_from_alpha(wind_white, [(0, (0, 0, 0)), (0.5, col), (1, hi)]), blend='add', max_side=256)

# 거품 방울(술 거품·민트 방울)
foam = load(f'{E}/01_NextSoft01/Texture/Foam001.png').resize((128, 128), Image.LANCZOS)
save('bubble-gold', additive_from_alpha(foam, [(0, (0, 0, 0)), (0.5, GOLD), (1, WARM_WHITE)]), blend='add', max_side=128)
save('bubble-mint', additive_from_alpha(foam, [(0, (0, 0, 0)), (0.5, MINT), (1, (240, 255, 250))]), blend='add', max_side=128)

# 먹물 튐(마피아): 검은 먹 + 금빛 가장자리, 2x2
spl = load(f'{E}/01_Pierre02/Texture/Splash.png')
sa = np.asarray(spl)[..., 3]
sin_ = np.asarray(Image.fromarray(sa).filter(ImageFilter.MinFilter(7)))
sedge = np.clip(sa.astype(int) - sin_.astype(int), 0, 255).astype(np.float32) / 255
ink = np.zeros((*sa.shape, 4), np.float32)
ink[..., 0:3] = np.array((6, 5, 6), np.float32) + sedge[..., None] * (np.array(GOLD, np.float32) - 6)
ink[..., 3] = np.clip(sa.astype(np.float32) * 1.7, 0, 255)
save('ink-splat', Image.fromarray(ink.astype(np.uint8), 'RGBA'), 2, 2, blend='normal', max_side=512)

# 번개 줄기(하늘을 떨구는 자)
bolt = load(f'{E}/01_NextSoft01/Texture/Thunder10.png')
ba = np.asarray(bolt).astype(np.float32)
bl = ba[..., :3].max(axis=2) * (ba[..., 3] / 255)
bolt_white = Image.fromarray(np.dstack([np.full(bl.shape + (3,), 255, np.float32), bl]).astype(np.uint8), 'RGBA')
save('bolt-pale', additive_from_alpha(bolt_white, [(0, (0, 0, 0)), (0.4, (90, 110, 150)), (0.8, (210, 226, 255)), (1, (255, 255, 255))]), blend='add', max_side=512)
save('bolt-gold', additive_from_alpha(bolt_white, [(0, (0, 0, 0)), (0.4, (120, 70, 20)), (0.8, GOLD_HI), (1, (255, 255, 255))]), blend='add', max_side=512)

# 불덩이·보라 구슬(OGA ball set: 1줄 불덩이, 2줄 불 퍼짐, 3줄 보라 구슬, 4줄 보라 퍼짐)
balls = load(f'{O}/8_frames/vfx_sequence_x8_ball_set_1.png')
save('orb-ember', balls.crop((0, 0, 1024, 128)), 8, 1, blend='normal', max_side=1024)
save('orb-violet', balls.crop((0, 256, 1024, 384)), 8, 1, blend='normal', max_side=1024)
save('puff-violet', balls.crop((0, 384, 1024, 512)), 8, 1, blend='normal', max_side=1024)

# 빛살 고리(각성 후광)
halo = load(f'{E}/01_Pierre02/Texture/Halo.png')
save('halo-rays-gold', additive_from_alpha(halo, [(0, (0, 0, 0)), (0.5, GOLD), (1, WARM_WHITE)]), blend='add', max_side=256)

# ── 직접 그린 상징(초승달·금화·트럼프·톱니·발바닥) ──
def crescent(d, S):
    d.ellipse((S * .08, S * .08, S * .92, S * .92), fill=(246, 242, 228, 255))
    d.ellipse((S * .30, S * .02, S * 1.10, S * .82), fill=(0, 0, 0, 0))
cres = ss(crescent, 256)
cres = Image.composite(cres, Image.new('RGBA', cres.size, (0, 0, 0, 0)), cres.split()[3])
glowc = cres.filter(ImageFilter.GaussianBlur(10))
outc = Image.alpha_composite(glowc, cres)
save('crescent-pale', outc, blend='normal', max_side=256)

coins = []
for f in range(8):
    sx = abs(math.cos(f / 8 * math.pi))
    def coin(d, S, sx=sx):
        w = max(S * .06, S * .84 * sx)
        x0, x1 = S / 2 - w / 2, S / 2 + w / 2
        d.ellipse((x0, S * .08, x1, S * .92), fill=(120, 80, 22, 255))
        d.ellipse((x0 + w * .07, S * .14, x1 - w * .07, S * .86), fill=(214, 172, 78, 255))
        d.ellipse((x0 + w * .2, S * .26, x1 - w * .2, S * .74), outline=(150, 104, 30, 255), width=max(1, int(S * .03)))
        d.ellipse((x0 + w * .18, S * .18, x0 + w * .42, S * .36), fill=(255, 240, 200, 210))
    coins.append(ss(coin, 96))
strip = Image.new('RGBA', (96 * 8, 96), (0, 0, 0, 0))
for i, c in enumerate(coins):
    strip.paste(c, (i * 96, 0))
save('coin-gold', strip, 8, 1, blend='normal', max_side=768)

SUITS = ['spade', 'heart', 'diamond', 'club']
def card_face(suit, back=False):
    def draw(d, S):
        w, h = S * .62, S * .9
        x0, y0 = S / 2 - w / 2, S / 2 - h / 2
        d.rounded_rectangle((x0, y0, x0 + w, y0 + h), radius=S * .06, fill=(12, 10, 12, 255) if back else (240, 232, 214, 255), outline=(201, 162, 74, 255), width=int(S * .025))
        cx, cy, r = S / 2, S / 2, S * .14
        col = (150, 20, 24, 255) if suit in ('heart', 'diamond') else (20, 16, 18, 255)
        if back:
            col = (201, 162, 74, 255)
            d.rounded_rectangle((x0 + w * .12, y0 + h * .08, x0 + w * .88, y0 + h * .92), radius=S * .04, outline=col, width=int(S * .015))
        if suit == 'diamond' or back:
            d.polygon([(cx, cy - r * 1.4), (cx + r, cy), (cx, cy + r * 1.4), (cx - r, cy)], fill=col)
        elif suit == 'heart':
            d.ellipse((cx - r, cy - r * .9, cx, cy + r * .1), fill=col); d.ellipse((cx, cy - r * .9, cx + r, cy + r * .1), fill=col)
            d.polygon([(cx - r * .98, cy - r * .3), (cx + r * .98, cy - r * .3), (cx, cy + r * 1.2)], fill=col)
        elif suit == 'spade':
            d.ellipse((cx - r, cy - r * .2, cx, cy + r * .8), fill=col); d.ellipse((cx, cy - r * .2, cx + r, cy + r * .8), fill=col)
            d.polygon([(cx - r * .98, cy + r * .3), (cx + r * .98, cy + r * .3), (cx, cy - r * 1.2)], fill=col)
            d.polygon([(cx, cy + r * .3), (cx - r * .4, cy + r * 1.2), (cx + r * .4, cy + r * 1.2)], fill=col)
        else:
            for dx, dy in [(0, -r * .55), (-r * .55, r * .15), (r * .55, r * .15)]:
                d.ellipse((cx + dx - r * .5, cy + dy - r * .5, cx + dx + r * .5, cy + dy + r * .5), fill=col)
            d.polygon([(cx, cy), (cx - r * .4, cy + r * 1.2), (cx + r * .4, cy + r * 1.2)], fill=col)
    return ss(draw, 128)
cards = [card_face('', back=True)] + [card_face(s) for s in SUITS]
strip = Image.new('RGBA', (128 * 5, 128), (0, 0, 0, 0))
for i, c in enumerate(cards):
    strip.paste(c, (i * 128, 0))
save('card-gold', strip, 5, 1, blend='normal', max_side=640)

def gear(d, S):
    cx = cy = S / 2
    teeth, R, r0 = 10, S * .46, S * .36
    pts = []
    for i in range(teeth * 4):
        a = i / (teeth * 4) * 2 * math.pi
        rr = R if (i % 4) in (1, 2) else r0
        pts.append((cx + math.cos(a) * rr, cy + math.sin(a) * rr))
    d.polygon(pts, fill=(78, 104, 116, 255))
    d.ellipse((cx - S * .3, cy - S * .3, cx + S * .3, cy + S * .3), fill=(120, 150, 160, 255))
    d.ellipse((cx - S * .26, cy - S * .26, cx + S * .26, cy + S * .26), outline=(196, 228, 236, 255), width=int(S * .02))
    d.ellipse((cx - S * .1, cy - S * .1, cx + S * .1, cy + S * .1), fill=(0, 0, 0, 0))
save('gear-steel', ss(gear, 128), blend='normal', max_side=128)

def paw(d, S):
    c = (255, 255, 255, 255)
    d.ellipse((S * .28, S * .45, S * .72, S * .85), fill=c)
    for x, y in [(.2, .3), (.38, .16), (.62, .16), (.8, .3)]:
        d.ellipse((S * (x - .1), S * (y - .11), S * (x + .1), S * (y + .11)), fill=c)
pw = ss(paw, 128)
pw = Image.alpha_composite(pw.filter(ImageFilter.GaussianBlur(6)), pw)
save('paw-mint', additive_from_alpha(pw, [(0, (0, 0, 0)), (0.5, MINT), (1, (240, 255, 250))]), blend='add', max_side=128)


# ── 5차(2026-12-20): 새 레전더리·챔피언 20장(공개·미공개·비활성)의 상징 그림 ──
def solid(sz, fn, k=4):
    return ss(fn, sz, k)

def tinted_alpha(src, col, hi, gamma=1.0):
    return additive_from_alpha(src, [(0, (0, 0, 0)), (0.5, col), (1, hi)], gamma)

IVORY = (232, 222, 196)
IVORY_HI = (255, 250, 236)
VIOLET = (130, 70, 200)
VIOLET_HI = (226, 196, 255)
PINK = (240, 110, 180)
PINK_HI = (255, 214, 236)
ICE = (120, 200, 240)
ICE_HI = (230, 248, 255)
ARMY = (176, 30, 34)

# 조준경(사냥꾼): 원 두 겹 + 십자 + 눈금
def reticle(d, S):
    c = S / 2; w = max(2, int(S * .028))
    d.ellipse((S * .1, S * .1, S * .9, S * .9), outline=(255, 255, 255, 255), width=w)
    d.ellipse((S * .3, S * .3, S * .7, S * .7), outline=(255, 255, 255, 200), width=max(1, w // 2))
    for a in range(4):
        ang = a * math.pi / 2
        x0, y0 = c + math.cos(ang) * S * .18, c + math.sin(ang) * S * .18
        x1, y1 = c + math.cos(ang) * S * .48, c + math.sin(ang) * S * .48
        d.line((x0, y0, x1, y1), fill=(255, 255, 255, 255), width=w)
    for a in range(16):
        ang = a * math.pi / 8
        d.line((c + math.cos(ang) * S * .4, c + math.sin(ang) * S * .4, c + math.cos(ang) * S * .45, c + math.sin(ang) * S * .45), fill=(255, 255, 255, 220), width=max(1, w // 2))
    d.ellipse((c - S * .02, c - S * .02, c + S * .02, c + S * .02), fill=(255, 255, 255, 255))
ret = ss(reticle, 256)
ret = Image.alpha_composite(ret.filter(ImageFilter.GaussianBlur(4)), ret)
save('reticle-crimson', tinted_alpha(ret, BLOOD_HI, (255, 220, 210)), blend='add', max_side=256)
save('reticle-gold', tinted_alpha(ret, GOLD, WARM_WHITE), blend='add', max_side=256)

# 현상수배서 종이(WANTED) — 영어 도장 글자는 허용(K.O.!·WANTED)
from PIL import ImageFont
FONT_B = '/usr/share/fonts/opentype/noto/NotoSansCJK-Black.ttc'
def poster(d, S):
    w, h = S * .62, S * .86
    x0, y0 = S / 2 - w / 2, S / 2 - h / 2
    pts = [(x0, y0 + 4), (x0 + w * .3, y0), (x0 + w * .7, y0 + 6), (x0 + w, y0), (x0 + w - 5, y0 + h * .5), (x0 + w, y0 + h), (x0 + w * .55, y0 + h - 6), (x0 + w * .2, y0 + h), (x0 + 6, y0 + h * .55)]
    d.polygon(pts, fill=(222, 190, 128, 255))
    d.polygon(pts, outline=(120, 84, 40, 255))
    f1 = ImageFont.truetype(FONT_B, int(S * .11)); f2 = ImageFont.truetype(FONT_B, int(S * .055))
    def ct(y, t, f, col):
        tw = d.textlength(t, font=f); d.text((S / 2 - tw / 2, y), t, font=f, fill=col)
    ct(y0 + h * .05, 'WANTED', f1, (70, 40, 18, 255))
    d.rectangle((x0 + w * .2, y0 + h * .24, x0 + w * .8, y0 + h * .66), fill=(150, 112, 62, 255))
    d.ellipse((x0 + w * .38, y0 + h * .3, x0 + w * .62, y0 + h * .46), fill=(60, 36, 18, 255))
    d.rectangle((x0 + w * .3, y0 + h * .46, x0 + w * .7, y0 + h * .66), fill=(60, 36, 18, 255))
    ct(y0 + h * .7, 'REWARD', f2, (70, 40, 18, 255))
    ct(y0 + h * .79, '$1,000,000,000', f2, (70, 40, 18, 255))
save('poster-wanted', ss(poster, 256), blend='normal', max_side=256)

# 책장(리브): 살짝 휜 종이 4장
pages = Image.new('RGBA', (128 * 4, 128), (0, 0, 0, 0))
for i in range(4):
    def page(d, S, i=i):
        bend = (i - 1.5) * .06
        pts = [(S * .22, S * .14), (S * .78, S * (.14 + bend)), (S * .8, S * (.86 + bend)), (S * .2, S * .86)]
        d.polygon(pts, fill=(246, 238, 216, 255), outline=(170, 150, 110, 255))
        for k in range(7):
            y = S * (.24 + k * .085)
            d.line((S * .3, y, S * .7, y + S * bend * .6), fill=(120, 110, 140, 200), width=max(1, int(S * .012)))
    pages.paste(ss(page, 128), (i * 128, 0))
save('page-pale', pages, 4, 1, blend='normal', max_side=512)

# 룬 고리(지식): 바깥 고리 + 룬 모양 눈금
def runering(d, S):
    c = S / 2; w = max(2, int(S * .014))
    for r in (.47, .38):
        d.ellipse((c - S * r, c - S * r, c + S * r, c + S * r), outline=(255, 255, 255, 255), width=w)
    rr = random.Random(5)
    for k in range(18):
        a = k / 18 * 2 * math.pi
        cx, cy = c + math.cos(a) * S * .425, c + math.sin(a) * S * .425
        for _ in range(3):
            dx1, dy1, dx2, dy2 = [rr.uniform(-1, 1) * S * .025 for _ in range(4)]
            d.line((cx + dx1, cy + dy1, cx + dx2, cy + dy2), fill=(255, 255, 255, 255), width=w)
    for k in range(6):
        a = k / 6 * 2 * math.pi; b = (k + 2) / 6 * 2 * math.pi
        d.line((c + math.cos(a) * S * .38, c + math.sin(a) * S * .38, c + math.cos(b) * S * .38, c + math.sin(b) * S * .38), fill=(255, 255, 255, 160), width=max(1, w // 2))
import random
rune = ss(runering, 256)
rune = Image.alpha_composite(rune.filter(ImageFilter.GaussianBlur(3)), rune)
save('rune-pale', tinted_alpha(rune, (150, 170, 230), (236, 240, 255)), blend='add', max_side=256)
save('rune-green', tinted_alpha(rune, (90, 170, 80), (220, 250, 200)), blend='add', max_side=256)

# 뼈 조각(에델바이스): 상아색 파편 4개
bones = Image.new('RGBA', (96 * 4, 96), (0, 0, 0, 0))
for i in range(4):
    def bone(d, S, i=i):
        rr = random.Random(i + 11)
        pts = [(S / 2 + math.cos(a) * S * rr.uniform(.18, .42), S / 2 + math.sin(a) * S * rr.uniform(.1, .3)) for a in [k / 7 * 2 * math.pi for k in range(7)]]
        d.polygon(pts, fill=(232, 222, 196, 255), outline=(120, 100, 70, 255))
        d.line((S * .3, S * .5, S * .7, S * .46), fill=(170, 150, 120, 255), width=max(1, int(S * .03)))
    bones.paste(ss(bone, 96), (i * 96, 0))
save('bone-ivory', bones, 4, 1, blend='normal', max_side=384)

# 검붉은 불(드래곤 숨결)
save('fire-crimson', grade(fire1, [(0, (0, 0, 0)), (0.3, BLOOD_DEEP), (0.65, BLOOD_MID), (0.9, BLOOD_HI), (1, (255, 214, 190))]), 8, 8, blend='add')

# 사슬(스타킬러): 가로로 긴 사슬 마디
def chain(d, S):
    H = S / 4; cy = H / 2
    for k in range(8):
        x = S * (k / 8)
        if k % 2 == 0:
            d.ellipse((x, cy - H * .26, x + S * .17, cy + H * .26), outline=(170, 180, 190, 255), width=int(H * .1))
        else:
            d.line((x - S * .02, cy, x + S * .15, cy), fill=(200, 210, 220, 255), width=int(H * .12))
big = Image.new('RGBA', (1024, 256), (0, 0, 0, 0)); chain(ImageDraw.Draw(big), 1024)
save('chain-steel', big.resize((512, 128), Image.LANCZOS), blend='normal', max_side=512)

# 바람 줄(가람): 가늘고 끝이 뾰족한 흰 줄
def streak(d, S):
    H = S / 8; cy = H / 2
    d.polygon([(0, cy), (S * .5, cy - H * .16), (S, cy), (S * .5, cy + H * .16)], fill=(255, 255, 255, 255))
big = Image.new('RGBA', (1024, 128), (0, 0, 0, 0)); streak(ImageDraw.Draw(big), 1024)
st_ = big.resize((512, 64), Image.LANCZOS)
save('streak-pale', tinted_alpha(Image.alpha_composite(st_.filter(ImageFilter.GaussianBlur(2)), st_), (190, 210, 220), (255, 255, 255)), blend='add', max_side=512)

# 유리 조각(실험 수조)·결정(군주 루나·공허·제국)
glass = load(f'{E}/01_Pierre02/Texture/Glass.png')
save('glass-shard', additive_from_alpha(glass, [(0, (0, 0, 0)), (0.5, (150, 200, 210)), (1, (235, 250, 255))]), 2, 2, blend='add', max_side=256)
cry = load(f'{E}/01_NextSoft01/Texture/Crystal001.png')
cl = np.asarray(cry).astype(np.float32); lum_c = cl[..., :3].mean(axis=2) / 255
def crystal(col_lo, col_hi):
    # 면마다 밝기 차이를 크게(원본은 거의 흰색이라 겹치면 한 덩어리로 보임) + 왼쪽은 빛, 오른쪽·아래는 그늘
    global lum_c
    h, w = lum_c.shape; yy, xx = np.mgrid[0:h, 0:w]
    v = np.clip((lum_c - .35) / .6, 0, 1) ** 1.7
    side = np.clip(1.12 - .62 * (xx / w) - .3 * (yy / h), .25, 1.1)
    t = np.clip(v * side, 0, 1)
    a = np.zeros((*lum_c.shape, 4), np.float32)
    for ch in range(3): a[..., ch] = col_lo[ch] + (col_hi[ch] - col_lo[ch]) * t
    a[..., 3] = cl[..., 3]
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGBA').resize((128, 256), Image.LANCZOS)
save('crystal-ice', crystal((40, 90, 140), (235, 250, 255)), blend='normal', max_side=256)
save('crystal-gold', crystal((110, 70, 20), (255, 236, 170)), blend='normal', max_side=256)
save('crystal-violet', crystal((40, 14, 70), (220, 190, 255)), blend='normal', max_side=256)
save('crystal-silver', crystal((60, 64, 72), (240, 244, 250)), blend='normal', max_side=256)
ic = load(f'{E}/01_NextSoft01/Texture/Icicle002.png')
save('spikes-gold', additive_from_alpha(ic, [(0, (0, 0, 0)), (0.5, GOLD), (1, WARM_WHITE)]), blend='add', max_side=128)
save('spikes-ice', additive_from_alpha(ic, [(0, (0, 0, 0)), (0.5, ICE), (1, ICE_HI)]), blend='add', max_side=128)
save('spikes-crimson', additive_from_alpha(ic, [(0, (0, 0, 0)), (0.5, BLOOD_MID), (1, BLOOD_HI)]), blend='add', max_side=128)
save('swirl-violet', additive_from_alpha(wind_white, [(0, (0, 0, 0)), (0.5, VIOLET), (1, VIOLET_HI)]), blend='add', max_side=256)

# 눈(관찰자): 금빛 눈 + 동공 고리
def eye(d, S):
    c = S / 2
    d.polygon([(S * .06, c), (c, S * .24), (S * .94, c), (c, S * .76)], fill=(255, 255, 255, 120))
    d.ellipse((c - S * .17, c - S * .17, c + S * .17, c + S * .17), outline=(255, 255, 255, 255), width=int(S * .03))
    d.ellipse((c - S * .07, c - S * .07, c + S * .07, c + S * .07), fill=(255, 255, 255, 255))
ey = ss(eye, 256); ey = Image.alpha_composite(ey.filter(ImageFilter.GaussianBlur(5)), ey)
save('eye-gold', tinted_alpha(ey, GOLD, WARM_WHITE), blend='add', max_side=256)

# 6차(2026-12-20) 스타킬러 공포 등장: 어둠 속 붉은 두 눈(안쪽으로 치켜 올라간 맹수 눈) + 검붉은 발톱 자국
def stalker_eyes(d, S):
    c = S / 2
    for side in (-1, 1):
        x0 = c + side * S * .07; x1 = c + side * S * .40
        # 안쪽 끝이 아래로 처지고 바깥 끝이 올라간 아몬드(노려보는 눈)
        d.polygon([(x0, c + S * .025), (x0 + side * S * .11, c - S * .028), (x1, c - S * .075), (x1 - side * S * .08, c - S * .012), (x0 + side * S * .09, c + S * .036)], fill=(255, 255, 255, 255))
eyes = ss(stalker_eyes, 512)
_m = np.asarray(eyes.getchannel('A')).astype(np.float32) / 255
def _blur(r):
    b = np.asarray(eyes.getchannel('A').filter(ImageFilter.GaussianBlur(r))).astype(np.float32) / 255
    return b / max(b.max(), 1e-6)
_g1, _g2 = _blur(30) * 1.25, _blur(8) * 1.1
_core = np.asarray(eyes.getchannel('A').filter(ImageFilter.GaussianBlur(1.5))).astype(np.float32) / 255
_rgb = (np.array([120, 6, 12], np.float32) * _g1[..., None] + np.array([235, 34, 26], np.float32) * (_g2 * (1 - _core))[..., None] + np.array([255, 228, 210], np.float32) * _core[..., None])
eyes = Image.fromarray(np.dstack([np.clip(_rgb, 0, 255), np.full(_m.shape, 255, np.float32)]).astype(np.uint8), 'RGBA')
save('eyes-crimson', eyes, blend='add', max_side=256)
save('claw-crimson', additive_from_alpha(claw, [(0, (0, 0, 0)), (0.5, BLOOD_MID), (1, BLOOD_HI)]), blend='add', max_side=512)

# 무대(스타라): 하트·조명 빛기둥·색종이
def heart(d, S):
    c = S / 2; r = S * .2
    d.ellipse((c - r * 2, c - r * 1.4, c, c + r * .5), fill=(255, 255, 255, 255)); d.ellipse((c, c - r * 1.4, c + r * 2, c + r * .5), fill=(255, 255, 255, 255))
    d.polygon([(c - r * 1.95, c - r * .2), (c + r * 1.95, c - r * .2), (c, c + r * 2.1)], fill=(255, 255, 255, 255))
ht = ss(heart, 128); ht = Image.alpha_composite(ht.filter(ImageFilter.GaussianBlur(4)), ht)
save('heart-pink', tinted_alpha(ht, PINK, PINK_HI), blend='add', max_side=128)
def spot(d, S):
    d.polygon([(S * .44, 0), (S * .56, 0), (S * .78, S), (S * .22, S)], fill=(255, 255, 255, 150))
    d.polygon([(S * .47, 0), (S * .53, 0), (S * .62, S), (S * .38, S)], fill=(255, 255, 255, 255))
sp_ = ss(spot, 256, 2)
save('spot-pink', tinted_alpha(sp_.filter(ImageFilter.GaussianBlur(10)), PINK, PINK_HI), blend='add', max_side=256)
conf = Image.new('RGBA', (64 * 6, 64), (0, 0, 0, 0))
for i, col in enumerate([(240, 110, 180), (255, 214, 90), (110, 220, 230), (180, 140, 255), (255, 255, 255), (130, 230, 150)]):
    def cf(d, S, col=col): d.rectangle((S * .3, S * .38, S * .7, S * .62), fill=col + (255,))
    conf.paste(ss(cf, 64), (i * 64, 0))
save('confetti', conf, 6, 1, blend='normal', max_side=384)

# 깃발(예거): 검붉은 군기 4장(휘날림)
flags = Image.new('RGBA', (128 * 4, 128), (0, 0, 0, 0))
for i in range(4):
    def flag(d, S, i=i):
        d.rectangle((S * .14, S * .08, S * .18, S * .95), fill=(60, 50, 40, 255))
        ph = i / 4 * 2 * math.pi
        top = [(S * .18 + S * .7 * t, S * .12 + math.sin(ph + t * 5) * S * .04 * t) for t in [k / 12 for k in range(13)]]
        bot = [(x, y + S * .42) for x, y in top][::-1]
        d.polygon(top + bot, fill=ARMY + (255,), outline=(201, 162, 74, 255))
        cx, cy = top[6][0], top[6][1] + S * .21
        d.polygon([(cx, cy - S * .09), (cx + S * .07, cy), (cx, cy + S * .09), (cx - S * .07, cy)], fill=(201, 162, 74, 255))
    flags.paste(ss(flag, 128), (i * 128, 0))
save('flag-crimson', flags, 4, 1, blend='normal', max_side=512)

# 글자 띠(디 어쏘리티 복제): 초록 금빛 글자 조각 줄
def glyphs(d, S):
    H = S / 4; rr = random.Random(3)
    for k in range(22):
        x = S * (k / 22) + rr.uniform(0, S * .01); y = H * rr.uniform(.25, .55)
        for _ in range(2):
            d.line((x + rr.uniform(0, S * .03), y + rr.uniform(0, H * .3), x + rr.uniform(0, S * .03), y + rr.uniform(0, H * .3)), fill=(255, 255, 255, 255), width=int(H * .06))
big = Image.new('RGBA', (1024, 256), (0, 0, 0, 0)); glyphs(ImageDraw.Draw(big), 1024)
gl_ = big.resize((512, 128), Image.LANCZOS)
save('glyph-green', tinted_alpha(Image.alpha_composite(gl_.filter(ImageFilter.GaussianBlur(2)), gl_), (110, 200, 90), (240, 255, 210)), blend='add', max_side=512)

(OUT / 'manifest.json').write_text(json.dumps(manifest, indent=1, ensure_ascii=False))
print('done', len(manifest))
