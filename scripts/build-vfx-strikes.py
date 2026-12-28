#!/usr/bin/env python3
"""일반 공격용 타격 그림(직접 그림, 자체 제작 CC0): 칼자국·할퀸 자국·주먹 충격·찌르기·금 간 자국·그을음·서리.
카드 그림이 굵은 선의 만화체라서 번지는 빛이 아니라 '끝이 뾰족한 붓 터치 + 짙은 가장자리'로 그린다.
다시 실행해도 결과가 같다(난수 고정). 출력: artifacts/ko-game/public/vendor/vfx/*.webp + manifest.json"""
import json, os
import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(__file__), '..', 'artifacts/ko-game/public/vendor/vfx')
N = 256          # 한 칸
SS = 2           # 두 배로 그려 줄인다
S = N * SS
# [짙은 가장자리, 중간 색, 뜨거운 속]
PAL = {
    'steel': [(18, 30, 48), (150, 192, 226), (250, 253, 255)],
    'pale': [(38, 30, 22), (232, 214, 184), (255, 253, 246)],
    'gold': [(66, 34, 4), (240, 176, 62), (255, 246, 210)],
    'ember': [(74, 20, 2), (246, 116, 24), (255, 238, 184)],
    'crimson': [(40, 0, 6), (190, 16, 32), (255, 196, 184)],
    'violet': [(24, 6, 52), (138, 62, 226), (240, 220, 255)],
    'neon': [(52, 2, 44), (244, 52, 176), (255, 226, 250)],
    'green': [(8, 36, 10), (92, 196, 62), (236, 255, 206)],
    'ice': [(10, 38, 74), (112, 196, 246), (246, 254, 255)],
    'ink': [(250, 244, 232), (22, 18, 20), (6, 4, 6)],
    'dust': [(58, 46, 34), (176, 154, 122), (226, 208, 176)],
}
yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
X, Y = (xx + .5) / S * 2 - 1, (yy + .5) / S * 2 - 1


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def noise1(x, seed, n=256):
    g = np.random.default_rng(seed).random(n).astype(np.float32)
    i = np.floor(x).astype(int); f = x - i; f = f * f * (3 - 2 * f)
    return g[i % n] * (1 - f) + g[(i + 1) % n] * f


def noise2(x, y, seed, n=64):
    g = np.random.default_rng(seed).random((n, n)).astype(np.float32)
    ix, iy = np.floor(x).astype(int), np.floor(y).astype(int); fx, fy = x - ix, y - iy
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    a, b, c, d = g[iy % n, ix % n], g[iy % n, (ix + 1) % n], g[(iy + 1) % n, ix % n], g[(iy + 1) % n, (ix + 1) % n]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy


def fbm(x, y, seed, o=4):
    v = 0; w = .5; t = 0
    for k in range(o):
        v = v + noise2(x * 2 ** k, y * 2 ** k, seed + k) * w; t += w; w *= .5
    return v / t


def paint(rim, body, core, pal, alpha=1.):
    """rim/body/core: 0~1 덮는 정도 → RGBA(보통 덮기)"""
    d, m, h = [np.array(c, np.float32) / 255 for c in PAL[pal]]
    col = np.empty((S, S, 3), np.float32); col[:] = d
    col = col * (1 - body[..., None]) + m * body[..., None]
    col = col * (1 - core[..., None]) + h * core[..., None]
    a = np.clip(np.maximum(rim, np.maximum(body, core)), 0, 1) * alpha
    return np.dstack([col, a])


def over(a, b):
    aa, ba = a[..., 3:], b[..., 3:]
    o = ba + aa * (1 - ba)
    return np.dstack([(b[..., :3] * ba + a[..., :3] * aa * (1 - ba)) / np.maximum(o, 1e-5), o])


