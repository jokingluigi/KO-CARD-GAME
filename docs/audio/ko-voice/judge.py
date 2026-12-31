"""PC 목소리 공장이 만든 소리를 채점하고, 들어 볼 파일로 다듬는다(그래픽카드 없이 돌아간다).

  python judge.py auditions requests/rojiyang.json 소리폴더            후보 줄 세우기
  python judge.py cast requests/auditions.json 소리들폴더 [이름 …]       여러 캐릭터의 후보를 캐릭터마다 줄 세우기
  python judge.py lines requests/rojiyang.json 소리폴더 s4-940 a [b]   대사마다 고르기 + 2차 본보기 추천(refs)
기준은 make_voice.py 의 life() 와 같다. 마지막 선택은 사람이 귀로 한다.
필요한 것: pip install faster-whisper librosa soundfile resemblyzer praat-parselmouth
"""
import glob, json, os, re, sys, warnings
warnings.filterwarnings('ignore')
import librosa, numpy as np, parselmouth
female = None if os.environ.get('KO_NO_SEX') else __import__('gender').female   # 대사 채점은 이미 고른 목소리를 따라 한 것이라 나중에 고른 것만 확인해도 된다(메모리 절약)
from make_voice import life, spoken
from tighten import HOP, gaps
key = lambda s: re.sub(r'[^가-힣a-z0-9]', '', s.lower())


def talk(path, said, words, track, db):
    """말하듯이 했는지: 가장 긴 쉼(gap), 쉼표도 없는 엉뚱한 자리에서 끊은 횟수(odd), 쉼을 뺀 말 빠르기(rate, 1초에 몇 글자), 말끝 높이 움직임(end, 반음).
    대화는 낭독보다 말끝이 더 움직인다(Seong & Hahn 1996). 쉬는 틈은 나중에 tighten 이 줄이지만 엉뚱한 자리의 끊김은 고칠 수 없다."""
    y, sr = librosa.load(path, sr=None); holes = [(a * HOP, b * HOP) for a, b in gaps(y, sr)[0]]; marks, n = [], 0
    for ch in said:
        if key(ch): n += 1
        elif ch in ',.!?~': marks.append(n)
    odd = 0
    for a, b in holes:
        if b - a < .22 or not words: continue
        before = sum(len(key(w.word)) for w in words if (w.start + w.end) / 2 < (a + b) / 2)
        if 1 < before < n - 1 and min((abs(before - m) for m in marks), default=9) > 1: odd += 1
    spoke = max(.2, len(librosa.effects.trim(y, top_db=38)[0]) / sr - sum(b - a for a, b in holes)); hz = track.selected_array['frequency']; loud = np.flatnonzero((hz > 0) & (db > db.max() - 28)); end = 0
    if len(loud) > 25: tail = hz[loud[-14:]]; end = 12 * np.log2(np.median(tail[-5:]) / np.median(hz[loud[-32:-14]]))
    return dict(gap=round(max([b - a for a, b in holes], default=0), 2), odd=odd, rate=round(n / spoke, 1), end=round(float(end), 1))


def distance(a, b):
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        last, row[0] = row[0], i
        for j, y in enumerate(b, 1): last, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, last + (x != y))
    return row[-1]


