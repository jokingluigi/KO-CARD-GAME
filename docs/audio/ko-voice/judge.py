"""PC 목소리 공장이 만든 소리를 채점하고, 들어 볼 파일로 다듬는다(그래픽카드 없이 돌아간다).

  python judge.py auditions requests/rojiyang.json 소리폴더            후보 줄 세우기
  python judge.py lines requests/rojiyang.json 소리폴더 s4-940 a [b]   대사마다 고르기 + 2차 본보기 추천(refs)
기준은 make_voice.py 의 life() 와 같다. 마지막 선택은 사람이 귀로 한다.
필요한 것: pip install faster-whisper librosa soundfile resemblyzer
"""
import glob, json, os, re, sys, warnings
warnings.filterwarnings('ignore')
import librosa, numpy as np
from make_voice import life, spoken
key = lambda s: re.sub(r'[^가-힣a-z0-9]', '', s.lower())


def distance(a, b):
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        last, row[0] = row[0], i
        for j, y in enumerate(b, 1): last, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, last + (x != y))
    return row[-1]


def judge(jobs, store, like=None):
    """jobs: 소리 파일 → 읽었어야 할 글. 이미 잰 것은 다시 재지 않는다."""
    marks = json.load(open(store)) if os.path.exists(store) else {}
    todo = [p for p in jobs if os.path.basename(p) not in marks]
    if todo:
        from faster_whisper import WhisperModel
        from resemblyzer import VoiceEncoder, preprocess_wav
        asr = WhisperModel('mobiuslabsgmbh/faster-whisper-large-v3-turbo', device='cpu', compute_type='int8')
        # 패키지에 들어 있는 옛 형식 가중치(숫자 표만 들어 있는 것을 확인함)라 이 파일만 옛 방식으로 읽는다
        import torch; load = torch.load; torch.load = lambda *a, **k: load(*a, **{**k, 'weights_only': False})
        try: enc = VoiceEncoder('cpu', verbose=False)
        finally: torch.load = load
        me = enc.embed_utterance(preprocess_wav(like)) if like else None
        for path in todo:
            said = jobs[path]; y, sr = librosa.load(path, sr=16000); loud = librosa.effects.trim(y, top_db=38)[0]
            heard = ' '.join(s.text for s in asr.transcribe(y.astype(np.float32), language='ko', temperature=0, condition_on_previous_text=False)[0]).strip()
            f0, voiced, _ = librosa.pyin(loud, fmin=65, fmax=800, sr=sr); f0 = f0[~np.isnan(f0)]
            st = 12 * np.log2(f0 / np.median(f0)) if len(f0) else np.zeros(1)
            level = 20 * np.log10(librosa.feature.rms(y=loud, frame_length=512, hop_length=160)[0] + 1e-5); level = level[level > level.max() - 35]
            m = dict(range=round(float(np.percentile(st, 95) - np.percentile(st, 5)), 1), swing=round(float(level.std()), 1), breath=round(1 - len(f0) / max(1, len(voiced)), 2), heard=heard,
                     cer=round(distance(key(heard), key(said)) / max(1, len(key(said))), 2), seconds=round(len(loud) / sr, 2), pitch=round(float(np.median(f0))) if len(f0) else 0)
            if me is not None:
                try: m['same'] = round(float(np.dot(me, enc.embed_utterance(preprocess_wav(path)))), 2)
                except Exception: m['same'] = 0
            marks[os.path.basename(path)] = m; json.dump(marks, open(store, 'w'), ensure_ascii=False, indent=1)
    return {p: marks[os.path.basename(p)] for p in jobs}


def worth(m, cry=False):
    """cry: 비명·울음. 받아쓰기로는 맞고 틀림을 알 수 없으니 글자 점수를 빼고, 0.6~2.6초를 벗어나면 깎는다."""
    if cry: m = dict(m, cer=0); return life(m) - 3 * max(0, m['seconds'] - 2.6) - 5 * max(0, .6 - m['seconds']) + 2 * (m.get('same', .5) - .5) + (1.5 if m['pitch'] > 620 else 0)
    return life(m) + 4 * (m.get('same', .7) - .7) - max(0, m['range'] - 22) / 8   # 폭이 22반음을 넘으면 숨소리를 목소리로 잘못 잰 것이거나 목이 잠긴 것
CRY = ('OOPS', 'card-retireLine')


def main(mode, spec_path, folder, choice=None, *stages):
    spec = json.load(open(spec_path))
    if mode == 'auditions':
        jobs = {p: spec['audition']['line'] for p in sorted(glob.glob(folder + '/s*-[0-9][0-9][0-9].wav'))}; marks = judge(jobs, folder + '/marks.json')
        for p in sorted(jobs, key=lambda p: -life(marks[p])): print(os.path.basename(p)[:-4], round(life(marks[p]), 2), marks[p])
        return
    first = spec['audition']['scripts'][int(choice[1:].split('-')[0]) - 1]; jobs, by = {}, {}
    for l in spec['lines']:
        slot = l['slot'].replace(':', '_')
        for stage in stages or 'a':
            for name, text in [(slot, l['script'])] + [(f'{slot}_p{k}', part) for k, part in enumerate(l.get('parts', []), 1)]:
                for p in sorted(glob.glob(f'{folder}/{choice}-{name}-{stage}[0-9]*.wav')): jobs[p] = spoken(text); by.setdefault(name, []).append(p)
    marks = judge(jobs, f'{folder}/marks-{choice}.json', f'{folder}/{choice}.wav'); best = {}
    for slot, takes in by.items():
        takes.sort(key=lambda p: -worth(marks[p], slot in CRY)); best[slot] = takes
        for p in takes: print(slot, os.path.basename(p)[:-4].rsplit('-', 1)[1], round(worth(marks[p], slot in CRY), 2), marks[p])
    refs, seconds = [], 3
    for slot, takes in sorted(best.items(), key=lambda x: -worth(marks[x[1][0]])):
        m = marks[takes[0]]
        if '_p' in slot or slot in CRY or m['cer'] > .2 or not 1.2 <= m['seconds'] <= 6 or m.get('same', 0) < .72: continue
        tag = os.path.basename(takes[0])[:-4].rsplit('-', 1)[1]; refs.append(f'{tag[0]}:{slot}:{tag[1:]}'); seconds += m['seconds']
        if seconds > 15 or len(refs) == 5: break
    print('2차 본보기:', ' '.join(refs), round(seconds, 1), '초')


if __name__ == '__main__': main(*sys.argv[1:])
