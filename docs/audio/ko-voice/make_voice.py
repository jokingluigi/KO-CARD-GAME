"""KO CARD GAME 캐릭터 목소리 만들기 (구글 코랩 T4, Drama 3). Built with Fish Audio.

쓰는 법 (2026-12-30 대표님: 후보는 같은 대사 한 줄로만 들려준다):
  python make_voice.py requests/이름.json            후보 고르기. 같은 대사 한 줄을 여러 목소리로 읽혀 6명을 추린다
  python make_voice.py requests/이름.json 3          대표님이 고른 후보 번호로 나머지 대사를 전부 만든다
결과는 /content/ko/이름/ 의 listen.html 과 voices-이름.zip. 같은 seed 는 같은 소리라서 코랩이 꺼졌다 켜져도 고른 목소리를 그대로 되살린다.
귀로 듣는 것을 대신하지는 못한다. 마지막 선택은 사람이 한다.
코랩 메모리(12GB) 때문에 목소리 프로그램과 채점 프로그램은 번갈아 켠다(같이 켜면 꺼진다).
"""
import base64, html, json, math, os, re, shutil, subprocess, sys, time, wave

SPEECH_VERSION = '0.20.3'
AUDITIONS, SHOWN, TAKES = 18, 7, 3
S = os.path.expanduser('~/.local/bin/speech')
os.environ.update(SPEECH_NO_UPDATE_CHECK='1', LD_LIBRARY_PATH='/usr/lib64-nvidia:' + os.environ.get('LD_LIBRARY_PATH', ''))


def sh(command, check=True):
    print('$', command[:160], flush=True)
    r = subprocess.run(command, shell=True, text=True, capture_output=True)
    print((r.stdout + r.stderr)[-900:], flush=True)
    if check and r.returncode: raise SystemExit('멈춤: ' + command[:160])


def setup():
    if not os.path.exists(S):
        sh('apt-get update -qq; apt-get install -y -qq libvulkan1 libx11-6 libxext6 libxcb1 libegl1 libglvnd0 ffmpeg', check=False)
        # 설치 스크립트는 받은 파일이 원본인지 SHA-256 으로 검사한다
        sh(f'curl -fsSL https://raw.githubusercontent.com/nyosegawa/speech.cpp/v{SPEECH_VERSION}/install.sh -o /tmp/install.sh && sh /tmp/install.sh --version {SPEECH_VERSION} --no-modify-path')
    # 코랩에는 그래픽카드 연결 파일이 없다. libGLX 로는 안 되고 libEGL 을 가리켜야 T4 가 잡힌다
    os.makedirs('/etc/vulkan/icd.d', exist_ok=True)
    json.dump({'file_format_version': '1.0.1', 'ICD': {'library_path': '/usr/lib64-nvidia/libEGL_nvidia.so.0', 'api_version': '1.4.312'}}, open('/etc/vulkan/icd.d/nvidia_icd.json', 'w'))
    sh(S + ' devices', check=False)
    os.makedirs('/content/models', exist_ok=True); os.makedirs(os.path.expanduser('~/.cache'), exist_ok=True)
    link = os.path.expanduser('~/.cache/speech.cpp')
    if not os.path.exists(link): os.symlink('/content/models', link)
    sh(S + ' pull drama-3')
    sh('pip -q install openai-whisper librosa', check=False)