def stroke(u, v, half, head, tail, wear, seed, pal, streak=9.):
    """u: 진행 0~1, v: 가운데서 벗어난 거리(+ = 바깥날). half: 최대 두께. head/tail: 보이는 구간. wear: 닳아 갈라지는 정도"""
    span = np.clip((u - tail) / max(1e-3, head - tail), 0, 1)
    on = (u > tail) & (u < head)
    prof = np.power(np.clip(np.sin(np.pi * np.power(span, .72)), 0, 1), .9)       # 앞쪽이 두툼, 꼬리는 길게 가늘어짐
    w = half * prof + 1e-4
    q = v / w                                                                 # -1(안) ~ 1(바깥날)
    fiber = noise1((v / half + 2) * streak + noise1(u * 5, seed + 5) * 1.2, seed) * .7 + noise1((v / half + 2) * streak * 2.7, seed + 9) * .3
    fray = smooth(.2, 1., -q) * .75 + wear                                     # 안쪽(지나온 쪽)부터 갈라짐
    keep = smooth(fray - .14, fray + .1, fiber + .32 * smooth(-.2, .9, q))
    px = 2 / S
    body = on * smooth(1 + px / w, 1 - px / w, np.abs(q)) * keep
    rim = on * smooth(1.34, 1.2, np.abs(q)) * np.maximum(keep, .0) * (1 - wear * .8)
    # 날(바깥쪽)만 하얗게 타고 안쪽은 결이 진 짙은 색 → 유리관처럼 번들거리지 않게
    core = body * smooth(.05, .42, q + (fiber - .5) * .5) * smooth(1.02, .84, q)
    img = paint(rim * .9, body, core * (1 - wear * .55), pal)
    shade = smooth(.1, -.8, q) * (.35 + .4 * fiber) * body
    d = np.array(PAL[pal][0], np.float32) / 255
    img[..., :3] = img[..., :3] * (1 - shade[..., None]) + d * shade[..., None]
    return img


def arc(cx, cy, r, a0, a1):
    dx, dy = X - cx, Y - cy
    a = np.arctan2(dy, dx); a = np.where(a < a0 - .5, a + 2 * np.pi, a)
    return (a - a0) / (a1 - a0), np.hypot(dx, dy) - r


def cut(pal, seed=3, half=.135):
    """칼자국: 왼위 → 오른아래로 휘어 지나가는 초승달 한 줄. 8장"""
    u, v = arc(-.74, .74, 1.22, -np.pi / 2 - .1, .1)
    F = []
    for head, tail, wear, k in [(.42, -.02, 0, .8), (.86, .0, 0, 1.05), (1.04, .02, .02, 1.12), (1.04, .1, .12, .98), (1.03, .2, .26, .8), (1.02, .32, .42, .62), (1.01, .46, .58, .44), (1., .6, .74, .28)]:
        F.append(stroke(u, v, half * k, head, tail, wear, seed, pal))
    return F


def rake(pal, seed=11):
    """할퀸 자국 세 줄: 조금씩 늦게, 두께가 다르게. 8장"""
    F = []
    lines = [(-.36, .055, .0, .92), (0., .078, .05, 1.), (.36, .058, .1, .9)]
    c, s = np.cos(-1.02), np.sin(-1.02)
    for head, tail, wear, k in [(.4, 0, 0, .8), (.84, 0, 0, 1.), (1.05, .02, .02, 1.1), (1.05, .08, .1, 1.), (1.04, .18, .22, .85), (1.03, .3, .38, .66), (1.02, .44, .55, .46), (1., .58, .72, .3)]:
        img = np.zeros((S, S, 4), np.float32)
        for i, (off, h, lag, ln) in enumerate(lines):
            px, py = X * c - Y * s, X * s + Y * c                     # 비스듬한 축
            u = (px / ln + .92) / 1.84; v = py - off - .1 * np.cos(px * 1.5 + .2)
            img = over(img, stroke(u, v, h * k, max(.02, head - lag), tail, wear, seed + i * 7, pal, 5.))
        F.append(img)
    return F


