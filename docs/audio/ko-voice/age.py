"""목소리 나이를 어림한다(empiriolabsai/speaker-age, Apache-2.0): 십대·20대·…·70대 이상일 가능성.
2026-12-31 대표님: "존나 할머니 목소리같잖아" — 젊은 인물은 50대 이상 가능성이 조금만 있어도 들려드리지 않는다.
  python age.py 소리.wav …
"""
import sys, warnings; warnings.filterwarnings('ignore')
import librosa, numpy as np
box = {}


def age(path):
    if not box:
        import json, onnxruntime as ort
        from huggingface_hub import hf_hub_download
        from transformers import AutoFeatureExtractor
        N = 'empiriolabsai/speaker-age'; box['l'] = json.load(open(hf_hub_download(N, 'config.json')))['id2label']; box['f'] = AutoFeatureExtractor.from_pretrained(N); o = ort.SessionOptions(); o.intra_op_num_threads = 2; box['s'] = ort.InferenceSession(hf_hub_download(N, 'onnx/model_quantized.onnx'), o)
    y = librosa.effects.trim(librosa.load(path, sr=16000)[0], top_db=38)[0]; x = box['f'](y, sampling_rate=16000, return_tensors='np'); names = {i.name for i in box['s'].get_inputs()}
    z = box['s'].run(None, {k: v.astype('int64') if v.dtype.kind == 'i' else v for k, v in x.items() if k in names})[0][0]; p = np.exp(z - z.max()); p /= p.sum(); q = {box['l'][str(i)]: float(v) for i, v in enumerate(p)}
    mid = dict(zip(('teens', '20s', '30s', '40s', '50s', '60s', '70+'), (16, 25, 35, 45, 55, 65, 75))); return dict(age=round(sum(mid[k] * v for k, v in q.items())), young=round(q['teens'] + q['20s'], 2), old=round(q['50s'] + q['60s'] + q['70+'], 2))


if __name__ == '__main__':
    for p in sys.argv[1:]: print('/'.join(p.split('/')[-2:])[:-4], age(p), flush=True)