class Worker:
    def __init__(self):
        t = time.time(); self.log = open('/tmp/worker.log', 'a')
        self.p = subprocess.Popen([S, 'worker', 'drama-3'], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=self.log, text=True)
        first = json.loads(self.p.stdout.readline() or '{"type":"fatal"}')
        if first['type'] != 'ready': raise SystemExit('목소리 프로그램이 켜지지 않음: ' + str(first)[:400])
        self.rate = first['model'].get('sample_rate', 44100); print(f'목소리 프로그램 준비 {time.time() - t:.0f}초', flush=True)

    def ask(self, message):
        self.p.stdin.write(json.dumps(message, ensure_ascii=False) + '\n'); self.p.stdin.flush(); pcm = b''
        while True:
            m = json.loads(self.p.stdout.readline() or '{"type":"꺼짐"}')
            if m['type'] == 'chunk': pcm += base64.b64decode(m['pcm'])
            elif m['type'] != 'progress': return m, pcm

    def say(self, path, text, seed, voice='none', seconds=14):
        if os.path.exists(path): return
        t = time.time(); end, pcm = self.ask(dict(type='synthesize', id=os.path.basename(path), text=text, voice=voice, seed=seed, max_seconds=seconds))
        if not pcm: print('실패', path, str(end)[:300], flush=True); return
        with wave.open(path, 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(self.rate); w.writeframes(pcm)
        print(f'{os.path.basename(path)} {len(pcm) / 2 / self.rate:.1f}초 (만드는 데 {time.time() - t:.0f}초)', flush=True)

    def close(self): self.p.stdin.close(); self.p.wait(); self.log.close(); time.sleep(3)


SCORE = r'''
import json, re, sys, warnings; warnings.filterwarnings('ignore')
import librosa, numpy as np, torch, whisper
jobs = json.load(open(sys.argv[1])); out = {}
asr = whisper.load_model('turbo', device='cuda')
key = lambda s: re.sub(r'[^가-힣a-z0-9]', '', s.lower())
def distance(a, b):
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        last, row[0] = row[0], i
        for j, y in enumerate(b, 1): last, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, last + (x != y))
    return row[-1]
for path, said in jobs.items():
    y, sr = librosa.load(path, sr=16000)
    loud = librosa.effects.trim(y, top_db=38)[0]
    heard = asr.transcribe(y.astype(np.float32), language='ko', temperature=0, condition_on_previous_text=False)['text'].strip()
    f0, voiced, _ = librosa.pyin(loud, fmin=80, fmax=700, sr=sr)
    f0 = f0[~np.isnan(f0)]
    out[path] = dict(heard=heard, cer=round(distance(key(heard), key(said)) / max(1, len(key(said))), 2), seconds=round(len(loud) / sr, 2),
                     pitch=round(float(np.median(f0))) if len(f0) else 0, spread=round(float(np.std(12 * np.log2(f0 / np.median(f0)))), 1) if len(f0) else 0)
del asr; torch.cuda.empty_cache()
try:
    mos = torch.hub.load('tarepan/SpeechMOS:v1.2.0', 'utmos22_strong', trust_repo=True).cuda().eval()
    for path in jobs:
        y, sr = librosa.load(path, sr=16000)
        with torch.no_grad(): out[path]['mos'] = round(float(mos(torch.from_numpy(y).cuda().unsqueeze(0), sr)), 2)
except Exception as error: print('자연스러움 점수 없음:', str(error)[:200])
json.dump(out, open(sys.argv[2], 'w'), ensure_ascii=False, indent=1)
'''


def score(jobs, name):
    open('/tmp/score.py', 'w').write(SCORE); json.dump(jobs, open('/tmp/jobs.json', 'w'), ensure_ascii=False)
    r = subprocess.run([sys.executable, '/tmp/score.py', '/tmp/jobs.json', name], text=True, capture_output=True); print(r.stdout[-600:], r.stderr[-600:] if r.returncode else '', flush=True)
    return json.load(open(name))


def player(rows, title, note):
    return (f"<div style='background:#14110c;color:#eee;font-family:sans-serif;padding:14px;border-radius:10px;max-width:640px'><h2>{html.escape(title)}</h2><p>{html.escape(note)}</p>"
            + ''.join(f"<div style='margin:14px 0'><b>{html.escape(name)}</b><br><audio controls preload=none style='width:100%' src='data:audio/mpeg;base64,{mp3(path)}'></audio></div>" for name, path in rows) + '</div>')


def mp3(path):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', path, '-af', 'loudnorm=I=-16:TP=-1.5', '-ar', '44100', '-b:a', '96k', '/tmp/listen.mp3'], check=True)
    return base64.b64encode(open('/tmp/listen.mp3', 'rb').read()).decode()


def finish(root, slug, files, marks, page, extra):
    pick = root + '/pick'; shutil.rmtree(pick, ignore_errors=True); os.makedirs(pick)
    for name, path in files: shutil.copy(path, f'{pick}/{name}{os.path.splitext(path)[1]}')
    json.dump(dict(extra, marks={os.path.basename(p): m for p, m in marks.items()}), open(pick + '/marks.json', 'w'), ensure_ascii=False, indent=1)
    shutil.make_archive(f'{root}/voices-{slug}', 'zip', pick); open(root + '/listen.html', 'w').write(page)
    print('다 됨', os.path.getsize(f'{root}/voices-{slug}.zip') // 1024, 'KB', flush=True)


def main(spec_path, choice=None):
    spec = json.load(open(spec_path)); slug = os.path.splitext(os.path.basename(spec_path))[0]
    root = f'/content/ko/{slug}'; os.makedirs(root + '/raw', exist_ok=True); setup()
    # 2026-12-30 대표님: 대사를 보고 말투부터 정한다. 상황·말투를 적지 않은 대사는 만들지 않는다.
    bare = [l['slot'] for l in spec['lines'] if not (l.get('situation') and l.get('tone') and l.get('cue'))]
    if bare: raise SystemExit('상황(situation)·말투(tone)·지문(cue)이 없는 대사: ' + ', '.join(bare))
    low, high = spec['pitch']; audition = spec['audition']; line = audition['line']; said = lambda l: l.get('say', l['line'])
    kinds, cues = spec['direction'], audition['cues']; base = spec.get('base', {'seeds': {}, 'line': ''})
    # 후보 이름표: '801' = 새 목소리(seed 801), '719a2' = 전에 들려준 목소리 719 에게 2번 연기를 시킨 것
    path_of = lambda tag: f'{root}/raw/audition-{tag}.wav'
    fresh = lambda w, seed: w.say(path_of(seed), f"[{kinds[seed % len(kinds)]}] [{cues[seed // len(kinds) % len(cues)]}] {line}", seed)

    def voice_file(seed):
        if not os.path.exists(path_of(seed)): raise SystemExit(f'처음 후보 {seed} 의 소리가 없습니다. 그때 판의 도구로 다시 만드세요.')
        sh(f"{S} voice drama-3 '{path_of(seed)}' --transcript '{base['line']}' {root}/base-{seed}.gguf"); return f'{root}/base-{seed}.gguf'

    if choice is None:
        old = {n: seed for n, seed in base['seeds'].items() if os.path.exists(path_of(seed))}; files = {seed: voice_file(seed) for seed in old.values()}
        w = Worker(); tags = []
        for n, seed in old.items():
            end, _ = w.ask(dict(type='add_voice', id=f'v{seed}', name=str(seed), path=files[seed]))
            if end['type'] != 'end': print('목소리 등록 실패', end, flush=True); continue
            for k, cue in enumerate(cues):
                tag = f'{seed}a{k}'; w.say(path_of(tag), f'[{cue}] {line}', 40 + k, voice=str(seed)); tags.append(tag)
        for seed in range(801, 801 + AUDITIONS): fresh(w, seed); tags.append(str(seed))
        w.close()
        marks = score({path_of(t): line for t in tags if os.path.exists(path_of(t))}, root + '/auditions.json')
        outside = lambda m: max(0, low - m['pitch'], m['pitch'] - high) / 30
        tag_of = lambda p: os.path.basename(p)[9:-4]; calm = base.get('pitches', {})
        # 자연스러움 점수는 차분할수록 높다. 그것만 보면 평온한 연기가 뽑히므로, 차분할 때보다 얼마나 올라갔는지(반음)를 같이 본다
        rise = lambda p: min(9, max(0, 12 * math.log2(max(1, marks[p]['pitch']) / calm[tag_of(p).split('a')[0]]))) if tag_of(p).split('a')[0] in calm else 0
        worth = lambda p: marks[p]['cer'] * 6 + outside(marks[p]) + max(0, marks[p]['seconds'] - 5) - marks[p].get('mos', 3) * .6 - min(5, marks[p]['spread']) * .2 - rise(p) * .25
        ranked = sorted(marks, key=worth)
        for p in ranked: print(tag_of(p), {k: v for k, v in marks[p].items() if k != 'heard'}, marks[p]['heard'], flush=True)
        acted, new, voices = [], [], set()
        for p in ranked:
            t = tag_of(p)
            if 'a' not in t: new.append(p)
            elif t.split('a')[0] not in voices: voices.add(t.split('a')[0]); acted.append(p)
        shown = new[:SHOWN - min(3, len(acted))] + acted[:3]; before = {str(seed): n for n, seed in old.items()}
        label = lambda n, p: f"{n}번" + (f" (아까 {before[tag_of(p).split('a')[0]]}번 목소리가 다시 연기)" if 'a' in tag_of(p) else '')
        finish(root, slug, [(f'{n}-{tag_of(p)}', p) for n, p in enumerate(shown, 1)], marks,
               player([(label(n, p), p) for n, p in enumerate(shown, 1)], f"{spec['name']} 목소리 후보", f'모두 같은 대사입니다: {line}'), dict(shown=[tag_of(p) for p in shown]))
        print('후보 번호 → 이름표', {n: tag_of(p) for n, p in enumerate(shown, 1)}, flush=True)
        return

    tag = str(choice); voice = f'{root}/voice-{tag}.gguf'; refs = [(tag, line)]
    if 'a' in tag: refs.insert(0, (tag.split('a')[0], base['line']))
    elif not os.path.exists(path_of(tag)): w = Worker(); fresh(w, int(tag)); w.close()
    sh(f"{S} voice drama-3 " + ' '.join(f"'{path_of(t)}' --transcript '{text}'" for t, text in refs) + f' {voice}')
    w = Worker(); jobs = {}; end, _ = w.ask(dict(type='add_voice', id='v', name='me', path=voice))
    if end['type'] != 'end': raise SystemExit('목소리 등록 실패 ' + str(end))
    for n, row in enumerate(spec['lines']):
        for take in range(1, TAKES + 1):
            path = f"{root}/raw/{tag}-{row['slot'].replace(':', '_')}-{take}.wav"
            w.say(path, f"[{row['cue']}] {said(row)}", 1000 * take + n, voice='me')
            if os.path.exists(path): jobs[path] = said(row)
    w.close(); marks = score(jobs, root + '/takes.json'); files, rows = [('voice', voice)], []
    for row in spec['lines']:
        slot = row['slot'].replace(':', '_'); takes = [p for p in jobs if os.path.basename(p).startswith(f'{tag}-{slot}-')]
        takes.sort(key=lambda p: marks[p]['cer'] * 5 - marks[p].get('mos', 3) * .6 - min(5, marks[p]['spread']) * .3 + max(0, marks[p]['seconds'] - 9))
        for place, p in enumerate(takes): files.append((f"{slot}{'' if place == 0 else f'-alt{place}'}", p)); print(slot, place, marks[p], flush=True)
        if takes: rows.append((row['line'], takes[0]))
    finish(root, slug, files, marks, player(rows, f"{spec['name']} 대사 전체", '한 대사에 여러 번 연기시켜 가장 잘 된 것입니다.'), dict(tag=tag, spec=spec))


if __name__ == '__main__': main(*sys.argv[1:3])