def spiky(theta, seed, n, lo, hi):
    """뾰족뾰족한 별 모양 반지름"""
    r = np.random.default_rng(seed); ang = np.sort((np.arange(n) + r.random(n) * .7) / n * 2 * np.pi); tip = lo + (hi - lo) * np.power(r.random(n), .8)
    tip[r.integers(0, n, 3)] = hi
    out = np.zeros_like(theta)
    t = np.mod(theta, 2 * np.pi)
    for i in range(n):
        a, b = ang[i], ang[(i + 1) % n] + (2 * np.pi if i == n - 1 else 0)
        for sft in (0, 2 * np.pi):
            m = (t + sft >= a) & (t + sft < b); f = (t[m] + sft - a) / (b - a)
            valley = lo * .55
            tri = np.where(f < .5, tip[i] + (valley - tip[i]) * np.power(f * 2, .62), valley + (tip[(i + 1) % n] - valley) * (1 - np.power(2 - f * 2, .62)))
            out[m] = tri
    return out


def punch(pal, seed=21):
    """주먹 충격: 뾰족한 별이 터지고 속이 비며 조각으로 갈라진다. 8장"""
    th, rr = np.arctan2(Y, X), np.hypot(X, Y)
    F = []
    for i, (sc, hole, wear) in enumerate([(.5, 0, 0), (.86, 0, 0), (1., .0, .02), (1.03, .3, .1), (1.05, .5, .24), (1.06, .66, .42), (1.07, .78, .6), (1.08, .88, .78)]):
        edge = spiky(th, seed, 17, .42, .93) * sc
        q = rr / np.maximum(edge, 1e-3)
        fib = noise1((th + np.pi) * 13, seed + 3) * .65 + noise1((th + np.pi) * 31, seed + 4) * .35
        keep = smooth(wear - .12, wear + .08, fib) if wear else 1.
        inner = smooth(hole * (.82 + fib * .3) - .05, hole * (.82 + fib * .3) + .05, rr / sc) if hole else 1.
        px = .02
        body = smooth(.9 + px, .9 - px, q) * inner * keep
        rim = smooth(1.02, .97, q) * inner * keep
        mid = smooth(.66, .5, q) * inner * keep
        F.append(paint(rim, body, np.clip(mid + body * .12, 0, 1) * (1 - wear * .5), pal))
    return F


def pierce(pal, seed=31):
    """찌르기: 왼→오로 꿰뚫는 바늘 + 뚫고 나간 쪽으로 튀는 가시. 6장"""
    F = []
    r = np.random.default_rng(seed); thorns = [(r.uniform(-.62, .62), r.uniform(.4, .84), r.uniform(.026, .05)) for _ in range(9)]
    for head, tail, wear, k, out in [(.55, .0, 0, .9, 0), (1.02, .05, 0, 1.1, .7), (1.03, .18, .05, 1., 1.), (1.03, .4, .2, .7, 1.05), (1.02, .6, .42, .45, 1.08), (1., .78, .65, .25, 1.1)]:
        u = (X + .92) / 1.84
        img = stroke(u, Y, .1 * k, head, tail, wear, seed, pal, 4.)
        if out:
            for a, ln, w in thorns:
                c, s = np.cos(-a), np.sin(-a); dx, dy = X - .02, Y
                px, py = dx * c - dy * s, dx * s + dy * c
                img = over(img, stroke(px / (ln * out), py, w * (1.15 - wear), 1.0, max(-.02, wear * .9 - .1), wear * .6, seed + int(a * 50) + 60, pal, 3.))
        F.append(img)
    return F


