#!/usr/bin/env python3
"""
납작한 단색 도형 그림(톱니·유리·뼈·금화…)에 입체감을 입힌다 (2026-12-26).
도형 가장자리에서의 거리로 높이를 만들고, 왼쪽 위 조명·반사광·가장자리 어둠을 계산해 다시 칠한다. 선물 상자 그림과 썰매 방울 소리도 여기서 만든다.

사용법: python3 scripts/build-vfx-relief.py <원본 vfx 폴더> <출력 vfx 폴더> [선물 상자 카드 그림.png]
두 번 덧칠하지 않도록 '원본 vfx 폴더'는 항상 build-signature-vfx.py가 막 만든 그림이어야 한다.
"""
import json
import sys
import wave
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

SRC, OUT = Path(sys.argv[1]), Path(sys.argv[2])
man = json.loads((OUT / 'manifest.json').read_text())
# 이름: (두께(짧은 변 대비), 반짝임, 재질 어둡게, 확대)
SHAPES = {
    'gear-steel': (.07, 1.1, .8, 2), 'glass-shard': (.10, 1.5, .55, 1), 'shards-obsidian': (.12, 1.5, 1.0, 1), 'bone-ivory': (.16, .5, .8, 2), 'coin-gold': (.09, 1.3, .85, 2),
    'crescent-pale': (.16, .8, 1., 1), 'heart-pink': (.26, 1.2, .9, 2), 'paw-mint': (.14, .9, .95, 2), 'chain-steel': (.02, 1.4, .8, 1), 'sword-gold': (.03, 1.3, .85, 1),
    'card-gold': (.03, .5, .9, 2), 'flag-crimson': (.05, .5, .9, 2), 'page-pale': (.03, .3, .9, 2), 'poster-wanted': (.03, .3, .9, 1),
}
TINT = {'paw-mint': (.5, 1, .86), 'heart-pink': (1, .55, .78), 'crescent-pale': (1, .97, .88)}
L = np.array([-.5, -.62, .6]); L /= np.linalg.norm(L)
Hv = L + np.array([0, 0, 1]); Hv /= np.linalg.norm(Hv)


def relief(rgb, a, depth, gloss, dark):
    h, w = a.shape
    solid = (a > .45).astype(np.uint8)
    pad = cv2.copyMakeBorder(solid, 2, 2, 2, 2, cv2.BORDER_CONSTANT, value=0)
    d = cv2.distanceTransform(pad, cv2.DIST_L2, 5)[2:-2, 2:-2]
    R = max(2., depth * min(h, w))
    t = np.clip(d / R, 0, 1)
    height = np.sqrt(np.clip(1 - (1 - t) ** 2, 0, 1)) * R
    height = cv2.GaussianBlur(height.astype(np.float32), (0, 0), max(.8, R * .12))
    # 원래 그림의 무늬도 살짝 패이게
    lum = cv2.GaussianBlur((rgb @ np.array([.3, .59, .11])).astype(np.float32), (0, 0), 1)
    height += lum * R * .18
    gx, gy = cv2.Sobel(height, cv2.CV_32F, 1, 0, ksize=3) / 8, cv2.Sobel(height, cv2.CV_32F, 0, 1, ksize=3) / 8
    nz = 1 / np.sqrt(gx * gx + gy * gy + 1)
    n = np.dstack([-gx * nz, -gy * nz, nz])
    diff = np.clip(n @ L, 0, 1)
    spec = np.clip(n @ Hv, 0, 1) ** 38
    rim = np.clip(n @ np.array([.7, .55, .2]), 0, 1) ** 3
    ao = .55 + .45 * np.clip(d / (R * .7), 0, 1)
    shade = (.3 + .95 * diff) * ao
    # 넓은 면에도 위→아래 빛 흐름
    yy = np.linspace(1.12, .8, h)[:, None]
    out = rgb * (shade * yy)[..., None] * dark * 1.25 + spec[..., None] * gloss * .75 + rgb * rim[..., None] * .35
    return np.clip(out, 0, 1)


