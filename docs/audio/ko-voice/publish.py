"""채점표를 보고 대사마다 가장 좋은 것과 다음 것을 골라 다듬고, 들어 보는 파일(동영상·HTML)을 만든다.

  python publish.py requests/rojiyang.json 소리폴더 s4-940 나올폴더 [SLOT=b3,a1 …]   SLOT=… 은 직접 고른 순서(글자로 채점할 수 없는 비명 등)
"""
import base64, glob, html, json, os, subprocess, sys
import numpy as np, soundfile as sf
from judge import cries, worth
from make_voice import polish
from tighten import tighten
from tune import choose
from PIL import Image, ImageDraw, ImageFont
NAMES = dict(introLineOne='등장 1', introLineTwo='등장 2', ABILITY='고유 능력', SWAP_IN='교체 등장', HELLO='인사', THANKS='감사', WELL_PLAYED='칭찬', SORRY='사과', OOPS='실수', THREATEN='위협', VICTORY='승리', DEFEAT='패배')
NAMES |= {'card-summonLine': '카드 등장', 'card-attackLine': '카드 공격', 'card-retireLine': '카드 쓰러짐'}
FONT = next(p for p in subprocess.run(['fc-list', ':lang=ko', 'file'], text=True, capture_output=True).stdout.replace(': ', '\n').split() if 'Bold' in p and p.endswith(('.ttc', '.otf', '.ttf')))


def trimmed(path):
    y, sr = sf.read(path); y = y if y.ndim == 1 else y.mean(1); n = int(.02 * sr)
    level = np.sqrt(np.convolve(y ** 2, np.ones(n) / n, 'same')); keep = np.flatnonzero(level > level.max() * .02)
    return tighten(y[max(0, keep[0] - n):keep[-1] + 3 * n], sr), sr   # 말 사이가 너무 긴 곳을 줄인다


def mask(src, dst):
    """방독면을 쓴 목소리: 높은 소리를 막고 700~1200Hz 를 살짝 울린다."""
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-af', 'highpass=f=140,equalizer=f=900:t=q:w=1.1:g=6,equalizer=f=2600:t=q:w=1:g=-5,lowpass=f=3600,aecho=0.9:0.5:11|19:0.32|0.2', dst], check=True); return dst


def android(src, dst):
    """사람과 거의 같은 안드로이드: 연기는 그대로 두고 아주 짧은 겹침(7ms)과 얇은 이중음만 살짝. 세게 하면 'AI 티'로 들린다."""
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-af', 'highpass=f=150,chorus=0.85:0.9:9|14:0.22|0.16:0.3|0.45:0.5|0.8,aecho=0.92:0.55:7:0.26,equalizer=f=3400:t=q:w=1.2:g=3', dst], check=True); return dst


