"""게임 대사처럼 힘 있게 들리게 하는 마무리(2027-01-02 대표님: "하스스톤 대사처럼 감정이 실리고 임팩트있고").
연기는 그대로 두고 ① 작은 소리와 큰 소리의 차이를 눌러 앞으로 나오게 ② 거친 배음을 섞고 ③ 몸통·또렷함을 올리고 ④ 짧은 돌방 울림을 넣는다.
undead=0~1 이면 한 옥타브 가까이 낮은 그르렁거림과 바람 새는 숨소리를 한 겹씩 깐다(라 칼라베라처럼 죽은 인물).
  python gamemix.py 넣을.wav 나올.mp3 [undead]
"""
import sys, subprocess
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfiltfilt, sosfilt, fftconvolve

band = lambda x, sr, lo, hi: sosfiltfilt(butter(2, [lo, min(hi, sr * .48)], 'band', fs=sr, output='sos'), x)
rms = lambda x: np.sqrt((x ** 2).mean()) + 1e-9


def room(y, sr, sec, wet, lo=250, hi=5200, seed=5):
    n = int(sec * sr); r = np.random.default_rng(seed); ir = r.standard_normal(n) * np.exp(-np.arange(n) / (sec * .22 * sr)); ir = band(ir, sr, lo, hi)
    for ms, g in ((7, .9), (13, .7), (21, .55), (34, .4)): ir[int(ms / 1000 * sr)] += g * np.abs(ir).max() * 1.2
    w = fftconvolve(np.pad(y, (0, n)), ir); return np.pad(y, (0, n)) + w[:len(y) + n] / rms(w) * rms(y) * wet


def undead_layers(y, sr, amount):
    import pyworld
    y = np.ascontiguousarray(y.astype('f8')); f, t = pyworld.harvest(y, sr, f0_floor=75, f0_ceil=750, frame_period=5); f = pyworld.stonemask(y, f, t, sr); sp = pyworld.cheaptrick(y, f, t, sr); ap = pyworld.d4c(y, f, t, sr); K = sp.shape[1]; k = np.arange(K)
    warp = lambda s, r: np.exp(np.stack([np.interp(k / r, k, np.log(row + 1e-16)) for row in s]))
    fit = lambda x: np.pad(x, (0, max(0, len(y) - len(x))))[:len(y)]
    r = np.random.default_rng(3); jit = np.convolve(r.standard_normal(len(f)), np.ones(3) / 3, 'same')
    low = fit(pyworld.synthesize(f * .6 * (1 + .03 * jit), np.ascontiguousarray(warp(sp, .86)), np.clip(ap * 1.3 + .05, 0, 1), sr, 5))   # 무덤 밑에서 같이 말하는 낮은 목소리
    rat = 1 + .55 * np.sign(np.sin(2 * np.pi * np.cumsum(38 + 6 * np.interp(np.arange(len(y)), np.arange(len(f)) * sr * .005, jit)) / sr)); rat = sosfilt(butter(1, 400, fs=sr, output='sos'), rat); low = low * rat   # 목에서 그르렁거리는 떨림
    breath = fit(pyworld.synthesize(f * 0, np.ascontiguousarray(warp(sp, 1.06)), np.ones_like(ap), sr, 5))   # 바람 새는 숨소리
    low = band(low, sr, 70, 3800); breath = band(breath, sr, 1200, 9000); d = lambda x, ms: np.pad(x, (int(ms / 1000 * sr), 0))[:len(x)]
    return amount * (.62 * d(low, 9) / rms(low) + .34 * d(breath, 17) / rms(breath)) * rms(y)


def mix(src, dst, undead=0, grit=.22):
    y, sr = sf.read(src); y = y if y.ndim == 1 else y.mean(1); y = y / np.abs(y).max() * .8
    if undead: y = y + undead_layers(y, sr, undead)
    y = sosfiltfilt(butter(2, 72, 'highpass', fs=sr, output='sos'), y); y /= np.abs(y).max()
    env = np.sqrt(sosfiltfilt(butter(1, 12, fs=sr, output='sos'), y ** 2).clip(1e-9)); ref = np.percentile(env, 92); g = np.where(env > ref * .25, (ref / env) ** .38, (1 / .25) ** .38 * (env / (ref * .25)) ** .35); g = np.minimum(g, 1.9); y = y * g   # 작은 말은 키우고 아주 조용한 데는 그대로
    y /= np.abs(y).max(); hot = np.tanh(5 * band(y, sr, 160, 6500)); y = y + grit * hot / rms(hot) * rms(y)
    y = room(y, sr, .9 if undead else .32, .13 if undead else .06); y /= np.abs(y).max(); sf.write('/tmp/gm.wav', y * .85, sr)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', '/tmp/gm.wav', '-af', 'equalizer=f=170:t=q:w=.9:g=2.5,equalizer=f=380:t=q:w=1.2:g=-2.5,equalizer=f=2900:t=q:w=.9:g=3.5,treble=g=1.5:f=9000,deesser=i=.35,acompressor=threshold=-18dB:ratio=3:attack=4:release=90:makeup=3,alimiter=limit=.93,loudnorm=I=-14:TP=-1:LRA=9', '-ar', '44100', '-ac', '1', '-b:a', '192k', dst], check=True); return dst


if __name__ == '__main__': mix(sys.argv[1], sys.argv[2], float(sys.argv[3]) if len(sys.argv) > 3 else 0)
