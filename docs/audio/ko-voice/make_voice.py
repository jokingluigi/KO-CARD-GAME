"""KO CARD GAME 캐릭터 목소리 만들기 (구글 코랩 T4, Drama 3). Built with Fish Audio.

쓰는 법 (2026-12-30 대표님: 후보는 같은 대사 한 줄로만 들려준다):
  python make_voice.py requests/이름.json            후보 고르기. 대본(scripts)마다 여러 번 연기시켜 6명을 추린다
  python make_voice.py requests/이름.json s3-902     대표님이 고른 후보(이름표)로 나머지 대사를 전부 만든다
결과는 /content/ko/이름/ 의 listen.html 과 voices-이름.zip. 같은 대본·같은 seed 는 같은 소리다.
귀로 듣는 것을 대신하지는 못한다. 마지막 선택은 사람이 한다.
코랩 메모리(12GB) 때문에 목소리 프로그램과 채점 프로그램은 번갈아 켠다(같이 켜면 꺼진다).
"""
import base64, html, json, math, os, re, shutil, subprocess, sys, time, wave

SPEECH_VERSION = '0.20.3'
AUDITIONS, SHOWN, TAKES = 3, 6, 4   # 대본마다 몇 번 / 들려줄 후보 수 / 대사마다 몇 번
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
    sh('pip -q install openai-whisper librosa soundfile resemblyzer', check=False)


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
    st = 12 * np.log2(f0 / np.median(f0)) if len(f0) else np.zeros(1)
    level = 20 * np.log10(librosa.feature.rms(y=loud, frame_length=512, hop_length=160)[0] + 1e-5); level = level[level > level.max() - 35]
    out[path] = dict(range=round(float(np.percentile(st, 95) - np.percentile(st, 5)), 1), swing=round(float(level.std()), 1), breath=round(1 - len(f0) / max(1, len(voiced)), 2), heard=heard, cer=round(distance(key(heard), key(said)) / max(1, len(key(said))), 2), seconds=round(len(loud) / sr, 2),
                     pitch=round(float(np.median(f0))) if len(f0) else 0, spread=round(float(np.std(12 * np.log2(f0 / np.median(f0)))), 1) if len(f0) else 0)
del asr; torch.cuda.empty_cache()
try:
    mos = torch.hub.load('tarepan/SpeechMOS:v1.2.0', 'utmos22_strong', trust_repo=True).cuda().eval()
    for path in jobs:
        y, sr = librosa.load(path, sr=16000)
        with torch.no_grad(): out[path]['mos'] = round(float(mos(torch.from_numpy(y).cuda().unsqueeze(0), sr)), 2)
except Exception as error: print('자연스러움 점수 없음:', str(error)[:200])
if len(sys.argv) > 3:   # 고른 목소리와 같은 사람으로 들리는지(1에 가까울수록 같은 사람)
    from resemblyzer import VoiceEncoder, preprocess_wav
    enc = VoiceEncoder('cpu', verbose=False); me = enc.embed_utterance(preprocess_wav(sys.argv[3]))
    for path in jobs:
        try: out[path]['same'] = round(float(np.dot(me, enc.embed_utterance(preprocess_wav(path)))), 2)
        except Exception: out[path]['same'] = 0