def main(spec_path, folder, choice, out, *picks):
    spec = json.load(open(spec_path)); marks = json.load(open(f'{folder}/marks-{choice}.json')); picks = dict(p.split('=') for p in picks); os.makedirs(out, exist_ok=True); rows, table = [], []; want = spec.get('want'); cry = {l['slot'].replace(':', '_'): cries(l['slot'], l['line']) for l in spec['lines']}
    ranked = lambda name: sorted((p for p in glob.glob(f'{folder}/{choice}-{name}-[{spec.get("stages", "a-z")}][0-9]*.wav') if os.path.basename(p) in marks), key=lambda p: -worth(marks[os.path.basename(p)], cry.get(name, False), want))
    for l in spec['lines']:
        slot = l['slot'].replace(':', '_'); whole = ranked(slot); options = [(worth(marks[os.path.basename(p)], cry[slot], want), [p]) for p in whole]
        halves = [ranked(f'{slot}_p{k}') for k in range(1, len(l.get('parts', [])) + 1)]
        if halves and all(halves):
            for n in range(min(2, *map(len, halves))): options.append((min(worth(marks[os.path.basename(h[n])], False, want) for h in halves), [h[n] for h in halves]))
        options.sort(key=lambda o: -o[0]); options = [o for o in options if o[0] > options[0][0] - 2]   # 많이 처지는 것은 들려드리지 않는다
        if slot in picks:
            asked = [[f"{folder}/{choice}-{t if '-' in t else slot + '-' + t}.wav" for t in one.split('+')] for one in picks[slot].split(',')]; options = [(20 - 5 * i, w) for i, w in enumerate(asked)] + [o for o in options if o[1] not in asked]
        table.append((l, slot, options))
    # 한 캐릭터의 대사들이 같은 가락으로 들리지 않게, 점수가 비슷한 것끼리는 가락이 다른 것을 앞에 둔다
    order = choose([[(v, f[0]) for v, f in o] for _, _, o in table])
    for (l, slot, options), first in zip(table, order):
        if first: print(slot, '가락이 겹쳐', first + 1, '번째를 앞으로'); options.insert(0, options.pop(first))
        for place, (value, files) in enumerate(options[:3]):
            joined = []
            for f in files: y, sr = trimmed(f); joined += [y / np.abs(y).max() * .8, np.zeros(int(.22 * sr))]
            sf.write('/tmp/joined.wav', np.concatenate(joined[:-1]), sr); wav = f"{out}/{slot}{'' if not place else f'-alt{place}'}.wav"; polish(mask('/tmp/joined.wav', '/tmp/masked.wav') if spec.get('mask') else '/tmp/joined.wav', wav)
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-af', 'loudnorm=I=-16:TP=-1.5', '-ar', '44100', '-ac', '1', '-b:a', '96k', wav[:-3] + 'mp3'], check=True)
            print(slot, place, round(value, 2), [os.path.basename(f)[len(choice) + 1:-4] for f in files], [marks[os.path.basename(f)]['heard'] for f in files if os.path.basename(f) in marks])
        rows.append(('피니셔 달성' if slot.startswith('FINISHER') else NAMES.get(slot, slot), l['line'], l['tone'], [f"{out}/{slot}{'' if not k else f'-alt{k}'}.mp3" for k in range(len(options[:3]))]))
    clips = []
    for n, (name, line, tone, files) in enumerate(rows):
        img = Image.new('RGB', (720, 720), '#0d0b08'); d = ImageDraw.Draw(img); f = lambda s: ImageFont.truetype(FONT, s)
        d.rectangle((40, 40, 679, 679), outline='#8a6a2c', width=2); d.text((360, 130), f"{spec['name']} · {name}", font=f(34), fill='#d9b25f', anchor='mm'); d.text((360, 620), f'{n + 1} / {len(rows)}', font=f(24), fill='#7a7060', anchor='mm')
        words, text = line.split(' '), ['']
        for w in words:
            if d.textlength((text[-1] + ' ' + w).strip(), font=f(44)) > 580: text.append(w)
            else: text[-1] = (text[-1] + ' ' + w).strip()
        for k, t in enumerate(text): d.text((360, 360 + (k - (len(text) - 1) / 2) * 64), t, font=f(44), fill='#f2ead9', anchor='mm')
        img.save('/tmp/card.png'); clip = f'/tmp/clip{n:02}.mp4'; clips.append(clip)
        seconds = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', files[0]], text=True, capture_output=True).stdout) + 1.0
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-framerate', '30', '-i', '/tmp/card.png', '-i', files[0], '-filter_complex', f'[0:v]format=yuv420p,loop=-1:1,trim=duration={seconds:.2f}[v];[1:a]adelay=300,apad,atrim=duration={seconds:.2f}[a]', '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-crf', '20', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-ar', '44100', '-ac', '1', '-b:a', '128k', clip], check=True)
    open('/tmp/clips.txt', 'w').write(''.join(f"file '{c}'\n" for c in clips)); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', '/tmp/clips.txt', '-c', 'copy', '-movflags', '+faststart', f'{out}/all.mp4'], check=True)
    data = lambda p: base64.b64encode(open(p, 'rb').read()).decode()
    body = ''.join(f"<section><h2>{html.escape(name)}</h2><p>{html.escape(line)}</p><small>말투: {html.escape(tone)}</small>" + ''.join(f"<div class=r><b>{chr(65 + k)}</b><audio controls preload=none src='data:audio/mpeg;base64,{data(p)}'></audio></div>" for k, p in enumerate(files)) + '</section>' for name, line, tone, files in rows)
    open(f'{out}/listen.html', 'w').write(f"<!doctype html><html lang=ko><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><title>{spec['name']} 목소리</title><style>body{{background:#0d0b08;color:#f2ead9;font-family:sans-serif;margin:0 auto;max-width:640px;padding:16px;word-break:keep-all}}h1{{color:#d9b25f;font-size:22px}}h2{{color:#d9b25f;font-size:15px;margin:0}}section{{border-top:1px solid #3a2f1a;padding:14px 0}}p{{font-size:18px;margin:6px 0}}small{{color:#a2967f}}.r{{display:flex;gap:10px;align-items:center;margin-top:8px}}audio{{width:100%;height:40px}}</style><h1>{spec['name']} 목소리 전체 대사</h1><p style='font-size:15px'>A가 제가 고른 것입니다. 마음에 안 드는 대사는 “인사는 B로”처럼 말씀해 주세요.</p>{body}</html>")


if __name__ == '__main__': main(*sys.argv[1:])