for key, (depth, gloss, dark, up) in SHAPES.items():
    m = man[key]
    im = Image.open(SRC / m['file']).convert('RGBA')
    if up > 1 and max(im.width // m['cols'], im.height // m['rows']) <= 128:
        im = im.resize((im.width * up, im.height * up), Image.LANCZOS)
    A = np.asarray(im).astype(np.float32) / 255
    if key in TINT:
        A[..., :3] *= np.array(TINT[key], np.float32)
    fw, fh = im.width // m['cols'], im.height // m['rows']
    out = A.copy()
    for f in range(m['frames']):
        x, y = (f % m['cols']) * fw, (f // m['cols']) * fh
        c = A[y:y + fh, x:x + fw]
        if c[..., 3].max() < .3:
            continue
        a = c[..., 3]
        out[y:y + fh, x:x + fw, :3] = relief(c[..., :3], a, depth, gloss, dark)
    Image.fromarray((out * 255).astype(np.uint8), 'RGBA').save(OUT / m['file'], quality=88, method=6)
    m['blend'] = 'normal'

if len(sys.argv) > 3:
    # 대표님 '선물 상자' 카드 그림에서 바깥 검은 바탕만 걷어 낸다
    im = cv2.imread(sys.argv[3], cv2.IMREAD_COLOR)
    mask = np.zeros((im.shape[0] + 2, im.shape[1] + 2), np.uint8)
    for p in ((2, 2), (im.shape[1] - 3, 2), (2, im.shape[0] - 3), (im.shape[1] - 3, im.shape[0] - 3)):
        cv2.floodFill(im, mask, p, (0, 0, 0), (10,) * 3, (10,) * 3, cv2.FLOODFILL_MASK_ONLY | (255 << 8) | 4)
    a = 255 - mask[1:-1, 1:-1]
    # 그림의 검은 선은 바탕과 이어져 조각조각 떨어진다 → 틈을 메워 한 덩어리로 만든다
    body = (im.max(axis=2) > 40).astype(np.uint8)
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (31, 31))
    big = cv2.copyMakeBorder(body, 40, 40, 40, 40, cv2.BORDER_CONSTANT, value=0)
    big = cv2.dilate(cv2.morphologyEx(big, cv2.MORPH_CLOSE, k), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13)))[40:-40, 40:-40]
    a = np.where((big > 0), 255, 0).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats((a > 0).astype(np.uint8))
    x, y, w, h = st[1 + np.argmax(st[1:, 4])][:4]
    a = np.where(lab == 1 + np.argmax(st[1:, 4]), a, 0).astype(np.uint8)
    rgba = np.dstack([cv2.cvtColor(im, cv2.COLOR_BGR2RGB), a])[y:y + h, x:x + w]
    s = max(w, h) + 12
    sq = np.zeros((s, s, 4), np.uint8); sq[(s - h) // 2:(s - h) // 2 + h, (s - w) // 2:(s - w) // 2 + w] = rgba
    Image.fromarray(sq, 'RGBA').resize((256, 256), Image.LANCZOS).save(OUT / 'gift-box.webp', quality=90, method=6)
    man['gift-box'] = {'file': 'gift-box.webp', 'cols': 1, 'rows': 1, 'frames': 1, 'blend': 'normal'}
    print('gift', w, h)

# 핏빛 마법진: 예전 그림은 가장자리 점 네 개가 뭉툭한 타원으로 보였다 → 같은 구성(두 겹 원 + 네 방향 원 + 글자)을 또렷한 선으로 다시 그림
def magic_circle(S=1024):
    im = np.zeros((S, S), np.uint8); c = (S // 2, S // 2); AA = cv2.LINE_AA; R = S * .44
    for rad, w in ((R, 9), (R * .93, 4), (R * .72, 7), (R * .3, 5)):
        cv2.circle(im, c, int(rad), 255, w, AA)
    for off in (0, 45):
        pts = np.array([[c[0] + R * .72 * np.cos(np.radians(off + a)), c[1] + R * .72 * np.sin(np.radians(off + a))] for a in (0, 90, 180, 270)], np.int32)
        cv2.polylines(im, [pts], True, 255, 5, AA)
    g = np.random.default_rng(5)
    for i in range(28):
        a = 2 * np.pi * i / 28; base = np.array([np.cos(a), np.sin(a)]); side = np.array([-base[1], base[0]])
        P = [np.array(c) + base * R * (.825 + g.uniform(-.055, .055)) + side * R * g.uniform(-.045, .045) for _ in range(4)]
        for p, q in zip(P, P[1:]):
            cv2.line(im, tuple(p.astype(int)), tuple(q.astype(int)), 230, 6, AA)
    for a in (0, 90, 180, 270):
        p = (int(c[0] + R * .965 * np.cos(np.radians(a))), int(c[1] + R * .965 * np.sin(np.radians(a))))
        cv2.circle(im, p, int(R * .115), 0, -1, AA); cv2.circle(im, p, int(R * .115), 255, 7, AA); cv2.circle(im, p, int(R * .04), 255, -1, AA)
    return cv2.resize(im, (512, 512), interpolation=cv2.INTER_AREA)
m = magic_circle().astype(np.float32) / 255
glow = cv2.GaussianBlur(m, (0, 0), 5) * .5
k = np.clip(m + glow, 0, 1)
rgb = np.array([190, 22, 26]) * (1 - m[..., None]) + np.array([236, 84, 64]) * m[..., None]
Image.fromarray(np.dstack([rgb, k * 255]).astype(np.uint8), 'RGBA').save(OUT / 'circle-crimson.webp', quality=90, method=6)

# 썰매 방울: '띵' 하는 한 음이 아니라, 작은 방울 여럿이 엇갈려 '찰랑' 흔들리는 짧은 소리(순수 합성)
sr = 44100; rng = np.random.default_rng(12); N = int(sr * .42); y = np.zeros(N)
for start, amp in ((0, 1.), (.07, .55), (.135, .7)):
    for _ in range(9):
        s = int((start + rng.uniform(0, .025)) * sr); t = np.arange(N - s) / sr; f = rng.uniform(5200, 9800)
        y[s:] += amp * rng.uniform(.4, 1) * np.sin(6.2832 * f * t + rng.uniform(0, 6)) * np.exp(-t * rng.uniform(38, 70))
noise = np.diff(rng.normal(0, 1, N + 1)); env = sum(a * (np.arange(N) / sr >= s) * np.exp(-np.maximum(0, np.arange(N) / sr - s) * 55) for s, a in ((0, 1), (.07, .5), (.135, .7)))
y += noise * env * 1.1
y = np.convolve(y, np.ones(3) / 3, 'same'); y *= np.minimum(1, np.arange(N) / 60) * np.minimum(1, (N - np.arange(N)) / 2000); y /= np.abs(y).max() * 1.35
with wave.open(str(OUT.parent / 'ko-synth' / 'sleigh-bell.wav'), 'wb') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes((y * 32767).astype(np.int16).tobytes())
# 칸 끝에 닿아 칼로 자른 듯 보이는 그림: 닿은 쪽만 서서히 사라지게(번개·사슬·가시·조명 등)
WHOLE = ('card', 'page', 'poster', 'flag', 'gift')
for key, m in man.items():
    if key.startswith(WHOLE):
        continue
    im = Image.open(OUT / m['file']).convert('RGBA'); A = np.asarray(im).astype(np.float32); add = m['blend'] == 'add'
    v = A[..., 3] if not add else A[..., :3].max(-1) * A[..., 3] / 255
    fw, fh = im.width // m['cols'], im.height // m['rows']; hit = 0
    for f in range(m['frames']):
        x, y = (f % m['cols']) * fw, (f // m['cols']) * fh
        c = v[y:y + fh, x:x + fw]; k = np.ones((fh, fw), np.float32)
        for side, edge in (('t', c[:2].max(0)), ('b', c[-2:].max(0)), ('l', c[:, :2].max(1)), ('r', c[:, -2:].max(1))):
            if (edge > 34).mean() < .012:
                continue
            hit += 1; n = fh if side in 'tb' else fw; w = max(4, int(n * (.2 if key.startswith(('bolt', 'thunder', 'chain', 'spot')) else .13)))
            r = np.ones(n, np.float32); t = np.linspace(0, 1, w); r[:w] = t * t * (3 - 2 * t)
            if side in 'br':
                r = r[::-1]
            k *= r[:, None] if side in 'tb' else r[None, :]
        A[y:y + fh, x:x + fw, 3] *= k
    if hit:
        print('끝 마감', key, f"{hit}면/{m['frames']}칸")
        Image.fromarray(A.clip(0, 255).astype(np.uint8), 'RGBA').save(OUT / m['file'], quality=90, method=6)

(OUT / 'manifest.json').write_text(json.dumps(man, indent=1, ensure_ascii=False))
