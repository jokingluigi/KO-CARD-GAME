"""소리에서 감정을 읽는다(emotion2vec+ large, 고르는 데만 쓰고 게임에는 넣지 않는다). 화·싫음·두려움·기쁨·무덤덤·슬픔·놀람의 가능성.
  python feeling.py 소리.wav …"""
import os, sys, warnings; warnings.filterwarnings('ignore')
box = {}; NAMES = ['화', '싫음', '두려움', '기쁨', '무덤덤', '기타', '슬픔', '놀람', '모름']


def feeling(path):
    if not box:
        from funasr import AutoModel
        box['m'] = AutoModel(model=os.environ.get('E2V', '/tmp/ko/e2v/large'), disable_update=True, disable_pbar=True, device='cpu', log_level='ERROR')
    r = box['m'].generate(path, granularity='utterance', extract_embedding=False)[0]; return {n: round(float(s), 2) for n, s in zip(NAMES, r['scores'])}


if __name__ == '__main__':
    for p in sys.argv[1:]: print('/'.join(p.split('/')[-2:]), feeling(p), flush=True)