def crack(seed, reach, rays, light, hole=0.):
    """금 간 자국 한 장: 짙은 틈 + 왼위 밝은 턱"""
    import cairo
    def lines(ctx, w, col, off):
        r = np.random.default_rng(seed)
        ctx.set_source_rgba(*col)
        ring = []
        for k in range(rays):
            a = k / rays * 2 * np.pi + r.uniform(-.25, .25); x, y, d = 0., 0., 0.; end = reach * r.uniform(.62, 1.); pts = [(0, 0)]
            while d < end:
                st = r.uniform(.09, .17); d += st; a += r.uniform(-.38, .38); x += np.cos(a) * st; y += np.sin(a) * st; pts.append((x, y))
                if r.random() < .42 and d < end * .8:
                    b = a + r.choice([-1, 1]) * r.uniform(.5, 1.1); l = r.uniform(.08, .22)
                    taper(ctx, [(x, y), (x + np.cos(b) * l, y + np.sin(b) * l)], w * .5, off)
            taper(ctx, pts, w, off); ring.append(pts[min(2, len(pts) - 1)])
        for i in range(rays):
            if r.random() < .72: taper(ctx, [ring[i], ring[(i + 1) % rays]], w * .45, off, True)
    def taper(ctx, pts, w, off, flat=False):
        n = len(pts)
        for i in range(n - 1):
            k0 = 1 if flat else 1 - i / n; k1 = 1 if flat else 1 - (i + 1) / n
            (x0, y0), (x1, y1) = pts[i], pts[i + 1]; L = np.hypot(x1 - x0, y1 - y0) or 1; nx, ny = -(y1 - y0) / L, (x1 - x0) / L
            ctx.move_to(x0 + nx * w * k0 + off, y0 + ny * w * k0 + off); ctx.line_to(x1 + nx * w * k1 + off, y1 + ny * w * k1 + off)
            ctx.line_to(x1 - nx * w * k1 + off, y1 - ny * w * k1 + off); ctx.line_to(x0 - nx * w * k0 + off, y0 - ny * w * k0 + off); ctx.close_path(); ctx.fill()
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, S, S); c = cairo.Context(s); c.translate(S / 2, S / 2); c.scale(S / 2, S / 2)
    lines(c, .026, (*light, .75), -.012); lines(c, .024, (.03, .02, .03, .96), 0)
    a = np.ndarray((S, S, 4), np.uint8, s.get_data()).astype(np.float32) / 255
    al = a[..., 3:]; img = np.dstack([a[..., 2::-1] / np.maximum(al, 1e-4), al])
    rr = np.hypot(X, Y)
    pit = np.dstack([np.full((S, S), .03), np.full((S, S), .02), np.full((S, S), .03), smooth(.5, 0, rr) * .5]).astype(np.float32)
    img = over(pit, img)
    if hole:
        th = np.arctan2(Y, X); e = hole * (1 + .16 * np.sin(th * 5 + 1) + .1 * np.sin(th * 9))
        h = np.dstack([np.full((S, S), .01)] * 3 + [smooth(e + .02, e - .02, rr)]).astype(np.float32)
        lip = np.dstack([np.full((S, S), light[0]), np.full((S, S), light[1]), np.full((S, S), light[2]), smooth(.03, .0, np.abs(rr - e - .02)) * .9]).astype(np.float32)
        img = over(over(img, lip), h)
    return img


def stain(kind, seed):
    """그을음·서리·독 얼룩: 가장자리가 살아 있는 자국 한 장"""
    rr = np.hypot(X, Y * .82); n = fbm(X * 3 + 7, Y * 3 + 7, seed, 5); fine = fbm(X * 11 + 3, Y * 11 + 9, seed + 20, 3)
    f = (1 - rr / .66) * 1.15 + (n - .5) * 1.3 - smooth(.62, .95, rr) * 1.2
    if kind == 'char':
        d = smooth(.02, .3, f); edge = smooth(.0, .1, f) * smooth(.3, .12, f)
        col = np.dstack([.05 + edge * (.98 + fine * .2), .03 + edge * (.36 + fine * .3), .02 + edge * .05]); a = np.clip(d * (.72 + fine * .25) + edge, 0, 1)
    elif kind == 'frost':
        rid = 1 - np.abs(fbm(X * 5 + 3, Y * 5 + 5, seed + 40, 4) * 2 - 1); v = smooth(.72, .97, rid) + fine * .35
        d = smooth(.0, .42, f); w = np.clip(v, 0, 1)
        col = np.dstack([.62 + .36 * w, .84 + .15 * w, np.full_like(w, 1.)]); a = d * (.34 + .58 * w)
    else:
        d = smooth(.0, .1, f); bub = smooth(.62, .7, fine); w = smooth(.12, .5, f) * .7 + bub * .5
        col = np.dstack([.07 + .42 * w, .24 + .52 * w, .05 + .12 * w]); a = d * (.8 + .2 * bub)
    return np.dstack([np.clip(col, 0, 1), np.clip(a, 0, 1)]).astype(np.float32)


