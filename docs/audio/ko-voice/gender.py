"""남자 목소리인지 여자 목소리인지 판정한다(alefiury/wav2vec2-large-xlsr-53-gender-recognition-librispeech, Apache-2.0).
성우 톤(높은 남자·낮은 여자)에서는 하나만 믿지 않고 목소리 길 길이(throat.py)와 함께 본다.  python gender.py 소리.wav …"""
import sys, warnings; warnings.filterwarnings('ignore')
import librosa, numpy as np, torch
from transformers import AutoModelForAudioClassification, Wav2Vec2FeatureExtractor
NAME = 'alefiury/wav2vec2-large-xlsr-53-gender-recognition-librispeech'; box = {}


def female(path):
    """여자일 가능성 0~1"""
    if not box: box['m'] = AutoModelForAudioClassification.from_pretrained(NAME, use_safetensors=True).eval(); box['f'] = Wav2Vec2FeatureExtractor.from_pretrained(NAME)
    y = librosa.effects.trim(librosa.load(path, sr=16000)[0], top_db=35)[0]; y = np.tile(y, int(np.ceil(48000 / len(y)))) if len(y) < 48000 else y
    with torch.no_grad(): p = box['m'](**box['f'](y, sampling_rate=16000, return_tensors='pt', padding=True)).logits.softmax(-1)[0]
    names = {v.lower(): k for k, v in box['m'].config.id2label.items()}; return round(float(p[names.get('female', 0)]), 2)


if __name__ == '__main__':
    for p in sys.argv[1:]: print(p.split('/')[-2] + '/' + p.split('/')[-1], female(p))
