"""KO CARD GAME 캐릭터 목소리 만들기 (구글 코랩 T4, Drama 3). Built with Fish Audio.

쓰는 법:  python make_voice.py requests/이름.json
  1) 오디션 대사를 seed 를 바꿔 여러 번 → 받아쓰기·음높이·자연스러움을 재서 후보 3명(A·B·C)을 고른다
  2) 후보마다 목소리 파일을 만들어 모든 대사를 같은 사람 목소리로 여러 번 → 가장 잘 된 것을 고른다
  3) /content/ko/<이름>/ 에 listen.html 과 voices.zip
귀로 듣는 것을 대신하지는 못한다. 마지막 선택은 사람이 한다.
코랩 메모리(12GB) 때문에 목소리 프로그램과 채점 프로그램은 번갈아 켠다(같이 켜면 꺼진다).
"""
import base64, html, json, os, re, shutil, subprocess, sys, time, wave

SPEECH_VERSION = '0.20.3'
AUDITIONS, VOICES, TAKES = 9, 3, 2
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


def main(spec_path):
    began = time.time(); spec = json.load(open(spec_path)); slug = os.path.splitext(os.path.basename(spec_path))[0]
    root = f'/content/ko/{slug}'; os.makedirs(root + '/raw', exist_ok=True); setup()
    low, high = spec['pitch']; audition = spec['audition']; said = lambda l: l.get('say', l['line'])

    w = Worker(); paths = [f'{root}/raw/audition-{i}.wav' for i in range(1, AUDITIONS + 1)]
    for i, path in enumerate(paths, 1): w.say(path, f"[{spec['direction']}] [{audition['cue']}] {audition['line']}", 700 + i)
    w.close()
    marks = score({p: audition['line'] for p in paths if os.path.exists(p)}, root + '/auditions.json')
    outside = lambda m: max(0, low - m['pitch'], m['pitch'] - high) / 40
    ranked = sorted(marks, key=lambda p: marks[p]['cer'] * 6 + outside(marks[p]) - marks[p].get('mos', 3) * .8 - min(4, marks[p]['spread']) * .1)
    for p in ranked: print(os.path.basename(p), marks[p], flush=True)
    chosen = ranked[:VOICES]

    for letter, path in zip('ABC', chosen):
        sh(f"{S} voice drama-3 '{path}' --transcript '{audition['line']}' {root}/voice-{letter}.gguf")
    w = Worker(); jobs = {}
    for letter in 'ABC'[:len(chosen)]:
        end, _ = w.ask(dict(type='add_voice', id='v' + letter, name=letter, path=f'{root}/voice-{letter}.gguf'))
        if end['type'] != 'end': print('목소리 등록 실패', end, flush=True); continue
        for n, line in enumerate(spec['lines']):
            for take in range(1, TAKES + 1):
                path = f"{root}/raw/{letter}-{line['slot']}-{take}.wav"
                w.say(path, f"[{line['cue']}] {said(line)}", 1000 * take + n, voice=letter)
                if os.path.exists(path): jobs[path] = said(line)
    w.close()
    marks = score(jobs, root + '/takes.json')

    pick, rows = root + '/pick', ''; shutil.rmtree(pick, ignore_errors=True); os.makedirs(pick)
    for letter in 'ABC'[:len(chosen)]:
        rows += f'<h2>{letter} 목소리</h2>'
        for line in spec['lines']:
            takes = [p for p in jobs if os.path.basename(p).startswith(f"{letter}-{line['slot']}-")]
            takes.sort(key=lambda p: marks[p]['cer'] * 5 - marks[p].get('mos', 3) + max(0, marks[p]['seconds'] - 9))
            for place, p in enumerate(takes):
                name = f"{letter}-{line['slot']}{'' if place == 0 else '-alt'}"; shutil.copy(p, f'{pick}/{name}.wav')
                subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', p, '-af', 'loudnorm=I=-16:TP=-1.5', '-ar', '44100', '-b:a', '96k', f'/tmp/{name}.mp3'], check=True)
                if place == 0:
                    print(letter, line['slot'], marks[p], flush=True)
                    rows += f"<div><p>{html.escape(line['line'])}</p><audio controls preload=none src='data:audio/mpeg;base64,{base64.b64encode(open(f'/tmp/{name}.mp3', 'rb').read()).decode()}'></audio></div>"
    json.dump(dict(spec=spec, chosen=[os.path.basename(p) for p in chosen], marks={os.path.basename(p): m for p, m in marks.items()}), open(pick + '/marks.json', 'w'), ensure_ascii=False, indent=1)
    for letter in 'ABC'[:len(chosen)]: shutil.copy(f'{root}/voice-{letter}.gguf', pick)
    shutil.make_archive(f'{root}/voices-{slug}', 'zip', pick)
    open(root + '/listen.html', 'w').write(f"<div style='background:#14110c;color:#eee;font-family:sans-serif;padding:14px;border-radius:10px'><h1>{html.escape(spec['name'])} 목소리 고르기</h1>{rows}</div>")
    print(f'다 됨 {(time.time() - began) / 60:.0f}분', os.path.getsize(f'{root}/voices-{slug}.zip') // 1024, 'KB', flush=True)


if __name__ == '__main__': main(sys.argv[1])
