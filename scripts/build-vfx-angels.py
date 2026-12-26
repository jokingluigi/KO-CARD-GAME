"""천사 셋(카르자엘·리브·네브라) 전용 그림 (2026-12-27). 전부 직접 그린 자체 제작.
날개 = 어깨·팔꿈치·손목 뼈대에 깃털을 한 장씩 붙여 '접힘 → 활짝' 12장면. 같은 뼈대지만 재질(타는 재 · 책장 · 밤 깃털)이 다르다.
쓰는 법: python3 scripts/build-vfx-angels.py <vfx 폴더>   (여러 번 돌려도 됨)
"""
import json, sys
import cv2, numpy as np
from PIL import Image

OUT = sys.argv[1].rstrip('/') + '/'
M = json.load(open(OUT + 'manifest.json'))
FW, FH, SS, N = 416, 300, 2, 12


def save(name, frames, cols, blend):
    rows = -(-len(frames) // cols); h, w = frames[0].shape[:2]; sheet = np.zeros((h * rows, w * cols, 4), np.uint8)
    for i, f in enumerate(frames): sheet[i // cols * h:(i // cols + 1) * h, i % cols * w:(i % cols + 1) * w] = f
    Image.fromarray(sheet, 'RGBA').save(OUT + name + '.webp', quality=90, method=6)
    M[name] = {'file': name + '.webp', 'cols': cols, 'rows': rows, 'frames': len(frames), 'blend': blend}


def ease(t): t = np.clip(t, 0, 1); return 1 - (1 - t) ** 3
def lerp(a, b, t): return a + (b - a) * t
def mix(a, b, t): return np.array(a, float) * (1 - t) + np.array(b, float) * t


def feather(img, glow, p, ang, L, w, kind, seed, scale):
    r = np.random.default_rng(seed); K = 16; bend = -np.radians(9 if kind != 'page' else 3); pts, wid = [], []
    q = np.array(p, float)
    for i in range(K + 1):
        t = i / K; pts.append(q.copy()); a = np.radians(ang) + bend * t; q = q + np.array([np.cos(a), np.sin(a)]) * L / K
        wid.append(w * (min(1, t * 5 + .35) * (1 - max(0, (t - .72) / .28) ** 2.2 * .96) if kind != 'page' else 1 - .18 * t))
    pts = np.array(pts); tone = r.uniform(.8, 1.12); dirs = np.gradient(pts, axis=0); nrm = np.stack([-dirs[:, 1], dirs[:, 0]], 1); nrm /= np.linalg.norm(nrm, axis=1, keepdims=True) + 1e-9
    up, dn = pts + nrm * np.array(wid)[:, None] * .5, pts - nrm * np.array(wid)[:, None] * .5
    P = lambda v: np.int32(np.round((np.array([scale[0], scale[1]]) + v * np.array([scale[2], -scale[2]])) * 16))
    fp = lambda poly, c: cv2.fillPoly(img, [P(np.array(poly))], tuple(float(v) for v in c) + (255.,), cv2.LINE_AA, 4)
    ln = lambda im, a, b, c, th: cv2.line(im, tuple(int(v) for v in P(np.array(a))), tuple(int(v) for v in P(np.array(b))), c, th, cv2.LINE_AA, 4)
    out = np.concatenate([up, dn[::-1]]); shadow = np.concatenate([up, dn[::-1]]) + np.array([.006, -.012]); fp(shadow, (6, 4, 6) if kind != 'page' else (70, 52, 34))
    for i in range(K):
        t = i / K
        if kind == 'ash': c = mix((34, 13, 10), (74, 20, 10), t) if t < .66 else mix((74, 20, 10), (255, 120, 32), ((t - .66) / .34) ** 1.5)
        elif kind == 'night': c = mix((30, 19, 44), (92, 58, 142), t ** 1.4)
        else: c = mix((206, 186, 142), (246, 234, 202), .35 + .65 * t)
        for a_, b_, k in ((up, pts, 1.12), (pts, dn, .8)): fp([a_[i], a_[i + 1], b_[i + 1], b_[i]], np.clip(np.array(c) * tone * k, 0, 255))
    if kind == 'page':
        for i in range(2, K - 1, 1):
            if r.random() < .86: s, e = r.uniform(.12, .22), r.uniform(.62, .9); ln(img, up[i] * (1 - s) + dn[i] * s, up[i] * (1 - e) + dn[i] * e, (112, 82, 50, 255), 1)
        for e in (up, dn): cv2.polylines(img, [P(e)], False, (255, 248, 226, 255), 1, cv2.LINE_AA, 4)
        cv2.polylines(glow, [P(dn)], False, 150., 2, cv2.LINE_AA, 4)
        return
    for i in range(1, K):   # 깃가지
        for e, sgn in ((up, 1), (dn, -1)):
            j = min(K, i + 2); col = {'ash': (120, 40, 18, 255), 'night': (120, 88, 176, 255)}[kind] if r.random() < .6 else (12, 7, 10, 255); ln(img, pts[i], pts[i] * .1 + e[j] * .9, col, 1)
    cv2.polylines(img, [P(pts[:-2])], False, {'ash': (196, 84, 34, 255), 'night': (178, 146, 236, 255)}[kind], 1, cv2.LINE_AA, 4)
    cv2.polylines(img, [P(up[2:])], False, {'ash': (232, 112, 40, 255), 'night': (204, 176, 255, 255)}[kind], 1, cv2.LINE_AA, 4)
    cv2.polylines(glow, [P(up[K // 3:])], False, 235. if kind == 'ash' else 130., 3, cv2.LINE_AA, 4)
    if kind == 'ash':
        cv2.polylines(glow, [P(pts[-4:])], False, 255., 5, cv2.LINE_AA, 4)
        for _ in range(2): i = r.integers(3, K - 3); ln(img, pts[i] * .5 + up[i] * .5, pts[i + 2] * .6 + dn[i + 2] * .4, (255, 176, 84, 255), 2); ln(glow, pts[i], pts[i + 2], 220., 2)


def wing(kind, o):
    w, h = FW * SS // 2, FH * SS; img = np.zeros((h, w, 4), np.float32); glow = np.zeros((h, w), np.float32); sc = (0., h * .7, w * .68)
    A1, A2, SEC, TOP = {'ash': (68, 46, .56, 74), 'night': (62, 10, .82, 40), 'page': (56, 30, .62, 62)}[kind]; a1, a2 = lerp(104, A1, ease(o * 1.25)), lerp(-62, A2, ease(o * 1.1)); S = np.array([.35, -.04]); L1, L2 = .3, .36
    d = lambda a: np.array([np.cos(np.radians(a)), np.sin(np.radians(a))]); E = S + d(a1) * L1; Wr = E + d(a2) * L2
    # 뼈대를 따라가는 부드러운 앞깃 선(0 = 손목, 1 = 어깨)
    C1 = E + (E - (S + Wr) / 2) * .35
    arm = lambda f: Wr * (1 - f) ** 2 + 2 * C1 * f * (1 - f) + S * f ** 2
    jobs = []
    for i in range(9): f = i / 8; jobs.append((arm(f * .12), lerp(-84 + f * 4, lerp(TOP, -40, f), ease(o * 1.35 - (1 - f) * .3)), lerp(.38, lerp(.52, .6, np.sin(f * 2.4)), ease(o * 1.2)), .088, i))
    for i in range(13): f = i / 12; jobs.append((arm(.1 + f * .9), lerp(-86, lerp(-46, -88, f ** .8), ease(o * 1.2)), lerp(.34, lerp(SEC, SEC * .55, f), ease(o)), .09, 20 + i))
    for row, (n, l, wd, off) in enumerate(((14, .27, .078, .0), (13, .16, .066, .0), (15, .075, .05, .018))):
        for i in range(n): f = i / (n - 1); jobs.append((arm(f) + np.array([0, off]), lerp(-86, lerp(24, -92, f ** .7) + (12 if row == 2 else 0), ease(o * 1.2)), l * (1.1 - .3 * f), wd, 40 + row * 20 + i))
    for p, a, L, wd, sd in jobs: feather(img, glow, p, a, L, wd * (1.18 if kind == 'page' else 1), kind, sd, sc)
    img = cv2.resize(img, (FW // 2, FH), interpolation=cv2.INTER_AREA); glow = cv2.resize(glow, (FW // 2, FH), interpolation=cv2.INTER_AREA)
    a = img[..., 3:] / 255; rgb = img[..., :3] / np.maximum(a, 1e-3); gc = {'ash': (255, 104, 24), 'night': (140, 92, 240), 'page': (196, 214, 255)}[kind]
    g = np.clip((cv2.GaussianBlur(glow, (0, 0), 3) * .9 + cv2.GaussianBlur(glow, (0, 0), 9) * 1.1) / 255 * {'ash': .72, 'night': .7, 'page': .6}[kind], 0, 1)[..., None]
    A = a + (1 - a) * g; C = (rgb * a + np.array(gc) * g * (1 - a)) / np.maximum(A, 1e-3); C = C + np.array(gc) * g * .28 * a
    r = np.dstack([C, A * 255]).clip(0, 255).astype(np.uint8); r[-3:, :, 3] = 0; r[:3, :, 3] = 0; r[:, -3:, 3] = 0
    return np.concatenate([r[:, ::-1], r], 1)


for kind in ('ash', 'night', 'page'): save('wing-' + kind, [wing(kind, i / (N - 1)) for i in range(N)], 4, 'normal')

# ── 펼친 책: 위에서 비스듬히 내려다본 두꺼운 마법서 ──
w, h = 1280, 640; im = np.zeros((h, w, 4), np.float32); cx = w / 2; r = np.random.default_rng(3)
def curve(side, y0, lift, n=40):
    t = np.linspace(0, 1, n); return np.stack([cx + side * t * w * (.42 + .05 * (y0 > h / 2)), y0 - np.sin(np.clip(t * 1.25, 0, 1) * np.pi) * lift + t * 16], 1)
fill = lambda p, c: cv2.fillPoly(im, [np.int32(np.round(p * 16))], tuple(float(v) for v in c) + (255.,), cv2.LINE_AA, 4)
for s in (-1, 1):
    t, b = curve(s, 150, 40), curve(s, 520, 62); cov = np.concatenate([t + [s * 14, -10], (b + [s * 26, 40])[::-1]]); fill(cov, (62, 34, 22)); cv2.polylines(im, [np.int32(np.round(cov * 16))], True, (214, 168, 84, 255), 7, cv2.LINE_AA, 4)
    for k in range(9, 0, -1): fill(np.concatenate([t + [s * k * .9, k * 1.6], (b + [s * k * 1.4, k * 3.2])[::-1]]), (188 + (k % 2) * 34, 168 + (k % 2) * 30, 124 + (k % 2) * 26))
    for i in range(39):
        q = i / 39; l = .7 + .34 * np.sin(min(1, q * 1.7) * np.pi / 2) ** 2; fill(np.array([t[i], t[i + 1], b[i + 1], b[i]]), np.clip(np.array((240, 226, 188)) * l, 0, 255))
    for row in range(11):
        v = .1 + row * .075
        if row == 0 and s < 0: continue
        i = 5
        while i < 35:
            n = int(r.integers(1, 5)); e = min(35, i + n); seg = np.array([t[j] * (1 - v) + b[j] * v for j in range(i, e + 1)]); cv2.polylines(im, [np.int32(np.round(seg * 16))], False, (96, 66, 38, 255), 5, cv2.LINE_AA, 4); i = e + 1
c0 = np.array([t[18] * .45 + b[18] * .55]); im = cv2.resize(im, (640, 320), interpolation=cv2.INTER_AREA)
a = im[..., 3:] / 255; save('tome-open', [np.dstack([im[..., :3] / np.maximum(a, 1e-3), im[..., 3]]).clip(0, 255).astype(np.uint8)], 1, 'normal')

# ── 떠오르는 글자 8자 ──
def neon(c, col, hot, k=1.):
    g = np.clip(c + cv2.GaussianBlur(c, (0, 0), 2.4 * k) * .9 + cv2.GaussianBlur(c, (0, 0), 7 * k) * .8, 0, 1); q = np.clip(c * 1.1 - .1, 0, 1)[..., None]
    return np.dstack([np.array(col) * (1 - q) + np.array(hot) * q, g * 255]).clip(0, 255).astype(np.uint8)
L = []
for i in range(8):
    r = np.random.default_rng(200 + i); c = np.zeros((96, 96), np.float32); g = [(x, y) for x in (30, 48, 66) for y in (20, 39, 57, 76)]
    cv2.line(c, (30 if i % 2 else 48, 18), (30 if i % 2 else 48, 78), 1., 5, cv2.LINE_AA)
    for _ in range(3): a_, b_ = r.choice(12, 2, replace=False); cv2.line(c, g[a_], g[b_], 1., 4, cv2.LINE_AA)
    L.append(neon(c, (150, 184, 255), (255, 250, 226)))
save('glyph-pale', L, 8, 'add')

# ── 기사 문장(낙인): 0 파괴 1 지식 2 어둠 ──
def crest(k):
    s = 512; c = np.zeros((s, s), np.float32); o = np.array([256, 256]); C = lambda r_, th: cv2.circle(c, (256, 256), r_, 1., th, cv2.LINE_AA); pl = lambda p, th, cl=False: cv2.polylines(c, [np.int32((np.array(p, float) + 256) * 16)], cl, 1., th, cv2.LINE_AA, 4)
    if k == 0:
        for i in range(12): a0 = i * 30 + 4; cv2.ellipse(c, (256, 256), (214, 214), 0, a0, a0 + (20 if i % 2 else 25), 1., 9, cv2.LINE_AA)
        pl([(-17, -120), (-17, 92), (0, 168), (17, 92), (17, -120)], 8); pl([(-62, -112), (62, -112)], 12); pl([(0, -112), (0, -176)], 11); pl([(0, -84), (0, 110)], 4)
        for m in (-1, 1):
            for j in range(4): pl([(m * 34, -66 + j * 34), (m * (150 - j * 22), -128 + j * 40), (m * (92 - j * 14), -66 + j * 42), (m * 34, -40 + j * 34)], 6)
    elif k == 1:
        C(214, 6); C(186, 3)
        for i in range(24): a_ = i * np.pi / 12; pl([(np.cos(a_) * 190, np.sin(a_) * 190), (np.cos(a_) * 210, np.sin(a_) * 210)], 4)
        for m in (-1, 1): pl([(0, 6), (m * 58, -22), (m * 128, -4), (m * 128, 92), (m * 58, 74), (0, 104), (0, 6)], 8); [pl([(m * 24, 28 + j * 20), (m * 104, 24 + j * 20)], 4) for j in range(3)]
        pl([(np.cos(-np.pi / 2 + i * np.pi / 4) * (70 if i % 2 == 0 else 20), -84 + np.sin(-np.pi / 2 + i * np.pi / 4) * (70 if i % 2 == 0 else 20)) for i in range(8)], 6, True)
    else:
        th = np.linspace(.42, 2 * np.pi - .42, 80); pl(np.stack([np.cos(th) * 206, np.sin(th) * 206], 1), 9); t2 = np.linspace(.62, 2 * np.pi - .62, 80); pl(np.stack([38 + np.cos(t2) * 164, np.sin(t2) * 164], 1), 6)
        pl([(-20, 120), (6, 20), (54, -124)], 8)
        for j in range(8): f = j / 8; bx, by = -12 + 60 * f, 92 - 200 * f; pl([(bx, by), (bx - 58 + 26 * f, by - 46)], 5); pl([(bx, by), (bx + 46 - 22 * f, by - 20)], 5)
    return cv2.resize(c, (256, 256), interpolation=cv2.INTER_AREA)
save('crest-knight', [neon(crest(0), (255, 96, 24), (255, 226, 160), 1.6), neon(crest(1), (140, 178, 255), (255, 252, 232), 1.6), neon(crest(2), (136, 78, 240), (234, 214, 255), 1.6)], 3, 'add')
json.dump(M, open(OUT + 'manifest.json', 'w'), ensure_ascii=False, indent=1)
print('angels ok')
