"""안드로이드 목소리: 사람의 연기는 그대로 두고, 같은 말을 하는 기계 소리를 한 겹 깔아 섞는다(해설자용).

기계 소리 = 음 높이를 계단처럼 딱딱 끊고(반음 단위) 숨소리를 뺀 같은 목소리(WORLD). amount 0.25 살짝 · 0.45 보통 · 0.7 많이
  python robot.py 넣을.wav 나올.wav [0.45]
"""
import sys
import numpy as np, pyworld, soundfile as sf
from scipy.signal import butter, sosfiltfilt


def robot(src, dst, amount=.45):
    y, sr = sf.read(src); y = (y if y.ndim == 1 else y.mean(1)).astype('f8'); y = y / (np.abs(y).max() + 1e-9) * .8
    f, t = pyworld.harvest(y, sr, f0_floor=90, f0_ceil=750, frame_period=5); f = pyworld.stonemask(y, f, t, sr); sp = pyworld.cheaptrick(y, f, t, sr); ap = pyworld.d4c(y, f, t, sr)
    v = f > 0; mid = np.median(f[v]); g = f.copy()
    # 높낮이를 절반으로 줄이고 두 반음 계단에 맞춘다. 한 계단은 적어도 60ms 머문다
    s = 12 * np.log2(f[v] / mid) * .55; g[v] = mid * 2 ** (np.round(s / 2) * 2 / 12)
    for i in range(12, len(g), 12):
        k = g[i - 12:i]; k = k[k > 0]
        if len(k): g[i - 12:i][g[i - 12:i] > 0] = np.median(k)
    m = pyworld.synthesize(g, sp, np.clip(ap * .25, 0, 1), sr, 5)[:len(y)]; m = np.pad(m, (0, len(y) - len(m)))
    d = int(.0065 * sr); m = m + .55 * np.pad(m, (d, 0))[:len(m)] - .3 * np.pad(m, (2 * d, 0))[:len(m)]   # 금속 통 같은 짧은 울림
    m = sosfiltfilt(butter(2, [280, 6800], 'band', fs=sr, output='sos'), m); rms = lambda x: np.sqrt((x ** 2).mean()) + 1e-9; m *= rms(y) / rms(m)
    z = np.cos(amount * np.pi / 2) * y + np.sin(amount * np.pi / 2) * m; sf.write(dst, z / np.abs(z).max() * .85, sr); return dst


if __name__ == '__main__': robot(sys.argv[1], sys.argv[2], float(sys.argv[3]) if len(sys.argv) > 3 else .45)