json.dump(out, open(sys.argv[2], 'w'), ensure_ascii=False, indent=1)
'''


def score(jobs, name, like=None):
    open('/tmp/score.py', 'w').write(SCORE); json.dump(jobs, open('/tmp/jobs.json', 'w'), ensure_ascii=False)
    r = subprocess.run([sys.executable, '/tmp/score.py', '/tmp/jobs.json', name] + ([like] if like else []), text=True, capture_output=True); print(r.stdout[-600:], r.stderr[-600:] if r.returncode else '', flush=True)
    return json.load(open(name))


def polish(path, out='/tmp/polished.wav'):
    """게임에 넣을 때와 같은 다듬기: 저음 웅웅거림을 덜고, 아주 옅은 방 울림을 넣는다(소리가 허공에 붙은 듯한 느낌을 없앤다)."""
    import numpy as np, soundfile as sf
    from scipy.signal import butter, fftconvolve, sosfilt
    y, sr = sf.read(path); y = y if y.ndim == 1 else y.mean(1); y = sosfilt(butter(2, 95, 'highpass', fs=sr, output='sos'), y)
    keep = np.flatnonzero(np.abs(y) > np.abs(y).max() * .012); y = y[max(0, keep[0] - int(.02 * sr)):keep[-1] + int(.12 * sr)]
    n = int(.16 * sr); room = np.random.default_rng(7).standard_normal(n) * np.exp(-np.arange(n) / (.035 * sr)); room = sosfilt(butter(2, [300, 5200], 'bandpass', fs=sr, output='sos'), room)
    wet = fftconvolve(np.pad(y, (0, n)), room / np.sqrt((room ** 2).sum())); y = np.pad(y, (0, len(wet) - len(y))) + wet * .11
    k = int(.06 * sr); y[-k:] *= np.linspace(1, 0, k); sf.write(out, y / np.abs(y).max() * .9, sr); return out


def mp3(path):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', polish(path), '-af', 'loudnorm=I=-16:TP=-1.5', '-ar', '44100', '-b:a', '128k', '/tmp/listen.mp3'], check=True)
    return base64.b64encode(open('/tmp/listen.mp3', 'rb').read()).decode()


def player(rows, title, note):
    return (f"<div style='background:#14110c;color:#eee;font-family:sans-serif;padding:14px;border-radius:10px;max-width:640px'><h2>{html.escape(title)}</h2><p>{html.escape(note)}</p>"
            + ''.join(f"<div style='margin:14px 0'><b>{html.escape(name)}</b><br><audio controls preload=none style='width:100%' src='data:audio/mpeg;base64,{mp3(path)}'></audio></div>" for name, path in rows) + '</div>')


def finish(root, slug, files, marks, page, extra):
    pick = root + '/pick'; shutil.rmtree(pick, ignore_errors=True); os.makedirs(pick)
    for name, path in files: shutil.copy(path, f'{pick}/{name}{os.path.splitext(path)[1]}')
    json.dump(dict(extra, marks={os.path.basename(p): m for p, m in marks.items()}), open(pick + '/marks.json', 'w'), ensure_ascii=False, indent=1)
    shutil.make_archive(f'{root}/voices-{slug}', 'zip', pick); open(root + '/listen.html', 'w').write(page)
    print('다 됨', os.path.getsize(f'{root}/voices-{slug}.zip') // 1024, 'KB', flush=True)


def spoken(script): return re.sub(r'\s+', ' ', re.sub(r'\[[^\]]*\]|</?[a-z]+>', ' ', script)).strip()


def life(m):
    """살아 있는 연기일수록 크다. 기준은 대표님이 "좋은데?" 하신 소리: 높낮이 폭 9~11반음, 세기 변화 9dB, 숨 섞임 0.1~0.6.
    자연스러움 점수(mos)는 얌전하게 읽을수록 높아서 고르는 데 쓰지 않는다(그걸로 골랐다가 'AI 티 난다'는 말을 들었다)."""
    return min(11, m['range']) / 11 * 2 + min(10, m['swing']) / 10 * 2 + (1 if .1 <= m['breath'] <= .62 else 0) - max(0, m['cer'] - .15) * 5 - max(0, m['seconds'] - 6) - (1.5 if m['pitch'] > 620 or m['pitch'] < 190 else 0)


def main(spec_path, choice=None):
    spec = json.load(open(spec_path)); slug = os.path.splitext(os.path.basename(spec_path))[0]
    root = f"{os.environ.get('KO_VOICE_ROOT', '/content/ko')}/{slug}"; os.makedirs(root + '/raw', exist_ok=True)
    # 2026-12-30 대표님: 대사를 보고 말투부터 정한다. 상황·말투를 적지 않은 대사는 만들지 않는다.
    bare = [l['slot'] for l in spec['lines'] if not (l.get('situation') and l.get('tone') and l.get('script'))]
    if bare and choice: raise SystemExit('상황(situation)·말투(tone)·대본(script)이 없는 대사: ' + ', '.join(bare))
    setup(); audition = spec['audition']; scripts = audition['scripts']; path_of = lambda tag: f'{root}/raw/{tag}.wav'
    # 이름표 s3-902 = 대본 3번을 seed 902 로 연기한 것. 목소리를 흉내 내게 하지 않고 대본만 준다
    act = lambda w, tag: w.say(path_of(tag), scripts[int(tag[1:].split('-')[0]) - 1], int(tag.split('-')[1]))

    if choice is None:
        tags = [f's{n}-{900 + n * 10 + take}' for take in range(AUDITIONS) for n in range(1, len(scripts) + 1)]
        w = Worker(); [act(w, t) for t in tags]; w.close()
        marks = score({path_of(t): audition['line'] for t in tags if os.path.exists(path_of(t))}, root + '/auditions.json')
        tag_of = lambda p: os.path.basename(p)[:-4]; ranked = sorted(marks, key=lambda p: -life(marks[p])); shown, used = [], {}
        for p in ranked: print(tag_of(p), round(life(marks[p]), 2), {k: v for k, v in marks[p].items() if k != 'heard'}, marks[p]['heard'], flush=True)
        for p in ranked:   # 한 대본에서 두 개까지만: 후보가 서로 달라야 고를 수 있다
            n = tag_of(p).split('-')[0]
            if len(shown) < SHOWN and used.get(n, 0) < 2: used[n] = used.get(n, 0) + 1; shown.append(p)
        finish(root, slug, [(f'{n}-{tag_of(p)}', p) for n, p in enumerate(shown, 1)], marks,
               player([(f'{n}번', p) for n, p in enumerate(shown, 1)], f"{spec['name']} 목소리 후보", f"모두 같은 대사입니다: {audition['line']}"), dict(shown=[tag_of(p) for p in shown]))
        print('후보 번호 → 이름표', {n: tag_of(p) for n, p in enumerate(shown, 1)}, flush=True)
        return

    # 고른 후보는 3초뿐이라 그것만 흉내 내게 하면 밋밋해진다. 두 번에 나눠 한다.
    #  1차: 고른 후보만 듣고 모든 대사를 연기 → 살아 있고 같은 사람으로 들리는 것 몇 개를 골라 10~20초짜리 본보기를 만든다
    #  2차: 그 본보기를 듣고 모든 대사를 다시 연기. 마지막에는 1·2차를 통틀어 가장 좋은 것을 고른다
    script = scripts[int(choice[1:].split('-')[0]) - 1]; only = spec['lines']
    if not os.path.exists(path_of(choice)): w = Worker(); act(w, choice); w.close()
    slot_of = lambda row: row['slot'].replace(':', '_'); worth = lambda m: life(m) + 4 * (m.get('same', .7) - .7)

    def build(name, refs):
        sh(f"{S} voice drama-3 " + ' '.join(f"'{p}' --transcript '{text}'" for p, text in refs) + f' {root}/{name}.gguf'); return f'{root}/{name}.gguf'

    def perform(stage, voice, takes):
        w = Worker(); made = {}; end, _ = w.ask(dict(type='add_voice', id='v', name='me', path=voice))
        if end['type'] != 'end': raise SystemExit('목소리 등록 실패 ' + str(end))
        for n, row in enumerate(only):
            for take in range(1, takes + 1):
                path = f"{root}/raw/{choice}-{slot_of(row)}-{stage}{take}.wav"; w.say(path, row['script'], 1000 * take + n, voice='me', seconds=10)
                if os.path.exists(path): made[path] = spoken(row['script'])
        w.close(); return made

    first = perform('a', build(f'voice-{choice}-a', [(path_of(choice), spoken(script))]), 3); marks = score(first, root + '/takes-a.json', path_of(choice))
    refs, seconds, used = [(path_of(choice), spoken(script))], marks and 3, set()
    for p in sorted(first, key=lambda p: -worth(marks[p])):
        slot = os.path.basename(p)[len(choice) + 1:].rsplit('-', 1)[0]; m = marks[p]
        if slot in used or m['cer'] > .2 or m['seconds'] < 1.2 or m['seconds'] > 6 or m.get('same', 0) < .72 or slot in ('OOPS', 'card-retireLine'): continue
        used.add(slot); refs.append((p, first[p])); seconds += m['seconds']
        if seconds > 15 or len(refs) == 6: break
    print('본보기', round(seconds, 1), '초', [os.path.basename(p) for p, _ in refs], flush=True)
    second = perform('b', build(f'voice-{choice}', refs), TAKES) if len(refs) > 1 else {}
    if second: marks.update(score(second, root + '/takes-b.json', path_of(choice)))
    jobs = {**first, **second}; files, rows = [('voice', f'{root}/voice-{choice}.gguf' if second else f'{root}/voice-{choice}-a.gguf'), ('audition', path_of(choice))], []
    for row in only:
        takes = sorted((p for p in jobs if os.path.basename(p).rsplit('-', 1)[0] == f'{choice}-{slot_of(row)}'), key=lambda p: -worth(marks[p]))
        for place, p in enumerate(takes[:3]): files.append((f"{slot_of(row)}{'' if place == 0 else f'-alt{place}'}", p)); print(slot_of(row), place, os.path.basename(p)[-6:-4], round(worth(marks[p]), 2), marks[p], flush=True)
        if takes: rows.append((row['line'], takes[0]))
    finish(root, slug, files, marks, player(rows, f"{spec['name']} 대사 전체", '한 대사를 여러 번 연기시켜 가장 살아 있는 것입니다.'), dict(tag=choice, spec=spec))


if __name__ == '__main__': main(*sys.argv[1:3])