def judge(jobs, store, like=None, top=800, laugh=False):
    """jobs: 소리 파일 → 읽었어야 할 글. 이미 잰 것은 다시 재지 않는다."""
    marks = json.load(open(store)) if os.path.exists(store) else {}; plain = (lambda x: re.sub('[하흐허핳흫후으아어]{2,}', '', key(x))) if laugh else key   # 웃음소리는 받아쓰기가 제멋대로라 뺀다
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
            said_by = list(asr.transcribe(y.astype(np.float32), language='ko', temperature=0, condition_on_previous_text=False, word_timestamps=True)[0]); heard = ' '.join(s.text for s in said_by).strip()
            # 높이는 Praat 로 잰다: 쉰 소리·속삭임이 섞인 낮은 남자 목소리를 librosa 는 700Hz 로 잘못 재거나 못 잰다
            sound = parselmouth.Sound(path); track = sound.to_pitch_ac(time_step=.01, pitch_floor=65, pitch_ceiling=top, voicing_threshold=.35); hz = track.selected_array['frequency']
            meter = sound.to_intensity(minimum_pitch=65, time_step=.01); db = np.nan_to_num([meter.get_value(t) for t in track.xs()], nan=-99); voiced = hz[db > db.max() - 30]; f0 = voiced[voiced > 0]
            st = 12 * np.log2(f0 / np.median(f0)) if len(f0) > 5 else np.zeros(1)
            level = 20 * np.log10(librosa.feature.rms(y=loud, frame_length=512, hop_length=160)[0] + 1e-5); level = level[level > level.max() - 35]
            m = dict(range=round(float(np.percentile(st, 95) - np.percentile(st, 5)), 1), swing=round(float(level.std()), 1), breath=round(1 - len(f0) / max(1, len(voiced)), 2), heard=heard,
                     cer=round(distance(plain(heard), plain(said)) / max(1, len(plain(said))), 2), seconds=round(len(loud) / sr, 2), pitch=round(float(np.median(f0))) if len(f0) else 0)
            m |= talk(path, said, [w for s in said_by for w in (s.words or [])], track, db) | ({} if os.environ.get('KO_NO_SEX') else dict(she=female(path)))
            if me is not None:
                try: m['same'] = round(float(np.dot(me, enc.embed_utterance(preprocess_wav(path)))), 2)
                except Exception: m['same'] = 0
            marks[os.path.basename(path)] = m; json.dump(marks, open(store, 'w'), ensure_ascii=False, indent=1)
    return {p: marks[os.path.basename(p)] for p in jobs}


def natural(m):
    """말하듯이 들리는 정도. 엉뚱한 데서 끊으면 크게 깎고, 너무 느리거나 말끝이 가만히 있으면 조금 깎는다."""
    if 'rate' not in m: return 0
    return -1.5 * m['odd'] - max(0, m['gap'] - .8) * .8 - max(0, 4.2 - m['rate']) * .5 - max(0, m['rate'] - 9.5) * .5 + min(1, abs(m['end']) / 4) * .6


def wrong(m, sex):
    """남녀가 틀렸는가. 2026-12-30 대표님: "남캐인데 여자 목소리가 나오고 여자인데 남자 목소리로 해놓은게 많다?" 후보는 하나라도 틀리면 버린다."""
    return bool(sex) and 'she' in m and (m['she'] < .6 if sex == '여' else m['she'] > .4)


def lively(m, want):
    """대사 하나가 살아 있는 정도. want(그 인물의 높이·폭)가 있으면 그 인물 기준, 없으면 로지양 기준(life). 외치는 대사가 있으니 높이는 위아래 넉넉히 봐준다."""
    if not want: return life(m)
    (lo, hi), top = want['pitch'], want['range'][1]; off = 12 * max(0, np.log2(lo * .84 / max(1, m['pitch'])), np.log2(max(1, m['pitch']) / (hi * 1.4)))
    return min(top, m['range']) / top * 2 + min(10, m['swing']) / 10 * 2 + (1 if .05 <= m['breath'] <= .62 else 0) - max(0, m['cer'] - .12) * 6 - max(0, m['seconds'] - 7.5) - off * .4


def worth(m, cry=False, want=None):
    """cry: 비명·울음. 받아쓰기로는 맞고 틀림을 알 수 없으니 글자 점수를 빼고, 0.6~2.6초를 벗어나면 깎는다."""
    if cry: m = dict(m, cer=0); return life(m) - 3 * max(0, m['seconds'] - 2.6) - 5 * max(0, .6 - m['seconds']) + 2 * (m.get('same', .5) - .5) + (1.5 if m['pitch'] > 620 else 0)
    return lively(m, want) + natural(m) + 4 * (m.get('same', .7) - .7) - max(0, m['range'] - 22) / 8   # 폭이 22반음을 넘으면 숨소리를 목소리로 잘못 잰 것이거나 목이 잠긴 것


CRY = ('OOPS', 'card-retireLine')   # 로지양처럼 비명인 대사만. 말로 된 '실수' 대사는 cries() 가 걸러 준다
cries = lambda slot, line: slot in CRY and len(re.sub('[하흐허핳흫후으아어끄악앙따!~. ]', '', line)) == 0


