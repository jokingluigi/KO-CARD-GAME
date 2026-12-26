"""이펙트 '기본 재료'를 새로 그린다 (2026-12-27).

전에는 불꽃이 전부 네모난 별(✦) 하나, 발톱은 단색 막대, 빛줄기는 하얀 마름모여서 어떤 연출이든 스티커처럼 보였다.
색은 그대로 두고 모양·결만 실제 재질처럼 바꾼다. 전부 수식으로 그린 자체 제작 그림(외부 소재 없음).
쓰는 법: python3 scripts/build-vfx-materials.py <vfx 폴더>   (build-vfx-relief.py 다음에 실행)
"""
import json, sys
import cv2, numpy as np
from PIL import Image

OUT = sys.argv[1].rstrip('/') + '/'
M = json.load(open(OUT + 'manifest.json'))
INK = {'ember': (255, 128, 40), 'gold': (244, 196, 104), 'steel': (150, 208, 232), 'crimson': (226, 34, 30), 'blood': (170, 14, 18), 'green': (126, 226, 84), 'mint': (120, 240, 208),
       'neon': (255, 84, 206), 'violet': (156, 92, 255), 'pale': (238, 228, 206), 'cyan': (84, 214, 246)}
HOT = {'ember': (255, 238, 190), 'gold': (255, 250, 226), 'steel': (250, 255, 255), 'crimson': (255, 176, 140), 'blood': (255, 120, 96), 'green': (236, 255, 206), 'mint': (244, 255, 250),
       'neon': (255, 226, 250), 'violet': (238, 220, 255), 'pale': (255, 254, 248), 'cyan': (240, 254, 255)}


def grid(h, w):
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    return (x + .5) / w * 2 - 1, (y + .5) / h * 2 - 1