def land(pal, seed):
    """카드가 내려앉을 때 옆으로 쓸려 나가는 바람·흙먼지(오른쪽 한 장, 왼쪽은 뒤집어 쓴다). 왼쪽 아래가 카드 모서리. 8장"""
    r = np.random.default_rng(seed)
    rays = [(a + r.uniform(-.03, .03), ln * r.uniform(.92, 1.08), w, r.uniform(0, .1)) for a, ln, w in [(-.02, 1.78, .042), (.05, 1.5, .058), (.13, 1.66, .034), (.21, 1.3, .06), (.33, 1.12, .036), (.46, .86, .048), (.66, .62, .03)]]
    F = []
    for i in range(8):
        t = (i + 1) / 8; img = np.zeros((S, S, 4), np.float32)
        for j, (a, ln, w, late) in enumerate(rays):
            k = np.clip((t - late) / (1 - late), 0, 1)
            if k <= 0: continue
            # 앞은 빨리 나가고 꼬리는 늦게 따라온다 → 길고 가는 바람결. 사라질 땐 짧아지지 않고 결대로 닳는다
            head = 1 - (1 - k) ** 3.2; tail = .8 * k ** 2.4
            dx, dy = X + .92, Y - .5
            c, s_ = np.cos(a), np.sin(a); px, py = dx * c - dy * s_, dx * s_ + dy * c
            bend = py + .13 * (px / ln) ** 2 * (1 if a > .1 else .3)
            img = over(img, stroke(px / ln, -bend, w * (1.15 - .5 * k), max(.03, head), tail, .04 + .72 * k ** 1.6, seed + j * 13, pal, 3.5))
        img[..., 3] *= .82
        F.append(img)
    return F