def fit(m, who):
    """후보가 그 캐릭터에 어울리는 정도. 인물마다 바라는 높이(Hz)와 높낮이 폭(반음)이 달라 want 에 적어 둔다(차분한 군인을 로지양 기준으로 고르면 안 된다)."""
    out = lambda x, lo, hi: max(0, lo - x, x - hi); lo, hi = who['want']['pitch']; semis = 12 * max(0, np.log2(lo / max(1, m['pitch'])), np.log2(max(1, m['pitch']) / hi))
    slow = len(key(who['line'])) * .42 + (4 if who.get('laugh') else 2.5)
    if wrong(m, who.get('sex')): return -9
    return 2 + natural(m) - out(m['range'], *who['want']['range']) * .2 + min(10, m['swing']) / 10 * 2 + (1 if .1 <= m['breath'] <= .62 else 0) - max(0, m['breath'] - .6) * 6 - max(0, m['cer'] - .1) * 6 - semis * .4 - max(0, m['seconds'] - slow)


def cast(spec_path, root, *only):
    for who in json.load(open(spec_path)):
        jobs = {p: who['line'] for p in sorted(glob.glob(f"{root}/{who.get('dir', who['slug'])}/*s[0-9]*-[0-9]*.wav"))}   # s1-900.wav 또는 <본보기>.s1-2000.wav
        if not jobs or (only and who['slug'] not in only): continue
        marks = judge(jobs, f"{root}/{who.get('dir', who['slug'])}/marks.json", top=min(800, who['want']['pitch'][1] * 2.2), laugh=who.get('laugh', False)); print('##', who['name'], who['want'])
        for p in sorted(jobs, key=lambda p: -fit(marks[p], who)): print(os.path.basename(p)[:-4], round(fit(marks[p], who), 2), marks[p])


def main(mode, spec_path, folder, choice=None, *stages):
    if mode == 'cast': return cast(spec_path, folder, *([choice] if choice else []), *stages)
    spec = json.load(open(spec_path))
    if mode == 'auditions':
        jobs = {p: spec['audition']['line'] for p in sorted(glob.glob(folder + '/s*-[0-9][0-9][0-9].wav'))}; marks = judge(jobs, folder + '/marks.json')
        for p in sorted(jobs, key=lambda p: -life(marks[p])): print(os.path.basename(p)[:-4], round(life(marks[p]), 2), marks[p])
        return
    want = spec.get('want'); jobs, by, cry = {}, {}, {}; like = f'{folder}/{choice}.wav'
    for l in spec['lines']:
        slot = l['slot'].replace(':', '_'); cry[slot] = cries(slot, l['line'])
        for stage in stages or 'a':
            for name, scripts in [(slot, [l['script']] + l.get('alts', []))] + [(f'{slot}_p{k}', [part]) for k, part in enumerate(l.get('parts', []), 1)]:
                found = sorted(glob.glob(f'{folder}/{choice}-{name}-{stage}[0-9]*.wav'), key=lambda p: int(re.search(r'(\d+)\.wav$', p)[1])); each = max(1, len(found) // len(scripts))
                for n, p in enumerate(found): jobs[p] = spoken(scripts[min(n // each, len(scripts) - 1)]); by.setdefault(name, []).append(p)
    marks = judge(jobs, f'{folder}/marks-{choice}.json', like, top=min(800, want['pitch'][1] * 2.4) if want else 800); best = {}
    for slot, takes in by.items():
        score = lambda p: worth(marks[p], cry.get(slot, False), want); takes.sort(key=lambda p: -score(p)); best[slot] = takes
        for p in takes: print(slot, os.path.basename(p)[:-4].rsplit('-', 1)[1], round(score(p), 2), marks[p])
    refs, seconds = [], 3
    for slot, takes in sorted(best.items(), key=lambda x: -worth(marks[x[1][0]], False, want)):
        m = marks[takes[0]]
        if '_p' in slot or cry.get(slot) or m['odd'] or m['gap'] > .7 or m['cer'] > .2 or not 1.2 <= m['seconds'] <= 6 or m.get('same', 0) < .72: continue
        tag = os.path.basename(takes[0])[:-4].rsplit('-', 1)[1]; refs.append(f'{tag[0]}:{slot}:{tag[1:]}'); seconds += m['seconds']
        if seconds > 15 or len(refs) == 5: break
    print('2차 본보기:', ' '.join(refs), round(seconds, 1), '초')


if __name__ == '__main__': main(*sys.argv[1:])
