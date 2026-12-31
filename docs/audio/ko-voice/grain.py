"""기계 같은 결을 잰다. 2026-12-31 대표님: "너무 ai 목소리같아 기계같고"
그때 지적받은 판도라·피 스타 세븐은 고르신 목소리보다 숨소리 자리(8~16kHz)가 12dB 비어 있고 소리가 지나치게 매끈했다(HNR 15~21, 고르신 것은 10 안팎).
kor 은 한국어로 들리는 정도(0~1). 외국어 녹음을 본보기로 쓰면 외국인 말투가 옮아올 수 있어 함께 본다.
  python grain.py 소리.wav …
"""
import sys, warnings; warnings.filterwarnings('ignore')
import librosa, numpy as np, parselmouth
box = {}


def grain(path):
    y, sr = librosa.load(path, sr=None); s = parselmouth.Sound(path); s = s.convert_to_mono() if s.n_channels > 1 else s
    spec = np.abs(librosa.stft(y, n_fft=2048)) ** 2; f = librosa.fft_frequencies(sr=sr, n_fft=2048); e = spec.sum(0); mean = spec[:, e > np.percentile(e, 97) * 1e-3].mean(1)
    h = s.resample(16000, 10).to_harmonicity_cc(.01, 65).values; return dict(air=round(float(10 * np.log10(mean[(f > 8000) & (f < 16000)].sum() / mean.sum() + 1e-9)), 1), hnr=round(float(np.median(h[h > -100])), 1))


def korean(path, asr):
    y = librosa.load(path, sr=16000)[0]; y = np.tile(y, max(1, int(np.ceil(16000 * 6 / len(y))))); return round(float(dict(asr.detect_language(y)[2]).get('ko', 0)), 2)


def rough(g):
    """깎을 점수: 숨소리 자리가 -28dB 아래로 비었거나 HNR 이 16 을 넘게 매끈하면"""
    return max(0, -28 - g['air']) * .12 + max(0, g['hnr'] - 16) * .2


if __name__ == '__main__':
    from faster_whisper import WhisperModel
    asr = WhisperModel('mobiuslabsgmbh/faster-whisper-large-v3-turbo', device='cpu', compute_type='int8')
    for p in sys.argv[1:]: g = grain(p); print('/'.join(p.split('/')[-2:]), g, 'kor', korean(p, asr), '깎기', round(rough(g), 2), flush=True)