def save(name, frames, cols):
    rows = -(-len(frames) // cols)
    A = np.zeros((rows * N, cols * N, 4), np.float32)
    # 칸 끝이 잘려 보이지 않게 3%를 비운다
    e = np.clip(np.minimum(np.minimum(xx, S - 1 - xx), np.minimum(yy, S - 1 - yy)) / (S * .03), 0, 1)
    for i, f in enumerate(frames):
        f = f.copy(); f[..., 3] *= e; p = np.dstack([f[..., :3] * f[..., 3:], f[..., 3]])
        p = p.reshape(N, SS, N, SS, 4).mean((1, 3)); r, c = divmod(i, cols)
        A[r * N:(r + 1) * N, c * N:(c + 1) * N] = np.dstack([p[..., :3] / np.maximum(p[..., 3:], 1e-4), p[..., 3]])
    im = Image.fromarray((np.clip(A, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA'); path = os.path.join(OUT, name + '.webp')
    im.save(path, 'WEBP', quality=86, alpha_quality=92, method=6)
    man[name] = {'file': name + '.webp', 'cols': cols, 'rows': rows, 'frames': len(frames), 'blend': 'normal'}
    print(name, im.size, os.path.getsize(path) // 1024, 'KB')


def band(name, line, glow, seed):
    """턴 전환 띠: 마른 붓으로 한 번에 그은 먹 획 + 밑에 색 획 한 줄(1024x220). 양 끝은 붓털대로 갈라진다"""
    W, H = 1024, 220; k = 2
    y, x = np.mgrid[0:H * k, 0:W * k].astype(np.float32); u = x / (W * k); v = y / (H * k) * 2 - 1
    def brush(cv, half, lo, hi, sd, dry):
        mid = cv + .035 * np.sin(u * 5 + sd) + .02 * np.sin(u * 13 + sd * 2)
        q = (v - mid) / (half * (1 + .1 * np.sin(u * 7 + sd)))
        fib = noise1((q + 2) * 16 + noise1(u * 6, sd + 3) * .8, sd) * .6 + noise1((q + 2) * 47, sd + 7) * .4
        end = smooth(lo - .02, lo + dry * .7, u - fib * dry * .55) * (1 - smooth(hi - dry, hi + .02, u + fib * dry * .75))
        rough = noise1(u * 60, sd + 11) * .05
        return smooth(1.0, .95, np.abs(q) + rough) * end, q, fib
    ink, q, fib = brush(-.04, .66, .02, .99, seed, .2)
    col = np.zeros((H * k, W * k, 3), np.float32); col[:] = np.array([.045, .038, .034])
    col += (smooth(.1, -.9, q) * .05 * (.5 + fib))[..., None]
    a = ink * (.93 - .1 * fib)
    ln, q2, f2 = brush(.62, .085, .06, .97, seed + 40, .16)
    l = np.array(line, np.float32) / 255; h = np.array(glow, np.float32) / 255
    lc = l + (h - l) * smooth(.5, -.4, q2)[..., None]
    up, q3, f3 = brush(-.72, .035, .1, .9, seed + 80, .3)
    for m, c in ((up * .8, np.broadcast_to(l, col.shape)), (ln, lc)):
        na = m + a * (1 - m); col = (c * m[..., None] + col * (a * (1 - m))[..., None]) / np.maximum(na, 1e-4)[..., None]; a = na
    p = np.dstack([col * a[..., None], a]).reshape(H, k, W, k, 4).mean((1, 3)); out = np.dstack([p[..., :3] / np.maximum(p[..., 3:], 1e-4), p[..., 3]])
    path = os.path.join(OUT, '..', 'ui', name + '.webp'); os.makedirs(os.path.dirname(path), exist_ok=True)
    Image.fromarray((np.clip(out, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA').save(path, 'WEBP', quality=86, alpha_quality=90, method=6); print(name, os.path.getsize(path) // 1024, 'KB')


band('turn-mine', (214, 160, 62), (255, 236, 180), 5)
band('turn-foe', (150, 24, 30), (240, 110, 92), 9)
mp = os.path.join(OUT, 'manifest.json'); man = json.load(open(mp))
for i, p in enumerate(['steel', 'crimson', 'gold', 'ember', 'violet', 'neon', 'pale', 'ink']): save(f'cut-{p}', cut(p, 3 + i), 4)
for i, p in enumerate(['pale', 'crimson', 'violet', 'neon', 'gold', 'ink']): save(f'rake-{p}', rake(p, 11 + i * 3), 4)
for i, p in enumerate(['ember', 'pale', 'crimson', 'violet', 'green', 'ice', 'gold', 'ink']): save(f'punch-{p}', punch(p, 21 + i * 5), 4)
for i, p in enumerate(['steel', 'gold', 'crimson', 'violet']): save(f'pierce-{p}', pierce(p, 31 + i), 3)
save('land-dust', land('dust', 91), 4)
save('mark-dent', [crack(41, .86, 9, (.86, .78, .64)), crack(47, .9, 8, (.86, .78, .64))], 2)
save('mark-hole', [crack(52, .62, 7, (.95, .86, .7), .16), crack(57, .6, 6, (.95, .86, .7), .15)], 2)
save('mark-char', [stain('char', 61), stain('char', 67)], 2)
save('mark-frost', [stain('frost', 71), stain('frost', 77)], 2)
save('mark-acid', [stain('acid', 81), stain('acid', 87)], 2)
json.dump(man, open(mp, 'w'), ensure_ascii=False, indent=1)