def smooth(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def noise(h, w, sx, sy, seed, octaves=4):
    r = np.random.default_rng(seed); out = np.zeros((h, w), np.float32); amp = 1.; total = 0.
    for _ in range(octaves):
        g = r.random((max(2, int(sy)) + 1, max(2, int(sx)) + 1)).astype(np.float32)
        out += amp * cv2.resize(g, (w, h), interpolation=cv2.INTER_CUBIC); total += amp; amp *= .5; sx *= 2; sy *= 2
    return np.clip(out / total, 0, 1)


def tint(I, name, knee=.55):
    """밝기 → 색: 어두우면 재질 색, 뜨거운 가운데만 흰빛"""
    I = np.clip(I, 0, 1); k = smooth(knee, 1, I)[..., None]
    rgb = np.array(INK[name], np.float32) * (1 - k) + np.array(HOT[name], np.float32) * k
    return np.dstack([rgb, I[..., None] * 255]).clip(0, 255).astype(np.uint8)


def save(name, frames, blend='add', cols=None):
    cols = cols or len(frames); rows = -(-len(frames) // cols); h, w = frames[0].shape[:2]
    sheet = np.zeros((h * rows, w * cols, 4), np.uint8)
    for i, f in enumerate(frames): sheet[i // cols * h:(i // cols + 1) * h, i % cols * w:(i % cols + 1) * w] = f
    Image.fromarray(sheet, 'RGBA').save(OUT + f'{name}.webp', quality=92, method=6)
    M[name] = {**M.get(name, {}), 'file': f'{name}.webp', 'cols': cols, 'rows': rows, 'frames': len(frames), 'blend': blend}


def load(name): return np.array(Image.open(OUT + M[name]['file']).convert('RGBA'))


# ── 불꽃 조각: 재질마다 다른 모양. 위쪽이 날아가는 방향(머리), 아래가 꼬리 ──
S = 128
x, y = grid(S, S)


def comet(head_y, head, tail, width, wob=0., seed=0):
    cx = wob * np.sin((y + 1) * 5 + seed) * smooth(-.4, 1, y)
    t = np.clip((y - head_y) / tail, 0, 1); body = np.where(y >= head_y, 1 - t, 0) ** 1.5
    w = width * (1 - t) ** .8 + .012
    I = np.exp(-((x - cx) / w) ** 2) * body
    return np.maximum(I, np.exp(-((x - cx) ** 2 + ((y - head_y) * .85) ** 2) / head ** 2))


def fragments(seed, n, spread=.12):
    r = np.random.default_rng(seed); I = np.zeros_like(x)
    for _ in range(n):
        px, py, s = r.normal(0, spread), r.uniform(.15, .92), r.uniform(.022, .05)
        I = np.maximum(I, np.exp(-((x - px) ** 2 + ((y - py) * .6) ** 2) / s ** 2) * r.uniform(.45, .95))
    return I


edge = (1 - smooth(.86, 1, np.abs(x))) * (1 - smooth(.9, 1, np.abs(y)))
save('spark-ember', [tint(np.maximum(comet(-.52, .17, 1.35, .15, .05, 1), fragments(3, 5)) * edge, 'ember')])           # 불티: 뜨거운 머리 + 부스러기 꼬리
save('spark-gold', [tint(comet(-.6, .12, 1.45, .085) * edge, 'gold', .5)])                                            # 금가루: 가늘고 길게
save('spark-steel', [tint(np.clip(np.exp(-(x / (.075 * np.clip(1 - np.abs(y), 0, 1) ** .7 + .004)) ** 2) * (1 - np.abs(y)) ** .35, 0, 1) * edge, 'steel', .45)])   # 쇳불꽃: 양끝이 뾰족한 바늘
yy = (y + .8) / 1.45; w = .27 * np.sqrt(np.clip(np.sin(np.clip(1 - yy, 0, 1) ** 1.9 * np.pi * .98), 0, 1))
body = (1 - smooth(w - .05, w + .02, np.abs(x))) * (yy > 0) * (yy < 1)
save('spark-crimson', [tint(np.clip(body * (.62 + .25 * smooth(.6, 0, yy)) + np.exp(-((x + .07) ** 2 + (y + .42) ** 2) / .055 ** 2) * .5 * body, 0, 1) * edge, 'crimson', .82)])   # 핏방울: 물방울 모양 + 작은 광
save('spark-green', [tint(np.maximum(comet(-.35, .24, 1.2, .15, .2, 2) * .9, 0) * edge, 'green', .7)])                 # 도깨비불: 꼬리가 휘는 넋
save('spark-mint', [tint((np.exp(-((np.hypot(x, y * .9) - .4) / .06) ** 2) * (.5 + .5 * smooth(.6, -.6, x + y)) + np.exp(-((x + .16) ** 2 + (y + .18) ** 2) / .07 ** 2)) * edge, 'mint', .7)])   # 비눗방울
bar = (1 - smooth(.09, .13, np.abs(x))) * (1 - smooth(.5, .55, np.abs(y)))
save('spark-neon', [tint(np.clip(bar * .95 + np.exp(-(np.maximum(np.abs(x) - .08, 0) ** 2 + np.maximum(np.abs(y) - .5, 0) ** 2) / .16 ** 2) * .42, 0, 1) * edge, 'neon', .7)])   # 네온 조각: 짧은 막대
frames = []
for i, c in enumerate([(255, 88, 80), (255, 172, 60), (250, 226, 90), (110, 232, 124), (92, 196, 255), (182, 124, 255)]):
    INK['_'] = c; HOT['_'] = tuple(int(v + (255 - v) * .8) for v in c)
    dots = np.maximum.reduce([np.exp(-(x ** 2 + (y - p) ** 2) / s ** 2) * a for p, s, a in ((.18, .13, .75), (.5, .1, .5), (.76, .07, .32))])
    frames.append(tint(np.maximum(np.exp(-(x ** 2 + (y + .38) ** 2) / .3 ** 2), dots) * edge, '_', .6))
save('spark-rainbow', frames)                                                                                          # 폭죽 불씨: 둥근 불씨 + 점점이 꼬리


# ── 발톱·베기 자국: 뜨거운 칼날 쪽 + 갈라진 결 ──
def claw(name, seed):
    h, w = 116, 1132; u, v = grid(h, w); p = (u + 1) / 2
    v = v + .16 * (1 - (2 * p - 1) ** 2) - .08                                        # 살짝 휜 호
    prof = .9 * np.clip(np.sin(np.clip(p, 0, 1) ** .72 * np.pi), 0, 1) ** .85
    d = (v + prof * .5) / np.maximum(prof, .004)                                      # 0 = 날 쪽, 1 = 등 쪽
    grain = noise(h, w, 5, 22, seed, 3)
    a = smooth(-.06, .05, d) * (1 - smooth(.25, 1., d + (grain - .5) * 1.1 + smooth(.55, 1, p) * .35))
    I = a * (.5 + .9 * np.exp(-((d - .1) / .13) ** 2)) * smooth(0, .05, p) * (1 - smooth(.93, 1, p))
    save(name, [tint(I, {'claw-ember': 'ember', 'claw-crimson': 'crimson', 'claw-neon': 'cyan'}[name], .72)])


for i, n in enumerate(['claw-ember', 'claw-crimson', 'claw-neon']): claw(n, 11 + i)

# ── 바람 줄기: 가는 심 + 옅게 풀리는 결 ──
h, w = 128, 1024; u, v = grid(h, w); I = np.zeros_like(u); r = np.random.default_rng(4)
for k in range(7):
    c, l, a, t = (0, 1, 1, .035) if k == 0 else (r.uniform(-.5, .5), r.uniform(.35, .8), r.uniform(.12, .38), r.uniform(.02, .06))
    o = 0 if k == 0 else r.uniform(-.3, .3)
    env = np.clip(1 - ((u - o) / l) ** 2, 0, 1) ** 1.6
    I = np.maximum(I, a * env * np.exp(-((v - c * env) / (t + .05 * env * (k == 0))) ** 2))
save('streak-pale', [tint(I + .16 * np.clip(1 - u ** 2, 0, 1) ** 2 * np.exp(-(v / .4) ** 2), 'pale', .7)])


# ── 번개: 갈라지는 가지 + 매 장면 모양이 바뀜(깜빡임) ──
def lightning(w, h, seed, thick, branch):
    r = np.random.default_rng(seed); core = np.zeros((h, w), np.float32)

    def path(p0, p1, rough):
        pts = [np.array(p0, float), np.array(p1, float)]
        while len(pts) < 48:
            nxt = [pts[0]]
            for a, b in zip(pts, pts[1:]):
                d = b - a; m = (a + b) / 2 + np.array([-d[1], d[0]]) * r.normal(0, rough) ; nxt += [m, b]
            pts = nxt
        return pts

    def tame(pts, lim):
        """칸 밖으로 나가지 않게 좌우 폭을 줄임"""
        m = max(abs(q[0] - w / 2) for q in pts); f = min(1, lim * w / max(m, 1e-3))
        return [np.array((w / 2 + (q[0] - w / 2) * f, q[1])) for q in pts]

    def draw(pts, t0, t1, a):
        n = len(pts) - 1
        for i in range(n):
            t = t0 + (t1 - t0) * i / n; p, q = pts[i] * 16, pts[i + 1] * 16
            cv2.line(core, tuple(int(v) for v in p), tuple(int(v) for v in q), float(a * (1 - .5 * i / n * (t1 < t0))), max(1, int(round(t))), cv2.LINE_AA, 4)

    main = path((w * .5, -4), (w * r.uniform(.42, .58), h + 4), .16); main = tame(main, .27)
    for _ in range(branch):
        i = r.integers(6, len(main) * 3 // 4); s = main[i]; side = r.choice([-1, 1])
        draw(path(s, (np.clip(s[0] + side * w * r.uniform(.2, .42), 5, w - 5), min(h, s[1] + h * r.uniform(.08, .2))), .2), thick * .5, 1, .6)
    draw(main, thick, thick, 1.)
    core = np.clip(core, 0, 1)
    glow = cv2.GaussianBlur(core, (0, 0), w * .035) * 1.5 + cv2.GaussianBlur(core, (0, 0), w * .11) * 1.3
    I = np.clip(core + glow * .6, 0, 1); q = np.abs(np.linspace(-1, 1, w))[None]
    return I * (1 - smooth(.8, 1, q))


for name, c, sz, th, br in (('bolt-pale', 'steel', (192, 768), 7, 4), ('bolt-gold', 'gold', (192, 768), 7, 4), ('thunder-steel', 'cyan', (128, 1024), 3, 5), ('thunder-ember', 'ember', (128, 1024), 3, 5), ('thunder-blood', 'crimson', (128, 1024), 3, 6)):
    save(name, [tint(lightning(*sz, seed % 9999, th, br), c, .9 if name == 'thunder-blood' else .62) for seed in (sum(map(ord, name)) * 7 + k * 131 for k in range(4))])

# ── 빛기둥: 속에 결이 있는 부드러운 조명 ──
h, w = 512, 128; u, v = grid(h, w); rays = noise(h, w, 9, 1, 8, 2)
save('pillar-gold', [tint(np.exp(-(u / .5) ** 2) * (.35 + .75 * rays) * smooth(-1, -.45, v) * (1 - smooth(.35, 1, v)) * (1 - smooth(.8, 1, np.abs(u))), 'gold', .75)])
h, w = 256, 64; u, v = grid(h, w); t = (v + 1) / 2
save('rain-violet', [tint(np.exp(-(u / (.05 + .1 * t)) ** 2) * t ** 1.6 * (1 - smooth(.94, 1, t)) * .95, 'violet', .7)])


# ── 번쩍(총구·주먹·폭발): 들쭉날쭉한 불길. 색마다 갈래 수·모양이 다르다 ──
def flare(name, seed, n, squash=1., core=.17, rough=.5):
    s = 512; a, b = grid(s, s); b = b / squash; R = np.hypot(a, b); T = np.arctan2(b, a); r = np.random.default_rng(seed); I = np.zeros_like(R)
    base = r.uniform(0, 6.28)
    for k in range(n):
        ang = base + k / n * 6.283 + r.normal(0, .25); L = r.uniform(.6, .98) if k % 2 else r.uniform(.3, .6); wd = r.uniform(.07, .17)
        d = np.abs((T - ang + np.pi) % (2 * np.pi) - np.pi); t = np.clip(R / L, 0, 1)
        I = np.maximum(I, (1 - t) ** 1.4 * np.exp(-(d * R / (wd * (1 - t) ** .8 * R ** .35 + 1e-3)) ** 2))
    nz = noise(s, s, 9, 9, seed + 1); I *= 1 - rough + rough * 1.6 * nz
    I = np.maximum(I * .9, np.exp(-(R / core) ** 2)) + .28 * np.exp(-(R / .42) ** 2) * (.4 + nz)
    save(name, [tint(I * (1 - smooth(.82, 1, np.hypot(*grid(s, s)))), name.split('-')[1], .6)])


flare('flare-pale', 21, 13); flare('flare-gold', 22, 11, .8, .2); flare('flare-crimson', 23, 11, 1, .2, .75); flare('flare-cyan', 24, 4, .32, .15, .2)
flare('flare-green', 25, 10, 1, .22, .8); flare('flare-mint', 26, 9, 1, .24, .3); flare('flare-neon', 27, 4, .45, .16, .2)


# ── 솟는 줄기(만화 폭발 별 → 땅에서 뿜는 불길) ──
def jets(name, c, seed):
    s = 512; a, b = grid(s, s); r = np.random.default_rng(seed); I = np.zeros_like(a); oy = .82; nz = noise(s, s, 7, 7, seed + 5)
    for k in range(9):
        ang = -np.pi / 2 + (k - 4) / 4 * 1.05 + r.normal(0, .12); L = (1.66 - abs(k - 4) * .2) * r.choice([.45, .7, 1.]) * r.uniform(.85, 1); wd = r.uniform(.07, .15)
        dx, dy = a, b - oy; t = (dx * np.cos(ang) + dy * np.sin(ang)) / L; e = np.abs(-dx * np.sin(ang) + dy * np.cos(ang)) + (nz - .5) * .2 * np.clip(t, 0, 1)
        w_ = wd * np.clip(1 - t, 0, 1) ** .8 * np.clip(t * 6 + .4, 0, 1); I = np.maximum(I, (t > -.05) * (t < 1) * np.exp(-(e / (w_ + 1e-3)) ** 2) * (1 - np.clip(t, 0, 1) * .55))
    save(name, [tint(np.clip(I, 0, 1) * (1 - smooth(.86, 1, np.abs(a))) * (1 - smooth(.9, 1, np.abs(b))), c, .72)])


jets('spike-gold', 'gold', 31); jets('spike-blood', 'crimson', 32)

# ── 충격파: 자로 그린 원 → 굵기와 밝기가 고르지 않은 압력 고리 ──
for i, n in enumerate(['shock-blood', 'shock-gold', 'shock-pale', 'shock-steel', 'shock-violet']):
    s = 512; a, b = grid(s, s); R = np.hypot(a, b); T = np.arctan2(b, a); nz = noise(720, 2, 2, 9 + i * 3, 41 + i, 4)[:, 0]; nz = (nz + nz[::-1]) / 2
    q = nz[((T + np.pi) / (2 * np.pi) * 719).astype(int)]; hair = noise(s, s, 40, 40, 51 + i, 2)
    e = .86 + (q - .5) * .05; I = np.exp(-(np.maximum(R - e, 0) / .018) ** 2) * np.exp(-np.maximum(e - R, 0) / (.05 + .13 * q)) * (.35 + .9 * smooth(.3, .7, q)) * (.75 + .5 * hair)
    save(n, [tint(I, {'shock-blood': 'crimson'}.get(n, n.split('-')[1]), .8)])

# ── 짐승의 눈: 도형 → 홍채 결과 세로 동공 ──
h, w = 288, 512; u, v = grid(h, w); v = v * h / w; R = np.hypot(u, v); T = np.arctan2(v, u)
lid = .34 * np.clip(1 - (np.abs(u) / .86) ** 1.9, 0, 1) ** .9; m = 1 - smooth(lid - .03, lid + .012, np.abs(v + .03 * u)); r = np.random.default_rng(6)
iris = .5 + .5 * np.sin(T * 34 + 3 * np.sin(T * 7)); pupil = 1 - np.exp(-(u / (.055 * np.clip(1 - (v / .33) ** 2, 0, 1) ** .6 + 1e-3)) ** 4)
I = m * (.42 + .5 * np.exp(-((R - .2) / .13) ** 2) * (.6 + .4 * iris)) * pupil * (1 - .45 * smooth(.3, .85, np.abs(u))); I += cv2.GaussianBlur(m, (0, 0), 22) * .3 * (1 - m)
save('eye-gold', [tint(np.clip(I + m * np.exp(-((u + .13) ** 2 + (v + .1) ** 2) / .03 ** 2), 0, 1), 'gold', .85)])

# ── 너무 어둡던 그림 밝기 보정 ──
for n in [k for k in M if k.startswith('burst-')]:
    a = load(n).astype(np.float32); a[..., :3] = np.clip(a[..., :3] * 1.7, 0, 255)
    Image.fromarray(a.clip(0, 255).astype(np.uint8), 'RGBA').save(OUT + n + '.webp', quality=90, method=6)
a = load('rubble').astype(np.float32); a[..., :3] = np.clip(a[..., :3].mean(-1, keepdims=True) * np.array([2.35, 2.1, 1.85]) + 10, 0, 255); a[..., 3] = 255 * (a[..., 3] / 255) ** .7
Image.fromarray(a.astype(np.uint8), 'RGBA').save(OUT + 'rubble.webp', quality=90, method=6)
# 종이: 새하얀 A4 → 바랜 양피지
a = load('page-pale').astype(np.float32); u, v = grid(*a.shape[:2]); st = noise(*a.shape[:2], 30, 8, 77); a[..., :3] *= np.array([1, .93, .78]) * (.72 + .4 * st[..., None])
Image.fromarray(a.clip(0, 255).astype(np.uint8), 'RGBA').save(OUT + 'page-pale.webp', quality=92, method=6)

# ── 별: 빛 십자 → 게임 테두리와 같은 금장 별 ──
s = 1024; im = np.zeros((s, s, 4), np.uint8); c = s / 2; pt = [(c + np.cos(-np.pi / 2 + i * np.pi / 5) * (s * .44 if i % 2 == 0 else s * .19), c + np.sin(-np.pi / 2 + i * np.pi / 5) * (s * .44 if i % 2 == 0 else s * .19)) for i in range(10)]
cv2.polylines(im, [np.int32(pt)], True, (38, 22, 6, 255), 58, cv2.LINE_AA)
for i in range(10):
    a, b = np.array(pt[i]), np.array(pt[(i + 1) % 10]); m = (a + b) / 2 - c; lit = float(np.dot(m / np.hypot(*m), (-.55, -.83))) * .5 + (.22 if i % 2 else -.12)
    col = np.clip(np.array((214, 160, 66)) * (1 + .62 * lit) + max(0, lit) * 90, 0, 255); cv2.fillPoly(im, [np.int32([a, b, (c, c)])], tuple(int(v) for v in col) + (255,), cv2.LINE_AA)
cv2.polylines(im, [np.int32(pt)], True, (255, 232, 160, 255), 9, cv2.LINE_AA)
save('star-gold', [cv2.resize(im, (256, 256), interpolation=cv2.INTER_AREA)], 'normal')

# ── 튄 액체: 뭉친 덩어리 + 뻗은 줄기 + 방울, 젖은 광택 ──
def splat(seed, n, body=.2, drops=26):
    s = 256; r = np.random.default_rng(seed); a, b = grid(s, s); wob = noise(s, s, 6, 6, seed + 9, 3) - .5
    R = np.hypot(a, b); T = np.arctan2(b, a); F = np.exp(-(R / (body * (1 + wob * 1.3))) ** 2) * 1.6
    for k in range(n):
        t = k / n * 6.283 + r.normal(0, .3); L = r.uniform(.3, .72); bend = r.normal(0, .25)
        for q in np.linspace(.2, 1, 10): F += np.exp(-((a - np.cos(t + bend * q) * L * q) ** 2 + (b - np.sin(t + bend * q) * L * q) ** 2) / (.075 * (1 - q) ** 1.2 + .01) ** 2) * .7
    for _ in range(drops):
        t, d, z = r.uniform(0, 6.283), r.uniform(.4, .92), r.uniform(.012, .042) ; dx, dy = a - np.cos(t) * d, b - np.sin(t) * d
        u, v = dx * np.cos(t) + dy * np.sin(t), -dx * np.sin(t) + dy * np.cos(t); F += np.exp(-((u / (z * r.uniform(1, 2.4))) ** 2 + (v / z) ** 2)) * 1.2
    m = smooth(.42, .56, F).astype(np.float32); dist = cv2.distanceTransform((m > .5).astype(np.uint8), cv2.DIST_L2, 5); hgt = cv2.GaussianBlur(np.sqrt(np.minimum(dist, 26)), (0, 0), 1.6); gy, gx = np.gradient(hgt)
    return m, np.clip((gx * .55 + gy * .83) * 2.4, -1, 1), hgt / 5


ink, foam = [], []
for i in range(4):
    m, l, hg = splat(61 + i, 9 + i); g = smooth(.62, 1., l)[..., None] * .55; rim = (np.clip(l, 0, 1) * .55)[..., None]
    ink.append(np.dstack([np.array([13, 11, 14]) + rim * np.array([96, 78, 44]) + g * np.array([190, 172, 130]), m[..., None] * 240]).clip(0, 255).astype(np.uint8))
    m, l, hg = splat(81 + i, 8 + i, .13, 60); foam.append(tint(m * np.clip(.5 + l * .42, .1, 1), 'gold', .72))
juice = []
for i in range(4):
    m, l, hg = splat(101 + i, 8 + i, .2, 44); juice.append(np.dstack([np.array([188, 34, 18]) * (1 + .5 * l[..., None]) + smooth(.6, 1, l)[..., None] * np.array([70, 120, 90]), m[..., None] * 245]).clip(0, 255).astype(np.uint8))
save('juice-tomato', juice, 'normal', 2)
save('ink-splat', ink, 'normal', 2); save('foam-gold', foam, 'add', 2)

# ── 발바닥: 풍선 → 잉크 도장처럼 찍힌 자국 ──
a, b = grid(256, 256); pads = [(0, .3, .42, .33, 0), (-.56, -.12, .17, .24, -.45), (-.21, -.5, .175, .26, -.12), (.21, -.5, .175, .26, .12), (.56, -.12, .17, .24, .45)]
m = np.zeros_like(a)
for cx, cy, rx, ry, t in pads:
    dx, dy = a - cx, b - cy; u, v = dx * np.cos(t) + dy * np.sin(t), -dx * np.sin(t) + dy * np.cos(t); m = np.maximum(m, 1 - smooth(.9, 1.03, np.hypot(u / rx, v / ry) + (noise(256, 256, 24, 24, 71) - .5) * .12))
worn = .6 + .4 * smooth(.3, .5, noise(256, 256, 36, 36, 72, 3))
save('paw-mint', [np.dstack([np.array([126, 236, 206]) * np.clip(.82 + .2 * -b, .6, 1.1)[..., None], (m * worn * 235)[..., None]]).clip(0, 255).astype(np.uint8)], 'normal')

# ── 하트: 풍선 → 무대 네온 간판 ──
t = np.linspace(0, 2 * np.pi, 400); hx = 16 * np.sin(t) ** 3; hy = -(13 * np.cos(t) - 5 * np.cos(2 * t) - 2 * np.cos(3 * t) - np.cos(4 * t)); pts = np.int32(np.stack([hx, hy], 1) * 5.6 * 16 + np.array([128, 122]) * 16)
c = np.zeros((256, 256), np.float32); cv2.polylines(c, [pts], True, 1., 7, cv2.LINE_AA, 4); q = np.zeros_like(c); cv2.polylines(q, [np.int32((pts - np.array([128, 122]) * 16) * .74 + np.array([128, 122]) * 16)], True, .55, 3, cv2.LINE_AA, 4)
f = np.zeros((256, 256), np.uint8); cv2.fillPoly(f, [pts // 16], 255); I = np.maximum(c, q) + cv2.GaussianBlur(c, (0, 0), 7) * 1.1 + cv2.GaussianBlur(c, (0, 0), 20) * .9 + (f / 255.) * .1
save('heart-pink', [tint(np.clip(I, 0, 1), 'neon', .75)], 'add')

# 돌 파편(힘쓰는 카드용): 보라 흑요석 → 회갈색 바위
a = load('shards-obsidian').astype(np.float32); L = a[..., :3].max(-1, keepdims=True) / 255
a[..., :3] = np.clip((.24 + L ** .7 * 1.1) * np.array([172, 150, 124]) * (.75 + .5 * noise(*a.shape[:2], 60, 16, 91)[..., None]), 0, 255)
f = a.astype(np.uint8); w = f.shape[1] // M['shards-obsidian']['cols']; save('shards-stone', [f[:, i * w:(i + 1) * w] for i in range(M['shards-obsidian']['cols'])], 'normal')
# 조킹루이지 마법진: 떠다니는 삼각형 세 개 → 제대로 된 원진
a = load('rune-pale'); save('circle-violet', [tint(a[..., 3].astype(np.float32) / 255 * a[..., :3].max(-1) / 255, 'violet', .8)])

json.dump(M, open(OUT + 'manifest.json', 'w'), ensure_ascii=False, indent=1)
print('materials ok')
